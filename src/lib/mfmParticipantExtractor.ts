import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  MfmCertificateRecord,
  MfmCertificateType,
  MfmColumnMappingItem,
  MfmExtractionSummary,
  MfmMappableField,
  MfmParticipantDuplicateType,
  MfmParticipantImportBatch,
  MfmParticipantImportSource,
  MfmParticipantRecord,
  MfmParticipantStatus,
} from '../types';
import {
  extractStrictEmailFromText,
  extractStrictPhoneFromText,
  isLikelyDietaryOrAllergyText,
  isLikelyPersonNameValue,
  isLikelyRegistrationNumber,
  isSpecificallyAllergyText,
  isValidMfmEmail,
  isValidMfmPhone,
  normalizeMfmPhone,
  sanitizeCleanText,
} from './mfmCertificateHelpers';

export const MAPPABLE_FIELD_OPTIONS: Array<{ value: MfmMappableField; label: string }> = [
  { value: 'ignore', label: 'Ignore Column' },
  { value: 'fullName', label: 'Full Name' },
  { value: 'firstName', label: 'First Name' },
  { value: 'middleName', label: 'Middle Name' },
  { value: 'lastName', label: 'Last Name / Surname' },
  { value: 'email', label: 'Email Address' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'registrationNumber', label: 'Registration No / ID' },
  { value: 'gender', label: 'Gender / Sex' },
  { value: 'organisation', label: 'Organisation / Institution' },
  { value: 'department', label: 'Department / Unit' },
  { value: 'position', label: 'Position / Designation' },
  { value: 'state', label: 'State / Region' },
  { value: 'country', label: 'Country' },
  { value: 'trainingTitle', label: 'Programme / Event Name' },
  { value: 'dietaryRequirements', label: 'Dietary Requirements' },
  { value: 'allergies', label: 'Allergies' },
  { value: 'emergencyContact', label: 'Emergency Contact' },
  { value: 'certificateType', label: 'Certificate Type' },
  { value: 'custom', label: 'Extra / Custom Field' },
];

export const HEADER_RULES: Array<{ field: MfmMappableField; patterns: RegExp[]; score: number }> = [
  {
    field: 'emergencyContact',
    patterns: [
      /^emergency[\s_-]*(contact|phone|number|no\.?|name|info)?$/i,
      /^next[\s_-]*of[\s_-]*kin(\s*(name|phone|contact|number))?$/i,
      /\bemergency\s*contact\b/i,
      /\bnext\s*of\s*kin\b/i,
    ],
    score: 0.96,
  },
  {
    field: 'allergies',
    patterns: [
      /^allerg(y|ies)(\s*(info|notes?|details?|requirements?))?$/i,
      /^food[\s_-]*allerg(y|ies)$/i,
      /\ballerg(y|ies)\b/i,
    ],
    score: 0.95,
  },
  {
    field: 'dietaryRequirements',
    patterns: [
      /^dietary(\s*(requirements?|restrictions?|needs?|preferences?|notes?|info))?$/i,
      /^meal[\s_-]*(preference|requirement|choice|option)s?$/i,
      /^food[\s_-]*(preference|requirement|restriction)s?$/i,
      /^diet(\s*type)?$/i,
      /\bdietary\b/i,
    ],
    score: 0.95,
  },
  {
    field: 'email',
    patterns: [
      /^e[\s_-]*mail(\s*(address|id))?$/i,
      /^electronic[\s_-]*mail$/i,
      /\be[\s-]*mail(\s*address)?\b/i,
    ],
    score: 0.98,
  },
  {
    field: 'phone',
    patterns: [
      /^phone(\s*(number|no\.?|num\.?))?$/i,
      /^mobile(\s*(number|no\.?|phone))?$/i,
      /^telephone(\s*(number|no\.?))?$/i,
      /^tel(\.|\s*(no\.?|number))?$/i,
      /^whatsapp(\s*(number|no\.?))?$/i,
      /^contact[\s_-]*(number|no\.?|phone)$/i,
      /^cell(\s*(phone|number|no\.?))?$/i,
      /^gsm(\s*(number|no\.?))?$/i,
    ],
    score: 0.95,
  },
  {
    field: 'firstName',
    patterns: [/^first[\s_-]*name$/i, /^given[\s_-]*name$/i, /^fname$/i, /^fore[\s_-]*name$/i],
    score: 0.96,
  },
  {
    field: 'middleName',
    patterns: [/^middle[\s_-]*name$/i, /^other[\s_-]*names?$/i, /^mname$/i],
    score: 0.94,
  },
  {
    field: 'lastName',
    patterns: [/^last[\s_-]*name$/i, /^sur[\s_-]*name$/i, /^family[\s_-]*name$/i, /^lname$/i],
    score: 0.96,
  },
  {
    field: 'fullName',
    patterns: [
      /^full[\s_-]*name$/i,
      /^name[\s_-]*of[\s_-]*(participant|attendee|student|delegate|guest|recipient)$/i,
      /^participant(\s*'?s?\s*full)?[\s_-]*name$/i,
      /^student(\s+full)?[\s_-]*name$/i,
      /^attendee(\s+full)?[\s_-]*name$/i,
      /^delegate(\s+full)?[\s_-]*name$/i,
      /^candidate(\s+full)?[\s_-]*name$/i,
      /^recipient(\s+full)?[\s_-]*name$/i,
      /^guest(\s+full)?[\s_-]*name$/i,
      /^full\s*names?$/i,
      /^names?$/i,
      /^participant$/i,
      /^attendee$/i,
      /^guest$/i,
    ],
    score: 0.96,
  },
  {
    field: 'registrationNumber',
    patterns: [
      /^reg(\.|istration)?[\s_-]*(no\.?|number|num\.?|id|code)?$/i,
      /^student[\s_-]*id(\s*(no\.?|number))?$/i,
      /^participant[\s_-]*id(\s*(no\.?|number))?$/i,
      /^attendee[\s_-]*id(\s*(no\.?|number))?$/i,
      /^matric(\s*(no\.?|number))?$/i,
      /^ref(\.|erence)?[\s_-]*(no\.?|number|id|code)?$/i,
      /^id[\s_-]*(no\.?|number|code)$/i,
      /^ticket[\s_-]*(no\.?|number|id|code)$/i,
      /^confirmation[\s_-]*(no\.?|number|id|code)$/i,
      /^reg\.?$/i,
    ],
    score: 0.94,
  },
  {
    field: 'gender',
    patterns: [/^gender$/i, /^sex$/i, /^m\s*\/\s*f$/i],
    score: 0.94,
  },
  {
    field: 'department',
    patterns: [/^department$/i, /^dept\.?$/i, /^unit$/i, /^faculty$/i, /^branch$/i, /^ministry[\s_-]*unit$/i],
    score: 0.92,
  },
  {
    field: 'organisation',
    patterns: [
      /^organi[sz]ation$/i,
      /^org\.?$/i,
      /^institution$/i,
      /^company$/i,
      /^church(\s*(branch|name|unit))?$/i,
      /^affiliation$/i,
      /^employer$/i,
      /^school$/i,
      /^agency$/i,
      /^group$/i,
    ],
    score: 0.9,
  },
  {
    field: 'position',
    patterns: [
      /^position$/i,
      /^designation$/i,
      /^role$/i,
      /^job[\s_-]*title$/i,
      /^rank$/i,
      /^occupation$/i,
    ],
    score: 0.89,
  },
  {
    field: 'state',
    patterns: [/^state$/i, /^province$/i, /^region$/i, /^lga$/i, /^city[\s_-]*\/[\s_-]*state$/i, /^city$/i],
    score: 0.86,
  },
  {
    field: 'country',
    patterns: [/^country$/i, /^nationality$/i, /^nation$/i],
    score: 0.9,
  },
  {
    field: 'trainingTitle',
    patterns: [
      /^training(\s+(programme|program|title|name))?$/i,
      /^programme(\s+(name|title))?$/i,
      /^program(\s+(name|title))?$/i,
      /^event(\s+(name|title))?$/i,
      /^course(\s+(name|title))?$/i,
      /^workshop(\s+(name|title))?$/i,
      /^cohort$/i,
      /^batch$/i,
    ],
    score: 0.9,
  },
  {
    field: 'certificateType',
    patterns: [/^cert(ificate)?[\s_-]*(type|category)$/i, /^category$/i],
    score: 0.88,
  },
];

const IGNORE_HEADER_PATTERNS = [
  /^s\s*\/\s*n$/i,
  /^sn$/i,
  /^s\.?n\.?$/i,
  /^#$/,
  /^no\.?$/i,
  /^index$/i,
  /^timestamp$/i,
  /^submitted\s*at$/i,
  /^date\s*submitted$/i,
];

export function makeParticipantId(prefix: string = 'mfm_ptc'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function cleanCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\s+/g, ' ').trim();
}

