import type {
  MfmBulkGenerationBatch,
  MfmBulkImportPreviewRow,
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmCertificateType,
  MfmDashboardOverview,
  MfmPublicVerificationCertificate,
  MfmPublicVerificationResponse,
  MfmTrainingProgramme,
} from '../types';

export const MFM_OFFICIAL_BRANDING = {
  institution: 'MOUNTAIN OF FIRE AND MIRACLES MINISTRIES',
  headquarters: 'INTERNATIONAL HEADQUARTERS',
  address: '13 Olasimbo Street, Onike, Yaba',
  department: 'DIGITAL INNOVATION DEPARTMENT',
  poweredBy: 'Certificate technology powered by Tonygists.',
  emailSubject: 'Your MFM International Headquarters Training Certificate',
  senderDisplayName: 'MFM International Headquarters — Digital Innovation Department',
} as const;

export const MFM_TRAINING_TOPICS = [
  'IT Foundations',
  'The Evolution Of Computing',
  'Computer Hardware',
  'Computer Software',
  'Operating Digital Devices',
  'Data And Information Management',
  'Computer Networks',
  'Internet And The Web',
  'Cybersecurity Essentials',
  'Digital Communication And Collaboration',
  'Digital Productivity',
  'IT In Education, Church And Community',
  'IT Support And Maintenance',
  'Cloud Computing',
  'Mobile Technology And Iot',
  'Emerging Technologies',
  'IT Careers And Professional Skills',
  'IT Governance, Ethics And Compliance',
] as const;

export type MfmTrainingTopic = (typeof MFM_TRAINING_TOPICS)[number];

export const MFM_TRAINING_TITLE_MAX_LENGTH = 1500;
export const MFM_TOPICS_HEADING = 'Training Programme / Topics Covered';

export function normalizeMfmTrainingTopics(rawTopics: unknown): string[] {
  if (!Array.isArray(rawTopics)) return [];
  const canonicalByLower = new Map<string, string>(
    MFM_TRAINING_TOPICS.map((topic) => [topic.toLowerCase(), topic])
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawTopics) {
    const cleaned = sanitizeCleanText(item, 120);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    const normalized = canonicalByLower.get(key) || cleaned;
    const normKey = normalized.toLowerCase();
    if (seen.has(normKey)) continue;
    seen.add(normKey);
    out.push(normalized);
  }
  return out;
}

export function formatMfmTrainingTopics(topics: string[]): string {
  const unique = normalizeMfmTrainingTopics(topics);
  return unique.join(' • ');
}

/**
 * Backward-compatible parser that recognizes the 18 official MFM topics inside
 * stored trainingTitle strings (including topics that contain commas) without
 * disturbing legacy non-topic certificate titles.
 */
export function parseMfmTrainingTopics(rawTitle?: string, explicitTopics?: unknown): string[] {
  const fromExplicit = normalizeMfmTrainingTopics(explicitTopics);
  if (fromExplicit.length > 0) return fromExplicit;

  const text = String(rawTitle || '').trim();
  if (!text) return [];

  const lower = text.toLowerCase();
  const sortedCanonical = [...MFM_TRAINING_TOPICS].sort((a, b) => b.length - a.length);
  const matched: Array<{ topic: string; index: number }> = [];
  let masked = lower;

  for (const topic of sortedCanonical) {
    const needle = topic.toLowerCase();
    let searchFrom = 0;
    while (searchFrom < masked.length) {
      const idx = masked.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const before = idx === 0 ? '' : masked[idx - 1];
      const after = idx + needle.length >= masked.length ? '' : masked[idx + needle.length];
      const validBefore = !before || /[\s,;•|/\n\r-]/.test(before);
      const validAfter = !after || /[\s,;•|/\n\r-]/.test(after);
      if (validBefore && validAfter) {
        matched.push({ topic, index: idx });
        masked =
          masked.slice(0, idx) + ' '.repeat(needle.length) + masked.slice(idx + needle.length);
        break;
      }
      searchFrom = idx + needle.length;
    }
  }

  if (matched.length === 0) return [];
  const leftover = masked.replace(/[\s,;•|/\n\r&()-]+/g, '').trim();
  if (leftover.length > 0) return [];

  return matched.sort((a, b) => a.index - b.index).map((m) => m.topic);
}

const STRICT_EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i;
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';

export function formatMfmCertificateTypeLabel(
  type: MfmCertificateType | string,
  customLabel?: string
): string {
  const custom = sanitizeCleanText(customLabel, 80);
  if (custom) return custom;
  return String(type || '').toLowerCase() === 'attendance'
    ? 'Certificate of Attendance'
    : 'Certificate of Completion';
}

export function normalizeMfmCertificateType(raw: unknown): MfmCertificateType | '' {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'attendance' || s === 'certificate of attendance' || s.includes('attend')) {
    return 'attendance';
  }
  if (s === 'completion' || s === 'certificate of completion' || s.includes('complet')) {
    return 'completion';
  }
  return '';
}

export function normalizeIsoDateString(raw: unknown, fallback?: string): string {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  if (!str) return fallback || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const dt = new Date(`${str}T00:00:00.000Z`);
    return !isNaN(dt.getTime()) ? str : '';
  }
  // Support Excel serial numbers (e.g. 46023)
  if (/^\d{4,5}(\.\d+)?$/.test(str)) {
    const serial = Number(str);
    if (serial > 20000 && serial < 90000) {
      const utcDays = Math.floor(serial - 25569);
      const dt = new Date(utcDays * 86400 * 1000);
      if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
    }
  }
  // Support DD/MM/YYYY or MM/DD/YYYY safely when clear
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const year = Number(dmy[3]);
    // Prefer DD/MM/YYYY when day > 12 or Nigeria locale convention
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dt = new Date(`${iso}T00:00:00.000Z`);
      if (!isNaN(dt.getTime())) return iso;
    }
  }
  const parsed = Date.parse(str);
  if (!isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return '';
}

export function formatDisplayDateLong(isoDate: string): string {
  const clean = normalizeIsoDateString(isoDate);
  if (!clean) return isoDate || '—';
  const dt = new Date(`${clean}T12:00:00.000Z`);
  if (isNaN(dt.getTime())) return clean;
  return dt.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function generateCryptographicVerificationToken(length: number = 32): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographic random generator unavailable.');
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return out;
}

