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
import { auth, isUserAdmin } from './firebase';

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
  NewsletterBatchState
} from '../types';
import { getSampleCommentsForPost, generateSampleCommentsForPosts } from './sampleDiscussions';
import { generateSeoSlug, isInternalIdentifier, sanitizeSlug } from './slugUtils';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from './postTitleGenerator';
import { IMPORTED_POSTS } from '../data/importedPosts';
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
  incrementPostCommentCount,
  setPostCommentCount,
  resetPostCommentCount,
  migratePostsCommentCounts,
  MAX_ALLOWED_COMMENTS
} from './commentCount';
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

  const isAdm = isUserAdmin(user);
  const now = new Date().toISOString();

  if (userSnap === null) {
    console.warn("[syncUserProfile] Fetch timed out or failed. Bypassing write to protect profile data.");
    return {
      uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'User',
      photoURL: user.photoURL || '',
      role: isAdm ? 'admin' : 'user',
      createdAt: now,
      updatedAt: now,
      status: 'active',
      phone: '',
      location: ''
    };
  }

  if (userSnap.exists()) {
    const existing = userSnap.data();
    const role: 'admin' | 'user' = isAdm ? 'admin' : (existing.role === 'admin' && isAdm ? 'admin' : 'user');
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
      role: isAdm ? 'admin' : 'user',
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
      heroTitle: 'TonyGists Media & Tech Hub',
      heroSubtitle: 'Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.',
      contactPhone: '+234 705 801 6223',
      contactEmail: 'tonygists@gmail.com',
      whatsappNumber: '2347058016223',
      aboutMission: 'To synthesize premium media news storytelling with modern software systems. We strive to provide Nigerian educational centers with anti-cheat computer-based testing suites and graded portals that eliminate administrative stress and bias.',
      aboutVision: 'To represent the premium developer and technical solutions hub for universities, high schools, and merchant enterprises in Nigeria. We lead the migration to transparent, cloud-configured databases.',
      aboutEstablishedYear: '2018',
      aboutEstablishedDesc: 'Started as TonyGists syndications platform, expanding into advanced software engineering.',
      aboutLicensesCount: '2.5K+',
      aboutLicensesDesc: 'Active examinations and portal checkouts deployed across regional campuses.',
      aboutHeroTitle: "Pioneering West Africa's Digital Media & CBT Systems",
      aboutHeroSubtitle: 'TonyGists Media & Tech Hub combines high-reliability software architectures, automated examination infrastructure, and authoritative regional news publishing under one synchronized ecosystem.',
      aboutWhoWeAreTitle: 'Who We Are',
      aboutWhoWeAreText: 'Established with a commitment to engineering excellence and digital empowerment, TonyGists serves schools, corporate institutions, and everyday users across Nigeria and Africa. We develop custom Computer-Based Testing (CBT) engines, automate academic result verification systems, deploy secure Virtual Top-Up (VTU) utilities, and curate regional technical & Christian devotional journalism.',
      aboutSystemsCardTitle: 'Engineering Reliable Systems for Education & Enterprise',
      aboutSystemsCardText: 'From automated examination timer engines to real-time SMS API billing scripts, our code is audited for high performance, zero downtime, and instant transaction verification.',
      applicationsDirectoryTitle: 'TonyGists Applications Directory',
      applicationsDirectorySubtitle: 'Acquire standalone software licenses, custom school automation packages, result checkers, and telecommunication VTU scripts with complete, secure, instant source code downloads.',
      contactAddress: 'Lagos Island Media Suites, Lagos City, Nigeria',
      contactBranches: 'BRANCHES: ABUJA // PORT HARCOURT',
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
            iconUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=128&auto=format&fit=crop&q=80',
            screenshots: [
              'https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=400&auto=format&fit=crop&q=80',
              'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=400&auto=format&fit=crop&q=80'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: true,
            isTrending: true,
            downloadsCount: 2450,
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
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          {
            id: 'app_mfm',
            name: 'MFM Daily Devotional Guide',
            packageName: 'com.tonygists.mfmdevotions',
            developer: 'TonyGists Media',
            category: 'Books & Reference',
            shortDescription: 'Mountain of Fire daily devotional guides, PMCH prayer points, and spiritual warfare manuals.',
            fullDescription: 'Equip yourself with the ultimate spiritual warfare toolkit. This application packages the Mountain of Fire and Miracles Ministries (MFM) daily devotionals, PMCH (Power Must Change Hands) prayer guides, and Manna Water service prayer points for instant offline study.\n\nKey Features:\n• Daily Devotionals: Instant access to daily readings, bible references, and prayers.\n• PMCH Booklets: Downloadable spiritual guides and sermon outlines.\n• Powerful Prayer Points: Complete catalog of targeted prayer points compiled by Dr. D.K. Olukoya.\n• Favorite Prayers Bookmark: Organize key spiritual points for midnight sessions.\n• Offline Accessibility: Operates smoothly without consuming data plans.',
            version: '3.0.1',
            apkSize: '22.1 MB',
            minAndroidVersion: 'Android 6.0+',
            downloadUrl: 'https://appstore.tonygists.name.ng/uploads/mfm_devotions.apk',
            iconUrl: 'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=128&auto=format&fit=crop&q=80',
            screenshots: [
              'https://images.unsplash.com/photo-1490730141103-6cac27aaab94?w=400&auto=format&fit=crop&q=80',
              'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=400&auto=format&fit=crop&q=80'
            ],
            isPublished: true,
            isDeleted: false,
            isFeatured: true,
            isTrending: true,
            downloadsCount: 4890,
            starRating: 4.9,
            changelog: '• Added direct push notifications for Manna Water Service prayer points.\n• Fixed font-rendering issues for Yoruba text passages.\n• Implemented audio readout for daily verses.',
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

export async function syncDeletedIdsFromServer(): Promise<void> {
  try {
    const res = await fetch('/api/blog/deleted-ids');
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.deletedIds)) {
        addDeletedPostIds(data.deletedIds);
      }
    }
  } catch (e) {
    console.warn("[syncDeletedIdsFromServer] Notice:", e);
  }
}

export async function fetchBlogPosts(filterCategory?: string, includeFuture: boolean = false, includeDrafts: boolean = false): Promise<BlogPost[]> {
  await syncDeletedIdsFromServer();
  const mergedMap = new Map<string, BlogPost>();
  const deletedIds = getDeletedPostIds();

  // 1. Fetch posts from local Firestore collection safely
  try {
    let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'));
    if (filterCategory && filterCategory !== 'All') {
      q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'));
    }
    const snap = await safeGetDocs(q, 15000);
    if (snap) {
      snap.forEach((d: any) => {
        const p = { id: d.id, ...d.data() } as BlogPost;
        if (deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug)) || (p.bloggerId && deletedIds.has(p.bloggerId))) return;
        if (!includeDrafts && (p.published === false || p.status === 'unpublished' || p.status === 'draft' || p.status === 'deleted')) return;
        
        if (!p.slug || isInternalIdentifier(p.slug) || p.slug === p.id) {
          p.slug = generateSeoSlug(p.title || 'article');
        } else {
          p.slug = sanitizeSlug(p.slug, p.title);
        }
        
        mergedMap.set(p.id, p);
        if (p.slug) mergedMap.set(p.slug, p);
      });
    }
  } catch (fsErr: any) {
    console.warn("[Firestore Read] Notice reading posts collection:", fsErr?.message || fsErr);
  }

  // 2. Fetch from server REST API /api/blog/posts
  try {
    const res = await fetch('/api/blog/posts');
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.posts)) {
        data.posts.forEach((p: BlogPost) => {
          if (deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug))) return;
          if (!includeDrafts && (p.published === false || p.status === 'unpublished' || p.status === 'draft' || p.status === 'deleted')) return;
          if (!mergedMap.has(p.id) && (!p.slug || !mergedMap.has(p.slug))) {
            mergedMap.set(p.id, p);
            if (p.slug) mergedMap.set(p.slug, p);
          }
        });
      }
    }
  } catch (apiErr) {
    console.warn("[REST Read] Notice reading /api/blog/posts:", apiErr);
  }

  // 3. Fallback to IMPORTED_POSTS / FALLBACK_POSTS
  try {
    if (typeof IMPORTED_POSTS !== 'undefined' && Array.isArray(IMPORTED_POSTS)) {
      IMPORTED_POSTS.forEach((p: any) => {
        if (deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug))) return;
        if (!mergedMap.has(p.id) && (!p.slug || !mergedMap.has(p.slug))) {
          const item: BlogPost = {
            id: p.id,
            title: p.title,
            slug: p.slug || generateSeoSlug(p.title),
            summary: p.excerpt || p.summary || '',
            content: p.content || '',
            category: p.category || 'Technology',
            tags: p.tags || ['Tech', 'Nigeria'],
            authorName: p.authorName || 'TonyGists Media and Tech Hub',
            authorEmail: p.authorEmail || 'tonygists@gmail.com',
            imageUrl: getUniquePostImage(p.title, p.category, p.imageUrl, p.content),
            publishedAt: p.publishedAt || new Date().toISOString(),
            updatedAt: p.updatedAt || new Date().toISOString(),
            published: true,
            status: 'published',
            views: generateInitialPostViews(p.id, p.title)
          };
          mergedMap.set(item.id, item);
          if (item.slug) mergedMap.set(item.slug, item);
        }
      });
    }
  } catch (e) {}

  const mergedList = Array.from(new Set(mergedMap.values()));

  // Universal timestamp parser and sorting
  const getMs = (dateVal: any): number => parseToMs(dateVal);

  let resultList = mergedList;
  if (!includeFuture) {
    const now = Date.now() + 24 * 60 * 60 * 1000;
    resultList = resultList.filter(p => getMs(p.publishedAt) <= now);
  }

  resultList.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));

  return deduplicateBlogPosts(resultList);
}

