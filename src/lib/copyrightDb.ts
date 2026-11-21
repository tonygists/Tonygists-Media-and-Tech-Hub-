import { auth } from './firebase';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from './db';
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

export const SUPER_ADMIN_EMAILS = [
  'tonygists@gmail.com',
  'tonygiststv@gmail.com',
  'tonygists@tonygists.name.ng',
  'tonygiststv@tonygistsmail.name.ng'
];
export const SUPER_ADMIN_EMAIL = 'tonygists@gmail.com';

function resolveCurrentAdminEmail(userOverride?: any): string {
  if (userOverride !== undefined) {
    if (typeof userOverride === 'string') return userOverride.trim().toLowerCase();
    if (userOverride && typeof userOverride.email === 'string') return userOverride.email.trim().toLowerCase();
    return '';
  }

  const firebaseEmail = (auth?.currentUser?.email || '').trim().toLowerCase();
  if (firebaseEmail) return firebaseEmail;

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return (window.sessionStorage.getItem('tg_admin_email') || '').trim().toLowerCase();
    }
  } catch {}

  return '';
}

/**
 * Validates if the given user is strictly an authorized Super Admin.
 */
export function isSuperAdmin(user?: any): boolean {
  const email = resolveCurrentAdminEmail(user);
  return Boolean(email && SUPER_ADMIN_EMAILS.includes(email));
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
  const adminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;
  const records = await fetchCopyrightRecords(userOverride).catch(() => AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]);

  try {
    const headers = await getAdminAuthHeaders(true, adminEmail);
    const res = await fetchApiWithWorkerFallback('/api/copyright/generate-doc-number', {
      method: 'POST',
      headers,
      body: JSON.stringify({ year: targetYear, adminEmail })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.documentNumber) {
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

  return calculateLowestAvailableDocNumber(records, targetYear);
}

/**
 * Fetches all copyright records from the authoritative Cloudflare Worker / D1 API.
 */
export async function fetchCopyrightRecords(userOverride?: any): Promise<CopyrightRecord[]> {
  const adminEmail = resolveCurrentAdminEmail(userOverride);
  const headers = await getAdminAuthHeaders(false, adminEmail || undefined);

  const res = await fetchApiWithWorkerFallback(`/api/copyright/records?_t=${Date.now()}`, {
    method: 'GET',
    headers,
    cache: 'no-store'
  }, 25000);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to load copyright records from database (HTTP ${res.status}).`);
  }

  const records = Array.isArray(data.records) ? (data.records as CopyrightRecord[]) : [];
  const uniqueMap = new Map<string, CopyrightRecord>();
  for (const r of records) {
    if (r && r.id) {
      uniqueMap.set(r.id, r);
    }
  }

  const uniqueRecords = Array.from(uniqueMap.values());
  uniqueRecords.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  return uniqueRecords;
}

/**
 * Subscribes to updates of copyright records from the authoritative D1 backend.
 */
export function subscribeToCopyrightRecords(
  callback: (records: CopyrightRecord[]) => void,
  userOverride?: any,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  fetchCopyrightRecords(userOverride)
    .then(recs => {
      if (active) callback(recs);
    })
    .catch((err: any) => {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error(String(err || 'Failed to load copyright records.')));
      }
    });

  return () => {
    active = false;
  };
}

/**
 * Fetches a single copyright record by ID or Document Number from the authoritative API.
 */
export async function fetchSingleCopyrightRecord(idOrDocNumber: string, userOverride?: any): Promise<CopyrightRecord | null> {
  const trimmed = (idOrDocNumber || '').trim();
  if (!trimmed) return null;

  const adminEmail = resolveCurrentAdminEmail(userOverride);
  const headers = await getAdminAuthHeaders(false, adminEmail || undefined);
  const res = await fetchApiWithWorkerFallback(`/api/copyright/records/${encodeURIComponent(trimmed)}`, {
    method: 'GET',
    headers
  });

  if (res.status === 404) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to fetch copyright record ${trimmed} (HTTP ${res.status}).`);
  }

  return data.record || null;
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
    const res = await fetchApiWithWorkerFallback(`/api/copyright/verify/${encodeURIComponent(trimmed)}`, {
      method: 'GET'
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok || res.status === 404) {
      return {
        valid: Boolean(data.valid),
        record: data.record,
        message: data.message || (res.status === 404 ? 'No official Tonygists Copyright Documentation record matches this document number.' : undefined),
        verifiedAt: data.verifiedAt || verifiedAt
      };
    }
    throw new Error(data?.error || `Verification service returned HTTP ${res.status}`);
  } catch (err) {
    console.warn('Server verification API error, checking authoritative snapshot fallback:', err);
  }

  const cleanDoc = trimmed.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();
  const fallbackMatch = (AUTHORITATIVE_COPYRIGHT_RECORDS as CopyrightRecord[]).find(r =>
    r.id === trimmed ||
    (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc)
  );
  if (fallbackMatch) {
    return {
      valid: fallbackMatch.status !== 'Revoked',
      record: fallbackMatch,
      message: fallbackMatch.status === 'Revoked'
        ? 'REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION.'
        : 'Official Tonygists Documentation record verified successfully.',
      verifiedAt
    };
  }

  return {
    valid: false,
    message: 'Verification service temporarily unavailable.',
    verifiedAt
  };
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
  if (!isSuperAdmin(userOverride)) {
    throw new Error('Unauthorized: Saving copyright records is strictly restricted to authorized Super Admins.');
  }

  const now = new Date().toISOString();
  const superAdminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;

  let existingRecord: CopyrightRecord | null = null;
  if (recordData.id) {
    existingRecord = await fetchSingleCopyrightRecord(recordData.id, userOverride).catch(() => null);
  }

  // Check existing live records if readable; server POST also guarantees uniqueness atomically
  const allRecords = await fetchCopyrightRecords(userOverride).catch(() => [] as CopyrightRecord[]);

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

  // Save to authoritative Server / Worker D1 API
  const headers = await getAdminAuthHeaders(true, superAdminEmail);
  const saveRes = await fetchApiWithWorkerFallback('/api/copyright/records', {
    method: 'POST',
    headers,
    body: JSON.stringify({ record: recordToSave })
  });

  const savePayload = await saveRes.json().catch(() => ({}));
  if (!saveRes.ok || savePayload?.success === false) {
    throw new Error(savePayload?.error || `Failed to save copyright record to database (HTTP ${saveRes.status}).`);
  }

  return (savePayload?.record as CopyrightRecord) || recordToSave;
}

