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
}

export function resolveAllSocialLinks(settings: SiteSettings | null | undefined): DisplaySocialLink[] {
  if (!settings) return [];
  const links: DisplaySocialLink[] = [];
  const seenUrls = new Set<string>();

  // 1. Standard preset social media keys
  const presets: { key: keyof SiteSettings; platform: string }[] = [
    { key: 'socialFacebookUrl', platform: 'Facebook' },
    { key: 'socialInstagramUrl', platform: 'Instagram' },
    { key: 'socialTwitterUrl', platform: 'X / Twitter' },
    { key: 'socialLinkedinUrl', platform: 'LinkedIn' },
    { key: 'socialYoutubeUrl', platform: 'YouTube' },
    { key: 'socialTikTokUrl', platform: 'TikTok' },
    { key: 'socialWhatsappUrl', platform: 'WhatsApp' },
    { key: 'socialTelegramUrl', platform: 'Telegram' },
    { key: 'socialThreadsUrl', platform: 'Threads' },
    { key: 'socialGithubUrl', platform: 'GitHub' },
    { key: 'socialDiscordUrl', platform: 'Discord' },
    { key: 'socialWebsiteUrl', platform: 'Website' },
  ];

  presets.forEach((p) => {
    const val = settings[p.key];
    if (typeof val === 'string' && val.trim().length > 0) {
      const url = val.trim();
      const normUrl = url.toLowerCase();
      if (!seenUrls.has(normUrl)) {
        seenUrls.add(normUrl);
        links.push({
          id: `preset_${p.key}`,
          platform: p.platform,
          url: url,
          presetKey: p.key
        });
      }
    }
  });

  // 2. Custom social media links array (added via Admin Global Social Links Manager)
  if (Array.isArray(settings.customSocialLinks)) {
    settings.customSocialLinks.forEach((c) => {
      if (c && c.url && c.url.trim().length > 0 && c.active !== false) {
        const url = c.url.trim();
        const normUrl = url.toLowerCase();
        if (!seenUrls.has(normUrl)) {
          seenUrls.add(normUrl);
          links.push({
            id: c.id || `custom_${Math.random()}`,
            platform: c.label || c.platform || 'Social Link',
            url: url,
            iconEmoji: c.icon
          });
        }
      }
    });
  }

  return links;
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