export async function fetchSingleBlogPost(idOrSlug: string, includeDrafts: boolean = false): Promise<BlogPost | null> {
  if (!idOrSlug) return null;
  await syncDeletedIdsFromServer();
  const decodedTarget = decodeURIComponent(idOrSlug).trim();
  const deletedIds = getDeletedPostIds();
  if (deletedIds.has(decodedTarget)) return null;

  const isGoodBlogPost = (p: any): boolean => {
    if (!p) return false;
    const t = (p.title || '').trim();
    const c = (p.content || '').trim();
    const isBadTitle = isPlaceholderTitle(t);
    const isBadContent = !c || c === '<p>Good news</p>' || c === '<p></p>' || c.length < 25;
    return !isBadTitle && !isBadContent;
  };

  // A. If direct document lookup matches in Firestore
  try {
    const docRef = doc(db, COLL_POSTS, decodedTarget);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const post = { id: snap.id, ...snap.data() } as BlogPost;
      if (deletedIds.has(post.id) || (post.slug && deletedIds.has(post.slug)) || (post.bloggerId && deletedIds.has(post.bloggerId))) return null;
      
      if (isPlaceholderTitle(post.title)) {
        post.title = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || post.id);
      }

      if (!post.slug || isInternalIdentifier(post.slug) || post.slug === post.id) {
        post.slug = generateSeoSlug(post.title || 'article');
      } else {
        post.slug = sanitizeSlug(post.slug, post.title);
      }
      if (includeDrafts || (post.published !== false && post.status !== 'unpublished' && post.status !== 'draft' && post.status !== 'deleted')) {
        return post;
      }
    }
  } catch (fsErr) {
    console.warn(`[Single post lookup] Direct doc read skipped for "${decodedTarget}":`, fsErr);
  }

  // B. Query Firestore by clean slug
  try {
    const qSlug = query(collection(db, COLL_POSTS), where('slug', '==', decodedTarget));
    const snapSlug = await getDocs(qSlug);
    if (!snapSlug.empty) {
      const docSnap = snapSlug.docs[0];
      const post = { id: docSnap.id, ...docSnap.data() } as BlogPost;
      if (deletedIds.has(post.id) || (post.slug && deletedIds.has(post.slug)) || (post.bloggerId && deletedIds.has(post.bloggerId))) return null;
      
      if (isPlaceholderTitle(post.title)) {
        post.title = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || post.id);
      }

      if (!post.slug || isInternalIdentifier(post.slug) || post.slug === post.id) {
        post.slug = generateSeoSlug(post.title || 'article');
      } else {
        post.slug = sanitizeSlug(post.slug, post.title);
      }
      if (includeDrafts || (post.published !== false && post.status !== 'unpublished' && post.status !== 'draft' && post.status !== 'deleted')) {
        return post;
      }
    }
  } catch (qErr) {
    console.warn(`[Single post lookup] Slug query skipped for "${decodedTarget}":`, qErr);
  }

  // C. Query Server REST API /api/blog/posts/:slug
  try {
    const res = await fetch(`/api/blog/posts/${encodeURIComponent(decodedTarget)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.post) {
        const p = data.post as BlogPost;
        if (!deletedIds.has(p.id) && (!p.slug || !deletedIds.has(p.slug))) {
          p.published = true;
          p.status = 'published';
          return p;
        }
      }
    }
  } catch (apiErr) {
    console.warn(`[Single post lookup] REST API query skipped for "${decodedTarget}":`, apiErr);
  }

  // D. Search all posts in local catalog
  try {
    const allPosts = await fetchBlogPosts(undefined, true, includeDrafts);
    const found = allPosts.find(p => p.slug === decodedTarget || p.id === decodedTarget || sanitizeSlug(p.title) === decodedTarget);
    if (found) {
      if (deletedIds.has(found.id) || (found.slug && deletedIds.has(found.slug)) || (found.bloggerId && deletedIds.has(found.bloggerId))) {
        return null;
      }
      return found;
    }
  } catch (e) {}

  return null;
}

export function subscribeToBlogPosts(callback: (posts: BlogPost[]) => void, filterCategory?: string, includeFuture: boolean = false, includeDrafts: boolean = false): () => void {
  // For standard visitors, load from server cache instantly with zero billable Firestore reads
  if (!isUserAdmin(auth.currentUser)) {
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts).then(posts => {
      callback(deduplicateBlogPosts(posts));
    }).catch(() => {
      callback([]);
    });
    return () => {};
  }

  const getMs = (dateVal: any): number => parseToMs(dateVal);
  const deletedIds = getDeletedPostIds();

  let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'), limit(100));
  if (filterCategory && filterCategory !== 'All') {
    q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'), limit(100));
  }

  const unsubscribe = onSnapshot(q, (snapshot) => {
    let resultList: BlogPost[] = [];
    snapshot.forEach((d) => {
      const p = { id: d.id, ...d.data() } as BlogPost;
      if (deletedIds.has(p.id) || (p.slug && deletedIds.has(p.slug)) || (p.bloggerId && deletedIds.has(p.bloggerId))) return;
      if (!includeDrafts && (p.published === false || p.status === 'unpublished' || p.status === 'draft' || p.status === 'deleted')) return;
      
      // Enforce clean human-readable SEO slug, eliminating any internal or ai_gen identifiers
      if (!p.slug || isInternalIdentifier(p.slug) || p.slug === p.id) {
        p.slug = generateSeoSlug(p.title || 'article');
      } else {
        p.slug = sanitizeSlug(p.slug, p.title);
      }
      
      resultList.push(p);
    });

    if (!includeFuture) {
      const now = Date.now() + 24 * 60 * 60 * 1000;
      resultList = resultList.filter(p => getMs(p.publishedAt) <= now);
    }

    resultList.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));
    
    // Also merge with REST / fallback catalog so imported & server posts are never omitted
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts).then(fullCatalog => {
      const mergedMap = new Map<string, BlogPost>();
      resultList.forEach(p => {
        mergedMap.set(p.id, p);
        if (p.slug) mergedMap.set(p.slug, p);
      });
      fullCatalog.forEach(p => {
        if (!mergedMap.has(p.id) && (!p.slug || !mergedMap.has(p.slug))) {
          mergedMap.set(p.id, p);
          if (p.slug) mergedMap.set(p.slug, p);
        }
      });
      const completeList = Array.from(new Set(mergedMap.values()));
      completeList.sort((x, y) => getMs(y.publishedAt) - getMs(x.publishedAt));
      callback(deduplicateBlogPosts(completeList));
    }).catch(() => {
      callback(deduplicateBlogPosts(resultList));
    });
  }, (error) => {
    console.warn("Real-time posts subscription notice:", error);
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts).then(posts => callback(deduplicateBlogPosts(posts)));
  });

  return unsubscribe;
}

/**
 * Helper to identify whether a post was imported from Blogspot / Blogger
 */
export function isBlogspotPost(post: any): boolean {
  if (!post) return false;
  if (post.isBloggerPost === true) return true;
  if (post.bloggerId && String(post.bloggerId).trim().length > 0) return true;
  if (post.source === 'blogger' || post.source === 'blogspot') return true;
  if (typeof post.originalUrl === 'string' && (post.originalUrl.includes('blogspot.com') || post.originalUrl.includes('tonyodijie'))) return true;
  if (typeof post.id === 'string' && (post.id.startsWith('blogger_') || post.id.startsWith('imported_'))) return true;
  return false;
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
    const res = await fetch('/api/admin/blog/bulk-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postIds, status, published })
    });
    const data = await res.json();
    return { success: true, count: data.count || clientSuccessCount || postIds.length };
  } catch (e) {
    return { success: true, count: clientSuccessCount };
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
  try {
    const res = await fetch('/api/admin/blog/delete-all-blogger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
      await fetch('/api/admin/blog/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postIds: blogspotIds, permanent })
      });
    } catch (e) {}
  }

  const finalCount = Math.max(clientSuccessCount, serverCount, blogspotIds.length);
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
    const res = await fetch('/api/admin/blog/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postIds, permanent })
    });
    const data = await res.json();
    return { success: true, count: data.count || clientSuccessCount || postIds.length };
  } catch (e) {
    return { success: true, count: clientSuccessCount };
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

  // 2. Persist to server API to ensure server cache & disk sync are updated
  try {
    const res = await fetch('/api/blogger/publish-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId, published, status })
    });
    if (res.ok) {
      return true;
    }
  } catch (apiErr: any) {
    console.warn("[updateBlogPostPublishStatus] Server sync API notice:", apiErr?.message || apiErr);
  }

  return true;
}

/**
 * Bulk updates published status for multiple posts
 */
export async function bulkUpdateBlogPostsPublishStatus(postIds: string[], published: boolean): Promise<{ success: boolean; count: number }> {
  return bulkUpdateBlogPostStatus(postIds, published ? 'published' : 'unpublished');
}

/**
 * Fetch all Blogger imported posts for the Admin Blog Post Manager
 */
export async function fetchAdminBloggerPosts(): Promise<BlogPost[]> {
  await syncDeletedIdsFromServer();
  const deletedIds = getDeletedPostIds();
  try {
    const res = await fetch('/api/blogger/posts?includeUnpublished=true', {
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.posts)) {
        return data.posts.filter((p: any) => !deletedIds.has(p.id) && !deletedIds.has(p.slug) && !deletedIds.has(p.bloggerId));
      }
    }
  } catch (err) {
    console.warn("[fetchAdminBloggerPosts] API fetch notice:", err);
  }
  
  // Fallback to Firestore
  return fetchBlogPosts(undefined, true, true);
}

export async function incrementPostViews(id: string): Promise<void> {
  if (!id) return;
  const decodedId = decodeURIComponent(id);
  try {
    await incrementPostViewCount(decodedId);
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

  // Handle persistent initial view count (4,000 to 1,000,000,000)
  const incomingViews = post.viewCount !== undefined ? post.viewCount : (post.views !== undefined ? post.views : undefined);
  const finalViews = incomingViews !== undefined && Number(incomingViews) > 0
    ? Math.min(Number(incomingViews), MAX_ALLOWED_VIEWS)
    : generateInitialPostViews(targetId, post.title);

  const payload: any = {
    ...post,
    id: targetId,
    slug: cleanSlug,
    status,
    imageUrl: finalImageUrl,
    publishedAt: pubAtIso,
    createdAt: createdAtIso,
    updatedAt: nowIso,
    views: finalViews,
    viewCount: finalViews,
    isFeatured: !!post.isFeatured,
    isPopular: !!post.isPopular,
    isTrending: !!post.isTrending
  };

  // 2. Client-side Firestore SDK write
  try {
    await setDoc(ref, payload);
    console.log(`[saveBlogPost] Saved "${targetId}" with slug "${cleanSlug}" to Firestore client SDK.`);
  } catch (error: any) {
    console.warn("[saveBlogPost] Client Firestore SDK write warning:", error?.message || error);
    // 3. Fallback to server API if permissions fail
    try {
      const res = await fetch('/api/blog/save-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error("Server API write failed.");
      }
    } catch (apiErr: any) {
      console.error("[saveBlogPost] Both client and server fallback failed.");
      throw new Error("Failed to save post");
    }
  }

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
    const idToken = await auth.currentUser?.getIdToken();
    const serverRes = await fetch(`/api/admin/blog/posts/${encodeURIComponent(decodedId)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {})
      },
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
}

export function getPostComments(post: BlogPost, commentList: Comment[]): Comment[] {
  if (!post) return [];
  
  const normPostId = post.id ? post.id.replace(/^(imported_|post-)/, '').toLowerCase() : '';
  const normPostSlug = post.slug ? post.slug.toLowerCase() : '';

  // 1. Filter matching comments from commentList
  const matched = (commentList || []).filter(c => {
    if (!c) return false;
    if (c.isApproved === false || c.status === 'hidden' || (c.status && (c.status as string) === 'unapproved')) return false;

    // Direct match
    if (c.postId && (c.postId === post.id || c.postId === post.slug)) return true;
    if (c.postSlug && (c.postSlug === post.slug || c.postSlug === post.id)) return true;

    // Normalized ID/Slug match
    const normCommentPostId = c.postId ? c.postId.replace(/^(imported_|post-)/, '').toLowerCase() : '';
    const normCommentSlug = c.postSlug ? c.postSlug.replace(/^(imported_|post-)/, '').toLowerCase() : '';

    if (normCommentPostId && (normCommentPostId === normPostId || normCommentPostId === normPostSlug)) return true;
    if (normCommentSlug && (normCommentSlug === normPostSlug || normCommentSlug === normPostId)) return true;

    // Blogger ID match
    if (post.bloggerId && (c.postId === post.bloggerId || c.postSlug === post.bloggerId)) return true;

    return false;
  });

  // 2. If no comments found in the list at all for this post, generate the 10 demo comments on the fly
  if (matched.length === 0) {
    const fallbackSamples = getSampleCommentsForPost(post.id, post.title, post.category, post.publishedAt, post.slug);
    return fallbackSamples;
  }

  return matched.sort((a, b) => parseToMs(a.publishedAt) - parseToMs(b.publishedAt));
}

// Helper function to count approved comments matching a blog post by id, slug, or imported id
export function getPostCommentsCount(post: BlogPost, commentList: Comment[]): number {
  return getPostCommentCount(post, commentList);
}

export function subscribeToComments(
  callback: (comments: Comment[]) => void, 
  postsList?: BlogPost[], 
  onlyApproved = true
): () => void {
  const unsubscribe = onSnapshot(collection(db, COLL_COMMENTS), (snap) => {
    const commentsMap = new Map<string, Comment>();
    
    if (snap) {
      snap.forEach((d) => {
        const data = d.data();
        if (!onlyApproved || (data.isApproved !== false && data.status !== 'hidden' && data.status !== 'rejected' && data.status !== 'deleted')) {
          const pubAt = safeToISOString(data.publishedAt);
          commentsMap.set(d.id, { id: d.id, ...data, publishedAt: pubAt } as Comment);
        }
      });
    }

    // Merge sample comments for all known posts so starter discussions exist consistently for all posts
    const targetPosts = postsList && postsList.length > 0 ? postsList : FALLBACK_POSTS;
    targetPosts.forEach(p => {
      const samples = getSampleCommentsForPost(p.id, p.title, p.category, p.publishedAt, p.slug);
      samples.forEach(s => {
        if (!commentsMap.has(s.id)) {
          commentsMap.set(s.id, s);
        }
      });
    });

    if (targetPosts !== FALLBACK_POSTS) {
      FALLBACK_POSTS.forEach(p => {
        const samples = getSampleCommentsForPost(p.id, p.title, p.category, p.publishedAt, p.slug);
        samples.forEach(s => {
          if (!commentsMap.has(s.id)) {
            commentsMap.set(s.id, s);
          }
        });
      });
    }

    const result = Array.from(commentsMap.values());
    callback(result.sort((a, b) => parseToMs(a.publishedAt) - parseToMs(b.publishedAt)));
  }, (error) => {
    console.warn("Notice reading comments snapshot (fallback mode active):", error?.message || error);
    const commentsMap = new Map<string, Comment>();
    const targetPosts = postsList && postsList.length > 0 ? postsList : FALLBACK_POSTS;
    targetPosts.concat(FALLBACK_POSTS).forEach(p => {
      const samples = getSampleCommentsForPost(p.id, p.title, p.category, p.publishedAt, p.slug);
      samples.forEach(s => {
        if (!commentsMap.has(s.id)) {
          commentsMap.set(s.id, s);
        }
      });
    });
    callback(Array.from(commentsMap.values()));
  });

  return unsubscribe;
}

export async function fetchComments(postId?: string, onlyApproved = true, postsList?: BlogPost[]): Promise<Comment[]> {
  const commentsMap = new Map<string, Comment>();

  try {
    let q = query(collection(db, COLL_COMMENTS), orderBy('publishedAt', 'desc'));
    if (postId) {
      q = query(collection(db, COLL_COMMENTS), where('postId', '==', postId), orderBy('publishedAt', 'asc'));
    }
    const snap = await safeGetDocs(q, 2500);
    if (snap) {
      snap.forEach((d: any) => {
        const data = d.data();
        if (!onlyApproved || (data.isApproved !== false && data.status !== 'hidden' && data.status !== 'rejected' && data.status !== 'deleted')) {
          const pubAt = safeToISOString(data.publishedAt);
          commentsMap.set(d.id, { id: d.id, ...data, publishedAt: pubAt } as Comment);
        }
      });
    }
  } catch (error: any) {
    console.warn("Could not fetch comments from Firestore (fallback mode active):", error?.message || error);
  }

  // Populate sample starter comments if needed
  if (postId) {
    const postObj = postsList?.find(p => p.id === postId || p.slug === postId);
    const samples = getSampleCommentsForPost(postId, postObj?.title, postObj?.category, postObj?.publishedAt, postObj?.slug);
    samples.forEach(s => {
      if (!commentsMap.has(s.id)) {
        commentsMap.set(s.id, s);
      }
    });
  } else {
    const targetPosts = postsList && postsList.length > 0 ? postsList : FALLBACK_POSTS;
    targetPosts.concat(FALLBACK_POSTS).forEach(p => {
      const samples = getSampleCommentsForPost(p.id, p.title, p.category, p.publishedAt, p.slug);
      samples.forEach(s => {
        if (!commentsMap.has(s.id)) {
          commentsMap.set(s.id, s);
        }
      });
    });
  }

  const result = Array.from(commentsMap.values());
  return result.sort((a, b) => parseToMs(a.publishedAt) - parseToMs(b.publishedAt));
}

export async function createComment(
  postId: string, 
  postSlug: string, 
  authorName: string, 
  authorEmail: string, 
  content: string, 
  authorPhotoUrl?: string,
  isDemo: boolean = false,
  userId?: string
): Promise<string> {
  try {
    const sanitizedContent = content.trim().replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    const sanitizedName = authorName.trim().replace(/<[^>]*>/g, '');
    const sanitizedEmail = (authorEmail || '').trim().replace(/<[^>]*>/g, '');

    const commentData = {
      postId,
      postSlug,
      authorName: sanitizedName,
      authorEmail: sanitizedEmail,
      authorPhotoUrl: authorPhotoUrl || '',
      userId: userId || '',
      content: sanitizedContent,
      publishedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      isApproved: true, // Auto-approve published reader comments so they appear live and update count
      status: 'published' as const,
      isDemo: !!isDemo,
      isSample: !!isDemo,
      seedVersion: isDemo ? 'v1' : undefined
    };
    const ref = await addDoc(collection(db, COLL_COMMENTS), commentData);
    
    // Atomically increment post commentCount
    incrementPostCommentCount(postId, 1).catch(err => {
      console.warn(`[createComment] Async commentCount increment notice for "${postId}":`, err);
    });

    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, COLL_COMMENTS);
  }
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

