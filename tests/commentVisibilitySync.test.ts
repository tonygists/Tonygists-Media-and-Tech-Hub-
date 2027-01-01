import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  commentBelongsToPost,
  generateEditorialDiscussionStarters,
  isCommentPublished,
  isCommentPendingModeration,
  isEditorialComment,
  isRealVisitorComment,
  mergeCommentReplies,
} from '../src/lib/editorialDiscussions';
import {
  getPostCommentCount,
  getPostDiscussionBreakdown,
  filterPostApprovedComments,
} from '../src/lib/commentCount';
import { handleWorkerBlogAutomationRoutes } from '../src/lib/workerBlogAutomation';
import type { BlogPost, Comment } from '../src/types';

console.log('Running End-to-End Comment Visibility, Public API & Sync Tests...');

// Minimal in-memory Cloudflare D1 mock matching prepared statements used by workerBlogAutomation.ts
function createMockD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const replies = new Map<string, any>();
  const rules = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    _docs: docs,
    _replies: replies,
    prepare(sql: string) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      let bound: any[] = [];
      const stmt = {
        bind(...args: any[]) {
          bound = args;
          return stmt;
        },
        async run() {
          if (normalized.startsWith('INSERT INTO documents')) {
            if (normalized.includes("VALUES ('comments'")) {
              const [id, data, updatedAt] = bound;
              const k = docKey('comments', String(id));
              if (normalized.includes('DO NOTHING') && docs.has(k)) return { success: true };
              docs.set(k, { collection: 'comments', id: String(id), data: String(data), updated_at: String(updatedAt) });
            } else if (normalized.includes("VALUES ('editorial_personas'")) {
              const [data, updatedAt] = bound;
              docs.set(docKey('editorial_personas', 'pool'), { collection: 'editorial_personas', id: 'pool', data: String(data), updated_at: String(updatedAt) });
            } else {
              const [collection, id, data, updatedAt] = bound;
              const k = docKey(String(collection), String(id));
              if (normalized.includes('DO NOTHING') && docs.has(k)) return { success: true };
              docs.set(k, { collection: String(collection), id: String(id), data: String(data), updated_at: String(updatedAt) });
            }
            return { success: true };
          }
          if (normalized.startsWith('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')) {
            const [data, updatedAt, collection, id] = bound;
            const k = docKey(String(collection), String(id));
            if (docs.has(k)) {
              docs.set(k, { collection: String(collection), id: String(id), data: String(data), updated_at: String(updatedAt) });
            }
            return { success: true };
          }
          if (normalized.startsWith('DELETE FROM documents WHERE collection = ? AND id = ?')) {
            const [collection, id] = bound;
            docs.delete(docKey(String(collection), String(id)));
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO comment_replies')) {
            const [id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at] = bound;
            replies.set(String(id), { id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at });
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO comment_moderation_rules')) {
            rules.set('default', {
              id: 'default',
              auto_approve_clean: bound[0],
              auto_hide_spam: bound[1],
              spam_score_threshold: bound[2],
              block_links_threshold: bound[3],
              blocked_keywords: bound[4],
              require_auth: bound[5],
              auto_generate_starters: bound[6],
              starters_per_post: bound[7],
              updated_at: bound[8],
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          if (normalized.includes('FROM documents WHERE collection = ? AND id = ?')) {
            const [collection, id] = bound;
            return docs.get(docKey(String(collection), String(id))) || null;
          }
          if (normalized.includes('FROM comment_moderation_rules WHERE id = ?')) {
            return rules.get(String(bound[0])) || null;
          }
          return null;
        },
        async all() {
          if (normalized.includes('FROM documents WHERE collection = ?')) {
            const collection = String(bound[0]);
            const results = Array.from(docs.values()).filter(d => d.collection === collection);
            return { results };
          }
          if (normalized.includes('FROM comment_replies')) {
            return { results: Array.from(replies.values()) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

async function run() {
  const newYearPost: BlogPost = {
    id: 'post_1798678286538',
    slug: 'happy-new-year-2027-welcoming-a-year-of-hope-gratitude-and-fresh-beginnings',
    title: 'Happy new year 2027: Welcoming a Year of Hope, Gratitude, and Fresh Beginnings',
    category: 'Lifestyle & Celebrations',
    summary: 'Welcoming 2027 with hope, gratitude, and fresh beginnings across tech and community.',
    content: '<p>Happy New Year 2027 to all TonyGists readers! Let us celebrate gratitude, learning, and growth.</p>',
    authorName: 'Tony Odijie',
    authorEmail: 'tonygists@gmail.com',
    publishedAt: '2027-01-01T08:00:00.000Z',
    updatedAt: '2027-01-01T08:00:00.000Z',
    status: 'published',
    published: true,
    tags: ['new-year-2027', 'celebrations'],
    imageUrl: 'https://example.com/ny2027.jpg',
  };

  const otherPost: BlogPost = {
    id: 'post_999999999',
    slug: 'unrelated-security-guide',
    title: 'Unrelated Cybersecurity Checklist',
    category: 'Cybersecurity',
    summary: 'Security best practices.',
    content: '<p>Protect your accounts with MFA.</p>',
    authorName: 'Tony Odijie',
    authorEmail: 'tonygists@gmail.com',
    publishedAt: '2027-01-01T09:00:00.000Z',
    updatedAt: '2027-01-01T09:00:00.000Z',
    status: 'published',
    published: true,
    tags: ['security'],
    imageUrl: 'https://example.com/sec.jpg',
  };

  const db = createMockD1();
  const TEST_API_KEY = 'test-admin-key-comments-sync';
  const env = { DB: db, ADMIN_EMAIL: 'tonygists@gmail.com', APPSTORE_SYNC_API_KEY: TEST_API_KEY };
  const adminHeaders = { 'Content-Type': 'application/json', 'x-api-key': TEST_API_KEY };
  const cors = { 'Access-Control-Allow-Origin': '*' };

  // Seed both posts into D1
  await db.prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
    .bind('posts', newYearPost.id, JSON.stringify(newYearPost), newYearPost.publishedAt).run();
  await db.prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
    .bind('posts', otherPost.id, JSON.stringify(otherPost), otherPost.publishedAt).run();

  // Seed one real visitor comment on New Year 2027 + one pending visitor comment + one spam comment + one legacy row missing JSON id
  const realVisitor: Comment = {
    id: 'visitor_ny_1',
    postId: newYearPost.id,
    postSlug: newYearPost.slug,
    authorName: 'Adaeze Okonkwo',
    authorEmail: 'adaeze@private.test',
    authorType: 'visitor',
    entryType: 'visitor_comment',
    isEditorialStarter: false,
    isVerifiedUser: true,
    content: 'Happy New Year 2027 TonyGists! Wishing everyone growth and peace.',
    publishedAt: '2027-01-01T08:30:00.000Z',
    isApproved: true,
    status: 'published',
    isSample: false,
    isDemo: false,
    isSpam: false,
    replies: [],
  };
  const pendingVisitor: Comment = {
    id: 'visitor_ny_pending',
    postId: newYearPost.id,
    postSlug: newYearPost.slug,
    authorName: 'Pending Reader',
    authorEmail: 'pending@private.test',
    content: 'Waiting for admin approval.',
    publishedAt: '2027-01-01T08:35:00.000Z',
    isApproved: false,
    status: 'pending',
    isSample: false,
  };
  const spamComment: Comment = {
    id: 'spam_ny_1',
    postId: newYearPost.id,
    postSlug: newYearPost.slug,
    authorName: 'Spam Bot',
    authorEmail: 'bot@spam.test',
    content: 'FREE CRYPTO NOW',
    publishedAt: '2027-01-01T08:40:00.000Z',
    isApproved: false,
    status: 'spam',
    isSpam: true,
  };

  for (const c of [realVisitor, pendingVisitor, spamComment]) {
    await db.prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)')
      .bind('comments', c.id, JSON.stringify(c), c.publishedAt).run();
  }

  // Test 0: Unauthenticated admin regenerate MUST remain protected (401)
  const unauthRegenRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://tonygists.name.ng/api/admin/comments/editorial-starters/regenerate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post: newYearPost, count: 3 }),
    }),
    env,
    cors
  );
  assert.ok(unauthRegenRes);
  assert.equal(unauthRegenRes.status, 401, 'Admin regenerate route must remain protected');

  // Test 1: Authorized admin regenerates 3 editorial starters for New Year 2027
  const regenReq = new Request('https://tonygists.name.ng/api/admin/comments/editorial-starters/regenerate', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ post: newYearPost, count: 3 }),
  });
  const regenRes = await handleWorkerBlogAutomationRoutes(regenReq, env, cors);
  assert.ok(regenRes, 'Regenerate route must return a response');
  assert.equal(regenRes.status, 200);
  const regenJson: any = await regenRes.json();
  assert.equal(regenJson.success, true);
  assert.equal(regenJson.verified, true, 'Server must confirm starter persistence in D1');
  assert.equal(regenJson.created, 3);
  assert.equal(regenJson.publishedCount, 3, 'All 3 regenerated starters must be published');
  assert.equal(regenJson.starters.length, 3);
  for (const s of regenJson.starters) {
    assert.equal(s.postId, newYearPost.id);
    assert.equal(s.postSlug, newYearPost.slug);
    assert.equal(s.status, 'published');
    assert.equal(s.isApproved, true);
    assert.equal(s.isEditorialStarter, true);
    assert.ok(s.personaId && s.authorName && s.content && s.publishedAt);
  }

  // Test 2: Real visitor comment MUST still exist and be untouched
  assert.ok(db._docs.has('comments::visitor_ny_1'), 'Real visitor comment must be preserved during starter regeneration');

  // Test 3: Add a reply into comment_replies table ONLY (not yet inside documents.data) and verify public API merges it
  await db.prepare('INSERT INTO comment_replies (id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('rep_sql_only_1', regenJson.starters[0].id, newYearPost.id, 'Tony Odijie (Admin)', 'tonygists@gmail.com', 1, 0, 'Thank you for starting this New Year 2027 discussion!', '2027-01-01T09:05:00.000Z', '2027-01-01T09:05:00.000Z').run();

  // Test 4: Unauthenticated public visitor fetches comments via GET /api/comments
  const pubReq = new Request(
    `https://tonygists.name.ng/api/comments?postId=${encodeURIComponent(newYearPost.id)}&postSlug=${encodeURIComponent(newYearPost.slug)}`,
    { method: 'GET' }
  );
  const pubRes = await handleWorkerBlogAutomationRoutes(pubReq, env, cors);
  assert.ok(pubRes, 'GET /api/comments must return a response');
  assert.equal(pubRes.status, 200);
  assert.match(pubRes.headers.get('Cache-Control') || '', /no-store/i, 'Public comment API must use no-store for instant consistency');
  const pubJson: any = await pubRes.json();
  assert.equal(pubJson.success, true);
  assert.equal(pubJson.totalCount, 4, 'Public API must return 3 starters + 1 real visitor comment (4 total), excluding pending & spam');
  assert.equal(pubJson.realVisitorCount, 1);
  assert.equal(pubJson.editorialStarterCount, 3);
  assert.equal(pubJson.repliesCount, 1, 'Reply stored in comment_replies table must be merged into public response');
  assert.ok(pubJson.comments.every((c: any) => !c.authorEmail), 'Private email addresses must be stripped from public API');

  // Test 5: Refresh / alias route GET /api/blog/posts/:slug/comments returns identical 4 records
  const aliasReq = new Request(
    `https://tonygists.name.ng/api/blog/posts/${encodeURIComponent(newYearPost.slug)}/comments`,
    { method: 'GET' }
  );
  const aliasRes = await handleWorkerBlogAutomationRoutes(aliasReq, env, cors);
  assert.ok(aliasRes);
  const aliasJson: any = await aliasRes.json();
  assert.equal(aliasJson.totalCount, 4);
  assert.deepEqual(
    aliasJson.comments.map((c: any) => c.id),
    pubJson.comments.map((c: any) => c.id),
    'Reloading via slug endpoint must return identical persisted comment IDs'
  );

  // Test 6: Different article MUST NOT receive New Year 2027 comments
  const otherReq = new Request(
    `https://tonygists.name.ng/api/comments?postId=${encodeURIComponent(otherPost.id)}&postSlug=${encodeURIComponent(otherPost.slug)}`,
    { method: 'GET' }
  );
  const otherRes = await handleWorkerBlogAutomationRoutes(otherReq, env, cors);
  assert.ok(otherRes);
  const otherJson: any = await otherRes.json();
  assert.equal(otherJson.totalCount, 0, 'New Year 2027 comments must never leak onto unrelated articles');
  assert.deepEqual(otherJson.comments, []);

  // Test 7: Regenerate again while preserving the reply attached to starter[0] (attach directly to doc first)
  const docKey = `comments::${regenJson.starters[0].id}`;
  const docRec = db._docs.get(docKey)!;
  const parsedDoc = JSON.parse(docRec.data);
  parsedDoc.replies = [{
    id: 'rep_keep_1',
    commentId: parsedDoc.id,
    postId: newYearPost.id,
    authorName: 'Chinedu',
    content: 'Great reflection for 2027!',
    createdAt: '2027-01-01T09:10:00.000Z',
  }];
  db._docs.set(docKey, { ...docRec, data: JSON.stringify(parsedDoc) });

  const regen2Res = await handleWorkerBlogAutomationRoutes(new Request('https://tonygists.name.ng/api/admin/comments/editorial-starters/regenerate', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ post: newYearPost, count: 3 }),
  }), env, cors);
  const regen2Json: any = await regen2Res!.json();
  assert.equal(regen2Json.publishedCount, 3);
  const hasPreservedReply = regen2Json.starters.some((s: any) =>
    Array.isArray(s.replies) && s.replies.some((r: any) => r.id === 'rep_keep_1')
  );
  assert.ok(hasPreservedReply, 'Existing replies on replaced editorial starters must be preserved');

  // Test 7b: Unauthenticated admin generate MUST remain protected (401)
  const unauthGenRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://tonygists.name.ng/api/admin/comments/editorial-starters/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post: newYearPost, count: 2, mode: 'append' }),
    }),
    env,
    cors
  );
  assert.ok(unauthGenRes);
  assert.equal(unauthGenRes.status, 401, 'Admin generate route must remain protected');

  // Test 7c: Authorized admin generates 2 NEW comments (append mode) with a focus topic
  const prevContents = new Set(regen2Json.starters.map((s: any) => s.content));
  const prevIds = new Set(regen2Json.starters.map((s: any) => s.id));
  const genRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://tonygists.name.ng/api/admin/comments/editorial-starters/generate', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        post: newYearPost,
        count: 2,
        mode: 'append',
        focusTopic: '2027 goals and gratitude',
      }),
    }),
    env,
    cors
  );
  assert.ok(genRes);
  assert.equal(genRes.status, 200);
  const genJson: any = await genRes.json();
  assert.equal(genJson.success, true);
  assert.equal(genJson.mode, 'append');
  assert.equal(genJson.verified, true);
  assert.equal(genJson.generated, 2);
  assert.equal(genJson.publishedCount, 2);
  assert.equal(genJson.totalPublicCount, 6, 'Appending 2 new comments to 1 real + 3 existing starters must total 6 live comments');
  for (const s of genJson.starters) {
    assert.ok(!prevIds.has(s.id), 'Appended comments must use unique IDs and not overwrite existing starters');
    assert.ok(!prevContents.has(s.content), 'Appended comments must not duplicate existing starter copy');
    assert.equal(isCommentPublished(s), true);
  }
  assert.ok(
    genJson.starters.some((s: any) => String(s.content || '').toLowerCase().includes('2027 goals and gratitude')),
    'Optional focusTopic should guide newly generated comments'
  );

  // Verify unauthenticated public GET /api/comments immediately reflects all 6 published comments
  const pubAfterGenRes = await handleWorkerBlogAutomationRoutes(
    new Request(`https://tonygists.name.ng/api/comments?postId=${encodeURIComponent(newYearPost.id)}&postSlug=${encodeURIComponent(newYearPost.slug)}`, { method: 'GET' }),
    env,
    cors
  );
  assert.ok(pubAfterGenRes);
  const pubAfterGenJson: any = await pubAfterGenRes.json();
  assert.equal(pubAfterGenJson.totalCount, 6, 'Public API must immediately return all 6 live comments after Generate New');
  assert.equal(pubAfterGenJson.realVisitorCount, 1, 'Real visitor comment must remain preserved');
  assert.equal(pubAfterGenJson.editorialStarterCount, 5, 'Should contain 3 original + 2 newly appended persona comments');
  assert.ok(pubAfterGenJson.comments.every((c: any) => !c.authorEmail), 'Emails must remain stripped from public API');

  // Test 7d: Dedicated admin GET /api/admin/comments MUST require auth (401) and return ALL comments including newly generated, pending, and spam
  const unauthAdminCommentsRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://tonygists.name.ng/api/admin/comments', { method: 'GET' }),
    env,
    cors
  );
  assert.ok(unauthAdminCommentsRes);
  assert.equal(unauthAdminCommentsRes.status, 401, 'Admin comments list route must remain protected');

  const adminCommentsRes = await handleWorkerBlogAutomationRoutes(
    new Request('https://tonygists.name.ng/api/admin/comments', { method: 'GET', headers: adminHeaders }),
    env,
    cors
  );
  assert.ok(adminCommentsRes);
  assert.equal(adminCommentsRes.status, 200);
  assert.match(adminCommentsRes.headers.get('Cache-Control') || '', /no-store/i);
  const adminCommentsJson: any = await adminCommentsRes.json();
  assert.equal(adminCommentsJson.success, true);
  assert.equal(adminCommentsJson.total, 8, 'Admin list must return all 8 comments: 1 real + 3 original starters + 2 generated + 1 pending + 1 spam');
  for (const s of genJson.starters) {
    assert.ok(adminCommentsJson.comments.some((c: any) => c.id === s.id), 'Newly generated comment must appear in GET /api/admin/comments');
  }

  // Test 8: Shared helper parity checks (status rules & exact admin vs public count)
  const allRows: Comment[] = Array.from(db._docs.values())
    .filter(d => d.collection === 'comments')
    .map(d => JSON.parse(d.data));
  const published = filterPostApprovedComments(newYearPost, allRows);
  assert.equal(published.length, 6);
  assert.equal(getPostCommentCount(newYearPost, allRows), 6);
  const breakdown = getPostDiscussionBreakdown(newYearPost, allRows);
  assert.equal(breakdown.totalPublished, 6);
  assert.equal(breakdown.realVisitorCount, 1);
  assert.equal(breakdown.editorialStarterCount, 5);
  assert.equal(isCommentPublished(pendingVisitor), false);
  assert.equal(isCommentPendingModeration(pendingVisitor), true);
  assert.equal(isCommentPublished(spamComment), false);
  assert.equal(isCommentPendingModeration(spamComment), false);
  assert.equal(commentBelongsToPost(otherPost, realVisitor), false);
  assert.equal(isEditorialComment(regen2Json.starters[0]), true);
  assert.equal(isRealVisitorComment(realVisitor), true);
  assert.equal(
    mergeCommentReplies([{ id: 'r1', content: 'a', createdAt: '2027-01-01T00:00:00Z' }], [{ id: 'r1', content: 'a', createdAt: '2027-01-01T00:00:00Z' }, { id: 'r2', content: 'b', createdAt: '2027-01-01T00:01:00Z' }]).length,
    2
  );

  // Test 9: Static wiring assertions for PersonaAvatar, BlogView, DashboardView
  const blogViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/BlogView.tsx'), 'utf-8');
  const dashboardSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/DashboardView.tsx'), 'utf-8');
  const avatarSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/common/PersonaAvatar.tsx'), 'utf-8');
  assert.ok(blogViewSrc.includes('fetchPostPublicComments'), 'BlogView must fetch active article comments via fetchPostPublicComments');
  assert.ok(blogViewSrc.includes('tonygists:comments-updated'), 'BlogView must refresh on tonygists:comments-updated');
  assert.ok(dashboardSrc.includes('fetchAdminComments()'), 'DashboardView must load comments via strict fetchAdminComments()');
  assert.ok(!dashboardSrc.includes('withGuard(fetchComments(undefined, false), [])'), 'DashboardView must not wipe comments to [] on timeout');
  assert.ok(dashboardSrc.includes('emitCommentsUpdated'), 'DashboardView must emit comments-updated after admin actions');
  assert.ok(dashboardSrc.includes('isCommentPublished(c)'), 'DashboardView must use shared isCommentPublished');
  assert.ok(dashboardSrc.includes('/api/admin/comments/editorial-starters/generate'), 'DashboardView must wire Generate New Comments endpoint');
  assert.ok(dashboardSrc.includes('Generate New'), 'DashboardView must expose Generate New button');
  assert.ok(dashboardSrc.includes('View Public'), 'DashboardView must link directly to public article discussion');
  assert.ok(avatarSrc.includes('useId()'), 'PersonaAvatar must generate unique gradient IDs via React useId()');

  console.log('ALL End-to-End Comment Visibility, Public API & Sync Tests PASSED!');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
