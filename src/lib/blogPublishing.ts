/**
 * Shared blog publishing helpers for TonyGists Media & Tech Hub.
 * Works identically in browser, Cloudflare Workers, Pages Functions, and Express.
 */

export const TONYGISTS_PUBLIC_ORIGIN = 'https://www.tonygists.name.ng';
export const NIGERIA_WAT_TIMEZONE = 'Africa/Lagos';
export const WAT_OFFSET_MS = 60 * 60 * 1000; // UTC+1 (Nigeria does not observe DST)

function parseTimestampMs(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 0 : value.getTime();
  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      const d = value.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
    }
    if (typeof value.seconds === 'number') {
      return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
    }
    if (typeof value._seconds === 'number') {
      return value._seconds * 1000 + Math.floor((value._nanoseconds || 0) / 1e6);
    }
  }
  const str = String(value).trim();
  if (!str) return 0;
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getPostTimestampMs(value: any): number {
  return parseTimestampMs(value);
}

/**
 * Parses a datetime-local string (e.g. "2027-01-02T14:30") strictly as Nigeria WAT (UTC+1)
 * and returns a UTC ISO string. Strings that already include a timezone offset or "Z" are respected as-is.
 */
export function parseWatDateTimeToIso(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // Already has explicit timezone offset or Z
  if (/[zZ]$/.test(raw) || /[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // Matches YYYY-MM-DDTHH:mm(:ss)?
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, y, mo, d, h, mi, s = '00'] = match;
    const utcMs = Date.UTC(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h) - 1, // Convert WAT (UTC+1) to UTC
      Number(mi),
      Number(s)
    );
    const dt = new Date(utcMs);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

/**
 * Formats an ISO/Date/Timestamp strictly in Nigeria West Africa Time (WAT, UTC+1).
 */
export function formatWatDateTime(value: any): string {
  const ms = parseTimestampMs(value);
  if (ms <= 0) return 'N/A';
  try {
    return `${new Intl.DateTimeFormat('en-NG', {
      timeZone: NIGERIA_WAT_TIMEZONE,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms))} WAT`;
  } catch {
    return `${new Date(ms + WAT_OFFSET_MS).toISOString().replace('T', ' ').slice(0, 16)} WAT`;
  }
}

/**
 * Formats a Date/timestamp as a datetime-local value (YYYY-MM-DDTHH:mm) in WAT (UTC+1).
 */
export function toWatDateTimeLocalInput(value: any): string {
  const ms = parseTimestampMs(value);
  if (ms <= 0) return '';
  const shifted = new Date(ms + WAT_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

/**
 * Strictly checks whether a post is genuinely Blogger-hosted / imported from Blogger.
 * Never treats a bare root domain like "https://tonyodijie.blogspot.com/" as a valid article URL.
 */
export function hasSpecificBloggerPostUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('blogspot.com') && !host.includes('blogger.com')) return false;
    const path = parsed.pathname.replace(/\/+$/, '');
    return path.length > 1;
  } catch {
    return false;
  }
}

export function isGenuineBloggerPost(post: any): boolean {
  if (!post || typeof post !== 'object') return false;
  // Native/AI-generated TonyGists posts are never Blogger-hosted
  if (post.aiGenerated === true || post.source === 'native' || post.source === 'tonygists' || post.publishingDestination === 'tonygists') {
    return false;
  }
  if (post.isBloggerPost === true || post.isBloggerImport === true) return true;
  if (post.source === 'blogger' || post.source === 'blogspot' || post.publishingDestination === 'blogger') return true;
  if (post.bloggerId && String(post.bloggerId).trim().length > 0 && !String(post.bloggerId).startsWith('post_')) {
    return true;
  }
  if (hasSpecificBloggerPostUrl(post.originalUrl)) return true;
  if (typeof post.id === 'string' && (post.id.startsWith('blogger_') || post.id.startsWith('imported_'))) {
    // Only mark as Blogger if it actually originated from Blogger with a Blogger URL or ID
    if (post.bloggerId || hasSpecificBloggerPostUrl(post.originalUrl)) return true;
  }
  return false;
}

/**
 * Resolves the canonical TonyGists public path (e.g. "/blog/my-article-slug") for a post.
 */
export function getPostPublicPath(post: any): string {
  const slug = String(post?.slug || '').trim();
  const id = String(post?.id || '').trim();
  const identifier = slug || id;
  if (!identifier) return '/blog';
  return `/blog/${encodeURIComponent(identifier)}`;
}

/**
 * Resolves the authoritative public URL for any post.
 * - For native TonyGists posts: always returns the unique TonyGists article URL (`<origin>/blog/<slug>`).
 * - For Blogger-hosted posts: returns the actual Blogger API URL when present, while also exposing the TonyGists URL.
 */