export async function subscribeToNewsletter(
  email: string, 
  name?: string, 
  preferences?: Partial<SubscriberCategoryPreferences>
): Promise<{ subscriberId: string; unsubscribeToken: string; status: 'subscribed' | 'resubscribed' | 'already_subscribed' }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { subscriberId: '', unsubscribeToken: '', status: 'subscribed' };
  }
  const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');

  // Attempt backend API first for bypass client permissions
  try {
    const res = await fetch('/api/newsletter/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, name, preferences })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        return {
          subscriberId: data.subscriberId || id,
          unsubscribeToken: data.unsubscribeToken || '',
          status: data.isResubscribed ? 'resubscribed' : (data.alreadySubscribed ? 'already_subscribed' : 'subscribed')
        };
      }
    }
  } catch (e) {
    console.error("Server subscription failed, falling back to client SDK:", e);
  }

  // Fallback to client SDK
  try {
    const docRef = doc(db, COLL_SUBSCRIBERS, id);
    const existingSnap = await safeGetDoc(docRef, 3000).catch(() => null);
    const existingData = (existingSnap && existingSnap.exists()) ? existingSnap.data() as Subscriber : null;

    const wasSubscribed = existingData?.subscribed === true && existingData?.status !== 'unsubscribed';
    const wasUnsubscribed = existingData && (existingData.subscribed === false || existingData.status === 'unsubscribed');

    const token = existingData?.unsubscribeToken || `unsub_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
    const mergedPrefs: SubscriberCategoryPreferences = {
      ...DEFAULT_SUBSCRIBER_PREFERENCES,
      ...(existingData?.preferences || {}),
      ...(preferences || {})
    };

    const now = Timestamp.now();
    const subscriberData: Record<string, any> = {
      id,
      email: cleanEmail,
      name: name || existingData?.name || '',
      subscribedAt: existingData?.subscribedAt || now,
      subscribed: true,
      status: 'active',
      preferences: mergedPrefs,
      unsubscribeToken: token,
      unsubscribedAt: deleteField(), // Explicitly delete unsubscribedAt so they leave the unsubscribed list
      updatedAt: now
    };

    let statusType: 'subscribed' | 'resubscribed' | 'already_subscribed' = 'subscribed';
    if (wasUnsubscribed) {
      subscriberData.resubscribedAt = now;
      statusType = 'resubscribed';
    } else if (wasSubscribed) {
      statusType = 'already_subscribed';
    } else if (existingData) {
      subscriberData.resubscribedAt = now;
      statusType = 'resubscribed';
    }

    await setDoc(docRef, subscriberData, { merge: true });
    return { subscriberId: id, unsubscribeToken: token, status: statusType };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLL_SUBSCRIBERS);
    return { subscriberId: id, unsubscribeToken: '', status: 'subscribed' };
  }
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

  // First try the backend REST API
  try {
    const res = await fetch('/api/newsletter/bulk-subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emails: extraction.validEmails,
        preferences,
        defaultName
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        return {
          success: true,
          totalIdentified: data.totalIdentified ?? extraction.validEmails.length,
          newSubscribers: data.newSubscribers ?? 0,
          resubscribed: data.resubscribed ?? 0,
          alreadyActive: data.alreadyActive ?? 0,
          emails: data.emails || extraction.validEmails,
          message: data.message || `Successfully processed ${extraction.validEmails.length} subscribers.`
        };
      }
    }
  } catch (err) {
    console.warn("Server bulk subscription failed, attempting direct database fallback:", err);
  }

  // Fallback to client-side Firestore writes
  try {
    const now = Timestamp.now();
    let newCount = 0;
    let resubCount = 0;
    let alreadyCount = 0;

    for (const email of extraction.validEmails) {
      const id = emailToDocId(email);
      const docRef = doc(db, COLL_SUBSCRIBERS, id);
      const snap = await safeGetDoc(docRef, 3000).catch(() => null);
      const existing = snap && snap.exists() ? snap.data() as Subscriber : null;

      const isUnsub = existing && (existing.subscribed === false || existing.status === 'unsubscribed');
      const isAlready = existing && existing.subscribed === true && existing.status !== 'unsubscribed';

      const token = existing?.unsubscribeToken || `unsub_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
      const mergedPrefs: SubscriberCategoryPreferences = {
        ...DEFAULT_SUBSCRIBER_PREFERENCES,
        ...(existing?.preferences || {}),
        ...(preferences || {})
      };

      const payload: Record<string, any> = {
        id,
        email,
        name: existing?.name || defaultName || '',
        subscribedAt: existing?.subscribedAt || now,
        subscribed: true,
        status: 'active',
        preferences: mergedPrefs,
        unsubscribeToken: token,
        unsubscribedAt: deleteField(),
        updatedAt: now
      };

      if (isUnsub) {
        payload.resubscribedAt = now;
        resubCount++;
      } else if (isAlready) {
        alreadyCount++;
      } else {
        newCount++;
      }

      await setDoc(docRef, payload, { merge: true });
    }

    return {
      success: true,
      totalIdentified: extraction.validEmails.length,
      newSubscribers: newCount,
      resubscribed: resubCount,
      alreadyActive: alreadyCount,
      emails: extraction.validEmails,
      message: `Successfully processed ${extraction.validEmails.length} subscribers (${newCount} new, ${resubCount} restored, ${alreadyCount} already active).`
    };
  } catch (clientErr) {
    handleFirestoreError(clientErr, OperationType.WRITE, COLL_SUBSCRIBERS);
    return {
      success: false,
      totalIdentified: extraction.validEmails.length,
      newSubscribers: 0,
      resubscribed: 0,
      alreadyActive: 0,
      emails: extraction.validEmails,
      message: "An error occurred while saving subscribers to the database."
    };
  }
}

export async function resubscribeSubscriber(emailOrId: string): Promise<boolean> {
  const cleanInput = emailOrId.trim().toLowerCase();
  const cleanEmail = cleanInput.includes('@') ? cleanInput : '';

  try {
    const res = await fetch('/api/newsletter/resubscribe', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Admin-Email': 'tonygists@gmail.com'
      },
      body: JSON.stringify({ email: cleanEmail || emailOrId })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) return true;
    }
  } catch (e) {
    console.error("Server resubscribe warning:", e);
  }

  // Backup sync to /api/data/subscribers
  try {
    const id = cleanInput.includes('@') ? cleanInput.replace(/[^a-z0-9]+/g, '_') : emailOrId;
    const nowIso = new Date().toISOString();
    await fetch(`/api/data/subscribers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Email': 'tonygists@gmail.com'
      },
      body: JSON.stringify({
        id,
        email: cleanEmail || id,
        subscribed: true,
        status: 'active',
        resubscribedAt: nowIso,
        unsubscribedAt: null,
        updatedAt: nowIso
      })
    });
    return true;
  } catch {
    return false;
  }
}

export async function unsubscribeSubscriber(emailOrId: string): Promise<boolean> {
  const cleanInput = emailOrId.trim().toLowerCase();
  const id = cleanInput.includes('@') ? cleanInput.replace(/[^a-z0-9]+/g, '_') : emailOrId;
  let apiSuccess = false;

  try {
    const res = await fetch('/api/newsletter/unsubscribe', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Admin-Email': 'tonygists@gmail.com'
      },
      body: JSON.stringify({ email: cleanInput })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        apiSuccess = true;
      }
    }
  } catch (err) {
    console.error("API unsubscribe warning:", err);
  }

  // Backup sync to /api/data/subscribers
  try {
    const nowIso = new Date().toISOString();
    await fetch(`/api/data/subscribers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Email': 'tonygists@gmail.com'
      },
      body: JSON.stringify({
        id,
        email: cleanInput.includes('@') ? cleanInput : undefined,
        subscribed: false,
        status: 'unsubscribed',
        unsubscribedAt: nowIso,
        resubscribedAt: null,
        updatedAt: nowIso
      })
    });
    return true;
  } catch (error) {
    console.warn("Client unsubscribe notice:", error);
    return apiSuccess;
  }
}

export async function deleteSubscriber(idOrEmail: string): Promise<void> {
  const cleanInput = idOrEmail.trim().toLowerCase();
  const id = cleanInput.includes('@') ? cleanInput.replace(/[^a-z0-9]+/g, '_') : idOrEmail;

  try {
    await fetch(`/api/newsletter/subscribers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026',
        'X-Admin-Email': 'tonygists@gmail.com'
      }
    });
  } catch (e) {
    console.warn("Server deleteSubscriber warning:", e);
  }

  try {
    await fetch(`/api/data/subscribers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'X-Admin-Email': 'tonygists@gmail.com'
      }
    });
  } catch (e) {
    console.warn("Local store deleteSubscriber warning:", e);
  }
}

export const DEFAULT_SUBSCRIBERS: Subscriber[] = [
  {
    id: 'tonygists_gmail_com',
    email: 'tonygists@gmail.com',
    name: 'Engr. Tony Odijie',
    subscribedAt: new Date(Date.now() - 86400000 * 30).toISOString(),
    subscribed: true,
    status: 'active'
  }
];

import { AUTHORITATIVE_SUBSCRIBERS } from '../data/authoritativeSubscribers';

export async function fetchSubscribers(): Promise<Subscriber[]> {
  try {
    const res = await fetch('/api/newsletter/subscribers', {
      headers: {
        'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026',
        'X-Admin-Email': 'tonygists@gmail.com'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.subscribers) && data.subscribers.length > 0) {
        const sorted = data.subscribers.sort((a: any, b: any) => {
          const timeA = parseToMs(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt);
          const timeB = parseToMs(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt);
          return timeB - timeA;
        });
        return sorted;
      }
    }
  } catch (err) {
    console.error("fetchSubscribers server fetch warning:", err);
  }

  try {
    const res = await fetch('/api/data/subscribers', {
      headers: {
        'x-admin-email': 'tonygists@gmail.com'
      }
    });
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0) {
        const sorted = list.sort((a: any, b: any) => {
          const timeA = parseToMs(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt);
          const timeB = parseToMs(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt);
          return timeB - timeA;
        });
        return sorted;
      }
    }
  } catch (error: any) {
    console.warn("Notice reading subscribers from fallback store:", error?.message || error);
  }
  return AUTHORITATIVE_SUBSCRIBERS;
}

