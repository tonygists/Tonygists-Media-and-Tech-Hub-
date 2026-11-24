/**
 * Cryptographic Firebase ID Token Verifier & Role Resolver
 *
 * Uses Web Crypto API (RSASSA-PKCS1-v1_5 / SHA-256) so it runs natively across:
 * - Node.js 18+ / 20+ / 22+ (Express server.ts & tests)
 * - Cloudflare Workers (worker.ts)
 * - Cloudflare Pages Functions (functions/api/[[catchall]].ts)
 *
 * Strictly rejects unverified tokens, forged JWT signatures, unverified emails,
 * expired tokens, wrong project audiences, and raw spoofable X-Admin-Email headers.
 */

export const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
export const SUPER_ADMIN_EMAIL = 'tonygists@gmail.com';
export const OFFICIAL_ADMIN_EMAILS = new Set<string>([
  'tonygists@gmail.com',
  'tonygiststv@gmail.com',
  'tonygists@tonygists.name.ng',
  'tonygiststv@tonygistsmail.name.ng',
]);

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseToken {
  valid: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  signInProvider?: string;
  claims?: Record<string, any>;
  error?: string;
  code?: string;
}

export interface AdminAuthorizationResult {
  isAdmin: boolean;
  isSuperAdmin: boolean;
  role: 'super_admin' | 'admin' | 'user' | 'anonymous';
  actor: string;
  uid?: string;
  authMethod?: 'firebase_jwt' | 'api_key' | 'internal_continuation';
  reason?: string;
  code?: string;
}

interface JwkCacheEntry {
  keys: Map<string, CryptoKey>;
  expiresAtMs: number;
}

let cachedJwks: JwkCacheEntry | null = null;

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(padded, 'base64'));
  }
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let base64: string;
  if (typeof Buffer !== 'undefined') {
    base64 = Buffer.from(bytes).toString('base64');
  } else {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    base64 = btoa(binary);
  }
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64UrlJson<T = Record<string, any>>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    const av = i < ab.length ? ab[i] : 0;
    const bv = i < bb.length ? bb[i] : 0;
    diff |= av ^ bv;
  }
  return diff === 0;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 3600;
  return Number.isFinite(parsed) && parsed > 60 ? parsed : 300;
}