export function resolvePostUrls(
  post: any,
  origin?: string
): {
  publicPath: string;
  publicUrl: string;
  bloggerUrl: string | null;
  displayUrl: string;
  isBloggerHosted: boolean;
  sourceLabel: 'Native' | 'Blogger';
} {
  const cleanOrigin = (
    origin && origin.trim()
      ? origin.trim()
      : (typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : TONYGISTS_PUBLIC_ORIGIN)
  ).replace(/\/+$/, '');

  const publicPath = getPostPublicPath(post);
  const publicUrl = `${cleanOrigin}${publicPath}`;
  const isBloggerHosted = isGenuineBloggerPost(post);
  const candidateBloggerUrl =
    (hasSpecificBloggerPostUrl(post?.bloggerUrl) ? String(post.bloggerUrl).trim() : null) ||
    (hasSpecificBloggerPostUrl(post?.originalUrl) ? String(post.originalUrl).trim() : null);

  return {
    publicPath,
    publicUrl,
    bloggerUrl: isBloggerHosted ? candidateBloggerUrl : null,
    // Always display TonyGists public article URL for native posts, and real Blogger URL only if Blogger-hosted with a real post URL
    displayUrl: isBloggerHosted && candidateBloggerUrl ? candidateBloggerUrl : publicUrl,
    isBloggerHosted,
    sourceLabel: isBloggerHosted ? 'Blogger' : 'Native',
  };
}

/**
 * Returns true if a scheduled post's publication time has arrived (strict UTC comparison).
 */
export function isScheduledPostDue(post: any, nowMs: number = Date.now()): boolean {
  if (!post || typeof post !== 'object') return false;
  const st = String(post.status || '').toLowerCase().trim();
  if (st !== 'scheduled') return false;
  const targetMs = parseTimestampMs(post.scheduledAt || post.publishedAt);
  if (targetMs <= 0) return false;
  return targetMs <= nowMs;
}

export type CanonicalPostStatus = 'published' | 'scheduled' | 'draft' | 'unpublished' | 'deleted';

/**
 * Classifies any blog post into exactly one canonical status bucket.
 * Handles missing optional fields, mixed-case values, and legacy status aliases
 * so posts are never silently hidden or double-counted.
 */
export function getCanonicalPostStatus(post: any, nowMs: number = Date.now()): CanonicalPostStatus {
  if (!post || typeof post !== 'object') return 'unpublished';
  const rawStatus = String(post.status ?? '').toLowerCase().trim();

  if (rawStatus === 'deleted' || rawStatus === 'trash' || rawStatus === 'trashed') {
    return 'deleted';
  }
  if (rawStatus === 'draft' || rawStatus === 'drafts') {
    return 'draft';
  }
  if (rawStatus === 'scheduled') {
    return isScheduledPostDue(post, nowMs) ? 'published' : 'scheduled';
  }
  if (rawStatus === 'unpublished' || rawStatus === 'hidden' || rawStatus === 'archived' || rawStatus === 'private') {
    return 'unpublished';
  }
  if (post.published === false) {
    return 'unpublished';
  }
  // Respect future publish dates even if status was set to published
  const pubMs = parseTimestampMs(post.publishedAt);
  if (pubMs > 0 && pubMs > nowMs + 60_000) {
    return 'scheduled';
  }
  if (rawStatus === 'published' || rawStatus === 'live' || rawStatus === 'active' || post.published === true || !rawStatus) {
    return 'published';
  }
  return 'unpublished';
}

/**
 * Unified public visibility check used by APIs and frontend:
 * - Published posts with no future schedule are visible.
 * - Draft, unpublished, deleted, archived posts are hidden.
 * - Scheduled posts are strictly hidden until their scheduledAt/publishedAt arrives.
 * - A post explicitly marked published with a future scheduledAt/publishedAt stays hidden until due.
 */
export function isPostPubliclyVisible(post: any, nowMs: number = Date.now()): boolean {
  if (!post || typeof post !== 'object') return false;
  return getCanonicalPostStatus(post, nowMs) === 'published';
}

/**
 * Attaches canonical publicUrl / canonicalUrl metadata to a post without clobbering real Blogger source URLs.
 */
export function enrichPostWithCanonicalUrls<T extends Record<string, any>>(post: T, origin?: string): T {
  if (!post || typeof post !== 'object') return post;
  const resolved = resolvePostUrls(post, origin || TONYGISTS_PUBLIC_ORIGIN);
  const next: Record<string, any> = {
    ...post,
    publicPath: resolved.publicPath,
    publicUrl: resolved.publicUrl,
    canonicalUrl: resolved.publicUrl,
    publishingDestination: resolved.isBloggerHosted ? 'blogger' : 'tonygists',
  };
  // Never store bare blogger homepage ("https://tonyodijie.blogspot.com/") on native posts
  if (!resolved.isBloggerHosted && next.originalUrl && !hasSpecificBloggerPostUrl(next.originalUrl)) {
    delete next.originalUrl;
  }
  if (resolved.isBloggerHosted && resolved.bloggerUrl) {
    next.bloggerUrl = resolved.bloggerUrl;
  }
  return next as T;
}
