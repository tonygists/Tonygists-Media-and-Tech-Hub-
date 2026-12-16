const PRESET_SOCIAL_URL_FIELDS = [
  'socialFacebookUrl',
  'socialTwitterUrl',
  'socialLinkedinUrl',
  'socialYoutubeUrl',
  'socialWhatsappUrl',
  'socialInstagramUrl',
  'socialTikTokUrl',
  'socialTelegramUrl',
  'socialThreadsUrl',
  'socialGithubUrl',
  'socialDiscordUrl',
  'socialWebsiteUrl',
] as const;

const MEDIA_ASSET_URL_FIELDS = [
  'logoUrl',
  'faviconUrl',
  'globalOgImageUrl',
  'aboutPhoto',
  'aboutImage',
  'contactPhoto',
  'contactImage',
] as const;

export function hasUnsafeUrlScheme(raw: string): boolean {
  const cleaned = String(raw || '').replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (!cleaned) return false;
  if (cleaned.startsWith('javascript:') || cleaned.startsWith('vbscript:')) return true;
  if (cleaned.startsWith('data:') && !cleaned.startsWith('data:image/')) return true;
  return false;
}

export function validateSocialUrlField(raw: unknown): { valid: boolean; normalized: string; error?: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (hasUnsafeUrlScheme(trimmed)) {
    return { valid: false, normalized: trimmed, error: 'Blocked unsafe URL protocol in social link.' };
  }
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalized: trimmed, error: 'Social media links must use http:// or https://.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, normalized: trimmed, error: 'Social media URL must contain a valid domain name.' };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, normalized: trimmed, error: 'Invalid social media URL format.' };
  }
}

export function validateMediaAssetUrlField(raw: unknown): { valid: boolean; normalized: string; error?: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (hasUnsafeUrlScheme(trimmed)) {
    return { valid: false, normalized: trimmed, error: 'Blocked unsafe URL protocol in media asset URL.' };
  }
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('/')) {
    return { valid: true, normalized: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalized: trimmed, error: 'Media asset URLs must use https://, http://, /, or data:image/.' };
    }
    return { valid: true, normalized: trimmed };
  } catch {
    return { valid: false, normalized: trimmed, error: 'Invalid media asset URL format.' };
  }
}

export interface SiteSettingsValidationResult {
  ok: boolean;
  settings?: Record<string, any>;
  status?: number;
  error?: string;
}

export function sanitizeAndValidateSiteSettingsPayload(
  body: Record<string, any>,
  existing?: Record<string, any> | null,
  docId: string = 'main'
): SiteSettingsValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'Invalid site settings payload.' };
  }

  const merged: Record<string, any> = {
    ...(existing && typeof existing === 'object' ? existing : {}),
    ...body,
    id: docId || body.id || 'main',
    updatedAt: new Date().toISOString(),
  };

  // Validate & normalize preset social URL fields
  for (const field of PRESET_SOCIAL_URL_FIELDS) {
    if (merged[field] !== undefined) {
      const check = validateSocialUrlField(merged[field]);
      if (!check.valid) {
        return { ok: false, status: 400, error: `${field}: ${check.error}` };
      }
      merged[field] = check.normalized;
    }
  }

  // Validate & deduplicate customSocialLinks
  if (merged.customSocialLinks !== undefined) {
    if (!Array.isArray(merged.customSocialLinks)) {
      return { ok: false, status: 400, error: 'customSocialLinks must be an array.' };
    }
    const seenIds = new Set<string>();
    const seenUrls = new Set<string>();
    const cleanLinks: any[] = [];

    for (let i = 0; i < merged.customSocialLinks.length; i++) {
      const rawItem = merged.customSocialLinks[i];
      if (!rawItem || typeof rawItem !== 'object') {
        return { ok: false, status: 400, error: `customSocialLinks[${i}] must be an object.` };
      }
      const platform = String(rawItem.platform || '').trim();
      if (!platform) {
        return { ok: false, status: 400, error: `customSocialLinks[${i}] is missing platform name.` };
      }
      const urlCheck = validateSocialUrlField(rawItem.url);
      if (!urlCheck.valid || !urlCheck.normalized) {
        return {
          ok: false,
          status: 400,
          error: `customSocialLinks[${i}] (${platform}): ${urlCheck.error || 'URL is required.'}`,
        };
      }
      const itemId = String(rawItem.id || `custom_${i}_${Date.now()}`).trim();
      const normUrlKey = urlCheck.normalized.replace(/\/+$/, '').toLowerCase();
      if (seenIds.has(itemId) || seenUrls.has(normUrlKey)) {
        continue;
      }
      seenIds.add(itemId);
      seenUrls.add(normUrlKey);
      cleanLinks.push({
        id: itemId,
        platform,
        ...(typeof rawItem.label === 'string' && rawItem.label.trim()
          ? { label: rawItem.label.trim() }
          : {}),
        url: urlCheck.normalized,
        ...(typeof rawItem.icon === 'string' && rawItem.icon.trim()
          ? { icon: rawItem.icon.trim() }
          : {}),
        ...(typeof rawItem.iconEmoji === 'string' && rawItem.iconEmoji.trim()
          ? { iconEmoji: rawItem.iconEmoji.trim() }
          : {}),
        active: rawItem.active !== false,
      });
    }
    merged.customSocialLinks = cleanLinks;
  }

  // Normalize presetSocialMeta if provided
  if (merged.presetSocialMeta !== undefined) {
    if (!merged.presetSocialMeta || typeof merged.presetSocialMeta !== 'object' || Array.isArray(merged.presetSocialMeta)) {
      return { ok: false, status: 400, error: 'presetSocialMeta must be an object.' };
    }
    const cleanMeta: Record<string, { icon?: string; active?: boolean; platform?: string }> = {};
    for (const [k, v] of Object.entries(merged.presetSocialMeta)) {
      if (!v || typeof v !== 'object') continue;
      const entry = v as any;
      cleanMeta[String(k)] = {
        ...(typeof entry.icon === 'string' ? { icon: entry.icon.trim() } : {}),
        ...(typeof entry.platform === 'string' ? { platform: entry.platform.trim() } : {}),
        ...(typeof entry.active === 'boolean' ? { active: entry.active } : {}),
      };
    }
    merged.presetSocialMeta = cleanMeta;
  }

  // Validate image/media fields
  for (const field of MEDIA_ASSET_URL_FIELDS) {
    if (merged[field] !== undefined) {
      const check = validateMediaAssetUrlField(merged[field]);
      if (!check.valid) {
        return { ok: false, status: 400, error: `${field}: ${check.error}` };
      }
      merged[field] = check.normalized;
    }
  }

  // Validate contactEmail if explicitly supplied
  if (body.contactEmail !== undefined) {
    const emailTrimmed = String(body.contactEmail || '').trim();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      return { ok: false, status: 400, error: 'contactEmail must be a valid email address.' };
    }
    merged.contactEmail = emailTrimmed;
  }

  // Trim core text fields safely
  for (const textKey of [
    'siteTitle',
    'siteDescription',
    'contactPhone',
    'whatsappNumber',
    'contactAddress',
    'footerCopyrightText',
    'adsenseClientId',
    'googleAnalyticsId',
    'globalSeoTitle',
    'globalSeoDescription',
    'globalSeoKeywords',
  ]) {
    if (typeof merged[textKey] === 'string') {
      merged[textKey] = merged[textKey].trim();
    }
  }

  return { ok: true, settings: merged };
}
