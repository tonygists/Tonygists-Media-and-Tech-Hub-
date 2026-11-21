// Client-side AI API Manager for Rate Limit Handling, Deduplication, & Persistent Response Caching

export interface AiRequestPayload {
  endpoint: string;
  payload: any;
  cacheKey?: string;
  forceFresh?: boolean;
}

// 1. Client-side In-memory Response Cache
const clientAiCache = new Map<string, { data: any; timestamp: number }>();
const CLIENT_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours persistent client cache TTL
const STORAGE_CACHE_PREFIX = 'tonygists_ai_cache_';

/**
 * Normalizes a cache key for AI queries (normalizes whitespace, casing, and object keys)
 */
export function normalizeAiCacheKey(endpoint: string, payload: any): string {
  try {
    if (typeof payload === 'string') {
      return `${endpoint}::${payload.trim().toLowerCase().replace(/\s+/g, ' ')}`;
    }
    if (payload && typeof payload === 'object') {
      // Create a deterministic representation of key fields
      const prompt = (payload.prompt || payload.message || payload.topic || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const category = (payload.category || '').trim().toLowerCase();
      const relevantHistory = Array.isArray(payload.history) 
        ? payload.history.slice(-3).map((h: any) => `${h.sender || h.role}:${(h.text || '').trim().toLowerCase()}`).join('|')
        : '';
      return `${endpoint}::${prompt}::${category}::${relevantHistory}`;
    }
  } catch {}
  return `${endpoint}::${JSON.stringify(payload)}`;
}

/**
 * Reads from persistent storage cache (localStorage/sessionStorage)
 */
function readPersistentAiCache(key: string): any | null {
  try {
    if (typeof window === 'undefined') return null;
    const storageKey = STORAGE_CACHE_PREFIX + key.substring(0, 120);
    const raw = localStorage.getItem(storageKey) || sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.timestamp && (Date.now() - parsed.timestamp < CLIENT_CACHE_TTL_MS)) {
      return parsed.data;
    }
    // Expired - clean up
    localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors
  }
  return null;
}

/**
 * Saves to persistent storage cache
 */
function writePersistentAiCache(key: string, data: any) {
  try {
    if (typeof window === 'undefined') return;
    const storageKey = STORAGE_CACHE_PREFIX + key.substring(0, 120);
    const entry = JSON.stringify({ data, timestamp: Date.now() });
    try {
      localStorage.setItem(storageKey, entry);
    } catch {
      // LocalStorage quota may be reached, fallback to sessionStorage
      sessionStorage.setItem(storageKey, entry);
    }
  } catch {}
}

// 2. Client-side In-flight Request Coalescing (Deduplication)
const clientInFlightMap = new Map<string, Promise<any>>();

/**
 * Executes an AI API request ONLY upon explicit user action, with client-side deduplication, 
 * persistent disk/memory caching to guarantee repeated requests consume ZERO quota.
 */
export async function fetchAiWithRateLimitProtection(options: AiRequestPayload): Promise<any> {
  const { endpoint, payload, cacheKey, forceFresh = false } = options;
  const key = cacheKey || normalizeAiCacheKey(endpoint, payload);

  // A. Check Client Memory Cache first
  if (!forceFresh) {
    const memoryCached = clientAiCache.get(key);
    if (memoryCached && (Date.now() - memoryCached.timestamp < CLIENT_CACHE_TTL_MS)) {
      console.log(`[Client AI Cache Hit] Serving instant in-memory cached response (0 quota used) for: "${key.substring(0, 50)}..."`);
      return memoryCached.data;
    }

    // B. Check Persistent Storage Cache (localStorage / sessionStorage)
    const storageCached = readPersistentAiCache(key);
    if (storageCached) {
      console.log(`[Client AI Storage Cache Hit] Serving cached response from client storage (0 quota used) for: "${key.substring(0, 50)}..."`);
      // Re-populate memory cache
      clientAiCache.set(key, { data: storageCached, timestamp: Date.now() });
      return storageCached;
    }
  }

  // C. Deduplicate duplicate simultaneous in-flight calls
  if (clientInFlightMap.has(key)) {
    console.log(`[Client AI Coalesce] Joining existing in-flight request for key: "${key.substring(0, 50)}..."`);
    return clientInFlightMap.get(key)!;
  }

  const requestPromise = (async () => {
    console.log(`[Client AI Manager] Explicit user action triggered API request to endpoint: ${endpoint}`);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (response.status === 429 || data.isRateLimit || data.isQuotaLimit || (data.error && (data.error.includes('busy') || data.error.includes('quota') || data.error.includes('Rate limit')))) {
        console.warn(`[Client AI Manager] Rate/Quota limit (HTTP ${response.status}) received from ${endpoint}`);
        const userMsg = data.error || (data.isQuotaLimit
          ? "The application's AI quota has been reached. Please try again later or contact the administrator."
          : "The service is temporarily busy. Please wait a few moments and try again.");
        throw new Error(userMsg);
      }

      if (!response.ok) {
        const errorMsg = data.error || `Server returned HTTP status ${response.status}`;
        console.error(`[Client AI Manager] Request failed: ${errorMsg}`);
        throw new Error(errorMsg);
      }

      console.log(`[Client AI Manager] Request completed successfully for ${endpoint}`);
      
      // Cache successful response in memory & persistent client storage
      clientAiCache.set(key, { data, timestamp: Date.now() });
      writePersistentAiCache(key, data);
      return data;
    } catch (err: any) {
      console.error(`[Client AI Manager Error]:`, err.message || err);
      throw err;
    }
  })();

  clientInFlightMap.set(key, requestPromise);

  try {
    const result = await requestPromise;
    return result;
  } finally {
    clientInFlightMap.delete(key);
  }
}

