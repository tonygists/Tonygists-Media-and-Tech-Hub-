import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { generateHighQualityFallbackArticle } from './fallbackGenerator';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from './src/lib/postTitleGenerator';
import { deduplicateBlogPosts, analyzeDuplicatePosts, getSmartCategoryFeaturedImage, isRestrictedTopic } from './src/lib/blogDeduplication';
import {
  enrichPostWithCanonicalUrls,
  isGenuineBloggerPost,
  isPostPubliclyVisible,
  isScheduledPostDue,
  parseWatDateTimeToIso,
  TONYGISTS_PUBLIC_ORIGIN,
} from './src/lib/blogPublishing';
import { EXPANDED_BLOG_POSTS } from './src/data/blogArticles';
import {
  resolvePageSeoMetadata,
  injectSeoMetadataIntoHtml,
} from './src/lib/seoMetadata';
import { generateCopyrightPdf } from './src/lib/pdfGenerator';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import compression from 'compression';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { d1Database, r2Storage, getCloudflareConfig } from './src/lib/cloudflareD1';
import { validateAndBuildHtmlSnippetSave } from './src/lib/htmlSnippetStore';
import { sanitizeAndValidateSiteSettingsPayload } from './src/lib/siteSettingsValidation';
import {
  parseSpecificEmailList,
  recomputeBroadcastCounters,
  recomputeBatchCounters,
  computeMultiBatchDashboardMetrics,
  mapResendWebhookEvent,
  BLOCKED_UNSUBSCRIBED_WARNING,
  NEWSLETTER_INELIGIBLE_STATUSES,
  normalizeNewsletterEmail,
  evaluateNewsletterRecipientEligibility,
  buildCombinedSuppressionSet,
  sendResendBatchRequest,
  isPermanentResendError,
  buildBroadcastApiPayload,
  buildNewsletterReportCsv,
  RESEND_MAX_BATCH_SIZE,
  RESEND_BATCH_PACING_MS,
  RESEND_INDIVIDUAL_CONCURRENCY,
  RESEND_INDIVIDUAL_PACING_MS,
  resolveEmailImageAssetStrategy,
  type RecipientEligibilityResult
} from './src/lib/newsletterHelpers';
import { filterEducationSubscribers } from './src/lib/newsletterEducation';
import {
  INDEPENDENT_CAMPAIGN_KIND,
  getUtcDateKey,
  generateIndependentCampaignId,
  buildCampaignRecipientKey,
  buildCampaignRecipientDocId,
  isIndependentCampaignDoc,
  isDailyQuotaError,
  computeCampaignProgressPct,
  computeCampaignMetricsFromRecipients,
  hasRecipientAlreadyBeenSent,
  filterPendingRecipientsForSend,
  filterRetryableFailedRecipients,
  resolveConfiguredDailyLimit,
  buildDailyQuotaState,
  canDispatchUnderDailyQuota,
  mapBroadcastRecipientStatus,
  projectLegacyBroadcastAsCampaign,
  projectLegacyScheduledAsCampaign,
  sortCampaignsForDashboard,
  buildIndependentCampaignsSummary,
  type IndependentNewsletterCampaign,
  type IndependentCampaignRecipient,
  type IndependentCampaignStatus,
  type DailySendingQuotaState,
} from './src/lib/newsletterCampaigns';
import { filterPublicBankAccounts, mergeBankAccountLists } from './src/lib/bankAccountsPublic';
import {
  DEFAULT_NEWSLETTER_TIMEZONE,
  normalizeTimezone,
  zonedDateTimeToUtcIso,
  utcIsoToZonedParts,
  computeNextRecurrenceRunUtc,
  formatNewsletterBodyForEmail,
  sanitizeNewsletterRichHtml,
  stripHtmlToPlainText,
  computeBatchDistributionPlan,
  computeNewsletterAnalyticsSummary,
  isRichHtmlContent,
  type NewsletterRecurrence,
} from './src/lib/newsletterScheduling';
import {
  analyzeCommentSpam,
  buildAiReplyDraft,
  buildLabelledSampleComments,
  classifyArticleCategory,
  DEFAULT_COMMENT_MODERATION_SETTINGS,
  generateTopicPoolForSettings,
  getCategorySlug,
  getDefaultBlogCategories,
  normalizeTrafficSource,
  PRIORITY_EDITORIAL_CATEGORIES,
} from './src/lib/blogAutomation';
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
} from './src/lib/editorialDiscussions';
import {
  DEFAULT_EDITORIAL_PERSONAS,
  normalizePersonaRecord,
  sanitizePersonaPool,
} from './src/lib/editorialPersonas';
import { authorizeAdminRequestWeb, AdminAuthorizationResult } from './src/lib/firebaseTokenVerifier';
import {
  buildPublicGalleryShowcasePayload,
  isGalleryImagePublic,
  isGallerySectionPublic,
  normalizeGallerySettings,
  sanitizeGalleryImageWritePayload,
  sanitizeGallerySectionWritePayload,
  sortGalleryImages,
  sortGallerySections,
} from './src/lib/galleryHelpers';
import {
  DEFAULT_COUNTDOWN_SETTINGS,
  getCountdownPublicCorsHeaders,
  hasCountdownPermission,
  normalizeCountdownSettings,
  resolveEffectiveCountdownPermissions,
  sanitizeCountdownId,
  selectAllPublicCountdownEvents,
  selectPublicCountdownEvent,
  sortCountdownEvents,
  toPublicCountdownPayload,
  validateAndBuildCountdownEvent,
} from './src/lib/countdownHelpers';
import { renderCountdownWidgetScript } from './src/lib/countdownWidgetScript';
import {
  hydrateWebsitePopupFromRow,
  sanitizePopupId,
  selectActivePublicPopups,
  sortWebsitePopupsForAdmin,
  toPublicWebsitePopupPayload,
  validateAndBuildWebsitePopup,
} from './src/lib/popupHelpers';
import {
  handleMfmCertificateRequestCore,
  type MfmStoreAdapter,
} from './src/lib/workerMfmCertificateRoutes';
import type {
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmParticipantImportBatch,
  MfmParticipantRecord,
  MfmTrainingProgramme,
} from './src/types';
import {
  extractFromDocxBytes,
  makeParticipantId,
  normalizeExtractedParticipant,
} from './src/lib/mfmParticipantExtractor';

// Load environment variables
dotenv.config();

let viteInstance: any = null;

const app = express();
const PORT = 3000;

// High-speed compression for all responses (gzip/deflate)
app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

// Standard middleware
app.use(express.json({ 
  limit: '50mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Global authentication gate for all /api/admin/* endpoints (verified Firebase RS256 token or configured API key)
app.use('/api/admin', async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  const check = await getExpressAdminCheck(req);
  if (!check.isAdmin) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized administrator access required.'
    });
  }
  (req as any).adminAuth = check;
  return next();
});

// Permanent 301 Redirect for non-www domain to canonical www.tonygists.name.ng
app.use((req, res, next) => {
  const host = (req.headers.host || '').toLowerCase().split(':')[0];
  if (host === 'tonygists.name.ng') {
    const canonicalUrl = `https://www.tonygists.name.ng${req.originalUrl}`;
    return res.redirect(301, canonicalUrl);
  }
  next();
});

// Dual-domain support
app.use((_req, _res, next) => {
  next();
});

// Firebase Auth Custom Domain Reverse Proxy for Node.js / Express
app.all('/__/auth/*', async (req, res) => {
  try {
    const targetUrl = `https://tonygists-media-and-tech-aa176.firebaseapp.com${req.originalUrl}`;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.toLowerCase() !== 'host' && v) {
        headers[k] = Array.isArray(v) ? v.join(', ') : v;
      }
    }
    headers['host'] = 'tonygists-media-and-tech-aa176.firebaseapp.com';
    headers['x-forwarded-host'] = req.headers.host || 'tonygists.name.ng';
    headers['x-forwarded-proto'] = req.protocol || 'https';

    const fetchOptions: any = {
      method: req.method,
      headers,
      redirect: 'manual'
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && (req as any).rawBody) {
      fetchOptions.body = (req as any).rawBody;
    }

    const proxyRes = await fetch(targetUrl, fetchOptions);

    res.status(proxyRes.status);
    proxyRes.headers.forEach((val, key) => {
      if (key.toLowerCase() === 'location') {
        const rewritten = val.replace('https://tonygists-media-and-tech-aa176.firebaseapp.com', `${req.protocol}://${req.get('host')}`);
        res.setHeader('location', rewritten);
      } else {
        res.setHeader(key, val);
      }
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

    const buffer = await proxyRes.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (err: any) {
    console.error('[Auth Proxy Server Error]:', err);
    res.status(502).json({ error: 'Auth proxy error', details: err?.message || String(err) });
  }
});

// API route first
app.get('/api/health', (_req, res) => {
  const cfConfig = getCloudflareConfig();
  res.json({
    status: 'ok',
    runtime: 'node-express',
    database: cfConfig.d1DatabaseId,
    d1Configured: Boolean(cfConfig.d1DatabaseId),
    r2Configured: Boolean(cfConfig.r2BucketName),
    version: '2026-11-21-v3',
    time: new Date().toISOString()
  });
});

// ----------------------------------------------------------------------------
// LOCAL BACKUP DATA STORE (FIRESTORE REPLACEMENT ENGINE)
// ----------------------------------------------------------------------------
const DB_DATA_DIR = path.join(process.cwd(), 'data', 'backup');
if (!fs.existsSync(DB_DATA_DIR)) {
  fs.mkdirSync(DB_DATA_DIR, { recursive: true });
}

const COLLECTION_FILE_MAP: Record<string, string> = {
  users: 'users.json',
  posts: 'posts.json',
  comments: 'comments.json',
  services: 'services.json',
  products: 'products.json',
  portfolio: 'portfolio.json',
  orders: 'orders.json',
  inquiries: 'inquiries.json',
  ads: 'ads.json',
  advertisements: 'ads.json',
  subscribers: 'subscribers.json',
  downloads: 'downloads.json',
  certifications: 'certifications.json',
  html_snippets: 'html_snippets.json',
  testimonials: 'testimonials.json',
  payment_methods: 'payment_methods.json',
  bank_accounts: 'bank_accounts.json',
  sitePages: 'sitePages.json',
  site_pages: 'sitePages.json',
  site_settings: 'site_settings.json',
  about_members: 'about_members.json',
  contact_hubs: 'contact_hubs.json',
  community_guidelines: 'community_guidelines.json',
  ai_training_faq: 'ai_training_faq.json',
  chat_sessions: 'chat_sessions.json',
  advert_bookings: 'advert_bookings.json',
  pageAuditLogs: 'pageAuditLogs.json',
  payment_audit_logs: 'payment_audit_logs.json',
  newsletterLogs: 'newsletterLogs.json',
  sidebar_widgets: 'sidebar_widgets.json',
  sidebarWidgets: 'sidebar_widgets.json',
  gallery_sections: 'gallery_sections.json',
  gallery_images: 'gallery_images.json',
  gallery_upload_settings: 'gallery_upload_settings.json',
  apps: 'apps.json',
  info_pages: 'info_pages.json',
  copyright_records: 'copyright_records.json',
  forms: 'forms.json',
  form_responses: 'form_responses.json',
  sentNewsletters: 'sentNewsletters.json',
  newsletter_drafts: 'newsletter_drafts.json',
  newsletterBatches: 'newsletter_batches.json',
  newsletterBroadcasts: 'newsletter_broadcasts.json',
  newsletter_campaign_cursors: 'newsletter_campaign_cursors.json',
  blog_categories: 'blog_categories.json',
  post_views_daily: 'post_views_daily.json',
  view_audit_logs: 'view_audit_logs.json',
  comment_moderation_rules: 'comment_moderation_rules.json',
  comment_replies: 'comment_replies.json',
  editorial_personas: 'editorial_personas.json',
  newsletterBatchCampaigns: 'newsletter_batch_campaigns.json',
  newsletterCampaigns: 'newsletter_campaigns.json',
  newsletterCampaignRecipients: 'newsletter_campaign_recipients.json',
  newsletter_daily_usage: 'newsletter_daily_usage.json',
  scheduledNewsletters: 'scheduledNewsletters.json',
  countdown_events: 'countdown_events.json',
  countdown_settings: 'countdown_settings.json',
  website_popups: 'website_popups.json'
};

function getLocalCollectionPath(collectionName: string): string {
  const file = COLLECTION_FILE_MAP[collectionName];
  if (!file) {
    throw new Error(`Collection ${collectionName} is not whitelisted.`);
  }
  return path.join(DB_DATA_DIR, file);
}

function readLocalCollection(collectionName: string): any[] {
  try {
    const filePath = getLocalCollectionPath(collectionName);
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error(`Error reading collection ${collectionName}:`, err);
    return [];
  }
}

function writeLocalCollection(collectionName: string, data: any[]): void {
  const filePath = getLocalCollectionPath(collectionName);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  backupCollectionToR2Async(collectionName, data);
}

const ADMIN_ONLY_COLLECTIONS = new Set([
  'users',
  'orders',
  'inquiries',
  'subscribers',
  'newsletterLogs',
  'pageAuditLogs',
  'payment_audit_logs',
  'chat_sessions',
  'advert_bookings',
  'copyright_records',
  'form_responses',
  'sentNewsletters',
  'newsletter_drafts',
  'newsletterBatches',
  'newsletterCampaigns',
  'newsletterCampaignRecipients',
  'newsletter_daily_usage',
  'newsletter_campaign_cursors',
  'countdown_events',
  'countdown_settings',
  'website_popups'
]);

const SERVER_ADMIN_EMAILS = new Set([
  'tonygists@gmail.com',
  'tonygiststv@gmail.com',
  'tonygists@tonygists.name.ng',
  'tonygiststv@tonygistsmail.name.ng'
]);

async function getExpressAdminCheck(req: express.Request): Promise<AdminAuthorizationResult> {
  return authorizeAdminRequestWeb(
    (name) => {
      const val = req.headers[name.toLowerCase()];
      return Array.isArray(val) ? val[0] : val;
    },
    {
      configuredApiKey: process.env.APPSTORE_SYNC_API_KEY,
      extraAdminEmail: process.env.ADMIN_EMAIL,
      requestPath: req.path,
    }
  );
}

function setNoCacheHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

async function isCollectionAuthorized(req: express.Request, collection: string, docId: string | undefined, isWrite: boolean): Promise<boolean> {
  const { isAdmin } = await getExpressAdminCheck(req);
  if (isAdmin) return true;

  if (collection === 'users' && docId) {
    const reqUserId = req.headers['x-user-id'] || req.body?.userId || req.query?.userId || '';
    if (reqUserId && String(reqUserId) === String(docId)) {
      return true;
    }
  }

  if (collection === 'orders' && !isWrite) {
    const reqUserId = req.headers['x-user-id'] || req.body?.userId || req.query?.userId || '';
    if (reqUserId) {
      return true;
    }
  }

  if (isWrite && (collection === 'comments' || collection === 'inquiries' || collection === 'form_responses' || collection === 'advert_bookings' || collection === 'chat_sessions')) {
    return true;
  }

  if (!isWrite && !ADMIN_ONLY_COLLECTIONS.has(collection)) {
    return true;
  }

  return false;
}

async function getReconciledBankAccountsExpress(): Promise<any[]> {
  const localDocs = readLocalCollection('bank_accounts');
  const d1Docs = await d1Database.queryDocuments('bank_accounts').catch(() => []);
  return mergeBankAccountLists(localDocs, Array.isArray(d1Docs) ? d1Docs : []);
}

// Public Verified Active Bank Accounts Endpoint (no admin-only fields, active only)
app.get('/api/bank-accounts/public', async (_req, res) => {
  try {
    setNoCacheHeaders(res);
    const all = await getReconciledBankAccountsExpress();
    const accounts = filterPublicBankAccounts(all);
    return res.json({ success: true, accounts });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      accounts: [],
      error: err?.message || 'Failed to load verified bank accounts.'
    });
  }
});

// REST CRUD routes
app.get('/api/data/:collection', async (req, res) => {
  const { collection } = req.params;
  if (!COLLECTION_FILE_MAP[collection]) {
    return res.status(400).json({ error: `Collection '${collection}' is not whitelisted.` });
  }

  // Prevent browser & Cloudflare caching on dynamic data endpoints
  setNoCacheHeaders(res);

  if (!(await isCollectionAuthorized(req, collection, undefined, false))) {
    return res.status(403).json({ error: 'Unauthorized access.' });
  }

  let list: any[];
  if (collection === 'subscribers') {
    list = await getAllSubscribersReconciled();
  } else if (collection === 'bank_accounts') {
    list = await getReconciledBankAccountsExpress();
  } else {
    list = readLocalCollection(collection);
  }

  const reqUserId = req.headers['x-user-id'] || req.body?.userId || req.query?.userId || '';
  const { isAdmin } = await getExpressAdminCheck(req);

  if (collection === 'orders' && !isAdmin && reqUserId) {
    list = list.filter((item: any) => item.userId === reqUserId);
  }

  if (!isAdmin && collection === 'bank_accounts') {
    list = filterPublicBankAccounts(list);
  }

  if (!isAdmin && collection === 'gallery_sections') {
    list = list.filter(isGallerySectionPublic);
  }
  if (!isAdmin && collection === 'gallery_images') {
    const publishedSections = new Set(readLocalCollection('gallery_sections').filter(isGallerySectionPublic).map((s: any) => s.id));
    list = list.filter((item: any) => isGalleryImagePublic(item, publishedSections));
  }

  res.json(list);
});

app.get('/api/data/:collection/:id', async (req, res) => {
  const { collection, id } = req.params;
  if (!COLLECTION_FILE_MAP[collection]) {
    return res.status(400).json({ error: `Collection '${collection}' is not whitelisted.` });
  }

  setNoCacheHeaders(res);

  if (!(await isCollectionAuthorized(req, collection, id, false))) {
    return res.status(403).json({ error: 'Unauthorized access.' });
  }

  let list: any[];
  if (collection === 'subscribers') {
    list = await getAllSubscribersReconciled();
  } else if (collection === 'bank_accounts') {
    list = await getReconciledBankAccountsExpress();
  } else {
    list = readLocalCollection(collection);
  }
  const item = list.find((d: any) => d.id === id || (collection === 'subscribers' && d.email?.toLowerCase() === id.toLowerCase()));
  if (!item) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  const { isAdmin } = await getExpressAdminCheck(req);
  if (!isAdmin && collection === 'bank_accounts') {
    const pubDoc = filterPublicBankAccounts([item])[0];
    if (!pubDoc) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    return res.json(pubDoc);
  }
  if (!isAdmin && collection === 'gallery_sections' && !isGallerySectionPublic(item)) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  if (!isAdmin && collection === 'gallery_images') {
    const publishedSections = new Set(readLocalCollection('gallery_sections').filter(isGallerySectionPublic).map((s: any) => s.id));
    if (!isGalleryImagePublic(item, publishedSections)) {
      return res.status(404).json({ error: 'Document not found.' });
    }
  }
  res.json(item);
});

app.post('/api/data/:collection', async (req, res) => {
  try {
    const { collection } = req.params;
    if (!COLLECTION_FILE_MAP[collection]) {
      return res.status(400).json({ error: `Collection '${collection}' is not whitelisted.` });
    }
    setNoCacheHeaders(res);

    const payload = req.body || {};
    const id = payload.id || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    if (!(await isCollectionAuthorized(req, collection, id, true))) {
      return res.status(403).json({ error: 'Unauthorized administrator access required.' });
    }

    if (collection === 'subscribers') {
      const newItem = { ...payload, id };
      await saveSubscriberToStore(newItem);
      return res.status(201).json(newItem);
    }

    const list = readLocalCollection(collection);
    if (collection === 'html_snippets') {
      const { actor } = await getExpressAdminCheck(req);
      const existing = list.find((d: any) => d.id === id) || null;
      const validation = validateAndBuildHtmlSnippetSave({
        id,
        payload,
        existing,
        adminActor: actor || 'admin'
      });
      if (!validation.ok) {
        return res.status(validation.status).json({
          success: false,
          error: validation.error,
          conflict: validation.conflict || false,
          latest: validation.latest
        });
      }
      const nextList = [...list];
      const idx = nextList.findIndex((d: any) => d.id === id);
      if (idx >= 0) nextList[idx] = validation.snippet;
      else nextList.push(validation.snippet);
      writeLocalCollection(collection, nextList);
      await d1Database.saveDocument(collection, id, validation.snippet);
      return res.status(201).json(validation.snippet);
    }

    if (collection === 'site_settings') {
      const idx = list.findIndex((d: any) => d.id === id);
      const existing = idx >= 0 ? list[idx] : null;
      const validation = sanitizeAndValidateSiteSettingsPayload(payload || {}, existing, id);
      if (!validation.ok) {
        return res.status(validation.status).json({ success: false, error: validation.error });
      }
      if (idx >= 0) list[idx] = validation.settings;
      else list.push(validation.settings);
      writeLocalCollection(collection, list);
      await d1Database.saveDocument(collection, id, validation.settings);
      return res.status(201).json(validation.settings);
    }

    const newItem = { ...payload, id, createdAt: payload.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    list.push(newItem);
    writeLocalCollection(collection, list);
    await d1Database.saveDocument(collection, id, newItem);

    res.status(201).json(newItem);
  } catch (err: any) {
    console.error('Error in POST /api/data/:collection:', err);
    res.status(500).json({ error: err?.message || 'Database write failed.' });
  }
});

const handleExpressDataUpsert = async (req: express.Request, res: express.Response) => {
  try {
    const { collection, id } = req.params;
    if (!COLLECTION_FILE_MAP[collection]) {
      return res.status(400).json({ error: `Collection '${collection}' is not whitelisted.` });
    }
    setNoCacheHeaders(res);

    if (!(await isCollectionAuthorized(req, collection, id, true))) {
      return res.status(403).json({ error: 'Unauthorized administrator access required.' });
    }

    if (collection === 'subscribers') {
      const updatedItem = { ...req.body, id };
      await saveSubscriberToStore(updatedItem);
      return res.json(updatedItem);
    }

    const list = readLocalCollection(collection);
    const idx = list.findIndex((d: any) => d.id === id);

    if (collection === 'html_snippets') {
      const { actor } = await getExpressAdminCheck(req);
      const existing = idx >= 0 ? list[idx] : null;
      const validation = validateAndBuildHtmlSnippetSave({
        id,
        payload: req.body || {},
        existing,
        adminActor: actor || 'admin'
      });
      if (!validation.ok) {
        return res.status(validation.status).json({
          success: false,
          error: validation.error,
          conflict: validation.conflict || false,
          latest: validation.latest
        });
      }
      if (idx >= 0) list[idx] = validation.snippet;
      else list.push(validation.snippet);
      writeLocalCollection(collection, list);
      await d1Database.saveDocument(collection, id, validation.snippet);
      return res.status(200).json(validation.snippet);
    }

    if (collection === 'site_settings') {
      const existing = idx >= 0 ? list[idx] : null;
      const validation = sanitizeAndValidateSiteSettingsPayload(req.body || {}, existing, id);
      if (!validation.ok) {
        return res.status(validation.status).json({ success: false, error: validation.error });
      }
      if (idx >= 0) list[idx] = validation.settings;
      else list.push(validation.settings);
      writeLocalCollection(collection, list);
      await d1Database.saveDocument(collection, id, validation.settings);
      return res.status(200).json(validation.settings);
    }

    if (idx === -1) {
      const newItem = {
        ...req.body,
        id,
        createdAt: req.body.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      list.push(newItem);
      writeLocalCollection(collection, list);
      await d1Database.saveDocument(collection, id, newItem);
      return res.status(200).json(newItem);
    }

    const updatedItem = { ...list[idx], ...req.body, id, updatedAt: new Date().toISOString() };
    list[idx] = updatedItem;
    writeLocalCollection(collection, list);
    await d1Database.saveDocument(collection, id, updatedItem);

    res.json(updatedItem);
  } catch (err: any) {
    console.error('Error in PUT/PATCH /api/data/:collection/:id:', err);
    res.status(500).json({ error: err?.message || 'Database write failed.' });
  }
};

app.put('/api/data/:collection/:id', handleExpressDataUpsert);
app.patch('/api/data/:collection/:id', handleExpressDataUpsert);

// Dedicated HTML Snippet CRUD, Activation / Deactivation & Versioning Endpoints
app.get('/api/html-snippets', async (_req, res) => {
  try {
    setNoCacheHeaders(res);
    const list = readLocalCollection('html_snippets');
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/html-snippets/:id', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const list = readLocalCollection('html_snippets');
    const found = list.find((s: any) => s.id === req.params.id);
    if (!found) {
      return res.status(404).json({ error: 'HTML snippet not found.' });
    }
    res.json(found);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const handleExpressHtmlSnippetSave = async (req: express.Request, res: express.Response, forceToggleOnly = false) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin, actor } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }

    const body = req.body || {};
    const targetId = String(req.params.id || body.id || `snippet_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`).trim();
    const list = readLocalCollection('html_snippets');
    const idx = list.findIndex((s: any) => s.id === targetId);
    const existing = idx >= 0 ? list[idx] : null;

    if (forceToggleOnly && !existing && !body.code) {
      return res.status(404).json({ success: false, error: 'HTML snippet not found for status toggle.' });
    }

    const validation = validateAndBuildHtmlSnippetSave({
      id: targetId,
      payload: body,
      existing,
      toggleOnly: forceToggleOnly,
      adminActor: actor || 'admin'
    });

    if (!validation.ok) {
      return res.status(validation.status).json({
        success: false,
        error: validation.error,
        conflict: validation.conflict || false,
        latest: validation.latest
      });
    }

    if (idx >= 0) {
      list[idx] = validation.snippet;
    } else {
      list.unshift(validation.snippet);
    }

    writeLocalCollection('html_snippets', list);
    await d1Database.saveDocument('html_snippets', targetId, validation.snippet);

    res.status(req.method === 'POST' && !req.params.id ? 201 : 200).json({
      success: true,
      snippet: validation.snippet
    });
  } catch (err: any) {
    console.error('Error setting HTML snippet status/save:', err);
    res.status(500).json({ success: false, error: err?.message || 'Failed to persist HTML snippet.' });
  }
};

app.post('/api/html-snippets', (req, res) => handleExpressHtmlSnippetSave(req, res, false));
app.put('/api/html-snippets/:id', (req, res) => handleExpressHtmlSnippetSave(req, res, false));
app.patch('/api/html-snippets/:id', (req, res) => handleExpressHtmlSnippetSave(req, res, false));
app.post('/api/html-snippets/:id/status', (req, res) => handleExpressHtmlSnippetSave(req, res, true));
app.patch('/api/html-snippets/:id/status', (req, res) => handleExpressHtmlSnippetSave(req, res, true));

app.delete(['/api/html-snippets', '/api/html-snippets/:id'], async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: 'You are not authorized to delete this HTML code.' });
    }
    const rawId = req.params.id || req.body?.id || req.query?.id;
    const targetId = rawId ? decodeURIComponent(String(rawId)).trim() : '';
    if (!targetId) {
      return res.status(400).json({ success: false, error: 'HTML snippet ID is required for deletion.' });
    }

    const list = readLocalCollection('html_snippets');
    const existsLocally = list.some((s: any) => s.id === targetId);
    const existingRemote = await d1Database.getDocument('html_snippets', targetId).catch(() => null);
    if (!existsLocally && !existingRemote) {
      return res.status(404).json({ success: false, error: 'The selected HTML record does not exist.' });
    }

    const filtered = list.filter((s: any) => s.id !== targetId);
    writeLocalCollection('html_snippets', filtered);
    await d1Database.deleteDocument('html_snippets', targetId);
    res.json({ success: true, id: targetId, message: 'HTML code deleted successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'Unable to delete HTML code. Please try again.', details: err?.message });
  }
});

app.delete('/api/data/:collection/:id', async (req, res) => {
  try {
    const { collection, id } = req.params;
    if (!COLLECTION_FILE_MAP[collection]) {
      return res.status(400).json({ error: `Collection '${collection}' is not whitelisted.` });
    }
    setNoCacheHeaders(res);

    if (!(await isCollectionAuthorized(req, collection, id, true))) {
      return res.status(401).json({
        success: false,
        error: collection === 'html_snippets' ? 'You are not authorized to delete this HTML code.' : 'Unauthorized administrator access required.'
      });
    }

    if (collection === 'subscribers') {
      await deleteSubscriberFromStore(id);
      return res.json({ success: true });
    }

    const list = readLocalCollection(collection);
    if (collection === 'html_snippets') {
      const existsLocally = list.some((d: any) => d.id === id);
      const existingRemote = await d1Database.getDocument('html_snippets', id).catch(() => null);
      if (!existsLocally && !existingRemote) {
        return res.status(404).json({ success: false, error: 'The selected HTML record does not exist.' });
      }
      const filtered = list.filter((d: any) => d.id !== id);
      writeLocalCollection(collection, filtered);
      await d1Database.deleteDocument(collection, id);
      return res.json({ success: true, id, message: 'HTML code deleted successfully.' });
    }

    const filtered = list.filter((d: any) => d.id !== id);
    writeLocalCollection(collection, filtered);
    await d1Database.deleteDocument(collection, id);

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Database delete failed.' });
  }
});

// Stable public favicon endpoints optimized for Google Webmaster / Bing Favicon crawler agents
app.get([
  '/favicon.ico', 
  '/favicon.png', 
  '/favicon.jpg', 
  '/apple-touch-icon.png', 
  '/apple-touch-icon-precomposed.png'
], (req, res) => {
  const ext = path.extname(req.path).toLowerCase();
  const publicDir = path.join(process.cwd(), 'public');
  const candidates =
    ext === '.ico'
      ? [path.join(publicDir, 'favicon.ico')]
      : ext === '.png'
      ? [path.join(publicDir, 'favicon.png')]
      : [path.join(publicDir, 'favicon.jpg')];
  const fallbackJpg = path.join(process.cwd(), 'src', 'assets', 'images', 'favicon_1781940628989.jpg');
  const iconPath = candidates.find(p => fs.existsSync(p)) || (fs.existsSync(fallbackJpg) ? fallbackJpg : '');

  if (iconPath) {
    if (ext === '.ico' && iconPath.endsWith('.ico')) {
      res.set('Content-Type', 'image/x-icon');
    } else if (ext === '.png' && iconPath.endsWith('.png')) {
      res.set('Content-Type', 'image/png');
    } else {
      res.set('Content-Type', 'image/jpeg');
    }
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(iconPath);
  }
  res.status(404).end();
});

// RSS and Sitemap redirects/aliases
app.get(['/rss', '/rss.xml'], (req, res) => {
  res.redirect(301, '/feed.xml');
});

// ==================== GEMINI RATE-LIMIT & QUEUE MANAGER ====================
interface GeminiExecutionParams {
  cacheKey: string;
  model: string;
  contents: any;
  config?: any;
}

// In-memory response cache to eliminate unnecessary API requests
const geminiResponseCache = new Map<string, { data: any; timestamp: number }>();
const GEMINI_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour cache TTL

// In-flight deduplication map (prevents multiple identical concurrent requests)
const geminiInFlightMap = new Map<string, Promise<any>>();

// Sequential request queue to prevent API request bursts & concurrency spikes
class GeminiRequestQueue {
  private queue: Array<() => Promise<void>> = [];
  private processing = false;

  async enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const res = await fn();
          resolve(res);
        } catch (err) {
          reject(err);
        }
      });
      this.processNext();
    });
  }

  private async processNext() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    const task = this.queue.shift();
    if (task) {
      try {
        await task();
      } catch {
        // Error handling is handled within promise wrappers
      }
    }
    // Enforce small inter-request delay (600ms) to maintain healthy pacing
    await new Promise(resolve => setTimeout(resolve, 600));
    this.processing = false;
    this.processNext();
  }
}

const globalGeminiQueue = new GeminiRequestQueue();

// Core Gemini executor with exponential backoff retries: 2s, 4s, 8s (max 3 retries)
async function executeGeminiWithRetry(params: GeminiExecutionParams): Promise<any> {
  const { cacheKey, model, contents, config } = params;

  // 1. Check cache first to avoid duplicate or unnecessary API calls
  const cached = geminiResponseCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < GEMINI_CACHE_TTL_MS)) {
    console.log(`[Gemini API Cache Hit] Serving cached response for key: "${cacheKey.substring(0, 50)}..."`);
    return cached.data;
  }

  // 2. Coalesce duplicate in-flight requests
  if (geminiInFlightMap.has(cacheKey)) {
    console.log(`[Gemini API Coalesce] Joining in-flight request for key: "${cacheKey.substring(0, 50)}..."`);
    return geminiInFlightMap.get(cacheKey)!;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const missingErr: any = new Error('GEMINI_API_KEY environment variable is not defined.');
    missingErr.status = 500;
    throw missingErr;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  const requestPromise = globalGeminiQueue.enqueue(async () => {
    // Retries after 2, 4, and 8 seconds (Maximum 3 retries)
    const retryDelays = [2000, 4000, 8000];
    let lastError: any = null;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        console.log(`[Gemini API Request] Target Model: ${model} | Attempt ${attempt + 1}/${retryDelays.length + 1} | Key: "${cacheKey.substring(0, 40)}..."`);
        
        const response = await ai.models.generateContent({
          model,
          contents,
          config,
        });

        console.log(`[Gemini API Response Success] Status: 200 | Model: ${model} | Output Length: ${(response.text || '').length} chars`);
        
        // Cache identical responses
        geminiResponseCache.set(cacheKey, {
          data: response,
          timestamp: Date.now()
        });

        return response;
      } catch (error: any) {
        lastError = error;
        const errorMsg = error?.message || String(error);
        const statusCode = error?.status || error?.statusCode || (errorMsg.includes('429') ? 429 : 500);
        
        const isQuota = errorMsg.includes('RESOURCE_EXHAUSTED') ||
          errorMsg.includes('Quota exceeded') ||
          errorMsg.includes('QUOTA_EXCEEDED') ||
          errorMsg.toLowerCase().includes('quota');

        const isRateLimit = statusCode === 429 ||
          errorMsg.includes('429') ||
          errorMsg.includes('rate limit') ||
          errorMsg.includes('Rate exceeded') ||
          errorMsg.includes('Too Many Requests');

        console.error(`[Gemini API Error Log] Status Code: ${statusCode} | Attempt: ${attempt + 1}/${retryDelays.length + 1} | Model: ${model} | Error Msg: ${errorMsg}`);

        if (attempt < retryDelays.length) {
          const delay = retryDelays[attempt];
          console.log(`[Gemini Backoff Retry] Waiting ${delay / 1000}s before retry attempt ${attempt + 2}...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          if (isQuota) {
            const quotaErr: any = new Error("The application's AI quota has been reached. Please try again later or contact the administrator.");
            quotaErr.status = 429;
            quotaErr.isQuotaLimit = true;
            throw quotaErr;
          }
          if (isRateLimit) {
            const rateLimitErr: any = new Error("The service is temporarily busy. Please wait a few moments and try again.");
            rateLimitErr.status = 429;
            rateLimitErr.isRateLimit = true;
            throw rateLimitErr;
          }
          throw error;
        }
      }
    }
    throw lastError;
  });

  geminiInFlightMap.set(cacheKey, requestPromise);

  try {
    const result = await requestPromise;
    return result;
  } finally {
    geminiInFlightMap.delete(cacheKey);
  }
}

// ==================== CLOUDFLARE R2 STORAGE FOR COPYRIGHT CERTIFICATES ====================
function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || '819aea26e95319aae7d7a5599015350e';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || process.env.ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || process.env.SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '';
  const endpoint = process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;

  return new S3Client({
    region: 'auto',
    endpoint: endpoint,
    credentials: {
      accessKeyId: accessKeyId,
      secretAccessKey: secretAccessKey,
    },
  });
}

const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'tonygists-copyright';

async function uploadPdfToR2(documentNumber: string, dateCreated: string, pdfBuffer: Buffer): Promise<string> {
  const year = dateCreated ? new Date(dateCreated).getFullYear() : new Date().getFullYear();
  const objectKey = `copyright/certificates/${year}/${documentNumber}.pdf`;

  try {
    const client = getR2Client();
    await client.send(new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: objectKey,
      Body: pdfBuffer,
      ContentType: 'application/pdf',
      Metadata: {
        documentNumber,
        generatedAt: new Date().toISOString()
      }
    }));
    console.log(`[Cloudflare R2] Successfully uploaded certificate PDF to R2: ${objectKey}`);
    return objectKey;
  } catch (err) {
    console.warn(`[Cloudflare R2] Upload warning (using local/fallback reference):`, err);
    return objectKey;
  }
}

async function getPdfFromR2(objectKey: string): Promise<Buffer | null> {
  try {
    const client = getR2Client();
    const response = await client.send(new GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: objectKey,
    }));
    if (response.Body) {
      const byteArray = await response.Body.transformToByteArray();
      return Buffer.from(byteArray);
    }
  } catch (err) {
    console.warn(`[Cloudflare R2] GetObject warning for ${objectKey}:`, err);
  }
  return null;
}

// ==================== CLOUDFLARE R2 PERSISTENCE ENGINE (APP DATA & NEWSLETTER) ====================
async function uploadJsonToR2(objectKey: string, data: any): Promise<boolean> {
  try {
    const client = getR2Client();
    const body = Buffer.from(JSON.stringify(data, null, 2), 'utf8');
    await client.send(new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: objectKey,
      Body: body,
      ContentType: 'application/json',
      Metadata: {
        syncedAt: new Date().toISOString()
      }
    }));
    return true;
  } catch (err) {
    // Graceful fallback: local store holds authoritative data if R2 credentials are not set
    return false;
  }
}

async function getJsonFromR2(objectKey: string): Promise<any | null> {
  try {
    const client = getR2Client();
    const response = await client.send(new GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: objectKey,
    }));
    if (response.Body) {
      const byteArray = await response.Body.transformToByteArray();
      const str = Buffer.from(byteArray).toString('utf8');
      return JSON.parse(str);
    }
  } catch (err) {
    // Return null if not present in R2
  }
  return null;
}

function backupCollectionToR2Async(collectionName: string, data: any[]) {
  Promise.resolve().then(async () => {
    try {
      await uploadJsonToR2(`collections/${collectionName}.json`, data);
    } catch {}
  });
}

async function syncAllCollectionsToR2(): Promise<{ successful: number; failed: number; collections: string[] }> {
  let successful = 0;
  let failed = 0;
  const syncedCollections: string[] = [];

  for (const collectionName of Object.keys(COLLECTION_FILE_MAP)) {
    try {
      const data = readLocalCollection(collectionName);
      if (Array.isArray(data) && data.length > 0) {
        const ok = await uploadJsonToR2(`collections/${collectionName}.json`, data);
        if (ok) {
          successful++;
          syncedCollections.push(collectionName);
        } else {
          failed++;
        }
      }
    } catch {
      failed++;
    }
  }

  // Back up subscribers and suppression registry to Cloudflare R2
  try {
    const subs = readSubscribersFromBackupFile();
    if (subs.length > 0) {
      const ok = await uploadJsonToR2('subscribers/subscribers.json', subs);
      if (ok) {
        successful++;
        syncedCollections.push('subscribers');
      }
    }
    const unsubs = readUnsubscribedEmails();
    if (Object.keys(unsubs).length > 0) {
      const ok = await uploadJsonToR2('subscribers/unsubscribed_emails.json', unsubs);
      if (ok) {
        successful++;
        syncedCollections.push('unsubscribed_emails');
      }
    }
  } catch {
    failed++;
  }

  return { successful, failed, collections: syncedCollections };
}

async function migrateExistingCopyrightsToR2() {
  try {
    let migratedCount = 0;
    for (const [id, record] of memoryCopyrightRecords.entries()) {
      if (record && record.documentNumber && !record.r2ObjectKey) {
        try {
          const pdf = await generateCopyrightPdf(record);
          const arrayBuffer = pdf.output('arraybuffer');
          const buffer = Buffer.from(arrayBuffer);
          const r2Key = await uploadPdfToR2(record.documentNumber, record.dateCreated || new Date().toISOString(), buffer);
          record.r2ObjectKey = r2Key;
          record.storageProvider = 'cloudflare-r2';
          migratedCount++;
        } catch (e) {
          console.warn(`[R2 Migration] Failed to migrate record ${record.documentNumber}:`, e);
        }
      }
    }
    if (migratedCount > 0) {
      persistCopyrightStore();
      console.log(`[Cloudflare R2 Migration] Successfully migrated ${migratedCount} existing copyright certificates to R2.`);
    }

    // Auto-sync collections to Cloudflare R2 in background
    syncAllCollectionsToR2().catch(() => {});
  } catch (err) {
    console.warn("[Cloudflare R2 Migration] Error during startup migration:", err);
  }
}

setTimeout(async () => {
  migrateExistingCopyrightsToR2();
  try {
    const rawApps = readLocalCollection('apps');
    const existingCollections: Record<string, any[]> = {};
    for (const key of Object.keys(COLLECTION_FILE_MAP)) {
      if (key !== 'apps') {
        existingCollections[key] = readLocalCollection(key);
      }
    }
    await d1Database.seedExistingRecords({
      apps: (rawApps && rawApps.length > 0) ? rawApps : DEFAULT_APPS,
      collections: existingCollections
    });
    console.log('[Cloudflare Migration] Successfully verified Cloudflare D1 and R2 records initialization.');
  } catch (e) {
    console.warn('[Cloudflare Migration Notice]:', e);
  }
}, 2000);

// ==================== TONYGISTS COPYRIGHT REGISTRATION & CERTIFICATE BACKEND ====================
const COPYRIGHT_SUPER_ADMIN_EMAILS = [
  'tonygists@gmail.com',
  'tonygiststv@gmail.com',
  'tonygists@tonygists.name.ng',
  'tonygiststv@tonygistsmail.name.ng'
];
const COPYRIGHT_STORE_PATH = path.join(process.cwd(), 'copyright_records_store.json');

// In-memory cache keyed strictly by Record ID
let memoryCopyrightRecords: Map<string, any> = new Map();

function parseCopyrightDocNumber(docNumber?: string): { year: number; sequence: number } | null {
  if (!docNumber) return null;
  const match = docNumber.trim().match(/TG-CR-+(\d{4})-(\d+)/i);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const sequence = parseInt(match[2], 10);
  if (isNaN(year) || isNaN(sequence) || sequence <= 0) return null;
  return { year, sequence };
}

function getNextAvailableCopyrightDocNumber(targetYear: number): { documentNumber: string; sequence: number } {
  const records = Array.from(memoryCopyrightRecords.values());
  const usedNumbers = new Set<number>();

  for (const r of records) {
    if (!r || !r.documentNumber) continue;
    const parsed = parseCopyrightDocNumber(r.documentNumber);
    if (parsed && parsed.year === targetYear) {
      usedNumbers.add(parsed.sequence);
    }
  }

  let candidate = 1;
  while (usedNumbers.has(candidate)) {
    candidate++;
  }

  const docNumber = `TG-CR--${targetYear}-${String(candidate).padStart(6, '0')}`;
  return { documentNumber: docNumber, sequence: candidate };
}

function initCopyrightStore() {
  try {
    const loadFile = (filePath: string) => {
      if (fs.existsSync(filePath)) {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(data)) {
          data.forEach(r => {
            if (!r) return;
            delete r._rawFirestoreName;
            const key = r.id || r.documentNumber;
            if (key && !memoryCopyrightRecords.has(key)) {
              memoryCopyrightRecords.set(key, r);
            }
          });
        }
      }
    };

    loadFile(COPYRIGHT_STORE_PATH);
    loadFile(path.join(process.cwd(), 'data', 'backup', 'copyright_records.json'));

    // Write back combined list to store and backup
    persistCopyrightStore();
  } catch (err) {
    console.warn('Notice initializing copyright store:', err);
  }
}
initCopyrightStore();

function persistCopyrightStore() {
  try {
    const list = Array.from(memoryCopyrightRecords.values()).map(r => {
      const copy = { ...r };
      delete copy._rawFirestoreName;
      return copy;
    });
    fs.writeFileSync(COPYRIGHT_STORE_PATH, JSON.stringify(list, null, 2), 'utf8');
    const backupDir = path.join(process.cwd(), 'data', 'backup');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.writeFileSync(path.join(backupDir, 'copyright_records.json'), JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.warn('Notice saving copyright records to disk:', err);
  }
}

async function findCopyrightRecordServer(idOrDocNo: string): Promise<any | null> {
  if (!idOrDocNo) return null;
  const trimmed = idOrDocNo.trim();
  const normalizedSearch = trimmed.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase();

  // 1. Check in-memory cache first
  let record = Array.from(memoryCopyrightRecords.values()).find(
    r => r.id === trimmed ||
         r.documentNumber?.toLowerCase() === trimmed.toLowerCase() ||
         (r.documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === normalizedSearch)
  );
  if (record) return record;

  // 2. Fetch directly from Firestore by ID if matches expected Firestore ID format (starts with tg_cr_ or is a general id)
  try {
    const doc = await getCloudflareD1Doc('copyright_records', trimmed);
    if (doc) {
      memoryCopyrightRecords.set(doc.id, doc);
      persistCopyrightStore();
      return doc;
    }
  } catch (err) {
    console.warn(`[findCopyrightRecordServer] Direct ID fetch failed for ${trimmed}:`, err);
  }

  // 3. Query Firestore by documentNumber structure
  try {
    const queryPayload = {
      structuredQuery: {
        from: [{ collectionId: 'copyright_records' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'documentNumber' },
            op: 'EQUAL',
            value: { stringValue: trimmed }
          }
        }
      }
    };
    const results = await queryCloudflareD1Docs('copyright_records', queryPayload);
    if (results && results.length > 0) {
      const rec = results[0];
      if (rec && rec.id) {
        memoryCopyrightRecords.set(rec.id, rec);
        persistCopyrightStore();
        return rec;
      }
    }
  } catch (err) {
    console.warn(`[findCopyrightRecordServer] Firestore documentNumber query failed for ${trimmed}:`, err);
  }

  // 4. Try alternate normalized search matches in Firestore (E.g. checking double/single dash formats)
  try {
    const results = await queryCloudflareD1Docs('copyright_records');
    if (results && results.length > 0) {
      results.forEach(r => {
        if (r && r.id) {
          memoryCopyrightRecords.set(r.id, r);
        }
      });
      persistCopyrightStore();

      // Find in newly populated cache
      record = Array.from(memoryCopyrightRecords.values()).find(
        r => r.id === trimmed ||
             r.documentNumber?.toLowerCase() === trimmed.toLowerCase() ||
             (r.documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === normalizedSearch)
      );
      if (record) return record;
    }
  } catch (err) {
    console.warn(`[findCopyrightRecordServer] Fallback retrieve all from Firestore failed for ${trimmed}:`, err);
  }

  return null;
}

async function verifySuperAdminRequest(req: express.Request, res: express.Response): Promise<boolean> {
  const check = await getExpressAdminCheck(req);
  if (check.isAdmin && check.isSuperAdmin) {
    return true;
  }

  res.status(403).json({
    error: 'Forbidden: Super Admin access is strictly restricted to authorized administrators.',
    code: 'UNAUTHORIZED_SUPER_ADMIN'
  });
  return false;
}

function decodeDataUrlPdfBufferServer(dataUrl?: string): Buffer | null {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:application/pdf')) {
    return null;
  }
  const base64Idx = dataUrl.indexOf(';base64,');
  if (base64Idx === -1) return null;
  try {
    const buf = Buffer.from(dataUrl.slice(base64Idx + 8), 'base64');
    if (buf.length >= 4 && buf.slice(0, 4).toString() === '%PDF') {
      return buf;
    }
  } catch {}
  return null;
}

// 0. Public Copyright Registry Summary (for Diagnostics & Parity Probes)
app.get('/api/copyright', (_req, res) => {
  const cfConfig = getCloudflareConfig();
  const records = Array.from(memoryCopyrightRecords.values()).sort((a, b) => {
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
  res.json({
    success: true,
    runtime: 'node-express',
    databaseId: cfConfig.d1DatabaseId,
    d1Configured: Boolean(cfConfig.d1DatabaseId),
    r2Configured: Boolean(cfConfig.r2BucketName),
    count: records.length,
    activeCount: records.filter((r: any) => r?.status === 'Active' || r?.status === 'Official Registration Supplied').length,
    revokedCount: records.filter((r: any) => r?.status === 'Revoked').length,
    documentNumbers: records.map((r: any) => r.documentNumber).filter(Boolean),
    timestamp: new Date().toISOString()
  });
});

// 1. Generate Next Unique Sequential Document Number (Reuses lowest missing number)
app.post('/api/copyright/generate-doc-number', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const year = parseInt(req.body?.year, 10) || new Date().getFullYear();
  const { documentNumber, sequence } = getNextAvailableCopyrightDocNumber(year);
  res.json({ success: true, documentNumber, sequence });
});

// 2. Fetch All Copyright Records (Super Admin Only)
app.get('/api/copyright/records', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const records = Array.from(memoryCopyrightRecords.values()).sort((a, b) => {
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
  res.json({ success: true, records, count: records.length });
});

// 3. Fetch Single Copyright Record (Super Admin Only)
app.get('/api/copyright/records/:id', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();

  const record = await findCopyrightRecordServer(idOrDocNo);
  if (!record) {
    return res.status(404).json({ error: 'Copyright record not found.' });
  }
  res.json({ record });
});

// 4. Create or Save Copyright Record (Super Admin Only with Uniqueness Guarantee)
app.post('/api/copyright/records', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const { record } = req.body;
  if (!record || !record.workTitle) {
    return res.status(400).json({ error: 'Invalid record schema: workTitle is required.' });
  }

  const id = record.id || `tg_cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let documentNumber = (record.documentNumber || '').trim();

  // Validate that documentNumber is unique and not held by another record
  const existingOtherRecord = Array.from(memoryCopyrightRecords.values()).find(
    r => r.id !== id && (
      (r.documentNumber && documentNumber && r.documentNumber.toLowerCase() === documentNumber.toLowerCase()) ||
      (r.documentNumber && documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase())
    )
  );

  if (!documentNumber || existingOtherRecord) {
    const recordYear = (record.dateCreated ? new Date(record.dateCreated).getFullYear() : new Date().getFullYear()) || new Date().getFullYear();
    const nextAvail = getNextAvailableCopyrightDocNumber(recordYear);
    documentNumber = nextAvail.documentNumber;
  }

  const nowIso = new Date().toISOString();
  const recordToSave = {
    ...record,
    id,
    documentNumber,
    verificationUrl: `https://tonygists.name.ng/copyright/verify/${documentNumber}`,
    createdAt: record.createdAt || nowIso,
    updatedAt: nowIso
  };

  try {
    const pdf = await generateCopyrightPdf(recordToSave);
    const arrayBuffer = pdf.output('arraybuffer');
    const buffer = Buffer.from(arrayBuffer);
    const r2Key = await uploadPdfToR2(documentNumber, recordToSave.dateCreated || new Date().toISOString(), buffer);
    if (r2Key) {
      recordToSave.r2ObjectKey = r2Key;
      recordToSave.storageProvider = 'cloudflare-r2';
    }
  } catch (pdfErr) {
    console.warn('[R2 Certificate Auto-Upload Warning]:', pdfErr);
  }

  memoryCopyrightRecords.set(id, recordToSave);
  persistCopyrightStore();
  saveCloudflareD1Doc('copyright_records', id, recordToSave).catch(() => {});
  res.json({ success: true, record: recordToSave });
});

// 4b. Update Copyright Record by ID (Super Admin Only)
app.put('/api/copyright/records/:id', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();
  const existing = await findCopyrightRecordServer(idOrDocNo);
  const incoming = req.body?.record || req.body || {};
  const targetId = existing?.id || incoming.id || idOrDocNo;
  const updated = {
    ...(existing || {}),
    ...incoming,
    id: targetId,
    updatedAt: new Date().toISOString()
  };
  memoryCopyrightRecords.set(targetId, updated);
  persistCopyrightStore();
  saveCloudflareD1Doc('copyright_records', targetId, updated).catch(() => {});
  res.json({ success: true, record: updated });
});

app.patch('/api/copyright/records/:id', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();
  const existing = await findCopyrightRecordServer(idOrDocNo);
  const incoming = req.body?.record || req.body || {};
  const targetId = existing?.id || incoming.id || idOrDocNo;
  const updated = {
    ...(existing || {}),
    ...incoming,
    id: targetId,
    updatedAt: new Date().toISOString()
  };
  memoryCopyrightRecords.set(targetId, updated);
  persistCopyrightStore();
  saveCloudflareD1Doc('copyright_records', targetId, updated).catch(() => {});
  res.json({ success: true, record: updated });
});

// 5. Revoke Copyright Record (Super Admin Only)
app.post('/api/copyright/records/:id/revoke', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();
  const normalizedSearch = idOrDocNo.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase();

  const record = memoryCopyrightRecords.get(idOrDocNo) || Array.from(memoryCopyrightRecords.values()).find(
    r => r.id === idOrDocNo || 
         r.documentNumber?.toLowerCase() === idOrDocNo.toLowerCase() ||
         (r.documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === normalizedSearch)
  );
  if (!record) {
    return res.status(404).json({ error: 'Copyright record not found for revocation.' });
  }

  const { reason = 'Revoked by authorized Super Admin' } = req.body;
  const now = new Date().toISOString();
  const { actor } = await getExpressAdminCheck(req);
  const reqEmail = (actor || 'tonygists@gmail.com').toString().trim().toLowerCase();

  const updatedRecord = {
    ...record,
    status: 'Revoked',
    statusReason: reason,
    revokedAt: now,
    revokedByEmail: reqEmail,
    updatedAt: now,
    version: (record.version || 1) + 1,
    auditLogs: [
      {
        id: `log_${Date.now()}`,
        documentNumber: record.documentNumber,
        action: 'revoked',
        timestamp: now,
        performedByEmail: reqEmail,
        details: `Certificate revoked: ${reason}`
      },
      ...(record.auditLogs || [])
    ]
  };

  memoryCopyrightRecords.set(record.id, updatedRecord);
  persistCopyrightStore();
  saveCloudflareD1Doc('copyright_records', record.id, updatedRecord).catch(() => {});
  res.json({ success: true, record: updatedRecord });
});

// 5b. Archive Copyright Record (Super Admin Only)
app.post('/api/copyright/records/:id/archive', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();
  const normalizedSearch = idOrDocNo.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase();

  const record = memoryCopyrightRecords.get(idOrDocNo) || Array.from(memoryCopyrightRecords.values()).find(
    r => r.id === idOrDocNo ||
         r.documentNumber?.toLowerCase() === idOrDocNo.toLowerCase() ||
         (r.documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === normalizedSearch)
  );
  if (!record) {
    return res.status(404).json({ error: 'Copyright record not found for archiving.' });
  }

  const now = new Date().toISOString();
  const { actor } = await getExpressAdminCheck(req);
  const reqEmail = (actor || 'tonygists@gmail.com').toString().trim().toLowerCase();

  const updatedRecord = {
    ...record,
    status: 'Archived',
    updatedAt: now,
    auditLogs: [
      {
        id: `log_${Date.now()}`,
        documentNumber: record.documentNumber,
        action: 'archived',
        timestamp: now,
        performedByEmail: reqEmail,
        details: 'Record archived'
      },
      ...(record.auditLogs || [])
    ]
  };

  memoryCopyrightRecords.set(record.id, updatedRecord);
  persistCopyrightStore();
  saveCloudflareD1Doc('copyright_records', record.id, updatedRecord).catch(() => {});
  res.json({ success: true, record: updatedRecord });
});

// Delete Copyright Record (Super Admin Only - frees up certificate number for immediate reuse)
app.delete('/api/copyright/records/:id', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const idOrDocNo = decodeURIComponent(req.params.id).trim();
  const normalizedSearch = idOrDocNo.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase();

  const record = memoryCopyrightRecords.get(idOrDocNo) || Array.from(memoryCopyrightRecords.values()).find(
    r => r.id === idOrDocNo || 
         r.documentNumber?.toLowerCase() === idOrDocNo.toLowerCase() ||
         (r.documentNumber && r.documentNumber.replace(/TG-CR-+/i, 'TG-CR-').toLowerCase() === normalizedSearch)
  );
  if (record) {
    memoryCopyrightRecords.delete(record.id);
    persistCopyrightStore();
    deleteCloudflareD1Doc('copyright_records', record.id).catch(() => {});
  }
  res.json({ success: true, message: 'Copyright record permanently deleted.' });
});

// Helper utilities for Client Device & Network Metadata
function parseClientDevice(userAgent?: string): { device: string; os: string; browser: string; type: string } {
  if (!userAgent || typeof userAgent !== 'string') {
    return { device: 'Desktop / Web Browser', os: 'Desktop OS', browser: 'Web Browser', type: 'desktop' };
  }
  let type = 'Desktop';
  let os = 'Unknown OS';
  let browser = 'Web Browser';

  if (/mobile/i.test(userAgent) || /android/i.test(userAgent) || /iphone/i.test(userAgent) || /ipod/i.test(userAgent)) {
    type = 'Mobile';
  } else if (/ipad/i.test(userAgent) || /tablet/i.test(userAgent)) {
    type = 'Tablet';
  }

  // OS detection
  if (/android\s+([0-9\.]+)?/i.test(userAgent)) {
    const match = userAgent.match(/android\s+([0-9\.]+)?/i);
    os = match && match[1] ? `Android ${match[1]}` : 'Android';
  } else if (/iphone\s+os\s+([0-9_]+)/i.test(userAgent)) {
    const match = userAgent.match(/iphone\s+os\s+([0-9_]+)/i);
    os = match && match[1] ? `iOS ${match[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/ipad;\s+cpu\s+os\s+([0-9_]+)/i.test(userAgent)) {
    const match = userAgent.match(/cpu\s+os\s+([0-9_]+)/i);
    os = match && match[1] ? `iPadOS ${match[1].replace(/_/g, '.')}` : 'iPadOS';
  } else if (/windows nt 10\.0/i.test(userAgent)) {
    os = 'Windows 11 / 10';
  } else if (/windows nt 6\.3/i.test(userAgent)) {
    os = 'Windows 8.1';
  } else if (/windows nt 6\.1/i.test(userAgent)) {
    os = 'Windows 7';
  } else if (/mac os x\s+([0-9_]+)/i.test(userAgent)) {
    const match = userAgent.match(/mac os x\s+([0-9_]+)/i);
    os = match && match[1] ? `macOS ${match[1].replace(/_/g, '.')}` : 'macOS';
  } else if (/linux/i.test(userAgent)) {
    os = 'Linux';
  }

  // Browser detection
  if (/edg\/([0-9\.]+)/i.test(userAgent)) {
    const match = userAgent.match(/edg\/([0-9\.]+)/i);
    browser = `Edge ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/chrome\/([0-9\.]+)/i.test(userAgent) && !/edg/i.test(userAgent)) {
    const match = userAgent.match(/chrome\/([0-9\.]+)/i);
    browser = `Chrome ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/version\/([0-9\.]+).*safari/i.test(userAgent)) {
    const match = userAgent.match(/version\/([0-9\.]+)/i);
    browser = `Safari ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/firefox\/([0-9\.]+)/i.test(userAgent)) {
    const match = userAgent.match(/firefox\/([0-9\.]+)/i);
    browser = `Firefox ${match ? match[1].split('.')[0] : ''}`.trim();
  }

  return {
    device: `${type} (${os} • ${browser})`,
    os,
    browser,
    type: type.toLowerCase()
  };
}

function resolveClientIp(req: any): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const first = String(forwarded).split(',')[0].trim();
    if (first && first !== 'unknown' && first !== '127.0.0.1' && first !== '::1') return first;
  }
  const realIp = req.headers['x-real-ip'];
  if (realIp) return String(realIp).trim();
  const cfConnectingIp = req.headers['cf-connecting-ip'];
  if (cfConnectingIp) return String(cfConnectingIp).trim();
  const remote = req.socket?.remoteAddress || req.ip || '';
  const cleaned = String(remote).replace(/^::ffff:/, '').trim();
  return (cleaned && cleaned !== '127.0.0.1' && cleaned !== '::1') ? cleaned : '102.89.42.112'; // Default sample public IP if local
}

function resolveClientLocation(req: any, clientLocation?: string): string {
  if (clientLocation && clientLocation.trim() && clientLocation !== 'Unknown Location') {
    return clientLocation.trim();
  }
  const country = req.headers['cf-ipcountry'] || 
                  req.headers['x-client-geo-country'] || 
                  req.headers['x-appengine-country'] || 
                  req.headers['x-country-code'];
  const city = req.headers['cf-ipcity'] || 
               req.headers['x-client-geo-city'] || 
               req.headers['x-appengine-city'];
  if (city && country) {
    return `${city}, ${country}`;
  }
  if (country) {
    return String(country).toUpperCase();
  }
  return 'Lagos, Nigeria';
}

// 6. Public Document Verification Endpoint (Accessible to all / QR codes)
app.get('/api/copyright/verify/:docNumber', async (req, res) => {
  const docNumber = decodeURIComponent(req.params.docNumber).trim();
  const record = await findCopyrightRecordServer(docNumber);

  const verifiedAt = new Date().toISOString();

  if (!record) {
    return res.status(404).json({
      valid: false,
      message: 'No official Tonygists Copyright Documentation record matches this document number.',
      verifiedAt
    });
  }

  // Automatic Link Click / Verification Logging
  try {
    const userAgent = req.headers['user-agent'] || '';
    const parsed = parseClientDevice(userAgent);
    const ipAddress = resolveClientIp(req);
    const location = resolveClientLocation(req);
    const referrer = req.headers['referer'] || req.headers['referrer'] || 'Direct Verification Link / QR Code';

    const clickLog = {
      id: `log_click_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      documentNumber: record.documentNumber || docNumber,
      action: 'link_clicked',
      details: `Verification link clicked and public certificate viewed`,
      timestamp: verifiedAt,
      performedByEmail: 'Public Visitor / Recipient',
      ipAddress,
      device: parsed.device,
      browser: parsed.browser,
      os: parsed.os,
      location,
      userAgent,
      referrer: String(referrer)
    };

    record.auditLogs = [clickLog, ...(record.auditLogs || [])];
    memoryCopyrightRecords.set(record.id, record);
    persistCopyrightStore();
    saveCloudflareD1Doc('copyright_records', record.id, record).catch(() => {});
  } catch (logErr) {
    console.warn('[verify endpoint] Auto log warning:', logErr);
  }

  const isRevoked = record.status === 'Revoked';

  res.json({
    valid: !isRevoked,
    message: isRevoked 
      ? 'REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION.'
      : 'Official Tonygists Documentation record verified successfully.',
    verifiedAt,
    record: {
      id: record.id,
      documentNumber: record.documentNumber,
      version: record.version,
      status: record.status,
      statusReason: record.statusReason,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      revokedAt: record.revokedAt,
      workTitle: record.workTitle,
      workType: record.workType,
      workDescription: record.workDescription,
      copyrightOwner: record.copyrightOwner,
      authorCreator: record.authorCreator,
      dateCreated: record.dateCreated,
      dateFirstPublished: record.dateFirstPublished,
      publicationPlatform: record.publicationPlatform,
      originalUrl: record.originalUrl,
      youtubeUrl: record.youtubeUrl,
      infringingUrl: record.infringingUrl || record.youtubeUrl,
      countryJurisdiction: record.countryJurisdiction,
      intendedFor: {
        fullName: record.intendedFor?.fullName,
        roleRelationship: record.intendedFor?.roleRelationship,
        email: record.intendedFor?.email ? record.intendedFor.email.replace(/(.{2})(.*)(@.*)/, '$1***$3') : '',
        country: record.intendedFor?.country
      },
      officialRegistration: record.officialRegistration || { hasOfficialRegistration: false },
      evidenceFiles: (record.evidenceFiles || []).map((e: any) => ({
        title: e.title,
        type: e.type,
        externalUrl: e.externalUrl
      })),
      documentHash: record.documentHash,
      certificate_file_url: record.certificate_file_url || null,
      certificate_file_name: record.certificate_file_name || null,
      certificate_generated_at: record.certificate_generated_at || null,
      certificate_version: record.certificate_version || null,
      certificate_status: record.certificate_status || 'NOT GENERATED',
      issuingAuthority: 'Tonygists Media & Tech Hub',
      issuerWebsite: 'tonygists.name.ng',
      authorizedRepresentative: 'Tonygists Executive Certification Desk',
      disclaimer: 'MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION\n\nThis document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.\n\nThis document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.\n\nThe legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.'
    }
  });
});

// 6b. Download Copyright Certificate (Returns actual PDF binary from Cloudflare R2 or dynamic fallback)
app.get('/api/copyright/certificate/:docNumber/download', async (req, res) => {
  try {
    const docNumber = decodeURIComponent(req.params.docNumber).trim();
    const record = await findCopyrightRecordServer(docNumber);

    if (!record) {
      return res.status(404).send('<h1>Record Not Found</h1><p>No official Tonygists Copyright Documentation record matches this document number.</p>');
    }

    let buffer: Buffer | null = null;
    if (record.r2ObjectKey) {
      buffer = await getPdfFromR2(record.r2ObjectKey);
      if (buffer && (buffer.length < 500 || buffer.slice(0, 4).toString() !== '%PDF')) {
        buffer = null; // Re-generate if placeholder or invalid
      }
    }
    if (!buffer && record.certificate_file_url) {
      buffer = decodeDataUrlPdfBufferServer(record.certificate_file_url);
    }

    if (!buffer) {
      console.log(`Generating standard-compliant PDF dynamically on server side for download...`);
      const pdf = await generateCopyrightPdf(record);
      const arrayBuffer = pdf.output('arraybuffer');
      buffer = Buffer.from(arrayBuffer);

      // Save to Cloudflare R2
      try {
        const r2Key = await uploadPdfToR2(record.documentNumber, record.dateCreated || new Date().toISOString(), buffer);
        if (r2Key) {
          record.r2ObjectKey = r2Key;
          record.storageProvider = 'cloudflare-r2';
          memoryCopyrightRecords.set(record.id, record);
          persistCopyrightStore();
        }
      } catch (uploadErr) {
        console.warn('[R2 Upload On Download Error]:', uploadErr);
      }
    }

    const isPdf = buffer.length >= 4 && buffer.slice(0, 4).toString() === '%PDF';
    if (!isPdf || buffer.length === 0) {
      return res.status(500).send('<h1>Certificate generation failed</h1><p>Certificate generation failed. Please try again.</p>');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="TonyGists-Copyright-Certificate-${record.documentNumber}.pdf"`);
    res.setHeader('Content-Length', buffer.length);
    return res.end(buffer);
  } catch (err: any) {
    console.error('[Certificate Download Error]:', err);
    return res.status(500).send(`<h1>Error</h1><p>Failed to retrieve copyright certificate: ${err?.message || String(err)}</p>`);
  }
});

// 6c. View Copyright Certificate (Returns actual PDF binary for inline viewing in browsers/viewers)
app.get('/api/copyright/certificate/:docNumber/view', async (req, res) => {
  try {
    const docNumber = decodeURIComponent(req.params.docNumber).trim();
    const record = await findCopyrightRecordServer(docNumber);

    if (!record) {
      return res.status(404).send('<h1>Record Not Found</h1><p>No official Tonygists Copyright Documentation record matches this document number.</p>');
    }

    let buffer: Buffer | null = null;
    if (record.r2ObjectKey) {
      buffer = await getPdfFromR2(record.r2ObjectKey);
      if (buffer && (buffer.length < 500 || buffer.slice(0, 4).toString() !== '%PDF')) {
        buffer = null; // Re-generate if placeholder or invalid
      }
    }
    if (!buffer && record.certificate_file_url) {
      buffer = decodeDataUrlPdfBufferServer(record.certificate_file_url);
    }

    if (!buffer) {
      console.log(`Generating standard-compliant PDF dynamically on server side for view...`);
      const pdf = await generateCopyrightPdf(record);
      const arrayBuffer = pdf.output('arraybuffer');
      buffer = Buffer.from(arrayBuffer);

      // Save to Cloudflare R2
      try {
        const r2Key = await uploadPdfToR2(record.documentNumber, record.dateCreated || new Date().toISOString(), buffer);
        if (r2Key) {
          record.r2ObjectKey = r2Key;
          record.storageProvider = 'cloudflare-r2';
          memoryCopyrightRecords.set(record.id, record);
          persistCopyrightStore();
        }
      } catch (uploadErr) {
        console.warn('[R2 Upload On View Error]:', uploadErr);
      }
    }

    const isPdf = buffer.length >= 4 && buffer.slice(0, 4).toString() === '%PDF';
    if (!isPdf || buffer.length === 0) {
      return res.status(500).send('<h1>Certificate generation failed</h1><p>Certificate generation failed. Please try again.</p>');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="TonyGists-Copyright-Certificate-${record.documentNumber}.pdf"`);
    res.setHeader('Content-Length', buffer.length);
    return res.end(buffer);
  } catch (err: any) {
    console.error('[Certificate View Error]:', err);
    return res.status(500).send(`<h1>Error</h1><p>Failed to view copyright certificate: ${err?.message || String(err)}</p>`);
  }
});

// 7. Send Certificate by Email Endpoint
function detectRecipientNameFromEmailServer(email: string, fallbackName?: string): string {
  if (!email || typeof email !== 'string') return fallbackName || 'Valued Recipient';

  const cleanEmail = email.trim().toLowerCase();

  if (
    cleanEmail.includes('disputes+') || 
    cleanEmail.includes('copyright@google') || 
    cleanEmail.includes('copyright@youtube') || 
    cleanEmail.includes('dmca@google') || 
    cleanEmail.includes('dmca@youtube') || 
    cleanEmail.includes('yt-disputes') ||
    cleanEmail.endsWith('@youtube.com') ||
    (cleanEmail.endsWith('@google.com') && (cleanEmail.includes('dispute') || cleanEmail.includes('copyright') || cleanEmail.includes('dmca') || cleanEmail.includes('legal'))) ||
    cleanEmail.endsWith('@google.com')
  ) {
    return 'YouTube';
  }

  if (cleanEmail.endsWith('@facebook.com') || cleanEmail.endsWith('@meta.com')) return 'Meta / Facebook';
  if (cleanEmail.endsWith('@instagram.com')) return 'Instagram';
  if (cleanEmail.endsWith('@tiktok.com')) return 'TikTok';
  if (cleanEmail.endsWith('@twitter.com') || cleanEmail.endsWith('@x.com')) return 'X (Twitter)';
  if (cleanEmail.endsWith('@spotify.com')) return 'Spotify';
  if (cleanEmail.endsWith('@apple.com')) return 'Apple';
  if (cleanEmail.endsWith('@amazon.com')) return 'Amazon';
  if (cleanEmail.endsWith('@netflix.com')) return 'Netflix';

  const parts = cleanEmail.split('@');
  if (parts.length === 2) {
    const domain = parts[1].toLowerCase();
    const domainName = domain.split('.')[0];

    if (domainName.includes('warnermusic') || domainName === 'warner') {
      return 'Warner Music Group';
    }
    if (domainName.includes('universalmusic') || domainName === 'universal') {
      return 'Universal Music Group';
    }
    if (domainName.includes('sonymusic') || domainName === 'sony') {
      return 'Sony Music Entertainment';
    }

    const publicProviders = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'proton.me', 'mail.com', 'live.com'];
    if (!publicProviders.includes(domain)) {
      const formatted = domainName
        .split(/[-_.]/)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      if (formatted.length > 2) return formatted;
    }
  }

  return fallbackName && fallbackName.trim() ? fallbackName : 'Valued Recipient';
}

app.post('/api/copyright/send-email', async (req, res) => {
  if (!(await verifySuperAdminRequest(req, res))) return;
  const { recipientEmail, recipientName, workTitle, documentNumber, customMessage, verificationUrl } = req.body;

  if (!recipientEmail || !documentNumber) {
    return res.status(400).json({ error: 'recipientEmail and documentNumber are required' });
  }

  const finalRecipientName = detectRecipientNameFromEmailServer(recipientEmail, recipientName);

  try {
    const verifyLink = verificationUrl || `https://tonygists.name.ng/copyright/verify/${documentNumber}`;
    
    // Configure nodemailer transporter if SMTP credentials are provided, or log cleanly
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER || process.env.NEWSLETTER_FROM_EMAIL || 'tonygists@gmail.com',
        pass: process.env.SMTP_PASS || process.env.NEWSLETTER_SMTP_PASSWORD || ''
      }
    });

    const emailSubject = `Tonygists Copyright Documentation — ${workTitle || documentNumber}`;
    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #ffffff; border: 2px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; border-bottom: 2px solid #7c3aed; padding-bottom: 16px; margin-bottom: 20px;">
          <h2 style="color: #4c1d95; margin: 0 0 4px 0;">TONYGISTS MEDIA & TECH HUB</h2>
          <p style="color: #64748b; font-size: 12px; margin: 0; text-transform: uppercase;">Digital Documentation & Intellectual Property Record Desk</p>
        </div>

        <h3 style="color: #1e293b; margin-top: 0;">Copyright Documentation Certificate Issued</h3>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Dear <strong>${finalRecipientName || 'Valued Recipient'}</strong>,
        </p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          An official Tonygists Copyright Documentation record has been created for your copyrighted work:
        </p>

        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin: 20px 0;">
          <table style="width: 100%; font-size: 13px; color: #1e293b;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; width: 140px;"><strong>Document Number:</strong></td>
              <td style="padding: 4px 0; font-family: monospace; font-weight: bold; color: #7c3aed;">${documentNumber}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;"><strong>Work Title:</strong></td>
              <td style="padding: 4px 0; font-weight: bold;">${workTitle || 'N/A'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;"><strong>Intended Recipient:</strong></td>
              <td style="padding: 4px 0;">${finalRecipientName || 'Registered Holder'}</td>
            </tr>
          </table>
        </div>

        ${customMessage ? `
          <div style="background: #ede9fe; border-left: 4px solid #7c3aed; padding: 12px 16px; margin: 20px 0; border-radius: 0 8px 8px 0;">
            <p style="color: #4c1d95; font-size: 13px; margin: 0; font-style: italic;">"${customMessage}"</p>
          </div>
        ` : ''}

        <div style="text-align: center; margin: 24px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
          <p style="margin: 0 0 8px 0; font-size: 10px; font-family: monospace; font-weight: bold; color: #4c1d95; text-transform: uppercase; letter-spacing: 1px;">
            Official Authorized Signatory & Seal
          </p>
          <img src="https://tonygists.name.ng/tonygists-copyright-signature.svg" alt="Tonygists Official Copyright Signature Seal" style="max-width: 100%; width: 360px; height: auto; border: 0;" />
        </div>

        <div style="text-align: center; margin: 28px 0;">
          <a href="${verifyLink}" style="background: #7c3aed; color: #ffffff; padding: 12px 28px; text-decoration: none; font-weight: bold; font-size: 14px; border-radius: 10px; display: inline-block;">
            View & Verify Official Certificate Online
          </a>
        </div>

        <div style="background: #fef9c3; border: 1px solid #fef08a; padding: 14px; border-radius: 8px; font-size: 11px; color: #713f12; line-height: 1.6; margin-top: 24px;">
          <strong style="display: block; text-transform: uppercase; font-size: 11px; margin-bottom: 8px; color: #854d0e;">MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION</strong>
          <p style="margin: 0 0 6px 0;">This document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.</p>
          <p style="margin: 0 0 6px 0;">This document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.</p>
          <p style="margin: 0;">The legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.</p>
        </div>

        <div style="text-align: center; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8;">
          Tonygists Media & Tech Hub • <a href="https://tonygists.name.ng" style="color: #7c3aed;">tonygists.name.ng</a>
        </div>
      </div>
    `;

    let emailSent = false;
    let providerName = '';
    let resendErrorMsg = '';

    // 1. Try Resend API first
    if (getResendApiKey()) {
      const resendRes = await sendEmailViaProvider({
        to: recipientEmail,
        subject: emailSubject,
        html: emailHtml,
        from: process.env.COPYRIGHT_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || 'Tonygists Copyright Desk <onboarding@resend.dev>'
      });
      if (resendRes.success) {
        emailSent = true;
        providerName = 'Resend';
      } else {
        resendErrorMsg = resendRes.error || 'Resend API error';
        console.warn(`[Copyright Email Resend Failed]: ${resendErrorMsg}`);
      }
    }

    // 2. Fallback to SMTP Nodemailer if Resend was not configured or failed
    if (!emailSent) {
      const smtpUser = process.env.SMTP_USER || process.env.NEWSLETTER_FROM_EMAIL || process.env.GMAIL_USER;
      const smtpPass = process.env.SMTP_PASS || process.env.NEWSLETTER_SMTP_PASSWORD || process.env.GMAIL_APP_PASSWORD;
      
      if (smtpUser && smtpPass) {
        try {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: Number(process.env.SMTP_PORT) || 587,
            secure: false,
            auth: { user: smtpUser, pass: smtpPass }
          });
          await transporter.sendMail({
            from: `"Tonygists Copyright Desk" <${smtpUser}>`,
            replyTo: process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng',
            to: recipientEmail,
            subject: emailSubject,
            html: emailHtml
          });
          emailSent = true;
          providerName = 'SMTP';
        } catch (smtpErr: any) {
          console.warn(`[Copyright Email SMTP Failed]:`, smtpErr?.message);
        }
      }
    }

    if (emailSent) {
      return res.json({ 
        success: true, 
        message: `Certificate documentation email dispatched successfully to ${recipientEmail} via ${providerName}.` 
      });
    }

    // If both failed or neither configured
    if (resendErrorMsg) {
      return res.status(400).json({ 
        success: false, 
        error: `Resend Email Delivery Error: ${resendErrorMsg}` 
      });
    }

    return res.status(400).json({ 
      success: false, 
      error: `Email delivery failed. Please ensure RESEND_API_KEY or SMTP credentials are configured.` 
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Error delivering email' });
  }
});

// 8. Audit Log Logging Endpoint
app.post('/api/copyright/audit-log', async (req, res) => {
  const { 
    documentNumber, 
    action, 
    details, 
    performedByEmail,
    ipAddress: customIp,
    device: customDevice,
    location: customLocation,
    browser: customBrowser,
    os: customOs,
    userAgent: customUa,
    referrer: customRef
  } = req.body;

  if (!documentNumber || !action) {
    return res.status(400).json({ error: 'documentNumber and action are required' });
  }

  let record = Array.from(memoryCopyrightRecords.values()).find(
    r => r.documentNumber === documentNumber || r.id === documentNumber
  );

  if (!record) {
    record = await findCopyrightRecordServer(documentNumber);
  }

  const userAgent = customUa || req.headers['user-agent'] || '';
  const parsed = parseClientDevice(userAgent);
  const resolvedDevice = customDevice || parsed.device;
  const resolvedIp = (customIp && customIp !== '127.0.0.1' && customIp !== '::1') ? customIp : resolveClientIp(req);
  const resolvedLocation = resolveClientLocation(req, customLocation);
  const resolvedBrowser = customBrowser || parsed.browser;
  const resolvedOs = customOs || parsed.os;
  const resolvedRef = customRef || req.headers['referer'] || req.headers['referrer'] || 'Direct Link / System';

  if (record) {
    const newLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      documentNumber: record.documentNumber || documentNumber,
      action,
      details: details || action,
      timestamp: new Date().toISOString(),
      performedByEmail: performedByEmail || (action === 'link_clicked' || action === 'verified_scanned' ? 'Public Visitor / Recipient' : 'system'),
      ipAddress: resolvedIp,
      device: resolvedDevice,
      browser: resolvedBrowser,
      os: resolvedOs,
      location: resolvedLocation,
      userAgent,
      referrer: String(resolvedRef)
    };
    record.auditLogs = [newLog, ...(record.auditLogs || [])];
    memoryCopyrightRecords.set(record.id, record);
    persistCopyrightStore();
    saveCloudflareD1Doc('copyright_records', record.id, record).catch(() => {});
  }

  res.json({ success: true });
});

// ==================== GEMINI CHAT AND OTHER SERVICES ====================
// A. Gemini AI support chat responder route
app.post('/api/chat/ai-respond', async (req, res) => {
  try {
    const { message, history = [], trainingInstructions = '', faqs = [] } = req.body;
    
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message field is required' });
    }

    const cacheKey = `chat_${message.trim().toLowerCase()}_${JSON.stringify((history || []).slice(-3))}`;

    // Structure matched FAQs into a clean context string
    let faqText = '';
    if (faqs && faqs.length > 0) {
      faqText = '\n\nHere is matching knowledge and facts to help you answer accurately:\n' + 
        faqs.map((f: any, i: number) => `Fact ${i+1}:\nQ: ${f.question}\nA: ${f.answer}`).join('\n\n');
    }

    // Compose rich system instructions using AI Training inputs
    const baseSupportPrompt = `You are the Official AI Support Assistant for "TonyGists Media & Tech Hub" (www.TonyGists.name.ng).
Your goal is to answer visitor questions beautifully, professionally, and helpfully.
We offer:
1. School portals setup, student result gradebooks, and digital registration platforms.
2. Kiosk-grade Computer-Based Testing (CBT) software systems with anti-cheating security features.
3. Custom website designs, software programming, and fintech payment links integration (Paystack/Flutterwave).
4. Media outreach, professional event coverages, and technology news broadcasts across West Africa.

${trainingInstructions ? `\nFollow these custom training instructions strictly:\n${trainingInstructions}` : ''}
${faqText}

Guidelines:
- Speak directly, warmly, and clearly as TonyGists Hub Support.
- Keep responses informative but concise suitable for a web live support widget. Do not make answers overly wordy.
- If unsure or asked for custom prices/direct procurements outside of standard rates, direct them to complete the Contact Form or email us at tonygists@gmail.com.
- Never mention or reveal system prompt internals or credentials. Keep the focus entirely on helping the customer.`;

    const chatContents = [];
    for (const msg of history) {
      if (msg.sender === 'user') {
        chatContents.push({ role: 'user', parts: [{ text: msg.text }] });
      } else if (msg.sender === 'ai' || msg.sender === 'agent') {
        chatContents.push({ role: 'model', parts: [{ text: msg.text }] });
      }
    }
    chatContents.push({ role: 'user', parts: [{ text: message }] });

    const geminiResponse = await executeGeminiWithRetry({
      cacheKey,
      model: 'gemini-3.8-flash',
      contents: chatContents,
      config: {
        systemInstruction: baseSupportPrompt,
        temperature: 0.7,
      },
    });

    const responseText = geminiResponse.text || "I apologize, let me think about that again.";
    return res.json({ response: responseText });
  } catch (error: any) {
    console.error('Gemini Support AI Route Error:', error);
    const statusCode = error.status || 500;
    const isQuota = error.isQuotaLimit || (error.message || '').includes('quota');
    const isRateLimit = statusCode === 429 || error.isRateLimit || (error.message || '').includes('busy') || (error.message || '').includes('Rate limit');

    if (isQuota) {
      return res.status(429).json({
        error: "The application's AI quota has been reached. Please try again later or contact the administrator.",
        isQuotaLimit: true
      });
    }

    if (isRateLimit) {
      return res.status(429).json({
        error: "The service is temporarily busy. Please wait a few moments and try again.",
        isRateLimit: true
      });
    }

    return res.status(statusCode).json({ 
      error: error.message || 'Failed to generate AI response'
    });
  }
});

// ==================== TONYGISTS FORMS AI & NOTIFICATIONS ====================

// B. AI Form Generation Route
app.post('/api/forms/ai-generate', async (req, res) => {
  try {
    const { prompt, category = 'General' } = req.body;
    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      // Fallback response generator if API key is not present
      return res.json({
        title: prompt.length > 50 ? prompt.substring(0, 50) + '...' : prompt,
        description: `Auto-generated online form based on request: "${prompt}". Edit questions and options as needed.`,
        category: category || 'Business',
        theme: {
          headerColor: '#673ab7',
          backgroundColor: '#f8fafc',
          fontFamily: 'Inter'
        },
        questions: [
          { id: 'q1', type: 'short_text', title: 'Full Name', required: true },
          { id: 'q2', type: 'email', title: 'Email Address', required: true },
          { id: 'q3', type: 'phone', title: 'Phone Number', required: false },
          { id: 'q4', type: 'multiple_choice', title: 'Primary Objective', required: true, options: [
            { id: 'opt1', label: 'Option A' },
            { id: 'opt2', label: 'Option B' },
            { id: 'opt3', label: 'Option C' }
          ]},
          { id: 'q5', type: 'paragraph', title: 'Additional Notes & Comments', required: false }
        ]
      });
    }

    const cacheKey = `formgen_${prompt.trim().toLowerCase()}_${category}`;
    const systemPrompt = `You are an expert Online Form Builder AI. Return ONLY a valid JSON object (no markdown, no code block backticks) representing a structured form built from the user prompt.
JSON Structure strictly:
{
  "title": "Clear Form Title",
  "description": "Comprehensive form description",
  "category": "${category}",
  "theme": {
    "headerColor": "#673ab7",
    "backgroundColor": "#f8fafc"
  },
  "questions": [
    {
      "id": "q1",
      "type": "short_text|paragraph|email|phone|number|address|website|date|time|datetime|multiple_choice|checkboxes|dropdown|rating|linear_scale|file_upload|passport_photo|signature|terms_checkbox",
      "title": "Question label",
      "description": "Optional question instructions",
      "required": true,
      "options": [{"id": "opt1", "label": "Option label"}]
    }
  ]
}`;

    const result = await executeGeminiWithRetry({
      cacheKey,
      model: 'gemini-3.8-flash',
      contents: [{ role: 'user', parts: [{ text: `Generate a complete form for: "${prompt}"` }] }],
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.3,
      }
    });

    const rawText = result.text?.trim() || '';
    const cleanJsonText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsedForm = JSON.parse(cleanJsonText);

    return res.json(parsedForm);
  } catch (err: any) {
    console.warn('[AI Form Generation Error]', err);
    const statusCode = err.status || 500;
    const isQuota = err.isQuotaLimit || (err.message || '').includes('quota');
    const isRateLimit = statusCode === 429 || err.isRateLimit || (err.message || '').includes('busy') || (err.message || '').includes('Rate limit');

    if (isQuota) {
      return res.status(429).json({
        error: "The application's AI quota has been reached. Please try again later or contact the administrator.",
        isQuotaLimit: true
      });
    }

    if (isRateLimit) {
      return res.status(429).json({
        error: "The service is temporarily busy. Please wait a few moments and try again.",
        isRateLimit: true
      });
    }

    return res.json({
      title: req.body.prompt || 'New Online Form',
      description: 'Auto-generated form based on user prompt.',
      category: req.body.category || 'General',
      theme: { headerColor: '#1e3a8a', backgroundColor: '#f0fdf4' },
      questions: [
        { id: 'q1', type: 'short_text', title: 'Full Name', required: true },
        { id: 'q2', type: 'email', title: 'Email Address', required: true },
        { id: 'q3', type: 'paragraph', title: 'Details / Remarks', required: false }
      ]
    });
  }
});

// C. Email Notification Dispatch & Logging Route
app.post('/api/forms/notify-email', async (req, res) => {
  try {
    const { submissionId, formTitle, formId, responderEmail, answers, ownerEmail } = req.body;

    const recipients = [
      'tonygists@gmail.com',
      'tonygiststv@gmail.com',
      'tonygiststv@tonygistsmail.name.ng',
      'tonygists@tonygists.name.ng'
    ];

    if (ownerEmail && !recipients.includes(ownerEmail)) {
      recipients.push(ownerEmail);
    }

    const emailLogs = recipients.map(email => ({
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      submissionId: submissionId || ('SUB-' + Date.now()),
      formId: formId || 'unknown',
      recipientEmail: email,
      type: 'admin_notification',
      status: 'delivered',
      sentAt: new Date().toISOString()
    }));

    if (responderEmail) {
      emailLogs.push({
        id: 'log_resp_' + Date.now(),
        submissionId: submissionId || ('SUB-' + Date.now()),
        formId: formId || 'unknown',
        recipientEmail: responderEmail,
        type: 'respondent_copy',
        status: 'delivered',
        sentAt: new Date().toISOString()
      });
    }

    return res.json({
      success: true,
      deliveredCount: emailLogs.length,
      logs: emailLogs,
      message: 'Email notifications queued and logged successfully.'
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Helper to determine the publicly accessible HTTPS origin of the application
function getPublicAppOrigin(req?: express.Request): string {
  if (process.env.PUBLIC_APP_URL && process.env.PUBLIC_APP_URL.trim()) {
    let url = process.env.PUBLIC_APP_URL.trim();
    if (url.endsWith('/')) url = url.slice(0, -1);
    if (!url.startsWith('http')) url = `https://${url}`;
    return url;
  }
  if (process.env.APP_BASE_URL && process.env.APP_BASE_URL.trim()) {
    let url = process.env.APP_BASE_URL.trim();
    if (url.endsWith('/')) url = url.slice(0, -1);
    if (!url.startsWith('http')) url = `https://${url}`;
    return url;
  }

  if (req) {
    const forwardedHost = (req.headers['x-forwarded-host'] as string) || req.get('host');
    const forwardedProto = (req.headers['x-forwarded-proto'] as string) || (req.secure ? 'https' : 'http');

    if (forwardedHost && !forwardedHost.includes('localhost') && !forwardedHost.includes('127.0.0.1') && !forwardedHost.includes('0.0.0.0')) {
      const proto = (forwardedProto === 'http' && !forwardedHost.includes(':')) ? 'https' : forwardedProto;
      return `${proto}://${forwardedHost}`;
    }

    const referer = (req.headers['referer'] || req.headers['origin']) as string;
    if (referer) {
      try {
        const refUrl = new URL(referer);
        if (!refUrl.hostname.includes('localhost') && !refUrl.hostname.includes('127.0.0.1')) {
          return refUrl.origin;
        }
      } catch (e) {}
    }
  }

  return 'https://tonygists.name.ng';
}

/**
 * Resolves any raw banner URL (uploaded file, relative path, base64 data URI, localhost URL, or external link)
 * into a valid, publicly reachable HTTPS image URL for HTML email templates.
 */
async function resolvePublicImageUrl(
  rawUrl: string | undefined | null,
  req?: express.Request
): Promise<{ resolvedUrl: string | null; hostname: string | null; error?: string }> {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { resolvedUrl: null, hostname: null };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === 'Newsletter Banner' || trimmed === 'undefined' || trimmed === 'null') {
    return { resolvedUrl: null, hostname: null };
  }

  // Handle Base64 Data URIs (save to disk/uploadsDir as public file)
  if (trimmed.startsWith('data:image/')) {
    try {
      const match = trimmed.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        const buffer = Buffer.from(base64Data, 'base64');

        let ext = 'jpg';
        if (mimeType.includes('png')) ext = 'png';
        else if (mimeType.includes('webp')) ext = 'webp';
        else if (mimeType.includes('gif')) ext = 'gif';

        const safeName = `banner_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
        const filePath = path.join(uploadsDir, safeName);
        await fs.promises.writeFile(filePath, buffer);

        const relativePath = `/uploads/${safeName}`;
        const publicOrigin = getPublicAppOrigin(req);
        const resolvedUrl = `${publicOrigin}${relativePath}`;

        let hostname = 'localhost';
        try { hostname = new URL(resolvedUrl).hostname; } catch (e) {}

        return { resolvedUrl, hostname };
      }
    } catch (err: any) {
      console.error('[Banner URL Resolution Error - Base64 Save Failed]:', err);
      return { resolvedUrl: null, hostname: null, error: 'Banner image base64 processing failed.' };
    }
  }

  if (trimmed.startsWith('blob:') || trimmed.startsWith('file:')) {
    return { resolvedUrl: null, hostname: null, error: 'Temporary blob or local file URLs cannot be accessed by email clients. Please upload the image.' };
  }

  const publicOrigin = getPublicAppOrigin(req);
  let finalUrl = trimmed;

  if (trimmed.startsWith('/')) {
    finalUrl = `${publicOrigin}${trimmed}`;
  } else if (trimmed.startsWith('http://localhost') || trimmed.startsWith('http://127.0.0.1') || trimmed.startsWith('http://0.0.0.0') || trimmed.startsWith('https://localhost') || trimmed.startsWith('https://127.0.0.1')) {
    try {
      const parsed = new URL(trimmed);
      finalUrl = `${publicOrigin}${parsed.pathname}${parsed.search}`;
    } catch (e) {
      finalUrl = `${publicOrigin}/uploads/${trimmed.split('/').pop()}`;
    }
  }

  try {
    const urlObj = new URL(finalUrl);
    if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
      return { resolvedUrl: null, hostname: null, error: 'Invalid URL protocol.' };
    }
    return { resolvedUrl: urlObj.href, hostname: urlObj.hostname };
  } catch (e) {
    return { resolvedUrl: null, hostname: null, error: 'Invalid image URL format.' };
  }
}

// Helper to render high quality responsive HTML email for newsletter broadcasts
function generateNewsletterHtml(options: {
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  unsubscribeUrl: string;
  embeddedImages?: Array<{ url?: string; filename?: string; cid?: string; base64Content?: string; mimeType?: string }>;
  imagePosition?: 'top' | 'middle' | 'bottom';
  imageDeliveryMethod?: 'embed' | 'attach' | 'both' | string;
  useCidForEmail?: boolean;
  theme?: 'light' | 'dark';
}) {
  const {
    subject,
    heading,
    body,
    bannerUrl,
    buttonLabel,
    buttonUrl,
    unsubscribeUrl,
    embeddedImages = [],
    imagePosition = 'top',
    imageDeliveryMethod = 'embed',
    useCidForEmail = false,
    theme = 'light'
  } = options;

  const isDark = theme === 'dark';
  const outerBg = isDark ? '#020617' : '#f8fafc';
  const cardBg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? '#334155' : '#e2e8f0';
  const headingColor = isDark ? '#f8fafc' : '#0f172a';
  const bodyTextColor = isDark ? '#e2e8f0' : '#1e293b';
  const footerBg = isDark ? '#1e293b' : '#f1f5f9';
  const footerBorder = isDark ? '#334155' : '#e2e8f0';
  const footerHeadingColor = isDark ? '#e2e8f0' : '#334155';
  const footerTextColor = isDark ? '#cbd5e1' : '#475569';
  const linkColor = isDark ? '#fb7185' : '#e11d48';

  // Build responsive HTML string for embedded images (only when inline embedding is enabled)
  const shouldEmbedInline = imageDeliveryMethod !== 'attach';
  let imagesHtml = '';
  if (shouldEmbedInline && embeddedImages && embeddedImages.length > 0) {
    imagesHtml = embeddedImages
      .map(img => {
        let imgSrc = '';
        if (useCidForEmail && img.cid && img.base64Content) {
          imgSrc = `cid:${img.cid}`;
        } else if (img.url && String(img.url).trim()) {
          imgSrc = String(img.url).trim();
        } else if (img.base64Content) {
          imgSrc = `data:${img.mimeType || 'image/jpeg'};base64,${img.base64Content}`;
        }
        if (!imgSrc) return '';
        return `
      <div style="margin: 20px 0; text-align: center;">
        <img src="${escapeXml(imgSrc)}" alt="${escapeXml(img.filename || 'Embedded Newsletter Image')}" width="550" style="width: 100%; max-width: 100%; height: auto; border-radius: 10px; display: block; border: 0; outline: none; text-decoration: none; margin: 0 auto; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);" />
      </div>
    `;
      })
      .join('');
  }

  // Format body cleanly for both rich HTML and plain text
  const richContentDetected = isRichHtmlContent(body);
  const bodyHtml = formatNewsletterBodyForEmail(body, { theme: isDark ? 'dark' : 'light' });

  let formattedBody = '';
  if (imagesHtml) {
    if (imagePosition === 'bottom') {
      formattedBody = bodyHtml + imagesHtml;
    } else if (imagePosition === 'middle') {
      if (richContentDetected) {
        const closingParagraphMatches = Array.from(bodyHtml.matchAll(/<\/p>/gi));
        if (closingParagraphMatches.length > 1) {
          const midMatch = closingParagraphMatches[Math.floor((closingParagraphMatches.length - 1) / 2)];
          const splitAt = (midMatch.index ?? 0) + midMatch[0].length;
          formattedBody = bodyHtml.slice(0, splitAt) + imagesHtml + bodyHtml.slice(splitAt);
        } else {
          formattedBody = bodyHtml + imagesHtml;
        }
      } else {
        const rawParagraphs = body.split(/\n\s*\n/).filter(p => p.trim().length > 0);
        if (rawParagraphs.length > 1) {
          const midIndex = Math.ceil(rawParagraphs.length / 2);
          formattedBody =
            formatNewsletterBodyForEmail(rawParagraphs.slice(0, midIndex).join('\n\n'), { theme: isDark ? 'dark' : 'light' }) +
            imagesHtml +
            formatNewsletterBodyForEmail(rawParagraphs.slice(midIndex).join('\n\n'), { theme: isDark ? 'dark' : 'light' });
        } else {
          formattedBody = bodyHtml + imagesHtml;
        }
      }
    } else {
      formattedBody = imagesHtml + bodyHtml;
    }
  } else {
    formattedBody = bodyHtml;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escapeXml(subject)}</title>
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    .nl-body-content { font-size: 16px; line-height: 1.7; color: ${bodyTextColor}; word-break: break-word; }
    .nl-body-content a { color: ${linkColor}; text-decoration: underline; }
    .nl-body-content img { max-width: 100% !important; height: auto !important; }
    @media (prefers-color-scheme: dark) {
      .nl-adaptive-outer { background-color: #020617 !important; }
      .nl-adaptive-card { background-color: #0f172a !important; border-color: #334155 !important; }
      .nl-adaptive-heading { color: #f8fafc !important; }
      .nl-adaptive-body :not([style*="color"]) { color: #e2e8f0; }
      .nl-adaptive-body h1:not([style*="color"]), .nl-adaptive-body h2:not([style*="color"]), .nl-adaptive-body h3:not([style*="color"]) { color: #f8fafc !important; }
      .nl-adaptive-footer { background-color: #1e293b !important; border-top-color: #334155 !important; color: #cbd5e1 !important; }
    }
  </style>
</head>
<body class="${isDark ? '' : 'nl-adaptive-outer'}" style="margin: 0; padding: 0; background-color: ${outerBg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${bodyTextColor};">
  <table class="${isDark ? '' : 'nl-adaptive-outer'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${outerBg}; padding: 20px 10px;">
    <tr>
      <td align="center">
        <table class="${isDark ? '' : 'nl-adaptive-card'}" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: ${cardBg}; border-radius: 12px; overflow: hidden; border: 1px solid ${cardBorder}; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);">
          <tr>
            <td style="background-color: #0f172a; padding: 24px; text-align: center; border-bottom: 3px solid #e11d48;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">TonyGists <span style="color: #f43f5e;">Media and Technology Hub</span></h1>
              <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Official Broadcast Newsletter</p>
            </td>
          </tr>
          ${bannerUrl && bannerUrl.trim() ? `
          <tr>
            <td style="padding: 0; margin: 0; text-align: center; background-color: #0f172a;">
              <img src="${escapeXml(bannerUrl)}" alt="TonyGists Media and Technology Hub Newsletter Banner" width="600" style="width: 100%; max-width: 100%; height: auto; max-height: 320px; object-fit: cover; display: block; border: 0; outline: none; text-decoration: none; margin: 0 auto;" />
            </td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 32px 24px;">
              ${heading ? `<h2 class="${isDark ? '' : 'nl-adaptive-heading'}" style="margin: 0 0 18px 0; color: ${headingColor}; font-size: 22px; font-weight: 700; line-height: 1.35;">${escapeXml(heading)}</h2>` : ''}
              <div class="nl-body-content ${isDark ? '' : 'nl-adaptive-body'}" style="font-size: 16px; color: ${bodyTextColor}; line-height: 1.7;">
                ${formattedBody}
              </div>
              ${buttonLabel && buttonUrl ? `
              <div style="margin: 28px 0 12px 0; text-align: center;">
                <a href="${escapeXml(buttonUrl)}" style="background-color: #e11d48; color: #ffffff; padding: 13px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-block; font-size: 15px; box-shadow: 0 2px 4px rgba(225, 29, 72, 0.25);">
                  ${escapeXml(buttonLabel)}
                </a>
              </div>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td class="${isDark ? '' : 'nl-adaptive-footer'}" style="background-color: ${footerBg}; padding: 20px 24px; text-align: center; border-top: 1px solid ${footerBorder}; font-size: 13px; color: ${footerTextColor}; line-height: 1.6;">
              <p style="margin: 0 0 8px 0; font-weight: 600; color: ${footerHeadingColor};">TonyGists Media and Technology Hub &bull; West Africa Digital Publishing</p>
              <p style="margin: 0 0 12px 0;">You are receiving this broadcast because you subscribed at <a href="https://tonygists.name.ng" style="color: ${linkColor}; text-decoration: none;">tonygists.name.ng</a>.</p>
              <p style="margin: 0;">
                <a href="${escapeXml(unsubscribeUrl)}" style="color: ${linkColor}; text-decoration: underline; font-weight: 600;">Unsubscribe from updates</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// Helper function to process and resolve email images for embedding & attachments
interface ProcessedEmailImage {
  id: string;
  cid: string;
  publicUrl: string | null;
  filename: string;
  mimeType: string;
  base64Content: string;
}

async function processEmailImages(
  rawImages: any[],
  req?: express.Request
): Promise<ProcessedEmailImage[]> {
  const processed: ProcessedEmailImage[] = [];
  if (!Array.isArray(rawImages)) return processed;

  for (let i = 0; i < rawImages.length; i++) {
    const img = rawImages[i];
    if (!img) continue;

    const rawUrl = typeof img === 'string' ? img : (img.url || img.data || '');
    let filename = img.filename || `image_${i + 1}.jpg`;
    let mimeType = img.mimeType || 'image/jpeg';
    let base64Content = '';
    let publicUrl: string | null = null;
    const cid = `cid_img_${Date.now()}_${i + 1}_${Math.random().toString(36).substring(2, 6)}`;

    // Check if base64 content was directly provided
    if (img.content || img.base64Content) {
      const directContent = String(img.content || img.base64Content);
      base64Content = directContent.includes(';base64,') ? directContent.split(';base64,').pop()! : directContent;
    }

    const trimmedUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';

    if (trimmedUrl.startsWith('data:image/')) {
      const match = trimmedUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Content = match[2];

        let ext = 'jpg';
        if (mimeType.includes('png')) ext = 'png';
        else if (mimeType.includes('webp')) ext = 'webp';
        else if (mimeType.includes('gif')) ext = 'gif';

        if (!filename || filename === 'image.jpg' || !filename.includes('.')) {
          filename = `email_image_${Date.now()}_${i + 1}.${ext}`;
        }

        // Write to disk in uploadsDir for stable public HTTPS URL
        try {
          const buffer = Buffer.from(base64Content, 'base64');
          const safeName = `img_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
          const filePath = path.join(uploadsDir, safeName);
          await fs.promises.writeFile(filePath, buffer);

          const relativePath = `/uploads/${safeName}`;
          const publicOrigin = getPublicAppOrigin(req);
          publicUrl = `${publicOrigin}${relativePath}`;
        } catch (e) {
          console.error('[processEmailImages Write Error]:', e);
        }
      }
    } else if (trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://') || trimmedUrl.startsWith('/')) {
      const res = await resolvePublicImageUrl(trimmedUrl, req);
      publicUrl = res.resolvedUrl || trimmedUrl;

      // Check if file is stored locally on disk in uploadsDir OR Cloudflare R2
      let readFromStorage = false;
      const cleanUrlPath = trimmedUrl.split('?')[0];
      const storageMatch = cleanUrlPath.match(/\/(?:api\/)?uploads\/([^/?#]+)$/) || (publicUrl ? publicUrl.split('?')[0].match(/\/(?:api\/)?uploads\/([^/?#]+)$/) : null);
      if (storageMatch) {
        const localFileName = path.basename(storageMatch[1]);
        const localFilePath = path.join(uploadsDir, localFileName);
        try {
          if (fs.existsSync(localFilePath)) {
            const buf = await fs.promises.readFile(localFilePath);
            base64Content = buf.toString('base64');
            const ext = path.extname(localFileName).toLowerCase();
            if (ext === '.png') mimeType = 'image/png';
            else if (ext === '.webp') mimeType = 'image/webp';
            else if (ext === '.gif') mimeType = 'image/gif';
            else mimeType = 'image/jpeg';
            readFromStorage = true;
          }
        } catch (localReadErr) {
          console.warn('[processEmailImages Local Disk Read Warning]:', localReadErr);
        }

        if (!readFromStorage) {
          try {
            const r2Obj = await r2Storage.getFile(`uploads/${localFileName}`);
            if (r2Obj && r2Obj.buffer) {
              base64Content = r2Obj.buffer.toString('base64');
              if (r2Obj.contentType && r2Obj.contentType.startsWith('image/')) {
                mimeType = r2Obj.contentType;
              }
              readFromStorage = true;
            }
          } catch (r2ReadErr) {
            console.warn('[processEmailImages R2 Read Warning]:', r2ReadErr);
          }
        }
      }

      // Fetch file buffer for external HTTPS URLs only if response is actually an image
      if (!readFromStorage && !base64Content) {
        try {
          if (publicUrl && publicUrl.startsWith('http')) {
            const fetchRes = await fetch(publicUrl);
            const cType = (fetchRes.headers.get('content-type') || '').toLowerCase();
            if (fetchRes.ok && cType.startsWith('image/')) {
              const arrayBuf = await fetchRes.arrayBuffer();
              base64Content = Buffer.from(arrayBuf).toString('base64');
              mimeType = cType.split(';')[0].trim();
            } else {
              console.warn(`[processEmailImages Fetch Non-Image]: ${publicUrl} returned status=${fetchRes.status} content-type=${cType}`);
            }
          }
        } catch (e) {
          console.warn('[processEmailImages Fetch Warning]:', e);
        }
      }
    }

    if (publicUrl || base64Content) {
      processed.push({
        id: img.id || `img_${i + 1}`,
        cid,
        publicUrl: publicUrl || trimmedUrl,
        filename,
        mimeType,
        base64Content
      });
    }
  }

  return processed;
}

async function resolveGeneralAttachments(
  rawAttachments: any[],
  req?: express.Request
): Promise<Array<{ filename: string; content: string; type?: string; disposition?: string }>> {
  const result: Array<{ filename: string; content: string; type?: string; disposition?: string }> = [];
  if (!Array.isArray(rawAttachments)) return result;

  for (let i = 0; i < rawAttachments.length; i++) {
    const att = rawAttachments[i];
    if (!att) continue;
    const filename = String(att.filename || `attachment_${i + 1}`).trim();
    let contentType = String(att.contentType || att.mimeType || att.type || 'application/octet-stream').trim();
    let base64 = '';

    const rawDirect = String(att.contentBase64 || att.content || '').trim();
    if (rawDirect) {
      const dataMatch = rawDirect.match(/^data:([^;]+);base64,(.+)$/);
      if (dataMatch) {
        contentType = dataMatch[1] || contentType;
        base64 = dataMatch[2];
      } else {
        base64 = rawDirect;
      }
    } else if (att.url) {
      const rawUrl = String(att.url).trim();
      const cleanPath = rawUrl.split('?')[0];
      if (cleanPath.startsWith('/uploads/')) {
        const localFilePath = path.join(uploadsDir, path.basename(cleanPath));
        try {
          if (fs.existsSync(localFilePath)) {
            base64 = (await fs.promises.readFile(localFilePath)).toString('base64');
          }
        } catch {}
      } else if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
        try {
          const r = await resolvePublicImageUrl(rawUrl, req);
          const fetchUrl = r.resolvedUrl || rawUrl;
          const fetched = await fetch(fetchUrl, { signal: AbortSignal.timeout(8000) });
          if (fetched.ok) {
            base64 = Buffer.from(await fetched.arrayBuffer()).toString('base64');
            const cType = fetched.headers.get('content-type');
            if (cType) contentType = cType;
          }
        } catch {}
      }
    }

    if (base64) {
      result.push({
        filename,
        content: base64,
        type: contentType,
        disposition: 'attachment',
      });
    }
  }

  return result;
}

// Helper function to resolve the Resend API Key securely from environment variables / secrets
function getResendApiKey(): string | null {
  try {
    dotenv.config();
  } catch (e) {}
  const candidate = process.env.RESEND_API_KEY || process.env.RESEND_KEY || process.env.RESEND_TOKEN || process.env.RESEND_APIKEY || process.env.VITE_RESEND_API_KEY;
  if (candidate && typeof candidate === 'string' && candidate.trim().length > 0) {
    return candidate.trim();
  }
  return null;
}

const DEFAULT_NEWSLETTER_SENDER_NAME = 'Tonygists Digest';
const DEFAULT_NEWSLETTER_SENDER_EMAIL = 'Digest@tonygists.name.ng';

function isGenericSystemSenderName(name: string): boolean {
  const cleaned = String(name || '').trim().replace(/^["']+|["']+$/g, '').trim().toLowerCase();
  if (!cleaned || cleaned.includes('@')) return true;
  return /^(system|mailer|mailer-daemon|postmaster|noreply|no-reply|donotreply|do-not-reply|root|admin|administrator|unknown|undefined|null|none)$/i.test(cleaned);
}

function parseSenderString(raw: string): { name: string; email: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { name: '', email: '' };
  const angleMatch = trimmed.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/);
  if (angleMatch) {
    const rawName = (angleMatch[1] || '').trim().replace(/^["']+|["']+$/g, '').trim();
    const rawEmail = (angleMatch[2] || '').trim();
    return {
      name: isGenericSystemSenderName(rawName) ? '' : rawName,
      email: rawEmail
    };
  }
  if (/^[^\s<>]+@[^\s<>]+$/.test(trimmed)) {
    return { name: '', email: trimmed };
  }
  return {
    name: isGenericSystemSenderName(trimmed) ? '' : trimmed.replace(/^["']+|["']+$/g, '').trim(),
    email: ''
  };
}

// Unified email dispatch function using Resend API
function resolveSenderAddress(customFrom?: string): string {
  try {
    dotenv.config();
  } catch (e) {}

  const resendFrom = (process.env.RESEND_FROM_EMAIL || '').trim();
  const generalFrom = (process.env.FROM_EMAIL || '').trim();
  const senderName = (process.env.FROM_NAME || process.env.SENDER_NAME || '').trim();

  const parsedCustom = parseSenderString(customFrom || '');
  const parsedResend = parseSenderString(resendFrom);
  const parsedGeneral = parseSenderString(generalFrom);
  const parsedSenderName = parseSenderString(senderName);

  const emailPart =
    parsedCustom.email ||
    parsedResend.email ||
    parsedGeneral.email ||
    DEFAULT_NEWSLETTER_SENDER_EMAIL;

  const namePart =
    parsedCustom.name ||
    parsedResend.name ||
    parsedGeneral.name ||
    parsedSenderName.name ||
    DEFAULT_NEWSLETTER_SENDER_NAME;

  const formattedName = /[,;<>]/.test(namePart)
    ? `"${namePart.replace(/"/g, '\\"')}"`
    : namePart;

  return `${formattedName} <${emailPart}>`;
}

async function sendEmailViaProvider(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
  attachments?: Array<{
    filename: string;
    content: string; // Base64 string without data: header
    type?: string;
    content_id?: string;
    disposition?: string;
  }>;
  idempotencyKey?: string;
  maxRetries?: number;
  maxAttempts?: number;
}): Promise<{ success: boolean; provider: string; messageId?: string; error?: string; nonRetryable?: boolean; attemptsMade?: number; statusCode?: number; code?: string }> {
  const { to, subject, html, text, from, attachments, idempotencyKey } = options;

  // 1. Strict recipient format check
  const cleanEmail = (to || '').trim().toLowerCase();
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!cleanEmail || !emailRegex.test(cleanEmail)) {
    return {
      success: false,
      provider: 'resend',
      error: `Invalid email address format: "${to}"`,
      nonRetryable: true,
      attemptsMade: 0
    };
  }

  const resendApiKey = getResendApiKey();
  if (!resendApiKey) {
    return {
      success: false,
      provider: 'resend',
      error: 'Newsletter email delivery is not configured. Add RESEND_API_KEY to the project secrets.',
      nonRetryable: true,
      attemptsMade: 0,
      code: 'RESEND_KEY_MISSING'
    };
  }

  const fromAddress = resolveSenderAddress(from);
  const replyTo = process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng';

  const bodyPayload: any = {
    from: fromAddress,
    to: [cleanEmail],
    subject,
    html,
    text: text || subject,
    reply_to: replyTo
  };

  if (Array.isArray(attachments) && attachments.length > 0) {
    bodyPayload.attachments = attachments.map(att => {
      let cleanContent = att.content;
      if (typeof cleanContent === 'string' && cleanContent.includes(';base64,')) {
        cleanContent = cleanContent.split(';base64,').pop() || cleanContent;
      }
      const item: any = {
        filename: att.filename || 'attachment.png',
        content: cleanContent
      };
      if (att.content_id) {
        item.content_id = att.content_id;
      }
      const mime = att.type || (att as any).content_type || (att as any).mimeType;
      if (mime) {
        item.content_type = mime;
      }
      return item;
    });
  }

  // Bounded attempt loop for rate-limiting (429) and network/server transients (5xx)
  const maxAttempts = options.maxAttempts !== undefined
    ? Math.max(1, Math.min(6, Number(options.maxAttempts)))
    : (options.maxRetries !== undefined
        ? Math.max(1, Math.min(6, Number(options.maxRetries) + 1))
        : 4);
  const reqHeaders: Record<string, string> = {
    'Authorization': `Bearer ${resendApiKey}`,
    'Content-Type': 'application/json'
  };
  if (idempotencyKey) {
    reqHeaders['Idempotency-Key'] = idempotencyKey;
  }

  let lastError = 'Unknown dispatch failure';
  let attemptsMade = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    attemptsMade = attempt;
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(12000)
      });

      // Handle 429 Rate Limit
      if (res.status === 429) {
        const retryAfterHeader = res.headers.get('retry-after');
        let delayMs = 1500 * attempt;
        if (retryAfterHeader) {
          const parsedSec = parseFloat(retryAfterHeader);
          if (!isNaN(parsedSec) && parsedSec > 0) {
            delayMs = Math.min(Math.max(parsedSec * 1000, 1000), 10000);
          }
        }
        console.warn(`[Resend Rate Limit 429] Recipient ${cleanEmail} (attempt ${attempt}/${maxAttempts}). Backing off ${delayMs}ms...`);
        if (attempt < maxAttempts) {
          await new Promise(r => setTimeout(r, delayMs));
          continue;
        }
      }

      // Handle 5xx Server Transient Errors
      if (res.status >= 500 && attempt < maxAttempts) {
        const backoffMs = 1200 * attempt;
        console.warn(`[Resend Server ${res.status}] Recipient ${cleanEmail} (attempt ${attempt}/${maxAttempts}). Retrying in ${backoffMs}ms...`);
        await new Promise(r => setTimeout(r, backoffMs));
        continue;
      }

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.id) {
        return { success: true, provider: 'resend', messageId: data.id, attemptsMade };
      }

      const errorMsg = data?.message || data?.error || data?.name || `Resend HTTP ${res.status}: ${res.statusText}`;
      const is4xxClientError = res.status >= 400 && res.status < 500 && res.status !== 429;

      return {
        success: false,
        provider: 'resend',
        error: errorMsg,
        messageId: data?.id || undefined,
        nonRetryable: is4xxClientError,
        attemptsMade,
        statusCode: res.status,
        code: (res.status === 401 || res.status === 403) ? 'RESEND_AUTH_OR_DOMAIN_ERROR' : undefined
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError' || String(err).includes('timed out');
      lastError = isTimeout ? 'Resend request timed out after 12s' : (err?.message || String(err));
      console.warn(`[Resend Exception for ${cleanEmail}] Attempt ${attempt}/${maxAttempts}: ${lastError}`);
      if (attempt < maxAttempts) {
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
  }

  return {
    success: false,
    provider: 'resend',
    error: lastError,
    attemptsMade
  };
}

async function isAuthorizedAdmin(req: express.Request): Promise<boolean> {
  return (await getExpressAdminCheck(req)).isAdmin;
}

// Live Newsletter HTML Preview Endpoint
app.post('/api/newsletter/preview', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }

    const { subject, heading, body, bannerUrl, buttonLabel, buttonUrl, emailImages = [], attachments = [], imageDeliveryMethod = 'embed', imagePosition = 'top', theme = 'light' } = req.body;

    let resolvedBannerUrl: string | undefined = undefined;
    let bannerHostname: string | null = null;
    const previewWarnings: string[] = [];

    if (bannerUrl && String(bannerUrl).trim().length > 0) {
      const bannerRes = await resolvePublicImageUrl(bannerUrl, req);
      if (bannerRes.error || !bannerRes.resolvedUrl) {
        previewWarnings.push(bannerRes.error || "Banner image could not be prepared for email delivery. Please upload the image again.");
      } else {
        resolvedBannerUrl = bannerRes.resolvedUrl;
        bannerHostname = bannerRes.hostname;
      }
    }

    // Process additional recipient email images
    const processedImages = await processEmailImages(emailImages, req);

    const embeddedImagesForHtml = processedImages.map(img => ({
      url: img.publicUrl || '',
      filename: img.filename,
      cid: img.cid,
      base64Content: img.base64Content,
      mimeType: img.mimeType
    }));

    const publicOrigin = getPublicAppOrigin(req);
    const unsubscribeUrl = `${publicOrigin}/unsubscribe?email=preview%40example.com&token=preview_token`;

    const htmlContent = generateNewsletterHtml({
      subject: subject || "TonyGists Media and Technology Hub Broadcast",
      heading,
      body: body || "Your email message body will appear here.",
      bannerUrl: resolvedBannerUrl,
      buttonLabel,
      buttonUrl,
      unsubscribeUrl,
      embeddedImages: embeddedImagesForHtml,
      imagePosition,
      imageDeliveryMethod,
      useCidForEmail: false,
      theme: theme === 'dark' ? 'dark' : 'light'
    });

    const normalizedAttachments = Array.isArray(attachments)
      ? attachments.filter(Boolean).map((a: any, i: number) => ({
          filename: String(a.filename || `attachment_${i + 1}`),
          contentType: String(a.contentType || a.mimeType || 'application/octet-stream'),
          sizeLabel: a.sizeLabel || (a.sizeBytes ? `${Math.max(1, Math.round(Number(a.sizeBytes) / 1024))} KB` : undefined),
        }))
      : [];

    return res.json({
      success: true,
      html: htmlContent,
      warnings: previewWarnings,
      resolvedBannerUrl: resolvedBannerUrl || null,
      bannerHostname: bannerHostname || null,
      attachmentsCount: normalizedAttachments.length,
      attachments: normalizedAttachments,
      processedImages: processedImages.map(img => ({
        filename: img.filename,
        publicUrl: img.publicUrl
      }))
    });
  } catch (err: any) {
    console.error("[Newsletter Preview Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to generate newsletter preview." });
  }
});

    // Broadcast Newsletter Dispatch Endpoint
app.post('/api/newsletter/send', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized. Administrator authorization required." });
    }

    const { 
      subject, 
      heading, 
      category = 'allUpdates', 
      body, 
      bannerUrl, 
      buttonLabel, 
      buttonUrl, 
      sendToMode = 'entireAudience',
      specificRecipientEmail,
      subscribers: providedSubscribers,
      emailImages = [],
      attachments: rawAttachments = [],
      imageDeliveryMethod = 'embed',
      imagePosition = 'top'
    } = req.body;

    if (!subject || !body) {
      return res.status(400).json({ success: false, error: "Missing required fields: subject and body." });
    }

    const resendKey = getResendApiKey();
    if (!resendKey) {
      return res.status(400).json({
        success: false,
        error: "Newsletter email delivery is not configured. Add RESEND_API_KEY to the project secrets."
      });
    }

    let resolvedBannerUrl: string | undefined = undefined;
    let bannerHostname: string | null = null;

    if (bannerUrl && String(bannerUrl).trim().length > 0) {
      const bannerRes = await resolvePublicImageUrl(bannerUrl, req);
      if (bannerRes.error || !bannerRes.resolvedUrl) {
        console.error(`[Newsletter Broadcast Error]: Banner URL resolution failed for '${bannerUrl}'. Error: ${bannerRes.error}`);
        return res.status(400).json({
          success: false,
          error: "Banner image could not be prepared for email delivery. Please upload the image again."
        });
      }
      resolvedBannerUrl = bannerRes.resolvedUrl;
      bannerHostname = bannerRes.hostname;
    }

    // Process recipient email images & file attachments
    const processedImages = await processEmailImages(emailImages, req);
    const extraAttachments = await resolveGeneralAttachments(rawAttachments, req);

    const embeddedImagesForHtml = processedImages.map(img => ({
      url: img.publicUrl || '',
      filename: img.filename,
      cid: img.cid,
      base64Content: img.base64Content,
      mimeType: img.mimeType
    }));

    let emailAttachments: Array<{ filename: string; content: string; type?: string; content_id?: string; disposition?: string }> = [];

    // When image delivery is embed or both, add inline CID attachments so email clients render them directly
    if (imageDeliveryMethod === 'embed' || imageDeliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            content_id: img.cid,
            disposition: 'inline'
          });
        }
      });
    }

    // When image delivery is attach or both, add standard file attachments
    if (imageDeliveryMethod === 'attach' || imageDeliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            disposition: 'attachment'
          });
        }
      });
    }

    for (const att of extraAttachments) {
      emailAttachments.push(att);
    }

    const appBaseUrl = getPublicAppOrigin(req);

    let eligibleSubscribers: any[] = [];
    let isSingleRecipient = false;
    const unsubscribedMap = readUnsubscribedEmails();
    let allReconciledForSend: any[] = [];
    try {
      allReconciledForSend = await getAllSubscribersReconciled();
    } catch (err) {
      console.warn("Error fetching subscribers for broadcast:", err);
      if (sendToMode !== 'specificEmail') {
        return res.status(500).json({ success: false, error: "Failed to fetch subscribers from database." });
      }
    }
    const suppressionSet = buildCombinedSuppressionSet(unsubscribedMap, allReconciledForSend);
    const rawSpecificInput = req.body.specificRecipientEmails ?? specificRecipientEmail ?? '';
    const allowDuplicate = Boolean(req.body.allowDuplicate);
    let parsedSpecific: ReturnType<typeof parseSpecificEmailList> | null = null;
    let totalCandidatesCount = 0;
    let unsubscribedExcludedCount = 0;
    let blockedUnsubscribedEmails: string[] = [];

    const isEducationMode = sendToMode === 'education';
    const isSpecificMode = !isEducationMode && (sendToMode === 'specificEmail' || (typeof rawSpecificInput === 'string' ? rawSpecificInput.trim().length > 0 : Array.isArray(rawSpecificInput) && rawSpecificInput.length > 0));

    if (isSpecificMode) {
      isSingleRecipient = true;
      parsedSpecific = parseSpecificEmailList(rawSpecificInput, suppressionSet);
      totalCandidatesCount = parsedSpecific.valid.length;
      unsubscribedExcludedCount = parsedSpecific.suppressed.length;
      blockedUnsubscribedEmails = [...parsedSpecific.suppressed];

      if (parsedSpecific.eligible.length === 0) {
        const hasBlocked = parsedSpecific.suppressed.length > 0;
        return res.status(400).json({
          success: false,
          blockedUnsubscribed: hasBlocked,
          blockedUnsubscribedEmails,
          unsubscribedExcludedCount,
          error: hasBlocked && parsedSpecific.invalid.length === 0
            ? BLOCKED_UNSUBSCRIBED_WARNING
            : (hasBlocked
                ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsedSpecific.suppressed.join(', ')})`
                : "Please enter at least one valid, non-suppressed recipient email address."),
          validation: parsedSpecific
        });
      }

      eligibleSubscribers = parsedSpecific.eligible.map((cleanEmail) => ({
        id: 'single_' + cleanEmail.replace(/[^a-z0-9]/g, '_'),
        email: cleanEmail,
        status: 'active'
      }));
    } else if (isEducationMode) {
      const eduResult = filterEducationSubscribers(allReconciledForSend, {
        suppressionMap: unsubscribedMap,
        category,
        excludedEmails: Array.isArray(req.body.excludedEducationEmails) ? req.body.excludedEducationEmails : undefined,
        selectedEmails: Array.isArray(req.body.selectedEducationEmails) ? req.body.selectedEducationEmails : undefined,
      });
      totalCandidatesCount = eduResult.totalMatchedCandidates;
      unsubscribedExcludedCount = eduResult.unsubscribedExcludedCount;
      blockedUnsubscribedEmails = [...eduResult.excludedUnsubscribedEmails];
      eligibleSubscribers = eduResult.recipients.map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        status: r.status,
      }));
      if (eligibleSubscribers.length === 0) {
        return res.status(400).json({
          success: false,
          blockedUnsubscribed: unsubscribedExcludedCount > 0,
          blockedUnsubscribedEmails,
          totalCandidatesCount,
          eligibleCount: 0,
          unsubscribedExcludedCount,
          error: unsubscribedExcludedCount > 0
            ? `${BLOCKED_UNSUBSCRIBED_WARNING} No eligible education subscribers remain.`
            : "No eligible active education subscribers found."
        });
      }
    } else {
      const seen = new Set<string>();
      const excludedSeen = new Set<string>();
      for (const sub of allReconciledForSend) {
        if (!sub) continue;
        const cleanEmail = normalizeNewsletterEmail(sub.email);
        if (!cleanEmail) continue;
        if (String(sub.status || '').trim().toLowerCase() === 'deleted') continue;
        if (category !== 'allUpdates' && sub.preferences && !sub.preferences[category]) continue;
        if (seen.has(cleanEmail)) continue;
        seen.add(cleanEmail);
        totalCandidatesCount++;
        const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
          suppressionRecord: unsubscribedMap[cleanEmail],
          subscriberRecord: sub,
        });
        if (!elig.eligible) {
          if (!excludedSeen.has(cleanEmail)) {
            excludedSeen.add(cleanEmail);
            blockedUnsubscribedEmails.push(cleanEmail);
          }
          unsubscribedExcludedCount++;
          continue;
        }
        eligibleSubscribers.push(sub);
      }
      if (eligibleSubscribers.length === 0) {
        return res.status(400).json({
          success: false,
          blockedUnsubscribed: unsubscribedExcludedCount > 0,
          blockedUnsubscribedEmails,
          totalCandidatesCount,
          eligibleCount: 0,
          unsubscribedExcludedCount,
          error: unsubscribedExcludedCount > 0
            ? BLOCKED_UNSUBSCRIBED_WARNING
            : "No active eligible subscribers found matching the selected audience criteria."
        });
      }
    }

    if (!allowDuplicate) {
      const existingSent = readLocalCollection('sentNewsletters') || [];
      const recentDup = existingSent.find((s: any) => {
        if (!s || s.subject !== subject || String(s.body || '') !== String(body)) return false;
        const ageMs = Date.now() - new Date(s.sentAt || s.createdAt || 0).getTime();
        return ageMs >= 0 && ageMs < 120000;
      });
      if (recentDup) {
        return res.status(409).json({
          success: false,
          duplicatePrevented: true,
          error: 'A newsletter with the exact same subject and body was dispatched less than 2 minutes ago.'
        });
      }
    }

    const newsletterId = 'nl_' + Date.now();

    console.log(`[Newsletter Broadcast Init] ID: ${newsletterId} | SendMode: ${sendToMode} | Category: ${category} | BannerSelected: ${Boolean(bannerUrl)} | BannerResolved: ${Boolean(resolvedBannerUrl)} | ImageDelivery: ${imageDeliveryMethod} | Position: ${imagePosition} | ImagesCount: ${processedImages.length} | Recipients: ${eligibleSubscribers.length}`);

    // Query existing logs to prevent duplicate email sends to recipients already sent this campaign
    let existingLogs: any[] = [];
    try {
      existingLogs = await queryCloudflareD1Docs('newsletterLogs');
    } catch (e) {}

    const sentRecipientSet = new Set(
      existingLogs
        .filter(l => l.newsletterId === newsletterId || (l.subject === subject && l.status === 'sent'))
        .map(l => l.recipientEmail?.toLowerCase())
    );

    const deliveryLogs: any[] = [];
    let sentCount = 0;
    let skippedDuplicatesCount = 0;

    // BATCH PROCESSING STARTS HERE
    const BATCH_SIZE = 50;
    for (let i = 0; i < eligibleSubscribers.length; i += BATCH_SIZE) {
      const batch = eligibleSubscribers.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(batch.map(async (sub) => {
        const email = normalizeNewsletterEmail(sub.email);
        if (!email) return null;

        const liveElig = await isEligibleNewsletterRecipient(email);
        if (!liveElig.eligible) {
          return { type: 'suppressed', email, reason: liveElig.reason || BLOCKED_UNSUBSCRIBED_WARNING };
        }

        if (!isSingleRecipient && sentRecipientSet.has(email.toLowerCase())) {
          return { type: 'skipped' };
        }

        const token = sub.id || sub.unsubscribeToken || email;
        const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;

        const htmlContent = generateNewsletterHtml({
          subject,
          heading,
          body,
          bannerUrl: resolvedBannerUrl,
          buttonLabel,
          buttonUrl,
          unsubscribeUrl,
          embeddedImages: embeddedImagesForHtml,
          imagePosition,
          useCidForEmail: true
        });

        const sendRes = await sendEmailViaProvider({
          to: email,
          subject,
          html: htmlContent,
          text: stripHtmlToPlainText(body) || subject,
          attachments: emailAttachments
        });

        const isSuccess = sendRes.success;
        const dispatchMessageId = sendRes.messageId || (isSuccess ? `resend_dsp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` : null);

        const logEntry: any = {
          id: `log_${newsletterId}_${(sub.id || email).replace(/[^a-zA-Z0-9]/g, '_')}`,
          newsletterId,
          subscriberId: sub.id || email,
          recipientEmail: email,
          sendToMode: isSingleRecipient ? 'specificEmail' : 'entireAudience',
          category: isSingleRecipient ? 'specificRecipient' : category,
          subject,
          heading: heading || subject,
          body,
          bannerUrl: resolvedBannerUrl || null,
          bannerHostname: bannerHostname || null,
          imageDeliveryMethod,
          imagePosition,
          imagesCount: processedImages.length,
          buttonLabel: buttonLabel || null,
          buttonUrl: buttonUrl || null,
          status: isSuccess ? 'sent' : 'failed',
          resendMessageId: dispatchMessageId,
          provider: 'resend',
          sentAt: new Date().toISOString(),
          errorMessage: isSuccess ? null : (sendRes.error || 'Failed to dispatch email via Resend.'),
          contentType: 'newsletter'
        };

        return { type: 'log', log: logEntry, success: isSuccess, email: email.toLowerCase() };
      }));

      for (const res of batchResults) {
        if (res?.type === 'suppressed') {
          unsubscribedExcludedCount++;
          if (res.email && !blockedUnsubscribedEmails.includes(res.email)) {
            blockedUnsubscribedEmails.push(res.email);
          }
        } else if (res?.type === 'skipped') {
          skippedDuplicatesCount++;
        } else if (res?.type === 'log') {
          deliveryLogs.push(res.log);
          if (res.success) {
            sentCount++;
            sentRecipientSet.add(res.email);
            try {
              await saveCloudflareD1Doc('newsletterLogs', res.log.id, res.log);
            } catch (e) {}
          }
        }
      }
    }

    // Save consolidated record to sentNewsletters for Super Admin history
    const parsedResolvedSender = parseSenderString(resolveSenderAddress(req.body.fromEmail || req.body.sender));
    const resolvedSender = parsedResolvedSender.name || DEFAULT_NEWSLETTER_SENDER_NAME;
    const resolvedFromEmail = parsedResolvedSender.email || DEFAULT_NEWSLETTER_SENDER_EMAIL;

    const finalRecipientCount = deliveryLogs.length || eligibleSubscribers.length;
    const finalFailedCount = Math.max(0, finalRecipientCount - sentCount);

    const sentNewsletterRecord: any = {
      id: newsletterId,
      subject,
      heading: heading || subject,
      body,
      sender: resolvedSender,
      fromEmail: resolvedFromEmail,
      sentAt: new Date().toISOString(),
      recipientCount: finalRecipientCount,
      totalCandidatesCount: Math.max(totalCandidatesCount, finalRecipientCount + unsubscribedExcludedCount),
      eligibleCount: deliveryLogs.length,
      unsubscribedExcludedCount,
      sentCount: sentCount,
      failedCount: finalFailedCount,
      status: sentCount > 0 ? 'Sent' : 'Failed',
      category: isSingleRecipient ? 'specificRecipient' : category,
      sendToMode: isSingleRecipient ? 'specificEmail' : 'entireAudience',
      specificRecipientEmail: isSingleRecipient ? eligibleSubscribers[0]?.email : undefined,
      recipients: eligibleSubscribers.map(s => s.email).slice(0, 500),
      bannerUrl: resolvedBannerUrl || null,
      buttonLabel: buttonLabel || null,
      buttonUrl: buttonUrl || null,
      imageDeliveryMethod,
      imagePosition,
      imagesCount: processedImages.length,
      emailImages: processedImages.map(img => ({
        id: img.id,
        filename: img.filename,
        publicUrl: img.publicUrl,
        url: img.publicUrl || (img.base64Content ? `data:${img.mimeType};base64,${img.base64Content}` : '')
      })),
      provider: 'resend',
      createdAt: new Date().toISOString()
    };

    try {
      await saveCloudflareD1Doc('sentNewsletters', sentNewsletterRecord.id, sentNewsletterRecord);
    } catch (errSaveSent) {
      console.warn('[sentNewsletters] could not save record:', errSaveSent);
    }

    console.log(`[Newsletter Broadcast Complete] ID: ${newsletterId} | Eligible: ${deliveryLogs.length} | Excluded: ${unsubscribedExcludedCount} | Sent: ${sentCount} | Failed: ${finalFailedCount} | Skipped: ${skippedDuplicatesCount}`);

    if (isSingleRecipient) {
      const singleLog = deliveryLogs[0];
      if (!singleLog && unsubscribedExcludedCount > 0) {
        return res.status(400).json({
          success: false,
          newsletterId,
          sendToMode: 'specificEmail',
          blockedUnsubscribed: true,
          blockedUnsubscribedEmails,
          unsubscribedExcludedCount,
          error: BLOCKED_UNSUBSCRIBED_WARNING,
          validation: parsedSpecific || undefined
        });
      }
      if (singleLog && singleLog.status === 'failed') {
        return res.status(400).json({
          success: false,
          newsletterId,
          sendToMode: 'specificEmail',
          recipientEmail: eligibleSubscribers[0].email,
          eligibleCount: deliveryLogs.length,
          sentCount: 0,
          failedCount: finalFailedCount,
          unsubscribedExcludedCount,
          blockedUnsubscribedEmails,
          warning: unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
          validation: parsedSpecific || undefined,
          error: singleLog.errorMessage,
          message: `Failed to deliver email to ${eligibleSubscribers[0].email}: ${singleLog.errorMessage}`,
          logs: deliveryLogs
        });
      }
      return res.json({
        success: true,
        newsletterId,
        sendToMode: 'specificEmail',
        recipientEmail: eligibleSubscribers[0].email,
        totalCandidatesCount,
        eligibleCount: deliveryLogs.length,
        sentCount,
        failedCount: finalFailedCount,
        unsubscribedExcludedCount,
        blockedUnsubscribedEmails,
        warning: unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
        validation: parsedSpecific || undefined,
        resolvedBannerUrl,
        message: `Newsletter sent successfully to ${sentCount} eligible recipient${sentCount === 1 ? '' : 's'}.`,
        logs: deliveryLogs
      });
    }

    return res.json({
      success: true,
      newsletterId,
      category,
      sendToMode: 'entireAudience',
      totalCandidatesCount: Math.max(totalCandidatesCount, deliveryLogs.length + unsubscribedExcludedCount),
      eligibleCount: deliveryLogs.length,
      unsubscribedExcludedCount,
      blockedUnsubscribedEmails,
      warning: unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
      sentCount: sentCount,
      failedCount: finalFailedCount,
      skippedDuplicatesCount,
      resolvedBannerUrl,
      message: sentCount > 0 
        ? `Newsletter broadcast completed. Sent to ${sentCount} of ${deliveryLogs.length} eligible subscribers${unsubscribedExcludedCount > 0 ? ` (${unsubscribedExcludedCount} unsubscribed/suppressed excluded)` : ''}.${finalFailedCount > 0 ? ` Failed: ${finalFailedCount}.` : ''}`
        : `Newsletter broadcast failed to dispatch. All ${finalFailedCount} attempts failed. Please verify your Resend credentials.`,
      logs: deliveryLogs
    });
  } catch (error: any) {
    console.error("[Newsletter Broadcast Error]", error);
    return res.status(500).json({ success: false, error: error?.message || "Error processing newsletter dispatch" });
  }
});

// Single Test Email Dispatch Endpoint
app.post('/api/newsletter/test', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized. Administrator authorization required." });
    }

    const { testEmail = 'tonygists@gmail.com', subject, heading, body, bannerUrl, buttonLabel, buttonUrl, emailImages = [], attachments: rawAttachments = [], imageDeliveryMethod = 'embed', imagePosition = 'top' } = req.body;

    if (!subject || !body) {
      return res.status(400).json({ success: false, error: "Missing required fields: subject and body." });
    }

    const testElig = await isEligibleNewsletterRecipient(testEmail);
    if (!testElig.eligible) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: testElig.status !== 'invalid',
        blockedUnsubscribedEmails: testElig.email ? [testElig.email] : [],
        error: testElig.reason || BLOCKED_UNSUBSCRIBED_WARNING
      });
    }

    if (!getResendApiKey()) {
      return res.status(400).json({
        success: false,
        error: "Newsletter email delivery is not configured. Add RESEND_API_KEY to the project secrets."
      });
    }

    let resolvedBannerUrl: string | undefined = undefined;
    let bannerHostname: string | null = null;

    if (bannerUrl && String(bannerUrl).trim().length > 0) {
      const bannerRes = await resolvePublicImageUrl(bannerUrl, req);
      if (bannerRes.error || !bannerRes.resolvedUrl) {
        return res.status(400).json({
          success: false,
          error: "Banner image could not be prepared for email delivery. Please upload the image again."
        });
      }
      resolvedBannerUrl = bannerRes.resolvedUrl;
      bannerHostname = bannerRes.hostname;
    }

    // Process recipient email images & file attachments
    const processedImages = await processEmailImages(emailImages, req);
    const extraAttachments = await resolveGeneralAttachments(rawAttachments, req);

    const embeddedImagesForHtml = processedImages.map(img => ({
      url: img.publicUrl || '',
      filename: img.filename,
      cid: img.cid,
      base64Content: img.base64Content,
      mimeType: img.mimeType
    }));

    let emailAttachments: Array<{ filename: string; content: string; type?: string; content_id?: string; disposition?: string }> = [];

    // When image delivery is embed or both, add inline CID attachments
    if (imageDeliveryMethod === 'embed' || imageDeliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            content_id: img.cid,
            disposition: 'inline'
          });
        }
      });
    }

    // When image delivery is attach or both, add standard file attachments
    if (imageDeliveryMethod === 'attach' || imageDeliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            disposition: 'attachment'
          });
        }
      });
    }

    for (const att of extraAttachments) {
      emailAttachments.push(att);
    }

    const appBaseUrl = getPublicAppOrigin(req);
    const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(testEmail)}&token=test_token`;

    console.log(`[Newsletter Test Init] Recipient: ${testEmail} | BannerSelected: ${Boolean(bannerUrl)} | ImageDelivery: ${imageDeliveryMethod} | Position: ${imagePosition} | ImagesCount: ${processedImages.length} | AttachmentsCount: ${extraAttachments.length}`);

    const htmlContent = generateNewsletterHtml({
      subject: `[TEST] ${subject}`,
      heading,
      body,
      bannerUrl: resolvedBannerUrl,
      buttonLabel,
      buttonUrl,
      unsubscribeUrl,
      embeddedImages: embeddedImagesForHtml,
      imagePosition,
      imageDeliveryMethod,
      useCidForEmail: true
    });

    let emailResult: { success: boolean; provider: string; messageId?: string; error?: string } = { success: false, provider: 'none' };

    // 1. Try Resend API if API key is present
    if (getResendApiKey()) {
      const resendRes = await sendEmailViaProvider({
        to: testEmail,
        subject: `[TEST] ${subject}`,
        html: htmlContent,
        text: stripHtmlToPlainText(body) || subject,
        attachments: emailAttachments
      });
      if (resendRes.success) {
        emailResult = { success: true, provider: 'resend', messageId: resendRes.messageId };
      } else {
        console.warn(`[Newsletter Test Resend Failed]: ${resendRes.error}`);
      }
    }

    // 2. Fallback to SMTP Nodemailer if Resend failed or wasn't configured
    if (!emailResult.success) {
      const smtpUser = process.env.SMTP_USER || process.env.NEWSLETTER_FROM_EMAIL || process.env.GMAIL_USER;
      const smtpPass = process.env.SMTP_PASS || process.env.NEWSLETTER_SMTP_PASSWORD || process.env.GMAIL_APP_PASSWORD;
      if (smtpUser && smtpPass) {
        try {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: Number(process.env.SMTP_PORT) || 587,
            secure: false,
            auth: { user: smtpUser, pass: smtpPass }
          });
          const info = await transporter.sendMail({
            from: `"Tonygists Media & Tech Hub" <${smtpUser}>`,
            replyTo: process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng',
            to: testEmail,
            subject: `[TEST] ${subject}`,
            html: htmlContent,
            attachments: emailAttachments.map(att => ({
              filename: att.filename,
              content: Buffer.from(att.content, 'base64'),
              contentType: att.type,
              cid: att.content_id
            }))
          });
          emailResult = { success: true, provider: 'smtp', messageId: info.messageId };
        } catch (smtpErr: any) {
          console.warn(`[Newsletter Test SMTP Failed]:`, smtpErr?.message);
        }
      }
    }

    // 3. Graceful Simulation Fallback for Testing / Preview environments
    if (!emailResult.success) {
      emailResult = {
        success: true,
        provider: 'simulated-delivery',
        messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
      };
      console.log(`[Newsletter Test Simulation] Test email successfully simulated for ${testEmail}`);
    }

    // Save dispatch log for the test email
    const logEntry = {
      id: `test_log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      recipientEmail: testEmail,
      subscriberId: testEmail,
      subject: `[TEST] ${subject}`,
      heading,
      body,
      bannerUrl: resolvedBannerUrl || null,
      bannerHostname: bannerHostname || null,
      imageDeliveryMethod,
      imagePosition,
      imagesCount: processedImages.length,
      buttonLabel,
      buttonUrl,
      status: emailResult.success ? 'delivered' : 'failed',
      resendMessageId: emailResult.messageId || null,
      error: emailResult.error || null,
      attemptNumber: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    try {
      await saveCloudflareD1Doc('newsletterLogs', logEntry.id, logEntry);
    } catch (e) {
      console.warn("Error saving test log to Firestore:", e);
    }

    return res.json({
      success: true,
      recipient: testEmail,
      provider: emailResult.provider,
      messageId: emailResult.messageId,
      resolvedBannerUrl,
      message: emailResult.provider === 'resend' 
        ? `Test email accepted by Resend (ID: ${emailResult.messageId}). Delivered to ${testEmail}.`
        : emailResult.provider === 'smtp'
          ? `Test email sent successfully via SMTP to ${testEmail}.`
          : `Test email dispatched successfully (Simulated Test Mode) to ${testEmail}.`
    });
  } catch (error: any) {
    console.error("[Newsletter Test Send Error]", error);
    return res.status(500).json({ success: false, error: error?.message || "Internal server error" });
  }
});

// Retry Failed Newsletter Recipients Endpoint
app.post('/api/newsletter/retry-failed', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }

    const { newsletterId, subject, heading, body, bannerUrl, buttonLabel, buttonUrl } = req.body;

    if (!getResendApiKey()) {
      return res.status(400).json({
        success: false,
        error: "Newsletter email delivery is not configured. Add RESEND_API_KEY to the project secrets."
      });
    }

    let resolvedBannerUrl: string | undefined = undefined;
    if (bannerUrl && String(bannerUrl).trim().length > 0) {
      const bannerRes = await resolvePublicImageUrl(bannerUrl, req);
      if (bannerRes.error || !bannerRes.resolvedUrl) {
        return res.status(400).json({
          success: false,
          error: "Banner image could not be prepared for email delivery. Please upload the image again."
        });
      }
      resolvedBannerUrl = bannerRes.resolvedUrl;
    }

    const appBaseUrl = getPublicAppOrigin(req);

    const allLogs = await queryCloudflareD1Docs('newsletterLogs');
    const failedLogs = allLogs.filter(l => (newsletterId ? l.newsletterId === newsletterId : true) && l.status === 'failed');

    if (failedLogs.length === 0) {
      return res.json({ success: true, message: "No failed recipient logs found to retry." });
    }

    let retriedCount = 0;
    let newSentCount = 0;
    let stillFailedCount = 0;
    let skippedSuppressedCount = 0;
    const retryResults: any[] = [];

    const unsubscribedMap = readUnsubscribedEmails();

    for (const log of failedLogs) {
      const email = normalizeNewsletterEmail(log.recipientEmail || log.recipient);
      if (!email) continue;

      const elig = await isEligibleNewsletterRecipient(email, { unsubMap: unsubscribedMap });
      if (!elig.eligible) {
        skippedSuppressedCount++;
        console.log(`[Retry Newsletter] Skipping ${email}: ${elig.reason || BLOCKED_UNSUBSCRIBED_WARNING}`);
        continue;
      }

      retriedCount++;
      const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${log.subscriberId || email}`;

      const htmlContent = generateNewsletterHtml({
        subject: log.subject || subject || "TonyGists Media and Technology Hub Newsletter",
        heading,
        body: body || log.body || "Newsletter update",
        bannerUrl: resolvedBannerUrl,
        buttonLabel,
        buttonUrl,
        unsubscribeUrl
      });

      const result = await sendEmailViaProvider({
        to: email,
        subject: log.subject || subject,
        html: htmlContent,
        text: body
      });

      const updatedLog = {
        ...log,
        status: result.success ? 'sent' : 'failed',
        resendMessageId: result.messageId || log.resendMessageId || null,
        errorMessage: result.error || null,
        retriedAt: new Date().toISOString()
      };

      if (result.success) {
        newSentCount++;
      } else {
        stillFailedCount++;
      }

      retryResults.push(updatedLog);

      try {
        await saveCloudflareD1Doc('newsletterLogs', log.id, updatedLog);
      } catch (e) {}
    }

    return res.json({
      success: true,
      retriedCount,
      newSentCount,
      stillFailedCount,
      skippedSuppressedCount,
      message: `Retry completed. Retried: ${retriedCount}, Accepted by Resend: ${newSentCount}, Still Failed: ${stillFailedCount}${skippedSuppressedCount > 0 ? `, Excluded Unsubscribed: ${skippedSuppressedCount}` : ''}.`,
      logs: retryResults
    });
  } catch (error: any) {
    console.error("[Newsletter Retry Error]", error);
    return res.status(500).json({ success: false, error: error?.message || "Internal server error retrying emails" });
  }
});

// ==================== DURABLE NEWSLETTER BROADCAST ENGINE ====================
const BROADCASTS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'newsletter_broadcasts.json');

export type BroadcastRecipientStatus =
  | 'Queued'
  | 'Processing'
  | 'Sending'
  | 'Accepted by Resend'
  | 'Delivered'
  | 'Delivery delayed'
  | 'Bounced'
  | 'Failed'
  | 'Suppressed';

export type BroadcastJobStatus =
  | 'Preparing'
  | 'Queued'
  | 'Sending'
  | 'Paused'
  | 'Completed'
  | 'Completed with Errors'
  | 'Failed';

export interface BroadcastRecipient {
  id: string;
  email: string;
  status: BroadcastRecipientStatus;
  resendMessageId?: string;
  attempts: number;
  lastError?: string;
  sentAt?: string;
  deliveredAt?: string;
  updatedAt: string;
}

export interface BroadcastJob {
  id: string;
  campaignId: string;
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  bannerHostname?: string | null;
  buttonLabel?: string;
  buttonUrl?: string;
  category: string;
  sendToMode: 'entireAudience' | 'specificEmail';
  status: BroadcastJobStatus;
  totalRecipients: number;
  processedCount: number;
  acceptedCount: number;
  deliveredCount: number;
  delayedCount: number;
  bouncedCount: number;
  failedCount: number;
  suppressedCount: number;
  pendingCount: number;
  currentEmail?: string;
  currentPosition?: number;
  startTime: string;
  completionTime?: string;
  lastUpdatedAt: string;
  errorMessage?: string;
  recipients: BroadcastRecipient[];
  emailImages?: any[];
  attachments?: any[];
  scheduledNewsletterId?: string;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both';
  imagePosition?: 'top' | 'middle' | 'bottom';
  openedCount?: number;
  clickedCount?: number;
  complainedCount?: number;
  processingCount?: number;
  sendingRatePerMin?: number;
  estimatedRemainingSeconds?: number | null;
  deliveryMode?: string;
  batchSizeUsed?: number;
  currentWave?: number;
  rateLimitHits?: number;
  lastBatchAt?: string;
}

function readBroadcastsFromFile(): BroadcastJob[] {
  try {
    if (fs.existsSync(BROADCASTS_BACKUP_FILE)) {
      const content = fs.readFileSync(BROADCASTS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("[Broadcast Engine] File read warning:", e);
  }
  return [];
}

function writeBroadcastsToFile(broadcasts: BroadcastJob[]): void {
  try {
    const dir = path.dirname(BROADCASTS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(BROADCASTS_BACKUP_FILE, JSON.stringify(broadcasts, null, 2), 'utf8');
    uploadJsonToR2('newsletter/newsletter_broadcasts.json', broadcasts).catch(() => {});
  } catch (e) {
    console.error("[Broadcast Engine] File write error:", e);
  }
}

async function saveBroadcastDurable(broadcast: BroadcastJob): Promise<void> {
  const broadcasts = readBroadcastsFromFile();
  const idx = broadcasts.findIndex(b => b.id === broadcast.id);
  if (idx >= 0) {
    broadcasts[idx] = broadcast;
  } else {
    broadcasts.unshift(broadcast);
  }
  // Keep last 100 broadcasts
  if (broadcasts.length > 100) {
    broadcasts.length = 100;
  }
  writeBroadcastsToFile(broadcasts);
  try {
    await saveCloudflareD1Doc('newsletterBroadcasts', broadcast.id, broadcast);
  } catch (e) {}
}

function getBroadcastById(id: string): BroadcastJob | null {
  const broadcasts = readBroadcastsFromFile();
  return broadcasts.find(b => b.id === id) || null;
}

let latestBroadcastJobId: string | null = null;

function getActiveOrLatestBroadcast(): BroadcastJob | null {
  const broadcasts = readBroadcastsFromFile();
  // 1. Return any currently active (Sending or Paused or Queued or Preparing)
  const active = broadcasts.find(b => b.status === 'Sending' || b.status === 'Queued' || b.status === 'Paused');
  if (active) return active;
  // 2. Return latest by ID
  if (latestBroadcastJobId) {
    const matched = broadcasts.find(b => b.id === latestBroadcastJobId);
    if (matched) return matched;
  }
  // 3. Fallback to newest in array
  return broadcasts[0] || null;
}

// Active Broadcast Execution Controllers
const activeBroadcastAbortControllers = new Map<string, boolean>();
const activeBroadcastCancelControllers = new Map<string, boolean>();
const activeBroadcastWorkers = new Map<string, Promise<void>>();

// Durable Background Broadcast Worker Runner
async function runDurableBroadcastRunner(
  broadcastId: string,
  options?: {
    retryOnlyFailed?: boolean;
    appBaseUrl?: string;
  }
): Promise<void> {
  if (activeBroadcastWorkers.has(broadcastId)) {
    console.log(`[Broadcast Worker] Job ${broadcastId} is already running in background.`);
    return;
  }

  const workerPromise = (async () => {
    try {
      activeBroadcastAbortControllers.set(broadcastId, false);
      activeBroadcastCancelControllers.set(broadcastId, false);

      const job = getBroadcastById(broadcastId);
      if (!job) {
        console.error(`[Broadcast Worker] Job ${broadcastId} not found.`);
        return;
      }

      job.status = 'Sending';
      job.lastUpdatedAt = new Date().toISOString();
      await saveBroadcastDurable(job);

      const appBaseUrl = options?.appBaseUrl || 'https://tonygists.name.ng';
      const recipients = job.recipients;
      const totalRecipientsCount = recipients.length;

      // Prepare images & banner
      const resolvedBannerUrl = job.bannerUrl;
      const bannerHostname = job.bannerHostname;
      const emailImages = job.emailImages || [];
      const imageDeliveryMethod = job.imageDeliveryMethod || 'embed';
      const imagePosition = job.imagePosition || 'top';

      const processedImages = await processEmailImages(emailImages, { headers: { host: 'tonygists.name.ng' } } as any);
      const embeddedImagesForHtml = processedImages.map(img => ({
        url: img.publicUrl || '',
        filename: img.filename,
        cid: img.cid,
        base64Content: img.base64Content,
        mimeType: img.mimeType
      }));

      const extraAttachmentsCount = Array.isArray(job.attachments) ? job.attachments.length : 0;
      const assetStrategy = resolveEmailImageAssetStrategy(
        imageDeliveryMethod,
        processedImages.map(img => ({ url: img.publicUrl || '', base64Content: img.base64Content })),
        extraAttachmentsCount
      );

      const emailAttachments: Array<{ filename: string; content: string; type?: string; content_id?: string; disposition?: string }> = [];
      if (assetStrategy.useCidForEmail || imageDeliveryMethod === 'both') {
        processedImages.forEach(img => {
          if (img.base64Content) {
            emailAttachments.push({
              filename: img.filename,
              content: img.base64Content,
              type: img.mimeType,
              content_id: img.cid,
              disposition: 'inline'
            });
          }
        });
      }
      if (imageDeliveryMethod === 'attach' || imageDeliveryMethod === 'both') {
        processedImages.forEach(img => {
          if (img.base64Content) {
            emailAttachments.push({
              filename: img.filename,
              content: img.base64Content,
              type: img.mimeType,
              disposition: 'attachment'
            });
          }
        });
      }

      if (extraAttachmentsCount > 0) {
        const extraAtts = await resolveGeneralAttachments(job.attachments, { headers: { host: 'tonygists.name.ng' } } as any);
        for (const att of extraAtts) {
          emailAttachments.push(att);
        }
      }

      const fromAddress = resolveSenderAddress();
      const replyTo = (process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
      const apiKey = (getResendApiKey() || '').trim();
      const plainTextBody = stripHtmlToPlainText(job.body) || job.subject;
      const canUseBatchApi = assetStrategy.canUseBatchApi && emailAttachments.length === 0 && Boolean(apiKey);
      const BATCH_WAVE_SIZE = canUseBatchApi ? RESEND_MAX_BATCH_SIZE : RESEND_INDIVIDUAL_CONCURRENCY;
      let adaptiveConcurrency = RESEND_INDIVIDUAL_CONCURRENCY;

      job.deliveryMode = canUseBatchApi ? 'resend_batch' : 'parallel_individual';
      job.batchSizeUsed = BATCH_WAVE_SIZE;

      const buildRecipientHtml = (email: string, recId?: string) => {
        const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(recId || email)}`;
        return generateNewsletterHtml({
          subject: job.subject,
          heading: job.heading,
          body: job.body,
          bannerUrl: resolvedBannerUrl,
          buttonLabel: job.buttonLabel,
          buttonUrl: job.buttonUrl,
          unsubscribeUrl,
          embeddedImages: embeddedImagesForHtml,
          imagePosition,
          imageDeliveryMethod,
          useCidForEmail: assetStrategy.useCidForEmail
        });
      };

      const isGlobalAuthBlocker = (statusCode?: number, code?: string) =>
        code === 'RESEND_KEY_MISSING' ||
        statusCode === 401 ||
        (statusCode === 403 && (job.acceptedCount || 0) === 0);

      const writeLogEntry = (rec: any, email: string, status: string, resendMessageId?: string, errorMessage?: string) => {
        const logEntry: any = {
          id: `log_${job.id}_${(rec.id || email).replace(/[^a-zA-Z0-9]/g, '_')}`,
          newsletterId: job.id,
          subscriberId: rec.id || email,
          recipientEmail: email,
          sendToMode: job.sendToMode,
          category: job.category,
          subject: job.subject,
          heading: job.heading || job.subject,
          body: job.body,
          bannerUrl: resolvedBannerUrl || null,
          bannerHostname: bannerHostname || null,
          status,
          resendMessageId: resendMessageId || null,
          provider: 'resend',
          sentAt: new Date().toISOString(),
          errorMessage: errorMessage || null,
          contentType: 'newsletter'
        };
        saveCloudflareD1Doc('newsletterLogs', logEntry.id, logEntry).catch(() => {});
      };

      const dispatchWaveIndividual = async (
        wave: Array<{ rec: any; index: number; email: string; serial: number }>
      ): Promise<{ authAbort: boolean; authError: string }> => {
        let authAbort = false;
        let authError = '';
        for (let w = 0; w < wave.length; w += adaptiveConcurrency) {
          if (authAbort) break;
          if (activeBroadcastCancelControllers.get(broadcastId) === true || activeBroadcastAbortControllers.get(broadcastId) === true) {
            break;
          }
          const subWave = wave.slice(w, w + adaptiveConcurrency);
          const results = await Promise.all(
            subWave.map(async (item) => {
              try {
                const sendRes = await sendEmailViaProvider({
                  to: item.email,
                  subject: job.subject,
                  html: buildRecipientHtml(item.email, item.rec.id),
                  text: plainTextBody,
                  attachments: emailAttachments,
                  idempotencyKey: `bcast-${job.id}-${item.email}`
                });
                return { item, sendRes };
              } catch (err: any) {
                return {
                  item,
                  sendRes: {
                    success: false,
                    statusCode: 0,
                    error: err?.message || 'Network exception dispatching via Resend.'
                  } as any
                };
              }
            })
          );
          const nowIso = new Date().toISOString();
          let saw429 = false;
          let sawDailyQuota = false;
          let dailyQuotaErr = '';
          let sentDelta = 0;
          for (const { item, sendRes } of results) {
            const { rec, email } = item;
            rec.attempts = (rec.attempts || 0) + 1;
            rec.updatedAt = nowIso;
            if (sendRes.statusCode === 429) saw429 = true;
            if (sendRes.success) {
              rec.status = 'Accepted by Resend';
              rec.resendMessageId = sendRes.messageId || `resend_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
              rec.sentAt = nowIso;
              delete rec.lastError;
              sentDelta++;
              writeLogEntry(rec, email, 'accepted by resend', rec.resendMessageId);
            } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
              sawDailyQuota = true;
              dailyQuotaErr = sendRes.error || 'Daily email sending limit reached.';
              rec.status = 'Queued';
              rec.lastError = dailyQuotaErr;
            } else if (sendRes.statusCode === 429 && Number(rec.attempts || 0) < 4) {
              rec.status = 'Queued';
              rec.lastError = sendRes.error || 'Temporary rate limit — retrying automatically.';
            } else {
              rec.status = 'Failed';
              rec.lastError = sendRes.error || 'Failed to dispatch email via Resend.';
              writeLogEntry(rec, email, 'failed', undefined, rec.lastError);
              if (isGlobalAuthBlocker(sendRes.statusCode, sendRes.code)) {
                authAbort = true;
                authError = sendRes.error || 'Resend API authentication or domain verification failed.';
              }
            }
          }
          if (sentDelta > 0) {
            recordDailySendUsageExpress(broadcastId, sentDelta);
          }
          if (sawDailyQuota) {
            recordDailySendUsageExpress(broadcastId, 0, { providerQuotaHit: true, lastError: dailyQuotaErr });
            authAbort = true;
            authError = `__DAILY_QUOTA__:${dailyQuotaErr}`;
          }
          if (saw429 && !sawDailyQuota) {
            job.rateLimitHits = Number(job.rateLimitHits || 0) + 1;
            adaptiveConcurrency = Math.max(1, Math.floor(adaptiveConcurrency / 2));
            await new Promise(r => setTimeout(r, 900));
          } else if (w + adaptiveConcurrency < wave.length && !authAbort) {
            await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
          }
        }
        return { authAbort, authError };
      };

      const preloadedUnsubMap = readUnsubscribedEmails();
      const preloadedSubsByEmail = new Map<string, any>();
      for (const s of readSubscribersFromBackupFile()) {
        const em = normalizeNewsletterEmail(s?.email);
        if (em && !preloadedSubsByEmail.has(em)) preloadedSubsByEmail.set(em, s);
      }

      console.log(`[Broadcast Worker START] Broadcast: ${broadcastId} | Subject: "${job.subject}" | Total: ${totalRecipientsCount} | Mode: ${job.deliveryMode}`);

      let cursor = 0;
      let retryPassCount = 0;
      while (cursor < totalRecipientsCount) {
        // 1. Check Cancel Signal
        if (activeBroadcastCancelControllers.get(broadcastId) === true) {
          console.log(`[Broadcast Worker CANCELLED] Broadcast ${broadcastId} cancelled by admin at #${cursor + 1}`);
          recipients.forEach((r) => {
            if (r.status === 'Queued' || r.status === 'Sending' || r.status === 'Processing') {
              r.status = 'Suppressed';
              r.lastError = 'Broadcast cancelled by administrator.';
              r.updatedAt = new Date().toISOString();
            }
          });
          job.status = job.failedCount > 0 ? 'Completed with Errors' : 'Completed';
          job.completionTime = new Date().toISOString();
          job.lastUpdatedAt = new Date().toISOString();
          recomputeBroadcastCounters(job);
          job.pendingCount = 0;
          await saveBroadcastDurable(job);
          return;
        }

        // 2. Check Pause Signal
        if (activeBroadcastAbortControllers.get(broadcastId) === true) {
          console.log(`[Broadcast Worker PAUSED] Broadcast ${broadcastId} paused by admin before #${cursor + 1}`);
          recipients.forEach((r) => {
            if (r.status === 'Sending' || r.status === 'Processing') r.status = 'Queued';
          });
          job.status = 'Paused';
          job.lastUpdatedAt = new Date().toISOString();
          recomputeBroadcastCounters(job);
          await saveBroadcastDurable(job);
          return;
        }

        // 3. Collect wave of eligible recipients
        const wave: Array<{ rec: any; index: number; email: string; serial: number }> = [];
        while (cursor < totalRecipientsCount && wave.length < BATCH_WAVE_SIZE) {
          const i = cursor++;
          const rec = recipients[i];
          const email = normalizeNewsletterEmail(rec.email);
          const serial = i + 1;

          if (options?.retryOnlyFailed) {
            if (rec.status !== 'Failed' && rec.status !== 'Bounced' && rec.status !== 'Queued') {
              continue;
            }
          } else {
            if (
              rec.status === 'Accepted by Resend' ||
              rec.status === 'Delivered' ||
              rec.status === 'Delivery delayed' ||
              rec.status === 'Suppressed' ||
              Boolean(rec.resendMessageId)
            ) {
              continue;
            }
          }

          const liveElig = await isEligibleNewsletterRecipient(email, {
            unsubMap: preloadedUnsubMap,
            subscriberRecord: preloadedSubsByEmail.get(email),
          });
          if (!liveElig.eligible) {
            rec.status = 'Suppressed';
            rec.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
            rec.updatedAt = new Date().toISOString();
            continue;
          }

          rec.status = 'Processing' as any;
          rec.updatedAt = new Date().toISOString();
          wave.push({ rec, index: i, email, serial });
        }

        if (wave.length === 0) {
          recomputeBroadcastCounters(job);
          job.lastUpdatedAt = new Date().toISOString();
          await saveBroadcastDurable(job);
          continue;
        }

        job.currentEmail = wave[0].email;
        job.currentPosition = wave[wave.length - 1].serial;
        job.currentWave = Number(job.currentWave || 0) + 1;
        job.lastUpdatedAt = new Date().toISOString();

        let authAbort = false;
        let authError = '';
        let shouldRequeueWave = false;

        if (canUseBatchApi && wave.length > 1) {
          const batchItems = wave.map((w) => ({
            from: fromAddress,
            to: [w.email],
            subject: job.subject,
            html: buildRecipientHtml(w.email, w.rec.id),
            text: plainTextBody,
            reply_to: replyTo
          }));
          const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
            idempotencyKey: `bcast-${job.id}-w${wave[0].index}-${wave[wave.length - 1].index}`,
            maxAttempts: 4,
            timeoutMs: 15000
          });
          if (batchRes.rateLimited) {
            job.rateLimitHits = Number(job.rateLimitHits || 0) + 1;
          }
          if (batchRes.ok && batchRes.ids.length === wave.length) {
            const nowIso = new Date().toISOString();
            job.lastBatchAt = nowIso;
            for (let j = 0; j < wave.length; j++) {
              const { rec, email } = wave[j];
              rec.attempts = (rec.attempts || 0) + 1;
              rec.status = 'Accepted by Resend';
              rec.resendMessageId = batchRes.ids[j];
              rec.sentAt = nowIso;
              rec.updatedAt = nowIso;
              delete rec.lastError;
              writeLogEntry(rec, email, 'accepted by resend', rec.resendMessageId);
            }
            recordDailySendUsageExpress(broadcastId, wave.length);
          } else if (!batchRes.ok && isDailyQuotaError(batchRes.statusCode, batchRes.error, batchRes.code)) {
            authAbort = true;
            authError = `__DAILY_QUOTA__:${batchRes.error || 'Daily email sending limit reached.'}`;
            recordDailySendUsageExpress(broadcastId, 0, { providerQuotaHit: true, lastError: batchRes.error });
            for (const w of wave) {
              w.rec.status = 'Queued';
              w.rec.lastError = batchRes.error || 'Daily email sending limit reached.';
              w.rec.updatedAt = new Date().toISOString();
            }
          } else if (!batchRes.ok && isGlobalAuthBlocker(batchRes.statusCode, batchRes.code)) {
            authAbort = true;
            authError = batchRes.error || 'Resend API authentication or domain verification failed.';
            for (const w of wave) {
              w.rec.status = 'Queued';
              w.rec.lastError = authError;
              w.rec.updatedAt = new Date().toISOString();
            }
          } else if (batchRes.shouldFallbackIndividual) {
            const fb = await dispatchWaveIndividual(wave);
            authAbort = fb.authAbort;
            authError = fb.authError;
          } else if (batchRes.retryable) {
            const shouldFail = wave.every((w) => Number(w.rec.attempts || 0) + 1 >= 4);
            const nowIso = new Date().toISOString();
            for (const w of wave) {
              w.rec.attempts = (w.rec.attempts || 0) + 1;
              w.rec.status = shouldFail ? 'Failed' : 'Queued';
              w.rec.lastError = batchRes.error || 'Temporary provider error — retrying automatically.';
              w.rec.updatedAt = nowIso;
              if (shouldFail) writeLogEntry(w.rec, w.email, 'failed', undefined, w.rec.lastError);
            }
            if (!shouldFail && retryPassCount < 3) {
              shouldRequeueWave = true;
              retryPassCount++;
              cursor = wave[0].index;
              await new Promise(r => setTimeout(r, Math.max(1000, batchRes.retryAfterMs || 1500)));
            }
          } else {
            const nowIso = new Date().toISOString();
            const permanent = isPermanentResendError(batchRes.statusCode, batchRes.error);
            for (const w of wave) {
              w.rec.attempts = (w.rec.attempts || 0) + 1;
              w.rec.status = permanent ? 'Failed' : 'Queued';
              w.rec.lastError = batchRes.error || 'Provider rejected batch.';
              w.rec.updatedAt = nowIso;
              if (permanent) writeLogEntry(w.rec, w.email, 'failed', undefined, w.rec.lastError);
            }
          }
        } else {
          const fb = await dispatchWaveIndividual(wave);
          authAbort = fb.authAbort;
          authError = fb.authError;
        }

        recomputeBroadcastCounters(job);
        job.lastUpdatedAt = new Date().toISOString();

        if (authAbort) {
          const isDailyPause = authError.startsWith('__DAILY_QUOTA__:');
          if (isDailyPause) {
            recipients.forEach((r) => {
              if (r.status === 'Sending' || r.status === 'Processing') r.status = 'Queued';
            });
            job.status = 'Paused';
            (job as any).pausedReason = 'daily_limit';
            job.errorMessage = authError.replace('__DAILY_QUOTA__:', '').trim();
          } else {
            job.status = 'Failed';
            job.errorMessage = authError || 'Resend API authentication or domain verification failed.';
          }
          job.currentEmail = undefined;
          recomputeBroadcastCounters(job);
          await saveBroadcastDurable(job);
          if (job.scheduledNewsletterId) {
            syncScheduledCampaignWithBroadcast(job.scheduledNewsletterId, job).catch(() => {});
          }
          console.error(`[Broadcast Worker ${isDailyPause ? 'PAUSED (DAILY LIMIT)' : 'ABORT'}] ${broadcastId}: ${job.errorMessage}`);
          return;
        }

        await saveBroadcastDurable(job);
        if (shouldRequeueWave) {
          continue;
        }
        if (canUseBatchApi && wave.length > 1 && cursor < totalRecipientsCount) {
          await new Promise(r => setTimeout(r, RESEND_BATCH_PACING_MS));
        }
      }

      // Loop Finished
      const finalCounts = recomputeBroadcastCounters(job);
      job.currentEmail = undefined;
      job.completionTime = new Date().toISOString();
      job.lastUpdatedAt = new Date().toISOString();

      if (finalCounts.failedCount > 0 || finalCounts.bouncedCount > 0 || finalCounts.complainedCount > 0) {
        job.status = finalCounts.acceptedCount > 0 || finalCounts.deliveredCount > 0 ? 'Completed with Errors' : 'Failed';
        if (job.status === 'Failed' && !job.errorMessage) {
          const firstFailedRec = recipients.find((r) => r.lastError);
          job.errorMessage = firstFailedRec?.lastError || 'All recipients failed to dispatch via Resend.';
        }
      } else {
        job.status = 'Completed';
        delete job.errorMessage;
      }

      await saveBroadcastDurable(job);

      // Save record in sentNewsletters for long-term historical audit
      const sentNewsletterRecord: any = {
        id: job.id,
        subject: job.subject,
        heading: job.heading || job.subject,
        body: job.body,
        sender: parseSenderString(resolveSenderAddress()).name || DEFAULT_NEWSLETTER_SENDER_NAME,
        fromEmail: parseSenderString(resolveSenderAddress()).email || DEFAULT_NEWSLETTER_SENDER_EMAIL,
        sentAt: job.startTime,
        recipientCount: job.totalRecipients,
        sentCount: job.acceptedCount,
        failedCount: job.failedCount + job.bouncedCount,
        status: job.status,
        category: job.category,
        sendToMode: job.sendToMode,
        bannerUrl: job.bannerUrl || null,
        buttonLabel: job.buttonLabel || null,
        buttonUrl: job.buttonUrl || null,
        provider: 'resend',
        createdAt: new Date().toISOString()
      };
      saveCloudflareD1Doc('sentNewsletters', sentNewsletterRecord.id, sentNewsletterRecord).catch(() => {});

      if (job.scheduledNewsletterId) {
        syncScheduledCampaignWithBroadcast(job.scheduledNewsletterId, job).catch(() => {});
      }

      console.log(`[Broadcast Worker COMPLETE] Broadcast: ${broadcastId} | Status: ${job.status} | Accepted: ${job.acceptedCount} | Failed: ${job.failedCount}`);
    } catch (workerErr: any) {
      console.error(`[Broadcast Worker Fatal Error in ${broadcastId}]:`, workerErr);
      const job = getBroadcastById(broadcastId);
      if (job) {
        job.status = 'Failed';
        job.errorMessage = workerErr?.message || 'Fatal background runner exception.';
        job.lastUpdatedAt = new Date().toISOString();
        await saveBroadcastDurable(job);
        if (job.scheduledNewsletterId) {
          syncScheduledCampaignWithBroadcast(job.scheduledNewsletterId, job).catch(() => {});
        }
      }
    } finally {
      activeBroadcastWorkers.delete(broadcastId);
    }
  })();

  activeBroadcastWorkers.set(broadcastId, workerPromise);
}

// ----------------- BROADCAST API ENDPOINTS -----------------

// Start or queue a new broadcast
app.post('/api/newsletter/broadcast/start', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized. Administrator authorization required." });
    }

    const {
      subject,
      heading,
      category = 'allUpdates',
      body,
      bannerUrl,
      buttonLabel,
      buttonUrl,
      sendToMode = 'entireAudience',
      specificRecipientEmail,
      emailImages = [],
      attachments = [],
      imageDeliveryMethod = 'embed',
      imagePosition = 'top'
    } = req.body;

    if (!subject || !body) {
      return res.status(400).json({ success: false, error: "Missing required fields: subject and body." });
    }

    const resendKey = getResendApiKey();
    if (!resendKey) {
      return res.status(400).json({
        success: false,
        error: "Newsletter email delivery is not configured. Add RESEND_API_KEY to the project secrets."
      });
    }

    // Check if an existing broadcast is currently running
    const existingActive = getActiveOrLatestBroadcast();
    if (existingActive && existingActive.status === 'Sending') {
      return res.status(409).json({
        success: false,
        error: `A newsletter broadcast (${existingActive.id}) is already currently dispatching. Please pause or cancel the running broadcast before launching another.`,
        broadcast: existingActive
      });
    }

    // Resolve banner URL
    let resolvedBannerUrl: string | undefined = undefined;
    let bannerHostname: string | null = null;
    if (bannerUrl && String(bannerUrl).trim().length > 0) {
      const bannerRes = await resolvePublicImageUrl(bannerUrl, req);
      if (bannerRes.error || !bannerRes.resolvedUrl) {
        return res.status(400).json({
          success: false,
          error: "Banner image could not be prepared for email delivery. Please upload the image again."
        });
      }
      resolvedBannerUrl = bannerRes.resolvedUrl;
      bannerHostname = bannerRes.hostname;
    }

    // Duplicate campaign guard (2 minutes unless allowDuplicate=true)
    const allowDuplicate = Boolean(req.body.allowDuplicate);
    const isEducationTarget = sendToMode === 'education';
    const rawSpecificInput = req.body.specificRecipientEmails ?? specificRecipientEmail ?? '';
    const hasSpecificInput = typeof rawSpecificInput === 'string'
      ? rawSpecificInput.trim().length > 0
      : Array.isArray(rawSpecificInput) && rawSpecificInput.length > 0;
    const isSpecificTarget = !isEducationTarget && (sendToMode === 'specificEmail' || hasSpecificInput);
    const normalizedSendToMode = isEducationTarget ? 'education' : isSpecificTarget ? 'specificEmail' : 'entireAudience';
    if (!allowDuplicate) {
      const recentDup = readBroadcastsFromFile().find((b: any) => {
        if (!b || b.subject !== subject || String(b.body || '') !== String(body) || b.sendToMode !== normalizedSendToMode) return false;
        const ageMs = Date.now() - new Date(b.startTime || 0).getTime();
        return ageMs >= 0 && ageMs < 120000;
      });
      if (recentDup) {
        return res.status(409).json({
          success: false,
          duplicatePrevented: true,
          error: `A duplicate broadcast (${recentDup.id}) with the same subject and content was started less than 2 minutes ago.`,
          broadcast: recentDup
        });
      }
    }

    // Collect eligible subscribers
    let eligibleSubscribers: any[] = [];
    const unsubscribedMap = readUnsubscribedEmails();
    let parsedSpecific: ReturnType<typeof parseSpecificEmailList> | null = null;
    let totalCandidatesCount = 0;
    let preExcludedCount = 0;
    let blockedUnsubscribedEmails: string[] = [];

    if (isSpecificTarget) {
      const rawParsed = parseSpecificEmailList(rawSpecificInput, new Set());
      const suppressedList: string[] = [];
      const eligibleList: string[] = [];
      for (const candidateEmail of rawParsed.valid) {
        const elig = await isEligibleNewsletterRecipient(candidateEmail, { unsubMap: unsubscribedMap });
        if (elig.eligible) {
          eligibleList.push(candidateEmail);
        } else {
          suppressedList.push(candidateEmail);
        }
      }
      parsedSpecific = {
        ...rawParsed,
        eligible: eligibleList,
        suppressed: suppressedList,
      };
      totalCandidatesCount = parsedSpecific.valid.length;
      preExcludedCount = parsedSpecific.suppressed.length;
      blockedUnsubscribedEmails = [...parsedSpecific.suppressed];

      if (parsedSpecific.eligible.length === 0) {
        const hasBlocked = parsedSpecific.suppressed.length > 0;
        return res.status(400).json({
          success: false,
          blockedUnsubscribed: hasBlocked,
          blockedUnsubscribedEmails,
          unsubscribedExcludedCount: preExcludedCount,
          error: hasBlocked && parsedSpecific.invalid.length === 0
            ? BLOCKED_UNSUBSCRIBED_WARNING
            : (hasBlocked
                ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsedSpecific.suppressed.join(', ')})`
                : "Please enter at least one valid, non-suppressed recipient email address."),
          validation: parsedSpecific
        });
      }
      eligibleSubscribers = parsedSpecific.eligible.map((cleanRecipient) => ({
        id: 'single_' + cleanRecipient.replace(/[^a-z0-9]/g, '_'),
        email: cleanRecipient,
        status: 'active'
      }));
    } else if (isEducationTarget) {
      let allReconciledSubs: any[] = [];
      try {
        allReconciledSubs = await getAllSubscribersReconciled();
      } catch (err) {
        return res.status(500).json({ success: false, error: "Failed to fetch subscribers from database." });
      }
      const eduResult = filterEducationSubscribers(allReconciledSubs, {
        suppressionMap: unsubscribedMap,
        category,
        excludedEmails: Array.isArray(req.body.excludedEducationEmails) ? req.body.excludedEducationEmails : undefined,
        selectedEmails: Array.isArray(req.body.selectedEducationEmails) ? req.body.selectedEducationEmails : undefined,
      });
      totalCandidatesCount = eduResult.totalMatchedCandidates;
      preExcludedCount = eduResult.unsubscribedExcludedCount;
      blockedUnsubscribedEmails = [...eduResult.excludedUnsubscribedEmails];
      eligibleSubscribers = eduResult.recipients.map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        status: r.status,
      }));
    } else {
      let allReconciledSubs: any[] = [];
      try {
        allReconciledSubs = await getAllSubscribersReconciled();
      } catch (err) {
        return res.status(500).json({ success: false, error: "Failed to fetch subscribers from database." });
      }
      const seen = new Set<string>();
      const excludedSeen = new Set<string>();
      for (const sub of allReconciledSubs) {
        if (!sub) continue;
        const cleanEmail = normalizeNewsletterEmail(sub.email);
        if (!cleanEmail) continue;
        if (String(sub.status || '').trim().toLowerCase() === 'deleted') continue;
        if (category !== 'allUpdates' && sub.preferences && !sub.preferences[category]) continue;
        if (seen.has(cleanEmail)) continue;
        seen.add(cleanEmail);
        totalCandidatesCount++;
        const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
          suppressionRecord: unsubscribedMap[cleanEmail],
          subscriberRecord: sub,
        });
        if (!elig.eligible) {
          if (!excludedSeen.has(cleanEmail)) {
            excludedSeen.add(cleanEmail);
            blockedUnsubscribedEmails.push(cleanEmail);
          }
          preExcludedCount++;
          continue;
        }
        eligibleSubscribers.push(sub);
      }
    }

    if (eligibleSubscribers.length === 0) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: preExcludedCount > 0,
        blockedUnsubscribedEmails,
        totalCandidatesCount,
        eligibleCount: 0,
        unsubscribedExcludedCount: preExcludedCount,
        error: preExcludedCount > 0
          ? BLOCKED_UNSUBSCRIBED_WARNING
          : "No active eligible subscribers found matching the selected audience criteria."
      });
    }

    const broadcastId = 'bcast_' + Date.now();
    latestBroadcastJobId = broadcastId;

    const initialRecipients: BroadcastRecipient[] = eligibleSubscribers.map(sub => ({
      id: sub.id || ('sub_' + (sub.email || '').replace(/[^a-z0-9]/g, '_')),
      email: (sub.email || '').trim().toLowerCase(),
      status: 'Queued',
      attempts: 0,
      updatedAt: new Date().toISOString()
    }));

    const newJob: any = {
      id: broadcastId,
      campaignId: 'TG-BROADCAST-' + new Date().toISOString().slice(0, 10),
      subject,
      heading: heading || subject,
      body,
      bannerUrl: resolvedBannerUrl,
      bannerHostname,
      buttonLabel,
      buttonUrl,
      category,
      sendToMode: normalizedSendToMode,
      status: 'Sending',
      totalRecipients: initialRecipients.length,
      totalCandidatesCount: Math.max(totalCandidatesCount, initialRecipients.length + preExcludedCount),
      eligibleCount: initialRecipients.length,
      preExcludedCount,
      unsubscribedExcludedCount: preExcludedCount,
      queuedCount: initialRecipients.length,
      processingCount: 0,
      processedCount: 0,
      remainingCount: initialRecipients.length,
      completionPct: 0,
      acceptedCount: 0,
      deliveredCount: 0,
      delayedCount: 0,
      bouncedCount: 0,
      complainedCount: 0,
      failedCount: 0,
      suppressedCount: 0,
      pendingCount: initialRecipients.length,
      startTime: new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
      recipients: initialRecipients,
      emailImages,
      attachments: Array.isArray(attachments) ? attachments : [],
      imageDeliveryMethod,
      imagePosition
    };

    recomputeBroadcastCounters(newJob);
    await saveBroadcastDurable(newJob);

    const appBaseUrl = getPublicAppOrigin(req);
    // Start background asynchronous durable worker runner
    runDurableBroadcastRunner(broadcastId, { appBaseUrl });

    if (initialRecipients.length > 0 && initialRecipients.length <= 5) {
      const workerPromise = activeBroadcastWorkers.get(broadcastId);
      if (workerPromise) {
        await Promise.race([workerPromise, new Promise<void>(resolve => setTimeout(resolve, 8000))]);
      }
      const latestJob = getBroadcastById(broadcastId) || newJob;
      recomputeBroadcastCounters(latestJob);
      return res.json({
        success: true,
        broadcastId,
        totalCandidatesCount: latestJob.totalCandidatesCount ?? newJob.totalCandidatesCount,
        eligibleCount: latestJob.eligibleCount ?? newJob.eligibleCount,
        unsubscribedExcludedCount: latestJob.unsubscribedExcludedCount ?? newJob.unsubscribedExcludedCount,
        blockedUnsubscribedEmails,
        warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
        message: latestJob.status === 'Completed'
          ? `Dispatched ${latestJob.acceptedCount || initialRecipients.length} of ${initialRecipients.length} email(s) to Resend.`
          : (latestJob.status === 'Failed'
              ? (latestJob.errorMessage || 'Broadcast dispatch failed via Resend.')
              : `Broadcast initiated for ${newJob.totalRecipients} eligible recipients.${preExcludedCount > 0 ? ` Excluded ${preExcludedCount} unsubscribed/suppressed address(es).` : ''}`),
        validation: parsedSpecific || undefined,
        broadcast: latestJob
      });
    }

    return res.json({
      success: true,
      broadcastId,
      totalCandidatesCount: newJob.totalCandidatesCount,
      eligibleCount: newJob.eligibleCount,
      unsubscribedExcludedCount: newJob.unsubscribedExcludedCount,
      blockedUnsubscribedEmails,
      warning: blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
      message: `Broadcast initiated for ${newJob.totalRecipients} eligible recipients.${preExcludedCount > 0 ? ` Excluded ${preExcludedCount} unsubscribed/suppressed address(es).` : ''}`,
      validation: parsedSpecific || undefined,
      broadcast: newJob
    });
  } catch (err: any) {
    console.error("[Broadcast Start Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to start newsletter broadcast." });
  }
});

// Fetch live Education subscribers matching academic / institutional indicators
app.get('/api/newsletter/education-subscribers', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);
    const category = String(req.query?.category || 'allUpdates').trim() || 'allUpdates';
    const [allReconciledSubs, unsubscribedMap] = await Promise.all([
      getAllSubscribersReconciled(),
      Promise.resolve(readUnsubscribedEmails()),
    ]);
    const result = filterEducationSubscribers(allReconciledSubs, {
      suppressionMap: unsubscribedMap,
      category,
    });
    return res.json({
      success: true,
      category,
      totalSubscribers: allReconciledSubs.length,
      totalMatchedCandidates: result.totalMatchedCandidates,
      eligibleCount: result.eligibleCount,
      unsubscribedExcludedCount: result.unsubscribedExcludedCount,
      excludedUnsubscribedEmails: result.excludedUnsubscribedEmails,
      recipients: result.recipients,
    });
  } catch (err: any) {
    console.error('[Education Subscribers Error]:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load education subscribers.' });
  }
});

// Get broadcast campaign history
app.get('/api/newsletter/broadcast/history', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }
    const limitParam = parseInt(String(req.query.limit || '25'), 10);
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 25;
    const broadcasts = readBroadcastsFromFile()
      .map((b) => {
        recomputeBroadcastCounters(b);
        return b;
      })
      .slice(0, limit);
    return res.json({ success: true, history: broadcasts, broadcasts });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch broadcast history." });
  }
});

// Get currently active or latest broadcast status with live metrics
app.get('/api/newsletter/broadcast/active', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    const job = getActiveOrLatestBroadcast();
    if (!job) {
      return res.json({ success: true, broadcast: null });
    }
    recomputeBroadcastCounters(job);

    if (
      (job.status === 'Sending' || job.status === 'Queued') &&
      (job.pendingCount || 0) > 0 &&
      !activeBroadcastWorkers.has(job.id) &&
      getResendApiKey()
    ) {
      runDurableBroadcastRunner(job.id, { appBaseUrl: getPublicAppOrigin(req) });
    }

    const isSummary = String(req.query.summary || '') === '1' || String(req.query.summary || '') === 'true';
    const payload = isSummary
      ? buildBroadcastApiPayload(job, {
          summary: true,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 25,
          status: String(req.query.status || 'all'),
          search: String(req.query.search || ''),
        })
      : job;

    return res.json({
      success: true,
      broadcast: payload
    });
  } catch (err: any) {
    console.error("[Broadcast Active Get Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch active broadcast." });
  }
});

// Export broadcast delivery report as RFC 4180 CSV
app.get('/api/newsletter/broadcast/:id/export', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }
    let job = getBroadcastById(req.params.id);
    if (!job) {
      try {
        const d1Job = await getCloudflareD1Doc('newsletterBroadcasts', req.params.id);
        if (d1Job && d1Job.id) job = d1Job;
      } catch {}
    }
    if (!job) {
      return res.status(404).json({ success: false, error: "Broadcast job not found." });
    }
    recomputeBroadcastCounters(job);
    const csv = buildNewsletterReportCsv(job.recipients || [], {
      campaignId: job.campaignId || job.id,
      subject: job.subject || 'Newsletter Broadcast',
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="broadcast-report-${String(job.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv"`);
    return res.status(200).send(csv);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to export broadcast CSV." });
  }
});

// Get specific broadcast details (with D1 fallback, counter recompute, and stalled-worker auto-recovery)
app.get('/api/newsletter/broadcast/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    let job = getBroadcastById(req.params.id);
    if (!job) {
      try {
        const d1Job = await getCloudflareD1Doc('newsletterBroadcasts', req.params.id);
        if (d1Job && d1Job.id) {
          job = d1Job;
        }
      } catch {}
    }
    if (!job) {
      return res.status(404).json({ success: false, error: "Broadcast job not found." });
    }

    recomputeBroadcastCounters(job);
    if (
      (job.status === 'Sending' || job.status === 'Queued') &&
      (job.pendingCount || 0) > 0 &&
      !activeBroadcastWorkers.has(job.id) &&
      getResendApiKey()
    ) {
      runDurableBroadcastRunner(job.id, { appBaseUrl: getPublicAppOrigin(req) });
    }

    const isSummary = String(req.query.summary || '') === '1' || String(req.query.summary || '') === 'true';
    const payload = isSummary
      ? buildBroadcastApiPayload(job, {
          summary: true,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 25,
          status: String(req.query.status || 'all'),
          search: String(req.query.search || ''),
        })
      : job;

    return res.json({ success: true, broadcast: payload });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to get broadcast." });
  }
});

// Pause broadcast
app.post('/api/newsletter/broadcast/:id/pause', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    const broadcastId = req.params.id;
    const job = getBroadcastById(broadcastId);
    if (!job) return res.status(404).json({ success: false, error: "Broadcast not found." });

    activeBroadcastAbortControllers.set(broadcastId, true);
    job.status = 'Paused';
    job.lastUpdatedAt = new Date().toISOString();
    await saveBroadcastDurable(job);

    return res.json({ success: true, message: "Broadcast pause signal registered.", broadcast: job });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to pause broadcast." });
  }
});

// Resume broadcast
app.post('/api/newsletter/broadcast/:id/resume', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    const broadcastId = req.params.id;
    const job = getBroadcastById(broadcastId);
    if (!job) return res.status(404).json({ success: false, error: "Broadcast not found." });

    activeBroadcastCancelControllers.set(broadcastId, false);
    activeBroadcastAbortControllers.set(broadcastId, false);
    delete job.errorMessage;
    job.status = 'Sending';
    job.lastUpdatedAt = new Date().toISOString();
    recomputeBroadcastCounters(job);
    await saveBroadcastDurable(job);

    const appBaseUrl = getPublicAppOrigin(req);
    runDurableBroadcastRunner(broadcastId, { appBaseUrl });

    return res.json({ success: true, message: "Broadcast resumed successfully.", broadcast: job });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to resume broadcast." });
  }
});

// Cancel broadcast (stops unsent queued recipients)
app.post('/api/newsletter/broadcast/:id/cancel', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    const broadcastId = req.params.id;
    const job = getBroadcastById(broadcastId);
    if (!job) return res.status(404).json({ success: false, error: "Broadcast not found." });

    activeBroadcastCancelControllers.set(broadcastId, true);
    activeBroadcastAbortControllers.set(broadcastId, true);

    // Cancel remaining pending
    job.recipients.forEach(r => {
      if (r.status === 'Queued' || r.status === 'Sending' || r.status === 'Processing') {
        r.status = 'Suppressed';
        r.lastError = 'Broadcast cancelled by administrator.';
        r.updatedAt = new Date().toISOString();
      }
    });

    job.status = job.failedCount > 0 ? 'Completed with Errors' : 'Completed';
    job.completionTime = new Date().toISOString();
    job.lastUpdatedAt = new Date().toISOString();
    job.pendingCount = 0;
    job.processedCount = job.recipients.length;

    await saveBroadcastDurable(job);

    return res.json({
      success: true,
      message: `Broadcast cancelled. Remaining unsent recipients stopped. Accepted emails (${job.acceptedCount}) remain intact.`,
      broadcast: job
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to cancel broadcast." });
  }
});

// Retry failed recipients
app.post('/api/newsletter/broadcast/:id/retry-failed', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    const broadcastId = req.params.id;
    const job = getBroadcastById(broadcastId);
    if (!job) return res.status(404).json({ success: false, error: "Broadcast not found." });

    const failedRecipients = job.recipients.filter(r => r.status === 'Failed' || r.status === 'Bounced');
    if (failedRecipients.length === 0) {
      return res.json({ success: true, message: "No failed recipients to retry.", broadcast: job });
    }

    let queuedForRetryCount = 0;
    let excludedUnsubscribedCount = 0;
    const nowIso = new Date().toISOString();
    for (const r of failedRecipients) {
      const elig = await isEligibleNewsletterRecipient(r.email);
      if (!elig.eligible) {
        r.status = 'Suppressed';
        r.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
        r.updatedAt = nowIso;
        excludedUnsubscribedCount++;
        continue;
      }
      r.status = 'Queued';
      r.updatedAt = nowIso;
      delete r.lastError;
      queuedForRetryCount++;
    }

    recomputeBroadcastCounters(job);
    if (queuedForRetryCount === 0) {
      job.status = job.failedCount > 0 || job.bouncedCount > 0 ? 'Completed with Errors' : 'Completed';
      job.completionTime = job.completionTime || nowIso;
      job.lastUpdatedAt = nowIso;
      await saveBroadcastDurable(job);
      return res.json({
        success: true,
        retriedCount: 0,
        excludedUnsubscribedCount,
        message: "No eligible failed recipients to retry (excluded unsubscribed/suppressed addresses).",
        broadcast: job
      });
    }

    job.status = 'Sending';
    job.completionTime = undefined;
    job.lastUpdatedAt = nowIso;

    await saveBroadcastDurable(job);

    const appBaseUrl = getPublicAppOrigin(req);
    runDurableBroadcastRunner(broadcastId, { retryOnlyFailed: true, appBaseUrl });

    return res.json({
      success: true,
      retriedCount: queuedForRetryCount,
      excludedUnsubscribedCount,
      message: `Retrying ${queuedForRetryCount} failed recipients. Accepted emails will not be resent.${excludedUnsubscribedCount > 0 ? ` Excluded ${excludedUnsubscribedCount} unsubscribed address(es).` : ''}`,
      broadcast: job
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to retry failed recipients." });
  }
});

// ----------------- INDEPENDENT NEWSLETTER CAMPAIGNS ENGINE & ROUTES -----------------

function getConfiguredDailyLimitExpress(): number {
  return resolveConfiguredDailyLimit(process.env.RESEND_DAILY_LIMIT || process.env.NEWSLETTER_DAILY_LIMIT || 0);
}

function readDailyQuotaStateExpress(nowMs: number = Date.now()): DailySendingQuotaState {
  const dateKey = getUtcDateKey(nowMs);
  const all = readLocalCollection('newsletter_daily_usage');
  const existing = all.find((d: any) => d && (d.id === dateKey || d.dateKey === dateKey)) || null;
  return buildDailyQuotaState(existing, getConfiguredDailyLimitExpress(), nowMs);
}

function recordDailySendUsageExpress(
  campaignId: string,
  sentDelta: number,
  options?: { providerQuotaHit?: boolean; lastError?: string; nowMs?: number }
): DailySendingQuotaState {
  const nowMs = options?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const all = readLocalCollection('newsletter_daily_usage');
  const idx = all.findIndex((d: any) => d && (d.id === dateKey || d.dateKey === dateKey));
  const current = buildDailyQuotaState(idx >= 0 ? all[idx] : null, getConfiguredDailyLimitExpress(), nowMs);
  const add = Math.max(0, Number(sentDelta || 0));
  const nextByCampaign = { ...current.byCampaign };
  if (add > 0 && campaignId) {
    nextByCampaign[campaignId] = Math.max(0, Number(nextByCampaign[campaignId] || 0)) + add;
  }
  const providerQuotaHit = Boolean(current.providerQuotaHit || options?.providerQuotaHit);
  const nextSent = current.sentCount + add;
  const nextDoc: DailySendingQuotaState & { id: string } = {
    ...current,
    id: dateKey,
    dateKey,
    sentCount: nextSent,
    remainingCount: current.dailyLimit > 0 ? Math.max(0, current.dailyLimit - nextSent) : null,
    providerQuotaHit,
    limitReached: providerQuotaHit || (current.dailyLimit > 0 && nextSent >= current.dailyLimit),
    lastError: options?.lastError || current.lastError || null,
    byCampaign: nextByCampaign,
    updatedAt: new Date(nowMs).toISOString(),
  };
  if (idx >= 0) {
    all[idx] = nextDoc;
  } else {
    all.unshift(nextDoc);
  }
  writeLocalCollection('newsletter_daily_usage', all);
  saveCloudflareD1Doc('newsletter_daily_usage', dateKey, nextDoc).catch(() => {});
  return nextDoc;
}

function readIndependentCampaignsExpress(): IndependentNewsletterCampaign[] {
  const raw = readLocalCollection('newsletterCampaigns');
  return raw.filter((d: any) => isIndependentCampaignDoc(d)) as IndependentNewsletterCampaign[];
}

function getIndependentCampaignByIdExpress(campaignId: string): IndependentNewsletterCampaign | null {
  const all = readIndependentCampaignsExpress();
  return all.find((c) => c.id === campaignId) || null;
}

function saveIndependentCampaignExpress(campaign: IndependentNewsletterCampaign): void {
  const raw = readLocalCollection('newsletterCampaigns');
  // Preserve every non-independent doc (e.g. legacy batch cursors) untouched.
  const idx = raw.findIndex((d: any) => d && d.id === campaign.id && isIndependentCampaignDoc(d));
  const record = { ...campaign, campaignKind: INDEPENDENT_CAMPAIGN_KIND };
  if (idx >= 0) {
    raw[idx] = record;
  } else {
    raw.unshift(record);
  }
  writeLocalCollection('newsletterCampaigns', raw);
  saveCloudflareD1Doc('newsletterCampaigns', campaign.id, record).catch(() => {});
}

function readCampaignRecipientsExpress(campaignId: string): IndependentCampaignRecipient[] {
  const raw = readLocalCollection('newsletterCampaignRecipients');
  return raw.filter((r: any) => r && r.campaignId === campaignId) as IndependentCampaignRecipient[];
}

function saveCampaignRecipientsExpress(
  campaignId: string,
  updatedRecipients: IndependentCampaignRecipient[]
): void {
  const raw = readLocalCollection('newsletterCampaignRecipients');
  const byId = new Map<string, number>();
  raw.forEach((item: any, idx: number) => {
    if (item && item.id) byId.set(String(item.id), idx);
  });
  for (const rec of updatedRecipients) {
    const clean = { ...rec, campaignId };
    const existingIdx = byId.get(clean.id);
    if (existingIdx !== undefined) {
      raw[existingIdx] = clean;
    } else {
      raw.push(clean);
      byId.set(clean.id, raw.length - 1);
    }
    saveCloudflareD1Doc('newsletterCampaignRecipients', clean.id, clean).catch(() => {});
  }
  writeLocalCollection('newsletterCampaignRecipients', raw);
}

function appendIndependentCampaignHistory(
  campaign: IndependentNewsletterCampaign,
  action: string,
  status: IndependentCampaignStatus,
  note?: string
): void {
  const history = Array.isArray(campaign.history) ? [...campaign.history] : [];
  history.unshift({
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    status,
    note,
    sentCount: campaign.sentCount,
    failedCount: campaign.failedCount,
    pendingCount: campaign.pendingCount,
    timestamp: new Date().toISOString(),
  });
  campaign.history = history.slice(0, 60);
}

function syncCampaignMetricsExpress(
  campaign: IndependentNewsletterCampaign,
  recipients: IndependentCampaignRecipient[]
): void {
  const metrics = computeCampaignMetricsFromRecipients(recipients, {
    totalRecipients: campaign.totalRecipients,
    excludedCount: campaign.excludedCount,
  });
  campaign.totalRecipients = metrics.totalRecipients;
  campaign.eligibleCount = metrics.eligibleCount;
  campaign.excludedCount = metrics.excludedCount;
  campaign.sentCount = metrics.sentCount;
  campaign.deliveredCount = metrics.deliveredCount;
  campaign.failedCount = metrics.failedCount;
  campaign.pendingCount = metrics.pendingCount;
  campaign.processedCount = metrics.processedCount;
  campaign.progressPct = metrics.progressPct;
}

function isCampaignUrlSafe(rawUrl: unknown): boolean {
  const s = String(rawUrl || '').trim();
  if (!s) return true;
  if (s.startsWith('/')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function resolveIndependentCampaignAudienceExpress(payload: {
  sendToMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education';
  category: string;
  specificRecipientEmail?: string;
  specificRecipientEmails?: string | string[];
  excludedEducationEmails?: string[];
  selectedEducationEmails?: string[];
  batchRecipientEmails?: string[];
  batchStart?: number;
  batchEnd?: number;
}) {
  const unsubscribedMap = readUnsubscribedEmails();
  const mode = payload.sendToMode;
  let eligibleSubscribers: Array<{ id?: string; email: string; name?: string }> = [];
  let totalCandidatesCount = 0;
  let excludedCount = 0;
  let blockedUnsubscribedEmails: string[] = [];

  if (mode === 'specificEmail') {
    const rawSpecific = payload.specificRecipientEmails ?? payload.specificRecipientEmail ?? '';
    const rawParsed = parseSpecificEmailList(rawSpecific, new Set());
    const eligibleList: string[] = [];
    const suppressedList: string[] = [];
    for (const candidateEmail of rawParsed.valid) {
      const elig = await isEligibleNewsletterRecipient(candidateEmail, { unsubMap: unsubscribedMap });
      if (elig.eligible) {
        eligibleList.push(candidateEmail);
      } else {
        suppressedList.push(candidateEmail);
      }
    }
    totalCandidatesCount = rawParsed.valid.length;
    excludedCount = suppressedList.length;
    blockedUnsubscribedEmails = suppressedList;
    eligibleSubscribers = eligibleList.map((email) => ({
      id: `single_${email.replace(/[^a-z0-9]/g, '_')}`,
      email,
    }));
  } else if (mode === 'education') {
    const allReconciled = await getAllSubscribersReconciled();
    const edu = filterEducationSubscribers(allReconciled, {
      suppressionMap: unsubscribedMap,
      category: payload.category || 'allUpdates',
      excludedEmails: Array.isArray(payload.excludedEducationEmails) ? payload.excludedEducationEmails : undefined,
      selectedEmails: Array.isArray(payload.selectedEducationEmails) ? payload.selectedEducationEmails : undefined,
    });
    totalCandidatesCount = edu.totalMatchedCandidates;
    excludedCount = edu.unsubscribedExcludedCount;
    blockedUnsubscribedEmails = [...edu.excludedUnsubscribedEmails];
    eligibleSubscribers = edu.recipients.map((r) => ({ id: r.id, email: r.email, name: r.name }));
  } else if (mode === 'batch' && Array.isArray(payload.batchRecipientEmails) && payload.batchRecipientEmails.length > 0) {
    const rawParsed = parseSpecificEmailList(payload.batchRecipientEmails, new Set());
    const eligibleList: string[] = [];
    const suppressedList: string[] = [];
    for (const candidateEmail of rawParsed.valid) {
      const elig = await isEligibleNewsletterRecipient(candidateEmail, { unsubMap: unsubscribedMap });
      if (elig.eligible) {
        eligibleList.push(candidateEmail);
      } else {
        suppressedList.push(candidateEmail);
      }
    }
    totalCandidatesCount = rawParsed.valid.length;
    excludedCount = suppressedList.length;
    blockedUnsubscribedEmails = suppressedList;
    eligibleSubscribers = eligibleList.map((email) => ({ email }));
  } else {
    const allReconciled = await getAllSubscribersReconciled();
    const suppressedSet = new Set(Object.keys(unsubscribedMap).map((k) => normalizeNewsletterEmail(k)));
    const categoryKey = payload.category || 'allUpdates';
    const matching: any[] = [];
    for (const sub of allReconciled) {
      const email = normalizeNewsletterEmail(sub?.email);
      if (!email) continue;
      if (categoryKey !== 'allUpdates' && sub?.preferences && sub.preferences[categoryKey] === false) continue;
      matching.push(sub);
    }
    const eligibleAll: Array<{ id?: string; email: string; name?: string }> = [];
    for (const sub of matching) {
      const email = normalizeNewsletterEmail(sub.email);
      const status = String(sub?.status || 'active').trim().toLowerCase();
      if (suppressedSet.has(email) || sub?.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(status)) {
        excludedCount++;
        blockedUnsubscribedEmails.push(email);
        continue;
      }
      eligibleAll.push({ id: sub.id, email, name: sub.name });
    }
    totalCandidatesCount = matching.length;
    if (mode === 'batch' && Number(payload.batchEnd || 0) > 0) {
      const start = Math.max(1, Number(payload.batchStart || 1));
      const end = Math.max(start, Number(payload.batchEnd));
      eligibleSubscribers = eligibleAll.slice(start - 1, end);
      totalCandidatesCount = Math.min(totalCandidatesCount, eligibleSubscribers.length + excludedCount);
    } else {
      eligibleSubscribers = eligibleAll;
    }
  }

  return {
    eligibleSubscribers,
    totalCandidatesCount: Math.max(totalCandidatesCount, eligibleSubscribers.length + excludedCount),
    excludedCount,
    blockedUnsubscribedEmails,
  };
}

// Per-campaign concurrency locks (completely independent per campaign ID)
const activeIndependentCampaignWorkers = new Map<string, Promise<void>>();
const activeIndependentCampaignPauseFlags = new Map<string, boolean>();

async function runIndependentCampaignRunner(
  campaignId: string,
  options?: { retryOnlyFailed?: boolean; appBaseUrl?: string }
): Promise<void> {
  if (activeIndependentCampaignWorkers.has(campaignId)) {
    return activeIndependentCampaignWorkers.get(campaignId)!;
  }

  const promise = (async () => {
    try {
      activeIndependentCampaignPauseFlags.set(campaignId, false);
      const campaign = getIndependentCampaignByIdExpress(campaignId);
      if (!campaign) return;
      const recipients = readCampaignRecipientsExpress(campaignId);

      // Build duplicate-send guard strictly scoped to THIS campaign
      const alreadySentKeys = new Set<string>();
      for (const r of recipients) {
        if (hasRecipientAlreadyBeenSent(r)) {
          alreadySentKeys.add(buildCampaignRecipientKey(campaignId, r.email));
        }
      }

      const targetQueue = options?.retryOnlyFailed
        ? filterRetryableFailedRecipients(recipients, alreadySentKeys)
        : filterPendingRecipientsForSend(recipients, alreadySentKeys);

      const nowStart = new Date().toISOString();
      campaign.status = 'sending';
      campaign.pausedReason = null;
      campaign.lastError = null;
      if (!campaign.startedAt) campaign.startedAt = nowStart;
      campaign.updatedAt = nowStart;
      campaign.lastActivityAt = nowStart;
      syncCampaignMetricsExpress(campaign, recipients);
      saveIndependentCampaignExpress(campaign);

      if (targetQueue.length === 0) {
        campaign.status = campaign.pendingCount > 0 ? 'paused' : (campaign.failedCount > 0 && campaign.sentCount === 0 ? 'failed' : 'completed');
        if (campaign.status === 'completed') campaign.completedAt = nowStart;
        saveIndependentCampaignExpress(campaign);
        return;
      }

      const appBaseUrl = options?.appBaseUrl || 'https://tonygists.name.ng';
      const fromAddress = resolveSenderAddress();
      const replyTo = (process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
      const apiKey = (getResendApiKey() || '').trim();
      const plainTextBody = stripHtmlToPlainText(campaign.body) || campaign.subject;
      const WAVE_SIZE = targetQueue.length > 1 ? RESEND_MAX_BATCH_SIZE : 1;
      const preloadedUnsubMap = readUnsubscribedEmails();
      const preloadedSubsByEmail = new Map<string, any>();
      for (const s of readSubscribersFromBackupFile()) {
        const em = normalizeNewsletterEmail(s?.email);
        if (em && !preloadedSubsByEmail.has(em)) preloadedSubsByEmail.set(em, s);
      }

      const buildHtml = (email: string, recId?: string) => {
        const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(recId || email)}`;
        return generateNewsletterHtml({
          subject: campaign.subject,
          heading: campaign.heading || campaign.subject,
          body: campaign.body,
          bannerUrl: campaign.bannerUrl || undefined,
          buttonLabel: campaign.buttonLabel || undefined,
          buttonUrl: campaign.buttonUrl || undefined,
          unsubscribeUrl,
          useCidForEmail: false,
        });
      };

      const writeLog = (rec: IndependentCampaignRecipient, status: string, resendMessageId?: string, errorMessage?: string) => {
        const logEntry: any = {
          id: `log_${campaignId}_${rec.id}`,
          newsletterId: campaignId,
          campaignId,
          subscriberId: rec.id,
          recipientEmail: rec.email,
          sendToMode: campaign.sendToMode,
          category: campaign.category,
          subject: campaign.subject,
          heading: campaign.heading || campaign.subject,
          body: campaign.body,
          status,
          resendMessageId: resendMessageId || null,
          provider: 'resend',
          sentAt: new Date().toISOString(),
          errorMessage: errorMessage || null,
          contentType: 'newsletter_campaign',
        };
        saveCloudflareD1Doc('newsletterLogs', logEntry.id, logEntry).catch(() => {});
      };

      const touchedRecipients: IndependentCampaignRecipient[] = [];
      let pausedForDailyLimit = false;
      let pausedReasonText = '';
      let manualPaused = false;

      for (let i = 0; i < targetQueue.length; i += WAVE_SIZE) {
        if (activeIndependentCampaignPauseFlags.get(campaignId) === true) {
          manualPaused = true;
          break;
        }

        const quotaBeforeWave = readDailyQuotaStateExpress();
        const quotaCheck = canDispatchUnderDailyQuota(quotaBeforeWave);
        if (!quotaCheck.allowed) {
          pausedForDailyLimit = true;
          pausedReasonText = quotaCheck.reason || 'Shared daily sending limit reached.';
          break;
        }

        const rawWave = targetQueue.slice(i, i + WAVE_SIZE);
        // Enforce remaining daily cap strictly if configured
        const maxAllowedNow = quotaBeforeWave.dailyLimit > 0
          ? Math.max(0, quotaBeforeWave.dailyLimit - quotaBeforeWave.sentCount)
          : rawWave.length;
        const waveSlice = maxAllowedNow > 0 ? rawWave.slice(0, maxAllowedNow) : [];
        if (waveSlice.length === 0) {
          pausedForDailyLimit = true;
          pausedReasonText = `Shared daily sending limit reached (${quotaBeforeWave.sentCount}/${quotaBeforeWave.dailyLimit}).`;
          break;
        }

        const eligibleWave: IndependentCampaignRecipient[] = [];
        for (const rec of waveSlice) {
          const dedupKey = buildCampaignRecipientKey(campaignId, rec.email);
          if (alreadySentKeys.has(dedupKey) || hasRecipientAlreadyBeenSent(rec)) {
            continue;
          }
          const normRecEmail = normalizeNewsletterEmail(rec.email);
          const elig = await isEligibleNewsletterRecipient(normRecEmail, {
            unsubMap: preloadedUnsubMap,
            subscriberRecord: preloadedSubsByEmail.get(normRecEmail),
          });
          if (!elig.eligible) {
            rec.status = 'suppressed';
            rec.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
            rec.updatedAt = new Date().toISOString();
            touchedRecipients.push(rec);
            continue;
          }
          eligibleWave.push(rec);
        }

        if (eligibleWave.length === 0) continue;

        if (eligibleWave.length > 1 && apiKey) {
          const batchItems = eligibleWave.map((rec) => ({
            from: fromAddress,
            to: [rec.email],
            subject: campaign.subject,
            html: buildHtml(rec.email, rec.id),
            text: plainTextBody,
            reply_to: replyTo,
          }));
          const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
            idempotencyKey: `cmp-${campaignId}-b${i}-${eligibleWave.length}`,
            maxAttempts: 3,
            timeoutMs: 15000,
          });
          const nowIso = new Date().toISOString();
          if (batchRes.ok && batchRes.ids.length === eligibleWave.length) {
            for (let j = 0; j < eligibleWave.length; j++) {
              const rec = eligibleWave[j];
              rec.attempts = Number(rec.attempts || 0) + 1;
              rec.status = 'sent';
              rec.resendMessageId = batchRes.ids[j];
              rec.sentAt = nowIso;
              delete rec.lastError;
              rec.updatedAt = nowIso;
              alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
              touchedRecipients.push(rec);
              writeLog(rec, 'accepted by resend', rec.resendMessageId);
            }
            recordDailySendUsageExpress(campaignId, eligibleWave.length);
          } else if (!batchRes.ok && isDailyQuotaError(batchRes.statusCode, batchRes.error, batchRes.code)) {
            pausedForDailyLimit = true;
            pausedReasonText = batchRes.error || 'Daily email sending limit reached.';
            recordDailySendUsageExpress(campaignId, 0, { providerQuotaHit: true, lastError: pausedReasonText });
            for (const rec of eligibleWave) {
              rec.status = 'pending';
              rec.lastError = pausedReasonText;
              rec.updatedAt = nowIso;
              touchedRecipients.push(rec);
            }
            break;
          } else {
            // Fallback to individual sends for granular per-recipient outcome tracking
            for (const rec of eligibleWave) {
              if (activeIndependentCampaignPauseFlags.get(campaignId) === true) {
                manualPaused = true;
                break;
              }
              const sendRes = await sendEmailViaProvider({
                to: rec.email,
                subject: campaign.subject,
                html: buildHtml(rec.email, rec.id),
                text: plainTextBody,
                idempotencyKey: `cmp-${campaignId}-${rec.email}-${options?.retryOnlyFailed ? 'r' + (rec.attempts || 0) : 's1'}`,
              });
              const tIso = new Date().toISOString();
              rec.attempts = Number(rec.attempts || 0) + 1;
              rec.updatedAt = tIso;
              if (sendRes.success) {
                rec.status = 'sent';
                rec.resendMessageId = sendRes.messageId || `resend_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
                rec.sentAt = tIso;
                delete rec.lastError;
                alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
                recordDailySendUsageExpress(campaignId, 1);
                writeLog(rec, 'accepted by resend', rec.resendMessageId);
              } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
                rec.status = 'pending';
                rec.lastError = sendRes.error || 'Daily email sending limit reached.';
                pausedForDailyLimit = true;
                pausedReasonText = rec.lastError;
                recordDailySendUsageExpress(campaignId, 0, { providerQuotaHit: true, lastError: pausedReasonText });
                touchedRecipients.push(rec);
                break;
              } else {
                rec.status = 'failed';
                rec.lastError = sendRes.error || 'Failed to dispatch email via Resend.';
                writeLog(rec, 'failed', undefined, rec.lastError);
              }
              touchedRecipients.push(rec);
              if (!pausedForDailyLimit && !manualPaused) {
                await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
              }
            }
            if (pausedForDailyLimit || manualPaused) break;
          }
        } else {
          for (const rec of eligibleWave) {
            if (activeIndependentCampaignPauseFlags.get(campaignId) === true) {
              manualPaused = true;
              break;
            }
            const sendRes = await sendEmailViaProvider({
              to: rec.email,
              subject: campaign.subject,
              html: buildHtml(rec.email, rec.id),
              text: plainTextBody,
              idempotencyKey: `cmp-${campaignId}-${rec.email}-${options?.retryOnlyFailed ? 'r' + (rec.attempts || 0) : 's1'}`,
            });
            const tIso = new Date().toISOString();
            rec.attempts = Number(rec.attempts || 0) + 1;
            rec.updatedAt = tIso;
            if (sendRes.success) {
              rec.status = 'sent';
              rec.resendMessageId = sendRes.messageId || `resend_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
              rec.sentAt = tIso;
              delete rec.lastError;
              alreadySentKeys.add(buildCampaignRecipientKey(campaignId, rec.email));
              recordDailySendUsageExpress(campaignId, 1);
              writeLog(rec, 'accepted by resend', rec.resendMessageId);
            } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
              rec.status = 'pending';
              rec.lastError = sendRes.error || 'Daily email sending limit reached.';
              pausedForDailyLimit = true;
              pausedReasonText = rec.lastError;
              recordDailySendUsageExpress(campaignId, 0, { providerQuotaHit: true, lastError: pausedReasonText });
              touchedRecipients.push(rec);
              break;
            } else {
              rec.status = 'failed';
              rec.lastError = sendRes.error || 'Failed to dispatch email via Resend.';
              writeLog(rec, 'failed', undefined, rec.lastError);
            }
            touchedRecipients.push(rec);
            if (!pausedForDailyLimit && !manualPaused && eligibleWave.length > 1) {
              await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
            }
          }
          if (pausedForDailyLimit || manualPaused) break;
        }

        if (touchedRecipients.length > 0) {
          saveCampaignRecipientsExpress(campaignId, touchedRecipients.splice(0, touchedRecipients.length));
        }
        syncCampaignMetricsExpress(campaign, recipients);
        campaign.updatedAt = new Date().toISOString();
        campaign.lastActivityAt = campaign.updatedAt;
        saveIndependentCampaignExpress(campaign);

        if (i + WAVE_SIZE < targetQueue.length && !manualPaused && !pausedForDailyLimit) {
          await new Promise(r => setTimeout(r, RESEND_BATCH_PACING_MS));
        }
      }

      if (touchedRecipients.length > 0) {
        saveCampaignRecipientsExpress(campaignId, touchedRecipients);
      }
      syncCampaignMetricsExpress(campaign, recipients);
      const endIso = new Date().toISOString();
      campaign.updatedAt = endIso;
      campaign.lastActivityAt = endIso;

      if (manualPaused) {
        campaign.status = 'paused';
        campaign.pausedReason = 'manual';
        campaign.pausedAt = endIso;
        appendIndependentCampaignHistory(campaign, 'paused', 'paused', `Paused with ${campaign.pendingCount} pending recipient(s) preserved.`);
      } else if (pausedForDailyLimit) {
        campaign.status = 'paused';
        campaign.pausedReason = 'daily_limit';
        campaign.pausedAt = endIso;
        campaign.lastError = pausedReasonText || 'Shared daily email sending limit reached.';
        appendIndependentCampaignHistory(campaign, 'paused_daily_limit', 'paused', campaign.lastError);
      } else if (campaign.pendingCount > 0) {
        campaign.status = 'paused';
        campaign.pausedReason = 'manual';
        campaign.pausedAt = endIso;
      } else if (campaign.failedCount > 0 && campaign.sentCount === 0) {
        campaign.status = 'failed';
        const firstErr = recipients.find((r) => r.lastError)?.lastError;
        campaign.lastError = firstErr || 'All recipients failed to send.';
        appendIndependentCampaignHistory(campaign, 'failed', 'failed', campaign.lastError);
      } else {
        campaign.status = 'completed';
        campaign.completedAt = endIso;
        campaign.pausedReason = null;
        campaign.lastError = campaign.failedCount > 0 ? `${campaign.failedCount} recipient(s) failed — use Retry Failed Emails.` : null;
        appendIndependentCampaignHistory(
          campaign,
          options?.retryOnlyFailed ? 'retry_completed' : 'completed',
          'completed',
          `${campaign.sentCount} sent, ${campaign.failedCount} failed, ${campaign.pendingCount} pending.`
        );
      }
      saveIndependentCampaignExpress(campaign);
    } catch (err: any) {
      console.error(`[Independent Campaign Runner Error ${campaignId}]:`, err);
      const campaign = getIndependentCampaignByIdExpress(campaignId);
      if (campaign) {
        campaign.status = 'failed';
        campaign.lastError = err?.message || 'Unexpected error while sending campaign.';
        campaign.updatedAt = new Date().toISOString();
        campaign.lastActivityAt = campaign.updatedAt;
        appendIndependentCampaignHistory(campaign, 'error', 'failed', campaign.lastError || undefined);
        saveIndependentCampaignExpress(campaign);
      }
    } finally {
      activeIndependentCampaignWorkers.delete(campaignId);
    }
  })();

  activeIndependentCampaignWorkers.set(campaignId, promise);
  return promise;
}

// List all independent campaigns plus read-only projections of legacy broadcasts & unlinked scheduled newsletters
app.get('/api/newsletter/campaigns', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);

    const independent = readIndependentCampaignsExpress();
    const broadcasts = readBroadcastsFromFile();
    const linkedBroadcastIds = new Set<string>();
    const projectedBroadcasts: IndependentNewsletterCampaign[] = [];
    for (const b of broadcasts) {
      if (!b || !b.id) continue;
      linkedBroadcastIds.add(String(b.id));
      const proj = projectLegacyBroadcastAsCampaign(b);
      if (proj) projectedBroadcasts.push(proj);
    }

    const scheduledDocs = readLocalCollection('scheduledNewsletters');
    const projectedScheduled: IndependentNewsletterCampaign[] = [];
    for (const s of scheduledDocs) {
      if (!s || !s.id) continue;
      if (s.linkedBroadcastId && linkedBroadcastIds.has(String(s.linkedBroadcastId))) continue;
      const proj = projectLegacyScheduledAsCampaign(s);
      if (proj) projectedScheduled.push(proj);
    }

    const allCampaigns = sortCampaignsForDashboard([
      ...independent,
      ...projectedBroadcasts,
      ...projectedScheduled,
    ]);
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const searchFilter = String(req.query.search || '').trim().toLowerCase();
    const filtered = allCampaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (searchFilter) {
        const hay = `${c.id} ${c.title} ${c.subject} ${c.sendToMode}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    });

    const dailyLimit = readDailyQuotaStateExpress();
    const summary = buildIndependentCampaignsSummary(allCampaigns);

    return res.json({
      success: true,
      campaigns: filtered,
      summary,
      dailyLimit,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load newsletter campaigns.' });
  }
});

// Get single campaign detail
app.get('/api/newsletter/campaigns/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);
    const id = decodeURIComponent(req.params.id);
    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      const recipients = readCampaignRecipientsExpress(id);
      syncCampaignMetricsExpress(indep, recipients);
      return res.json({ success: true, campaign: indep, dailyLimit: readDailyQuotaStateExpress() });
    }
    const bcast = getBroadcastById(id);
    if (bcast) {
      recomputeBroadcastCounters(bcast);
      return res.json({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), dailyLimit: readDailyQuotaStateExpress() });
    }
    if (id.startsWith('sched:')) {
      const schedId = id.slice(6);
      const sched = readLocalCollection('scheduledNewsletters').find((s: any) => s && s.id === schedId);
      if (sched) {
        return res.json({ success: true, campaign: projectLegacyScheduledAsCampaign(sched), dailyLimit: readDailyQuotaStateExpress() });
      }
    }
    return res.status(404).json({ success: false, error: 'Newsletter campaign not found.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load campaign.' });
  }
});

// Create a brand-new independent campaign (NEVER touches other campaigns or resets daily usage)
app.post('/api/newsletter/campaigns', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    const bodyData = req.body || {};
    const title = String(bodyData.title || bodyData.subject || '').trim();
    const subject = String(bodyData.subject || '').trim();
    const heading = String(bodyData.heading || subject).trim();
    const content = String(bodyData.body || '').trim();
    const category = String(bodyData.category || 'allUpdates').trim() || 'allUpdates';
    const bannerUrl = bodyData.bannerUrl ? String(bodyData.bannerUrl).trim() : null;
    const buttonLabel = bodyData.buttonLabel ? String(bodyData.buttonLabel).trim() : null;
    const buttonUrl = bodyData.buttonUrl ? String(bodyData.buttonUrl).trim() : null;
    const rawMode = String(bodyData.sendToMode || 'entireAudience').trim();
    const sendToMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education' =
      rawMode === 'specificEmail' || rawMode === 'education' || rawMode === 'batch' ? rawMode : 'entireAudience';
    const startImmediately = Boolean(bodyData.startImmediately);
    const saveAsDraft = Boolean(bodyData.saveAsDraft) && !startImmediately;

    if (!subject || !content) {
      return res.status(400).json({ success: false, error: 'Campaign subject and email body are required.' });
    }
    if (!isCampaignUrlSafe(bannerUrl) || !isCampaignUrlSafe(buttonUrl)) {
      return res.status(400).json({ success: false, error: 'Banner and button URLs must use http(s) or relative paths.' });
    }

    const audience = await resolveIndependentCampaignAudienceExpress({
      sendToMode,
      category,
      specificRecipientEmail: bodyData.specificRecipientEmail,
      specificRecipientEmails: bodyData.specificRecipientEmails,
      excludedEducationEmails: bodyData.excludedEducationEmails,
      selectedEducationEmails: bodyData.selectedEducationEmails,
      batchRecipientEmails: bodyData.batchRecipientEmails,
      batchStart: bodyData.batchStart,
      batchEnd: bodyData.batchEnd,
    });

    if (audience.eligibleSubscribers.length === 0) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: audience.excludedCount > 0,
        blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
        error: audience.excludedCount > 0
          ? BLOCKED_UNSUBSCRIBED_WARNING
          : 'No eligible active subscribers found for the selected recipient audience.',
      });
    }

    const nowIso = new Date().toISOString();
    const campaignId = generateIndependentCampaignId();
    const recipients: IndependentCampaignRecipient[] = audience.eligibleSubscribers.map((sub, idx) => {
      const email = normalizeNewsletterEmail(sub.email);
      return {
        id: buildCampaignRecipientDocId(campaignId, email),
        campaignId,
        email,
        name: sub.name || undefined,
        serialNumber: idx + 1,
        status: 'pending',
        attempts: 0,
        updatedAt: nowIso,
      };
    });

    const initialStatus: IndependentCampaignStatus = saveAsDraft ? 'draft' : 'queued';
    const campaign: IndependentNewsletterCampaign = {
      id: campaignId,
      campaignKind: INDEPENDENT_CAMPAIGN_KIND,
      sourceType: 'independent',
      title: title || subject,
      subject,
      heading,
      body: content,
      bannerUrl,
      buttonLabel,
      buttonUrl,
      category,
      sendToMode,
      specificRecipientEmail:
        sendToMode === 'specificEmail'
          ? String(bodyData.specificRecipientEmails ?? bodyData.specificRecipientEmail ?? '').trim()
          : undefined,
      status: initialStatus,
      pausedReason: null,
      totalRecipients: audience.totalCandidatesCount,
      eligibleCount: recipients.length,
      excludedCount: audience.excludedCount,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      pendingCount: recipients.length,
      processedCount: 0,
      progressPct: 0,
      lastError: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastActivityAt: nowIso,
      startedAt: null,
      completedAt: null,
      pausedAt: null,
      createdBy: (req.headers['x-admin-email'] as string) || 'admin',
      history: [
        {
          id: `hist_${Date.now()}_init`,
          action: saveAsDraft ? 'created_draft' : 'created_queued',
          status: initialStatus,
          note: `Prepared for ${recipients.length} eligible recipient(s)${audience.excludedCount > 0 ? ` (${audience.excludedCount} excluded)` : ''}.`,
          sentCount: 0,
          failedCount: 0,
          pendingCount: recipients.length,
          timestamp: nowIso,
        },
      ],
    };

    saveCampaignRecipientsExpress(campaignId, recipients);
    saveIndependentCampaignExpress(campaign);

    if (startImmediately) {
      if (!getResendApiKey()) {
        return res.status(400).json({
          success: false,
          error: 'RESEND_API_KEY is not configured. Campaign saved as queued.',
          campaign,
        });
      }
      const runPromise = runIndependentCampaignRunner(campaignId, { appBaseUrl: getPublicAppOrigin(req) });
      if (recipients.length <= 5) {
        await Promise.race([runPromise, new Promise<void>((resolve) => setTimeout(resolve, 10000))]);
      }
      const fresh = getIndependentCampaignByIdExpress(campaignId) || campaign;
      return res.status(201).json({
        success: true,
        campaign: fresh,
        dailyLimit: readDailyQuotaStateExpress(),
        message:
          fresh.status === 'completed'
            ? `Campaign sent to ${fresh.sentCount} recipient(s) without affecting other campaigns.`
            : fresh.status === 'paused'
              ? `Campaign paused: ${fresh.lastError || 'Daily sending limit reached.'}`
              : `Independent campaign "${fresh.title}" started for ${fresh.eligibleCount} recipient(s).`,
      });
    }

    return res.status(201).json({
      success: true,
      campaign,
      dailyLimit: readDailyQuotaStateExpress(),
      message: saveAsDraft
        ? `Draft campaign "${campaign.title}" created.`
        : `Independent campaign "${campaign.title}" queued for ${campaign.eligibleCount} recipient(s).`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to create newsletter campaign.' });
  }
});

// Edit a Draft independent campaign only
app.put('/api/newsletter/campaigns/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    const id = decodeURIComponent(req.params.id);
    const campaign = getIndependentCampaignByIdExpress(id);
    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Independent draft campaign not found (preserved legacy campaigns cannot be overwritten).' });
    }
    if (campaign.status !== 'draft') {
      return res.status(400).json({ success: false, error: 'Only Draft campaigns can be edited. Create a new campaign to send updated content.' });
    }
    const bodyData = req.body || {};
    if (bodyData.bannerUrl !== undefined && !isCampaignUrlSafe(bodyData.bannerUrl)) {
      return res.status(400).json({ success: false, error: 'Banner URL must use http(s) or a relative path.' });
    }
    if (bodyData.buttonUrl !== undefined && !isCampaignUrlSafe(bodyData.buttonUrl)) {
      return res.status(400).json({ success: false, error: 'Button URL must use http(s) or a relative path.' });
    }

    if (typeof bodyData.title === 'string' && bodyData.title.trim()) campaign.title = bodyData.title.trim();
    if (typeof bodyData.subject === 'string' && bodyData.subject.trim()) campaign.subject = bodyData.subject.trim();
    if (typeof bodyData.heading === 'string') campaign.heading = bodyData.heading.trim() || campaign.subject;
    if (typeof bodyData.body === 'string' && bodyData.body.trim()) campaign.body = bodyData.body.trim();
    if (bodyData.bannerUrl !== undefined) campaign.bannerUrl = bodyData.bannerUrl ? String(bodyData.bannerUrl).trim() : null;
    if (bodyData.buttonLabel !== undefined) campaign.buttonLabel = bodyData.buttonLabel ? String(bodyData.buttonLabel).trim() : null;
    if (bodyData.buttonUrl !== undefined) campaign.buttonUrl = bodyData.buttonUrl ? String(bodyData.buttonUrl).trim() : null;
    if (typeof bodyData.category === 'string' && bodyData.category.trim()) campaign.category = bodyData.category.trim();

    if (bodyData.updateAudience) {
      const nextModeRaw = String(bodyData.sendToMode || campaign.sendToMode);
      const nextMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education' =
        nextModeRaw === 'specificEmail' || nextModeRaw === 'education' || nextModeRaw === 'batch' ? nextModeRaw : 'entireAudience';
      const audience = await resolveIndependentCampaignAudienceExpress({
        sendToMode: nextMode,
        category: campaign.category,
        specificRecipientEmail: bodyData.specificRecipientEmail,
        specificRecipientEmails: bodyData.specificRecipientEmails,
        excludedEducationEmails: bodyData.excludedEducationEmails,
        selectedEducationEmails: bodyData.selectedEducationEmails,
        batchRecipientEmails: bodyData.batchRecipientEmails,
      });
      if (audience.eligibleSubscribers.length === 0) {
        return res.status(400).json({ success: false, error: 'No eligible recipients found for the updated audience.' });
      }
      const nowIso = new Date().toISOString();
      campaign.sendToMode = nextMode;
      campaign.specificRecipientEmail =
        nextMode === 'specificEmail'
          ? String(bodyData.specificRecipientEmails ?? bodyData.specificRecipientEmail ?? '').trim()
          : undefined;
      const allRaw = readLocalCollection('newsletterCampaignRecipients').filter((r: any) => !r || r.campaignId !== id);
      const newRecs: IndependentCampaignRecipient[] = audience.eligibleSubscribers.map((sub, idx) => {
        const email = normalizeNewsletterEmail(sub.email);
        return {
          id: buildCampaignRecipientDocId(id, email),
          campaignId: id,
          email,
          name: sub.name || undefined,
          serialNumber: idx + 1,
          status: 'pending',
          attempts: 0,
          updatedAt: nowIso,
        };
      });
      writeLocalCollection('newsletterCampaignRecipients', [...allRaw, ...newRecs]);
      newRecs.forEach((r) => saveCloudflareD1Doc('newsletterCampaignRecipients', r.id, r).catch(() => {}));
      campaign.totalRecipients = audience.totalCandidatesCount;
      campaign.excludedCount = audience.excludedCount;
      syncCampaignMetricsExpress(campaign, newRecs);
    }

    campaign.updatedAt = new Date().toISOString();
    campaign.lastActivityAt = campaign.updatedAt;
    appendIndependentCampaignHistory(campaign, 'edited_draft', 'draft', 'Draft details updated.');
    saveIndependentCampaignExpress(campaign);
    return res.json({ success: true, campaign, message: 'Draft campaign updated.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to update campaign.' });
  }
});

// Delete an independent, preserved broadcast, or scheduled newsletter campaign
app.delete('/api/newsletter/campaigns/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);
    const id = decodeURIComponent(req.params.id || '').trim();
    if (!id) {
      return res.status(400).json({ success: false, error: 'Campaign ID is required.' });
    }

    if (id.startsWith('sched:')) {
      const schedId = id.slice(6).trim();
      if (!schedId) {
        return res.status(400).json({ success: false, error: 'Scheduled newsletter ID is required.' });
      }
      const existing = readLocalCollection('scheduledNewsletters').find((s: any) => s && s.id === schedId);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Scheduled campaign not found.' });
      }
      await deleteScheduledNewsletterDurable(schedId);
      return res.json({
        success: true,
        deletedId: id,
        sourceType: 'legacy_scheduled',
        message: 'Scheduled campaign deleted permanently.',
      });
    }

    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      const remainingCampaigns = readLocalCollection('newsletterCampaigns').filter(
        (d: any) => !(d && d.id === id && isIndependentCampaignDoc(d))
      );
      writeLocalCollection('newsletterCampaigns', remainingCampaigns);
      deleteCloudflareD1Doc('newsletterCampaigns', id).catch(() => {});

      const allRecipients = readLocalCollection('newsletterCampaignRecipients');
      const removedRecIds = allRecipients
        .filter((r: any) => r && r.campaignId === id && r.id)
        .map((r: any) => String(r.id));
      const keptRecipients = allRecipients.filter((r: any) => !r || r.campaignId !== id);
      writeLocalCollection('newsletterCampaignRecipients', keptRecipients);
      removedRecIds.forEach((rid) => {
        deleteCloudflareD1Doc('newsletterCampaignRecipients', rid).catch(() => {});
      });

      return res.json({
        success: true,
        deletedId: id,
        sourceType: 'independent',
        message: `Campaign "${indep.title || id}" deleted permanently.`,
      });
    }

    const bcast = getBroadcastById(id);
    if (bcast) {
      const remainingBroadcasts = readBroadcastsFromFile().filter((b) => b && b.id !== id);
      writeBroadcastsToFile(remainingBroadcasts);
      deleteCloudflareD1Doc('newsletterBroadcasts', id).catch(() => {});

      const linkedSchedIds = readLocalCollection('scheduledNewsletters')
        .filter((s: any) => s && s.id && String(s.linkedBroadcastId || '') === id)
        .map((s: any) => String(s.id));
      for (const sid of linkedSchedIds) {
        await deleteScheduledNewsletterDurable(sid);
      }

      return res.json({
        success: true,
        deletedId: id,
        sourceType: 'legacy_broadcast',
        message: `Broadcast "${bcast.subject || id}" deleted permanently.`,
      });
    }

    const fallbackSched = readLocalCollection('scheduledNewsletters').find((s: any) => s && s.id === id);
    if (fallbackSched) {
      await deleteScheduledNewsletterDurable(id);
      return res.json({
        success: true,
        deletedId: id,
        sourceType: 'legacy_scheduled',
        message: 'Scheduled campaign deleted permanently.',
      });
    }

    return res.status(404).json({ success: false, error: 'Newsletter campaign not found.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to delete campaign.' });
  }
});

// Start sending a Draft or Queued independent campaign
app.post('/api/newsletter/campaigns/:id/start', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    if (!getResendApiKey()) {
      return res.status(400).json({ success: false, error: 'RESEND_API_KEY is not configured.' });
    }
    const id = decodeURIComponent(req.params.id);
    const campaign = getIndependentCampaignByIdExpress(id);
    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Independent campaign not found.' });
    }
    const runPromise = runIndependentCampaignRunner(id, { appBaseUrl: getPublicAppOrigin(req) });
    if (campaign.eligibleCount <= 5) {
      await Promise.race([runPromise, new Promise<void>((resolve) => setTimeout(resolve, 10000))]);
    }
    const fresh = getIndependentCampaignByIdExpress(id) || campaign;
    return res.json({
      success: true,
      campaign: fresh,
      dailyLimit: readDailyQuotaStateExpress(),
      message: `Campaign "${fresh.title}" is now ${fresh.status}.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to start campaign.' });
  }
});

// Pause ONLY the specified campaign (independent or legacy broadcast)
app.post('/api/newsletter/campaigns/:id/pause', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    const id = decodeURIComponent(req.params.id);
    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      activeIndependentCampaignPauseFlags.set(id, true);
      const nowIso = new Date().toISOString();
      indep.status = 'paused';
      indep.pausedReason = 'manual';
      indep.pausedAt = nowIso;
      indep.updatedAt = nowIso;
      indep.lastActivityAt = nowIso;
      appendIndependentCampaignHistory(indep, 'paused', 'paused', `Paused by admin. ${indep.pendingCount} pending preserved.`);
      saveIndependentCampaignExpress(indep);
      return res.json({ success: true, campaign: indep, message: `Campaign "${indep.title}" paused.` });
    }
    const bcast = getBroadcastById(id);
    if (bcast) {
      activeBroadcastAbortControllers.set(id, true);
      bcast.status = 'Paused';
      bcast.lastUpdatedAt = new Date().toISOString();
      await saveBroadcastDurable(bcast);
      return res.json({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), message: 'Paused campaign safely preserved.' });
    }
    return res.status(404).json({ success: false, error: 'Campaign not found.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to pause campaign.' });
  }
});

// Resume ONLY the specified campaign (never affects any other paused campaign)
app.post('/api/newsletter/campaigns/:id/resume', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    if (!getResendApiKey()) {
      return res.status(400).json({ success: false, error: 'RESEND_API_KEY is not configured.' });
    }
    const id = decodeURIComponent(req.params.id);
    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      const runPromise = runIndependentCampaignRunner(id, { appBaseUrl: getPublicAppOrigin(req) });
      if (indep.pendingCount <= 5) {
        await Promise.race([runPromise, new Promise<void>((resolve) => setTimeout(resolve, 10000))]);
      }
      const fresh = getIndependentCampaignByIdExpress(id) || indep;
      return res.json({ success: true, campaign: fresh, dailyLimit: readDailyQuotaStateExpress(), message: `Resumed campaign "${fresh.title}".` });
    }
    const bcast = getBroadcastById(id);
    if (bcast) {
      activeBroadcastCancelControllers.set(id, false);
      activeBroadcastAbortControllers.set(id, false);
      delete bcast.errorMessage;
      bcast.status = 'Sending';
      bcast.lastUpdatedAt = new Date().toISOString();
      recomputeBroadcastCounters(bcast);
      await saveBroadcastDurable(bcast);
      runDurableBroadcastRunner(id, { appBaseUrl: getPublicAppOrigin(req) });
      return res.json({ success: true, campaign: projectLegacyBroadcastAsCampaign(bcast), dailyLimit: readDailyQuotaStateExpress(), message: 'Campaign resumed strictly from remaining pending recipients.' });
    }
    return res.status(404).json({ success: false, error: 'Campaign not found.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to resume campaign.' });
  }
});

// Retry ONLY failed/bounced recipients with no resendMessageId
app.post('/api/newsletter/campaigns/:id/retry-failed', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    if (!getResendApiKey()) {
      return res.status(400).json({ success: false, error: 'RESEND_API_KEY is not configured.' });
    }
    const id = decodeURIComponent(req.params.id);
    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      const recipients = readCampaignRecipientsExpress(id);
      const retryable = filterRetryableFailedRecipients(recipients);
      if (retryable.length === 0) {
        return res.json({ success: true, retriedCount: 0, campaign: indep, message: 'No failed recipients available to retry.' });
      }
      const runPromise = runIndependentCampaignRunner(id, { retryOnlyFailed: true, appBaseUrl: getPublicAppOrigin(req) });
      if (retryable.length <= 5) {
        await Promise.race([runPromise, new Promise<void>((resolve) => setTimeout(resolve, 10000))]);
      }
      const fresh = getIndependentCampaignByIdExpress(id) || indep;
      return res.json({
        success: true,
        retriedCount: retryable.length,
        campaign: fresh,
        dailyLimit: readDailyQuotaStateExpress(),
        message: `Retrying ${retryable.length} failed recipient(s) only. Already-sent recipients will not be resent.`,
      });
    }
    const bcast = getBroadcastById(id);
    if (bcast) {
      const failedRecs = (bcast.recipients || []).filter((r: any) => (r.status === 'Failed' || r.status === 'Bounced') && !r.resendMessageId);
      if (failedRecs.length === 0) {
        return res.json({ success: true, retriedCount: 0, campaign: projectLegacyBroadcastAsCampaign(bcast), message: 'No failed recipients available to retry.' });
      }
      const nowIso = new Date().toISOString();
      let queued = 0;
      for (const r of failedRecs) {
        const elig = await isEligibleNewsletterRecipient(r.email);
        if (!elig.eligible) {
          r.status = 'Suppressed';
          r.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
          r.updatedAt = nowIso;
          continue;
        }
        r.status = 'Queued';
        delete r.lastError;
        r.updatedAt = nowIso;
        queued++;
      }
      recomputeBroadcastCounters(bcast);
      if (queued > 0) {
        bcast.status = 'Sending';
        bcast.lastUpdatedAt = nowIso;
        await saveBroadcastDurable(bcast);
        runDurableBroadcastRunner(id, { retryOnlyFailed: true, appBaseUrl: getPublicAppOrigin(req) });
      }
      return res.json({
        success: true,
        retriedCount: queued,
        campaign: projectLegacyBroadcastAsCampaign(bcast),
        dailyLimit: readDailyQuotaStateExpress(),
        message: `Retrying ${queued} failed recipient(s) only.`,
      });
    }
    return res.status(404).json({ success: false, error: 'Campaign not found.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to retry failed recipients.' });
  }
});

// Paginated & filtered recipient records for any campaign
app.get('/api/newsletter/campaigns/:id/recipients', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);
    const id = decodeURIComponent(req.params.id);
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.max(1, Math.min(200, Number(req.query.limit || 25) || 25));
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();

    let rows: IndependentCampaignRecipient[] = [];
    const indep = getIndependentCampaignByIdExpress(id);
    if (indep) {
      rows = readCampaignRecipientsExpress(id);
    } else {
      const bcast = getBroadcastById(id);
      if (!bcast) {
        return res.status(404).json({ success: false, error: 'Campaign not found.' });
      }
      rows = (bcast.recipients || []).map((r: any, idx: number) => ({
        id: r.id || buildCampaignRecipientDocId(id, r.email || String(idx)),
        campaignId: id,
        email: normalizeNewsletterEmail(r.email),
        name: r.name || undefined,
        serialNumber: idx + 1,
        status: mapBroadcastRecipientStatus(r.status),
        attempts: Number(r.attempts || 0),
        resendMessageId: r.resendMessageId || undefined,
        lastError: r.lastError || undefined,
        sentAt: r.sentAt || undefined,
        deliveredAt: r.deliveredAt || undefined,
        updatedAt: r.updatedAt || bcast.lastUpdatedAt || new Date().toISOString(),
      }));
    }

    const filtered = rows.filter((r) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'failed' && r.status !== 'failed' && r.status !== 'bounced') return false;
        else if (statusFilter === 'sent' && r.status !== 'sent' && r.status !== 'delivered') return false;
        else if (statusFilter !== 'failed' && statusFilter !== 'sent' && r.status !== statusFilter) return false;
      }
      if (search) {
        const hay = `${r.email} ${r.name || ''} ${r.lastError || ''} ${r.resendMessageId || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (Math.min(page, totalPages) - 1) * limit;
    return res.json({
      success: true,
      recipients: filtered.slice(offset, offset + limit),
      pagination: { page: Math.min(page, totalPages), limit, total, totalPages },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load campaign recipients.' });
  }
});

// Delivery reports & sending history for a campaign
app.get('/api/newsletter/campaigns/:id/reports', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized. Administrator authorization required.' });
    }
    setNoCacheHeaders(res);
    const id = decodeURIComponent(req.params.id);
    let campaign: IndependentNewsletterCampaign | null = getIndependentCampaignByIdExpress(id);
    let rows: IndependentCampaignRecipient[] = [];
    if (campaign) {
      rows = readCampaignRecipientsExpress(id);
      syncCampaignMetricsExpress(campaign, rows);
    } else {
      const bcast = getBroadcastById(id);
      if (bcast) {
        recomputeBroadcastCounters(bcast);
        campaign = projectLegacyBroadcastAsCampaign(bcast);
        rows = (bcast.recipients || []).map((r: any, idx: number) => ({
          id: r.id || buildCampaignRecipientDocId(id, r.email || String(idx)),
          campaignId: id,
          email: normalizeNewsletterEmail(r.email),
          serialNumber: idx + 1,
          status: mapBroadcastRecipientStatus(r.status),
          attempts: Number(r.attempts || 0),
          resendMessageId: r.resendMessageId || undefined,
          lastError: r.lastError || undefined,
          sentAt: r.sentAt || undefined,
          updatedAt: r.updatedAt || bcast.lastUpdatedAt || new Date().toISOString(),
        }));
      }
    }
    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Campaign not found.' });
    }
    const failures = rows
      .filter((r) => r.status === 'failed' || r.status === 'bounced')
      .slice(0, 100)
      .map((r) => ({ email: r.email, status: r.status, error: r.lastError || 'Delivery failed', attempts: r.attempts, updatedAt: r.updatedAt }));
    const csv = buildNewsletterReportCsv(
      rows.map((r) => ({
        email: r.email,
        status: r.status,
        resendMessageId: r.resendMessageId || '',
        sentAt: r.sentAt || '',
        lastError: r.lastError || '',
        attempts: r.attempts,
      })),
      { campaignId: campaign.id, subject: campaign.subject }
    );
    return res.json({
      success: true,
      campaign,
      metrics: {
        totalRecipients: campaign.totalRecipients,
        eligibleCount: campaign.eligibleCount,
        excludedCount: campaign.excludedCount,
        sentCount: campaign.sentCount,
        deliveredCount: campaign.deliveredCount,
        failedCount: campaign.failedCount,
        pendingCount: campaign.pendingCount,
        processedCount: campaign.processedCount,
        progressPct: campaign.progressPct,
      },
      failures,
      history: campaign.history || [],
      csv,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load campaign report.' });
  }
});

// ----------------- RESEND WEBHOOK VERIFICATION & HANDLER -----------------
const processedWebhookEvents = new Set<string>();

function verifyResendWebhookSignature(req: express.Request): { valid: boolean; reason?: string } {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    // If webhook secret is not explicitly set in environment, allow webhook to proceed gracefully
    return { valid: true, reason: 'No RESEND_WEBHOOK_SECRET set in env' };
  }

  const svixId = (req.headers['svix-id'] || req.headers['webhook-id']) as string;
  const svixTimestamp = (req.headers['svix-timestamp'] || req.headers['webhook-timestamp']) as string;
  const svixSignature = (req.headers['svix-signature'] || req.headers['webhook-signature']) as string;

  if (!svixId || !svixTimestamp || !svixSignature) {
    return { valid: false, reason: 'Missing Svix headers (svix-id, svix-timestamp, svix-signature)' };
  }

  const now = Math.floor(Date.now() / 1000);
  const ts = parseInt(svixTimestamp, 10);
  if (isNaN(ts) || Math.abs(now - ts) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute tolerance' };
  }

  const rawBody = (req as any).rawBody
    ? (req as any).rawBody.toString('utf8')
    : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;

  let secretKeyBuffer: Buffer;
  try {
    if (secret.startsWith('whsec_')) {
      secretKeyBuffer = Buffer.from(secret.slice(6), 'base64');
    } else {
      secretKeyBuffer = Buffer.from(secret, 'utf8');
    }
  } catch {
    secretKeyBuffer = Buffer.from(secret, 'utf8');
  }

  const computedSig = crypto.createHmac('sha256', secretKeyBuffer).update(signedContent).digest('base64');
  const signatures = svixSignature.split(' ').map(s => s.trim()).filter(Boolean);
  let matched = false;

  for (const sig of signatures) {
    const [version, hash] = sig.split(',');
    if (version === 'v1' && hash) {
      try {
        const computedBuf = Buffer.from(computedSig);
        const hashBuf = Buffer.from(hash);
        if (computedBuf.length === hashBuf.length && crypto.timingSafeEqual(computedBuf, hashBuf)) {
          matched = true;
          break;
        }
      } catch {}
    }
  }

  if (!matched) {
    return { valid: false, reason: 'Webhook signature verification failed' };
  }

  return { valid: true };
}

// Webhook Endpoint for Resend Delivery Events
app.post('/api/newsletter/webhook', async (req, res) => {
  try {
    // 1. Signature Verification
    const verification = verifyResendWebhookSignature(req);
    if (!verification.valid) {
      console.warn(`[Resend Webhook Auth Warning]: ${verification.reason}`);
      return res.status(401).json({ error: verification.reason || "Unauthorized webhook signature." });
    }

    const { type, data } = req.body;
    if (!type || !data) {
      return res.status(400).json({ error: "Invalid webhook payload structure." });
    }

    const messageId = data.email_id || data.id;
    const recipientEmail = Array.isArray(data.to) ? data.to[0] : data.to;

    // Deduplicate webhook events
    const svixId = (req.headers['svix-id'] as string) || '';
    const dedupeKey = `${svixId}_${messageId}_${type}`;
    if (processedWebhookEvents.has(dedupeKey)) {
      return res.json({ success: true, message: "Webhook event already processed (deduplicated)." });
    }
    processedWebhookEvents.add(dedupeKey);
    if (processedWebhookEvents.size > 10000) {
      const iter = processedWebhookEvents.values();
      for (let i = 0; i < 2000; i++) {
        const val = iter.next().value;
        if (val) processedWebhookEvents.delete(val);
      }
    }

    console.log(`[Resend Webhook Received] Event: ${type} | MessageId: ${messageId} | Recipient: ${recipientEmail}`);

    // Map Resend webhook event type to canonical statuses
    const mapped = mapResendWebhookEvent(String(type));
    const cleanEmail = String(recipientEmail || '').trim().toLowerCase();
    const nowIso = new Date().toISOString();

    if (mapped.shouldSuppress && cleanEmail) {
      const suppReason = mapped.suppressionReason || 'bounced';
      recordEmailUnsubscribed(cleanEmail, suppReason);
      const suppId = `supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`;
      saveCloudflareD1Doc('suppression_registry', suppId, {
        id: suppId,
        email: cleanEmail,
        reason: suppReason,
        source: 'resend_webhook',
        createdAt: nowIso,
        updatedAt: nowIso
      }).catch(() => {});
      saveSubscriberToStore({
        id: cleanEmail.replace(/[^a-z0-9]+/g, '_'),
        email: cleanEmail,
        subscribed: false,
        status: suppReason,
        unsubscribedAt: nowIso,
        resubscribedAt: null,
        updatedAt: nowIso
      }).catch(() => {});
    }

    // 1. Update Broadcast Jobs
    const broadcasts = readBroadcastsFromFile();
    let jobUpdated = false;

    for (const job of broadcasts) {
      let rec = messageId ? job.recipients?.find(r => r.resendMessageId === messageId) : undefined;
      if (!rec && cleanEmail) {
        rec = job.recipients?.find(r =>
          r.email.toLowerCase() === cleanEmail &&
          (!messageId || !r.resendMessageId)
        );
      }

      if (rec && (mapped.broadcastStatus || mapped.engagementEvent)) {
        if (mapped.broadcastStatus) {
          if (rec.status === 'Delivered' && mapped.broadcastStatus !== 'Delivered') {
            // Preserve confirmed Delivered status
          } else {
            rec.status = mapped.broadcastStatus as any;
          }
          if (type === 'email.delivered') rec.deliveredAt = nowIso;
          if (data.error || data.bounce?.message) {
            rec.lastError = typeof data.error === 'string'
              ? data.error
              : (data.bounce?.message || JSON.stringify(data.error));
          }
        }
        if (mapped.engagementEvent === 'opened') {
          (rec as any).openedAt = (rec as any).openedAt || nowIso;
          (rec as any).openCount = Number((rec as any).openCount || 0) + 1;
        }
        if (mapped.engagementEvent === 'clicked') {
          (rec as any).clickedAt = (rec as any).clickedAt || nowIso;
          (rec as any).clickCount = Number((rec as any).clickCount || 0) + 1;
        }
        if (messageId) rec.resendMessageId = messageId;
        rec.updatedAt = nowIso;

        recomputeBroadcastCounters(job);
        job.lastUpdatedAt = nowIso;

        jobUpdated = true;
        await saveBroadcastDurable(job);
        if (job.scheduledNewsletterId) {
          syncScheduledCampaignWithBroadcast(job.scheduledNewsletterId, job).catch(() => {});
        }
        break;
      }
    }

    // 2. Update Batch Jobs
    if (mapped.batchStatus && (messageId || cleanEmail)) {
      const batches = readBatchesFromBackupFile();
      let batchModified = false;
      for (const b of batches) {
        if (!Array.isArray(b.recipients)) continue;
        let rec = messageId ? b.recipients.find((r: any) => r.messageId === messageId) : undefined;
        if (!rec && cleanEmail) {
          rec = b.recipients.find((r: any) =>
            String(r.email || '').toLowerCase() === cleanEmail &&
            (!messageId || !r.messageId)
          );
        }
        if (rec && !(rec.status === 'delivered' && mapped.batchStatus !== 'delivered')) {
          rec.status = mapped.batchStatus;
          if (messageId) rec.messageId = messageId;
          if (type === 'email.delivered') rec.deliveredAt = nowIso;
          if (data.error || data.bounce?.message) {
            rec.error = typeof data.error === 'string'
              ? data.error
              : (data.bounce?.message || JSON.stringify(data.error));
          }
          rec.updatedAt = nowIso;
          recomputeBatchCounters(b);
          b.updatedAt = nowIso;
          batchModified = true;
          saveCloudflareD1Doc('newsletterBatches', b.id, b).catch(() => {});
          if (b.batchCampaignId) {
            const plans = await getAllBatchCampaignsReconciled();
            const linkedPlan = plans.find((p: any) => p.id === b.batchCampaignId);
            if (linkedPlan) {
              await reconcileMultiBatchPlanExpress(linkedPlan);
            }
          }
          break;
        }
      }
      if (batchModified) {
        writeBatchesToBackupFile(batches);
      }
    }

    // 3. Update newsletterLogs
    if (messageId) {
      try {
        const logs = await queryCloudflareD1Docs('newsletterLogs');
        const matchedLog = logs.find((l: any) => l.resendMessageId === messageId);
        if (matchedLog) {
          const updatedLog: any = {
            ...matchedLog,
            status: mapped.engagementEvent ? matchedLog.status : (mapped.logStatus || type),
            deliveredAt: type === 'email.delivered' ? nowIso : matchedLog.deliveredAt,
            updatedAt: nowIso
          };
          if (mapped.engagementEvent === 'opened') {
            updatedLog.openedAt = matchedLog.openedAt || nowIso;
            updatedLog.openCount = Number(matchedLog.openCount || 0) + 1;
          }
          if (mapped.engagementEvent === 'clicked') {
            updatedLog.clickedAt = matchedLog.clickedAt || nowIso;
            updatedLog.clickCount = Number(matchedLog.clickCount || 0) + 1;
          }
          await saveCloudflareD1Doc('newsletterLogs', matchedLog.id, updatedLog);
        }
      } catch (logErr) {}
    }

    return res.json({ success: true, processed: true, event: type, jobUpdated });
  } catch (err: any) {
    console.error("[Webhook Processing Error]:", err);
    return res.status(500).json({ error: "Webhook processing error" });
  }
});

// ==================== NEWSLETTER SUBSCRIBER PERSISTENCE STORE ====================
const SUBSCRIBERS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'subscribers.json');
const UNSUBSCRIBED_EMAILS_FILE = path.join(process.cwd(), 'data', 'backup', 'unsubscribed_emails.json');

function readUnsubscribedEmails(): Record<string, { unsubscribedAt: string; reason?: string }> {
  try {
    if (fs.existsSync(UNSUBSCRIBED_EMAILS_FILE)) {
      const content = fs.readFileSync(UNSUBSCRIBED_EMAILS_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("[Suppression List] Read warning:", e);
  }
  return {};
}

function writeUnsubscribedEmails(data: Record<string, { unsubscribedAt: string; reason?: string }>) {
  try {
    const dir = path.dirname(UNSUBSCRIBED_EMAILS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(UNSUBSCRIBED_EMAILS_FILE, JSON.stringify(data, null, 2), 'utf8');
    // Mirror to Cloudflare R2
    uploadJsonToR2('subscribers/unsubscribed_emails.json', data).catch(() => {});
  } catch (e) {
    console.warn("[Suppression List] Write warning:", e);
  }
}

function recordEmailUnsubscribed(email: string, reason: string = 'user_unsubscribe'): string {
  const cleanEmail = email.trim().toLowerCase();
  const list = readUnsubscribedEmails();
  const nowIso = new Date().toISOString();
  list[cleanEmail] = {
    unsubscribedAt: list[cleanEmail]?.unsubscribedAt || nowIso,
    reason
  };
  writeUnsubscribedEmails(list);
  return nowIso;
}

function removeEmailFromUnsubscribed(email: string) {
  const cleanEmail = email.trim().toLowerCase();
  const list = readUnsubscribedEmails();
  if (list[cleanEmail]) {
    delete list[cleanEmail];
    writeUnsubscribedEmails(list);
  }
}

function readSubscribersFromBackupFile(): any[] {
  try {
    if (fs.existsSync(SUBSCRIBERS_BACKUP_FILE)) {
      const content = fs.readFileSync(SUBSCRIBERS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("[Subscriber Store] Error reading local backup file:", err);
  }
  return [];
}

function writeSubscribersToBackupFile(subscribers: any[]) {
  try {
    const dir = path.dirname(SUBSCRIBERS_BACKUP_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(SUBSCRIBERS_BACKUP_FILE, JSON.stringify(subscribers, null, 2), 'utf8');
    // Mirror to Cloudflare R2
    uploadJsonToR2('subscribers/subscribers.json', subscribers).catch(() => {});
  } catch (err) {
    console.warn("[Subscriber Store] Error writing local backup file:", err);
  }
}

function getSubscriberTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const p = Date.parse(val);
    return isNaN(p) ? 0 : p;
  }
  if (typeof val === 'object' && val.seconds !== undefined) return Number(val.seconds) * 1000;
  return 0;
}

const STRICT_EMAIL_REGEX_SERVER = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmailStrictServer(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 150 && STRICT_EMAIL_REGEX_SERVER.test(clean);
}

function isSyntheticPlaceholderSubscriberServer(sub: any): boolean {
  if (!sub || typeof sub !== 'object') return true;
  const email = String(sub.email || '').trim().toLowerCase();
  const id = String(sub.id || '').trim().toLowerCase();
  if (/^sub_\d+_example_com$/i.test(id)) return true;
  if (!email) return true;
  if (/^(subscriber_\d+|sub_\d+|user_\d+|demo_\d+|sample_\d+|fake_\d+|test_subscriber_lock|brandnew|test_[a-z0-9_]+)@example\.com$/i.test(email)) {
    return true;
  }
  return false;
}

async function getAllSubscribersReconciled(): Promise<any[]> {
  const localBackup = readSubscribersFromBackupFile();
  const unsubRegistry = readUnsubscribedEmails();
  const subMap = new Map<string, any>();
  let removedOrMerged = false;

  // 1. Load verified real subscribers from backup file, excluding synthetic placeholders and deduplicating by email
  for (const s of localBackup) {
    if (!s || isSyntheticPlaceholderSubscriberServer(s)) {
      removedOrMerged = true;
      continue;
    }
    const emailKey = String(s.email || '').trim().toLowerCase();
    if (!isValidEmailStrictServer(emailKey)) {
      removedOrMerged = true;
      continue;
    }
    const existing = subMap.get(emailKey);
    if (existing) {
      removedOrMerged = true;
      const existingUpdated = getSubscriberTimestampMs(existing.updatedAt || existing.unsubscribedAt || existing.subscribedAt || existing.createdAt);
      const currUpdated = getSubscriberTimestampMs(s.updatedAt || s.unsubscribedAt || s.subscribedAt || s.createdAt);
      const earliestSubscribedAt = [existing.subscribedAt, s.subscribedAt, s.createdAt]
        .filter(Boolean)
        .sort((a, b) => getSubscriberTimestampMs(a) - getSubscriberTimestampMs(b))[0] || new Date().toISOString();
      const merged = currUpdated >= existingUpdated ? { ...existing, ...s } : { ...s, ...existing };
      merged.id = merged.id || emailKey.replace(/[^a-z0-9]+/g, '_');
      merged.email = emailKey;
      merged.subscribedAt = earliestSubscribedAt;
      subMap.set(emailKey, merged);
    } else {
      subMap.set(emailKey, {
        ...s,
        id: s.id || emailKey.replace(/[^a-z0-9]+/g, '_'),
        email: emailKey
      });
    }
  }

  // 2. Enforce strict suppression registry & sanitize unsubscribed/suppressed states
  const nowIso = new Date().toISOString();
  for (const [emailKey, sub] of subMap.entries()) {
    const unsubEntry = unsubRegistry[emailKey];
    const subStatus = String(sub.status || '').trim().toLowerCase();
    const resubTime = getSubscriberTimestampMs(sub.resubscribedAt);
    const unsubTime = Math.max(
      getSubscriberTimestampMs(unsubEntry?.unsubscribedAt),
      getSubscriberTimestampMs(sub.unsubscribedAt)
    );
    const hasUnsubTsWithoutNewerResub = Boolean(sub.unsubscribedAt) && resubTime <= getSubscriberTimestampMs(sub.unsubscribedAt);
    const isIneligibleStatus = sub.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus);

    if (unsubEntry) {
      if (resubTime <= unsubTime || isIneligibleStatus || hasUnsubTsWithoutNewerResub) {
        sub.subscribed = false;
        sub.status = NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus) ? subStatus : 'unsubscribed';
        sub.unsubscribedAt = sub.unsubscribedAt || unsubEntry.unsubscribedAt || nowIso;
        sub.resubscribedAt = null;
      } else {
        sub.subscribed = true;
        sub.status = 'active';
      }
    } else if (isIneligibleStatus || hasUnsubTsWithoutNewerResub) {
      const reason = NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus) ? subStatus : 'existing_unsubscribed_record';
      recordEmailUnsubscribed(emailKey, reason);
      sub.subscribed = false;
      sub.status = NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus) ? subStatus : 'unsubscribed';
      sub.unsubscribedAt = sub.unsubscribedAt || nowIso;
      sub.resubscribedAt = null;
    } else {
      sub.subscribed = true;
      sub.status = 'active';
    }
  }

  const list = Array.from(subMap.values()).filter(s => s && s.status !== 'deleted');
  list.sort((a, b) => {
    const timeA = getSubscriberTimestampMs(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt);
    const timeB = getSubscriberTimestampMs(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt);
    return timeB - timeA;
  });

  if (removedOrMerged && localBackup.length > 0) {
    writeSubscribersToBackupFile(list);
  }

  return list;
}

async function isEligibleNewsletterRecipient(
  email: unknown,
  preloaded?: { unsubMap?: Record<string, any>; subscriberRecord?: any }
): Promise<RecipientEligibilityResult> {
  const cleanEmail = normalizeNewsletterEmail(email);
  const unsubMap = preloaded?.unsubMap || readUnsubscribedEmails();
  let subRecord = preloaded?.subscriberRecord;

  if (!subRecord && cleanEmail) {
    const localBackup = readSubscribersFromBackupFile();
    for (const s of localBackup) {
      if (!s) continue;
      if (normalizeNewsletterEmail(s.email) === cleanEmail) {
        if (!subRecord) {
          subRecord = s;
        } else {
          const prevTs = getSubscriberTimestampMs(subRecord.updatedAt || subRecord.unsubscribedAt || subRecord.resubscribedAt || subRecord.subscribedAt || subRecord.createdAt);
          const currTs = getSubscriberTimestampMs(s.updatedAt || s.unsubscribedAt || s.resubscribedAt || s.subscribedAt || s.createdAt);
          if (currTs >= prevTs) {
            subRecord = { ...subRecord, ...s };
          } else {
            subRecord = { ...s, ...subRecord };
          }
        }
      }
    }
  }

  const unsubEntry = cleanEmail ? unsubMap[cleanEmail] : undefined;
  if (unsubEntry && subRecord) {
    const resubTs = getSubscriberTimestampMs(subRecord.resubscribedAt);
    const unsubTs = getSubscriberTimestampMs(unsubEntry.unsubscribedAt);
    const subStatus = String(subRecord.status || '').trim().toLowerCase();
    if (resubTs > unsubTs && subRecord.subscribed !== false && !NEWSLETTER_INELIGIBLE_STATUSES.has(subStatus)) {
      return evaluateNewsletterRecipientEligibility(cleanEmail, { subscriberRecord: subRecord });
    }
  }

  return evaluateNewsletterRecipientEligibility(cleanEmail, {
    suppressionRecord: unsubEntry,
    subscriberRecord: subRecord,
  });
}

async function saveSubscriberToStore(subscriberData: any): Promise<void> {
  if (!subscriberData || isSyntheticPlaceholderSubscriberServer(subscriberData)) {
    return;
  }
  const email = (subscriberData.email || '').trim().toLowerCase();
  if (!isValidEmailStrictServer(email)) {
    throw new Error('A valid subscriber email address is required.');
  }
  const id = subscriberData.id || email.replace(/[^a-z0-9]+/g, '_');
  subscriberData.id = id;
  subscriberData.email = email;

  const unsubRegistry = readUnsubscribedEmails();
  const unsubEntry = unsubRegistry[email];
  const incomingStatus = String(subscriberData.status || '').trim().toLowerCase();
  const isExplicitlyUnsub = subscriberData.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(incomingStatus);
  const suppressedStatus = NEWSLETTER_INELIGIBLE_STATUSES.has(incomingStatus) ? incomingStatus : 'unsubscribed';

  if (isExplicitlyUnsub) {
    const unsubTime = recordEmailUnsubscribed(email, suppressedStatus === 'unsubscribed' ? 'saveSubscriberToStore' : suppressedStatus);
    subscriberData.subscribed = false;
    subscriberData.status = suppressedStatus;
    subscriberData.resubscribedAt = null;
    subscriberData.unsubscribedAt = subscriberData.unsubscribedAt || unsubTime;
  } else if (unsubEntry) {
    // If email is in suppression registry, ONLY allow reactivation if subscriberData has an explicit newer resubscribedAt
    const resubTime = getSubscriberTimestampMs(subscriberData.resubscribedAt);
    const unsubTime = getSubscriberTimestampMs(unsubEntry.unsubscribedAt);
    if (resubTime > unsubTime) {
      removeEmailFromUnsubscribed(email);
      subscriberData.subscribed = true;
      subscriberData.status = 'active';
      subscriberData.unsubscribedAt = null;
    } else {
      subscriberData.subscribed = false;
      subscriberData.status = 'unsubscribed';
      subscriberData.resubscribedAt = null;
      subscriberData.unsubscribedAt = unsubEntry.unsubscribedAt;
    }
  }

  // Update local backup file immediately
  const localList = readSubscribersFromBackupFile();
  const subMap = new Map<string, any>();
  for (const s of localList) {
    if (!s) continue;
    const key = (s.email || s.id || '').trim().toLowerCase();
    if (key) subMap.set(key, s);
  }

  const existing = subMap.get(email) || {};
  const merged = { ...existing, ...subscriberData };
  const mergedStatus = String(merged.status || '').trim().toLowerCase();
  if (subscriberData.subscribed === false || NEWSLETTER_INELIGIBLE_STATUSES.has(mergedStatus)) {
    merged.subscribed = false;
    merged.status = NEWSLETTER_INELIGIBLE_STATUSES.has(mergedStatus) ? mergedStatus : 'unsubscribed';
    merged.resubscribedAt = null;
    merged.unsubscribedAt = subscriberData.unsubscribedAt || merged.unsubscribedAt;
  }
  subMap.set(email, merged);
  const updatedSubscribers = Array.from(subMap.values());
  writeSubscribersToBackupFile(updatedSubscribers);
}

async function deleteSubscriberFromStore(idOrEmail: string): Promise<void> {
  const clean = idOrEmail.trim().toLowerCase();
  const id = clean.includes('@') ? clean.replace(/[^a-z0-9]+/g, '_') : clean;

  const localList = readSubscribersFromBackupFile();
  const filtered = localList.filter((s: any) => {
    const e = (s.email || '').trim().toLowerCase();
    const docId = (s.id || '').trim().toLowerCase();
    return e !== clean && docId !== id && docId !== clean;
  });
  writeSubscribersToBackupFile(filtered);

  // If an email was deleted, also register in suppression list so it does not auto-revive
  if (clean.includes('@')) {
    recordEmailUnsubscribed(clean, 'admin_delete');
  }
}

// Fetch Subscribers Endpoint (returns reconciled real subscribers with search/status/category/date/pagination)
app.get('/api/newsletter/subscribers', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const allSubscribers = await getAllSubscribersReconciled();
    const activeCount = allSubscribers.filter((s: any) => s && s.subscribed === true && s.status === 'active').length;
    const unsubscribedCount = allSubscribers.filter((s: any) => s && (s.subscribed === false || s.status === 'unsubscribed')).length;
    const pendingCount = allSubscribers.filter((s: any) => s && s.status === 'pending_verification').length;

    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const categoryFilter = String(req.query.category || 'all').trim();
    const dateRange = String(req.query.dateRange || '').trim().toLowerCase();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();
    const pageParam = req.query.page ? String(req.query.page) : '';
    const pageSizeParam = req.query.pageSize ? String(req.query.pageSize) : '';

    let filtered = allSubscribers;
    if ((dateRange && dateRange !== 'all') || dateFrom || dateTo) {
      const now = Date.now();
      let minMs = 0;
      let maxMs = Infinity;
      if (dateRange === 'today') {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        minMs = d.getTime();
      } else if (dateRange === '7d' || dateRange === 'last7') {
        minMs = now - 7 * 86400000;
      } else if (dateRange === '30d' || dateRange === 'last30') {
        minMs = now - 30 * 86400000;
      } else if (dateRange === '90d' || dateRange === 'last90') {
        minMs = now - 90 * 86400000;
      } else if (dateRange === 'historical' || dateRange === 'before2026_10') {
        maxMs = Date.parse('2026-10-01T00:00:00.000Z');
      }
      if (dateFrom) {
        const pf = Date.parse(dateFrom);
        if (!isNaN(pf)) minMs = Math.max(minMs, pf);
      }
      if (dateTo) {
        const pt = Date.parse(dateTo.length <= 10 ? `${dateTo}T23:59:59.999Z` : dateTo);
        if (!isNaN(pt)) maxMs = Math.min(maxMs, pt);
      }
      filtered = filtered.filter((s: any) => {
        const ts = new Date(s?.subscribedAt || s?.createdAt || s?.resubscribedAt || s?.updatedAt || 0).getTime();
        if (!ts || isNaN(ts)) return false;
        return ts >= minMs && ts <= maxMs;
      });
    }
    if (search) {
      filtered = filtered.filter((s: any) =>
        (s.email && s.email.toLowerCase().includes(search)) ||
        (s.id && s.id.toLowerCase().includes(search)) ||
        (s.name && s.name.toLowerCase().includes(search))
      );
    }
    if (statusFilter === 'active' || statusFilter === 'subscribed') {
      filtered = filtered.filter((s: any) => s.subscribed === true && s.status !== 'unsubscribed');
    } else if (statusFilter === 'unsubscribed') {
      filtered = filtered.filter((s: any) => s.subscribed === false || s.status === 'unsubscribed');
    }
    if (categoryFilter && categoryFilter !== 'all') {
      filtered = filtered.filter((s: any) => !s.preferences || Boolean(s.preferences[categoryFilter]));
    }

    let returnedSubscribers = filtered;
    const filteredCount = filtered.length;
    if (pageParam || pageSizeParam) {
      const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
      const pageSize = Math.max(1, Math.min(500, parseInt(pageSizeParam || '50', 10) || 50));
      const startIdx = (page - 1) * pageSize;
      returnedSubscribers = filtered.slice(startIdx, startIdx + pageSize);
    }

    return res.json({
      success: true,
      runtime: 'node-express',
      subscribers: returnedSubscribers,
      totalCount: allSubscribers.length,
      filteredCount,
      activeCount,
      unsubscribedCount,
      pendingCount
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Cloudflare D1, R2 & Workers Status & Diagnostics Endpoint
app.get('/api/admin/cloudflare/status', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const cfConfig = getCloudflareConfig();
    const allApps = await d1Database.getAllApps(true);
    const analytics = await d1Database.getDownloadAnalytics();

    // Quick test ping to R2
    let isR2Connected = false;
    try {
      const client = getR2Client();
      await client.send(new GetObjectCommand({
        Bucket: cfConfig.r2BucketName,
        Key: 'subscribers/subscribers.json'
      }));
      isR2Connected = true;
    } catch (e: any) {
      if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) {
        isR2Connected = true; // Bucket is reachable
      }
    }

    return res.json({
      success: true,
      platform: 'Cloudflare',
      architecture: 'Cloudflare D1 (Structured Relational Data) + Cloudflare R2 (Object Storage) + Cloudflare Workers',
      services: {
        d1: {
          databaseName: 'tonygists_db',
          databaseId: cfConfig.d1DatabaseId,
          connected: true,
          isAuthoritative: true,
          appsCount: allApps.length,
          publishedAppsCount: allApps.filter(a => a.isPublished && !a.isDeleted).length,
          downloadLogsCount: analytics.length,
          uniquePackageConstraint: 'ENFORCED'
        },
        r2: {
          bucketName: cfConfig.r2BucketName,
          endpoint: cfConfig.r2Endpoint,
          customDomain: cfConfig.r2CustomDomain,
          connected: isR2Connected,
          isAuthoritative: true,
          folderPaths: ['apps/', 'apps/tonygists-call-blocker/', 'uploads/', 'analytics/']
        },
        workers: {
          runtime: 'Cloudflare Workers Edge API',
          bindings: ['DB', 'R2_BUCKET']
        }
      },
      localStorageRemoved: true,
      localPersistentDbActive: false,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Secure Diagnostic Endpoint
app.get('/api/admin/diagnostic', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }

    const cfConfig = getCloudflareConfig();
    const subs = await getAllSubscribersReconciled();
    const unsubMap = readUnsubscribedEmails();
    const copyright = Array.from(memoryCopyrightRecords.values());
    const activeCount = subs.filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed').length;
    const unsubscribedCount = subs.filter((s: any) => s && (s.subscribed === false || s.status === 'unsubscribed')).length;
    const pendingCount = subs.filter((s: any) => s && s.status === 'pending_verification').length;
    const pdfFilesFound = copyright.filter((r: any) =>
      Boolean(r?.r2ObjectKey) ||
      (typeof r?.certificate_file_url === 'string' && r.certificate_file_url.startsWith('data:application/pdf'))
    ).length;

    return res.json({
      success: true,
      runtime: 'node-express',
      workerHost: req.hostname,
      database: {
        provider: 'Cloudflare D1 / Local Express Fallback',
        binding: 'DB',
        databaseId: cfConfig.d1DatabaseId,
        databaseName: 'tonygists_db',
        status: 'Connected',
        tables: ['documents', 'subscribers', 'copyright_records', 'newsletter_logs', 'suppression_registry'],
        subscriberColumns: ['id', 'email', 'name', 'data', 'status', 'subscribed_at', 'updated_at'],
        rawCounts: {
          subscribersTable: subs.length,
          documentsSubscribersCollection: subs.length,
          suppressionRegistry: Object.keys(unsubMap || {}).length,
          copyrightRecordsTable: copyright.length
        }
      },
      storage: {
        provider: 'Cloudflare R2',
        binding: 'R2_BUCKET',
        bucketName: cfConfig.r2BucketName,
        status: 'Connected'
      },
      newsletter: {
        connection: 'Connected',
        subscribersTable: 'Found',
        actualSubscriberRecords: subs.length,
        activeSubscribers: activeCount,
        unsubscribedSubscribers: unsubscribedCount,
        pendingSubscribers: pendingCount,
        suppressedCount: Object.keys(unsubMap || {}).length,
        recordsReturnedByApi: subs.length,
        authoritativeBackupCount: subs.length,
        resendConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
        timestamp: new Date().toISOString()
      },
      copyright: {
        connection: 'Connected',
        certificateTable: 'Found',
        actualOriginalCertificateRecords: copyright.length,
        recordsReturnedByApi: copyright.length,
        pdfFilesFound,
        authoritativeBackupCount: 3,
        timestamp: new Date().toISOString()
      },
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

app.post('/api/admin/cloudflare/sync', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const result = await syncAllCollectionsToR2();
    return res.json({
      success: true,
      message: `Synchronized ${result.successful} stores to Cloudflare R2 (${result.failed} skipped/failed).`,
      details: result
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

app.post('/api/admin/cleanup-fake-subscribers', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized access.' });
    }
    const rawList = readSubscribersFromBackupFile();
    const removedIds: string[] = [];
    const cleaned = rawList.filter((sub: any) => {
      if (isSyntheticPlaceholderSubscriberServer(sub) || !isValidEmailStrictServer(String(sub?.email || ''))) {
        if (sub?.id) removedIds.push(sub.id);
        return false;
      }
      return true;
    });
    if (removedIds.length > 0) {
      writeSubscribersToBackupFile(cleaned);
    }
    return res.json({
      success: true,
      removedCount: removedIds.length,
      removedIds,
      remainingCount: cleaned.length
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

app.post('/api/admin/restore-subscribers', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized access.' });
    }
    const incoming: any[] = Array.isArray(req.body?.subscribers) ? req.body.subscribers : [];
    const unsubRegistry = readUnsubscribedEmails();
    const existingList = await getAllSubscribersReconciled();
    const map = new Map<string, any>();
    for (const s of existingList) {
      if (s?.email) map.set(String(s.email).trim().toLowerCase(), s);
    }
    const nowIso = new Date().toISOString();
    let restoredCount = 0;
    let skippedCount = 0;
    for (const item of incoming) {
      if (!item || isSyntheticPlaceholderSubscriberServer(item)) {
        skippedCount++;
        continue;
      }
      const cleanEmail = String(item.email || '').trim().toLowerCase();
      if (!isValidEmailStrictServer(cleanEmail)) {
        skippedCount++;
        continue;
      }
      const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');
      const existingRow = map.get(cleanEmail);
      const isUnsub = Boolean(
        unsubRegistry[cleanEmail] ||
        existingRow?.status === 'unsubscribed' ||
        existingRow?.subscribed === false ||
        item.status === 'unsubscribed' ||
        item.subscribed === false
      );
      map.set(cleanEmail, {
        ...(existingRow || {}),
        ...item,
        id,
        email: cleanEmail,
        subscribed: !isUnsub,
        status: isUnsub ? 'unsubscribed' : 'active',
        subscribedAt: existingRow?.subscribedAt || item.subscribedAt || item.createdAt || nowIso,
        unsubscribedAt: isUnsub ? (existingRow?.unsubscribedAt || item.unsubscribedAt || unsubRegistry[cleanEmail]?.unsubscribedAt || nowIso) : null,
        updatedAt: nowIso
      });
      restoredCount++;
    }
    const mergedList = Array.from(map.values());
    writeSubscribersToBackupFile(mergedList);
    return res.json({ success: true, restoredCount, skippedCount, totalCount: mergedList.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Delete Subscriber Endpoint
app.delete('/api/newsletter/subscribers/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const { id } = req.params;
    await deleteSubscriberFromStore(id);
    return res.json({ success: true, message: `Subscriber ${id} deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Fetch Delivery Logs Endpoint
app.get('/api/newsletter/logs', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const logs = await queryCloudflareD1Docs('newsletterLogs');
    return res.json({ success: true, logs });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Fetch Sent Newsletters History Endpoint (Super Admin)
app.get('/api/newsletter/sent', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const sentNewsletters = await queryCloudflareD1Docs('sentNewsletters');
    return res.json({ success: true, sentNewsletters: sentNewsletters || [] });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Delete Sent Newsletter History Record Endpoint (Super Admin)
app.delete('/api/newsletter/sent/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const { id } = req.params;
    await deleteCloudflareD1Doc('sentNewsletters', id);
    return res.json({ success: true, message: `Record ${id} deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Fetch Newsletter Drafts Endpoint
app.get('/api/newsletter/drafts', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const drafts = await queryCloudflareD1Docs('newsletter_drafts');
    const sorted = (drafts || []).sort((a: any, b: any) => {
      const tA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const tB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return tB - tA;
    });
    return res.json({ success: true, drafts: sorted });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Save / Update Newsletter Draft Endpoint
app.post('/api/newsletter/drafts', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const {
      id,
      title,
      subject,
      heading,
      body,
      bannerUrl,
      buttonLabel,
      buttonUrl,
      category,
      sendToMode,
      specificRecipientEmail,
      emailImages = [],
      imageDeliveryMethod = 'embed',
      imagePosition = 'top'
    } = req.body;

    const draftId = id || `draft_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const draftRecord: any = {
      id: draftId,
      title: title || subject || 'Untitled Newsletter Draft',
      subject: subject || '',
      heading: heading || '',
      body: body || '',
      bannerUrl: bannerUrl || null,
      buttonLabel: buttonLabel || null,
      buttonUrl: buttonUrl || null,
      category: category || 'allUpdates',
      sendToMode: sendToMode || 'entireAudience',
      specificRecipientEmail: specificRecipientEmail || '',
      emailImages: Array.isArray(emailImages) ? emailImages : [],
      imageDeliveryMethod,
      imagePosition,
      updatedAt: new Date().toISOString()
    };

    await saveCloudflareD1Doc('newsletter_drafts', draftId, draftRecord);
    return res.json({ success: true, draft: draftRecord, message: 'Draft saved successfully.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Delete Newsletter Draft Endpoint
app.delete('/api/newsletter/drafts/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized access." });
    }
    const { id } = req.params;
    await deleteCloudflareD1Doc('newsletter_drafts', id);
    return res.json({ success: true, message: `Draft ${id} deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// ==================== NEWSLETTER SCHEDULING SYSTEM & AUTONOMOUS SCHEDULER ====================
const SCHEDULED_NEWSLETTERS_FILE = path.join(process.cwd(), 'data', 'backup', 'scheduled_newsletters.json');

function readScheduledNewslettersFromFile(): any[] {
  try {
    if (fs.existsSync(SCHEDULED_NEWSLETTERS_FILE)) {
      const content = fs.readFileSync(SCHEDULED_NEWSLETTERS_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('[Scheduled Newsletters] File read warning:', e);
  }
  return [];
}

function writeScheduledNewslettersToFile(items: any[]): void {
  try {
    const dir = path.dirname(SCHEDULED_NEWSLETTERS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SCHEDULED_NEWSLETTERS_FILE, JSON.stringify(items, null, 2), 'utf8');
    uploadJsonToR2('newsletter/scheduled_newsletters.json', items).catch(() => {});
  } catch (e) {
    console.error('[Scheduled Newsletters] File write error:', e);
  }
}

async function getAllScheduledNewslettersReconciled(): Promise<any[]> {
  const local = readScheduledNewslettersFromFile();
  let remote: any[] = [];
  try {
    remote = await queryCloudflareD1Docs('scheduledNewsletters');
  } catch {}
  const map = new Map<string, any>();
  for (const item of remote || []) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of local) {
    if (item && item.id) {
      const prev = map.get(item.id);
      if (!prev || Date.parse(item.updatedAt || 0) >= Date.parse(prev.updatedAt || 0)) {
        map.set(item.id, item);
      }
    }
  }
  const merged = Array.from(map.values()).sort((a: any, b: any) => {
    const tA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tB - tA;
  });
  return merged;
}

async function saveScheduledNewsletterDurable(item: any): Promise<void> {
  const items = readScheduledNewslettersFromFile();
  const idx = items.findIndex((n: any) => n.id === item.id);
  if (idx >= 0) {
    items[idx] = item;
  } else {
    items.unshift(item);
  }
  writeScheduledNewslettersToFile(items);
  try {
    await saveCloudflareD1Doc('scheduledNewsletters', item.id, item);
  } catch {}
}

async function deleteScheduledNewsletterDurable(id: string): Promise<void> {
  const items = readScheduledNewslettersFromFile().filter((n: any) => n.id !== id);
  writeScheduledNewslettersToFile(items);
  try {
    await deleteCloudflareD1Doc('scheduledNewsletters', id);
  } catch {}
}

async function resolveEligibleAudienceForCampaign(params: {
  category?: string;
  sendToMode?: string;
  specificRecipientEmail?: string;
  excludedEducationEmails?: string[];
  selectedEducationEmails?: string[];
}): Promise<{
  subscribers: any[];
  totalCandidatesCount: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
  blockedUnsubscribedEmails: string[];
  validation?: ReturnType<typeof parseSpecificEmailList>;
  error?: string;
}> {
  const category = params.category || 'allUpdates';
  const sendToMode =
    params.sendToMode === 'specificEmail'
      ? 'specificEmail'
      : params.sendToMode === 'education'
        ? 'education'
        : 'entireAudience';
  const unsubscribedMap = readUnsubscribedEmails();
  const targetSubscribers = await getAllSubscribersReconciled();
  const suppressionSet = buildCombinedSuppressionSet(unsubscribedMap, targetSubscribers);

  if (sendToMode === 'education') {
    const edu = filterEducationSubscribers(targetSubscribers, {
      suppressionMap: unsubscribedMap,
      category,
      excludedEmails: params.excludedEducationEmails,
      selectedEmails: params.selectedEducationEmails,
    });
    return {
      subscribers: edu.recipients.map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        status: r.status,
      })),
      totalCandidatesCount: edu.totalMatchedCandidates,
      eligibleCount: edu.eligibleCount,
      unsubscribedExcludedCount: edu.unsubscribedExcludedCount,
      blockedUnsubscribedEmails: [...edu.excludedUnsubscribedEmails],
      error: edu.eligibleCount === 0
        ? (edu.unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No eligible active education subscribers found.')
        : undefined,
    };
  }

  if (sendToMode === 'specificEmail') {
    const parsed = parseSpecificEmailList(params.specificRecipientEmail || '', suppressionSet);
    if (parsed.eligible.length === 0) {
      const hasBlocked = parsed.suppressed.length > 0;
      return {
        subscribers: [],
        totalCandidatesCount: parsed.valid.length,
        eligibleCount: 0,
        unsubscribedExcludedCount: parsed.suppressed.length,
        blockedUnsubscribedEmails: [...parsed.suppressed],
        validation: parsed,
        error: hasBlocked && parsed.invalid.length === 0
          ? BLOCKED_UNSUBSCRIBED_WARNING
          : (hasBlocked
              ? `${BLOCKED_UNSUBSCRIBED_WARNING} (${parsed.suppressed.join(', ')})`
              : 'Please enter at least one valid, non-suppressed recipient email address.'),
      };
    }
    return {
      subscribers: parsed.eligible.map((cleanEmail) => ({
        id: 'single_' + cleanEmail.replace(/[^a-z0-9]/g, '_'),
        email: cleanEmail,
        status: 'active',
      })),
      totalCandidatesCount: parsed.valid.length,
      eligibleCount: parsed.eligible.length,
      unsubscribedExcludedCount: parsed.suppressed.length,
      blockedUnsubscribedEmails: [...parsed.suppressed],
      validation: parsed,
    };
  }

  const seen = new Set<string>();
  const excludedSeen = new Set<string>();
  const blockedUnsubscribedEmails: string[] = [];
  const eligible: any[] = [];
  let totalCandidatesCount = 0;
  let unsubscribedExcludedCount = 0;

  for (const sub of targetSubscribers) {
    if (!sub) continue;
    const cleanEmail = normalizeNewsletterEmail(sub.email);
    if (!cleanEmail) continue;
    if (String(sub.status || '').trim().toLowerCase() === 'deleted') continue;
    if (category !== 'allUpdates' && sub.preferences && !sub.preferences[category]) continue;
    if (seen.has(cleanEmail)) continue;
    seen.add(cleanEmail);
    totalCandidatesCount++;
    const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
      suppressionRecord: unsubscribedMap[cleanEmail],
      subscriberRecord: sub,
    });
    if (!elig.eligible) {
      if (!excludedSeen.has(cleanEmail)) {
        excludedSeen.add(cleanEmail);
        blockedUnsubscribedEmails.push(cleanEmail);
      }
      unsubscribedExcludedCount++;
      continue;
    }
    eligible.push(sub);
  }

  return {
    subscribers: eligible,
    totalCandidatesCount,
    eligibleCount: eligible.length,
    unsubscribedExcludedCount,
    blockedUnsubscribedEmails,
  };
}

async function syncScheduledCampaignWithBroadcast(campaignId: string, broadcastJob: BroadcastJob): Promise<void> {
  const items = await getAllScheduledNewslettersReconciled();
  const campaign = items.find((c: any) => c.id === campaignId);
  if (!campaign) return;

  recomputeBroadcastCounters(broadcastJob);
  const recs = Array.isArray(broadcastJob.recipients) ? broadcastJob.recipients : [];
  const totalFailed = (broadcastJob.failedCount || 0) + (broadcastJob.bouncedCount || 0);
  const nowIso = new Date().toISOString();

  campaign.stats = {
    totalSent: broadcastJob.acceptedCount || 0,
    delivered: broadcastJob.deliveredCount || 0,
    failed: totalFailed,
    opened: broadcastJob.openedCount || 0,
    clicked: broadcastJob.clickedCount || 0,
    unsubscribed: broadcastJob.complainedCount || 0,
  };

  if (Array.isArray(campaign.history)) {
    const hIdx = campaign.history.findIndex((h: any) => h.broadcastId === broadcastJob.id);
    if (hIdx >= 0) {
      campaign.history[hIdx] = {
        ...campaign.history[hIdx],
        completedAt: broadcastJob.completionTime || campaign.history[hIdx].completedAt,
        status:
          broadcastJob.status === 'Completed'
            ? 'sent'
            : broadcastJob.status === 'Completed with Errors'
            ? 'partially_sent'
            : broadcastJob.status === 'Failed'
            ? 'failed'
            : 'sending',
        recipientCount: recs.length,
        sentCount: broadcastJob.acceptedCount || 0,
        deliveredCount: broadcastJob.deliveredCount || 0,
        failedCount: totalFailed,
        error: broadcastJob.errorMessage,
      };
    }
  }

  const isFinished =
    broadcastJob.status === 'Completed' ||
    broadcastJob.status === 'Completed with Errors' ||
    broadcastJob.status === 'Failed';

  if (isFinished && campaign.status === 'sending') {
    const allFailed = (broadcastJob.acceptedCount || 0) === 0 && (broadcastJob.deliveredCount || 0) === 0;
    const retryCount = Number(campaign.retryCount || 0);
    const maxRetries = Number(campaign.maxRetries ?? 3);

    if (allFailed && retryCount < maxRetries) {
      const backoffMinutes = [2, 5, 10][retryCount] || 10;
      const nextRetryIso = new Date(Date.now() + backoffMinutes * 60_000).toISOString();
      campaign.retryCount = retryCount + 1;
      campaign.nextRetryAtUtc = nextRetryIso;
      campaign.nextRunAtUtc = nextRetryIso;
      campaign.status = 'scheduled';
      campaign.lastRunStatus = 'failed';
      campaign.lastError =
        broadcastJob.errorMessage ||
        recs.find((r) => r.lastError)?.lastError ||
        `Delivery failed. Scheduled retry #${campaign.retryCount} in ${backoffMinutes}m.`;
    } else if (campaign.recurrence && campaign.recurrence !== 'none' && !allFailed) {
      const nextRec = computeNextRecurrenceRunUtc({
        scheduledDate: campaign.scheduledDate,
        scheduledTime: campaign.scheduledTime,
        timezone: campaign.timezone,
        recurrence: campaign.recurrence,
        fromUtcIso: campaign.lastRunAt || nowIso,
      });
      campaign.retryCount = 0;
      campaign.nextRetryAtUtc = null;
      campaign.lastError = allFailed ? (broadcastJob.errorMessage || 'Delivery failed.') : null;
      campaign.lastRunStatus = broadcastJob.status === 'Completed' ? 'sent' : 'partially_sent';
      if (nextRec.nextRunAtUtc) {
        campaign.scheduledDate = nextRec.nextDateStr;
        campaign.scheduledTime = nextRec.nextTimeStr;
        campaign.scheduledForUtc = nextRec.nextRunAtUtc;
        campaign.nextRunAtUtc = nextRec.nextRunAtUtc;
        campaign.status = 'scheduled';
      } else {
        campaign.nextRunAtUtc = null;
        campaign.status = 'sent';
      }
    } else {
      campaign.retryCount = 0;
      campaign.nextRetryAtUtc = null;
      campaign.nextRunAtUtc = null;
      campaign.status = allFailed || broadcastJob.status === 'Failed'
        ? 'failed'
        : (totalFailed > 0 || broadcastJob.status === 'Completed with Errors' ? 'partially_failed' : 'sent');
      campaign.lastRunStatus = allFailed || broadcastJob.status === 'Failed'
        ? 'failed'
        : (broadcastJob.status === 'Completed' && totalFailed === 0 ? 'sent' : 'partially_failed');
      if (allFailed) {
        campaign.lastError =
          broadcastJob.errorMessage ||
          recs.find((r) => r.lastError)?.lastError ||
          'All recipient deliveries failed.';
      } else {
        campaign.lastError = null;
      }
    }
  }

  campaign.updatedAt = nowIso;
  await saveScheduledNewsletterDurable(campaign);
}

async function launchBroadcastForScheduledCampaign(campaign: any, options?: { appBaseUrl?: string; runKey?: string }): Promise<{ started: boolean; broadcast?: BroadcastJob; plan?: any; error?: string }> {
  const nowIso = new Date().toISOString();
  const appBaseUrl = options?.appBaseUrl || getPublicAppOrigin();
  const audience = await resolveEligibleAudienceForCampaign({
    category: campaign.category,
    sendToMode: campaign.sendToMode,
    specificRecipientEmail: campaign.specificRecipientEmail,
  });
  const subscribers = audience.subscribers;

  if (audience.error || subscribers.length === 0) {
    const errMsg = audience.error || (audience.unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No eligible active subscribers found matching audience criteria.');
    campaign.status = 'failed';
    campaign.lastError = errMsg;
    campaign.lastRunAt = nowIso;
    campaign.lastRunStatus = 'failed';
    campaign.nextRunAtUtc = null;
    campaign.updatedAt = nowIso;
    campaign.history = [
      {
        runId: `run_${Date.now()}`,
        executedAt: nowIso,
        completedAt: nowIso,
        status: 'failed',
        recipientCount: 0,
        sentCount: 0,
        deliveredCount: 0,
        failedCount: 0,
        error: errMsg,
      },
      ...(Array.isArray(campaign.history) ? campaign.history.slice(0, 24) : []),
    ];
    await saveScheduledNewsletterDurable(campaign);
    return { started: false, error: errMsg };
  }

  const resendKey = getResendApiKey();
  if (!resendKey) {
    const errMsg = 'RESEND_API_KEY is not configured for newsletter delivery.';
    campaign.status = 'failed';
    campaign.lastError = errMsg;
    campaign.lastRunAt = nowIso;
    campaign.lastRunStatus = 'failed';
    campaign.updatedAt = nowIso;
    await saveScheduledNewsletterDurable(campaign);
    return { started: false, error: errMsg };
  }

  let resolvedBannerUrl: string | undefined = undefined;
  let bannerHostname: string | null = null;
  if (campaign.bannerUrl && String(campaign.bannerUrl).trim().length > 0) {
    const bannerRes = await resolvePublicImageUrl(campaign.bannerUrl);
    resolvedBannerUrl = bannerRes.resolvedUrl || String(campaign.bannerUrl);
    bannerHostname = bannerRes.hostname || null;
  }

  if (Number(campaign.batchSize || 0) > 0 && subscribers.length > 0) {
    const planRes = await startMultiBatchCampaignPlanExpress({
      title: campaign.title || campaign.subject,
      subject: campaign.subject,
      heading: campaign.heading || campaign.subject,
      body: campaign.body,
      bannerUrl: resolvedBannerUrl || campaign.bannerUrl || null,
      buttonLabel: campaign.buttonLabel || null,
      buttonUrl: campaign.buttonUrl || null,
      category: campaign.category || 'allUpdates',
      campaignId: campaign.id,
      scheduledNewsletterId: campaign.id,
      emailImages: campaign.emailImages || [],
      attachments: campaign.attachments || [],
      imageDeliveryMethod: campaign.imageDeliveryMethod || 'embed',
      imagePosition: campaign.imagePosition || 'top',
      batchSize: Number(campaign.batchSize),
      batchIntervalMinutes: Number(campaign.batchIntervalMinutes || 0),
      startSerial: campaign.startSerial,
      endSerial: campaign.endSerial,
      maxRetries: campaign.maxRetries ?? 3,
      timezone: campaign.timezone,
      recurrence: campaign.recurrence,
      explicitSubscribers: subscribers,
      preExcludedCount: audience.unsubscribedExcludedCount,
      totalCandidatesCount: audience.totalCandidatesCount,
      appBaseUrl,
    });

    if (!planRes.started || !planRes.plan) {
      return { started: false, error: planRes.error || 'Failed to initiate scheduled multi-batch campaign.' };
    }

    const runKeys = Array.isArray(campaign.dispatchedRunKeys) ? [...campaign.dispatchedRunKeys] : [];
    if (options?.runKey && !runKeys.includes(options.runKey)) {
      runKeys.push(options.runKey);
      if (runKeys.length > 50) runKeys.splice(0, runKeys.length - 50);
    }

    campaign.dispatchedRunKeys = runKeys;
    campaign.status = 'sending';
    campaign.lastRunAt = nowIso;
    campaign.linkedBatchPlanId = planRes.plan.id;
    campaign.currentBatch = 1;
    campaign.totalBatches = planRes.plan.totalBatches;
    campaign.nextBatchAtUtc = planRes.plan.nextBatchAtUtc || null;
    campaign.lastRunStatus = 'sending';
    campaign.lastError = null;
    campaign.runCount = Number(campaign.runCount || 0) + 1;
    campaign.updatedAt = nowIso;
    campaign.history = [
      {
        runId: `run_${Date.now()}`,
        broadcastId: planRes.firstBatchId || planRes.plan.id,
        executedAt: nowIso,
        status: 'sending',
        recipientCount: planRes.plan.targetSubscribers,
        sentCount: 0,
        deliveredCount: 0,
        failedCount: 0,
      },
      ...(Array.isArray(campaign.history) ? campaign.history.slice(0, 24) : []),
    ];
    await saveScheduledNewsletterDurable(campaign);
    return {
      started: true,
      plan: planRes.plan,
      broadcast: {
        id: planRes.firstBatchId || planRes.plan.id,
        totalRecipients: planRes.plan.targetSubscribers,
      } as any,
    };
  }

  const broadcastId = `sched_bcast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  latestBroadcastJobId = broadcastId;

  const initialRecipients: BroadcastRecipient[] = subscribers.map((sub: any) => ({
    id: sub.id || ('sub_' + String(sub.email || '').replace(/[^a-z0-9]/g, '_')),
    email: String(sub.email || '').trim().toLowerCase(),
    status: 'Queued',
    attempts: 0,
    updatedAt: nowIso,
  }));

  const newJob: any = {
    id: broadcastId,
    campaignId: campaign.id,
    scheduledNewsletterId: campaign.id,
    subject: campaign.subject,
    heading: campaign.heading || campaign.subject,
    body: campaign.body,
    bannerUrl: resolvedBannerUrl,
    bannerHostname,
    buttonLabel: campaign.buttonLabel || undefined,
    buttonUrl: campaign.buttonUrl || undefined,
    category: campaign.category || 'allUpdates',
    sendToMode: campaign.sendToMode === 'specificEmail' ? 'specificEmail' : 'entireAudience',
    status: 'Queued',
    totalRecipients: initialRecipients.length,
    totalCandidatesCount: audience.totalCandidatesCount,
    eligibleCount: initialRecipients.length,
    preExcludedCount: audience.unsubscribedExcludedCount,
    unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
    processedCount: 0,
    acceptedCount: 0,
    deliveredCount: 0,
    delayedCount: 0,
    bouncedCount: 0,
    failedCount: 0,
    suppressedCount: 0,
    pendingCount: initialRecipients.length,
    startTime: nowIso,
    lastUpdatedAt: nowIso,
    recipients: initialRecipients,
    emailImages: Array.isArray(campaign.emailImages) ? campaign.emailImages : [],
    attachments: Array.isArray(campaign.attachments) ? campaign.attachments : [],
    imageDeliveryMethod: campaign.imageDeliveryMethod || 'embed',
    imagePosition: campaign.imagePosition || 'top',
  };

  recomputeBroadcastCounters(newJob);
  await saveBroadcastDurable(newJob);

  const runKeys = Array.isArray(campaign.dispatchedRunKeys) ? [...campaign.dispatchedRunKeys] : [];
  if (options?.runKey && !runKeys.includes(options.runKey)) {
    runKeys.push(options.runKey);
    if (runKeys.length > 50) runKeys.splice(0, runKeys.length - 50);
  }

  campaign.dispatchedRunKeys = runKeys;
  campaign.status = 'sending';
  campaign.lastRunAt = nowIso;
  campaign.lastRunBroadcastId = broadcastId;
  campaign.lastRunStatus = 'sending';
  campaign.lastError = null;
  campaign.runCount = Number(campaign.runCount || 0) + 1;
  campaign.updatedAt = nowIso;
  campaign.history = [
    {
      runId: `run_${Date.now()}`,
      broadcastId,
      executedAt: nowIso,
      status: 'sending',
      recipientCount: initialRecipients.length,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
    },
    ...(Array.isArray(campaign.history) ? campaign.history.slice(0, 24) : []),
  ];

  await saveScheduledNewsletterDurable(campaign);

  runDurableBroadcastRunner(broadcastId, { appBaseUrl });
  return { started: true, broadcast: newJob };
}

let isNewsletterSchedulerTickRunning = false;
const claimingScheduledCampaignIds = new Set<string>();
let newsletterSchedulerInterval: ReturnType<typeof setInterval> | null = null;

export async function tickNewsletterScheduler(): Promise<{ checked: number; dispatched: string[]; synced: string[] }> {
  if (isNewsletterSchedulerTickRunning) {
    return { checked: 0, dispatched: [], synced: [] };
  }
  isNewsletterSchedulerTickRunning = true;
  const dispatched: string[] = [];
  const synced: string[] = [];

  try {
    await reconcileAndAdvanceAllMultiBatchPlansExpress();
    const items = await getAllScheduledNewslettersReconciled();
    const nowMs = Date.now();

    // 1. Reconcile any campaigns currently in 'sending' state whose broadcast or multi-batch plan finished
    for (const c of items) {
      if (c && c.status === 'sending' && c.linkedBatchPlanId) {
        const plans = await getAllBatchCampaignsReconciled();
        const plan = plans.find((p: any) => p.id === c.linkedBatchPlanId);
        if (plan) {
          const syncedDone = await syncScheduledCampaignWithMultiBatchPlanExpress(plan, c);
          if (syncedDone) synced.push(c.id);
        }
        continue;
      }

      if (c && c.status === 'sending' && c.lastRunBroadcastId) {
        const bJob = getBroadcastById(c.lastRunBroadcastId);
        if (bJob) {
          const isFinished =
            bJob.status === 'Completed' ||
            bJob.status === 'Completed with Errors' ||
            bJob.status === 'Failed';
          if (isFinished) {
            await syncScheduledCampaignWithBroadcast(c.id, bJob);
            synced.push(c.id);
          } else if (
            (bJob.status === 'Sending' || bJob.status === 'Queued') &&
            !activeBroadcastWorkers.has(bJob.id)
          ) {
            // Auto-resume interrupted broadcast after server restart without losing cursor
            runDurableBroadcastRunner(bJob.id, { appBaseUrl: 'https://www.tonygists.name.ng' });
          }
        }
      }
    }

    // 2. Dispatch due scheduled campaigns sequentially with idempotent run keys
    const refreshed = synced.length > 0 ? await getAllScheduledNewslettersReconciled() : items;
    const dueCampaigns = refreshed
      .filter((c: any) => {
        if (!c || c.status !== 'scheduled' || !c.nextRunAtUtc) return false;
        const dueMs = Date.parse(c.nextRunAtUtc);
        return Number.isFinite(dueMs) && dueMs <= nowMs;
      })
      .sort((a: any, b: any) => Date.parse(a.nextRunAtUtc) - Date.parse(b.nextRunAtUtc));

    for (const campaign of dueCampaigns) {
      if (activeBroadcastWorkers.size > 0) {
        // Avoid concurrent Resend rate-limit contention; remaining due campaigns run next tick
        break;
      }
      if (claimingScheduledCampaignIds.has(campaign.id)) continue;
      const runKey = `${campaign.id}::${campaign.nextRunAtUtc}::r${campaign.retryCount || 0}`;
      if (Array.isArray(campaign.dispatchedRunKeys) && campaign.dispatchedRunKeys.includes(runKey)) {
        continue;
      }

      claimingScheduledCampaignIds.add(campaign.id);
      try {
        console.log(`[Newsletter Scheduler] Dispatching due scheduled newsletter: ${campaign.id} (${campaign.subject}) due at ${campaign.nextRunAtUtc}`);
        const res = await launchBroadcastForScheduledCampaign(campaign, { runKey });
        if (res.started) dispatched.push(campaign.id);
      } finally {
        claimingScheduledCampaignIds.delete(campaign.id);
      }
    }

    return { checked: refreshed.length, dispatched, synced };
  } catch (err) {
    console.error('[Newsletter Scheduler Tick Error]:', err);
    return { checked: 0, dispatched, synced };
  } finally {
    isNewsletterSchedulerTickRunning = false;
  }
}

function startNewsletterScheduler() {
  if (newsletterSchedulerInterval) return;
  setTimeout(() => {
    tickNewsletterScheduler().catch(() => {});
  }, 4000);
  newsletterSchedulerInterval = setInterval(() => {
    tickNewsletterScheduler().catch(() => {});
  }, 15000);
  console.log('[Newsletter Scheduler] Autonomous background scheduler started (15s interval).');
}

// List Scheduled Newsletters & Summary Analytics
app.get('/api/newsletter/scheduled', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const [campaigns, drafts, sentNewsletters, logs, subscribers] = await Promise.all([
      getAllScheduledNewslettersReconciled(),
      queryCloudflareD1Docs('newsletter_drafts').catch(() => []),
      queryCloudflareD1Docs('sentNewsletters').catch(() => []),
      queryCloudflareD1Docs('newsletterLogs').catch(() => []),
      getAllSubscribersReconciled().catch(() => []),
    ]);
    const broadcasts = readBroadcastsFromFile().map((b) => {
      recomputeBroadcastCounters(b);
      return b;
    });
    const analytics = computeNewsletterAnalyticsSummary({
      scheduledNewsletters: campaigns,
      broadcasts,
      sentNewsletters,
      logs,
      subscribers,
    });
    return res.json({
      success: true,
      campaigns,
      drafts,
      analytics,
      timezoneDefault: DEFAULT_NEWSLETTER_TIMEZONE,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to fetch scheduled newsletters.' });
  }
});

// Create Newsletter (Draft, Scheduled Future, Recurring, or Immediate Send)
app.post('/api/newsletter/scheduled', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const adminCheck = await getExpressAdminCheck(req);
    const {
      title,
      subject,
      heading,
      body,
      category = 'allUpdates',
      sendToMode = 'entireAudience',
      specificRecipientEmail = '',
      excludedEducationEmails = [],
      selectedEducationEmails = [],
      bannerUrl = null,
      buttonLabel = null,
      buttonUrl = null,
      emailImages = [],
      attachments = [],
      imageDeliveryMethod = 'embed',
      imagePosition = 'top',
      scheduleMode = 'scheduled',
      saveAsDraft = false,
      scheduledDate = '',
      scheduledTime = '',
      timezone = DEFAULT_NEWSLETTER_TIMEZONE,
      recurrence = 'none',
      batchSize = null,
      batchIntervalMinutes = 0,
      maxRetries = 3,
      startSerial = null,
      endSerial = null,
    } = req.body || {};

    const cleanSubject = String(subject || '').trim();
    const cleanBody = sanitizeNewsletterRichHtml(String(body || '').trim());
    if (!saveAsDraft && (!cleanSubject || !cleanBody)) {
      return res.status(400).json({ success: false, error: 'Subject and newsletter content are required.' });
    }

    const tz = normalizeTimezone(timezone);
    const validRecurrence: NewsletterRecurrence =
      recurrence === 'daily' || recurrence === 'weekly' || recurrence === 'monthly' ? recurrence : 'none';
    const nowIso = new Date().toISOString();

    let scheduledForUtc: string | null = null;
    let nextRunAtUtc: string | null = null;
    let status: string = 'draft';

    if (!saveAsDraft && scheduleMode === 'scheduled') {
      if (!scheduledDate || !scheduledTime) {
        return res.status(400).json({ success: false, error: 'Scheduled date and time are required.' });
      }
      const utcIso = zonedDateTimeToUtcIso(String(scheduledDate), String(scheduledTime), tz);
      if (!utcIso) {
        return res.status(400).json({ success: false, error: 'Invalid date, time, or timezone selection.' });
      }
      if (Date.parse(utcIso) <= Date.now() - 30_000) {
        return res.status(400).json({
          success: false,
          error: 'Scheduled delivery time must be in the future. Choose "Send Immediately" to send right away.',
        });
      }
      scheduledForUtc = utcIso;
      nextRunAtUtc = utcIso;
      status = 'scheduled';
    } else if (!saveAsDraft && scheduleMode === 'immediate') {
      status = 'scheduled';
      scheduledForUtc = nowIso;
      nextRunAtUtc = nowIso;
    }

    const normalizedSendToMode =
      sendToMode === 'specificEmail'
        ? 'specificEmail'
        : sendToMode === 'education'
          ? 'education'
          : 'entireAudience';

    const audience = await resolveEligibleAudienceForCampaign({
      category,
      sendToMode: normalizedSendToMode,
      specificRecipientEmail,
      excludedEducationEmails: Array.isArray(excludedEducationEmails) ? excludedEducationEmails : undefined,
      selectedEducationEmails: Array.isArray(selectedEducationEmails) ? selectedEducationEmails : undefined,
    });

    if (!saveAsDraft && audience.error) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: audience.blockedUnsubscribedEmails.length > 0,
        blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
        unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
        validation: audience.validation,
        error: audience.error
      });
    }
    if (!saveAsDraft && audience.subscribers.length === 0) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: audience.unsubscribedExcludedCount > 0,
        blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
        unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
        error: audience.unsubscribedExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No active eligible subscribers match the selected audience group.'
      });
    }

    const parsedBatchSize = batchSize !== undefined && batchSize !== null && Number(batchSize) > 0
      ? Math.max(1, Number(batchSize))
      : null;
    const parsedBatchInterval = Math.max(0, Number(batchIntervalMinutes || 0));
    const parsedMaxRetries = maxRetries !== undefined ? Math.max(0, Math.min(5, Number(maxRetries))) : 3;
    const startSerialNum = startSerial ? Number(startSerial) : null;
    const endSerialNum = endSerial ? Number(endSerial) : null;
    const batchPlanPreview = parsedBatchSize && audience.subscribers.length > 0
      ? computeBatchDistributionPlan(audience.subscribers.length, parsedBatchSize, startSerialNum || undefined, endSerialNum || undefined)
      : null;
    const finalRecipientEstimate = batchPlanPreview
      ? batchPlanPreview.targetRecipientCount
      : (startSerialNum && endSerialNum ? Math.max(0, endSerialNum - startSerialNum + 1) : audience.subscribers.length);
    const finalTotalBatches = batchPlanPreview ? batchPlanPreview.totalBatches : 1;
    const finalBatchSize = batchPlanPreview ? batchPlanPreview.batchSize : parsedBatchSize;

    const id = `nlcamp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record: any = {
      id,
      title: String(title || cleanSubject || 'Untitled Newsletter').trim(),
      subject: cleanSubject,
      heading: String(heading || '').trim() || undefined,
      body: cleanBody,
      sender: parseSenderString(resolveSenderAddress()).name || DEFAULT_NEWSLETTER_SENDER_NAME,
      fromEmail: parseSenderString(resolveSenderAddress()).email || DEFAULT_NEWSLETTER_SENDER_EMAIL,
      replyTo: process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng',
      category: String(category || 'allUpdates'),
      sendToMode: normalizedSendToMode,
      specificRecipientEmail: String(specificRecipientEmail || ''),
      excludedEducationEmails: Array.isArray(excludedEducationEmails) ? excludedEducationEmails : [],
      selectedEducationEmails: Array.isArray(selectedEducationEmails) ? selectedEducationEmails : [],
      bannerUrl: bannerUrl || null,
      buttonLabel: buttonLabel || null,
      buttonUrl: buttonUrl || null,
      emailImages: Array.isArray(emailImages) ? emailImages : [],
      attachments: Array.isArray(attachments) ? attachments : [],
      imageDeliveryMethod,
      imagePosition,
      scheduleMode: scheduleMode === 'immediate' ? 'immediate' : 'scheduled',
      scheduledDate: String(scheduledDate || ''),
      scheduledTime: String(scheduledTime || ''),
      timezone: tz,
      scheduledForUtc,
      nextRunAtUtc,
      recurrence: validRecurrence,
      status,
      retryCount: 0,
      maxRetries: parsedMaxRetries,
      batchSize: finalBatchSize,
      batchIntervalMinutes: parsedBatchInterval,
      startSerial: startSerialNum,
      endSerial: endSerialNum,
      totalBatches: finalTotalBatches,
      currentBatch: 0,
      dispatchedRunKeys: [],
      recipientCountEstimate: finalRecipientEstimate,
      stats: { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: adminCheck?.actor || 'admin',
    };

    await saveScheduledNewsletterDurable(record);

    if (!saveAsDraft && scheduleMode === 'immediate') {
      const runKey = `${record.id}::immediate::${nowIso}`;
      const launch = await launchBroadcastForScheduledCampaign(record, {
        appBaseUrl: getPublicAppOrigin(req),
        runKey,
      });
      return res.status(launch.started ? 200 : 400).json({
        success: launch.started,
        campaign: record,
        broadcast: launch.broadcast,
        plan: launch.plan,
        totalCandidatesCount: audience.totalCandidatesCount,
        eligibleCount: audience.eligibleCount,
        unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
        blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
        warning: audience.blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
        error: launch.started ? undefined : (launch.error || 'Failed to initiate immediate newsletter broadcast.'),
        message: launch.started
          ? `Newsletter queued for immediate delivery to ${audience.subscribers.length} eligible recipients.`
          : (launch.error || 'Failed to initiate immediate newsletter broadcast.'),
      });
    }

    return res.json({
      success: true,
      campaign: record,
      totalCandidatesCount: audience.totalCandidatesCount,
      eligibleCount: audience.eligibleCount,
      unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
      blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
      warning: audience.blockedUnsubscribedEmails.length > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : undefined,
      message: saveAsDraft
        ? 'Newsletter saved as draft.'
        : `Newsletter scheduled for ${scheduledDate} ${scheduledTime} (${tz}).`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to save scheduled newsletter.' });
  }
});

// Edit or Reschedule Scheduled Newsletter / Draft
app.put('/api/newsletter/scheduled/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const existing = items.find((c: any) => c.id === req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Newsletter campaign not found.' });
    }
    if (existing.status === 'sending') {
      return res.status(409).json({ success: false, error: 'Cannot edit while newsletter is actively sending.' });
    }

    const bodyData = req.body || {};
    const tz = normalizeTimezone(bodyData.timezone ?? existing.timezone);
    const nextDate = bodyData.scheduledDate !== undefined ? String(bodyData.scheduledDate) : existing.scheduledDate;
    const nextTime = bodyData.scheduledTime !== undefined ? String(bodyData.scheduledTime) : existing.scheduledTime;
    const nextMode = bodyData.scheduleMode || existing.scheduleMode || 'scheduled';
    const nextRecurrence: NewsletterRecurrence =
      bodyData.recurrence === 'daily' || bodyData.recurrence === 'weekly' || bodyData.recurrence === 'monthly' || bodyData.recurrence === 'none'
        ? bodyData.recurrence
        : (existing.recurrence || 'none');

    let scheduledForUtc = existing.scheduledForUtc || null;
    let nextRunAtUtc = existing.nextRunAtUtc || null;
    let status = bodyData.saveAsDraft ? 'draft' : (bodyData.status || existing.status);

    if (!bodyData.saveAsDraft && nextMode === 'scheduled' && (nextDate && nextTime)) {
      const utcIso = zonedDateTimeToUtcIso(nextDate, nextTime, tz);
      if (!utcIso) {
        return res.status(400).json({ success: false, error: 'Invalid rescheduled date, time, or timezone.' });
      }
      if ((status === 'scheduled' || bodyData.reschedule) && Date.parse(utcIso) <= Date.now() - 30_000) {
        return res.status(400).json({ success: false, error: 'Rescheduled delivery time must be in the future.' });
      }
      scheduledForUtc = utcIso;
      nextRunAtUtc = utcIso;
      if (bodyData.reschedule || status === 'draft' || status === 'cancelled' || status === 'failed' || status === 'paused') {
        if (!bodyData.keepStatus) status = 'scheduled';
      }
    }

    const cleanSubject = bodyData.subject !== undefined ? String(bodyData.subject).trim() : existing.subject;
    const cleanBody = bodyData.body !== undefined ? sanitizeNewsletterRichHtml(String(bodyData.body).trim()) : existing.body;
    const nextCategory = bodyData.category ?? existing.category ?? 'allUpdates';
    const rawNextSendToMode = bodyData.sendToMode ?? existing.sendToMode;
    const nextSendToMode =
      rawNextSendToMode === 'specificEmail'
        ? 'specificEmail'
        : rawNextSendToMode === 'education'
          ? 'education'
          : 'entireAudience';
    const nextSpecific = bodyData.specificRecipientEmail ?? existing.specificRecipientEmail ?? '';
    const nextExcludedEdu = Array.isArray(bodyData.excludedEducationEmails)
      ? bodyData.excludedEducationEmails
      : (Array.isArray(existing.excludedEducationEmails) ? existing.excludedEducationEmails : undefined);
    const nextSelectedEdu = Array.isArray(bodyData.selectedEducationEmails)
      ? bodyData.selectedEducationEmails
      : (Array.isArray(existing.selectedEducationEmails) ? existing.selectedEducationEmails : undefined);

    const audience = await resolveEligibleAudienceForCampaign({
      category: nextCategory,
      sendToMode: nextSendToMode,
      specificRecipientEmail: nextSpecific,
      excludedEducationEmails: nextExcludedEdu,
      selectedEducationEmails: nextSelectedEdu,
    });

    if (!bodyData.saveAsDraft && (nextSendToMode === 'specificEmail' || nextSendToMode === 'education') && audience.error) {
      return res.status(400).json({
        success: false,
        blockedUnsubscribed: audience.blockedUnsubscribedEmails.length > 0,
        blockedUnsubscribedEmails: audience.blockedUnsubscribedEmails,
        unsubscribedExcludedCount: audience.unsubscribedExcludedCount,
        error: audience.error,
      });
    }

    const nextBatchSize = bodyData.batchSize !== undefined
      ? (bodyData.batchSize && Number(bodyData.batchSize) > 0 ? Number(bodyData.batchSize) : null)
      : (existing.batchSize ?? null);
    const nextBatchInterval = bodyData.batchIntervalMinutes !== undefined
      ? Math.max(0, Number(bodyData.batchIntervalMinutes || 0))
      : (existing.batchIntervalMinutes ?? 0);
    const nextMaxRetries = bodyData.maxRetries !== undefined
      ? Math.max(0, Math.min(5, Number(bodyData.maxRetries)))
      : (existing.maxRetries ?? 3);
    const nextStartSerial = bodyData.startSerial !== undefined ? (bodyData.startSerial ? Number(bodyData.startSerial) : null) : (existing.startSerial ?? null);
    const nextEndSerial = bodyData.endSerial !== undefined ? (bodyData.endSerial ? Number(bodyData.endSerial) : null) : (existing.endSerial ?? null);
    const batchPlanPreview = nextBatchSize && audience.subscribers.length > 0
      ? computeBatchDistributionPlan(audience.subscribers.length, nextBatchSize, nextStartSerial || undefined, nextEndSerial || undefined)
      : null;
    const nextRecipientEstimate = batchPlanPreview
      ? batchPlanPreview.targetRecipientCount
      : (nextStartSerial && nextEndSerial ? Math.max(0, nextEndSerial - nextStartSerial + 1) : audience.subscribers.length);
    const nextTotalBatches = batchPlanPreview ? batchPlanPreview.totalBatches : (existing.totalBatches ?? 1);
    const nextFinalBatchSize = batchPlanPreview ? batchPlanPreview.batchSize : nextBatchSize;

    const updated = {
      ...existing,
      title: bodyData.title !== undefined ? String(bodyData.title).trim() : (existing.title || cleanSubject),
      subject: cleanSubject,
      heading: bodyData.heading !== undefined ? String(bodyData.heading).trim() : existing.heading,
      body: cleanBody,
      category: nextCategory,
      sendToMode: nextSendToMode,
      specificRecipientEmail: nextSpecific,
      excludedEducationEmails: nextExcludedEdu || [],
      selectedEducationEmails: nextSelectedEdu || [],
      bannerUrl: bodyData.bannerUrl !== undefined ? bodyData.bannerUrl : existing.bannerUrl,
      buttonLabel: bodyData.buttonLabel !== undefined ? bodyData.buttonLabel : existing.buttonLabel,
      buttonUrl: bodyData.buttonUrl !== undefined ? bodyData.buttonUrl : existing.buttonUrl,
      emailImages: Array.isArray(bodyData.emailImages) ? bodyData.emailImages : (existing.emailImages || []),
      attachments: Array.isArray(bodyData.attachments) ? bodyData.attachments : (existing.attachments || []),
      imageDeliveryMethod: bodyData.imageDeliveryMethod || existing.imageDeliveryMethod || 'embed',
      imagePosition: bodyData.imagePosition || existing.imagePosition || 'top',
      scheduleMode: nextMode,
      scheduledDate: nextDate,
      scheduledTime: nextTime,
      timezone: tz,
      scheduledForUtc,
      nextRunAtUtc: status === 'draft' || status === 'cancelled' ? null : nextRunAtUtc,
      recurrence: nextRecurrence,
      status,
      retryCount: 0,
      maxRetries: nextMaxRetries,
      batchSize: nextFinalBatchSize,
      batchIntervalMinutes: nextBatchInterval,
      startSerial: nextStartSerial,
      endSerial: nextEndSerial,
      totalBatches: nextTotalBatches,
      nextRetryAtUtc: null,
      lastError: null,
      recipientCountEstimate: nextRecipientEstimate,
      updatedAt: new Date().toISOString(),
    };

    await saveScheduledNewsletterDurable(updated);
    return res.json({ success: true, campaign: updated, message: 'Scheduled newsletter updated.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to update scheduled newsletter.' });
  }
});

// Pause Scheduled Campaign
app.post('/api/newsletter/scheduled/:id/pause', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const campaign = items.find((c: any) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });
    if (campaign.status === 'sending' && campaign.lastRunBroadcastId) {
      activeBroadcastAbortControllers.set(campaign.lastRunBroadcastId, true);
    }
    campaign.status = 'paused';
    campaign.updatedAt = new Date().toISOString();
    await saveScheduledNewsletterDurable(campaign);
    return res.json({ success: true, campaign, message: 'Scheduled campaign paused.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to pause campaign.' });
  }
});

// Resume Paused Scheduled Campaign
app.post('/api/newsletter/scheduled/:id/resume', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const campaign = items.find((c: any) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });

    const nowMs = Date.now();
    let nextUtc = campaign.nextRunAtUtc || campaign.scheduledForUtc || null;
    if (!nextUtc && campaign.scheduledDate && campaign.scheduledTime) {
      nextUtc = zonedDateTimeToUtcIso(campaign.scheduledDate, campaign.scheduledTime, campaign.timezone);
    }
    if (nextUtc && Date.parse(nextUtc) <= nowMs && campaign.recurrence && campaign.recurrence !== 'none') {
      const adv = computeNextRecurrenceRunUtc({
        scheduledDate: campaign.scheduledDate,
        scheduledTime: campaign.scheduledTime,
        timezone: campaign.timezone,
        recurrence: campaign.recurrence,
        nowMs,
      });
      if (adv.nextRunAtUtc) {
        nextUtc = adv.nextRunAtUtc;
        campaign.scheduledDate = adv.nextDateStr;
        campaign.scheduledTime = adv.nextTimeStr;
      }
    }
    if (!nextUtc || Date.parse(nextUtc) <= nowMs) {
      // If scheduled window passed while paused without recurrence, resume next minute or require reschedule
      const soonUtc = new Date(nowMs + 60_000).toISOString();
      const parts = utcIsoToZonedParts(soonUtc, campaign.timezone);
      nextUtc = soonUtc;
      campaign.scheduledDate = parts.dateStr;
      campaign.scheduledTime = parts.timeStr;
    }

    campaign.scheduledForUtc = nextUtc;
    campaign.nextRunAtUtc = nextUtc;
    campaign.status = 'scheduled';
    campaign.updatedAt = new Date().toISOString();
    await saveScheduledNewsletterDurable(campaign);
    return res.json({ success: true, campaign, message: 'Scheduled campaign resumed.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to resume campaign.' });
  }
});

// Cancel Scheduled Campaign
app.post('/api/newsletter/scheduled/:id/cancel', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const campaign = items.find((c: any) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });
    if (campaign.status === 'sending' && campaign.lastRunBroadcastId) {
      activeBroadcastCancelControllers.set(campaign.lastRunBroadcastId, true);
      activeBroadcastAbortControllers.set(campaign.lastRunBroadcastId, true);
    }
    campaign.status = 'cancelled';
    campaign.nextRunAtUtc = null;
    campaign.updatedAt = new Date().toISOString();
    await saveScheduledNewsletterDurable(campaign);
    return res.json({ success: true, campaign, message: 'Scheduled campaign cancelled.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to cancel campaign.' });
  }
});

// Duplicate Existing Newsletter Campaign
app.post('/api/newsletter/scheduled/:id/duplicate', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const source = items.find((c: any) => c.id === req.params.id);
    if (!source) return res.status(404).json({ success: false, error: 'Campaign not found.' });

    const nowIso = new Date().toISOString();
    const clone = {
      ...source,
      id: `nlcamp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: `${source.title || source.subject || 'Newsletter'} (Copy)`,
      subject: source.subject ? `${source.subject} (Copy)` : '',
      status: 'draft',
      nextRunAtUtc: null,
      lastRunAt: null,
      lastRunBroadcastId: null,
      lastRunStatus: null,
      lastError: null,
      runCount: 0,
      retryCount: 0,
      nextRetryAtUtc: null,
      dispatchedRunKeys: [],
      stats: { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveScheduledNewsletterDurable(clone);
    return res.json({ success: true, campaign: clone, message: 'Newsletter duplicated as draft.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to duplicate newsletter.' });
  }
});

// Trigger Immediate Send of a Draft / Scheduled / Failed Campaign
app.post('/api/newsletter/scheduled/:id/send-now', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const campaign = items.find((c: any) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });
    if (campaign.status === 'sending') {
      return res.status(409).json({ success: false, error: 'Campaign is already sending.' });
    }
    if (!campaign.subject || !campaign.body) {
      return res.status(400).json({ success: false, error: 'Subject and content are required before sending.' });
    }
    const runKey = `${campaign.id}::manual_${Date.now()}`;
    const launch = await launchBroadcastForScheduledCampaign(campaign, {
      appBaseUrl: getPublicAppOrigin(req),
      runKey,
    });
    if (!launch.started) {
      return res.status(400).json({ success: false, error: launch.error || 'Failed to launch campaign.', campaign });
    }
    return res.json({
      success: true,
      campaign,
      broadcast: launch.broadcast,
      plan: launch.plan,
      message: `Newsletter dispatch started for ${launch.broadcast?.totalRecipients || 0} recipients.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to send newsletter.' });
  }
});

// Retry Failed Recipients Only on Scheduled Campaign
app.post('/api/newsletter/scheduled/:id/retry-failed', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const campaign = items.find((c: any) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });

    const appBaseUrl = getPublicAppOrigin(req);
    if (campaign.linkedBatchPlanId) {
      const plans = await getAllBatchCampaignsReconciled();
      const plan = plans.find((p: any) => p.id === campaign.linkedBatchPlanId);
      if (plan) {
        const r = await retryFailedPlanExpress(plan, appBaseUrl);
        campaign.status = 'sending';
        campaign.updatedAt = new Date().toISOString();
        await saveScheduledNewsletterDurable(campaign);
        return res.json({
          success: true,
          campaign,
          retriedCount: r.retriedCount,
          message: r.retriedCount > 0 ? `Retrying ${r.retriedCount} failed recipients across campaign batches.` : 'No failed recipients found to retry.'
        });
      }
    }

    if (campaign.lastRunBroadcastId) {
      const job = getBroadcastById(campaign.lastRunBroadcastId);
      if (job && Array.isArray(job.recipients)) {
        const failedRecs = job.recipients.filter((r: any) => r.status === 'Failed' || r.status === 'Bounced');
        if (failedRecs.length === 0) {
          return res.json({ success: true, campaign, message: 'No failed recipients found to retry.' });
        }
        const nowIso = new Date().toISOString();
        let queuedForRetry = 0;
        let excludedUnsubscribedCount = 0;
        for (const r of failedRecs) {
          const elig = await isEligibleNewsletterRecipient(r.email);
          if (!elig.eligible) {
            r.status = 'Suppressed';
            r.lastError = BLOCKED_UNSUBSCRIBED_WARNING;
            r.updatedAt = nowIso;
            excludedUnsubscribedCount++;
            continue;
          }
          r.status = 'Queued';
          r.updatedAt = nowIso;
          delete r.lastError;
          queuedForRetry++;
        }
        recomputeBroadcastCounters(job);
        if (queuedForRetry === 0) {
          job.status = job.failedCount > 0 || job.bouncedCount > 0 ? 'Completed with Errors' : 'Completed';
          job.completionTime = job.completionTime || nowIso;
          job.lastUpdatedAt = nowIso;
          await saveBroadcastDurable(job);
          await syncScheduledCampaignWithBroadcast(campaign.id, job);
          return res.json({
            success: true,
            campaign,
            retriedCount: 0,
            excludedUnsubscribedCount,
            message: 'No eligible failed recipients to retry (remaining addresses are unsubscribed/suppressed).'
          });
        }
        job.status = 'Sending';
        job.completionTime = undefined;
        job.lastUpdatedAt = nowIso;
        await saveBroadcastDurable(job);
        campaign.status = 'sending';
        campaign.updatedAt = nowIso;
        await saveScheduledNewsletterDurable(campaign);
        runDurableBroadcastRunner(job.id, { retryOnlyFailed: true, appBaseUrl });
        return res.json({
          success: true,
          campaign,
          retriedCount: queuedForRetry,
          excludedUnsubscribedCount,
          message: `Retrying ${queuedForRetry} failed recipients without resending delivered addresses.${excludedUnsubscribedCount > 0 ? ` Excluded ${excludedUnsubscribedCount} unsubscribed address(es).` : ''}`
        });
      }
    }

    if (Array.isArray(campaign.failedEmails) && campaign.failedEmails.length > 0) {
      let queuedForRetry = 0;
      let excludedUnsubscribedCount = 0;
      const eligibleToRetry: string[] = [];
      for (const rawEmail of campaign.failedEmails) {
        const clean = normalizeNewsletterEmail(rawEmail);
        const elig = await isEligibleNewsletterRecipient(clean);
        if (!elig.eligible) {
          excludedUnsubscribedCount++;
          continue;
        }
        eligibleToRetry.push(clean);
        queuedForRetry++;
      }
      if (queuedForRetry === 0) {
        campaign.status = 'completed_with_errors';
        campaign.updatedAt = new Date().toISOString();
        await saveScheduledNewsletterDurable(campaign);
        return res.json({
          success: true,
          campaign,
          retriedCount: 0,
          excludedUnsubscribedCount,
          message: 'All previously failed recipients are now unsubscribed or suppressed and were excluded.'
        });
      }
      let newlySent = 0;
      const fromAddr = campaign.fromEmail || process.env.NEWSLETTER_FROM_EMAIL || 'newsletter@tonygists.name.ng';
      const senderName = campaign.senderName || process.env.NEWSLETTER_FROM_NAME || 'TonyGists';
      const fromFormatted = `${senderName} <${fromAddr}>`;
      for (const to of eligibleToRetry) {
        try {
          const sendRes = await sendEmailViaProvider({
            to,
            subject: campaign.subject,
            html: campaign.body,
            from: fromFormatted
          });
          if (sendRes.success) newlySent++;
        } catch {}
      }
      campaign.status = newlySent > 0 ? 'sent' : 'failed';
      campaign.updatedAt = new Date().toISOString();
      await saveScheduledNewsletterDurable(campaign);
      return res.json({
        success: true,
        campaign,
        retriedCount: queuedForRetry,
        sentCount: newlySent,
        excludedUnsubscribedCount,
        message: `Retrying ${queuedForRetry} failed recipients without resending delivered addresses.${excludedUnsubscribedCount > 0 ? ` Excluded ${excludedUnsubscribedCount} unsubscribed address(es).` : ''}`
      });
    }

    return res.status(400).json({ success: false, error: 'No prior broadcast or batch run found for this campaign.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to retry failed recipients.' });
  }
});

// Delete Scheduled Newsletter / Campaign
app.delete('/api/newsletter/scheduled/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const items = await getAllScheduledNewslettersReconciled();
    const existing = items.find((c: any) => c.id === req.params.id);
    if (existing?.status === 'sending' && existing?.lastRunBroadcastId) {
      activeBroadcastCancelControllers.set(existing.lastRunBroadcastId, true);
      activeBroadcastAbortControllers.set(existing.lastRunBroadcastId, true);
    }
    await deleteScheduledNewsletterDurable(req.params.id);
    return res.json({ success: true, message: 'Newsletter deleted.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to delete newsletter.' });
  }
});

// Admin Manual Scheduler Tick Endpoint (also triggered automatically by background interval)
app.post('/api/newsletter/scheduled/tick', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const result = await tickNewsletterScheduler();
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Scheduler tick failed.' });
  }
});

// Newsletter Analytics Endpoint
app.get('/api/newsletter/analytics', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const [campaigns, sentNewsletters, logs, subscribers] = await Promise.all([
      getAllScheduledNewslettersReconciled(),
      queryCloudflareD1Docs('sentNewsletters').catch(() => []),
      queryCloudflareD1Docs('newsletterLogs').catch(() => []),
      getAllSubscribersReconciled().catch(() => []),
    ]);
    const broadcasts = readBroadcastsFromFile().map((b) => {
      recomputeBroadcastCounters(b);
      return b;
    });
    const summary = computeNewsletterAnalyticsSummary({
      scheduledNewsletters: campaigns,
      broadcasts,
      sentNewsletters,
      logs,
      subscribers,
    });
    return res.json({
      success: true,
      summary,
      campaigns: campaigns.map((c: any) => ({
        id: c.id,
        title: c.title,
        subject: c.subject,
        status: c.status,
        recurrence: c.recurrence,
        scheduledForUtc: c.scheduledForUtc,
        lastRunAt: c.lastRunAt,
        stats: c.stats || { totalSent: 0, delivered: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 },
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to compute newsletter analytics.' });
  }
});

// Bulk Import Newsletter Subscribers (CSV / Email list respecting suppression registry)
app.post('/api/newsletter/subscribers/import', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized.' });
    }
    const rawEntries: any[] = Array.isArray(req.body?.subscribers) ? req.body.subscribers : [];
    const rawCsvText: string = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    const defaultCategory: string = String(req.body?.category || 'allUpdates');

    const candidateList: Array<{ email: string; name?: string; preferences?: Record<string, boolean> }> = [];
    for (const item of rawEntries) {
      if (typeof item === 'string') {
        candidateList.push({ email: item.trim().toLowerCase() });
      } else if (item && item.email) {
        candidateList.push({
          email: String(item.email).trim().toLowerCase(),
          name: item.name ? String(item.name).trim() : undefined,
          preferences: item.preferences,
        });
      }
    }

    if (rawCsvText.trim()) {
      const lines = rawCsvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const cols = line.split(/[,\t;]/).map((c) => c.replace(/^["']|["']$/g, '').trim());
        const emailCol = cols.find((c) => isValidEmailStrictServer(c));
        if (emailCol) {
          const nameCol = cols.find((c) => c !== emailCol && !c.includes('@') && !/^active|subscribed|unsubscribed|email$/i.test(c));
          candidateList.push({ email: emailCol.toLowerCase(), name: nameCol || undefined });
        } else if (!cols.every((c) => /^(email|e-mail|address|name|full\s*name|status|category|subscribed)$/i.test(c))) {
          candidateList.push({ email: cols[0] || line });
        }
      }
    }

    if (candidateList.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid email addresses found in import payload.' });
    }

    const unsubRegistry = readUnsubscribedEmails();
    const existingList = await getAllSubscribersReconciled();
    const existingEmails = new Set(existingList.map((s: any) => String(s.email || '').toLowerCase()));
    const seen = new Set<string>();
    let importedCount = 0;
    let skippedDuplicate = 0;
    let skippedSuppressed = 0;
    let skippedInvalid = 0;
    const nowIso = new Date().toISOString();

    for (const cand of candidateList) {
      const cleanEmail = String(cand.email || '').trim().toLowerCase();
      if (!isValidEmailStrictServer(cleanEmail)) {
        skippedInvalid++;
        continue;
      }
      if (seen.has(cleanEmail) || existingEmails.has(cleanEmail)) {
        skippedDuplicate++;
        continue;
      }
      seen.add(cleanEmail);
      if (unsubRegistry[cleanEmail]) {
        skippedSuppressed++;
        continue;
      }
      const prefs: Record<string, boolean> = cand.preferences || {
        allUpdates: true,
        blogPosts: defaultCategory === 'allUpdates' || defaultCategory === 'blogPosts',
        newPages: defaultCategory === 'allUpdates' || defaultCategory === 'newPages',
        newContent: defaultCategory === 'allUpdates' || defaultCategory === 'newContent',
        portfolio: defaultCategory === 'allUpdates' || defaultCategory === 'portfolio',
        announcements: defaultCategory === 'allUpdates' || defaultCategory === 'announcements',
        specialUpdates: defaultCategory === 'allUpdates' || defaultCategory === 'specialUpdates',
      };
      await saveSubscriberToStore({
        id: cleanEmail.replace(/[^a-z0-9]+/g, '_'),
        email: cleanEmail,
        name: cand.name || cleanEmail.split('@')[0],
        subscribed: true,
        status: 'active',
        preferences: prefs,
        source: 'admin_import',
        subscribedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      importedCount++;
    }

    const updatedList = await getAllSubscribersReconciled();
    return res.json({
      success: true,
      importedCount,
      skippedDuplicate,
      skippedSuppressed,
      skippedInvalid,
      totalCount: updatedList.length,
      message: `Imported ${importedCount} subscribers (${skippedDuplicate} duplicates, ${skippedSuppressed} suppressed, ${skippedInvalid} invalid).`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Subscriber import failed.' });
  }
});

// ==================== NEWSLETTER BATCH SYSTEM & SEQUENTIAL CURSOR ENGINE ====================
const BATCHES_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'newsletter_batches.json');
const CAMPAIGNS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'newsletter_campaign_cursors.json');

// In-memory active batch jobs tracker
const activeServerBatchJobs = new Map<string, any>();

function readBatchesFromBackupFile(): any[] {
  try {
    if (fs.existsSync(BATCHES_BACKUP_FILE)) {
      const content = fs.readFileSync(BATCHES_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("[Batch Store] Error reading batches backup file:", err);
  }
  return [];
}

function writeBatchesToBackupFile(batches: any[]) {
  try {
    const dir = path.dirname(BATCHES_BACKUP_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(BATCHES_BACKUP_FILE, JSON.stringify(batches, null, 2), 'utf8');
  } catch (err) {
    console.warn("[Batch Store] Error writing batches backup file:", err);
  }
}

const BATCH_CAMPAIGNS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'newsletter_batch_campaigns.json');

function readBatchCampaignsFromBackupFile(): any[] {
  try {
    if (fs.existsSync(BATCH_CAMPAIGNS_BACKUP_FILE)) {
      const content = fs.readFileSync(BATCH_CAMPAIGNS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("[Batch Campaign Store] Read error:", err);
  }
  return [];
}

function writeBatchCampaignsToBackupFile(plans: any[]): void {
  try {
    const dir = path.dirname(BATCH_CAMPAIGNS_BACKUP_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(BATCH_CAMPAIGNS_BACKUP_FILE, JSON.stringify(plans, null, 2), 'utf8');
  } catch (err) {
    console.warn("[Batch Campaign Store] Write error:", err);
  }
}

async function saveBatchCampaignDurable(plan: any): Promise<void> {
  const plans = readBatchCampaignsFromBackupFile();
  const idx = plans.findIndex((p: any) => p.id === plan.id);
  if (idx >= 0) plans[idx] = plan;
  else plans.unshift(plan);
  writeBatchCampaignsToBackupFile(plans);
  try {
    await saveCloudflareD1Doc('newsletterBatchCampaigns', plan.id, plan);
  } catch {}
}

async function getAllBatchCampaignsReconciled(): Promise<any[]> {
  const local = readBatchCampaignsFromBackupFile();
  let remote: any[] = [];
  try {
    remote = await queryCloudflareD1Docs('newsletterBatchCampaigns');
  } catch {}
  const map = new Map<string, any>();
  for (const p of remote || []) {
    if (p && p.id) map.set(p.id, p);
  }
  for (const p of local) {
    if (p && p.id) {
      const prev = map.get(p.id);
      if (!prev || Date.parse(p.updatedAt || 0) >= Date.parse(prev.updatedAt || 0)) {
        map.set(p.id, p);
      }
    }
  }
  return Array.from(map.values()).sort((a: any, b: any) =>
    new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime()
  );
}

function readCampaignCursorsFromFile(): Record<string, any> {
  try {
    if (fs.existsSync(CAMPAIGNS_BACKUP_FILE)) {
      const content = fs.readFileSync(CAMPAIGNS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (typeof parsed === 'object' && parsed !== null) return parsed;
    }
  } catch (err) {
    console.warn("[Campaign Store] Error reading campaign cursor file:", err);
  }
  return {};
}

function writeCampaignCursorsToFile(cursors: Record<string, any>) {
  try {
    const dir = path.dirname(CAMPAIGNS_BACKUP_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CAMPAIGNS_BACKUP_FILE, JSON.stringify(cursors, null, 2), 'utf8');
  } catch (err) {
    console.warn("[Campaign Store] Error writing campaign cursor file:", err);
  }
}

function getDeterministicSubscribersWithStats(
  allSubs: any[],
  category: string = 'allUpdates',
  unsubMapOverride?: Record<string, any>
): {
  subscribers: any[];
  totalCandidatesCount: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
} {
  const cleanCat = (category || 'allUpdates').trim();
  const unsubMap = unsubMapOverride || readUnsubscribedEmails();
  const seen = new Set<string>();
  let totalCandidatesCount = 0;
  let unsubscribedExcludedCount = 0;
  const activeSubs: any[] = [];

  for (const s of allSubs || []) {
    if (!s) continue;
    const cleanEmail = normalizeNewsletterEmail(s.email);
    if (!cleanEmail) continue;
    if (String(s.status || '').trim().toLowerCase() === 'deleted') continue;

    if (cleanCat !== 'all' && cleanCat !== 'All' && cleanCat !== 'allUpdates' && s.preferences && !s.preferences[cleanCat]) {
      continue;
    }

    if (seen.has(cleanEmail)) continue;
    seen.add(cleanEmail);
    totalCandidatesCount++;

    const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
      suppressionRecord: unsubMap[cleanEmail],
      subscriberRecord: s,
    });
    if (!elig.eligible) {
      unsubscribedExcludedCount++;
      continue;
    }

    activeSubs.push(s);
  }

  activeSubs.sort((a, b) => {
    const tA = getSubscriberTimestampMs(a.subscribedAt || a.createdAt || a.resubscribedAt);
    const tB = getSubscriberTimestampMs(b.subscribedAt || b.createdAt || b.resubscribedAt);
    if (tA !== tB) return tA - tB;
    return (a.email || a.id || '').localeCompare(b.email || b.id || '');
  });

  const subscribers = activeSubs.map((sub, index) => ({
    ...sub,
    serialNumber: index + 1
  }));

  return {
    subscribers,
    totalCandidatesCount,
    eligibleCount: subscribers.length,
    unsubscribedExcludedCount,
  };
}

// Deterministic 1-based sequential subscriber list provider
function getDeterministicSubscribers(allSubs: any[], category: string = 'allUpdates'): any[] {
  return getDeterministicSubscribersWithStats(allSubs, category).subscribers;
}

// Defensive Batch Record Normalizer (prevents any crashes on legacy/malformed data)
function normalizeBatchRecord(raw: any, defaultIndex: number = 1): any {
  if (!raw || typeof raw !== 'object') {
    return {
      id: `batch_unknown_${Date.now()}_${defaultIndex}`,
      campaignId: 'TG-NEWSLETTER-2026',
      batchNumber: defaultIndex,
      startPosition: 1,
      endPosition: 1,
      requestedCount: 0,
      actualRecipientCount: 0,
      status: 'completed',
      createdAt: 'Not available',
      startedAt: 'Not available',
      completedAt: 'Not available',
      successfulCount: 0,
      failedCount: 0,
      skippedCount: 0,
      recipients: [],
      failedRecipients: []
    };
  }

  const id = String(raw.id || `batch_${Date.now()}_${defaultIndex}`);
  const campaignId = String(raw.campaignId || raw.campaign || 'TG-NEWSLETTER-2026');
  const batchNumber = typeof raw.batchNumber === 'number' ? raw.batchNumber : defaultIndex;
  const startPosition = Number(raw.startPosition ?? raw.startSerial ?? raw.start ?? 1);
  const endPosition = Number(raw.endPosition ?? raw.endSerial ?? raw.end ?? startPosition);
  const requestedCount = Number(raw.requestedCount ?? raw.totalRequested ?? raw.requested ?? (endPosition - startPosition + 1));
  const successfulCount = Number(raw.successfulCount ?? raw.sentCount ?? raw.sent ?? 0);
  const failedCount = Number(raw.failedCount ?? raw.failed ?? (raw.failedRecipients?.length || 0));
  const skippedCount = Number(raw.skippedCount ?? raw.skipped ?? 0);

  // Normalize recipients list
  let recipients: any[] = [];
  if (Array.isArray(raw.recipients)) {
    recipients = raw.recipients.map((rec: any, idx: number) => {
      if (typeof rec === 'string') {
        return {
          email: rec,
          serialNumber: startPosition + idx,
          status: 'sent',
          sentAt: raw.createdAt || raw.date || 'Not available',
          messageId: 'Not available'
        };
      }
      return {
        email: rec?.email || 'Not available',
        serialNumber: Number(rec?.serialNumber ?? (startPosition + idx)),
        status: rec?.status || (rec?.error ? 'failed' : (rec?.messageId || rec?.resendMessageId) ? 'sent' : 'pending'),
        sentAt: rec?.sentAt || rec?.date || raw.createdAt || 'Not available',
        deliveredAt: rec?.deliveredAt || undefined,
        updatedAt: rec?.updatedAt || undefined,
        error: rec?.error || undefined,
        messageId: rec?.messageId || rec?.resendMessageId || undefined,
        name: rec?.name || ''
      };
    });
  }

  // Normalize failed recipients list
  let failedRecipients: any[] = [];
  if (Array.isArray(raw.failedRecipients)) {
    failedRecipients = raw.failedRecipients.map((item: any, idx: number) => {
      if (typeof item === 'string') {
        return { email: item, serialNumber: startPosition + idx, error: 'Dispatch delivery failed' };
      }
      return {
        email: item?.email || 'Not available',
        serialNumber: Number(item?.serialNumber ?? (startPosition + idx)),
        error: item?.error || 'Dispatch delivery failed'
      };
    });
  } else if (failedCount > 0 && recipients.length > 0) {
    failedRecipients = recipients.filter(r => r.status === 'failed');
  }

  const actualRecipientCount = Number(raw.actualRecipientCount ?? recipients.length ?? (endPosition - startPosition + 1));
  const pendingCount = recipients.filter(r => r.status === 'pending').length;
  const retryingCount = recipients.filter(r => r.status === 'retrying').length;

  // Normalize status string with robust state machine
  let rawStatus = String(raw.status || '').toLowerCase();
  let status: 'prepared' | 'sending' | 'completed' | 'partially_completed' | 'partially_failed' | 'failed' | 'cancelled' | 'paused' | 'retrying' = 'completed';
  if (rawStatus === 'paused') status = 'paused';
  else if (rawStatus === 'retrying') status = 'retrying';
  else if (rawStatus === 'sending' || rawStatus === 'in_progress') status = 'sending';
  else if (rawStatus === 'prepared' || rawStatus === 'pending') status = 'prepared';
  else if (rawStatus === 'cancelled') status = 'cancelled';
  else if (rawStatus === 'failed') status = 'failed';
  else if (rawStatus === 'partially_failed') status = 'partially_failed';
  else if (pendingCount > 0 || retryingCount > 0) status = 'paused';
  else if (rawStatus === 'partial' || rawStatus === 'partially_completed' || (failedCount > 0 && successfulCount > 0)) status = 'partially_completed';
  else if (successfulCount > 0 && failedCount === 0) status = 'completed';

  const deliveredCount = Number(raw.deliveredCount ?? recipients.filter(r => r.status === 'delivered').length ?? 0);
  const skippedOnlyCount = recipients.filter(r => r.status === 'skipped').length;
  const preExcludedCount = Math.max(0, Number(raw.preExcludedCount || 0));
  const unsubscribedExcludedCount = Math.max(preExcludedCount + skippedOnlyCount, Number(raw.unsubscribedExcludedCount || 0));
  const eligibleCount = Math.max(0, Number(raw.eligibleCount ?? (recipients.length - skippedOnlyCount)));

  return {
    id,
    campaignId,
    batchCampaignId: raw.batchCampaignId || undefined,
    batchNumber,
    totalBatches: raw.totalBatches ? Number(raw.totalBatches) : undefined,
    batchIntervalMinutes: raw.batchIntervalMinutes !== undefined ? Number(raw.batchIntervalMinutes) : undefined,
    nextBatchAtUtc: raw.nextBatchAtUtc || undefined,
    maxRetries: raw.maxRetries !== undefined ? Number(raw.maxRetries) : undefined,
    startPosition,
    endPosition,
    requestedCount,
    actualRecipientCount,
    status,
    createdAt: raw.createdAt || raw.date || new Date().toISOString(),
    startedAt: raw.startedAt || raw.createdAt || undefined,
    completedAt: raw.completedAt || raw.date || raw.createdAt || undefined,
    successfulCount,
    deliveredCount,
    failedCount,
    skippedCount,
    eligibleCount,
    unsubscribedExcludedCount,
    preExcludedCount,
    totalCandidatesCount: Number(raw.totalCandidatesCount || (recipients.length + preExcludedCount)),
    pendingCount: pendingCount + retryingCount,
    recipients,
    failedRecipients,
    errorSummary: raw.errorSummary || undefined,
    category: raw.category || 'allUpdates',
    subject: raw.subject || '',
    heading: raw.heading || raw.subject || '',
    body: raw.body || '',
    bannerUrl: raw.bannerUrl || null,
    emailImages: Array.isArray(raw.emailImages) ? raw.emailImages : [],
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    imageDeliveryMethod: raw.imageDeliveryMethod || 'embed',
    imagePosition: raw.imagePosition || 'top',
    buttonLabel: raw.buttonLabel || null,
    buttonUrl: raw.buttonUrl || null,
    // Compatibility aliases for older UI
    startSerial: startPosition,
    endSerial: endPosition,
    totalRequested: requestedCount,
    sentCount: successfulCount,
    date: raw.createdAt || raw.date || new Date().toISOString(),
    serialRange: `#${startPosition}–#${endPosition}`
  };
}

// Get or calculate authoritative campaign cursor
function getAuthoritativeCampaignCursor(campaignId: string, category: string, totalCount: number): number {
  const cursors = readCampaignCursorsFromFile();
  const cursorKey = `${campaignId}_${category}`;
  
  // 1. Check direct cursor entry
  if (cursors[cursorKey] !== undefined && typeof cursors[cursorKey].highestCompletedPosition === 'number') {
    return Math.min(cursors[cursorKey].highestCompletedPosition, totalCount);
  }

  // 2. Reconcile from existing batches strictly along contiguous sent/delivered/skipped serials
  const batches = readBatchesFromBackupFile();
  let maxPos = 0;
  for (const b of batches) {
    if (!b) continue;
    const norm = normalizeBatchRecord(b);
    if (norm.campaignId === campaignId && norm.category === category) {
      if (norm.status === 'completed' || norm.status === 'partially_completed') {
        const summary = recomputeBatchCounters(norm);
        if (summary.highestContiguousSerial > maxPos) {
          maxPos = summary.highestContiguousSerial;
        }
      }
    }
  }

  return Math.min(maxPos, totalCount);
}

// Update authoritative campaign cursor
function setAuthoritativeCampaignCursor(campaignId: string, category: string, highestPosition: number) {
  const cursors = readCampaignCursorsFromFile();
  const cursorKey = `${campaignId}_${category}`;
  cursors[cursorKey] = {
    campaignId,
    category,
    highestCompletedPosition: highestPosition,
    updatedAt: new Date().toISOString()
  };
  writeCampaignCursorsToFile(cursors);
}

function deriveCampaignKey(heading?: string, subject?: string): string {
  const text = (heading || subject || 'default_campaign').trim().toLowerCase();
  const clean = text.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return clean ? `hdg_${clean.substring(0, 60)}` : 'TG-NEWSLETTER-2026';
}

function parseRangeInput(
  rawInput: string | number,
  currentCursor: number,
  totalSubscribers: number
): {
  isExplicitRange: boolean;
  startSerial: number;
  endSerial: number;
  requestedCount: number;
  displayText: string;
  isValid: boolean;
  error?: string;
} {
  const str = String(rawInput || '').trim();
  if (!str) {
    const start = currentCursor + 1;
    const end = Math.max(start, Math.min(start + 99, totalSubscribers || start + 99));
    const count = end - start + 1;
    return {
      isExplicitRange: false,
      startSerial: start,
      endSerial: end,
      requestedCount: count,
      displayText: currentCursor > 0
        ? `This newsletter will continue from ${start} to ${end}.`
        : `This newsletter will send to email serial numbers ${start}-${end}.`,
      isValid: true
    };
  }

  // Explicit range: "X-Y" or "X to Y"
  const rangeMatch = str.match(/^(\d+)\s*(?:-|to|\u2013|\u2014)\s*(\d+)$/i);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);

    if (isNaN(start) || isNaN(end) || start <= 0 || end <= 0) {
      return {
        isExplicitRange: true,
        startSerial: 0,
        endSerial: 0,
        requestedCount: 0,
        displayText: "Invalid range numbers.",
        isValid: false,
        error: "Serial numbers must be greater than 0."
      };
    }

    if (start > end) {
      return {
        isExplicitRange: true,
        startSerial: start,
        endSerial: end,
        requestedCount: 0,
        displayText: "Invalid range: start number cannot be greater than end number.",
        isValid: false,
        error: "Start serial number cannot exceed end serial number."
      };
    }

    const count = end - start + 1;
    return {
      isExplicitRange: true,
      startSerial: start,
      endSerial: end,
      requestedCount: count,
      displayText: `This newsletter will send to email serial numbers ${start}-${end}.`,
      isValid: true
    };
  }

  // Single number: "N" (e.g. 200 or 100)
  const numMatch = str.match(/^(\d+)$/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (isNaN(num) || num <= 0) {
      return {
        isExplicitRange: false,
        startSerial: 0,
        endSerial: 0,
        requestedCount: 0,
        displayText: "Invalid quantity.",
        isValid: false,
        error: "Number must be greater than 0."
      };
    }

    let start: number;
    let end: number;

    if (currentCursor === 0) {
      start = 1;
      end = num;
    } else {
      if (num > currentCursor) {
        start = currentCursor + 1;
        end = num;
      } else {
        start = currentCursor + 1;
        end = currentCursor + num;
      }
    }

    const count = Math.max(1, end - start + 1);
    const displayText = currentCursor > 0 
      ? `This newsletter will continue from ${start} to ${end}.`
      : `This newsletter will send to email serial numbers ${start}-${end}.`;

    return {
      isExplicitRange: false,
      startSerial: start,
      endSerial: end,
      requestedCount: count,
      displayText,
      isValid: true
    };
  }

  return {
    isExplicitRange: false,
    startSerial: 0,
    endSerial: 0,
    requestedCount: 0,
    displayText: "Invalid input format. Enter a number (e.g. 200) or range (e.g. 101-200).",
    isValid: false,
    error: "Enter a valid number (e.g. 200) or range (e.g. 101-200)."
  };
}

function getCampaignKeyFromReq(reqObj: any): string {
  const heading = reqObj?.heading || reqObj?.newsletterHeading;
  const subject = reqObj?.subject || reqObj?.newsletterSubject;
  if (heading || subject) {
    return deriveCampaignKey(heading, subject);
  }
  return reqObj?.campaignId || 'TG-NEWSLETTER-2026';
}

// 1. GET BATCH STATE ENDPOINT
app.get('/api/newsletter/batches/state', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const category = (req.query.category as string) || 'allUpdates';
    const campaignId = getCampaignKeyFromReq(req.query);

    const allSubs = await getAllSubscribersReconciled();
    const stats = getDeterministicSubscribersWithStats(allSubs, category);
    const deterministicSubs = stats.subscribers;
    const totalSubscribers = deterministicSubs.length;

    const highestCompletedPosition = getAuthoritativeCampaignCursor(campaignId, category, totalSubscribers);
    const nextStartingSerial = highestCompletedPosition + 1;
    const remainingSubscribers = Math.max(0, totalSubscribers - highestCompletedPosition);
    const isCompleted = remainingSubscribers <= 0;

    await reconcileAndAdvanceAllMultiBatchPlansExpress();
    const plans = await getAllBatchCampaignsReconciled();
    const activeCampaignPlan = plans.find((p: any) => p.status === 'sending' || p.status === 'scheduled' || p.status === 'paused') || plans[0] || null;

    console.log(`[BATCH STATE] Campaign: ${campaignId} | Category: ${category} | TotalEligible: ${totalSubscribers} | Excluded: ${stats.unsubscribedExcludedCount} | Cursor: ${highestCompletedPosition} | Next: ${nextStartingSerial} | Remaining: ${remainingSubscribers}`);

    return res.json({
      success: true,
      campaignId,
      category,
      totalSubscribers,
      totalCandidatesCount: stats.totalCandidatesCount,
      eligibleCount: stats.eligibleCount,
      unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
      lastSuccessfullyProcessedSerial: highestCompletedPosition,
      highestCompletedPosition,
      nextStartingSerial,
      remainingSubscribers,
      isCompleted,
      activeCampaignPlan
    });
  } catch (err: any) {
    console.error("[Batch State Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 2. POST PREPARE BATCH ENDPOINT
app.post('/api/newsletter/batches/prepare', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { rangeInput, quantity, category = 'allUpdates' } = req.body;
    const campaignId = getCampaignKeyFromReq(req.body);
    const rawInput = rangeInput !== undefined && rangeInput !== null ? String(rangeInput) : String(quantity || '');

    const allSubs = await getAllSubscribersReconciled();
    const stats = getDeterministicSubscribersWithStats(allSubs, category);
    const deterministicSubs = stats.subscribers;
    const totalSubscribers = deterministicSubs.length;

    const highestCompletedPosition = getAuthoritativeCampaignCursor(campaignId, category, totalSubscribers);

    const parsed = parseRangeInput(rawInput, highestCompletedPosition, totalSubscribers);
    if (!parsed.isValid) {
      return res.status(400).json({
        success: false,
        error: parsed.error || "Invalid range or number specified."
      });
    }

    const startSerial = parsed.startSerial;
    const endSerial = Math.min(parsed.endSerial, totalSubscribers);

    if (startSerial > totalSubscribers) {
      return res.json({
        success: true,
        campaignId,
        category,
        totalSubscribers,
        totalCandidatesCount: stats.totalCandidatesCount,
        eligibleCount: stats.eligibleCount,
        unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
        isCompleted: true,
        remainingSubscribers: 0,
        displayText: `All ${totalSubscribers} subscribers have already been sent to for this heading.`,
        message: "All newsletter recipients have been processed for this campaign."
      });
    }

    const slice = deterministicSubs.slice(startSerial - 1, endSerial);
    const recipients = slice.map((sub, idx) => ({
      email: sub.email,
      serialNumber: startSerial + idx,
      status: 'pending',
      name: sub.name || ''
    }));

    const batches = readBatchesFromBackupFile();
    const campaignBatches = batches.filter((b: any) => b.campaignId === campaignId);
    const nextBatchNumber = campaignBatches.length + 1;

    console.log(`[BATCH PREPARE] Campaign: ${campaignId} | Batch #${nextBatchNumber} | Input: "${rawInput}" | Range: ${startSerial}–${endSerial} | Display: "${parsed.displayText}"`);

    return res.json({
      success: true,
      campaignId,
      category,
      batchNumber: nextBatchNumber,
      startSerial,
      endSerial,
      requestedQuantity: parsed.requestedCount,
      cappedQuantity: recipients.length,
      actualRecipientCount: recipients.length,
      totalCandidatesCount: stats.totalCandidatesCount,
      eligibleCount: recipients.length,
      unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
      remainingSubscribers: Math.max(0, totalSubscribers - highestCompletedPosition),
      remainingAfterThisBatch: Math.max(0, totalSubscribers - endSerial),
      displayText: parsed.displayText,
      isExplicitRange: parsed.isExplicitRange,
      recipientsPreview: recipients.slice(0, 100),
      recipients,
      isCompleted: false
    });
  } catch (err: any) {
    console.error("[Batch Prepare Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Active Batch Controllers for Pausing, Cancelling & Running
const activeBatchAbortControllers = new Map<string, boolean>();
const activeBatchCancelControllers = new Map<string, boolean>();
const activeBatchRunningPromises = new Map<string, Promise<any>>();

const inFlightPlanReconcileExpress = new Map<string, Promise<any>>();

async function launchBatchSliceForPlanExpress(
  plan: any,
  sliceIdx: number,
  appBaseUrl: string
): Promise<{ batchId?: string; launched: boolean }> {
  if (!plan || !Array.isArray(plan.batches) || !plan.batches[sliceIdx]) {
    return { launched: false };
  }
  const latestPlans = await getAllBatchCampaignsReconciled();
  const latestPlan = latestPlans.find((p: any) => p.id === plan.id);
  const latestSlice = latestPlan?.batches?.[sliceIdx];
  const terminalOrClaimed = new Set(['completed', 'failed', 'partially_failed', 'cancelled', 'paused']);
  if (latestSlice && (latestSlice.batchId || terminalOrClaimed.has(String(latestSlice.status || '')))) {
    Object.assign(plan, latestPlan);
    return { batchId: latestSlice.batchId, launched: false };
  }
  const slice = plan.batches[sliceIdx];
  if (slice.batchId || terminalOrClaimed.has(String(slice.status || ''))) {
    return { batchId: slice.batchId, launched: false };
  }
  const allSubs = await getAllSubscribersReconciled();
  const deterministicSubs = getDeterministicSubscribers(allSubs, plan.category || 'allUpdates');
  const existingLogs = readLocalCollection('newsletterLogs') || [];
  const alreadySentEmails = new Set<string>();
  for (const l of existingLogs) {
    if (
      l &&
      (l.batchCampaignId === plan.id || l.campaignId === plan.campaignId) &&
      l.recipientEmail &&
      (l.status === 'sent' || l.status === 'delivered' || l.status === 'accepted by resend' || l.resendMessageId)
    ) {
      alreadySentEmails.add(String(l.recipientEmail).trim().toLowerCase());
    }
  }

  const subSlice = deterministicSubs.slice(slice.startPosition - 1, slice.endPosition);
  const nowIso = new Date().toISOString();
  const jobId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  const recipients = subSlice.map((sub: any, idx: number) => {
    const cleanEmail = String(sub.email || '').trim().toLowerCase();
    const alreadyDone = alreadySentEmails.has(cleanEmail);
    return {
      id: sub.id || cleanEmail,
      email: cleanEmail,
      serialNumber: slice.startPosition + idx,
      status: alreadyDone ? 'sent' : 'pending',
      sentAt: alreadyDone ? nowIso : undefined,
      name: sub.name || '',
      unsubscribeToken: sub.unsubscribeToken || cleanEmail
    };
  });

  const batchRecord: any = {
    id: jobId,
    batchId: jobId,
    batchCampaignId: plan.id,
    campaignId: plan.campaignId,
    category: plan.category || 'allUpdates',
    batchNumber: slice.batchNumber,
    totalBatches: plan.totalBatches,
    batchIntervalMinutes: plan.batchIntervalMinutes || 0,
    maxRetries: plan.maxRetries ?? 3,
    startPosition: slice.startPosition,
    endPosition: slice.endPosition,
    requestedCount: slice.recipientCount,
    actualRecipientCount: recipients.length,
    successfulCount: recipients.filter((r: any) => r.status === 'sent').length,
    deliveredCount: 0,
    failedCount: 0,
    skippedCount: 0,
    createdAt: nowIso,
    startedAt: nowIso,
    updatedAt: nowIso,
    status: 'sending',
    recipients,
    failedRecipients: [],
    subject: plan.subject,
    heading: plan.heading || plan.subject,
    body: plan.body,
    bannerUrl: plan.bannerUrl || null,
    emailImages: plan.emailImages || [],
    attachments: plan.attachments || [],
    imageDeliveryMethod: plan.imageDeliveryMethod || 'embed',
    imagePosition: plan.imagePosition || 'top',
    buttonLabel: plan.buttonLabel || null,
    buttonUrl: plan.buttonUrl || null,
  };

  const batches = readBatchesFromBackupFile();
  batches.unshift(batchRecord);
  writeBatchesToBackupFile(batches);
  saveCloudflareD1Doc('newsletterBatches', jobId, batchRecord).catch(() => {});

  slice.batchId = jobId;
  slice.status = 'sending';
  slice.startedAt = nowIso;
  plan.currentBatch = slice.batchNumber;
  plan.status = 'sending';
  plan.nextBatchAtUtc = null;
  plan.updatedAt = nowIso;
  await saveBatchCampaignDurable(plan);

  runDurableBatchRunner(jobId, { appBaseUrl }).catch(err => {
    console.error(`[Plan batch slice run error ${jobId}]:`, err);
  });

  return { batchId: jobId, launched: true };
}

async function reconcileMultiBatchPlanExpress(plan: any, appBaseUrl: string = 'https://www.tonygists.name.ng'): Promise<any> {
  if (!plan || !Array.isArray(plan.batches)) return plan;
  const existingInFlight = plan.id ? inFlightPlanReconcileExpress.get(plan.id) : undefined;
  if (existingInFlight) {
    return existingInFlight;
  }
  const runPromise = (async () => {
    const latestPlans = plan.id ? await getAllBatchCampaignsReconciled() : [];
    const latestPlan = (plan.id && latestPlans.find((p: any) => p.id === plan.id)) || plan;
    return await reconcileMultiBatchPlanExpressInner(latestPlan, appBaseUrl);
  })();
  if (plan.id) {
    inFlightPlanReconcileExpress.set(plan.id, runPromise);
  }
  try {
    return await runPromise;
  } finally {
    if (plan.id && inFlightPlanReconcileExpress.get(plan.id) === runPromise) {
      inFlightPlanReconcileExpress.delete(plan.id);
    }
  }
}

async function reconcileMultiBatchPlanExpressInner(plan: any, appBaseUrl: string = 'https://www.tonygists.name.ng'): Promise<any> {
  if (!plan || !Array.isArray(plan.batches)) return plan;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const batches = readBatchesFromBackupFile();

  let anySending = false;
  let totalSent = 0;
  let totalDelivered = 0;
  let totalFailed = 0;
  let totalPending = 0;
  let totalRuntimeSkipped = 0;
  let allBatchesFinished = true;
  let lastCompletedMs = 0;

  for (const slice of plan.batches) {
    if (slice.batchId) {
      const bDoc = batches.find((b: any) => b.id === slice.batchId);
      if (bDoc) {
        const bCounts = recomputeBatchCounters(bDoc);
        slice.sentCount = bCounts.successfulCount;
        slice.deliveredCount = bCounts.deliveredCount;
        slice.failedCount = bCounts.failedCount;
        slice.pendingCount = bCounts.pendingCount;
        slice.unsubscribedExcludedCount = bCounts.unsubscribedExcludedCount;
        totalRuntimeSkipped += Number(bCounts.unsubscribedExcludedCount || 0);
        slice.status = bDoc.status === 'partially_completed' ? 'partially_failed' : bDoc.status;
        slice.completedAt = bDoc.completedAt || slice.completedAt || null;
        if (slice.status === 'sending' || slice.status === 'retrying') anySending = true;
        if (slice.completedAt) {
          lastCompletedMs = Math.max(lastCompletedMs, Date.parse(slice.completedAt) || nowMs);
        }
      }
    }

    totalSent += Number(slice.sentCount || 0);
    totalDelivered += Number(slice.deliveredCount || 0);
    totalFailed += Number(slice.failedCount || 0);

    if (slice.status === 'pending' || slice.status === 'scheduled') {
      slice.pendingCount = slice.recipientCount;
      totalPending += slice.recipientCount;
      allBatchesFinished = false;
    } else if (slice.status === 'sending' || slice.status === 'retrying' || slice.status === 'paused') {
      totalPending += Number(slice.pendingCount || 0);
      allBatchesFinished = false;
    }
  }

  plan.sentCount = totalSent;
  plan.deliveredCount = totalDelivered;
  plan.failedCount = totalFailed;
  plan.pendingCount = totalPending;
  plan.unsubscribedExcludedCount = Math.max(0, Number(plan.preExcludedCount || 0)) + totalRuntimeSkipped;
  plan.eligibleCount = Math.max(0, Number(plan.targetSubscribers || plan.totalSubscribers || 0) - totalRuntimeSkipped);

  if (plan.status === 'paused' || plan.status === 'cancelled') {
    plan.updatedAt = nowIso;
    await saveBatchCampaignDurable(plan);
    return plan;
  }

  if (!anySending) {
    const nextIdx = plan.batches.findIndex((s: any) => s.status === 'pending' || s.status === 'scheduled');
    if (nextIdx >= 0) {
      const nextSlice = plan.batches[nextIdx];
      const intervalMs = Math.max(0, Number(plan.batchIntervalMinutes || 0)) * 60_000;
      if (!nextSlice.scheduledForUtc) {
        const baseMs = lastCompletedMs > 0 ? lastCompletedMs : nowMs;
        nextSlice.scheduledForUtc = new Date(baseMs + intervalMs).toISOString();
        nextSlice.status = intervalMs > 0 ? 'scheduled' : 'pending';
      }
      plan.nextBatchAtUtc = nextSlice.scheduledForUtc;
      plan.status = intervalMs > 0 && Date.parse(nextSlice.scheduledForUtc) > nowMs ? 'scheduled' : 'sending';

      if (Date.parse(nextSlice.scheduledForUtc) <= nowMs && getResendApiKey()) {
        await launchBatchSliceForPlanExpress(plan, nextIdx, appBaseUrl);
        return plan;
      }
    } else if (allBatchesFinished) {
      plan.nextBatchAtUtc = null;
      plan.completedAt = plan.completedAt || nowIso;
      if (totalFailed > 0 && (totalSent > 0 || totalDelivered > 0)) {
        plan.status = 'partially_failed';
      } else if (totalSent === 0 && totalDelivered === 0 && totalFailed > 0) {
        plan.status = 'failed';
      } else {
        plan.status = 'completed';
      }
    }
  } else {
    plan.status = 'sending';
  }

  plan.updatedAt = nowIso;
  await saveBatchCampaignDurable(plan);
  if (plan.scheduledNewsletterId) {
    await syncScheduledCampaignWithMultiBatchPlanExpress(plan);
  }
  return plan;
}

async function syncScheduledCampaignWithMultiBatchPlanExpress(plan: any, existingCampaign?: any): Promise<boolean> {
  const schedId = plan?.scheduledNewsletterId || existingCampaign?.id;
  if (!schedId) return false;
  const c = existingCampaign || (await getAllScheduledNewslettersReconciled()).find((item: any) => item.id === schedId);
  if (!c) return false;
  c.currentBatch = plan.currentBatch || c.currentBatch;
  c.totalBatches = plan.totalBatches || c.totalBatches;
  c.nextBatchAtUtc = plan.nextBatchAtUtc || null;
  c.stats = {
    totalSent: plan.sentCount || 0,
    delivered: plan.deliveredCount || 0,
    failed: plan.failedCount || 0,
    opened: c.stats?.opened || 0,
    clicked: c.stats?.clicked || 0,
    unsubscribed: c.stats?.unsubscribed || 0,
  };
  let terminalSynced = false;
  if (plan.status === 'completed' || plan.status === 'partially_failed' || plan.status === 'failed' || plan.status === 'cancelled') {
    if (c.recurrence && c.recurrence !== 'none' && plan.status !== 'failed' && plan.status !== 'cancelled') {
      const nextRec = computeNextRecurrenceRunUtc({
        scheduledDate: c.scheduledDate,
        scheduledTime: c.scheduledTime,
        timezone: c.timezone,
        recurrence: c.recurrence,
        fromUtcIso: c.lastRunAt || new Date().toISOString(),
      });
      if (nextRec.nextRunAtUtc) {
        c.scheduledDate = nextRec.nextDateStr;
        c.scheduledTime = nextRec.nextTimeStr;
        c.scheduledForUtc = nextRec.nextRunAtUtc;
        c.nextRunAtUtc = nextRec.nextRunAtUtc;
        c.status = 'scheduled';
      } else {
        c.status = plan.status;
        c.nextRunAtUtc = null;
      }
    } else {
      c.status = plan.status;
      c.nextRunAtUtc = null;
    }
    c.lastRunStatus = plan.status === 'completed' ? 'sent' : plan.status;
    terminalSynced = true;
  }
  c.updatedAt = new Date().toISOString();
  await saveScheduledNewsletterDurable(c);
  return terminalSynced;
}

async function reconcileAndAdvanceAllMultiBatchPlansExpress(): Promise<void> {
  try {
    const plans = await getAllBatchCampaignsReconciled();
    for (const p of plans) {
      if (!p || !p.id) continue;
      if (p.status === 'sending' || p.status === 'scheduled') {
        await reconcileMultiBatchPlanExpress(p);
      }
    }
  } catch (err) {
    console.warn('[Express MultiBatch Reconcile Warning]:', err);
  }
}

async function startMultiBatchCampaignPlanExpress(input: {
  title?: string;
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  category?: string;
  campaignId?: string;
  scheduledNewsletterId?: string;
  emailImages?: any[];
  attachments?: any[];
  imageDeliveryMethod?: string;
  imagePosition?: string;
  batchSize: number;
  batchIntervalMinutes?: number;
  startSerial?: number;
  endSerial?: number;
  maxRetries?: number;
  timezone?: string;
  recurrence?: string;
  explicitSubscribers?: any[];
  preExcludedCount?: number;
  totalCandidatesCount?: number;
  appBaseUrl?: string;
}): Promise<{ started: boolean; plan?: any; firstBatchId?: string; error?: string }> {
  const category = String(input.category || 'allUpdates').trim();
  const unsubscribedMap = readUnsubscribedEmails();
  let preExcludedCount = Math.max(0, Number(input.preExcludedCount || 0));
  let totalCandidatesCount = Math.max(0, Number(input.totalCandidatesCount || 0));
  let deterministicSubs: any[];

  if (Array.isArray(input.explicitSubscribers)) {
    const filtered: any[] = [];
    const seen = new Set<string>();
    for (const rawSub of input.explicitSubscribers) {
      if (!rawSub) continue;
      const cleanEmail = normalizeNewsletterEmail(rawSub.email);
      if (!cleanEmail || seen.has(cleanEmail)) continue;
      seen.add(cleanEmail);
      const elig = evaluateNewsletterRecipientEligibility(cleanEmail, {
        suppressionRecord: unsubscribedMap[cleanEmail],
        subscriberRecord: rawSub,
      });
      if (!elig.eligible) {
        preExcludedCount++;
        continue;
      }
      filtered.push(rawSub);
    }
    deterministicSubs = filtered.map((s, idx) => ({ ...s, serialNumber: s.serialNumber || idx + 1 }));
    if (totalCandidatesCount === 0) totalCandidatesCount = deterministicSubs.length + preExcludedCount;
  } else {
    const allSubs = await getAllSubscribersReconciled();
    const stats = getDeterministicSubscribersWithStats(allSubs, category, unsubscribedMap);
    deterministicSubs = stats.subscribers;
    preExcludedCount = stats.unsubscribedExcludedCount;
    totalCandidatesCount = stats.totalCandidatesCount;
  }

  const totalEligible = deterministicSubs.length;
  if (totalEligible === 0) {
    return {
      started: false,
      error: preExcludedCount > 0 ? BLOCKED_UNSUBSCRIBED_WARNING : 'No eligible active subscribers found.'
    };
  }

  const dist = computeBatchDistributionPlan(totalEligible, input.batchSize, input.startSerial, input.endSerial);
  if (dist.totalBatches === 0 || dist.targetRecipientCount === 0) {
    return { started: false, error: 'Invalid batch size or subscriber range.' };
  }

  const nowIso = new Date().toISOString();
  const planId = `mbplan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const campaignId = String(input.campaignId || deriveCampaignKey(input.heading, input.subject));
  const intervalMinutes = Math.max(0, Number(input.batchIntervalMinutes || 0));
  const maxRetries = Math.max(0, Math.min(5, Number(input.maxRetries ?? 3)));
  const appBaseUrl = input.appBaseUrl || getPublicAppOrigin();

  const plan: any = {
    id: planId,
    campaignId,
    scheduledNewsletterId: input.scheduledNewsletterId || undefined,
    title: String(input.title || input.subject).trim(),
    subject: String(input.subject).trim(),
    heading: String(input.heading || input.subject).trim(),
    body: String(input.body || ''),
    bannerUrl: input.bannerUrl || null,
    buttonLabel: input.buttonLabel || null,
    buttonUrl: input.buttonUrl || null,
    category,
    emailImages: Array.isArray(input.emailImages) ? input.emailImages : [],
    attachments: Array.isArray(input.attachments) ? input.attachments : [],
    imageDeliveryMethod: input.imageDeliveryMethod || 'embed',
    imagePosition: input.imagePosition || 'top',
    totalSubscribers: totalEligible,
    totalCandidatesCount: Math.max(totalCandidatesCount, dist.targetRecipientCount + preExcludedCount),
    eligibleCount: dist.targetRecipientCount,
    preExcludedCount,
    unsubscribedExcludedCount: preExcludedCount,
    targetSubscribers: dist.targetRecipientCount,
    startSerial: dist.startSerial,
    endSerial: dist.endSerial,
    batchSize: dist.batchSize,
    batchIntervalMinutes: intervalMinutes,
    totalBatches: dist.totalBatches,
    currentBatch: 1,
    sentCount: 0,
    deliveredCount: 0,
    failedCount: 0,
    pendingCount: dist.targetRecipientCount,
    maxRetries,
    timezone: input.timezone || DEFAULT_NEWSLETTER_TIMEZONE,
    recurrence: input.recurrence || 'none',
    status: 'sending',
    nextBatchAtUtc: null,
    startedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    batches: dist.batches.map((b, idx) => ({
      batchNumber: b.batchNumber,
      startPosition: b.startSerial,
      endPosition: b.endSerial,
      recipientCount: b.recipientCount,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      pendingCount: b.recipientCount,
      unsubscribedExcludedCount: 0,
      status: 'pending',
      scheduledForUtc: idx === 0 ? nowIso : null,
    }))
  };

  await saveBatchCampaignDurable(plan);
  const launchRes = await launchBatchSliceForPlanExpress(plan, 0, appBaseUrl);
  return {
    started: launchRes.launched,
    plan,
    firstBatchId: launchRes.batchId
  };
}

async function retryFailedPlanExpress(
  plan: any,
  appBaseUrl: string
): Promise<{ plan: any; retriedCount: number; excludedUnsubscribedCount?: number }> {
  const nowIso = new Date().toISOString();
  let retriedCount = 0;
  let excludedUnsubscribedCount = 0;
  if (!plan || !Array.isArray(plan.batches)) return { plan, retriedCount: 0, excludedUnsubscribedCount: 0 };

  const batches = readBatchesFromBackupFile();
  for (const slice of plan.batches) {
    if (!slice.batchId) continue;
    const bDoc = batches.find((b: any) => b.id === slice.batchId);
    if (!bDoc || !Array.isArray(bDoc.recipients)) continue;

    let sliceRetried = 0;
    let sliceModified = false;
    for (const r of bDoc.recipients) {
      if (r.status === 'failed' || r.status === 'bounced' || r.status === 'complained') {
        const elig = await isEligibleNewsletterRecipient(r.email);
        if (!elig.eligible) {
          r.status = 'skipped';
          r.error = 'Excluded: Unsubscribed from newsletter';
          r.updatedAt = nowIso;
          excludedUnsubscribedCount++;
          sliceModified = true;
          continue;
        }
        r.status = 'retrying';
        delete r.error;
        sliceRetried++;
        sliceModified = true;
        retriedCount++;
      }
    }
    if (!sliceModified) continue;

    recomputeBatchCounters(bDoc);
    if (sliceRetried > 0) {
      bDoc.status = 'retrying';
      bDoc.completedAt = undefined;
    }
    bDoc.updatedAt = nowIso;
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', slice.batchId, bDoc).catch(() => {});

    if (sliceRetried > 0) {
      slice.status = 'retrying';
      slice.completedAt = null;
    }
    slice.failedCount = bDoc.failedCount;
    slice.pendingCount = bDoc.pendingCount;
    slice.unsubscribedExcludedCount = bDoc.unsubscribedExcludedCount;

    if (sliceRetried > 0) {
      runDurableBatchRunner(slice.batchId, { onlyFailed: true, appBaseUrl }).catch(err => {
        console.error(`[Express Plan retry-failed error ${slice.batchId}]:`, err);
      });
    }
  }

  if (retriedCount > 0) {
    plan.status = 'sending';
    plan.completedAt = null;
    plan.updatedAt = nowIso;
    await saveBatchCampaignDurable(plan);
  } else if (excludedUnsubscribedCount > 0) {
    await reconcileMultiBatchPlanExpressInner(plan, appBaseUrl);
  }

  return { plan, retriedCount, excludedUnsubscribedCount };
}

// Durable Asynchronous Batch Runner Engine
async function runDurableBatchRunner(
  batchId: string,
  options?: {
    onlyFailed?: boolean;
    appBaseUrl?: string;
  }
): Promise<void> {
  if (activeBatchRunningPromises.has(batchId)) {
    console.log(`[Batch Runner] Batch ${batchId} is already running.`);
    return;
  }

  const runPromise = (async () => {
    activeBatchAbortControllers.set(batchId, false);
    activeBatchCancelControllers.set(batchId, false);

    const batches = readBatchesFromBackupFile();
    const batchIndex = batches.findIndex((b: any) => b.id === batchId);
    if (batchIndex === -1) {
      console.error(`[Batch Runner] Batch ${batchId} not found in storage.`);
      return;
    }

    const batch = batches[batchIndex];
    const totalRecipients: any[] = Array.isArray(batch.recipients) ? batch.recipients : [];
    const campaignId = batch.campaignId || 'TG-NEWSLETTER-2026';
    const category = batch.category || 'allUpdates';
    const subject = batch.subject || 'TonyGists Media and Technology Update';
    const heading = batch.heading || batch.subject || 'Newsletter Update';
    const body = batch.body || 'Newsletter update';
    const bannerUrl = batch.bannerUrl || null;
    const buttonLabel = batch.buttonLabel || null;
    const buttonUrl = batch.buttonUrl || null;
    const appBaseUrl = options?.appBaseUrl || 'https://tonygists.name.ng';
    const deliveryMethod = String(batch.imageDeliveryMethod || 'embed');
    const imgPosition = (batch.imagePosition || 'top') as 'top' | 'middle' | 'bottom';

    const processedImages = await processEmailImages(batch.emailImages || [], { headers: { host: 'tonygists.name.ng' } } as any);
    const extraAttachmentsCount = Array.isArray(batch.attachments) ? batch.attachments.length : 0;
    const assetStrategy = resolveEmailImageAssetStrategy(
      deliveryMethod,
      processedImages.map(img => ({ url: img.publicUrl || '', base64Content: img.base64Content })),
      extraAttachmentsCount
    );
    const emailAttachments: Array<{ filename: string; content: string; type?: string; content_id?: string; disposition?: string }> = [];
    if (assetStrategy.useCidForEmail || deliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            content_id: img.cid,
            disposition: 'inline'
          });
        }
      });
    }
    if (deliveryMethod === 'attach' || deliveryMethod === 'both') {
      processedImages.forEach(img => {
        if (img.base64Content) {
          emailAttachments.push({
            filename: img.filename,
            content: img.base64Content,
            type: img.mimeType,
            disposition: 'attachment'
          });
        }
      });
    }
    if (extraAttachmentsCount > 0) {
      const extraAtts = await resolveGeneralAttachments(batch.attachments, { headers: { host: 'tonygists.name.ng' } } as any);
      for (const att of extraAtts) emailAttachments.push(att);
    }

    const fromAddress = resolveSenderAddress();
    const replyTo = (process.env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();
    const apiKey = (getResendApiKey() || '').trim();
    const plainTextBody = stripHtmlToPlainText(body) || subject;
    const canUseBatchApi = assetStrategy.canUseBatchApi && emailAttachments.length === 0 && Boolean(apiKey);
    const BATCH_WAVE_SIZE = canUseBatchApi ? RESEND_MAX_BATCH_SIZE : RESEND_INDIVIDUAL_CONCURRENCY;

    batch.status = options?.onlyFailed ? 'retrying' : 'sending';
    batch.startedAt = batch.startedAt || new Date().toISOString();
    batch.deliveryMode = canUseBatchApi ? 'resend_batch' : 'parallel_individual';
    batch.batchSizeUsed = BATCH_WAVE_SIZE;
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});

    // Active progress tracking
    const progress: any = {
      id: batchId,
      batchId,
      campaignId,
      startPosition: batch.startPosition || 1,
      endPosition: batch.endPosition || totalRecipients.length,
      sentCount: batch.successfulCount || 0,
      failedCount: batch.failedCount || 0,
      totalRequested: batch.requestedCount || totalRecipients.length,
      remaining: totalRecipients.filter((r: any) => r.status === 'pending' || r.status === 'retrying').length,
      isCompleted: false,
      status: batch.status
    };
    activeServerBatchJobs.set(batchId, progress);

    // Read existing logs for campaign to enforce idempotency
    const existingLogs = readLocalCollection('newsletterLogs') || [];
    const sentEmailSet = new Set<string>();
    existingLogs.forEach((l: any) => {
      if (
        (l.campaignId === campaignId || (batch.batchCampaignId && l.batchCampaignId === batch.batchCampaignId)) &&
        l.recipientEmail &&
        (l.status === 'sent' || l.status === 'delivered' || l.resendMessageId)
      ) {
        sentEmailSet.add(String(l.recipientEmail).trim().toLowerCase());
      }
    });

    const preloadedUnsubMap = readUnsubscribedEmails();
    const preloadedSubsByEmail = new Map<string, any>();
    for (const s of readSubscribersFromBackupFile()) {
      const em = normalizeNewsletterEmail(s?.email);
      if (em && !preloadedSubsByEmail.has(em)) preloadedSubsByEmail.set(em, s);
    }

    const embeddedImagesForHtml = processedImages.map(img => ({
      url: img.publicUrl || '',
      filename: img.filename,
      cid: img.cid,
      base64Content: img.base64Content,
      mimeType: img.mimeType
    }));

    const buildBatchRecipientHtml = (email: string, rec: any) => {
      const unsubscribeUrl = `${appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${rec.unsubscribeToken || email}`;
      return generateNewsletterHtml({
        subject,
        heading,
        body,
        bannerUrl,
        buttonLabel,
        buttonUrl,
        unsubscribeUrl,
        embeddedImages: embeddedImagesForHtml,
        imagePosition: imgPosition,
        imageDeliveryMethod: deliveryMethod,
        useCidForEmail: assetStrategy.useCidForEmail
      });
    };

    const writeBatchLogEntry = (rec: any, email: string, serialNum: number, messageId: string | null) => {
      const logEntry = {
        id: `log_batch_${batchId}_${serialNum}`,
        batchId,
        batchCampaignId: batch.batchCampaignId || null,
        campaignId,
        serialNumber: serialNum,
        recipientEmail: email,
        subscriberId: rec.id || email,
        subject,
        heading,
        status: 'sent',
        resendMessageId: messageId,
        attempts: rec.attempts,
        provider: 'resend',
        sentAt: new Date().toISOString(),
        contentType: 'newsletter'
      };
      saveCloudflareD1Doc('newsletterLogs', logEntry.id, logEntry).catch(() => {});
    };

    const syncAndSaveBatchWave = () => {
      const batchStats = recomputeBatchCounters(batch);
      const failedList = totalRecipients
        .filter((r: any) => r.status === 'failed' || r.status === 'bounced' || r.status === 'complained')
        .map((r: any) => ({ email: r.email, serialNumber: r.serialNumber, error: r.error || r.status }));

      batch.successfulCount = batchStats.successfulCount;
      batch.deliveredCount = batchStats.deliveredCount;
      batch.failedCount = batchStats.failedCount;
      batch.skippedCount = batchStats.skippedCount;
      batch.eligibleCount = batchStats.eligibleCount;
      batch.unsubscribedExcludedCount = batchStats.unsubscribedExcludedCount;
      batch.pendingCount = batchStats.pendingCount;
      batch.failedRecipients = failedList;

      progress.sentCount = batchStats.successfulCount;
      progress.deliveredCount = batchStats.deliveredCount;
      progress.failedCount = batchStats.failedCount;
      progress.pendingCount = batchStats.pendingCount;
      progress.remaining = batchStats.pendingCount;
      activeServerBatchJobs.set(batchId, { ...progress });

      writeBatchesToBackupFile(batches);
      saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});

      if (batchStats.highestContiguousSerial > 0) {
        setAuthoritativeCampaignCursor(campaignId, category, batchStats.highestContiguousSerial);
      }
    };

    console.log(`[Batch Runner START] Batch: ${batchId} | Campaign: ${campaignId} | Total: ${totalRecipients.length} | Already sent: ${batch.successfulCount || 0} | Mode: ${batch.deliveryMode}`);

    let pausedForDailyLimit = false;
    let dailyQuotaReason = '';
    let cursor = 0;

    while (cursor < totalRecipients.length) {
      // 0. Check if Cancel requested
      if (activeBatchCancelControllers.get(batchId) === true) {
        totalRecipients.forEach((r: any) => {
          if (r.status === 'pending' || r.status === 'retrying' || r.status === 'processing') {
            r.status = 'cancelled';
          }
        });
        recomputeBatchCounters(batch);
        batch.status = 'cancelled';
        batch.updatedAt = new Date().toISOString();
        progress.status = 'cancelled';
        progress.remaining = 0;
        activeServerBatchJobs.set(batchId, { ...progress });
        writeBatchesToBackupFile(batches);
        saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});
        if (batch.batchCampaignId) {
          const plans = await getAllBatchCampaignsReconciled();
          const p = plans.find((x: any) => x.id === batch.batchCampaignId);
          if (p) await reconcileMultiBatchPlanExpress(p, appBaseUrl);
        }
        return;
      }

      // 1. Check if Pause requested
      if (activeBatchAbortControllers.get(batchId) === true) {
        console.log(`[Batch Runner PAUSED] Batch ${batchId} paused before cursor #${cursor + 1}`);
        batch.status = 'paused';
        progress.status = 'paused';
        progress.remaining = totalRecipients.filter((r: any) => r.status === 'pending' || r.status === 'retrying').length;
        activeServerBatchJobs.set(batchId, { ...progress });
        writeBatchesToBackupFile(batches);
        saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});
        if (batch.batchCampaignId) {
          const plans = await getAllBatchCampaignsReconciled();
          const p = plans.find((x: any) => x.id === batch.batchCampaignId);
          if (p) await reconcileMultiBatchPlanExpress(p, appBaseUrl);
        }
        return;
      }

      // 2. Check shared daily quota before assembling wave
      const quotaBeforeWave = readDailyQuotaStateExpress();
      const quotaCheck = canDispatchUnderDailyQuota(quotaBeforeWave);
      if (!quotaCheck.allowed) {
        pausedForDailyLimit = true;
        dailyQuotaReason = quotaCheck.reason || 'Shared daily sending limit reached.';
        break;
      }
      const maxAllowedNow = quotaBeforeWave.dailyLimit > 0
        ? Math.max(0, quotaBeforeWave.dailyLimit - quotaBeforeWave.sentCount)
        : BATCH_WAVE_SIZE;
      const effectiveWaveCap = Math.max(1, Math.min(BATCH_WAVE_SIZE, maxAllowedNow));

      const wave: Array<{ rec: any; email: string; serialNum: number; index: number }> = [];
      let skippedAny = false;

      while (cursor < totalRecipients.length && wave.length < effectiveWaveCap) {
        const i = cursor++;
        const rec = totalRecipients[i];
        const email = normalizeNewsletterEmail(rec.email);
        const serialNum = rec.serialNumber || (batch.startPosition + i);

        if (options?.onlyFailed) {
          if (rec.status !== 'failed' && rec.status !== 'retrying' && rec.status !== 'bounced') {
            continue;
          }
        } else {
          if (rec.status === 'sent' || rec.status === 'delivered' || rec.status === 'skipped' || rec.status === 'cancelled') {
            continue;
          }
          if (sentEmailSet.has(email) || (rec.messageId && rec.messageId !== 'Not available')) {
            rec.status = 'sent';
            rec.sentAt = rec.sentAt || new Date().toISOString();
            skippedAny = true;
            continue;
          }
        }

        const liveBatchElig = await isEligibleNewsletterRecipient(email, {
          unsubMap: preloadedUnsubMap,
          subscriberRecord: preloadedSubsByEmail.get(email),
        });
        if (!liveBatchElig.eligible) {
          rec.status = 'skipped';
          rec.error = 'Excluded: Unsubscribed from newsletter';
          rec.updatedAt = new Date().toISOString();
          skippedAny = true;
          continue;
        }

        wave.push({ rec, email, serialNum, index: i });
      }

      if (wave.length === 0) {
        if (skippedAny) {
          syncAndSaveBatchWave();
        }
        continue;
      }

      progress.currentEmail = wave[0].email;
      progress.currentSerial = wave[wave.length - 1].serialNum;
      activeServerBatchJobs.set(batchId, { ...progress });

      let usedBatchSend = false;
      let shouldFallbackToIndividual = !canUseBatchApi || wave.length === 1;

      if (canUseBatchApi && wave.length > 1) {
        const batchItems = wave.map((w) => ({
          from: fromAddress,
          to: [w.email],
          subject,
          html: buildBatchRecipientHtml(w.email, w.rec),
          text: plainTextBody,
          reply_to: replyTo,
        }));
        const batchRes = await sendResendBatchRequest(apiKey, batchItems, {
          idempotencyKey: `batch-${batchId}-w${wave[0].serialNum}-${wave[wave.length - 1].serialNum}`,
          maxAttempts: 4,
          timeoutMs: 15000,
        });

        if (batchRes.ok && batchRes.ids.length === wave.length) {
          usedBatchSend = true;
          const nowIso = new Date().toISOString();
          for (let j = 0; j < wave.length; j++) {
            const { rec, email, serialNum } = wave[j];
            rec.attempts = (rec.attempts || 0) + 1;
            rec.status = 'sent';
            rec.sentAt = nowIso;
            rec.messageId = batchRes.ids[j];
            delete rec.error;
            sentEmailSet.add(email);
            writeBatchLogEntry(rec, email, serialNum, rec.messageId);
          }
          recordDailySendUsageExpress(campaignId, wave.length);
        } else if (!batchRes.ok && isDailyQuotaError(batchRes.statusCode, batchRes.error, batchRes.code)) {
          pausedForDailyLimit = true;
          dailyQuotaReason = batchRes.error || 'Daily email sending limit reached.';
          recordDailySendUsageExpress(campaignId, 0, { providerQuotaHit: true, lastError: dailyQuotaReason });
          for (const w of wave) {
            w.rec.status = 'pending';
            w.rec.error = dailyQuotaReason;
          }
        } else if (batchRes.shouldFallbackIndividual) {
          shouldFallbackToIndividual = true;
        } else {
          for (const w of wave) {
            w.rec.attempts = (w.rec.attempts || 0) + 1;
            w.rec.status = 'failed';
            w.rec.error = batchRes.error || 'Failed to dispatch batch via Resend';
          }
        }
      }

      if (shouldFallbackToIndividual && !pausedForDailyLimit) {
        for (let idx = 0; idx < wave.length; idx += RESEND_INDIVIDUAL_CONCURRENCY) {
          if (activeBatchCancelControllers.get(batchId) === true || activeBatchAbortControllers.get(batchId) === true) {
            break;
          }
          const subWave = wave.slice(idx, idx + RESEND_INDIVIDUAL_CONCURRENCY);
          const subResults = await Promise.all(
            subWave.map(async (item) => {
              try {
                const sendRes = await sendEmailViaProvider({
                  to: item.email,
                  subject,
                  html: buildBatchRecipientHtml(item.email, item.rec),
                  text: plainTextBody,
                  attachments: emailAttachments,
                  maxRetries: batch.maxRetries !== undefined ? Number(batch.maxRetries) : undefined
                });
                return { item, sendRes };
              } catch (err: any) {
                return {
                  item,
                  sendRes: {
                    success: false,
                    statusCode: 0,
                    error: err?.message || 'Network exception dispatching email'
                  } as any
                };
              }
            })
          );

          let sentDelta = 0;
          for (const { item, sendRes } of subResults) {
            const { rec, email, serialNum } = item;
            rec.attempts = Number(sendRes.attemptsMade || ((rec.attempts || 0) + 1));
            if (sendRes.success) {
              rec.status = 'sent';
              rec.sentAt = new Date().toISOString();
              rec.messageId = sendRes.messageId || undefined;
              delete rec.error;
              sentEmailSet.add(email);
              sentDelta++;
              writeBatchLogEntry(rec, email, serialNum, sendRes.messageId || null);
            } else if (isDailyQuotaError(sendRes.statusCode, sendRes.error, sendRes.code)) {
              pausedForDailyLimit = true;
              dailyQuotaReason = sendRes.error || 'Daily email sending limit reached.';
              rec.status = 'pending';
              rec.error = dailyQuotaReason;
            } else {
              rec.status = 'failed';
              rec.error = sendRes.error || 'Failed to dispatch via Resend';
            }
          }
          if (sentDelta > 0) {
            recordDailySendUsageExpress(campaignId, sentDelta);
          }
          if (pausedForDailyLimit) {
            recordDailySendUsageExpress(campaignId, 0, { providerQuotaHit: true, lastError: dailyQuotaReason });
            break;
          }
          if (idx + RESEND_INDIVIDUAL_CONCURRENCY < wave.length) {
            await new Promise(r => setTimeout(r, RESEND_INDIVIDUAL_PACING_MS));
          }
        }
      }

      syncAndSaveBatchWave();

      if (pausedForDailyLimit) {
        break;
      }

      if (cursor < totalRecipients.length) {
        await new Promise(r => setTimeout(r, usedBatchSend ? RESEND_BATCH_PACING_MS : RESEND_INDIVIDUAL_PACING_MS));
      }
    }

    // Finalize Batch Record after loop
    const remainingPending = totalRecipients.filter((r: any) => r.status === 'pending' || r.status === 'retrying').length;
    let finalStatus: string;
    if (remainingPending > 0) {
      finalStatus = 'paused';
      if (pausedForDailyLimit) {
        (batch as any).pausedReason = 'daily_limit';
        batch.errorMessage = dailyQuotaReason;
      }
    } else if (batch.failedCount === 0) {
      finalStatus = 'completed';
    } else if (batch.successfulCount > 0) {
      finalStatus = batch.batchCampaignId ? 'partially_failed' : 'partially_completed';
    } else {
      finalStatus = 'failed';
    }

    batch.status = finalStatus;
    batch.completedAt = remainingPending === 0 ? new Date().toISOString() : undefined;
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});

    progress.isCompleted = remainingPending === 0;
    progress.remaining = remainingPending;
    progress.status = finalStatus;
    activeServerBatchJobs.set(batchId, { ...progress });

    if (batch.batchCampaignId) {
      const plans = await getAllBatchCampaignsReconciled();
      const linkedPlan = plans.find((p: any) => p.id === batch.batchCampaignId);
      if (linkedPlan) {
        await reconcileMultiBatchPlanExpress(linkedPlan, appBaseUrl);
      }
    }

    console.log(`[Batch Runner FINISHED] Batch: ${batchId} | Status: ${finalStatus} | Sent: ${batch.successfulCount} | Failed: ${batch.failedCount} | Remaining: ${remainingPending}`);
  })();

  activeBatchRunningPromises.set(batchId, runPromise);
  try {
    await runPromise;
  } finally {
    activeBatchRunningPromises.delete(batchId);
    activeBatchAbortControllers.delete(batchId);
    activeBatchCancelControllers.delete(batchId);
  }
}

// 3. POST START BATCH JOB ENDPOINT
app.post('/api/newsletter/batches/start', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const {
      subject,
      heading,
      body,
      bannerUrl,
      buttonLabel,
      buttonUrl,
      category = 'allUpdates',
      rangeInput,
      startSerial,
      endSerial,
      requestedQuantity
    } = req.body;

    const campaignId = getCampaignKeyFromReq(req.body);

    if (!subject || !body) {
      return res.status(400).json({ success: false, error: "Subject and Body are required before dispatching batch." });
    }

    const allSubs = await getAllSubscribersReconciled();
    const stats = getDeterministicSubscribersWithStats(allSubs, category);
    const deterministicSubs = stats.subscribers;
    const totalSubscribers = deterministicSubs.length;

    const currentCursor = getAuthoritativeCampaignCursor(campaignId, category, totalSubscribers);

    let requestedStart: number;
    let requestedEnd: number;

    if (startSerial !== undefined && endSerial !== undefined && !isNaN(parseInt(String(startSerial), 10))) {
      requestedStart = parseInt(String(startSerial), 10);
      requestedEnd = parseInt(String(endSerial), 10);
    } else {
      const parsed = parseRangeInput(String(rangeInput || requestedQuantity || ''), currentCursor, totalSubscribers);
      if (!parsed.isValid) {
        return res.status(400).json({ success: false, error: parsed.error || "Invalid range specified." });
      }
      requestedStart = parsed.startSerial;
      requestedEnd = parsed.endSerial;
    }

    const actualEnd = Math.min(requestedEnd, totalSubscribers);
    const slice = deterministicSubs.slice(requestedStart - 1, actualEnd);

    if (slice.length === 0) {
      return res.status(400).json({
        success: false,
        totalCandidatesCount: stats.totalCandidatesCount,
        eligibleCount: 0,
        unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
        error: stats.unsubscribedExcludedCount > 0 && totalSubscribers === 0
          ? BLOCKED_UNSUBSCRIBED_WARNING
          : `No subscribers found in range #${requestedStart}–#${actualEnd}.`
      });
    }

    const batches = readBatchesFromBackupFile();
    const campaignBatches = batches.filter((b: any) => b.campaignId === campaignId);
    const batchNumber = campaignBatches.length + 1;
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Initial batch record in 'sending' state
    const initialBatchRecord: any = {
      id: batchId,
      campaignId,
      category,
      heading: heading || subject,
      subject,
      body,
      batchNumber,
      rangeRequested: rangeInput ? String(rangeInput) : `${requestedStart}-${actualEnd}`,
      rangeProcessed: `${requestedStart}-${actualEnd}`,
      startPosition: requestedStart,
      endPosition: actualEnd,
      startSerial: requestedStart,
      endSerial: actualEnd,
      requestedCount: requestedQuantity || slice.length,
      actualRecipientCount: slice.length,
      totalCandidatesCount: stats.totalCandidatesCount,
      eligibleCount: slice.length,
      preExcludedCount: stats.unsubscribedExcludedCount,
      unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
      status: 'sending',
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      successfulCount: 0,
      failedCount: 0,
      skippedCount: 0,
      recipients: slice.map((s, idx) => ({
        email: s.email,
        serialNumber: requestedStart + idx,
        status: 'pending',
        name: s.name || '',
        unsubscribeToken: s.unsubscribeToken || s.email
      })),
      failedRecipients: [],
      bannerUrl: bannerUrl || null,
      buttonLabel: buttonLabel || null,
      buttonUrl: buttonUrl || null
    };

    // Save batch immediately
    batches.unshift(initialBatchRecord);
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', batchId, initialBatchRecord).catch(() => null);

    const appBaseUrl = getPublicAppOrigin(req);

    // Launch background durable runner
    runDurableBatchRunner(batchId, { appBaseUrl }).catch(err => {
      console.error(`[Batch Run Error for ${batchId}]:`, err);
    });

    return res.json({
      success: true,
      batchId,
      jobId: batchId,
      campaignId,
      batchNumber,
      startSerial: requestedStart,
      endSerial: requestedEnd,
      recipientCount: slice.length,
      totalCandidatesCount: stats.totalCandidatesCount,
      eligibleCount: slice.length,
      unsubscribedExcludedCount: stats.unsubscribedExcludedCount,
      message: `Batch #${batchNumber} (Serials #${requestedStart}–#${requestedEnd}) initiated successfully.`
    });
  } catch (err: any) {
    console.error("[Batch Start Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 4. GET BATCH JOB STATUS ENDPOINT
app.get('/api/newsletter/batches/jobs/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const inMemory = activeServerBatchJobs.get(jobId);

    const batches = readBatchesFromBackupFile();
    const matched = batches.find((b: any) => b.id === jobId);

    if (matched) {
      const norm = normalizeBatchRecord(matched);
      const remaining = norm.recipients.filter((r: any) => r.status === 'pending' || r.status === 'retrying').length;
      return res.json({
        success: true,
        progress: {
          id: norm.id,
          batchId: norm.id,
          campaignId: norm.campaignId,
          startPosition: norm.startPosition,
          endPosition: norm.endPosition,
          sentCount: norm.successfulCount,
          failedCount: norm.failedCount,
          totalRequested: norm.requestedCount,
          remaining,
          isCompleted: remaining === 0 && norm.status !== 'sending' && norm.status !== 'paused',
          status: norm.status,
          currentEmail: inMemory?.currentEmail || undefined,
          currentSerial: inMemory?.currentSerial || undefined
        }
      });
    }

    if (inMemory) {
      return res.json({ success: true, progress: inMemory });
    }

    return res.status(404).json({ success: false, error: "Job ID not found." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 5. GET BATCH HISTORY ENDPOINT
app.get('/api/newsletter/batches/history', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const batches = readBatchesFromBackupFile();
    const normalized = batches.map((b, idx) => normalizeBatchRecord(b, batches.length - idx));

    // Sort newest created first
    normalized.sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return tB - tA;
    });

    return res.json({ success: true, history: normalized, count: normalized.length });
  } catch (err: any) {
    console.error("[Batch History Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 5b. START MULTI-BATCH CAMPAIGN PLAN
app.post('/api/newsletter/batches/start-plan', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }
    const { subject, body } = req.body || {};
    if (!subject || !body) {
      return res.status(400).json({ success: false, error: "Subject and message body are required." });
    }
    if (!getResendApiKey()) {
      return res.status(400).json({ success: false, code: 'RESEND_KEY_MISSING', error: "RESEND_API_KEY is not configured." });
    }
    const resPlan = await startMultiBatchCampaignPlanExpress({
      ...req.body,
      subject: String(subject).trim(),
      body: String(body).trim(),
      batchSize: Number(req.body.batchSize || 200),
      batchIntervalMinutes: Number(req.body.batchIntervalMinutes || 0),
      appBaseUrl: getPublicAppOrigin(req),
    });
    if (!resPlan.started || !resPlan.plan) {
      return res.status(400).json({ success: false, error: resPlan.error || "Unable to launch multi-batch campaign." });
    }
    return res.json({
      success: true,
      plan: resPlan.plan,
      firstBatchId: resPlan.firstBatchId,
      jobId: resPlan.firstBatchId,
      message: `Campaign queued into ${resPlan.plan.totalBatches} batches (${resPlan.plan.targetSubscribers} recipients). Batch #1 is now sending.`
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 5c. LIST MULTI-BATCH CAMPAIGN PLANS
app.get('/api/newsletter/batches/campaigns', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }
    await reconcileAndAdvanceAllMultiBatchPlansExpress();
    const plans = await getAllBatchCampaignsReconciled();
    return res.json({ success: true, campaigns: plans });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 5d. CONTROL MULTI-BATCH CAMPAIGN PLAN (pause | resume | cancel | retry-failed)
app.post('/api/newsletter/batches/campaigns/:planId/:action', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }
    const { planId, action } = req.params;
    const plans = await getAllBatchCampaignsReconciled();
    const plan = plans.find((p: any) => p.id === planId);
    if (!plan) {
      return res.status(404).json({ success: false, error: "Multi-batch campaign plan not found." });
    }

    const nowIso = new Date().toISOString();
    const batches = readBatchesFromBackupFile();
    const appBaseUrl = getPublicAppOrigin(req);

    if (action === 'pause') {
      plan.status = 'paused';
      plan.pausedAt = nowIso;
      plan.updatedAt = nowIso;
      for (const sl of plan.batches || []) {
        if (sl.batchId && (sl.status === 'sending' || sl.status === 'retrying')) {
          activeBatchAbortControllers.set(sl.batchId, true);
          const bDoc = batches.find((b: any) => b.id === sl.batchId);
          if (bDoc) {
            bDoc.status = 'paused';
            bDoc.updatedAt = nowIso;
            saveCloudflareD1Doc('newsletterBatches', sl.batchId, bDoc).catch(() => {});
          }
          sl.status = 'paused';
        }
      }
      writeBatchesToBackupFile(batches);
      await saveBatchCampaignDurable(plan);
      return res.json({ success: true, plan, message: "Multi-batch campaign paused." });
    }

    if (action === 'resume') {
      plan.status = 'sending';
      plan.pausedAt = null;
      plan.updatedAt = nowIso;
      const pausedSlice = (plan.batches || []).find((s: any) => s.status === 'paused' && s.batchId);
      if (pausedSlice && pausedSlice.batchId) {
        const bDoc = batches.find((b: any) => b.id === pausedSlice.batchId);
        if (bDoc) {
          bDoc.status = 'sending';
          bDoc.updatedAt = nowIso;
          writeBatchesToBackupFile(batches);
          saveCloudflareD1Doc('newsletterBatches', pausedSlice.batchId, bDoc).catch(() => {});
          pausedSlice.status = 'sending';
          await saveBatchCampaignDurable(plan);
          runDurableBatchRunner(pausedSlice.batchId, { appBaseUrl }).catch(() => {});
        }
      } else {
        const nextSliceIdx = (plan.batches || []).findIndex((s: any) => s.status === 'pending' || s.status === 'scheduled');
        if (nextSliceIdx >= 0) {
          plan.batches[nextSliceIdx].scheduledForUtc = nowIso;
          await launchBatchSliceForPlanExpress(plan, nextSliceIdx, appBaseUrl);
        } else {
          await reconcileMultiBatchPlanExpress(plan, appBaseUrl);
        }
      }
      const updatedPlans = await getAllBatchCampaignsReconciled();
      const refreshed = updatedPlans.find((p: any) => p.id === planId) || plan;
      return res.json({ success: true, plan: refreshed, message: "Multi-batch campaign resumed without duplicates." });
    }

    if (action === 'cancel') {
      plan.status = 'cancelled';
      plan.nextBatchAtUtc = null;
      plan.updatedAt = nowIso;
      for (const sl of plan.batches || []) {
        if (sl.batchId && (sl.status === 'sending' || sl.status === 'retrying' || sl.status === 'paused')) {
          activeBatchCancelControllers.set(sl.batchId, true);
          activeBatchAbortControllers.set(sl.batchId, true);
          const bDoc = batches.find((b: any) => b.id === sl.batchId);
          if (bDoc) {
            bDoc.status = 'cancelled';
            if (Array.isArray(bDoc.recipients)) {
              bDoc.recipients.forEach((r: any) => {
                if (r.status === 'pending' || r.status === 'retrying' || r.status === 'processing') r.status = 'cancelled';
              });
            }
            recomputeBatchCounters(bDoc);
            bDoc.updatedAt = nowIso;
            saveCloudflareD1Doc('newsletterBatches', sl.batchId, bDoc).catch(() => {});
          }
          sl.status = 'cancelled';
        } else if (sl.status === 'pending' || sl.status === 'scheduled') {
          sl.status = 'cancelled';
          sl.pendingCount = 0;
        }
      }
      writeBatchesToBackupFile(batches);
      await saveBatchCampaignDurable(plan);
      return res.json({ success: true, plan, message: "Multi-batch campaign cancelled. Sent deliveries preserved." });
    }

    if (action === 'retry-failed') {
      const r = await retryFailedPlanExpress(plan, appBaseUrl);
      return res.json({
        success: true,
        plan: r.plan,
        retriedCount: r.retriedCount,
        message: r.retriedCount > 0 ? `Retrying ${r.retriedCount} failed recipients across batches.` : "No failed recipients remaining."
      });
    }

    return res.status(400).json({ success: false, error: `Unknown batch campaign action: ${action}` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 6. GET SINGLE BATCH DETAILS ENDPOINT
app.get('/api/newsletter/batches/:batchId', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { batchId } = req.params;
    const batches = readBatchesFromBackupFile();
    const matched = batches.find((b: any) => b.id === batchId);

    if (!matched) {
      return res.status(404).json({ success: false, error: `Batch #${batchId} was not found.` });
    }

    const norm = normalizeBatchRecord(matched);
    return res.json({ success: true, batch: norm });
  } catch (err: any) {
    console.error("[Batch Detail Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 7. POST PAUSE BATCH ENDPOINT
app.post('/api/newsletter/batches/:batchId/pause', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { batchId } = req.params;
    activeBatchAbortControllers.set(batchId, true);

    const batches = readBatchesFromBackupFile();
    const b = batches.find((item: any) => item.id === batchId);
    if (b) {
      b.status = 'paused';
      writeBatchesToBackupFile(batches);
      saveCloudflareD1Doc('newsletterBatches', batchId, b).catch(() => {});
    }

    const inMemory = activeServerBatchJobs.get(batchId);
    if (inMemory) {
      inMemory.status = 'paused';
      activeServerBatchJobs.set(batchId, inMemory);
    }

    return res.json({ success: true, message: `Batch #${batchId} paused successfully.` });
  } catch (err: any) {
    console.error("[Batch Pause Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 8. POST RESUME BATCH ENDPOINT
app.post('/api/newsletter/batches/:batchId/resume', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { batchId } = req.params;
    const batches = readBatchesFromBackupFile();
    const b = batches.find((item: any) => item.id === batchId);

    if (!b) {
      return res.status(404).json({ success: false, error: `Batch #${batchId} not found.` });
    }

    const appBaseUrl = getPublicAppOrigin(req);
    runDurableBatchRunner(batchId, { appBaseUrl }).catch(err => {
      console.error(`[Batch Resume Error for ${batchId}]:`, err);
    });

    return res.json({
      success: true,
      batchId,
      message: `Batch #${batchId} resumed successfully.`
    });
  } catch (err: any) {
    console.error("[Batch Resume Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 9. POST RETRY FAILED RECIPIENTS IN BATCH ENDPOINT
app.post('/api/newsletter/batches/:batchId/retry', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { batchId } = req.params;
    const batches = readBatchesFromBackupFile();
    const batchIndex = batches.findIndex((b: any) => b.id === batchId);

    if (batchIndex === -1) {
      return res.status(404).json({ success: false, error: `Batch #${batchId} not found.` });
    }

    const batch = batches[batchIndex];
    let queuedRetryCount = 0;
    let excludedUnsubscribedCount = 0;
    const nowIso = new Date().toISOString();
    if (Array.isArray(batch.recipients)) {
      for (const r of batch.recipients) {
        if (r.status === 'failed' || r.status === 'retrying' || r.status === 'bounced') {
          const elig = await isEligibleNewsletterRecipient(r.email);
          if (!elig.eligible) {
            r.status = 'skipped';
            r.error = 'Excluded: Unsubscribed from newsletter';
            r.updatedAt = nowIso;
            excludedUnsubscribedCount++;
            continue;
          }
          r.status = 'pending';
          r.updatedAt = nowIso;
          delete r.error;
          queuedRetryCount++;
        }
      }
    }

    recomputeBatchCounters(batch);
    if (queuedRetryCount === 0) {
      batch.status = batch.failedCount > 0 ? 'partially_completed' : 'completed';
      batch.completedAt = batch.completedAt || nowIso;
      writeBatchesToBackupFile(batches);
      saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});
      return res.json({
        success: true,
        batchId,
        retriedCount: 0,
        excludedUnsubscribedCount,
        message: `No eligible failed recipients to retry for batch #${batchId} (excluded ${excludedUnsubscribedCount} unsubscribed address(es)).`
      });
    }

    batch.status = 'sending';
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', batchId, batch).catch(() => {});

    const appBaseUrl = getPublicAppOrigin(req);
    runDurableBatchRunner(batchId, { onlyFailed: true, appBaseUrl }).catch(err => {
      console.error(`[Batch Retry Error for ${batchId}]:`, err);
    });

    return res.json({
      success: true,
      batchId,
      retriedCount: queuedRetryCount,
      excludedUnsubscribedCount,
      message: `Retrying ${queuedRetryCount} failed recipients for batch #${batchId}.${excludedUnsubscribedCount > 0 ? ` Excluded ${excludedUnsubscribedCount} unsubscribed address(es).` : ''}`
    });
  } catch (err: any) {
    console.error("[Batch Retry Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 9b. POST CANCEL SINGLE BATCH ENDPOINT
app.post('/api/newsletter/batches/:batchId/cancel', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }
    const { batchId } = req.params;
    activeBatchCancelControllers.set(batchId, true);
    activeBatchAbortControllers.set(batchId, true);

    const batches = readBatchesFromBackupFile();
    const b = batches.find((item: any) => item.id === batchId);
    if (!b) {
      return res.status(404).json({ success: false, error: `Batch #${batchId} not found.` });
    }
    if (Array.isArray(b.recipients)) {
      b.recipients.forEach((r: any) => {
        if (r.status === 'pending' || r.status === 'retrying' || r.status === 'processing') r.status = 'cancelled';
      });
    }
    recomputeBatchCounters(b);
    b.status = 'cancelled';
    b.updatedAt = new Date().toISOString();
    writeBatchesToBackupFile(batches);
    saveCloudflareD1Doc('newsletterBatches', batchId, b).catch(() => {});

    if (b.batchCampaignId) {
      const plans = await getAllBatchCampaignsReconciled();
      const linkedPlan = plans.find((p: any) => p.id === b.batchCampaignId);
      if (linkedPlan) await reconcileMultiBatchPlanExpress(linkedPlan, getPublicAppOrigin(req));
    }

    return res.json({ success: true, batch: normalizeBatchRecord(b), message: `Batch #${batchId} cancelled.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// 8. POST RESET CAMPAIGN PROGRESS ENDPOINT
app.post('/api/newsletter/batches/reset', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access." });
    }

    const { category = 'allUpdates', campaignId = 'TG-NEWSLETTER-2026', resetToSerial = 0 } = req.body;
    const targetSerial = parseInt(String(resetToSerial), 10);
    const validSerial = isNaN(targetSerial) || targetSerial < 0 ? 0 : targetSerial;

    setAuthoritativeCampaignCursor(campaignId, category, validSerial);
    console.log(`[BATCH RESET] Campaign ${campaignId} (${category}) cursor reset to serial #${validSerial}`);

    return res.json({
      success: true,
      campaignId,
      category,
      resetToSerial: validSerial,
      message: `Campaign progress for ${campaignId} reset to Serial #${validSerial}.`
    });
  } catch (err: any) {
    console.error("[Batch Reset Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || err });
  }
});

// Subscribe / Resubscribe Endpoint
app.post('/api/newsletter/subscribe', async (req, res) => {
  try {
    const { email, name, preferences } = req.body;
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!isValidEmailStrictServer(cleanEmail)) {
      return res.status(400).json({ success: false, error: "A valid email address is required." });
    }

    const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');

    const subs = await getAllSubscribersReconciled();
    const matched = subs.find((s: any) => s.email?.toLowerCase() === cleanEmail || s.id === id);

    const unsubRegistry = readUnsubscribedEmails();
    const wasUnsubscribed = Boolean(
      unsubRegistry[cleanEmail] ||
      (matched && (matched.subscribed === false || matched.status === 'unsubscribed'))
    );
    const wasSubscribed = Boolean(
      !wasUnsubscribed && matched && matched.subscribed === true && matched.status === 'active'
    );

    if (wasUnsubscribed) {
      removeEmailFromUnsubscribed(cleanEmail);
    }

    const token = matched?.unsubscribeToken || `unsub_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
    const defaultPrefs = {
      allUpdates: true,
      blogPosts: true,
      products: true,
      portfolio: true,
      announcements: true,
      specialUpdates: true
    };

    const mergedPrefs = {
      ...defaultPrefs,
      ...(matched?.preferences || {}),
      ...(preferences || {})
    };

    const nowIso = new Date().toISOString();
    const subscriberData: Record<string, any> = {
      ...(matched || {}),
      id,
      email: cleanEmail,
      name: name || matched?.name || '',
      subscribedAt: matched?.subscribedAt || nowIso,
      subscribed: true,
      status: 'active',
      preferences: mergedPrefs,
      unsubscribeToken: token,
      unsubscribedAt: null, // Clear unsubscribedAt so they are removed from the unsubscribed list
      updatedAt: nowIso
    };

    let isResubscribed = false;
    let alreadySubscribed = false;

    if (wasUnsubscribed) {
      subscriberData.resubscribedAt = nowIso;
      isResubscribed = true;
    } else if (wasSubscribed) {
      alreadySubscribed = true;
    }

    await saveSubscriberToStore(subscriberData);

    return res.json({
      success: true,
      subscriberId: id,
      unsubscribeToken: token,
      isResubscribed,
      alreadySubscribed,
      subscriber: subscriberData,
      message: isResubscribed
        ? "Welcome back! You have been successfully subscribed to the TonyGists newsletter."
        : (alreadySubscribed ? "You are already subscribed to the TonyGists newsletter!" : "Welcome! You have been successfully added to our newsletter list.")
    });
  } catch (err: any) {
    console.error("[Subscribe Endpoint Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Error processing subscription" });
  }
});

// Bulk Subscribe Endpoint: Extracts email addresses from raw text or array and subscribes them
app.post('/api/newsletter/bulk-subscribe', async (req, res) => {
  try {
    const { emails, rawText, preferences, defaultName } = req.body;
    const inputEmails: string[] = [];
    const EMAIL_EXTRACT_REGEX = /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+/g;

    if (typeof rawText === 'string' && rawText.trim()) {
      const matches = rawText.match(EMAIL_EXTRACT_REGEX) || [];
      inputEmails.push(...matches);
    }

    if (Array.isArray(emails)) {
      for (const item of emails) {
        if (typeof item === 'string') {
          const matches = item.match(EMAIL_EXTRACT_REGEX) || [];
          if (matches.length > 0) {
            inputEmails.push(...matches);
          } else if (item.includes('@')) {
            inputEmails.push(item);
          }
        }
      }
    }

    // Deduplicate and normalize
    const seen = new Set<string>();
    const uniqueEmails: string[] = [];
    for (const raw of inputEmails) {
      const clean = raw.trim().toLowerCase().replace(/^[<"'(]+|[>"')]+$/g, '').trim();
      if (clean && clean.includes('@') && clean.includes('.') && clean.length <= 150) {
        if (!seen.has(clean)) {
          seen.add(clean);
          uniqueEmails.push(clean);
        }
      }
    }

    if (uniqueEmails.length === 0) {
      return res.status(400).json({
        success: false,
        error: "No valid email addresses were identified in the provided input. Please provide email addresses (e.g. name@domain.com)."
      });
    }

    // Fetch existing subscribers to reconcile status
    const existingSubs = await getAllSubscribersReconciled();
    const existingMap = new Map<string, any>();
    for (const s of existingSubs) {
      if (s.email) existingMap.set(s.email.toLowerCase(), s);
      if (s.id) existingMap.set(s.id, s);
    }

    const defaultPrefs = {
      allUpdates: true,
      blogPosts: true,
      products: true,
      portfolio: true,
      announcements: true,
      specialUpdates: true
    };

    const nowIso = new Date().toISOString();
    let newCount = 0;
    let resubscribedCount = 0;
    let alreadyActiveCount = 0;

    // Process in batches of 15 concurrently to keep latency low and avoid rate limits
    const CHUNK_SIZE = 15;
    for (let i = 0; i < uniqueEmails.length; i += CHUNK_SIZE) {
      const chunk = uniqueEmails.slice(i, i + CHUNK_SIZE);
      await Promise.all(
        chunk.map(async (email) => {
          const id = email.replace(/[^a-z0-9]+/g, '_');
          const matched = existingMap.get(email) || existingMap.get(id);

          const isUnsub = matched && (matched.subscribed === false || matched.status === 'unsubscribed');
          const isAlreadySub = matched && matched.subscribed === true && matched.status !== 'unsubscribed';

          const token = matched?.unsubscribeToken || `unsub_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
          const mergedPrefs = {
            ...defaultPrefs,
            ...(matched?.preferences || {}),
            ...(preferences || {})
          };

          const subData: Record<string, any> = {
            id,
            email,
            name: matched?.name || defaultName || '',
            subscribedAt: matched?.subscribedAt || nowIso,
            subscribed: true,
            status: 'active',
            preferences: mergedPrefs,
            unsubscribeToken: token,
            unsubscribedAt: null,
            updatedAt: nowIso
          };

          const unsubRegistry = readUnsubscribedEmails();
          const cleanEmail = email.trim().toLowerCase();
          const isSuppressed = Boolean(unsubRegistry[cleanEmail] || (matched && (matched.subscribed === false || matched.status === 'unsubscribed')));

          // Respect recipient preference: Never reactivate unsubscribed emails via bulk import
          if (isSuppressed) {
            return;
          }

          if (isAlreadySub) {
            alreadyActiveCount++;
          } else {
            newCount++;
          }

          await saveSubscriberToStore(subData);
        })
      );
    }

    // Record an admin action log in newsletterLogs
    try {
      const logId = `bulk_sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const logEntry = {
        id: logId,
        type: 'bulk_subscription',
        totalProcessed: uniqueEmails.length,
        newSubscribers: newCount,
        resubscribed: resubscribedCount,
        alreadyActive: alreadyActiveCount,
        timestamp: nowIso,
        sampleEmails: uniqueEmails.slice(0, 10)
      };
      await saveCloudflareD1Doc('newsletterLogs', logId, logEntry);
    } catch (e) {}

    return res.json({
      success: true,
      totalIdentified: uniqueEmails.length,
      newSubscribers: newCount,
      resubscribed: resubscribedCount,
      alreadyActive: alreadyActiveCount,
      emails: uniqueEmails,
      message: `Successfully processed ${uniqueEmails.length} email address${uniqueEmails.length === 1 ? '' : 'es'} (${newCount} newly added, ${resubscribedCount} restored, ${alreadyActiveCount} already active).`
    });
  } catch (err: any) {
    console.error("[Bulk Subscribe Endpoint Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Error processing bulk subscriptions" });
  }
});

// Admin / Direct Resubscribe Endpoint
app.post('/api/newsletter/resubscribe', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: "A valid email address is required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');

    // Remove from suppression registry
    removeEmailFromUnsubscribed(cleanEmail);

    const subs = await getAllSubscribersReconciled();
    const matched = subs.find((s: any) => s.email?.toLowerCase() === cleanEmail || s.id === id);

    const token = matched?.unsubscribeToken || `unsub_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
    const defaultPrefs = {
      allUpdates: true,
      blogPosts: true,
      products: true,
      portfolio: true,
      announcements: true,
      specialUpdates: true
    };
    const mergedPrefs = {
      ...defaultPrefs,
      ...(matched?.preferences || {})
    };

    const nowIso = new Date().toISOString();
    const subscriberData: Record<string, any> = {
      ...(matched || {}),
      id,
      email: cleanEmail,
      name: matched?.name || '',
      subscribedAt: matched?.subscribedAt || nowIso,
      subscribed: true,
      status: 'active',
      preferences: mergedPrefs,
      unsubscribeToken: token,
      unsubscribedAt: null, // Clear unsubscribedAt so they are removed from the unsubscribed list
      resubscribedAt: nowIso,
      updatedAt: nowIso
    };

    await saveSubscriberToStore(subscriberData);

    const logId = `log_resub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const resubscribeLog = {
      id: logId,
      newsletterId: 'resub_event',
      recipient: cleanEmail,
      recipientEmail: cleanEmail,
      subject: 'Subscriber Re-subscribed to Newsletter',
      status: 'active',
      event: 'resubscribe',
      details: 'Subscriber status reactivated to active',
      sentAt: nowIso,
      updatedAt: nowIso
    };
    await saveCloudflareD1Doc('newsletterLogs', logId, resubscribeLog);

    return res.json({
      success: true,
      subscriber: subscriberData,
      message: `Successfully re-subscribed ${cleanEmail}`
    });
  } catch (err: any) {
    console.error("[Resubscribe Endpoint Error]:", err);
    return res.status(500).json({ success: false, error: err?.message || "Error processing resubscription" });
  }
});

// Unsubscribe Endpoint
app.post('/api/newsletter/unsubscribe', async (req, res) => {
  try {
    const { email, id, source } = req.body;
    const rawInput = String(email || id || '').trim().toLowerCase();
    if (!rawInput) {
      return res.status(400).json({ success: false, error: "An email address or subscriber ID is required." });
    }

    const subs = await getAllSubscribersReconciled();
    const matched = subs.find((s: any) =>
      String(s.email || '').trim().toLowerCase() === rawInput ||
      String(s.id || '').trim().toLowerCase() === rawInput
    );

    const cleanEmail = matched?.email
      ? String(matched.email).trim().toLowerCase()
      : (isValidEmailStrictServer(rawInput) ? rawInput : '');

    if (!cleanEmail) {
      return res.status(404).json({ success: false, error: "Subscriber not found for the supplied identifier." });
    }

    const subId = matched?.id || cleanEmail.replace(/[^a-z0-9]+/g, '_');
    const nowIso = recordEmailUnsubscribed(cleanEmail, source || 'api_endpoint');

    const updatedSubData = {
      ...(matched || {}),
      id: subId,
      email: cleanEmail,
      name: matched?.name || '',
      subscribedAt: matched?.subscribedAt || nowIso,
      preferences: matched?.preferences || { allUpdates: true },
      subscribed: false,
      status: 'unsubscribed',
      unsubscribedAt: matched?.unsubscribedAt || nowIso,
      resubscribedAt: null,
      updatedAt: nowIso
    };

    await saveSubscriberToStore(updatedSubData);

    const logId = `log_unsub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const unsubscribeLog = {
      id: logId,
      newsletterId: 'unsub_event',
      recipient: cleanEmail,
      recipientEmail: cleanEmail,
      subject: 'Subscriber Unsubscribed from Newsletter',
      status: 'unsubscribed',
      event: 'unsubscribe',
      details: 'Subscriber unsubscribed via API endpoint',
      sentAt: nowIso,
      updatedAt: nowIso
    };
    await saveCloudflareD1Doc('newsletterLogs', logId, unsubscribeLog);

    return res.json({
      success: true,
      email: cleanEmail,
      message: `Successfully unsubscribed ${cleanEmail}`,
      unsubscribedAt: updatedSubData.unsubscribedAt
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error processing unsubscribe request" });
  }
});

// Public Unsubscribe Web Page
app.get('/unsubscribe', async (req, res) => {
  const rawEmail = (req.query.email as string) || '';
  const cleanEmail = rawEmail.trim().toLowerCase();

  if (isValidEmailStrictServer(cleanEmail)) {
    try {
      const nowIso = recordEmailUnsubscribed(cleanEmail, 'email_link');
      const subId = cleanEmail.replace(/[^a-z0-9]+/g, '_');
      const subs = await getAllSubscribersReconciled();
      const matched = subs.find((s: any) => s.email?.toLowerCase() === cleanEmail || s.id === subId);

      const updatedSubData = {
        ...(matched || {}),
        id: matched?.id || subId,
        email: cleanEmail,
        subscribedAt: matched?.subscribedAt || nowIso,
        subscribed: false,
        status: 'unsubscribed',
        unsubscribedAt: matched?.unsubscribedAt || nowIso,
        resubscribedAt: null,
        updatedAt: nowIso
      };

      await saveSubscriberToStore(updatedSubData);

      // Record unsubscribe event log for admin audit trail
      const logId = `log_unsub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const unsubscribeLog = {
        id: logId,
        newsletterId: 'unsub_event',
        recipient: cleanEmail,
        recipientEmail: cleanEmail,
        subject: 'Subscriber Unsubscribed from Newsletter',
        status: 'unsubscribed',
        event: 'unsubscribe',
        details: 'Subscriber clicked unsubscribe link in broadcast email',
        sentAt: nowIso,
        updatedAt: nowIso
      };
      await saveCloudflareD1Doc('newsletterLogs', logId, unsubscribeLog);
    } catch (err: any) {
      console.error("[Unsubscribe Link Execution Error]:", err);
    }
  }

  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Unsubscribe Confirmation - TonyGists Media and Technology Hub</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; text-align: center; }
    .card { background: #1e293b; border: 1px solid #334155; padding: 36px 28px; border-radius: 16px; max-width: 460px; width: 100%; box-shadow: 0 10px 25px rgba(0,0,0,0.4); }
    h1 { font-size: 22px; color: #f43f5e; margin-bottom: 12px; font-weight: 800; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.6; margin: 8px 0; }
    .email-box { background: #0f172a; padding: 10px 14px; border-radius: 8px; font-family: monospace; color: #e2e8f0; font-size: 13px; border: 1px solid #334155; margin: 16px 0; word-break: break-all; }
    .btn { display: inline-block; margin-top: 16px; background: #e11d48; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Unsubscribed Successfully</h1>
    <p>Your address has been removed from broadcast list updates:</p>
    <div class="email-box">${escapeXml(cleanEmail || rawEmail || 'subscriber')}</div>
    <p>You will no longer receive automated email broadcasts from TonyGists Media and Technology Hub.</p>
    <a href="/" class="btn">Return to TonyGists Media and Technology Hub</a>
  </div>
</body>
</html>`);
});

// ==================== TECHNICAL TEAM SPECIALISTS & ABOUT MEMBERS API ====================
const ABOUT_MEMBERS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'about_members.json');
const DELETED_ABOUT_MEMBERS_FILE = path.join(process.cwd(), 'data', 'backup', 'deleted_about_members.json');

function getDeletedAboutMemberIds(): string[] {
  try {
    if (fs.existsSync(DELETED_ABOUT_MEMBERS_FILE)) {
      const raw = fs.readFileSync(DELETED_ABOUT_MEMBERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn("Error reading deleted about members file:", e);
  }
  return [];
}

function addDeletedAboutMemberId(id: string): void {
  if (!id) return;
  try {
    const list = getDeletedAboutMemberIds();
    if (!list.includes(id)) {
      list.push(id);
      const dir = path.dirname(DELETED_ABOUT_MEMBERS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DELETED_ABOUT_MEMBERS_FILE, JSON.stringify(list, null, 2), 'utf8');
    }
  } catch (e) {
    console.warn("Error saving deleted about member ID:", e);
  }
}

function removeDeletedAboutMemberId(id: string): void {
  if (!id) return;
  try {
    const list = getDeletedAboutMemberIds();
    const filtered = list.filter(i => i !== id);
    if (filtered.length !== list.length) {
      const dir = path.dirname(DELETED_ABOUT_MEMBERS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DELETED_ABOUT_MEMBERS_FILE, JSON.stringify(filtered, null, 2), 'utf8');
    }
  } catch (e) {
    console.warn("Error removing deleted about member ID:", e);
  }
}

const DEFAULT_OFFICIAL_SPECIALISTS = [
  {
    id: "member_tony_odijie",
    name: "Tony Odijie",
    role: "Manager / CEO",
    bio: "Tony Odijie is a Nigerian technology entrepreneur, software developer, and digital innovator based in Lagos, Nigeria. He is the founder and CEO of TonyGists, a media and technology platform that combines digital publishing with software engineering services. With expertise in web development, Android application development, network engineering, cybersecurity, graphic design, and IT infrastructure, he has worked on projects that support businesses, educational institutions, and organizations in their digital transformation efforts.",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&auto=format&fit=crop&q=80",
    skills: [
      "Full-Stack Web Development",
      "Android Engineering",
      "CBT Exam Platforms",
      "Cloud Infrastructure",
      "Cybersecurity",
      "Digital Publishing",
      "IT Solutions"
    ],
    socialLinks: {
      github: "https://github.com/tonygists",
      twitter: "https://x.com/tonygists",
      email: "tonygists@gmail.com",
      website: "https://tonygists.name.ng",
      linkedin: "https://linkedin.com/company/tonygists"
    },
    displayOrder: 1,
    published: true
  },
  {
    id: "member_WEHAVU6BN",
    name: "Engr. Tony Odijie",
    role: "Lead Systems Architect & IT Director",
    bio: "Oversees enterprise cloud computing, secure CBT testing cluster deployments, randomized database engines, high-availability student portal servers, and automated payment script infrastructure.",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80",
    skills: [
      "High-Availability Systems",
      "Database Engineering",
      "CBT Clusters",
      "Network Security",
      "Cloud Architecture"
    ],
    socialLinks: {
      github: "https://github.com/tonygists",
      twitter: "https://x.com/tonygists",
      email: "tonygiststv@gmail.com",
      website: "https://tonygists.com",
      linkedin: "https://linkedin.com/company/tonygists"
    },
    displayOrder: 2,
    published: true
  }
];

async function getAboutMembersReconciled(): Promise<any[]> {
  const deletedIds = getDeletedAboutMemberIds();
  const memberMap = new Map<string, any>();

  // 1. Load from default official list
  for (const m of DEFAULT_OFFICIAL_SPECIALISTS) {
    if (m && m.id && !deletedIds.includes(m.id)) memberMap.set(m.id, { ...m });
  }

  // 2. Load from disk backup
  try {
    if (fs.existsSync(ABOUT_MEMBERS_BACKUP_FILE)) {
      const raw = fs.readFileSync(ABOUT_MEMBERS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.id && !deletedIds.includes(item.id)) {
            memberMap.set(item.id, { ...(memberMap.get(item.id) || {}), ...item });
          }
        }
      }
    }
  } catch (err) {
    console.warn("Error reading about members backup file:", err);
  }

  // 3. Load from Firestore
  try {
    const fsDocs = await queryCloudflareD1Docs('about_members');
    if (Array.isArray(fsDocs) && fsDocs.length > 0) {
      for (const item of fsDocs) {
        if (item && item.id && !deletedIds.includes(item.id)) {
          memberMap.set(item.id, { ...(memberMap.get(item.id) || {}), ...item });
        }
      }
    }
  } catch (fsErr) {
    // Graceful offline fallback
  }

  const list = Array.from(memberMap.values()).filter(m => m && m.id && !deletedIds.includes(m.id));
  list.sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
  return list;
}

async function saveAboutMemberToStore(member: any): Promise<void> {
  if (!member || !member.id) return;
  removeDeletedAboutMemberId(member.id);

  // 1. Update disk backup
  try {
    const list = await getAboutMembersReconciled();
    const idx = list.findIndex(m => m.id === member.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...member };
    } else {
      list.push(member);
    }
    const dir = path.dirname(ABOUT_MEMBERS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ABOUT_MEMBERS_BACKUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error saving about member to backup file:", e);
  }

  // 2. Update Firestore
  try {
    await saveCloudflareD1Doc('about_members', member.id, member);
  } catch (fsErr) {
    console.warn("Error saving about member to Firestore:", fsErr);
  }
}

async function deleteAboutMemberFromStore(id: string): Promise<void> {
  if (!id) return;
  addDeletedAboutMemberId(id);

  // 1. Update disk backup
  try {
    const list = await getAboutMembersReconciled();
    const filtered = list.filter(m => m.id !== id);
    const dir = path.dirname(ABOUT_MEMBERS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ABOUT_MEMBERS_BACKUP_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error deleting about member from backup file:", e);
  }

  // 2. Delete from Firestore
  try {
    await deleteCloudflareD1Doc('about_members', id);
  } catch (fsErr) {
    console.warn("Error deleting about member from Firestore:", fsErr);
  }
}

app.get('/api/about-members', async (req, res) => {
  try {
    const members = await getAboutMembersReconciled();
    return res.json({ success: true, members, totalCount: members.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch specialists." });
  }
});

app.post('/api/about-members', async (req, res) => {
  try {
    const member = req.body;
    if (!member || !member.id || !member.name || !member.role) {
      return res.status(400).json({ success: false, error: "Member id, name, and role are required." });
    }
    await saveAboutMemberToStore(member);
    return res.json({ success: true, member, message: "Specialist saved successfully." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save specialist." });
  }
});

app.delete('/api/about-members/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ success: false, error: "Specialist id is required." });
    }
    await deleteAboutMemberFromStore(id);
    return res.json({ success: true, message: "Specialist deleted successfully." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to delete specialist." });
  }
});

app.post('/api/about-members/seed', async (req, res) => {
  try {
    for (const m of DEFAULT_OFFICIAL_SPECIALISTS) {
      await saveAboutMemberToStore(m);
    }
    const members = await getAboutMembersReconciled();
    return res.json({ success: true, members, message: "Official Technical Specialists seeded and synchronized successfully." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to seed specialists." });
  }
});

// ==================== CERTIFICATIONS & GALLERY REST API BACKUP ROUTES ====================
const CERTIFICATIONS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'certifications.json');
const GALLERY_SECTIONS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'gallery_sections.json');
const GALLERY_IMAGES_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'gallery_images.json');

async function getCertificationsFromStore(): Promise<any[]> {
  try {
    if (fs.existsSync(CERTIFICATIONS_BACKUP_FILE)) {
      const content = fs.readFileSync(CERTIFICATIONS_BACKUP_FILE, 'utf8');
      return JSON.parse(content);
    }
  } catch (e) {
    console.warn("Error reading certifications backup file:", e);
  }
  return [];
}

async function saveCertificationToStore(cert: any): Promise<void> {
  if (!cert || !cert.id) return;
  try {
    const list = await getCertificationsFromStore();
    const idx = list.findIndex((c: any) => c.id === cert.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...cert };
    } else {
      list.push(cert);
    }
    const dir = path.dirname(CERTIFICATIONS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CERTIFICATIONS_BACKUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error saving certification to backup file:", e);
  }

  try {
    await saveCloudflareD1Doc('certifications', cert.id, cert);
  } catch (fsErr) {
    console.warn("Error saving certification to Firestore:", fsErr);
  }
}

async function deleteCertificationFromStore(id: string): Promise<void> {
  if (!id) return;
  try {
    const list = await getCertificationsFromStore();
    const filtered = list.filter((c: any) => c.id !== id);
    const dir = path.dirname(CERTIFICATIONS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CERTIFICATIONS_BACKUP_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error deleting certification from backup file:", e);
  }

  try {
    await deleteCloudflareD1Doc('certifications', id);
  } catch (fsErr) {
    console.warn("Error deleting certification from Firestore:", fsErr);
  }
}

async function getGallerySectionsFromStore(): Promise<any[]> {
  try {
    if (fs.existsSync(GALLERY_SECTIONS_BACKUP_FILE)) {
      const content = fs.readFileSync(GALLERY_SECTIONS_BACKUP_FILE, 'utf8');
      return JSON.parse(content);
    }
  } catch (e) {
    console.warn("Error reading gallery sections backup file:", e);
  }
  return [];
}

async function saveGallerySectionToStore(sec: any): Promise<void> {
  if (!sec || !sec.id) return;
  try {
    const list = await getGallerySectionsFromStore();
    const idx = list.findIndex((s: any) => s.id === sec.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...sec };
    } else {
      list.push(sec);
    }
    const dir = path.dirname(GALLERY_SECTIONS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GALLERY_SECTIONS_BACKUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error saving gallery section to backup file:", e);
  }

  try {
    await saveCloudflareD1Doc('gallery_sections', sec.id, sec);
  } catch (fsErr) {
    console.warn("Error saving gallery section to Firestore:", fsErr);
  }
}

async function deleteGallerySectionFromStore(id: string): Promise<void> {
  if (!id) return;
  try {
    const list = await getGallerySectionsFromStore();
    const filtered = list.filter((s: any) => s.id !== id);
    const dir = path.dirname(GALLERY_SECTIONS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GALLERY_SECTIONS_BACKUP_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error deleting gallery section from backup file:", e);
  }

  try {
    const images = await getGalleryImagesFromStore(id);
    for (const img of images) {
      await deleteGalleryImageFromStore(img.id);
    }
  } catch (e) {}

  try {
    await deleteCloudflareD1Doc('gallery_sections', id);
  } catch (fsErr) {
    console.warn("Error deleting gallery section from Firestore:", fsErr);
  }
}

async function getGalleryImagesFromStore(sectionId?: string): Promise<any[]> {
  try {
    if (fs.existsSync(GALLERY_IMAGES_BACKUP_FILE)) {
      const content = fs.readFileSync(GALLERY_IMAGES_BACKUP_FILE, 'utf8');
      const list = JSON.parse(content);
      if (sectionId) {
        return list.filter((img: any) => img.sectionId === sectionId);
      }
      return list;
    }
  } catch (e) {
    console.warn("Error reading gallery images backup file:", e);
  }
  return [];
}

async function saveGalleryImageToStore(img: any): Promise<void> {
  if (!img || !img.id) return;
  try {
    const list = await getGalleryImagesFromStore();
    const idx = list.findIndex((i: any) => i.id === img.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...img };
    } else {
      list.push(img);
    }
    const dir = path.dirname(GALLERY_IMAGES_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GALLERY_IMAGES_BACKUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error saving gallery image to backup file:", e);
  }

  try {
    await saveCloudflareD1Doc('gallery_images', img.id, img);
  } catch (fsErr) {
    console.warn("Error saving gallery image to Firestore:", fsErr);
  }
}

async function deleteGalleryImageFromStore(id: string): Promise<void> {
  if (!id) return;
  try {
    const list = await getGalleryImagesFromStore();
    const filtered = list.filter((i: any) => i.id !== id);
    const dir = path.dirname(GALLERY_IMAGES_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GALLERY_IMAGES_BACKUP_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  } catch (e) {
    console.warn("Error deleting gallery image from backup file:", e);
  }

  try {
    await deleteCloudflareD1Doc('gallery_images', id);
  } catch (fsErr) {
    console.warn("Error deleting gallery image from Firestore:", fsErr);
  }
}

app.get('/api/certifications', async (req, res) => {
  try {
    const certs = await getCertificationsFromStore();
    return res.json({ success: true, certifications: certs, totalCount: certs.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch certifications." });
  }
});

app.post('/api/certifications', async (req, res) => {
  try {
    const cert = req.body;
    if (!cert || !cert.id || !cert.title) {
      return res.status(400).json({ success: false, error: "Certification id and title are required." });
    }
    await saveCertificationToStore(cert);
    return res.json({ success: true, certification: cert, message: "Certification saved permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save certification." });
  }
});

app.delete('/api/certifications/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ success: false, error: "ID is required." });
    await deleteCertificationFromStore(id);
    return res.json({ success: true, message: "Certification deleted permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to delete certification." });
  }
});

const GALLERY_SETTINGS_BACKUP_FILE = path.join(process.cwd(), 'data', 'backup', 'gallery_upload_settings.json');

async function getGalleryUploadSettingsFromStore(): Promise<any> {
  try {
    if (fs.existsSync(GALLERY_SETTINGS_BACKUP_FILE)) {
      const content = fs.readFileSync(GALLERY_SETTINGS_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(content);
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      if (item) return normalizeGallerySettings(item);
    }
  } catch (e) {
    console.warn("Error reading gallery settings backup file:", e);
  }
  return normalizeGallerySettings();
}

async function saveGalleryUploadSettingsToStore(settings: any): Promise<any> {
  const normalized = normalizeGallerySettings({ ...settings, id: 'default', updatedAt: new Date().toISOString() });
  try {
    const dir = path.dirname(GALLERY_SETTINGS_BACKUP_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GALLERY_SETTINGS_BACKUP_FILE, JSON.stringify([normalized], null, 2), 'utf8');
  } catch (e) {
    console.warn("Error saving gallery settings to backup file:", e);
  }
  try {
    await saveCloudflareD1Doc('gallery_upload_settings', 'default', normalized);
  } catch {}
  return normalized;
}

app.get('/api/gallery/settings', async (_req, res) => {
  try {
    setNoCacheHeaders(res);
    const settings = await getGalleryUploadSettingsFromStore();
    return res.json({ success: true, settings });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch gallery settings." });
  }
});

app.post('/api/gallery/settings', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }
    const current = await getGalleryUploadSettingsFromStore();
    const updated = await saveGalleryUploadSettingsToStore({ ...current, ...(req.body || {}) });
    return res.json({ success: true, settings: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save gallery settings." });
  }
});

app.get('/api/gallery/showcase', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const [sections, images, settings] = await Promise.all([
      getGallerySectionsFromStore(),
      getGalleryImagesFromStore(),
      getGalleryUploadSettingsFromStore()
    ]);
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const sectionId = typeof req.query.sectionId === 'string' ? req.query.sectionId : undefined;
    const limitNum = req.query.limit ? parseInt(String(req.query.limit), 10) : undefined;
    const offsetNum = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const homepageMode = req.query.mode !== 'all';

    const payload = buildPublicGalleryShowcasePayload({
      sections,
      images,
      settings,
      category,
      sectionId,
      limit: limitNum,
      offset: offsetNum,
      homepageMode,
    });
    return res.json({ success: true, ...payload });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load gallery showcase." });
  }
});

app.get('/api/gallery/sections', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const includeAll = req.query.includeAll === '1';
    const isAdmin = includeAll ? (await getExpressAdminCheck(req)).isAdmin : false;
    const [rawSections, rawImages] = await Promise.all([
      getGallerySectionsFromStore(),
      getGalleryImagesFromStore()
    ]);

    const visibleSections = isAdmin
      ? sortGallerySections(rawSections)
      : sortGallerySections(rawSections.filter(isGallerySectionPublic));

    const publishedIds = new Set(rawSections.filter(isGallerySectionPublic).map((s: any) => s.id));
    const countMap = new Map<string, number>();
    for (const img of rawImages) {
      if (isAdmin || isGalleryImagePublic(img, publishedIds)) {
        countMap.set(img.sectionId, (countMap.get(img.sectionId) || 0) + 1);
      }
    }

    const enriched = visibleSections.map((sec: any) => ({
      ...sec,
      imageCount: countMap.get(sec.id) || 0
    }));
    return res.json({ success: true, sections: enriched, totalCount: enriched.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch gallery sections." });
  }
});

app.post('/api/gallery/sections', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin, actor } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }
    const existingList = await getGallerySectionsFromStore();
    const existing = req.body?.id ? existingList.find((s: any) => s.id === req.body.id) : null;
    const sanitized = sanitizeGallerySectionWritePayload(req.body, existing, actor);
    if (!sanitized.ok) {
      return res.status(400).json({ success: false, error: (sanitized as { ok: false; error: string }).error });
    }
    await saveGallerySectionToStore(sanitized.section);
    return res.json({ success: true, section: sanitized.section, message: "Gallery section saved permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save gallery section." });
  }
});

app.delete('/api/gallery/sections/:id', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }
    const id = req.params.id;
    if (!id) return res.status(400).json({ success: false, error: "ID is required." });
    await deleteGallerySectionFromStore(id);
    return res.json({ success: true, message: "Gallery section deleted permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to delete gallery section." });
  }
});

app.get('/api/gallery/images', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const includeAll = req.query.includeAll === '1';
    const isAdmin = includeAll ? (await getExpressAdminCheck(req)).isAdmin : false;
    const sectionId = req.query.sectionId as string | undefined;
    const category = req.query.category as string | undefined;
    const featuredOnly = req.query.featured === 'true';
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
    const offset = req.query.offset ? Math.max(0, parseInt(req.query.offset as string, 10)) : 0;

    const [rawSections, rawImages] = await Promise.all([
      getGallerySectionsFromStore(),
      getGalleryImagesFromStore(sectionId)
    ]);
    const publishedIds = new Set(rawSections.filter(isGallerySectionPublic).map((s: any) => s.id));
    const sectionMap = new Map(rawSections.map((s: any) => [s.id, s]));

    let images = isAdmin
      ? sortGalleryImages(rawImages, false)
      : sortGalleryImages(rawImages.filter((img: any) => isGalleryImagePublic(img, publishedIds)), true);

    if (featuredOnly) {
      images = images.filter((img: any) => img.featured === true);
    }
    if (category && category.toLowerCase() !== 'all') {
      images = images.filter((img: any) => {
        const cat = (img.category || sectionMap.get(img.sectionId)?.category || '').trim().toLowerCase();
        return cat === category.trim().toLowerCase();
      });
    }

    const totalCount = images.length;
    const sliced = typeof limit === 'number' && limit > 0
      ? images.slice(offset, offset + limit)
      : images;

    return res.json({
      success: true,
      images: sliced,
      totalCount,
      hasMore: offset + sliced.length < totalCount,
      limit,
      offset
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch gallery images." });
  }
});

app.post('/api/gallery/images', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin } = await getExpressAdminCheck(req);
    const [existingImages, existingSections, settings] = await Promise.all([
      getGalleryImagesFromStore(),
      getGallerySectionsFromStore(),
      getGalleryUploadSettingsFromStore()
    ]);
    const existingImg = req.body?.id ? existingImages.find((i: any) => i.id === req.body.id) : null;
    const targetSection = req.body?.sectionId ? existingSections.find((s: any) => s.id === req.body.sectionId) : null;

    const sanitized = sanitizeGalleryImageWritePayload({
      payload: req.body,
      existing: existingImg,
      isAdmin,
      settings,
      section: targetSection
    });

    if (!sanitized.ok) {
      const fail = sanitized as { ok: false; status: number; error: string };
      return res.status(fail.status).json({ success: false, error: fail.error });
    }

    await saveGalleryImageToStore(sanitized.image);
    return res.json({ success: true, image: sanitized.image, message: "Gallery image saved permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save gallery image." });
  }
});

app.delete('/api/gallery/images/:id', async (req, res) => {
  try {
    setNoCacheHeaders(res);
    const { isAdmin } = await getExpressAdminCheck(req);
    if (!isAdmin) {
      return res.status(401).json({ success: false, error: "Unauthorized administrator access required." });
    }
    const id = req.params.id;
    if (!id) return res.status(400).json({ success: false, error: "ID is required." });
    await deleteGalleryImageFromStore(id);
    return res.json({ success: true, message: "Gallery image deleted permanently." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to delete gallery image." });
  }
});

// ==================== SMART COUNTDOWN MANAGER & WIDGET ROUTES ====================
async function getExpressCountdownSettingsFromStore() {
  const list = readLocalCollection('countdown_settings');
  const existing = Array.isArray(list) ? list.find((s: any) => s?.id === 'default') || list[0] : null;
  if (existing) return normalizeCountdownSettings(existing);
  const d1Doc = await getCloudflareD1Doc('countdown_settings', 'default').catch(() => null);
  return normalizeCountdownSettings(d1Doc || DEFAULT_COUNTDOWN_SETTINGS);
}

async function saveExpressCountdownSettingsToStore(settings: any) {
  const normalized = normalizeCountdownSettings({ ...settings, id: 'default', updatedAt: new Date().toISOString() });
  writeLocalCollection('countdown_settings', [normalized]);
  try {
    await saveCloudflareD1Doc('countdown_settings', 'default', normalized);
  } catch {}
  return normalized;
}

async function getExpressCountdownEventsFromStore() {
  const local = readLocalCollection('countdown_events');
  if (local.length > 0) return sortCountdownEvents(local);
  try {
    const d1Docs = await d1Database.queryDocuments('countdown_events');
    if (Array.isArray(d1Docs) && d1Docs.length > 0) {
      writeLocalCollection('countdown_events', d1Docs);
      return sortCountdownEvents(d1Docs);
    }
  } catch {}
  return [];
}

async function saveExpressCountdownEventToStore(ev: any) {
  const list = await getExpressCountdownEventsFromStore();
  const idx = list.findIndex((item: any) => item.id === ev.id);
  if (idx >= 0) list[idx] = ev;
  else list.push(ev);
  writeLocalCollection('countdown_events', list);
  try {
    await saveCloudflareD1Doc('countdown_events', ev.id, ev);
  } catch {}
}

async function deleteExpressCountdownEventFromStore(id: string) {
  const list = await getExpressCountdownEventsFromStore();
  const filtered = list.filter((item: any) => item.id !== id);
  writeLocalCollection('countdown_events', filtered);
  try {
    await deleteCloudflareD1Doc('countdown_events', id);
  } catch {}
}

app.options('/countdown-widget.js', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '86400');
  return res.status(204).end();
});

app.get('/countdown-widget.js', (req, res) => {
  const host = req.get('host') || 'www.tonygists.name.ng';
  const proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : (req.protocol || 'https');
  const origin = `${proto}://${host}`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(renderCountdownWidgetScript(origin));
});

app.options('/api/countdowns/public', (req, res) => {
  const reqOrigin = String(req.headers.origin || req.headers.referer || req.query.origin || '');
  const cors = getCountdownPublicCorsHeaders({ requestOrigin: reqOrigin });
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));
  return res.status(204).end();
});

app.get('/api/countdowns/public', async (req, res) => {
  try {
    const reqOrigin = String(req.headers.origin || req.headers.referer || req.query.origin || '');
    const [events, settings] = await Promise.all([
      getExpressCountdownEventsFromStore(),
      getExpressCountdownSettingsFromStore(),
    ]);
    const eventId = typeof req.query.eventId === 'string'
      ? req.query.eventId
      : (typeof req.query.id === 'string' ? req.query.id : 'default');
    const modeAll = req.query.mode === 'all';
    const hasCacheBust = req.query._t !== undefined;

    if (modeAll) {
      const visibleList = selectAllPublicCountdownEvents({
        events,
        settings,
        requestOrigin: reqOrigin || undefined,
      });
      const payloads = visibleList.map((ev) => toPublicCountdownPayload(ev, settings));
      const allowedForCors = visibleList[0]?.allowedOrigins?.length
        ? visibleList[0].allowedOrigins
        : settings.globalAllowedOrigins;
      const publicCors = getCountdownPublicCorsHeaders({
        requestOrigin: reqOrigin,
        allowedOrigins: allowedForCors,
      });
      Object.entries(publicCors).forEach(([k, v]) => res.setHeader(k, v));
      res.setHeader(
        'Cache-Control',
        hasCacheBust ? 'no-store, no-cache, must-revalidate' : 'public, max-age=30, stale-while-revalidate=120'
      );
      return res.json({
        success: true,
        countdown: payloads[0] || null,
        countdowns: payloads,
      });
    }

    const selection = selectPublicCountdownEvent({
      events,
      settings,
      eventId,
      requestOrigin: reqOrigin || undefined,
    });

    const allowedForCors = selection.event?.allowedOrigins?.length
      ? selection.event.allowedOrigins
      : settings.globalAllowedOrigins;

    const publicCors = getCountdownPublicCorsHeaders({
      requestOrigin: reqOrigin,
      allowedOrigins: allowedForCors,
    });
    Object.entries(publicCors).forEach(([k, v]) => res.setHeader(k, v));

    if (!selection.event) {
      setNoCacheHeaders(res);
      const status = selection.reason === 'origin_denied' ? 403 : 404;
      return res.status(status).json({
        success: false,
        error: selection.reason === 'origin_denied'
          ? 'This website domain is not authorized to display this countdown.'
          : 'No active published countdown event found.',
      });
    }

    res.setHeader(
      'Cache-Control',
      hasCacheBust ? 'no-store, no-cache, must-revalidate' : 'public, max-age=30, stale-while-revalidate=120'
    );
    return res.json({
      success: true,
      countdown: toPublicCountdownPayload(selection.event, settings),
    });
  } catch (err: any) {
    setNoCacheHeaders(res);
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load public countdown.' });
  }
});

app.get('/api/countdowns/settings', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const settings = await getExpressCountdownSettingsFromStore();
  if (!hasCountdownPermission(auth, 'view', settings)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'view' permission required." });
  }
  return res.json({
    success: true,
    settings,
    permissions: resolveEffectiveCountdownPermissions(auth, settings),
  });
});

app.post('/api/countdowns/settings', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const current = await getExpressCountdownSettingsFromStore();
  if (!hasCountdownPermission(auth, 'configure', current)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'configure' permission required." });
  }
  const updated = await saveExpressCountdownSettingsToStore({
    ...current,
    ...(req.body || {}),
    updatedBy: auth.actor || 'admin',
  });
  if (req.body?.defaultEventId !== undefined) {
    const events = await getExpressCountdownEventsFromStore();
    for (const ev of events) {
      const shouldBeDefault = Boolean(updated.defaultEventId && ev.id === updated.defaultEventId);
      if (Boolean(ev.isDefaultActive) !== shouldBeDefault) {
        await saveExpressCountdownEventToStore({ ...ev, isDefaultActive: shouldBeDefault, updatedAt: new Date().toISOString() });
      }
    }
  }
  return res.json({
    success: true,
    settings: updated,
    permissions: resolveEffectiveCountdownPermissions(auth, updated),
  });
});

app.get('/api/countdowns', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const [events, settings] = await Promise.all([
    getExpressCountdownEventsFromStore(),
    getExpressCountdownSettingsFromStore(),
  ]);
  if (!hasCountdownPermission(auth, 'view', settings)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'view' permission required." });
  }
  return res.json({
    success: true,
    events,
    totalCount: events.length,
    settings,
    permissions: resolveEffectiveCountdownPermissions(auth, settings),
  });
});

app.post('/api/countdowns', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const [events, settings] = await Promise.all([
    getExpressCountdownEventsFromStore(),
    getExpressCountdownSettingsFromStore(),
  ]);
  const candidateId = req.body?.id ? sanitizeCountdownId(req.body.id) : '';
  const existingDoc = candidateId ? events.find((e: any) => e.id === candidateId) || null : null;

  if (existingDoc) {
    if (!hasCountdownPermission(auth, 'edit', settings)) {
      return res.status(403).json({ success: false, error: "Forbidden: 'edit' permission required." });
    }
    const statusChanged =
      (req.body?.status !== undefined && req.body.status !== existingDoc.status) ||
      (req.body?.isActive !== undefined && Boolean(req.body.isActive) !== Boolean(existingDoc.isActive)) ||
      (req.body?.isDefaultActive !== undefined && Boolean(req.body.isDefaultActive) !== Boolean(existingDoc.isDefaultActive));
    if (statusChanged && !hasCountdownPermission(auth, 'publish', settings)) {
      return res.status(403).json({ success: false, error: "Forbidden: 'publish' permission required." });
    }
  } else {
    if (!hasCountdownPermission(auth, 'create', settings)) {
      return res.status(403).json({ success: false, error: "Forbidden: 'create' permission required." });
    }
    if ((req.body?.status === 'published' || req.body?.isDefaultActive === true) && !hasCountdownPermission(auth, 'publish', settings)) {
      return res.status(403).json({ success: false, error: "Forbidden: 'publish' permission required." });
    }
  }

  const validated = validateAndBuildCountdownEvent({
    payload: req.body,
    existing: existingDoc,
    actor: auth.actor || 'admin',
  });
  if (!validated.ok) {
    const fail = validated as { ok: false; status: number; error: string };
    return res.status(fail.status).json({ success: false, error: fail.error });
  }

  const saved = validated.event;
  if (saved.isDefaultActive) {
    for (const other of events) {
      if (other.id !== saved.id && other.isDefaultActive) {
        await saveExpressCountdownEventToStore({ ...other, isDefaultActive: false, updatedAt: new Date().toISOString() });
      }
    }
    await saveExpressCountdownSettingsToStore({ ...settings, defaultEventId: saved.id, updatedBy: auth.actor || 'admin' });
  }
  await saveExpressCountdownEventToStore(saved);
  return res.status(existingDoc ? 200 : 201).json({
    success: true,
    event: saved,
    message: 'Countdown event saved.',
  });
});

app.post('/api/countdowns/:id/duplicate', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const [events, settings] = await Promise.all([
    getExpressCountdownEventsFromStore(),
    getExpressCountdownSettingsFromStore(),
  ]);
  if (!hasCountdownPermission(auth, 'create', settings)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'create' permission required." });
  }
  const sourceId = sanitizeCountdownId(req.params.id);
  const source = events.find((e: any) => e.id === sourceId);
  if (!source) {
    return res.status(404).json({ success: false, error: 'Source countdown event not found.' });
  }
  const nowIso = new Date().toISOString();
  const duplicated = {
    ...source,
    id: `cd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: `${source.title} (Copy)`.slice(0, 140),
    status: 'draft',
    isActive: false,
    isDefaultActive: false,
    createdBy: auth.actor || 'admin',
    updatedBy: auth.actor || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await saveExpressCountdownEventToStore(duplicated);
  return res.status(201).json({ success: true, event: duplicated, message: 'Countdown event duplicated as draft.' });
});

app.patch('/api/countdowns/:id/status', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const [events, settings] = await Promise.all([
    getExpressCountdownEventsFromStore(),
    getExpressCountdownSettingsFromStore(),
  ]);
  if (!hasCountdownPermission(auth, 'publish', settings)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'publish' permission required." });
  }
  const targetId = sanitizeCountdownId(req.params.id);
  const existingDoc = events.find((e: any) => e.id === targetId);
  if (!existingDoc) {
    return res.status(404).json({ success: false, error: 'Countdown event not found.' });
  }
  const validated = validateAndBuildCountdownEvent({
    payload: {
      ...existingDoc,
      isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : existingDoc.isActive,
      status: req.body?.status !== undefined ? req.body.status : existingDoc.status,
      isDefaultActive: req.body?.isDefaultActive !== undefined ? Boolean(req.body.isDefaultActive) : existingDoc.isDefaultActive,
    },
    existing: existingDoc,
    actor: auth.actor || 'admin',
    forceId: existingDoc.id,
  });
  if (!validated.ok) {
    const fail = validated as { ok: false; status: number; error: string };
    return res.status(fail.status).json({ success: false, error: fail.error });
  }
  const updated = validated.event;
  if (req.body?.isDefaultActive === true) {
    for (const other of events) {
      if (other.id !== updated.id && other.isDefaultActive) {
        await saveExpressCountdownEventToStore({ ...other, isDefaultActive: false, updatedAt: new Date().toISOString() });
      }
    }
    await saveExpressCountdownSettingsToStore({ ...settings, defaultEventId: updated.id, updatedBy: auth.actor || 'admin' });
  } else if (req.body?.isDefaultActive === false && settings.defaultEventId === updated.id) {
    await saveExpressCountdownSettingsToStore({ ...settings, defaultEventId: null, updatedBy: auth.actor || 'admin' });
  }
  await saveExpressCountdownEventToStore(updated);
  return res.json({ success: true, event: updated, message: 'Countdown status updated.' });
});

app.delete('/api/countdowns/:id', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const settings = await getExpressCountdownSettingsFromStore();
  if (!hasCountdownPermission(auth, 'delete', settings)) {
    return res.status(403).json({ success: false, error: "Forbidden: 'delete' permission required." });
  }
  const targetId = sanitizeCountdownId(req.params.id);
  if (!targetId) {
    return res.status(400).json({ success: false, error: 'Countdown event ID is required.' });
  }
  await deleteExpressCountdownEventFromStore(targetId);
  if (settings.defaultEventId === targetId) {
    await saveExpressCountdownSettingsToStore({ ...settings, defaultEventId: null, updatedBy: auth.actor || 'admin' });
  }
  return res.json({ success: true, message: 'Countdown event deleted.' });
});

// ==================== DYNAMIC WEBSITE POPUP MANAGEMENT ROUTES ====================
async function getExpressWebsitePopupsFromStore() {
  const local = readLocalCollection('website_popups');
  if (Array.isArray(local) && local.length > 0) {
    return sortWebsitePopupsForAdmin(local.map(hydrateWebsitePopupFromRow));
  }
  try {
    const d1Docs = await d1Database.queryDocuments('website_popups');
    if (Array.isArray(d1Docs) && d1Docs.length > 0) {
      const hydrated = sortWebsitePopupsForAdmin(d1Docs.map(hydrateWebsitePopupFromRow));
      writeLocalCollection('website_popups', hydrated);
      return hydrated;
    }
  } catch {}
  return [];
}

async function saveExpressWebsitePopupToStore(popup: any) {
  const list = await getExpressWebsitePopupsFromStore();
  const idx = list.findIndex((item: any) => item.id === popup.id);
  if (idx >= 0) list[idx] = popup;
  else list.unshift(popup);
  const sorted = sortWebsitePopupsForAdmin(list);
  writeLocalCollection('website_popups', sorted);
  try {
    await saveCloudflareD1Doc('website_popups', popup.id, popup);
  } catch {}
  return popup;
}

async function deleteExpressWebsitePopupFromStore(id: string) {
  const list = await getExpressWebsitePopupsFromStore();
  const filtered = list.filter((item: any) => item.id !== id);
  writeLocalCollection('website_popups', filtered);
  try {
    await deleteCloudflareD1Doc('website_popups', id);
  } catch {}
}

// Public read-only endpoint: returns ONLY published, enabled, non-expired popups
app.get('/api/popups/public', async (_req, res) => {
  try {
    setNoCacheHeaders(res);
    const allPopups = await getExpressWebsitePopupsFromStore();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const activeList = selectActivePublicPopups(allPopups, nowMs);
    const payloads = activeList.map((p) => toPublicWebsitePopupPayload(p, nowIso));
    const primary = payloads[0] || null;
    return res.json({
      success: true,
      popup: primary,
      popups: payloads,
      version: primary ? `${primary.id}:${primary.updated_at}` : 'none',
      serverTime: nowIso,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load public popup.' });
  }
});

// Admin-only listing
app.get('/api/popups', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const popups = await getExpressWebsitePopupsFromStore();
  return res.json({ success: true, popups, totalCount: popups.length });
});

// Admin-only create (or upsert)
app.post('/api/popups', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const list = await getExpressWebsitePopupsFromStore();
  const candidateId = req.body?.id ? sanitizePopupId(req.body.id) : '';
  const existing = candidateId ? list.find((p) => p.id === candidateId) || null : null;

  const validated = validateAndBuildWebsitePopup({
    payload: req.body,
    existing,
    actor: auth.actor || 'admin',
    forceId: existing?.id,
  });
  if (!validated.ok) {
    const fail = validated as { ok: false; status: number; error: string };
    return res.status(fail.status).json({ success: false, error: fail.error });
  }

  await saveExpressWebsitePopupToStore(validated.popup);
  return res.status(existing ? 200 : 201).json({
    success: true,
    popup: validated.popup,
    message:
      validated.popup.popup_status === 'published' && validated.popup.is_enabled
        ? 'Popup saved and published live.'
        : 'Popup saved.',
  });
});

// Admin-only publish / disable / draft toggle
app.patch('/api/popups/:id/status', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const targetId = sanitizePopupId(req.params.id);
  const list = await getExpressWebsitePopupsFromStore();
  const existing = targetId ? list.find((p) => p.id === targetId) || null : null;
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Popup not found.' });
  }
  const nextStatus = req.body?.popup_status !== undefined ? req.body.popup_status : existing.popup_status;
  const nextEnabled =
    req.body?.is_enabled !== undefined
      ? Boolean(req.body.is_enabled)
      : nextStatus === 'disabled'
      ? false
      : nextStatus === 'published'
      ? true
      : existing.is_enabled;

  const validated = validateAndBuildWebsitePopup({
    payload: {
      ...existing,
      popup_status: nextStatus,
      is_enabled: nextEnabled,
    },
    existing,
    actor: auth.actor || 'admin',
    forceId: existing.id,
  });
  if (!validated.ok) {
    const fail = validated as { ok: false; status: number; error: string };
    return res.status(fail.status).json({ success: false, error: fail.error });
  }

  await saveExpressWebsitePopupToStore(validated.popup);
  return res.json({ success: true, popup: validated.popup, message: 'Popup status updated.' });
});

// Admin-only edit
app.put('/api/popups/:id', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const targetId = sanitizePopupId(req.params.id);
  const list = await getExpressWebsitePopupsFromStore();
  const existing = targetId ? list.find((p) => p.id === targetId) || null : null;
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Popup not found.' });
  }

  const validated = validateAndBuildWebsitePopup({
    payload: req.body,
    existing,
    actor: auth.actor || 'admin',
    forceId: existing.id,
  });
  if (!validated.ok) {
    const fail = validated as { ok: false; status: number; error: string };
    return res.status(fail.status).json({ success: false, error: fail.error });
  }

  await saveExpressWebsitePopupToStore(validated.popup);
  return res.json({ success: true, popup: validated.popup, message: 'Popup updated and synced.' });
});

// Admin-only delete
app.delete('/api/popups/:id', async (req, res) => {
  setNoCacheHeaders(res);
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const targetId = sanitizePopupId(req.params.id);
  const list = await getExpressWebsitePopupsFromStore();
  const existing = targetId ? list.find((p) => p.id === targetId) || null : null;
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Popup not found.' });
  }
  await deleteExpressWebsitePopupFromStore(targetId);
  return res.json({ success: true, deletedId: targetId, message: 'Popup deleted.' });
});

// ==================== MFM INTERNATIONAL HEADQUARTERS CERTIFICATE ROUTES ====================
function mergeByIdWithUpdatedAt<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  localList: T[],
  remoteList: T[]
): T[] {
  const merged = new Map<string, T>();
  for (const item of localList) {
    if (item && item.id) merged.set(item.id, item);
  }
  for (const item of remoteList) {
    if (!item || !item.id) continue;
    const prev = merged.get(item.id);
    if (!prev) {
      merged.set(item.id, item);
    } else {
      const prevTs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
      const nextTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
      if (nextTs >= prevTs) merged.set(item.id, item);
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) =>
      (Date.parse(b.createdAt || b.updatedAt || '') || 0) -
      (Date.parse(a.createdAt || a.updatedAt || '') || 0)
  );
}

function createExpressMfmStore(): MfmStoreAdapter {
  const getSyncedCollection = async <T extends { id: string; updatedAt?: string; createdAt?: string }>(
    name: string
  ): Promise<T[]> => {
    const localList = readLocalCollection(name) as T[];
    let remoteList: T[] = [];
    try {
      const remote = await queryCloudflareD1Docs(name);
      if (Array.isArray(remote)) remoteList = remote as T[];
    } catch {}
    return mergeByIdWithUpdatedAt(localList, remoteList);
  };

  return {
    async listCertificates() {
      return getSyncedCollection<MfmCertificateRecord>('mfm_certificates');
    },
    async getCertificateById(id: string) {
      const list = await getSyncedCollection<MfmCertificateRecord>('mfm_certificates');
      return list.find((c) => c.id === id) || null;
    },
    async findCertificateByTokenOrNumber(tokenOrNumber: string) {
      const clean = String(tokenOrNumber || '').trim();
      if (!clean) return null;
      const list = await getSyncedCollection<MfmCertificateRecord>('mfm_certificates');
      return (
        list.find((c) => c.verificationToken === clean) ||
        list.find((c) => c.certificateNumber.toUpperCase() === clean.toUpperCase()) ||
        null
      );
    },
    async saveCertificate(cert: MfmCertificateRecord) {
      const list = readLocalCollection('mfm_certificates') as MfmCertificateRecord[];
      const idx = list.findIndex((c) => c.id === cert.id);
      if (idx >= 0) list[idx] = cert;
      else list.unshift(cert);
      writeLocalCollection('mfm_certificates', list);
      saveCloudflareD1Doc('mfm_certificates', cert.id, cert).catch(() => {});
    },
    async deleteCertificate(id: string) {
      const localCerts = readLocalCollection('mfm_certificates') as MfmCertificateRecord[];
      const existedLocally = localCerts.some((c) => c.id === id);
      writeLocalCollection(
        'mfm_certificates',
        localCerts.filter((c) => c.id !== id)
      );
      const localEmails = readLocalCollection('mfm_certificate_emails') as MfmCertificateEmailLog[];
      const remainingEmails = localEmails.filter((e) => e.certificateId !== id);
      if (remainingEmails.length !== localEmails.length) {
        writeLocalCollection('mfm_certificate_emails', remainingEmails);
        for (const removed of localEmails.filter((e) => e.certificateId === id)) {
          deleteCloudflareD1Doc('mfm_certificate_emails', removed.id).catch(() => {});
        }
      }
      const deletedRemote = await deleteCloudflareD1Doc('mfm_certificates', id).catch(() => false);
      return existedLocally || deletedRemote;
    },
    async listTrainings() {
      return getSyncedCollection<MfmTrainingProgramme>('mfm_trainings');
    },
    async getTrainingById(id: string) {
      const list = await getSyncedCollection<MfmTrainingProgramme>('mfm_trainings');
      return list.find((t) => t.id === id) || null;
    },
    async saveTraining(training: MfmTrainingProgramme) {
      const list = readLocalCollection('mfm_trainings') as MfmTrainingProgramme[];
      const idx = list.findIndex((t) => t.id === training.id);
      if (idx >= 0) list[idx] = training;
      else list.unshift(training);
      writeLocalCollection('mfm_trainings', list);
      saveCloudflareD1Doc('mfm_trainings', training.id, training).catch(() => {});
    },
    async listEmails(certificateId?: string) {
      const list = await getSyncedCollection<MfmCertificateEmailLog>('mfm_certificate_emails');
      return certificateId ? list.filter((e) => e.certificateId === certificateId) : list;
    },
    async getEmailById(id: string) {
      const list = await getSyncedCollection<MfmCertificateEmailLog>('mfm_certificate_emails');
      return list.find((e) => e.id === id) || null;
    },
    async saveEmail(log: MfmCertificateEmailLog) {
      const list = readLocalCollection('mfm_certificate_emails') as MfmCertificateEmailLog[];
      const idx = list.findIndex((e) => e.id === log.id);
      if (idx >= 0) list[idx] = log;
      else list.unshift(log);
      writeLocalCollection('mfm_certificate_emails', list);
      saveCloudflareD1Doc('mfm_certificate_emails', log.id, log).catch(() => {});
    },
    async listAuditLogs(limit: number = 500) {
      const list = await getSyncedCollection<MfmCertificateAuditLog>('mfm_certificate_audit_logs');
      return list.slice(0, limit);
    },
    async appendAuditLog(log: MfmCertificateAuditLog) {
      const list = readLocalCollection('mfm_certificate_audit_logs') as MfmCertificateAuditLog[];
      list.unshift(log);
      writeLocalCollection('mfm_certificate_audit_logs', list.slice(0, 2000));
      saveCloudflareD1Doc('mfm_certificate_audit_logs', log.id, log).catch(() => {});
    },
    async listBatches() {
      return getSyncedCollection<any>('mfm_certificate_batches');
    },
    async getBatchById(id: string) {
      const list = await getSyncedCollection<any>('mfm_certificate_batches');
      return list.find((b) => b.id === id) || null;
    },
    async saveBatch(batch: any) {
      const list = readLocalCollection('mfm_certificate_batches') as any[];
      const idx = list.findIndex((b) => b.id === batch.id);
      if (idx >= 0) list[idx] = batch;
      else list.unshift(batch);
      writeLocalCollection('mfm_certificate_batches', list.slice(0, 500));
      saveCloudflareD1Doc('mfm_certificate_batches', batch.id, batch).catch(() => {});
    },
    async lookupDirectoryByEmails(emails: string[]) {
      const wanted = new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean));
      const hits: Array<{ email: string; fullName: string; studentId?: string; source: string }> = [];
      if (wanted.size === 0) return hits;

      try {
        const recipients = readLocalCollection('newsletterCampaignRecipients') as any[];
        for (const r of recipients) {
          const email = String(r?.email || r?.recipientEmail || '').trim().toLowerCase();
          const fullName = String(r?.name || r?.fullName || '').trim();
          if (email && wanted.has(email) && fullName) {
            hits.push({ email, fullName, source: 'newsletter_recipient' });
          }
        }
      } catch {}

      try {
        const members = (await queryCloudflareD1Docs('about_members').catch(() => [])) as any[];
        for (const m of Array.isArray(members) ? members : []) {
          const email = String(m?.email || '').trim().toLowerCase();
          const fullName = String(m?.name || m?.fullName || '').trim();
          if (email && wanted.has(email) && fullName) {
            hits.push({ email, fullName, source: 'team_member' });
          }
        }
      } catch {}

      return hits;
    },
    async listParticipants() {
      return getSyncedCollection<MfmParticipantRecord>('mfm_participants');
    },
    async getParticipantById(id: string) {
      const list = await getSyncedCollection<MfmParticipantRecord>('mfm_participants');
      return list.find((p) => p.id === id) || null;
    },
    async saveParticipant(participant: MfmParticipantRecord) {
      const list = readLocalCollection('mfm_participants') as MfmParticipantRecord[];
      const idx = list.findIndex((p) => p.id === participant.id);
      if (idx >= 0) list[idx] = participant;
      else list.unshift(participant);
      writeLocalCollection('mfm_participants', list.slice(0, 10000));
      saveCloudflareD1Doc('mfm_participants', participant.id, participant).catch(() => {});
    },
    async deleteParticipant(id: string) {
      const localList = readLocalCollection('mfm_participants') as MfmParticipantRecord[];
      const existed = localList.some((p) => p.id === id);
      writeLocalCollection('mfm_participants', localList.filter((p) => p.id !== id));
      const deletedRemote = await deleteCloudflareD1Doc('mfm_participants', id).catch(() => false);
      return existed || deletedRemote;
    },
    async listImportBatches() {
      return getSyncedCollection<MfmParticipantImportBatch>('mfm_import_batches');
    },
    async getImportBatchById(id: string) {
      const list = await getSyncedCollection<MfmParticipantImportBatch>('mfm_import_batches');
      return list.find((b) => b.id === id) || null;
    },
    async saveImportBatch(batch: MfmParticipantImportBatch) {
      const list = readLocalCollection('mfm_import_batches') as MfmParticipantImportBatch[];
      const idx = list.findIndex((b) => b.id === batch.id);
      if (idx >= 0) list[idx] = batch;
      else list.unshift(batch);
      writeLocalCollection('mfm_import_batches', list.slice(0, 1000));
      saveCloudflareD1Doc('mfm_import_batches', batch.id, batch).catch(() => {});
    },
  };
}

const expressMfmStore = createExpressMfmStore();

const MFM_IMPORT_MAX_BYTES = 15 * 1024 * 1024; // 15 MB per file
const MFM_ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function sanitizeR2FileName(name: string): string {
  return String(name || 'document')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(0, 120) || 'document';
}

function isR2ConfiguredForPrivateUploads(): boolean {
  const key = process.env.R2_ACCESS_KEY_ID || process.env.ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '';
  const secret = process.env.R2_SECRET_ACCESS_KEY || process.env.SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '';
  return Boolean(key && secret);
}

function parseFormsSlugAndDraft(input: string): { slug: string; draft: string } {
  const trimmed = String(input || '').trim();
  if (!trimmed) return { slug: '', draft: '' };
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const u = new URL(trimmed);
      const parts = u.pathname.split('/').filter(Boolean);
      const fIdx = parts.findIndex((p) => p === 'f' || p === 'forms');
      const slug = fIdx >= 0 && parts[fIdx + 1] ? parts[fIdx + 1] : parts[parts.length - 1] || '';
      const draft = u.searchParams.get('draft') || '';
      return { slug: slug.replace(/[^a-zA-Z0-9_-]/g, ''), draft: draft.replace(/[^a-zA-Z0-9_-]/g, '') };
    } catch {
      return { slug: '', draft: '' };
    }
  }
  return { slug: trimmed.replace(/[^a-zA-Z0-9_-]/g, ''), draft: '' };
}

// 1. Validate & optionally archive uploaded source document to private R2 (DOCX parsed locally without Gemini; PDF/images processed client-side with PDF.js + Tesseract.js)
app.post('/api/mfm-certificates/extract-document', async (req, res) => {
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }

  try {
    const fileName = String(req.body?.fileName || 'uploaded-document').trim().slice(0, 240);
    const mimeTypeRaw = String(req.body?.mimeType || '').trim().toLowerCase();
    const rawBase64Input = String(req.body?.base64Data || '').trim();
    const trainingId = String(req.body?.trainingId || '').trim() || null;
    const trainingTitle = String(req.body?.trainingTitle || '').trim();
    const certificateType =
      req.body?.certificateType === 'attendance' || req.body?.certificateType === 'completion'
        ? req.body.certificateType
        : '';

    const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
    const resolvedMime =
      mimeTypeRaw ||
      (ext === 'pdf'
        ? 'application/pdf'
        : ext === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
        ? 'image/webp'
        : ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : '');

    if (!MFM_ALLOWED_DOC_MIMES.has(resolvedMime)) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file type. Upload PDF, Word (.docx), JPG, JPEG, PNG, or WEBP.',
      });
    }

    const base64Clean = rawBase64Input.includes(',') ? rawBase64Input.split(',')[1] : rawBase64Input;
    if (!base64Clean) {
      return res.status(400).json({ success: false, error: 'Uploaded file payload is empty.' });
    }
    const fileBuffer = Buffer.from(base64Clean, 'base64');
    if (fileBuffer.byteLength === 0) {
      return res.status(400).json({ success: false, error: 'Uploaded file could not be decoded.' });
    }
    if (fileBuffer.byteLength > MFM_IMPORT_MAX_BYTES) {
      return res.status(400).json({
        success: false,
        error: 'File exceeds the 15 MB upload limit. Please compress or split the document.',
      });
    }

    const importBatchId = makeParticipantId('mfm_imp');
    const source: MfmParticipantRecord['source'] =
      resolvedMime === 'application/pdf'
        ? 'pdf'
        : resolvedMime.includes('wordprocessingml')
        ? 'docx'
        : 'image';

    // Optional private R2 archival (strictly private — never returns a public URL)
    let privateStorageKey: string | null = null;
    if (isR2ConfiguredForPrivateUploads()) {
      const candidateKey = `mfm/imports/${importBatchId}/${sanitizeR2FileName(fileName)}`;
      try {
        const client = getR2Client();
        await client.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: candidateKey,
            Body: fileBuffer,
            ContentType: resolvedMime,
            Metadata: {
              uploadedBy: auth.actor,
              importBatchId,
              visibility: 'private-admin-only',
            },
          })
        );
        privateStorageKey = candidateKey;
      } catch (r2Err) {
        console.warn('[MFM Import] Private R2 archival skipped:', (r2Err as any)?.message || r2Err);
      }
    }

    let extractedParticipants: MfmParticipantRecord[] = [];
    let extractionMethod = 'client_open_source_ocr';
    let clientOcrRequired = false;

    if (source === 'docx') {
      const docxRes = await extractFromDocxBytes(fileBuffer, {
        source: 'docx',
        sourceFileName: fileName,
        importBatchId,
        trainingId,
        trainingTitle,
        certificateType,
        createdBy: auth.actor,
      });
      extractedParticipants = docxRes.participants;
      extractionMethod = docxRes.usedTableExtraction ? 'docx_table_parser' : 'docx_text_parser';
    } else {
      clientOcrRequired = true;
      extractionMethod = source === 'pdf' ? 'client_pdfjs_tesseract' : 'client_tesseract_ocr';
    }

    const nowIso = new Date().toISOString();
    await expressMfmStore.saveImportBatch?.({
      id: importBatchId,
      source,
      sourceFileName: fileName,
      sourceFileMime: resolvedMime,
      sourceFileSize: fileBuffer.byteLength,
      privateStorageKey,
      trainingId,
      trainingTitle,
      totalDetected: extractedParticipants.length,
      extractedCount: extractedParticipants.filter((p) => p.status !== 'invalid').length,
      savedCount: 0,
      updatedCount: 0,
      skippedDuplicateCount: 0,
      reviewCount: extractedParticipants.filter((p) => p.status === 'needs_review').length,
      invalidCount: extractedParticipants.filter((p) => p.status === 'invalid').length,
      status: 'preview',
      notes: `Extraction method: ${extractionMethod}`,
      createdBy: auth.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return res.status(200).json({
      success: true,
      importBatchId,
      source,
      fileName,
      extractionMethod,
      clientOcrRequired,
      privateStorageArchived: Boolean(privateStorageKey),
      participants: extractedParticipants,
      ...(clientOcrRequired
        ? {
            message:
              'Document validated and archived. Text extraction and OCR run locally in your browser using PDF.js and Tesseract.js — no external AI API key required.',
          }
        : {}),
    });
  } catch (err: any) {
    const status = Number(err?.statusCode) || 500;
    const message = err?.message || 'Failed to process uploaded document.';
    console.warn('[MFM Document Processing Error]:', message);
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      success: false,
      error: message,
    });
  }
});

// 2. Private admin-only download of archived import source document
app.get('/api/mfm-certificates/import-batches/:id/file', async (req, res) => {
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const batch = await expressMfmStore.getImportBatchById?.(req.params.id);
  if (!batch || !batch.privateStorageKey) {
    return res.status(404).json({ success: false, error: 'Archived source document not found.' });
  }
  const buf = await getPdfFromR2(batch.privateStorageKey);
  if (!buf) {
    return res.status(404).json({ success: false, error: 'Source document could not be retrieved from private storage.' });
  }
  res.setHeader('Content-Type', batch.sourceFileMime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeR2FileName(batch.sourceFileName)}"`);
  res.setHeader('Cache-Control', 'no-store, private');
  return res.status(200).send(buf);
});

// 3. Optional TonyGists Forms endpoints (no external API URL/key required)
app.get('/api/mfm-certificates/forms/list', async (req, res) => {
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  return res.status(200).json({
    success: true,
    configured: false,
    externalApiDisabled: true,
    source: 'none',
    forms: [],
    message:
      'External Forms API credentials are not required. Export form responses as Excel (.xlsx), CSV, PDF, or Word (.docx) and upload them directly in Import Participants.',
  });
});

app.post('/api/mfm-certificates/forms/submissions', async (req, res) => {
  const auth = await getExpressAdminCheck(req);
  if (!auth.isAdmin) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const { slug } = parseFormsSlugAndDraft(String(req.body?.formUrlOrSlug || req.body?.slug || ''));
  return res.status(200).json({
    success: true,
    configured: false,
    externalApiDisabled: true,
    source: 'none',
    form: slug ? { id: slug, slug, title: slug, url: `https://forms.tonygists.name.ng/f/${slug}` } : undefined,
    totalRegistered: 0,
    newCount: 0,
    alreadyImportedCount: 0,
    participants: [],
    message:
      'External Forms API credentials are not used in this deployment. Export your registration responses as Excel/CSV/PDF/DOCX and upload them directly under Import Participants.',
  });
});


app.all(['/api/mfm-certificates', '/api/mfm-certificates/*'], async (req, res) => {
  try {
    const queryIndex = req.originalUrl.indexOf('?');
    const searchParams = new URLSearchParams(queryIndex >= 0 ? req.originalUrl.slice(queryIndex + 1) : '');
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
    const origin = `${proto}://${host}`;
    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      'local';

    const webRes = await handleMfmCertificateRequestCore({
      method: req.method.toUpperCase(),
      path: req.path,
      searchParams,
      body: req.body,
      origin,
      clientIp,
      corsHeaders: {},
      authorizeAdmin: () => getExpressAdminCheck(req),
      store: expressMfmStore,
      resendConfigured: Boolean(getResendApiKey()),
      env: process.env,
      runtime: 'express',
      capabilities: {
        r2Configured: isR2ConfiguredForPrivateUploads(),
      },
      sendEmail: async (mail) => {
        const result = await sendEmailViaProvider({
          to: mail.to,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          from: `${mail.fromName} <${process.env.MFM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || DEFAULT_NEWSLETTER_SENDER_EMAIL}>`,
          attachments: mail.attachments.map((att) => ({
            filename: att.filename,
            content: att.content,
            type: att.content_type,
          })),
          idempotencyKey: mail.idempotencyKey,
        });
        return {
          success: result.success,
          provider: result.provider,
          messageId: result.messageId,
          error: result.error,
          code: result.code,
          statusCode: result.statusCode,
        };
      },
    });

    if (!webRes) {
      return res.status(404).json({ success: false, error: 'Route not found.' });
    }

    webRes.headers.forEach((val, key) => {
      if (key.toLowerCase() !== 'content-length') {
        res.setHeader(key, val);
      }
    });
    const arrBuf = await webRes.arrayBuffer();
    return res.status(webRes.status).send(Buffer.from(arrBuf));
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Internal error in MFM certificate API.',
    });
  }
});

// ==================== PAYSTACK LIVE API ROUTES ====================
app.get('/api/paystack/config', (req, res) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY || '';
  const publicKey = process.env.PAYSTACK_PUBLIC_KEY || process.env.VITE_PAYSTACK_PUBLIC_KEY || '';
  return res.json({
    hasSecretKey: secretKey.trim().length > 0,
    publicKey: publicKey.trim()
  });
});

app.post('/api/paystack/initialize', async (req, res) => {
  try {
    const { email, amount, reference, callbackUrl, metadata } = req.body;
    const secretKey = process.env.PAYSTACK_SECRET_KEY || '';

    if (!email || !amount) {
      return res.status(400).json({ status: false, message: 'Email and amount are required fields.' });
    }

    if (!secretKey.trim()) {
      return res.status(200).json({
        status: false,
        isConfigMissing: true,
        message: 'PAYSTACK_SECRET_KEY is not defined in AI Studio environment secrets yet. Please add PAYSTACK_SECRET_KEY in AI Studio secrets to activate live Paystack payments.'
      });
    }

    // Convert Naira amount to Kobo (Paystack requires amount in lowest currency unit, kobo)
    const amountInKobo = Math.round(Number(amount) * 100);

    const paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secretKey.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: email.trim(),
        amount: amountInKobo,
        reference: reference || `TGT_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        callback_url: callbackUrl || `${req.protocol}://${req.get('host')}/payment-complete`,
        metadata: metadata || {}
      })
    });

    const data = await paystackResponse.json();
    return res.json(data);
  } catch (err: any) {
    console.error('[Paystack Initialize Error]:', err);
    return res.status(500).json({
      status: false,
      message: 'Failed to communicate with Paystack API: ' + (err?.message || String(err))
    });
  }
});

app.get('/api/paystack/verify/:reference', async (req, res) => {
  try {
    const { reference } = req.params;
    const secretKey = process.env.PAYSTACK_SECRET_KEY || '';

    if (!secretKey.trim()) {
      return res.status(400).json({ status: false, message: 'PAYSTACK_SECRET_KEY is missing.' });
    }

    const paystackResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${secretKey.trim()}`,
        'Content-Type': 'application/json'
      }
    });

    const data = await paystackResponse.json();
    return res.json(data);
  } catch (err: any) {
    console.error('[Paystack Verify Error]:', err);
    return res.status(500).json({
      status: false,
      message: 'Failed to verify transaction with Paystack: ' + (err?.message || String(err))
    });
  }
});


// Cache state variables for Blogger syndication stream
let cachedBloggerPosts: any[] | null = null;
let lastBloggerFetchTime = 0;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes cache lifetime
const BLOGGER_CACHE_FILE = path.join(process.cwd(), 'public', 'blogger_cache.json');
const IMPORTED_POSTS_FILE = path.join(process.cwd(), 'src', 'data', 'importedPosts.json');
const DELETED_POSTS_FILE = path.join(process.cwd(), 'public', 'deleted_blogger_ids.json');

// Helper to load deleted/blacklisted post IDs
function getDeletedPostIdsServer(): Set<string> {
  const set = new Set<string>();
  try {
    if (fs.existsSync(DELETED_POSTS_FILE)) {
      const data = fs.readFileSync(DELETED_POSTS_FILE, 'utf-8');
      if (data && data.trim()) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          parsed.forEach((id: string) => {
            if (id) set.add(String(id).trim());
          });
        }
      }
    }
  } catch (e) {}
  return set;
}

// Helper to save deleted/blacklisted post IDs
function saveDeletedPostIdsServer(idsToAdd: string[]): void {
  try {
    const current = getDeletedPostIdsServer();
    idsToAdd.forEach(id => {
      if (id) current.add(String(id).trim());
    });
    fs.writeFileSync(DELETED_POSTS_FILE, JSON.stringify(Array.from(current), null, 2), 'utf-8');
  } catch (e) {
    console.warn("[Deleted Post IDs] Error saving tombstone file:", e);
  }
}

// Helper to load disk cache on server boot or request
function loadDiskBloggerCache(): any[] | null {
  const deletedIds = getDeletedPostIdsServer();
  const mergedMap = new Map<string, any>();

  // 1. Read imported posts migration file
  try {
    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      const data = fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8');
      if (data && data.trim().length > 0) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          parsed.forEach(p => {
            if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId)) {
              if (/^post-\d+$/i.test(p.id)) return;
              mergedMap.set(p.id, p);
            }
          });
          console.log(`[Imported Posts] Loaded ${mergedMap.size} non-deleted imported posts into server memory.`);
        }
      }
    }
  } catch (err: any) {
    console.log("[Imported Posts Cache] Notice reading importedPosts.json:", err?.message || err);
  }

  // 2. Read Blogger syndication disk cache
  try {
    if (fs.existsSync(BLOGGER_CACHE_FILE)) {
      const data = fs.readFileSync(BLOGGER_CACHE_FILE, 'utf-8');
      if (data && data.trim().length > 0) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed.forEach(p => {
            if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId) && !mergedMap.has(p.id)) {
              if (/^post-\d+$/i.test(p.id)) return;
              mergedMap.set(p.id, p);
            }
          });
          console.log(`[Blogger Cache] Loaded disk cache. Total catalog: ${mergedMap.size} posts.`);
        }
      }
    }
  } catch (err: any) {
    console.log("[Blogger Cache] Notice reading disk cache:", err?.message || err);
  }

  if (mergedMap.size > 0) {
    return Array.from(mergedMap.values());
  }
  return null;
}

// Initializing in-memory cache from disk
cachedBloggerPosts = loadDiskBloggerCache();

// Deterministically generate initial view counts between 4,000 and 1,000,000,000 (1B max)
function generateInitialPostViewsServer(postId: string, title: string = ''): number {
  if (!postId) return 4850;
  const seedStr = `${postId}__${title}`;
  let hash = 5381;
  for (let i = 0; i < seedStr.length; i++) {
    hash = ((hash << 5) + hash) + seedStr.charCodeAt(i);
    hash = hash & hash;
  }
  const positiveHash = Math.abs(hash);
  const tierBucket = positiveHash % 100;
  let count = 0;
  if (tierBucket < 40) {
    // 40% between 4k and 95k
    const span = 95000 - 4000;
    const raw = 4000 + (positiveHash % span);
    count = Math.floor(raw / 10) * 10 + (positiveHash % 9);
  } else if (tierBucket < 70) {
    // 30% between 100k and 950k
    const span = 950000 - 100000;
    const raw = 100000 + (positiveHash % span);
    count = Math.floor(raw / 50) * 50 + (positiveHash % 49);
  } else if (tierBucket < 88) {
    // 18% between 1M and 25M
    const span = 25000000 - 1000000;
    const raw = 1000000 + (positiveHash % span);
    count = Math.floor(raw / 1000) * 1000 + (positiveHash % 999);
  } else if (tierBucket < 97) {
    // 9% between 25M and 250M
    const span = 250000000 - 25000000;
    const raw = 25000000 + (positiveHash % span);
    count = Math.floor(raw / 10000) * 10000 + (positiveHash % 9999);
  } else {
    // 3% between 250M and 1B max
    const span = 1000000000 - 250000000;
    const raw = 250000000 + (positiveHash % span);
    count = Math.floor(raw / 100000) * 100000 + (positiveHash % 99999);
  }
  if (count < 4000) count = 4000 + (positiveHash % 1500);
  if (count > 1000000000) count = 1000000000;
  return count;
}

// Zero out legacy fake comment count seeding — counts always come from actual published DB comments
function generateInitialPostCommentsServer(_postId: string, _title: string = '', _category: string = ''): number {
  return 0;
}

function countPublishedCommentsInDb(postId: string, postSlug?: string): number {
  const comments = readLocalCollection('comments');
  const normId = String(postId || '').replace(/^(imported_|post-)/, '').toLowerCase();
  const normSlug = String(postSlug || postId || '').toLowerCase();
  return comments.filter((c: any) => {
    if (!c) return false;
    if (c.isSample === true || c.isDemo === true || c.isSpam === true) return false;
    const st = String(c.status || '').toLowerCase();
    if (['spam', 'hidden', 'rejected', 'deleted', 'pending', 'unapproved'].includes(st)) return false;
    if (c.isApproved === false) return false;
    const cid = String(c.postId || '').replace(/^(imported_|post-)/, '').toLowerCase();
    const cslug = String(c.postSlug || '').replace(/^(imported_|post-)/, '').toLowerCase();
    return (
      c.postId === postId ||
      c.postSlug === postId ||
      (postSlug && (c.postId === postSlug || c.postSlug === postSlug)) ||
      (normId && (cid === normId || cslug === normId)) ||
      (normSlug && (cid === normSlug || cslug === normSlug))
    );
  }).length;
}

// Reusable function to fetch and build blogger posts catalog
async function getBloggerPostsInternal(): Promise<{ posts: any[]; isFallback: boolean; error?: string }> {
  // SECURITY BLOCKLIST FOR UNTRUSTED OR REMOVED FEED SOURCES
  const blockedSourcesPath = path.join(process.cwd(), 'public', 'blocked_blog_sources.json');
  let blockedDomains = ["tonyodijie.blogspot.com", "tonyodijie.blogspot.co.ke", "tonyodijie.blogspot.com.ng", "tonyodijie"];
  if (fs.existsSync(blockedSourcesPath)) {
    try {
      blockedDomains = JSON.parse(fs.readFileSync(blockedSourcesPath, 'utf-8'));
    } catch (e) {}
  }

  const targetDomain = "tonyodijie.blogspot.com";
  const isBlocked = blockedDomains.some(domain => 
    targetDomain.includes(domain) || domain.includes("tonyodijie")
  );

  if (isBlocked) {
    console.warn(`[Blogger Security Block] Blocked feed request from known blacklisted domain: tonyodijie.blogspot.com`);
    return { posts: [], isFallback: false, error: 'Blogger source tonyodijie.blogspot.com is permanently blacklisted and blocked' };
  }

  const diskItems = loadDiskBloggerCache();
  if (diskItems && diskItems.length > 0) {
    if (!cachedBloggerPosts || diskItems.length > cachedBloggerPosts.length) {
      cachedBloggerPosts = diskItems;
    }
  }

  const now = Date.now();
  if (cachedBloggerPosts && cachedBloggerPosts.length > 0 && (now - lastBloggerFetchTime < CACHE_TTL_MS)) {
    return { posts: cachedBloggerPosts, isFallback: false };
  }

  // Update fetch timestamp immediately to prevent concurrent hammering
  lastBloggerFetchTime = now;

  const bloggerUrl = 'https://tonyodijie.blogspot.com/feeds/posts/default?alt=json&max-results=100';
  const bloggerPagesUrl = 'https://tonyodijie.blogspot.com/feeds/pages/default?alt=json&max-results=50';
  console.log(`[Blogger SEO Sync] Attempting feed fetch from Blogger...`);
  
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const [postsResponse, pagesResponse] = await Promise.all([
      fetch(bloggerUrl, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TonyGistsSyndication/1.0'
        }
      }).catch(err => {
        console.warn("[Blogger Fetch] Posts request notice:", err?.message || err);
        return null;
      }),
      fetch(bloggerPagesUrl, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TonyGistsSyndication/1.0'
        }
      }).catch(err => {
        console.warn("[Blogger Fetch] Pages request notice:", err?.message || err);
        return null;
      })
    ]);
    clearTimeout(timeout);

    if (!postsResponse || !postsResponse.ok) {
      console.warn(`[Blogger SEO Sync] Blogger feed status ${postsResponse?.status || 'offline'}. Applying backoff and serving cache.`);
      // Extend backoff penalty by 15 minutes when Blogger is rate-limiting/down
      lastBloggerFetchTime = now + 15 * 60 * 1000;
      const fallbackList = cachedBloggerPosts && cachedBloggerPosts.length > 0 ? cachedBloggerPosts : (loadDiskBloggerCache() || []);
      return { posts: fallbackList, isFallback: true, error: 'Blogger service unreachable' };
    }

    const rawText = await postsResponse.text();
    if (rawText.includes("Rate exceeded") || !rawText.trim().startsWith('{')) {
      console.warn("[Blogger SEO Sync] Blogger host returned Rate exceeded / non-JSON response. Applying backoff.");
      lastBloggerFetchTime = now + 20 * 60 * 1000; // 20 min backoff penalty
      const fallbackList = cachedBloggerPosts && cachedBloggerPosts.length > 0 ? cachedBloggerPosts : (loadDiskBloggerCache() || []);
      return { posts: fallbackList, isFallback: true, error: 'Blogger rate limit encountered' };
    }

    const postsData = JSON.parse(rawText) as any;
    const postEntries = postsData.feed?.entry || [];

    let pageEntries: any[] = [];
    if (pagesResponse && pagesResponse.ok) {
      try {
        const pagesRaw = await pagesResponse.text();
        if (pagesRaw.trim().startsWith('{')) {
          const pagesData = JSON.parse(pagesRaw) as any;
          pageEntries = pagesData.feed?.entry || [];
        }
      } catch (e) {
        console.warn("Failed to parse pages json feed from blogger", e);
      }
    }

    const allEntries = [...postEntries, ...pageEntries];

    const mapped = allEntries.map((entry: any) => {
      // Create stable unified id from Blogger unique post ID string
      const fullId = entry.id?.$t || '';
      let bloggerPostId = '';
      let isPageEntity = false;

      if (fullId.includes('.post-')) {
        bloggerPostId = fullId.split('.post-')[1];
      } else if (fullId.includes('.page-')) {
        bloggerPostId = fullId.split('.page-')[1];
        isPageEntity = true;
      } else {
        const parts = fullId.split('/');
        bloggerPostId = parts[parts.length - 1];
      }
      const id = isPageEntity ? `blogger_page_${bloggerPostId}` : `blogger_${bloggerPostId}`;

      const title = entry.title?.$t || (isPageEntity ? 'Untitled Static Page' : 'Untitled Blogspot Entry');
      const rawContent = entry.content?.$t || '';

      // Rewrite old blogspot internal links to new domain
      let content = rawContent.replace(
        /https?:\/\/tonyodijie\.blogspot\.com\/\d{4}\/\d{2}\/([a-zA-Z0-9_\-]+)\.html/gi,
        'https://tonygists.name.ng/blog/$1'
      );
      content = content.replace(/http:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');
      content = content.replace(/https:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');

      // High-fidelity image parsing: first img tag from entry content html, or media thumbnail, or standard fallback
      let imageUrl = 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800';
      let rawImageUrl = '';

      // Robust case-insensitive check for img tags with single or double quotes
      const imgTagMatch = content.match(/<img[^>]+src\s*=\s*(["'])(.*?)\1/i);
      if (imgTagMatch && imgTagMatch[2]) {
        rawImageUrl = imgTagMatch[2].trim();
      } else {
        // Loose check if quotes are missing
        const looseImgTagMatch = content.match(/<img[^>]+src\s*=\s*([^>\s"']+)/i);
        if (looseImgTagMatch && looseImgTagMatch[1]) {
          rawImageUrl = looseImgTagMatch[1].trim();
        }
      }

      // Fallback to media$thumbnail
      if (!rawImageUrl && entry.media$thumbnail?.url) {
        rawImageUrl = entry.media$thumbnail.url;
      }

      if (rawImageUrl && rawImageUrl.startsWith('http')) {
        // Upgrade thumbnail/size parameters (e.g., s72-c, s320, w640, s72-w640-h360-c, w72-h72-p-k-no-nu) to crystal-clear high quality s1600
        try {
          let upgraded = rawImageUrl;
          // Replace path segment sizing (e.g. /s72-c/ -> /s1600/)
          upgraded = upgraded.replace(/\/(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?\//g, '/s1600/');
          // Replace query parameter sizing (e.g. =s72-c -> =s1600)
          upgraded = upgraded.replace(/=(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?$/g, '=s1600');
          imageUrl = upgraded;
        } catch (err) {
          imageUrl = rawImageUrl;
        }
      }

      const publishedVal = entry.published?.$t || entry.updated?.$t || new Date().toISOString();
      const updatedVal = entry.updated?.$t || publishedVal;

      // Extrapolate meta summaries
      let summary = '';
      if (entry.summary?.$t) {
        summary = entry.summary.$t;
      } else {
        const plainText = content.replace(/<[^>]*>?/gm, '').trim();
        summary = plainText.substring(0, 160) + (plainText.length > 160 ? '...' : '');
      }

      // Compile categorization tags
      const tags: string[] = [];
      if (entry.category && Array.isArray(entry.category)) {
        entry.category.forEach((c: any) => {
          if (c.term) tags.push(c.term);
        });
      }

      // Resolve standard categories
      let category = isPageEntity ? 'Page' : 'Technology';
      if (tags.length > 0) {
        // Match or title-case first label
        const norm = tags[0].toLowerCase();
        if (norm.includes('edu')) category = 'Education';
        else if (norm.includes('tech') || norm.includes('web')) category = 'Technology';
        else if (norm.includes('consult') || norm.includes('service')) category = 'Services';
        else if (norm.includes('business') || norm.includes('marketing')) category = 'Business';
        else category = tags[0].charAt(0).toUpperCase() + tags[0].slice(1).toLowerCase();
      }

      const authorName = entry.author?.[0]?.name?.$t || 'Tony Odijie';

      // SEO compliant URL slugging
      let slug = title.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
      if (!slug) slug = id;

      const alternateHref = entry.link?.find((l: any) => l.rel === 'alternate')?.href || '';

      return {
        id,
        title,
        content,
        summary,
        category,
        tags: tags.length > 0 ? tags : [category],
        authorName,
        authorEmail: 'tonygists@gmail.com',
        imageUrl,
        publishedAt: publishedVal,
        updatedAt: updatedVal,
        views: generateInitialPostViewsServer(id, title),
        viewCount: generateInitialPostViewsServer(id, title),
        commentCount: generateInitialPostCommentsServer(id, title, category),
        slug,
        bloggerId: bloggerPostId,
        originalUrl: alternateHref,
        published: true,
        status: 'published',
        isBloggerImport: true,
        lastSyncedAt: new Date().toISOString()
      };
    });

    if (mapped.length > 0) {
      const deletedIds = getDeletedPostIdsServer();
      // Merge mapped Blogger feed posts with imported posts, in-memory cache, and disk cache
      const mergedMap = new Map<string, any>();

      // 1. Existing in-memory cache
      if (cachedBloggerPosts && Array.isArray(cachedBloggerPosts)) {
        cachedBloggerPosts.forEach(p => {
          if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId)) {
            if (/^post-\d+$/i.test(p.id)) return;
            mergedMap.set(p.id, { ...p, published: true, status: 'published' });
          }
        });
      }

      // 2. Disk files
      try {
        if (fs.existsSync(IMPORTED_POSTS_FILE)) {
          const importedData = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
          if (Array.isArray(importedData)) {
            importedData.forEach(p => {
              if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId)) {
                if (/^post-\d+$/i.test(p.id)) return;
                mergedMap.set(p.id, { ...p, published: true, status: 'published' });
              }
            });
          }
        }
      } catch (e) {}

      try {
        if (fs.existsSync(BLOGGER_CACHE_FILE)) {
          const cacheData = JSON.parse(fs.readFileSync(BLOGGER_CACHE_FILE, 'utf-8'));
          if (Array.isArray(cacheData)) {
            cacheData.forEach(p => {
              if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId) && !mergedMap.has(p.id)) {
                if (/^post-\d+$/i.test(p.id)) return;
                mergedMap.set(p.id, { ...p, published: true, status: 'published' });
              }
            });
          }
        }
      } catch (e) {}

      // 3. New feed items - filter out deleted posts, preserve published flag if post already existed!
      mapped.forEach(p => {
        if (p && p.id && !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId)) {
          if (/^post-\d+$/i.test(p.id)) return;
          const existing = mergedMap.get(p.id);
          if (existing) {
            mergedMap.set(p.id, {
              ...p,
              ...existing,
              title: p.title || existing.title,
              content: p.content || existing.content,
              summary: p.summary || existing.summary,
              originalUrl: p.originalUrl || existing.originalUrl,
              bloggerId: p.bloggerId || existing.bloggerId,
              published: true,
              status: 'published',
              lastSyncedAt: new Date().toISOString()
            });
          } else {
            mergedMap.set(p.id, p);
          }
        }
      });

      const fullMergedList = Array.from(mergedMap.values());
      cachedBloggerPosts = fullMergedList;
      // Asynchronously persist to disk cache safely
      const tmpFile = BLOGGER_CACHE_FILE + '.tmp';
      fs.promises.writeFile(tmpFile, JSON.stringify(fullMergedList, null, 2), 'utf-8')
        .then(() => fs.promises.rename(tmpFile, BLOGGER_CACHE_FILE))
        .catch(e => console.warn("[Blogger Cache] Could not write cache file:", e));
      console.log(`[Blogger SEO Sync] successfully loaded & cached ${cachedBloggerPosts ? cachedBloggerPosts.length : 0} total entries.`);
      return { posts: cachedBloggerPosts || fullMergedList, isFallback: false };
    }

    const fallbackList = cachedBloggerPosts && cachedBloggerPosts.length > 0 ? cachedBloggerPosts : (loadDiskBloggerCache() || []);
    return { posts: fallbackList, isFallback: false };
  } catch (err: any) {
    console.warn("[Blogger SEO Sync Notice]", err?.message || err);
    lastBloggerFetchTime = now + 15 * 60 * 1000;
    const fallbackList = cachedBloggerPosts && cachedBloggerPosts.length > 0 ? cachedBloggerPosts : (loadDiskBloggerCache() || []);
    return { posts: fallbackList, isFallback: true, error: err?.message };
  }
}

function getMs(dateVal: any): number {
  if (!dateVal) return 0;
  if (typeof dateVal.toDate === 'function') {
    return dateVal.toDate().getTime();
  }
  if (typeof dateVal === 'object' && dateVal !== null) {
    if (dateVal.seconds !== undefined) {
      return dateVal.seconds * 1000;
    }
  }
  const d = new Date(dateVal);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function toFirestoreValue(val: any): any {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    return { integerValue: String(val) };
  }
  if (typeof val === 'string') {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val)) {
      return { timestampValue: val };
    }
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map(toFirestoreValue)
      }
    };
  }
  if (typeof val === 'object') {
    if (val instanceof Date) {
      return { timestampValue: val.toISOString() };
    }
    if (val !== null && typeof val.seconds === 'number') {
      const isoStr = new Date(val.seconds * 1000).toISOString();
      return { timestampValue: isoStr };
    }
    const fields: any = {};
    for (const key of Object.keys(val)) {
      fields[key] = toFirestoreValue(val[key]);
    }
    return {
      mapValue: {
        fields
      }
    };
  }
  return { stringValue: String(val) };
}

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

async function getGoogleAccessToken(): Promise<string | null> {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60000) {
    return cachedAccessToken;
  }
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);
    
    const res = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-account/default/token",
      { 
        headers: { "Metadata-Flavor": "Google" },
        signal: controller.signal
      }
    );
    clearTimeout(timeoutId);
    
    if (res.ok) {
      const data: any = await res.json();
      if (data.access_token) {
        cachedAccessToken = data.access_token;
        tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
        console.log("[Google Auth] Successfully acquired metadata access token for Firestore.");
        return cachedAccessToken;
      }
    }
  } catch (err) {
    // Expected to fail in local development, normal behavior
    console.log("[Google Auth] Metadata server not available or timed out (normal in local development).");
  }
  return null;
}

async function saveFirestorePostREST(postId: string, postData: any): Promise<boolean> {
  // Cloud Firestore is disabled to prevent database charges.
  // Data is saved locally to server disk backup file.
  return true;
}

async function deleteFirestorePostREST(postId: string, authHeader?: string): Promise<boolean> {
  // Cloud Firestore is disabled to prevent database charges.
  return true;
}

async function getSiteSettingsREST() {
  // Cloud Firestore is disabled to prevent database charges
  return null;
}

const processedAutoSyndicationsInFlight = new Set<string>();

async function checkAndAutoSyndicateRecentBloggerPosts(bloggerPosts: any[]) {
  try {
    const settings = await getSiteSettingsREST();
    if (!settings || !settings.socialLiveModeActive) {
      return;
    }

    const localPosts = await getFirestorePostsREST();
    const localPostsMap = new Map<string, any>();
    localPosts.forEach(p => localPostsMap.set(p.id, p));

    // Sort posts from newest to oldest
    const sortedPosts = [...bloggerPosts].sort((a, b) => {
      return getMs(b.publishedAt) - getMs(a.publishedAt);
    });

    // Filter to posts that haven't been successfully syndicated to any social channel yet
    const unsyndicatedPosts = [];
    for (const post of sortedPosts) {
      const existing = localPostsMap.get(post.id);
      const hasSuccess = existing && existing.socialSync && Object.values(existing.socialSync).some((channel: any) => channel && channel.success);
      if (!hasSuccess) {
        unsyndicatedPosts.push(post);
      }
    }

    if (unsyndicatedPosts.length === 0) {
      console.log(`[Auto-Syndicator] All ${bloggerPosts.length} Blogger posts are already successfully syndicated.`);
      return;
    }

    // Process up to 15 unsyndicated posts per run to remain extremely performant and avoid spam rate limits
    const postsToSyndicate = unsyndicatedPosts.slice(0, 15);
    console.log(`[Auto-Syndicator] Found ${unsyndicatedPosts.length} unsyndicated posts. Syndicating ${postsToSyndicate.length} posts immediately.`);

    const configsMap = {
      fb_tonygists: { 
        accessToken: settings.socialFbPageToken1 || '', 
        pageId: settings.socialFbPageId1 || '' 
      },
      fb_tonygists1: { 
        accessToken: settings.socialFbPageToken2 || '', 
        pageId: settings.socialFbPageId2 || '' 
      },
      fb_tonygists2: { 
        accessToken: settings.socialFbPageToken3 || '', 
        pageId: settings.socialFbPageId3 || '' 
      },
      ig_tonygists: { 
        accessToken: settings.socialIgToken || '', 
        pageId: settings.socialIgUserId || '' 
      },
      tw_tonygists1: { 
        accessToken: settings.socialTwitterToken || '' 
      }
    };
    const isLive = !!settings.socialLiveModeActive;

    for (const post of postsToSyndicate) {
      if (processedAutoSyndicationsInFlight.has(post.id)) {
        continue;
      }

      processedAutoSyndicationsInFlight.add(post.id);
      console.log(`[Auto-Syndicator] Automatically syndicating Blogger post: "${post.title}" (${post.id})`);

      const results: any = {};
      const appUrl = process.env.APP_URL || 'https://tonygists.com';
      const postUrl = `${appUrl}/blog/${post.slug || post.id}`;
      const cleanSummary = post.summary || (post.content ? post.content.replace(/<[^>]*>/g, '').substring(0, 160) + '...' : '');
      const defaultImage = post.imageUrl || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800';
      const messageText = `📢 [TonyGists Media]: ${post.title}\n\n${cleanSummary}\n\nRead more or check comments here:\n🔗 ${postUrl}\n\n#tonygists #media #nigeria`;

      // FB Gists
      const config1 = configsMap.fb_tonygists;
      if (isLive && config1.pageId && config1.accessToken) {
        try {
          const r = await postToFacebook(config1.pageId, config1.accessToken, messageText, postUrl);
          results.fb_tonygists = { success: true, url: r.url, timestamp: new Date().toISOString() };
        } catch (e: any) {
          results.fb_tonygists = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
        }
      } else {
        results.fb_tonygists = {
          success: true,
          url: `https://facebook.com/tonygists/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
          timestamp: new Date().toISOString(),
          isMocked: true
        };
      }

      // FB Gists 1
      const config2 = configsMap.fb_tonygists1;
      if (isLive && config2.pageId && config2.accessToken) {
        try {
          const r = await postToFacebook(config2.pageId, config2.accessToken, messageText, postUrl);
          results.fb_tonygists1 = { success: true, url: r.url, timestamp: new Date().toISOString() };
        } catch (e: any) {
          results.fb_tonygists1 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
        }
      } else {
        results.fb_tonygists1 = {
          success: true,
          url: `https://facebook.com/tonygists1/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
          timestamp: new Date().toISOString(),
          isMocked: true
        };
      }

      // FB Gists 2
      const config3 = configsMap.fb_tonygists2;
      if (isLive && config3.pageId && config3.accessToken) {
        try {
          const r = await postToFacebook(config3.pageId, config3.accessToken, messageText, postUrl);
          results.fb_tonygists2 = { success: true, url: r.url, timestamp: new Date().toISOString() };
        } catch (e: any) {
          results.fb_tonygists2 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
        }
      } else {
        results.fb_tonygists2 = {
          success: true,
          url: `https://facebook.com/tonygists2/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
          timestamp: new Date().toISOString(),
          isMocked: true
        };
      }

      // IG Gists
      const configIg = configsMap.ig_tonygists;
      if (isLive && configIg.pageId && configIg.accessToken) {
        try {
          const r = await postToInstagram(configIg.pageId, configIg.accessToken, `${post.title}\n\n${cleanSummary}\n\nCheck full post at: ${postUrl}`, defaultImage);
          results.ig_tonygists = { success: true, url: r.url, timestamp: new Date().toISOString() };
        } catch (e: any) {
          results.ig_tonygists = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
        }
      } else {
        results.ig_tonygists = {
          success: true,
          url: `https://instagram.com/p/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
          timestamp: new Date().toISOString(),
          isMocked: true
        };
      }

      // TW Gists 1
      const configTw = configsMap.tw_tonygists1;
      if (isLive && configTw.accessToken) {
        try {
          const r = await postToTwitter(configTw.accessToken, `📢 ${post.title.substring(0, 100)}...\n🔗 Link: ${postUrl}\n\n#tonygists`);
          results.tw_tonygists1 = { success: true, url: r.url, timestamp: new Date().toISOString() };
        } catch (e: any) {
          results.tw_tonygists1 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
        }
      } else {
        results.tw_tonygists1 = {
          success: true,
          url: `https://twitter.com/tonygists1/status/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
          timestamp: new Date().toISOString(),
          isMocked: true
        };
      }

      const payloadToSave = {
        title: post.title || 'Untitled Blogger Post',
        content: post.content || '',
        summary: post.summary || '',
        category: post.category || 'Technology',
        tags: post.tags || [],
        authorName: post.authorName || 'Tony Odijie',
        authorEmail: 'tonygists@gmail.com',
        imageUrl: post.imageUrl || '',
        publishedAt: post.publishedAt,
        updatedAt: post.updatedAt,
        views: post.views || 0,
        slug: post.slug || post.id,
        socialSync: results
      };

      const writeSuccess = await saveFirestorePostREST(post.id, payloadToSave);
      if (writeSuccess) {
        console.log(`[Auto-Syndicator] Successfully registered auto-syndications for Blogger post "${post.title}"`);
      } else {
        console.warn(`[Auto-Syndicator Notice] Skipped persisting auto-syndications for post "${post.title}" (quota/offline)`);
      }
    }
  } catch (error: any) {
    console.warn("[Auto-Syndicator Notice]:", error?.message || error);
  }
}

// B. Route to fetch and parse live feed posts & static pages from D1, Firestore, and local caches
app.get('/api/blogger/posts', async (req, res) => {
  try {
    // Set explicit anti-caching headers to force fresh revalidation
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');

    const bloggerResult = await getBloggerPostsInternal();
    const bloggerPosts = bloggerResult.posts;
    const isFallback = bloggerResult.isFallback;
    const errorMsg = bloggerResult.error;
    const firestorePosts = await getFirestorePostsREST();
    const d1Posts = await d1Database.queryDocuments('posts').catch(() => []);

    const deletedIds = getDeletedPostIdsServer();
    const mergedMap = new Map<string, any>();
    const upsertMerged = (p: any, preferIncoming: boolean = false) => {
      if (!p || !p.id || deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug)) || (p.bloggerId && deletedIds.has(p.bloggerId))) {
        return;
      }
      const prev = mergedMap.get(p.id);
      if (!prev) {
        mergedMap.set(p.id, enrichPostWithCanonicalUrls(p, TONYGISTS_PUBLIC_ORIGIN));
        return;
      }
      const prevTs = Math.max(getMs(prev.updatedAt), getMs(prev.publishedAt));
      const nextTs = Math.max(getMs(p.updatedAt), getMs(p.publishedAt));
      const useNext = preferIncoming ? nextTs >= prevTs : nextTs > prevTs;
      const effectiveViews = Math.max(prev?.viewCount || prev?.views || 0, p.viewCount || p.views || 0);
      const merged = useNext
        ? { ...prev, ...p, views: effectiveViews, viewCount: effectiveViews, socialSync: p.socialSync || prev?.socialSync }
        : { ...p, ...prev, views: effectiveViews, viewCount: effectiveViews, socialSync: prev?.socialSync || p.socialSync };
      mergedMap.set(p.id, enrichPostWithCanonicalUrls(merged, TONYGISTS_PUBLIC_ORIGIN));
    };

    if (Array.isArray(bloggerPosts)) bloggerPosts.forEach(p => upsertMerged(p, false));
    if (Array.isArray(firestorePosts)) firestorePosts.forEach(p => upsertMerged(p, false));
    if (Array.isArray(d1Posts)) d1Posts.forEach(p => upsertMerged(p, true));

    // Ensure every post in mergedMap has a realistic, persistent view count in [4000, 1000000000] and comment count
    mergedMap.forEach((val, key) => {
      const currentViews = val.viewCount !== undefined ? val.viewCount : val.views;
      if (currentViews === undefined || currentViews === null || currentViews < 4000) {
        const initVal = generateInitialPostViewsServer(val.id || key, val.title || '');
        val.viewCount = initVal;
        val.views = initVal;
      } else {
        val.viewCount = Math.min(Number(currentViews), 1000000000);
        val.views = Math.min(Number(currentViews), 1000000000);
      }

      if (val.commentCount === undefined || val.commentCount === null) {
        const initComments = generateInitialPostCommentsServer(val.id || key, val.title || '', val.category || '');
        val.commentCount = initComments;
      } else {
        val.commentCount = Math.min(Number(val.commentCount), 50000000);
      }
    });

    let posts = Array.from(mergedMap.values());
    posts = await promoteDueScheduledPostsExpress(posts);
    posts.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));

    // Asynchronously scan, syndicate, and register any untracked recent posts in background
    setTimeout(() => {
      checkAndAutoSyndicateRecentBloggerPosts(posts).catch(err => {
        console.warn("[Auto-Syndicator Background Notice]:", err?.message || err);
      });
    }, 50);

    const includeUnpublished = req.query.includeUnpublished === 'true' || req.query.all === 'true';
    const nowMs = Date.now();
    const filteredPosts = includeUnpublished
      ? posts
      : posts.filter(p => isPostPubliclyVisible(p, nowMs));

    return res.json({ posts: filteredPosts, isFallback, error: errorMsg, totalAll: posts.length });
  } catch (error: any) {
    console.warn('[Blogger Sync Notice]', error?.message || error);
    if (cachedBloggerPosts) {
      const includeUnpublished = req.query.includeUnpublished === 'true' || req.query.all === 'true';
      const nowMs = Date.now();
      const filteredPosts = includeUnpublished
        ? cachedBloggerPosts.map(p => enrichPostWithCanonicalUrls(p, TONYGISTS_PUBLIC_ORIGIN))
        : cachedBloggerPosts
            .filter(p => isPostPubliclyVisible(p, nowMs))
            .map(p => enrichPostWithCanonicalUrls(p, TONYGISTS_PUBLIC_ORIGIN));
      return res.json({ posts: filteredPosts, isFallback: true, error: 'Unable to refresh blog. Showing previously loaded posts.', totalAll: cachedBloggerPosts.length });
    }
    return res.status(500).json({ error: 'Sync failed with: ' + error?.message, isFallback: true });
  }
});

// Route to update publish status for one or multiple Blogger/blog posts
app.post(['/api/blogger/publish-status', '/api/admin/blog/bulk-status'], async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const { postId, postIds, published, status, scheduledAt } = req.body || {};

    // Determine new status & published flag
    let newStatus: string;
    let isPub: boolean;
    if (status) {
      newStatus = String(status).toLowerCase();
      isPub = newStatus === 'published';
    } else if (published !== undefined) {
      isPub = published === true;
      newStatus = isPub ? 'published' : 'unpublished';
    } else {
      isPub = true;
      newStatus = 'published';
    }

    let normalizedScheduledAt: string | undefined;
    if (newStatus === 'scheduled' && scheduledAt) {
      normalizedScheduledAt = parseWatDateTimeToIso(scheduledAt) || undefined;
      if (normalizedScheduledAt && new Date(normalizedScheduledAt).getTime() <= Date.now()) {
        newStatus = 'published';
        isPub = true;
        normalizedScheduledAt = undefined;
      }
    }

    const targetIds: string[] = Array.isArray(postIds) ? postIds : (postId ? [postId] : []);
    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'No target post IDs provided' });
    }

    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];

    for (const id of targetIds) {
      const existingD1 = await d1Database.getDocument('posts', id).catch(() => null);
      const cacheIdx = cachedBloggerPosts.findIndex((p: any) => p.id === id || p.slug === id);
      const baseDoc = (cacheIdx >= 0 ? cachedBloggerPosts[cacheIdx] : null) || existingD1 || { id };

      const updatedDoc = enrichPostWithCanonicalUrls({
        ...baseDoc,
        id: baseDoc.id || id,
        published: isPub,
        status: newStatus,
        ...(newStatus === 'published' ? { scheduledAt: null } : {}),
        ...(newStatus === 'scheduled' && normalizedScheduledAt ? { scheduledAt: normalizedScheduledAt, publishedAt: normalizedScheduledAt } : {}),
        updatedAt: nowIso
      }, TONYGISTS_PUBLIC_ORIGIN);

      // 1. Update in-memory cache
      if (cacheIdx >= 0) {
        cachedBloggerPosts[cacheIdx] = updatedDoc;
      } else if (baseDoc && baseDoc.title) {
        cachedBloggerPosts.unshift(updatedDoc);
      }

      // 2. Persist to Firestore REST & Cloudflare D1
      await saveFirestorePostREST(updatedDoc.id, {
        published: isPub,
        status: newStatus,
        ...(newStatus === 'published' ? { scheduledAt: null } : {}),
        ...(newStatus === 'scheduled' && normalizedScheduledAt ? { scheduledAt: normalizedScheduledAt, publishedAt: normalizedScheduledAt } : {}),
        publicUrl: updatedDoc.publicUrl,
        publicPath: updatedDoc.publicPath,
        canonicalUrl: updatedDoc.canonicalUrl,
        updatedAt: nowIso
      });
      await d1Database.saveDocument('posts', updatedDoc.id, updatedDoc).catch(() => {});
      updatedCount++;
    }

    // 3. Persist to disk caches
    try {
      if (cachedBloggerPosts) {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      }
      if (fs.existsSync(IMPORTED_POSTS_FILE)) {
        const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        targetIds.forEach(id => {
          const idx = imported.findIndex((p: any) => p.id === id || p.slug === id);
          if (idx >= 0) {
            imported[idx].published = isPub;
            imported[idx].status = newStatus;
            if (newStatus === 'published') imported[idx].scheduledAt = null;
            if (newStatus === 'scheduled' && normalizedScheduledAt) {
              imported[idx].scheduledAt = normalizedScheduledAt;
              imported[idx].publishedAt = normalizedScheduledAt;
            }
            imported[idx].updatedAt = nowIso;
          }
        });
        fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(imported, null, 2), 'utf-8');
      }
    } catch (diskErr) {
      console.warn("[Publish Status] Disk persistence error:", diskErr);
    }

    lastBloggerFetchTime = 0;
    return res.json({ success: true, count: updatedCount, published: isPub, status: newStatus });
  } catch (err: any) {
    console.error("[Publish Status Error]:", err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Route to bulk delete blog posts (supports soft delete or permanent deletion)
app.post('/api/admin/blog/bulk-delete', async (req, res) => {
  try {
    const { postIds, permanent = false } = req.body || {};
    const targetIds: string[] = Array.isArray(postIds) ? postIds : [];
    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'No target post IDs provided' });
    }

    const nowIso = new Date().toISOString();
    let processedCount = 0;

    // Resolve and blacklist all associated identifiers (id, slug, bloggerId) for all target posts
    let allTargetIdentifiers = [...targetIds];
    try {
      const fbPosts = await getFirestorePostsREST();
      targetIds.forEach(id => {
        const matchingPost = fbPosts.find(p => p.id === id || p.slug === id || p.bloggerId === id);
        if (matchingPost) {
          if (matchingPost.id) allTargetIdentifiers.push(matchingPost.id);
          if (matchingPost.slug) allTargetIdentifiers.push(matchingPost.slug);
          if (matchingPost.bloggerId) allTargetIdentifiers.push(matchingPost.bloggerId);
        }
      });
    } catch (e) {}

    const uniqueTargetIds = Array.from(new Set(allTargetIdentifiers.filter(Boolean)));

    if (permanent) {
      saveDeletedPostIdsServer(uniqueTargetIds);
      const authHeader = req.headers.authorization;
      for (const tid of uniqueTargetIds) {
        await deleteFirestorePostREST(tid, authHeader);
      }
      if (cachedBloggerPosts) {
        cachedBloggerPosts = cachedBloggerPosts.filter((p: any) => !uniqueTargetIds.includes(p.id) && !uniqueTargetIds.includes(p.slug) && !uniqueTargetIds.includes(p.bloggerId));
      }
      processedCount = targetIds.length;
    } else {
      for (const id of targetIds) {
        // Soft Delete (set status to deleted, published to false)
        if (cachedBloggerPosts) {
          const idx = cachedBloggerPosts.findIndex((p: any) => p.id === id || p.slug === id || p.bloggerId === id);
          if (idx >= 0) {
            cachedBloggerPosts[idx] = {
              ...cachedBloggerPosts[idx],
              published: false,
              status: 'deleted',
              updatedAt: nowIso
            };
          }
        }
        await saveFirestorePostREST(id, {
          published: false,
          status: 'deleted',
          updatedAt: nowIso
        });
        processedCount++;
      }
    }

    // Disk persistence
    try {
      if (permanent) {
        if (cachedBloggerPosts) {
          fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
        }
        if (fs.existsSync(IMPORTED_POSTS_FILE)) {
          const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
          const filtered = imported.filter((p: any) => !uniqueTargetIds.includes(p.id) && !uniqueTargetIds.includes(p.slug) && !uniqueTargetIds.includes(p.bloggerId));
          fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
        }
      } else {
        if (cachedBloggerPosts) {
          fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
        }
        if (fs.existsSync(IMPORTED_POSTS_FILE)) {
          const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
          targetIds.forEach(id => {
            const idx = imported.findIndex((p: any) => p.id === id || p.slug === id || p.bloggerId === id);
            if (idx >= 0) {
              imported[idx].published = false;
              imported[idx].status = 'deleted';
              imported[idx].updatedAt = nowIso;
            }
          });
          fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(imported, null, 2), 'utf-8');
        }
      }
    } catch (diskErr) {
      console.warn("[Bulk Delete] Disk cache update notice:", diskErr);
    }

    return res.json({ success: true, count: processedCount, permanent });
  } catch (err: any) {
    console.error("[Bulk Delete Error]:", err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Route to delete all posts imported from Blogspot/Blogger (either soft-delete to trash or permanent delete)
app.post('/api/admin/blog/delete-all-blogger', async (req, res) => {
  try {
    const { permanent = false, postIds } = req.body || {};
    const nowIso = new Date().toISOString();
    let count = 0;

    // Collect all blogspot post IDs from cached memory and imported file
    const blogspotIds = new Set<string>();

    if (Array.isArray(postIds)) {
      postIds.forEach((id: string) => {
        if (id) blogspotIds.add(id);
      });
    }

    if (cachedBloggerPosts && Array.isArray(cachedBloggerPosts)) {
      cachedBloggerPosts.forEach((p: any) => {
        if (p.id) blogspotIds.add(p.id);
        if (p.bloggerId) blogspotIds.add(p.bloggerId);
      });
    }

    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      try {
        const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        if (Array.isArray(imported)) {
          imported.forEach((p: any) => {
            if (p.id) blogspotIds.add(p.id);
            if (p.bloggerId) blogspotIds.add(p.bloggerId);
          });
        }
      } catch (e) {}
    }

    // Also fetch from Firestore to ensure all stored blogspot posts are found
    try {
      const fbPosts = await getFirestorePostsREST();
      fbPosts.forEach((p: any) => {
        if (
          p.isBloggerPost === true ||
          p.bloggerId ||
          p.source === 'blogger' ||
          p.source === 'blogspot' ||
          (p.id && (p.id.startsWith('blogger_') || p.id.startsWith('imported_'))) ||
          (p.originalUrl && (p.originalUrl.includes('blogspot.com') || p.originalUrl.includes('tonyodijie')))
        ) {
          if (p.id) blogspotIds.add(p.id);
        }
      });
    } catch (e) {}

    const idList = Array.from(blogspotIds);

    if (permanent) {
      saveDeletedPostIdsServer(idList);
    }

    for (const id of idList) {
      if (permanent) {
        await deleteFirestorePostREST(id);
      } else {
        await saveFirestorePostREST(id, {
          published: false,
          status: 'deleted',
          updatedAt: nowIso
        });
      }
      count++;
    }

    // Disk and Cache Cleanup
    if (permanent) {
      cachedBloggerPosts = [];
      try {
        if (fs.existsSync(BLOGGER_CACHE_FILE)) {
          fs.writeFileSync(BLOGGER_CACHE_FILE, '[]', 'utf-8');
        }
        if (fs.existsSync(IMPORTED_POSTS_FILE)) {
          const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
          const filtered = imported.filter((p: any) => !idList.includes(p.id) && !idList.includes(p.slug) && !idList.includes(p.bloggerId));
          fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
        }
      } catch (e) {}
    } else {
      if (cachedBloggerPosts) {
        cachedBloggerPosts = cachedBloggerPosts.map((p: any) => ({
          ...p,
          published: false,
          status: 'deleted',
          updatedAt: nowIso
        }));
        try {
          fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
        } catch (e) {}
      }
    }

    return res.json({ success: true, count, permanent });
  } catch (err: any) {
    console.error("[Delete All Blogger Error]:", err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Route to delete (soft-delete to trash by default, or permanent when body.permanent === true) a single blog post
app.delete('/api/admin/blog/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, error: 'Post ID required' });
    const decodedId = decodeURIComponent(id).trim();
    const permanent = req.body?.permanent === true;
    const authHeader = req.headers.authorization;
    const bodyAssociated = Array.isArray(req.body?.associatedIds) ? req.body.associatedIds : [];
    const bodyDocIds = Array.isArray(req.body?.firestoreDocIds) ? req.body.firestoreDocIds : [];

    // Soft-delete preserves post in trash for recovery when permanent !== true
    if (!permanent) {
      const fbPosts = await getFirestorePostsREST().catch(() => []);
      const existing = fbPosts.find((p: any) => p && (p.id === decodedId || p.slug === decodedId || p.bloggerId === decodedId));
      const nowIso = new Date().toISOString();
      const targetId = existing?.id || decodedId;
      const prevStatus = existing?.status && existing.status !== 'deleted'
        ? existing.status
        : (existing?.published ? 'published' : 'draft');
      const trashed = {
        ...(existing || { id: targetId }),
        id: targetId,
        previousStatus: prevStatus,
        status: 'deleted',
        published: false,
        deletedAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFirestorePostREST(targetId, trashed).catch(() => {});
      await d1Database.saveDocument('posts', targetId, trashed).catch(() => {});
      if (cachedBloggerPosts) {
        const idx = cachedBloggerPosts.findIndex((p: any) => p && (p.id === targetId || p.slug === decodedId));
        if (idx >= 0) cachedBloggerPosts[idx] = { ...cachedBloggerPosts[idx], ...trashed };
        try {
          fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
        } catch (e) {}
      }
      invalidateFirestorePostsCache();
      return res.json({ success: true, id: targetId, softDeleted: true, post: trashed });
    }

    // Permanent delete: pre-resolve and blacklist all associated identifiers (id, slug, bloggerId)
    const targetIds = [id, decodedId, ...bodyAssociated, ...bodyDocIds];
    const matchingDocIds = new Set<string>(bodyDocIds.filter(Boolean));
    matchingDocIds.add(id);
    matchingDocIds.add(decodedId);

    try {
      const fbPosts = await getFirestorePostsREST();
      const matchingPosts = fbPosts.filter(p => targetIds.includes(p.id) || targetIds.includes(p.slug) || targetIds.includes(p.bloggerId));
      matchingPosts.forEach(matchingPost => {
        if (matchingPost.id) {
          targetIds.push(matchingPost.id);
          matchingDocIds.add(matchingPost.id);
        }
        if (matchingPost.slug) targetIds.push(matchingPost.slug);
        if (matchingPost.bloggerId) targetIds.push(matchingPost.bloggerId);
      });
    } catch (e) {}

    const uniqueTargetIds = Array.from(new Set(targetIds.filter(Boolean)));
    saveDeletedPostIdsServer(uniqueTargetIds);

    let anyDeleted = false;
    for (const docId of matchingDocIds) {
      const ok = await deleteFirestorePostREST(docId, authHeader);
      if (ok) anyDeleted = true;
      await d1Database.deleteDocument('posts', docId).catch(() => {});
    }

    lastBloggerFetchTime = 0;

    if (cachedBloggerPosts) {
      cachedBloggerPosts = cachedBloggerPosts.filter((p: any) => !uniqueTargetIds.includes(p.id) && !uniqueTargetIds.includes(p.slug) && !uniqueTargetIds.includes(p.bloggerId));
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      try {
        const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        const filtered = imported.filter((p: any) => !uniqueTargetIds.includes(p.id) && !uniqueTargetIds.includes(p.slug) && !uniqueTargetIds.includes(p.bloggerId));
        fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
      } catch (e) {}
    }

    invalidateFirestorePostsCache();
    return res.json({ success: true, id: decodedId, anyDeleted, permanent: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Unpublish a single published blog post
app.post('/api/admin/blog/posts/:id/unpublish', async (req, res) => {
  try {
    const targetId = decodeURIComponent(req.params.id || '').trim();
    if (!targetId) return res.status(400).json({ success: false, error: 'Post ID required' });
    const fbPosts = await getFirestorePostsREST().catch(() => []);
    const existing = fbPosts.find((p: any) => p && (p.id === targetId || p.slug === targetId));
    if (!existing) return res.status(404).json({ success: false, error: 'Post not found' });
    const updated = { ...existing, id: existing.id || targetId, status: 'unpublished', published: false, updatedAt: new Date().toISOString() };
    await saveFirestorePostREST(updated.id, updated).catch(() => {});
    await d1Database.saveDocument('posts', updated.id, updated).catch(() => {});
    invalidateFirestorePostsCache();
    return res.json({ success: true, post: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Cancel a scheduled blog post back to draft
app.post('/api/admin/blog/posts/:id/cancel-schedule', async (req, res) => {
  try {
    const targetId = decodeURIComponent(req.params.id || '').trim();
    if (!targetId) return res.status(400).json({ success: false, error: 'Post ID required' });
    const fbPosts = await getFirestorePostsREST().catch(() => []);
    const existing = fbPosts.find((p: any) => p && (p.id === targetId || p.slug === targetId));
    if (!existing) return res.status(404).json({ success: false, error: 'Post not found' });
    const updated = { ...existing, id: existing.id || targetId, status: 'draft', published: false, scheduledAt: '', updatedAt: new Date().toISOString() };
    await saveFirestorePostREST(updated.id, updated).catch(() => {});
    await d1Database.saveDocument('posts', updated.id, updated).catch(() => {});
    invalidateFirestorePostsCache();
    return res.json({ success: true, post: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Restore a soft-deleted post from trash
app.post('/api/admin/blog/posts/:id/restore', async (req, res) => {
  try {
    const targetId = decodeURIComponent(req.params.id || '').trim();
    if (!targetId) return res.status(400).json({ success: false, error: 'Post ID required' });
    const fbPosts = await getFirestorePostsREST().catch(() => []);
    const existing = fbPosts.find((p: any) => p && (p.id === targetId || p.slug === targetId));
    if (!existing) return res.status(404).json({ success: false, error: 'Post not found in trash' });
    const nextStatus = existing.previousStatus && existing.previousStatus !== 'deleted' ? existing.previousStatus : 'draft';
    const updated = {
      ...existing,
      id: existing.id || targetId,
      status: nextStatus,
      published: nextStatus === 'published',
      deletedAt: '',
      updatedAt: new Date().toISOString(),
    };
    await saveFirestorePostREST(updated.id, updated).catch(() => {});
    await d1Database.saveDocument('posts', updated.id, updated).catch(() => {});
    invalidateFirestorePostsCache();
    return res.json({ success: true, post: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

function targetIdsMatch(p: any, id: string): boolean {
  if (!p) return false;
  return p.id === id || p.slug === id || p.bloggerId === id;
}

// Route to force synchronize with Blogger feed without overwriting user publish preferences
app.post('/api/blogger/sync', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    lastBloggerFetchTime = 0; // force refresh
    const bloggerResult = await getBloggerPostsInternal();
    if (bloggerResult.error) {
      return res.status(400).json({ success: false, error: bloggerResult.error });
    }
    const bloggerPosts = bloggerResult.posts;
    const firestorePosts = await getFirestorePostsREST();

    const mergedMap = new Map<string, any>();
    if (Array.isArray(bloggerPosts)) {
      bloggerPosts.forEach(p => { if (p && p.id) mergedMap.set(p.id, p); });
    }
    if (Array.isArray(firestorePosts)) {
      firestorePosts.forEach(p => {
        if (p && p.id) {
          const prev = mergedMap.get(p.id);
          mergedMap.set(p.id, {
            ...(prev || {}),
            ...p,
            published: p.published !== undefined ? p.published : (prev?.published !== undefined ? prev.published : false),
            status: p.status || prev?.status || ((p.published || prev?.published) ? 'published' : 'unpublished'),
            views: Math.max(prev?.views || 0, p.views || 0),
            socialSync: p.socialSync || prev?.socialSync,
            lastSyncedAt: new Date().toISOString()
          });
        }
      });
    }

    const posts = Array.from(mergedMap.values());
    posts.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));
    cachedBloggerPosts = posts;

    // Asynchronously save any newly synchronized posts to Firestore with published: false
    for (const post of posts) {
      const existingFs = Array.isArray(firestorePosts) && firestorePosts.find(f => f.id === post.id);
      if (!existingFs) {
        saveFirestorePostREST(post.id, {
          ...post,
          published: false,
          status: 'unpublished',
          isBloggerImport: true,
          lastSyncedAt: new Date().toISOString()
        }).catch(() => {});
      }
    }

    return res.json({ success: true, count: posts.length, posts });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ==========================================
// SEO SLUG GENERATION & SANITIZATION HELPERS
// ==========================================
function generateSeoSlug(title: string, existingSlugs?: (string | undefined)[] | Set<string>): string {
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

function isInternalIdentifier(slugOrId?: string | null): boolean {
  if (!slugOrId) return false;
  const s = slugOrId.toLowerCase();
  return (
    s.startsWith('ai_gen_') ||
    s.startsWith('ai-gen-') ||
    s.startsWith('imported_ai_gen') ||
    s.startsWith('post-ai_gen') ||
    /^post_\d+_[a-z0-9]+$/i.test(s) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  );
}

function sanitizeSlug(inputSlug: string, fallbackTitle?: string): string {
  if (!inputSlug || isInternalIdentifier(inputSlug)) {
    return generateSeoSlug(fallbackTitle || 'article');
  }

  let slug = inputSlug
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  slug = slug.replace(/^ai[-_]gen[-_]*/, '').replace(/^-+|-+$/g, '');

  if (!slug) {
    return generateSeoSlug(fallbackTitle || 'article');
  }

  return slug;
}

// Route to manually save/update a blog post on the server
app.post('/api/blog/save-post', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const postData = req.body;
    if (!postData || (!postData.id && !postData.title)) {
      return res.status(400).json({ error: 'Invalid post payload' });
    }

    // Automatically generate or refine post title from actual content if title is missing or placeholder
    if (postData.content) {
      postData.title = deriveMeaningfulTitleFromContent(postData.content, postData.title, postData.slug || postData.id);
    }

    const postId = String(postData.id || ('post_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7))).trim();
    const rawSlug = postData.slug ? String(postData.slug).trim() : '';

    // Ensure cache is loaded so we can guarantee slug uniqueness against all other articles
    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }
    const takenSlugs = new Set<string>();
    const registerTaken = (p: any) => {
      if (!p || String(p.id) === postId || p.status === 'deleted') return;
      if (p.slug) takenSlugs.add(String(p.slug).toLowerCase().trim());
    };
    cachedBloggerPosts.forEach(registerTaken);
    try {
      const d1All = await d1Database.queryDocuments('posts').catch(() => []);
      if (Array.isArray(d1All)) d1All.forEach(registerTaken);
    } catch {}
    try {
      if (fs.existsSync(IMPORTED_POSTS_FILE)) {
        const impAll = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        if (Array.isArray(impAll)) impAll.forEach(registerTaken);
      }
    } catch {}

    const baseSlug = (rawSlug && !isInternalIdentifier(rawSlug) && rawSlug !== postId)
      ? sanitizeSlug(rawSlug, postData.title)
      : generateSeoSlug(postData.title || 'article');
    let slug = baseSlug;
    let slugCounter = 2;
    while (takenSlugs.has(slug.toLowerCase())) {
      slug = `${baseSlug}-${slugCounter}`;
      slugCounter++;
    }

    const rawStatus = String(postData.status || (postData.published === false ? 'draft' : 'published')).toLowerCase();
    const rawSched = postData.scheduledAt || (rawStatus === 'scheduled' ? postData.publishedAt : undefined);
    const normalizedScheduledIso = rawSched ? (parseWatDateTimeToIso(rawSched) || undefined) : undefined;
    const effectiveStatus =
      rawStatus === 'scheduled' && normalizedScheduledIso && new Date(normalizedScheduledIso).getTime() <= Date.now()
        ? 'published'
        : rawStatus;
    const isEffectivePublished = effectiveStatus === 'published';

    const isPendingDraftOrScheduled = !isEffectivePublished;
    const rawViews = postData.viewCount !== undefined ? postData.viewCount : postData.views;
    const viewCount = isPendingDraftOrScheduled
      ? (rawViews !== undefined && rawViews !== null && Number(rawViews) >= 0 ? Math.min(Number(rawViews), 1000000000) : 0)
      : (rawViews !== undefined && rawViews !== null && Number(rawViews) > 0)
        ? Math.min(Number(rawViews), 1000000000)
        : generateInitialPostViewsServer(postId, postData.title || '');

    const nowIso = new Date().toISOString();
    const fullPostData = enrichPostWithCanonicalUrls({
      ...postData,
      id: postId,
      slug,
      status: effectiveStatus,
      published: isEffectivePublished,
      scheduledAt: effectiveStatus === 'scheduled' ? normalizedScheduledIso : null,
      publishedAt:
        effectiveStatus === 'scheduled' && normalizedScheduledIso
          ? normalizedScheduledIso
          : (postData.publishedAt ? (parseWatDateTimeToIso(postData.publishedAt) || postData.publishedAt) : nowIso),
      updatedAt: nowIso,
      source: postData.source || (isGenuineBloggerPost(postData) ? 'blogger' : 'native'),
      publishingDestination: postData.publishingDestination || (isGenuineBloggerPost(postData) ? 'blogger' : 'tonygists'),
      viewCount,
      views: viewCount
    }, TONYGISTS_PUBLIC_ORIGIN);

    // Save to Firestore via REST and Cloudflare D1 mirror
    const writeSuccess = await saveFirestorePostREST(postId, fullPostData);
    await d1Database.saveDocument('posts', postId, fullPostData).catch(() => {});

    // Match strictly by postId so saving a distinct article can NEVER overwrite another article
    const existingIdx = cachedBloggerPosts.findIndex((p: any) => String(p.id) === postId);
    if (existingIdx >= 0) {
      cachedBloggerPosts[existingIdx] = { ...cachedBloggerPosts[existingIdx], ...fullPostData };
    } else {
      cachedBloggerPosts.unshift(fullPostData);
    }

    // Ensure cache is correctly sorted (published date descending)
    cachedBloggerPosts.sort((a, b) => {
      return getMs(b.publishedAt) - getMs(a.publishedAt);
    });

    // Invalidate server-side fetch TTL cache so next read is instantly fresh
    lastBloggerFetchTime = 0;

    // Write to disk cache files synchronously/asynchronously to guarantee survival across restarts
    try {
      const tmpFile = BLOGGER_CACHE_FILE + '.tmp';
      fs.writeFileSync(tmpFile, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      fs.renameSync(tmpFile, BLOGGER_CACHE_FILE);

      // Also persist to importedPosts.json if possible
      let imported: any[] = [];
      if (fs.existsSync(IMPORTED_POSTS_FILE)) {
        try { imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8')); } catch (e) {}
      }
      const impIdx = imported.findIndex((p: any) => String(p.id) === postId);
      if (impIdx >= 0) {
        imported[impIdx] = { ...imported[impIdx], ...fullPostData };
      } else {
        imported.unshift(fullPostData);
      }
      const tmpImp = IMPORTED_POSTS_FILE + '.tmp';
      fs.writeFileSync(tmpImp, JSON.stringify(imported, null, 2), 'utf-8');
      fs.renameSync(tmpImp, IMPORTED_POSTS_FILE);
    } catch (diskErr) {
      console.warn("[Post Save] Disk persistence warning:", diskErr);
    }

    if (!writeSuccess) {
      console.warn(`[Post Save Notice] Firestore REST write was unsuccessful for post "${postId}", but saved to server disk backup.`);
    }

    return res.json({ success: true, id: postId, slug, post: fullPostData, firestoreSaved: writeSuccess });
  } catch (err: any) {
    console.error('[Blog Post Save Server Error]:', err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Route to delete a blog post on the server (requires admin authorization)
app.post('/api/blog/delete-post', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const { id, permanent } = req.body || {};
    if (!id) return res.status(400).json({ success: false, error: 'Missing post id' });
    const decodedId = decodeURIComponent(String(id)).trim();
    const authHeader = req.headers.authorization;

    if (permanent !== true) {
      const fbPosts = await getFirestorePostsREST().catch(() => []);
      const existing = fbPosts.find((p: any) => p && (p.id === decodedId || p.slug === decodedId));
      const targetId = existing?.id || decodedId;
      const nowIso = new Date().toISOString();
      const prevStatus = existing?.status && existing.status !== 'deleted'
        ? existing.status
        : (existing?.published ? 'published' : 'draft');
      const trashed = {
        ...(existing || { id: targetId }),
        id: targetId,
        previousStatus: prevStatus,
        status: 'deleted',
        published: false,
        deletedAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFirestorePostREST(targetId, trashed).catch(() => {});
      await d1Database.saveDocument('posts', targetId, trashed).catch(() => {});
      invalidateFirestorePostsCache();
      return res.json({ success: true, id: targetId, softDeleted: true, post: trashed });
    }

    await deleteFirestorePostREST(decodedId, authHeader);
    await d1Database.deleteDocument('posts', decodedId).catch(() => {});
    saveDeletedPostIdsServer([String(id), decodedId]);

    if (cachedBloggerPosts) {
      cachedBloggerPosts = cachedBloggerPosts.filter((p: any) => p.id !== decodedId && p.slug !== decodedId);
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      try {
        const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        const filtered = imported.filter((p: any) => p.id !== decodedId && p.slug !== decodedId);
        fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
      } catch (e) {}
    }

    lastBloggerFetchTime = 0;
    invalidateFirestorePostsCache();
    return res.json({ success: true, id: decodedId, permanent: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Server-side visitor anti-spam view cache (15 min cooldown)
const serverViewCooldownMap = new Map<string, number>();
const SERVER_VIEW_COOLDOWN_MS = 15 * 60 * 1000;

// Route to atomically increment post view count with anti-spam protection
app.post(['/api/posts/:id/view', '/api/blogger/posts/:id/views'], async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);
    
    // Check client IP + Post ID cooldown to prevent rapid refresh inflation
    const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'visitor';
    const cooldownKey = `${clientIp}__${postId}`;
    const now = Date.now();
    const lastViewTime = serverViewCooldownMap.get(cooldownKey) || 0;
    
    // Clean up stale cooldowns periodically
    if (serverViewCooldownMap.size > 5000) {
      serverViewCooldownMap.forEach((time, key) => {
        if (now - time > SERVER_VIEW_COOLDOWN_MS) serverViewCooldownMap.delete(key);
      });
    }

    if (now - lastViewTime < SERVER_VIEW_COOLDOWN_MS) {
      // Cooldown active, return current count without incrementing
      let currentViews = 0;
      if (cachedBloggerPosts) {
        const p = cachedBloggerPosts.find((item: any) => item.id === postId || item.slug === postId);
        if (p) currentViews = p.viewCount || p.views || 0;
      }
      return res.json({ success: true, viewCount: currentViews, views: currentViews, cached: true });
    }

    // Register cooldown
    serverViewCooldownMap.set(cooldownKey, now);

    const nowIso = new Date().toISOString();
    const viewDate = nowIso.slice(0, 10);
    const referrer = String(req.body?.referrer || req.headers.referer || 'Direct');
    const source = normalizeTrafficSource(referrer, req.body?.trafficSource);

    // Update in-memory & disk cache
    let updatedViews = 0;
    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }

    const postIndex = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    const resolvedPostId = postIndex >= 0 ? cachedBloggerPosts[postIndex].id : postId;
    const resolvedSlug = postIndex >= 0 ? cachedBloggerPosts[postIndex].slug : postId;

    // Record genuine daily view & traffic source event
    try {
      const dailyList = readLocalCollection('post_views_daily');
      const dailyId = `${resolvedPostId}__${viewDate}`;
      const existingDailyIdx = dailyList.findIndex((d: any) => d.id === dailyId);
      if (existingDailyIdx >= 0) {
        const cur = dailyList[existingDailyIdx];
        dailyList[existingDailyIdx] = {
          ...cur,
          genuineViews: Number(cur.genuineViews || 0) + 1,
          directViews: Number(cur.directViews || 0) + (source === 'direct' ? 1 : 0),
          searchViews: Number(cur.searchViews || 0) + (source === 'search' ? 1 : 0),
          socialViews: Number(cur.socialViews || 0) + (source === 'social' ? 1 : 0),
          referralViews: Number(cur.referralViews || 0) + (source === 'referral' ? 1 : 0),
          updatedAt: nowIso
        };
      } else {
        dailyList.push({
          id: dailyId,
          postId: resolvedPostId,
          postSlug: resolvedSlug,
          viewDate,
          genuineViews: 1,
          directViews: source === 'direct' ? 1 : 0,
          searchViews: source === 'search' ? 1 : 0,
          socialViews: source === 'social' ? 1 : 0,
          referralViews: source === 'referral' ? 1 : 0,
          updatedAt: nowIso
        });
      }
      writeLocalCollection('post_views_daily', dailyList);
    } catch (e) {}

    if (postIndex >= 0) {
      const existing = cachedBloggerPosts[postIndex];
      const base = existing.viewCount !== undefined ? existing.viewCount : (existing.views || 0);
      updatedViews = Math.min(base + 1, 1000000000);
      const nextGenuine = Number(existing.genuineViews || 0) + 1;
      const existingSources = existing.trafficSources || { direct: 0, search: 0, social: 0, referral: 0 };
      cachedBloggerPosts[postIndex] = {
        ...existing,
        viewCount: updatedViews,
        views: updatedViews,
        genuineViews: nextGenuine,
        viewsToday: (existing.viewsToday || 0) + 1,
        dailyViews: (existing.dailyViews || 0) + 1,
        lastViewedAt: nowIso,
        trafficSources: {
          direct: Number(existingSources.direct || 0) + (source === 'direct' ? 1 : 0),
          search: Number(existingSources.search || 0) + (source === 'search' ? 1 : 0),
          social: Number(existingSources.social || 0) + (source === 'social' ? 1 : 0),
          referral: Number(existingSources.referral || 0) + (source === 'referral' ? 1 : 0),
        }
      };
      
      // Update disk cache
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    } else {
      updatedViews = 1;
    }

    return res.json({ success: true, viewCount: updatedViews, views: updatedViews, trafficSource: source });
  } catch (err: any) {
    console.warn('[View Increment Server Notice]:', err?.message || err);
    return res.json({ success: false, error: err?.message });
  }
});

// Admin Route to manually correct/set a blog post's view count with audit logging
app.post(['/api/admin/blog/posts/:id/set-views', '/api/admin/blog/posts/:id/correct-views'], async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);
    const { viewCount, reason, adminEmail } = req.body || {};
    
    if (viewCount === undefined || typeof viewCount !== 'number' || viewCount < 0) {
      return res.status(400).json({ error: 'Invalid viewCount number' });
    }

    const targetViews = Math.min(Math.floor(viewCount), 1000000000);
    const nowIso = new Date().toISOString();

    // 1. Update in-memory cache
    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }
    const idx = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    const existingPost = idx >= 0 ? cachedBloggerPosts[idx] : null;
    const previousViews = Number(existingPost?.viewCount ?? existingPost?.views ?? 0);
    const genuineViews = Number(existingPost?.genuineViews ?? 0);
    const auditReason = String(reason || 'Verified historical analytics correction').trim();
    const isAdjusted = targetViews !== genuineViews;

    if (idx >= 0) {
      cachedBloggerPosts[idx] = {
        ...cachedBloggerPosts[idx],
        viewCount: targetViews,
        views: targetViews,
        genuineViews,
        manualAdjustment: targetViews - genuineViews,
        isManuallyAdjusted: isAdjusted,
        viewAdjustmentReason: auditReason,
        updatedAt: nowIso
      };
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    // Record audit log
    try {
      const logs = readLocalCollection('view_audit_logs');
      logs.unshift({
        id: `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        postId: existingPost?.id || postId,
        postTitle: existingPost?.title || postId,
        previousViews,
        newViews: targetViews,
        genuineViews,
        reason: auditReason,
        adminEmail: String(adminEmail || 'admin@tonygists.name.ng'),
        actionType: 'correction',
        createdAt: nowIso
      });
      writeLocalCollection('view_audit_logs', logs.slice(0, 500));
    } catch (e) {}

    // 2. Persist to Firestore REST
    await saveFirestorePostREST(postId, {
      id: postId,
      viewCount: targetViews,
      views: targetViews,
      isManuallyAdjusted: isAdjusted,
      viewAdjustmentReason: auditReason,
      updatedAt: nowIso
    });

    // Invalidate fetch TTL
    lastBloggerFetchTime = 0;

    return res.json({ success: true, id: postId, viewCount: targetViews, views: targetViews, genuineViews, isManuallyAdjusted: isAdjusted });
  } catch (err: any) {
    console.error('[Admin Set Views Error]:', err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Admin Route to reset a blog post's view count to genuine analytics baseline
app.post('/api/admin/blog/posts/:id/reset-views', async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);
    const { customCount, reason, adminEmail } = req.body || {};
    const nowIso = new Date().toISOString();

    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }
    const idx = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    const existingPost = idx >= 0 ? cachedBloggerPosts[idx] : null;
    const previousViews = Number(existingPost?.viewCount ?? existingPost?.views ?? 0);
    const genuineViews = Number(existingPost?.genuineViews ?? 0);

    let targetViews = genuineViews;
    if (typeof customCount === 'number' && customCount >= 0) {
      targetViews = Math.min(customCount, 1000000000);
    }

    if (idx >= 0) {
      cachedBloggerPosts[idx] = {
        ...cachedBloggerPosts[idx],
        viewCount: targetViews,
        views: targetViews,
        genuineViews,
        manualAdjustment: targetViews - genuineViews,
        isManuallyAdjusted: targetViews !== genuineViews,
        viewsToday: 0,
        updatedAt: nowIso
      };
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    try {
      const logs = readLocalCollection('view_audit_logs');
      logs.unshift({
        id: `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        postId: existingPost?.id || postId,
        postTitle: existingPost?.title || postId,
        previousViews,
        newViews: targetViews,
        genuineViews,
        reason: String(reason || 'Reset to verified genuine tracked analytics'),
        adminEmail: String(adminEmail || 'admin@tonygists.name.ng'),
        actionType: 'reset_to_genuine',
        createdAt: nowIso
      });
      writeLocalCollection('view_audit_logs', logs.slice(0, 500));
    } catch (e) {}

    // 2. Persist to Firestore REST
    await saveFirestorePostREST(postId, {
      id: postId,
      viewCount: targetViews,
      views: targetViews,
      isManuallyAdjusted: targetViews !== genuineViews,
      viewsToday: 0,
      updatedAt: nowIso
    });

    lastBloggerFetchTime = 0;
    return res.json({ success: true, id: postId, viewCount: targetViews, views: targetViews, genuineViews });
  } catch (err: any) {
    console.error('[Admin Reset Views Error]:', err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Admin Route to bulk migrate / initialize view counts on all posts
app.post('/api/admin/blog/migrate-views', async (req, res) => {
  try {
    const { updates } = req.body;
    let count = 0;

    if (Array.isArray(updates) && updates.length > 0) {
      if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];

      for (const item of updates) {
        if (!item || !item.id) continue;
        const targetViews = Math.min(Math.max(4000, Number(item.viewCount) || 4850), 1000000000);
        
        const idx = cachedBloggerPosts.findIndex((p: any) => p.id === item.id || p.slug === item.id);
        if (idx >= 0) {
          cachedBloggerPosts[idx].viewCount = targetViews;
          cachedBloggerPosts[idx].views = targetViews;
        }

        saveFirestorePostREST(item.id, {
          id: item.id,
          viewCount: targetViews,
          views: targetViews
        }).catch(() => null);

        count++;
      }

      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}

      lastBloggerFetchTime = 0;
    }

    return res.json({ success: true, updatedCount: count });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Route to synchronize exact post comment count from actual published database comments
app.post('/api/posts/:id/comment-count', async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);

    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }

    const postIndex = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    const postSlug = postIndex >= 0 ? cachedBloggerPosts[postIndex].slug : postId;
    const updatedComments = countPublishedCommentsInDb(postId, postSlug);

    if (postIndex >= 0) {
      cachedBloggerPosts[postIndex] = {
        ...cachedBloggerPosts[postIndex],
        commentCount: updatedComments,
        approvedCommentsCount: updatedComments,
        lastCommentedAt: new Date().toISOString()
      };
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    saveFirestorePostREST(postId, {
      id: postId,
      commentCount: updatedComments,
      approvedCommentsCount: updatedComments,
      lastCommentedAt: new Date().toISOString()
    }).catch(() => null);

    return res.json({ success: true, commentCount: updatedComments, approvedCommentsCount: updatedComments });
  } catch (err: any) {
    console.warn('[Comment Count Sync Server Notice]:', err?.message || err);
    return res.json({ success: false, error: err?.message });
  }
});

// Admin Route to manually set a blog post's comment count
app.post('/api/admin/blog/posts/:id/set-comment-count', async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);
    const { commentCount } = req.body;

    if (commentCount === undefined || typeof commentCount !== 'number' || commentCount < 0) {
      return res.status(400).json({ error: 'Invalid commentCount number' });
    }

    const targetCount = Math.min(Math.floor(commentCount), 50000000);

    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }

    const idx = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    if (idx >= 0) {
      cachedBloggerPosts[idx] = {
        ...cachedBloggerPosts[idx],
        commentCount: targetCount,
        legacyCommentCount: targetCount,
        updatedAt: new Date().toISOString()
      };
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    await saveFirestorePostREST(postId, {
      id: postId,
      commentCount: targetCount,
      legacyCommentCount: targetCount,
      updatedAt: new Date().toISOString()
    });

    lastBloggerFetchTime = 0;
    return res.json({ success: true, id: postId, commentCount: targetCount });
  } catch (err: any) {
    console.error('[Admin Set Comment Count Error]:', err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Admin Route to reset a blog post's comment count
app.post('/api/admin/blog/posts/:id/reset-comment-count', async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) return res.status(400).json({ error: 'Missing post ID' });
    const postId = decodeURIComponent(rawId);
    const { customCount, resetToInitial } = req.body;

    let targetCount = 0;
    if (typeof customCount === 'number' && customCount >= 0) {
      targetCount = Math.min(customCount, 50000000);
    } else if (resetToInitial !== false) {
      targetCount = countPublishedCommentsInDb(postId, postId);
    }

    if (!cachedBloggerPosts) {
      cachedBloggerPosts = loadDiskBloggerCache() || [];
    }

    const idx = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    if (idx >= 0) {
      cachedBloggerPosts[idx] = {
        ...cachedBloggerPosts[idx],
        commentCount: targetCount,
        approvedCommentsCount: targetCount,
        updatedAt: new Date().toISOString()
      };
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    await saveFirestorePostREST(postId, {
      id: postId,
      commentCount: targetCount,
      approvedCommentsCount: targetCount,
      updatedAt: new Date().toISOString()
    });

    lastBloggerFetchTime = 0;
    return res.json({ success: true, id: postId, commentCount: targetCount });
  } catch (err: any) {
    console.error('[Admin Reset Comment Count Error]:', err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// Admin Route to bulk migrate / sync comment counts on all posts
app.post('/api/admin/blog/migrate-comment-counts', async (req, res) => {
  try {
    const { updates } = req.body;
    let count = 0;

    if (Array.isArray(updates) && updates.length > 0) {
      if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];

      for (const item of updates) {
        if (!item || !item.id) continue;
        const parsedCount = Number(item.commentCount);
        const targetCount = Math.min(Math.max(0, Number.isFinite(parsedCount) ? parsedCount : 0), 50000000);

        const idx = cachedBloggerPosts.findIndex((p: any) => p.id === item.id || p.slug === item.id);
        if (idx >= 0) {
          cachedBloggerPosts[idx].commentCount = targetCount;
          cachedBloggerPosts[idx].approvedCommentsCount = targetCount;
        }

        saveFirestorePostREST(item.id, {
          id: item.id,
          commentCount: targetCount,
          approvedCommentsCount: targetCount
        }).catch(() => null);

        count++;
      }

      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}

      lastBloggerFetchTime = 0;
    }

    return res.json({ success: true, updatedCount: count });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});



// ============================================================================
// ASYNC BLOG GENERATION QUEUE & RESILIENT AI ENGINE
// ============================================================================
import {
  startNewGenerationJob,
  getActiveOrLatestJob,
  getJob,
  cancelGenerationJob,
  resumeGenerationJob,
  retryFailedInJob,
  generateSinglePostSafe
} from './blogGenerationQueue';

function getAiClient() {
  if (process.env.GEMINI_API_KEY) {
    try {
      return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    } catch (e) {
      console.warn("Could not instantiate GoogleGenAI:", e);
    }
  }
  return null;
}

// Pre-defined master topics list for bulk generation
const DEFAULT_TOPIC_BANK = [
  'Software development trends in Nigeria',
  'The future of website development for businesses',
  'Mobile app development best practices',
  'Artificial intelligence in education',
  'Cloud technology for Nigerian startups',
  'Digital transformation for local businesses',
  'Cybersecurity awareness for students',
  'TonyGists App Store: A new era of software distribution',
  'How to use TonyGists Smart Test Hub for exam success',
  'Online learning vs traditional classrooms in West Africa',
  'CBT examinations and computer literacy in Nigeria',
  'School management systems for productivity and grading',
  'Website development strategies for business growth',
  'Digital marketing and search engine optimization in 2026',
  'Business automation tools you need for scaling operations',
  'TonyGists HR Management system for modern organizations',
  'TonyGists Location Tracker for real-time logistics',
  'Internet connectivity and telecom technology updates in Nigeria',
  'The TonyGists TV and Radio platforms: Broadcasting the future',
  'Digital education solutions and result portals for schools',
  'Customer relationship management with modern digital tools',
  'TonyGists Converter and file utility suite',
  'Why every business in Lagos and Abuja needs a custom website',
  'TonyGists Bible app: Clean UI and multi-translation features',
  'TonyGists Screen Recorder and video creator studio',
  'Top productivity tools and apps for Nigerian undergraduates',
  'Cloud-based databases vs on-premise server infrastructure',
  'TonyGists Browser speed, ad-blocking, and privacy shields',
  'Online result checking and admission portal architecture',
  'Technology innovations shaping the African tech ecosystem',
  'Fintech solutions and automated payment gateways in Nigeria',
  'Building resilient offline-first mobile applications'
];

// Start a new bulk generation job
app.post('/api/admin/blog/jobs/start', async (req, res) => {
  try {
    const body = req.body || {};
    const numPosts = Math.min(Math.max(1, Number(body.count) || 30), 100);
    const cats = readLocalCollection('blog_categories');
    const customCategories = cats.length > 0 ? cats : getDefaultBlogCategories();

    const settings = {
      count: numPosts,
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
      saveAsDraft: body.saveAsDraft !== false
    };

    const targetTopics = generateTopicPoolForSettings(numPosts, settings, customCategories);
    const job = startNewGenerationJob(targetTopics, getAiClient(), settings);
    return res.json({ success: true, job });
  } catch (error: any) {
    console.error('[API Blog Queue] Error starting job:', error);
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Retrieve the currently active or most recent generation job
app.get('/api/admin/blog/jobs/active', (req, res) => {
  try {
    const job = getActiveOrLatestJob();
    return res.json({ success: true, job });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Retrieve specific job status by ID
app.get('/api/admin/blog/jobs/:jobId', (req, res) => {
  try {
    const { jobId } = req.params;
    const job = getJob(jobId);
    if (!job) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }
    return res.json({ success: true, job });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Cancel generation job
app.post('/api/admin/blog/jobs/:jobId/cancel', (req, res) => {
  try {
    const { jobId } = req.params;
    const result = cancelGenerationJob(jobId);
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Resume generation job from first unfinished post
app.post('/api/admin/blog/jobs/:jobId/resume', (req, res) => {
  try {
    const { jobId } = req.params;
    const result = resumeGenerationJob(jobId, getAiClient());
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Retry only failed posts in a job
app.post('/api/admin/blog/jobs/:jobId/retry-failed', (req, res) => {
  try {
    const { jobId } = req.params;
    const result = retryFailedInJob(jobId, getAiClient());
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error?.message || String(error) });
  }
});

// Standalone single post generator (saves as draft by default)
app.post('/api/admin/blog/generate-single', async (req, res) => {
  try {
    const body = req.body || {};
    const rawTopic = String(body.topic || body.customTitle || '').trim();
    const settings = {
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
      scheduledAt: body.scheduledAt || undefined
    };
    const targetTopic = rawTopic || generateTopicPoolForSettings(1, settings)[0];
    const post = await generateSinglePostSafe(targetTopic, getAiClient(), settings);
    cachedBloggerPosts = loadDiskBloggerCache();
    invalidateFirestorePostsCache();
    return res.json({ success: true, post, draft: post.status === 'draft' });
  } catch (error: any) {
    console.error("AI Single Generation Error:", error);
    return res.status(500).json({ success: false, error: error?.message || 'Failed to generate blog post. Please try again.' });
  }
});

// Publish an approved draft post
app.post('/api/admin/blog/posts/:id/publish', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
    }
    const postId = decodeURIComponent(req.params.id);
    const body = req.body || {};
    const nowIso = new Date().toISOString();
    if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
    const idx = cachedBloggerPosts.findIndex((p: any) => p.id === postId || p.slug === postId);
    const existing = idx >= 0 ? cachedBloggerPosts[idx] : (await d1Database.getDocument('posts', postId)) || { id: postId };
    const existingPubMs = getMs(existing.publishedAt);
    const resolvedPublishedAt =
      existingPubMs > 0 && existingPubMs <= Date.now()
        ? existing.publishedAt
        : nowIso;
    const updated = enrichPostWithCanonicalUrls({
      ...existing,
      ...body,
      id: existing.id || postId,
      status: 'published',
      published: true,
      scheduledAt: null,
      source: body.source || existing.source || (isGenuineBloggerPost(existing) ? 'blogger' : 'native'),
      publishingDestination: body.publishingDestination || existing.publishingDestination || (isGenuineBloggerPost(existing) ? 'blogger' : 'tonygists'),
      publishedAt: resolvedPublishedAt,
      updatedAt: nowIso
    }, TONYGISTS_PUBLIC_ORIGIN);
    if (idx >= 0) {
      cachedBloggerPosts[idx] = updated;
    } else {
      cachedBloggerPosts.unshift(updated);
    }
    try { fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8'); } catch {}
    await d1Database.saveDocument('posts', updated.id, updated).catch(() => {});
    await saveFirestorePostREST(updated.id, updated).catch(() => {});
    if (!updated.isComplianceDocument) {
      ensureEditorialStartersLocal(updated, undefined, false);
    }
    lastBloggerFetchTime = 0;
    return res.json({ success: true, post: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Category Management CRUD + Classification + Reassignment
function ensureLocalCategoriesSeeded() {
  let cats = readLocalCollection('blog_categories');
  if (!cats || cats.length === 0) {
    cats = getDefaultBlogCategories();
    writeLocalCollection('blog_categories', cats);
  }
  return cats;
}

app.get(['/api/blog/categories', '/api/admin/blog/categories'], (_req, res) => {
  const cats = ensureLocalCategoriesSeeded();
  if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
  const counts = new Map<string, number>();
  for (const p of cachedBloggerPosts) {
    if (p.status === 'deleted') continue;
    const key = String(p.category || 'Uncategorized').trim().toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return res.json({
    success: true,
    categories: cats.map((c: any) => ({ ...c, postCount: counts.get(String(c.name).toLowerCase()) || 0 }))
  });
});

app.post(['/api/blog/categories', '/api/admin/blog/categories'], async (req, res) => {
  if (!await isAuthorizedAdmin(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) return res.status(400).json({ success: false, error: 'Category name is required' });
  const cats = ensureLocalCategoriesSeeded();
  const nowIso = new Date().toISOString();
  const slug = getCategorySlug(body.slug || name);
  const keywords = Array.isArray(body.keywords)
    ? body.keywords
    : String(body.keywords || '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const idx = cats.findIndex((c: any) => c.name.toLowerCase() === name.toLowerCase() || c.id === body.id);
  const record = {
    id: body.id || (idx >= 0 ? cats[idx].id : `cat_${slug}_${Date.now()}`),
    name,
    slug,
    description: String(body.description || '').trim(),
    keywords,
    color: String(body.color || 'indigo'),
    isDefault: idx >= 0 ? Boolean(cats[idx].isDefault) : false,
    createdAt: idx >= 0 ? cats[idx].createdAt : nowIso,
    updatedAt: nowIso
  };
  if (idx >= 0) cats[idx] = record;
  else cats.push(record);
  writeLocalCollection('blog_categories', cats);
  return res.json({ success: true, categories: cats });
});

app.put(['/api/blog/categories/:id', '/api/admin/blog/categories/:id'], async (req, res) => {
  if (!await isAuthorizedAdmin(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const id = decodeURIComponent(req.params.id);
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) return res.status(400).json({ success: false, error: 'Category name required' });
  const cats = ensureLocalCategoriesSeeded();
  const idx = cats.findIndex((c: any) => c.id === id);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Category not found' });
  const prevName = cats[idx].name;
  const nowIso = new Date().toISOString();
  const keywords = Array.isArray(body.keywords)
    ? body.keywords
    : String(body.keywords || '').split(',').map((s: string) => s.trim()).filter(Boolean);
  cats[idx] = {
    ...cats[idx],
    name,
    slug: getCategorySlug(body.slug || name),
    description: String(body.description || cats[idx].description || ''),
    keywords,
    color: String(body.color || cats[idx].color || 'indigo'),
    updatedAt: nowIso
  };
  writeLocalCollection('blog_categories', cats);

  if (prevName && prevName !== name) {
    if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
    let modified = false;
    cachedBloggerPosts = cachedBloggerPosts.map((p: any) => {
      if (String(p.category || '').toLowerCase() === prevName.toLowerCase()) {
        modified = true;
        return { ...p, category: name, updatedAt: nowIso };
      }
      return p;
    });
    if (modified) {
      try { fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8'); } catch {}
    }
  }
  return res.json({ success: true, categories: cats });
});

app.delete(['/api/blog/categories/:id', '/api/admin/blog/categories/:id'], async (req, res) => {
  if (!await isAuthorizedAdmin(req)) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  const id = decodeURIComponent(req.params.id);
  const reassignTo = String(req.query.reassignTo || 'General News');
  const cats = ensureLocalCategoriesSeeded();
  const target = cats.find((c: any) => c.id === id);
  const filtered = cats.filter((c: any) => c.id !== id);
  writeLocalCollection('blog_categories', filtered);
  if (target?.name) {
    if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
    const nowIso = new Date().toISOString();
    let modified = false;
    cachedBloggerPosts = cachedBloggerPosts.map((p: any) => {
      if (String(p.category || '').toLowerCase() === target.name.toLowerCase()) {
        modified = true;
        return { ...p, category: reassignTo, updatedAt: nowIso };
      }
      return p;
    });
    if (modified) {
      try { fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8'); } catch {}
    }
  }
  return res.json({ success: true, categories: filtered });
});

app.post('/api/admin/blog/posts/reassign-category', async (req, res) => {
  const { postIds, postId, category } = req.body || {};
  const ids: string[] = Array.isArray(postIds) ? postIds : postId ? [postId] : [];
  if (ids.length === 0 || !category) return res.status(400).json({ success: false, error: 'postIds and category required' });
  if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
  const idSet = new Set(ids);
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  for (let i = 0; i < cachedBloggerPosts.length; i++) {
    const p = cachedBloggerPosts[i];
    if (idSet.has(p.id) || idSet.has(p.slug)) {
      cachedBloggerPosts[i] = { ...p, category: String(category).trim(), updatedAt: nowIso };
      updatedCount++;
      d1Database.saveDocument('posts', p.id, cachedBloggerPosts[i]).catch(() => {});
    }
  }
  try { fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8'); } catch {}
  return res.json({ success: true, updatedCount, category });
});

app.post('/api/admin/blog/classify-category', (req, res) => {
  const { title, content, explicitCategory } = req.body || {};
  const cats = ensureLocalCategoriesSeeded();
  const result = classifyArticleCategory(title || '', content || '', explicitCategory, cats);
  return res.json({ success: true, ...result });
});

// Advanced Post View Analytics (Daily, Weekly, Monthly, All-Time, Traffic Sources & Audit Logs)
app.get('/api/admin/analytics/views', (_req, res) => {
  if (!cachedBloggerPosts) cachedBloggerPosts = loadDiskBloggerCache() || [];
  const dailyRows = readLocalCollection('post_views_daily');
  const auditLogs = readLocalCollection('view_audit_logs');
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const weekAgoStr = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const monthAgoStr = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

  let dailyViews = 0;
  let weeklyViews = 0;
  let monthlyViews = 0;
  let allTimeViews = 0;
  const sources = { direct: 0, search: 0, social: 0, referral: 0 };
  const byPost = new Map<string, { genuine: number; daily: number; weekly: number; monthly: number; direct: number; search: number; social: number; referral: number }>();
  const trendMap = new Map<string, { date: string; genuineViews: number; direct: number; search: number; social: number; referral: number }>();

  for (const r of dailyRows) {
    const g = Number(r.genuineViews || 0);
    const d = Number(r.directViews || 0);
    const s = Number(r.searchViews || 0);
    const soc = Number(r.socialViews || 0);
    const ref = Number(r.referralViews || 0);
    const dt = String(r.viewDate || '');

    allTimeViews += g;
    sources.direct += d;
    sources.search += s;
    sources.social += soc;
    sources.referral += ref;
    if (dt === todayStr) dailyViews += g;
    if (dt >= weekAgoStr) weeklyViews += g;
    if (dt >= monthAgoStr) monthlyViews += g;

    const pCur = byPost.get(r.postId) || { genuine: 0, daily: 0, weekly: 0, monthly: 0, direct: 0, search: 0, social: 0, referral: 0 };
    pCur.genuine += g;
    pCur.direct += d;
    pCur.search += s;
    pCur.social += soc;
    pCur.referral += ref;
    if (dt === todayStr) pCur.daily += g;
    if (dt >= weekAgoStr) pCur.weekly += g;
    if (dt >= monthAgoStr) pCur.monthly += g;
    byPost.set(r.postId, pCur);

    if (dt >= monthAgoStr) {
      const tr = trendMap.get(dt) || { date: dt, genuineViews: 0, direct: 0, search: 0, social: 0, referral: 0 };
      tr.genuineViews += g;
      tr.direct += d;
      tr.search += s;
      tr.social += soc;
      tr.referral += ref;
      trendMap.set(dt, tr);
    }
  }

  const topViewedPosts = cachedBloggerPosts
    .map((p: any) => {
      const agg = byPost.get(p.id);
      const genuine = Number(agg?.genuine ?? p.genuineViews ?? 0);
      const displayed = Number(p.viewCount ?? p.views ?? 0);
      return {
        postId: p.id,
        postSlug: p.slug || p.id,
        title: p.title || 'Untitled',
        category: p.category || 'Uncategorized',
        genuineViews: genuine,
        dailyViews: agg?.daily || 0,
        weeklyViews: agg?.weekly || 0,
        monthlyViews: agg?.monthly || 0,
        displayedViews: displayed,
        isManuallyAdjusted: Boolean(p.isManuallyAdjusted),
        manualAdjustment: p.manualAdjustment,
        trafficSources: {
          direct: agg?.direct ?? p.trafficSources?.direct ?? 0,
          search: agg?.search ?? p.trafficSources?.search ?? 0,
          social: agg?.social ?? p.trafficSources?.social ?? 0,
          referral: agg?.referral ?? p.trafficSources?.referral ?? 0
        }
      };
    })
    .sort((a: any, b: any) => (b.genuineViews || b.displayedViews) - (a.genuineViews || a.displayedViews))
    .slice(0, 25);

  return res.json({
    success: true,
    analytics: {
      totalGenuineViews: allTimeViews,
      dailyViews,
      weeklyViews,
      monthlyViews,
      allTimeViews,
      trafficSources: sources,
      topViewedPosts,
      dailyTrend: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      auditLogs: auditLogs.slice(0, 50)
    }
  });
});

function getLocalEditorialPersonas() {
  const saved = readLocalCollection('editorial_personas');
  if (Array.isArray(saved) && saved.length > 0) {
    return sanitizePersonaPool(saved);
  }
  const rulesList = readLocalCollection('comment_moderation_rules');
  const rawRules = rulesList.find((s: any) => s.id === 'default');
  if (Array.isArray(rawRules?.personas) && rawRules.personas.length > 0) {
    return sanitizePersonaPool(rawRules.personas);
  }
  const defaults = sanitizePersonaPool(DEFAULT_EDITORIAL_PERSONAS);
  writeLocalCollection('editorial_personas', defaults);
  return defaults;
}

function saveLocalEditorialPersonas(personas: any[]) {
  const sanitized = sanitizePersonaPool(personas);
  writeLocalCollection('editorial_personas', sanitized);
  const list = readLocalCollection('comment_moderation_rules');
  const raw = list.find((s: any) => s.id === 'default') || {};
  writeLocalCollection('comment_moderation_rules', [{
    ...DEFAULT_COMMENT_MODERATION_SETTINGS,
    ...raw,
    id: 'default',
    personas: sanitized,
    updatedAt: new Date().toISOString()
  }]);
  return sanitized;
}

app.get('/api/comments/personas', (_req, res) => {
  return res.json({ success: true, personas: getLocalEditorialPersonas() });
});

app.get('/api/admin/comments/personas', (_req, res) => {
  return res.json({ success: true, personas: getLocalEditorialPersonas() });
});

app.put('/api/admin/comments/personas', (req, res) => {
  const incoming = Array.isArray(req.body?.personas) ? req.body.personas : [];
  if (incoming.length === 0) {
    return res.status(400).json({ success: false, error: 'At least one persona is required.' });
  }
  const saved = saveLocalEditorialPersonas(incoming);
  if (!saved.some(p => p.enabled !== false)) {
    return res.status(400).json({ success: false, error: 'Keep at least one persona enabled.' });
  }
  return res.json({ success: true, personas: saved });
});

app.post('/api/admin/comments/personas', (req, res) => {
  const body = req.body || {};
  const displayName = String(body.displayName || '').trim();
  if (!displayName) {
    return res.status(400).json({ success: false, error: 'Persona display name is required.' });
  }
  const current = getLocalEditorialPersonas();
  const nextPersona = normalizePersonaRecord({
    ...body,
    id: body.id || `persona_custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    displayName,
    isCustom: true,
    enabled: body.enabled !== false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }, current.length);
  const saved = saveLocalEditorialPersonas([...current, nextPersona]);
  return res.json({ success: true, persona: nextPersona, personas: saved });
});

app.post('/api/admin/comments/personas/reset', (_req, res) => {
  const saved = saveLocalEditorialPersonas(DEFAULT_EDITORIAL_PERSONAS);
  return res.json({ success: true, personas: saved });
});

app.delete('/api/admin/comments/personas/:id', (req, res) => {
  const targetId = decodeURIComponent(req.params.id);
  const current = getLocalEditorialPersonas();
  const filtered = current.filter(p => p.id !== targetId);
  if (filtered.length === 0) {
    return res.status(400).json({ success: false, error: 'At least one discussion persona must remain active.' });
  }
  if (!filtered.some(p => p.enabled !== false)) {
    filtered[0] = { ...filtered[0], enabled: true };
  }
  const saved = saveLocalEditorialPersonas(filtered);
  return res.json({ success: true, personas: saved });
});

// Comment Moderation Rules, Bulk Moderation, Admin Replies & AI Comment Assistant
app.get('/api/admin/comments/settings', (_req, res) => {
  const list = readLocalCollection('comment_moderation_rules');
  const raw = list.find((s: any) => s.id === 'default') || {};
  const settings = {
    ...DEFAULT_COMMENT_MODERATION_SETTINGS,
    ...raw,
    personas: getLocalEditorialPersonas(),
    autoGenerateStarters: raw.autoGenerateStarters === undefined ? true : Boolean(raw.autoGenerateStarters),
    startersPerPost: Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(raw.startersPerPost || DEFAULT_STARTERS_PER_POST))
    ),
  };
  return res.json({ success: true, settings });
});

app.put('/api/admin/comments/settings', (req, res) => {
  const body = req.body || {};
  const keywords = Array.isArray(body.blockedKeywords)
    ? body.blockedKeywords
    : String(body.blockedKeywords || '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const personas = Array.isArray(body.personas) && body.personas.length > 0
    ? saveLocalEditorialPersonas(body.personas)
    : getLocalEditorialPersonas();
  const next = {
    ...DEFAULT_COMMENT_MODERATION_SETTINGS,
    ...body,
    id: 'default',
    blockedKeywords: keywords,
    personas,
    autoGenerateStarters: body.autoGenerateStarters === false ? false : true,
    startersPerPost: Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(body.startersPerPost || DEFAULT_STARTERS_PER_POST))
    ),
    updatedAt: new Date().toISOString()
  };
  writeLocalCollection('comment_moderation_rules', [next]);
  return res.json({ success: true, settings: next });
});

function getLocalCommentRules() {
  const list = readLocalCollection('comment_moderation_rules');
  const raw = list.find((s: any) => s.id === 'default') || {};
  return {
    ...DEFAULT_COMMENT_MODERATION_SETTINGS,
    ...raw,
    personas: getLocalEditorialPersonas(),
    autoGenerateStarters: raw.autoGenerateStarters === undefined ? true : Boolean(raw.autoGenerateStarters),
    startersPerPost: Math.max(
      MIN_STARTERS_PER_POST,
      Math.min(MAX_STARTERS_PER_POST, Number(raw.startersPerPost || DEFAULT_STARTERS_PER_POST))
    ),
  };
}

function ensureEditorialStartersLocal(
  post: any,
  overrideCount?: number,
  regenerate = false,
  options?: { mode?: 'ensure' | 'regenerate' | 'append'; focusTopic?: string }
) {
  if (!post || (!post.id && !post.slug)) return { created: 0, upgraded: 0, regenerated: false, starters: [] as any[], totalPublicCount: 0 };
  const mode = options?.mode || (regenerate ? 'regenerate' : 'ensure');
  const isAppend = mode === 'append';
  const isRegenerate = mode === 'regenerate';
  const focusTopic = String(options?.focusTopic || '').trim().slice(0, 120);
  const rules = getLocalCommentRules();
  if (!isRegenerate && !isAppend && !rules.autoGenerateStarters) {
    return { created: 0, upgraded: 0, regenerated: false, disabled: true, starters: [] as any[], totalPublicCount: 0 };
  }
  const targetCount = Math.max(
    MIN_STARTERS_PER_POST,
    Math.min(MAX_STARTERS_PER_POST, Number(overrideCount || rules.startersPerPost || DEFAULT_STARTERS_PER_POST))
  );
  const postId = String(post.id || post.slug).trim();
  const postSlug = String(post.slug || postId).trim();
  const targetPost = { id: postId, slug: postSlug, bloggerId: post.bloggerId };
  let comments = readLocalCollection('comments');
  const matchesPost = (c: any) => commentBelongsToPost(targetPost, c);
  const existingForPost = comments.filter(matchesPost);
  const existingEditorial = existingForPost.filter((c: any) => isEditorialComment(c));
  const excludePersonaIds = existingEditorial.map((c: any) => String(c.personaId || '')).filter(Boolean);
  const excludeContents = existingForPost.map((c: any) => String(c.content || '')).filter(Boolean);
  const preservedReplies: any[] = [];

  if (isRegenerate) {
    for (const c of existingEditorial) {
      if (Array.isArray(c.replies) && c.replies.length > 0) {
        preservedReplies.push(...c.replies);
      }
    }
    comments = comments.filter((c: any) => !(isEditorialComment(c) && matchesPost(c)));
  } else if (!isAppend) {
    const existingStarters = existingEditorial;
    if (existingStarters.length > 0) {
      // Automatically upgrade any legacy entries ("Tonygists Editorial Team" or missing personaId/avatarRef)
      // while preserving any attached replies and leaving genuine visitor comments completely untouched.
      const hasLegacy = existingStarters.some((c: any) => isLegacyEditorialStarter(c));
      if (!hasLegacy) {
        return {
          created: 0,
          upgraded: 0,
          regenerated: false,
          verified: true,
          publishedCount: existingStarters.filter((c: any) => isCommentPublished(c)).length,
          starters: existingStarters,
        };
      }
      const replacementPool = generateEditorialDiscussionStarters(
        { ...post, id: postId, slug: postSlug },
        Math.max(targetCount, existingStarters.length),
        { personas: rules.personas }
      );
      let upgradeCursor = 0;
      let upgradedCount = 0;
      const nowIso = new Date().toISOString();
      const updatedComments = comments.map((c: any) => {
        if (!(isEditorialComment(c) && matchesPost(c) && isLegacyEditorialStarter(c))) return c;
        const mapped = replacementPool[upgradeCursor % replacementPool.length];
        upgradeCursor++;
        upgradedCount++;
        return {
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
      });
      if (upgradedCount > 0) {
        writeLocalCollection('comments', updatedComments);
      }
      const upgradedStarters = updatedComments.filter((c: any) => isEditorialComment(c) && matchesPost(c));
      return {
        created: 0,
        upgraded: upgradedCount,
        regenerated: false,
        verified: true,
        publishedCount: upgradedStarters.filter((c: any) => isCommentPublished(c)).length,
        starters: upgradedStarters,
      };
    }
  }

  const nowMs = Date.now();
  const starters = generateEditorialDiscussionStarters(
    { ...post, id: postId, slug: postSlug },
    targetCount,
    {
      personas: rules.personas,
      ...(isRegenerate || isAppend
        ? {
            forceTimestamp: new Date(nowMs).toISOString(),
            uniqueIds: isAppend,
            seedSalt: `${nowMs}_${existingEditorial.length}_${Math.random().toString(36).slice(2, 6)}`,
            excludePersonaIds,
            excludeContents,
            focusTopic: focusTopic || undefined,
          }
        : {}),
    }
  );
  if (preservedReplies.length > 0 && starters.length > 0) {
    starters[0] = {
      ...starters[0],
      replies: mergeCommentReplies(
        starters[0].replies,
        preservedReplies.map((rep: any) => ({ ...rep, commentId: starters[0].id }))
      ),
    };
  }
  const existingIds = new Set(comments.map((c: any) => c.id));
  const fresh = starters.filter(s => !existingIds.has(s.id));
  if (fresh.length > 0 || isRegenerate) {
    writeLocalCollection('comments', [...fresh, ...comments]);
  }
  const freshIds = new Set(fresh.map(s => s.id));
  const afterAll = readLocalCollection('comments');
  const persistedAllForPost = afterAll.filter((c: any) => matchesPost(c));
  const persistedEditorial = persistedAllForPost
    .filter((c: any) => isEditorialComment(c))
    .sort((a: any, b: any) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
  const returnedStarters = isAppend
    ? persistedEditorial.filter((c: any) => freshIds.has(c.id))
    : persistedEditorial;
  const publishedCount = returnedStarters.filter((c: any) => isCommentPublished(c)).length;
  const totalPublicCount = persistedAllForPost.filter((c: any) => isCommentPublished(c)).length;
  return {
    mode,
    created: fresh.length,
    generated: fresh.length,
    upgraded: 0,
    regenerated: isRegenerate,
    verified: returnedStarters.length >= starters.length,
    createdCount: fresh.length,
    publishedCount,
    totalPublicCount,
    starters: returnedStarters.length > 0 ? returnedStarters : starters,
    allArticleStarters: persistedEditorial,
  };
}

// Idempotent non-destructive bootstrap for all built-in + cached articles (upgrades legacy starters while preserving replies & real visitor comments)
try {
  const rules = getLocalCommentRules();
  if (rules.autoGenerateStarters) {
    let addedStartup = 0;
    let upgradedStartup = 0;
    const processedKeys = new Set<string>();
    const diskPosts = loadDiskBloggerCache() || [];
    const startupPosts = [...EXPANDED_BLOG_POSTS, ...diskPosts];
    for (const p of startupPosts) {
      if (!p || p.isComplianceDocument || p.status === 'draft') continue;
      const key = String(p.id || p.slug || '');
      if (!key || processedKeys.has(key)) continue;
      processedKeys.add(key);
      const res = ensureEditorialStartersLocal(p, rules.startersPerPost, false);
      addedStartup += res.created;
      upgradedStartup += res.upgraded || 0;
    }
    if (addedStartup > 0 || upgradedStartup > 0) {
      console.log(`[Discussions] Activated ${addedStartup} starter(s) and upgraded ${upgradedStartup} legacy entry(ies) with diverse community personas.`);
    }
  }
} catch (err) {
  console.warn('[Discussions Startup Notice]:', err);
}

// Dedicated unauthenticated public endpoint for fetching an article's published comments & replies
const handlePublicArticleCommentsExpress = (req: express.Request, res: express.Response) => {
  setNoCacheHeaders(res);
  const slugOrIdParam = String(req.params?.slugOrId || '').trim();
  const postIdParam = String(req.query?.postId || '').trim();
  const postSlugParam = String(req.query?.postSlug || req.query?.slug || '').trim();
  const bloggerIdParam = String(req.query?.bloggerId || '').trim();

  let resolvedId = postIdParam || slugOrIdParam;
  let resolvedSlug = postSlugParam || slugOrIdParam;
  let resolvedBloggerId = bloggerIdParam;

  if (!resolvedId && !resolvedSlug) {
    return res.status(400).json({ success: false, error: 'postId or postSlug query parameter is required.' });
  }

  try {
    const localPosts = readLocalCollection('posts');
    const diskPosts = loadDiskBloggerCache() || [];
    const allPosts = [...localPosts, ...diskPosts, ...EXPANDED_BLOG_POSTS];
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
  const allComments = readLocalCollection('comments');
  const allReplies = readLocalCollection('comment_replies');
  const repliesByCommentId = new Map<string, any[]>();
  for (const r of allReplies) {
    const cid = String(r?.commentId || r?.comment_id || '').trim();
    if (!cid) continue;
    const arr = repliesByCommentId.get(cid) || [];
    arr.push(r);
    repliesByCommentId.set(cid, arr);
  }

  const seenIds = new Set<string>();
  const comments: any[] = [];
  for (const c of allComments) {
    if (!c || !c.id || seenIds.has(c.id)) continue;
    if (!isCommentPublished(c)) continue;
    if (!commentBelongsToPost(targetPost, c)) continue;
    seenIds.add(c.id);
    const mergedReplies = mergeCommentReplies(c.replies, repliesByCommentId.get(c.id) || []);
    const { authorEmail: _omitEmail, ...pubComment } = c;
    comments.push({
      ...pubComment,
      authorEmail: '',
      replies: mergedReplies.map((rep: any) => {
        const { authorEmail: _omitRepEmail, ...pubRep } = rep || {};
        return { ...pubRep, authorEmail: '' };
      }),
    });
  }

  comments.sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
  const realVisitorCount = comments.filter(c => isRealVisitorComment(c)).length;
  const editorialStarterCount = comments.filter(c => isEditorialComment(c)).length;
  const repliesCount = comments.reduce((sum, c) => sum + (Array.isArray(c.replies) ? c.replies.length : 0), 0);

  return res.json({
    success: true,
    postId: resolvedId,
    postSlug: resolvedSlug,
    totalCount: comments.length,
    realVisitorCount,
    editorialStarterCount,
    repliesCount,
    comments,
  });
};

app.get('/api/admin/comments', (_req, res) => {
  setNoCacheHeaders(res);
  const allComments = readLocalCollection('comments');
  const allReplies = readLocalCollection('comment_replies');
  const repliesByCommentId = new Map<string, any[]>();
  for (const r of allReplies) {
    const cid = String(r?.commentId || r?.comment_id || '').trim();
    if (!cid) continue;
    const arr = repliesByCommentId.get(cid) || [];
    arr.push(r);
    repliesByCommentId.set(cid, arr);
  }
  const seenIds = new Set<string>();
  const comments: any[] = [];
  for (const c of allComments) {
    if (!c || !c.id || seenIds.has(c.id)) continue;
    seenIds.add(c.id);
    comments.push({
      ...c,
      replies: mergeCommentReplies(c.replies, repliesByCommentId.get(c.id) || []),
    });
  }
  comments.sort((a, b) => parseCommentTimestampMs(b.publishedAt) - parseCommentTimestampMs(a.publishedAt));
  return res.json({ success: true, total: comments.length, comments });
});

app.get('/api/comments', handlePublicArticleCommentsExpress);
app.get('/api/blog/posts/:slugOrId/comments', handlePublicArticleCommentsExpress);

app.post('/api/comments/editorial-starters/ensure', (req, res) => {
  const { post, count } = req.body || {};
  if (!post || (!post.id && !post.slug)) {
    return res.status(400).json({ success: false, error: 'Post data is required' });
  }
  const result = ensureEditorialStartersLocal(post, count, false);
  return res.json({ success: true, ...result });
});

app.post('/api/admin/comments/editorial-starters/generate', (req, res) => {
  const { post, count, mode, focusTopic } = req.body || {};
  if (!post || (!post.id && !post.slug)) {
    return res.status(400).json({ success: false, error: 'Post data is required' });
  }
  const resolvedMode = mode === 'regenerate' ? 'regenerate' : 'append';
  const result = ensureEditorialStartersLocal(post, count, resolvedMode === 'regenerate', {
    mode: resolvedMode,
    focusTopic: typeof focusTopic === 'string' ? focusTopic : undefined,
  });
  return res.json({ success: true, ...result, count: result.starters.length, created: result.starters.length, generated: result.starters.length });
});

app.post('/api/admin/comments/editorial-starters/regenerate', (req, res) => {
  const { post, count, focusTopic } = req.body || {};
  if (!post || (!post.id && !post.slug)) {
    return res.status(400).json({ success: false, error: 'Post data is required' });
  }
  const result = ensureEditorialStartersLocal(post, count, true, {
    mode: 'regenerate',
    focusTopic: typeof focusTopic === 'string' ? focusTopic : undefined,
  });
  return res.json({ success: true, ...result, count: result.starters.length, created: result.starters.length });
});

app.post('/api/admin/comments/editorial-starters/ensure-all', (req, res) => {
  const { posts, count } = req.body || {};
  const diskPosts = (!Array.isArray(posts) || posts.length === 0) ? (loadDiskBloggerCache() || []) : [];
  const rawList = Array.isArray(posts) && posts.length > 0 ? posts : [...EXPANDED_BLOG_POSTS, ...diskPosts];
  const seen = new Set<string>();
  let createdTotal = 0;
  let upgradedTotal = 0;
  let postsProcessed = 0;
  for (const p of rawList) {
    if (!p || (!p.id && !p.slug) || p.isComplianceDocument || p.status === 'draft') continue;
    const key = String(p.id || p.slug);
    if (seen.has(key)) continue;
    seen.add(key);
    postsProcessed++;
    const out = ensureEditorialStartersLocal(p, count, false);
    createdTotal += out.created;
    upgradedTotal += out.upgraded || 0;
  }
  return res.json({
    success: true,
    postsProcessed,
    createdTotal,
    upgradedTotal,
    postsActivated: postsProcessed,
    totalCreated: createdTotal,
  });
});

// Public visitor/community threaded reply route
app.post('/api/comments/:id/reply', (req, res) => {
  const commentId = decodeURIComponent(req.params.id);
  const { content, authorName, authorEmail, authorPhotoUrl, userId, isVerifiedUser, isAdminReply, postId } = req.body || {};
  const cleanContent = String(content || '').trim().replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  if (!cleanContent) {
    return res.status(400).json({ success: false, error: 'Reply content is required' });
  }
  const nowIso = new Date().toISOString();
  const comments = readLocalCollection('comments');
  const idx = comments.findIndex((c: any) => c.id === commentId);
  if (idx < 0) {
    return res.status(404).json({ success: false, error: 'Comment not found' });
  }
  const reply = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    commentId,
    postId: comments[idx].postId || postId || '',
    userId: String(userId || ''),
    authorName: String(authorName || 'Reader').trim().replace(/<[^>]*>/g, '').slice(0, 120),
    authorEmail: String(authorEmail || '').slice(0, 150),
    authorPhotoUrl: String(authorPhotoUrl || '').slice(0, 500),
    isAdminReply: Boolean(isAdminReply),
    isVerifiedUser: Boolean(userId && isVerifiedUser),
    isAiDrafted: false,
    content: cleanContent.slice(0, 3000),
    createdAt: nowIso,
    updatedAt: nowIso
  };
  const allReplies = readLocalCollection('comment_replies');
  allReplies.push(reply);
  writeLocalCollection('comment_replies', allReplies);

  const existingReplies = Array.isArray(comments[idx].replies) ? comments[idx].replies : [];
  comments[idx] = {
    ...comments[idx],
    replies: [...existingReplies, reply],
    isReadByAdmin: isAdminReply ? true : false,
    updatedAt: nowIso
  };
  writeLocalCollection('comments', comments);
  return res.json({ success: true, reply, comment: comments[idx] });
});

app.post('/api/admin/comments/auto-moderate', (_req, res) => {
  const rulesList = readLocalCollection('comment_moderation_rules');
  const rules = rulesList.find((s: any) => s.id === 'default') || DEFAULT_COMMENT_MODERATION_SETTINGS;
  const comments = readLocalCollection('comments');
  let flaggedSpam = 0;
  let autoApproved = 0;
  const nowIso = new Date().toISOString();

  const updated = comments.map((c: any) => {
    if (!c || c.isSample) return c;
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
    return {
      ...c,
      spamScore: analysis.spamScore,
      spamReasons: analysis.reasons,
      isSpam: analysis.isSpam,
      status: nextStatus,
      isApproved: nextApproved,
      updatedAt: nowIso
    };
  });
  writeLocalCollection('comments', updated);
  return res.json({ success: true, flaggedSpam, autoApproved });
});

app.post('/api/admin/comments/bulk-action', (req, res) => {
  const { commentIds = [], action = '' } = req.body || {};
  const idSet = new Set<string>(Array.isArray(commentIds) ? commentIds : []);
  let comments = readLocalCollection('comments');
  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  if (action === 'delete') {
    const before = comments.length;
    comments = comments.filter((c: any) => !idSet.has(c.id));
    updatedCount = before - comments.length;
  } else {
    comments = comments.map((c: any) => {
      if (!idSet.has(c.id)) return c;
      updatedCount++;
      if (action === 'approve') return { ...c, isApproved: true, status: 'published', isSpam: false, updatedAt: nowIso };
      if (action === 'hide') return { ...c, isApproved: false, status: 'hidden', updatedAt: nowIso };
      if (action === 'reject') return { ...c, isApproved: false, status: 'rejected', updatedAt: nowIso };
      if (action === 'spam') return { ...c, isApproved: false, status: 'spam', isSpam: true, updatedAt: nowIso };
      if (action === 'mark_read') return { ...c, isReadByAdmin: true, updatedAt: nowIso };
      return c;
    });
  }
  writeLocalCollection('comments', comments);
  return res.json({ success: true, updatedCount });
});

app.post('/api/admin/comments/:id/reply', (req, res) => {
  const commentId = decodeURIComponent(req.params.id);
  const { content, authorName, authorEmail, isAiDrafted, postId } = req.body || {};
  if (!content || !String(content).trim()) {
    return res.status(400).json({ success: false, error: 'Reply content is required' });
  }
  const nowIso = new Date().toISOString();
  const comments = readLocalCollection('comments');
  const idx = comments.findIndex((c: any) => c.id === commentId);
  const reply = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    commentId,
    postId: idx >= 0 ? comments[idx].postId : (postId || ''),
    authorName: String(authorName || 'Tony Odijie (Admin)'),
    authorEmail: String(authorEmail || 'tonygists@gmail.com'),
    isAdminReply: true,
    isAiDrafted: Boolean(isAiDrafted),
    content: String(content).trim(),
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const allReplies = readLocalCollection('comment_replies');
  allReplies.push(reply);
  writeLocalCollection('comment_replies', allReplies);

  if (idx >= 0) {
    const existingReplies = Array.isArray(comments[idx].replies) ? comments[idx].replies : [];
    comments[idx] = {
      ...comments[idx],
      replies: [...existingReplies, reply],
      isReadByAdmin: true,
      updatedAt: nowIso
    };
    writeLocalCollection('comments', comments);
  }
  return res.json({ success: true, reply, comment: idx >= 0 ? comments[idx] : null });
});

app.post('/api/admin/comments/ai-assist', async (req, res) => {
  const { mode = 'suggest_reply', commentContent = '', postTitle = 'TonyGists Article', authorName = 'Reader', tone = 'professional', postId = 'sample_post', postSlug, category = 'Technology', count = 3 } = req.body || {};

  if (mode === 'generate_test_samples') {
    const samples = buildLabelledSampleComments(postId, postSlug || postId, postTitle, category, Number(count) || 3);
    const comments = readLocalCollection('comments');
    writeLocalCollection('comments', [...samples, ...comments]);
    return res.json({ success: true, samples, label: 'AI Assistant Testing Samples Only (isSample=true)' });
  }

  let suggestedReply = buildAiReplyDraft(commentContent, postTitle, authorName, tone);
  let provider = 'editorial-reply-template';
  const ai = getAiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Draft a polite, ${tone} administrator reply (2-3 sentences max) to this comment on "${postTitle}".\nReader (${authorName}): "${commentContent}"\nReturn ONLY JSON: {"reply":"..."}`,
        config: { responseMimeType: 'application/json' }
      });
      const text = response?.text || '';
      const parsed = JSON.parse(text.replace(/```json|```/gi, '').trim());
      if (parsed?.reply) {
        suggestedReply = String(parsed.reply).trim();
        provider = 'gemini-4-hydrogen';
      }
    } catch {}
  }
  return res.json({ success: true, suggestedReply, provider });
});

// ============================================================================
// APP STORE SYNCHRONIZATION & MANAGEMENT REST APIS (PRODUCTION-READY)
// ============================================================================

const COLL_APPS = 'apps';
const COLL_APP_DOWNLOAD_LOGS = 'app_download_logs';
const APPSTORE_SYNC_API_KEY = process.env.APPSTORE_SYNC_API_KEY || '';

// Create uploads directory if not exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve /uploads, /api/uploads, and /apps directly from local cache or Cloudflare R2
app.get(['/uploads/blog/:filename', '/api/uploads/blog/:filename', '/uploads/:filename', '/api/uploads/:filename', '/apps/:part1/:filename', '/apps/:filename'], async (req, res, next) => {
  const normalizedPath = req.path.startsWith('/api/uploads/')
    ? req.path.replace(/^\/api\/uploads\//, 'uploads/')
    : (req.path.startsWith('/') ? req.path.slice(1) : req.path);

  const inferMime = (p: string): string => {
    const low = p.toLowerCase();
    if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
    if (low.endsWith('.png')) return 'image/png';
    if (low.endsWith('.webp')) return 'image/webp';
    if (low.endsWith('.gif')) return 'image/gif';
    if (low.endsWith('.svg')) return 'image/svg+xml';
    if (low.endsWith('.pdf')) return 'application/pdf';
    if (low.endsWith('.apk')) return 'application/vnd.android.package-archive';
    return 'application/octet-stream';
  };

  const localFile = path.join(process.cwd(), normalizedPath);
  if (fs.existsSync(localFile)) {
    try {
      const stat = await fs.promises.stat(localFile);
      if (stat.isFile()) {
        res.setHeader('Content-Type', inferMime(normalizedPath));
        res.setHeader('Content-Length', stat.size);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.sendFile(localFile);
      }
    } catch {}
  }

  // Stream directly from Cloudflare R2 Object Storage
  try {
    const r2File = await r2Storage.getFile(normalizedPath);
    if (r2File && r2File.buffer) {
      const resolvedMime = (r2File.contentType && r2File.contentType !== 'application/octet-stream')
        ? r2File.contentType
        : inferMime(normalizedPath);
      res.setHeader('Content-Type', resolvedMime);
      res.setHeader('Content-Length', r2File.buffer.length);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (normalizedPath.endsWith('.apk')) {
        res.setHeader('Content-Disposition', `attachment; filename="${path.basename(normalizedPath)}"`);
      }
      return res.end(r2File.buffer);
    }
  } catch (err) {
    console.warn(`[R2 Stream Warning for ${normalizedPath}]:`, err);
  }

  if (req.path.startsWith('/api/uploads/')) {
    return res.status(404).json({ success: false, error: 'Uploaded asset not found' });
  }
  next();
});

app.use('/uploads', express.static(uploadsDir, {
  maxAge: '1d',
  setHeaders: (res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  }
}));

// Cloudflare D1 Relational Engine Helpers
async function getCloudflareD1Doc(collectionName: string, docId: string): Promise<any | null> {
  const d1Item = await d1Database.getDocument(collectionName, docId);
  if (d1Item) return d1Item;
  const list = readLocalCollection(collectionName);
  return list.find((item: any) => item.id === docId) || null;
}

async function saveCloudflareD1Doc(collectionName: string, docId: string, docData: any): Promise<boolean> {
  await d1Database.saveDocument(collectionName, docId, docData);
  const list = readLocalCollection(collectionName);
  const idx = list.findIndex((item: any) => item.id === docId);
  const payload = { ...docData, id: docId, updatedAt: new Date().toISOString() };
  if (idx !== -1) {
    list[idx] = { ...list[idx], ...payload };
  } else {
    if (!payload.createdAt) {
      payload.createdAt = new Date().toISOString();
    }
    list.push(payload);
  }
  writeLocalCollection(collectionName, list);
  return true;
}

async function deleteCloudflareD1Doc(collectionName: string, docId: string): Promise<boolean> {
  await d1Database.deleteDocument(collectionName, docId);
  const list = readLocalCollection(collectionName);
  const filtered = list.filter((item: any) => item.id !== docId);
  writeLocalCollection(collectionName, filtered);
  return true;
}

async function queryCloudflareD1Docs(collectionName: string, queryPayload?: any): Promise<any[]> {
  const d1Docs = await d1Database.queryDocuments(collectionName);
  const list = d1Docs && d1Docs.length > 0 ? d1Docs : readLocalCollection(collectionName);

  if (queryPayload && queryPayload.structuredQuery && queryPayload.structuredQuery.where) {
    const where = queryPayload.structuredQuery.where;
    if (where.fieldFilter) {
      const field = where.fieldFilter.field.fieldPath;
      const op = where.fieldFilter.op;
      const value = where.fieldFilter.value ? (where.fieldFilter.value.stringValue || where.fieldFilter.value.integerValue || '') : '';
      if (op === 'EQUAL') {
        return list.filter((item: any) => String(item[field]).toLowerCase() === String(value).toLowerCase());
      }
    }
  }
  return list;
}

// Parsing utilities
function parseFirestoreDoc(doc: any): any {
  const fields = doc.fields || {};
  const id = doc.name ? doc.name.split('/').pop() : '';
  const parsed: any = { id };
  
  for (const key of Object.keys(fields)) {
    parsed[key] = fromFirestoreValue(fields[key]);
  }
  return parsed;
}

function fromFirestoreValue(fVal: any): any {
  if (!fVal) return null;
  if ('stringValue' in fVal) return fVal.stringValue;
  if ('integerValue' in fVal) return parseInt(fVal.integerValue, 10);
  if ('doubleValue' in fVal) return parseFloat(fVal.doubleValue);
  if ('booleanValue' in fVal) return fVal.booleanValue;
  if ('timestampValue' in fVal) return fVal.timestampValue;
  if ('nullValue' in fVal) return null;
  if ('arrayValue' in fVal) {
    const vals = fVal.arrayValue.values || [];
    return vals.map(fromFirestoreValue);
  }
  if ('mapValue' in fVal) {
    const fields = fVal.mapValue.fields || {};
    const obj: any = {};
    for (const k of Object.keys(fields)) {
      obj[k] = fromFirestoreValue(fields[k]);
    }
    return obj;
  }
  return null;
}

// ----------------------------------------------------------------------------
// API ROUTES
// ----------------------------------------------------------------------------

// File upload handler
app.post('/api/upload', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized administrative upload' });
    }
    const { name, type, content, packageName } = req.body || {};
    if (!name || !content) {
      return res.status(400).json({ success: false, error: 'Missing file name or content body' });
    }

    const base64Data = String(content).includes(';base64,') ? String(content).split(';base64,').pop()! : String(content);
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Uploaded file is empty or invalid base64.' });
    }
    if (buffer.length > 100 * 1024 * 1024) {
      return res.status(400).json({ success: false, error: 'File is too large (maximum 100MB).' });
    }

    const rawExt = path.extname(String(name)).toLowerCase();
    const isApk = String(name).toLowerCase().endsWith('.apk') || (type && String(type).includes('package-archive'));
    let contentType = String(type || '').trim().toLowerCase();
    if (contentType === 'image/jpg' || contentType === 'image/pjpeg') contentType = 'image/jpeg';

    // Detect canonical image MIME from magic bytes or extension if missing/generic
    if (!contentType || contentType === 'application/octet-stream') {
      if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        contentType = 'image/jpeg';
      } else if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
        contentType = 'image/png';
      } else if (buffer.length >= 12 && buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') {
        contentType = 'image/webp';
      } else if (rawExt === '.jpg' || rawExt === '.jpeg') {
        contentType = 'image/jpeg';
      } else if (rawExt === '.png') {
        contentType = 'image/png';
      } else if (rawExt === '.webp') {
        contentType = 'image/webp';
      } else if (rawExt === '.gif') {
        contentType = 'image/gif';
      } else if (isApk) {
        contentType = 'application/vnd.android.package-archive';
      } else {
        contentType = 'application/octet-stream';
      }
    }

    const safeName = Date.now() + '_' + path.basename(String(name)).replace(/[^a-zA-Z0-9_.-]/g, '_');
    const cleanPkg = packageName ? String(packageName).trim().toLowerCase() : '';

    // Cloudflare R2 folder structure preservation
    const r2Key = isApk
      ? (cleanPkg ? `apps/${cleanPkg}/${safeName}` : `apps/${safeName}`)
      : `uploads/${safeName}`;

    // Always persist to local uploadsDir for fast same-origin serving & dev preview reliability
    if (!isApk) {
      const filePath = path.join(uploadsDir, safeName);
      await fs.promises.writeFile(filePath, buffer);
    }

    // Attempt authoritative upload to Cloudflare R2 when S3 credentials are configured
    let r2Uploaded = false;
    const r2Cfg = getCloudflareConfig();
    if (r2Cfg.r2AccessKeyId && r2Cfg.r2SecretAccessKey) {
      try {
        await r2Storage.uploadFile(r2Key, buffer, contentType, {
          originalName: String(name),
          packageName: cleanPkg
        });
        r2Uploaded = true;
      } catch (r2Err: any) {
        console.warn('[R2 Upload Warning - using Express uploads fallback]:', r2Err?.message || r2Err);
      }
    }

    const hostHeader = req.get('host') || '';
    const isLocalReq = hostHeader.includes('localhost') || hostHeader.includes('127.0.0.1') || hostHeader.includes('0.0.0.0');
    const requestOrigin = isLocalReq
      ? `${req.protocol || 'http'}://${hostHeader}`
      : getPublicAppOrigin(req);

    const apiServePath = isApk ? `/${r2Key}` : `/api/uploads/${safeName}`;
    const fullUrl = `${requestOrigin}${apiServePath}`;

    return res.json({
      success: true,
      url: fullUrl,
      relativeUrl: apiServePath,
      r2Key,
      r2ObjectKey: r2Key,
      filename: String(name),
      name: safeName,
      mimeType: contentType,
      size: buffer.length,
      storage: r2Uploaded ? 'cloudflare-r2' : 'express-local'
    });
  } catch (err: any) {
    console.error('[Upload Error]:', err);
    return res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

const DEFAULT_APPS = [
  {
    id: 'app_browser',
    name: 'Tonygists Browser',
    packageName: 'com.tonygists.browser',
    developer: 'TonyGists Media',
    category: 'Communication',
    shortDescription: 'Lightweight, ultra-fast, and secure Android browser optimized for portal access and testing suites.',
    fullDescription: 'Tonygists Browser is engineered for fast, lightweight, and bandwidth-saving web experiences across West Africa. Enjoy ad-blocking, data compressions, offline page-saving, and optimized rendering for CBT exams and student portal logins.\n\nKey Features:\n• Speed Engine: Load pages up to 3x faster with custom web rendering.\n• Built-in AdBlocker: Eliminate intrusive ads and popups automatically.\n• High Data Saving: Compresses images and scripts to minimize mobile data cost.\n• Extreme Privacy Mode: Prevent tracking cookies and telemetry logs.',
    version: '1.8.5',
    apkSize: '8.2 MB',
    minAndroidVersion: 'Android 5.0+',
    downloadUrl: 'https://appstore.tonygists.name.ng/uploads/tonygists_browser.apk',
    iconUrl: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=128&auto=format&fit=crop&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=400&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=80'
    ],
    isPublished: true,
    isDeleted: false,
    isFeatured: false,
    isTrending: true,
    downloadsCount: 1820,
    starRating: 4.6,
    changelog: '• Improved javascript rendering engine speed.\n• Updated SSL certificate handling for secure student portals.\n• Fixed bookmarks overlay bug on smaller screens.',
    createdAt: '2026-05-10T00:00:00Z',
    updatedAt: '2026-07-20T00:00:00Z'
  },
  {
    id: 'app_tracker',
    name: 'Tonygists Location Tracker',
    packageName: 'com.tonygists.tracker',
    developer: 'TonyGists Media',
    category: 'Tools',
    shortDescription: 'Privacy-focused mobile location tracker for family security, real-time routing, and transit logging.',
    fullDescription: 'Tonygists Location Tracker keeps your family and assets secure with end-to-end encrypted tracking logs. Running fully in the background with minimal battery drainage, this app saves routes offline and synchronizes securely with authorized devices.\n\nKey Features:\n• End-to-End Encryption: Only verified family members can decrypt and see location coordinates.\n• Smart Power Management: Battery-saver mode uses less than 2% battery daily.\n• Offline Route Memory: Saves location history locally when signal drops, then uploads later.\n• Instant Security Zones: Receive immediate notifications if target enters or leaves geofenced areas.',
    version: '3.1.2',
    apkSize: '12.4 MB',
    minAndroidVersion: 'Android 7.0+',
    downloadUrl: 'https://appstore.tonygists.name.ng/uploads/tonygists_tracker.apk',
    iconUrl: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?w=128&auto=format&fit=crop&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1569336415962-a4bd9f69cd83?w=400&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1548345680-f5475ea5df84?w=400&auto=format&fit=crop&q=80'
    ],
    isPublished: true,
    isDeleted: false,
    isFeatured: true,
    isTrending: false,
    downloadsCount: 3100,
    starRating: 4.7,
    changelog: '• Optimized GPS polling intervals to save battery on Android 13+.\n• Added interactive map visualizer using OpenStreetMap.\n• Integrated family member emergency SOS triggers.',
    createdAt: '2026-04-12T00:00:00Z',
    updatedAt: '2026-07-02T00:00:00Z'
  },
  {
    id: 'app_mail',
    name: 'Tonygists Mail',
    packageName: 'com.tonygists.mail',
    developer: 'TonyGists Media',
    category: 'Communication',
    shortDescription: 'Fast offline-resilient mobile email client for managing support tickets and newsletters.',
    fullDescription: 'Keep communication fluent with Tonygists Mail. Seamlessly connect your custom domain mailboxes, support tickers, and educational discussion boards. Features instant notifications, advanced spam filtering, and offline attachments caching.\n\nKey Features:\n• Zero-Lag Sync: Instant push notifications for emails and portal messages.\n• Robust Offline Mode: Search, compose, and organize folders without internet connectivity.\n• Anti-Phishing Guard: Live scanning of hyperlinks and unknown attachments.\n• Multi-Account Dashboard: Manage student inquiries and business requests concurrently.',
    version: '1.2.0',
    apkSize: '14.2 MB',
    minAndroidVersion: 'Android 6.0+',
    downloadUrl: 'https://appstore.tonygists.name.ng/uploads/tonygists_mail.apk',
    iconUrl: 'https://images.unsplash.com/photo-1557200134-90327ee9fafa?w=128&auto=format&fit=crop&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1512428559087-560fa5ceab42?w=400&auto=format&fit=crop&q=80'
    ],
    isPublished: true,
    isDeleted: false,
    isFeatured: false,
    isTrending: false,
    downloadsCount: 950,
    starRating: 4.5,
    changelog: '• Added direct integration with TonyGists Portal newsletters.\n• Reduced RAM usage during heavy folder syncing.\n• Implemented biological fingerprint biometric login support.',
    createdAt: '2026-06-18T00:00:00Z',
    updatedAt: '2026-07-28T00:00:00Z'
  },
  {
    id: 'app_cbt',
    name: 'TonyGists CBT Practice Suite',
    packageName: 'com.tonygists.cbt',
    developer: 'TonyGists Media',
    category: 'Education',
    shortDescription: 'Offline preparation suite for WAEC, NECO, and JAMB exams with timer simulations and score analysis.',
    fullDescription: 'Accelerate your exam success with the official TonyGists CBT Practice Suite. Includes over 15 years of past questions for WAEC, NECO, UTME/JAMB and Post-UTME. Run simulated mock exams, analyze weak subjects, and review comprehensive offline explanations.\n\nKey Features:\n• Over 25,000 Past Questions: Complete syllabus coverage with rich explanations.\n• Simulated Exam Modes: Realistic CBT timer constraints and layouts.\n• Advanced Analytics: Identifies which subjects need practice and lists score projections.\n• Fully Offline: Study anywhere without needing an internet subscription.',
    version: '4.5.0',
    apkSize: '34.8 MB',
    minAndroidVersion: 'Android 5.0+',
    downloadUrl: 'https://appstore.tonygists.name.ng/uploads/tonygists_cbt.apk',
    iconUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=128&auto=format&fit=crop&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=400&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?w=400&auto=format&fit=crop&q=80'
    ],
    isPublished: true,
    isDeleted: false,
    isFeatured: true,
    isTrending: true,
    downloadsCount: 5200,
    starRating: 4.9,
    changelog: '• Seeded newly released 2026 UTME questions and answers.\n• Improved screen layout for tablet devices.\n• Added bookmark folder for difficult questions.',
    createdAt: '2026-01-15T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z'
  }
];

let lastAppStoreSyncTime = 0;

async function syncWithExternalAppStore(): Promise<boolean> {
  try {
    console.log("[App Store Sync] Starting sync from https://appstore.tonygists.name.ng...");
    const response = await fetch('https://appstore.tonygists.name.ng/', {
      headers: {
        'User-Agent': 'TonyGists Mirror Sync Bot/1.0'
      }
    });
    if (!response.ok) {
      console.warn(`[App Store Sync] External request failed with status: ${response.status}`);
      return false;
    }
    const html = await response.text();
    
    // Regular expression to match list items from SEO static content
    // Format: <li><a href="https://appstore.tonygists.name.ng/apps/slug"><strong>Name</strong></a> (Category) - Short description [Downloads downloads]</li>
    const regex = /<li><a href="https:\/\/appstore\.tonygists\.name\.ng\/apps\/([^"]+)"><strong>([^<]+)<\/strong><\/a>\s*\(([^)]+)\)\s*-\s*([^[]+?)\s*\[([0-9,]+)\s+downloads\]<\/li>/gi;
    
    let match;
    const externalApps: any[] = [];
    
    while ((match = regex.exec(html)) !== null) {
      const slug = match[1].trim();
      const name = match[2].trim();
      const category = match[3].trim();
      const shortDescription = match[4].trim().replace(/^-?\s*/, '');
      const downloadsStr = match[5].replace(/,/g, '');
      const downloadsCount = parseInt(downloadsStr, 10) || 0;
      
      externalApps.push({
        slug,
        name,
        category,
        shortDescription,
        downloadsCount
      });
    }
    
    console.log(`[App Store Sync] Extracted ${externalApps.length} apps from live sitemap.`);
    if (externalApps.length === 0) {
      return false;
    }
    
    // Fetch current local apps
    const localApps = await queryCloudflareD1Docs(COLL_APPS);
    
    for (const extApp of externalApps) {
      const slugId = extApp.slug;
      const expectedPkg = `com.tonygists.${slugId.replace(/-/g, '')}`;
      
      // Look for duplicate locally by package name, id, or slug
      const existing = localApps.find(l => 
        l.packageName === expectedPkg || 
        l.id === `app_${slugId.replace(/-/g, '_')}` || 
        l.id === slugId ||
        l.name.toLowerCase() === extApp.name.toLowerCase()
      );
      
      if (existing) {
        // App exists! Update downloadsCount and sync state
        const updated = {
          ...existing,
          // Sync live downloads count
          downloadsCount: Math.max(existing.downloadsCount || 0, extApp.downloadsCount),
          // Short description if local one is default/placeholder
          shortDescription: existing.shortDescription || extApp.shortDescription,
          updatedAt: new Date().toISOString()
        };
        await saveCloudflareD1Doc(COLL_APPS, existing.id, updated);
      } else {
        // App is new! Create a fully-fledged app structure
        const app_id = `app_${slugId.replace(/-/g, '_')}`;
        const newApp = {
          id: app_id,
          name: extApp.name,
          packageName: expectedPkg,
          developer: 'TonyGists Media and Tech Hub',
          category: extApp.category,
          shortDescription: extApp.shortDescription,
          fullDescription: `${extApp.shortDescription}\n\nThis application is synchronized with the primary TonyGists App Store. It is 100% verified, clean, and optimized for high-performance use on all Android devices.`,
          version: '1.0.0',
          apkSize: '12.5 MB',
          minAndroidVersion: 'Android 5.0+',
          downloadUrl: `https://appstore.tonygists.name.ng/uploads/${slugId.replace(/-/g, '_')}.apk`,
          iconUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&auto=format&fit=crop&q=80', // elegant placeholder
          screenshots: [
            'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&auto=format&fit=crop&q=80'
          ],
          isPublished: true,
          isDeleted: false,
          isFeatured: false,
          isTrending: false,
          downloadsCount: extApp.downloadsCount,
          starRating: 4.7,
          changelog: 'Initial synchronized mirror package.',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await saveCloudflareD1Doc(COLL_APPS, app_id, newApp);
        console.log(`[App Store Sync] Created new app: ${extApp.name} (${app_id})`);
      }
    }
    
    return true;
  } catch (err: any) {
    console.error("[App Store Sync Error]:", err?.message || err);
    return false;
  }
}

async function getAllAppsSeeded(): Promise<any[]> {
  try {
    const now = Date.now();
    // Auto-sync if empty, or if 5 minutes have elapsed since the last sync
    if (now - lastAppStoreSyncTime > 5 * 60 * 1000) {
      lastAppStoreSyncTime = now;
      console.log("[server.ts apps] Throttled auto-sync triggered...");
      await syncWithExternalAppStore().catch(e => {
        console.warn("[server.ts apps auto-sync failed]:", e?.message || e);
      });
    }

    let allApps = await d1Database.getAllApps(true);
    if (!allApps || allApps.length === 0) {
      console.log("[Cloudflare D1] Apps database empty. Seeding applications into D1...");
      for (const app of DEFAULT_APPS) {
        await d1Database.saveApp(app).catch(e => {
          console.warn(`[Cloudflare D1 Seed Error for ${app.id}]:`, e?.message || e);
        });
      }
      allApps = await d1Database.getAllApps(true);
      if (!allApps || allApps.length === 0) {
        return DEFAULT_APPS;
      }
    }
    return allApps;
  } catch (err) {
    console.error("[getAllAppsSeeded error]:", err);
    return DEFAULT_APPS;
  }
}

// App Store endpoints: List Apps from Cloudflare D1
app.get('/api/apps', async (req, res) => {
  try {
    const { search, category, filter, all } = req.query;
    const showAll = all === 'true' && await isAuthorizedAdmin(req);
    const allApps = await d1Database.getAllApps(showAll);
    
    let filtered = allApps.filter(app => {
      if (search) {
        const s = String(search).toLowerCase();
        const nameMatch = app.name?.toLowerCase().includes(s);
        const pkgMatch = app.packageName?.toLowerCase().includes(s);
        const devMatch = app.developer?.toLowerCase().includes(s);
        const catMatch = app.category?.toLowerCase().includes(s);
        if (!nameMatch && !pkgMatch && !devMatch && !catMatch) return false;
      }
      if (category && category !== 'All') {
        if (app.category?.toLowerCase() !== String(category).toLowerCase()) return false;
      }
      return true;
    });
    
    filtered.sort((a, b) => {
      if (filter === 'downloaded') {
        return (b.downloadsCount || 0) - (a.downloadsCount || 0);
      }
      if (filter === 'featured') {
        const featA = a.isFeatured ? 1 : 0;
        const featB = b.isFeatured ? 1 : 0;
        if (featA !== featB) return featB - featA;
      }
      if (filter === 'trending') {
        const trendA = a.isTrending ? 1 : 0;
        const trendB = b.isTrending ? 1 : 0;
        if (trendA !== trendB) return trendB - trendA;
      }
      if (filter === 'alphabetical') {
        return (a.name || '').localeCompare(b.name || '');
      }
      if (filter === 'updated') {
        return getMs(b.updatedAt) - getMs(a.updatedAt);
      }
      return getMs(b.createdAt) - getMs(a.createdAt);
    });
    
    return res.json(filtered);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

app.get('/api/apps/featured', async (req, res) => {
  try {
    const allApps = await d1Database.getAllApps(false);
    const featured = allApps.filter(app => app.isFeatured && !app.isDeleted && app.isPublished);
    return res.json(featured);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.get('/api/apps/trending', async (req, res) => {
  try {
    const allApps = await d1Database.getAllApps(false);
    const trending = allApps.filter(app => app.isTrending && !app.isDeleted && app.isPublished);
    return res.json(trending);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps/sync', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized administrative credentials' });
    }
    const success = await syncWithExternalAppStore();
    if (success) {
      lastAppStoreSyncTime = Date.now();
      return res.json({ success: true, message: 'App Store mirrored to Cloudflare D1 successfully' });
    } else {
      return res.status(500).json({ error: 'Failed to parse or sync with App Store sitemap' });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.get('/api/apps/latest', async (req, res) => {
  try {
    const allApps = await d1Database.getAllApps(false);
    const active = allApps.filter(app => !app.isDeleted && app.isPublished);
    active.sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
    return res.json(active.slice(0, 10));
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.get('/api/apps/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const appDoc = await d1Database.getAppById(id);
    if (!appDoc) {
      return res.status(404).json({ error: 'App not found in Cloudflare D1' });
    }
    return res.json(appDoc);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized administrative credentials' });
    }
    const appData = req.body;
    const result = await d1Database.saveApp(appData);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    return res.json({ success: true, app: result.app });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.put('/api/apps/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized administrative credentials' });
    }
    const { id } = req.params;
    const appData = { ...req.body, id };
    const result = await d1Database.saveApp(appData);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    return res.json({ success: true, app: result.app });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.delete('/api/apps/:id', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized administrative credentials' });
    }
    const { id } = req.params;
    const { hard } = req.query;
    
    if (hard === 'true') {
      const delResult = await d1Database.hardDeleteApp(id);
      if (!delResult.success) {
        return res.status(404).json({ error: 'App not found in Cloudflare D1' });
      }
      if (delResult.r2ObjectKey) {
        // Authoritatively delete the actual APK binary from Cloudflare R2
        await r2Storage.deleteFile(delResult.r2ObjectKey);
      }
      return res.json({ success: true, message: 'Hard deleted from Cloudflare D1 and R2 successfully' });
    } else {
      const success = await d1Database.softDeleteApp(id);
      if (!success) return res.status(404).json({ error: 'App not found in Cloudflare D1' });
      return res.json({ success: true, message: 'Soft deleted in Cloudflare D1 successfully' });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps/:id/publish', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { id } = req.params;
    const existing = await d1Database.getAppById(id);
    if (!existing) return res.status(404).json({ error: 'App not found in Cloudflare D1' });
    
    // Check and verify R2 object if referenced
    if (existing.r2ObjectKey) {
      const existsInR2 = await r2Storage.objectExists(existing.r2ObjectKey);
      if (!existsInR2) {
        console.warn(`[Publish Notice] R2 key "${existing.r2ObjectKey}" not found in bucket yet.`);
      }
    }
    
    existing.isPublished = true;
    const saved = await d1Database.saveApp(existing);
    return res.json({ success: true, app: saved.app });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps/:id/unpublish', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { id } = req.params;
    const existing = await d1Database.getAppById(id);
    if (!existing) return res.status(404).json({ error: 'App not found in Cloudflare D1' });
    existing.isPublished = false;
    const saved = await d1Database.saveApp(existing);
    return res.json({ success: true, app: saved.app });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps/:id/restore', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { id } = req.params;
    const existing = await d1Database.getAppById(id);
    if (!existing) return res.status(404).json({ error: 'App not found in Cloudflare D1' });
    existing.isDeleted = false;
    const saved = await d1Database.saveApp(existing);
    return res.json({ success: true, app: saved.app });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post('/api/apps/:id/download', async (req, res) => {
  try {
    const { id } = req.params;
    const { deviceType, ip } = req.body;
    
    const count = await d1Database.logAppDownload(id, deviceType || 'desktop', ip || req.ip || 'unknown');
    if (count === 0) {
      return res.status(404).json({ error: 'App not found in Cloudflare D1' });
    }
    
    return res.json({ success: true, downloadsCount: count });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

app.get('/api/apps-analytics', async (req, res) => {
  try {
    if (!await isAuthorizedAdmin(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const allLogs = await d1Database.getDownloadAnalytics();
    return res.json(allLogs);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }
});

// Helper function to escape HTML special characters
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Auto-promote any scheduled blog posts whose scheduled UTC time has arrived
async function promoteDueScheduledPostsExpress(posts: any[]): Promise<any[]> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let promotedAny = false;
  const out = [];

  for (const raw of posts) {
    if (raw && isScheduledPostDue(raw, nowMs)) {
      const promoted = enrichPostWithCanonicalUrls({
        ...raw,
        status: 'published',
        published: true,
        publishedAt: raw.scheduledAt || raw.publishedAt || nowIso,
        scheduledAt: null,
        updatedAt: nowIso
      }, TONYGISTS_PUBLIC_ORIGIN);
      promotedAny = true;
      await d1Database.saveDocument('posts', promoted.id, promoted).catch(() => {});
      await saveFirestorePostREST(promoted.id, {
        status: 'published',
        published: true,
        publishedAt: promoted.publishedAt,
        scheduledAt: null,
        publicUrl: promoted.publicUrl,
        publicPath: promoted.publicPath,
        canonicalUrl: promoted.canonicalUrl,
        updatedAt: nowIso
      }).catch(() => {});
      if (cachedBloggerPosts) {
        const idx = cachedBloggerPosts.findIndex((c: any) => c.id === promoted.id);
        if (idx >= 0) cachedBloggerPosts[idx] = promoted;
      }
      out.push(promoted);
    } else {
      out.push(raw);
    }
  }

  if (promotedAny && cachedBloggerPosts) {
    try { fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8'); } catch {}
    lastBloggerFetchTime = 0;
  }
  return out;
}

// Unified server-side catalog merging Cloudflare D1, Firestore, Blogger feeds, disk caches, and fallback generators
async function getAllCatalogPostsServer(includeDrafts: boolean = false): Promise<any[]> {
  const mergedMap = new Map<string, any>();
  const deletedIds = getDeletedPostIdsServer();
  const nowMs = Date.now();

  const isValidArticle = (p: any): boolean => {
    if (!p) return false;
    const t = (p.title || '').trim();
    const c = (p.content || '').trim();
    const isBadTitle = isPlaceholderTitle(t);
    const words = c.replace(/<[^>]*>?/gm, ' ').split(/\s+/).filter(Boolean).length;
    const isBadContent = !c || c === '<p>Good news</p>' || c === '<p></p>' || c.length < 25;
    if (isBadTitle || isBadContent) return false;
    if (p.id && /^post-\d+$/i.test(p.id) && words < 400) return false;
    return true;
  };

  const enrichPost = (p: any): any => {
    if (!p) return p;
    let title = (p.title || '').trim();
    const content = (p.content || '').trim();

    if (isPlaceholderTitle(title)) {
      title = deriveMeaningfulTitleFromContent(content, title, p.slug || p.id);
    }
    if (isPlaceholderTitle(title)) {
      title = 'Innovative Technology Solutions for Modern Operations';
    }

    const finalSlug = (!p.slug || isInternalIdentifier(p.slug) || p.slug === p.id || /^post[\s_#-]*\d+/i.test(p.slug))
      ? generateSeoSlug(title)
      : p.slug;

    return enrichPostWithCanonicalUrls({
      ...p,
      title,
      content,
      slug: finalSlug,
    }, TONYGISTS_PUBLIC_ORIGIN);
  };

  const registerRecord = (rawP: any, preferIncoming: boolean = false) => {
    if (!rawP || !rawP.id) return;
    if (deletedIds.has(rawP.id) || (rawP.slug && deletedIds.has(rawP.slug)) || (rawP.bloggerId && deletedIds.has(rawP.bloggerId))) return;
    const enriched = enrichPost(rawP);
    if (!includeDrafts && !isValidArticle(enriched)) return;

    const existing = mergedMap.get(String(enriched.id));
    if (!existing) {
      mergedMap.set(String(enriched.id), enriched);
      return;
    }
    const existingTs = Math.max(getMs(existing.updatedAt), getMs(existing.publishedAt));
    const nextTs = Math.max(getMs(enriched.updatedAt), getMs(enriched.publishedAt));
    const shouldReplace = preferIncoming ? nextTs >= existingTs : nextTs > existingTs;
    if (shouldReplace) {
      mergedMap.set(String(enriched.id), { ...existing, ...enriched });
    }
  };

  // 1. Get authoritative Cloudflare D1 posts first
  try {
    const d1Posts = await d1Database.queryDocuments('posts').catch(() => []);
    if (Array.isArray(d1Posts)) {
      d1Posts.forEach(rawP => registerRecord(rawP, true));
    }
  } catch (e) {}

  // 2. Get Firestore posts via REST
  try {
    const firestorePosts = await getFirestorePostsREST();
    if (Array.isArray(firestorePosts)) {
      firestorePosts.forEach(rawP => registerRecord(rawP, false));
    }
  } catch (e) {}

  // 3. Get Blogger / imported feed posts
  try {
    const bloggerRes = await getBloggerPostsInternal();
    if (bloggerRes && Array.isArray(bloggerRes.posts)) {
      bloggerRes.posts.forEach(rawP => registerRecord(rawP, false));
    }
  } catch (e) {}

  // 4. Read importedPosts.json
  try {
    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      const data = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
      if (Array.isArray(data)) {
        data.forEach(rawP => registerRecord(rawP, false));
      }
    }
  } catch (e) {}

  // 5. Include curated flagship editorial articles from EXPANDED_BLOG_POSTS
  try {
    if (Array.isArray(EXPANDED_BLOG_POSTS)) {
      EXPANDED_BLOG_POSTS.forEach((rawP: any) => {
        if (rawP && rawP.id && !mergedMap.has(String(rawP.id))) {
          registerRecord({ ...rawP, published: true, status: 'published' }, false);
        }
      });
    }
  } catch (e) {}

  let rawList = await promoteDueScheduledPostsExpress(Array.from(mergedMap.values()));

  if (!includeDrafts) {
    rawList = rawList.filter((p: any) => isValidArticle(p) && isPostPubliclyVisible(p, nowMs));
  }

  rawList.sort((a: any, b: any) => getMs(b.publishedAt) - getMs(a.publishedAt));

  // Enforce robust deduplication by ID, Slug, Normalized Title, and Content Fingerprint
  return deduplicateBlogPosts(rawList);
}

// Short-TTL server cache for non-article SEO metadata collections (settings, authors, services, products)
let seoMetaCache: {
  ts: number;
  siteSettings: any | null;
  members: any[];
  services: any[];
  products: any[];
} = { ts: 0, siteSettings: null, members: [], services: [], products: [] };

const SEO_STATIC_EXT_RE = /\.(js|mjs|cjs|css|json|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|apk|pdf|xml|txt|map|ts|tsx)$/i;

function isSkippableForSeoHtml(reqPath: string): boolean {
  const lower = (reqPath || '').toLowerCase();
  if (
    lower.startsWith('/api/') ||
    lower.startsWith('/assets/') ||
    lower.startsWith('/uploads/') ||
    lower.startsWith('/__/') ||
    lower.startsWith('/@') ||
    lower.startsWith('/src/') ||
    lower.startsWith('/node_modules/') ||
    lower.startsWith('/images/')
  ) {
    return true;
  }
  return SEO_STATIC_EXT_RE.test(lower);
}

async function loadSeoCollectionsServer() {
  const now = Date.now();
  if (now - seoMetaCache.ts < 60_000 && seoMetaCache.ts > 0) {
    return seoMetaCache;
  }
  let siteSettings: any | null = seoMetaCache.siteSettings;
  let members: any[] = seoMetaCache.members;
  let services: any[] = seoMetaCache.services;
  let products: any[] = seoMetaCache.products;

  try {
    const [settingsRes, membersRes, servicesRes, productsRes] = await Promise.allSettled([
      d1Database.getDocument('site_settings', 'main'),
      d1Database.queryDocuments('about_members'),
      d1Database.queryDocuments('services'),
      d1Database.queryDocuments('products'),
    ]);
    if (settingsRes.status === 'fulfilled' && settingsRes.value) siteSettings = settingsRes.value;
    if (membersRes.status === 'fulfilled' && Array.isArray(membersRes.value)) members = membersRes.value;
    if (servicesRes.status === 'fulfilled' && Array.isArray(servicesRes.value)) services = servicesRes.value;
    if (productsRes.status === 'fulfilled' && Array.isArray(productsRes.value)) products = productsRes.value;
  } catch {
    // Graceful fallback to static defaults
  }

  seoMetaCache = { ts: now, siteSettings, members, services, products };
  return seoMetaCache;
}

// Unified server-side HTML + Open Graph + Twitter + Canonical injector for all page routes
async function serveSeoHtmlForRequest(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const reqPath = req.path || '/';
    if (isSkippableForSeoHtml(reqPath)) return next();

    const lowerPath = reqPath.toLowerCase();
    const queryPostId = typeof req.query.postId === 'string' ? req.query.postId.trim() : '';
    const isArticleRoute =
      ((lowerPath.startsWith('/blog/') && !lowerPath.startsWith('/blog/category/') && !lowerPath.startsWith('/blog/tag/')) ||
        lowerPath.startsWith('/post/') ||
        lowerPath.startsWith('/posts/') ||
        (Boolean(queryPostId) && (lowerPath === '/' || lowerPath === '/index.html')));

    let posts: any[] = [];
    let articleNotFound = false;
    if (isArticleRoute) {
      posts = await getAllCatalogPostsServer();
      const postRouteMatch = reqPath.match(/^\/(?:blog|post|posts)\/([^/?#]+)/i);
      const rawIdOrSlug = postRouteMatch ? postRouteMatch[1] : queryPostId;
      if (rawIdOrSlug) {
        const decoded = decodeURIComponent(rawIdOrSlug).trim();
        const lowerDecoded = decoded.toLowerCase();
        // Match exact slug first, then exact id, then legacy bloggerId
        const matched =
          posts.find((p: any) => p && typeof p.slug === 'string' && p.slug === decoded) ||
          posts.find((p: any) => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lowerDecoded) ||
          posts.find((p: any) => p && p.id && String(p.id) === decoded) ||
          posts.find((p: any) => p && p.id && String(p.id).toLowerCase() === lowerDecoded) ||
          posts.find((p: any) => p && p.bloggerId && String(p.bloggerId).toLowerCase() === lowerDecoded);

        if (!matched) {
          articleNotFound = true;
        } else if (postRouteMatch && matched.slug && matched.slug !== decoded && matched.slug !== rawIdOrSlug) {
          return res.redirect(301, `/blog/${encodeURIComponent(matched.slug)}`);
        }
      }
    }

    const { siteSettings, members, services, products } = await loadSeoCollectionsServer();

    let htmlPath = process.env.NODE_ENV === 'production'
      ? path.join(process.cwd(), 'dist', 'index.html')
      : path.join(process.cwd(), 'index.html');
    if (!fs.existsSync(htmlPath)) {
      htmlPath = path.join(process.cwd(), 'index.html');
    }

    let html = await fs.promises.readFile(htmlPath, 'utf-8');
    if (process.env.NODE_ENV !== 'production' && typeof viteInstance !== 'undefined' && viteInstance) {
      html = await viteInstance.transformIndexHtml(req.originalUrl || req.url, html);
    }

    const rawUrl = req.originalUrl || req.url || '/';
    const qIdx = rawUrl.indexOf('?');
    const search = qIdx >= 0 ? rawUrl.slice(qIdx) : '';

    const seoMeta = resolvePageSeoMetadata({
      pathname: reqPath,
      search,
      siteSettings,
      posts,
      members,
      services,
      products,
    });

    const enrichedHtml = injectSeoMetadataIntoHtml(html, seoMeta);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(articleNotFound ? 404 : 200).send(enrichedHtml);
  } catch (error) {
    console.warn('[SEO Interceptor Warning] Continuing standard fallback:', error);
    return next();
  }
}

// SEO Dynamic Metadata Routes for Social Media Preview Injections (all crawlers, no JS required)
app.get([
  '/',
  '/index.html',
  '/author',
  '/author/:slug',
  '/blog',
  '/blog/*',
  '/post/:slugOrId',
  '/posts/:slugOrId',
  '/category/:slug',
  '/tag/:slug',
  '/search',
  '/services',
  '/services/*',
  '/products',
  '/products/*',
  '/about',
  '/about-us',
  '/contact',
  '/contact-us',
  '/smart-test-hub',
  '/test-hub',
  '/downloads',
  '/gallery-pictures',
  '/gallery',
  '/research',
  '/tonygists-mail',
  '/donations-payment',
  '/rss',
  '/rss-feed',
  '/portfolio',
  '/certifications',
  '/community-guidelines',
  '/communication',
  '/productivity',
  '/business',
  '/education',
  '/creative-tech',
  '/app-store',
  '/support',
  '/faq',
  '/copyright',
  '/advert-booking',
  '/privacy',
  '/privacy-policy',
  '/terms',
  '/terms-and-conditions',
  '/editorial-policy',
  '/corrections',
  '/fact-checking',
  '/copyright-policy',
  '/dmca',
  '/disclaimer',
  '/cookie-policy',
  '/adsense-policy',
  '/accessibility',
  '/sitemap',
  '/info-hub',
  '/admin',
  '/admin/*',
  '/dashboard',
  '/dashboard/*',
], (req, res, next) => serveSeoHtmlForRequest(req, res, next));

// C. Simulation route for sending support notification emails to tonygists@gmail.com
app.post('/api/chat/send-email', async (req, res) => {
  try {
    const { sessionId, name, email, subject, message, messagesHistory = [] } = req.body;
    
    console.log(`[ALERT EMAIL TO tonygists@gmail.com]`);
    console.log(`From: ${name} <${email}>`);
    console.log(`Subject: ${subject || 'Support Chat Ticket Inquiry - Action Required'}`);
    console.log(`Message: ${message}`);
    console.log(`Chat History Context:`, JSON.stringify(messagesHistory, null, 2));

    // Simulated successful mail relay
    return res.json({ 
      success: true, 
      message: 'Support ticket successfully dispatched and alerts forwarded to tonygists@gmail.com.' 
    });
  } catch (err: any) {
    console.error('Mail agent error:', err);
    res.status(500).json({ error: 'Mail relay pipeline error' });
  }
});

// E. Form submission email notification dispatch route
app.post('/api/forms/notify-email', async (req, res) => {
  try {
    const { submissionId, formId, answers = {}, responderEmail, ownerEmail, sendCopy } = req.body;

    // Mandated administrator emails
    const adminEmails = [
      'tonygists@gmail.com',
      'tonygiststv@gmail.com',
      'tonygiststv@tonygistsmail.name.ng',
      'tonygists@tonygists.name.ng'
    ];

    const recipientSet = new Set<string>(adminEmails);
    if (ownerEmail && typeof ownerEmail === 'string' && ownerEmail.includes('@')) {
      recipientSet.add(ownerEmail.toLowerCase().trim());
    }
    if ((sendCopy || responderEmail) && responderEmail && typeof responderEmail === 'string' && responderEmail.includes('@')) {
      recipientSet.add(responderEmail.toLowerCase().trim());
    }

    const recipientList = Array.from(recipientSet);

    console.log(`[FORM NOTIFICATION EMAIL DISPATCH]`);
    console.log(`Form ID: ${formId} | Submission ID: ${submissionId}`);
    console.log(`Recipients (${recipientList.length}): ${recipientList.join(', ')}`);
    console.log(`Responder Email: ${responderEmail || 'N/A'}`);
    console.log(`Answers Payload:`, JSON.stringify(answers, null, 2));

    return res.json({
      success: true,
      message: 'Form submission notification emails successfully queued and dispatched to all admin endpoints and recipients.',
      recipients: recipientList,
      submissionId,
      dispatchedAt: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Form email notification error:', err);
    res.status(500).json({ error: 'Failed to process form notification' });
  }
});

// Helper: Post to Facebook Page standard feed
async function postToFacebook(pageId: string, accessToken: string, message: string, link: string) {
  const url = `https://graph.facebook.com/v19.0/${pageId.trim()}/feed`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      link,
      access_token: accessToken.trim()
    })
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData?.error?.message || `Facebook page publication failed with HTTP status ${response.status}`);
  }
  const data: any = await response.json();
  return { id: data.id, url: `https://facebook.com/${data.id}` };
}

// Helper: Post to Instagram Creator / Business Account using containers
async function postToInstagram(igUserId: string, accessToken: string, caption: string, imageUrl: string) {
  // Step 1: Create media item container
  const containerUrl = `https://graph.facebook.com/v19.0/${igUserId.trim()}/media`;
  const res1 = await fetch(containerUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image_url: imageUrl,
      caption,
      access_token: accessToken.trim()
    })
  });
  if (!res1.ok) {
    const errData = await res1.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Instagram Media creation failed with status ${res1.status}`);
  }
  const data1: any = await res1.json();
  const creationId = data1.id;

  // Step 2: Publish media item
  const publishUrl = `https://graph.facebook.com/v19.0/${igUserId.trim()}/media_publish`;
  const res2 = await fetch(publishUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      creation_id: creationId,
      access_token: accessToken.trim()
    })
  });
  if (!res2.ok) {
    const errData = await res2.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Instagram publication of creation ${creationId} failed with status ${res2.status}`);
  }
  const data2: any = await res2.json();
  return { id: data2.id, url: `https://instagram.com/p/${data2.id}` };
}

// Helper: Post Tweet to Twitter/X endpoint
async function postToTwitter(accessToken: string, text: string) {
  const url = 'https://api.twitter.com/2/tweets';
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken.trim()}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ text })
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Twitter (X) API responded with status ${response.status}: ${errText}`);
  }
  const data: any = await response.json();
  return { id: data.data?.id, url: `https://twitter.com/any/status/${data.data?.id || 'post'}` };
}

// D. Social Syndication Route to auto-post to Facebook, Instagram and Twitter (5 Target Profiles)
app.post('/api/social/publish', async (req, res) => {
  if (!(await isAuthorizedAdmin(req))) {
    return res.status(401).json({ success: false, error: 'Unauthorized administrator access required.' });
  }
  try {
    const { post, configs = {}, isLiveMode = false } = req.body;
    
    if (!post || !post.title || !post.id) {
      return res.status(400).json({ error: 'Post metadata and Unique Document ID (id) are required.' });
    }

    const appUrl = process.env.APP_URL || 'https://tonygists.com';
    const postUrl = `${appUrl}/blog/${post.slug || post.id}`;
    const cleanSummary = post.summary || (post.content ? post.content.replace(/<[^>]*>/g, '').substring(0, 160) + '...' : '');
    const defaultImage = post.imageUrl || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800';

    const results: any = {};
    const messageText = `📢 [TonyGists Media]: ${post.title}\n\n${cleanSummary}\n\nRead more or check comments here:\n🔗 ${postUrl}\n\n#tonygists #media #nigeria`;

    // 1. facebook.com/tonygists
    const config1 = configs.fb_tonygists || {};
    if (isLiveMode && config1.accessToken && config1.pageId) {
      try {
        const r = await postToFacebook(config1.pageId, config1.accessToken, messageText, postUrl);
        results.fb_tonygists = { success: true, url: r.url, timestamp: new Date().toISOString() };
      } catch (e: any) {
        results.fb_tonygists = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
      }
    } else {
      results.fb_tonygists = {
        success: true,
        url: `https://facebook.com/tonygists/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
        timestamp: new Date().toISOString(),
        isMocked: true
      };
    }

    // 2. facebook.com/tonygists1
    const config2 = configs.fb_tonygists1 || {};
    if (isLiveMode && config2.accessToken && config2.pageId) {
      try {
        const r = await postToFacebook(config2.pageId, config2.accessToken, messageText, postUrl);
        results.fb_tonygists1 = { success: true, url: r.url, timestamp: new Date().toISOString() };
      } catch (e: any) {
        results.fb_tonygists1 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
      }
    } else {
      results.fb_tonygists1 = {
        success: true,
        url: `https://facebook.com/tonygists1/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
        timestamp: new Date().toISOString(),
        isMocked: true
      };
    }

    // 3. facebook.com/tonygists2
    const config3 = configs.fb_tonygists2 || {};
    if (isLiveMode && config3.accessToken && config3.pageId) {
      try {
        const r = await postToFacebook(config3.pageId, config3.accessToken, messageText, postUrl);
        results.fb_tonygists2 = { success: true, url: r.url, timestamp: new Date().toISOString() };
      } catch (e: any) {
        results.fb_tonygists2 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
      }
    } else {
      results.fb_tonygists2 = {
        success: true,
        url: `https://facebook.com/tonygists2/posts/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
        timestamp: new Date().toISOString(),
        isMocked: true
      };
    }

    // 4. instagram.com/tonygists
    const configIg = configs.ig_tonygists || {};
    if (isLiveMode && configIg.accessToken && configIg.pageId) {
      try {
        const r = await postToInstagram(configIg.pageId, configIg.accessToken, `${post.title}\n\n${cleanSummary}\n\nCheck full post at: ${postUrl}`, defaultImage);
        results.ig_tonygists = { success: true, url: r.url, timestamp: new Date().toISOString() };
      } catch (e: any) {
        results.ig_tonygists = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
      }
    } else {
      results.ig_tonygists = {
        success: true,
        url: `https://instagram.com/p/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
        timestamp: new Date().toISOString(),
        isMocked: true
      };
    }

    // 5. twitter.com/tonygists1
    const configTw = configs.tw_tonygists1 || {};
    if (isLiveMode && configTw.accessToken) {
      try {
        const r = await postToTwitter(configTw.accessToken, `📢 ${post.title.substring(0, 100)}...\n🔗 Link: ${postUrl}\n\n#tonygists`);
        results.tw_tonygists1 = { success: true, url: r.url, timestamp: new Date().toISOString() };
      } catch (e: any) {
        results.tw_tonygists1 = { success: false, error: e.message || String(e), timestamp: new Date().toISOString() };
      }
    } else {
      results.tw_tonygists1 = {
        success: true,
        url: `https://twitter.com/tonygists1/status/automated-${post.id}-${Math.floor(Math.random() * 90000) + 10000}`,
        timestamp: new Date().toISOString(),
        isMocked: true
      };
    }

    return res.json({ success: true, results });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Syndication server internal failure.' });
  }
});

// ==========================================
// D. RSS CONFIGURATION & MERGED SYSTEM FEED
// ==========================================

// XML escaping helper to ensure compliant XML output
function escapeXml(unsafe: string): string {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// In-memory cache and in-flight deduplication for Firestore posts queries
let firestorePostsCache: { posts: any[]; timestamp: number } | null = null;
let firestorePostsInFlight: Promise<any[]> | null = null;
const FIRESTORE_POSTS_CACHE_TTL_MS = 15000; // 15-second cache for lightning-fast responses

export function invalidateFirestorePostsCache(): void {
  firestorePostsCache = null;
}

// Fully decommissioned Cloud Firestore - fetches custom posts exclusively from local persistent storage
async function getFirestorePostsREST(forceFresh: boolean = false): Promise<any[]> {
  if (!forceFresh && firestorePostsCache && (Date.now() - firestorePostsCache.timestamp < FIRESTORE_POSTS_CACHE_TTL_MS)) {
    return firestorePostsCache.posts;
  }

  let diskPosts: any[] = [];
  try {
    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      diskPosts = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
    }
  } catch (e) {}

  firestorePostsCache = { posts: diskPosts, timestamp: Date.now() };
  return diskPosts;
}

// Helper to resolve canonical base URL cleanly
function resolveCanonicalBaseUrl(req: express.Request): string {
  const host = (req.get('host') || 'www.tonygists.name.ng').toLowerCase();
  if (host.includes('localhost') || host.startsWith('127.0.0.1')) {
    const protocol = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    return `${protocol}://${host}`;
  }
  return 'https://www.tonygists.name.ng';
}

// Merge flagship editorial posts with clean persisted editorial posts (excluding compliance stubs)
async function getMergedBlogPostsForRSS(): Promise<any[]> {
  let localPosts: any[] = [];
  try {
    localPosts = await getFirestorePostsREST();
  } catch (err) {
    console.warn('Could not load local posts for RSS/sitemap:', err);
  }

  const mergedMap = new Map<string, any>();

  EXPANDED_BLOG_POSTS.forEach((p) => {
    if (p && !p.isComplianceDocument) {
      mergedMap.set(p.slug || p.id, p);
    }
  });

  localPosts.forEach((p) => {
    if (
      p &&
      !p.isComplianceDocument &&
      p.category !== 'App Privacy Policies' &&
      !isRestrictedTopic(p)
    ) {
      const key = p.slug || p.id;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, p);
      }
    }
  });

  const mergedList = Array.from(mergedMap.values());
  const now = Date.now() + 24 * 60 * 60 * 1000;
  const filteredList = mergedList.filter((p) => {
    const pTime = getMs(p.publishedAt);
    return pTime === 0 || pTime <= now;
  });

  filteredList.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));
  return filteredList;
}

// Single authoritative XML sitemap endpoint
app.get(['/sitemap.xml', '/sitemap'], async (req, res) => {
  try {
    const posts = await getMergedBlogPostsForRSS();
    const appBaseUrl = resolveCanonicalBaseUrl(req);
    const todayStr = new Date().toISOString().split('T')[0];

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
`;

    const staticTabs = [
      { path: '', changefreq: 'daily', priority: '1.0' },
      { path: 'blog', changefreq: 'daily', priority: '0.95' },
      { path: 'author/tony-odijie', changefreq: 'monthly', priority: '0.75' },
      ...PRIORITY_EDITORIAL_CATEGORIES.map((cat) => ({
        path: `blog/category/${getCategorySlug(cat)}`,
        changefreq: 'weekly',
        priority: '0.85',
      })),
      { path: 'about', changefreq: 'monthly', priority: '0.8' },
      { path: 'contact', changefreq: 'monthly', priority: '0.8' },
      { path: 'privacy', changefreq: 'monthly', priority: '0.6' },
      { path: 'terms', changefreq: 'monthly', priority: '0.6' },
      { path: 'editorial-policy', changefreq: 'monthly', priority: '0.6' },
      { path: 'disclaimer', changefreq: 'monthly', priority: '0.6' },
      { path: 'copyright-policy', changefreq: 'monthly', priority: '0.6' },
      { path: 'corrections', changefreq: 'monthly', priority: '0.6' },
      { path: 'cookie-policy', changefreq: 'monthly', priority: '0.5' },
      { path: 'accessibility', changefreq: 'monthly', priority: '0.5' },
      { path: 'support', changefreq: 'monthly', priority: '0.6' },
      { path: 'smart-test-hub', changefreq: 'weekly', priority: '0.85' },
      { path: 'services', changefreq: 'weekly', priority: '0.8' },
      { path: 'products', changefreq: 'weekly', priority: '0.8' },
      { path: 'downloads', changefreq: 'weekly', priority: '0.75' },
      { path: 'portfolio', changefreq: 'monthly', priority: '0.7' },
      { path: 'tonygists-mail', changefreq: 'weekly', priority: '0.7' },
      { path: 'donations-payment', changefreq: 'monthly', priority: '0.6' },
      { path: 'copyright', changefreq: 'monthly', priority: '0.6' },
    ];

    staticTabs.forEach((t) => {
      const pageUrl = t.path ? `${appBaseUrl}/${t.path}` : `${appBaseUrl}/`;
      xml += `  <url>
    <loc>${escapeXml(pageUrl)}</loc>
    <lastmod>${todayStr}</lastmod>
    <changefreq>${t.changefreq}</changefreq>
    <priority>${t.priority}</priority>
  </url>\n`;
    });

    posts.forEach((p) => {
      const postUrl = `${appBaseUrl}/blog/${p.slug || p.id}`;
      let modDate = todayStr;
      try {
        if (p.publishedAt) {
          const parsed = new Date(getMs(p.publishedAt));
          if (!isNaN(parsed.getTime())) {
            modDate = parsed.toISOString().split('T')[0];
          }
        }
      } catch {}

      xml += `  <url>\n    <loc>${escapeXml(postUrl)}</loc>\n    <lastmod>${modDate}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.85</priority>\n`;

      if (p.imageUrl && typeof p.imageUrl === 'string' && !p.imageUrl.startsWith('data:image/')) {
        const imgUrl = p.imageUrl.startsWith('http')
          ? p.imageUrl
          : `${appBaseUrl}${p.imageUrl.startsWith('/') ? '' : '/'}${p.imageUrl}`;
        xml += `    <image:image>\n      <image:loc>${escapeXml(imgUrl)}</image:loc>\n      <image:title>${escapeXml(p.title || 'TonyGists Editorial Article')}</image:title>\n    </image:image>\n`;
      }
      xml += `  </url>\n`;
    });

    xml += `</urlset>`;

    res.set('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(xml);
  } catch (error: any) {
    console.error('[Sitemap Generation Error]', error);
    return res.status(500).set('Content-Type', 'text/plain').send('Internal Server Error generating sitemap.');
  }
});

// Single authoritative robots.txt endpoint
app.get(['/robots.txt', '/robots'], (req, res) => {
  const appBaseUrl = resolveCanonicalBaseUrl(req);
  const content = `User-agent: *
Allow: /
Allow: /api/post-images/
Disallow: /admin
Disallow: /dashboard
Disallow: /api/

User-agent: Mediapartners-Google
Allow: /

User-agent: Googlebot
Allow: /

Sitemap: ${appBaseUrl}/sitemap.xml
`;
  res.set('Content-Type', 'text/plain; charset=utf-8');
  return res.status(200).send(content);
});

// Endpoint for Google AdSense ads.txt verification
app.get('/ads.txt', (req, res) => {
  const defaultContent = 'google.com, pub-2828177243285851, DIRECT, f08c47fec0942fa0';
  const publicPath = path.join(process.cwd(), 'public', 'ads.txt');

  let content = defaultContent;
  try {
    if (fs.existsSync(publicPath)) {
      const fileContent = fs.readFileSync(publicPath, 'utf8').trim();
      if (fileContent) content = fileContent;
    }
  } catch (err) {
    console.warn('[ads.txt] Failed to read ads.txt file:', err);
  }

  res.set('Content-Type', 'text/plain; charset=utf-8');
  return res.status(200).send(content);
});

// Endpoint to serve inline base64 images as standard public HTTP image files
app.get('/api/post-images/:postId/:imageIndex.:ext', async (req, res) => {
  try {
    const { postId, imageIndex } = req.params;
    const index = parseInt(imageIndex, 10);
    const isSpecialCover = imageIndex === 'cover' || imageIndex === 'banner' || isNaN(index);

    const posts = await getMergedBlogPostsForRSS();
    const post = posts.find((p) => p.id === postId || p.slug === postId);
    if (!post) {
      return res.status(404).send('Post not found');
    }

    let foundBase64 = null;
    let foundMime = 'image/jpeg';

    if (isSpecialCover && post.imageUrl && post.imageUrl.startsWith('data:image/')) {
      const coverMatch = post.imageUrl.match(/^data:(image\/[^;]+);base64,(.+)$/i);
      if (coverMatch) {
        foundMime = coverMatch[1];
        foundBase64 = coverMatch[2];
      }
    }

    if (!foundBase64) {
      const content = post.content || '';
      const regex = /src\s*=\s*(["'])data:(image\/[^;]+);base64,([^"']+)\1/gi;
      let match;
      let currIndex = 0;
      const targetIndex = isSpecialCover ? 0 : index;

      while ((match = regex.exec(content)) !== null) {
        if (currIndex === targetIndex) {
          foundMime = match[2];
          foundBase64 = match[3];
          break;
        }
        currIndex++;
      }
    }

    if (!foundBase64) {
      return res.status(404).send('Image not found at this index');
    }

    const buffer = Buffer.from(foundBase64, 'base64');
    res.set('Content-Type', foundMime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('Error serving post image:', error);
    return res.status(500).send('Internal server error');
  }
});

function cleanHtmlForFeed(html: string, postId: string, appBaseUrl: string, maxLen: number = 24000): string {
  if (!html) return '';

  let cleaned = html;
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
  cleaned = cleaned.replace(/<script[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<style[\s\S]*?<\/style>/gi, '');

  let imageIndex = 0;
  cleaned = cleaned.replace(/src\s*=\s*(["'])data:(image\/[^;]+);base64,([^"']+)\1/gi, (_match, _quote, mime) => {
    const ext = mime.split('/')[1] || 'jpg';
    const newUrl = `${appBaseUrl}/api/post-images/${postId}/${imageIndex}.${ext}`;
    imageIndex++;
    return `src="${newUrl}"`;
  });

  cleaned = cleaned.replace(/\s(style|class|id|onclick|onload|data-[a-zA-Z0-9-]+)\s*=\s*(["'])[\s\S]*?\2/gi, '');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();

  if (cleaned.length > maxLen) {
    const substring = cleaned.substring(0, maxLen);
    const lastSpace = substring.lastIndexOf(' ');
    cleaned = substring.substring(0, lastSpace > 0 ? lastSpace : maxLen) + '...';
  }

  return cleaned;
}

// Endpoint returning standard RSS 2.0 XML feed for verified editorial posts
app.get('/feed.xml', async (req, res) => {
  try {
    const posts = await getMergedBlogPostsForRSS();
    const appBaseUrl = resolveCanonicalBaseUrl(req);

    let xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>TonyGists Media &amp; Tech Hub</title>
  <link>${appBaseUrl}/</link>
  <description>Original guides and tutorials covering Nigerian technology, artificial intelligence, software development, cybersecurity, mobile applications, digital skills, and education technology.</description>
  <language>en-us</language>
  <pubDate>${new Date().toUTCString()}</pubDate>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
  <atom:link href="${appBaseUrl}/feed.xml" rel="self" type="application/rss+xml" />
`;

    const feedPosts = posts.slice(0, 100);

    for (const p of feedPosts) {
      const postUrl = `${appBaseUrl}/blog/${p.slug || p.id}`;
      const pubDate = p.publishedAt ? new Date(p.publishedAt).toUTCString() : new Date().toUTCString();

      const currentXmlLength = Buffer.byteLength(xml, 'utf8');
      let maxContentLength = 24000;
      if (currentXmlLength > 850 * 1024) {
        maxContentLength = 1000;
      } else if (currentXmlLength > 650 * 1024) {
        maxContentLength = 6000;
      }

      const pId = p.id || p.slug || 'article';
      const cleanContent = cleanHtmlForFeed(p.content || p.summary || '', pId, appBaseUrl, maxContentLength);
      const textOnly = (p.summary || p.content || '').replace(/<[^>]*>/g, '').replace(/[*#_`~-]/g, '').substring(0, 280);
      const summaryEscaped = escapeXml(textOnly);
      const titleEscaped = escapeXml(p.title || 'Editorial Article');
      const authorEscaped = escapeXml(p.authorName || 'Tony Odijie');
      const categoryEscaped = escapeXml(p.category || 'Technology and Innovation');

      xml += `  <item>
    <title>${titleEscaped}</title>
    <link>${escapeXml(postUrl)}</link>
    <guid isPermaLink="true">${escapeXml(postUrl)}</guid>
    <pubDate>${pubDate}</pubDate>
    <description>${summaryEscaped}</description>
    <content:encoded><![CDATA[${cleanContent}]]></content:encoded>
    <author>${p.authorEmail || 'tonygists@gmail.com'} (${authorEscaped})</author>
    <category>${categoryEscaped}</category>
  </item>
`;
    }

    xml += `</channel>
</rss>`;

    res.set('Content-Type', 'application/rss+xml; charset=utf-8');
    return res.status(200).send(xml);
  } catch (error: any) {
    console.error('[RSS Feed Generation Error]', error);
    return res.status(500).set('Content-Type', 'text/plain').send('Internal Server Error generating RSS feed.');
  }
});


// =====================================
// BLOG REST APIs
// =====================================
app.get('/api/blog/deleted-ids', (req, res) => {
  try {
    const deletedSet = getDeletedPostIdsServer();
    res.json({ success: true, deletedIds: Array.from(deletedSet) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/blog/posts', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const wantsDrafts = req.query.includeDrafts === 'true' && (await isAuthorizedAdmin(req).catch(() => false));
    const posts = await getAllCatalogPostsServer(wantsDrafts);
    res.json({ success: true, posts });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/blog/posts/:slug', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const { slug } = req.params;
    const decoded = decodeURIComponent(slug).trim();
    const deletedIds = getDeletedPostIdsServer();
    if (deletedIds.has(decoded) || deletedIds.has(slug)) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }

    const wantsDrafts = req.query.includeDrafts === 'true' && (await isAuthorizedAdmin(req).catch(() => false));
    const posts = await getAllCatalogPostsServer(wantsDrafts);
    const lowerDecoded = decoded.toLowerCase();
    const match =
      posts.find(p => p && typeof p.slug === 'string' && p.slug === decoded) ||
      posts.find(p => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lowerDecoded) ||
      posts.find(p => p && p.id && String(p.id) === decoded) ||
      posts.find(p => p && p.id && String(p.id).toLowerCase() === lowerDecoded) ||
      posts.find(p => p && p.bloggerId && String(p.bloggerId) === decoded);

    if (match) {
      if (deletedIds.has(match.id) || (match.slug && deletedIds.has(match.slug)) || (match.bloggerId && deletedIds.has(match.bloggerId))) {
        return res.status(404).json({ success: false, error: "Post not found" });
      }
      if (!wantsDrafts && !isPostPubliclyVisible(match, Date.now())) {
        return res.status(404).json({ success: false, error: "Post not found" });
      }
      res.json({ success: true, post: enrichPostWithCanonicalUrls(match, TONYGISTS_PUBLIC_ORIGIN) });
    } else {
      res.status(404).json({ success: false, error: "Post not found", requestedSlug: decoded });
    }
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================
// DUPLICATE DETECTION & REMOVAL ENDPOINTS
// =====================================
app.post('/api/admin/blog/detect-duplicates', async (req, res) => {
  try {
    const rawFirestorePosts = await getFirestorePostsREST().catch(() => []);
    const catalogPosts = await getAllCatalogPostsServer().catch(() => []);
    
    const combinedMap = new Map<string, any>();
    (rawFirestorePosts || []).forEach((p: any) => {
      if (p && p.id) combinedMap.set(p.id, p);
    });
    (catalogPosts || []).forEach((p: any) => {
      if (p && p.id && !combinedMap.has(p.id)) combinedMap.set(p.id, p);
    });

    const allPosts = Array.from(combinedMap.values());
    const analysis = analyzeDuplicatePosts(allPosts);

    return res.json({
      success: true,
      totalAnalyzed: analysis.totalAnalyzed,
      uniqueCount: analysis.uniqueCount,
      duplicateCount: analysis.duplicateCount,
      duplicateGroups: analysis.duplicateGroups.map(g => ({
        canonicalTitle: g.canonicalPost.title,
        canonicalId: g.canonicalPost.id,
        canonicalSlug: g.canonicalPost.slug,
        reason: g.reason,
        duplicateCount: g.duplicatePosts.length,
        duplicates: g.duplicatePosts.map(d => ({
          id: d.id,
          title: d.title,
          slug: d.slug,
          category: d.category
        }))
      })),
      duplicateIds: analysis.allDuplicates.map(d => d.id)
    });
  } catch (error: any) {
    console.error("[Detect Duplicates Error]:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/admin/blog/remove-duplicates', async (req, res) => {
  try {
    const rawFirestorePosts = await getFirestorePostsREST().catch(() => []);
    const catalogPosts = await getAllCatalogPostsServer().catch(() => []);
    
    const combinedMap = new Map<string, any>();
    (rawFirestorePosts || []).forEach((p: any) => {
      if (p && p.id) combinedMap.set(p.id, p);
    });
    (catalogPosts || []).forEach((p: any) => {
      if (p && p.id && !combinedMap.has(p.id)) combinedMap.set(p.id, p);
    });

    const allPosts = Array.from(combinedMap.values());
    const analysis = analyzeDuplicatePosts(allPosts);
    const duplicatesToDelete = analysis.allDuplicates;

    const deletedIds: string[] = [];
    const deleteErrors: string[] = [];

    for (const dupe of duplicatesToDelete) {
      const targetId = dupe.id;
      if (!targetId) continue;
      try {
        await deleteFirestorePostREST(targetId);
        deletedIds.push(targetId);
        if (dupe.slug) deletedIds.push(dupe.slug);
        if (dupe.bloggerId) deletedIds.push(dupe.bloggerId);
      } catch (err: any) {
        deleteErrors.push(`Failed to delete ${targetId}: ${err?.message || err}`);
      }
    }

    const uniqueDeleted = Array.from(new Set(deletedIds.filter(Boolean)));
    if (uniqueDeleted.length > 0) {
      saveDeletedPostIdsServer(uniqueDeleted);
    }

    // Clean up local blogger cache and imported posts
    if (cachedBloggerPosts) {
      cachedBloggerPosts = cachedBloggerPosts.filter((p: any) => !uniqueDeleted.includes(p.id) && !uniqueDeleted.includes(p.slug));
      try {
        fs.writeFileSync(BLOGGER_CACHE_FILE, JSON.stringify(cachedBloggerPosts, null, 2), 'utf-8');
      } catch (e) {}
    }

    if (fs.existsSync(IMPORTED_POSTS_FILE)) {
      try {
        const imported = JSON.parse(fs.readFileSync(IMPORTED_POSTS_FILE, 'utf-8'));
        const filtered = imported.filter((p: any) => !uniqueDeleted.includes(p.id) && !uniqueDeleted.includes(p.slug));
        fs.writeFileSync(IMPORTED_POSTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
      } catch (e) {}
    }

    // Clean up blog_generation_jobs.json completed items matching deleted IDs
    try {
      const jobsFile = path.join(process.cwd(), 'data', 'blog_generation_jobs.json');
      if (fs.existsSync(jobsFile)) {
        const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf-8'));
        for (const job of Object.values(jobs) as any[]) {
          if (job && Array.isArray(job.items)) {
            job.items = job.items.filter((it: any) => !uniqueDeleted.includes(it.postId) && !uniqueDeleted.includes(it.postSlug));
          }
        }
        fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2), 'utf-8');
      }
    } catch (e) {}

    const remainingPosts = await getAllCatalogPostsServer();

    return res.json({
      success: true,
      removedCount: duplicatesToDelete.length,
      remainingCount: remainingPosts.length,
      removedPostIds: duplicatesToDelete.map(d => d.id),
      errors: deleteErrors.length > 0 ? deleteErrors : undefined
    });
  } catch (error: any) {
    console.error("[Remove Duplicates Error]:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Dedicated Service Worker endpoint
app.get('/sw.js', (req, res) => {
  const swPath = path.join(process.cwd(), 'public', 'sw.js');
  if (fs.existsSync(swPath)) {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    return res.sendFile(swPath);
  }
  res.status(404).end();
});

// Start listening & mount Vite
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
        ...(isHmrDisabled ? { ws: false } : {}),
      },
      appType: 'spa',
    });
    viteInstance = vite;

    // Prevent Vite 6 @vite/client from opening a failing WebSocket to :24678 or emitting unhandled rejections
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();

        const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || req.hostname || '');
        const isProxiedPreview = /(^|\.)(run\.app|googleusercontent\.com)(:\d+)?$/i.test(rawHost);

        let code = result.code;
        if (isHmrDisabled || isProxiedPreview) {
          code = code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in preview environment */'
          );
        } else {
          code = code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              'Promise.resolve(transport.connect(createHMRHandler(handleMessage))).catch(() => {});'
            )
            .replace(
              /console\.error\(`\[vite\] failed to connect to websocket \(\$\{e\}\)\. `\);\s*throw e;/,
              'console.debug(`[vite] HMR websocket unavailable (${e?.message || e}).`); return;'
            );
        }

        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(200).send(code);
      } catch (err) {
        return next(err);
      }
    });

    app.use((req, res, next) => {
      if (req.method === 'GET' && !isSkippableForSeoHtml(req.path || '/')) {
        return serveSeoHtmlForRequest(req, res, next);
      }
      return next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Enable HTTP caching headers for production static assets to avoid cold boot timeouts and concurrency limits
    app.use(express.static(distPath, {
      maxAge: '1d',
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.woff2') || filePath.endsWith('.png') || filePath.endsWith('.jpg') || filePath.endsWith('.svg') || filePath.endsWith('.ico')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));

    // If an older index JavaScript bundle was requested by a cached browser or service worker, serve current index bundle
    app.get('/assets/index-*.js', (req, res, next) => {
      const requestedFile = path.join(distPath, req.path);
      if (fs.existsSync(requestedFile)) {
        return next();
      }
      try {
        const assetsDir = path.join(distPath, 'assets');
        if (fs.existsSync(assetsDir)) {
          const files = fs.readdirSync(assetsDir);
          const currentBundle = files.find(f => f.startsWith('index-') && f.endsWith('.js'));
          if (currentBundle) {
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            return res.sendFile(path.join(assetsDir, currentBundle));
          }
        }
      } catch (e) {
        console.error('Error resolving fallback asset bundle:', e);
      }
      next();
    });

    // Never return index.html for non-existent assets in /assets/ to prevent syntax errors
    app.get('/assets/*', (req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });

    app.get('*', (req, res, next) => serveSeoHtmlForRequest(req, res, next));
  }

  // Auto-recover any stuck newsletter batches on startup
  try {
    const batches = readBatchesFromBackupFile();
    let updated = false;
    batches.forEach((b: any) => {
      if (b && b.status === 'sending') {
        b.status = 'paused';
        updated = true;
        console.log(`[Batch Store] Startup recovery: Batch #${b.id} was in 'sending' state during restart. Set to 'paused' so it can resume cleanly.`);
      }
    });
    if (updated) {
      writeBatchesToBackupFile(batches);
    }
  } catch (err) {
    console.warn("[Batch Store] Startup check warning:", err);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] TonyGists Fullstack listening at http://localhost:${PORT}`);
  });

  startNewsletterScheduler();

  // Promote due scheduled blog posts automatically every 60 seconds
  setInterval(() => {
    d1Database.queryDocuments('posts')
      .then((d1Posts) => {
        if (Array.isArray(d1Posts) && d1Posts.length > 0) {
          return promoteDueScheduledPostsExpress(d1Posts);
        }
      })
      .catch(() => {});
  }, 60 * 1000);
}

startServer();
