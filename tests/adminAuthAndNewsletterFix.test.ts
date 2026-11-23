/**
 * Verification Test Suite for:
 *   Part 1: Official Super Administrator (`tonygists@gmail.com`) & Cryptographic RS256 Firebase Auth
 *   Part 2: AI Blog Automation Studio End-to-End Auth & Draft/Publish/Category Workflows (Worker + Pages)
 *   Part 3: Newsletter Broadcast Specific Email Address Crash Fix, Validation & Targeted Dispatch
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import {
  SUPER_ADMIN_EMAIL,
  clearFirebaseJwksCacheForTests,
  verifyFirebaseIdTokenWeb,
  authorizeAdminRequestWeb,
  deriveContinuationSecret,
  resolveAdminRoleForEmail,
  signContinuationTokenWeb,
} from '../src/lib/firebaseTokenVerifier';
import { parseSpecificEmailList } from '../src/lib/newsletterHelpers';
import { getExistingPostSlugsAndTitles } from '../blogGenerationQueue';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-rsa-key-2026';

// Generate ephemeral RSA-2048 keypair for authentic RS256 Firebase JWT signing & verification
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = publicKey.export({ format: 'jwk' }) as Record<string, any>;
publicJwk.kid = TEST_KID;
publicJwk.use = 'sig';
publicJwk.alg = 'RS256';

function b64UrlJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signFirebaseJwt(
  claims: Record<string, any>,
  headerOverrides: Record<string, any> = {},
  signingKey: crypto.KeyObject = privateKey
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'RS256',
    kid: TEST_KID,
    typ: 'JWT',
    ...headerOverrides,
  };
  const payload = {
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    aud: FIREBASE_PROJECT_ID,
    auth_time: nowSec - 60,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    sub: claims.sub || 'uid_default_test',
    user_id: claims.sub || 'uid_default_test',
    ...claims,
  };
  const signingInput = `${b64UrlJson(header)}.${b64UrlJson(payload)}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), signingKey)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${signingInput}.${signature}`;
}

function createInMemoryD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<
    string,
    { id: string; email: string; name: string; data: string; status: string; subscribed_at: string; updated_at: string }
  >();
  const suppressions = new Map<
    string,
    { id: string; email: string; reason: string; source: string; created_at: string; updated_at: string }
  >();
  const newsletterLogs = new Map<string, any>();
  const copyrightRecords = new Map<string, any>();
  const copyrightAuditLogs = new Map<string, any>();
  const blogCategories = new Map<string, any>();
  const blogGenerationJobs = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    subscribers,
    suppressions,
    newsletterLogs,
    copyrightRecords,
    blogCategories,
    blogGenerationJobs,
    prepare(sql: string) {
      let args: any[] = [];
      const stmt = {
        bind(...params: any[]) {
          args = params;
          return stmt;
        },
        async run() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^CREATE TABLE/i.test(norm) || /^CREATE INDEX/i.test(norm)) {
            return { success: true };
          }
          if (/^INSERT INTO documents/i.test(norm) || /^INSERT OR REPLACE INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            docs.set(docKey(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            docs.delete(docKey(String(collection), String(id)));
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(norm) || /^INSERT OR REPLACE INTO subscribers/i.test(norm)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            subscribers.set(String(email).toLowerCase(), {
              id: String(id),
              email: String(email).toLowerCase(),
              name: String(name || ''),
              data: String(data),
              status: String(status),
              subscribed_at: String(subscribed_at),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^INSERT INTO suppression_registry/i.test(norm)) {
            const [id, email, reason, source, created_at, updated_at] = args;
            suppressions.set(String(email).toLowerCase(), {
              id: String(id),
              email: String(email).toLowerCase(),
              reason: String(reason),
              source: String(source),
              created_at: String(created_at),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^INSERT INTO newsletter_logs/i.test(norm)) {
            const [id, recipient, subject, status, data, created_at] = args;
            newsletterLogs.set(String(id), { id, recipient, subject, status, data, created_at });
            return { success: true };
          }
          if (/^INSERT INTO copyright_records/i.test(norm) || /^INSERT OR REPLACE INTO copyright_records/i.test(norm)) {
            const [id] = args;
            copyrightRecords.set(String(id), { id: String(id), rawArgs: args });
            return { success: true };
          }
          if (/^INSERT INTO copyright_audit_logs/i.test(norm)) {
            const [id] = args;
            copyrightAuditLogs.set(String(id), { id: String(id), rawArgs: args });
            return { success: true };
          }
          if (/^INSERT (OR IGNORE )?INTO blog_categories/i.test(norm)) {
            const [id, name, slug, description, keywords, color, is_default, post_count, created_at, updated_at] = args;
            const nameKey = String(name).toLowerCase();
            if (/OR IGNORE/i.test(norm) && blogCategories.has(nameKey)) {
              return { success: true };
            }
            const existing = blogCategories.get(nameKey);
            blogCategories.set(nameKey, {
              id: existing?.id || String(id),
              name: String(name),
              slug: String(slug),
              description: String(description || ''),
              keywords: String(keywords || '[]'),
              color: String(color || 'indigo'),
              is_default: Number(is_default || 0),
              post_count: Number(post_count || 0),
              created_at: existing?.created_at || String(created_at || new Date().toISOString()),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^INSERT INTO blog_generation_jobs/i.test(norm)) {
            const [job_id, status, total, completed, failed, settings, data, start_time, updated_time, end_time] = args;
            blogGenerationJobs.set(String(job_id), {
              job_id: String(job_id),
              status: String(status),
              total: Number(total || 0),
              completed: Number(completed || 0),
              failed: Number(failed || 0),
              settings: String(settings || '{}'),
              data: String(data || '{}'),
              start_time: String(start_time || new Date().toISOString()),
              updated_time: String(updated_time || new Date().toISOString()),
              end_time: end_time ? String(end_time) : null,
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            const row = docs.get(docKey(String(collection), String(id)));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT id FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            const row = docs.get(docKey(String(collection), String(id)));
            return row ? { id: row.id } : null;
          }
          if (/^SELECT \* FROM suppression_registry WHERE email = \?/i.test(norm)) {
            return suppressions.get(String(args[0]).toLowerCase()) || null;
          }
          if (/^SELECT COUNT\(\*\) AS count FROM (\w+)/i.test(norm)) {
            const m = norm.match(/^SELECT COUNT\(\*\) AS count FROM (\w+)/i);
            const table = m?.[1];
            if (table === 'subscribers') return { count: subscribers.size };
            if (table === 'documents') return { count: docs.size };
            return { count: 0 };
          }
          if (/^SELECT (status|data) FROM blog_generation_jobs WHERE job_id = \?/i.test(norm)) {
            const row = blogGenerationJobs.get(String(args[0]));
            if (!row) return null;
            return { status: row.status, data: row.data };
          }
          if (/^SELECT data FROM blog_generation_jobs ORDER BY start_time DESC LIMIT 1/i.test(norm)) {
            const sorted = Array.from(blogGenerationJobs.values()).sort((a, b) =>
              b.start_time.localeCompare(a.start_time)
            );
            return sorted[0] ? { data: sorted[0].data } : null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^SELECT data FROM documents WHERE collection = \? LIMIT \? OFFSET \?/i.test(norm)) {
            const [collection, limit, offset] = args;
            const matched = Array.from(docs.values())
              .filter((r) => r.collection === String(collection))
              .slice(Number(offset || 0), Number(offset || 0) + Number(limit || 1000))
              .map((r) => ({ data: r.data }));
            return { results: matched };
          }
          if (/^SELECT (id,\s*)?data FROM documents WHERE collection = \?/i.test(norm)) {
            const [collection] = args;
            const matched = Array.from(docs.values())
              .filter((r) => r.collection === String(collection))
              .map((r) => ({ id: r.id, data: r.data }));
            return { results: matched };
          }
          if (/^SELECT data FROM blog_generation_jobs ORDER BY start_time DESC/i.test(norm)) {
            const sorted = Array.from(blogGenerationJobs.values())
              .sort((a, b) => b.start_time.localeCompare(a.start_time))
              .map((r) => ({ data: r.data }));
            return { results: sorted };
          }
          if (/FROM subscribers/i.test(norm)) {
            const matched = Array.from(subscribers.values());
            return { results: matched };
          }
          if (/FROM suppression_registry/i.test(norm)) {
            return { results: Array.from(suppressions.values()) };
          }
          if (/FROM blog_categories/i.test(norm)) {
            return {
              results: Array.from(blogCategories.values()).sort((a, b) => a.name.localeCompare(b.name)),
            };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

function seedSubscribers(db: ReturnType<typeof createInMemoryD1>, emails: string[], suppressedEmails: string[] = []) {
  for (let i = 0; i < emails.length; i++) {
    const email = emails[i].toLowerCase();
    const id = `sub_seed_${i + 1}`;
    const isSuppressed = suppressedEmails.includes(email);
    const now = new Date(2026, 1, 1, 0, i).toISOString();
    const rec = {
      id,
      email,
      name: `Reader ${i + 1}`,
      subscribed: !isSuppressed,
      status: isSuppressed ? 'unsubscribed' : 'active',
      subscribedAt: now,
      updatedAt: now,
    };
    db.subscribers.set(email, {
      id,
      email,
      name: rec.name,
      data: JSON.stringify(rec),
      status: rec.status,
      subscribed_at: now,
      updated_at: now,
    });
    db.docs.set(`subscribers::${id}`, {
      collection: 'subscribers',
      id,
      data: JSON.stringify(rec),
      updated_at: now,
    });
    if (isSuppressed) {
      db.suppressions.set(email, {
        id: `supp_${id}`,
        email,
        reason: 'unsubscribed',
        source: 'seed',
        created_at: now,
        updated_at: now,
      });
    }
  }
}

// Replicate exact DashboardView.tsx `specificEmailAnalysis` transform to verify crash-freedom
function computeDashboardSpecificEmailAnalysis(rawInput: string, subscribersList: any) {
  const safeSubscribers = Array.isArray(subscribersList) ? subscribersList : [];
  const suppressedSet = new Set<string>();
  for (const s of safeSubscribers) {
    if (s?.email) {
      const lower = s.email.trim().toLowerCase();
      if (
        s.subscribed === false ||
        s.status === 'unsubscribed' ||
        s.status === 'bounced' ||
        s.status === 'complained'
      ) {
        suppressedSet.add(lower);
      }
    }
  }
  const parsed = parseSpecificEmailList(rawInput || '', suppressedSet);
  return {
    ...parsed,
    totalRawTokens: parsed.rawTokens.length,
    validEmails: parsed.eligible,
    invalidTokens: parsed.invalid,
    duplicateEmails: parsed.duplicates,
    suppressedEmails: parsed.suppressed,
  };
}

async function runSuite() {
  console.log('===================================================================');
  console.log('RUNNING SUPER ADMIN AUTH, AI BLOG STUDIO & SPECIFIC EMAIL TEST SUITE');
  console.log('===================================================================\n');

  const originalFetch = globalThis.fetch;
  const resendDispatches: Array<{ to: string[]; subject: string }> = [];

  globalThis.fetch = async (input: any, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith(FIREBASE_JWKS_URL)) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (url === 'https://api.resend.com/emails') {
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      const toList = Array.isArray(parsedBody.to) ? parsedBody.to : [parsedBody.to];
      resendDispatches.push({ to: toList.filter(Boolean), subject: String(parsedBody.subject || '') });
      return new Response(JSON.stringify({ id: `resend_${resendDispatches.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: `Unexpected test fetch to ${url}` }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  let passed = 0;
  const total = 14;

  try {
    const superAdminToken = signFirebaseJwt({
      email: SUPER_ADMIN_EMAIL,
      email_verified: true,
      sub: 'JgLQSdKwHhcRL3nmXi9sZwhvgNj1',
      name: 'TonyGists Super Admin',
    });
    const secondaryAdminToken = signFirebaseJwt({
      email: 'tonygiststv@gmail.com',
      email_verified: true,
      sub: 'secondary_admin_uid',
    });
    const regularUserToken = signFirebaseJwt({
      email: 'reader@gmail.com',
      email_verified: true,
      sub: 'reader_uid_123',
    });

    // TEST 1: Super Admin verified RS256 token resolves super_admin role
    {
      clearFirebaseJwksCacheForTests();
      const verified = await verifyFirebaseIdTokenWeb(superAdminToken);
      assert.ok(verified, 'Expected RS256 token for tonygists@gmail.com to verify');
      assert.equal(verified.email, 'tonygists@gmail.com');
      assert.equal(verified.emailVerified, true);
      assert.equal(resolveAdminRoleForEmail(verified.email), 'super_admin');

      const req = new Request('https://www.tonygists.name.ng/api/admin/diagnostic', {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const authRes = await authorizeAdminRequestWeb(
        (name) => req.headers.get(name),
        {}
      );
      assert.equal(authRes.isAdmin, true);
      assert.equal(authRes.role, 'super_admin');
      assert.equal(authRes.isSuperAdmin, true);
      assert.equal(authRes.actor, 'tonygists@gmail.com');
      console.log('✅ TEST 1 PASSED: Verified RS256 token for tonygists@gmail.com grants super_admin role.');
      passed++;
    }

    // TEST 2: AI Blog Automation Studio works with verified tonygists@gmail.com token across BOTH Worker & Pages Functions
    {
      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: (p: Promise<any>) => p.catch(() => undefined) };

      for (const target of [
        { name: 'worker.ts', call: (req: Request) => worker.fetch(req, env as any, ctx as any) },
        {
          name: 'functions/api/[[catchall]].ts',
          call: (req: Request) => pagesOnRequest({ request: req, env: env as any, waitUntil: ctx.waitUntil }),
        },
      ]) {
        const genRes = await target.call(
          new Request('https://www.tonygists.name.ng/api/admin/blog/generate-single', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${superAdminToken}`,
            },
            body: JSON.stringify({
              topic: `Cloudflare Edge D1 Benchmarks (${target.name})`,
              saveAsDraft: true,
              autoDetectCategory: true,
              length: 'short',
            }),
          })
        );
        const genBody = (await genRes.json()) as any;
        assert.equal(genRes.status, 200, `${target.name} generate-single failed: ${JSON.stringify(genBody)}`);
        assert.equal(genBody.success, true);
        assert.ok(genBody.post?.id);
        assert.equal(genBody.post.status, 'draft');

        const saveDraftRes = await target.call(
          new Request('https://www.tonygists.name.ng/api/blog/save-post', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${superAdminToken}`,
            },
            body: JSON.stringify({
              ...genBody.post,
              title: `${genBody.post.title} — Edited Draft`,
              status: 'draft',
              published: false,
            }),
          })
        );
        assert.equal(saveDraftRes.status, 200, `${target.name} /api/blog/save-post should return 200`);

        const pubRes = await target.call(
          new Request(`https://www.tonygists.name.ng/api/admin/blog/posts/${encodeURIComponent(genBody.post.id)}/publish`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${superAdminToken}`,
            },
            body: JSON.stringify({}),
          })
        );
        const pubBody = (await pubRes.json()) as any;
        assert.equal(pubRes.status, 200, `${target.name} publish failed: ${JSON.stringify(pubBody)}`);
        assert.equal(pubBody.success, true);
        assert.equal(pubBody.post.status, 'published');
        assert.equal(pubBody.post.published, true);
      }

      console.log(
        '✅ TEST 2 PASSED: AI Blog Studio Generate, Draft Save, and Draft Publish succeed with verified tonygists@gmail.com token on both Worker & Pages.'
      );
      passed++;
    }

    // TEST 3: Spoofed X-Admin-Email without valid token is REJECTED (401)
    {
      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };

      const spoofEndpoints = [
        { method: 'POST', path: '/api/admin/blog/generate-single', body: { topic: 'Bypass' } },
        { method: 'POST', path: '/api/admin/blog/categories', body: { name: 'Hacked' } },
        { method: 'POST', path: '/api/newsletter/send', body: { subject: 'Hi', body: 'Hello' } },
        { method: 'POST', path: '/api/copyright/records', body: { workTitle: 'Forged Record' } },
        { method: 'POST', path: '/api/upload', body: { name: 'x.png', content: 'data:image/png;base64,AA==' } },
      ];

      for (const ep of spoofEndpoints) {
        const wRes = await worker.fetch(
          new Request(`https://www.tonygists.name.ng${ep.path}`, {
            method: ep.method,
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Email': 'tonygists@gmail.com',
              'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026',
            },
            body: JSON.stringify({ ...ep.body, adminEmail: 'tonygists@gmail.com' }),
          }),
          env as any,
          ctx as any
        );
        assert.equal(wRes.status, 401, `Worker ${ep.path} must reject spoofed X-Admin-Email/legacy hardcoded key with 401, got ${wRes.status}`);

        const pRes = await pagesOnRequest({
          request: new Request(`https://www.tonygists.name.ng${ep.path}`, {
            method: ep.method,
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Email': 'tonygists@gmail.com',
              'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026',
            },
            body: JSON.stringify({ ...ep.body, adminEmail: 'tonygists@gmail.com' }),
          }),
          env: env as any,
          waitUntil: ctx.waitUntil,
        });
        assert.equal(pRes.status, 401, `Pages ${ep.path} must reject spoofed X-Admin-Email/legacy hardcoded key with 401, got ${pRes.status}`);
      }

      console.log(
        '✅ TEST 3 PASSED: Spoofed X-Admin-Email & legacy hardcoded key are rejected with 401 across AI Blog Studio, Copyright, Newsletter, and Upload.'
      );
      passed++;
    }

    // TEST 4: Forged JWT, unverified email claim, expired JWT, non-admin JWT rejected; secondary admin gets 403 on Copyright
    {
      const otherKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const forgedJwt = signFirebaseJwt(
        { email: 'tonygists@gmail.com', email_verified: true, sub: 'attacker' },
        {},
        otherKeys.privateKey
      );
      const unverifiedEmailJwt = signFirebaseJwt({
        email: 'tonygists@gmail.com',
        email_verified: false,
        sub: 'unverified_uid',
      });
      const expiredJwt = signFirebaseJwt({
        email: 'tonygists@gmail.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) - 600,
      });
      const algNoneJwt = `${b64UrlJson({ alg: 'none', typ: 'JWT' })}.${b64UrlJson({
        iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
        aud: FIREBASE_PROJECT_ID,
        email: 'tonygists@gmail.com',
        email_verified: true,
        sub: 'none_uid',
        exp: Math.floor(Date.now() / 1000) + 3600,
      })}.`;

      assert.equal((await verifyFirebaseIdTokenWeb(forgedJwt)).valid, false, 'Forged RS256 signature must fail');
      const unverifiedAuth = await authorizeAdminRequestWeb(
        (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${unverifiedEmailJwt}` : null),
        {}
      );
      assert.equal(unverifiedAuth.isAdmin, false, 'email_verified=false must be denied admin authorization');
      assert.equal((await verifyFirebaseIdTokenWeb(expiredJwt)).valid, false, 'Expired JWT must fail');
      assert.equal((await verifyFirebaseIdTokenWeb(algNoneJwt)).valid, false, 'alg=none unsigned JWT must fail');

      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };

      // Ordinary reader account cannot access AI Blog Studio or promote themselves
      const readerBlogRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/admin/blog/generate-single', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${regularUserToken}`,
          },
          body: JSON.stringify({ topic: 'Test' }),
        }),
        env as any,
        ctx as any
      );
      assert.equal(readerBlogRes.status, 401, 'Ordinary user token must be denied admin blog studio');

      // Secondary admin gets 403 on super-admin-only Copyright creation, while super admin succeeds
      const secondaryCopyrightRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/copyright/records', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secondaryAdminToken}`,
          },
          body: JSON.stringify({ workTitle: 'Unauthorized Copyright' }),
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      assert.equal(secondaryCopyrightRes.status, 403, 'Non-super-admin must receive 403 on Copyright write');

      const superCopyrightRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/copyright/records', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            workTitle: 'TonyGists Official Copyright Test',
            workType: 'Web Platform',
            authorName: 'TonyGists',
          }),
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      assert.ok(superCopyrightRes.status === 200 || superCopyrightRes.status === 201, `Expected Super Admin copyright creation to succeed, got ${superCopyrightRes.status}`);

      console.log(
        '✅ TEST 4 PASSED: Forged/unverified/expired/unsigned/non-admin tokens rejected; Copyright enforces tonygists@gmail.com Super Admin.'
      );
      passed++;
    }

    // TEST 5: Specific Email Address DashboardView recipient analysis does not crash across empty, valid, mixed, or undefined subscribers
    {
      const emptyAnalysis = computeDashboardSpecificEmailAnalysis('', []);
      assert.equal(emptyAnalysis.totalRawTokens, 0);
      assert.deepEqual(emptyAnalysis.validEmails, []);
      assert.deepEqual(emptyAnalysis.invalidTokens, []);
      assert.deepEqual(emptyAnalysis.duplicateEmails, []);
      assert.deepEqual(emptyAnalysis.suppressedEmails, []);

      // Null/non-array subscribers safety
      const safeNullSubs = computeDashboardSpecificEmailAnalysis('alice@example.com', null);
      assert.deepEqual(safeNullSubs.validEmails, ['alice@example.com']);

      const mixed = computeDashboardSpecificEmailAnalysis(
        'VIP1@Example.com, bad-email, vip1@example.com\nblocked@example.com; active2@example.com',
        [
          { email: 'blocked@example.com', subscribed: false, status: 'unsubscribed' },
          { email: 'active2@example.com', subscribed: true, status: 'active' },
        ]
      );
      assert.equal(mixed.totalRawTokens, 5);
      assert.deepEqual(mixed.validEmails, ['vip1@example.com', 'active2@example.com']);
      assert.deepEqual(mixed.invalidTokens, ['bad-email']);
      assert.deepEqual(mixed.duplicateEmails, ['vip1@example.com']);
      assert.deepEqual(mixed.suppressedEmails, ['blocked@example.com']);

      console.log(
        '✅ TEST 5 PASSED: Specific Email Address recipient analysis computes all UI properties without crashing.'
      );
      passed++;
    }

    // TEST 6: Validation cleanly rejects empty, malformed, and suppressed-only specific email dispatches
    {
      const db = createInMemoryD1();
      seedSubscribers(db, ['audience1@example.com', 'suppressed@example.com'], ['suppressed@example.com']);
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };

      for (const badInput of ['', 'not-an-email, @@invalid', 'suppressed@example.com']) {
        const res = await pagesOnRequest({
          request: new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${superAdminToken}`,
            },
            body: JSON.stringify({
              subject: 'Targeted Alert',
              body: 'Message content',
              sendToMode: 'specificEmail',
              specificRecipientEmail: badInput,
            }),
          }),
          env: env as any,
          waitUntil: ctx.waitUntil,
        });
        assert.equal(res.status, 400, `Expected 400 validation error for specific input "${badInput}", got ${res.status}`);
        const data = (await res.json()) as any;
        assert.equal(data.success, false);
        assert.ok(String(data.error || '').length > 5);
      }

      console.log('✅ TEST 6 PASSED: Empty, malformed-only, and suppressed-only Specific Email inputs return clear 400 errors.');
      passed++;
    }

    // TEST 7: Specific Email dispatch sends ONLY to the specified address(es), NEVER to Entire Audience subscribers
    {
      resendDispatches.length = 0;
      const db = createInMemoryD1();
      seedSubscribers(db, ['audience1@example.com', 'audience2@example.com', 'audience3@example.com']);
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const waitPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitPromises.push(p) };

      // Worker Specific Email via /api/newsletter/broadcast/start
      const wStart = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            subject: 'VIP Direct Notice',
            heading: 'Direct Notice',
            body: 'Hello specific reader!',
            sendToMode: 'specificEmail',
            specificRecipientEmails: ['vip-target@example.com', 'vip-second@example.com'],
            specificRecipientEmail: 'vip-target@example.com',
          }),
        }),
        env as any,
        ctx as any
      );
      await Promise.allSettled(waitPromises);
      const wBody = (await wStart.json()) as any;
      assert.equal(wStart.status, 200);
      assert.equal(wBody.success, true);
      assert.equal(wBody.broadcast.totalRecipients, 2);

      // Pages Functions Specific Email via /api/newsletter/send
      const pSend = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/newsletter/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            subject: 'Single Targeted Email',
            heading: 'Direct',
            body: 'Only for you.',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'single-target@example.com',
          }),
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      const pBody = (await pSend.json()) as any;
      assert.equal(pSend.status, 200);
      assert.equal(pBody.success, true);
      assert.equal(pBody.sentCount, 1);

      const allDeliveredTo = resendDispatches.flatMap((d) => d.to).map((e) => e.toLowerCase());
      assert.deepEqual(
        allDeliveredTo.sort(),
        ['single-target@example.com', 'vip-second@example.com', 'vip-target@example.com']
      );
      assert.ok(!allDeliveredTo.includes('audience1@example.com'));
      assert.ok(!allDeliveredTo.includes('audience2@example.com'));
      assert.ok(!allDeliveredTo.includes('audience3@example.com'));

      console.log(
        '✅ TEST 7 PASSED: Specific Email dispatch delivers strictly to entered address(es) without leaking to Entire Audience.'
      );
      passed++;
    }

    // TEST 8: Entire Audience and Batch Sending modes remain intact
    {
      resendDispatches.length = 0;
      const db = createInMemoryD1();
      seedSubscribers(db, [
        'sub1@example.com',
        'sub2@example.com',
        'sub3@example.com',
        'sub4@example.com',
      ]);
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const waitPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitPromises.push(p) };

      const entireRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            subject: 'Entire Audience Weekly',
            heading: 'Weekly Update',
            body: 'Hello everyone!',
            sendToMode: 'entireAudience',
            category: 'allUpdates',
          }),
        }),
        env as any,
        ctx as any
      );
      await Promise.allSettled(waitPromises);
      const entireBody = (await entireRes.json()) as any;
      assert.equal(entireRes.status, 200);
      assert.equal(entireBody.success, true);
      assert.equal(entireBody.broadcast.totalRecipients, 4);

      const batchStateRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/state?category=allUpdates', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }),
        env as any,
        ctx as any
      );
      const batchState = (await batchStateRes.json()) as any;
      assert.equal(batchStateRes.status, 200);
      assert.equal(batchState.totalSubscribers, 4);

      console.log('✅ TEST 8 PASSED: Entire Audience broadcast & Batch Sending state endpoints remain fully operational.');
      passed++;
    }

    // TEST 9: Categories Manager & Editorial Blog utilities remain intact
    {
      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };

      const createCatRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/admin/blog/categories', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            name: 'FinTech Systems',
            description: 'Payment gateways & compliance',
            keywords: ['fintech', 'paystack'],
          }),
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      const createCatBody = (await createCatRes.json()) as any;
      assert.equal(createCatRes.status, 200);
      assert.equal(createCatBody.success, true);
      assert.ok(createCatBody.categories.some((c: any) => c.name === 'FinTech Systems'));

      const publicCatRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/blog/categories'),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      const publicCatBody = (await publicCatRes.json()) as any;
      assert.equal(publicCatRes.status, 200);
      assert.ok(publicCatBody.categories.some((c: any) => c.name === 'FinTech Systems'));

      const dupRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/admin/blog/detect-duplicates', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      assert.equal(dupRes.status, 200);

      console.log('✅ TEST 9 PASSED: Categories Manager & Blog Duplicate Detection remain intact.');
      passed++;
    }

    // TEST 10: Firebase custom admin claims & safe diagnostic error codes (no token/secret leakage)
    {
      const customClaimAdminToken = signFirebaseJwt({
        email: 'editor-claims@tonygists.name.ng',
        email_verified: true,
        sub: 'claims_admin_uid',
        admin: true,
      });
      const customClaimSuperAdminToken = signFirebaseJwt({
        email: 'chief-editor@tonygists.name.ng',
        email_verified: true,
        sub: 'claims_super_uid',
        role: 'super_admin',
      });
      const wrongProjectToken = signFirebaseJwt({
        email: SUPER_ADMIN_EMAIL,
        email_verified: true,
        aud: 'wrong-firebase-project',
        iss: 'https://securetoken.google.com/wrong-firebase-project',
      });

      const claimAdminAuth = await authorizeAdminRequestWeb(
        (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${customClaimAdminToken}` : null),
        { projectId: FIREBASE_PROJECT_ID }
      );
      assert.equal(claimAdminAuth.isAdmin, true);
      assert.equal(claimAdminAuth.role, 'admin');

      const claimSuperAuth = await authorizeAdminRequestWeb(
        (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${customClaimSuperAdminToken}` : null),
        { projectId: FIREBASE_PROJECT_ID }
      );
      assert.equal(claimSuperAuth.isAdmin, true);
      assert.equal(claimSuperAuth.isSuperAdmin, true);
      assert.equal(claimSuperAuth.role, 'super_admin');

      const missingAuth = await authorizeAdminRequestWeb(() => null, { projectId: FIREBASE_PROJECT_ID });
      assert.equal(missingAuth.isAdmin, false);
      assert.equal(missingAuth.code, 'AUTH_MISSING_TOKEN');

      const projectMismatchAuth = await authorizeAdminRequestWeb(
        (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${wrongProjectToken}` : null),
        { projectId: FIREBASE_PROJECT_ID }
      );
      assert.equal(projectMismatchAuth.isAdmin, false);
      assert.equal(projectMismatchAuth.code, 'AUTH_PROJECT_MISMATCH');

      // Ensure 401 response includes safe code without ever echoing the JWT
      const db = createInMemoryD1();
      const env = { DB: db, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: () => undefined };
      const errRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/admin/blog/generate-single', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${wrongProjectToken}`,
          },
          body: JSON.stringify({ topic: 'Diagnostic check' }),
        }),
        env as any,
        ctx as any
      );
      assert.equal(errRes.status, 401);
      const errText = await errRes.text();
      const errJson = JSON.parse(errText);
      assert.equal(errJson.code, 'AUTH_PROJECT_MISMATCH');
      assert.ok(!errText.includes(wrongProjectToken), 'Must never leak bearer token in 401 diagnostics');

      console.log('✅ TEST 10 PASSED: Custom Firebase admin claims & safe diagnostic error codes verified.');
      passed++;
    }

    // TEST 11: Generated blog images stored in Cloudflare R2 & served via /uploads/* + D1 /api/blog/posts
    {
      const db = createInMemoryD1();
      const r2Objects = new Map<string, { body: any; httpMetadata?: any }>();
      const r2Mock = {
        async put(key: string, value: any, opts?: any) {
          r2Objects.set(key, { body: value, httpMetadata: opts?.httpMetadata });
          return { key };
        },
        async get(key: string) {
          const hit = r2Objects.get(key);
          if (!hit) return null;
          return {
            body: hit.body,
            httpEtag: `"etag-${key}"`,
            writeHttpMetadata(headers: Headers) {
              if (hit.httpMetadata?.contentType) {
                headers.set('Content-Type', hit.httpMetadata.contentType);
              }
            },
          };
        },
      };
      const env = { DB: db, R2_BUCKET: r2Mock, RESEND_API_KEY: 're_test_key', FIREBASE_PROJECT_ID };
      const ctx = { waitUntil: (p: Promise<any>) => p.catch(() => undefined) };

      const genRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/admin/blog/generate-single', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${superAdminToken}`,
          },
          body: JSON.stringify({
            topic: 'R2 Stored Editorial Architecture',
            saveAsDraft: true,
            length: 'short',
          }),
        }),
        env as any,
        ctx as any
      );
      const genData = (await genRes.json()) as any;
      assert.equal(genRes.status, 200);
      assert.ok(String(genData.post?.imageUrl || '').startsWith('/uploads/blog/'), 'Generated post imageUrl should point to R2 /uploads/blog/ path');
      assert.ok(genData.post?.r2ObjectKey && r2Objects.has(genData.post.r2ObjectKey), 'R2 bucket must store generated post cover asset');

      const uploadServeRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng${genData.post.imageUrl}`),
        env as any,
        ctx as any
      );
      assert.equal(uploadServeRes.status, 200, 'R2 uploaded blog cover must be directly servable via /uploads/blog/*');

      const postsRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/blog/posts'),
        env as any,
        ctx as any
      );
      const postsData = (await postsRes.json()) as any;
      assert.equal(postsRes.status, 200);
      assert.ok(Array.isArray(postsData.posts) && postsData.posts.some((p: any) => p.id === genData.post.id));

      console.log('✅ TEST 11 PASSED: Generated article cover images stored in R2 & /api/blog/posts backed by D1.');
      passed++;
    }

    // TEST 12: Background job ownership enforcement & signed /continue chunked continuation without browser session
    {
      const db = createInMemoryD1();
      const continuationSecret = crypto.randomBytes(48).toString('base64url');
      const env = {
        DB: db,
        RESEND_API_KEY: 're_test_key',
        INTERNAL_CONTINUATION_SECRET: continuationSecret,
        FIREBASE_PROJECT_ID,
      };
      const waitPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitPromises.push(p) };

      // Secondary admin starts a 4-article batch job (chunk size = 3, leaving item 4 pending if self-fetch returns 404/fallback)
      const startRes = await pagesOnRequest({
        request: new Request('https://www.tonygists.name.ng/api/admin/blog/jobs/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secondaryAdminToken}`,
          },
          body: JSON.stringify({
            count: 4,
            saveAsDraft: true,
            length: 'short',
            topics: ['Topic One', 'Topic Two', 'Topic Three', 'Topic Four'],
          }),
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      await Promise.allSettled(waitPromises);
      const startData = (await startRes.json()) as any;
      assert.equal(startRes.status, 200);
      assert.ok(startData.job?.jobId);
      assert.equal(startData.job.createdByEmail, 'tonygiststv@gmail.com');

      const jobId = startData.job.jobId;

      // Another non-super admin must be blocked (403) from controlling secondary admin's job
      const thirdAdminToken = signFirebaseJwt({
        email: 'tonygists@tonygists.name.ng',
        email_verified: true,
        sub: 'third_admin_uid',
      });
      const forbiddenRes = await pagesOnRequest({
        request: new Request(`https://www.tonygists.name.ng/api/admin/blog/jobs/${encodeURIComponent(jobId)}/cancel`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${thirdAdminToken}` },
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      assert.equal(forbiddenRes.status, 403, 'Non-owner admin must get 403 when trying to cancel another admin job');

      // Unauthenticated/invalid /continue call must be rejected with 401
      const badContRes = await pagesOnRequest({
        request: new Request(`https://www.tonygists.name.ng/api/admin/blog/jobs/${encodeURIComponent(jobId)}/continue`, {
          method: 'POST',
          headers: { 'x-internal-continuation': '12345.forged_sig' },
        }),
        env: env as any,
        waitUntil: ctx.waitUntil,
      });
      assert.equal(badContRes.status, 401);

      // Seed a paused-mid-run job state to verify signed /continue resumes & completes without browser Bearer token
      const storedRow = db.blogGenerationJobs.get(jobId);
      const parsedJob = JSON.parse(storedRow.data);
      parsedJob.status = 'running';
      parsedJob.items[3].status = 'pending';
      db.blogGenerationJobs.set(jobId, { ...storedRow, status: 'running', data: JSON.stringify(parsedJob) });

      const contPath = `/api/admin/blog/jobs/${encodeURIComponent(jobId)}/continue`;
      const validContToken = await signContinuationTokenWeb(continuationSecret, contPath);
      const waitCont: Promise<any>[] = [];
      const contRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng${contPath}`, {
          method: 'POST',
          headers: { 'x-internal-continuation': validContToken },
        }),
        env as any,
        { waitUntil: (p: Promise<any>) => waitCont.push(p) } as any
      );
      await Promise.allSettled(waitCont);
      assert.equal(contRes.status, 200, 'Signed continuation token must execute background chunk even without browser session');

      // Super admin can always inspect the job
      const superInspectRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/admin/blog/jobs/${encodeURIComponent(jobId)}`, {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }),
        env as any,
        ctx as any
      );
      const superInspectData = (await superInspectRes.json()) as any;
      assert.equal(superInspectRes.status, 200);
      assert.equal(superInspectData.job.status, 'completed');

      console.log('✅ TEST 12 PASSED: Job ownership (403 cross-admin) & signed background continuation work without browser session.');
      passed++;
    }

    // TEST 13: blogGenerationQueue.ts has zero Firestore REST calls
    {
      const firestoreUrls: string[] = [];
      const prevFetch = globalThis.fetch;
      globalThis.fetch = async (input: any, init?: RequestInit): Promise<Response> => {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (url.includes('firestore.googleapis.com')) {
          firestoreUrls.push(url);
        }
        return prevFetch(input, init);
      };
      try {
        const existing = await getExistingPostSlugsAndTitles();
        assert.ok(existing.slugs instanceof Set);
        assert.equal(firestoreUrls.length, 0, 'blogGenerationQueue must never call firestore.googleapis.com');
      } finally {
        globalThis.fetch = prevFetch;
      }

      console.log('✅ TEST 13 PASSED: blogGenerationQueue operates with zero Firestore calls.');
      passed++;
    }

    // TEST 14: Strict INTERNAL_CONTINUATION_SECRET isolation, no RESEND_API_KEY/API key fallbacks, & zero exposure
    {
      assert.equal(
        deriveContinuationSecret({
          RESEND_API_KEY: 're_fake_resend_key',
          GEMINI_API_KEY: 'AIzaFakeGeminiKey',
          APPSTORE_SYNC_API_KEY: 'appstore_sync_secret',
        } as any),
        '',
        'deriveContinuationSecret must NOT fall back to RESEND_API_KEY, GEMINI_API_KEY, or APPSTORE_SYNC_API_KEY'
      );

      const csprngSecret = crypto.randomBytes(48).toString('base64url');
      assert.equal(deriveContinuationSecret({ INTERNAL_CONTINUATION_SECRET: csprngSecret }), csprngSecret);

      const db = createInMemoryD1();
      const jobId = 'job_strict_cont_test';
      const nowIso = new Date().toISOString();
      const seededJob = {
        jobId,
        status: 'running',
        total: 4,
        completed: 2,
        failed: 0,
        retrying: 0,
        skipped: 0,
        current: 3,
        currentTitle: 'Topic 3',
        currentAttempt: 1,
        currentStatus: 'generating',
        startTime: nowIso,
        updatedTime: nowIso,
        createdByEmail: SUPER_ADMIN_EMAIL,
        createdByRole: 'super_admin',
        settings: { count: 4, category: 'auto', saveAsDraft: true, length: 'short' },
        saveAsDraft: true,
        items: [
          { index: 1, topic: 'Topic 1', status: 'completed', attempts: 1 },
          { index: 2, topic: 'Topic 2', status: 'completed', attempts: 1 },
          { index: 3, topic: 'Topic 3', status: 'pending', attempts: 0 },
          { index: 4, topic: 'Topic 4', status: 'pending', attempts: 0 },
        ],
        logs: [],
      };
      db.blogGenerationJobs.set(jobId, {
        job_id: jobId,
        status: 'running',
        start_time: nowIso,
        updated_time: nowIso,
        data: JSON.stringify(seededJob),
      });

      const contPath = `/api/admin/blog/jobs/${encodeURIComponent(jobId)}/continue`;
      const resendSignedToken = await signContinuationTokenWeb('re_secret_should_never_work', contPath);
      const appStoreSignedToken = await signContinuationTokenWeb('appstore_key_should_never_work', contPath);

      const envWithoutSecret = {
        DB: db,
        RESEND_API_KEY: 're_secret_should_never_work',
        APPSTORE_SYNC_API_KEY: 'appstore_key_should_never_work',
        FIREBASE_PROJECT_ID,
      };
      for (const badToken of [resendSignedToken, appStoreSignedToken]) {
        const wRes = await worker.fetch(
          new Request(`https://www.tonygists.name.ng${contPath}`, {
            method: 'POST',
            headers: { 'x-internal-continuation': badToken },
          }),
          envWithoutSecret as any,
          { waitUntil: (p: Promise<any>) => p.catch(() => undefined) } as any
        );
        assert.equal(wRes.status, 401, 'Worker /continue must reject tokens signed with RESEND_API_KEY or APPSTORE_SYNC_API_KEY');

        const pRes = await pagesOnRequest({
          request: new Request(`https://www.tonygists.name.ng${contPath}`, {
            method: 'POST',
            headers: { 'x-internal-continuation': badToken },
          }),
          env: envWithoutSecret as any,
          waitUntil: (p: Promise<any>) => p.catch(() => undefined),
        });
        assert.equal(pRes.status, 401, 'Pages /continue must reject tokens signed with RESEND_API_KEY or APPSTORE_SYNC_API_KEY');
      }

      const envWithSecret = {
        ...envWithoutSecret,
        INTERNAL_CONTINUATION_SECRET: csprngSecret,
      };

      const rejectedWithSecret = await worker.fetch(
        new Request(`https://www.tonygists.name.ng${contPath}`, {
          method: 'POST',
          headers: { 'x-internal-continuation': resendSignedToken },
        }),
        envWithSecret as any,
        { waitUntil: (p: Promise<any>) => p.catch(() => undefined) } as any
      );
      assert.equal(rejectedWithSecret.status, 401);

      const validContToken = await signContinuationTokenWeb(csprngSecret, contPath);
      const waitPages: Promise<any>[] = [];
      const pagesContinueRes = await pagesOnRequest({
        request: new Request(`https://www.tonygists.name.ng${contPath}`, {
          method: 'POST',
          headers: { 'x-internal-continuation': validContToken },
        }),
        env: envWithSecret as any,
        waitUntil: (p: Promise<any>) => waitPages.push(p),
      });
      await Promise.allSettled(waitPages);
      assert.equal(pagesContinueRes.status, 200, 'Pages Functions /continue must verify shared INTERNAL_CONTINUATION_SECRET');

      const statusRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/admin/cloudflare/status', {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }),
        envWithSecret as any,
        { waitUntil: (p: Promise<any>) => p.catch(() => undefined) } as any
      );
      const statusText = await statusRes.text();
      const statusJson = JSON.parse(statusText);
      assert.equal(statusRes.status, 200);
      assert.equal(statusJson.continuationSecretConfigured, true);
      assert.equal(statusText.includes(csprngSecret), false, 'Status response must NEVER leak INTERNAL_CONTINUATION_SECRET');

      const wranglerPages = fs.readFileSync(path.join(process.cwd(), 'wrangler.jsonc'), 'utf8');
      const wranglerWorker = fs.readFileSync(path.join(process.cwd(), 'wrangler.worker.jsonc'), 'utf8');
      const firebaseClient = fs.readFileSync(path.join(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
      assert.equal(wranglerPages.includes('INTERNAL_CONTINUATION_SECRET'), false, 'Secrets must NOT be placed in wrangler.jsonc vars');
      assert.equal(wranglerWorker.includes('INTERNAL_CONTINUATION_SECRET'), false, 'Secrets must NOT be placed in wrangler.worker.jsonc vars');
      assert.equal(firebaseClient.includes('INTERNAL_CONTINUATION_SECRET'), false, 'Frontend firebase.ts must never reference INTERNAL_CONTINUATION_SECRET');

      console.log('✅ TEST 14 PASSED: Strict INTERNAL_CONTINUATION_SECRET isolation, no API-key fallbacks, cross-runtime verification & zero secret exposure.');
      passed++;
    }
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }

  console.log('\n===================================================================');
  console.log(`ADMIN AUTH & NEWSLETTER FIX TEST SUITE: ${passed} / ${total} PASSED`);
  console.log('===================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
