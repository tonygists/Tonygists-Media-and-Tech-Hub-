import type {
  PublicWebsitePopupPayload,
  WebsitePopup,
  WebsitePopupActionType,
  WebsitePopupEffectiveStatus,
  WebsitePopupFrequency,
  WebsitePopupStoredStatus,
} from '../types';

export const WEBSITE_POPUP_FONT_OPTIONS = [
  'Manrope',
  'Plus Jakarta Sans',
  'Outfit',
  'DM Sans',
  'Playfair Display',
] as const;

export const DEFAULT_WEBSITE_POPUP_DRAFT: Omit<WebsitePopup, 'id' | 'created_at' | 'updated_at'> = {
  title: 'Holiday Hospitality Promotion',
  headline: 'Season’s Greetings — Enjoy 30% Off Direct Hospitality & Tech Upgrades',
  description:
    'Elevate guest check-ins, streamline direct bookings, and launch connected digital workflows before the new year.',
  banner_image: '/images/promo-popup-banner.jpg',
  logo: '',
  button_text: 'Claim Holiday Offer',
  button_action_type: 'WEBSITE',
  button_destination: 'https://www.tonygists.name.ng/contact',
  email_subject: 'Holiday Promotional Offer Inquiry',
  open_in_new_tab: true,
  popup_status: 'draft',
  is_enabled: true,
  display_delay: 2,
  display_frequency: 'once_per_session',
  start_date: null,
  end_date: null,
  background_color: '#FFFFFF',
  button_color: '#B91C1C',
  button_text_color: '#FFFFFF',
  text_color: '#0F172A',
  font_family: 'Manrope',
  popup_width: 540,
  popup_height: 'auto',
  border_radius: 18,
  close_on_overlay_click: true,
};

export function sanitizePopupId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, 80);
}

export function sanitizePopupHexColor(raw: unknown, fallback: string): string {
  const val = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(val)) {
    return val.toUpperCase();
  }
  return fallback;
}

export function sanitizePopupFont(raw: unknown): string {
  const candidate = String(raw || '').trim();
  const matched = WEBSITE_POPUP_FONT_OPTIONS.find(
    (f) => f.toLowerCase() === candidate.toLowerCase()
  );
  return matched || 'Manrope';
}

export function sanitizePopupHeight(raw: unknown): string {
  const val = String(raw || '').trim().toLowerCase();
  if (!val || val === 'auto') return 'auto';
  const match = val.match(/^(\d{3,4})(?:px)?$/);
  if (match) {
    const px = Math.min(820, Math.max(320, Number(match[1])));
    return `${px}px`;
  }
  return 'auto';
}

export function sanitizeOptionalIsoDate(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { ok: true, value: null };
  }
  const str = String(raw).trim();
  const ms = Date.parse(str);
  if (!Number.isFinite(ms)) {
    return { ok: false, error: `Invalid date format: "${str}".` };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}

/**
 * Validates promotional banner or logo image URLs.
 * Allows https://, http:// (for localhost dev), relative / paths (/api/uploads/..., /images/...),
 * and safe raster data:image/* URIs if needed, while strictly blocking javascript:, vbscript:, or data:text/html.
 */
export function validateSafePopupImageUrl(
  raw: unknown,
  fieldLabel = 'Image URL'
): { ok: true; value: string } | { ok: false; error: string } {
  const val = String(raw || '').trim();
  if (!val) return { ok: true, value: '' };

  if (/^(javascript|vbscript):/i.test(val)) {
    return { ok: false, error: `${fieldLabel} cannot use an unsafe script protocol.` };
  }
  if (/^data:/i.test(val)) {
    if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
      if (val.length > 2_500_000) {
        return { ok: false, error: `${fieldLabel} inline data exceeds 2.5MB. Please upload via the image uploader.` };
      }
      return { ok: true, value: val };
    }
    return { ok: false, error: `${fieldLabel} data URI must be a valid JPG, PNG, WebP, or GIF image.` };
  }
  if (val.startsWith('/') && !val.startsWith('//')) {
    return { ok: true, value: val };
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: `${fieldLabel} must start with https:// or /api/uploads/.` };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: `${fieldLabel} must be a valid URL or uploaded image path.` };
  }
}