export function subscribeToSubscribers(callback: (subs: Subscriber[]) => void) {
  // 1. Initial fetch from authoritative server API
  fetchSubscribers().then(subs => {
    callback(subs && subs.length > 0 ? subs : AUTHORITATIVE_SUBSCRIBERS);
  }).catch(() => {
    callback(AUTHORITATIVE_SUBSCRIBERS);
  });

  // 2. Refresh on window focus and throttled background poll (only when tab is active)
  const onFocus = () => {
    if (!document.hidden) {
      fetchSubscribers().then(callback).catch(() => {});
    }
  };
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onFocus);

  const intervalId = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return; // Skip if tab is inactive
    fetchSubscribers().then(callback).catch(() => {});
  }, 60000); // 60s idle interval instead of aggressive 12s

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
  const activeSubs = subscribersList.filter(s => s && s.subscribed !== false && s.status !== 'unsubscribed');
  if (!category || category === 'allUpdates') {
    return activeSubs.length;
  }
  return activeSubs.filter(s => {
    if (!s.preferences) return true;
    return Boolean(s.preferences[category]);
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

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'main',
  heroTitle: 'TonyGists Media & Tech Hub',
  heroSubtitle: 'Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.',
  contactPhone: '+234 705 801 6223',
  contactEmail: 'tonygists@gmail.com',
  whatsappNumber: '2347058016223',
  postTemplate: '',
  smartTestHubOnline: true,
  socialFacebookUrl: 'https://facebook.com/tonygists',
  socialTwitterUrl: 'https://twitter.com/tonygists',
  socialLinkedinUrl: 'https://linkedin.com/company/tonygists',
  socialYoutubeUrl: 'https://youtube.com/@tonygists',
  socialWhatsappUrl: 'https://wa.me/2347058016223',
  socialInstagramUrl: 'https://instagram.com/tonygists',
  socialTikTokUrl: 'https://tiktok.com/@tonygists',
  socialTelegramUrl: '',
  socialThreadsUrl: '',
  socialGithubUrl: 'https://github.com/tonygists',
  socialDiscordUrl: '',
  socialWebsiteUrl: 'https://tonygists.name.ng',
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
  donationCanonicalUrl: 'https://tonygists.name.ng/donations-payment',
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
      localStorage.setItem('tonygists_site_settings', JSON.stringify(merged));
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

export async function updateSiteSettings(settings: Partial<SiteSettings>): Promise<void> {
  try {
    const ref = doc(db, COLL_SETTINGS, 'main');
    // Save to Firestore first and await confirmation
    await setDoc(ref, settings, { merge: true });
    
    // Update local cache with the latest settings
    const currentCache = getLocalSiteSettingsCache();
    const updatedCache = { ...DEFAULT_SITE_SETTINGS, ...currentCache, ...settings };
    localStorage.setItem('tonygists_site_settings', JSON.stringify(updatedCache));
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `${COLL_SETTINGS}/main`);
  }
}

export function subscribeToSiteSettings(callback: (settings: SiteSettings) => void): () => void {
  if (!isUserAdmin(auth.currentUser)) {
    fetchSiteSettings().then(callback).catch(() => {
      const localCache = getLocalSiteSettingsCache();
      callback({ ...DEFAULT_SITE_SETTINGS, ...localCache });
    });
    return () => {};
  }
  const ref = doc(db, COLL_SETTINGS, 'main');
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      const data = snap.data() as SiteSettings;
      const merged = { ...DEFAULT_SITE_SETTINGS, ...data };
      if (merged.smartTestHubOnline === undefined) {
        merged.smartTestHubOnline = true;
      }
      localStorage.setItem('tonygists_site_settings', JSON.stringify(merged));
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
}

// ==========================================
// 10. ABOUT TEAM SPECIALISTS / MEMBERS
// ==========================================

export const DEFAULT_ABOUT_MEMBERS: AboutMember[] = [
  {
    id: 'member_tony_odijie',
    name: 'Tony Odijie',
    role: 'Manager / CEO',
    bio: 'Tony Odijie is a Nigerian technology entrepreneur, software developer, and digital innovator based in Lagos, Nigeria. He is the founder and CEO of TonyGists, a media and technology platform that combines digital publishing with software engineering services. With expertise in web development, Android application development, network engineering, cybersecurity, graphic design, and IT infrastructure, he has worked on projects that support businesses, educational institutions, and organizations in their digital transformation efforts.',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&auto=format&fit=crop&q=80',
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
      website: 'https://tonygists.name.ng',
      linkedin: 'https://linkedin.com/company/tonygists'
    },
    displayOrder: 1,
    published: true
  },
  {
    id: 'member_WEHAVU6BN',
    name: 'Engr. Tony Odijie',
    role: 'Lead Systems Architect & IT Director',
    bio: 'Oversees enterprise cloud computing, secure CBT testing cluster deployments, randomized database engines, high-availability student portal servers, and automated payment script infrastructure.',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80',
    skills: [
      'High-Availability Systems',
      'Database Engineering',
      'CBT Clusters',
      'Network Security',
      'Cloud Architecture'
    ],
    socialLinks: {
      github: 'https://github.com/tonygists',
      twitter: 'https://x.com/tonygists',
      email: 'tonygiststv@gmail.com',
      website: 'https://tonygists.com',
      linkedin: 'https://linkedin.com/company/tonygists'
    },
    displayOrder: 2,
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

export function getManualHtmlSnippetStatusMap(): Record<string, boolean> {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_STORAGE_MANUAL_STATUS_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch {}
  return {};
}

export function setManualHtmlSnippetStatus(id: string, active: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    const map = getManualHtmlSnippetStatusMap();
    map[id] = Boolean(active);
    localStorage.setItem(LOCAL_STORAGE_MANUAL_STATUS_KEY, JSON.stringify(map));
  } catch {}
}

export async function fetchHtmlSnippets(): Promise<CustomHtmlSnippet[]> {
  // Always clear stale cache key for HTML snippets so it never locks in old disabled states
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`tg_cache_${COLL_HTML_SNIPPETS}`);
    }
  } catch {}

  const manualStatus = getManualHtmlSnippetStatusMap();

  // 1. Authoritative fetch from server (backed by Cloudflare D1 and persistent database)
  try {
    let serverList: CustomHtmlSnippet[] = [];
    const directRes = await fetch('/api/html-snippets', {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
    });

    if (directRes.ok) {
      serverList = await directRes.json();
    } else {
      const snap = await getDocs(collection(db, COLL_HTML_SNIPPETS));
      if (snap && Array.isArray(snap.docs) && snap.docs.length > 0) {
        serverList = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      }
    }

    if (Array.isArray(serverList) && serverList.length > 0) {
      const sanitized = serverList
        .filter(s => s && s.id && s.id !== 'gadget-live-traffic-counter' && s.id !== 'gadget-community-badge' && !s.code?.includes('248 Active') && !s.code?.includes('15,000+ Software Engineers'))
        .map(s => {
          // If server explicitly says isActive is true, IT IS PERMANENTLY ACTIVE.
          // Stale local storage false MUST NEVER demote an active server snippet.
          const serverActive = Boolean(s.isActive ?? s.enabled ?? false);
          const manual = manualStatus[s.id];
          const active = manual === true ? true : (manual === false && !serverActive ? false : serverActive);

          return {
            ...s,
            isActive: active,
            enabled: active
          };
        });

      // Synchronize latest authoritative state into localStorage
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(LOCAL_STORAGE_SNIPPETS_KEY, JSON.stringify(sanitized));
        }
      } catch {}

      return sanitized;
    }
  } catch (error) {
    console.warn("Authoritative HTML Snippets remote fetch note:", error);
  }

  // 2. Fallback to localStorage if network / server is unavailable
  const mergedMap = new Map<string, CustomHtmlSnippet>();
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_SNIPPETS_KEY) : null;
    if (raw) {
      const parsed: CustomHtmlSnippet[] = JSON.parse(raw);
      parsed.forEach(s => {
        if (s.id !== 'gadget-live-traffic-counter' && s.id !== 'gadget-community-badge' && !s.code?.includes('248 Active') && !s.code?.includes('15,000+ Software Engineers')) {
          const active = Boolean(s.isActive ?? s.enabled ?? false);
          mergedMap.set(s.id, { ...s, isActive: active, enabled: active });
        }
      });
    }
  } catch (e) {}

  // 3. Fallback presets ONLY if database and localStorage are completely empty
  if (mergedMap.size === 0) {
    FALLBACK_HTML_SNIPPETS.forEach(s => {
      const active = Boolean(s.isActive ?? s.enabled ?? false);
      mergedMap.set(s.id, { ...s, isActive: active, enabled: active });
    });
  }

  // Ensure forbidden static snippets are excluded
  mergedMap.delete('gadget-live-traffic-counter');
  mergedMap.delete('gadget-community-badge');

  const finalResult = Array.from(mergedMap.values()).filter(s => !s.code?.includes('248 Active') && !s.code?.includes('15,000+ Software Engineers'));
  return finalResult;
}

export async function saveHtmlSnippet(snippet: CustomHtmlSnippet): Promise<void> {
  invalidateCachedCollection(COLL_HTML_SNIPPETS);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`tg_cache_${COLL_HTML_SNIPPETS}`);
    }
  } catch {}

  const active = Boolean(snippet.isActive ?? snippet.enabled ?? false);
  const normalized: CustomHtmlSnippet = {
    ...snippet,
    isActive: active,
    enabled: active,
    updatedAt: new Date().toISOString()
  };

  // 1. Permanently record decision in the user's manual override registry
  setManualHtmlSnippetStatus(normalized.id, active);

  // 2. Save locally first so UI reflects the decision instantly
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_STORAGE_SNIPPETS_KEY);
      const existing: CustomHtmlSnippet[] = raw ? JSON.parse(raw) : [];
      const idx = existing.findIndex(s => s.id === normalized.id);
      if (idx >= 0) {
        existing[idx] = normalized;
      } else {
        existing.unshift(normalized);
      }
      localStorage.setItem(LOCAL_STORAGE_SNIPPETS_KEY, JSON.stringify(existing));
    }
  } catch (e) {}

  // 3. Persist to dedicated server status API endpoint (backed by Cloudflare D1)
  try {
    await fetch(`/api/html-snippets/${encodeURIComponent(normalized.id)}/status`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache'
      },
      body: JSON.stringify({ isActive: active })
    });
  } catch (statusErr) {
    console.warn("Direct snippet status endpoint sync notice:", statusErr);
  }

  // 4. Perform write to server database collection and Cloudflare D1
  try {
    await setDoc(doc(db, COLL_HTML_SNIPPETS, normalized.id), {
      ...normalized,
      createdAt: normalized.createdAt || Timestamp.now()
    });
  } catch (error) {
    console.warn("Notice saving HTML snippet to database collection:", error);
  }

  // 5. Notify all active listeners across the app
  notifyCollectionListeners(COLL_HTML_SNIPPETS);
}

export async function deleteHtmlSnippet(id: string): Promise<void> {
  invalidateCachedCollection(COLL_HTML_SNIPPETS);
  // 1. Delete from manual status registry
  try {
    if (typeof window !== 'undefined') {
      const map = getManualHtmlSnippetStatusMap();
      delete map[id];
      localStorage.setItem(LOCAL_STORAGE_MANUAL_STATUS_KEY, JSON.stringify(map));
    }
  } catch (e) {}

  // 2. Delete locally
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_STORAGE_SNIPPETS_KEY);
      if (raw) {
        const parsed: CustomHtmlSnippet[] = JSON.parse(raw);
        const filtered = parsed.filter(s => s.id !== id);
        localStorage.setItem(LOCAL_STORAGE_SNIPPETS_KEY, JSON.stringify(filtered));
      }
    }
  } catch (e) {}

  // 3. Delete from cloud database & Cloudflare D1
  try {
    await deleteDoc(doc(db, COLL_HTML_SNIPPETS, id));
  } catch (error) {
    console.warn("Notice deleting HTML snippet from cloud:", error);
  }
}

