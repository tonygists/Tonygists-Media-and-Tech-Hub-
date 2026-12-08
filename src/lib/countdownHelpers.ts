import type {
  CountdownEvent,
  CountdownEventType,
  CountdownGradientPresetId,
  CountdownPermissionAction,
  CountdownPermissionMatrix,
  CountdownSettings,
  CountdownStatus,
  CountdownThemeMode,
  PublicCountdownPayload,
} from '../types';

export const COUNTDOWN_EVENT_TYPES: Array<{
  id: CountdownEventType;
  label: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultCompletionMessage: string;
  suggestedPreset: CountdownGradientPresetId;
}> = [
  {
    id: 'christmas',
    label: 'Christmas',
    defaultTitle: 'Christmas Celebration Countdown',
    defaultDescription: 'Counting down to joy, warmth, and the Christmas holiday season with TonyGists.',
    defaultCompletionMessage: 'Merry Christmas! Wishing you joy, peace, and celebration.',
    suggestedPreset: 'sunset_gold',
  },
  {
    id: 'new_year',
    label: 'New Year',
    defaultTitle: 'New Year Countdown',
    defaultDescription: 'Get ready for a fresh chapter of innovation, growth, and opportunity.',
    defaultCompletionMessage: 'Happy New Year! Welcome to new possibilities ahead.',
    suggestedPreset: 'royal_obsidian',
  },
  {
    id: 'easter',
    label: 'Easter',
    defaultTitle: 'Easter Celebration Countdown',
    defaultDescription: 'Join us as we count down to Easter Sunday and special community gatherings.',
    defaultCompletionMessage: 'Happy Easter! Wishing you renewed hope and joy.',
    suggestedPreset: 'aurora_prism',
  },
  {
    id: 'birthday',
    label: 'Birthdays',
    defaultTitle: 'Birthday Celebration Countdown',
    defaultDescription: 'Counting down the moments to an unforgettable birthday milestone.',
    defaultCompletionMessage: 'Happy Birthday! May today bring celebration and joy.',
    suggestedPreset: 'electric_rose',
  },
  {
    id: 'wedding_anniversary',
    label: 'Wedding Anniversaries',
    defaultTitle: 'Wedding Anniversary Countdown',
    defaultDescription: 'Celebrating enduring love, partnership, and cherished memories together.',
    defaultCompletionMessage: 'Happy Anniversary! Here is to many more wonderful years together.',
    suggestedPreset: 'sunset_gold',
  },
  {
    id: 'church_programme',
    label: 'Church Programmes',
    defaultTitle: 'Special Church Programme Countdown',
    defaultDescription: 'Prepare to attend our upcoming worship gathering, revival, and fellowship service.',
    defaultCompletionMessage: 'The programme has begun! Welcome and be blessed.',
    suggestedPreset: 'royal_obsidian',
  },
  {
    id: 'conference',
    label: 'Conferences',
    defaultTitle: 'Annual Tech & Innovation Conference',
    defaultDescription: 'Keynotes, workshops, and live networking sessions start soon.',
    defaultCompletionMessage: 'Conference doors are now open! Join the live sessions.',
    suggestedPreset: 'aurora_prism',
  },
  {
    id: 'product_launch',
    label: 'Product Launches',
    defaultTitle: 'New Product Launch Countdown',
    defaultDescription: 'Something powerful is arriving on the TonyGists digital ecosystem.',
    defaultCompletionMessage: 'We are live! Explore the new release now.',
    suggestedPreset: 'ocean_gold',
  },
  {
    id: 'school_examination',
    label: 'School Examinations',
    defaultTitle: 'Examination Readiness Countdown',
    defaultDescription: 'Stay focused and prepare confidently for the upcoming examination date.',
    defaultCompletionMessage: 'Examination day is here! Wishing every candidate outstanding success.',
    suggestedPreset: 'pearl_daylight',
  },
  {
    id: 'special_occasion',
    label: 'Special Occasions',
    defaultTitle: 'Special Occasion Countdown',
    defaultDescription: 'Counting down every second to a memorable community milestone.',
    defaultCompletionMessage: 'The wait is over! Welcome to the celebration.',
    suggestedPreset: 'electric_rose',
  },
  {
    id: 'custom',
    label: 'Custom Events',
    defaultTitle: 'Upcoming Event Countdown',
    defaultDescription: 'Live countdown powered by TonyGists Smart Countdown Manager.',
    defaultCompletionMessage: 'The event has started!',
    suggestedPreset: 'aurora_prism',
  },
];

