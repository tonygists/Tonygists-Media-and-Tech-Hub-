/**
 * Isomorphic Independent Newsletter Campaign Management helpers.
 *
 * Compatible with Node.js (Express), Cloudflare Workers (D1), and Browser React.
 * Preserves existing paused broadcasts/scheduled campaigns untouched while
 * supporting multiple completely independent campaigns with shared daily quota
 * protection, duplicate-send prevention, and scoped per-campaign actions.
 */

import { normalizeNewsletterEmail } from './newsletterHelpers';

export const INDEPENDENT_CAMPAIGN_KIND = 'independent_campaign' as const;

export type IndependentCampaignStatus =
  | 'draft'
  | 'queued'
  | 'sending'
  | 'paused'
  | 'completed'
  | 'failed';

export type IndependentCampaignSourceType =
  | 'independent'
  | 'legacy_broadcast'
  | 'legacy_scheduled';

export type IndependentCampaignRecipientStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'bounced'
  | 'suppressed';

export interface IndependentCampaignHistoryEntry {
  id: string;
  action: string;
  status: IndependentCampaignStatus;
  note?: string;
  sentCount?: number;
  failedCount?: number;
  pendingCount?: number;
  timestamp: string;
}

export interface IndependentCampaignRecipient {
  id: string;
  campaignId: string;
  email: string;
  name?: string;
  serialNumber?: number;
  status: IndependentCampaignRecipientStatus;
  attempts: number;
  resendMessageId?: string;
  lastError?: string;
  sentAt?: string;
  deliveredAt?: string;
  updatedAt: string;
}

export interface IndependentNewsletterCampaign {
  id: string;
  campaignKind: typeof INDEPENDENT_CAMPAIGN_KIND;
  sourceType: IndependentCampaignSourceType;
  sourceId?: string;
  readOnlyStructure?: boolean;
  title: string;
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  category: string;
  sendToMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education';
  specificRecipientEmail?: string;
  status: IndependentCampaignStatus;
  pausedReason?: 'manual' | 'daily_limit' | 'rate_limit' | string | null;
  totalRecipients: number;
  eligibleCount: number;
  excludedCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  processedCount: number;
  progressPct: number;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  pausedAt?: string | null;
  createdBy?: string | null;
  history: IndependentCampaignHistoryEntry[];
  chunkLeaseId?: string | null;
  chunkHeartbeatAt?: string | null;
  chunkState?: string | null;
  chunkNumber?: number;
  nextChunkToken?: string | null;
  nextChunkTokenExpiresAt?: number | string | null;
}

export interface DailySendingQuotaState {
  dateKey: string;
  dailyLimit: number;
  sentCount: number;
  remainingCount: number | null;
  limitReached: boolean;
  providerQuotaHit: boolean;
  lastError?: string | null;
  byCampaign: Record<string, number>;
  updatedAt: string;
}

export interface CampaignMetrics {
  totalRecipients: number;
  eligibleCount: number;
  excludedCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  processedCount: number;
  progressPct: number;
}

export function getUtcDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function generateIndependentCampaignId(nowMs: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `cmp_${nowMs}_${rand}`;
}

export function buildCampaignRecipientKey(campaignId: string, email: string): string {
  const cleanCampaignId = String(campaignId || '').trim();
  const cleanEmail = normalizeNewsletterEmail(email);
  return `${cleanCampaignId}::${cleanEmail}`;
}

