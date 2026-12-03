/**
 * Isomorphic Newsletter Scheduling, Timezone Conversion, Recurrence,
 * Rich-Text Email Formatting & Analytics Helpers.
 *
 * Compatible with Node.js (Express), Cloudflare Workers, Cloudflare Pages Functions, and Browsers.
 */

import { evaluateNewsletterRecipientEligibility } from './newsletterHelpers';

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

function isDarkOrLowContrastCssColor(rawValue: string): boolean {
  const val = String(rawValue || '').replace(/!important/gi, '').trim().toLowerCase();
  if (!val) return true;

  const darkNamedColors = new Set([
    'black',
    'navy',
    'darkblue',
    'mediumblue',
    'midnightblue',
    'darkslategray',
    'darkslategrey',
    'dimgray',
    'dimgrey',
    'gray',
    'grey',
    'slategray',
    'slategrey',
    'indigo',
    'purple',
    'maroon',
    'brown',
    'darkgreen',
    'darkcyan',
    'teal',
    'windowtext',
    'canvastext',
    'buttontext',
    'initial',
    'inherit',
    'unset',
    'currentcolor',
    'transparent',
  ]);
  if (darkNamedColors.has(val)) return true;

  const hexMatch = val.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance < 160;
  }

  const rgbMatch = val.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/i);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance < 160;
  }

  return false;
}

function cleanInlineStyleAttr(styleContent: string, stripAllColors: boolean): string {
  return styleContent
    .split(';')
    .map((d) => d.trim())
    .filter((d) => {
      if (!d) return false;
      const colonIdx = d.indexOf(':');
      if (colonIdx === -1) return false;
      const prop = d.slice(0, colonIdx).trim().toLowerCase();
      const val = d.slice(colonIdx + 1).trim();
      if (prop === 'background' || prop === 'background-color' || prop.startsWith('mso-')) {
        return false;
      }
      if (prop === 'color') {
        if (stripAllColors || isDarkOrLowContrastCssColor(val)) {
          return false;
        }
      }
      if (stripAllColors && (prop === 'font-family' || prop === 'font-size' || prop === 'line-height' || prop === 'letter-spacing')) {
        return false;
      }
      return true;
    })
    .join('; ');
}

/**
 * Sanitizes rich-text HTML authored in the admin editor for safe rendering
 * in email templates and previews (removes script/style/iframe/event handlers/js URLs/unreadable dark colors).
 */
export function sanitizeNewsletterRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let out = input
    // Drop HTML comments and script, style, iframe, object, embed, form blocks completely
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|svg|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|meta|link|base)\b[^>]*\/?>/gi, '')
    // Remove inline event handlers (onclick, onerror, onload, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript:/vbscript:/data:text/html URLs
    .replace(/(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*')/gi, '$1="#"')
    // Normalize legacy <font color="..."> attributes
    .replace(/<font\b[^>]*>/gi, '<span>')
    .replace(/<\/font>/gi, '</span>');

  // Strip background colors and dark/low-contrast inline text colors
  out = out
    .replace(/\s+style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, false);
      return cleaned ? ` style="${cleaned}"` : '';
    })
    .replace(/\s+style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, false);
      return cleaned ? ` style="${cleaned}"` : '';
    });

  return out.trim();
}

/**
 * Normalizes HTML pasted from Microsoft Word, Google Docs, Gmail, or websites
 * so inherited dark text colors, white backgrounds, and proprietary CSS classes never make text unreadable.
 */
export function normalizePastedNewsletterHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let out = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?o:p\b[^>]*>/gi, '')
    .replace(/<\/?w:[^>]*>/gi, '')
    .replace(/<\/?m:[^>]*>/gi, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|svg|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|meta|link|base)\b[^>]*\/?>/gi, '')
    .replace(/\s+(?:class|id|bgcolor)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<font\b[^>]*>/gi, '<span>')
    .replace(/<\/font>/gi, '</span>')
    .replace(/\s+style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, true);
      return cleaned ? ` style="${cleaned}"` : '';
    })
    .replace(/\s+style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, true);
      return cleaned ? ` style="${cleaned}"` : '';
    });

  return sanitizeNewsletterRichHtml(out);
}

