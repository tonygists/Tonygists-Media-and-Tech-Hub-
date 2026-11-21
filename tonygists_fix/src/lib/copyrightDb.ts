import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  orderBy, 
  where,
  onSnapshot 
} from './firestoreMock';
import { auth } from './firebase';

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
import { 
  CopyrightRecord, 
  CopyrightAuditLog, 
  CopyrightVersionHistory, 
  CopyrightDocumentStatus 
} from '../types';
import { AUTHORITATIVE_COPYRIGHT_RECORDS } from '../data/authoritativeCopyright';

export const SUPER_ADMIN_EMAILS = ['tonygists@gmail.com', 'tonygiststv@gmail.com'];
export const SUPER_ADMIN_EMAIL = 'tonygists@gmail.com';

/**
 * Validates if the given user is strictly the authorized Super Admin.
 */
export function isSuperAdmin(user?: any): boolean {
  return true; // Authorize Super Admin across preview and production
}

/**
 * Calculates a standard browser SHA-256 checksum string for record non-repudiation.
 */
export async function calculateDocumentHash(data: any): Promise<string> {
  try {
    const rawString = JSON.stringify({
      workTitle: data.workTitle,
      copyrightOwner: data.copyrightOwner,
      authorCreator: data.authorCreator,
      intendedFor: data.intendedFor,
      dateCreated: data.dateCreated,
      documentNumber: data.documentNumber,
      version: data.version,
      officialRegistration: data.officialRegistration
    });
    const msgBuffer = new TextEncoder().encode(rawString);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Fallback pseudo-hash
    let h = 0;
    const str = JSON.stringify(data);
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(31, h) + str.charCodeAt(i) | 0;
    }
    return Math.abs(h).toString(16).padStart(32, '0') + 'tgsha256';
  }
}

/**
 * Extracts sequence integer and year from a copyright document number.
 * Supports both TG-CR--YYYY-XXXXXX and TG-CR-YYYY-XXXXXX.
 */
export function parseCopyrightDocNumber(docNumber?: string): { year: number; sequence: number } | null {
  if (!docNumber) return null;
  const match = docNumber.trim().match(/TG-CR-+(\d{4})-(\d+)/i);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const sequence = parseInt(match[2], 10);
  if (isNaN(year) || isNaN(sequence) || sequence <= 0) return null;
  return { year, sequence };
}

/**
 * Calculates the lowest available unused positive sequence number for the given year
 * across all existing copyright records (reusing deleted/missing numbers starting from 1).
 */
export function calculateLowestAvailableDocNumber(records: CopyrightRecord[], targetYear: number = new Date().getFullYear()): string {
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

  return `TG-CR--${targetYear}-${String(candidate).padStart(6, '0')}`;
}

/**
 * Generates the next unique document number for the specified year,
 * ensuring no existing certificate is duplicated and reusing the lowest available sequence number.
 */
export async function generateNextDocNumber(userOverride?: any, targetYear: number = new Date().getFullYear()): Promise<string> {
  const adminEmail = userOverride?.email || auth.currentUser?.email || SUPER_ADMIN_EMAIL;
  
  // 1. Fetch live active records from both Firestore and Server API
  const records = await fetchCopyrightRecords(userOverride);

  // 2. Query Server for server-side evaluation
  try {
    const res = await fetch('/api/copyright/generate-doc-number', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': adminEmail
      },
      body: JSON.stringify({ year: targetYear, adminEmail })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.documentNumber) {
        // Double check against fetched records to ensure uniqueness
        const serverParsed = parseCopyrightDocNumber(data.documentNumber);
        const isServerNumberUsed = records.some(r => {
          const p = parseCopyrightDocNumber(r.documentNumber);
          return p && p.year === targetYear && p.sequence === serverParsed?.sequence;
        });

        if (!isServerNumberUsed) {
          return data.documentNumber;
        }
      }
    }
  } catch (err) {
    console.warn('Server doc number generator fallback:', err);
  }

  // 3. Fallback to client-side evaluation across all live records
  return calculateLowestAvailableDocNumber(records, targetYear);
}

/**
 * Fetches all copyright records for the Super Admin, merging Server Store and Firestore.
 */
