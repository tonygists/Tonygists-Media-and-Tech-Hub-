import {
  evaluateNewsletterRecipientEligibility,
  isStrictNewsletterEmail,
  normalizeNewsletterEmail,
} from './newsletterHelpers';

export interface EducationEmailMatchResult {
  matches: boolean;
  email: string;
  matchedIndicators: string[];
}

export interface EducationSubscriberCandidate {
  id: string;
  email: string;
  name?: string;
  status: string;
  subscribedAt?: string;
  matchedIndicators: string[];
}

export interface FilterEducationSubscribersOptions {
  suppressionMap?: Record<string, any> | Map<string, any> | null;
  category?: string;
  excludedEmails?: string[] | Set<string>;
  selectedEmails?: string[] | Set<string> | null;
}

export interface FilterEducationSubscribersResult {
  recipients: EducationSubscriberCandidate[];
  emails: string[];
  totalMatchedCandidates: number;
  eligibleCount: number;
  unsubscribedExcludedCount: number;
  excludedUnsubscribedEmails: string[];
  excludedByAdminCount: number;
}

const INSTITUTIONAL_KEYWORDS: Array<{ keyword: string; label: string }> = [
  { keyword: 'educational', label: 'educational' },
  { keyword: 'education', label: 'education' },
  { keyword: 'university', label: 'university' },
  { keyword: 'polytechnic', label: 'polytechnic' },
  { keyword: 'college', label: 'college' },
  { keyword: 'academy', label: 'academy' },
  { keyword: 'institute', label: 'institute' },
  { keyword: 'schools', label: 'schools' },
  { keyword: 'school', label: 'school' },
  { keyword: 'seminary', label: 'seminary' },
  { keyword: 'montessori', label: 'montessori' },
  { keyword: 'kindergarten', label: 'kindergarten' },
  { keyword: 'varsity', label: 'varsity' },
];

/**
 * Classifies whether an email address belongs to an educational institution or
 * matches education-related domain/address patterns (case-insensitive).
 *
 * Carefully avoids false positives on generic consumer addresses (e.g. "isaac@gmail.com"
 * or "schedule@yahoo.com") while reliably matching patterns like:
 * - admin@cloverhallsschool.com
 * - info@university.edu
 * - admissions@schoolname.edu.ng
 * - registrar@college.ac.ng
 * - admin@educationcentre.com
 */
export function matchEducationalEmail(email: unknown): EducationEmailMatchResult {
  const cleanEmail = normalizeNewsletterEmail(email);
  if (!isStrictNewsletterEmail(cleanEmail)) {
    return { matches: false, email: cleanEmail, matchedIndicators: [] };
  }

  const atIdx = cleanEmail.lastIndexOf('@');
  if (atIdx <= 0) {
    return { matches: false, email: cleanEmail, matchedIndicators: [] };
  }

  const localPart = cleanEmail.slice(0, atIdx);
  const domain = cleanEmail.slice(atIdx + 1);
  const indicators = new Set<string>();

  // 1. Academic / institutional domain suffixes & labels
  const eduCountryMatch = domain.match(/\.edu(\.[a-z]{2,3})$/i);
  if (eduCountryMatch) {
    indicators.add(`.edu${eduCountryMatch[1].toLowerCase()}`);
  } else if (/\.edu$/i.test(domain) || /(^|\.)edu\./i.test(domain)) {
    indicators.add('.edu');
  }

  const acCountryMatch = domain.match(/\.ac(\.[a-z]{2,3})$/i);
  if (acCountryMatch) {
    indicators.add(`.ac${acCountryMatch[1].toLowerCase()}`);
  } else if (/\.ac$/i.test(domain) || /(^|\.)ac\./i.test(domain)) {
    indicators.add('.ac');
  }

  const schCountryMatch = domain.match(/\.sch(\.[a-z]{2,3})$/i);
  if (schCountryMatch) {
    indicators.add(`.sch${schCountryMatch[1].toLowerCase()}`);
  }

  const explicitAcademicTld = domain.match(/\.(school|academy|college|university|institute|education)$/i);
  if (explicitAcademicTld) {
    indicators.add(`.${explicitAcademicTld[1].toLowerCase()}`);
  }

  // Subdomain/domain prefix like edu-portal.org or edu_hub.com
  if (/(^|[.-])edu([.-]|$)/i.test(domain)) {
    indicators.add('edu');
  }

  // 2. Unambiguous education & institutional keywords across domain & local-part
  for (const { keyword, label } of INSTITUTIONAL_KEYWORDS) {
    if (domain.includes(keyword) || localPart.includes(keyword)) {
      indicators.add(label);
    }
  }

  const matchedIndicators = Array.from(indicators);
  return {
    matches: matchedIndicators.length > 0,
    email: cleanEmail,
    matchedIndicators,
  };
}

