import React from 'react';
import {
  Facebook, Twitter, Linkedin, Youtube, Instagram,
  Send, MessageSquare, Github, Globe, Share2, Music, Headphones, Radio
} from 'lucide-react';
import { SiteSettings } from '../types';

export interface DisplaySocialLink {
  id: string;
  platform: string;
  url: string;
  iconEmoji?: string;
  presetKey?: string;
  active?: boolean;
}

export interface SocialPlatformOption {
  name: string;
  defaultIcon: string;
  color: string;
  presetKey: keyof SiteSettings | '';
  placeholder: string;
}

export const SOCIAL_PLATFORM_OPTIONS: SocialPlatformOption[] = [
  { name: 'Facebook', defaultIcon: '📘', color: 'blue', presetKey: 'socialFacebookUrl', placeholder: 'https://facebook.com/yourprofile' },
  { name: 'Instagram', defaultIcon: '📸', color: 'pink', presetKey: 'socialInstagramUrl', placeholder: 'https://instagram.com/yourprofile' },
  { name: 'X / Twitter', defaultIcon: '🐦', color: 'sky', presetKey: 'socialTwitterUrl', placeholder: 'https://x.com/yourprofile' },
  { name: 'LinkedIn', defaultIcon: '💼', color: 'indigo', presetKey: 'socialLinkedinUrl', placeholder: 'https://linkedin.com/company/yourcompany' },
  { name: 'YouTube', defaultIcon: '▶️', color: 'red', presetKey: 'socialYoutubeUrl', placeholder: 'https://youtube.com/@yourchannel' },
  { name: 'TikTok', defaultIcon: '🎵', color: 'purple', presetKey: 'socialTikTokUrl', placeholder: 'https://tiktok.com/@yourhandle' },
  { name: 'WhatsApp', defaultIcon: '💬', color: 'emerald', presetKey: 'socialWhatsappUrl', placeholder: 'https://wa.me/2347058016223' },
  { name: 'Telegram', defaultIcon: '✈️', color: 'cyan', presetKey: 'socialTelegramUrl', placeholder: 'https://t.me/yourchannel' },
  { name: 'Threads', defaultIcon: '🧵', color: 'slate', presetKey: 'socialThreadsUrl', placeholder: 'https://threads.net/@yourhandle' },
  { name: 'GitHub', defaultIcon: '🐙', color: 'slate', presetKey: 'socialGithubUrl', placeholder: 'https://github.com/yourorg' },
  { name: 'Discord', defaultIcon: '🎮', color: 'indigo', presetKey: 'socialDiscordUrl', placeholder: 'https://discord.gg/yourserver' },
  { name: 'Website / Portal', defaultIcon: '🌐', color: 'blue', presetKey: 'socialWebsiteUrl', placeholder: 'https://www.tonygists.name.ng' },
  { name: 'Snapchat', defaultIcon: '👻', color: 'amber', presetKey: '', placeholder: 'https://snapchat.com/add/yourusername' },
  { name: 'Pinterest', defaultIcon: '📌', color: 'rose', presetKey: '', placeholder: 'https://pinterest.com/yourusername' },
  { name: 'Other', defaultIcon: '🔗', color: 'slate', presetKey: '', placeholder: 'https://yourcustomlink.com' },
];

export const PRESET_SOCIAL_KEYS: Array<{ key: keyof SiteSettings; platform: string; defaultIcon: string }> = [
  { key: 'socialFacebookUrl', platform: 'Facebook', defaultIcon: '📘' },
  { key: 'socialInstagramUrl', platform: 'Instagram', defaultIcon: '📸' },
  { key: 'socialTwitterUrl', platform: 'X / Twitter', defaultIcon: '🐦' },
  { key: 'socialLinkedinUrl', platform: 'LinkedIn', defaultIcon: '💼' },
  { key: 'socialYoutubeUrl', platform: 'YouTube', defaultIcon: '▶️' },
  { key: 'socialTikTokUrl', platform: 'TikTok', defaultIcon: '🎵' },
  { key: 'socialWhatsappUrl', platform: 'WhatsApp', defaultIcon: '💬' },
  { key: 'socialTelegramUrl', platform: 'Telegram', defaultIcon: '✈️' },
  { key: 'socialThreadsUrl', platform: 'Threads', defaultIcon: '🧵' },
  { key: 'socialGithubUrl', platform: 'GitHub', defaultIcon: '🐙' },
  { key: 'socialDiscordUrl', platform: 'Discord', defaultIcon: '🎮' },
  { key: 'socialWebsiteUrl', platform: 'Website / Portal', defaultIcon: '🌐' },
];