export function validatePopupActionDestination(
  actionType: WebsitePopupActionType,
  rawDestination: unknown
): { ok: true; value: string } | { ok: false; error: string } {
  const raw = String(rawDestination || '').trim();
  if (!raw) {
    return { ok: false, error: 'CTA destination value is required.' };
  }

  if (actionType === 'EMAIL') {
    const email = raw.replace(/^mailto:/i, '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return { ok: false, error: 'Please enter a valid destination email address.' };
    }
    return { ok: true, value: email };
  }

  if (actionType === 'PHONE') {
    const phone = raw.replace(/^tel:/i, '').trim();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6 || digits.length > 20) {
      return { ok: false, error: 'Please enter a valid telephone number (at least 6 digits).' };
    }
    if (!/^[+\d()\s.-]+$/.test(phone)) {
      return { ok: false, error: 'Telephone number contains invalid characters.' };
    }
    return { ok: true, value: phone };
  }

  // WEBSITE
  if (/^(javascript|data|vbscript):/i.test(raw)) {
    return { ok: false, error: 'Website URL cannot use a script or data scheme.' };
  }
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return { ok: true, value: raw };
  }
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Website URL must use https:// or http://.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
      return { ok: false, error: 'Please enter a valid website domain (for example, https://example.com).' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Please enter a valid destination website URL.' };
  }
}

export function resolvePopupCtaHref(popup: Pick<WebsitePopup, 'button_action_type' | 'button_destination' | 'email_subject'>): {
  href: string;
  isExternalWeb: boolean;
} {
  const dest = String(popup.button_destination || '').trim();
  if (!dest) return { href: '#', isExternalWeb: false };

  if (popup.button_action_type === 'EMAIL') {
    const clean = dest.replace(/^mailto:/i, '').trim();
    const subject = popup.email_subject?.trim()
      ? `?subject=${encodeURIComponent(popup.email_subject.trim())}`
      : '';
    return { href: `mailto:${clean}${subject}`, isExternalWeb: false };
  }

  if (popup.button_action_type === 'PHONE') {
    const dial = dest.replace(/^tel:/i, '').replace(/[\s().-]/g, '').trim();
    return { href: `tel:${dial}`, isExternalWeb: false };
  }

  if (/^(javascript|data|vbscript):/i.test(dest)) {
    return { href: '#', isExternalWeb: false };
  }
  const url = /^https?:\/\//i.test(dest) || dest.startsWith('/') ? dest : `https://${dest}`;
  return { href: url, isExternalWeb: true };
}

export function computeEffectivePopupStatus(
  popup: Pick<WebsitePopup, 'popup_status' | 'is_enabled' | 'start_date' | 'end_date'>,
  nowMs = Date.now()
): WebsitePopupEffectiveStatus {
  if (!popup.is_enabled || popup.popup_status === 'disabled') {
    return 'disabled';
  }
  if (popup.popup_status === 'draft') {
    return 'draft';
  }
  if (popup.end_date) {
    const endMs = Date.parse(popup.end_date);
    if (Number.isFinite(endMs) && nowMs > endMs) {
      return 'expired';
    }
  }
  if (popup.start_date) {
    const startMs = Date.parse(popup.start_date);
    if (Number.isFinite(startMs) && nowMs < startMs) {
      return 'scheduled';
    }
  }
  return 'published';
}

export function isPopupPubliclyActive(
  popup: WebsitePopup,
  nowMs = Date.now()
): boolean {
  return computeEffectivePopupStatus(popup, nowMs) === 'published';
}

export function selectActivePublicPopups(
  popups: WebsitePopup[],
  nowMs = Date.now()
): WebsitePopup[] {
  return (Array.isArray(popups) ? popups : [])
    .filter((p) => isPopupPubliclyActive(p, nowMs))
    .sort((a, b) => Date.parse(b.updated_at || '0') - Date.parse(a.updated_at || '0'));
}

export function toPublicWebsitePopupPayload(
  popup: WebsitePopup,
  nowIso = new Date().toISOString()
): PublicWebsitePopupPayload {
  return {
    id: popup.id,
    title: popup.title,
    headline: popup.headline,
    description: popup.description,
    banner_image: popup.banner_image,
    logo: popup.logo,
    button_text: popup.button_text,
    button_action_type: popup.button_action_type,
    button_destination: popup.button_destination,
    email_subject: popup.email_subject,
    open_in_new_tab: Boolean(popup.open_in_new_tab),
    display_delay: Math.max(0, Number(popup.display_delay) || 0),
    display_frequency: popup.display_frequency,
    start_date: popup.start_date || null,
    end_date: popup.end_date || null,
    background_color: popup.background_color,
    button_color: popup.button_color,
    button_text_color: popup.button_text_color,
    text_color: popup.text_color,
    font_family: popup.font_family,
    popup_width: popup.popup_width,
    popup_height: popup.popup_height,
    border_radius: popup.border_radius,
    close_on_overlay_click: Boolean(popup.close_on_overlay_click),
    updated_at: popup.updated_at,
    server_time: nowIso,
  };
}

