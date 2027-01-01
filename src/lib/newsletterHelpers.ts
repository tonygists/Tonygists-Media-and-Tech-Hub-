/**
 * Isomorphic Newsletter & Webhook Helpers
 * Runs cleanly in Cloudflare Workers, Cloudflare Pages Functions, Node/Express, and browsers.
 */

export type CanonicalBroadcastRecipientStatus =
  | 'Queued'
  | 'Processing'
  | 'Sending'
  | 'Accepted by Resend'
  | 'Delivered'
  | 'Delivery delayed'
  | 'Bounced'
  | 'Complained'
  | 'Failed'
  | 'Suppressed';

export interface ParsedSpecificEmailsResult {
  rawTokens: string[];
  valid: string[];
  invalid: string[];
  duplicates: string[];
  suppressed: string[];
  eligible: string[];
}

export const BLOCKED_UNSUBSCRIBED_WARNING =
  'Sending blocked: This email address has unsubscribed from the newsletter.';

export const NEWSLETTER_INELIGIBLE_STATUSES = new Set([
  'unsubscribed',
  'deleted',
  'bounced',
  'complained',
  'suppressed',
  'opted_out',
]);

export function normalizeNewsletterEmail(email: unknown): string {
  return typeof email === 'string'
    ? email.trim().toLowerCase()
    : String(email ?? '').trim().toLowerCase();
}

export interface RecipientEligibilityResult {
  eligible: boolean;
  email: string;
  reason?: string;
  status: string;
  source?: string;
}

function unwrapSubscriberRecord(raw: any): any {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.data === 'string') {
    try {
      const parsed = JSON.parse(raw.data);
      if (parsed && typeof parsed === 'object') {
        return {
          ...parsed,
          id: raw.id || parsed.id,
          email: raw.email || parsed.email,
          status: raw.status || parsed.status,
          subscribed:
            raw.subscribed !== undefined ? raw.subscribed : parsed.subscribed,
        };
      }
    } catch {
      // fall back to raw object
    }
  }
  return raw;
}

export function evaluateNewsletterRecipientEligibility(
  email: unknown,
  context?: { suppressionRecord?: any; subscriberRecord?: any }
): RecipientEligibilityResult {
  const cleanEmail = normalizeNewsletterEmail(email);
  if (!isStrictNewsletterEmail(cleanEmail)) {
    return {
      eligible: false,
      email: cleanEmail,
      status: 'invalid',
      reason: 'Invalid email address format.',
      source: 'validation',
    };
  }

  const sub = unwrapSubscriberRecord(context?.subscriberRecord);
  const suppRecord = context?.suppressionRecord;
  if (suppRecord) {
    const suppTime = Date.parse(String(suppRecord.updated_at || suppRecord.created_at || 0));
    const resubTime = sub?.resubscribedAt ? Date.parse(String(sub.resubscribedAt)) : NaN;
    const isNewerResub = !isNaN(resubTime) && (isNaN(suppTime) || resubTime > suppTime);
    if (!isNewerResub || sub?.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(String(sub?.status || '').toLowerCase())) {
      const reasonCode = String(suppRecord.reason || 'unsubscribed')
        .trim()
        .toLowerCase();
      return {
        eligible: false,
        email: cleanEmail,
        status: reasonCode || 'unsubscribed',
        reason: BLOCKED_UNSUBSCRIBED_WARNING,
        source: 'suppression_registry',
      };
    }
  }
  if (sub) {
    const subStatus = String(sub.status || '').trim().toLowerCase();
    if (sub.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus)) {
      return {
        eligible: false,
        email: cleanEmail,
        status: subStatus || 'unsubscribed',
        reason: BLOCKED_UNSUBSCRIBED_WARNING,
        source: 'subscribers_db',
      };
    }

    if (sub.unsubscribedAt) {
      const unsubMs = Date.parse(String(sub.unsubscribedAt));
      const resubMs = sub.resubscribedAt ? Date.parse(String(sub.resubscribedAt)) : NaN;
      if (isNaN(resubMs) || (!isNaN(unsubMs) && resubMs <= unsubMs)) {
        return {
          eligible: false,
          email: cleanEmail,
          status: subStatus || 'unsubscribed',
          reason: BLOCKED_UNSUBSCRIBED_WARNING,
          source: 'subscribers_db',
        };
      }
    }
  }

  const activeStatus = sub?.status ? String(sub.status).trim().toLowerCase() : 'active';
  return {
    eligible: true,
    email: cleanEmail,
    status: activeStatus || 'active',
  };
}

