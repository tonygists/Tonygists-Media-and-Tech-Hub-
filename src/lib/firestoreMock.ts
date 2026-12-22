import { auth } from './firebase';
import {
  FALLBACK_POSTS,
  FALLBACK_SERVICES,
  FALLBACK_PRODUCTS,
  FALLBACK_PORTFOLIO,
  AD_SLOTS_FALLBACK,
  FALLBACK_CERTIFICATIONS,
  FALLBACK_HTML_SNIPPETS,
  FALLBACK_PAYMENT_OPTIONS
} from '../data/mockData';
import { AUTHORITATIVE_COPYRIGHT_RECORDS } from '../data/authoritativeCopyright';

// Default site settings fallback for offline / serverless operation
const DEFAULT_SITE_SETTINGS = {
  id: 'main',
  heroTitle: 'TonyGists Media & Tech Hub',
  heroSubtitle: 'Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.',
  contactPhone: '+234 705 801 6223',
  contactEmail: 'tonygists@gmail.com',
  whatsappNumber: '2347058016223',
  aboutMission: 'To synthesize premium media news storytelling with modern software systems. We strive to provide Nigerian educational centers with anti-cheat computer-based testing suites and graded portals that eliminate administrative stress and bias.',
  officeAddress: 'Lagos, Nigeria',
  advertsEnabled: false,
  breakingNewsTicker: 'Welcome to TonyGists Media & Tech Hub • Explore Nigerian technology, AI, software guides, and CBT education tools'
};

