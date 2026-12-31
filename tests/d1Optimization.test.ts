import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildD1QuotaExceededResponse,
  chunkArray,
  createTtlCache,
  isD1QuotaExceededError,
  parsePaginationParams,
  safeSqlCount,
} from '../src/lib/d1Optimization';
import {
  handleMfmCertificateRequestCore,
  invalidateMfmCaches,
  type MfmStoreAdapter,
} from '../src/lib/workerMfmCertificateRoutes';
import { buildMfmDashboardOverview } from '../src/lib/mfmCertificateHelpers';
import type { MfmCertificateRecord, MfmDashboardOverview } from '../src/types';

async function runTests() {
  // 1. D1 quota error detection
  assert.equal(isD1QuotaExceededError(new Error('D1_ERROR: daily row read limit exceeded')), true);
  assert.equal(isD1QuotaExceededError('Account exceeded free tier daily limit'), true);
  assert.equal(isD1QuotaExceededError({ message: 'Too many rows read for this request' }), true);
  assert.equal(isD1QuotaExceededError({ code: 'D1_QUOTA_EXCEEDED' }), true);
  assert.equal(isD1QuotaExceededError(new Error('Syntax error near SELECT')), false);
  assert.equal(isD1QuotaExceededError(null), false);

  // 2. HTTP 429 builder
  const qRes = buildD1QuotaExceededResponse({ 'Access-Control-Allow-Origin': '*' });
  assert.equal(qRes.status, 429);
  const qBody = (await qRes.json()) as any;
  assert.equal(qBody.success, false);
  assert.equal(qBody.code, 'D1_QUOTA_EXCEEDED');
  assert.equal(qBody.retryable, true);
  assert.equal(qRes.headers.get('Retry-After'), '300');

  // 3. TTL cache hit, expiry, stale fallback, prefix invalidation, max entries bound
  const cache = createTtlCache<string>(1000, { maxEntries: 10, staleGraceMs: 5000 });
  cache.set('posts:all', 'v1', 1000, 100);
  assert.equal(cache.get('posts:all', 500), 'v1');
  assert.equal(cache.get('posts:all', 1200), undefined); // expired
  assert.equal(cache.getStale('posts:all', 1200), 'v1'); // within stale grace
  assert.equal(cache.getStale('posts:all', 7000), undefined); // past stale grace

  cache.set('mfm:1', 'a', 1000, 100);
  cache.set('mfm:2', 'b', 1000, 100);
  cache.set('other:1', 'c', 1000, 100);
  cache.invalidatePrefix('mfm:');
  assert.equal(cache.get('mfm:1', 200), undefined);
  assert.equal(cache.get('mfm:2', 200), undefined);
  assert.equal(cache.get('other:1', 200), 'c');

  // 4. Chunking & pagination helpers
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(
    parsePaginationParams(new URLSearchParams('page=3&limit=25')),
    { limit: 25, offset: 50, page: 3, hasExplicitPagination: true }
  );
  assert.equal(safeSqlCount({ cnt: '42' }), 42);
  assert.equal(safeSqlCount({ cnt: -5 }), 0);

  // 5. MFM /overview uses fast SQL aggregate store method + TTL cache + stale fallback on D1 quota error
  invalidateMfmCaches('all');
  let aggregateCalls = 0;
  let listCertsCalls = 0;
  let shouldThrowQuota = false;

  const sampleCerts: MfmCertificateRecord[] = [
    {
      id: 'c1',
      certificateNumber: 'MFM-2026-0001',
      verificationToken: 'tok1',
      version: 1,
      trainingId: 't1',
      trainingTitle: 'Digital Media',
      certificateType: 'completion',
      studentName: 'Jane Doe',
      studentEmail: 'jane@example.com',
      commencementDate: '2026-01-01',
      completionDate: '2026-01-05',
      issueDate: '2026-01-06',
      remarks: '',
      status: 'valid',
      verificationCount: 4,
      emailStatus: 'sent',
      createdAt: '2026-01-06T00:00:00Z',
      updatedAt: '2026-01-06T00:00:00Z',
    },
    {
      id: 'c2',
      certificateNumber: 'MFM-2026-0002',
      verificationToken: 'tok2',
      version: 1,
      trainingId: 't1',
      trainingTitle: 'Digital Media',
      certificateType: 'attendance',
      studentName: 'John Doe',
      studentEmail: 'john@example.com',
      commencementDate: '2026-01-01',
      completionDate: '2026-01-05',
      issueDate: '2026-01-06',
      remarks: '',
      status: 'revoked',
      verificationCount: 1,
      emailStatus: 'failed',
      createdAt: '2026-01-06T00:00:00Z',
      updatedAt: '2026-01-06T00:00:00Z',
    },
  ];
  const expectedOverview: MfmDashboardOverview = buildMfmDashboardOverview({
    certificates: sampleCerts,
    trainings: [],
    emails: [],
    auditLogs: [],
  });

  const mockStore: MfmStoreAdapter = {
    async listCertificates() {
      listCertsCalls++;
      return sampleCerts;
    },
    async getCertificateById() { return null; },
    async findCertificateByTokenOrNumber() { return null; },
    async saveCertificate() {},
    async deleteCertificate() { return false; },
    async listTrainings() { return []; },
    async getTrainingById() { return null; },
    async saveTraining() {},
    async listEmails() { return []; },
    async getEmailById() { return null; },
    async saveEmail() {},
    async listAuditLogs() { return []; },
    async appendAuditLog() {},
    async getDashboardOverviewStats() {
      aggregateCalls++;
      if (shouldThrowQuota) {
        throw new Error('D1_ERROR: daily row read allowance exceeded');
      }
      return expectedOverview;
    },
    async getHealthCounts() {
      return {
        certificatesCount: 2,
        trainingsCount: 1,
        participantsCount: 5,
        importBatchesCount: 1,
      };
    },
  };

  const makeReq = (path: string) =>
    handleMfmCertificateRequestCore({
      method: 'GET',
      path,
      searchParams: new URLSearchParams(path.includes('?') ? path.split('?')[1] : ''),
      body: null,
      origin: 'https://www.tonygists.name.ng',
      clientIp: '127.0.0.1',
      corsHeaders: {},
      authorizeAdmin: async () => ({ isAdmin: true, isSuperAdmin: true, actor: 'admin@test', role: 'admin' }),
      store: mockStore,
      sendEmail: async () => ({ success: false, provider: 'resend' }),
      resendConfigured: true,
    });

  // First call hits aggregate (NOT listCertificates)
  const r1 = await makeReq('/api/mfm-certificates/overview');
  assert.equal(r1?.status, 200);
  assert.equal(aggregateCalls, 1);
  assert.equal(listCertsCalls, 0);
  assert.equal(r1?.headers.get('Cache-Control'), 'private, max-age=30, stale-while-revalidate=60');
  const d1 = (await r1?.json()) as any;
  assert.equal(d1.overview.totalGenerated, 2);
  assert.equal(d1.overview.totalVerified, 5);
  assert.equal(d1.overview.programmeBreakdown[0].revoked, 1);

  // Second call hits TTL cache (still 1 DB query!)
  const r2 = await makeReq('/api/mfm-certificates/overview');
  assert.equal(r2?.status, 200);
  assert.equal(aggregateCalls, 1);
  const d2 = (await r2?.json()) as any;
  assert.equal(d2.cached, true);

  // Fresh call while quota exceeded returns stale cached overview (no 500 crash!)
  shouldThrowQuota = true;
  const r3 = await makeReq('/api/mfm-certificates/overview?fresh=1'.split('?')[0]);
  assert.equal(r3?.status, 200); // still in fresh TTL cache

  // Cold cache + quota exceeded returns HTTP 429 D1_QUOTA_EXCEEDED (never HTTP 500!)
  invalidateMfmCaches('overview');
  const r4 = await makeReq('/api/mfm-certificates/overview');
  assert.equal(r4?.status, 429);
  const d4 = (await r4?.json()) as any;
  assert.equal(d4.code, 'D1_QUOTA_EXCEEDED');

  // Health route uses lightweight COUNT(*) instead of full list scans
  const rh = await makeReq('/api/mfm-certificates/health');
  assert.equal(rh?.status, 200);
  assert.equal(listCertsCalls, 0);
  const dh = (await rh?.json()) as any;
  assert.equal(dh.database.certificatesCount, 2);
  assert.equal(dh.database.participantsCount, 5);

  // 6. Verify static source guards for polling intervals & missing indexes
  const popupSrc = fs.readFileSync('src/components/PublicWebsitePopup.tsx', 'utf8');
  assert.match(popupSrc, /300000/, 'PublicWebsitePopup poll interval should be 5 minutes');
  const countdownSrc = fs.readFileSync('src/components/home/HomepageCountdownSection.tsx', 'utf8');
  assert.match(countdownSrc, /300000/, 'HomepageCountdownSection poll interval should be 5 minutes');
  const workerSrc = fs.readFileSync('worker.ts', 'utf8');
  assert.match(workerSrc, /idx_documents_collection_updated/, 'worker.ts should create documents index');
  const pagesSrc = fs.readFileSync('functions/api/[[catchall]].ts', 'utf8');
  assert.match(pagesSrc, /idx_documents_collection_updated/, 'Pages Function should create documents index');

  // 7. Pass 2 checks: single-column certificate number lookup & batched bulk writes
  let listNumbersCalls = 0;
  let listCertsForGenCalls = 0;
  let saveCertSingleCalls = 0;
  let saveCertBatchCalls = 0;
  let savedBatchCertCount = 0;
  let appendAuditSingleCalls = 0;
  let appendAuditBatchCalls = 0;
  let savedBatchAuditCount = 0;
  let saveParticipantSingleCalls = 0;
  let saveParticipantBatchCalls = 0;
  let savedBatchParticipantCount = 0;

  const batchMockStore: MfmStoreAdapter = {
    ...mockStore,
    async listCertificates() {
      listCertsForGenCalls++;
      return [];
    },
    async listCertificateNumbers() {
      listNumbersCalls++;
      return ['MFM-2026-0001'];
    },
    async saveCertificate() {
      saveCertSingleCalls++;
    },
    async saveCertificatesBatch(certs) {
      saveCertBatchCalls++;
      savedBatchCertCount += certs.length;
    },
    async appendAuditLog() {
      appendAuditSingleCalls++;
    },
    async appendAuditLogsBatch(logs) {
      appendAuditBatchCalls++;
      savedBatchAuditCount += logs.length;
    },
    async listParticipants() {
      return [];
    },
    async saveParticipant() {
      saveParticipantSingleCalls++;
    },
    async saveParticipantsBatch(participants) {
      saveParticipantBatchCalls++;
      savedBatchParticipantCount += participants.length;
    },
  };

  const makePost = (path: string, body: any) =>
    handleMfmCertificateRequestCore({
      method: 'POST',
      path,
      searchParams: new URLSearchParams(),
      body,
      origin: 'https://www.tonygists.name.ng',
      clientIp: '127.0.0.1',
      corsHeaders: {},
      authorizeAdmin: async () => ({ isAdmin: true, isSuperAdmin: true, actor: 'admin@test', role: 'admin' }),
      store: batchMockStore,
      sendEmail: async () => ({ success: false, provider: 'resend' }),
      resendConfigured: true,
    });

  // /generate uses listCertificateNumbers instead of full listCertificates() scan
  const genRes = await makePost('/api/mfm-certificates/generate', {
    studentName: 'Ada Lovelace',
    studentEmail: 'ada@example.com',
    trainingTitle: 'Data Systems',
    certificateType: 'completion',
    commencementDate: '2026-02-01',
    completionDate: '2026-02-05',
    issueDate: '2026-02-06',
    sendEmail: false,
  });
  assert.equal(genRes?.status, 201);
  assert.equal(listNumbersCalls, 1);
  assert.equal(listCertsForGenCalls, 0);

  // /bulk-generate flushes certificates & audit logs via batch methods
  const bulkRes = await makePost('/api/mfm-certificates/bulk-generate', {
    rows: [
      {
        studentName: 'Alice One',
        studentEmail: 'alice@example.com',
        trainingTitle: 'Cloud Ops',
        certificateType: 'completion',
        commencementDate: '2026-03-01',
        completionDate: '2026-03-05',
        issueDate: '2026-03-06',
      },
      {
        studentName: 'Bob Two',
        studentEmail: 'bob@example.com',
        trainingTitle: 'Cloud Ops',
        certificateType: 'completion',
        commencementDate: '2026-03-01',
        completionDate: '2026-03-05',
        issueDate: '2026-03-06',
      },
    ],
    sendEmails: false,
  });
  assert.equal(bulkRes?.status, 201);
  assert.equal(saveCertBatchCalls, 1);
  assert.equal(savedBatchCertCount, 2);
  assert.equal(appendAuditBatchCalls, 1);
  assert.equal(savedBatchAuditCount, 3); // 2 generated + 1 bulk_imported summary
  assert.equal(saveCertSingleCalls, 1); // only from single /generate above
  assert.equal(appendAuditSingleCalls, 1); // only from single /generate above

  // /participants/bulk-save flushes via saveParticipantsBatch
  const ptcRes = await makePost('/api/mfm-certificates/participants/bulk-save', {
    participants: [
      { fullName: 'Grace Hopper', email: 'grace@example.com', trainingTitle: 'Compilers' },
      { fullName: 'Alan Turing', email: 'alan@example.com', trainingTitle: 'Logic' },
    ],
    source: 'csv',
  });
  assert.equal(ptcRes?.status, 201);
  assert.equal(saveParticipantBatchCalls, 1);
  assert.equal(savedBatchParticipantCount, 2);
  assert.equal(saveParticipantSingleCalls, 0);

  // Static guards for Pass 2 optimizations
  const blogAutoSrc = fs.readFileSync('src/lib/workerBlogAutomation.ts', 'utf8');
  assert.doesNotMatch(blogAutoSrc, /SELECT \* FROM comment_moderation_rules/, 'No SELECT * on comment_moderation_rules should remain');
  assert.match(blogAutoSrc, /SCHEDULED_MAINTENANCE_COOLDOWN_MS/, 'runScheduledMaintenance should enforce cooldown');
  assert.match(blogAutoSrc, /%"scheduled"%/, 'runScheduledMaintenance should filter scheduled posts only');
  assert.match(workerSrc, /preloadedBroadcasts/, 'worker cron should reuse preloadedBroadcasts');
  assert.match(workerSrc, /d1AppsCache/, 'GET /api/apps should use TTL cache');
  assert.match(workerSrc, /buildD1QuotaExceededResponse/, 'worker.ts should return HTTP 429 on D1 quota exceeded');
  assert.match(pagesSrc, /buildD1QuotaExceededResponse/, 'Pages Function should return HTTP 429 on D1 quota exceeded');

  console.log('All D1 optimization tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
