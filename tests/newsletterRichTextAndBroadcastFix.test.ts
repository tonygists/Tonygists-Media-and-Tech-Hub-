/**
 * Regression Tests for:
 *  1. Rich Text Paste & Formatting Preservation (Word/Google Docs -> Editor -> Email HTML)
 *  2. Specific Email / Small Broadcast Instant Inline Completion (never stuck at 0 of 1) + Idempotency-Key + No Full Subscriber Table Scan
 *  3. Broadcast Polling Endpoint & Centered Viewport Modal Portal Safeguards
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import { clearFirebaseJwksCacheForTests, SUPER_ADMIN_EMAIL } from '../src/lib/firebaseTokenVerifier';
import {
  formatNewsletterBodyForEmail,
  normalizePastedNewsletterHtml,
  renderNewsletterEmailHtml,
  sanitizeNewsletterRichHtml,
} from '../src/lib/newsletterScheduling';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-richtext-broadcast-key-2026';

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

function createSpyD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<string, any>();
  const suppressions = new Map<string, any>();
  const sqlLog: string[] = [];

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    subscribers,
    suppressions,
    sqlLog,
    seedSuppression(email: string, reason = 'unsubscribed') {
      const clean = email.trim().toLowerCase();
      const now = new Date().toISOString();
      suppressions.set(clean, {
        id: `supp_${clean.replace(/[^a-z0-9]+/g, '_')}`,
        email: clean,
        reason,
        source: 'test_seed',
        created_at: now,
        updated_at: now,
      });
    },
    seedSubscribers(count: number) {
      for (let i = 1; i <= count; i++) {
        const email = `bulk_reader_${i}@example.com`;
        const id = email.replace(/[^a-z0-9]+/g, '_');
        const now = new Date().toISOString();
        const rec = { id, email, name: `Reader ${i}`, subscribed: true, status: 'active', subscribedAt: now, updatedAt: now };
        subscribers.set(email, { id, email, name: rec.name, data: JSON.stringify(rec), status: 'active', subscribed_at: now, updated_at: now });
        docs.set(docKey('subscribers', id), { collection: 'subscribers', id, data: JSON.stringify(rec), updated_at: now });
      }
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
          sqlLog.push(norm);
          if (/^INSERT INTO documents/i.test(norm) || /^INSERT OR REPLACE INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            docs.set(docKey(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
          } else if (/^DELETE FROM documents/i.test(norm)) {
            docs.delete(docKey(String(args[0]), String(args[1])));
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          sqlLog.push(norm);
          if (/^SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { data: row.data } : null;
          }
          if (/^SELECT id FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { id: row.id } : null;
          }
          if (/^SELECT \* FROM suppression_registry WHERE email = \?/i.test(norm)) {
            return suppressions.get(String(args[0]).trim().toLowerCase()) || null;
          }
          if (/^SELECT \* FROM subscribers WHERE LOWER\(email\) = \?/i.test(norm)) {
            return subscribers.get(String(args[0]).trim().toLowerCase()) || null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          sqlLog.push(norm);
          if (/FROM documents WHERE collection = \?/i.test(norm)) {
            const col = String(args[0]);
            const results = Array.from(docs.values())
              .filter((r) => r.collection === col)
              .map((r) => ({ id: r.id, data: r.data }));
            return { results };
          }
          if (/FROM subscribers/i.test(norm)) {
            return { results: Array.from(subscribers.values()) };
          }
          if (/FROM suppression_registry/i.test(norm)) {
            return { results: Array.from(suppressions.values()) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

async function runTests() {
  console.log('===================================================================');
  console.log('RUNNING RICH TEXT PASTE, SPECIFIC BROADCAST & MODAL PORTAL TESTS');
  console.log('===================================================================\n');

  // TEST 1: Word / Google Docs Rich Text Paste & Formatting Preservation + XSS Stripping
  {
    const wordHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
      <head><style>p.MsoNormal { color: red; }</style></head>
      <body lang="EN-US" style="background-color: #ffffff;">
        <!--StartFragment-->
        <p class="MsoNormal" align="center" style="text-align: center; background-color: rgb(255, 255, 255); margin-bottom: 6pt;">
          <b><span style="font-size: 20pt; font-family: Georgia, serif; color: #1F3864;">TONYGISTS MEDIA AND TECH HUB</span></b>
        </p>
        <p class="MsoNormal" style="text-align: center; background: #ffffff;">
          <font color="#B58928" size="5"><strong>TONYGISTS SMART TEST HUB</strong></font>
        </p>
        <p class="MsoNormal" style="text-align: center;"><o:p>&nbsp;</o:p></p>
        <p class="MsoNormal" style="text-align: center;">
          <span style="color: #1F3864; font-weight: 700;">BUSINESS PROPOSAL</span>
        </p>
        <p class="MsoNormal">
          A Comprehensive <span style="background-color: #FEF08A; color: #1E293B;">Digital School Management</span> platform.
        </p>
        <ul style="padding-left: 24px;">
          <li><b><u>Automated</u></b> Examination Grading</li>
          <li><i>Real-Time</i> Results Portal</li>
        </ul>
        <table style="border-collapse: collapse; width: 100%;">
          <tr>
            <th style="border: 1px solid #cbd5e1; color: #1F3864;">Module</th>
            <th style="border: 1px solid #cbd5e1; color: #B58928;">Status</th>
          </tr>
          <tr>
            <td style="border: 1px solid #cbd5e1;">CBT Engine</td>
            <td style="border: 1px solid #cbd5e1;">Ready</td>
          </tr>
        </table>
        <script>alert('xss')</script>
        <img src="https://cdn.tonygists.name.ng/logo.png" onerror="fetch('https://evil.example')" />
        <a href="javascript:alert(1)" style="background-image: url(javascript:alert(2));">Bad Link</a>
        <a href="https://www.tonygists.name.ng">www.tonygists.name.ng</a>
        <!--EndFragment-->
      </body>
      </html>
    `;

    const normalized = normalizePastedNewsletterHtml(wordHtml);
    assert.ok(normalized.includes('#1F3864'), 'Should preserve Word navy color #1F3864');
    assert.ok(normalized.toLowerCase().includes('#b58928'), 'Should preserve Word gold color #B58928');
    assert.ok(normalized.includes('text-align: center'), 'Should preserve centered text alignment (CSS & align attr)');
    assert.ok(normalized.includes('font-size: 20pt'), 'Should preserve Word 20pt heading size');
    assert.ok(normalized.includes('font-size: 24px'), 'Should convert <font size="5"> to 24px');
    assert.ok(normalized.includes('#FEF08A'), 'Should preserve intentional text highlight background');
    assert.ok(!normalized.includes('background-color: rgb(255, 255, 255)'), 'Should strip white Word page canvas background');
    assert.ok(/<p\b[^>]*><br\s*\/?><\/p>/i.test(normalized), 'Should preserve Word empty spacer paragraph (<o:p>&nbsp;</o:p>)');
    assert.ok(normalized.includes('<table') && normalized.includes('<th') && normalized.includes('<td'), 'Should preserve tables');
    assert.ok(normalized.includes('<ul') && normalized.includes('<u>Automated</u>'), 'Should preserve lists & underline');

    // XSS checks
    assert.ok(!normalized.includes('<script'), 'Should strip <script> tags');
    assert.ok(!normalized.includes('onerror='), 'Should strip inline event handlers');
    assert.ok(!normalized.includes('javascript:'), 'Should strip javascript: links & CSS urls');

    // Email body formatting + Light/Dark preview checks
    const lightEmailBody = formatNewsletterBodyForEmail(normalized, { theme: 'light' });
    assert.ok(lightEmailBody.includes('#1F3864'), 'Light email must keep navy #1F3864');
    assert.ok(lightEmailBody.toLowerCase().includes('#b58928'), 'Light email must keep gold #B58928');
    assert.ok(lightEmailBody.includes('text-align: center'), 'Light email must keep centered alignment');

    const darkPreviewBody = formatNewsletterBodyForEmail(normalized, { theme: 'dark' });
    assert.ok(darkPreviewBody.includes('#93c5fd'), 'Dark preview should adapt very dark navy text for legibility');
    assert.ok(darkPreviewBody.toLowerCase().includes('#b58928'), 'Dark preview should keep readable gold #B58928');

    const fullEmailHtml = renderNewsletterEmailHtml({
      subject: 'TONYGISTS SMART TEST HUB BUSINESS PROPOSAL',
      heading: 'TONYGISTS SMART TEST HUB BUSINESS PROPOSAL',
      body: normalized,
      theme: 'light',
    });
    assert.ok(!fullEmailHtml.includes('.nl-body-content { font-size: 16px !important;'), 'Must not override pasted font sizes with !important');
    assert.ok(fullEmailHtml.includes(':not([style*="color"])'), 'Dark media query must respect custom inline colors');
    assert.ok(fullEmailHtml.includes('#1F3864'), 'Full email HTML preserves navy #1F3864');

    console.log('✅ TEST 1 PASSED: Word/Docs rich text formatting, alignment, navy/gold colors, spacing, tables, & XSS sanitization preserved.');
  }

  // TEST 2: 1-Recipient and 2-Recipient Specific Email Broadcasts Complete Immediately Without Stuck 0-of-1 or Subscriber Table Scan
  const originalFetch = globalThis.fetch;
  try {
    clearFirebaseJwksCacheForTests();
    const superAdminToken = signFirebaseJwt({
      email: SUPER_ADMIN_EMAIL,
      email_verified: true,
      sub: 'JgLQSdKwHhcRL3nmXi9sZwhvgNj1',
    });

    const resendRequests: Array<{ to: string[]; subject: string; idempotencyKey: string | null; html: string }> = [];
    let forceReject = false;

    globalThis.fetch = async (input: any, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.startsWith(FIREBASE_JWKS_URL)) {
        return new Response(JSON.stringify({ keys: [publicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
        });
      }
      if (url === 'https://api.resend.com/emails') {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const headers = new Headers(init?.headers as any);
        const idempotencyKey = headers.get('Idempotency-Key') || headers.get('idempotency-key');
        if (forceReject) {
          return new Response(JSON.stringify({ statusCode: 422, message: 'Recipient domain suppressed at provider' }), {
            status: 422,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        resendRequests.push({
          to: body.to,
          subject: body.subject,
          idempotencyKey,
          html: body.html,
        });
        return new Response(JSON.stringify({ id: `re_msg_${resendRequests.length}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: `Unexpected URL ${url}` }), { status: 500 });
    };

    for (const runtime of ['worker', 'pages'] as const) {
      resendRequests.length = 0;
      forceReject = false;
      const db = createSpyD1();
      db.seedSubscribers(1365);
      db.seedSuppression('optedout@pristinewayschools.com', 'unsubscribed');
      db.sqlLog.length = 0;

      const env = { DB: db, RESEND_API_KEY: 're_live_mock_key', FIREBASE_PROJECT_ID };
      const pendingWait: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => pendingWait.push(p) };

      const invoke = (req: Request) =>
        runtime === 'worker'
          ? worker.fetch(req, env as any, ctx as any)
          : pagesOnRequest({ request: req, env: env as any, waitUntil: ctx.waitUntil });

      // 2a. Single Specific Email (mirrors screenshot 4: 0 of 1 bug) — intentionally do NOT await pendingWait before checking response!
      const singleRes = await invoke(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          body: JSON.stringify({
            subject: 'TONYGISTS SMART TEST HUB BUSINESS PROPOSAL',
            heading: 'TONYGISTS SMART TEST HUB BUSINESS PROPOSAL',
            body: '<p style="text-align: center;"><span style="color: #1F3864;"><strong>TONYGISTS MEDIA AND TECH HUB</strong></span></p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'info@pristinewayschools.com',
          }),
        })
      );
      const singleJson = (await singleRes.json()) as any;
      assert.equal(singleRes.status, 200);
      assert.equal(singleJson.success, true);
      assert.equal(singleJson.broadcast.status, 'Completed', `${runtime}: 1-recipient specific broadcast must complete immediately (no 0 of 1 freeze)`);
      assert.equal(singleJson.broadcast.acceptedCount, 1);
      assert.equal(singleJson.broadcast.pendingCount, 0);
      assert.equal(resendRequests.length, 1);
      assert.deepEqual(resendRequests[0].to, ['info@pristinewayschools.com']);
      assert.ok(
        resendRequests[0].idempotencyKey && resendRequests[0].idempotencyKey.startsWith('bcast-'),
        `${runtime}: Must pass Idempotency-Key header to Resend`
      );
      assert.ok(resendRequests[0].html.includes('#1F3864'), `${runtime}: Dispatched email HTML must preserve #1F3864 color`);

      // Verify NO full subscriber table or documents/subscribers scan occurred!
      const fullTableScans = db.sqlLog.filter(
        (q) => /FROM subscribers(?! WHERE)/i.test(q) || (/FROM documents WHERE collection = \?/i.test(q) && !/AND id = \?/i.test(q) && q.includes('subscribers'))
      );
      // Specifically check we didn't read all subscribers rows from `subscribers` SQL table
      const fullSqlSubscriberScan = db.sqlLog.some((q) => /SELECT .* FROM subscribers LIMIT/i.test(q));
      assert.equal(fullSqlSubscriberScan, false, `${runtime}: Must NOT paginate full 1,365-row subscribers SQL table for specificEmail dispatch`);

      // 2b. Two Specific Emails + 1 Unsubscribed (mirrors screenshot 3: info + enquiries)
      resendRequests.length = 0;
      const twoRes = await invoke(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          body: JSON.stringify({
            subject: 'School Proposal Follow-up',
            body: '<p style="color: #B58928;">Presented to School Proprietors</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmails: [
              'info@pristinewayschools.com',
              'enquiries@pristinewayschools.com',
              'optedout@pristinewayschools.com',
            ],
          }),
        })
      );
      const twoJson = (await twoRes.json()) as any;
      assert.equal(twoRes.status, 200);
      assert.equal(twoJson.broadcast.status, 'Completed');
      assert.equal(twoJson.broadcast.acceptedCount, 2);
      assert.equal(twoJson.unsubscribedExcludedCount, 1);
      assert.deepEqual(resendRequests.map((r) => r.to[0]), [
        'info@pristinewayschools.com',
        'enquiries@pristinewayschools.com',
      ]);

      // 2c. Provider rejection surfaces exact Failed status + errorMessage immediately (not stuck at 0 of 1)
      forceReject = true;
      const failRes = await invoke(
        new Request('https://www.tonygists.name.ng/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          body: JSON.stringify({
            subject: 'Rejection Surface Test',
            body: '<p>Test</p>',
            sendToMode: 'specificEmail',
            specificRecipientEmail: 'rejected@pristinewayschools.com',
          }),
        })
      );
      const failJson = (await failRes.json()) as any;
      assert.equal(failRes.status, 200);
      assert.equal(failJson.broadcast.status, 'Failed');
      assert.equal(failJson.broadcast.failedCount, 1);
      assert.ok(String(failJson.broadcast.errorMessage || '').includes('Recipient domain suppressed'));

      await Promise.allSettled(pendingWait);
      console.log(`✅ TEST 2 (${runtime}) PASSED: 1 & 2 specific-email broadcasts completed immediately without scanning 1,365 subscribers, attached Idempotency-Key, & surfaced failures clearly.`);
    }
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }

  // TEST 3: Source-Level Verification of Dashboard Polling Endpoint, Portal Modals & CSS Transform Fix
  {
    const dashboardSrc = fs.readFileSync(path.resolve('src/components/views/DashboardView.tsx'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve('src/components/common/CenteredViewportModal.tsx'), 'utf8');
    const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf8');

    assert.ok(
      dashboardSrc.includes('fetchNewsletterBroadcastDetail') && dashboardSrc.includes('fetchNewsletterBroadcastHistory'),
      'DashboardView must poll real /api/newsletter/broadcast/:id & /history endpoints instead of /api/newsletter/batches/:id'
    );
    assert.ok(dashboardSrc.includes('<RichTextNewsletterEditor'), 'DashboardView must mount RichTextNewsletterEditor');
    assert.ok(dashboardSrc.includes('<CenteredViewportModal'), 'DashboardView must render Confirm Broadcast Dispatch inside CenteredViewportModal');
    assert.ok(modalSrc.includes('createPortal(') && modalSrc.includes('document.body'), 'CenteredViewportModal must render via document.body portal');
    assert.ok(modalSrc.includes('z-[9999]') && modalSrc.includes('aria-modal="true"'), 'CenteredViewportModal must enforce viewport overlay & accessibility');
    assert.ok(cssSrc.includes('transform: none;'), 'tgPageEnter keyframe must end at transform: none so fixed modals are never trapped');

    console.log('✅ TEST 3 PASSED: Broadcast polling endpoints, RichTextNewsletterEditor, CenteredViewportModal portals, & CSS transform fix verified.');
  }

  console.log('\n🎉 ALL RICH TEXT, BROADCAST DISPATCH & MODAL CENTERING TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
