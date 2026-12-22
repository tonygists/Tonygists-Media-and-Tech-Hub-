import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import {
  EDITORIAL_AUTHOR_NAME,
  generateEditorialDiscussionStarters,
  isEditorialComment,
  isRealVisitorComment,
} from '../src/lib/editorialDiscussions';
import {
  filterPostApprovedComments,
  filterPostEditorialStarters,
  filterPostRealVisitorComments,
  formatExactCommentCount,
  generateInitialPostComments,
  getPostCommentCount,
  getPostDiscussionBreakdown,
} from '../src/lib/commentCount';
import type { BlogPost, Comment } from '../src/types';

console.log('Running Blog Discussion, Count Sync & Editorial Starter Tests...');

const awardPost = EXPANDED_BLOG_POSTS.find((p) =>
  p.slug.includes('leader-of-the-year')
) as BlogPost;
assert.ok(awardPost, 'Leader of the Year award post must exist');

// 1. Never fabricate fake initial counts like 420
assert.equal(generateInitialPostComments(awardPost.id, awardPost.title, awardPost.category), 0);
assert.equal(getPostCommentCount(awardPost, []), 0, 'Empty database list must return exact 0, never 420');

// 2. Exact synchronization across 420, 520, and 1,000 published records
const makeComments = (count: number, postId: string): Comment[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `c_${idx + 1}`,
    postId,
    postSlug: awardPost.slug,
    authorName: idx % 10 === 0 ? EDITORIAL_AUTHOR_NAME : `Reader ${idx + 1}`,
    authorEmail: idx % 10 === 0 ? 'editorial@tonygists.name.ng' : `reader${idx + 1}@example.com`,
    authorType: idx % 10 === 0 ? 'editorial' : 'visitor',
    isEditorialStarter: idx % 10 === 0,
    isVerifiedUser: idx % 3 === 0 && idx % 10 !== 0,
    content: `Verified discussion entry #${idx + 1}`,
    publishedAt: new Date(Date.now() - idx * 60000).toISOString(),
    isApproved: true,
    status: 'published',
    isSample: false,
    isSpam: false,
  }));

for (const expected of [420, 520, 1000]) {
  const dbRows: Comment[] = [
    ...makeComments(expected, awardPost.id),
    // Noise records that must NEVER inflate public counts
    {
      id: 'noise_spam',
      postId: awardPost.id,
      postSlug: awardPost.slug,
      authorName: 'Spammer',
      authorEmail: 'spam@example.com',
      content: 'Buy crypto now',
      publishedAt: new Date().toISOString(),
      isApproved: false,
      status: 'spam',
      isSpam: true,
    },
    {
      id: 'noise_pending',
      postId: awardPost.id,
      postSlug: awardPost.slug,
      authorName: 'Pending Visitor',
      authorEmail: 'pending@example.com',
      content: 'Awaiting moderation',
      publishedAt: new Date().toISOString(),
      isApproved: false,
      status: 'pending',
    },
    {
      id: 'noise_sample',
      postId: awardPost.id,
      postSlug: awardPost.slug,
      authorName: '[Test Sample] Layout Check',
      authorEmail: 'sample@example.com',
      content: 'Sample only',
      publishedAt: new Date().toISOString(),
      isApproved: true,
      isSample: true,
    },
  ];

  assert.equal(
    getPostCommentCount(awardPost, dbRows),
    expected,
    `Public count must strictly match ${expected} published database entries`
  );
  assert.equal(
    filterPostApprovedComments(awardPost, dbRows).length,
    expected,
    `Visible comment list length must strictly equal ${expected}`
  );
}
assert.equal(formatExactCommentCount(1000), '1,000');

// 3. Content-aware editorial discussion starters with honest attribution
const starters = generateEditorialDiscussionStarters(awardPost, 3);
assert.equal(starters.length, 3, 'Should generate requested 3 editorial starters');
const uniqueBodies = new Set(starters.map((s) => s.content));
assert.equal(uniqueBodies.size, 3, 'Starters must not be repetitive');

for (const starter of starters) {
  assert.equal(starter.authorName, EDITORIAL_AUTHOR_NAME);
  assert.equal(starter.isEditorialStarter, true);
  assert.equal(starter.authorType, 'editorial');
  assert.equal(starter.isVerifiedUser, false, 'Editorial starters must NOT carry fake verified user badges');
  assert.equal(starter.authorPhotoUrl, '', 'Editorial starters must NOT fabricate fake visitor photos');
  assert.equal(starter.isSample, false);
  assert.equal(starter.isApproved, true);
  assert.equal(starter.status, 'published');
  assert.ok(isEditorialComment(starter));
  assert.ok(!isRealVisitorComment(starter));
  assert.ok(
    /(digital media|tech|nigeria|lagos|innovation|leader|platform|tonygists)/i.test(starter.content),
    `Starter content must reflect award article themes: ${starter.content}`
  );
}

// 4. Real visitor vs editorial breakdown + reply counting
const realVisitor: Comment = {
  id: 'visitor_1',
  postId: awardPost.id,
  postSlug: awardPost.slug,
  authorName: 'Chidi Nwosu',
  authorEmail: 'chidi@example.com',
  authorType: 'visitor',
  isEditorialStarter: false,
  isVerifiedUser: true,
  content: 'Well deserved recognition for years of technical work.',
  publishedAt: new Date().toISOString(),
  isApproved: true,
  status: 'published',
  replies: [
    {
      id: 'rep_1',
      commentId: 'visitor_1',
      postId: awardPost.id,
      authorName: 'Tony Odijie (Admin)',
      isAdminReply: true,
      content: 'Thank you for reading and supporting the platform.',
      createdAt: new Date().toISOString(),
    },
  ],
};

const combined = [realVisitor, ...starters];
assert.equal(filterPostRealVisitorComments(awardPost, combined).length, 1);
assert.equal(filterPostEditorialStarters(awardPost, combined).length, 3);
assert.equal(getPostCommentCount(awardPost, combined), 4);
const breakdown = getPostDiscussionBreakdown(awardPost, combined);
assert.deepEqual(breakdown, {
  totalPublished: 4,
  realVisitorCount: 1,
  editorialStarterCount: 3,
  repliesCount: 1,
});

// 5. Verify BlogView uses exact postComments.length cleanly for both header & bottom heading
const blogViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/BlogView.tsx'), 'utf-8');
assert.ok(
  blogViewSrc.includes("{formatExactCommentCount(postComments.length)} {postComments.length === 1 ? 'comment' : 'comments'}"),
  'BlogView header badge must display exact postComments.length'
);
assert.ok(
  blogViewSrc.includes("Discussion ({formatExactCommentCount(postComments.length)} {postComments.length === 1 ? 'Comment' : 'Comments'})"),
  'BlogView Discussion heading must display exact postComments.length'
);
assert.ok(
  !blogViewSrc.includes('Math.max(postComments.length, getPostCommentsCount'),
  'BlogView must not inflate header count above actual visible discussion entries'
);

console.log('All Blog Discussion, Count Sync & Editorial Starter checks passed!');