export function normalizeNameForCompare(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCertificateTypeValue(raw: string): MfmCertificateType | '' {
  const lower = String(raw || '').toLowerCase().trim();
  if (!lower) return '';
  if (lower.includes('attend')) return 'attendance';
  if (lower.includes('complet')) return 'completion';
  if (lower.includes('participat')) return 'attendance';
  return '';
}

function tokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeNameForCompare(a).split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(normalizeNameForCompare(b).split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : shared / union;
}

export interface SpreadsheetParseResult {
  sheetNames: string[];
  activeSheet: string;
  matrix: string[][];
}

export function parseSpreadsheetBytesToMatrix(
  bytes: Uint8Array | ArrayBuffer,
  preferredSheetName?: string
): SpreadsheetParseResult {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (arr.byteLength === 0) {
    throw new Error('The uploaded spreadsheet file is empty.');
  }
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(arr, { type: 'array', cellDates: true, raw: false });
  } catch (err: any) {
    throw new Error(
      `Unable to parse spreadsheet. Ensure the file is a valid, unencrypted .xlsx, .xls, or .csv file (${err?.message || 'parse error'}).`
    );
  }
  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  if (sheetNames.length === 0) {
    throw new Error('No worksheets found inside the uploaded spreadsheet.');
  }
  const activeSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames[0];
  const sheet = workbook.Sheets[activeSheet];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  const matrix = rawRows
    .map((row) => (Array.isArray(row) ? row.map(cleanCell) : [cleanCell(row)]))
    .filter((row) => row.some((c) => c.length > 0));

  if (matrix.length === 0) {
    throw new Error(`Worksheet "${activeSheet}" contains no readable rows.`);
  }
  return { sheetNames, activeSheet, matrix };
}

function guessFieldFromSamples(samples: string[]): { field: MfmMappableField; confidence: number } {
  const nonEmpty = samples.filter((s) => s.length > 0);
  if (nonEmpty.length === 0) return { field: 'ignore', confidence: 0 };

  const emailHits = nonEmpty.filter((s) => isValidMfmEmail(s)).length;
  if (emailHits / nonEmpty.length >= 0.6) return { field: 'email', confidence: 0.92 };

  const regHits = nonEmpty.filter((s) => isLikelyRegistrationNumber(s)).length;
  if (regHits / nonEmpty.length >= 0.6) return { field: 'registrationNumber', confidence: 0.86 };

  const phoneHits = nonEmpty.filter((s) => isValidMfmPhone(s)).length;
  if (phoneHits / nonEmpty.length >= 0.6) return { field: 'phone', confidence: 0.84 };

  const genderHits = nonEmpty.filter((s) => /^(male|female|m|f|other)$/i.test(s)).length;
  if (genderHits / nonEmpty.length >= 0.7) return { field: 'gender', confidence: 0.78 };

  const dietaryHits = nonEmpty.filter((s) => isLikelyDietaryOrAllergyText(s)).length;
  if (dietaryHits / nonEmpty.length >= 0.6) {
    const allergySpecific = nonEmpty.filter((s) => isSpecificallyAllergyText(s)).length;
    return {
      field: allergySpecific / nonEmpty.length >= 0.5 ? 'allergies' : 'dietaryRequirements',
      confidence: 0.74,
    };
  }

  const nameHits = nonEmpty.filter((s) => isLikelyPersonNameValue(s)).length;
  if (nameHits / nonEmpty.length >= 0.65) return { field: 'fullName', confidence: 0.68 };

  return { field: 'custom', confidence: 0.2 };
}

/**
 * Checks if row 0 looks like a header row rather than actual participant data.
 */
