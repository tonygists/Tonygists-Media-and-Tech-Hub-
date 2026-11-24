/**
 * Isomorphic Newsletter Scheduling, Timezone Conversion, Recurrence,
 * Rich-Text Email Formatting & Analytics Helpers.
 *
 * Compatible with Node.js (Express), Cloudflare Workers, Cloudflare Pages Functions, and Browsers.
 */

export const DEFAULT_NEWSLETTER_TIMEZONE = 'Africa/Lagos';

export interface TimezoneOption {
  value: string;
  label: string;
}

export const NEWSLETTER_TIMEZONES: TimezoneOption[] = [
  { value: 'Africa/Lagos', label: 'Africa/Lagos (WAT, UTC+01:00)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time, UTC+00:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'Africa/Johannesburg', label: 'Africa/Johannesburg (SAST, UTC+02:00)' },
  { value: 'Africa/Nairobi', label: 'Africa/Nairobi (EAT, UTC+03:00)' },
  { value: 'Africa/Cairo', label: 'Africa/Cairo (EET)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+04:00)' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+08:00)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST, UTC+09:00)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT)' },
];

export type NewsletterRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export function isValidIanaTimezone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timeZone.trim() }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timeZone?: string | null): string {
  const candidate = String(timeZone || '').trim();
  if (candidate && isValidIanaTimezone(candidate)) {
    return candidate;
  }
  return DEFAULT_NEWSLETTER_TIMEZONE;
}

function getZonedWallClockParts(epochMs: number, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const tz = normalizeTimezone(timeZone);
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = dtf.formatToParts(new Date(epochMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  return {
    year: map.year || 1970,
    month: map.month || 1,
    day: map.day || 1,
    hour: map.hour === 24 ? 0 : (map.hour || 0),
    minute: map.minute || 0,
    second: map.second || 0,
  };
}

/**
 * Converts a local date ("YYYY-MM-DD") and time ("HH:mm") in a given IANA timezone
 * into an exact UTC ISO-8601 timestamp string.
 */
export function zonedDateTimeToUtcIso(
  dateStr: string,
  timeStr: string,
  timeZone: string = DEFAULT_NEWSLETTER_TIMEZONE
): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr || '').trim());
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] || 0);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const tz = normalizeTimezone(timeZone);
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);

  // Two-pass fixed-point iteration resolves DST boundaries cleanly
  let guessUtcMs = targetAsUtcMs;
  for (let i = 0; i < 3; i++) {
    const actual = getZonedWallClockParts(guessUtcMs, tz);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      0
    );
    const diffMs = targetAsUtcMs - actualAsUtcMs;
    if (diffMs === 0) break;
    guessUtcMs += diffMs;
  }

  return new Date(guessUtcMs).toISOString();
}

export function utcIsoToZonedParts(
  utcIso: string,
  timeZone: string = DEFAULT_NEWSLETTER_TIMEZONE
): { dateStr: string; timeStr: string; formatted: string } {
  const tz = normalizeTimezone(timeZone);
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) {
    return { dateStr: '', timeStr: '', formatted: 'Not scheduled' };
  }
  const p = getZonedWallClockParts(ms, tz);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  const timeStr = `${pad(p.hour)}:${pad(p.minute)}`;
  const formatted = formatScheduledDateTime(utcIso, tz);
  return { dateStr, timeStr, formatted };
}

