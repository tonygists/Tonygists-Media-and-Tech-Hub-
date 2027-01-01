/**
 * CLOUDFLARE WORKERS PRODUCTION ENTRY POINT
 * Tonygists Media and Tech Hub (https://tonygists.name.ng)
 * 
 * Native Cloudflare Worker running on the edge:
 * - DB: Cloudflare D1 Database binding (c5266635-b0e9-47bf-b422-e3b1326e0eb9)
 * - R2_BUCKET: Cloudflare R2 Object Storage binding
 * - ASSETS: Cloudflare Static Assets binding
 */

import { AUTHORITATIVE_COPYRIGHT_RECORDS } from './src/data/authoritativeCopyright';
import { AUTHORITATIVE_HTML_SNIPPETS } from './src/data/authoritativeHtmlSnippets';
import { EXPANDED_BLOG_POSTS } from './src/data/blogArticles';
import {
  resolvePageSeoMetadata,
  injectSeoMetadataIntoHtml,
} from './src/lib/seoMetadata';
import { BACKUP_SUBSCRIBERS_SNAPSHOT, BACKUP_UNSUBSCRIBED_EMAILS } from './src/data/backupSubscribersSnapshot';
import { validateAndBuildHtmlSnippetSave } from './src/lib/htmlSnippetStore';
import { sanitizeAndValidateSiteSettingsPayload } from './src/lib/siteSettingsValidation';
import {
  BLOCKED_UNSUBSCRIBED_WARNING,
  NEWSLETTER_INELIGIBLE_STATUSES,
  normalizeNewsletterEmail,
  evaluateNewsletterRecipientEligibility,
  buildCombinedSuppressionSet,
  parseSpecificEmailList,
  recomputeBroadcastCounters,
  recomputeBatchCounters,
  computeMultiBatchDashboardMetrics,
  mapResendWebhookEvent,
  verifyResendWebhookSignatureWeb,
  sendResendBatchRequest,
  isPermanentResendError,
  buildBroadcastApiPayload,
  buildNewsletterReportCsv,
  RESEND_MAX_BATCH_SIZE,
  RESEND_BATCH_PACING_MS,
  RESEND_INDIVIDUAL_CONCURRENCY,
  RESEND_INDIVIDUAL_PACING_MS,
  generateContinuationLeaseToken,
  resolveEmailImageAssetStrategy,
  type RecipientEligibilityResult
} from './src/lib/newsletterHelpers';
import { filterEducationSubscribers } from './src/lib/newsletterEducation';
import {
  INDEPENDENT_CAMPAIGN_KIND,
  getUtcDateKey,
  generateIndependentCampaignId,
  buildCampaignRecipientKey,
  buildCampaignRecipientDocId,
  isIndependentCampaignDoc,
  isDailyQuotaError,
  computeCampaignMetricsFromRecipients,
  hasRecipientAlreadyBeenSent,
  filterPendingRecipientsForSend,
  filterRetryableFailedRecipients,
  resolveConfiguredDailyLimit,
  buildDailyQuotaState,
  canDispatchUnderDailyQuota,
  mapBroadcastRecipientStatus,
  projectLegacyBroadcastAsCampaign,
  projectLegacyScheduledAsCampaign,
  sortCampaignsForDashboard,
  buildIndependentCampaignsSummary,
  type IndependentNewsletterCampaign,
  type IndependentCampaignRecipient,
  type IndependentCampaignStatus,
  type DailySendingQuotaState,
} from './src/lib/newsletterCampaigns';
import { filterPublicBankAccounts } from './src/lib/bankAccountsPublic';
import {
  authorizeAdminRequestWeb,
  deriveContinuationSecret,
  logAdminAuthFailureSafe,
  signContinuationTokenWeb,
  timingSafeEqualStrings,
  AdminAuthorizationResult
} from './src/lib/firebaseTokenVerifier';
import {
  DEFAULT_NEWSLETTER_TIMEZONE,
  normalizeTimezone,
  zonedDateTimeToUtcIso,
  utcIsoToZonedParts,
  computeNextRecurrenceRunUtc,
  formatNewsletterBodyForEmail,
  sanitizeNewsletterRichHtml,
  stripHtmlToPlainText,
  computeNewsletterAnalyticsSummary,
  computeBatchDistributionPlan,
  isRichHtmlContent,
  type NewsletterRecurrence,
} from './src/lib/newsletterScheduling';

const WORKER_ADMIN_EMAILS = new Set([
  'tonygists@gmail.com',
  'tonygiststv@gmail.com',
  'tonygists@tonygists.name.ng',
  'tonygiststv@tonygistsmail.name.ng'
]);

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmailStrict(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 150 && STRICT_EMAIL_REGEX.test(clean);
}

function isSyntheticPlaceholderSubscriber(sub: any): boolean {
  if (!sub || typeof sub !== 'object') return true;
  const email = String(sub.email || '').trim().toLowerCase();
  const id = String(sub.id || '').trim().toLowerCase();
  if (/^sub_\d+_example_com$/i.test(id)) return true;
  if (!email) return true;
  if (/^(subscriber_\d+|sub_\d+|user_\d+|demo_\d+|sample_\d+|fake_\d+|test_subscriber_lock|brandnew|test_[a-z0-9_]+)@example\.com$/i.test(email)) {
    return true;
  }
  return false;
}

async function getAuthorizedWorkerAdmin(request: Request, env: Env): Promise<AdminAuthorizationResult> {
  const url = new URL(request.url);
  return authorizeAdminRequestWeb(
    (name) => request.headers.get(name),
    {
      configuredApiKey: env.APPSTORE_SYNC_API_KEY,
      extraAdminEmail: env.ADMIN_EMAIL,
      projectId: env.FIREBASE_PROJECT_ID,
      continuationSecret: deriveContinuationSecret(env),
      requestPath: url.pathname,
    }
  );
}

async function isAuthorizedWorkerAdmin(request: Request, env: Env): Promise<boolean> {
  return (await getAuthorizedWorkerAdmin(request, env)).isAdmin;
}
import {
  handleWorkerBlogAutomationRoutes,
  invalidateWorkerPostsCache,
  runScheduledMaintenance,
  ensureAutomationTables
} from './src/lib/workerBlogAutomation';
import { analyzeCommentSpam } from './src/lib/blogAutomation';
import { handleWorkerGalleryRoutes } from './src/lib/workerGalleryRoutes';
import { isGalleryImagePublic, isGallerySectionPublic } from './src/lib/galleryHelpers';
import { handleWorkerCountdownRoutes } from './src/lib/workerCountdownRoutes';
import {
  ensureWebsitePopupsD1Table,
  handleWorkerPopupRoutes,
} from './src/lib/workerPopupRoutes';
import {
  ensureMfmCertificatesD1Tables,
  handleWorkerMfmCertificateRoutes,
} from './src/lib/workerMfmCertificateRoutes';

export interface Env {
  DB: any;
  R2_BUCKET: any;
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
  BLOG_QUEUE?: {
    send: (message: any) => Promise<void>;
  };
  GEMINI_API_KEY?: string;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
  APPSTORE_SYNC_API_KEY?: string;
  INTERNAL_CONTINUATION_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_EMAIL?: string;
  R2_CUSTOM_DOMAIN?: string;
  RESEND_API_KEY?: string;
  RESEND_DAILY_LIMIT?: string;
  NEWSLETTER_DAILY_LIMIT?: string;
  RESEND_WEBHOOK_SECRET?: string;
  RESEND_FROM_EMAIL?: string;
  NEWSLETTER_FROM_NAME?: string;
  NEWSLETTER_FROM_EMAIL?: string;
  FROM_EMAIL?: string;
  FROM_NAME?: string;
  REPLY_TO?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
}

const PUBLIC_CACHEABLE_COLLECTIONS = new Set([
  'posts', 'services', 'products', 'portfolio', 'ads', 'advertisements',
  'certifications', 'testimonials', 'info_pages', 'contact_hubs', 'about_members', 'downloads'
]);

const WORKER_PUBLIC_ORIGIN = 'https://tonygists-media-tech-hub.tonygiststv.workers.dev';
const WORKER_CHUNK_MAX_EMAILS = 1000;
const WORKER_CHUNK_MAX_MS = 19000;
const WORKER_STALE_LEASE_MS = 22000;
const WORKER_INITIAL_STALE_MS = 8000;
const WORKER_RESEND_BATCH_SIZE = RESEND_MAX_BATCH_SIZE;
const WORKER_PARALLEL_CONCURRENCY = RESEND_INDIVIDUAL_CONCURRENCY;
let d1TablesEnsured = false;

function getStaleLeaseThresholdWorker(record: any): number {
  if (!record || typeof record !== 'object') return WORKER_STALE_LEASE_MS;
  const processed = Number(
    record.processedCount ??
    record.acceptedCount ??
    record.successfulCount ??
    record.sentCount ??
    0
  );
  const chunkNum = Number(record.chunkNumber || 0);
  if (processed <= 0 || (chunkNum <= 1 && processed < 10)) {
    return WORKER_INITIAL_STALE_MS;
  }
  return WORKER_STALE_LEASE_MS;
}

async function getD1DocStatusAndLeaseWorker(
  db: any,
  collection: string,
  id: string
): Promise<{ exists: boolean; status?: string; chunkLeaseId?: string } | null> {
  if (!db || !db.prepare) return null;
  try {
    const row = await db.prepare(
      `SELECT json_extract(data, '$.status') AS status, json_extract(data, '$.chunkLeaseId') AS chunkLeaseId FROM documents WHERE collection = ? AND id = ?`
    ).bind(collection, id).first();
    if (!row) return { exists: false };
    return {
      exists: true,
      status: row.status != null ? String(row.status) : undefined,
      chunkLeaseId: row.chunkLeaseId != null ? String(row.chunkLeaseId) : undefined,
    };
  } catch {
    const fallback = await getD1Doc(db, collection, id);
    if (!fallback) return { exists: false };
    return {
      exists: true,
      status: fallback.status != null ? String(fallback.status) : undefined,
      chunkLeaseId: fallback.chunkLeaseId != null ? String(fallback.chunkLeaseId) : undefined,
    };
  }
}

async function verifySingleUseContinuationLeaseWorker(
  request: Request,
  db: any,
  path: string,
  method: string
): Promise<boolean> {
  if (method !== 'POST' || !db || !db.prepare) return false;
  const providedToken = (request.headers.get('X-Continuation-Lease') || '').trim();
  if (providedToken.length < 16) return false;

  let collection = '';
  let docId = '';
  let activeStatuses: Set<string>;

  const bcastMatch = path.match(/^\/api\/newsletter\/broadcast\/([^/]+)\/continue$/);
  const batchMatch = path.match(/^\/api\/newsletter\/batches\/([^/]+)\/continue$/);
  const cmpMatch = path.match(/^\/api\/newsletter\/campaigns\/([^/]+)\/continue$/);

  if (bcastMatch) {
    collection = 'newsletterBroadcasts';
    docId = decodeURIComponent(bcastMatch[1] || '');
    activeStatuses = new Set(['Sending', 'sending', 'Queued', 'Preparing']);
  } else if (batchMatch && !path.startsWith('/api/newsletter/batches/campaigns/')) {
    collection = 'newsletterBatches';
    docId = decodeURIComponent(batchMatch[1] || '');
    activeStatuses = new Set(['sending', 'retrying']);
  } else if (cmpMatch) {
    collection = 'newsletterCampaigns';
    docId = decodeURIComponent(cmpMatch[1] || '');
    activeStatuses = new Set(['sending', 'queued']);
  } else {
    return false;
  }

  if (!docId) return false;
  const doc = await getD1Doc(db, collection, docId);
  if (!doc || !activeStatuses.has(String(doc.status || ''))) return false;

  const expectedToken = typeof doc.nextChunkToken === 'string' ? doc.nextChunkToken.trim() : '';
  const expiresAt = Number(doc.nextChunkTokenExpiresAt || 0);
  if (expectedToken.length < 16 || expiresAt <= Date.now()) return false;
  if (!timingSafeEqualStrings(expectedToken, providedToken)) return false;

  // Enforce strict single-use by clearing the continuation token immediately upon acceptance
  delete doc.nextChunkToken;
  delete doc.nextChunkTokenExpiresAt;
  await saveD1Doc(db, collection, docId, doc);
  return true;
}

// Helper: Ensure D1 tables exist (cached once per warm isolate)
async function ensureD1Tables(db: any) {
  if (!db || !db.prepare || d1TablesEnsured) return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS copyright_records (
        id TEXT PRIMARY KEY,
        document_number TEXT UNIQUE,
        title TEXT,
        owner TEXT,
        data TEXT NOT NULL,
        status TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS subscribers (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT,
        data TEXT NOT NULL,
        status TEXT NOT NULL,
        subscribed_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_logs (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        subject TEXT,
        status TEXT,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS suppression_registry (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        reason TEXT NOT NULL,
        source TEXT NOT NULL,
        resubscribe_token TEXT,
        resubscribe_expires_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_suppression_registry_email ON suppression_registry(email)
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_campaigns (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
        scheduled_at TEXT,
        next_batch_at TEXT,
        recurrence TEXT NOT NULL DEFAULT 'none',
        batch_size INTEGER NOT NULL DEFAULT 0,
        batch_interval_minutes INTEGER NOT NULL DEFAULT 0,
        total_subscribers INTEGER NOT NULL DEFAULT 0,
        total_batches INTEGER NOT NULL DEFAULT 1,
        current_batch INTEGER NOT NULL DEFAULT 0,
        sent_count INTEGER NOT NULL DEFAULT 0,
        delivered_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        pending_count INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_campaign_batches (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        batch_number INTEGER NOT NULL,
        start_serial INTEGER NOT NULL,
        end_serial INTEGER NOT NULL,
        recipient_count INTEGER NOT NULL DEFAULT 0,
        sent_count INTEGER NOT NULL DEFAULT 0,
        delivered_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        pending_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        scheduled_at TEXT,
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(campaign_id, batch_number)
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_campaign_recipients (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        batch_id TEXT NOT NULL,
        email TEXT NOT NULL,
        serial_number INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        resend_message_id TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        sent_at TEXT,
        delivered_at TEXT,
        updated_at TEXT NOT NULL,
        UNIQUE(campaign_id, email)
      )
    `).run();

    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_nl_campaigns_status_next ON newsletter_campaigns(status, next_batch_at)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_nl_batches_campaign_status ON newsletter_campaign_batches(campaign_id, status)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_nl_recips_campaign_status ON newsletter_campaign_recipients(campaign_id, status)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_nl_recips_msg_id ON newsletter_campaign_recipients(resend_message_id)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_nl_recips_batch ON newsletter_campaign_recipients(batch_id)`).run();

    await ensureWebsitePopupsD1Table(db);
    await ensureMfmCertificatesD1Tables(db);

    d1TablesEnsured = true;
  } catch (e) {
    console.warn('[D1 Table Setup Warning]:', e);
  }
}

async function syncMultiBatchPlanLedgerWorker(db: any, plan: any): Promise<void> {
  if (!db || !db.prepare || !plan || !plan.id) return;
  const nowIso = new Date().toISOString();
  try {
    await db.prepare(`
      INSERT INTO newsletter_campaigns (
        id, title, subject, status, timezone, scheduled_at, next_batch_at, recurrence,
        batch_size, batch_interval_minutes, total_subscribers, total_batches, current_batch,
        sent_count, delivered_count, failed_count, pending_count, max_retries, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        next_batch_at = excluded.next_batch_at,
        current_batch = excluded.current_batch,
        sent_count = excluded.sent_count,
        delivered_count = excluded.delivered_count,
        failed_count = excluded.failed_count,
        pending_count = excluded.pending_count,
        updated_at = excluded.updated_at
    `).bind(
      plan.id,
      plan.title || plan.subject || 'Newsletter Campaign',
      plan.subject || '',
      plan.status || 'sending',
      plan.timezone || 'Africa/Lagos',
      plan.startedAt || plan.createdAt || nowIso,
      plan.nextBatchAtUtc || null,
      plan.recurrence || 'none',
      Number(plan.batchSize || 0),
      Number(plan.batchIntervalMinutes || 0),
      Number(plan.targetSubscribers || plan.totalSubscribers || 0),
      Number(plan.totalBatches || 1),
      Number(plan.currentBatch || 0),
      Number(plan.sentCount || 0),
      Number(plan.deliveredCount || 0),
      Number(plan.failedCount || 0),
      Number(plan.pendingCount || 0),
      Number(plan.maxRetries ?? 3),
      plan.createdAt || nowIso,
      nowIso
    ).run();

    if (Array.isArray(plan.batches)) {
      for (const sl of plan.batches) {
        const bRowId = sl.batchId || `${plan.id}_b${sl.batchNumber}`;
        await db.prepare(`
          INSERT INTO newsletter_campaign_batches (
            id, campaign_id, batch_number, start_serial, end_serial, recipient_count,
            sent_count, delivered_count, failed_count, pending_count, status,
            scheduled_at, started_at, completed_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(campaign_id, batch_number) DO UPDATE SET
            id = excluded.id,
            sent_count = excluded.sent_count,
            delivered_count = excluded.delivered_count,
            failed_count = excluded.failed_count,
            pending_count = excluded.pending_count,
            status = excluded.status,
            scheduled_at = excluded.scheduled_at,
            started_at = excluded.started_at,
            completed_at = excluded.completed_at,
            updated_at = excluded.updated_at
        `).bind(
          bRowId,
          plan.id,
          Number(sl.batchNumber),
          Number(sl.startPosition),
          Number(sl.endPosition),
          Number(sl.recipientCount),
          Number(sl.sentCount || 0),
          Number(sl.deliveredCount || 0),
          Number(sl.failedCount || 0),
          Number(sl.pendingCount ?? sl.recipientCount ?? 0),
          sl.status || 'pending',
          sl.scheduledForUtc || null,
          sl.startedAt || null,
          sl.completedAt || null,
          plan.createdAt || nowIso,
          nowIso
        ).run();
      }
    }
  } catch {}
}

async function recordCampaignRecipientLedgerWorker(
  db: any,
  params: {
    campaignId: string;
    batchId: string;
    email: string;
    serialNumber: number;
    status: string;
    messageId?: string | null;
    attempts?: number;
    error?: string | null;
    sentAt?: string | null;
    deliveredAt?: string | null;
  }
): Promise<void> {
  if (!db || !db.prepare || !params.email || !params.campaignId) return;
  const cleanEmail = params.email.trim().toLowerCase();
  const rowId = `rcp_${params.campaignId}_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`;
  const nowIso = new Date().toISOString();
  try {
    await db.prepare(`
      INSERT INTO newsletter_campaign_recipients (
        id, campaign_id, batch_id, email, serial_number, status,
        resend_message_id, attempts, last_error, sent_at, delivered_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(campaign_id, email) DO UPDATE SET
        batch_id = excluded.batch_id,
        status = excluded.status,
        resend_message_id = COALESCE(excluded.resend_message_id, newsletter_campaign_recipients.resend_message_id),
        attempts = excluded.attempts,
        last_error = excluded.last_error,
        sent_at = COALESCE(excluded.sent_at, newsletter_campaign_recipients.sent_at),
        delivered_at = COALESCE(excluded.delivered_at, newsletter_campaign_recipients.delivered_at),
        updated_at = excluded.updated_at
    `).bind(
      rowId,
      params.campaignId,
      params.batchId,
      cleanEmail,
      Number(params.serialNumber || 1),
      params.status || 'pending',
      params.messageId || null,
      Number(params.attempts || 0),
      params.error || null,
      params.sentAt || null,
      params.deliveredAt || null,
      nowIso
    ).run();
  } catch {}
}

// Helper: Fetch all suppression registry rows from D1
async function getD1SuppressionMap(db: any): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  if (!db || !db.prepare) return map;
  try {
    const res = await db.prepare('SELECT email, reason, source, resubscribe_token, resubscribe_expires_at, created_at, updated_at FROM suppression_registry').all();
    if (res && Array.isArray(res.results)) {
      for (const r of res.results) {
        if (r && r.email) {
          map.set(String(r.email).trim().toLowerCase(), r);
        }
      }
    }
  } catch (err) {
    console.warn('[D1 Suppression Registry Fetch Warning]:', err);
  }
  return map;
}

// Helper: Record an email in D1 suppression registry
async function recordD1Suppression(db: any, email: string, reason: string, source: string): Promise<void> {
  if (!db || !db.prepare || !email) return;
  const cleanEmail = email.trim().toLowerCase();
  const id = `supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`;
  const nowIso = new Date().toISOString();
  try {
    await db.prepare(`
      INSERT INTO suppression_registry (id, email, reason, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET 
        reason = excluded.reason, 
        source = excluded.source, 
        updated_at = excluded.updated_at
    `).bind(id, cleanEmail, reason, source, nowIso, nowIso).run();

    const suppRecord = { id, email: cleanEmail, reason, source, createdAt: nowIso, updatedAt: nowIso };
    await db.prepare(`
      INSERT INTO documents (collection, id, data, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).bind('suppression_registry', id, JSON.stringify(suppRecord), nowIso).run();
  } catch (err) {
    console.warn('[D1 Record Suppression Error]:', err);
  }
}

// Helper: Clear an email from D1 suppression registry upon verified resubscription
async function clearD1Suppression(db: any, email: string): Promise<void> {
  if (!db || !db.prepare || !email) return;
  const cleanEmail = email.trim().toLowerCase();
  const id = `supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`;
  try {
    await db.prepare('DELETE FROM suppression_registry WHERE email = ?').bind(cleanEmail).run();
    await db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('suppression_registry', id).run();
  } catch (err) {
    console.warn('[D1 Clear Suppression Error]:', err);
  }
}

async function saveD1Doc(db: any, collection: string, id: string, data: any): Promise<boolean> {
  if (!db || !db.prepare) return false;
  const nowIso = new Date().toISOString();
  try {
    await db.prepare(`
      INSERT INTO documents (collection, id, data, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).bind(collection, id, typeof data === 'string' ? data : JSON.stringify(data), nowIso).run();
    return true;
  } catch (err) {
    console.error(`[saveD1Doc error on ${collection}/${id}]:`, err);
    return false;
  }
}

async function batchSaveD1Docs(db: any, collection: string, items: Array<{ id: string; data: any }>): Promise<void> {
  if (!db || !db.prepare || !items.length) return;
  const nowIso = new Date().toISOString();
  const stmtSql = `
    INSERT INTO documents (collection, id, data, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `;
  try {
    if (typeof db.batch === 'function') {
      const sliceSize = 100;
      for (let i = 0; i < items.length; i += sliceSize) {
        const slice = items.slice(i, i + sliceSize);
        const stmts = slice.map((item) =>
          db.prepare(stmtSql).bind(
            collection,
            item.id,
            typeof item.data === 'string' ? item.data : JSON.stringify(item.data),
            nowIso
          )
        );
        await db.batch(stmts);
      }
      return;
    }
  } catch (batchErr) {
    console.warn(`[batchSaveD1Docs fallback on ${collection}]:`, batchErr);
  }
  // Fallback sequential if db.batch unavailable or failed
  await Promise.allSettled(items.map((item) => saveD1Doc(db, collection, item.id, item.data)));
}

async function getD1Doc(db: any, collection: string, id: string): Promise<any | null> {
  if (!db || !db.prepare) return null;
  try {
    const row = await db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind(collection, id).first();
    if (row && row.data) {
      return typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
    }
  } catch (err) {
    console.warn(`[getD1Doc error on ${collection}/${id}]:`, err);
  }
  return null;
}

function deriveCampaignKeyWorker(heading?: string, subject?: string): string {
  const source = (heading && heading.trim().length > 0) ? heading : (subject || '');
  if (!source.trim()) return 'TG-NEWSLETTER-2026';
  const clean = source
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `TG_NL_${clean || 'DEFAULT'}`;
}

async function getEligibleSubscribersWorker(db: any, category: string = 'allUpdates'): Promise<{
  eligible: any[];
  suppressionMap: Map<string, any>;
  allReconciled: any[];
  totalCandidatesCount: number;
  unsubscribedExcludedCount: number;
  blockedUnsubscribedEmails: string[];
}> {
  const d1Subs = await getAllD1SubscribersUnified(db);
  const suppressionMap = await getD1SuppressionMap(db);
  const allReconciled = reconcileSubscribers(d1Subs, suppressionMap);

  const seenEmails = new Set<string>();
  const excludedEmails = new Set<string>();
  const blockedUnsubscribedEmails: string[] = [];
  const eligible: any[] = [];
  let totalCandidatesCount = 0;

  for (const s of allReconciled) {
    if (!s) continue;
    const cleanEmail = normalizeNewsletterEmail(s.email);
    if (!isValidEmailStrict(cleanEmail)) continue;
    if (String(s.status || '').trim().toLowerCase() === 'deleted') continue;

    if (category && category !== 'allUpdates' && category !== 'all' && category !== 'All') {
      if (s.preferences && s.preferences[category] === false) continue;
    }

    if (seenEmails.has(cleanEmail)) continue;
    seenEmails.add(cleanEmail);
    totalCandidatesCount++;

    const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
      suppressionRecord: suppressionMap.get(cleanEmail),
      subscriberRecord: s,
    });
    if (!elig.eligible) {
      if (!excludedEmails.has(cleanEmail)) {
        excludedEmails.add(cleanEmail);
        blockedUnsubscribedEmails.push(cleanEmail);
      }
      continue;
    }

    eligible.push({ ...s, email: cleanEmail });
  }

  eligible.sort((a: any, b: any) => {
    const tA = new Date(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt || 0).getTime();
    const tB = new Date(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt || 0).getTime();
    if (tA !== tB) return tA - tB;
    return (a.email || '').localeCompare(b.email || '');
  });

  return {
    eligible,
    suppressionMap,
    allReconciled,
    totalCandidatesCount,
    unsubscribedExcludedCount: blockedUnsubscribedEmails.length,
    blockedUnsubscribedEmails
  };
}

async function isEligibleNewsletterRecipientWorker(
  db: any,
  email: unknown,
  preloaded?: {
    suppressionMap?: Map<string, any>;
    subsByEmail?: Map<string, any>;
    liveCheck?: boolean;
    skipFullScan?: boolean;
  }
): Promise<RecipientEligibilityResult> {
  const cleanEmail = normalizeNewsletterEmail(email);
  if (!isValidEmailStrict(cleanEmail)) {
    return { eligible: false, email: cleanEmail, status: 'invalid', reason: 'Invalid email address.' };
  }

  const suppMap = (!preloaded?.suppressionMap || preloaded.liveCheck)
    ? await getD1SuppressionMap(db)
    : preloaded.suppressionMap;
  const suppRecord = suppMap.get(cleanEmail) || null;

  const canonicalId = cleanEmail.replace(/[^a-z0-9]+/g, '_');
  let subRecord: any = preloaded?.subsByEmail?.get(cleanEmail) || null;
  if (db && db.prepare && ((!subRecord && !preloaded?.subsByEmail) || preloaded?.liveCheck)) {
    const docSub = await getD1Doc(db, 'subscribers', canonicalId);
    if (docSub) {
      if (!subRecord) {
        subRecord = docSub;
      } else {
        const docTs = new Date(docSub.updatedAt || docSub.unsubscribedAt || docSub.resubscribedAt || docSub.subscribedAt || 0).getTime();
        const cachedTs = new Date(subRecord.updatedAt || subRecord.unsubscribedAt || subRecord.resubscribedAt || subRecord.subscribedAt || 0).getTime();
        if (docTs >= cachedTs) {
          subRecord = { ...subRecord, ...docSub };
        }
      }
    } else if (!preloaded?.subsByEmail) {
      // Targeted single-row SQL lookup avoids scanning thousands of subscriber rows for specificEmail sends
      let sqlSub: any = null;
      try {
        const row = await db.prepare('SELECT * FROM subscribers WHERE LOWER(email) = ? LIMIT 1').bind(cleanEmail).first();
        if (row) {
          let parsed: any = null;
          if (row.data) {
            try { parsed = typeof row.data === 'string' ? JSON.parse(row.data) : row.data; } catch {}
          }
          const st = String(parsed?.status || row.status || 'active').toLowerCase();
          sqlSub = {
            ...(parsed || {}),
            id: parsed?.id || row.id || canonicalId,
            email: cleanEmail,
            status: st,
            subscribed: parsed?.subscribed !== undefined ? parsed.subscribed : !NEWSLETTER_INELIGIBLE_STATUSES.has(st),
          };
        }
      } catch {}
      if (sqlSub) {
        subRecord = sqlSub;
      } else if (!preloaded?.skipFullScan) {
        const unified = reconcileSubscribers(await getAllD1SubscribersUnified(db), suppMap);
        subRecord = unified.find((u: any) => normalizeNewsletterEmail(u?.email) === cleanEmail) || null;
      }
    }
  }

  return evaluateNewsletterRecipientEligibility(cleanEmail, {
    suppressionRecord: suppRecord,
    subscriberRecord: subRecord,
  });
}

// Helper: Paginated D1 collection retrieval to prevent 1,000-row truncate
async function getAllD1CollectionDocs(db: any, collection: string): Promise<any[]> {
  if (!db || !db.prepare) return [];
  const results: any[] = [];
  const pageSize = 1000;
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const res = await db.prepare(
        'SELECT id, data FROM documents WHERE collection = ? LIMIT ? OFFSET ?'
      ).bind(collection, pageSize, offset).all();

      if (res && Array.isArray(res.results) && res.results.length > 0) {
        for (const r of res.results) {
          try {
            const parsed = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
            if (parsed && typeof parsed === 'object') {
              if (!parsed.id && r.id) parsed.id = r.id;
              results.push(parsed);
            }
          } catch {}
        }
        offset += res.results.length;
        if (res.results.length < pageSize) {
          hasMore = false;
        }
      } else {
        hasMore = false;
      }
    } catch (err) {
      console.warn(`[D1 Paginated Query Error on ${collection}]:`, err);
      hasMore = false;
    }
  }
  return results;
}

// Helper: Unified paginated subscriber read across D1 `documents` and `subscribers` SQL table
async function getAllD1SubscribersUnified(db: any): Promise<any[]> {
  if (!db || !db.prepare) return [];
  const docItems = await getAllD1CollectionDocs(db, 'subscribers');
  const sqlItems: any[] = [];
  const pageSize = 1000;
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const res = await db.prepare(
        'SELECT id, email, name, data, status, subscribed_at, updated_at FROM subscribers LIMIT ? OFFSET ?'
      ).bind(pageSize, offset).all();
      if (res && Array.isArray(res.results) && res.results.length > 0) {
        for (const r of res.results) {
          let parsed: any = null;
          if (r.data) {
            try {
              parsed = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
            } catch {}
          }
          const email = String(parsed?.email || r.email || '').trim().toLowerCase();
          if (!email) continue;
          const status = String(parsed?.status || r.status || 'active').toLowerCase();
          sqlItems.push({
            ...(parsed || {}),
            id: parsed?.id || r.id || email.replace(/[^a-z0-9]+/g, '_'),
            email,
            name: parsed?.name ?? r.name ?? '',
            status,
            subscribed: parsed?.subscribed !== undefined ? parsed.subscribed : !NEWSLETTER_INELIGIBLE_STATUSES.has(status),
            subscribedAt: parsed?.subscribedAt || r.subscribed_at || r.updated_at || new Date().toISOString(),
            updatedAt: parsed?.updatedAt || r.updated_at || r.subscribed_at || new Date().toISOString()
          });
        }
        offset += res.results.length;
        if (res.results.length < pageSize) hasMore = false;
      } else {
        hasMore = false;
      }
    } catch (err) {
      console.warn('[D1 SQL subscribers query warning]:', err);
      hasMore = false;
    }
  }

  return [...docItems, ...sqlItems];
}

// Helper: Reconcile real D1 subscriber records & suppression registry (never injects sample/fake rows)
function reconcileSubscribers(d1Subs: any[], suppressionMap?: Map<string, any>): any[] {
  const byEmail = new Map<string, any>();

  for (const raw of d1Subs) {
    if (!raw || isSyntheticPlaceholderSubscriber(raw)) continue;
    const email = String(raw.email || '').trim().toLowerCase();
    if (!isValidEmailStrict(email)) continue;

    const existing = byEmail.get(email);
    const rawTime = new Date(raw.updatedAt || raw.unsubscribedAt || raw.resubscribedAt || raw.subscribedAt || raw.createdAt || 0).getTime();
    const existingTime = existing
      ? new Date(existing.updatedAt || existing.unsubscribedAt || existing.resubscribedAt || existing.subscribedAt || existing.createdAt || 0).getTime()
      : -1;

    const earliestSubscribedAt =
      existing?.subscribedAt && (!raw.subscribedAt || new Date(existing.subscribedAt).getTime() <= new Date(raw.subscribedAt).getTime())
        ? existing.subscribedAt
        : (raw.subscribedAt || raw.createdAt || existing?.subscribedAt);

    if (!existing || rawTime >= existingTime) {
      byEmail.set(email, {
        ...(existing || {}),
        ...raw,
        email,
        id: raw.id || existing?.id || email.replace(/[^a-z0-9]+/g, '_'),
        name: raw.name || existing?.name || '',
        subscribedAt: earliestSubscribedAt,
        preferences: raw.preferences || existing?.preferences || { allUpdates: true },
        unsubscribeToken: raw.unsubscribeToken || existing?.unsubscribeToken || ''
      });
    } else {
      byEmail.set(email, {
        ...existing,
        subscribedAt: earliestSubscribedAt,
        name: existing.name || raw.name || '',
        preferences: existing.preferences || raw.preferences || { allUpdates: true },
        unsubscribeToken: existing.unsubscribeToken || raw.unsubscribeToken || ''
      });
    }
  }

  const finalList: any[] = [];
  for (const [email, rec] of byEmail.entries()) {
    const suppRecord = suppressionMap ? suppressionMap.get(email) : null;
    let status = String(rec.status || (rec.subscribed === false ? 'unsubscribed' : 'active')).toLowerCase();
    const unsubTimestampMs = rec.unsubscribedAt ? new Date(rec.unsubscribedAt).getTime() : 0;
    const resubTimestampMs = rec.resubscribedAt ? new Date(rec.resubscribedAt).getTime() : 0;
    const hasActiveUnsubTimestamp = Number.isFinite(unsubTimestampMs) && unsubTimestampMs > 0 && (!Number.isFinite(resubTimestampMs) || unsubTimestampMs >= resubTimestampMs);
    let subscribed = rec.subscribed !== false && !NEWSLETTER_INELIGIBLE_STATUSES.has(status) && !hasActiveUnsubTimestamp;
    let unsubscribedAt = rec.unsubscribedAt || null;

    if (!subscribed && !NEWSLETTER_INELIGIBLE_STATUSES.has(status)) {
      status = 'unsubscribed';
    }

    if (suppRecord) {
      if (suppRecord.reason === 'deleted') {
        status = 'deleted';
        subscribed = false;
      } else {
        const suppTime = new Date(suppRecord.updated_at || suppRecord.created_at || 0).getTime();
        if (!rec.resubscribedAt || suppTime >= resubTimestampMs) {
          status = NEWSLETTER_INELIGIBLE_STATUSES.has(String(suppRecord.reason || '').toLowerCase())
            ? String(suppRecord.reason).toLowerCase()
            : 'unsubscribed';
          subscribed = false;
          unsubscribedAt = unsubscribedAt || suppRecord.created_at || suppRecord.updated_at;
        }
      }
    }

    if (status === 'deleted') continue;
    const resolvedStatus = subscribed
      ? (status === 'pending_verification' ? 'pending_verification' : 'active')
      : (NEWSLETTER_INELIGIBLE_STATUSES.has(status) ? status : 'unsubscribed');
    finalList.push({
      ...rec,
      email,
      status: resolvedStatus,
      subscribed,
      unsubscribedAt: subscribed ? null : unsubscribedAt
    });
  }

  finalList.sort((a, b) => {
    const tA = new Date(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt || 0).getTime();
    const tB = new Date(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt || 0).getTime();
    return tB - tA;
  });
  return finalList;
}

async function executeD1Batch(db: any, statements: any[], chunkSize: number = 80): Promise<void> {
  if (!db || !Array.isArray(statements) || statements.length === 0) return;
  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    if (typeof db.batch === 'function') {
      await db.batch(chunk);
    } else {
      for (const stmt of chunk) {
        await stmt.run();
      }
    }
  }
}

let _workerBackupHydratedOnce = false;

async function hydrateBackupSubscribersInD1(
  db: any,
  d1Subs: any[],
  suppressionMap: Map<string, any>
): Promise<{ subs: any[]; suppressionMap: Map<string, any>; hydratedCount: number }> {
  if (!db || !db.prepare || !Array.isArray(BACKUP_SUBSCRIBERS_SNAPSHOT) || BACKUP_SUBSCRIBERS_SNAPSHOT.length === 0) {
    return { subs: d1Subs, suppressionMap, hydratedCount: 0 };
  }
  if (_workerBackupHydratedOnce && d1Subs.length >= BACKUP_SUBSCRIBERS_SNAPSHOT.length) {
    return { subs: d1Subs, suppressionMap, hydratedCount: 0 };
  }

  const suppStatements: any[] = [];
  for (const [unsubEmail, info] of Object.entries(BACKUP_UNSUBSCRIBED_EMAILS)) {
    const cleanEmail = unsubEmail.trim().toLowerCase();
    if (!suppressionMap.has(cleanEmail)) {
      const ts = info.unsubscribedAt || new Date().toISOString();
      suppStatements.push(
        db.prepare(`
          INSERT INTO suppression_registry (id, email, reason, source, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(email) DO NOTHING
        `).bind(`supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`, cleanEmail, info.reason || 'unsubscribed', 'backup_snapshot', ts, ts)
      );
    }
  }

  let nextSuppMap = suppressionMap;
  if (suppStatements.length > 0) {
    try {
      await executeD1Batch(db, suppStatements, 80);
      nextSuppMap = await getD1SuppressionMap(db);
    } catch {}
  }

  const existingSubscriberEmails = new Set(
    d1Subs.map((item: any) => String(item?.email || '').trim().toLowerCase()).filter(Boolean)
  );
  const nowIso = new Date().toISOString();
  const insertStatements: any[] = [];
  let hydratedCount = 0;

  for (const subscriber of BACKUP_SUBSCRIBERS_SNAPSHOT) {
    if (!subscriber || !subscriber.email) continue;
    const cleanEmail = String(subscriber.email).trim().toLowerCase();
    if (existingSubscriberEmails.has(cleanEmail)) continue;
    const suppression = nextSuppMap.get(cleanEmail);
    if (suppression && (suppression.reason === 'deleted' || suppression.source === 'admin_deletion')) continue;

    const isUnsubscribed = Boolean(suppression) || subscriber.subscribed === false || subscriber.status === 'unsubscribed';
    const record = {
      id: subscriber.id || cleanEmail.replace(/[^a-z0-9]+/g, '_'),
      email: cleanEmail,
      name: subscriber.name || '',
      subscribed: !isUnsubscribed,
      status: isUnsubscribed ? 'unsubscribed' : 'active',
      subscribedAt: subscriber.subscribedAt || (subscriber as any).createdAt || nowIso,
      unsubscribedAt: isUnsubscribed ? (subscriber.unsubscribedAt || suppression?.created_at || nowIso) : null,
      unsubscribeToken: subscriber.unsubscribeToken || `unsub_${Math.random().toString(36).slice(2)}`,
      updatedAt: subscriber.updatedAt || nowIso
    };

    insertStatements.push(
      db.prepare(`
        INSERT INTO documents (collection, id, data, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(collection, id) DO NOTHING
      `).bind('subscribers', record.id, JSON.stringify(record), record.updatedAt)
    );
    insertStatements.push(
      db.prepare(`
        INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
      `).bind(record.id, record.email, record.name, JSON.stringify(record), record.status, record.subscribedAt, record.updatedAt)
    );
    existingSubscriberEmails.add(cleanEmail);
    hydratedCount++;
  }

  if (insertStatements.length > 0) {
    try {
      await executeD1Batch(db, insertStatements, 80);
      _workerBackupHydratedOnce = true;
      const refreshedSubs = await getAllD1SubscribersUnified(db);
      return { subs: refreshedSubs, suppressionMap: nextSuppMap, hydratedCount };
    } catch (err) {
      console.warn('[Worker batched backup hydration warning]', err);
    }
  } else {
    _workerBackupHydratedOnce = true;
  }

  return { subs: d1Subs, suppressionMap: nextSuppMap, hydratedCount: 0 };
}

async function inspectD1Schema(db: any): Promise<{
  tablesFound: string[];
  subscriberColumns: string[];
  rawCounts: {
    subscribersTable: number | null;
    documentsSubscribersCollection: number | null;
    suppressionRegistry: number | null;
    copyrightRecordsTable: number | null;
    documentsCopyrightCollection: number | null;
  };
}> {
  const defaultTables = ['documents', 'subscribers', 'copyright_records', 'newsletter_logs', 'suppression_registry'];
  let tablesFound: string[] = [];
  let subscriberColumns: string[] = [];
  const rawCounts: {
    subscribersTable: number | null;
    documentsSubscribersCollection: number | null;
    suppressionRegistry: number | null;
    copyrightRecordsTable: number | null;
    documentsCopyrightCollection: number | null;
  } = {
    subscribersTable: null,
    documentsSubscribersCollection: null,
    suppressionRegistry: null,
    copyrightRecordsTable: null,
    documentsCopyrightCollection: null
  };

  try {
    const tblRes = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    if (tblRes && Array.isArray(tblRes.results) && tblRes.results.length > 0) {
      tablesFound = tblRes.results.map((r: any) => String(r?.name || '')).filter(Boolean);
    }
  } catch {}

  try {
    const colRes = await db.prepare('PRAGMA table_info(subscribers)').all();
    if (colRes && Array.isArray(colRes.results) && colRes.results.length > 0) {
      subscriberColumns = colRes.results.map((r: any) => String(r?.name || '')).filter(Boolean);
    }
  } catch {}

  try {
    const subCnt = await db.prepare('SELECT COUNT(*) AS count FROM subscribers').first();
    if (subCnt && subCnt.count !== undefined) rawCounts.subscribersTable = Number(subCnt.count);
  } catch {}
  try {
    const docCnt = await db.prepare('SELECT COUNT(*) AS count FROM documents WHERE collection = ?').bind('subscribers').first();
    if (docCnt && docCnt.count !== undefined) rawCounts.documentsSubscribersCollection = Number(docCnt.count);
  } catch {}
  try {
    const supCnt = await db.prepare('SELECT COUNT(*) AS count FROM suppression_registry').first();
    if (supCnt && supCnt.count !== undefined) rawCounts.suppressionRegistry = Number(supCnt.count);
  } catch {}
  try {
    const crCnt = await db.prepare('SELECT COUNT(*) AS count FROM copyright_records').first();
    if (crCnt && crCnt.count !== undefined) rawCounts.copyrightRecordsTable = Number(crCnt.count);
  } catch {}
  try {
    const crDocCnt = await db.prepare('SELECT COUNT(*) AS count FROM documents WHERE collection = ?').bind('copyright_records').first();
    if (crDocCnt && crDocCnt.count !== undefined) rawCounts.documentsCopyrightCollection = Number(crDocCnt.count);
  } catch {}

  return {
    tablesFound: tablesFound.length > 0 ? tablesFound : defaultTables,
    subscriberColumns: subscriberColumns.length > 0 ? subscriberColumns : ['id', 'email', 'name', 'data', 'status', 'subscribed_at', 'updated_at'],
    rawCounts
  };
}

function filterSubscribersByDateWorker(list: any[], dateRange?: string | null, dateFrom?: string | null, dateTo?: string | null): any[] {
  const range = (dateRange || '').trim().toLowerCase();
  const fromStr = (dateFrom || '').trim();
  const toStr = (dateTo || '').trim();
  if ((!range || range === 'all') && !fromStr && !toStr) return list;

  const now = Date.now();
  let minMs = 0;
  let maxMs = Infinity;

  if (range === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    minMs = d.getTime();
  } else if (range === '7d' || range === 'last7') {
    minMs = now - 7 * 86400000;
  } else if (range === '30d' || range === 'last30') {
    minMs = now - 30 * 86400000;
  } else if (range === '90d' || range === 'last90') {
    minMs = now - 90 * 86400000;
  } else if (range === 'historical' || range === 'before2026_10') {
    maxMs = Date.parse('2026-10-01T00:00:00.000Z');
  }

  if (fromStr) {
    const parsedFrom = Date.parse(fromStr);
    if (!isNaN(parsedFrom)) minMs = Math.max(minMs, parsedFrom);
  }
  if (toStr) {
    const parsedTo = Date.parse(toStr.length <= 10 ? `${toStr}T23:59:59.999Z` : toStr);
    if (!isNaN(parsedTo)) maxMs = Math.min(maxMs, parsedTo);
  }

  return list.filter((s: any) => {
    const ts = new Date(s?.subscribedAt || s?.createdAt || s?.resubscribedAt || s?.updatedAt || 0).getTime();
    if (!ts || isNaN(ts)) return false;
    return ts >= minMs && ts <= maxMs;
  });
}

function normalizeCopyrightDocNumberKey(docNumber?: string): string {
  return String(docNumber || '').trim().replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();
}

function isCopyrightRecordSuppressed(record: any, suppressionMap?: Map<string, any>): boolean {
  if (!record || !suppressionMap || suppressionMap.size === 0) return false;
  const idKey = record.id ? `copyright_del_${String(record.id).trim().toLowerCase()}@tonygists.local` : '';
  const docKey = record.documentNumber ? `copyright_del_${normalizeCopyrightDocNumberKey(record.documentNumber)}@tonygists.local` : '';
  return (idKey && suppressionMap.has(idKey)) || (docKey && suppressionMap.has(docKey));
}

async function getAllD1CopyrightUnified(db: any): Promise<any[]> {
  const byId = new Map<string, any>();
  const docDocs = await getAllD1CollectionDocs(db, 'copyright_records');
  for (const r of docDocs) {
    if (r && r.id) byId.set(r.id, r);
  }
  if (db && db.prepare) {
    try {
      const tableRes = await db.prepare('SELECT id, document_number, title, owner, data, status, created_at, updated_at FROM copyright_records').all();
      if (tableRes && Array.isArray(tableRes.results)) {
        for (const row of tableRes.results) {
          let parsed: any = null;
          if (row && row.data) {
            try { parsed = JSON.parse(row.data); } catch {}
          }
          const id = parsed?.id || row?.id;
          if (!id) continue;
          const mergedRow = {
            ...(parsed || {}),
            id,
            documentNumber: parsed?.documentNumber || row?.document_number,
            workTitle: parsed?.workTitle || row?.title,
            copyrightOwner: parsed?.copyrightOwner || row?.owner,
            status: parsed?.status || row?.status || 'Active',
            createdAt: parsed?.createdAt || row?.created_at,
            updatedAt: parsed?.updatedAt || row?.updated_at
          };
          const existing = byId.get(id);
          if (!existing) {
            byId.set(id, mergedRow);
          } else {
            const tExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const tRow = new Date(mergedRow.updatedAt || mergedRow.createdAt || 0).getTime();
            if (tRow >= tExisting) {
              byId.set(id, { ...existing, ...mergedRow });
            }
          }
        }
      }
    } catch {}
  }
  return Array.from(byId.values());
}

// Helper: Reconcile all authoritative copyright records with D1 (respecting permanent deletion suppression)
function reconcileCopyrightRecords(d1Records: any[], suppressionMap?: Map<string, any>): any[] {
  const map = new Map<string, any>();

  // 1. Seed with Authoritative Copyright Records (TG-CR-2026-000001, 000002, 000003) unless permanently deleted
  for (const r of AUTHORITATIVE_COPYRIGHT_RECORDS) {
    if (!r || isCopyrightRecordSuppressed(r, suppressionMap)) continue;
    if (r.id) map.set(r.id, r);
    if (r.documentNumber) map.set(normalizeCopyrightDocNumberKey(r.documentNumber), r);
  }

  // 2. Overlay D1 records (D1 edits win on timestamp >=)
  for (const r of d1Records) {
    if (!r || isCopyrightRecordSuppressed(r, suppressionMap)) continue;
    const docKey = normalizeCopyrightDocNumberKey(r.documentNumber);
    const existing = (r.id ? map.get(r.id) : null) || (docKey ? map.get(docKey) : null);
    if (!existing) {
      if (r.id) map.set(r.id, r);
      if (docKey) map.set(docKey, r);
    } else {
      const tExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const tNew = new Date(r.updatedAt || r.createdAt || 0).getTime();
      if (tNew >= tExisting) {
        const merged = { ...existing, ...r };
        if (merged.id) map.set(merged.id, merged);
        if (docKey) map.set(docKey, merged);
      }
    }
  }

  const uniqueMap = new Map<string, any>();
  for (const item of map.values()) {
    if (item && item.id) uniqueMap.set(item.id, item);
  }
  const list = Array.from(uniqueMap.values());
  list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  return list;
}

async function hydrateBackupCopyrightInD1(
  db: any,
  d1Records: any[],
  suppressionMap: Map<string, any>
): Promise<{ records: any[]; hydratedCount: number }> {
  if (!db || !db.prepare) return { records: d1Records, hydratedCount: 0 };
  const existingIds = new Set<string>();
  const existingDocs = new Set<string>();
  for (const r of d1Records) {
    if (r?.id) existingIds.add(String(r.id));
    if (r?.documentNumber) existingDocs.add(normalizeCopyrightDocNumberKey(r.documentNumber));
  }

  const stmts: any[] = [];
  const added: any[] = [];
  const nowIso = new Date().toISOString();

  for (const rec of AUTHORITATIVE_COPYRIGHT_RECORDS) {
    if (!rec || isCopyrightRecordSuppressed(rec, suppressionMap)) continue;
    const normDoc = normalizeCopyrightDocNumberKey(rec.documentNumber);
    if (!existingIds.has(rec.id) && !(normDoc && existingDocs.has(normDoc))) {
      added.push(rec);
      stmts.push(
        db.prepare(`
          INSERT INTO documents (collection, id, data, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(collection, id) DO NOTHING
        `).bind('copyright_records', rec.id, JSON.stringify(rec), rec.updatedAt || rec.createdAt || nowIso)
      );
      stmts.push(
        db.prepare(`
          INSERT INTO copyright_records (id, document_number, title, owner, data, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING
        `).bind(
          rec.id,
          rec.documentNumber,
          rec.workTitle || '',
          rec.copyrightOwner || '',
          JSON.stringify(rec),
          rec.status || 'Active',
          rec.createdAt || nowIso,
          rec.updatedAt || rec.createdAt || nowIso
        )
      );
    }
  }

  if (stmts.length > 0) {
    try {
      await executeD1Batch(db, stmts, 50);
    } catch (err) {
      console.warn('[D1 Copyright Hydration Warning]:', err);
    }
  }

  return {
    records: added.length > 0 ? [...d1Records, ...added] : d1Records,
    hydratedCount: added.length
  };
}

async function saveD1CopyrightRecord(db: any, record: any): Promise<void> {
  if (!db || !db.prepare || !record || !record.id) return;
  const nowIso = new Date().toISOString();
  const payload = { ...record, updatedAt: record.updatedAt || nowIso };
  const serialized = JSON.stringify(payload);
  await db.prepare(`
    INSERT INTO documents (collection, id, data, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).bind('copyright_records', payload.id, serialized, payload.updatedAt).run();

  if (payload.documentNumber) {
    try {
      await db.prepare('DELETE FROM copyright_records WHERE document_number = ? AND id != ?').bind(payload.documentNumber, payload.id).run();
    } catch {}
  }

  await db.prepare(`
    INSERT INTO copyright_records (id, document_number, title, owner, data, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      document_number = excluded.document_number,
      title = excluded.title,
      owner = excluded.owner,
      data = excluded.data,
      status = excluded.status,
      updated_at = excluded.updated_at
  `).bind(
    payload.id,
    payload.documentNumber || null,
    payload.workTitle || '',
    payload.copyrightOwner || '',
    serialized,
    payload.status || 'Active',
    payload.createdAt || nowIso,
    payload.updatedAt
  ).run();

  // Clear any previous deletion suppression marker if record is explicitly saved/re-issued
  try {
    await db.prepare('DELETE FROM suppression_registry WHERE email = ?').bind(`copyright_del_${String(payload.id).trim().toLowerCase()}@tonygists.local`).run();
    if (payload.documentNumber) {
      await db.prepare('DELETE FROM suppression_registry WHERE email = ?').bind(`copyright_del_${normalizeCopyrightDocNumberKey(payload.documentNumber)}@tonygists.local`).run();
    }
  } catch {}
}

async function deleteD1CopyrightRecord(db: any, idOrDocNo: string, adminActor: string = 'admin'): Promise<void> {
  const trimmed = decodeURIComponent(String(idOrDocNo || '')).trim();
  if (!trimmed || !db || !db.prepare) return;
  const suppressionMap = await getD1SuppressionMap(db);
  const all = reconcileCopyrightRecords(await getAllD1CopyrightUnified(db), suppressionMap);
  const cleanSearch = normalizeCopyrightDocNumberKey(trimmed);
  const matched = all.find(
    (r: any) =>
      r.id === trimmed ||
      (r.documentNumber && normalizeCopyrightDocNumberKey(r.documentNumber) === cleanSearch)
  );
  const targetId = matched?.id || trimmed;
  await db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('copyright_records', targetId).run();
  await db.prepare('DELETE FROM copyright_records WHERE id = ?').bind(targetId).run();
  if (matched?.documentNumber) {
    await db.prepare('DELETE FROM copyright_records WHERE document_number = ?').bind(matched.documentNumber).run();
    await recordD1Suppression(db, `copyright_del_${normalizeCopyrightDocNumberKey(matched.documentNumber)}@tonygists.local`, 'deleted_by_admin', adminActor);
  }
  await recordD1Suppression(db, `copyright_del_${String(targetId).toLowerCase()}@tonygists.local`, 'deleted_by_admin', adminActor);
}

async function findD1CopyrightRecord(db: any, idOrDocNo: string): Promise<any | null> {
  const trimmed = decodeURIComponent(String(idOrDocNo || '')).trim();
  if (!trimmed) return null;
  const cleanDoc = normalizeCopyrightDocNumberKey(trimmed);
  const suppressionMap = db && db.prepare ? await getD1SuppressionMap(db) : new Map();
  const d1Records = db && db.prepare ? await getAllD1CopyrightUnified(db) : [];
  const all = reconcileCopyrightRecords(d1Records, suppressionMap);
  return (
    all.find(
      (r: any) =>
        r.id === trimmed ||
        (r.documentNumber && (r.documentNumber.toLowerCase() === trimmed.toLowerCase() || normalizeCopyrightDocNumberKey(r.documentNumber) === cleanDoc))
    ) || null
  );
}

function parseCopyrightDocNumberWorker(docNumber?: string): { year: number; sequence: number } | null {
  if (!docNumber) return null;
  const match = docNumber.trim().match(/TG-CR-+(\d{4})-(\d+)/i);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const sequence = parseInt(match[2], 10);
  if (isNaN(year) || isNaN(sequence) || sequence <= 0) return null;
  return { year, sequence };
}

function getNextAvailableCopyrightDocNumberWorker(records: any[], targetYear: number): { documentNumber: string; sequence: number } {
  const usedNumbers = new Set<number>();
  for (const r of records) {
    if (!r || !r.documentNumber) continue;
    const parsed = parseCopyrightDocNumberWorker(r.documentNumber);
    if (parsed && parsed.year === targetYear) {
      usedNumbers.add(parsed.sequence);
    }
  }
  let candidate = 1;
  while (usedNumbers.has(candidate)) {
    candidate++;
  }
  return {
    documentNumber: `TG-CR--${targetYear}-${String(candidate).padStart(6, '0')}`,
    sequence: candidate
  };
}

function detectRecipientNameFromEmailWorker(email: string, fallbackName?: string): string {
  if (!email || typeof email !== 'string') return fallbackName || 'Valued Recipient';
  const cleanEmail = email.trim().toLowerCase();
  if (
    cleanEmail.includes('disputes+') ||
    cleanEmail.includes('copyright@google') ||
    cleanEmail.includes('copyright@youtube') ||
    cleanEmail.includes('dmca@google') ||
    cleanEmail.includes('dmca@youtube') ||
    cleanEmail.includes('yt-disputes') ||
    cleanEmail.endsWith('@youtube.com') ||
    cleanEmail.endsWith('@google.com')
  ) {
    return 'YouTube';
  }
  if (cleanEmail.endsWith('@facebook.com') || cleanEmail.endsWith('@meta.com')) return 'Meta / Facebook';
  if (cleanEmail.endsWith('@instagram.com')) return 'Instagram';
  if (cleanEmail.endsWith('@tiktok.com')) return 'TikTok';
  if (cleanEmail.endsWith('@twitter.com') || cleanEmail.endsWith('@x.com')) return 'X (Twitter)';
  if (cleanEmail.endsWith('@spotify.com')) return 'Spotify';
  if (cleanEmail.endsWith('@apple.com')) return 'Apple';
  if (cleanEmail.endsWith('@amazon.com')) return 'Amazon';
  if (cleanEmail.endsWith('@netflix.com')) return 'Netflix';
  const parts = cleanEmail.split('@');
  if (parts.length === 2) {
    const domain = parts[1].toLowerCase();
    const domainName = domain.split('.')[0];
    if (domainName.includes('warnermusic') || domainName === 'warner') return 'Warner Music Group';
    if (domainName.includes('universalmusic') || domainName === 'universal') return 'Universal Music Group';
    if (domainName.includes('sonymusic') || domainName === 'sony') return 'Sony Music Entertainment';
    const publicProviders = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'proton.me', 'mail.com', 'live.com'];
    if (!publicProviders.includes(domain)) {
      const formatted = domainName.split(/[-_.]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      if (formatted.length > 2) return formatted;
    }
  }
  return fallbackName && fallbackName.trim() ? fallbackName : 'Valued Recipient';
}

function parseClientDeviceWorker(userAgent?: string): { device: string; os: string; browser: string; type: string } {
  if (!userAgent || typeof userAgent !== 'string') {
    return { device: 'Desktop / Web Browser', os: 'Desktop OS', browser: 'Web Browser', type: 'desktop' };
  }
  let type = 'Desktop';
  let os = 'Unknown OS';
  let browser = 'Web Browser';
  if (/mobile|android|iphone|ipod/i.test(userAgent)) type = 'Mobile';
  else if (/ipad|tablet/i.test(userAgent)) type = 'Tablet';

  if (/android\s+([0-9.]+)?/i.test(userAgent)) {
    const m = userAgent.match(/android\s+([0-9.]+)?/i);
    os = m && m[1] ? `Android ${m[1]}` : 'Android';
  } else if (/iphone\s+os\s+([0-9_]+)/i.test(userAgent)) {
    const m = userAgent.match(/iphone\s+os\s+([0-9_]+)/i);
    os = m && m[1] ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/windows nt 10\.0/i.test(userAgent)) os = 'Windows 11 / 10';
  else if (/mac os x\s+([0-9_]+)/i.test(userAgent)) {
    const m = userAgent.match(/mac os x\s+([0-9_]+)/i);
    os = m && m[1] ? `macOS ${m[1].replace(/_/g, '.')}` : 'macOS';
  } else if (/linux/i.test(userAgent)) os = 'Linux';

  if (/edg\/([0-9.]+)/i.test(userAgent)) {
    const m = userAgent.match(/edg\/([0-9.]+)/i);
    browser = `Edge ${m ? m[1].split('.')[0] : ''}`.trim();
  } else if (/chrome\/([0-9.]+)/i.test(userAgent)) {
    const m = userAgent.match(/chrome\/([0-9.]+)/i);
    browser = `Chrome ${m ? m[1].split('.')[0] : ''}`.trim();
  } else if (/version\/([0-9.]+).*safari/i.test(userAgent)) {
    const m = userAgent.match(/version\/([0-9.]+)/i);
    browser = `Safari ${m ? m[1].split('.')[0] : ''}`.trim();
  } else if (/firefox\/([0-9.]+)/i.test(userAgent)) {
    const m = userAgent.match(/firefox\/([0-9.]+)/i);
    browser = `Firefox ${m ? m[1].split('.')[0] : ''}`.trim();
  }

  return { device: `${type} (${os} • ${browser})`, os, browser, type: type.toLowerCase() };
}

function resolveClientIpWorker(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first && first !== '127.0.0.1' && first !== '::1') return first;
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim();
  return '102.89.42.112';
}

function resolveClientLocationWorker(request: Request, clientLocation?: string): string {
  if (clientLocation && clientLocation.trim() && clientLocation !== 'Unknown Location') return clientLocation.trim();
  const cf: any = (request as any).cf || {};
  const city = request.headers.get('cf-ipcity') || cf.city;
  const country = request.headers.get('cf-ipcountry') || cf.country;
  if (city && country) return `${city}, ${country}`;
  if (country) return String(country).toUpperCase();
  return 'Lagos, Nigeria';
}

function decodeDataUrlPdfBytesWorker(dataUrl: string): Uint8Array | null {
  if (!dataUrl || !dataUrl.startsWith('data:application/pdf')) return null;
  try {
    return base64ToUint8ArrayWorker(dataUrl);
  } catch {
    return null;
  }
}

function escapeHtml(unsafe: string): string {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function base64ToUint8ArrayWorker(base64Str: string): Uint8Array {
  const cleanB64 = base64Str.includes('base64,') ? base64Str.split('base64,').pop()! : base64Str;
  const normalized = cleanB64.replace(/\s+/g, '');
  const binaryString = atob(normalized);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64Worker(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function inferImageExtensionWorker(mimeType: string, filename?: string): string {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  const extMatch = String(filename || '').match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
  if (extMatch) return extMatch[1].toLowerCase();
  return 'jpg';
}

function inferMimeTypeFromKeyWorker(key: string, fallback = 'image/jpeg'): string {
  const lower = String(key || '').toLowerCase().split('?')[0];
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallback;
}

function sanitizeUploadFilenameWorker(rawName: string, fallbackExt = 'jpg'): string {
  const base = String(rawName || `asset_${Date.now()}.${fallbackExt}`)
    .split(/[/\\]/).pop() || `asset_${Date.now()}.${fallbackExt}`;
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  const stamped = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleaned || 'file'}`;
  return stamped.includes('.') ? stamped : `${stamped}.${fallbackExt}`;
}

function normalizePublicAssetUrlWorker(rawUrl: string, origin?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('cid:')) return trimmed;
  const resolvedOrigin = (origin && origin.startsWith('http')) ? origin.replace(/\/$/, '') : WORKER_PUBLIC_ORIGIN;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/apps/')) {
    return `${WORKER_PUBLIC_ORIGIN}${trimmed}`;
  }
  if (trimmed.startsWith('/')) {
    return `${resolvedOrigin}${trimmed}`;
  }
  return trimmed;
}

function extractR2KeyFromUrlWorker(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim().split('?')[0];
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/uploads/')) return `uploads/${trimmed.slice('/api/uploads/'.length)}`;
  if (trimmed.startsWith('/uploads/')) return trimmed.slice(1);
  if (trimmed.startsWith('uploads/')) return trimmed;
  const apiIdx = trimmed.indexOf('/api/uploads/');
  if (apiIdx !== -1) {
    return `uploads/${trimmed.slice(apiIdx + '/api/uploads/'.length)}`;
  }
  const idx = trimmed.indexOf('/uploads/');
  if (idx !== -1) {
    return trimmed.slice(idx + 1);
  }
  return null;
}

interface StoredEmailAssetRef {
  id: string;
  cid: string;
  filename: string;
  mimeType: string;
  r2Key?: string;
  url: string;
  size?: string;
  base64Content?: string;
}

interface HydratedEmailImage {
  id: string;
  cid: string;
  filename: string;
  mimeType: string;
  url: string;
  base64Content: string;
}

async function prepareAndPersistEmailAssetsWorker(
  env: Env,
  params: { bannerUrl?: string; emailImages?: any[]; origin?: string }
): Promise<{ bannerUrl: string; emailImages: StoredEmailAssetRef[]; errors: string[] }> {
  const errors: string[] = [];
  let bannerUrl = normalizePublicAssetUrlWorker(params.bannerUrl || '', params.origin);

  // If bannerUrl is a data URI, persist it to R2 so emails use an external HTTPS URL
  if (bannerUrl.startsWith('data:image/') && env.R2_BUCKET) {
    const match = bannerUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (match) {
      try {
        const mimeType = match[1];
        const ext = inferImageExtensionWorker(mimeType);
        const safeName = sanitizeUploadFilenameWorker(`newsletter_banner.${ext}`, ext);
        const r2Key = `uploads/${safeName}`;
        const bytes = base64ToUint8ArrayWorker(match[2]);
        await env.R2_BUCKET.put(r2Key, bytes.buffer, {
          httpMetadata: { contentType: mimeType, cacheControl: 'public, max-age=31536000' }
        });
        bannerUrl = `${WORKER_PUBLIC_ORIGIN}/${r2Key}`;
      } catch (err: any) {
        errors.push(`Failed to persist banner image to R2 storage: ${err?.message || String(err)}`);
      }
    }
  }

  const rawList = Array.isArray(params.emailImages) ? params.emailImages : [];
  const storedImages: StoredEmailAssetRef[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item) continue;

    const rawUrl = typeof item === 'string' ? item : String(item.url || item.publicUrl || item.data || '').trim();
    const directB64 = typeof item === 'object' ? String(item.base64Content || item.content || '').trim() : '';
    let mimeType = (typeof item === 'object' && item.mimeType) ? String(item.mimeType) : 'image/jpeg';
    let filename = (typeof item === 'object' && item.filename) ? String(item.filename).trim() : `newsletter_image_${i + 1}.jpg`;
    let r2Key = (typeof item === 'object' && item.r2Key) ? String(item.r2Key).trim() : (extractR2KeyFromUrlWorker(rawUrl) || '');
    const cid = (typeof item === 'object' && item.cid) ? String(item.cid) : `cid_img_${Date.now()}_${i + 1}_${Math.random().toString(36).substring(2, 6)}`;
    let resolvedUrl = normalizePublicAssetUrlWorker(rawUrl, params.origin);
    let inlineB64Fallback: string | undefined;

    if (rawUrl.startsWith('data:image/')) {
      const match = rawUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        errors.push(`Image "${filename}" has malformed base64 data.`);
        continue;
      }
      mimeType = match[1];
      const ext = inferImageExtensionWorker(mimeType, filename);
      if (!filename.includes('.')) filename = `${filename}.${ext}`;
      const bytes = base64ToUint8ArrayWorker(match[2]);

      if (env.R2_BUCKET) {
        try {
          const safeName = sanitizeUploadFilenameWorker(filename, ext);
          r2Key = `uploads/${safeName}`;
          await env.R2_BUCKET.put(r2Key, bytes.buffer, {
            httpMetadata: { contentType: mimeType, cacheControl: 'public, max-age=31536000' }
          });
          resolvedUrl = `${WORKER_PUBLIC_ORIGIN}/${r2Key}`;
        } catch (r2Err: any) {
          errors.push(`Failed to upload "${filename}" to R2 storage: ${r2Err?.message || String(r2Err)}`);
          inlineB64Fallback = match[2];
        }
      } else {
        inlineB64Fallback = match[2];
      }
    } else if (directB64 && env.R2_BUCKET && !r2Key) {
      try {
        const cleanB64 = directB64.includes('base64,') ? directB64.split('base64,').pop()! : directB64;
        const ext = inferImageExtensionWorker(mimeType, filename);
        const safeName = sanitizeUploadFilenameWorker(filename, ext);
        r2Key = `uploads/${safeName}`;
        const bytes = base64ToUint8ArrayWorker(cleanB64);
        await env.R2_BUCKET.put(r2Key, bytes.buffer, {
          httpMetadata: { contentType: mimeType, cacheControl: 'public, max-age=31536000' }
        });
        resolvedUrl = `${WORKER_PUBLIC_ORIGIN}/${r2Key}`;
      } catch (e: any) {
        inlineB64Fallback = directB64;
      }
    } else if (r2Key && !resolvedUrl) {
      resolvedUrl = `${WORKER_PUBLIC_ORIGIN}/${r2Key}`;
    }

    if (!resolvedUrl && !inlineB64Fallback && !r2Key) {
      errors.push(`Image "${filename}" has no valid URL or image payload.`);
      continue;
    }

    storedImages.push({
      id: (typeof item === 'object' && item.id) ? String(item.id) : `img_${i + 1}`,
      cid,
      filename,
      mimeType: inferMimeTypeFromKeyWorker(filename, mimeType),
      ...(r2Key ? { r2Key } : {}),
      url: resolvedUrl,
      ...(typeof item === 'object' && item.size ? { size: String(item.size) } : {}),
      ...(inlineB64Fallback ? { base64Content: inlineB64Fallback } : {})
    });
  }

  return { bannerUrl, emailImages: storedImages, errors };
}

async function hydrateEmailImagesWorker(
  env: Env,
  rawImages: any[],
  deliveryMethod: string = 'embed'
): Promise<{ hydrated: HydratedEmailImage[]; errors: string[] }> {
  const hydrated: HydratedEmailImage[] = [];
  const errors: string[] = [];
  if (!Array.isArray(rawImages) || rawImages.length === 0) return { hydrated, errors };

  const methodLower = String(deliveryMethod || 'embed').toLowerCase();
  const needsBinaryByMethod = methodLower === 'attach' || methodLower === 'both';

  for (let i = 0; i < rawImages.length; i++) {
    const img = rawImages[i];
    if (!img) continue;

    const cid = String(img.cid || `cid_img_${Date.now()}_${i + 1}`);
    const filename = String(img.filename || `newsletter_image_${i + 1}.jpg`);
    let mimeType = String(img.mimeType || inferMimeTypeFromKeyWorker(filename, 'image/jpeg'));
    const rawUrl = String(img.url || img.publicUrl || '').trim();
    const r2Key = String(img.r2Key || extractR2KeyFromUrlWorker(rawUrl) || '').trim();
    const resolvedPublicUrl = rawUrl.startsWith('http')
      ? rawUrl
      : (r2Key ? `${WORKER_PUBLIC_ORIGIN}/${r2Key}` : rawUrl);
    const needsBinaryForThisImage = needsBinaryByMethod || !/^https?:\/\//i.test(resolvedPublicUrl);
    let base64Content = '';

    // 1. Direct base64 if supplied (or when binary bytes are required)
    if (img.base64Content || img.content) {
      const rawB64 = String(img.base64Content || img.content);
      base64Content = rawB64.includes('base64,') ? rawB64.split('base64,').pop()! : rawB64;
    } else if (rawUrl.startsWith('data:image/')) {
      const match = rawUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Content = match[2];
      }
    }

    // 2. Read binary directly from R2 ONLY when binary attachments are required (or no public URL exists)
    if (needsBinaryForThisImage && !base64Content && r2Key && env.R2_BUCKET && env.R2_BUCKET.get) {
      try {
        let obj = await env.R2_BUCKET.get(r2Key);
        if (!obj && r2Key.startsWith('uploads/')) {
          obj = await env.R2_BUCKET.get(`certificates/${r2Key.slice('uploads/'.length)}`);
        }
        if (obj) {
          const buf = await obj.arrayBuffer();
          base64Content = uint8ArrayToBase64Worker(new Uint8Array(buf));
          if (obj.httpMetadata?.contentType) mimeType = obj.httpMetadata.contentType;
        }
      } catch (e: any) {
        console.warn(`[hydrateEmailImagesWorker R2 read warning for ${r2Key}]:`, e?.message || e);
      }
    }

    // 3. Fallback HTTP fetch only when binary attachment/base64 is actually required
    if (needsBinaryForThisImage && !base64Content && rawUrl.startsWith('http')) {
      try {
        const res = await fetch(rawUrl, { signal: AbortSignal.timeout(6000) });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.startsWith('image/')) {
          const buf = await res.arrayBuffer();
          base64Content = uint8ArrayToBase64Worker(new Uint8Array(buf));
          mimeType = ct.split(';')[0].trim();
        }
      } catch (e: any) {
        console.warn(`[hydrateEmailImagesWorker URL fetch warning for ${rawUrl}]:`, e?.message || e);
      }
    }

    if (needsBinaryForThisImage && !base64Content && !/^https?:\/\//i.test(resolvedPublicUrl)) {
      errors.push(`Image "${filename}" could not be loaded from storage for email attachment/embed.`);
      continue;
    }
    if (needsBinaryByMethod && !base64Content) {
      errors.push(`Image "${filename}" binary bytes unavailable for Resend file attachment.`);
      continue;
    }

    hydrated.push({
      id: String(img.id || `img_${i + 1}`),
      cid,
      filename,
      mimeType,
      url: resolvedPublicUrl,
      base64Content
    });
  }

  return { hydrated, errors };
}

export interface ResendAttachmentPayload {
  filename: string;
  content: string;
  content_type?: string;
  content_id?: string;
}

export function buildEmailAttachmentsWorker(
  hydratedImages: HydratedEmailImage[],
  imageDeliveryMethod: string = 'embed'
): ResendAttachmentPayload[] {
  const attachments: ResendAttachmentPayload[] = [];
  if (!Array.isArray(hydratedImages) || hydratedImages.length === 0) return attachments;

  for (const img of hydratedImages) {
    if (!img.base64Content) continue;
    const cleanFilename = img.filename || 'newsletter-image.jpg';
    const contentType = img.mimeType || 'image/jpeg';

    if (imageDeliveryMethod === 'embed' || imageDeliveryMethod === 'both') {
      attachments.push({
        filename: cleanFilename,
        content: img.base64Content,
        content_type: contentType,
        content_id: img.cid
      });
    }

    if (imageDeliveryMethod === 'attach' || imageDeliveryMethod === 'both') {
      attachments.push({
        filename: cleanFilename,
        content: img.base64Content,
        content_type: contentType
      });
    }
  }

  return attachments;
}

async function resolveGeneralAttachmentsWorker(
  env: Env,
  rawAttachments: any[]
): Promise<ResendAttachmentPayload[]> {
  const out: ResendAttachmentPayload[] = [];
  if (!Array.isArray(rawAttachments)) return out;

  for (let i = 0; i < rawAttachments.length; i++) {
    const att = rawAttachments[i];
    if (!att) continue;
    const filename = String(att.filename || `attachment_${i + 1}`).trim();
    let contentType = String(att.contentType || att.mimeType || att.type || 'application/octet-stream').trim();
    let base64 = '';

    const rawDirect = String(att.contentBase64 || att.content || '').trim();
    if (rawDirect) {
      const m = rawDirect.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        contentType = m[1] || contentType;
        base64 = m[2];
      } else {
        base64 = rawDirect;
      }
    } else if (att.r2Key && env.R2_BUCKET) {
      try {
        const obj = await env.R2_BUCKET.get(String(att.r2Key));
        if (obj) {
          base64 = uint8ArrayToBase64Worker(new Uint8Array(await obj.arrayBuffer()));
        }
      } catch {}
    } else if (att.url && typeof att.url === 'string' && att.url.startsWith('http')) {
      try {
        const res = await fetch(att.url);
        if (res.ok) {
          base64 = uint8ArrayToBase64Worker(new Uint8Array(await res.arrayBuffer()));
          const ct = res.headers.get('content-type');
          if (ct) contentType = ct;
        }
      } catch {}
    }

    if (base64) {
      out.push({
        filename,
        content: base64,
        content_type: contentType,
      });
    }
  }
  return out;
}

function generateNewsletterHtmlWorker(options: {
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  unsubscribeUrl: string;
  embeddedImages?: Array<{ url?: string; filename?: string; cid?: string; base64Content?: string; mimeType?: string }>;
  imagePosition?: 'top' | 'middle' | 'bottom' | string;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both' | string;
  useCidForEmail?: boolean;
  theme?: 'light' | 'dark';
}): string {
  const {
    subject,
    heading,
    body,
    bannerUrl,
    buttonLabel,
    buttonUrl,
    unsubscribeUrl,
    embeddedImages = [],
    imagePosition = 'top',
    imageDeliveryMethod = 'embed',
    useCidForEmail = false,
    theme = 'light'
  } = options;

  const isDark = theme === 'dark';
  const outerBg = isDark ? '#020617' : '#f8fafc';
  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? '#334155' : '#e2e8f0';
  const headingColor = isDark ? '#f8fafc' : '#0f172a';
  const bodyTextColor = isDark ? '#e2e8f0' : '#1e293b';
  const footerBg = isDark ? '#1e293b' : '#f1f5f9';
  const footerBorder = isDark ? '#334155' : '#e2e8f0';
  const footerHeadingColor = isDark ? '#e2e8f0' : '#334155';
  const footerTextColor = isDark ? '#cbd5e1' : '#475569';
  const linkColor = isDark ? '#fb7185' : '#e11d48';

  const shouldEmbedInline = imageDeliveryMethod !== 'attach';
  let imagesHtml = '';
  if (shouldEmbedInline && Array.isArray(embeddedImages) && embeddedImages.length > 0) {
    imagesHtml = embeddedImages
      .map((img) => {
        let imgSrc = '';
        if (useCidForEmail && img.cid && img.base64Content) {
          imgSrc = `cid:${img.cid}`;
        } else if (img.url && img.url.trim()) {
          imgSrc = img.url.trim();
        } else if (img.base64Content) {
          imgSrc = `data:${img.mimeType || 'image/jpeg'};base64,${img.base64Content}`;
        }
        if (!imgSrc) return '';
        return `
      <div style="margin: 20px 0; text-align: center;">
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(img.filename || 'Newsletter Image')}" width="550" style="width: 100%; max-width: 100%; height: auto; border-radius: 10px; display: block; border: 0; outline: none; text-decoration: none; margin: 0 auto;" />
      </div>`;
      })
      .join('');
  }

  const richContentDetected = isRichHtmlContent(String(body || ''));
  const bodyHtml = formatNewsletterBodyForEmail(String(body || ''), { theme: isDark ? 'dark' : 'light' });

  let formattedBody = '';
  if (imagesHtml) {
    if (imagePosition === 'bottom') {
      formattedBody = bodyHtml + imagesHtml;
    } else if (imagePosition === 'middle') {
      if (richContentDetected) {
        const closingParagraphMatches = Array.from(bodyHtml.matchAll(/<\/p>/gi));
        if (closingParagraphMatches.length > 1) {
          const midMatch = closingParagraphMatches[Math.floor((closingParagraphMatches.length - 1) / 2)];
          const splitAt = (midMatch.index ?? 0) + midMatch[0].length;
          formattedBody = bodyHtml.slice(0, splitAt) + imagesHtml + bodyHtml.slice(splitAt);
        } else {
          formattedBody = bodyHtml + imagesHtml;
        }
      } else {
        const rawParagraphs = String(body || '').split(/\n\s*\n/).filter(p => p.trim().length > 0);
        if (rawParagraphs.length > 1) {
          const midIndex = Math.ceil(rawParagraphs.length / 2);
          formattedBody =
            formatNewsletterBodyForEmail(rawParagraphs.slice(0, midIndex).join('\n\n'), { theme: isDark ? 'dark' : 'light' }) +
            imagesHtml +
            formatNewsletterBodyForEmail(rawParagraphs.slice(midIndex).join('\n\n'), { theme: isDark ? 'dark' : 'light' });
        } else {
          formattedBody = bodyHtml + imagesHtml;
        }
      }
    } else {
      formattedBody = imagesHtml + bodyHtml;
    }
  } else {
    formattedBody = bodyHtml;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escapeHtml(subject)}</title>
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    .nl-body-content { font-size: 16px; line-height: 1.7; color: ${bodyTextColor}; word-break: break-word; }
    .nl-body-content a { color: ${linkColor}; text-decoration: underline; }
    .nl-body-content img { max-width: 100% !important; height: auto !important; }
    @media (prefers-color-scheme: dark) {
      .nl-adaptive-outer { background-color: #020617 !important; }
      .nl-adaptive-card { background-color: #0f172a !important; border-color: #334155 !important; }
      .nl-adaptive-heading { color: #f8fafc !important; }
      .nl-adaptive-body :not([style*="color"]) { color: #e2e8f0; }
      .nl-adaptive-body h1:not([style*="color"]), .nl-adaptive-body h2:not([style*="color"]), .nl-adaptive-body h3:not([style*="color"]) { color: #f8fafc !important; }
      .nl-adaptive-footer { background-color: #1e293b !important; border-top-color: #334155 !important; color: #cbd5e1 !important; }
    }
  </style>
</head>
<body class="${isDark ? '' : 'nl-adaptive-outer'}" style="margin: 0; padding: 0; background-color: ${outerBg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${bodyTextColor};">
  <table class="${isDark ? '' : 'nl-adaptive-outer'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${outerBg}; padding: 20px 10px;">
    <tr>
      <td align="center">
        <table class="${isDark ? '' : 'nl-adaptive-card'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: ${cardBg}; border-radius: 12px; overflow: hidden; border: 1px solid ${cardBorder}; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);">
          <tr>
            <td style="background-color: #0f172a; padding: 24px; text-align: center; border-bottom: 3px solid #e11d48;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">TonyGists <span style="color: #f43f5e;">Media and Technology Hub</span></h1>
              <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Official Broadcast Newsletter</p>
            </td>
          </tr>
          ${bannerUrl && bannerUrl.trim() ? `
          <tr>
            <td style="padding: 0; margin: 0; text-align: center; background-color: #0f172a;">
              <img src="${escapeHtml(bannerUrl)}" alt="Newsletter Banner" width="600" style="width: 100%; max-width: 100%; height: auto; display: block; border: 0; margin: 0 auto;" />
            </td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 32px 24px;">
              ${heading ? `<h2 class="${isDark ? '' : 'nl-adaptive-heading'}" style="margin: 0 0 18px 0; color: ${headingColor}; font-size: 22px; font-weight: 700; line-height: 1.35;">${escapeHtml(heading)}</h2>` : ''}
              <div class="nl-body-content ${isDark ? '' : 'nl-adaptive-body'}" style="font-size: 16px; color: ${bodyTextColor}; line-height: 1.7;">
                ${formattedBody}
              </div>
              ${buttonLabel && buttonUrl ? `
              <div style="margin: 28px 0 12px 0; text-align: center;">
                <a href="${escapeHtml(buttonUrl)}" style="background-color: #e11d48; color: #ffffff; padding: 13px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-block; font-size: 15px;">
                  ${escapeHtml(buttonLabel)}
                </a>
              </div>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td class="${isDark ? '' : 'nl-adaptive-footer'}" style="background-color: ${footerBg}; padding: 20px 24px; text-align: center; border-top: 1px solid ${footerBorder}; font-size: 13px; color: ${footerTextColor}; line-height: 1.6;">
              <p style="margin: 0 0 8px 0; font-weight: 600; color: ${footerHeadingColor};">TonyGists Media and Technology Hub &bull; West Africa Digital Publishing</p>
              <p style="margin: 0 0 12px 0;">You are receiving this broadcast because you subscribed at <a href="https://tonygists.name.ng" style="color: ${linkColor}; text-decoration: none;">tonygists.name.ng</a>.</p>
              <p style="margin: 0;">
                <a href="${escapeHtml(unsubscribeUrl)}" style="color: ${linkColor}; text-decoration: underline; font-weight: 600;">Unsubscribe from updates</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const DEFAULT_NEWSLETTER_SENDER_NAME_WORKER = 'Tonygists Digest';
const DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER = 'Digest@tonygists.name.ng';

function isGenericSystemSenderNameWorker(name: string): boolean {
  const cleaned = String(name || '').trim().replace(/^["']+|["']+$/g, '').trim().toLowerCase();
  if (!cleaned || cleaned.includes('@')) return true;
  return /^(system|mailer|mailer-daemon|postmaster|noreply|no-reply|donotreply|do-not-reply|root|admin|administrator|unknown|undefined|null|none)$/i.test(cleaned);
}

function parseSenderStringWorker(raw: string): { name: string; email: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { name: '', email: '' };
  const angleMatch = trimmed.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/);
  if (angleMatch) {
    const rawName = (angleMatch[1] || '').trim().replace(/^["']+|["']+$/g, '').trim();
    const rawEmail = (angleMatch[2] || '').trim();
    return {
      name: isGenericSystemSenderNameWorker(rawName) ? '' : rawName,
      email: rawEmail
    };
  }
  if (/^[^\s<>]+@[^\s<>]+$/.test(trimmed)) {
    return { name: '', email: trimmed };
  }
  return {
    name: isGenericSystemSenderNameWorker(trimmed) ? '' : trimmed.replace(/^["']+|["']+$/g, '').trim(),
    email: ''
  };
}

function resolveSenderAddressWorker(env: Env, customFrom?: string): string {
  const resendFrom = (env.RESEND_FROM_EMAIL || '').trim();
  const generalFrom = (env.FROM_EMAIL || '').trim();
  const senderName = (env.FROM_NAME || (env as any).SENDER_NAME || '').trim();

  const parsedCustom = parseSenderStringWorker(customFrom || '');
  const parsedResend = parseSenderStringWorker(resendFrom);
  const parsedGeneral = parseSenderStringWorker(generalFrom);
  const parsedSenderName = parseSenderStringWorker(senderName);

  const emailPart =
    parsedCustom.email ||
    parsedResend.email ||
    parsedGeneral.email ||
    DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER;

  const namePart =
    parsedCustom.name ||
    parsedResend.name ||
    parsedGeneral.name ||
    parsedSenderName.name ||
    DEFAULT_NEWSLETTER_SENDER_NAME_WORKER;

  const formattedName = /[,;<>]/.test(namePart)
    ? `"${namePart.replace(/"/g, '\\"')}"`
    : namePart;

  return `${formattedName} <${emailPart}>`;
}

async function sendEmailViaResendWorker(
  env: Env,
  options: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    from?: string;
    attachments?: ResendAttachmentPayload[];
    idempotencyKey?: string;
    maxRetries?: number;
    maxAttempts?: number;
  }
): Promise<{ success: boolean; messageId?: string; error?: string; code?: string; statusCode?: number; nonRetryable?: boolean; attemptsMade?: number }> {
  const cleanEmail = (options.to || '').trim().toLowerCase();
  const apiKey = (env.RESEND_API_KEY || '').trim();

  if (!apiKey) {
    return {
      success: false,
      code: 'RESEND_KEY_MISSING',
      nonRetryable: true,
      attemptsMade: 0,
      error: 'RESEND_API_KEY is not configured in Cloudflare environment secrets. Add RESEND_API_KEY via Cloudflare Worker secrets before sending.'
    };
  }

  if (!isValidEmailStrict(cleanEmail)) {
    return {
      success: false,
      code: 'INVALID_EMAIL',
      nonRetryable: true,
      attemptsMade: 0,
      error: `Invalid recipient email address: "${cleanEmail}"`
    };
  }

  const fromAddress = resolveSenderAddressWorker(env, options.from);
  const replyTo = (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();

  const payload: any = {
    from: fromAddress,
    to: [cleanEmail],
    subject: options.subject,
    html: options.html,
    text: options.text || options.subject,
    reply_to: replyTo
  };

  if (Array.isArray(options.attachments) && options.attachments.length > 0) {
    payload.attachments = options.attachments.map((att) => {
      const cleanAtt: any = {
        filename: att.filename,
        content: att.content
      };
      if (att.content_type) cleanAtt.content_type = att.content_type;
      if (att.content_id) cleanAtt.content_id = att.content_id;
      return cleanAtt;
    });
  }

  const maxAttempts = options.maxAttempts !== undefined
    ? Math.max(1, Math.min(6, Number(options.maxAttempts)))
    : (options.maxRetries !== undefined
        ? Math.max(1, Math.min(6, Number(options.maxRetries) + 1))
        : 4);

  const reqHeaders: Record<string, string> = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  if (options.idempotencyKey) {
    reqHeaders['Idempotency-Key'] = options.idempotencyKey;
  }

  let attemptsMade = 0;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    attemptsMade = attempt;
    try {
      const fetchInit: RequestInit = {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(payload)
      };
      if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout === 'function') {
        fetchInit.signal = (AbortSignal as any).timeout(10000);
      }
      const res = await fetch('https://api.resend.com/emails', fetchInit);

      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.id) {
        return { success: true, messageId: data.id, attemptsMade, statusCode: res.status };
      }

      const errDetail = data?.message || data?.error || data?.name || `Resend returned HTTP ${res.status}`;
      const isRetryable = res.status === 429 || res.status >= 500;
      if (isRetryable && attempt < maxAttempts) {
        const retryAfterSec = Number(res.headers.get('retry-after') || '0');
        const backoffMs = retryAfterSec > 0 ? Math.min(5000, retryAfterSec * 1000) : Math.min(4000, 700 * Math.pow(2, attempt - 1));
        await new Promise(r => setTimeout(r, backoffMs));
        continue;
      }

      return {
        success: false,
        statusCode: res.status,
        code: (res.status === 401 || res.status === 403) ? 'RESEND_AUTH_OR_DOMAIN_ERROR' : undefined,
        nonRetryable: !isRetryable,
        attemptsMade,
        error: `${errDetail} (HTTP ${res.status})`
      };
    } catch (err: any) {
      if (attempt < maxAttempts) {
        await new Promise(r => setTimeout(r, 700 * attempt));
        continue;
      }
      return { success: false, nonRetryable: false, attemptsMade, error: err?.message || String(err) };
    }
  }

  return { success: false, attemptsMade, error: 'Failed after maximum retry attempts.' };
}

async function triggerContinuationWorker(
  env: Env,
  origin: string,
  path: string,
  leaseToken?: string
): Promise<void> {
  const configuredKey = (env.APPSTORE_SYNC_API_KEY || '').trim();
  const contSecret = deriveContinuationSecret(env);
  const singleUseLease = (leaseToken || '').trim();
  if (!contSecret && !configuredKey && !singleUseLease) {
    return;
  }
  const contToken = contSecret ? await signContinuationTokenWeb(contSecret, path) : '';
  const baseOrigin = (origin && origin.startsWith('http')) ? origin.replace(/\/$/, '') : WORKER_PUBLIC_ORIGIN;
  const candidateUrls = [
    `${baseOrigin}${path}`,
    ...(baseOrigin !== WORKER_PUBLIC_ORIGIN ? [`${WORKER_PUBLIC_ORIGIN}${path}`] : [])
  ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (configuredKey) headers['X-AppStore-API-Key'] = configuredKey;
  if (contToken) headers['X-Internal-Continuation'] = contToken;
  if (singleUseLease) headers['X-Continuation-Lease'] = singleUseLease;

  for (const targetUrl of candidateUrls) {
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: '{}',
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) return;
      console.warn(`[Continuation] ${targetUrl} returned HTTP ${res.status}`);
    } catch (e: any) {
      console.warn(`[Continuation] Fetch failed for ${targetUrl}:`, e?.message || String(e));
    }
  }
}

function recomputeBroadcastCountersWorker(job: any) {
  return recomputeBroadcastCounters(job);
}

function getConfiguredDailyLimitWorker(env: Env): number {
  return resolveConfiguredDailyLimit(env.RESEND_DAILY_LIMIT || env.NEWSLETTER_DAILY_LIMIT || 0);
}

async function readDailyQuotaStateWorker(env: Env, nowMs: number = Date.now()): Promise<DailySendingQuotaState> {
  const dateKey = getUtcDateKey(nowMs);
  const existing = await getD1Doc(env.DB, 'newsletter_daily_usage', dateKey).catch(() => null);
  return buildDailyQuotaState(existing, getConfiguredDailyLimitWorker(env), nowMs);
}

async function recordDailySendUsageWorker(
  env: Env,
  campaignId: string,
  sentDelta: number,
  options?: { providerQuotaHit?: boolean; lastError?: string; nowMs?: number }
): Promise<DailySendingQuotaState> {
  const nowMs = options?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const existing = await getD1Doc(env.DB, 'newsletter_daily_usage', dateKey).catch(() => null);
  const current = buildDailyQuotaState(existing, getConfiguredDailyLimitWorker(env), nowMs);
  const add = Math.max(0, Number(sentDelta || 0));
  const nextByCampaign = { ...current.byCampaign };
  if (add > 0 && campaignId) {
    nextByCampaign[campaignId] = Math.max(0, Number(nextByCampaign[campaignId] || 0)) + add;
  }
  const providerQuotaHit = Boolean(current.providerQuotaHit || options?.providerQuotaHit);
  const nextSent = current.sentCount + add;
  const nextDoc: DailySendingQuotaState & { id: string } = {
    ...current,
    id: dateKey,
    dateKey,
    sentCount: nextSent,
    remainingCount: current.dailyLimit > 0 ? Math.max(0, current.dailyLimit - nextSent) : null,
    providerQuotaHit,
    limitReached: providerQuotaHit || (current.dailyLimit > 0 && nextSent >= current.dailyLimit),
    lastError: options?.lastError || current.lastError || null,
    byCampaign: nextByCampaign,
    updatedAt: new Date(nowMs).toISOString(),
  };
  await saveD1Doc(env.DB, 'newsletter_daily_usage', dateKey, nextDoc);
  return nextDoc;
}

async function getIndependentCampaignsWorker(db: any): Promise<IndependentNewsletterCampaign[]> {
  const all = await getAllD1CollectionDocs(db, 'newsletterCampaigns');
  return all.filter((d: any) => isIndependentCampaignDoc(d)) as IndependentNewsletterCampaign[];
}

async function getIndependentCampaignByIdWorker(db: any, campaignId: string): Promise<IndependentNewsletterCampaign | null> {
  const doc = await getD1Doc(db, 'newsletterCampaigns', campaignId);
  return isIndependentCampaignDoc(doc) ? (doc as IndependentNewsletterCampaign) : null;
}

async function getCampaignRecipientsWorker(db: any, campaignId: string): Promise<IndependentCampaignRecipient[]> {
  const all = await getAllD1CollectionDocs(db, 'newsletterCampaignRecipients');
  return all.filter((r: any) => r && r.campaignId === campaignId) as IndependentCampaignRecipient[];
}

function appendCampaignHistoryWorker(
  campaign: IndependentNewsletterCampaign,
  action: string,
  status: IndependentCampaignStatus,
  note?: string
): void {
  const history = Array.isArray(campaign.history) ? [...campaign.history] : [];
  history.unshift({
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    status,
    note,
    sentCount: campaign.sentCount,
    failedCount: campaign.failedCount,
    pendingCount: campaign.pendingCount,
    timestamp: new Date().toISOString(),
  });
  campaign.history = history.slice(0, 60);
}

function syncCampaignMetricsWorker(
  campaign: IndependentNewsletterCampaign,
  recipients: IndependentCampaignRecipient[]
): void {
  const metrics = computeCampaignMetricsFromRecipients(recipients, {
    totalRecipients: campaign.totalRecipients,
    excludedCount: campaign.excludedCount,
  });
  campaign.totalRecipients = metrics.totalRecipients;
  campaign.eligibleCount = metrics.eligibleCount;
  campaign.excludedCount = metrics.excludedCount;
  campaign.sentCount = metrics.sentCount;
  campaign.deliveredCount = metrics.deliveredCount;
  campaign.failedCount = metrics.failedCount;
  campaign.pendingCount = metrics.pendingCount;
  campaign.processedCount = metrics.processedCount;
  campaign.progressPct = metrics.progressPct;
}

async function runWorkerIndependentCampaignTask(
  env: Env,
  campaignId: string,
  options?: { retryOnlyFailed?: boolean; expectedLeaseId?: string; origin?: string },
  ctx?: any
): Promise<void> {
  try {
    const campaign = await getIndependentCampaignByIdWorker(env.DB, campaignId);
    if (!campaign) return;
    if (campaign.status === 'paused' && !options?.expectedLeaseId) return;
    if (options?.expectedLeaseId && campaign.chunkLeaseId && campaign.chunkLeaseId !== options.expectedLeaseId) return;

    const leaseId = options?.expectedLeaseId || `cmp_lease_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const chunkStartMs = Date.now();
    const startIso = new Date(chunkStartMs).toISOString();

    const recipients = await getCampaignRecipientsWorker(env.DB, campaignId);
    const alreadySentKeys = new Set<string>();
    for (const r of recipients) {
      if (hasRecipientAlreadyBeenSent(r)) {
        alreadySentKeys.add(buildCampaignRecipientKey(campaignId, r.email));
      }
    }

    const queue = options?.retryOnlyFailed
      ? filterRetryableFailedRecipients(recipients, alreadySentKeys)
      : filterPendingRecipientsForSend(recipients, alreadySentKeys);

    campaign.status = 'sending';
    campaign.pausedReason = null;
    campaign.lastError = null;
    campaign.chunkLeaseId = leaseId;
    campaign.chunkHeartbeatAt = startIso;
    delete (campaign as any).nextChunkToken;
    delete (campaign as any).nextChunkTokenExpiresAt;
    if (!campaign.startedAt) campaign.startedAt = startIso;
    campaign.updatedAt = startIso;
    campaign.lastActivityAt = startIso;
    syncCampaignMetricsWorker(campaign, recipients);
    await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });

    if (queue.length === 0) {
      campaign.status = campaign.pendingCount > 0 ? 'paused' : (campaign.failedCount > 0 && campaign.sentCount === 0 ? 'failed' : 'completed');
      if (campaign.status === 'completed') campaign.completedAt = startIso;
      await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
      return;
    }

    const suppressionMap = await getD1SuppressionMap(env.DB);
    const skipBulkScan = campaign.sendToMode === 'specificEmail' || recipients.length <= 5;
    let subsByEmail: Map<string, any> | undefined;
    if (!skipBulkScan) {
      const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
      subsByEmail = new Map<string, any>();
      for (const s of reconciledSubs) {
        const em = normalizeNewsletterEmail(s?.email);
        if (em) subsByEmail.set(em, s);
      }
    }

    const apiKey = (env.RESEND_API_KEY || '').trim();
    const fromAddress = resolveSenderAddressWorker(env);
    const replyTo = (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
    const plainTextBody = stripHtmlToPlainText(campaign.body) || campaign.subject;
    const normalizedBanner = normalizePublicAssetUrlWorker(campaign.bannerUrl || '', options?.origin);
    const WAVE_SIZE = queue.length > 1 ? WORKER_RESEND_BATCH_SIZE : 1;

    const buildHtml = (email: string) =>
      generateNewsletterHtmlWorker({
        subject: campaign.subject,
        heading: campaign.heading || campaign.subject,
        body: campaign.body,
        bannerUrl: normalizedBanner,
        buttonLabel: campaign.buttonLabel || '',
        buttonUrl: campaign.buttonUrl || '',
        unsubscribeUrl: `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(email)}`,
        embeddedImages: [],
        imagePosition: 'top',
        imageDeliveryMethod: 'embed',
        useCidForEmail: false,
      });

    let pausedByUser = false;
    let pausedByDailyLimit = false;
    let pauseReasonText = '';
    let processedInChunk = 0;
    let chunkSentDelta = 0;
    let providerQuotaHitInChunk = false;
    let lastCheckpointMs = chunkStartMs;
    const initialQuota = await readDailyQuotaStateWorker(env);
    const flushCampaignDailyUsage = async () => {
      if (chunkSentDelta > 0 || providerQuotaHitInChunk) {
        const add = chunkSentDelta;
        const hit = providerQuotaHitInChunk;
        chunkSentDelta = 0;
        providerQuotaHitInChunk = false;
        await recordDailySendUsageWorker(env, campaignId, add, {
          providerQuotaHit: hit,
          lastError: hit ? pauseReasonText : undefined,
        });
      }
    };

    for (let i = 0; i < queue.length; i += WAVE_SIZE) {
      if (processedInChunk >= WORKER_CHUNK_MAX_EMAILS || (Date.now() - chunkStartMs) >= WORKER_CHUNK_MAX_MS) {
        break;
      }
      if (i > 0) {
        const latestMeta = await getD1DocStatusAndLeaseWorker(env.DB, 'newsletterCampaigns', campaignId);
        if (!latestMeta || !latestMeta.exists) {
          await flushCampaignDailyUsage();
          return;
        }
        if (latestMeta.status === 'paused' || (latestMeta.chunkLeaseId && latestMeta.chunkLeaseId !== leaseId)) {
          pausedByUser = latestMeta.status === 'paused';
          break;
        }
      }

      const effectiveQuotaSent = initialQuota.sentCount + chunkSentDelta;
      if (initialQuota.limitReached || (initialQuota.dailyLimit > 0 && effectiveQuotaSent >= initialQuota.dailyLimit)) {
        pausedByDailyLimit = true;
        pauseReasonText = initialQuota.lastError || 'Shared daily email sending limit reached.';
        break;
      }

      const rawWave = queue.slice(i, i + WAVE_SIZE);
      const maxAllowed = initialQuota.dailyLimit > 0 ? Math.max(0, initialQuota.dailyLimit - effectiveQuotaSent) : rawWave.length;
      const waveSlice = maxAllowed > 0 ? rawWave.slice(0, maxAllowed) : [];
      if (waveSlice.length === 0) {
        pausedByDailyLimit = true;
        pauseReasonText = `Shared daily email sending limit reached (${effectiveQuotaSent}/${initialQuota.dailyLimit}).`;
        break;
      }

      const eligibleWave: IndependentCampaignRecipient[] = [];
      const touchedDocs: Array<{ id: string; data: any }> = [];
      const logDocs: Array<{ id: string; data: any }> = [];
      for (const rec of waveSlice) {
        const dedupKey = buildCampaignRecipientKey(campaignId, rec.email);
        if (alreadySentKeys.has(dedupKey) || hasRecipientAlreadyBeenSent(rec)) continue;
        const elig = await isEligibleNewsletterRecipientWorker(env.DB, rec.email, {
          suppressionMap,
          subsByEmail,
          liveCheck: false,
          skipFullScan: true,
        });
        if (!elig.eligible) {
          rec.status = 'suppressed';
          rec.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
          rec.updatedAt = new Date().toISOString();
          touchedDocs.push({ id: rec.id, data: rec });
          continue;
        }
        eligibleWave.push(rec);
      }

      if (eligibleWave.length > 0) {
        if (eligibleWave.length > 1 && apiKey) {
          const batchItems = eligibleWave.map((rec) => ({
            from: fromAddress,
            to: [rec.email],
            subject: campaign.subject,
            html: buildHtml(rec.email),
            text: plainTextBody,
            reply_to: replyTo,
          }));
          const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
            idempotencyKey: `cmp-${campaignId}-b${i}-${eligibleWave.length}`,
            maxAttempts: 3,
            timeoutMs: 14000,
          });
          const nowIso = new Date().toISOString();
          if (batchRes.ok && batchRes.ids.length === eligibleWave.length) {
            for (let j = 0; j < eligibleWave.length; j++) {
              const rec = eligibleWave[j];
              rec.attempts = Number(rec.attempts || 0) + 1;
              rec.status = 'sent';
              rec.resendMessageId = batchRes.ids[j];
              rec.sentAt = nowIso;
              delete rec.lastError;
              rec.updatedAt = nowIso;
              alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
              touchedDocs.push({ id: rec.id, data: rec });
              processedInChunk++;
              chunkSentDelta++;
              logDocs.push({
                id: `log_${campaignId}_${rec.id}`,
                data: {
                  id: `log_${campaignId}_${rec.id}`,
                  newsletterId: campaignId,
                  campaignId,
                  recipientEmail: rec.email,
                  subject: campaign.subject,
                  status: 'accepted by resend',
                  resendMessageId: rec.resendMessageId,
                  sentAt: nowIso,
                },
              });
            }
          } else if (!batchRes.ok && isDailyQuotaError(batchRes.statusCode, batchRes.error, batchRes.code)) {
            pausedByDailyLimit = true;
            providerQuotaHitInChunk = true;
            pauseReasonText = batchRes.error || 'Daily email sending limit reached.';
            for (const rec of eligibleWave) {
              rec.status = 'pending';
              rec.lastError = pauseReasonText;
              rec.updatedAt = nowIso;
              touchedDocs.push({ id: rec.id, data: rec });
            }
          } else {
            for (const rec of eligibleWave) {
              const sendRes = await sendEmailViaResendWorker(env, {
                to: rec.email,
                subject: campaign.subject,
                html: buildHtml(rec.email),
                text: plainTextBody,
                idempotencyKey: `cmp-${campaignId}-${rec.email}-${options?.retryOnlyFailed ? 'r' + (rec.attempts || 0) : 's1'}`,
              });
              const tIso = new Date().toISOString();
              rec.attempts = Number(rec.attempts || 0) + 1;
              rec.updatedAt = tIso;
              if (sendRes.success && sendRes.messageId) {
                rec.status = 'sent';
                rec.resendMessageId = sendRes.messageId;
                rec.sentAt = tIso;
                delete rec.lastError;
                alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
                chunkSentDelta++;
                processedInChunk++;
              } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
                rec.status = 'pending';
                rec.lastError = sendRes.error || 'Daily email sending limit reached.';
                pausedByDailyLimit = true;
                providerQuotaHitInChunk = true;
                pauseReasonText = rec.lastError;
                touchedDocs.push({ id: rec.id, data: rec });
                break;
              } else {
                rec.status = 'failed';
                rec.lastError = sendRes.error || 'Failed to dispatch email via Resend.';
                processedInChunk++;
              }
              touchedDocs.push({ id: rec.id, data: rec });
            }
          }
        } else {
          for (const rec of eligibleWave) {
            const sendRes = await sendEmailViaResendWorker(env, {
              to: rec.email,
              subject: campaign.subject,
              html: buildHtml(rec.email),
              text: plainTextBody,
              idempotencyKey: `cmp-${campaignId}-${rec.email}-${options?.retryOnlyFailed ? 'r' + (rec.attempts || 0) : 's1'}`,
            });
            const tIso = new Date().toISOString();
            rec.attempts = Number(rec.attempts || 0) + 1;
            rec.updatedAt = tIso;
            if (sendRes.success && sendRes.messageId) {
              rec.status = 'sent';
              rec.resendMessageId = sendRes.messageId;
              rec.sentAt = tIso;
              delete rec.lastError;
              alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
              chunkSentDelta++;
              processedInChunk++;
              logDocs.push({
                id: `log_${campaignId}_${rec.id}`,
                data: {
                  id: `log_${campaignId}_${rec.id}`,
                  newsletterId: campaignId,
                  campaignId,
                  recipientEmail: rec.email,
                  subject: campaign.subject,
                  status: 'accepted by resend',
                  resendMessageId: rec.resendMessageId,
                  sentAt: tIso,
                },
              });
            } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
              rec.status = 'pending';
              rec.lastError = sendRes.error || 'Daily email sending limit reached.';
              pausedByDailyLimit = true;
              providerQuotaHitInChunk = true;
              pauseReasonText = rec.lastError;
              touchedDocs.push({ id: rec.id, data: rec });
              break;
            } else {
              rec.status = 'failed';
              rec.lastError = sendRes.error || 'Failed to dispatch email via Resend.';
              processedInChunk++;
              logDocs.push({
                id: `log_${campaignId}_${rec.id}`,
                data: {
                  id: `log_${campaignId}_${rec.id}`,
                  newsletterId: campaignId,
                  campaignId,
                  recipientEmail: rec.email,
                  subject: campaign.subject,
                  status: 'failed',
                  error: rec.lastError,
                  sentAt: tIso,
                },
              });
            }
            touchedDocs.push({ id: rec.id, data: rec });
          }
        }
      }

      if (touchedDocs.length > 0) {
        await batchSaveD1Docs(env.DB, 'newsletterCampaignRecipients', touchedDocs);
      }
      if (logDocs.length > 0) {
        await batchSaveD1Docs(env.DB, 'newsletterLogs', logDocs);
      }
      syncCampaignMetricsWorker(campaign, recipients);
      const waveDoneMs = Date.now();
      campaign.chunkHeartbeatAt = new Date(waveDoneMs).toISOString();
      campaign.updatedAt = campaign.chunkHeartbeatAt;
      campaign.lastActivityAt = campaign.chunkHeartbeatAt;

      const waveNum = Math.floor(i / WAVE_SIZE) + 1;
      const shouldCheckpoint = waveNum % 2 === 0 || (waveDoneMs - lastCheckpointMs) >= 4000 || pausedByDailyLimit || pausedByUser;
      if (shouldCheckpoint) {
        await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
        lastCheckpointMs = waveDoneMs;
      }

      if (pausedByDailyLimit || pausedByUser) break;
      if (i + WAVE_SIZE < queue.length && processedInChunk < WORKER_CHUNK_MAX_EMAILS && (Date.now() - chunkStartMs) < (WORKER_CHUNK_MAX_MS - RESEND_BATCH_PACING_MS)) {
        await new Promise(r => setTimeout(r, RESEND_BATCH_PACING_MS));
      }
    }

    await flushCampaignDailyUsage();

    const latestCampaignAfterLoop = await getIndependentCampaignByIdWorker(env.DB, campaignId);
    if (!latestCampaignAfterLoop) return;

    const endIso = new Date().toISOString();
    syncCampaignMetricsWorker(campaign, recipients);
    campaign.updatedAt = endIso;
    campaign.lastActivityAt = endIso;

    if (pausedByUser) {
      campaign.status = 'paused';
      campaign.pausedReason = 'manual';
      campaign.pausedAt = endIso;
    } else if (pausedByDailyLimit) {
      campaign.status = 'paused';
      campaign.pausedReason = 'daily_limit';
      campaign.pausedAt = endIso;
      campaign.lastError = pauseReasonText || 'Shared daily email sending limit reached.';
      appendCampaignHistoryWorker(campaign, 'paused_daily_limit', 'paused', campaign.lastError);
    } else if (campaign.pendingCount > 0) {
      const nextChunkToken = generateContinuationLeaseToken();
      campaign.status = 'sending';
      (campaign as any).nextChunkToken = nextChunkToken;
      (campaign as any).nextChunkTokenExpiresAt = Date.now() + 120000;
      await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
      const cont = triggerContinuationWorker(
        env,
        options?.origin || WORKER_PUBLIC_ORIGIN,
        `/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/continue`,
        nextChunkToken
      );
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(cont);
      return;
    } else if (campaign.failedCount > 0 && campaign.sentCount === 0) {
      campaign.status = 'failed';
      campaign.lastError = recipients.find((r) => r.lastError)?.lastError || 'All recipients failed to send.';
      appendCampaignHistoryWorker(campaign, 'failed', 'failed', campaign.lastError);
    } else {
      campaign.status = 'completed';
      campaign.completedAt = endIso;
      campaign.pausedReason = null;
      campaign.lastError = campaign.failedCount > 0 ? `${campaign.failedCount} recipient(s) failed — use Retry Failed Emails.` : null;
      appendCampaignHistoryWorker(
        campaign,
        options?.retryOnlyFailed ? 'retry_completed' : 'completed',
        'completed',
        `${campaign.sentCount} sent, ${campaign.failedCount} failed, ${campaign.pendingCount} pending.`
      );
    }
    await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
  } catch (err: any) {
    console.error(`[runWorkerIndependentCampaignTask fatal ${campaignId}]:`, err?.message || err);
    const campaign = await getIndependentCampaignByIdWorker(env.DB, campaignId).catch(() => null);
    if (campaign) {
      campaign.status = 'failed';
      campaign.lastError = err?.message || 'Unexpected error in background campaign task.';
      campaign.updatedAt = new Date().toISOString();
      campaign.lastActivityAt = campaign.updatedAt;
      await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
    }
  }
}

async function runWorkerBroadcastTask(
  env: Env,
  broadcastId: string,
  options?: { retryOnlyFailed?: boolean; expectedLeaseId?: string; origin?: string; preloadedJob?: any },
  ctx?: any
) {
  let job: any = null;
  let chunkSentDelta = 0;
  try {
    job = options?.preloadedJob && options.preloadedJob.id === broadcastId
      ? options.preloadedJob
      : await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
    if (!job || !Array.isArray(job.recipients)) return;
    if (job.status === 'Paused' || job.status === 'Completed' || job.status === 'Completed with Errors') return;
    if (options?.expectedLeaseId && job.chunkLeaseId && job.chunkLeaseId !== options.expectedLeaseId) return;

    const leaseId = options?.expectedLeaseId || `bcast_chunk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const chunkStartMs = Date.now();
    const startIso = new Date(chunkStartMs).toISOString();
    const suppressionMap = await getD1SuppressionMap(env.DB);
    const skipBulkSubScan = job.sendToMode === 'specificEmail' || job.recipients.length <= 5;
    let subsByEmail: Map<string, any> | undefined;
    if (!skipBulkSubScan) {
      const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
      subsByEmail = new Map<string, any>();
      for (const s of reconciledSubs) {
        const em = normalizeNewsletterEmail(s?.email);
        if (em) subsByEmail.set(em, s);
      }
    }
    const deliveryMethod = String(job.imageDeliveryMethod || 'embed');
    const imgPosition = String(job.imagePosition || 'top');
    const assetStrategy = resolveEmailImageAssetStrategy(
      deliveryMethod,
      Array.isArray(job.emailImages) ? job.emailImages : [],
      Array.isArray(job.attachments) ? job.attachments.length : 0
    );

    let hydratedImages: HydratedEmailImage[] = [];
    const emailAttachments: ResendAttachmentPayload[] = [];
    try {
      const hydratedRes = await hydrateEmailImagesWorker(env, job.emailImages || [], deliveryMethod);
      hydratedImages = hydratedRes.hydrated || [];
      emailAttachments.push(...buildEmailAttachmentsWorker(hydratedImages, deliveryMethod));
      if (Array.isArray(job.attachments) && job.attachments.length > 0) {
        const extraAtts = await resolveGeneralAttachmentsWorker(env, job.attachments);
        for (const att of extraAtts) emailAttachments.push(att);
      }
    } catch (assetErr: any) {
      console.warn(`[runWorkerBroadcastTask asset warning for ${broadcastId}]:`, assetErr?.message || assetErr);
    }
    const normalizedBanner = normalizePublicAssetUrlWorker(job.bannerUrl || '', options?.origin);

    job.status = 'Sending';
    job.chunkState = 'running';
    job.chunkLeaseId = leaseId;
    job.chunkStartedAt = startIso;
    job.chunkHeartbeatAt = startIso;
    job.chunkNumber = Number(job.chunkNumber || 0) + 1;
    job.lastUpdatedAt = startIso;
    delete job.nextChunkToken;
    delete job.nextChunkTokenExpiresAt;
    delete job.errorMessage;
    await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

    const recs: any[] = job.recipients;
    const fromAddress = resolveSenderAddressWorker(env);
    const replyTo = (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
    const apiKey = (env.RESEND_API_KEY || '').trim();
    const plainTextBody = stripHtmlToPlainText(job.body) || job.subject;
    const canUseBatchApi = emailAttachments.length === 0 && assetStrategy.canUseBatchApi;
    const batchWaveSize = canUseBatchApi ? WORKER_RESEND_BATCH_SIZE : WORKER_PARALLEL_CONCURRENCY;
    let adaptiveConcurrency = WORKER_PARALLEL_CONCURRENCY;
    let chunkProcessedCount = 0;

    job.deliveryMode = canUseBatchApi ? 'resend_batch' : 'parallel_individual';
    job.batchSizeUsed = batchWaveSize;

    const flushBroadcastDailyUsage = async (opts?: { providerQuotaHit?: boolean; lastError?: string }) => {
      if (chunkSentDelta > 0 || opts?.providerQuotaHit) {
        const d = chunkSentDelta;
        chunkSentDelta = 0;
        await recordDailySendUsageWorker(env, broadcastId, d, opts);
      }
    };

    const checkPausedOrSuperseded = async (): Promise<boolean> => {
      const latest = await getD1DocStatusAndLeaseWorker(env.DB, 'newsletterBroadcasts', broadcastId);
      if (!latest) return true;
      if (latest.status === 'Paused' || latest.status === 'Completed' || latest.status === 'Completed with Errors' || (latest.chunkLeaseId && latest.chunkLeaseId !== leaseId)) {
        if (latest.status === 'Paused') {
          job.status = 'Paused';
          job.chunkState = 'paused';
          recomputeBroadcastCountersWorker(job);
          job.lastUpdatedAt = new Date().toISOString();
          await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        }
        return true;
      }
      return false;
    };

    const buildRecipientHtml = (email: string) =>
      generateNewsletterHtmlWorker({
        subject: job.subject,
        heading: job.heading || job.subject,
        body: job.body,
        bannerUrl: normalizedBanner,
        buttonLabel: job.buttonLabel || '',
        buttonUrl: job.buttonUrl || '',
        unsubscribeUrl: `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(email)}`,
        embeddedImages: hydratedImages,
        imagePosition: imgPosition,
        imageDeliveryMethod: deliveryMethod,
        useCidForEmail: assetStrategy.useCidForEmail
      });

    const isGlobalAuthFailure = (statusCode?: number, code?: string) =>
      code === 'RESEND_KEY_MISSING' ||
      statusCode === 401 ||
      (statusCode === 403 && (job.acceptedCount || 0) === 0);

    const dispatchIndividualParallel = async (wave: Array<{ rec: any; index: number; email: string }>, logDocs: Array<{ id: string; data: any }>): Promise<{ authAbort: boolean; authError?: string; rateLimited: boolean }> => {
      let authAbort = false;
      let authError = '';
      let rateLimited = false;
      for (let w = 0; w < wave.length; w += adaptiveConcurrency) {
        if (authAbort) break;
        const subWave = wave.slice(w, w + adaptiveConcurrency);
        const results = await Promise.all(
          subWave.map(async (item) => {
            const sendResult = await sendEmailViaResendWorker(env, {
              to: item.email,
              subject: job.subject,
              html: buildRecipientHtml(item.email),
              text: plainTextBody,
              attachments: emailAttachments,
              idempotencyKey: `bcast-${broadcastId}-${item.email}`
            });
            return { item, sendResult };
          })
        );
        const nowIso = new Date().toISOString();
        let sawDailyQuota = false;
        let dailyQuotaErr = '';
        for (const { item, sendResult } of results) {
          chunkProcessedCount++;
          const { rec, email } = item;
          rec.attempts = Math.max(Number(rec.attempts || 0), 1) + Math.max(0, Number(sendResult.attemptsMade || 1) - 1);
          if (sendResult.statusCode === 429) {
            rateLimited = true;
            job.rateLimitHits = Number(job.rateLimitHits || 0) + 1;
          }
          if (sendResult.success && sendResult.messageId) {
            rec.status = 'Accepted by Resend';
            rec.resendMessageId = sendResult.messageId;
            rec.sentAt = nowIso;
            delete rec.lastError;
            chunkSentDelta++;
          } else if (isDailyQuotaError(sendResult.statusCode, sendResult.error, sendResult.code)) {
            sawDailyQuota = true;
            dailyQuotaErr = sendResult.error || 'Daily email sending limit reached.';
            rec.status = 'Queued';
            rec.lastError = dailyQuotaErr;
          } else if (sendResult.statusCode === 429 && Number(rec.attempts || 0) < 4) {
            rec.status = 'Queued';
            rec.lastError = sendResult.error || 'Temporary rate limit — queued for auto-retry.';
          } else {
            rec.status = 'Failed';
            rec.lastError = sendResult.error || 'Provider rejected message';
          }
          rec.updatedAt = nowIso;
          const logId = `log_${broadcastId}_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
          logDocs.push({
            id: logId,
            data: {
              id: logId,
              newsletterId: broadcastId,
              recipientEmail: email,
              subscriberId: rec.id || email,
              subject: job.subject,
              heading: job.heading,
              body: job.body,
              status: sendResult.success ? 'accepted by resend' : (rec.status === 'Queued' ? 'retrying' : 'failed'),
              resendMessageId: sendResult.messageId || null,
              error: sendResult.error || null,
              sentAt: nowIso
            }
          });
          if (!sendResult.success && isGlobalAuthFailure(sendResult.statusCode, sendResult.code)) {
            authAbort = true;
            authError = sendResult.error || 'Resend API key or sender domain rejected.';
          }
        }
        if (sawDailyQuota) {
          await flushBroadcastDailyUsage({ providerQuotaHit: true, lastError: dailyQuotaErr });
          authAbort = true;
          authError = `__DAILY_QUOTA__:${dailyQuotaErr}`;
        }
        if (rateLimited && !sawDailyQuota) {
          adaptiveConcurrency = Math.max(1, Math.floor(adaptiveConcurrency / 2));
          await new Promise(r => setTimeout(r, 900));
        } else if (w + adaptiveConcurrency < wave.length) {
          await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
        }
      }
      return { authAbort, authError, rateLimited };
    };

    let cursor = 0;
    let wavesSinceCheckpoint = 0;
    let lastCheckpointMs = Date.now();
    while (cursor < recs.length) {
      if (chunkProcessedCount >= WORKER_CHUNK_MAX_EMAILS || (Date.now() - chunkStartMs) >= WORKER_CHUNK_MAX_MS) {
        break;
      }

      if (chunkProcessedCount > 0 && await checkPausedOrSuperseded()) {
        await flushBroadcastDailyUsage();
        return;
      }

      // Collect next wave of eligible recipients without per-recipient D1 scans
      const wave: Array<{ rec: any; index: number; email: string }> = [];
      let skippedInScan = 0;
      const maxWaveNow = Math.min(batchWaveSize, WORKER_CHUNK_MAX_EMAILS - chunkProcessedCount);
      while (cursor < recs.length && wave.length < maxWaveNow) {
        const i = cursor++;
        const rec = recs[i];
        if (options?.retryOnlyFailed) {
          if (rec.status !== 'Queued' && rec.status !== 'Failed' && rec.status !== 'Bounced' && rec.status !== 'Processing' && rec.status !== 'Sending') continue;
        } else {
          if (rec.status === 'Accepted by Resend' || rec.status === 'Delivered' || rec.status === 'Delivery delayed' || rec.status === 'Suppressed') {
            continue;
          }
          if (rec.resendMessageId) {
            rec.status = 'Accepted by Resend';
            skippedInScan++;
            continue;
          }
          if (rec.status !== 'Queued' && rec.status !== 'Sending' && rec.status !== 'Processing') continue;
        }

        const recipientEmail = normalizeNewsletterEmail(rec.email);
        const liveElig = await isEligibleNewsletterRecipientWorker(env.DB, recipientEmail, {
          suppressionMap,
          subsByEmail,
          liveCheck: false,
          skipFullScan: true,
        });
        if (!liveElig.eligible) {
          const nowIso = new Date().toISOString();
          rec.status = 'Suppressed';
          rec.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
          rec.updatedAt = nowIso;
          skippedInScan++;
          continue;
        }
        if (!isValidEmailStrict(recipientEmail)) {
          const nowIso = new Date().toISOString();
          rec.status = 'Failed';
          rec.lastError = `Invalid recipient email address: "${recipientEmail}"`;
          rec.updatedAt = nowIso;
          skippedInScan++;
          continue;
        }
        rec.status = 'Processing';
        rec.attempts = Number(rec.attempts || 0) + 1;
        rec.updatedAt = new Date().toISOString();
        wave.push({ rec, index: i, email: recipientEmail });
      }

      if (wave.length === 0) {
        if (skippedInScan > 0) {
          recomputeBroadcastCountersWorker(job);
          job.chunkHeartbeatAt = new Date().toISOString();
          job.lastUpdatedAt = job.chunkHeartbeatAt;
          await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
          lastCheckpointMs = Date.now();
        }
        continue;
      }

      const waveStartIso = new Date().toISOString();
      job.currentEmail = wave[0].email;
      job.currentPosition = wave[wave.length - 1].index + 1;
      job.currentWave = Number(job.currentWave || 0) + 1;
      job.chunkHeartbeatAt = waveStartIso;
      job.lastUpdatedAt = waveStartIso;

      const logDocs: Array<{ id: string; data: any }> = [];
      let authAbort = false;
      let authError = '';

      if (canUseBatchApi && wave.length > 1) {
        const batchItems = wave.map((w) => ({
          from: fromAddress,
          to: [w.email],
          subject: job.subject,
          html: buildRecipientHtml(w.email),
          text: plainTextBody,
          reply_to: replyTo,
        }));
        const idempKey = `bcast-${broadcastId}-w${wave[0].index}-${wave[wave.length - 1].index}`;
        const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
          idempotencyKey: idempKey,
          maxAttempts: 4,
          timeoutMs: 14000,
        });
        if (batchRes.rateLimited) {
          job.rateLimitHits = Number(job.rateLimitHits || 0) + 1;
        }

        if (batchRes.ok && batchRes.ids.length === wave.length) {
          const nowIso = new Date().toISOString();
          for (let j = 0; j < wave.length; j++) {
            const { rec, email } = wave[j];
            const msgId = batchRes.ids[j];
            rec.status = 'Accepted by Resend';
            rec.resendMessageId = msgId;
            rec.sentAt = nowIso;
            delete rec.lastError;
            rec.updatedAt = nowIso;
            chunkProcessedCount++;
            chunkSentDelta++;
            const logId = `log_${broadcastId}_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
            logDocs.push({
              id: logId,
              data: {
                id: logId,
                newsletterId: broadcastId,
                recipientEmail: email,
                subscriberId: rec.id || email,
                subject: job.subject,
                heading: job.heading,
                body: job.body,
                status: 'accepted by resend',
                resendMessageId: msgId,
                error: null,
                sentAt: nowIso
              }
            });
          }
        } else if (!batchRes.ok && isDailyQuotaError(batchRes.statusCode, batchRes.error, batchRes.code)) {
          authAbort = true;
          authError = `__DAILY_QUOTA__:${batchRes.error || 'Daily email sending limit reached.'}`;
          await flushBroadcastDailyUsage({ providerQuotaHit: true, lastError: batchRes.error });
          for (const w of wave) {
            w.rec.status = 'Queued';
            w.rec.lastError = batchRes.error || 'Daily email sending limit reached.';
            w.rec.updatedAt = new Date().toISOString();
          }
        } else if (!batchRes.ok && isGlobalAuthFailure(batchRes.statusCode, batchRes.code)) {
          authAbort = true;
          authError = batchRes.error || 'Resend API key or sender domain rejected.';
          for (const w of wave) {
            w.rec.status = 'Queued';
            w.rec.lastError = authError;
            w.rec.updatedAt = new Date().toISOString();
          }
        } else if (batchRes.shouldFallbackIndividual) {
          const fb = await dispatchIndividualParallel(wave, logDocs);
          authAbort = fb.authAbort;
          authError = fb.authError || '';
        } else if (batchRes.retryable) {
          const nowIso = new Date().toISOString();
          const shouldPauseRetry = wave.every((w) => Number(w.rec.attempts || 0) >= 4);
          for (const w of wave) {
            w.rec.status = shouldPauseRetry ? 'Failed' : 'Queued';
            w.rec.lastError = batchRes.error || 'Temporary provider error — retrying automatically.';
            w.rec.updatedAt = nowIso;
            if (shouldPauseRetry) chunkProcessedCount++;
          }
          if (!shouldPauseRetry) {
            recomputeBroadcastCountersWorker(job);
            job.lastUpdatedAt = nowIso;
            job.chunkHeartbeatAt = nowIso;
            await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
            break;
          }
        } else {
          const nowIso = new Date().toISOString();
          for (const w of wave) {
            w.rec.status = isPermanentResendError(batchRes.statusCode, batchRes.error) ? 'Failed' : 'Queued';
            w.rec.lastError = batchRes.error || 'Provider rejected batch';
            w.rec.updatedAt = nowIso;
            chunkProcessedCount++;
          }
        }
      } else {
        const fb = await dispatchIndividualParallel(wave, logDocs);
        authAbort = fb.authAbort;
        authError = fb.authError || '';
      }

      if (logDocs.length > 0) {
        await batchSaveD1Docs(env.DB, 'newsletterLogs', logDocs);
      }

      recomputeBroadcastCountersWorker(job);
      const nowIso = new Date().toISOString();
      job.chunkHeartbeatAt = nowIso;
      job.lastUpdatedAt = nowIso;
      job.lastBatchAt = nowIso;

      if (authAbort) {
        await flushBroadcastDailyUsage();
        const isDailyPause = authError.startsWith('__DAILY_QUOTA__:');
        if (isDailyPause) {
          for (const r of recs) {
            if (r.status === 'Sending' || r.status === 'Processing') r.status = 'Queued';
          }
          job.status = 'Paused';
          job.chunkState = 'paused';
          job.pausedReason = 'daily_limit';
          job.errorMessage = authError.replace('__DAILY_QUOTA__:', '').trim();
        } else {
          job.status = 'Failed';
          job.chunkState = 'failed';
          job.errorMessage = authError || 'Resend API key or sender domain rejected.';
        }
        job.currentEmail = undefined;
        recomputeBroadcastCountersWorker(job);
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        if (job.scheduledNewsletterId) {
          await syncScheduledCampaignWithBroadcastWorker(env, job.scheduledNewsletterId, job);
        }
        return;
      }

      wavesSinceCheckpoint++;
      if (wavesSinceCheckpoint >= 2 || (Date.now() - lastCheckpointMs) >= 4000) {
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        wavesSinceCheckpoint = 0;
        lastCheckpointMs = Date.now();
      }

      if (canUseBatchApi && cursor < recs.length && chunkProcessedCount < WORKER_CHUNK_MAX_EMAILS && (Date.now() - chunkStartMs) < WORKER_CHUNK_MAX_MS) {
        await new Promise((r) => setTimeout(r, RESEND_BATCH_PACING_MS));
      }
    }

    await flushBroadcastDailyUsage();

    const latestAfterLoop = await getD1DocStatusAndLeaseWorker(env.DB, 'newsletterBroadcasts', broadcastId);
    if (!latestAfterLoop) return;
    if (latestAfterLoop.status === 'Paused') {
      job.status = 'Paused';
      job.chunkState = 'paused';
      recomputeBroadcastCountersWorker(job);
      job.lastUpdatedAt = new Date().toISOString();
      await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
      return;
    }

    const counts = recomputeBroadcastCountersWorker(job);
    if (counts.pendingCount > 0) {
      const awaitIso = new Date().toISOString();
      const continuationToken = generateContinuationLeaseToken();
      job.status = 'Sending';
      job.chunkState = 'awaiting_next_chunk';
      job.chunkHeartbeatAt = awaitIso;
      job.lastUpdatedAt = awaitIso;
      job.nextChunkToken = continuationToken;
      job.nextChunkTokenExpiresAt = Date.now() + 90_000;
      await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

      const contPromise = triggerContinuationWorker(
        env,
        options?.origin || WORKER_PUBLIC_ORIGIN,
        `/api/newsletter/broadcast/${encodeURIComponent(broadcastId)}/continue`,
        continuationToken
      );
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(contPromise);
      } else {
        contPromise.catch(() => {});
      }
      return;
    }

    job.chunkState = 'completed';
    if (job.failedCount === 0 && job.bouncedCount === 0 && (job.complainedCount || 0) === 0) {
      job.status = 'Completed';
    } else if (job.acceptedCount > 0 || job.deliveredCount > 0) {
      job.status = 'Completed with Errors';
    } else {
      job.status = 'Failed';
      if (!job.errorMessage) {
        const firstFailed = recs.find((r: any) => r?.lastError);
        if (firstFailed?.lastError) job.errorMessage = String(firstFailed.lastError);
      }
    }
    job.completionTime = new Date().toISOString();
    job.currentEmail = undefined;
    job.lastUpdatedAt = job.completionTime;
    await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

    await saveD1Doc(env.DB, 'sentNewsletters', broadcastId, {
      id: broadcastId,
      subject: job.subject,
      heading: job.heading,
      body: job.body,
      sender: parseSenderStringWorker(resolveSenderAddressWorker(env)).name || DEFAULT_NEWSLETTER_SENDER_NAME_WORKER,
      fromEmail: parseSenderStringWorker(resolveSenderAddressWorker(env)).email || DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER,
      bannerUrl: normalizedBanner,
      emailImages: job.emailImages || [],
      imageDeliveryMethod: deliveryMethod,
      imagePosition: imgPosition,
      recipientCount: job.totalRecipients,
      sentCount: job.acceptedCount,
      deliveredCount: job.deliveredCount || 0,
      bouncedCount: job.bouncedCount || 0,
      complainedCount: job.complainedCount || 0,
      failedCount: job.failedCount,
      status: job.acceptedCount > 0 ? 'Sent' : 'Failed',
      sentAt: new Date().toISOString(),
      createdAt: job.startTime || new Date().toISOString()
    });

    if (job.scheduledNewsletterId) {
      await syncScheduledCampaignWithBroadcastWorker(env, job.scheduledNewsletterId, job);
    }
  } catch (fatalErr: any) {
    console.error(`[runWorkerBroadcastTask Fatal Error for ${broadcastId}]:`, fatalErr);
    if (job) {
      try {
        recomputeBroadcastCountersWorker(job);
        job.status = 'Failed';
        job.chunkState = 'failed';
        job.errorMessage = fatalErr?.message || String(fatalErr) || 'Unexpected Worker dispatch failure.';
        job.currentEmail = undefined;
        job.lastUpdatedAt = new Date().toISOString();
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        if (job.scheduledNewsletterId) {
          await syncScheduledCampaignWithBroadcastWorker(env, job.scheduledNewsletterId, job);
        }
      } catch {}
    }
  }
}

async function syncScheduledCampaignWithBroadcastWorker(env: Env, campaignId: string, broadcastJob: any): Promise<void> {
  const campaign = await getD1Doc(env.DB, 'scheduledNewsletters', campaignId);
  if (!campaign) return;
  recomputeBroadcastCountersWorker(broadcastJob);
  const recs = Array.isArray(broadcastJob.recipients) ? broadcastJob.recipients : [];
  const totalFailed = (broadcastJob.failedCount || 0) + (broadcastJob.bouncedCount || 0);
  const nowIso = new Date().toISOString();

  campaign.stats = {
    totalSent: broadcastJob.acceptedCount || 0,
    delivered: broadcastJob.deliveredCount || 0,
    failed: totalFailed,
    opened: broadcastJob.openedCount || 0,
    clicked: broadcastJob.clickedCount || 0,
    unsubscribed: broadcastJob.complainedCount || 0,
  };

  if (Array.isArray(campaign.history)) {
    const hIdx = campaign.history.findIndex((h: any) => h.broadcastId === broadcastJob.id);
    if (hIdx >= 0) {
      campaign.history[hIdx] = {
        ...campaign.history[hIdx],
        completedAt: broadcastJob.completionTime || campaign.history[hIdx].completedAt,
        status:
          broadcastJob.status === 'Completed'
            ? 'sent'
            : broadcastJob.status === 'Completed with Errors'
            ? 'partially_sent'
            : broadcastJob.status === 'Failed'
            ? 'failed'
            : 'sending',
        recipientCount: recs.length,
        sentCount: broadcastJob.acceptedCount || 0,
        deliveredCount: broadcastJob.deliveredCount || 0,
        failedCount: totalFailed,
        error: broadcastJob.errorMessage,
      };
    }
  }

  const isFinished =
    broadcastJob.status === 'Completed' ||
    broadcastJob.status === 'Completed with Errors' ||
    broadcastJob.status === 'Failed';

  if (isFinished && campaign.status === 'sending') {
    const allFailed = (broadcastJob.acceptedCount || 0) === 0 && (broadcastJob.deliveredCount || 0) === 0;
    const retryCount = Number(campaign.retryCount || 0);
    const maxRetries = Number(campaign.maxRetries ?? 3);

    if (allFailed && retryCount < maxRetries) {
      const backoffMinutes = [2, 5, 10][retryCount] || 10;
      const nextRetryIso = new Date(Date.now() + backoffMinutes * 60_000).toISOString();
      campaign.retryCount = retryCount + 1;
      campaign.nextRetryAtUtc = nextRetryIso;
      campaign.nextRunAtUtc = nextRetryIso;
      campaign.status = 'scheduled';
      campaign.lastRunStatus = 'failed';
      campaign.lastError =
        broadcastJob.errorMessage ||
        recs.find((r: any) => r.lastError)?.lastError ||
        `Delivery failed. Scheduled retry #${campaign.retryCount} in ${backoffMinutes}m.`;
    } else if (campaign.recurrence && campaign.recurrence !== 'none' && !allFailed) {
      const nextRec = computeNextRecurrenceRunUtc({
        scheduledDate: campaign.scheduledDate,
        scheduledTime: campaign.scheduledTime,
        timezone: campaign.timezone,
        recurrence: campaign.recurrence,
        fromUtcIso: campaign.lastRunAt || nowIso,
      });
      campaign.retryCount = 0;
      campaign.nextRetryAtUtc = null;
      campaign.lastError = null;
      campaign.lastRunStatus = broadcastJob.status === 'Completed' ? 'sent' : 'partially_sent';
      if (nextRec.nextRunAtUtc) {
        campaign.scheduledDate = nextRec.nextDateStr;
        campaign.scheduledTime = nextRec.nextTimeStr;
        campaign.scheduledForUtc = nextRec.nextRunAtUtc;
        campaign.nextRunAtUtc = nextRec.nextRunAtUtc;
        campaign.status = 'scheduled';
      } else {
        campaign.nextRunAtUtc = null;
        campaign.status = totalFailed > 0 ? 'partially_failed' : 'sent';
      }
    } else {
      campaign.retryCount = 0;
      campaign.nextRetryAtUtc = null;
      campaign.nextRunAtUtc = null;
      campaign.status = allFailed || broadcastJob.status === 'Failed'
        ? 'failed'
        : (totalFailed > 0 ? 'partially_failed' : 'sent');
      campaign.lastRunStatus = allFailed || broadcastJob.status === 'Failed' ? 'failed' : (broadcastJob.status === 'Completed' ? 'sent' : 'partially_sent');
      campaign.lastError = allFailed
        ? (broadcastJob.errorMessage || recs.find((r: any) => r.lastError)?.lastError || 'All recipient deliveries failed.')
        : null;
    }
  }

  campaign.updatedAt = nowIso;
  await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);
}

async function launchScheduledCampaignWorker(
  env: Env,
  campaign: any,
  options?: { origin?: string; runKey?: string; ctx?: any }
): Promise<{ started: boolean; broadcast?: any; plan?: any; error?: string; blockedUnsubscribed?: boolean; blockedUnsubscribedEmails?: string[] }> {
  const nowIso = new Date().toISOString();
  const audience = await getEligibleSubscribersWorker(env.DB, campaign.category || 'allUpdates');
  const combinedSuppressionSet = buildCombinedSuppressionSet(audience.suppressionMap, audience.allReconciled);
  let subscribers: any[] = [];
  let totalCandidatesCount = audience.totalCandidatesCount;
  let preExcludedCount = audience.unsubscribedExcludedCount;
  let blockedUnsubscribedEmails: string[] = [...audience.blockedUnsubscribedEmails];

  if (campaign.sendToMode === 'specificEmail') {
    const parsed = parseSpecificEmailList(campaign.specificRecipientEmail || '', combinedSuppressionSet);
    totalCandidatesCount = parsed.valid.length;
    preExcludedCount = parsed.suppressed.length;
    blockedUnsubscribedEmails = [...parsed.suppressed];

    if (parsed.eligible.length === 0) {
      const hasBlocked = parsed.suppressed.length > 0;
      const errMsg = hasBlocked && parsed.invalid.length === 0
        ? BLOCKED_UNSUBSCRIBED_WARNING
        : (hasBlocked
            ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsed.suppressed.join(', ')})`
            : 'Please enter at least one valid, non-suppressed recipient email address.');
      campaign.status = 'failed';
      campaign.lastError = errMsg;
      campaign.lastRunAt = nowIso;
      campaign.lastRunStatus = 'failed';
      campaign.nextRunAtUtc = null;
      campaign.updatedAt = nowIso;
      await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);
      return { started: false, error: errMsg, blockedUnsubscribed: hasBlocked, blockedUnsubscribedEmails };
    }
    subscribers = parsed.eligible.map((email) => ({
      id: `single_${email.replace(/[^a-z0-9]/g, '_')}`,
      email,
      status: 'active',
      subscribed: true,
    }));
  } else if (campaign.sendToMode === 'education') {
    const edu = filterEducationSubscribers(audience.allReconciled, {
      suppressionMap: audience.suppressionMap,
      category: campaign.category || 'allUpdates',
      excludedEmails: Array.isArray(campaign.excludedEducationEmails) ? campaign.excludedEducationEmails : undefined,
      selectedEmails: Array.isArray(campaign.selectedEducationEmails) ? campaign.selectedEducationEmails : undefined,
    });
    totalCandidatesCount = edu.totalMatchedCandidates;
    preExcludedCount = edu.unsubscribedExcludedCount;
    blockedUnsubscribedEmails = [...edu.excludedUnsubscribedEmails];
    subscribers = edu.recipients.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      status: r.status,
      subscribed: true,
    }));
  } else {
    subscribers = audience.eligible;
  }

  if (subscribers.length === 0) {
    const errMsg = preExcludedCount > 0
      ? BLOCKED_UNSUBSCRIBED_WARNING
      : 'No active eligible subscribers matched audience criteria at scheduled send time.';
    campaign.status = 'failed';
    campaign.lastError = errMsg;
    campaign.lastRunAt = nowIso;
    campaign.lastRunStatus = 'failed';
    campaign.nextRunAtUtc = null;
    campaign.updatedAt = nowIso;
    await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);
    return { started: false, error: errMsg, blockedUnsubscribed: preExcludedCount > 0, blockedUnsubscribedEmails };
  }

  if (!(env.RESEND_API_KEY || '').trim()) {
    const errMsg = 'RESEND_API_KEY is not configured in Cloudflare environment secrets.';
    campaign.status = 'failed';
    campaign.lastError = errMsg;
    campaign.lastRunAt = nowIso;
    campaign.lastRunStatus = 'failed';
    campaign.updatedAt = nowIso;
    await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);
    return { started: false, error: errMsg };
  }

  // Unified Multi-Batch execution when scheduled campaign specifies batchSize > 0 and multiple batches result
  const configuredBatchSize = Number(campaign.batchSize || 0);
  if (configuredBatchSize > 0 && subscribers.length > configuredBatchSize) {
    const planRes = await startMultiBatchCampaignPlanWorker(env, {
      title: campaign.title || campaign.subject,
      subject: campaign.subject,
      heading: campaign.heading || campaign.subject,
      body: campaign.body,
      bannerUrl: campaign.bannerUrl || '',
      buttonLabel: campaign.buttonLabel || '',
      buttonUrl: campaign.buttonUrl || '',
      category: campaign.category || 'allUpdates',
      campaignId: `${campaign.id}_run_${Number(campaign.runCount || 0) + 1}`,
      scheduledNewsletterId: campaign.id,
      emailImages: Array.isArray(campaign.emailImages) ? campaign.emailImages : [],
      attachments: Array.isArray(campaign.attachments) ? campaign.attachments : [],
      imageDeliveryMethod: campaign.imageDeliveryMethod || 'embed',
      imagePosition: campaign.imagePosition || 'top',
      batchSize: configuredBatchSize,
      batchIntervalMinutes: Number(campaign.batchIntervalMinutes || 0),
      startSerial: campaign.startSerial,
      endSerial: campaign.endSerial,
      maxRetries: Number(campaign.maxRetries ?? 3),
      timezone: campaign.timezone || DEFAULT_NEWSLETTER_TIMEZONE,
      recurrence: campaign.recurrence || 'none',
      explicitSubscribers: subscribers,
    }, options?.origin || WORKER_PUBLIC_ORIGIN, options?.ctx);

    if (planRes.started && planRes.plan) {
      const runKeys = Array.isArray(campaign.dispatchedRunKeys) ? [...campaign.dispatchedRunKeys] : [];
      if (options?.runKey && !runKeys.includes(options.runKey)) {
        runKeys.push(options.runKey);
        if (runKeys.length > 50) runKeys.splice(0, runKeys.length - 50);
      }
      campaign.dispatchedRunKeys = runKeys;
      campaign.linkedBatchPlanId = planRes.plan.id;
      campaign.totalBatches = planRes.plan.totalBatches;
      campaign.currentBatch = 1;
      campaign.status = 'sending';
      campaign.lastRunAt = nowIso;
      campaign.lastRunStatus = 'sending';
      campaign.lastError = null;
      campaign.runCount = Number(campaign.runCount || 0) + 1;
      campaign.updatedAt = nowIso;
      await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);
      return { started: true, plan: planRes.plan };
    }
  }

  const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
    bannerUrl: campaign.bannerUrl || '',
    emailImages: Array.isArray(campaign.emailImages) ? campaign.emailImages : [],
    origin: options?.origin || WORKER_PUBLIC_ORIGIN,
  });

  const broadcastId = `sched_bcast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const initialLeaseId = `bcast_sched_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const recipients = subscribers.map((sub: any) => ({
    id: sub.id || `sub_${String(sub.email || '').replace(/[^a-z0-9]/g, '_')}`,
    email: String(sub.email || '').trim().toLowerCase(),
    status: 'Queued',
    attempts: 0,
    updatedAt: nowIso,
  }));

  const broadcastRecord: any = {
    id: broadcastId,
    broadcastId,
    campaignId: campaign.id,
    scheduledNewsletterId: campaign.id,
    subject: campaign.subject,
    heading: campaign.heading || campaign.subject,
    body: campaign.body,
    bannerUrl: preparedAssets.bannerUrl,
    emailImages: preparedAssets.emailImages,
    attachments: Array.isArray(campaign.attachments) ? campaign.attachments : [],
    imageDeliveryMethod: campaign.imageDeliveryMethod || 'embed',
    imagePosition: campaign.imagePosition || 'top',
    buttonLabel: campaign.buttonLabel || '',
    buttonUrl: campaign.buttonUrl || '',
    category: campaign.category || 'allUpdates',
    sendToMode: campaign.sendToMode === 'specificEmail' ? 'specificEmail' : 'entireAudience',
    status: 'Sending',
    chunkState: 'running',
    chunkLeaseId: initialLeaseId,
    chunkStartedAt: nowIso,
    chunkNumber: 0,
    totalRecipients: recipients.length,
    totalCandidatesCount: Math.max(totalCandidatesCount, recipients.length + preExcludedCount),
    eligibleCount: recipients.length,
    preExcludedCount,
    unsubscribedExcludedCount: preExcludedCount,
    queuedCount: recipients.length,
    processingCount: 0,
    processedCount: 0,
    remainingCount: recipients.length,
    completionPct: 0,
    acceptedCount: 0,
    deliveredCount: 0,
    delayedCount: 0,
    bouncedCount: 0,
    complainedCount: 0,
    failedCount: 0,
    suppressedCount: 0,
    pendingCount: recipients.length,
    startTime: nowIso,
    lastUpdatedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    recipients,
  };
  recomputeBroadcastCountersWorker(broadcastRecord);

  await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, broadcastRecord);

  const runKeys = Array.isArray(campaign.dispatchedRunKeys) ? [...campaign.dispatchedRunKeys] : [];
  if (options?.runKey && !runKeys.includes(options.runKey)) {
    runKeys.push(options.runKey);
    if (runKeys.length > 50) runKeys.splice(0, runKeys.length - 50);
  }
  campaign.dispatchedRunKeys = runKeys;
  campaign.status = 'sending';
  campaign.lastRunAt = nowIso;
  campaign.lastRunBroadcastId = broadcastId;
  campaign.lastRunStatus = 'sending';
  campaign.lastError = null;
  campaign.runCount = Number(campaign.runCount || 0) + 1;
  campaign.updatedAt = nowIso;
  campaign.history = [
    {
      runId: `run_${Date.now()}`,
      broadcastId,
      executedAt: nowIso,
      status: 'sending',
      recipientCount: recipients.length,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
    },
    ...(Array.isArray(campaign.history) ? campaign.history.slice(0, 24) : []),
  ];
  await saveD1Doc(env.DB, 'scheduledNewsletters', campaign.id, campaign);

  const task = runWorkerBroadcastTask(
    env,
    broadcastId,
    { expectedLeaseId: initialLeaseId, origin: options?.origin || WORKER_PUBLIC_ORIGIN },
    options?.ctx
  );
  if (options?.ctx && typeof options.ctx.waitUntil === 'function') {
    options.ctx.waitUntil(task);
  } else {
    task.catch((e: any) => console.error('[Scheduled Broadcast dispatch error]:', e));
  }

  return { started: true, broadcast: broadcastRecord };
}

async function processDueScheduledNewslettersWorker(env: Env, ctx?: any): Promise<{ checked: number; dispatched: string[]; synced: string[] }> {
  if (!env.DB || !env.DB.prepare) return { checked: 0, dispatched: [], synced: [] };
  await ensureD1Tables(env.DB);
  await reconcileAndAdvanceAllMultiBatchPlansWorker(env, ctx);
  const items = await getAllD1CollectionDocs(env.DB, 'scheduledNewsletters');
  const nowMs = Date.now();
  const dispatched: string[] = [];
  const synced: string[] = [];

  for (const c of items) {
    if (c && c.status === 'sending' && c.linkedBatchPlanId) {
      const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', c.linkedBatchPlanId);
      if (plan) {
        const syncedDone = await syncScheduledCampaignWithMultiBatchPlanWorker(env.DB, plan, c);
        if (syncedDone) synced.push(c.id);
      }
      continue;
    }

    if (c && c.status === 'sending' && c.lastRunBroadcastId) {
      const bJob = await getD1Doc(env.DB, 'newsletterBroadcasts', c.lastRunBroadcastId);
      if (bJob) {
        const isFinished =
          bJob.status === 'Completed' ||
          bJob.status === 'Completed with Errors' ||
          bJob.status === 'Failed';
        if (isFinished) {
          await syncScheduledCampaignWithBroadcastWorker(env, c.id, bJob);
          synced.push(c.id);
        }
      }
    }
  }

  const existingBroadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
  const hasActiveSend = existingBroadcasts.some((b: any) => b && (b.status === 'Sending' || b.status === 'sending'));
  if (hasActiveSend) {
    return { checked: items.length, dispatched, synced };
  }

  const due = items
    .filter((c: any) => {
      if (!c || c.status !== 'scheduled' || !c.nextRunAtUtc) return false;
      const dueMs = Date.parse(c.nextRunAtUtc);
      return Number.isFinite(dueMs) && dueMs <= nowMs;
    })
    .sort((a: any, b: any) => Date.parse(a.nextRunAtUtc) - Date.parse(b.nextRunAtUtc));

  for (const campaign of due) {
    const runKey = `${campaign.id}::${campaign.nextRunAtUtc}::r${campaign.retryCount || 0}`;
    if (Array.isArray(campaign.dispatchedRunKeys) && campaign.dispatchedRunKeys.includes(runKey)) {
      continue;
    }
    const res = await launchScheduledCampaignWorker(env, campaign, {
      origin: WORKER_PUBLIC_ORIGIN,
      runKey,
      ctx,
    });
    if (res.started) dispatched.push(campaign.id);
    break;
  }

  return { checked: items.length, dispatched, synced };
}

function recomputeBatchCountersWorker(batchRecord: any) {
  return recomputeBatchCounters(batchRecord);
}

async function runWorkerBatchTask(
  env: Env,
  jobId: string,
  options?: { onlyFailed?: boolean; expectedLeaseId?: string; origin?: string },
  ctx?: any
) {
  let batchRecord: any = null;
  try {
    batchRecord = await getD1Doc(env.DB, 'newsletterBatches', jobId);
    if (!batchRecord || !Array.isArray(batchRecord.recipients)) return;
    if (!options?.onlyFailed && batchRecord.status === 'paused') return;
    if (options?.expectedLeaseId && batchRecord.chunkLeaseId && batchRecord.chunkLeaseId !== options.expectedLeaseId) return;

    const leaseId = options?.expectedLeaseId || `batch_chunk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const chunkStartMs = Date.now();
    const startIso = new Date(chunkStartMs).toISOString();
    const suppressionMap = await getD1SuppressionMap(env.DB);
    const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
    const subsByEmail = new Map<string, any>();
    for (const s of reconciledSubs) {
      const em = normalizeNewsletterEmail(s?.email);
      if (em) subsByEmail.set(em, s);
    }
    const campaignId = batchRecord.campaignId || 'TG-NEWSLETTER-2026';
    const category = batchRecord.category || 'allUpdates';
    const deliveryMethod = String(batchRecord.imageDeliveryMethod || 'embed');
    const imgPosition = String(batchRecord.imagePosition || 'top');
    const assetStrategy = resolveEmailImageAssetStrategy(
      deliveryMethod,
      Array.isArray(batchRecord.emailImages) ? batchRecord.emailImages : [],
      0
    );

    // Hydrate inline/attachment images once for this chunk
    let hydratedImages: HydratedEmailImage[] = [];
    let emailAttachments: ResendAttachmentPayload[] = [];
    try {
      const hydratedRes = await hydrateEmailImagesWorker(env, batchRecord.emailImages || [], deliveryMethod);
      hydratedImages = hydratedRes.hydrated || [];
      emailAttachments = buildEmailAttachmentsWorker(hydratedImages, deliveryMethod);
    } catch (assetErr: any) {
      console.warn(`[runWorkerBatchTask asset warning for ${jobId}]:`, assetErr?.message || assetErr);
    }
    const normalizedBanner = normalizePublicAssetUrlWorker(batchRecord.bannerUrl || '', options?.origin);

    // Idempotency check against previously sent logs for same campaign or batch
    const sentEmailSet = new Set<string>();
    if (!options?.onlyFailed) {
      const existingLogs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
      for (const l of existingLogs) {
        if (
          l &&
          (l.campaignId === campaignId || l.batchId === jobId) &&
          l.recipientEmail &&
          (l.status === 'sent' || l.status === 'delivered' || l.status === 'accepted by resend' || l.resendMessageId)
        ) {
          sentEmailSet.add(String(l.recipientEmail).trim().toLowerCase());
        }
      }
    }

    batchRecord.status = options?.onlyFailed ? 'retrying' : 'sending';
    batchRecord.chunkState = 'running';
    batchRecord.chunkLeaseId = leaseId;
    batchRecord.chunkStartedAt = startIso;
    batchRecord.chunkHeartbeatAt = startIso;
    batchRecord.chunkNumber = Number(batchRecord.chunkNumber || 0) + 1;
    batchRecord.startedAt = batchRecord.startedAt || startIso;
    batchRecord.updatedAt = startIso;
    delete batchRecord.nextChunkToken;
    delete batchRecord.nextChunkTokenExpiresAt;
    delete batchRecord.errorMessage;
    await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);

    const recs: any[] = batchRecord.recipients;
    const fromAddress = resolveSenderAddressWorker(env);
    const replyTo = (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
    const apiKey = (env.RESEND_API_KEY || '').trim();
    const plainTextBody = stripHtmlToPlainText(batchRecord.body) || batchRecord.subject;
    const canUseBatchApi = emailAttachments.length === 0 && assetStrategy.canUseBatchApi;
    const batchWaveSize = canUseBatchApi ? WORKER_RESEND_BATCH_SIZE : WORKER_PARALLEL_CONCURRENCY;
    let adaptiveConcurrency = WORKER_PARALLEL_CONCURRENCY;
    let chunkProcessedCount = 0;

    const buildBatchHtml = (email: string) =>
      generateNewsletterHtmlWorker({
        subject: batchRecord.subject,
        heading: batchRecord.heading || batchRecord.subject,
        body: batchRecord.body,
        bannerUrl: normalizedBanner,
        buttonLabel: batchRecord.buttonLabel || '',
        buttonUrl: batchRecord.buttonUrl || '',
        unsubscribeUrl: `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(email)}`,
        embeddedImages: hydratedImages,
        imagePosition: imgPosition,
        imageDeliveryMethod: deliveryMethod,
        useCidForEmail: assetStrategy.useCidForEmail
      });

    const isGlobalAuthFailureBatch = (statusCode?: number, code?: string, successSoFar?: number) =>
      code === 'RESEND_KEY_MISSING' ||
      statusCode === 401 ||
      (statusCode === 403 && Number(successSoFar || 0) === 0);

    const dispatchBatchWaveIndividual = async (wave: Array<{ rec: any; index: number; email: string; serial: number }>, logDocs: Array<{ id: string; data: any }>): Promise<{ authAbort: boolean; authError: string }> => {
      let authAbort = false;
      let authError = '';
      for (let w = 0; w < wave.length; w += adaptiveConcurrency) {
        if (authAbort) break;
        const subWave = wave.slice(w, w + adaptiveConcurrency);
        const results = await Promise.all(
          subWave.map(async (item) => {
            const sendResult = await sendEmailViaResendWorker(env, {
              to: item.email,
              subject: batchRecord.subject,
              html: buildBatchHtml(item.email),
              text: plainTextBody,
              attachments: emailAttachments,
              maxRetries: batchRecord.maxRetries !== undefined ? Number(batchRecord.maxRetries) : undefined
            });
            return { item, sendResult };
          })
        );
        const nowIso = new Date().toISOString();
        let saw429 = false;
        for (const { item, sendResult } of results) {
          chunkProcessedCount++;
          const { rec, email, serial } = item;
          rec.attempts = Math.max(Number(rec.attempts || 0), 1) + Math.max(0, Number(sendResult.attemptsMade || 1) - 1);
          if (sendResult.statusCode === 429) saw429 = true;
          const logId = `log_${jobId}_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
          logDocs.push({
            id: logId,
            data: {
              id: logId,
              batchId: jobId,
              batchCampaignId: batchRecord.batchCampaignId || null,
              campaignId,
              serialNumber: serial,
              newsletterId: jobId,
              recipientEmail: email,
              subscriberId: rec.id || email,
              subject: batchRecord.subject,
              heading: batchRecord.heading,
              body: batchRecord.body,
              status: sendResult.success ? 'accepted by resend' : (sendResult.statusCode === 429 && Number(rec.attempts || 0) < 4 ? 'retrying' : 'failed'),
              resendMessageId: sendResult.messageId || null,
              attempts: rec.attempts,
              error: sendResult.error || null,
              sentAt: nowIso
            }
          });
          if (sendResult.success && sendResult.messageId) {
            rec.status = 'sent';
            rec.sentAt = nowIso;
            rec.messageId = sendResult.messageId;
            delete rec.error;
            sentEmailSet.add(email);
          } else if (sendResult.statusCode === 429 && Number(rec.attempts || 0) < 4) {
            rec.status = 'pending';
            rec.error = sendResult.error || 'Temporary rate limit — retrying automatically.';
          } else {
            rec.status = 'failed';
            rec.error = sendResult.error || 'Provider rejected email';
          }
          await recordCampaignRecipientLedgerWorker(env.DB, {
            campaignId: batchRecord.batchCampaignId || campaignId,
            batchId: jobId,
            email,
            serialNumber: serial,
            status: rec.status,
            messageId: rec.messageId || null,
            attempts: rec.attempts,
            error: rec.error || null,
            sentAt: rec.sentAt || null,
          });
          if (!sendResult.success && isGlobalAuthFailureBatch(sendResult.statusCode, sendResult.code, batchRecord.successfulCount)) {
            authAbort = true;
            authError = sendResult.error || 'Resend API key or sender domain rejected.';
          }
        }
        if (saw429) {
          adaptiveConcurrency = Math.max(1, Math.floor(adaptiveConcurrency / 2));
          await new Promise(r => setTimeout(r, 900));
        } else if (w + adaptiveConcurrency < wave.length) {
          await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
        }
      }
      return { authAbort, authError };
    };

    let cursor = 0;
    let wavesSinceCheckpoint = 0;
    let lastCheckpointMs = Date.now();
    while (cursor < recs.length) {
      if (chunkProcessedCount >= WORKER_CHUNK_MAX_EMAILS || (Date.now() - chunkStartMs) >= WORKER_CHUNK_MAX_MS) {
        break;
      }

      if (chunkProcessedCount > 0) {
        const latest = await getD1DocStatusAndLeaseWorker(env.DB, 'newsletterBatches', jobId);
        if (latest && (latest.status === 'paused' || latest.status === 'cancelled' || (latest.chunkLeaseId && latest.chunkLeaseId !== leaseId))) {
          if (latest.status === 'paused' || latest.status === 'cancelled') {
            batchRecord.status = latest.status;
            batchRecord.chunkState = latest.status;
            recomputeBatchCountersWorker(batchRecord);
            batchRecord.updatedAt = new Date().toISOString();
            await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
          }
          return;
        }
      }

      const wave: Array<{ rec: any; index: number; email: string; serial: number }> = [];
      let skippedInScan = 0;
      const maxWaveNow = Math.min(batchWaveSize, WORKER_CHUNK_MAX_EMAILS - chunkProcessedCount);
      while (cursor < recs.length && wave.length < maxWaveNow) {
        const i = cursor++;
        const rec = recs[i];
        if (options?.onlyFailed) {
          if (rec.status !== 'failed' && rec.status !== 'retrying' && rec.status !== 'bounced') continue;
        } else {
          if (rec.status === 'sent' || rec.status === 'delivered' || rec.status === 'skipped' || rec.status === 'bounced' || rec.status === 'complained' || rec.status === 'cancelled') {
            continue;
          }
        }
        const recipientEmail = normalizeNewsletterEmail(rec.email);
        const currentSerial = Number(rec.serialNumber || (batchRecord.startPosition + i));
        const liveElig = await isEligibleNewsletterRecipientWorker(env.DB, recipientEmail, {
          suppressionMap,
          subsByEmail,
          liveCheck: false,
          skipFullScan: true,
        });
        if (!liveElig.eligible) {
          rec.status = 'skipped';
          rec.error = 'Excluded: Unsubscribed from newsletter';
          skippedInScan++;
          continue;
        }
        if (!options?.onlyFailed && (sentEmailSet.has(recipientEmail) || (rec.messageId && rec.messageId !== 'Not available'))) {
          rec.status = 'sent';
          rec.sentAt = rec.sentAt || new Date().toISOString();
          skippedInScan++;
          continue;
        }
        if (!isValidEmailStrict(recipientEmail)) {
          rec.status = 'failed';
          rec.error = `Invalid recipient email address: "${recipientEmail}"`;
          skippedInScan++;
          continue;
        }
        rec.status = 'processing';
        rec.attempts = Number(rec.attempts || 0) + 1;
        wave.push({ rec, index: i, email: recipientEmail, serial: currentSerial });
      }

      if (wave.length === 0) {
        if (skippedInScan > 0) {
          recomputeBatchCountersWorker(batchRecord);
          batchRecord.chunkHeartbeatAt = new Date().toISOString();
          batchRecord.updatedAt = batchRecord.chunkHeartbeatAt;
          await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
          lastCheckpointMs = Date.now();
        }
        continue;
      }

      batchRecord.currentEmail = wave[0].email;
      batchRecord.currentSerial = wave[wave.length - 1].serial;
      batchRecord.chunkHeartbeatAt = new Date().toISOString();
      const logDocs: Array<{ id: string; data: any }> = [];
      let authAbort = false;
      let authError = '';

      if (canUseBatchApi && wave.length > 1) {
        const batchItems = wave.map((w) => ({
          from: fromAddress,
          to: [w.email],
          subject: batchRecord.subject,
          html: buildBatchHtml(w.email),
          text: plainTextBody,
          reply_to: replyTo,
        }));
        const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
          idempotencyKey: `batch-${jobId}-w${wave[0].index}-${wave[wave.length - 1].index}`,
          maxAttempts: 4,
          timeoutMs: 14000,
        });
        if (batchRes.ok && batchRes.ids.length === wave.length) {
          const nowIso = new Date().toISOString();
          for (let j = 0; j < wave.length; j++) {
            const { rec, email, serial } = wave[j];
            const msgId = batchRes.ids[j];
            rec.status = 'sent';
            rec.sentAt = nowIso;
            rec.messageId = msgId;
            delete rec.error;
            sentEmailSet.add(email);
            chunkProcessedCount++;
            const logId = `log_${jobId}_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
            logDocs.push({
              id: logId,
              data: {
                id: logId,
                batchId: jobId,
                batchCampaignId: batchRecord.batchCampaignId || null,
                campaignId,
                serialNumber: serial,
                newsletterId: jobId,
                recipientEmail: email,
                subscriberId: rec.id || email,
                subject: batchRecord.subject,
                heading: batchRecord.heading,
                body: batchRecord.body,
                status: 'accepted by resend',
                resendMessageId: msgId,
                attempts: rec.attempts,
                error: null,
                sentAt: nowIso
              }
            });
          }
        } else if (!batchRes.ok && isGlobalAuthFailureBatch(batchRes.statusCode, batchRes.code, batchRecord.successfulCount)) {
          authAbort = true;
          authError = batchRes.error || 'Resend API key or sender domain rejected.';
          for (const w of wave) {
            w.rec.status = 'pending';
            w.rec.error = authError;
          }
        } else if (batchRes.shouldFallbackIndividual) {
          const fb = await dispatchBatchWaveIndividual(wave, logDocs);
          authAbort = fb.authAbort;
          authError = fb.authError;
        } else if (batchRes.retryable) {
          const shouldFail = wave.every((w) => Number(w.rec.attempts || 0) >= 4);
          for (const w of wave) {
            w.rec.status = shouldFail ? 'failed' : 'pending';
            w.rec.error = batchRes.error || 'Temporary provider error — retrying automatically.';
            if (shouldFail) chunkProcessedCount++;
          }
          if (!shouldFail) {
            recomputeBatchCountersWorker(batchRecord);
            batchRecord.chunkHeartbeatAt = new Date().toISOString();
            batchRecord.updatedAt = batchRecord.chunkHeartbeatAt;
            await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
            break;
          }
        } else {
          for (const w of wave) {
            w.rec.status = isPermanentResendError(batchRes.statusCode, batchRes.error) ? 'failed' : 'pending';
            w.rec.error = batchRes.error || 'Provider rejected batch';
            chunkProcessedCount++;
          }
        }
      } else {
        const fb = await dispatchBatchWaveIndividual(wave, logDocs);
        authAbort = fb.authAbort;
        authError = fb.authError;
      }

      if (logDocs.length > 0) {
        await batchSaveD1Docs(env.DB, 'newsletterLogs', logDocs);
      }

      recomputeBatchCountersWorker(batchRecord);
      const nowIso = new Date().toISOString();
      batchRecord.chunkHeartbeatAt = nowIso;
      batchRecord.updatedAt = nowIso;

      if (authAbort) {
        batchRecord.status = 'failed';
        batchRecord.chunkState = 'failed';
        batchRecord.errorMessage = authError || 'Resend API key or sender domain rejected.';
        batchRecord.currentEmail = undefined;
        await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
        if (batchRecord.batchCampaignId) {
          const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', batchRecord.batchCampaignId);
          if (plan) await reconcileMultiBatchPlanWorker(env, plan, options?.origin || WORKER_PUBLIC_ORIGIN, ctx);
        }
        return;
      }

      wavesSinceCheckpoint++;
      if (wavesSinceCheckpoint >= 2 || (Date.now() - lastCheckpointMs) >= 4000) {
        await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
        wavesSinceCheckpoint = 0;
        lastCheckpointMs = Date.now();
      }

      if (canUseBatchApi && cursor < recs.length && chunkProcessedCount < WORKER_CHUNK_MAX_EMAILS && (Date.now() - chunkStartMs) < WORKER_CHUNK_MAX_MS) {
        await new Promise((r) => setTimeout(r, RESEND_BATCH_PACING_MS));
      }
    }

    // Monotonically advance campaign cursor strictly along contiguous processed serials (never skip unprocessed gaps)
    const batchSummaryNow = recomputeBatchCountersWorker(batchRecord);
    const maxContiguousSerial = batchSummaryNow.highestContiguousSerial;
    if (maxContiguousSerial > 0) {
      const existingCursor = await getD1Doc(env.DB, 'newsletterCampaigns', campaignId);
      const prevHighest = Number(existingCursor?.highestCompletedPosition || existingCursor?.lastSuccessfullyProcessedSerial || 0);
      const newHighest = Math.max(prevHighest, maxContiguousSerial);
      await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, {
        campaignId,
        category,
        highestCompletedPosition: newHighest,
        lastSuccessfullyProcessedSerial: newHighest,
        lastProcessedSerial: newHighest,
        updatedAt: new Date().toISOString()
      });
    }

    // Re-check latest pause or cancel state from D1 before deciding next chunk state
    const latestAfterLoop = await getD1DocStatusAndLeaseWorker(env.DB, 'newsletterBatches', jobId);
    if (latestAfterLoop && (latestAfterLoop.status === 'paused' || latestAfterLoop.status === 'cancelled')) {
      batchRecord.status = latestAfterLoop.status;
      batchRecord.chunkState = latestAfterLoop.status;
      recomputeBatchCountersWorker(batchRecord);
      batchRecord.updatedAt = new Date().toISOString();
      await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
      if (batchRecord.batchCampaignId) {
        const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', batchRecord.batchCampaignId);
        if (plan) await reconcileMultiBatchPlanWorker(env, plan, options?.origin || WORKER_PUBLIC_ORIGIN, ctx);
      }
      return;
    }

    const counts = recomputeBatchCountersWorker(batchRecord);
    if (counts.pendingCount > 0) {
      const awaitIso = new Date().toISOString();
      const continuationToken = generateContinuationLeaseToken();
      batchRecord.status = options?.onlyFailed ? 'retrying' : 'sending';
      batchRecord.chunkState = 'awaiting_next_chunk';
      batchRecord.chunkHeartbeatAt = awaitIso;
      batchRecord.updatedAt = awaitIso;
      batchRecord.nextChunkToken = continuationToken;
      batchRecord.nextChunkTokenExpiresAt = Date.now() + 90_000;
      await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);

      const contPromise = triggerContinuationWorker(
        env,
        options?.origin || WORKER_PUBLIC_ORIGIN,
        `/api/newsletter/batches/${encodeURIComponent(jobId)}/continue`,
        continuationToken
      );
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(contPromise);
      } else {
        contPromise.catch(() => {});
      }
      return;
    }

    batchRecord.chunkState = 'completed';
    if (counts.failedCount === 0) {
      batchRecord.status = 'completed';
      batchRecord.completedAt = new Date().toISOString();
    } else if (counts.successfulCount > 0) {
      batchRecord.status = batchRecord.batchCampaignId ? 'partially_failed' : 'partially_completed';
      batchRecord.completedAt = new Date().toISOString();
    } else {
      batchRecord.status = 'failed';
      batchRecord.completedAt = new Date().toISOString();
    }

    batchRecord.currentEmail = undefined;
    batchRecord.updatedAt = new Date().toISOString();
    await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);

    await saveD1Doc(env.DB, 'sentNewsletters', jobId, {
      id: jobId,
      subject: batchRecord.subject,
      heading: batchRecord.heading,
      body: batchRecord.body,
      sender: parseSenderStringWorker(resolveSenderAddressWorker(env)).name || DEFAULT_NEWSLETTER_SENDER_NAME_WORKER,
      fromEmail: parseSenderStringWorker(resolveSenderAddressWorker(env)).email || DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER,
      bannerUrl: normalizedBanner,
      emailImages: batchRecord.emailImages || [],
      imageDeliveryMethod: deliveryMethod,
      imagePosition: imgPosition,
      recipientCount: recs.length,
      sentCount: counts.successfulCount,
      failedCount: counts.failedCount,
      status: counts.successfulCount > 0 ? 'Sent' : 'Failed',
      sentAt: new Date().toISOString(),
      createdAt: batchRecord.createdAt || new Date().toISOString()
    });

    if (batchRecord.batchCampaignId) {
      const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', batchRecord.batchCampaignId);
      if (plan) {
        await reconcileMultiBatchPlanWorker(env, plan, options?.origin || WORKER_PUBLIC_ORIGIN, ctx);
      }
    }
  } catch (fatalErr: any) {
    console.error(`[runWorkerBatchTask Fatal Error for ${jobId}]:`, fatalErr);
    if (batchRecord) {
      try {
        recomputeBatchCountersWorker(batchRecord);
        batchRecord.status = 'failed';
        batchRecord.chunkState = 'failed';
        batchRecord.errorMessage = fatalErr?.message || String(fatalErr) || 'Unexpected Worker batch failure.';
        batchRecord.currentEmail = undefined;
        batchRecord.updatedAt = new Date().toISOString();
        await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
        if (batchRecord.batchCampaignId) {
          const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', batchRecord.batchCampaignId);
          if (plan) await reconcileMultiBatchPlanWorker(env, plan, options?.origin || WORKER_PUBLIC_ORIGIN, ctx);
        }
      } catch {}
    }
  }
}

const inFlightPlanReconcileWorker = new Map<string, Promise<any>>();

async function launchBatchSliceForPlanWorker(
  env: Env,
  plan: any,
  sliceIdx: number,
  origin: string,
  ctx?: any
): Promise<{ batchId?: string; launched: boolean }> {
  if (!plan || !Array.isArray(plan.batches) || !plan.batches[sliceIdx]) {
    return { launched: false };
  }
  const latestPlan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id);
  const latestSlice = latestPlan?.batches?.[sliceIdx];
  const terminalOrClaimed = new Set(['completed', 'failed', 'partially_failed', 'cancelled', 'paused']);
  if (latestSlice && (latestSlice.batchId || terminalOrClaimed.has(String(latestSlice.status || '')))) {
    Object.assign(plan, latestPlan);
    return { batchId: latestSlice.batchId, launched: false };
  }
  const slice = plan.batches[sliceIdx];
  if (slice.batchId || terminalOrClaimed.has(String(slice.status || ''))) {
    return { batchId: slice.batchId, launched: false };
  }
  const { eligible: activeSubs, totalCandidatesCount, unsubscribedExcludedCount } = await getEligibleSubscribersWorker(env.DB, plan.category || 'allUpdates');
  const existingLogs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
  const alreadySentEmails = new Set<string>();
  for (const l of existingLogs) {
    if (
      l &&
      (l.batchCampaignId === plan.id || l.campaignId === plan.campaignId) &&
      l.recipientEmail &&
      (l.status === 'sent' || l.status === 'delivered' || l.status === 'accepted by resend' || l.resendMessageId)
    ) {
      alreadySentEmails.add(String(l.recipientEmail).trim().toLowerCase());
    }
  }

  const subSlice = activeSubs.slice(slice.startPosition - 1, slice.endPosition);
  const nowIso = new Date().toISOString();
  const jobId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const initialLeaseId = `batch_plan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  const recipients = subSlice.map((sub: any, idx: number) => {
    const cleanEmail = String(sub.email || '').trim().toLowerCase();
    const alreadyDone = alreadySentEmails.has(cleanEmail);
    return {
      id: sub.id || cleanEmail,
      email: cleanEmail,
      serialNumber: slice.startPosition + idx,
      status: alreadyDone ? 'sent' : 'pending',
      sentAt: alreadyDone ? nowIso : undefined,
      name: sub.name || ''
    };
  });

  const batchRecord: any = {
    id: jobId,
    batchId: jobId,
    batchCampaignId: plan.id,
    campaignId: plan.campaignId,
    category: plan.category || 'allUpdates',
    batchNumber: slice.batchNumber,
    totalBatches: plan.totalBatches,
    batchIntervalMinutes: plan.batchIntervalMinutes || 0,
    maxRetries: plan.maxRetries ?? 3,
    startPosition: slice.startPosition,
    endPosition: slice.endPosition,
    requestedCount: slice.recipientCount,
    actualRecipientCount: recipients.length,
    totalCandidatesCount,
    eligibleCount: activeSubs.length,
    preExcludedCount: unsubscribedExcludedCount,
    unsubscribedExcludedCount: Number(plan.preExcludedCount ?? unsubscribedExcludedCount ?? 0),
    successfulCount: recipients.filter(r => r.status === 'sent').length,
    deliveredCount: 0,
    failedCount: 0,
    skippedCount: 0,
    createdAt: nowIso,
    startedAt: nowIso,
    updatedAt: nowIso,
    status: 'sending',
    chunkState: 'running',
    chunkLeaseId: initialLeaseId,
    chunkStartedAt: nowIso,
    chunkNumber: 0,
    recipients,
    failedRecipients: [],
    subject: plan.subject,
    heading: plan.heading || plan.subject,
    body: plan.body,
    bannerUrl: plan.bannerUrl || '',
    emailImages: plan.emailImages || [],
    attachments: plan.attachments || [],
    imageDeliveryMethod: plan.imageDeliveryMethod || 'embed',
    imagePosition: plan.imagePosition || 'top',
    buttonLabel: plan.buttonLabel || '',
    buttonUrl: plan.buttonUrl || '',
  };

  await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);

  slice.batchId = jobId;
  slice.status = 'sending';
  slice.startedAt = nowIso;
  plan.currentBatch = slice.batchNumber;
  plan.status = 'sending';
  plan.nextBatchAtUtc = null;
  plan.updatedAt = nowIso;
  await saveD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id, plan);
  await syncMultiBatchPlanLedgerWorker(env.DB, plan);

  const task = runWorkerBatchTask(env, jobId, { expectedLeaseId: initialLeaseId, origin }, ctx);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(task);
  } else {
    task.catch(e => console.error('[Plan batch slice run error]:', e));
  }

  return { batchId: jobId, launched: true };
}

async function reconcileMultiBatchPlanWorker(env: Env, plan: any, origin: string, ctx?: any): Promise<any> {
  if (!plan || !Array.isArray(plan.batches)) return plan;
  const existingInFlight = plan.id ? inFlightPlanReconcileWorker.get(plan.id) : undefined;
  if (existingInFlight) {
    return existingInFlight;
  }
  const runPromise = (async () => {
    const latestPlan = plan.id ? (await getD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id)) || plan : plan;
    return await reconcileMultiBatchPlanWorkerInner(env, latestPlan, origin, ctx);
  })();
  if (plan.id) {
    inFlightPlanReconcileWorker.set(plan.id, runPromise);
  }
  try {
    return await runPromise;
  } finally {
    if (plan.id && inFlightPlanReconcileWorker.get(plan.id) === runPromise) {
      inFlightPlanReconcileWorker.delete(plan.id);
    }
  }
}

async function reconcileMultiBatchPlanWorkerInner(env: Env, plan: any, origin: string, ctx?: any): Promise<any> {
  if (!plan || !Array.isArray(plan.batches)) return plan;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let anySending = false;
  let totalSent = 0;
  let totalDelivered = 0;
  let totalFailed = 0;
  let totalPending = 0;
  let runtimeSkipped = 0;
  let allBatchesFinished = true;
  let lastCompletedMs = 0;

  for (const slice of plan.batches) {
    if (slice.batchId) {
      const bDoc = await getD1Doc(env.DB, 'newsletterBatches', slice.batchId);
      if (bDoc) {
        const bCounts = recomputeBatchCountersWorker(bDoc);
        slice.sentCount = bCounts.successfulCount;
        slice.deliveredCount = bCounts.deliveredCount;
        slice.failedCount = bCounts.failedCount;
        slice.pendingCount = bCounts.pendingCount;
        slice.skippedCount = bCounts.skippedCount;
        runtimeSkipped += Number(bCounts.skippedCount || 0);
        slice.status = bDoc.status === 'partially_completed' ? 'partially_failed' : bDoc.status;
        slice.completedAt = bDoc.completedAt || slice.completedAt || null;
        if (slice.status === 'sending' || slice.status === 'retrying') anySending = true;
        if (slice.completedAt) {
          lastCompletedMs = Math.max(lastCompletedMs, Date.parse(slice.completedAt) || nowMs);
        }
      }
    }

    totalSent += Number(slice.sentCount || 0);
    totalDelivered += Number(slice.deliveredCount || 0);
    totalFailed += Number(slice.failedCount || 0);

    if (slice.status === 'pending' || slice.status === 'scheduled') {
      slice.pendingCount = slice.recipientCount;
      totalPending += slice.recipientCount;
      allBatchesFinished = false;
    } else if (slice.status === 'sending' || slice.status === 'retrying' || slice.status === 'paused') {
      totalPending += Number(slice.pendingCount || 0);
      allBatchesFinished = false;
    }
  }

  plan.sentCount = totalSent;
  plan.deliveredCount = totalDelivered;
  plan.failedCount = totalFailed;
  plan.pendingCount = totalPending;
  plan.unsubscribedExcludedCount = Number(plan.preExcludedCount || 0) + runtimeSkipped;

  if (plan.status === 'paused' || plan.status === 'cancelled') {
    plan.updatedAt = nowIso;
    await saveD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id, plan);
    await syncMultiBatchPlanLedgerWorker(env.DB, plan);
    return plan;
  }

  if (!anySending) {
    const nextIdx = plan.batches.findIndex((s: any) => s.status === 'pending' || s.status === 'scheduled');
    if (nextIdx >= 0) {
      const nextSlice = plan.batches[nextIdx];
      const intervalMs = Math.max(0, Number(plan.batchIntervalMinutes || 0)) * 60_000;
      if (!nextSlice.scheduledForUtc) {
        const baseMs = lastCompletedMs > 0 ? lastCompletedMs : nowMs;
        nextSlice.scheduledForUtc = new Date(baseMs + intervalMs).toISOString();
        nextSlice.status = intervalMs > 0 ? 'scheduled' : 'pending';
      }
      plan.nextBatchAtUtc = nextSlice.scheduledForUtc;
      plan.status = intervalMs > 0 && Date.parse(nextSlice.scheduledForUtc) > nowMs ? 'scheduled' : 'sending';

      if (Date.parse(nextSlice.scheduledForUtc) <= nowMs && (env.RESEND_API_KEY || '').trim()) {
        await launchBatchSliceForPlanWorker(env, plan, nextIdx, origin, ctx);
        return plan;
      }
    } else if (allBatchesFinished) {
      plan.nextBatchAtUtc = null;
      plan.completedAt = plan.completedAt || nowIso;
      if (totalFailed > 0 && (totalSent > 0 || totalDelivered > 0)) {
        plan.status = 'partially_failed';
      } else if (totalSent === 0 && totalDelivered === 0 && totalFailed > 0) {
        plan.status = 'failed';
      } else {
        plan.status = 'completed';
      }
    }
  } else {
    plan.status = 'sending';
  }

  plan.updatedAt = nowIso;
  await saveD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id, plan);
  await syncMultiBatchPlanLedgerWorker(env.DB, plan);
  if (plan.scheduledNewsletterId) {
    await syncScheduledCampaignWithMultiBatchPlanWorker(env.DB, plan);
  }
  return plan;
}

async function syncScheduledCampaignWithMultiBatchPlanWorker(db: any, plan: any, existingCampaign?: any): Promise<boolean> {
  const schedId = plan?.scheduledNewsletterId || existingCampaign?.id;
  if (!db || !schedId) return false;
  const c = existingCampaign || await getD1Doc(db, 'scheduledNewsletters', schedId);
  if (!c) return false;
  c.currentBatch = plan.currentBatch || c.currentBatch;
  c.totalBatches = plan.totalBatches || c.totalBatches;
  c.nextBatchAtUtc = plan.nextBatchAtUtc || null;
  c.stats = {
    totalSent: plan.sentCount || 0,
    delivered: plan.deliveredCount || 0,
    failed: plan.failedCount || 0,
    opened: c.stats?.opened || 0,
    clicked: c.stats?.clicked || 0,
    unsubscribed: c.stats?.unsubscribed || 0,
  };
  let terminalSynced = false;
  if (plan.status === 'completed' || plan.status === 'partially_failed' || plan.status === 'failed' || plan.status === 'cancelled') {
    if (c.recurrence && c.recurrence !== 'none' && plan.status !== 'failed' && plan.status !== 'cancelled') {
      const nextRec = computeNextRecurrenceRunUtc({
        scheduledDate: c.scheduledDate,
        scheduledTime: c.scheduledTime,
        timezone: c.timezone,
        recurrence: c.recurrence,
        fromUtcIso: c.lastRunAt || new Date().toISOString(),
      });
      if (nextRec.nextRunAtUtc) {
        c.scheduledDate = nextRec.nextDateStr;
        c.scheduledTime = nextRec.nextTimeStr;
        c.scheduledForUtc = nextRec.nextRunAtUtc;
        c.nextRunAtUtc = nextRec.nextRunAtUtc;
        c.status = 'scheduled';
      } else {
        c.status = plan.status;
        c.nextRunAtUtc = null;
      }
    } else {
      c.status = plan.status;
      c.nextRunAtUtc = null;
    }
    c.lastRunStatus = plan.status === 'completed' ? 'sent' : plan.status;
    terminalSynced = true;
  }
  c.updatedAt = new Date().toISOString();
  await saveD1Doc(db, 'scheduledNewsletters', c.id, c);
  return terminalSynced;
}

async function reconcileAndAdvanceAllMultiBatchPlansWorker(env: Env, ctx?: any): Promise<void> {
  if (!env.DB || !env.DB.prepare) return;
  try {
    const plans = await getAllD1CollectionDocs(env.DB, 'newsletterBatchCampaigns');
    for (const p of plans) {
      if (!p || !p.id) continue;
      if (p.status === 'sending' || p.status === 'scheduled') {
        await reconcileMultiBatchPlanWorker(env, p, WORKER_PUBLIC_ORIGIN, ctx);
      }
    }
  } catch (err) {
    console.warn('[MultiBatch Plan Reconcile Warning]:', err);
  }
}

async function startMultiBatchCampaignPlanWorker(
  env: Env,
  input: {
    title?: string;
    subject: string;
    heading?: string;
    body: string;
    bannerUrl?: string | null;
    buttonLabel?: string | null;
    buttonUrl?: string | null;
    category?: string;
    campaignId?: string;
    scheduledNewsletterId?: string;
    emailImages?: any[];
    attachments?: any[];
    imageDeliveryMethod?: string;
    imagePosition?: string;
    batchSize: number;
    batchIntervalMinutes?: number;
    startSerial?: number;
    endSerial?: number;
    maxRetries?: number;
    timezone?: string;
    recurrence?: string;
    explicitSubscribers?: any[];
  },
  origin: string,
  ctx?: any
): Promise<{ started: boolean; plan?: any; firstBatchId?: string; error?: string }> {
  const category = String(input.category || 'allUpdates').trim();
  const audience = await getEligibleSubscribersWorker(env.DB, category);
  let activeSubs = Array.isArray(input.explicitSubscribers) ? input.explicitSubscribers : audience.eligible;
  const totalCandidatesCount = Array.isArray(input.explicitSubscribers)
    ? activeSubs.length
    : audience.totalCandidatesCount;
  const preExcludedCount = Array.isArray(input.explicitSubscribers)
    ? 0
    : audience.unsubscribedExcludedCount;
  const totalEligible = activeSubs.length;
  if (totalEligible === 0) {
    return {
      started: false,
      error: preExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No eligible active subscribers found.'
    };
  }

  const dist = computeBatchDistributionPlan(totalEligible, input.batchSize, input.startSerial, input.endSerial);
  if (dist.totalBatches === 0 || dist.targetRecipientCount === 0) {
    return { started: false, error: 'Invalid batch size or subscriber range.' };
  }

  const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
    bannerUrl: String(input.bannerUrl || ''),
    emailImages: Array.isArray(input.emailImages) ? input.emailImages : [],
    origin
  });

  const nowIso = new Date().toISOString();
  const planId = `mbplan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const campaignId = String(input.campaignId || deriveCampaignKeyWorker(input.heading, input.subject));
  const intervalMinutes = Math.max(0, Number(input.batchIntervalMinutes || 0));
  const maxRetries = Math.max(0, Math.min(5, Number(input.maxRetries ?? 3)));

  const plan: any = {
    id: planId,
    campaignId,
    scheduledNewsletterId: input.scheduledNewsletterId || undefined,
    title: String(input.title || input.subject).trim(),
    subject: String(input.subject).trim(),
    heading: String(input.heading || input.subject).trim(),
    body: String(input.body || ''),
    bannerUrl: preparedAssets.bannerUrl || null,
    buttonLabel: input.buttonLabel || null,
    buttonUrl: input.buttonUrl || null,
    category,
    emailImages: preparedAssets.emailImages || [],
    attachments: Array.isArray(input.attachments) ? input.attachments : [],
    imageDeliveryMethod: input.imageDeliveryMethod || 'embed',
    imagePosition: input.imagePosition || 'top',
    totalSubscribers: totalEligible,
    totalCandidatesCount,
    eligibleCount: totalEligible,
    preExcludedCount,
    unsubscribedExcludedCount: preExcludedCount,
    targetSubscribers: dist.targetRecipientCount,
    startSerial: dist.startSerial,
    endSerial: dist.endSerial,
    batchSize: dist.batchSize,
    batchIntervalMinutes: intervalMinutes,
    totalBatches: dist.totalBatches,
    currentBatch: 1,
    sentCount: 0,
    deliveredCount: 0,
    failedCount: 0,
    pendingCount: dist.targetRecipientCount,
    maxRetries,
    timezone: input.timezone || DEFAULT_NEWSLETTER_TIMEZONE,
    recurrence: input.recurrence || 'none',
    status: 'sending',
    nextBatchAtUtc: null,
    startedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    batches: dist.batches.map((b, idx) => ({
      batchNumber: b.batchNumber,
      startPosition: b.startSerial,
      endPosition: b.endSerial,
      recipientCount: b.recipientCount,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      pendingCount: b.recipientCount,
      status: 'pending',
      scheduledForUtc: idx === 0 ? nowIso : null,
    }))
  };

  await saveD1Doc(env.DB, 'newsletterBatchCampaigns', planId, plan);
  await syncMultiBatchPlanLedgerWorker(env.DB, plan);

  const launchRes = await launchBatchSliceForPlanWorker(env, plan, 0, origin, ctx);
  return {
    started: launchRes.launched,
    plan,
    firstBatchId: launchRes.batchId
  };
}

async function retryFailedPlanWorker(
  env: Env,
  plan: any,
  origin: string,
  ctx?: any
): Promise<{ plan: any; retriedCount: number }> {
  const nowIso = new Date().toISOString();
  let retriedCount = 0;

  if (!plan || !Array.isArray(plan.batches)) {
    return { plan, retriedCount: 0 };
  }

  const suppressionMap = await getD1SuppressionMap(env.DB);
  const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
  const subsByEmail = new Map<string, any>();
  for (const s of reconciledSubs) {
    const em = normalizeNewsletterEmail(s?.email);
    if (em) subsByEmail.set(em, s);
  }

  for (const slice of plan.batches) {
    if (!slice.batchId) continue;
    const bDoc = await getD1Doc(env.DB, 'newsletterBatches', slice.batchId);
    if (!bDoc || !Array.isArray(bDoc.recipients)) continue;

    let sliceRetried = 0;
    let sliceSkippedNow = 0;
    for (const r of bDoc.recipients) {
      if (r.status === 'failed' || r.status === 'bounced' || r.status === 'complained') {
        const elig = await isEligibleNewsletterRecipientWorker(env.DB, r.email, {
          suppressionMap,
          subsByEmail,
          liveCheck: true
        });
        if (!elig.eligible) {
          r.status = 'skipped';
          r.error = 'Excluded: Unsubscribed from newsletter';
          sliceSkippedNow++;
          continue;
        }
        r.status = 'retrying';
        delete r.error;
        sliceRetried++;
        retriedCount++;
      }
    }

    if (sliceRetried === 0) {
      if (sliceSkippedNow > 0) {
        recomputeBatchCountersWorker(bDoc);
        bDoc.updatedAt = nowIso;
        await saveD1Doc(env.DB, 'newsletterBatches', slice.batchId, bDoc);
        slice.skippedCount = bDoc.skippedCount;
      }
      continue;
    }

    const newLeaseId = `batch_plan_retry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    recomputeBatchCountersWorker(bDoc);
    bDoc.status = 'retrying';
    bDoc.chunkState = 'running';
    bDoc.chunkLeaseId = newLeaseId;
    bDoc.chunkStartedAt = nowIso;
    bDoc.completedAt = undefined;
    bDoc.updatedAt = nowIso;
    await saveD1Doc(env.DB, 'newsletterBatches', slice.batchId, bDoc);

    slice.status = 'retrying';
    slice.failedCount = bDoc.failedCount;
    slice.pendingCount = bDoc.pendingCount;
    slice.completedAt = null;

    const task = runWorkerBatchTask(
      env,
      slice.batchId,
      { onlyFailed: true, expectedLeaseId: newLeaseId, origin },
      ctx
    );
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(task);
    } else {
      task.catch((e: any) => console.error('[Plan retry-failed error]:', e));
    }
  }

  if (retriedCount > 0) {
    plan.status = 'sending';
    plan.completedAt = null;
    plan.updatedAt = nowIso;
    await saveD1Doc(env.DB, 'newsletterBatchCampaigns', plan.id, plan);
    await syncMultiBatchPlanLedgerWorker(env.DB, plan);
  }

  return { plan, retriedCount };
}

export default {
  async fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    // Permanent 301 Redirect for non-www domain to canonical www.tonygists.name.ng
    if (host === 'tonygists.name.ng') {
      const canonicalUrl = `https://www.tonygists.name.ng${url.pathname}${url.search}`;
      return Response.redirect(canonicalUrl, 301);
    }

    const path = url.pathname;
    const method = request.method;

    // CORS Headers
    const corsHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-AppStore-API-Key, X-Admin-Email, X-User-Id, x-admin-email, x-api-key, Cache-Control, Pragma, Expires, X-Requested-With, cache-control, pragma, expires, x-requested-with',
      'Access-Control-Max-Age': '86400',
    };

    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // ------------------------------------------------------------------------
    // FIREBASE AUTH CUSTOM DOMAIN REVERSE PROXY
    // Transparently proxies /__/auth/* to Firebase project auth domain
    // Fixes mobile browser "missing initial state" caused by storage partitioning
    // ------------------------------------------------------------------------
    if (path.startsWith('/__/auth')) {
      try {
        const targetUrl = new URL(request.url);
        targetUrl.hostname = 'tonygists-media-and-tech-aa176.firebaseapp.com';
        targetUrl.protocol = 'https:';
        targetUrl.port = '';

        const proxyHeaders = new Headers(request.headers);
        proxyHeaders.set('Host', 'tonygists-media-and-tech-aa176.firebaseapp.com');
        proxyHeaders.set('X-Forwarded-Host', url.hostname);
        proxyHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', '') || 'https');

        const proxyResponse = await fetch(targetUrl.toString(), {
          method: request.method,
          headers: proxyHeaders,
          body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
          redirect: 'manual'
        });

        const respHeaders = new Headers(proxyResponse.headers);
        respHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

        // Rewrite location header if Firebase sends a redirect pointing to firebaseapp.com
        const loc = respHeaders.get('Location') || respHeaders.get('location');
        if (loc) {
          const rewritten = loc.replace('https://tonygists-media-and-tech-aa176.firebaseapp.com', url.origin);
          respHeaders.set('Location', rewritten);
        }

        return new Response(proxyResponse.body, {
          status: proxyResponse.status,
          statusText: proxyResponse.statusText,
          headers: respHeaders
        });
      } catch (proxyErr: any) {
        return new Response(JSON.stringify({ error: 'Auth proxy error', details: proxyErr?.message || String(proxyErr) }), {
          status: 502,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Ensure tables exist in background
    if (env.DB) {
      ensureD1Tables(env.DB).catch(() => {});
    }

    // Health check
    if (path === '/api/health') {
      return new Response(JSON.stringify({ 
        status: 'ok', 
        platform: 'cloudflare-workers',
        runtime: 'cloudflare-worker',
        database: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
        databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
        databaseName: 'tonygists_db',
        d1Configured: Boolean(env.DB && env.DB.prepare),
        r2Configured: Boolean(env.R2_BUCKET),
        version: '2026-11-21-v3',
        time: new Date().toISOString() 
      }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
      });
    }

    // Centralized Admin Auth Enforcement for sensitive admin & subscriber PII & Copyright Admin APIs
    const isAdminRoute = path.startsWith('/api/admin/');
    const isProtectedNewsletterRoute = path.startsWith('/api/newsletter/') && !(
      (path === '/api/newsletter/subscribe' && method === 'POST') ||
      (path === '/api/newsletter/unsubscribe' && method === 'POST') ||
      (path === '/api/newsletter/resubscribe/confirm' && method === 'POST') ||
      (path === '/api/newsletter/webhook' && method === 'POST')
    );
    const isProtectedCopyrightRoute =
      path === '/api/copyright/generate-doc-number' ||
      path === '/api/copyright/records' ||
      path.startsWith('/api/copyright/records/') ||
      path === '/api/copyright/send-email';
    const protectedDataCollections = new Set([
      'subscribers', 'newsletterLogs', 'newsletterBatches', 'newsletterBroadcasts',
      'sentNewsletters', 'newsletter_drafts', 'suppression_registry', 'inquiries', 'copyright_records',
      'countdown_events', 'countdown_settings'
    ]);
    const protectedWriteDataCollections = new Set([
      'html_snippets', 'sidebar_widgets', 'sidebarWidgets', 'site_settings', 'site_pages', 'sitePages',
      'posts', 'services', 'products', 'portfolio', 'ads', 'advertisements', 'certifications',
      'downloads', 'info_pages', 'payment_methods', 'bank_accounts', 'apps', 'about_members', 'testimonials',
      'contact_hubs', 'copyright_records', 'pageAuditLogs', 'payment_audit_logs',
      'community_guidelines', 'ai_training_faq', 'blog_categories', 'comment_moderation_rules',
      'gallery_sections', 'gallery_images', 'gallery_upload_settings',
      'countdown_events', 'countdown_settings'
    ]);
    const dataCollectionSegment = path.startsWith('/api/data/')
      ? (path.replace('/api/data/', '').split('/').filter(Boolean)[0] || '')
      : '';
    const isProtectedDataRoute = Boolean(dataCollectionSegment) && (
      protectedDataCollections.has(dataCollectionSegment) ||
      (method !== 'GET' && method !== 'HEAD' && protectedWriteDataCollections.has(dataCollectionSegment))
    );
    const isProtectedHtmlSnippetRoute = path.startsWith('/api/html-snippets') && method !== 'GET' && method !== 'HEAD';
    const isProtectedBlogWriteRoute =
      path === '/api/blog/save-post' ||
      path === '/api/blogger/publish-status' ||
      path === '/api/blogger/sync' ||
      ((path === '/api/blog/categories' || path.startsWith('/api/blog/categories/')) && method !== 'GET' && method !== 'HEAD');
    const isProtectedUploadRoute = path === '/api/upload' && method === 'POST';

    const workerAdminAuth = (isAdminRoute || isProtectedNewsletterRoute || isProtectedCopyrightRoute || isProtectedDataRoute || isProtectedHtmlSnippetRoute || isProtectedBlogWriteRoute || isProtectedUploadRoute)
      ? await getAuthorizedWorkerAdmin(request, env)
      : null;

    if (workerAdminAuth && !workerAdminAuth.isAdmin) {
      const validLease = await verifySingleUseContinuationLeaseWorker(request, env.DB, path, method);
      if (!validLease) {
        logAdminAuthFailureSafe('cloudflare-worker', method, path, workerAdminAuth);
        const isHtmlDelete = method === 'DELETE' && (path.startsWith('/api/html-snippets') || dataCollectionSegment === 'html_snippets');
        return new Response(JSON.stringify({
          success: false,
          error: isHtmlDelete ? 'You are not authorized to delete this HTML code.' : 'Unauthorized administrator access required.',
          code: workerAdminAuth.code || 'AUTH_UNAUTHORIZED',
          reason: workerAdminAuth.reason || 'Unauthorized',
        }), {
          status: 401,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
        });
      }
    }

    if (isProtectedCopyrightRoute && workerAdminAuth && !workerAdminAuth.isSuperAdmin) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Forbidden: Super Admin access is strictly restricted to authorized administrators.',
        code: 'UNAUTHORIZED_SUPER_ADMIN'
      }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
      });
    }

    // Cloudflare Status Endpoint
    if (path === '/api/admin/cloudflare/status') {
      let liveSubsCount = 0;
      let liveCopyrightCount = 0;
      if (env.DB && env.DB.prepare) {
        try {
          await ensureD1Tables(env.DB);
          const suppMap = await getD1SuppressionMap(env.DB);
          const rawSubs = await getAllD1SubscribersUnified(env.DB);
          liveSubsCount = reconcileSubscribers(rawSubs, suppMap).length;
          const rawCr = await getAllD1CopyrightUnified(env.DB);
          liveCopyrightCount = reconcileCopyrightRecords(rawCr, suppMap).length;
        } catch {}
      }
      return new Response(JSON.stringify({
        success: true,
        provider: 'cloudflare-worker',
        databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
        d1Configured: Boolean(env.DB),
        r2Configured: Boolean(env.R2_BUCKET),
        aiConfigured: Boolean(env.AI || env.GEMINI_API_KEY),
        continuationSecretConfigured: Boolean(deriveContinuationSecret(env)),
        bucketName: 'tonygists-copyright',
        databaseName: 'tonygists_db',
        subscribersCount: liveSubsCount,
        copyrightCount: liveCopyrightCount,
        timestamp: new Date().toISOString()
      }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // AI Blog Automation, Category Management, Genuine View Analytics & Comment Moderation Routes
    const automationResponse = await handleWorkerBlogAutomationRoutes(request, env, corsHeaders, ctx);
    if (automationResponse) {
      return automationResponse;
    }

    // Public Showcase & Admin Gallery Hub Routes (/api/gallery/*)
    const galleryResponse = await handleWorkerGalleryRoutes({
      request,
      db: env.DB,
      corsHeaders,
      authorizeAdmin: () => getAuthorizedWorkerAdmin(request, env),
    });
    if (galleryResponse) {
      return galleryResponse;
    }

    // Smart Countdown Manager & Embeddable Widget Routes (/countdown-widget.js, /api/countdowns/*)
    const countdownResponse = await handleWorkerCountdownRoutes({
      request,
      db: env.DB,
      corsHeaders,
      authorizeAdmin: () => getAuthorizedWorkerAdmin(request, env),
    });
    if (countdownResponse) {
      return countdownResponse;
    }

    // Dynamic Website Popup Management Routes (/api/popups/*)
    const popupResponse = await handleWorkerPopupRoutes({
      request,
      db: env.DB,
      corsHeaders,
      authorizeAdmin: () => getAuthorizedWorkerAdmin(request, env),
    });
    if (popupResponse) {
      return popupResponse;
    }

    // MFM International Headquarters Certificate Management & Verification Routes (/api/mfm-certificates/*)
    const mfmCertResponse = await handleWorkerMfmCertificateRoutes({
      request,
      env,
      corsHeaders,
      authorizeAdmin: () => getAuthorizedWorkerAdmin(request, env),
      origin: url.origin,
    });
    if (mfmCertResponse) {
      return mfmCertResponse;
    }

    // Dedicated Production Database Diagnostic Endpoint
    if (path === '/api/admin/diagnostic' && method === 'GET') {
      try {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({
            success: false,
            runtime: 'cloudflare-worker',
            error: 'Database unavailable. Cannot access D1 subscriber records without database binding.'
          }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        await ensureD1Tables(env.DB);
        const schemaInfo = await inspectD1Schema(env.DB);
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const rawSubs = await getAllD1SubscribersUnified(env.DB);
        const hydrated = await hydrateBackupSubscribersInD1(env.DB, rawSubs, suppressionMap);
        const rawCr = await getAllD1CopyrightUnified(env.DB);
        const hydratedCr = await hydrateBackupCopyrightInD1(env.DB, rawCr, hydrated.suppressionMap);
        const finalSubs = reconcileSubscribers(hydrated.subs, hydrated.suppressionMap);
        const finalCopyright = reconcileCopyrightRecords(hydratedCr.records, hydrated.suppressionMap);
        const activeCount = finalSubs.filter((s: any) => s && s.subscribed === true && s.status === 'active').length;
        const unsubscribedCount = finalSubs.filter((s: any) => s && (s.subscribed === false || s.status === 'unsubscribed')).length;
        const pendingCount = finalSubs.filter((s: any) => s && s.status === 'pending_verification').length;
        const tablesFoundSet = new Set(schemaInfo.tablesFound.map(t => t.toLowerCase()));

        let pdfFilesFound = 0;
        for (const cr of finalCopyright) {
          let hasPdf = false;
          if (env.R2_BUCKET && env.R2_BUCKET.head) {
            const docNum = cr?.documentNumber;
            const year = cr?.dateCreated ? new Date(cr.dateCreated).getFullYear() : new Date().getFullYear();
            const keys = [
              cr?.r2ObjectKey,
              `copyright/certificates/${year}/${docNum}.pdf`,
              `copyright-certificates/${docNum}/certificate-v${cr?.certificate_version || cr?.version || 1}.pdf`,
              `TonyGists-Copyright-Certificate-${docNum}.pdf`
            ].filter(Boolean);
            for (const k of keys) {
              try {
                const head = await env.R2_BUCKET.head(k);
                if (head) { hasPdf = true; break; }
              } catch {}
            }
          }
          if (!hasPdf && (cr?.certificate_file_url?.startsWith('data:application/pdf') || cr?.r2ObjectKey)) {
            hasPdf = true;
          }
          if (hasPdf) pdfFilesFound++;
        }

        return new Response(JSON.stringify({
          success: true,
          runtime: 'cloudflare-worker',
          workerHost: host,
          database: {
            provider: 'Cloudflare D1',
            binding: 'DB',
            databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
            databaseName: 'tonygists_db',
            status: 'Connected',
            tables: schemaInfo.tablesFound,
            subscriberColumns: schemaInfo.subscriberColumns,
            rawCounts: schemaInfo.rawCounts
          },
          storage: {
            provider: 'Cloudflare R2',
            binding: 'R2_BUCKET',
            bucketName: 'tonygists-copyright',
            status: env.R2_BUCKET ? 'Connected' : 'Configured'
          },
          newsletter: {
            connection: 'Connected',
            subscribersTable: tablesFoundSet.has('subscribers') || tablesFoundSet.has('documents') ? 'Found' : 'Missing',
            actualSubscriberRecords: finalSubs.length,
            activeSubscribers: activeCount,
            unsubscribedSubscribers: unsubscribedCount,
            pendingSubscribers: pendingCount,
            suppressedCount: hydrated.suppressionMap.size,
            recordsReturnedByApi: finalSubs.length,
            authoritativeBackupCount: BACKUP_SUBSCRIBERS_SNAPSHOT.length,
            hydratedFromBackupCount: hydrated.hydratedCount,
            resendConfigured: Boolean((env.RESEND_API_KEY || '').trim())
          },
          copyright: {
            connection: 'Connected',
            certificateTable: tablesFoundSet.has('copyright_records') ? 'Found' : 'Missing',
            actualOriginalCertificateRecords: finalCopyright.length,
            recordsReturnedByApi: finalCopyright.length,
            hydratedFromBackupCount: hydratedCr.hydratedCount,
            pdfFilesFound,
            authoritativeBackupCount: AUTHORITATIVE_COPYRIGHT_RECORDS.length
          },
          timestamp: new Date().toISOString()
        }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({
          success: false,
          runtime: 'cloudflare-worker',
          error: `Database diagnostic failed: ${err?.message || String(err)}`
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Upload endpoint (for newsletter images, banners, certificate PDFs, etc.)
    if (path === '/api/upload' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const rawFileName = (body as any)?.name || `upload_${Date.now()}.bin`;
        const rawType = String((body as any)?.type || '').trim().toLowerCase();
        const inferredFromName = inferMimeTypeFromKeyWorker(rawFileName, 'application/octet-stream');
        let contentType = (!rawType || rawType === 'application/octet-stream')
          ? inferredFromName
          : (rawType === 'image/jpg' || rawType === 'image/pjpeg' ? 'image/jpeg' : rawType);
        const rawContent = String((body as any)?.content || '');
        const folderHint = String((body as any)?.folder || 'uploads').toLowerCase() === 'certificates' ? 'certificates' : 'uploads';

        if (!rawContent || !rawContent.includes('base64,')) {
          return new Response(JSON.stringify({ success: false, error: 'Missing valid base64 file content for upload.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const bytes = base64ToUint8ArrayWorker(rawContent);
        if (bytes.length === 0) {
          return new Response(JSON.stringify({ success: false, error: 'Uploaded file is empty or invalid base64.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (contentType === 'application/octet-stream') {
          if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) contentType = 'image/jpeg';
          else if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) contentType = 'image/png';
          else if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) contentType = 'image/webp';
        }

        const ext = inferImageExtensionWorker(contentType, rawFileName);
        const safeFileName = sanitizeUploadFilenameWorker(rawFileName, ext);
        const r2Key = `${folderHint}/${safeFileName}`;
        const servePath = `/api/uploads/${safeFileName}`;
        const originBase = (url.origin && url.origin.startsWith('http')) ? url.origin.replace(/\/$/, '') : WORKER_PUBLIC_ORIGIN;
        const publicUrl = `${originBase}${servePath}`;

        if (env.R2_BUCKET) {
          await env.R2_BUCKET.put(r2Key, bytes.buffer, {
            httpMetadata: {
              contentType,
              cacheControl: 'public, max-age=31536000'
            }
          });
          return new Response(JSON.stringify({
            success: true,
            url: publicUrl,
            relativeUrl: servePath,
            r2Key,
            filename: rawFileName,
            mimeType: contentType,
            size: bytes.length,
            bucket: 'tonygists-copyright'
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({
          success: false,
          error: 'R2_BUCKET storage binding is unavailable.'
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // D1 RECONCILIATION, CLEANUP & RESTORE ENDPOINTS (No Fake Data)
    // ------------------------------------------------------------------------
    if (path === '/api/admin/d1-migrate' && method === 'POST') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Cloudflare D1 is not bound to env.DB' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      try {
        await ensureD1Tables(env.DB);
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const rawSubs = await getAllD1SubscribersUnified(env.DB);
        const cleanSubs = reconcileSubscribers(rawSubs, suppressionMap);

        // Purge synthetic placeholder rows from documents & subscribers & suppression_registry
        let removedSynthetic = 0;
        for (const r of rawSubs) {
          if (isSyntheticPlaceholderSubscriber(r)) {
            if (r.id) {
              await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('subscribers', r.id).run();
              await env.DB.prepare('DELETE FROM subscribers WHERE id = ?').bind(r.id).run();
            }
            if (r.email) {
              await env.DB.prepare('DELETE FROM subscribers WHERE email = ?').bind(String(r.email).trim().toLowerCase()).run();
              await env.DB.prepare('DELETE FROM suppression_registry WHERE email = ?').bind(String(r.email).trim().toLowerCase()).run();
            }
            removedSynthetic++;
          }
        }

        // Sync reconciled real subscribers between documents and subscribers table (batched)
        let syncedSubscribers = 0;
        const nowIso = new Date().toISOString();
        const subSyncStmts: any[] = [];
        for (const sub of cleanSubs) {
          const docId = sub.id || sub.email.replace(/[^a-z0-9]+/g, '_');
          subSyncStmts.push(
            env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('subscribers', docId, JSON.stringify(sub), sub.updatedAt || nowIso)
          );
          subSyncStmts.push(
            env.DB.prepare(`
              INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
            `).bind(
              docId,
              sub.email,
              sub.name || '',
              JSON.stringify(sub),
              sub.status || 'active',
              sub.subscribedAt || nowIso,
              sub.updatedAt || nowIso
            )
          );
          syncedSubscribers++;
        }
        await executeD1Batch(env.DB, subSyncStmts, 80);

        const rawCr = await getAllD1CopyrightUnified(env.DB);
        const hydratedCr = await hydrateBackupCopyrightInD1(env.DB, rawCr, suppressionMap);
        const finalCopyright = reconcileCopyrightRecords(hydratedCr.records, suppressionMap);
        let migratedCopyright = 0;
        for (const rec of finalCopyright) {
          try {
            await saveD1CopyrightRecord(env.DB, rec);
            migratedCopyright++;
          } catch (itemErr) {
            console.warn('[Worker D1 Copyright Migration Error]:', itemErr);
          }
        }

        let migratedHtmlSnippets = 0;
        for (const snippet of AUTHORITATIVE_HTML_SNIPPETS) {
          const isDeleted = suppressionMap.has(`snippet_del_${snippet.id}@tonygists.local`) || suppressionMap.has(snippet.id.toLowerCase());
          if (!isDeleted) {
            const docId = snippet.id;
            try {
              await env.DB.prepare(`
                INSERT INTO documents (collection, id, data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO NOTHING
              `).bind('html_snippets', docId, JSON.stringify(snippet), snippet.updatedAt || nowIso).run();
              migratedHtmlSnippets++;
            } catch (itemErr) {
              console.warn('[Worker D1 HTML Snippet Migration Error]:', itemErr);
            }
          }
        }

        return new Response(JSON.stringify({
          success: true,
          message: `Reconciled ${syncedSubscribers} real subscribers, removed ${removedSynthetic} synthetic placeholder rows, verified ${migratedCopyright} copyright records, and migrated ${migratedHtmlSnippets} HTML snippets in Cloudflare D1.`,
          totalSubscribers: syncedSubscribers,
          removedSynthetic,
          totalCopyright: migratedCopyright,
          totalHtmlSnippets: migratedHtmlSnippets,
          targetDatabase: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9'
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/admin/cleanup-fake-subscribers' && method === 'POST') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
      try {
        await ensureD1Tables(env.DB);
        const rawSubs = await getAllD1SubscribersUnified(env.DB);
        const removedIds: string[] = [];
        for (const sub of rawSubs) {
          if (isSyntheticPlaceholderSubscriber(sub)) {
            if (sub.id) {
              await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('subscribers', sub.id).run();
              await env.DB.prepare('DELETE FROM subscribers WHERE id = ?').bind(sub.id).run();
              removedIds.push(sub.id);
            }
            if (sub.email) {
              const e = String(sub.email).trim().toLowerCase();
              await env.DB.prepare('DELETE FROM subscribers WHERE email = ?').bind(e).run();
              await env.DB.prepare('DELETE FROM suppression_registry WHERE email = ?').bind(e).run();
            }
          }
        }
        return new Response(JSON.stringify({
          success: true,
          removedCount: removedIds.length,
          removedIds
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/admin/restore-subscribers' && method === 'POST') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
      try {
        await ensureD1Tables(env.DB);
        const body = await request.json().catch(() => ({}));
        const incoming: any[] = Array.isArray((body as any)?.subscribers) ? (body as any).subscribers : [];
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const nowIso = new Date().toISOString();

        let restoredCount = 0;
        let skippedCount = 0;

        for (const item of incoming) {
          if (!item || isSyntheticPlaceholderSubscriber(item)) {
            skippedCount++;
            continue;
          }
          const cleanEmail = String(item.email || '').trim().toLowerCase();
          if (!isValidEmailStrict(cleanEmail)) {
            skippedCount++;
            continue;
          }
          const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');
          const supp = suppressionMap.get(cleanEmail);
          if (supp && supp.reason === 'deleted') {
            skippedCount++;
            continue;
          }

          const existingRow = await getD1Doc(env.DB, 'subscribers', id);
          const itemStatus = String(item.status || '').toLowerCase();
          const existingStatus = String(existingRow?.status || '').toLowerCase();
          const isUnsub = Boolean(
            supp ||
            NEWSLETTER_INELIGIBLE_STATUSES.has(existingStatus) ||
            existingRow?.subscribed === false ||
            NEWSLETTER_INELIGIBLE_STATUSES.has(itemStatus) ||
            item.subscribed === false
          );
          const preservedStatus = NEWSLETTER_INELIGIBLE_STATUSES.has(existingStatus)
            ? existingStatus
            : (NEWSLETTER_INELIGIBLE_STATUSES.has(itemStatus)
                ? itemStatus
                : (supp?.reason && NEWSLETTER_INELIGIBLE_STATUSES.has(String(supp.reason).toLowerCase()) ? String(supp.reason).toLowerCase() : 'unsubscribed'));

          const mergedRecord = {
            ...(existingRow || {}),
            ...item,
            id,
            email: cleanEmail,
            subscribed: !isUnsub,
            status: isUnsub ? preservedStatus : 'active',
            subscribedAt: existingRow?.subscribedAt || item.subscribedAt || item.createdAt || nowIso,
            unsubscribedAt: isUnsub ? (existingRow?.unsubscribedAt || item.unsubscribedAt || supp?.created_at || nowIso) : null,
            updatedAt: nowIso
          };

          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(mergedRecord), nowIso).run();

          await env.DB.prepare(`
            INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
          `).bind(id, cleanEmail, mergedRecord.name || '', JSON.stringify(mergedRecord), mergedRecord.status, mergedRecord.subscribedAt, nowIso).run();

          restoredCount++;
        }

        return new Response(JSON.stringify({
          success: true,
          restoredCount,
          skippedCount
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // 1. NEWSLETTER SUBSCRIBERS ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/subscribers') {
      if (method === 'GET') {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({
            success: false,
            error: "Database unavailable. Cannot access D1 subscriber records without database binding."
          }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        try {
          let initialSubs: any[] = [];
          let initialSuppMap = new Map<string, any>();
          try {
            if (!_workerBackupHydratedOnce) {
              await ensureD1Tables(env.DB);
            }
            initialSubs = await getAllD1SubscribersUnified(env.DB);
            initialSuppMap = await getD1SuppressionMap(env.DB);
          } catch {
            await ensureD1Tables(env.DB);
            initialSubs = await getAllD1SubscribersUnified(env.DB);
            initialSuppMap = await getD1SuppressionMap(env.DB);
          }
          const hydrated = await hydrateBackupSubscribersInD1(env.DB, initialSubs, initialSuppMap);
          const allReconciled = reconcileSubscribers(hydrated.subs, hydrated.suppressionMap);

          const activeCount = allReconciled.filter((s: any) => s && s.subscribed === true && s.status === 'active').length;
          const unsubscribedCount = allReconciled.filter((s: any) => s && (s.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(String(s.status || '').toLowerCase()))).length;
          const pendingCount = allReconciled.filter((s: any) => s && s.status === 'pending_verification').length;

          const search = (url.searchParams.get('search') || '').trim().toLowerCase();
          const statusFilter = (url.searchParams.get('status') || 'all').trim().toLowerCase();
          const categoryFilter = (url.searchParams.get('category') || 'all').trim();
          const dateRangeParam = url.searchParams.get('dateRange');
          const dateFromParam = url.searchParams.get('dateFrom');
          const dateToParam = url.searchParams.get('dateTo');
          const pageParam = url.searchParams.get('page');
          const pageSizeParam = url.searchParams.get('pageSize');

          let filtered = filterSubscribersByDateWorker(allReconciled, dateRangeParam, dateFromParam, dateToParam);
          if (search) {
            filtered = filtered.filter((s: any) =>
              (s.email && s.email.toLowerCase().includes(search)) ||
              (s.id && s.id.toLowerCase().includes(search)) ||
              (s.name && s.name.toLowerCase().includes(search))
            );
          }
          if (statusFilter === 'active' || statusFilter === 'subscribed') {
            filtered = filtered.filter((s: any) => s.subscribed === true && !NEWSLETTER_INELIGIBLE_STATUSES.has(String(s.status || '').toLowerCase()));
          } else if (statusFilter === 'unsubscribed' || statusFilter === 'suppressed') {
            filtered = filtered.filter((s: any) => s.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(String(s.status || '').toLowerCase()));
          }
          if (categoryFilter && categoryFilter !== 'all') {
            filtered = filtered.filter((s: any) => !s.preferences || Boolean(s.preferences[categoryFilter]));
          }

          let returnedSubscribers = filtered;
          const totalFiltered = filtered.length;
          if (pageParam || pageSizeParam) {
            const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
            const pageSize = Math.max(1, Math.min(500, parseInt(pageSizeParam || '50', 10) || 50));
            const startIdx = (page - 1) * pageSize;
            returnedSubscribers = filtered.slice(startIdx, startIdx + pageSize);
          }

          return new Response(JSON.stringify({
            success: true,
            runtime: 'cloudflare-worker',
            totalCount: allReconciled.length,
            filteredCount: totalFiltered,
            activeCount,
            unsubscribedCount,
            pendingCount,
            subscribers: returnedSubscribers
          }), {
            headers: { 
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-cache, no-store, must-revalidate',
              ...corsHeaders 
            }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({
            success: false,
            error: `Database query error: ${err.message || String(err)}`
          }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'POST') {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({
            success: false,
            error: "Database unavailable. Cannot access D1 subscriber records without database binding."
          }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        try {
          const body = await request.json().catch(() => ({}));
          const email = ((body as any)?.email || '').trim().toLowerCase();
          if (!isValidEmailStrict(email)) {
            return new Response(JSON.stringify({ success: false, error: 'A valid email address is required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }

          await ensureD1Tables(env.DB);
          const nowIso = new Date().toISOString();
          const requestedSubscribed = (body as any)?.subscribed !== false;
          const requestedStatus = String((body as any)?.status || (requestedSubscribed ? 'active' : 'unsubscribed')).toLowerCase();
          const isSuppressing = !requestedSubscribed || NEWSLETTER_INELIGIBLE_STATUSES.has(requestedStatus);

          const suppressionMap = await getD1SuppressionMap(env.DB);
          if (!isSuppressing && suppressionMap.has(email)) {
            return new Response(JSON.stringify({
              success: false,
              suppressed: true,
              error: 'This email is in the permanent suppression registry and cannot be reactivated via generic subscriber creation.'
            }), {
              status: 409,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }

          const id = (body as any)?.id || email.replace(/[^a-z0-9]+/g, '_') || `sub_${Date.now()}`;
          const existing = await getD1Doc(env.DB, 'subscribers', id);
          const record = {
            ...(existing || {}),
            id,
            email,
            name: (body as any)?.name || existing?.name || '',
            subscribedAt: existing?.subscribedAt || (body as any)?.subscribedAt || nowIso,
            subscribed: isSuppressing ? false : true,
            status: isSuppressing ? (requestedStatus === 'deleted' ? 'deleted' : 'unsubscribed') : 'active',
            preferences: (body as any)?.preferences || existing?.preferences || { allUpdates: true },
            unsubscribedAt: isSuppressing ? (existing?.unsubscribedAt || nowIso) : null,
            updatedAt: nowIso
          };

          if (isSuppressing) {
            await recordD1Suppression(
              env.DB,
              email,
              record.status === 'deleted' ? 'deleted' : 'unsubscribed',
              'admin_subscriber_update'
            );
          }

          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at) 
            VALUES (?, ?, ?, ?) 
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(record), nowIso).run();

          await env.DB.prepare(`
            INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
          `).bind(id, email, record.name, JSON.stringify(record), record.status, record.subscribedAt, nowIso).run();

          return new Response(JSON.stringify({ success: true, subscriber: record }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    // Delete subscriber
    if (path.startsWith('/api/newsletter/subscribers/') && method === 'DELETE') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      const rawId = decodeURIComponent(path.replace('/api/newsletter/subscribers/', '').trim());
      try {
        await ensureD1Tables(env.DB);
        const cleanRaw = rawId.trim().toLowerCase();
        let targetEmail = isValidEmailStrict(cleanRaw) ? cleanRaw : '';
        let targetId = rawId;
        let existing: any = null;

        const allUnified = await getAllD1SubscribersUnified(env.DB);
        for (const item of allUnified) {
          const itemEmail = String(item.email || '').trim().toLowerCase();
          const itemId = String(item.id || '').trim().toLowerCase();
          if (itemId === cleanRaw || itemEmail === cleanRaw) {
            targetId = item.id || targetId;
            targetEmail = itemEmail || targetEmail;
            existing = item;
            break;
          }
        }

        if (!existing && !targetEmail) {
          return new Response(JSON.stringify({ success: false, error: 'Subscriber not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const nowIso = new Date().toISOString();
        if (targetEmail) {
          await recordD1Suppression(env.DB, targetEmail, 'deleted', 'admin_deletion');
        }

        existing = {
          ...(existing || {}),
          id: targetId,
          email: targetEmail || existing?.email,
          status: 'deleted',
          subscribed: false,
          unsubscribedAt: existing?.unsubscribedAt || nowIso,
          updatedAt: nowIso
        };

        const docId = (targetId || targetEmail).toLowerCase().replace(/[^a-z0-9]+/g, '_');
        await env.DB.prepare(`
          INSERT INTO documents (collection, id, data, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        `).bind('subscribers', docId, JSON.stringify(existing), nowIso).run();

        if (targetEmail) {
          try {
            await env.DB.prepare(`
              UPDATE subscribers SET status = 'deleted', data = ?, updated_at = ? WHERE email = ?
            `).bind(JSON.stringify(existing), nowIso, targetEmail).run();
          } catch {}
        }

        return new Response(JSON.stringify({ success: true, message: `Subscriber ${targetEmail || rawId} permanently deleted and suppressed.` }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (e: any) {
        return new Response(JSON.stringify({ success: false, error: e?.message || 'Error deleting subscriber' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter subscribe
    if (path === '/api/newsletter/subscribe' && method === 'POST') {
      try {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({ success: false, error: 'Database unavailable. Cannot persist subscription.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const body = await request.json().catch(() => ({}));
        const cleanEmail = String((body as any)?.email || '').trim().toLowerCase();
        if (!isValidEmailStrict(cleanEmail)) {
          return new Response(JSON.stringify({ success: false, error: 'A valid email address is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const nowIso = new Date().toISOString();
        const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');
        await ensureD1Tables(env.DB);
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const suppRecord = suppressionMap.get(cleanEmail);
        const existing = await getD1Doc(env.DB, 'subscribers', id);

        if (suppRecord && suppRecord.reason === 'deleted') {
          const resubToken = (body as any)?.resubscribeToken || crypto.randomUUID();
          const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

          await env.DB.prepare(`
            UPDATE suppression_registry 
            SET resubscribe_token = ?, resubscribe_expires_at = ?, updated_at = ? 
            WHERE email = ?
          `).bind(resubToken, expiresAt, nowIso, cleanEmail).run();

          const pendingRecord = {
            ...(existing || {}),
            id,
            email: cleanEmail,
            name: (body as any)?.name || existing?.name || '',
            subscribedAt: existing?.subscribedAt || nowIso,
            subscribed: false,
            status: 'pending_verification',
            resubscribeToken: resubToken,
            resubscribeExpiresAt: expiresAt,
            updatedAt: nowIso
          };

          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at) 
            VALUES (?, ?, ?, ?) 
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(pendingRecord), nowIso).run();

          return new Response(JSON.stringify({
            success: true,
            pendingVerification: true,
            resubscribeToken: resubToken,
            subscriberId: id,
            message: 'This email was previously removed. A resubscription confirmation token has been generated.'
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const wasUnsubscribed = Boolean(
          suppRecord ||
          (existing && (existing.subscribed === false || existing.status === 'unsubscribed'))
        );
        const alreadySubscribed = Boolean(
          !wasUnsubscribed && existing && existing.subscribed === true && existing.status === 'active'
        );

        if (suppRecord) {
          await clearD1Suppression(env.DB, cleanEmail);
        }

        const unsubToken = existing?.unsubscribeToken || `unsub_${crypto.randomUUID()}`;
        const defaultPrefs = {
          allUpdates: true,
          blogPosts: true,
          products: true,
          portfolio: true,
          announcements: true,
          specialUpdates: true
        };
        const mergedPrefs = {
          ...defaultPrefs,
          ...(existing?.preferences || {}),
          ...((body as any)?.preferences || {})
        };

        const record: Record<string, any> = {
          ...(existing || {}),
          id,
          email: cleanEmail,
          name: (body as any)?.name || existing?.name || '',
          subscribedAt: existing?.subscribedAt || nowIso,
          subscribed: true,
          status: 'active',
          preferences: mergedPrefs,
          unsubscribeToken: unsubToken,
          unsubscribedAt: null,
          updatedAt: nowIso
        };
        if (wasUnsubscribed) {
          record.resubscribedAt = nowIso;
        }

        await env.DB.prepare(`
          INSERT INTO documents (collection, id, data, updated_at) 
          VALUES (?, ?, ?, ?) 
          ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        `).bind('subscribers', id, JSON.stringify(record), nowIso).run();

        await env.DB.prepare(`
          INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
        `).bind(id, cleanEmail, record.name, JSON.stringify(record), 'active', record.subscribedAt, nowIso).run();

        return new Response(JSON.stringify({
          success: true,
          subscriberId: id,
          unsubscribeToken: unsubToken,
          isResubscribed: wasUnsubscribed,
          alreadySubscribed,
          message: wasUnsubscribed
            ? 'Welcome back! You have been successfully re-subscribed.'
            : (alreadySubscribed ? 'You are already subscribed to the newsletter!' : 'Subscribed successfully'),
          subscriber: record
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter unsubscribe
    if (path === '/api/newsletter/unsubscribe' && method === 'POST') {
      try {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({ success: false, error: 'Database unavailable. Cannot persist unsubscribe.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const body = await request.json().catch(() => ({}));
        const rawInput = String((body as any)?.email || (body as any)?.id || '').trim().toLowerCase();
        if (!rawInput) {
          return new Response(JSON.stringify({ success: false, error: 'Email or subscriber ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        await ensureD1Tables(env.DB);
        const nowIso = new Date().toISOString();
        let cleanEmail = isValidEmailStrict(rawInput) ? rawInput : '';
        let existingData: any = null;
        const matchingIds: string[] = [];

        const unifiedSubs = await getAllD1SubscribersUnified(env.DB);
        for (const parsed of unifiedSubs) {
          const rEmail = String(parsed?.email || '').trim().toLowerCase();
          const rId = String(parsed?.id || '').trim().toLowerCase();
          if (rEmail === rawInput || rId === rawInput) {
            if (parsed.id && !matchingIds.includes(parsed.id)) matchingIds.push(parsed.id);
            if (!cleanEmail && isValidEmailStrict(rEmail)) cleanEmail = rEmail;
            if (!existingData) existingData = parsed;
          }
        }

        if (!cleanEmail) {
          return new Response(JSON.stringify({ success: false, error: 'Subscriber not found for the supplied identifier.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const canonicalId = cleanEmail.replace(/[^a-z0-9]+/g, '_');
        if (!matchingIds.includes(canonicalId)) {
          matchingIds.push(canonicalId);
        }

        await recordD1Suppression(env.DB, cleanEmail, 'unsubscribed', (body as any)?.source || 'admin_unsubscribe');

        const existingRecord = {
          ...(existingData || {}),
          id: canonicalId,
          email: cleanEmail,
          name: existingData?.name || '',
          subscribedAt: existingData?.subscribedAt || existingData?.createdAt || nowIso,
          preferences: existingData?.preferences || { allUpdates: true },
          subscribed: false,
          status: 'unsubscribed',
          unsubscribedAt: existingData?.unsubscribedAt || nowIso,
          resubscribedAt: null,
          updatedAt: nowIso
        };

        for (const docId of matchingIds) {
          const recForId = { ...existingRecord, id: docId };
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', docId, JSON.stringify(recForId), nowIso).run();
        }

        await env.DB.prepare(`
          INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = 'unsubscribed', updated_at = excluded.updated_at
        `).bind(canonicalId, cleanEmail, existingRecord.name, JSON.stringify(existingRecord), 'unsubscribed', existingRecord.subscribedAt, nowIso).run();

        return new Response(JSON.stringify({
          success: true,
          email: cleanEmail,
          unsubscribedAt: existingRecord.unsubscribedAt,
          message: `Successfully unsubscribed ${cleanEmail}`
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Public One-Click Unsubscribe Page
    if (path === '/unsubscribe' && method === 'GET') {
      const rawEmail = (url.searchParams.get('email') || '').trim().toLowerCase();
      if (isValidEmailStrict(rawEmail) && env.DB && env.DB.prepare) {
        try {
          await ensureD1Tables(env.DB);
          const nowIso = new Date().toISOString();
          const canonicalId = rawEmail.replace(/[^a-z0-9]+/g, '_');
          const existing = await getD1Doc(env.DB, 'subscribers', canonicalId);
          await recordD1Suppression(env.DB, rawEmail, 'unsubscribed', 'email_link');
          const updatedSubData = {
            ...(existing || {}),
            id: canonicalId,
            email: rawEmail,
            subscribedAt: existing?.subscribedAt || existing?.createdAt || nowIso,
            subscribed: false,
            status: 'unsubscribed',
            unsubscribedAt: existing?.unsubscribedAt || nowIso,
            resubscribedAt: null,
            updatedAt: nowIso
          };
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', canonicalId, JSON.stringify(updatedSubData), nowIso).run();
          await env.DB.prepare(`
            INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = 'unsubscribed', updated_at = excluded.updated_at
          `).bind(canonicalId, rawEmail, updatedSubData.name || '', JSON.stringify(updatedSubData), 'unsubscribed', updatedSubData.subscribedAt, nowIso).run();
        } catch (err) {
          console.warn('[Worker GET /unsubscribe Error]:', err);
        }
      }
      const safeDisplay = escapeHtml(rawEmail || 'subscriber');
      return new Response(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Unsubscribe Confirmation - TonyGists Media and Technology Hub</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; text-align: center; }
    .card { background: #1e293b; border: 1px solid #334155; padding: 36px 28px; border-radius: 16px; max-width: 460px; width: 100%; box-shadow: 0 10px 25px rgba(0,0,0,0.4); }
    h1 { font-size: 22px; color: #f43f5e; margin-bottom: 12px; font-weight: 800; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.6; margin: 8px 0; }
    .email-box { background: #0f172a; padding: 10px 14px; border-radius: 8px; font-family: monospace; color: #e2e8f0; font-size: 13px; border: 1px solid #334155; margin: 16px 0; word-break: break-all; }
    .btn { display: inline-block; margin-top: 16px; background: #e11d48; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Unsubscribed Successfully</h1>
    <p>Your address has been removed from broadcast list updates:</p>
    <div class="email-box">${safeDisplay}</div>
    <p>You will no longer receive automated email broadcasts from TonyGists Media and Technology Hub.</p>
    <a href="/" class="btn">Return to TonyGists Media and Technology Hub</a>
  </div>
</body>
</html>`, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }

    // Newsletter resubscribe & confirm
    if ((path === '/api/newsletter/resubscribe' || path === '/api/newsletter/resubscribe/confirm') && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const email = ((body as any)?.email || '').trim().toLowerCase();
        const token = ((body as any)?.token || (body as any)?.resubscribeToken || '').trim();

        if (!email) {
          return new Response(JSON.stringify({ success: false, error: 'Email is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const cleanEmail = email.trim().toLowerCase();
        const nowIso = new Date().toISOString();

        const isConfirmRoute = path === '/api/newsletter/resubscribe/confirm';
        const isAdminOverride = !isConfirmRoute && (await isAuthorizedWorkerAdmin(request, env));

        if (env.DB && env.DB.prepare) {
          await ensureD1Tables(env.DB);
          const suppressionRow = await env.DB.prepare('SELECT * FROM suppression_registry WHERE email = ?').bind(cleanEmail).first();

          if (suppressionRow) {
            const allowAdminRestoreUnsubscribed = isAdminOverride && suppressionRow.reason !== 'deleted';
            if (!allowAdminRestoreUnsubscribed) {
              if (!token || token !== suppressionRow.resubscribe_token) {
                return new Response(JSON.stringify({ 
                  success: false, 
                  error: 'Invalid or missing resubscription verification token. Resubscription rejected.' 
                }), {
                  status: 400,
                  headers: { 'Content-Type': 'application/json', ...corsHeaders }
                });
              }

              if (suppressionRow.resubscribe_expires_at && new Date(suppressionRow.resubscribe_expires_at) < new Date()) {
                return new Response(JSON.stringify({ 
                  success: false, 
                  error: 'Resubscription verification token has expired. Please request a new subscription.' 
                }), {
                  status: 400,
                  headers: { 'Content-Type': 'application/json', ...corsHeaders }
                });
              }
            }

            await clearD1Suppression(env.DB, cleanEmail);
          }

          const existingSubs = await getAllD1SubscribersUnified(env.DB);
          const existingByEmail = existingSubs.find((s: any) => String(s?.email || '').trim().toLowerCase() === cleanEmail);
          const normalizedId = cleanEmail.replace(/[^a-z0-9]+/g, '_');
          const id = existingByEmail?.id || normalizedId;
          const existingDoc = existingByEmail || (await getD1Doc(env.DB, 'subscribers', id));
          const preservedSubscribedAt = existingDoc?.subscribedAt || existingDoc?.createdAt || nowIso;
          const record = {
            ...(existingDoc || {}),
            id,
            email: cleanEmail,
            name: (body as any)?.name || existingDoc?.name || '',
            subscribedAt: preservedSubscribedAt,
            subscribed: true,
            status: 'active',
            resubscribedAt: nowIso,
            unsubscribedAt: null,
            updatedAt: nowIso
          };

          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(record), nowIso).run();

          await env.DB.prepare(`
            INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
          `).bind(id, cleanEmail, record.name, JSON.stringify(record), 'active', preservedSubscribedAt, nowIso).run();

          return new Response(JSON.stringify({ success: true, message: `Successfully verified and resubscribed ${cleanEmail}`, subscriber: record }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter bulk-import / bulk-subscribe
    if ((path === '/api/newsletter/bulk-import' || path === '/api/newsletter/bulk-subscribe') && method === 'POST') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Database unavailable. Cannot persist bulk subscribers.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
      try {
        const body = await request.json().catch(() => ({}));
        const rawEmails = Array.isArray((body as any)?.emails) 
          ? (body as any).emails 
          : typeof (body as any)?.emails === 'string'
            ? (body as any).emails.split(/[,\n\r\t]+/)
            : [];

        const cleanEmails = Array.from(new Set(
          rawEmails.map((e: string) => String(e).trim().toLowerCase()).filter((e: string) => isValidEmailStrict(e))
        )) as string[];

        let imported = 0;
        let alreadyActive = 0;
        let skippedSuppressed = 0;
        const nowIso = new Date().toISOString();

        await ensureD1Tables(env.DB);
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const unifiedExisting = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
        const existingByEmail = new Map<string, any>();
        for (const sub of unifiedExisting) {
          if (sub?.email) existingByEmail.set(String(sub.email).trim().toLowerCase(), sub);
        }

        const defaultName = String((body as any)?.defaultName || '').trim();
        const incomingPrefs = (body as any)?.preferences && typeof (body as any).preferences === 'object'
          ? (body as any).preferences
          : { allUpdates: true };

        const bulkStatements: any[] = [];
        for (const email of cleanEmails) {
          const suppRecord = suppressionMap.get(email);
          if (suppRecord && suppRecord.reason === 'deleted') {
            skippedSuppressed++;
            continue;
          }

          const existingParsed = existingByEmail.get(email) || null;
          if (existingParsed) {
            const existingCheck = evaluateNewsletterRecipientEligibility(email, {
              suppressionRecord: suppRecord,
              subscriberRecord: existingParsed,
            });
            if (!existingCheck.eligible) {
              skippedSuppressed++;
              continue;
            }
            if (existingParsed.subscribed === true && !NEWSLETTER_INELIGIBLE_STATUSES.has(String(existingParsed.status || '').toLowerCase())) {
              alreadyActive++;
              continue;
            }
          } else if (suppRecord) {
            skippedSuppressed++;
            continue;
          }

          const id = existingParsed?.id || email.replace(/[^a-z0-9]+/g, '_');
          const record = {
            ...(existingParsed || {}),
            id,
            email,
            name: existingParsed?.name || defaultName || '',
            subscribedAt: existingParsed?.subscribedAt || existingParsed?.createdAt || nowIso,
            subscribed: true,
            status: 'active',
            preferences: { ...incomingPrefs, ...(existingParsed?.preferences || {}) },
            updatedAt: nowIso
          };

          bulkStatements.push(
            env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('subscribers', id, JSON.stringify(record), nowIso)
          );
          bulkStatements.push(
            env.DB.prepare(`
              INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
            `).bind(id, email, record.name, JSON.stringify(record), 'active', record.subscribedAt, nowIso)
          );

          imported++;
        }

        if (bulkStatements.length > 0) {
          await executeD1Batch(env.DB, bulkStatements, 80);
        }

        return new Response(JSON.stringify({ 
          success: true, 
          imported,
          newSubscribers: imported,
          resubscribed: 0,
          alreadyActive,
          skippedSuppressed,
          totalIdentified: cleanEmails.length,
          total: cleanEmails.length,
          emails: cleanEmails,
          message: `Processed ${cleanEmails.length} addresses (${imported} new, ${alreadyActive} already active, ${skippedSuppressed} suppressed skipped).` 
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter logs
    if (path === '/api/newsletter/logs' && method === 'GET') {
      try {
        const logs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
        return new Response(JSON.stringify({ success: true, logs }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, logs: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Retry failed newsletter deliveries from delivery logs
    if (path === '/api/newsletter/retry-failed' && method === 'POST') {
      try {
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({
            success: false,
            code: 'RESEND_KEY_MISSING',
            error: 'RESEND_API_KEY is not configured in Cloudflare Worker secrets.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const body = await request.json().catch(() => ({}));
        const targetNewsletterId = (body as any)?.newsletterId;
        const deliveryMethod = String((body as any)?.imageDeliveryMethod || 'embed');
        const imgPosition = String((body as any)?.imagePosition || 'top');

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: (body as any)?.bannerUrl || '',
          emailImages: (body as any)?.emailImages || [],
          origin: url.origin
        });
        const { hydrated: hydratedImages } = await hydrateEmailImagesWorker(env, preparedAssets.emailImages, deliveryMethod);
        const emailAttachments = buildEmailAttachmentsWorker(hydratedImages, deliveryMethod);

        const logs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
        const audience = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
        const subsByEmail = new Map<string, any>();
        for (const s of audience.allReconciled) {
          const em = normalizeNewsletterEmail(s?.email);
          if (em) subsByEmail.set(em, s);
        }
        const failedLogs = logs.filter((l: any) =>
          l && l.status === 'failed' && (!targetNewsletterId || l.newsletterId === targetNewsletterId)
        );

        let newSentCount = 0;
        let stillFailedCount = 0;
        let skippedUnsubscribedCount = 0;

        for (const log of failedLogs) {
          const email = normalizeNewsletterEmail(log.recipientEmail);
          const elig = await isEligibleNewsletterRecipientWorker(env.DB, email, {
            suppressionMap: audience.suppressionMap,
            subsByEmail,
            liveCheck: true,
          });
          if (!elig.eligible) {
            skippedUnsubscribedCount++;
            continue;
          }

          const subj = log.subject || (body as any)?.subject || 'TonyGists Newsletter Update';
          const head = log.heading || (body as any)?.heading || subj;
          const msgBody = log.body || (body as any)?.body || 'Latest update from TonyGists Media and Technology Hub.';
          const htmlContent = generateNewsletterHtmlWorker({
            subject: subj,
            heading: head,
            body: msgBody,
            bannerUrl: preparedAssets.bannerUrl || log.bannerUrl || '',
            buttonLabel: (body as any)?.buttonLabel || '',
            buttonUrl: (body as any)?.buttonUrl || '',
            unsubscribeUrl: `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(email)}`,
            embeddedImages: hydratedImages,
            imagePosition: imgPosition,
            imageDeliveryMethod: deliveryMethod,
            useCidForEmail: deliveryMethod === 'embed' || deliveryMethod === 'both'
          });

          const sendResult = await sendEmailViaResendWorker(env, {
            to: email,
            subject: subj,
            html: htmlContent,
            text: msgBody,
            attachments: emailAttachments
          });

          const nowIso = new Date().toISOString();
          if (sendResult.success) {
            newSentCount++;
            await saveD1Doc(env.DB, 'newsletterLogs', log.id, {
              ...log,
              status: 'sent',
              resendMessageId: sendResult.messageId || null,
              error: null,
              retriedAt: nowIso,
              updatedAt: nowIso
            });
          } else {
            stillFailedCount++;
            await saveD1Doc(env.DB, 'newsletterLogs', log.id, {
              ...log,
              error: sendResult.error || 'Retry failed',
              retriedAt: nowIso,
              updatedAt: nowIso
            });
          }
        }

        return new Response(JSON.stringify({
          success: true,
          retriedCount: failedLogs.length,
          newSentCount,
          stillFailedCount,
          skippedUnsubscribedCount
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER TEST DISPATCH ENDPOINT (/api/newsletter/test)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/test' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const testEmail = normalizeNewsletterEmail((body as any)?.testEmail || 'tonygists@gmail.com');
        const subject = (body as any)?.subject || 'Test Newsletter';
        const heading = (body as any)?.heading || '';
        const emailBody = (body as any)?.body || 'This is a test broadcast email from TonyGists Media & Tech Hub.';
        const rawBannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';
        const rawImages = Array.isArray((body as any)?.emailImages) ? (body as any).emailImages : [];
        const deliveryMethod = String((body as any)?.imageDeliveryMethod || 'embed');
        const imgPosition = String((body as any)?.imagePosition || 'top');

        const testElig = await isEligibleNewsletterRecipientWorker(env.DB, testEmail);
        if (!testElig.eligible) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: true,
            blockedUnsubscribedEmails: testEmail ? [testEmail] : [],
            error: testElig.reason || BLOCKED_UNSUBSCRIBED_WARNING
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: rawBannerUrl,
          emailImages: rawImages,
          origin: url.origin
        });
        const { hydrated: hydratedImages, errors: hydrateErrors } = await hydrateEmailImagesWorker(
          env,
          preparedAssets.emailImages,
          deliveryMethod
        );

        const allAssetErrors = [...preparedAssets.errors, ...hydrateErrors];
        if (rawImages.length > 0 && (allAssetErrors.length > 0 || hydratedImages.length === 0)) {
          return new Response(JSON.stringify({
            success: false,
            error: allAssetErrors[0] || 'Email image attachment could not be prepared for delivery.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const emailAttachments = buildEmailAttachmentsWorker(hydratedImages, deliveryMethod);
        const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(testEmail)}&token=test_token`;

        const htmlContent = generateNewsletterHtmlWorker({
          subject: `[TEST] ${subject}`,
          heading,
          body: emailBody,
          bannerUrl: preparedAssets.bannerUrl,
          buttonLabel,
          buttonUrl,
          unsubscribeUrl,
          embeddedImages: hydratedImages,
          imagePosition: imgPosition,
          imageDeliveryMethod: deliveryMethod,
          useCidForEmail: deliveryMethod === 'embed' || deliveryMethod === 'both'
        });

        const extraAtts = await resolveGeneralAttachmentsWorker(env, Array.isArray((body as any)?.attachments) ? (body as any).attachments : []);
        const combinedTestAttachments = [...emailAttachments, ...extraAtts];

        const sendResult = await sendEmailViaResendWorker(env, {
          to: testEmail,
          subject: `[TEST] ${subject}`,
          html: htmlContent,
          text: stripHtmlToPlainText(emailBody) || subject,
          attachments: combinedTestAttachments
        });

        const logId = `test_log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const logEntry = {
          id: logId,
          recipientEmail: testEmail,
          subscriberId: testEmail,
          subject: `[TEST] ${subject}`,
          heading,
          body: emailBody,
          bannerUrl: preparedAssets.bannerUrl || null,
          attachmentCount: emailAttachments.length,
          imageDeliveryMethod: deliveryMethod,
          status: sendResult.success ? 'delivered' : 'failed',
          resendMessageId: sendResult.messageId || null,
          error: sendResult.error || null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('newsletterLogs', logId, JSON.stringify(logEntry), new Date().toISOString()).run();
          } catch (e) {}
        }

        if (sendResult.success) {
          return new Response(JSON.stringify({
            success: true,
            recipient: testEmail,
            provider: 'resend',
            messageId: sendResult.messageId,
            attachmentCount: emailAttachments.length,
            message: `Test email accepted by Resend (ID: ${sendResult.messageId}). Delivered to ${testEmail}${emailAttachments.length > 0 ? ` with ${emailAttachments.length} image attachment(s)` : ''}.`
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } else {
          return new Response(JSON.stringify({
            success: false,
            recipient: testEmail,
            provider: 'resend',
            error: sendResult.error || "Resend rejected the message."
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER PREVIEW ENDPOINT (/api/newsletter/preview)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/preview' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = (body as any)?.subject || 'Newsletter Preview';
        const heading = (body as any)?.heading || '';
        const emailBody = (body as any)?.body || '';
        const rawBannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';
        const rawImages = Array.isArray((body as any)?.emailImages) ? (body as any).emailImages : [];
        const deliveryMethod = String((body as any)?.imageDeliveryMethod || 'embed');
        const imgPosition = String((body as any)?.imagePosition || 'top');
        const theme: 'light' | 'dark' = (body as any)?.theme === 'dark' ? 'dark' : 'light';

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: rawBannerUrl,
          emailImages: rawImages,
          origin: url.origin
        });

        const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token`;

        const htmlContent = generateNewsletterHtmlWorker({
          subject,
          heading,
          body: emailBody,
          bannerUrl: preparedAssets.bannerUrl,
          buttonLabel,
          buttonUrl,
          unsubscribeUrl,
          embeddedImages: preparedAssets.emailImages,
          imagePosition: imgPosition,
          imageDeliveryMethod: deliveryMethod,
          useCidForEmail: false,
          theme
        });

        const rawAttachments = Array.isArray((body as any)?.attachments) ? (body as any).attachments : [];
        return new Response(JSON.stringify({
          success: true,
          html: htmlContent,
          bannerUrl: preparedAssets.bannerUrl,
          emailImages: preparedAssets.emailImages,
          warnings: preparedAssets.errors,
          attachmentsCount: rawAttachments.length,
          attachments: rawAttachments.filter(Boolean).map((a: any, i: number) => ({
            filename: String(a.filename || `attachment_${i + 1}`),
            contentType: String(a.contentType || a.mimeType || 'application/octet-stream'),
          })),
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER BROADCAST DISPATCH ENDPOINT (/api/newsletter/send)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/send' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = (body as any)?.subject;
        const emailBody = (body as any)?.body;
        const heading = (body as any)?.heading || subject;
        const rawBannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';
        const sendToMode = (body as any)?.sendToMode || 'entireAudience';
        const rawSpecificEmails = (body as any)?.specificRecipientEmails ?? (body as any)?.specificRecipientEmail ?? '';
        const allowDuplicate = Boolean((body as any)?.allowDuplicate);
        const category = (body as any)?.category || 'allUpdates';
        const rawImages = Array.isArray((body as any)?.emailImages) ? (body as any).emailImages : [];
        const deliveryMethod = String((body as any)?.imageDeliveryMethod || 'embed');
        const imgPosition = String((body as any)?.imagePosition || 'top');

        if (!subject || !emailBody) {
          return new Response(JSON.stringify({ success: false, error: "Missing required fields: subject and body." }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: rawBannerUrl,
          emailImages: rawImages,
          origin: url.origin
        });
        const { hydrated: hydratedImages, errors: hydrateErrors } = await hydrateEmailImagesWorker(
          env,
          preparedAssets.emailImages,
          deliveryMethod
        );
        const allAssetErrors = [...preparedAssets.errors, ...hydrateErrors];
        if (rawImages.length > 0 && (allAssetErrors.length > 0 || hydratedImages.length === 0)) {
          return new Response(JSON.stringify({
            success: false,
            error: allAssetErrors[0] || 'Uploaded newsletter images could not be prepared for email delivery.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const extraAtts = await resolveGeneralAttachmentsWorker(env, Array.isArray((body as any)?.attachments) ? (body as any).attachments : []);
        const emailAttachments = [...buildEmailAttachmentsWorker(hydratedImages, deliveryMethod), ...extraAtts];

        let recipients: string[] = [];
        const audience = await getEligibleSubscribersWorker(env.DB, category);
        const suppressionMap = audience.suppressionMap;
        const subsByEmail = new Map<string, any>();
        for (const s of audience.allReconciled) {
          const em = normalizeNewsletterEmail(s?.email);
          if (em) subsByEmail.set(em, s);
        }
        const combinedSuppressionSet = buildCombinedSuppressionSet(suppressionMap, audience.allReconciled);
        let parsedSpecific: ReturnType<typeof parseSpecificEmailList> | null = null;
        let totalCandidatesCount = audience.totalCandidatesCount;
        let unsubscribedExcludedCount = audience.unsubscribedExcludedCount;
        let blockedUnsubscribedEmails: string[] = [...audience.blockedUnsubscribedEmails];

        if (sendToMode === 'specificEmail') {
          parsedSpecific = parseSpecificEmailList(rawSpecificEmails, combinedSuppressionSet);
          totalCandidatesCount = parsedSpecific.valid.length;
          unsubscribedExcludedCount = parsedSpecific.suppressed.length;
          blockedUnsubscribedEmails = [...parsedSpecific.suppressed];

          if (parsedSpecific.eligible.length === 0) {
            const hasBlocked = parsedSpecific.suppressed.length > 0;
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: hasBlocked,
              blockedUnsubscribedEmails,
              unsubscribedExcludedCount,
              error: hasBlocked && parsedSpecific.invalid.length === 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : (hasBlocked
                    ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsedSpecific.suppressed.join(', ')})`
                    : 'Please enter at least one valid, non-suppressed recipient email address.'),
              validation: parsedSpecific
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          recipients = parsedSpecific.eligible;
        } else if (sendToMode === 'education') {
          const eduResult = filterEducationSubscribers(audience.allReconciled, {
            suppressionMap,
            category,
            excludedEmails: Array.isArray((body as any)?.excludedEducationEmails) ? (body as any).excludedEducationEmails : undefined,
            selectedEmails: Array.isArray((body as any)?.selectedEducationEmails) ? (body as any).selectedEducationEmails : undefined,
          });
          totalCandidatesCount = eduResult.totalMatchedCandidates;
          unsubscribedExcludedCount = eduResult.unsubscribedExcludedCount;
          blockedUnsubscribedEmails = [...eduResult.excludedUnsubscribedEmails];
          recipients = eduResult.emails;
        } else {
          recipients = audience.eligible
            .map((s: any) => normalizeNewsletterEmail(s.email))
            .filter((e: string) => isValidEmailStrict(e) && !combinedSuppressionSet.has(e));
        }

        if (!allowDuplicate) {
          const recentSent = await getAllD1CollectionDocs(env.DB, 'sentNewsletters');
          const dup = recentSent.find((s: any) => {
            if (!s || s.subject !== subject || String(s.body || '') !== String(emailBody)) return false;
            const ageMs = Date.now() - new Date(s.sentAt || s.createdAt || 0).getTime();
            return ageMs >= 0 && ageMs < 120000;
          });
          if (dup) {
            return new Response(JSON.stringify({
              success: false,
              duplicatePrevented: true,
              error: 'A newsletter with the exact same subject and content was just dispatched. Wait 2 minutes or confirm resending.'
            }), {
              status: 409,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        }

        if (recipients.length === 0) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: unsubscribedExcludedCount > 0,
            blockedUnsubscribedEmails,
            totalCandidatesCount,
            eligibleCount: 0,
            unsubscribedExcludedCount,
            error: unsubscribedExcludedCount > 0
              ? BLOCKED_UNSUBSCRIBED_WARNING
              : 'No eligible active subscribers found for this newsletter.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const newsletterId = `nl_${Date.now()}`;
        let sentCount = 0;
        let failedCount = 0;
        let firstError: string | null = null;

        for (const recipient of recipients) {
          const liveElig = await isEligibleNewsletterRecipientWorker(env.DB, recipient, {
            suppressionMap,
            subsByEmail,
            liveCheck: true,
          });
          if (!liveElig.eligible) {
            console.warn(`[Newsletter Campaign] Unsubscribed/suppressed recipient blocked immediately before delivery: ${recipient}`);
            unsubscribedExcludedCount++;
            if (!blockedUnsubscribedEmails.includes(recipient)) {
              blockedUnsubscribedEmails.push(recipient);
            }
            continue;
          }
          const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(recipient)}&token=nl_token`;
          const htmlContent = generateNewsletterHtmlWorker({
            subject,
            heading,
            body: emailBody,
            bannerUrl: preparedAssets.bannerUrl,
            buttonLabel,
            buttonUrl,
            unsubscribeUrl,
            embeddedImages: hydratedImages,
            imagePosition: imgPosition,
            imageDeliveryMethod: deliveryMethod,
            useCidForEmail: deliveryMethod === 'embed' || deliveryMethod === 'both'
          });

          const sendResult = await sendEmailViaResendWorker(env, {
            to: recipient,
            subject,
            html: htmlContent,
            text: stripHtmlToPlainText(emailBody) || subject,
            attachments: emailAttachments
          });

          const logId = `log_${newsletterId}_${recipient.replace(/[^a-zA-Z0-9]/g, '_')}`;
          const logEntry = {
            id: logId,
            newsletterId,
            recipientEmail: recipient,
            subscriberId: recipient,
            subject,
            heading,
            body: emailBody,
            status: sendResult.success ? 'sent' : 'failed',
            resendMessageId: sendResult.messageId || null,
            error: sendResult.error || null,
            sentAt: new Date().toISOString()
          };

          if (env.DB && env.DB.prepare) {
            try {
              await env.DB.prepare(`
                INSERT INTO documents (collection, id, data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
              `).bind('newsletterLogs', logId, JSON.stringify(logEntry), new Date().toISOString()).run();
            } catch (e) {}
          }

          if (sendResult.success) {
            sentCount++;
          } else {
            failedCount++;
            if (!firstError) firstError = sendResult.error || 'Failed to dispatch';
          }
        }

        const sentRecord = {
          id: newsletterId,
          subject,
          heading,
          body: emailBody,
          sender: parseSenderStringWorker(resolveSenderAddressWorker(env)).name || DEFAULT_NEWSLETTER_SENDER_NAME_WORKER,
          fromEmail: parseSenderStringWorker(resolveSenderAddressWorker(env)).email || DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER,
          bannerUrl: preparedAssets.bannerUrl,
          emailImages: preparedAssets.emailImages,
          imageDeliveryMethod: deliveryMethod,
          imagePosition: imgPosition,
          recipientCount: sentCount + failedCount,
          totalCandidatesCount: Math.max(totalCandidatesCount, recipients.length + unsubscribedExcludedCount),
          eligibleCount: sentCount + failedCount,
          unsubscribedExcludedCount,
          sentCount,
          failedCount,
          status: sentCount > 0 ? 'Sent' : 'Failed',
          sentAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        };

        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('sentNewsletters', newsletterId, JSON.stringify(sentRecord), new Date().toISOString()).run();
          } catch (e) {}
        }

        const anySentOrFailed = sentCount > 0 || failedCount > 0;
        if (!anySentOrFailed && unsubscribedExcludedCount > 0) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: true,
            blockedUnsubscribedEmails,
            unsubscribedExcludedCount,
            sentCount: 0,
            failedCount: 0,
            eligibleCount: 0,
            totalCandidatesCount: Math.max(totalCandidatesCount, unsubscribedExcludedCount),
            error: BLOCKED_UNSUBSCRIBED_WARNING
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({
          success: sentCount > 0 || (recipients.length === 1 && sentCount === 1),
          sentCount,
          failedCount,
          totalCandidatesCount: Math.max(totalCandidatesCount, recipients.length + unsubscribedExcludedCount),
          eligibleCount: sentCount + failedCount,
          unsubscribedExcludedCount,
          blockedUnsubscribedEmails,
          warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
          recipientEmail: sendToMode === 'specificEmail' ? recipients[0] : undefined,
          recipients: sendToMode === 'specificEmail' ? recipients : undefined,
          validation: parsedSpecific || undefined,
          newsletterId,
          attachmentCount: emailAttachments.length,
          error: firstError,
          message: sentCount > 0 
            ? `Newsletter dispatched successfully to ${sentCount} recipient(s)${unsubscribedExcludedCount > 0 ? ` (${unsubscribedExcludedCount} unsubscribed/suppressed excluded)` : ''}${emailAttachments.length > 0 ? ` with ${emailAttachments.length} image attachment(s)` : ''}.` 
            : `Failed to dispatch newsletter. ${firstError || ''}`
        }), {
          status: sentCount > 0 ? 200 : 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER SENT HISTORY & DRAFTS ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/sent' && method === 'GET') {
      try {
        const sent = await getAllD1CollectionDocs(env.DB, 'sentNewsletters');
        return new Response(JSON.stringify({ success: true, count: sent.length, records: sent }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, count: 0, records: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/drafts' && method === 'GET') {
      try {
        const drafts = await getAllD1CollectionDocs(env.DB, 'newsletter_drafts');
        return new Response(JSON.stringify({ success: true, drafts }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, drafts: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/drafts' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const draftId = (body as any)?.id || `draft_${Date.now()}`;
        const draftRecord = { ...body, id: draftId, updatedAt: new Date().toISOString() };
        if (env.DB && env.DB.prepare) {
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('newsletter_drafts', draftId, JSON.stringify(draftRecord), new Date().toISOString()).run();
        }
        return new Response(JSON.stringify({ success: true, draft: draftRecord }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // SCHEDULED NEWSLETTERS, ANALYTICS & SUBSCRIBER IMPORT ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/scheduled' && method === 'GET') {
      try {
        const [campaigns, drafts, sentNewsletters, logs, { allReconciled: subscribers }, broadcasts] = await Promise.all([
          getAllD1CollectionDocs(env.DB, 'scheduledNewsletters'),
          getAllD1CollectionDocs(env.DB, 'newsletter_drafts'),
          getAllD1CollectionDocs(env.DB, 'sentNewsletters'),
          getAllD1CollectionDocs(env.DB, 'newsletterLogs'),
          getEligibleSubscribersWorker(env.DB, 'allUpdates'),
          getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts'),
        ]);
        campaigns.sort((a: any, b: any) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
        broadcasts.forEach((b: any) => recomputeBroadcastCountersWorker(b));
        const analytics = computeNewsletterAnalyticsSummary({
          scheduledNewsletters: campaigns,
          broadcasts,
          sentNewsletters,
          logs,
          subscribers,
        });
        return new Response(JSON.stringify({
          success: true,
          campaigns,
          drafts,
          analytics,
          timezoneDefault: DEFAULT_NEWSLETTER_TIMEZONE,
        }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/scheduled' && method === 'POST') {
      try {
        const bodyData: any = await request.json().catch(() => ({}));
        const cleanSubject = String(bodyData.subject || '').trim();
        const cleanBody = sanitizeNewsletterRichHtml(String(bodyData.body || '').trim());
        const saveAsDraft = Boolean(bodyData.saveAsDraft);
        const scheduleMode = bodyData.scheduleMode === 'immediate' ? 'immediate' : 'scheduled';

        if (!saveAsDraft && (!cleanSubject || !cleanBody)) {
          return new Response(JSON.stringify({ success: false, error: 'Subject and newsletter content are required.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const tz = normalizeTimezone(bodyData.timezone);
        const recurrence: NewsletterRecurrence =
          bodyData.recurrence === 'daily' || bodyData.recurrence === 'weekly' || bodyData.recurrence === 'monthly'
            ? bodyData.recurrence
            : 'none';
        const nowIso = new Date().toISOString();
        let scheduledForUtc: string | null = null;
        let nextRunAtUtc: string | null = null;
        let status = 'draft';

        if (!saveAsDraft && scheduleMode === 'scheduled') {
          if (!bodyData.scheduledDate || !bodyData.scheduledTime) {
            return new Response(JSON.stringify({ success: false, error: 'Scheduled date and time are required.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const utcIso = zonedDateTimeToUtcIso(String(bodyData.scheduledDate), String(bodyData.scheduledTime), tz);
          if (!utcIso) {
            return new Response(JSON.stringify({ success: false, error: 'Invalid date, time, or timezone selection.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          if (Date.parse(utcIso) <= Date.now() - 30_000) {
            return new Response(JSON.stringify({ success: false, error: 'Scheduled delivery time must be in the future.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          scheduledForUtc = utcIso;
          nextRunAtUtc = utcIso;
          status = 'scheduled';
        } else if (!saveAsDraft && scheduleMode === 'immediate') {
          scheduledForUtc = nowIso;
          nextRunAtUtc = nowIso;
          status = 'scheduled';
        }

        const category = String(bodyData.category || 'allUpdates');
        const sendToMode =
          bodyData.sendToMode === 'specificEmail'
            ? 'specificEmail'
            : bodyData.sendToMode === 'education'
              ? 'education'
              : 'entireAudience';
        const specificRecipientEmail = String(bodyData.specificRecipientEmail || '');
        const audience = await getEligibleSubscribersWorker(env.DB, category);
        const combinedSuppressionSet = buildCombinedSuppressionSet(audience.suppressionMap, audience.allReconciled);
        let recipientEstimate = 0;
        let blockedUnsubscribedEmails: string[] = [];
        let unsubscribedExcludedCount = 0;

        if (sendToMode === 'specificEmail') {
          const parsed = parseSpecificEmailList(specificRecipientEmail, combinedSuppressionSet);
          recipientEstimate = parsed.eligible.length;
          blockedUnsubscribedEmails = [...parsed.suppressed];
          unsubscribedExcludedCount = parsed.suppressed.length;
          if (!saveAsDraft && recipientEstimate === 0) {
            const hasBlocked = parsed.suppressed.length > 0;
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: hasBlocked,
              blockedUnsubscribedEmails,
              unsubscribedExcludedCount,
              error: hasBlocked && parsed.invalid.length === 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : (hasBlocked ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsed.suppressed.join(', ')})` : 'Please enter at least one valid, non-suppressed recipient email address.')
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        } else if (sendToMode === 'education') {
          const edu = filterEducationSubscribers(audience.allReconciled, {
            suppressionMap: audience.suppressionMap,
            category,
            excludedEmails: Array.isArray(bodyData.excludedEducationEmails) ? bodyData.excludedEducationEmails : undefined,
            selectedEmails: Array.isArray(bodyData.selectedEducationEmails) ? bodyData.selectedEducationEmails : undefined,
          });
          recipientEstimate = edu.eligibleCount;
          blockedUnsubscribedEmails = [...edu.excludedUnsubscribedEmails];
          unsubscribedExcludedCount = edu.unsubscribedExcludedCount;
          if (!saveAsDraft && recipientEstimate === 0) {
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: unsubscribedExcludedCount > 0,
              blockedUnsubscribedEmails,
              unsubscribedExcludedCount,
              error: unsubscribedExcludedCount > 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : 'No eligible active education subscribers found.'
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        } else {
          recipientEstimate = audience.eligible.length;
          blockedUnsubscribedEmails = [...audience.blockedUnsubscribedEmails];
          unsubscribedExcludedCount = audience.unsubscribedExcludedCount;
          if (!saveAsDraft && recipientEstimate === 0) {
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: unsubscribedExcludedCount > 0,
              blockedUnsubscribedEmails,
              unsubscribedExcludedCount,
              error: unsubscribedExcludedCount > 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : 'No active eligible subscribers match the selected audience group.'
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        }

        const batchSize = Math.max(0, Number(bodyData.batchSize || 0));
        const batchIntervalMinutes = Math.max(0, Number(bodyData.batchIntervalMinutes || 0));
        const maxRetries = Math.max(0, Math.min(5, Number(bodyData.maxRetries ?? 3)));
        const startSerial = bodyData.startSerial ? Number(bodyData.startSerial) : undefined;
        const endSerial = bodyData.endSerial ? Number(bodyData.endSerial) : undefined;
        const totalBatches = batchSize > 0 ? computeBatchDistributionPlan(recipientEstimate, batchSize, startSerial, endSerial).totalBatches : 1;

        const id = `nlcamp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const record: any = {
          id,
          title: String(bodyData.title || cleanSubject || 'Untitled Newsletter').trim(),
          subject: cleanSubject,
          heading: String(bodyData.heading || '').trim() || undefined,
          body: cleanBody,
          sender: parseSenderStringWorker(resolveSenderAddressWorker(env)).name || DEFAULT_NEWSLETTER_SENDER_NAME_WORKER,
          fromEmail: parseSenderStringWorker(resolveSenderAddressWorker(env)).email || DEFAULT_NEWSLETTER_SENDER_EMAIL_WORKER,
          replyTo: (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim(),
          category,
          sendToMode,
          specificRecipientEmail,
          bannerUrl: bodyData.bannerUrl || null,
          buttonLabel: bodyData.buttonLabel || null,
          buttonUrl: bodyData.buttonUrl || null,
          emailImages: Array.isArray(bodyData.emailImages) ? bodyData.emailImages : [],
          attachments: Array.isArray(bodyData.attachments) ? bodyData.attachments : [],
          imageDeliveryMethod: bodyData.imageDeliveryMethod || 'embed',
          imagePosition: bodyData.imagePosition || 'top',
          scheduleMode,
          scheduledDate: String(bodyData.scheduledDate || ''),
          scheduledTime: String(bodyData.scheduledTime || ''),
          timezone: tz,
          scheduledForUtc,
          nextRunAtUtc,
          recurrence,
          batchSize,
          batchIntervalMinutes,
          totalBatches,
          currentBatch: 0,
          startSerial,
          endSerial,
          status,
          retryCount: 0,
          maxRetries,
          dispatchedRunKeys: [],
          recipientCountEstimate: recipientEstimate,
          unsubscribedExcludedCount,
          stats: { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
          history: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: workerAdminAuth?.actor || 'admin',
        };

        await saveD1Doc(env.DB, 'scheduledNewsletters', id, record);

        if (!saveAsDraft && scheduleMode === 'immediate') {
          const launch = await launchScheduledCampaignWorker(env, record, {
            origin: url.origin,
            runKey: `${id}::immediate::${nowIso}`,
            ctx,
          });
          return new Response(JSON.stringify({
            success: launch.started,
            campaign: record,
            broadcast: launch.broadcast,
            blockedUnsubscribed: launch.blockedUnsubscribed,
            blockedUnsubscribedEmails,
            unsubscribedExcludedCount,
            warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
            error: launch.started ? undefined : launch.error,
            message: launch.started
              ? `Newsletter queued for immediate delivery to ${recipientEstimate} recipients.`
              : (launch.error || 'Failed to initiate immediate newsletter broadcast.'),
          }), {
            status: launch.started ? 200 : 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({
          success: true,
          campaign: record,
          message: saveAsDraft
            ? 'Newsletter saved as draft.'
            : `Newsletter scheduled for ${record.scheduledDate} ${record.scheduledTime} (${tz}).`,
        }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/scheduled/tick' && method === 'POST') {
      try {
        const result = await processDueScheduledNewslettersWorker(env, ctx);
        return new Response(JSON.stringify({ success: true, ...result }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/scheduled/') && method === 'PUT') {
      try {
        const id = decodeURIComponent(path.replace('/api/newsletter/scheduled/', '').trim());
        const existing = await getD1Doc(env.DB, 'scheduledNewsletters', id);
        if (!existing) {
          return new Response(JSON.stringify({ success: false, error: 'Newsletter campaign not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (existing.status === 'sending') {
          return new Response(JSON.stringify({ success: false, error: 'Cannot edit while newsletter is actively sending.' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const bodyData: any = await request.json().catch(() => ({}));
        const tz = normalizeTimezone(bodyData.timezone ?? existing.timezone);
        const nextDate = bodyData.scheduledDate !== undefined ? String(bodyData.scheduledDate) : existing.scheduledDate;
        const nextTime = bodyData.scheduledTime !== undefined ? String(bodyData.scheduledTime) : existing.scheduledTime;
        const nextMode = bodyData.scheduleMode || existing.scheduleMode || 'scheduled';
        const nextRecurrence: NewsletterRecurrence =
          bodyData.recurrence === 'daily' || bodyData.recurrence === 'weekly' || bodyData.recurrence === 'monthly' || bodyData.recurrence === 'none'
            ? bodyData.recurrence
            : (existing.recurrence || 'none');

        let scheduledForUtc = existing.scheduledForUtc || null;
        let nextRunAtUtc = existing.nextRunAtUtc || null;
        let status = bodyData.saveAsDraft ? 'draft' : (bodyData.status || existing.status);

        if (!bodyData.saveAsDraft && nextMode === 'scheduled' && nextDate && nextTime) {
          const utcIso = zonedDateTimeToUtcIso(nextDate, nextTime, tz);
          if (!utcIso) {
            return new Response(JSON.stringify({ success: false, error: 'Invalid rescheduled date, time, or timezone.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          if ((status === 'scheduled' || bodyData.reschedule) && Date.parse(utcIso) <= Date.now() - 30_000) {
            return new Response(JSON.stringify({ success: false, error: 'Rescheduled delivery time must be in the future.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          scheduledForUtc = utcIso;
          nextRunAtUtc = utcIso;
          if (bodyData.reschedule || status === 'draft' || status === 'cancelled' || status === 'failed' || status === 'paused') {
            if (!bodyData.keepStatus) status = 'scheduled';
          }
        }

        const nextBatchSize = bodyData.batchSize !== undefined ? Math.max(0, Number(bodyData.batchSize)) : Number(existing.batchSize || 0);
        const nextInterval = bodyData.batchIntervalMinutes !== undefined ? Math.max(0, Number(bodyData.batchIntervalMinutes)) : Number(existing.batchIntervalMinutes || 0);
        const nextMaxRetries = bodyData.maxRetries !== undefined ? Math.max(0, Math.min(5, Number(bodyData.maxRetries))) : Number(existing.maxRetries ?? 3);

        const rawNextSendToMode = bodyData.sendToMode ?? existing.sendToMode;
        const nextSendToMode =
          rawNextSendToMode === 'specificEmail'
            ? 'specificEmail'
            : rawNextSendToMode === 'education'
              ? 'education'
              : 'entireAudience';
        const nextSpecificEmail = bodyData.specificRecipientEmail ?? existing.specificRecipientEmail ?? '';
        if (!bodyData.saveAsDraft && nextSendToMode === 'specificEmail') {
          const audience = await getEligibleSubscribersWorker(env.DB, bodyData.category ?? existing.category ?? 'allUpdates');
          const combinedSet = buildCombinedSuppressionSet(audience.suppressionMap, audience.allReconciled);
          const parsed = parseSpecificEmailList(nextSpecificEmail, combinedSet);
          if (parsed.eligible.length === 0) {
            const hasBlocked = parsed.suppressed.length > 0;
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: hasBlocked,
              blockedUnsubscribedEmails: parsed.suppressed,
              error: hasBlocked && parsed.invalid.length === 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : (hasBlocked ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsed.suppressed.join(', ')})` : 'Please enter at least one valid, non-suppressed recipient email address.')
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        }

        const updated = {
          ...existing,
          title: bodyData.title !== undefined ? String(bodyData.title).trim() : (existing.title || existing.subject),
          subject: bodyData.subject !== undefined ? String(bodyData.subject).trim() : existing.subject,
          heading: bodyData.heading !== undefined ? String(bodyData.heading).trim() : existing.heading,
          body: bodyData.body !== undefined ? sanitizeNewsletterRichHtml(String(bodyData.body).trim()) : existing.body,
          category: bodyData.category ?? existing.category ?? 'allUpdates',
          sendToMode: nextSendToMode,
          specificRecipientEmail: nextSpecificEmail,
          bannerUrl: bodyData.bannerUrl !== undefined ? bodyData.bannerUrl : existing.bannerUrl,
          buttonLabel: bodyData.buttonLabel !== undefined ? bodyData.buttonLabel : existing.buttonLabel,
          buttonUrl: bodyData.buttonUrl !== undefined ? bodyData.buttonUrl : existing.buttonUrl,
          emailImages: Array.isArray(bodyData.emailImages) ? bodyData.emailImages : (existing.emailImages || []),
          attachments: Array.isArray(bodyData.attachments) ? bodyData.attachments : (existing.attachments || []),
          imageDeliveryMethod: bodyData.imageDeliveryMethod || existing.imageDeliveryMethod || 'embed',
          imagePosition: bodyData.imagePosition || existing.imagePosition || 'top',
          scheduleMode: nextMode,
          scheduledDate: nextDate,
          scheduledTime: nextTime,
          timezone: tz,
          scheduledForUtc,
          nextRunAtUtc: status === 'draft' || status === 'cancelled' ? null : nextRunAtUtc,
          recurrence: nextRecurrence,
          batchSize: nextBatchSize,
          batchIntervalMinutes: nextInterval,
          maxRetries: nextMaxRetries,
          startSerial: bodyData.startSerial !== undefined ? bodyData.startSerial : existing.startSerial,
          endSerial: bodyData.endSerial !== undefined ? bodyData.endSerial : existing.endSerial,
          status,
          retryCount: 0,
          nextRetryAtUtc: null,
          lastError: null,
          updatedAt: new Date().toISOString(),
        };
        await saveD1Doc(env.DB, 'scheduledNewsletters', id, updated);
        return new Response(JSON.stringify({ success: true, campaign: updated, message: 'Scheduled newsletter updated.' }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/scheduled/') && method === 'POST') {
      try {
        const rest = path.replace('/api/newsletter/scheduled/', '');
        const [rawId, action] = rest.split('/');
        const id = decodeURIComponent(rawId || '');
        const campaign = await getD1Doc(env.DB, 'scheduledNewsletters', id);
        if (!campaign) {
          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'pause') {
          if (campaign.status === 'sending' && campaign.lastRunBroadcastId) {
            const bJob = await getD1Doc(env.DB, 'newsletterBroadcasts', campaign.lastRunBroadcastId);
            if (bJob) {
              bJob.status = 'Paused';
              bJob.chunkState = 'paused';
              await saveD1Doc(env.DB, 'newsletterBroadcasts', bJob.id, bJob);
            }
          }
          campaign.status = 'paused';
          campaign.updatedAt = new Date().toISOString();
          await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
          return new Response(JSON.stringify({ success: true, campaign, message: 'Scheduled campaign paused.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'resume') {
          const nowMs = Date.now();
          let nextUtc = campaign.nextRunAtUtc || campaign.scheduledForUtc || null;
          if (!nextUtc && campaign.scheduledDate && campaign.scheduledTime) {
            nextUtc = zonedDateTimeToUtcIso(campaign.scheduledDate, campaign.scheduledTime, campaign.timezone);
          }
          if (nextUtc && Date.parse(nextUtc) <= nowMs && campaign.recurrence && campaign.recurrence !== 'none') {
            const adv = computeNextRecurrenceRunUtc({
              scheduledDate: campaign.scheduledDate,
              scheduledTime: campaign.scheduledTime,
              timezone: campaign.timezone,
              recurrence: campaign.recurrence,
              nowMs,
            });
            if (adv.nextRunAtUtc) {
              nextUtc = adv.nextRunAtUtc;
              campaign.scheduledDate = adv.nextDateStr;
              campaign.scheduledTime = adv.nextTimeStr;
            }
          }
          if (!nextUtc || Date.parse(nextUtc) <= nowMs) {
            const soonUtc = new Date(nowMs + 60_000).toISOString();
            const parts = utcIsoToZonedParts(soonUtc, campaign.timezone);
            nextUtc = soonUtc;
            campaign.scheduledDate = parts.dateStr;
            campaign.scheduledTime = parts.timeStr;
          }
          campaign.scheduledForUtc = nextUtc;
          campaign.nextRunAtUtc = nextUtc;
          campaign.status = 'scheduled';
          campaign.updatedAt = new Date().toISOString();
          await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
          return new Response(JSON.stringify({ success: true, campaign, message: 'Scheduled campaign resumed.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'cancel') {
          campaign.status = 'cancelled';
          campaign.nextRunAtUtc = null;
          campaign.updatedAt = new Date().toISOString();
          await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
          return new Response(JSON.stringify({ success: true, campaign, message: 'Scheduled campaign cancelled.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'duplicate') {
          const nowIso = new Date().toISOString();
          const cloneId = `nlcamp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const clone = {
            ...campaign,
            id: cloneId,
            title: `${campaign.title || campaign.subject || 'Newsletter'} (Copy)`,
            subject: campaign.subject ? `${campaign.subject} (Copy)` : '',
            status: 'draft',
            nextRunAtUtc: null,
            lastRunAt: null,
            lastRunBroadcastId: null,
            lastRunStatus: null,
            lastError: null,
            runCount: 0,
            retryCount: 0,
            nextRetryAtUtc: null,
            dispatchedRunKeys: [],
            stats: { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
            history: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await saveD1Doc(env.DB, 'scheduledNewsletters', cloneId, clone);
          return new Response(JSON.stringify({ success: true, campaign: clone, message: 'Newsletter duplicated as draft.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'send-now') {
          if (campaign.status === 'sending') {
            return new Response(JSON.stringify({ success: false, error: 'Campaign is already sending.' }), {
              status: 409,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const launch = await launchScheduledCampaignWorker(env, campaign, {
            origin: url.origin,
            runKey: `${campaign.id}::manual_${Date.now()}`,
            ctx,
          });
          if (!launch.started) {
            return new Response(JSON.stringify({ success: false, error: launch.error || 'Failed to launch campaign.', campaign }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          return new Response(JSON.stringify({
            success: true,
            campaign,
            broadcast: launch.broadcast,
            message: `Newsletter dispatch started for ${launch.broadcast?.totalRecipients || campaign.recipientCountEstimate || 0} recipients.`,
          }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
        }

        if (action === 'retry-failed') {
          if (campaign.linkedBatchPlanId) {
            const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', campaign.linkedBatchPlanId);
            if (plan) {
              const r = await retryFailedPlanWorker(env, plan, url.origin, ctx);
              campaign.status = 'sending';
              campaign.updatedAt = new Date().toISOString();
              await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
              return new Response(JSON.stringify({
                success: true,
                campaign,
                message: r.retriedCount > 0
                  ? `Retrying ${r.retriedCount} failed recipients across campaign batches.`
                  : 'No failed recipients found to retry.'
              }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
            }
          }
          if (campaign.lastRunBroadcastId) {
            const job = await getD1Doc(env.DB, 'newsletterBroadcasts', campaign.lastRunBroadcastId);
            if (job && Array.isArray(job.recipients)) {
              const failedRecs = job.recipients.filter((r: any) => r.status === 'Failed' || r.status === 'Bounced');
              if (failedRecs.length === 0) {
                return new Response(JSON.stringify({ success: true, campaign, message: 'No failed recipients found to retry.' }), {
                  headers: { 'Content-Type': 'application/json', ...corsHeaders }
                });
              }
              const suppressionMap = await getD1SuppressionMap(env.DB);
              const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
              const subsByEmail = new Map<string, any>();
              for (const s of reconciledSubs) {
                const em = normalizeNewsletterEmail(s?.email);
                if (em) subsByEmail.set(em, s);
              }
              const nowIso = new Date().toISOString();
              let queuedForRetry = 0;
              for (const r of failedRecs) {
                const elig = await isEligibleNewsletterRecipientWorker(env.DB, r.email, {
                  suppressionMap,
                  subsByEmail,
                  liveCheck: true,
                });
                if (!elig.eligible) {
                  r.status = 'Suppressed';
                  r.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
                  r.updatedAt = nowIso;
                  continue;
                }
                r.status = 'Queued';
                r.updatedAt = nowIso;
                delete r.lastError;
                queuedForRetry++;
              }
              recomputeBroadcastCountersWorker(job);
              if (queuedForRetry === 0) {
                await saveD1Doc(env.DB, 'newsletterBroadcasts', job.id, job);
                return new Response(JSON.stringify({
                  success: true,
                  campaign,
                  broadcast: job,
                  message: 'All previously failed recipients are now unsubscribed or suppressed and were excluded.'
                }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
              }
              const newLeaseId = `bcast_retry_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
              job.status = 'Sending';
              job.chunkState = 'running';
              job.chunkLeaseId = newLeaseId;
              job.chunkStartedAt = nowIso;
              job.completionTime = undefined;
              job.lastUpdatedAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterBroadcasts', job.id, job);
              campaign.status = 'sending';
              campaign.updatedAt = nowIso;
              await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
              const task = runWorkerBroadcastTask(env, job.id, { retryOnlyFailed: true, expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
              if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
              else task.catch(() => {});
              return new Response(JSON.stringify({
                success: true,
                campaign,
                broadcast: job,
                message: `Retrying ${failedRecs.length} failed recipients without resending delivered emails.`
              }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
            }
          }
          if (Array.isArray(campaign.failedEmails) && campaign.failedEmails.length > 0) {
            const suppressionMap = await getD1SuppressionMap(env.DB);
            const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
            const subsByEmail = new Map<string, any>();
            for (const s of reconciledSubs) {
              const em = normalizeNewsletterEmail(s?.email);
              if (em) subsByEmail.set(em, s);
            }
            const eligibleToRetry: string[] = [];
            let excludedCount = 0;
            for (const rawEmail of campaign.failedEmails) {
              const clean = normalizeNewsletterEmail(rawEmail);
              const elig = await isEligibleNewsletterRecipientWorker(env.DB, clean, {
                suppressionMap,
                subsByEmail,
                liveCheck: true,
              });
              if (elig.eligible) {
                eligibleToRetry.push(clean);
              } else {
                excludedCount++;
              }
            }
            if (eligibleToRetry.length === 0) {
              campaign.status = 'completed_with_errors';
              campaign.updatedAt = new Date().toISOString();
              await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
              return new Response(JSON.stringify({
                success: true,
                campaign,
                retriedCount: 0,
                excludedUnsubscribedCount: excludedCount,
                message: 'All previously failed recipients are now unsubscribed or suppressed and were excluded.'
              }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
            }
            let newlySent = 0;
            for (const to of eligibleToRetry) {
              try {
                const res = await fetch('https://api.resend.com/emails', {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${env.RESEND_API_KEY}`,
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({
                    from: `${campaign.senderName || env.NEWSLETTER_FROM_NAME || 'TonyGists'} <${campaign.fromEmail || env.NEWSLETTER_FROM_EMAIL || 'newsletter@tonygists.name.ng'}>`,
                    to,
                    subject: campaign.subject,
                    html: campaign.body
                  })
                });
                if (res.ok) newlySent++;
              } catch {}
            }
            campaign.status = newlySent > 0 ? 'sent' : 'failed';
            campaign.updatedAt = new Date().toISOString();
            await saveD1Doc(env.DB, 'scheduledNewsletters', id, campaign);
            return new Response(JSON.stringify({
              success: true,
              campaign,
              retriedCount: eligibleToRetry.length,
              sentCount: newlySent,
              excludedUnsubscribedCount: excludedCount,
              message: `Retrying ${eligibleToRetry.length} failed recipients without resending delivered emails.${excludedCount > 0 ? ` Excluded ${excludedCount} unsubscribed address(es).` : ''}`
            }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
          }
          return new Response(JSON.stringify({ success: false, error: 'No prior broadcast failures found for this campaign.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/scheduled/') && method === 'DELETE') {
      try {
        const id = decodeURIComponent(path.replace('/api/newsletter/scheduled/', '').trim());
        await env.DB.prepare(`DELETE FROM documents WHERE collection = 'scheduledNewsletters' AND id = ?`).bind(id).run();
        return new Response(JSON.stringify({ success: true, message: 'Newsletter deleted.' }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/analytics' && method === 'GET') {
      try {
        const [campaigns, sentNewsletters, logs, { allReconciled: subscribers }, broadcasts] = await Promise.all([
          getAllD1CollectionDocs(env.DB, 'scheduledNewsletters'),
          getAllD1CollectionDocs(env.DB, 'sentNewsletters'),
          getAllD1CollectionDocs(env.DB, 'newsletterLogs'),
          getEligibleSubscribersWorker(env.DB, 'allUpdates'),
          getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts'),
        ]);
        broadcasts.forEach((b: any) => recomputeBroadcastCountersWorker(b));
        const summary = computeNewsletterAnalyticsSummary({
          scheduledNewsletters: campaigns,
          broadcasts,
          sentNewsletters,
          logs,
          subscribers,
        });
        return new Response(JSON.stringify({
          success: true,
          summary,
          campaigns: campaigns.map((c: any) => ({
            id: c.id,
            title: c.title,
            subject: c.subject,
            status: c.status,
            recurrence: c.recurrence,
            scheduledForUtc: c.scheduledForUtc,
            lastRunAt: c.lastRunAt,
            stats: c.stats || { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
          })),
        }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/subscribers/import' && method === 'POST') {
      try {
        const bodyData: any = await request.json().catch(() => ({}));
        const rawEntries: any[] = Array.isArray(bodyData?.subscribers) ? bodyData.subscribers : [];
        const rawCsvText: string = typeof bodyData?.csvText === 'string' ? bodyData.csvText : '';
        const defaultCategory: string = String(bodyData?.category || 'allUpdates');

        const candidateList: Array<{ email: string; name?: string; preferences?: Record<string, boolean> }> = [];
        for (const item of rawEntries) {
          if (typeof item === 'string') {
            candidateList.push({ email: item.trim().toLowerCase() });
          } else if (item && item.email) {
            candidateList.push({
              email: String(item.email).trim().toLowerCase(),
              name: item.name ? String(item.name).trim() : undefined,
              preferences: item.preferences,
            });
          }
        }
        if (rawCsvText.trim()) {
          const lines = rawCsvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          for (const line of lines) {
            const cols = line.split(/[,\t;]/).map((c) => c.replace(/^["']|["']$/g, '').trim());
            const emailCol = cols.find((c) => isValidEmailStrict(c));
            if (emailCol) {
              const nameCol = cols.find((c) => c !== emailCol && !c.includes('@') && !/^active|subscribed|unsubscribed|email$/i.test(c));
              candidateList.push({ email: emailCol.toLowerCase(), name: nameCol || undefined });
            } else if (!cols.every((c) => /^(email|e-mail|address|name|full\s*name|status|category|subscribed)$/i.test(c))) {
              candidateList.push({ email: cols[0] || line });
            }
          }
        }

        if (candidateList.length === 0) {
          return new Response(JSON.stringify({ success: false, error: 'No valid email addresses found in import payload.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const { suppressionMap, allReconciled: existingList } = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
        const existingEmails = new Set(existingList.map((s: any) => String(s.email || '').toLowerCase()));
        const seen = new Set<string>();
        let importedCount = 0;
        let skippedDuplicate = 0;
        let skippedSuppressed = 0;
        let skippedInvalid = 0;
        const nowIso = new Date().toISOString();

        for (const cand of candidateList) {
          const cleanEmail = String(cand.email || '').trim().toLowerCase();
          if (!isValidEmailStrict(cleanEmail)) {
            skippedInvalid++;
            continue;
          }
          if (seen.has(cleanEmail) || existingEmails.has(cleanEmail)) {
            skippedDuplicate++;
            continue;
          }
          seen.add(cleanEmail);
          if (suppressionMap.has(cleanEmail)) {
            skippedSuppressed++;
            continue;
          }
          const subId = cleanEmail.replace(/[^a-z0-9]+/g, '_');
          const prefs = cand.preferences || {
            allUpdates: true,
            blogPosts: defaultCategory === 'allUpdates' || defaultCategory === 'blogPosts',
            newPages: defaultCategory === 'allUpdates' || defaultCategory === 'newPages',
            newContent: defaultCategory === 'allUpdates' || defaultCategory === 'newContent',
            portfolio: defaultCategory === 'allUpdates' || defaultCategory === 'portfolio',
            announcements: defaultCategory === 'allUpdates' || defaultCategory === 'announcements',
            specialUpdates: defaultCategory === 'allUpdates' || defaultCategory === 'specialUpdates',
          };
          const doc = {
            id: subId,
            email: cleanEmail,
            name: cand.name || cleanEmail.split('@')[0],
            subscribed: true,
            status: 'active',
            preferences: prefs,
            source: 'admin_import',
            subscribedAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await saveD1Doc(env.DB, 'subscribers', subId, doc);
          if (env.DB && env.DB.prepare) {
            try {
              await env.DB.prepare(`
                INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
              `).bind(subId, cleanEmail, doc.name, JSON.stringify(doc), 'active', nowIso, nowIso).run();
            } catch {}
          }
          importedCount++;
        }

        const { allReconciled: updatedList } = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
        return new Response(JSON.stringify({
          success: true,
          importedCount,
          skippedDuplicate,
          skippedSuppressed,
          skippedInvalid,
          totalCount: updatedList.length,
          message: `Imported ${importedCount} subscribers (${skippedDuplicate} duplicates, ${skippedSuppressed} suppressed, ${skippedInvalid} invalid).`,
        }), { headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // INDEPENDENT NEWSLETTER CAMPAIGNS ENGINE (Protected by isProtectedNewsletterRoute)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/campaigns' && method === 'GET') {
      try {
        const [independent, broadcasts, scheduledDocs, dailyLimit] = await Promise.all([
          getIndependentCampaignsWorker(env.DB),
          getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts'),
          getAllD1CollectionDocs(env.DB, 'scheduledNewsletters'),
          readDailyQuotaStateWorker(env),
        ]);
        for (const indep of independent) {
          if (!indep || !indep.id) continue;
          if ((indep.status === 'sending' || indep.status === 'queued') && (indep.pendingCount || 0) > 0) {
            const heartbeatAgeMs = Date.now() - new Date(indep.chunkHeartbeatAt || indep.lastActivityAt || indep.updatedAt || 0).getTime();
            const staleThreshold = getStaleLeaseThresholdWorker(indep);
            if (indep.chunkState === 'awaiting_next_chunk' || !indep.chunkState || heartbeatAgeMs > staleThreshold) {
              const newLeaseId = `cmp_poll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const nowIso = new Date().toISOString();
              indep.status = 'sending';
              indep.chunkState = 'running';
              indep.chunkLeaseId = newLeaseId;
              indep.chunkHeartbeatAt = nowIso;
              indep.updatedAt = nowIso;
              indep.lastActivityAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterCampaigns', indep.id, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
              const task = runWorkerIndependentCampaignTask(env, indep.id, { expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
              if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
              else task.catch(() => {});
            }
          }
        }
        const linkedIds = new Set<string>();
        const projectedBroadcasts: IndependentNewsletterCampaign[] = [];
        for (const b of broadcasts) {
          if (!b || !b.id) continue;
          linkedIds.add(String(b.id));
          if ((b.status === 'Sending' || b.status === 'Queued' || b.status === 'sending') && (b.pendingCount || 0) > 0) {
            const heartbeatAgeMs = Date.now() - new Date(b.chunkHeartbeatAt || b.chunkStartedAt || b.lastUpdatedAt || 0).getTime();
            const staleThreshold = getStaleLeaseThresholdWorker(b);
            if (b.chunkState === 'awaiting_next_chunk' || !b.chunkState || heartbeatAgeMs > staleThreshold) {
              const newLeaseId = `bcast_cmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const nowIso = new Date().toISOString();
              b.status = 'Sending';
              b.chunkState = 'running';
              b.chunkLeaseId = newLeaseId;
              b.chunkStartedAt = nowIso;
              b.chunkHeartbeatAt = nowIso;
              b.lastUpdatedAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterBroadcasts', b.id, b);
              const task = runWorkerBroadcastTask(env, b.id, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: b }, ctx);
              if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
              else task.catch(() => {});
            }
          }
          const proj = projectLegacyBroadcastAsCampaign(b);
          if (proj) projectedBroadcasts.push(proj);
        }
        const projectedScheduled: IndependentNewsletterCampaign[] = [];
        for (const s of scheduledDocs) {
          if (!s || !s.id) continue;
          if (s.linkedBroadcastId && linkedIds.has(String(s.linkedBroadcastId))) continue;
          const proj = projectLegacyScheduledAsCampaign(s);
          if (proj) projectedScheduled.push(proj);
        }
        const allCampaigns = sortCampaignsForDashboard([...independent, ...projectedBroadcasts, ...projectedScheduled]);
        const statusFilter = String(url.searchParams.get('status') || 'all').trim().toLowerCase();
        const searchFilter = String(url.searchParams.get('search') || '').trim().toLowerCase();
        const filtered = allCampaigns.filter((c) => {
          if (statusFilter !== 'all' && c.status !== statusFilter) return false;
          if (searchFilter) {
            const hay = `${c.id} ${c.title} ${c.subject} ${c.sendToMode}`.toLowerCase();
            if (!hay.includes(searchFilter)) return false;
          }
          return true;
        });
        return new Response(JSON.stringify({
          success: true,
          campaigns: filtered,
          summary: buildIndependentCampaignsSummary(allCampaigns),
          dailyLimit,
        }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || 'Failed to load newsletter campaigns.' }), {
          status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/campaigns' && method === 'POST') {
      try {
        const bodyData: any = await request.json().catch(() => ({}));
        const title = String(bodyData.title || bodyData.subject || '').trim();
        const subject = String(bodyData.subject || '').trim();
        const heading = String(bodyData.heading || subject).trim();
        const content = String(bodyData.body || '').trim();
        const category = String(bodyData.category || 'allUpdates').trim() || 'allUpdates';
        const bannerUrl = bodyData.bannerUrl ? String(bodyData.bannerUrl).trim() : null;
        const buttonLabel = bodyData.buttonLabel ? String(bodyData.buttonLabel).trim() : null;
        const buttonUrl = bodyData.buttonUrl ? String(bodyData.buttonUrl).trim() : null;
        const rawMode = String(bodyData.sendToMode || 'entireAudience').trim();
        const sendToMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education' =
          rawMode === 'specificEmail' || rawMode === 'education' || rawMode === 'batch' ? rawMode : 'entireAudience';
        const startImmediately = Boolean(bodyData.startImmediately);
        const saveAsDraft = Boolean(bodyData.saveAsDraft) && !startImmediately;

        if (!subject || !content) {
          return new Response(JSON.stringify({ success: false, error: 'Campaign subject and email body are required.' }), {
            status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        let eligibleSubscribers: Array<{ id?: string; email: string; name?: string }> = [];
        let totalCandidatesCount = 0;
        let excludedCount = 0;
        let blockedUnsubscribedEmails: string[] = [];

        if (sendToMode === 'specificEmail') {
          const rawSpecific = bodyData.specificRecipientEmails ?? bodyData.specificRecipientEmail ?? '';
          const rawParsed = parseSpecificEmailList(rawSpecific, new Set());
          const suppressionMap = await getD1SuppressionMap(env.DB);
          const eligibleList: string[] = [];
          const suppressedList: string[] = [];
          for (const candidateEmail of rawParsed.valid) {
            const elig = await isEligibleNewsletterRecipientWorker(env.DB, candidateEmail, {
              suppressionMap, liveCheck: true, skipFullScan: true,
            });
            if (elig.eligible) eligibleList.push(candidateEmail);
            else suppressedList.push(candidateEmail);
          }
          totalCandidatesCount = rawParsed.valid.length;
          excludedCount = suppressedList.length;
          blockedUnsubscribedEmails = suppressedList;
          eligibleSubscribers = eligibleList.map((email) => ({ id: `single_${email.replace(/[^a-z0-9]/g, '_')}`, email }));
        } else if (sendToMode === 'education') {
          const audience = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
          const edu = filterEducationSubscribers(audience.allReconciled, {
            suppressionMap: audience.suppressionMap,
            category,
            excludedEmails: Array.isArray(bodyData.excludedEducationEmails) ? bodyData.excludedEducationEmails : undefined,
            selectedEmails: Array.isArray(bodyData.selectedEducationEmails) ? bodyData.selectedEducationEmails : undefined,
          });
          totalCandidatesCount = edu.totalMatchedCandidates;
          excludedCount = edu.unsubscribedExcludedCount;
          blockedUnsubscribedEmails = [...edu.excludedUnsubscribedEmails];
          eligibleSubscribers = edu.recipients.map((r) => ({ id: r.id, email: r.email, name: r.name }));
        } else if (sendToMode === 'batch' && Array.isArray(bodyData.batchRecipientEmails) && bodyData.batchRecipientEmails.length > 0) {
          const rawParsed = parseSpecificEmailList(bodyData.batchRecipientEmails, new Set());
          const suppressionMap = await getD1SuppressionMap(env.DB);
          const eligibleList: string[] = [];
          const suppressedList: string[] = [];
          for (const candidateEmail of rawParsed.valid) {
            const elig = await isEligibleNewsletterRecipientWorker(env.DB, candidateEmail, {
              suppressionMap, liveCheck: true, skipFullScan: true,
            });
            if (elig.eligible) eligibleList.push(candidateEmail);
            else suppressedList.push(candidateEmail);
          }
          totalCandidatesCount = rawParsed.valid.length;
          excludedCount = suppressedList.length;
          blockedUnsubscribedEmails = suppressedList;
          eligibleSubscribers = eligibleList.map((email) => ({ email }));
        } else {
          const audience = await getEligibleSubscribersWorker(env.DB, category);
          totalCandidatesCount = audience.totalCandidatesCount;
          excludedCount = audience.unsubscribedExcludedCount;
          blockedUnsubscribedEmails = [...audience.blockedUnsubscribedEmails];
          if (sendToMode === 'batch' && Number(bodyData.batchEnd || 0) > 0) {
            const start = Math.max(1, Number(bodyData.batchStart || 1));
            const end = Math.max(start, Number(bodyData.batchEnd));
            eligibleSubscribers = audience.eligible.slice(start - 1, end);
            totalCandidatesCount = Math.min(totalCandidatesCount, eligibleSubscribers.length + excludedCount);
          } else {
            eligibleSubscribers = audience.eligible;
          }
        }

        if (eligibleSubscribers.length === 0) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: excludedCount > 0,
            blockedUnsubscribedEmails,
            error: excludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No eligible active subscribers found for the selected audience.',
          }), { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
        }

        const nowIso = new Date().toISOString();
        const campaignId = generateIndependentCampaignId();
        const recipients: IndependentCampaignRecipient[] = eligibleSubscribers.map((sub, idx) => {
          const email = normalizeNewsletterEmail(sub.email);
          return {
            id: buildCampaignRecipientDocId(campaignId, email),
            campaignId,
            email,
            name: sub.name || undefined,
            serialNumber: idx + 1,
            status: 'pending',
            attempts: 0,
            updatedAt: nowIso,
          };
        });

        const initialStatus: IndependentCampaignStatus = saveAsDraft ? 'draft' : 'queued';
        const campaign: IndependentNewsletterCampaign = {
          id: campaignId,
          campaignKind: INDEPENDENT_CAMPAIGN_KIND,
          sourceType: 'independent',
          title: title || subject,
          subject,
          heading,
          body: content,
          bannerUrl,
          buttonLabel,
          buttonUrl,
          category,
          sendToMode,
          specificRecipientEmail:
            sendToMode === 'specificEmail'
              ? String(bodyData.specificRecipientEmails ?? bodyData.specificRecipientEmail ?? '').trim()
              : undefined,
          status: initialStatus,
          pausedReason: null,
          totalRecipients: Math.max(totalCandidatesCount, recipients.length + excludedCount),
          eligibleCount: recipients.length,
          excludedCount,
          sentCount: 0,
          deliveredCount: 0,
          failedCount: 0,
          pendingCount: recipients.length,
          processedCount: 0,
          progressPct: 0,
          lastError: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastActivityAt: nowIso,
          startedAt: null,
          completedAt: null,
          pausedAt: null,
          history: [{
            id: `hist_${Date.now()}_init`,
            action: saveAsDraft ? 'created_draft' : 'created_queued',
            status: initialStatus,
            note: `Prepared for ${recipients.length} eligible recipient(s).`,
            sentCount: 0,
            failedCount: 0,
            pendingCount: recipients.length,
            timestamp: nowIso,
          }],
        };

        await batchSaveD1Docs(env.DB, 'newsletterCampaignRecipients', recipients.map((r) => ({ id: r.id, data: r })));
        await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, campaign);

        if (startImmediately) {
          if (!(env.RESEND_API_KEY || '').trim()) {
            return new Response(JSON.stringify({
              success: false,
              error: 'RESEND_API_KEY is not configured in Cloudflare Worker secrets.',
              campaign,
            }), { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
          }
          const leaseId = `cmp_start_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          campaign.status = 'sending';
          campaign.chunkLeaseId = leaseId;
          campaign.chunkHeartbeatAt = nowIso;
          await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, campaign);
          const task = runWorkerIndependentCampaignTask(env, campaignId, { expectedLeaseId: leaseId, origin: url.origin }, ctx);
          if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
          if (recipients.length <= 5) {
            await Promise.race([task, new Promise<void>((resolve) => setTimeout(resolve, 9000))]);
          }
          const fresh = (await getIndependentCampaignByIdWorker(env.DB, campaignId)) || campaign;
          const dailyLimit = await readDailyQuotaStateWorker(env);
          return new Response(JSON.stringify({
            success: true,
            campaign: fresh,
            dailyLimit,
            message: fresh.status === 'completed'
              ? `Campaign sent to ${fresh.sentCount} recipient(s) independently.`
              : `Campaign "${fresh.title}" is now ${fresh.status}.`,
          }), { status: 201, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
        }

        const dailyLimit = await readDailyQuotaStateWorker(env);
        return new Response(JSON.stringify({
          success: true,
          campaign,
          dailyLimit,
          message: saveAsDraft ? `Draft campaign "${campaign.title}" created.` : `Campaign "${campaign.title}" queued.`,
        }), { status: 201, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || 'Failed to create campaign.' }), {
          status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/campaigns/')) {
      const rest = path.slice('/api/newsletter/campaigns/'.length);
      const parts = rest.split('/').filter(Boolean);
      const campaignId = decodeURIComponent(parts[0] || '');
      const subAction = parts[1] || '';

      try {
        if (!subAction && method === 'GET') {
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            const recs = await getCampaignRecipientsWorker(env.DB, campaignId);
            syncCampaignMetricsWorker(indep, recs);
            if ((indep.status === 'sending' || indep.status === 'queued') && (indep.pendingCount || 0) > 0) {
              const heartbeatAgeMs = Date.now() - new Date(indep.chunkHeartbeatAt || indep.lastActivityAt || indep.updatedAt || 0).getTime();
              const staleThreshold = getStaleLeaseThresholdWorker(indep);
              if (indep.chunkState === 'awaiting_next_chunk' || !indep.chunkState || heartbeatAgeMs > staleThreshold) {
                const newLeaseId = `cmp_get_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                const nowIso = new Date().toISOString();
                indep.status = 'sending';
                indep.chunkState = 'running';
                indep.chunkLeaseId = newLeaseId;
                indep.chunkHeartbeatAt = nowIso;
                indep.updatedAt = nowIso;
                indep.lastActivityAt = nowIso;
                await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
                const task = runWorkerIndependentCampaignTask(env, campaignId, { expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
                if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
                else task.catch(() => {});
              }
            }
            return new Response(JSON.stringify({ success: true, campaign: indep, dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
            });
          }
          const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
          if (bcast) {
            recomputeBroadcastCountersWorker(bcast);
            return new Response(JSON.stringify({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
            });
          }
          if (campaignId.startsWith('sched:')) {
            const sched = await getD1Doc(env.DB, 'scheduledNewsletters', campaignId.slice(6));
            if (sched) {
              return new Response(JSON.stringify({ success: true, campaign: projectLegacyScheduledAsCampaign(sched), dailyLimit: await readDailyQuotaStateWorker(env) }), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
          }
          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (!subAction && method === 'PUT') {
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (!indep) {
            return new Response(JSON.stringify({ success: false, error: 'Independent draft campaign not found.' }), {
              status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          if (indep.status !== 'draft') {
            return new Response(JSON.stringify({ success: false, error: 'Only Draft campaigns can be edited.' }), {
              status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const bodyData: any = await request.json().catch(() => ({}));
          if (typeof bodyData.title === 'string' && bodyData.title.trim()) indep.title = bodyData.title.trim();
          if (typeof bodyData.subject === 'string' && bodyData.subject.trim()) indep.subject = bodyData.subject.trim();
          if (typeof bodyData.heading === 'string') indep.heading = bodyData.heading.trim() || indep.subject;
          if (typeof bodyData.body === 'string' && bodyData.body.trim()) indep.body = bodyData.body.trim();
          if (bodyData.bannerUrl !== undefined) indep.bannerUrl = bodyData.bannerUrl ? String(bodyData.bannerUrl).trim() : null;
          if (bodyData.buttonLabel !== undefined) indep.buttonLabel = bodyData.buttonLabel ? String(bodyData.buttonLabel).trim() : null;
          if (bodyData.buttonUrl !== undefined) indep.buttonUrl = bodyData.buttonUrl ? String(bodyData.buttonUrl).trim() : null;
          if (typeof bodyData.category === 'string' && bodyData.category.trim()) indep.category = bodyData.category.trim();
          indep.updatedAt = new Date().toISOString();
          indep.lastActivityAt = indep.updatedAt;
          appendCampaignHistoryWorker(indep, 'edited_draft', 'draft', 'Draft updated.');
          await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
          return new Response(JSON.stringify({ success: true, campaign: indep, message: 'Draft updated.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (!subAction && method === 'DELETE') {
          if (!campaignId) {
            return new Response(JSON.stringify({ success: false, error: 'Campaign ID is required.' }), {
              status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }

          if (campaignId.startsWith('sched:')) {
            const schedId = campaignId.slice(6).trim();
            if (!schedId) {
              return new Response(JSON.stringify({ success: false, error: 'Scheduled newsletter ID is required.' }), {
                status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const existingSched = await getD1Doc(env.DB, 'scheduledNewsletters', schedId);
            if (!existingSched) {
              return new Response(JSON.stringify({ success: false, error: 'Scheduled campaign not found.' }), {
                status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('scheduledNewsletters', schedId).run();
            return new Response(JSON.stringify({
              success: true,
              deletedId: campaignId,
              sourceType: 'legacy_scheduled',
              message: 'Scheduled campaign deleted permanently.',
            }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
          }

          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaigns', campaignId).run();
            try {
              const recs = await getCampaignRecipientsWorker(env.DB, campaignId);
              const recIds = recs.map((r) => String(r?.id || '')).filter(Boolean);
              for (let i = 0; i < recIds.length; i += 100) {
                const slice = recIds.slice(i, i + 100);
                const stmts = slice.map((rid) =>
                  env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaignRecipients', rid)
                );
                if (stmts.length > 0) await env.DB.batch(stmts);
              }
            } catch {}
            return new Response(JSON.stringify({
              success: true,
              deletedId: campaignId,
              sourceType: 'independent',
              message: `Campaign "${indep.title || campaignId}" deleted permanently.`,
            }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
          }

          const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
          if (bcast) {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterBroadcasts', campaignId).run();
            try {
              const scheduledDocs = await getAllD1CollectionDocs(env.DB, 'scheduledNewsletters');
              const linkedIds = scheduledDocs
                .filter((s: any) => s && s.id && String(s.linkedBroadcastId || '') === campaignId)
                .map((s: any) => String(s.id));
              for (const sid of linkedIds) {
                await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('scheduledNewsletters', sid).run();
              }
            } catch {}
            return new Response(JSON.stringify({
              success: true,
              deletedId: campaignId,
              sourceType: 'legacy_broadcast',
              message: `Broadcast "${bcast.subject || campaignId}" deleted permanently.`,
            }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
          }

          const fallbackSched = await getD1Doc(env.DB, 'scheduledNewsletters', campaignId);
          if (fallbackSched) {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('scheduledNewsletters', campaignId).run();
            return new Response(JSON.stringify({
              success: true,
              deletedId: campaignId,
              sourceType: 'legacy_scheduled',
              message: 'Scheduled campaign deleted permanently.',
            }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
          }

          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if ((subAction === 'start' || subAction === 'resume' || subAction === 'continue') && method === 'POST') {
          if (!(env.RESEND_API_KEY || '').trim()) {
            return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
              status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            if (subAction === 'continue' && indep.status === 'paused') {
              return new Response(JSON.stringify({ success: true, skipped: true, campaign: indep }), {
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const leaseId = `cmp_${subAction}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const nowIso = new Date().toISOString();
            indep.status = 'sending';
            indep.chunkState = 'running';
            indep.chunkLeaseId = leaseId;
            indep.chunkHeartbeatAt = nowIso;
            indep.updatedAt = nowIso;
            indep.lastActivityAt = nowIso;
            delete indep.nextChunkToken;
            delete indep.nextChunkTokenExpiresAt;
            await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
            const task = runWorkerIndependentCampaignTask(env, campaignId, { expectedLeaseId: leaseId, origin: url.origin }, ctx);
            if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
            if (subAction !== 'continue' && indep.pendingCount <= 5) {
              await Promise.race([task, new Promise<void>((resolve) => setTimeout(resolve, 9000))]);
            }
            const fresh = (await getIndependentCampaignByIdWorker(env.DB, campaignId)) || indep;
            return new Response(JSON.stringify({ success: true, campaign: fresh, dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
          if (bcast && (subAction === 'resume' || subAction === 'continue')) {
            if (subAction === 'continue' && (bcast.status === 'Paused' || bcast.status === 'Completed' || bcast.status === 'Completed with Errors')) {
              return new Response(JSON.stringify({ success: true, skipped: true, status: bcast.status }), {
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const newLeaseId = `bcast_${subAction}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const nowIso = new Date().toISOString();
            bcast.status = 'Sending';
            bcast.chunkState = 'running';
            bcast.chunkLeaseId = newLeaseId;
            bcast.chunkStartedAt = nowIso;
            bcast.chunkHeartbeatAt = nowIso;
            bcast.lastUpdatedAt = nowIso;
            delete bcast.nextChunkToken;
            delete bcast.nextChunkTokenExpiresAt;
            delete bcast.errorMessage;
            await saveD1Doc(env.DB, 'newsletterBroadcasts', campaignId, bcast);
            const task = runWorkerBroadcastTask(env, campaignId, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: bcast }, ctx);
            if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
            return new Response(JSON.stringify({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (subAction === 'pause' && method === 'POST') {
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            const nowIso = new Date().toISOString();
            indep.status = 'paused';
            indep.pausedReason = 'manual';
            indep.pausedAt = nowIso;
            indep.updatedAt = nowIso;
            indep.lastActivityAt = nowIso;
            appendCampaignHistoryWorker(indep, 'paused', 'paused', `Paused by admin. ${indep.pendingCount} pending preserved.`);
            await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
            return new Response(JSON.stringify({ success: true, campaign: indep, message: `Campaign "${indep.title}" paused.` }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
          if (bcast) {
            bcast.status = 'Paused';
            bcast.chunkState = 'paused';
            bcast.lastUpdatedAt = new Date().toISOString();
            await saveD1Doc(env.DB, 'newsletterBroadcasts', campaignId, bcast);
            return new Response(JSON.stringify({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), message: 'Campaign paused.' }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (subAction === 'retry-failed' && method === 'POST') {
          if (!(env.RESEND_API_KEY || '').trim()) {
            return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
              status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            const recs = await getCampaignRecipientsWorker(env.DB, campaignId);
            const retryable = filterRetryableFailedRecipients(recs);
            if (retryable.length === 0) {
              return new Response(JSON.stringify({ success: true, retriedCount: 0, campaign: indep, message: 'No failed recipients to retry.' }), {
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const leaseId = `cmp_retry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            indep.status = 'sending';
            indep.chunkLeaseId = leaseId;
            indep.chunkHeartbeatAt = new Date().toISOString();
            await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, { ...indep, campaignKind: INDEPENDENT_CAMPAIGN_KIND });
            const task = runWorkerIndependentCampaignTask(env, campaignId, { retryOnlyFailed: true, expectedLeaseId: leaseId, origin: url.origin }, ctx);
            if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
            if (retryable.length <= 5) {
              await Promise.race([task, new Promise<void>((resolve) => setTimeout(resolve, 9000))]);
            }
            const fresh = (await getIndependentCampaignByIdWorker(env.DB, campaignId)) || indep;
            return new Response(JSON.stringify({ success: true, retriedCount: retryable.length, campaign: fresh, dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
          if (bcast) {
            const failedRecs = (bcast.recipients || []).filter((r: any) => (r.status === 'Failed' || r.status === 'Bounced') && !r.resendMessageId);
            if (failedRecs.length === 0) {
              return new Response(JSON.stringify({ success: true, retriedCount: 0, campaign: projectLegacyBroadcastAsCampaign(bcast), message: 'No failed recipients to retry.' }), {
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const nowIso = new Date().toISOString();
            for (const r of failedRecs) {
              r.status = 'Queued';
              delete r.lastError;
              r.updatedAt = nowIso;
            }
            const leaseId = `bcast_retry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            bcast.status = 'Sending';
            bcast.chunkState = 'running';
            bcast.chunkLeaseId = leaseId;
            bcast.chunkHeartbeatAt = nowIso;
            bcast.lastUpdatedAt = nowIso;
            recomputeBroadcastCountersWorker(bcast);
            await saveD1Doc(env.DB, 'newsletterBroadcasts', campaignId, bcast);
            const task = runWorkerBroadcastTask(env, campaignId, { retryOnlyFailed: true, expectedLeaseId: leaseId, origin: url.origin }, ctx);
            if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
            return new Response(JSON.stringify({ success: true, retriedCount: failedRecs.length, campaign: projectLegacyBroadcastAsCampaign(bcast), dailyLimit: await readDailyQuotaStateWorker(env) }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
            status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (subAction === 'recipients' && method === 'GET') {
          const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
          const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 25) || 25));
          const statusFilter = String(url.searchParams.get('status') || 'all').trim().toLowerCase();
          const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
          let rows: IndependentCampaignRecipient[] = [];
          const indep = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          if (indep) {
            rows = await getCampaignRecipientsWorker(env.DB, campaignId);
          } else {
            const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
            if (!bcast) {
              return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
                status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            rows = (bcast.recipients || []).map((r: any, idx: number) => ({
              id: r.id || buildCampaignRecipientDocId(campaignId, r.email || String(idx)),
              campaignId,
              email: normalizeNewsletterEmail(r.email),
              serialNumber: idx + 1,
              status: mapBroadcastRecipientStatus(r.status),
              attempts: Number(r.attempts || 0),
              resendMessageId: r.resendMessageId || undefined,
              lastError: r.lastError || undefined,
              sentAt: r.sentAt || undefined,
              updatedAt: r.updatedAt || bcast.lastUpdatedAt || new Date().toISOString(),
            }));
          }
          const filtered = rows.filter((r) => {
            if (statusFilter !== 'all') {
              if (statusFilter === 'failed' && r.status !== 'failed' && r.status !== 'bounced') return false;
              else if (statusFilter === 'sent' && r.status !== 'sent' && r.status !== 'delivered') return false;
              else if (statusFilter !== 'failed' && statusFilter !== 'sent' && r.status !== statusFilter) return false;
            }
            if (search) {
              const hay = `${r.email} ${r.name || ''} ${r.lastError || ''} ${r.resendMessageId || ''}`.toLowerCase();
              if (!hay.includes(search)) return false;
            }
            return true;
          });
          const total = filtered.length;
          const totalPages = Math.max(1, Math.ceil(total / limit));
          const offset = (Math.min(page, totalPages) - 1) * limit;
          return new Response(JSON.stringify({
            success: true,
            recipients: filtered.slice(offset, offset + limit),
            pagination: { page: Math.min(page, totalPages), limit, total, totalPages },
          }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
        }

        if (subAction === 'reports' && method === 'GET') {
          let campaign: IndependentNewsletterCampaign | null = await getIndependentCampaignByIdWorker(env.DB, campaignId);
          let rows: IndependentCampaignRecipient[] = [];
          if (campaign) {
            rows = await getCampaignRecipientsWorker(env.DB, campaignId);
            syncCampaignMetricsWorker(campaign, rows);
          } else {
            const bcast = await getD1Doc(env.DB, 'newsletterBroadcasts', campaignId);
            if (bcast) {
              recomputeBroadcastCountersWorker(bcast);
              campaign = projectLegacyBroadcastAsCampaign(bcast);
              rows = (bcast.recipients || []).map((r: any, idx: number) => ({
                id: r.id || buildCampaignRecipientDocId(campaignId, r.email || String(idx)),
                campaignId,
                email: normalizeNewsletterEmail(r.email),
                serialNumber: idx + 1,
                status: mapBroadcastRecipientStatus(r.status),
                attempts: Number(r.attempts || 0),
                resendMessageId: r.resendMessageId || undefined,
                lastError: r.lastError || undefined,
                sentAt: r.sentAt || undefined,
                updatedAt: r.updatedAt || bcast.lastUpdatedAt || new Date().toISOString(),
              }));
            }
          }
          if (!campaign) {
            return new Response(JSON.stringify({ success: false, error: 'Campaign not found.' }), {
              status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const failures = rows
            .filter((r) => r.status === 'failed' || r.status === 'bounced')
            .slice(0, 100)
            .map((r) => ({ email: r.email, status: r.status, error: r.lastError || 'Delivery failed', attempts: r.attempts, updatedAt: r.updatedAt }));
          const csv = buildNewsletterReportCsv(
            rows.map((r) => ({
              email: r.email,
              status: r.status,
              resendMessageId: r.resendMessageId || '',
              sentAt: r.sentAt || '',
              lastError: r.lastError || '',
              attempts: r.attempts,
            })),
            { campaignId: campaign.id, subject: campaign.subject }
          );
          return new Response(JSON.stringify({
            success: true,
            campaign,
            metrics: {
              totalRecipients: campaign.totalRecipients,
              eligibleCount: campaign.eligibleCount,
              excludedCount: campaign.excludedCount,
              sentCount: campaign.sentCount,
              deliveredCount: campaign.deliveredCount,
              failedCount: campaign.failedCount,
              pendingCount: campaign.pendingCount,
              processedCount: campaign.processedCount,
              progressPct: campaign.progressPct,
            },
            failures,
            history: campaign.history || [],
            csv,
          }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
        }
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || 'Campaign request failed.' }), {
          status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // BATCH, BROADCAST & WEBHOOK ENDPOINTS (Cloudflare edge support)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/broadcast/history' && method === 'GET') {
      try {
        const limitParam = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || '25') || 25));
        const broadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
        broadcasts.sort((a, b) => new Date(b.startTime || b.createdAt || b.lastUpdatedAt || 0).getTime() - new Date(a.startTime || a.createdAt || a.lastUpdatedAt || 0).getTime());
        const normalized = broadcasts.slice(0, limitParam).map((b: any) => {
          recomputeBroadcastCountersWorker(b);
          return b;
        });
        return new Response(JSON.stringify({ success: true, history: normalized, broadcasts: normalized }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, history: [], broadcasts: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/broadcast/active') && method === 'GET') {
      try {
        const broadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
        broadcasts.sort((a, b) => new Date(b.startTime || b.createdAt || b.lastUpdatedAt || 0).getTime() - new Date(a.startTime || a.createdAt || a.lastUpdatedAt || 0).getTime());
        const active = broadcasts.find(b => b.status === 'Sending' || b.status === 'Preparing' || b.status === 'Queued' || b.status === 'sending' || b.status === 'in_progress') || broadcasts[0] || null;

        if (active) {
          recomputeBroadcastCountersWorker(active);
          if ((active.status === 'Sending' || active.status === 'Queued' || active.status === 'sending') && (active.pendingCount || 0) > 0) {
            const heartbeatAgeMs = Date.now() - new Date(active.chunkHeartbeatAt || active.chunkStartedAt || active.lastUpdatedAt || 0).getTime();
            const staleThreshold = getStaleLeaseThresholdWorker(active);
            if (active.chunkState === 'awaiting_next_chunk' || !active.chunkState || heartbeatAgeMs > staleThreshold) {
              const newLeaseId = `bcast_poll_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
              const nowIso = new Date().toISOString();
              active.status = 'Sending';
              active.chunkState = 'running';
              active.chunkLeaseId = newLeaseId;
              active.chunkStartedAt = nowIso;
              active.chunkHeartbeatAt = nowIso;
              active.lastUpdatedAt = nowIso;
              delete active.nextChunkToken;
              delete active.nextChunkTokenExpiresAt;
              await saveD1Doc(env.DB, 'newsletterBroadcasts', active.id, active);

              const task = runWorkerBroadcastTask(env, active.id, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: active }, ctx);
              if (ctx && typeof ctx.waitUntil === 'function') {
                ctx.waitUntil(task);
              } else {
                task.catch(() => {});
              }
            }
          }
        }

        const wantSummary = url.searchParams.get('summary') === '1' || url.searchParams.get('view') === 'summary';
        const payloadJob = active && wantSummary
          ? buildBroadcastApiPayload(active, {
              summary: true,
              page: Number(url.searchParams.get('page') || 1),
              limit: Number(url.searchParams.get('limit') || 25),
              status: url.searchParams.get('status') || 'all',
              search: url.searchParams.get('search') || '',
            })
          : active;

        return new Response(JSON.stringify({ success: true, broadcast: payloadJob }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, broadcast: null }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/education-subscribers' && method === 'GET') {
      try {
        const category = String(url.searchParams.get('category') || 'allUpdates').trim() || 'allUpdates';
        const audience = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
        const edu = filterEducationSubscribers(audience.allReconciled, {
          suppressionMap: audience.suppressionMap,
          category,
        });
        return new Response(JSON.stringify({
          success: true,
          category,
          totalSubscribers: audience.allReconciled.length,
          totalMatchedCandidates: edu.totalMatchedCandidates,
          eligibleCount: edu.eligibleCount,
          unsubscribedExcludedCount: edu.unsubscribedExcludedCount,
          excludedUnsubscribedEmails: edu.excludedUnsubscribedEmails,
          recipients: edu.recipients,
        }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || 'Failed to load education subscribers.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/broadcast/start' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = String(body.subject || '').trim();
        const heading = String(body.heading || subject).trim();
        const emailBody = String(body.body || '').trim();
        const rawBannerUrl = String(body.bannerUrl || '').trim();
        const buttonLabel = String(body.buttonLabel || '').trim();
        const buttonUrl = String(body.buttonUrl || '').trim();
        const category = String(body.category || 'allUpdates').trim();
        const sendToMode = String(body.sendToMode || 'entireAudience').trim();
        const rawSpecificInput = body.specificRecipientEmails ?? body.specificRecipientEmail ?? '';
        const allowDuplicate = Boolean(body.allowDuplicate);
        const rawImages = Array.isArray(body.emailImages) ? body.emailImages : [];
        const rawAttachments = Array.isArray(body.attachments) ? body.attachments : [];
        const imageDeliveryMethod = String(body.imageDeliveryMethod || 'embed');
        const imagePosition = String(body.imagePosition || 'top');

        if (!subject || !emailBody) {
          return new Response(JSON.stringify({ success: false, error: 'Subject and message body are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({
            success: false,
            code: 'RESEND_KEY_MISSING',
            error: 'Resend API key (RESEND_API_KEY) is not configured in Cloudflare Worker secrets. Add RESEND_API_KEY before sending.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: rawBannerUrl,
          emailImages: rawImages,
          origin: url.origin
        });
        if (rawImages.length > 0 && (preparedAssets.errors.length > 0 || preparedAssets.emailImages.length === 0)) {
          return new Response(JSON.stringify({
            success: false,
            error: preparedAssets.errors[0] || 'Email image attachments could not be saved to R2 storage.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const existingBroadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
        const currentlyRunning = existingBroadcasts.find((b: any) => b && (b.status === 'Sending' || b.status === 'sending'));
        if (currentlyRunning) {
          return new Response(JSON.stringify({
            success: false,
            error: `A newsletter broadcast (${currentlyRunning.id}) is already dispatching. Pause or cancel it before launching another.`,
            broadcast: currentlyRunning
          }), {
            status: 409,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const normalizedBroadcastSendToMode =
          sendToMode === 'education'
            ? 'education'
            : sendToMode === 'specificEmail'
              ? 'specificEmail'
              : 'entireAudience';

        if (!allowDuplicate) {
          const recentDup = existingBroadcasts.find((b: any) => {
            if (!b || b.subject !== subject || String(b.body || '') !== emailBody || b.sendToMode !== normalizedBroadcastSendToMode) return false;
            const ageMs = Date.now() - new Date(b.startTime || b.createdAt || 0).getTime();
            return ageMs >= 0 && ageMs < 120000;
          });
          if (recentDup) {
            return new Response(JSON.stringify({
              success: false,
              duplicatePrevented: true,
              error: `A duplicate broadcast (${recentDup.id}) with the same subject and body was started less than 2 minutes ago.`,
              broadcast: recentDup
            }), {
              status: 409,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
        }

        let eligibleSubscribers: any[] = [];
        let parsedSpecific: ReturnType<typeof parseSpecificEmailList> | null = null;
        let totalCandidatesCount = 0;
        let preExcludedCount = 0;
        let blockedUnsubscribedEmails: string[] = [];

        if (normalizedBroadcastSendToMode === 'specificEmail') {
          const rawParsed = parseSpecificEmailList(rawSpecificInput, new Set());
          const suppressionMap = await getD1SuppressionMap(env.DB);
          const suppressedList: string[] = [];
          const eligibleList: string[] = [];
          for (const candidateEmail of rawParsed.valid) {
            const elig = await isEligibleNewsletterRecipientWorker(env.DB, candidateEmail, {
              suppressionMap,
              liveCheck: true,
              skipFullScan: true,
            });
            if (elig.eligible) {
              eligibleList.push(candidateEmail);
            } else {
              suppressedList.push(candidateEmail);
            }
          }
          parsedSpecific = {
            ...rawParsed,
            eligible: eligibleList,
            suppressed: suppressedList,
          };
          totalCandidatesCount = parsedSpecific.valid.length;
          preExcludedCount = parsedSpecific.suppressed.length;
          blockedUnsubscribedEmails = [...parsedSpecific.suppressed];

          if (parsedSpecific.eligible.length === 0) {
            const hasBlocked = parsedSpecific.suppressed.length > 0;
            return new Response(JSON.stringify({
              success: false,
              blockedUnsubscribed: hasBlocked,
              blockedUnsubscribedEmails,
              unsubscribedExcludedCount: preExcludedCount,
              error: hasBlocked && parsedSpecific.invalid.length === 0
                ? BLOCKED_UNSUBSCRIBED_WARNING
                : (hasBlocked
                    ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsedSpecific.suppressed.join(', ')})`
                    : 'Please enter at least one valid, non-suppressed recipient email address.'),
              validation: parsedSpecific
            }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          eligibleSubscribers = parsedSpecific.eligible.map((email) => ({
            id: `single_${email.replace(/[^a-z0-9]/g, '_')}`,
            email,
            status: 'active',
            subscribed: true
          }));
        } else if (normalizedBroadcastSendToMode === 'education') {
          const audience = await getEligibleSubscribersWorker(env.DB, 'allUpdates');
          const edu = filterEducationSubscribers(audience.allReconciled, {
            suppressionMap: audience.suppressionMap,
            category,
            excludedEmails: Array.isArray(body.excludedEducationEmails) ? body.excludedEducationEmails : undefined,
            selectedEmails: Array.isArray(body.selectedEducationEmails) ? body.selectedEducationEmails : undefined,
          });
          totalCandidatesCount = edu.totalMatchedCandidates;
          preExcludedCount = edu.unsubscribedExcludedCount;
          blockedUnsubscribedEmails = [...edu.excludedUnsubscribedEmails];
          eligibleSubscribers = edu.recipients.map((r) => ({
            id: r.id,
            email: r.email,
            name: r.name,
            status: r.status,
            subscribed: true,
          }));
        } else {
          const audience = await getEligibleSubscribersWorker(env.DB, category);
          totalCandidatesCount = audience.totalCandidatesCount;
          preExcludedCount = audience.unsubscribedExcludedCount;
          blockedUnsubscribedEmails = [...audience.blockedUnsubscribedEmails];
          eligibleSubscribers = audience.eligible;
        }

        if (eligibleSubscribers.length === 0) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: preExcludedCount > 0,
            blockedUnsubscribedEmails,
            totalCandidatesCount,
            eligibleCount: 0,
            unsubscribedExcludedCount: preExcludedCount,
            error: preExcludedCount > 0
              ? BLOCKED_UNSUBSCRIBED_WARNING
              : 'No active eligible subscribers found matching the selected criteria.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const broadcastId = `bcast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const nowIso = new Date().toISOString();
        const recipients = eligibleSubscribers.map((sub: any) => ({
          id: sub.id || `sub_${String(sub.email || '').replace(/[^a-z0-9]/g, '_')}`,
          email: String(sub.email || '').trim().toLowerCase(),
          status: 'Queued',
          attempts: 0,
          updatedAt: nowIso
        }));

        const initialLeaseId = `bcast_chunk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const broadcastRecord: any = {
          id: broadcastId,
          broadcastId,
          campaignId: 'TG-BROADCAST-' + nowIso.slice(0, 10),
          subject,
          heading,
          body: emailBody,
          bannerUrl: preparedAssets.bannerUrl,
          emailImages: preparedAssets.emailImages,
          attachments: rawAttachments,
          imageDeliveryMethod,
          imagePosition,
          buttonLabel,
          buttonUrl,
          category,
          sendToMode: normalizedBroadcastSendToMode,
          status: 'Sending',
          chunkState: 'running',
          chunkLeaseId: initialLeaseId,
          chunkStartedAt: nowIso,
          chunkHeartbeatAt: nowIso,
          chunkNumber: 0,
          totalRecipients: recipients.length,
          totalCandidatesCount: Math.max(totalCandidatesCount, recipients.length + preExcludedCount),
          eligibleCount: recipients.length,
          preExcludedCount,
          unsubscribedExcludedCount: preExcludedCount,
          queuedCount: recipients.length,
          processingCount: 0,
          processedCount: 0,
          remainingCount: recipients.length,
          completionPct: 0,
          acceptedCount: 0,
          deliveredCount: 0,
          delayedCount: 0,
          bouncedCount: 0,
          complainedCount: 0,
          failedCount: 0,
          suppressedCount: 0,
          pendingCount: recipients.length,
          startTime: nowIso,
          lastUpdatedAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
          recipients
        };
        recomputeBroadcastCountersWorker(broadcastRecord);

        const saved = await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, broadcastRecord);
        if (!saved) {
          return new Response(JSON.stringify({
            success: false,
            error: 'Failed to persist newsletter broadcast job to Cloudflare D1 database. Check D1 row size limits or binding configuration.'
          }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const task = runWorkerBroadcastTask(env, broadcastId, { expectedLeaseId: initialLeaseId, origin: url.origin }, ctx);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Broadcast dispatch error]:', e));
        }

        if (recipients.length > 0 && recipients.length <= 5) {
          await Promise.race([task, new Promise<void>(resolve => setTimeout(resolve, 8000))]);
          const latestRecord = (await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId)) || broadcastRecord;
          recomputeBroadcastCountersWorker(latestRecord);
          return new Response(JSON.stringify({
            success: true,
            broadcastId,
            totalCandidatesCount: latestRecord.totalCandidatesCount ?? broadcastRecord.totalCandidatesCount,
            eligibleCount: latestRecord.eligibleCount ?? broadcastRecord.eligibleCount,
            unsubscribedExcludedCount: latestRecord.unsubscribedExcludedCount ?? broadcastRecord.unsubscribedExcludedCount,
            blockedUnsubscribedEmails,
            warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
            broadcast: latestRecord,
            validation: parsedSpecific || undefined,
            message: latestRecord.status === 'Completed'
              ? `Dispatched ${latestRecord.acceptedCount || recipients.length} of ${recipients.length} email(s) to Resend.`
              : (latestRecord.status === 'Failed'
                  ? (latestRecord.errorMessage || 'Broadcast dispatch failed via Resend.')
                  : `Broadcast initiated for ${recipients.length} eligible active subscribers.${preExcludedCount > 0 ? ` Excluded ${preExcludedCount} unsubscribed/suppressed address(es).` : ''}`)
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({
          success: true,
          broadcastId,
          totalCandidatesCount: broadcastRecord.totalCandidatesCount,
          eligibleCount: broadcastRecord.eligibleCount,
          unsubscribedExcludedCount: broadcastRecord.unsubscribedExcludedCount,
          blockedUnsubscribedEmails,
          warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
          broadcast: broadcastRecord,
          validation: parsedSpecific || undefined,
          message: `Broadcast initiated for ${recipients.length} eligible active subscribers.${preExcludedCount > 0 ? ` Excluded ${preExcludedCount} unsubscribed/suppressed address(es).` : ''}`
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/pause') && path.includes('/api/newsletter/broadcast/') && method === 'POST') {
      try {
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/pause', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        job.status = 'Paused';
        job.chunkState = 'paused';
        job.lastUpdatedAt = new Date().toISOString();
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        return new Response(JSON.stringify({ success: true, message: 'Broadcast paused.', broadcast: job }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/continue') && path.includes('/api/newsletter/broadcast/') && method === 'POST') {
      try {
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/continue', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (job.status === 'Paused' || job.status === 'Completed' || job.status === 'Completed with Errors') {
          return new Response(JSON.stringify({ success: true, skipped: true, status: job.status }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const activeHeartbeatMs = Date.now() - new Date(job.chunkHeartbeatAt || job.chunkStartedAt || 0).getTime();
        if (job.chunkState === 'running' && activeHeartbeatMs >= 0 && activeHeartbeatMs < 15000) {
          return new Response(JSON.stringify({ success: true, skipped: true, reason: 'chunk_already_running', broadcastId }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const newLeaseId = `bcast_cont_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const nowIso = new Date().toISOString();
        job.chunkState = 'running';
        job.chunkLeaseId = newLeaseId;
        job.chunkStartedAt = nowIso;
        job.chunkHeartbeatAt = nowIso;
        job.lastUpdatedAt = nowIso;
        delete job.nextChunkToken;
        delete job.nextChunkTokenExpiresAt;
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

        const task = runWorkerBroadcastTask(env, broadcastId, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: job }, ctx);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Broadcast continue error]:', e));
        }

        return new Response(JSON.stringify({ success: true, broadcastId, leaseId: newLeaseId }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/resume') && path.includes('/api/newsletter/broadcast/') && method === 'POST') {
      try {
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/resume', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const newLeaseId = `bcast_res_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const nowIso = new Date().toISOString();
        job.status = 'Sending';
        job.chunkState = 'running';
        job.chunkLeaseId = newLeaseId;
        job.chunkStartedAt = nowIso;
        job.chunkHeartbeatAt = nowIso;
        job.lastUpdatedAt = nowIso;
        delete job.nextChunkToken;
        delete job.nextChunkTokenExpiresAt;
        delete job.errorMessage;
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

        const task = runWorkerBroadcastTask(env, broadcastId, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: job }, ctx);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Broadcast resume error]:', e));
        }

        return new Response(JSON.stringify({ success: true, message: 'Broadcast resumed.', broadcast: job }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/cancel') && path.includes('/api/newsletter/broadcast/') && method === 'POST') {
      try {
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/cancel', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const nowIso = new Date().toISOString();
        if (Array.isArray(job.recipients)) {
          for (const r of job.recipients) {
            if (r.status === 'Queued' || r.status === 'Sending') {
              r.status = 'Suppressed';
              r.lastError = 'Broadcast cancelled by administrator.';
              r.updatedAt = nowIso;
            }
          }
        }
        recomputeBroadcastCountersWorker(job);
        job.status = job.failedCount > 0 ? 'Completed with Errors' : 'Completed';
        job.completionTime = nowIso;
        job.lastUpdatedAt = nowIso;
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
        return new Response(JSON.stringify({ success: true, message: 'Broadcast cancelled.', broadcast: job }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/retry-failed') && path.includes('/api/newsletter/broadcast/') && method === 'POST') {
      try {
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/retry-failed', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const failedRecs = (job.recipients || []).filter((r: any) => r.status === 'Failed' || r.status === 'Bounced');
        if (failedRecs.length === 0) {
          return new Response(JSON.stringify({ success: true, message: 'No failed recipients to retry.', broadcast: job }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const suppressionMap = await getD1SuppressionMap(env.DB);
        const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
        const subsByEmail = new Map<string, any>();
        for (const s of reconciledSubs) {
          const em = normalizeNewsletterEmail(s?.email);
          if (em) subsByEmail.set(em, s);
        }
        const nowIso = new Date().toISOString();
        let queuedCount = 0;
        for (const r of failedRecs) {
          const elig = await isEligibleNewsletterRecipientWorker(env.DB, r.email, {
            suppressionMap,
            subsByEmail,
            liveCheck: true,
          });
          if (!elig.eligible) {
            r.status = 'Suppressed';
            r.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
            r.updatedAt = nowIso;
            continue;
          }
          r.status = 'Queued';
          r.updatedAt = nowIso;
          delete r.lastError;
          queuedCount++;
        }
        recomputeBroadcastCountersWorker(job);
        if (queuedCount === 0) {
          await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);
          return new Response(JSON.stringify({
            success: true,
            message: 'All previously failed recipients are unsubscribed or suppressed and were excluded.',
            broadcast: job
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const newLeaseId = `bcast_retry_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        job.status = 'Sending';
        job.chunkState = 'running';
        job.chunkLeaseId = newLeaseId;
        job.chunkStartedAt = nowIso;
        job.completionTime = undefined;
        job.lastUpdatedAt = nowIso;
        await saveD1Doc(env.DB, 'newsletterBroadcasts', broadcastId, job);

        const task = runWorkerBroadcastTask(env, broadcastId, { retryOnlyFailed: true, expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Broadcast retry-failed error]:', e));
        }

        return new Response(JSON.stringify({ success: true, message: `Retrying ${failedRecs.length} failed recipients.`, broadcast: job }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/export') && path.includes('/api/newsletter/broadcast/') && method === 'GET') {
      try {
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').replace('/export', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast job not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const csv = buildNewsletterReportCsv(Array.isArray(job.recipients) ? job.recipients : [], {
          campaignId: job.campaignId || job.id,
          subject: job.subject,
        });
        return new Response(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="broadcast-report-${broadcastId}.csv"`,
            ...corsHeaders
          }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/broadcast/') && method === 'GET') {
      try {
        const broadcastId = decodeURIComponent(path.replace('/api/newsletter/broadcast/', '').trim());
        const job = await getD1Doc(env.DB, 'newsletterBroadcasts', broadcastId);
        if (!job) {
          return new Response(JSON.stringify({ success: false, error: 'Broadcast job not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        recomputeBroadcastCountersWorker(job);
        if ((job.status === 'Sending' || job.status === 'Queued' || job.status === 'sending') && (job.pendingCount || 0) > 0) {
          const heartbeatAgeMs = Date.now() - new Date(job.chunkHeartbeatAt || job.chunkStartedAt || job.lastUpdatedAt || 0).getTime();
          const staleThreshold = getStaleLeaseThresholdWorker(job);
          if (job.chunkState === 'awaiting_next_chunk' || !job.chunkState || heartbeatAgeMs > staleThreshold) {
            const newLeaseId = `bcast_get_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
            const nowIso = new Date().toISOString();
            job.status = 'Sending';
            job.chunkState = 'running';
            job.chunkLeaseId = newLeaseId;
            job.chunkStartedAt = nowIso;
            job.chunkHeartbeatAt = nowIso;
            job.lastUpdatedAt = nowIso;
            delete job.nextChunkToken;
            delete job.nextChunkTokenExpiresAt;
            await saveD1Doc(env.DB, 'newsletterBroadcasts', job.id, job);
            const task = runWorkerBroadcastTask(env, job.id, { expectedLeaseId: newLeaseId, origin: url.origin, preloadedJob: job }, ctx);
            if (ctx && typeof ctx.waitUntil === 'function') {
              ctx.waitUntil(task);
            } else {
              task.catch(() => {});
            }
          }
        }
        const wantSummary = url.searchParams.get('summary') === '1' || url.searchParams.get('view') === 'summary';
        const payloadJob = wantSummary
          ? buildBroadcastApiPayload(job, {
              summary: true,
              page: Number(url.searchParams.get('page') || 1),
              limit: Number(url.searchParams.get('limit') || 25),
              status: url.searchParams.get('status') || 'all',
              search: url.searchParams.get('search') || '',
            })
          : job;
        return new Response(JSON.stringify({ success: true, broadcast: payloadJob }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Resend Delivery Webhook Endpoint
    if (path === '/api/newsletter/webhook' && method === 'POST') {
      try {
        const rawBody = await request.text();
        const sigCheck = await verifyResendWebhookSignatureWeb(request.headers, rawBody, env.RESEND_WEBHOOK_SECRET);
        if (!sigCheck.valid) {
          return new Response(JSON.stringify({ success: false, error: sigCheck.reason || 'Unauthorized webhook signature.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        let payload: any = null;
        try { payload = JSON.parse(rawBody); } catch {}
        if (!payload || !payload.type || !payload.data) {
          return new Response(JSON.stringify({ error: 'Invalid webhook payload structure.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const eventType = String(payload.type);
        const data = payload.data;
        const messageId = data.email_id || data.id || null;
        const recipientEmail = String(Array.isArray(data.to) ? data.to[0] : (data.to || '')).trim().toLowerCase();

        const svixId = request.headers.get('svix-id') || request.headers.get('webhook-id') || '';
        const dedupeKey = svixId
          ? `wh_${svixId}_${eventType}`
          : (messageId ? `wh_${messageId}_${eventType}` : '');
        if (dedupeKey) {
          const existingEvt = await getD1Doc(env.DB, 'webhook_dedupe', dedupeKey);
          if (existingEvt) {
            return new Response(JSON.stringify({ success: true, deduplicated: true, event: eventType, messageId }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await saveD1Doc(env.DB, 'webhook_dedupe', dedupeKey, { id: dedupeKey, eventType, messageId, processedAt: new Date().toISOString() });
        }

        const mapped = mapResendWebhookEvent(eventType);
        const nowIso = new Date().toISOString();

        // Suppress bounced / complained / suppressed addresses permanently
        if (mapped.shouldSuppress && recipientEmail) {
          const suppReason = mapped.suppressionReason || 'bounced';
          await recordD1Suppression(env.DB, recipientEmail, suppReason, 'resend_webhook');
          if (env.DB && env.DB.prepare) {
            const canonicalId = recipientEmail.replace(/[^a-z0-9]+/g, '_');
            const existingSub = await getD1Doc(env.DB, 'subscribers', canonicalId);
            const updatedSub = {
              ...(existingSub || {}),
              id: existingSub?.id || canonicalId,
              email: recipientEmail,
              name: existingSub?.name || '',
              subscribedAt: existingSub?.subscribedAt || existingSub?.createdAt || nowIso,
              subscribed: false,
              status: suppReason,
              unsubscribedAt: existingSub?.unsubscribedAt || nowIso,
              resubscribedAt: null,
              updatedAt: nowIso
            };
            try {
              await env.DB.prepare(`
                INSERT INTO documents (collection, id, data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
              `).bind('subscribers', canonicalId, JSON.stringify(updatedSub), nowIso).run();
              await env.DB.prepare(`
                INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
              `).bind(canonicalId, recipientEmail, updatedSub.name, JSON.stringify(updatedSub), suppReason, updatedSub.subscribedAt, nowIso).run();
            } catch {}
          }
        }

        // Update matching broadcast jobs in D1 (strict messageId match first, fallback to email only when no conflicting messageId)
        if (mapped.broadcastStatus || mapped.engagementEvent) {
          const broadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
          for (const job of broadcasts) {
            if (!Array.isArray(job.recipients)) continue;
            let rec = messageId ? job.recipients.find((r: any) => r.resendMessageId === messageId) : undefined;
            if (!rec && recipientEmail) {
              rec = job.recipients.find((r: any) =>
                String(r.email || '').toLowerCase() === recipientEmail &&
                (!messageId || !r.resendMessageId)
              );
            }
            if (rec) {
              if (mapped.broadcastStatus && !(rec.status === 'Delivered' && mapped.broadcastStatus !== 'Delivered')) {
                rec.status = mapped.broadcastStatus;
                if (eventType === 'email.delivered') rec.deliveredAt = nowIso;
                if (data.error || data.bounce?.message) {
                  rec.lastError = typeof data.error === 'string'
                    ? data.error
                    : (data.bounce?.message || JSON.stringify(data.error));
                }
              }
              if (mapped.engagementEvent === 'opened') {
                rec.openedAt = rec.openedAt || nowIso;
                rec.openCount = Number(rec.openCount || 0) + 1;
              }
              if (mapped.engagementEvent === 'clicked') {
                rec.clickedAt = rec.clickedAt || nowIso;
                rec.clickCount = Number(rec.clickCount || 0) + 1;
              }
              if (messageId) rec.resendMessageId = messageId;
              rec.updatedAt = nowIso;
              recomputeBroadcastCountersWorker(job);
              job.lastUpdatedAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterBroadcasts', job.id, job);
              if (job.scheduledNewsletterId) {
                await syncScheduledCampaignWithBroadcastWorker(env, job.scheduledNewsletterId, job);
              }
              break;
            }
          }
        }

        // Update matching batch jobs in D1
        if (mapped.batchStatus && (messageId || recipientEmail)) {
          const batches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
          for (const b of batches) {
            if (!Array.isArray(b.recipients)) continue;
            let rec = messageId ? b.recipients.find((r: any) => r.messageId === messageId) : undefined;
            if (!rec && recipientEmail) {
              rec = b.recipients.find((r: any) =>
                String(r.email || '').toLowerCase() === recipientEmail &&
                (!messageId || !r.messageId)
              );
            }
            if (rec && !(rec.status === 'delivered' && mapped.batchStatus !== 'delivered')) {
              rec.status = mapped.batchStatus;
              if (messageId) rec.messageId = messageId;
              if (eventType === 'email.delivered') rec.deliveredAt = nowIso;
              if (data.error || data.bounce?.message) {
                rec.error = typeof data.error === 'string'
                  ? data.error
                  : (data.bounce?.message || JSON.stringify(data.error));
              }
              rec.updatedAt = nowIso;
              recomputeBatchCountersWorker(b);
              b.updatedAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterBatches', b.id, b);
              await recordCampaignRecipientLedgerWorker(env.DB, {
                campaignId: b.batchCampaignId || b.campaignId || 'TG-NEWSLETTER-2026',
                batchId: b.id,
                email: String(rec.email || recipientEmail || '').trim().toLowerCase(),
                serialNumber: Number(rec.serialNumber || 1),
                status: rec.status,
                messageId: rec.messageId || messageId || null,
                attempts: Number(rec.attempts || 1),
                error: rec.error || null,
                sentAt: rec.sentAt || null,
                deliveredAt: rec.deliveredAt || null,
              });
              if (b.batchCampaignId) {
                const linkedPlan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', b.batchCampaignId);
                if (linkedPlan) {
                  await reconcileMultiBatchPlanWorker(env, linkedPlan, url.origin, ctx);
                }
              }
              break;
            }
          }
        }

        // Update matching newsletterLogs in D1
        if (messageId) {
          const logs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
          const matchedLog = logs.find((l: any) => l.resendMessageId === messageId);
          if (matchedLog) {
            const nextLog: any = {
              ...matchedLog,
              status: mapped.engagementEvent ? matchedLog.status : (mapped.logStatus || eventType),
              deliveredAt: eventType === 'email.delivered' ? nowIso : matchedLog.deliveredAt,
              updatedAt: nowIso
            };
            if (mapped.engagementEvent === 'opened') {
              nextLog.openedAt = matchedLog.openedAt || nowIso;
              nextLog.openCount = Number(matchedLog.openCount || 0) + 1;
            }
            if (mapped.engagementEvent === 'clicked') {
              nextLog.clickedAt = matchedLog.clickedAt || nowIso;
              nextLog.clickCount = Number(matchedLog.clickCount || 0) + 1;
            }
            await saveD1Doc(env.DB, 'newsletterLogs', matchedLog.id, nextLog);
          }
        }

        return new Response(JSON.stringify({ success: true, event: eventType, messageId }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/state' && method === 'GET') {
      try {
        const urlParams = new URL(request.url).searchParams;
        const category = urlParams.get('category') || 'allUpdates';
        const campaignId = urlParams.get('campaignId') || deriveCampaignKeyWorker(urlParams.get('heading') || '', urlParams.get('subject') || '');

        const {
          eligible: activeSubs,
          totalCandidatesCount,
          unsubscribedExcludedCount,
          blockedUnsubscribedEmails
        } = await getEligibleSubscribersWorker(env.DB, category);

        let lastProcessedSerial = 0;
        const cursorDoc = await getD1Doc(env.DB, 'newsletterCampaigns', campaignId);
        if (cursorDoc) {
          lastProcessedSerial = Number(cursorDoc.highestCompletedPosition || cursorDoc.lastSuccessfullyProcessedSerial || cursorDoc.lastProcessedSerial || 0);
        } else {
          const batches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
          const campBatches = batches.filter(b => b.campaignId === campaignId && (b.status === 'completed' || b.status === 'partially_completed'));
          for (const cb of campBatches) {
            const summary = recomputeBatchCountersWorker(cb);
            const end = summary.highestContiguousSerial;
            if (end > lastProcessedSerial) lastProcessedSerial = end;
          }
        }

        const totalSubscribers = activeSubs.length;
        const clampedCursor = Math.min(lastProcessedSerial, totalSubscribers);
        const nextStartingSerial = totalSubscribers > 0 ? clampedCursor + 1 : 1;
        const remainingSubscribers = Math.max(0, totalSubscribers - clampedCursor);
        const isCompleted = totalSubscribers > 0 && remainingSubscribers <= 0;

        await reconcileAndAdvanceAllMultiBatchPlansWorker(env, ctx);
        const allPlans = await getAllD1CollectionDocs(env.DB, 'newsletterBatchCampaigns');
        allPlans.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        const activeCampaignPlan = allPlans.find((p: any) => p.status === 'sending' || p.status === 'scheduled' || p.status === 'paused') || allPlans[0] || null;

        return new Response(JSON.stringify({
          success: true,
          campaignId,
          category,
          totalSubscribers,
          totalCandidatesCount,
          eligibleCount: totalSubscribers,
          unsubscribedExcludedCount,
          blockedUnsubscribedEmailsCount: blockedUnsubscribedEmails.length,
          highestCompletedPosition: clampedCursor,
          lastSuccessfullyProcessedSerial: clampedCursor,
          nextStartingSerial,
          remainingSubscribers,
          isCompleted,
          activeCampaignPlan,
          resendConfigured: Boolean((env.RESEND_API_KEY || '').trim()),
          currentCursor: {
            nextAvailableSerial: nextStartingSerial,
            lastProcessedSerial: clampedCursor,
            hasMore: !isCompleted,
            completedCount: clampedCursor,
            totalSubscribers
          }
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({
          success: false,
          error: `Unable to load newsletter batch state from database: ${err?.message || String(err)}`
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/history' && method === 'GET') {
      try {
        const batches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
        batches.sort((a, b) => new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime());
        return new Response(JSON.stringify({ success: true, history: batches }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, history: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/batches/jobs/') && method === 'GET') {
      try {
        const jobId = decodeURIComponent(path.replace('/api/newsletter/batches/jobs/', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', jobId);
        if (batch) {
          const totalRequested = batch.requestedCount || batch.actualRecipientCount || (Array.isArray(batch.recipients) ? batch.recipients.length : 0);
          const recs = Array.isArray(batch.recipients) ? batch.recipients : [];
          const sentCount = batch.successfulCount ?? recs.filter((r: any) => r.status === 'sent' || r.status === 'delivered').length;
          const failedCount = batch.failedCount ?? recs.filter((r: any) => r.status === 'failed').length;
          const skippedCount = batch.skippedCount ?? recs.filter((r: any) => r.status === 'skipped').length;
          const pendingInRecs = recs.filter((r: any) => r.status === 'pending' || r.status === 'retrying').length;
          const remaining = recs.length > 0 ? pendingInRecs : Math.max(0, totalRequested - (sentCount + failedCount + skippedCount));

          const isSendingState = batch.status === 'sending' || batch.status === 'retrying';
          if (isSendingState && remaining > 0) {
            const heartbeatAgeMs = Date.now() - new Date(batch.chunkHeartbeatAt || batch.chunkStartedAt || batch.updatedAt || 0).getTime();
            const staleThreshold = getStaleLeaseThresholdWorker({ chunkNumber: batch.chunkNumber, processedCount: sentCount + failedCount + skippedCount });
            if (batch.chunkState === 'awaiting_next_chunk' || !batch.chunkState || heartbeatAgeMs > staleThreshold) {
              const newLeaseId = `batch_poll_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
              const nowIso = new Date().toISOString();
              batch.chunkState = 'running';
              batch.chunkLeaseId = newLeaseId;
              batch.chunkStartedAt = nowIso;
              batch.chunkHeartbeatAt = nowIso;
              batch.updatedAt = nowIso;
              delete batch.nextChunkToken;
              delete batch.nextChunkTokenExpiresAt;
              await saveD1Doc(env.DB, 'newsletterBatches', jobId, batch);

              const task = runWorkerBatchTask(
                env,
                jobId,
                { onlyFailed: batch.status === 'retrying', expectedLeaseId: newLeaseId, origin: url.origin },
                ctx
              );
              if (ctx && typeof ctx.waitUntil === 'function') {
                ctx.waitUntil(task);
              } else {
                task.catch(() => {});
              }
            }
          }

          // IMPORTANT: Never mark 'paused' as completed! Only true completion or failure counts as completed.
          const isCompleted = batch.status === 'completed' || batch.status === 'partially_completed' || batch.status === 'failed' || (remaining === 0 && batch.status !== 'sending' && batch.status !== 'retrying' && batch.status !== 'paused');

          return new Response(JSON.stringify({
            success: true,
            progress: {
              id: batch.id || jobId,
              batchId: batch.id || jobId,
              batchNumber: batch.batchNumber || 1,
              campaignId: batch.campaignId || 'TG-NEWSLETTER-2026',
              startPosition: batch.startPosition || 1,
              endPosition: batch.endPosition || totalRequested,
              sentCount,
              failedCount,
              skippedCount,
              totalRequested,
              remaining,
              isCompleted,
              status: batch.status || 'sending',
              chunkState: batch.chunkState || 'running',
              chunkNumber: batch.chunkNumber || 1,
              currentEmail: batch.currentEmail || '',
              currentSerial: batch.currentSerial || 0,
              errorSummary: batch.failedRecipients?.[0]?.error || undefined
            }
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Job not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/prepare' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const rangeInput = String(body.rangeInput || body.quantity || '300').trim();
        const category = body.category || 'allUpdates';
        const campaignId = body.campaignId || deriveCampaignKeyWorker(body.heading, body.subject);

        const {
          eligible: activeSubs,
          totalCandidatesCount,
          unsubscribedExcludedCount
        } = await getEligibleSubscribersWorker(env.DB, category);
        const totalSubscribers = activeSubs.length;

        let lastProcessedSerial = 0;
        const cursorDoc = await getD1Doc(env.DB, 'newsletterCampaigns', campaignId);
        if (cursorDoc) {
          lastProcessedSerial = Math.min(totalSubscribers, Number(cursorDoc.highestCompletedPosition || cursorDoc.lastSuccessfullyProcessedSerial || cursorDoc.lastProcessedSerial || 0));
        }

        let startSerial = 1;
        let endSerial = totalSubscribers;
        let requestedCount = 300;
        let isExplicitRange = false;

        const rangeMatch = rangeInput.match(/^(\d+)\s*[-–—:]\s*(\d+)$/);
        if (rangeMatch) {
          isExplicitRange = true;
          startSerial = Math.max(1, parseInt(rangeMatch[1], 10));
          endSerial = Math.min(totalSubscribers, parseInt(rangeMatch[2], 10));
          if (endSerial < startSerial) {
            return new Response(JSON.stringify({ success: false, error: `Invalid range ${startSerial}-${endSerial}: end must be >= start.` }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          requestedCount = endSerial - startSerial + 1;
        } else {
          const num = parseInt(rangeInput, 10) || 300;
          requestedCount = num;
          startSerial = lastProcessedSerial + 1;
          endSerial = Math.min(totalSubscribers, startSerial + num - 1);
        }

        const remainingSubscribers = Math.max(0, totalSubscribers - lastProcessedSerial);

        if (startSerial > totalSubscribers || totalSubscribers === 0) {
          return new Response(JSON.stringify({
            success: true,
            campaignId,
            category,
            totalSubscribers,
            totalCandidatesCount,
            eligibleCount: totalSubscribers,
            unsubscribedExcludedCount,
            startSerial: totalSubscribers,
            endSerial: totalSubscribers,
            requestedQuantity: requestedCount,
            cappedQuantity: 0,
            actualRecipientCount: 0,
            remainingSubscribers: 0,
            remainingAfterThisBatch: 0,
            displayText: `All ${totalSubscribers} subscribers have been sent to for this campaign.`,
            recipientsPreview: [],
            recipients: [],
            isCompleted: true
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const slice = activeSubs.slice(startSerial - 1, endSerial);
        const expectedCount = endSerial - startSerial + 1;
        if (slice.length !== expectedCount) {
          return new Response(JSON.stringify({
            success: false,
            error: `Batch range verification failed: expected ${expectedCount} recipients for #${startSerial}–#${endSerial} (inclusive), found ${slice.length}.`
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const recipients = slice.map((sub: any, idx: number) => ({
          email: sub.email,
          serialNumber: startSerial + idx,
          status: 'pending',
          name: sub.name || ''
        }));

        const existingBatches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
        const campaignBatches = existingBatches.filter((b: any) => b.campaignId === campaignId);
        const remainingAfterThisBatch = Math.max(0, totalSubscribers - endSerial);

        return new Response(JSON.stringify({
          success: true,
          campaignId,
          category,
          totalSubscribers,
          totalCandidatesCount,
          eligibleCount: totalSubscribers,
          unsubscribedExcludedCount,
          batchNumber: campaignBatches.length + 1,
          startSerial,
          endSerial,
          requestedQuantity: requestedCount,
          cappedQuantity: expectedCount,
          actualRecipientCount: recipients.length,
          remainingSubscribers,
          remainingAfterThisBatch,
          isExceedingRemaining: !isExplicitRange && requestedCount > remainingSubscribers,
          displayText: isExplicitRange
            ? `Explicit Range: Emails #${startSerial}–#${endSerial} (${recipients.length} recipients)`
            : `Next Batch: Emails #${startSerial}–#${endSerial} (${recipients.length} recipients)`,
          isExplicitRange,
          recipientsPreview: recipients.slice(0, 100),
          recipients,
          isCompleted: false
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/start' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = String(body.subject || '').trim();
        const heading = String(body.heading || subject).trim();
        const emailBody = String(body.body || '').trim();
        const rawBannerUrl = String(body.bannerUrl || '').trim();
        const buttonLabel = String(body.buttonLabel || '').trim();
        const buttonUrl = String(body.buttonUrl || '').trim();
        const category = String(body.category || 'allUpdates').trim();
        const campaignId = String(body.campaignId || deriveCampaignKeyWorker(heading, subject)).trim();
        const startSerial = Math.max(1, Number(body.startSerial) || 1);
        const endSerial = Math.max(startSerial, Number(body.endSerial) || 300);
        const rawImages = Array.isArray(body.emailImages) ? body.emailImages : [];
        const imageDeliveryMethod = String(body.imageDeliveryMethod || 'embed');
        const imagePosition = String(body.imagePosition || 'top');

        if (!subject || !emailBody) {
          return new Response(JSON.stringify({ success: false, error: 'Subject and message body are required.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({
            success: false,
            code: 'RESEND_KEY_MISSING',
            error: 'Resend API key (RESEND_API_KEY) is not configured in Cloudflare Worker secrets. No batch emails were sent.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const preparedAssets = await prepareAndPersistEmailAssetsWorker(env, {
          bannerUrl: rawBannerUrl,
          emailImages: rawImages,
          origin: url.origin
        });
        if (rawImages.length > 0 && (preparedAssets.errors.length > 0 || preparedAssets.emailImages.length === 0)) {
          return new Response(JSON.stringify({
            success: false,
            error: preparedAssets.errors[0] || 'Email image attachments could not be saved to R2 storage.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const {
          eligible: activeSubs,
          totalCandidatesCount,
          unsubscribedExcludedCount
        } = await getEligibleSubscribersWorker(env.DB, category);
        const totalSubscribers = activeSubs.length;

        if (totalSubscribers === 0) {
          return new Response(JSON.stringify({
            success: false,
            blockedUnsubscribed: unsubscribedExcludedCount > 0,
            unsubscribedExcludedCount,
            error: unsubscribedExcludedCount > 0
              ? BLOCKED_UNSUBSCRIBED_WARNING
              : 'No eligible active subscribers found in the database.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (startSerial > totalSubscribers) {
          return new Response(JSON.stringify({
            success: false,
            error: `Start serial #${startSerial} exceeds total eligible subscribers (${totalSubscribers}).`
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const clampedEnd = Math.min(totalSubscribers, endSerial);
        const expectedCount = clampedEnd - startSerial + 1;
        const slice = activeSubs.slice(startSerial - 1, clampedEnd);
        if (slice.length === 0 || slice.length !== expectedCount) {
          return new Response(JSON.stringify({
            success: false,
            error: `Batch recipient verification failed for range #${startSerial}–#${clampedEnd}: expected ${expectedCount} recipients, matched ${slice.length}.`
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const jobId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const nowIso = new Date().toISOString();

        const existingBatches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
        const campaignBatches = existingBatches.filter((b: any) => b.campaignId === campaignId);
        const batchNumber = campaignBatches.length + 1;

        const recipientResults = slice.map((sub: any, idx: number) => ({
          id: sub.id || sub.email,
          email: sub.email,
          serialNumber: startSerial + idx,
          status: 'pending',
          name: sub.name || ''
        }));

        const initialLeaseId = `batch_chunk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const batchRecord: any = {
          id: jobId,
          batchId: jobId,
          campaignId,
          category,
          batchNumber,
          startPosition: startSerial,
          endPosition: startSerial + slice.length - 1,
          requestedCount: expectedCount,
          actualRecipientCount: slice.length,
          totalCandidatesCount,
          eligibleCount: totalSubscribers,
          preExcludedCount: unsubscribedExcludedCount,
          unsubscribedExcludedCount,
          successfulCount: 0,
          failedCount: 0,
          skippedCount: 0,
          createdAt: nowIso,
          startedAt: nowIso,
          updatedAt: nowIso,
          status: 'sending',
          chunkState: 'running',
          chunkLeaseId: initialLeaseId,
          chunkStartedAt: nowIso,
          chunkNumber: 0,
          recipients: recipientResults,
          failedRecipients: [],
          subject,
          heading,
          body: emailBody,
          bannerUrl: preparedAssets.bannerUrl,
          emailImages: preparedAssets.emailImages,
          imageDeliveryMethod,
          imagePosition,
          buttonLabel,
          buttonUrl
        };
        recomputeBatchCountersWorker(batchRecord);

        const saved = await saveD1Doc(env.DB, 'newsletterBatches', jobId, batchRecord);
        if (!saved) {
          return new Response(JSON.stringify({
            success: false,
            error: 'Failed to persist batch dispatch record to D1 database.'
          }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const task = runWorkerBatchTask(env, jobId, { expectedLeaseId: initialLeaseId, origin: url.origin }, ctx);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Batch dispatch error]:', e));
        }

        return new Response(JSON.stringify({
          success: true,
          jobId,
          batchId: jobId,
          batchNumber,
          startSerial,
          endSerial: startSerial + slice.length - 1,
          recipientCount: slice.length,
          totalSubscribers,
          totalCandidatesCount,
          eligibleCount: totalSubscribers,
          unsubscribedExcludedCount,
          attachmentCount: preparedAssets.emailImages.length,
          message: `Batch #${batchNumber} dispatched for ${slice.length} eligible recipients (Serials #${startSerial}–#${startSerial + slice.length - 1}).${unsubscribedExcludedCount > 0 ? ` Excluded ${unsubscribedExcludedCount} unsubscribed/suppressed subscriber(s).` : ''}`
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/pause') && path.includes('/api/newsletter/batches/') && !path.startsWith('/api/newsletter/batches/campaigns/') && method === 'POST') {
      try {
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').replace('/pause', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (batch) {
          batch.status = 'paused';
          batch.chunkState = 'paused';
          batch.updatedAt = new Date().toISOString();
          await saveD1Doc(env.DB, 'newsletterBatches', batchId, batch);
          return new Response(JSON.stringify({ success: true, message: `Batch ${batchId} paused.` }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/continue') && path.includes('/api/newsletter/batches/') && !path.startsWith('/api/newsletter/batches/campaigns/') && method === 'POST') {
      try {
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').replace('/continue', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (!batch) {
          return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (batch.status === 'paused' || batch.status === 'completed' || batch.status === 'partially_completed' || batch.status === 'failed') {
          return new Response(JSON.stringify({ success: true, skipped: true, status: batch.status }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const activeHeartbeatMs = Date.now() - new Date(batch.chunkHeartbeatAt || batch.chunkStartedAt || 0).getTime();
        if (batch.chunkState === 'running' && activeHeartbeatMs >= 0 && activeHeartbeatMs < 15000) {
          return new Response(JSON.stringify({ success: true, skipped: true, reason: 'chunk_already_running', batchId }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const newLeaseId = `batch_cont_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const nowIso = new Date().toISOString();
        batch.chunkState = 'running';
        batch.chunkLeaseId = newLeaseId;
        batch.chunkStartedAt = nowIso;
        batch.chunkHeartbeatAt = nowIso;
        batch.updatedAt = nowIso;
        delete batch.nextChunkToken;
        delete batch.nextChunkTokenExpiresAt;
        await saveD1Doc(env.DB, 'newsletterBatches', batchId, batch);

        const task = runWorkerBatchTask(
          env,
          batchId,
          { onlyFailed: batch.status === 'retrying', expectedLeaseId: newLeaseId, origin: url.origin },
          ctx
        );
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(task);
        } else {
          task.catch(e => console.error('[Batch continue error]:', e));
        }

        return new Response(JSON.stringify({ success: true, batchId, leaseId: newLeaseId }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/resume') && path.includes('/api/newsletter/batches/') && !path.startsWith('/api/newsletter/batches/campaigns/') && method === 'POST') {
      try {
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured in Cloudflare secrets.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').replace('/resume', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (batch) {
          const newLeaseId = `batch_res_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const nowIso = new Date().toISOString();
          batch.status = 'sending';
          batch.chunkState = 'running';
          batch.chunkLeaseId = newLeaseId;
          batch.chunkStartedAt = nowIso;
          batch.chunkHeartbeatAt = nowIso;
          batch.updatedAt = nowIso;
          delete batch.nextChunkToken;
          delete batch.nextChunkTokenExpiresAt;
          delete batch.errorMessage;
          await saveD1Doc(env.DB, 'newsletterBatches', batchId, batch);

          const task = runWorkerBatchTask(env, batchId, { expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
          if (ctx && typeof ctx.waitUntil === 'function') {
            ctx.waitUntil(task);
          } else {
            task.catch(e => console.error('[Batch resume error]:', e));
          }

          return new Response(JSON.stringify({ success: true, message: `Batch ${batchId} resumed and actively dispatching remaining recipients.` }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/retry') && path.includes('/api/newsletter/batches/') && !path.startsWith('/api/newsletter/batches/campaigns/') && method === 'POST') {
      try {
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured in Cloudflare secrets.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').replace('/retry', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (batch) {
          if (Array.isArray(batch.recipients)) {
            const suppressionMap = await getD1SuppressionMap(env.DB);
            const reconciledSubs = reconcileSubscribers(await getAllD1SubscribersUnified(env.DB), suppressionMap);
            const subsByEmail = new Map<string, any>();
            for (const s of reconciledSubs) {
              const em = normalizeNewsletterEmail(s?.email);
              if (em) subsByEmail.set(em, s);
            }
            for (const r of batch.recipients) {
              if (r.status === 'failed' || r.status === 'bounced' || r.status === 'complained') {
                const elig = await isEligibleNewsletterRecipientWorker(env.DB, r.email, {
                  suppressionMap,
                  subsByEmail,
                  liveCheck: true,
                });
                if (!elig.eligible) {
                  r.status = 'skipped';
                  r.error = 'Excluded: Unsubscribed from newsletter';
                }
              }
            }
            recomputeBatchCountersWorker(batch);
            await saveD1Doc(env.DB, 'newsletterBatches', batchId, batch);
          }
          await runWorkerBatchTask(env, batchId, { onlyFailed: true, origin: url.origin }, ctx);
          const updated = await getD1Doc(env.DB, 'newsletterBatches', batchId);
          const remainingFailed = updated?.failedCount || 0;
          return new Response(JSON.stringify({
            success: true,
            newlySentCount: Math.max(0, (updated?.successfulCount || 0) - (batch.successfulCount || 0)),
            remainingFailedCount: remainingFailed,
            skippedCount: updated?.skippedCount || 0,
            message: `Retry completed: ${remainingFailed} failed remaining.`
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/reset' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const resetToSerial = Number(body.resetToSerial) || 0;
        const category = body.category || 'allUpdates';
        const campaignId = body.campaignId || 'TG-NEWSLETTER-2026';

        const cursorDoc = {
          campaignId,
          category,
          highestCompletedPosition: resetToSerial,
          lastSuccessfullyProcessedSerial: resetToSerial,
          lastProcessedSerial: resetToSerial,
          updatedAt: new Date().toISOString()
        };

        await saveD1Doc(env.DB, 'newsletterCampaigns', campaignId, cursorDoc);

        return new Response(JSON.stringify({
          success: true,
          message: `Campaign progress for ${campaignId} reset to serial #${resetToSerial}.`
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/start-plan' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = String((body as any).subject || '').trim();
        const emailBody = String((body as any).body || '').trim();
        if (!subject || !emailBody) {
          return new Response(JSON.stringify({ success: false, error: 'Subject and message body are required.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (!(env.RESEND_API_KEY || '').trim()) {
          return new Response(JSON.stringify({
            success: false,
            code: 'RESEND_KEY_MISSING',
            error: 'Resend API key (RESEND_API_KEY) is not configured in Cloudflare Worker secrets.'
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const resPlan = await startMultiBatchCampaignPlanWorker(env, {
          ...(body as any),
          subject,
          body: emailBody,
          batchSize: Number((body as any).batchSize || 200),
          batchIntervalMinutes: Number((body as any).batchIntervalMinutes || 0),
        }, url.origin, ctx);
        if (!resPlan.started || !resPlan.plan) {
          return new Response(JSON.stringify({ success: false, error: resPlan.error || 'Unable to launch multi-batch campaign.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({
          success: true,
          plan: resPlan.plan,
          firstBatchId: resPlan.firstBatchId,
          jobId: resPlan.firstBatchId,
          totalCandidatesCount: resPlan.plan.totalCandidatesCount,
          eligibleCount: resPlan.plan.eligibleCount,
          unsubscribedExcludedCount: resPlan.plan.unsubscribedExcludedCount,
          message: `Campaign queued into ${resPlan.plan.totalBatches} batches (${resPlan.plan.targetSubscribers} recipients).${resPlan.plan.unsubscribedExcludedCount > 0 ? ` Excluded ${resPlan.plan.unsubscribedExcludedCount} unsubscribed/suppressed subscriber(s).` : ''} Batch #1 is now sending.`
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/campaigns' && method === 'GET') {
      try {
        await reconcileAndAdvanceAllMultiBatchPlansWorker(env, ctx);
        const plans = await getAllD1CollectionDocs(env.DB, 'newsletterBatchCampaigns');
        plans.sort((a: any, b: any) => new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime());
        return new Response(JSON.stringify({ success: true, campaigns: plans }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/batches/campaigns/') && method === 'POST') {
      try {
        const rest = path.replace('/api/newsletter/batches/campaigns/', '');
        const [rawPlanId, action] = rest.split('/');
        const planId = decodeURIComponent(rawPlanId || '').trim();
        const plan = await getD1Doc(env.DB, 'newsletterBatchCampaigns', planId);
        if (!plan) {
          return new Response(JSON.stringify({ success: false, error: 'Multi-batch campaign plan not found.' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const nowIso = new Date().toISOString();

        if (action === 'pause') {
          plan.status = 'paused';
          plan.pausedAt = nowIso;
          plan.updatedAt = nowIso;
          for (const sl of plan.batches || []) {
            if (sl.batchId && (sl.status === 'sending' || sl.status === 'retrying')) {
              const bDoc = await getD1Doc(env.DB, 'newsletterBatches', sl.batchId);
              if (bDoc) {
                bDoc.status = 'paused';
                bDoc.chunkState = 'paused';
                bDoc.updatedAt = nowIso;
                await saveD1Doc(env.DB, 'newsletterBatches', sl.batchId, bDoc);
              }
              sl.status = 'paused';
            }
          }
          await saveD1Doc(env.DB, 'newsletterBatchCampaigns', planId, plan);
          await syncMultiBatchPlanLedgerWorker(env.DB, plan);
          return new Response(JSON.stringify({ success: true, plan, message: 'Multi-batch campaign paused.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'resume') {
          if (!(env.RESEND_API_KEY || '').trim()) {
            return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          plan.status = 'sending';
          plan.pausedAt = null;
          plan.updatedAt = nowIso;
          const pausedSlice = (plan.batches || []).find((s: any) => s.status === 'paused' && s.batchId);
          if (pausedSlice && pausedSlice.batchId) {
            const bDoc = await getD1Doc(env.DB, 'newsletterBatches', pausedSlice.batchId);
            if (bDoc) {
              const newLeaseId = `batch_plan_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              bDoc.status = 'sending';
              bDoc.chunkState = 'running';
              bDoc.chunkLeaseId = newLeaseId;
              bDoc.chunkStartedAt = nowIso;
              bDoc.updatedAt = nowIso;
              await saveD1Doc(env.DB, 'newsletterBatches', pausedSlice.batchId, bDoc);
              pausedSlice.status = 'sending';
              await saveD1Doc(env.DB, 'newsletterBatchCampaigns', planId, plan);
              const task = runWorkerBatchTask(env, pausedSlice.batchId, { expectedLeaseId: newLeaseId, origin: url.origin }, ctx);
              if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
              else task.catch(() => {});
            }
          } else {
            // Schedule next pending slice immediately
            const nextSliceIdx = (plan.batches || []).findIndex((s: any) => s.status === 'pending' || s.status === 'scheduled');
            if (nextSliceIdx >= 0) {
              plan.batches[nextSliceIdx].scheduledForUtc = nowIso;
              await launchBatchSliceForPlanWorker(env, plan, nextSliceIdx, url.origin, ctx);
            } else {
              await reconcileMultiBatchPlanWorker(env, plan, url.origin, ctx);
            }
          }
          const refreshed = await getD1Doc(env.DB, 'newsletterBatchCampaigns', planId);
          return new Response(JSON.stringify({ success: true, plan: refreshed || plan, message: 'Multi-batch campaign resumed without duplicates.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'cancel') {
          plan.status = 'cancelled';
          plan.nextBatchAtUtc = null;
          plan.updatedAt = nowIso;
          for (const sl of plan.batches || []) {
            if (sl.batchId && (sl.status === 'sending' || sl.status === 'retrying' || sl.status === 'paused')) {
              const bDoc = await getD1Doc(env.DB, 'newsletterBatches', sl.batchId);
              if (bDoc) {
                bDoc.status = 'cancelled';
                bDoc.chunkState = 'cancelled';
                if (Array.isArray(bDoc.recipients)) {
                  bDoc.recipients.forEach((r: any) => {
                    if (r.status === 'pending' || r.status === 'retrying' || r.status === 'processing') r.status = 'cancelled';
                  });
                }
                recomputeBatchCountersWorker(bDoc);
                bDoc.updatedAt = nowIso;
                await saveD1Doc(env.DB, 'newsletterBatches', sl.batchId, bDoc);
              }
              sl.status = 'cancelled';
            } else if (sl.status === 'pending' || sl.status === 'scheduled') {
              sl.status = 'cancelled';
              sl.pendingCount = 0;
            }
          }
          await saveD1Doc(env.DB, 'newsletterBatchCampaigns', planId, plan);
          await syncMultiBatchPlanLedgerWorker(env.DB, plan);
          return new Response(JSON.stringify({ success: true, plan, message: 'Multi-batch campaign cancelled. Sent deliveries preserved.' }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        if (action === 'retry-failed') {
          if (!(env.RESEND_API_KEY || '').trim()) {
            return new Response(JSON.stringify({ success: false, code: 'RESEND_KEY_MISSING', error: 'RESEND_API_KEY is not configured.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const r = await retryFailedPlanWorker(env, plan, url.origin, ctx);
          return new Response(JSON.stringify({
            success: true,
            plan: r.plan,
            retriedCount: r.retriedCount,
            message: r.retriedCount > 0 ? `Retrying ${r.retriedCount} failed recipients across batches.` : 'No failed recipients remaining.'
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.endsWith('/cancel') && path.includes('/api/newsletter/batches/') && method === 'POST') {
      try {
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').replace('/cancel', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (!batch) {
          return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const nowIso = new Date().toISOString();
        batch.status = 'cancelled';
        batch.chunkState = 'cancelled';
        if (Array.isArray(batch.recipients)) {
          batch.recipients.forEach((r: any) => {
            if (r.status === 'pending' || r.status === 'retrying' || r.status === 'processing') {
              r.status = 'cancelled';
            }
          });
        }
        recomputeBatchCountersWorker(batch);
        batch.updatedAt = nowIso;
        await saveD1Doc(env.DB, 'newsletterBatches', batchId, batch);
        return new Response(JSON.stringify({ success: true, message: `Batch ${batchId} cancelled.` }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/newsletter/batches/') && method === 'GET') {
      try {
        const batchId = decodeURIComponent(path.replace('/api/newsletter/batches/', '').trim());
        const batch = await getD1Doc(env.DB, 'newsletterBatches', batchId);
        if (batch) {
          return new Response(JSON.stringify({ success: true, batch }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({ success: false, error: 'Batch not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // 2. COPYRIGHT CERTIFICATES ENDPOINTS (Cloudflare D1 Authoritative)
    // ------------------------------------------------------------------------
    if (path === '/api/copyright' && method === 'GET') {
      try {
        if (env.DB && env.DB.prepare) {
          await ensureD1Tables(env.DB);
          const suppMap = await getD1SuppressionMap(env.DB);
          const rawCr = await getAllD1CopyrightUnified(env.DB);
          const hydratedCr = await hydrateBackupCopyrightInD1(env.DB, rawCr, suppMap);
          const finalRecords = reconcileCopyrightRecords(hydratedCr.records, suppMap);
          return new Response(JSON.stringify({
            success: true,
            runtime: 'cloudflare-worker',
            databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
            d1Configured: true,
            r2Configured: Boolean(env.R2_BUCKET),
            count: finalRecords.length,
            activeCount: finalRecords.filter((r: any) => r?.status === 'Active' || r?.status === 'Official Registration Supplied').length,
            revokedCount: finalRecords.filter((r: any) => r?.status === 'Revoked').length,
            documentNumbers: finalRecords.map((r: any) => r.documentNumber).filter(Boolean),
            timestamp: new Date().toISOString()
          }), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({
          success: false,
          code: 'D1_BINDING_MISSING',
          databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
          d1Configured: false,
          error: 'Cloudflare D1 binding (DB) is missing.'
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/copyright/generate-doc-number' && method === 'POST') {
      try {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        await ensureD1Tables(env.DB);
        const body = await request.json().catch(() => ({}));
        const year = parseInt(String((body as any)?.year || ''), 10) || new Date().getFullYear();
        const suppMap = await getD1SuppressionMap(env.DB);
        const rawCr = await getAllD1CopyrightUnified(env.DB);
        const hydratedCr = await hydrateBackupCopyrightInD1(env.DB, rawCr, suppMap);
        const allRecords = reconcileCopyrightRecords(hydratedCr.records, suppMap);
        const { documentNumber, sequence } = getNextAvailableCopyrightDocNumberWorker(allRecords, year);
        return new Response(JSON.stringify({ success: true, documentNumber, sequence }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/copyright/records') {
      if (method === 'GET') {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const suppMap = await getD1SuppressionMap(env.DB);
          const rawCr = await getAllD1CopyrightUnified(env.DB);
          const hydratedCr = await hydrateBackupCopyrightInD1(env.DB, rawCr, suppMap);
          const finalRecords = reconcileCopyrightRecords(hydratedCr.records, suppMap);

          return new Response(JSON.stringify({
            success: true,
            count: finalRecords.length,
            records: finalRecords
          }), {
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-cache, no-store, must-revalidate',
              ...corsHeaders
            }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'POST') {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const body = await request.json().catch(() => ({}));
          const record = (body as any)?.record || body;
          if (!record || !record.workTitle) {
            return new Response(JSON.stringify({ success: false, error: 'Invalid record schema: workTitle is required.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }

          const suppMap = await getD1SuppressionMap(env.DB);
          const allRecords = reconcileCopyrightRecords(await getAllD1CopyrightUnified(env.DB), suppMap);
          const targetId = record.id || `tg_cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          let documentNumber = String(record.documentNumber || '').trim();
          const normIncoming = normalizeCopyrightDocNumberKey(documentNumber);
          const collides = documentNumber
            ? allRecords.some((r: any) => r.id !== targetId && normalizeCopyrightDocNumberKey(r.documentNumber) === normIncoming)
            : false;

          if (!documentNumber || collides) {
            const recordYear = (record.dateCreated ? new Date(record.dateCreated).getFullYear() : new Date().getFullYear()) || new Date().getFullYear();
            documentNumber = getNextAvailableCopyrightDocNumberWorker(allRecords.filter((r: any) => r.id !== targetId), recordYear).documentNumber;
          }

          const nowIso = new Date().toISOString();
          const recordToSave = {
            ...record,
            id: targetId,
            documentNumber,
            verificationUrl: `https://tonygists.name.ng/copyright/verify/${documentNumber}`,
            createdAt: record.createdAt || nowIso,
            updatedAt: nowIso
          };

          await saveD1CopyrightRecord(env.DB, recordToSave);
          return new Response(JSON.stringify({ success: true, record: recordToSave }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    // Revoke / Archive / Single copyright record routes
    if (path.startsWith('/api/copyright/records/')) {
      const subPath = decodeURIComponent(path.replace('/api/copyright/records/', '')).trim();
      const isRevoke = method === 'POST' && subPath.endsWith('/revoke');
      const isArchive = method === 'POST' && subPath.endsWith('/archive');
      const rawId = subPath.replace(/\/revoke$/, '').replace(/\/archive$/, '').trim();

      if (isRevoke) {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const existing = await findD1CopyrightRecord(env.DB, rawId);
          if (!existing) {
            return new Response(JSON.stringify({ success: false, error: 'Copyright record not found for revocation.' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const body = await request.json().catch(() => ({}));
          const reason = String((body as any)?.reason || 'Revoked by authorized Super Admin');
          const { actor } = await getAuthorizedWorkerAdmin(request, env);
          const reqEmail = String(actor || 'tonygists@gmail.com').trim().toLowerCase();
          const nowIso = new Date().toISOString();
          const updatedRecord = {
            ...existing,
            status: 'Revoked',
            statusReason: reason,
            revokedAt: nowIso,
            revokedByEmail: reqEmail,
            updatedAt: nowIso,
            version: (existing.version || 1) + 1,
            auditLogs: [
              {
                id: `log_${Date.now()}`,
                documentNumber: existing.documentNumber,
                action: 'revoked',
                timestamp: nowIso,
                performedByEmail: reqEmail,
                details: `Certificate revoked: ${reason}`
              },
              ...(existing.auditLogs || [])
            ]
          };
          await saveD1CopyrightRecord(env.DB, updatedRecord);
          return new Response(JSON.stringify({ success: true, record: updatedRecord }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (isArchive) {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const existing = await findD1CopyrightRecord(env.DB, rawId);
          if (!existing) {
            return new Response(JSON.stringify({ success: false, error: 'Copyright record not found for archiving.' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const body = await request.json().catch(() => ({}));
          const { actor } = await getAuthorizedWorkerAdmin(request, env);
          const reqEmail = String(actor || 'tonygists@gmail.com').trim().toLowerCase();
          const nowIso = new Date().toISOString();
          const updatedRecord = {
            ...existing,
            status: 'Archived',
            updatedAt: nowIso,
            auditLogs: [
              {
                id: `log_${Date.now()}`,
                documentNumber: existing.documentNumber,
                action: 'archived',
                timestamp: nowIso,
                performedByEmail: reqEmail,
                details: 'Record archived'
              },
              ...(existing.auditLogs || [])
            ]
          };
          await saveD1CopyrightRecord(env.DB, updatedRecord);
          return new Response(JSON.stringify({ success: true, record: updatedRecord }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'GET') {
        try {
          if (env.DB && env.DB.prepare) {
            await ensureD1Tables(env.DB);
            const matched = await findD1CopyrightRecord(env.DB, rawId);
            if (matched) {
              return new Response(JSON.stringify({ success: true, record: matched }), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
          }
          return new Response(JSON.stringify({ success: false, error: 'Record not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'PUT' || method === 'PATCH') {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const body = await request.json().catch(() => ({}));
          const record = (body as any)?.record || body;
          const existing = await findD1CopyrightRecord(env.DB, rawId);
          const nowIso = new Date().toISOString();
          const recordToSave = { ...(existing || {}), ...record, id: existing?.id || rawId, updatedAt: nowIso };
          await saveD1CopyrightRecord(env.DB, recordToSave);
          return new Response(JSON.stringify({ success: true, record: recordToSave }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'DELETE') {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          await ensureD1Tables(env.DB);
          const { actor } = await getAuthorizedWorkerAdmin(request, env);
          const adminActor = String(actor || 'admin').trim().toLowerCase();
          await deleteD1CopyrightRecord(env.DB, rawId, adminActor);
          return new Response(JSON.stringify({ success: true, message: `Record ${rawId} permanently deleted.` }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    // Send Copyright Certificate Email Endpoint
    if (path === '/api/copyright/send-email' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const { recipientEmail, recipientName, workTitle, documentNumber, customMessage, verificationUrl } = body as any;
        if (!recipientEmail || !documentNumber) {
          return new Response(JSON.stringify({ success: false, error: 'recipientEmail and documentNumber are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        const finalRecipientName = detectRecipientNameFromEmailWorker(recipientEmail, recipientName);
        const verifyLink = verificationUrl || `https://tonygists.name.ng/copyright/verify/${documentNumber}`;
        const emailSubject = `Tonygists Copyright Documentation — ${workTitle || documentNumber}`;
        const emailHtml = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #ffffff; border: 2px solid #e2e8f0; border-radius: 16px;">
            <div style="text-align: center; border-bottom: 2px solid #7c3aed; padding-bottom: 16px; margin-bottom: 20px;">
              <h2 style="color: #4c1d95; margin: 0 0 4px 0;">TONYGISTS MEDIA & TECH HUB</h2>
              <p style="color: #64748b; font-size: 12px; margin: 0; text-transform: uppercase;">Digital Documentation & Intellectual Property Record Desk</p>
            </div>
            <h3 style="color: #1e293b; margin-top: 0;">Copyright Documentation Certificate Issued</h3>
            <p style="color: #334155; font-size: 14px; line-height: 1.6;">Dear <strong>${escapeHtml(finalRecipientName)}</strong>,</p>
            <p style="color: #334155; font-size: 14px; line-height: 1.6;">An official Tonygists Copyright Documentation record has been created for your copyrighted work:</p>
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin: 20px 0;">
              <table style="width: 100%; font-size: 13px; color: #1e293b;">
                <tr><td style="padding: 4px 0; color: #64748b; width: 140px;"><strong>Document Number:</strong></td><td style="padding: 4px 0; font-family: monospace; font-weight: bold; color: #7c3aed;">${escapeHtml(documentNumber)}</td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;"><strong>Work Title:</strong></td><td style="padding: 4px 0; font-weight: bold;">${escapeHtml(workTitle || 'N/A')}</td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;"><strong>Intended Recipient:</strong></td><td style="padding: 4px 0;">${escapeHtml(finalRecipientName)}</td></tr>
              </table>
            </div>
            ${customMessage ? `<div style="background: #ede9fe; border-left: 4px solid #7c3aed; padding: 12px 16px; margin: 20px 0; border-radius: 0 8px 8px 0;"><p style="color: #4c1d95; font-size: 13px; margin: 0; font-style: italic;">"${escapeHtml(customMessage)}"</p></div>` : ''}
            <div style="text-align: center; margin: 24px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
              <p style="margin: 0 0 8px 0; font-size: 10px; font-family: monospace; font-weight: bold; color: #4c1d95; text-transform: uppercase; letter-spacing: 1px;">Official Authorized Signatory & Seal</p>
              <img src="https://tonygists.name.ng/tonygists-copyright-signature.svg" alt="Tonygists Official Copyright Signature Seal" style="max-width: 100%; width: 360px; height: auto; border: 0;" />
            </div>
            <div style="text-align: center; margin: 28px 0;">
              <a href="${escapeHtml(verifyLink)}" style="background: #7c3aed; color: #ffffff; padding: 12px 28px; text-decoration: none; font-weight: bold; font-size: 14px; border-radius: 10px; display: inline-block;">View & Verify Official Certificate Online</a>
            </div>
            <div style="background: #fef9c3; border: 1px solid #fef08a; padding: 14px; border-radius: 8px; font-size: 11px; color: #713f12; line-height: 1.6; margin-top: 24px;">
              <strong style="display: block; text-transform: uppercase; font-size: 11px; margin-bottom: 8px; color: #854d0e;">MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION</strong>
              <p style="margin: 0 0 6px 0;">This document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.</p>
              <p style="margin: 0 0 6px 0;">This document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.</p>
              <p style="margin: 0;">The legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.</p>
            </div>
          </div>
        `;
        const sendRes = await sendEmailViaResendWorker(env, {
          to: recipientEmail,
          subject: emailSubject,
          html: emailHtml,
          from: env.RESEND_FROM_EMAIL || undefined
        });
        if (!sendRes.success) {
          return new Response(JSON.stringify({ success: false, code: sendRes.code, error: sendRes.error || 'Failed to dispatch email.' }), {
            status: sendRes.code === 'RESEND_KEY_MISSING' ? 503 : 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        return new Response(JSON.stringify({
          success: true,
          messageId: sendRes.messageId,
          message: `Certificate documentation email dispatched successfully to ${recipientEmail} via Resend.`
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Copyright Audit Log Endpoint (Public click/print/download telemetry persisted to D1)
    if (path === '/api/copyright/audit-log' && method === 'POST') {
      try {
        const body: any = await request.json().catch(() => ({}));
        const {
          documentNumber, action, details, performedByEmail,
          ipAddress: customIp, device: customDevice, location: customLocation,
          browser: customBrowser, os: customOs, userAgent: customUa, referrer: customRef
        } = body || {};
        if (!documentNumber || !action) {
          return new Response(JSON.stringify({ success: false, error: 'documentNumber and action are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        if (env.DB && env.DB.prepare) {
          await ensureD1Tables(env.DB);
          const record = await findD1CopyrightRecord(env.DB, documentNumber);
          if (record) {
            const ua = customUa || request.headers.get('user-agent') || '';
            const parsed = parseClientDeviceWorker(ua);
            const newLog = {
              id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              documentNumber: record.documentNumber || documentNumber,
              action,
              details: details || action,
              timestamp: new Date().toISOString(),
              performedByEmail: performedByEmail || (action === 'link_clicked' || action === 'verified_scanned' ? 'Public Visitor / Recipient' : 'system'),
              ipAddress: (customIp && customIp !== '127.0.0.1' && customIp !== '::1') ? customIp : resolveClientIpWorker(request),
              device: customDevice || parsed.device,
              browser: customBrowser || parsed.browser,
              os: customOs || parsed.os,
              location: resolveClientLocationWorker(request, customLocation),
              userAgent: ua,
              referrer: String(customRef || request.headers.get('referer') || 'Direct Link / System')
            };
            const updatedRecord = { ...record, auditLogs: [newLog, ...(record.auditLogs || [])] };
            await saveD1CopyrightRecord(env.DB, updatedRecord);
          }
        }
        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Public verification endpoint
    if (path.startsWith('/api/copyright/verify/')) {
      const docNumber = decodeURIComponent(path.replace('/api/copyright/verify/', '').trim());
      if (env.DB && env.DB.prepare) {
        await ensureD1Tables(env.DB);
      }
      const matchedRecord = await findD1CopyrightRecord(env.DB, docNumber);

      if (matchedRecord) {
        const verifiedAt = new Date().toISOString();
        if (env.DB && env.DB.prepare) {
          try {
            const ua = request.headers.get('user-agent') || '';
            const parsed = parseClientDeviceWorker(ua);
            const clickLog = {
              id: `log_click_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              documentNumber: matchedRecord.documentNumber || docNumber,
              action: 'link_clicked',
              details: 'Verification link clicked and public certificate viewed',
              timestamp: verifiedAt,
              performedByEmail: 'Public Visitor / Recipient',
              ipAddress: resolveClientIpWorker(request),
              device: parsed.device,
              browser: parsed.browser,
              os: parsed.os,
              location: resolveClientLocationWorker(request),
              userAgent: ua,
              referrer: String(request.headers.get('referer') || 'Direct Verification Link / QR Code')
            };
            const updatedRecord = { ...matchedRecord, auditLogs: [clickLog, ...(matchedRecord.auditLogs || [])] };
            await saveD1CopyrightRecord(env.DB, updatedRecord);
          } catch {}
        }

        const isRevoked = matchedRecord.status === 'Revoked';
        const maskedIntendedEmail = matchedRecord.intendedFor?.email
          ? String(matchedRecord.intendedFor.email).replace(/(.{2})(.*)(@.*)/, '$1***$3')
          : '';
        return new Response(JSON.stringify({
          valid: !isRevoked,
          status: matchedRecord.status,
          record: {
            ...matchedRecord,
            intendedFor: matchedRecord.intendedFor
              ? { ...matchedRecord.intendedFor, email: maskedIntendedEmail }
              : matchedRecord.intendedFor
          },
          message: isRevoked
            ? 'REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION.'
            : 'Official Tonygists Documentation record verified successfully.',
          verifiedAt
        }), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'private, no-cache, no-store, must-revalidate',
            ...corsHeaders
          }
        });
      }

      return new Response(JSON.stringify({
        valid: false,
        message: 'No official Tonygists Copyright Documentation record matches this document number.',
        verifiedAt: new Date().toISOString()
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Certificate Download & View Endpoints (Serving PDF from Cloudflare R2, data URL, or safe fallback)
    if (path.startsWith('/api/copyright/certificate/')) {
      const isView = path.endsWith('/view');
      const docNumberPart = path
        .replace('/api/copyright/certificate/', '')
        .replace(/\/download$/, '')
        .replace(/\/view$/, '')
        .trim();

      if (env.DB && env.DB.prepare) {
        await ensureD1Tables(env.DB);
      }
      const targetRecord = await findD1CopyrightRecord(env.DB, docNumberPart);
      if (!targetRecord) {
        return new Response(JSON.stringify({
          success: false,
          error: 'No official Tonygists Copyright Documentation record matches this document number.',
          documentNumber: decodeURIComponent(docNumberPart)
        }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      const docNum = targetRecord.documentNumber || decodeURIComponent(docNumberPart);
      const recordYear = targetRecord.dateCreated ? new Date(targetRecord.dateCreated).getFullYear() : new Date().getFullYear();
      const version = targetRecord.certificate_version || targetRecord.version || 1;

      if (env.R2_BUCKET && env.R2_BUCKET.get) {
        const urlUploadMatch = String(targetRecord.certificate_file_url || '').match(/\/uploads\/([^/?#]+)/i);
        const uploadedFile = urlUploadMatch ? urlUploadMatch[1] : null;
        const candidateKeys = [
          targetRecord.r2ObjectKey,
          `copyright/certificates/${recordYear}/${docNum}.pdf`,
          `copyright-certificates/${docNum}/certificate-v${version}.pdf`,
          uploadedFile ? `uploads/${uploadedFile}` : null,
          uploadedFile ? `certificates/${uploadedFile}` : null,
          `certificates/${docNum}.pdf`,
          `uploads/${docNum}.pdf`,
          `TonyGists-Copyright-Certificate-${docNum}.pdf`,
          `uploads/TonyGists-Copyright-Certificate-${docNum}.pdf`,
          `certificates/TonyGists-Copyright-Certificate-${docNum}.pdf`
        ].filter(Boolean) as string[];

        for (const key of candidateKeys) {
          try {
            const object = await env.R2_BUCKET.get(key);
            if (object) {
              const headers = new Headers();
              if (typeof object.writeHttpMetadata === 'function') {
                object.writeHttpMetadata(headers);
              }
              headers.set('Content-Type', 'application/pdf');
              headers.set('Content-Disposition', `${isView ? 'inline' : 'attachment'}; filename="TonyGists-Copyright-Certificate-${docNum}.pdf"`);
              headers.set('Access-Control-Allow-Origin', '*');
              const bodyPayload = object.body ?? (typeof object.arrayBuffer === 'function' ? await object.arrayBuffer() : null);
              if (bodyPayload !== null) {
                return new Response(bodyPayload, { headers });
              }
            }
          } catch {}
        }
      }

      const dataUrlBytes = decodeDataUrlPdfBytesWorker(String(targetRecord.certificate_file_url || ''));
      if (dataUrlBytes) {
        return new Response(dataUrlBytes, {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `${isView ? 'inline' : 'attachment'}; filename="TonyGists-Copyright-Certificate-${docNum}.pdf"`,
            'Access-Control-Allow-Origin': '*'
          }
        });
      }

      const fileUrl = String(targetRecord.certificate_file_url || '');
      if (/^https?:\/\//i.test(fileUrl) && !/ais-dev-.*\.run\.app/i.test(fileUrl)) {
        return Response.redirect(fileUrl, 302);
      }

      return new Response(JSON.stringify({
        error: 'Certificate PDF not yet stored in R2 for this record. Please click Regenerate Certificate in the Super Admin dashboard.',
        documentNumber: docNum
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // ------------------------------------------------------------------------
    // 3. APP STORE API
    // ------------------------------------------------------------------------
    if (path === '/api/apps' && method === 'GET') {
      try {
        const showAll = url.searchParams.get('all') === 'true';
        let query = 'SELECT * FROM apps';
        if (!showAll) {
          query += ' WHERE is_deleted = 0 AND is_published = 1';
        }
        query += ' ORDER BY created_at DESC';
        
        let apps: any[] = [];
        if (env.DB && env.DB.prepare) {
          const res = await env.DB.prepare(query).all();
          apps = res.results || [];
        }
        return new Response(JSON.stringify(apps), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // App Download APK counter
    if (path.startsWith('/api/apps/') && path.endsWith('/download') && method === 'POST') {
      const parts = path.split('/');
      const appId = parts[3];
      if (env.DB && env.DB.prepare) {
        await env.DB.prepare('UPDATE apps SET downloads_count = downloads_count + 1 WHERE id = ?').bind(appId).run();
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Serve R2 Object Directly (/uploads/*, /api/uploads/*, /apps/* with legacy certificates/ fallback)
    if (path.startsWith('/uploads/') || path.startsWith('/api/uploads/') || path.startsWith('/apps/')) {
      const objectKey = path.startsWith('/api/uploads/')
        ? `uploads/${path.slice('/api/uploads/'.length)}`
        : (path.startsWith('/') ? path.slice(1) : path);
      if (env.R2_BUCKET && env.R2_BUCKET.get) {
        let object = await env.R2_BUCKET.get(objectKey);
        if (!object && (path.startsWith('/uploads/') || path.startsWith('/api/uploads/'))) {
          const legacyName = path.replace(/^\/(?:api\/)?uploads\//, '');
          object = await env.R2_BUCKET.get(`certificates/${legacyName}`);
        }
        if (object) {
          const headers = new Headers();
          object.writeHttpMetadata(headers);
          if (!headers.get('Content-Type') || headers.get('Content-Type') === 'application/octet-stream') {
            headers.set('Content-Type', inferMimeTypeFromKeyWorker(objectKey, 'application/octet-stream'));
          }
          if (!headers.get('Cache-Control')) {
            headers.set('Cache-Control', 'public, max-age=31536000');
          }
          headers.set('etag', object.httpEtag);
          headers.set('Access-Control-Allow-Origin', '*');
          headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
          headers.set('X-Content-Type-Options', 'nosniff');
          return new Response(object.body, { headers });
        }
      }
      if (path.startsWith('/api/uploads/')) {
        return new Response(JSON.stringify({ success: false, error: 'Uploaded asset not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // 3B. DEDICATED /api/html-snippets* ENDPOINTS (D1 AUTHORITATIVE PERSISTENCE)
    // ------------------------------------------------------------------------
    if (path === '/api/html-snippets' || path.startsWith('/api/html-snippets/')) {
      const noCacheHeaders = {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        ...corsHeaders
      };
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Cloudflare D1 database binding (DB) is unavailable.' }), {
          status: 503,
          headers: noCacheHeaders
        });
      }
      await ensureD1Tables(env.DB);
      const subParts = path.replace(/^\/api\/html-snippets\/?/, '').split('/').filter(Boolean);
      const snippetId = subParts[0];
      const isStatusRoute = subParts[1] === 'status';

      if (method === 'GET') {
        if (snippetId && !isStatusRoute) {
          const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', snippetId).first();
          if (!row?.data) {
            return new Response(JSON.stringify({ error: 'HTML snippet not found.' }), { status: 404, headers: noCacheHeaders });
          }
          return new Response(row.data, { headers: noCacheHeaders });
        }
        const items = await getAllD1CollectionDocs(env.DB, 'html_snippets');
        return new Response(JSON.stringify(items), { headers: noCacheHeaders });
      }

      if (method === 'DELETE') {
        try {
          const queryId = url.searchParams.get('id');
          let bodyData: any = null;
          try { bodyData = await request.clone().json(); } catch {}
          const rawTarget = snippetId || queryId || bodyData?.id || '';
          const targetId = rawTarget ? decodeURIComponent(String(rawTarget)).trim() : '';

          if (!targetId) {
            return new Response(JSON.stringify({ success: false, error: 'HTML snippet ID is required for deletion.' }), {
              status: 400,
              headers: noCacheHeaders
            });
          }

          const existingRow = await env.DB.prepare('SELECT id FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).first();
          if (!existingRow) {
            return new Response(JSON.stringify({ success: false, error: 'The selected HTML record does not exist.' }), {
              status: 404,
              headers: noCacheHeaders
            });
          }

          await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).run();
          const remainingRow = await env.DB.prepare('SELECT id FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).first();
          if (remainingRow) {
            return new Response(JSON.stringify({ success: false, error: 'Unable to delete HTML code. Please try again.' }), {
              status: 500,
              headers: noCacheHeaders
            });
          }

          return new Response(JSON.stringify({ success: true, id: targetId, message: 'HTML code deleted successfully.' }), { headers: noCacheHeaders });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: 'Unable to delete HTML code. Please try again.', details: err?.message }), {
            status: 500,
            headers: noCacheHeaders
          });
        }
      }

      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
        try {
          const body: any = await request.json().catch(() => null);
          if (!body || typeof body !== 'object') {
            return new Response(JSON.stringify({ success: false, error: 'Invalid JSON request body.' }), { status: 400, headers: noCacheHeaders });
          }
          const targetId = String(snippetId || body.id || `snippet_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`).trim();
          const existingRow = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).first();
          let existingDoc: any = null;
          if (existingRow?.data) {
            try { existingDoc = JSON.parse(existingRow.data); } catch {}
          }

          if (isStatusRoute && !existingDoc && !body.code) {
            return new Response(JSON.stringify({ success: false, error: 'HTML snippet not found for status toggle.' }), { status: 404, headers: noCacheHeaders });
          }

          const { actor } = await getAuthorizedWorkerAdmin(request, env);
          const validation = validateAndBuildHtmlSnippetSave({
            id: targetId,
            payload: body,
            existing: existingDoc,
            toggleOnly: isStatusRoute,
            adminActor: actor || 'admin'
          });

          if (!validation.ok) {
            return new Response(JSON.stringify({
              success: false,
              error: validation.error,
              conflict: validation.conflict || false,
              latest: validation.latest
            }), { status: validation.status, headers: noCacheHeaders });
          }

          const serialized = JSON.stringify(validation.snippet);
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('html_snippets', targetId, serialized, validation.snippet.updatedAt).run();

          const verifyRow = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).first();
          if (!verifyRow?.data) {
            return new Response(JSON.stringify({ success: false, error: 'D1 write verification failed: record not present after write.' }), {
              status: 500,
              headers: noCacheHeaders
            });
          }

          return new Response(JSON.stringify({ success: true, snippet: JSON.parse(verifyRow.data) }), {
            status: method === 'POST' && !snippetId ? 201 : 200,
            headers: noCacheHeaders
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err?.message || 'Failed to save HTML snippet to D1.' }), {
            status: 500,
            headers: noCacheHeaders
          });
        }
      }
    }

    // ------------------------------------------------------------------------
    // 3.9 PUBLIC VERIFIED BANK ACCOUNTS ENDPOINT (/api/bank-accounts/public)
    // ------------------------------------------------------------------------
    if (path === '/api/bank-accounts/public' && method === 'GET') {
      try {
        let items: any[] = [];
        if (env.DB && env.DB.prepare) {
          await ensureD1Tables(env.DB);
          items = await getAllD1CollectionDocs(env.DB, 'bank_accounts');
        }
        const accounts = filterPublicBankAccounts(items);
        return new Response(JSON.stringify({ success: true, accounts }), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            ...corsHeaders,
          },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, accounts: [], error: err?.message || 'Failed to load public bank accounts.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...corsHeaders,
          },
        });
      }
    }

    // ------------------------------------------------------------------------
    // 4. DATA ENDPOINTS (/api/data/*)
    // ------------------------------------------------------------------------
    if (path.startsWith('/api/data/')) {
      const segments = path.replace('/api/data/', '').split('/').filter(Boolean);
      const collectionName = segments[0];
      const docId = segments[1];

      const isPublicCollection = PUBLIC_CACHEABLE_COLLECTIONS.has(collectionName);
      const cacheHeader = isPublicCollection 
        ? 'public, max-age=120, s-maxage=600, stale-while-revalidate=86400'
        : 'private, no-cache, no-store, must-revalidate';

      if (method === 'GET') {
        if (docId) {
          if (env.DB && env.DB.prepare) {
            try {
              const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind(collectionName, docId).first();
              if (row && row.data) {
                if (collectionName === 'bank_accounts') {
                  const { isAdmin } = await getAuthorizedWorkerAdmin(request, env);
                  const parsed = JSON.parse(row.data);
                  if (!isAdmin) {
                    const pubDoc = filterPublicBankAccounts([parsed])[0];
                    if (!pubDoc) {
                      return new Response(JSON.stringify({ error: 'Document not found' }), { status: 404, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders } });
                    }
                    return new Response(JSON.stringify(pubDoc), {
                      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
                    });
                  }
                }
                if (collectionName === 'gallery_sections' || collectionName === 'gallery_images') {
                  const { isAdmin } = await getAuthorizedWorkerAdmin(request, env);
                  const parsed = JSON.parse(row.data);
                  if (!isAdmin && collectionName === 'gallery_sections' && !isGallerySectionPublic(parsed)) {
                    return new Response(JSON.stringify({ error: 'Document not found' }), { status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
                  }
                  if (!isAdmin && collectionName === 'gallery_images') {
                    const pubSecs = new Set((await getAllD1CollectionDocs(env.DB, 'gallery_sections')).filter(isGallerySectionPublic).map((s: any) => s.id));
                    if (!isGalleryImagePublic(parsed, pubSecs)) {
                      return new Response(JSON.stringify({ error: 'Document not found' }), { status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
                    }
                  }
                }
                return new Response(row.data, {
                  headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
                });
              }
            } catch (e) {}
          }

          if (collectionName === 'copyright_records') {
            const cleanDoc = docId.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();
            const match = AUTHORITATIVE_COPYRIGHT_RECORDS.find((r: any) => 
              r.id === docId || 
              (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc)
            );
            if (match) {
              return new Response(JSON.stringify(match), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
              });
            }
          }

          if (collectionName === 'subscribers') {
            if (!env.DB || !env.DB.prepare) {
              return new Response(JSON.stringify({ error: 'Database unavailable.' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const cleanTarget = docId.trim().toLowerCase();
            const rawSubs = await getAllD1SubscribersUnified(env.DB);
            const suppressionMap = await getD1SuppressionMap(env.DB);
            const reconciled = reconcileSubscribers(rawSubs, suppressionMap);
            const match = reconciled.find((s: any) =>
              (s.id && String(s.id).toLowerCase() === cleanTarget) ||
              (s.email && String(s.email).toLowerCase() === cleanTarget)
            );
            if (match) {
              return new Response(JSON.stringify(match), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
              });
            }
          }

          return new Response(JSON.stringify({ error: 'Document not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } else {
          // List collection
          let items: any[] = [];
          if (env.DB && env.DB.prepare) {
            await ensureD1Tables(env.DB);
            items = collectionName === 'subscribers'
              ? await getAllD1SubscribersUnified(env.DB)
              : await getAllD1CollectionDocs(env.DB, collectionName);
          }

          if (collectionName === 'bank_accounts') {
            const { isAdmin } = await getAuthorizedWorkerAdmin(request, env);
            const bankList = isAdmin ? items : filterPublicBankAccounts(items);
            return new Response(JSON.stringify(bankList), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, no-cache, must-revalidate', ...corsHeaders }
            });
          }

          if (collectionName === 'gallery_sections' || collectionName === 'gallery_images') {
            const { isAdmin } = await getAuthorizedWorkerAdmin(request, env);
            if (!isAdmin) {
              if (collectionName === 'gallery_sections') {
                items = items.filter(isGallerySectionPublic);
              } else {
                const pubSecs = new Set((await getAllD1CollectionDocs(env.DB, 'gallery_sections')).filter(isGallerySectionPublic).map((s: any) => s.id));
                items = items.filter((img: any) => isGalleryImagePublic(img, pubSecs));
              }
            }
          }

          if (collectionName === 'subscribers') {
            if (!env.DB || !env.DB.prepare) {
              return new Response(JSON.stringify({ error: 'Database unavailable.' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const suppressionMap = await getD1SuppressionMap(env.DB);
            const hydrated = await hydrateBackupSubscribersInD1(env.DB, items, suppressionMap);
            const reconciled = reconcileSubscribers(hydrated.subs, hydrated.suppressionMap);
            return new Response(JSON.stringify(reconciled), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          if (collectionName === 'copyright_records') {
            const reconciled = reconcileCopyrightRecords(items);
            return new Response(JSON.stringify(reconciled), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          if (items.length > 0) {
            return new Response(JSON.stringify(items), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          return new Response(JSON.stringify([]), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
          });
        }
      }

      if (method === 'PUT' || method === 'POST' || method === 'PATCH') {
        try {
          if (!env.DB || !env.DB.prepare) {
            return new Response(JSON.stringify({ success: false, error: 'Database binding (DB) unavailable.' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const body = await request.json().catch(() => null);
          if (!body || typeof body !== 'object') {
            return new Response(JSON.stringify({ success: false, error: 'Invalid JSON body.' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          }
          const targetId = docId || (body as any)?.id || `doc_${Date.now()}`;
          await ensureD1Tables(env.DB);

          if (collectionName === 'html_snippets') {
            const existingRow = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', targetId).first();
            let existingDoc: any = null;
            if (existingRow?.data) {
              try { existingDoc = JSON.parse(existingRow.data); } catch {}
            }
            const { actor } = await getAuthorizedWorkerAdmin(request, env);
            const validation = validateAndBuildHtmlSnippetSave({
              id: targetId,
              payload: body,
              existing: existingDoc,
              adminActor: actor || 'admin'
            });
            if (!validation.ok) {
              return new Response(JSON.stringify({
                success: false,
                error: validation.error,
                conflict: validation.conflict || false,
                latest: validation.latest
              }), {
                status: validation.status,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('html_snippets', targetId, JSON.stringify(validation.snippet), validation.snippet.updatedAt).run();
            return new Response(JSON.stringify(validation.snippet), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
            });
          }

          if (collectionName === 'site_settings') {
            const existingRow = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('site_settings', targetId).first();
            let existingDoc: any = null;
            if (existingRow?.data) {
              try { existingDoc = JSON.parse(existingRow.data); } catch {}
            }
            const validation = sanitizeAndValidateSiteSettingsPayload(body as any, existingDoc, targetId);
            if (!validation.ok) {
              return new Response(JSON.stringify({
                success: false,
                error: validation.error,
              }), {
                status: validation.status,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('site_settings', targetId, JSON.stringify(validation.settings), validation.settings.updatedAt).run();
            return new Response(JSON.stringify(validation.settings), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
            });
          }

          if (collectionName === 'subscribers') {
            const email = normalizeNewsletterEmail((body as any)?.email);
            const incomingStatus = String((body as any)?.status || '').trim().toLowerCase();
            const isSuppressing = (body as any)?.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(incomingStatus);
            if (email) {
              const suppressionMap = await getD1SuppressionMap(env.DB);
              if (!isSuppressing && suppressionMap.has(email)) {
                return new Response(JSON.stringify({
                  success: false,
                  suppressed: true,
                  error: 'Email is in the permanent suppression registry and cannot be reactivated via /api/data/subscribers.'
                }), {
                  status: 409,
                  headers: { 'Content-Type': 'application/json', ...corsHeaders }
                });
              }
              if (isSuppressing) {
                await recordD1Suppression(
                  env.DB,
                  email,
                  NEWSLETTER_INELIGIBLE_STATUSES.has(incomingStatus) ? incomingStatus : 'unsubscribed',
                  'admin_data_update'
                );
              }
            }
          }
          let docBody: any = body;
          if (collectionName === 'comments' && !docId && docBody && !docBody.isSample) {
            const spamCheck = analyzeCommentSpam(
              String(docBody.content || ''),
              String(docBody.authorName || ''),
              String(docBody.authorEmail || '')
            );
            docBody = {
              ...docBody,
              id: targetId,
              spamScore: spamCheck.spamScore,
              spamReasons: spamCheck.reasons,
              isSpam: spamCheck.isSpam,
              isReadByAdmin: false,
              isApproved: spamCheck.isSpam ? false : (docBody.isApproved !== false),
              status: spamCheck.isSpam ? 'spam' : (docBody.status || 'published')
            };
          }
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at) 
            VALUES (?, ?, ?, ?) 
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind(collectionName, targetId, JSON.stringify(docBody), new Date().toISOString()).run();
          if (collectionName === 'posts') invalidateWorkerPostsCache();
          return new Response(JSON.stringify({ success: true, id: targetId }), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'DELETE' && docId) {
        if (!env.DB || !env.DB.prepare) {
          return new Response(JSON.stringify({ success: false, error: 'Database binding (DB) unavailable.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
        try {
          if (collectionName === 'subscribers') {
            await ensureD1Tables(env.DB);
            const nowIso = new Date().toISOString();
            const cleanDocId = docId.trim().toLowerCase();
            let targetEmail = isValidEmailStrict(cleanDocId) ? cleanDocId : '';
            try {
              const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('subscribers', docId).first();
              if (row && row.data) {
                const parsed = JSON.parse(row.data);
                if (parsed?.email) targetEmail = String(parsed.email).trim().toLowerCase();
              }
            } catch {}
            if (!targetEmail) {
              try {
                const sqlRow = await env.DB.prepare('SELECT email FROM subscribers WHERE id = ? OR email = ?').bind(docId, cleanDocId).first();
                if (sqlRow?.email) targetEmail = String(sqlRow.email).trim().toLowerCase();
              } catch {}
            }
            if (targetEmail) {
              await recordD1Suppression(env.DB, targetEmail, 'deleted', 'admin_data_deletion');
              try {
                await env.DB.prepare(`UPDATE subscribers SET status = 'deleted', updated_at = ? WHERE email = ?`).bind(nowIso, targetEmail).run();
              } catch {}
            }
            const delRecord = { id: docId, ...(targetEmail ? { email: targetEmail } : {}), status: 'deleted', subscribed: false, updatedAt: nowIso };
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('subscribers', docId, JSON.stringify(delRecord), nowIso).run();
          } else if (collectionName === 'html_snippets') {
            await ensureD1Tables(env.DB);
            const existingRow = await env.DB.prepare('SELECT id FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', docId).first();
            if (!existingRow) {
              return new Response(JSON.stringify({ success: false, error: 'The selected HTML record does not exist.' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', docId).run();
            const verifyGone = await env.DB.prepare('SELECT id FROM documents WHERE collection = ? AND id = ?').bind('html_snippets', docId).first();
            if (verifyGone) {
              return new Response(JSON.stringify({ success: false, error: 'Unable to delete HTML code. Please try again.' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
              });
            }
            return new Response(JSON.stringify({ success: true, id: docId, message: 'HTML code deleted successfully.' }), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
            });
          } else {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind(collectionName, docId).run();
            if (collectionName === 'posts') invalidateWorkerPostsCache();
          }
          return new Response(JSON.stringify({ success: true }), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: collectionName === 'html_snippets' ? 'Unable to delete HTML code. Please try again.' : (err?.message || 'Delete failed.') }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    if (path.startsWith('/api/')) {
      console.warn('[API 404]', method, path);
      return new Response(JSON.stringify({ error: 'Endpoint not found', path }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // ------------------------------------------------------------------------
    // 5. STATIC ASSETS & SPA ROUTING VIA ASSETS BINDING
    // ------------------------------------------------------------------------
    const injectWorkerSeoMetadata = async (res: Response, reqPath: string): Promise<Response> => {
      if (method !== 'GET' && method !== 'HEAD') return res;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const isHtml = contentType.includes('text/html') || reqPath === '/' || reqPath === '/index.html';
      if (!isHtml || res.status !== 200) return res;

      try {
        const lowerPath = reqPath.toLowerCase();
        const search = url.search || '';
        const queryPostId = (url.searchParams.get('postId') || '').trim();
        const isArticleRoute =
          ((lowerPath.startsWith('/blog/') && !lowerPath.startsWith('/blog/category/') && !lowerPath.startsWith('/blog/tag/')) ||
            lowerPath.startsWith('/post/') ||
            lowerPath.startsWith('/posts/') ||
            (Boolean(queryPostId) && (lowerPath === '/' || lowerPath === '/index.html')));
        const isAuthorRoute = lowerPath === '/author' || lowerPath.startsWith('/author/');
        const isServiceDetail = lowerPath.startsWith('/services/');
        const isProductDetail = lowerPath.startsWith('/products/');

        let siteSettings: any | null = null;
        let members: any[] = [];
        let services: any[] = [];
        let products: any[] = [];
        let posts: any[] = isArticleRoute ? [...EXPANDED_BLOG_POSTS] : [];

        if (env.DB && env.DB.prepare) {
          try {
            siteSettings = await getD1Doc(env.DB, 'site_settings', 'main');
          } catch {}

          if (isAuthorRoute) {
            try {
              members = await getAllD1CollectionDocs(env.DB, 'about_members');
            } catch {}
          }
          if (isServiceDetail) {
            try {
              services = await getAllD1CollectionDocs(env.DB, 'services');
            } catch {}
          }
          if (isProductDetail) {
            try {
              products = await getAllD1CollectionDocs(env.DB, 'products');
            } catch {}
          }
          if (isArticleRoute) {
            try {
              const d1Posts = await getAllD1CollectionDocs(env.DB, 'posts');
              if (Array.isArray(d1Posts) && d1Posts.length > 0) {
                const publicD1Posts = d1Posts.filter((p: any) => {
                  if (!p) return false;
                  const st = String(p.status || '').toLowerCase();
                  return st !== 'deleted' && st !== 'draft' && st !== 'unpublished' && st !== 'scheduled' && p.published !== false;
                });
                posts = [...publicD1Posts, ...posts];
              }
            } catch {}
          }
        }

        let articleNotFound = false;
        if (isArticleRoute) {
          const postRouteMatch = reqPath.match(/^\/(?:blog|post|posts)\/([^/?#]+)/i);
          const rawKey = postRouteMatch ? postRouteMatch[1] : queryPostId;
          if (rawKey && !['category', 'tag'].includes(rawKey.toLowerCase())) {
            const decoded = decodeURIComponent(rawKey).trim();
            const lowerDecoded = decoded.toLowerCase();
            const found =
              posts.find((p: any) => p && typeof p.slug === 'string' && p.slug === decoded) ||
              posts.find((p: any) => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lowerDecoded) ||
              posts.find((p: any) => p && p.id && String(p.id) === decoded) ||
              posts.find((p: any) => p && p.id && String(p.id).toLowerCase() === lowerDecoded) ||
              posts.find((p: any) => p && p.bloggerId && String(p.bloggerId).toLowerCase() === lowerDecoded);
            if (!found) {
              articleNotFound = true;
            }
          }
        }

        const rawHtml = await res.text();
        const seoMeta = resolvePageSeoMetadata({
          pathname: reqPath === '/index.html' ? path : reqPath,
          search,
          siteSettings,
          posts,
          members,
          services,
          products,
        });
        const enrichedHtml = injectSeoMetadataIntoHtml(rawHtml, seoMeta);

        const headers = new Headers(res.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        headers.delete('content-length');
        headers.delete('etag');
        headers.delete('content-encoding');

        return new Response(method === 'HEAD' ? null : enrichedHtml, {
          status: articleNotFound ? 404 : 200,
          headers,
        });
      } catch (seoErr) {
        console.warn('[Worker SEO Injection Warning]:', seoErr);
        return res;
      }
    };

    const applyWorkerAssetCachePolicy = (res: Response, reqPath: string): Response => {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const isHtml = contentType.includes('text/html') || reqPath === '/' || reqPath === '/index.html';
      const isServiceWorker = reqPath === '/sw.js';
      const isHashedAsset = reqPath.startsWith('/assets/') && /-[a-zA-Z0-9_-]{6,}\.[a-z0-9]+$/i.test(reqPath);

      if (!isHtml && !isServiceWorker && !isHashedAsset) {
        return res;
      }

      const headers = new Headers(res.headers);
      if (isHtml || isServiceWorker) {
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (isHashedAsset) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      }
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers
      });
    };

    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      try {
        const assetResponse = await env.ASSETS.fetch(request);
        if (assetResponse.status !== 404) {
          const contentType = (assetResponse.headers.get('content-type') || '').toLowerCase();
          if (contentType.includes('text/html') || path === '/' || path === '/index.html') {
            return await injectWorkerSeoMetadata(assetResponse, path);
          }
          return applyWorkerAssetCachePolicy(assetResponse, path);
        }

        // Only rewrite page routes to index.html for SPA fallback (never static assets or API endpoints)
        const isAssetOrApi = path.startsWith('/api/') || 
                             path.startsWith('/assets/') || 
                             path.startsWith('/uploads/') ||
                             path.startsWith('/__/') ||
                             /\.(js|mjs|cjs|css|json|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|apk|pdf|xml|txt)$/i.test(path);

        if (!isAssetOrApi) {
          // For client-side routes (e.g. /blog, /services, /author/tony-odijie, /about, /contact), serve SEO-enriched index.html
          const indexUrl = new URL('/index.html', request.url);
          const indexRequest = new Request(indexUrl.toString(), {
            method: 'GET',
            headers: request.headers
          });
          const indexResponse = await env.ASSETS.fetch(indexRequest);
          if (indexResponse && indexResponse.status !== 404) {
            return await injectWorkerSeoMetadata(indexResponse, path);
          }
        }
      } catch (assetErr) {
        console.warn('Asset fetch fallback notice:', assetErr);
      }
    }

    return new Response('Not found', { status: 404 });
  },

  async scheduled(_controller: any, env: Env, ctx: any): Promise<void> {
    const resumeStalledNewsletterJobs = async () => {
      try {
        if (!env.DB || !env.DB.prepare) return;
        await ensureD1Tables(env.DB);
        const indepCampaigns = await getIndependentCampaignsWorker(env.DB);
        for (const c of indepCampaigns) {
          if (!c || !c.id) continue;
          const isStalled = (c.status === 'sending' || c.status === 'queued') && (c.pendingCount || 0) > 0;
          const heartbeatAgeMs = Date.now() - new Date(c.chunkHeartbeatAt || c.lastActivityAt || c.updatedAt || 0).getTime();
          const staleThreshold = getStaleLeaseThresholdWorker(c);
          if (isStalled && (c.chunkState === 'awaiting_next_chunk' || !c.chunkState || heartbeatAgeMs > staleThreshold)) {
            await runWorkerIndependentCampaignTask(env, c.id, { origin: WORKER_PUBLIC_ORIGIN }, ctx);
          }
        }
        const broadcasts = await getAllD1CollectionDocs(env.DB, 'newsletterBroadcasts');
        for (const b of broadcasts) {
          if (!b || !b.id) continue;
          const counts = recomputeBroadcastCountersWorker(b);
          const isStalled = (b.status === 'Sending' || b.status === 'Queued' || b.status === 'sending') && counts.pendingCount > 0;
          const heartbeatAgeMs = Date.now() - new Date(b.chunkHeartbeatAt || b.chunkStartedAt || b.lastUpdatedAt || 0).getTime();
          const staleThreshold = getStaleLeaseThresholdWorker(b);
          if (isStalled && (b.chunkState === 'awaiting_next_chunk' || !b.chunkState || heartbeatAgeMs > staleThreshold)) {
            await runWorkerBroadcastTask(env, b.id, { origin: WORKER_PUBLIC_ORIGIN, preloadedJob: b }, ctx);
          }
        }
        const batches = await getAllD1CollectionDocs(env.DB, 'newsletterBatches');
        for (const batch of batches) {
          if (!batch || !batch.id) continue;
          const bCounts = recomputeBatchCountersWorker(batch);
          const isStalled = (batch.status === 'sending' || batch.status === 'retrying') && bCounts.pendingCount > 0;
          const heartbeatAgeMs = Date.now() - new Date(batch.chunkHeartbeatAt || batch.chunkStartedAt || batch.updatedAt || 0).getTime();
          const staleThreshold = getStaleLeaseThresholdWorker({ chunkNumber: batch.chunkNumber, processedCount: bCounts.successfulCount + bCounts.failedCount + bCounts.skippedCount });
          if (isStalled && (batch.chunkState === 'awaiting_next_chunk' || !batch.chunkState || heartbeatAgeMs > staleThreshold)) {
            await runWorkerBatchTask(env, batch.id, { onlyFailed: batch.status === 'retrying', origin: WORKER_PUBLIC_ORIGIN }, ctx);
          }
        }
      } catch (err) {
        console.warn('[Scheduled Newsletter Resume Warning]:', err);
      }
    };

    const runNewsletterCronSequence = async () => {
      await resumeStalledNewsletterJobs();
      await processDueScheduledNewslettersWorker(env, ctx);
    };

    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(Promise.allSettled([
        runScheduledMaintenance(env),
        runNewsletterCronSequence()
      ]));
    } else {
      await Promise.allSettled([
        runScheduledMaintenance(env),
        runNewsletterCronSequence()
      ]);
    }
  }
};
