/**
 * TonyGists Smart Countdown Manager — End-to-End & Security Verification Suite
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import { onRequestGet as pagesWidgetOnRequestGet } from '../functions/countdown-widget.js';
import {
  clearFirebaseJwksCacheForTests,
  SUPER_ADMIN_EMAIL,
} from '../src/lib/firebaseTokenVerifier';
import {
  buildCountdownEmbedSnippet,
  computeCountdownRemaining,
  hasCountdownPermission,
  isCountdownPubliclyVisible,
  isOriginAuthorizedForCountdown,
  normalizeAllowedOrigins,
  selectPublicCountdownEvent,
  validateAndBuildCountdownEvent,
} from '../src/lib/countdownHelpers';
import { renderCountdownWidgetScript } from '../src/lib/countdownWidgetScript';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-countdown-key-2026';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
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

function signFirebaseJwt(claims: Record<string, any>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', kid: TEST_KID, typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    aud: FIREBASE_PROJECT_ID,
    auth_time: nowSec - 60,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    sub: claims.sub || 'uid_super_admin',
    user_id: claims.sub || 'uid_super_admin',
    ...claims,
  };
  const signingInput = `${b64UrlJson(header)}.${b64UrlJson(payload)}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), privateKey)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${signingInput}.${signature}`;
}

function createCountdownMockD1() {
  const docs = new Map<
    string,
    { collection: string; id: string; data: string; updated_at: string }
  >();
  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    async batch(stmts: any[]) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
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
          if (/^INSERT INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            const k = docKey(String(collection), String(id));
            if (/ON CONFLICT\(collection, id\) DO NOTHING/i.test(norm) && docs.has(k)) {
              return { success: true };
            }
            docs.set(k, {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            docs.delete(docKey(String(args[0]), String(args[1])));
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            return docs.get(docKey(String(args[0]), String(args[1]))) || null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \?/i.test(norm)) {
            const col = String(args[0]);
            const results = Array.from(docs.values()).filter((d) => d.collection === col);
            return { results };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

const superAdminJwt = signFirebaseJwt({
  email: SUPER_ADMIN_EMAIL,
  email_verified: true,
  sub: 'uid_super_admin',
});

const standardAdminJwt = signFirebaseJwt({
  email: 'tonygiststv@gmail.com',
  email_verified: true,
  sub: 'uid_standard_admin',
});

const regularUserJwt = signFirebaseJwt({
  email: 'visitor@example.com',
  email_verified: true,
  sub: 'uid_regular_user',
});

const originalFetch = globalThis.fetch;

async function withMockedJwks<T>(fn: () => Promise<T>): Promise<T> {
  clearFirebaseJwksCacheForTests();
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.startsWith(FIREBASE_JWKS_URL)) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    throw new Error(`Unexpected fetch during test: ${url}`);
  }) as typeof fetch;

  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }
}

async function runTests() {
  // 1. Validation & Security Helper Checks
  {
    const badTitle = validateAndBuildCountdownEvent({
      payload: { title: '   ', targetDate: new Date(Date.now() + 86400000).toISOString() },
    });
    assert.equal(badTitle.ok, false);

    const badDate = validateAndBuildCountdownEvent({
      payload: { title: 'Launch', targetDate: 'not-a-date' },
    });
    assert.equal(badDate.ok, false);

    const xssImage = validateAndBuildCountdownEvent({
      payload: {
        title: 'Launch',
        targetDate: new Date(Date.now() + 86400000).toISOString(),
        backgroundImageUrl: 'javascript:alert(1)',
      },
    });
    assert.equal(xssImage.ok, false);

    const badWindow = validateAndBuildCountdownEvent({
      payload: {
        title: 'Window Test',
        targetDate: '2027-01-01T00:00:00.000Z',
        publishAt: '2026-12-20T00:00:00.000Z',
        unpublishAt: '2026-12-10T00:00:00.000Z',
      },
    });
    assert.equal(badWindow.ok, false);

    const valid = validateAndBuildCountdownEvent({
      payload: {
        title: 'Christmas Gala 2026',
        description: 'Annual celebration',
        eventType: 'christmas',
        targetDate: '2026-12-25T00:00:00.000Z',
        completionMessage: 'Merry Christmas!',
        gradientPreset: 'sunset_gold',
        allowedOrigins: ['https://talkio.tonygists.name.ng/path', '*.tonygists.name.ng'],
        isActive: true,
        status: 'published',
      },
      actor: SUPER_ADMIN_EMAIL,
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.deepEqual(valid.event.allowedOrigins, ['talkio.tonygists.name.ng', '*.tonygists.name.ng']);
      assert.equal(isOriginAuthorizedForCountdown(valid.event.allowedOrigins, 'https://shop.tonygists.name.ng'), true);
      assert.equal(isOriginAuthorizedForCountdown(valid.event.allowedOrigins, 'https://evil-site.com'), false);
    }

    const rem = computeCountdownRemaining('2026-12-25T00:00:00.000Z', Date.parse('2026-12-23T22:58:55.000Z'));
    assert.equal(rem.isCompleted, false);
    assert.equal(rem.days, 1);
    assert.equal(rem.hours, 1);
    assert.equal(rem.minutes, 1);
    assert.equal(rem.seconds, 5);

    const done = computeCountdownRemaining('2026-12-25T00:00:00.000Z', Date.parse('2026-12-25T00:00:01.000Z'));
    assert.equal(done.isCompleted, true);
    assert.equal(done.totalMs, 0);

    const snippet = buildCountdownEmbedSnippet({ eventId: 'cd_xmas', baseUrl: 'https://www.tonygists.name.ng' });
    assert.ok(snippet.includes('/countdown-widget.js'));
    assert.ok(snippet.includes('data-event-id="cd_xmas"'));
    assert.ok(!snippet.includes('APPSTORE_SYNC_API_KEY'));
  }

  // 2. Schedule visibility & selection checks
  {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const futurePublish = validateAndBuildCountdownEvent({
      payload: {
        id: 'cd_future',
        title: 'Future Pub',
        targetDate: '2026-12-31T00:00:00.000Z',
        publishAt: '2026-12-12T00:00:00.000Z',
        isActive: true,
        status: 'published',
      },
    });
    assert.equal(futurePublish.ok, true);
    if (futurePublish.ok) {
      assert.equal(isCountdownPubliclyVisible(futurePublish.event, now), false);
      assert.equal(isCountdownPubliclyVisible(futurePublish.event, Date.parse('2026-12-13T00:00:00.000Z')), true);
    }
    const normalizedOrigins = normalizeAllowedOrigins('https://a.com/foo, *.b.com\ninvalid space');
    assert.deepEqual(normalizedOrigins, ['a.com', '*.b.com']);
  }

  // 3. Standalone Widget JS security & isolation checks
  {
    const script = renderCountdownWidgetScript('https://www.tonygists.name.ng');
    assert.ok(script.includes('attachShadow'));
    assert.ok(script.includes('.tg-cd-card'));
    assert.ok(script.includes('/api/countdowns/public'));
    assert.ok(!script.includes('RESEND_API_KEY'));
    assert.ok(!script.includes('APPSTORE_SYNC_API_KEY'));

    const pagesWidgetRes = await pagesWidgetOnRequestGet({
      request: new Request('https://www.tonygists.name.ng/countdown-widget.js'),
    });
    assert.equal(pagesWidgetRes.status, 200);
    assert.ok((pagesWidgetRes.headers.get('Content-Type') || '').includes('javascript'));
    assert.equal(pagesWidgetRes.headers.get('Access-Control-Allow-Origin'), '*');
  }

  // 4. Worker & Pages Functions End-to-End CRUD, RBAC, Public CORS & Auto-Update Propagation
  await withMockedJwks(async () => {
    const db = createCountdownMockD1();
    const env = { DB: db };
    const ctx = { waitUntil: () => {} };

    // 4a. Unauthenticated & regular user blocked from admin endpoints
    const anonAdminRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns'),
      env as any,
      ctx
    );
    assert.equal(anonAdminRes.status, 401);

    const userAdminRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns', {
        headers: { Authorization: `Bearer ${regularUserJwt}` },
      }),
      env as any,
      ctx
    );
    assert.equal(userAdminRes.status, 401);

    const protectedCollectionRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/data/countdown_events'),
      env as any,
      ctx
    );
    assert.equal(protectedCollectionRes.status, 401);

    // 4b. Standard admin blocked from 'configure' and 'delete' by default RBAC
    const stdAdminConfigDenied = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/settings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${standardAdminJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ widgetBaseUrl: 'https://evil.example.com' }),
      }),
      env as any,
      ctx
    );
    assert.equal(stdAdminConfigDenied.status, 403);

    // 4c. Super Admin creates two events (one published & restricted to *.tonygists.name.ng, one draft)
    const createPubRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superAdminJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: 'cd_launch_2027',
          title: 'TonyGists Cloud Launch',
          description: 'Major ecosystem milestone',
          eventType: 'product_launch',
          targetDate: '2027-06-01T10:00:00.000Z',
          completionMessage: 'We have launched!',
          gradientPreset: 'aurora_prism',
          themeMode: 'dark',
          isActive: true,
          status: 'published',
          isDefaultActive: true,
          allowedOrigins: ['*.tonygists.name.ng', 'partner-site.org'],
        }),
      }),
      env as any,
      ctx
    );
    assert.equal(createPubRes.status, 201);

    const createDraftRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superAdminJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: 'cd_secret_draft',
          title: 'Internal Draft Event',
          targetDate: '2027-08-01T10:00:00.000Z',
          completionMessage: 'Draft complete',
          isActive: true,
          status: 'draft',
        }),
      }),
      env as any,
      ctx
    );
    assert.equal(createDraftRes.status, 201);

    // 4d. Public API returns default active published event for authorized subdomain and strips internal admin fields
    const publicOk = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/public?eventId=default', {
        headers: { Origin: 'https://talkio.tonygists.name.ng' },
      }),
      env as any,
      ctx
    );
    assert.equal(publicOk.status, 200);
    assert.equal(publicOk.headers.get('Access-Control-Allow-Origin'), 'https://talkio.tonygists.name.ng');
    const publicJson: any = await publicOk.json();
    assert.equal(publicJson.success, true);
    assert.equal(publicJson.countdown.id, 'cd_launch_2027');
    assert.equal(publicJson.countdown.createdBy, undefined);
    assert.equal(publicJson.countdown.allowedOrigins, undefined);

    // 4d-2. Public API mode=all returns active published countdowns for the homepage and excludes drafts
    const homepageListRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/public?mode=all&origin=https%3A%2F%2Fwww.tonygists.name.ng&_t=12345'),
      env as any,
      ctx
    );
    assert.equal(homepageListRes.status, 200);
    assert.ok((homepageListRes.headers.get('Cache-Control') || '').includes('no-store'));
    const homepageListJson: any = await homepageListRes.json();
    assert.equal(homepageListJson.success, true);
    assert.equal(homepageListJson.countdowns.length, 1);
    assert.equal(homepageListJson.countdowns[0].id, 'cd_launch_2027');

    // 4e. Public API rejects unauthorized third-party domain when allowedOrigins is scoped
    const publicDenied = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/public?eventId=cd_launch_2027', {
        headers: { Origin: 'https://unauthorized-site.net' },
      }),
      env as any,
      ctx
    );
    assert.equal(publicDenied.status, 403);

    // 4f. Public API excludes draft event
    const draftPublicRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/public?eventId=cd_secret_draft'),
      env as any,
      ctx
    );
    assert.equal(draftPublicRes.status, 404);

    // 4g. Admin edit immediately propagates to public API without changing embed snippet
    const editRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superAdminJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: 'cd_launch_2027',
          title: 'TonyGists Cloud Launch — Updated Live',
          completionMessage: 'Now Live Everywhere!',
        }),
      }),
      env as any,
      ctx
    );
    assert.equal(editRes.status, 200);

    const publicAfterEdit: any = await (
      await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/countdowns/public?eventId=cd_launch_2027', {
          headers: { Origin: 'https://partner-site.org' },
        }),
        env as any,
        ctx
      )
    ).json();
    assert.equal(publicAfterEdit.countdown.title, 'TonyGists Cloud Launch — Updated Live');
    assert.equal(publicAfterEdit.countdown.completionMessage, 'Now Live Everywhere!');

    // 4h. Duplicate event via Pages Functions parity
    const dupRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/countdowns/cd_launch_2027/duplicate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${standardAdminJwt}` },
      }),
      env,
      waitUntil: () => {},
    });
    assert.equal(dupRes.status, 201);
    const dupJson: any = await dupRes.json();
    assert.equal(dupJson.event.status, 'draft');
    assert.equal(dupJson.event.isActive, false);
    assert.ok(dupJson.event.title.includes('(Copy)'));

    // 4i. Standard admin cannot delete until Super Admin grants override permission
    const stdDeleteDenied = await worker.fetch(
      new Request(`https://www.tonygists.name.ng/api/countdowns/${dupJson.event.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${standardAdminJwt}` },
      }),
      env as any,
      ctx
    );
    assert.equal(stdDeleteDenied.status, 403);

    const grantRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/countdowns/settings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superAdminJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userPermissionOverrides: {
            'tonygiststv@gmail.com': { delete: true },
          },
        }),
      }),
      env as any,
      ctx
    );
    assert.equal(grantRes.status, 200);

    const stdDeleteAllowed = await worker.fetch(
      new Request(`https://www.tonygists.name.ng/api/countdowns/${dupJson.event.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${standardAdminJwt}` },
      }),
      env as any,
      ctx
    );
    assert.equal(stdDeleteAllowed.status, 200);

    // 4j. Worker serves /countdown-widget.js directly
    const workerWidgetRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/countdown-widget.js'),
      env as any,
      ctx
    );
    assert.equal(workerWidgetRes.status, 200);
    assert.ok((workerWidgetRes.headers.get('Content-Type') || '').includes('javascript'));

    // Permission helper unit verification
    assert.equal(
      hasCountdownPermission({ isAdmin: true, isSuperAdmin: true }, 'configure', null),
      true
    );
  });

  // 5. Structural Parity Checks (Express server, Firestore Rules, Blueprint, Dashboard)
  {
    const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    assert.ok(serverSrc.includes("app.get('/countdown-widget.js'"));
    assert.ok(serverSrc.includes("app.get('/api/countdowns/public'"));
    assert.ok(serverSrc.includes('countdown_events'));
    assert.ok(serverSrc.includes('countdown_settings'));

    const rulesSrc = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes('match /countdown_events/{eventId}'));
    assert.ok(rulesSrc.includes('match /countdown_settings/{settingId}'));

    const blueprintSrc = fs.readFileSync(path.join(process.cwd(), 'firebase-blueprint.json'), 'utf8');
    assert.ok(blueprintSrc.includes('"CountdownEvent"'));
    assert.ok(blueprintSrc.includes('"countdown_events"'));

    const dashSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'views', 'DashboardView.tsx'),
      'utf8'
    );
    assert.ok(dashSrc.includes('CountdownManagerSection'));
    assert.ok(dashSrc.includes("'countdown_manager'"));

    const homeSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'views', 'HomeView.tsx'),
      'utf8'
    );
    assert.ok(homeSrc.includes('HomepageCountdownSection'));
  }

  console.log('ALL_COUNTDOWN_MANAGER_TESTS_PASSED');
}

runTests().catch((err) => {
  console.error('Countdown Manager test failed:', err);
  process.exit(1);
});