export function buildCampaignRecipientDocId(campaignId: string, email: string): string {
  const safeCampaign = String(campaignId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeEmail = normalizeNewsletterEmail(email).replace(/[^a-z0-9]/g, '_');
  return `crec_${safeCampaign}_${safeEmail}`;
}

export function isIndependentCampaignDoc(doc: any): boolean {
  return Boolean(doc && doc.campaignKind === INDEPENDENT_CAMPAIGN_KIND && doc.id);
}

export function isDailyQuotaError(statusCode?: number, errorText?: string, code?: string): boolean {
  const msg = String(errorText || '').toLowerCase();
  const errCode = String(code || '').toLowerCase();
  if (errCode === 'daily_quota_exceeded' || errCode === 'daily_limit_exceeded') {
    return true;
  }
  const hasDailyPhrase =
    msg.includes('daily email sending quota') ||
    msg.includes('daily quota') ||
    msg.includes('daily sending limit') ||
    msg.includes('daily limit') ||
    msg.includes('quota exceeded') ||
    msg.includes('too many requests per day');
  if (hasDailyPhrase) return true;
  if (statusCode === 429 && (msg.includes('daily') || msg.includes('quota'))) {
    return true;
  }
  return false;
}

export function computeCampaignProgressPct(processedCount: number, eligibleCount: number, status?: IndependentCampaignStatus): number {
  const eligible = Math.max(0, Number(eligibleCount || 0));
  const processed = Math.max(0, Number(processedCount || 0));
  if (eligible <= 0) {
    return status === 'completed' ? 100 : 0;
  }
  return Math.min(100, Math.round((processed / eligible) * 100));
}

export function computeCampaignMetricsFromRecipients(
  recipients: IndependentCampaignRecipient[],
  fallback?: Partial<CampaignMetrics>
): CampaignMetrics {
  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let pending = 0;
  let excluded = 0;

  for (const r of recipients) {
    if (!r) continue;
    if (r.status === 'delivered') {
      sent++;
      delivered++;
    } else if (r.status === 'sent') {
      sent++;
    } else if (r.status === 'failed' || r.status === 'bounced') {
      failed++;
    } else if (r.status === 'suppressed') {
      excluded++;
    } else {
      // pending or sending
      pending++;
    }
  }

  const eligibleFromRecs = sent + failed + pending;
  const eligibleCount = Math.max(0, eligibleFromRecs);
  const excludedCount = Math.max(excluded, Number(fallback?.excludedCount || 0));
  const totalRecipients = Math.max(
    eligibleCount + excludedCount,
    Number(fallback?.totalRecipients || 0)
  );
  const processedCount = sent + failed;
  const progressPct = computeCampaignProgressPct(processedCount, eligibleCount);

  return {
    totalRecipients,
    eligibleCount,
    excludedCount,
    sentCount: sent,
    deliveredCount: delivered,
    failedCount: failed,
    pendingCount: pending,
    processedCount,
    progressPct,
  };
}

export function hasRecipientAlreadyBeenSent(rec: Partial<IndependentCampaignRecipient> | null | undefined): boolean {
  if (!rec) return false;
  if (rec.resendMessageId && String(rec.resendMessageId).trim().length > 0) return true;
  return rec.status === 'sent' || rec.status === 'delivered';
}

export function filterPendingRecipientsForSend(
  recipients: IndependentCampaignRecipient[],
  alreadySentKeys?: Set<string>
): IndependentCampaignRecipient[] {
  const seen = new Set<string>();
  const result: IndependentCampaignRecipient[] = [];
  for (const r of recipients) {
    if (!r || !r.email) continue;
    const key = buildCampaignRecipientKey(r.campaignId, r.email);
    if (seen.has(key)) continue;
    if (alreadySentKeys && alreadySentKeys.has(key)) continue;
    if (hasRecipientAlreadyBeenSent(r)) continue;
    if (r.status !== 'pending' && r.status !== 'sending') continue;
    seen.add(key);
    result.push(r);
  }
  return result;
}

export function filterRetryableFailedRecipients(
  recipients: IndependentCampaignRecipient[],
  alreadySentKeys?: Set<string>
): IndependentCampaignRecipient[] {
  const seen = new Set<string>();
  const result: IndependentCampaignRecipient[] = [];
  for (const r of recipients) {
    if (!r || !r.email) continue;
    const key = buildCampaignRecipientKey(r.campaignId, r.email);
    if (seen.has(key)) continue;
    if (alreadySentKeys && alreadySentKeys.has(key)) continue;
    if (hasRecipientAlreadyBeenSent(r)) continue;
    if (r.status !== 'failed' && r.status !== 'bounced') continue;
    seen.add(key);
    result.push(r);
  }
  return result;
}

export function resolveConfiguredDailyLimit(rawLimit: unknown): number {
  const n = Number(rawLimit);
  if (!Number.isFinite(n) || n <= 0) return 0; // 0 = no artificial local cap; provider quota still pauses cleanly
  return Math.floor(n);
}

export function buildDailyQuotaState(
  existingDoc: any,
  configuredLimit: number,
  nowMs: number = Date.now()
): DailySendingQuotaState {
  const dateKey = getUtcDateKey(nowMs);
  const dailyLimit = resolveConfiguredDailyLimit(configuredLimit);
  const sameDay = existingDoc && existingDoc.dateKey === dateKey;
  const sentCount = sameDay ? Math.max(0, Number(existingDoc.sentCount || 0)) : 0;
  const byCampaign: Record<string, number> =
    sameDay && existingDoc.byCampaign && typeof existingDoc.byCampaign === 'object'
      ? { ...existingDoc.byCampaign }
      : {};
  const providerQuotaHit = sameDay ? Boolean(existingDoc.providerQuotaHit) : false;
  const lastError = sameDay ? (existingDoc.lastError || null) : null;
  const remainingCount = dailyLimit > 0 ? Math.max(0, dailyLimit - sentCount) : null;
  const limitReached = providerQuotaHit || (dailyLimit > 0 && sentCount >= dailyLimit);

  return {
    dateKey,
    dailyLimit,
    sentCount,
    remainingCount,
    limitReached,
    providerQuotaHit,
    lastError,
    byCampaign,
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function canDispatchUnderDailyQuota(
  quota: DailySendingQuotaState
): { allowed: boolean; reason?: string } {
  if (quota.providerQuotaHit) {
    return {
      allowed: false,
      reason: quota.lastError || 'Daily email sending limit has been reached. Remaining queued recipients are preserved for resumption.',
    };
  }
  if (quota.dailyLimit > 0 && quota.sentCount >= quota.dailyLimit) {
    return {
      allowed: false,
      reason: `Shared daily sending limit reached (${quota.sentCount}/${quota.dailyLimit}). Remaining queued recipients are preserved for resumption when the limit resets.`,
    };
  }
  return { allowed: true };
}

export function mapBroadcastStatusToCampaignStatus(rawStatus: string): IndependentCampaignStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'paused') return 'paused';
  if (s === 'sending' || s === 'preparing' || s === 'in_progress') return 'sending';
  if (s === 'queued') return 'queued';
  if (s === 'completed' || s === 'sent') return 'completed';
  if (s === 'completed with errors' || s === 'partially_failed') return 'completed';
  if (s === 'failed') return 'failed';
  if (s === 'draft') return 'draft';
  return 'queued';
}

export function mapBroadcastRecipientStatus(rawStatus: string): IndependentCampaignRecipientStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'accepted by resend' || s === 'delivery delayed' || s === 'sent') return 'sent';
  if (s === 'bounced' || s === 'complained') return 'bounced';
  if (s === 'failed') return 'failed';
  if (s === 'suppressed') return 'suppressed';
  if (s === 'processing' || s === 'sending') return 'sending';
  return 'pending';
}

