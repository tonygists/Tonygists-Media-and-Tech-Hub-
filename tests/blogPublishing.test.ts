import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TONYGISTS_PUBLIC_ORIGIN,
  parseWatDateTimeToIso,
  formatWatDateTime,
  toWatDateTimeLocalInput,
  hasSpecificBloggerPostUrl,
  isGenuineBloggerPost,
  resolvePostUrls,
  isScheduledPostDue,
  isPostPubliclyVisible,
  enrichPostWithCanonicalUrls,
} from '../src/lib/blogPublishing';
import { isRestrictedTopic } from '../src/lib/blogDeduplication';
import type { BlogPost } from '../src/types';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. WAT (UTC+1) timezone conversion
test('parseWatDateTimeToIso converts naive datetime-local string as Nigeria WAT (UTC+1)', () => {
  assert.equal(parseWatDateTimeToIso('2027-01-02T14:30'), '2027-01-02T13:30:00.000Z');
  assert.equal(parseWatDateTimeToIso('2027-01-01T00:15'), '2026-12-31T23:15:00.000Z');
  // Explicit UTC / offset preserved
  assert.equal(parseWatDateTimeToIso('2027-01-02T14:30:00.000Z'), '2027-01-02T14:30:00.000Z');
  assert.equal(parseWatDateTimeToIso('2027-01-02T14:30:00+02:00'), '2027-01-02T12:30:00.000Z');
});

test('toWatDateTimeLocalInput and formatWatDateTime format strictly in WAT', () => {
  assert.equal(toWatDateTimeLocalInput('2027-01-02T13:30:00.000Z'), '2027-01-02T14:30');
  const formatted = formatWatDateTime('2027-01-02T13:30:00.000Z');
  assert.match(formatted, /WAT$/);
  assert.match(formatted, /2:30/);
});

// 2. Public visibility rules for published & scheduled posts
test('isPostPubliclyVisible allows published posts and hides drafts/unpublished/deleted', () => {
  const now = Date.parse('2027-01-01T12:00:00.000Z');
  assert.equal(isPostPubliclyVisible({ status: 'published', published: true, publishedAt: '2026-12-31T10:00:00.000Z' }, now), true);
  assert.equal(isPostPubliclyVisible({ status: 'draft', published: false, publishedAt: '2026-12-31T10:00:00.000Z' }, now), false);
  assert.equal(isPostPubliclyVisible({ status: 'unpublished', published: false, publishedAt: '2026-12-31T10:00:00.000Z' }, now), false);
  assert.equal(isPostPubliclyVisible({ status: 'deleted', published: false, publishedAt: '2026-12-31T10:00:00.000Z' }, now), false);
});

test('isPostPubliclyVisible strictly enforces scheduled publish times', () => {
  const now = Date.parse('2027-01-01T12:00:00.000Z');
  const futureScheduled = {
    status: 'scheduled',
    published: false,
    scheduledAt: '2027-01-01T13:00:00.000Z',
    publishedAt: '2027-01-01T13:00:00.000Z',
  };
  const dueScheduled = {
    status: 'scheduled',
    published: false,
    scheduledAt: '2027-01-01T11:55:00.000Z',
    publishedAt: '2027-01-01T11:55:00.000Z',
  };
  const publishedFuture = {
    status: 'published',
    published: true,
    publishedAt: '2027-01-02T12:00:00.000Z',
  };

  assert.equal(isScheduledPostDue(futureScheduled, now), false);
  assert.equal(isPostPubliclyVisible(futureScheduled, now), false);
  assert.equal(isScheduledPostDue(dueScheduled, now), true);
  assert.equal(isPostPubliclyVisible(dueScheduled, now), true);
  assert.equal(isPostPubliclyVisible(publishedFuture, now), false);
});

// 3. Unique TonyGists URL vs Blogger URL resolution
test('hasSpecificBloggerPostUrl rejects bare root Blogger homepage', () => {
  assert.equal(hasSpecificBloggerPostUrl('https://tonyodijie.blogspot.com/'), false);
  assert.equal(hasSpecificBloggerPostUrl('https://tonyodijie.blogspot.com'), false);
  assert.equal(hasSpecificBloggerPostUrl('https://tonyodijie.blogspot.com/2026/09/sample-post.html'), true);
});

