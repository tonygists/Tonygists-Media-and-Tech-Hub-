/**
 * Regression Tests for Newsletter Sending Queue Recovery & Live Preview Rendering
 * Verifies:
 * 1. Chunk lease heartbeat stability during 2s /api/newsletter/broadcast/active polls (Worker + Pages)
 * 2. Multi-chunk execution without and with INTERNAL_CONTINUATION_SECRET (zero duplicates, 100% completion, subscribers untouched)
 * 3. Resend 429 retry recovery + global 401/403 fast-fail with persisted errorMessage
 * 4. /api/newsletter/preview & renderNewsletterEmailHtml light/dark responsive output + non-blocking warnings
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import { clearFirebaseJwksCacheForTests, SUPER_ADMIN_EMAIL } from '../src/lib/firebaseTokenVerifier';
import { renderNewsletterEmailHtml } from '../src/lib/newsletterScheduling';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-dispatch-preview-key-2026';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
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

function createInMemoryD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<
    string,
    { id: string; email: string; name: string; data: string; status: string; subscribed_at: string; updated_at: string }
  >();
  const suppressions = new Map<
    string,
    { id: string; email: string; reason: string; source: string; created_at: string; updated_at: string }
  >();
  const newsletterLogs = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    subscribers,
    suppressions,
    newsletterLogs,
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
          if (/^INSERT INTO documents/i.test(norm) || /^INSERT OR REPLACE INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            docs.set(docKey(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            docs.delete(docKey(String(collection), String(id)));
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(norm) || /^INSERT OR REPLACE INTO subscribers/i.test(norm)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            subscribers.set(String(email).toLowerCase(), {
              id: String(id),
              email: String(email).toLowerCase(),
              name: String(name || ''),
              data: String(data),
              status: String(status),
              subscribed_at: String(subscribed_at),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^INSERT INTO suppression_registry/i.test(norm)) {
            const [id, email, reason, source, created_at, updated_at] = args;
            suppressions.set(String(email).toLowerCase(), {
              id: String(id),
              email: String(email).toLowerCase(),
              reason: String(reason),
              source: String(source),
              created_at: String(created_at),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^INSERT INTO newsletter_logs/i.test(norm)) {
            const [id, recipient, subject, status, data, created_at] = args;
            newsletterLogs.set(String(id), { id, recipient, subject, status, data, created_at });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            const row = docs.get(docKey(String(collection), String(id)));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT id FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            const row = docs.get(docKey(String(collection), String(id)));
            return row ? { id: row.id } : null;
          }
          if (/^SELECT \* FROM suppression_registry WHERE email = \?/i.test(norm)) {
            return suppressions.get(String(args[0]).toLowerCase()) || null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? LIMIT \? OFFSET \?/i.test(norm)) {
            const [collection, limit, offset] = args;
            const matched = Array.from(docs.values())
              .filter((r) => r.collection === String(collection))
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000))
              .map((r) => ({ data: r.data }));
            return { results: matched };
          }
          if (/^SELECT (id,\s*)?data FROM documents WHERE collection = \?/i.test(norm)) {
            const [collection] = args;
            const matched = Array.from(docs.values())
              .filter((r) => r.collection === String(collection))
              .map((r) => ({ id: r.id, data: r.data }));
            return { results: matched };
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
}

function seedSubscribers(db: ReturnType<typeof createInMemoryD1>, count: number) {
  for (let i = 1; i <= count; i++) {
    const email = `subscriber_${i}@tonygists-readers.example`;
    const id = `sub_dispatch_${i}`;
    const now = new Date(2026, 2, 1, 0, 0, i).toISOString();
    const rec = {
      id,
      email,
      name: `Subscriber ${i}`,
      subscribed: true,
      status: 'active',
      subscribedAt: now,
      updatedAt: now,
    };
    db.subscribers.set(email, {
      id,
      email,
      name: rec.name,
      data: JSON.stringify(rec),
      status: 'active',
      subscribed_at: now,
      updated_at: now,
    });
    db.docs.set(`subscribers::${id}`, {
      collection: 'subscribers',
      id,
      data: JSON.stringify(rec),
      updated_at: now,
    });
  }
}

async function runTests() {
  console.log('===================================================================');
  console.log('RUNNING NEWSLETTER DISPATCH & LIVE PREVIEW REGRESSION TESTS');
  console.log('===================================================================\n');

  const originalFetch = globalThis.fetch;
  let resendBehavior: 'ok' | 'rate_limit_once' | 'unauthorized_401' = 'ok';
  const dispatchedEmails: string[] = [];
  let rateLimitedOnceFor = new Set<string>();

  let activeTarget:
    | { kind: 'worker'; env: any; ctx: { waitUntil: (p: Promise<any>) => void } }
    | { kind: 'pages'; env: any; ctx: { waitUntil: (p: Promise<any>) => void } }
    | null = null;

  globalThis.fetch = async (input: any, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith(FIREBASE_JWKS_URL)) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (
      url.startsWith('https://www.tonygists.name.ng/api/newsletter/broadcast/') &&
      url.endsWith('/continue') &&
      activeTarget
    ) {
      const req = new Request(url, init);
      if (activeTarget.kind === 'worker') {
        return worker.fetch(req, activeTarget.env, activeTarget.ctx as any);
      }
      return pagesOnRequest({ request: req, env: activeTarget.env, waitUntil: activeTarget.ctx.waitUntil });
    }
    if (url === 'https://api.resend.com/emails') {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const toEmail = String(Array.isArray(body.to) ? body.to[0] : body.to || '').toLowerCase();

      if (resendBehavior === 'unauthorized_401') {
        return new Response(JSON.stringify({ statusCode: 401, message: 'API key is invalid' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (resendBehavior === 'rate_limit_once' && !rateLimitedOnceFor.has(toEmail)) {
        rateLimitedOnceFor.add(toEmail);
        return new Response(JSON.stringify({ message: 'Too many requests' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'retry-after': '0' },
        });
      }

      dispatchedEmails.push(toEmail);
      return new Response(JSON.stringify({ id: `msg_${dispatchedEmails.length}_${toEmail}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: `Unexpected test fetch ${url}` }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    clearFirebaseJwksCacheForTests();
    const superAdminToken = signFirebaseJwt({
      email: SUPER_ADMIN_EMAIL,
      email_verified: true,
      sub: 'JgLQSdKwHhcRL3nmXi9sZwhvgNj1',
    });

    // TEST 1: Chunk lease protection against 2s /active polling + Poll-driven continuation WITHOUT INTERNAL_CONTINUATION_SECRET
    for (const kind of ['worker', 'pages'] as const) {
      resendBehavior = 'ok';
      dispatchedEmails.length = 0;

      const db = createInMemoryD1();
      seedSubscribers(db, 30);
      const env = { DB: db, RESEND_API_KEY: 're_test_valid', FIREBASE_PROJECT_ID };
      const pendingWait: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => pendingWait.push(p) };
      activeTarget = { kind, env, ctx };

      const call = (req: Request) =>
        kind === 'worker'
          ? worker.fetch(req, env as any, ctx as any)
          : pagesOnRequest({ request: req, env: env as any, waitUntil: ctx.waitUntil });

      const startRes = await call(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          body: JSON.stringify({
            subject: `Multi-Chunk Poll Test (${kind})`,
            heading: 'Reliable Delivery',
            body: '<p>Hello reader, chunked dispatch test.</p>',
            sendToMode: 'entireAudience',
            category: 'allUpdates',
          }),
        })
      );
      assert.equal(startRes.status, 200);
      await Promise.allSettled(pendingWait);
      pendingWait.length = 0;

      // After first chunk (12 emails max), job should be awaiting_next_chunk, NOT stuck at 0
      const active1Res = await call(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        })
      );
      const active1Data = (await active1Res.json()) as any;
      assert.equal(active1Res.status, 200);
      assert.ok(active1Data.broadcast.acceptedCount >= 12, `${kind} first chunk should have accepted >=12 emails`);

      const leaseAfterFirstPoll = active1Data.broadcast.chunkLeaseId;
      assert.equal(active1Data.broadcast.chunkState, 'running', `${kind} active1 should start chunk 2 with running state`);
      assert.equal(pendingWait.length, 1, `${kind} should schedule exactly one chunk in waitUntil`);

      // Poll again immediately WHILE chunk 2 is still running — must NOT steal chunkLeaseId or start an overlapping chunk
      const immediatePollRes = await call(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        })
      );
      const immediatePollData = (await immediatePollRes.json()) as any;
      assert.equal(
        immediatePollData.broadcast.chunkLeaseId,
        leaseAfterFirstPoll,
        `${kind} immediate poll must NOT steal active chunk lease`
      );
      assert.equal(pendingWait.length, 1, `${kind} immediate poll must NOT spawn a duplicate concurrent chunk`);

      await Promise.allSettled(pendingWait);
      pendingWait.length = 0;

      // Continue polling /active up to 6 rounds until all 30 are completed (simulating 2s dashboard poll)
      let finalBroadcast: any = immediatePollData.broadcast;
      for (let round = 0; round < 6 && finalBroadcast.status !== 'Completed'; round++) {
        const pollRes = await call(
          new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
            headers: { Authorization: `Bearer ${superAdminToken}` },
          })
        );
        const pollData = (await pollRes.json()) as any;
        finalBroadcast = pollData.broadcast;
        await Promise.allSettled(pendingWait);
        pendingWait.length = 0;
      }

      const finalRes = await call(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        })
      );
      const finalData = (await finalRes.json()) as any;
      finalBroadcast = finalData.broadcast;

      assert.equal(finalBroadcast.status, 'Completed', `${kind} broadcast should complete across 3 chunks`);
      assert.equal(finalBroadcast.acceptedCount, 30, `${kind} should accept all 30 subscribers`);
      assert.equal(finalBroadcast.pendingCount, 0);
      assert.equal(new Set(dispatchedEmails).size, 30, `${kind} must send to 30 unique recipients`);
      assert.equal(dispatchedEmails.length, 30, `${kind} must dispatch zero duplicate emails`);
      assert.equal(db.subscribers.size, 30, `${kind} must preserve all 30 subscribers untouched`);

      console.log(`✅ TEST 1 (${kind}) PASSED: 30-recipient multi-chunk broadcast completed with 0 duplicates and zero lost leases.`);
    }

    // TEST 2: With INTERNAL_CONTINUATION_SECRET + 429 retry recovery
    {
      resendBehavior = 'rate_limit_once';
      dispatchedEmails.length = 0;
      rateLimitedOnceFor = new Set<string>();

      const db = createInMemoryD1();
      seedSubscribers(db, 16);
      const continuationSecret = crypto.randomBytes(32).toString('base64url');
      const env = {
        DB: db,
        RESEND_API_KEY: 're_test_valid',
        INTERNAL_CONTINUATION_SECRET: continuationSecret,
        FIREBASE_PROJECT_ID,
      };
      const pendingWait: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => pendingWait.push(p) };
      activeTarget = { kind: 'worker', env, ctx };

      const startRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          body: JSON.stringify({
            subject: 'Signed Continuation + 429 Retry Test',
            heading: 'Resilient Dispatch',
            body: '<p>Testing 429 recovery and signed continuation.</p>',
            sendToMode: 'entireAudience',
            category: 'allUpdates',
          }),
        }),
        env as any,
        ctx as any
      );
      assert.equal(startRes.status, 200);
      // Drain all chained waitUntil continuation fetches
      while (pendingWait.length > 0) {
        const batch = pendingWait.splice(0, pendingWait.length);
        await Promise.allSettled(batch);
      }

      const activeRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }),
        env as any,
        ctx as any
      );
      const activeData = (await activeRes.json()) as any;
      assert.equal(activeData.broadcast.status, 'Completed');
      assert.equal(activeData.broadcast.acceptedCount, 16);
      assert.equal(dispatchedEmails.length, 16);

      console.log('✅ TEST 2 PASSED: Signed self-continuation & Resend 429 backoff delivered 16/16 emails cleanly.');
    }

    // TEST 3: Global Resend 401 failure fails fast cleanly with explicit errorMessage (no stuck Sending loop)
    {
      resendBehavior = 'unauthorized_401';
      dispatchedEmails.length = 0;

      for (const kind of ['worker', 'pages'] as const) {
        const db = createInMemoryD1();
        seedSubscribers(db, 10);
        const env = { DB: db, RESEND_API_KEY: 're_invalid_key', FIREBASE_PROJECT_ID };
        const pendingWait: Promise<any>[] = [];
        const ctx = { waitUntil: (p: Promise<any>) => pendingWait.push(p) };
        activeTarget = { kind, env, ctx };

        const call = (req: Request) =>
          kind === 'worker'
            ? worker.fetch(req, env as any, ctx as any)
            : pagesOnRequest({ request: req, env: env as any, waitUntil: ctx.waitUntil });

        const startRes = await call(
          new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
            body: JSON.stringify({
              subject: '401 Failure Surfacing Test',
              body: 'Body content',
              sendToMode: 'entireAudience',
              category: 'allUpdates',
            }),
          })
        );
        assert.equal(startRes.status, 200);
        await Promise.allSettled(pendingWait);

        const activeRes = await call(
          new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/active', {
            headers: { Authorization: `Bearer ${superAdminToken}` },
          })
        );
        const activeData = (await activeRes.json()) as any;
        assert.equal(activeData.broadcast.status, 'Failed', `${kind} 401 should mark broadcast Failed immediately`);
        assert.ok(
          String(activeData.broadcast.errorMessage || '').includes('API key is invalid'),
          `${kind} should record diagnostic errorMessage on job`
        );
        assert.equal(activeData.broadcast.failedCount, 1);
      }

      console.log('✅ TEST 3 PASSED: Resend 401 auth failure surfaces clear errorMessage and stops loop cleanly on Worker & Pages.');
    }

    // TEST 4: Live Preview endpoint & renderNewsletterEmailHtml render light/dark responsive layouts and non-blocking warnings
    {
      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_valid', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };

      for (const kind of ['worker', 'pages'] as const) {
        const call = (req: Request) =>
          kind === 'worker'
            ? worker.fetch(req, env as any, ctx as any)
            : pagesOnRequest({ request: req, env: env as any, waitUntil: ctx.waitUntil });

        for (const theme of ['light', 'dark'] as const) {
          const previewRes = await call(
            new Request('https://www.tonygists.name.ng/api/newsletter/preview', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
              body: JSON.stringify({
                subject: 'Weekly Tech Briefing',
                heading: 'Ecosystem Update',
                body: '<p>Hello reader, read <a href="https://tonygists.name.ng">our latest guide</a>.</p>',
                bannerUrl: 'https://cdn.tonygists.name.ng/banner.jpg',
                emailImages: [{ filename: 'malformed.png', url: 'data:image/png;base64' }],
                buttonLabel: 'Open Platform',
                buttonUrl: 'https://tonygists.name.ng',
                theme,
              }),
            })
          );
          const previewData = (await previewRes.json()) as any;
          assert.equal(previewRes.status, 200, `${kind} preview (${theme}) should succeed with HTTP 200 even if banner warns`);
          assert.equal(previewData.success, true);
          assert.ok(String(previewData.html).includes('Weekly Tech Briefing'));
          assert.ok(String(previewData.html).includes('Ecosystem Update'));
          assert.ok(String(previewData.html).includes('https://tonygists.name.ng'));
          assert.ok(String(previewData.html).includes('Open Platform'));
          assert.ok(Array.isArray(previewData.warnings) && previewData.warnings.length > 0);
        }
      }

      const localDark = renderNewsletterEmailHtml({
        subject: 'Client Instant Preview',
        heading: 'Mobile & Desktop Ready',
        body: '<p>Body with <a href="https://tonygists.name.ng/news">news link</a></p>',
        bannerUrl: 'https://cdn.tonygists.name.ng/banner.jpg',
        buttonLabel: 'Read More',
        buttonUrl: 'https://tonygists.name.ng/news',
        embeddedImages: [{ url: 'https://cdn.tonygists.name.ng/inline.jpg', filename: 'inline.jpg' }],
        imagePosition: 'middle',
        imageDeliveryMethod: 'embed',
        theme: 'dark',
      });
      assert.ok(localDark.includes('#0f172a'));
      assert.ok(localDark.includes('https://cdn.tonygists.name.ng/banner.jpg'));
      assert.ok(localDark.includes('https://cdn.tonygists.name.ng/inline.jpg'));
      assert.ok(localDark.includes('Read More'));
      assert.ok(localDark.includes('Unsubscribe from updates'));

      console.log('✅ TEST 4 PASSED: Newsletter preview endpoints & client HTML renderer produce complete Light/Dark output without blocking errors.');
    }

    console.log('\n🎉 ALL NEWSLETTER DISPATCH & PREVIEW REGRESSION TESTS PASSED!');
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }
}

runTests().catch((err) => {
  console.error('❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