export function normalizeSocialUrlForComparison(url: string): string {
  return String(url || '').trim().replace(/\/+$/, '').toLowerCase();
}

export function validateAndNormalizeSocialUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: 'Please enter a social media URL.' };
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return { valid: false, normalizedUrl: '', error: 'Invalid or unsafe URL protocol.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalizedUrl: '', error: 'URL must start with https:// or http://' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, normalizedUrl: '', error: 'Please enter a complete valid domain URL (e.g. https://www.youtube.com/@OfficialTonyGist).' };
    }
    return { valid: true, normalizedUrl: trimmed };
  } catch {
    return { valid: false, normalizedUrl: '', error: 'Please enter a valid URL starting with https:// or http://' };
  }
}

/**
 * Returns ALL social media links configured on SiteSettings (both active and hidden),
 * used by the Admin Global Social Media Links Manager.
 */
export function resolveAdminSocialLinks(settings: SiteSettings | null | undefined): DisplaySocialLink[] {
  if (!settings) return [];
  const list: DisplaySocialLink[] = [];
  const metaMap = settings.presetSocialMeta || {};

  PRESET_SOCIAL_KEYS.forEach((p) => {
    const rawVal = settings[p.key];
    if (typeof rawVal === 'string' && rawVal.trim().length > 0) {
      const meta = metaMap[p.key as string];
      list.push({
        id: `preset_${String(p.key)}`,
        platform: meta?.platform || p.platform,
        url: rawVal.trim(),
        iconEmoji: meta?.icon || p.defaultIcon,
        presetKey: String(p.key),
        active: meta?.active !== false,
      });
    }
  });

  if (Array.isArray(settings.customSocialLinks)) {
    settings.customSocialLinks.forEach((c) => {
      if (c && c.url && c.url.trim().length > 0) {
        list.push({
          id: c.id || `custom_${c.platform || 'link'}`,
          platform: c.label || c.platform || 'Social Link',
          url: c.url.trim(),
          iconEmoji: c.icon || '🔗',
          active: c.active !== false,
        });
      }
    });
  }

  return list;
}

/**
 * Returns only ACTIVE, public-facing social links for Header, Footer, Contact Us, and About Us.
 */
export function resolveAllSocialLinks(settings: SiteSettings | null | undefined): DisplaySocialLink[] {
  if (!settings) return [];
  const links: DisplaySocialLink[] = [];
  const seenUrls = new Set<string>();
  const metaMap = settings.presetSocialMeta || {};

  PRESET_SOCIAL_KEYS.forEach((p) => {
    const val = settings[p.key];
    if (typeof val === 'string' && val.trim().length > 0) {
      const meta = metaMap[p.key as string];
      if (meta?.active === false) {
        return; // Hidden / Disabled by admin
      }
      const url = val.trim();
      const normUrl = normalizeSocialUrlForComparison(url);
      if (!seenUrls.has(normUrl)) {
        seenUrls.add(normUrl);
        links.push({
          id: `preset_${String(p.key)}`,
          platform: meta?.platform || (p.platform === 'Website / Portal' ? 'Website' : p.platform),
          url,
          iconEmoji: meta?.icon,
          presetKey: String(p.key),
          active: true,
        });
      }
    }
  });

  if (Array.isArray(settings.customSocialLinks)) {
    settings.customSocialLinks.forEach((c) => {
      if (c && c.url && c.url.trim().length > 0 && c.active !== false) {
        const url = c.url.trim();
        const normUrl = normalizeSocialUrlForComparison(url);
        if (!seenUrls.has(normUrl)) {
          seenUrls.add(normUrl);
          links.push({
            id: c.id || `custom_${Math.random()}`,
            platform: c.label || c.platform || 'Social Link',
            url,
            iconEmoji: c.icon,
            active: true,
          });
        }
      }
    });
  }

  return links;
}

