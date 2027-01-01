import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth,
  initializeAuth,
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  updateProfile,
  signOut,
  setPersistence,
  onAuthStateChanged,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  Auth,
  User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Dynamically resolves Firebase Auth configuration.
 * When running in production on tonygists.name.ng or www.tonygists.name.ng,
 * routes auth through the first-party custom domain to eliminate cross-origin
 * storage partitioning and "missing initial state" errors on mobile devices.
 */
function getEffectiveFirebaseConfig() {
  const base = { ...firebaseConfig };
  const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
  if (env.VITE_FIREBASE_PROJECT_ID) {
    base.projectId = String(env.VITE_FIREBASE_PROJECT_ID).trim();
  }
  if (env.VITE_FIREBASE_API_KEY) {
    base.apiKey = String(env.VITE_FIREBASE_API_KEY).trim();
  }
  if (env.VITE_FIREBASE_APP_ID) {
    base.appId = String(env.VITE_FIREBASE_APP_ID).trim();
  }
  // Always use official Firebase project authDomain unless explicitly overridden
  base.authDomain = env.VITE_FIREBASE_AUTH_DOMAIN
    ? String(env.VITE_FIREBASE_AUTH_DOMAIN).trim()
    : `${base.projectId}.firebaseapp.com`;
  return base;
}

// Initialize Firebase App once (safe across module re-evaluation / HMR)
const effectiveConfig = getEffectiveFirebaseConfig();
const app = getApps().length > 0 ? getApp() : initializeApp(effectiveConfig);

// Initialize Firebase Auth once with durable IndexedDB + localStorage persistence
function initPersistentAuth(): Auth {
  if (typeof window !== 'undefined') {
    try {
      return initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      // Already initialized on this app instance (e.g. HMR or secondary import)
      return getAuth(app);
    }
  }
  return getAuth(app);
}

export const auth = initPersistentAuth();

// Initialize Firestore bound to the provisioned named databaseId
export const db = getFirestore(app, (effectiveConfig as any).firestoreDatabaseId || '(default)');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'site_settings', 'global'));
    return true;
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.warn('Firestore client appears offline.');
      return false;
    }
    return false;
  }
}

// Cached persistence promise so sign-in flows always wait for durable storage setup
let persistencePromise: Promise<void> | null = null;

/**
 * Ensures Firebase Auth persistence is configured (IndexedDB preferred,
 * falling back to localStorage, then sessionStorage only if persistent storage is blocked).
 */
export function ensureAuthPersistence(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (!persistencePromise) {
    persistencePromise = (async () => {
      try {
        await setPersistence(auth, indexedDBLocalPersistence);
        return;
      } catch (idbErr) {
        console.warn("[Firebase Auth] IndexedDB persistence unavailable, falling back to localStorage:", idbErr);
      }
      try {
        await setPersistence(auth, browserLocalPersistence);
        return;
      } catch (localErr) {
        console.warn("[Firebase Auth] localStorage persistence unavailable, falling back to sessionStorage:", localErr);
      }
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch (sessionErr) {
        console.warn("[Firebase Auth Persistence Warning]:", sessionErr);
      }
    })();
  }
  return persistencePromise;
}

/**
 * Waits for Firebase Auth to finish restoring any persisted session from storage.
 */
export async function waitForAuthInit(): Promise<User | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (typeof (auth as any).authStateReady === 'function') {
      await (auth as any).authStateReady();
      return auth.currentUser;
    }
  } catch (err) {
    console.warn("[Firebase Auth] authStateReady notice:", err);
  }
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      unsubscribe();
      resolve(currentUser);
    });
  });
}

// Kick off persistence verification eagerly on client load
if (typeof window !== 'undefined') {
  ensureAuthPersistence().catch(() => {});
}

// Google Sign-In Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account' // Always prompt the user to match account selection
});

// Admin Email Addresses Definition (Official Super Admin and alternate admin emails)
export const SUPER_ADMIN_EMAIL = 'tonygists@gmail.com';
export const ADMIN_EMAIL = 'tonygists@gmail.com';
export const ADMIN_EMAILS = ['tonygists@gmail.com', 'tonygiststv@gmail.com'];

/**
 * Checks whether the signed-in user is the official Super Administrator (tonygists@gmail.com).
 */
export function isUserSuperAdmin(user: User | null): boolean {
  if (!user || !user.email) return false;
  return user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL;
}

/**
 * Checks if a given user has global administrative permissions.
 * @param user Firebase user object or null
 */
export function isUserAdmin(user: User | null): boolean {
  if (!user) return false;
  return user.email ? ADMIN_EMAILS.includes(user.email.toLowerCase().trim()) : false;
}

/**
 * Resolves the authoritative role for an authenticated Firebase user.
 */
export function getUserRole(user: User | null): 'super_admin' | 'admin' | 'user' {
  if (isUserSuperAdmin(user)) return 'super_admin';
  if (isUserAdmin(user)) return 'admin';
  return 'user';
}

/**
 * Inspects both email allowlist and Firebase Auth ID token custom claims
 * (`super_admin`, `admin`, `role`) for frontend UI state consistency.
 */