/**
 * Read-only projection of a legacy newsletterBroadcasts record into the
 * IndependentNewsletterCampaign shape. NEVER mutates the input broadcast object.
 */
export function projectLegacyBroadcastAsCampaign(broadcast: any): IndependentNewsletterCampaign | null {
  if (!broadcast || !broadcast.id) return null;
  const recs = Array.isArray(broadcast.recipients) ? broadcast.recipients : [];
  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let pending = 0;
  let suppressedInQueue = 0;

  if (recs.length > 0) {
    for (const r of recs) {
      const mapped = mapBroadcastRecipientStatus(r?.status);
      if (mapped === 'delivered') {
        sent++;
        delivered++;
      } else if (mapped === 'sent') {
        sent++;
      } else if (mapped === 'failed' || mapped === 'bounced') {
        failed++;
      } else if (mapped === 'suppressed') {
        suppressedInQueue++;
      } else {
        pending++;
      }
    }
  } else {
    delivered = Math.max(0, Number(broadcast.deliveredCount || 0));
    sent = Math.max(delivered, Number(broadcast.acceptedCount || 0));
    failed = Math.max(0, Number(broadcast.failedCount || 0) + Number(broadcast.bouncedCount || 0));
    pending = Math.max(0, Number(broadcast.pendingCount || 0));
    suppressedInQueue = Math.max(0, Number(broadcast.suppressedCount || 0));
  }

  const preExcluded = Math.max(0, Number(broadcast.preExcludedCount || 0));
  const excludedCount = Math.max(
    Number(broadcast.unsubscribedExcludedCount || 0),
    preExcluded + suppressedInQueue
  );
  const eligibleCount = Math.max(
    Number(broadcast.eligibleCount || 0),
    sent + failed + pending
  );
  const totalRecipients = Math.max(
    Number(broadcast.totalCandidatesCount || 0),
    Number(broadcast.totalRecipients || 0) + preExcluded,
    eligibleCount + excludedCount
  );
  const processedCount = sent + failed;
  const status = mapBroadcastStatusToCampaignStatus(broadcast.status);
  const progressPct = computeCampaignProgressPct(processedCount, eligibleCount, status);
  const nowFallback = new Date().toISOString();
  const createdAt = broadcast.startTime || broadcast.createdAt || nowFallback;
  const lastActivityAt = broadcast.lastUpdatedAt || broadcast.completionTime || createdAt;
  const errText = String(broadcast.errorMessage || '');
  const pausedReason =
    status === 'paused'
      ? (isDailyQuotaError(undefined, errText) ? 'daily_limit' : (broadcast.pausedReason || 'manual'))
      : null;

  return {
    id: String(broadcast.id),
    campaignKind: INDEPENDENT_CAMPAIGN_KIND,
    sourceType: 'legacy_broadcast',
    sourceId: String(broadcast.id),
    readOnlyStructure: true,
    title: String(broadcast.title || broadcast.heading || broadcast.subject || 'Broadcast Campaign'),
    subject: String(broadcast.subject || 'Untitled Broadcast'),
    heading: broadcast.heading || broadcast.subject || undefined,
    body: String(broadcast.body || ''),
    bannerUrl: broadcast.bannerUrl || null,
    buttonLabel: broadcast.buttonLabel || null,
    buttonUrl: broadcast.buttonUrl || null,
    category: String(broadcast.category || 'allUpdates'),
    sendToMode:
      broadcast.sendToMode === 'specificEmail'
        ? 'specificEmail'
        : broadcast.sendToMode === 'education'
          ? 'education'
          : broadcast.sendToMode === 'batch'
            ? 'batch'
            : 'entireAudience',
    status,
    pausedReason,
    totalRecipients,
    eligibleCount,
    excludedCount,
    sentCount: sent,
    deliveredCount: delivered,
    failedCount: failed,
    pendingCount: pending,
    processedCount,
    progressPct,
    lastError: broadcast.errorMessage || null,
    createdAt,
    updatedAt: lastActivityAt,
    lastActivityAt,
    startedAt: broadcast.startTime || null,
    completedAt: broadcast.completionTime || null,
    pausedAt: status === 'paused' ? (broadcast.pausedAt || lastActivityAt) : null,
    createdBy: broadcast.createdBy || null,
    history: [
      {
        id: `legacy_${broadcast.id}`,
        action: status === 'paused' ? 'paused' : status,
        status,
        note:
          status === 'paused'
            ? `Preserved paused campaign (${processedCount} of ${eligibleCount} processed, ${pending} pending).`
            : `${sent} sent, ${failed} failed, ${pending} pending.`,
        sentCount: sent,
        failedCount: failed,
        pendingCount: pending,
        timestamp: lastActivityAt,
      },
    ],
  };
}

