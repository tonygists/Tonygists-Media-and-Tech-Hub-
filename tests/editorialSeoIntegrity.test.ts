import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import importedPostsRaw from '../src/data/importedPosts.json';
import { PRIORITY_EDITORIAL_CATEGORIES, getCategorySlug } from '../src/lib/blogAutomation';
import { isRestrictedTopic } from '../src/lib/blogDeduplication';
import { AD_SLOTS_FALLBACK, FALLBACK_HTML_SNIPPETS } from '../src/data/mockData';
import { DEFAULT_SITE_SETTINGS } from '../src/lib/db';

const importedPosts = importedPostsRaw as any[];

console.log('Running Editorial & Technical SEO Integrity Tests...');

// 1. Imported posts must be cleaned of restricted/stub/tabloid junk & isolate App Privacy Policies
assert.ok(importedPosts.length >= 30, 'importedPosts.json should retain cleaned posts and app compliance policies');
const nonComplianceImported = importedPosts.filter(
  (p) => !p.isComplianceDocument && p.category !== 'App Privacy Policies'
);
const complianceImported = importedPosts.filter(
  (p) => p.isComplianceDocument === true || p.category === 'App Privacy Policies'
);

assert.equal(
  nonComplianceImported.length,
  12,
  'importedPosts.json must hold the 12 rewritten unique editorial stories'
);
assert.ok(
  complianceImported.length >= 25,
  'App Privacy Policies must remain preserved under isComplianceDocument isolation'
);

for (const policyDoc of complianceImported) {
  assert.equal(
    policyDoc.isComplianceDocument,
    true,
    `Compliance policy "${policyDoc.slug}" must set isComplianceDocument: true`
  );
  assert.equal(
    policyDoc.category,
    'App Privacy Policies',
    `Compliance policy "${policyDoc.slug}" must belong to App Privacy Policies`
  );
}

for (const post of [...EXPANDED_BLOG_POSTS, ...nonComplianceImported]) {
  assert.ok(!isRestrictedTopic(post), `Restricted topic detected in "${post.title}"`);
  assert.ok(post.title && post.title.trim().length >= 15, `Headline too short: "${post.title}"`);
  assert.ok(!/^\d+$/.test(post.title.trim()), `Numeric ID title found: "${post.title}"`);
  assert.ok(!/\bpost-\d+\b/i.test(post.title), `Database ID marker in title: "${post.title}"`);
  assert.ok(post.slug && !post.slug.includes(' '), `Invalid slug: "${post.slug}"`);
  assert.ok(post.summary && post.summary.trim().length >= 60, `Thin summary on "${post.slug}"`);
  assert.ok(
    post.imageUrl && post.imageUrl.startsWith('/images/editorial/'),
    `Editorial article "${post.slug}" must use local /images/editorial/ image`
  );
  assert.ok(post.imageAlt && post.imageAlt.trim().length >= 10, `Missing imageAlt on "${post.slug}"`);
  assert.ok(!/unsplash\.com/i.test(post.content || ''), `Unsplash reference in body of "${post.slug}"`);
  assert.ok(!/400\+\s*word/i.test(post.content || ''), `Compliance boilerplate in "${post.slug}"`);
}

// 2. Every one of the 8 priority editorial categories must have >= 2 substantial articles
const allEditorial = [...EXPANDED_BLOG_POSTS, ...nonComplianceImported];
for (const cat of PRIORITY_EDITORIAL_CATEGORIES) {
  const count = allEditorial.filter((p) => p.category === cat).length;
  assert.ok(
    count >= 2,
    `Priority category "${cat}" has only ${count} articles (expected >= 2)`
  );
}

// 3. Pre-approval Ad & Tracker Cleanliness
assert.equal(DEFAULT_SITE_SETTINGS.adsEnabled, false, 'Pre-approval default adsEnabled must be false');
assert.ok(
  AD_SLOTS_FALLBACK.every((slot) => slot.isActive === false),
  'All pre-approval AD_SLOTS_FALLBACK entries must have isActive: false'
);
const snippetsJson = JSON.stringify(FALLBACK_HTML_SNIPPETS);
assert.ok(!/adsterra|highperformanceformat|supercounters|http:\/\//i.test(snippetsJson), 'No third-party ad/http snippets in fallback snippets');

// 4. Static XML Sitemap & Robots.txt checks
const sitemapPath = path.join(process.cwd(), 'public', 'sitemap.xml');
const robotsPath = path.join(process.cwd(), 'public', 'robots.txt');
assert.ok(fs.existsSync(sitemapPath), 'public/sitemap.xml must exist');
assert.ok(fs.existsSync(robotsPath), 'public/robots.txt must exist');

const sitemapXml = fs.readFileSync(sitemapPath, 'utf-8');
assert.ok(sitemapXml.includes('https://www.tonygists.name.ng/'), 'Sitemap must use canonical https://www.tonygists.name.ng/');
assert.ok(!sitemapXml.includes('https://tonygists.name.ng/'), 'Sitemap must not include non-www URLs');
assert.ok(!sitemapXml.includes('privacy-policy-for-'), 'Sitemap must exclude App Privacy Policy compliance docs');
for (const cat of PRIORITY_EDITORIAL_CATEGORIES) {
  assert.ok(
    sitemapXml.includes(`https://www.tonygists.name.ng/blog/category/${getCategorySlug(cat)}`),
    `Sitemap missing priority category hub: ${cat}`
  );
}
for (const trustSlug of ['about', 'contact', 'privacy', 'terms', 'editorial-policy', 'disclaimer', 'copyright-policy', 'corrections', 'author/tony-odijie']) {
  assert.ok(
    sitemapXml.includes(`https://www.tonygists.name.ng/${trustSlug}`),
    `Sitemap missing trust page: /${trustSlug}`
  );
}

const robotsTxt = fs.readFileSync(robotsPath, 'utf-8');
assert.ok(robotsTxt.includes('Disallow: /admin'), 'robots.txt must disallow /admin');
assert.ok(robotsTxt.includes('Disallow: /api/'), 'robots.txt must disallow /api/');
assert.ok(
  robotsTxt.includes('Sitemap: https://www.tonygists.name.ng/sitemap.xml'),
  'robots.txt must reference canonical sitemap'
);

// 5. Image asset existence check on disk
const editorialImagesDir = path.join(process.cwd(), 'public', 'images', 'editorial');
for (const post of allEditorial) {
  const filename = post.imageUrl.replace('/images/editorial/', '');
  assert.ok(
    fs.existsSync(path.join(editorialImagesDir, filename)),
    `Missing image asset on disk: ${post.imageUrl}`
  );
}

console.log(`All editorial, category, ad-gating, and SEO integrity checks passed (${allEditorial.length} editorial articles, ${complianceImported.length} compliance policies).`);