test('resolvePostUrls never assigns tonyodijie.blogspot.com/ to native posts', () => {
  const nativePost: Record<string, any> = {
    id: 'post_1798678286538',
    slug: 'happy-new-year-2027-wishes',
    source: 'native',
    originalUrl: 'https://tonyodijie.blogspot.com/',
  };
  const urls = resolvePostUrls(nativePost, TONYGISTS_PUBLIC_ORIGIN);
  assert.equal(urls.isBloggerHosted, false);
  assert.equal(urls.bloggerUrl, null);
  assert.equal(urls.publicPath, '/blog/happy-new-year-2027-wishes');
  assert.equal(urls.publicUrl, 'https://www.tonygists.name.ng/blog/happy-new-year-2027-wishes');
  assert.equal(urls.displayUrl, 'https://www.tonygists.name.ng/blog/happy-new-year-2027-wishes');

  const cleaned = enrichPostWithCanonicalUrls(nativePost, TONYGISTS_PUBLIC_ORIGIN);
  assert.equal(cleaned.originalUrl, undefined);
  assert.equal(cleaned.publicUrl, 'https://www.tonygists.name.ng/blog/happy-new-year-2027-wishes');
  assert.equal(cleaned.publishingDestination, 'tonygists');
});

test('resolvePostUrls preserves genuine Blogger post URLs', () => {
  const bloggerPost = {
    id: 'blogger_98765',
    slug: 'classic-guide-2026',
    source: 'blogger',
    isBloggerPost: true,
    bloggerId: '98765',
    originalUrl: 'https://tonyodijie.blogspot.com/2026/09/classic-guide.html',
  };
  assert.equal(isGenuineBloggerPost(bloggerPost), true);
  const urls = resolvePostUrls(bloggerPost, TONYGISTS_PUBLIC_ORIGIN);
  assert.equal(urls.isBloggerHosted, true);
  assert.equal(urls.bloggerUrl, 'https://tonyodijie.blogspot.com/2026/09/classic-guide.html');
  assert.equal(urls.publicUrl, 'https://www.tonygists.name.ng/blog/classic-guide-2026');
});

// 4. Native Entertainment and Digital Skills download posts are never hidden by topic filter
test('isRestrictedTopic allows native Entertainment and download tutorials while blocking raw stubs', () => {
  assert.equal(
    isRestrictedTopic({
      id: 'post_1798678286538',
      title: 'Happy new year 2027: Warm Wishes and Reflections',
      category: 'Entertainment',
      source: 'native',
    } as BlogPost),
    false
  );
  assert.equal(
    isRestrictedTopic({
      id: 'post_1798703616153',
      title: 'How to download Tonygist Media Android App Safely',
      category: 'Digital Skills and Tutorials',
      source: 'native',
    } as BlogPost),
    false
  );
  assert.equal(
    isRestrictedTopic({
      id: 'robots_1',
      title: 'robots.txt',
      category: 'Technology',
      source: 'native',
    } as BlogPost),
    true
  );
});

// 5. Structural assertions on updated source files
const root = process.cwd();
test('BloggerPostManager has top synced scrollbar, sticky header, Blog URL column, copy link, and no bare Blogger fallback', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/views/admin/BloggerPostManager.tsx'), 'utf-8');
  assert.match(src, /topScrollRef/);
  assert.match(src, /sticky top-0 z-10/);
  assert.match(src, /max-h-\[68vh\]/);
  assert.match(src, />Blog URL</);
  assert.match(src, />Post ID</);
  assert.match(src, /handleCopyUrl/);
  assert.match(src, /Scheduled \(\{metrics\.scheduled\}\)/);
  assert.doesNotMatch(src, /post\.originalUrl\s*\|\|\s*`https:\/\/tonyodijie\.blogspot\.com\/`/);
});

test('workerBlogAutomation exposes D1-authoritative admin/public blog routes and scheduled promotion', () => {
  const src = fs.readFileSync(path.join(root, 'src/lib/workerBlogAutomation.ts'), 'utf-8');
  assert.match(src, /promoteDueScheduledPostsInPlace/);
  assert.match(src, /\/api\/blogger\/posts/);
  assert.match(src, /\/api\/blogger\/publish-status/);
  assert.match(src, /\/api\/admin\/blog\/bulk-status/);
  assert.match(src, /\/api\/admin\/blog\/bulk-delete/);
});

test('db.ts removes +24h future leak, emits tonygists:posts-updated, and uses isPostPubliclyVisible', () => {
  const src = fs.readFileSync(path.join(root, 'src/lib/db.ts'), 'utf-8');
  assert.doesNotMatch(src, /Date\.now\(\)\s*\+\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/);
  assert.match(src, /tonygists:posts-updated/);
  assert.match(src, /isPostPubliclyVisible/);
});

test('AiBlogGeneratorModal normalizes schedule picker strictly in WAT (UTC+1)', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/views/admin/AiBlogGeneratorModal.tsx'), 'utf-8');
  assert.match(src, /parseWatDateTimeToIso/);
  assert.match(src, /formatWatDateTime/);
  assert.match(src, /WAT \/ UTC\+1/);
});

console.log(`\nAll ${passed} blog publishing tests passed!`);
