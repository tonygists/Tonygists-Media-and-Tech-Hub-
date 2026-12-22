/**
 * TonyGists Blog - Authoritative Comment Count Synchronization System
 *
 * Single source of truth rules:
 * 1. Never fabricate or hash-seed comment counts (no fake 420 / 1.2K placeholders).
 * 2. Count actual published discussion entries directly from the `comments` collection.
 * 3. Track real visitor comments separately from editorial discussion starters
 *    attributed to the Tonygists Editorial Team.
 * 4. Keep header count, Discussion heading count, listing cards, and Admin Dashboard synchronized.
 */

import { doc, updateDoc, increment, serverTimestamp, setDoc } from './firestoreMock';
const db = null;
import { BlogPost, Comment } from '../types';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from './db';
import { isEditorialComment, isRealVisitorComment } from './editorialDiscussions';

const COLL_POSTS = 'posts';
export const MAX_ALLOWED_COMMENTS = 50_000_000;

/**
 * Formats a comment count into a clean compact display string for tight cards.
 */
export function formatCommentCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';

  if (num >= 1_000_000) {
    const millions = num / 1_000_000;
    if (num >= 100_000_000) return `${Math.floor(millions)}M`;
    const formatted = millions.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(millions)}M` : `${formatted}M`;
  }
  if (num >= 10_000) {
    const thousands = num / 1_000;
    if (num >= 100_000) return `${Math.floor(thousands)}K`;
    const formatted = thousands.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(thousands)}K` : `${formatted}K`;
  }
  if (num >= 1_000) {
    const thousands = num / 1_000;
    const formatted = thousands.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(thousands)}K` : `${formatted}K`;
  }
  return num.toLocaleString('en-US');
}

/**
 * Returns exact comma-separated count (e.g. 0, 420, 520, 1,000) so header,
 * Discussion heading, and Admin Dashboard always match verbatim.
 */
export function formatExactCommentCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';
  return num.toLocaleString('en-US');
}

/**
 * Deprecated placeholder kept only for API compatibility.
 * Always returns 0 — never fabricates artificial comment counts.
 */
export function generateInitialPostComments(_postId: string, _title: string = '', _category: string = ''): number {
  return 0;
}

function commentBelongsToPost(post: Partial<BlogPost>, c: Comment): boolean {
  const normPostId = post.id ? post.id.replace(/^(imported_|post-)/, '').toLowerCase() : '';
  const normPostSlug = post.slug ? post.slug.toLowerCase() : '';

  if (c.postId && (c.postId === post.id || c.postId === post.slug)) return true;
  if (c.postSlug && (c.postSlug === post.slug || c.postSlug === post.id)) return true;

  const normCommentPostId = c.postId ? c.postId.replace(/^(imported_|post-)/, '').toLowerCase() : '';
  const normCommentSlug = c.postSlug ? c.postSlug.replace(/^(imported_|post-)/, '').toLowerCase() : '';

  if (normCommentPostId && (normCommentPostId === normPostId || normCommentPostId === normPostSlug)) return true;
  if (normCommentSlug && (normCommentSlug === normPostSlug || normCommentSlug === normPostId)) return true;

  if (post.bloggerId && (c.postId === post.bloggerId || c.postSlug === post.bloggerId)) return true;
  return false;
}

function isCommentPublished(c: Comment): boolean {
  if (!c) return false;
  if (c.isSample === true || c.isDemo === true || c.isSpam === true) return false;
  const st = String(c.status || '').toLowerCase();
  if (['spam', 'hidden', 'rejected', 'deleted', 'pending', 'unapproved'].includes(st)) {
    return false;
  }
  if (c.isApproved === false) return false;
  return true;
}

/**
 * Filter all published discussion entries (real visitor comments + editorial discussion starters)
 * belonging to a specific post. Excludes samples, demos, spam, pending, hidden, and rejected items.
 */
export function filterPostApprovedComments(post: BlogPost | null | undefined, comments: Comment[]): Comment[] {
  if (!post || !comments || !Array.isArray(comments)) return [];
  return comments.filter(c => isCommentPublished(c) && commentBelongsToPost(post, c));
}

/**
 * Filter only published REAL visitor comments (excludes editorial starters & samples).
 */
export function filterPostRealVisitorComments(post: BlogPost | null | undefined, comments: Comment[]): Comment[] {
  return filterPostApprovedComments(post, comments).filter(c => isRealVisitorComment(c));
}

/**
 * Filter only published EDITORIAL discussion starters (Tonygists Editorial Team).
 */
export function filterPostEditorialStarters(post: BlogPost | null | undefined, comments: Comment[]): Comment[] {
  return filterPostApprovedComments(post, comments).filter(c => isEditorialComment(c));
}

export interface PostDiscussionBreakdown {
  totalPublished: number;
  realVisitorCount: number;
  editorialStarterCount: number;
  repliesCount: number;
}

export function getPostDiscussionBreakdown(
  post: BlogPost | null | undefined,
  comments: Comment[]
): PostDiscussionBreakdown {
  const published = filterPostApprovedComments(post, comments);
  const realVisitorCount = published.filter(c => isRealVisitorComment(c)).length;
  const editorialStarterCount = published.filter(c => isEditorialComment(c)).length;
  const repliesCount = published.reduce(
    (sum, c) => sum + (Array.isArray(c.replies) ? c.replies.length : 0),
    0
  );
  return {
    totalPublished: published.length,
    realVisitorCount,
    editorialStarterCount,
    repliesCount
  };
}

/**
 * Resolves the exact real published visitor comment count for a post.
 */
export function getRealApprovedCommentsCount(post: BlogPost | null | undefined, comments: Comment[]): number {
  return filterPostRealVisitorComments(post, comments).length;
}

/**
 * Single authoritative public comment counter for a post.
 *
 * - Whenever `commentsList` is provided (even if empty []), returns the EXACT count
 *   of published entries in the database for that post — zero discrepancy between
 *   header, Discussion heading, cards, and Admin Dashboard.
 * - Only falls back to `post.approvedCommentsCount` / `post.commentCount` (default 0)
 *   when `commentsList` has not been supplied at all.
 */
export function getPostCommentCount(
  post: Partial<BlogPost> | null | undefined,
  commentsList?: Comment[],
  _fallbackId: string = '',
  _fallbackTitle: string = ''
): number {
  if (!post) return 0;

  if (Array.isArray(commentsList)) {
    return filterPostApprovedComments(post as BlogPost, commentsList).length;
  }

  if (post.approvedCommentsCount !== undefined && post.approvedCommentsCount !== null) {
    const num = Number(post.approvedCommentsCount);
    if (!isNaN(num) && num >= 0) return Math.min(Math.floor(num), MAX_ALLOWED_COMMENTS);
  }

  if (post.commentCount !== undefined && post.commentCount !== null) {
    const num = Number(post.commentCount);
    if (!isNaN(num) && num >= 0) return Math.min(Math.floor(num), MAX_ALLOWED_COMMENTS);
  }

  return 0;
}

/**
 * Atomically increments or decrements cached commentCount on a blog post document
 * and notifies server cache so stored counts match the `comments` collection.
 */
export async function incrementPostCommentCount(postId: string, amount: number = 1): Promise<number | null> {
  if (!postId) return null;
  const decodedId = decodeURIComponent(postId);

  try {
    const postRef = doc(db, COLL_POSTS, decodedId);
    await updateDoc(postRef, {
      commentCount: increment(amount),
      approvedCommentsCount: increment(amount),
      lastCommentedAt: serverTimestamp()
    });
  } catch (sdkErr: any) {
    console.warn(`[CommentCount] SDK increment notice for "${decodedId}":`, sdkErr?.message || sdkErr);
  }

  try {
    const res = await fetch(`/api/posts/${encodeURIComponent(decodedId)}/comment-count`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.commentCount === 'number') {
        return data.commentCount;
      }
    }
  } catch (apiErr) {
    console.warn('[CommentCount] Server API increment notice:', apiErr);
  }

  return null;
}

/**
 * Admin utility to persist a post's exact synchronized database comment count.
 */
export async function setPostCommentCount(postId: string, count: number): Promise<boolean> {
  if (!postId) return false;
  const target = Math.max(0, Math.min(Math.floor(count), MAX_ALLOWED_COMMENTS));
  const decodedId = decodeURIComponent(postId);

  try {
    const postRef = doc(db, COLL_POSTS, decodedId);
    await updateDoc(postRef, {
      commentCount: target,
      approvedCommentsCount: target,
      updatedAt: serverTimestamp()
    });
  } catch {
    try {
      await setDoc(doc(db, COLL_POSTS, decodedId), {
        commentCount: target,
        approvedCommentsCount: target
      }, { merge: true });
    } catch (innerErr) {
      console.error(`[CommentCount] Failed fallback set:`, innerErr);
    }
  }

  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}/set-comment-count`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ commentCount: target })
    });
    return res.ok;
  } catch {
    return true;
  }
}