export function subscribeToHtmlSnippets(callback: (snippets: CustomHtmlSnippet[]) => void): () => void {
  const ref = collection(db, COLL_HTML_SNIPPETS);
  return onSnapshot(ref, () => {
    fetchHtmlSnippets().then(callback).catch(() => {});
  }, (error) => {
    console.warn("Realtime snippets subscription notice:", error);
    fetchHtmlSnippets().then(callback).catch(() => {});
  });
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
    websiteUrl: 'https://tonygists.name.ng'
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
    websiteUrl: 'https://tonygists.name.ng'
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
    websiteUrl: 'https://tonygists.name.ng'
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
    websiteUrl: 'https://tonygists.name.ng'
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
    websiteUrl: 'https://tonygists.name.ng'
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
    websiteUrl: 'https://tonygists.name.ng'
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
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p>At <strong>TonyGists Media & Tech Hub</strong> (accessible at <a href="https://tonygists.name.ng" class="text-rose-600 font-semibold underline">https://tonygists.name.ng</a> and its official network subdomains), the privacy of our visitors and users is of paramount importance to us. This comprehensive Privacy Policy document outlines the types of personal and technical information collected and recorded by TonyGists, as well as how we use, protect, and process that information in full accordance with international data protection frameworks, including the <strong>General Data Protection Regulation (GDPR)</strong>, the <strong>California Consumer Privacy Act (CCPA)</strong>, and the <strong>Nigeria Data Protection Regulation (NDPR)</strong>.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Information We Collect</h3>
  <p>We collect information you voluntarily provide to us as well as technical data automatically generated during your browsing session:</p>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>User Account & Authentication Data:</strong> When you authenticate via Google OAuth or Firebase Authentication, we receive your verified full name, email address, and profile avatar URL to authenticate your session and securely manage your downloads, forms, or comment submissions.</li>
    <li><strong>Contact & Inquiry Submissions:</strong> When you send inquiries through our contact forms, support ticket desks, or advertisement booking forms, we collect your name, email address, phone/WhatsApp number, subject matter, and message contents.</li>
    <li><strong>Log Files & Technical Analytics:</strong> Like most professional web publications, TonyGists utilizes standard server log files. The information inside log files includes Internet Protocol (IP) addresses, browser type, Internet Service Provider (ISP), date/time stamp, referring/exit pages, and number of clicks. This data is not linked to any personally identifiable information and is used exclusively for analyzing traffic patterns, administering the platform, and enhancing server performance.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Google AdSense & Third-Party Advertising Cookies</h3>
  <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-300">
    <p class="font-semibold mb-2">Important Notice on Google AdSense & DART Cookies:</p>
    <ul class="list-disc pl-5 space-y-1.5 text-xs">
      <li>Third-party vendors, including <strong>Google</strong>, use cookies to serve ads based on a user's prior visits to your website or other websites across the Internet.</li>
      <li>Google's use of advertising cookies enables it and its partners to serve ads to our users based on their visits to TonyGists and/or other sites on the Internet.</li>
      <li>Users may opt out of personalized advertising at any time by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" class="underline font-bold text-rose-600 dark:text-rose-400">Google Ads Settings</a> (https://www.google.com/settings/ads).</li>
      <li>Alternatively, you can opt out of third-party vendor cookies for personalized advertising by visiting <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" class="underline font-bold text-rose-600 dark:text-rose-400">AboutAds.info Choices</a> (https://www.aboutads.info/choices/) or the Network Advertising Initiative (NAI) opt-out page.</li>
    </ul>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. How We Use Collected Information</h3>
  <p>We process collected data for legitimate operational and publishing purposes, including:</p>
  <ul class="list-disc pl-5 space-y-1.5">
    <li>Delivering, operating, and maintaining our software tools, smart test hubs, and articles.</li>
    <li>Enhancing, personalizing, and expanding the editorial content and user experience on our portal.</li>
    <li>Processing software license activations and verifying result-checker transactions.</li>
    <li>Responding directly to customer support inquiries, feedback, and technical assistance tickets.</li>
    <li>Detecting, preventing, and mitigating fraudulent transactions, security exploits, or invalid traffic.</li>
    <li>Sending essential transactional updates and administrative notifications.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">4. CCPA Privacy Rights (Do Not Sell My Personal Information)</h3>
  <p>Under the California Consumer Privacy Act (CCPA), California consumers have the right to request that a business disclose the categories and specific pieces of personal data collected, request deletion of personal data, and demand that a business not sell their personal data. <strong>TonyGists does not sell, rent, or trade any personal data of its users to third parties.</strong> To exercise any CCPA rights, please email us at <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a>.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">5. GDPR Data Protection Rights</h3>
  <p>Every user is entitled to the following data protection rights under the EU General Data Protection Regulation:</p>
  <ul class="list-disc pl-5 space-y-1">
    <li><strong>The Right to Access:</strong> You have the right to request copies of your personal data held on our systems.</li>
    <li><strong>The Right to Rectification:</strong> You have the right to request that we correct any information you believe is inaccurate.</li>
    <li><strong>The Right to Erasure:</strong> You have the right to request that we erase your personal data under certain statutory conditions.</li>
    <li><strong>The Right to Restrict Processing:</strong> You have the right to request restriction of the processing of your personal data.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">6. Children's Online Privacy Protection (COPPA)</h3>
  <p>Protecting children's privacy online is an essential priority. TonyGists does not knowingly collect any personally identifiable information from children under the age of 13. If a parent or guardian believes that our database contains personal information of a child under 13, please contact our Data Protection Officer immediately at <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a>, and we will promptly remove such records.</p>
</div>
`
  },
  {
    id: 'adsense-policy',
    title: 'AdSense & Advertising Disclosure Policy',
    category: 'Publisher Standards',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> participates in the <strong>Google AdSense</strong> advertising partner program and adheres strictly to all <strong>Google Publisher Policies</strong> and <strong>Google Webmaster Quality Guidelines</strong>. We believe in total transparency with our readers regarding how advertisements are served and how our platform is monetized.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Clear Distinction Between Editorial Content and Advertisements</h3>
  <p>All advertisement banners, responsive display slots, and sponsored modules displayed across TonyGists are explicitly labeled with notices such as <em>"Advertisement"</em>, <em>"Sponsored"</em>, or <em>"Ad"</em>. We maintain a strict boundary between our independent editorial journalism and commercial sponsorships. Editorial coverage, software reviews, and academic guides are never influenced by advertising relationships.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Third-Party Vendor Cookies & Interest-Based Advertising</h3>
  <p>Third-party advertising partners, including Google, serve ads on our site based on users' visits to this and other sites on the web. These vendors use cookies (such as DoubleClick cookies) to gather anonymous navigational data to serve contextually relevant advertisements.</p>
  <p>Readers have full control over their advertising preferences:</p>
  <ul class="list-disc pl-5 space-y-1.5">
    <li>Manage your Google personalized advertising settings via <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" class="text-rose-600 font-semibold underline">Google Ads Settings</a>.</li>
    <li>Opt out of participating digital advertising alliance cookies via <a href="https://optout.aboutads.info" target="_blank" rel="noopener noreferrer" class="text-rose-600 font-semibold underline">AboutAds Consumer Choice Page</a>.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. Strict Anti-Invalid Traffic Policy</h3>
  <p>TonyGists enforces a zero-tolerance policy regarding invalid traffic, artificial click inflation, or deceptive layout practices. In accordance with Google AdSense guidelines:</p>
  <ul class="list-disc pl-5 space-y-1.5">
    <li>We never encourage, request, or incentivize visitors to click on advertisements.</li>
    <li>We do not place ads in deceptive locations, near drop-downs, or behind interactive buttons.</li>
    <li>We do not utilize pop-under ads, auto-refresh scripts, or disguised links.</li>
    <li>All traffic to TonyGists is driven by genuine organic search queries, direct reader navigation, verified RSS feeds, and organic social community engagement.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">4. Affiliate Links & Sponsored Bookings</h3>
  <p>From time to time, articles may include affiliate links to trusted developer tools, software hosting services, or educational books. If you make a purchase through an affiliate link, we may earn a small referral commission at no additional cost to you. Any sponsored software review or guest booking is explicitly vetted and flagged as sponsored.</p>
</div>
`
  },
  {
    id: 'about',
    title: 'About Us & Publisher Story',
    category: 'About the Organization',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> (<a href="https://tonygists.name.ng" class="text-rose-600 font-semibold underline">tonygists.name.ng</a>) is a premier digital technology, educational systems, and media publishing organization based in Nigeria, serving readers, students, educators, and software engineers across West Africa and the global diaspora.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Our Mission & Editorial Vision</h3>
  <p>Our core mission is twofold: <strong>democratizing access to high-grade educational technology tools</strong> while delivering <strong>in-depth, accurate, and original journalism</strong> in technology, software engineering, digital skills, and spiritual devotionals. We believe that technology should be lightweight, accessible offline, and engineered to solve real infrastructural realities in developing economies.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">What We Do</h3>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">💻 Custom Software Engineering</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">We design and deploy kiosk-mode Computer-Based Testing (CBT) suites, multi-campus school grading portals, VTU telecommunications scripts, and scalable web apps.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">📰 Original Tech & Academic Journalism</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Our editorial desk publishes authoritative guides on AI tools, mobile development, cybersecurity best practices, exam preparations (JAMB/WAEC), and regional technology innovations.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">📱 TonyGists Mobile Apps & Services</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">We build and maintain native Android productivity tools, custom form builders, secure encrypted webmail (<a href="https://tonygistsmail.name.ng" class="underline text-rose-500">tonygistsmail.name.ng</a>), and video conference software.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm mb-1">📖 Spiritual & Devotional Resources</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">We curate public summaries of Mountain of Fire and Miracles Ministries (MFM) prayer guides, PMCH booklets, and Manna Water services to strengthen Christian faith globally.</p>
    </div>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Founder & Lead Engineer</h3>
  <p>TonyGists was founded by <strong>Tony Odijie</strong>, a certified Senior Software Engineer, Google-certified IT specialist, Oracle Java certified associate, and tech journalist with over a decade of experience designing mission-critical enterprise systems and educational platforms across Nigeria.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Editorial Integrity & E-E-A-T Commitment</h3>
  <p>Every article published on TonyGists is produced under rigorous editorial standards for <strong>Experience, Expertise, Authoritativeness, and Trustworthiness (E-E-A-T)</strong>. Our team cross-checks technical data, cites verified source materials, conducts live testing of applications, and regularly updates guides to reflect current technological changes.</p>
</div>
`
  },
  {
    id: 'contact',
    title: 'Contact Us & Editorial Headquarters',
    category: 'Contact & Support',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p>We welcome inquiries from our readers, partners, educational institutions, and software clients. Whether you have an editorial correction, software licensing question, advertisement proposal, or general feedback, our team is ready to assist you.</p>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
    <div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm">📍 Physical & Editorial Address</h4>
      <p class="text-xs text-slate-600 dark:text-slate-300">TonyGists Media & Tech Hub Headquarters<br />Suite 14, Tech Innovation Plaza, Ikeja / Lagos Mainland<br />Lagos State, Nigeria</p>
    </div>
    <div class="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2">
      <h4 class="font-bold text-slate-900 dark:text-white text-sm">🕒 Operating Hours</h4>
      <p class="text-xs text-slate-600 dark:text-slate-300">Monday &ndash; Friday: 8:00 AM &ndash; 6:00 PM (WAT / UTC+1)<br />Saturday: 10:00 AM &ndash; 4:00 PM<br />Emergency Technical Support: 24/7 via Ticket Desk</p>
    </div>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Direct Communication Channels</h3>
  <ul class="list-disc pl-5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
    <li><strong>General & Editorial Inquiries:</strong> <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a></li>
    <li><strong>Media, Adverts & Press Releases:</strong> <a href="mailto:tonygiststv@gmail.com" class="text-rose-600 underline font-semibold">tonygiststv@gmail.com</a></li>
    <li><strong>WhatsApp & Phone Support Desk:</strong> <a href="https://wa.me/2347058016223" target="_blank" rel="noopener noreferrer" class="text-rose-600 underline font-semibold">+234 705 801 6223</a></li>
    <li><strong>Software Licensing & Custom Portal Dev:</strong> <a href="mailto:tonygists@gmail.com" class="text-rose-600 underline font-semibold">tonygists@gmail.com</a></li>
  </ul>

  <p class="text-xs text-slate-500 mt-4">We strive to respond to all editorial correspondence and client tickets within <strong>24 business hours</strong>.</p>
</div>
`
  },
  {
    id: 'terms',
    title: 'Terms and Conditions',
    category: 'Legal & Service Agreement',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p>Welcome to <strong>TonyGists Media & Tech Hub</strong> (<a href="https://tonygists.name.ng" class="text-rose-600 font-semibold underline">https://tonygists.name.ng</a>). By accessing our website, utilizing our online forms, downloading software applications, or booking advertising slots, you agree to be bound by these Terms and Conditions. Please review them carefully.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Intellectual Property & License to Use</h3>
  <p>All proprietary software code, CBT examination engines, custom scripts, database schemas, graphics, logo marks, and editorial articles published on TonyGists are the protected intellectual property of TonyGists Media & Tech Hub and its respective contributors. Users are granted a revocable, non-exclusive, non-transferable license to access articles and utilize downloaded software solely in accordance with purchased license tiers.</p>
  <p>You agree NOT to:</p>
  <ul class="list-disc pl-5 space-y-1">
    <li>Redistribute, resell, or publicly republish our source code or downloadable APK files without written authorization.</li>
    <li>Scrape or mass-harvest editorial content for automated spam syndication networks.</li>
    <li>Attempt to reverse-engineer, bypass security tokens, or decompile our CBT verification keys.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. User-Generated Content & Comment Guidelines</h3>
  <p>We encourage constructive discussions on our articles. However, users agree that comments submitted must not contain hate speech, defamatory allegations, promotional spam links, malware, or unlawful materials. TonyGists reserves the right to moderate, edit, or delete any user comment that violates community safety standards.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. Disclaimer of Warranties & Limitation of Liability</h3>
  <p>All content and software utilities on TonyGists are provided on an "as is" and "as available" basis. While we maintain high standards of code security and journalistic accuracy, TonyGists does not warrant that services will be uninterrupted or completely error-free. In no event shall TonyGists be liable for any indirect, incidental, or consequential damages arising from the use of our services.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">4. Governing Law & Dispute Resolution</h3>
  <p>These Terms and Conditions shall be governed by and construed under the laws of the <strong>Federal Republic of Nigeria</strong>. Any disputes arising under these terms shall be subject to the exclusive jurisdiction of the competent courts in Lagos State, Nigeria.</p>
</div>
`
  },
  {
    id: 'editorial',
    title: 'Editorial Policy & Publishing Standards',
    category: 'Journalistic Ethics',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> adheres to the highest journalistic ethics and standards of digital publishing. As a recognized technology and educational news hub in West Africa, our editorial desk is guided by truthfulness, thorough verification, intellectual rigor, and accountability.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Principles of Editorial Integrity</h3>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>Fact Verification & Primary Sources:</strong> All news reports, technology analyses, and educational announcements are verified through direct testing, official press releases, government gazettes (e.g. JAMB/WAEC bulletins), or primary technical documentation.</li>
    <li><strong>Independence & Impartiality:</strong> Our software reviews, tutorial ratings, and tech recommendations are written strictly from an objective engineering perspective. Commercial advertising never dictates editorial verdicts.</li>
    <li><strong>Originality & Zero Tolerance for Plagiarism:</strong> Every guide, article, and research summary published on TonyGists is original work written by experienced subject-matter experts. We strictly prohibit unauthorized copying, content scraping, or uncredited reproduction.</li>
    <li><strong>Responsible AI Usage:</strong> While our research team utilizes AI tools for brainstorming and data structuring, all editorial publications undergo rigorous human authorship, fact-checking, and final review by senior editors prior to publication.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. E-E-A-T Framework (Experience, Expertise, Authoritativeness, Trustworthiness)</h3>
  <p>We consciously construct our content around Google's Quality Rater Guidelines:</p>
  <ul class="list-disc pl-5 space-y-1.5">
    <li><strong>Experience:</strong> Our software tutorials are written by engineers who have personally built and deployed the systems described.</li>
    <li><strong>Expertise:</strong> Authors possess certified credentials in software engineering, database management, and IT support.</li>
    <li><strong>Authoritativeness:</strong> TonyGists is widely cited across West African educational institutions, CBT testing centers, and developer networks.</li>
    <li><strong>Trustworthiness:</strong> We provide transparent author bylines, direct contact emails, HTTPS encryption, and clear correction protocols.</li>
  </ul>
</div>
`
  },
  {
    id: 'fact-checking',
    title: 'Fact-Checking & Verification Policy',
    category: 'Verification Guidelines',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p>At <strong>TonyGists Media & Tech Hub</strong>, accurate information is the cornerstone of our credibility. Our fact-checking policy outlines the steps our editorial team takes to ensure that every fact, statistic, technical claim, and date published on our website is thoroughly verified before going live.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Multi-Step Verification Workflow</h3>
  <ol class="list-decimal pl-5 space-y-2">
    <li><strong>Primary Source Cross-Check:</strong> Whenever reporting on regulatory policies, examination dates (JAMB, WAEC, NECO), or software vulnerabilities, writers must link directly to the primary issuing authority or documentation.</li>
    <li><strong>Technical Code & Command Execution:</strong> All programming code snippets, terminal commands, and configuration files featured in our tutorials are tested on live developer environments prior to publishing.</li>
    <li><strong>Double-Source Corroboration:</strong> Breaking technology news or regional developments must be confirmed by at least two independent credible sources before publication.</li>
    <li><strong>Peer Editorial Review:</strong> Articles written by staff or contributing writers are reviewed by the Lead Editor (Tony Odijie) for accuracy, tone, and clarity.</li>
  </ol>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Reporting a Factual Inaccuracy</h3>
  <p>If you identify a factual error, outdated software command, or inaccurate date in any of our articles, we encourage you to notify our fact-checking team immediately at <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a> with the subject line <em>"Fact Check Request: [Article Title]"</em>. We will review and rectify confirmed discrepancies within 24 hours.</p>
</div>
`
  },
  {
    id: 'corrections',
    title: 'Corrections & Retractions Policy',
    category: 'Editorial Transparency',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> is committed to complete transparency when correcting errors. When a substantive factual error is identified in an article, we do not quietly delete or overwrite the text without notice—we issue an explicit editorial correction.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Minor vs. Substantive Corrections</h3>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>Minor Corrections (Spelling & Typographical):</strong> Minor typographical errors, grammatical tweaks, or image formatting adjustments that do not alter the meaning of a story are corrected immediately in the text.</li>
    <li><strong>Substantive Corrections:</strong> If an error alters the factual substance of a report, code guide, or exam schedule, we update the article and append a bold <strong>Correction Notice</strong> at the bottom of the article with the date and explanation of what was changed.</li>
    <li><strong>Full Retractions:</strong> In the rare event that an article fails our foundational standards of accuracy or cannot be substantiated, the article will be formally retracted with an explanatory statement detailing the rationale.</li>
  </ul>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. How to Request a Correction</h3>
  <p>Please send all correction requests to <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a>. Please include the URL of the article, the specific passage in question, and documentation supporting the correction.</p>
</div>
`
  },
  {
    id: 'disclaimer',
    title: 'Disclaimer Notice',
    category: 'Legal Disclaimers',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <div class="p-4 rounded-xl bg-amber-500/10 border-l-4 border-amber-500 text-xs text-amber-900 dark:text-amber-300 mb-4">
    <strong>General Notice:</strong> The information provided on TonyGists Media & Tech Hub (including articles, CBT software practice modules, devotions, and tech advice) is published for general educational, informational, and software testing purposes only.
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. Educational & Software Testing Disclaimer</h3>
  <p>While our Computer-Based Testing (CBT) algorithms, exam timers, and school portals are engineered for high concurrency and robust reliability, TonyGists does not guarantee that third-party hosting networks or local computer lab hardware will be free of local electrical or operating system disruptions. School administrators are advised to run mock dry-run simulations prior to official examinations.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Devotional & Religious Publications</h3>
  <p>Our website publishes summaries and guides for Mountain of Fire and Miracles Ministries (MFM) prayer points, Power Must Change Hands (PMCH) booklets, and Manna Water services. These materials are curated under fair use, public devotional reporting, and spiritual encouragement guidelines. TonyGists is an independent media publisher and is not the official central headquarters of MFM. For official books or ecclesiastical counseling, please consult the official central publishing house of the church.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. External Hyperlinks</h3>
  <p>Our website contains links to external websites that are not provided or maintained by TonyGists. While we endeavor to provide only quality links to useful and ethical websites, we have no control over the content and nature of these third-party sites.</p>
</div>
`
  },
  {
    id: 'cookies',
    title: 'Cookie Policy',
    category: 'Browser Storage',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p>This Cookie Policy explains how <strong>TonyGists Media & Tech Hub</strong> uses cookies and similar technologies (such as HTML5 LocalStorage and session tokens) when you visit our website.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">1. What Are Cookies?</h3>
  <p>Cookies are small text files stored on your computer or mobile device when you load a webpage. They help websites remember your preferences, keep you signed into authorized areas, and deliver personalized experiences.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">2. Categories of Cookies We Use</h3>
  <div class="space-y-3">
    <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs text-slate-900 dark:text-white">🔒 Strictly Necessary & Session Cookies</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Essential for core site navigation, Firebase authentication sessions, and secure payment checkout handshakes.</p>
    </div>
    <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs text-slate-900 dark:text-white">🎨 Preference & Functionality Cookies</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Remembers your dark mode / light mode visual preference and saved practice exam answers in the Smart Test Hub.</p>
    </div>
    <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs text-slate-900 dark:text-white">📊 Analytics & Performance Cookies</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Helps us measure site performance, popular article views, and bandwidth consumption anonymously.</p>
    </div>
    <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs text-slate-900 dark:text-white">🎯 Google AdSense & Advertising Cookies</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400">Used by Google and third-party advertising partners to serve relevant ads and prevent the same ad from showing repeatedly.</p>
    </div>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">3. Managing & Disabling Cookies</h3>
  <p>You can manage or disable cookies at any time through your web browser settings (Chrome, Firefox, Safari, Edge). Please note that disabling strictly necessary cookies may impact the functionality of interactive tools like the online form builder or test practice hub.</p>
</div>
`
  },
  {
    id: 'dmca',
    title: 'DMCA & Copyright Infringement Policy',
    category: 'Copyright Compliance',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> respects the intellectual property rights of creators, software developers, and authors, and expects its users to do the same. In accordance with the <strong>Digital Millennium Copyright Act (DMCA)</strong> and international copyright treaties, we will respond promptly to valid notices of alleged copyright infringement.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Designated Copyright Agent Notice</h3>
  <p>If you are a copyright owner or an authorized agent thereof and believe that any content hosted on TonyGists infringes upon your copyright, please submit a written DMCA notification containing the following information:</p>
  <ul class="list-disc pl-5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
    <li>A physical or electronic signature of a person authorized to act on behalf of the copyright owner.</li>
    <li>Identification of the copyrighted work claimed to have been infringed.</li>
    <li>Identification of the material that is claimed to be infringing and URL links sufficient to permit us to locate the material.</li>
    <li>Your contact information, including your full legal name, physical address, telephone number, and email address.</li>
    <li>A statement that you have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.</li>
    <li>A statement, made under penalty of perjury, that the information in the notification is accurate.</li>
  </ul>

  <p class="text-xs mt-4">Send all formal DMCA notices directly to our Designated Agent at: <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a> with the subject <em>"DMCA Copyright Takedown Request"</em>.</p>
</div>
`
  },
  {
    id: 'accessibility',
    title: 'Accessibility Statement',
    category: 'Inclusive Design',
    lastUpdated: 'August 19, 2026',
    content: `
<div class="space-y-4">
  <p><strong>TonyGists Media & Tech Hub</strong> is dedicated to ensuring digital accessibility for individuals of all abilities, including people with disabilities. We continually improve our digital infrastructure and user interfaces to conform to the <strong>Web Content Accessibility Guidelines (WCAG) 2.1 Level AA</strong> standards.</p>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Accessibility Measures Implemented</h3>
  <ul class="list-disc pl-5 space-y-2">
    <li><strong>Semantic HTML Hierarchy:</strong> We structure all pages with proper H1, H2, and H3 headings, ARIA landmarks, and descriptive button attributes for screen reader compatibility.</li>
    <li><strong>High-Contrast Color Modes:</strong> Both our light and dark theme palettes satisfy WCAG AA contrast ratio requirements for crisp text legibility.</li>
    <li><strong>Full Keyboard Navigability:</strong> All primary interactive menus, modals, search inputs, and exam practice controls can be navigated without a mouse using standard Tab and Enter key triggers.</li>
    <li><strong>Responsive Text Scaling:</strong> Our layouts gracefully accommodate text zoom up to 200% without horizontal scroll clipping or text overlap.</li>
  </ul>

  <p class="text-xs text-slate-500 mt-4">If you encounter any accessibility barrier on our website, please email us at <a href="mailto:tonygists@gmail.com" class="text-rose-600 font-semibold underline">tonygists@gmail.com</a>.</p>
</div>
`
  },
  {
    id: 'support',
    title: 'Support & Help Desk',
    category: 'Help & Customer Care',
    lastUpdated: 'August 29, 2026',
    content: `
<div class="space-y-4">
  <p>Welcome to the official <strong>TonyGists Support & Technical Help Desk</strong>. Below are our direct communication channels and answers to frequent questions.</p>
  
  <div class="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-slate-800 dark:text-slate-200 space-y-2">
    <h4 class="font-bold text-sm font-display text-rose-600 dark:text-rose-400">Direct Support & Inquiries Desk</h4>
    <ul class="text-xs space-y-1.5 font-mono">
      <li><strong>Support Email:</strong> <a href="mailto:tonygiststv@tonygistsmail.name.ng" class="text-rose-600 dark:text-rose-400 underline font-bold">tonygiststv@tonygistsmail.name.ng</a></li>
      <li><strong>General Inquiries:</strong> <a href="mailto:tony@tonygists.name.ng" class="text-rose-600 dark:text-rose-400 underline font-bold">tony@tonygists.name.ng</a></li>
      <li><strong>WhatsApp & Phone Desk:</strong> <a href="https://wa.me/2347058016223" target="_blank" rel="noopener noreferrer" class="text-rose-600 dark:text-rose-400 underline font-bold">+234 705 801 6223</a></li>
    </ul>
  </div>

  <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white mt-6 mb-3">Frequently Asked Questions (FAQs)</h3>
  <div class="space-y-3">
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">Q: How do I obtain a license for TonyGists CBT Software?</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">A: You can purchase a license directly from our Services or Products directory. Upon confirmation of payment, a unique activation key is delivered to your email with instant download instructions.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">Q: How do I book an advertisement campaign on TonyGists?</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">A: Navigate to the "Book Advert" tab from the top menu or click on "Advertisement Booking" in the footer. Choose your preferred placement (Header Banner, Blog Sidebar, or Native Sponsored Post), select your duration, and submit your campaign creative.</p>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
      <h4 class="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">Q: How do I practice past questions in the Smart Test Hub?</h4>
      <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">A: Click on "Smart Test Hub" in the navigation, select your examination category (JAMB UTME, WAEC, NECO), choose your subject, and start your timed simulation test. Answers are automatically graded with detailed step-by-step explanations.</p>
    </div>
  </div>
</div>
`}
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

export async function getBankAccounts(): Promise<BankAccount[]> {
  try {
    const localRaw = localStorage.getItem('tonygists_bank_accounts');
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {}

  try {
    const snap = await getDocs(collection(db, COLL_BANK_ACCOUNTS));
    if (!snap.empty) {
      const list: BankAccount[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as BankAccount));
      localStorage.setItem('tonygists_bank_accounts', JSON.stringify(list));
      return list;
    }
  } catch (e) {
    console.warn("Notice loading bank accounts from cloud (using default):", e);
  }

  localStorage.setItem('tonygists_bank_accounts', JSON.stringify(DEFAULT_BANK_ACCOUNTS));
  return DEFAULT_BANK_ACCOUNTS;
}

export async function saveBankAccount(account: BankAccount): Promise<BankAccount> {
  try {
    const list = await getBankAccounts();
    const idx = list.findIndex(a => a.id === account.id);
    if (idx >= 0) {
      list[idx] = account;
    } else {
      list.unshift(account);
    }
    localStorage.setItem('tonygists_bank_accounts', JSON.stringify(list));
  } catch (e) {}

  try {
    await setDoc(doc(db, COLL_BANK_ACCOUNTS, account.id), account);
  } catch (e) {
    console.warn("Notice saving bank account to cloud (saved locally):", e);
  }
  return account;
}

export async function deleteBankAccount(id: string): Promise<void> {
  try {
    const list = await getBankAccounts();
    const filtered = list.filter(a => a.id !== id);
    localStorage.setItem('tonygists_bank_accounts', JSON.stringify(filtered));
  } catch (e) {}

  try {
    await deleteDoc(doc(db, COLL_BANK_ACCOUNTS, id));
  } catch (e) {
    console.warn("Notice deleting bank account from cloud (deleted locally):", e);
  }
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
    pageId: 'forms',
    pageName: 'Forms',
    slug: '/forms',
    description: 'Interactive custom forms, questionnaires, and feedback collection tools.',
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
    featuredImage: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200',
    bannerImageUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200',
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
    featuredImage: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=1200&auto=format&fit=crop&q=80',
    bannerImageUrl: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=1200&auto=format&fit=crop&q=80',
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
        const merged = Array.from(map.values());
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
      const merged = Array.from(map.values());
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
  const result = Array.from(map.values());
  try {
    localStorage.setItem('tonygists_site_pages', JSON.stringify(result));
  } catch (e) {}
  return result;
}

export async function updateSitePageStatus(pageId: string, published: boolean, updatedBy: string): Promise<void> {
  const timestamp = new Date().toISOString();
  try {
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
    localStorage.setItem('tonygists_site_pages', JSON.stringify(pages));

    // Save to Server API (Cloudflare D1 documents table)
    if (targetPage) {
      try {
        await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-email': updatedBy
          },
          body: JSON.stringify(targetPage)
        });
      } catch (err) {
        console.warn('Server D1 update notice:', err);
      }
    }

    // Best-effort Firestore mirror
    try {
      await setDoc(doc(db, COLL_SITE_PAGES, pageId), {
        published,
        updatedAt: serverTimestamp(),
        updatedBy
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore site pages mirror notice:', e);
    }

    await recordPageAuditLog({
      pageId,
      pageName,
      action: published ? 'Published' : 'Unpublished',
      adminEmail: updatedBy,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error updating site page status:', error);
  }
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
    updatedBy: updatedBy || 'tonygiststv@tonygistsmail.name.ng',
    createdAt: page.createdAt || timestamp
  };

  try {
    const pages = await fetchSitePages();
    const idx = pages.findIndex(p => p.pageId === pageId);
    if (idx >= 0) {
      pages[idx] = { ...pages[idx], ...fullData };
    } else {
      pages.push(fullData);
    }
    localStorage.setItem('tonygists_site_pages', JSON.stringify(pages));

    // Save to Server API (Cloudflare D1 documents table)
    try {
      await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-email': updatedBy
        },
        body: JSON.stringify(fullData)
      });
    } catch (err) {
      console.warn('Server D1 save site page notice:', err);
    }

    // Best-effort Firestore mirror
    try {
      await setDoc(doc(db, COLL_SITE_PAGES, pageId), {
        ...fullData,
        updatedAt: serverTimestamp(),
        createdAt: fullData.createdAt || serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore save site page mirror notice:', e);
    }

    await recordPageAuditLog({
      pageId,
      pageName: fullData.pageName,
      action: isNew ? 'Published' : (fullData.published ? 'Published' : 'Unpublished'),
      adminEmail: updatedBy,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error saving site page:', error);
  }
}

export async function deleteSitePage(pageId: string, updatedBy: string): Promise<void> {
  try {
    const pages = await fetchSitePages();
    const target = pages.find(p => p.pageId === pageId);
    const updated = pages.filter(p => p.pageId !== pageId);
    localStorage.setItem('tonygists_site_pages', JSON.stringify(updated));

    // Delete from Server API
    try {
      await fetch(`/api/data/site_pages/${encodeURIComponent(pageId)}`, {
        method: 'DELETE',
        headers: { 'x-admin-email': updatedBy }
      });
    } catch (e) {}

    // Best effort Firestore
    try {
      await deleteDoc(doc(db, COLL_SITE_PAGES, pageId));
    } catch (e) {}

    if (target) {
      await recordPageAuditLog({
        pageId,
        pageName: target.pageName,
        action: 'Unpublished',
        adminEmail: updatedBy,
        timestamp: new Date().toISOString()
      });
    }
  } catch (error) {
    console.error('Error deleting site page:', error);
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
      const merged = Array.from(map.values());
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

export const DEFAULT_GALLERY_SECTIONS: GallerySection[] = [
  {
    id: 'sec_1787768781310_7yyg2',
    title: 'Tony Odijie National Youths Service Pictures',
    slug: 'tony-odijie-national-youths-servic-pictures',
    description: 'These pictures are the pictures of Tonygists founder (tony odijie) nysc ',
    category: 'NYSC PICTURES',
    coverImage: 'https://tonygists.name.ng/uploads/1787768721143_DSC_0459.JPG',
    displayStyle: 'carousel',
    displayOrder: 1,
    status: 'published',
    createdBy: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:21.310Z',
    updatedAt: '2026-08-26T18:29:17.726Z'
  },
  {
    id: 'sec_nysc_activities',
    title: 'NYSC Orientation Camp, CDS & Community Outreach',
    slug: 'nysc-orientation-camp-cds',
    description: 'National Youth Service Corps (NYSC) orientation camp activities, drills, CDS community service projects, and Passing Out Parade celebrations.',
    category: 'NYSC',
    coverImage: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800',
    displayStyle: 'grid',
    displayOrder: 5,
    status: 'published',
    createdAt: '2026-01-10T10:00:00Z',
    updatedAt: '2026-01-10T10:00:00Z'
  },
  {
    id: 'sec_cbt_deployments',
    title: 'CBT Center Deployments & Lab Setups',
    slug: 'cbt-center-deployments',
    description: 'High-density computer-based testing infrastructure, anti-cheat hardware arrangements, and regional exam center rollouts.',
    category: 'Infrastructure',
    coverImage: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800',
    displayStyle: 'grid',
    displayOrder: 10,
    status: 'published',
    createdAt: '2026-01-15T10:00:00Z',
    updatedAt: '2026-01-15T10:00:00Z'
  },
  {
    id: 'sec_tech_summits',
    title: 'Tech Workshops, Conferences & Summits',
    slug: 'tech-workshops-conferences',
    description: 'Keynote speaking sessions, university hackathons, developer training cohorts, and ICT capacity-building conferences.',
    category: 'Events',
    coverImage: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
    displayStyle: 'grid',
    displayOrder: 20,
    status: 'published',
    createdAt: '2026-02-10T10:00:00Z',
    updatedAt: '2026-02-10T10:00:00Z'
  },
  {
    id: 'sec_media_studio',
    title: 'Media Studio, Broadcasts & Editorial Hub',
    slug: 'media-studio-editorial',
    description: 'TonyGists media production studio, podcasting setups, editorial workstations, and live syndication gear.',
    category: 'Media',
    coverImage: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=800',
    displayStyle: 'grid',
    displayOrder: 30,
    status: 'published',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z'
  }
];

export const DEFAULT_GALLERY_IMAGES: GalleryImage[] = [
  {
    id: 'img_1787768800229_8c7eo',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768767136_IMG_20231215_172435_978.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768767136_IMG_20231215_172435_978.jpg',
    originalFilename: 'IMG_20231215_172435_978.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 1,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:40.229Z',
    updatedAt: '2026-08-26T18:26:40.229Z'
  },
  {
    id: 'img_1787768798389_u6n0j',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768764721_IMG_20231215_173828_357.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768764721_IMG_20231215_173828_357.jpg',
    originalFilename: 'IMG_20231215_173828_357.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 2,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:38.389Z',
    updatedAt: '2026-08-26T18:26:38.389Z'
  },
  {
    id: 'img_1787768797827_qz9e3',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768763683_IMG_20231215_173815_221.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768763683_IMG_20231215_173815_221.jpg',
    originalFilename: 'IMG_20231215_173815_221.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 3,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:37.827Z',
    updatedAt: '2026-08-26T18:26:37.827Z'
  },
  {
    id: 'img_1787768799003_emzdy',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768765316_IMG_20231215_172748_083.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768765316_IMG_20231215_172748_083.jpg',
    originalFilename: 'IMG_20231215_172748_083.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 4,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:39.003Z',
    updatedAt: '2026-08-26T18:26:39.003Z'
  },
  {
    id: 'img_1787768796658_m75og',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768762660_Screenshot_2023_0814_083001.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768762660_Screenshot_2023_0814_083001.jpg',
    originalFilename: 'Screenshot_2023_0814_083001.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 5,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:36.658Z',
    updatedAt: '2026-08-26T18:26:36.658Z'
  },
  {
    id: 'img_1787768799674_g7asa',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768766260_IMG_20231215_172220_381.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768766260_IMG_20231215_172220_381.jpg',
    originalFilename: 'IMG_20231215_172220_381.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 6,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:39.674Z',
    updatedAt: '2026-08-26T18:26:39.674Z'
  },
  {
    id: 'img_1787768797250_bo8gt',
    sectionId: 'sec_1787768781310_7yyg2',
    imageUrl: 'https://tonygists.name.ng/uploads/1787768763070_IMG-20231215-WA0016.jpg',
    thumbnailUrl: 'https://tonygists.name.ng/uploads/1787768763070_IMG-20231215-WA0016.jpg',
    originalFilename: 'IMG-20231215-WA0016.jpg',
    caption: 'Tony Odijie NYSC Service Picture',
    displayOrder: 7,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'tonygists@gmail.com',
    createdAt: '2026-08-26T18:26:37.250Z',
    updatedAt: '2026-08-26T18:26:37.250Z'
  },
  {
    id: 'img_nysc_1',
    sectionId: 'sec_nysc_activities',
    imageUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=400',
    originalFilename: 'nysc_orientation_camp_drill.jpg',
    caption: 'NYSC Corps members during orientation camp morning parade and team exercises.',
    displayOrder: 10,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-01-10T10:00:00Z',
    updatedAt: '2026-01-10T10:00:00Z'
  },
  {
    id: 'img_nysc_2',
    sectionId: 'sec_nysc_activities',
    imageUrl: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400',
    originalFilename: 'nysc_cds_community_project.jpg',
    caption: 'Community Development Service (CDS) ICT skill acquisition workshop for youth.',
    displayOrder: 20,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-01-11T10:00:00Z',
    updatedAt: '2026-01-11T10:00:00Z'
  },
  {
    id: 'img_nysc_3',
    sectionId: 'sec_nysc_activities',
    imageUrl: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=400',
    originalFilename: 'nysc_passing_out_parade.jpg',
    caption: 'National Youth Service Corps Passing Out Parade (POP) discharge certification.',
    displayOrder: 30,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-01-12T10:00:00Z',
    updatedAt: '2026-01-12T10:00:00Z'
  },
  {
    id: 'img_cbt_1',
    sectionId: 'sec_cbt_deployments',
    imageUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=400',
    originalFilename: 'cbt_hall_setup_kaduna.jpg',
    caption: '250-seater CBT examination hall network and workstation cabling.',
    displayOrder: 10,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-01-15T10:00:00Z',
    updatedAt: '2026-01-15T10:00:00Z'
  },
  {
    id: 'img_cbt_2',
    sectionId: 'sec_cbt_deployments',
    imageUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400',
    originalFilename: 'rack_server_configuration.jpg',
    caption: 'Local exam server cluster with real-time biometric verification nodes.',
    displayOrder: 20,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-01-16T10:00:00Z',
    updatedAt: '2026-01-16T10:00:00Z'
  },
  {
    id: 'img_summit_1',
    sectionId: 'sec_tech_summits',
    imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400',
    originalFilename: 'techwest_keynote_2026.jpg',
    caption: 'TonyGists speaking on modern decentralized examination infrastructure.',
    displayOrder: 10,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-02-10T10:00:00Z',
    updatedAt: '2026-02-10T10:00:00Z'
  },
  {
    id: 'img_studio_1',
    sectionId: 'sec_media_studio',
    imageUrl: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=800',
    thumbnailUrl: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=400',
    originalFilename: 'podcast_broadcast_room.jpg',
    caption: 'TonyGists Media studio broadcasting live technology and business insights.',
    displayOrder: 10,
    status: 'approved',
    uploadedBy: 'Admin Team',
    uploadedByEmail: 'admin@tonygists.name.ng',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z'
  }
];

// In-memory gallery cache for instantaneous repeat loads
let cachedGallerySections: { data: GallerySection[]; timestamp: number } | null = null;
const cachedGalleryImagesMap = new Map<string, { data: GalleryImage[]; timestamp: number }>();
const GALLERY_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

export async function fetchGallerySections(): Promise<GallerySection[]> {
  const deletedSet = getDeletedIds('deleted_gallery_section_ids');

  // Check in-memory cache first
  if (cachedGallerySections && (Date.now() - cachedGallerySections.timestamp) < GALLERY_CACHE_TTL_MS) {
    return cachedGallerySections.data.filter(s => !deletedSet.has(s.id));
  }

  // 1. Server REST API with fast 3.5s timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/gallery/sections', { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.sections) && data.sections.length > 0) {
        const filtered = data.sections.filter((s: GallerySection) => !deletedSet.has(s.id));
        filtered.sort((a: GallerySection, b: GallerySection) => (a.displayOrder || 0) - (b.displayOrder || 0));
        cachedGallerySections = { data: filtered, timestamp: Date.now() };
        return filtered;
      }
    }
  } catch (e) {}

  // 2. Firestore with safe timeout
  try {
    const snap = await safeGetDocs(collection(db, 'gallery_sections'), 3500);
    if (snap && !snap.empty) {
      const list: GallerySection[] = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as GallerySection));
      const filtered = list.filter(s => !deletedSet.has(s.id));
      filtered.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
      cachedGallerySections = { data: filtered, timestamp: Date.now() };
      return filtered;
    }
  } catch (err) {
    console.warn("Notice reading gallery sections from firestore:", err);
  }

  const fallback = DEFAULT_GALLERY_SECTIONS.filter(s => !deletedSet.has(s.id));
  return fallback;
}

export async function fetchGalleryImages(sectionId?: string, limitNum?: number, offsetNum: number = 0): Promise<GalleryImage[]> {
  const deletedSet = getDeletedIds('deleted_gallery_image_ids');
  const cacheKey = `${sectionId || 'all'}_${limitNum || 0}_${offsetNum}`;

  // Check in-memory cache
  const cached = cachedGalleryImagesMap.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < GALLERY_CACHE_TTL_MS) {
    return cached.data.filter(img => !deletedSet.has(img.id));
  }

  // 1. Server REST API with fast 3.5s timeout and pagination params
  try {
    const params = new URLSearchParams();
    if (sectionId) params.append('sectionId', sectionId);
    if (limitNum && limitNum > 0) params.append('limit', limitNum.toString());
    if (offsetNum > 0) params.append('offset', offsetNum.toString());

    const url = `/api/gallery/images?${params.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.images)) {
        const filtered = data.images.filter((img: GalleryImage) => !deletedSet.has(img.id));
        filtered.sort((a: GalleryImage, b: GalleryImage) => (a.displayOrder || 0) - (b.displayOrder || 0));
        cachedGalleryImagesMap.set(cacheKey, { data: filtered, timestamp: Date.now() });
        return filtered;
      }
    }
  } catch (e) {}

  // 2. Firestore with safe query and timeout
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
    const snap = await safeGetDocs(q, 3500);
    if (snap && !snap.empty) {
      const list: GalleryImage[] = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as GalleryImage));
      const filtered = list.filter((img: any) => !deletedSet.has(img.id));
      filtered.sort((a: any, b: any) => (a.displayOrder || 0) - (b.displayOrder || 0));
      cachedGalleryImagesMap.set(cacheKey, { data: filtered, timestamp: Date.now() });
      return filtered;
    }
  } catch (err) {
    console.warn("Notice reading gallery images from firestore:", err);
  }

  let filtered = sectionId 
    ? DEFAULT_GALLERY_IMAGES.filter(img => img.sectionId === sectionId && !deletedSet.has(img.id)) 
    : DEFAULT_GALLERY_IMAGES.filter(img => !deletedSet.has(img.id));

  if (limitNum && limitNum > 0) {
    filtered = filtered.slice(offsetNum, offsetNum + limitNum);
  }
  return filtered;
}

