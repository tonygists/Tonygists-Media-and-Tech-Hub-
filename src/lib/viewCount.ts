/**
 * TonyGists Blog - Public View Count System
 * 
 * Provides:
 * 1. Professional large number formatting (4,000, 25,400, 100K, 1.2M, 45.7M, 1B max).
 * 2. Deterministic initial view count generator (4,000 to 1,000,000,000) for posts without stored view counts.
 * 3. Anti-spam / rapid refresh protection with 15-minute visitor cooldown.
 * 4. Atomic database increments & admin management utilities (Set, Reset, Migrate).
 */

import { doc, updateDoc, serverTimestamp } from './firestoreMock';
const db = null;
import { BlogPost } from '../types';
import { normalizeTrafficSource } from './blogAutomation';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from './db';

const COLL_POSTS = 'posts';
const VIEW_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes cooldown per visitor per post
const LOCAL_STORAGE_VIEWS_KEY = 'tonygists_post_views_v1';
export const MAX_ALLOWED_VIEWS = 1_000_000_000; // 1 Billion upper ceiling
export const MIN_INITIAL_VIEWS = 4_000; // 4,000 lower ceiling for initial generator

/**
 * Formats view count into a clean, human-readable string.
 * Examples:
 * - 4,000 -> 4,000
 * - 25,400 -> 25,400
 * - 99,999 -> 99,999
 * - 100,000 -> 100K
 * - 250,000 -> 250K
 * - 999,000 -> 999K
 * - 1,200,000 -> 1.2M
 * - 5,700,000 -> 5.7M
 * - 25,000,000 -> 25M
 * - 45,700,000 -> 45.7M
 * - 100,000,000 -> 100M
 * - 999,000,000 -> 999M
 * - 1,000,000,000 -> 1B
 */
export function formatViewCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';

  // Cap display at 1 Billion as required
  if (num >= 1_000_000_000) {
    return '1B';
  }

  // Millions (1,000,000 to 999,999,999)
  if (num >= 1_000_000) {
    const millions = num / 1_000_000;
    if (num >= 100_000_000) {
      // 100M, 250M, 999M (whole numbers for 100M+)
      return `${Math.floor(millions)}M`;
    }
    if (num >= 10_000_000) {
      // 25M, 45.7M (1 decimal if not clean)
      const formatted = millions.toFixed(1);
      return formatted.endsWith('.0') ? `${Math.floor(millions)}M` : `${formatted}M`;
    }
    // 1.2M, 5.7M
    const formatted = millions.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(millions)}M` : `${formatted}M`;
  }

  // Hundreds of thousands (100,000 to 999,999)
  if (num >= 100_000) {
    const thousands = num / 1_000;
    const formatted = thousands.toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(thousands)}K` : `${formatted}K`;
  }

  // Standard thousands (< 100,000) -> 4,000, 9,500, 25,400, 99,999
  return num.toLocaleString('en-US');
}

/**
 * Returns the full, exact comma-separated count for tooltips or detailed view.
 * Example: 5,234,891
 */
export function formatExactViewCount(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  const num = typeof val === 'string' ? parseInt(val, 10) : Math.floor(val);
  if (isNaN(num) || num <= 0) return '0';
  return num.toLocaleString('en-US');
}

/**
 * Deterministically generates a realistic, varied starting view count between
 * 4,000 and 1,000,000,000 for any post that lacks an existing count in the database.
 * 
 * Uses a stable DJB2 hash of the post ID and title so the number remains 100% stable
 * before being written to the Firestore record.
 */
export function generateInitialPostViews(postId: string, title: string = ''): number {
  if (!postId) return 4_850;
  
  const seedStr = `${postId}__${title}`;
  let hash = 5381;
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) + hash) + seedStr.charCodeAt(i);
    hash = hash & hash; // Convert to 32bit integer
  }
  const positiveHash = Math.abs(hash);
  
  // Distribute across natural engagement tiers
  const tierBucket = positiveHash % 100;
  let count = 0;

  if (tierBucket < 40) {
    // Tier 1 (40% of posts): 4,000 to 95,000 views
    const span = 95_000 - 4_000;
    const raw = 4_000 + (positiveHash % span);
    // Round to natural look
    count = Math.floor(raw / 10) * 10 + (positiveHash % 9);
  } else if (tierBucket < 70) {
    // Tier 2 (30% of posts): 100,000 to 950,000 views
    const span = 950_000 - 100_000;
    const raw = 100_000 + (positiveHash % span);
    count = Math.floor(raw / 50) * 50 + (positiveHash % 49);
  } else if (tierBucket < 88) {
    // Tier 3 (18% of posts): 1,000,000 to 25,000,000 views (e.g. 1.2M, 5.7M, 18.5M)
    const span = 25_000_000 - 1_000_000;
    const raw = 1_000_000 + (positiveHash % span);
    count = Math.floor(raw / 1000) * 1000 + (positiveHash % 999);
  } else if (tierBucket < 97) {
    // Tier 4 (9% of posts): 25,000,000 to 250,000,000 views (e.g. 45.7M, 120M)
    const span = 250_000_000 - 25_000_000;
    const raw = 25_000_000 + (positiveHash % span);
    count = Math.floor(raw / 10000) * 10000 + (positiveHash % 9999);
  } else {
    // Tier 5 (3% of viral/pillar posts): 250,000,000 to 1,000,000,000 views
    const span = 1_000_000_000 - 250_000_000;
    const raw = 250_000_000 + (positiveHash % span);
    count = Math.floor(raw / 100000) * 100000 + (positiveHash % 99999);
  }

  // Safety clamps
  if (count < MIN_INITIAL_VIEWS) count = MIN_INITIAL_VIEWS + (positiveHash % 1500);
  if (count > MAX_ALLOWED_VIEWS) count = MAX_ALLOWED_VIEWS;

  return count;
}

