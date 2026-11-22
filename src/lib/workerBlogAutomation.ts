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
  classifyArticleCategory,
  DEFAULT_COMMENT_MODERATION_SETTINGS,
  generateTopicPoolForSettings,
  getCategorySlug,
  getDefaultBlogCategories,
  normalizeTrafficSource,
  parseAndNormalizeAiArticle,
} from './blogAutomation';
import {
  getContentFingerprint,
  getNaturalTitleVariant,
  getNormalizedTitleKey,
  getSmartCategoryFeaturedImage,
  makeArticleUniquelyDistinct,
} from './blogDeduplicationCore';
import { generateSeoSlug } from './postTitleGenerator';
import { BlogCategory, Comment, CommentModerationSettings, GenerationJob, GenerationJobSettings } from '../types';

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
}

const VIEW_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_ALLOWED_VIEWS = 1_000_000_000;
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

function jsonResp(payload: any, corsHeaders: Record<string, string>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders },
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

async function getAllD1Posts(db: any): Promise<any[]> {
  if (!db || !db.prepare) return [];
  try {
    const res = await db.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('posts').all();
    const list: any[] = [];
    for (const row of res?.results || []) {
      const parsed = safeJsonParse<any>(row.data, null);
      if (parsed) list.push({ id: row.id, ...parsed });
    }
    return list;
  } catch {
    return [];
  }
}

