/**
 * Edge/Cloudflare Worker Route Handler for AI Blog Automation, Category Registry,
 * Genuine View Analytics, Audit Logs, and Comment Moderation & AI Assistant.
 *
 * Shared between `worker.ts` (Cloudflare Workers) and `functions/api/[[catchall]].ts` (Pages Functions).
 * Zero Node `fs` or `path` dependencies.
 */

import {
  analyzeCommentSpam,
  buildAiArticlePrompt,
  buildAiReplyDraft,
  buildLabelledSampleComments,
  buildStructuredFallbackArticle,
  checkArticleQuality,
  classifyArticleCategory,
  DEFAULT_COMMENT_MODERATION_SETTINGS,
  extractTopicAndUrls,
  fetchSafePageContext,
  generateTopicPoolForSettings,
  getCategorySlug,
  getDefaultBlogCategories,
  normalizeTrafficSource,
  parseAndNormalizeAiArticle,
} from './blogAutomation';
import {
  commentBelongsToPost,
  generateEditorialDiscussionStarters,
  isCommentPublished,
  isEditorialComment,
  isLegacyEditorialStarter,
  isRealVisitorComment,
  mergeCommentReplies,
  parseCommentTimestampMs,
  DEFAULT_STARTERS_PER_POST,
  MIN_STARTERS_PER_POST,
  MAX_STARTERS_PER_POST,
} from './editorialDiscussions';
import {
  DEFAULT_EDITORIAL_PERSONAS,
  normalizePersonaRecord,
  sanitizePersonaPool,
} from './editorialPersonas';
import {
  getContentFingerprint,
  getNaturalTitleVariant,
  getNormalizedTitleKey,
  getSmartCategoryFeaturedImage,
  makeArticleUniquelyDistinct,
  suggestFeaturedImageForTopic,
} from './blogDeduplicationCore';
import { generateSeoSlug } from './postTitleGenerator';
import {
  enrichPostWithCanonicalUrls,
  getPostTimestampMs,
  isGenuineBloggerPost,
  isPostPubliclyVisible,
  isScheduledPostDue,
  parseWatDateTimeToIso,
  TONYGISTS_PUBLIC_ORIGIN,
} from './blogPublishing';
import { BlogCategory, Comment, CommentModerationSettings, EditorialPersona, GenerationJob, GenerationJobSettings } from '../types';
import {
  AdminAuthorizationResult,
  authorizeAdminRequestWeb,
  deriveContinuationSecret,
  FIREBASE_PROJECT_ID,
  logAdminAuthFailureSafe,
  resolveAdminRoleForEmail,
  signContinuationTokenWeb,
} from './firebaseTokenVerifier';

export interface WorkerAutomationEnv {
  DB?: any;
  R2_BUCKET?: any;
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
  BLOG_QUEUE?: {
    send: (message: any) => Promise<void>;
  };
  GEMINI_API_KEY?: string;
  ADMIN_EMAIL?: string;
  FIREBASE_PROJECT_ID?: string;
  APPSTORE_SYNC_API_KEY?: string;
  INTERNAL_CONTINUATION_SECRET?: string;
  RESEND_API_KEY?: string;
}

const VIEW_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_ALLOWED_VIEWS = 1_000_000_000;
const WORKER_BATCH_CHUNK_SIZE = 3;
const edgeViewCooldown = new Map<string, number>();

