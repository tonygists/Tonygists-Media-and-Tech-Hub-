import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import {
  generateEditorialDiscussionStarters,
  isEditorialComment,
  isLegacyEditorialStarter,
  isRealVisitorComment,
  selectPersonasForPost,
} from '../src/lib/editorialDiscussions';
import {
  AVATAR_DESIGN_VARIANTS,
  AVATAR_COLOR_PALETTES,
  DEFAULT_EDITORIAL_PERSONAS,
  buildPersonaAvatarRef,
  parsePersonaAvatarRef,
  resolvePersonaForComment,
} from '../src/lib/editorialPersonas';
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

console.log('Running Blog Discussion, Count Sync & Diverse Persona Starter Tests...');

const awardPost = EXPANDED_BLOG_POSTS.find((p) =>
  p.slug.includes('leader-of-the-year')
) as BlogPost;
assert.ok(awardPost, 'Leader of the Year award post must exist');
const secondPost = EXPANDED_BLOG_POSTS.find((p) => p.id !== awardPost.id && !p.isComplianceDocument) as BlogPost;
assert.ok(secondPost, 'Second editorial post must exist');

// 1. Never fabricate fake initial counts like 420
assert.equal(generateInitialPostComments(awardPost.id, awardPost.title, awardPost.category), 0);
assert.equal(getPostCommentCount(awardPost, []), 0, 'Empty database list must return exact 0, never 420');

// 2. Exact synchronization across 420, 520, and 1,000 published records
const makeComments = (count: number, postId: string): Comment[] =>
  Array.from({ length: count }, (_, idx) => {
    const persona = DEFAULT_EDITORIAL_PERSONAS[idx % DEFAULT_EDITORIAL_PERSONAS.length];
    const isStarter = idx % 10 === 0;
    return {
      id: `c_${idx + 1}`,
      postId,
      postSlug: awardPost.slug,
      authorName: isStarter ? persona.displayName : `Reader ${idx + 1}`,
      authorEmail: isStarter ? '' : `reader${idx + 1}@example.com`,
      authorType: isStarter ? 'editorial' : 'visitor',
      entryType: isStarter ? 'editorial_discussion_starter' : 'visitor_comment',
      personaId: isStarter ? persona.id : undefined,
      avatarRef: isStarter ? buildPersonaAvatarRef(persona) : undefined,
      isEditorialStarter: isStarter,
      isVerifiedUser: idx % 3 === 0 && !isStarter,
      content: `Verified discussion entry #${idx + 1}`,
      publishedAt: new Date(Date.now() - idx * 60000).toISOString(),
      isApproved: true,
      status: 'published',
      isSample: false,
      isSpam: false,
    };
  });