export function isRichHtmlContent(body: string): boolean {
  if (!body || typeof body !== 'string') return false;
  return /<\s*(?:p|div|h[1-6]|ul|ol|li|blockquote|strong|b|em|i|u|a|img|br|table|tr|td|hr)\b[^>]*>/i.test(body);
}

/**
 * Formats either rich-text HTML or plain text into email-client-compatible, high-contrast HTML body fragments.
 * Supports explicit light and dark preview themes while neutralizing unreadable pasted inline text colors.
 */
export function formatNewsletterBodyForEmail(
  body: string,
  options?: { theme?: 'light' | 'dark' }
): string {
  const theme = options?.theme === 'dark' ? 'dark' : 'light';
  const palette = theme === 'dark'
    ? {
        bodyText: '#e2e8f0',
        headingText: '#f8fafc',
        subHeadingText: '#f1f5f9',
        quoteBg: '#1e293b',
        quoteText: '#cbd5e1',
        linkText: '#fb7185',
        border: '#334155',
      }
    : {
        bodyText: '#1e293b',
        headingText: '#0f172a',
        subHeadingText: '#0f172a',
        quoteBg: '#f8fafc',
        quoteText: '#334155',
        linkText: '#be123c',
        border: '#cbd5e1',
      };

  const raw = String(body || '').trim();
  if (!raw) {
    return `<p class="nl-p" style="margin: 0 0 16px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText};"></p>`;
  }

  if (isRichHtmlContent(raw)) {
    let clean = sanitizeNewsletterRichHtml(raw);
    // Normalize pasted inline color/background-color declarations that ruin legibility in dark or light containers
    clean = clean
      .replace(/style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
        const cleanedDecl = styleContent
          .split(';')
          .map((d) => d.trim())
          .filter((d) => {
            if (!d) return false;
            const lower = d.toLowerCase();
            if (lower.startsWith('background-color:') || lower.startsWith('background:')) return false;
            if (lower.startsWith('color:')) return false;
            return true;
          })
          .join('; ');
        return cleanedDecl ? `style="${cleanedDecl}; color: ${palette.bodyText};"` : '';
      })
      .replace(/style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
        const cleanedDecl = styleContent
          .split(';')
          .map((d) => d.trim())
          .filter((d) => {
            if (!d) return false;
            const lower = d.toLowerCase();
            if (lower.startsWith('background-color:') || lower.startsWith('background:')) return false;
            if (lower.startsWith('color:')) return false;
            return true;
          })
          .join('; ');
        return cleanedDecl ? `style="${cleanedDecl}; color: ${palette.bodyText};"` : '';
      })
      .replace(/<font\b[^>]*color\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)[^>]*>/gi, '<span>')
      .replace(/<\/font>/gi, '</span>');

    clean = clean
      .replace(/<p(?![^>]*style=)/gi, `<p class="nl-p" style="margin: 0 0 16px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText};"`)
      .replace(/<div(?![^>]*style=)/gi, `<div class="nl-div" style="margin: 0 0 12px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText};"`)
      .replace(/<h1(?![^>]*style=)/gi, `<h1 class="nl-h2" style="margin: 24px 0 12px 0; font-size: 22px; font-weight: 800; color: ${palette.headingText}; line-height: 1.3;"`)
      .replace(/<h2(?![^>]*style=)/gi, `<h2 style="margin: 22px 0 10px 0; font-size: 20px; font-weight: 700; color: ${palette.headingText}; line-height: 1.3;" class="nl-h2"`)
      .replace(/<h3(?![^>]*style=)/gi, `<h3 class="nl-h3" style="margin: 18px 0 8px 0; font-size: 17px; font-weight: 700; color: ${palette.subHeadingText}; line-height: 1.35;"`)
      .replace(/<ul(?![^>]*style=)/gi, `<ul class="nl-list" style="margin: 0 0 16px 20px; padding-left: 18px; color: ${palette.bodyText}; line-height: 1.7; font-size: 16px;"`)
      .replace(/<ol(?![^>]*style=)/gi, `<ol class="nl-list" style="margin: 0 0 16px 20px; padding-left: 18px; color: ${palette.bodyText}; line-height: 1.7; font-size: 16px;"`)
      .replace(/<li(?![^>]*style=)/gi, `<li class="nl-li" style="margin: 0 0 8px 0; color: ${palette.bodyText};"`)
      .replace(/<blockquote(?![^>]*style=)/gi, `<blockquote class="nl-quote" style="margin: 16px 0; padding: 12px 16px; border-left: 3px solid #e11d48; background-color: ${palette.quoteBg}; color: ${palette.quoteText}; font-style: italic; border-radius: 6px;"`)
      .replace(/<a(?![^>]*style=)/gi, `<a class="nl-link" style="color: ${palette.linkText}; text-decoration: underline; font-weight: 600;"`)
      .replace(/<hr(?![^>]*style=)/gi, `<hr style="border: 0; border-top: 1px solid ${palette.border}; margin: 20px 0;"`)
      .replace(/<img(?![^>]*style=)/gi, '<img style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 14px auto;"');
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
    .map((p) => `<p class="nl-p" style="margin: 0 0 16px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText};">${escapeBasic(p).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

export interface BatchDistributionEntry {
  batchNumber: number;
  startSerial: number;
  endSerial: number;
  recipientCount: number;
}

export interface BatchDistributionPlan {
  totalEligible: number;
  startSerial: number;
  endSerial: number;
  targetRecipientCount: number;
  batchSize: number;
  totalBatches: number;
  batches: BatchDistributionEntry[];
}

/**
 * Splits active subscribers (either full list or a custom [startSerial..endSerial] slice)
 * into deterministic sequential batches. For example:
 * 1,361 subscribers @ 200 per batch => 7 batches (Batches 1-6 = 200, Batch 7 = 161).
 */
export function computeBatchDistributionPlan(
  totalEligible: number,
  batchSizeInput: number,
  startSerialInput?: number,
  endSerialInput?: number
): BatchDistributionPlan {
  const safeTotal = Math.max(0, Math.floor(Number(totalEligible) || 0));
  if (safeTotal === 0) {
    return {
      totalEligible: 0,
      startSerial: 1,
      endSerial: 0,
      targetRecipientCount: 0,
      batchSize: Math.max(1, Math.floor(Number(batchSizeInput) || 200)),
      totalBatches: 0,
      batches: [],
    };
  }

  const startSerial = Math.max(1, Math.min(safeTotal, Math.floor(Number(startSerialInput) || 1)));
  const endSerial = endSerialInput !== undefined && Number(endSerialInput) > 0
    ? Math.max(startSerial, Math.min(safeTotal, Math.floor(Number(endSerialInput))))
    : safeTotal;

  const targetRecipientCount = endSerial - startSerial + 1;
  const rawBatchSize = Math.floor(Number(batchSizeInput) || 0);
  const batchSize = rawBatchSize > 0 ? Math.min(rawBatchSize, Math.max(1, targetRecipientCount)) : targetRecipientCount;

  const batches: BatchDistributionEntry[] = [];
  let cursor = startSerial;
  let batchNumber = 1;
  while (cursor <= endSerial) {
    const batchEnd = Math.min(endSerial, cursor + batchSize - 1);
    batches.push({
      batchNumber,
      startSerial: cursor,
      endSerial: batchEnd,
      recipientCount: batchEnd - cursor + 1,
    });
    cursor = batchEnd + 1;
    batchNumber++;
  }

  return {
    totalEligible: safeTotal,
    startSerial,
    endSerial,
    targetRecipientCount,
    batchSize,
    totalBatches: batches.length,
    batches,
  };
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
    (s) => s && evaluateNewsletterRecipientEligibility(s.email, { subscriberRecord: s }).eligible
  ).length;
  const unsubscribedSubscribers = subscribers.filter(
    (s) => s && s.status !== 'deleted' && !evaluateNewsletterRecipientEligibility(s.email, { subscriberRecord: s }).eligible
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
    sentCampaignsCount: scheduled.filter((n) => n?.status === 'sent' || n?.status === 'completed').length + sent.length,
    failedCampaignsCount: scheduled.filter((n) => n?.status === 'failed' || n?.status === 'partially_failed').length,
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

function escapeEmailHtmlAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RenderNewsletterEmailOptions {
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  unsubscribeUrl?: string;
  embeddedImages?: Array<{ url?: string; publicUrl?: string; filename?: string; cid?: string; base64Content?: string; mimeType?: string }>;
  imagePosition?: 'top' | 'middle' | 'bottom' | string;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both' | string;
  useCidForEmail?: boolean;
  theme?: 'light' | 'dark';
}

/**
 * Renders the full responsive HTML newsletter layout used across live previews and dispatchers.
 * Ensures subject, headings, formatted content, images, links, CTA button, and unsubscribe footer render reliably on desktop and mobile.
 */
export function renderNewsletterEmailHtml(options: RenderNewsletterEmailOptions): string {
  const {
    subject,
    heading,
    body,
    bannerUrl,
    buttonLabel,
    buttonUrl,
    unsubscribeUrl = 'https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token',
    embeddedImages = [],
    imagePosition = 'top',
    imageDeliveryMethod = 'embed',
    useCidForEmail = false,
    theme = 'light',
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
        if (!img) return '';
        let imgSrc = '';
        if (useCidForEmail && img.cid && img.base64Content) {
          imgSrc = `cid:${img.cid}`;
        } else if (img.url && String(img.url).trim()) {
          imgSrc = String(img.url).trim();
        } else if (img.publicUrl && String(img.publicUrl).trim()) {
          imgSrc = String(img.publicUrl).trim();
        } else if (img.base64Content) {
          imgSrc = `data:${img.mimeType || 'image/jpeg'};base64,${img.base64Content}`;
        }
        if (!imgSrc) return '';
        return `
      <div style="margin: 20px 0; text-align: center;">
        <img src="${escapeEmailHtmlAttr(imgSrc)}" alt="${escapeEmailHtmlAttr(img.filename || 'Embedded Newsletter Image')}" width="550" style="width: 100%; max-width: 100%; height: auto; border-radius: 10px; display: block; border: 0; outline: none; text-decoration: none; margin: 0 auto; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);" />
      </div>`;
      })
      .join('');
  }

  const cleanBodyInput = String(body || '').trim() || 'Your newsletter message body will appear here.';
  const richContentDetected = isRichHtmlContent(cleanBodyInput);
  const bodyHtml = formatNewsletterBodyForEmail(cleanBodyInput, { theme: isDark ? 'dark' : 'light' });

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
        const rawParagraphs = cleanBodyInput.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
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

  const safeSubject = escapeEmailHtmlAttr(subject || 'TonyGists Media and Technology Hub Broadcast');
  const cleanBannerUrl = String(bannerUrl || '').trim();
  const safeBannerUrl =
    cleanBannerUrl &&
    cleanBannerUrl !== 'Newsletter Banner' &&
    cleanBannerUrl !== 'undefined' &&
    cleanBannerUrl !== 'null'
      ? cleanBannerUrl
      : '';
  const safeButtonLabel = String(buttonLabel || '').trim();
  const safeButtonUrl = String(buttonUrl || '').trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${safeSubject}</title>
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    .nl-body-content { font-size: 16px !important; line-height: 1.7 !important; color: ${bodyTextColor} !important; word-break: break-word; }
    .nl-body-content a { color: ${linkColor}; text-decoration: underline; }
    .nl-body-content img { max-width: 100% !important; height: auto !important; }
    @media (prefers-color-scheme: dark) {
      .nl-adaptive-outer { background-color: #020617 !important; }
      .nl-adaptive-card { background-color: #0f172a !important; border-color: #334155 !important; }
      .nl-adaptive-heading { color: #f8fafc !important; }
      .nl-adaptive-body, .nl-adaptive-body p, .nl-adaptive-body li, .nl-adaptive-body span, .nl-adaptive-body div { color: #e2e8f0 !important; }
      .nl-adaptive-body h1, .nl-adaptive-body h2, .nl-adaptive-body h3, .nl-adaptive-body strong { color: #f8fafc !important; }
      .nl-adaptive-footer { background-color: #1e293b !important; border-top-color: #334155 !important; color: #cbd5e1 !important; }
    }
  </style>
</head>
<body class="${isDark ? '' : 'nl-adaptive-outer'}" style="margin: 0; padding: 0; background-color: ${outerBg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${bodyTextColor};">
  <table class="${isDark ? '' : 'nl-adaptive-outer'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${outerBg}; padding: 16px 8px;">
    <tr>
      <td align="center">
        <table class="${isDark ? '' : 'nl-adaptive-card'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: ${cardBg}; border-radius: 12px; overflow: hidden; border: 1px solid ${cardBorder}; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);">
          <tr>
            <td style="background-color: #0f172a; padding: 24px; text-align: center; border-bottom: 3px solid #e11d48;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">TonyGists <span style="color: #f43f5e;">Media and Technology Hub</span></h1>
              <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Official Broadcast Newsletter</p>
            </td>
          </tr>
          ${safeBannerUrl ? `
          <tr>
            <td style="padding: 0; margin: 0; text-align: center; background-color: #0f172a;">
              <img src="${escapeEmailHtmlAttr(safeBannerUrl)}" alt="TonyGists Media and Technology Hub Newsletter Banner" width="600" style="width: 100%; max-width: 100%; height: auto; max-height: 320px; object-fit: cover; display: block; border: 0; outline: none; text-decoration: none; margin: 0 auto;" />
            </td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 28px 22px;">
              ${heading && String(heading).trim() ? `<h2 class="${isDark ? '' : 'nl-adaptive-heading'}" style="margin: 0 0 18px 0; color: ${headingColor}; font-size: 22px; font-weight: 700; line-height: 1.35;">${escapeEmailHtmlAttr(String(heading).trim())}</h2>` : ''}
              <div class="nl-body-content ${isDark ? '' : 'nl-adaptive-body'}" style="font-size: 16px; color: ${bodyTextColor}; line-height: 1.7;">
                ${formattedBody}
              </div>
              ${safeButtonLabel && safeButtonUrl ? `
              <div style="margin: 28px 0 12px 0; text-align: center;">
                <a href="${escapeEmailHtmlAttr(safeButtonUrl)}" style="background-color: #e11d48; color: #ffffff; padding: 13px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-block; font-size: 15px;">
                  ${escapeEmailHtmlAttr(safeButtonLabel)}
                </a>
              </div>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td class="${isDark ? '' : 'nl-adaptive-footer'}" style="background-color: ${footerBg}; padding: 20px 22px; text-align: center; border-top: 1px solid ${footerBorder}; font-size: 13px; color: ${footerTextColor}; line-height: 1.6;">
              <p style="margin: 0 0 8px 0; font-weight: 600; color: ${footerHeadingColor};">TonyGists Media and Technology Hub &bull; West Africa Digital Publishing</p>
              <p style="margin: 0 0 12px 0;">You are receiving this broadcast because you subscribed at <a href="https://tonygists.name.ng" style="color: ${linkColor}; text-decoration: none;">tonygists.name.ng</a>.</p>
              <p style="margin: 0;">
                <a href="${escapeEmailHtmlAttr(unsubscribeUrl)}" style="color: ${linkColor}; text-decoration: underline; font-weight: 600;">Unsubscribe from updates</a>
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

