/**
 * Dynamic Article Sharing Utilities for TonyGists Media & Tech Hub
 * Generates official sharing URLs strictly from the currently opened blog post.
 */

export interface ShareableArticleInput {
  id?: string;
  slug?: string;
  title?: string;
  summary?: string;
  excerpt?: string;
  imageUrl?: string;
  featuredImage?: string;
}

export interface ArticleShareData {
  url: string;
  title: string;
  text: string;
  emailSubject: string;
  emailBody: string;
  imageUrl: string;
}

export interface SocialShareUrls {
  facebook: string;
  twitter: string;
  whatsapp: string;
  telegram: string;
  linkedin: string;
  email: string;
  reddit: string;
  pinterest: string;
}

export interface ClipboardCopyResult {
  ok: boolean;
  method: 'clipboard-api' | 'exec-command' | 'none';
  error?: string;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://www.tonygists.name.ng';

function getCurrentOrigin(overrideOrigin?: string): string {
  if (overrideOrigin && overrideOrigin.trim()) {
    return overrideOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

function cleanText(raw?: string, maxLen = 220): string {
  if (!raw) return '';
  const stripped = String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length <= maxLen) return stripped;
  return `${stripped.slice(0, maxLen - 1).trim()}…`;
}

/**
 * Dynamically constructs exact share metadata for the active article.
 * Never hardcodes any article URL or slug.
 */
export function buildArticleShareData(
  post: ShareableArticleInput,
  overrideOrigin?: string
): ArticleShareData {
  const origin = getCurrentOrigin(overrideOrigin);
  const slugOrId = String(post?.slug || post?.id || '').trim();
  const safePath = slugOrId ? `/blog/${encodeURIComponent(slugOrId)}` : '/blog';
  const url = `${origin}${safePath}`;

  const title = cleanText(post?.title, 180) || 'TonyGists Media & Tech Hub Article';
  const summary = cleanText(post?.summary || post?.excerpt, 180);
  const text = summary
    ? `${title} — ${summary}`
    : `${title} | Read on TonyGists Media & Tech Hub`;

  const emailSubject = `${title} | TonyGists`;
  const emailBody = summary
    ? `${title}\n\n${summary}\n\nRead the full article:\n${url}`
    : `${title}\n\nRead the full article on TonyGists Media & Tech Hub:\n${url}`;

  let imageUrl = String(post?.featuredImage || post?.imageUrl || '').trim();
  if (imageUrl && imageUrl.startsWith('/')) {
    imageUrl = `${origin}${imageUrl}`;
  }

  return {
    url,
    title,
    text,
    emailSubject,
    emailBody,
    imageUrl,
  };
}

/**
 * Builds official sharing URLs for every supported platform using the active article data.
 */
export function buildSocialShareUrls(data: ArticleShareData): SocialShareUrls {
  const encUrl = encodeURIComponent(data.url);
  const encTitle = encodeURIComponent(data.title);
  const encText = encodeURIComponent(data.text);
  const encWhatsApp = encodeURIComponent(`${data.title}\n\n${data.url}`);
  const encSubject = encodeURIComponent(data.emailSubject);
  const encEmailBody = encodeURIComponent(data.emailBody);
  const encImage = data.imageUrl ? encodeURIComponent(data.imageUrl) : '';

  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}&quote=${encTitle}`,
    twitter: `https://twitter.com/intent/tweet?text=${encTitle}&url=${encUrl}`,
    whatsapp: `https://api.whatsapp.com/send?text=${encWhatsApp}`,
    telegram: `https://t.me/share/url?url=${encUrl}&text=${encText}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
    email: `mailto:?subject=${encSubject}&body=${encEmailBody}`,
    reddit: `https://www.reddit.com/submit?url=${encUrl}&title=${encTitle}`,
    pinterest: `https://pinterest.com/pin/create/button/?url=${encUrl}&description=${encTitle}${encImage ? `&media=${encImage}` : ''}`,
  };
}

/**
 * Detects whether the visitor is on a mobile/touch device with Web Share API support.
 * On desktop browsers, returning false allows showing our clean Share popup consistently.
 */
export function canUseNativeMobileShare(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Windows Phone|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isTouchMac =
    typeof navigator.platform === 'string' &&
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  return isMobileUa || isTouchMac;
}

/**
 * Invokes the Web Share API when supported.
 * Returns 'shared' on success, 'cancelled' if the user dismissed the sheet, or 'unavailable' to open the fallback popup.
 */
export async function triggerNativeShare(
  data: ArticleShareData
): Promise<'shared' | 'cancelled' | 'unavailable'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unavailable';
  }
  try {
    await navigator.share({
      title: data.title,
      text: data.text,
      url: data.url,
    });
    return 'shared';
  } catch (err: any) {
    if (err && (err.name === 'AbortError' || /cancel/i.test(String(err.message || '')))) {
      return 'cancelled';
    }
    return 'unavailable';
  }
}

/**
 * Robustly copies text to clipboard with Clipboard API and textarea execCommand fallback.
 */
export async function copyTextToClipboard(text: string): Promise<ClipboardCopyResult> {
  if (!text) {
    return { ok: false, method: 'none', error: 'No article link available to copy.' };
  }

  let permissionDenied = false;

  // 1. Modern Clipboard API
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard-api' };
    } catch (err: any) {
      if (err && (err.name === 'NotAllowedError' || /permission/i.test(String(err.message || '')))) {
        permissionDenied = true;
      }
      // Proceed to legacy fallback
    }
  }

  // 2. Fallback textarea + document.execCommand('copy')
  if (typeof document !== 'undefined' && document.body && typeof document.execCommand === 'function') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    try {
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const copied = document.execCommand('copy');
      if (copied) {
        return { ok: true, method: 'exec-command' };
      }
    } catch {
      // Fall through to error return
    } finally {
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
    }
  }

  return {
    ok: false,
    method: 'none',
    error: permissionDenied
      ? 'Clipboard permission was blocked by your browser. Please select and copy the link manually.'
      : 'Unable to copy automatically. Please select and copy the link manually.',
  };
}