export function sortWebsitePopupsForAdmin(popups: WebsitePopup[]): WebsitePopup[] {
  return [...(Array.isArray(popups) ? popups : [])]
    .map((p) => ({
      ...p,
      effective_status: computeEffectivePopupStatus(p),
    }))
    .sort((a, b) => Date.parse(b.updated_at || '0') - Date.parse(a.updated_at || '0'));
}

export function hydrateWebsitePopupFromRow(row: any): WebsitePopup {
  const statusRaw = String(row?.popup_status || 'draft').toLowerCase();
  const popup_status: WebsitePopupStoredStatus =
    statusRaw === 'published' || statusRaw === 'disabled' ? statusRaw : 'draft';

  const actionRaw = String(row?.button_action_type || 'WEBSITE').toUpperCase();
  const button_action_type: WebsitePopupActionType =
    actionRaw === 'EMAIL' || actionRaw === 'PHONE' ? actionRaw : 'WEBSITE';

  const freqRaw = String(row?.display_frequency || 'once_per_session').toLowerCase();
  const display_frequency: WebsitePopupFrequency =
    freqRaw === 'once_per_visitor' || freqRaw === 'every_visit' ? freqRaw : 'once_per_session';

  const base: WebsitePopup = {
    id: String(row?.id || ''),
    title: String(row?.title || ''),
    headline: String(row?.headline || ''),
    description: String(row?.description || ''),
    banner_image: String(row?.banner_image || ''),
    logo: String(row?.logo || ''),
    button_text: String(row?.button_text || 'Learn More'),
    button_action_type,
    button_destination: String(row?.button_destination || ''),
    email_subject: String(row?.email_subject || ''),
    open_in_new_tab: row?.open_in_new_tab === undefined ? true : Boolean(Number(row.open_in_new_tab) !== 0 && row.open_in_new_tab !== false),
    popup_status,
    is_enabled: row?.is_enabled === undefined ? true : Boolean(Number(row.is_enabled) !== 0 && row.is_enabled !== false),
    display_delay: Math.max(0, Math.min(120, Number(row?.display_delay ?? 2) || 0)),
    display_frequency,
    start_date: row?.start_date ? String(row.start_date) : null,
    end_date: row?.end_date ? String(row.end_date) : null,
    background_color: sanitizePopupHexColor(row?.background_color, '#FFFFFF'),
    button_color: sanitizePopupHexColor(row?.button_color, '#B91C1C'),
    button_text_color: sanitizePopupHexColor(row?.button_text_color, '#FFFFFF'),
    text_color: sanitizePopupHexColor(row?.text_color, '#0F172A'),
    font_family: sanitizePopupFont(row?.font_family),
    popup_width: Math.min(780, Math.max(320, Number(row?.popup_width || 540) || 540)),
    popup_height: sanitizePopupHeight(row?.popup_height),
    border_radius: Math.min(36, Math.max(0, Number(row?.border_radius ?? 18) || 0)),
    close_on_overlay_click: row?.close_on_overlay_click === undefined ? true : Boolean(Number(row.close_on_overlay_click) !== 0 && row.close_on_overlay_click !== false),
    created_by: row?.created_by ? String(row.created_by) : undefined,
    updated_by: row?.updated_by ? String(row.updated_by) : undefined,
    created_at: String(row?.created_at || new Date().toISOString()),
    updated_at: String(row?.updated_at || new Date().toISOString()),
  };
  base.effective_status = computeEffectivePopupStatus(base);
  return base;
}