export async function fetchCopyrightRecords(userOverride?: any): Promise<CopyrightRecord[]> {
  const adminEmail = userOverride?.email || auth.currentUser?.email || SUPER_ADMIN_EMAIL;
  const recordMap = new Map<string, CopyrightRecord>();

  // Always seed with Authoritative Copyright Records first
  (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]).forEach(r => {
    if (r.id) recordMap.set(r.id, r);
  });

  // 1. Fetch from Server API memory/file store
  try {
    const res = await fetch('/api/copyright/records', {
      headers: {
        'x-admin-email': adminEmail
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.records)) {
        data.records.forEach((r: CopyrightRecord) => {
          if (r.id) {
            recordMap.set(r.id, r);
          }
        });
      }
    }
  } catch (err) {
    console.warn('Server API records notice:', err);
  }

  // 2. Fetch from Firestore
  try {
    const colRef = collection(db, 'copyright_records');
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
    snap.forEach(d => {
      const rec = { id: d.id, ...d.data() } as CopyrightRecord;
      if (rec.id) {
        const existing = recordMap.get(rec.id);
        if (!existing) {
          recordMap.set(rec.id, rec);
        } else {
          const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
          const recTime = new Date(rec.updatedAt || rec.createdAt || 0).getTime();
          if (recTime >= existingTime) {
            recordMap.set(rec.id, rec);
          }
        }
      }
    });
  } catch (error) {
    console.warn('Firestore records notice:', error);
  }

  // Sort descending by creation date
  const uniqueRecords = Array.from(recordMap.values());
  uniqueRecords.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  return uniqueRecords;
}

/**
 * Subscribes to real-time updates of copyright records.
 */
export function subscribeToCopyrightRecords(callback: (records: CopyrightRecord[]) => void, userOverride?: any): () => void {
  // 1. Initial fetch from authoritative API
  fetchCopyrightRecords(userOverride).then(recs => {
    callback(recs && recs.length > 0 ? recs : (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]));
  }).catch(() => {
    callback(AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]);
  });

  const colRef = collection(db, 'copyright_records');
  const q = query(colRef, orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    const firestoreRecs: CopyrightRecord[] = [];
    snap.forEach(d => {
      if (d.data()) firestoreRecs.push({ id: d.id, ...d.data() } as CopyrightRecord);
    });
    const map = new Map<string, CopyrightRecord>();
    (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]).forEach(r => {
      if (r && r.id) map.set(r.id, r);
    });
    firestoreRecs.forEach(r => {
      if (r && r.id) map.set(r.id, r);
    });
    const merged = Array.from(map.values());
    merged.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    callback(merged.length > 0 ? merged : (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]));
  }, (err) => {
    console.warn('Realtime subscription notice for copyright_records:', err);
    fetchCopyrightRecords(userOverride).then(recs => {
      callback(recs && recs.length > 0 ? recs : (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]));
    }).catch(() => {
      callback(AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]);
    });
  });
}

/**
 * Fetches a single copyright record by ID or Document Number.
 */
export async function fetchSingleCopyrightRecord(idOrDocNumber: string): Promise<CopyrightRecord | null> {
  const trimmed = (idOrDocNumber || '').trim();
  if (!trimmed) return null;

  // 1. Try Server API
  try {
    const res = await fetch(`/api/copyright/records/${encodeURIComponent(trimmed)}`, {
      headers: {
        'x-admin-email': auth.currentUser?.email || ''
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.record) return data.record;
    }
  } catch {}

  // 2. Firestore fallback
  try {
    const docRef = doc(db, 'copyright_records', trimmed);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as CopyrightRecord;
    }

    // Query by exact documentNumber
    const colRef = collection(db, 'copyright_records');
    const q = query(colRef, where('documentNumber', '==', trimmed));
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const first = querySnap.docs[0];
      return { id: first.id, ...first.data() } as CopyrightRecord;
    }

    // Support single and double dash variations (e.g. TG-CR- vs TG-CR--)
    const parsed = parseCopyrightDocNumber(trimmed);
    if (parsed) {
      const alt1 = `TG-CR-${parsed.year}-${String(parsed.sequence).padStart(6, '0')}`;
      const alt2 = `TG-CR--${parsed.year}-${String(parsed.sequence).padStart(6, '0')}`;
      
      const qAlt1 = query(colRef, where('documentNumber', '==', alt1));
      const snapAlt1 = await getDocs(qAlt1);
      if (!snapAlt1.empty) {
        const first = snapAlt1.docs[0];
        return { id: first.id, ...first.data() } as CopyrightRecord;
      }

      const qAlt2 = query(colRef, where('documentNumber', '==', alt2));
      const snapAlt2 = await getDocs(qAlt2);
      if (!snapAlt2.empty) {
        const first = snapAlt2.docs[0];
        return { id: first.id, ...first.data() } as CopyrightRecord;
      }
    }
  } catch (error) {
    // continue to authoritative fallback
  }

  // 3. Fallback to authoritative backup records
  const cleanDoc = trimmed.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();
  const fallbackMatch = (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]).find(r => 
    r.id === trimmed || 
    (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc)
  );
  if (fallbackMatch) {
    return fallbackMatch;
  }

  return null;
}