export function detectHeaderRowIndex(matrix: string[][]): number {
  if (!matrix.length) return -1;
  const maxCheck = Math.min(matrix.length, 8);
  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < maxCheck; i++) {
    const row = matrix[i];
    if (!row || row.length === 0) continue;
    let matches = 0;
    let dataValues = 0;
    let nonEmpty = 0;
    for (const rawCell of row) {
      const cell = cleanCell(rawCell);
      if (!cell) continue;
      nonEmpty += 1;
      if (isValidMfmEmail(cell) || isValidMfmPhone(cell) || isLikelyRegistrationNumber(cell)) {
        dataValues += 1;
        continue;
      }
      if (isLikelyDietaryOrAllergyText(cell) && !/\b(dietary|allerg(y|ies))\b/i.test(cell)) {
        dataValues += 1;
        continue;
      }
      if (
        IGNORE_HEADER_PATTERNS.some((rx) => rx.test(cell)) ||
        HEADER_RULES.some((r) => r.patterns.some((rx) => rx.test(cell)))
      ) {
        matches += 1;
      }
    }
    const score = matches * 2.5 - dataValues * 3;
    // Require either 2+ header matches, or 1 exact match in a single-column sheet
    const isViable = matches >= 2 || (matches === 1 && nonEmpty === 1 && dataValues === 0);
    if (isViable && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function detectColumnMappings(matrix: string[][]): {
  headerRowIndex: number;
  hasHeaderRow: boolean;
  mappings: MfmColumnMappingItem[];
  needsManualMapping: boolean;
} {
  if (matrix.length === 0) {
    return { headerRowIndex: -1, hasHeaderRow: false, mappings: [], needsManualMapping: true };
  }

  const headerRowIndex = detectHeaderRowIndex(matrix);
  const hasHeaderRow = headerRowIndex >= 0;
  const maxCols = matrix.reduce((acc, row) => Math.max(acc, row.length), 0);
  const dataStart = hasHeaderRow ? headerRowIndex + 1 : 0;
  const headerRow = hasHeaderRow ? matrix[headerRowIndex] : [];

  const mappings: MfmColumnMappingItem[] = [];
  const usedSingleFields = new Set<MfmMappableField>();

  for (let col = 0; col < maxCols; col++) {
    const header = hasHeaderRow ? cleanCell(headerRow[col] || `Column ${col + 1}`) : `Column ${col + 1}`;
    const sampleValues: string[] = [];
    for (let r = dataStart; r < matrix.length && sampleValues.length < 4; r++) {
      const val = cleanCell(matrix[r]?.[col]);
      if (val) sampleValues.push(val);
    }

    let mappedField: MfmMappableField = 'custom';
    let confidence = 0.2;

    if (hasHeaderRow && IGNORE_HEADER_PATTERNS.some((rx) => rx.test(header))) {
      mappedField = 'ignore';
      confidence = 0.99;
    } else if (hasHeaderRow) {
      for (const rule of HEADER_RULES) {
        if (rule.patterns.some((rx) => rx.test(header))) {
          if (!usedSingleFields.has(rule.field)) {
            mappedField = rule.field;
            confidence = rule.score;
            usedSingleFields.add(rule.field);
            break;
          }
        }
      }
    }

    if (mappedField === 'custom' && sampleValues.length > 0) {
      const guess = guessFieldFromSamples(sampleValues);
      if (guess.field !== 'custom' && !usedSingleFields.has(guess.field)) {
        mappedField = guess.field;
        confidence = guess.confidence;
        usedSingleFields.add(guess.field);
      } else if (!hasHeaderRow && col === 0 && !usedSingleFields.has('fullName')) {
        // Only assume column 0 is fullName if values actually look like person names
        const looksLikeNames = sampleValues.some((v) => isLikelyPersonNameValue(v));
        if (looksLikeNames) {
          mappedField = 'fullName';
          confidence = 0.5;
          usedSingleFields.add('fullName');
        }
      }
    }

    mappings.push({
      columnIndex: col,
      header,
      mappedField,
      confidence,
      sampleValues,
    });
  }

  const hasNameColumn = mappings.some(
    (m) => m.mappedField === 'fullName' || m.mappedField === 'firstName' || m.mappedField === 'lastName'
  );
  const lowConfidence = mappings.some(
    (m) => m.mappedField !== 'ignore' && m.mappedField !== 'custom' && m.confidence < 0.75
  );
  const needsManualMapping = !hasHeaderRow || !hasNameColumn || lowConfidence;

  return { headerRowIndex, hasHeaderRow, mappings, needsManualMapping };
}

export interface NormalizeParticipantDefaults {
  source: MfmParticipantImportSource;
  sourceFileName?: string;
  importBatchId?: string | null;
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
  createdBy?: string;
}

function mergeFieldNote(existing: string, incoming: string): string {
  const a = sanitizeCleanText(existing, 260);
  const b = sanitizeCleanText(incoming, 260);
  if (!a) return b;
  if (!b) return a;
  if (a.toLowerCase().includes(b.toLowerCase())) return a;
  if (b.toLowerCase().includes(a.toLowerCase())) return b;
  return `${a}; ${b}`.slice(0, 300);
}

export function normalizeExtractedParticipant(
  raw: Partial<MfmParticipantRecord> & { rawCertificateType?: string; strictEmailGuard?: boolean },
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord {
  const nowIso = new Date().toISOString();
  const customFields: Record<string, string> = {};
  if (raw.customFields && typeof raw.customFields === 'object') {
    for (const [k, v] of Object.entries(raw.customFields)) {
      const ck = sanitizeCleanText(k, 80);
      const cv = sanitizeCleanText(v, 300);
      if (ck && cv) customFields[ck] = cv;
    }
  }

  let firstName = sanitizeCleanText(raw.firstName || '', 100);
  let middleName = sanitizeCleanText(raw.middleName || '', 100);
  let lastName = sanitizeCleanText(raw.lastName || '', 100);
  let fullName = sanitizeCleanText(raw.fullName || '', 180);
  let emailRaw = String(raw.email || '').trim().toLowerCase();
  const rawPhoneInput = sanitizeCleanText(raw.phone || '', 60);
  let phone = isValidMfmPhone(rawPhoneInput) ? normalizeMfmPhone(rawPhoneInput) : rawPhoneInput;
  let registrationNumber = sanitizeCleanText(raw.registrationNumber || '', 80);
  let dietaryRequirements = sanitizeCleanText(
    raw.dietaryRequirements || customFields['Dietary Requirements'] || '',
    260
  );
  let allergies = sanitizeCleanText(raw.allergies || customFields['Allergies'] || '', 260);
  let emergencyContact = sanitizeCleanText(
    raw.emergencyContact || customFields['Emergency Contact'] || '',
    220
  );
  const gender = sanitizeCleanText(raw.gender || '', 30);
  const organisation = sanitizeCleanText(raw.organisation || '', 180);
  const department = sanitizeCleanText(raw.department || '', 160);
  const position = sanitizeCleanText(raw.position || '', 140);
  const state = sanitizeCleanText(raw.state || '', 100);
  const country = sanitizeCleanText(raw.country || '', 100);
  let trainingTitle = sanitizeCleanText(raw.trainingTitle || defaults.trainingTitle || '', 1500);

  const errors: string[] = [];
  const warnings: string[] = [];
  const fieldWarnings: Record<string, string> = { ...(raw.fieldWarnings || {}) };

  // ------------------------------------------------------------------
  // Semantic Cross-Field Guards (never pollute Email / Phone / Name!)
  // ------------------------------------------------------------------
  const strictGuard = raw.strictEmailGuard !== false;

  // Guard 1: Strict Email field guard
  if (emailRaw && !isValidMfmEmail(emailRaw)) {
    const embeddedEmail = extractStrictEmailFromText(emailRaw);
    if (embeddedEmail) {
      emailRaw = embeddedEmail;
    } else if (strictGuard) {
      const displaced = String(raw.email || '').trim();
      if (isLikelyDietaryOrAllergyText(displaced)) {
        if (isSpecificallyAllergyText(displaced)) {
          allergies = mergeFieldNote(allergies, displaced);
        } else {
          dietaryRequirements = mergeFieldNote(dietaryRequirements, displaced);
        }
        warnings.push(`Moved dietary/allergy text ("${displaced}") out of Email field.`);
      } else if (isValidMfmPhone(displaced) && !phone) {
        phone = normalizeMfmPhone(displaced);
        warnings.push(`Moved phone number ("${displaced}") out of Email field.`);
      } else if (isLikelyRegistrationNumber(displaced) && !registrationNumber) {
        registrationNumber = displaced;
        warnings.push(`Moved registration number ("${displaced}") out of Email field.`);
      } else if (displaced) {
        customFields['Unmapped Note'] = mergeFieldNote(customFields['Unmapped Note'] || '', displaced);
        warnings.push(`Ignored non-email value ("${displaced}") in Email field — saved to notes.`);
        fieldWarnings.email = 'Non-email text was removed from Email and kept in Notes.';
      }
      emailRaw = '';
    }
  }

  // Guard 2: Registration Number vs Phone Number separation (including clean swap!)
  if (
    phone &&
    registrationNumber &&
    isLikelyRegistrationNumber(phone) &&
    isValidMfmPhone(registrationNumber)
  ) {
    const realPhone = normalizeMfmPhone(registrationNumber);
    const realReg = phone;
    phone = realPhone;
    registrationNumber = realReg;
    warnings.push('Corrected swapped Phone and Registration Number values.');
  }

  if (registrationNumber && isValidMfmPhone(registrationNumber)) {
    const movedPhone = normalizeMfmPhone(registrationNumber);
    if (!phone) {
      phone = movedPhone;
      warnings.push(`Moved phone number ("${movedPhone}") from Registration Number to Phone.`);
      registrationNumber = '';
    } else {
      fieldWarnings.registrationNumber = 'Value looks like a phone number — please verify.';
      warnings.push(`Registration number "${registrationNumber}" looks like a phone number.`);
    }
  }

  if (phone && !isValidMfmPhone(phone)) {
    const embeddedPhone = extractStrictPhoneFromText(phone);
    if (embeddedPhone) {
      phone = embeddedPhone;
    } else if (isLikelyRegistrationNumber(phone)) {
      const movedReg = phone;
      if (!registrationNumber) {
        registrationNumber = movedReg;
        warnings.push(`Moved registration number ("${movedReg}") from Phone to Registration Number.`);
        phone = '';
      } else {
        fieldWarnings.phone = 'Value looks like a registration number — please verify.';
      }
    } else if (isLikelyDietaryOrAllergyText(phone)) {
      if (isSpecificallyAllergyText(phone)) allergies = mergeFieldNote(allergies, phone);
      else dietaryRequirements = mergeFieldNote(dietaryRequirements, phone);
      phone = '';
    } else if (strictGuard) {
      customFields['Unmapped Phone Note'] = mergeFieldNote(customFields['Unmapped Phone Note'] || '', phone);
      fieldWarnings.phone = `Unrecognized phone format ("${phone}") — moved to Notes.`;
      warnings.push(`Phone value "${phone}" did not match a valid phone format.`);
      phone = '';
    }
  }

  // Guard 3: Assemble Full Name from parts if missing, and reject non-name junk
  if (!fullName && (firstName || middleName || lastName)) {
    fullName = [firstName, middleName, lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  if (fullName) {
    if (isValidMfmEmail(fullName)) {
      if (!emailRaw) emailRaw = fullName.toLowerCase();
      fullName = '';
      fieldWarnings.fullName = 'Email address was found in Name column — please verify Full Name.';
    } else if (isValidMfmPhone(fullName)) {
      if (!phone) phone = normalizeMfmPhone(fullName);
      fullName = '';
      fieldWarnings.fullName = 'Phone number was found in Name column — please verify Full Name.';
    } else if (isLikelyRegistrationNumber(fullName)) {
      if (!registrationNumber) registrationNumber = fullName;
      fullName = '';
      fieldWarnings.fullName = 'Registration number was found in Name column — please verify Full Name.';
    } else if (isLikelyDietaryOrAllergyText(fullName)) {
      if (isSpecificallyAllergyText(fullName)) allergies = mergeFieldNote(allergies, fullName);
      else dietaryRequirements = mergeFieldNote(dietaryRequirements, fullName);
      fullName = '';
      fieldWarnings.fullName = 'Dietary/allergy note was found in Name column — please verify Full Name.';
    } else if (!isLikelyPersonNameValue(fullName) && /\b(dinner\s*party|conference|workshop|bootcamp|seminar|summit|ministry|ministries|headquarters|department|attendance|register)\b/i.test(fullName)) {
      if (!trainingTitle) trainingTitle = fullName;
      else customFields['Unmapped Title'] = mergeFieldNote(customFields['Unmapped Title'] || '', fullName);
      fullName = '';
      fieldWarnings.fullName = 'Programme/event text was found instead of a person name.';
    }
  }

  // Split fullName into firstName / lastName if those are completely empty and name looks clean
  if (fullName && !firstName && !lastName && isLikelyPersonNameValue(fullName)) {
    if (fullName.includes(',')) {
      const [ln, rest] = fullName.split(',').map((p) => p.trim());
      const restParts = (rest || '').split(/\s+/).filter(Boolean);
      lastName = ln || '';
      firstName = restParts[0] || '';
      if (restParts.length > 1) middleName = restParts.slice(1).join(' ');
    } else {
      const parts = fullName.split(/\s+/).filter(Boolean);
      if (parts.length === 2) {
        firstName = parts[0];
        lastName = parts[1];
      } else if (parts.length >= 3) {
        firstName = parts[0];
        middleName = parts.slice(1, -1).join(' ');
        lastName = parts[parts.length - 1];
      }
    }
  }

  // Mirror structured dietary/allergy/emergency fields into customFields for D1/Firestore & exports
  if (dietaryRequirements) customFields['Dietary Requirements'] = dietaryRequirements;
  if (allergies) customFields['Allergies'] = allergies;
  if (emergencyContact) customFields['Emergency Contact'] = emergencyContact;

  const resolvedType: MfmCertificateType | '' =
    raw.certificateType === 'attendance' || raw.certificateType === 'completion'
      ? raw.certificateType
      : normalizeCertificateTypeValue(raw.rawCertificateType || '') || defaults.certificateType || '';

  if (!fullName || fullName.length < 2) {
    errors.push('Participant full name is missing.');
    if (!fieldWarnings.fullName) fieldWarnings.fullName = 'Full name is required for certificate generation.';
  } else if (!isLikelyPersonNameValue(fullName) && !/^[A-Za-z][A-Za-z'.\s-]{1,70}$/.test(fullName)) {
    warnings.push(`Please verify participant name "${fullName}".`);
    if (!fieldWarnings.fullName) fieldWarnings.fullName = 'Unusual characters in name — review manually.';
  }

  if (emailRaw && !isValidMfmEmail(emailRaw)) {
    errors.push(`Invalid email format: "${emailRaw}".`);
    fieldWarnings.email = 'Invalid email address format.';
  }
  if (!emailRaw) {
    warnings.push('No email address found (optional — required only if emailing certificate).');
  }
  if (raw.confidenceScore !== undefined && raw.confidenceScore < 0.75) {
    warnings.push('Low extraction confidence — please double-check spelling against source.');
  }

  let status: MfmParticipantStatus = 'extracted';
  if (errors.length > 0) status = 'invalid';
  else if (warnings.length > 0 || Object.keys(fieldWarnings).length > 0) status = 'needs_review';

  return {
    id: raw.id && String(raw.id).trim() ? String(raw.id).trim() : makeParticipantId('mfm_ptc'),
    fullName,
    firstName,
    middleName,
    lastName,
    email: emailRaw,
    phone,
    gender,
    organisation,
    department,
    position,
    state,
    country,
    registrationNumber,
    dietaryRequirements: dietaryRequirements || undefined,
    allergies: allergies || undefined,
    emergencyContact: emergencyContact || undefined,
    trainingId: raw.trainingId ?? defaults.trainingId ?? null,
    trainingTitle,
    certificateType: resolvedType,
    customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
    source: raw.source || defaults.source,
    sourceFileName: raw.sourceFileName || defaults.sourceFileName || '',
    importBatchId: raw.importBatchId ?? defaults.importBatchId ?? null,
    formsSubmissionId: raw.formsSubmissionId ?? null,
    formsSlug: raw.formsSlug ?? null,
    status: raw.status === 'approved' || raw.status === 'certified' ? raw.status : status,
    confidenceScore: raw.confidenceScore,
    extractionWarnings: warnings,
    extractionErrors: errors,
    fieldWarnings: Object.keys(fieldWarnings).length > 0 ? fieldWarnings : undefined,
    duplicateType: 'none',
    duplicateMatchedId: null,
    duplicateMatchedLabel: null,
    duplicateAction: undefined,
    certificateId: raw.certificateId ?? null,
    certificateNumber: raw.certificateNumber ?? null,
    createdBy: raw.createdBy || defaults.createdBy || 'admin',
    updatedBy: raw.updatedBy || defaults.createdBy || 'admin',
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
  };
}

function isRepeatedHeaderOrFooterRow(row: string[], headerRow?: string[]): boolean {
  const cells = row.map(cleanCell).filter(Boolean);
  if (cells.length === 0) return true;
  const joined = cells.join(' ').trim();
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(joined)) return true;
  if (/^total\s*(participants|attendees|records|count)?\s*[:\-]?\s*\d*$/i.test(joined)) return true;
  if (/^[-=_*#~\s]{3,}$/.test(joined)) return true;
  if (headerRow && headerRow.length >= 2) {
    const normH = headerRow.map((h) => cleanCell(h).toLowerCase()).filter(Boolean);
    const matches = cells.filter((c) => normH.includes(c.toLowerCase())).length;
    if (matches >= 2 && matches / cells.length >= 0.6) return true;
  }
  return false;
}

export function extractParticipantsFromMatrix(
  matrix: string[][],
  mappings: MfmColumnMappingItem[],
  headerRowIndex: number,
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord[] {
  const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;
  const headerRow = headerRowIndex >= 0 ? matrix[headerRowIndex] : undefined;
  const results: MfmParticipantRecord[] = [];

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.every((c) => !cleanCell(c))) continue;
    if (isRepeatedHeaderOrFooterRow(row, headerRow)) continue;

    const draft: Partial<MfmParticipantRecord> & { rawCertificateType?: string; strictEmailGuard?: boolean } = {
      customFields: {},
      strictEmailGuard: true,
    };
    let hasAnyMappedValue = false;

    for (const m of mappings) {
      if (m.mappedField === 'ignore') continue;
      const val = cleanCell(row[m.columnIndex]);
      if (!val) continue;
      hasAnyMappedValue = true;

      switch (m.mappedField) {
        case 'fullName':
          draft.fullName = draft.fullName ? `${draft.fullName} ${val}`.trim() : val;
          break;
        case 'firstName':
          draft.firstName = val;
          break;
        case 'middleName':
          draft.middleName = val;
          break;
        case 'lastName':
          draft.lastName = val;
          break;
        case 'email':
          draft.email = val;
          break;
        case 'phone':
          draft.phone = val;
          break;
        case 'gender':
          draft.gender = val;
          break;
        case 'organisation':
          draft.organisation = val;
          break;
        case 'department':
          draft.department = val;
          break;
        case 'position':
          draft.position = val;
          break;
        case 'state':
          draft.state = val;
          break;
        case 'country':
          draft.country = val;
          break;
        case 'registrationNumber':
          draft.registrationNumber = val;
          break;
        case 'dietaryRequirements':
          draft.dietaryRequirements = mergeFieldNote(draft.dietaryRequirements || '', val);
          break;
        case 'allergies':
          draft.allergies = mergeFieldNote(draft.allergies || '', val);
          break;
        case 'emergencyContact':
          draft.emergencyContact = mergeFieldNote(draft.emergencyContact || '', val);
          break;
        case 'trainingTitle':
          draft.trainingTitle = val;
          break;
        case 'certificateType':
          draft.rawCertificateType = val;
          break;
        case 'custom': {
          const headerKey = m.header || `Field ${m.columnIndex + 1}`;
          draft.customFields![headerKey] = val;
          break;
        }
      }
    }

    if (!hasAnyMappedValue) continue;
    const normalized = normalizeExtractedParticipant(draft, defaults);
    // Drop pure noise rows that have no name, no valid email, no phone, and no reg number
    if (
      !normalized.fullName &&
      !normalized.email &&
      !normalized.phone &&
      !normalized.registrationNumber
    ) {
      continue;
    }
    results.push(normalized);
  }

  return results;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, n) => String.fromCharCode(parseInt(n, 16)));
}

function extractXmlText(xmlFragment: string): string {
  const withBreaks = xmlFragment
    .replace(/<w:tab\b[^>]*\/>/gi, '\t')
    .replace(/<w:br\b[^>]*\/>/gi, ' ')
    .replace(/<\/w:p>/gi, '\n');
  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

function parseKeyValueParagraphs(
  lines: string[],
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord[] {
  const records: MfmParticipantRecord[] = [];
  let current: Partial<MfmParticipantRecord> & { customFields: Record<string, string> } = {
    customFields: {},
  };
  let hasField = false;

  const flush = () => {
    if (hasField && (current.fullName || current.firstName || current.email)) {
      records.push(normalizeExtractedParticipant(current, defaults));
    }
    current = { customFields: {} };
    hasField = false;
  };

  for (const line of lines) {
    const match = line.match(/^([A-Za-z][A-Za-z0-9\s/()._-]{1,36}):\s*(.+)$/);
    if (!match) {
      if (hasField) flush();
      continue;
    }
    const key = match[1].trim();
    const val = match[2].trim();
    if (!val) continue;

    let matched = false;
    for (const rule of HEADER_RULES) {
      if (rule.patterns.some((rx) => rx.test(key))) {
        if (
          (rule.field === 'fullName' && current.fullName) ||
          (rule.field === 'email' && current.email)
        ) {
          flush();
        }
        (current as any)[rule.field] = val;
        hasField = true;
        matched = true;
        break;
      }
    }
    if (!matched && hasField) {
      current.customFields[key] = val;
    }
  }
  flush();
  return records;
}

function parseDelimitedTextLine(
  line: string,
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord | null {
  const clean = line.replace(/^\d+[.)]\s*/, '').replace(/^[-•*]\s*/, '').trim();
  if (!clean || clean.length < 3) return null;

  // Delimited format: Name | Email | Phone | Reg No | Dept
  if (clean.includes('|') || clean.includes('\t') || clean.includes(';')) {
    const sep = clean.includes('|') ? '|' : clean.includes('\t') ? '\t' : ';';
    const parts = clean.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const draft: Partial<MfmParticipantRecord> = {};
      for (const p of parts) {
        if (/^\d{1,4}$/.test(p)) continue;
        if (!draft.email && isValidMfmEmail(p)) draft.email = p.toLowerCase();
        else if (!draft.registrationNumber && isLikelyRegistrationNumber(p)) draft.registrationNumber = p;
        else if (!draft.phone && isValidMfmPhone(p)) draft.phone = normalizeMfmPhone(p);
        else if (isLikelyDietaryOrAllergyText(p)) {
          if (isSpecificallyAllergyText(p)) draft.allergies = mergeFieldNote(draft.allergies || '', p);
          else draft.dietaryRequirements = mergeFieldNote(draft.dietaryRequirements || '', p);
        } else if (!draft.gender && /^(male|female|m|f)$/i.test(p)) draft.gender = p;
        else if (!draft.fullName && isLikelyPersonNameValue(p)) draft.fullName = p;
        else if (!draft.department) draft.department = p;
        else if (!draft.organisation) draft.organisation = p;
      }
      if (draft.fullName || draft.email || draft.registrationNumber) {
        return normalizeExtractedParticipant(draft, defaults);
      }
    }
  }

  // Inline email in line: e.g. "Jane Doe <jane@example.com>" or "Jane Doe jane@example.com"
  const email = extractStrictEmailFromText(clean);
  if (email) {
    const phone = extractStrictPhoneFromText(clean);
    const namePart = clean
      .replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
      .replace(phone ? phone : '', '')
      .replace(/[<>(),\-–|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return normalizeExtractedParticipant(
      {
        fullName: namePart,
        email,
        phone,
      },
      defaults
    );
  }

  return null;
}

export interface DocxExtractionResult {
  participants: MfmParticipantRecord[];
  tablesFound: number;
  paragraphsFound: number;
  rawTextPreview: string;
  usedTableExtraction: boolean;
}

/**
 * Extracts structured participant records directly from a Word (.docx) file using JSZip.
 * Reads both OOXML tables (<w:tbl>) and body paragraphs (<w:p>).
 */
export async function extractFromDocxBytes(
  bytes: Uint8Array | ArrayBuffer,
  defaults: NormalizeParticipantDefaults
): Promise<DocxExtractionResult> {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(arr);
  } catch (err: any) {
    throw new Error(
      `Invalid or encrypted Word (.docx) file (${err?.message || 'unable to read ZIP container'}).`
    );
  }

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('The uploaded .docx file does not contain readable document content (missing word/document.xml).');
  }

  const xml = await docFile.async('text');
  const participants: MfmParticipantRecord[] = [];

  // 1. Parse all OOXML tables
  const tableMatches = xml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>/gi) || [];
  let usedTableExtraction = false;
  for (const tblXml of tableMatches) {
    const rowMatches = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/gi) || [];
    const matrix: string[][] = [];
    for (const rowXml of rowMatches) {
      const cellMatches = rowXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/gi) || [];
      const rowValues = cellMatches.map((tc) => extractXmlText(tc));
      if (rowValues.some((v) => v.length > 0)) matrix.push(rowValues);
    }
    if (matrix.length >= 2) {
      const detected = detectColumnMappings(matrix);
      const extracted = extractParticipantsFromMatrix(
        matrix,
        detected.mappings,
        detected.headerRowIndex,
        defaults
      );
      if (extracted.length > 0) {
        participants.push(...extracted);
        usedTableExtraction = true;
      }
    }
  }

  // 2. Extract paragraphs outside tables for text/list/key-value parsing
  const xmlWithoutTables = xml.replace(/<w:tbl\b[\s\S]*?<\/w:tbl>/gi, '');
  const pMatches = xmlWithoutTables.match(/<w:p\b[\s\S]*?<\/w:p>/gi) || [];
  const paragraphs = pMatches.map((p) => extractXmlText(p)).filter(Boolean);

  if (participants.length === 0 && paragraphs.length > 0) {
    const kvRecords = parseKeyValueParagraphs(paragraphs, defaults);
    if (kvRecords.length > 0) {
      participants.push(...kvRecords);
    } else {
      for (const p of paragraphs) {
        const parsed = parseDelimitedTextLine(p, defaults);
        if (parsed) participants.push(parsed);
      }
    }
  }

  const allText = [
    ...paragraphs,
    ...tableMatches.map((t) => extractXmlText(t)),
  ]
    .join('\n')
    .trim();

  return {
    participants,
    tablesFound: tableMatches.length,
    paragraphsFound: paragraphs.length,
    rawTextPreview: allText.slice(0, 12000),
    usedTableExtraction,
  };
}

/**
 * Smart duplicate detection comparing incoming rows against:
 *  - other rows in the same import batch
 *  - existing registered participants in the database
 *  - existing active certificates
 * Never deletes similar-name records automatically — flags them for manual review.
 */
export function detectParticipantDuplicates(
  incoming: MfmParticipantRecord[],
  existingParticipants: MfmParticipantRecord[] = [],
  existingCertificates: MfmCertificateRecord[] = []
): MfmParticipantRecord[] {
  const emailToExisting = new Map<string, MfmParticipantRecord>();
  const regToExisting = new Map<string, MfmParticipantRecord>();
  const nameProgToExisting = new Map<string, MfmParticipantRecord>();

  for (const ex of existingParticipants) {
    const em = (ex.email || '').trim().toLowerCase();
    const reg = (ex.registrationNumber || '').trim().toUpperCase();
    const np = `${normalizeNameForCompare(ex.fullName)}|${normalizeNameForCompare(ex.trainingTitle)}`;
    if (em) emailToExisting.set(em, ex);
    if (reg) regToExisting.set(reg, ex);
    if (normalizeNameForCompare(ex.fullName)) nameProgToExisting.set(np, ex);
  }

  const certByEmailProg = new Map<string, MfmCertificateRecord>();
  for (const cert of existingCertificates) {
    if (cert.status !== 'valid') continue;
    const key = `${(cert.studentEmail || '').trim().toLowerCase()}|${normalizeNameForCompare(cert.trainingTitle)}`;
    certByEmailProg.set(key, cert);
  }

  const seenEmailsInBatch = new Set<string>();
  const seenRegsInBatch = new Set<string>();
  const seenNameProgInBatch = new Set<string>();

  return incoming.map((row) => {
    const warnings = [...(row.extractionWarnings || [])].filter(
      (w) => !w.startsWith('Duplicate detected:') && !w.startsWith('Possible similar name:')
    );
    const email = (row.email || '').trim().toLowerCase();
    const reg = (row.registrationNumber || '').trim().toUpperCase();
    const normName = normalizeNameForCompare(row.fullName);
    const normProg = normalizeNameForCompare(row.trainingTitle);
    const nameProgKey = `${normName}|${normProg}`;

    let duplicateType: MfmParticipantDuplicateType = 'none';
    let duplicateMatchedId: string | null = null;
    let duplicateMatchedLabel: string | null = null;

    if (reg && regToExisting.has(reg)) {
      const m = regToExisting.get(reg)!;
      duplicateType = 'reg_number';
      duplicateMatchedId = m.id;
      duplicateMatchedLabel = `Existing reg no. (${m.fullName})`;
    } else if (email && emailToExisting.has(email)) {
      const m = emailToExisting.get(email)!;
      duplicateType = 'exact_email';
      duplicateMatchedId = m.id;
      duplicateMatchedLabel = `Registered participant (${m.fullName})`;
    } else if (email && certByEmailProg.has(`${email}|${normProg}`)) {
      const c = certByEmailProg.get(`${email}|${normProg}`)!;
      duplicateType = 'exact_email';
      duplicateMatchedId = c.id;
      duplicateMatchedLabel = `Issued cert ${c.certificateNumber}`;
    } else if (normName && normProg && nameProgToExisting.has(nameProgKey)) {
      const m = nameProgToExisting.get(nameProgKey)!;
      duplicateType = 'name_and_programme';
      duplicateMatchedId = m.id;
      duplicateMatchedLabel = `Same name & programme (${m.fullName})`;
    } else if (reg && seenRegsInBatch.has(reg)) {
      duplicateType = 'reg_number';
      duplicateMatchedLabel = 'Duplicate registration number in this batch';
    } else if (email && seenEmailsInBatch.has(email)) {
      duplicateType = 'exact_email';
      duplicateMatchedLabel = 'Duplicate email in this batch';
    } else if (normName && normProg && seenNameProgInBatch.has(nameProgKey)) {
      duplicateType = 'name_and_programme';
      duplicateMatchedLabel = 'Same name & programme in this batch';
    } else if (normName.length >= 5) {
      // Soft similar-name check (never auto-deletes)
      for (const ex of existingParticipants) {
        if (normProg && normalizeNameForCompare(ex.trainingTitle) !== normProg) continue;
        const sim = tokenSimilarity(row.fullName, ex.fullName);
        if (sim >= 0.7 && normalizeNameForCompare(ex.fullName) !== normName) {
          duplicateType = 'similar_name';
          duplicateMatchedId = ex.id;
          duplicateMatchedLabel = `Similar name to "${ex.fullName}" (review manually)`;
          break;
        }
      }
    }

    if (email) seenEmailsInBatch.add(email);
    if (reg) seenRegsInBatch.add(reg);
    if (normName && normProg) seenNameProgInBatch.add(nameProgKey);

    if (duplicateType === 'similar_name') {
      warnings.push(`Possible similar name: ${duplicateMatchedLabel}`);
    } else if (duplicateType !== 'none') {
      warnings.push(`Duplicate detected: ${duplicateMatchedLabel}`);
    }

    let status = row.status;
    if ((row.extractionErrors || []).length > 0) {
      status = 'invalid';
    } else if (duplicateType !== 'none' || warnings.length > 0) {
      status = row.status === 'certified' ? 'certified' : 'needs_review';
    } else if (row.status !== 'approved' && row.status !== 'certified') {
      status = 'extracted';
    }

    return {
      ...row,
      duplicateType,
      duplicateMatchedId,
      duplicateMatchedLabel,
      duplicateAction:
        row.duplicateAction ||
        (duplicateType === 'none'
          ? undefined
          : duplicateType === 'similar_name'
          ? 'keep_review'
          : 'skip'),
      extractionWarnings: warnings,
      status,
    };
  });
}

export function computeExtractionSummary(rows: MfmParticipantRecord[]): MfmExtractionSummary {
  let successfullyExtracted = 0;
  let duplicateRecords = 0;
  let requiringReview = 0;
  let invalidIncomplete = 0;
  let approvedCount = 0;

  for (const r of rows) {
    if (r.status === 'invalid' || (r.extractionErrors && r.extractionErrors.length > 0)) {
      invalidIncomplete += 1;
      continue;
    }
    if (r.duplicateType && r.duplicateType !== 'none') {
      duplicateRecords += 1;
    }
    if (r.status === 'needs_review') {
      requiringReview += 1;
    } else {
      successfullyExtracted += 1;
    }
    if (r.status === 'approved' || r.status === 'certified') {
      approvedCount += 1;
    }
  }

  return {
    totalDetected: rows.length,
    successfullyExtracted,
    duplicateRecords,
    requiringReview,
    invalidIncomplete,
    approvedCount,
  };
}

export function revalidateParticipantRow(row: MfmParticipantRecord): MfmParticipantRecord {
  const errors: string[] = [];
  const fieldWarnings: Record<string, string> = {};
  const warnings: string[] = (row.extractionWarnings || []).filter(
    (w) =>
      !w.startsWith('No email address found') &&
      !w.startsWith('Low extraction confidence')
  );

  const cleanName = sanitizeCleanText(row.fullName, 180);
  const cleanEmail = String(row.email || '').trim().toLowerCase();
  const rawPhoneVal = sanitizeCleanText(row.phone || '', 60);
  const cleanPhone = isValidMfmPhone(rawPhoneVal) ? normalizeMfmPhone(rawPhoneVal) : rawPhoneVal;
  const cleanReg = sanitizeCleanText(row.registrationNumber || '', 80);

  if (!cleanName || cleanName.length < 2) {
    errors.push('Participant full name is missing.');
    fieldWarnings.fullName = 'Full name is required for certificate generation.';
  }
  if (cleanEmail && !isValidMfmEmail(cleanEmail)) {
    errors.push(`Invalid email format: "${cleanEmail}".`);
    fieldWarnings.email = 'Enter a valid email address or leave blank.';
  }
  if (!cleanEmail) {
    warnings.push('No email address found (optional — required only if emailing certificate).');
  }
  if (cleanPhone && isLikelyRegistrationNumber(cleanPhone)) {
    warnings.push(`Phone "${cleanPhone}" looks like a registration number.`);
    fieldWarnings.phone = 'Value resembles a registration number.';
  } else if (cleanPhone && !isValidMfmPhone(cleanPhone)) {
    warnings.push(`Please verify phone format "${cleanPhone}".`);
    fieldWarnings.phone = 'Unusual phone number format.';
  }
  if (cleanReg && isValidMfmPhone(cleanReg)) {
    warnings.push(`Registration number "${cleanReg}" looks like a phone number.`);
    fieldWarnings.registrationNumber = 'Value resembles a phone number.';
  }

  // Keep customFields synchronized with structured dietary/allergy/emergency fields
  const customFields: Record<string, string> = { ...(row.customFields || {}) };
  if (row.dietaryRequirements !== undefined) {
    const val = sanitizeCleanText(row.dietaryRequirements, 260);
    if (val) customFields['Dietary Requirements'] = val;
    else delete customFields['Dietary Requirements'];
  }
  if (row.allergies !== undefined) {
    const val = sanitizeCleanText(row.allergies, 260);
    if (val) customFields['Allergies'] = val;
    else delete customFields['Allergies'];
  }
  if (row.emergencyContact !== undefined) {
    const val = sanitizeCleanText(row.emergencyContact, 220);
    if (val) customFields['Emergency Contact'] = val;
    else delete customFields['Emergency Contact'];
  }

  let status: MfmParticipantStatus = row.status;
  if (errors.length > 0) status = 'invalid';
  else if (warnings.length > 0 || Object.keys(fieldWarnings).length > 0 || (row.duplicateType && row.duplicateType !== 'none')) {
    status = row.status === 'certified' ? 'certified' : 'needs_review';
  } else if (row.status === 'invalid' || row.status === 'needs_review') {
    status = 'extracted';
  }

  return {
    ...row,
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    registrationNumber: cleanReg,
    customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
    extractionErrors: errors,
    extractionWarnings: warnings,
    fieldWarnings: Object.keys(fieldWarnings).length > 0 ? fieldWarnings : undefined,
    status,
    updatedAt: new Date().toISOString(),
  };
}

export function hydrateMfmParticipantFromRow(row: any): MfmParticipantRecord {
  let customFields: Record<string, string> | undefined;
  try {
    const parsed =
      typeof row?.customFields === 'object' && row?.customFields
        ? row.customFields
        : typeof row?.custom_fields_json === 'string' && row.custom_fields_json
        ? JSON.parse(row.custom_fields_json)
        : undefined;
    if (parsed && Object.keys(parsed).length > 0) customFields = parsed;
  } catch {}

  const parseArr = (val: any): string[] => {
    if (Array.isArray(val)) return val.map(String);
    if (typeof val === 'string' && val) {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {}
    }
    return [];
  };

  return {
    id: String(row?.id || ''),
    fullName: String(row?.fullName ?? row?.full_name ?? ''),
    firstName: String(row?.firstName ?? row?.first_name ?? ''),
    middleName: String(row?.middleName ?? row?.middle_name ?? ''),
    lastName: String(row?.lastName ?? row?.last_name ?? ''),
    email: String(row?.email ?? '').toLowerCase(),
    phone: String(row?.phone ?? ''),
    gender: String(row?.gender ?? ''),
    organisation: String(row?.organisation ?? ''),
    department: String(row?.department ?? ''),
    position: String(row?.position ?? ''),
    state: String(row?.state ?? ''),
    country: String(row?.country ?? ''),
    registrationNumber: String(row?.registrationNumber ?? row?.registration_number ?? ''),
    dietaryRequirements: String(row?.dietaryRequirements ?? customFields?.['Dietary Requirements'] ?? '') || undefined,
    allergies: String(row?.allergies ?? customFields?.['Allergies'] ?? '') || undefined,
    emergencyContact: String(row?.emergencyContact ?? customFields?.['Emergency Contact'] ?? '') || undefined,
    trainingId: row?.trainingId ?? row?.training_id ?? null,
    trainingTitle: String(row?.trainingTitle ?? row?.training_title ?? ''),
    certificateType: (row?.certificateType ?? row?.certificate_type ?? '') as MfmCertificateType | '',
    customFields,
    source: (row?.source || 'manual') as MfmParticipantImportSource,
    sourceFileName: String(row?.sourceFileName ?? row?.source_file_name ?? ''),
    importBatchId: row?.importBatchId ?? row?.import_batch_id ?? null,
    formsSubmissionId: row?.formsSubmissionId ?? row?.forms_submission_id ?? null,
    formsSlug: row?.formsSlug ?? row?.forms_slug ?? null,
    status: (row?.status || 'approved') as MfmParticipantStatus,
    confidenceScore:
      row?.confidenceScore !== undefined
        ? Number(row.confidenceScore)
        : row?.confidence_score !== undefined
        ? Number(row.confidence_score)
        : undefined,
    extractionWarnings: parseArr(row?.extractionWarnings ?? row?.extraction_warnings_json),
    extractionErrors: parseArr(row?.extractionErrors ?? row?.extraction_errors_json),
    duplicateType: (row?.duplicateType || 'none') as MfmParticipantDuplicateType,
    duplicateMatchedId: row?.duplicateMatchedId ?? null,
    duplicateMatchedLabel: row?.duplicateMatchedLabel ?? null,
    duplicateAction: row?.duplicateAction,
    certificateId: row?.certificateId ?? row?.certificate_id ?? null,
    certificateNumber: row?.certificateNumber ?? row?.certificate_number ?? null,
    createdBy: String(row?.createdBy ?? row?.created_by ?? ''),
    updatedBy: String(row?.updatedBy ?? row?.updated_by ?? ''),
    createdAt: String(row?.createdAt ?? row?.created_at ?? new Date().toISOString()),
    updatedAt: String(row?.updatedAt ?? row?.updated_at ?? new Date().toISOString()),
  };
}

export function hydrateMfmImportBatchFromRow(row: any): MfmParticipantImportBatch {
  return {
    id: String(row?.id || ''),
    source: (row?.source || 'manual') as MfmParticipantImportSource,
    sourceFileName: String(row?.sourceFileName ?? row?.source_file_name ?? ''),
    sourceFileMime: String(row?.sourceFileMime ?? row?.source_file_mime ?? ''),
    sourceFileSize: Number(row?.sourceFileSize ?? row?.source_file_size ?? 0),
    privateStorageKey: row?.privateStorageKey ?? row?.private_storage_key ?? null,
    formsSlug: row?.formsSlug ?? row?.forms_slug ?? null,
    formsTitle: row?.formsTitle ?? row?.forms_title ?? null,
    trainingId: row?.trainingId ?? row?.training_id ?? null,
    trainingTitle: String(row?.trainingTitle ?? row?.training_title ?? ''),
    totalDetected: Number(row?.totalDetected ?? row?.total_detected ?? 0),
    extractedCount: Number(row?.extractedCount ?? row?.extracted_count ?? 0),
    savedCount: Number(row?.savedCount ?? row?.saved_count ?? 0),
    updatedCount: Number(row?.updatedCount ?? row?.updated_count ?? 0),
    skippedDuplicateCount: Number(row?.skippedDuplicateCount ?? row?.skipped_duplicate_count ?? 0),
    reviewCount: Number(row?.reviewCount ?? row?.review_count ?? 0),
    invalidCount: Number(row?.invalidCount ?? row?.invalid_count ?? 0),
    status: (row?.status || 'completed') as MfmParticipantImportBatch['status'],
    errorMessage: String(row?.errorMessage ?? row?.error_message ?? ''),
    notes: String(row?.notes ?? ''),
    createdBy: String(row?.createdBy ?? row?.created_by ?? ''),
    createdAt: String(row?.createdAt ?? row?.created_at ?? new Date().toISOString()),
    updatedAt: String(row?.updatedAt ?? row?.updated_at ?? new Date().toISOString()),
  };
}
