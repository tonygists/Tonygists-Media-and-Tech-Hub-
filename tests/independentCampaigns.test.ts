import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  INDEPENDENT_CAMPAIGN_KIND,
  getUtcDateKey,
  isIndependentCampaignDoc,
  isDailyQuotaError,
  buildDailyQuotaState,
  canDispatchUnderDailyQuota,
  filterPendingRecipientsForSend,
  filterRetryableFailedRecipients,
  projectLegacyBroadcastAsCampaign,
  computeCampaignMetricsFromRecipients,
  buildIndependentCampaignsSummary,
  type IndependentCampaignRecipient,
} from '../src/lib/newsletterCampaigns';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import { NewsletterSchedulingSection } from '../src/components/admin/NewsletterSchedulingSection';
import { NewsletterCampaignsPanel } from '../src/components/admin/NewsletterCampaignsPanel';

const TEST_ADMIN_KEY = 'test-admin-api-key-campaigns-2026';

function createMockD1() {
  const store = new Map<string, Map<string, any>>();
  const getCol = (col: string) => {
    if (!store.has(col)) store.set(col, new Map());
    return store.get(col)!;
  };
  return {
    store,
    getDoc(col: string, id: string) {
      return getCol(col).get(id) ? JSON.parse(JSON.stringify(getCol(col).get(id))) : null;
    },
    setDoc(col: string, id: string, data: any) {
      getCol(col).set(id, JSON.parse(JSON.stringify({ ...data, id })));
    },
    prepare(sql: string) {
      const bound: any[] = [];
      const stmt = {
        bind(...args: any[]) {
          bound.length = 0;
          bound.push(...args);
          return stmt;
        },
        async run() {
          const upper = sql.toUpperCase();
          if (upper.includes('INSERT INTO DOCUMENTS') || upper.includes('REPLACE INTO DOCUMENTS')) {
            const [collection, id, dataStr] = bound;
            if (collection && id && typeof dataStr === 'string') {
              getCol(String(collection)).set(String(id), JSON.parse(dataStr));
            }
          } else if (upper.includes('DELETE FROM DOCUMENTS')) {
            const [collection, id] = bound;
            if (collection && id) getCol(String(collection)).delete(String(id));
          }
          return { success: true };
        },
        async first() {
          const upper = sql.toUpperCase();
          if (upper.includes('FROM DOCUMENTS') && bound.length >= 2) {
            const col = getCol(String(bound[0]));
            const doc = col.get(String(bound[1]));
            if (!doc) return null;
            return { id: String(bound[1]), data: JSON.stringify(doc) };
          }
          return null;
        },
        async all() {
          const upper = sql.toUpperCase();
          if (upper.includes('FROM DOCUMENTS') && bound.length >= 1) {
            const col = getCol(String(bound[0]));
            const results = Array.from(col.entries()).map(([id, doc]) => ({
              id,
              collection: String(bound[0]),
              data: JSON.stringify(doc),
            }));
            return { results };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
    async batch(stmts: any[]) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function buildPausedCampaignAFixture() {
  const recipients: any[] = [];
  for (let i = 1; i <= 358; i++) {
    recipients.push({
      id: `sub_sent_${i}`,
      email: `sent${i}@example.com`,
      status: 'Accepted by Resend',
      resendMessageId: `msg_sent_${i}`,
      attempts: 1,
      sentAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    });
  }
  for (let i = 1; i <= 2; i++) {
    recipients.push({
      id: `sub_fail_${i}`,
      email: `failed${i}@example.com`,
      status: 'Failed',
      lastError: 'Temporary failure',
      attempts: 1,
      updatedAt: '2026-12-20T10:05:00.000Z',
    });
  }
  for (let i = 1; i <= 1002; i++) {
    recipients.push({
      id: `sub_pend_${i}`,
      email: `pending${i}@example.com`,
      status: 'Queued',
      attempts: 0,
      updatedAt: '2026-12-20T10:05:00.000Z',
    });
  }
  return {
    id: 'bcast_paused_legacy_a',
    title: 'Legacy Paused Broadcast A',
    subject: 'Important Hub Update',
    heading: 'Important Hub Update',
    body: '<p>Hello subscribers</p>',
    category: 'allUpdates',
    sendToMode: 'entireAudience',
    status: 'Paused',
    pausedReason: 'daily_limit',
    errorMessage: 'Daily email sending quota exceeded',
    totalRecipients: 1362,
    totalCandidatesCount: 1370,
    eligibleCount: 1362,
    preExcludedCount: 8,
    unsubscribedExcludedCount: 8,
    acceptedCount: 358,
    deliveredCount: 0,
    failedCount: 2,
    bouncedCount: 0,
    pendingCount: 1002,
    processedCount: 360,
    startTime: '2026-12-20T09:00:00.000Z',
    lastUpdatedAt: '2026-12-20T10:05:00.000Z',
    recipients,
  };
}

test('1. Preserved paused campaign projection matches exact 1,370 / 1,362 / 358 / 2 / 1,002 / 8 / 26% metrics', () => {
  const fixture = buildPausedCampaignAFixture();
  const snapshotBefore = JSON.stringify(fixture);
  const projected = projectLegacyBroadcastAsCampaign(fixture);
  assert.ok(projected);
  assert.equal(projected.sourceType, 'legacy_broadcast');
  assert.equal(projected.readOnlyStructure, true);
  assert.equal(projected.status, 'paused');
  assert.equal(projected.pausedReason, 'daily_limit');
  assert.equal(projected.totalRecipients, 1370);
  assert.equal(projected.eligibleCount, 1362);
  assert.equal(projected.sentCount, 358);
  assert.equal(projected.failedCount, 2);
  assert.equal(projected.pendingCount, 1002);
  assert.equal(projected.excludedCount, 8);
  assert.equal(projected.processedCount, 360);
  assert.equal(projected.progressPct, 26);
  // Ensure projection never mutates source record
  assert.equal(JSON.stringify(fixture), snapshotBefore);
});

test('2. Duplicate prevention, retry-failed scoping, and batch cursor doc isolation helpers', () => {
  assert.equal(isIndependentCampaignDoc({ id: 'hdg_cursor', highestCompletedPosition: 1177 }), false);
  assert.equal(isIndependentCampaignDoc({ id: 'cmp_1', campaignKind: INDEPENDENT_CAMPAIGN_KIND }), true);

  const recs: IndependentCampaignRecipient[] = [
    { id: '1', campaignId: 'c1', email: 'sent@example.com', status: 'sent', attempts: 1, resendMessageId: 'm1', updatedAt: '' },
    { id: '2', campaignId: 'c1', email: 'sent@example.com', status: 'pending', attempts: 0, updatedAt: '' },
    { id: '3', campaignId: 'c1', email: 'pend@example.com', status: 'pending', attempts: 0, updatedAt: '' },
    { id: '4', campaignId: 'c1', email: 'fail@example.com', status: 'failed', attempts: 1, lastError: '500', updatedAt: '' },
    { id: '5', campaignId: 'c1', email: 'failwithid@example.com', status: 'failed', attempts: 1, resendMessageId: 'm5', updatedAt: '' },
  ];
  const pending = filterPendingRecipientsForSend(recs, new Set(['c1::sent@example.com']));
  assert.deepEqual(pending.map((r) => r.email), ['pend@example.com']);

  const retryable = filterRetryableFailedRecipients(recs, new Set(['c1::sent@example.com']));
  assert.deepEqual(retryable.map((r) => r.email), ['fail@example.com']);

  const metrics = computeCampaignMetricsFromRecipients(recs);
  assert.equal(metrics.sentCount, 1);
  assert.equal(metrics.failedCount, 2);
  assert.equal(metrics.pendingCount, 2);

  const q = buildDailyQuotaState({ dateKey: getUtcDateKey(), sentCount: 99, byCampaign: { c1: 99 } }, 100);
  assert.equal(canDispatchUnderDailyQuota(q).allowed, true);
  assert.equal(q.remainingCount, 1);
  const qFull = buildDailyQuotaState({ dateKey: getUtcDateKey(), sentCount: 100, byCampaign: { c1: 100 } }, 100);
  assert.equal(canDispatchUnderDailyQuota(qFull).allowed, false);
  assert.equal(isDailyQuotaError(429, 'Daily email sending quota exceeded'), true);
});

test('3. End-to-end Worker isolation: send Campaign B while Campaign A stays paused, daily quota does not reset, auth enforced, retry-failed works', async () => {
  const mockDb = createMockD1();
  const campaignA = buildPausedCampaignAFixture();
  mockDb.setDoc('newsletterBroadcasts', campaignA.id, campaignA);
  // Existing batch cursor doc in newsletterCampaigns must remain completely untouched
  mockDb.setDoc('newsletterCampaigns', 'hdg_cursor_1', { id: 'hdg_cursor_1', highestCompletedPosition: 1177 });

  const env: any = {
    DB: mockDb,
    RESEND_API_KEY: 're_test_key_123',
    RESEND_DAILY_LIMIT: '3',
    APPSTORE_SYNC_API_KEY: TEST_ADMIN_KEY,
    FIREBASE_PROJECT_ID: 'demo-proj',
  };

  const sentPayloads: any[] = [];
  let forceQuotaError = false;
  let forceFailEmail: string | null = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const urlStr = typeof input === 'string' ? input : input.url;
    if (urlStr.includes('api.resend.com/emails')) {
      const parsed = JSON.parse(String(init?.body || '{}'));
      const toList: string[] = Array.isArray(parsed.to) ? parsed.to : [parsed.to];
      if (forceQuotaError) {
        return new Response(JSON.stringify({ message: 'Daily email sending quota exceeded' }), {
          status: 429, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (forceFailEmail && toList.includes(forceFailEmail)) {
        return new Response(JSON.stringify({ message: 'Temporary recipient error' }), {
          status: 500, headers: { 'Content-Type': 'application/json' },
        });
      }
      sentPayloads.push(...toList);
      return new Response(JSON.stringify({ id: `re_msg_${sentPayloads.length}` }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as any;

  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      'x-api-key': TEST_ADMIN_KEY,
    };

    // Unauthenticated call must fail with 401
    const unauthRes = await worker.fetch(new Request('https://www.tonygists.name.ng/api/newsletter/campaigns'), env, {});
    assert.equal(unauthRes.status, 401);

    // List campaigns: sees Campaign A paused with exact counts, ignores batch cursor doc
    const listRes1 = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', { headers: authHeaders }),
      env,
      {}
    );
    assert.equal(listRes1.status, 200);
    const listData1: any = await listRes1.json();
    assert.equal(listData1.campaigns.length, 1);
    assert.equal(listData1.campaigns[0].id, campaignA.id);
    assert.equal(listData1.campaigns[0].sentCount, 358);
    assert.equal(listData1.campaigns[0].failedCount, 2);
    assert.equal(listData1.campaigns[0].pendingCount, 1002);
    assert.equal(listData1.campaigns[0].excludedCount, 8);
    assert.equal(listData1.campaigns[0].progressPct, 26);
    assert.equal(listData1.summary.hasPausedCampaign, true);

    // Create & send independent Campaign B to 1 customer while Campaign A is paused
    const createBRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'VIP Single Customer Follow-Up',
          subject: 'Your Exclusive Update',
          body: '<p>Hi VIP customer!</p>',
          sendToMode: 'specificEmail',
          specificRecipientEmails: 'vip@customer.com',
          startImmediately: true,
        }),
      }),
      env,
      {}
    );
    assert.equal(createBRes.status, 201);
    const dataB: any = await createBRes.json();
    assert.equal(dataB.campaign.status, 'completed');
    assert.equal(dataB.campaign.sentCount, 1);
    assert.equal(dataB.dailyLimit.sentCount, 1);
    assert.deepEqual(sentPayloads, ['vip@customer.com']);

    // Verify Campaign A was NEVER altered
    const afterA = mockDb.getDoc('newsletterBroadcasts', campaignA.id);
    assert.equal(afterA.status, 'Paused');
    assert.equal(afterA.acceptedCount, 358);
    assert.equal(afterA.failedCount, 2);
    assert.equal(afterA.pendingCount, 1002);
    assert.equal(afterA.preExcludedCount, 8);
    assert.equal(mockDb.getDoc('newsletterCampaigns', 'hdg_cursor_1')?.highestCompletedPosition, 1177);

    // Create Campaign C with 1 failed recipient + 1 sent recipient to verify retry-failed only resends failed
    forceFailEmail = 'flaky@customer.com';
    const createCRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Campaign C Partial Fail',
          subject: 'Partial Test',
          body: '<p>Testing retry</p>',
          sendToMode: 'specificEmail',
          specificRecipientEmails: 'ok@customer.com, flaky@customer.com',
          startImmediately: true,
        }),
      }),
      env,
      {}
    );
    assert.equal(createCRes.status, 201);
    const dataC: any = await createCRes.json();
    assert.equal(dataC.campaign.sentCount, 1);
    assert.equal(dataC.campaign.failedCount, 1);
    // Shared daily counter incremented to 2 and was NOT reset!
    assert.equal(dataC.dailyLimit.sentCount, 2);

    // Retry failed on Campaign C -> should send ONLY flaky@customer.com, NEVER ok@customer.com
    forceFailEmail = null;
    const prevSentCount = sentPayloads.length;
    const retryRes = await worker.fetch(
      new Request(`https://www.tonygists.name.ng/api/newsletter/campaigns/${encodeURIComponent(dataC.campaign.id)}/retry-failed`, {
        method: 'POST',
        headers: authHeaders,
      }),
      env,
      {}
    );
    assert.equal(retryRes.status, 200);
    const retryData: any = await retryRes.json();
    assert.equal(retryData.retriedCount, 1);
    assert.deepEqual(sentPayloads.slice(prevSentCount), ['flaky@customer.com']);
    assert.equal(retryData.campaign.sentCount, 2);
    assert.equal(retryData.campaign.failedCount, 0);
    assert.equal(retryData.dailyLimit.sentCount, 3); // Shared cap of 3 reached!

    // Campaign D created after daily limit (3/3) is reached -> pauses ONLY Campaign D, leaves queue intact
    const createDRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Campaign D Hits Daily Limit',
          subject: 'Over Limit',
          body: '<p>Queued</p>',
          sendToMode: 'specificEmail',
          specificRecipientEmails: 'next@customer.com',
          startImmediately: true,
        }),
      }),
      env,
      {}
    );
    assert.equal(createDRes.status, 201);
    const dataD: any = await createDRes.json();
    assert.equal(dataD.campaign.status, 'paused');
    assert.equal(dataD.campaign.pausedReason, 'daily_limit');
    assert.equal(dataD.campaign.pendingCount, 1);
    assert.equal(dataD.dailyLimit.sentCount, 3); // NEVER reset!

    // Summary confirms paused campaigns preserved cleanly
    const summary = buildIndependentCampaignsSummary([dataB.campaign, retryData.campaign, dataD.campaign]);
    assert.equal(summary.pausedCount, 1);
    assert.equal(summary.completedCount, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('4. NewsletterSchedulingSection & NewsletterCampaignsPanel render cleanly without crashing', () => {
  const schedHtml = renderToStaticMarkup(
    React.createElement(NewsletterSchedulingSection, {
      subscribers: [],
      onRefreshSubscribers: async () => {},
      isRefreshingSubscribers: false,
      onResubscribeSubscriber: async () => {},
      isResubscribingEmail: null,
      resubscribedSuccessEmail: null,
      onUnsubscribeSubscriber: async () => {},
      isUnsubscribingEmail: null,
    })
  );
  assert.ok(schedHtml.includes('Create New Newsletter Campaign'));
  assert.ok(schedHtml.includes('Independent Newsletter Campaigns'));

  const panelHtml = renderToStaticMarkup(React.createElement(NewsletterCampaignsPanel));
  assert.ok(panelHtml.includes('Independent Newsletter Campaigns'));
});

test('5. Cloudflare Pages Function handles /api/newsletter/campaigns* and /api/newsletter/education-subscribers without Endpoint not found', async () => {
  const mockDb = createMockD1();
  const campaignA = buildPausedCampaignAFixture();
  mockDb.setDoc('newsletterBroadcasts', campaignA.id, campaignA);
  mockDb.setDoc('newsletterCampaigns', 'hdg_cursor_pages_1', { id: 'hdg_cursor_pages_1', highestCompletedPosition: 1177 });
  mockDb.setDoc('subscribers', 'sub_edu_1', {
    id: 'sub_edu_1',
    email: 'admin@university.edu.ng',
    subscribed: true,
    status: 'active',
  });
  mockDb.setDoc('subscribers', 'sub_gen_1', {
    id: 'sub_gen_1',
    email: 'reader@gmail.com',
    subscribed: true,
    status: 'active',
  });

  const env: any = {
    DB: mockDb,
    RESEND_API_KEY: 're_test_key_pages_123',
    RESEND_DAILY_LIMIT: '5',
    APPSTORE_SYNC_API_KEY: TEST_ADMIN_KEY,
    FIREBASE_PROJECT_ID: 'demo-proj',
  };

  const sentPayloads: any[] = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const urlStr = typeof input === 'string' ? input : input.url;
    if (urlStr.includes('api.resend.com/emails')) {
      const parsed = JSON.parse(String(init?.body || '{}'));
      const toList: string[] = Array.isArray(parsed.to) ? parsed.to : [parsed.to];
      sentPayloads.push(...toList);
      return new Response(JSON.stringify({ id: `re_pages_msg_${sentPayloads.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as any;

  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      'x-api-key': TEST_ADMIN_KEY,
    };

    // Unauthenticated call must return 401 (NOT 404 Endpoint not found)
    const unauthRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/newsletter/campaigns'),
      env,
    });
    assert.equal(unauthRes.status, 401);

    // Authenticated GET /api/newsletter/campaigns returns paused Campaign A cleanly
    const listRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', { headers: authHeaders }),
      env,
    });
    assert.equal(listRes.status, 200);
    const listData: any = await listRes.json();
    assert.equal(listData.campaigns.length, 1);
    assert.equal(listData.campaigns[0].id, campaignA.id);
    assert.equal(listData.campaigns[0].sentCount, 358);
    assert.equal(listData.campaigns[0].failedCount, 2);
    assert.equal(listData.campaigns[0].pendingCount, 1002);
    assert.equal(listData.campaigns[0].excludedCount, 8);
    assert.equal(listData.campaigns[0].progressPct, 26);
    assert.equal(listData.campaigns[0].status, 'paused');

    // Authenticated POST /api/newsletter/campaigns creates & sends Campaign B while Campaign A stays untouched
    const createBRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/newsletter/campaigns', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Pages Independent Campaign B',
          subject: 'Pages VIP Update',
          body: '<p>Hello single customer!</p>',
          sendToMode: 'specificEmail',
          specificRecipientEmails: 'single@customer.com',
          startImmediately: true,
        }),
      }),
      env,
    });
    assert.equal(createBRes.status, 201);
    const dataB: any = await createBRes.json();
    assert.equal(dataB.campaign.status, 'completed');
    assert.equal(dataB.campaign.sentCount, 1);
    assert.deepEqual(sentPayloads, ['single@customer.com']);

    // Verify Campaign A & batch cursor doc were untouched
    const afterA = mockDb.getDoc('newsletterBroadcasts', campaignA.id);
    assert.equal(afterA.status, 'Paused');
    assert.equal(afterA.acceptedCount, 358);
    assert.equal(afterA.failedCount, 2);
    assert.equal(afterA.pendingCount, 1002);
    assert.equal(afterA.preExcludedCount, 8);
    assert.equal(mockDb.getDoc('newsletterCampaigns', 'hdg_cursor_pages_1')?.highestCompletedPosition, 1177);

    // Authenticated GET /api/newsletter/education-subscribers returns 200 and matches educational recipient
    const eduRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/newsletter/education-subscribers', { headers: authHeaders }),
      env,
    });
    assert.equal(eduRes.status, 200);
    const eduData: any = await eduRes.json();
    assert.ok(Array.isArray(eduData.recipients));
    assert.equal(eduData.eligibleCount, 1);
    assert.deepEqual(
      eduData.recipients.map((r: any) => r.email),
      ['admin@university.edu.ng']
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