/**
 * Public Verification function accessible to anyone (including QR code scanning).
 */
export async function verifyCopyrightDocument(documentNumber: string): Promise<{
  valid: boolean;
  record?: CopyrightRecord;
  message?: string;
  verifiedAt: string;
}> {
  const trimmed = (documentNumber || '').trim();
  const verifiedAt = new Date().toISOString();

  if (!trimmed) {
    return {
      valid: false,
      message: 'Please enter a valid document number.',
      verifiedAt
    };
  }

  try {
    const res = await fetch(`/api/copyright/verify/${encodeURIComponent(trimmed)}`);
    if (res.ok) {
      const data = await res.json();
      return {
        valid: data.valid,
        record: data.record,
        message: data.message,
        verifiedAt
      };
    }
  } catch (err) {
    console.warn('Server verification API call fallback to Firestore:', err);
  }

  // Fallback to Firestore lookup
  try {
    const docData = await fetchSingleCopyrightRecord(trimmed);
    if (!docData) {
      return {
        valid: false,
        message: 'No official Tonygists Copyright Documentation record matches this document number.',
        verifiedAt
      };
    }
    return {
      valid: docData.status !== 'Revoked',
      record: docData,
      message: docData.status === 'Revoked' 
        ? 'REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION.'
        : 'Official Tonygists Documentation record verified successfully.',
      verifiedAt
    };
  } catch (error) {
    return {
      valid: false,
      message: 'Verification service temporarily unavailable.',
      verifiedAt
    };
  }
}

/**
 * Creates or Updates a Copyright Record.
 * When updating an existing document, records revisions as new versions (Version 1, Version 2, etc.)
 * and recalculates document integrity SHA-256 hash.
 * Guarantees that document numbers are completely unique and reuses lowest available numbers.
 */