export async function isUserAuthorizedAdminWithClaims(
  user: User | null
): Promise<{ isAdmin: boolean; isSuperAdmin: boolean; role: 'super_admin' | 'admin' | 'user' }> {
  if (!user) return { isAdmin: false, isSuperAdmin: false, role: 'user' };
  const baseRole = getUserRole(user);
  if (baseRole === 'super_admin') {
    return { isAdmin: true, isSuperAdmin: true, role: 'super_admin' };
  }
  try {
    const tokenResult = await user.getIdTokenResult();
    const claims = tokenResult?.claims || {};
    const claimRole = typeof claims.role === 'string' ? claims.role.toLowerCase().trim() : '';
    if (claims.super_admin === true || claimRole === 'super_admin') {
      return { isAdmin: true, isSuperAdmin: true, role: 'super_admin' };
    }
    if (baseRole === 'admin' || claims.admin === true || claimRole === 'admin') {
      return { isAdmin: true, isSuperAdmin: false, role: 'admin' };
    }
  } catch {
    // Fallback to email allowlist role if token claims fetch fails
  }
  return {
    isAdmin: baseRole === 'admin',
    isSuperAdmin: false,
    role: baseRole,
  };
}

/**
 * Detects if the app is running in an embedded iframe (which can restrict popup cross-origin cookies).
 */
export function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && (window.self !== window.top || window.location !== window.parent.location);
  } catch {
    // If accessing parent/top throws a cross-origin SecurityError, it is definitively inside an iframe
    return true;
  }
}

/**
 * Detects if the current user agent is a mobile or touch device.
 */
export function isMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isTouchDevice = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  return isMobileUa || (isTouchDevice && window.innerWidth <= 820);
}

/**
 * Helper to execute google authentications with robust iframe & mobile protection.
 * On standalone mobile devices, gracefully delegates to redirect.
 * Inside embedded iframes, strictly prevents iframe redirects that cause Google 403 errors.
 */
export async function loginWithGoogle(preferRedirectOnMobile: boolean = true): Promise<User | null> {
  await ensureAuthPersistence();
  const inIframe = isInsideIframe();
  const onMobile = isMobileBrowser();

  // If running inside an iframe (such as AI Studio preview or sandboxed iframe):
  // Google OAuth strictly forbids redirection within an iframe (HTTP 403 access_denied / X-Frame-Options: DENY).
  // Therefore, NEVER execute signInWithRedirect inside an iframe!
  if (inIframe) {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (popupError: any) {
      const code = popupError?.code || '';
      console.warn("Iframe popup sign-in attempt notice:", code, popupError?.message);
      // Do NOT fall back to signInWithRedirect in an iframe!
      const err = new Error(
        "Google Sign-In is blocked inside the embedded preview iframe (Google Error 403: disallowed_useragent / access denied). Please open the production website directly in Chrome or another supported browser at https://tonygists.name.ng"
      );
      (err as any).code = 'auth/iframe-oauth-restricted';
      (err as any).originalError = popupError;
      throw err;
    }
  }

  // Outside an iframe (direct standalone browser on https://tonygists.name.ng):
  // For mobile devices, use signInWithRedirect() for smooth full-screen account selection
  if (preferRedirectOnMobile && onMobile) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }

  // For desktop browsers, use signInWithPopup() with fallback to redirect
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error: any) {
    const code = error?.code || '';
    if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
      console.warn("Popup blocked by browser, falling back to redirect flow:", error);
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    console.warn("Google Auth popup exception:", code || error?.message || error);
    throw error;
  }
}

/**
 * Execute Google Authentication via redirect (for standalone mobile devices).
 * Blocks redirect if inside an iframe to prevent Google 403 errors.
 */
export async function loginWithGoogleRedirect(): Promise<void> {
  if (isInsideIframe()) {
    const err = new Error(
      "Google Sign-In redirect cannot be launched inside an embedded iframe (Google Error 403). Please open the website directly at https://tonygists.name.ng"
    );
    (err as any).code = 'auth/iframe-oauth-restricted';
    throw err;
  }
  try {
    await ensureAuthPersistence();
    await signInWithRedirect(auth, googleProvider);
  } catch (error) {
    console.error("Google Auth Redirect Exception:", error);
    throw error;
  }
}

// Cached redirect promise to prevent duplicate consumption of getRedirectResult
let redirectResultPromise: Promise<User | null> | null = null;

/**
 * Checks for pending redirect authentication results on application mount.
 */
export async function checkRedirectLoginResult(): Promise<User | null> {
  if (isInsideIframe()) {
    return null;
  }
  if (!redirectResultPromise) {
    redirectResultPromise = (async () => {
      try {
        await ensureAuthPersistence();
        const result = await getRedirectResult(auth);
        if (result && result.user) {
          return result.user;
        }
        return null;
      } catch (error) {
        console.warn("Redirect result resolution notice:", error);
        return null;
      }
    })();
  }
  return redirectResultPromise;
}

/**
 * Helper to sign in with standard email and password.
 */
export async function loginWithEmail(email: string, pass: string): Promise<User> {
  try {
    await ensureAuthPersistence();
    const res = await signInWithEmailAndPassword(auth, email.trim(), pass);
    return res.user;
  } catch (error) {
    console.warn("Email Auth Sign In Error:", error);
    throw error;
  }
}

/**
 * Helper to create a new user account with email and password.
 */
export async function registerWithEmail(email: string, pass: string, displayName?: string): Promise<User> {
  try {
    await ensureAuthPersistence();
    const res = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (displayName && res.user) {
      try {
        await updateProfile(res.user, { displayName });
      } catch (profileErr) {
        console.warn("Profile name update notice:", profileErr);
      }
    }
    return res.user;
  } catch (error) {
    console.warn("Email Auth Registration Error:", error);
    throw error;
  }
}

/**
 * Helper to quickly sign out active accounts.
 */
export async function logoutUser(): Promise<void> {
  try {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem('tg_admin_email');
      }
    } catch {}
    await signOut(auth);
  } catch (error) {
    console.error("Auth Sign Out Error:", error);
    throw error;
  }
}

