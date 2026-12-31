/**
 * Topic Parsing, Safe Public URL Context Fetcher & Article Quality Control Guard
 * Pure TypeScript — compatible with Cloudflare Workers, Node.js, and Browsers.
 */

export interface ParsedTopicInfo {
  rawTopic: string;
  cleanTopic: string;
  primaryUrl: string | null;
  urls: string[];
  urlHost: string | null;
  isTonygistsAppStoreUrl: boolean;
  isAppDownloadTopic: boolean;
  isTutorialTopic: boolean;
  isReviewTopic: boolean;
  isProductTopic: boolean;
  isApkOrAndroidTopic: boolean;
  extractedAppName: string | null;
  extractedProductName: string | null;
  actionSubject: string | null;
}

export interface AppPageContext {
  url: string;
  host: string;
  name?: string;
  description?: string;
  category?: string;
  version?: string;
  developer?: string;
  operatingSystem?: string;
  snippet?: string;
}

export interface ArticleQualityReport {
  ok: boolean;
  issues: string[];
}

export const FORBIDDEN_GENERIC_FILLER_PATTERNS: Array<{ label: string; rx: RegExp }> = [
  { label: 'Clarify Your Goal First', rx: /clarify your goal first/i },
  { label: 'Prepare Your Essentials', rx: /prepare your essentials/i },
  { label: 'Complete One Step at a Time', rx: /complete one step at a time/i },
  { label: 'Test and Refine', rx: /test and refine/i },
  { label: 'Common Mistakes to Avoid', rx: /common mistakes to avoid/i },
  { label: 'With patience and a structured checklist', rx: /with patience and a structured checklist/i },
  { label: 'Generic planning filler', rx: /skipping initial planning and trying to rush multiple steps/i },
  { label: 'Generic small errors filler', rx: /ignoring small errors that are much easier to fix early/i },
  { label: 'Generic write down goal filler', rx: /write down the exact result you want before making changes/i },
  { label: 'Generic gather materials filler', rx: /gather the materials,\s*notes,\s*or settings you need/i },
  { label: 'Generic milestone filler', rx: /focus on finishing each small milestone cleanly/i },
  { label: 'Generic fresh perspective filler', rx: /review the final outcome from a fresh perspective/i },
  { label: 'Generic bookmark refresher filler', rx: /bookmark this guide and revisit each step whenever you need a clear refresher/i },
];

const URL_REGEX = /https?:\/\/[^\s<>()[\]"']+/gi;

function stripTrailingPunctuation(rawUrl: string): string {
  return rawUrl.replace(/[.,;:!?)\]}>]+$/g, '');
}

