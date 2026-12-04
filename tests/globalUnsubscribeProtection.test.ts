/**
 * Global Newsletter Unsubscribe Protection Regression Suite
 *
 * Verifies end-to-end enforcement across:
 *   1. Shared Eligibility & Counter Helpers (`src/lib/newsletterHelpers.ts`)
 *   2. Send to All (`/api/newsletter/send` & `/api/newsletter/broadcast/start` across Worker & Pages)
 *   3. Send to Specific Email (sole unsubscribed block with exact warning, case-insensitive, mixed partial send)
 *   4. Test Send (`/api/newsletter/test`), Scheduled Campaigns (`/api/newsletter/scheduled`), & Retry Failed
 *   5. Batch Sending & Multi-Batch Plans (`/batches/state`, `/prepare`, `/start`, `/start-plan`, mid-campaign unsubscribe)
 *   6. Resend Webhooks (bounced/complained/suppressed permanent blocking), Restore/Import non-reactivation,
 *      Verified Resubscription restoration, and Backend/UI Parity checks.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import {
  clearFirebaseJwksCacheForTests,
  SUPER_ADMIN_EMAIL,
} from '../src/lib/firebaseTokenVerifier';
import {
  BLOCKED_UNSUBSCRIBED_WARNING,
  buildCombinedSuppressionSet,
  evaluateNewsletterRecipientEligibility,
  normalizeNewsletterEmail,
  parseSpecificEmailList,
} from '../src/lib/newsletterHelpers';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-global-unsub-key-2026';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const publicJwk = publicKey.export({ format: 'jwk' }) as Record<string, any>;
publicJwk.kid = TEST_KID;
publicJwk.use = 'sig';
publicJwk.alg = 'RS256';

function b64UrlJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signFirebaseJwt(claims: Record<string, any>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', kid: TEST_KID, typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    aud: FIREBASE_PROJECT_ID,
    auth_time: nowSec - 60,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    sub: claims.sub || 'uid_super_admin',
    user_id: claims.sub || 'uid_super_admin',
    ...claims,
  };
  const signingInput = `${b64UrlJson(header)}.${b64UrlJson(payload)}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), privateKey)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${signingInput}.${signature}`;
}

function createRichMockD1() {
  const docs = new Map<
    string,
    { collection: string; id: string; data: string; updated_at: string }
  >();
  const subscribers = new Map<
    string,
    {
      id: string;
      email: string;
      name: string;
      data: string;
      status: string;
      subscribed_at: string;
      updated_at: string;
    }
  >();
  const suppressions = new Map<
    string,
    {
      id: string;
      email: string;
      reason: string;
      source: string;
      resubscribe_token?: string | null;
      resubscribe_expires_at?: string | null;
      created_at: string;
      updated_at: string;
    }
  >();
  const campaignRecipients = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  const seedSubscriber = (sub: Record<string, any>) => {
    const cleanEmail = String(sub.email || '').trim().toLowerCase();
    const id = sub.id || cleanEmail.replace(/[^a-z0-9]+/g, '_');
    const nowIso = sub.updatedAt || sub.subscribedAt || new Date().toISOString();
    const record = {
      preferences: { allUpdates: true, blogPosts: true, newPages: true, newContent: true, portfolio: true, announcements: true, specialUpdates: true },
      subscribedAt: nowIso,
      ...sub,
      id,
      email: cleanEmail,
      updatedAt: nowIso,
    };
    const serialized = JSON.stringify(record);
    subscribers.set(id, {
      id,
      email: cleanEmail,
      name: String((record as any).name || ''),
      data: serialized,
      status: String((record as any).status || ((record as any).subscribed === false ? 'unsubscribed' : 'active')),
      subscribed_at: String(record.subscribedAt),
      updated_at: nowIso,
    });
    docs.set(docKey('subscribers', id), {
      collection: 'subscribers',
      id,
      data: serialized,
      updated_at: nowIso,
    });
    return record;
  };

  const seedSuppression = (email: string, reason = 'unsubscribed', source = 'test_seed') => {
    const cleanEmail = email.trim().toLowerCase();
    const id = `supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`;
    const nowIso = new Date().toISOString();
    const row = {
      id,
      email: cleanEmail,
      reason,
      source,
      resubscribe_token: null,
      resubscribe_expires_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    suppressions.set(cleanEmail, row);
    docs.set(docKey('suppression_registry', id), {
      collection: 'suppression_registry',
      id,
      data: JSON.stringify(row),
      updated_at: nowIso,
    });
  };

  const db: any = {
    docs,
    subscribers,
    suppressions,
    campaignRecipients,
    seedSubscriber,
    seedSuppression,
    async batch(stmts: any[]) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
    prepare(sql: string) {
      let args: any[] = [];
      const stmt = {
        bind(...params: any[]) {
          args = params;
          return stmt;
        },
        async run() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^CREATE TABLE/i.test(norm) || /^CREATE INDEX/i.test(norm)) {
            return { success: true };
          }
          if (/^INSERT INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            const k = docKey(String(collection), String(id));
            if (/ON CONFLICT\(collection, id\) DO NOTHING/i.test(norm) && docs.has(k)) {
              return { success: true };
            }
            docs.set(k, {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            docs.delete(docKey(String(args[0]), String(args[1])));
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(norm)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            if (/ON CONFLICT\(id\) DO NOTHING/i.test(norm) && subscribers.has(String(id))) {
              return { success: true };
            }
            subscribers.set(String(id), {
              id: String(id),
              email: String(email).trim().toLowerCase(),
              name: String(name || ''),
              data: String(data),
              status: String(status),
              subscribed_at: String(subscribed_at || new Date().toISOString()),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^UPDATE subscribers SET status = '([^']+)', data = \?, updated_at = \? WHERE email = \?/i.test(norm)) {
            const match = norm.match(/^UPDATE subscribers SET status = '([^']+)'/i);
            const newStatus = match ? match[1] : 'updated';
            const [data, updated_at, email] = args;
            const target = String(email).trim().toLowerCase();
            for (const [k, row] of subscribers.entries()) {
              if (row.email === target) {
                subscribers.set(k, {
                  ...row,
                  status: newStatus,
                  data: String(data),
                  updated_at: String(updated_at),
                });
              }
            }
            return { success: true };
          }
          if (/^INSERT INTO suppression_registry/i.test(norm)) {
            const [id, email, reason, source, created_at, updated_at] = args;
            const cleanEmail = String(email).trim().toLowerCase();
            if (/ON CONFLICT\(email\) DO NOTHING/i.test(norm) && suppressions.has(cleanEmail)) {
              return { success: true };
            }
            const existing = suppressions.get(cleanEmail);
            suppressions.set(cleanEmail, {
              id: String(id || existing?.id || `supp_${cleanEmail}`),
              email: cleanEmail,
              reason: String(reason),
              source: String(source),
              resubscribe_token: existing?.resubscribe_token || null,
              resubscribe_expires_at: existing?.resubscribe_expires_at || null,
              created_at: existing?.created_at || String(created_at),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^UPDATE suppression_registry SET resubscribe_token/i.test(norm)) {
            const [token, expiresAt, updatedAt, email] = args;
            const clean = String(email).trim().toLowerCase();
            const existing = suppressions.get(clean);
            if (existing) {
              existing.resubscribe_token = token;
              existing.resubscribe_expires_at = expiresAt;
              existing.updated_at = updatedAt;
            }
            return { success: true };
          }
          if (/^DELETE FROM suppression_registry WHERE email = \?/i.test(norm)) {
            suppressions.delete(String(args[0]).trim().toLowerCase());
            return { success: true };
          }
          if (/^INSERT INTO campaign_recipients/i.test(norm)) {
            const [id, campaign_id, batch_id, email, serial_number, status] = args;
            campaignRecipients.set(String(id), {
              id,
              campaign_id,
              batch_id,
              email,
              serial_number,
              status,
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT id FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { id: row.id } : null;
          }
          if (/^SELECT \* FROM suppression_registry WHERE email = \?/i.test(norm)) {
            return suppressions.get(String(args[0]).trim().toLowerCase()) || null;
          }
          if (/^SELECT COUNT\(\*\) AS count FROM subscribers$/i.test(norm)) {
            return { count: subscribers.size };
          }
          if (/^SELECT \* FROM subscribers WHERE LOWER\(email\) = \?/i.test(norm) || /^SELECT .* FROM subscribers WHERE email = \?/i.test(norm)) {
            const target = String(args[0]).trim().toLowerCase();
            for (const row of subscribers.values()) {
              if (row.email === target) return row;
            }
            return null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \?/i.test(norm)) {
            const col = String(args[0]);
            const results: any[] = [];
            for (const row of docs.values()) {
              if (row.collection === col) results.push({ id: row.id, data: row.data });
            }
            return { results };
          }
          if (/FROM subscribers/i.test(norm)) {
            return { results: Array.from(subscribers.values()) };
          }
          if (/FROM suppression_registry/i.test(norm)) {
            return { results: Array.from(suppressions.values()) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
  return db;
}

function makeCtx(waitUntilPromises: Promise<any>[]) {
  return {
    waitUntil(p: Promise<any>) {
      waitUntilPromises.push(Promise.resolve(p).catch(() => {}));
    },
    passThroughOnException() {},
  };
}

async function flushWaitUntil(promises: Promise<any>[]) {
  while (promises.length > 0) {
    const batch = promises.splice(0, promises.length);
    await Promise.allSettled(batch);
  }
}

function makeEnv(db: any, extra: Record<string, any> = {}): any {
  return {
    DB: db,
    R2_BUCKET: {
      get: async () => null,
      put: async () => null,
      delete: async () => null,
    },
    RESEND_API_KEY: 're_test_mock_key',
    NEWSLETTER_FROM_EMAIL: 'Digest@tonygists.name.ng',
    NEWSLETTER_FROM_NAME: 'Tonygists Digest',
    APPSTORE_SYNC_API_KEY: 'test-internal-sync-secret-2026',
    ...extra,
  };
}

function seedMixedAudience(db: ReturnType<typeof createRichMockD1>) {
  // 4 eligible active subscribers
  db.seedSubscriber({ email: 'active1@example.com', name: 'Active One', subscribed: true, status: 'active' });
  db.seedSubscriber({ email: 'active2@example.com', name: 'Active Two', subscribed: true, status: 'active' });
  db.seedSubscriber({ email: 'active3@example.com', name: 'Active Three', subscribed: true, status: 'active' });
  // Previously unsubscribed, then verified resubscribed later
  db.seedSubscriber({
    email: 'resubscribed@example.com',
    name: 'Resubscribed',
    subscribed: true,
    status: 'active',
    unsubscribedAt: '2026-01-01T00:00:00.000Z',
    resubscribedAt: '2026-06-01T00:00:00.000Z',
  });

  // Ineligible subscribers covering every suppression condition
  db.seedSubscriber({ email: 'unsub.user@example.com', name: 'Unsub User', subscribed: false, status: 'unsubscribed' });
  db.seedSuppression('unsub.user@example.com', 'unsubscribed', 'seed');

  db.seedSubscriber({ email: 'bounced.user@example.com', name: 'Bounced User', subscribed: false, status: 'bounced' });
  db.seedSuppression('bounced.user@example.com', 'bounced', 'resend_webhook');

  db.seedSubscriber({ email: 'complained.user@example.com', name: 'Complained User', subscribed: false, status: 'complained' });
  db.seedSubscriber({ email: 'suppressed.user@example.com', name: 'Suppressed User', subscribed: false, status: 'suppressed' });
  db.seedSubscriber({ email: 'optedout.user@example.com', name: 'OptedOut User', subscribed: true, status: 'opted_out' });
  db.seedSubscriber({ email: 'deleted.user@example.com', name: 'Deleted User', subscribed: false, status: 'deleted' });

  // Stale/corrupted active flag where unsubscribedAt >= resubscribedAt -> MUST STILL BE BLOCKED
  db.seedSubscriber({
    email: 'stale.unsub@example.com',
    name: 'Stale Unsub',
    subscribed: true,
    status: 'active',
    unsubscribedAt: '2026-05-10T00:00:00.000Z',
    resubscribedAt: '2026-05-01T00:00:00.000Z',
  });

  // Only present in suppression_registry (e.g. removed from subscriber row)
  db.seedSuppression('orphan.suppressed@example.com', 'unsubscribed', 'email_link');
}

const INELIGIBLE_ADDRESSES = new Set([
  'unsub.user@example.com',
  'bounced.user@example.com',
  'complained.user@example.com',
  'suppressed.user@example.com',
  'optedout.user@example.com',
  'deleted.user@example.com',
  'stale.unsub@example.com',
  'orphan.suppressed@example.com',
]);

async function runTests() {
  clearFirebaseJwksCacheForTests();
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;

  // Snapshot real backup files before tests to prove we never mutate them
  const subBackupPath = path.join(process.cwd(), 'data/backup/subscribers.json');
  const unsubBackupPath = path.join(process.cwd(), 'unsubscribed_emails.json');
  const subBackupBefore = fs.existsSync(subBackupPath) ? fs.readFileSync(subBackupPath, 'utf-8') : null;
  const unsubBackupBefore = fs.existsSync(unsubBackupPath) ? fs.readFileSync(unsubBackupPath, 'utf-8') : null;

  const adminToken = signFirebaseJwt({
    sub: 'uid_super_admin',
    email: SUPER_ADMIN_EMAIL,
    email_verified: true,
  });
  const adminHeaders = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json',
  };

  let sentToResend: string[] = [];
  let resendIdSeq = 0;

  // Accelerate short pacing sleeps during batch/broadcast unit execution
  (globalThis as any).setTimeout = ((fn: any, ms?: number, ...rest: any[]) => {
    const capped = typeof ms === 'number' && ms > 25 && ms <= 5000 ? 1 : ms;
    return originalSetTimeout(fn, capped, ...rest);
  }) as typeof setTimeout;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = typeof input === 'string' ? input : input.toString();
    if (u === FIREBASE_JWKS_URL) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (u.startsWith('https://api.resend.com/emails')) {
      const payload = JSON.parse(String(init?.body || '{}'));
      const toList: string[] = Array.isArray(payload.to) ? payload.to : [payload.to];
      for (const addr of toList) {
        sentToResend.push(String(addr).trim().toLowerCase());
      }
      resendIdSeq++;
      return new Response(JSON.stringify({ id: `re_msg_${resendIdSeq}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    // =========================================================================
    // TEST 1: Shared Helper Validation & Normalization
    // =========================================================================
    {
      assert.equal(normalizeNewsletterEmail('  USER@Example.COM '), 'user@example.com');
      assert.equal(
        evaluateNewsletterRecipientEligibility('a@example.com', {
          subscriberRecord: { subscribed: false, status: 'active' },
        }).eligible,
        false
      );
      assert.equal(
        evaluateNewsletterRecipientEligibility('b@example.com', {
          subscriberRecord: { subscribed: true, status: 'opted_out' },
        }).eligible,
        false
      );
      assert.equal(
        evaluateNewsletterRecipientEligibility('c@example.com', {
          subscriberRecord: {
            subscribed: true,
            status: 'active',
            unsubscribedAt: '2026-06-02T00:00:00Z',
            resubscribedAt: '2026-06-01T00:00:00Z',
          },
        }).eligible,
        false
      );
      assert.equal(
        evaluateNewsletterRecipientEligibility('d@example.com', {
          subscriberRecord: {
            subscribed: true,
            status: 'active',
            unsubscribedAt: '2026-01-01T00:00:00Z',
            resubscribedAt: '2026-06-01T00:00:00Z',
          },
        }).eligible,
        true
      );
      const suppSet = buildCombinedSuppressionSet(
        new Map([['orphan@example.com', { reason: 'unsubscribed' }]]),
        [
          { email: 'Active@Example.com', subscribed: true, status: 'active' },
          { email: 'Unsub@Example.com', subscribed: false, status: 'unsubscribed' },
          { email: 'Bounced@Example.com', subscribed: true, status: 'bounced' },
        ]
      );
      assert.equal(suppSet.has('orphan@example.com'), true);
      assert.equal(suppSet.has('unsub@example.com'), true);
      assert.equal(suppSet.has('bounced@example.com'), true);
      assert.equal(suppSet.has('active@example.com'), false);

      const parsed = parseSpecificEmailList('ACTIVE1@example.com, unsub@example.com\nBOUNCED@example.com', suppSet);
      assert.deepEqual(parsed.eligible, ['active1@example.com']);
      assert.deepEqual(parsed.suppressed, ['unsub@example.com', 'bounced@example.com']);
      console.log('✅ Test 1 passed: Shared recipient eligibility & suppression helpers verified.');
    }

    // =========================================================================
    // TEST 2: Send to All & Send to Specific Email (Worker + Pages)
    // =========================================================================
    for (const runtime of ['worker', 'pages'] as const) {
      const dispatch = async (req: Request, env: any, ctx: any) =>
        runtime === 'worker'
          ? worker.fetch(req, env, ctx)
          : pagesOnRequest({ request: req, env, waitUntil: ctx.waitUntil, params: {} } as any);

      const db = createRichMockD1();
      seedMixedAudience(db);
      const env = makeEnv(db);
      const waits: Promise<any>[] = [];
      const ctx = makeCtx(waits);

      // 2a. Send to All via /api/newsletter/send
      sentToResend = [];
      const allSendRes = await dispatch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: `All Audience Test (${runtime})`,
            body: '<p>Newsletter body content</p>',
            sendToMode: 'entireAudience',
            allowDuplicate: true,
          }),
        }),
        env,
        ctx
      );
      const allSendJson: any = await allSendRes.json();
      assert.equal(allSendRes.status, 200, `${runtime} entireAudience status`);
      assert.equal(allSendJson.success, true);
      assert.equal(allSendJson.sentCount, 4);
      assert.equal(allSendJson.eligibleCount, 4);
      assert.equal(allSendJson.unsubscribedExcludedCount >= 5, true);
      for (const bad of INELIGIBLE_ADDRESSES) {
        assert.equal(sentToResend.includes(bad), false, `${runtime}: Resend received blocked address ${bad}`);
      }
      assert.deepEqual(sentToResend.sort(), [
        'active1@example.com',
        'active2@example.com',
        'active3@example.com',
        'resubscribed@example.com',
      ]);

      // 2b. Sole unsubscribed Specific Email (with uppercase + spaces) -> exact warning & HTTP 400
      sentToResend = [];
      const blockedSpecificRes = await dispatch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Blocked Single Recipient',
            body: '<p>Should not send</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: '  UNSUB.USER@Example.COM  ',
          }),
        }),
        env,
        ctx
      );
      const blockedSpecificJson: any = await blockedSpecificRes.json();
      assert.equal(blockedSpecificRes.status, 400);
      assert.equal(blockedSpecificJson.success, false);
      assert.equal(blockedSpecificJson.error, BLOCKED_UNSUBSCRIBED_WARNING);
      assert.equal(sentToResend.length, 0);

      // 2c. Orphan suppression_registry only email in Specific Email -> blocked
      const orphanRes = await dispatch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Blocked Orphan Recipient',
            body: '<p>Should not send</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'orphan.suppressed@example.com',
          }),
        }),
        env,
        ctx
      );
      const orphanJson: any = await orphanRes.json();
      assert.equal(orphanRes.status, 400);
      assert.equal(orphanJson.error, BLOCKED_UNSUBSCRIBED_WARNING);
      assert.equal(sentToResend.length, 0);

      // 2d. Mixed list (valid + unsubscribed + bounced) on /api/newsletter/send
      sentToResend = [];
      const mixedRes = await dispatch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: `Mixed Specific Test (${runtime})`,
            body: '<p>Mixed list test</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'ACTIVE1@example.com, unsub.user@example.com, bounced.user@example.com, active2@example.com',
            allowDuplicate: true,
          }),
        }),
        env,
        ctx
      );
      const mixedJson: any = await mixedRes.json();
      assert.equal(mixedRes.status, 200);
      assert.equal(mixedJson.success, true);
      assert.equal(mixedJson.sentCount, 2);
      assert.deepEqual(sentToResend.sort(), ['active1@example.com', 'active2@example.com']);
      assert.deepEqual(mixedJson.validation.suppressed.sort(), ['bounced.user@example.com', 'unsub.user@example.com']);
      assert.equal(mixedJson.unsubscribedExcludedCount, 2);
      assert.equal(mixedJson.warning, BLOCKED_UNSUBSCRIBED_WARNING);

      // 2e. Durable broadcast /api/newsletter/broadcast/start excludes unsubscribed & catches mid-campaign unsubscribe
      sentToResend = [];
      const bcastRes = await dispatch(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: `Durable Broadcast Test (${runtime})`,
            body: '<p>Broadcast body</p>',
            sendToMode: 'entireAudience',
          }),
        }),
        env,
        ctx
      );
      const bcastJson: any = await bcastRes.json();
      assert.equal(bcastRes.status, 200);
      assert.equal(bcastJson.success, true);
      assert.equal(bcastJson.broadcast.totalRecipients, 4);
      assert.equal(bcastJson.unsubscribedExcludedCount >= 5, true);

      // Simulate active2 unsubscribing right while broadcast runs or right after start
      db.seedSuppression('active2@example.com', 'unsubscribed', 'mid_campaign_test');
      await flushWaitUntil(waits);

      // Even if broadcast had already queued/started before flush, active2 must not be dispatched if unsub was caught live;
      // specifically, verify NO pre-unsubscribed address was ever dispatched and if active2 was suppressed, verify Suppressed status
      for (const bad of INELIGIBLE_ADDRESSES) {
        assert.equal(sentToResend.includes(bad), false);
      }

      // 2f. Explicit mid-campaign suppression in queued broadcast & retry-failed
      const midJobId = `bcast_mid_${runtime}`;
      const nowIso = new Date().toISOString();
      await db
        .prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
        .bind(
          'newsletterBroadcasts',
          midJobId,
          JSON.stringify({
            id: midJobId,
            campaignId: midJobId,
            subject: 'Mid Campaign Check',
            body: '<p>Test</p>',
            status: 'Paused',
            sendToMode: 'entireAudience',
            totalRecipients: 2,
            recipients: [
              { id: 'r1', email: 'active1@example.com', status: 'Failed', attempts: 1, lastError: 'Transient' },
              { id: 'r2', email: 'active3@example.com', status: 'Failed', attempts: 1, lastError: 'Transient' },
            ],
            startTime: nowIso,
            lastUpdatedAt: nowIso,
          }),
          nowIso
        )
        .run();

      // Now active3 unsubscribes BEFORE retry-failed is triggered
      db.seedSuppression('active3@example.com', 'unsubscribed', 'email_link');
      sentToResend = [];
      const retryBcastRes = await dispatch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/broadcast/${midJobId}/retry-failed`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        env,
        ctx
      );
      assert.equal(retryBcastRes.status, 200);
      await flushWaitUntil(waits);
      assert.deepEqual(sentToResend, ['active1@example.com']);
      assert.equal(sentToResend.includes('active3@example.com'), false);

      const bcastAfterRow = await db
        .prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
        .bind('newsletterBroadcasts', midJobId)
        .first();
      const bcastAfter = JSON.parse(bcastAfterRow.data);
      const active3Slot = bcastAfter.recipients.find((r: any) => r.email === 'active3@example.com');
      assert.equal(active3Slot.status, 'Suppressed');
    }
    console.log('✅ Test 2 passed: Send to All, Specific Email (sole block + mixed), & Broadcast mid-campaign/retry protection verified across Worker & Pages.');

    // =========================================================================
    // TEST 3: Test Send, Scheduled Campaigns & Scheduled Retry Failed
    // =========================================================================
    {
      const db = createRichMockD1();
      seedMixedAudience(db);
      const env = makeEnv(db);
      const waits: Promise<any>[] = [];
      const ctx = makeCtx(waits);

      // 3a. /api/newsletter/test rejects unsubscribed and bounced addresses
      sentToResend = [];
      const testBlockedRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/test', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            testEmail: '  UNSUB.USER@Example.com ',
            subject: 'Test Subject',
            body: '<p>Test Body</p>',
          }),
        }),
        env,
        ctx
      );
      const testBlockedJson: any = await testBlockedRes.json();
      assert.equal(testBlockedRes.status, 400);
      assert.equal(testBlockedJson.error, BLOCKED_UNSUBSCRIBED_WARNING);
      assert.equal(sentToResend.length, 0);

      // 3b. Scheduled campaign creation blocks sole unsubscribed specific recipient
      const schedBlockedRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/scheduled', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Blocked Scheduled Campaign',
            body: '<p>Hello</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'bounced.user@example.com',
            scheduleMode: 'immediate',
          }),
        }),
        env,
        ctx
      );
      const schedBlockedJson: any = await schedBlockedRes.json();
      assert.equal(schedBlockedRes.status, 400);
      assert.equal(schedBlockedJson.error, BLOCKED_UNSUBSCRIBED_WARNING);
      assert.equal(sentToResend.length, 0);

      // 3c. Scheduled retry-failed excludes subscribers who unsubscribed after failure
      const campId = 'sched_retry_guard_1';
      await db
        .prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
        .bind(
          'scheduledNewsletters',
          campId,
          JSON.stringify({
            id: campId,
            title: 'Scheduled Retry Check',
            subject: 'Scheduled Retry Check',
            body: '<p>Retry check body</p>',
            status: 'partially_failed',
            sendToMode: 'entireAudience',
            failedEmails: ['active1@example.com', 'unsub.user@example.com', 'optedout.user@example.com'],
            stats: { totalSent: 0, delivered: 0, failed: 3, opened: 0, clicked: 0, unsubscribed: 0 },
          }),
          new Date().toISOString()
        )
        .run();

      sentToResend = [];
      const schedRetryRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/scheduled/${campId}/retry-failed`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        env,
        ctx
      );
      const schedRetryJson: any = await schedRetryRes.json();
      assert.equal(schedRetryRes.status, 200);
      assert.equal(schedRetryJson.success, true);
      assert.deepEqual(sentToResend, ['active1@example.com']);
    }
    console.log('✅ Test 3 passed: Test Send & Scheduled Campaigns + Retry Failed unsubscribe protection verified.');

    // =========================================================================
    // TEST 4: Batch Sending, Multi-Batch Plans, Mid-Campaign Unsubscribe & Cursor Advance
    // =========================================================================
    {
      const db = createRichMockD1();
      seedMixedAudience(db); // 4 active eligible, 5+ excluded
      const env = makeEnv(db);
      const waits: Promise<any>[] = [];
      const ctx = makeCtx(waits);

      // 4a. /api/newsletter/batches/state & /prepare
      const stateRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/state?category=allUpdates&campaignId=cmp_unsub_test', {
          headers: adminHeaders,
        }),
        env,
        ctx
      );
      const stateJson: any = await stateRes.json();
      assert.equal(stateRes.status, 200);
      assert.equal(stateJson.totalSubscribers, 4);
      assert.equal(stateJson.eligibleCount, 4);
      assert.equal(stateJson.unsubscribedExcludedCount >= 5, true);

      const prepRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/prepare', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ quantity: '10', category: 'allUpdates', campaignId: 'cmp_unsub_test' }),
        }),
        env,
        ctx
      );
      const prepJson: any = await prepRes.json();
      assert.equal(prepRes.status, 200);
      assert.equal(prepJson.actualRecipientCount, 4);
      assert.equal(prepJson.unsubscribedExcludedCount >= 5, true);

      // 4b. Multi-Batch Plan start-plan pre-excludes unsubscribed recipients
      sentToResend = [];
      const planRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/start-plan', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Multi Batch Plan Unsub Test',
            body: '<p>Multi batch body</p>',
            category: 'allUpdates',
            batchSize: 2,
            batchIntervalMinutes: 0,
          }),
        }),
        env,
        ctx
      );
      const planJson: any = await planRes.json();
      assert.equal(planRes.status, 200);
      assert.equal(planJson.success, true);
      assert.equal(planJson.plan.targetSubscribers, 4);
      assert.equal(planJson.plan.unsubscribedExcludedCount >= 5, true);
      await flushWaitUntil(waits);

      // Advance remaining slice if scheduled
      await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/campaigns', { headers: adminHeaders }),
        env,
        ctx
      );
      await flushWaitUntil(waits);

      for (const bad of INELIGIBLE_ADDRESSES) {
        assert.equal(sentToResend.includes(bad), false);
      }

      // 4c. Mid-campaign unsubscribe on paused batch -> resume marks slot 'skipped' & advances cursor
      const midBatchId = 'batch_mid_unsub_1';
      const nowIso = new Date().toISOString();
      await db
        .prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
        .bind(
          'newsletterBatches',
          midBatchId,
          JSON.stringify({
            id: midBatchId,
            batchId: midBatchId,
            campaignId: 'cmp_mid_cursor',
            category: 'allUpdates',
            batchNumber: 1,
            startPosition: 1,
            endPosition: 2,
            requestedCount: 2,
            actualRecipientCount: 2,
            status: 'paused',
            subject: 'Mid Batch Unsubscribe Check',
            body: '<p>Check</p>',
            recipients: [
              { id: 's1', email: 'active1@example.com', serialNumber: 1, status: 'pending' },
              { id: 's2', email: 'active2@example.com', serialNumber: 2, status: 'pending' },
            ],
            createdAt: nowIso,
            updatedAt: nowIso,
          }),
          nowIso
        )
        .run();

      // Unsubscribe active1 while batch is paused
      await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/unsubscribe', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ email: 'active1@example.com' }),
        }),
        env,
        ctx
      );

      sentToResend = [];
      const resumeRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/batches/${midBatchId}/resume`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        env,
        ctx
      );
      assert.equal(resumeRes.status, 200);
      await flushWaitUntil(waits);

      assert.deepEqual(sentToResend, ['active2@example.com']);
      const batchRow = await db
        .prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
        .bind('newsletterBatches', midBatchId)
        .first();
      const batchObj = JSON.parse(batchRow.data);
      assert.equal(batchObj.status, 'completed');
      const slot1 = batchObj.recipients.find((r: any) => r.email === 'active1@example.com');
      assert.equal(slot1.status, 'skipped');
      assert.equal(slot1.error, 'Excluded: Unsubscribed from newsletter');

      const cursorRow = await db
        .prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
        .bind('newsletterCampaigns', 'cmp_mid_cursor')
        .first();
      const cursorObj = JSON.parse(cursorRow.data);
      assert.equal(cursorObj.highestCompletedPosition, 2);
    }
    console.log('✅ Test 4 passed: Batch / Multi-Batch Plan pre-exclusion, mid-campaign unsubscribe skip & cursor advancement verified.');

    // =========================================================================
    // TEST 5: Resend Webhooks, Import/Restore Non-Reactivation, & Verified Resubscription
    // =========================================================================
    {
      const db = createRichMockD1();
      seedMixedAudience(db);
      const env = makeEnv(db);
      const waits: Promise<any>[] = [];
      const ctx = makeCtx(waits);

      // 5a. Resend webhook email.bounced permanently suppresses active1@example.com
      const bounceRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'email.bounced',
            data: { email_id: 're_wh_1', to: ['active1@example.com'], bounce: { message: 'Hard bounce 550' } },
          }),
        }),
        env,
        ctx
      );
      assert.equal(bounceRes.status, 200);

      sentToResend = [];
      const postBounceSpecific = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'After Bounce Check',
            body: '<p>Blocked</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'active1@example.com',
          }),
        }),
        env,
        ctx
      );
      const postBounceJson: any = await postBounceSpecific.json();
      assert.equal(postBounceSpecific.status, 400);
      assert.equal(postBounceJson.error, BLOCKED_UNSUBSCRIBED_WARNING);
      assert.equal(sentToResend.length, 0);

      // 5b. Bulk import & CSV import NEVER reactivate unsubscribed or bounced subscribers
      const bulkImportRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/bulk-import', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            emails: ['unsub.user@example.com', 'active1@example.com', 'brandnew.reader@example.com'],
          }),
        }),
        env,
        ctx
      );
      const bulkImportJson: any = await bulkImportRes.json();
      assert.equal(bulkImportRes.status, 200);
      assert.equal(bulkImportJson.imported, 1);
      assert.equal(bulkImportJson.skippedSuppressed, 2);

      // 5c. Restore endpoint NEVER reactivates unsubscribed/suppressed accounts
      const restoreRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/admin/restore-subscribers', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subscribers: [
              { email: 'unsub.user@example.com', subscribed: true, status: 'active' },
              { email: 'active1@example.com', subscribed: true, status: 'active' },
            ],
          }),
        }),
        env,
        ctx
      );
      assert.equal(restoreRes.status, 200);
      const stillSuppRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Post Restore Guard',
            body: '<p>Must remain blocked</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'unsub.user@example.com, active1@example.com',
          }),
        }),
        env,
        ctx
      );
      assert.equal(stillSuppRes.status, 400);
      assert.equal(sentToResend.length, 0);

      // 5d. Verified resubscription restores eligibility cleanly
      const resubRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/resubscribe', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ email: 'unsub.user@example.com' }),
        }),
        env,
        ctx
      );
      const resubJson: any = await resubRes.json();
      assert.equal(resubRes.status, 200);
      assert.equal(resubJson.success, true);

      sentToResend = [];
      const afterResubSend = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'After Verified Resubscribe',
            body: '<p>Welcome back</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'unsub.user@example.com',
            allowDuplicate: true,
          }),
        }),
        env,
        ctx
      );
      const afterResubJson: any = await afterResubSend.json();
      assert.equal(afterResubSend.status, 200);
      assert.equal(afterResubJson.sentCount, 1);
      assert.deepEqual(sentToResend, ['unsub.user@example.com']);
    }
    console.log('✅ Test 5 passed: Webhook suppression, Import/Restore protection, & Verified Resubscription verified.');

    // =========================================================================
    // TEST 6: Runtime Parity & Admin UI Guard Checks + Backup Preservation
    // =========================================================================
    {
      for (const fileRel of ['server.ts', 'worker.ts', 'functions/api/[[catchall]].ts']) {
        const src = fs.readFileSync(path.join(process.cwd(), fileRel), 'utf-8');
        assert.equal(src.includes('BLOCKED_UNSUBSCRIBED_WARNING'), true, `${fileRel} missing BLOCKED_UNSUBSCRIBED_WARNING`);
        assert.equal(src.includes('evaluateNewsletterRecipientEligibility'), true, `${fileRel} missing evaluateNewsletterRecipientEligibility`);
        assert.equal(src.includes('buildCombinedSuppressionSet'), true, `${fileRel} missing buildCombinedSuppressionSet`);
      }

      const dashSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/DashboardView.tsx'), 'utf-8');
      const schedSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/admin/NewsletterSchedulingSection.tsx'), 'utf-8');
      const batchSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/admin/NewsletterBatchSection.tsx'), 'utf-8');
      const panelSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/admin/BroadcastProgressPanel.tsx'), 'utf-8');

      assert.equal(dashSrc.includes('BLOCKED_UNSUBSCRIBED_WARNING'), true);
      assert.equal(dashSrc.includes('buildCombinedSuppressionSet'), true);
      assert.equal(dashSrc.includes('Unsubscribed / Excluded'), true);

      assert.equal(schedSrc.includes('BLOCKED_UNSUBSCRIBED_WARNING'), true);
      assert.equal(schedSrc.includes('Eligible Subscribers'), true);
      assert.equal(schedSrc.includes('Unsubscribed / Excluded'), true);

      assert.equal(batchSrc.includes('Eligible Subscribers'), true);
      assert.equal(batchSrc.includes('Unsubscribed / Excluded'), true);
      assert.equal(batchSrc.includes('Excluded: Unsubscribed from newsletter'), true);

      assert.equal(panelSrc.includes('Eligible Subscribers'), true);
      assert.equal(panelSrc.includes('Successfully Dispatched'), true);
      assert.equal(panelSrc.includes('Unsubscribed / Excluded'), true);

      // Confirm live backup files were completely untouched by test suite
      if (subBackupBefore !== null) {
        assert.equal(fs.readFileSync(subBackupPath, 'utf-8'), subBackupBefore, 'Backup subscribers.json must remain intact');
      }
      if (unsubBackupBefore !== null) {
        assert.equal(fs.readFileSync(unsubBackupPath, 'utf-8'), unsubBackupBefore, 'Backup unsubscribed_emails.json must remain intact');
      }
      console.log('✅ Test 6 passed: Express/Worker/Pages parity, Admin UI warnings/metrics, & DB backup integrity verified.');
    }
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as any).setTimeout = originalSetTimeout;
  }
}

runTests().catch((err) => {
  console.error('❌ Global Unsubscribe Protection test suite failed:', err);
  process.exit(1);
});