export function buildCombinedSuppressionSet(
  suppressionEntries?: Map<string, any> | Set<string> | Iterable<any> | Record<string, any> | null,
  subscriberRecords?: Iterable<any> | null
): Set<string> {
  const blocked = new Set<string>();

  if (suppressionEntries instanceof Map) {
    for (const key of suppressionEntries.keys()) {
      const clean = normalizeNewsletterEmail(key);
      if (clean) blocked.add(clean);
    }
  } else if (suppressionEntries instanceof Set) {
    for (const item of suppressionEntries) {
      const clean = normalizeNewsletterEmail(item);
      if (clean) blocked.add(clean);
    }
  } else if (suppressionEntries && Symbol.iterator in Object(suppressionEntries)) {
    for (const item of suppressionEntries as Iterable<any>) {
      const raw = typeof item === 'string' ? item : item?.email;
      const clean = normalizeNewsletterEmail(raw);
      if (clean) blocked.add(clean);
    }
  } else if (suppressionEntries && typeof suppressionEntries === 'object') {
    for (const key of Object.keys(suppressionEntries)) {
      const clean = normalizeNewsletterEmail(key);
      if (clean) blocked.add(clean);
    }
  }

  if (subscriberRecords) {
    for (const rawSub of subscriberRecords) {
      const sub = unwrapSubscriberRecord(rawSub);
      if (!sub) continue;
      const cleanEmail = normalizeNewsletterEmail(sub.email);
      if (!cleanEmail) continue;
      const evalRes = evaluateNewsletterRecipientEligibility(cleanEmail, {
        subscriberRecord: sub,
      });
      if (!evalRes.eligible) {
        blocked.add(cleanEmail);
      }
    }
  }

  return blocked;
}

export function isStrictNewsletterEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/**
 * Parses comma-, newline-, semicolon-, or whitespace-separated email input,
 * normalizing lowercase, deduplicating, filtering invalids, and flagging suppressed entries.
 */
export function parseSpecificEmailList(
  rawInput: string | string[] | undefined | null,
  suppressionSet?: Set<string> | Map<string, any>
): ParsedSpecificEmailsResult {
  const tokens: string[] = [];
  if (Array.isArray(rawInput)) {
    for (const item of rawInput) {
      if (typeof item === 'string') {
        tokens.push(...item.split(/[\s,;]+/));
      }
    }
  } else if (typeof rawInput === 'string') {
    tokens.push(...rawInput.split(/[\s,;]+/));
  }

  const cleanTokens = tokens.map((t) => t.trim()).filter(Boolean);
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];
  const suppressed: string[] = [];
  const eligible: string[] = [];

  for (const token of cleanTokens) {
    const lower = token.toLowerCase();
    if (!isStrictNewsletterEmail(lower)) {
      invalid.push(token);
      continue;
    }
    if (seen.has(lower)) {
      duplicates.push(lower);
      continue;
    }
    seen.add(lower);
    valid.push(lower);

    const isSupp =
      suppressionSet instanceof Map
        ? suppressionSet.has(lower)
        : suppressionSet instanceof Set
        ? suppressionSet.has(lower)
        : false;
    if (isSupp) {
      suppressed.push(lower);
    } else {
      eligible.push(lower);
    }
  }

  return {
    rawTokens: cleanTokens,
    valid,
    invalid,
    duplicates,
    suppressed,
    eligible
  };
}

export interface RecomputedBroadcastCounters {
  totalRecipients: number;
  totalCandidatesCount: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
  queuedCount: number;
  processingCount: number;
  acceptedCount: number;
  deliveredCount: number;
  delayedCount: number;
  bouncedCount: number;
  complainedCount: number;
  failedCount: number;
  suppressedCount: number;
  pendingCount: number;
  processedCount: number;
  remainingCount: number;
  completionPct: number;
  openedCount: number;
  clickedCount: number;
  sendingRatePerMin: number;
  estimatedRemainingSeconds: number | null;
}

/**
 * Computes exact, verified per-status counters for a BroadcastJob.
 * Guarantees:
 * - acceptedCount ONLY includes emails accepted by Resend or Delivered (with resendMessageId when present).
 * - completionPct never reports 100 while pendingCount > 0.
 */