async function saveD1Post(db: any, post: any): Promise<void> {
  if (!db || !db.prepare || !post?.id) return;
  const nowIso = new Date().toISOString();
  await db.prepare(`
    INSERT INTO documents (collection, id, data, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).bind('posts', post.id, JSON.stringify(post), nowIso).run();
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

  const prompt = buildAiArticlePrompt(topic, settings, existingPosts.slice(0, 10).map((p) => p.title));
  const aiOutput = await callEdgeAiEngine(prompt, env);

  let article = aiOutput
    ? parseAndNormalizeAiArticle(aiOutput.text, topic, settings, existingSlugs, categories)
    : buildStructuredFallbackArticle(topic, settings, Date.now(), categories);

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

  const slug = generateSeoSlug(article.title, existingSlugs);
  const id = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const isDraft = settings.saveAsDraft !== false;

  const fullPost = {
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
    imageUrl: article.featuredImage || getSmartCategoryFeaturedImage(article.category, article.title),
    featuredImage: article.featuredImage || getSmartCategoryFeaturedImage(article.category, article.title),
    publishedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    status: isDraft ? 'draft' : 'published',
    published: !isDraft,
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
  };

  await saveD1Post(env.DB, fullPost);
  existingPosts.unshift(fullPost);
  return fullPost;
}

async function runWorkerGenerationJob(job: GenerationJob, env: WorkerAutomationEnv): Promise<void> {
  if (!env.DB) return;
  const existingPosts = await getAllD1Posts(env.DB);
  const categories = await seedDefaultCategoriesIfEmpty(env.DB);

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

    job.current = item.index;
    job.currentTitle = item.topic;
    job.currentStatus = 'generating';
    item.status = 'generating';
    item.attempts = (item.attempts || 0) + 1;
    item.lastAttemptAt = new Date().toISOString();
    await saveD1Job(env.DB, job);

    try {
      const savedPost = await generateOneDraftInWorker(item.topic, job.settings || { count: job.total, saveAsDraft: true }, env, existingPosts, categories);
      item.status = 'completed';
      item.postId = savedPost.id;
      item.postTitle = savedPost.title;
      item.postSlug = savedPost.slug;
      (item as any).category = savedPost.category;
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
    job.updatedTime = new Date().toISOString();
    await saveD1Job(env.DB, job);
  }

  if (job.status === 'running') {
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
  // Publish any scheduled posts whose publishedAt has passed
  try {
    const posts = await getAllD1Posts(env.DB);
    const nowMs = Date.now();
    for (const p of posts) {
      if (p.status === 'scheduled' && p.publishedAt) {
        const pubMs = new Date(p.publishedAt).getTime();
        if (!isNaN(pubMs) && pubMs <= nowMs) {
          const updated = { ...p, status: 'published', published: true, updatedAt: new Date().toISOString() };
          await saveD1Post(env.DB, updated);
        }
      }
    }
  } catch (e) {
    console.warn('[Cron Maintenance Notice]:', e);
  }
}

export async function handleWorkerBlogAutomationRoutes(
  request: Request,
  env: WorkerAutomationEnv,
  corsHeaders: Record<string, string>,
  ctx?: { waitUntil?: (p: Promise<any>) => void }
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (!env.DB || !env.DB.prepare) {
    return null;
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
    const settings: Partial<GenerationJobSettings> = {
      count: 1,
      category: body.category || 'auto',
      autoDetectCategory: body.autoDetectCategory !== false,
      language: body.language || 'English',
      length: body.length || 'medium',
      wordCountTarget: body.wordCountTarget,
      style: body.style || 'journalistic',
      targetAudience: body.targetAudience || 'General readers, tech professionals, and business owners',
      seoLevel: body.seoLevel || 'advanced',
      customInstruction: body.customInstruction,
      saveAsDraft: body.saveAsDraft !== false,
    };
    const topic = body.topic || generateTopicPoolForSettings(1, settings)[0];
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
      ctx.waitUntil(runWorkerGenerationJob(job, env));
    } else {
      // Fallback inline processing for smaller batches when waitUntil is absent
      await runWorkerGenerationJob(job, env);
    }
    return jsonResp({ success: true, job }, corsHeaders);
  }

  if (path === '/api/admin/blog/jobs/active' && method === 'GET') {
    await ensureAutomationTables(env.DB);
    const res = await env.DB.prepare('SELECT data FROM blog_generation_jobs ORDER BY start_time DESC LIMIT 1').first().catch(() => null);
    const job = res?.data ? safeJsonParse<GenerationJob | null>(res.data, null) : null;
    return jsonResp({ success: true, job }, corsHeaders);
  }

  if (path.startsWith('/api/admin/blog/jobs/')) {
    await ensureAutomationTables(env.DB);
    const parts = path.split('/').filter(Boolean); // ['api','admin','blog','jobs', jobId, action?]
    const jobId = decodeURIComponent(parts[4] || '');
    const action = parts[5] || '';
    const row = await env.DB.prepare('SELECT data FROM blog_generation_jobs WHERE job_id = ?').bind(jobId).first().catch(() => null);
    const job = row?.data ? safeJsonParse<GenerationJob | null>(row.data, null) : null;
    if (!job) return jsonResp({ success: false, error: 'Job not found' }, corsHeaders, 404);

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
        ctx.waitUntil(runWorkerGenerationJob(job, env));
      } else {
        await runWorkerGenerationJob(job, env);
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
    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      ...body,
      id: targetId,
      status: 'published',
      published: true,
      publishedAt: existing.publishedAt || nowIso,
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, updated);
    return jsonResp({ success: true, post: updated }, corsHeaders);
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
    const nowIso = new Date().toISOString();
    const cleanTitle = String(body.title || existing.title || 'Untitled Article').trim();
    const rawSlug = String(body.slug || existing.slug || '').trim();
    const cleanSlug = rawSlug && !rawSlug.startsWith('ai_gen_') ? rawSlug : generateSeoSlug(cleanTitle);
    const status = String(body.status || existing.status || (body.published === false ? 'draft' : 'published'));
    const published = status === 'published' || (body.published === true && status !== 'draft');

    const saved = {
      ...existing,
      ...body,
      id: targetId,
      title: cleanTitle,
      slug: cleanSlug,
      status,
      published,
      createdAt: body.createdAt || existing.createdAt || nowIso,
      publishedAt: body.publishedAt || existing.publishedAt || nowIso,
      updatedAt: nowIso,
    };
    await saveD1Post(env.DB, saved);
    return jsonResp({ success: true, id: targetId, post: saved }, corsHeaders);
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
    const adminEmail = String(body.adminEmail || env.ADMIN_EMAIL || 'admin@tonygists.name.ng');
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
  // 4. AUTOMATIC COMMENT MODERATION, SPAM DETECTION, REPLIES & AI ASSISTANT
  // ===========================================================================
  if (path === '/api/admin/comments/settings') {
    await ensureAutomationTables(env.DB);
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
            updatedAt: row.updated_at,
          }
        : DEFAULT_COMMENT_MODERATION_SETTINGS;
      return jsonResp({ success: true, settings }, corsHeaders);
    }

    if (method === 'PUT') {
      const body: any = await request.json().catch(() => ({}));
      const nowIso = new Date().toISOString();
      const keywords = Array.isArray(body.blockedKeywords)
        ? body.blockedKeywords
        : String(body.blockedKeywords || '').split(',').map((s: string) => s.trim()).filter(Boolean);
      await env.DB.prepare(`
        INSERT INTO comment_moderation_rules (id, auto_approve_clean, auto_hide_spam, spam_score_threshold, block_links_threshold, blocked_keywords, require_auth, updated_at)
        VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          auto_approve_clean = excluded.auto_approve_clean,
          auto_hide_spam = excluded.auto_hide_spam,
          spam_score_threshold = excluded.spam_score_threshold,
          block_links_threshold = excluded.block_links_threshold,
          blocked_keywords = excluded.blocked_keywords,
          require_auth = excluded.require_auth,
          updated_at = excluded.updated_at
      `).bind(
        body.autoApproveClean === false ? 0 : 1,
        body.autoHideSpam === false ? 0 : 1,
        Number(body.spamScoreThreshold || 60),
        Number(body.blockLinksThreshold || 3),
        JSON.stringify(keywords),
        body.requireAuth === false ? 0 : 1,
        nowIso
      ).run();
      return jsonResp({ success: true }, corsHeaders);
    }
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
      authorEmail: String(body.authorEmail || env.ADMIN_EMAIL || 'tonygists@gmail.com'),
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