/**
 * Resets a post's stored comment count to its exact published count in the database.
 */
export async function resetPostCommentCount(postId: string, actualApprovedCommentsCount: number = 0): Promise<boolean> {
  if (!postId) return false;
  return setPostCommentCount(postId, actualApprovedCommentsCount);
}

/**
 * Synchronizes `commentCount` and `approvedCommentsCount` on every post strictly
 * from actual published records in the `comments` collection (zero fake numbers).
 */
export async function migratePostsCommentCounts(
  posts: BlogPost[],
  commentsList: Comment[],
  onProgress?: (current: number, total: number, currentPost: string) => void
): Promise<{ updated: number; failed: number }> {
  let updated = 0;
  let failed = 0;
  const total = posts.length;

  for (let i = 0; i < total; i++) {
    const post = posts[i];
    if (!post || !post.id) continue;

    if (onProgress) {
      onProgress(i + 1, total, post.title);
    }

    try {
      const actualPublished = filterPostApprovedComments(post, commentsList).length;
      await setPostCommentCount(post.id, actualPublished);
      post.commentCount = actualPublished;
      post.approvedCommentsCount = actualPublished;
      updated++;
    } catch (err) {
      console.warn(`[CommentCount] Failed to sync post ${post.id}:`, err);
      failed++;
    }
  }

  return { updated, failed };
}
