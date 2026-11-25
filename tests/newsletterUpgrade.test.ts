import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeBatchDistributionPlan,
  formatNewsletterBodyForEmail,
  utcIsoToZonedParts,
} from '../src/lib/newsletterScheduling';
import {
  buildNewsletterReportCsv,
  computeMultiBatchDashboardMetrics,
} from '../src/lib/newsletterHelpers';
import worker from '../worker';

function createUpgradeMockD1() {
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
  const campaignPlans = new Map<string, any>();
  const campaignRecipients = new Map<string, any>();

  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  return {
    docs,
    subscribers,
    suppressions,
    newsletterLogs,
    campaignPlans,
    campaignRecipients,
    prepare(sql: string) {
      let args: any[] = [];
      const stmt = {
        bind(...params: any[]) {
          args = params;
          return stmt;
        },
        async run() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^CREATE TABLE/i.test(norm) || /^CREATE INDEX/i.test(norm) || /^ALTER TABLE/i.test(norm)) {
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
            const [id, subscriber_email, content_id, content_type, status, message_id, error_details, sent_at] = args;
            newsletterLogs.set(String(id), {
              id,
              subscriber_email,
              content_id,
              content_type,
              status,
              message_id,
              error_details,
              sent_at,
            });
            return { success: true };
          }
          if (/^INSERT INTO newsletter_campaigns/i.test(norm)) {
            const [
              id,
              title,
              subject,
              status,
              timezone,
              scheduled_at,
              next_batch_at,
              recurrence,
              batch_size,
              batch_interval_minutes,
              total_subscribers,
              total_batches,
              current_batch,
              sent_count,
              delivered_count,
              failed_count,
              pending_count,
              max_retries,
              created_at,
              updated_at,
            ] = args;
            campaignPlans.set(String(id), {
              id,
              title,
              subject,
              status,
              timezone,
              scheduled_at,
              next_batch_at,
              recurrence,
              batch_size,
              batch_interval_minutes,
              total_subscribers,
              total_batches,
              current_batch,
              sent_count,
              delivered_count,
              failed_count,
              pending_count,
              max_retries,
              created_at,
              updated_at,
            });
            return { success: true };
          }
          if (/^INSERT INTO newsletter_campaign_recipients/i.test(norm)) {
            const [
              id,
              campaign_id,
              batch_id,
              email,
              serial_number,
              status,
              resend_message_id,
              attempts,
              last_error,
              sent_at,
              delivered_at,
              updated_at,
            ] = args;
            const prev = campaignRecipients.get(String(id));
            campaignRecipients.set(String(id), {
              id,
              campaign_id,
              batch_id,
              email,
              serial_number,
              status,
              resend_message_id: resend_message_id ?? prev?.resend_message_id ?? null,
              attempts,
              last_error,
              sent_at: sent_at ?? prev?.sent_at ?? null,
              delivered_at: delivered_at ?? prev?.delivered_at ?? null,
              updated_at,
            });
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
            const limit = Number(args[1] ?? 10000);
            const offset = Number(args[2] ?? 0);
            const matched = Array.from(docs.values()).filter((d) => d.collection === col);
            return { results: matched.slice(offset, offset + limit).map((d) => ({ id: d.id, data: d.data })) };
          }
          if (/FROM subscribers/i.test(norm)) {
            const limit = Number(args[0] ?? 10000);
            const offset = Number(args[1] ?? 0);
            return { results: Array.from(subscribers.values()).slice(offset, offset + limit) };
          }
          if (/FROM suppression_registry/i.test(norm)) {
            return { results: Array.from(suppressions.values()) };
          }
          if (/FROM newsletter_campaign_plans/i.test(norm)) {
            return { results: Array.from(campaignPlans.values()) };
          }
          if (/FROM newsletter_campaign_recipients/i.test(norm)) {
            return { results: Array.from(campaignRecipients.values()) };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

function seedSubscribers(mockDb: ReturnType<typeof createUpgradeMockD1>, count: number) {
  const now = new Date('2026-01-01T00:00:00.000Z').toISOString();
  for (let i = 1; i <= count; i++) {
    const padded = String(i).padStart(4, '0');
    const email = `sub${padded}@example.com`;
    const id = email.replace(/[^a-z0-9]+/g, '_');
    const subData = {
      id,
      email,
      name: `Subscriber ${i}`,
      subscribed: true,
      status: 'active',
      subscribedAt: now,
      createdAt: now,
      updatedAt: now,
      preferences: { allUpdates: true },
    };
    mockDb.subscribers.set(id, {
      id,
      email,
      name: subData.name,
      data: JSON.stringify(subData),
      status: 'active',
      subscribed_at: now,
      updated_at: now,
    });
  }
}

async function flushWaitUntil(list: Promise<any>[]) {
  while (list.length > 0) {
    const batch = list.splice(0, list.length);
    await Promise.allSettled(batch);
  }
}

async function runTests() {
  console.log('Running TonyGists Newsletter Upgrade Test Suite (Tests 1-7)...\n');

  const ADMIN_KEY = 'test_upgrade_admin_key_2026';
  const adminHeaders = {
    'Content-Type': 'application/json',
    'X-AppStore-API-Key': ADMIN_KEY,
  };
  const baseEnv = (mockDb: any): any => ({
    DB: mockDb,
    RESEND_API_KEY: 're_test_upgrade_key',
    APPSTORE_SYNC_API_KEY: ADMIN_KEY,
    INTERNAL_CONTINUATION_SECRET: 'internal_cont_upgrade_2026',
    REPLY_TO: 'tonygiststv@tonygistsmail.name.ng',
  });

  // --------------------------------------------------------------------------
  // TEST 1: Batch Distribution Calculation & Multi-Batch Plan for 1,361 subs
  // --------------------------------------------------------------------------
  const plan1361 = computeBatchDistributionPlan(1361, 200);
  assert.equal(plan1361.totalEligible, 1361);
  assert.equal(plan1361.targetRecipientCount, 1361);
  assert.equal(plan1361.totalBatches, 7);
  for (let i = 0; i < 6; i++) {
    assert.equal(plan1361.batches[i].recipientCount, 200);
    assert.equal(plan1361.batches[i].startSerial, i * 200 + 1);
    assert.equal(plan1361.batches[i].endSerial, (i + 1) * 200);
  }
  assert.equal(plan1361.batches[6].startSerial, 1201);
  assert.equal(plan1361.batches[6].endSerial, 1361);
  assert.equal(plan1361.batches[6].recipientCount, 161);

  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  (globalThis as any).setTimeout = ((fn: any, _ms?: number, ...args: any[]) => originalSetTimeout(fn, 0, ...args)) as any;

  try {
    {
      const mockDb = createUpgradeMockD1();
      seedSubscribers(mockDb, 1361);
      const sentPayloads: any[] = [];
      const waitUntilPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitUntilPromises.push(p), passThroughOnException: () => undefined };

      const env = baseEnv(mockDb);
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('https://api.resend.com/emails')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          sentPayloads.push(payload);
          return new Response(JSON.stringify({ id: `re_1361_${sentPayloads.length}` }), { status: 200 });
        }
        if (urlStr.includes('/continue')) {
          return worker.fetch(new Request(urlStr, { method: 'POST', headers: init?.headers, body: init?.body }), env, ctx);
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      const res = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/start-plan', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Batch 1361 Test',
            heading: 'Batch 1361',
            body: '<p>Testing 1,361 active subscribers.</p>',
            batchSize: 200,
            batchIntervalMinutes: 10,
            maxRetries: 2,
          }),
        }),
        env,
        ctx
      );
      const data: any = await res.json();
      await flushWaitUntil(waitUntilPromises);

      assert.equal(res.status, 200);
      assert.equal(data.success, true);
      assert.equal(data.plan.totalSubscribers, 1361);
      assert.equal(data.plan.totalBatches, 7);
      assert.equal(data.plan.batches[6].recipientCount, 161);
      assert.equal(sentPayloads.length, 200);
      assert.equal(sentPayloads[0].from, 'Tonygists Digest <Digest@tonygists.name.ng>');
      assert.equal(sentPayloads[0].reply_to, 'tonygiststv@tonygistsmail.name.ng');
      assert.equal(sentPayloads[0].to[0], 'sub0001@example.com');
      assert.equal(sentPayloads[199].to[0], 'sub0200@example.com');
      console.log('✅ Test 1 passed: 1,361 subscribers split into 7 batches (6x200 + 1x161) and Batch 1 sent cleanly.');
    }

    // ------------------------------------------------------------------------
    // TEST 2: Custom Subscriber Range Sending (e.g. 109–200)
    // ------------------------------------------------------------------------
    {
      const mockDb = createUpgradeMockD1();
      seedSubscribers(mockDb, 220);
      const sentEmails: string[] = [];
      const waitUntilPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitUntilPromises.push(p), passThroughOnException: () => undefined };

      const env = baseEnv(mockDb);
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('https://api.resend.com/emails')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          sentEmails.push(payload.to[0]);
          return new Response(JSON.stringify({ id: `re_range_${sentEmails.length}` }), { status: 200 });
        }
        if (urlStr.includes('/continue')) {
          return worker.fetch(new Request(urlStr, { method: 'POST', headers: init?.headers, body: init?.body }), env, ctx);
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      const res = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/start-plan', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Range 109-200 Briefing',
            body: '<p>Targeted slice.</p>',
            batchSize: 100,
            startSerial: 109,
            endSerial: 200,
            batchIntervalMinutes: 0,
          }),
        }),
        env,
        ctx
      );
      const data: any = await res.json();
      await flushWaitUntil(waitUntilPromises);

      assert.equal(res.status, 200);
      assert.equal(data.plan.targetSubscribers, 92);
      assert.equal(sentEmails.length, 92);
      assert.equal(sentEmails[0], 'sub0109@example.com');
      assert.equal(sentEmails[sentEmails.length - 1], 'sub0200@example.com');
      assert.equal(sentEmails.includes('sub0108@example.com'), false);
      assert.equal(sentEmails.includes('sub0201@example.com'), false);
      console.log('✅ Test 2 passed: Custom range 109–200 sent strictly to 92 targeted recipients.');
    }

    // ------------------------------------------------------------------------
    // TEST 3: Scheduled Campaign with Batch Interval (Africa/Lagos)
    // ------------------------------------------------------------------------
    {
      const mockDb = createUpgradeMockD1();
      seedSubscribers(mockDb, 12);
      const sentEmails: string[] = [];
      const waitUntilPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitUntilPromises.push(p), passThroughOnException: () => undefined };

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('https://api.resend.com/emails')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          sentEmails.push(payload.to[0]);
          return new Response(JSON.stringify({ id: `re_sched_batch_${sentEmails.length}` }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      const futureParts = utcIsoToZonedParts(new Date(Date.now() + 3600_000).toISOString(), 'Africa/Lagos');
      const createRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/scheduled', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            title: 'Timed Batch Campaign',
            subject: 'Scheduled Multi-Batch',
            body: '<p>Timed batch delivery</p>',
            scheduleMode: 'scheduled',
            scheduledDate: futureParts.dateStr,
            scheduledTime: futureParts.timeStr,
            timezone: 'Africa/Lagos',
            recurrence: 'none',
            batchSize: 5,
            batchIntervalMinutes: 5,
            maxRetries: 2,
          }),
        }),
        baseEnv(mockDb),
        ctx
      );
      const createData: any = await createRes.json();
      assert.equal(createRes.status, 200);
      assert.equal(createData.campaign.totalBatches, 3);
      assert.equal(createData.campaign.batchSize, 5);
      assert.equal(createData.campaign.batchIntervalMinutes, 5);
      const campId = createData.campaign.id;

      // Make scheduled campaign due right now
      const stored = mockDb.docs.get(`scheduledNewsletters::${campId}`)!;
      const campObj = JSON.parse(stored.data);
      const dueIso = new Date(Date.now() - 60_000).toISOString();
      campObj.scheduledForUtc = dueIso;
      campObj.nextRunAtUtc = dueIso;
      mockDb.docs.set(`scheduledNewsletters::${campId}`, { ...stored, data: JSON.stringify(campObj) });

      await worker.scheduled({}, baseEnv(mockDb), ctx);
      await flushWaitUntil(waitUntilPromises);

      // Batch 1 (5 subscribers) sent; Batch 2 scheduled +5 min ahead
      assert.equal(sentEmails.length, 5);
      const updatedCamp1 = JSON.parse(mockDb.docs.get(`scheduledNewsletters::${campId}`)!.data);
      const linkedPlanId = updatedCamp1.linkedBatchPlanId;
      assert.ok(linkedPlanId);
      const planAfterB1 = JSON.parse(mockDb.docs.get(`newsletterBatchCampaigns::${linkedPlanId}`)!.data);
      assert.equal(planAfterB1.status, 'scheduled');
      assert.equal(planAfterB1.currentBatch, 1);
      assert.equal(planAfterB1.batches[0].status, 'completed');
      assert.equal(planAfterB1.batches[1].status, 'scheduled');
      assert.ok(Date.parse(planAfterB1.nextBatchAtUtc) > Date.now());

      // Tick prematurely -> must NOT send Batch 2 yet
      await worker.scheduled({}, baseEnv(mockDb), ctx);
      await flushWaitUntil(waitUntilPromises);
      assert.equal(sentEmails.length, 5);

      // Advance Batch 2 timestamp into past -> Batch 2 (5 subscribers) dispatches cleanly
      planAfterB1.batches[1].scheduledForUtc = new Date(Date.now() - 10_000).toISOString();
      planAfterB1.nextBatchAtUtc = planAfterB1.batches[1].scheduledForUtc;
      mockDb.docs.set(`newsletterBatchCampaigns::${linkedPlanId}`, {
        collection: 'newsletterBatchCampaigns',
        id: linkedPlanId,
        data: JSON.stringify(planAfterB1),
        updated_at: new Date().toISOString(),
      });

      await worker.scheduled({}, baseEnv(mockDb), ctx);
      await flushWaitUntil(waitUntilPromises);
      assert.equal(sentEmails.length, 10);

      // Advance Batch 3 timestamp into past -> final 2 subscribers dispatch & campaign completes
      const planAfterB2 = JSON.parse(mockDb.docs.get(`newsletterBatchCampaigns::${linkedPlanId}`)!.data);
      planAfterB2.batches[2].scheduledForUtc = new Date(Date.now() - 10_000).toISOString();
      planAfterB2.nextBatchAtUtc = planAfterB2.batches[2].scheduledForUtc;
      mockDb.docs.set(`newsletterBatchCampaigns::${linkedPlanId}`, {
        collection: 'newsletterBatchCampaigns',
        id: linkedPlanId,
        data: JSON.stringify(planAfterB2),
        updated_at: new Date().toISOString(),
      });

      await worker.scheduled({}, baseEnv(mockDb), ctx);
      await flushWaitUntil(waitUntilPromises);
      assert.equal(sentEmails.length, 12);

      const finalCamp = JSON.parse(mockDb.docs.get(`scheduledNewsletters::${campId}`)!.data);
      assert.equal(finalCamp.status, 'completed');
      assert.equal(finalCamp.currentBatch, 3);
      console.log('✅ Test 3 passed: Scheduled multi-batch campaign respects Africa/Lagos & 5m intervals end-to-end.');
    }

    // ------------------------------------------------------------------------
    // TEST 4: Failed Delivery Retry (Retry ONLY Failed Recipients, No Duplicates)
    // ------------------------------------------------------------------------
    {
      const mockDb = createUpgradeMockD1();
      seedSubscribers(mockDb, 5);
      const waitUntilPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitUntilPromises.push(p), passThroughOnException: () => undefined };

      const attemptsByEmail = new Map<string, number>();
      let allowSub3Success = false;

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('https://api.resend.com/emails')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          const to = String(payload.to[0]);
          const count = (attemptsByEmail.get(to) || 0) + 1;
          attemptsByEmail.set(to, count);

          // sub0002 succeeds on 2nd retry (transient 500 on first attempt)
          if (to === 'sub0002@example.com' && count === 1) {
            return new Response(JSON.stringify({ message: 'Transient 500 outage' }), { status: 500 });
          }
          // sub0003 persistently rate-limited until manual Retry Failed Only
          if (to === 'sub0003@example.com' && !allowSub3Success) {
            return new Response(JSON.stringify({ message: '429 rate limited' }), { status: 429 });
          }
          return new Response(JSON.stringify({ id: `re_retry_${to}_${count}` }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      const startRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/start-plan', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Retry Safety Check',
            body: '<p>Check retry behavior.</p>',
            batchSize: 5,
            maxRetries: 2,
          }),
        }),
        baseEnv(mockDb),
        ctx
      );
      const startData: any = await startRes.json();
      await flushWaitUntil(waitUntilPromises);

      const planId = startData.plan.id;
      const listAfterRun = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/campaigns', { headers: adminHeaders }),
        baseEnv(mockDb),
        ctx
      );
      const listJson: any = await listAfterRun.json();
      const planObj = listJson.campaigns.find((c: any) => c.id === planId);
      assert.equal(planObj.status, 'partially_failed');
      assert.equal(planObj.sentCount, 4);
      assert.equal(planObj.failedCount, 1);
      // sub0002 retried automatically once and succeeded (2 attempts total)
      assert.equal(attemptsByEmail.get('sub0002@example.com'), 2);
      // sub0001 succeeded once and was never duplicated
      assert.equal(attemptsByEmail.get('sub0001@example.com'), 1);

      // Verify SQL ledger recorded exact per-recipient statuses
      const ledgerRows = Array.from(mockDb.campaignRecipients.values());
      const sub3Ledger = ledgerRows.find((r) => r.email === 'sub0003@example.com');
      assert.equal(sub3Ledger?.status, 'failed');

      // Now fix provider for sub0003 and invoke retry-failed
      allowSub3Success = true;
      const retryRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/batches/campaigns/${planId}/retry-failed`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        baseEnv(mockDb),
        ctx
      );
      const retryData: any = await retryRes.json();
      await flushWaitUntil(waitUntilPromises);

      assert.equal(retryRes.status, 200);
      assert.equal(retryData.retriedCount, 1);
      // Already delivered recipients MUST NOT receive duplicate sends!
      assert.equal(attemptsByEmail.get('sub0001@example.com'), 1);
      assert.equal(attemptsByEmail.get('sub0002@example.com'), 2);
      assert.equal(attemptsByEmail.get('sub0004@example.com'), 1);
      assert.equal(attemptsByEmail.get('sub0005@example.com'), 1);

      const afterRetryList = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/campaigns', { headers: adminHeaders }),
        baseEnv(mockDb),
        ctx
      );
      const finalPlan = ((await afterRetryList.json()) as any).campaigns.find((c: any) => c.id === planId);
      assert.equal(finalPlan.status, 'completed');
      assert.equal(finalPlan.sentCount, 5);
      assert.equal(finalPlan.failedCount, 0);
      console.log('✅ Test 4 passed: Automatic retries & Resend Failed Only send zero duplicate emails.');
    }

    // ------------------------------------------------------------------------
    // TEST 5 & 6: Pause, Resume & Persistence Across Reload + CSV Report
    // ------------------------------------------------------------------------
    {
      const mockDb = createUpgradeMockD1();
      seedSubscribers(mockDb, 10);
      const deliveredSet = new Set<string>();
      const waitUntilPromises: Promise<any>[] = [];
      const ctx = { waitUntil: (p: Promise<any>) => waitUntilPromises.push(p), passThroughOnException: () => undefined };

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        if (urlStr.startsWith('https://api.resend.com/emails')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          deliveredSet.add(payload.to[0]);
          return new Response(JSON.stringify({ id: `re_pause_${deliveredSet.size}` }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as any;

      const startRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/start-plan', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Pause Resume Persist',
            body: '<p>Pause and resume</p>',
            batchSize: 5,
            batchIntervalMinutes: 15,
          }),
        }),
        baseEnv(mockDb),
        ctx
      );
      const startData: any = await startRes.json();
      await flushWaitUntil(waitUntilPromises);
      const planId = startData.plan.id;

      // Pause after Batch 1 completes
      const pauseRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/batches/campaigns/${planId}/pause`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        baseEnv(mockDb),
        ctx
      );
      const pauseData: any = await pauseRes.json();
      assert.equal(pauseData.plan.status, 'paused');

      // Reload state from D1 ("refresh page" check)
      const reloadRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/batches/campaigns', { headers: adminHeaders }),
        baseEnv(mockDb),
        ctx
      );
      const reloadedPlan = ((await reloadRes.json()) as any).campaigns.find((c: any) => c.id === planId);
      assert.equal(reloadedPlan.status, 'paused');
      const dashMetrics = computeMultiBatchDashboardMetrics(reloadedPlan);
      assert.equal(dashMetrics.sentCount, 5);
      assert.equal(dashMetrics.pendingCount, 5);
      assert.equal(dashMetrics.deliveryPercentage, 50);

      // Resume -> sends Batch 2 (5 recipients) without duplicating Batch 1
      const resumeRes = await worker.fetch(
        new Request(`https://www.tonygists.name.ng/api/newsletter/batches/campaigns/${planId}/resume`, {
          method: 'POST',
          headers: adminHeaders,
        }),
        baseEnv(mockDb),
        ctx
      );
      assert.equal(resumeRes.status, 200);
      await flushWaitUntil(waitUntilPromises);
      assert.equal(deliveredSet.size, 10);

      const csv = buildNewsletterReportCsv(
        [{ email: 'sub0001@example.com', status: 'delivered', resendMessageId: 're_1' }],
        { campaignId: planId, subject: 'Pause Resume Persist' }
      );
      assert.equal(csv.includes('Confirmed Delivered'), true);
      assert.equal(csv.includes('sub0001@example.com'), true);
      console.log('✅ Test 5 & 6 passed: Pause, Resume, D1 reload persistence, dashboard metrics & CSV export verified.');
    }

    // ------------------------------------------------------------------------
    // TEST 7: Light/Dark Preview Readability, Contrast & UI/Parity Assertions
    // ------------------------------------------------------------------------
    {
      const mockDb = createUpgradeMockD1();
      const ctx = { waitUntil: () => undefined, passThroughOnException: () => undefined };
      const lowContrastBody = '<p style="color:#111111;background-color:#ffffff;">Readable body check</p>';

      const lightRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/preview', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Contrast Check',
            body: lowContrastBody,
            theme: 'light',
          }),
        }),
        baseEnv(mockDb),
        ctx
      );
      const lightJson: any = await lightRes.json();
      assert.equal(lightRes.status, 200);
      assert.equal(lightJson.html.includes('font-size: 16px'), true);
      assert.equal(lightJson.html.includes('line-height: 1.7'), true);
      assert.equal(lightJson.html.includes('#1e293b'), true);

      const darkRes = await worker.fetch(
        new Request('https://www.tonygists.name.ng/api/newsletter/preview', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            subject: 'Contrast Check Dark',
            body: lowContrastBody,
            theme: 'dark',
          }),
        }),
        baseEnv(mockDb),
        ctx
      );
      const darkJson: any = await darkRes.json();
      assert.equal(darkRes.status, 200);
      assert.equal(darkJson.html.includes('#0f172a'), true);
      assert.equal(darkJson.html.includes('#e2e8f0'), true);
      // Verify unreadable dark text color #111111 was neutralized on dark theme
      assert.equal(darkJson.html.includes('#111111'), false);

      const darkFormatted = formatNewsletterBodyForEmail(lowContrastBody, { theme: 'dark' });
      assert.equal(darkFormatted.includes('#e2e8f0'), true);
      assert.equal(darkFormatted.includes('#111111'), false);

      // Verify required UI headings, buttons, and parity across all 3 runtimes
      const batchUiSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/admin/NewsletterBatchSection.tsx'), 'utf-8');
      const schedUiSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/admin/NewsletterSchedulingSection.tsx'), 'utf-8');
      const dashUiSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/DashboardView.tsx'), 'utf-8');

      assert.equal(batchUiSrc.includes('BATCH NEWSLETTER DELIVERY'), true);
      assert.equal(batchUiSrc.includes('Light Background'), true);
      assert.equal(batchUiSrc.includes('Dark Background'), true);

      assert.equal(schedUiSrc.includes('NEWSLETTER DELIVERY SCHEDULE'), true);
      assert.equal(schedUiSrc.includes('CONFIRM NEWSLETTER SCHEDULE'), true);
      assert.equal(schedUiSrc.includes('A. SEND IMMEDIATELY'), true);
      assert.equal(schedUiSrc.includes('B. SCHEDULE FOR LATER'), true);
      assert.equal(schedUiSrc.includes('Resend Failed Only'), true);
      assert.equal(schedUiSrc.includes('Light Background'), true);
      assert.equal(schedUiSrc.includes('Dark Background'), true);

      assert.equal(dashUiSrc.includes('Light Background'), true);
      assert.equal(dashUiSrc.includes('Dark Background'), true);

      const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf-8');
      const workerSrc = fs.readFileSync(path.join(process.cwd(), 'worker.ts'), 'utf-8');
      const pagesSrc = fs.readFileSync(path.join(process.cwd(), 'functions/api/[[catchall]].ts'), 'utf-8');
      for (const route of ['/api/newsletter/batches/start-plan', '/api/newsletter/batches/campaigns', '/retry-failed']) {
        assert.equal(serverSrc.includes(route), true, `server.ts missing ${route}`);
        assert.equal(workerSrc.includes(route), true, `worker.ts missing ${route}`);
        assert.equal(pagesSrc.includes(route), true, `pages function missing ${route}`);
      }
      console.log('✅ Test 7 passed: Light/Dark preview readability, UI labels & Express/Worker/Pages parity verified.');
    }
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }
}

runTests().catch((err) => {
  console.error('❌ Newsletter Upgrade test suite failed:', err);
  process.exit(1);
});
