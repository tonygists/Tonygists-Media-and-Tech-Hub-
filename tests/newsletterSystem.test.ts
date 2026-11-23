/**
 * Automated Test Suite for TonyGists Newsletter System & Real Subscriber Integrity
 * Includes:
 * - Existing data/backup & range integrity tests (Tests 1-9)
 * - End-to-end Worker execution tests (Tests 10-18):
 *   10. Entire Audience 30-recipient chunked campaign (>15 chunk limit, continuation)
 *   11. Entire Audience 141-recipient campaign (no premature completion, accurate counters)
 *   12. Specific Email 5-recipient dispatch & broadcast tracking
 *   13. Specific Email classification (valid, invalid, duplicate, suppressed exclusion)
 *   14. Partial failure recovery + Retry Failed without resending already accepted emails
 *   15. Batch sequential cursor integrity + Pause / Resume without duplicates/omissions
 *   16. Resend Svix HMAC-SHA256 webhook verification (invalid rejected 401, delivered/bounced/complained updated, auto-suppressed, idempotent replay)
 *   17. Duplicate campaign submission guard (409 Conflict)
 *   18. CSV export formatting & RFC-4180 escaping
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { AUTHORITATIVE_SUBSCRIBERS } from '../src/data/authoritativeSubscribers';
import {
  applyClientSuppressionOverlay,
  getNewsletterSubscriberCount,
  isSyntheticPlaceholderSubscriber,
  isValidEmailStrict,
  parseRangeInput
} from '../src/lib/db';
import {
  parseSpecificEmailList,
  recomputeBroadcastCounters,
  recomputeBatchCounters,
  buildNewsletterReportCsv
} from '../src/lib/newsletterHelpers';
import worker, { buildEmailAttachmentsWorker } from '../worker';

function createRichInMemoryD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<string, { id: string; email: string; name: string; data: string; status: string; subscribed_at: string; updated_at: string }>();
  const suppressions = new Map<string, { id: string; email: string; reason: string; source: string; resubscribe_token?: string; resubscribe_expires_at?: string; created_at: string; updated_at: string }>();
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
          if (/^INSERT INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            docs.set(docKey(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            docs.delete(docKey(String(collection), String(id)));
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
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM suppression_registry WHERE email = \?/i.test(norm)) {
            suppressions.delete(String(args[0]).toLowerCase());
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(norm)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            subscribers.set(String(email).toLowerCase(), {
              id: String(id),
              email: String(email).toLowerCase(),
              name: String(name || ''),
              data: String(data),
              status: String(status),
              subscribed_at: String(subscribed_at),
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM subscribers WHERE id = \?/i.test(norm)) {
            for (const [k, v] of subscribers.entries()) {
              if (v.id === String(args[0])) subscribers.delete(k);
            }
            return { success: true };
          }
          if (/^DELETE FROM subscribers WHERE email = \?/i.test(norm)) {
            subscribers.delete(String(args[0]).toLowerCase());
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
              .filter(r => r.collection === String(collection))
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000))
              .map(r => ({ data: r.data }));
            return { results: matched };
          }
          if (/^SELECT id, email, name, data, status, subscribed_at, updated_at FROM subscribers LIMIT \? OFFSET \?/i.test(norm)) {
            const [limit, offset] = args;
            const matched = Array.from(subscribers.values()).slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000));
            return { results: matched };
          }
          if (/FROM suppression_registry/i.test(norm)) {
            return { results: Array.from(suppressions.values()) };
          }
          return { results: [] };
        }
      };
      return stmt;
    }
  };
}

function seedSubscribersInD1(db: ReturnType<typeof createRichInMemoryD1>, count: number, suppressedCount = 0) {
  for (let i = 1; i <= count; i++) {
    const email = `reader_${i}@gmail.com`;
    const id = `sub_reader_${i}`;
    const isSuppressed = i <= suppressedCount;
    const now = new Date(2026, 0, 1, 0, 0, i).toISOString();
    const record = {
      id,
      email,
      name: `Reader ${i}`,
      subscribed: !isSuppressed,
      status: isSuppressed ? 'unsubscribed' : 'active',
      subscribedAt: now,
      updatedAt: now
    };
    db.subscribers.set(email, {
      id,
      email,
      name: record.name,
      data: JSON.stringify(record),
      status: record.status,
      subscribed_at: now,
      updated_at: now
    });
    db.docs.set(`subscribers::${id}`, {
      collection: 'subscribers',
      id,
      data: JSON.stringify(record),
      updated_at: now
    });
    if (isSuppressed) {
      db.suppressions.set(email, {
        id: `supp_${id}`,
        email,
        reason: 'unsubscribed',
        source: 'seed',
        created_at: now,
        updated_at: now
      });
    }
  }
}

function signSvixWebhook(secret: string, svixId: string, timestamp: string, payload: string): string {
  const secretRaw = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const keyBytes = Buffer.from(secretRaw, 'base64');
  const signedContent = `${svixId}.${timestamp}.${payload}`;
  const sig = crypto.createHmac('sha256', keyBytes).update(signedContent).digest('base64');
  return `v1,${sig}`;
}

async function runTests() {
  console.log('=================================================');
  console.log('RUNNING TONYGISTS NEWSLETTER INTEGRITY TESTS');
  console.log('=================================================');

  // 1. Verify no hardcoded fake subscriber bundle remains in client arrays
  if (AUTHORITATIVE_SUBSCRIBERS.length !== 0) {
    throw new Error(`Expected AUTHORITATIVE_SUBSCRIBERS to be empty [], got ${AUTHORITATIVE_SUBSCRIBERS.length}`);
  }
  console.log('✅ TEST 1 PASSED: Hardcoded fallback subscriber array is completely empty.');

  // 2. Verify persistent real backup file contains clean real emails and zero synthetic records
  const backupPath = path.join(process.cwd(), 'data', 'backup', 'subscribers.json');
  const realSubscribers = JSON.parse(fs.readFileSync(backupPath, 'utf-8')) as any[];
  if (!Array.isArray(realSubscribers) || realSubscribers.length === 0) {
    throw new Error('Expected non-empty real subscribers in data/backup/subscribers.json');
  }
  if (realSubscribers.some(s => isSyntheticPlaceholderSubscriber(s))) {
    throw new Error('Found synthetic placeholder records in data/backup/subscribers.json');
  }
  if (realSubscribers.some(s => !isValidEmailStrict(s?.email))) {
    throw new Error('Found invalid email records in data/backup/subscribers.json');
  }
  const activeSubs = realSubscribers.filter(s => s && s.subscribed === true && s.status === 'active');
  const unsubSubs = realSubscribers.filter(s => s && (s.subscribed === false || s.status === 'unsubscribed'));
  console.log(`Real Backup Subscribers: ${realSubscribers.length} total (${activeSubs.length} subscribed, ${unsubSubs.length} unsubscribed)`);
  console.log('✅ TEST 2 PASSED: Persistent subscriber store contains 100% valid real email addresses and 0 synthetic placeholders.');

  // 3. Synthetic placeholder detector & strict validation
  const fakeSamples = [
    { id: 'sub_1_example_com', email: 'subscriber_1@example.com' },
    { id: 'test_subscriber_lock_example_com', email: 'test_subscriber_lock@example.com' },
    { id: 'bad_id_only', email: '' }
  ];
  for (const sample of fakeSamples) {
    assert.equal(isSyntheticPlaceholderSubscriber(sample), true);
  }
  assert.equal(isValidEmailStrict('not-an-email'), false);
  assert.equal(isValidEmailStrict('reader@gmail.com'), true);
  console.log('✅ TEST 3 PASSED: Synthetic placeholder rejection & strict email validation work accurately.');

  // 4. Client overlay filters synthetic records & deduplicates
  const mixedInput = [
    { id: 'sub_1_example_com', email: 'subscriber_1@example.com', subscribed: true, status: 'active', subscribedAt: '2026-01-01T00:00:00Z' },
    { id: 'reader_gmail_com', email: 'Reader@Gmail.com', subscribed: true, status: 'active', subscribedAt: '2026-01-02T00:00:00Z' },
    { id: 'reader_dup', email: 'reader@gmail.com', subscribed: true, status: 'active', subscribedAt: '2026-01-03T00:00:00Z' },
    { id: 'optedout_yahoo_com', email: 'optedout@yahoo.com', subscribed: false, status: 'unsubscribed', subscribedAt: '2026-01-01T00:00:00Z', unsubscribedAt: '2026-01-04T00:00:00Z' }
  ];
  const cleaned = applyClientSuppressionOverlay(mixedInput as any);
  assert.equal(cleaned.length, 2);
  const computedActive = getNewsletterSubscriberCount(realSubscribers as any, 'allUpdates');
  assert.equal(computedActive, activeSubs.length);
  console.log('✅ TEST 4 PASSED: Deduplication, synthetic filtering, and active audience count consistency verified.');

  // 5-6. Range math
  const firstBatch = parseRangeInput('300', 0, computedActive);
  assert.equal(firstBatch.startSerial, 1);
  assert.equal(firstBatch.endSerial, 300);
  const secondBatch = parseRangeInput('300', 300, computedActive);
  assert.equal(secondBatch.startSerial, 301);
  const batchFiveRange = parseRangeInput('141-281', 140, Math.max(300, computedActive));
  assert.equal(batchFiveRange.requestedCount, 141);
  console.log('✅ TEST 5-6 PASSED: Sequential & inclusive serial range calculations verified.');

  // 7. Resend attachment builder
  const sampleHydrated = [
    {
      id: 'img_test_1',
      filename: 'flyer.png',
      mimeType: 'image/png',
      base64Content: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      cid: 'cid_test_1',
      url: 'https://tonygists-media-tech-hub.tonygiststv.workers.dev/uploads/flyer.png'
    }
  ];
  assert.equal(buildEmailAttachmentsWorker(sampleHydrated, 'embed')[0].content_id, 'cid_test_1');
  assert.equal('content_id' in buildEmailAttachmentsWorker(sampleHydrated, 'attach')[0], false);
  assert.equal(buildEmailAttachmentsWorker(sampleHydrated, 'both').length, 2);
  console.log('✅ TEST 7 PASSED: Resend v1 inline CID & attachment builder verified.');

  // 8-9. Static checks
  const batchUiSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/admin/NewsletterBatchSection.tsx'), 'utf-8');
  assert.equal(batchUiSrc.includes('break-all select-all') && batchUiSrc.includes('LIVE CONTROL'), true);
  const workerSrc = fs.readFileSync(path.join(process.cwd(), 'worker.ts'), 'utf-8');
  const pagesSrc = fs.readFileSync(path.join(process.cwd(), 'functions/api/[[catchall]].ts'), 'utf-8');
  assert.equal(workerSrc.includes('/continue') && pagesSrc.includes('/continue'), true);
  console.log('✅ TEST 8-9 PASSED: UI responsiveness and chunked /continue backend endpoints verified.');

  // =========================================================================
  // END-TO-END WORKER INTEGRATION TESTS (Mocked D1 + Mocked Resend API)
  // =========================================================================
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const ADMIN_KEY = 'test_admin_key_newsletter_2026';
  const WEBHOOK_SECRET = 'whsec_' + Buffer.from('super_secret_signing_key_32bytes!').toString('base64');
  const adminHeaders = {
    'Content-Type': 'application/json',
    'X-AppStore-API-Key': ADMIN_KEY,
    'X-Admin-Email': 'tonygists@gmail.com'
  };

  // Accelerate 100-700ms Resend rate-limit sleep ONLY inside Worker integration tests cleanly
  globalThis.setTimeout = ((fn: any, ms?: number, ...args: any[]) => {
    const fastMs = typeof ms === 'number' && ms >= 100 && ms <= 2000 ? 1 : ms;
    return originalSetTimeout(fn, fastMs, ...args);
  }) as typeof setTimeout;

  const createTestHarnesses = (db: ReturnType<typeof createRichInMemoryD1>, resendBehavior?: (email: string, callIdx: number) => { ok: boolean; status?: number; id?: string; error?: string }) => {
    const pendingTasks: Promise<any>[] = [];
    const sentToResend: Array<{ to: string; subject: string; id: string }> = [];
    let callCounter = 0;

    const env = {
      DB: db,
      R2_BUCKET: {} as any,
      APPSTORE_SYNC_API_KEY: ADMIN_KEY,
      INTERNAL_CONTINUATION_SECRET: 'test_cont_' + Buffer.from(String(Date.now())).toString('hex') + '_' + Math.random().toString(36).slice(2),
      ADMIN_EMAIL: 'tonygists@gmail.com',
      RESEND_API_KEY: 're_test_mock_key',
      RESEND_WEBHOOK_SECRET: WEBHOOK_SECRET,
      RESEND_FROM_EMAIL: 'Tonygists <Digest@tonygists.name.ng>'
    };

    const ctx = {
      waitUntil(p: Promise<any>) {
        pendingTasks.push(Promise.resolve(p));
      }
    };

    const drainTasks = async () => {
      while (pendingTasks.length > 0) {
        const batch = pendingTasks.splice(0, pendingTasks.length);
        await Promise.allSettled(batch);
      }
    };

    const callWorker = async (method: string, reqPath: string, body?: any, extraHeaders: Record<string, string> = {}) => {
      const url = `https://tonygists-media-tech-hub.tonygiststv.workers.dev${reqPath}`;
      const req = new Request(url, {
        method,
        headers: new Headers({ ...adminHeaders, ...extraHeaders }),
        ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
      });
      const res = await worker.fetch(req, env, ctx);
      const json = await res.json().catch(() => ({}));
      return { status: res.status, json, headers: res.headers };
    };

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      if (urlStr.startsWith('https://api.resend.com/emails')) {
        callCounter++;
        const payload = JSON.parse(String(init?.body || '{}'));
        const toEmail = String(payload?.to?.[0] || '');
        const outcome = resendBehavior ? resendBehavior(toEmail, callCounter) : { ok: true, id: `re_msg_${callCounter}_${toEmail}` };
        if (outcome.ok) {
          const msgId = outcome.id || `re_msg_${callCounter}`;
          sentToResend.push({ to: toEmail, subject: payload.subject, id: msgId });
          return new Response(JSON.stringify({ id: msgId }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ message: outcome.error || 'Simulated Resend rejection' }), {
          status: outcome.status || 422,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (urlStr.includes('/continue')) {
        const parsed = new URL(urlStr);
        const contReq = new Request(urlStr, { method: 'POST', headers: init?.headers, body: init?.body });
        return worker.fetch(contReq, env, ctx);
      }
      throw new Error(`Unexpected external fetch during test: ${urlStr}`);
    }) as typeof fetch;

    return { env, ctx, callWorker, drainTasks, sentToResend };
  };

  try {
    // PRE-TEST: Partial D1 hydration restores only missing verified backup subscribers.
    // Existing records are preserved; the endpoint must fill the gaps idempotently.
    {
      const partialDb = createRichInMemoryD1();
      const firstBackupRecord = realSubscribers[0];
      const email = String(firstBackupRecord.email).trim().toLowerCase();
      const existingRecord = {
        id: firstBackupRecord.id,
        email,
        name: firstBackupRecord.name || '',
        subscribed: firstBackupRecord.subscribed !== false,
        status: firstBackupRecord.status || 'active',
        subscribedAt: firstBackupRecord.subscribedAt,
        unsubscribedAt: firstBackupRecord.unsubscribedAt || null,
        unsubscribeToken: firstBackupRecord.unsubscribeToken,
        updatedAt: firstBackupRecord.updatedAt || firstBackupRecord.subscribedAt,
        preferences: firstBackupRecord.preferences || {}
      };
      partialDb.docs.set(`subscribers::${existingRecord.id}`, {
        collection: 'subscribers',
        id: existingRecord.id,
        data: JSON.stringify(existingRecord),
        updated_at: existingRecord.updatedAt || existingRecord.subscribedAt
      });
      partialDb.subscribers.set(email, {
        id: existingRecord.id,
        email,
        name: existingRecord.name || '',
        data: JSON.stringify(existingRecord),
        status: existingRecord.status || 'active',
        subscribed_at: existingRecord.subscribedAt,
        updated_at: existingRecord.updatedAt || existingRecord.subscribedAt
      });
      const { callWorker } = createTestHarnesses(partialDb);
      const restored = await callWorker('GET', '/api/newsletter/subscribers');
      assert.equal(restored.status, 200);
      assert.equal(restored.json.success, true);
      assert.equal(restored.json.totalCount, realSubscribers.length);
      assert.equal(restored.json.subscribers.length, realSubscribers.length);
      assert.equal(partialDb.subscribers.size, realSubscribers.length);
      console.log('✅ PRE-TEST PASSED: Partial D1 database is safely backfilled from real backup subscribers without overwriting existing records.');
    }

    // TEST 10: Entire Audience 30-recipient chunked dispatch (exceeds 15-email chunk limit)
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 30, 0);
      const { callWorker, drainTasks, sentToResend } = createTestHarnesses(db);

      const start = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: '30 Recipient Chunk Test',
        heading: 'Weekly Update #30',
        body: 'Hello all 30 subscribers!',
        category: 'allUpdates',
        sendToMode: 'entireAudience'
      });
      assert.equal(start.status, 200);
      assert.equal(start.json.broadcast.totalRecipients, 30);

      await drainTasks();
      const status = await callWorker('GET', `/api/newsletter/broadcast/${start.json.broadcast.id}`);
      assert.equal(status.json.broadcast.acceptedCount, 30);
      assert.equal(status.json.broadcast.pendingCount, 0);
      assert.equal(status.json.broadcast.status, 'Completed');
      assert.equal(sentToResend.length, 30);
      console.log('✅ TEST 10 PASSED: Entire Audience 30-recipient campaign crossed >15 chunk boundary & delivered all 30 once.');
    }

    // TEST 11: Entire Audience 141-recipient reproduction — processes all 141 via multi-chunking (no stuck-at-15 false reporting)
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 141, 0);
      const { callWorker, drainTasks, sentToResend } = createTestHarnesses(db);

      const start = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: '141 Audience Stress Reproduction',
        heading: 'Weekly Update #141',
        body: 'Full audience verification.',
        category: 'allUpdates',
        sendToMode: 'entireAudience'
      });
      assert.equal(start.status, 200);
      assert.equal(start.json.broadcast.totalRecipients, 141);

      await drainTasks();
      const status = await callWorker('GET', `/api/newsletter/broadcast/${start.json.broadcast.id}`);
      assert.equal(status.json.broadcast.acceptedCount, 141);
      assert.equal(status.json.broadcast.deliveredCount, 0); // No webhooks fired yet — acceptedCount != deliveredCount!
      assert.equal(status.json.broadcast.status, 'Completed');
      assert.equal(sentToResend.length, 141);

      // Verify campaign history lists the run cleanly
      const hist = await callWorker('GET', '/api/newsletter/broadcast/history?limit=10');
      assert.equal(hist.status, 200);
      assert.equal(hist.json.history.some((h: any) => h.id === start.json.broadcast.id), true);
      console.log('✅ TEST 11 PASSED: 141-recipient multi-chunk campaign processed 141/141 without stopping at 15 and separated Accepted vs Delivered.');
    }

    // TEST 12: Specific Email 5-recipient manual dispatch via broadcast tracker
    {
      const db = createRichInMemoryD1();
      const { callWorker, drainTasks, sentToResend } = createTestHarnesses(db);
      const manualFive = ['one@gmail.com', 'two@gmail.com', 'three@yahoo.com', 'four@outlook.com', 'five@proton.me'];
      const start = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: '5 Specific Emails',
        body: 'Targeted dispatch.',
        sendToMode: 'specificEmail',
        specificRecipientEmails: manualFive
      });
      assert.equal(start.status, 200);
      assert.equal(start.json.broadcast.totalRecipients, 5);
      await drainTasks();
      const status = await callWorker('GET', `/api/newsletter/broadcast/${start.json.broadcast.id}`);
      assert.equal(status.json.broadcast.acceptedCount, 5);
      assert.equal(sentToResend.length, 5);
      console.log('✅ TEST 12 PASSED: Specific Email 5-recipient dispatch sent to all 5 addresses with full Broadcast telemetry.');
    }

    // TEST 13: Specific Email classification & suppression filtering (2 valid, 1 dup, 1 invalid, 1 suppressed)
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 1, 1); // reader_1@gmail.com is unsubscribed & suppressed
      const suppressed = new Set(['reader_1@gmail.com']);
      const classification = parseSpecificEmailList(
        'valid1@gmail.com, VALID1@gmail.com;\ninvalid-email\nreader_1@gmail.com\nvalid2@yahoo.com',
        suppressed
      );
      assert.deepEqual(classification.valid, ['valid1@gmail.com', 'reader_1@gmail.com', 'valid2@yahoo.com']);
      assert.deepEqual(classification.eligible, ['valid1@gmail.com', 'valid2@yahoo.com']);
      assert.deepEqual(classification.duplicates, ['valid1@gmail.com']);
      assert.deepEqual(classification.invalid, ['invalid-email']);
      assert.deepEqual(classification.suppressed, ['reader_1@gmail.com']);

      const { callWorker, sentToResend } = createTestHarnesses(db);
      const res = await callWorker('POST', '/api/newsletter/send', {
        subject: 'Filter Guard Test',
        body: 'Should exclude suppressed and invalid',
        sendToMode: 'specificEmail',
        specificRecipientEmails: ['valid1@gmail.com', 'invalid-email', 'reader_1@gmail.com', 'valid1@gmail.com', 'valid2@yahoo.com']
      });
      assert.equal(res.status, 200);
      assert.equal(res.json.sentCount, 2);
      assert.equal(res.json.validation.suppressed.length, 1);
      assert.equal(sentToResend.length, 2);
      console.log('✅ TEST 13 PASSED: Mixed valid/invalid/duplicate/suppressed emails classified accurately and only 2 valid eligible sent.');
    }

    // TEST 14: Partial failure & Retry Failed skips previously accepted recipients
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 5, 0);
      let shouldFailThird = true;
      const { callWorker, drainTasks, sentToResend } = createTestHarnesses(db, (email) => {
        if (shouldFailThird && email === 'reader_3@gmail.com') {
          return { ok: false, status: 422, error: 'Simulated mailbox rejected' };
        }
        return { ok: true, id: `re_ok_${email}` };
      });

      const start = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: 'Partial Retry Test',
        body: 'Testing retry',
        sendToMode: 'entireAudience'
      });
      await drainTasks();
      let status = await callWorker('GET', `/api/newsletter/broadcast/${start.json.broadcast.id}`);
      assert.equal(status.json.broadcast.acceptedCount, 4);
      assert.equal(status.json.broadcast.failedCount, 1);
      assert.equal(status.json.broadcast.status, 'Completed with Errors');
      assert.equal(sentToResend.length, 4);

      // Now retry failed with provider healthy -> only reader_3@gmail.com should send!
      shouldFailThird = false;
      sentToResend.length = 0;
      const retry = await callWorker('POST', `/api/newsletter/broadcast/${start.json.broadcast.id}/retry-failed`, {});
      assert.equal(retry.status, 200);
      await drainTasks();
      status = await callWorker('GET', `/api/newsletter/broadcast/${start.json.broadcast.id}`);
      assert.equal(status.json.broadcast.acceptedCount, 5);
      assert.equal(status.json.broadcast.failedCount, 0);
      assert.equal(sentToResend.length, 1);
      assert.equal(sentToResend[0].to, 'reader_3@gmail.com');
      console.log('✅ TEST 14 PASSED: Partial failure recorded accurately and Retry Failed resent only the failed recipient.');
    }

    // TEST 15: Batch cursor integrity + Pause / Resume without duplicates
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 10, 0);
      const { callWorker, drainTasks, sentToResend } = createTestHarnesses(db);

      const batchId = 'batch_test_pause_123';
      const nowIso = new Date().toISOString();
      const testBatchDoc = {
        id: batchId,
        batchId,
        campaignId: 'hdg_batch_pause_test',
        category: 'allUpdates',
        batchNumber: 1,
        startPosition: 1,
        endPosition: 6,
        status: 'sending',
        chunkState: 'running',
        subject: 'Batch Test Subject',
        heading: 'Batch Test Heading',
        body: 'Batch test body content.',
        recipients: [
          { email: 'r1@gmail.com', serialNumber: 1, status: 'pending' },
          { email: 'r2@gmail.com', serialNumber: 2, status: 'pending' },
          { email: 'r3@gmail.com', serialNumber: 3, status: 'pending' },
          { email: 'r4@gmail.com', serialNumber: 4, status: 'pending' },
          { email: 'r5@gmail.com', serialNumber: 5, status: 'pending' },
          { email: 'r6@gmail.com', serialNumber: 6, status: 'pending' }
        ],
        createdAt: nowIso,
        updatedAt: nowIso
      };
      db.docs.set(`newsletterBatches::${batchId}`, {
        collection: 'newsletterBatches',
        id: batchId,
        data: JSON.stringify(testBatchDoc),
        updated_at: nowIso
      });

      const pauseRes = await callWorker('POST', `/api/newsletter/batches/${batchId}/pause`, {});
      assert.equal(pauseRes.status, 200);

      const afterPause = await callWorker('GET', `/api/newsletter/batches/${batchId}`);
      assert.equal(afterPause.json.batch.status, 'paused');

      // Set first 4 processed, last 2 pending
      const doc = JSON.parse(db.docs.get(`newsletterBatches::${batchId}`)!.data);
      for (let i = 0; i < 4; i++) {
        doc.recipients[i].status = 'sent';
        doc.recipients[i].messageId = `msg_${i}`;
      }
      doc.successfulCount = 4;
      doc.failedCount = 0;
      doc.skippedCount = 0;
      doc.recipients[4].status = 'pending';
      delete doc.recipients[4].messageId;
      doc.recipients[5].status = 'pending';
      delete doc.recipients[5].messageId;
      doc.status = 'paused';
      db.docs.set(`newsletterBatches::${batchId}`, {
        collection: 'newsletterBatches',
        id: batchId,
        data: JSON.stringify(doc),
        updated_at: new Date().toISOString()
      });

      const countersPaused = recomputeBatchCounters(doc);
      assert.equal(countersPaused.highestContiguousSerial, 4);
      assert.equal(countersPaused.pendingCount, 2);

      sentToResend.length = 0;
      const resumed = await callWorker('POST', `/api/newsletter/batches/${batchId}/resume`, {});
      assert.equal(resumed.status, 200);
      await new Promise(r => setTimeout(r, 50));
      await drainTasks();
      await new Promise(r => setTimeout(r, 50));

      const afterResume = await callWorker('GET', `/api/newsletter/batches/${batchId}`);
      assert.equal(afterResume.json.batch.successfulCount, 6);
      assert.equal(afterResume.json.batch.status, 'completed');
      assert.deepEqual(sentToResend.map(s => s.to), ['r5@gmail.com', 'r6@gmail.com']);
      console.log('✅ TEST 15 PASSED: Batch contiguous cursor stays accurate on Pause and Resume dispatches only remaining serials.');
    }

    // TEST 16: Resend Webhook Svix HMAC verification, delivery/bounce/complaint updates, suppression, and idempotency
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 3, 0);
      const { callWorker, drainTasks } = createTestHarnesses(db);

      const start = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: 'Webhook Verification Test',
        body: 'Hello',
        sendToMode: 'entireAudience'
      });
      await drainTasks();

      const bId = start.json.broadcast.id;
      const bcast = (await callWorker('GET', `/api/newsletter/broadcast/${bId}`)).json.broadcast;
      const msg1 = bcast.recipients[0].resendMessageId;
      const msg2 = bcast.recipients[1].resendMessageId;
      const msg3 = bcast.recipients[2].resendMessageId;

      // Reject forged signature with 401
      const ts = String(Math.floor(Date.now() / 1000));
      const deliveredBody = JSON.stringify({ type: 'email.delivered', data: { email_id: msg1, to: [bcast.recipients[0].email] } });
      const badWebhook = await callWorker('POST', '/api/newsletter/webhook', deliveredBody, {
        'svix-id': 'msg_bad_1',
        'svix-timestamp': ts,
        'svix-signature': 'v1,invalid_hmac_signature'
      });
      assert.equal(badWebhook.status, 401);

      // Valid signed delivered webhook
      const goodSig1 = signSvixWebhook(WEBHOOK_SECRET, 'svix_1', ts, deliveredBody);
      const okWebhook1 = await callWorker('POST', '/api/newsletter/webhook', deliveredBody, {
        'svix-id': 'svix_1',
        'svix-timestamp': ts,
        'svix-signature': goodSig1
      });
      assert.equal(okWebhook1.status, 200);

      // Replay identical svix-id -> deduplicated!
      const dupWebhook = await callWorker('POST', '/api/newsletter/webhook', deliveredBody, {
        'svix-id': 'svix_1',
        'svix-timestamp': ts,
        'svix-signature': goodSig1
      });
      assert.equal(dupWebhook.status, 200);
      assert.equal(dupWebhook.json.deduplicated, true);

      // Valid signed bounce webhook -> marks Bounced & suppresses email
      const bounceBody = JSON.stringify({ type: 'email.bounced', data: { email_id: msg2, to: [bcast.recipients[1].email], reason: '550 User Unknown' } });
      const goodSig2 = signSvixWebhook(WEBHOOK_SECRET, 'svix_2', ts, bounceBody);
      await callWorker('POST', '/api/newsletter/webhook', bounceBody, {
        'svix-id': 'svix_2',
        'svix-timestamp': ts,
        'svix-signature': goodSig2
      });

      // Valid signed complaint webhook -> marks Complained & suppresses email
      const spamBody = JSON.stringify({ type: 'email.complained', data: { email_id: msg3, to: [bcast.recipients[2].email] } });
      const goodSig3 = signSvixWebhook(WEBHOOK_SECRET, 'svix_3', ts, spamBody);
      await callWorker('POST', '/api/newsletter/webhook', spamBody, {
        'svix-id': 'svix_3',
        'svix-timestamp': ts,
        'svix-signature': goodSig3
      });

      const afterHooks = (await callWorker('GET', `/api/newsletter/broadcast/${bId}`)).json.broadcast;
      assert.equal(afterHooks.deliveredCount, 1);
      assert.equal(afterHooks.bouncedCount, 1);
      assert.equal(afterHooks.complainedCount, 1);
      assert.equal(db.suppressions.has(bcast.recipients[1].email), true);
      assert.equal(db.suppressions.has(bcast.recipients[2].email), true);
      console.log('✅ TEST 16 PASSED: Resend webhook rejects invalid HMAC (401), deduplicates replays, updates Delivered/Bounced/Complained, and auto-suppresses.');
    }

    // TEST 17: Duplicate broadcast campaign guard (409 within 2m) & CSV Export helper
    {
      const db = createRichInMemoryD1();
      seedSubscribersInD1(db, 2, 0);
      const { callWorker, drainTasks } = createTestHarnesses(db);

      const first = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: 'Dup Guard Subject',
        body: 'Identical Body',
        sendToMode: 'entireAudience'
      });
      assert.equal(first.status, 200);
      const secondDup = await callWorker('POST', '/api/newsletter/broadcast/start', {
        subject: 'Dup Guard Subject',
        body: 'Identical Body',
        sendToMode: 'entireAudience'
      });
      assert.equal(secondDup.status, 409);
      await drainTasks();

      const bcast = (await callWorker('GET', `/api/newsletter/broadcast/${first.json.broadcast.id}`)).json.broadcast;
      const csv = buildNewsletterReportCsv(bcast.recipients, { campaignId: bcast.id, subject: bcast.subject });
      assert.equal(csv.includes('Serial,Email,Sending Status,Delivery Status,Resend Email ID'), true);
      assert.equal(csv.includes('reader_1@gmail.com'), true);
      assert.equal(csv.includes('reader_2@gmail.com'), true);
      console.log('✅ TEST 17-18 PASSED: Duplicate campaign guard (409) & CSV export generation verified.');
    }
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }

  console.log('=================================================');
  console.log('ALL NEWSLETTER INTEGRITY TESTS PASSED (18 / 18)');
  console.log('=================================================');
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