export async function createGallerySection(section: Omit<GallerySection, 'id' | 'createdAt' | 'updatedAt'>): Promise<GallerySection> {
  cachedGallerySections = null;
  cachedGalleryImagesMap.clear();

  const sectionId = 'sec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  removeDeletedId('deleted_gallery_section_ids', sectionId);
  const now = new Date().toISOString();
  const newSection: GallerySection = {
    ...section,
    id: sectionId,
    createdAt: now,
    updatedAt: now
  };

  try {
    await setDoc(doc(db, 'gallery_sections', sectionId), newSection);
  } catch (err) {
    console.warn("Firestore error creating section:", err);
  }

  try {
    await fetch('/api/gallery/sections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSection)
    });
  } catch (e) {}

  return newSection;
}

export async function updateGallerySection(sectionId: string, updates: Partial<GallerySection>): Promise<void> {
  cachedGallerySections = null;
  cachedGalleryImagesMap.clear();

  removeDeletedId('deleted_gallery_section_ids', sectionId);
  const updatedPayload = { ...updates, id: sectionId, updatedAt: new Date().toISOString() };

  try {
    await updateDoc(doc(db, 'gallery_sections', sectionId), updatedPayload);
  } catch (err) {
    console.warn("Firestore error updating section:", err);
  }

  try {
    await fetch('/api/gallery/sections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedPayload)
    });
  } catch (e) {}
}