async function fetchFirebasePublicKey(kid: string, forceRefresh: boolean = false): Promise<CryptoKey | null> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAtMs) {
    const existing = cachedJwks.keys.get(kid);
    if (existing) return existing;
  }

  let res: Response;
  try {
    res = await fetch(FIREBASE_JWKS_URL, {
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const staleKey = cachedJwks?.keys.get(kid) || null;
    if (staleKey) return staleKey;
    throw err;
  }
  if (!res.ok) {
    const staleKey = cachedJwks?.keys.get(kid) || null;
    if (staleKey) return staleKey;
    throw new Error(`Unable to fetch Firebase public keys (HTTP ${res.status})`);
  }
  const body = (await res.json()) as { keys?: Array<JsonWebKey & { kid?: string; alg?: string }> };
  if (!body || !Array.isArray(body.keys)) {
    throw new Error('Malformed Firebase JWKS response');
  }

  const keyMap = new Map<string, CryptoKey>();
  for (const jwk of body.keys) {
    if (!jwk || !jwk.kid) continue;
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      keyMap.set(jwk.kid, cryptoKey);
    } catch {
      // Skip non-RSA or unsupported keys
    }
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedJwks = {
    keys: keyMap,
    expiresAtMs: now + maxAgeSec * 1000,
  };

  return keyMap.get(kid) || null;
}

export function clearFirebaseJwksCacheForTests(): void {
  cachedJwks = null;
}

export function resolveAdminRoleForEmail(
  email?: string | null,
  extraAdminEmails?: string | string[]
): 'super_admin' | 'admin' | 'user' {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return 'user';
  if (clean === SUPER_ADMIN_EMAIL) return 'super_admin';
  if (OFFICIAL_ADMIN_EMAILS.has(clean)) return 'admin';

  if (extraAdminEmails) {
    const extraList = Array.isArray(extraAdminEmails)
      ? extraAdminEmails
      : String(extraAdminEmails)
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
    if (extraList.includes(clean)) return 'admin';
  }
  return 'user';
}

export async function verifyFirebaseIdTokenWeb(
  idToken: string,
  expectedProjectId: string = FIREBASE_PROJECT_ID
): Promise<VerifiedFirebaseToken> {
  if (!idToken || typeof idToken !== 'string') {
    return { valid: false, error: 'Missing bearer token', code: 'AUTH_MISSING_TOKEN' };
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'Malformed JWT token', code: 'AUTH_INVALID_TOKEN' };
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<Record<string, any>>(payloadB64);

  if (!header || !payload) {
    return { valid: false, error: 'Invalid JWT encoding', code: 'AUTH_INVALID_TOKEN' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    return { valid: false, error: 'Unsupported JWT algorithm or missing key id', code: 'AUTH_INVALID_TOKEN' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const skewSec = 300;
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (payload.aud !== expectedProjectId) {
    return { valid: false, error: 'Invalid token audience', code: 'AUTH_PROJECT_MISMATCH' };
  }
  if (payload.iss !== expectedIssuer) {
    return { valid: false, error: 'Invalid token issuer', code: 'AUTH_PROJECT_MISMATCH' };
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    return { valid: false, error: 'Invalid token subject', code: 'AUTH_INVALID_TOKEN' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - skewSec) {
    return { valid: false, error: 'Token expired', code: 'AUTH_TOKEN_EXPIRED' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + skewSec) {
    return { valid: false, error: 'Token issued in the future', code: 'AUTH_INVALID_TOKEN' };
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + skewSec) {
    return { valid: false, error: 'Invalid token auth_time', code: 'AUTH_INVALID_TOKEN' };
  }

  try {
    let publicKey = await fetchFirebasePublicKey(header.kid, false);
    if (!publicKey) {
      publicKey = await fetchFirebasePublicKey(header.kid, true);
    }
    if (!publicKey) {
      return { valid: false, error: 'Signing key not found in Firebase JWKS', code: 'AUTH_INVALID_TOKEN' };
    }

    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToUint8Array(sigB64);

    const verified = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      publicKey,
      signature,
      signingInput
    );

    if (!verified) {
      return { valid: false, error: 'Invalid Firebase token signature', code: 'AUTH_INVALID_TOKEN' };
    }

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const emailVerified = payload.email_verified === true;
    const signInProvider = typeof payload.firebase?.sign_in_provider === 'string'
      ? payload.firebase.sign_in_provider
      : undefined;

    return {
      valid: true,
      uid: payload.sub,
      email,
      emailVerified,
      signInProvider,
      claims: payload,
    };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Token cryptographic verification failed', code: 'AUTH_INVALID_TOKEN' };
  }
}

export function deriveContinuationSecret(env?: { INTERNAL_CONTINUATION_SECRET?: string } | null): string {
  if (!env || typeof env !== 'object') return '';
  return String(env.INTERNAL_CONTINUATION_SECRET || '').trim();
}

export function logAdminAuthFailureSafe(
  runtime: string,
  method: string,
  path: string,
  authResult: AdminAuthorizationResult,
  extra: Record<string, unknown> = {}
): void {
  const safeActor = authResult.actor ? authResult.actor : 'anonymous';
  console.warn(
    `[Admin Auth Denied] [${runtime}] ${method} ${path} | actor=${safeActor} | role=${authResult.role} | reason=${authResult.reason || 'Unauthorized'}`,
    extra
  );
}

export async function signContinuationTokenWeb(
  secret: string,
  path: string,
  timestampMs: number = Date.now()
): Promise<string> {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) return '';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${timestampMs}:${path}`;
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return `${timestampMs}.${uint8ArrayToBase64Url(sig)}`;
}

export async function verifyContinuationTokenWeb(
  token: string,
  secret: string,
  path: string,
  maxAgeMs: number = 5 * 60 * 1000
): Promise<boolean> {
  const cleanSecret = String(secret || '').trim();
  const cleanToken = String(token || '').trim();
  if (!cleanSecret || !cleanToken) return false;
  const dotIdx = cleanToken.indexOf('.');
  if (dotIdx <= 0) return false;

  const tsStr = cleanToken.slice(0, dotIdx);
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > maxAgeMs) {
    return false;
  }

  const expected = await signContinuationTokenWeb(cleanSecret, path, ts);
  return Boolean(expected) && timingSafeEqualStrings(cleanToken, expected);
}

export interface AdminAuthEnvConfig {
  configuredApiKey?: string;
  extraAdminEmail?: string;
  projectId?: string;
  continuationSecret?: string;
  requestPath?: string;
}

/**
 * Authorizes an incoming HTTP request across Express, Cloudflare Workers, and Pages Functions.
 *
 * Rules:
 * 1. If the server/Worker environment explicitly sets APPSTORE_SYNC_API_KEY (non-empty),
 *    an exact constant-time match against X-AppStore-API-Key / x-api-key / Bearer <key>
 *    authorizes server-to-server tools & test harnesses (NO hardcoded fallback secret!).
 * 2. Otherwise, requires a cryptographically verified Firebase ID token (`Authorization: Bearer <jwt>`)
 *    with `email_verified === true` and an email on the official admin allowlist.
 *    `tonygists@gmail.com` resolves to `super_admin`.
 * 3. NEVER authorizes raw `X-Admin-Email`, request body `adminEmail`, or unsigned/unverified JWT payloads.
 */
export async function authorizeAdminRequestWeb(
  getHeader: (name: string) => string | undefined | null,
  config: AdminAuthEnvConfig = {}
): Promise<AdminAuthorizationResult> {
  const configuredKey = String(config.configuredApiKey || '').trim();
  const apiKeyHeader = String(
    getHeader('x-appstore-api-key') || getHeader('x-api-key') || ''
  ).trim();

  if (configuredKey && apiKeyHeader && timingSafeEqualStrings(apiKeyHeader, configuredKey)) {
    const claimedEmail = String(getHeader('x-admin-email') || '').trim().toLowerCase();
    return {
      isAdmin: true,
      isSuperAdmin: true,
      role: 'super_admin',
      actor: claimedEmail || 'api_key_admin',
      authMethod: 'api_key',
    };
  }

  const continuationHeader = String(getHeader('x-internal-continuation') || '').trim();
  const continuationSecret = String(config.continuationSecret || '').trim();
  if (
    continuationHeader &&
    continuationSecret &&
    config.requestPath &&
    config.requestPath.endsWith('/continue')
  ) {
    const validCont = await verifyContinuationTokenWeb(
      continuationHeader,
      continuationSecret,
      config.requestPath
    );
    if (validCont) {
      return {
        isAdmin: true,
        isSuperAdmin: false,
        role: 'admin',
        actor: 'internal_continuation',
        authMethod: 'internal_continuation',
      };
    }
  }

  const authHeader = String(getHeader('authorization') || '').trim();
  const bearerMatch = /^bearer\s+(.+)$/i.exec(authHeader);
  if (bearerMatch) {
    const token = bearerMatch[1].trim();
    if (!token) {
      return {
        isAdmin: false,
        isSuperAdmin: false,
        role: 'anonymous',
        actor: '',
        reason: 'Empty Bearer token',
        code: 'AUTH_MISSING_TOKEN',
      };
    }

    if (configuredKey && timingSafeEqualStrings(token, configuredKey)) {
      return {
        isAdmin: true,
        isSuperAdmin: true,
        role: 'super_admin',
        actor: 'bearer_api_key_admin',
        authMethod: 'api_key',
      };
    }

    const verification = await verifyFirebaseIdTokenWeb(
      token,
      config.projectId || FIREBASE_PROJECT_ID
    );
    if (!verification.valid) {
      return {
        isAdmin: false,
        isSuperAdmin: false,
        role: 'anonymous',
        actor: '',
        reason: verification.error || 'Invalid authentication token',
        code: verification.code || 'AUTH_INVALID_TOKEN',
      };
    }

    const verifiedEmail = String(verification.email || '').trim().toLowerCase();
    if (!verifiedEmail || !verification.emailVerified) {
      return {
        isAdmin: false,
        isSuperAdmin: false,
        role: 'user',
        actor: verifiedEmail,
        uid: verification.uid,
        reason: 'Verified email required for administrator access',
        code: 'AUTH_EMAIL_UNVERIFIED',
      };
    }

    const claims = verification.claims || {};
    const allowlistRole = resolveAdminRoleForEmail(verifiedEmail, config.extraAdminEmail);
    const claimRole: 'super_admin' | 'admin' | 'user' =
      claims.role === 'super_admin' || claims.superAdmin === true || claims.super_admin === true
        ? 'super_admin'
        : (claims.admin === true || claims.role === 'admin' ? 'admin' : 'user');

    const effectiveRole: 'super_admin' | 'admin' | 'user' =
      allowlistRole === 'super_admin' || claimRole === 'super_admin'
        ? 'super_admin'
        : (allowlistRole === 'admin' || claimRole === 'admin' ? 'admin' : 'user');

    if (effectiveRole === 'super_admin' || effectiveRole === 'admin') {
      return {
        isAdmin: true,
        isSuperAdmin: effectiveRole === 'super_admin',
        role: effectiveRole,
        actor: verifiedEmail,
        uid: verification.uid,
        authMethod: 'firebase_jwt',
      };
    }

    return {
      isAdmin: false,
      isSuperAdmin: false,
      role: 'user',
      actor: verifiedEmail,
      uid: verification.uid,
      reason: 'Authenticated account is not an authorized administrator',
      code: 'AUTH_NOT_ADMIN',
    };
  }

  return {
    isAdmin: false,
    isSuperAdmin: false,
    role: 'anonymous',
    actor: '',
    reason: 'Missing authentication token',
    code: 'AUTH_MISSING_TOKEN',
  };
}
