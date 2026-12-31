import fs from 'fs';
import path from 'path';
import { generateHighQualityFallbackArticle } from './fallbackGenerator';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from './src/lib/postTitleGenerator';
import { 
  getNormalizedTitleKey, 
  getNormalizedSlugKey, 
  getContentFingerprint, 
  getSmartCategoryFeaturedImage,
  getNaturalTitleVariant,
  makeArticleUniquelyDistinct
} from './src/lib/blogDeduplication';
import {
  buildAiArticlePrompt,
  buildStructuredFallbackArticle,
  classifyArticleCategory,
  estimateReadingTime,
  parseAndNormalizeAiArticle
} from './src/lib/blogAutomation';
import { suggestFeaturedImageForTopic } from './src/lib/blogDeduplicationCore';
import { d1Database } from './src/lib/cloudflareD1';
import { GenerationJobSettings } from './src/types';

export interface GenerationJobItem {
  index: number;
  topic: string;
  status: 'pending' | 'generating' | 'retrying' | 'completed' | 'failed' | 'skipped' | 'cancelled';
  attempts: number;
  postId?: string;
  postTitle?: string;
  postSlug?: string;
  category?: string;
  error?: string;
  savedAt?: string;
  lastAttemptAt?: string;
}

export interface GenerationJobLog {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'warn' | 'error';
  itemIndex?: number;
}