export function isEducationalEmail(email: unknown): boolean {
  return matchEducationalEmail(email).matches;
}

function getSuppressionRecord(
  suppressionMap: Record<string, any> | Map<string, any> | null | undefined,
  cleanEmail: string
): any {
  if (!suppressionMap) return undefined;
  if (suppressionMap instanceof Map) {
    return suppressionMap.get(cleanEmail);
  }
  if (typeof suppressionMap === 'object') {
    return suppressionMap[cleanEmail];
  }
  return undefined;
}

/**
 * Filters a live subscriber list down to eligible, deduplicated educational subscribers,
 * excluding unsubscribed, deleted, invalid, bounced/suppressed, and admin-removed recipients.
 */
export function filterEducationSubscribers(
  subscribers: Iterable<any> | null | undefined,
  options?: FilterEducationSubscribersOptions
): FilterEducationSubscribersResult {
  const category = String(options?.category || 'allUpdates').trim() || 'allUpdates';
  const excludedSet = new Set<string>();
  if (options?.excludedEmails) {
    for (const em of options.excludedEmails) {
      const clean = normalizeNewsletterEmail(em);
      if (clean) excludedSet.add(clean);
    }
  }

  let selectedSet: Set<string> | null = null;
  if (options?.selectedEmails) {
    selectedSet = new Set<string>();
    for (const em of options.selectedEmails) {
      const clean = normalizeNewsletterEmail(em);
      if (clean) selectedSet.add(clean);
    }
  }

  const seenEmails = new Set<string>();
  const excludedSeen = new Set<string>();
  const recipients: EducationSubscriberCandidate[] = [];
  const excludedUnsubscribedEmails: string[] = [];
  let totalMatchedCandidates = 0;
  let excludedByAdminCount = 0;

  if (subscribers) {
    for (const rawSub of subscribers) {
      if (!rawSub || typeof rawSub !== 'object') continue;
      const cleanEmail = normalizeNewsletterEmail(rawSub.email);
      if (!cleanEmail) continue;

      const statusLower = String(rawSub.status || '').trim().toLowerCase();
      if (statusLower === 'deleted' || rawSub.isDeleted === true || rawSub.deleted === true) continue;

      if (category !== 'allUpdates' && rawSub.preferences && !rawSub.preferences[category]) {
        continue;
      }

      const matchResult = matchEducationalEmail(cleanEmail);
      if (!matchResult.matches) continue;

      if (seenEmails.has(cleanEmail)) continue;
      seenEmails.add(cleanEmail);
      totalMatchedCandidates++;

      const eligibility = evaluateNewsletterRecipientEligibility(cleanEmail, {
        suppressionRecord: getSuppressionRecord(options?.suppressionMap, cleanEmail),
        subscriberRecord: rawSub,
      });

      if (!eligibility.eligible) {
        if (!excludedSeen.has(cleanEmail)) {
          excludedSeen.add(cleanEmail);
          excludedUnsubscribedEmails.push(cleanEmail);
        }
        continue;
      }

      if (excludedSet.has(cleanEmail) || (selectedSet !== null && !selectedSet.has(cleanEmail))) {
        excludedByAdminCount++;
        continue;
      }

      recipients.push({
        id: String(rawSub.id || `sub_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`),
        email: cleanEmail,
        name: typeof rawSub.name === 'string' ? rawSub.name : undefined,
        status: eligibility.status || 'active',
        subscribedAt: rawSub.subscribedAt || rawSub.createdAt || undefined,
        matchedIndicators: matchResult.matchedIndicators,
      });
    }
  }

  recipients.sort((a, b) => a.email.localeCompare(b.email));

  return {
    recipients,
    emails: recipients.map((r) => r.email),
    totalMatchedCandidates,
    eligibleCount: recipients.length,
    unsubscribedExcludedCount: excludedUnsubscribedEmails.length,
    excludedUnsubscribedEmails,
    excludedByAdminCount,
  };
}