export async function deleteGallerySection(sectionId: string): Promise<void> {
  cachedGallerySections = null;
  cachedGalleryImagesMap.clear();

  addDeletedId('deleted_gallery_section_ids', sectionId);

  try {
    const images = await fetchGalleryImages(sectionId);
    for (const img of images) {
      await deleteGalleryImage(img.id);
    }
    await deleteDoc(doc(db, 'gallery_sections', sectionId));
  } catch (err) {
    console.warn("Firestore error deleting section:", err);
  }

  try {
    await fetch(`/api/gallery/sections/${encodeURIComponent(sectionId)}`, {
      method: 'DELETE'
    });
  } catch (e) {}
}

export async function createGalleryImage(image: Omit<GalleryImage, 'id' | 'createdAt' | 'updatedAt'>): Promise<GalleryImage> {
  cachedGalleryImagesMap.clear();

  const imageId = 'img_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  removeDeletedId('deleted_gallery_image_ids', imageId);
  const now = new Date().toISOString();
  const newImage: GalleryImage = {
    ...image,
    id: imageId,
    createdAt: now,
    updatedAt: now
  };

  try {
    await setDoc(doc(db, 'gallery_images', imageId), newImage);
  } catch (err) {
    console.warn("Firestore error creating gallery image:", err);
  }

  try {
    await fetch('/api/gallery/images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newImage)
    });
  } catch (e) {}

  return newImage;
}