export function recomputeBroadcastCounters(job: any): RecomputedBroadcastCounters {
  const recs: any[] = Array.isArray(job?.recipients) ? job.recipients : [];
  const queuedCount = recs.filter((r) => r?.status === 'Queued' || r?.status === 'Pending').length;
  const processingCount = recs.filter((r) => r?.status === 'Processing' || r?.status === 'Sending').length;
  const acceptedCount = recs.filter(
    (r) => r?.status === 'Accepted by Resend' || r?.status === 'Delivered' || r?.status === 'Delivery delayed'
  ).length;
  const deliveredCount = recs.filter((r) => r?.status === 'Delivered').length;
  const delayedCount = recs.filter((r) => r?.status === 'Delivery delayed').length;
  const bouncedCount = recs.filter((r) => r?.status === 'Bounced').length;
  const complainedCount = recs.filter((r) => r?.status === 'Complained').length;
  const failedCount = recs.filter((r) => r?.status === 'Failed').length;
  const suppressedCount = recs.filter((r) => r?.status === 'Suppressed').length;
  const openedCount = recs.filter((r) => Boolean(r?.openedAt) || Number(r?.openCount || 0) > 0).length;
  const clickedCount = recs.filter((r) => Boolean(r?.clickedAt) || Number(r?.clickCount || 0) > 0).length;

  const preExcludedCount = Math.max(0, Number(job?.preExcludedCount || 0));
  const unsubscribedExcludedCount = preExcludedCount + suppressedCount;
  const eligibleCount = Math.max(0, recs.length - suppressedCount);
  const totalCandidatesCount = Math.max(
    Number(job?.totalCandidatesCount || 0),
    recs.length + preExcludedCount
  );

  const pendingCount = queuedCount + processingCount;
  const processedCount = recs.length - pendingCount;
  const remainingCount = pendingCount;
  const rawPct = recs.length > 0 ? Math.round((processedCount / recs.length) * 100) : 0;
  const completionPct = pendingCount > 0 ? Math.min(99, rawPct) : recs.length > 0 ? 100 : 0;

  const startMs = job?.startTime ? Date.parse(String(job.startTime)) : NaN;
  const endRefMs = job?.completionTime
    ? Date.parse(String(job.completionTime))
    : (job?.lastUpdatedAt ? Date.parse(String(job.lastUpdatedAt)) : Date.now());
  const elapsedMinutes = Number.isFinite(startMs) && Number.isFinite(endRefMs) && endRefMs > startMs
    ? Math.max(0.05, (endRefMs - startMs) / 60000)
    : 0;
  const deliveredOrAttempted = acceptedCount + failedCount + bouncedCount;
  const rawRate = elapsedMinutes > 0 && deliveredOrAttempted > 0
    ? Math.round(deliveredOrAttempted / elapsedMinutes)
    : Number(job?.sendingRatePerMin || 0);
  const sendingRatePerMin = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 0;
  const estimatedRemainingSeconds =
    pendingCount > 0 && sendingRatePerMin > 0
      ? Math.max(1, Math.ceil((pendingCount / sendingRatePerMin) * 60))
      : (pendingCount === 0 ? 0 : null);

  if (job && typeof job === 'object') {
    job.totalRecipients = recs.length;
    job.totalCandidatesCount = totalCandidatesCount;
    job.eligibleCount = eligibleCount;
    job.unsubscribedExcludedCount = unsubscribedExcludedCount;
    job.queuedCount = queuedCount;
    job.processingCount = processingCount;
    job.acceptedCount = acceptedCount;
    job.deliveredCount = deliveredCount;
    job.delayedCount = delayedCount;
    job.bouncedCount = bouncedCount;
    job.complainedCount = complainedCount;
    job.failedCount = failedCount;
    job.suppressedCount = suppressedCount;
    job.pendingCount = pendingCount;
    job.processedCount = processedCount;
    job.remainingCount = remainingCount;
    job.completionPct = completionPct;
    job.openedCount = Math.max(Number(job.openedCount || 0), openedCount);
    job.clickedCount = Math.max(Number(job.clickedCount || 0), clickedCount);
    job.sendingRatePerMin = sendingRatePerMin;
    job.estimatedRemainingSeconds = estimatedRemainingSeconds;
  }

  return {
    totalRecipients: recs.length,
    totalCandidatesCount,
    eligibleCount,
    unsubscribedExcludedCount,
    queuedCount,
    processingCount,
    acceptedCount,
    deliveredCount,
    delayedCount,
    bouncedCount,
    complainedCount,
    failedCount,
    suppressedCount,
    pendingCount,
    processedCount,
    remainingCount,
    completionPct,
    openedCount: Math.max(Number(job?.openedCount || 0), openedCount),
    clickedCount: Math.max(Number(job?.clickedCount || 0), clickedCount),
    sendingRatePerMin,
    estimatedRemainingSeconds,
  };
}