export interface CountdownGradientThemeSpec {
  id: CountdownGradientPresetId;
  label: string;
  themeMode: CountdownThemeMode;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  gradientCss: string;
}

export const COUNTDOWN_GRADIENT_PRESETS: Record<CountdownGradientPresetId, CountdownGradientThemeSpec> = {
  aurora_prism: {
    id: 'aurora_prism',
    label: 'Blue · Purple · Pink Aurora',
    themeMode: 'dark',
    primaryColor: '#1e3a8a',
    secondaryColor: '#9333ea',
    accentColor: '#ec4899',
    textColor: '#ffffff',
    gradientCss: 'linear-gradient(135deg, #1d4ed8 0%, #7c3aed 48%, #ec4899 100%)',
  },
  sunset_gold: {
    id: 'sunset_gold',
    label: 'Pink · Orange · Gold Sunset',
    themeMode: 'dark',
    primaryColor: '#be185d',
    secondaryColor: '#f97316',
    accentColor: '#f59e0b',
    textColor: '#ffffff',
    gradientCss: 'linear-gradient(135deg, #db2777 0%, #f97316 52%, #eab308 100%)',
  },
  royal_obsidian: {
    id: 'royal_obsidian',
    label: 'Royal Blue · Gold Obsidian',
    themeMode: 'dark',
    primaryColor: '#0f172a',
    secondaryColor: '#1d4ed8',
    accentColor: '#fbbf24',
    textColor: '#f8fafc',
    gradientCss: 'linear-gradient(135deg, #090d16 0%, #1e3a8a 55%, #b45309 100%)',
  },
  electric_rose: {
    id: 'electric_rose',
    label: 'Purple · Pink · Orange Glow',
    themeMode: 'dark',
    primaryColor: '#581c87',
    secondaryColor: '#db2777',
    accentColor: '#fb923c',
    textColor: '#ffffff',
    gradientCss: 'linear-gradient(135deg, #4c1d95 0%, #db2777 54%, #fb923c 100%)',
  },
  pearl_daylight: {
    id: 'pearl_daylight',
    label: 'Clean Light · Blue & Gold Accent',
    themeMode: 'light',
    primaryColor: '#f8fafc',
    secondaryColor: '#e0e7ff',
    accentColor: '#2563eb',
    textColor: '#0f172a',
    gradientCss: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 52%, #fef3c7 100%)',
  },
  ocean_gold: {
    id: 'ocean_gold',
    label: 'Deep Blue · Violet · Gold Horizon',
    themeMode: 'dark',
    primaryColor: '#0c4a6e',
    secondaryColor: '#6d28d9',
    accentColor: '#f59e0b',
    textColor: '#ffffff',
    gradientCss: 'linear-gradient(135deg, #0369a1 0%, #6d28d9 52%, #f59e0b 100%)',
  },
  custom: {
    id: 'custom',
    label: 'Custom Colors',
    themeMode: 'dark',
    primaryColor: '#1d4ed8',
    secondaryColor: '#9333ea',
    accentColor: '#f59e0b',
    textColor: '#ffffff',
    gradientCss: 'linear-gradient(135deg, #1d4ed8 0%, #9333ea 55%, #f59e0b 100%)',
  },
};

export const COUNTDOWN_PERMISSION_ACTIONS: Array<{
  key: CountdownPermissionAction;
  label: string;
  description: string;
}> = [
  { key: 'view', label: 'View', description: 'View countdown events, previews, and embed codes' },
  { key: 'create', label: 'Create', description: 'Create new countdown events or duplicate existing ones' },
  { key: 'edit', label: 'Edit', description: 'Modify titles, target dates, themes, images, and allowed domains' },
  { key: 'delete', label: 'Delete', description: 'Permanently remove countdown events' },
  { key: 'publish', label: 'Publish', description: 'Publish, activate, deactivate, or set the default countdown' },
  { key: 'configure', label: 'Configure', description: 'Manage global widget settings and admin role permissions' },
];

export const DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS: CountdownPermissionMatrix = {
  view: true,
  create: true,
  edit: true,
  delete: false,
  publish: true,
  configure: false,
};