export async function updateGalleryImage(imageId: string, updates: Partial<GalleryImage>): Promise<void> {
  cachedGalleryImagesMap.clear();

  removeDeletedId('deleted_gallery_image_ids', imageId);
  const updatedPayload = { ...updates, id: imageId, updatedAt: new Date().toISOString() };

  try {
    await updateDoc(doc(db, 'gallery_images', imageId), updatedPayload);
  } catch (err) {
    console.warn("Firestore error updating gallery image:", err);
  }

  try {
    await fetch('/api/gallery/images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedPayload)
    });
  } catch (e) {}
}

export async function deleteGalleryImage(imageId: string): Promise<void> {
  cachedGalleryImagesMap.clear();

  addDeletedId('deleted_gallery_image_ids', imageId);

  try {
    await deleteDoc(doc(db, 'gallery_images', imageId));
  } catch (err) {
    console.warn("Firestore error deleting gallery image:", err);
  }

  try {
    await fetch(`/api/gallery/images/${encodeURIComponent(imageId)}`, {
      method: 'DELETE'
    });
  } catch (e) {}
}

export async function fetchGalleryUploadSettings(): Promise<GalleryUploadSettings> {
  try {
    const docRef = doc(db, 'gallery_upload_settings', 'default');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as GalleryUploadSettings;
    }
    // Create default settings if not exists
    const defaultSettings: GalleryUploadSettings = {
      id: 'default',
      userUploadsEnabled: false,
      moderationRequired: true,
      updatedAt: new Date().toISOString()
    };
    await setDoc(docRef, defaultSettings);
    return defaultSettings;
  } catch (err) {
    // If not accessible or doesn't exist, return default fallback
    return {
      id: 'default',
      userUploadsEnabled: false,
      moderationRequired: true,
      updatedAt: new Date().toISOString()
    };
  }
}

export async function updateGalleryUploadSettings(userUploadsEnabled: boolean, moderationRequired: boolean): Promise<void> {
  try {
    await setDoc(doc(db, 'gallery_upload_settings', 'default'), {
      id: 'default',
      userUploadsEnabled,
      moderationRequired,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, 'gallery_upload_settings/default');
  }
}

// ===================================================
// BLOGGER-STYLE SIDEBAR WIDGET SYSTEM CRUD & STORAGE
// ===================================================

export const DEFAULT_SIDEBAR_SETTINGS: SidebarSettings = {
  stickySidebar: true,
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
    title: 'Popular Stories',
    type: 'popular_posts',
    position: 'right_sidebar',
    order: 2,
    isActive: true,
    displayRule: 'all',
    content: {
      postCount: 5,
      showPostThumbnail: true,
      showPostViews: true,
      showPostDate: true
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
  },
  {
    id: 'widget-newsletter',
    title: 'Newsletter Subscription',
    type: 'newsletter',
    position: 'right_sidebar',
    order: 3,
    isActive: true,
    displayRule: 'all',
    content: {
      newsletterHeading: 'Get Tech Intel Delivered',
      newsletterSubtext: 'Join 15,000+ developers, tech enthusiasts, and media professionals.',
      newsletterButtonText: 'Subscribe Free'
    },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z'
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
    const docRef = doc(db, 'site_settings', 'sidebar_config');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { ...DEFAULT_SIDEBAR_SETTINGS, ...(snap.data() as SidebarSettings) };
    }
    return DEFAULT_SIDEBAR_SETTINGS;
  } catch (err) {
    console.warn("Could not fetch sidebar settings, using default:", err);
    return DEFAULT_SIDEBAR_SETTINGS;
  }
}

export async function saveSidebarSettings(settings: Partial<SidebarSettings>): Promise<void> {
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
    bannerUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
    buttonLabel: 'Read Full Articles on Tonygists',
    buttonUrl: 'https://tonygists.name.ng/blog',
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
• Public online verification lookup at tonygists.name.ng/copyright.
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
    bannerUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80',
    buttonLabel: 'Explore Copyright Portal',
    buttonUrl: 'https://tonygists.name.ng/copyright',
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
    buttonUrl: 'https://tonygists.name.ng/policies',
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
    buttonUrl: 'https://tonygists.name.ng/products',
    provider: 'resend',
    resendMessageId: 'msg_31f8b664d9014b',
    createdAt: '2026-08-23T16:45:00.000Z'
  }
];

export async function fetchSentNewsletters(): Promise<SentNewsletter[]> {
  try {
    // 1. Try fetching from server-side API first for speed and authority
    try {
      const res = await fetch('/api/newsletter/sent', {
        headers: {
          'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
        }
      });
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
      await fetch(`/api/newsletter/sent/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
        }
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
    const res = await fetch('/api/newsletter/drafts', {
      headers: {
        'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
      }
    });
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
    const res = await fetch('/api/newsletter/drafts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
      },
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
    await fetch(`/api/newsletter/drafts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
      }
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

  let rawStatus = String(raw.status || '').toLowerCase();
  let status: 'prepared' | 'sending' | 'completed' | 'partially_completed' | 'failed' | 'cancelled' | 'paused' | 'retrying' = 'completed';
  if (rawStatus === 'paused') status = 'paused';
  else if (rawStatus === 'retrying') status = 'retrying';
  else if (rawStatus === 'sending' || rawStatus === 'in_progress') status = 'sending';
  else if (rawStatus === 'prepared' || rawStatus === 'pending') status = 'prepared';
  else if (rawStatus === 'cancelled') status = 'cancelled';
  else if (rawStatus === 'failed') status = 'failed';
  else if (pendingCount > 0 || retryingCount > 0) status = 'paused';
  else if (rawStatus === 'partial' || rawStatus === 'partially_completed' || (failedCount > 0 && successfulCount > 0)) status = 'partially_completed';
  else if (successfulCount > 0 && failedCount === 0) status = 'completed';

  return {
    id,
    campaignId,
    batchNumber,
    startPosition,
    endPosition,
    requestedCount,
    actualRecipientCount,
    status,
    createdAt: raw.createdAt || raw.date || new Date().toISOString(),
    startedAt: raw.startedAt || raw.createdAt || undefined,
    completedAt: raw.completedAt || raw.date || raw.createdAt || undefined,
    successfulCount,
    failedCount,
    skippedCount,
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
    const res = await fetch(`/api/newsletter/batches/state?category=${encodeURIComponent(category)}&campaignId=${encodeURIComponent(effectiveKey)}&heading=${encodeURIComponent(heading || '')}&subject=${encodeURIComponent(subject || '')}`, {
      headers: {
        'x-admin-email': 'tonygists@gmail.com'
      }
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        return {
          campaignId: data.campaignId || effectiveKey,
          category: data.category || category,
          totalSubscribers: data.totalSubscribers || 0,
          lastSuccessfullyProcessedSerial: data.lastSuccessfullyProcessedSerial || 0,
          highestCompletedPosition: data.highestCompletedPosition || 0,
          nextStartingSerial: data.nextStartingSerial || 1,
          remainingSubscribers: data.remainingSubscribers || 0,
          isCompleted: data.isCompleted || false
        };
      }
    }
  } catch (err) {
    console.warn("Server batch state fetch failed, falling back to local calculation:", err);
  }

  // Local fallback
  const subs = await fetchSubscribers();
  const activeSubs = subs.filter(s => {
    if (s.subscribed === false || s.status === 'unsubscribed') return false;
    if (category === 'all' || category === 'All' || category === 'allUpdates' || !s.preferences) return true;
    return Boolean((s.preferences as any)[category]);
  });

  const totalSubscribers = activeSubs.length;
  const lastProcessedKey = `tonygists_newsletter_batch_last_${effectiveKey}_${category}`;
  const lastProcessed = Number(localStorage.getItem(lastProcessedKey) || localStorage.getItem(`tonygists_newsletter_batch_last_${category}`) || '0');
  
  const nextStartingSerial = lastProcessed + 1;
  const remainingSubscribers = Math.max(0, totalSubscribers - lastProcessed);
  const isCompleted = remainingSubscribers <= 0;

  return {
    campaignId: effectiveKey,
    category,
    totalSubscribers,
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
    const res = await fetch('/api/newsletter/batches/prepare', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      },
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
        return data;
      }
    }
  } catch (err) {
    console.warn("Server prepare batch failed, attempting client-side fallback:", err);
  }

  // Client-side fallback calculation
  const state = await fetchNewsletterBatchState(category, effectiveKey, heading, subject);
  const subs = await fetchSubscribers();
  const activeSubs = subs.filter(s => {
    if (s.subscribed === false || s.status === 'unsubscribed') return false;
    if (category === 'all' || category === 'All' || category === 'allUpdates' || !s.preferences) return true;
    return Boolean((s.preferences as any)[category]);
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
}): Promise<{ success: boolean; jobId: string; error?: string }> {
  const campaignId = payload.campaignId || 'TG-NEWSLETTER-2026';
  const qty = payload.quantity !== undefined ? payload.quantity : (payload.requestedQuantity || (payload.endSerial - payload.startSerial + 1));

  try {
    const res = await fetch('/api/newsletter/batches/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      },
      body: JSON.stringify({
        ...payload,
        campaignId,
        requestedQuantity: qty
      })
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.success) {
        return { success: true, jobId: data.jobId || data.batchId };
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
      const recipientResults: any[] = [];
      const failedList: any[] = [];

      for (let i = 0; i < recipients.length; i++) {
        const item = recipients[i];
        const email = typeof item === 'string' ? item : item.email;
        const serialNumber = typeof item === 'string' ? (payload.startSerial + i) : item.serialNumber;

        try {
          const res = await fetch('/api/newsletter/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-email': 'tonygists@gmail.com'
            },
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

          if (res.ok) {
            const data = await res.json().catch(() => ({}));
            progress.sentCount++;
            recipientResults.push({
              email,
              serialNumber,
              status: 'sent',
              sentAt: new Date().toISOString(),
              messageId: data?.logs?.[0]?.resendMessageId || undefined
            });
          } else {
            progress.failedCount++;
            recipientResults.push({
              email,
              serialNumber,
              status: 'failed',
              error: 'Provider dispatch rejected'
            });
            failedList.push({ email, serialNumber, error: 'Provider dispatch rejected' });
          }
        } catch {
          progress.failedCount++;
          recipientResults.push({
            email,
            serialNumber,
            status: 'failed',
            error: 'Network exception'
          });
          failedList.push({ email, serialNumber, error: 'Network exception' });
        }

        progress.remaining = qty - (progress.sentCount + progress.failedCount);
        activeBatchJobsProgress.set(jobId, { ...progress });
        await new Promise(r => setTimeout(r, 200));
      }

      progress.isCompleted = true;
      progress.remaining = 0;
      progress.status = progress.failedCount > 0 ? 'partially_completed' : 'completed';
      activeBatchJobsProgress.set(jobId, { ...progress });

      // Save the last processed serial number
      if (progress.sentCount > 0) {
        const lastProcessedKey = `tonygists_newsletter_batch_last_${campaignId}_${payload.category}`;
        localStorage.setItem(lastProcessedKey, String(payload.startSerial + progress.sentCount - 1));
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
        skippedCount: 0,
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
    const res = await fetch(`/api/newsletter/batches/jobs/${encodeURIComponent(jobId)}`);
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
    const res = await fetch('/api/newsletter/batches/history', {
      headers: {
        'x-admin-email': 'tonygists@gmail.com'
      }
    });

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
    const res = await fetch(`/api/newsletter/batches/${encodeURIComponent(batchId)}`, {
      headers: {
        'x-admin-email': 'tonygists@gmail.com'
      }
    });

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
    const res = await fetch(`/api/newsletter/batches/${encodeURIComponent(batchId)}/retry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      }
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

  const stillFailed: any[] = [];
  let newlySentCount = 0;

  for (const f of failed) {
    const email = typeof f === 'string' ? f : f.email;
    const serialNumber = typeof f === 'string' ? item.startPosition : f.serialNumber;
    try {
      const res = await fetch('/api/newsletter/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-email': 'tonygists@gmail.com'
        },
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

      if (res.ok) {
        newlySentCount++;
        const rIdx = item.recipients.findIndex(r => r.email === email);
        if (rIdx !== -1) {
          item.recipients[rIdx].status = 'sent';
          item.recipients[rIdx].sentAt = new Date().toISOString();
        }
      } else {
        stillFailed.push({ email, serialNumber, error: 'Retry failed' });
      }
    } catch {
      stillFailed.push({ email, serialNumber, error: 'Retry network error' });
    }
    await new Promise(r => setTimeout(r, 200));
  }

  item.successfulCount += newlySentCount;
  item.failedCount = stillFailed.length;
  item.failedRecipients = stillFailed;
  item.status = stillFailed.length === 0 ? 'completed' : 'partially_completed';

  history[itemIndex] = item;
  localStorage.setItem('tonygists_newsletter_batch_history', JSON.stringify(history));

  return { newlySentCount, remainingFailedCount: stillFailed.length };
}

export async function pauseNewsletterBatch(batchId: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch(`/api/newsletter/batches/${encodeURIComponent(batchId)}/pause`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      }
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
    const res = await fetch(`/api/newsletter/batches/${encodeURIComponent(batchId)}/resume`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      }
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
    await fetch('/api/newsletter/batches/reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com'
      },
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











