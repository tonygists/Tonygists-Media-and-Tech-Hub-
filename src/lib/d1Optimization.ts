/**
 * Shared Cloudflare D1 Optimization Utilities
 * - Pure TypeScript, zero Node.js dependencies (safe in Workers, Pages Functions, Express, and browser).
 * - Per-isolate TTL caching with stale fallback and bounded memory footprint.
 * - Cloudflare D1 daily row-read / quota error detection with graceful HTTP 429 responses.
 * - Safe chunking and pagination helpers for indexed SQL queries and batched writes.
 */

export const D1_QUOTA_EXCEEDED_CODE = 'D1_QUOTA_EXCEEDED';

export function isD1QuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  const parts: string[] = [];
  if (typeof err === 'string') {
    parts.push(err);
  } else if (typeof err === 'object') {
    const e = err as Record<string, unknown>;
    if (typeof e.message === 'string') parts.push(e.message);
    if (typeof e.name === 'string') parts.push(e.name);
    if (typeof e.code === 'string') parts.push(e.code);
    if (e.cause && typeof e.cause === 'object') {
      const c = e.cause as Record<string, unknown>;
      if (typeof c.message === 'string') parts.push(c.message);
    } else if (typeof e.cause === 'string') {
      parts.push(e.cause);
    }
  }
  const msg = parts.join(' ').toLowerCase();
  if (!msg) return false;

  if (msg.includes('d1_quota_exceeded')) return true;
  if (msg.includes('exceeded') && (msg.includes('row') || msg.includes('read') || msg.includes('quota') || msg.includes('limit') || msg.includes('allowance'))) {
    return true;
  }
  if (msg.includes('daily') && (msg.includes('limit') || msg.includes('quota') || msg.includes('allowance') || msg.includes('read'))) {
    return true;
  }
  if (msg.includes('too many') && (msg.includes('row') || msg.includes('read') || msg.includes('quer'))) {
    return true;
  }
  if (msg.includes('free tier') && msg.includes('limit')) {
    return true;
  }
  if (msg.includes('sqlite_error') || msg.includes('d1_error')) {
    if (msg.includes('quota') || msg.includes('rate limit') || msg.includes('daily')) {
      return true;
    }
  }
  return false;
}

export function buildD1QuotaExceededResponse(
  corsHeaders: Record<string, string> = {},
  extra: Record<string, unknown> = {}
): Response {
  return new Response(
    JSON.stringify({
      success: false,
      code: D1_QUOTA_EXCEEDED_CODE,
      retryable: true,
      error:
        'The daily database read allowance has been temporarily reached. Cached information is shown where available; please retry after the daily quota resets.',
      ...extra,
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Retry-After': '300',
        ...corsHeaders,
      },
    }
  );
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
  storedAt: number;
}

export interface TtlCache<T = unknown> {
  get(key: string, nowMs?: number): T | undefined;
  getStale(key: string, nowMs?: number): T | undefined;
  set(key: string, value: T, ttlMs?: number, nowMs?: number): void;
  invalidate(key: string): void;
  invalidatePrefix(prefix: string): void;
  clear(): void;
  size(): number;
}

export function createTtlCache<T = unknown>(
  defaultTtlMs: number,
  options?: { maxEntries?: number; staleGraceMs?: number }
): TtlCache<T> {
  const maxEntries = Math.max(10, options?.maxEntries ?? 200);
  const staleGraceMs = Math.max(0, options?.staleGraceMs ?? defaultTtlMs * 10);
  const store = new Map<string, CacheEntry<T>>();

  const pruneIfNeeded = (nowMs: number) => {
    if (store.size < maxEntries) return;
    for (const [k, entry] of store) {
      if (nowMs > entry.staleUntil) {
        store.delete(k);
      }
    }
    if (store.size >= maxEntries) {
      const firstKey = store.keys().next().value;
      if (firstKey !== undefined) {
        store.delete(firstKey);
      }
    }
  };

  return {
    get(key: string, nowMs: number = Date.now()): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (nowMs <= entry.expiresAt) {
        return entry.value;
      }
      if (nowMs > entry.staleUntil) {
        store.delete(key);
      }
      return undefined;
    },
    getStale(key: string, nowMs: number = Date.now()): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (nowMs <= entry.staleUntil) {
        return entry.value;
      }
      store.delete(key);
      return undefined;
    },
    set(key: string, value: T, ttlMs: number = defaultTtlMs, nowMs: number = Date.now()): void {
      pruneIfNeeded(nowMs);
      const effectiveTtl = Math.max(0, ttlMs);
      store.set(key, {
        value,
        storedAt: nowMs,
        expiresAt: nowMs + effectiveTtl,
        staleUntil: nowMs + effectiveTtl + staleGraceMs,
      });
    },
    invalidate(key: string): void {
      store.delete(key);
    },
    invalidatePrefix(prefix: string): void {
      for (const k of Array.from(store.keys())) {
        if (k.startsWith(prefix)) {
          store.delete(k);
        }
      }
    },
    clear(): void {
      store.clear();
    },
    size(): number {
      return store.size;
    },
  };
}

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const size = Math.max(1, Math.floor(chunkSize));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function parsePaginationParams(
  searchParams: URLSearchParams,
  options?: { defaultLimit?: number; maxLimit?: number }
): { limit: number; offset: number; page: number; hasExplicitPagination: boolean } {
  const defaultLimit = options?.defaultLimit ?? 100;
  const maxLimit = options?.maxLimit ?? 2000;
  const rawLimit = searchParams.get('limit');
  const rawOffset = searchParams.get('offset');
  const rawPage = searchParams.get('page');
  const hasExplicitPagination = rawLimit !== null || rawOffset !== null || rawPage !== null;

  let limit = defaultLimit;
  if (rawLimit !== null && rawLimit.trim() !== '') {
    const parsed = parseInt(rawLimit, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(maxLimit, Math.max(1, parsed));
    }
  }

  let offset = 0;
  let page = 1;
  if (rawOffset !== null && rawOffset.trim() !== '') {
    const parsed = parseInt(rawOffset, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      offset = parsed;
      page = Math.floor(offset / limit) + 1;
    }
  } else if (rawPage !== null && rawPage.trim() !== '') {
    const parsed = parseInt(rawPage, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      page = parsed;
      offset = (page - 1) * limit;
    }
  }

  return { limit, offset, page, hasExplicitPagination };
}

export function safeSqlCount(row: any, key: string = 'cnt'): number {
  if (!row || typeof row !== 'object') return 0;
  const val = row[key];
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
