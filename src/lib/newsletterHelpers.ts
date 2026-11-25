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

  const pendingCount = queuedCount + processingCount;
  const processedCount = recs.length - pendingCount;
  const remainingCount = pendingCount;
  const rawPct = recs.length > 0 ? Math.round((processedCount / recs.length) * 100) : 0;
  const completionPct = pendingCount > 0 ? Math.min(99, rawPct) : recs.length > 0 ? 100 : 0;

  if (job && typeof job === 'object') {
    job.totalRecipients = recs.length;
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
  }

  return {
    totalRecipients: recs.length,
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
  };
}

export interface RecomputedBatchCounters {
  successfulCount: number;
  deliveredCount: number;
  bouncedCount: number;
  complainedCount: number;
  failedCount: number;
  skippedCount: number;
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
    pendingCount,
    processingCount,
    highestContiguousSerial
  };
}

export interface MultiBatchDashboardMetrics {
  totalSubscribers: number;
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