/**
 * Read-only projection of a legacy scheduledNewsletters record when it is not
 * already represented by a linked broadcast.
 */
export function projectLegacyScheduledAsCampaign(sched: any): IndependentNewsletterCampaign | null {
  if (!sched || !sched.id) return null;
  const rawStatus = String(sched.status || 'draft').toLowerCase();
  const status: IndependentCampaignStatus =
    rawStatus === 'paused'
      ? 'paused'
      : rawStatus === 'sending'
        ? 'sending'
        : rawStatus === 'scheduled'
          ? 'queued'
          : rawStatus === 'sent' || rawStatus === 'completed' || rawStatus === 'partially_failed'
            ? 'completed'
            : rawStatus === 'failed' || rawStatus === 'cancelled'
              ? 'failed'
              : 'draft';

  const eligibleCount = Math.max(0, Number(sched.recipientCountEstimate || 0));
  const sentCount = Math.max(0, Number(sched.stats?.totalSent || 0));
  const deliveredCount = Math.max(0, Number(sched.stats?.delivered || 0));
  const failedCount = Math.max(0, Number(sched.stats?.failed || 0));
  const processedCount = sentCount + failedCount;
  const pendingCount = status === 'completed' ? 0 : Math.max(0, eligibleCount - processedCount);
  const progressPct = computeCampaignProgressPct(processedCount, Math.max(eligibleCount, processedCount), status);
  const createdAt = sched.createdAt || new Date().toISOString();
  const updatedAt = sched.updatedAt || createdAt;

  return {
    id: `sched:${sched.id}`,
    campaignKind: INDEPENDENT_CAMPAIGN_KIND,
    sourceType: 'legacy_scheduled',
    sourceId: String(sched.id),
    readOnlyStructure: true,
    title: String(sched.title || sched.subject || 'Scheduled Newsletter'),
    subject: String(sched.subject || 'Untitled Newsletter'),
    heading: sched.heading || undefined,
    body: String(sched.body || ''),
    bannerUrl: sched.bannerUrl || null,
    buttonLabel: sched.buttonLabel || null,
    buttonUrl: sched.buttonUrl || null,
    category: String(sched.category || 'allUpdates'),
    sendToMode:
      sched.sendToMode === 'specificEmail'
        ? 'specificEmail'
        : sched.sendToMode === 'education'
          ? 'education'
          : sched.sendToMode === 'batch'
            ? 'batch'
            : 'entireAudience',
    specificRecipientEmail: sched.specificRecipientEmail || undefined,
    status,
    pausedReason: status === 'paused' ? 'manual' : null,
    totalRecipients: eligibleCount,
    eligibleCount,
    excludedCount: 0,
    sentCount,
    deliveredCount,
    failedCount,
    pendingCount,
    processedCount,
    progressPct,
    lastError: sched.lastError || null,
    createdAt,
    updatedAt,
    lastActivityAt: sched.lastRunAt || updatedAt,
    startedAt: sched.lastRunAt || null,
    completedAt: status === 'completed' ? updatedAt : null,
    pausedAt: status === 'paused' ? updatedAt : null,
    createdBy: sched.createdBy || null,
    history: Array.isArray(sched.history)
      ? sched.history.map((h: any, idx: number) => ({
          id: h?.runId || `run_${idx}`,
          action: h?.status || 'run',
          status: h?.failedCount > 0 && h?.sentCount === 0 ? 'failed' : status,
          note: `${h?.sentCount || 0} sent, ${h?.deliveredCount || 0} delivered, ${h?.failedCount || 0} failed`,
          sentCount: Number(h?.sentCount || 0),
          failedCount: Number(h?.failedCount || 0),
          timestamp: h?.completedAt || h?.executedAt || updatedAt,
        }))
      : [],
  };
}

