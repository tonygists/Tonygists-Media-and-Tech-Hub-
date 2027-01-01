/**
 * TonyGists Media & Tech Hub - Authentication Redirect & Draft Management
 * 
 * Provides robust preservation of post URLs, navigation state, and comment drafts
 * during Google Sign-In authentication flows.
 */

export interface AuthReturnState {
  tab?: string;
  postId?: string | null;
  itemId?: string | null;
  url?: string;
  timestamp?: number;
}

const STORAGE_KEY_RETURN_URL = 'tonygists_auth_return_url';
const STORAGE_KEY_RETURN_STATE = 'tonygists_auth_return_state';
const DRAFT_PREFIX = 'tonygists_comment_draft_';
const RETURN_STATE_MAX_AGE_MS = 15 * 60 * 1000;

/**
 * Checks whether a pathname belongs to a protected admin route (/admin, /admin/*, /dashboard, /dashboard/*).
 */
export function isProtectedAdminPath(pathname?: string | null): boolean {
  if (!pathname || typeof pathname !== 'string') return false;
  const clean = pathname.split('?')[0].split('#')[0].toLowerCase();
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/dashboard' ||
    clean.startsWith('/dashboard/')
  );
}

/**
 * Validates that a path/URL is a safe internal TonyGists route.
 * Prevents open redirects and external script injections.
 */
export function sanitizeInternalRoute(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Handle absolute URL if it belongs to the current origin
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
        return parsed.pathname + parsed.search + parsed.hash;
      }
      // If same host or tonygists domain
      if (parsed.hostname === 'tonygists.name.ng' || parsed.hostname === 'www.tonygists.name.ng') {
        return parsed.pathname + parsed.search + parsed.hash;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Reject protocol-relative or dangerous schemes
  if (trimmed.startsWith('//') || trimmed.startsWith('\\\\')) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;

  // Must start with a single slash
  if (trimmed.startsWith('/')) {
    return trimmed;
  }

  return `/${trimmed}`;
}

/**
 * Stores the current route, post ID, tab, and exact URL before triggering Google sign-in.
 * Saves to both sessionStorage and localStorage as a safeguard for mobile browser storage partitioning.
 */
export function saveAuthReturnState(state?: {
  tab?: string;
  postId?: string | null;
  itemId?: string | null;
  url?: string;
}): void {
  if (typeof window === 'undefined') return;

  try {
    // Read any existing state to preserve existing intentions (e.g. admin dashboard)
    let existingState: AuthReturnState | null = null;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY_RETURN_STATE) || localStorage.getItem(STORAGE_KEY_RETURN_STATE);
      if (raw) existingState = JSON.parse(raw);
    } catch {}

    const currentPathname = window.location.pathname;
    const currentSearch = window.location.search;
    const currentHash = window.location.hash;
    const defaultUrl = currentPathname + currentSearch + currentHash;

    const targetUrl = sanitizeInternalRoute(state?.url || existingState?.url || defaultUrl) || '/';
    const targetTab =
      state?.tab ||
      existingState?.tab ||
      (isProtectedAdminPath(targetUrl) ? 'dashboard' : 'home');

    const returnState: AuthReturnState = {
      tab: targetTab,
      postId: state?.postId !== undefined ? state.postId : (existingState?.postId || null),
      itemId: state?.itemId !== undefined ? state.itemId : (existingState?.itemId || null),
      url: targetUrl,
      timestamp: Date.now()
    };

    const stateJson = JSON.stringify(returnState);
    if (window.sessionStorage) {
      sessionStorage.setItem(STORAGE_KEY_RETURN_URL, targetUrl);
      sessionStorage.setItem(STORAGE_KEY_RETURN_STATE, stateJson);
    }
    if (window.localStorage) {
      localStorage.setItem(STORAGE_KEY_RETURN_URL, targetUrl);
      localStorage.setItem(STORAGE_KEY_RETURN_STATE, stateJson);
    }
  } catch (err) {
    console.warn('[AuthRedirect] Could not save return state:', err);
  }
}

/**
 * Retrieves and clears the stored return state after successful authentication.
 * Checks both sessionStorage and localStorage for maximum resilience on mobile devices.
 */
export function getAndClearAuthReturnState(): AuthReturnState | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawState = (window.sessionStorage && sessionStorage.getItem(STORAGE_KEY_RETURN_STATE)) ||
                     (window.localStorage && localStorage.getItem(STORAGE_KEY_RETURN_STATE));
    const rawUrl = (window.sessionStorage && sessionStorage.getItem(STORAGE_KEY_RETURN_URL)) ||
                   (window.localStorage && localStorage.getItem(STORAGE_KEY_RETURN_URL));

    // Clear temporary storage across both storages
    try {
      sessionStorage.removeItem(STORAGE_KEY_RETURN_STATE);
      sessionStorage.removeItem(STORAGE_KEY_RETURN_URL);
    } catch {}
    try {
      localStorage.removeItem(STORAGE_KEY_RETURN_STATE);
      localStorage.removeItem(STORAGE_KEY_RETURN_URL);
    } catch {}

    let parsedState: AuthReturnState | null = null;
    if (rawState) {
      try {
        parsedState = JSON.parse(rawState);
      } catch {
        parsedState = null;
      }
    }

    if (parsedState?.timestamp && Date.now() - parsedState.timestamp > RETURN_STATE_MAX_AGE_MS) {
      return null;
    }

    const safeUrl = sanitizeInternalRoute(parsedState?.url || rawUrl);
    if (!safeUrl && !parsedState) return null;

    return {
      tab:
        parsedState?.tab ||
        (safeUrl && isProtectedAdminPath(safeUrl)
          ? 'dashboard'
          : safeUrl?.startsWith('/blog')
            ? 'blog'
            : undefined),
      postId: parsedState?.postId || null,
      itemId: parsedState?.itemId || null,
      url: safeUrl || undefined,
      timestamp: parsedState?.timestamp
    };
  } catch (err) {
    console.warn('[AuthRedirect] Error retrieving return state:', err);
    return null;
  }
}

/**
 * Normalizes a post identifier or slug for drafting key storage.
 */
function normalizeDraftKey(postIdOrSlug: string): string {
  if (!postIdOrSlug) return 'general';
  return postIdOrSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

/**
 * Saves an unsubmitted comment draft to sessionStorage scoped to a specific blog post.
 */
export function saveCommentDraft(postIdOrSlug: string, content: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const key = `${DRAFT_PREFIX}${normalizeDraftKey(postIdOrSlug)}`;
    if (content && content.trim()) {
      sessionStorage.setItem(key, content);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch (err) {
    console.warn('[CommentDraft] Could not save draft:', err);
  }
}

/**
 * Retrieves any saved comment draft for a specific blog post.
 */
export function getCommentDraft(postIdOrSlug: string): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '';
  try {
    const key = `${DRAFT_PREFIX}${normalizeDraftKey(postIdOrSlug)}`;
    return sessionStorage.getItem(key) || '';
  } catch (err) {
    console.warn('[CommentDraft] Could not retrieve draft:', err);
    return '';
  }
}

/**
 * Clears the saved comment draft for a specific blog post upon successful submission.
 */
export function clearCommentDraft(postIdOrSlug: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const key = `${DRAFT_PREFIX}${normalizeDraftKey(postIdOrSlug)}`;
    sessionStorage.removeItem(key);
  } catch (err) {
    console.warn('[CommentDraft] Could not clear draft:', err);
  }
}
