import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RESEND_MAX_BATCH_SIZE,
  RESEND_BATCH_PACING_MS,
  RESEND_INDIVIDUAL_CONCURRENCY,
  RESEND_INDIVIDUAL_PACING_MS,
  generateContinuationLeaseToken,
  resolveEmailImageAssetStrategy,
} from '../src/lib/newsletterHelpers';

function runUnitTests() {
  assert.equal(RESEND_MAX_BATCH_SIZE, 100);
  assert.equal(RESEND_BATCH_PACING_MS, 520);
  assert.equal(RESEND_INDIVIDUAL_CONCURRENCY, 2);
  assert.equal(RESEND_INDIVIDUAL_PACING_MS, 550);

  // 1. Default 'embed' with HTTPS URL allows batch API without CID attachments
  const embedUrl = resolveEmailImageAssetStrategy(
    'embed',
    [{ url: 'https://cdn.tonygists.name.ng/banner.jpg', base64Content: 'abc' }],
    0
  );
  assert.deepEqual(embedUrl, {
    canUseBatchApi: true,
    useCidForEmail: false,
    allImagesHavePublicUrls: true,
  });

  // 2. 'embed' with base64-only (no public URL) uses CID and disables batch API
  const embedBase64Only = resolveEmailImageAssetStrategy(
    'embed',
    [{ base64Content: 'abc' }],
    0
  );
  assert.deepEqual(embedBase64Only, {
    canUseBatchApi: false,
    useCidForEmail: true,
    allImagesHavePublicUrls: false,
  });

  // 3. 'attach' disables batch API even when public URLs exist
  const attachMode = resolveEmailImageAssetStrategy(
    'attach',
    [{ url: 'https://cdn.tonygists.name.ng/banner.jpg' }],
    0
  );
  assert.deepEqual(attachMode, {
    canUseBatchApi: false,
    useCidForEmail: false,
    allImagesHavePublicUrls: true,
  });

  // 4. 'both' uses CID and disables batch API
  const bothMode = resolveEmailImageAssetStrategy(
    'both',
    [{ url: 'https://cdn.tonygists.name.ng/banner.jpg' }],
    0
  );
  assert.deepEqual(bothMode, {
    canUseBatchApi: false,
    useCidForEmail: true,
    allImagesHavePublicUrls: true,
  });

  // 5. Extra general attachments disable batch API even when images are public HTTPS URLs
  const extraAttachmentMode = resolveEmailImageAssetStrategy(
    'embed',
    [{ url: 'https://cdn.tonygists.name.ng/banner.jpg' }],
    1
  );
  assert.deepEqual(extraAttachmentMode, {
    canUseBatchApi: false,
    useCidForEmail: false,
    allImagesHavePublicUrls: true,
  });

  // 6. No images and no attachments allows batch API
  const noAssets = resolveEmailImageAssetStrategy('embed', [], 0);
  assert.deepEqual(noAssets, {
    canUseBatchApi: true,
    useCidForEmail: false,
    allImagesHavePublicUrls: true,
  });

  // 7. Single-use continuation lease tokens are unique & formatted
  const t1 = generateContinuationLeaseToken();
  const t2 = generateContinuationLeaseToken();
  assert.ok(t1.startsWith('cont_'), `Expected token prefix cont_, got ${t1}`);
  assert.ok(t2.startsWith('cont_'), `Expected token prefix cont_, got ${t2}`);
  assert.notEqual(t1, t2);
  assert.ok(t1.length >= 24, `Expected high-entropy token length >= 24, got ${t1.length}`);
}

function runStructuralTests() {
  const root = process.cwd();
  const workerSrc = fs.readFileSync(path.join(root, 'worker.ts'), 'utf8');
  const pagesSrc = fs.readFileSync(path.join(root, 'functions/api/[[catchall]].ts'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');

  // Worker fast-dispatch & self-continuation checks
  assert.ok(workerSrc.includes('WORKER_RESEND_BATCH_SIZE = RESEND_MAX_BATCH_SIZE'));
  assert.ok(workerSrc.includes('WORKER_STALE_LEASE_MS = 22000'));
  assert.ok(workerSrc.includes('WORKER_INITIAL_STALE_MS = 8000'));
  assert.ok(workerSrc.includes('verifySingleUseContinuationLeaseWorker'));
  assert.ok(workerSrc.includes('X-Continuation-Lease'));
  assert.ok(workerSrc.includes('timingSafeEqualStrings'));
  assert.ok(workerSrc.includes('skipFullScan: true'));
  assert.ok(workerSrc.includes('RESEND_BATCH_PACING_MS'));

  // Pages fast-dispatch & bugfix checks
  assert.ok(pagesSrc.includes('PAGES_RESEND_BATCH_SIZE = RESEND_MAX_BATCH_SIZE'));
  assert.ok(pagesSrc.includes('PAGES_STALE_LEASE_MS = 22000'));
  assert.ok(pagesSrc.includes('PAGES_INITIAL_STALE_MS = 8000'));
  assert.ok(pagesSrc.includes('verifySingleUseContinuationLeasePages'));
  assert.ok(pagesSrc.includes('X-Continuation-Lease'));
  assert.ok(pagesSrc.includes('skipFullScan: true'));
  assert.ok(!pagesSrc.includes("getD1CollectionDocs(env.DB, 'newsletterSubscribers')"));
  assert.ok(pagesSrc.includes('getAllD1SubscribersUnified(env.DB)'));

  // Express fast-dispatch checks (all 3 runners: broadcast, campaign, batch)
  assert.ok(serverSrc.includes('resolveEmailImageAssetStrategy'));
  assert.ok(serverSrc.includes('RESEND_MAX_BATCH_SIZE'));
  assert.ok(serverSrc.includes('RESEND_BATCH_PACING_MS'));
  assert.ok(serverSrc.includes('RESEND_INDIVIDUAL_PACING_MS'));
  assert.ok(serverSrc.includes('preloadedSubsByEmail'));

  // Preserve campaign delete feature across Worker, Pages, and Express
  assert.ok(workerSrc.includes("if (!subAction && method === 'DELETE')"));
  assert.ok(pagesSrc.includes("if (!subAction && method === 'DELETE')"));
  assert.ok(serverSrc.includes("app.delete('/api/newsletter/campaigns/:id'"));
}

runUnitTests();
runStructuralTests();
console.log('fastDispatch.test.ts: ALL PASSED');