export function generateUniqueCertificateNumber(
  existingNumbers: Iterable<string>,
  issueDate?: string
): string {
  const used = new Set<string>();
  for (const num of existingNumbers) {
    if (num) used.add(String(num).trim().toUpperCase());
  }
  const year =
    issueDate && /^\d{4}/.test(issueDate)
      ? issueDate.slice(0, 4)
      : String(new Date().getUTCFullYear());
  const prefix = `MFM-DID-${year}-`;

  let maxSeq = 0;
  for (const num of used) {
    if (num.startsWith(prefix)) {
      const tail = num.slice(prefix.length).replace(/[^0-9]/g, '');
      const parsed = Number(tail);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  }

  let candidateSeq = maxSeq + 1;
  while (candidateSeq < maxSeq + 10000) {
    const candidate = `${prefix}${String(candidateSeq).padStart(6, '0')}`;
    if (!used.has(candidate)) return candidate;
    candidateSeq++;
  }
  return `${prefix}${Date.now().toString().slice(-6)}`;
}

export function buildMfmVerificationUrl(origin: string, verificationToken: string): string {
  const cleanOrigin = String(origin || 'https://www.tonygists.name.ng').trim().replace(/\/+$/, '');
  return `${cleanOrigin}/certificates/verify/${encodeURIComponent(verificationToken)}`;
}

export function sanitizeCleanText(raw: unknown, maxLen: number = 300): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultilineCleanText(raw: unknown, maxLen: number = 1000): string {
  return String(raw ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidMfmEmail(raw: unknown): boolean {
  const email = String(raw ?? '').trim().toLowerCase();
  if (email.length < 6 || email.length > 160) return false;
  if (/\s/.test(email)) return false;
  if (email.includes('..')) return false;
  const atParts = email.split('@');
  if (atParts.length !== 2) return false;
  const [local, domain] = atParts;
  if (!local || local.length > 64 || !domain || domain.length > 120) return false;
  if (local.startsWith('.') || local.endsWith('.')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || !domain.includes('.')) return false;
  return STRICT_EMAIL_REGEX.test(email);
}

/**
 * Extracts a single strictly valid email address embedded inside a text cell/line.
 * Returns empty string if no valid email exists.
 */
export function extractStrictEmailFromText(raw: unknown): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  // Normalize only explicit OCR spacing immediately around @ or dot in known email tokens
  const candidates = text
    .replace(/\s*@\s*/g, '@')
    .replace(/@([A-Za-z0-9-]+)\s*\.\s*(com|org|net|ng|edu|gov|io|co|uk|info|biz|me|name)\b/gi, '@$1.$2')
    .replace(/@([A-Za-z0-9-]+\.(?:com|org|gov|edu|net))\s*\.\s*(ng|uk|gh|ke|za)\b/gi, '@$1.$2')
    .match(/[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}/g);
  if (!candidates) return '';
  for (const cand of candidates) {
    const clean = cand.replace(/[.,;:!?)\]]+$/, '').toLowerCase();
    if (isValidMfmEmail(clean)) return clean;
  }
  return '';
}

/**
 * Preserves leading zeros and international '+' prefix while cleaning excess spacing.
 */
export function normalizeMfmPhone(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  // Keep original formatting if it already looks clean
  const compact = s.replace(/[^\d+()\-\s.]/g, '').trim();
  return compact;
}

/**
 * Returns true if the value is a legitimate Nigerian or international phone number.
 * Explicitly rejects registration numbers (e.g. DPR-2026121), dates, and short serials.
 */
export function isValidMfmPhone(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  // Never allow letters (e.g. DPR-2026121, REG-001, tel codes with alpha)
  if (/[A-Za-z@]/.test(s)) return false;
  // Reject ISO dates (2026-12-29), slash dates (29/12/2026), or dot dates
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return false;
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(s)) return false;
  // Reject disallowed characters
  if (!/^\+?[\d\s\-().]+$/.test(s)) return false;
  // Reject too many hyphen-separated short chunks that look like dates or code IDs
  const digits = s.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return false;

  const hasPlus = s.startsWith('+');
  // Nigerian mobile: 080, 081, 070, 071, 090, 091 (11 digits)
  if (/^0[789][01]\d{8}$/.test(digits)) return true;
  // Nigerian mobile with 234 country code (13 digits)
  if (/^234[789][01]\d{8}$/.test(digits)) return true;
  // Nigerian mobile missing leading 0 (10 digits starting with 7/8/9)
  if (!hasPlus && /^[789][01]\d{8}$/.test(digits)) return true;
  // Nigerian landline (e.g. 01xxxxxxx or 2341xxxxxxx)
  if (/^0[1-6]\d{7,8}$/.test(digits)) return true;
  if (/^234[1-6]\d{7,8}$/.test(digits)) return true;
  // Explicit international format (+CC...)
  if (hasPlus && digits.length >= 8 && digits.length <= 15) return true;
  // General formatted phone (10–15 digits) without alpha or leading year pattern like 2026...
  if (digits.length >= 10 && digits.length <= 15 && !/^(19|20)\d{2}0?\d{3,6}$/.test(digits)) {
    return true;
  }
  return false;
}

/**
 * Extracts a strict phone number from a line of text while avoiding registration numbers and dates.
 */
export function extractStrictPhoneFromText(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const matches = s.match(/(?<![A-Za-z0-9/-])(?:\+?\d[\d\s\-().]{6,18}\d)(?![A-Za-z0-9-])/g);
  if (!matches) return '';
  for (const m of matches) {
    const clean = m.trim();
    if (isValidMfmPhone(clean)) return normalizeMfmPhone(clean);
  }
  return '';
}

/**
 * Detects structured registration/reference numbers (e.g. DPR-2026121, MFM/2026/001, REG-004).
 * Explicitly rejects valid phone numbers and email addresses.
 */
export function isLikelyRegistrationNumber(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s || s.length < 3 || s.length > 36) return false;
  if (s.includes('@') || /\s{2,}/.test(s)) return false;
  if (isValidMfmPhone(s)) return false;
  // Too many words => ordinary sentence, not an ID
  if (s.split(/\s+/).length > 2) return false;
  // Must contain at least one digit
  if (!/\d/.test(s)) return false;
  // Pattern 1: Alpha prefix + separator + digits/alnum (e.g. DPR-2026121, MFM/2026/001, REG_004)
  if (/^[A-Za-z]{2,10}(?:[-/_][A-Za-z0-9]+){1,4}$/.test(s) && /\d{2,}/.test(s)) return true;
  // Pattern 2: Numeric prefix/year + separator + alnum (e.g. 2026-001, 2026/DPR/01)
  if (/^(?:19|20)\d{2}[-/_][A-Za-z0-9]+(?:[-/_][A-Za-z0-9]+)*$/.test(s)) return true;
  // Pattern 3: Alphanumeric compact code with letters + >= 3 digits (e.g. DPR2026121, REG0042)
  if (/^[A-Za-z]{2,8}\d{3,10}$/.test(s)) return true;
  // Pattern 4: Digit + hyphen/slash + digits/letters (e.g. 001-2026, 26-0001)
  if (/^\d{2,6}[-/_][A-Za-z0-9]{2,8}$/.test(s)) return true;
  return false;
}

