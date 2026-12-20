import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  DEFAULT_AUTHOR_OG_IMAGE,
  HOMEPAGE_SEO,
  TONY_ODIJIE_SEO,
  resolvePageSeoMetadata,
  injectSeoMetadataIntoHtml,
} from '../src/lib/seoMetadata';
import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';

const root = process.cwd();
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8');

function countMatches(html: string, re: RegExp): number {
  const matches = html.match(re);
  return matches ? matches.length : 0;
}

function getAttr(html: string, re: RegExp): string {
  const m = html.match(re);
  return m?.[1] ?? '';
}

function assertSingleCleanHead(label: string, html: string) {
  const checks: Array<[string, RegExp]> = [
    ['<title>', /<title\b[^>]*>[\s\S]*?<\/title>/gi],
    ['<link rel="canonical">', /<link\b[^>]*rel=["']canonical["'][^>]*>/gi],
    ['meta description', /<meta\b[^>]*name=["']description["'][^>]*>/gi],
    ['meta robots', /<meta\b[^>]*name=["']robots["'][^>]*>/gi],
    ['og:title', /<meta\b[^>]*property=["']og:title["'][^>]*>/gi],
    ['og:description', /<meta\b[^>]*property=["']og:description["'][^>]*>/gi],
    ['og:image', /<meta\b[^>]*property=["']og:image["'][^>]*>/gi],
    ['og:url', /<meta\b[^>]*property=["']og:url["'][^>]*>/gi],
    ['og:type', /<meta\b[^>]*property=["']og:type["'][^>]*>/gi],
    ['twitter:card', /<meta\b[^>]*name=["']twitter:card["'][^>]*>/gi],
    ['twitter:title', /<meta\b[^>]*name=["']twitter:title["'][^>]*>/gi],
    ['twitter:description', /<meta\b[^>]*name=["']twitter:description["'][^>]*>/gi],
    ['twitter:image', /<meta\b[^>]*name=["']twitter:image["'][^>]*>/gi],
    ['json-ld script', /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi],
  ];

  for (const [name, re] of checks) {
    const count = countMatches(html, re);
    assert.equal(count, 1, `[${label}] Expected exactly 1 ${name}, found ${count}`);
  }

  const canonical = getAttr(html, /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
  const ogUrl = getAttr(html, /<meta\b[^>]*property=["']og:url["'][^>]*content=["']([^"']+)["']/i);
  const ogImage = getAttr(html, /<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
  const twImage = getAttr(html, /<meta\b[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i);

  assert.ok(canonical.startsWith(CANONICAL_ORIGIN), `[${label}] canonical must use ${CANONICAL_ORIGIN}, got ${canonical}`);
  assert.ok(ogUrl.startsWith(CANONICAL_ORIGIN), `[${label}] og:url must use ${CANONICAL_ORIGIN}, got ${ogUrl}`);
  assert.ok(ogImage.startsWith('https://'), `[${label}] og:image must be HTTPS, got ${ogImage}`);
  assert.ok(twImage.startsWith('https://'), `[${label}] twitter:image must be HTTPS, got ${twImage}`);
  assert.ok(!/unsplash\.com/i.test(ogImage), `[${label}] og:image must not use Unsplash fallback: ${ogImage}`);
  assert.ok(!/https?:\/\/tonygists\.name\.ng/i.test(html.split('</head>')[0]), `[${label}] <head> must not contain non-www tonygists.name.ng URLs`);

  const jsonLdMatch = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
  assert.ok(jsonLdMatch?.[1], `[${label}] missing JSON-LD payload`);
  const parsed = JSON.parse(jsonLdMatch![1]);
  assert.equal(parsed['@context'], 'https://schema.org', `[${label}] JSON-LD @context invalid`);
}

// 1. Static assets exist
for (const relPath of [
  'public/images/og/tonygists-og-default.jpg',
  'public/images/og/tony-odijie-og.jpg',
  'public/favicon.png',
  'public/favicon.jpg',
  'public/favicon.ico',
]) {
  assert.ok(fs.existsSync(path.join(root, relPath)), `Missing required asset: ${relPath}`);
}

// 2. robots.txt allows /api/post-images/ before Disallow: /api/
const robotsTxt = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf-8');
const allowIdx = robotsTxt.indexOf('Allow: /api/post-images/');
const disallowApiIdx = robotsTxt.indexOf('Disallow: /api/');
assert.ok(allowIdx !== -1 && disallowApiIdx !== -1 && allowIdx < disallowApiIdx, 'public/robots.txt must Allow /api/post-images/ before Disallow /api/');

// 3. Static index.html homepage tags match cleanly
assertSingleCleanHead('index.html (raw)', indexHtml);

// 4. Homepage SSR HTML
const homeMeta = resolvePageSeoMetadata({ pathname: '/' });
const homeHtml = injectSeoMetadataIntoHtml(indexHtml, homeMeta);
assertSingleCleanHead('homepage', homeHtml);
assert.equal(homeMeta.title, HOMEPAGE_SEO.title);
assert.equal(homeMeta.description, HOMEPAGE_SEO.description);
assert.equal(homeMeta.ogImage, DEFAULT_OG_IMAGE);
assert.equal(homeMeta.ogType, 'website');

// 5. Author profile: /author/tony-odijie (fallback branded card)
const authorFallbackMeta = resolvePageSeoMetadata({ pathname: '/author/tony-odijie' });
const authorFallbackHtml = injectSeoMetadataIntoHtml(indexHtml, authorFallbackMeta);
assertSingleCleanHead('/author/tony-odijie (fallback)', authorFallbackHtml);
assert.equal(authorFallbackMeta.title, TONY_ODIJIE_SEO.title);
assert.equal(authorFallbackMeta.description, TONY_ODIJIE_SEO.description);
assert.equal(authorFallbackMeta.ogType, 'profile');
assert.equal(authorFallbackMeta.ogImage, DEFAULT_AUTHOR_OG_IMAGE);
assert.equal(authorFallbackMeta.canonicalUrl, `${CANONICAL_ORIGIN}/author/tony-odijie`);

// 6. Author profile: /author/tony-odijie (with live DB uploaded photo)
const uploadedPhoto = 'https://www.tonygists.name.ng/uploads/tony-portrait.jpg';
const authorDbMeta = resolvePageSeoMetadata({
  pathname: '/author/tony-odijie',
  members: [{ name: 'Tony Odijie', imageUrl: uploadedPhoto }],
});
assert.equal(authorDbMeta.ogImage, uploadedPhoto);

// 7. Dynamic author profile
const dynAuthorMeta = resolvePageSeoMetadata({
  pathname: '/author/ada-lovelace',
  members: [{ name: 'Ada Lovelace', role: 'Lead AI Editor', bio: 'Writes practical software and AI guides.' }],
});
const dynAuthorHtml = injectSeoMetadataIntoHtml(indexHtml, dynAuthorMeta);
assertSingleCleanHead('/author/ada-lovelace', dynAuthorHtml);
assert.equal(dynAuthorMeta.title, 'Ada Lovelace | TonyGists Media & Tech Hub');
assert.equal(dynAuthorMeta.ogType, 'profile');

// 8. Individual article from EXPANDED_BLOG_POSTS
const samplePost = EXPANDED_BLOG_POSTS[0];
assert.ok(samplePost && samplePost.slug, 'Expected at least one flagship article in EXPANDED_BLOG_POSTS');
const postMeta = resolvePageSeoMetadata({
  pathname: `/blog/${samplePost.slug}`,
  posts: EXPANDED_BLOG_POSTS,
});
const postHtml = injectSeoMetadataIntoHtml(indexHtml, postMeta);
assertSingleCleanHead(`/blog/${samplePost.slug}`, postHtml);
assert.equal(postMeta.ogType, 'article');
assert.equal(postMeta.ogTitle, samplePost.seoTitle || `${samplePost.title} | TonyGists`);
assert.equal(postMeta.canonicalUrl, `${CANONICAL_ORIGIN}/blog/${samplePost.slug}`);
assert.ok(postHtml.includes('article:published_time'), 'Article HTML must include article:published_time');

// 9. Category, Tag, Search, Static Pages, Admin
const catMeta = resolvePageSeoMetadata({ pathname: '/blog/category/artificial-intelligence' });
assertSingleCleanHead('category', injectSeoMetadataIntoHtml(indexHtml, catMeta));
assert.equal(catMeta.canonicalUrl, `${CANONICAL_ORIGIN}/blog/category/artificial-intelligence`);

const tagMeta = resolvePageSeoMetadata({ pathname: '/blog/tag/ai-tools' });
assertSingleCleanHead('tag', injectSeoMetadataIntoHtml(indexHtml, tagMeta));
assert.equal(tagMeta.canonicalUrl, `${CANONICAL_ORIGIN}/blog/tag/ai-tools`);

const searchMeta = resolvePageSeoMetadata({ pathname: '/blog', search: '?search=cbt' });
assertSingleCleanHead('search', injectSeoMetadataIntoHtml(indexHtml, searchMeta));
assert.ok(searchMeta.robots.includes('noindex'), 'Search pages must be noindex');

for (const staticPath of ['/about', '/contact', '/smart-test-hub', '/privacy', '/gallery-pictures', '/downloads']) {
  const m = resolvePageSeoMetadata({ pathname: staticPath });
  assertSingleCleanHead(staticPath, injectSeoMetadataIntoHtml(indexHtml, m));
  assert.notEqual(m.title, HOMEPAGE_SEO.title, `${staticPath} must not leak homepage title`);
}

const adminMeta = resolvePageSeoMetadata({ pathname: '/admin' });
assertSingleCleanHead('/admin', injectSeoMetadataIntoHtml(indexHtml, adminMeta));
assert.equal(adminMeta.robots, 'noindex, nofollow');

console.log('ALL SEO & OPEN GRAPH TESTS PASSED ✅');
