/**
 * Regression test suite verifying:
 * 1. Restoration of all 16 HTML snippets across FALLBACK_HTML_SNIPPETS, Worker, and Pages Functions.
 * 2. Restoration of all 1,368 real subscribers (1,365 active, 3 unsubscribed) with suppression enforcement.
 * 3. Permanent deletion persistence (deleted HTML snippets & deleted subscribers never resurrect).
 * 4. CloudflareD1Database graceful fallback on REST Authentication error.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { onRequest } from '../functions/api/[[catchall]]';
import worker from '../worker';
import { AUTHORITATIVE_HTML_SNIPPETS } from '../src/data/authoritativeHtmlSnippets';
import { AUTHORITATIVE_COPYRIGHT_RECORDS } from '../src/data/authoritativeCopyright';
import { CloudflareD1Database, getCloudflareConfig } from '../src/lib/cloudflareD1';

const TARGET_D1_ID = 'c5266635-b0e9-47bf-b422-e3b1326e0eb9';
const OLD_D1_ID = '8a087eda-2b7e-4828-bddc-2b526057b742';

function createFullInMemoryD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<string, any>();
  const suppression = new Map<string, any>();
  const copyrightRecords = new Map<string, any>();

  const docKey = (c: string, id: string) => `${c}::${id}`;

  const db = {
    docs,
    subscribers,
    suppression,
    copyrightRecords,
    async batch(stmts: any[]) {
      for (const s of stmts) {
        await s.run();
      }
      return [];
    },
    prepare(sql: string) {
      let args: any[] = [];
      const stmt = {
        bind(...params: any[]) {
          args = params;
          return stmt;
        },
        async run() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (/^CREATE TABLE/i.test(normalized) || /^CREATE INDEX/i.test(normalized)) {
            return { success: true };
          }
          if (/^INSERT INTO documents/i.test(normalized)) {
            const [collection, id, data, updated_at] = args;
            const k = docKey(String(collection), String(id));
            if (/ON CONFLICT\(collection, id\) DO NOTHING/i.test(normalized) && docs.has(k)) {
              return { success: true };
            }
            docs.set(k, {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(normalized)) {
            docs.delete(docKey(String(args[0]), String(args[1])));
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(normalized)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            if (/ON CONFLICT\(id\) DO NOTHING/i.test(normalized) && subscribers.has(String(id))) {
              return { success: true };
            }
            subscribers.set(String(id), {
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
          if (/^INSERT INTO suppression_registry/i.test(normalized)) {
            const [id, email, reason, source, created_at, updated_at] = args;
            const cleanEmail = String(email).trim().toLowerCase();
            if (/ON CONFLICT\(email\) DO NOTHING/i.test(normalized) && suppression.has(cleanEmail)) {
              return { success: true };
            }
            suppression.set(cleanEmail, {
              id: String(id),
              email: cleanEmail,
              reason: String(reason),
              source: String(source),
              created_at: String(created_at),
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM suppression_registry WHERE email = \?/i.test(normalized)) {
            suppression.delete(String(args[0]).trim().toLowerCase());
            return { success: true };
          }
          if (/^UPDATE subscribers SET status = 'deleted', data = \?, updated_at = \? WHERE email = \?/i.test(normalized)) {
            const [data, updated_at, email] = args;
            const target = String(email).trim().toLowerCase();
            for (const [k, row] of subscribers.entries()) {
              if (row.email === target) {
                subscribers.set(k, { ...row, status: 'deleted', data: String(data), updated_at: String(updated_at) });
              }
            }
            return { success: true };
          }
          if (/^INSERT INTO copyright_records/i.test(normalized)) {
            const [id, document_number, title, owner, data, status, created_at, updated_at] = args;
            if (/ON CONFLICT\(id\) DO NOTHING/i.test(normalized) && copyrightRecords.has(String(id))) {
              return { success: true };
            }
            copyrightRecords.set(String(id), {
              id: String(id),
              document_number: String(document_number || ''),
              title: String(title || ''),
              owner: String(owner || ''),
              data: String(data),
              status: String(status || 'Active'),
              created_at: String(created_at || ''),
              updated_at: String(updated_at || '')
            });
            return { success: true };
          }
          if (/^DELETE FROM copyright_records WHERE id = \?/i.test(normalized)) {
            copyrightRecords.delete(String(args[0]));
            return { success: true };
          }
          if (/^DELETE FROM copyright_records WHERE document_number = \?/i.test(normalized)) {
            const targetDoc = String(args[0]);
            for (const [k, row] of copyrightRecords.entries()) {
              if (row.document_number === targetDoc) copyrightRecords.delete(k);
            }
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(normalized)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT COUNT\(\*\) AS count FROM subscribers$/i.test(normalized)) {
            return { count: subscribers.size };
          }
          if (/^SELECT COUNT\(\*\) AS count FROM copyright_records$/i.test(normalized)) {
            return { count: copyrightRecords.size };
          }
          if (/^SELECT COUNT\(\*\) AS count FROM documents WHERE collection = \?$/i.test(normalized)) {
            const c = String(args[0]);
            let count = 0;
            for (const row of docs.values()) {
              if (row.collection === c) count++;
            }
            return { count };
          }
          if (/^SELECT COUNT\(\*\) AS count FROM suppression_registry$/i.test(normalized)) {
            return { count: suppression.size };
          }
          if (/^SELECT \* FROM suppression_registry WHERE email = \?$/i.test(normalized)) {
            const targetEmail = String(args[0] || '').trim().toLowerCase();
            return suppression.get(targetEmail) || null;
          }
          return null;
        },
        async all() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (/FROM sqlite_master/i.test(normalized)) {
            return {
              results: [
                { name: 'copyright_records' },
                { name: 'documents' },
                { name: 'newsletter_logs' },
                { name: 'subscribers' },
                { name: 'suppression_registry' }
              ]
            };
          }
          if (/^PRAGMA table_info\(subscribers\)/i.test(normalized)) {
            return {
              results: [
                { name: 'id' },
                { name: 'email' },
                { name: 'name' },
                { name: 'data' },
                { name: 'status' },
                { name: 'subscribed_at' },
                { name: 'updated_at' }
              ]
            };
          }
          if (/^SELECT data FROM documents WHERE collection = \? LIMIT \? OFFSET \?/i.test(normalized)) {
            const [collection, limit, offset] = args;
            const matched = Array.from(docs.values())
              .filter(r => r.collection === String(collection))
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000))
              .map(r => ({ data: r.data }));
            return { results: matched };
          }
          if (/^SELECT id, collection, data, updated_at FROM documents WHERE collection = \?/i.test(normalized)) {
            const [collection] = args;
            const matched = Array.from(docs.values())
              .filter(r => r.collection === String(collection))
              .map(r => ({ id: r.id, collection: r.collection, data: r.data, updated_at: r.updated_at }));
            return { results: matched };
          }
          if (/^SELECT id, document_number, title, owner, data, status, created_at, updated_at FROM copyright_records/i.test(normalized)) {
            return { results: Array.from(copyrightRecords.values()) };
          }
          if (/^SELECT id, email, name, data, status, subscribed_at, updated_at FROM subscribers LIMIT \? OFFSET \?/i.test(normalized)) {
            const [limit, offset] = args;
            const matched = Array.from(subscribers.values())
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000));
            return { results: matched };
          }
          if (/FROM suppression_registry/i.test(normalized)) {
            return { results: Array.from(suppression.values()) };
          }
          return { results: [] };
        }
      };
      return stmt;
    }
  };
  return db;
}

const ADMIN_KEY = 'test_restore_key_2026';
const ADMIN_HEADERS = {
  'X-AppStore-API-Key': ADMIN_KEY,
  'X-Admin-Email': 'tonygists@gmail.com'
};

async function run() {
  console.log('=====================================================');
  console.log('RUNNING RESTORE & D1 AUTH REGRESSION TESTS');
  console.log('=====================================================');

  // 1. Authoritative HTML Snippets count == 16 (matching data/backup/html_snippets.json)
  assert.equal(AUTHORITATIVE_HTML_SNIPPETS.length, 16, 'Expected 16 authoritative HTML snippets');
  console.log('✅ TEST 1 PASSED: AUTHORITATIVE_HTML_SNIPPETS contains all 16 gadgets.');

  // 2. Pages Functions: D1 initially only has 1 snippet ("Bing website verification") -> auto-hydrates remaining 15 without overwriting Bing
  const pagesDb = createFullInMemoryD1();
  const editedBing = {
    id: 'snippet_hv4zg',
    title: 'Bing website verification',
    code: '<meta name="msvalidate.01" content="BCB24A246C07105DDDF5050C7A6CC414" />',
    placement: 'head',
    isActive: true,
    enabled: true,
    version: 2,
    updatedAt: '2026-11-01T00:00:00.000Z'
  };
  pagesDb.docs.set('html_snippets::snippet_hv4zg', {
    collection: 'html_snippets',
    id: 'snippet_hv4zg',
    data: JSON.stringify(editedBing),
    updated_at: editedBing.updatedAt
  });

  const pagesEnv = { DB: pagesDb, APPSTORE_SYNC_API_KEY: ADMIN_KEY, ADMIN_EMAIL: 'tonygists@gmail.com' };

  const listRes = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/html-snippets', { method: 'GET' }),
    env: pagesEnv
  });
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json() as any[];
  assert.equal(listJson.length, 16, `Expected 16 hydrated HTML gadgets, got ${listJson.length}`);
  const bingItem = listJson.find(s => s.id === 'snippet_hv4zg');
  assert.equal(bingItem?.version, 2, 'Existing Bing snippet version must be preserved during hydration');

  // Delete one gadget -> stays deleted across GET & d1-migrate
  const delRes = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/html-snippets/snippet_q0vdr', {
      method: 'DELETE',
      headers: ADMIN_HEADERS
    }),
    env: pagesEnv
  });
  assert.equal(delRes.status, 200);

  const afterDelRes = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/html-snippets', { method: 'GET' }),
    env: pagesEnv
  });
  const afterDelList = await afterDelRes.json() as any[];
  assert.equal(afterDelList.length, 15, 'Deleted snippet must remain deleted after GET /api/html-snippets');
  assert.equal(afterDelList.some(s => s.id === 'snippet_q0vdr'), false);

  const migrateRes = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/admin/d1-migrate', {
      method: 'POST',
      headers: ADMIN_HEADERS
    }),
    env: pagesEnv
  });
  assert.equal(migrateRes.status, 200);
  const migrateJson = await migrateRes.json() as any;
  assert.equal(migrateJson.totalHtmlSnippets, 15, 'Deleted HTML snippet must NOT resurrect during d1-migrate');
  console.log('✅ TEST 2 PASSED: Pages Functions hydrates all 16 HTML gadgets while preserving edits and permanent deletions.');

  // 3. Worker: Empty D1 + 1 suppressed deleted email -> hydrates 1,367 (skipping deleted), keeps 3 unsubscribed
  const workerDb = createFullInMemoryD1();
  workerDb.suppression.set('dvc@bellsuniversity.edu.ng', {
    id: 'supp_dvc_bellsuniversity_edu_ng',
    email: 'dvc@bellsuniversity.edu.ng',
    reason: 'deleted',
    source: 'admin_deletion',
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z'
  });

  const workerEnv: any = { DB: workerDb, APPSTORE_SYNC_API_KEY: ADMIN_KEY, ADMIN_EMAIL: 'tonygists@gmail.com' };

  const workerSubRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/subscribers', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(workerSubRes.status, 200);
  const workerSubJson = await workerSubRes.json() as any;
  assert.equal(workerSubJson.success, true);
  assert.equal(workerSubJson.totalCount, 1367, `Expected 1367 subscribers (1368 minus 1 deleted), got ${workerSubJson.totalCount}`);
  assert.equal(workerSubJson.activeCount, 1364, `Expected 1364 active, got ${workerSubJson.activeCount}`);
  assert.equal(workerSubJson.unsubscribedCount, 3, `Expected 3 unsubscribed, got ${workerSubJson.unsubscribedCount}`);
  assert.equal(
    workerSubJson.subscribers.some((s: any) => s.email === 'dvc@bellsuniversity.edu.ng'),
    false,
    'Deleted subscriber must never be restored'
  );
  console.log('✅ TEST 3 PASSED: Worker hydrates 1,368 real subscribers while strictly respecting deleted & unsubscribed suppression.');

  // 4. CloudflareD1Database graceful fallback when REST API returns HTTP 403 Authentication error
  const originalFetch = globalThis.fetch;
  const prevD1Token = process.env.CLOUDFLARE_D1_TOKEN;
  const prevApiToken = process.env.CLOUDFLARE_API_TOKEN;
  try {
    process.env.CLOUDFLARE_D1_TOKEN = 'invalid_token_for_test';
    let restCallCount = 0;
    globalThis.fetch = (async () => {
      restCallCount++;
      return new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as typeof fetch;

    const d1 = new CloudflareD1Database();
    const ok = await d1.saveDocument('html_snippets', 'snippet_hv4zg', editedBing);
    assert.equal(ok, true, 'saveDocument must fall back cleanly instead of throwing Authentication error');
    const ok2 = await d1.saveDocument('html_snippets', 'snippet_8inhr', AUTHORITATIVE_HTML_SNIPPETS[0]);
    assert.equal(ok2, true);
    assert.equal(restCallCount, 1, 'After Authentication error, d1RestDisabled should short-circuit further failing REST calls');
    const savedLocal = await d1.getDocument('html_snippets', 'snippet_hv4zg');
    assert.equal(savedLocal?.id, 'snippet_hv4zg');
  } finally {
    globalThis.fetch = originalFetch;
    if (prevD1Token === undefined) delete process.env.CLOUDFLARE_D1_TOKEN;
    else process.env.CLOUDFLARE_D1_TOKEN = prevD1Token;
    if (prevApiToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = prevApiToken;
  }
  console.log('✅ TEST 4 PASSED: CloudflareD1Database falls back cleanly to local authoritative store on REST Authentication error.');

  // 5. Worker GET /api/admin/diagnostic: schema, counts, and zero PII
  const diagRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/admin/diagnostic', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(diagRes.status, 200);
  const diagText = await diagRes.text();
  const diagJson = JSON.parse(diagText);
  assert.equal(diagJson.runtime, 'cloudflare-worker');
  assert.equal(diagJson.database.status, 'Connected');
  assert.ok(Array.isArray(diagJson.database.tables) && diagJson.database.tables.includes('subscribers'));
  assert.ok(Array.isArray(diagJson.database.subscriberColumns) && diagJson.database.subscriberColumns.includes('subscribed_at'));
  assert.equal(diagJson.newsletter.actualSubscriberRecords, 1367);
  assert.equal(diagJson.newsletter.activeSubscribers, 1364);
  assert.equal(diagJson.newsletter.unsubscribedSubscribers, 3);
  assert.equal(diagText.includes('@gmail.com'), false, 'Diagnostic response must not expose subscriber emails/PII');
  console.log('✅ TEST 5 PASSED: GET /api/admin/diagnostic returns live schema, exact counts, and zero PII.');

  // 6. Date filtering, pagination, Admin Subscribe Back, and Bulk Subscribe
  const pagedRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/subscribers?page=1&pageSize=25', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(pagedRes.status, 200);
  const pagedJson = await pagedRes.json() as any;
  assert.equal(pagedJson.subscribers.length, 25);
  assert.equal(pagedJson.totalCount, 1367);

  const histRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/subscribers?dateRange=historical', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(histRes.status, 200);
  const histJson = await histRes.json() as any;
  assert.ok(histJson.totalCount > 0, 'Historical date filter should match pre-Oct 2026 subscribers');

  // Find an unsubscribed user and test Admin Subscribe Back (without email token)
  const unsubSub = workerSubJson.subscribers.find((s: any) => s.status === 'unsubscribed' || s.subscribed === false);
  assert.ok(unsubSub?.email, 'Expected at least 1 unsubscribed subscriber in snapshot');
  const origSubscribedAt = unsubSub.subscribedAt;

  const resubRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/resubscribe', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: unsubSub.email })
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(resubRes.status, 200, 'Admin Subscribe Back should succeed without requiring user confirmation token');
  const resubJson = await resubRes.json() as any;
  assert.equal(resubJson.success, true);

  const afterResubRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/subscribers', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  const afterResubJson = await afterResubRes.json() as any;
  const restoredItem = afterResubJson.subscribers.find((s: any) => s.email === unsubSub.email);
  assert.equal(restoredItem?.subscribed, true);
  assert.equal(restoredItem?.subscribedAt, origSubscribedAt, 'Admin Subscribe Back must preserve original subscribedAt');
  assert.equal(afterResubJson.activeCount, 1365);
  assert.equal(afterResubJson.unsubscribedCount, 2);

  // Bulk subscribe with 1 new real email, 1 existing email, and 1 permanently deleted email
  const bulkRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/bulk-subscribe', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emails: ['fresh.reader@tonygists.name.ng', restoredItem.email, 'dvc@bellsuniversity.edu.ng']
      })
    }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(bulkRes.status, 200);
  const bulkJson = await bulkRes.json() as any;
  assert.equal(bulkJson.success, true);
  assert.equal(bulkJson.newSubscribers, 1);
  assert.equal(bulkJson.alreadyActive, 1);
  assert.equal(bulkJson.skippedSuppressed, 1);
  console.log('✅ TEST 6 PASSED: Date filters, pagination, admin Subscribe Back (preserving subscribedAt), and bulk-subscribe work accurately.');

  // 7. Pages Functions without DB binding returns structured JSON 503 if workers.dev returns Cloudflare 1042 plain text
  const prevFetchForFallback = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response('error code: 1042', {
      status: 404,
      headers: { 'Content-Type': 'text/plain' }
    })) as typeof fetch;

    const noDbRes = await onRequest({
      request: new Request('https://www.tonygists.name.ng/api/newsletter/subscribers', {
        method: 'GET',
        headers: ADMIN_HEADERS
      }),
      env: { APPSTORE_SYNC_API_KEY: ADMIN_KEY, ADMIN_EMAIL: 'tonygists@gmail.com' }
    });
    assert.equal(noDbRes.status, 503);
    const noDbJson = await noDbRes.json() as any;
    assert.equal(noDbJson.success, false);
    assert.equal(noDbJson.code, 'D1_BINDING_MISSING');
  } finally {
    globalThis.fetch = prevFetchForFallback;
  }
  console.log('✅ TEST 7 PASSED: Pages Functions returns clean HTTP 503 JSON when D1 is unbound and .workers.dev is unreachable.');

  // 8. Target Cloudflare D1 Database ID consistency across active configs and source files
  const activeFilesToVerify = [
    'wrangler.jsonc',
    'wrangler.worker.jsonc',
    'worker.ts',
    'functions/api/[[catchall]].ts',
    'server.ts',
    'src/lib/cloudflareD1.ts',
    'src/components/views/admin/ProductionDatabaseDiagnostic.tsx'
  ];
  for (const relPath of activeFilesToVerify) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    assert.equal(content.includes(OLD_D1_ID), false, `Stale D1 database ID ${OLD_D1_ID} still present in ${relPath}`);
  }
  assert.equal(fs.readFileSync(path.join(process.cwd(), 'wrangler.jsonc'), 'utf8').includes(TARGET_D1_ID), true);
  assert.equal(fs.readFileSync(path.join(process.cwd(), 'wrangler.worker.jsonc'), 'utf8').includes(TARGET_D1_ID), true);
  assert.equal(getCloudflareConfig().d1DatabaseId, TARGET_D1_ID);
  assert.equal(diagJson.database.databaseId, TARGET_D1_ID, 'Worker diagnostic must report target D1 database ID');

  const healthRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/health', { method: 'GET' }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json() as any;
  assert.equal(healthJson.database, TARGET_D1_ID);
  console.log(`✅ TEST 8 PASSED: All active configs, Worker, Pages, Express, and Diagnostics point strictly to D1 ${TARGET_D1_ID}.`);

  // 9. Copyright System (Worker & Pages): Auth, D1 hydration of all 3 authoritative records, CRUD, suppression, verification, audit-log, and PDF delivery
  assert.equal(AUTHORITATIVE_COPYRIGHT_RECORDS.length, 3, 'Expected 3 authoritative copyright records');

  // 9a. Unauthenticated requests to protected copyright admin endpoints must fail with HTTP 401
  const unauthCopyrightRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records', { method: 'GET' }),
    workerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(unauthCopyrightRes.status, 401, 'Unauthenticated GET /api/copyright/records must return 401');

  // 9b. Public GET /api/copyright summary hydrates all 3 authoritative records idempotently into D1 without overwriting edited title
  const crWorkerDb = createFullInMemoryD1();
  const modifiedCr1 = {
    ...(AUTHORITATIVE_COPYRIGHT_RECORDS[0] as any),
    workTitle: 'Preserved Edited D1 Title For TG-CR-2026-000001',
    updatedAt: '2026-11-18T12:00:00.000Z'
  };
  crWorkerDb.copyrightRecords.set(modifiedCr1.id, {
    id: modifiedCr1.id,
    document_number: modifiedCr1.documentNumber,
    title: modifiedCr1.workTitle,
    owner: modifiedCr1.copyrightOwner,
    data: JSON.stringify(modifiedCr1),
    status: modifiedCr1.status,
    created_at: modifiedCr1.createdAt,
    updated_at: modifiedCr1.updatedAt
  });
  const samplePdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
  const crR2Map = new Map<string, Uint8Array>([
    [`certificates/${AUTHORITATIVE_COPYRIGHT_RECORDS[0].documentNumber}.pdf`, samplePdfBytes]
  ]);
  const crWorkerEnv: any = {
    DB: crWorkerDb,
    APPSTORE_SYNC_API_KEY: ADMIN_KEY,
    ADMIN_EMAIL: 'tonygists@gmail.com',
    R2_BUCKET: {
      async get(key: string) {
        const bytes = crR2Map.get(key);
        if (!bytes) return null;
        return {
          async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); }
        };
      },
      async head(key: string) {
        return crR2Map.has(key) ? { key } : null;
      }
    }
  };

  const crSummaryRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright', { method: 'GET' }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(crSummaryRes.status, 200);
  const crSummaryJson = await crSummaryRes.json() as any;
  assert.equal(crSummaryJson.success, true);
  assert.equal(crSummaryJson.databaseId, TARGET_D1_ID);
  assert.equal(crSummaryJson.count, 3);
  assert.equal(crSummaryJson.activeCount, 2);
  assert.equal(crSummaryJson.revokedCount, 1);

  const crListRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(crListRes.status, 200);
  const crListJson = await crListRes.json() as any;
  assert.equal(crListJson.records.length, 3);
  const loadedCr1 = crListJson.records.find((r: any) => r.documentNumber === 'TG-CR-2026-000001');
  assert.equal(loadedCr1?.workTitle, 'Preserved Edited D1 Title For TG-CR-2026-000001', 'Hydration must not overwrite existing D1 edits');

  // 9c. Generate doc number -> should pick sequence 4 (TG-CR--2026-000004)
  const genDocRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/generate-doc-number', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: 2026 })
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(genDocRes.status, 200);
  const genDocJson = await genDocRes.json() as any;
  assert.equal(genDocJson.sequence, 4);

  // 9d. Create, Archive, Revoke, and Delete a new Copyright Record (with permanent suppression)
  const newCrRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        record: {
          id: 'tg_cr_test_000004',
          documentNumber: genDocJson.documentNumber,
          workTitle: 'Regression Test Audio Track',
          workType: 'Music',
          copyrightOwner: 'TonyGists Test',
          authorCreator: 'TonyGists Test',
          dateCreated: '2026-11-20',
          intendedFor: { fullName: 'Test Recipient', email: 'recipient@example.com' }
        }
      })
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(newCrRes.status, 200);
  const newCrJson = await newCrRes.json() as any;
  assert.equal(newCrJson.success, true);

  const archiveCrRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records/tg_cr_test_000004/archive', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(archiveCrRes.status, 200);
  assert.equal(((await archiveCrRes.json()) as any).record.status, 'Archived');

  const revokeCrRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records/tg_cr_test_000004/revoke', {
      method: 'POST',
      headers: { ...ADMIN_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Regression test revocation' })
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(revokeCrRes.status, 200);
  assert.equal(((await revokeCrRes.json()) as any).record.status, 'Revoked');

  // Delete an authoritative record (TG-CR-2026-000002) and confirm it NEVER resurrects across GET or d1-migrate
  const delCrRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records/TG-CR-2026-000002', {
      method: 'DELETE',
      headers: ADMIN_HEADERS
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(delCrRes.status, 200);

  const workerMigrateRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/admin/d1-migrate', {
      method: 'POST',
      headers: ADMIN_HEADERS
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(workerMigrateRes.status, 200);
  const workerMigrateJson = await workerMigrateRes.json() as any;
  assert.equal(workerMigrateJson.totalCopyright, 3, 'Expected 3 copyright records (3 initial + 1 created - 1 deleted authoritative)');

  const crAfterDeleteRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/records', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  const crAfterDeleteJson = await crAfterDeleteRes.json() as any;
  assert.equal(
    crAfterDeleteJson.records.some((r: any) => r.documentNumber === 'TG-CR-2026-000002'),
    false,
    'Deleted authoritative copyright record must NOT resurrect'
  );

  // 9e. Public verification supports single/double-dash normalization, masks PII email, and logs click; PDF download serves R2 binary
  const verifyRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/verify/TG-CR--2026-000001', { method: 'GET' }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json() as any;
  assert.equal(verifyJson.valid, true);
  assert.ok(verifyJson.record.intendedFor.email.includes('***'), 'Public verify endpoint must mask recipient email');

  const pdfDownloadRes = await worker.fetch(
    new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/copyright/certificate/TG-CR-2026-000001/download', { method: 'GET' }),
    crWorkerEnv,
    { waitUntil: () => {}, passThroughOnException: () => {} } as any
  );
  assert.equal(pdfDownloadRes.status, 200);
  assert.equal(pdfDownloadRes.headers.get('content-type'), 'application/pdf');
  const pdfText = new TextDecoder().decode(await pdfDownloadRes.arrayBuffer());
  assert.ok(pdfText.startsWith('%PDF'), 'Certificate download must return valid PDF binary');

  // 9f. Pages Functions Copyright parity check (hydrates 3 records & respects auth)
  const crPagesDb = createFullInMemoryD1();
  const crPagesEnv = { DB: crPagesDb, APPSTORE_SYNC_API_KEY: ADMIN_KEY, ADMIN_EMAIL: 'tonygists@gmail.com' };
  const pagesCrUnauth = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/copyright/records', { method: 'GET' }),
    env: crPagesEnv
  });
  assert.equal(pagesCrUnauth.status, 401);

  const pagesCrRes = await onRequest({
    request: new Request('https://www.tonygists.name.ng/api/copyright/records', {
      method: 'GET',
      headers: ADMIN_HEADERS
    }),
    env: crPagesEnv
  });
  assert.equal(pagesCrRes.status, 200);
  const pagesCrJson = await pagesCrRes.json() as any;
  assert.equal(pagesCrJson.records.length, 3, 'Pages Functions must hydrate all 3 authoritative copyright records');
  console.log('✅ TEST 9 PASSED: Worker & Pages Copyright APIs enforce auth, hydrate/preserve D1 records, honor deletion suppression, verify publicly, and serve R2 PDFs.');

  console.log('=====================================================');
  console.log('ALL RESTORE & D1 AUTH REGRESSION TESTS PASSED!');
  console.log('=====================================================');
}

run().catch(err => {
  console.error('❌ RESTORE & AUTH REGRESSION TEST FAILED:', err);
  process.exit(1);
});