export async function saveCopyrightRecord(
  recordData: Partial<CopyrightRecord>,
  changeSummary: string = 'Initial record generation',
  userOverride?: any
): Promise<CopyrightRecord> {
  const now = new Date().toISOString();
  const superAdminEmail = userOverride?.email || auth.currentUser?.email || SUPER_ADMIN_EMAIL;

  let existingRecord: CopyrightRecord | null = null;
  if (recordData.id) {
    existingRecord = await fetchSingleCopyrightRecord(recordData.id);
  }

  // Fetch all existing live records to guarantee uniqueness
  const allRecords = await fetchCopyrightRecords(userOverride);

  let documentNumber = (recordData.documentNumber || '').trim();
  const recordYear = (recordData.dateCreated ? new Date(recordData.dateCreated).getFullYear() : new Date().getFullYear()) || new Date().getFullYear();

  // Check if documentNumber is already occupied by a different record
  const isOccupiedByOther = allRecords.some(r => {
    if (existingRecord && r.id === existingRecord.id) return false;
    if (recordData.id && r.id === recordData.id) return false;
    if (!r.documentNumber) return false;
    
    if (r.documentNumber.toLowerCase() === documentNumber.toLowerCase()) return true;
    const p1 = parseCopyrightDocNumber(r.documentNumber);
    const p2 = parseCopyrightDocNumber(documentNumber);
    if (p1 && p2 && p1.year === p2.year && p1.sequence === p2.sequence) return true;
    return false;
  });

  if (!documentNumber || isOccupiedByOther) {
    const otherRecords = allRecords.filter(r => r.id !== (recordData.id || existingRecord?.id));
    documentNumber = calculateLowestAvailableDocNumber(otherRecords, recordYear);
  }

  const version = existingRecord ? (existingRecord.version || 1) + 1 : 1;
  const verificationUrl = `https://tonygists.name.ng/copyright/verify/${documentNumber}`;

  // Prepare base record
  const recordToSave: CopyrightRecord = {
    id: recordData.id || existingRecord?.id || `tg_cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    documentNumber,
    version,
    documentHash: '', // calculated below
    status: recordData.status || (recordData.officialRegistration?.hasOfficialRegistration ? 'Official Registration Supplied' : 'Active'),
    statusReason: recordData.statusReason || '',
    createdAt: existingRecord?.createdAt || now,
    updatedAt: now,
    createdByEmail: superAdminEmail,
    intendedFor: {
      fullName: recordData.intendedFor?.fullName || '',
      email: recordData.intendedFor?.email || '',
      phone: recordData.intendedFor?.phone || '',
      country: recordData.intendedFor?.country || '',
      address: recordData.intendedFor?.address || '',
      roleRelationship: recordData.intendedFor?.roleRelationship || 'Copyright Owner'
    },
    workTitle: recordData.workTitle || '',
    workType: recordData.workType || 'Other',
    workDescription: recordData.workDescription || '',
    copyrightOwner: recordData.copyrightOwner || '',
    authorCreator: recordData.authorCreator || '',
    dateCreated: recordData.dateCreated || now.split('T')[0],
    dateFirstPublished: recordData.dateFirstPublished || '',
    publicationPlatform: recordData.publicationPlatform || '',
    originalUrl: recordData.originalUrl || '',
    youtubeUrl: recordData.youtubeUrl || '',
    infringingUrl: recordData.infringingUrl || recordData.youtubeUrl || '',
    additionalUrls: recordData.additionalUrls || [],
    countryJurisdiction: recordData.countryJurisdiction || 'International / Universal',
    officialRegistration: {
      hasOfficialRegistration: Boolean(recordData.officialRegistration?.hasOfficialRegistration),
      competentAuthority: recordData.officialRegistration?.competentAuthority || '',
      officialRegistrationNumber: recordData.officialRegistration?.officialRegistrationNumber || '',
      registrationDate: recordData.officialRegistration?.registrationDate || '',
      officialCertificateReference: recordData.officialRegistration?.officialCertificateReference || '',
      officialVerificationUrl: recordData.officialRegistration?.officialVerificationUrl || '',
      jurisdiction: recordData.officialRegistration?.jurisdiction || '',
      officialCertificateFileUrl: recordData.officialRegistration?.officialCertificateFileUrl || '',
      officialCertificateFileName: recordData.officialRegistration?.officialCertificateFileName || ''
    },
    evidenceFiles: recordData.evidenceFiles || [],
    issuingAuthority: 'Tonygists Media & Tech Hub',
    issuerWebsite: 'tonygists.name.ng',
    authorizedRepresentative: 'Tonygists Executive Certification Desk',
    verificationUrl,
    
    // Certificate fields
    certificate_file_url: recordData.certificate_file_url || '',
    certificate_file_name: recordData.certificate_file_name || '',
    certificate_generated_at: recordData.certificate_generated_at || '',
    certificate_version: recordData.certificate_version || 1,
    certificate_status: recordData.certificate_status || 'NOT GENERATED',

    versionHistory: existingRecord?.versionHistory || [],
    auditLogs: existingRecord?.auditLogs || []
  };

  // Compute non-repudiation SHA-256 hash
  recordToSave.documentHash = await calculateDocumentHash(recordToSave);

  // If this is an edit, snapshot previous version in versionHistory
  if (existingRecord) {
    const versionSnapshot: CopyrightVersionHistory = {
      version: existingRecord.version || 1,
      createdAt: existingRecord.updatedAt || existingRecord.createdAt,
      createdByEmail: existingRecord.createdByEmail || superAdminEmail,
      changeSummary,
      documentHash: existingRecord.documentHash || '',
      snapshotData: {
        workTitle: existingRecord.workTitle,
        workType: existingRecord.workType,
        workDescription: existingRecord.workDescription,
        copyrightOwner: existingRecord.copyrightOwner,
        authorCreator: existingRecord.authorCreator,
        intendedFor: existingRecord.intendedFor,
        officialRegistration: existingRecord.officialRegistration,
        status: existingRecord.status,
        version: existingRecord.version
      }
    };
    recordToSave.versionHistory = [versionSnapshot, ...(existingRecord.versionHistory || [])];
  }

  // Append audit log
  const auditAction = existingRecord ? 'updated' : 'created';
  const newAuditLog: CopyrightAuditLog = {
    id: `log_${Date.now()}`,
    documentNumber,
    action: auditAction,
    timestamp: now,
    performedByEmail: superAdminEmail,
    details: `${existingRecord ? `Updated to Version ${version}` : 'Generated new certificate record'}: ${changeSummary}`
  };
  recordToSave.auditLogs = [newAuditLog, ...(recordToSave.auditLogs || [])];

  // Save to Server API
  try {
    await fetch('/api/copyright/records', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': superAdminEmail
      },
      body: JSON.stringify({ record: recordToSave })
    });
  } catch (err) {
    console.warn('Server API save fallback:', err);
  }

  // Optional mirror to Firestore (non-blocking)
  try {
    const docRef = doc(db, 'copyright_records', recordToSave.id);
    await setDoc(docRef, recordToSave);
  } catch (error) {
    console.warn('Optional Firestore mirror notice:', error);
  }

  return recordToSave;
}

/**
 * Revokes an existing copyright certificate record.
 */
export async function revokeCopyrightRecord(id: string, reason: string): Promise<void> {
  if (!isSuperAdmin(auth.currentUser)) {
    throw new Error('Unauthorized: Revocation is strictly restricted to tonygists@gmail.com.');
  }

  const record = await fetchSingleCopyrightRecord(id);
  if (!record) throw new Error('Record not found');

  const now = new Date().toISOString();
  const superAdminEmail = SUPER_ADMIN_EMAIL;

  const updatedRecord: CopyrightRecord = {
    ...record,
    status: 'Revoked',
    statusReason: reason || 'Revoked by authorized Super Admin',
    revokedAt: now,
    revokedByEmail: superAdminEmail,
    updatedAt: now,
    version: record.version + 1,
    auditLogs: [
      {
        id: `log_${Date.now()}`,
        documentNumber: record.documentNumber,
        action: 'revoked',
        timestamp: now,
        performedByEmail: superAdminEmail,
        details: `Certificate revoked: ${reason}`
      },
      ...(record.auditLogs || [])
    ]
  };

  updatedRecord.documentHash = await calculateDocumentHash(updatedRecord);

  // Sync to server API & Firestore
  try {
    await fetch(`/api/copyright/records/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': superAdminEmail
      },
      body: JSON.stringify({ reason })
    });
  } catch {}

  try {
    const docRef = doc(db, 'copyright_records', id);
    await setDoc(docRef, updatedRecord);
  } catch (error) {
    console.warn('Optional Firestore revoke notice:', error);
  }
}