export const FULL_COUNTDOWN_PERMISSIONS: CountdownPermissionMatrix = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  publish: true,
  configure: true,
};

export const DEFAULT_COUNTDOWN_WIDGET_BASE_URL = 'https://www.tonygists.name.ng';

export const DEFAULT_COUNTDOWN_SETTINGS: CountdownSettings = {
  id: 'default',
  defaultEventId: null,
  widgetBaseUrl: DEFAULT_COUNTDOWN_WIDGET_BASE_URL,
  defaultBrandingText: 'Powered by TonyGists',
  defaultBrandingUrl: 'https://www.tonygists.name.ng',
  globalAllowedOrigins: [],
  defaultAdminPermissions: { ...DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS },
  userPermissionOverrides: {},
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const VALID_EVENT_TYPES = new Set<string>(COUNTDOWN_EVENT_TYPES.map((t) => t.id));
const VALID_THEME_MODES = new Set<string>(['dark', 'light', 'auto']);
const VALID_PRESETS = new Set<string>(Object.keys(COUNTDOWN_GRADIENT_PRESETS));
const VALID_STATUSES = new Set<string>(['draft', 'published', 'archived']);
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function sanitizeHexColor(value: any, fallback: string): string {
  const raw = String(value || '').trim();
  if (HEX_COLOR_RE.test(raw)) return raw;
  return fallback;
}

export function isSafeMediaOrLinkUrl(value: any, allowRelativeUpload: boolean = true): boolean {
  const raw = String(value || '').trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:image/svg+xml')
  ) {
    return false;
  }
  if (allowRelativeUpload && (raw.startsWith('/api/uploads/') || raw.startsWith('/uploads/'))) {
    return !raw.includes('..');
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeCountdownUrl(value: any, allowRelativeUpload: boolean = true): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (!isSafeMediaOrLinkUrl(raw, allowRelativeUpload)) return '';
  return raw;
}

export function sanitizeCountdownId(id: any): string {
  const raw = String(id || '').trim();
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

export function normalizeAllowedOrigins(input: any): string[] {
  const rawList: string[] = Array.isArray(input)
    ? input.map((v) => String(v || ''))
    : typeof input === 'string'
    ? input.split(/[\n,]+/)
    : [];

  const out: string[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    let clean = item.trim().toLowerCase();
    if (!clean) continue;
    clean = clean.replace(/^https?:\/\//, '');
    clean = clean.split('/')[0] || '';
    clean = clean.replace(/:\d+$/, '');
    clean = clean.replace(/^\.+|\.+$/g, '');
    if (!clean || clean.length > 253) continue;
    if (!/^(\*\.)?[a-z0-9.-]+$/.test(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function normalizeCountdownSettings(raw?: any): CountdownSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  const defaultAdminPerms: CountdownPermissionMatrix = {
    view: src.defaultAdminPermissions?.view !== undefined ? Boolean(src.defaultAdminPermissions.view) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.view,
    create: src.defaultAdminPermissions?.create !== undefined ? Boolean(src.defaultAdminPermissions.create) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.create,
    edit: src.defaultAdminPermissions?.edit !== undefined ? Boolean(src.defaultAdminPermissions.edit) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.edit,
    delete: src.defaultAdminPermissions?.delete !== undefined ? Boolean(src.defaultAdminPermissions.delete) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.delete,
    publish: src.defaultAdminPermissions?.publish !== undefined ? Boolean(src.defaultAdminPermissions.publish) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.publish,
    configure: src.defaultAdminPermissions?.configure !== undefined ? Boolean(src.defaultAdminPermissions.configure) : DEFAULT_ADMIN_COUNTDOWN_PERMISSIONS.configure,
  };

  const userPermissionOverrides: Record<string, Partial<CountdownPermissionMatrix>> = {};
  if (src.userPermissionOverrides && typeof src.userPermissionOverrides === 'object') {
    for (const [emailKey, perms] of Object.entries(src.userPermissionOverrides)) {
      const normalizedEmail = String(emailKey || '').trim().toLowerCase();
      if (!normalizedEmail || !perms || typeof perms !== 'object') continue;
      const entry: Partial<CountdownPermissionMatrix> = {};
      for (const act of COUNTDOWN_PERMISSION_ACTIONS) {
        if (typeof (perms as any)[act.key] === 'boolean') {
          entry[act.key] = (perms as any)[act.key];
        }
      }
      userPermissionOverrides[normalizedEmail] = entry;
    }
  }

  const baseUrlRaw = sanitizeCountdownUrl(src.widgetBaseUrl, false);
  const widgetBaseUrl = baseUrlRaw
    ? baseUrlRaw.replace(/\/+$/, '')
    : DEFAULT_COUNTDOWN_WIDGET_BASE_URL;

  const brandingUrlRaw = sanitizeCountdownUrl(src.defaultBrandingUrl, false);

  return {
    id: 'default',
    defaultEventId: src.defaultEventId ? sanitizeCountdownId(src.defaultEventId) || null : null,
    widgetBaseUrl,
    defaultBrandingText: String(src.defaultBrandingText || DEFAULT_COUNTDOWN_SETTINGS.defaultBrandingText).trim().slice(0, 80),
    defaultBrandingUrl: brandingUrlRaw || DEFAULT_COUNTDOWN_SETTINGS.defaultBrandingUrl,
    globalAllowedOrigins: normalizeAllowedOrigins(src.globalAllowedOrigins),
    defaultAdminPermissions: defaultAdminPerms,
    userPermissionOverrides,
    updatedBy: src.updatedBy ? String(src.updatedBy).trim().slice(0, 160) : undefined,
    updatedAt: typeof src.updatedAt === 'string' && src.updatedAt ? src.updatedAt : new Date().toISOString(),
  };
}

export interface CountdownAuthContext {
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  email?: string;
  actor?: string;
  role?: 'super_admin' | 'admin' | 'user' | string;
}

export function resolveEffectiveCountdownPermissions(
  authCtx: CountdownAuthContext | null | undefined,
  settings?: CountdownSettings | null
): CountdownPermissionMatrix {
  if (!authCtx || !authCtx.isAdmin) {
    return {
      view: false,
      create: false,
      edit: false,
      delete: false,
      publish: false,
      configure: false,
    };
  }
  if (authCtx.isSuperAdmin || authCtx.role === 'super_admin') {
    return { ...FULL_COUNTDOWN_PERMISSIONS };
  }
  const normalizedSettings = normalizeCountdownSettings(settings);
  const emailKey = String(authCtx.email || authCtx.actor || '').trim().toLowerCase();
  const override = emailKey ? normalizedSettings.userPermissionOverrides[emailKey] : undefined;
  return {
    view: override?.view !== undefined ? override.view : normalizedSettings.defaultAdminPermissions.view,
    create: override?.create !== undefined ? override.create : normalizedSettings.defaultAdminPermissions.create,
    edit: override?.edit !== undefined ? override.edit : normalizedSettings.defaultAdminPermissions.edit,
    delete: override?.delete !== undefined ? override.delete : normalizedSettings.defaultAdminPermissions.delete,
    publish: override?.publish !== undefined ? override.publish : normalizedSettings.defaultAdminPermissions.publish,
    configure: override?.configure !== undefined ? override.configure : normalizedSettings.defaultAdminPermissions.configure,
  };
}

export function hasCountdownPermission(
  authCtx: CountdownAuthContext | null | undefined,
  action: CountdownPermissionAction,
  settings?: CountdownSettings | null
): boolean {
  const matrix = resolveEffectiveCountdownPermissions(authCtx, settings);
  return Boolean(matrix[action]);
}

export function extractOriginHostname(originOrHost: string | null | undefined): string {
  const raw = String(originOrHost || '').trim().toLowerCase();
  if (!raw || raw === 'null') return '';
  try {
    const parsed = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return raw.replace(/^https?:\/\//, '').split('/')[0].replace(/:\d+$/, '').toLowerCase();
  }
}

export function isOriginAuthorizedForCountdown(
  allowedOrigins: string[] | undefined,
  requestOriginOrHost: string | null | undefined
): boolean {
  const list = Array.isArray(allowedOrigins) ? allowedOrigins.filter(Boolean) : [];
  if (list.length === 0) return true;
  const host = extractOriginHostname(requestOriginOrHost);
  if (!host) return false;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (host === 'tonygists.name.ng' || host === 'www.tonygists.name.ng') return true;

  for (const rule of list) {
    const cleanRule = rule.toLowerCase().trim();
    if (!cleanRule) continue;
    if (cleanRule === '*') return true;
    if (cleanRule.startsWith('*.')) {
      const base = cleanRule.slice(2);
      if (host === base || host.endsWith(`.${base}`)) {
        return true;
      }
    } else if (host === cleanRule) {
      return true;
    }
  }
  return false;
}

export function isCountdownPubliclyVisible(
  event: Partial<CountdownEvent> | null | undefined,
  nowMs: number = Date.now(),
  requestOriginOrHost?: string | null
): boolean {
  if (!event || !event.id || !event.title || !event.targetDate) return false;
  if (event.isActive !== true) return false;
  if (event.status !== 'published') return false;

  const targetMs = Date.parse(event.targetDate);
  if (!Number.isFinite(targetMs)) return false;

  if (event.publishAt) {
    const publishMs = Date.parse(event.publishAt);
    if (Number.isFinite(publishMs) && nowMs < publishMs) {
      return false;
    }
  }

  if (event.unpublishAt) {
    const unpublishMs = Date.parse(event.unpublishAt);
    if (Number.isFinite(unpublishMs) && nowMs >= unpublishMs) {
      return false;
    }
  }

  if (requestOriginOrHost && Array.isArray(event.allowedOrigins) && event.allowedOrigins.length > 0) {
    if (!isOriginAuthorizedForCountdown(event.allowedOrigins, requestOriginOrHost)) {
      return false;
    }
  }

  return true;
}

export function computeCountdownRemaining(
  targetDateIso: string,
  nowMs: number = Date.now()
): {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isCompleted: boolean;
} {
  const targetMs = Date.parse(targetDateIso);
  if (!Number.isFinite(targetMs)) {
    return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, isCompleted: true };
  }
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, isCompleted: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalMs: diff, days, hours, minutes, seconds, isCompleted: false };
}

export function validateAndBuildCountdownEvent(params: {
  payload: any;
  existing?: CountdownEvent | null;
  actor?: string;
  forceId?: string;
}): { ok: true; event: CountdownEvent } | { ok: false; status: number; error: string } {
  const { payload, existing, actor, forceId } = params;
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, error: 'Invalid countdown event payload.' };
  }

  const nowIso = new Date().toISOString();
  const title = String(payload.title ?? existing?.title ?? '').trim().slice(0, 140);
  if (!title) {
    return { ok: false, status: 400, error: 'Event title is required.' };
  }

  const rawTargetDate = String(payload.targetDate ?? existing?.targetDate ?? '').trim();
  const targetDateMs = Date.parse(rawTargetDate);
  if (!rawTargetDate || !Number.isFinite(targetDateMs)) {
    return { ok: false, status: 400, error: 'Valid target date and time are required.' };
  }
  const targetDate = new Date(targetDateMs).toISOString();

  let publishAt: string | null = null;
  const rawPublishAt = payload.publishAt !== undefined ? payload.publishAt : existing?.publishAt;
  if (rawPublishAt) {
    const ms = Date.parse(String(rawPublishAt));
    if (!Number.isFinite(ms)) {
      return { ok: false, status: 400, error: 'Invalid scheduled publishAt timestamp.' };
    }
    publishAt = new Date(ms).toISOString();
  }

  let unpublishAt: string | null = null;
  const rawUnpublishAt = payload.unpublishAt !== undefined ? payload.unpublishAt : existing?.unpublishAt;
  if (rawUnpublishAt) {
    const ms = Date.parse(String(rawUnpublishAt));
    if (!Number.isFinite(ms)) {
      return { ok: false, status: 400, error: 'Invalid scheduled unpublishAt timestamp.' };
    }
    unpublishAt = new Date(ms).toISOString();
  }

  if (publishAt && unpublishAt && Date.parse(unpublishAt) <= Date.parse(publishAt)) {
    return { ok: false, status: 400, error: 'Scheduled unpublish date must be after the publish date.' };
  }

  const rawBgImage = payload.backgroundImageUrl !== undefined
    ? payload.backgroundImageUrl
    : existing?.backgroundImageUrl;
  if (rawBgImage && !isSafeMediaOrLinkUrl(rawBgImage, true)) {
    return { ok: false, status: 400, error: 'Background image URL must use https://, http://, or a valid /api/uploads/ path.' };
  }
  const backgroundImageUrl = sanitizeCountdownUrl(rawBgImage, true);

  const rawBrandingUrl = payload.brandingUrl !== undefined ? payload.brandingUrl : existing?.brandingUrl;
  if (rawBrandingUrl && !isSafeMediaOrLinkUrl(rawBrandingUrl, false)) {
    return { ok: false, status: 400, error: 'Branding link URL must start with https:// or http://.' };
  }
  const brandingUrl = sanitizeCountdownUrl(rawBrandingUrl, false) || DEFAULT_COUNTDOWN_WIDGET_BASE_URL;

  const rawCtaUrl = payload.ctaUrl !== undefined ? payload.ctaUrl : existing?.ctaUrl;
  if (rawCtaUrl && !isSafeMediaOrLinkUrl(rawCtaUrl, false)) {
    return { ok: false, status: 400, error: 'Call-to-action URL must start with https:// or http://.' };
  }
  const ctaUrl = sanitizeCountdownUrl(rawCtaUrl, false);

  const rawEventType = String(payload.eventType ?? existing?.eventType ?? 'custom').trim();
  const eventType: CountdownEventType = VALID_EVENT_TYPES.has(rawEventType)
    ? (rawEventType as CountdownEventType)
    : 'custom';

  const rawPreset = String(payload.gradientPreset ?? existing?.gradientPreset ?? 'aurora_prism').trim();
  const gradientPreset: CountdownGradientPresetId = VALID_PRESETS.has(rawPreset)
    ? (rawPreset as CountdownGradientPresetId)
    : 'aurora_prism';
  const presetSpec = COUNTDOWN_GRADIENT_PRESETS[gradientPreset];

  const rawThemeMode = String(payload.themeMode ?? existing?.themeMode ?? presetSpec.themeMode).trim();
  const themeMode: CountdownThemeMode = VALID_THEME_MODES.has(rawThemeMode)
    ? (rawThemeMode as CountdownThemeMode)
    : presetSpec.themeMode;

  const rawStatus = String(payload.status ?? existing?.status ?? 'published').trim();
  const status: CountdownStatus = VALID_STATUSES.has(rawStatus)
    ? (rawStatus as CountdownStatus)
    : 'published';

  const id = forceId
    ? sanitizeCountdownId(forceId)
    : sanitizeCountdownId(payload.id || existing?.id) ||
      `cd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const event: CountdownEvent = {
    id,
    title,
    description: String(payload.description ?? existing?.description ?? '').trim().slice(0, 600),
    eventType,
    targetDate,
    timezone: String(payload.timezone ?? existing?.timezone ?? 'Africa/Lagos').trim().slice(0, 80) || 'Africa/Lagos',
    completionMessage: String(
      payload.completionMessage ?? existing?.completionMessage ?? 'The countdown has ended!'
    ).trim().slice(0, 400) || 'The countdown has ended!',
    themeMode,
    gradientPreset,
    backgroundColor: sanitizeHexColor(payload.backgroundColor ?? existing?.backgroundColor, presetSpec.primaryColor),
    secondaryBackgroundColor: sanitizeHexColor(
      payload.secondaryBackgroundColor ?? existing?.secondaryBackgroundColor,
      presetSpec.secondaryColor
    ),
    accentColor: sanitizeHexColor(payload.accentColor ?? existing?.accentColor, presetSpec.accentColor),
    textColor: sanitizeHexColor(payload.textColor ?? existing?.textColor, presetSpec.textColor),
    backgroundImageUrl: backgroundImageUrl || undefined,
    showBranding: payload.showBranding !== undefined ? Boolean(payload.showBranding) : existing?.showBranding ?? true,
    brandingText: String(payload.brandingText ?? existing?.brandingText ?? 'Powered by TonyGists').trim().slice(0, 80),
    brandingUrl,
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : existing?.isActive ?? true,
    status,
    isDefaultActive: payload.isDefaultActive !== undefined
      ? Boolean(payload.isDefaultActive)
      : Boolean(existing?.isDefaultActive),
    publishAt,
    unpublishAt,
    allowedOrigins: payload.allowedOrigins !== undefined
      ? normalizeAllowedOrigins(payload.allowedOrigins)
      : Array.isArray(existing?.allowedOrigins)
      ? normalizeAllowedOrigins(existing.allowedOrigins)
      : [],
    ctaLabel: String(payload.ctaLabel ?? existing?.ctaLabel ?? '').trim().slice(0, 60) || undefined,
    ctaUrl: ctaUrl || undefined,
    createdBy: existing?.createdBy || actor || 'admin',
    updatedBy: actor || existing?.updatedBy || 'admin',
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  return { ok: true, event };
}

export function toPublicCountdownPayload(
  event: CountdownEvent,
  settings?: CountdownSettings | null
): PublicCountdownPayload {
  const normSettings = normalizeCountdownSettings(settings);
  const preset = COUNTDOWN_GRADIENT_PRESETS[event.gradientPreset] || COUNTDOWN_GRADIENT_PRESETS.aurora_prism;
  return {
    id: event.id,
    title: event.title,
    description: event.description || '',
    eventType: event.eventType,
    targetDate: event.targetDate,
    timezone: event.timezone || 'Africa/Lagos',
    completionMessage: event.completionMessage || 'The event has begun!',
    themeMode: event.themeMode || preset.themeMode,
    gradientPreset: event.gradientPreset || 'aurora_prism',
    backgroundColor: sanitizeHexColor(event.backgroundColor, preset.primaryColor),
    secondaryBackgroundColor: sanitizeHexColor(event.secondaryBackgroundColor, preset.secondaryColor),
    accentColor: sanitizeHexColor(event.accentColor, preset.accentColor),
    textColor: sanitizeHexColor(event.textColor, preset.textColor),
    backgroundImageUrl: event.backgroundImageUrl || undefined,
    showBranding: event.showBranding !== false,
    brandingText: event.brandingText || normSettings.defaultBrandingText,
    brandingUrl: event.brandingUrl || normSettings.defaultBrandingUrl,
    ctaLabel: event.ctaLabel || undefined,
    ctaUrl: event.ctaUrl || undefined,
    serverTime: new Date().toISOString(),
    updatedAt: event.updatedAt,
  };
}

export function sortCountdownEvents(events: CountdownEvent[]): CountdownEvent[] {
  return [...events].sort((a, b) => {
    if (Boolean(a.isDefaultActive) !== Boolean(b.isDefaultActive)) {
      return a.isDefaultActive ? -1 : 1;
    }
    if (Boolean(a.isActive) !== Boolean(b.isActive)) {
      return a.isActive ? -1 : 1;
    }
    const ta = Date.parse(a.targetDate || '') || 0;
    const tb = Date.parse(b.targetDate || '') || 0;
    if (ta !== tb) return ta - tb;
    return (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0);
  });
}

export function selectPublicCountdownEvent(params: {
  events: CountdownEvent[];
  settings?: CountdownSettings | null;
  eventId?: string | null;
  requestOrigin?: string | null;
  nowMs?: number;
}): {
  event: CountdownEvent | null;
  reason?: 'not_found' | 'origin_denied' | 'no_active_event';
} {
  const { events, settings, eventId, requestOrigin, nowMs = Date.now() } = params;
  const normSettings = normalizeCountdownSettings(settings);
  const requestedId = eventId ? sanitizeCountdownId(eventId) : '';

  const checkGlobalOrigin = (ev: CountdownEvent): boolean => {
    const mergedOrigins = ev.allowedOrigins && ev.allowedOrigins.length > 0
      ? ev.allowedOrigins
      : normSettings.globalAllowedOrigins;
    return isOriginAuthorizedForCountdown(mergedOrigins, requestOrigin);
  };

  if (requestedId && requestedId !== 'default') {
    const found = events.find((e) => e.id === requestedId);
    if (!found) return { event: null, reason: 'not_found' };
    if (!isCountdownPubliclyVisible(found, nowMs)) return { event: null, reason: 'not_found' };
    if (requestOrigin && !checkGlobalOrigin(found)) {
      return { event: null, reason: 'origin_denied' };
    }
    return { event: found };
  }

  // Default active lookup: explicit settings.defaultEventId -> event.isDefaultActive -> nearest active published event
  const visible = sortCountdownEvents(
    events.filter((e) => isCountdownPubliclyVisible(e, nowMs) && (!requestOrigin || checkGlobalOrigin(e)))
  );

  if (normSettings.defaultEventId) {
    const preferred = visible.find((e) => e.id === normSettings.defaultEventId);
    if (preferred) return { event: preferred };
  }

  const flaggedDefault = visible.find((e) => e.isDefaultActive === true);
  if (flaggedDefault) return { event: flaggedDefault };

  const upcoming = visible.find((e) => Date.parse(e.targetDate) > nowMs);
  if (upcoming) return { event: upcoming };

  if (visible.length > 0) return { event: visible[0] };

  return { event: null, reason: 'no_active_event' };
}

export function selectAllPublicCountdownEvents(params: {
  events: CountdownEvent[];
  settings?: CountdownSettings | null;
  requestOrigin?: string | null;
  nowMs?: number;
}): CountdownEvent[] {
  const { events, settings, requestOrigin, nowMs = Date.now() } = params;
  const normSettings = normalizeCountdownSettings(settings);

  const checkGlobalOrigin = (ev: CountdownEvent): boolean => {
    const mergedOrigins = ev.allowedOrigins && ev.allowedOrigins.length > 0
      ? ev.allowedOrigins
      : normSettings.globalAllowedOrigins;
    return isOriginAuthorizedForCountdown(mergedOrigins, requestOrigin);
  };

  const visible = sortCountdownEvents(
    events.filter((e) => isCountdownPubliclyVisible(e, nowMs) && (!requestOrigin || checkGlobalOrigin(e)))
  );

  if (normSettings.defaultEventId) {
    const idx = visible.findIndex((e) => e.id === normSettings.defaultEventId);
    if (idx > 0) {
      const [preferred] = visible.splice(idx, 1);
      visible.unshift(preferred);
    }
  }

  return visible;
}

export function getCountdownPublicCorsHeaders(params: {
  requestOrigin?: string | null;
  allowedOrigins?: string[];
}): Record<string, string> {
  const { requestOrigin, allowedOrigins } = params;
  const cleanOrigin = String(requestOrigin || '').trim();
  const hasRestriction = Array.isArray(allowedOrigins) && allowedOrigins.length > 0;

  let allowOriginHeader = '*';
  if (cleanOrigin && hasRestriction) {
    if (isOriginAuthorizedForCountdown(allowedOrigins, cleanOrigin)) {
      allowOriginHeader = cleanOrigin;
    } else {
      allowOriginHeader = 'https://www.tonygists.name.ng';
    }
  } else if (cleanOrigin) {
    allowOriginHeader = cleanOrigin;
  }

  return {
    'Access-Control-Allow-Origin': allowOriginHeader,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

export function buildCountdownEmbedSnippet(params: {
  eventId?: string | null;
  baseUrl?: string;
  containerId?: string;
  themeOverride?: 'dark' | 'light' | 'auto';
}): string {
  const baseUrl = String(params.baseUrl || DEFAULT_COUNTDOWN_WIDGET_BASE_URL).trim().replace(/\/+$/, '');
  const containerId = String(params.containerId || 'tonygists-countdown').replace(/[^a-zA-Z0-9_-]/g, '') || 'tonygists-countdown';
  const eventId = params.eventId ? sanitizeCountdownId(params.eventId) : 'default';
  const themeAttr = params.themeOverride && params.themeOverride !== 'auto'
    ? ` data-theme="${params.themeOverride}"`
    : '';
  const eventAttr = eventId && eventId !== 'default'
    ? ` data-event-id="${eventId}"`
    : ` data-event-id="default"`;

  return `<!-- TonyGists Smart Countdown Widget -->\n<div id="${containerId}"></div>\n<script src="${baseUrl}/countdown-widget.js"${eventAttr} data-container-id="${containerId}"${themeAttr} defer></script>`;
}

export function getNextHolidayIsoDate(eventType: CountdownEventType, now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  if (eventType === 'christmas') {
    const candidate = new Date(Date.UTC(year, 11, 25, 0, 0, 0));
    if (candidate.getTime() <= now.getTime()) {
      candidate.setUTCFullYear(year + 1);
    }
    return candidate.toISOString();
  }
  if (eventType === 'new_year') {
    return new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0)).toISOString();
  }
  // Default: 14 days from now at 09:00 UTC
  const future = new Date(now.getTime() + 14 * 86400 * 1000);
  future.setUTCHours(9, 0, 0, 0);
  return future.toISOString();
}