/**
 * Classifies whether a Resend error is permanently non-retryable (invalid address, auth, domain).
 */
export function isPermanentResendError(statusCode?: number, message?: string): boolean {
  if (statusCode === 400 || statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 422) {
    return true;
  }
  const msg = String(message || '').toLowerCase();
  if (
    msg.includes('invalid email') ||
    msg.includes('invalid `to`') ||
    msg.includes('not a valid email') ||
    msg.includes('invalid recipient') ||
    msg.includes('domain is not verified') ||
    msg.includes('api key is invalid')
  ) {
    return true;
  }
  return false;
}

export interface ResendBatchItemInput {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  reply_to?: string;
}

export interface ResendBatchResult {
  ok: boolean;
  statusCode: number;
  ids: string[];
  error?: string;
  code?: string;
  retryable: boolean;
  rateLimited: boolean;
  retryAfterMs?: number;
  shouldFallbackIndividual: boolean;
}

/**
 * Dispatches up to 100 emails in a single HTTP request using Resend's official /emails/batch API.
 * Includes automatic Retry-After parsing, rate-limit signaling, and exponential backoff.
 */
export async function sendResendBatchRequest(
  apiKey: string,
  items: ResendBatchItemInput[],
  options?: { idempotencyKey?: string; maxAttempts?: number; timeoutMs?: number }
): Promise<ResendBatchResult> {
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 0,
      ids: [],
      code: 'RESEND_KEY_MISSING',
      error: 'RESEND_API_KEY is not configured.',
      retryable: false,
      rateLimited: false,
      shouldFallbackIndividual: false,
    };
  }
  if (!items.length) {
    return { ok: true, statusCode: 200, ids: [], retryable: false, rateLimited: false, shouldFallbackIndividual: false };
  }

  const maxAttempts = Math.max(1, Math.min(5, Number(options?.maxAttempts ?? 4)));
  const timeoutMs = Math.max(5000, Math.min(25000, Number(options?.timeoutMs ?? 15000)));
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (options?.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let lastStatus = 0;
  let lastError = 'Unknown batch dispatch error';
  let sawRateLimit = false;
  let lastRetryAfterMs: number | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const fetchInit: RequestInit = {
        method: 'POST',
        headers,
        body: JSON.stringify(items),
      };
      if (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout === 'function') {
        fetchInit.signal = (AbortSignal as any).timeout(timeoutMs);
      }

      const res = await fetch('https://api.resend.com/emails/batch', fetchInit);
      lastStatus = res.status;
      const data: any = await res.json().catch(() => ({}));

      if (res.ok && Array.isArray(data?.data) && data.data.length === items.length) {
        const ids = data.data.map((d: any) => String(d?.id || '')).filter(Boolean);
        if (ids.length === items.length) {
          return {
            ok: true,
            statusCode: res.status,
            ids,
            retryable: false,
            rateLimited: sawRateLimit,
            retryAfterMs: lastRetryAfterMs,
            shouldFallbackIndividual: false,
          };
        }
      }

      const errDetail = data?.message || data?.error || data?.name || `Resend batch returned HTTP ${res.status}`;
      lastError = `${errDetail} (HTTP ${res.status})`;

      if (res.status === 429) {
        sawRateLimit = true;
        const retryAfterSec = parseFloat(res.headers.get('retry-after') || '');
        const jitter = Math.floor(Math.random() * 250);
        const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(8000, Math.max(600, retryAfterSec * 1000))
          : Math.min(6000, 800 * Math.pow(2, attempt - 1) + jitter);
        lastRetryAfterMs = waitMs;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        return {
          ok: false,
          statusCode: res.status,
          ids: [],
          error: lastError,
          retryable: true,
          rateLimited: true,
          retryAfterMs: waitMs,
          shouldFallbackIndividual: false,
        };
      }

      if (res.status >= 500 && attempt < maxAttempts) {
        const jitter = Math.floor(Math.random() * 250);
        await new Promise((r) => setTimeout(r, Math.min(5000, 700 * Math.pow(2, attempt - 1) + jitter)));
        continue;
      }

      const isAuthFailure = res.status === 401 || res.status === 403;
      const shouldFallbackIndividual = res.status === 400 || res.status === 422;
      return {
        ok: false,
        statusCode: res.status,
        ids: [],
        code: isAuthFailure ? 'RESEND_AUTH_OR_DOMAIN_ERROR' : undefined,
        error: lastError,
        retryable: res.status >= 500,
        rateLimited: sawRateLimit,
        shouldFallbackIndividual,
      };
    } catch (err: any) {
      lastError = err?.message || String(err);
      if (attempt < maxAttempts) {
        const jitter = Math.floor(Math.random() * 250);
        await new Promise((r) => setTimeout(r, Math.min(4000, 600 * Math.pow(2, attempt - 1) + jitter)));
        continue;
      }
    }
  }

  return {
    ok: false,
    statusCode: lastStatus,
    ids: [],
    error: lastError,
    retryable: true,
    rateLimited: sawRateLimit,
    retryAfterMs: lastRetryAfterMs,
    shouldFallbackIndividual: false,
  };
}

