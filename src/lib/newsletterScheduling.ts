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

const NAMED_CSS_RGB: Record<string, [number, number, number]> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  navy: [0, 0, 128],
  darkblue: [0, 0, 139],
  mediumblue: [0, 0, 205],
  blue: [0, 0, 255],
  royalblue: [65, 105, 225],
  midnightblue: [25, 25, 112],
  darkslategray: [47, 79, 79],
  darkslategrey: [47, 79, 79],
  dimgray: [105, 105, 105],
  dimgrey: [105, 105, 105],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  slategray: [112, 128, 144],
  slategrey: [112, 128, 144],
  indigo: [75, 0, 130],
  purple: [128, 0, 128],
  maroon: [128, 0, 0],
  darkred: [139, 0, 0],
  crimson: [220, 20, 60],
  red: [255, 0, 0],
  brown: [165, 42, 42],
  darkgreen: [0, 100, 0],
  green: [0, 128, 0],
  darkcyan: [0, 139, 139],
  teal: [0, 128, 128],
  gold: [255, 215, 0],
  goldenrod: [218, 165, 32],
  darkgoldenrod: [184, 134, 11],
  orange: [255, 165, 0],
  darkorange: [255, 140, 0],
};

function parseCssColorRgb(rawValue: string): [number, number, number] | null {
  const val = String(rawValue || '').replace(/!important/gi, '').trim().toLowerCase();
  if (!val) return null;
  if (NAMED_CSS_RGB[val]) return NAMED_CSS_RGB[val];

  const hexMatch = val.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }

  const rgbMatch = val.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }

  return null;
}