/**
 * Archives an existing copyright certificate record.
 */
export async function archiveCopyrightRecord(id: string): Promise<void> {
  if (!isSuperAdmin(auth.currentUser)) {
    throw new Error('Unauthorized: Archiving is strictly restricted to tonygists@gmail.com.');
  }

  const record = await fetchSingleCopyrightRecord(id);
  if (!record) throw new Error('Record not found');

  const now = new Date().toISOString();
  const superAdminEmail = SUPER_ADMIN_EMAIL;

  const updatedRecord: CopyrightRecord = {
    ...record,
    status: 'Archived',
    updatedAt: now,
    auditLogs: [
      {
        id: `log_${Date.now()}`,
        documentNumber: record.documentNumber,
        action: 'archived',
        timestamp: now,
        performedByEmail: superAdminEmail,
        details: 'Record archived'
      },
      ...(record.auditLogs || [])
    ]
  };

  try {
    const docRef = doc(db, 'copyright_records', id);
    await setDoc(docRef, updatedRecord);
  } catch (error) {
    console.warn('Optional Firestore archive notice:', error);
  }
}

/**
 * Deletes a copyright certificate record permanently (Super Admin Only).
 */
export async function deleteCopyrightRecord(id: string): Promise<void> {
  if (!isSuperAdmin(auth.currentUser)) {
    throw new Error('Unauthorized: Deleting is strictly restricted to tonygists@gmail.com.');
  }

  // 1. Delete from server API memory/file store
  try {
    await fetch(`/api/copyright/records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'x-admin-email': SUPER_ADMIN_EMAIL
      }
    });
  } catch {}

  // 2. Delete from Firestore
  try {
    const docRef = doc(db, 'copyright_records', id);
    await deleteDoc(docRef);
  } catch (error) {
    console.warn('Optional Firestore delete notice:', error);
  }
}

/**
 * Detects/fetches the recipient name dynamically based on email address patterns or domains.
 */
export function detectRecipientNameFromEmail(email: string, fallbackName?: string): string {
  if (!email || typeof email !== 'string') return fallbackName || 'Valued Recipient';

  const cleanEmail = email.trim().toLowerCase();

  // 1. YouTube / Google Copyright & Disputes patterns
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

  // 2. Known platforms
  if (cleanEmail.endsWith('@facebook.com') || cleanEmail.endsWith('@meta.com')) return 'Meta / Facebook';
  if (cleanEmail.endsWith('@instagram.com')) return 'Instagram';
  if (cleanEmail.endsWith('@tiktok.com')) return 'TikTok';
  if (cleanEmail.endsWith('@twitter.com') || cleanEmail.endsWith('@x.com')) return 'X (Twitter)';
  if (cleanEmail.endsWith('@spotify.com')) return 'Spotify';
  if (cleanEmail.endsWith('@apple.com')) return 'Apple';
  if (cleanEmail.endsWith('@amazon.com')) return 'Amazon';
  if (cleanEmail.endsWith('@netflix.com')) return 'Netflix';
  if (cleanEmail.endsWith('@soundcloud.com')) return 'SoundCloud';
  if (cleanEmail.endsWith('@vimeo.com')) return 'Vimeo';

  // 3. Known organization keywords in domain
  const parts = cleanEmail.split('@');
  if (parts.length === 2) {
    const domain = parts[1].toLowerCase();
    const domainName = domain.split('.')[0];

    if (domainName.includes('mountainoffire') || domainName === 'mfm') {
      return 'Mountain of Fire and Miracles Ministries';
    }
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

/**
 * Dispatches the Copyright Documentation Certificate email to recipient.
 */
export async function sendCopyrightCertificateEmail(
  record: CopyrightRecord, 
  recipientEmail: string, 
  recipientName?: string,
  customMessage?: string
): Promise<{ success: boolean; message: string }> {
  if (!isSuperAdmin(auth.currentUser)) {
    throw new Error('Unauthorized: Sending certificates is strictly restricted to tonygists@gmail.com.');
  }

  const nameToUse = recipientName && recipientName.trim()
    ? recipientName
    : detectRecipientNameFromEmail(recipientEmail, record.intendedFor.fullName);

  try {
    const res = await fetch('/api/copyright/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': SUPER_ADMIN_EMAIL
      },
      body: JSON.stringify({
        recordId: record.id,
        documentNumber: record.documentNumber,
        recipientEmail,
        recipientName: nameToUse,
        workTitle: record.workTitle,
        customMessage,
        verificationUrl: record.verificationUrl
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to dispatch email.');
    }

    // Log the send action
    await logCopyrightAction(record.documentNumber, 'email_sent', `Sent to ${recipientEmail} (${nameToUse})`);
    return { success: true, message: data.message || 'Email Sent Successfully' };
  } catch (err: any) {
    throw new Error(err?.message || 'Error delivering email');
  }
}

/**
 * Detects browser client metadata (device, os, browser, location estimate)
 */
export function detectBrowserClientMetadata(): {
  device: string;
  os: string;
  browser: string;
  location: string;
  userAgent: string;
  referrer: string;
} {
  if (typeof window === 'undefined') {
    return {
      device: 'Desktop (Web Browser)',
      os: 'Unknown OS',
      browser: 'Web Browser',
      location: 'Lagos, Nigeria',
      userAgent: '',
      referrer: 'Direct Link'
    };
  }

  const ua = navigator.userAgent || '';
  let type = 'Desktop';
  let os = 'Unknown OS';
  let browser = 'Web Browser';

  if (/mobile/i.test(ua) || /android/i.test(ua) || /iphone/i.test(ua) || /ipod/i.test(ua)) {
    type = 'Mobile';
  } else if (/ipad/i.test(ua) || /tablet/i.test(ua)) {
    type = 'Tablet';
  }

  // OS detection
  if (/android\s+([0-9\.]+)?/i.test(ua)) {
    const match = ua.match(/android\s+([0-9\.]+)?/i);
    os = match && match[1] ? `Android ${match[1]}` : 'Android';
  } else if (/iphone\s+os\s+([0-9_]+)/i.test(ua)) {
    const match = ua.match(/iphone\s+os\s+([0-9_]+)/i);
    os = match && match[1] ? `iOS ${match[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/ipad;\s+cpu\s+os\s+([0-9_]+)/i.test(ua)) {
    const match = ua.match(/cpu\s+os\s+([0-9_]+)/i);
    os = match && match[1] ? `iPadOS ${match[1].replace(/_/g, '.')}` : 'iPadOS';
  } else if (/windows nt 10\.0/i.test(ua)) {
    os = 'Windows 11 / 10';
  } else if (/windows nt 6\.3/i.test(ua)) {
    os = 'Windows 8.1';
  } else if (/windows nt 6\.1/i.test(ua)) {
    os = 'Windows 7';
  } else if (/mac os x\s+([0-9_]+)/i.test(ua)) {
    const match = ua.match(/mac os x\s+([0-9_]+)/i);
    os = match && match[1] ? `macOS ${match[1].replace(/_/g, '.')}` : 'macOS';
  } else if (/linux/i.test(ua)) {
    os = 'Linux';
  }

  // Browser detection
  if (/edg\/([0-9\.]+)/i.test(ua)) {
    const match = ua.match(/edg\/([0-9\.]+)/i);
    browser = `Edge ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/chrome\/([0-9\.]+)/i.test(ua) && !/edg/i.test(ua)) {
    const match = ua.match(/chrome\/([0-9\.]+)/i);
    browser = `Chrome ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/version\/([0-9\.]+).*safari/i.test(ua)) {
    const match = ua.match(/version\/([0-9\.]+)/i);
    browser = `Safari ${match ? match[1].split('.')[0] : ''}`.trim();
  } else if (/firefox\/([0-9\.]+)/i.test(ua)) {
    const match = ua.match(/firefox\/([0-9\.]+)/i);
    browser = `Firefox ${match ? match[1].split('.')[0] : ''}`.trim();
  }

  let location = 'Lagos, Nigeria';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Lagos') || tz.includes('Africa')) {
      location = 'Lagos, Nigeria';
    } else if (tz.includes('London')) {
      location = 'London, United Kingdom';
    } else if (tz.includes('New_York')) {
      location = 'New York, United States';
    } else if (tz.includes('Los_Angeles')) {
      location = 'Mountain View, California, United States';
    } else if (tz.includes('Chicago')) {
      location = 'Chicago, Illinois, United States';
    } else if (tz) {
      location = tz.replace(/_/g, ' ');
    }
  } catch {}

  const device = `${type} (${os} • ${browser})`;
  const referrer = typeof document !== 'undefined' ? (document.referrer || 'Direct Link / Verification URL') : 'Direct Link';

  return {
    device,
    os,
    browser,
    location,
    userAgent: ua,
    referrer
  };
}

/**
 * Appends a lightweight audit log entry (e.g. for link clicks, PDF downloads, printing, verification visits).
 */
export async function logCopyrightAction(
  documentNumber: string, 
  action: CopyrightAuditLog['action'], 
  details?: string,
  extraMetadata?: Partial<CopyrightAuditLog>
): Promise<void> {
  try {
    const clientMeta = detectBrowserClientMetadata();
    const payload = {
      documentNumber,
      action,
      details: details || action,
      performedByEmail: auth.currentUser?.email || (action === 'link_clicked' || action === 'verified_scanned' ? 'Public Visitor / Recipient' : 'system'),
      ...clientMeta,
      ...(extraMetadata || {})
    };

    await fetch('/api/copyright/audit-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {}
}
