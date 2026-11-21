/**
 * Email Extraction, Validation and Normalization Utilities
 * Supports bulk email lists separated by newlines, commas, semicolons, tabs, or mixed text.
 */

// Practical RFC-5322 compatible regex for capturing email addresses in unformatted text
const EMAIL_REGEX = /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+/g;

export interface BulkEmailExtractionResult {
  validEmails: string[];
  totalRawFound: number;
  duplicateCount: number;
  invalidTokens: string[];
}

/**
 * Normalizes a single email string by lowercasing and trimming punctuation/brackets.
 */
export function normalizeEmail(email: string): string {
  if (!email) return '';
  return email
    .trim()
    .toLowerCase()
    .replace(/^[<"'(]+|[>"')]+$/g, '') // remove surrounding brackets or quotes
    .trim();
}

/**
 * Validates whether a normalized string is a syntactically valid email address.
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = normalizeEmail(email);
  if (clean.length < 5 || clean.length > 150) return false;
  if (!clean.includes('@') || !clean.includes('.')) return false;
  
  // Must match standard email pattern
  const singleEmailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return singleEmailRegex.test(clean);
}

/**
 * Extracts and deduplicates all valid email addresses from any free-form raw text,
 * handling commas, newlines, tabs, spaces, semicolons, and surrounding words or brackets.
 */
export function extractEmailsFromText(rawText: string): BulkEmailExtractionResult {
  if (!rawText || typeof rawText !== 'string') {
    return { validEmails: [], totalRawFound: 0, duplicateCount: 0, invalidTokens: [] };
  }

  // 1. First pass: use global regex to find candidate emails anywhere in the text
  const regexMatches = rawText.match(EMAIL_REGEX) || [];

  const seen = new Set<string>();
  const validEmails: string[] = [];
  let duplicateCount = 0;

  for (const match of regexMatches) {
    const clean = normalizeEmail(match);
    if (isValidEmail(clean)) {
      if (!seen.has(clean)) {
        seen.add(clean);
        validEmails.push(clean);
      } else {
        duplicateCount++;
      }
    }
  }

  // 2. Second pass: check for potential malformed tokens (tokens with @ that failed regex)
  const invalidTokens: string[] = [];
  const rawTokens = rawText.split(/[\r\n,;\s]+/);
  for (const token of rawTokens) {
    const cleanToken = normalizeEmail(token);
    if (cleanToken.includes('@') && !isValidEmail(cleanToken)) {
      if (!invalidTokens.includes(cleanToken)) {
        invalidTokens.push(cleanToken);
      }
    }
  }

  return {
    validEmails,
    totalRawFound: regexMatches.length,
    duplicateCount,
    invalidTokens
  };
}

/**
 * Generates a safe Firestore document ID from an email address.
 */
export function emailToDocId(email: string): string {
  const clean = normalizeEmail(email);
  return clean.replace(/[^a-z0-9]+/g, '_');
}