export function formatScheduledDateTime(
  utcIso: string | null | undefined,
  timeZone: string = DEFAULT_NEWSLETTER_TIMEZONE
): string {
  if (!utcIso) return 'Not scheduled';
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) return 'Not scheduled';
  const tz = normalizeTimezone(timeZone);
  try {
    return new Intl.DateTimeFormat('en-NG', {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Computes the next future UTC ISO timestamp for a recurring newsletter,
 * preserving the intended wall-clock hour/minute in the target timezone.
 */
export function computeNextRecurrenceRunUtc(options: {
  scheduledDate?: string;
  scheduledTime?: string;
  timezone?: string;
  recurrence: NewsletterRecurrence;
  fromUtcIso?: string;
  nowMs?: number;
}): { nextRunAtUtc: string | null; nextDateStr: string; nextTimeStr: string } {
  const recurrence = options.recurrence || 'none';
  if (recurrence === 'none') {
    return { nextRunAtUtc: null, nextDateStr: '', nextTimeStr: '' };
  }

  const tz = normalizeTimezone(options.timezone);
  const nowMs = options.nowMs ?? Date.now();

  let baseDateStr = options.scheduledDate || '';
  let baseTimeStr = options.scheduledTime || '09:00';
  if ((!baseDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(baseDateStr)) && options.fromUtcIso) {
    const parts = utcIsoToZonedParts(options.fromUtcIso, tz);
    baseDateStr = parts.dateStr;
    if (!options.scheduledTime) baseTimeStr = parts.timeStr || '09:00';
  }

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseDateStr);
  if (!m) {
    const fallbackParts = utcIsoToZonedParts(new Date(nowMs).toISOString(), tz);
    baseDateStr = fallbackParts.dateStr;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseDateStr)!;
  let year = Number(match[1]);
  let month = Number(match[2]);
  const anchorDay = Number(match[3]);
  let stepCount = 1;

  // Advance step-by-step until strictly in the future relative to nowMs
  for (let guard = 0; guard < 120; guard++) {
    let targetYear = year;
    let targetMonth = month;
    let targetDay = anchorDay;

    if (recurrence === 'daily') {
      const d = new Date(Date.UTC(year, month - 1, anchorDay + stepCount));
      targetYear = d.getUTCFullYear();
      targetMonth = d.getUTCMonth() + 1;
      targetDay = d.getUTCDate();
    } else if (recurrence === 'weekly') {
      const d = new Date(Date.UTC(year, month - 1, anchorDay + stepCount * 7));
      targetYear = d.getUTCFullYear();
      targetMonth = d.getUTCMonth() + 1;
      targetDay = d.getUTCDate();
    } else if (recurrence === 'monthly') {
      const zeroIdxMonth = (month - 1) + stepCount;
      targetYear = year + Math.floor(zeroIdxMonth / 12);
      targetMonth = (zeroIdxMonth % 12) + 1;
      targetDay = Math.min(anchorDay, daysInMonth(targetYear, targetMonth));
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    const candidateDate = `${targetYear}-${pad(targetMonth)}-${pad(targetDay)}`;
    const candidateUtc = zonedDateTimeToUtcIso(candidateDate, baseTimeStr, tz);
    if (candidateUtc && Date.parse(candidateUtc) > nowMs) {
      return {
        nextRunAtUtc: candidateUtc,
        nextDateStr: candidateDate,
        nextTimeStr: baseTimeStr,
      };
    }
    stepCount++;
  }

  return { nextRunAtUtc: null, nextDateStr: '', nextTimeStr: '' };
}

/**
 * Sanitizes rich-text HTML authored in the admin editor for safe rendering
 * in email templates and previews (removes script/iframe/event handlers/js URLs).
 */
export function sanitizeNewsletterRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let out = input
    // Drop script, style, iframe, object, embed, form blocks completely
    .replace(/<\s*(script|iframe|object|embed|form|svg|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|meta|link|base)\b[^>]*\/?>/gi, '')
    // Remove inline event handlers (onclick, onerror, onload, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript:/vbscript:/data:text/html URLs
    .replace(/(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*')/gi, '$1="#"');

  return out.trim();
}

export function isRichHtmlContent(body: string): boolean {
  if (!body || typeof body !== 'string') return false;
  return /<\s*(?:p|div|h[1-6]|ul|ol|li|blockquote|strong|b|em|i|u|a|img|br|table|tr|td|hr)\b[^>]*>/i.test(body);
}

/**
 * Formats either rich-text HTML or plain text into email-client-compatible HTML body fragments.
 */
export function formatNewsletterBodyForEmail(body: string): string {
  const raw = String(body || '').trim();
  if (!raw) return '<p style="margin: 0 0 16px 0; line-height: 1.6; color: #334155;"></p>';

  if (isRichHtmlContent(raw)) {
    let clean = sanitizeNewsletterRichHtml(raw);
    // Add email-safe inline spacing to common rich tags that lack style attributes
    clean = clean
      .replace(/<p(?![^>]*style=)/gi, '<p style="margin: 0 0 14px 0; line-height: 1.65; color: #334155;"')
      .replace(/<h2(?![^>]*style=)/gi, '<h2 style="margin: 20px 0 10px 0; font-size: 19px; font-weight: 700; color: #0f172a; line-height: 1.3;"')
      .replace(/<h3(?![^>]*style=)/gi, '<h3 style="margin: 16px 0 8px 0; font-size: 16px; font-weight: 700; color: #1e293b; line-height: 1.35;"')
      .replace(/<ul(?![^>]*style=)/gi, '<ul style="margin: 0 0 14px 20px; padding-left: 16px; color: #334155; line-height: 1.6;"')
      .replace(/<ol(?![^>]*style=)/gi, '<ol style="margin: 0 0 14px 20px; padding-left: 16px; color: #334155; line-height: 1.6;"')
      .replace(/<li(?![^>]*style=)/gi, '<li style="margin: 0 0 6px 0;"')
      .replace(/<blockquote(?![^>]*style=)/gi, '<blockquote style="margin: 14px 0; padding: 10px 14px; border-left: 3px solid #e11d48; background-color: #f8fafc; color: #475569; font-style: italic;"')
      .replace(/<a(?![^>]*style=)/gi, '<a style="color: #e11d48; text-decoration: underline; font-weight: 600;"')
      .replace(/<img(?![^>]*style=)/gi, '<img style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 12px auto;"');
    return clean;
  }

  const rawParagraphs = raw.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
  const escapeBasic = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const paragraphs = rawParagraphs.length > 0 ? rawParagraphs : [raw];
  return paragraphs
    .map((p) => `<p style="margin: 0 0 16px 0; line-height: 1.6; color: #334155;">${escapeBasic(p).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

export function stripHtmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function computeNewsletterAnalyticsSummary(input: {
  scheduledNewsletters?: any[];
  broadcasts?: any[];
  sentNewsletters?: any[];
  logs?: any[];
  subscribers?: any[];
}) {
  const scheduled = Array.isArray(input.scheduledNewsletters) ? input.scheduledNewsletters : [];
  const broadcasts = Array.isArray(input.broadcasts) ? input.broadcasts : [];
  const sent = Array.isArray(input.sentNewsletters) ? input.sentNewsletters : [];
  const logs = Array.isArray(input.logs) ? input.logs : [];
  const subscribers = Array.isArray(input.subscribers) ? input.subscribers : [];

  // Prefer broadcast/sent records without double-counting IDs
  const campaignMap = new Map<string, {
    sent: number;
    delivered: number;
    failed: number;
    opened: number;
    clicked: number;
    unsubscribed: number;
  }>();

  for (const s of sent) {
    if (!s || !s.id) continue;
    campaignMap.set(String(s.id), {
      sent: Number(s.sentCount || 0),
      delivered: Number(s.deliveredCount || 0),
      failed: Number(s.failedCount || 0) + Number(s.bouncedCount || 0),
      opened: Number(s.openedCount || 0),
      clicked: Number(s.clickedCount || 0),
      unsubscribed: Number(s.unsubscribedCount || 0),
    });
  }

  for (const b of broadcasts) {
    if (!b || !b.id) continue;
    const prev = campaignMap.get(String(b.id));
    const recs: any[] = Array.isArray(b.recipients) ? b.recipients : [];
    const openedFromRecs = recs.filter((r) => Boolean(r?.openedAt) || Number(r?.openCount || 0) > 0).length;
    const clickedFromRecs = recs.filter((r) => Boolean(r?.clickedAt) || Number(r?.clickCount || 0) > 0).length;
    campaignMap.set(String(b.id), {
      sent: Math.max(prev?.sent || 0, Number(b.acceptedCount || 0)),
      delivered: Math.max(prev?.delivered || 0, Number(b.deliveredCount || 0)),
      failed: Math.max(prev?.failed || 0, Number(b.failedCount || 0) + Number(b.bouncedCount || 0)),
      opened: Math.max(prev?.opened || 0, Number(b.openedCount || 0), openedFromRecs),
      clicked: Math.max(prev?.clicked || 0, Number(b.clickedCount || 0), clickedFromRecs),
      unsubscribed: Math.max(prev?.unsubscribed || 0, Number(b.complainedCount || 0)),
    });
  }

  // Augment open/click counts from individual delivery logs if available
  const openedMessageKeys = new Set<string>();
  const clickedMessageKeys = new Set<string>();
  for (const l of logs) {
    if (!l) continue;
    const key = String(l.resendMessageId || l.id || '');
    if ((l.openedAt || l.status === 'opened' || Number(l.openCount || 0) > 0) && key) {
      openedMessageKeys.add(key);
    }
    if ((l.clickedAt || l.status === 'clicked' || Number(l.clickCount || 0) > 0) && key) {
      clickedMessageKeys.add(key);
    }
  }

  let totalSent = 0;
  let totalDelivered = 0;
  let totalFailed = 0;
  let totalOpened = 0;
  let totalClicked = 0;
  for (const m of campaignMap.values()) {
    totalSent += m.sent;
    totalDelivered += m.delivered;
    totalFailed += m.failed;
    totalOpened += m.opened;
    totalClicked += m.clicked;
  }

  totalOpened = Math.max(totalOpened, openedMessageKeys.size);
  totalClicked = Math.max(totalClicked, clickedMessageKeys.size);

  const activeSubscribers = subscribers.filter(
    (s) => s && s.subscribed !== false && s.status !== 'unsubscribed' && s.status !== 'deleted'
  ).length;
  const unsubscribedSubscribers = subscribers.filter(
    (s) => s && (s.subscribed === false || s.status === 'unsubscribed')
  ).length;

  const totalUnsubscribes = unsubscribedSubscribers;
  const rateDenominator = totalDelivered > 0 ? totalDelivered : totalSent;
  const deliveryRatePct = totalSent > 0 ? Number(((totalDelivered / totalSent) * 100).toFixed(1)) : 0;
  const openRatePct = rateDenominator > 0 ? Number(((totalOpened / rateDenominator) * 100).toFixed(1)) : 0;
  const clickRatePct = rateDenominator > 0 ? Number(((totalClicked / rateDenominator) * 100).toFixed(1)) : 0;
  const subTotal = activeSubscribers + unsubscribedSubscribers;
  const unsubscribeRatePct = subTotal > 0 ? Number(((unsubscribedSubscribers / subTotal) * 100).toFixed(1)) : 0;

  return {
    totalCampaigns: scheduled.length + sent.length,
    scheduledCount: scheduled.filter((n) => n?.status === 'scheduled').length,
    draftCount: scheduled.filter((n) => n?.status === 'draft').length,
    sendingCount: scheduled.filter((n) => n?.status === 'sending').length,
    sentCampaignsCount: scheduled.filter((n) => n?.status === 'sent').length + sent.length,
    failedCampaignsCount: scheduled.filter((n) => n?.status === 'failed').length,
    totalSent,
    totalDelivered,
    totalFailed,
    totalOpened,
    totalClicked,
    totalUnsubscribes,
    deliveryRatePct,
    openRatePct,
    clickRatePct,
    unsubscribeRatePct,
    activeSubscribers,
    unsubscribedSubscribers,
  };
}
