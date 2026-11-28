import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_NEWSLETTER_TIMEZONE,
  computeNextRecurrenceRunUtc,
  computeNewsletterAnalyticsSummary,
  formatNewsletterBodyForEmail,
  isRichHtmlContent,
  normalizeTimezone,
  sanitizeNewsletterRichHtml,
  stripHtmlToPlainText,
  utcIsoToZonedParts,
  zonedDateTimeToUtcIso,
} from '../src/lib/newsletterScheduling';
import { mapResendWebhookEvent, recomputeBroadcastCounters } from '../src/lib/newsletterHelpers';
import worker from '../worker';

function createSchedulerMockD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();
  const subscribers = new Map<string, { id: string; email: string; name: string; data: string; status: string; subscribed_at: string; updated_at: string }>();
  const suppressions = new Map<string, { id: string; email: string; reason: string; source: string; created_at: string; updated_at: string }>();
  const newsletterLogs = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    subscribers,
    suppressions,
    newsletterLogs,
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
            docs.set(docKey(String(collection), String(id)), {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const [collection, id] = args;
            docs.delete(docKey(String(collection), String(id)));
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = '([^']+)' AND id = \?/i.test(norm)) {
            const m = norm.match(/^DELETE FROM documents WHERE collection = '([^']+)' AND id = \?/i);
            if (m) docs.delete(docKey(m[1], String(args[0])));
            return { success: true };
          }
          if (/^INSERT INTO subscribers/i.test(norm)) {
            const [id, email, name, data, status, subscribed_at, updated_at] = args;
            subscribers.set(String(id), {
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
            const [id] = args;
            newsletterLogs.set(String(id), args);
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/SELECT data FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            const row = docs.get(docKey(String(args[0]), String(args[1])));
            return row ? { data: row.data } : null;
          }
          if (/SELECT COUNT\(\*\) as count FROM subscribers/i.test(norm)) {
            return { count: subscribers.size };
          }
          if (/SELECT id FROM suppression_registry WHERE email = \?/i.test(norm)) {
            const row = suppressions.get(String(args[0]).toLowerCase());
            return row ? { id: row.id } : null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \?/i.test(norm)) {
            const col = String(args[0]);
            const limit = Number(args[1] ?? 1000);
            const offset = Number(args[2] ?? 0);
            const matched = Array.from(docs.values()).filter((d) => d.collection === col);
            return { results: matched.slice(offset, offset + limit).map((d) => ({ id: d.id, data: d.data })) };
          }
          if (/FROM subscribers/i.test(norm)) {
            const limit = Number(args[0] ?? 1000);
            const offset = Number(args[1] ?? 0);
            return { results: Array.from(subscribers.values()).slice(offset, offset + limit) };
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

function signResendWebhook(secret: string, id: string, timestamp: string, rawBody: string): string {
  const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret, 'utf8');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return `v1,${sig}`;
}

async function runTests() {
  console.log('Running Newsletter Scheduling & Analytics Test Suite...\n');

  // 1. Timezone Defaults & Conversion
  assert.equal(DEFAULT_NEWSLETTER_TIMEZONE, 'Africa/Lagos');
  assert.equal(normalizeTimezone('Invalid/Zone'), 'Africa/Lagos');
  assert.equal(normalizeTimezone('Europe/London'), 'Europe/London');

  // Africa/Lagos is UTC+1 year-round: 14:30 Lagos => 13:30 UTC
  const lagosUtc = zonedDateTimeToUtcIso('2026-12-01', '14:30', 'Africa/Lagos');
  assert.equal(lagosUtc, '2026-12-01T13:30:00.000Z');
  const backToLagos = utcIsoToZonedParts('2026-12-01T13:30:00.000Z', 'Africa/Lagos');
  assert.equal(backToLagos.dateStr, '2026-12-01');
  assert.equal(backToLagos.timeStr, '14:30');

  // DST test: America/New_York winter (UTC-5) vs summer (UTC-4)
  assert.equal(zonedDateTimeToUtcIso('2026-01-15', '09:00', 'America/New_York'), '2026-01-15T14:00:00.000Z');
  assert.equal(zonedDateTimeToUtcIso('2026-07-15', '09:00', 'America/New_York'), '2026-07-15T13:00:00.000Z');
  console.log('✅ Test 1 passed: Timezone defaults (Africa/Lagos) & DST conversions accurate.');

  // 2. Recurring Schedule Math
  const dailyNext = computeNextRecurrenceRunUtc({
    scheduledDate: '2026-12-01',
    scheduledTime: '09:00',
    timezone: 'Africa/Lagos',
    recurrence: 'daily',
    fromUtcIso: '2026-12-01T08:00:00.000Z',
    nowMs: Date.parse('2026-12-01T08:01:00.000Z'),
  });
  assert.equal(dailyNext.nextDateStr, '2026-12-02');
  assert.equal(dailyNext.nextTimeStr, '09:00');
  assert.equal(dailyNext.nextRunAtUtc, '2026-12-02T08:00:00.000Z');

  const weeklyNext = computeNextRecurrenceRunUtc({
    scheduledDate: '2026-12-01',
    scheduledTime: '09:00',
    timezone: 'Africa/Lagos',
    recurrence: 'weekly',
    fromUtcIso: '2026-12-01T08:00:00.000Z',
    nowMs: Date.parse('2026-12-01T08:01:00.000Z'),
  });
  assert.equal(weeklyNext.nextDateStr, '2026-12-08');

  // Month-end clamping: Jan 31 -> Feb 28 (2027 non-leap year)
  const monthlyNext = computeNextRecurrenceRunUtc({
    scheduledDate: '2027-01-31',
    scheduledTime: '10:00',
    timezone: 'Africa/Lagos',
    recurrence: 'monthly',
    fromUtcIso: '2027-01-31T09:00:00.000Z',
    nowMs: Date.parse('2027-01-31T09:01:00.000Z'),
  });
  assert.equal(monthlyNext.nextDateStr, '2027-02-28');
  console.log('✅ Test 2 passed: Daily, weekly, and month-clamped monthly recurrences verified.');

  // 3. Rich HTML Sanitization & Plain Text Extraction
  const dirtyHtml = `<h2>Breaking News</h2><p>Read <strong>more</strong> <a href="javascript:alert(1)">bad</a> and <a href="https://tonygists.name.ng">good link</a></p><script>alert('xss')</script><div onclick="steal()">Safe text</div>`;
  const cleanHtml = sanitizeNewsletterRichHtml(dirtyHtml);
  assert.equal(cleanHtml.includes('<script'), false);
  assert.equal(cleanHtml.includes('javascript:'), false);
  assert.equal(cleanHtml.includes('onclick='), false);
  assert.equal(cleanHtml.includes('<h2>Breaking News</h2>'), true);
  assert.equal(cleanHtml.includes('https://tonygists.name.ng'), true);
  assert.equal(isRichHtmlContent(cleanHtml), true);

  const emailHtml = formatNewsletterBodyForEmail(cleanHtml);
  assert.equal(emailHtml.includes('Breaking News'), true);
  const plain = stripHtmlToPlainText(cleanHtml);
  assert.equal(plain.includes('Breaking News'), true);
  assert.equal(plain.includes('<'), false);
  console.log('✅ Test 3 passed: Rich HTML sanitization & plain-text extraction verified.');

  // 4. Open / Click Webhook Mapping & Broadcast Counters
  const openedMap = mapResendWebhookEvent('email.opened');
  const clickedMap = mapResendWebhookEvent('email.clicked');
  assert.equal(openedMap.engagementEvent, 'opened');
  assert.equal(clickedMap.engagementEvent, 'clicked');

  const sampleJob: any = {
    id: 'b_sample_1',
    recipients: [
      { email: 'a@test.com', status: 'Delivered', openedAt: '2026-11-24T10:00:00Z', clickedAt: '2026-11-24T10:05:00Z' },
      { email: 'b@test.com', status: 'Delivered', openedAt: '2026-11-24T10:01:00Z' },
      { email: 'c@test.com', status: 'Failed' },
    ],
  };
  const cnt = recomputeBroadcastCounters(sampleJob);
  assert.equal(cnt.acceptedCount, 2);
  assert.equal(cnt.deliveredCount, 2);
  assert.equal(cnt.failedCount, 1);
  assert.equal(cnt.openedCount, 2);
  assert.equal(cnt.clickedCount, 1);

  const summary = computeNewsletterAnalyticsSummary({
    scheduledNewsletters: [{ id: 'c1', status: 'sent', stats: { totalSent: 2, delivered: 2, failed: 1, opened: 2, clicked: 1, unsubscribed: 0 } }],
    broadcasts: [sampleJob],
    sentNewsletters: [],
    logs: [],
    subscribers: [
      { email: 'a@test.com', subscribed: true, status: 'active' },
      { email: 'b@test.com', subscribed: true, status: 'active' },
      { email: 'unsub@test.com', subscribed: false, status: 'unsubscribed' },
    ],
  });
  assert.equal(summary.totalSent, 2);
  assert.equal(summary.totalDelivered, 2);
  assert.equal(summary.totalFailed, 1);
  assert.equal(summary.totalOpened, 2);
  assert.equal(summary.totalClicked, 1);
  assert.equal(summary.totalUnsubscribes, 1);
  assert.equal(summary.activeSubscribers, 2);
  assert.equal(summary.openRatePct, 100);
  assert.equal(summary.clickRatePct, 50);
  console.log('✅ Test 4 passed: Engagement webhook mapping & analytics summary math verified.');

  // 5. End-to-End Worker Integration: Scheduler Lifecycle, Cron Dispatch, Attachments, Reply-To & Analytics
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const ADMIN_KEY = 'test_admin_key_sched_2026';
  const WEBHOOK_SECRET = 'whsec_dGVzdF9zZWNyZXRfMjAyNl90b255Z2lzdHM=';
  const mockDb = createSchedulerMockD1();
  const capturedResendPayloads: any[] = [];

  // Mock timers so broadcast loops finish quickly
  (globalThis as any).setTimeout = ((fn: any, _ms?: number, ...args: any[]) => {
    return originalSetTimeout(fn, 0, ...args);
  }) as any;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.startsWith('https://api.resend.com/emails')) {
      const payload = JSON.parse(String(init?.body || '{}'));
      capturedResendPayloads.push(payload);
      return new Response(JSON.stringify({ id: `re_sched_${capturedResendPayloads.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as any;

  const env: any = {
    DB: mockDb,
    RESEND_API_KEY: 're_test_sched_key',
    RESEND_WEBHOOK_SECRET: WEBHOOK_SECRET,
    APPSTORE_SYNC_API_KEY: ADMIN_KEY,
    INTERNAL_CONTINUATION_SECRET: 'internal_cont_secret_2026',
    REPLY_TO: 'tonygiststv@tonygistsmail.name.ng',
  };
  const adminHeaders = {
    'Content-Type': 'application/json',
    'X-AppStore-API-Key': ADMIN_KEY,
  };
  const testCtx = { waitUntil: () => undefined, passThroughOnException: () => undefined } as any;

  try {
    // 5a. Import subscribers via CSV endpoint
    const importRes = await worker.fetch(
      new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/subscribers/import', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          csvText: 'reader1@gmail.com,Reader One\nreader2@yahoo.com,Reader Two\nreader1@gmail.com,Dup\ninvalid-email,Bad',
          category: 'allUpdates',
        }),
      }),
      env,
      testCtx
    );
    const importData: any = await importRes.json();
    assert.equal(importRes.status, 200);
    assert.equal(importData.importedCount, 2);
    assert.equal(importData.skippedDuplicate, 1);
    assert.equal(importData.skippedInvalid, 1);
    console.log('✅ Test 5a passed: Subscriber CSV import deduplicates & validates correctly.');

    // 5b. Create a future scheduled weekly campaign in Africa/Lagos
    const futureLagos = utcIsoToZonedParts(new Date(Date.now() + 3600_000).toISOString(), 'Africa/Lagos');
    const createRes = await worker.fetch(
      new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/scheduled', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'Weekly Digest #1',
          subject: 'Weekly Tech Briefing',
          heading: 'Top Tech Stories',
          body: '<h2>Highlights</h2><p>New release live today.</p>',
          buttonLabel: 'Read More',
          buttonUrl: 'https://tonygists.name.ng/blog',
          attachments: [
            {
              filename: 'guide.txt',
              contentType: 'text/plain',
              contentBase64: Buffer.from('TonyGists Guide', 'utf8').toString('base64'),
            },
          ],
          scheduleMode: 'scheduled',
          scheduledDate: futureLagos.dateStr,
          scheduledTime: futureLagos.timeStr,
          timezone: 'Africa/Lagos',
          recurrence: 'weekly',
        }),
      }),
      env,
      testCtx
    );
    const createData: any = await createRes.json();
    assert.equal(createRes.status, 200);
    assert.equal(createData.campaign.status, 'scheduled');
    assert.equal(createData.campaign.timezone, 'Africa/Lagos');
    assert.equal(createData.campaign.recurrence, 'weekly');
    const campaignId = createData.campaign.id;

    // 5c. Preview HTML renders cleanly with rich HTML + CTA
    const prevRes = await worker.fetch(
      new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/preview', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          subject: 'Weekly Tech Briefing',
          heading: 'Top Tech Stories',
          body: '<h2>Highlights</h2><p>New release live today.</p>',
          buttonLabel: 'Read More',
          buttonUrl: 'https://tonygists.name.ng/blog',
        }),
      }),
      env,
      testCtx
    );
    const prevData: any = await prevRes.json();
    assert.equal(prevRes.status, 200);
    assert.equal(prevData.html.includes('Highlights</h2>'), true);
    assert.equal(prevData.html.includes('<h2 style='), true);
    assert.equal(prevData.html.includes('Read More'), true);

    // 5d. Pause -> Resume -> Duplicate -> Cancel -> Delete lifecycle
    const pauseRes = await worker.fetch(
      new Request(`https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/scheduled/${campaignId}/pause`, {
        method: 'POST',
        headers: adminHeaders,
      }),
      env,
      testCtx
    );
    assert.equal((await pauseRes.json() as any).campaign.status, 'paused');

    const resumeRes = await worker.fetch(
      new Request(`https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/scheduled/${campaignId}/resume`, {
        method: 'POST',
        headers: adminHeaders,
      }),
      env,
      testCtx
    );
    assert.equal((await resumeRes.json() as any).campaign.status, 'scheduled');

    const dupRes = await worker.fetch(
      new Request(`https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/scheduled/${campaignId}/duplicate`, {
        method: 'POST',
        headers: adminHeaders,
      }),
      env,
      testCtx
    );
    const dupData: any = await dupRes.json();
    assert.equal(dupData.campaign.status, 'draft');

    await worker.fetch(
      new Request(`https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/scheduled/${dupData.campaign.id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      }),
      env,
      testCtx
    );
    console.log('✅ Test 5b-d passed: Create, Preview, Pause, Resume, Duplicate & Delete controls verified.');

    // 5e. Make campaign due in D1, invoke worker.scheduled() cron -> autonomous dispatch + recurring advancement!
    const storedRaw = mockDb.docs.get(`scheduledNewsletters::${campaignId}`);
    assert.ok(storedRaw);
    const parsedCampaign = JSON.parse(storedRaw.data);
    const pastIso = new Date(Date.now() - 120_000).toISOString();
    const pastParts = utcIsoToZonedParts(pastIso, 'Africa/Lagos');
    parsedCampaign.scheduledDate = pastParts.dateStr;
    parsedCampaign.scheduledTime = pastParts.timeStr;
    parsedCampaign.scheduledForUtc = pastIso;
    parsedCampaign.nextRunAtUtc = pastIso;
    mockDb.docs.set(`scheduledNewsletters::${campaignId}`, {
      ...storedRaw,
      data: JSON.stringify(parsedCampaign),
    });

    const waitUntilPromises: Promise<any>[] = [];
    await worker.scheduled({}, env, {
      waitUntil: (p: Promise<any>) => {
        waitUntilPromises.push(p);
      },
    });
    while (waitUntilPromises.length > 0) {
      const batch = waitUntilPromises.splice(0, waitUntilPromises.length);
      await Promise.allSettled(batch);
    }

    assert.equal(capturedResendPayloads.length, 2);
    assert.equal(capturedResendPayloads[0].from, 'Tonygists Digest <Digest@tonygists.name.ng>');
    assert.equal(capturedResendPayloads[0].reply_to, 'tonygiststv@tonygistsmail.name.ng');
    assert.equal(Array.isArray(capturedResendPayloads[0].attachments), true);
    assert.equal(capturedResendPayloads[0].attachments[0].filename, 'guide.txt');

    // Verify campaign stats updated AND weekly nextRunAtUtc advanced into future
    const afterCronRaw = mockDb.docs.get(`scheduledNewsletters::${campaignId}`);
    const afterCron = JSON.parse(afterCronRaw!.data);
    assert.equal(afterCron.stats.totalSent, 2);
    assert.equal(afterCron.status, 'scheduled');
    assert.ok(Date.parse(afterCron.nextRunAtUtc) > Date.now());
    assert.equal(afterCron.history.length, 1);

    // 5f. Simulate delivered + opened + clicked webhook events for re_sched_1
    for (const evtType of ['email.delivered', 'email.opened', 'email.clicked']) {
      const rawBody = JSON.stringify({
        type: evtType,
        data: { email_id: 're_sched_1', to: ['reader1@gmail.com'] },
      });
      const svixId = `msg_${evtType}_${Date.now()}`;
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = signResendWebhook(WEBHOOK_SECRET, svixId, ts, rawBody);
      const whRes = await worker.fetch(
        new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'svix-id': svixId,
            'svix-timestamp': ts,
            'svix-signature': sig,
          },
          body: rawBody,
        }),
        env,
        testCtx
      );
      assert.equal(whRes.status, 200);
    }

    const analyticsRes = await worker.fetch(
      new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/analytics', {
        headers: adminHeaders,
      }),
      env,
      testCtx
    );
    const analyticsData: any = await analyticsRes.json();
    assert.equal(analyticsData.success, true);
    assert.equal(analyticsData.summary.totalSent, 2);
    assert.equal(analyticsData.summary.totalDelivered, 1);
    assert.equal(analyticsData.summary.totalOpened, 1);
    assert.equal(analyticsData.summary.totalClicked, 1);
    console.log('✅ Test 5e-f passed: Autonomous Cron dispatch, Reply-To header, attachments, recurrence & open/click analytics verified.');
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }

  // 6. Parity & Config Assertions across server.ts, worker.ts, functions/api/[[catchall]].ts, wrangler.worker.jsonc
  const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf-8');
  const workerSrc = fs.readFileSync(path.join(process.cwd(), 'worker.ts'), 'utf-8');
  const pagesSrc = fs.readFileSync(path.join(process.cwd(), 'functions/api/[[catchall]].ts'), 'utf-8');
  const wranglerWorker = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'wrangler.worker.jsonc'), 'utf-8'));

  assert.equal(wranglerWorker.triggers.crons.includes('* * * * *'), true);
  for (const route of ['/api/newsletter/scheduled', '/api/newsletter/analytics', '/api/newsletter/subscribers/import']) {
    assert.equal(serverSrc.includes(route), true, `server.ts missing ${route}`);
    assert.equal(workerSrc.includes(route), true, `worker.ts missing ${route}`);
    assert.equal(pagesSrc.includes(route), true, `pages function missing ${route}`);
  }
  assert.equal(serverSrc.includes('isGenericSystemSenderName'), true);
  assert.equal(workerSrc.includes('isGenericSystemSenderNameWorker'), true);
  assert.equal(pagesSrc.includes('isGenericSystemSenderNamePages'), true);
  console.log('✅ Test 6 passed: Express, Worker Cron, Pages Functions, and wrangler.worker.jsonc parity verified.');

  // 7. Regression tests: Never send bare "<email>" or generic "System" display name in From header
  {
    const mockDb = createSchedulerMockD1();
    const senderPayloads: any[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://api.resend.com/emails')) {
        senderPayloads.push(JSON.parse(String(init?.body || '{}')));
        return new Response(JSON.stringify({ id: `re_sender_${senderPayloads.length}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      const senderCases = [
        {
          envOverrides: { RESEND_FROM_EMAIL: '<news@tonygists.name.ng>', FROM_NAME: '' },
          expectedFrom: 'Tonygists Digest <news@tonygists.name.ng>',
        },
        {
          envOverrides: { RESEND_FROM_EMAIL: 'System <news@tonygists.name.ng>', FROM_NAME: 'System' },
          expectedFrom: 'Tonygists Digest <news@tonygists.name.ng>',
        },
        {
          envOverrides: { RESEND_FROM_EMAIL: 'news@tonygists.name.ng', FROM_NAME: 'System' },
          expectedFrom: 'Tonygists Digest <news@tonygists.name.ng>',
        },
        {
          envOverrides: { RESEND_FROM_EMAIL: 'Tonygists Media Hub <news@tonygists.name.ng>', FROM_NAME: '' },
          expectedFrom: 'Tonygists Media Hub <news@tonygists.name.ng>',
        },
      ];

      const ctx = { waitUntil: () => {} };
      for (let i = 0; i < senderCases.length; i++) {
        const sc = senderCases[i];
        const caseEnv: any = {
          DB: mockDb,
          APPSTORE_SYNC_API_KEY: 'test_admin_key_123',
          ADMIN_EMAIL: 'tonygists@gmail.com',
          RESEND_API_KEY: 're_test_key',
          ...sc.envOverrides,
        };
        const res = await worker.fetch(
          new Request('https://tonygists-media-tech-hub.tonygiststv.workers.dev/api/newsletter/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-AppStore-API-Key': 'test_admin_key_123',
            },
            body: JSON.stringify({
              subject: `Sender Check ${i + 1}`,
              heading: 'TONYGISTS KEEP',
              body: '<p>Hello reader</p>',
              sendToMode: 'specificEmail',
              specificRecipientEmail: 'tony@tonygists.name.ng',
            }),
          }),
          caseEnv,
          ctx
        );
        assert.equal(res.status, 200);
        assert.equal(senderPayloads[i].from, sc.expectedFrom);
      }
      console.log('✅ Test 7 passed: Hardened sender resolution blocks missing/<email>-only/System display names.');
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
}

runTests().catch((err) => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
