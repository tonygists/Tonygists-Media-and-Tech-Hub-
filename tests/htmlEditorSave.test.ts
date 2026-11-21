/**
 * Automated Integration & Unit Test Suite for Admin HTML Editor & Persistent D1 Storage
 * Covers end-to-end save, verbatim full-document HTML/CSS/JS fidelity, large >150KB payloads,
 * permanent status toggles, empty HTML rejection, version snapshots, optimistic concurrency
 * (409 Conflict + forceOverwrite), unauthorized rejection (401), missing D1 binding (503),
 * and client-side error propagation (HtmlSnippetSaveError).
 */

import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/[[catchall]]';
import worker from '../worker';
import { validateAndBuildHtmlSnippetSave, getUtf8ByteLength } from '../src/lib/htmlSnippetStore';
import {
  HtmlSnippetSaveError,
  fetchHtmlSnippets,
  saveHtmlSnippet,
  toggleHtmlSnippetStatus,
  deleteHtmlSnippet
} from '../src/lib/db';

interface D1Row {
  collection: string;
  id: string;
  data: string;
  updated_at: string;
}

function createInMemoryD1() {
  const docs = new Map<string, D1Row>();
  const keyFor = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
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
            docs.set(keyFor(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at)
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(normalized)) {
            const [collection, id] = args;
            docs.delete(keyFor(String(collection), String(id)));
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(normalized)) {
            const [collection, id] = args;
            const row = docs.get(keyFor(String(collection), String(id)));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT id FROM documents WHERE collection = \? AND id = \?/i.test(normalized)) {
            const [collection, id] = args;
            const row = docs.get(keyFor(String(collection), String(id)));
            return row ? { id: row.id } : null;
          }
          return null;
        },
        async all() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? LIMIT \? OFFSET \?/i.test(normalized)) {
            const [collection, limit, offset] = args;
            const matched = Array.from(docs.values())
              .filter((r) => r.collection === String(collection))
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000))
              .map((r) => ({ data: r.data }));
            return { results: matched };
          }
          return { results: [] };
        }
      };
      return stmt;
    }
  };
}

const ADMIN_KEY = 'test_admin_secret_key_2026';

async function invokePagesApi(
  env: any,
  method: string,
  path: string,
  body?: any,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const reqHeaders = new Headers({
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...headers
  });
  const req = new Request(`https://www.tonygists.name.ng${path}`, {
    method,
    headers: reqHeaders,
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
  });
  const res = await onRequest({ request: req, env });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, json };
}

async function invokeWorkerApi(
  env: any,
  method: string,
  path: string,
  body?: any,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const reqHeaders = new Headers({
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...headers
  });
  const req = new Request(`https://tonygists-media-tech-hub.tonygiststv.workers.dev${path}`, {
    method,
    headers: reqHeaders,
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
  });
  const res = await worker.fetch(req, env, { waitUntil: () => {} });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, json };
}

