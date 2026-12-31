import assert from 'node:assert/strict';
import {
  findPostByExactSlugOrId,
  ensureUniqueWorkerSlug,
  isPubliclyPublishedPost,
  handleWorkerBlogAutomationRoutes,
} from '../src/lib/workerBlogAutomation';
import { deduplicateBlogPosts } from '../src/lib/blogDeduplication';
import { getNormalizedSlugKey } from '../src/lib/blogDeduplicationCore';
import { resolvePageSeoMetadata } from '../src/lib/seoMetadata';

// Minimal in-memory D1 mock to verify full save -> publish -> GET -> 404 lifecycle
function createMockD1() {
  const docs = new Map<string, string>();
  return {
    prepare(sql: string) {
      let bindings: any[] = [];
      return {
        bind(...args: any[]) {
          bindings = args;
          return this;
        },
        async all() {
          if (sql.includes('SELECT id, data FROM documents WHERE collection = ?')) {
            const col = bindings[0];
            const results: any[] = [];
            for (const [k, v] of docs.entries()) {
              if (k.startsWith(`${col}::`)) {
                results.push({ id: k.slice(col.length + 2), data: v });
              }
            }
            return { results };
          }
          return { results: [] };
        },
        async first() {
          if (sql.includes('SELECT data FROM documents WHERE collection = ? AND id = ?')) {
            const [col, id] = bindings;
            const data = docs.get(`${col}::${id}`);
            return data ? { data } : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO documents')) {
            const [col, id, data] = bindings;
            docs.set(`${col}::${id}`, data);
          } else if (sql.includes('DELETE FROM documents')) {
            const [col, id] = bindings;
            docs.delete(`${col}::${id}`);
          }
          return { success: true };
        },
      };
    },
  };
}