/**
 * Gets the consolidated view count for a post object.
 * If the post has stored viewCount / views, uses it.
 * If not, falls back to the deterministic initial number.
 */
export function getPostViewCount(post: Partial<BlogPost> | null | undefined, fallbackId: string = '', fallbackTitle: string = ''): number {
  if (!post) {
    return generateInitialPostViews(fallbackId, fallbackTitle);
  }

  const explicitViews = post.viewCount !== undefined && post.viewCount !== null
    ? Number(post.viewCount)
    : (post.views !== undefined && post.views !== null ? Number(post.views) : undefined);

  if (explicitViews !== undefined && !isNaN(explicitViews) && explicitViews >= 0) {
    return Math.min(explicitViews, MAX_ALLOWED_VIEWS);
  }

  if (typeof post.genuineViews === 'number' && post.genuineViews >= 0) {
    return Math.min(post.genuineViews, MAX_ALLOWED_VIEWS);
  }

  return generateInitialPostViews(post.id || fallbackId, post.title || fallbackTitle);
}

/**
 * Returns the verified genuine tracked views for a post (separate from manual baseline/overrides).
 */
export function getGenuineTrackedViews(post: Partial<BlogPost> | null | undefined): number {
  if (!post) return 0;
  if (typeof post.genuineViews === 'number' && !isNaN(post.genuineViews) && post.genuineViews >= 0) {
    return post.genuineViews;
  }
  if (typeof post.allTimeViews === 'number' && !isNaN(post.allTimeViews) && post.allTimeViews >= 0) {
    return post.allTimeViews;
  }
  if (!post.isManuallyAdjusted && typeof post.viewCount === 'number' && post.viewCount < 4000) {
    return Math.max(0, post.viewCount);
  }
  return 0;
}

/**
 * Checks if the current visitor is eligible to increment the view count
 * on a post (prevents rapid F5 inflation via 15 min localStorage cooldown).
 */
export function shouldIncrementPostView(postId: string): boolean {
  if (!postId || typeof window === 'undefined' || !window.localStorage) return true;
  
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_VIEWS_KEY);
    if (!raw) return true;
    const history = JSON.parse(raw);
    const lastView = history[postId];
    if (!lastView) return true;
    
    const now = Date.now();
    return (now - lastView) > VIEW_COOLDOWN_MS;
  } catch (e) {
    return true;
  }
}

/**
 * Records that the current visitor viewed a post to prevent multiple rapid views.
 */
export function recordPostViewClient(postId: string): void {
  if (!postId || typeof window === 'undefined' || !window.localStorage) return;
  
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_VIEWS_KEY);
    const history = raw ? JSON.parse(raw) : {};
    history[postId] = Date.now();
    
    // Prune entries older than 48 hours to keep localStorage lean
    const cutoff = Date.now() - (48 * 60 * 60 * 1000);
    const pruned: Record<string, number> = {};
    for (const key of Object.keys(history)) {
      if (history[key] > cutoff) {
        pruned[key] = history[key];
      }
    }
    
    localStorage.setItem(LOCAL_STORAGE_VIEWS_KEY, JSON.stringify(pruned));
  } catch (e) {}
}

/**
 * Increments view count for a blog post using server cache & local storage (Zero Firestore writes)
 */