export interface SaveSocialLinkInput {
  editingId: string | null;
  selectedPlatform: string;
  customPlatformName?: string;
  url: string;
  icon?: string;
  active: boolean;
}

export interface ApplySocialLinkSaveResult {
  ok: boolean;
  settings?: SiteSettings;
  savedId?: string;
  platformName?: string;
  error?: string;
}

export function applySocialLinkSave(
  currentSettings: SiteSettings,
  input: SaveSocialLinkInput
): ApplySocialLinkSaveResult {
  const urlCheck = validateAndNormalizeSocialUrl(input.url);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error || 'Please enter a valid social media URL.' };
  }

  if (input.selectedPlatform === 'Other' && !String(input.customPlatformName || '').trim()) {
    return { ok: false, error: 'Please enter a custom platform name.' };
  }

  const matchedOpt = SOCIAL_PLATFORM_OPTIONS.find((o) => o.name === input.selectedPlatform);
  const platformName =
    input.selectedPlatform === 'Other'
      ? String(input.customPlatformName || '').trim()
      : input.selectedPlatform;
  const finalIcon = (input.icon || '').trim() || matchedOpt?.defaultIcon || '🔗';
  const normalizedComparison = normalizeSocialUrlForComparison(urlCheck.normalizedUrl);

  // Prevent duplicate URLs across other records
  const existingLinks = resolveAdminSocialLinks(currentSettings);
  const duplicateLink = existingLinks.find(
    (item) => item.id !== input.editingId && normalizeSocialUrlForComparison(item.url) === normalizedComparison
  );
  if (duplicateLink) {
    return {
      ok: false,
      error: `A social media link with this URL already exists under "${duplicateLink.platform}". Please edit the existing link instead.`
    };
  }

  const nextSettings: SiteSettings = {
    ...currentSettings,
    presetSocialMeta: { ...(currentSettings.presetSocialMeta || {}) },
    customSocialLinks: Array.isArray(currentSettings.customSocialLinks)
      ? currentSettings.customSocialLinks.map((c) => ({ ...c }))
      : [],
  };

  if (input.editingId && input.editingId.startsWith('preset_')) {
    const oldPresetKey = input.editingId.replace('preset_', '');
    const targetPresetKey = matchedOpt?.presetKey ? String(matchedOpt.presetKey) : '';

    // Case 1: Platform stayed on the same preset key OR has the same preset target
    if (targetPresetKey && targetPresetKey === oldPresetKey) {
      (nextSettings as any)[oldPresetKey] = urlCheck.normalizedUrl;
      nextSettings.presetSocialMeta![oldPresetKey] = {
        icon: finalIcon,
        active: input.active,
        platform: platformName,
      };
      return { ok: true, settings: nextSettings, savedId: `preset_${oldPresetKey}`, platformName };
    }

    // Case 2: User changed platform while editing a preset link
    (nextSettings as any)[oldPresetKey] = '';
    delete nextSettings.presetSocialMeta![oldPresetKey];

    if (targetPresetKey && !String((nextSettings as any)[targetPresetKey] || '').trim()) {
      (nextSettings as any)[targetPresetKey] = urlCheck.normalizedUrl;
      nextSettings.presetSocialMeta![targetPresetKey] = {
        icon: finalIcon,
        active: input.active,
        platform: platformName,
      };
      return { ok: true, settings: nextSettings, savedId: `preset_${targetPresetKey}`, platformName };
    }

    const migratedId = `social_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    nextSettings.customSocialLinks!.push({
      id: migratedId,
      platform: platformName,
      label: platformName,
      url: urlCheck.normalizedUrl,
      icon: finalIcon,
      active: input.active,
    });
    return { ok: true, settings: nextSettings, savedId: migratedId, platformName };
  }

  if (input.editingId) {
    // Editing an existing custom link in place (never create a duplicate)
    let found = false;
    nextSettings.customSocialLinks = nextSettings.customSocialLinks!.map((l) => {
      if (l.id === input.editingId) {
        found = true;
        return {
          ...l,
          platform: platformName,
          label: platformName,
          url: urlCheck.normalizedUrl,
          icon: finalIcon,
          active: input.active,
        };
      }
      return l;
    });
    if (!found) {
      return { ok: false, error: 'The selected social media link could not be found. Please reload config and try again.' };
    }
    return { ok: true, settings: nextSettings, savedId: input.editingId, platformName };
  }

  // Adding a NEW social media link
  const targetPresetKey = matchedOpt?.presetKey ? String(matchedOpt.presetKey) : '';
  if (targetPresetKey && !String((nextSettings as any)[targetPresetKey] || '').trim()) {
    (nextSettings as any)[targetPresetKey] = urlCheck.normalizedUrl;
    nextSettings.presetSocialMeta![targetPresetKey] = {
      icon: finalIcon,
      active: input.active,
      platform: platformName,
    };
    return { ok: true, settings: nextSettings, savedId: `preset_${targetPresetKey}`, platformName };
  }

  const newId = `social_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  nextSettings.customSocialLinks!.push({
    id: newId,
    platform: platformName,
    label: platformName,
    url: urlCheck.normalizedUrl,
    icon: finalIcon,
    active: input.active,
  });
  return { ok: true, settings: nextSettings, savedId: newId, platformName };
}

