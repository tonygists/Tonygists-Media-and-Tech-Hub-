import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

runTest('DashboardView removes blocking Google Cloud Services loading screen', () => {
  const src = read('src/components/views/DashboardView.tsx');
  assert.ok(!src.includes('Reflecting active document pools from Google Cloud Services'), 'Blocking message must be removed');
  assert.ok(!src.includes('Force Refresh Dashboard'), 'Force Refresh Dashboard button must be removed');
  assert.ok(src.includes('const [isLoading, setIsLoading] = useState(false);'), 'Admin workspace isLoading must default to false');
  assert.ok(src.includes('reloadInflightRef'), 'Concurrent reloadAllAdminData calls must be deduplicated');
});

runTest('db.ts clears stale deleted tombstones on save/restore and trusts live D1 rows', () => {
  const src = read('src/lib/db.ts');
  assert.ok(src.includes('export function removeDeletedPostIds('), 'removeDeletedPostIds helper must exist');
  assert.ok(src.includes('DELETED_IDS_SYNC_TTL_MS'), 'syncDeletedIdsFromServer must be TTL-cached');
  assert.ok(src.includes('trustLiveServer: boolean = false'), 'register helpers must accept trustLiveServer flag');
  assert.ok(src.includes('registerPost(p, true, true);'), 'fetchBlogPosts must trust live /api/blog/posts records');
  assert.ok(src.includes('d1Outcome.value.forEach((p) => register(p, true, true));'), 'fetchAdminBloggerPostsDetailed must trust live D1 admin records');
  assert.ok(src.includes('removeDeletedPostIds([postId])'), 'updateBlogPostPublishStatus must clear stale deleted IDs when restoring/updating');
  assert.ok(src.includes('removeDeletedPostIds(postIds)'), 'bulkUpdateBlogPostStatus must clear stale deleted IDs when restoring/updating');
});

runTest('worker.ts and Pages catchall invalidate Worker posts cache on /api/data/posts mutations', () => {
  for (const file of ['worker.ts', 'functions/api/[[catchall]].ts']) {
    const src = read(file);
    const occurrences = (src.match(/if \(collectionName === 'posts'\) invalidateWorkerPostsCache\(\);/g) || []).length;
    assert.ok(occurrences >= 2, `${file} must invalidate worker posts cache on both write and delete (found ${occurrences})`);
  }
});

runTest('BloggerPostManager preserves non-blocking Refresh and Trash visibility', () => {
  const src = read('src/components/views/admin/BloggerPostManager.tsx');
  assert.ok(src.includes('fetchAdminBloggerPostsDetailed(forceRefresh)'), 'Admin manager must use merged D1+Firestore+catalog fetch');
  assert.ok(src.includes("if (statusFilter === 'deleted' && bucket !== 'deleted') return false;"), 'Trash filter must show soft-deleted posts');
  assert.ok(src.includes("handleSetSingleStatus(post, 'published')"), 'Posts in Trash/Draft/Scheduled must have one-click Publish restore');
});