const DIETARY_ALLERGY_KEYWORDS_RX =
  /\b(no\s+allerg(y|ies)|none\s*\(?\s*allerg|no\s+dietary|allerg(y|ies|ic)|lactose|gluten|celiac|coeliac|dairy|soy|soya|peanut|tree\s*nut|nuts?|shellfish|seafood|fish\s*allergy|egg\s*allergy|wheat|sesame|vegetarian|vegan|pescatarian|halal|kosher|diabetic|low\s*sodium|low\s*sugar|sugar[\s-]*free|pork[\s-]*free|beef[\s-]*free|no\s+pork|no\s+beef|no\s+meat|no\s+dairy|no\s+gluten|no\s+nuts|dietary|intoleran(t|ce))\b/i;

const DIETARY_EXACT_NONE_RX = /^(no\s+allerg(y|ies)|none\s+known|nil|n\/a|none)$/i;

/**
 * Identifies dietary requirements and allergy descriptions (e.g. "no allergies", "dairy, soy", "vegetarian").
 * Prevents them from ever being mistaken for email addresses, names, or registration numbers.
 */
export function isLikelyDietaryOrAllergyText(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s || s.length < 3 || s.length > 160) return false;
  if (isValidMfmEmail(s) || isValidMfmPhone(s)) return false;
  if (DIETARY_ALLERGY_KEYWORDS_RX.test(s)) return true;
  // Short comma-separated food restriction tokens (only if it has recognized food terms)
  if (/^[A-Za-z\s,&/-]+$/.test(s) && DIETARY_EXACT_NONE_RX.test(s)) return true;
  return false;
}

/**
 * Distinguishes allergy notes specifically from general dietary preferences.
 */
export function isSpecificallyAllergyText(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  if (/^\s*(no\s+allerg(y|ies)|none(\s+known)?|n\/a|nil)\s*$/i.test(s)) return false;
  return /\b(allerg(y|ies|ic)|peanut|tree\s*nut|nuts?|dairy|soy|soya|shellfish|seafood|wheat|sesame|egg\s*allergy|intoleran(t|ce)|lactose)\b/i.test(s);
}

const EVENT_OR_NON_NAME_RX =
  /\b(dinner\s*party|breakfast|luncheon|gala|conference|summit|workshop|bootcamp|seminar|training|programme|program|symposium|retreat|convention|banquet|festival|celebration|anniversary|concert|hangout|party|event|session|cohort|ministry|ministries|headquarters|international|department|foundation|organisation|organization|church|academy|institute|university|college|school|limited|ltd\.?|inc\.?|plc|street|avenue|road|close|yaba|lagos|abuja|nigeria|alimosho|ikeja|lekki|page\s+\d|attendance|register|total|signature|approved|copyright|allerg(y|ies)|dietary|dairy|soy|vegetarian|vegan|halal|kosher|gluten|emergency\s*contact|next\s*of\s*kin|registration|email\s*address|phone\s*number|mobile\s*number|full\s*name|first\s*name|last\s*name|surname|gender|male|female|n\/a|none|nil|confirmed|pending|paid|unpaid|verified|vip|regular|ticket)\b/i;

/**
 * Checks whether a value plausibly represents an individual person's name.
 * Rejects emails, phone numbers, registration numbers, dietary notes, event titles, and headers.
 */