export async function ensureAutomationTables(db: any): Promise<void> {
  if (!db || !db.prepare) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS blog_categories (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT,
      keywords TEXT,
      color TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      post_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS blog_generation_jobs (
      job_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      total INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0,
      settings TEXT NOT NULL,
      data TEXT NOT NULL,
      start_time TEXT NOT NULL,
      updated_time TEXT NOT NULL,
      end_time TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS post_views_daily (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      post_slug TEXT,
      view_date TEXT NOT NULL,
      genuine_views INTEGER NOT NULL DEFAULT 0,
      direct_views INTEGER NOT NULL DEFAULT 0,
      search_views INTEGER NOT NULL DEFAULT 0,
      social_views INTEGER NOT NULL DEFAULT 0,
      referral_views INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS post_view_events (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      post_slug TEXT,
      visitor_hash TEXT,
      referrer TEXT,
      traffic_source TEXT NOT NULL,
      viewed_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS view_audit_logs (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      post_title TEXT,
      previous_views INTEGER NOT NULL DEFAULT 0,
      new_views INTEGER NOT NULL DEFAULT 0,
      genuine_views INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL,
      admin_email TEXT,
      action_type TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS comment_moderation_rules (
      id TEXT PRIMARY KEY,
      auto_approve_clean INTEGER NOT NULL DEFAULT 1,
      auto_hide_spam INTEGER NOT NULL DEFAULT 1,
      spam_score_threshold INTEGER NOT NULL DEFAULT 60,
      block_links_threshold INTEGER NOT NULL DEFAULT 3,
      blocked_keywords TEXT,
      require_auth INTEGER NOT NULL DEFAULT 1,
      auto_generate_starters INTEGER NOT NULL DEFAULT 1,
      starters_per_post INTEGER NOT NULL DEFAULT 3,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS comment_replies (
      id TEXT PRIMARY KEY,
      comment_id TEXT NOT NULL,
      post_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_email TEXT,
      is_admin_reply INTEGER NOT NULL DEFAULT 1,
      is_ai_drafted INTEGER NOT NULL DEFAULT 0,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  ];

  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
    } catch (e) {
      // Ignore concurrent DDL races
    }
  }
}

function jsonResp(
  payload: any,
  corsHeaders: Record<string, string>,
  status = 200,
  cacheControl = 'no-store'
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheControl, ...corsHeaders },
  });
}

async function seedDefaultCategoriesIfEmpty(db: any): Promise<BlogCategory[]> {
  if (!db || !db.prepare) return getDefaultBlogCategories();
  try {
    const existing = await db.prepare('SELECT * FROM blog_categories ORDER BY name ASC').all();
    const rows = existing?.results || [];
    if (rows.length > 0) {
      return rows.map((r: any) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description || '',
        keywords: safeJsonParse(r.keywords, []),
        color: r.color || 'indigo',
        isDefault: Boolean(r.is_default),
        postCount: Number(r.post_count || 0),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    }

    const defaults = getDefaultBlogCategories();
    for (const c of defaults) {
      await db.prepare(`
        INSERT OR IGNORE INTO blog_categories (id, name, slug, description, keywords, color, is_default, post_count, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        c.id,
        c.name,
        c.slug,
        c.description || '',
        JSON.stringify(c.keywords || []),
        c.color || 'indigo',
        c.isDefault ? 1 : 0,
        0,
        c.createdAt || new Date().toISOString(),
        c.updatedAt || new Date().toISOString()
      ).run();
    }
    return defaults;
  } catch {
    return getDefaultBlogCategories();
  }
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function callEdgeAiEngine(
  prompt: string,
  env: WorkerAutomationEnv
): Promise<{ text: string; provider: string } | null> {
  // 1. Prefer Gemini API (gemini-4-hydrogen) when GEMINI_API_KEY secret is configured
  if (env.GEMINI_API_KEY) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (res.ok) {
        const data: any = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) return { text, provider: 'gemini-4-hydrogen' };
      }
    } catch (e) {
      console.warn('[Worker AI] Gemini API fallback notice:', e);
    }
  }

  // 2. Next try Cloudflare Workers AI binding if configured (`env.AI`)
  if (env.AI && typeof env.AI.run === 'function') {
    try {
      const aiRes: any = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          {
            role: 'system',
            content: 'You are an expert editor at TonyGists Media & Tech Hub. Return valid JSON only when asked for JSON.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: 2400,
      });
      const text = aiRes?.response || aiRes?.result?.response || '';
      if (text) return { text: String(text), provider: 'cloudflare-workers-ai' };
    } catch (e) {
      console.warn('[Worker AI] Workers AI binding fallback notice:', e);
    }
  }

  return null;
}

const WORKER_POSTS_CACHE_TTL_MS = 60 * 1000;
let workerPostsCache: { posts: any[]; fetchedAt: number } | null = null;

export function invalidateWorkerPostsCache(): void {
  workerPostsCache = null;
}

async function getAllD1PostsSafe(
  db: any,
  options?: { forceRefresh?: boolean }
): Promise<{ posts: any[]; error: string | null; fromCache: boolean }> {
  if (!db || !db.prepare) return { posts: [], error: 'Database binding unavailable', fromCache: false };
  const nowMs = Date.now();
  if (!options?.forceRefresh && workerPostsCache && nowMs - workerPostsCache.fetchedAt < WORKER_POSTS_CACHE_TTL_MS) {
    return { posts: workerPostsCache.posts.slice(), error: null, fromCache: true };
  }
  try {
    const res = await db.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('posts').all();
    const list: any[] = [];
    for (const row of res?.results || []) {
      const parsed = safeJsonParse<any>(row.data, null);
      if (parsed) list.push({ id: row.id, ...parsed });
    }
    workerPostsCache = { posts: list, fetchedAt: nowMs };
    return { posts: list.slice(), error: null, fromCache: false };
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.warn('[D1 Posts Read Error]:', msg);
    if (workerPostsCache) {
      return { posts: workerPostsCache.posts.slice(), error: msg, fromCache: true };
    }
    return { posts: [], error: msg, fromCache: false };
  }
}

async function getAllD1Posts(db: any, options?: { forceRefresh?: boolean }): Promise<any[]> {
  const result = await getAllD1PostsSafe(db, options);
  return result.posts;
}

async function saveD1Post(db: any, post: any): Promise<void> {
  if (!db || !db.prepare || !post?.id) return;
  const nowIso = new Date().toISOString();
  await db.prepare(`
    INSERT INTO documents (collection, id, data, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).bind('posts', post.id, JSON.stringify(post), nowIso).run();
  invalidateWorkerPostsCache();
}

export function isPubliclyPublishedPost(post: any, nowMs: number = Date.now()): boolean {
  return isPostPubliclyVisible(post, nowMs);
}

async function promoteDueScheduledPostsInPlace(
  db: any,
  posts: any[],
  origin?: string
): Promise<number> {
  if (!db || !db.prepare || !Array.isArray(posts) || posts.length === 0) return 0;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let promoted = 0;
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    if (!isScheduledPostDue(p, nowMs)) continue;
    const dueIso = p.scheduledAt || p.publishedAt || nowIso;
    const updated = enrichPostWithCanonicalUrls(
      {
        ...p,
        status: 'published',
        published: true,
        publishedAt: dueIso,
        scheduledPublishedAt: nowIso,
        updatedAt: nowIso,
      },
      origin || TONYGISTS_PUBLIC_ORIGIN
    );
    try {
      await saveD1Post(db, updated);
      posts[i] = updated;
      promoted++;
    } catch (e) {
      console.warn('[Scheduled Post Auto-Publish Warning]:', e);
    }
  }
  if (promoted > 0) {
    invalidateWorkerPostsCache();
  }
  return promoted;
}

export function findPostByExactSlugOrId(posts: any[], rawSlugOrId: string): any | null {
  if (!Array.isArray(posts) || !rawSlugOrId) return null;
  const target = decodeURIComponent(String(rawSlugOrId)).trim();
  if (!target) return null;
  const lower = target.toLowerCase();

  // 1. Exact slug match (highest priority)
  const exactSlug = posts.find((p) => p && typeof p.slug === 'string' && p.slug === target);
  if (exactSlug) return exactSlug;
  const ciSlug = posts.find((p) => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lower);
  if (ciSlug) return ciSlug;

  // 2. Exact database ID match
  const exactId = posts.find((p) => p && String(p.id) === target);
  if (exactId) return exactId;
  const ciId = posts.find((p) => p && p.id && String(p.id).toLowerCase() === lower);
  if (ciId) return ciId;

  // 3. Exact legacy bloggerId match
  const exactBlogger = posts.find((p) => p && p.bloggerId && String(p.bloggerId) === target);
  if (exactBlogger) return exactBlogger;

  return null;
}

export function ensureUniqueWorkerSlug(
  rawSlug: string,
  title: string,
  existingPosts: any[],
  excludeId?: string
): string {
  const taken = new Set<string>();
  for (const p of existingPosts || []) {
    if (!p || (excludeId && String(p.id) === String(excludeId))) continue;
    if (p.status === 'deleted') continue;
    if (p.slug) taken.add(String(p.slug).toLowerCase().trim());
  }
  const cleanedInput = String(rawSlug || '').trim();
  const baseCandidate =
    cleanedInput &&
    !cleanedInput.startsWith('ai_gen_') &&
    !cleanedInput.startsWith('ai-gen-') &&
    !(excludeId && cleanedInput === excludeId)
      ? cleanedInput
      : title || 'article';
  return generateSeoSlug(baseCandidate, taken);
}

async function saveD1Job(db: any, job: GenerationJob): Promise<void> {
  if (!db || !db.prepare) return;
  try {
    await db.prepare(`
      INSERT INTO blog_generation_jobs (job_id, status, total, completed, failed, settings, data, start_time, updated_time, end_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(job_id) DO UPDATE SET
        status = excluded.status,
        completed = excluded.completed,
        failed = excluded.failed,
        data = excluded.data,
        updated_time = excluded.updated_time,
        end_time = excluded.end_time
    `).bind(
      job.jobId,
      job.status,
      job.total,
      job.completed,
      job.failed,
      JSON.stringify(job.settings || {}),
      JSON.stringify(job),
      job.startTime,
      job.updatedTime,
      job.endTime || null
    ).run();
  } catch (e) {
    console.warn('[Worker Job Save Warning]:', e);
  }
}

function escapeXmlText(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildEditorialCoverSvg(category: string, title: string): string {
  const safeCat = escapeXmlText(category || 'Technology').slice(0, 32).toUpperCase();
  const words = String(title || 'TonyGists Editorial Brief').trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > 34 && current) {
      lines.push(current.trim());
      current = w;
      if (lines.length >= 3) break;
    } else {
      current = `${current} ${w}`.trim();
    }
  }
  if (current && lines.length < 3) lines.push(current.trim());
  const titleTspans = lines
    .map((line, idx) => `<tspan x="80" dy="${idx === 0 ? 0 : 54}">${escapeXmlText(line)}</tspan>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#312e81"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#f43f5e"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="110" r="220" fill="#38bdf8" fill-opacity="0.09"/>
  <circle cx="180" cy="540" r="190" fill="#f43f5e" fill-opacity="0.08"/>
  <rect x="80" y="88" width="260" height="38" rx="8" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.45"/>
  <text x="100" y="113" fill="#38bdf8" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" letter-spacing="2">${safeCat}</text>
  <text x="80" y="235" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="800">${titleTspans}</text>
  <rect x="80" y="455" width="180" height="5" rx="2.5" fill="url(#accent)"/>
  <text x="80" y="518" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600">TonyGists Media &amp; Tech Hub</text>
  <text x="80" y="548" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="16">https://tonygists.name.ng</text>
</svg>`;
}

async function persistBlogCoverToR2(
  env: WorkerAutomationEnv,
  category: string,
  title: string,
  slug: string,
  fallbackUrl: string
): Promise<{ imageUrl: string; r2ObjectKey?: string }> {
  if (fallbackUrl && fallbackUrl.startsWith('/images/editorial/')) {
    return { imageUrl: fallbackUrl };
  }
  if (!env.R2_BUCKET || typeof env.R2_BUCKET.put !== 'function') {
    return { imageUrl: fallbackUrl };
  }

  const safeSlug = String(slug || 'article')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'article';

  try {
    if (fallbackUrl && /^https?:\/\//i.test(fallbackUrl)) {
      const imgRes = await fetch(fallbackUrl, {
        signal: typeof AbortSignal !== 'undefined' && (AbortSignal as any).timeout ? AbortSignal.timeout(3000) : undefined,
      }).catch(() => null);

      const contentType = imgRes?.headers?.get('content-type')?.toLowerCase() || '';
      if (imgRes && imgRes.ok && contentType.startsWith('image/')) {
        const bytes = await imgRes.arrayBuffer();
        if (bytes.byteLength > 0 && bytes.byteLength <= 5 * 1024 * 1024) {
          const ext = contentType.includes('png')
            ? 'png'
            : contentType.includes('webp')
              ? 'webp'
              : contentType.includes('svg')
                ? 'svg'
                : 'jpg';
          const objectKey = `uploads/blog/${safeSlug}-${Date.now().toString(36)}.${ext}`;
          await env.R2_BUCKET.put(objectKey, bytes, {
            httpMetadata: {
              contentType,
              cacheControl: 'public, max-age=31536000',
            },
          });
          return { imageUrl: `/${objectKey}`, r2ObjectKey: objectKey };
        }
      }
    }
  } catch {
    // Fall back to deterministic editorial SVG stored in R2
  }

  try {
    const svg = buildEditorialCoverSvg(category, title);
    const objectKey = `uploads/blog/${safeSlug}-${Date.now().toString(36)}.svg`;
    await env.R2_BUCKET.put(objectKey, svg, {
      httpMetadata: {
        contentType: 'image/svg+xml; charset=utf-8',
        cacheControl: 'public, max-age=31536000',
      },
    });
    return { imageUrl: `/${objectKey}`, r2ObjectKey: objectKey };
  } catch (e) {
    console.warn('[Worker R2 Blog Cover Fallback Warning]:', e);
    return { imageUrl: fallbackUrl };
  }
}

async function generateOneDraftInWorker(
  topic: string,
  settings: Partial<GenerationJobSettings>,
  env: WorkerAutomationEnv,
  existingPosts: any[],
  categories: BlogCategory[]
): Promise<any> {
  const existingSlugs = new Set<string>(existingPosts.map((p) => String(p.slug || '').toLowerCase()).filter(Boolean));
  const existingTitles = new Set<string>(existingPosts.map((p) => String(p.title || '').trim().toLowerCase()).filter(Boolean));
  const existingNormTitles = new Set<string>(existingPosts.map((p) => getNormalizedTitleKey(p.title || '')).filter(Boolean));
  const existingFingerprints = new Set<string>(existingPosts.map((p) => getContentFingerprint(p.content || '')).filter(Boolean));

  const parsedTopic = extractTopicAndUrls(topic);
  const pageContext = parsedTopic.primaryUrl
    ? await fetchSafePageContext(parsedTopic.primaryUrl).catch(() => null)
    : null;

  const prompt = buildAiArticlePrompt(topic, settings, existingPosts.slice(0, 10).map((p) => p.title), pageContext);
  const aiOutput = await callEdgeAiEngine(prompt, env);

  let article = aiOutput
    ? parseAndNormalizeAiArticle(aiOutput.text, topic, settings, existingSlugs, categories, {}, pageContext)
    : buildStructuredFallbackArticle(topic, settings, Date.now(), categories, pageContext);

  const qc = checkArticleQuality({ title: article.title, content: article.content }, topic);
  if (!qc.ok) {
    article = buildStructuredFallbackArticle(topic, settings, Date.now(), categories, pageContext);
  }

  // Ensure uniqueness
  let fp = getContentFingerprint(article.content);
  let cycle = 0;
  while (fp && fp.length >= 40 && existingFingerprints.has(fp) && cycle < 4) {
    cycle++;
    const diff = makeArticleUniquelyDistinct(article, topic, cycle);
    article.content = diff.content;
    fp = getContentFingerprint(article.content);
  }

  let titleKey = article.title.toLowerCase().trim();
  let normKey = getNormalizedTitleKey(article.title);
  let tCycle = 0;
  while ((existingTitles.has(titleKey) || (normKey && existingNormTitles.has(normKey))) && tCycle < 4) {
    tCycle++;
    article.title = getNaturalTitleVariant(article.title, topic, tCycle);
    titleKey = article.title.toLowerCase().trim();
    normKey = getNormalizedTitleKey(article.title);
  }

  const cleanTitleForSlug = String(article.slug || article.title)
    .replace(/https?:\/\/[^\s<>()[\]"']+/gi, '')
    .trim();
  const slug = generateSeoSlug(cleanTitleForSlug || parsedTopic.cleanTopic, existingSlugs);
  const id = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const isScheduled = Boolean(settings.scheduledAt);
  const isDraft = settings.saveAsDraft !== false;
  const targetStatus = isScheduled ? 'scheduled' : (isDraft ? 'draft' : 'published');
  const imageHint = suggestFeaturedImageForTopic(article.category, article.title);
  const fallbackImg = article.featuredImage || imageHint.imageUrl || getSmartCategoryFeaturedImage(article.category, article.title);
  const r2Cover = await persistBlogCoverToR2(env, article.category, article.title, slug, fallbackImg);

  const fullPost = enrichPostWithCanonicalUrls({
    id,
    title: article.title,
    slug,
    excerpt: article.excerpt,
    summary: article.summary,
    content: article.content,
    category: article.category,
    tags: article.tags,
    authorName: 'Tony Odijie',
    authorEmail: 'tonygiststv@tonygistsmail.name.ng',
    imageUrl: r2Cover.imageUrl,
    featuredImage: r2Cover.imageUrl,
    featuredImageSuggestion: article.featuredImageSuggestion || imageHint.description,
    suggestedImageKeywords: Array.isArray(article.suggestedImageKeywords) && article.suggestedImageKeywords.length > 0
      ? article.suggestedImageKeywords
      : imageHint.keywords,
    customTopic: settings.strictCustomTopic ? topic : undefined,
    ...(r2Cover.r2ObjectKey ? { r2ObjectKey: r2Cover.r2ObjectKey } : {}),
    publishedAt: isScheduled ? (parseWatDateTimeToIso(String(settings.scheduledAt)) || settings.scheduledAt) : nowIso,
    ...(isScheduled ? { scheduledAt: parseWatDateTimeToIso(String(settings.scheduledAt)) || settings.scheduledAt } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
    status: targetStatus,
    published: targetStatus === 'published',
    source: 'native',
    publishingDestination: 'tonygists',
    views: 0,
    viewCount: 0,
    genuineViews: 0,
    dailyViews: 0,
    weeklyViews: 0,
    monthlyViews: 0,
    allTimeViews: 0,
    isManuallyAdjusted: false,
    metaTitle: article.metaTitle,
    metaDescription: article.metaDescription,
    seoKeywords: article.seoKeywords,
    language: article.language || settings.language || 'English',
    readingTime: article.readingTime,
    aiGenerated: true,
    aiProvider: aiOutput?.provider || 'structured-editorial-fallback',
    aiSettingsUsed: settings,
  }, TONYGISTS_PUBLIC_ORIGIN);

  await saveD1Post(env.DB, fullPost);
  existingPosts.unshift(fullPost);
  return fullPost;
}

async function processWorkerGenerationJobChunk(
  job: GenerationJob,
  env: WorkerAutomationEnv,
  maxItemsPerChunk: number = WORKER_BATCH_CHUNK_SIZE,
  origin?: string
): Promise<void> {
  if (!env.DB) return;
  const existingPosts = await getAllD1Posts(env.DB);
  const categories = await seedDefaultCategoriesIfEmpty(env.DB);
  let processedInChunk = 0;

  for (let i = 0; i < job.items.length; i++) {
    // Reload job status in case admin cancelled it
    try {
      const row = await env.DB.prepare('SELECT status FROM blog_generation_jobs WHERE job_id = ?').bind(job.jobId).first();
      if (row && (row.status === 'cancelled' || row.status === 'paused')) {
        job.status = row.status;
        break;
      }
    } catch {}

    const item = job.items[i];
    if (item.status === 'completed' || item.status === 'skipped') continue;

    if (processedInChunk >= maxItemsPerChunk) {
      break;
    }

    job.current = item.index;
    job.currentTitle = item.topic;
    job.currentStatus = 'generating';
    item.status = 'generating';
    item.attempts = (item.attempts || 0) + 1;
    item.lastAttemptAt = new Date().toISOString();
    await saveD1Job(env.DB, job);

    try {
      const savedPost = await generateOneDraftInWorker(
        item.topic,
        job.settings || { count: job.total, saveAsDraft: true },
        env,
        existingPosts,
        categories
      );
      item.status = 'completed';
      item.postId = savedPost.id;
      item.postTitle = savedPost.title;
      item.postSlug = savedPost.slug;
      item.category = savedPost.category;
      item.savedAt = new Date().toISOString();
      job.completed++;
      job.logs.push({
        id: `log_${Date.now()}_${i}`,
        timestamp: new Date().toISOString(),
        message: `Post ${item.index}/${job.total} ✓ Saved as DRAFT [${savedPost.category}]: "${savedPost.title}"`,
        type: 'success',
        itemIndex: item.index,
      });
    } catch (err: any) {
      item.status = 'failed';
      item.error = err?.message || String(err);
      job.failed++;
      job.logs.push({
        id: `log_${Date.now()}_${i}`,
        timestamp: new Date().toISOString(),
        message: `Post ${item.index}/${job.total} failed: ${item.error}`,
        type: 'error',
        itemIndex: item.index,
      });
    }
    processedInChunk++;
    job.updatedTime = new Date().toISOString();
    await saveD1Job(env.DB, job);
  }

  const hasRemainingPending = job.items.some((it) => it.status === 'pending');

  if (job.status === 'running' && hasRemainingPending) {
    if (env.BLOG_QUEUE && typeof env.BLOG_QUEUE.send === 'function') {
      try {
        await env.BLOG_QUEUE.send({ type: 'blog_job_continue', jobId: job.jobId });
        return;
      } catch (qErr) {
        console.warn('[Worker Queue Send Fallback]:', qErr);
      }
    }

    const contSecret = deriveContinuationSecret(env);
    if (contSecret && origin && /^https?:\/\//i.test(origin)) {
      const continuePath = `/api/admin/blog/jobs/${encodeURIComponent(job.jobId)}/continue`;
      try {
        const contToken = await signContinuationTokenWeb(contSecret, continuePath);
        const contRes = await fetch(`${origin}${continuePath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-internal-continuation': contToken,
          },
          body: JSON.stringify({ jobId: job.jobId }),
        });
        if (contRes.ok) {
          return;
        }
        console.warn(`[Worker Continuation] ${continuePath} returned HTTP ${contRes.status}; falling back to inline chunk execution.`);
      } catch {
        // Fallback inline continuation when self-fetch isn't available (e.g. unit tests)
      }
    } else if (!contSecret && origin && /^https?:\/\//i.test(origin)) {
      console.warn('[Worker Continuation] INTERNAL_CONTINUATION_SECRET is not configured; continuing remaining items inline.');
    }

    // Fallback: continue remaining items inline when queue/self-fetch isn't reachable
    await processWorkerGenerationJobChunk(job, env, job.items.length, undefined);
    return;
  }

  if (job.status === 'running' && !hasRemainingPending) {
    job.status = job.completed > 0 ? 'completed' : 'failed';
    job.currentStatus = 'completed';
    job.endTime = new Date().toISOString();
    job.updatedTime = job.endTime;
    job.logs.push({
      id: `log_done_${Date.now()}`,
      timestamp: job.endTime,
      message: `Generation Complete ✓ ${job.completed}/${job.total} drafts ready for admin review.`,
      type: job.completed > 0 ? 'success' : 'error',
    });
    await saveD1Job(env.DB, job);
  }
}

export async function runScheduledMaintenance(env: WorkerAutomationEnv): Promise<void> {
  if (!env.DB) return;
  await ensureAutomationTables(env.DB);
  await seedDefaultCategoriesIfEmpty(env.DB);
  // Publish any scheduled posts whose publishedAt/scheduledAt has passed
  try {
    const posts = await getAllD1Posts(env.DB);
    await promoteDueScheduledPostsInPlace(env.DB, posts, TONYGISTS_PUBLIC_ORIGIN);
  } catch (e) {
    console.warn('[Cron Maintenance Notice]:', e);
  }
}

async function resolveBlogAutomationAdmin(
  request: Request,
  env: WorkerAutomationEnv,
  url: URL,
  providedAuth?: AdminAuthorizationResult
): Promise<AdminAuthorizationResult> {
  if (providedAuth) return providedAuth;
  return authorizeAdminRequestWeb((name) => request.headers.get(name), {
    configuredApiKey: env.APPSTORE_SYNC_API_KEY,
    extraAdminEmail: env.ADMIN_EMAIL,
    projectId: env.FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID,
    continuationSecret: deriveContinuationSecret(env),
    requestPath: url.pathname,
  });
}

function isJobAccessibleByAdmin(job: GenerationJob, auth: AdminAuthorizationResult): boolean {
  if (auth.isSuperAdmin || auth.authMethod === 'api_key' || auth.authMethod === 'internal_continuation') {
    return true;
  }
  if (!job.createdByEmail && !job.createdByUid) {
    return true;
  }
  if (job.createdByUid && auth.uid && job.createdByUid === auth.uid) {
    return true;
  }
  if (job.createdByEmail && auth.actor && job.createdByEmail.toLowerCase() === auth.actor.toLowerCase()) {
    return true;
  }
  return false;
}

export async function handleWorkerBlogAutomationRoutes(
  request: Request,
  env: WorkerAutomationEnv,
  corsHeaders: Record<string, string>,
  ctx?: { waitUntil?: (p: Promise<any>) => void },
  providedAuth?: AdminAuthorizationResult
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (!env.DB || !env.DB.prepare) {
    return null;
  }

  // Defense-in-depth authorization guard for all protected blog automation endpoints
  const isProtectedAutomationRoute =
    path.startsWith('/api/admin/') ||
    path === '/api/blog/save-post' ||
    path === '/api/blog/delete-post' ||
    path === '/api/blogger/publish-status' ||
    ((path === '/api/blog/categories' || path.startsWith('/api/blog/categories/')) &&
      method !== 'GET' &&
      method !== 'HEAD');

  let adminAuth: AdminAuthorizationResult | undefined = providedAuth;
  if (isProtectedAutomationRoute) {
    adminAuth = await resolveBlogAutomationAdmin(request, env, url, providedAuth);
    if (!adminAuth.isAdmin) {
      logAdminAuthFailureSafe('cloudflare-blog-automation', method, path, adminAuth, {
        projectId: env.FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID,
        hasAuthHeader: Boolean(request.headers.get('authorization')),
      });
      return jsonResp(
        {
          success: false,
          error: 'Unauthorized administrator access required.',
          code: adminAuth.code,
          reason: adminAuth.reason,
        },
        corsHeaders,
        401
      );
    }
  }

  // ===========================================================================
  // 0. PUBLIC BLOG POSTS READ ENDPOINTS (D1 AUTHORITATIVE)
  // ===========================================================================
  if (path === '/api/blog/posts' && method === 'GET') {
    const includeDrafts = url.searchParams.get('includeDrafts') === 'true';
    const isAdminReq = includeDrafts ? (await resolveBlogAutomationAdmin(request, env, url, providedAuth)).isAdmin : false;
    const forceRefresh = isAdminReq && url.searchParams.get('refresh') === 'true';
    const readRes = await getAllD1PostsSafe(env.DB, { forceRefresh });
    if (readRes.error && readRes.posts.length === 0) {
      return jsonResp({ success: false, error: `Unable to load blog posts: ${readRes.error}`, posts: [] }, corsHeaders, 503);
    }
    const allPosts = readRes.posts;
    await promoteDueScheduledPostsInPlace(env.DB, allPosts, TONYGISTS_PUBLIC_ORIGIN);
    const nowMs = Date.now();
    const posts = allPosts
      .filter((p) => p && p.status !== 'deleted' && (isAdminReq || isPubliclyPublishedPost(p, nowMs)))
      .map((p) => enrichPostWithCanonicalUrls(p, TONYGISTS_PUBLIC_ORIGIN))
      .sort((a, b) => getPostTimestampMs(b.publishedAt) - getPostTimestampMs(a.publishedAt));
    const cacheHeader = isAdminReq ? 'no-store' : 'public, max-age=30, s-maxage=60, stale-while-revalidate=120';
    return jsonResp({ success: true, posts, fromCache: readRes.fromCache }, corsHeaders, 200, cacheHeader);
  }

  if (path.startsWith('/api/blog/posts/') && !/^\/api\/blog\/posts\/[^/]+\/comments$/.test(path) && method === 'GET') {
    const slugOrId = decodeURIComponent(path.replace(/^\/api\/blog\/posts\//, '').split('/')[0] || '').trim();
    if (!slugOrId) {
      return jsonResp({ success: false, error: 'Post not found' }, corsHeaders, 404);
    }
    const includeDrafts = url.searchParams.get('includeDrafts') === 'true';
    const isAdminReq = includeDrafts ? (await resolveBlogAutomationAdmin(request, env, url, providedAuth)).isAdmin : false;
    const readRes = await getAllD1PostsSafe(env.DB);
    if (readRes.error && readRes.posts.length === 0) {
      return jsonResp({ success: false, error: `Unable to load post: ${readRes.error}` }, corsHeaders, 503);
    }
    const allPosts = readRes.posts.filter((p) => p && p.status !== 'deleted');
    await promoteDueScheduledPostsInPlace(env.DB, allPosts, TONYGISTS_PUBLIC_ORIGIN);
    const nowMs = Date.now();
    const eligible = isAdminReq ? allPosts : allPosts.filter((p) => isPubliclyPublishedPost(p, nowMs));
    const matched = findPostByExactSlugOrId(eligible, slugOrId);
    if (!matched) {
      return jsonResp({ success: false, error: 'Post not found', requestedSlug: slugOrId }, corsHeaders, 404);
    }
    const cacheHeader = isAdminReq ? 'no-store' : 'public, max-age=60, s-maxage=120, stale-while-revalidate=300';
    return jsonResp({ success: true, post: enrichPostWithCanonicalUrls(matched, TONYGISTS_PUBLIC_ORIGIN) }, corsHeaders, 200, cacheHeader);
  }

  if (path === '/api/blogger/posts' && method === 'GET') {
    const includeUnpublished = url.searchParams.get('includeUnpublished') === 'true' || url.searchParams.get('all') === 'true';
    const isAdminReq = includeUnpublished ? (await resolveBlogAutomationAdmin(request, env, url, providedAuth)).isAdmin : false;
    if (includeUnpublished && !isAdminReq) {
      return jsonResp({ success: false, error: 'Administrator authorization required to list unpublished posts.' }, corsHeaders, 401);
    }
    const forceRefresh = isAdminReq && url.searchParams.get('refresh') === 'true';
    const readRes = await getAllD1PostsSafe(env.DB, { forceRefresh });
    if (readRes.error && readRes.posts.length === 0) {
      return jsonResp({ success: false, error: `Unable to load blog posts: ${readRes.error}`, posts: [] }, corsHeaders, 503);
    }
    const allPosts = readRes.posts;
    await promoteDueScheduledPostsInPlace(env.DB, allPosts, TONYGISTS_PUBLIC_ORIGIN);
    const nowMs = Date.now();
    const filtered = allPosts
      .filter((p) => p && (isAdminReq || (p.status !== 'deleted' && isPubliclyPublishedPost(p, nowMs))))
      .map((p) => enrichPostWithCanonicalUrls(p, TONYGISTS_PUBLIC_ORIGIN))
      .sort((a, b) => getPostTimestampMs(b.publishedAt) - getPostTimestampMs(a.publishedAt));
    const cacheHeader = isAdminReq ? 'no-store' : 'public, max-age=30, s-maxage=60, stale-while-revalidate=120';
    return jsonResp({ success: true, posts: filtered, totalAll: allPosts.length, fromCache: readRes.fromCache }, corsHeaders, 200, cacheHeader);
  }

  if ((path === '/api/blogger/publish-status' || path === '/api/admin/blog/bulk-status') && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const targetIds: string[] = Array.isArray(body.postIds) ? body.postIds.map((x: any) => String(x || '').trim()).filter(Boolean) : (body.postId ? [String(body.postId).trim()] : []);
    if (targetIds.length === 0) {
      return jsonResp({ success: false, error: 'No target post IDs provided' }, corsHeaders, 400);
    }
    const nextStatus = body.status
      ? String(body.status).toLowerCase().trim()
      : (body.published === false ? 'unpublished' : 'published');
    const isPub = nextStatus === 'published';
    const nowIso = new Date().toISOString();
    const allPosts = await getAllD1Posts(env.DB);
    const idSet = new Set(targetIds);
    let updatedCount = 0;

    for (const p of allPosts) {
      if (!p || (!idSet.has(String(p.id)) && (!p.slug || !idSet.has(String(p.slug))))) continue;
      const updated = enrichPostWithCanonicalUrls(
        {
          ...p,
          status: nextStatus,
          published: isPub,
          ...(isPub ? { scheduledAt: '', publishedAt: p.status === 'scheduled' ? nowIso : (p.publishedAt || nowIso) } : {}),
          updatedAt: nowIso,
        },
        TONYGISTS_PUBLIC_ORIGIN
      );
      await saveD1Post(env.DB, updated);
      updatedCount++;
    }
    return jsonResp({ success: true, count: updatedCount, published: isPub, status: nextStatus }, corsHeaders);
  }

  if (path === '/api/admin/blog/bulk-delete' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const targetIds: string[] = Array.isArray(body.postIds) ? body.postIds.map((x: any) => String(x || '').trim()).filter(Boolean) : [];
    const permanent = body.permanent === true;
    if (targetIds.length === 0) {
      return jsonResp({ success: false, error: 'No target post IDs provided' }, corsHeaders, 400);
    }
    const allPosts = await getAllD1Posts(env.DB);
    const idSet = new Set(targetIds);
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const p of allPosts) {
      if (!p || (!idSet.has(String(p.id)) && (!p.slug || !idSet.has(String(p.slug))))) continue;
      if (permanent) {
        await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('posts', p.id).run();
        invalidateWorkerPostsCache();
      } else {
        await saveD1Post(env.DB, {
          ...p,
          previousStatus: p.status && p.status !== 'deleted' ? p.status : (p.published ? 'published' : 'draft'),
          status: 'deleted',
          published: false,
          deletedAt: nowIso,
          updatedAt: nowIso,
        });
      }
      count++;
    }
    return jsonResp({ success: true, count, permanent }, corsHeaders);
  }

  if (path === '/api/admin/blog/delete-all-blogger' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const permanent = body.permanent === true;
    const explicitIds = new Set<string>(Array.isArray(body.postIds) ? body.postIds.map((x: any) => String(x)) : []);
    const allPosts = await getAllD1Posts(env.DB);
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const p of allPosts) {
      if (!p) continue;
      const shouldDelete = explicitIds.size > 0 ? explicitIds.has(String(p.id)) : isGenuineBloggerPost(p);
      if (!shouldDelete) continue;
      if (permanent) {
        await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('posts', p.id).run();
        invalidateWorkerPostsCache();
      } else {
        await saveD1Post(env.DB, {
          ...p,
          previousStatus: p.status && p.status !== 'deleted' ? p.status : (p.published ? 'published' : 'draft'),
          status: 'deleted',
          published: false,
          deletedAt: nowIso,
          updatedAt: nowIso,
        });
      }
      count++;
    }
    return jsonResp({ success: true, count, permanent }, corsHeaders);
  }

  // ===========================================================================
  // 1. CATEGORY MANAGEMENT CRUD + REASSIGNMENT
  // ===========================================================================
  if (path === '/api/blog/categories' || path === '/api/admin/blog/categories') {
    await ensureAutomationTables(env.DB);
    const categories = await seedDefaultCategoriesIfEmpty(env.DB);

    if (method === 'GET') {
      const posts = await getAllD1Posts(env.DB);
      const countMap = new Map<string, number>();
      for (const p of posts) {
        if (p.status === 'deleted') continue;
        const cat = String(p.category || 'Uncategorized').trim().toLowerCase();
        countMap.set(cat, (countMap.get(cat) || 0) + 1);
      }
      const enriched = categories.map((c) => ({
        ...c,
        postCount: countMap.get(c.name.toLowerCase()) || 0,
      }));
      return jsonResp({ success: true, categories: enriched }, corsHeaders);
    }

    if (method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const name = String(body.name || '').trim();
      if (!name) return jsonResp({ success: false, error: 'Category name is required' }, corsHeaders, 400);
      const slug = getCategorySlug(body.slug || name);
      const id = body.id || `cat_${slug}_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const keywords = Array.isArray(body.keywords)
        ? body.keywords.map((k: any) => String(k).trim()).filter(Boolean)
        : String(body.keywords || '').split(',').map((s) => s.trim()).filter(Boolean);

      await env.DB.prepare(`
        INSERT INTO blog_categories (id, name, slug, description, keywords, color, is_default, post_count, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
          description = excluded.description,
          keywords = excluded.keywords,
          color = excluded.color,
          updated_at = excluded.updated_at
      `).bind(
        id,
        name,
        slug,
        String(body.description || '').trim(),
        JSON.stringify(keywords),
        String(body.color || 'indigo'),
        0,
        0,
        nowIso,
        nowIso
      ).run();

      const updatedCats = await seedDefaultCategoriesIfEmpty(env.DB);
      return jsonResp({ success: true, categories: updatedCats }, corsHeaders);
    }
  }

  if (path.startsWith('/api/admin/blog/categories/') || path.startsWith('/api/blog/categories/')) {
    await ensureAutomationTables(env.DB);
    const id = decodeURIComponent(path.split('/').pop() || '');
    if (method === 'PUT') {
      const body: any = await request.json().catch(() => ({}));
      const name = String(body.name || '').trim();
      if (!name) return jsonResp({ success: false, error: 'Category name required' }, corsHeaders, 400);
      const slug = getCategorySlug(body.slug || name);
      const nowIso = new Date().toISOString();
      const keywords = Array.isArray(body.keywords)
        ? body.keywords
        : String(body.keywords || '').split(',').map((s) => s.trim()).filter(Boolean);

      const existingRow = await env.DB.prepare('SELECT name FROM blog_categories WHERE id = ?').bind(id).first();
      await env.DB.prepare(`
        UPDATE blog_categories SET name = ?, slug = ?, description = ?, keywords = ?, color = ?, updated_at = ?
        WHERE id = ?
      `).bind(name, slug, String(body.description || ''), JSON.stringify(keywords), String(body.color || 'indigo'), nowIso, id).run();

      // Cascade rename to existing posts if requested or name changed
      if (existingRow?.name && existingRow.name !== name) {
        const posts = await getAllD1Posts(env.DB);
        for (const p of posts) {
          if (String(p.category || '').toLowerCase() === String(existingRow.name).toLowerCase()) {
            await saveD1Post(env.DB, { ...p, category: name, updatedAt: nowIso });
          }
        }
      }
      const updatedCats = await seedDefaultCategoriesIfEmpty(env.DB);
      return jsonResp({ success: true, categories: updatedCats }, corsHeaders);
    }

    if (method === 'DELETE') {
      const reassignTo = url.searchParams.get('reassignTo') || 'General News';
      const existingRow = await env.DB.prepare('SELECT name FROM blog_categories WHERE id = ?').bind(id).first();
      await env.DB.prepare('DELETE FROM blog_categories WHERE id = ?').bind(id).run();
      if (existingRow?.name) {
        const posts = await getAllD1Posts(env.DB);
        for (const p of posts) {
          if (String(p.category || '').toLowerCase() === String(existingRow.name).toLowerCase()) {
            await saveD1Post(env.DB, { ...p, category: reassignTo, updatedAt: new Date().toISOString() });
          }
        }
      }
      const updatedCats = await seedDefaultCategoriesIfEmpty(env.DB);
      return jsonResp({ success: true, categories: updatedCats }, corsHeaders);
    }
  }

  if (path === '/api/admin/blog/posts/reassign-category' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const postIds: string[] = Array.isArray(body.postIds) ? body.postIds : body.postId ? [body.postId] : [];
    const category = String(body.category || '').trim();
    if (postIds.length === 0 || !category) {
      return jsonResp({ success: false, error: 'postIds and category are required' }, corsHeaders, 400);
    }
    const posts = await getAllD1Posts(env.DB);
    const idSet = new Set(postIds);
    let updatedCount = 0;
    const nowIso = new Date().toISOString();
    for (const p of posts) {
      if (idSet.has(p.id) || idSet.has(p.slug)) {
        await saveD1Post(env.DB, { ...p, category, updatedAt: nowIso });
        updatedCount++;
      }
    }
    return jsonResp({ success: true, updatedCount, category }, corsHeaders);
  }

  if (path === '/api/admin/blog/classify-category' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const cats = await seedDefaultCategoriesIfEmpty(env.DB);
    const result = classifyArticleCategory(body.title || '', body.content || '', body.explicitCategory, cats);
    return jsonResp({ success: true, ...result }, corsHeaders);
  }

  // ===========================================================================
  // 2. AI BLOG GENERATOR & DRAFT REVIEW / PUBLISH WORKFLOW
  // ===========================================================================
  if (path === '/api/admin/blog/generate-single' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const rawTopic = String(body.topic || body.customTitle || '').trim();
    const settings: Partial<GenerationJobSettings> = {
      count: 1,
      category: body.category || 'auto',
      autoDetectCategory: body.autoDetectCategory !== false,
      language: body.language || 'English',
      length: body.length || 'medium',
      wordCountTarget: body.wordCountTarget,
      style: body.style || 'journalistic',
      targetAudience: body.targetAudience || 'General readers, families, professionals, and community members',
      seoLevel: body.seoLevel || 'advanced',
      customInstruction: body.customInstruction,
      saveAsDraft: body.saveAsDraft !== false,
      strictCustomTopic: Boolean(body.strictCustomTopic || rawTopic),
      scheduledAt: body.scheduledAt || undefined,
    };
    const topic = rawTopic || generateTopicPoolForSettings(1, settings)[0];
    const posts = await getAllD1Posts(env.DB);
    const categories = await seedDefaultCategoriesIfEmpty(env.DB);
    const post = await generateOneDraftInWorker(topic, settings, env, posts, categories);
    return jsonResp({ success: true, post, draft: post.status === 'draft' }, corsHeaders);
  }

  if (path === '/api/admin/blog/jobs/start' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const count = Math.max(1, Math.min(100, Number(body.count) || 1));
    const settings: GenerationJobSettings = {
      count,
      category: body.category || 'auto',
      autoDetectCategory: body.autoDetectCategory !== false,
      language: body.language || 'English',
      length: body.length || 'medium',
      wordCountTarget: body.wordCountTarget,
      style: body.style || 'journalistic',
      targetAudience: body.targetAudience || 'General readers, tech professionals, and business owners',
      seoLevel: body.seoLevel || 'advanced',
      topics: Array.isArray(body.topics) ? body.topics : undefined,
      customInstruction: body.customInstruction,
      saveAsDraft: body.saveAsDraft !== false,
    };
    const categories = await seedDefaultCategoriesIfEmpty(env.DB);
    const topicPool = generateTopicPoolForSettings(count, settings, categories);
    const nowIso = new Date().toISOString();
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const job: GenerationJob = {
      jobId,
      status: 'running',
      total: topicPool.length,
      completed: 0,
      failed: 0,
      retrying: 0,
      skipped: 0,
      current: 1,
      currentTitle: topicPool[0] || 'Starting AI generator...',
      currentAttempt: 1,
      currentStatus: 'generating',
      startTime: nowIso,
      updatedTime: nowIso,
      createdByUid: adminAuth?.uid,
      createdByEmail: adminAuth?.actor || env.ADMIN_EMAIL || 'tonygists@gmail.com',
      createdByRole: adminAuth?.role || 'admin',
      settings,
      saveAsDraft: settings.saveAsDraft,
      items: topicPool.map((t, idx) => ({
        index: idx + 1,
        topic: t,
        status: 'pending',
        attempts: 0,
      })),
      logs: [
        {
          id: `log_init_${Date.now()}`,
          timestamp: nowIso,
          message: `Queued ${topicPool.length} articles (Draft Review Mode: ${settings.saveAsDraft !== false ? 'ON' : 'OFF'}).`,
          type: 'info',
        },
      ],
    };

    await saveD1Job(env.DB, job);
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(processWorkerGenerationJobChunk(job, env, WORKER_BATCH_CHUNK_SIZE, url.origin));
    } else {
      await processWorkerGenerationJobChunk(job, env, job.items.length, undefined);
    }
    return jsonResp({ success: true, job }, corsHeaders);
  }

  if (path === '/api/admin/blog/jobs/active' && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const res = await env.DB.prepare('SELECT data FROM blog_generation_jobs ORDER BY start_time DESC LIMIT 10').all().catch(() => ({ results: [] }));
    const rows = res?.results || [];
    let matchedJob: GenerationJob | null = null;
    for (const r of rows) {
      const candidate = r?.data ? safeJsonParse<GenerationJob | null>(r.data, null) : null;
      if (candidate && (!adminAuth || isJobAccessibleByAdmin(candidate, adminAuth))) {
        matchedJob = candidate;
        break;
      }
    }
    return jsonResp({ success: true, job: matchedJob }, corsHeaders);
  }

  if (path.startsWith('/api/admin/blog/jobs/')) {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean); // ['api','admin','blog','jobs', jobId, action?]
    const jobId = decodeURIComponent(parts[4] || '');
    const action = parts[5] || '';
    const row = await env.DB.prepare('SELECT data FROM blog_generation_jobs WHERE job_id = ?').bind(jobId).first().catch(() => null);
    const job = row?.data ? safeJsonParse<GenerationJob | null>(row.data, null) : null;
    if (!job) return jsonResp({ success: false, error: 'Job not found' }, corsHeaders, 404);

    if (adminAuth && !isJobAccessibleByAdmin(job, adminAuth)) {
      return jsonResp(
        {
          success: false,
          error: 'Forbidden: you do not have permission to manage another administrator job.',
          code: 'JOB_OWNERSHIP_REQUIRED',
        },
        corsHeaders,
        403
      );
    }

    if (!action && method === 'GET') {
      return jsonResp({ success: true, job }, corsHeaders);
    }
    if (action === 'cancel' && method === 'POST') {
      job.status = 'cancelled';
      job.currentStatus = 'idle';
      job.updatedTime = new Date().toISOString();
      job.logs.push({ id: `log_cancel_${Date.now()}`, timestamp: job.updatedTime, message: 'Cancelled by administrator.', type: 'warn' });
      await saveD1Job(env.DB, job);
      return jsonResp({ success: true, job }, corsHeaders);
    }
    if (action === 'continue' && method === 'POST') {
      if (job.status !== 'running') {
        return jsonResp({ success: true, job, skipped: true }, corsHeaders);
      }
      if (
        adminAuth?.authMethod === 'internal_continuation' &&
        job.createdByEmail &&
        resolveAdminRoleForEmail(job.createdByEmail, env.ADMIN_EMAIL) === 'user' &&
        job.createdByRole !== 'super_admin' &&
        job.createdByRole !== 'admin'
      ) {
        return jsonResp(
          { success: false, error: 'Job owner is no longer an authorized administrator.', code: 'AUTH_NOT_ALLOWLISTED' },
          corsHeaders,
          403
        );
      }
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(processWorkerGenerationJobChunk(job, env, WORKER_BATCH_CHUNK_SIZE, url.origin));
      } else {
        await processWorkerGenerationJobChunk(job, env, WORKER_BATCH_CHUNK_SIZE, undefined);
      }
      return jsonResp({ success: true, job }, corsHeaders);
    }
    if ((action === 'resume' || action === 'retry-failed') && method === 'POST') {
      job.items.forEach((it) => {
        if (it.status === 'failed' || it.status === 'cancelled' || it.status === 'generating' || it.status === 'retrying') {
          it.status = 'pending';
        }
      });
      job.status = 'running';
      job.failed = 0;
      job.updatedTime = new Date().toISOString();
      await saveD1Job(env.DB, job);
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(processWorkerGenerationJobChunk(job, env, WORKER_BATCH_CHUNK_SIZE, url.origin));
      } else {
        await processWorkerGenerationJobChunk(job, env, job.items.length, undefined);
      }
      return jsonResp({ success: true, job }, corsHeaders);
    }
  }

  if (path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/publish$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const targetId = decodeURIComponent(parts[4] || '');
    const body: any = await request.json().catch(() => ({}));
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Post not found' }, corsHeaders, 404);
    const existing = safeJsonParse<any>(row.data, {});
    const allPosts = await getAllD1Posts(env.DB);
    const nextTitle = String(body.title || existing.title || 'Untitled Article').trim();
    const requestedSlug = String(body.slug || existing.slug || '').trim();
    const uniqueSlug = ensureUniqueWorkerSlug(requestedSlug, nextTitle, allPosts, targetId);
    const nowIso = new Date().toISOString();
    const publishedAtValue = existing.status === 'scheduled'
      ? (body.publishedAt || nowIso)
      : (existing.publishedAt || nowIso);
    const updated = enrichPostWithCanonicalUrls({
      ...existing,
      ...body,
      id: targetId,
      title: nextTitle,
      slug: uniqueSlug,
      status: 'published',
      published: true,
      scheduledAt: '',
      publishedAt: publishedAtValue,
      updatedAt: nowIso,
    }, TONYGISTS_PUBLIC_ORIGIN);
    await saveD1Post(env.DB, updated);
    return jsonResp({ success: true, post: updated, publicUrl: updated.publicUrl }, corsHeaders);
  }

  if (path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/unpublish$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const targetId = decodeURIComponent(parts[4] || '');
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Post not found' }, corsHeaders, 404);
    const existing = safeJsonParse<any>(row.data, {});
    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      id: targetId,
      status: 'unpublished',
      published: false,
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, updated);
    return jsonResp({ success: true, post: updated }, corsHeaders);
  }

  if (path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/cancel-schedule$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const targetId = decodeURIComponent(parts[4] || '');
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Post not found' }, corsHeaders, 404);
    const existing = safeJsonParse<any>(row.data, {});
    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      id: targetId,
      status: 'draft',
      published: false,
      scheduledAt: '',
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, updated);
    return jsonResp({ success: true, post: updated }, corsHeaders);
  }

  if (path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/restore$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const targetId = decodeURIComponent(parts[4] || '');
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Post not found in trash' }, corsHeaders, 404);
    const existing = safeJsonParse<any>(row.data, {});
    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      id: targetId,
      status: existing.previousStatus && existing.previousStatus !== 'deleted' ? existing.previousStatus : 'draft',
      published: existing.previousStatus === 'published',
      deletedAt: '',
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, updated);
    return jsonResp({ success: true, post: updated }, corsHeaders);
  }

  if (
    (path.match(/^\/api\/admin\/blog\/posts\/[^/]+$/) && method === 'DELETE') ||
    (path === '/api/blog/delete-post' && method === 'POST')
  ) {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const parts = path.split('/').filter(Boolean);
    const rawTarget = path === '/api/blog/delete-post'
      ? String(body?.id || body?.postId || '').trim()
      : decodeURIComponent(parts[4] || '').trim();
    if (!rawTarget) {
      return jsonResp({ success: false, error: 'Post ID is required' }, corsHeaders, 400);
    }
    const permanent = body?.permanent === true;
    const row = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ? AND id = ?').bind('posts', rawTarget).first().catch(() => null);
    let targetId = rawTarget;
    let existing: any = row?.data ? safeJsonParse<any>(row.data, {}) : null;

    if (!existing) {
      // Fallback lookup by exact id/slug field match only (never touch unrelated posts)
      const allPosts = await getAllD1Posts(env.DB);
      const exact = allPosts.find((p) => p && (p.id === rawTarget || p.slug === rawTarget));
      if (exact?.id) {
        targetId = exact.id;
        existing = exact;
      }
    }

    if (!existing) {
      return jsonResp({ success: false, error: 'Post not found' }, corsHeaders, 404);
    }

    if (permanent) {
      await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).run();
      invalidateWorkerPostsCache();
      return jsonResp({ success: true, id: targetId, deleted: true, permanent: true }, corsHeaders);
    }

    const nowIso = new Date().toISOString();
    const trashed = {
      ...existing,
      id: targetId,
      previousStatus: existing.status && existing.status !== 'deleted' ? existing.status : (existing.published ? 'published' : 'draft'),
      status: 'deleted',
      published: false,
      deletedAt: nowIso,
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, trashed);
    return jsonResp({ success: true, id: targetId, deleted: true, softDeleted: true, post: trashed }, corsHeaders);
  }

  if (path === '/api/blog/save-post' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    if (!body || typeof body !== 'object') {
      return jsonResp({ success: false, error: 'Invalid post payload' }, corsHeaders, 400);
    }
    const targetId = String(body.id || `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).trim();
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('posts', targetId).first().catch(() => null);
    const existing = row?.data ? safeJsonParse<any>(row.data, {}) : {};
    const allPosts = await getAllD1Posts(env.DB);
    const nowIso = new Date().toISOString();
    const cleanTitle = String(body.title || existing.title || 'Untitled Article').trim();
    const rawSlug = String(body.slug || existing.slug || '').trim();
    const cleanSlug = ensureUniqueWorkerSlug(rawSlug, cleanTitle, allPosts, targetId);
    const status = String(body.status || existing.status || (body.published === false ? 'draft' : 'published')).toLowerCase().trim();
    const isScheduled = status === 'scheduled';
    const rawScheduleInput = body.scheduledAt || (isScheduled ? body.publishedAt : '');
    const normalizedScheduledIso = isScheduled && rawScheduleInput
      ? (parseWatDateTimeToIso(String(rawScheduleInput)) || String(rawScheduleInput))
      : '';
    const isDueNow = isScheduled && normalizedScheduledIso && new Date(normalizedScheduledIso).getTime() <= Date.now();
    const finalStatus = isDueNow ? 'published' : status;
    const published = finalStatus === 'published';

    const saved = enrichPostWithCanonicalUrls({
      ...existing,
      ...body,
      id: targetId,
      title: cleanTitle,
      slug: cleanSlug,
      status: finalStatus,
      published,
      ...(isScheduled ? { scheduledAt: normalizedScheduledIso } : (finalStatus === 'published' ? { scheduledAt: '' } : {})),
      source: body.source || existing.source || (isGenuineBloggerPost(existing) ? 'blogger' : 'native'),
      createdAt: body.createdAt || existing.createdAt || nowIso,
      publishedAt: isScheduled && normalizedScheduledIso
        ? normalizedScheduledIso
        : (body.publishedAt || existing.publishedAt || nowIso),
      updatedAt: nowIso,
    }, TONYGISTS_PUBLIC_ORIGIN);
    await saveD1Post(env.DB, saved);
    return jsonResp({ success: true, id: targetId, slug: cleanSlug, publicUrl: saved.publicUrl, post: saved }, corsHeaders);
  }

  // ===========================================================================
  // 3. GENUINE POST VIEW TRACKING, ANALYTICS & MANUAL AUDIT LOGS
  // ===========================================================================
  if ((path.match(/^\/api\/posts\/[^/]+\/view$/) || path.match(/^\/api\/blogger\/posts\/[^/]+\/views$/)) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const rawPostId = parts[parts.length - 2] || '';
    const postIdOrSlug = decodeURIComponent(rawPostId);
    const body: any = await request.json().catch(() => ({}));

    const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'visitor';
    const cooldownKey = `${clientIp}__${postIdOrSlug}`;
    const nowMs = Date.now();
    const lastSeen = edgeViewCooldown.get(cooldownKey) || 0;

    const posts = await getAllD1Posts(env.DB);
    const matchedPost = posts.find((p) => p.id === postIdOrSlug || p.slug === postIdOrSlug);

    if (nowMs - lastSeen < VIEW_COOLDOWN_MS) {
      const current = matchedPost ? (matchedPost.viewCount ?? matchedPost.views ?? 0) : 0;
      return jsonResp({ success: true, viewCount: current, views: current, cached: true }, corsHeaders);
    }

    edgeViewCooldown.set(cooldownKey, nowMs);
    if (edgeViewCooldown.size > 4000) {
      for (const [k, ts] of edgeViewCooldown.entries()) {
        if (nowMs - ts > VIEW_COOLDOWN_MS) edgeViewCooldown.delete(k);
      }
    }

    const nowIso = new Date().toISOString();
    const viewDate = nowIso.slice(0, 10);
    const referrer = String(body.referrer || request.headers.get('referer') || 'Direct');
    const source = normalizeTrafficSource(referrer, body.trafficSource);
    const targetId = matchedPost?.id || postIdOrSlug;
    const targetSlug = matchedPost?.slug || postIdOrSlug;

    const dailyId = `${targetId}__${viewDate}`;
    try {
      await env.DB.prepare(`
        INSERT INTO post_views_daily (id, post_id, post_slug, view_date, genuine_views, direct_views, search_views, social_views, referral_views, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          genuine_views = genuine_views + 1,
          direct_views = direct_views + excluded.direct_views,
          search_views = search_views + excluded.search_views,
          social_views = social_views + excluded.social_views,
          referral_views = referral_views + excluded.referral_views,
          updated_at = excluded.updated_at
      `).bind(
        dailyId,
        targetId,
        targetSlug,
        viewDate,
        source === 'direct' ? 1 : 0,
        source === 'search' ? 1 : 0,
        source === 'social' ? 1 : 0,
        source === 'referral' ? 1 : 0,
        nowIso
      ).run();

      await env.DB.prepare(`
        INSERT INTO post_view_events (id, post_id, post_slug, visitor_hash, referrer, traffic_source, viewed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(
        `ve_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        targetId,
        targetSlug,
        clientIp.slice(0, 32),
        referrer.slice(0, 200),
        source,
        nowIso
      ).run();
    } catch (e) {
      console.warn('[Worker View Telemetry Notice]:', e);
    }

    let updatedDisplay = 1;
    if (matchedPost) {
      const prevDisplay = Number(matchedPost.viewCount ?? matchedPost.views ?? 0);
      const prevGenuine = Number(matchedPost.genuineViews ?? 0);
      updatedDisplay = Math.min(MAX_ALLOWED_VIEWS, prevDisplay + 1);
      const updatedSources = {
        direct: Number(matchedPost.trafficSources?.direct || 0) + (source === 'direct' ? 1 : 0),
        search: Number(matchedPost.trafficSources?.search || 0) + (source === 'search' ? 1 : 0),
        social: Number(matchedPost.trafficSources?.social || 0) + (source === 'social' ? 1 : 0),
        referral: Number(matchedPost.trafficSources?.referral || 0) + (source === 'referral' ? 1 : 0),
      };
      await saveD1Post(env.DB, {
        ...matchedPost,
        viewCount: updatedDisplay,
        views: updatedDisplay,
        genuineViews: prevGenuine + 1,
        viewsToday: (Number(matchedPost.viewsToday || 0)) + 1,
        dailyViews: (Number(matchedPost.dailyViews || 0)) + 1,
        lastViewedAt: nowIso,
        trafficSources: updatedSources,
      });
    }

    return jsonResp({ success: true, viewCount: updatedDisplay, views: updatedDisplay, trafficSource: source }, corsHeaders);
  }

  if (path === '/api/admin/analytics/views' && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const posts = await getAllD1Posts(env.DB);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgoStr = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const monthAgoStr = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

    const dailyRes = await env.DB.prepare('SELECT * FROM post_views_daily WHERE view_date >= ? ORDER BY view_date DESC').bind(monthAgoStr).all().catch(() => ({ results: [] }));
    const allTimeRows = await env.DB.prepare('SELECT post_id, SUM(genuine_views) as g_sum, SUM(direct_views) as d_sum, SUM(search_views) as s_sum, SUM(social_views) as soc_sum, SUM(referral_views) as r_sum FROM post_views_daily GROUP BY post_id').all().catch(() => ({ results: [] }));
    const auditRes = await env.DB.prepare('SELECT * FROM view_audit_logs ORDER BY created_at DESC LIMIT 100').all().catch(() => ({ results: [] }));

    const allTimeByPost = new Map<string, any>();
    for (const r of allTimeRows?.results || []) {
      allTimeByPost.set(r.post_id, r);
    }

    let dailyTotal = 0;
    let weeklyTotal = 0;
    let monthlyTotal = 0;
    let allTimeTotal = 0;
    const sources = { direct: 0, search: 0, social: 0, referral: 0 };
    const trendMap = new Map<string, { date: string; genuineViews: number; direct: number; search: number; social: number; referral: number }>();
    const perPostWindow = new Map<string, { daily: number; weekly: number; monthly: number }>();

    for (const row of dailyRes?.results || []) {
      const g = Number(row.genuine_views || 0);
      const d = Number(row.direct_views || 0);
      const s = Number(row.search_views || 0);
      const soc = Number(row.social_views || 0);
      const ref = Number(row.referral_views || 0);
      const vDate = String(row.view_date);

      monthlyTotal += g;
      if (vDate >= weekAgoStr) weeklyTotal += g;
      if (vDate === todayStr) dailyTotal += g;

      const cur = perPostWindow.get(row.post_id) || { daily: 0, weekly: 0, monthly: 0 };
      cur.monthly += g;
      if (vDate >= weekAgoStr) cur.weekly += g;
      if (vDate === todayStr) cur.daily += g;
      perPostWindow.set(row.post_id, cur);

      const t = trendMap.get(vDate) || { date: vDate, genuineViews: 0, direct: 0, search: 0, social: 0, referral: 0 };
      t.genuineViews += g;
      t.direct += d;
      t.search += s;
      t.social += soc;
      t.referral += ref;
      trendMap.set(vDate, t);
    }

    for (const r of allTimeRows?.results || []) {
      allTimeTotal += Number(r.g_sum || 0);
      sources.direct += Number(r.d_sum || 0);
      sources.search += Number(r.s_sum || 0);
      sources.social += Number(r.soc_sum || 0);
      sources.referral += Number(r.r_sum || 0);
    }

    const topViewedPosts = posts
      .map((p) => {
        const agg = allTimeByPost.get(p.id);
        const win = perPostWindow.get(p.id) || { daily: 0, weekly: 0, monthly: 0 };
        const genuine = Number(agg?.g_sum ?? p.genuineViews ?? 0);
        const displayed = Number(p.viewCount ?? p.views ?? 0);
        return {
          postId: p.id,
          postSlug: p.slug || p.id,
          title: p.title || 'Untitled',
          category: p.category || 'Uncategorized',
          genuineViews: genuine,
          dailyViews: win.daily,
          weeklyViews: win.weekly,
          monthlyViews: win.monthly,
          displayedViews: displayed,
          isManuallyAdjusted: Boolean(p.isManuallyAdjusted),
          manualAdjustment: p.manualAdjustment,
          trafficSources: {
            direct: Number(agg?.d_sum ?? p.trafficSources?.direct ?? 0),
            search: Number(agg?.s_sum ?? p.trafficSources?.search ?? 0),
            social: Number(agg?.soc_sum ?? p.trafficSources?.social ?? 0),
            referral: Number(agg?.r_sum ?? p.trafficSources?.referral ?? 0),
          },
        };
      })
      .sort((a, b) => (b.genuineViews || b.displayedViews) - (a.genuineViews || a.displayedViews))
      .slice(0, 25);

    const auditLogs = (auditRes?.results || []).map((l: any) => ({
      id: l.id,
      postId: l.post_id,
      postTitle: l.post_title,
      previousViews: Number(l.previous_views || 0),
      newViews: Number(l.new_views || 0),
      genuineViews: Number(l.genuine_views || 0),
      reason: l.reason,
      adminEmail: l.admin_email,
      actionType: l.action_type,
      createdAt: l.created_at,
    }));

    return jsonResp({
      success: true,
      analytics: {
        totalGenuineViews: allTimeTotal,
        dailyViews: dailyTotal,
        weeklyViews: weeklyTotal,
        monthlyViews: monthlyTotal,
        allTimeViews: allTimeTotal,
        trafficSources: sources,
        topViewedPosts,
        dailyTrend: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        auditLogs,
      },
    }, corsHeaders);
  }

  if (
    (path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/set-views$/) ||
      path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/correct-views$/) ||
      path.match(/^\/api\/admin\/blog\/posts\/[^/]+\/reset-views$/)) &&
    method === 'POST'
  ) {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const postId = decodeURIComponent(parts[4] || '');
    const isReset = path.endsWith('/reset-views');
    const body: any = await request.json().catch(() => ({}));
    const posts = await getAllD1Posts(env.DB);
    const matched = posts.find((p) => p.id === postId || p.slug === postId);

    const genuineRow = await env.DB.prepare('SELECT SUM(genuine_views) as g FROM post_views_daily WHERE post_id = ?').bind(matched?.id || postId).first().catch(() => null);
    const genuineViews = Number(genuineRow?.g ?? matched?.genuineViews ?? 0);
    const previousViews = Number(matched?.viewCount ?? matched?.views ?? 0);

    const newViews = isReset
      ? genuineViews
      : Math.min(MAX_ALLOWED_VIEWS, Math.max(0, Math.floor(Number(body.viewCount ?? 0))));
    const reason = String(body.reason || (isReset ? 'Reset displayed count to verified genuine analytics baseline' : 'Verified historical analytics correction')).trim();
    const adminEmail = String(adminAuth?.actor || env.ADMIN_EMAIL || 'tonygists@gmail.com');
    const nowIso = new Date().toISOString();

    if (matched) {
      await saveD1Post(env.DB, {
        ...matched,
        viewCount: newViews,
        views: newViews,
        genuineViews,
        manualAdjustment: isReset ? 0 : newViews - genuineViews,
        isManuallyAdjusted: !isReset && newViews !== genuineViews,
        viewAdjustmentReason: reason,
        updatedAt: nowIso,
      });
    }

    const logId = `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await env.DB.prepare(`
      INSERT INTO view_audit_logs (id, post_id, post_title, previous_views, new_views, genuine_views, reason, admin_email, action_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      logId,
      matched?.id || postId,
      matched?.title || postId,
      previousViews,
      newViews,
      genuineViews,
      reason,
      adminEmail,
      isReset ? 'reset_to_genuine' : 'correction',
      nowIso
    ).run();

    return jsonResp({ success: true, id: postId, viewCount: newViews, genuineViews, isManuallyAdjusted: !isReset && newViews !== genuineViews }, corsHeaders);
  }

  // ===========================================================================
  // 4. AUTOMATIC COMMENT MODERATION, PERSONA MANAGEMENT & DISCUSSION STARTERS
  // ===========================================================================
  async function getWorkerEditorialPersonas(): Promise<EditorialPersona[]> {
    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
      .bind('editorial_personas', 'pool')
      .first()
      .catch(() => null);
    if (row?.data) {
      const parsed = safeJsonParse<EditorialPersona[] | null>(row.data, null);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sanitizePersonaPool(parsed);
      }
    }
    return sanitizePersonaPool(DEFAULT_EDITORIAL_PERSONAS);
  }

  async function saveWorkerEditorialPersonas(personas: EditorialPersona[]): Promise<EditorialPersona[]> {
    const sanitized = sanitizePersonaPool(personas);
    const nowIso = new Date().toISOString();
    await env.DB.prepare(`
      INSERT INTO documents (collection, id, data, updated_at)
      VALUES ('editorial_personas', 'pool', ?, ?)
      ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).bind(JSON.stringify(sanitized), nowIso).run();
    return sanitized;
  }

  if (path === '/api/comments/personas' && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const personas = await getWorkerEditorialPersonas();
    return jsonResp({ success: true, personas }, corsHeaders);
  }

  if (path === '/api/admin/comments/personas') {
    await ensureAutomationTables(env.DB);
    if (method === 'GET') {
      const personas = await getWorkerEditorialPersonas();
      return jsonResp({ success: true, personas }, corsHeaders);
    }
    if (method === 'PUT') {
      const body: any = await request.json().catch(() => ({}));
      const incoming = Array.isArray(body?.personas) ? body.personas : [];
      if (incoming.length === 0) {
        return jsonResp({ success: false, error: 'At least one persona is required.' }, corsHeaders, 400);
      }
      const saved = await saveWorkerEditorialPersonas(incoming);
      if (!saved.some(p => p.enabled !== false)) {
        return jsonResp({ success: false, error: 'Keep at least one persona enabled.' }, corsHeaders, 400);
      }
      return jsonResp({ success: true, personas: saved }, corsHeaders);
    }
    if (method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const displayName = String(body.displayName || '').trim();
      if (!displayName) {
        return jsonResp({ success: false, error: 'Persona display name is required.' }, corsHeaders, 400);
      }
      const current = await getWorkerEditorialPersonas();
      const nextPersona = normalizePersonaRecord({
        ...body,
        id: body.id || `persona_custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        displayName,
        isCustom: true,
        enabled: body.enabled !== false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }, current.length);
      const saved = await saveWorkerEditorialPersonas([...current, nextPersona]);
      return jsonResp({ success: true, persona: nextPersona, personas: saved }, corsHeaders);
    }
  }

  if (path === '/api/admin/comments/personas/reset' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const saved = await saveWorkerEditorialPersonas(DEFAULT_EDITORIAL_PERSONAS);
    return jsonResp({ success: true, personas: saved }, corsHeaders);
  }

  if (path.match(/^\/api\/admin\/comments\/personas\/[^/]+$/) && method === 'DELETE') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const targetId = decodeURIComponent(parts[4] || '');
    const current = await getWorkerEditorialPersonas();
    const filtered = current.filter(p => p.id !== targetId);
    if (filtered.length === 0) {
      return jsonResp({ success: false, error: 'At least one persona must remain active.' }, corsHeaders, 400);
    }
    if (!filtered.some(p => p.enabled !== false)) {
      filtered[0] = { ...filtered[0], enabled: true };
    }
    const saved = await saveWorkerEditorialPersonas(filtered);
    return jsonResp({ success: true, personas: saved }, corsHeaders);
  }

  if (path === '/api/admin/comments/settings') {
    await ensureAutomationTables(env.DB);
    await env.DB.prepare('ALTER TABLE comment_moderation_rules ADD COLUMN auto_generate_starters INTEGER NOT NULL DEFAULT 1').run().catch(() => {});
    await env.DB.prepare('ALTER TABLE comment_moderation_rules ADD COLUMN starters_per_post INTEGER NOT NULL DEFAULT 3').run().catch(() => {});
    const personas = await getWorkerEditorialPersonas();
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
      const settings: CommentModerationSettings = row
        ? {
            id: row.id,
            autoApproveClean: Boolean(row.auto_approve_clean),
            autoHideSpam: Boolean(row.auto_hide_spam),
            spamScoreThreshold: Number(row.spam_score_threshold || 60),
            blockLinksThreshold: Number(row.block_links_threshold || 3),
            blockedKeywords: safeJsonParse(row.blocked_keywords, DEFAULT_COMMENT_MODERATION_SETTINGS.blockedKeywords),
            requireAuth: Boolean(row.require_auth),
            autoGenerateStarters: row.auto_generate_starters === undefined ? true : Boolean(row.auto_generate_starters),
            startersPerPost: Math.max(MIN_STARTERS_PER_POST, Math.min(MAX_STARTERS_PER_POST, Number(row.starters_per_post || DEFAULT_STARTERS_PER_POST))),
            personas,
            updatedAt: row.updated_at,
          }
        : { ...DEFAULT_COMMENT_MODERATION_SETTINGS, personas };
      return jsonResp({ success: true, settings }, corsHeaders);
    }

    if (method === 'PUT') {
      const body: any = await request.json().catch(() => ({}));
      const nowIso = new Date().toISOString();
      const keywords = Array.isArray(body.blockedKeywords)
        ? body.blockedKeywords
        : String(body.blockedKeywords || '').split(',').map((s: string) => s.trim()).filter(Boolean);
      const nextPersonas = Array.isArray(body.personas) && body.personas.length > 0
        ? await saveWorkerEditorialPersonas(body.personas)
        : personas;
      const autoGen = body.autoGenerateStarters === false ? 0 : 1;
      const startersPerPost = Math.max(
        MIN_STARTERS_PER_POST,
        Math.min(MAX_STARTERS_PER_POST, Number(body.startersPerPost || DEFAULT_STARTERS_PER_POST))
      );
      await env.DB.prepare(`
        INSERT INTO comment_moderation_rules (id, auto_approve_clean, auto_hide_spam, spam_score_threshold, block_links_threshold, blocked_keywords, require_auth, auto_generate_starters, starters_per_post, updated_at)
        VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          auto_approve_clean = excluded.auto_approve_clean,
          auto_hide_spam = excluded.auto_hide_spam,
          spam_score_threshold = excluded.spam_score_threshold,
          block_links_threshold = excluded.block_links_threshold,
          blocked_keywords = excluded.blocked_keywords,
          require_auth = excluded.require_auth,
          auto_generate_starters = excluded.auto_generate_starters,
          starters_per_post = excluded.starters_per_post,
          updated_at = excluded.updated_at
      `).bind(
        body.autoApproveClean === false ? 0 : 1,
        body.autoHideSpam === false ? 0 : 1,
        Number(body.spamScoreThreshold || 60),
        Number(body.blockLinksThreshold || 3),
        JSON.stringify(keywords),
        body.requireAuth === false ? 0 : 1,
        autoGen,
        startersPerPost,
        nowIso
      ).run();
      return jsonResp({
        success: true,
        settings: {
          ...DEFAULT_COMMENT_MODERATION_SETTINGS,
          ...body,
          id: 'default',
          blockedKeywords: keywords,
          autoGenerateStarters: Boolean(autoGen),
          startersPerPost,
          personas: nextPersonas,
          updatedAt: nowIso,
        }
      }, corsHeaders);
    }
  }

  const normalizeWorkerCommentRow = (row: any): Comment | null => {
    if (!row?.data) return null;
    const parsed = safeJsonParse<Comment | null>(row.data, null);
    if (!parsed || typeof parsed !== 'object') return null;
    const resolvedId = String(parsed.id || row.id || '').trim();
    if (!resolvedId) return null;
    return {
      ...parsed,
      id: resolvedId,
    };
  };

  const loadWorkerCommentRepliesMap = async (postFilter?: { id?: string; slug?: string; bloggerId?: string }): Promise<Map<string, any[]>> => {
    const map = new Map<string, any[]>();
    try {
      const rRes = await env.DB.prepare(
        'SELECT id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at FROM comment_replies'
      ).all().catch(() => ({ results: [] }));
      for (const r of rRes?.results || []) {
        const cid = String(r.comment_id || '').trim();
        if (!cid) continue;
        if (postFilter && r.post_id && !commentBelongsToPost(postFilter, { postId: r.post_id, postSlug: r.post_id } as any)) {
          // Still allow attachment if comment_id belongs to this post's comments (merged below by comment.id)
        }
        const entry = {
          id: String(r.id || `rep_${cid}_${map.size}`),
          commentId: cid,
          postId: String(r.post_id || ''),
          authorName: String(r.author_name || 'Reader'),
          authorEmail: String(r.author_email || ''),
          isAdminReply: Boolean(r.is_admin_reply),
          isAiDrafted: Boolean(r.is_ai_drafted),
          content: String(r.content || ''),
          createdAt: String(r.created_at || r.updated_at || new Date().toISOString()),
          updatedAt: String(r.updated_at || r.created_at || new Date().toISOString()),
        };
        const arr = map.get(cid) || [];
        arr.push(entry);
        map.set(cid, arr);
      }
    } catch {}
    return map;
  };

  const syncPostCachedCommentCount = async (postId: string, postSlug: string, bloggerId?: string) => {
    try {
      const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
      const target = { id: postId, slug: postSlug, bloggerId };
      const publishedForPost = (cRes?.results || [])
        .map(normalizeWorkerCommentRow)
        .filter((c): c is Comment => Boolean(c && isCommentPublished(c) && commentBelongsToPost(target, c)));
      const exactCount = publishedForPost.length;

      const allPosts = await getAllD1Posts(env.DB);
      const matchedPost = allPosts.find((p: any) =>
        p && (p.id === postId || p.slug === postSlug || (postSlug && p.id === postSlug) || (postId && p.slug === postId))
      );
      if (matchedPost) {
        const updatedPost = {
          ...matchedPost,
          commentCount: exactCount,
          approvedCommentsCount: exactCount,
          updatedAt: new Date().toISOString(),
        };
        await saveD1Post(env.DB, updatedPost);
      }
      invalidateWorkerPostsCache();
      return exactCount;
    } catch {
      return null;
    }
  };

  // Dedicated authenticated admin endpoint returning ALL persisted comments (visitor, persona starters, pending, spam, hidden) with merged replies
  if (path === '/api/admin/comments' && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const [cRes, repliesMap] = await Promise.all([
      env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] })),
      loadWorkerCommentRepliesMap(),
    ]);
    const seenIds = new Set<string>();
    const comments: Comment[] = [];
    for (const row of cRes?.results || []) {
      const c = normalizeWorkerCommentRow(row);
      if (!c || seenIds.has(c.id)) continue;
      seenIds.add(c.id);
      const extraReplies = repliesMap.get(c.id) || [];
      comments.push({
        ...c,
        replies: mergeCommentReplies(c.replies, extraReplies),
      } as Comment);
    }
    comments.sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
    return new Response(JSON.stringify({
      success: true,
      total: comments.length,
      comments,
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        ...corsHeaders,
      },
    });
  }

  // Dedicated unauthenticated public endpoint for fetching an article's published comments & replies
  const postCommentsMatch = path.match(/^\/api\/blog\/posts\/([^/]+)\/comments$/);
  if ((path === '/api/comments' || Boolean(postCommentsMatch)) && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const slugOrIdFromPath = postCommentsMatch ? decodeURIComponent(postCommentsMatch[1] || '').trim() : '';
    const postIdParam = String(url.searchParams.get('postId') || '').trim();
    const postSlugParam = String(url.searchParams.get('postSlug') || url.searchParams.get('slug') || '').trim();
    const bloggerIdParam = String(url.searchParams.get('bloggerId') || '').trim();

    let resolvedId = postIdParam || slugOrIdFromPath;
    let resolvedSlug = postSlugParam || slugOrIdFromPath;
    let resolvedBloggerId = bloggerIdParam;

    if (!resolvedId && !resolvedSlug) {
      return jsonResp({ success: false, error: 'postId or postSlug query parameter is required.' }, corsHeaders, 400);
    }

    // Resolve full post identifiers from D1 posts if available (exact match only)
    try {
      const allPosts = await getAllD1Posts(env.DB);
      const targetLower = (resolvedSlug || resolvedId).toLowerCase();
      const matchedPost = allPosts.find((p: any) =>
        p && (
          (resolvedId && (p.id === resolvedId || p.slug === resolvedId)) ||
          (resolvedSlug && (p.slug === resolvedSlug || p.id === resolvedSlug)) ||
          (p.slug && String(p.slug).toLowerCase() === targetLower) ||
          (p.id && String(p.id).toLowerCase() === targetLower) ||
          (resolvedBloggerId && p.bloggerId && String(p.bloggerId) === resolvedBloggerId)
        )
      );
      if (matchedPost) {
        resolvedId = String(matchedPost.id || resolvedId);
        resolvedSlug = String(matchedPost.slug || resolvedSlug);
        resolvedBloggerId = String(matchedPost.bloggerId || resolvedBloggerId || '');
      }
    } catch {}

    const targetPost = { id: resolvedId, slug: resolvedSlug, bloggerId: resolvedBloggerId };
    const [cRes, repliesMap] = await Promise.all([
      env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] })),
      loadWorkerCommentRepliesMap(targetPost),
    ]);

    const seenIds = new Set<string>();
    const comments: Comment[] = [];
    for (const row of cRes?.results || []) {
      const c = normalizeWorkerCommentRow(row);
      if (!c || seenIds.has(c.id)) continue;
      if (!isCommentPublished(c)) continue;
      if (!commentBelongsToPost(targetPost, c)) continue;
      seenIds.add(c.id);
      const extraReplies = repliesMap.get(c.id) || [];
      const mergedReplies = mergeCommentReplies(c.replies, extraReplies);
      // Strip private email addresses from public comment payload for editorial/visitor privacy
      const { authorEmail: _omitEmail, ...publicComment } = c as any;
      comments.push({
        ...publicComment,
        authorEmail: '',
        replies: mergedReplies.map((rep: any) => {
          const { authorEmail: _omitRepEmail, ...pubRep } = rep || {};
          return { ...pubRep, authorEmail: '' };
        }),
      } as Comment);
    }

    comments.sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
    const realVisitorCount = comments.filter(c => isRealVisitorComment(c)).length;
    const editorialStarterCount = comments.filter(c => isEditorialComment(c)).length;
    const repliesCount = comments.reduce((sum, c) => sum + (Array.isArray(c.replies) ? c.replies.length : 0), 0);

    return new Response(JSON.stringify({
      success: true,
      postId: resolvedId,
      postSlug: resolvedSlug,
      totalCount: comments.length,
      realVisitorCount,
      editorialStarterCount,
      repliesCount,
      comments,
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        ...corsHeaders,
      },
    });
  }

  // Public idempotent endpoint to ensure a published article has community discussion starters
  if (path === '/api/comments/editorial-starters/ensure' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    await env.DB.prepare('ALTER TABLE comment_moderation_rules ADD COLUMN auto_generate_starters INTEGER NOT NULL DEFAULT 1').run().catch(() => {});
    await env.DB.prepare('ALTER TABLE comment_moderation_rules ADD COLUMN starters_per_post INTEGER NOT NULL DEFAULT 3').run().catch(() => {});
    const body: any = await request.json().catch(() => ({}));
    const post = body?.post;
    if (!post || (!post.id && !post.slug)) {
      return jsonResp({ success: false, error: 'Post data required' }, corsHeaders, 400);
    }
    const rulesRow = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
    const autoEnabled = rulesRow?.auto_generate_starters === undefined ? true : Boolean(rulesRow.auto_generate_starters);
    const configuredCount = Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(body?.count || rulesRow?.starters_per_post || DEFAULT_STARTERS_PER_POST))
    );
    if (!autoEnabled) {
      return jsonResp({ success: true, disabled: true, created: 0, upgraded: 0, publishedCount: 0, starters: [] }, corsHeaders);
    }
    const personas = await getWorkerEditorialPersonas();

    const postId = String(post.id || post.slug).trim();
    const postSlug = String(post.slug || postId).trim();
    const targetPost = { id: postId, slug: postSlug, bloggerId: post.bloggerId };
    const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const existingForPost = (cRes?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c: Comment | null): c is Comment => Boolean(c && commentBelongsToPost(targetPost, c)));
    const existingStarters = existingForPost.filter(c => isEditorialComment(c));

    if (existingStarters.length > 0) {
      const hasLegacy = existingStarters.some(c => isLegacyEditorialStarter(c));
      if (!hasLegacy) {
        const publishedCount = existingStarters.filter(c => isCommentPublished(c)).length;
        return jsonResp({ success: true, created: 0, upgraded: 0, publishedCount, verified: true, starters: existingStarters }, corsHeaders);
      }
      const replacementPool = generateEditorialDiscussionStarters(
        { ...post, id: postId, slug: postSlug },
        Math.max(configuredCount, existingStarters.length),
        { personas }
      );
      let cursor = 0;
      let upgraded = 0;
      const nowIso = new Date().toISOString();
      const updatedStarters: Comment[] = [];
      for (const c of existingStarters) {
        if (!isLegacyEditorialStarter(c)) {
          updatedStarters.push(c);
          continue;
        }
        const mapped = replacementPool[cursor % replacementPool.length];
        cursor++;
        upgraded++;
        const nextRow: Comment = {
          ...c,
          postId: c.postId || postId,
          postSlug: c.postSlug || postSlug,
          authorName: mapped.authorName,
          authorEmail: '',
          authorPhotoUrl: '',
          authorType: 'editorial',
          entryType: 'editorial_discussion_starter',
          personaId: mapped.personaId,
          avatarRef: mapped.avatarRef,
          avatarDesign: mapped.avatarDesign,
          avatarColors: mapped.avatarColors,
          isEditorialStarter: true,
          isVerifiedUser: false,
          starterTopic: c.starterTopic || mapped.starterTopic,
          status: c.status === 'hidden' || c.status === 'rejected' ? c.status : 'published',
          isApproved: c.status === 'hidden' || c.status === 'rejected' ? false : true,
          isSample: false,
          isDemo: false,
          isSpam: false,
          updatedAt: nowIso,
        };
        await env.DB.prepare('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')
          .bind(JSON.stringify(nextRow), nowIso, 'comments', c.id).run();
        updatedStarters.push(nextRow);
      }
      await syncPostCachedCommentCount(postId, postSlug, post.bloggerId);
      const publishedCount = updatedStarters.filter(c => isCommentPublished(c)).length;
      return jsonResp({ success: true, created: 0, upgraded, publishedCount, verified: true, starters: updatedStarters }, corsHeaders);
    }

    const starters = generateEditorialDiscussionStarters({ ...post, id: postId, slug: postSlug }, configuredCount, { personas });
    const nowIso = new Date().toISOString();
    for (const s of starters) {
      await env.DB.prepare(`
        INSERT INTO documents (collection, id, data, updated_at)
        VALUES ('comments', ?, ?, ?)
        ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `).bind(s.id, JSON.stringify(s), nowIso).run();
    }
    const verifyRows = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const persisted = (verifyRows?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c): c is Comment => Boolean(c && isEditorialComment(c) && commentBelongsToPost(targetPost, c)));
    const publishedCount = persisted.filter(c => isCommentPublished(c)).length;
    await syncPostCachedCommentCount(postId, postSlug, post.bloggerId);
    return jsonResp({
      success: true,
      created: persisted.length,
      upgraded: 0,
      publishedCount,
      verified: persisted.length >= starters.length,
      starters: persisted.length > 0 ? persisted : starters,
    }, corsHeaders);
  }

  // Admin endpoint to generate NEW community discussion comments (append by default) or regenerate starters for a single post
  if (path === '/api/admin/comments/editorial-starters/generate' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const post = body?.post;
    if (!post || (!post.id && !post.slug)) {
      return jsonResp({ success: false, error: 'Post data required' }, corsHeaders, 400);
    }
    const mode = body?.mode === 'regenerate' ? 'regenerate' : 'append';
    const focusTopic = String(body?.focusTopic || '').trim().slice(0, 120);
    const rulesRow = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
    const configuredCount = Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(body?.count || rulesRow?.starters_per_post || DEFAULT_STARTERS_PER_POST))
    );
    const personas = await getWorkerEditorialPersonas();
    const postId = String(post.id || post.slug).trim();
    const postSlug = String(post.slug || postId).trim();
    const targetPost = { id: postId, slug: postSlug, bloggerId: post.bloggerId };

    const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const existingForPost = (cRes?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c): c is Comment => Boolean(c && commentBelongsToPost(targetPost, c)));
    const existingEditorial = existingForPost.filter(c => isEditorialComment(c));
    const excludePersonaIds = existingEditorial.map(c => String(c.personaId || '')).filter(Boolean);
    const excludeContents = existingForPost.map(c => String(c.content || '')).filter(Boolean);
    const preservedReplies: any[] = [];

    if (mode === 'regenerate') {
      for (const c of existingEditorial) {
        if (Array.isArray(c.replies) && c.replies.length > 0) {
          preservedReplies.push(...c.replies);
        }
        await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('comments', c.id).run();
      }
    }

    const nowMs = Date.now();
    const starters = generateEditorialDiscussionStarters(
      { ...post, id: postId, slug: postSlug },
      configuredCount,
      {
        forceTimestamp: new Date(nowMs).toISOString(),
        personas,
        uniqueIds: mode === 'append',
        seedSalt: `${nowMs}_${existingEditorial.length}_${Math.random().toString(36).slice(2, 6)}`,
        excludePersonaIds,
        excludeContents,
        focusTopic: focusTopic || undefined,
      }
    );
    if (preservedReplies.length > 0 && starters.length > 0) {
      starters[0] = {
        ...starters[0],
        replies: mergeCommentReplies(starters[0].replies, preservedReplies.map(rep => ({ ...rep, commentId: starters[0].id }))),
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    const generatedIds = new Set(starters.map(s => s.id));
    for (const s of starters) {
      await env.DB.prepare(`
        INSERT INTO documents (collection, id, data, updated_at)
        VALUES ('comments', ?, ?, ?)
        ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `).bind(s.id, JSON.stringify(s), nowIso).run();
    }

    const verifyRows = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const allArticleStarters = (verifyRows?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c): c is Comment => Boolean(c && isEditorialComment(c) && commentBelongsToPost(targetPost, c)))
      .sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
    const newlyPersisted = allArticleStarters.filter(c => generatedIds.has(c.id));
    const publishedCount = newlyPersisted.filter(c => isCommentPublished(c)).length;
    const totalPublicCount = await syncPostCachedCommentCount(postId, postSlug, post.bloggerId);

    return jsonResp({
      success: true,
      mode,
      regenerated: mode === 'regenerate',
      verified: newlyPersisted.length >= starters.length,
      count: newlyPersisted.length,
      created: newlyPersisted.length,
      generated: newlyPersisted.length,
      publishedCount,
      totalPublicCount,
      starters: newlyPersisted.length > 0 ? newlyPersisted : starters,
      allArticleStarters,
    }, corsHeaders);
  }

  // Admin endpoint to regenerate editorial starters for a single post (never touches real visitor comments or real replies)
  if (path === '/api/admin/comments/editorial-starters/regenerate' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const post = body?.post;
    if (!post || (!post.id && !post.slug)) {
      return jsonResp({ success: false, error: 'Post data required' }, corsHeaders, 400);
    }
    const focusTopic = String(body?.focusTopic || '').trim().slice(0, 120);
    const rulesRow = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
    const configuredCount = Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(body?.count || rulesRow?.starters_per_post || DEFAULT_STARTERS_PER_POST))
    );
    const personas = await getWorkerEditorialPersonas();
    const postId = String(post.id || post.slug).trim();
    const postSlug = String(post.slug || postId).trim();
    const targetPost = { id: postId, slug: postSlug, bloggerId: post.bloggerId };

    const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const preservedReplies: any[] = [];
    const excludePersonaIds: string[] = [];
    const excludeContents: string[] = [];
    for (const r of cRes?.results || []) {
      const c = normalizeWorkerCommentRow(r);
      if (c && commentBelongsToPost(targetPost, c)) {
        if (c.content) excludeContents.push(String(c.content));
        if (isEditorialComment(c)) {
          if (c.personaId) excludePersonaIds.push(String(c.personaId));
          if (Array.isArray(c.replies) && c.replies.length > 0) {
            preservedReplies.push(...c.replies);
          }
          await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('comments', r.id).run();
        }
      }
    }

    const nowMs = Date.now();
    const starters = generateEditorialDiscussionStarters(
      { ...post, id: postId, slug: postSlug },
      configuredCount,
      {
        forceTimestamp: new Date(nowMs).toISOString(),
        personas,
        seedSalt: `${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        excludePersonaIds,
        excludeContents,
        focusTopic: focusTopic || undefined,
      }
    );
    if (preservedReplies.length > 0 && starters.length > 0) {
      starters[0] = {
        ...starters[0],
        replies: mergeCommentReplies(starters[0].replies, preservedReplies.map(rep => ({ ...rep, commentId: starters[0].id }))),
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    for (const s of starters) {
      await env.DB.prepare(`
        INSERT INTO documents (collection, id, data, updated_at)
        VALUES ('comments', ?, ?, ?)
        ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `).bind(s.id, JSON.stringify(s), nowIso).run();
    }

    const verifyRows = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const persisted = (verifyRows?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c): c is Comment => Boolean(c && isEditorialComment(c) && commentBelongsToPost(targetPost, c)))
      .sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
    const publishedCount = persisted.filter(c => isCommentPublished(c)).length;
    const totalPublicCount = await syncPostCachedCommentCount(postId, postSlug, post.bloggerId);

    return jsonResp({
      success: true,
      regenerated: true,
      verified: persisted.length >= starters.length,
      count: persisted.length,
      created: persisted.length,
      publishedCount,
      totalPublicCount,
      starters: persisted.length > 0 ? persisted : starters,
    }, corsHeaders);
  }

  // Admin endpoint to activate/upgrade editorial starters across all supplied published posts
  if (path === '/api/admin/comments/editorial-starters/ensure-all' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    let postsList: any[] = Array.isArray(body?.posts) ? body.posts : [];
    if (postsList.length === 0) {
      postsList = await getAllD1Posts(env.DB);
    }
    const rulesRow = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
    const configuredCount = Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(body?.count || rulesRow?.starters_per_post || DEFAULT_STARTERS_PER_POST))
    );
    const personas = await getWorkerEditorialPersonas();
    const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    const existingComments = (cRes?.results || [])
      .map(normalizeWorkerCommentRow)
      .filter((c: Comment | null): c is Comment => Boolean(c));

    let createdTotal = 0;
    let upgradedTotal = 0;
    let postsProcessed = 0;
    const nowIso = new Date().toISOString();

    for (const p of postsList) {
      if (!p || (!p.id && !p.slug) || p.isComplianceDocument || p.status === 'draft' || p.status === 'deleted') continue;
      postsProcessed++;
      const pid = String(p.id || p.slug).trim();
      const pslug = String(p.slug || pid).trim();
      const targetPost = { id: pid, slug: pslug, bloggerId: p.bloggerId };
      const existingStarters = existingComments.filter(
        c => isEditorialComment(c) && commentBelongsToPost(targetPost, c)
      );

      if (existingStarters.length > 0) {
        if (existingStarters.some(c => isLegacyEditorialStarter(c))) {
          const replacementPool = generateEditorialDiscussionStarters({ ...p, id: pid, slug: pslug }, Math.max(configuredCount, existingStarters.length), { personas });
          let cursor = 0;
          for (const c of existingStarters) {
            if (!isLegacyEditorialStarter(c)) continue;
            const mapped = replacementPool[cursor % replacementPool.length];
            cursor++;
            upgradedTotal++;
            const nextRow: Comment = {
              ...c,
              postId: c.postId || pid,
              postSlug: c.postSlug || pslug,
              authorName: mapped.authorName,
              authorEmail: '',
              authorPhotoUrl: '',
              authorType: 'editorial',
              entryType: 'editorial_discussion_starter',
              personaId: mapped.personaId,
              avatarRef: mapped.avatarRef,
              avatarDesign: mapped.avatarDesign,
              avatarColors: mapped.avatarColors,
              isEditorialStarter: true,
              isVerifiedUser: false,
              starterTopic: c.starterTopic || mapped.starterTopic,
              status: c.status === 'hidden' || c.status === 'rejected' ? c.status : 'published',
              isApproved: c.status === 'hidden' || c.status === 'rejected' ? false : true,
              isSample: false,
              isDemo: false,
              isSpam: false,
              updatedAt: nowIso,
            };
            await env.DB.prepare('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')
              .bind(JSON.stringify(nextRow), nowIso, 'comments', c.id).run();
          }
        }
        continue;
      }

      const starters = generateEditorialDiscussionStarters({ ...p, id: pid, slug: pslug }, configuredCount, { personas });
      for (const s of starters) {
        await env.DB.prepare(`
          INSERT INTO documents (collection, id, data, updated_at)
          VALUES ('comments', ?, ?, ?)
          ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        `).bind(s.id, JSON.stringify(s), nowIso).run();
        createdTotal++;
      }
    }
    invalidateWorkerPostsCache();
    return jsonResp({
      success: true,
      postsProcessed,
      createdTotal,
      upgradedTotal,
      postsActivated: postsProcessed,
      totalCreated: createdTotal,
    }, corsHeaders);
  }

  // Public visitor/editorial threaded reply route
  if (path.match(/^\/api\/comments\/[^/]+\/reply$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const commentId = decodeURIComponent(parts[2] || '');
    const body: any = await request.json().catch(() => ({}));
    const content = String(body.content || '').trim().replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    if (!content) return jsonResp({ success: false, error: 'Reply content required' }, corsHeaders, 400);

    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('comments', commentId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Comment not found' }, corsHeaders, 404);
    const comment = safeJsonParse<Comment>(row.data, {} as Comment);
    const nowIso = new Date().toISOString();

    const authorName = String(body.authorName || 'Reader').trim().replace(/<[^>]*>/g, '').slice(0, 120);
    const reply = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      commentId,
      postId: comment.postId || body.postId || '',
      userId: String(body.userId || ''),
      authorName,
      authorEmail: String(body.authorEmail || '').slice(0, 150),
      authorPhotoUrl: String(body.authorPhotoUrl || '').slice(0, 500),
      isAdminReply: Boolean(body.isAdminReply),
      isVerifiedUser: Boolean(body.userId && body.isVerifiedUser),
      isAiDrafted: false,
      content: content.slice(0, 3000),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await env.DB.prepare(`
      INSERT INTO comment_replies (id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      reply.id,
      reply.commentId,
      reply.postId,
      reply.authorName,
      reply.authorEmail,
      reply.isAdminReply ? 1 : 0,
      0,
      reply.content,
      nowIso,
      nowIso
    ).run().catch(() => {});

    const replies = Array.isArray(comment.replies) ? [...comment.replies, reply] : [reply];
    const updatedComment = { ...comment, replies, isReadByAdmin: false, updatedAt: nowIso };
    await env.DB.prepare('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')
      .bind(JSON.stringify(updatedComment), nowIso, 'comments', commentId).run();

    return jsonResp({ success: true, reply, comment: updatedComment }, corsHeaders);
  }

  if (path === '/api/admin/comments/auto-moderate' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const rulesRow = await env.DB.prepare('SELECT * FROM comment_moderation_rules WHERE id = ?').bind('default').first().catch(() => null);
    const rules: CommentModerationSettings = rulesRow
      ? {
          id: 'default',
          autoApproveClean: Boolean(rulesRow.auto_approve_clean),
          autoHideSpam: Boolean(rulesRow.auto_hide_spam),
          spamScoreThreshold: Number(rulesRow.spam_score_threshold || 60),
          blockLinksThreshold: Number(rulesRow.block_links_threshold || 3),
          blockedKeywords: safeJsonParse(rulesRow.blocked_keywords, DEFAULT_COMMENT_MODERATION_SETTINGS.blockedKeywords),
          requireAuth: Boolean(rulesRow.require_auth),
        }
      : DEFAULT_COMMENT_MODERATION_SETTINGS;

    const cRes = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('comments').all().catch(() => ({ results: [] }));
    let flaggedSpam = 0;
    let autoApproved = 0;
    const nowIso = new Date().toISOString();

    for (const row of cRes?.results || []) {
      const c = safeJsonParse<Comment | null>(row.data, null);
      if (!c || c.isSample) continue;
      const analysis = analyzeCommentSpam(c.content, c.authorName, c.authorEmail, rules);
      let nextStatus = c.status || (c.isApproved ? 'published' : 'pending');
      let nextApproved = c.isApproved;
      if (analysis.isSpam && rules.autoHideSpam) {
        nextStatus = 'spam';
        nextApproved = false;
        flaggedSpam++;
      } else if (!analysis.isSpam && rules.autoApproveClean && nextStatus === 'pending') {
        nextStatus = 'published';
        nextApproved = true;
        autoApproved++;
      }
      const updated = {
        ...c,
        spamScore: analysis.spamScore,
        spamReasons: analysis.reasons,
        isSpam: analysis.isSpam,
        status: nextStatus,
        isApproved: nextApproved,
        updatedAt: nowIso,
      };
      await env.DB.prepare('INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
        .bind('comments', row.id, JSON.stringify(updated), nowIso).run();
    }

    return jsonResp({ success: true, flaggedSpam, autoApproved }, corsHeaders);
  }

  if (path === '/api/admin/comments/bulk-action' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const commentIds: string[] = Array.isArray(body.commentIds) ? body.commentIds : [];
    const action: string = String(body.action || '');
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const id of commentIds) {
      if (action === 'delete') {
        await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('comments', id).run();
        updatedCount++;
        continue;
      }
      const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('comments', id).first().catch(() => null);
      if (!row?.data) continue;
      const c = safeJsonParse<any>(row.data, null);
      if (!c) continue;
      if (action === 'approve') {
        c.isApproved = true;
        c.status = 'published';
        c.isSpam = false;
      } else if (action === 'hide') {
        c.isApproved = false;
        c.status = 'hidden';
      } else if (action === 'reject') {
        c.isApproved = false;
        c.status = 'rejected';
      } else if (action === 'spam') {
        c.isApproved = false;
        c.status = 'spam';
        c.isSpam = true;
      } else if (action === 'mark_read') {
        c.isReadByAdmin = true;
      }
      c.updatedAt = nowIso;
      await env.DB.prepare('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')
        .bind(JSON.stringify(c), nowIso, 'comments', id).run();
      updatedCount++;
    }
    return jsonResp({ success: true, updatedCount }, corsHeaders);
  }

  if (path.match(/^\/api\/admin\/comments\/[^/]+\/reply$/) && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean);
    const commentId = decodeURIComponent(parts[3] || '');
    const body: any = await request.json().catch(() => ({}));
    const content = String(body.content || '').trim();
    if (!content) return jsonResp({ success: false, error: 'Reply content required' }, corsHeaders, 400);

    const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('comments', commentId).first().catch(() => null);
    if (!row?.data) return jsonResp({ success: false, error: 'Comment not found' }, corsHeaders, 404);
    const comment = safeJsonParse<Comment>(row.data, {} as Comment);
    const nowIso = new Date().toISOString();

    const reply = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      commentId,
      postId: comment.postId || body.postId || '',
      authorName: String(body.authorName || 'Tony Odijie (Admin)'),
      authorEmail: String(adminAuth?.actor || env.ADMIN_EMAIL || 'tonygists@gmail.com'),
      isAdminReply: true,
      isAiDrafted: Boolean(body.isAiDrafted),
      content,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await env.DB.prepare(`
      INSERT INTO comment_replies (id, comment_id, post_id, author_name, author_email, is_admin_reply, is_ai_drafted, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      reply.id,
      reply.commentId,
      reply.postId,
      reply.authorName,
      reply.authorEmail,
      1,
      reply.isAiDrafted ? 1 : 0,
      reply.content,
      nowIso,
      nowIso
    ).run();

    const replies = Array.isArray(comment.replies) ? [...comment.replies, reply] : [reply];
    const updatedComment = { ...comment, replies, isReadByAdmin: true, updatedAt: nowIso };
    await env.DB.prepare('UPDATE documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?')
      .bind(JSON.stringify(updatedComment), nowIso, 'comments', commentId).run();

    return jsonResp({ success: true, reply, comment: updatedComment }, corsHeaders);
  }

  if (path === '/api/admin/comments/ai-assist' && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const mode = String(body.mode || 'suggest_reply');

    if (mode === 'generate_test_samples') {
      const postId = String(body.postId || 'sample_post');
      const postSlug = String(body.postSlug || postId);
      const postTitle = String(body.postTitle || 'TonyGists Technical Guide');
      const category = String(body.category || 'Technology');
      const count = Number(body.count || 3);
      const samples = buildLabelledSampleComments(postId, postSlug, postTitle, category, count);
      const nowIso = new Date().toISOString();
      for (const s of samples) {
        await env.DB.prepare(`
          INSERT INTO documents (collection, id, data, updated_at)
          VALUES ('comments', ?, ?, ?)
          ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        `).bind(s.id, JSON.stringify(s), nowIso).run();
      }
      return jsonResp({ success: true, samples, label: 'AI Assistant Testing Samples Only (isSample=true)' }, corsHeaders);
    }

    // Suggest an admin reply draft using AI
    const commentContent = String(body.commentContent || '').trim();
    const postTitle = String(body.postTitle || 'TonyGists Article');
    const authorName = String(body.authorName || 'Reader');
    const tone = (body.tone || 'professional') as 'helpful' | 'professional' | 'friendly';

    let suggestion = buildAiReplyDraft(commentContent, postTitle, authorName, tone);
    let provider = 'editorial-reply-template';
    const aiOut = await callEdgeAiEngine(
      `Draft a concise, polite, ${tone} administrator reply (2-3 sentences max) to a reader comment on the article "${postTitle}".\nReader (${authorName}) wrote: "${commentContent}"\nReturn ONLY JSON: {"reply":"..."}`,
      env
    );
    if (aiOut?.text) {
      const parsed = safeJsonParse<{ reply?: string }>(aiOut.text.replace(/```json|```/gi, '').trim(), {});
      if (parsed?.reply) {
        suggestion = parsed.reply.trim();
        provider = aiOut.provider;
      }
    }

    return jsonResp({ success: true, suggestedReply: suggestion, provider }, corsHeaders);
  }

  // ===========================================================================
  // 6. BLOG DUPLICATE DETECTION & CLEANER
  // ===========================================================================
  if ((path === '/api/admin/blog/detect-duplicates' || path === '/api/admin/blog/remove-duplicates') && method === 'POST') {
    await ensureAutomationTables(env.DB);
    const body: any = await request.json().catch(() => ({}));
    const posts = (await getAllD1Posts(env.DB)).filter((p) => p && p.id && p.status !== 'deleted');

    const scorePost = (p: any): number => {
      let s = Math.min(String(p.content || '').length / 50, 100);
      if (p.published === true || p.status === 'published') s += 20;
      if (p.imageUrl && !String(p.imageUrl).includes('placeholder')) s += 15;
      if (typeof p.views === 'number') s += Math.min(p.views / 10, 50);
      if (p.summary || p.excerpt) s += 10;
      return s;
    };

    const groupsMap = new Map<string, any[]>();
    for (const p of posts) {
      const tKey = getNormalizedTitleKey(p.title || '');
      const fp = getContentFingerprint(p.content || '');
      const clusterKey = tKey ? `title:${tKey}` : fp && fp.length >= 40 ? `fp:${fp}` : `id:${p.id}`;
      const list = groupsMap.get(clusterKey) || [];
      list.push(p);
      groupsMap.set(clusterKey, list);
    }

    const duplicateGroups: any[] = [];
    const duplicateIds: string[] = [];
    for (const group of groupsMap.values()) {
      if (group.length <= 1) continue;
      const sorted = [...group].sort((a, b) => scorePost(b) - scorePost(a));
      const canonical = sorted[0];
      const dupes = sorted.slice(1);
      dupes.forEach((d) => duplicateIds.push(String(d.id)));
      duplicateGroups.push({
        canonicalTitle: canonical.title,
        canonicalId: canonical.id,
        canonicalSlug: canonical.slug,
        reason: 'Matching normalized title or content fingerprint',
        duplicateCount: dupes.length,
        duplicates: dupes.map((d) => ({ id: d.id, title: d.title, slug: d.slug, category: d.category })),
      });
    }

    if (path === '/api/admin/blog/remove-duplicates' && body?.dryRun !== true) {
      const nowIso = new Date().toISOString();
      let removedCount = 0;
      for (const id of duplicateIds) {
        const existing = posts.find((p) => String(p.id) === id);
        if (existing) {
          await saveD1Post(env.DB, { ...existing, status: 'deleted', published: false, updatedAt: nowIso });
          removedCount++;
        }
      }
      return jsonResp({ success: true, removedCount, duplicateIds }, corsHeaders);
    }

    return jsonResp({
      success: true,
      totalAnalyzed: posts.length,
      uniqueCount: posts.length - duplicateIds.length,
      duplicateCount: duplicateIds.length,
      duplicateGroups,
      duplicateIds,
    }, corsHeaders);
  }

  return null;
}