/**
 * Slices a broadcast job into a lightweight API payload for large campaigns so polling never loads
 * thousands of recipient rows into browser memory on every tick.
 */
export function buildBroadcastApiPayload(
  job: any,
  query?: { summary?: boolean; page?: number; limit?: number; status?: string; search?: string }
): any {
  if (!job || typeof job !== 'object') return job;
  const wantSummary = Boolean(query?.summary);
  if (!wantSummary) return job;

  const allRecs: any[] = Array.isArray(job.recipients) ? job.recipients : [];
  const q = String(query?.search || '').trim().toLowerCase();
  const statusFilter = String(query?.status || 'all').toLowerCase();

  let filtered = allRecs;
  if (q) {
    filtered = filtered.filter(
      (r) =>
        String(r?.email || '').toLowerCase().includes(q) ||
        String(r?.resendMessageId || '').toLowerCase().includes(q)
    );
  }
  if (statusFilter === 'accepted') {
    filtered = filtered.filter((r) => r?.status === 'Accepted by Resend' || r?.status === 'Delivered');
  } else if (statusFilter === 'delivered') {
    filtered = filtered.filter((r) => r?.status === 'Delivered');
  } else if (statusFilter === 'failed') {
    filtered = filtered.filter((r) => r?.status === 'Failed' || r?.status === 'Bounced' || r?.status === 'Complained');
  } else if (statusFilter === 'pending') {
    filtered = filtered.filter((r) => r?.status === 'Queued' || r?.status === 'Processing' || r?.status === 'Sending');
  } else if (statusFilter === 'suppressed') {
    filtered = filtered.filter((r) => r?.status === 'Suppressed');
  }

  const pageSize = Math.max(1, Math.min(100, Number(query?.limit || 25)));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(query?.page || 1)));
  const start = (page - 1) * pageSize;

  return {
    ...job,
    recipients: filtered.slice(start, start + pageSize),
    recipientsPaginated: true,
    recipientsTotalCount: allRecs.length,
    recipientsFilteredCount: totalFiltered,
    recipientsPage: page,
    recipientsPageSize: pageSize,
    recipientsTotalPages: totalPages,
  };
}

export interface RecomputedBatchCounters {
  successfulCount: number;
  deliveredCount: number;
  bouncedCount: number;
  complainedCount: number;
  failedCount: number;
  skippedCount: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
  pendingCount: number;
  processingCount: number;
  highestContiguousSerial: number;
}

