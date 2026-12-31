import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function read(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function run() {
  const worker = read('worker.ts');
  const pages = read('functions/api/[[catchall]].ts');
  const panel = read('src/components/admin/BroadcastProgressPanel.tsx');

  // 1. Worker chunk & stale-lease timing guards
  assert.match(worker, /const WORKER_CHUNK_MAX_MS = 18000;/, 'worker chunk budget must be 18s');
  assert.match(worker, /const WORKER_STALE_LEASE_MS = 25000;/, 'worker stale lease must be 25s');
  assert.match(worker, /const WORKER_INITIAL_STALE_MS = 8000;/, 'worker initial stale lease must be 8s');

  // 2. Pages chunk & stale-lease timing guards
  assert.match(pages, /const PAGES_CHUNK_MAX_MS = 18000;/, 'pages chunk budget must be 18s');
  assert.match(pages, /const PAGES_STALE_LEASE_MS = 25000;/, 'pages stale lease must be 25s');
  assert.match(pages, /const PAGES_INITIAL_STALE_MS = 8000;/, 'pages initial stale lease must be 8s');

  // 3. runWorkerBroadcastTask invariants
  const wStart = worker.indexOf('async function runWorkerBroadcastTask(');
  assert.ok(wStart !== -1, 'missing runWorkerBroadcastTask');
  const wBody = worker.slice(wStart, wStart + 22000);
  assert.ok(wBody.includes('preloadedJob?: any'), 'worker task must accept preloadedJob');
  assert.ok(wBody.includes('const hydratedSubs = await hydrateBackupSubscribersInD1(env.DB, rawSubs, rawSuppressionMap);'), 'worker task must hydrate backup subscribers once per chunk');
  assert.ok(wBody.includes('skipFullScan: true,'), 'worker wave loop must set skipFullScan: true');
  assert.ok(wBody.includes('Image hydration timed out'), 'worker task must bound image hydration with a timeout race');
  assert.ok(wBody.includes('maxAttempts: 2,'), 'worker Resend batch send must bound retries to maxAttempts: 2');
  assert.ok(wBody.includes("r.status = 'Queued';"), 'worker task must reclaim orphaned Processing/Sending rows');

  // 4. runPagesBroadcastTask invariants
  const pStart = pages.indexOf('async function runPagesBroadcastTask(');
  assert.ok(pStart !== -1, 'missing runPagesBroadcastTask');
  const pBody = pages.slice(pStart, pStart + 22000);
  assert.ok(pBody.includes('preloadedJob?: any'), 'pages task must accept preloadedJob');
  assert.ok(pBody.includes('const hydratedSubs = await hydrateBackupSubscribersInD1Pages(env.DB, rawSubs, rawSuppressionMap);'), 'pages task must hydrate backup subscribers once per chunk');
  assert.ok(pBody.includes('skipFullScan: true,'), 'pages wave loop must set skipFullScan: true');
  assert.ok(pBody.includes('Image hydration timed out'), 'pages task must bound image hydration with a timeout race');
  assert.ok(pBody.includes('maxAttempts: 2,'), 'pages Resend batch send must bound retries to maxAttempts: 2');
  assert.ok(pBody.includes("r.status = 'Queued';"), 'pages task must reclaim orphaned Processing/Sending rows');

  // 5. Auto-reclaim on never-started broadcasts & preloadedJob reuse
  assert.ok(worker.includes('neverStartedStale'), 'worker routes must check neverStartedStale');
  assert.ok(pages.includes('neverStartedStale'), 'pages routes must check neverStartedStale');
  assert.ok((worker.match(/preloadedJob:/g) || []).length >= 4, 'worker routes should pass preloadedJob on active/start/resume/get');
  assert.ok((pages.match(/preloadedJob:/g) || []).length >= 4, 'pages routes should pass preloadedJob on active/start/resume/get');

  // 6. Image fetch timeout in both runtimes
  const wImgStart = worker.indexOf('async function hydrateEmailImagesWorker(');
  assert.ok(wImgStart !== -1 && worker.slice(wImgStart, wImgStart + 4000).includes('.timeout(6000)'), 'worker image fetch must have 6s timeout');
  const pImgStart = pages.indexOf('async function hydrateEmailImagesPages(');
  assert.ok(pImgStart !== -1 && pages.slice(pImgStart, pImgStart + 4000).includes('.timeout(6000)'), 'pages image fetch must have 6s timeout');

  // 7. BroadcastProgressPanel stall detection thresholds
  assert.ok(panel.includes('neverStarted ? ageMs > 10000 : ageMs > 25000'), 'BroadcastProgressPanel must flag never-started stalls after 10s and active stalls after 25s');

  console.log('All broadcast dispatch regression checks passed!');
}

run();