for (const expected of [420, 520, 1000]) {
  const dbRows: Comment[] = [
    ...makeComments(expected, awardPost.id),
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

// 3. Validate diverse fictional personas & unique SVG avatars
assert.ok(DEFAULT_EDITORIAL_PERSONAS.length >= 15, 'At least 15 named fictional personas must exist');
assert.ok(AVATAR_DESIGN_VARIANTS.length >= 6, 'At least 6 distinct SVG avatar designs must exist');
assert.ok(AVATAR_COLOR_PALETTES.length >= 15, 'At least 15 color palettes must exist');

const personaIds = new Set(DEFAULT_EDITORIAL_PERSONAS.map((p) => p.id));
const personaNames = new Set(DEFAULT_EDITORIAL_PERSONAS.map((p) => p.displayName));
assert.equal(personaIds.size, DEFAULT_EDITORIAL_PERSONAS.length, 'Every persona must have a unique ID');
assert.equal(personaNames.size, DEFAULT_EDITORIAL_PERSONAS.length, 'Every persona must have a unique display name');

// 4. Content-aware discussion starters with diverse persona identities (never "Tonygists Editorial Team")
const starters = generateEditorialDiscussionStarters(awardPost, 3);
assert.equal(starters.length, 3, 'Should generate requested 3 editorial starters');
assert.equal(new Set(starters.map((s) => s.content)).size, 3, 'Starters must not be repetitive');
assert.equal(new Set(starters.map((s) => s.personaId)).size, 3, 'Persona IDs must be distinct within a single article');
assert.equal(new Set(starters.map((s) => s.authorName)).size, 3, 'Display names must be distinct within a single article');
assert.equal(new Set(starters.map((s) => s.avatarRef)).size, 3, 'Avatar refs must be distinct within a single article');

for (const starter of starters) {
  assert.notEqual(starter.authorName, 'Tonygists Editorial Team', 'Must never attribute generated starter to Tonygists Editorial Team');
  assert.ok(starter.personaId && starter.personaId.startsWith('persona_'), 'Starter must persist unique personaId');
  assert.ok(starter.avatarRef && starter.avatarRef.startsWith('editorial-avatar://'), 'Starter must persist deterministic SVG avatarRef');
  assert.equal(starter.entryType, 'editorial_discussion_starter');
  assert.equal(starter.isEditorialStarter, true);
  assert.equal(starter.authorType, 'editorial');
  assert.equal(starter.authorEmail, '', 'Fictional personas must never fabricate email addresses');
  assert.equal(starter.isVerifiedUser, false, 'Discussion personas must NOT carry fake verified user badges');
  assert.equal(starter.authorPhotoUrl, '', 'Discussion personas must NOT use real-person photos or fake URLs');
  assert.equal(starter.isSample, false);
  assert.equal(starter.isApproved, true);
  assert.equal(starter.status, 'published');
  assert.ok(isEditorialComment(starter));
  assert.ok(!isLegacyEditorialStarter(starter));
  assert.ok(!isRealVisitorComment(starter));

  // Verify avatarRef round-trips cleanly and stays consistent for the persona across articles
  const parsed = parsePersonaAvatarRef(starter.avatarRef);
  assert.ok(parsed?.avatarDesign, 'avatarRef must encode avatarDesign');
  const resolved = resolvePersonaForComment(starter);
  assert.equal(resolved.displayName, starter.authorName);
  assert.equal(resolved.id, starter.personaId);
}

// Same persona across multiple articles retains identical avatar design and colors
const poolAcrossPosts = [...generateEditorialDiscussionStarters(awardPost, 6), ...generateEditorialDiscussionStarters(secondPost, 6)];
const byPersonaId = new Map<string, string>();
for (const entry of poolAcrossPosts) {
  const signature = `${entry.authorName}|${entry.avatarRef}|${entry.avatarDesign}|${(entry.avatarColors || []).join(',')}`;
  if (byPersonaId.has(entry.personaId!)) {
    assert.equal(byPersonaId.get(entry.personaId!), signature, `Persona ${entry.personaId} must stay consistent across articles`);
  } else {
    byPersonaId.set(entry.personaId!, signature);
  }
}

// Respects enabled/disabled persona filtering
const disabledFirst = DEFAULT_EDITORIAL_PERSONAS.map((p, idx) => (idx === 0 ? { ...p, enabled: false } : p));
const selectedWithDisabled = selectPersonasForPost(awardPost, 5, disabledFirst);
assert.ok(
  selectedWithDisabled.every((p) => p.id !== DEFAULT_EDITORIAL_PERSONAS[0].id),
  'Disabled personas must not be assigned to newly generated starters'
);

// Detects legacy "Tonygists Editorial Team" entries for automatic upgrade
assert.equal(
  isLegacyEditorialStarter({
    id: 'editorial_old_1',
    authorName: 'Tonygists Editorial Team',
    isEditorialStarter: true,
    authorType: 'editorial',
  }),
  true
);

// 5. Real visitor vs editorial breakdown + reply counting
const realVisitor: Comment = {
  id: 'visitor_1',
  postId: awardPost.id,
  postSlug: awardPost.slug,
  authorName: 'Chidi Nwosu',
  authorEmail: 'chidi@example.com',
  authorPhotoUrl: 'https://example.com/chidi.jpg',
  authorType: 'visitor',
  entryType: 'visitor_comment',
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

// 6. Verify BlogView uses exact postComments.length and never falls back to 'Tonygists Editorial Team' display label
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
  !blogViewSrc.includes("{isEditorial ? 'Tonygists Editorial Team' : c.authorName}"),
  'BlogView must not display hardcoded Tonygists Editorial Team author name'
);
assert.ok(
  blogViewSrc.includes('PersonaAvatar') && blogViewSrc.includes('Community Discussion Persona'),
  'BlogView must render PersonaAvatar and label community discussion personas transparently'
);

console.log('All Blog Discussion, Count Sync & Diverse Persona Starter checks passed!');