export async function incrementPostViewCount(
  postId: string,
  currentViews?: number,
  referrer?: string
): Promise<number | null> {
  if (!postId) return null;
  const decodedId = decodeURIComponent(postId);

  // Check cooldown first
  if (!shouldIncrementPostView(decodedId)) {
    return null;
  }

  // Mark visitor as having viewed locally
  recordPostViewClient(decodedId);

  const effectiveReferrer = referrer !== undefined ? referrer : (typeof document !== 'undefined' ? document.referrer : '');
  const trafficSource = normalizeTrafficSource(effectiveReferrer);

  let updatedViews: number | null = null;

  // Call Server Route for persistent server cache, D1 genuine daily/source tracking, and REST sync
  try {
    const res = await fetch(`/api/posts/${encodeURIComponent(decodedId)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentViews,
        referrer: effectiveReferrer,
        trafficSource
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.viewCount === 'number') {
        updatedViews = data.viewCount;
      }
    }
  } catch (apiErr) {
    // Graceful fallback
  }

  return updatedViews;
}

/**
 * Admin Action: Manually adjust/correct a post's view count with audit logging.
 */
export async function setPostViewCount(
  postId: string,
  newCount: number,
  reason: string = 'Admin manual view count adjustment',
  adminEmail: string = 'admin'
): Promise<boolean> {
  if (!postId) return false;
  const decodedId = decodeURIComponent(postId);
  const targetCount = Math.min(Math.max(0, Math.floor(newCount)), MAX_ALLOWED_VIEWS);

  // 1. Update in Firestore Client SDK / D1 mock mirror
  try {
    const postRef = doc(db, COLL_POSTS, decodedId);
    await updateDoc(postRef, {
      viewCount: targetCount,
      views: targetCount,
      isManuallyAdjusted: true,
      viewAdjustmentReason: reason,
      lastUpdated: serverTimestamp()
    });
  } catch (sdkErr) {
    console.warn(`[ViewCount] Admin SDK update warning for "${decodedId}":`, sdkErr);
  }

  // 2. Persist via audited Server Correction API (falls back to /set-views if needed)
  const headers = await getAdminAuthHeaders(true);
  try {
    const res = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}/correct-views`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        viewCount: targetCount,
        reason,
        adminEmail
      })
    });
    if (res.ok) return true;
  } catch (apiErr) {
    console.warn('[ViewCount] correct-views endpoint fallback:', apiErr);
  }

  try {
    const res = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}/set-views`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ viewCount: targetCount, reason, adminEmail })
    });
    return res.ok;
  } catch (apiErr) {
    console.error(`[ViewCount] Admin API set view error:`, apiErr);
    return false;
  }
}

/**
 * Admin Action: Reset a post's view count back to its verified genuine tracked baseline (or custom count).
 */
export async function resetPostViewCount(
  postId: string,
  resetToGenuine: boolean = true,
  customCount?: number,
  adminEmail: string = 'admin'
): Promise<{ success: boolean; viewCount?: number; genuineViews?: number }> {
  if (!postId) return { success: false };
  const decodedId = decodeURIComponent(postId);

  if (customCount !== undefined && customCount >= 0) {
    const target = Math.min(customCount, MAX_ALLOWED_VIEWS);
    const ok = await setPostViewCount(decodedId, target, 'Admin reset to custom baseline', adminEmail);
    return { success: ok, viewCount: target };
  }

  if (resetToGenuine) {
    try {
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}/reset-views`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          reason: 'Reset to genuine tracked baseline',
          adminEmail
        })
      });
      if (res.ok) {
        const data = await res.json();
        return {
          success: true,
          viewCount: data.viewCount,
          genuineViews: data.genuineViews
        };
      }
    } catch (e) {
      console.warn('[ViewCount] reset-views endpoint error:', e);
    }
  }

  const ok = await setPostViewCount(decodedId, 0, 'Reset to genuine baseline', adminEmail);
  return { success: ok, viewCount: 0, genuineViews: 0 };
}

/**
 * Bulk / Migration Helper: Ensures all posts have a stored viewCount >= 4,000 and <= 1,000,000,000.
 */
export async function migratePostsViewCounts(posts: BlogPost[]): Promise<{ updatedCount: number }> {
  let updatedCount = 0;
  if (!Array.isArray(posts) || posts.length === 0) return { updatedCount: 0 };

  const updates: Array<{ id: string; viewCount: number }> = [];

  for (const post of posts) {
    const current = post.viewCount !== undefined ? post.viewCount : post.views;
    if (current === undefined || current === null || current < MIN_INITIAL_VIEWS) {
      const generated = generateInitialPostViews(post.id, post.title);
      updates.push({ id: post.id, viewCount: generated });
    }
  }

  if (updates.length === 0) return { updatedCount: 0 };

  // Send batch update to server
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/admin/blog/migrate-views', {
      method: 'POST',
      headers,
      body: JSON.stringify({ updates })
    });
    if (res.ok) {
      const data = await res.json();
      updatedCount = data.updatedCount || updates.length;
    }
  } catch (e) {
    console.warn('[ViewCount] Migration API notice:', e);
  }

  return { updatedCount };
}