function humanizeSlugSegment(segment: string): string {
  const cleaned = decodeURIComponent(segment || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (['of', 'and', 'the', 'for', 'in', 'on', 'to', 'by'].includes(word.toLowerCase())) {
        return word.toLowerCase();
      }
      if (/^(apk|ios|pdf|ai|vpn|sms|qr|hd|pro|tv)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function cleanExtractedEntityName(raw: string): string {
  return raw
    .replace(/\b(on\s+android|on\s+iphone|on\s+ios|on\s+windows|on\s+pc|on\s+mobile|for\s+android|for\s+ios|for\s+windows|apk|app|application|free|latest\s+version|official\s+download|safely)\b/gi, ' ')
    .replace(/^[\s:\-–—]+|[\s:\-–—.?!]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNameFromUrlPath(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return null;
    const candidate = parts[parts.length - 1];
    if (/^(download|app|apps|install|index|home|store)$/i.test(candidate)) {
      return parts.length >= 2 ? humanizeSlugSegment(parts[parts.length - 2]) : null;
    }
    const humanized = humanizeSlugSegment(candidate);
    return humanized.length >= 3 ? humanized : null;
  } catch {
    return null;
  }
}

/**
 * Separates raw URLs from the user's topic text and detects true intent
 * (app download, tutorial, product review, product overview, etc.).
 */
export function extractTopicAndUrls(rawTopic: string): ParsedTopicInfo {
  const input = String(rawTopic || '').trim();
  const rawMatches = input.match(URL_REGEX) || [];
  const urls = Array.from(new Set(rawMatches.map(stripTrailingPunctuation).filter(Boolean)));
  const primaryUrl = urls[0] || null;

  let cleanTopic = input
    .replace(URL_REGEX, ' ')
    .replace(/\s*[|–—\-:]\s*$/g, '')
    .replace(/\s*\(\s*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanTopic && primaryUrl) {
    const inferred = extractNameFromUrlPath(primaryUrl);
    cleanTopic = inferred ? `Download ${inferred}` : 'Official App Download Guide';
  }

  let urlHost: string | null = null;
  let isTonygistsAppStoreUrl = false;
  if (primaryUrl) {
    try {
      const parsed = new URL(primaryUrl);
      urlHost = parsed.hostname.toLowerCase();
      isTonygistsAppStoreUrl =
        urlHost === 'appstore.tonygists.name.ng' ||
        (urlHost.endsWith('tonygists.name.ng') && /\/app(s|store)?\b/i.test(parsed.pathname));
    } catch {
      urlHost = null;
    }
  }

  const lower = cleanTopic.toLowerCase();

  const isOverviewQuestion = /^\s*(what\s+is|who\s+is|why\s+is|overview\s+of|about|introducing|features\s+of)\b/i.test(lower) && !/\b(download|install|apk)\b/i.test(lower);
  const hasDownloadIntent = !isOverviewQuestion && (/\b(download|install|get\s+the\s+app|apk|sideload)\b/i.test(lower) || isTonygistsAppStoreUrl);
  const isAppContext =
    isTonygistsAppStoreUrl ||
    /\b(app|apk|android|ios|iphone|play\s*store|appstore|app\s+store|blocker|browser|recorder|scanner|converter|cleaner|tracker|launcher|wallet|messenger|downloader)\b/i.test(lower) ||
    Boolean(primaryUrl && /\/(app|apps|download|apk|store)\b/i.test(primaryUrl));

  const isAppDownloadTopic = hasDownloadIntent && (isAppContext || /\bdownload\b/i.test(lower));
  const isReviewTopic = /\b(review|worth\s+it|pros\s+and\s+cons|hands[- ]on|rating|verdict|comparison|vs\.?)\b/i.test(lower);
  const isTutorialTopic = !isAppDownloadTopic && !isReviewTopic && /\b(how\s+to|step[- ]by[- ]step|tutorial|walkthrough|guide\s+to|learn\s+how|set\s*up|configure|fix|solve|create|build|enable|disable|use|make|remove|change|reset|backup|back\s+up|update)\b/i.test(lower);
  const isProductTopic = !isAppDownloadTopic && !isReviewTopic && /\b(features|overview|what\s+is|introducing|about|specifications|specs|tool|software|platform|product|service)\b/i.test(lower);
  const isApkOrAndroidTopic =
    isTonygistsAppStoreUrl ||
    /\b(android|apk|google\s+play|play\s+store|samsung|tecno|infinix|xiaomi|oppo|pixel)\b/i.test(lower) ||
    Boolean(primaryUrl && /\.apk(\?|$)/i.test(primaryUrl));

  // Extract clean app name
  let extractedAppName: string | null = null;
  if (isAppDownloadTopic || isReviewTopic || isProductTopic) {
    const appMatch = cleanTopic.match(
      /(?:how\s+to\s+(?:download|install|get|use|set\s*up)(?:\s+and\s+(?:install|set\s*up|use))?|download|install|get|about|introducing|what\s+is|review(?:\s+of)?)\s+(.+)$/i
    );
    if (appMatch && appMatch[1]) {
      const cleaned = cleanExtractedEntityName(appMatch[1]);
      if (cleaned.length >= 2 && cleaned.length <= 70) {
        extractedAppName = cleaned;
      }
    }
    if (!extractedAppName && isReviewTopic) {
      const revMatch = cleanTopic.match(/^(.+?)\s+(?:review|pros\s+and\s+cons|hands[- ]on|rating)\b/i);
      if (revMatch && revMatch[1]) {
        const cleaned = cleanExtractedEntityName(revMatch[1]);
        if (cleaned.length >= 2 && cleaned.length <= 70) {
          extractedAppName = cleaned;
        }
      }
    }
    if (!extractedAppName && primaryUrl) {
      extractedAppName = extractNameFromUrlPath(primaryUrl);
    }
  }

  // Extract action subject for tutorials (e.g., "set up two-factor authentication on Gmail")
  let actionSubject: string | null = null;
  if (isTutorialTopic) {
    const tutMatch = cleanTopic.match(/(?:how\s+to|guide\s+to|step[- ]by[- ]step\s+guide\s+(?:to|for|on)|tutorial(?:\s+on|\s+for|:)?|learn\s+how\s+to)\s+(.+)$/i);
    actionSubject = tutMatch && tutMatch[1]
      ? tutMatch[1].replace(/[?!.]+$/g, '').trim()
      : cleanTopic.replace(/[?!.]+$/g, '').trim();
  }

  return {
    rawTopic: input,
    cleanTopic,
    primaryUrl,
    urls,
    urlHost,
    isTonygistsAppStoreUrl,
    isAppDownloadTopic,
    isTutorialTopic,
    isReviewTopic,
    isProductTopic,
    isApkOrAndroidTopic,
    extractedAppName,
    extractedProductName: extractedAppName,
    actionSubject,
  };
}

/**
 * SSRF-safe validation ensuring only public http/https destinations are fetched.
 */
export function isSafePublicHttpUrl(rawUrl: string): URL | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }

  // Reject IPv6 loopback/private/link-local literals
  if (host === '::1' || /^(fc|fd|fe80):/i.test(host) || host.includes(':')) {
    return null;
  }

  // Reject private/loopback/link-local IPv4 literals
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return null;
    if (a === 169 && b === 254) return null;
    if (a === 172 && b >= 16 && b <= 31) return null;
    if (a === 192 && b === 168) return null;
    if (a >= 224) return null;
  }

  return parsed;
}

function decodeEntities(text: string): string {
  return String(text || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, attrName: 'name' | 'property', value: string): string | undefined {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx1 = new RegExp(`<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`, 'i');
  const rx2 = new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`, 'i');
  const m = html.match(rx1) || html.match(rx2);
  if (m && m[1]) {
    const decoded = decodeEntities(m[1]);
    return decoded.length >= 2 ? decoded : undefined;
  }
  return undefined;
}

function isGenericSpaTitle(title?: string): boolean {
  if (!title) return true;
  const lower = title.toLowerCase().trim();
  return (
    lower.length < 3 ||
    lower === 'tonygists app store' ||
    lower === 'tonygists media & tech hub' ||
    lower === 'app store' ||
    lower === 'loading' ||
    lower === 'vite app' ||
    lower === 'react app'
  );
}

/**
 * Extracts verified metadata (without fabricating anything) from an HTML/JSON app page.
 */
export function parseAppPageMetadata(body: string, sourceUrl: string): AppPageContext | null {
  if (!body || typeof body !== 'string') return null;
  let host = '';
  try {
    host = new URL(sourceUrl).hostname;
  } catch {
    host = '';
  }

  const trimmed = body.trim();
  const ctx: AppPageContext = { url: sourceUrl, host };

  // JSON endpoint response
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      if (json && typeof json === 'object') {
        const candidateName = json.name || json.title || json.appName;
        if (typeof candidateName === 'string' && candidateName.trim()) {
          ctx.name = candidateName.trim().slice(0, 100);
        }
        const desc = json.description || json.summary || json.shortDescription;
        if (typeof desc === 'string' && desc.trim()) {
          ctx.description = desc.trim().slice(0, 420);
        }
        if (typeof json.category === 'string' && json.category.trim()) {
          ctx.category = json.category.trim().slice(0, 60);
        }
        if (typeof json.version === 'string' && json.version.trim()) {
          ctx.version = json.version.trim().slice(0, 40);
        }
        if (typeof json.developer === 'string' && json.developer.trim()) {
          ctx.developer = json.developer.trim().slice(0, 80);
        }
        if (typeof json.operatingSystem === 'string' && json.operatingSystem.trim()) {
          ctx.operatingSystem = json.operatingSystem.trim().slice(0, 60);
        }
        return ctx.name || ctx.description ? ctx : null;
      }
    } catch {
      // Fall through to HTML parsing
    }
  }

  // 1. JSON-LD SoftwareApplication metadata
  const jsonLdMatches = body.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of jsonLdMatches) {
    const inner = block.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try {
      const parsed = JSON.parse(inner);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const typeStr = String(item['@type'] || '');
        if (/SoftwareApplication|MobileApplication|WebApplication|Product/i.test(typeStr)) {
          if (!ctx.name && typeof item.name === 'string') ctx.name = decodeEntities(item.name).slice(0, 100);
          if (!ctx.description && typeof item.description === 'string') ctx.description = decodeEntities(item.description).slice(0, 420);
          if (!ctx.category && typeof item.applicationCategory === 'string') ctx.category = decodeEntities(item.applicationCategory).slice(0, 60);
          if (!ctx.version && typeof item.softwareVersion === 'string') ctx.version = decodeEntities(item.softwareVersion).slice(0, 40);
          if (!ctx.operatingSystem && typeof item.operatingSystem === 'string') ctx.operatingSystem = decodeEntities(item.operatingSystem).slice(0, 60);
          if (!ctx.developer && item.author && typeof item.author.name === 'string') ctx.developer = decodeEntities(item.author.name).slice(0, 80);
        }
      }
    } catch {
      // Skip malformed JSON-LD block
    }
  }

  // 2. OpenGraph / Meta / Title / H1 fallbacks
  const ogTitle = extractMetaContent(body, 'property', 'og:title');
  const rawTitleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = rawTitleMatch ? decodeEntities(rawTitleMatch[1]) : undefined;
  const h1Match = body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const rawH1 = h1Match ? decodeEntities(h1Match[1].replace(/<[^>]+>/g, ' ')) : undefined;

  if (!ctx.name) {
    const candidate = [rawH1, ogTitle, rawTitle].find((t) => t && !isGenericSpaTitle(t));
    if (candidate) {
      ctx.name = candidate.split(/\s*[|\-–—]\s*/)[0].trim().slice(0, 100);
    }
  }

  const metaDesc = extractMetaContent(body, 'property', 'og:description') || extractMetaContent(body, 'name', 'description');
  if (!ctx.description && metaDesc && metaDesc.length >= 20) {
    ctx.description = metaDesc.slice(0, 420);
  }

  // Clean short visible text snippet only when useful (never scripts/styles)
  const cleanText = decodeEntities(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
  if (cleanText.length >= 40) {
    ctx.snippet = cleanText.slice(0, 500);
  }

  return ctx.name || ctx.description ? ctx : null;
}

/**
 * Safely fetches public app page metadata with a strict timeout and size cap.
 * Gracefully returns null if unreachable or blocked.
 */
export async function fetchSafePageContext(
  rawUrl: string,
  timeoutMs = 4500
): Promise<AppPageContext | null> {
  const safeUrl = isSafePublicHttpUrl(rawUrl);
  if (!safeUrl || typeof fetch !== 'function') return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/json;q=0.9',
        'User-Agent': 'TonyGistsEditorialBot/1.0 (+https://www.tonygists.name.ng)',
      },
    });
    if (!res.ok) return null;

    // Re-check final URL after redirects for SSRF safety
    if (res.url && !isSafePublicHttpUrl(res.url)) return null;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('application/json') && !ct.includes('text/plain')) {
      return null;
    }

    const text = await res.text();
    const bounded = text.slice(0, 260_000);
    return parseAppPageMetadata(bounded, safeUrl.toString());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'into',
  'how', 'what', 'when', 'where', 'why', 'guide', 'complete', 'best', 'latest',
  'official', 'more', 'free', 'new', 'tips', 'step', 'steps', 'article', 'blog',
]);

/**
 * Final quality-control gate run before saving or publishing any generated article.
 */
export function checkArticleQuality(
  article: { title: string; content: string },
  rawTopic: string
): ArticleQualityReport {
  const issues: string[] = [];
  const parsed = extractTopicAndUrls(rawTopic);
  const title = String(article?.title || '').trim();
  const content = String(article?.content || '').trim();
  const plainBody = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const combined = `${title}\n${plainBody}`;

  if (!title || title.length < 10) {
    issues.push('Article title is missing or too short.');
  }
  if (plainBody.split(' ').filter(Boolean).length < 120) {
    issues.push('Article body is too short to be genuinely useful.');
  }

  // 1. Block all forbidden generic filler phrases
  for (const rule of FORBIDDEN_GENERIC_FILLER_PATTERNS) {
    if (rule.rx.test(combined)) {
      issues.push(`Contains prohibited generic filler: "${rule.label}".`);
    }
  }

  // 2. Ensure raw URLs are NOT dumped awkwardly inside title or headings
  if (parsed.primaryUrl) {
    if (/https?:\/\//i.test(title)) {
      issues.push('Title contains a raw URL instead of a clean headline.');
    }
    const headings = content.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi) || [];
    for (const h of headings) {
      if (/https?:\/\//i.test(h)) {
        issues.push('Heading contains a raw URL.');
        break;
      }
    }
    // Check that the supplied official URL appears as a proper hyperlink href when downloading an app
    if (parsed.isAppDownloadTopic) {
      const normalizedHref = parsed.primaryUrl.replace(/\/+$/, '').toLowerCase();
      const hasProperLink = new RegExp(
        `<a\\s+[^>]*href=["']${normalizedHref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?["']`,
        'i'
      ).test(content);
      if (!hasProperLink) {
        issues.push('App download article is missing a proper clickable Download Now link to the supplied URL.');
      }
    }
  }

  // 3. Verify topic relevance (key distinctive words from cleanTopic appear in title/content)
  const keywords = parsed.cleanTopic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const uniqueKeywords = Array.from(new Set(keywords));
  if (uniqueKeywords.length > 0) {
    const combinedLower = combined.toLowerCase();
    const matched = uniqueKeywords.filter((kw) => combinedLower.includes(kw));
    const minNeeded = Math.min(uniqueKeywords.length, Math.max(1, Math.ceil(uniqueKeywords.length * 0.6)));
    if (matched.length < minNeeded) {
      issues.push(`Article does not sufficiently address the requested topic keywords (${matched.length}/${uniqueKeywords.length} matched).`);
    }
  }

  // 4. Require at least two descriptive <h2> sections
  const h2Count = (content.match(/<h2\b/gi) || []).length;
  if (h2Count < 2) {
    issues.push('Article needs structured section headings (<h2>) tailored to the topic.');
  }

  return { ok: issues.length === 0, issues };
}