export function recomputeBatchCounters(batchRecord: any): RecomputedBatchCounters {
  const recs: any[] = Array.isArray(batchRecord?.recipients) ? batchRecord.recipients : [];
  const successfulCount = recs.filter((r) => r?.status === 'sent' || r?.status === 'delivered').length;
  const deliveredCount = recs.filter((r) => r?.status === 'delivered').length;
  const bouncedCount = recs.filter((r) => r?.status === 'bounced').length;
  const complainedCount = recs.filter((r) => r?.status === 'complained').length;
  const failedCount = recs.filter((r) => r?.status === 'failed' || r?.status === 'bounced' || r?.status === 'complained').length;
  const skippedCount = recs.filter((r) => r?.status === 'skipped' || r?.status === 'cancelled').length;
  const skippedOnlyCount = recs.filter((r) => r?.status === 'skipped').length;
  const preExcludedCount = Math.max(0, Number(batchRecord?.preExcludedCount || 0));
  const unsubscribedExcludedCount = preExcludedCount + skippedOnlyCount;
  const eligibleCount = Math.max(0, recs.length - skippedOnlyCount);
  const processingCount = recs.filter((r) => r?.status === 'processing').length;
  const pendingCount = recs.filter((r) => r?.status === 'pending' || r?.status === 'retrying' || r?.status === 'processing').length;

  let highestContiguousSerial = 0;
  for (const r of recs) {
    if (r?.status === 'sent' || r?.status === 'delivered' || r?.status === 'skipped') {
      const s = Number(r.serialNumber || 0);
      if (s > highestContiguousSerial) highestContiguousSerial = s;
    } else if (r?.status === 'pending' || r?.status === 'retrying' || r?.status === 'processing') {
      // Stop monotonic advance if we hit an unprocessed slot inside this batch
      break;
    }
  }

  if (batchRecord && typeof batchRecord === 'object') {
    batchRecord.successfulCount = successfulCount;
    batchRecord.deliveredCount = deliveredCount;
    batchRecord.bouncedCount = bouncedCount;
    batchRecord.complainedCount = complainedCount;
    batchRecord.failedCount = failedCount;
    batchRecord.skippedCount = skippedCount;
    batchRecord.eligibleCount = eligibleCount;
    batchRecord.unsubscribedExcludedCount = unsubscribedExcludedCount;
    batchRecord.pendingCount = pendingCount;
    batchRecord.processingCount = processingCount;
    batchRecord.failedRecipients = recs
      .filter((r) => r?.status === 'failed' || r?.status === 'bounced' || r?.status === 'complained')
      .map((r) => ({
        email: r.email,
        serialNumber: r.serialNumber,
        status: r.status,
        error: r.error || 'Provider rejected email'
      }));
  }

  return {
    successfulCount,
    deliveredCount,
    bouncedCount,
    complainedCount,
    failedCount,
    skippedCount,
    eligibleCount,
    unsubscribedExcludedCount,
    pendingCount,
    processingCount,
    highestContiguousSerial
  };
}

export interface MultiBatchDashboardMetrics {
  totalSubscribers: number;
  totalCandidatesCount: number;
  eligibleSubscribers: number;
  unsubscribedExcludedCount: number;
  totalBatches: number;
  currentBatch: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  deliveryPercentage: number;
  nextBatchAtUtc: string | null;
  status: string;
}

export function computeMultiBatchDashboardMetrics(plan: any): MultiBatchDashboardMetrics {
  const totalSubscribers = Math.max(0, Number(plan?.totalSubscribers || 0));
  const preExcluded = Math.max(0, Number(plan?.preExcludedCount || 0));
  const unsubscribedExcludedCount = Math.max(
    preExcluded,
    Number(plan?.unsubscribedExcludedCount || 0)
  );
  const eligibleSubscribers = Math.max(
    0,
    Number(plan?.eligibleCount ?? totalSubscribers)
  );
  const totalCandidatesCount = Math.max(
    Number(plan?.totalCandidatesCount || 0),
    totalSubscribers + preExcluded
  );
  const batches: any[] = Array.isArray(plan?.batches) ? plan.batches : [];
  const totalBatches = Math.max(batches.length, Number(plan?.totalBatches || 0));
  const currentBatch = Math.max(0, Number(plan?.currentBatch || 0));
  const sentCount = Math.max(0, Number(plan?.sentCount || 0));
  const deliveredCount = Math.max(0, Number(plan?.deliveredCount || 0));
  const failedCount = Math.max(0, Number(plan?.failedCount || 0));
  const pendingCount = Math.max(
    0,
    plan?.pendingCount !== undefined
      ? Number(plan.pendingCount)
      : totalSubscribers - sentCount - failedCount
  );
  const completedTotal = Math.min(totalSubscribers, sentCount + failedCount);
  const deliveryPercentage = totalSubscribers > 0
    ? Math.min(100, Math.round((completedTotal / totalSubscribers) * 100))
    : 0;

  return {
    totalSubscribers,
    totalCandidatesCount,
    eligibleSubscribers,
    unsubscribedExcludedCount,
    totalBatches,
    currentBatch,
    sentCount,
    deliveredCount,
    failedCount,
    pendingCount,
    deliveryPercentage,
    nextBatchAtUtc: plan?.nextBatchAtUtc || null,
    status: String(plan?.status || 'draft'),
  };
}