// Fallback collection resolver
function getLocalFallbackCollection(collectionName: string): any[] {
  if (collectionName === 'subscribers') {
    return [];
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(`tg_coll_${collectionName}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch {}

  switch (collectionName) {
    case 'posts':
      return Array.isArray(FALLBACK_POSTS) ? FALLBACK_POSTS : [];
    case 'services':
      return Array.isArray(FALLBACK_SERVICES) ? FALLBACK_SERVICES : [];
    case 'products':
      return Array.isArray(FALLBACK_PRODUCTS) ? FALLBACK_PRODUCTS : [];
    case 'portfolio':
      return Array.isArray(FALLBACK_PORTFOLIO) ? FALLBACK_PORTFOLIO : [];
    case 'ads':
    case 'advertisements':
      return Array.isArray(AD_SLOTS_FALLBACK) ? AD_SLOTS_FALLBACK : [];
    case 'certifications':
      return Array.isArray(FALLBACK_CERTIFICATIONS) ? FALLBACK_CERTIFICATIONS : [];
    case 'html_snippets':
      return Array.isArray(FALLBACK_HTML_SNIPPETS) ? FALLBACK_HTML_SNIPPETS : [];
    case 'payment_methods':
      return Array.isArray(FALLBACK_PAYMENT_OPTIONS) ? FALLBACK_PAYMENT_OPTIONS : [];
    case 'subscribers':
      return [];
    case 'copyright_records':
      return Array.isArray(AUTHORITATIVE_COPYRIGHT_RECORDS) ? AUTHORITATIVE_COPYRIGHT_RECORDS : [];
    case 'site_settings':
      return [DEFAULT_SITE_SETTINGS];
    default:
      return [];
  }
}

// Fallback document resolver
function getLocalFallbackDoc(collectionName: string, docId: string): any | null {
  if (collectionName === 'subscribers') {
    return null;
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(`tg_doc_${collectionName}_${docId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    }
  } catch {}

  if (collectionName === 'site_settings' && (docId === 'main' || !docId)) {
    return DEFAULT_SITE_SETTINGS;
  }

  const coll = getLocalFallbackCollection(collectionName);
  const found = coll.find((item: any) => item && (
    item.id === docId || 
    item._id === docId ||
    (collectionName === 'copyright_records' && (
      item.documentNumber === docId ||
      item.documentNumber?.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === docId.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase()
    ))
  ));
  return found || null;
}

// Mock Database Reference
export class MockDocRef {
  constructor(public collectionName: string, public docId: string) {}
  get id(): string {
    return this.docId;
  }
}

export class MockCollectionRef {
  constructor(public collectionName: string) {}
}

export function doc(first: any, second?: string, third?: string): MockDocRef {
  let collectionName = '';
  let docId = '';

  if (first instanceof MockCollectionRef) {
    collectionName = first.collectionName;
    docId = second || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  } else if (first && typeof first === 'object' && 'collectionName' in first) {
    collectionName = first.collectionName;
    docId = second || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  } else {
    collectionName = second || '';
    docId = third || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  }

  return new MockDocRef(collectionName, docId);
}

export function collection(db: any, ...segments: string[]): MockCollectionRef {
  if (segments.length === 3 && segments[0] === 'chat_sessions' && segments[2] === 'messages') {
    return new MockCollectionRef(`chat_messages_${segments[1]}`);
  }
  const collectionName = segments[segments.length - 1] || '';
  return new MockCollectionRef(collectionName);
}

async function fetchApi(method: string, path: string, body?: any): Promise<any> {
  const buildHeaders = async (forceRefresh: boolean): Promise<Record<string, string>> => {
    if (auth && typeof (auth as any).authStateReady === 'function') {
      try {
        await Promise.race([
          (auth as any).authStateReady().catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 4000))
        ]);
      } catch {}
    }

    const userId = auth.currentUser?.uid || '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache'
    };
    if (userId) {
      headers['x-user-id'] = userId;
    }
    if (auth.currentUser && typeof auth.currentUser.getIdToken === 'function') {
      try {
        const token = await Promise.race<string | null>([
          auth.currentUser.getIdToken(forceRefresh).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000))
        ]);
        if (token) headers['Authorization'] = `Bearer ${token}`;
      } catch {}
    }
    return headers;
  };

  const requestPath = method === 'GET'
    ? `${path}${path.includes('?') ? '&' : '?'}_t=${Date.now()}`
    : path;

  let res = await fetch(requestPath, {
    method,
    headers: await buildHeaders(false),
    cache: 'no-store',
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  if (res.status === 401 && auth?.currentUser) {
    res = await fetch(requestPath, {
      method,
      headers: await buildHeaders(true),
      cache: 'no-store',
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const errObj: any = new Error(`Non-JSON response received from ${path} (status ${res.status}, content-type: ${contentType})`);
    errObj.status = res.status;
    throw errObj;
  }

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    const errObj: any = new Error(errPayload.error || `HTTP error ${res.status}`);
    errObj.status = res.status;
    errObj.data = errPayload;
    throw errObj;
  }
  return res.json();
}

// Global registry of real-time listeners for local data
const listeners = new Map<string, Set<(snap: any) => void>>();

export function notifyCollectionListeners(collectionName: string) {
  const set = listeners.get(collectionName);
  if (set && set.size > 0) {
    fetchApi('GET', `/api/data/${collectionName}`)
      .then(res => {
        const items = Array.isArray(res) ? res : getLocalFallbackCollection(collectionName);
        const docs = items.map((item: any) => {
          const docId = item.id || `doc_${Math.random().toString(36).substring(2, 7)}`;
          return {
            id: docId,
            ref: new MockDocRef(collectionName, docId),
            data: () => item
          };
        });
        const snapshot = {
          docs,
          empty: docs.length === 0,
          forEach: (cb: any) => {
            docs.forEach(cb);
          }
        };
        set.forEach(cb => {
          try { cb(snapshot); } catch(e) {}
        });
      })
      .catch(() => {
        const items = getLocalFallbackCollection(collectionName);
        const docs = items.map((item: any) => {
          const docId = item.id || `doc_${Math.random().toString(36).substring(2, 7)}`;
          return {
            id: docId,
            ref: new MockDocRef(collectionName, docId),
            data: () => item
          };
        });
        const snapshot = {
          docs,
          empty: docs.length === 0,
          forEach: (cb: any) => {
            docs.forEach(cb);
          }
        };
        set.forEach(cb => {
          try { cb(snapshot); } catch(e) {}
        });
      });
  }
}

export async function getDoc(ref: MockDocRef) {
  try {
    const data = await fetchApi('GET', `/api/data/${ref.collectionName}/${ref.docId}`);
    if (data && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length > 0) {
      return {
        exists: () => true,
        data: () => data,
        id: ref.docId
      };
    }
  } catch (err) {
    // Graceful fallback on network failure or static environment
  }

  const fallback = getLocalFallbackDoc(ref.collectionName, ref.docId);
  return {
    exists: () => !!fallback,
    data: () => fallback,
    id: ref.docId
  };
}

export async function getDocs(ref: any) {
  const collectionName = ref.collectionName || (ref.ref ? ref.ref.collectionName : '');
  if (!collectionName) return { docs: [], empty: true, forEach: () => {} };

  const strictAuthoritativeCollections = new Set([
    'subscribers',
    'html_snippets',
    'sidebar_widgets',
    'sidebarWidgets',
    'site_pages',
    'sitePages',
    'site_settings',
    'comments',
    'comment_replies',
    'comment_moderation_rules'
  ]);

  let list: any[] = [];
  try {
    const res = await fetchApi('GET', `/api/data/${collectionName}`);
    if (strictAuthoritativeCollections.has(collectionName)) {
      list = Array.isArray(res) ? res : [];
    } else if (Array.isArray(res) && res.length > 0) {
      list = res;
    } else {
      list = getLocalFallbackCollection(collectionName);
    }
  } catch (err) {
    if (strictAuthoritativeCollections.has(collectionName)) {
      throw err;
    }
    list = getLocalFallbackCollection(collectionName);
  }

  const docs = list.map((item: any) => {
    const docId = item.id || `doc_${Math.random().toString(36).substring(2, 8)}`;
    return {
      id: docId,
      ref: new MockDocRef(collectionName, docId),
      data: () => item
    };
  });
  return {
    docs,
    empty: docs.length === 0,
    forEach: (cb: any) => {
      docs.forEach(cb);
    }
  };
}

export async function setDoc(ref: MockDocRef, payload: any, options?: any) {
  let existing: any = {};
  if (options?.merge) {
    try {
      const fetched = await fetchApi('GET', `/api/data/${ref.collectionName}/${ref.docId}`);
      if (fetched && typeof fetched === 'object') existing = fetched;
    } catch {
      existing = {};
    }
  }
  const merged = { ...existing, ...payload, id: ref.docId };

  const result = await fetchApi('PUT', `/api/data/${ref.collectionName}/${ref.docId}`, merged);
  const savedDoc = (result && typeof result === 'object' && result.id === ref.docId && !('success' in result && Object.keys(result).length <= 2))
    ? result
    : merged;

  notifyCollectionListeners(ref.collectionName);
  return savedDoc;
}

export async function addDoc(ref: MockCollectionRef, payload: any) {
  const newId = payload?.id || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const item = { ...payload, id: newId };

  const data = await fetchApi('POST', `/api/data/${ref.collectionName}`, item);
  const returnedId = (data && data.id) ? data.id : newId;

  notifyCollectionListeners(ref.collectionName);
  return {
    id: returnedId,
    path: `${ref.collectionName}/${returnedId}`
  };
}

export async function updateDoc(ref: MockDocRef, payload: any) {
  let existing: any = {};
  try {
    const fetched = await fetchApi('GET', `/api/data/${ref.collectionName}/${ref.docId}`);
    if (fetched && typeof fetched === 'object') existing = fetched;
  } catch {
    existing = {};
  }

  const updated = { ...existing, id: ref.docId };
  for (const key of Object.keys(payload)) {
    const val = payload[key];
    if (val && typeof val === 'object' && val._type === 'increment') {
      updated[key] = (Number(updated[key]) || 0) + val.value;
    } else {
      updated[key] = val;
    }
  }

  const result = await fetchApi('PUT', `/api/data/${ref.collectionName}/${ref.docId}`, updated);
  const savedDoc = (result && typeof result === 'object' && result.id === ref.docId && !('success' in result && Object.keys(result).length <= 2))
    ? result
    : updated;

  notifyCollectionListeners(ref.collectionName);
  return savedDoc;
}

export async function deleteDoc(ref: MockDocRef) {
  await fetchApi('DELETE', `/api/data/${ref.collectionName}/${ref.docId}`);
  notifyCollectionListeners(ref.collectionName);
  return { success: true };
}

export const deleteField = () => null;

export function query(ref: any, ...clauses: any[]) {
  return { ref, collectionName: ref.collectionName };
}

export function where(field: string, op: string, value: any) {
  return { type: 'where', field, op, value };
}

export function orderBy(field: string, direction: string = 'asc') {
  return { type: 'orderBy', field, direction };
}

export function limit(num: number) {
  return { type: 'limit', num };
}

export function increment(value: number) {
  return { _type: 'increment', value };
}

export function serverTimestamp() {
  return new Date().toISOString();
}

export const Timestamp = {
  now: () => ({
    toDate: () => new Date(),
    toISOString: () => new Date().toISOString(),
    seconds: Math.floor(Date.now() / 1000)
  }),
  fromDate: (date: Date) => ({
    toDate: () => date,
    toISOString: () => date.toISOString(),
    seconds: Math.floor(date.getTime() / 1000)
  })
};

export function onSnapshot(ref: any, onNext: any, onError?: any) {
  const collectionName = ref.collectionName || (ref.ref ? ref.ref.collectionName : '');
  if (collectionName) {
    if (!listeners.has(collectionName)) {
      listeners.set(collectionName, new Set());
    }
    listeners.get(collectionName)!.add(onNext);

    const strictAuthoritativeCollections = new Set([
      'subscribers',
      'html_snippets',
      'sidebar_widgets',
      'sidebarWidgets',
      'site_pages',
      'sitePages',
      'site_settings',
      'comments',
      'comment_replies',
      'comment_moderation_rules'
    ]);

    fetchApi('GET', `/api/data/${collectionName}`)
      .then(res => {
        const items = strictAuthoritativeCollections.has(collectionName)
          ? (Array.isArray(res) ? res : [])
          : ((Array.isArray(res) && res.length > 0) ? res : getLocalFallbackCollection(collectionName));
        const docs = items.map((item: any) => {
          const docId = item.id || `doc_${Math.random().toString(36).substring(2, 7)}`;
          return {
            id: docId,
            ref: new MockDocRef(collectionName, docId),
            data: () => item
          };
        });
        const snapshot = {
          docs,
          empty: docs.length === 0,
          forEach: (cb: any) => {
            docs.forEach(cb);
          }
        };
        onNext(snapshot);
      })
      .catch(err => {
        if (strictAuthoritativeCollections.has(collectionName)) {
          if (onError) onError(err);
          return;
        }
        const items = getLocalFallbackCollection(collectionName);
        const docs = items.map((item: any) => {
          const docId = item.id || `doc_${Math.random().toString(36).substring(2, 7)}`;
          return {
            id: docId,
            ref: new MockDocRef(collectionName, docId),
            data: () => item
          };
        });
        const snapshot = {
          docs,
          empty: docs.length === 0,
          forEach: (cb: any) => {
            docs.forEach(cb);
          }
        };
        onNext(snapshot);
        if (onError) onError(err);
      });
  }
  return () => {
    if (collectionName && listeners.has(collectionName)) {
      listeners.get(collectionName)!.delete(onNext);
    }
  };
}