export function validateAndBuildWebsitePopup(params: {
  payload: any;
  existing?: WebsitePopup | null;
  actor?: string;
  forceId?: string;
}): { ok: true; popup: WebsitePopup } | { ok: false; status: number; error: string } {
  const { payload, existing, actor = 'admin', forceId } = params;
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, error: 'Popup payload must be a JSON object.' };
  }

  const title = String(payload.title ?? existing?.title ?? '').trim().slice(0, 140);
  if (!title) {
    return { ok: false, status: 400, error: 'Popup title is required.' };
  }

  const headline = String(payload.headline ?? existing?.headline ?? '').trim().slice(0, 200);
  if (!headline) {
    return { ok: false, status: 400, error: 'Promotional headline is required.' };
  }

  const description = String(payload.description ?? existing?.description ?? '').trim().slice(0, 800);

  const bannerCheck = validateSafePopupImageUrl(
    payload.banner_image !== undefined ? payload.banner_image : existing?.banner_image ?? '',
    'Promotional banner image'
  );
  if ('error' in bannerCheck) {
    return { ok: false, status: 400, error: bannerCheck.error };
  }

  const logoCheck = validateSafePopupImageUrl(
    payload.logo !== undefined ? payload.logo : existing?.logo ?? '',
    'Business logo'
  );
  if ('error' in logoCheck) {
    return { ok: false, status: 400, error: logoCheck.error };
  }

  const actionRaw = String(payload.button_action_type ?? existing?.button_action_type ?? 'WEBSITE').toUpperCase();
  const button_action_type: WebsitePopupActionType =
    actionRaw === 'EMAIL' || actionRaw === 'PHONE' ? actionRaw : 'WEBSITE';

  const destCheck = validatePopupActionDestination(
    button_action_type,
    payload.button_destination !== undefined ? payload.button_destination : existing?.button_destination ?? ''
  );
  if ('error' in destCheck) {
    return { ok: false, status: 400, error: destCheck.error };
  }

  const startCheck = sanitizeOptionalIsoDate(
    payload.start_date !== undefined ? payload.start_date : existing?.start_date ?? null
  );
  if ('error' in startCheck) {
    return { ok: false, status: 400, error: startCheck.error };
  }

  const endCheck = sanitizeOptionalIsoDate(
    payload.end_date !== undefined ? payload.end_date : existing?.end_date ?? null
  );
  if ('error' in endCheck) {
    return { ok: false, status: 400, error: endCheck.error };
  }

  if (startCheck.value && endCheck.value && Date.parse(endCheck.value) <= Date.parse(startCheck.value)) {
    return { ok: false, status: 400, error: 'Expiration date must be later than the start date.' };
  }

  const statusRaw = String(payload.popup_status ?? existing?.popup_status ?? 'draft').toLowerCase();
  const popup_status: WebsitePopupStoredStatus =
    statusRaw === 'published' || statusRaw === 'disabled' ? statusRaw : 'draft';

  const freqRaw = String(payload.display_frequency ?? existing?.display_frequency ?? 'once_per_session').toLowerCase();
  const display_frequency: WebsitePopupFrequency =
    freqRaw === 'once_per_visitor' || freqRaw === 'every_visit' ? freqRaw : 'once_per_session';

  const nowIso = new Date().toISOString();
  const id =
    sanitizePopupId(forceId || payload.id || existing?.id) ||
    `pop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const built: WebsitePopup = {
    id,
    title,
    headline,
    description,
    banner_image: bannerCheck.value,
    logo: logoCheck.value,
    button_text: String(payload.button_text ?? existing?.button_text ?? 'Learn More').trim().slice(0, 60) || 'Learn More',
    button_action_type,
    button_destination: destCheck.value,
    email_subject: String(payload.email_subject ?? existing?.email_subject ?? '').trim().slice(0, 140),
    open_in_new_tab:
      payload.open_in_new_tab !== undefined
        ? Boolean(payload.open_in_new_tab)
        : existing?.open_in_new_tab ?? true,
    popup_status,
    is_enabled:
      payload.is_enabled !== undefined
        ? Boolean(payload.is_enabled)
        : popup_status === 'disabled'
        ? false
        : existing?.is_enabled ?? true,
    display_delay: Math.min(120, Math.max(0, Math.round(Number(payload.display_delay ?? existing?.display_delay ?? 2) || 0))),
    display_frequency,
    start_date: startCheck.value,
    end_date: endCheck.value,
    background_color: sanitizePopupHexColor(payload.background_color ?? existing?.background_color, '#FFFFFF'),
    button_color: sanitizePopupHexColor(payload.button_color ?? existing?.button_color, '#B91C1C'),
    button_text_color: sanitizePopupHexColor(payload.button_text_color ?? existing?.button_text_color, '#FFFFFF'),
    text_color: sanitizePopupHexColor(payload.text_color ?? existing?.text_color, '#0F172A'),
    font_family: sanitizePopupFont(payload.font_family ?? existing?.font_family),
    popup_width: Math.min(780, Math.max(320, Math.round(Number(payload.popup_width ?? existing?.popup_width ?? 540) || 540))),
    popup_height: sanitizePopupHeight(payload.popup_height ?? existing?.popup_height),
    border_radius: Math.min(36, Math.max(0, Math.round(Number(payload.border_radius ?? existing?.border_radius ?? 18) || 0))),
    close_on_overlay_click:
      payload.close_on_overlay_click !== undefined
        ? Boolean(payload.close_on_overlay_click)
        : existing?.close_on_overlay_click ?? true,
    created_by: existing?.created_by || actor,
    updated_by: actor,
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };
  built.effective_status = computeEffectivePopupStatus(built);
  return { ok: true, popup: built };
}
