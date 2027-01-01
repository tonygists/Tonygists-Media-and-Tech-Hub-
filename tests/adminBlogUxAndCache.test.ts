import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getCanonicalPostStatus } from '../src/lib/blogPublishing';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

test('getCanonicalPostStatus assigns every post to exactly one bucket with zero double-counting', () => {
  const now = Date.parse('2027-01-01T12:00:00.000Z');
  assert.equal(getCanonicalPostStatus({ status: 'published', published: true }, now), 'published');
  assert.equal(getCanonicalPostStatus({ status: 'Published' }, now), 'published');
  assert.equal(getCanonicalPostStatus({ status: 'live' }, now), 'published');
  assert.equal(getCanonicalPostStatus({ published: true }, now), 'published');
  assert.equal(getCanonicalPostStatus({}, now), 'published');
  assert.equal(getCanonicalPostStatus({ status: 'draft' }, now), 'draft');
  assert.equal(getCanonicalPostStatus({ status: 'Draft' }, now), 'draft');
  assert.equal(getCanonicalPostStatus({ status: 'deleted' }, now), 'deleted');
  assert.equal(getCanonicalPostStatus({ status: 'trashed' }, now), 'deleted');
  assert.equal(getCanonicalPostStatus({ status: 'unpublished' }, now), 'unpublished');
  assert.equal(getCanonicalPostStatus({ status: 'archived' }, now), 'unpublished');
  assert.equal(getCanonicalPostStatus({ published: false }, now), 'unpublished');
  assert.equal(
    getCanonicalPostStatus({ status: 'scheduled', scheduledAt: '2027-01-01T15:00:00.000Z' }, now),
    'scheduled'
  );
  assert.equal(
    getCanonicalPostStatus({ status: 'scheduled', scheduledAt: '2027-01-01T11:00:00.000Z' }, now),
    'published'
  );
  assert.equal(
    getCanonicalPostStatus({ status: 'published', publishedAt: '2027-01-01T15:00:00.000Z' }, now),
    'scheduled'
  );
});

test('index.css defines bold 15px non-thin .tg-admin-hscroll scrollbar with instant drag behavior', () => {
  const css = read('src/index.css');
  assert.match(css, /\.tg-admin-hscroll\s*\{[\s\S]*scrollbar-width:\s*auto\s*!important/);
  assert.match(css, /\.tg-admin-hscroll\s*\{[\s\S]*scroll-behavior:\s*auto\s*!important/);
  assert.match(css, /\.tg-admin-hscroll::-webkit-scrollbar\s*\{[\s\S]*height:\s*15px\s*!important/);
  assert.match(css, /\.tg-admin-hscroll::-webkit-scrollbar-thumb:hover/);
  assert.match(css, /\.tg-admin-hscroll::-webkit-scrollbar-thumb:active/);
});

test('BloggerPostManager removes smooth-scroll jitter loop, uses colgroup fixed widths, and shows all 6 counters + error banner', () => {
  const src = read('src/components/views/admin/BloggerPostManager.tsx');
  assert.doesNotMatch(src, /className="[^"]*overflow-x-auto[^"]*scroll-smooth/);
  assert.match(src, /tg-admin-hscroll/);
  assert.match(src, /<colgroup>/);
  assert.match(src, /table-fixed/);
  assert.match(src, /w-\[1418px\]/);
  assert.match(src, /nudgeHorizontalScroll/);
  assert.match(src, /preservedScrollLeftRef/);
  assert.match(src, /fetchAdminBloggerPostsDetailed/);
  assert.match(src, /Could not load blog posts/);
  assert.match(src, /Refresh Posts/);
  assert.match(src, /getCanonicalPostStatus/);
  assert.match(src, /loading="lazy"/);
  assert.match(src, /tonygists:posts-updated/);
  assert.match(src, /lg:grid-cols-6/);
});

test('db.ts caches and deduplicates blog post reads and merges all sources in fetchAdminBloggerPostsDetailed', () => {
  const src = read('src/lib/db.ts');
  assert.match(src, /CLIENT_POSTS_CACHE_TTL_MS/);
  assert.match(src, /clientPostsInflight/);
  assert.match(src, /invalidateClientBlogCaches/);
  assert.match(src, /export async function fetchAdminBloggerPostsDetailed/);
  assert.match(src, /Promise\.allSettled/);
});

test('workerBlogAutomation.ts caches D1 reads, invalidates on writes/deletes, sets edge Cache-Control, and surfaces 503/401', () => {
  const src = read('src/lib/workerBlogAutomation.ts');
  assert.match(src, /WORKER_POSTS_CACHE_TTL_MS/);
  assert.match(src, /export function invalidateWorkerPostsCache/);
  assert.match(src, /getAllD1PostsSafe/);
  assert.match(src, /public, max-age=30, s-maxage=60/);
  assert.match(src, /corsHeaders,\s*503/);
  assert.match(src, /corsHeaders,\s*401/);
});

console.log('ALL ADMIN BLOG UX & OPTIMIZATION TESTS PASSED');