export function isLikelyPersonNameValue(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (s.length < 3 || s.length > 75) return false;
  if (/[@\d:/\\?=;|#*]/.test(s)) return false;
  if (isValidMfmEmail(s) || isValidMfmPhone(s) || isLikelyRegistrationNumber(s)) return false;
  if (isLikelyDietaryOrAllergyText(s)) return false;
  if (EVENT_OR_NON_NAME_RX.test(s)) return false;

  // Allow "Surname, Firstname" or space-separated words
  const normalized = s.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const words = normalized.split(' ').filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  return words.every((w) => /^[A-Za-z][A-Za-z'.-]{0,24}$/.test(w));
}

export interface ParsedBulkEmailResult {
  validEmails: string[];
  entries: Array<{ email: string; nameHint: string; raw: string }>;
  invalidEntries: string[];
  duplicateCount: number;
  totalTokens: number;
}

/**
 * Parses pasted email lists from Gmail, Excel, Google Sheets, or plain text.
 * Supports commas, spaces, semicolons, tabs, newlines, and "Full Name <email>" entries.
 * Automatically lowercases, validates, and removes duplicates while keeping order.
 */
export function parseBulkEmailList(rawText: string): ParsedBulkEmailResult {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return {
      validEmails: [],
      entries: [],
      invalidEntries: [],
      duplicateCount: 0,
      totalTokens: 0,
    };
  }

  const validEmails: string[] = [];
  const entries: Array<{ email: string; nameHint: string; raw: string }> = [];
  const invalidEntries: string[] = [];
  const seen = new Set<string>();
  let duplicateCount = 0;
  let totalTokens = 0;

  // First extract any '"Display Name" <email@domain>' or 'Display Name <email@domain>' segments cleanly
  const angleRegex = /(?:"([^"]*)"|'([^']*)'|([^,;|\r\n<>"]*?))\s*<\s*([^<>\s]+)\s*>/g;
  const remainder = text.replace(
    angleRegex,
    (fullMatch, dqName, sqName, plainName, emailPart) => {
      totalTokens++;
      const email = String(emailPart || '').trim().toLowerCase();
      const rawName = dqName ?? sqName ?? plainName ?? '';
      const nameHint = sanitizeCleanText(rawName, 120);
      if (!isValidMfmEmail(email)) {
        invalidEntries.push(fullMatch.trim());
      } else if (seen.has(email)) {
        duplicateCount++;
      } else {
        seen.add(email);
        validEmails.push(email);
        entries.push({ email, nameHint, raw: fullMatch.trim() });
      }
      return ' ';
    }
  );

  // Split remaining text on commas, semicolons, spaces, tabs, pipes, or newlines
  const tokens = remainder
    .split(/[\s,;|]+/)
    .map((t) => t.trim().replace(/^["'()[\]]+|["'()[\].,;:]+$/g, ''))
    .filter(Boolean);

  for (const token of tokens) {
    totalTokens++;
    const lower = token.toLowerCase();
    if (!isValidMfmEmail(lower)) {
      invalidEntries.push(token);
      continue;
    }
    if (seen.has(lower)) {
      duplicateCount++;
      continue;
    }
    seen.add(lower);
    validEmails.push(lower);
    entries.push({ email: lower, nameHint: '', raw: token });
  }

  return {
    validEmails,
    entries,
    invalidEntries,
    duplicateCount,
    totalTokens,
  };
}

export function validateMfmCertificatePayload(input: any):
  | {
      ok: true;
      data: {
        studentName: string;
        studentEmail: string;
        studentId: string;
        trainingId: string | null;
        trainingTitle: string;
        trainingTopics: string[];
        certificateType: MfmCertificateType;
        categoryLabel: string;
        signatory: string;
        institutionName: string;
        template: string;
        batchId: string | null;
        commencementDate: string;
        completionDate: string;
        issueDate: string;
        remarks: string;
      };
    }
  | { ok: false; status: number; error: string } {
  const studentName = sanitizeCleanText(input?.studentName ?? input?.student_name, 140);
  if (studentName.length < 2) {
    return { ok: false, status: 400, error: "Student's full name is required." };
  }

  const studentEmail = String(input?.studentEmail ?? input?.student_email ?? '').trim().toLowerCase();
  if (!isValidMfmEmail(studentEmail)) {
    return { ok: false, status: 400, error: 'A valid student email address is required.' };
  }

  const rawTopics = input?.trainingTopics ?? input?.training_topics;
  const normalizedTopics = normalizeMfmTrainingTopics(rawTopics);
  const rawTitleInput = sanitizeCleanText(
    input?.trainingTitle ?? input?.training_title,
    MFM_TRAINING_TITLE_MAX_LENGTH
  );
  const trainingTitle =
    rawTitleInput.length >= 3
      ? rawTitleInput
      : normalizedTopics.length > 0
      ? sanitizeCleanText(formatMfmTrainingTopics(normalizedTopics), MFM_TRAINING_TITLE_MAX_LENGTH)
      : '';
  if (trainingTitle.length < 3) {
    return { ok: false, status: 400, error: 'Please select at least one Training Programme / Topic Covered.' };
  }
  const resolvedTopics =
    normalizedTopics.length > 0 ? normalizedTopics : parseMfmTrainingTopics(trainingTitle);

  const certificateType = normalizeMfmCertificateType(
    input?.certificateType ?? input?.certificate_type
  );
  if (!certificateType) {
    return {
      ok: false,
      status: 400,
      error: 'Please select a valid certificate type (Certificate of Attendance or Certificate of Completion).',
    };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const commencementDate = normalizeIsoDateString(
    input?.commencementDate ?? input?.commencement_date
  );
  const completionDate = normalizeIsoDateString(
    input?.completionDate ?? input?.completion_date
  );
  const issueDate = normalizeIsoDateString(
    input?.issueDate ?? input?.issue_date ?? todayIso
  );

  if (!commencementDate) {
    return { ok: false, status: 400, error: 'Training commencement date is required (YYYY-MM-DD).' };
  }
  if (!completionDate) {
    return { ok: false, status: 400, error: 'Training completion date is required (YYYY-MM-DD).' };
  }
  if (completionDate < commencementDate) {
    return {
      ok: false,
      status: 400,
      error: 'Training completion date cannot be earlier than commencement date.',
    };
  }
  if (!issueDate) {
    return { ok: false, status: 400, error: 'Certificate issue date is required (YYYY-MM-DD).' };
  }

  const remarks = sanitizeMultilineCleanText(input?.remarks, 500);
  const trainingIdRaw = sanitizeCleanText(input?.trainingId ?? input?.training_id, 100);
  const studentId = sanitizeCleanText(input?.studentId ?? input?.student_id, 80);
  const categoryLabel = sanitizeCleanText(input?.categoryLabel ?? input?.category_label, 80);
  const signatory = sanitizeCleanText(input?.signatory, 120);
  const institutionName = sanitizeCleanText(input?.institutionName ?? input?.institution_name, 160);
  const template = sanitizeCleanText(input?.template, 60) || 'official_mfm_v1';
  const batchIdRaw = sanitizeCleanText(input?.batchId ?? input?.batch_id, 100);

  return {
    ok: true,
    data: {
      studentName,
      studentEmail,
      studentId,
      trainingId: trainingIdRaw || null,
      trainingTitle,
      trainingTopics: resolvedTopics,
      certificateType,
      categoryLabel,
      signatory,
      institutionName,
      template,
      batchId: batchIdRaw || null,
      commencementDate,
      completionDate,
      issueDate,
      remarks,
    },
  };
}

export function validateMfmTrainingPayload(input: any):
  | {
      ok: true;
      data: {
        title: string;
        description: string;
        defaultCertificateType: MfmCertificateType;
        commencementDate: string;
        completionDate: string;
        defaultIssueDate: string;
        facilitator: string;
        venue: string;
        remarks: string;
        status: 'active' | 'archived';
      };
    }
  | { ok: false; status: number; error: string } {
  const title = sanitizeCleanText(input?.title, MFM_TRAINING_TITLE_MAX_LENGTH);
  if (title.length < 3) {
    return { ok: false, status: 400, error: 'Training programme title must be at least 3 characters.' };
  }

  const defaultCertificateType =
    normalizeMfmCertificateType(input?.defaultCertificateType ?? input?.default_certificate_type) ||
    'completion';

  const todayIso = new Date().toISOString().slice(0, 10);
  const commencementDate = normalizeIsoDateString(
    input?.commencementDate ?? input?.commencement_date ?? todayIso
  );
  const completionDate = normalizeIsoDateString(
    input?.completionDate ?? input?.completion_date ?? commencementDate
  );
  const defaultIssueDate = normalizeIsoDateString(
    input?.defaultIssueDate ?? input?.default_issue_date ?? completionDate
  );

  if (!commencementDate || !completionDate || !defaultIssueDate) {
    return { ok: false, status: 400, error: 'Valid training commencement, completion, and issue dates are required.' };
  }
  if (completionDate < commencementDate) {
    return { ok: false, status: 400, error: 'Training completion date cannot precede commencement date.' };
  }

  return {
    ok: true,
    data: {
      title,
      description: sanitizeMultilineCleanText(input?.description, 1000),
      defaultCertificateType,
      commencementDate,
      completionDate,
      defaultIssueDate,
      facilitator: sanitizeCleanText(input?.facilitator, 160),
      venue: sanitizeCleanText(input?.venue, 200) || MFM_OFFICIAL_BRANDING.address,
      remarks: sanitizeMultilineCleanText(input?.remarks, 500),
      status: String(input?.status || '').toLowerCase() === 'archived' ? 'archived' : 'active',
    },
  };
}

export function hydrateMfmCertificateFromRow(row: any): MfmCertificateRecord {
  return {
    id: String(row.id),
    certificateNumber: String(row.certificate_number || row.certificateNumber || ''),
    verificationToken: String(row.verification_token || row.verificationToken || ''),
    version: Number(row.version ?? 1),
    parentCertificateId: row.parent_certificate_id ?? row.parentCertificateId ?? null,
    supersedesCertificateNumber:
      row.supersedes_certificate_number ?? row.supersedesCertificateNumber ?? null,
    supersededByCertificateId:
      row.superseded_by_certificate_id ?? row.supersededByCertificateId ?? null,
    trainingId: row.training_id ?? row.trainingId ?? null,
    trainingTitle: String(row.training_title || row.trainingTitle || ''),
    trainingTopics: parseMfmTrainingTopics(
      String(row.training_title || row.trainingTitle || ''),
      row.training_topics ?? row.trainingTopics
    ),
    certificateType:
      normalizeMfmCertificateType(row.certificate_type || row.certificateType) || 'completion',
    studentName: String(row.student_name || row.studentName || ''),
    studentEmail: String(row.student_email || row.studentEmail || ''),
    commencementDate: String(row.commencement_date || row.commencementDate || ''),
    completionDate: String(row.completion_date || row.completionDate || ''),
    issueDate: String(row.issue_date || row.issueDate || ''),
    remarks: String(row.remarks || ''),
    studentId: String(row.student_id || row.studentId || ''),
    signatory: String(row.signatory || ''),
    institutionName: String(row.institution_name || row.institutionName || ''),
    template: String(row.template || 'official_mfm_v1'),
    categoryLabel: String(row.category_label || row.categoryLabel || ''),
    batchId: row.batch_id ?? row.batchId ?? null,
    status: (String(row.status || 'valid').toLowerCase() as MfmCertificateRecord['status']),
    revocationReason: String(row.revocation_reason || row.revocationReason || ''),
    revokedAt: row.revoked_at ?? row.revokedAt ?? null,
    revokedBy: row.revoked_by ?? row.revokedBy ?? null,
    verificationCount: Number(row.verification_count ?? row.verificationCount ?? 0),
    lastVerifiedAt: row.last_verified_at ?? row.lastVerifiedAt ?? null,
    emailStatus: (String(
      row.email_status || row.emailStatus || 'not_sent'
    ).toLowerCase() as MfmCertificateRecord['emailStatus']),
    lastEmailedAt: row.last_emailed_at ?? row.lastEmailedAt ?? null,
    createdBy: String(row.created_by || row.createdBy || ''),
    createdAt: String(row.created_at || row.createdAt || ''),
    updatedAt: String(row.updated_at || row.updatedAt || ''),
  };
}

export function hydrateMfmBatchFromRow(row: any): MfmBulkGenerationBatch {
  let certificateIds: string[] = [];
  if (Array.isArray(row.certificateIds)) {
    certificateIds = row.certificateIds.map((id: unknown) => String(id));
  } else if (typeof row.certificate_ids_json === 'string' && row.certificate_ids_json.trim()) {
    try {
      const parsed = JSON.parse(row.certificate_ids_json);
      if (Array.isArray(parsed)) certificateIds = parsed.map((id: unknown) => String(id));
    } catch {}
  }
  return {
    id: String(row.id),
    source: row.source === 'spreadsheet' ? 'spreadsheet' : 'email_paste',
    trainingId: row.training_id ?? row.trainingId ?? null,
    trainingTitle: String(row.training_title || row.trainingTitle || ''),
    certificateType:
      normalizeMfmCertificateType(row.certificate_type || row.certificateType) || 'completion',
    categoryLabel: String(row.category_label || row.categoryLabel || ''),
    signatory: String(row.signatory || ''),
    institutionName: String(row.institution_name || row.institutionName || ''),
    template: String(row.template || 'official_mfm_v1'),
    totalRecipients: Number(row.total_recipients ?? row.totalRecipients ?? 0),
    generatedCount: Number(row.generated_count ?? row.generatedCount ?? 0),
    skippedDuplicateCount: Number(row.skipped_duplicate_count ?? row.skippedDuplicateCount ?? 0),
    failedCount: Number(row.failed_count ?? row.failedCount ?? 0),
    emailsSentCount: Number(row.emails_sent_count ?? row.emailsSentCount ?? 0),
    emailsFailedCount: Number(row.emails_failed_count ?? row.emailsFailedCount ?? 0),
    certificateIds,
    downloadCount: Number(row.download_count ?? row.downloadCount ?? 0),
    lastDownloadedAt: row.last_downloaded_at ?? row.lastDownloadedAt ?? null,
    createdBy: String(row.created_by || row.createdBy || ''),
    createdAt: String(row.created_at || row.createdAt || ''),
    updatedAt: String(row.updated_at || row.updatedAt || ''),
  };
}

export function hydrateMfmTrainingFromRow(row: any): MfmTrainingProgramme {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    description: String(row.description || ''),
    defaultCertificateType:
      normalizeMfmCertificateType(row.default_certificate_type || row.defaultCertificateType) ||
      'completion',
    commencementDate: String(row.commencement_date || row.commencementDate || ''),
    completionDate: String(row.completion_date || row.completionDate || ''),
    defaultIssueDate: String(row.default_issue_date || row.defaultIssueDate || ''),
    facilitator: String(row.facilitator || ''),
    venue: String(row.venue || MFM_OFFICIAL_BRANDING.address),
    remarks: String(row.remarks || ''),
    status: String(row.status || 'active').toLowerCase() === 'archived' ? 'archived' : 'active',
    createdBy: String(row.created_by || row.createdBy || ''),
    updatedBy: String(row.updated_by || row.updatedBy || ''),
    createdAt: String(row.created_at || row.createdAt || ''),
    updatedAt: String(row.updated_at || row.updatedAt || ''),
  };
}

export function hydrateMfmEmailLogFromRow(row: any): MfmCertificateEmailLog {
  return {
    id: String(row.id),
    certificateId: String(row.certificate_id || row.certificateId || ''),
    certificateNumber: String(row.certificate_number || row.certificateNumber || ''),
    recipientEmail: String(row.recipient_email || row.recipientEmail || ''),
    recipientName: String(row.recipient_name || row.recipientName || ''),
    subject: String(row.subject || MFM_OFFICIAL_BRANDING.emailSubject),
    status: (String(row.status || 'pending').toLowerCase() as MfmCertificateEmailLog['status']),
    provider: String(row.provider || 'resend'),
    providerMessageId: String(row.provider_message_id || row.providerMessageId || ''),
    errorMessage: String(row.error_message || row.errorMessage || ''),
    attemptCount: Number(row.attempt_count ?? row.attemptCount ?? 1),
    sentBy: String(row.sent_by || row.sentBy || ''),
    createdAt: String(row.created_at || row.createdAt || ''),
    updatedAt: String(row.updated_at || row.updatedAt || ''),
  };
}

export function hydrateMfmAuditLogFromRow(row: any): MfmCertificateAuditLog {
  let metadata: Record<string, any> = {};
  if (row.metadata && typeof row.metadata === 'object') {
    metadata = row.metadata;
  } else if (typeof row.metadata_json === 'string' && row.metadata_json.trim()) {
    try {
      metadata = JSON.parse(row.metadata_json);
    } catch {}
  }
  return {
    id: String(row.id),
    certificateId: row.certificate_id ?? row.certificateId ?? null,
    certificateNumber: row.certificate_number ?? row.certificateNumber ?? null,
    trainingId: row.training_id ?? row.trainingId ?? null,
    action: String(row.action || ''),
    actor: String(row.actor || 'system'),
    actorRole: String(row.actor_role || row.actorRole || 'system'),
    details: String(row.details || ''),
    metadata,
    createdAt: String(row.created_at || row.createdAt || ''),
  };
}

/**
 * Projects an internal certificate record to a safe public verification payload.
 * Never includes studentEmail, internal remarks, createdBy, revokedBy, or admin audit data.
 */
export function toPublicMfmVerificationPayload(
  cert: MfmCertificateRecord | null,
  supersededByCertificateNumber?: string | null
): MfmPublicVerificationResponse {
  const verifiedAt = new Date().toISOString();
  if (!cert) {
    return {
      success: true,
      status: 'INVALID',
      message: 'This certificate could not be verified. No matching institutional record was found.',
      verifiedAt,
      certificate: null,
    };
  }

  const isRevokedOrSuperseded = cert.status === 'revoked' || cert.status === 'superseded';
  const badgeStatus = isRevokedOrSuperseded ? 'REVOKED' : 'VALID';

  const publicCert: MfmPublicVerificationCertificate = {
    certificateNumber: cert.certificateNumber,
    verificationToken: cert.verificationToken,
    version: cert.version,
    studentName: cert.studentName,
    studentId: cert.studentId || undefined,
    trainingTitle: cert.trainingTitle,
    trainingTopics: parseMfmTrainingTopics(cert.trainingTitle, cert.trainingTopics),
    certificateType: cert.certificateType,
    certificateTypeLabel: formatMfmCertificateTypeLabel(cert.certificateType, cert.categoryLabel),
    institution: cert.institutionName || MFM_OFFICIAL_BRANDING.institution,
    headquarters: MFM_OFFICIAL_BRANDING.headquarters,
    address: MFM_OFFICIAL_BRANDING.address,
    department: MFM_OFFICIAL_BRANDING.department,
    poweredBy: MFM_OFFICIAL_BRANDING.poweredBy,
    commencementDate: cert.commencementDate,
    completionDate: cert.completionDate,
    issueDate: cert.issueDate,
    status: badgeStatus,
    revokedAt: isRevokedOrSuperseded ? cert.revokedAt || cert.updatedAt : null,
    supersededByCertificateNumber:
      cert.status === 'superseded' ? supersededByCertificateNumber || null : null,
  };

  let message =
    'Authentic certificate issued by Mountain of Fire and Miracles Ministries, International Headquarters — Digital Innovation Department.';
  if (cert.status === 'superseded') {
    message = supersededByCertificateNumber
      ? `This certificate version was withdrawn and reissued under replacement Certificate ID ${supersededByCertificateNumber}.`
      : 'This certificate version has been withdrawn and replaced by a newer reissued certificate.';
  } else if (cert.status === 'revoked') {
    message =
      'This certificate has been REVOKED by an authorized administrator of MFM Digital Innovation Department.';
  }

  return {
    success: true,
    status: badgeStatus,
    message,
    verifiedAt,
    certificate: publicCert,
  };
}

export function buildMfmCertificateEmailContent(
  cert: MfmCertificateRecord,
  verificationUrl: string
): { subject: string; html: string; text: string } {
  const certTypeLabel = formatMfmCertificateTypeLabel(cert.certificateType);
  const startLabel = formatDisplayDateLong(cert.commencementDate);
  const endLabel = formatDisplayDateLong(cert.completionDate);
  const issueLabel = formatDisplayDateLong(cert.issueDate);
  const esc = (v: string) =>
    String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#F4F6FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F6FA;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 8px 30px rgba(15,30,61,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0F1E3D 0%,#1A3365 100%);padding:28px 32px;text-align:center;border-bottom:4px solid #C59B27;">
              <p style="margin:0;font-size:13px;font-weight:800;letter-spacing:1.6px;color:#FFFFFF;">${MFM_OFFICIAL_BRANDING.institution}</p>
              <p style="margin:4px 0 0;font-size:11px;font-weight:700;letter-spacing:1.8px;color:#F3D27A;">${MFM_OFFICIAL_BRANDING.headquarters}</p>
              <p style="margin:4px 0 0;font-size:11px;color:#CBD5E1;">${MFM_OFFICIAL_BRANDING.address}</p>
              <p style="margin:10px 0 0;font-size:12px;font-weight:700;letter-spacing:1.4px;color:#FFFFFF;">${MFM_OFFICIAL_BRANDING.department}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Dear <strong>${esc(cert.studentName)}</strong>,</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.7;color:#334155;">
                Congratulations! Please find attached your official <strong>${esc(certTypeLabel)}</strong> issued by the
                <strong>${MFM_OFFICIAL_BRANDING.department}</strong> of Mountain of Fire and Miracles Ministries, International Headquarters.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:16px 20px;margin:0 0 22px;">
                <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Certificate ID:</strong> <span style="font-family:monospace;color:#0F1E3D;">${esc(cert.certificateNumber)}</span></td></tr>
                <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Category:</strong> ${esc(certTypeLabel)}</td></tr>
                <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Training Programme:</strong> ${esc(cert.trainingTitle)}</td></tr>
                <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Training Dates:</strong> ${esc(startLabel)} &ndash; ${esc(endLabel)}</td></tr>
                <tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Date Issued:</strong> ${esc(issueLabel)}</td></tr>
              </table>
              <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:16px 18px;margin:0 0 24px;">
                <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#92400E;">QR Code &amp; Online Authenticity Verification</p>
                <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#78350F;">
                  Your PDF certificate includes a cryptographic QR code. Anyone—including employers, ministry coordinators, or academic institutions—can scan the QR code or click the button below to verify your certificate online in real time.
                </p>
                <a href="${esc(verificationUrl)}" style="display:inline-block;background:#0F1E3D;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:11px 22px;border-radius:8px;border:1px solid #C59B27;">
                  Verify Certificate Online
                </a>
              </div>
              <p style="margin:0 0 6px;font-size:12px;color:#64748B;">Direct verification link:</p>
              <p style="margin:0;font-size:12px;word-break:break-all;font-family:monospace;color:#1E40AF;">${esc(verificationUrl)}</p>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:18px 32px;border-top:1px solid #E2E8F0;text-align:center;">
              <p style="margin:0;font-size:12px;font-weight:600;color:#0F1E3D;">${MFM_OFFICIAL_BRANDING.institution} &mdash; ${MFM_OFFICIAL_BRANDING.department}</p>
              <p style="margin:6px 0 0;font-size:11px;color:#64748B;">${MFM_OFFICIAL_BRANDING.poweredBy}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = [
    MFM_OFFICIAL_BRANDING.institution,
    MFM_OFFICIAL_BRANDING.headquarters,
    MFM_OFFICIAL_BRANDING.address,
    MFM_OFFICIAL_BRANDING.department,
    '',
    `Dear ${cert.studentName},`,
    '',
    `Congratulations! Your official ${certTypeLabel} is attached as a PDF document.`,
    '',
    `Certificate ID: ${cert.certificateNumber}`,
    `Training Programme: ${cert.trainingTitle}`,
    `Training Period: ${startLabel} - ${endLabel}`,
    `Date Issued: ${issueLabel}`,
    '',
    'QR Code Verification:',
    'Your PDF certificate contains an embedded QR code for instant authenticity verification.',
    `Verify online anytime at: ${verificationUrl}`,
    '',
    MFM_OFFICIAL_BRANDING.poweredBy,
  ].join('\n');

  return {
    subject: MFM_OFFICIAL_BRANDING.emailSubject,
    html,
    text,
  };
}

export function buildMfmDashboardOverview(params: {
  certificates: MfmCertificateRecord[];
  trainings: MfmTrainingProgramme[];
  emails: MfmCertificateEmailLog[];
  auditLogs: MfmCertificateAuditLog[];
}): MfmDashboardOverview {
  const { certificates, trainings, emails, auditLogs } = params;

  let totalValid = 0;
  let totalRevoked = 0;
  let totalSuperseded = 0;
  let totalVerified = 0;

  const progMap = new Map<
    string,
    { trainingTitle: string; total: number; valid: number; revoked: number; verified: number }
  >();

  for (const cert of certificates) {
    if (cert.status === 'valid') totalValid++;
    else if (cert.status === 'revoked') totalRevoked++;
    else if (cert.status === 'superseded') totalSuperseded++;

    const verifications = Number(cert.verificationCount || 0);
    totalVerified += verifications;

    const progKey = (cert.trainingTitle || 'Untitled Training').trim();
    const entry = progMap.get(progKey) || {
      trainingTitle: progKey,
      total: 0,
      valid: 0,
      revoked: 0,
      verified: 0,
    };
    entry.total++;
    if (cert.status === 'valid') entry.valid++;
    else entry.revoked++;
    entry.verified += verifications;
    progMap.set(progKey, entry);
  }

  let emailsSent = 0;
  let emailsFailed = 0;
  for (const em of emails) {
    if (em.status === 'sent') emailsSent++;
    else if (em.status === 'failed') emailsFailed++;
  }

  const programmeBreakdown = Array.from(progMap.values()).sort((a, b) => b.total - a.total);
  const recentActivity = [...auditLogs]
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, 25);

  return {
    totalGenerated: certificates.length,
    totalValid,
    totalVerified,
    totalRevoked,
    totalSuperseded,
    emailsSent,
    emailsFailed,
    totalTrainings: trainings.length,
    programmeBreakdown,
    recentActivity,
  };
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, quotes, and CRLF/LF.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const cleanText = String(csvText || '').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (cleanText[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }
  return rows;
}

function normalizeHeaderKey(header: unknown): string {
  return String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const COLUMN_ALIASES = {
  studentName: [
    'full_name',
    'student_name',
    'student_full_name',
    'name',
    'participant_name',
    'participant',
    'recipient_name',
  ],
  studentEmail: ['email', 'email_address', 'student_email', 'recipient_email', 'e_mail'],
  studentId: [
    'student_id',
    'reg_id',
    'registration_id',
    'registration_number',
    'id_number',
    'matric_no',
    'member_id',
    'participant_id',
  ],
  trainingTitle: [
    'training_programme',
    'training_program',
    'training',
    'programme',
    'program',
    'course',
    'training_title',
    'programme_title',
  ],
  certificateType: ['certificate_type', 'type', 'category', 'cert_type', 'certificate_category'],
  commencementDate: ['commencement_date', 'start_date', 'training_start_date', 'commencement'],
  completionDate: ['completion_date', 'end_date', 'training_completion_date', 'completion'],
  issueDate: ['issue_date', 'date_issued', 'certificate_issue_date', 'issued_date'],
  remarks: ['remarks', 'remark', 'notes', 'comment', 'optional_remarks'],
} as const;

export function buildBulkPreviewFromMatrix(
  matrix: any[][],
  options: {
    existingCertificates?: MfmCertificateRecord[];
    defaults?: {
      trainingTitle?: string;
      certificateType?: MfmCertificateType;
      commencementDate?: string;
      completionDate?: string;
      issueDate?: string;
    };
  } = {}
): MfmBulkImportPreviewRow[] {
  if (!Array.isArray(matrix) || matrix.length < 2) return [];

  const headerRow = matrix[0].map(normalizeHeaderKey);
  const findColIdx = (aliases: readonly string[]): number => {
    for (const alias of aliases) {
      const idx = headerRow.indexOf(alias);
      if (idx !== -1) return idx;
    }
    for (const alias of aliases) {
      const idx = headerRow.findIndex((h) => h.includes(alias));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const colMap = {
    studentName: findColIdx(COLUMN_ALIASES.studentName),
    studentEmail: findColIdx(COLUMN_ALIASES.studentEmail),
    studentId: findColIdx(COLUMN_ALIASES.studentId),
    trainingTitle: findColIdx(COLUMN_ALIASES.trainingTitle),
    certificateType: findColIdx(COLUMN_ALIASES.certificateType),
    commencementDate: findColIdx(COLUMN_ALIASES.commencementDate),
    completionDate: findColIdx(COLUMN_ALIASES.completionDate),
    issueDate: findColIdx(COLUMN_ALIASES.issueDate),
    remarks: findColIdx(COLUMN_ALIASES.remarks),
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultCommencement = options.defaults?.commencementDate || todayIso;
  const defaultCompletion = options.defaults?.completionDate || defaultCommencement;
  const defaultIssue = options.defaults?.issueDate || todayIso;

  const existingKeys = new Set<string>();
  for (const cert of options.existingCertificates || []) {
    if (cert.status === 'valid') {
      existingKeys.add(
        `${cert.studentEmail.trim().toLowerCase()}|${cert.trainingTitle.trim().toLowerCase()}|${cert.certificateType}`
      );
    }
  }

  const seenInFile = new Set<string>();
  const previewRows: MfmBulkImportPreviewRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i];
    if (!Array.isArray(rawRow) || rawRow.every((c) => c === null || c === undefined || String(c).trim() === '')) {
      continue;
    }

    const cell = (idx: number) => (idx >= 0 && idx < rawRow.length ? rawRow[idx] : '');
    const studentName = sanitizeCleanText(cell(colMap.studentName), 140);
    const studentEmail = String(cell(colMap.studentEmail) ?? '').trim().toLowerCase();
    const studentId = sanitizeCleanText(cell(colMap.studentId), 80);
    const trainingTitle = sanitizeCleanText(
      cell(colMap.trainingTitle) || options.defaults?.trainingTitle || '',
      MFM_TRAINING_TITLE_MAX_LENGTH
    );
    const rawCertType = String(cell(colMap.certificateType) ?? '').trim();
    const certificateType =
      normalizeMfmCertificateType(rawCertType) || options.defaults?.certificateType || '';

    const commencementDate = normalizeIsoDateString(
      cell(colMap.commencementDate) || defaultCommencement
    );
    const completionDate = normalizeIsoDateString(
      cell(colMap.completionDate) || defaultCompletion
    );
    const issueDate = normalizeIsoDateString(cell(colMap.issueDate) || defaultIssue);
    const remarks = sanitizeMultilineCleanText(cell(colMap.remarks), 500);

    const validatedRow = revalidateBulkPreviewRow(
      {
        rowIndex: i + 1,
        studentName,
        studentEmail,
        studentId,
        trainingTitle,
        certificateType,
        rawCertificateType: rawCertType,
        commencementDate,
        completionDate,
        issueDate,
        remarks,
        source: 'spreadsheet',
      },
      { seenInFile, existingKeys }
    );

    if (validatedRow.studentEmail && validatedRow.trainingTitle && validatedRow.certificateType) {
      seenInFile.add(
        `${validatedRow.studentEmail.toLowerCase()}|${validatedRow.trainingTitle.toLowerCase()}|${validatedRow.certificateType}`
      );
    }

    previewRows.push(validatedRow);
  }

  return previewRows;
}

export function revalidateBulkPreviewRow(
  row: Omit<
    MfmBulkImportPreviewRow,
    'errors' | 'warnings' | 'isDuplicateInFile' | 'isDuplicateInDb' | 'isValid'
  >,
  ctx?: { seenInFile?: Set<string>; existingKeys?: Set<string> }
): MfmBulkImportPreviewRow {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!row.studentName || row.studentName.trim().length < 2) {
    errors.push('Missing student full name');
  }
  if (!isValidMfmEmail(row.studentEmail)) {
    errors.push('Missing or invalid email address');
  }
  if (!row.trainingTitle || row.trainingTitle.trim().length < 3) {
    errors.push('Missing training programme title');
  }
  if (!row.certificateType) {
    errors.push(
      row.rawCertificateType
        ? `Invalid certificate type "${row.rawCertificateType}" (use Attendance or Completion)`
        : 'Missing certificate type (Attendance or Completion)'
    );
  }
  if (!row.commencementDate) {
    errors.push('Invalid commencement date');
  }
  if (!row.completionDate) {
    errors.push('Invalid completion date');
  } else if (row.commencementDate && row.completionDate < row.commencementDate) {
    errors.push('Completion date earlier than commencement date');
  }
  if (!row.issueDate) {
    errors.push('Invalid issue date');
  }

  const dedupeKey = `${row.studentEmail.trim().toLowerCase()}|${row.trainingTitle
    .trim()
    .toLowerCase()}|${row.certificateType}`;
  const isDuplicateInFile = Boolean(ctx?.seenInFile?.has(dedupeKey));
  const isDuplicateInDb = Boolean(ctx?.existingKeys?.has(dedupeKey));

  if (isDuplicateInFile) {
    errors.push('Duplicate participant entry within spreadsheet');
  }
  if (isDuplicateInDb) {
    warnings.push('An active certificate already exists for this participant and programme');
  }

  return {
    ...row,
    errors,
    warnings,
    isDuplicateInFile,
    isDuplicateInDb,
    isValid: errors.length === 0,
  };
}

export function buildMfmCertificatesCsv(records: MfmCertificateRecord[]): string {
  const headers = [
    'Certificate ID',
    'Student ID',
    'Version',
    'Student Full Name',
    'Student Email',
    'Training Programme',
    'Certificate Type',
    'Commencement Date',
    'Completion Date',
    'Issue Date',
    'Signatory',
    'Status',
    'Verification Count',
    'Email Status',
    'Last Verified At',
    'Remarks',
    'Revocation Reason',
    'Verification Token',
    'Created At',
  ];

  const esc = (val: unknown) => {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.map(esc).join(',')];
  for (const r of records) {
    lines.push(
      [
        r.certificateNumber,
        r.studentId || '',
        r.version,
        r.studentName,
        r.studentEmail,
        r.trainingTitle,
        formatMfmCertificateTypeLabel(r.certificateType, r.categoryLabel),
        r.commencementDate,
        r.completionDate,
        r.issueDate,
        r.signatory || 'Head of Department',
        r.status.toUpperCase(),
        r.verificationCount,
        r.emailStatus,
        r.lastVerifiedAt || '',
        r.remarks || '',
        r.revocationReason || '',
        r.verificationToken,
        r.createdAt,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export function buildMfmDeliveryReportCsv(
  logs: MfmCertificateEmailLog[],
  filter: 'sent' | 'failed' | 'all' = 'all'
): string {
  const filtered =
    filter === 'all' ? logs : logs.filter((l) => l.status === filter);
  const headers = [
    'Certificate ID',
    'Recipient Name',
    'Recipient Email',
    'Delivery Status',
    'Attempts',
    'Provider',
    'Message ID',
    'Error Message',
    'Sent By',
    'Last Updated At',
  ];
  const esc = (val: unknown) => {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const l of filtered) {
    lines.push(
      [
        l.certificateNumber,
        l.recipientName,
        l.recipientEmail,
        l.status.toUpperCase(),
        l.attemptCount,
        l.provider,
        l.providerMessageId || '',
        l.errorMessage || '',
        l.sentBy || '',
        l.updatedAt || l.createdAt,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

// Lightweight sliding-window rate limiter for public verification lookups
const mfmVerifyRateBuckets = new Map<string, number[]>();

export function checkMfmVerifyRateLimit(
  clientKey: string,
  maxRequests: number = 40,
  windowMs: number = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const key = String(clientKey || 'unknown').slice(0, 120);
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (mfmVerifyRateBuckets.get(key) || []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    mfmVerifyRateBuckets.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.push(now);
  mfmVerifyRateBuckets.set(key, existing);
  if (mfmVerifyRateBuckets.size > 2000) {
    // Prune stale keys periodically
    for (const [k, list] of mfmVerifyRateBuckets.entries()) {
      if (!list.some((ts) => ts > cutoff)) mfmVerifyRateBuckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSeconds: 0,
  };
}
