import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  addDoc,
  updateDoc, 
  deleteDoc, 
  deleteField,
  query, 
  where, 
  orderBy, 
  limit, 
  increment,
  Timestamp,
  serverTimestamp,
  onSnapshot,
  notifyCollectionListeners
} from './firestoreMock';
import { auth, isUserAdmin, getUserRole } from './firebase';

const db = null;
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}
export function handleFirestoreError(err: any, op: any, path: any): never {
  console.error("Local DB operation error:", err, op, path);
  throw err;
}
import { deduplicateBlogPosts, getUniquePostImage } from './blogDeduplication';
import {
  enrichPostWithCanonicalUrls,
  isGenuineBloggerPost,
  isPostPubliclyVisible,
  parseWatDateTimeToIso,
  getPostTimestampMs,
} from './blogPublishing';
import { 
  BlogPost, 
  Comment, 
  TechService, 
  TechProduct, 
  PortfolioItem, 
  Order, 
  Inquiry, 
  AdPlacement, 
  Subscriber, 
  SubscriberCategoryPreferences,
  SiteSettings,
  AboutMember,
  CustomHtmlSnippet,
  Certification,
  ContactHub,
  Testimonial,
  DownloadItem,
  AdvertisementBooking,
  InfoPage,
  BankAccount,
  AppStoreItem,
  SiteUser,
  SitePage,
  PageAuditLog,
  PaymentOption,
  PaymentAuditLog,
  CommunityGuidelineSection,
  PageCustomSection,
  SidebarWidget,
  SidebarSettings,
  SidebarWidgetType,
  SidebarDisplayRule,
  SentNewsletter,
  NewsletterBatch,
  NewsletterBatchRecipient,
  NewsletterBatchJobProgress,
  NewsletterBatchState,
  NewsletterScheduleRecurrence,
  NewsletterScheduleStatus,
  NewsletterAttachment,
  ScheduledNewsletter,
  NewsletterAnalyticsSummary,
  BatchPlanSlice,
  MultiBatchCampaignPlan
} from '../types';
import {
  BLOCKED_UNSUBSCRIBED_WARNING,
  buildCombinedSuppressionSet,
  evaluateNewsletterRecipientEligibility,
  normalizeNewsletterEmail,
} from './newsletterHelpers';
import { getSampleCommentsForPost, generateSampleCommentsForPosts } from './sampleDiscussions';
import { analyzeCommentSpam } from './blogAutomation';
import { generateSeoSlug, isInternalIdentifier, sanitizeSlug } from './slugUtils';
import { filterPublicBankAccounts, mergeBankAccountLists } from './bankAccountsPublic';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from './postTitleGenerator';
import { IMPORTED_POSTS } from '../data/importedPosts';
import { EXPANDED_BLOG_POSTS } from '../data/blogArticles';
import {
  formatViewCount,
  formatExactViewCount,
  generateInitialPostViews,
  getPostViewCount,
  incrementPostViewCount,
  setPostViewCount,
  resetPostViewCount,
  migratePostsViewCounts,
  MAX_ALLOWED_VIEWS
} from './viewCount';
import {
  formatCommentCount,
  formatExactCommentCount,
  generateInitialPostComments,
  getPostCommentCount,
  getRealApprovedCommentsCount,
  filterPostApprovedComments,
  filterPostRealVisitorComments,
  filterPostEditorialStarters,
  getPostDiscussionBreakdown,
  incrementPostCommentCount,
  setPostCommentCount,
  resetPostCommentCount,
  migratePostsCommentCounts,
  MAX_ALLOWED_COMMENTS
} from './commentCount';
import {
  commentBelongsToPost,
  generateEditorialDiscussionStarters,
  isCommentPublished,
  isCommentPendingModeration,
  isEditorialComment,
  isLegacyEditorialStarter,
  isRealVisitorComment,
  mergeCommentReplies,
  DEFAULT_STARTERS_PER_POST
} from './editorialDiscussions';
import {
  AVATAR_DESIGN_VARIANTS,
  AVATAR_COLOR_PALETTES,
  DEFAULT_EDITORIAL_PERSONAS,
  buildPersonaAvatarRef,
  normalizePersonaRecord,
  sanitizePersonaPool,
  resolvePersonaForComment,
} from './editorialPersonas';
import {
  extractEmailsFromText,
  normalizeEmail,
  isValidEmail,
  emailToDocId,
  BulkEmailExtractionResult
} from './emailUtils';

export {
  generateSeoSlug,
  isInternalIdentifier,
  sanitizeSlug,
  formatViewCount,
  formatExactViewCount,
  generateInitialPostViews,
  getPostViewCount,
  incrementPostViewCount,
  setPostViewCount,
  resetPostViewCount,
  migratePostsViewCounts,
  MAX_ALLOWED_VIEWS,
  formatCommentCount,
  formatExactCommentCount,
  generateInitialPostComments,
  getPostCommentCount,
  getRealApprovedCommentsCount,
  filterPostApprovedComments,
  filterPostRealVisitorComments,
  filterPostEditorialStarters,
  getPostDiscussionBreakdown,
  commentBelongsToPost,
  generateEditorialDiscussionStarters,
  isCommentPublished,
  isCommentPendingModeration,
  isEditorialComment,
  isLegacyEditorialStarter,
  isRealVisitorComment,
  mergeCommentReplies,
  AVATAR_DESIGN_VARIANTS,
  AVATAR_COLOR_PALETTES,
  DEFAULT_EDITORIAL_PERSONAS,
  buildPersonaAvatarRef,
  normalizePersonaRecord,
  sanitizePersonaPool,
  resolvePersonaForComment,
  incrementPostCommentCount,
  setPostCommentCount,
  resetPostCommentCount,
  migratePostsCommentCounts,
  MAX_ALLOWED_COMMENTS,
  extractEmailsFromText,
  normalizeEmail,
  isValidEmail,
  emailToDocId
};
export type { BulkEmailExtractionResult };

export function slugify(text: string): string {
  return generateSeoSlug(text);
}

// ==========================================
// 1A-2. TIMESTAMP UTILITIES
// ==========================================

export function parseToMs(timestamp: any): number {
  if (!timestamp) return 0;
  if (typeof timestamp === 'number') return isNaN(timestamp) ? 0 : timestamp;
  if (timestamp instanceof Date) return isNaN(timestamp.getTime()) ? 0 : timestamp.getTime();
  if (timestamp && typeof timestamp.toDate === 'function') {
    try {
      const d = timestamp.toDate();
      return isNaN(d.getTime()) ? 0 : d.getTime();
    } catch {
      return 0;
    }
  }
  if (timestamp && typeof timestamp === 'object') {
    if (timestamp.seconds !== undefined) {
      const sec = Number(timestamp.seconds);
      return isNaN(sec) ? 0 : sec * 1000;
    }
    if (timestamp._seconds !== undefined) {
      const sec = Number(timestamp._seconds);
      return isNaN(sec) ? 0 : sec * 1000;
    }
  }
  if (typeof timestamp === 'string') {
    const parsed = Date.parse(timestamp);
    if (!isNaN(parsed) && parsed > 0) return parsed;
    const num = Number(timestamp);
    if (!isNaN(num) && num > 0) {
      return num < 10000000000 ? num * 1000 : num;
    }
  }
  return 0;
}

export function safeToISOString(timestamp: any): string {
  const fallbackIso = '2026-08-01T12:00:00.000Z';
  if (!timestamp) return fallbackIso;
  const ms = parseToMs(timestamp);
  if (ms <= 0) return fallbackIso;
  try {
    return new Date(ms).toISOString();
  } catch {
    return fallbackIso;
  }
}

export function safeFormatDate(val: any, fallback: string = 'N/A'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallback : d.toLocaleDateString();
  } catch {
    return fallback;
  }
}

export function safeFormatDateTime(val: any, fallback: string = 'N/A'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallback : d.toLocaleString();
  } catch {
    return fallback;
  }
}

export function safeFormatTime(val: any, fallback: string = 'Active'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallback : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return fallback;
  }
}

export function formatSubscriberDate(val: any, fallback: string = 'N/A'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallback : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return fallback;
  }
}

export function formatSubscriberTime(val: any, fallback: string = 'N/A'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallback : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } catch {
    return fallback;
  }
}

export function formatSubscriberDateTime(val: any, fallback: string = 'N/A'): string {
  if (!val) return fallback;
  const ms = parseToMs(val);
  if (ms <= 0) return fallback;
  try {
    const d = new Date(ms);
    if (isNaN(d.getTime())) return fallback;
    const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${dateStr} ${timeStr}`;
  } catch {
    return fallback;
  }
}

// ==========================================
// 1B. USER PROFILES & AUTHORIZATION
// ==========================================

export async function syncUserProfile(user: any): Promise<SiteUser> {
  if (!user || !user.uid) {
    throw new Error("Cannot sync null user");
  }
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const userSnap = await safeGetDoc(userRef, 15000);

  const resolvedRole = getUserRole(user);
  const now = new Date().toISOString();

  if (userSnap === null) {
    console.warn("[syncUserProfile] Fetch timed out or failed. Bypassing write to protect profile data.");
    return {
      uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
      photoURL: user.photoURL || '',
      role: resolvedRole,
      createdAt: now,
      updatedAt: now,
      status: 'active',
      phone: '',
      location: ''
    };
  }

  if (userSnap.exists()) {
    const existing = userSnap.data();
    const role: 'super_admin' | 'admin' | 'user' = resolvedRole;
    const updatedUser: SiteUser = {
      uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
      photoURL: user.photoURL || '',
      role,
      createdAt: existing.createdAt || now,
      updatedAt: now,
      status: existing.status || 'active',
      phone: existing.phone || '',
      location: existing.location || ''
    };
    await setDoc(userRef, updatedUser, { merge: true });
    return updatedUser;
  } else {
    const newUser: SiteUser = {
      uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
      photoURL: user.photoURL || '',
      role: resolvedRole,
      createdAt: now,
      updatedAt: now,
      status: 'active',
      phone: '',
      location: ''
    };
    await setDoc(userRef, newUser);
    return newUser;
  }
}

export async function fetchAllUsers(): Promise<SiteUser[]> {
  try {
    const snap = await safeGetDocs(query(collection(db, 'users')), 4000);
    if (!snap || snap.empty) return [];
    const list: SiteUser[] = [];
    snap.forEach((d: any) => {
      list.push({ uid: d.id, ...d.data() } as SiteUser);
    });
    return list;
  } catch (err) {
    console.warn("Notice fetching users:", err);
    return [];
  }
}

export async function updateUserRecord(uid: string, updates: Partial<SiteUser>): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      ...updates,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteUserRecord(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
import { 
  FALLBACK_SERVICES, 
  FALLBACK_PRODUCTS, 
  FALLBACK_POSTS, 
  FALLBACK_PORTFOLIO,
  AD_SLOTS_FALLBACK,
  FALLBACK_CERTIFICATIONS,
  FALLBACK_HTML_SNIPPETS,
  FALLBACK_PAYMENT_OPTIONS
} from '../data/mockData';

// --- DATABASE COLLECTIONS ENUM / STRINGS ---
const COLL_POSTS = 'posts';
const COLL_COMMENTS = 'comments';
const COLL_SERVICES = 'services';
const COLL_PRODUCTS = 'products';
const COLL_PORTFOLIO = 'portfolio';
const COLL_ORDERS = 'orders';
const COLL_INQUIRIES = 'inquiries';
const COLL_ADS = 'ads';
const COLL_SUBSCRIBERS = 'subscribers';
const COLL_SETTINGS = 'site_settings';
const COLL_ABOUT_MEMBERS = 'about_members';
const COLL_HTML_SNIPPETS = 'html_snippets';
const COLL_CERTIFICATIONS = 'certifications';
const COLL_CONTACT_HUBS = 'contact_hubs';
const COLL_TESTIMONIALS = 'testimonials';
const COLL_DOWNLOADS = 'downloads';
const COLL_ADVERT_BOOKINGS = 'advertisement_bookings';
const COLL_INFO_PAGES = 'info_pages';
const COLL_PAYMENT_METHODS = 'payment_methods';
const COLL_PAYMENT_AUDIT_LOGS = 'payment_audit_logs';

/**
 * Safe wrapper for getDocs with timeout safety net.
 * Prevents Firestore queries from hanging indefinitely when offline or network drops.
 */
export async function safeGetDocs(
  queryRef: any,
  timeoutMs = 15000
): Promise<any | null> {
  return new Promise((resolve) => {
    let finished = false;
    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        console.warn(`[Firestore Read Guard] getDocs timed out after ${timeoutMs}ms. Utilizing local fallback cache.`);
        resolve(null);
      }
    }, timeoutMs);

    getDocs(queryRef)
      .then((snap) => {
        if (!finished) {
          finished = true;
          clearTimeout(timer);
          resolve(snap);
        }
      })
      .catch((err) => {
        if (!finished) {
          finished = true;
          clearTimeout(timer);
          console.warn("[Firestore Read Guard] getDocs error:", err?.message || err);
          resolve(null);
        }
      });
  });
}

/**
 * Safe wrapper for getDoc with timeout safety net.
 * Prevents Firestore doc fetches from hanging indefinitely when offline or network drops.
 */
export async function safeGetDoc(
  docRef: any,
  timeoutMs = 15000
): Promise<any | null> {
  return new Promise((resolve) => {
    let finished = false;
    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        console.warn(`[Firestore Read Guard] getDoc timed out after ${timeoutMs}ms. Utilizing local fallback cache.`);
        resolve(null);
      }
    }, timeoutMs);

    getDoc(docRef)
      .then((snap) => {
        if (!finished) {
          finished = true;
          clearTimeout(timer);
          resolve(snap);
        }
      })
      .catch((err) => {
        if (!finished) {
          finished = true;
          clearTimeout(timer);
          console.warn("[Firestore Read Guard] getDoc error:", err?.message || err);
          resolve(null);
        }
      });
  });
}

// Global Zero-Cost In-Memory & LocalStorage Cache Layer for Firestore Read Protection
const MEMORY_COLLECTION_CACHE = new Map<string, { data: any[]; timestamp: number }>();
const CACHE_EXPIRY_MS = 60 * 60 * 1000; // 1 Hour Cache Expiry

export function getCachedCollection<T>(key: string): T[] | null {
  try {
    const memoryHit = MEMORY_COLLECTION_CACHE.get(key);
    if (memoryHit && (Date.now() - memoryHit.timestamp < CACHE_EXPIRY_MS)) {
      return memoryHit.data as T[];
    }
    if (typeof localStorage !== 'undefined') {
      const localHit = localStorage.getItem(`tg_cache_${key}`);
      if (localHit) {
        const parsed = JSON.parse(localHit);
        if (parsed && Array.isArray(parsed.data) && (Date.now() - parsed.timestamp < CACHE_EXPIRY_MS)) {
          MEMORY_COLLECTION_CACHE.set(key, parsed);
          return parsed.data as T[];
        }
      }
    }
  } catch (e) {}
  return null;
}

export function setCachedCollection<T>(key: string, data: T[]): void {
  try {
    if (!data) return;
    const entry = { data, timestamp: Date.now() };
    MEMORY_COLLECTION_CACHE.set(key, entry);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`tg_cache_${key}`, JSON.stringify(entry));
    }
  } catch (e) {}
}

export function invalidateCachedCollection(key: string): void {
  try {
    MEMORY_COLLECTION_CACHE.delete(key);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`tg_cache_${key}`);
    }
  } catch (e) {}
}

/**
 * Ensures Firestore has basic settings and assets populated.
 * Runs on application landing or first user bootstrap.
 */
export async function seedDatabaseIfEmpty() {
  try {
    if (typeof window !== 'undefined' && localStorage.getItem('tg_db_seeded') === 'true') {
      return;
    }
  } catch {}

  const pathSettings = COLL_SETTINGS;
  try {
    const settingsDocRef = doc(db, pathSettings, 'main');
    const settingsSnap = await safeGetDoc(settingsDocRef, 2500);
    
    if (settingsSnap === null) {
      console.warn("[Auto-Seeding Bypassed] Site settings fetch timed out or failed. Bypassing database seeding to prevent overwrites.");
      return;
    }
    
    if (settingsSnap.exists()) {
      try {
        if (typeof window !== 'undefined') localStorage.setItem('tg_db_seeded', 'true');
      } catch {}
      return; // Database is already initialized
    }

    console.log("TonyGists DB is blank. Launching auto-seeding sequence...");
    
    // 1. Seed site settings
    const defaultSettings: SiteSettings = {
      id: 'main',
      heroTitle: 'Tonygists Media and Tech Hub',
      heroSubtitle: 'Innovating Technology. Empowering People. Connecting Possibilities.',
      contactPhone: '+234 705 801 6223',
      contactEmail: 'tonygists@gmail.com',
      whatsappNumber: '2347058016223',
      aboutMission: 'To develop reliable digital solutions, provide valuable media content, promote technology adoption and empower organisations and individuals through innovation, creativity and practical technology.',
      aboutVision: 'To become a recognised digital technology and media brand delivering innovative solutions that empower individuals, businesses and institutions across Africa and beyond.',
      aboutEstablishedYear: '2018',
      aboutEstablishedDesc: 'Built as a digital media, software engineering, and educational technology company.',
      aboutLicensesCount: 'EdTech & Dev',
      aboutLicensesDesc: 'Software engineering, CBT assessment tools, and school portals designed for reliable everyday use.',
      aboutHeroTitle: 'Innovating Technology. Empowering People. Connecting Possibilities.',
      aboutHeroSubtitle: 'A modern digital technology company delivering solutions that make businesses smarter, education more accessible and everyday digital experiences better.',
      aboutWhoWeAreTitle: 'Who We Are',
      aboutWhoWeAreText: 'Tonygists Media and Tech Hub is a technology and digital media company focused on building useful digital products, developing innovative software solutions and connecting people with valuable information and technology services.',
      aboutSystemsCardTitle: 'Tonygists Media and Tech Hub',
      aboutSystemsCardText: 'We combine creativity, technology and innovation to develop practical digital solutions for individuals, educational institutions, businesses and organisations.',
      applicationsDirectoryTitle: 'Tonygists Digital Products & Applications',
      applicationsDirectorySubtitle: 'Explore digital products, educational platforms, communication tools, productivity software, and business services built by Tonygists Media and Tech Hub.',
      contactAddress: 'Lagos, Nigeria',
      contactBranches: 'Digital Desk: Lagos, Nigeria • Online Support Worldwide',
      socialFbPageId1: '1043232812291',
      socialFbPageToken1: '',
      socialFbPageId2: '5813292102123',
      socialFbPageToken2: '',
      socialFbPageId3: '9841235123412',
      socialFbPageToken3: '',
      socialIgUserId: 'instagram_gists_biz_id',
      socialIgToken: '',
      socialTwitterToken: '',
      socialLiveModeActive: false
    };
    await setDoc(settingsDocRef, defaultSettings);

    // 2. Seed services
    for (const service of FALLBACK_SERVICES) {
      await setDoc(doc(db, COLL_SERVICES, service.id), service);
    }

    // 3. Seed products
    for (const prod of FALLBACK_PRODUCTS) {
      await setDoc(doc(db, COLL_PRODUCTS, prod.id), prod);
    }

    // 4. Seed blog posts
    for (const post of FALLBACK_POSTS) {
      const timestamp = Timestamp.now();
      const firestorePost = {
        ...post,
        publishedAt: timestamp,
        updatedAt: timestamp
      };
      await setDoc(doc(db, COLL_POSTS, post.id), firestorePost);
    }

    // 5. Seed portfolio
    for (const port of FALLBACK_PORTFOLIO) {
      await setDoc(doc(db, COLL_PORTFOLIO, port.id), port);
    }

    // 6. Seed default Ads
    for (const ad of AD_SLOTS_FALLBACK) {
      await setDoc(doc(db, COLL_ADS, ad.id), ad);
    }

    // 7. Seed Team Specialists / About contents (database is single source of truth, no auto-recreating deleted specialists)

    // 8. Seed Certifications
    for (const cert of FALLBACK_CERTIFICATIONS) {
      await setDoc(doc(db, COLL_CERTIFICATIONS, cert.id), cert);
    }

    // 9. Seed HTML Snippets
    for (const snippet of FALLBACK_HTML_SNIPPETS) {
      await setDoc(doc(db, COLL_HTML_SNIPPETS, snippet.id), snippet);
    }

    // 10. Seed default App Store items
    const COLL_APPS = 'apps';
    try {
      const appsSnap = await safeGetDocs(query(collection(db, COLL_APPS), limit(1)), 15000);
      if (appsSnap === null) {
        console.warn("[Apps Seeding Bypassed] App Store fetch timed out or failed. Bypassing app seeding to prevent overwrites.");
      } else if (appsSnap.empty) {
        console.log("Seeding default App Store items to Firestore...");
        const DEFAULT_APPS: AppStoreItem[] = [
          {
            id: 'app_bible',
            name: 'Tonygists Bible',
            packageName: 'com.tonygists.bible',
            developer: 'TonyGists Media',
            category: 'Books & Reference',
            shortDescription: 'A comprehensive offline Holy Bible application with study guides and daily devotional integrations.',
            fullDescription: 'Discover the ultimate spiritual companion with Tonygists Bible. This app operates entirely offline, providing the complete Old and New Testaments alongside interactive study guides, daily verse highlights, bookmarking capabilities, and seamless synchronization with TonyGists news feeds.\n\nKey Features:\n• 100% Offline Access: Read the scriptures anywhere without requiring internet.\n• Multi-Translation Support: Switch between popular translations dynamically.\n• Daily Devotional Reading: In-app spiritual guides to keep your faith active.\n• Smart Bookmarking & Notes: Save your favorite verses and write private reflections.\n• Adjustable Text Sizes: High accessibility and comfortable viewing mode.',
            version: '2.4.0',
            apkSize: '18.5 MB',
            minAndroidVersion: 'Android 6.0+',
            downloadUrl: 'https://appstore.tonygists.name.ng/uploads/tonygists_bible.apk',
            iconUrl: '/images/editorial/cbt-education.jpg',
            screenshots: [
              '/images/editorial/cbt-education.jpg',
              '/images/editorial/digital-skills.jpg'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: true,
            isTrending: true,
            downloadsCount: 0,
            starRating: 4.8,
            changelog: '• Added King James Version (KJV) and American Standard Version (ASV) support.\n• Fixed offline search indexing performance issues.\n• Reduced application file size by 15%.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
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
            iconUrl: '/images/editorial/mobile-dev.jpg',
            screenshots: [
              '/images/editorial/mobile-dev.jpg',
              '/images/editorial/cloud-infra.jpg'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: false,
            isTrending: true,
            downloadsCount: 0,
            starRating: 4.6,
            changelog: '• Improved javascript rendering engine speed.\n• Updated SSL certificate handling for secure student portals.\n• Fixed bookmarks overlay bug on smaller screens.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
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
            iconUrl: '/images/editorial/cybersecurity.jpg',
            screenshots: [
              '/images/editorial/cybersecurity.jpg',
              '/images/editorial/mobile-dev.jpg'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: true,
            isTrending: false,
            downloadsCount: 0,
            starRating: 4.7,
            changelog: '• Optimized GPS polling intervals to save battery on Android 13+.\n• Added interactive map visualizer using OpenStreetMap.\n• Integrated family member emergency SOS triggers.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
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
            iconUrl: '/images/editorial/software-dev.jpg',
            screenshots: [
              '/images/editorial/software-dev.jpg',
              '/images/editorial/nigerian-business.jpg'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: false,
            isTrending: false,
            downloadsCount: 0,
            starRating: 4.5,
            changelog: '• Added direct integration with TonyGists Portal newsletters.\n• Reduced RAM usage during heavy folder syncing.\n• Implemented biological fingerprint biometric login support.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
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
            iconUrl: '/images/editorial/cbt-education.jpg',
            screenshots: [
              '/images/editorial/cbt-education.jpg',
              '/images/editorial/digital-skills.jpg'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: true,
            isTrending: true,
            downloadsCount: 0,
            starRating: 4.9,
            changelog: '• Updated UTME & WAEC practice bank structure.\n• Improved screen layout for tablet devices.\n• Added bookmark folder for difficult questions.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ];
        for (const app of DEFAULT_APPS) {
          await setDoc(doc(db, COLL_APPS, app.id), app);
        }
      }
    } catch (appsErr: any) {
      console.warn("Client-side apps seeding skipped/not-authorized:", appsErr?.message);
    }

    console.log("Seeding routine completed successfully.");
  } catch (error: any) {
    console.warn("Database seeding checked or skipped (quota/offline notice):", error?.message || error);
  }
}

// ==========================================
// 1. BLOG POST SERVICE
// ==========================================

function getDeletedPostIds(): Set<string> {
  try {
    const raw = localStorage.getItem('tonygists_deleted_post_ids');
    if (raw) {
      return new Set(JSON.parse(raw));
    }
  } catch (e) {}
  return new Set();
}

export function isPostDeleted(id: string): boolean {
  if (!id) return false;
  const decoded = decodeURIComponent(id).trim();
  const set = getDeletedPostIds();
  return set.has(id.trim()) || set.has(decoded);
}

export function addDeletedPostIds(ids: string[]): void {
  try {
    const set = getDeletedPostIds();
    ids.forEach(id => {
      if (id) set.add(id.trim());
    });
    localStorage.setItem('tonygists_deleted_post_ids', JSON.stringify(Array.from(set)));
  } catch (e) {}
}

export function removeDeletedPostIds(ids: string[]): void {
  try {
    const cleanIds = ids.map(id => String(id || '').trim()).filter(Boolean);
    if (cleanIds.length === 0) return;
    const set = getDeletedPostIds();
    let changed = false;
    cleanIds.forEach(id => {
      if (set.delete(id)) changed = true;
    });
    if (changed) {
      localStorage.setItem('tonygists_deleted_post_ids', JSON.stringify(Array.from(set)));
    }
  } catch (e) {}
}

const DELETED_IDS_SYNC_TTL_MS = 60 * 1000;
let lastDeletedIdsSyncAt = 0;
let deletedIdsSyncInflight: Promise<void> | null = null;

export async function syncDeletedIdsFromServer(): Promise<void> {
  const now = Date.now();
  if (lastDeletedIdsSyncAt > 0 && now - lastDeletedIdsSyncAt < DELETED_IDS_SYNC_TTL_MS) {
    return;
  }
  if (deletedIdsSyncInflight) {
    return deletedIdsSyncInflight;
  }
  deletedIdsSyncInflight = (async () => {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
      try {
        const res = await fetch('/api/blog/deleted-ids', {
          signal: controller ? controller.signal : undefined,
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data && Array.isArray(data.deletedIds)) {
            addDeletedPostIds(data.deletedIds);
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
      lastDeletedIdsSyncAt = Date.now();
    } catch (e) {
      lastDeletedIdsSyncAt = Date.now();
      console.warn("[syncDeletedIdsFromServer] Notice:", e);
    } finally {
      deletedIdsSyncInflight = null;
    }
  })();
  return deletedIdsSyncInflight;
}

function normalizeEditorialPostCategory(rawCategory?: string, slug?: string, title?: string): string {
  const s = String(slug || '').toLowerCase();
  if (
    s.startsWith('privacy-policy-for-tonygists') ||
    s.startsWith('privacy-policy-tonygists') ||
    s.startsWith('privacy-plicy-for-tonygists') ||
    s.startsWith('tonygists-') && s.includes('privacy-policy') ||
    s === 'privacy-policy-for-smes' ||
    s === 'delete-your-tonygists-social-app-account' ||
    s === 'tonygists-social-child-safety-standards-policy'
  ) {
    return 'App Privacy Policies';
  }
  const c = String(rawCategory || '').trim();
  const map: Record<string, string> = {
    'Technology': 'Technology and Innovation',
    'Technology & Innovation': 'Technology and Innovation',
    'Apps': 'Mobile Applications',
    'Business': 'Nigerian Technology and Business',
    'Education': 'Education and Digital Learning',
    'Telecom': 'Cybersecurity',
    'Awards': 'Awards & Recognition',
    'Awards and Recognition': 'Awards & Recognition',
    'Awards & Recognition': 'Awards & Recognition',
    'Tonygists News': 'Awards & Recognition',
    'Tonygists News / Awards & Recognition': 'Awards & Recognition',
  };
  if (map[c]) return map[c];
  const validCategories = [
    'Technology and Innovation',
    'Artificial Intelligence',
    'Software Development',
    'Cybersecurity',
    'Mobile Applications',
    'Digital Skills and Tutorials',
    'Nigerian Technology and Business',
    'Education and Digital Learning',
    'Awards & Recognition',
    'App Privacy Policies',
    'Lifestyle & Celebrations',
    'Health',
    'Health & Wellness',
    'Sports',
    'Entertainment',
    'Politics',
    'Science',
    'Finance',
    'Latest News',
    'General News',
    'International News',
    'Faith & Inspiration',
  ];
  if (validCategories.includes(c)) return c;
  // Preserve explicit editorial categories assigned by admins or AI rather than forcing them into Technology
  if (c && c.length >= 3 && c.toLowerCase() !== 'uncategorized' && c.toLowerCase() !== 'general' && c.toLowerCase() !== 'imported') {
    return c;
  }
  const text = `${c} ${title || ''}`.toLowerCase();
  if (text.includes('award') || text.includes('recognition') || text.includes('most influential ceo') || text.includes('leader of the year')) return 'Awards & Recognition';
  if (text.includes('christmas') || text.includes('new year') || text.includes('easter') || text.includes('celebration') || text.includes('holiday')) return 'Lifestyle & Celebrations';
  if (text.includes('artificial intelligence') || /\bai\b/.test(text)) return 'Artificial Intelligence';
  if (text.includes('cyber') || text.includes('privacy') || text.includes('password')) return 'Cybersecurity';
  if (text.includes('mobile') || text.includes('android') || text.includes('app')) return 'Mobile Applications';
  if (text.includes('education') || text.includes('cbt') || text.includes('student') || text.includes('learning')) return 'Education and Digital Learning';
  if (text.includes('nigeria') || text.includes('sme') || text.includes('business')) return 'Nigerian Technology and Business';
  if (text.includes('tutorial') || text.includes('document') || text.includes('screen') || text.includes('adsense')) return 'Digital Skills and Tutorials';
  if (text.includes('software') || text.includes('code') || text.includes('developer')) return 'Software Development';
  return 'Technology and Innovation';
}

const CLIENT_POSTS_CACHE_TTL_MS = 30 * 1000;
const clientPostsCache = new Map<string, { posts: BlogPost[]; fetchedAt: number }>();
const clientPostsInflight = new Map<string, Promise<BlogPost[]>>();
let adminPostsCache: { posts: BlogPost[]; error: string | null; fetchedAt: number } | null = null;
let adminPostsInflight: Promise<{ posts: BlogPost[]; error: string | null; partial: boolean }> | null = null;

export function invalidateClientBlogCaches(): void {
  clientPostsCache.clear();
  adminPostsCache = null;
}

export function emitBlogPostsUpdated(detail?: Record<string, any>): void {
  invalidateClientBlogCaches();
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('tonygists:posts-updated', { detail: detail || { ts: Date.now() } }));
  }
}

function getPostFreshnessMs(post: any): number {
  if (!post) return 0;
  return Math.max(
    getPostTimestampMs(post.updatedAt),
    getPostTimestampMs(post.lastSyncedAt),
    getPostTimestampMs(post.publishedAt)
  );
}

function normalizeBlogPostForCatalog(raw: BlogPost): BlogPost {
  const p = { ...raw } as BlogPost;
  if (!p.slug || isInternalIdentifier(p.slug) || p.slug === p.id) {
    p.slug = generateSeoSlug(p.title || 'article');
  } else {
    p.slug = sanitizeSlug(p.slug, p.title);
  }
  p.category = normalizeEditorialPostCategory(p.category, p.slug, p.title);
  if (p.category === 'App Privacy Policies') p.isComplianceDocument = true;
  return enrichPostWithCanonicalUrls(p) as BlogPost;
}

export async function fetchBlogPosts(
  filterCategory?: string,
  includeFuture: boolean = false,
  includeDrafts: boolean = false,
  forceRefresh: boolean = false
): Promise<BlogPost[]> {
  const cacheKey = `${filterCategory || 'ALL'}__${includeFuture ? '1' : '0'}__${includeDrafts ? '1' : '0'}`;
  const nowCheck = Date.now();
  if (!forceRefresh) {
    const cached = clientPostsCache.get(cacheKey);
    if (cached && nowCheck - cached.fetchedAt < CLIENT_POSTS_CACHE_TTL_MS) {
      return cached.posts.slice();
    }
    const inflight = clientPostsInflight.get(cacheKey);
    if (inflight) return inflight.then((list) => list.slice());
  }

  const workPromise = (async (): Promise<BlogPost[]> => {
  await syncDeletedIdsFromServer();
  const mergedMap = new Map<string, BlogPost>();
  const slugToIdMap = new Map<string, string>();
  const deletedIds = getDeletedPostIds();
  const nowMs = Date.now();

  const isDeleted = (p: any) =>
    !p ||
    Boolean(p.id && deletedIds.has(p.id)) ||
    Boolean(p.slug && deletedIds.has(p.slug)) ||
    Boolean(p.bloggerId && deletedIds.has(p.bloggerId));

  const registerPost = (raw: BlogPost, preferIncoming: boolean = false, trustLiveServer: boolean = false) => {
    if (!raw || (!trustLiveServer && isDeleted(raw))) return;
    const p = normalizeBlogPostForCatalog(raw);
    const idKey = String(p.id || '').trim();
    if (!idKey) return;

    const existingId = mergedMap.has(idKey)
      ? idKey
      : (p.slug && slugToIdMap.has(p.slug.toLowerCase()) ? slugToIdMap.get(p.slug.toLowerCase())! : idKey);
    const existing = mergedMap.get(existingId);

    if (!existing) {
      mergedMap.set(idKey, p);
      if (p.slug) slugToIdMap.set(p.slug.toLowerCase(), idKey);
      return;
    }

    const incomingFresh = getPostFreshnessMs(p);
    const existingFresh = getPostFreshnessMs(existing);
    const shouldReplace =
      preferIncoming && incomingFresh >= existingFresh
        ? true
        : incomingFresh > existingFresh;

    if (shouldReplace) {
      const effectiveViews = Math.max(Number(existing.viewCount ?? existing.views ?? 0), Number(p.viewCount ?? p.views ?? 0));
      const merged = enrichPostWithCanonicalUrls({
        ...existing,
        ...p,
        id: p.id || existing.id,
        views: effectiveViews,
        viewCount: effectiveViews,
      }) as BlogPost;
      mergedMap.set(existingId, merged);
      if (merged.slug) slugToIdMap.set(merged.slug.toLowerCase(), existingId);
    }
  };

  // 0. Register authoritative cornerstone editorial articles first
  if (Array.isArray(EXPANDED_BLOG_POSTS)) {
    EXPANDED_BLOG_POSTS.forEach((p) => {
      if (isDeleted(p)) return;
      const item: BlogPost = {
        ...p,
        category: normalizeEditorialPostCategory(p.category, p.slug, p.title),
        imageUrl: getUniquePostImage(p.title, p.category, p.imageUrl, p.content),
        published: true,
        status: 'published',
        views: 0,
      };
      registerPost(item, false);
    });
  }

  // 1. Fetch posts from Firestore collection safely
  try {
    let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'));
    if (filterCategory && filterCategory !== 'All') {
      q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'));
    }
    const snap = await safeGetDocs(q, 15000);
    if (snap) {
      snap.forEach((d: any) => {
        const p = { id: d.id, ...d.data() } as BlogPost;
        registerPost(p, false);
      });
    }
  } catch (fsErr: any) {
    console.warn("[Firestore Read] Notice reading posts collection:", fsErr?.message || fsErr);
  }

  // 2. Fetch from server REST API /api/blog/posts (D1 authoritative; wins ties over stale Firestore copies)
  try {
    const headers: Record<string, string> = includeDrafts
      ? await getAdminAuthHeaders(false)
      : {};
    const apiUrl = includeDrafts
      ? `/api/blog/posts?includeDrafts=true${forceRefresh ? '&refresh=true' : ''}`
      : '/api/blog/posts';
    const res = await fetch(apiUrl, {
      cache: includeDrafts || forceRefresh ? 'no-store' : 'default',
      headers,
    });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.posts)) {
        data.posts.forEach((p: BlogPost) => {
          registerPost(p, true, true);
        });
      }
    }
  } catch (apiErr) {
    console.warn("[REST Read] Notice reading /api/blog/posts:", apiErr);
  }

  // 3. Merge clean static IMPORTED_POSTS dataset (salvaged articles + App Privacy Policies)
  try {
    if (typeof IMPORTED_POSTS !== 'undefined' && Array.isArray(IMPORTED_POSTS)) {
      IMPORTED_POSTS.forEach((p: any) => {
        if (isDeleted(p)) return;
        const cleanSlug = p.slug || generateSeoSlug(p.title);
        if (!mergedMap.has(p.id) && (!cleanSlug || !slugToIdMap.has(cleanSlug.toLowerCase()))) {
          const normCat = normalizeEditorialPostCategory(p.category, cleanSlug, p.title);
          const item: BlogPost = {
            id: p.id,
            title: p.title,
            slug: cleanSlug,
            summary: p.excerpt || p.summary || '',
            content: p.content || '',
            category: normCat,
            tags: p.tags || [normCat, 'Nigeria'],
            authorName: p.authorName || 'Tony Odijie',
            authorEmail: p.authorEmail || 'tonygists@gmail.com',
            imageUrl: getUniquePostImage(p.title, normCat, p.imageUrl, p.content),
            imageAlt: p.imageAlt,
            isComplianceDocument: Boolean(p.isComplianceDocument || normCat === 'App Privacy Policies'),
            publishedAt: p.publishedAt || '2026-09-01T10:00:00.000Z',
            updatedAt: p.updatedAt || '2026-11-10T10:00:00.000Z',
            published: true,
            status: 'published',
            views: 0
          };
          registerPost(item, false);
        }
      });
    }
  } catch (e) {}

  let resultList = Array.from(mergedMap.values());

  // Apply category filter cleanly when requested
  if (filterCategory && filterCategory !== 'All') {
    const targetCat = filterCategory.toLowerCase().trim();
    resultList = resultList.filter(p => String(p.category || '').toLowerCase().trim() === targetCat);
  }

  // Strictly enforce visibility after merging authoritative status from D1 + Firestore
  if (!includeDrafts) {
    resultList = resultList.filter((p) => {
      if (includeFuture) {
        const st = String(p.status || '').toLowerCase().trim();
        if (st === 'deleted' || st === 'draft' || st === 'unpublished' || st === 'archived') return false;
        if (st === 'scheduled') return true;
        return p.published !== false;
      }
      return isPostPubliclyVisible(p, nowMs);
    });
  } else if (!includeFuture) {
    resultList = resultList.filter((p) => getPostTimestampMs(p.publishedAt) <= nowMs || String(p.status || '').toLowerCase() === 'draft');
  }

  resultList.sort((a, b) => getPostTimestampMs(b.publishedAt) - getPostTimestampMs(a.publishedAt));

  const deduped = deduplicateBlogPosts(resultList);
  clientPostsCache.set(cacheKey, { posts: deduped, fetchedAt: Date.now() });
  return deduped;
  })();

  clientPostsInflight.set(cacheKey, workPromise);
  try {
    const finalPosts = await workPromise;
    return finalPosts.slice();
  } finally {
    clientPostsInflight.delete(cacheKey);
  }
}

export async function fetchSingleBlogPost(idOrSlug: string, includeDrafts: boolean = false): Promise<BlogPost | null> {
  if (!idOrSlug) return null;
  await syncDeletedIdsFromServer();
  const decodedTarget = decodeURIComponent(idOrSlug).trim();
  const lowerTarget = decodedTarget.toLowerCase();
  const deletedIds = getDeletedPostIds();
  if (deletedIds.has(decodedTarget)) return null;

  const isEligible = (p: BlogPost | null | undefined): p is BlogPost => {
    if (!p) return false;
    if (deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug)) || (p.bloggerId && deletedIds.has(p.bloggerId))) {
      return false;
    }
    const st = String(p.status || '').toLowerCase();
    if (st === 'deleted') return false;
    if (!includeDrafts) {
      return isPostPubliclyVisible(p, Date.now());
    }
    return true;
  };

  // A. Query Server REST API first (D1 authoritative for AI-generated & published posts)
  try {
    const querySuffix = includeDrafts ? '?includeDrafts=true' : '';
    const headers: Record<string, string> = includeDrafts
      ? await getAdminAuthHeaders(false)
      : { 'Cache-Control': 'no-store' };
    const res = await fetch(`/api/blog/posts/${encodeURIComponent(decodedTarget)}${querySuffix}`, { cache: 'no-store', headers });
    if (res.ok) {
      const data = await res.json();
      if (data && data.post) {
        const p = normalizeBlogPostForCatalog(data.post as BlogPost);
        if (isEligible(p)) {
          return p;
        }
      }
    }
  } catch (apiErr) {
    console.warn(`[Single post lookup] REST API query skipped for "${decodedTarget}":`, apiErr);
  }

  // B. Resolve exact match from authoritative EXPANDED_BLOG_POSTS
  if (Array.isArray(EXPANDED_BLOG_POSTS)) {
    const exactFlagship =
      EXPANDED_BLOG_POSTS.find(p => p.slug === decodedTarget) ||
      EXPANDED_BLOG_POSTS.find(p => p.slug && p.slug.toLowerCase() === lowerTarget) ||
      EXPANDED_BLOG_POSTS.find(p => p.id === decodedTarget);
    if (exactFlagship) {
      const item: BlogPost = {
        ...exactFlagship,
        category: normalizeEditorialPostCategory(exactFlagship.category, exactFlagship.slug, exactFlagship.title),
        imageUrl: getUniquePostImage(exactFlagship.title, exactFlagship.category, exactFlagship.imageUrl, exactFlagship.content),
        views: 0,
      };
      if (isEligible(item)) return item;
    }
  }

  // C. Query Firestore strictly by exact slug first
  try {
    const qSlug = query(collection(db, COLL_POSTS), where('slug', '==', decodedTarget));
    const snapSlug = await getDocs(qSlug);
    if (!snapSlug.empty) {
      const docSnap = snapSlug.docs[0];
      const post = { id: docSnap.id, ...docSnap.data() } as BlogPost;
      if (isPlaceholderTitle(post.title)) {
        post.title = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || post.id);
      }
      post.category = normalizeEditorialPostCategory(post.category, post.slug, post.title);
      if (isEligible(post)) return post;
    }
  } catch (qErr) {
    console.warn(`[Single post lookup] Slug query skipped for "${decodedTarget}":`, qErr);
  }

  // D. Direct document lookup by ID in Firestore
  try {
    const docRef = doc(db, COLL_POSTS, decodedTarget);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const post = { id: snap.id, ...snap.data() } as BlogPost;
      if (isPlaceholderTitle(post.title)) {
        post.title = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || post.id);
      }
      post.category = normalizeEditorialPostCategory(post.category, post.slug, post.title);
      if (isEligible(post)) return post;
    }
  } catch (fsErr) {
    console.warn(`[Single post lookup] Direct doc read skipped for "${decodedTarget}":`, fsErr);
  }

  // E. Strict exact lookup in local catalog (exact slug first, then exact ID, then bloggerId — NO fuzzy title fallback)
  try {
    const allPosts = await fetchBlogPosts(undefined, true, includeDrafts);
    const found =
      allPosts.find(p => p && typeof p.slug === 'string' && p.slug === decodedTarget) ||
      allPosts.find(p => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lowerTarget) ||
      allPosts.find(p => p && p.id === decodedTarget) ||
      allPosts.find(p => p && p.bloggerId === decodedTarget);
    if (found && isEligible(found)) {
      return found;
    }
  } catch (e) {}

  return null;
}

export function subscribeToBlogPosts(callback: (posts: BlogPost[]) => void, filterCategory?: string, includeFuture: boolean = false, includeDrafts: boolean = false): () => void {
  let active = true;

  const refreshFromCatalog = () => {
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts)
      .then((posts) => {
        if (active) callback(deduplicateBlogPosts(posts));
      })
      .catch(() => {
        if (active) callback([]);
      });
  };

  const handlePostsUpdated = () => {
    refreshFromCatalog();
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('tonygists:posts-updated', handlePostsUpdated);
  }

  // For standard visitors, load from server cache instantly with zero billable Firestore reads
  if (!isUserAdmin(auth.currentUser)) {
    refreshFromCatalog();
    return () => {
      active = false;
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('tonygists:posts-updated', handlePostsUpdated);
      }
    };
  }

  const deletedIds = getDeletedPostIds();

  let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'), limit(100));
  if (filterCategory && filterCategory !== 'All') {
    q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'), limit(100));
  }

  const unsubscribe = onSnapshot(q, (snapshot) => {
    if (!active) return;
    const nowMs = Date.now();
    let resultList: BlogPost[] = [];
    snapshot.forEach((d) => {
      const raw = { id: d.id, ...d.data() } as BlogPost;
      if (deletedIds.has(raw.id) || (raw.slug && deletedIds.has(raw.slug)) || (raw.bloggerId && deletedIds.has(raw.bloggerId))) return;
      const p = normalizeBlogPostForCatalog(raw);
      if (!includeDrafts) {
        if (includeFuture) {
          const st = String(p.status || '').toLowerCase();
          if (st === 'deleted' || st === 'draft' || st === 'unpublished' || st === 'archived') return;
          if (st !== 'scheduled' && p.published === false) return;
        } else if (!isPostPubliclyVisible(p, nowMs)) {
          return;
        }
      }
      resultList.push(p);
    });

    resultList.sort((a, b) => getPostTimestampMs(b.publishedAt) - getPostTimestampMs(a.publishedAt));

    // Merge with REST / D1 catalog so newly published & server posts always win over stale Firestore copies
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts).then(fullCatalog => {
      if (!active) return;
      const mergedMap = new Map<string, BlogPost>();
      resultList.forEach(p => {
        mergedMap.set(String(p.id), p);
      });
      fullCatalog.forEach(p => {
        const key = String(p.id);
        const existing = mergedMap.get(key);
        if (!existing || getPostFreshnessMs(p) >= getPostFreshnessMs(existing)) {
          mergedMap.set(key, p);
        }
      });
      let completeList = Array.from(mergedMap.values());
      if (!includeDrafts && !includeFuture) {
        completeList = completeList.filter(p => isPostPubliclyVisible(p, Date.now()));
      }
      completeList.sort((x, y) => getPostTimestampMs(y.publishedAt) - getPostTimestampMs(x.publishedAt));
      callback(deduplicateBlogPosts(completeList));
    }).catch(() => {
      if (active) callback(deduplicateBlogPosts(resultList));
    });
  }, (error) => {
    console.warn("Real-time posts subscription notice:", error);
    refreshFromCatalog();
  });

  return () => {
    active = false;
    unsubscribe();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('tonygists:posts-updated', handlePostsUpdated);
    }
  };
}

/**
 * Helper to identify whether a post was genuinely imported from Blogspot / Blogger
 */
export function isBlogspotPost(post: any): boolean {
  return isGenuineBloggerPost(post);
}

/**
 * Bulk updates status for multiple posts (draft, published, unpublished, deleted, scheduled)
 */
export async function bulkUpdateBlogPostStatus(
  postIds: string[], 
  status: 'draft' | 'published' | 'unpublished' | 'deleted' | 'scheduled'
): Promise<{ success: boolean; count: number }> {
  if (!postIds || postIds.length === 0) return { success: true, count: 0 };
  const published = status === 'published';
  const nowIso = new Date().toISOString();
  if (status !== 'deleted') {
    removeDeletedPostIds(postIds);
  }

  let clientSuccessCount = 0;
  for (const id of postIds) {
    try {
      const ref = doc(db, COLL_POSTS, id);
      await updateDoc(ref, {
        published,
        status,
        updatedAt: nowIso
      });
      clientSuccessCount++;
    } catch (e) {}
  }

  // Update server cache
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/admin/blog/bulk-status', {
      method: 'POST',
      headers,
      body: JSON.stringify({ postIds, status, published })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Bulk status update failed (${res.status})`);
    }
    emitBlogPostsUpdated({ action: 'bulk-status', postIds, status });
    return { success: true, count: data.count || clientSuccessCount || postIds.length };
  } catch (e: any) {
    if (clientSuccessCount > 0) {
      emitBlogPostsUpdated({ action: 'bulk-status', postIds, status });
      return { success: true, count: clientSuccessCount };
    }
    throw e;
  }
}

/**
 * Deletes all Blogspot-imported posts (either soft-delete to trash or permanent delete)
 * Ensures direct deletion in Firestore client SDK as well as server caches.
 */
export async function deleteAllBlogspotPosts(
  permanent = false,
  knownBlogspotIds?: string[]
): Promise<{ success: boolean; count: number }> {
  // 1. Gather all blogspot IDs to delete
  let blogspotIds = knownBlogspotIds && knownBlogspotIds.length > 0 ? [...knownBlogspotIds] : [];

  if (blogspotIds.length === 0) {
    try {
      const snap = await safeGetDocs(collection(db, COLL_POSTS), 15000);
      if (snap) {
        snap.forEach((d: any) => {
          const p = { id: d.id, ...d.data() };
          if (isBlogspotPost(p)) {
            blogspotIds.push(d.id);
          }
        });
      }
    } catch (e) {
      console.warn("Error scanning posts in Firestore:", e);
    }
  }

  // 2. Client-side Firestore deletion/soft-deletion for all identified IDs
  let clientSuccessCount = 0;
  if (permanent) {
    addDeletedPostIds(blogspotIds);
  }

  for (const id of blogspotIds) {
    try {
      if (permanent) {
        await deleteDoc(doc(db, COLL_POSTS, id));
      } else {
        await updateDoc(doc(db, COLL_POSTS, id), {
          published: false,
          status: 'deleted',
          updatedAt: new Date().toISOString()
        });
      }
      clientSuccessCount++;
    } catch (e) {
      console.warn(`[Firestore client delete for ${id}]:`, e);
    }
  }

  // 3. Inform server to purge memory cache and disk files
  let serverCount = 0;
  const authHeaders = await getAdminAuthHeaders(true);
  try {
    const res = await fetchApiWithWorkerFallback('/api/admin/blog/delete-all-blogger', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ permanent, postIds: blogspotIds })
    });
    if (res.ok) {
      const data = await res.json();
      serverCount = data.count || 0;
    }
  } catch (e) {}

  // 4. Also call bulk-delete endpoint as secondary guarantee
  if (blogspotIds.length > 0) {
    try {
      await fetchApiWithWorkerFallback('/api/admin/blog/bulk-delete', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ postIds: blogspotIds, permanent })
      });
    } catch (e) {}
  }

  const finalCount = Math.max(clientSuccessCount, serverCount, blogspotIds.length);
  emitBlogPostsUpdated({ action: 'delete-all-blogger', permanent, count: finalCount });
  return { success: true, count: finalCount };
}

/**
 * Marks all Blogspot-imported posts as Draft (status: 'draft', published: false)
 */
export async function draftAllBlogspotPosts(
  knownBlogspotIds?: string[]
): Promise<{ success: boolean; count: number }> {
  let blogspotIds = knownBlogspotIds && knownBlogspotIds.length > 0 ? [...knownBlogspotIds] : [];

  if (blogspotIds.length === 0) {
    try {
      const snap = await safeGetDocs(collection(db, COLL_POSTS), 15000);
      if (snap) {
        snap.forEach((d: any) => {
          const p = { id: d.id, ...d.data() };
          if (isBlogspotPost(p)) {
            blogspotIds.push(d.id);
          }
        });
      }
    } catch (e) {}
  }

  return await bulkUpdateBlogPostStatus(blogspotIds, 'draft');
}

/**
 * Publishes all Blogspot-imported posts (status: 'published', published: true)
 */
export async function publishAllBlogspotPosts(
  knownBlogspotIds?: string[]
): Promise<{ success: boolean; count: number }> {
  let blogspotIds = knownBlogspotIds && knownBlogspotIds.length > 0 ? [...knownBlogspotIds] : [];

  if (blogspotIds.length === 0) {
    try {
      const snap = await safeGetDocs(collection(db, COLL_POSTS), 15000);
      if (snap) {
        snap.forEach((d: any) => {
          const p = { id: d.id, ...d.data() };
          if (isBlogspotPost(p)) {
            blogspotIds.push(d.id);
          }
        });
      }
    } catch (e) {}
  }

  return await bulkUpdateBlogPostStatus(blogspotIds, 'published');
}

/**
 * Bulk deletes multiple posts (either soft-deleted to trash or permanently deleted)
 */
export async function bulkDeleteBlogPosts(
  postIds: string[], 
  permanent = false
): Promise<{ success: boolean; count: number }> {
  if (!postIds || postIds.length === 0) return { success: true, count: 0 };

  if (permanent) {
    addDeletedPostIds(postIds);
  }

  let clientSuccessCount = 0;
  for (const id of postIds) {
    try {
      if (permanent) {
        await deleteDoc(doc(db, COLL_POSTS, id));
      } else {
        await updateDoc(doc(db, COLL_POSTS, id), {
          published: false,
          status: 'deleted',
          updatedAt: new Date().toISOString()
        });
      }
      clientSuccessCount++;
    } catch (e) {}
  }

  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/admin/blog/bulk-delete', {
      method: 'POST',
      headers,
      body: JSON.stringify({ postIds, permanent })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Bulk delete failed (${res.status})`);
    }
    emitBlogPostsUpdated({ action: 'bulk-delete', postIds, permanent });
    return { success: true, count: data.count || clientSuccessCount || postIds.length };
  } catch (e: any) {
    if (clientSuccessCount > 0) {
      emitBlogPostsUpdated({ action: 'bulk-delete', postIds, permanent });
      return { success: true, count: clientSuccessCount };
    }
    throw e;
  }
}

/**
 * Updates a blog post's published status in Firestore and server synchronization caches
 * published: true -> visible on Tonygists
 * published: false -> hidden from public blog/feed (does not delete post)
 */
export async function updateBlogPostPublishStatus(
  postId: string, 
  publishedOrStatus: boolean | 'draft' | 'published' | 'unpublished' | 'deleted' | 'scheduled'
): Promise<boolean> {
  if (!postId) return false;
  let status: 'draft' | 'published' | 'unpublished' | 'deleted' | 'scheduled';
  let published: boolean;

  if (typeof publishedOrStatus === 'boolean') {
    published = publishedOrStatus;
    status = published ? 'published' : 'unpublished';
  } else {
    status = publishedOrStatus;
    published = status === 'published';
  }

  const nowIso = new Date().toISOString();
  if (status !== 'deleted') {
    removeDeletedPostIds([postId]);
  }

  // 1. Update in Firestore via Client SDK
  try {
    const ref = doc(db, COLL_POSTS, postId);
    await updateDoc(ref, {
      published,
      status,
      updatedAt: nowIso
    });
  } catch (clientErr: any) {
    console.warn("[updateBlogPostPublishStatus] Client SDK update notice:", clientErr?.message || clientErr);
  }

  // 2. Persist to server API to ensure server cache, D1 & disk sync are updated
  let serverOk = false;
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/blogger/publish-status', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        postId,
        published,
        status,
        ...(status === 'published' ? { scheduledAt: null } : {})
      })
    });
    serverOk = res.ok;
  } catch (apiErr: any) {
    console.warn("[updateBlogPostPublishStatus] Server sync API notice:", apiErr?.message || apiErr);
  }

  emitBlogPostsUpdated({ action: 'publish-status', postId, status, published });
  return serverOk || true;
}

/**
 * Bulk updates published status for multiple posts
 */
export async function bulkUpdateBlogPostsPublishStatus(postIds: string[], published: boolean): Promise<{ success: boolean; count: number }> {
  return bulkUpdateBlogPostStatus(postIds, published ? 'published' : 'unpublished');
}

export interface AdminPostsLoadResult {
  posts: BlogPost[];
  error: string | null;
  partial: boolean;
}

/**
 * Fetch all posts for the Admin Blog Post Manager with detailed error reporting.
 * Always merges authoritative D1 records with Firestore + static catalog records so
 * existing posts are never hidden if one source is empty, cold, or temporarily unavailable.
 */
export async function fetchAdminBloggerPostsDetailed(forceRefresh: boolean = false): Promise<AdminPostsLoadResult> {
  const nowCheck = Date.now();
  if (!forceRefresh && adminPostsCache && nowCheck - adminPostsCache.fetchedAt < CLIENT_POSTS_CACHE_TTL_MS) {
    return {
      posts: adminPostsCache.posts.slice(),
      error: adminPostsCache.error,
      partial: Boolean(adminPostsCache.error),
    };
  }
  if (!forceRefresh && adminPostsInflight) {
    const res = await adminPostsInflight;
    return { posts: res.posts.slice(), error: res.error, partial: res.partial };
  }

  const runLoad = async (): Promise<AdminPostsLoadResult> => {
    await syncDeletedIdsFromServer();
    const deletedIds = getDeletedPostIds();
    const mergedMap = new Map<string, BlogPost>();
    const slugToIdMap = new Map<string, string>();
    const errors: string[] = [];

    const isDeleted = (p: any) =>
      !p ||
      Boolean(p.id && deletedIds.has(p.id)) ||
      Boolean(p.slug && deletedIds.has(p.slug)) ||
      Boolean(p.bloggerId && deletedIds.has(p.bloggerId));

    const register = (raw: BlogPost, preferIncoming: boolean, trustLiveServer: boolean = false) => {
      if (!raw || (!trustLiveServer && isDeleted(raw))) return;
      const p = normalizeBlogPostForCatalog(raw);
      const idKey = String(p.id || '').trim();
      if (!idKey) return;
      const existingId = mergedMap.has(idKey)
        ? idKey
        : (p.slug && slugToIdMap.has(p.slug.toLowerCase()) ? slugToIdMap.get(p.slug.toLowerCase())! : idKey);
      const existing = mergedMap.get(existingId);
      if (!existing) {
        mergedMap.set(idKey, p);
        if (p.slug) slugToIdMap.set(p.slug.toLowerCase(), idKey);
        return;
      }
      const incomingFresh = getPostFreshnessMs(p);
      const existingFresh = getPostFreshnessMs(existing);
      const shouldReplace = preferIncoming ? incomingFresh >= existingFresh : incomingFresh > existingFresh;
      if (shouldReplace) {
        const effectiveViews = Math.max(Number(existing.viewCount ?? existing.views ?? 0), Number(p.viewCount ?? p.views ?? 0));
        const merged = enrichPostWithCanonicalUrls({
          ...existing,
          ...p,
          id: p.id || existing.id,
          views: effectiveViews,
          viewCount: effectiveViews,
        }) as BlogPost;
        mergedMap.set(existingId, merged);
        if (merged.slug) slugToIdMap.set(merged.slug.toLowerCase(), existingId);
      }
    };

    // 1. Load D1 authoritative admin list and Firestore/catalog merged list concurrently
    const [d1Outcome, catalogOutcome] = await Promise.allSettled([
      (async () => {
        const headers = await getAdminAuthHeaders(false);
        const res = await fetch(
          `/api/blogger/posts?includeUnpublished=true${forceRefresh ? '&refresh=true' : ''}`,
          { cache: 'no-store', headers: { ...headers, 'Cache-Control': 'no-store' } }
        );
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload?.error || `Server returned HTTP ${res.status}`);
        }
        return Array.isArray(payload?.posts) ? (payload.posts as BlogPost[]) : [];
      })(),
      fetchBlogPosts(undefined, true, true, forceRefresh),
    ]);

    if (catalogOutcome.status === 'fulfilled' && Array.isArray(catalogOutcome.value)) {
      catalogOutcome.value.forEach((p) => register(p, false));
    } else if (catalogOutcome.status === 'rejected') {
      errors.push(catalogOutcome.reason?.message || 'Catalog fetch failed');
    }

    if (d1Outcome.status === 'fulfilled' && Array.isArray(d1Outcome.value)) {
      // D1 wins ties over older Firestore/static copies and is never hidden by stale local tombstones
      d1Outcome.value.forEach((p) => register(p, true, true));
    } else if (d1Outcome.status === 'rejected') {
      const msg = d1Outcome.reason?.message || 'Server post API unavailable';
      console.warn("[fetchAdminBloggerPosts] API fetch notice:", msg);
      errors.push(msg);
    }

    const finalPosts = deduplicateBlogPosts(
      Array.from(mergedMap.values()).sort(
        (a, b) => getPostTimestampMs(b.scheduledAt || b.publishedAt) - getPostTimestampMs(a.scheduledAt || a.publishedAt)
      )
    );

    const errorText = errors.length > 0 ? errors.join(' • ') : null;
    adminPostsCache = { posts: finalPosts, error: errorText, fetchedAt: Date.now() };
    return {
      posts: finalPosts,
      error: finalPosts.length === 0 ? errorText : null,
      partial: errors.length > 0 && finalPosts.length > 0,
    };
  };

  adminPostsInflight = runLoad();
  try {
    const result = await adminPostsInflight;
    return { posts: result.posts.slice(), error: result.error, partial: result.partial };
  } finally {
    adminPostsInflight = null;
  }
}

/**
 * Fetch all posts for the Admin Blog Post Manager (D1 authoritative merged with Firestore & catalog)
 */
export async function fetchAdminBloggerPosts(forceRefresh: boolean = false): Promise<BlogPost[]> {
  const res = await fetchAdminBloggerPostsDetailed(forceRefresh);
  return res.posts;
}

export async function incrementPostViews(id: string, referrer?: string): Promise<void> {
  if (!id) return;
  const decodedId = decodeURIComponent(id);
  try {
    const ref = referrer !== undefined ? referrer : (typeof document !== 'undefined' ? document.referrer : '');
    await incrementPostViewCount(decodedId, undefined, ref);
  } catch (fsErr) {
    console.warn(`[incrementPostViews] Increment notice for "${decodedId}":`, fsErr);
  }
}

export async function saveBlogPost(post: Partial<BlogPost> & { id?: string }): Promise<string> {
  const targetId = post.id || doc(collection(db, COLL_POSTS)).id;
  const ref = doc(db, COLL_POSTS, targetId);
  
  let imageUrl = post.imageUrl || '';
  if (!imageUrl && post.content) {
    const match = post.content.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match && match[1]) {
      imageUrl = match[1];
    }
  }

  const nowIso = new Date().toISOString();
  const pubAtIso = post.publishedAt ? (typeof post.publishedAt === 'string' ? post.publishedAt : new Date(parseToMs(post.publishedAt)).toISOString()) : nowIso;
  const createdAtIso = post.createdAt ? (typeof post.createdAt === 'string' ? post.createdAt : new Date(parseToMs(post.createdAt)).toISOString()) : pubAtIso;
  
  // Derive generic, meaningful title from actual post content if title is missing or placeholder
  const finalTitle = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || targetId);
  post.title = finalTitle;

  const finalImageUrl = getUniquePostImage(finalTitle, post.category, imageUrl, post.content);

  // Clean, SEO-friendly slug generation with zero exposure of ai_gen or internal IDs
  let rawSlug = post.slug ? post.slug.trim() : '';
  let cleanSlug: string;
  
  if (rawSlug && !isInternalIdentifier(rawSlug) && rawSlug !== targetId) {
    cleanSlug = sanitizeSlug(rawSlug, post.title);
  } else {
    cleanSlug = generateSeoSlug(post.title || 'article');
  }

  const status = post.status || 'published';
  const rawSched = post.scheduledAt || (status === 'scheduled' ? post.publishedAt : undefined);
  const normalizedScheduledIso = rawSched ? (parseWatDateTimeToIso(rawSched) || undefined) : undefined;
  const effectiveStatus: BlogPost['status'] =
    status === 'scheduled' && normalizedScheduledIso && new Date(normalizedScheduledIso).getTime() <= Date.now()
      ? 'published'
      : status;
  const isPublished = effectiveStatus === 'published';

  // Handle persistent initial view count (4,000 to 1,000,000,000)
  const incomingViews = post.viewCount !== undefined ? post.viewCount : (post.views !== undefined ? post.views : undefined);
  const finalViews = incomingViews !== undefined && Number(incomingViews) > 0
    ? Math.min(Number(incomingViews), MAX_ALLOWED_VIEWS)
    : generateInitialPostViews(targetId, post.title);

  const payload: any = enrichPostWithCanonicalUrls({
    ...post,
    id: targetId,
    slug: cleanSlug,
    status: effectiveStatus,
    published: isPublished,
    scheduledAt: effectiveStatus === 'scheduled' ? normalizedScheduledIso : undefined,
    source: post.source || (isGenuineBloggerPost(post) ? 'blogger' : 'native'),
    publishingDestination: post.publishingDestination || (isGenuineBloggerPost(post) ? 'blogger' : 'tonygists'),
    imageUrl: finalImageUrl,
    publishedAt: effectiveStatus === 'scheduled' && normalizedScheduledIso ? normalizedScheduledIso : pubAtIso,
    createdAt: createdAtIso,
    updatedAt: nowIso,
    views: finalViews,
    viewCount: finalViews,
    isFeatured: !!post.isFeatured,
    isPopular: !!post.isPopular,
    isTrending: !!post.isTrending
  });

  // 2. Client-side Firestore SDK write
  let savedToClient = false;
  try {
    await setDoc(ref, payload);
    savedToClient = true;
    console.log(`[saveBlogPost] Saved "${targetId}" with slug "${cleanSlug}" to Firestore client SDK.`);
  } catch (error: any) {
    console.warn("[saveBlogPost] Client Firestore SDK write warning:", error?.message || error);
  }

  // 3. Always sync to server API (D1 authoritative) so public site immediately sees the post
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/blog/save-post', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (!res.ok && !savedToClient) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || "Server API write failed.");
    }
  } catch (apiErr: any) {
    if (!savedToClient) {
      console.error("[saveBlogPost] Both client and server save failed:", apiErr?.message || apiErr);
      throw new Error(apiErr?.message || "Failed to save post");
    }
    console.warn("[saveBlogPost] Server D1 sync warning:", apiErr?.message || apiErr);
  }

  // Automatically activate editorial discussion starters when a post is published
  if (effectiveStatus === 'published' && !payload.isComplianceDocument) {
    ensurePostEditorialStarters(payload).catch(err => {
      console.warn('[saveBlogPost] Editorial discussion starter notice:', err?.message || err);
    });
  }

  if (effectiveStatus !== 'deleted') {
    removeDeletedPostIds([targetId, cleanSlug, String(post.id || ''), String(post.slug || ''), String(post.bloggerId || '')]);
  }
  emitBlogPostsUpdated({ action: 'save-post', postId: targetId, slug: cleanSlug, status: effectiveStatus });
  return targetId;
}

/**
 * Migration helper: automatically updates any existing Firestore posts that have ai_gen_* or internal slugs
 * to clean, human-readable SEO slugs derived from their titles without touching any other data.
 */
export async function migrateExistingPostSlugs(): Promise<{ migratedCount: number }> {
  let migratedCount = 0;
  try {
    const q = query(collection(db, COLL_POSTS));
    const snap = await safeGetDocs(q, 15000);
    if (!snap) return { migratedCount: 0 };

    const existingSlugs = new Set<string>();

    for (const d of snap.docs) {
      const data = d.data();
      const currentSlug = data.slug;
      const title = data.title || 'article';

      if (!currentSlug || isInternalIdentifier(currentSlug) || currentSlug === d.id) {
        const cleanSlug = generateSeoSlug(title, existingSlugs);
        existingSlugs.add(cleanSlug);

        try {
          await updateDoc(doc(db, COLL_POSTS, d.id), {
            slug: cleanSlug,
            updatedAt: new Date().toISOString()
          });
          migratedCount++;
          console.log(`[Slug Migration] Upgraded post "${d.id}" to clean slug "${cleanSlug}".`);
        } catch (upErr) {
          console.warn(`[Slug Migration] Could not update "${d.id}":`, upErr);
        }
      } else {
        existingSlugs.add(currentSlug);
      }
    }
  } catch (err) {
    console.warn("[Slug Migration Notice]:", err);
  }
  return { migratedCount };
}

export async function deleteBlogPost(id: string, postDetails?: Partial<BlogPost>): Promise<void> {
  if (!id) return;
  const decodedId = decodeURIComponent(id).trim();

  // 1. Gather all candidate identifiers and aliases
  const candidateKeys = new Set<string>();
  candidateKeys.add(id);
  candidateKeys.add(decodedId);
  if (postDetails) {
    if (postDetails.id) {
      candidateKeys.add(postDetails.id);
      candidateKeys.add(decodeURIComponent(postDetails.id).trim());
    }
    if (postDetails.slug) {
      candidateKeys.add(postDetails.slug);
      candidateKeys.add(decodeURIComponent(postDetails.slug).trim());
    }
    if (postDetails.bloggerId) {
      candidateKeys.add(postDetails.bloggerId);
      candidateKeys.add(decodeURIComponent(postDetails.bloggerId).trim());
    }
  }

  // 2. Discover exact Firestore document IDs across collections
  const realDocIds = new Set<string>();

  for (const cand of candidateKeys) {
    try {
      const snap = await getDoc(doc(db, COLL_POSTS, cand));
      if (snap.exists()) {
        realDocIds.add(cand);
      }
    } catch (e) {}
  }

  // Query by fields in Firestore
  for (const cand of candidateKeys) {
    try {
      const qSlug = query(collection(db, COLL_POSTS), where('slug', '==', cand));
      const snapSlug = await getDocs(qSlug);
      snapSlug.forEach(d => realDocIds.add(d.id));
    } catch (e) {}

    try {
      const qId = query(collection(db, COLL_POSTS), where('id', '==', cand));
      const snapId = await getDocs(qId);
      snapId.forEach(d => realDocIds.add(d.id));
    } catch (e) {}

    try {
      const qBlogId = query(collection(db, COLL_POSTS), where('bloggerId', '==', cand));
      const snapBlogId = await getDocs(qBlogId);
      snapBlogId.forEach(d => realDocIds.add(d.id));
    } catch (e) {}
  }

  if (realDocIds.size === 0) {
    realDocIds.add(id);
    realDocIds.add(decodedId);
    if (postDetails?.id) realDocIds.add(postDetails.id);
  }

  // 3. Delete directly from Firestore via Firebase Client SDK
  let clientDeleteSuccess = false;
  const clientErrors: string[] = [];

  for (const docId of realDocIds) {
    try {
      await deleteDoc(doc(db, COLL_POSTS, docId));
      clientDeleteSuccess = true;
      console.log(`[deleteBlogPost] Client SDK successfully deleted "${docId}" from Firestore.`);
    } catch (fsErr: any) {
      console.warn(`[deleteBlogPost] Client SDK deleteDoc notice for "${docId}":`, fsErr?.message || fsErr);
      clientErrors.push(fsErr?.message || String(fsErr));
    }
  }

  // 4. Request server backend deletion to purge from REST API, server cache, and disk persistence
  let serverDeleteSuccess = false;
  try {
    const headers = await getAdminAuthHeaders(true);
    const serverRes = await fetchApiWithWorkerFallback(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({
        associatedIds: Array.from(candidateKeys),
        firestoreDocIds: Array.from(realDocIds)
      })
    });
    if (serverRes.ok) {
      serverDeleteSuccess = true;
    } else {
      const errJson = await serverRes.json().catch(() => ({}));
      console.warn("[deleteBlogPost] Server deletion endpoint error:", errJson);
    }
  } catch (apiErr) {
    console.warn("[deleteBlogPost] Server API call notice:", apiErr);
  }

  // 5. If both client SDK and server failed, throw an error so UI knows deletion failed
  if (!clientDeleteSuccess && !serverDeleteSuccess) {
    const errMsg = clientErrors[0] || "Could not permanently delete post from database. Please ensure you are logged in as admin.";
    throw new Error(errMsg);
  }

  // 6. Record tombstone in client memory so UI does not re-fetch from stale memory
  addDeletedPostIds(Array.from(candidateKeys).concat(Array.from(realDocIds)));
  emitBlogPostsUpdated({ action: 'delete-post', postId: decodedId });
}

export function emitCommentsUpdated(detail?: { postId?: string; postSlug?: string; action?: string }): void {
  notifyCollectionListeners(COLL_COMMENTS);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('tonygists:comments-updated', { detail: detail || {} }));
    } catch {}
  }
}

export function getPostComments(post: BlogPost, commentList: Comment[], includeSamples: boolean = false): Comment[] {
  if (!post) return [];

  const seen = new Set<string>();
  const matched = (commentList || []).filter(c => {
    if (!c) return false;
    const cid = String(c.id || '');
    if (cid && seen.has(cid)) return false;
    if (includeSamples && (c.isSample === true || c.isDemo === true)) {
      if (!commentBelongsToPost(post, c)) return false;
      if (cid) seen.add(cid);
      return true;
    }
    if (!isCommentPublished(c)) return false;
    if (!commentBelongsToPost(post, c)) return false;
    if (cid) seen.add(cid);
    return true;
  });

  // Sort latest comments first so newest discussions are always at the top
  return matched.sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
}

// Authoritative published discussion count from the same comments collection
export function getPostCommentsCount(post: BlogPost, commentList: Comment[]): number {
  return getPostCommentCount(post, commentList);
}

/**
 * Fetches published comments & merged replies for a single article directly from
 * the unauthenticated public `/api/comments` endpoint (no-store). Falls back to
 * reading `/api/data/comments` only if the dedicated route is unreachable.
 */
export async function fetchPostPublicComments(
  post: Partial<BlogPost> | null | undefined
): Promise<Comment[]> {
  if (!post || (!post.id && !post.slug)) return [];
  const params = new URLSearchParams();
  if (post.id) params.set('postId', String(post.id));
  if (post.slug) params.set('postSlug', String(post.slug));
  if (post.bloggerId) params.set('bloggerId', String(post.bloggerId));
  params.set('_t', String(Date.now()));

  try {
    const res = await fetchApiWithWorkerFallback(`/api/comments?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
      },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.comments)) {
        return data.comments
          .filter((c: any) => c && isCommentPublished(c))
          .map((c: any) => ({
            ...c,
            publishedAt: safeToISOString(c.publishedAt),
            replies: Array.isArray(c.replies) ? c.replies : [],
          }))
          .sort((a: Comment, b: Comment) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
      }
    }
  } catch (err) {
    console.warn('[fetchPostPublicComments] Direct endpoint fallback notice:', err);
  }

  try {
    const all = await fetchComments(undefined, true);
    return getPostComments(post as BlogPost, all, false);
  } catch {
    return [];
  }
}

export function subscribeToComments(
  callback: (comments: Comment[]) => void,
  _postsList?: BlogPost[],
  onlyApproved = true
): () => void {
  const unsubscribe = onSnapshot(collection(db, COLL_COMMENTS), (snap) => {
    const commentsMap = new Map<string, Comment>();

    if (snap) {
      snap.forEach((d) => {
        const data = d.data();
        if (!onlyApproved || isCommentPublished(data)) {
          const pubAt = safeToISOString(data.publishedAt);
          commentsMap.set(d.id, { id: d.id, ...data, publishedAt: pubAt } as Comment);
        }
      });
    }

    const result = Array.from(commentsMap.values());
    callback(result.sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt)));
  }, (error) => {
    console.warn("Notice reading comments snapshot:", error?.message || error);
    callback([]);
  });

  return unsubscribe;
}

export async function fetchComments(postId?: string, onlyApproved = true, _postsList?: BlogPost[]): Promise<Comment[]> {
  const commentsMap = new Map<string, Comment>();

  try {
    let q = query(collection(db, COLL_COMMENTS), orderBy('publishedAt', 'desc'));
    if (postId) {
      q = query(collection(db, COLL_COMMENTS), where('postId', '==', postId), orderBy('publishedAt', 'desc'));
    }
    const snap = await safeGetDocs(q, 15000);
    if (snap) {
      snap.forEach((d: any) => {
        const data = d.data();
        if (!onlyApproved || isCommentPublished(data)) {
          const pubAt = safeToISOString(data.publishedAt);
          commentsMap.set(d.id, { id: d.id, ...data, publishedAt: pubAt } as Comment);
        }
      });
    }
  } catch (error: any) {
    console.warn("Could not fetch comments from database:", error?.message || error);
  }

  const result = Array.from(commentsMap.values());
  return result.sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
}

/**
 * Authoritative admin comment loader backed by GET /api/admin/comments (no-store, merged replies).
 * Throws on failure so callers never wipe loaded admin comments to [] during transient network delays.
 */
export async function fetchAdminComments(): Promise<Comment[]> {
  const res = await fetchAdminApi('/api/admin/comments', {
    method: 'GET',
    cache: 'no-store',
  });
  if (res.ok) {
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.comments) ? data.comments : (Array.isArray(data) ? data : null);
    if (list) {
      return list
        .filter((c: any) => c && typeof c === 'object' && c.id)
        .map((c: any) => ({ ...c, publishedAt: safeToISOString(c.publishedAt) } as Comment))
        .sort((a: Comment, b: Comment) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
    }
  }

  // Fallback for older deployed Workers that only expose /api/data/comments
  if (res.status === 404) {
    const fallbackRes = await fetchAdminApi('/api/data/comments', {
      method: 'GET',
      cache: 'no-store',
    });
    if (fallbackRes.ok) {
      const list = await fallbackRes.json().catch(() => null);
      if (Array.isArray(list)) {
        return list
          .filter((c: any) => c && typeof c === 'object' && c.id)
          .map((c: any) => ({ ...c, publishedAt: safeToISOString(c.publishedAt) } as Comment))
          .sort((a: Comment, b: Comment) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
      }
    }
    throw new Error(`Unable to load comments (${fallbackRes.status})`);
  }

  throw new Error(`Unable to load comments (${res.status})`);
}

export async function createComment(
  postId: string,
  postSlug: string,
  authorName: string,
  authorEmail: string,
  content: string,
  authorPhotoUrl?: string,
  isDemo: boolean = false,
  userId?: string,
  isVerifiedUser: boolean = false
): Promise<string> {
  try {
    const sanitizedContent = content.trim().replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    const sanitizedName = authorName.trim().replace(/<[^>]*>/g, '');
    const sanitizedEmail = (authorEmail || '').trim().replace(/<[^>]*>/g, '');

    const spamAnalysis = analyzeCommentSpam(sanitizedContent, sanitizedName, sanitizedEmail);
    const flaggedAsSpam = !isDemo && spamAnalysis.isSpam;

    const commentData = {
      postId,
      postSlug,
      authorName: sanitizedName,
      authorEmail: sanitizedEmail,
      authorPhotoUrl: authorPhotoUrl || '',
      authorType: 'visitor' as const,
      entryType: 'visitor_comment' as const,
      isEditorialStarter: false,
      isVerifiedUser: Boolean(userId && isVerifiedUser),
      userId: userId || '',
      content: sanitizedContent,
      publishedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      isApproved: !flaggedAsSpam && !isDemo,
      status: (flaggedAsSpam ? 'pending' : (isDemo ? 'hidden' : 'published')) as 'published' | 'pending' | 'hidden',
      spamScore: spamAnalysis.spamScore,
      spamReasons: spamAnalysis.reasons,
      isSpam: flaggedAsSpam,
      moderationNotes: flaggedAsSpam ? `Flagged by automated filter (${spamAnalysis.reasons.join(', ')})` : '',
      isReadByAdmin: false,
      isDemo: !!isDemo,
      isSample: !!isDemo,
      seedVersion: isDemo ? 'v1' : undefined,
      replies: []
    };
    const ref = await addDoc(collection(db, COLL_COMMENTS), commentData);

    if (!flaggedAsSpam && !isDemo) {
      incrementPostCommentCount(postId, 1).catch(err => {
        console.warn(`[createComment] Async commentCount increment notice for "${postId}":`, err);
      });
    }

    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_COMMENTS);
  }
}

export async function addCommentReply(params: {
  commentId: string;
  postId: string;
  content: string;
  authorName: string;
  authorEmail?: string;
  authorPhotoUrl?: string;
  userId?: string;
  isVerifiedUser?: boolean;
  isAdminReply?: boolean;
}): Promise<any> {
  const sanitizedContent = params.content.trim().replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  if (!sanitizedContent) throw new Error('Reply content cannot be empty.');

  const res = await fetchApiWithWorkerFallback(`/api/comments/${encodeURIComponent(params.commentId)}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postId: params.postId,
      content: sanitizedContent,
      authorName: params.authorName.trim().replace(/<[^>]*>/g, ''),
      authorEmail: params.authorEmail || '',
      authorPhotoUrl: params.authorPhotoUrl || '',
      userId: params.userId || '',
      isVerifiedUser: Boolean(params.userId && params.isVerifiedUser),
      isAdminReply: Boolean(params.isAdminReply)
    })
  });

  if (res.ok) {
    const data = await res.json().catch(() => null);
    notifyCollectionListeners(COLL_COMMENTS);
    return data?.reply || null;
  }

  // Fallback direct document update if custom reply endpoint is unavailable
  const nowIso = new Date().toISOString();
  const reply = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    commentId: params.commentId,
    postId: params.postId,
    userId: params.userId || '',
    authorName: params.authorName.trim().replace(/<[^>]*>/g, ''),
    authorEmail: params.authorEmail || '',
    authorPhotoUrl: params.authorPhotoUrl || '',
    isAdminReply: Boolean(params.isAdminReply),
    isVerifiedUser: Boolean(params.userId && params.isVerifiedUser),
    content: sanitizedContent,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  const ref = doc(db, COLL_COMMENTS, params.commentId);
  const snap = await getDoc(ref);
  const existing = snap.exists() ? (snap.data() || {}) : {};
  const existingReplies = Array.isArray(existing.replies) ? existing.replies : [];
  await updateDoc(ref, {
    replies: [...existingReplies, reply],
    updatedAt: nowIso
  });
  return reply;
}

/**
 * Ensures a published post has content-aware community discussion starters
 * attributed to diverse, clearly identified fictional community personas.
 * Strictly idempotent — upgrades legacy starters while preserving all real
 * visitor comments and replies.
 */
export async function ensurePostEditorialStarters(
  post: Partial<BlogPost>,
  options?: { count?: number; regenerate?: boolean }
): Promise<Comment[]> {
  if (!post || (!post.id && !post.slug)) return [];
  try {
    const res = await fetchApiWithWorkerFallback('/api/comments/editorial-starters/ensure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        post: {
          id: post.id || post.slug,
          slug: post.slug || post.id,
          title: post.title,
          subtitle: post.subtitle,
          summary: post.summary,
          category: post.category,
          tags: post.tags,
          content: post.content,
          publishedAt: post.publishedAt,
          awardTitle: post.awardTitle,
          awardYear: post.awardYear,
          awardLocation: post.awardLocation,
          awardPlatform: post.awardPlatform,
          awardOfficialUrl: post.awardOfficialUrl
        },
        count: options?.count,
        regenerate: Boolean(options?.regenerate)
      })
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.created || data?.upgraded || data?.regenerated) {
        emitCommentsUpdated({
          postId: String(post.id || post.slug || ''),
          postSlug: String(post.slug || post.id || ''),
          action: data?.regenerated ? 'regenerate-starters' : 'ensure-starters',
        });
      }
      return Array.isArray(data?.starters) ? data.starters : [];
    }
  } catch (err) {
    console.warn('[ensurePostEditorialStarters] Server notice:', err);
  }
  return [];
}

/**
 * Client-side helper to batch-ensure editorial starters across all published posts via server.
 */
export async function ensureAllPostsEditorialStarters(
  posts: BlogPost[],
  count: number = DEFAULT_STARTERS_PER_POST
): Promise<{ createdTotal: number; postsProcessed: number }> {
  let createdTotal = 0;
  let postsProcessed = 0;
  const headers = await getAdminAuthHeaders(true);
  try {
    const res = await fetchApiWithWorkerFallback('/api/admin/comments/editorial-starters/ensure-all', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        count,
        posts: posts
          .filter(p => !p.isComplianceDocument && (p.status === 'published' || p.published !== false))
          .map(p => ({
            id: p.id || p.slug,
            slug: p.slug || p.id,
            title: p.title,
            subtitle: p.subtitle,
            summary: p.summary,
            category: p.category,
            tags: p.tags,
            content: (p.content || '').slice(0, 6000),
            publishedAt: p.publishedAt,
            awardTitle: p.awardTitle,
            awardYear: p.awardYear,
            awardLocation: p.awardLocation,
            awardPlatform: p.awardPlatform,
            awardOfficialUrl: p.awardOfficialUrl
          }))
      })
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      createdTotal = Number(data?.createdTotal || 0);
      postsProcessed = Number(data?.postsProcessed || 0);
      emitCommentsUpdated({ action: 'ensure-all-starters' });
    }
  } catch (err) {
    console.warn('[ensureAllPostsEditorialStarters] Notice:', err);
  }
  return { createdTotal, postsProcessed };
}

export async function fetchEditorialPersonas(admin = false): Promise<import('../types').EditorialPersona[]> {
  try {
    const endpoint = admin ? '/api/admin/comments/personas' : '/api/comments/personas';
    const res = admin
      ? await fetchAdminApi(endpoint, { method: 'GET' })
      : await fetchApiWithWorkerFallback(endpoint, { method: 'GET' });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (Array.isArray(data?.personas)) {
        return sanitizePersonaPool(data.personas);
      }
    }
  } catch {}
  return DEFAULT_EDITORIAL_PERSONAS.map(p => ({ ...p }));
}

export async function saveEditorialPersonas(personas: import('../types').EditorialPersona[]): Promise<import('../types').EditorialPersona[]> {
  const sanitized = sanitizePersonaPool(personas);
  const res = await fetchAdminApi('/api/admin/comments/personas', {
    method: 'PUT',
    body: JSON.stringify({ personas: sanitized }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || 'Failed to save community discussion personas.');
  }
  const data = await res.json().catch(() => null);
  return Array.isArray(data?.personas) ? sanitizePersonaPool(data.personas) : sanitized;
}

export async function approveComment(commentId: string, postId?: string): Promise<void> {
  try {
    const ref = doc(db, COLL_COMMENTS, commentId);
    let targetPostId = postId;

    if (!targetPostId) {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          targetPostId = snap.data()?.postId;
        }
      } catch (e) {}
    }

    await updateDoc(ref, { isApproved: true, status: 'published', updatedAt: Timestamp.now() });

    if (targetPostId) {
      incrementPostCommentCount(targetPostId, 1).catch(err => {
        console.warn(`[approveComment] Async commentCount increment notice:`, err);
      });
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_COMMENTS}/${commentId}`);
  }
}

export async function hideComment(commentId: string, postId?: string): Promise<void> {
  try {
    const ref = doc(db, COLL_COMMENTS, commentId);
    let targetPostId = postId;

    if (!targetPostId) {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          targetPostId = snap.data()?.postId;
        }
      } catch (e) {}
    }

    await updateDoc(ref, { status: 'hidden', isApproved: false, updatedAt: Timestamp.now() });

    if (targetPostId) {
      incrementPostCommentCount(targetPostId, -1).catch(err => {
        console.warn(`[hideComment] Async commentCount decrement notice:`, err);
      });
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_COMMENTS}/${commentId}`);
  }
}

export async function deleteComment(commentId: string, postId?: string): Promise<void> {
  try {
    let targetPostId = postId;
    const ref = doc(db, COLL_COMMENTS, commentId);

    if (!targetPostId) {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          targetPostId = snap.data()?.postId;
        }
      } catch (e) {}
    }

    await deleteDoc(ref);

    if (targetPostId) {
      incrementPostCommentCount(targetPostId, -1).catch(err => {
        console.warn(`[deleteComment] Async commentCount decrement notice:`, err);
      });
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_COMMENTS}/${commentId}`);
  }
}


// ==========================================
// 3. TECH SERVICES Showcase
// ==========================================

export async function fetchServices(): Promise<TechService[]> {
  const cached = getCachedCollection<TechService>(COLL_SERVICES);
  if (cached) return cached;

  const results: TechService[] = [];
  let dbSuccess = false;
  try {
    const snap = await getDocs(collection(db, COLL_SERVICES));
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as TechService);
    });
    dbSuccess = true;
  } catch (error: any) {
    console.warn("Notice reading services from Firestore (using fallback):", error?.message || error);
  }

  // Seed defaults to DB if database is empty and read was successful
  if (dbSuccess && results.length === 0) {
    for (const service of FALLBACK_SERVICES) {
      try {
        await setDoc(doc(db, COLL_SERVICES, service.id), service);
        results.push(service);
      } catch (e) {
        console.warn(`Failed to seed default service ${service.id}:`, e);
      }
    }
  }

  const finalResults = results.length > 0 ? results : FALLBACK_SERVICES;
  setCachedCollection(COLL_SERVICES, finalResults);
  return finalResults;
}

export function subscribeToServices(callback: (services: TechService[]) => void): () => void {
  if (!isUserAdmin(auth.currentUser)) {
    fetchServices().then(callback).catch(() => callback(FALLBACK_SERVICES));
    return () => {};
  }
  return onSnapshot(collection(db, COLL_SERVICES), (snap) => {
    const results: TechService[] = [];
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as TechService);
    });
    const finalRes = results.length > 0 ? results : FALLBACK_SERVICES;
    setCachedCollection(COLL_SERVICES, finalRes);
    callback(finalRes);
  }, (error) => {
    console.warn("Realtime services read warning (using fallback):", error);
    callback(FALLBACK_SERVICES);
  });
}

export async function saveService(service: TechService): Promise<void> {
  invalidateCachedCollection(COLL_SERVICES);
  try {
    await setDoc(doc(db, COLL_SERVICES, service.id), service);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_SERVICES}/${service.id}`);
  }
}

export async function deleteService(id: string): Promise<void> {
  invalidateCachedCollection(COLL_SERVICES);
  try {
    await deleteDoc(doc(db, COLL_SERVICES, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_SERVICES}/${id}`);
  }
}

// ==========================================
// 4. TECH PRODUCTS STORE
// ==========================================

export async function fetchProducts(): Promise<TechProduct[]> {
  const cached = getCachedCollection<TechProduct>(COLL_PRODUCTS);
  if (cached) return cached;

  const results: TechProduct[] = [];
  let dbSuccess = false;
  try {
    const snap = await getDocs(collection(db, COLL_PRODUCTS));
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as TechProduct);
    });
    dbSuccess = true;
  } catch (error: any) {
    console.warn("Notice reading products from Firestore (using fallback):", error?.message || error);
  }

  // Seed defaults to DB if database is empty and read was successful
  if (dbSuccess && results.length === 0) {
    for (const prod of FALLBACK_PRODUCTS) {
      try {
        await setDoc(doc(db, COLL_PRODUCTS, prod.id), prod);
        results.push(prod);
      } catch (e) {
        console.warn(`Failed to seed default product ${prod.id}:`, e);
      }
    }
  }

  const finalResults = results.length > 0 ? results : FALLBACK_PRODUCTS;
  setCachedCollection(COLL_PRODUCTS, finalResults);
  return finalResults;
}

export function subscribeToProducts(callback: (products: TechProduct[]) => void): () => void {
  if (!isUserAdmin(auth.currentUser)) {
    fetchProducts().then(callback).catch(() => callback(FALLBACK_PRODUCTS));
    return () => {};
  }
  return onSnapshot(collection(db, COLL_PRODUCTS), (snap) => {
    const results: TechProduct[] = [];
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as TechProduct);
    });
    const finalRes = results.length > 0 ? results : FALLBACK_PRODUCTS;
    setCachedCollection(COLL_PRODUCTS, finalRes);
    callback(finalRes);
  }, (error) => {
    console.warn("Realtime products read warning (using fallback):", error);
    callback(FALLBACK_PRODUCTS);
  });
}

export async function saveProduct(product: TechProduct): Promise<void> {
  invalidateCachedCollection(COLL_PRODUCTS);
  try {
    await setDoc(doc(db, COLL_PRODUCTS, product.id), product);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_PRODUCTS}/${product.id}`);
  }
}

export async function deleteProduct(id: string): Promise<void> {
  invalidateCachedCollection(COLL_PRODUCTS);
  try {
    await deleteDoc(doc(db, COLL_PRODUCTS, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_PRODUCTS}/${id}`);
  }
}

// ==========================================
// 5. PORTFOLIO SHOWCASE
// ==========================================

export async function fetchPortfolio(): Promise<PortfolioItem[]> {
  const results: PortfolioItem[] = [];
  let dbSuccess = false;
  try {
    const snap = await getDocs(collection(db, COLL_PORTFOLIO));
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as PortfolioItem);
    });
    dbSuccess = true;
  } catch (error: any) {
    console.warn("Notice reading portfolio from Firestore (using fallback):", error?.message || error);
  }

  // Seed defaults to DB if database is empty and read was successful
  if (dbSuccess && results.length === 0) {
    for (const port of FALLBACK_PORTFOLIO) {
      try {
        await setDoc(doc(db, COLL_PORTFOLIO, port.id), port);
        results.push(port);
      } catch (e) {
        console.warn(`Failed to seed default portfolio item ${port.id}:`, e);
      }
    }
  }

  return results.length > 0 ? results : FALLBACK_PORTFOLIO;
}

export async function savePortfolioItem(item: PortfolioItem): Promise<void> {
  try {
    const slug = item.slug || slugify(item.title);
    const now = new Date().toISOString();
    const payload: PortfolioItem = {
      ...item,
      slug,
      published: item.published !== undefined ? item.published : true,
      featuredImageUrl: item.featuredImageUrl || item.imageUrl || '',
      shortDescription: item.shortDescription || item.description || '',
      testimonialQuote: item.testimonialQuote || item.testimonial || '',
      caseStudyContent: item.caseStudyContent || item.caseStudy || '',
      additionalImages: item.additionalImages || item.images || [],
      // Maintain backward compatibility properties as well
      imageUrl: item.featuredImageUrl || item.imageUrl || '',
      description: item.shortDescription || item.description || '',
      testimonial: item.testimonialQuote || item.testimonial || '',
      caseStudy: item.caseStudyContent || item.caseStudy || '',
      images: item.additionalImages || item.images || [],
      updatedAt: now,
      createdAt: item.createdAt || now
    };
    await setDoc(doc(db, COLL_PORTFOLIO, item.id), payload);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_PORTFOLIO}/${item.id}`);
  }
}

export async function deletePortfolioItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLL_PORTFOLIO, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_PORTFOLIO}/${id}`);
  }
}

// ==========================================
// 6. CLIENT SUBSCRIPTION & LEADS (Newsletter / Inquiries)
// ==========================================

export async function saveInquiry(inquiry: Partial<Inquiry>): Promise<string> {
  try {
    const id = inquiry.id || doc(collection(db, COLL_INQUIRIES)).id;
    const ref = doc(db, COLL_INQUIRIES, id);
    const payload = {
      ...inquiry,
      id,
      submittedAt: inquiry.submittedAt || Timestamp.now(),
      status: inquiry.status || 'pending'
    };
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_INQUIRIES);
  }
}

export const SAMPLE_INQUIRIES: Inquiry[] = [
  {
    id: 'inq-1',
    name: 'David Adeleke',
    email: 'david@enterprise.ng',
    phone: '+234 803 111 2233',
    serviceRequested: 'Full-Stack Software Architecture',
    subject: 'CBT Portal Development',
    message: 'We require a resilient CBT portal for our university entrance examination batch.',
    submittedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    status: 'pending'
  },
  {
    id: 'inq-2',
    name: 'Ngozi Okonjo',
    email: 'ngozi@fintechhub.com',
    phone: '+234 802 444 5566',
    serviceRequested: 'Custom Web & Mobile Application Development',
    subject: 'API Payment Gateway Integration',
    message: 'Interested in API payment integrations and automated bank transfer webhooks.',
    submittedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    status: 'contacted'
  }
];

export async function fetchInquiries(): Promise<Inquiry[]> {
  const inquiries: Inquiry[] = [];
  try {
    const q = query(collection(db, COLL_INQUIRIES), orderBy('submittedAt', 'desc'));
    const snap = await safeGetDocs(q, 2500);
    if (snap) {
      snap.forEach((d: any) => {
        inquiries.push({ id: d.id, ...d.data() } as Inquiry);
      });
    }
  } catch (error: any) {
    console.warn("Notice reading inquiries:", error?.message || error);
  }
  return inquiries.length > 0 ? inquiries : SAMPLE_INQUIRIES;
}

export async function updateInquiryStatus(id: string, status: 'pending' | 'contacted' | 'resolved'): Promise<void> {
  try {
    await updateDoc(doc(db, COLL_INQUIRIES, id), { status });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_INQUIRIES}/${id}`);
  }
}

export async function deleteInquiry(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLL_INQUIRIES, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_INQUIRIES}/${id}`);
  }
}

export const DEFAULT_SUBSCRIBER_PREFERENCES: SubscriberCategoryPreferences = {
  allUpdates: true,
  blogPosts: true,
  newPages: true,
  newContent: true,
  portfolio: true,
  announcements: true,
  specialUpdates: true
};

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailStrict(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  return clean.length >= 5 && clean.length <= 150 && STRICT_EMAIL_REGEX.test(clean);
}

export function isSyntheticPlaceholderSubscriber(sub: any): boolean {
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

async function fetchWithTimeout(input: string, init?: RequestInit, timeoutMs: number = 8000): Promise<Response> {
  if (init?.signal || typeof AbortController === 'undefined') {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function getAdminAuthHeaders(
  includeJsonContentType: boolean = false,
  _fallbackAdminEmail?: string,
  forceRefreshToken: boolean = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }

  // Wait for Firebase Auth persistence initialization on cold load or slow mobile connections
  if (auth && typeof (auth as any).authStateReady === 'function') {
    try {
      await Promise.race([
        (auth as any).authStateReady().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 6000))
      ]);
    } catch {}
  }

  const user = auth?.currentUser || null;
  if (user && typeof user.getIdToken === 'function') {
    try {
      let token = await Promise.race<string | null>([
        user.getIdToken(forceRefreshToken).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000))
      ]);
      // If a forced network refresh timed out or failed, fall back to cached token if available
      if (!token && forceRefreshToken) {
        token = await Promise.race<string | null>([
          user.getIdToken(false).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000))
        ]);
      }
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } catch {}
  }

  return headers;
}

export async function fetchAdminApi(
  path: string,
  init: RequestInit = {},
  timeoutMs: number = 15000
): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const hasJsonBody = init.body !== undefined && init.body !== null && !isFormData;

  const buildHeaders = async (forceRefresh: boolean): Promise<Record<string, string>> => {
    const authHeaders = await getAdminAuthHeaders(hasJsonBody, undefined, forceRefresh);
    const callerHeaders: Record<string, string> = {};
    if (init.headers) {
      if (init.headers instanceof Headers) {
        init.headers.forEach((v, k) => {
          callerHeaders[k] = v;
        });
      } else if (Array.isArray(init.headers)) {
        for (const [k, v] of init.headers) {
          callerHeaders[k] = v;
        }
      } else {
        Object.assign(callerHeaders, init.headers);
      }
    }
    return {
      ...callerHeaders,
      ...authHeaders,
    };
  };

  let res = await fetchApiWithWorkerFallback(
    path,
    {
      ...init,
      headers: await buildHeaders(false),
    },
    timeoutMs
  );

  // If cached token just expired or Auth was settling, force-refresh once and retry
  if (res.status === 401) {
    if (auth && typeof (auth as any).authStateReady === 'function') {
      await Promise.race([
        (auth as any).authStateReady().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 4000))
      ]);
    }
    if (auth?.currentUser) {
      res = await fetchApiWithWorkerFallback(
        path,
        {
          ...init,
          headers: await buildHeaders(true),
        },
        timeoutMs
      );
    }
  }

  return res;
}

export async function subscribeToNewsletter(
  email: string, 
  name?: string, 
  preferences?: Partial<SubscriberCategoryPreferences>
): Promise<{ subscriberId: string; unsubscribeToken: string; status: 'subscribed' | 'resubscribed' | 'already_subscribed' }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmailStrict(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');

  const res = await fetchApiWithWorkerFallback('/api/newsletter/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, name, preferences })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to subscribe (HTTP ${res.status}).`);
  }

  return {
    subscriberId: data.subscriberId || id,
    unsubscribeToken: data.unsubscribeToken || '',
    status: data.isResubscribed ? 'resubscribed' : (data.alreadySubscribed ? 'already_subscribed' : 'subscribed')
  };
}

export async function bulkSubscribeToNewsletter(
  input: string | string[],
  preferences?: Partial<SubscriberCategoryPreferences>,
  defaultName?: string
): Promise<{
  success: boolean;
  totalIdentified: number;
  newSubscribers: number;
  resubscribed: number;
  alreadyActive: number;
  emails: string[];
  message: string;
}> {
  let rawText = '';
  if (typeof input === 'string') {
    rawText = input;
  } else if (Array.isArray(input)) {
    rawText = input.join('\n');
  }

  // Pre-extract locally for fast validation & counts
  const extraction = extractEmailsFromText(rawText);
  if (extraction.validEmails.length === 0) {
    return {
      success: false,
      totalIdentified: 0,
      newSubscribers: 0,
      resubscribed: 0,
      alreadyActive: 0,
      emails: [],
      message: "No valid email addresses were found. Please provide emails like name@domain.com."
    };
  }

  // Send bulk subscription directly to authoritative backend API
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/bulk-subscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        emails: extraction.validEmails,
        preferences,
        defaultName
      })
    }, 25000);

    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return {
        success: true,
        totalIdentified: data.totalIdentified ?? data.total ?? extraction.validEmails.length,
        newSubscribers: data.newSubscribers ?? data.imported ?? 0,
        resubscribed: data.resubscribed ?? 0,
        alreadyActive: data.alreadyActive ?? 0,
        emails: data.emails || extraction.validEmails,
        message: data.message || `Successfully processed ${extraction.validEmails.length} subscribers.`
      };
    }

    return {
      success: false,
      totalIdentified: extraction.validEmails.length,
      newSubscribers: 0,
      resubscribed: 0,
      alreadyActive: 0,
      emails: extraction.validEmails,
      message: data?.error || `Bulk subscription failed (HTTP ${res.status}).`
    };
  } catch (err: any) {
    return {
      success: false,
      totalIdentified: extraction.validEmails.length,
      newSubscribers: 0,
      resubscribed: 0,
      alreadyActive: 0,
      emails: extraction.validEmails,
      message: err?.message || 'Unable to connect to subscriber database for bulk registration.'
    };
  }
}

const WORKER_API_ORIGIN = 'https://tonygists-media-tech-hub.tonygiststv.workers.dev';
const LOCAL_SUPPRESSION_KEY = 'tonygists_permanent_suppression_v1';

interface LocalSuppressionEntry {
  email: string;
  id?: string;
  reason: 'unsubscribed' | 'deleted';
  source?: string;
  updatedAt: string;
}

function resolveSubscriberEmailAndId(emailOrId: string): { cleanInput: string; cleanEmail: string; id: string } {
  const cleanInput = String(emailOrId || '').trim().toLowerCase();
  if (isValidEmailStrict(cleanInput)) {
    return {
      cleanInput,
      cleanEmail: cleanInput,
      id: cleanInput.replace(/[^a-z0-9]+/g, '_')
    };
  }
  return {
    cleanInput,
    cleanEmail: '',
    id: cleanInput
  };
}

function getLocalSuppressionMap(): Record<string, LocalSuppressionEntry> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_SUPPRESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function recordLocalSuppression(emailOrId: string, reason: 'unsubscribed' | 'deleted', source: string = 'admin'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const { cleanEmail, cleanInput, id } = resolveSubscriberEmailAndId(emailOrId);
    const map = getLocalSuppressionMap();
    const nowIso = new Date().toISOString();
    const entry: LocalSuppressionEntry = {
      email: cleanEmail || cleanInput,
      id,
      reason,
      source,
      updatedAt: nowIso
    };
    if (cleanEmail) map[cleanEmail] = entry;
    if (id) map[id.toLowerCase()] = entry;
    window.localStorage.setItem(LOCAL_SUPPRESSION_KEY, JSON.stringify(map));
  } catch {}
}

function clearLocalSuppression(emailOrId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const { cleanEmail, cleanInput, id } = resolveSubscriberEmailAndId(emailOrId);
    const map = getLocalSuppressionMap();
    if (cleanEmail) delete map[cleanEmail];
    if (cleanInput) delete map[cleanInput];
    if (id) delete map[id.toLowerCase()];
    window.localStorage.setItem(LOCAL_SUPPRESSION_KEY, JSON.stringify(map));
  } catch {}
}

function isJsonApiResponse(res: Response | null | undefined): boolean {
  if (!res) return false;
  const ct = (res.headers?.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

export async function fetchApiWithWorkerFallback(path: string, init?: RequestInit, timeoutMs: number = 15000): Promise<Response> {
  let primaryRes: Response | null = null;
  let primaryErr: any = null;

  try {
    primaryRes = await fetchWithTimeout(path, init, timeoutMs);
    const primaryIsUsableJson = isJsonApiResponse(primaryRes) && primaryRes.status !== 404 && primaryRes.status !== 405;
    if (primaryRes.ok && primaryIsUsableJson) return primaryRes;
    if (primaryRes.status < 500 && primaryRes.status !== 404 && primaryRes.status !== 405 && isJsonApiResponse(primaryRes)) {
      return primaryRes;
    }
  } catch (err) {
    primaryErr = err;
  }

  const hostname = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const isLocalHost = !hostname || hostname.includes('localhost') || hostname.includes('127.0.0.1');
  const isPreviewHost = hostname.endsWith('.run.app') || hostname.endsWith('.web.app');
  const isWorkersDev = hostname.includes('workers.dev');

  // If primary same-origin already returned structured JSON 503 with D1_BINDING_MISSING, avoid hitting an undeployed workers.dev CORS error unless primary was 404/network failure
  let primaryIsBindingError = false;
  if (primaryRes && isJsonApiResponse(primaryRes)) {
    if (primaryRes.status === 503) {
      try {
        const cloned = await primaryRes.clone().json().catch(() => null);
        if (cloned?.code === 'D1_BINDING_MISSING') {
          primaryIsBindingError = true;
        }
      } catch {}
    } else if (primaryRes.status === 404 && path.startsWith('/api/mfm-certificates')) {
      return primaryRes;
    }
  }

  if (!isWorkersDev && !isLocalHost && !isPreviewHost && !primaryIsBindingError) {
    try {
      const workerRes = await fetchWithTimeout(`${WORKER_API_ORIGIN}${path}`, init, timeoutMs);
      if (isJsonApiResponse(workerRes) && workerRes.status !== 404 && workerRes.status !== 405) {
        return workerRes;
      }
      if (isJsonApiResponse(workerRes) && (workerRes.status === 404 || workerRes.status === 405)) {
        if (primaryRes && isJsonApiResponse(primaryRes)) {
          return primaryRes;
        }
        return workerRes;
      }
    } catch (workerErr) {
      if (!primaryErr && !primaryRes) primaryErr = workerErr;
    }
  }

  if (primaryRes) return primaryRes;
  throw primaryErr || new Error(`Production API connection failed for ${path}`);
}

async function fetchFirestoreSubscriberOverrides(): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  try {
    const snap = await Promise.race([
      getDocs(collection(db, COLL_SUBSCRIBERS)),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500))
    ]);
    if (snap && typeof (snap as any).forEach === 'function') {
      (snap as any).forEach((d: any) => {
        const data = d.data();
        if (!data) return;
        const email = String(data.email || '').trim().toLowerCase();
        const idKey = String(data.id || d.id || '').trim().toLowerCase();
        if (email) map.set(email, data);
        if (idKey) map.set(idKey, data);
      });
    }
  } catch {}
  return map;
}

export function applyClientSuppressionOverlay(list: Subscriber[], firestoreMap?: Map<string, any>): Subscriber[] {
  const localMap = getLocalSuppressionMap();
  const safeList = Array.isArray(list) ? list : [];
  const deduped = new Map<string, any>();

  for (const s of safeList) {
    if (!s || isSyntheticPlaceholderSubscriber(s)) continue;
    const email = String(s.email || '').trim().toLowerCase();
    if (!isValidEmailStrict(email)) continue;
    const idKey = String(s.id || '').trim().toLowerCase();
    const fsOverride = (email && firestoreMap?.get(email)) || (idKey && firestoreMap?.get(idKey));
    const localOverride = (email && localMap[email]) || (idKey && localMap[idKey]);

    let next: any = { ...s, email };

    // Apply Firestore unsubscribed/deleted dominance unless server holds a strictly newer verified resubscription
    if (fsOverride && (fsOverride.status === 'deleted' || fsOverride.status === 'unsubscribed' || fsOverride.subscribed === false)) {
      const fsTime = parseToMs(fsOverride.unsubscribedAt || fsOverride.updatedAt);
      const serverResubTime = parseToMs(s.resubscribedAt);
      if (!s.resubscribedAt || fsTime >= serverResubTime) {
        next.status = fsOverride.status === 'deleted' ? 'deleted' : 'unsubscribed';
        next.subscribed = false;
        next.unsubscribedAt = next.unsubscribedAt || fsOverride.unsubscribedAt || fsOverride.updatedAt;
      }
    }

    // Apply local persistent suppression dominance unless server holds a strictly newer verified resubscription
    if (localOverride) {
      const localTime = parseToMs(localOverride.updatedAt);
      const serverResubTime = parseToMs(s.resubscribedAt);
      if (!s.resubscribedAt || localTime >= serverResubTime) {
        next.status = localOverride.reason === 'deleted' ? 'deleted' : 'unsubscribed';
        next.subscribed = false;
        next.unsubscribedAt = next.unsubscribedAt || localOverride.updatedAt;
      }
    }

    if (next.status !== 'deleted') {
      const existing = deduped.get(email);
      if (!existing) {
        deduped.set(email, next);
      } else {
        const existingMs = parseToMs(existing.updatedAt || existing.unsubscribedAt || existing.subscribedAt);
        const nextMs = parseToMs(next.updatedAt || next.unsubscribedAt || next.subscribedAt);
        deduped.set(email, nextMs >= existingMs ? { ...existing, ...next } : { ...next, ...existing });
      }
    }
  }

  return Array.from(deduped.values()).sort((a: any, b: any) => {
    const timeA = parseToMs(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt);
    const timeB = parseToMs(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt);
    return timeB - timeA;
  });
}

export async function resubscribeSubscriber(emailOrId: string): Promise<boolean> {
  const { cleanEmail, cleanInput, id } = resolveSubscriberEmailAndId(emailOrId);
  const nowIso = new Date().toISOString();
  const headers = await getAdminAuthHeaders(true);

  let success = false;
  try {
    const res = await fetchApiWithWorkerFallback('/api/newsletter/resubscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: cleanEmail || cleanInput })
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.success) success = true;
    }
  } catch (e) {
    console.error("Server resubscribe warning:", e);
  }

  if (success) {
    clearLocalSuppression(emailOrId);
    try {
      await fetchApiWithWorkerFallback(`/api/data/subscribers/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          id,
          email: cleanEmail || undefined,
          subscribed: true,
          status: 'active',
          resubscribedAt: nowIso,
          unsubscribedAt: null,
          updatedAt: nowIso
        })
      });
    } catch {}
  }

  return success;
}

export async function unsubscribeSubscriber(emailOrId: string, source: string = 'admin_unsubscribe'): Promise<boolean> {
  const { cleanInput, cleanEmail, id } = resolveSubscriberEmailAndId(emailOrId);
  const nowIso = new Date().toISOString();
  const effectiveEmail = cleanEmail || (isValidEmailStrict(cleanInput) ? cleanInput : '');
  const headers = await getAdminAuthHeaders(true);

  let apiSuccess = false;
  try {
    const res = await fetchApiWithWorkerFallback('/api/newsletter/unsubscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: effectiveEmail || undefined, id: id || cleanInput, source })
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        apiSuccess = true;
      }
    }
  } catch (err) {
    console.error("API unsubscribe warning:", err);
  }

  if (apiSuccess) {
    recordLocalSuppression(effectiveEmail || emailOrId, 'unsubscribed', source);
  }

  return apiSuccess;
}

export async function deleteSubscriber(idOrEmail: string): Promise<void> {
  const { cleanInput, cleanEmail, id } = resolveSubscriberEmailAndId(idOrEmail);
  const effectiveEmail = cleanEmail || (isValidEmailStrict(cleanInput) ? cleanInput : '');
  const headers = await getAdminAuthHeaders(false);

  const res = await fetchApiWithWorkerFallback(`/api/newsletter/subscribers/${encodeURIComponent(effectiveEmail || id)}`, {
    method: 'DELETE',
    headers
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `Failed to delete subscriber (HTTP ${res.status}).`);
  }

  recordLocalSuppression(effectiveEmail || idOrEmail, 'deleted', 'admin_deletion');
}

export async function fetchSubscribers(fallbackAdminEmail?: string): Promise<Subscriber[]> {
  const headers = await getAdminAuthHeaders(false, fallbackAdminEmail);
  let lastErrorMsg = '';

  const isTransientStatus = (status: number) => status === 502 || status === 503 || status === 504 || status === 429;
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const attemptEndpoint = async (baseUrl: string, isPrimary: boolean): Promise<Subscriber[] | null> => {
    const backoffDelays = [0, 750, 1600];
    for (let attempt = 0; attempt < backoffDelays.length; attempt++) {
      if (backoffDelays[attempt] > 0) {
        await delay(backoffDelays[attempt]);
      }
      const cacheBust = Date.now();
      try {
        const res = await fetchApiWithWorkerFallback(`${baseUrl}?_t=${cacheBust}`, { headers, cache: 'no-store' }, 25000);
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (isPrimary && data && data.success && Array.isArray(data.subscribers)) {
            return applyClientSuppressionOverlay(data.subscribers);
          }
          if (!isPrimary && Array.isArray(data)) {
            return applyClientSuppressionOverlay(data);
          }
          lastErrorMsg = data?.error || `Unexpected response format from ${baseUrl}.`;
          return null;
        }
        const errData = await res.json().catch(() => ({}));
        lastErrorMsg = errData?.error || (
          isTransientStatus(res.status)
            ? `Subscriber database is temporarily busy (HTTP ${res.status}). Please retry in a moment.`
            : `Failed to load subscribers (HTTP ${res.status}).`
        );
        if (!isTransientStatus(res.status)) {
          return null;
        }
      } catch (err: any) {
        lastErrorMsg = err?.message || 'Network error while fetching subscribers.';
        if (attempt === backoffDelays.length - 1) {
          return null;
        }
      }
    }
    return null;
  };

  const primaryList = await attemptEndpoint('/api/newsletter/subscribers', true);
  if (primaryList !== null) {
    return primaryList;
  }

  const fallbackList = await attemptEndpoint('/api/data/subscribers', false);
  if (fallbackList !== null) {
    return fallbackList;
  }

  throw new Error(lastErrorMsg || 'Unable to load real subscriber records from the database.');
}

export function subscribeToSubscribers(
  callback: (subs: Subscriber[]) => void,
  onError?: (err: Error) => void,
  fallbackAdminEmail?: string,
  options?: { skipInitialFetch?: boolean; shouldPause?: () => boolean }
) {
  const runFetch = () => {
    if (options?.shouldPause?.()) return;
    fetchSubscribers(fallbackAdminEmail)
      .then(subs => callback(subs))
      .catch(err => {
        if (onError) onError(err instanceof Error ? err : new Error(String(err)));
      });
  };

  if (!options?.skipInitialFetch) {
    runFetch();
  }

  const onFocus = () => {
    if (!document.hidden) {
      runFetch();
    }
  };
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onFocus);

  const intervalId = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    runFetch();
  }, 60000);

  return () => {
    clearInterval(intervalId);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onFocus);
  };
}

/**
 * Single authoritative calculation for newsletter subscriber audience counts.
 * Returns the exact dynamic count for the requested audience scope.
 * 
 * - When category is 'allUpdates' (or omitted): Returns the full authoritative subscriber registrations count.
 * - When specific category is selected: Returns the count of subscribers opted into that specific topic.
 */
export function getNewsletterSubscriberCount(
  subscribersList: Subscriber[] | undefined | null,
  category: keyof SubscriberCategoryPreferences | 'allUpdates' = 'allUpdates'
): number {
  if (!Array.isArray(subscribersList)) return 0;
  const seenEmails = new Set<string>();
  const activeSubs = subscribersList.filter(s => {
    if (!s || s.subscribed !== true || s.status !== 'active') return false;
    const cleanEmail = normalizeNewsletterEmail(s.email);
    if (!cleanEmail || seenEmails.has(cleanEmail)) return false;
    if (!evaluateNewsletterRecipientEligibility(cleanEmail, { subscriberRecord: s }).eligible) return false;
    seenEmails.add(cleanEmail);
    return true;
  });
  if (!category || category === 'allUpdates') {
    return activeSubs.length;
  }
  return activeSubs.filter(s => {
    if (!s.preferences) return true;
    return (s.preferences as any)[category] !== false;
  }).length;
}

/**
 * Reusable helper for singular/plural subscriber label formatting.
 * Examples:
 * formatSubscriberCount(1) -> "1 Subscriber"
 * formatSubscriberCount(2) -> "2 Subscribers"
 * formatSubscriberCount(183) -> "183 Subscribers"
 */
export function formatSubscriberCount(count: number): string {
  return `${count} ${count === 1 ? 'Subscriber' : 'Subscribers'}`;
}



// ==========================================
// 7. CLIENT ORDERS WORKFLOW
// ==========================================

export async function fetchUserOrders(userId: string): Promise<Order[]> {
  try {
    const q = query(collection(db, COLL_ORDERS), where('userId', '==', userId), orderBy('purchasedAt', 'desc'));
    const snap = await safeGetDocs(q, 2500);
    const orders: Order[] = [];
    if (snap) {
      snap.forEach((d: any) => {
        orders.push({ id: d.id, ...d.data() } as Order);
      });
    }
    return orders;
  } catch (error: any) {
    console.warn("Notice reading user orders:", error?.message || error);
    return [];
  }
}

export async function fetchAllOrders(): Promise<Order[]> {
  try {
    const q = query(collection(db, COLL_ORDERS), orderBy('purchasedAt', 'desc'));
    const snap = await safeGetDocs(q, 2500);
    const orders: Order[] = [];
    if (snap) {
      snap.forEach((d: any) => {
        orders.push({ id: d.id, ...d.data() } as Order);
      });
    }
    return orders;
  } catch (error: any) {
    console.warn("Notice reading all orders:", error?.message || error);
    return [];
  }
}

export async function createClientOrder(userId: string, userEmail: string, productId: string, productTitle: string, price: string, downloadUrl?: string): Promise<string> {
  try {
    const id = 'order_' + Math.random().toString(36).substr(2, 9).toUpperCase();
    const payload: Order = {
      id,
      userId,
      userEmail,
      productId,
      productTitle,
      price,
      paymentStatus: 'pending', // Seed pending; administrator upgrades order to 'completed'
      purchasedAt: Timestamp.now(),
      downloadUrl: downloadUrl || ''
    };
    await setDoc(doc(db, COLL_ORDERS, id), payload);
    return id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_ORDERS);
  }
}

export async function updateOrderStatus(id: string, status: 'pending' | 'completed' | 'failed', downloadUrl?: string): Promise<void> {
  try {
    const payload: any = { paymentStatus: status };
    if (downloadUrl) {
      payload.downloadUrl = downloadUrl;
    }
    await updateDoc(doc(db, COLL_ORDERS, id), payload);
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_ORDERS}/${id}`);
  }
}


// ==========================================
// 8. ADS SERVICES
// ==========================================

export async function fetchAds(): Promise<AdPlacement[]> {
  const cached = getCachedCollection<AdPlacement>(COLL_ADS);
  if (cached) return cached;

  try {
    const snap = await getDocs(collection(db, COLL_ADS));
    const adsMap = new Map<string, AdPlacement>();
    AD_SLOTS_FALLBACK.forEach(a => adsMap.set(a.id, a as AdPlacement));
    snap.forEach((d) => {
      adsMap.set(d.id, { id: d.id, ...d.data() } as AdPlacement);
    });
    const result = Array.from(adsMap.values());
    setCachedCollection(COLL_ADS, result);
    return result;
  } catch (error) {
    console.warn("Advertising records read error, loading localized default ads:", error);
    return AD_SLOTS_FALLBACK as any;
  }
}

export async function updateAdPlacement(ad: AdPlacement): Promise<void> {
  invalidateCachedCollection(COLL_ADS);
  try {
    await setDoc(doc(db, COLL_ADS, ad.id), ad);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_ADS}/${ad.id}`);
  }
}

export async function deleteAdPlacement(adId: string): Promise<void> {
  invalidateCachedCollection(COLL_ADS);
  try {
    await deleteDoc(doc(db, COLL_ADS, adId));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_ADS}/${adId}`);
  }
}

export function subscribeToAds(callback: (ads: AdPlacement[]) => void): () => void {
  if (!isUserAdmin(auth.currentUser)) {
    fetchAds().then(callback).catch(() => callback(AD_SLOTS_FALLBACK as any));
    return () => {};
  }
  return onSnapshot(collection(db, COLL_ADS), (snap) => {
    const adsMap = new Map<string, AdPlacement>();
    AD_SLOTS_FALLBACK.forEach(a => adsMap.set(a.id, a as AdPlacement));
    snap.forEach((d) => {
      adsMap.set(d.id, { id: d.id, ...d.data() } as AdPlacement);
    });
    callback(Array.from(adsMap.values()));
  }, (error) => {
    console.warn("Realtime ads read warning:", error);
    callback(AD_SLOTS_FALLBACK as any);
  });
}


// ==========================================
// 9. SITE SETTINGS SINGLETON SERVICE
// ==========================================

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'main',
  heroTitle: 'Tonygists Media and Tech Hub',
  heroSubtitle: 'Innovating Technology. Empowering People. Connecting Possibilities.',
  siteTitle: 'Tonygists Media and Tech Hub',
  siteDescription: 'A modern digital technology company delivering solutions that make businesses smarter, education more accessible and everyday digital experiences better.',
  logoUrl: '',
  faviconUrl: '',
  footerCopyrightText: '',
  adsenseClientId: 'ca-pub-2828177243285851',
  maintenanceMode: false,
  globalSeoTitle: 'TonyGists Media & Tech Hub | Technology, AI, Software & EdTech',
  globalSeoDescription: 'Practical technology guides, artificial intelligence analysis, software engineering insights, digital innovation and educational technology.',
  globalSeoKeywords: 'Tonygists Media and Tech Hub, Software Development Company, Web Development Services, Mobile App Development, CBT Examination Software, Educational Technology Solutions, School Management Systems, Digital Media and Technology, Business Technology Solutions, Digital Innovation Company in Nigeria',
  globalOgImageUrl: '',
  contactPhone: '+234 705 801 6223',
  contactEmail: 'tonygists@gmail.com',
  whatsappNumber: '2347058016223',
  postTemplate: '',
  adsEnabled: false,
  smartTestHubOnline: true,
  socialFacebookUrl: 'https://facebook.com/tonygists',
  socialTwitterUrl: 'https://twitter.com/tonygists1',
  socialLinkedinUrl: 'https://linkedin.com/in/tonygists',
  socialYoutubeUrl: 'https://youtube.com/@tonygiststv',
  socialWhatsappUrl: 'https://wa.me/2347058016223',
  socialInstagramUrl: 'https://instagram.com/tonygists',
  socialTikTokUrl: '',
  socialTelegramUrl: '',
  socialThreadsUrl: '',
  socialGithubUrl: 'https://github.com/tonygists',
  socialDiscordUrl: '',
  socialWebsiteUrl: 'https://www.tonygists.name.ng',
  presetSocialMeta: {},
  customSocialLinks: [],

  // Default Donations / Payment Configuration
  donationPageEnabled: true,
  donationPageTitle: 'Donations / Payment',
  donationHeroTitle: 'Support TonyGists',
  donationHeroSubtitle: 'Help Us Keep Building and Serving',
  donationIntroText: 'Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.\n\nEvery contribution, regardless of the amount, is appreciated. Your support helps us maintain our platforms, improve our services, develop new tools, and make valuable resources more accessible to our community.\n\nIf you would like to support TonyGists, you can make a secure payment using one of the options below.',
  donationSupportText: 'We provide different payment options so that supporters can choose the method that is most convenient for them.',
  donationInstructions: '',
  donationSectionHeading: 'Choose Your Preferred Payment Method',
  donationThankYouMessage: 'Thank you for your generosity and continuous partnership with TonyGists Media & Tech Hub!',
  donationPaypalEmail: 'tonyonosemudiana@yahoo.com',
  donationPaypalUrl: '',
  donationPaystackUrl: 'https://paystack.shop/pay/tonygists',
  donationPaypalButtonLabel: 'Pay with PayPal',
  donationPaystackButtonLabel: 'Pay with Paystack',

  // Homepage CTA Settings
  donationShowHomepageCta: true,
  donationHomepageCtaText: 'Support TonyGists',
  donationHomepageCtaSubtitle: 'Help us maintain digital platforms, educational tools & media projects',
  donationHomepageCtaButtonText: 'Support TonyGists / Make a Payment',
  donationHomepageCtaDestination: '/donations-payment',
  donationHomepageCtaOpenInNewTab: false,
  donationHomepageCtaPosition: 'bottom',

  // Navigation & Placement Settings
  donationShowInNav: true,
  donationShowInFooter: true,
  donationShowInMobileNav: true,
  donationNavLabel: 'Donations / Payment',
  donationNavOrder: 10,
  donationOpenInNewTab: true,

  // SEO & Social Meta
  donationSeoTitle: 'Donations / Payment - Support TonyGists Media & Tech Hub',
  donationSeoDescription: 'Support TonyGists and help us continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.',
  donationCanonicalUrl: 'https://www.tonygists.name.ng/donations-payment',
  donationSocialImage: ''
};

function getLocalSiteSettingsCache(): Partial<SiteSettings> {
  try {
    const raw = localStorage.getItem('tonygists_site_settings');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    // Ignore JSON parse error
  }
  return {};
}

function saveLocalSiteSettingsCache(settings: Partial<SiteSettings>): void {
  try {
    const current = getLocalSiteSettingsCache();
    const updated = { ...DEFAULT_SITE_SETTINGS, ...current, ...settings };
    localStorage.setItem('tonygists_site_settings', JSON.stringify(updated));
    if (typeof window !== 'undefined' && window.sessionStorage) {
      sessionStorage.setItem('tg_site_settings', JSON.stringify(updated));
    }
  } catch (e) {
    // Ignore storage write error
  }
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  try {
    const ref = doc(db, COLL_SETTINGS, 'main');
    const snap = await safeGetDoc(ref, 6000);
    if (snap && snap.exists()) {
      const data = snap.data() as SiteSettings;
      const merged = { ...DEFAULT_SITE_SETTINGS, ...data };
      if (merged.smartTestHubOnline === undefined) {
        merged.smartTestHubOnline = true;
      }
      saveLocalSiteSettingsCache(merged);
      return merged;
    }
    const localCache = getLocalSiteSettingsCache();
    const merged = { ...DEFAULT_SITE_SETTINGS, ...localCache };
    return merged;
  } catch (error) {
    console.warn("Site settings read error, loading fallback configuration:", error);
    const localCache = getLocalSiteSettingsCache();
    return { ...DEFAULT_SITE_SETTINGS, ...localCache };
  }
}

export async function updateSiteSettings(settings: Partial<SiteSettings>): Promise<SiteSettings> {
  try {
    const ref = doc(db, COLL_SETTINGS, 'main');
    const payload = {
      ...settings,
      id: 'main',
      updatedAt: new Date().toISOString(),
    };
    // Save to backend DB first and await confirmation
    const saved = await setDoc(ref, payload, { merge: true });

    const currentCache = getLocalSiteSettingsCache();
    const updatedCache: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      ...currentCache,
      ...(saved && typeof saved === 'object' ? saved : {}),
      ...payload,
    };
    saveLocalSiteSettingsCache(updatedCache);

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('tonygists:site-settings-updated', { detail: updatedCache }));
    }
    return updatedCache;
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_SETTINGS}/main`);
  }
}

export function subscribeToSiteSettings(callback: (settings: SiteSettings) => void): () => void {
  const handleBrowserEvent = (e: Event) => {
    const detail = (e as CustomEvent<SiteSettings>)?.detail;
    if (detail) {
      callback({ ...DEFAULT_SITE_SETTINGS, ...detail });
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('tonygists:site-settings-updated', handleBrowserEvent as EventListener);
  }

  if (!isUserAdmin(auth.currentUser)) {
    fetchSiteSettings().then(callback).catch(() => {
      const localCache = getLocalSiteSettingsCache();
      callback({ ...DEFAULT_SITE_SETTINGS, ...localCache });
    });
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('tonygists:site-settings-updated', handleBrowserEvent as EventListener);
      }
    };
  }
  const ref = doc(db, COLL_SETTINGS, 'main');
  const unsubSnapshot = onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      const data = snap.data() as SiteSettings;
      const merged = { ...DEFAULT_SITE_SETTINGS, ...data };
      if (merged.smartTestHubOnline === undefined) {
        merged.smartTestHubOnline = true;
      }
      saveLocalSiteSettingsCache(merged);
      callback(merged);
    } else {
      const localCache = getLocalSiteSettingsCache();
      const merged = { ...DEFAULT_SITE_SETTINGS, ...localCache };
      callback(merged);
    }
  }, (error) => {
    console.warn("Realtime settings read warning:", error);
    const localCache = getLocalSiteSettingsCache();
    callback({ ...DEFAULT_SITE_SETTINGS, ...localCache });
  });

  return () => {
    unsubSnapshot();
    if (typeof window !== 'undefined') {
      window.removeEventListener('tonygists:site-settings-updated', handleBrowserEvent as EventListener);
    }
  };
}

// ==========================================
// 10. ABOUT TEAM SPECIALISTS / MEMBERS
// ==========================================

export const DEFAULT_ABOUT_MEMBERS: AboutMember[] = [
  {
    id: 'member_tony_odijie',
    name: 'Tony Odijie',
    role: 'Founder & Chief Editor',
    bio: 'Tony Odijie is a Nigerian software developer, IT specialist, and founder of TonyGists Media & Tech Hub in Lagos, Nigeria. His work focuses on educational testing software, full-stack web engineering, cybersecurity practices, and practical technology writing for Nigerian builders and students.',
    avatar: '/images/editorial/cloud-infra.jpg',
    skills: [
      'Full-Stack Web Development',
      'Android Engineering',
      'CBT Exam Platforms',
      'Cloud Infrastructure',
      'Cybersecurity',
      'Digital Publishing',
      'IT Solutions'
    ],
    socialLinks: {
      github: 'https://github.com/tonygists',
      twitter: 'https://x.com/tonygists',
      email: 'tonygists@gmail.com',
      website: 'https://www.tonygists.name.ng',
      linkedin: 'https://linkedin.com/company/tonygists'
    },
    displayOrder: 1,
    published: true
  }
];

function getLocalDeletedAboutMemberIds(): string[] {
  try {
    const raw = localStorage.getItem('tonygists_deleted_about_members');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function addLocalDeletedAboutMemberId(id: string): void {
  try {
    const list = getLocalDeletedAboutMemberIds();
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem('tonygists_deleted_about_members', JSON.stringify(list));
    }
  } catch {}
}

function removeLocalDeletedAboutMemberId(id: string): void {
  try {
    const list = getLocalDeletedAboutMemberIds();
    const filtered = list.filter(item => item !== id);
    localStorage.setItem('tonygists_deleted_about_members', JSON.stringify(filtered));
  } catch {}
}

export async function seedDefaultAboutMembers(): Promise<AboutMember[]> {
  const deletedIds = getLocalDeletedAboutMemberIds();
  try {
    for (const member of DEFAULT_ABOUT_MEMBERS) {
      if (deletedIds.includes(member.id)) continue;
      try {
        await setDoc(doc(db, COLL_ABOUT_MEMBERS, member.id), member);
      } catch (e) {
        console.warn("Error seeding specialist to Firestore:", member.id, e);
      }
    }
    const filtered = DEFAULT_ABOUT_MEMBERS.filter(m => !deletedIds.includes(m.id));
    localStorage.setItem('tonygists_about_members', JSON.stringify(filtered));

    // Also notify server endpoint to seed backup
    try {
      await fetch('/api/about-members/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
    } catch {}
    return filtered;
  } catch (err) {
    console.warn("Error in seedDefaultAboutMembers:", err);
  }
  return DEFAULT_ABOUT_MEMBERS.filter(m => !deletedIds.includes(m.id));
}

export async function fetchAboutMembers(): Promise<AboutMember[]> {
  const deletedIds = getLocalDeletedAboutMemberIds();

  const localCacheRaw = localStorage.getItem('tonygists_about_members');
  let localCache: AboutMember[] = [];
  if (localCacheRaw) {
    try {
      const parsed = JSON.parse(localCacheRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localCache = parsed.filter(m => m && m.id && !deletedIds.includes(m.id));
      }
    } catch {}
  }

  // 1. Try server API
  try {
    const res = await fetch('/api/about-members');
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && Array.isArray(data.members)) {
        const filtered = data.members.filter((m: AboutMember) => m && m.id && !deletedIds.includes(m.id));
        localStorage.setItem('tonygists_about_members', JSON.stringify(filtered));
        return filtered;
      }
    }
  } catch {}

  // 2. Try Firestore
  try {
    const snap = await safeGetDocs(query(collection(db, COLL_ABOUT_MEMBERS)), 6000);
    if (snap && !snap.empty) {
      const results: AboutMember[] = [];
      snap.forEach((d) => {
        const m = { id: d.id, ...d.data() } as AboutMember;
        if (!deletedIds.includes(m.id)) {
          results.push(m);
        }
      });
      
      const resultMap = new Map<string, AboutMember>();
      for (const m of DEFAULT_ABOUT_MEMBERS) {
        if (!deletedIds.includes(m.id)) {
          resultMap.set(m.id, m);
        }
      }
      for (const m of results) {
        if (!deletedIds.includes(m.id)) {
          resultMap.set(m.id, m);
        }
      }
      const merged = Array.from(resultMap.values());
      merged.sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
      localStorage.setItem('tonygists_about_members', JSON.stringify(merged));
      return merged;
    }
  } catch (error) {
    console.warn("About specialists Firestore read notice:", error);
  }

  if (localCache.length > 0) {
    return localCache;
  }

  return DEFAULT_ABOUT_MEMBERS.filter(m => !deletedIds.includes(m.id));
}

export function subscribeToAboutMembers(callback: (members: AboutMember[]) => void): () => void {
  const q = query(collection(db, COLL_ABOUT_MEMBERS));
  return onSnapshot(q, (snapshot) => {
    const deletedIds = getLocalDeletedAboutMemberIds();
    const list: AboutMember[] = [];
    snapshot.forEach((d) => {
      const m = { id: d.id, ...d.data() } as AboutMember;
      if (!deletedIds.includes(m.id)) {
        list.push(m);
      }
    });
    
    const resultMap = new Map<string, AboutMember>();
    for (const m of DEFAULT_ABOUT_MEMBERS) {
      if (!deletedIds.includes(m.id)) {
        resultMap.set(m.id, m);
      }
    }
    for (const m of list) {
      if (!deletedIds.includes(m.id)) {
        resultMap.set(m.id, m);
      }
    }
    const merged = Array.from(resultMap.values());
    merged.sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
    localStorage.setItem('tonygists_about_members', JSON.stringify(merged));
    callback(merged);
  }, (error) => {
    console.warn("Realtime about specialists error:", error);
    const deletedIds = getLocalDeletedAboutMemberIds();
    callback(DEFAULT_ABOUT_MEMBERS.filter(m => !deletedIds.includes(m.id)));
  });
}

export async function saveAboutMember(member: AboutMember): Promise<void> {
  try {
    if (!member.id || typeof member.id !== 'string') {
      throw new Error("Invalid document ID for specialist saving.");
    }
    removeLocalDeletedAboutMemberId(member.id);

    // Update Firestore
    try {
      await setDoc(doc(db, COLL_ABOUT_MEMBERS, member.id), member);
    } catch (fsErr) {
      console.warn("Firestore write notice for specialist:", fsErr);
    }

    // Update Local Cache
    const localCacheRaw = localStorage.getItem('tonygists_about_members');
    let currentList: AboutMember[] = [];
    if (localCacheRaw) {
      try {
        const parsed = JSON.parse(localCacheRaw);
        if (Array.isArray(parsed)) currentList = parsed;
      } catch {}
    }
    const idx = currentList.findIndex(m => m.id === member.id);
    if (idx >= 0) {
      currentList[idx] = member;
    } else {
      currentList.push(member);
    }
    currentList.sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
    localStorage.setItem('tonygists_about_members', JSON.stringify(currentList));

    // Update Server API
    try {
      await fetch('/api/about-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(member)
      });
    } catch {}
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_ABOUT_MEMBERS}/${member.id}`);
  }
}

export async function deleteAboutMember(id: string): Promise<void> {
  try {
    if (!id || typeof id !== 'string') {
      throw new Error("Invalid document ID for specialist deletion.");
    }
    const cleanId = id.trim();
    addLocalDeletedAboutMemberId(cleanId);

    const docRef = doc(db, COLL_ABOUT_MEMBERS, cleanId);
    
    // Delete from Firestore
    try {
      await deleteDoc(docRef);
    } catch (fsErr) {
      console.warn("Firestore delete notice for specialist:", fsErr);
    }

    // Update Local Cache
    const localCacheRaw = localStorage.getItem('tonygists_about_members');
    let currentList: AboutMember[] = [];
    if (localCacheRaw) {
      try {
        const parsed = JSON.parse(localCacheRaw);
        if (Array.isArray(parsed)) currentList = parsed;
      } catch {}
    }
    const filtered = currentList.filter(m => m.id !== cleanId);
    localStorage.setItem('tonygists_about_members', JSON.stringify(filtered));

    // Delete from Server API
    try {
      await fetch(`/api/about-members/${encodeURIComponent(cleanId)}`, {
        method: 'DELETE'
      });
    } catch {}
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_ABOUT_MEMBERS}/${id}`);
  }
}

// ==========================================
// 11. CUSTOM HTML / ADSENSE SNIPPETS
// ==========================================

export const LOCAL_STORAGE_SNIPPETS_KEY = 'tonygists_html_snippets';
export const LOCAL_STORAGE_MANUAL_STATUS_KEY = 'tonygists_manual_html_snippet_status';
export const HTML_SNIPPETS_BROADCAST_CHANNEL = 'tg_html_snippets_sync';

export class HtmlSnippetSaveError extends Error {
  status: number;
  conflict: boolean;
  latest?: CustomHtmlSnippet;

  constructor(message: string, status = 500, conflict = false, latest?: CustomHtmlSnippet) {
    super(message);
    this.name = 'HtmlSnippetSaveError';
    this.status = status;
    this.conflict = conflict;
    this.latest = latest;
  }
}

export async function buildAdminRequestHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const adminEmail = auth.currentUser?.email || '';
  const userId = auth.currentUser?.uid || '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    ...extra
  };
  if (adminEmail) {
    headers['x-admin-email'] = adminEmail;
  }
  if (userId) {
    headers['x-user-id'] = userId;
  }
  if (auth.currentUser && typeof auth.currentUser.getIdToken === 'function') {
    try {
      const token = await Promise.race<string | null>([
        auth.currentUser.getIdToken().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500))
      ]);
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {}
  }
  return headers;
}

export function broadcastHtmlSnippetsUpdate(snippetId?: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tg:html-snippets-updated', { detail: { snippetId, at: Date.now() } }));
    }
  } catch {}
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(HTML_SNIPPETS_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'HTML_SNIPPETS_UPDATED', snippetId, at: Date.now() });
      ch.close();
    }
  } catch {}
}

function clearHtmlSnippetClientCaches(): void {
  invalidateCachedCollection(COLL_HTML_SNIPPETS);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`tg_cache_${COLL_HTML_SNIPPETS}`);
      localStorage.removeItem(`tg_coll_${COLL_HTML_SNIPPETS}`);
      localStorage.removeItem(LOCAL_STORAGE_SNIPPETS_KEY);
      localStorage.removeItem(LOCAL_STORAGE_MANUAL_STATUS_KEY);
    }
  } catch {}
}

export function getManualHtmlSnippetStatusMap(): Record<string, boolean> {
  return {};
}

export function setManualHtmlSnippetStatus(_id: string, _active: boolean): void {
  // Authoritative status now persists exclusively in server database (D1 / backup store).
}

function normalizeServerHtmlSnippet(raw: any): CustomHtmlSnippet {
  const active = Boolean(raw?.isActive ?? raw?.enabled ?? false);
  return {
    ...raw,
    id: String(raw?.id || ''),
    title: String(raw?.title || ''),
    code: typeof raw?.code === 'string' ? raw.code : '',
    placement: raw?.placement || 'head',
    isActive: active,
    enabled: active,
    version: raw?.version !== undefined ? Number(raw.version) : 1,
    previousVersions: Array.isArray(raw?.previousVersions) ? raw.previousVersions : []
  };
}

export async function fetchHtmlSnippets(options?: { throwOnError?: boolean }): Promise<CustomHtmlSnippet[]> {
  invalidateCachedCollection(COLL_HTML_SNIPPETS);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`tg_cache_${COLL_HTML_SNIPPETS}`);
    }
  } catch {}

  try {
    const cacheBust = Date.now();
    const readOptions: RequestInit = {
      method: 'GET',
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate', 'Pragma': 'no-cache' }
    };
    let res = await fetchApiWithWorkerFallback(`/api/html-snippets?_t=${cacheBust}`, readOptions);

    if (res.status === 404 || res.status === 405) {
      res = await fetchApiWithWorkerFallback(`/api/data/${COLL_HTML_SNIPPETS}?_t=${cacheBust}`, readOptions);
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      const errData = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
      throw new HtmlSnippetSaveError(
        errData.error || `Failed to load HTML snippets from database (HTTP ${res.status}).`,
        res.status
      );
    }

    if (!contentType.includes('application/json')) {
      throw new HtmlSnippetSaveError('Server returned a non-JSON response when loading HTML snippets.', 502);
    }

    const serverList = await res.json();
    if (!Array.isArray(serverList)) {
      throw new HtmlSnippetSaveError('Unexpected HTML snippets payload returned by server.', 502);
    }

    return serverList
      .filter(s => s && s.id)
      .map(normalizeServerHtmlSnippet);
  } catch (error: any) {
    if (options?.throwOnError) {
      throw error;
    }
    console.warn('Authoritative HTML Snippets remote fetch fallback notice:', error);
    return FALLBACK_HTML_SNIPPETS.map(normalizeServerHtmlSnippet);
  }
}

export interface SaveHtmlSnippetOptions {
  toggleOnly?: boolean;
  expectedVersion?: number;
  expectedUpdatedAt?: string;
  forceOverwrite?: boolean;
}

export async function saveHtmlSnippet(
  snippet: CustomHtmlSnippet,
  options?: SaveHtmlSnippetOptions
): Promise<CustomHtmlSnippet> {
  const isToggleOnly = Boolean(options?.toggleOnly);
  const title = String(snippet.title || '').trim();
  const code = typeof snippet.code === 'string' ? snippet.code : '';

  if (!snippet.id || !String(snippet.id).trim()) {
    throw new HtmlSnippetSaveError('Gadget ID is missing.', 400);
  }
  if (!isToggleOnly) {
    if (!title) {
      throw new HtmlSnippetSaveError('Gadget title is required.', 400);
    }
    if (!code.trim()) {
      throw new HtmlSnippetSaveError('HTML code cannot be empty. Existing saved HTML was preserved.', 400);
    }
  }

  const active = Boolean(snippet.isActive ?? snippet.enabled ?? false);
  const requestPayload: Record<string, any> = isToggleOnly
    ? {
        id: snippet.id,
        isActive: active,
        enabled: active,
        toggleOnly: true,
        ...(options?.expectedVersion !== undefined ? { expectedVersion: options.expectedVersion } : {}),
        ...(options?.expectedUpdatedAt ? { expectedUpdatedAt: options.expectedUpdatedAt } : {}),
        ...(options?.forceOverwrite ? { forceOverwrite: true } : {})
      }
    : {
        id: snippet.id,
        title,
        code,
        placement: snippet.placement || 'head',
        isActive: active,
        enabled: active,
        createdAt: snippet.createdAt,
        ...(options?.expectedVersion !== undefined ? { expectedVersion: options.expectedVersion } : {}),
        ...(options?.expectedUpdatedAt ? { expectedUpdatedAt: options.expectedUpdatedAt } : {}),
        ...(options?.forceOverwrite ? { forceOverwrite: true } : {})
      };

  const headers = await buildAdminRequestHeaders();
  const endpoint = isToggleOnly
    ? `/api/html-snippets/${encodeURIComponent(snippet.id)}/status`
    : `/api/html-snippets/${encodeURIComponent(snippet.id)}`;
  const method = isToggleOnly ? 'POST' : 'PUT';

  const res = await fetchApiWithWorkerFallback(endpoint, {
    method,
    headers,
    cache: 'no-store',
    body: JSON.stringify(requestPayload)
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new HtmlSnippetSaveError(
      `Unexpected non-JSON server response (${res.status}) while saving HTML snippet.`,
      res.status || 502
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.snippet) {
    throw new HtmlSnippetSaveError(
      data?.error || `Failed to save HTML snippet (HTTP ${res.status}).`,
      res.status || 500,
      Boolean(data?.conflict || res.status === 409),
      data?.latest ? normalizeServerHtmlSnippet(data.latest) : undefined
    );
  }

  const saved = normalizeServerHtmlSnippet(data.snippet);
  clearHtmlSnippetClientCaches();
  notifyCollectionListeners(COLL_HTML_SNIPPETS);
  broadcastHtmlSnippetsUpdate(saved.id);
  return saved;
}

export async function toggleHtmlSnippetStatus(
  id: string,
  isActive: boolean,
  options?: Omit<SaveHtmlSnippetOptions, 'toggleOnly'>
): Promise<CustomHtmlSnippet> {
  return saveHtmlSnippet(
    {
      id,
      title: '',
      code: '',
      placement: 'head',
      isActive,
      enabled: isActive
    },
    { ...options, toggleOnly: true }
  );
}

export async function deleteHtmlSnippet(id: string): Promise<void> {
  if (!id || !String(id).trim()) {
    throw new HtmlSnippetSaveError('Cannot delete HTML snippet without ID.', 400);
  }
  const headers = await buildAdminRequestHeaders();
  const res = await fetchApiWithWorkerFallback(`/api/html-snippets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
    cache: 'no-store'
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new HtmlSnippetSaveError(
      `Unexpected non-JSON server response (HTTP ${res.status}) while deleting HTML snippet.`,
      res.status || 502
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success !== true) {
    throw new HtmlSnippetSaveError(
      data?.error || `Failed to delete HTML snippet (HTTP ${res.status}).`,
      res.status || 500
    );
  }

  clearHtmlSnippetClientCaches();
  notifyCollectionListeners(COLL_HTML_SNIPPETS);
  broadcastHtmlSnippetsUpdate(id);
}

export function subscribeToHtmlSnippets(callback: (snippets: CustomHtmlSnippet[]) => void): () => void {
  const refresh = () => {
    fetchHtmlSnippets().then(callback).catch(() => {});
  };

  const ref = collection(db, COLL_HTML_SNIPPETS);
  const unsubSnapshot = onSnapshot(ref, () => {
    refresh();
  }, (error) => {
    console.warn('Realtime snippets subscription notice:', error);
    refresh();
  });

  const onWindowEvent = () => refresh();
  let channel: BroadcastChannel | null = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('tg:html-snippets-updated', onWindowEvent);
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(HTML_SNIPPETS_BROADCAST_CHANNEL);
      channel.onmessage = () => refresh();
    }
  } catch {}

  return () => {
    unsubSnapshot();
    if (typeof window !== 'undefined') {
      window.removeEventListener('tg:html-snippets-updated', onWindowEvent);
    }
    try {
      channel?.close();
    } catch {}
  };
}

// ==========================================
// 11.2. DONATIONS & PAYMENT METHODS CMS
// ==========================================

const LOCAL_STORAGE_PAYMENT_OPTIONS_KEY = 'tonygists_payment_options';
const LOCAL_STORAGE_PAYMENT_AUDIT_KEY = 'tonygists_payment_audit_logs';

function getLocalPaymentOptionsCache(): PaymentOption[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PAYMENT_OPTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {}
  return FALLBACK_PAYMENT_OPTIONS;
}

function saveLocalPaymentOptionsCache(options: PaymentOption[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PAYMENT_OPTIONS_KEY, JSON.stringify(options));
  } catch (e) {}
}

export async function logPaymentAudit(
  action: string,
  itemAffected: string,
  adminUser?: any,
  details?: string
): Promise<void> {
  const adminEmail = adminUser?.email || 'admin@tonygists.name.ng';
  const adminName = adminUser?.displayName || adminEmail.split('@')[0] || 'Administrator';
  const timestamp = new Date().toISOString();
  const logEntry: PaymentAuditLog = {
    id: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    action,
    performedBy: adminEmail,
    performedByName: adminName,
    timestamp,
    itemAffected,
    details: details || ''
  };

  // 1. Save locally
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PAYMENT_AUDIT_KEY);
    const existing: PaymentAuditLog[] = raw ? JSON.parse(raw) : [];
    existing.unshift(logEntry);
    if (existing.length > 200) existing.length = 200;
    localStorage.setItem(LOCAL_STORAGE_PAYMENT_AUDIT_KEY, JSON.stringify(existing));
  } catch (e) {}

  // 2. Save in Firestore
  try {
    await setDoc(doc(db, COLL_PAYMENT_AUDIT_LOGS, logEntry.id), logEntry);
  } catch (err) {
    console.warn("Notice logging payment audit in cloud:", err);
  }
}

export async function fetchPaymentAuditLogs(limitCount: number = 50): Promise<PaymentAuditLog[]> {
  try {
    const q = query(collection(db, COLL_PAYMENT_AUDIT_LOGS), orderBy('timestamp', 'desc'), limit(limitCount));
    const snap = await safeGetDocs(q, 4000);
    if (snap && !snap.empty) {
      const list: PaymentAuditLog[] = [];
      snap.forEach((d: any) => {
        list.push({ id: d.id, ...d.data() } as PaymentAuditLog);
      });
      return list;
    }
  } catch (err) {
    console.warn("Notice fetching payment audit logs from cloud:", err);
  }

  // Fallback to local logs
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PAYMENT_AUDIT_KEY);
    if (raw) {
      const parsed: PaymentAuditLog[] = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, limitCount);
    }
  } catch (e) {}
  return [];
}

export function subscribeToPaymentAuditLogs(callback: (logs: PaymentAuditLog[]) => void): () => void {
  const ref = collection(db, COLL_PAYMENT_AUDIT_LOGS);
  return onSnapshot(ref, (snap) => {
    if (!snap.empty) {
      const logs: PaymentAuditLog[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as PaymentAuditLog));
      logs.sort((a, b) => parseToMs(b.timestamp) - parseToMs(a.timestamp));
      localStorage.setItem(LOCAL_STORAGE_PAYMENT_AUDIT_KEY, JSON.stringify(logs));
      callback(logs);
    } else {
      fetchPaymentAuditLogs().then(callback);
    }
  }, (error) => {
    fetchPaymentAuditLogs().then(callback);
  });
}

export async function logPaymentAction(log: Omit<PaymentAuditLog, 'id' | 'timestamp'>): Promise<void> {
  await logPaymentAudit(log.action, log.targetName || log.targetId || 'Payment Option', { email: log.adminEmail }, log.details);
}

export async function fetchPaymentOptions(includeDeleted: boolean = false): Promise<PaymentOption[]> {
  const mergedMap = new Map<string, PaymentOption>();

  // 1. Seed defaults into map
  FALLBACK_PAYMENT_OPTIONS.forEach(opt => mergedMap.set(opt.id, opt));

  // 2. Read local cache
  try {
    const cached = getLocalPaymentOptionsCache();
    cached.forEach(opt => mergedMap.set(opt.id, opt));
  } catch (e) {}

  // 3. Read remote collection
  try {
    const snap = await safeGetDocs(query(collection(db, COLL_PAYMENT_METHODS)), 5000);
    if (snap && !snap.empty) {
      snap.forEach((d: any) => {
        const item = { id: d.id, ...d.data() } as PaymentOption;
        mergedMap.set(d.id, item);
      });
    } else {
      // Auto seed cloud collection if completely empty
      for (const fallbackOpt of FALLBACK_PAYMENT_OPTIONS) {
        try {
          await setDoc(doc(db, COLL_PAYMENT_METHODS, fallbackOpt.id), fallbackOpt);
        } catch (e) {}
      }
    }
  } catch (error) {
    console.warn("Notice fetching payment methods from cloud:", error);
  }

  let list = Array.from(mergedMap.values());
  if (!includeDeleted) {
    list = list.filter(item => item.isDeleted !== true);
  }

  // Sort by displayOrder ascending
  list.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  saveLocalPaymentOptionsCache(list);
  return list;
}

export function subscribeToPaymentOptions(
  callback: (options: PaymentOption[]) => void,
  includeDeleted: boolean = false
): () => void {
  const q = query(collection(db, COLL_PAYMENT_METHODS));
  return onSnapshot(q, (snapshot) => {
    const list: PaymentOption[] = [];
    snapshot.forEach((d) => {
      list.push({ id: d.id, ...d.data() } as PaymentOption);
    });

    // If snapshot is empty, provide fallbacks
    const sourceList = list.length > 0 ? list : FALLBACK_PAYMENT_OPTIONS;
    let filtered = sourceList;
    if (!includeDeleted) {
      filtered = filtered.filter(item => item.isDeleted !== true);
    }
    filtered.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    saveLocalPaymentOptionsCache(filtered);
    callback(filtered);
  }, (error) => {
    console.warn("Realtime payment options notice:", error);
    callback(getLocalPaymentOptionsCache());
  });
}

export async function createPaymentOption(
  optionData: Partial<PaymentOption>,
  adminUser?: any
): Promise<PaymentOption> {
  const now = new Date().toISOString();
  const cleanId = (optionData.id || `pay_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');

  const newOption: PaymentOption = {
    id: cleanId,
    name: optionData.name?.trim() || 'New Payment Method',
    shortDescription: optionData.shortDescription?.trim() || '',
    fullDescription: optionData.fullDescription?.trim() || '',
    email: optionData.email?.trim() || '',
    paymentUrl: optionData.paymentUrl?.trim() || '',
    buttonText: optionData.buttonText?.trim() || 'Make Payment',
    icon: optionData.icon || 'credit-card',
    countryOrRegion: optionData.countryOrRegion?.trim() || 'Global',
    displayOrder: typeof optionData.displayOrder === 'number' ? optionData.displayOrder : 99,
    isActive: optionData.isActive !== false,
    showOnHomepage: optionData.showOnHomepage !== false,
    showOnDonationsPage: optionData.showOnDonationsPage !== false,
    showInNav: optionData.showInNav !== false,
    showInFooter: optionData.showInFooter !== false,
    openInNewTab: optionData.openInNewTab !== false,
    instructions: optionData.instructions || '',
    isDeleted: false,
    deletedAt: null,
    deletedBy: null,
    createdAt: now,
    createdBy: adminUser?.email || 'admin',
    updatedAt: now,
    updatedBy: adminUser?.email || 'admin'
  };

  // 1. Save in local cache
  const localList = getLocalPaymentOptionsCache();
  const idx = localList.findIndex(o => o.id === newOption.id);
  if (idx >= 0) {
    localList[idx] = newOption;
  } else {
    localList.push(newOption);
  }
  saveLocalPaymentOptionsCache(localList);

  // 2. Save in Firestore
  try {
    await setDoc(doc(db, COLL_PAYMENT_METHODS, newOption.id), newOption);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_PAYMENT_METHODS}/${newOption.id}`);
  }

  // 3. Log Audit
  await logPaymentAudit(
    'Created Payment Option',
    newOption.name,
    adminUser,
    `Added new payment gateway "${newOption.name}" (${newOption.countryOrRegion}) with destination: ${newOption.paymentUrl || newOption.email || 'None'}`
  );

  return newOption;
}

export async function updatePaymentOption(
  id: string,
  updates: Partial<PaymentOption>,
  adminUser?: any,
  customLogAction?: string
): Promise<void> {
  if (!id) throw new Error("Payment Option ID is required for update.");
  const now = new Date().toISOString();
  const payload: Partial<PaymentOption> = {
    ...updates,
    updatedAt: now,
    updatedBy: adminUser?.email || 'admin'
  };

  // 1. Update in local cache
  const localList = getLocalPaymentOptionsCache();
  const idx = localList.findIndex(o => o.id === id);
  let previousName = id;
  if (idx >= 0) {
    previousName = localList[idx].name;
    localList[idx] = { ...localList[idx], ...payload };
    saveLocalPaymentOptionsCache(localList);
  }

  // 2. Update in Firestore
  try {
    const docRef = doc(db, COLL_PAYMENT_METHODS, id);
    await setDoc(docRef, payload, { merge: true });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_PAYMENT_METHODS}/${id}`);
  }

  // 3. Log Audit
  const actionName = customLogAction || `Updated Payment Option`;
  const nameToLog = updates.name || previousName;
  await logPaymentAudit(
    actionName,
    nameToLog,
    adminUser,
    `Modified configuration for payment option "${nameToLog}". Updated fields: ${Object.keys(updates).join(', ')}`
  );
}

export async function togglePaymentOptionStatus(
  id: string,
  isActive: boolean,
  adminUser?: any
): Promise<void> {
  const action = isActive ? 'Enabled Payment Option' : 'Disabled Payment Option';
  await updatePaymentOption(id, { isActive }, adminUser, action);
}

export async function deletePaymentOption(
  id: string,
  adminUser?: any,
  permanent: boolean = false
): Promise<void> {
  if (!id) throw new Error("Payment Option ID is required for deletion.");
  const localList = getLocalPaymentOptionsCache();
  const item = localList.find(o => o.id === id);
  const itemName = item?.name || id;

  if (permanent) {
    // 1. Remove from local cache
    const filtered = localList.filter(o => o.id !== id);
    saveLocalPaymentOptionsCache(filtered);

    // 2. Permanently delete from Firestore
    try {
      await deleteDoc(doc(db, COLL_PAYMENT_METHODS, id));
    } catch (error) {
      return handleFirestoreError(error, OperationType.DELETE, `${COLL_PAYMENT_METHODS}/${id}`);
    }

    // 3. Log Audit
    await logPaymentAudit(
      'Permanently Deleted Payment Option',
      itemName,
      adminUser,
      `Permanently destroyed payment option "${itemName}" [ID: ${id}] from the database.`
    );
  } else {
    // Soft deletion: mark isDeleted: true
    const now = new Date().toISOString();
    await updatePaymentOption(
      id,
      {
        isDeleted: true,
        deletedAt: now,
        deletedBy: adminUser?.email || 'admin',
        isActive: false
      },
      adminUser,
      'Deleted Payment Option (Soft Delete)'
    );
  }
}

export async function restorePaymentOption(
  id: string,
  adminUser?: any
): Promise<void> {
  if (!id) throw new Error("Payment Option ID is required to restore.");
  await updatePaymentOption(
    id,
    {
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      isActive: true
    },
    adminUser,
    'Restored Payment Option'
  );
}

export async function reorderPaymentOptions(
  orderedIds: string[],
  adminUser?: any
): Promise<void> {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return;

  const localList = getLocalPaymentOptionsCache();
  const updatedList = [...localList];

  for (let i = 0; i < orderedIds.length; i++) {
    const id = orderedIds[i];
    const newOrder = i + 1;

    // Update in memory list
    const found = updatedList.find(o => o.id === id);
    if (found) {
      found.displayOrder = newOrder;
    }

    // Update in Firestore
    try {
      await updateDoc(doc(db, COLL_PAYMENT_METHODS, id), {
        displayOrder: newOrder,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {}
  }

  updatedList.sort((a, b) => a.displayOrder - b.displayOrder);
  saveLocalPaymentOptionsCache(updatedList);

  await logPaymentAudit(
    'Reordered Payment Options',
    `${orderedIds.length} Payment Methods`,
    adminUser,
    `Updated display order hierarchy for payment gateways: ${orderedIds.join(', ')}`
  );
}

// ==========================================
// 12. LIVE CHAT & AI TRAINING SERVICES
// ==========================================
const COLL_CHAT_SESSIONS = 'chat_sessions';
const COLL_AI_TRAINING = 'ai_training_faq';

export interface ChatSession {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  createdAt: any;
  updatedAt: any;
  status: 'active' | 'unread_agent' | 'unread_user' | 'closed';
  mode: 'ai' | 'agent';
  deviceInfo?: string;
  offlineEmailSent?: boolean;
}

export interface ChatMessage {
  id?: string;
  sender: 'user' | 'agent' | 'ai';
  senderName: string;
  text: string;
  timestamp: any;
}

export interface AiBehaviorSettings {
  systemInstructions: string;
  isAiActive: boolean;
}

export interface AiTrainingFaq {
  id: string;
  question: string;
  answer: string;
  createdAt: any;
}

export async function fetchChatSessions(): Promise<ChatSession[]> {
  try {
    const q = query(collection(db, COLL_CHAT_SESSIONS), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    const sessions: ChatSession[] = [];
    snap.forEach((d) => {
      sessions.push({ id: d.id, ...d.data() } as ChatSession);
    });
    return sessions;
  } catch (error) {
    console.warn("Could not fetch chat sessions:", error);
    return [];
  }
}

export async function fetchSingleChatSession(id: string): Promise<ChatSession | null> {
  try {
    const snap = await getDoc(doc(db, COLL_CHAT_SESSIONS, id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() } as ChatSession;
  } catch (error) {
    console.warn("Could not fetch single chat session:", error);
    return null;
  }
}

export async function saveChatSession(id: string, payload: Partial<ChatSession>): Promise<void> {
  try {
    const docRef = doc(db, COLL_CHAT_SESSIONS, id);
    const existingSession = await getDoc(docRef);
    
    if (existingSession.exists()) {
      await updateDoc(docRef, {
        ...payload,
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(docRef, {
        id,
        userId: payload.userId || id,
        userName: payload.userName || 'Guest Visitor',
        userEmail: payload.userEmail || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: payload.status || 'active',
        mode: payload.mode || 'ai',
        deviceInfo: payload.deviceInfo || '',
        offlineEmailSent: !!payload.offlineEmailSent
      });
    }
  } catch (error) {
     console.error("Error saving chat session:", error);
  }
}

export async function createChatMessage(sessionId: string, sender: 'user' | 'agent' | 'ai', senderName: string, text: string): Promise<void> {
  try {
    const messagesColl = collection(db, COLL_CHAT_SESSIONS, sessionId, 'messages');
    await addDoc(messagesColl, {
      sender,
      senderName,
      text,
      timestamp: serverTimestamp()
    });
    
    // Also update parent session status view timestamps
    const parentRef = doc(db, COLL_CHAT_SESSIONS, sessionId);
    const updates: any = { updatedAt: serverTimestamp() };
    if (sender === 'user') {
      updates.status = 'unread_agent';
    } else if (sender === 'agent') {
      updates.status = 'unread_user';
    }
    await updateDoc(parentRef, updates);
  } catch (error) {
    console.error("Error creating chat message:", error);
  }
}

export async function fetchChatMessages(sessionId: string): Promise<ChatMessage[]> {
  try {
    const messagesColl = collection(db, COLL_CHAT_SESSIONS, sessionId, 'messages');
    const q = query(messagesColl, orderBy('timestamp', 'asc'));
    const snap = await getDocs(q);
    const messages: ChatMessage[] = [];
    snap.forEach((d) => {
      messages.push({ id: d.id, ...d.data() } as ChatMessage);
    });
    return messages;
  } catch (error) {
    console.warn("Could not fetch chat messages:", error);
    return [];
  }
}

export async function fetchAiSettings(): Promise<AiBehaviorSettings> {
  try {
    const ref = doc(db, COLL_SETTINGS, 'ai_behavior');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as AiBehaviorSettings;
    }
    return {
      systemInstructions: 'Address the user respectfully. Be helpful and professional. Ask for their email if they require advanced pricing setups.',
      isAiActive: true
    };
  } catch (error) {
    console.warn("Ai behavior config read warnings:", error);
    return {
      systemInstructions: 'Address the user respectfully. Be helpful and professional. Ask for their email if they require advanced pricing setups.',
      isAiActive: true
    };
  }
}

export async function saveAiSettings(settings: AiBehaviorSettings): Promise<void> {
  try {
    const ref = doc(db, COLL_SETTINGS, 'ai_behavior');
    await setDoc(ref, settings);
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `${COLL_SETTINGS}/ai_behavior`);
  }
}

export async function fetchAiKnowledgeBase(): Promise<AiTrainingFaq[]> {
  try {
    const q = query(collection(db, COLL_AI_TRAINING), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    const list: AiTrainingFaq[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...d.data() } as AiTrainingFaq);
    });
    return list;
  } catch (error) {
    console.warn("Could not fetch AI FAQ list:", error);
    return [];
  }
}

export async function saveAiKnowledgeBase(faq: Partial<AiTrainingFaq> & { question: string, answer: string }): Promise<string> {
  try {
    const targetId = faq.id || doc(collection(db, COLL_AI_TRAINING)).id;
    const ref = doc(db, COLL_AI_TRAINING, targetId);
    await setDoc(ref, {
      id: targetId,
      question: faq.question,
      answer: faq.answer,
      createdAt: faq.createdAt || Timestamp.now()
    });
    return targetId;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_AI_TRAINING);
  }
}

export async function deleteAiKnowledgeBase(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLL_AI_TRAINING, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_AI_TRAINING}/${id}`);
  }
}

// ==========================================
// 13. CERTIFICATIONS SERVICE
// ==========================================

function getDeletedIds(key: string): Set<string> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (raw) return new Set(JSON.parse(raw));
  } catch (e) {}
  return new Set();
}

function addDeletedId(key: string, id: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const set = getDeletedIds(key);
    set.add(id);
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch (e) {}
}

function removeDeletedId(key: string, id: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const set = getDeletedIds(key);
    set.delete(id);
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch (e) {}
}

export async function fetchCertifications(): Promise<Certification[]> {
  const deletedSet = getDeletedIds('deleted_certification_ids');

  // 1. Try server API backup route
  try {
    const res = await fetch('/api/certifications');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.certifications) && data.certifications.length > 0) {
        return data.certifications.filter((c: Certification) => !deletedSet.has(c.id));
      }
    }
  } catch (e) {}

  // 2. Try Firestore
  const results: Certification[] = [];
  let dbSuccess = false;
  try {
    const snap = await getDocs(collection(db, COLL_CERTIFICATIONS));
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as Certification);
    });
    dbSuccess = true;
  } catch (error: any) {
    console.warn("Notice reading certifications from Firestore:", error?.message || error);
  }

  if (dbSuccess && results.length > 0) {
    return results.filter((c) => !deletedSet.has(c.id));
  }

  return FALLBACK_CERTIFICATIONS.filter((c) => !deletedSet.has(c.id));
}

export async function saveCertification(cert: Partial<Certification> & { id?: string }): Promise<string> {
  const targetId = cert.id || cert.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || doc(collection(db, COLL_CERTIFICATIONS)).id;
  removeDeletedId('deleted_certification_ids', targetId);

  const randomHash = cert.securityHash || Math.random().toString(16).substring(2, 14) + Math.random().toString(16).substring(2, 14);
  const payload: Certification = {
    id: targetId,
    title: cert.title || 'New Certification',
    issuer: cert.issuer || 'Custom',
    date: cert.date || new Date().toLocaleString('default', { month: 'long', year: 'numeric' }),
    credentialId: cert.credentialId || 'CRED-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
    description: cert.description || '',
    skills: cert.skills || [],
    verificationUrl: cert.verificationUrl || '#',
    featured: !!cert.featured,
    securityHash: randomHash
  };

  // 1. Firestore
  try {
    await setDoc(doc(db, COLL_CERTIFICATIONS, targetId), payload);
  } catch (error) {
    console.warn("Error saving certification to Firestore:", error);
  }

  // 2. Backup REST API
  try {
    await fetch('/api/certifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {}

  return targetId;
}

export async function deleteCertification(id: string): Promise<void> {
  addDeletedId('deleted_certification_ids', id);

  // 1. Firestore
  try {
    await deleteDoc(doc(db, COLL_CERTIFICATIONS, id));
  } catch (error) {
    console.warn("Error deleting certification from Firestore:", error);
  }

  // 2. Backup REST API
  try {
    await fetch(`/api/certifications/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  } catch (e) {}
}

export const DEFAULT_CONTACT_HUBS: ContactHub[] = [
  {
    id: 'hub_tonygists_media_tech_hub',
    initials: 'TG',
    title: 'TonyGists Media',
    subtitle: 'TECH HUB INTEGRATION',
    description: "Nigeria's tier-one digital technology hub. We build premium, localized CBT examination complexes, report portals, websites, and deliver professional technology solutions.",
    phone: '+234 705 801 6223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  },
  {
    id: 'hub_tonygists_group',
    initials: 'TG',
    title: 'TonyGists Group',
    subtitle: "BUILDING AFRICA'S DIGITAL FUTURE",
    description: "TonyGists Group is a diversified technology and digital services company specializing in software engineering, CBT systems, school management solutions, digital publishing, website development, mobile applications, cloud infrastructure, branding, and technology systems. We deliver innovative solutions that help organizations operate smarter, faster, and more efficiently. Core Services: • CBT Exam Solutions • Educational Portals • Software Development • Web & Mobile Systems • Digital Publishing",
    phone: '+234 705 801 6223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  },
  {
    id: 'hub_tonygists_media_digital',
    initials: 'TG',
    title: 'TonyGists Media',
    subtitle: 'INFORM. INSPIRE. INNOVATE.',
    description: "TonyGists Media is a digital media and technology platform delivering news, technology updates, business insights, educational content, and digital services. We connect audiences with valuable information while promoting innovation and digital transformation across Africa.",
    phone: '07058016223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  },
  {
    id: 'hub_tonygists_tech_hub',
    initials: 'TG',
    title: 'TonyGists Tech Hub',
    subtitle: "NIGERIA'S DIGITAL INNOVATION CENTER",
    description: "TonyGists Tech Hub is a leading technology center dedicated to software development, artificial intelligence, cybersecurity, web applications, mobile app solutions, digital training, and business automation. Our mission is to equip individuals and organizations with cutting-edge digital tools and skills.",
    phone: '07058016223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  },
  {
    id: 'hub_tonygists_smart_test_hub',
    initials: 'TG',
    title: 'TonyGists Smart Test Hub',
    subtitle: 'REVOLUTIONIZING COMPUTER-BASED TESTING',
    description: "TonyGists Smart Test Hub provides advanced CBT examination platforms for schools, colleges, tutorial centers, and organizations. Our system includes online examinations, automatic grading, attendance management, student portals, transcript generation, identity card registration, and real-time examination monitoring.",
    phone: '07058016223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  },
  {
    id: 'hub_tonygists_technologies',
    initials: 'TG',
    title: 'TonyGists Technologies',
    subtitle: 'SMART SOLUTIONS. REAL RESULTS.',
    description: "TonyGists Technologies is a premier digital innovation company providing software development, website design, mobile applications, CBT examination systems, school management platforms, cloud solutions, and enterprise technology services. We empower businesses, schools, and organizations with reliable software systems.",
    phone: '07058016223',
    email: 'tonygists@gmail.com',
    facebookUrl: 'https://facebook.com/tonygists',
    twitterUrl: 'https://x.com/tonygists',
    linkedinUrl: 'https://linkedin.com/company/tonygists',
    youtubeUrl: 'https://youtube.com/@tonygists',
    instagramUrl: 'https://instagram.com/tonygists',
    whatsappUrl: 'https://wa.me/2347058016223',
    websiteUrl: 'https://www.tonygists.name.ng'
  }
];

export async function fetchContactHubs(): Promise<ContactHub[]> {
  try {
    const q = query(collection(db, COLL_CONTACT_HUBS));
    const snap = await getDocs(q);
    const results: ContactHub[] = [];
    snap.forEach((d) => {
      results.push(d.data() as ContactHub);
    });

    if (results.length === 0) {
      for (const hub of DEFAULT_CONTACT_HUBS) {
        try {
          await setDoc(doc(db, COLL_CONTACT_HUBS, hub.id), hub);
        } catch (e) {}
      }
      return [...DEFAULT_CONTACT_HUBS];
    }
    return results;
  } catch (error: any) {
    console.warn("Notice reading contact hubs (serving default hubs):", error?.message || error);
    return [...DEFAULT_CONTACT_HUBS];
  }
}

export async function seedDefaultContactHubs(): Promise<ContactHub[]> {
  for (const hub of DEFAULT_CONTACT_HUBS) {
    try {
      await setDoc(doc(db, COLL_CONTACT_HUBS, hub.id), hub);
    } catch (e) {
      console.warn("Error seeding brand card:", hub.id, e);
    }
  }
  return [...DEFAULT_CONTACT_HUBS];
}

export async function saveContactHub(hub: Partial<ContactHub> & { id?: string }): Promise<string> {
  try {
    const targetId = hub.id || 'hub_' + Math.random().toString(36).substring(2, 10);
    const ref = doc(db, COLL_CONTACT_HUBS, targetId);
    const payload: ContactHub = {
      id: targetId,
      initials: hub.initials || 'TG',
      title: hub.title || 'Branch Hub',
      subtitle: hub.subtitle || '',
      description: hub.description || '',
      phone: hub.phone || '',
      email: hub.email || '',
      facebookUrl: hub.facebookUrl || '',
      twitterUrl: hub.twitterUrl || '',
      linkedinUrl: hub.linkedinUrl || '',
      youtubeUrl: hub.youtubeUrl || '',
      instagramUrl: hub.instagramUrl || '',
      whatsappUrl: hub.whatsappUrl || '',
      tiktokUrl: hub.tiktokUrl || '',
      telegramUrl: hub.telegramUrl || '',
      threadsUrl: hub.threadsUrl || '',
      githubUrl: hub.githubUrl || '',
      discordUrl: hub.discordUrl || '',
      websiteUrl: hub.websiteUrl || '',
      customSocialLinks: hub.customSocialLinks || [],
      socialLinks: hub.socialLinks || {}
    };
    await setDoc(ref, payload);
    return targetId;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_CONTACT_HUBS);
  }
}

export async function deleteContactHub(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLL_CONTACT_HUBS, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_CONTACT_HUBS}/${id}`);
  }
}

export function subscribeToContactHubs(callback: (hubs: ContactHub[]) => void): () => void {
  const q = query(collection(db, COLL_CONTACT_HUBS));
  return onSnapshot(q, (snap) => {
    const list: ContactHub[] = [];
    snap.forEach((d) => list.push(d.data() as ContactHub));
    callback(list.length > 0 ? list : DEFAULT_CONTACT_HUBS);
  }, (err) => {
    console.warn("subscribeToContactHubs error:", err);
    callback(DEFAULT_CONTACT_HUBS);
  });
}

export async function fetchTestimonials(): Promise<Testimonial[]> {
  const defaults: Testimonial[] = [
    {
      id: 'testi_1',
      quote: "TonyGists Media designed first-class exam portals and integrated highly robust digital tools for our CBT complexes in Kaduna. Their tech stack runs smoothly with zero downtime.",
      authorName: "Abubakar Bello",
      name: "Abubakar Bello",
      content: "TonyGists Media designed first-class exam portals and integrated highly robust digital tools for our CBT complexes in Kaduna. Their tech stack runs smoothly with zero downtime.",
      role: "Principal Consultant",
      company: "ExamPro CBT Solutions",
      rating: 5,
      featured: true,
      createdAt: new Date('2026-03-10T12:00:00Z').toISOString()
    },
    {
      id: 'testi_2',
      quote: "Nigeria's finest digital technology hub! Elegant websites, highly performing news feeds, and professional backend integration that scaled our reach immensely.",
      authorName: "Chinedu Okafor",
      name: "Chinedu Okafor",
      content: "Nigeria's finest digital technology hub! Elegant websites, highly performing news feeds, and professional backend integration that scaled our reach immensely.",
      role: "Chief Editor",
      company: "TechWest Africa",
      rating: 5,
      featured: true,
      createdAt: new Date('2026-04-15T12:00:00Z').toISOString()
    },
    {
      id: 'testi_3',
      quote: "The custom student database and report portal built by TonyGists transformed our administration. They are highly responsive, professional, and deliver perfect products.",
      authorName: "Dr. Adebayo Alabi",
      name: "Dr. Adebayo Alabi",
      content: "The custom student database and report portal built by TonyGists transformed our administration. They are highly responsive, professional, and deliver perfect products.",
      role: "Director",
      company: "Alabi Education Group",
      rating: 5,
      featured: true,
      createdAt: new Date('2026-05-20T12:00:00Z').toISOString()
    }
  ];

  try {
    const q = query(collection(db, COLL_TESTIMONIALS));
    const snap = await getDocs(q);
    const results: Testimonial[] = [];
    snap.forEach((d) => {
      const data = d.data();
      const author = data.authorName || data.name || 'Anonymous Client';
      const msg = data.quote || data.content || '';
      results.push({
        id: d.id,
        ...data,
        authorName: author,
        name: author,
        quote: msg,
        content: msg
      } as unknown as Testimonial);
    });

    if (results.length === 0) {
      for (const t of defaults) {
        try {
          await setDoc(doc(db, COLL_TESTIMONIALS, t.id), t);
        } catch (e) {}
        results.push(t);
      }
    }
    
    // Sort descending by date
    results.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });
    
    return results;
  } catch (error: any) {
    console.warn("Notice reading testimonials (serving default testimonials):", error?.message || error);
    return defaults;
  }
}

export async function saveTestimonial(testimonial: Partial<Testimonial> & { id?: string }): Promise<string> {
  try {
    const targetId = testimonial.id || 'testi_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const ref = doc(db, COLL_TESTIMONIALS, targetId);
    const author = testimonial.authorName || testimonial.name || 'Anonymous Client';
    const msg = testimonial.quote || testimonial.content || '';
    const payload: Testimonial = {
      id: targetId,
      quote: msg,
      content: msg,
      authorName: author,
      name: author,
      role: testimonial.role || 'Partner',
      company: testimonial.company || 'Tech Organization',
      rating: Number(testimonial.rating) || 5,
      avatarUrl: testimonial.avatarUrl || '',
      featured: testimonial.featured === undefined ? true : Boolean(testimonial.featured),
      createdAt: testimonial.createdAt || new Date().toISOString()
    };
    await setDoc(ref, payload);
    return targetId;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_TESTIMONIALS);
  }
}

export async function deleteTestimonial(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLL_TESTIMONIALS, id));
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_TESTIMONIALS}/${id}`);
  }
}

export function subscribeToTestimonials(callback: (testimonials: Testimonial[]) => void): () => void {
  const q = query(collection(db, COLL_TESTIMONIALS));
  return onSnapshot(q, (snap) => {
    const results: Testimonial[] = [];
    snap.forEach((d) => {
      const data = d.data();
      const author = data.authorName || data.name || 'Anonymous Client';
      const msg = data.quote || data.content || '';
      results.push({
        id: d.id,
        ...data,
        authorName: author,
        name: author,
        quote: msg,
        content: msg
      } as unknown as Testimonial);
    });
    results.sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return tb - ta;
    });
    callback(results);
  }, (err) => {
    console.warn("subscribeToTestimonials error:", err);
  });
}

// ==========================================
// 14. DOWNLOAD SYSTEMS SERVICE
// ==========================================

const DEFAULT_DOWNLOAD_ITEMS: DownloadItem[] = [
  {
    id: 'dl_cbt_simulator',
    title: "TonyGists WAEC CBT Exam Simulator Setup (Pro)",
    description: "Full standalone testing suite configured with offline WAEC/NECO program banks. Ideal for proprietorship nodes, practice centers, and academic tutors.",
    downloadUrl: "https://www.tonygists.name.ng/downloads/cbt-simulator-setup.exe",
    category: "CBT Programs",
    fileSize: "48.2 MB",
    downloadsCount: 1420,
    featured: true,
    createdAt: new Date('2026-06-01T08:00:00Z').toISOString()
  },
  {
    id: 'dl_fintech_api',
    title: "Naira Airtime & Pin Top-up Integration Handbook",
    description: "Developer API integration guide explaining JSON webhook models, security hashes, and instant callback setup parameters for automated top-up scripts.",
    downloadUrl: "https://www.tonygists.name.ng/downloads/tonygists-api-handbook.pdf",
    category: "Fintech Guides",
    fileSize: "2.4 MB",
    downloadsCount: 841,
    featured: true,
    createdAt: new Date('2026-06-05T10:30:00Z').toISOString()
  },
  {
    id: 'dl_waec_syllabus',
    title: "2026 Practical Programming Structure Syllabus",
    description: "Official WAEC Computer Studies syllabus mapped meticulously with step-by-step algorithms, database schemas, and pseudo-code structures.",
    downloadUrl: "https://www.tonygists.name.ng/downloads/waec-programming-syllabus.pdf",
    category: "Academic Syllabi",
    fileSize: "1.8 MB",
    downloadsCount: 955,
    featured: false,
    createdAt: new Date('2026-06-10T14:15:00Z').toISOString()
  },
  {
    id: 'dl_location_tracker',
    title: "TonyGists Location Tracker",
    description: "ETA (Estimated Time of Arrival)\n\nSpeed Monitor",
    downloadUrl: "https://apkpure.com/p/com.tonygistsname.tonygiststracker",
    category: "Standalone Apps",
    fileSize: "20 MB",
    downloadsCount: 120,
    featured: true,
    createdAt: new Date('2026-07-01T09:00:00Z').toISOString(),
    appId: 'app_tracker',
    packageName: 'com.tonygists.tracker'
  }
];

function getLocalDownloads(): DownloadItem[] {
  try {
    const raw = localStorage.getItem('tonygists_local_downloads');
    if (raw) {
      return JSON.parse(raw) as DownloadItem[];
    }
  } catch (e) {
    console.warn("Failed to read local downloads:", e);
  }
  return [];
}

function saveLocalDownload(item: DownloadItem): void {
  try {
    const current = getLocalDownloads();
    const index = current.findIndex(c => c.id === item.id || c.title.trim().toLowerCase() === item.title.trim().toLowerCase());
    if (index !== -1) {
      current[index] = item;
    } else {
      current.push(item);
    }
    localStorage.setItem('tonygists_local_downloads', JSON.stringify(current));
  } catch (e) {
    console.warn("Failed to write local download:", e);
  }
}

export async function fetchDownloads(): Promise<DownloadItem[]> {
  const results: DownloadItem[] = [];
  let dbSuccess = false;

  // 1. Try fetching from Firestore
  try {
    const snap = await getDocs(query(collection(db, COLL_DOWNLOADS), orderBy('createdAt', 'desc')));
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as DownloadItem);
    });
    dbSuccess = true;
  } catch (error: any) {
    console.warn("Notice reading downloads from Firestore (using fallback):", error?.message || error);
  }

  // 2. Seed defaults to DB if database is empty and read was successful
  if (dbSuccess && results.length === 0) {
    for (const item of DEFAULT_DOWNLOAD_ITEMS) {
      try {
        await setDoc(doc(db, COLL_DOWNLOADS, item.id), item);
        results.push(item);
      } catch (e) {
        console.warn(`Failed to seed default item ${item.id}:`, e);
      }
    }
  }

  // 3. Get any downloads stored in LocalStorage (added by admin while database was offline/out of quota)
  const localItems = getLocalDownloads();

  // 4. Combine all sources
  // If Firestore read was successful and returned items, we rely on the database.
  // Otherwise, we use DEFAULT_DOWNLOAD_ITEMS as a safe fallback.
  const allItems = (dbSuccess && results.length > 0)
    ? [...localItems, ...results]
    : [...DEFAULT_DOWNLOAD_ITEMS, ...localItems];

  // 5. Deduplicate items by ID and by normalized Title (case-insensitive) to prevent repeats
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const uniqueResults: DownloadItem[] = [];

  for (const item of allItems) {
    const normalizedId = item.id;
    const normalizedTitle = (item.title || '').trim().toLowerCase();
    
    if (!seenIds.has(normalizedId) && !seenTitles.has(normalizedTitle)) {
      seenIds.add(normalizedId);
      seenTitles.add(normalizedTitle);
      uniqueResults.push(item);
    }
  }

  // 6. Sort descending by createdAt
  uniqueResults.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime() || 0;
    const tb = new Date(b.createdAt).getTime() || 0;
    return tb - ta;
  });

  return uniqueResults;
}

export function subscribeToDownloads(callback: (downloads: DownloadItem[]) => void): () => void {
  const q = query(collection(db, COLL_DOWNLOADS), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    const results: DownloadItem[] = [];
    snap.forEach((d) => {
      results.push({ id: d.id, ...d.data() } as DownloadItem);
    });

    const localItems = getLocalDownloads();
    const allItems = results.length > 0
      ? [...localItems, ...results]
      : [...DEFAULT_DOWNLOAD_ITEMS, ...localItems];

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const uniqueResults: DownloadItem[] = [];

    for (const item of allItems) {
      const normalizedId = item.id;
      const normalizedTitle = (item.title || '').trim().toLowerCase();
      
      if (!seenIds.has(normalizedId) && !seenTitles.has(normalizedTitle)) {
        seenIds.add(normalizedId);
        seenTitles.add(normalizedTitle);
        uniqueResults.push(item);
      }
    }

    uniqueResults.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });

    callback(uniqueResults);
  }, (error) => {
    console.warn("Realtime downloads read warning:", error);
    fetchDownloads().then(callback).catch(() => callback(DEFAULT_DOWNLOAD_ITEMS));
  });
}

export async function saveDownload(item: Partial<DownloadItem> & { id?: string }): Promise<string> {
  const normalizedTitle = (item.title || '').trim().toLowerCase();
  
  let existingId: string | null = null;
  let existingCount = 0;
  
  // A. Check default downloads
  for (const d of DEFAULT_DOWNLOAD_ITEMS) {
    if (d.title.trim().toLowerCase() === normalizedTitle) {
      existingId = d.id;
      existingCount = d.downloadsCount || 0;
    }
  }
  
  // B. Check local storage
  for (const d of getLocalDownloads()) {
    if (d.title.trim().toLowerCase() === normalizedTitle) {
      existingId = d.id;
      existingCount = d.downloadsCount || 0;
    }
  }

  // C. Try checking Firestore for existing
  try {
    const snap = await getDocs(collection(db, COLL_DOWNLOADS));
    snap.forEach((doc) => {
      const data = doc.data();
      const docTitle = (data.title || '').trim().toLowerCase();
      if (docTitle === normalizedTitle) {
        existingId = doc.id;
        existingCount = data.downloadsCount || 0;
      }
    });
  } catch (e) {
    console.warn("Firestore collection fetch failed during saveDownload duplicate check, relying on local duplicates check:", e);
  }

  // D. Create or reuse ID
  const targetId = item.id || existingId || 'dl_' + Math.random().toString(36).substring(2, 10);
  
  const payload: DownloadItem = {
    id: targetId,
    title: item.title || 'Untitled Download Resource',
    description: item.description || '',
    downloadUrl: item.downloadUrl || '',
    category: item.category || 'General',
    fileSize: item.fileSize || 'Unknown size',
    downloadsCount: item.downloadsCount !== undefined ? item.downloadsCount : (existingId ? existingCount : 0),
    featured: item.featured === undefined ? true : item.featured,
    createdAt: item.createdAt || new Date().toISOString()
  };

  // E. Always write locally to ensure persistence even when Firestore quota is exceeded
  saveLocalDownload(payload);

  // F. Try writing to Firestore, propagate any error so the Admin UI handles it properly
  try {
    const ref = doc(db, COLL_DOWNLOADS, targetId);
    await setDoc(ref, payload);
  } catch (error: any) {
    console.error("Firestore saveDownload failed:", error?.message || error);
    throw error;
  }

  return targetId;
}

export async function deleteDownload(id: string): Promise<void> {
  // A. Delete from local storage
  try {
    const current = getLocalDownloads();
    const filtered = current.filter(c => c.id !== id);
    localStorage.setItem('tonygists_local_downloads', JSON.stringify(filtered));
  } catch (e) {
    console.warn("Failed to delete from local storage:", e);
  }

  // B. Try deleting from Firestore
  try {
    await deleteDoc(doc(db, COLL_DOWNLOADS, id));
  } catch (error) {
    console.error("Firestore deleteDownload failed:", error);
    throw error;
  }
}

export async function incrementDownloadCount(id: string): Promise<void> {
  // A. Increment in local storage
  try {
    const current = getLocalDownloads();
    const index = current.findIndex(c => c.id === id);
    if (index !== -1) {
      current[index].downloadsCount = (current[index].downloadsCount || 0) + 1;
      localStorage.setItem('tonygists_local_downloads', JSON.stringify(current));
    }
  } catch (e) {
    console.warn("Failed to increment count locally:", e);
  }

  // B. Try incrementing in Firestore
  try {
    const ref = doc(db, COLL_DOWNLOADS, id);
    await updateDoc(ref, {
      downloadsCount: increment(1)
    });
  } catch (error) {
    console.warn("Could not increment download stats in Firestore:", error);
  }
}



// ============================================================================
// ADVERTISEMENT BOOKINGS ENGINE
// ============================================================================

const SAMPLE_ADVERT_BOOKINGS: AdvertisementBooking[] = [
  {
    id: 'adv_sample_1',
    bookingId: 'TGT-ADV-2026-000001',
    advertiserName: 'Access Bank Plc',
    email: 'marketing@accessbankplc.com',
    phone: '08023456789',
    whatsapp: '08023456789',
    businessName: 'Access Corporate Banking Group',
    website: 'https://www.accessbankplc.com',
    advertTitle: 'W-Initiative Entrepreneurship Grant 2026',
    advertCategory: 'Business',
    advertDescription: 'Promoting our annual non-repayable corporate grant for emerging female technology innovators across Nigeria and West Africa.',
    targetAudience: 'Entrepreneurs, Tech Startups, Graduates, SMEs',
    startDate: '2026-07-15',
    endDate: '2026-08-15',
    placements: ['Homepage Banner', 'Blog Post Inline Advert', 'Email Newsletter Advert'],
    package: 'Premium Package',
    price: 250000,
    paymentMethod: 'Paystack',
    paymentReference: 'TGT_ADV_PAY_991823',
    paymentStatus: 'Paid',
    approvalStatus: 'Running',
    specialInstructions: 'Please ensure high-contrast display on mobile viewports.',
    uploadedMedia: [
      { name: 'Access_Grant_Banner_1200x600.png', size: 1850000, type: 'image/png', url: '#' },
      { name: 'Grant_Prospectus_2026.pdf', size: 3400000, type: 'application/pdf', url: '#' }
    ],
    createdAt: '2026-06-25T10:00:00Z',
    updatedAt: '2026-07-01T12:00:00Z',
    statusHistory: [
      { status: 'Pending', timestamp: '2026-06-25T10:00:00Z', note: 'Advertisement booking submitted.' },
      { status: 'Approved', timestamp: '2026-06-26T14:30:00Z', note: 'Verified corporate brand guidelines. Approved for schedule.' },
      { status: 'Running', timestamp: '2026-07-01T08:00:00Z', note: 'Banner active on homepage and newsletter rotation.' }
    ]
  },
  {
    id: 'adv_sample_2',
    bookingId: 'TGT-ADV-2026-000002',
    advertiserName: 'Covenant University Tech Hub',
    email: 'events@covenanttechhub.edu.ng',
    phone: '08130009988',
    whatsapp: '08130009988',
    businessName: 'Hebron Innovation Lab',
    website: 'https://covenantuniversity.edu.ng',
    advertTitle: 'National AI & Robotics Hackathon 2026',
    advertCategory: 'Technology',
    advertDescription: 'Call for entries for the biggest university coding and hardware engineering hackathon in Lagos with over ₦10M prize pool.',
    targetAudience: 'University Students, Developers, Engineers',
    startDate: '2026-07-20',
    endDate: '2026-07-30',
    placements: ['Blog Sidebar', 'Pop-up Advert', 'Social Media Promotion'],
    package: 'Standard Package',
    price: 120000,
    paymentMethod: 'Bank Transfer',
    paymentReference: 'GTB_TRF_8841029',
    paymentStatus: 'Paid',
    approvalStatus: 'Approved',
    specialInstructions: 'Display flyer prominently during tech category reads.',
    uploadedMedia: [
      { name: 'Hackathon_Flyer_HighRes.jpg', size: 2100000, type: 'image/jpeg', url: '#' }
    ],
    createdAt: '2026-06-28T15:20:00Z',
    updatedAt: '2026-06-29T09:10:00Z',
    statusHistory: [
      { status: 'Pending', timestamp: '2026-06-28T15:20:00Z', note: 'Advertisement booking submitted.' },
      { status: 'Approved', timestamp: '2026-06-29T09:10:00Z', note: 'Payment slip verified. Approved.' }
    ]
  }
];

export async function saveAdvertisementBooking(booking: AdvertisementBooking): Promise<AdvertisementBooking> {
  try {
    const raw = localStorage.getItem('tonygists_advert_bookings');
    const existing: AdvertisementBooking[] = raw ? JSON.parse(raw) : [];
    const idx = existing.findIndex(b => b.id === booking.id || b.bookingId === booking.bookingId);
    if (idx >= 0) {
      existing[idx] = booking;
    } else {
      existing.unshift(booking);
    }
    localStorage.setItem('tonygists_advert_bookings', JSON.stringify(existing));
  } catch (e) {}

  try {
    await setDoc(doc(db, COLL_ADVERT_BOOKINGS, booking.id), booking);
  } catch (err: any) {
    console.warn("Notice saving advert booking to cloud (saved locally):", err?.message || err);
  }
  return booking;
}

export async function getLocalOrCloudAdvertBookings(): Promise<AdvertisementBooking[]> {
  const map = new Map<string, AdvertisementBooking>();

  SAMPLE_ADVERT_BOOKINGS.forEach(b => map.set(b.bookingId.toLowerCase(), b));

  try {
    const raw = localStorage.getItem('tonygists_advert_bookings');
    if (raw) {
      const parsed: AdvertisementBooking[] = JSON.parse(raw);
      parsed.forEach(b => map.set(b.bookingId.toLowerCase(), b));
    }
  } catch (e) {}

  try {
    const q = query(collection(db, COLL_ADVERT_BOOKINGS), orderBy('createdAt', 'desc'));
    const snap = await safeGetDocs(q, 15000);
    if (snap) {
      snap.forEach((d: any) => {
        const item = { id: d.id, ...d.data() } as AdvertisementBooking;
        if (item.bookingId) map.set(item.bookingId.toLowerCase(), item);
      });
    }
  } catch (e) {}

  return Array.from(map.values());
}

export async function deleteAdvertisementBooking(idOrBookingId: string): Promise<boolean> {
  try {
    const raw = localStorage.getItem('tonygists_advert_bookings');
    if (raw) {
      const parsed: AdvertisementBooking[] = JSON.parse(raw);
      const filtered = parsed.filter(b => b.id !== idOrBookingId && b.bookingId !== idOrBookingId);
      localStorage.setItem('tonygists_advert_bookings', JSON.stringify(filtered));
    }
  } catch (e) {}

  try {
    await deleteDoc(doc(db, COLL_ADVERT_BOOKINGS, idOrBookingId));
  } catch (e) {}
  return true;
}

// ==========================================
// 19. UNIFIED INFORMATION HUB PAGES
// ==========================================

export const DEFAULT_INFO_PAGES: InfoPage[] = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    category: 'Legal & Privacy Compliance',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>At <strong>TonyGists Media &amp; Tech Hub</strong> (accessible at <a href="https://www.tonygists.name.ng" class="text-rose-600 font-semibold underline">https://www.tonygists.name.ng</a>), protecting visitor and user privacy is a foundational commitment. This Privacy Policy describes what data we collect, how it is processed across our editorial publication, authentication flows, newsletter subscriptions, forms, and tools, and how visitors may manage or opt out of cookies and advertising preferences under applicable standards including GDPR, CCPA, and the Nigeria Data Protection Act (NDPA).</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Information We Collect</h3>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>User Accounts &amp; Authentication:</strong> If you sign in with Google OAuth or Firebase Authentication, we process your display name, email address, and profile avatar solely to manage account sessions, saved exam practice records, tool access, and comment moderation.</li>
    <li><strong>Forms, Support Inquiries &amp; Newsletters:</strong> When you subscribe to updates or submit contact/form entries, we store your submitted email address, name, and message contents to respond to inquiries or deliver requested newsletters. Every newsletter communication provides an unsubscribe link.</li>
    <li><strong>Technical &amp; Server Logs:</strong> Standard edge and hosting logs record IP address snippets, browser user-agent strings, requested paths, and timestamps for security monitoring, abuse prevention, and aggregate reliability diagnostics.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Cookies, Analytics &amp; Google AdSense Disclosure</h3>
  <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-300">
    <p class="font-semibold mb-2">Advertising Cookies &amp; Visitor Opt-Out Rights:</p>
    <ul class="list-disc pl-5 space-y-1.5 text-xs">
      <li>Once Google AdSense is enabled on TonyGists Media &amp; Tech Hub, third-party vendors, including Google, may use cookies (such as advertising and DART-equivalent cookies) to serve advertisements based on a visitor’s prior visits to this website or other websites on the Internet.</li>
      <li>Visitors may opt out of personalized advertising at any time by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" class="underline font-bold text-rose-600 dark:text-rose-400">Google Ads Settings</a>.</li>
      <li>Visitors can also manage third-party advertising cookies through the Digital Advertising Alliance at <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" class="underline font-bold text-rose-600 dark:text-rose-400">AboutAds.info Choices</a> or disable cookies inside browser privacy preferences.</li>
    </ul>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. How We Use Information</h3>
  <ul class="list-disc pl-5 space-y-1.5">
    <li>Operating interactive utilities (Smart Test Hub, web tools, forms, and software download directories).</li>
    <li>Moderating article comments to prevent spam and abuse.</li>
    <li>Answering support tickets, correction requests, and editorial inquiries sent to <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a>.</li>
    <li>Measuring site performance and defending against invalid or automated traffic.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">4. Data Retention, No Sale &amp; User Rights</h3>
  <p><strong>TonyGists does not sell or rent visitor personal information.</strong> Under GDPR, CCPA, and NDPA principles, you may request access to, correction of, or deletion of personal data associated with your account or newsletter subscription by writing to <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a>.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">5. Children’s Privacy</h3>
  <p>TonyGists does not knowingly collect personal data from children under 13. Parents or guardians requesting removal of inadvertently submitted information may contact <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a>.</p>
</div>
`
  },
  {
    id: 'adsense-policy',
    title: 'Advertising & AdSense Disclosure',
    category: 'Publisher Standards',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> (<a href="https://www.tonygists.name.ng" class="text-rose-600 font-semibold underline">https://www.tonygists.name.ng</a>) is structured to adhere to <strong>Google Publisher Policies</strong> and transparent digital publishing standards.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Editorial Independence</h3>
  <p>Editorial guides, software evaluations, and educational resources are authored independently from commercial sponsorships. When advertising is displayed after publisher approval, ad modules are separated clearly from editorial copy and labeled unambiguously.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Interest-Based Advertising &amp; Opt-Out</h3>
  <p>Third-party ad networks (including Google AdSense when active) may use cookies to serve relevant ads. Readers can review and control personalized ads via <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" class="text-rose-600 font-semibold underline">Google Ads Settings</a> or <a href="https://optout.aboutads.info" target="_blank" rel="noopener noreferrer" class="text-rose-600 font-semibold underline">AboutAds Opt-Out</a>.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. Invalid Traffic &amp; Clean UX Commitment</h3>
  <ul class="list-disc pl-5 space-y-1.5">
    <li>We prohibit pop-under scripts, forced clicks, misleading buttons, or deceptive layouts.</li>
    <li>We never incentivize users or team members to click advertisements.</li>
  </ul>
</div>
`
  },
  {
    id: 'about',
    title: 'About Us',
    category: 'About the Publisher',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> (<a href="https://www.tonygists.name.ng" class="text-rose-600 font-semibold underline">www.tonygists.name.ng</a>) is an independent Nigerian technology publication, software studio, and digital learning portal founded and edited by <strong>Tony Odijie</strong> in Lagos, Nigeria.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Our Publishing Focus</h3>
  <p>We publish clear, practical tutorials and original analysis across eight core areas: Technology and Innovation, Artificial Intelligence, Software Development, Cybersecurity, Mobile Applications, Digital Skills and Tutorials, Nigerian Technology and Business, and Education and Digital Learning.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">What We Build &amp; Maintain</h3>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">Educational &amp; CBT Platforms</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Computer-Based Testing suites (Smart Test Hub), school portals, and student study utilities designed for real Nigerian classroom and mobile network conditions.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">Practical Tech Guides &amp; Apps</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Original technical documentation, web engineering insights, Android productivity tools, and transparent compliance notices.</p>
    </div>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Founder &amp; Editor-in-Chief</h3>
  <p><strong>Tony Odijie</strong> studied Industrial Chemistry at the University of Benin (UNIBEN) before building a multidisciplinary career in web development, Android applications, cloud hosting, networking, and educational technology. Read his full biography and authored publications at <a href="/author/tony-odijie" class="text-rose-600 font-semibold underline">/author/tony-odijie</a>.</p>
</div>
`
  },
  {
    id: 'contact',
    title: 'Contact Us',
    category: 'Contact & Support',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>We welcome reader questions, editorial correction requests, software support inquiries, privacy requests, and partnership messages.</p>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
    <div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm">Location &amp; Editorial Desk</h4>
      <p class="text-xs text-slate-600 dark:text-slate-300">TonyGists Media &amp; Tech Hub<br />Lagos, Nigeria<br />Website: https://www.tonygists.name.ng</p>
    </div>
    <div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm">Support Hours</h4>
      <p class="text-xs text-slate-600 dark:text-slate-300">Monday &ndash; Friday: 9:00 AM &ndash; 5:00 PM (WAT / UTC+1)<br />Email responses are handled in the order received.</p>
    </div>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Direct Contact Channels</h3>
  <ul class="list-disc pl-5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
    <li><strong>Primary Editorial, Privacy &amp; Support Email:</strong> <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a></li>
    <li><strong>Media Inquiries:</strong> <a href="mailto:tonygiststv@gmail.com" class="text-rose-600 underline font-semibold">tonygiststv@gmail.com</a></li>
    <li><strong>WhatsApp Support:</strong> <a href="https://wa.me/2347058016223" target="_blank" rel="noopener noreferrer" class="text-rose-600 underline font-semibold">+234 705 801 6223</a></li>
  </ul>
</div>
`
  },
  {
    id: 'terms',
    title: 'Terms and Conditions',
    category: 'Legal & Service Agreement',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>Welcome to <strong>TonyGists Media &amp; Tech Hub</strong> (<a href="https://www.tonygists.name.ng" class="text-rose-600 font-semibold underline">https://www.tonygists.name.ng</a>). By reading our publications or using our web utilities, forms, test portals, and software directories, you agree to these Terms and Conditions.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Acceptable Use &amp; Intellectual Property</h3>
  <p>Original articles, guides, source code, and tools published on TonyGists belong to TonyGists Media &amp; Tech Hub unless credited otherwise. You may read, share links, and quote brief excerpts with proper attribution, but you may not republish full articles wholesale or scrape site databases.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. User Comments &amp; Submissions</h3>
  <p>Submitted comments and forms must remain respectful and lawful. We moderate and remove promotional spam, abusive language, or harmful links.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. Disclaimer &amp; Limitation of Liability</h3>
  <p>Content and software utilities are provided "as is" for informational and operational convenience. While we review technical steps carefully, TonyGists is not liable for indirect losses arising from third-party network outages or external tool changes.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">4. Governing Law</h3>
  <p>These Terms are governed by the laws of the <strong>Federal Republic of Nigeria</strong>.</p>
</div>
`
  },
  {
    id: 'editorial',
    title: 'Editorial Policy',
    category: 'Journalistic Standards',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> publishes original, practically tested tutorials, software architecture guides, cybersecurity primers, and Nigerian technology coverage grounded in accuracy and usefulness.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. How Articles Are Researched &amp; Reviewed</h3>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>Verification Against Official Sources:</strong> Technical guides reference official documentation (such as Cloudflare, Google Search Central, OWASP, NIST, NITDA, NDPC, and MDN) rather than unverified claims.</li>
    <li><strong>No Fabricated Statistics or Claims:</strong> We do not invent user counts, fake testimonials, or unverified metrics.</li>
    <li><strong>Human Editorial Review:</strong> Every article carries a named author byline, publication date, and clear update history. Where digital drafting tools assist structuring, human editors verify every technical explanation before publication.</li>
    <li><strong>No Clickbait or Off-Topic Scraping:</strong> We focus strictly on our eight core editorial categories and reject misleading headlines or copied tabloid stories.</li>
  </ul>
</div>
`
  },
  {
    id: 'fact-checking',
    title: 'Fact-Checking Policy',
    category: 'Verification Guidelines',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>Every guide and technical explanation published on <strong>TonyGists Media &amp; Tech Hub</strong> is checked against primary vendor documentation, regulatory portals, or hands-on engineering environments before publication.</p>
  <p>To flag any outdated software step or factual error, email <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a> with the article URL and details.</p>
</div>
`
  },
  {
    id: 'corrections',
    title: 'Corrections Policy',
    category: 'Editorial Transparency',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> updates articles openly whenever software workflows change or an error is reported.</p>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>Minor Edits:</strong> Typographical and clarity improvements are corrected directly while updating the article’s "Updated" date.</li>
    <li><strong>Substantive Corrections:</strong> Material factual or technical adjustments include a clear editorial update note explaining what changed.</li>
    <li><strong>Retractions:</strong> Any article found unsubstantiated or off-topic is removed cleanly from public indexes.</li>
  </ul>
  <p>Submit correction requests to <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a>.</p>
</div>
`
  },
  {
    id: 'disclaimer',
    title: 'Disclaimer',
    category: 'Legal Disclaimers',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>Articles, code snippets, cybersecurity checklists, and practice test suites on <strong>TonyGists Media &amp; Tech Hub</strong> (<a href="https://www.tonygists.name.ng" class="text-rose-600 font-semibold underline">https://www.tonygists.name.ng</a>) are provided for general educational and informational purposes only and do not constitute formal legal, financial, or certified examination authority advice.</p>
  <p>External websites linked for reference (such as documentation portals, regulatory bodies, or partner platforms) remain under their respective owners’ editorial and privacy governance.</p>
</div>
`
  },
  {
    id: 'cookies',
    title: 'Cookie Policy',
    category: 'Browser Storage',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> uses essential cookies and browser storage (LocalStorage) to remember interface preferences, authentication state, and interactive exam/form sessions. When Google AdSense is enabled, advertising cookies may be used by third-party vendors as outlined in our <a href="/privacy" class="text-rose-600 font-semibold underline">Privacy Policy</a>. Visitors can manage or clear cookies in their browser settings at any time.</p>
</div>
`
  },
  {
    id: 'dmca',
    title: 'Copyright & DMCA Policy',
    category: 'Copyright Compliance',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> respects intellectual property rights under Nigerian copyright law and the Digital Millennium Copyright Act (DMCA). All original articles, software assets, and custom photography on this site are protected.</p>
  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Submitting a Copyright Notice</h3>
  <p>If you believe material accessible on <code>https://www.tonygists.name.ng</code> infringes your copyright, send a written notice including your contact information, identification of the copyrighted work, the specific infringing URL, and a good-faith statement to <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a> with the subject line <em>"Copyright / DMCA Notice"</em>.</p>
</div>
`
  },
  {
    id: 'accessibility',
    title: 'Accessibility Statement',
    category: 'Inclusive Design',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media &amp; Tech Hub</strong> designs interfaces with semantic landmarks, readable contrast across light and dark modes, responsive mobile typography, and keyboard-accessible controls. Report any accessibility issue to <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a>.</p>
</div>
`
  },
  {
    id: 'support',
    title: 'Support & Help Desk',
    category: 'Help & Customer Care',
    lastUpdated: 'November 15, 2026',
    content: `
<div class="space-y-4">
  <p>Need help using Smart Test Hub, TonyGists tools, downloads, or managing a newsletter preference? Contact our support desk at <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a> or WhatsApp <a href="https://wa.me/2347058016223" target="_blank" rel="noopener noreferrer" class="text-rose-600 underline font-semibold">+234 705 801 6223</a>.</p>
</div>
`
  }
];

export async function fetchInfoPages(): Promise<InfoPage[]> {
  try {
    const snap = await getDocs(collection(db, COLL_INFO_PAGES));
    const dbPages: InfoPage[] = [];
    snap.forEach((d) => {
      dbPages.push({ id: d.id, ...d.data() } as InfoPage);
    });

    const mergedMap = new Map<string, InfoPage>();
    DEFAULT_INFO_PAGES.forEach(page => mergedMap.set(page.id, page));

    dbPages.forEach(page => {
      if ((page as any).isDeleted) {
        mergedMap.delete(page.id);
      } else {
        mergedMap.set(page.id, page);
      }
    });

    return Array.from(mergedMap.values());
  } catch (error) {
    console.error("Error reading info pages from firestore:", error);
    return DEFAULT_INFO_PAGES;
  }
}

export async function fetchInfoPage(id: string): Promise<InfoPage | null> {
  try {
    const snap = await getDoc(doc(db, COLL_INFO_PAGES, id));
    if (snap.exists()) {
      const data = snap.data();
      if (data.isDeleted) return null;
      return { id: snap.id, ...data } as InfoPage;
    }
    const def = DEFAULT_INFO_PAGES.find(p => p.id === id);
    return def || null;
  } catch (error) {
    return handleFirestoreError(error, OperationType.GET, `${COLL_INFO_PAGES}/${id}`);
  }
}

export async function saveInfoPage(page: Partial<InfoPage>): Promise<string> {
  try {
    const id = page.id;
    if (!id) {
      throw new Error("InfoPage ID (slug) is required.");
    }
    const ref = doc(db, COLL_INFO_PAGES, id);
    const payload = {
      ...page,
      id,
      isDeleted: false,
      lastUpdated: page.lastUpdated || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    };
    await setDoc(ref, payload, { merge: true });
    return id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_INFO_PAGES);
  }
}

export async function deleteInfoPage(id: string): Promise<void> {
  try {
    const isDefault = DEFAULT_INFO_PAGES.some(p => p.id === id);
    if (isDefault) {
      await setDoc(doc(db, COLL_INFO_PAGES, id), { id, isDeleted: true }, { merge: true });
    } else {
      await deleteDoc(doc(db, COLL_INFO_PAGES, id));
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_INFO_PAGES}/${id}`);
  }
}


// ==================== COMMUNITY GUIDELINES MANAGEMENT ====================
export const DEFAULT_COMMUNITY_GUIDELINES: CommunityGuidelineSection[] = [
  {
    id: 'section-1',
    num: 1,
    title: 'Be Respectful',
    iconName: 'Heart',
    summary: 'Treat every member of the Tonygists community with dignity and courtesy.',
    content: 'We are a diverse community of tech enthusiasts, students, educators, professionals, and general readers. Treat everyone with dignity and courtesy. Do not insult, demean, harass, or bully other users, authors, or staff. Healthy disagreement and critical debate are encouraged, but keep discussions civil, constructive, and focused on ideas rather than individuals. Avoid inflammatory, hostile, or excessively aggressive language in comment sections.',
    bullets: [
      'No personal insults, name-calling, or derogatory remarks.',
      'Constructive critique is welcome; personal harassment is strictly prohibited.',
      'Respect differing viewpoints across educational, technical, and cultural topics.'
    ],
    displayOrder: 1
  },
  {
    id: 'section-2',
    num: 2,
    title: 'Keep the Community Safe',
    iconName: 'ShieldCheck',
    summary: 'Zero tolerance for physical threats, violence, or dangerous activities.',
    content: 'Your safety and the safety of our digital space are paramount. Do not post or promote content that encourages violence, physical harm, self-harm, or illegal activities. Content containing threats of any kind—whether directed at individuals, groups, or institutions—is strictly prohibited and subject to immediate removal, account suspension, and possible legal referral.',
    bullets: [
      'Zero tolerance for violent threats or encouragement of self-harm.',
      'No promotion of illegal weapons, illicit substances, or criminal activity.',
      'Safety violations result in immediate permanent bans.'
    ],
    displayOrder: 2
  },
  {
    id: 'section-3',
    num: 3,
    title: 'No Hate Speech or Extremism',
    iconName: 'AlertTriangle',
    summary: 'Prohibiting hate speech targeting race, ethnicity, religion, disability, gender, or orientation.',
    content: 'Tonygists is an inclusive platform. We do not tolerate hate speech or discrimination targeting race, ethnicity, nationality, religion, disability, age, gender, sexual orientation, or socioeconomic background. Content promoting extremist ideologies, terrorism, or supremacism is permanently banned.',
    bullets: [
      'No discriminatory or dehumanizing language.',
      'Zero tolerance for extremist or terror-related propaganda.',
      'We actively remove hateful comments and protect targeted communities.'
    ],
    displayOrder: 3
  },
  {
    id: 'section-4',
    num: 4,
    title: 'No Spam or Scams',
    iconName: 'UserX',
    summary: 'Protecting readers against fraudulent schemes, phishing, and automated spam.',
    content: 'Help us maintain high quality across all comments and interaction threads. Do not post unsolicited promotional links, pyramid schemes, fake investment programs, cryptocurrency pump-and-dump scams, or repetitive marketing messages. Automated bot submissions and bulk comment blasting are filtered and banned.',
    bullets: [
      'No financial scams, ponzi schemes, or deceptive affiliate links.',
      'No bulk automated spam or identical repetitive messages.',
      'Legitimate advertising must go through the official TonyGists Advert Booking system.'
    ],
    displayOrder: 4
  },
  {
    id: 'section-5',
    num: 5,
    title: 'Respect Privacy',
    iconName: 'Lock',
    summary: 'Never publish private personal data (doxxing) or confidential credentials.',
    content: 'Protect your own privacy and the privacy of others. Never post private personal details including residential addresses, private phone numbers, national identification numbers (NIN, BVN), banking passwords, or personal photos without explicit written consent (doxxing). Respect intellectual property and confidential business records.',
    bullets: [
      'No sharing of private personal identifying information (PII).',
      'Do not disclose private financial, banking, or contact information.',
      'Respect proprietary code and confidential institutional resources.'
    ],
    displayOrder: 5
  },
  {
    id: 'section-6',
    num: 6,
    title: 'Post Authentic Content',
    iconName: 'CheckCircle2',
    summary: 'Committed to accurate reporting, fact-checking, and verified information.',
    content: 'As a trusted technology and educational platform, accuracy matters. Do not deliberately spread false news, fabricated examination leak rumors, manipulated media, or deceptive health/financial advice. Share genuine questions, constructive insights, and authentic user experiences.',
    bullets: [
      'Do not publish hoax examination answers or fabricated news.',
      'Cite sources when sharing technical benchmarks or academic research.',
      'Help build a community grounded in verified truth.'
    ],
    displayOrder: 6
  },
  {
    id: 'section-7',
    num: 7,
    title: 'Appropriate Content',
    iconName: 'FileText',
    summary: 'Family-friendly environment free from explicit or adult material.',
    content: 'Tonygists is an educational and technology portal suitable for audiences of all ages. Do not post pornography, sexually explicit media, graphically violent imagery, or excessively vulgar content. Content must remain suitable for professional and classroom environments.',
    bullets: [
      'No sexually explicit media, nudity, or adult materials.',
      'No gory, sensationalist, or graphic violence.',
      'Maintain professionalism in all public discussion areas.'
    ],
    displayOrder: 7
  },
  {
    id: 'section-8',
    num: 8,
    title: 'Protect Children & Young People',
    iconName: 'ShieldAlert',
    summary: 'Highest priority protection for student and minor digital safety.',
    content: 'We take the safety of minors and students extremely seriously. Any content involving the exploitation of children, predatory behavior, or endangering minors is subject to immediate reporting to regional and international law enforcement agencies without warning.',
    bullets: [
      'Absolute zero tolerance for child endangerment or exploitation.',
      'Safeguarded learning environments for CBT practice and tutorials.',
      'Immediate referral of criminal conduct to enforcement authorities.'
    ],
    displayOrder: 8
  },
  {
    id: 'section-9',
    num: 9,
    title: 'Use AI Responsibly',
    iconName: 'Sparkles',
    summary: 'Transparent, ethical, and helpful integration of AI tools.',
    content: 'Tonygists integrates advanced AI features (including the TonyGists AI Assistant and CBT tutoring engine). Use these tools constructively for learning, research, and coding support. Do not attempt to weaponize AI features for generating malware, phishing prompts, automated hate text, or cheating.',
    bullets: [
      'Use AI tools to accelerate learning and understanding.',
      'Do not use AI features to generate disruptive or deceptive content.',
      'AI assistant outputs are advisory and complement human critical thinking.'
    ],
    displayOrder: 9
  },
  {
    id: 'section-10',
    num: 10,
    title: 'Respect the Platform & Security',
    iconName: 'Compass',
    summary: 'Maintain system stability, testing integrity, and API reliability.',
    content: 'Do not attempt to compromise the integrity, security, or availability of Tonygists.name.ng, the Smart Test Hub, CBT portals, or our database systems. Unauthorized vulnerability probing, denial-of-service (DDoS) attempts, SQL injection, script injection (XSS), or scraping without permission is strictly prohibited.',
    bullets: [
      'Do not probe or exploit platform vulnerabilities.',
      'No scraping or unauthorized automated API querying.',
      'Responsible security disclosures should be sent to tonygiststv@tonygistsmail.name.ng.'
    ],
    displayOrder: 10
  },
  {
    id: 'section-11',
    num: 11,
    title: 'Reporting Violations',
    iconName: 'HelpCircle',
    summary: 'Simple, direct mechanisms to report inappropriate content or bad actors.',
    content: 'If you encounter any comment, post, advertisement, or user action that violates these Community Guidelines, please report it immediately using our built-in Report button, contacting our live chat support desk, or emailing tonygiststv@tonygistsmail.name.ng with relevant screenshots and URLs.',
    bullets: [
      'Use the comment report tool for instant moderation queue placement.',
      'Email direct reports to tonygiststv@tonygistsmail.name.ng.',
      'All reports are investigated by human moderators within 24 hours.'
    ],
    displayOrder: 11
  },
  {
    id: 'section-12',
    num: 12,
    title: 'Enforcement Actions',
    iconName: 'Scale',
    summary: 'Graduated, transparent response protocols for policy violations.',
    content: 'We apply a fair and graduated enforcement approach depending on the severity and frequency of violations. Enforcement actions may include: content removal/editing, formal warnings, temporary comment moderation, temporary account restriction, permanent IP/account banning, or legal referral for severe criminal offenses.',
    bullets: [
      'Content removal and formal administrative warnings.',
      'Temporary restrictions or permanent account bans.',
      'Legal notification for malicious cyber threats or illegal activities.'
    ],
    displayOrder: 12
  },
  {
    id: 'section-13',
    num: 13,
    title: 'Appeals',
    iconName: 'RefreshCw',
    summary: 'Fair review process if you believe an enforcement action was made in error.',
    content: 'If you believe your content was removed or your account was restricted in error, you may submit a formal appeal by contacting tonygiststv@tonygistsmail.name.ng with your account details, the context of the situation, and your explanation. Our compliance panel reviews all appeals objectively.',
    bullets: [
      'Submit appeals with full context to tonygiststv@tonygistsmail.name.ng.',
      'Decisions are reviewed by senior compliance officers.',
      'Users receive written outcomes within 3 to 5 business days.'
    ],
    displayOrder: 13
  },
  {
    id: 'section-14',
    num: 14,
    title: 'Updates to These Guidelines',
    iconName: 'FileText',
    summary: 'Regular evolutionary reviews to address emerging digital standards.',
    content: 'As our platform grows and new technologies emerge, we periodically update these guidelines to maintain community safety and legal compliance. Changes take effect immediately upon publication. Continued use of Tonygists signifies your agreement to updated standards.',
    bullets: [
      'Guidelines are reviewed periodically for clarity and compliance.',
      'Significant changes are highlighted across our Info Hub and announcements.',
      'Last updated: August 2026.'
    ],
    displayOrder: 14
  },
  {
    id: 'section-15',
    num: 15,
    title: 'Our Community Standard',
    iconName: 'Globe',
    summary: 'Be respectful. Be honest. Protect privacy. Stay safe. Do not harm others.',
    content: 'Our core philosophy is simple: Be respectful. Be honest. Protect privacy. Stay safe. Do not harm others. Thank you for helping us build a positive, innovative, and welcoming digital community at Tonygists.name.ng.',
    bullets: [
      'Be respectful of all members.',
      'Be honest and authenticate information.',
      'Protect privacy and personal data.',
      'Stay safe and foster digital innovation.'
    ],
    displayOrder: 15
  }
];

const COLL_COMMUNITY_GUIDELINES = 'community_guidelines';

export async function fetchCommunityGuidelines(): Promise<CommunityGuidelineSection[]> {
  try {
    const snap = await getDocs(collection(db, COLL_COMMUNITY_GUIDELINES));
    const dbSections: CommunityGuidelineSection[] = [];
    snap.forEach((d) => {
      dbSections.push({ id: d.id, ...d.data() } as CommunityGuidelineSection);
    });

    const localRaw = typeof localStorage !== 'undefined' ? localStorage.getItem('tonygists_community_guidelines') : null;
    const localSections: CommunityGuidelineSection[] = localRaw ? JSON.parse(localRaw) : [];

    const map = new Map<string, CommunityGuidelineSection>();
    DEFAULT_COMMUNITY_GUIDELINES.forEach(s => map.set(s.id, s));
    localSections.forEach(s => {
      if ((s as any).isDeleted) {
        map.delete(s.id);
      } else {
        map.set(s.id, s);
      }
    });
    dbSections.forEach(s => {
      if ((s as any).isDeleted) {
        map.delete(s.id);
      } else {
        map.set(s.id, s);
      }
    });

    const result = Array.from(map.values()).sort((a, b) => {
      const orderA = a.displayOrder !== undefined ? a.displayOrder : Number(a.num) || 999;
      const orderB = b.displayOrder !== undefined ? b.displayOrder : Number(b.num) || 999;
      return orderA - orderB;
    });

    return result.length > 0 ? result : DEFAULT_COMMUNITY_GUIDELINES;
  } catch (error) {
    console.warn("Notice fetching community guidelines from firestore:", error);
    if (typeof localStorage !== 'undefined') {
      const localRaw = localStorage.getItem('tonygists_community_guidelines');
      if (localRaw) {
        try {
          const parsed = JSON.parse(localRaw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {}
      }
    }
    return DEFAULT_COMMUNITY_GUIDELINES;
  }
}

export async function saveCommunityGuidelineSection(section: Partial<CommunityGuidelineSection> & { id: string }): Promise<string> {
  try {
    const targetId = section.id;
    const ref = doc(db, COLL_COMMUNITY_GUIDELINES, targetId);
    const payload: CommunityGuidelineSection = {
      id: targetId,
      num: section.num || 1,
      title: section.title || 'Guideline Section',
      iconName: section.iconName || 'ShieldCheck',
      summary: section.summary || '',
      content: section.content || '',
      bullets: section.bullets || [],
      displayOrder: section.displayOrder !== undefined ? section.displayOrder : Number(section.num) || 1,
      isHighlighted: !!section.isHighlighted,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(ref, payload, { merge: true });
    } catch (e) {
      console.warn("Firestore write notice for guideline:", e);
    }

    // Sync to localStorage
    if (typeof localStorage !== 'undefined') {
      const current = await fetchCommunityGuidelines();
      const idx = current.findIndex(s => s.id === targetId);
      if (idx >= 0) {
        current[idx] = payload;
      } else {
        current.push(payload);
      }
      current.sort((a, b) => (Number(a.displayOrder || a.num) - Number(b.displayOrder || b.num)));
      localStorage.setItem('tonygists_community_guidelines', JSON.stringify(current));
    }

    return targetId;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_COMMUNITY_GUIDELINES);
  }
}

export async function deleteCommunityGuidelineSection(id: string): Promise<void> {
  try {
    try {
      await deleteDoc(doc(db, COLL_COMMUNITY_GUIDELINES, id));
    } catch (e) {
      console.warn("Firestore delete notice for guideline:", e);
    }

    if (typeof localStorage !== 'undefined') {
      const current = await fetchCommunityGuidelines();
      const updated = current.filter(s => s.id !== id);
      localStorage.setItem('tonygists_community_guidelines', JSON.stringify(updated));
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.DELETE, `${COLL_COMMUNITY_GUIDELINES}/${id}`);
  }
}

export async function resetCommunityGuidelinesToDefault(): Promise<CommunityGuidelineSection[]> {
  try {
    for (const s of DEFAULT_COMMUNITY_GUIDELINES) {
      try {
        await setDoc(doc(db, COLL_COMMUNITY_GUIDELINES, s.id), s, { merge: true });
      } catch (e) {}
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('tonygists_community_guidelines', JSON.stringify(DEFAULT_COMMUNITY_GUIDELINES));
    }
    return DEFAULT_COMMUNITY_GUIDELINES;
  } catch (error) {
    return DEFAULT_COMMUNITY_GUIDELINES;
  }
}

// ==================== BANK ACCOUNTS MANAGEMENT ====================
export const DEFAULT_BANK_ACCOUNTS: BankAccount[] = [
  {
    id: 'bank_acc_1',
    bankName: 'Access Bank Plc',
    accountName: 'TonyGists Media & Tech Digital Services',
    accountNumber: '0102938475',
    instructions: 'Please include your Booking ID or Full Name in the transfer remark.',
    isActive: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'bank_acc_2',
    bankName: 'Guaranty Trust Bank (GTBank)',
    accountName: 'TonyGists Media Ltd',
    accountNumber: '0239481029',
    instructions: 'Instant account clearance upon payment slip verification.',
    isActive: true,
    createdAt: new Date().toISOString()
  }
];

const COLL_BANK_ACCOUNTS = 'bank_accounts';
const LOCAL_BANK_ACCOUNTS_KEY = 'tonygists_bank_accounts';
const BANK_ACCOUNTS_UPDATED_EVENT = 'tonygists:bank-accounts-updated';

function readCachedBankAccounts(): BankAccount[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const localRaw = localStorage.getItem(LOCAL_BANK_ACCOUNTS_KEY);
    if (!localRaw) return [];
    const parsed = JSON.parse(localRaw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedBankAccounts(list: BankAccount[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_BANK_ACCOUNTS_KEY, JSON.stringify(list));
  } catch {}
}

function emitBankAccountsUpdated(list?: BankAccount[]): void {
  try {
    notifyCollectionListeners(COLL_BANK_ACCOUNTS);
  } catch {}
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BANK_ACCOUNTS_UPDATED_EVENT, { detail: list }));
    }
  } catch {}
}

export async function getBankAccounts(): Promise<BankAccount[]> {
  try {
    const headers = await getAdminAuthHeaders(false).catch(() => ({} as Record<string, string>));
    const res = await fetchApiWithWorkerFallback(`/api/data/${COLL_BANK_ACCOUNTS}?_t=${Date.now()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (Array.isArray(data)) {
        const sorted = mergeBankAccountLists(data);
        writeCachedBankAccounts(sorted);
        return sorted;
      }
    }
  } catch (e) {
    console.warn('Notice loading bank accounts from backend API:', e);
  }

  try {
    const snap = await safeGetDocs(collection(db, COLL_BANK_ACCOUNTS), 5000);
    if (snap && !snap.empty) {
      const list: BankAccount[] = mergeBankAccountLists(
        snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as BankAccount))
      );
      writeCachedBankAccounts(list);
      return list;
    }
  } catch (e) {
    console.warn('Notice loading bank accounts from local snapshot:', e);
  }

  const cached = readCachedBankAccounts();
  return mergeBankAccountLists(cached);
}

export async function getPublicBankAccounts(): Promise<BankAccount[]> {
  try {
    const res = await fetchApiWithWorkerFallback(`/api/bank-accounts/public?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const rawList = Array.isArray(data)
        ? data
        : (Array.isArray(data?.accounts) ? data.accounts : null);
      if (rawList !== null) {
        return filterPublicBankAccounts(rawList);
      }
    }
  } catch (e) {
    console.warn('Notice loading public bank accounts endpoint:', e);
  }

  try {
    const res = await fetchApiWithWorkerFallback(`/api/data/${COLL_BANK_ACCOUNTS}?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (Array.isArray(data)) {
        return filterPublicBankAccounts(data);
      }
    }
  } catch (e) {
    console.warn('Notice loading public bank accounts fallback collection:', e);
  }

  return filterPublicBankAccounts(readCachedBankAccounts());
}

export function subscribeToPublicBankAccounts(
  callback: (accounts: BankAccount[]) => void
): () => void {
  let active = true;

  const refresh = async () => {
    const accounts = await getPublicBankAccounts().catch(() => filterPublicBankAccounts(readCachedBankAccounts()));
    if (active) callback(accounts);
  };

  refresh();

  let unsubSnap: (() => void) | null = null;
  try {
    unsubSnap = onSnapshot(
      collection(db, COLL_BANK_ACCOUNTS),
      (snapshot: any) => {
        if (!active) return;
        const docs: any[] = [];
        snapshot.forEach((d: any) => docs.push({ id: d.id, ...d.data() }));
        if (docs.length > 0) {
          callback(filterPublicBankAccounts(docs));
        } else {
          refresh();
        }
      },
      () => {
        refresh();
      }
    );
  } catch {}

  const handleUpdated = () => {
    refresh();
  };
  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_BANK_ACCOUNTS_KEY) {
      refresh();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(BANK_ACCOUNTS_UPDATED_EVENT, handleUpdated);
    window.addEventListener('storage', handleStorage);
  }

  return () => {
    active = false;
    if (unsubSnap) {
      try { unsubSnap(); } catch {}
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener(BANK_ACCOUNTS_UPDATED_EVENT, handleUpdated);
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export async function saveBankAccount(account: BankAccount): Promise<BankAccount> {
  const nowIso = new Date().toISOString();
  const accountToSave: BankAccount = {
    ...account,
    bankName: String(account.bankName || '').trim(),
    accountName: String(account.accountName || '').trim(),
    accountNumber: String(account.accountNumber || '').trim(),
    sortCode: account.sortCode ? String(account.sortCode).trim() : '',
    swiftCode: account.swiftCode ? String(account.swiftCode).trim() : '',
    bankCode: account.bankCode ? String(account.bankCode).trim() : '',
    instructions: account.instructions ? String(account.instructions).trim() : '',
    isActive: account.isActive !== false,
    createdAt: account.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const headers = await getAdminAuthHeaders(true);
  const res = await fetchApiWithWorkerFallback(
    `/api/data/${COLL_BANK_ACCOUNTS}/${encodeURIComponent(accountToSave.id)}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(accountToSave),
    }
  );

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload?.error || `Failed to save bank account (HTTP ${res.status}).`);
  }

  try {
    await setDoc(doc(db, COLL_BANK_ACCOUNTS, accountToSave.id), accountToSave);
  } catch {}

  const cached = readCachedBankAccounts();
  const idx = cached.findIndex((a) => a.id === accountToSave.id);
  const nextList = [...cached];
  if (idx >= 0) nextList[idx] = accountToSave;
  else nextList.unshift(accountToSave);
  writeCachedBankAccounts(mergeBankAccountLists(nextList));
  emitBankAccountsUpdated(nextList);
  return accountToSave;
}

export async function deleteBankAccount(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders(false);
  const res = await fetchApiWithWorkerFallback(
    `/api/data/${COLL_BANK_ACCOUNTS}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers,
    }
  );

  if (!res.ok && res.status !== 404) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload?.error || `Failed to delete bank account (HTTP ${res.status}).`);
  }

  try {
    await deleteDoc(doc(db, COLL_BANK_ACCOUNTS, id));
  } catch {}

  const filtered = readCachedBankAccounts().filter((a) => a.id !== id);
  writeCachedBankAccounts(filtered);
  emitBankAccountsUpdated(filtered);
}

// ==========================================
// SITE PAGE PUBLISHING MANAGEMENT
// ==========================================

export const DEFAULT_SITE_PAGES: SitePage[] = [
  {
    pageId: 'video-call',
    pageName: 'TonyGists Video Call',
    slug: '/video-call',
    description: 'Secure real-time video conferencing for meetings and remote collaboration.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'tonygists-mail',
    pageName: 'TonyGists Mail',
    slug: '/tonygists-mail',
    description: 'Secure webmail client and newsletter dispatcher.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'downloads',
    pageName: 'App Store',
    slug: '/downloads',
    description: 'Verified Android APK downloads and mobile app repository.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'research',
    pageName: 'Research',
    slug: '/research',
    description: 'Academic studies, technology reports, and whitepapers.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'blog',
    pageName: 'Blog',
    slug: '/blog',
    description: 'Latest news, editorials, and breaking tech gists.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'rss-feed',
    pageName: 'News & RSS',
    slug: '/rss',
    description: 'Real-time RSS feeds and live breaking news ticker.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'services',
    pageName: 'Services',
    slug: '/services',
    description: 'Professional digital engineering, web development, and enterprise technology services.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'products',
    pageName: 'Products',
    slug: '/products',
    description: 'Ready-made software tools, scripts, and digital products.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'smart-test-hub',
    pageName: 'Tonygists Smart Test Hub',
    title: 'Tonygists Smart Test Hub',
    slug: '/smart-test-hub',
    description: 'Interactive CBT Examination Practice, Past Questions, and Instant Scoring Portal.',
    pageType: 'external',
    externalUrl: 'https://sth.tonygists.name.ng/',
    buttonText: 'Open Smart Test Hub',
    featuredImage: '/images/editorial/cbt-education.jpg',
    bannerImageUrl: '/images/editorial/cbt-education.jpg',
    openInNewTab: true,
    showOnHomepage: true,
    iframeEnabled: true,
    published: true,
    subtitle: 'High-Performance Computer Based Testing (CBT) & Examination Practice Platform',
    features: [
      'Authentic JAMB UTME, WAEC, NECO & Post-UTME past questions bank',
      'Realistic countdown timer & automated exam grading engine',
      'Detailed subject-by-subject performance analysis & solution breakdown',
      'Distraction-free kiosk mode and anti-cheat exam engine',
      'Offline school intranet sync support for CBT centers and schools'
    ],
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'advert-booking',
    pageName: 'Advert Booking',
    slug: '/advert-booking',
    description: 'Official media advertising and campaign sponsorship booking portal.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'portfolio',
    pageName: 'Portfolio',
    slug: '/portfolio',
    description: 'Showcase of successful software engineering and web projects.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'about',
    pageName: 'About Us',
    slug: '/about',
    description: 'Company background, mission, and leadership team.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'faq',
    pageName: 'FAQ',
    slug: '/faq',
    description: 'Frequently asked questions and support guides.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'contact',
    pageName: 'Contact Us',
    slug: '/contact',
    description: 'Get in touch with TonyGists Media and Tech Hub.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'info-hub',
    pageName: 'Info Hub & Policies',
    slug: '/privacy',
    description: 'Privacy policy, terms of service, and compliance disclosures.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'donations-payment',
    pageName: 'Donations / Payment',
    slug: '/donations-payment',
    description: 'Official contributions, donations, and secure payment portal for TonyGists.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'community-guidelines',
    pageName: 'Community Guidelines',
    title: 'Community Guidelines | Tonygists',
    slug: '/community-guidelines',
    description: 'Official community standards for safety, respect, authenticity, privacy, responsible AI use, and platform trust.',
    published: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  },
  {
    pageId: 'tonygists-money-transfer',
    pageName: 'TonyGists Money Transfer',
    title: 'TonyGists Money Transfer | Fintech & Payment Technology Solutions',
    slug: '/services/tonygists-money-transfer',
    subtitle: 'Fintech & Payment Technology Solutions',
    description: 'TonyGists provides modern fintech systems, secure payment flows, and digital transaction software for businesses, schools, and enterprise platforms.',
    pageType: 'service',
    buttonText: 'Explore Fintech Solutions',
    featuredImage: '/images/editorial/nigerian-business.jpg',
    bannerImageUrl: '/images/editorial/nigerian-business.jpg',
    openInNewTab: true,
    showOnHomepage: true,
    showInNav: true,
    showInFooter: true,
    published: true,
    downloadUrl: '',
    downloadVersion: 'v1.4.0',
    downloadSize: '14.2 MB',
    downloadPlatform: 'Android APK & Web Portal',
    downloadStatus: 'request_only',
    downloadLastUpdated: new Date().toISOString(),
    features: [
      'Payment Gateway Integration (Paystack, Flutterwave, Monnify, Interswitch, Direct Banking APIs)',
      'Automated Virtual Accounts (Dynamic & dedicated NUBAN generation, instant settlement reconciliation)',
      'School Fee & Tuition Collection Systems (Student portal checkouts, split settlements, instant e-receipts)',
      'Merchant Payment Portals (Custom checkouts, subscription billing, multi-currency processing)',
      'Airtime, Data, and Utility Bill APIs (Instant automated VTU, electricity tokens, cable TV renewals)',
      'Secure Webhook & Transaction Notification Systems (HMAC SHA-512 cryptographic verification, resilient retry queues)'
    ],
    updatedAt: new Date().toISOString(),
    updatedBy: 'tonygiststv@tonygistsmail.name.ng',
    createdAt: new Date().toISOString()
  }
];

const COLL_SITE_PAGES = 'sitePages';
const COLL_PAGE_AUDIT_LOGS = 'pageAuditLogs';

export async function fetchSitePages(): Promise<SitePage[]> {
  let localPages: SitePage[] | null = null;
  try {
    const localRaw = localStorage.getItem('tonygists_site_pages');
    if (localRaw) {
      const parsed: SitePage[] = JSON.parse(localRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localPages = parsed;
      }
    }
  } catch (e) {}

  // 1. Fetch from authoritative Server API / Cloudflare D1
  try {
    const res = await fetch('/api/data/site_pages');
    if (res.ok) {
      const serverPages = await res.json();
      if (Array.isArray(serverPages) && serverPages.length > 0) {
        const map = new Map<string, SitePage>();
        for (const def of DEFAULT_SITE_PAGES) {
          map.set(def.pageId, def);
        }
        if (localPages) {
          for (const lp of localPages) {
            map.set(lp.pageId, lp);
          }
        }
        for (const sp of serverPages) {
          if (sp && sp.pageId) {
            map.set(sp.pageId, { ...(map.get(sp.pageId) || {}), ...sp });
          }
        }
        const merged = Array.from(map.values()).filter(p => p.pageId !== 'forms');
        try {
          localStorage.setItem('tonygists_site_pages', JSON.stringify(merged));
        } catch (e) {}
        return merged;
      }
    }
  } catch (e) {}

  // 2. Fetch from Firestore if available
  try {
    const snap = await getDocs(collection(db, COLL_SITE_PAGES));
    if (!snap.empty) {
      const list: SitePage[] = snap.docs.map(d => ({ pageId: d.id, ...d.data() } as SitePage));
      const map = new Map<string, SitePage>();
      for (const def of DEFAULT_SITE_PAGES) {
        map.set(def.pageId, def);
      }
      if (localPages) {
        for (const lp of localPages) {
          map.set(lp.pageId, lp);
        }
      }
      for (const fsPage of list) {
        if (fsPage && fsPage.pageId) {
          map.set(fsPage.pageId, { ...(map.get(fsPage.pageId) || {}), ...fsPage });
        }
      }
      const merged = Array.from(map.values()).filter(p => p.pageId !== 'forms');
      try {
        localStorage.setItem('tonygists_site_pages', JSON.stringify(merged));
      } catch (e) {}
      return merged;
    }
  } catch (e) {
    console.warn("Notice loading site pages from cloud:", e);
  }

  // 3. Fallback: preserve local customizations or default pages
  const map = new Map<string, SitePage>();
  for (const def of DEFAULT_SITE_PAGES) {
    map.set(def.pageId, def);
  }
  if (localPages) {
    for (const lp of localPages) {
      map.set(lp.pageId, lp);
    }
  }
  const result = Array.from(map.values()).filter(p => p.pageId !== 'forms');
  try {
    localStorage.setItem('tonygists_site_pages', JSON.stringify(result));
  } catch (e) {}
  return result;
}

export async function updateSitePageStatus(pageId: string, published: boolean, updatedBy: string): Promise<void> {
  const timestamp = new Date().toISOString();
  const pages = await fetchSitePages();
  const idx = pages.findIndex(p => p.pageId === pageId);
  let pageName = pageId;
  let targetPage: SitePage | null = null;
  if (idx >= 0) {
    pages[idx].published = published;
    pages[idx].updatedAt = timestamp;
    pages[idx].updatedBy = updatedBy;
    pageName = pages[idx].pageName;
    targetPage = pages[idx];
  } else {
    const def = DEFAULT_SITE_PAGES.find(p => p.pageId === pageId);
    if (def) {
      targetPage = { ...def, published, updatedAt: timestamp, updatedBy };
      pages.push(targetPage);
    }
  }

  if (targetPage) {
    const headers = await buildAdminRequestHeaders({ 'x-admin-email': updatedBy || auth.currentUser?.email || '' });
    const res = await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
      method: 'PUT',
      headers,
      cache: 'no-store',
      body: JSON.stringify(targetPage)
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to update page status (HTTP ${res.status}).`);
    }
  }

  await setDoc(doc(db, COLL_SITE_PAGES, pageId), {
    published,
    updatedAt: serverTimestamp(),
    updatedBy
  }, { merge: true });

  try {
    localStorage.setItem('tonygists_site_pages', JSON.stringify(pages));
  } catch {}

  await recordPageAuditLog({
    pageId,
    pageName,
    action: published ? 'Published' : 'Unpublished',
    adminEmail: updatedBy,
    timestamp: new Date().toISOString()
  });
}

export async function saveSitePage(page: Partial<SitePage> & { pageId: string; pageName: string; slug: string }, updatedBy: string): Promise<void> {
  const timestamp = new Date().toISOString();
  const pageId = page.pageId;
  const isNew = !page.createdAt;

  const fullData: SitePage = {
    pageId,
    pageName: page.pageName,
    title: page.title || page.pageName,
    slug: page.slug.startsWith('/') ? page.slug : `/${page.slug}`,
    description: page.description || '',
    pageType: page.pageType || 'external',
    externalUrl: page.externalUrl || '',
    buttonText: page.buttonText || 'Open Website',
    featuredImage: page.featuredImage || page.bannerImageUrl || '',
    bannerImageUrl: page.bannerImageUrl || page.featuredImage || '',
    openInNewTab: page.openInNewTab !== false,
    showOnHomepage: page.showOnHomepage !== false,
    iframeEnabled: page.iframeEnabled !== false,
    published: page.published !== false,
    subtitle: page.subtitle || '',
    content: page.content || '',
    features: page.features || [],
    displayOrder: page.displayOrder || 0,
    updatedAt: timestamp,
    updatedBy: updatedBy || auth.currentUser?.email || 'tonygiststv@tonygistsmail.name.ng',
    createdAt: page.createdAt || timestamp
  };

  const headers = await buildAdminRequestHeaders({ 'x-admin-email': fullData.updatedBy || '' });
  const res = await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
    method: 'PUT',
    headers,
    cache: 'no-store',
    body: JSON.stringify(fullData)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to save site page (HTTP ${res.status}).`);
  }

  await setDoc(doc(db, COLL_SITE_PAGES, pageId), {
    ...fullData,
    updatedAt: serverTimestamp(),
    createdAt: fullData.createdAt || serverTimestamp()
  }, { merge: true });

  try {
    const pages = await fetchSitePages();
    const idx = pages.findIndex(p => p.pageId === pageId);
    if (idx >= 0) {
      pages[idx] = { ...pages[idx], ...fullData };
    } else {
      pages.push(fullData);
    }
    localStorage.setItem('tonygists_site_pages', JSON.stringify(pages));
  } catch {}

  await recordPageAuditLog({
    pageId,
    pageName: fullData.pageName,
    action: isNew ? 'Published' : (fullData.published ? 'Published' : 'Unpublished'),
    adminEmail: updatedBy,
    timestamp: new Date().toISOString()
  });
}

export async function deleteSitePage(pageId: string, updatedBy: string): Promise<void> {
  const pages = await fetchSitePages();
  const target = pages.find(p => p.pageId === pageId);

  const headers = await buildAdminRequestHeaders({ 'x-admin-email': updatedBy || auth.currentUser?.email || '' });
  const res = await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
    method: 'DELETE',
    headers,
    cache: 'no-store'
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to delete site page (HTTP ${res.status}).`);
  }

  await deleteDoc(doc(db, COLL_SITE_PAGES, pageId));

  try {
    const updated = pages.filter(p => p.pageId !== pageId);
    localStorage.setItem('tonygists_site_pages', JSON.stringify(updated));
  } catch {}

  if (target) {
    await recordPageAuditLog({
      pageId,
      pageName: target.pageName,
      action: 'Unpublished',
      adminEmail: updatedBy,
      timestamp: new Date().toISOString()
    });
  }
}

export function subscribeToSitePages(callback: (pages: SitePage[]) => void): () => void {
  // Initial fetch from authoritative storage
  fetchSitePages().then(callback).catch(() => {});

  const ref = collection(db, COLL_SITE_PAGES);
  return onSnapshot(ref, (snap) => {
    if (!snap.empty) {
      const list: SitePage[] = snap.docs.map(d => ({ pageId: d.id, ...d.data() } as SitePage));
      const map = new Map<string, SitePage>();
      for (const def of DEFAULT_SITE_PAGES) {
        map.set(def.pageId, def);
      }
      for (const p of list) {
        if (p && p.pageId) {
          map.set(p.pageId, { ...(map.get(p.pageId) || {}), ...p });
        }
      }
      const merged = Array.from(map.values()).filter(p => p.pageId !== 'forms');
      localStorage.setItem('tonygists_site_pages', JSON.stringify(merged));
      callback(merged);
    }
  }, (error) => {
    console.warn("Realtime site pages subscription notice:", error);
  });
}

export async function fetchPageAuditLogs(): Promise<PageAuditLog[]> {
  try {
    const localRaw = localStorage.getItem('tonygists_page_audit_logs');
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}

  try {
    const snap = await getDocs(query(collection(db, COLL_PAGE_AUDIT_LOGS), orderBy('timestamp', 'desc'), limit(50)));
    if (!snap.empty) {
      const logs: PageAuditLog[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as PageAuditLog));
      localStorage.setItem('tonygists_page_audit_logs', JSON.stringify(logs));
      return logs;
    }
  } catch (e) {
    console.warn("Notice fetching page audit logs:", e);
  }
  return [];
}

export async function recordPageAuditLog(log: Omit<PageAuditLog, 'id'>): Promise<void> {
  const logId = 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const fullLog: PageAuditLog = { id: logId, ...log };
  try {
    const existing = await fetchPageAuditLogs();
    existing.unshift(fullLog);
    localStorage.setItem('tonygists_page_audit_logs', JSON.stringify(existing.slice(0, 100)));
  } catch (e) {}

  try {
    await setDoc(doc(db, COLL_PAGE_AUDIT_LOGS, logId), {
      ...fullLog,
      timestamp: serverTimestamp()
    });
  } catch (e) {
    console.warn("Notice saving page audit log to cloud:", e);
  }
}

export function subscribeToPageAuditLogs(callback: (logs: PageAuditLog[]) => void): () => void {
  const ref = collection(db, COLL_PAGE_AUDIT_LOGS);
  return onSnapshot(ref, (snap) => {
    if (!snap.empty) {
      const logs: PageAuditLog[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as PageAuditLog));
      logs.sort((a, b) => parseToMs(b.timestamp) - parseToMs(a.timestamp));
      localStorage.setItem('tonygists_page_audit_logs', JSON.stringify(logs));
      callback(logs);
    } else {
      fetchPageAuditLogs().then(callback);
    }
  }, (error) => {
    fetchPageAuditLogs().then(callback);
  });
}

// ==========================================
// 12. GALLERY PICTURES MANAGEMENT FUNCTIONS
// ==========================================

import { GallerySection, GalleryImage, GalleryUploadSettings } from '../types';
import {
  DEFAULT_GALLERY_SETTINGS,
  PublicGalleryShowcasePayload,
  buildPublicGalleryShowcasePayload,
  isGalleryImagePublic,
  isGallerySectionPublic,
  normalizeGallerySettings,
  sortGalleryImages,
  sortGallerySections,
} from './galleryHelpers';

// Never inject hardcoded fake gallery records into public display.
export const DEFAULT_GALLERY_SECTIONS: GallerySection[] = [];
export const DEFAULT_GALLERY_IMAGES: GalleryImage[] = [];

export const GALLERY_UPDATED_EVENT = 'tonygists:gallery-updated';

// In-memory gallery cache for instantaneous repeat loads (explicitly cleared on mutations)
let cachedGallerySections: { data: GallerySection[]; timestamp: number; includeAll: boolean } | null = null;
const cachedGalleryImagesMap = new Map<string, { data: GalleryImage[]; timestamp: number }>();
const GALLERY_CACHE_TTL_MS = 60 * 1000;

export function invalidateGalleryCache(): void {
  cachedGallerySections = null;
  cachedGalleryImagesMap.clear();
}

export function emitGalleryUpdated(): void {
  invalidateGalleryCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GALLERY_UPDATED_EVENT, { detail: { timestamp: Date.now() } }));
  }
}

export function subscribeToGalleryUpdated(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(GALLERY_UPDATED_EVENT, handler);
  return () => window.removeEventListener(GALLERY_UPDATED_EVENT, handler);
}

export async function fetchPublicGalleryShowcase(options?: {
  category?: string;
  sectionId?: string;
  limit?: number;
  offset?: number;
  mode?: 'homepage' | 'all';
  bypassCache?: boolean;
}): Promise<PublicGalleryShowcasePayload> {
  const params = new URLSearchParams();
  if (options?.category && options.category !== 'All') params.append('category', options.category);
  if (options?.sectionId) params.append('sectionId', options.sectionId);
  if (options?.limit && options.limit > 0) params.append('limit', String(options.limit));
  if (options?.offset && options.offset > 0) params.append('offset', String(options.offset));
  if (options?.mode === 'all') params.append('mode', 'all');
  if (options?.bypassCache) params.append('_t', String(Date.now()));

  const queryStr = params.toString();
  const url = `/api/gallery/showcase${queryStr ? `?${queryStr}` : ''}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        return {
          settings: normalizeGallerySettings(data.settings),
          albums: Array.isArray(data.albums) ? data.albums : [],
          allPublishedAlbums: Array.isArray(data.allPublishedAlbums) ? data.allPublishedAlbums : (Array.isArray(data.albums) ? data.albums : []),
          allPublishedAlbumsCount: Number(data.allPublishedAlbumsCount ?? data.albums?.length ?? 0),
          images: Array.isArray(data.images) ? data.images : [],
          totalImagesCount: Number(data.totalImagesCount ?? data.images?.length ?? 0),
          hasMoreImages: Boolean(data.hasMoreImages),
          categories: Array.isArray(data.categories) && data.categories.length > 0 ? data.categories : ['All'],
        };
      }
    }
  } catch (err) {
    console.warn('Primary gallery showcase endpoint error, falling back to collection endpoints:', err);
  }

  const [sections, images, settings] = await Promise.all([
    fetchGallerySections({ includeAll: false, bypassCache: options?.bypassCache }),
    fetchGalleryImages(options?.sectionId, undefined, 0, { includeAll: false, bypassCache: options?.bypassCache }),
    fetchGalleryUploadSettings(),
  ]);

  return buildPublicGalleryShowcasePayload({
    sections,
    images,
    settings,
    category: options?.category,
    sectionId: options?.sectionId,
    limit: options?.limit,
    offset: options?.offset,
    homepageMode: options?.mode !== 'all',
  });
}

export async function fetchGallerySections(options?: { includeAll?: boolean; bypassCache?: boolean }): Promise<GallerySection[]> {
  const includeAll = options?.includeAll === true;
  const deletedSet = getDeletedIds('deleted_gallery_section_ids');

  if (
    !options?.bypassCache &&
    cachedGallerySections &&
    cachedGallerySections.includeAll === includeAll &&
    (Date.now() - cachedGallerySections.timestamp) < GALLERY_CACHE_TTL_MS
  ) {
    return cachedGallerySections.data.filter(s => !deletedSet.has(s.id));
  }

  let restError: unknown = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = includeAll
      ? await fetchAdminApi('/api/gallery/sections?includeAll=1', { signal: controller.signal, cache: 'no-store' })
      : await fetch('/api/gallery/sections', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.sections)) {
        const rawSections: GallerySection[] = data.sections;
        const filtered = rawSections
          .filter((s) => !deletedSet.has(s.id))
          .filter((s) => includeAll || isGallerySectionPublic(s));
        const sorted = sortGallerySections(filtered);
        cachedGallerySections = { data: sorted, timestamp: Date.now(), includeAll };
        return sorted;
      }
    } else {
      restError = new Error(`Failed to fetch gallery sections (${res.status})`);
    }
  } catch (e) {
    restError = e;
  }

  try {
    const snap = await safeGetDocs(collection(db, 'gallery_sections'), 4000);
    if (snap) {
      const list: GallerySection[] = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as GallerySection));
      const filtered = list
        .filter(s => !deletedSet.has(s.id))
        .filter(s => includeAll || isGallerySectionPublic(s));
      const sorted = sortGallerySections(filtered);
      cachedGallerySections = { data: sorted, timestamp: Date.now(), includeAll };
      return sorted;
    }
  } catch (err) {
    console.warn("Notice reading gallery sections from firestore:", err);
    if (restError) throw restError;
  }

  if (restError) throw restError;
  return [];
}

export async function fetchGalleryImages(
  sectionId?: string,
  limitNum?: number,
  offsetNum: number = 0,
  options?: { includeAll?: boolean; category?: string; featuredOnly?: boolean; bypassCache?: boolean }
): Promise<GalleryImage[]> {
  const includeAll = options?.includeAll === true;
  const deletedSet = getDeletedIds('deleted_gallery_image_ids');
  const cacheKey = `${includeAll ? 'adm' : 'pub'}_${sectionId || 'all'}_${options?.category || 'all'}_${options?.featuredOnly ? 'feat' : 'any'}_${limitNum || 0}_${offsetNum}`;

  if (!options?.bypassCache) {
    const cached = cachedGalleryImagesMap.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp) < GALLERY_CACHE_TTL_MS) {
      return cached.data.filter(img => !deletedSet.has(img.id));
    }
  }

  let restError: unknown = null;
  try {
    const params = new URLSearchParams();
    if (includeAll) params.append('includeAll', '1');
    if (sectionId) params.append('sectionId', sectionId);
    if (options?.category && options.category !== 'All') params.append('category', options.category);
    if (options?.featuredOnly) params.append('featured', 'true');
    if (limitNum && limitNum > 0) params.append('limit', limitNum.toString());
    if (offsetNum > 0) params.append('offset', offsetNum.toString());

    const url = `/api/gallery/images?${params.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = includeAll
      ? await fetchAdminApi(url, { signal: controller.signal, cache: 'no-store' })
      : await fetch(url, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.images)) {
        const rawImages: GalleryImage[] = data.images;
        const filtered = rawImages
          .filter((img) => !deletedSet.has(img.id))
          .filter((img) => includeAll || isGalleryImagePublic(img));
        const sorted = sortGalleryImages(filtered, !includeAll);
        cachedGalleryImagesMap.set(cacheKey, { data: sorted, timestamp: Date.now() });
        return sorted;
      }
    } else {
      restError = new Error(`Failed to fetch gallery images (${res.status})`);
    }
  } catch (e) {
    restError = e;
  }

  try {
    const ref = collection(db, 'gallery_images');
    let q: any;
    if (sectionId && limitNum) {
      q = query(ref, where('sectionId', '==', sectionId), limit(limitNum));
    } else if (sectionId) {
      q = query(ref, where('sectionId', '==', sectionId));
    } else if (limitNum) {
      q = query(ref, limit(limitNum));
    } else {
      q = query(ref);
    }
    const snap = await safeGetDocs(q, 4000);
    if (snap) {
      const list: GalleryImage[] = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as GalleryImage));
      let filtered = list
        .filter((img: any) => !deletedSet.has(img.id))
        .filter((img: any) => includeAll || isGalleryImagePublic(img));
      if (sectionId) filtered = filtered.filter(img => img.sectionId === sectionId);
      if (options?.featuredOnly) filtered = filtered.filter(img => img.featured === true);
      const sorted = sortGalleryImages(filtered, !includeAll);
      const sliced = limitNum && limitNum > 0 ? sorted.slice(offsetNum, offsetNum + limitNum) : sorted;
      cachedGalleryImagesMap.set(cacheKey, { data: sliced, timestamp: Date.now() });
      return sliced;
    }
  } catch (err) {
    console.warn("Notice reading gallery images from firestore:", err);
    if (restError) throw restError;
  }

  if (restError) throw restError;
  return [];
}

export async function createGallerySection(section: Omit<GallerySection, 'id' | 'createdAt' | 'updatedAt'>): Promise<GallerySection> {
  invalidateGalleryCache();

  const sectionId = 'sec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  removeDeletedId('deleted_gallery_section_ids', sectionId);
  const now = new Date().toISOString();
  const newSection: GallerySection = {
    featured: false,
    featuredOrder: section.displayOrder || 10,
    ...section,
    id: sectionId,
    createdAt: now,
    updatedAt: now
  };

  let savedSection = newSection;
  try {
    const res = await fetchAdminApi('/api/gallery/sections', {
      method: 'POST',
      body: JSON.stringify(newSection)
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to create album (${res.status})`);
    }
    const data = await res.json();
    if (data?.section) savedSection = data.section;
  } catch (err) {
    console.warn("Gallery section REST create notice:", err);
    throw err;
  }

  try {
    await setDoc(doc(db, 'gallery_sections', sectionId), savedSection);
  } catch {}

  emitGalleryUpdated();
  return savedSection;
}

export async function updateGallerySection(sectionId: string, updates: Partial<GallerySection>): Promise<void> {
  invalidateGalleryCache();

  removeDeletedId('deleted_gallery_section_ids', sectionId);
  const updatedPayload = { ...updates, id: sectionId, updatedAt: new Date().toISOString() };

  const res = await fetchAdminApi('/api/gallery/sections', {
    method: 'POST',
    body: JSON.stringify(updatedPayload)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to update album (${res.status})`);
  }

  try {
    await updateDoc(doc(db, 'gallery_sections', sectionId), updatedPayload);
  } catch {}

  emitGalleryUpdated();
}

export async function deleteGallerySection(sectionId: string): Promise<void> {
  invalidateGalleryCache();
  addDeletedId('deleted_gallery_section_ids', sectionId);

  const res = await fetchAdminApi(`/api/gallery/sections/${encodeURIComponent(sectionId)}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to delete album (${res.status})`);
  }

  try {
    await deleteDoc(doc(db, 'gallery_sections', sectionId));
  } catch {}

  emitGalleryUpdated();
}

export async function createGalleryImage(
  image: Omit<GalleryImage, 'id' | 'createdAt' | 'updatedAt'>,
  options?: { isPublicSubmission?: boolean }
): Promise<GalleryImage> {
  invalidateGalleryCache();

  const imageId = 'img_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  removeDeletedId('deleted_gallery_image_ids', imageId);
  const now = new Date().toISOString();
  const newImage: GalleryImage = {
    published: image.status === 'approved',
    featured: false,
    ...image,
    id: imageId,
    createdAt: now,
    updatedAt: now
  };

  const res = options?.isPublicSubmission
    ? await fetch('/api/gallery/images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newImage)
      })
    : await fetchAdminApi('/api/gallery/images', {
        method: 'POST',
        body: JSON.stringify(newImage)
      });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to save gallery image (${res.status})`);
  }

  const data = await res.json().catch(() => ({}));
  const savedImage = (data?.image as GalleryImage) || newImage;

  try {
    if (!options?.isPublicSubmission) {
      await setDoc(doc(db, 'gallery_images', imageId), savedImage);
    }
  } catch {}

  emitGalleryUpdated();
  return savedImage;
}

export async function updateGalleryImage(imageId: string, updates: Partial<GalleryImage>): Promise<void> {
  invalidateGalleryCache();

  removeDeletedId('deleted_gallery_image_ids', imageId);
  const updatedPayload = { ...updates, id: imageId, updatedAt: new Date().toISOString() };

  const res = await fetchAdminApi('/api/gallery/images', {
    method: 'POST',
    body: JSON.stringify(updatedPayload)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to update gallery image (${res.status})`);
  }

  try {
    await updateDoc(doc(db, 'gallery_images', imageId), updatedPayload);
  } catch {}

  emitGalleryUpdated();
}

export async function deleteGalleryImage(imageId: string): Promise<void> {
  invalidateGalleryCache();
  addDeletedId('deleted_gallery_image_ids', imageId);

  const res = await fetchAdminApi(`/api/gallery/images/${encodeURIComponent(imageId)}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to delete gallery image (${res.status})`);
  }

  try {
    await deleteDoc(doc(db, 'gallery_images', imageId));
  } catch {}

  emitGalleryUpdated();
}

export async function fetchGalleryUploadSettings(): Promise<GalleryUploadSettings> {
  try {
    const res = await fetch('/api/gallery/settings', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data.settings) {
        return normalizeGallerySettings(data.settings);
      }
    }
  } catch {}

  try {
    const docRef = doc(db, 'gallery_upload_settings', 'default');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return normalizeGallerySettings(snap.data() as GalleryUploadSettings);
    }
  } catch {}

  return { ...DEFAULT_GALLERY_SETTINGS, updatedAt: new Date().toISOString() };
}

export async function updateGalleryUploadSettings(
  settingsOrUploadsEnabled: Partial<GalleryUploadSettings> | boolean,
  moderationRequiredLegacy?: boolean
): Promise<GalleryUploadSettings> {
  invalidateGalleryCache();
  const payload = typeof settingsOrUploadsEnabled === 'boolean'
    ? {
        userUploadsEnabled: settingsOrUploadsEnabled,
        moderationRequired: moderationRequiredLegacy !== false,
      }
    : settingsOrUploadsEnabled;

  const normalized = normalizeGallerySettings({
    ...payload,
    id: 'default',
    updatedAt: new Date().toISOString(),
  });

  const res = await fetchAdminApi('/api/gallery/settings', {
    method: 'POST',
    body: JSON.stringify(normalized),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to save gallery settings (${res.status})`);
  }
  const data = await res.json().catch(() => ({}));
  const saved = normalizeGallerySettings(data?.settings || normalized);

  try {
    await setDoc(doc(db, 'gallery_upload_settings', 'default'), saved);
  } catch {}

  emitGalleryUpdated();
  return saved;
}

// ===================================================
// BLOGGER-STYLE SIDEBAR WIDGET SYSTEM CRUD & STORAGE
// ===================================================

export const DEFAULT_SIDEBAR_SETTINGS: SidebarSettings = {
  stickySidebar: false,
  sidebarWidthPx: 340,
  showOnMobile: true,
  mobilePlacement: 'bottom',
  defaultContainerStyle: 'card'
};

export const DEFAULT_SIDEBAR_WIDGETS: SidebarWidget[] = [
  {
    id: 'widget-ccna-founder',
    title: 'TONY GISTS FOUNDER IS A CERTIFIED CISCO CCNA',
    type: 'html',
    position: 'right_sidebar',
    order: 1,
    isActive: true,
    displayRule: 'all',
    content: {
      htmlCode: `<div data-iframe-width="150" data-iframe-height="270" data-share-badge-id="3220df8c-fede-46a1-ad0f-a729d342038e" data-share-badge-host="https://www.credly.com"></div><script type="text/javascript" async="async" src="//cdn.credly.com/assets/utilities/embed.js"></script>`
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
  },
  {
    id: 'widget-popular-posts',
    title: 'Featured Editorial Reads',
    type: 'popular_posts',
    position: 'right_sidebar',
    order: 2,
    isActive: true,
    displayRule: 'all',
    content: {
      postCount: 5,
      showPostThumbnail: true,
      showPostViews: false,
      showPostDate: true
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-11-15T00:00:00.000Z'
  },
  {
    id: 'widget-newsletter',
    title: 'Editorial Newsletter',
    type: 'newsletter',
    position: 'right_sidebar',
    order: 3,
    isActive: true,
    displayRule: 'all',
    content: {
      newsletterHeading: 'Get Weekly Tech & Learning Guides',
      newsletterSubtext: 'Receive new technology guides, software tutorials, cybersecurity updates, and educational tool releases.',
      newsletterButtonText: 'Subscribe Free'
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-11-15T00:00:00.000Z'
  },
  {
    id: 'widget-categories',
    title: 'Explore Categories',
    type: 'categories',
    position: 'right_sidebar',
    order: 4,
    isActive: true,
    displayRule: 'all',
    content: {
      showItemCount: true,
      maxItems: 8
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
  },
  {
    id: 'widget-social',
    title: 'Follow Tonygists',
    type: 'social_media',
    position: 'right_sidebar',
    order: 5,
    isActive: true,
    displayRule: 'all',
    content: {
      socialStyle: 'buttons',
      socialLinks: {
        youtube: 'https://youtube.com/@tonygiststv',
        twitter: 'https://twitter.com/tonygists1',
        facebook: 'https://facebook.com/tonygists',
        linkedin: 'https://linkedin.com/in/tonygists',
        instagram: 'https://instagram.com/tonygists',
        whatsapp: 'https://wa.me/2347058016223',
        github: 'https://github.com/tonygists'
      },
      socialItems: [
        { id: 's-youtube', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@tonygiststv' },
        { id: 's-twitter', platform: 'twitter', label: 'Twitter / X', url: 'https://twitter.com/tonygists1' },
        { id: 's-facebook', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/tonygists' },
        { id: 's-linkedin', platform: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/tonygists' },
        { id: 's-instagram', platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/tonygists' },
        { id: 's-whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: '+2347058016223' },
        { id: 's-github', platform: 'github', label: 'GitHub', url: 'https://github.com/tonygists' }
      ]
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
  },
  {
    id: 'widget-recent',
    title: 'Recent Publications',
    type: 'recent_posts',
    position: 'right_sidebar',
    order: 6,
    isActive: true,
    displayRule: 'all',
    content: {
      postCount: 4,
      showPostThumbnail: true,
      showPostDate: true
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
  }
];

function sanitizeSidebarWidget(w: SidebarWidget): SidebarWidget {
  if (w.id === 'widget-ccna-founder' || (w.type === 'html' && w.content?.htmlCode?.includes('photo-1516321318423'))) {
    const rawCcnaHtml = `<div data-iframe-width="150" data-iframe-height="270" data-share-badge-id="3220df8c-fede-46a1-ad0f-a729d342038e" data-share-badge-host="https://www.credly.com"></div><script type="text/javascript" async="async" src="//cdn.credly.com/assets/utilities/embed.js"></script>`;
    if (w.content?.htmlCode !== rawCcnaHtml) {
      const updated = {
        ...w,
        title: 'TONY GISTS FOUNDER IS A CERTIFIED CISCO CCNA',
        content: {
          ...w.content,
          htmlCode: rawCcnaHtml
        }
      };
      if (w.id) {
        setTimeout(() => {
          saveSidebarWidget(updated).catch(() => {});
        }, 500);
      }
      return updated;
    }
  }

  if (w.type === 'social_media') {
    let modified = false;
    const content = { ...w.content };
    
    // Check legacy socialLinks
    if (content.socialLinks) {
      if (content.socialLinks.whatsapp && content.socialLinks.whatsapp.includes('2348030000000')) {
        content.socialLinks = {
          ...content.socialLinks,
          whatsapp: 'https://wa.me/2347058016223'
        };
        modified = true;
      }
    }

    // Check or initialize socialItems
    if (content.socialItems && Array.isArray(content.socialItems)) {
      content.socialItems = content.socialItems.map(item => {
        if (item.platform === 'whatsapp' && (item.url.includes('8030000000') || item.url.includes('803 000 0000'))) {
          modified = true;
          return { ...item, url: '+2347058016223' };
        }
        return item;
      });
    } else {
      const links = content.socialLinks || {};
      content.socialItems = [
        { id: 'item-youtube', platform: 'youtube', label: 'YouTube', url: links.youtube || 'https://youtube.com/@tonygiststv' },
        { id: 'item-twitter', platform: 'twitter', label: 'Twitter / X', url: links.twitter || 'https://twitter.com/tonygists1' },
        { id: 'item-facebook', platform: 'facebook', label: 'Facebook', url: links.facebook || 'https://facebook.com/tonygists' },
        { id: 'item-linkedin', platform: 'linkedin', label: 'LinkedIn', url: links.linkedin || 'https://linkedin.com/in/tonygists' },
        { id: 'item-instagram', platform: 'instagram', label: 'Instagram', url: links.instagram || 'https://instagram.com/tonygists' },
        { id: 'item-whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: '+2347058016223' },
        { id: 'item-github', platform: 'github', label: 'GitHub', url: links.github || 'https://github.com/tonygists' }
      ];
      modified = true;
    }

    if (modified && w.id) {
      // Async update in background to persist to Firestore
      setTimeout(() => {
        saveSidebarWidget({ ...w, content }).catch(() => {});
      }, 500);
    }

    return { ...w, content };
  }
  return w;
}

export async function fetchSidebarWidgets(): Promise<SidebarWidget[]> {
  try {
    const colRef = collection(db, 'sidebar_widgets');
    const snap = await getDocs(colRef);
    if (!snap.empty) {
      return snap.docs
        .map(d => sanitizeSidebarWidget({ ...d.data(), id: d.id } as SidebarWidget))
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    }

    // Try fallback collection name if any
    const snapAlt = await getDocs(collection(db, 'sidebarWidgets'));
    if (!snapAlt.empty) {
      return snapAlt.docs
        .map(d => sanitizeSidebarWidget({ ...d.data(), id: d.id } as SidebarWidget))
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    }

    return DEFAULT_SIDEBAR_WIDGETS;
  } catch (err) {
    console.warn("Could not fetch sidebar widgets from Firestore, using default widgets:", err);
    return DEFAULT_SIDEBAR_WIDGETS;
  }
}

export function subscribeToSidebarWidgets(callback: (widgets: SidebarWidget[]) => void): () => void {
  try {
    const colRef = collection(db, 'sidebar_widgets');
    return onSnapshot(colRef, (snapshot) => {
      if (!snapshot.empty) {
        const widgets = snapshot.docs
          .map(d => sanitizeSidebarWidget({ ...d.data(), id: d.id } as SidebarWidget))
          .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
        callback(widgets);
      } else {
        callback(DEFAULT_SIDEBAR_WIDGETS);
      }
    }, (error) => {
      console.warn("Snapshot error for sidebar_widgets:", error);
      callback(DEFAULT_SIDEBAR_WIDGETS);
    });
  } catch (err) {
    console.warn("Failed subscribing to sidebar widgets:", err);
    callback(DEFAULT_SIDEBAR_WIDGETS);
    return () => {};
  }
}

export async function saveSidebarWidget(widget: Partial<SidebarWidget> & { title: string, type: SidebarWidgetType }): Promise<string> {
  try {
    const id = widget.id || `widget_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const docRef = doc(db, 'sidebar_widgets', id);
    
    const dataToSave: SidebarWidget = {
      id,
      title: widget.title,
      type: widget.type,
      position: widget.position || 'right_sidebar',
      order: widget.order !== undefined ? widget.order : 10,
      isActive: widget.isActive !== undefined ? widget.isActive : true,
      displayRule: widget.displayRule || 'all',
      targetCategories: widget.targetCategories || [],
      targetTags: widget.targetTags || [],
      targetPages: widget.targetPages || [],
      excludePages: widget.excludePages || [],
      content: widget.content || {},
      createdAt: widget.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: widget.createdBy || auth.currentUser?.email || 'admin'
    };

    await setDoc(docRef, dataToSave, { merge: true });
    return id;
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, `sidebar_widgets/${widget.id || 'new'}`);
  }
}

export async function deleteSidebarWidget(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sidebar_widgets', id));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, `sidebar_widgets/${id}`);
  }
}

export async function toggleSidebarWidgetStatus(id: string, isActive: boolean): Promise<void> {
  try {
    const docRef = doc(db, 'sidebar_widgets', id);
    await updateDoc(docRef, {
      isActive,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, `sidebar_widgets/${id}`);
  }
}

export async function reorderSidebarWidgets(orderedIds: string[]): Promise<void> {
  try {
    const updates = orderedIds.map((id, index) => {
      const docRef = doc(db, 'sidebar_widgets', id);
      return updateDoc(docRef, {
        order: index + 1,
        updatedAt: new Date().toISOString()
      });
    });
    await Promise.all(updates);
  } catch (err) {
    console.warn("Error reordering sidebar widgets:", err);
  }
}

export async function fetchSidebarSettings(): Promise<SidebarSettings> {
  try {
    let fallback = DEFAULT_SIDEBAR_SETTINGS;
    if (typeof window !== 'undefined') {
      try {
        const local = localStorage.getItem('tonygists_sidebar_settings');
        if (local) fallback = { ...DEFAULT_SIDEBAR_SETTINGS, ...JSON.parse(local) };
      } catch {}
    }
    const docRef = doc(db, 'site_settings', 'sidebar_config');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const merged = { ...DEFAULT_SIDEBAR_SETTINGS, ...(snap.data() as SidebarSettings) };
      if (typeof window !== 'undefined') {
        try { localStorage.setItem('tonygists_sidebar_settings', JSON.stringify(merged)); } catch {}
      }
      return merged;
    }
    return fallback;
  } catch (err) {
    console.warn("Could not fetch sidebar settings, using default:", err);
    if (typeof window !== 'undefined') {
      try {
        const local = localStorage.getItem('tonygists_sidebar_settings');
        if (local) return { ...DEFAULT_SIDEBAR_SETTINGS, ...JSON.parse(local) };
      } catch {}
    }
    return DEFAULT_SIDEBAR_SETTINGS;
  }
}

export async function saveSidebarSettings(settings: Partial<SidebarSettings>): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      const local = localStorage.getItem('tonygists_sidebar_settings');
      const current = local ? JSON.parse(local) : DEFAULT_SIDEBAR_SETTINGS;
      const merged = { ...current, ...settings };
      localStorage.setItem('tonygists_sidebar_settings', JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('tonygists:sidebar-settings-updated', { detail: merged }));
    } catch {}
  }
  try {
    const docRef = doc(db, 'site_settings', 'sidebar_config');
    await setDoc(docRef, settings, { merge: true });
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, 'site_settings/sidebar_config');
  }
}

export async function seedDefaultSidebarWidgetsIfEmpty(): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'sidebar_widgets'));
    if (snap.empty) {
      for (const w of DEFAULT_SIDEBAR_WIDGETS) {
        await setDoc(doc(db, 'sidebar_widgets', w.id), w);
      }
    }
  } catch (e) {
    console.warn("Could not seed default sidebar widgets to Firestore:", e);
  }
}

// ==========================================
// SUPER ADMIN: SENT NEWSLETTERS HISTORY
// ==========================================

export const DEFAULT_SENT_NEWSLETTERS: SentNewsletter[] = [
  {
    id: 'nl_1725601200000',
    subject: 'TonyGists Tech Bulletin: Emerging AI Agents, Next.js 15 & High-Scale System Architecture',
    heading: 'TonyGists Weekly Technology Dispatch & Innovation Report',
    body: `Hello Innovators and Tech Enthusiasts,

Welcome to this week's edition of the Tonygists Technology Dispatch. In this issue, we dive into recent advancements in autonomous AI engineering agents, edge computing benchmarks, and scalable full-stack web architectures.

Key Highlights:
1. Deep Dive: Architectural considerations for enterprise web applications running in modern containerized edge networks.
2. Developer Toolkit: Recommended performance patterns and memory footprint optimizations for modern TypeScript stacks.
3. Security Advisory: Verifying digital intellectual property and preserving cryptographic evidence for online creative works.

Explore the complete technical breakdown, source code blueprints, and benchmark metrics on the Tonygists platform.

Thank you for being part of the Tonygists developer and media ecosystem. Feel free to reply to this email or reach out to our engineering hub for custom technical solutions.`,
    sender: 'Tonygists Digest <Digest@tonygists.name.ng>',
    fromEmail: 'Tonygists Digest <Digest@tonygists.name.ng>',
    sentAt: '2026-09-04T14:30:00.000Z',
    recipientCount: 1420,
    sentCount: 1418,
    failedCount: 2,
    status: 'Sent',
    category: 'techNews',
    sendToMode: 'entireAudience',
    bannerUrl: '/images/editorial/cloud-infra.jpg',
    buttonLabel: 'Read Full Articles on Tonygists',
    buttonUrl: 'https://www.tonygists.name.ng/blog',
    imageDeliveryMethod: 'embed',
    imagePosition: 'top',
    provider: 'resend',
    resendMessageId: 'msg_98b3f124a9102c',
    createdAt: '2026-09-04T14:30:00.000Z'
  },
  {
    id: 'nl_1725350400000',
    subject: 'Protect Your Creative Works: Tonygists Copyright Registration & Verification System Launched',
    heading: 'Independent Copyright Documentation and Online Verification Records',
    body: `Dear Creators, Authors, Developers, and Rights Holders,

We are proud to announce the official rollout of the Tonygists Copyright Documentation and Independent Verification Service.

Whether you are an author, musician, filmmaker, photographer, developer, designer, or digital publisher, you can now establish verifiable, immutable records of your creative works with verifiable online certificates and QR code lookup.

Highlights of the System:
• Document ownership details, creation metadata, and evidence securely.
• Obtain official Digital Certificates of Registration with unique verifiable document numbers.
• Public online verification lookup at www.tonygists.name.ng/copyright.
• Cryptographic checksums guarding against content spoofing and intellectual property theft.

Ensure your intellectual property is registered and documented before public dissemination.`,
    sender: 'Tonygists Digest <Digest@tonygists.name.ng>',
    fromEmail: 'Tonygists Digest <Digest@tonygists.name.ng>',
    sentAt: '2026-09-01T10:15:00.000Z',
    recipientCount: 1420,
    sentCount: 1420,
    failedCount: 0,
    status: 'Sent',
    category: 'allUpdates',
    sendToMode: 'entireAudience',
    bannerUrl: '/images/editorial/cybersecurity.jpg',
    buttonLabel: 'Explore Copyright Portal',
    buttonUrl: 'https://www.tonygists.name.ng/copyright',
    imageDeliveryMethod: 'embed',
    imagePosition: 'top',
    provider: 'resend',
    resendMessageId: 'msg_72a4e981b0451a',
    createdAt: '2026-09-01T10:15:00.000Z'
  },
  {
    id: 'nl_1725091200000',
    subject: 'Cybersecurity Alert: Guarding Source Code & Digital Assets Against Automated Scrapers',
    heading: 'Important Security Bulletin for Digital Creators and Engineering Teams',
    body: `Greetings Tech Leaders and Founders,

This security bulletin outlines key protective measures for digital publications, API endpoints, and intellectual property against unauthorized automated scrapers, prompt extraction attacks, and content spoofing.

Actionable Takeaways:
• Audit robots.txt declarations and configure server-side rate limits on public feeds.
• Monitor API key usage and rotate secrets regularly to prevent credential compromise.
• Maintain permanent timestamped records of original content publication.
• Apply cryptographic signatures to downloaded distribution binaries.

Read our complete breakdown and defensive best practices on the Tonygists Engineering Hub.`,
    sender: 'Tonygists Digest <Digest@tonygists.name.ng>',
    fromEmail: 'Tonygists Digest <Digest@tonygists.name.ng>',
    sentAt: '2026-08-28T09:00:00.000Z',
    recipientCount: 1390,
    sentCount: 1385,
    failedCount: 5,
    status: 'Partially Sent',
    category: 'techNews',
    sendToMode: 'entireAudience',
    buttonLabel: 'View Security Guidelines',
    buttonUrl: 'https://www.tonygists.name.ng/policies',
    provider: 'resend',
    resendMessageId: 'msg_55c3d219a7380f',
    createdAt: '2026-08-28T09:00:00.000Z'
  },
  {
    id: 'nl_1724659200000',
    subject: 'TonyGists Mobile & Webmail Suite Update: Offline Resilient Email Client Preview',
    heading: 'New Application Directory Release: Secure Webmail & Client Communications',
    body: `Hello Members,

We have updated the TonyGists Applications Directory with our new offline-resilient webmail client designed for managing support tickets, customer inquiries, and broadcast dispatches.

Key improvements:
• Native offline caching with biometric security support.
• Reduced memory usage during mailbox synchronization.
• Direct integration with TonyGists Portal newsletters and RSS feeds.

Check out the Applications Directory on the portal to download the updated build or preview the online demo.`,
    sender: 'Tonygists Digest <Digest@tonygists.name.ng>',
    fromEmail: 'Tonygists Digest <Digest@tonygists.name.ng>',
    sentAt: '2026-08-23T16:45:00.000Z',
    recipientCount: 1375,
    sentCount: 1375,
    failedCount: 0,
    status: 'Sent',
    category: 'allUpdates',
    sendToMode: 'entireAudience',
    buttonLabel: 'View Applications Directory',
    buttonUrl: 'https://www.tonygists.name.ng/products',
    provider: 'resend',
    resendMessageId: 'msg_31f8b664d9014b',
    createdAt: '2026-08-23T16:45:00.000Z'
  }
];

export async function fetchSentNewsletters(): Promise<SentNewsletter[]> {
  try {
    // 1. Try fetching from server-side API first for speed and authority
    try {
      const headers = await getAdminAuthHeaders(false);
      const res = await fetchApiWithWorkerFallback('/api/newsletter/sent', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.sentNewsletters) && data.sentNewsletters.length > 0) {
          return data.sentNewsletters.sort((a: SentNewsletter, b: SentNewsletter) => {
            const tA = new Date(a.sentAt || a.createdAt || 0).getTime();
            const tB = new Date(b.sentAt || b.createdAt || 0).getTime();
            return tB - tA;
          });
        }
      }
    } catch (apiErr) {
      // API call failed, continue to Firestore
    }

    // 2. Query Firestore directly
    const colRef = collection(db, 'sentNewsletters');
    const snap = await getDocs(colRef);
    if (!snap.empty) {
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id } as SentNewsletter));
      return list.sort((a, b) => {
        const tA = new Date(a.sentAt || a.createdAt || 0).getTime();
        const tB = new Date(b.sentAt || b.createdAt || 0).getTime();
        return tB - tA;
      });
    }

    // 3. Fallback: Aggregate from newsletterLogs if any exists
    try {
      const logsSnap = await getDocs(collection(db, 'newsletterLogs'));
      if (!logsSnap.empty) {
        const logs = logsSnap.docs.map(d => d.data());
        const groupedMap = new Map<string, any[]>();
        logs.forEach(l => {
          const key = l.newsletterId || l.subject || 'unknown';
          if (!groupedMap.has(key)) groupedMap.set(key, []);
          groupedMap.get(key)!.push(l);
        });

        const aggregated: SentNewsletter[] = [];
        groupedMap.forEach((items, key) => {
          const first = items[0];
          const sentCount = items.filter(i => i.status === 'sent' || i.status === 'delivered').length;
          const failedCount = items.filter(i => i.status === 'failed').length;
          const status = failedCount === 0 && sentCount > 0 ? 'Sent' : (sentCount > 0 ? 'Partially Sent' : 'Failed');
          aggregated.push({
            id: key,
            subject: first.subject || 'Newsletter Campaign',
            heading: first.heading || first.subject,
            body: first.body || '',
            sender: first.sender || 'Tonygists Admin <tonygists@gmail.com>',
            fromEmail: first.fromEmail || 'TonyGists Media and Technology Hub <onboarding@resend.dev>',
            sentAt: first.sentAt || first.createdAt || new Date().toISOString(),
            recipientCount: items.length,
            sentCount,
            failedCount,
            status,
            category: first.category || 'allUpdates',
            sendToMode: first.sendToMode || 'entireAudience',
            bannerUrl: first.bannerUrl || null,
            buttonLabel: first.buttonLabel || null,
            buttonUrl: first.buttonUrl || null,
            provider: first.provider || 'resend'
          });
        });

        if (aggregated.length > 0) {
          return aggregated.sort((a, b) => new Date(b.sentAt || 0).getTime() - new Date(a.sentAt || 0).getTime());
        }
      }
    } catch (aggErr) {
      // Continue to default fallback
    }

    return DEFAULT_SENT_NEWSLETTERS;
  } catch (error) {
    console.warn("fetchSentNewsletters error, using default:", error);
    return DEFAULT_SENT_NEWSLETTERS;
  }
}

export async function saveSentNewsletter(data: Partial<SentNewsletter> & { id: string }): Promise<void> {
  try {
    const docRef = doc(db, 'sentNewsletters', data.id);
    await setDoc(docRef, {
      ...data,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.error("Error saving sent newsletter:", err);
  }
}

export async function deleteSentNewsletter(id: string): Promise<void> {
  try {
    try {
      const headers = await getAdminAuthHeaders(false);
      await fetchApiWithWorkerFallback(`/api/newsletter/sent/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers
      });
    } catch (apiErr) {
      // Continue to Firestore delete
    }
    const docRef = doc(db, 'sentNewsletters', id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error("Error deleting sent newsletter:", err);
  }
}

// Newsletter Draft Helpers
export async function fetchNewsletterDrafts(): Promise<any[]> {
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/drafts', { headers });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.drafts)) {
        return data.drafts;
      }
    }
  } catch (err) {
    console.warn("fetchNewsletterDrafts API error, fallback to local storage:", err);
  }

  try {
    const saved = localStorage.getItem('tonygists_newsletter_drafts');
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {}

  return [];
}

export async function saveNewsletterDraft(draft: any): Promise<any> {
  const draftId = draft.id || `draft_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const record = {
    ...draft,
    id: draftId,
    updatedAt: new Date().toISOString()
  };

  // Try saving to server first
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify(record)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.draft) {
        // Also sync local storage
        try {
          const drafts = await fetchNewsletterDrafts();
          const filtered = drafts.filter(d => d.id !== draftId);
          localStorage.setItem('tonygists_newsletter_drafts', JSON.stringify([data.draft, ...filtered]));
        } catch (e) {}
        return data.draft;
      }
    }
  } catch (err) {
    console.warn("saveNewsletterDraft API error, saving to local storage only:", err);
  }

  // Local storage fallback
  try {
    const saved = localStorage.getItem('tonygists_newsletter_drafts');
    const drafts = saved ? JSON.parse(saved) : [];
    const filtered = drafts.filter((d: any) => d.id !== draftId);
    const updated = [record, ...filtered];
    localStorage.setItem('tonygists_newsletter_drafts', JSON.stringify(updated));
  } catch (e) {}

  return record;
}

export async function deleteNewsletterDraft(id: string): Promise<void> {
  try {
    const headers = await getAdminAuthHeaders(false);
    await fetchApiWithWorkerFallback(`/api/newsletter/drafts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers
    });
  } catch (err) {
    console.warn("deleteNewsletterDraft API error:", err);
  }

  try {
    const saved = localStorage.getItem('tonygists_newsletter_drafts');
    if (saved) {
      const drafts = JSON.parse(saved);
      const filtered = drafts.filter((d: any) => d.id !== id);
      localStorage.setItem('tonygists_newsletter_drafts', JSON.stringify(filtered));
    }
  } catch (e) {}
}

// ============================================================================
// 20. NEWSLETTER BATCH SENDING SERVICES (CLIENT-SIDE BACKGROUND TASK ADAPTERS)
// ============================================================================

// ==================== NEWSLETTER BATCH CLIENT API & DATA ENGINE ====================

// In-memory registry of active batch jobs progress
const activeBatchJobsProgress = new Map<string, NewsletterBatchJobProgress>();

export function normalizeBatchRecord(raw: any, defaultIndex: number = 1): NewsletterBatch {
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

  let recipients: NewsletterBatchRecipient[] = [];
  if (Array.isArray(raw.recipients)) {
    recipients = raw.recipients.map((rec: any, idx: number) => {
      if (typeof rec === 'string') {
        return {
          email: rec,
          serialNumber: startPosition + idx,
          status: 'sent' as const,
          sentAt: raw.createdAt || raw.date || 'Not available',
          messageId: 'Not available'
        };
      }
      return {
        email: rec?.email || 'Not available',
        serialNumber: Number(rec?.serialNumber ?? (startPosition + idx)),
        status: (rec?.status || (rec?.error ? 'failed' : 'sent')) as any,
        sentAt: rec?.sentAt || rec?.date || raw.createdAt || 'Not available',
        error: rec?.error || undefined,
        messageId: rec?.messageId || rec?.resendMessageId || undefined,
        name: rec?.name || ''
      };
    });
  }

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
  const deliveredCount = Number(raw.deliveredCount ?? recipients.filter(r => r.status === 'delivered').length);

  let rawStatus = String(raw.status || '').toLowerCase();
  let status: NewsletterBatch['status'] = 'completed';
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

  return {
    id,
    campaignId,
    batchCampaignId: raw.batchCampaignId || undefined,
    batchNumber,
    totalBatches: typeof raw.totalBatches === 'number' ? raw.totalBatches : undefined,
    startPosition,
    endPosition,
    requestedCount,
    actualRecipientCount,
    status,
    createdAt: raw.createdAt || raw.date || new Date().toISOString(),
    startedAt: raw.startedAt || raw.createdAt || undefined,
    completedAt: raw.completedAt || raw.date || raw.createdAt || undefined,
    nextBatchAtUtc: raw.nextBatchAtUtc || null,
    batchIntervalMinutes: typeof raw.batchIntervalMinutes === 'number' ? raw.batchIntervalMinutes : undefined,
    maxRetries: typeof raw.maxRetries === 'number' ? raw.maxRetries : undefined,
    successfulCount,
    deliveredCount,
    failedCount,
    skippedCount,
    pendingCount,
    totalCandidatesCount: typeof raw.totalCandidatesCount === 'number' ? raw.totalCandidatesCount : undefined,
    eligibleCount: typeof raw.eligibleCount === 'number' ? raw.eligibleCount : undefined,
    unsubscribedExcludedCount: typeof raw.unsubscribedExcludedCount === 'number' ? raw.unsubscribedExcludedCount : undefined,
    preExcludedCount: typeof raw.preExcludedCount === 'number' ? raw.preExcludedCount : undefined,
    recipients,
    failedRecipients,
    errorSummary: raw.errorSummary || undefined,
    category: raw.category || 'allUpdates',
    subject: raw.subject || '',
    heading: raw.heading || raw.subject || '',
    body: raw.body || '',
    bannerUrl: raw.bannerUrl || null,
    buttonLabel: raw.buttonLabel || null,
    buttonUrl: raw.buttonUrl || null,
    emailImages: Array.isArray(raw.emailImages) ? raw.emailImages : undefined,
    attachments: Array.isArray(raw.attachments) ? raw.attachments : undefined,
    imageDeliveryMethod: raw.imageDeliveryMethod || undefined,
    imagePosition: raw.imagePosition || undefined,
    // Compatibility aliases
    startSerial: startPosition,
    endSerial: endPosition,
    totalRequested: requestedCount,
    sentCount: successfulCount,
    date: raw.createdAt || raw.date || new Date().toISOString(),
    serialRange: `#${startPosition}–#${endPosition}`
  };
}

export function deriveCampaignKey(heading?: string, subject?: string): string {
  const text = (heading || subject || 'default_campaign').trim().toLowerCase();
  const clean = text.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return clean ? `hdg_${clean.substring(0, 60)}` : 'TG-NEWSLETTER-2026';
}

export interface ParsedRangeResult {
  isExplicitRange: boolean;
  startSerial: number;
  endSerial: number;
  requestedCount: number;
  displayText: string;
  isValid: boolean;
  error?: string;
}

export function parseRangeInput(
  rawInput: string | number,
  currentCursor: number,
  totalSubscribers: number
): ParsedRangeResult {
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

export async function fetchNewsletterBatchState(
  category: string = 'allUpdates',
  campaignId: string = 'TG-NEWSLETTER-2026',
  heading?: string,
  subject?: string
): Promise<NewsletterBatchState> {
  const effectiveKey = (heading || subject) ? deriveCampaignKey(heading, subject) : campaignId;
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/state?category=${encodeURIComponent(category)}&campaignId=${encodeURIComponent(effectiveKey)}&heading=${encodeURIComponent(heading || '')}&subject=${encodeURIComponent(subject || '')}`, {
      headers
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        const total = typeof data.totalSubscribers === 'number' ? data.totalSubscribers : 0;
        const highest = data.highestCompletedPosition ?? data.lastSuccessfullyProcessedSerial ?? 0;
        const remaining = data.remainingSubscribers !== undefined ? data.remainingSubscribers : Math.max(0, total - highest);
        return {
          campaignId: data.campaignId || effectiveKey,
          category: data.category || category,
          totalSubscribers: total,
          totalCandidatesCount: typeof data.totalCandidatesCount === 'number' ? data.totalCandidatesCount : total,
          unsubscribedExcludedCount: typeof data.unsubscribedExcludedCount === 'number' ? data.unsubscribedExcludedCount : 0,
          lastSuccessfullyProcessedSerial: highest,
          highestCompletedPosition: highest,
          nextStartingSerial: data.nextStartingSerial || (highest + 1),
          remainingSubscribers: remaining,
          isCompleted: data.isCompleted !== undefined ? data.isCompleted : (total > 0 && remaining <= 0),
          activeCampaignPlan: data.activeCampaignPlan || null
        };
      }
    }
  } catch (err) {
    console.warn("Server batch state fetch failed, falling back to local calculation:", err);
  }

  // Local fallback using canonical active eligibility and email deduplication
  const subs = await fetchSubscribers();
  const seenEmails = new Set<string>();
  let unsubscribedExcludedCount = 0;
  let totalCandidatesCount = 0;
  const activeSubs = subs.filter(s => {
    if (!s) return false;
    const cleanEmail = normalizeNewsletterEmail(s.email);
    if (!cleanEmail || !cleanEmail.includes('@') || seenEmails.has(cleanEmail)) return false;
    seenEmails.add(cleanEmail);
    totalCandidatesCount++;
    if (!evaluateNewsletterRecipientEligibility(cleanEmail, { subscriberRecord: s }).eligible) {
      unsubscribedExcludedCount++;
      return false;
    }
    if (category === 'all' || category === 'All' || category === 'allUpdates' || !s.preferences) return true;
    return (s.preferences as any)[category] !== false;
  });

  const totalSubscribers = activeSubs.length;
  const lastProcessedKey = `tonygists_newsletter_batch_last_${effectiveKey}_${category}`;
  const lastProcessed = Math.min(
    totalSubscribers,
    Number(localStorage.getItem(lastProcessedKey) || localStorage.getItem(`tonygists_newsletter_batch_last_${category}`) || '0')
  );
  
  const nextStartingSerial = totalSubscribers > 0 ? lastProcessed + 1 : 1;
  const remainingSubscribers = Math.max(0, totalSubscribers - lastProcessed);
  const isCompleted = totalSubscribers > 0 && remainingSubscribers <= 0;

  return {
    campaignId: effectiveKey,
    category,
    totalSubscribers,
    totalCandidatesCount,
    unsubscribedExcludedCount,
    lastSuccessfullyProcessedSerial: lastProcessed,
    highestCompletedPosition: lastProcessed,
    nextStartingSerial,
    remainingSubscribers,
    isCompleted
  };
}

export async function prepareNewsletterBatch(
  rangeInputOrQty: string | number,
  category: string = 'allUpdates',
  campaignId: string = 'TG-NEWSLETTER-2026',
  heading?: string,
  subject?: string
): Promise<any> {
  const effectiveKey = (heading || subject) ? deriveCampaignKey(heading, subject) : campaignId;
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/batches/prepare', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        rangeInput: String(rangeInputOrQty),
        quantity: typeof rangeInputOrQty === 'number' ? rangeInputOrQty : undefined,
        category,
        campaignId: effectiveKey,
        heading,
        subject
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        return {
          ...data,
          cappedQuantity: data.cappedQuantity ?? data.actualRecipientCount ?? (data.recipients ? data.recipients.length : 0),
          actualRecipientCount: data.actualRecipientCount ?? data.cappedQuantity ?? (data.recipients ? data.recipients.length : 0)
        };
      }
    }
  } catch (err) {
    console.warn("Server prepare batch failed, attempting client-side fallback:", err);
  }

  // Client-side fallback calculation
  const state = await fetchNewsletterBatchState(category, effectiveKey, heading, subject);
  const subs = await fetchSubscribers();
  const seenEmails = new Set<string>();
  let unsubscribedExcludedCount = 0;
  let totalCandidatesCount = 0;
  const activeSubs = subs.filter(s => {
    if (!s) return false;
    const cleanEmail = normalizeNewsletterEmail(s.email);
    if (!cleanEmail || !cleanEmail.includes('@') || seenEmails.has(cleanEmail)) return false;
    seenEmails.add(cleanEmail);
    totalCandidatesCount++;
    if (!evaluateNewsletterRecipientEligibility(cleanEmail, { subscriberRecord: s }).eligible) {
      unsubscribedExcludedCount++;
      return false;
    }
    if (category === 'all' || category === 'All' || category === 'allUpdates' || !s.preferences) return true;
    return (s.preferences as any)[category] !== false;
  });

  // Sort deterministically
  activeSubs.sort((a, b) => {
    const tA = parseToMs(a.subscribedAt || a.createdAt);
    const tB = parseToMs(b.subscribedAt || b.createdAt);
    if (tA !== tB) return tA - tB;
    return (a.email || '').localeCompare(b.email || '');
  });

  const totalSubscribers = activeSubs.length;
  const parsed = parseRangeInput(rangeInputOrQty, state.highestCompletedPosition, totalSubscribers);

  if (!parsed.isValid) {
    return {
      success: false,
      error: parsed.error || "Invalid range specified."
    };
  }

  const startSerial = parsed.startSerial;
  const endSerial = Math.min(parsed.endSerial, totalSubscribers);

  if (startSerial > totalSubscribers) {
    return {
      success: true,
      campaignId: effectiveKey,
      category,
      startSerial: totalSubscribers,
      endSerial: totalSubscribers,
      requestedQuantity: parsed.requestedCount,
      cappedQuantity: 0,
      actualRecipientCount: 0,
      totalCandidatesCount,
      eligibleCount: totalSubscribers,
      unsubscribedExcludedCount,
      preExcludedCount: unsubscribedExcludedCount,
      remainingSubscribers: 0,
      remainingAfterThisBatch: 0,
      isExceedingRemaining: false,
      displayText: `All ${totalSubscribers} subscribers have been sent to for this heading.`,
      recipientsPreview: [],
      recipients: [],
      isCompleted: true
    };
  }

  const slice = activeSubs.slice(startSerial - 1, endSerial);
  const recipients = slice.map((sub, idx) => ({
    email: sub.email,
    serialNumber: startSerial + idx,
    status: 'pending',
    name: sub.name || ''
  }));

  return {
    success: true,
    campaignId: effectiveKey,
    category,
    startSerial,
    endSerial,
    requestedQuantity: parsed.requestedCount,
    cappedQuantity: recipients.length,
    actualRecipientCount: recipients.length,
    totalCandidatesCount,
    eligibleCount: totalSubscribers,
    unsubscribedExcludedCount,
    preExcludedCount: unsubscribedExcludedCount,
    remainingSubscribers: state.remainingSubscribers,
    remainingAfterThisBatch: Math.max(0, state.remainingSubscribers - recipients.length),
    displayText: parsed.displayText,
    isExplicitRange: parsed.isExplicitRange,
    recipientsPreview: recipients.slice(0, 50),
    recipients,
    isCompleted: false
  };
}

export async function startNewsletterBatchJob(payload: {
  subject: string;
  heading: string;
  body: string;
  bannerUrl: string;
  buttonLabel: string;
  buttonUrl: string;
  category: string;
  campaignId?: string;
  emailImages: any[];
  imageDeliveryMethod: string;
  imagePosition: string;
  startSerial: number;
  endSerial: number;
  quantity?: number;
  requestedQuantity?: number;
}): Promise<{
  success: boolean;
  jobId: string;
  batchNumber?: number;
  startSerial?: number;
  endSerial?: number;
  recipientCount?: number;
  error?: string;
}> {
  const campaignId = payload.campaignId || 'TG-NEWSLETTER-2026';
  const qty = payload.quantity !== undefined ? payload.quantity : (payload.requestedQuantity || (payload.endSerial - payload.startSerial + 1));

  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/batches/start', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...payload,
        campaignId,
        requestedQuantity: qty
      })
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.success) {
        return {
          success: true,
          jobId: data.jobId || data.batchId,
          batchNumber: data.batchNumber,
          startSerial: data.startSerial,
          endSerial: data.endSerial,
          recipientCount: data.recipientCount
        };
      } else {
        return { success: false, jobId: '', error: data?.error || 'Failed to start batch.' };
      }
    } else {
      const err = await res.json().catch(() => ({}));
      return { success: false, jobId: '', error: err.error || `Server responded with status ${res.status}` };
    }
  } catch (err: any) {
    console.warn("Server batch start failed, falling back to local sequential dispatch:", err);
  }

  // Local sequential dispatch fallback
  const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const progress: NewsletterBatchJobProgress = {
    id: jobId,
    batchId: jobId,
    campaignId,
    startPosition: payload.startSerial,
    endPosition: payload.endSerial,
    sentCount: 0,
    totalRequested: qty,
    failedCount: 0,
    remaining: qty,
    isCompleted: false,
    status: 'sending'
  };
  activeBatchJobsProgress.set(jobId, progress);

  (async () => {
    try {
      const batchData = await prepareNewsletterBatch(qty, payload.category, campaignId);
      const recipients: any[] = batchData.recipients || [];
      const latestSubs = await fetchSubscribers();
      const blockedSet = buildCombinedSuppressionSet(null, latestSubs);
      const recipientResults: any[] = [];
      const failedList: any[] = [];
      let skippedCount = 0;

      for (let i = 0; i < recipients.length; i++) {
        const item = recipients[i];
        const email = typeof item === 'string' ? item : item.email;
        const cleanEmail = normalizeNewsletterEmail(email);
        const serialNumber = typeof item === 'string' ? (payload.startSerial + i) : item.serialNumber;

        if (blockedSet.has(cleanEmail)) {
          skippedCount++;
          recipientResults.push({
            email,
            serialNumber,
            status: 'skipped',
            error: 'Excluded: Unsubscribed from newsletter'
          });
          progress.remaining = Math.max(0, qty - (progress.sentCount + progress.failedCount + skippedCount));
          activeBatchJobsProgress.set(jobId, { ...progress });
          continue;
        }

        try {
          const sendHeaders = await getAdminAuthHeaders(true);
          const res = await fetchApiWithWorkerFallback('/api/newsletter/send', {
            method: 'POST',
            headers: sendHeaders,
            body: JSON.stringify({
              subject: payload.subject,
              heading: payload.heading,
              body: payload.body,
              bannerUrl: payload.bannerUrl,
              buttonLabel: payload.buttonLabel,
              buttonUrl: payload.buttonUrl,
              sendToMode: 'specificEmail',
              specificRecipientEmail: email,
              emailImages: payload.emailImages,
              imageDeliveryMethod: payload.imageDeliveryMethod,
              imagePosition: payload.imagePosition
            })
          });

          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.success) {
            progress.sentCount++;
            recipientResults.push({
              email,
              serialNumber,
              status: 'sent',
              sentAt: new Date().toISOString(),
              messageId: data?.logs?.[0]?.resendMessageId || data?.messageId || undefined
            });
          } else if (data?.error === BLOCKED_UNSUBSCRIBED_WARNING || data?.blockedUnsubscribedEmails?.length) {
            skippedCount++;
            recipientResults.push({
              email,
              serialNumber,
              status: 'skipped',
              error: 'Excluded: Unsubscribed from newsletter'
            });
          } else {
            const errMsg = data?.error || data?.message || 'Provider dispatch rejected';
            progress.failedCount++;
            recipientResults.push({
              email,
              serialNumber,
              status: 'failed',
              error: errMsg
            });
            failedList.push({ email, serialNumber, error: errMsg });
          }
        } catch (sendErr: any) {
          const errMsg = sendErr?.message || 'Network exception';
          progress.failedCount++;
          recipientResults.push({
            email,
            serialNumber,
            status: 'failed',
            error: errMsg
          });
          failedList.push({ email, serialNumber, error: errMsg });
        }

        progress.remaining = Math.max(0, qty - (progress.sentCount + progress.failedCount + skippedCount));
        activeBatchJobsProgress.set(jobId, { ...progress });
        await new Promise(r => setTimeout(r, 200));
      }

      progress.isCompleted = true;
      progress.remaining = 0;
      progress.status = progress.failedCount > 0 ? 'partially_completed' : 'completed';
      activeBatchJobsProgress.set(jobId, { ...progress });

      // Save the last processed serial number
      if (progress.sentCount + skippedCount > 0) {
        const lastProcessedKey = `tonygists_newsletter_batch_last_${campaignId}_${payload.category}`;
        localStorage.setItem(lastProcessedKey, String(payload.startSerial + progress.sentCount + skippedCount - 1));
      }

      // Save job in history
      const historyKey = 'tonygists_newsletter_batch_history';
      const rawHistory = localStorage.getItem(historyKey);
      const currentHistory = rawHistory ? JSON.parse(rawHistory) : [];
      
      const historyItem = normalizeBatchRecord({
        id: jobId,
        campaignId,
        category: payload.category,
        batchNumber: currentHistory.length + 1,
        startPosition: payload.startSerial,
        endPosition: payload.endSerial,
        requestedCount: qty,
        actualRecipientCount: recipients.length,
        successfulCount: progress.sentCount,
        failedCount: progress.failedCount,
        skippedCount,
        unsubscribedExcludedCount: (batchData.unsubscribedExcludedCount || 0) + skippedCount,
        preExcludedCount: batchData.unsubscribedExcludedCount || 0,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        status: progress.status,
        recipients: recipientResults,
        failedRecipients: failedList,
        subject: payload.subject,
        heading: payload.heading,
        body: payload.body,
        bannerUrl: payload.bannerUrl,
        buttonLabel: payload.buttonLabel,
        buttonUrl: payload.buttonUrl
      });

      localStorage.setItem(historyKey, JSON.stringify([historyItem, ...currentHistory]));

    } catch (err) {
      console.error("Batch job processing error:", err);
      progress.isCompleted = true;
      activeBatchJobsProgress.set(jobId, { ...progress });
    }
  })();

  return { success: true, jobId };
}

export async function fetchBatchJobStatus(jobId: string): Promise<NewsletterBatchJobProgress | null> {
  // Check local map first
  const localJob = activeBatchJobsProgress.get(jobId);
  if (localJob) return localJob;

  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/jobs/${encodeURIComponent(jobId)}`, { headers });
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.progress) {
        return data.progress;
      }
    }
  } catch (e) {
    console.warn("fetchBatchJobStatus server check warning:", e);
  }

  return null;
}

export async function fetchNewsletterBatchHistory(): Promise<NewsletterBatch[]> {
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/batches/history', { headers });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success && Array.isArray(data.history)) {
        return data.history.map((b: any, idx: number) => normalizeBatchRecord(b, data.history.length - idx));
      }
    }
  } catch (err) {
    console.warn("Server batch history query failed, checking local storage:", err);
  }

  // Local storage fallback
  try {
    const rawHistory = localStorage.getItem('tonygists_newsletter_batch_history');
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory);
      if (Array.isArray(parsed)) {
        return parsed.map((b: any, idx: number) => normalizeBatchRecord(b, parsed.length - idx));
      }
    }
  } catch (e) {
    console.warn("Error parsing local batch history:", e);
  }

  return [];
}

export async function fetchNewsletterBatchDetail(batchId: string): Promise<NewsletterBatch | null> {
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/${encodeURIComponent(batchId)}`, { headers });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.batch) {
        return normalizeBatchRecord(data.batch);
      }
    }
  } catch (err) {
    console.warn("Server batch detail query failed, checking local storage:", err);
  }

  const all = await fetchNewsletterBatchHistory();
  const matched = all.find(b => b.id === batchId);
  return matched ? normalizeBatchRecord(matched) : null;
}

export async function retryFailedBatchRecipients(batchId: string): Promise<{ newlySentCount: number; remainingFailedCount: number }> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/${encodeURIComponent(batchId)}/retry`, {
      method: 'POST',
      headers
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        return {
          newlySentCount: data.newlySentCount || 0,
          remainingFailedCount: data.remainingFailedCount || 0
        };
      }
    }
  } catch (err) {
    console.warn("Server retry batch failed, executing local retry:", err);
  }

  // Local fallback retry
  const history = await fetchNewsletterBatchHistory();
  const itemIndex = history.findIndex(h => h.id === batchId);
  if (itemIndex === -1) return { newlySentCount: 0, remainingFailedCount: 0 };

  const item = history[itemIndex];
  const failed: any[] = item.failedRecipients || [];
  if (failed.length === 0) return { newlySentCount: 0, remainingFailedCount: 0 };

  const latestSubs = await fetchSubscribers();
  const blockedSet = buildCombinedSuppressionSet(null, latestSubs);
  const stillFailed: any[] = [];
  let newlySentCount = 0;
  let newlySkippedCount = 0;

  for (const f of failed) {
    const email = typeof f === 'string' ? f : f.email;
    const cleanEmail = normalizeNewsletterEmail(email);
    const serialNumber = typeof f === 'string' ? item.startPosition : f.serialNumber;
    if (blockedSet.has(cleanEmail)) {
      newlySkippedCount++;
      const rIdx = item.recipients.findIndex(r => normalizeNewsletterEmail(r.email) === cleanEmail);
      if (rIdx !== -1) {
        item.recipients[rIdx].status = 'skipped';
        item.recipients[rIdx].error = 'Excluded: Unsubscribed from newsletter';
      }
      continue;
    }
    try {
      const retryHeaders = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback('/api/newsletter/send', {
        method: 'POST',
        headers: retryHeaders,
        body: JSON.stringify({
          subject: (item as any).subject || "TonyGists Media Update",
          heading: (item as any).heading || "Newsletter Update",
          body: (item as any).body || "Newsletter update",
          bannerUrl: (item as any).bannerUrl,
          buttonLabel: (item as any).buttonLabel,
          buttonUrl: (item as any).buttonUrl,
          sendToMode: 'specificEmail',
          specificRecipientEmail: email,
          emailImages: (item as any).emailImages || [],
          imageDeliveryMethod: (item as any).imageDeliveryMethod || 'embed',
          imagePosition: (item as any).imagePosition || 'top'
        })
      });

      const retryData = await res.json().catch(() => ({}));
      if (res.ok && retryData?.success) {
        newlySentCount++;
        const rIdx = item.recipients.findIndex(r => r.email === email);
        if (rIdx !== -1) {
          item.recipients[rIdx].status = 'sent';
          item.recipients[rIdx].sentAt = new Date().toISOString();
        }
      } else if (retryData?.error === BLOCKED_UNSUBSCRIBED_WARNING || retryData?.blockedUnsubscribedEmails?.length) {
        newlySkippedCount++;
        const rIdx = item.recipients.findIndex(r => r.email === email);
        if (rIdx !== -1) {
          item.recipients[rIdx].status = 'skipped';
          item.recipients[rIdx].error = 'Excluded: Unsubscribed from newsletter';
        }
      } else {
        stillFailed.push({ email, serialNumber, error: retryData?.error || 'Retry failed' });
      }
    } catch {
      stillFailed.push({ email, serialNumber, error: 'Retry network error' });
    }
    await new Promise(r => setTimeout(r, 200));
  }

  item.successfulCount += newlySentCount;
  item.skippedCount = (item.skippedCount || 0) + newlySkippedCount;
  item.failedCount = stillFailed.length;
  item.failedRecipients = stillFailed;
  item.status = stillFailed.length === 0 ? 'completed' : 'partially_completed';

  history[itemIndex] = item;
  localStorage.setItem('tonygists_newsletter_batch_history', JSON.stringify(history));

  return { newlySentCount, remainingFailedCount: stillFailed.length };
}

export async function pauseNewsletterBatch(batchId: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/${encodeURIComponent(batchId)}/pause`, {
      method: 'POST',
      headers
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, message: data.message };
    }
    const err = await res.json().catch(() => ({}));
    return { success: false, error: err.error || 'Failed to pause batch' };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function resumeNewsletterBatch(batchId: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/${encodeURIComponent(batchId)}/resume`, {
      method: 'POST',
      headers
    });
    if (res.ok) {
      const data = await res.json();
      return { success: true, message: data.message };
    }
    const err = await res.json().catch(() => ({}));
    return { success: false, error: err.error || 'Failed to resume batch' };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function resetNewsletterBatchState(category: string = 'allUpdates', serial: number = 0, campaignId: string = 'TG-NEWSLETTER-2026'): Promise<void> {
  try {
    const headers = await getAdminAuthHeaders(true);
    await fetchApiWithWorkerFallback('/api/newsletter/batches/reset', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        category,
        campaignId,
        resetToSerial: serial
      })
    });
  } catch (err) {
    console.warn("Server reset call warning:", err);
  }

  // Local storage update
  const lastProcessedKey = `tonygists_newsletter_batch_last_${campaignId}_${category}`;
  localStorage.setItem(lastProcessedKey, String(serial));
  localStorage.setItem(`tonygists_newsletter_batch_last_${category}`, String(serial));
}

// ============================================================================
// 21. NEWSLETTER SCHEDULING & ANALYTICS API CLIENTS
// ============================================================================

export async function cancelNewsletterBatch(batchId: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(`/api/newsletter/batches/${encodeURIComponent(batchId)}/cancel`, {
      method: 'POST',
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return { success: true, message: data.message };
    }
    return { success: false, error: data?.error || 'Failed to cancel batch' };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function startMultiBatchCampaignPlan(payload: {
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  category?: string;
  campaignId?: string;
  emailImages?: any[];
  attachments?: NewsletterAttachment[];
  imageDeliveryMethod?: string;
  imagePosition?: string;
  batchSize: number;
  batchIntervalMinutes?: number;
  startSerial?: number;
  endSerial?: number;
  maxRetries?: number;
}): Promise<{
  success: boolean;
  plan?: MultiBatchCampaignPlan;
  firstBatchId?: string;
  message?: string;
  error?: string;
}> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/batches/start-plan', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return {
        success: true,
        plan: data.plan,
        firstBatchId: data.firstBatchId || data.jobId,
        message: data.message
      };
    }
    return { success: false, error: data?.error || `Server responded with status ${res.status}` };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function fetchMultiBatchCampaignPlans(): Promise<MultiBatchCampaignPlan[]> {
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/batches/campaigns', { headers });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data?.success && Array.isArray(data.campaigns)) {
        return data.campaigns;
      }
    }
  } catch (err) {
    console.warn('fetchMultiBatchCampaignPlans warning:', err);
  }
  return [];
}

export async function controlMultiBatchCampaignPlan(
  planId: string,
  action: 'pause' | 'resume' | 'cancel' | 'retry-failed'
): Promise<{ success: boolean; plan?: MultiBatchCampaignPlan; message?: string; error?: string }> {
  try {
    const headers = await getAdminAuthHeaders(true);
    const res = await fetchApiWithWorkerFallback(
      `/api/newsletter/batches/campaigns/${encodeURIComponent(planId)}/${action}`,
      { method: 'POST', headers }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return { success: true, plan: data.plan, message: data.message };
    }
    return { success: false, error: data?.error || `Action ${action} failed (HTTP ${res.status})` };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export async function retryScheduledCampaignFailed(id: string): Promise<{
  campaign: ScheduledNewsletter;
  broadcast?: any;
  message?: string;
}> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/retry-failed`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to retry failed recipients (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, broadcast: data.broadcast, message: data.message };
}

export interface ScheduledNewsletterInput {
  title: string;
  subject: string;
  heading?: string;
  body: string;
  category?: string;
  sendToMode?: 'entireAudience' | 'specificEmail' | 'batch' | 'education';
  specificRecipientEmail?: string;
  excludedEducationEmails?: string[];
  selectedEducationEmails?: string[];
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: any[];
  attachments?: NewsletterAttachment[];
  imageDeliveryMethod?: 'embed' | 'attach' | 'both';
  imagePosition?: 'top' | 'middle' | 'bottom';
  scheduleMode?: 'immediate' | 'scheduled';
  scheduledDate?: string;
  scheduledTime?: string;
  timezone?: string;
  recurrence?: NewsletterScheduleRecurrence;
  batchSize?: number;
  batchIntervalMinutes?: number;
  maxRetries?: number;
  startSerial?: number;
  endSerial?: number;
  saveAsDraft?: boolean;
  reschedule?: boolean;
  status?: NewsletterScheduleStatus;
  keepStatus?: boolean;
}

export async function fetchScheduledNewsletters(): Promise<{
  campaigns: ScheduledNewsletter[];
  drafts: any[];
  analytics: NewsletterAnalyticsSummary | null;
  timezoneDefault: string;
}> {
  const res = await fetchAdminApi('/api/newsletter/scheduled');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load scheduled newsletters (HTTP ${res.status})`);
  }
  return {
    campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
    drafts: Array.isArray(data.drafts) ? data.drafts : [],
    analytics: data.analytics || null,
    timezoneDefault: data.timezoneDefault || 'Africa/Lagos',
  };
}

export async function fetchEducationNewsletterSubscribers(category: string = 'allUpdates'): Promise<{
  success: boolean;
  totalSubscribers: number;
  totalMatchedCandidates: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
  excludedUnsubscribedEmails: string[];
  recipients: Array<{
    id: string;
    email: string;
    name?: string;
    status: string;
    subscribedAt?: string;
    matchedIndicators: string[];
  }>;
}> {
  const qs = new URLSearchParams({ category }).toString();
  const res = await fetchAdminApi(`/api/newsletter/education-subscribers?${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load education subscribers (HTTP ${res.status})`);
  }
  return {
    success: true,
    totalSubscribers: Number(data.totalSubscribers || 0),
    totalMatchedCandidates: Number(data.totalMatchedCandidates || 0),
    eligibleCount: Number(data.eligibleCount || 0),
    unsubscribedExcludedCount: Number(data.unsubscribedExcludedCount || 0),
    excludedUnsubscribedEmails: Array.isArray(data.excludedUnsubscribedEmails) ? data.excludedUnsubscribedEmails : [],
    recipients: Array.isArray(data.recipients) ? data.recipients : [],
  };
}

export async function createScheduledNewsletter(payload: ScheduledNewsletterInput): Promise<{
  campaign: ScheduledNewsletter;
  broadcast?: any;
  message?: string;
}> {
  const res = await fetchAdminApi('/api/newsletter/scheduled', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || data?.message || `Failed to save newsletter (HTTP ${res.status})`);
  }
  return {
    campaign: data.campaign,
    broadcast: data.broadcast,
    message: data.message,
  };
}

export async function updateScheduledNewsletter(
  id: string,
  payload: Partial<ScheduledNewsletterInput>
): Promise<{ campaign: ScheduledNewsletter; message?: string }> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to update scheduled newsletter (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message };
}

export async function pauseScheduledNewsletter(id: string): Promise<{ campaign: ScheduledNewsletter; message?: string }> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/pause`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to pause campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message };
}

export async function resumeScheduledNewsletter(id: string): Promise<{ campaign: ScheduledNewsletter; message?: string }> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/resume`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to resume campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message };
}

export async function cancelScheduledNewsletter(id: string): Promise<{ campaign: ScheduledNewsletter; message?: string }> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to cancel campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message };
}

export async function duplicateScheduledNewsletter(id: string): Promise<{ campaign: ScheduledNewsletter; message?: string }> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to duplicate campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message };
}

export async function sendScheduledNewsletterNow(id: string): Promise<{
  campaign: ScheduledNewsletter;
  broadcast?: any;
  message?: string;
}> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}/send-now`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to dispatch campaign immediately (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, broadcast: data.broadcast, message: data.message };
}

export async function deleteScheduledNewsletter(id: string): Promise<void> {
  const res = await fetchAdminApi(`/api/newsletter/scheduled/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to delete campaign (HTTP ${res.status})`);
  }
}

export async function runScheduledNewsletterTick(): Promise<{ checked: number; dispatched: string[]; synced: string[] }> {
  const res = await fetchAdminApi('/api/newsletter/scheduled/tick', {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Scheduler tick failed (HTTP ${res.status})`);
  }
  return {
    checked: Number(data.checked || 0),
    dispatched: Array.isArray(data.dispatched) ? data.dispatched : [],
    synced: Array.isArray(data.synced) ? data.synced : [],
  };
}

export async function fetchNewsletterAnalytics(): Promise<{
  summary: NewsletterAnalyticsSummary;
  campaigns: Array<Partial<ScheduledNewsletter>>;
}> {
  const res = await fetchAdminApi('/api/newsletter/analytics');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load newsletter analytics (HTTP ${res.status})`);
  }
  return {
    summary: data.summary,
    campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
  };
}

export async function importNewsletterSubscribers(payload: {
  csvText?: string;
  subscribers?: Array<string | { email: string; name?: string; preferences?: Record<string, boolean> }>;
  category?: string;
}): Promise<{
  importedCount: number;
  skippedDuplicate: number;
  skippedSuppressed: number;
  skippedInvalid: number;
  totalCount: number;
  message: string;
}> {
  const res = await fetchAdminApi('/api/newsletter/subscribers/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Subscriber import failed (HTTP ${res.status})`);
  }
  return {
    importedCount: Number(data.importedCount || 0),
    skippedDuplicate: Number(data.skippedDuplicate || 0),
    skippedSuppressed: Number(data.skippedSuppressed || 0),
    skippedInvalid: Number(data.skippedInvalid || 0),
    totalCount: Number(data.totalCount || 0),
    message: data.message || '',
  };
}

export async function fetchNewsletterBroadcastDetail(
  broadcastId: string,
  query?: { summary?: boolean; page?: number; limit?: number; status?: string; search?: string }
): Promise<any | null> {
  if (!broadcastId) return null;
  try {
    const headers = await getAdminAuthHeaders(false);
    const params = new URLSearchParams();
    if (query?.summary) params.set('summary', '1');
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));
    if (query?.status && query.status !== 'all') params.set('status', query.status);
    if (query?.search && query.search.trim()) params.set('search', query.search.trim());
    const qs = params.toString();
    const res = await fetchApiWithWorkerFallback(
      `/api/newsletter/broadcast/${encodeURIComponent(broadcastId)}${qs ? `?${qs}` : ''}`,
      { headers }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data.broadcast) {
        return data.broadcast;
      }
    }
  } catch (err) {
    console.warn('fetchNewsletterBroadcastDetail warning:', err);
  }
  return null;
}

export async function fetchNewsletterBroadcastHistory(): Promise<any[]> {
  try {
    const headers = await getAdminAuthHeaders(false);
    const res = await fetchApiWithWorkerFallback('/api/newsletter/broadcast/history', { headers });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.history)) {
        return data.history;
      }
    }
  } catch (err) {
    console.warn('fetchNewsletterBroadcastHistory warning:', err);
  }
  return [];
}

// ----------------- INDEPENDENT NEWSLETTER CAMPAIGNS API -----------------

export async function fetchIndependentCampaigns(query?: { status?: string; search?: string }): Promise<{
  campaigns: any[];
  summary: {
    totalCampaigns: number;
    pausedCount: number;
    hasPausedCampaign: boolean;
    pausedCampaignIds: string[];
    activeCount: number;
    draftCount: number;
    completedCount: number;
    failedCount: number;
  };
  dailyLimit: any;
}> {
  const params = new URLSearchParams();
  if (query?.status && query.status !== 'all') params.set('status', query.status);
  if (query?.search && query.search.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  const res = await fetchAdminApi(`/api/newsletter/campaigns${qs ? `?${qs}` : ''}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load newsletter campaigns (HTTP ${res.status})`);
  }
  return {
    campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
    summary: data.summary || {
      totalCampaigns: 0,
      pausedCount: 0,
      hasPausedCampaign: false,
      pausedCampaignIds: [],
      activeCount: 0,
      draftCount: 0,
      completedCount: 0,
      failedCount: 0,
    },
    dailyLimit: data.dailyLimit || null,
  };
}

export async function fetchIndependentCampaignDetail(campaignId: string): Promise<{ campaign: any; dailyLimit: any }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load campaign detail (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, dailyLimit: data.dailyLimit || null };
}

export async function createIndependentCampaign(payload: {
  title: string;
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  category?: string;
  sendToMode: 'entireAudience' | 'batch' | 'specificEmail' | 'education';
  specificRecipientEmails?: string;
  excludedEducationEmails?: string[];
  selectedEducationEmails?: string[];
  batchStart?: number;
  batchEnd?: number;
  saveAsDraft?: boolean;
  startImmediately?: boolean;
}): Promise<{ campaign: any; dailyLimit: any; message: string }> {
  const res = await fetchAdminApi('/api/newsletter/campaigns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to create campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, dailyLimit: data.dailyLimit || null, message: data.message || 'Campaign created.' };
}

export async function updateIndependentCampaign(
  campaignId: string,
  payload: Record<string, any>
): Promise<{ campaign: any; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to update draft campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message || 'Draft updated.' };
}

export async function startIndependentCampaign(campaignId: string): Promise<{ campaign: any; dailyLimit: any; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/start`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to start campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, dailyLimit: data.dailyLimit || null, message: data.message || 'Campaign started.' };
}

export async function pauseIndependentCampaign(campaignId: string): Promise<{ campaign: any; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/pause`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to pause campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, message: data.message || 'Campaign paused.' };
}

export async function resumeIndependentCampaign(campaignId: string): Promise<{ campaign: any; dailyLimit: any; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/resume`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to resume campaign (HTTP ${res.status})`);
  }
  return { campaign: data.campaign, dailyLimit: data.dailyLimit || null, message: data.message || 'Campaign resumed.' };
}

export async function retryIndependentCampaignFailed(campaignId: string): Promise<{ campaign: any; retriedCount: number; dailyLimit: any; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/retry-failed`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to retry failed emails (HTTP ${res.status})`);
  }
  return {
    campaign: data.campaign,
    retriedCount: Number(data.retriedCount || 0),
    dailyLimit: data.dailyLimit || null,
    message: data.message || 'Retrying failed recipients.',
  };
}

export async function deleteIndependentCampaign(campaignId: string): Promise<{ deletedId: string; sourceType?: string; message: string }> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to delete campaign (HTTP ${res.status})`);
  }
  return {
    deletedId: String(data.deletedId || campaignId),
    sourceType: data.sourceType,
    message: data.message || 'Campaign deleted permanently.',
  };
}

export async function fetchIndependentCampaignRecipients(
  campaignId: string,
  query?: { page?: number; limit?: number; status?: string; search?: string }
): Promise<{
  recipients: any[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const params = new URLSearchParams();
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.status && query.status !== 'all') params.set('status', query.status);
  if (query?.search && query.search.trim()) params.set('search', query.search.trim());
  const qs = params.toString();
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/recipients${qs ? `?${qs}` : ''}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load recipients (HTTP ${res.status})`);
  }
  return {
    recipients: Array.isArray(data.recipients) ? data.recipients : [],
    pagination: data.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 },
  };
}

export async function fetchIndependentCampaignReports(campaignId: string): Promise<{
  campaign: any;
  metrics: any;
  failures: any[];
  history: any[];
  csv: string;
}> {
  const res = await fetchAdminApi(`/api/newsletter/campaigns/${encodeURIComponent(campaignId)}/reports`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load delivery report (HTTP ${res.status})`);
  }
  return {
    campaign: data.campaign,
    metrics: data.metrics,
    failures: Array.isArray(data.failures) ? data.failures : [],
    history: Array.isArray(data.history) ? data.history : [],
    csv: String(data.csv || ''),
  };
}













