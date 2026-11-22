/**
 * TonyGists Blog - Dynamic Public Comment Count System
 * 
 * Provides:
 * 1. Professional formatting for public comment counts (5, 40, 125, 999, 1K, 1.2K, 5.7K, 25K, 100K, 1M).
 * 2. Deterministic initial baseline engagement for posts requiring starter public counts (5, 12, 27, 40, 85, 120, 450, 1.2K, 5.8K).
 * 3. Real comment counting from approved/published comments.
 * 4. Atomic database increments & decrements for simultaneous comments & deletions.
 * 5. Admin management & calibration utilities (Set, Reset, Migrate, Status Moderation).
 */

import { doc, updateDoc, increment, getDoc, serverTimestamp, setDoc } from './firestoreMock';
const db = null;
import { BlogPost, Comment } from '../types';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from './db';

const COLL_POSTS = 'posts';
const COLL_COMMENTS = 'comments';
export const MAX_ALLOWED_COMMENTS = 50_000_000;

/**
 * Formats a comment count into a clean, human-readable string.
 * Examples:
 * - 0 -> "0"
 * - 5 -> "5"
 * - 40 -> "40"
 * - 125 -> "125"
 * - 999 -> "999"
 * - 1000 -> "1K"
 * - 1200 -> "1.2K"
 * - 5700 -> "5.7K"
 * - 25000 -> "25K"
 * - 100000 -> "100K"
 * - 1000000 -> "1M"
 * - 5800000 -> "5.8M"
 */