/**
 * Revokes an existing copyright certificate record in Cloudflare D1.
 */
export async function revokeCopyrightRecord(id: string, reason: string, userOverride?: any): Promise<void> {
  if (!isSuperAdmin(userOverride)) {
    throw new Error('Unauthorized: Revocation is strictly restricted to authorized Super Admins.');
  }

  const superAdminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;
  const headers = await getAdminAuthHeaders(true, superAdminEmail);
  const res = await fetchApiWithWorkerFallback(`/api/copyright/records/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ reason, adminEmail: superAdminEmail })
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.error || `Failed to revoke copyright record (HTTP ${res.status}).`);
  }
}

/**
 * Archives an existing copyright certificate record in Cloudflare D1.
 */
export async function archiveCopyrightRecord(id: string, userOverride?: any): Promise<void> {
  if (!isSuperAdmin(userOverride)) {
    throw new Error('Unauthorized: Archiving is strictly restricted to authorized Super Admins.');
  }

  const superAdminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;
  const headers = await getAdminAuthHeaders(true, superAdminEmail);
  const res = await fetchApiWithWorkerFallback(`/api/copyright/records/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ adminEmail: superAdminEmail })
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.error || `Failed to archive copyright record (HTTP ${res.status}).`);
  }
}

/**
 * Deletes a copyright certificate record permanently (Super Admin Only).
 */
export async function deleteCopyrightRecord(id: string, userOverride?: any): Promise<void> {
  if (!isSuperAdmin(userOverride)) {
    throw new Error('Unauthorized: Deleting is strictly restricted to authorized Super Admins.');
  }

  const superAdminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;
  const headers = await getAdminAuthHeaders(false, superAdminEmail);
  const res = await fetchApiWithWorkerFallback(`/api/copyright/records/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.error || `Failed to delete copyright record (HTTP ${res.status}).`);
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
  customMessage?: string,
  userOverride?: any
): Promise<{ success: boolean; message: string }> {
  if (!isSuperAdmin(userOverride)) {
    throw new Error('Unauthorized: Sending certificates is strictly restricted to authorized Super Admins.');
  }

  const superAdminEmail = resolveCurrentAdminEmail(userOverride) || SUPER_ADMIN_EMAIL;
  const nameToUse = recipientName && recipientName.trim()
    ? recipientName
    : detectRecipientNameFromEmail(recipientEmail, record.intendedFor.fullName);

  try {
    const headers = await getAdminAuthHeaders(true, superAdminEmail);
    const res = await fetchApiWithWorkerFallback('/api/copyright/send-email', {
      method: 'POST',
      headers,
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

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || `Failed to dispatch email (HTTP ${res.status}).`);
    }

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

    await fetchApiWithWorkerFallback('/api/copyright/audit-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {}
}