export interface MappedWebhookEvent {
  broadcastStatus: CanonicalBroadcastRecipientStatus | null;
  batchStatus: 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed' | 'skipped' | null;
  logStatus: string | null;
  shouldSuppress: boolean;
  suppressionReason?: string;
  engagementEvent?: 'opened' | 'clicked';
}

export function mapResendWebhookEvent(eventType: string): MappedWebhookEvent {
  switch (String(eventType || '').toLowerCase()) {
    case 'email.sent':
      return {
        broadcastStatus: 'Accepted by Resend',
        batchStatus: 'sent',
        logStatus: 'accepted by resend',
        shouldSuppress: false
      };
    case 'email.delivered':
      return {
        broadcastStatus: 'Delivered',
        batchStatus: 'delivered',
        logStatus: 'delivered',
        shouldSuppress: false
      };
    case 'email.delivery_delayed':
      return {
        broadcastStatus: 'Delivery delayed',
        batchStatus: null,
        logStatus: 'delivery delayed',
        shouldSuppress: false
      };
    case 'email.bounced':
      return {
        broadcastStatus: 'Bounced',
        batchStatus: 'bounced',
        logStatus: 'bounced',
        shouldSuppress: true,
        suppressionReason: 'bounced'
      };
    case 'email.complained':
      return {
        broadcastStatus: 'Complained',
        batchStatus: 'complained',
        logStatus: 'complained',
        shouldSuppress: true,
        suppressionReason: 'complained'
      };
    case 'email.failed':
      return {
        broadcastStatus: 'Failed',
        batchStatus: 'failed',
        logStatus: 'failed',
        shouldSuppress: false
      };
    case 'email.suppressed':
      return {
        broadcastStatus: 'Suppressed',
        batchStatus: 'skipped',
        logStatus: 'suppressed',
        shouldSuppress: true,
        suppressionReason: 'suppressed'
      };
    case 'email.opened':
      return {
        broadcastStatus: null,
        batchStatus: null,
        logStatus: 'opened',
        shouldSuppress: false,
        engagementEvent: 'opened'
      };
    case 'email.clicked':
      return {
        broadcastStatus: null,
        batchStatus: null,
        logStatus: 'clicked',
        shouldSuppress: false,
        engagementEvent: 'clicked'
      };
    default:
      return {
        broadcastStatus: null,
        batchStatus: null,
        logStatus: null,
        shouldSuppress: false
      };
  }
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const clean = b64.trim();
  const binStr = atob(clean);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies Resend (Svix) webhook signatures using standard Web Crypto API (HMAC-SHA256).
 * Compatible with Cloudflare Workers, Pages Functions, and Node >= 18.
 */
export async function verifyResendWebhookSignatureWeb(
  headers: Headers,
  rawBody: string,
  webhookSecret?: string
): Promise<{ valid: boolean; reason?: string; svixId?: string }> {
  const secret = (webhookSecret || '').trim();
  if (!secret) {
    return { valid: true, reason: 'RESEND_WEBHOOK_SECRET not configured' };
  }

  const svixId = headers.get('svix-id') || headers.get('webhook-id') || '';
  const svixTimestamp = headers.get('svix-timestamp') || headers.get('webhook-timestamp') || '';
  const svixSignature = headers.get('svix-signature') || headers.get('webhook-signature') || '';

  if (!svixId || !svixTimestamp || !svixSignature) {
    return { valid: false, reason: 'Missing Svix webhook signature headers (svix-id, svix-timestamp, svix-signature).' };
  }

  const ts = parseInt(svixTimestamp, 10);
  const nowSec = Math.floor(Date.now() / 1000);
  if (isNaN(ts) || Math.abs(nowSec - ts) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute replay tolerance.' };
  }

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  let keyBytes: Uint8Array;
  try {
    if (secret.startsWith('whsec_')) {
      keyBytes = decodeBase64ToBytes(secret.slice(6));
    } else {
      keyBytes = new TextEncoder().encode(secret);
    }
  } catch {
    keyBytes = new TextEncoder().encode(secret);
  }

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(signedContent));
  const computedSig = encodeBytesToBase64(new Uint8Array(sigBuffer));

  const signatures = svixSignature.split(' ').map((s) => s.trim()).filter(Boolean);
  for (const sig of signatures) {
    const [version, hash] = sig.split(',');
    if (version === 'v1' && hash && timingSafeStringEqual(computedSig, hash)) {
      return { valid: true, svixId };
    }
  }

  return { valid: false, reason: 'Webhook signature verification failed.' };
}