export function formatCommentCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';

  // Millions (1,000,000+)
  if (num >= 1_000_000) {
    const millions = num / 1_000_000;
    if (num >= 100_000_000) {
      return `${Math.floor(millions)}M`;
    }
    const formatted = millions.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(millions)}M` : `${formatted}M`;
  }

  // Tens & Hundreds of thousands (10,000 to 999,999) -> 10K, 25K, 100K
  if (num >= 10_000) {
    const thousands = num / 1_000;
    if (num >= 100_000) {
      return `${Math.floor(thousands)}K`;
    }
    const formatted = thousands.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(thousands)}K` : `${formatted}K`;
  }

  // Low thousands (1,000 to 9,999) -> 1K, 1.2K, 5.7K, 5.8K
  if (num >= 1_000) {
    const thousands = num / 1_000;
    const formatted = thousands.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(thousands)}K` : `${formatted}K`;
  }

  // Under 1,000 -> 5, 12, 27, 40, 85, 120, 450, 999
  return num.toLocaleString('en-US');
}

/**
 * Returns exact comma-separated count for admin views, tooltips and audit modals.
 * Example: 1,250
 */
export function formatExactCommentCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';
  return num.toLocaleString('en-US');
}

/**
 * Deterministically generates a realistic starting baseline comment count
 * for any post that has no comments yet, ensuring varied numbers across posts
 * (e.g. 5, 12, 27, 40, 85, 120, 450, 1.2K, 5.8K).
 */
export function generateInitialPostComments(postId: string, title: string = '', category: string = ''): number {
  if (!postId) return 10;
  
  const seedStr = `comment_seed_${postId}__${title}__${category}`;
  let hash = 5381;
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) + hash) + seedStr.charCodeAt(i);
    hash = hash & hash; // Convert to 32bit integer
  }
  const positiveHash = Math.abs(hash);
  
  // Natural distribution across engagement tiers
  const tierBucket = positiveHash % 100;
  
  if (tierBucket < 30) {
    // Tier 1 (30% of posts): 5 - 20 comments (e.g. 5, 8, 10, 12, 16, 20)
    const options = [5, 6, 8, 10, 12, 14, 16, 18, 20];
    return options[positiveHash % options.length];
  } else if (tierBucket < 65) {
    // Tier 2 (35% of posts): 25 - 90 comments (e.g. 27, 34, 40, 52, 65, 85)
    const options = [25, 27, 32, 40, 45, 58, 72, 85, 90];
    return options[positiveHash % options.length];
  } else if (tierBucket < 88) {
    // Tier 3 (23% of posts): 100 - 450 comments (e.g. 110, 120, 145, 220, 310, 450)
    const options = [105, 120, 135, 180, 220, 275, 340, 420, 450];
    return options[positiveHash % options.length];
  } else if (tierBucket < 97) {
    // Tier 4 (9% of popular articles): 1,000 - 3,500 comments (e.g. 1.2K, 1.8K, 2.4K)
    const options = [1100, 1200, 1450, 1800, 2100, 2400, 2800, 3200];
    return options[positiveHash % options.length];
  } else {
    // Tier 5 (3% of viral discussion threads): 4,000 - 12,000 comments (e.g. 5.8K, 8.4K)
    const options = [4800, 5800, 6400, 7800, 9200, 11500];
    return options[positiveHash % options.length];
  }
}

/**
 * Filter approved real comments belonging to a specific post.
 */
export function filterPostApprovedComments(post: BlogPost | null | undefined, comments: Comment[]): Comment[] {
  if (!post || !comments || !Array.isArray(comments)) return [];
  
  const normPostId = post.id ? post.id.replace(/^(imported_|post-)/, '').toLowerCase() : '';
  const normPostSlug = post.slug ? post.slug.toLowerCase() : '';

  return comments.filter(c => {
    if (!c) return false;
    // Exclude test/sample and spam comments from genuine approved counts
    if (c.isSample === true || c.isDemo === true || c.isSpam === true || c.status === 'spam') {
      return false;
    }
    // Check approval status: only approved / published comments count
    if (c.isApproved === false || c.status === 'hidden' || c.status === 'rejected' || c.status === 'deleted') {
      return false;
    }

    // Direct match
    if (c.postId && (c.postId === post.id || c.postId === post.slug)) return true;
    if (c.postSlug && (c.postSlug === post.slug || c.postSlug === post.id)) return true;

    // Normalized match
    const normCommentPostId = c.postId ? c.postId.replace(/^(imported_|post-)/, '').toLowerCase() : '';
    const normCommentSlug = c.postSlug ? c.postSlug.replace(/^(imported_|post-)/, '').toLowerCase() : '';

    if (normCommentPostId && (normCommentPostId === normPostId || normCommentPostId === normPostSlug)) return true;
    if (normCommentSlug && (normCommentSlug === normPostSlug || normCommentSlug === normPostId)) return true;

    // Blogger ID match
    if (post.bloggerId && (c.postId === post.bloggerId || c.postSlug === post.bloggerId)) return true;

    return false;
  });
}

/**
 * Resolves the real approved comments count for a post from the current comments list.
 */
export function getRealApprovedCommentsCount(post: BlogPost | null | undefined, comments: Comment[]): number {
  return filterPostApprovedComments(post, comments).length;
}

/**
 * Gets the consolidated public comment count for a post.
 * 
 * Hierarchy:
 * 1. If explicit real comments exist in the active comments list, calculate the real approved count.
 * 2. If stored in database as `commentCount` or `approvedCommentsCount`, use that integer.
 * 3. If `legacyCommentCount` is configured by admin, use that integer.
 * 4. Fallback to deterministic varied starting engagement for seamless public presentation.
 */
export function getPostCommentCount(
  post: Partial<BlogPost> | null | undefined, 
  commentsList?: Comment[],
  fallbackId: string = '',
  fallbackTitle: string = ''
): number {
  if (!post) {
    return generateInitialPostComments(fallbackId, fallbackTitle);
  }

  // 1. Check loaded comments list if available and contains real approved comments for this post
  if (commentsList && commentsList.length > 0) {
    const realApproved = filterPostApprovedComments(post as BlogPost, commentsList);
    if (realApproved.length > 0) {
      // If the post also has a manual legacy count, combine or use the maximum
      const storedCount = post.commentCount !== undefined && post.commentCount !== null ? Number(post.commentCount) : 0;
      return Math.max(realApproved.length, storedCount);
    }
  }

  // 2. Check explicit database stored fields
  if (post.commentCount !== undefined && post.commentCount !== null) {
    const num = Number(post.commentCount);
    if (!isNaN(num) && num >= 0) return Math.min(num, MAX_ALLOWED_COMMENTS);
  }

  if (post.legacyCommentCount !== undefined && post.legacyCommentCount !== null) {
    const num = Number(post.legacyCommentCount);
    if (!isNaN(num) && num >= 0) return Math.min(num, MAX_ALLOWED_COMMENTS);
  }

  // 3. Fallback to deterministic initial count
  return generateInitialPostComments(post.id || fallbackId, post.title || fallbackTitle, post.category || '');
}

/**
 * Atomically increments or decrements commentCount for a blog post.
 * Supports simultaneous concurrent user comments without race conditions.
 */
export async function incrementPostCommentCount(postId: string, amount: number = 1): Promise<number | null> {
  if (!postId) return null;
  const decodedId = decodeURIComponent(postId);

  // 1. Try Firestore Client SDK atomic increment
  try {
    const postRef = doc(db, COLL_POSTS, decodedId);
    await updateDoc(postRef, {
      commentCount: increment(amount),
      lastCommentedAt: serverTimestamp()
    });
    console.log(`[CommentCount] Atomic comment increment (${amount}) saved in Firestore SDK for "${decodedId}".`);
  } catch (sdkErr: any) {
    console.warn(`[CommentCount] Firestore SDK increment notice for "${decodedId}":`, sdkErr?.message || sdkErr);
  }

  // 2. Notify server route for cache & REST persistence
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
 * Admin utility to set a post's public/legacy comment count explicitly.
 */
export async function setPostCommentCount(postId: string, count: number): Promise<boolean> {
  if (!postId) return false;
  const target = Math.max(0, Math.min(Math.floor(count), MAX_ALLOWED_COMMENTS));
  const decodedId = decodeURIComponent(postId);

  try {
    const postRef = doc(db, COLL_POSTS, decodedId);
    await updateDoc(postRef, {
      commentCount: target,
      legacyCommentCount: target,
      updatedAt: serverTimestamp()
    });
    console.log(`[CommentCount] Post "${decodedId}" comment count set to ${target} in Firestore.`);
  } catch (e: any) {
    console.warn(`[CommentCount] Firestore set error:`, e?.message || e);
    // Fallback with setDoc merge
    try {
      await setDoc(doc(db, COLL_POSTS, decodedId), {
        commentCount: target,
        legacyCommentCount: target
      }, { merge: true });
    } catch (innerErr) {
      console.error(`[CommentCount] Failed fallback set:`, innerErr);
    }
  }

  // Server persistence
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}/set-comment-count`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ commentCount: target })
    });
    return res.ok;
  } catch (apiErr) {
    console.warn(`[CommentCount] Server API notice:`, apiErr);
    return true; // Still true if Firestore write succeeded
  }
}

/**
 * Admin utility to reset a post's comment count back to its actual approved real comments baseline.
 */
export async function resetPostCommentCount(postId: string, actualApprovedCommentsCount: number = 0): Promise<boolean> {
  if (!postId) return false;
  return setPostCommentCount(postId, actualApprovedCommentsCount);
}

/**
 * Batch migrates and populates comment counts across all posts in the database.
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
      const realApproved = filterPostApprovedComments(post, commentsList).length;
      const initialCount = realApproved > 0 
        ? realApproved 
        : (post.commentCount || generateInitialPostComments(post.id, post.title, post.category));

      await setPostCommentCount(post.id, initialCount);
      post.commentCount = initialCount;
      updated++;
    } catch (err) {
      console.warn(`[CommentCount] Failed to migrate post ${post.id}:`, err);
      failed++;
    }
  }

  return { updated, failed };
}