export function applySocialLinkDelete(
  currentSettings: SiteSettings,
  target: { id: string; presetKey?: string }
): SiteSettings {
  const nextSettings: SiteSettings = {
    ...currentSettings,
    presetSocialMeta: { ...(currentSettings.presetSocialMeta || {}) },
    customSocialLinks: Array.isArray(currentSettings.customSocialLinks)
      ? currentSettings.customSocialLinks.map((c) => ({ ...c }))
      : [],
  };

  const pKey = target.presetKey || (target.id.startsWith('preset_') ? target.id.replace('preset_', '') : '');
  if (pKey) {
    (nextSettings as any)[pKey] = '';
    if (nextSettings.presetSocialMeta) {
      delete nextSettings.presetSocialMeta[pKey];
    }
  } else {
    nextSettings.customSocialLinks = nextSettings.customSocialLinks!.filter((l) => l.id !== target.id);
  }

  return nextSettings;
}

export const SocialIcon: React.FC<{ platform: string; url: string; emoji?: string; className?: string }> = ({
  platform,
  url,
  emoji,
  className = "w-4 h-4"
}) => {
  const p = (platform || '').toLowerCase();
  const u = (url || '').toLowerCase();

  if (emoji && emoji.trim().length > 0 && emoji !== '🔗') {
    return <span className="text-sm leading-none">{emoji}</span>;
  }

  if (p.includes('facebook') || u.includes('facebook.com') || u.includes('fb.me')) {
    return <Facebook className={className} />;
  }
  if (p.includes('instagram') || u.includes('instagram.com')) {
    return <Instagram className={className} />;
  }
  if (p.includes('twitter') || p.includes('x /') || u.includes('twitter.com') || u.includes('x.com')) {
    return <Twitter className={className} />;
  }
  if (p.includes('linkedin') || u.includes('linkedin.com')) {
    return <Linkedin className={className} />;
  }
  if (p.includes('youtube') || u.includes('youtube.com') || u.includes('youtu.be')) {
    return <Youtube className={className} />;
  }
  if (p.includes('whatsapp') || u.includes('wa.me') || u.includes('whatsapp.com')) {
    return <MessageSquare className={className} />;
  }
  if (p.includes('telegram') || u.includes('t.me') || u.includes('telegram.org')) {
    return <Send className={className} />;
  }
  if (p.includes('github') || u.includes('github.com')) {
    return <Github className={className} />;
  }
  if (p.includes('audiomack') || u.includes('audiomack.com')) {
    return <Headphones className={`${className} text-amber-500`} />;
  }
  if (p.includes('tiktok') || u.includes('tiktok.com')) {
    return <Music className={className} />;
  }
  if (p.includes('spotify') || u.includes('spotify.com')) {
    return <Radio className={`${className} text-emerald-500`} />;
  }
  if (p.includes('website') || p.includes('portal')) {
    return <Globe className={className} />;
  }

  return <Share2 className={className} />;
};