function getCssColorLuminance(rawValue: string): number | null {
  const rgb = parseCssColorRgb(rawValue);
  if (!rgb) return null;
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function isPageCanvasBackgroundColor(rawValue: string): boolean {
  const val = String(rawValue || '').replace(/!important/gi, '').trim().toLowerCase();
  if (!val) return true;
  if (val === 'transparent' || val === 'none' || val === 'initial' || val === 'inherit' || val === 'unset' || val === 'window' || val === 'windowbackground') {
    return true;
  }
  const rgb = parseCssColorRgb(val);
  if (!rgb) return false;
  return rgb[0] >= 246 && rgb[1] >= 246 && rgb[2] >= 246;
}

function isSafeCssColorValue(val: string): boolean {
  const cleaned = val.replace(/!important/gi, '').trim().toLowerCase();
  if (!cleaned) return false;
  if (/^(?:#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|[a-z]{3,24})$/i.test(cleaned)) {
    return true;
  }
  return false;
}

const ALLOWED_RICHTEXT_STYLE_PROPS = new Set([
  'color',
  'background',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-decoration-line',
  'text-decoration-color',
  'text-align',
  'line-height',
  'letter-spacing',
  'text-indent',
  'white-space',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'border',
  'border-top',
  'border-bottom',
  'border-left',
  'border-right',
  'border-color',
  'border-width',
  'border-style',
  'border-collapse',
  'border-spacing',
  'border-radius',
  'width',
  'max-width',
  'vertical-align',
  'list-style-type',
]);

function adaptColorForDarkPreview(val: string): string {
  const rgb = parseCssColorRgb(val);
  if (!rgb) return val;
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  if (lum >= 85) return val;
  // Preserve cool blue/navy hue when brightening for dark surface previews
  if (rgb[2] > rgb[0] + 25 && rgb[2] > rgb[1] + 20) {
    return '#93c5fd';
  }
  return '#e2e8f0';
}

function cleanInlineStyleAttr(
  styleContent: string,
  options: { stripCanvasWhiteBg?: boolean; darkPreviewMode?: boolean } = {}
): string {
  const { stripCanvasWhiteBg = false, darkPreviewMode = false } = options;
  const declarations = new Map<string, string>();

  for (const rawDecl of styleContent.split(';')) {
    const d = rawDecl.trim();
    if (!d) continue;
    const colonIdx = d.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = d.slice(0, colonIdx).trim().toLowerCase();
    let val = d.slice(colonIdx + 1).replace(/!important/gi, '').trim();
    if (!val) continue;

    // Security checks: block CSS injection / remote fetches / expressions
    if (/url\s*\(|expression\s*\(|javascript:|vbscript:|-moz-binding|behavior:|@import/i.test(val)) {
      continue;
    }
    if (prop.startsWith('mso-') || !ALLOWED_RICHTEXT_STYLE_PROPS.has(prop)) {
      continue;
    }

    if (prop === 'background' || prop === 'background-color') {
      if (stripCanvasWhiteBg && isPageCanvasBackgroundColor(val)) {
        continue;
      }
      if (!isSafeCssColorValue(val)) {
        continue;
      }
      if (darkPreviewMode && isPageCanvasBackgroundColor(val)) {
        continue;
      }
    }

    if (prop === 'color') {
      const lowerVal = val.toLowerCase();
      if (
        lowerVal === 'windowtext' ||
        lowerVal === 'canvastext' ||
        lowerVal === 'buttontext' ||
        lowerVal === 'initial' ||
        lowerVal === 'inherit' ||
        lowerVal === 'unset' ||
        lowerVal === 'currentcolor' ||
        lowerVal === 'transparent'
      ) {
        continue;
      }
      if (darkPreviewMode) {
        val = adaptColorForDarkPreview(val);
      }
    }

    declarations.set(prop, val);
  }

  return Array.from(declarations.entries())
    .map(([prop, val]) => `${prop}: ${val}`)
    .join('; ');
}

function mapLegacyFontSizeToPx(sizeAttr: string): string | null {
  const num = Number(String(sizeAttr || '').trim());
  const map: Record<number, string> = {
    1: '10px',
    2: '13px',
    3: '16px',
    4: '18px',
    5: '24px',
    6: '32px',
    7: '42px',
  };
  return map[num] || null;
}

function convertLegacyFontTagsAndAlignAttrs(html: string): string {
  let out = html.replace(/<font\b([^>]*)>/gi, (_m, attrs: string) => {
    const styles: string[] = [];
    const colorMatch = attrs.match(/\bcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (colorMatch) {
      const c = (colorMatch[1] || colorMatch[2] || colorMatch[3] || '').trim();
      if (c) styles.push(`color: ${c}`);
    }
    const faceMatch = attrs.match(/\bface\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (faceMatch) {
      const f = (faceMatch[1] || faceMatch[2] || faceMatch[3] || '').trim();
      if (f) styles.push(`font-family: ${f}`);
    }
    const sizeMatch = attrs.match(/\bsize\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (sizeMatch) {
      const s = mapLegacyFontSizeToPx(sizeMatch[1] || sizeMatch[2] || sizeMatch[3] || '');
      if (s) styles.push(`font-size: ${s}`);
    }
    const styleMatch = attrs.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (styleMatch) {
      const s = (styleMatch[1] || styleMatch[2] || '').trim();
      if (s) styles.push(s);
    }
    const combined = cleanInlineStyleAttr(styles.join('; '));
    return combined ? `<span style="${combined}">` : '<span>';
  }).replace(/<\/font>/gi, '</span>');

  // Fold HTML align="center|right|left|justify" attributes into inline text-align CSS
  out = out.replace(
    /<(p|div|h[1-6]|td|th|li|blockquote)\b([^>]*?)\balign\s*=\s*(?:"(left|center|right|justify)"|'(left|center|right|justify)'|(left|center|right|justify))([^>]*)>/gi,
    (_m, tag: string, before: string, a1: string, a2: string, a3: string, after: string) => {
      const align = (a1 || a2 || a3 || '').toLowerCase();
      const rawAttrs = `${before} ${after}`.trim();
      if (/\bstyle\s*=/i.test(rawAttrs)) {
        const updated = rawAttrs.replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i, (_sm, s1: string, s2: string) => {
          const existing = (s1 || s2 || '').trim();
          const hasTextAlign = /(?:^|;)\s*text-align\s*:/i.test(existing);
          const merged = hasTextAlign ? existing : `${existing ? existing + '; ' : ''}text-align: ${align}`;
          return `style="${merged}"`;
        });
        return `<${tag} ${updated}>`;
      }
      return `<${tag}${rawAttrs ? ' ' + rawAttrs : ''} style="text-align: ${align}">`;
    }
  );

  return out;
}

/**
 * Sanitizes rich-text HTML authored in the admin editor for safe rendering
 * in email templates and previews (removes script/style/iframe/event handlers/js URLs while preserving safe typography, colors, alignment, spacing, and tables).
 */
export function sanitizeNewsletterRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let out = input
    // Drop HTML comments and script, style, iframe, object, embed, form, xml, svg blocks completely
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|svg|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|meta|link|base)\b[^>]*\/?>/gi, '')
    // Remove inline event handlers (onclick, onerror, onload, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript:/vbscript:/data:text/html URLs
    .replace(/(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*')/gi, '$1="#"');

  out = convertLegacyFontTagsAndAlignAttrs(out);

  // Clean inline styles (allow safe colors, alignment, font sizes, margins, padding, borders, highlights)
  out = out
    .replace(/\s+style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, { stripCanvasWhiteBg: false });
      return cleaned ? ` style="${cleaned}"` : '';
    })
    .replace(/\s+style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, { stripCanvasWhiteBg: false });
      return cleaned ? ` style="${cleaned}"` : '';
    });

  return out.trim();
}

/**
 * Normalizes HTML pasted from Microsoft Word, Google Docs, Gmail, or websites
 * while faithfully preserving headings, colors, highlights, alignment, bold/italic/underline, lists, tables, and vertical spacing.
 */
export function normalizePastedNewsletterHtml(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let out = input
    // Strip Word conditional comments & Office XML metadata blocks
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|svg|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|xml|iframe|object|embed|form|meta|link|base)\b[^>]*\/?>/gi, '')
    // Preserve intentional empty spacer paragraphs from Word (<p><o:p>&nbsp;</o:p></p>) as visible vertical spacing
    .replace(/<(p|div)\b([^>]*)>\s*<o:p\b[^>]*>\s*(?:&nbsp;|\u00a0)?\s*<\/o:p>\s*<\/\1>/gi, '<$1$2><br/></$1>')
    .replace(/<\/?o:p\b[^>]*>/gi, '')
    .replace(/<\/?w:[^>]*>/gi, '')
    .replace(/<\/?m:[^>]*>/gi, '')
    .replace(/<\/?v:[^>]*>/gi, '')
    // Remove proprietary editor class/id/bgcolor attributes while keeping align & inline style
    .replace(/\s+(?:class|id|bgcolor)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  out = convertLegacyFontTagsAndAlignAttrs(out);

  out = out
    .replace(/\s+style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, { stripCanvasWhiteBg: true });
      return cleaned ? ` style="${cleaned}"` : '';
    })
    .replace(/\s+style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
      const cleaned = cleanInlineStyleAttr(styleContent, { stripCanvasWhiteBg: true });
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
    const isDarkTheme = theme === 'dark';

    // Preserve user-authored inline colors, alignment, font sizes, highlights, and borders.
    // On dark previews, brighten ultra-dark/black text automatically while preserving gold/brand accent colors.
    clean = clean
      .replace(/style\s*=\s*"([^"]*)"/gi, (_m, styleContent: string) => {
        const cleanedDecl = cleanInlineStyleAttr(styleContent, {
          stripCanvasWhiteBg: true,
          darkPreviewMode: isDarkTheme,
        });
        return cleanedDecl ? `style="${cleanedDecl}"` : '';
      })
      .replace(/style\s*=\s*'([^']*)'/gi, (_m, styleContent: string) => {
        const cleanedDecl = cleanInlineStyleAttr(styleContent, {
          stripCanvasWhiteBg: true,
          darkPreviewMode: isDarkTheme,
        });
        return cleanedDecl ? `style="${cleanedDecl}"` : '';
      });

    const mergeDefaultTagStyle = (tagRegex: RegExp, defaults: string) => {
      clean = clean.replace(tagRegex, (fullTag: string, attrs: string = '') => {
        if (/\bstyle\s*=\s*(?:"[^"]*"|'[^']*')/i.test(attrs)) {
          return fullTag.replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i, (_sm, s1: string, s2: string) => {
            const existing = (s1 || s2 || '').trim();
            const existingProps = new Set(
              existing
                .split(';')
                .map((d) => d.split(':')[0]?.trim().toLowerCase())
                .filter(Boolean)
            );
            const missingDefaults = defaults
              .split(';')
              .map((d) => d.trim())
              .filter((d) => {
                if (!d) return false;
                const prop = d.split(':')[0]?.trim().toLowerCase();
                return prop && !existingProps.has(prop);
              });
            const merged = [existing, ...missingDefaults].filter(Boolean).join('; ');
            return `style="${merged}"`;
          });
        }
        const tagMatch = fullTag.match(/^<([a-z0-9]+)/i);
        const tagName = tagMatch ? tagMatch[1] : 'p';
        return `<${tagName}${attrs} style="${defaults}">`;
      });
    };

    mergeDefaultTagStyle(/<p(\b[^>]*)>/gi, `margin: 0 0 14px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText}`);
    mergeDefaultTagStyle(/<div(\b[^>]*)>/gi, `margin: 0 0 10px 0; line-height: 1.7; font-size: 16px; color: ${palette.bodyText}`);
    mergeDefaultTagStyle(/<h1(\b[^>]*)>/gi, `margin: 20px 0 10px 0; font-size: 24px; font-weight: 800; color: ${palette.headingText}; line-height: 1.3`);
    mergeDefaultTagStyle(/<h2(\b[^>]*)>/gi, `margin: 18px 0 8px 0; font-size: 20px; font-weight: 700; color: ${palette.headingText}; line-height: 1.3`);
    mergeDefaultTagStyle(/<h3(\b[^>]*)>/gi, `margin: 16px 0 6px 0; font-size: 17px; font-weight: 700; color: ${palette.subHeadingText}; line-height: 1.35`);
    mergeDefaultTagStyle(/<h4(\b[^>]*)>/gi, `margin: 14px 0 6px 0; font-size: 15px; font-weight: 700; color: ${palette.subHeadingText}; line-height: 1.4`);
    mergeDefaultTagStyle(/<ul(\b[^>]*)>/gi, `margin: 0 0 16px 20px; padding-left: 18px; color: ${palette.bodyText}; line-height: 1.7; font-size: 16px`);
    mergeDefaultTagStyle(/<ol(\b[^>]*)>/gi, `margin: 0 0 16px 20px; padding-left: 18px; color: ${palette.bodyText}; line-height: 1.7; font-size: 16px`);
    mergeDefaultTagStyle(/<li(\b[^>]*)>/gi, `margin: 0 0 6px 0; line-height: 1.65; color: ${palette.bodyText}`);
    mergeDefaultTagStyle(/<blockquote(\b[^>]*)>/gi, `margin: 16px 0; padding: 12px 16px; border-left: 3px solid #e11d48; background-color: ${palette.quoteBg}; color: ${palette.quoteText}; font-style: italic; border-radius: 6px`);
    mergeDefaultTagStyle(/<a(\b[^>]*)>/gi, `color: ${palette.linkText}; text-decoration: underline; font-weight: 600`);
    mergeDefaultTagStyle(/<table(\b[^>]*)>/gi, `width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 15px; color: ${palette.bodyText}`);
    mergeDefaultTagStyle(/<th(\b[^>]*)>/gi, `padding: 10px 12px; border: 1px solid ${palette.border}; font-weight: 700; text-align: left; color: ${palette.headingText}`);
    mergeDefaultTagStyle(/<td(\b[^>]*)>/gi, `padding: 10px 12px; border: 1px solid ${palette.border}; vertical-align: top; color: ${palette.bodyText}`);
    mergeDefaultTagStyle(/<hr(\b[^>]*)>/gi, `border: 0; border-top: 1px solid ${palette.border}; margin: 20px 0`);
    mergeDefaultTagStyle(/<img(\b[^>]*)>/gi, `max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 14px auto`);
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