export interface GenerationJob {
  jobId: string;
  status: 'idle' | 'running' | 'paused' | 'cancelled' | 'completed' | 'failed';
  total: number;
  completed: number;
  failed: number;
  retrying: number;
  skipped: number;
  current: number;
  currentTitle: string;
  currentAttempt: number;
  currentStatus?: 'generating' | 'retrying' | 'saving' | 'completed' | 'idle';
  startTime: string;
  updatedTime: string;
  endTime?: string;
  errorMessage?: string;
  settings?: GenerationJobSettings;
  saveAsDraft?: boolean;
  items: GenerationJobItem[];
  logs: GenerationJobLog[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const JOBS_FILE = path.join(DATA_DIR, 'blog_generation_jobs.json');
const BLOGGER_CACHE_FILE = path.join(DATA_DIR, 'blogger_posts_cache.json');

const MAX_ATTEMPTS_PER_POST = 3;
const GENERATION_TIMEOUT_MS = 30000;

// In-memory active jobs map
const jobsMap = new Map<string, GenerationJob>();
const activeJobAbortControllers = new Map<string, AbortController>();
let activeJobId: string | null = null;

// Ensure storage directory exists
function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (e) {
    console.warn('[Queue Storage] Could not create data dir:', e);
  }
}

// Persist jobs map to disk
function saveJobsToDisk() {
  try {
    ensureDataDir();
    const data: Record<string, GenerationJob> = {};
    for (const [id, job] of jobsMap.entries()) {
      data[id] = job;
    }
    fs.writeFileSync(JOBS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[Queue Storage] Failed to save jobs to disk:', err);
  }
}

// Load jobs from disk and sanitize stale running/retrying states
function loadJobsFromDisk() {
  try {
    ensureDataDir();
    if (fs.existsSync(JOBS_FILE)) {
      const raw = fs.readFileSync(JOBS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      for (const [id, job] of Object.entries(parsed)) {
        const castJob = job as GenerationJob;
        // Clean up stale or interrupted states
        if ((castJob.status as string) === 'running') {
          castJob.status = 'paused';
          castJob.retrying = 0;
          castJob.currentStatus = 'idle';
          castJob.logs.push({
            id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            timestamp: new Date().toISOString(),
            message: 'Server restarted. Background job paused.',
            type: 'warn'
          });
        }
        // Sanitize items stuck in retrying or generating
        if (Array.isArray(castJob.items)) {
          castJob.items.forEach(it => {
            if (it.status === 'retrying' || it.status === 'generating') {
              it.status = 'pending';
            }
          });
        }
        castJob.retrying = 0;
        jobsMap.set(id, castJob);
        if (!activeJobId && (castJob.status === 'paused' || castJob.status === 'running')) {
          activeJobId = id;
        }
      }
    }
  } catch (err) {
    console.error('[Queue Storage] Failed to load jobs from disk:', err);
  }
}

// Load existing jobs on startup
loadJobsFromDisk();

// Helper to append a structured log to a job
function addJobLog(
  job: GenerationJob,
  message: string,
  type: 'info' | 'success' | 'warn' | 'error' = 'info',
  itemIndex?: number
) {
  const log: GenerationJobLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString(),
    message,
    type,
    itemIndex
  };
  job.logs.push(log);
  if (job.logs.length > 300) {
    job.logs.splice(0, job.logs.length - 300);
  }
  job.updatedTime = new Date().toISOString();
  saveJobsToDisk();
}

// Slug Generator with collision avoidance
export function generateSeoSlug(title: string, existingSlugs?: (string | undefined)[] | Set<string>): string {
  if (!title || typeof title !== 'string') {
    title = 'article';
  }

  let slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  slug = slug.replace(/^ai[-_]gen[-_]*/, '').replace(/^-+|-+$/g, '');

  if (!slug) {
    slug = 'article';
  }

  if (existingSlugs) {
    const slugSet = Array.isArray(existingSlugs)
      ? new Set(existingSlugs.filter(Boolean) as string[])
      : existingSlugs;

    let candidate = slug;
    let counter = 2;
    while (slugSet.has(candidate)) {
      candidate = `${slug}-${counter}`;
      counter++;
    }
    slug = candidate;
  }

  return slug;
}

// Fetch post template from Cloudflare D1 site_settings or local backup (Zero Firestore)
async function fetchPostTemplateFromD1(): Promise<string> {
  try {
    const doc = await d1Database.getDocument('site_settings', 'main').catch(() => null);
    if (doc && typeof doc.postTemplate === 'string') {
      return doc.postTemplate;
    }
    const localSettingsPath = path.join(DATA_DIR, 'backup', 'site_settings.json');
    if (fs.existsSync(localSettingsPath)) {
      const parsed = JSON.parse(fs.readFileSync(localSettingsPath, 'utf8'));
      const main = Array.isArray(parsed)
        ? parsed.find((item: any) => item?.id === 'main') || parsed[0]
        : parsed;
      if (main && typeof main.postTemplate === 'string') {
        return main.postTemplate;
      }
    }
    return '';
  } catch (err) {
    console.warn('[Queue D1] Error fetching post template:', err);
    return '';
  }
}

// Fetch existing posts across Cloudflare D1 and local caches to prevent duplicate titles/slugs/fingerprints
export async function getExistingPostSlugsAndTitles(): Promise<{ 
  slugs: Set<string>; 
  titles: Set<string>; 
  normalizedTitles: Set<string>;
  fingerprints: Set<string>;
  ids: Set<string> 
}> {
  const slugs = new Set<string>();
  const titles = new Set<string>();
  const normalizedTitles = new Set<string>();
  const fingerprints = new Set<string>();
  const ids = new Set<string>();

  const registerPost = (item: any) => {
    if (!item || typeof item !== 'object') return;
    if (item.slug) slugs.add(String(item.slug).toLowerCase());
    if (item.title) {
      const raw = String(item.title).trim();
      titles.add(raw.toLowerCase());
      const norm = getNormalizedTitleKey(raw);
      if (norm) normalizedTitles.add(norm);
    }
    if (item.id) ids.add(String(item.id));
    if (item.content) {
      const fp = getContentFingerprint(String(item.content));
      if (fp) fingerprints.add(fp);
    }
  };

  // 1. Check local cache file if exists
  try {
    if (fs.existsSync(BLOGGER_CACHE_FILE)) {
      const cached = JSON.parse(fs.readFileSync(BLOGGER_CACHE_FILE, 'utf8'));
      if (Array.isArray(cached)) {
        cached.forEach(registerPost);
      }
    }
  } catch (e) {
    console.warn('[Queue Cache] Error reading local blogger cache:', e);
  }

  // 2. Check local backup/posts.json if exists
  try {
    const backupPostsPath = path.join(DATA_DIR, 'backup', 'posts.json');
    if (fs.existsSync(backupPostsPath)) {
      const backupPosts = JSON.parse(fs.readFileSync(backupPostsPath, 'utf8'));
      if (Array.isArray(backupPosts)) {
        backupPosts.forEach(registerPost);
      }
    }
  } catch (e) {
    console.warn('[Queue Backup] Error reading local backup posts:', e);
  }

  // 3. Query Cloudflare D1 posts collection
  try {
    const d1Posts = await d1Database.queryDocuments('posts').catch(() => []);
    if (Array.isArray(d1Posts)) {
      d1Posts.forEach(registerPost);
    }
  } catch (err) {
    console.warn('[Queue D1] Error fetching existing posts from Cloudflare D1:', err);
  }

  return { slugs, titles, normalizedTitles, fingerprints, ids };
}

// Save post directly to Cloudflare D1 and local cache (Zero Firestore)
async function savePostToD1AndCache(post: any, settings?: Partial<GenerationJobSettings>): Promise<boolean> {
  const targetId = post.id || `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const nowIso = new Date().toISOString();
  post.id = targetId;
  post.publishedAt = post.publishedAt || nowIso;

  // Enforce Draft by default for all AI-generated articles unless explicitly overridden as false or scheduled
  const isScheduled = Boolean(post.status === 'scheduled' || settings?.scheduledAt);
  const saveAsDraft = settings?.saveAsDraft !== false;
  const targetStatus = isScheduled ? 'scheduled' : (saveAsDraft ? 'draft' : (post.status || 'draft'));
  const isPublished = targetStatus === 'published';

  // Resolve high-resolution relevant featured image & concept suggestion
  const imageHint = suggestFeaturedImageForTopic(post.category, post.title);
  let finalImg = post.featuredImage || post.imageUrl;
  if (!finalImg || finalImg.includes('placeholder') || finalImg.includes('default')) {
    finalImg = imageHint.imageUrl;
  }

  const normalizedRecord = {
    id: targetId,
    title: post.title || 'Untitled Draft',
    slug: post.slug || targetId,
    excerpt: post.excerpt || post.summary || '',
    summary: post.excerpt || post.summary || '',
    content: post.content || '',
    imageUrl: finalImg,
    featuredImage: finalImg,
    featuredImageSuggestion: post.featuredImageSuggestion || imageHint.description,
    suggestedImageKeywords: Array.isArray(post.suggestedImageKeywords) && post.suggestedImageKeywords.length > 0
      ? post.suggestedImageKeywords
      : imageHint.keywords,
    category: post.category || 'General News',
    tags: Array.isArray(post.tags) && post.tags.length > 0 ? post.tags : [post.category || 'General News', 'TonyGists'],
    authorName: post.authorName || 'Tony Odijie',
    authorEmail: post.authorEmail || 'tonygiststv@tonygistsmail.name.ng',
    status: targetStatus,
    published: isPublished,
    publishedAt: settings?.scheduledAt || post.publishedAt,
    createdAt: nowIso,
    updatedAt: nowIso,
    views: 0,
    viewCount: 0,
    genuineViews: 0,
    dailyViews: 0,
    weeklyViews: 0,
    monthlyViews: 0,
    allTimeViews: 0,
    isManuallyAdjusted: false,
    metaTitle: post.metaTitle || `${post.title} | TonyGists Media & Tech Hub`,
    metaDescription: post.metaDescription || post.excerpt || '',
    seoKeywords: post.seoKeywords || '',
    language: post.language || settings?.language || 'English',
    readingTime: post.readingTime || estimateReadingTime(post.content || ''),
    customTopic: post.customTopic || undefined,
    aiGenerated: true,
    aiProvider: post.aiProvider || 'gemini-4-hydrogen',
    aiSettingsUsed: settings || undefined
  };

  Object.assign(post, normalizedRecord);

  let d1Saved = false;
  let diskSaved = false;

  // 1. Persist to Cloudflare D1 documents table
  try {
    d1Saved = await d1Database.saveDocument('posts', targetId, normalizedRecord);
  } catch (d1Err) {
    console.warn('[Queue D1] Save warning:', d1Err);
  }

  // 2. Persist to local blogger_posts_cache.json
  try {
    ensureDataDir();
    let list: any[] = [];
    if (fs.existsSync(BLOGGER_CACHE_FILE)) {
      list = JSON.parse(fs.readFileSync(BLOGGER_CACHE_FILE, 'utf8'));
      if (!Array.isArray(list)) list = [];
    }
    const existingIdx = list.findIndex((p: any) => p.id === targetId || p.slug === normalizedRecord.slug);
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...normalizedRecord };
    } else {
      list.unshift(normalizedRecord);
    }
    fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(list, null, 2), 'utf8');
    diskSaved = true;
  } catch (diskErr) {
    console.warn('[Queue Disk] Cache write warning:', diskErr);
  }

  return d1Saved || diskSaved;
}

// Generate single article with adaptive prompt, gemini-4-hydrogen, and resilient fallback
async function generateArticleWithTimeout(
  topic: string,
  aiClient: any,
  abortSignal?: AbortSignal,
  attempts = 1,
  timeoutMs = GENERATION_TIMEOUT_MS,
  settings: Partial<GenerationJobSettings> = {},
  existingTitles: string[] = []
): Promise<any> {
  const timeoutController = new AbortController();
  const timer = setTimeout(() => {
    timeoutController.abort(new Error(`AI generation timed out after ${timeoutMs / 1000}s.`));
  }, timeoutMs);

  const mergedSignal = abortSignal || timeoutController.signal;

  try {
    let generated: any = null;
    let aiProvider = 'structured-editorial-engine';

    if (aiClient) {
      const prompt = buildAiArticlePrompt(topic, settings, existingTitles);

      try {
        const genPromise = aiClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        const response: any = await Promise.race([
          genPromise,
          new Promise((_, reject) => {
            if (mergedSignal.aborted) {
              reject(mergedSignal.reason || new Error('Aborted'));
            } else {
              mergedSignal.addEventListener('abort', () => reject(mergedSignal.reason || new Error('Aborted')));
            }
          })
        ]);

        const text = response?.text || '';
        if (text) {
          generated = parseAndNormalizeAiArticle(text, topic, settings);
          aiProvider = 'gemini-4-hydrogen';
        }
      } catch (aiErr: any) {
        if (mergedSignal.aborted) {
          throw mergedSignal.reason || new Error('Aborted');
        }
        console.warn(`[AI Engine] Gemini API call notice: ${aiErr?.message || aiErr}. Engaging fallback content synthesizer.`);
      }
    }

    // If AI client was missing or response could not parse, use domain-aware structured editorial synthesizer
    if (!generated || !generated.title || !generated.content) {
      if (settings.strictCustomTopic) {
        generated = buildStructuredFallbackArticle(topic, settings, Date.now() + attempts);
      } else {
        const isGeneralDefaultTopic =
          (!settings.category || settings.autoDetectCategory || settings.category === 'Technology' || settings.category === 'Business' || settings.category === 'Apps') &&
          (!settings.language || settings.language === 'English');
        const legacyFallback = isGeneralDefaultTopic ? generateHighQualityFallbackArticle(topic, Date.now(), attempts) : null;
        if (legacyFallback && legacyFallback.title && !legacyFallback.title.includes(topic)) {
          generated = legacyFallback;
        } else {
          generated = buildStructuredFallbackArticle(topic, settings, Date.now() + attempts);
        }
      }
      aiProvider = 'structured-editorial-fallback';
    }

    // Automatically classify / enforce category (honoring admin override when autoDetectCategory is false)
    const classification = classifyArticleCategory(
      generated.title || topic,
      generated.content || '',
      settings.autoDetectCategory ? undefined : (settings.category || generated.category)
    );
    generated.category = classification.category;
    generated.aiProvider = aiProvider;
    generated.customTopic = topic;

    // Automatically generate or refine a meaningful title based on actual post content
    const finalMeaningfulTitle = deriveMeaningfulTitleFromContent(generated.content, generated.title, topic);
    generated.title = finalMeaningfulTitle;
    generated.slug = generated.slug || generateSeoSlug(finalMeaningfulTitle);
    generated.metaTitle = generated.metaTitle || `${finalMeaningfulTitle} | TonyGists Media & Tech Hub`;
    generated.readingTime = generated.readingTime || estimateReadingTime(generated.content);
    generated.language = settings.language || generated.language || 'English';

    // Assign topic-relevant featured image & suggestion
    const imageHint = suggestFeaturedImageForTopic(generated.category, generated.title);
    generated.featuredImage = imageHint.imageUrl || getSmartCategoryFeaturedImage(generated.category, generated.title);
    generated.imageUrl = generated.featuredImage;
    generated.featuredImageSuggestion = generated.featuredImageSuggestion || imageHint.description;
    generated.suggestedImageKeywords = Array.isArray(generated.suggestedImageKeywords) && generated.suggestedImageKeywords.length > 0
      ? generated.suggestedImageKeywords
      : imageHint.keywords;

    // Append post template content only when not a custom holiday/non-tech greeting
    if (!settings.strictCustomTopic) {
      try {
        const template = await fetchPostTemplateFromD1();
        if (template && template.trim()) {
          const trimmedTemplate = template.trim();
          const currentContent = generated.content || '';
          if (!currentContent.includes(trimmedTemplate)) {
            generated.content = `${currentContent}\n\n${trimmedTemplate}`;
          }
        }
      } catch (e) {
        console.warn('[Queue REST] Error appending template:', e);
      }
    }

    return generated;
  } finally {
    clearTimeout(timer);
  }
}

// Background Worker execution function with guaranteed bounded retries
async function runJobQueue(jobId: string, aiClient: any) {
  const job = jobsMap.get(jobId);
  if (!job || job.status === 'completed' || (job.status as string) === 'cancelled') return;

  const controller = new AbortController();
  activeJobAbortControllers.set(jobId, controller);
  job.status = 'running';
  job.updatedTime = new Date().toISOString();
  addJobLog(job, `Generation queue started for ${job.total} total posts.`, 'info');

  // Pre-load existing titles, slugs, and fingerprints for collision avoidance
  const { 
    slugs: existingSlugs, 
    titles: existingTitles, 
    normalizedTitles: existingNormTitles, 
    fingerprints: existingFingerprints 
  } = await getExistingPostSlugsAndTitles();

  try {
    for (let i = 0; i < job.items.length; i++) {
      const item = job.items[i];

      if (item.status === 'completed' || item.status === 'skipped') {
        continue;
      }

      if (controller.signal.aborted || (job.status as string) === 'cancelled' || (job.status as string) === 'paused') {
        addJobLog(job, `Generation paused. Current progress saved.`, 'warn');
        break;
      }

      // If topic title already exists in database, generate a fresh strategic perspective to ensure zero repetition
      let targetTopic = item.topic;
      const topicNorm = getNormalizedTitleKey(item.topic);
      if (topicNorm && topicNorm.length >= 8 && existingNormTitles.has(topicNorm)) {
        targetTopic = getNaturalTitleVariant(item.topic, item.topic, 1);
        addJobLog(job, `Deriving fresh strategic edition for: "${item.topic}" to ensure unique coverage.`, 'info', item.index);
      }

      job.current = item.index;
      job.currentTitle = targetTopic;

      let success = false;
      let lastError = '';

      // Bounded retry loop (max 3 attempts per item)
      while (!success && item.attempts < MAX_ATTEMPTS_PER_POST && !controller.signal.aborted && (job.status as string) === 'running') {
        item.attempts++;
        job.currentAttempt = item.attempts;
        item.lastAttemptAt = new Date().toISOString();

        if (item.attempts === 1) {
          item.status = 'generating';
          job.currentStatus = 'generating';
          job.retrying = 0;
          addJobLog(job, `Generating post ${item.index}/${job.total}: "${item.topic.substring(0, 45)}..."`, 'info', item.index);
        } else {
          item.status = 'retrying';
          job.currentStatus = 'retrying';
          job.retrying = 1;
          addJobLog(job, `Retrying post ${item.index}/${job.total} (Attempt ${item.attempts}/${MAX_ATTEMPTS_PER_POST}): "${item.topic.substring(0, 45)}..."`, 'warn', item.index);
        }
        saveJobsToDisk();

        try {
          const article = await generateArticleWithTimeout(
            targetTopic,
            aiClient,
            controller.signal,
            item.attempts,
            GENERATION_TIMEOUT_MS,
            job.settings || { count: job.total, saveAsDraft: true },
            Array.from(existingTitles).slice(0, 15)
          );

          if (!article || !article.title || !article.content) {
            throw new Error('Generated article payload was empty.');
          }

          // Ensure title is generic, meaningful, and derived from post content
          article.title = deriveMeaningfulTitleFromContent(article.content, article.title, targetTopic);

          // Guarantee unique content fingerprint: NEVER throw an error, dynamically differentiate!
          let genFp = getContentFingerprint(article.content);
          let distinctCycle = 0;
          while (genFp && genFp.length >= 40 && existingFingerprints.has(genFp) && distinctCycle < 5) {
            distinctCycle++;
            const differentiated = makeArticleUniquelyDistinct(article, targetTopic, distinctCycle + item.attempts);
            article.content = differentiated.content;
            genFp = getContentFingerprint(article.content);
          }

          // Prevent exact duplicate title collision with clean, natural title variants (never append "(Part X)")
          let titleKey = (article.title || '').toLowerCase().trim();
          let normKey = getNormalizedTitleKey(article.title);
          let titleCycle = 0;
          while ((existingTitles.has(titleKey) || (normKey && existingNormTitles.has(normKey))) && titleCycle < 5) {
            titleCycle++;
            article.title = getNaturalTitleVariant(article.title, targetTopic, titleCycle + item.attempts);
            titleKey = (article.title || '').toLowerCase().trim();
            normKey = getNormalizedTitleKey(article.title);
          }

          // Resolve clean SEO slug
          const cleanSlug = generateSeoSlug(article.title || targetTopic, existingSlugs);
          article.slug = cleanSlug;
          existingSlugs.add(cleanSlug);
          existingTitles.add(titleKey);
          if (normKey) existingNormTitles.add(normKey);
          if (genFp) existingFingerprints.add(genFp);

          if (!article.featuredImage || article.featuredImage.includes('placeholder')) {
            article.featuredImage = getSmartCategoryFeaturedImage(article.category, article.title);
          }

          // Save as Draft by default for human review/approval
          job.currentStatus = 'saving';
          saveJobsToDisk();
          const savedOk = await savePostToD1AndCache(article, {
            ...(job.settings || { count: job.total }),
            saveAsDraft: job.saveAsDraft !== false
          });
          if (!savedOk) {
            throw new Error('Database write operation could not be completed.');
          }

          item.status = 'completed';
          item.postId = article.id;
          item.postTitle = article.title;
          item.postSlug = article.slug;
          item.category = article.category;
          item.savedAt = new Date().toISOString();
          item.error = undefined;
          job.completed++;
          job.retrying = 0;
          job.currentStatus = 'generating';
          success = true;

          addJobLog(job, `Post ${item.index}/${job.total} ✓ Saved as DRAFT [${article.category}]: "${article.title}"`, 'success', item.index);
          saveJobsToDisk();

          await new Promise(r => setTimeout(r, 400));
        } catch (err: any) {
          lastError = err?.message || String(err);
          item.error = lastError;

          if (controller.signal.aborted || (job.status as string) !== 'running') {
            break;
          }

          if (item.attempts < MAX_ATTEMPTS_PER_POST) {
            const delay = Math.min(6000, 2000 * item.attempts);
            addJobLog(job, `Post ${item.index}/${job.total} encounter: ${lastError}. Retrying in ${delay / 1000}s...`, 'warn', item.index);
            saveJobsToDisk();
            await new Promise(r => setTimeout(r, delay));
          }
        }
      }

      // If item failed after all attempts, mark failed and continue
      if (!success && !controller.signal.aborted && (job.status as string) === 'running') {
        item.status = 'failed';
        item.error = lastError || 'Exceeded maximum retry attempts';
        job.failed++;
        job.retrying = 0;
        addJobLog(job, `Post ${item.index}/${job.total} failed after ${MAX_ATTEMPTS_PER_POST} attempts: ${lastError}`, 'error', item.index);
        saveJobsToDisk();
      }
    }

    // Finalize Job Status
    if (job.status === 'running') {
      const allDone = job.items.every(it => it.status === 'completed' || it.status === 'skipped' || it.status === 'failed');
      if (allDone) {
        job.status = job.completed > 0 ? 'completed' : 'failed';
        job.currentStatus = 'completed';
        job.retrying = 0;
        job.endTime = new Date().toISOString();
        addJobLog(
          job,
          `Generation Complete ✓ ${job.completed}/${job.total} posts published (${job.skipped} skipped, ${job.failed} failed).`,
          job.completed > 0 ? 'success' : 'error'
        );
        saveJobsToDisk();
      }
    }
  } catch (globalErr: any) {
    job.status = 'failed';
    job.currentStatus = 'idle';
    job.retrying = 0;
    job.errorMessage = globalErr?.message || String(globalErr);
    addJobLog(job, `Job execution stopped: ${job.errorMessage}`, 'error');
    saveJobsToDisk();
  } finally {
    job.retrying = 0;
    if (job.status === 'running') {
      job.status = 'completed';
    }
    saveJobsToDisk();
    activeJobAbortControllers.delete(jobId);
  }
}

// -------------------------------------------------------------
// PUBLIC QUEUE CONTROLLER APIS
// -------------------------------------------------------------

export function startNewGenerationJob(
  topics: string[],
  aiClient: any,
  settings?: Partial<GenerationJobSettings>
): GenerationJob {
  const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const nowIso = new Date().toISOString();
  const normalizedSettings: GenerationJobSettings = {
    count: topics.length,
    category: settings?.category || 'auto',
    autoDetectCategory: settings?.autoDetectCategory !== false,
    language: settings?.language || 'English',
    length: settings?.length || 'medium',
    wordCountTarget: settings?.wordCountTarget,
    style: settings?.style || 'journalistic',
    targetAudience: settings?.targetAudience || 'General readers, tech professionals, and business owners',
    seoLevel: settings?.seoLevel || 'advanced',
    customInstruction: settings?.customInstruction,
    saveAsDraft: settings?.saveAsDraft !== false,
    topics
  };

  const items: GenerationJobItem[] = topics.map((topic, idx) => ({
    index: idx + 1,
    topic,
    status: 'pending',
    attempts: 0
  }));

  const job: GenerationJob = {
    jobId,
    status: 'running',
    total: topics.length,
    completed: 0,
    failed: 0,
    retrying: 0,
    skipped: 0,
    current: 1,
    currentTitle: topics[0] || 'Initializing post...',
    currentAttempt: 1,
    currentStatus: 'generating',
    startTime: nowIso,
    updatedTime: nowIso,
    settings: normalizedSettings,
    saveAsDraft: normalizedSettings.saveAsDraft,
    items,
    logs: []
  };

  jobsMap.set(jobId, job);
  activeJobId = jobId;
  saveJobsToDisk();

  setTimeout(() => {
    runJobQueue(jobId, aiClient);
  }, 10);

  return job;
}

export function getJob(jobId: string): GenerationJob | null {
  return jobsMap.get(jobId) || null;
}

export function getActiveOrLatestJob(): GenerationJob | null {
  if (activeJobId && jobsMap.has(activeJobId)) {
    return jobsMap.get(activeJobId)!;
  }
  const allJobs = Array.from(jobsMap.values());
  if (allJobs.length > 0) {
    allJobs.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
    return allJobs[0];
  }
  return null;
}

export function cancelGenerationJob(jobId: string): { success: boolean; job: GenerationJob | null } {
  const job = jobsMap.get(jobId);
  if (!job) return { success: false, job: null };

  const controller = activeJobAbortControllers.get(jobId);
  if (controller) {
    controller.abort(new Error('Generation cancelled by admin.'));
    activeJobAbortControllers.delete(jobId);
  }

  job.status = 'cancelled';
  job.currentStatus = 'idle';
  job.retrying = 0;
  job.updatedTime = new Date().toISOString();
  addJobLog(job, `Job cancelled by administrator.`, 'warn');
  saveJobsToDisk();

  return { success: true, job };
}

export function resumeGenerationJob(jobId: string, aiClient: any): { success: boolean; job: GenerationJob | null } {
  const job = jobsMap.get(jobId);
  if (!job) return { success: false, job: null };

  if (job.status === 'running') {
    return { success: true, job };
  }

  job.items.forEach(item => {
    if (item.status === 'generating' || item.status === 'retrying' || item.status === 'cancelled' || item.status === 'failed') {
      item.status = 'pending';
      item.attempts = 0;
    }
  });

  job.status = 'running';
  job.currentStatus = 'generating';
  job.retrying = 0;
  job.updatedTime = new Date().toISOString();
  addJobLog(job, `Resuming generation queue...`, 'info');
  saveJobsToDisk();

  setTimeout(() => {
    runJobQueue(jobId, aiClient);
  }, 10);

  return { success: true, job };
}

export function retryFailedInJob(jobId: string, aiClient: any): { success: boolean; job: GenerationJob | null } {
  return resumeGenerationJob(jobId, aiClient);
}

// Standalone single post generator with strict validation, duplicate prevention, and draft protection
export async function generateSinglePostSafe(
  topic: string,
  aiClient: any,
  settings?: Partial<GenerationJobSettings>
): Promise<any> {
  const { 
    slugs: existingSlugs, 
    titles: existingTitles, 
    normalizedTitles: existingNormTitles, 
    fingerprints: existingFingerprints 
  } = await getExistingPostSlugsAndTitles();

  const rawTopic = (topic || '').trim();
  const targetTopic = rawTopic || 'Modern software engineering and TonyGists apps in Nigeria';
  let lastError = 'Unknown generation error';

  const normalizedSettings: GenerationJobSettings = {
    count: 1,
    category: settings?.category || 'auto',
    autoDetectCategory: settings?.autoDetectCategory !== false,
    language: settings?.language || 'English',
    length: settings?.length || 'medium',
    wordCountTarget: settings?.wordCountTarget,
    style: settings?.style || 'journalistic',
    targetAudience: settings?.targetAudience || 'General readers, families, professionals, and community members',
    seoLevel: settings?.seoLevel || 'advanced',
    customInstruction: settings?.customInstruction,
    saveAsDraft: settings?.saveAsDraft !== false,
    strictCustomTopic: Boolean(settings?.strictCustomTopic || rawTopic),
    scheduledAt: settings?.scheduledAt
  };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_POST; attempt++) {
    try {
      const adjustedTopic = attempt > 1 
        ? `${targetTopic} (Edition ${attempt})` 
        : targetTopic;

      const article = await generateArticleWithTimeout(
        adjustedTopic, 
        aiClient, 
        undefined, 
        attempt, 
        GENERATION_TIMEOUT_MS,
        normalizedSettings,
        Array.from(existingTitles).slice(0, 15)
      );

      // Strict validation of generated response
      if (!article || typeof article !== 'object') {
        throw new Error('Generated article payload was empty.');
      }

      // Guarantee title is generic, meaningful, and derived from post content
      article.title = deriveMeaningfulTitleFromContent(article.content, article.title, targetTopic);

      if (!article.title || typeof article.title !== 'string' || article.title.trim().length < 5 || isPlaceholderTitle(article.title)) {
        throw new Error('Generated article missing valid title.');
      }
      if (!article.content || typeof article.content !== 'string' || article.content.trim().length < 50) {
        throw new Error('Generated article missing valid content body.');
      }

      // Guarantee unique content fingerprint: NEVER throw error, dynamically differentiate!
      let genFp = getContentFingerprint(article.content);
      let distinctCycle = 0;
      while (genFp && genFp.length >= 40 && existingFingerprints.has(genFp) && distinctCycle < 5) {
        distinctCycle++;
        const differentiated = makeArticleUniquelyDistinct(article, targetTopic, distinctCycle + attempt);
        article.content = differentiated.content;
        genFp = getContentFingerprint(article.content);
      }

      // Check title collision and make unique naturally
      let titleKey = (article.title || '').toLowerCase().trim();
      let normKey = getNormalizedTitleKey(article.title);
      let titleCycle = 0;
      while ((existingTitles.has(titleKey) || (normKey && existingNormTitles.has(normKey))) && titleCycle < 5) {
        titleCycle++;
        article.title = getNaturalTitleVariant(article.title, targetTopic, titleCycle + attempt);
        titleKey = (article.title || '').toLowerCase().trim();
        normKey = getNormalizedTitleKey(article.title);
      }

      // Resolve clean SEO slug
      const cleanSlug = generateSeoSlug(article.title || targetTopic, existingSlugs);
      article.slug = cleanSlug;
      existingSlugs.add(cleanSlug);
      existingTitles.add(titleKey);
      if (normKey) existingNormTitles.add(normKey);
      if (genFp) existingFingerprints.add(genFp);

      if (!article.featuredImage || article.featuredImage.includes('placeholder')) {
        article.featuredImage = getSmartCategoryFeaturedImage(article.category, article.title);
      }

      // Save post as draft by default
      const saved = await savePostToD1AndCache(article, normalizedSettings);
      if (!saved) {
        throw new Error('Database write operation could not be confirmed.');
      }

      return article;
    } catch (err: any) {
      lastError = err?.message || String(err);
      if (attempt < MAX_ATTEMPTS_PER_POST) {
        const delay = Math.min(3000, 1000 * attempt);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  throw new Error(`Failed to generate blog post after ${MAX_ATTEMPTS_PER_POST} attempts: ${lastError}`);
}