async function runTests() {
  const postChristmas = {
    id: 'post_xmas_2026',
    slug: 'merry-christmas-2026',
    title: 'Merry Christmas 2026: Warm Wishes, Reflections, and Meaningful Ways to Celebrate',
    category: 'Lifestyle & Celebrations',
    summary: 'Warm reflections and heartfelt wishes for Christmas 2026.',
    content: '<p>Warm Christmas 2026 reflections celebrating peace, gratitude, family, kindness, and meaningful holiday traditions together.</p>',
    publishedAt: '2026-12-31T10:00:00.000Z',
    status: 'published',
    published: true,
    imageUrl: '/images/editorial/nigerian-business.jpg',
  };

  const postTech = {
    id: 'post_tech_2026',
    slug: 'comprehensive-guide-to-modern-technology-and-innovation-practices-and-emerging',
    title: 'Comprehensive Guide to Modern Technology and Innovation Practices and Emerging Perspectives',
    category: 'Technology and Innovation',
    summary: 'How forward-thinking teams adopt modern technology.',
    content: '<p>An in-depth engineering overview examining modern cloud architectures, automation pipelines, and digital transformation strategies for growing organizations.</p>',
    publishedAt: '2026-11-23T10:00:00.000Z',
    status: 'published',
    published: true,
    imageUrl: '/images/editorial/cloud-infra.jpg',
  };

  const postNewYear = {
    id: 'post_ny_2027',
    slug: 'happy-new-year-2027',
    title: 'Happy New Year 2027: Fresh Beginnings, Goals, and Encouragement',
    category: 'Lifestyle & Celebrations',
    summary: 'Welcoming 2027 with hope, clarity, and gratitude.',
    content: '<p>Stepping into 2027 invites renewed clarity, practical goal-setting, appreciation for loved ones, and steady courage for the months ahead.</p>',
    publishedAt: '2027-01-01T00:00:00.000Z',
    status: 'published',
    published: true,
    imageUrl: '/images/editorial/digital-skills.jpg',
  };

  const postChristmas2027 = {
    id: 'post_xmas_2027',
    slug: 'merry-christmas-2027',
    title: 'Merry Christmas 2027: Joy, Peace, and Community Traditions',
    category: 'Lifestyle & Celebrations',
    summary: 'Celebrating Christmas 2027 with joy and unity.',
    content: '<p>As Christmas 2027 arrives, communities gather to share festive meals, reconnect across generations, and reflect on resilience and generosity.</p>',
    publishedAt: '2027-12-25T10:00:00.000Z',
    status: 'published',
    published: true,
    imageUrl: '/images/editorial/nigerian-business.jpg',
  };

  // 1. Numeric suffixes (-2026, -2027, -2) must NOT collapse in normalized slug keys
  assert.notEqual(
    getNormalizedSlugKey('merry-christmas-2026'),
    getNormalizedSlugKey('merry-christmas-2027'),
    'Different years must remain distinct slug keys'
  );
  assert.notEqual(
    getNormalizedSlugKey('my-article'),
    getNormalizedSlugKey('my-article-2'),
    'Disambiguated -2 slug must remain distinct'
  );

  // 2. deduplicateBlogPosts must preserve all 4 distinct articles
  const deduped = deduplicateBlogPosts([postChristmas, postTech, postNewYear, postChristmas2027] as any[]);
  assert.equal(deduped.length, 4, 'All 4 distinct articles must survive deduplication');

  // 3. Exact slug/ID resolution never cross-contaminates
  const mockDb = createMockD1();
  const env = { DB: mockDb } as any;
  const adminAuth = { isAdmin: true, uid: 'admin', email: 'admin@test.local', code: 'OK', reason: 'test' } as any;

  for (const post of [postChristmas, postTech, postNewYear]) {
    const saveRes = await handleWorkerBlogAutomationRoutes(
      new Request('https://www.tonygists.name.ng/api/blog/save-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(post),
      }),
      env,
      {},
      undefined,
      adminAuth
    );
    assert.ok(saveRes && saveRes.ok, `Saving ${post.slug} must succeed`);
  }

  // Save a duplicate-slug article with a NEW id -> must disambiguate slug to -2, NEVER overwrite postChristmas
  const dupRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/save-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...postChristmas,
        id: 'post_xmas_2026_second',
        title: 'Merry Christmas 2026 Evening Edition',
        content: '<p>A completely separate evening edition for Christmas 2026 highlighting music, carols, and warm hospitality across neighborhoods.</p>',
      }),
    }),
    env,
    {},
    undefined,
    adminAuth
  );
  const dupData: any = await dupRes!.json();
  assert.equal(dupData.slug, 'merry-christmas-2026-2', 'Colliding slug on a new post must disambiguate to -2');

  // Fetch each of the 3 + disambiguated article individually
  const getXmas = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/merry-christmas-2026'),
    env,
    {}
  );
  const xmasJson: any = await getXmas!.json();
  assert.equal(getXmas!.status, 200);
  assert.equal(xmasJson.post.id, 'post_xmas_2026');
  assert.equal(xmasJson.post.title, postChristmas.title);

  const getTech = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/comprehensive-guide-to-modern-technology-and-innovation-practices-and-emerging'),
    env,
    {}
  );
  const techJson: any = await getTech!.json();
  assert.equal(getTech!.status, 200);
  assert.equal(techJson.post.id, 'post_tech_2026');
  assert.equal(techJson.post.title, postTech.title);

  const getNY = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/happy-new-year-2027'),
    env,
    {}
  );
  const nyJson: any = await getNY!.json();
  assert.equal(getNY!.status, 200);
  assert.equal(nyJson.post.id, 'post_ny_2027');

  const getDup = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/merry-christmas-2026-2'),
    env,
    {}
  );
  const dupJson: any = await getDup!.json();
  assert.equal(getDup!.status, 200);
  assert.equal(dupJson.post.id, 'post_xmas_2026_second');

  // 4. Non-existent slug must strictly return 404 (never another article)
  const getMissing = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/does-not-exist-anywhere'),
    env,
    {}
  );
  assert.equal(getMissing!.status, 404, 'Unknown slug must return HTTP 404');

  // 5. Draft post must NOT be publicly returned
  await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/save-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'post_secret_draft',
        slug: 'secret-draft-article',
        title: 'Secret Draft',
        content: '<p>Internal unpublished editorial draft not ready for public display yet.</p>',
        status: 'draft',
        published: false,
      }),
    }),
    env,
    {},
    undefined,
    adminAuth
  );
  const getDraftPublic = await handleWorkerBlogAutomationRoutes(
    new Request('https://www.tonygists.name.ng/api/blog/posts/secret-draft-article'),
    env,
    {}
  );
  assert.equal(getDraftPublic!.status, 404, 'Unpublished draft must return 404 on public endpoint');

  // 6. SEO metadata returns exact post meta AND proper Article Not Found meta on missing slug
  const xmasMeta = resolvePageSeoMetadata({
    pathname: '/blog/merry-christmas-2026',
    posts: [postTech, postChristmas, postNewYear],
  });
  assert.ok(xmasMeta.title.includes('Merry Christmas 2026'), `Expected Christmas meta, got: ${xmasMeta.title}`);

  const missingMeta = resolvePageSeoMetadata({
    pathname: '/blog/does-not-exist-anywhere',
    posts: [postTech, postChristmas, postNewYear],
  });
  assert.ok(missingMeta.title.includes('Article Not Found'), `Expected 404 meta, got: ${missingMeta.title}`);
  assert.equal(missingMeta.robots, 'noindex, nofollow');

  // 7. Helper checks
  assert.equal(isPubliclyPublishedPost({ status: 'draft', published: false }), false);
  assert.equal(isPubliclyPublishedPost({ status: 'deleted', published: true }), false);
  assert.equal(isPubliclyPublishedPost({ status: 'published', published: true }), true);
  assert.equal(
    ensureUniqueWorkerSlug('merry-christmas-2026', 'Merry Christmas 2026', [postChristmas], 'post_xmas_2026'),
    'merry-christmas-2026',
    'Editing the same post ID must keep its own slug'
  );
  assert.equal(
    findPostByExactSlugOrId([postTech, postChristmas], 'merry-christmas-2026')?.id,
    'post_xmas_2026'
  );
  assert.equal(findPostByExactSlugOrId([postTech, postChristmas], 'non-existent'), null);

  console.log('ALL BLOG ROUTING & SLUG INTEGRITY TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