/**
 * Generates RFC 4180 CSV content for broadcast or batch recipient telemetry reports.
 */
export function buildNewsletterReportCsv(
  recipients: Array<{
    email: string;
    status?: string;
    resendMessageId?: string;
    messageId?: string;
    sentAt?: string;
    deliveredAt?: string;
    updatedAt?: string;
    lastError?: string;
    error?: string;
  }>,
  meta?: { campaignId?: string; subject?: string; serialOffset?: number }
): string {
  const esc = (val: any) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[] = [
    ['Serial', 'Email', 'Sending Status', 'Delivery Status', 'Resend Email ID', 'Sent At', 'Delivered At', 'Last Updated', 'Error Details', 'Campaign ID', 'Subject']
      .map(esc)
      .join(',')
  ];

  const offset = Number(meta?.serialOffset || 1);
  (Array.isArray(recipients) ? recipients : []).forEach((r, idx) => {
    const status = String(r?.status || 'Queued');
    const lower = status.toLowerCase();
    const deliveryStatus =
      lower === 'delivered'
        ? 'Confirmed Delivered'
        : lower === 'bounced'
        ? 'Bounced'
        : lower === 'complained'
        ? 'Spam Complaint'
        : lower === 'delivery delayed'
        ? 'Delivery Delayed'
        : lower === 'failed'
        ? 'Failed'
        : lower === 'suppressed' || lower === 'skipped'
        ? 'Suppressed / Skipped'
        : lower === 'accepted by resend' || lower === 'sent'
        ? 'Awaiting Webhook Delivery Receipt'
        : 'Pending';

    rows.push(
      [
        (r as any)?.serialNumber || offset + idx,
        r?.email || '',
        status,
        deliveryStatus,
        r?.resendMessageId || r?.messageId || '',
        r?.sentAt || '',
        r?.deliveredAt || '',
        r?.updatedAt || '',
        r?.lastError || r?.error || '',
        meta?.campaignId || '',
        meta?.subject || ''
      ]
        .map(esc)
        .join(',')
    );
  });

  return rows.join('\r\n');
}

export const RESEND_MAX_BATCH_SIZE = 100;
export const RESEND_BATCH_PACING_MS = 520;
export const RESEND_INDIVIDUAL_CONCURRENCY = 2;
export const RESEND_INDIVIDUAL_PACING_MS = 550;

export function generateContinuationLeaseToken(): string {
  const ts = Date.now().toString(36);
  try {
    const bytes = new Uint8Array(18);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
      let hex = '';
      for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return `cont_${ts}_${hex}`;
    }
  } catch {}
  return `cont_${ts}_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export function resolveEmailImageAssetStrategy(
  deliveryMethod: string = 'embed',
  emailImages: Array<{ url?: string; publicUrl?: string; base64Content?: string }> = [],
  extraAttachmentsCount: number = 0
): {
  canUseBatchApi: boolean;
  useCidForEmail: boolean;
  allImagesHavePublicUrls: boolean;
} {
  const method = String(deliveryMethod || 'embed').toLowerCase();
  const list = Array.isArray(emailImages) ? emailImages.filter(Boolean) : [];
  const allImagesHavePublicUrls = list.every((img) => {
    const url = String(img?.url || img?.publicUrl || '').trim();
    return /^https?:\/\//i.test(url);
  });

  if (extraAttachmentsCount > 0 || method === 'attach' || method === 'both') {
    return {
      canUseBatchApi: false,
      useCidForEmail: method === 'both',
      allImagesHavePublicUrls,
    };
  }

  if (list.length === 0 || allImagesHavePublicUrls) {
    return {
      canUseBatchApi: true,
      useCidForEmail: false,
      allImagesHavePublicUrls: true,
    };
  }

  return {
    canUseBatchApi: false,
    useCidForEmail: true,
    allImagesHavePublicUrls: false,
  };
}