async function runTests() {
  console.log('=====================================================');
  console.log('RUNNING TONYGISTS ADMIN HTML EDITOR PERSISTENCE TESTS');
  console.log('=====================================================');

  const db = createInMemoryD1();
  const env = {
    DB: db,
    APPSTORE_SYNC_API_KEY: ADMIN_KEY,
    ADMIN_EMAIL: 'tonygists@gmail.com'
  };
  const adminHeaders = {
    'X-AppStore-API-Key': ADMIN_KEY,
    'X-Admin-Email': 'tonygists@gmail.com'
  };

  // TEST 1: Create and save a small HTML snippet and read it back
  const smallSnippet = {
    id: 'html_small_badge',
    title: 'Small AdSense Verification Head Tag',
    code: `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2828177243285851" crossorigin="anonymous"></script>`,
    placement: 'head',
    isActive: true
  };
  const createRes = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, smallSnippet, adminHeaders);
  assert.equal(createRes.status, 200);
  assert.equal(createRes.json.success, true);
  assert.equal(createRes.json.snippet.version, 1);
  assert.equal(createRes.json.snippet.code, smallSnippet.code);
  assert.match(createRes.headers.get('cache-control') || '', /no-store/);

  const readOne = await invokePagesApi(env, 'GET', `/api/html-snippets/${smallSnippet.id}`);
  assert.equal(readOne.status, 200);
  assert.equal(readOne.json.code, smallSnippet.code);
  assert.equal(readOne.json.isActive, true);
  assert.match(readOne.headers.get('cache-control') || '', /no-store/);
  console.log('✅ TEST 1 PASSED: Small HTML snippet saves to D1 and reads back with no-store headers.');

  // TEST 2: Verbatim preservation of complete <!DOCTYPE html> document with CSS, JS, comments & special chars
  const fullDocumentHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <!-- Crucial comment & attribution: "TonyGists" & 'Special' <tags> -->
  <style>
    .tg-hero-card {
      background: linear-gradient(135deg, #0f172a 0%, #e11d48 100%);
      padding: 24px;
      border-radius: 16px;
    }
    .tg-hero-card::after { content: "Live & Ready"; }
  </style>
</head>
<body data-custom-attr="v2.0" data-quote='single-quotes'>
  <div id="tg-widget-root" class="tg-hero-card">
    <h2>TonyGists Interactive Widget 🚀</h2>
    <p>Quotes: "Double" & 'Single' &amp; symbols: < > = </p>
  </div>
  <script>
    (function() {
      var el = document.getElementById('tg-widget-root');
      if (el) { el.setAttribute('data-hydrated', 'true'); }
    })();
  </script>
</body>
</html>`;

  const fullDocId = 'html_full_doctype_widget';
  const fullDocSave = await invokePagesApi(env, 'POST', '/api/html-snippets', {
    id: fullDocId,
    title: 'Full Landing Page Widget Document',
    code: fullDocumentHtml,
    placement: 'sidebar',
    isActive: true
  }, adminHeaders);
  assert.equal(fullDocSave.status, 201);
  assert.equal(fullDocSave.json.snippet.code, fullDocumentHtml, 'Full HTML document must remain byte-for-byte verbatim');

  const fullDocRead = await invokePagesApi(env, 'GET', `/api/html-snippets/${fullDocId}`);
  assert.equal(fullDocRead.status, 200);
  assert.equal(fullDocRead.json.code, fullDocumentHtml);
  console.log('✅ TEST 2 PASSED: Complete <!DOCTYPE html> document with <style>, <script>, comments & indentation stored verbatim.');

  // TEST 3: Large HTML document (>160 KB) saves completely without truncation
  const repeatedBlock = `<section class="tg-item" data-index="row">\n  <h3>Section Block</h3>\n  <p>Persistent large document validation for TonyGists HTML CMS.</p>\n</section>\n`;
  const largeHtml = `<!DOCTYPE html>\n<html>\n<body>\n${repeatedBlock.repeat(1200)}</body>\n</html>`;
  const expectedLargeBytes = getUtf8ByteLength(largeHtml);
  assert.ok(expectedLargeBytes > 160 * 1024, `Expected >160KB payload, got ${expectedLargeBytes}`);

  const largeSave = await invokePagesApi(env, 'PUT', '/api/html-snippets/html_large_doc', {
    id: 'html_large_doc',
    title: 'Large HTML Benchmark Document',
    code: largeHtml,
    placement: 'body_end',
    isActive: true
  }, adminHeaders);
  assert.equal(largeSave.status, 200);
  assert.equal(largeSave.json.snippet.contentLength, expectedLargeBytes);

  const largeRead = await invokePagesApi(env, 'GET', '/api/html-snippets/html_large_doc');
  assert.equal(largeRead.status, 200);
  assert.equal(largeRead.json.code.length, largeHtml.length);
  assert.equal(largeRead.json.code, largeHtml);
  console.log(`✅ TEST 3 PASSED: Large HTML document (${(expectedLargeBytes / 1024).toFixed(1)} KB) saved and retrieved without truncation.`);

  // TEST 4: Editing existing HTML archives previousCode & previousVersions snapshot and increments version
  const updatedSmallCode = `${smallSnippet.code}\n<meta name="google-adsense-account" content="ca-pub-2828177243285851" />`;
  const updateRes = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Small AdSense Verification Head Tag',
    code: updatedSmallCode,
    placement: 'head',
    isActive: true,
    expectedVersion: 1
  }, adminHeaders);
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.json.snippet.version, 2);
  assert.equal(updateRes.json.snippet.code, updatedSmallCode);
  assert.equal(updateRes.json.snippet.previousCode, smallSnippet.code);
  assert.equal(updateRes.json.snippet.previousVersions.length, 1);
  assert.equal(updateRes.json.snippet.previousVersions[0].version, 1);
  assert.equal(updateRes.json.snippet.previousVersions[0].code, smallSnippet.code);
  console.log('✅ TEST 4 PASSED: Updating HTML increments version and archives previousCode/previousVersions snapshot.');

  // TEST 5: Permanent status toggle via /status updates isActive/enabled WITHOUT overwriting code
  const deactivateRes = await invokePagesApi(
    env,
    'POST',
    `/api/html-snippets/${smallSnippet.id}/status`,
    { isActive: false },
    adminHeaders
  );
  assert.equal(deactivateRes.status, 200);
  assert.equal(deactivateRes.json.snippet.isActive, false);
  assert.equal(deactivateRes.json.snippet.enabled, false);
  assert.equal(deactivateRes.json.snippet.code, updatedSmallCode);

  const reactivateRes = await invokePagesApi(
    env,
    'POST',
    `/api/html-snippets/${smallSnippet.id}/status`,
    { isActive: true },
    adminHeaders
  );
  assert.equal(reactivateRes.status, 200);
  assert.equal(reactivateRes.json.snippet.isActive, true);
  assert.equal(reactivateRes.json.snippet.code, updatedSmallCode);

  const afterToggleRead = await invokePagesApi(env, 'GET', `/api/html-snippets/${smallSnippet.id}`);
  assert.equal(afterToggleRead.json.isActive, true);
  assert.equal(afterToggleRead.json.code, updatedSmallCode);
  console.log('✅ TEST 5 PASSED: Activate/Deactivate status toggle persists permanently without touching HTML code.');

  // TEST 6: Empty or whitespace HTML rejection preserves previously saved HTML intact
  const emptySave = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Small AdSense Verification Head Tag',
    code: '   \n\t   ',
    placement: 'head',
    isActive: true
  }, adminHeaders);
  assert.equal(emptySave.status, 400);
  assert.equal(emptySave.json.success, false);

  const preservedRead = await invokePagesApi(env, 'GET', `/api/html-snippets/${smallSnippet.id}`);
  assert.equal(preservedRead.json.code, updatedSmallCode, 'Existing HTML must never be wiped by an empty save');
  console.log('✅ TEST 6 PASSED: Empty/whitespace HTML rejected (400) while preserving existing saved HTML.');

  // TEST 7: Unauthorized save/delete rejected with 401 across dedicated and /api/data routes
  const unauthSave = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Hacked',
    code: '<script>alert(1)</script>',
    placement: 'head'
  });
  assert.equal(unauthSave.status, 401);

  const badTokenSave = await invokePagesApi(env, 'PUT', `/api/data/html_snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Hacked',
    code: '<script>alert(1)</script>',
    placement: 'head'
  }, { Authorization: 'Bearer unauthorized_token_123' });
  assert.equal(badTokenSave.status, 401);

  const unauthDelete = await invokePagesApi(env, 'DELETE', `/api/html-snippets/${smallSnippet.id}`);
  assert.equal(unauthDelete.status, 401);

  const stillIntactRead = await invokePagesApi(env, 'GET', `/api/html-snippets/${smallSnippet.id}`);
  assert.equal(stillIntactRead.json.code, updatedSmallCode);
  console.log('✅ TEST 7 PASSED: Unauthorized writes/deletes blocked with 401 Unauthorized across all endpoints.');

  // TEST 8: Optimistic concurrency (409 Conflict on stale expectedVersion) & Force Overwrite
  const staleConflict = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Small AdSense Verification Head Tag',
    code: '<div>stale edit</div>',
    placement: 'head',
    isActive: true,
    expectedVersion: 1 // current DB version is higher after updates/toggles
  }, adminHeaders);
  assert.equal(staleConflict.status, 409);
  assert.equal(staleConflict.json.conflict, true);
  assert.ok(staleConflict.json.latest && staleConflict.json.latest.code === updatedSmallCode);

  const forceSave = await invokePagesApi(env, 'PUT', `/api/html-snippets/${smallSnippet.id}`, {
    id: smallSnippet.id,
    title: 'Small AdSense Verification Head Tag',
    code: `${updatedSmallCode}\n<!-- forced update -->`,
    placement: 'head',
    isActive: true,
    expectedVersion: 1,
    forceOverwrite: true
  }, adminHeaders);
  assert.equal(forceSave.status, 200);
  assert.match(forceSave.json.snippet.code, /<!-- forced update -->/);
  console.log('✅ TEST 8 PASSED: Optimistic concurrency detects stale edits (409 + latest) and supports forceOverwrite.');

  // TEST 9: Missing D1 database binding and failing D1 write fail loudly (never fake 200)
  const missingDbEnv = { APPSTORE_SYNC_API_KEY: ADMIN_KEY, ADMIN_EMAIL: 'tonygists@gmail.com' };
  const missingDbSave = await invokePagesApi(missingDbEnv, 'PUT', '/api/html-snippets/no_db_test', {
    id: 'no_db_test',
    title: 'Should Fail Explicitly',
    code: '<div>Test</div>',
    placement: 'head',
    isActive: true
  }, adminHeaders);
  assert.ok(missingDbSave.status === 502 || missingDbSave.status === 503, `Expected 502 or 503 when D1 unavailable, got ${missingDbSave.status}`);
  assert.equal(missingDbSave.json.success, false);

  const failingDbEnv = {
    DB: {
      prepare(sql: string) {
        return {
          bind() {
            return {
              async run() {
                if (/^INSERT INTO documents/i.test(sql.trim())) {
                  throw new Error('D1 SQLITE_BUSY write error');
                }
                return { success: true };
              },
              async first() {
                return null;
              },
              async all() {
                return { results: [] };
              }
            };
          }
        };
      }
    },
    APPSTORE_SYNC_API_KEY: ADMIN_KEY,
    ADMIN_EMAIL: 'tonygists@gmail.com'
  };
  const failedDbWrite = await invokePagesApi(failingDbEnv, 'PUT', '/api/html-snippets/fail_write_test', {
    id: 'fail_write_test',
    title: 'Fail Write Test',
    code: '<div>Test</div>',
    placement: 'head',
    isActive: true
  }, adminHeaders);
  assert.equal(failedDbWrite.status, 500);
  assert.equal(failedDbWrite.json.success, false);
  assert.match(failedDbWrite.json.error || '', /D1 SQLITE_BUSY/);
  console.log('✅ TEST 9 PASSED: Missing D1 binding (502/503) and D1 write failures (500) fail loudly without fake 200s.');

  // TEST 10: /api/data/html_snippets/:id fallback route & client db.ts fetch error propagation
  const dataRoutePatch = await invokePagesApi(
    env,
    'PATCH',
    `/api/data/html_snippets/${smallSnippet.id}`,
    { isActive: false, toggleOnly: true },
    adminHeaders
  );
  assert.equal(dataRoutePatch.status, 200);
  assert.equal(dataRoutePatch.json.isActive, false);
  assert.match(dataRoutePatch.json.code, /<!-- forced update -->/);

  // Client saveHtmlSnippet & fetchHtmlSnippets wired directly to in-memory D1 Pages handler via globalThis.fetch mock
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const parsedUrl = new URL(urlStr, 'https://www.tonygists.name.ng');
      const headers = new Headers(init?.headers || {});
      headers.set('X-AppStore-API-Key', ADMIN_KEY);
      const req = new Request(parsedUrl.toString(), {
        method: init?.method || 'GET',
        headers,
        body: init?.body
      });
      return onRequest({ request: req, env });
    }) as typeof fetch;

    const clientSaved = await saveHtmlSnippet({
      id: 'client_roundtrip_1',
      title: 'Client Roundtrip Gadget',
      code: '<div class="tg-client">Persisted via client helper</div>',
      placement: 'footer',
      isActive: true,
      enabled: true
    });
    assert.equal(clientSaved.id, 'client_roundtrip_1');
    assert.equal(clientSaved.version, 1);

    const toggledOff = await toggleHtmlSnippetStatus('client_roundtrip_1', false);
    assert.equal(toggledOff.isActive, false);
    assert.equal(toggledOff.code, '<div class="tg-client">Persisted via client helper</div>');

    const fetchedList = await fetchHtmlSnippets({ throwOnError: true });
    const foundClientItem = fetchedList.find((item) => item.id === 'client_roundtrip_1');
    assert.ok(foundClientItem, 'Saved snippet should exist in fresh fetchHtmlSnippets()');
    assert.equal(foundClientItem?.isActive, false);

    // Simulate failed server write -> client MUST reject with HtmlSnippetSaveError, never fake success
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: 'Simulated D1 write failure' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      })) as typeof fetch;

    await assert.rejects(
      () =>
        saveHtmlSnippet({
          id: 'client_roundtrip_1',
          title: 'Client Roundtrip Gadget',
          code: '<div>Should reject</div>',
          placement: 'footer',
          isActive: true
        }),
      (err: any) => err instanceof HtmlSnippetSaveError && err.status === 500 && /Simulated D1 write failure/.test(err.message)
    );

    // Restore working fetch mock to verify deleteHtmlSnippet cleanly
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const parsedUrl = new URL(urlStr, 'https://www.tonygists.name.ng');
      const headers = new Headers(init?.headers || {});
      headers.set('X-AppStore-API-Key', ADMIN_KEY);
      return onRequest({
        request: new Request(parsedUrl.toString(), { method: init?.method || 'GET', headers, body: init?.body }),
        env
      });
    }) as typeof fetch;

    await deleteHtmlSnippet('client_roundtrip_1');
    const afterDeleteList = await fetchHtmlSnippets({ throwOnError: true });
    assert.equal(afterDeleteList.some((item) => item.id === 'client_roundtrip_1'), false);

    // Pages can return a JSON 404 even though the authoritative Worker route exists.
    // Verify the shared helper retries the Worker instead of treating that 404 as final.
    const originalWindow = (globalThis as any).window;
    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { location: { hostname: 'www.tonygists.name.ng' } }
      });
      let workerFallbackCalled = false;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('/api/')) {
          return new Response(JSON.stringify({ error: 'Endpoint not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        workerFallbackCalled = true;
        const parsedUrl = new URL(urlStr);
        const headers = new Headers(init?.headers || {});
        headers.set('X-AppStore-API-Key', ADMIN_KEY);
        return worker.fetch(new Request(parsedUrl.toString(), {
          method: init?.method || 'GET',
          headers,
          body: init?.body
        }), env as any, { waitUntil: () => {} });
      }) as typeof fetch;

      const fallbackSaved = await saveHtmlSnippet({
        id: 'worker_fallback_roundtrip',
        title: 'Worker Fallback Roundtrip',
        code: '<div>Saved through the authoritative Worker</div>',
        placement: 'footer',
        isActive: false
      });
      assert.equal(fallbackSaved.id, 'worker_fallback_roundtrip');
      assert.equal(workerFallbackCalled, true);
      await deleteHtmlSnippet('worker_fallback_roundtrip');
      assert.equal(workerFallbackCalled, true);
    } finally {
      if (originalWindow === undefined) delete (globalThis as any).window;
      else Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Sanity-check shared validator limit (>2MB -> 413)
  const oversized = 'x'.repeat(2 * 1024 * 1024 + 32);
  const oversizeRes = validateAndBuildHtmlSnippetSave({
    id: 'oversize_doc',
    payload: { id: 'oversize_doc', title: 'Too Big', code: oversized, placement: 'head' }
  });
  assert.equal(oversizeRes.ok, false);
  if (!oversizeRes.ok) {
    assert.equal(oversizeRes.status, 413);
  }

  // TEST 11: Worker DELETE /api/html-snippets/:id & /api/data/html_snippets/:id + 401/404/isolation/live placement filtering
  const wSaveA = await invokeWorkerApi(env, 'PUT', '/api/html-snippets/w_keep_active', {
    id: 'w_keep_active',
    title: 'Active Footer Badge',
    code: '<div id="keep-me">Live</div>',
    placement: 'footer',
    isActive: true
  }, adminHeaders);
  assert.equal(wSaveA.status, 200);

  const wSaveB = await invokeWorkerApi(env, 'PUT', '/api/html-snippets/w_delete_target', {
    id: 'w_delete_target',
    title: 'Flag Counter Duplicate',
    code: '<div id="delete-me">Counter</div>',
    placement: 'footer',
    isActive: true
  }, adminHeaders);
  assert.equal(wSaveB.status, 200);

  // Unauth delete -> 401 with exact message
  const wUnauthDel = await invokeWorkerApi(env, 'DELETE', '/api/html-snippets/w_delete_target');
  assert.equal(wUnauthDel.status, 401);
  assert.equal(wUnauthDel.json.error, 'You are not authorized to delete this HTML code.');

  // Delete non-existent -> 404 with exact message
  const wMissingDel = await invokeWorkerApi(env, 'DELETE', '/api/html-snippets/does_not_exist_999', undefined, adminHeaders);
  assert.equal(wMissingDel.status, 404);
  assert.equal(wMissingDel.json.error, 'The selected HTML record does not exist.');

  // Authorized delete -> 200 + permanent removal + keeps sibling intact
  const wDel = await invokeWorkerApi(env, 'DELETE', '/api/html-snippets/w_delete_target', undefined, adminHeaders);
  assert.equal(wDel.status, 200);
  assert.equal(wDel.json.success, true);
  assert.equal(wDel.json.message, 'HTML code deleted successfully.');

  // Repeat delete -> 404 (not falsely returning 200)
  const wDelRepeat = await invokeWorkerApi(env, 'DELETE', '/api/html-snippets/w_delete_target', undefined, adminHeaders);
  assert.equal(wDelRepeat.status, 404);

  // Test fallback DELETE /api/data/html_snippets/:id on separate record
  await invokeWorkerApi(env, 'PUT', '/api/html-snippets/w_data_del', {
    id: 'w_data_del',
    title: 'Data Route Delete Target',
    code: '<span>bye</span>',
    placement: 'sidebar',
    isActive: true
  }, adminHeaders);
  const wDataDel = await invokeWorkerApi(env, 'DELETE', '/api/data/html_snippets/w_data_del', undefined, adminHeaders);
  assert.equal(wDataDel.status, 200);
  assert.equal(wDataDel.json.message, 'HTML code deleted successfully.');

  // Sibling snippet remains intact & live active placements only include non-deleted active snippets
  const workerList = await invokeWorkerApi(env, 'GET', '/api/html-snippets');
  assert.equal(workerList.status, 200);
  const activeFooterPlacements = (workerList.json as any[]).filter(
    (s) => Boolean(s.isActive ?? s.enabled) && s.placement === 'footer'
  );
  assert.equal(activeFooterPlacements.some((s) => s.id === 'w_delete_target'), false);
  assert.equal(activeFooterPlacements.some((s) => s.id === 'w_keep_active'), true);

  console.log('✅ TEST 11 PASSED: Worker DELETE endpoints (200/401/404), /api/data fallback, sibling isolation, and live placement filtering verified.');
  console.log('=====================================================');
  console.log('ALL ADMIN HTML EDITOR PERSISTENCE TESTS PASSED!');
  console.log('=====================================================');
}

runTests().catch((err) => {
  console.error('❌ HTML EDITOR SAVE TEST SUITE FAILED:', err);
  process.exit(1);
});