const STATUS_SORT_PRIORITY: Record<IndependentCampaignStatus, number> = {
  sending: 0,
  paused: 1,
  queued: 2,
  draft: 3,
  failed: 4,
  completed: 5,
};

export function sortCampaignsForDashboard(campaigns: IndependentNewsletterCampaign[]): IndependentNewsletterCampaign[] {
  return [...campaigns].sort((a, b) => {
    const pDiff = (STATUS_SORT_PRIORITY[a.status] ?? 9) - (STATUS_SORT_PRIORITY[b.status] ?? 9);
    if (pDiff !== 0) return pDiff;
    const tA = Date.parse(a.lastActivityAt || a.updatedAt || a.createdAt || '') || 0;
    const tB = Date.parse(b.lastActivityAt || b.updatedAt || b.createdAt || '') || 0;
    return tB - tA;
  });
}

export function buildIndependentCampaignsSummary(campaigns: IndependentNewsletterCampaign[]) {
  const pausedCampaigns = campaigns.filter((c) => c.status === 'paused');
  const activeCampaigns = campaigns.filter((c) => c.status === 'sending' || c.status === 'queued');
  return {
    totalCampaigns: campaigns.length,
    pausedCount: pausedCampaigns.length,
    hasPausedCampaign: pausedCampaigns.length > 0,
    pausedCampaignIds: pausedCampaigns.map((c) => c.id),
    activeCount: activeCampaigns.length,
    draftCount: campaigns.filter((c) => c.status === 'draft').length,
    completedCount: campaigns.filter((c) => c.status === 'completed').length,
    failedCount: campaigns.filter((c) => c.status === 'failed').length,
  };
}
