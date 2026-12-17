export const READER_ACTIVITY_DISMISSED_KEY = 'tonygists_reader_activity_dismissed_v2';
export const LEGACY_READER_ACTIVITY_CLOSED_KEY = 'tonygists_reader_activity_closed_time';
export const READER_ACTIVITY_DISMISS_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ReaderActivityVisibilityState {
  isDismissed: boolean;
  dismissedAt: number | null;
  remainingMs: number;
}

const memoryFallbackStore = new Map<string, string>();

const memoryStorage: StorageLike = {
  getItem: (key: string) => (memoryFallbackStore.has(key) ? memoryFallbackStore.get(key)! : null),
  setItem: (key: string, value: string) => {
    memoryFallbackStore.set(key, value);
  },
  removeItem: (key: string) => {
    memoryFallbackStore.delete(key);
  },
};

function isStorageUsable(candidate: Storage | undefined | null): candidate is Storage {
  if (!candidate) return false;
  try {
    const testKey = '__tg_storage_probe__';
    candidate.setItem(testKey, '1');
    const readBack = candidate.getItem(testKey);
    candidate.removeItem(testKey);
    return readBack === '1';
  } catch {
    return false;
  }
}

export function getSafeBrowserStorage(explicitStorage?: StorageLike | null): StorageLike {
  if (explicitStorage) return explicitStorage;
  if (typeof window !== 'undefined') {
    try {
      if (isStorageUsable(window.localStorage)) {
        return window.localStorage;
      }
    } catch {
      // Ignore blocked localStorage (e.g. Firefox Strict / Safari Private)
    }
    try {
      if (isStorageUsable(window.sessionStorage)) {
        return window.sessionStorage;
      }
    } catch {
      // Ignore blocked sessionStorage
    }
  }
  return memoryStorage;
}

export function safeStorageGet(key: string, storage?: StorageLike | null): string | null {
  try {
    return getSafeBrowserStorage(storage).getItem(key);
  } catch {
    return memoryStorage.getItem(key);
  }
}

export function safeStorageSet(key: string, value: string, storage?: StorageLike | null): void {
  try {
    getSafeBrowserStorage(storage).setItem(key, value);
  } catch {
    memoryStorage.setItem(key, value);
  }
}

export function safeStorageRemove(key: string, storage?: StorageLike | null): void {
  try {
    getSafeBrowserStorage(storage).removeItem(key);
  } catch {
    memoryStorage.removeItem(key);
  }
}

function parseDismissedTimestamp(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'true' || trimmed === 'false') return null;

  // Support JSON payload { dismissedAt: number } or plain numeric epoch ms string
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (
        parsed &&
        typeof parsed.dismissedAt === 'number' &&
        Number.isFinite(parsed.dismissedAt) &&
        parsed.dismissedAt > 0
      ) {
        return parsed.dismissedAt;
      }
      return null;
    } catch {
      return null;
    }
  }

  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return numeric;
  }
  return null;
}

/**
 * Evaluates whether the Global Reader Activity bar is currently within its 24-hour
 * dismissal window. Ignores and cleans up legacy dismissal keys so stale values
 * cannot permanently hide the widget across Firefox, Chrome, Safari, Edge, or mobile.
 */
export function getReaderActivityVisibilityState(
  now: number = Date.now(),
  storage?: StorageLike | null
): ReaderActivityVisibilityState {
  const store = getSafeBrowserStorage(storage);

  // Clean up any legacy key so an old permanent/stale dismissal cannot override v2 logic
  try {
    if (store.getItem(LEGACY_READER_ACTIVITY_CLOSED_KEY) !== null) {
      store.removeItem(LEGACY_READER_ACTIVITY_CLOSED_KEY);
    }
  } catch {
    // Ignore cleanup failures
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(READER_ACTIVITY_DISMISSED_KEY);
  } catch {
    raw = null;
  }

  const dismissedAt = parseDismissedTimestamp(raw);
  if (dismissedAt === null || dismissedAt > now) {
    if (raw !== null) {
      safeStorageRemove(READER_ACTIVITY_DISMISSED_KEY, store);
    }
    return { isDismissed: false, dismissedAt: null, remainingMs: 0 };
  }

  const elapsed = now - dismissedAt;
  if (elapsed >= READER_ACTIVITY_DISMISS_DURATION_MS) {
    safeStorageRemove(READER_ACTIVITY_DISMISSED_KEY, store);
    return { isDismissed: false, dismissedAt: null, remainingMs: 0 };
  }

  return {
    isDismissed: true,
    dismissedAt,
    remainingMs: READER_ACTIVITY_DISMISS_DURATION_MS - elapsed,
  };
}

export function saveReaderActivityDismissal(
  now: number = Date.now(),
  storage?: StorageLike | null
): ReaderActivityVisibilityState {
  const store = getSafeBrowserStorage(storage);
  safeStorageRemove(LEGACY_READER_ACTIVITY_CLOSED_KEY, store);
  safeStorageSet(
    READER_ACTIVITY_DISMISSED_KEY,
    JSON.stringify({ dismissedAt: now }),
    store
  );
  return {
    isDismissed: true,
    dismissedAt: now,
    remainingMs: READER_ACTIVITY_DISMISS_DURATION_MS,
  };
}

export function clearReaderActivityDismissal(storage?: StorageLike | null): void {
  const store = getSafeBrowserStorage(storage);
  safeStorageRemove(LEGACY_READER_ACTIVITY_CLOSED_KEY, store);
  safeStorageRemove(READER_ACTIVITY_DISMISSED_KEY, store);
}
