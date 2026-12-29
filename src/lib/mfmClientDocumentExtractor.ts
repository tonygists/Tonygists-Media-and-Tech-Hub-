import type {
  MfmCertificateType,
  MfmColumnMappingItem,
  MfmParticipantImportSource,
  MfmParticipantRecord,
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
  parseCsvMatrix,
} from './mfmCertificateHelpers';
import {
  HEADER_RULES,
  detectColumnMappings,
  extractParticipantsFromMatrix,
  normalizeExtractedParticipant,
  normalizeNameForCompare,
  parseSpreadsheetBytesToMatrix,
  type NormalizeParticipantDefaults,
} from './mfmParticipantExtractor';

export interface ExtractionProgressEvent {
  stage: 'preparing' | 'preprocessing' | 'pdf_text' | 'ocr' | 'docx' | 'spreadsheet' | 'parsing' | 'done';
  percent: number;
  currentItem?: number;
  totalItems?: number;
  fileName?: string;
  message: string;
}

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number; // top-down coordinate (0 = top of page)
  width: number;
  height: number;
  page: number;
}

export interface ClientDocumentExtractionResult {
  source: MfmParticipantImportSource;
  fileName: string;
  extractionMethod: string;
  participants: MfmParticipantRecord[];
  rawText: string;
  pagesProcessed: number;
  ocrPagesCount: number;
  warnings: string[];
  extractionQuality?: 'reliable' | 'partial' | 'manual_review';
  detectedMatrix?: string[][];
  detectedHeaderRowIndex?: number;
  detectedColumnMappings?: MfmColumnMappingItem[];
}

export type ImagePreprocessMode = 'auto' | 'binarized' | 'original';

// ------------------------------------------------------------------
// Shared Constants & Helpers
// ------------------------------------------------------------------
const IGNORED_LINE_PATTERNS = [
  /^page\s+\d+(\s+of\s+\d+)?$/i,
  /^s\/?n\b/i,
  /^attendance\s*(sheet|list|register|record)?$/i,
  /^participant\s*(list|register|directory|details|roster)$/i,
  /^registered\s+(participants|guests|attendees)\b/i,
  /^mountain\s+of\s+fire/i,
  /^international\s+headquarters/i,
  /^digital\s+innovation\s+department/i,
  /^13\s+olasimbo/i,
  /^signature\b/i,
  /^signed\b/i,
  /^approved\s+by\b/i,
  /^generated\s+(on|by|at)\b/i,
  /^printed\s+(on|by|at)\b/i,
  /^exported\s+(on|by|at)\b/i,
  /^report\s+(date|generated)\b/i,
  /^date\s*[:\-]?\s*\d{0,4}$/i,
  /^total\s*(participants|attendees|guests|count|records)?\s*[:\-]?\s*\d*$/i,
  /^programme\s*[:\-]/i,
  /^event\s*[:\-]/i,
  /^training\s*title\s*[:\-]/i,
  /^venue\s*[:\-]/i,
  /^facilitator\s*[:\-]/i,
  /^copyright\b/i,
  /^www\./i,
  /^https?:\/\//i,
  /^[-=_*#~\s]{3,}$/,
];

const HEADER_CONTINUATION_WORDS = new Set([
  'name', 'names', 'number', 'no', 'no.', 'num', 'num.', 'address', 'email',
  'requirements', 'requirement', 'restrictions', 'restriction', 'preferences',
  'preference', 'needs', 'contact', 'info', 'details', 'notes', 'note',
  'id', 'code', 'title', 'type', 'category', 'unit', 'branch', 'phone',
  'mobile', 'participant', 'attendee', 'guest', 'student', 'delegate',
  'status', 'date', 'kin', 'allergies', 'allergy', 'dietary', 'emergency',
]);

const HEADER_WORD_SET = new Set([
  'sn', 's/n', 's.n', 'no', 'no.', '#', 'name', 'names', 'fullname', 'full name',
  'first name', 'middle name', 'last name', 'surname', 'email', 'e-mail',
  'email address', 'phone', 'phone number', 'mobile', 'mobile number', 'tel',
  'telephone', 'whatsapp', 'contact number', 'gender', 'sex', 'department',
  'dept', 'unit', 'organisation', 'organization', 'institution', 'church',
  'company', 'position', 'designation', 'role', 'state', 'country', 'reg',
  'reg no', 'reg. no.', 'reg number', 'registration', 'registration number',
  'registration no', 'signature', 'sign', 'remarks', 'status', 'programme',
  'program', 'event', 'event name', 'participant', 'participant name',
  'attendee', 'guest', 'delegate', 'student id', 'date', 'dietary',
  'dietary requirements', 'allergies', 'allergy', 'emergency contact',
  'next of kin',
]);

function median(values: number[], fallback: number): number {
  if (!values.length) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function appendText(existing: string, incoming: string): string {
  const a = String(existing || '').trim();
  const b = String(incoming || '').trim();
  if (!a) return b;
  if (!b) return a;
  return `${a} ${b}`.replace(/\s+/g, ' ').trim();
}

function isIgnoreHeaderCell(text: string): boolean {
  const t = text.trim();
  return /^(s\s*\/\s*n|s\.?\s*n\.?|sn|#|no\.?|index|timestamp|submitted\s*at|date\s*submitted)$/i.test(t);
}

function isHeaderTokenCell(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 42) return false;
  if (isValidMfmEmail(t) || isValidMfmPhone(t) || isLikelyRegistrationNumber(t)) return false;
  if (isIgnoreHeaderCell(t)) return true;
  if (HEADER_WORD_SET.has(t.toLowerCase().replace(/[:*]/g, '').trim())) return true;
  return HEADER_RULES.some((rule) => rule.patterns.some((rx) => rx.test(t)));
}

function isLikelyHeaderOrNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (IGNORED_LINE_PATTERNS.some((rx) => rx.test(trimmed))) return true;
  if (/^\d+$/.test(trimmed)) return true;

  const parts = trimmed
    .split(/[|\t;]+|\s{2,}/)
    .map((p) => p.trim().toLowerCase().replace(/[:.*]/g, ''))
    .filter(Boolean);
  if (parts.length >= 2) {
    const headerHits = parts.filter((p) => HEADER_WORD_SET.has(p) || isHeaderTokenCell(p)).length;
    if (headerHits >= 2 && headerHits / parts.length >= 0.5) return true;
  }
  return false;
}

function deduplicateAndMergeParticipants(records: MfmParticipantRecord[]): MfmParticipantRecord[] {
  const output: MfmParticipantRecord[] = [];
  const byReg = new Map<string, number>();
  const byEmail = new Map<string, number>();
  const byName = new Map<string, number>();

  const mergeInto = (target: MfmParticipantRecord, incoming: MfmParticipantRecord) => {
    if (!target.fullName && incoming.fullName) target.fullName = incoming.fullName;
    if (!target.firstName && incoming.firstName) target.firstName = incoming.firstName;
    if (!target.middleName && incoming.middleName) target.middleName = incoming.middleName;
    if (!target.lastName && incoming.lastName) target.lastName = incoming.lastName;
    if (!target.email && incoming.email) target.email = incoming.email;
    if (!target.phone && incoming.phone) target.phone = incoming.phone;
    if (!target.registrationNumber && incoming.registrationNumber) {
      target.registrationNumber = incoming.registrationNumber;
    }
    if (!target.gender && incoming.gender) target.gender = incoming.gender;
    if (!target.organisation && incoming.organisation) target.organisation = incoming.organisation;
    if (!target.department && incoming.department) target.department = incoming.department;
    if (!target.position && incoming.position) target.position = incoming.position;
    if (!target.state && incoming.state) target.state = incoming.state;
    if (!target.country && incoming.country) target.country = incoming.country;
    if (!target.trainingTitle && incoming.trainingTitle) target.trainingTitle = incoming.trainingTitle;
    if (!target.dietaryRequirements && incoming.dietaryRequirements) {
      target.dietaryRequirements = incoming.dietaryRequirements;
    }
    if (!target.allergies && incoming.allergies) target.allergies = incoming.allergies;
    if (!target.emergencyContact && incoming.emergencyContact) {
      target.emergencyContact = incoming.emergencyContact;
    }
    if (incoming.customFields) {
      target.customFields = { ...(target.customFields || {}), ...incoming.customFields };
    }
  };

  for (const rec of records) {
    const regKey = (rec.registrationNumber || '').trim().toUpperCase();
    const emailKey = (rec.email || '').trim().toLowerCase();
    const nameKey = normalizeNameForCompare(rec.fullName || '');

    let matchIdx: number | undefined;
    if (regKey && byReg.has(regKey)) {
      matchIdx = byReg.get(regKey);
    } else if (emailKey && isValidMfmEmail(emailKey) && byEmail.has(emailKey)) {
      matchIdx = byEmail.get(emailKey);
    } else if (nameKey && byName.has(nameKey)) {
      const candidateIdx = byName.get(nameKey)!;
      const existing = output[candidateIdx];
      const regConflict =
        regKey && existing.registrationNumber && existing.registrationNumber.toUpperCase() !== regKey;
      const emailConflict =
        emailKey && existing.email && existing.email.toLowerCase() !== emailKey;
      if (!regConflict && !emailConflict) {
        matchIdx = candidateIdx;
      }
    }

    if (matchIdx !== undefined) {
      mergeInto(output[matchIdx], rec);
      const updated = output[matchIdx];
      if (updated.registrationNumber) byReg.set(updated.registrationNumber.toUpperCase(), matchIdx);
      if (updated.email && isValidMfmEmail(updated.email)) byEmail.set(updated.email.toLowerCase(), matchIdx);
      const uName = normalizeNameForCompare(updated.fullName || '');
      if (uName) byName.set(uName, matchIdx);
      continue;
    }

    const idx = output.length;
    output.push(rec);
    if (regKey) byReg.set(regKey, idx);
    if (emailKey && isValidMfmEmail(emailKey)) byEmail.set(emailKey, idx);
    if (nameKey) byName.set(nameKey, idx);
  }

  return output;
}

function evaluateExtractionQuality(
  participants: MfmParticipantRecord[]
): 'reliable' | 'partial' | 'manual_review' {
  if (participants.length === 0) return 'manual_review';
  const validWithName = participants.filter(
    (p) => Boolean(p.fullName && p.fullName.trim().length >= 2) && (p.extractionErrors || []).length === 0
  ).length;
  const invalidCount = participants.filter((p) => p.status === 'invalid' || (p.extractionErrors || []).length > 0).length;
  if (validWithName === 0) return 'manual_review';
  if (invalidCount > 0 || validWithName < participants.length) return 'partial';
  return 'reliable';
}

// ------------------------------------------------------------------
// Coordinate-Based Table & Record Reconstruction (PDF.js + Tesseract.js)
// ------------------------------------------------------------------
interface VisualLine {
  yTop: number;
  yBottom: number;
  yCenter: number;
  page: number;
  items: PositionedTextItem[];
}

interface CellBox {
  text: string;
  xStart: number;
  xEnd: number;
  xCenter: number;
}

interface ColumnInterval {
  header: string;
  left: number;
  right: number;
  xCenter: number;
}

function clusterItemsIntoVisualLines(items: PositionedTextItem[]): VisualLine[] {
  const clean = items.filter((it) => it && typeof it.str === 'string' && it.str.trim().length > 0);
  if (clean.length === 0) return [];

  const medH = median(
    clean.map((it) => it.height).filter((h) => h > 2 && h < 40),
    10
  );
  const yTol = Math.max(3, Math.min(9, medH * 0.58));

  const sorted = [...clean].sort((a, b) =>
    Math.abs(a.y - b.y) > yTol ? a.y - b.y : a.x - b.x
  );

  const lines: VisualLine[] = [];
  for (const item of sorted) {
    const prev = lines[lines.length - 1];
    if (prev && prev.page === item.page && Math.abs(prev.yCenter - item.y) <= yTol) {
      prev.items.push(item);
      prev.yTop = Math.min(prev.yTop, item.y - Math.max(0, item.height * 0.5));
      prev.yBottom = Math.max(prev.yBottom, item.y + Math.max(item.height * 0.5, 4));
      prev.yCenter = (prev.yTop + prev.yBottom) / 2;
    } else {
      const h = Math.max(4, item.height || medH);
      lines.push({
        yTop: item.y - h * 0.5,
        yBottom: item.y + h * 0.5,
        yCenter: item.y,
        page: item.page,
        items: [item],
      });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function groupLineIntoCells(items: PositionedTextItem[], medH: number): CellBox[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const gapThreshold = Math.max(9, medH * 1.15);
  const cells: CellBox[] = [];

  for (const it of sorted) {
    const tokenWidth = Math.max(it.width, it.str.length * Math.max(3.5, medH * 0.45));
    const prev = cells[cells.length - 1];
    if (prev && it.x - prev.xEnd <= gapThreshold) {
      prev.text = appendText(prev.text, it.str);
      prev.xEnd = Math.max(prev.xEnd, it.x + tokenWidth);
      prev.xCenter = (prev.xStart + prev.xEnd) / 2;
    } else {
      cells.push({
        text: it.str.trim(),
        xStart: it.x,
        xEnd: it.x + tokenWidth,
        xCenter: it.x + tokenWidth / 2,
      });
    }
  }
  return cells;
}

function lineToText(line: VisualLine, medH: number): string {
  return groupLineIntoCells(line.items, medH)
    .map((c) => c.text)
    .join(' | ');
}

function isVisualLinePageBoilerplate(line: VisualLine, medH: number): boolean {
  const joined = line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return true;
  if (IGNORED_LINE_PATTERNS.some((rx) => rx.test(joined))) return true;
  // Detect "Page 1" / "1 / 3" standalone
  if (/^page\s+\d+(\s*(\/|of)\s*\d+)?$/i.test(joined)) return true;
  if (/^\d+\s*\/\s*\d+$/.test(joined) && joined.length <= 7) return true;
  // Single tiny text that isn't a serial or token
  const cells = groupLineIntoCells(line.items, medH);
  if (cells.length === 1 && /^[-=_*•·]+$/.test(cells[0].text)) return true;
  return false;
}

function computeLineStepMedian(lines: VisualLine[]): number {
  const steps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i].yCenter - lines[i - 1].yCenter;
    if (gap > 4 && gap < 80) steps.push(gap);
  }
  return median(steps, 14);
}

interface DetectedPageHeader {
  startLineIdx: number;
  endLineIdx: number; // inclusive
  cells: CellBox[];
  score: number;
}

function detectHeaderOnPage(lines: VisualLine[], medH: number, medStep: number): DetectedPageHeader | null {
  const maxScan = Math.min(lines.length, 16);
  let best: DetectedPageHeader | null = null;

  for (let i = 0; i < maxScan; i++) {
    const rawCells = groupLineIntoCells(lines[i].items, medH);
    if (rawCells.length < 2) continue;

    let hits = 0;
    let dataHits = 0;
    for (const c of rawCells) {
      if (isValidMfmEmail(c.text) || isValidMfmPhone(c.text) || isLikelyRegistrationNumber(c.text)) {
        dataHits += 1;
      } else if (isHeaderTokenCell(c.text)) {
        hits += 1;
      }
    }

    // Check if the next visual line is a wrapped 2nd line of the table header
    let mergedCells = rawCells.map((c) => ({ ...c }));
    let endIdx = i;
    if (i + 1 < lines.length && hits >= 1 && dataHits === 0) {
      const nextGap = lines[i + 1].yCenter - lines[i].yCenter;
      const nextCells = groupLineIntoCells(lines[i + 1].items, medH);
      const nextHasData = nextCells.some(
        (c) => isValidMfmEmail(c.text) || isValidMfmPhone(c.text) || isLikelyRegistrationNumber(c.text)
      );
      const nextContinuationMatches = nextCells.filter((c) => {
        const lower = c.text.toLowerCase().replace(/[:.*]/g, '').trim();
        return (
          isHeaderTokenCell(c.text) ||
          lower.split(/\s+/).every((w) => HEADER_CONTINUATION_WORDS.has(w))
        );
      }).length;

      // Also check that every continuation cell aligns horizontally over one of the row-i header cells
      const alignsHorizontally =
        nextCells.length > 0 &&
        nextCells.every((nc) =>
          mergedCells.some((hc) => {
            const overlap = Math.min(hc.xEnd, nc.xEnd) - Math.max(hc.xStart, nc.xStart);
            return overlap > -14 || Math.abs(hc.xCenter - nc.xCenter) <= 45;
          })
        );

      if (
        !nextHasData &&
        nextGap <= Math.max(22, medStep * 1.45) &&
        nextContinuationMatches >= 1 &&
        nextContinuationMatches / Math.max(1, nextCells.length) >= 0.6 &&
        alignsHorizontally &&
        // Make sure next line is NOT actual participant names
        !nextCells.some((nc) => isLikelyPersonNameValue(nc.text))
      ) {
        for (const nc of nextCells) {
          let targetIdx = -1;
          let bestDist = Infinity;
          for (let k = 0; k < mergedCells.length; k++) {
            const hc = mergedCells[k];
            const dist = Math.abs(hc.xCenter - nc.xCenter);
            if (dist < bestDist) {
              bestDist = dist;
              targetIdx = k;
            }
          }
          if (targetIdx >= 0 && bestDist <= 65) {
            mergedCells[targetIdx].text = appendText(mergedCells[targetIdx].text, nc.text);
            mergedCells[targetIdx].xStart = Math.min(mergedCells[targetIdx].xStart, nc.xStart);
            mergedCells[targetIdx].xEnd = Math.max(mergedCells[targetIdx].xEnd, nc.xEnd);
            mergedCells[targetIdx].xCenter =
              (mergedCells[targetIdx].xStart + mergedCells[targetIdx].xEnd) / 2;
          }
        }
        endIdx = i + 1;
        // Re-score with merged header cells
        hits = mergedCells.filter((c) => isHeaderTokenCell(c.text)).length;
      }
    }

    const score = hits * 3 - dataHits * 4 + (mergedCells.length >= 3 ? 1 : 0);
    if (hits >= 2 && dataHits === 0 && (!best || score > best.score)) {
      best = {
        startLineIdx: i,
        endLineIdx: endIdx,
        cells: mergedCells.sort((a, b) => a.xStart - b.xStart),
        score,
      };
    }
  }

  return best;
}

/**
 * Computes column X-intervals from header cells and refines split points using
 * horizontal whitespace valleys across the body rows beneath the header.
 */
function computeColumnIntervals(
  headerCells: CellBox[],
  bodyItems: PositionedTextItem[]
): ColumnInterval[] {
  const sorted = [...headerCells].sort((a, b) => a.xStart - b.xStart);
  if (sorted.length === 0) return [];

  const minX = Math.min(
    sorted[0].xStart,
    ...bodyItems.map((it) => it.x)
  );
  const maxX = Math.max(
    sorted[sorted.length - 1].xEnd,
    ...bodyItems.map((it) => it.x + Math.max(it.width, 8))
  );

  // Build 1-unit occupancy histogram across body rows to locate real column gutters
  const span = Math.max(10, Math.ceil(maxX - minX) + 4);
  const occupancy = new Uint16Array(span);
  for (const it of bodyItems) {
    const s = Math.max(0, Math.floor(it.x - minX));
    const e = Math.min(span - 1, Math.ceil(it.x + Math.max(it.width, 4) - minX));
    for (let x = s; x <= e; x++) occupancy[x]++;
  }

  const boundaries: number[] = [minX - 20];

  for (let i = 0; i < sorted.length - 1; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    const defaultMid = (curr.xEnd + next.xStart) / 2;

    // Search for widest zero-occupancy gutter between curr center and next center
    const searchStart = Math.max(0, Math.floor(Math.min(curr.xCenter, curr.xEnd) - minX));
    const searchEnd = Math.min(span - 1, Math.ceil(Math.max(next.xStart, next.xCenter) - minX));

    let bestRunStart = -1;
    let bestRunLen = 0;
    let curRunStart = -1;
    for (let x = searchStart; x <= searchEnd; x++) {
      if (occupancy[x] === 0) {
        if (curRunStart < 0) curRunStart = x;
      } else if (curRunStart >= 0) {
        const len = x - curRunStart;
        if (len > bestRunLen) {
          bestRunLen = len;
          bestRunStart = curRunStart;
        }
        curRunStart = -1;
      }
    }
    if (curRunStart >= 0) {
      const len = searchEnd - curRunStart + 1;
      if (len > bestRunLen) {
        bestRunLen = len;
        bestRunStart = curRunStart;
      }
    }

    if (bestRunLen >= 3 && bestRunStart >= 0) {
      const valleyMid = minX + bestRunStart + bestRunLen / 2;
      // Sanity check: keep split strictly ordered after previous boundary
      if (valleyMid > boundaries[boundaries.length - 1] + 8) {
        boundaries.push(valleyMid);
        continue;
      }
    }

    // Fallback to header midpoint
    boundaries.push(Math.max(defaultMid, boundaries[boundaries.length - 1] + 10));
  }
  boundaries.push(maxX + 40);

  return sorted.map((c, idx) => ({
    header: c.text,
    left: boundaries[idx],
    right: boundaries[idx + 1],
    xCenter: c.xCenter,
  }));
}

function assignLineItemsToColumns(
  line: VisualLine,
  columns: ColumnInterval[]
): string[] {
  const rowCells = new Array<string>(columns.length).fill('');
  for (const it of line.items) {
    const tokenW = Math.max(it.width, it.str.length * 3.5);
    const tokenStart = it.x;
    const tokenEnd = it.x + tokenW;
    const tokenCenter = it.x + tokenW / 2;

    // Pick column by largest horizontal overlap (or nearest center if narrow)
    let targetCol = 0;
    let bestOverlap = -Infinity;
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (tokenCenter >= col.left && tokenCenter < col.right) {
        targetCol = c;
        bestOverlap = Infinity;
        break;
      }
      const overlap = Math.min(tokenEnd, col.right) - Math.max(tokenStart, col.left);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        targetCol = c;
      }
    }
    rowCells[targetCol] = appendText(rowCells[targetCol], it.str);
  }
  return rowCells.map((c) => c.trim());
}

/**
 * Fallback column detection for tables without a clear header row:
 * finds vertical whitespace gutters via X-projection histogram across all rows.
 */
function inferColumnsFromBodyItems(items: PositionedTextItem[]): ColumnInterval[] {
  if (items.length < 4) return [];
  const minX = Math.min(...items.map((it) => it.x));
  const maxX = Math.max(...items.map((it) => it.x + Math.max(it.width, 6)));
  const span = Math.max(10, Math.ceil(maxX - minX) + 4);
  const occ = new Uint16Array(span);
  for (const it of items) {
    const s = Math.max(0, Math.floor(it.x - minX));
    const e = Math.min(span - 1, Math.ceil(it.x + Math.max(it.width, 4) - minX));
    for (let x = s; x <= e; x++) occ[x]++;
  }

  // Require clear gutter >= 12pt wide
  const cuts: number[] = [minX - 20];
  let runStart = -1;
  for (let x = 0; x < span; x++) {
    if (occ[x] === 0) {
      if (runStart < 0) runStart = x;
    } else if (runStart >= 0) {
      const len = x - runStart;
      if (len >= 12 && runStart > 4 && x < span - 4) {
        cuts.push(minX + runStart + len / 2);
      }
      runStart = -1;
    }
  }
  cuts.push(maxX + 40);
  if (cuts.length < 3) return []; // fewer than 2 columns

  const cols: ColumnInterval[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    cols.push({
      header: `Column ${i + 1}`,
      left: cuts[i],
      right: cuts[i + 1],
      xCenter: (cuts[i] + cuts[i + 1]) / 2,
    });
  }
  return cols;
}

interface PositionedTableRow {
  yTop: number;
  yBottom: number;
  yCenter: number;
  cells: string[];
}

/**
 * Groups visual table lines into TRUE participant records.
 * Properly merges wrapped multi-line cells (both bottom-wrapped and vertically-centered)
 * into a single participant row instead of creating bogus extra participants!
 */
function groupVisualRowsIntoParticipantRecords(
  visualRows: PositionedTableRow[],
  mappings: MfmColumnMappingItem[]
): string[][] {
  if (visualRows.length === 0) return [];
  const numCols = visualRows[0].cells.length;

  const colIdxOf = (field: MfmColumnMappingItem['mappedField']): number =>
    mappings.find((m) => m.mappedField === field)?.columnIndex ?? -1;

  const nameCol = colIdxOf('fullName');
  const firstNameCol = colIdxOf('firstName');
  const emailCol = colIdxOf('email');
  const phoneCol = colIdxOf('phone');
  const regCol = colIdxOf('registrationNumber');
  const serialCol = mappings.find(
    (m) => m.mappedField === 'ignore' && isIgnoreHeaderCell(m.header)
  )?.columnIndex ?? -1;

  const isRowHeaderRepeat = (row: PositionedTableRow): boolean => {
    const nonEmpty = row.cells.filter(Boolean);
    if (nonEmpty.length < 2) return false;
    const headerHits = nonEmpty.filter((c) => isHeaderTokenCell(c)).length;
    return headerHits >= 2 && headerHits / nonEmpty.length >= 0.6;
  };

  const isNoiseRow = (row: PositionedTableRow): boolean => {
    const joined = row.cells.filter(Boolean).join(' ').trim();
    if (!joined) return true;
    if (isRowHeaderRepeat(row)) return true;
    if (IGNORED_LINE_PATTERNS.some((rx) => rx.test(joined))) return true;
    return false;
  };

  const bodyRows = visualRows.filter((r) => !isNoiseRow(r));
  if (bodyRows.length === 0) return [];

  // Calculate typical vertical spacing between consecutive visual rows
  const gaps: number[] = [];
  for (let i = 1; i < bodyRows.length; i++) {
    const g = bodyRows[i].yCenter - bodyRows[i - 1].yCenter;
    if (g > 2 && g < 120) gaps.push(g);
  }
  const medGap = median(gaps, 14);

  // Determine strong record anchor indices
  const hasSerialVal = (r: PositionedTableRow) =>
    serialCol >= 0 && /^\d{1,4}\.?$/.test((r.cells[serialCol] || '').trim());
  const hasRegVal = (r: PositionedTableRow) => {
    if (regCol < 0) return false;
    const v = (r.cells[regCol] || '').trim();
    return Boolean(v && (isLikelyRegistrationNumber(v) || /^[A-Za-z0-9][A-Za-z0-9/-]{3,}$/.test(v) && !isValidMfmPhone(v)));
  };
  const hasEmailVal = (r: PositionedTableRow) =>
    emailCol >= 0 && Boolean(extractStrictEmailFromText(r.cells[emailCol] || ''));
  const hasPhoneVal = (r: PositionedTableRow) =>
    phoneCol >= 0 && Boolean(extractStrictPhoneFromText(r.cells[phoneCol] || ''));
  const hasNameVal = (r: PositionedTableRow) => {
    const target = nameCol >= 0 ? nameCol : firstNameCol;
    if (target < 0) return false;
    const v = (r.cells[target] || '').trim();
    return Boolean(v && isLikelyPersonNameValue(v));
  };
  const hasAnyStrongIdentifier = (r: PositionedTableRow) =>
    hasRegVal(r) || hasEmailVal(r) || hasPhoneVal(r);

  // Count which anchor columns are consistently present across the document
  const serialCount = bodyRows.filter(hasSerialVal).length;
  const regCount = bodyRows.filter(hasRegVal).length;
  const emailCount = bodyRows.filter(hasEmailVal).length;
  const nameCount = bodyRows.filter(hasNameVal).length;

  const anchorIndices: number[] = [];
  for (let i = 0; i < bodyRows.length; i++) {
    const r = bodyRows[i];
    let isAnchor = false;

    if (serialCount >= 2) {
      isAnchor = hasSerialVal(r);
    } else if (regCount >= 2) {
      isAnchor = hasRegVal(r);
    } else if (emailCount >= 2) {
      // Allow a row with a clear person name + phone/reg even if email is missing
      isAnchor =
        hasEmailVal(r) ||
        (hasNameVal(r) && (hasRegVal(r) || hasPhoneVal(r))) ||
        (nameCount >= 2 && hasNameVal(r) && !hasEmailVal(r));
    } else if (nameCount >= 1) {
      isAnchor = hasNameVal(r);
    } else {
      isAnchor = hasAnyStrongIdentifier(r);
    }

    if (isAnchor) {
      // Guard against two adjacent visual rows from the SAME wrapped name/record being split
      if (anchorIndices.length > 0) {
        const prevIdx = anchorIndices[anchorIndices.length - 1];
        const prev = bodyRows[prevIdx];
        const gap = r.yCenter - prev.yCenter;
        const sameReg =
          regCol >= 0 &&
          Boolean(prev.cells[regCol]) &&
          Boolean(r.cells[regCol]) &&
          prev.cells[regCol].trim().toUpperCase() === r.cells[regCol].trim().toUpperCase();
        const sameEmail =
          emailCol >= 0 &&
          Boolean(extractStrictEmailFromText(prev.cells[emailCol] || '')) &&
          extractStrictEmailFromText(prev.cells[emailCol] || '') ===
            extractStrictEmailFromText(r.cells[emailCol] || '');
        if ((sameReg || sameEmail) && gap < medGap * 2.5) {
          continue;
        }
      }
      anchorIndices.push(i);
    }
  }

  // If no strong anchors detected, fall back to returning body rows as-is (for downstream review)
  if (anchorIndices.length === 0) {
    return bodyRows.map((r) => r.cells);
  }

  // Assign every non-anchor visual row (wrapped continuation lines, both top- & bottom-wrapped!)
  // to its rightful anchor group.
  const groups: PositionedTableRow[][] = anchorIndices.map((idx) => [bodyRows[idx]]);

  // Helper: score compatibility of attaching row `cand` to anchor row `anchor`
  const canComplementAnchor = (cand: PositionedTableRow, anchor: PositionedTableRow): number => {
    let score = 0;
    for (let c = 0; c < numCols; c++) {
      const cv = (cand.cells[c] || '').trim();
      if (!cv) continue;
      const av = (anchor.cells[c] || '').trim();
      if (!av) {
        // Fills an empty cell (e.g. phone or email on line 2)
        score += 2;
      } else {
        // Wrapping continuation in a text cell (programme, dietary, address, name)
        const isIdCol = c === serialCol || c === regCol || c === emailCol;
        if (isIdCol) score -= 3;
        else score += 1;
      }
    }
    return score;
  };

  for (let i = 0; i < bodyRows.length; i++) {
    if (anchorIndices.includes(i)) continue;
    const row = bodyRows[i];

    // Check if row sits BEFORE the first anchor (e.g. vertically-centered wrapped line 1)
    if (i < anchorIndices[0]) {
      const firstAnchor = bodyRows[anchorIndices[0]];
      const gapToFirst = firstAnchor.yCenter - row.yCenter;
      const joined = row.cells.filter(Boolean).join(' ').trim();
      // Only attach pre-anchor row if it is close and not a document title/subtitle
      if (
        gapToFirst <= Math.max(26, medGap * 1.9) &&
        !isLikelyHeaderOrNoiseLine(joined) &&
        !/\b(participants|attendees|registration|report|list|directory|sheet)\b/i.test(joined) &&
        row.cells.filter(Boolean).length <= Math.max(2, Math.floor(numCols * 0.5))
      ) {
        groups[0].unshift(row);
      }
      continue;
    }

    // Check if row sits AFTER the last anchor (bottom-wrapped continuation)
    const lastAnchorPos = anchorIndices.length - 1;
    if (i > anchorIndices[lastAnchorPos]) {
      const lastAnchor = bodyRows[anchorIndices[lastAnchorPos]];
      const gapAfterLast = row.yCenter - lastAnchor.yCenter;
      // Only attach if reasonably close to the last anchor (avoid footer lines)
      const looksLikeData =
        hasPhoneVal(row) ||
        hasEmailVal(row) ||
        row.cells.some((c) => isLikelyDietaryOrAllergyText(c)) ||
        canComplementAnchor(row, lastAnchor) > 0;
      if (gapAfterLast <= Math.max(40, medGap * 2.4) && looksLikeData) {
        groups[lastAnchorPos].push(row);
      }
      continue;
    }

    // Row sits BETWEEN anchor[k] and anchor[k+1]
    let k = 0;
    while (k + 1 < anchorIndices.length && anchorIndices[k + 1] < i) k++;
    const prevAnchor = bodyRows[anchorIndices[k]];
    const nextAnchor = bodyRows[anchorIndices[k + 1]];

    const gapToPrev = row.yCenter - prevAnchor.yCenter;
    const gapToNext = nextAnchor.yCenter - row.yCenter;
    const prevCompat = canComplementAnchor(row, prevAnchor);
    const nextCompat = canComplementAnchor(row, nextAnchor);

    // Prefer vertical proximity when clearly closer; break ties via column complementarity
    let attachToNext = false;
    if (gapToNext < gapToPrev * 0.72 && nextCompat >= 0) {
      attachToNext = true;
    } else if (gapToPrev < gapToNext * 0.72 && prevCompat >= 0) {
      attachToNext = false;
    } else if (nextCompat > prevCompat + 1) {
      attachToNext = true;
    } else {
      attachToNext = false;
    }

    if (attachToNext) {
      // Insert in Y-order right before nextAnchor inside groups[k+1]
      const targetGroup = groups[k + 1];
      targetGroup.push(row);
      targetGroup.sort((a, b) => a.yCenter - b.yCenter);
    } else {
      groups[k].push(row);
      groups[k].sort((a, b) => a.yCenter - b.yCenter);
    }
  }

  // Collapse each anchor group into ONE merged table row
  return groups.map((group) => {
    group.sort((a, b) => a.yCenter - b.yCenter);
    const merged = new Array<string>(numCols).fill('');
    for (const vr of group) {
      for (let c = 0; c < numCols; c++) {
        const val = (vr.cells[c] || '').trim();
        if (!val) continue;
        // Avoid duplicating identical value already merged in this column
        if (merged[c] && merged[c].toLowerCase() === val.toLowerCase()) continue;
        merged[c] = appendText(merged[c], val);
      }
    }
    return merged;
  });
}

/**
 * Reconstructs structured participant records from positioned PDF.js or Tesseract.js OCR items.
 * Handles multi-page tables, 2-line wrapped headers, missing cells without shifting columns,
 * vertically-centered wrapped rows, repeated headers/footers, and cross-page deduplication.
 */
export function extractParticipantsFromPositionedItems(
  items: PositionedTextItem[],
  defaults: NormalizeParticipantDefaults & { ocrConfidenceByPage?: Record<number, number> }
): {
  participants: MfmParticipantRecord[];
  matrix: string[][];
  headerRowIndex: number;
  columnMappings: MfmColumnMappingItem[];
  usedCoordinateTable: boolean;
} {
  if (!items || items.length === 0) {
    return {
      participants: [],
      matrix: [],
      headerRowIndex: -1,
      columnMappings: [],
      usedCoordinateTable: false,
    };
  }

  const byPage = new Map<number, PositionedTextItem[]>();
  for (const it of items) {
    const p = it.page || 1;
    if (!byPage.has(p)) byPage.set(p, []);
    byPage.get(p)!.push(it);
  }
  const pageNumbers = Array.from(byPage.keys()).sort((a, b) => a - b);

  const medHGlobal = median(
    items.map((it) => it.height).filter((h) => h > 2 && h < 40),
    10
  );

  let sharedColumns: ColumnInterval[] | null = null;
  let sharedHeaderLabels: string[] | null = null;
  const allMergedBodyRows: string[][] = [];
  const allParticipants: MfmParticipantRecord[] = [];
  let lastMappings: MfmColumnMappingItem[] = [];
  let usedCoordinateTable = false;

  for (const pageNum of pageNumbers) {
    const pageItems = byPage.get(pageNum) || [];
    const lines = clusterItemsIntoVisualLines(pageItems);
    if (lines.length === 0) continue;

    const medStep = computeLineStepMedian(lines);
    const header = detectHeaderOnPage(lines, medHGlobal, medStep);

    let columns: ColumnInterval[] = [];
    let bodyLines: VisualLine[] = [];

    if (header) {
      bodyLines = lines
        .slice(header.endLineIdx + 1)
        .filter((l) => !isVisualLinePageBoilerplate(l, medHGlobal));
      const bodyItems = bodyLines.flatMap((l) => l.items);
      columns = computeColumnIntervals(header.cells, bodyItems);
      sharedColumns = columns;
      sharedHeaderLabels = header.cells.map((c) => c.text);
      usedCoordinateTable = true;
    } else if (sharedColumns && sharedHeaderLabels) {
      // Continuation page with no repeated header — reuse page 1 columns!
      columns = sharedColumns;
      bodyLines = lines.filter((l) => !isVisualLinePageBoilerplate(l, medHGlobal));
      usedCoordinateTable = true;
    } else {
      // No recognizable header on any page yet — attempt X-gutter column inference
      const cleanLines = lines.filter((l) => !isVisualLinePageBoilerplate(l, medHGlobal));
      const inferredCols = inferColumnsFromBodyItems(cleanLines.flatMap((l) => l.items));
      if (inferredCols.length >= 2) {
        columns = inferredCols;
        bodyLines = cleanLines;
      } else {
        continue;
      }
    }

    if (columns.length < 2 || bodyLines.length === 0) continue;

    const visualRows: PositionedTableRow[] = bodyLines.map((l) => ({
      yTop: l.yTop,
      yBottom: l.yBottom,
      yCenter: l.yCenter,
      cells: assignLineItemsToColumns(l, columns),
    }));

    const headers = sharedHeaderLabels && header
      ? header.cells.map((c) => c.text)
      : sharedHeaderLabels || columns.map((c) => c.header);

    const previewMatrix = [headers, ...visualRows.map((r) => r.cells)];
    const detected = detectColumnMappings(previewMatrix);
    if (!detected.hasHeaderRow && !usedCoordinateTable) {
      // Skip weak unheadered coordinate guess if it didn't even identify a name or email column
      const hasUseful = detected.mappings.some(
        (m) => m.mappedField === 'fullName' || m.mappedField === 'firstName' || m.mappedField === 'email'
      );
      if (!hasUseful) continue;
    }

    const groupedRows = groupVisualRowsIntoParticipantRecords(visualRows, detected.mappings);
    if (groupedRows.length === 0) continue;

    const pageMatrix = [headers, ...groupedRows];
    const pageDetected = detectColumnMappings(pageMatrix);
    const pageParticipants = extractParticipantsFromMatrix(
      pageMatrix,
      pageDetected.mappings,
      pageDetected.hasHeaderRow ? pageDetected.headerRowIndex : -1,
      defaults
    );

    const ocrConf = defaults.ocrConfidenceByPage?.[pageNum];
    if (typeof ocrConf === 'number' && ocrConf < 1) {
      for (const p of pageParticipants) {
        p.confidenceScore = Math.min(p.confidenceScore ?? 1, Number(ocrConf.toFixed(2)));
        if (ocrConf < 0.72) {
          const warn = `Low OCR confidence (${Math.round(ocrConf * 100)}%). Please verify spelling manually.`;
          if (!p.extractionWarnings?.includes(warn)) {
            p.extractionWarnings = [...(p.extractionWarnings || []), warn];
          }
          if (p.status === 'extracted') p.status = 'needs_review';
        }
      }
    }

    if (pageParticipants.length > 0) {
      allMergedBodyRows.push(...groupedRows);
      allParticipants.push(...pageParticipants);
      lastMappings = pageDetected.mappings;
      usedCoordinateTable = true;
    }
  }

  const deduped = deduplicateAndMergeParticipants(allParticipants);
  const fullMatrix =
    sharedHeaderLabels && allMergedBodyRows.length > 0
      ? [sharedHeaderLabels, ...allMergedBodyRows]
      : allMergedBodyRows;

  return {
    participants: deduped,
    matrix: fullMatrix,
    headerRowIndex: sharedHeaderLabels && allMergedBodyRows.length > 0 ? 0 : -1,
    columnMappings: lastMappings,
    usedCoordinateTable,
  };
}

// ------------------------------------------------------------------
// Shared Text-to-Participant Deterministic Parser (Zero AI / Zero API)
// ------------------------------------------------------------------
function parseKeyValueLines(
  lines: string[],
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord[] {
  const records: MfmParticipantRecord[] = [];
  const rules: Array<{ field: keyof MfmParticipantRecord; rx: RegExp }> = [
    { field: 'fullName', rx: /^(full\s*name|participant(\s*'?s?\s*name)?|attendee(\s*name)?|guest(\s*name)?|student\s*name|name(\s+of\s+participant)?)$/i },
    { field: 'firstName', rx: /^(first\s*name|given\s*name)$/i },
    { field: 'middleName', rx: /^(middle\s*name|other\s*names?)$/i },
    { field: 'lastName', rx: /^(last\s*name|surname|family\s*name)$/i },
    { field: 'email', rx: /^(e[\s-]*mail(\s*address)?)$/i },
    { field: 'phone', rx: /^(phone(\s*number|\s*no\.?)?|mobile(\s*number)?|tel(\.|ephone)?|whatsapp|contact\s*(number|no\.?)?)$/i },
    { field: 'registrationNumber', rx: /^(reg(\.|istration)?\s*(no\.?|number|id|code)?|student\s*id|participant\s*id|ticket\s*no\.?|id\s*(no\.?|number))$/i },
    { field: 'gender', rx: /^(gender|sex)$/i },
    { field: 'organisation', rx: /^(organi[sz]ation|institution|company|church(\s*name|\s*branch)?)$/i },
    { field: 'department', rx: /^(department|dept\.?|unit)$/i },
    { field: 'position', rx: /^(position|designation|role|job\s*title)$/i },
    { field: 'state', rx: /^(state|region|province)$/i },
    { field: 'country', rx: /^(country|nationality)$/i },
    { field: 'trainingTitle', rx: /^(training(\s*programme|\s*title|\s*name)?|programme(\s*name|\s*title)?|program(\s*name|\s*title)?|event(\s*name|\s*title)?|course)$/i },
    { field: 'dietaryRequirements', rx: /^(dietary(\s*(requirements?|restrictions?|needs?|preferences?|notes?))?|meal\s*preference|food\s*requirement)$/i },
    { field: 'allergies', rx: /^(allerg(y|ies)(\s*(info|notes?|details?))?|food\s*allerg(y|ies))$/i },
    { field: 'emergencyContact', rx: /^(emergency\s*(contact|phone|number|info)?|next\s*of\s*kin)$/i },
  ];

  let current: Partial<MfmParticipantRecord> & { customFields: Record<string, string> } = {
    customFields: {},
  };
  let lastField: keyof MfmParticipantRecord | null = null;
  let hasField = false;

  const flush = () => {
    if (
      hasField &&
      (current.fullName || current.firstName || current.lastName || current.email || current.registrationNumber)
    ) {
      records.push(normalizeExtractedParticipant(current, defaults));
    }
    current = { customFields: {} };
    lastField = null;
    hasField = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    if (IGNORED_LINE_PATTERNS.some((rx) => rx.test(line))) {
      // Do not break block on a page divider inside a key-value sheet
      if (/^[-=_*#~\s]{3,}$/.test(line)) flush();
      continue;
    }
    const kv = line.match(/^([A-Za-z][A-Za-z0-9\s./'-]{1,36})\s*[:=]\s*(.+)$/);
    if (!kv) {
      // Continuation line of the previous dietary/programme/address value
      if (hasField && lastField && (lastField === 'dietaryRequirements' || lastField === 'allergies' || lastField === 'trainingTitle' || lastField === 'emergencyContact' || lastField === 'organisation')) {
        (current as any)[lastField] = appendText(String((current as any)[lastField] || ''), line);
      }
      continue;
    }
    const key = kv[1].trim();
    const val = kv[2].trim();
    if (!val) continue;

    const rule = rules.find((r) => r.rx.test(key));
    if (!rule) {
      if (hasField) {
        current.customFields[key] = val;
      }
      continue;
    }

    if (
      (rule.field === 'fullName' && hasField && current.fullName) ||
      (rule.field === 'registrationNumber' && hasField && current.registrationNumber && current.registrationNumber !== val)
    ) {
      flush();
    }

    (current as any)[rule.field] = val;
    lastField = rule.field;
    hasField = true;
  }
  flush();
  return deduplicateAndMergeParticipants(records);
}

function tryBuildMatrixFromTextLines(lines: string[]): string[][] | null {
  // Prefer unambiguous structured delimiters first; do NOT split on commas in prose/dietary cells
  const candidates: Array<{ sep: string | RegExp; minCols: number; requireStrictComma?: boolean }> = [
    { sep: '|', minCols: 2 },
    { sep: '\t', minCols: 2 },
    { sep: ';', minCols: 2 },
    { sep: /\s{2,}/, minCols: 2 },
    { sep: ',', minCols: 2, requireStrictComma: true },
  ];

  for (const cand of candidates) {
    let rows: string[][];
    if (cand.requireStrictComma) {
      const parsedCsv = parseCsvMatrix(lines.join('\n'));
      rows = parsedCsv.filter((r) => r.length >= 2 && r.some((c) => c.trim().length > 0));
      if (rows.length < 2) continue;
      // Require consistent column count across CSV rows so "dairy, soy" prose never triggers comma mode
      const headerCols = rows[0].length;
      const matchingRows = rows.filter((r) => Math.abs(r.length - headerCols) <= 1).length;
      if (matchingRows / rows.length < 0.8) continue;
    } else {
      rows = lines
        .map((line) =>
          line
            .split(cand.sep)
            .map((cell) => cell.trim())
        )
        .filter((cells) => cells.length >= cand.minCols && cells.some((c) => c.length > 0));
    }

    if (rows.length >= 2) {
      const detected = detectColumnMappings(rows);
      const mappedUseful = detected.mappings.filter(
        (m) =>
          m.mappedField === 'fullName' ||
          m.mappedField === 'email' ||
          m.mappedField === 'firstName'
      );
      if (detected.hasHeaderRow && mappedUseful.length >= 1) {
        return rows;
      }
    }
  }
  return null;
}

function parseSingleParticipantLine(
  rawLine: string,
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord | null {
  const line = rawLine.trim();
  if (isLikelyHeaderOrNoiseLine(line)) return null;

  const clean = line.replace(/^\d+[.):\-]\s*/, '').replace(/^[-•*]\s*/, '').trim();
  if (!clean || clean.length < 3) return null;

  // Reject standalone dietary/allergy lines
  if (isLikelyDietaryOrAllergyText(clean)) return null;

  // 1. Delimited row (pipe, tab, semicolon, or multi-space — NOT comma, which breaks "dairy, soy")
  const sep = clean.includes('|')
    ? '|'
    : clean.includes('\t')
    ? '\t'
    : clean.includes(';')
    ? ';'
    : /\s{2,}/.test(clean)
    ? /\s{2,}/
    : null;

  if (sep) {
    const parts = clean
      .split(sep)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const draft: Partial<MfmParticipantRecord> = {};
      for (const p of parts) {
        if (/^\d{1,4}$/.test(p)) continue; // skip serial number
        const foundEmail = extractStrictEmailFromText(p);
        if (!draft.email && isValidMfmEmail(p)) {
          draft.email = p.toLowerCase();
        } else if (!draft.email && foundEmail && p.length <= foundEmail.length + 4) {
          draft.email = foundEmail;
        } else if (!draft.registrationNumber && isLikelyRegistrationNumber(p)) {
          draft.registrationNumber = p;
        } else if (!draft.phone && isValidMfmPhone(p)) {
          draft.phone = normalizeMfmPhone(p);
        } else if (isLikelyDietaryOrAllergyText(p)) {
          if (isSpecificallyAllergyText(p)) draft.allergies = appendText(draft.allergies || '', p);
          else draft.dietaryRequirements = appendText(draft.dietaryRequirements || '', p);
        } else if (!draft.gender && /^(male|female|m|f)$/i.test(p)) {
          draft.gender = p;
        } else if (!draft.fullName && isLikelyPersonNameValue(p)) {
          draft.fullName = p;
        } else if (!draft.department && p.length <= 45) {
          draft.department = p;
        } else if (!draft.organisation && p.length <= 80) {
          draft.organisation = p;
        }
      }
      if (draft.fullName || draft.email) {
        return normalizeExtractedParticipant(draft, defaults);
      }
    }
  }

  // 2. Strict inline email anywhere in the line
  const email = extractStrictEmailFromText(clean);
  if (email) {
    const phone = extractStrictPhoneFromText(clean);
    const regMatch = clean.match(/\b([A-Za-z]{2,8}[-/]\d{2,10})\b/);
    const regNum = regMatch && isLikelyRegistrationNumber(regMatch[1]) ? regMatch[1] : '';
    let remainder = clean
      .replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ')
      .replace(phone ? phone : '', ' ')
      .replace(regNum ? regNum : '', ' ')
      .replace(/[<>()\[\]|;,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    remainder = remainder.replace(/^[-–—/\s]+|[-–—/\s]+$/g, '').trim();
    const validName = isLikelyPersonNameValue(remainder) ? remainder : '';
    return normalizeExtractedParticipant(
      {
        fullName: validName,
        email,
        phone,
        registrationNumber: regNum,
      },
      defaults
    );
  }

  return null;
}

/**
 * Deterministic parser converting raw text extracted by PDF.js, Tesseract.js,
 * or Mammoth.js into structured participant records. Never invents missing fields
 * and never classifies ordinary text as an email address or reg number as a phone.
 */
export function parseParticipantsFromExtractedText(
  rawText: string,
  defaults: NormalizeParticipantDefaults & { ocrConfidence?: number }
): MfmParticipantRecord[] {
  const text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!text.trim()) return [];

  const allLines = text.split('\n').map((l) => l.trim());
  const nonEmptyLines = allLines.filter((l) => l && !/^---\s*Page\s+\d+\s*---$/i.test(l));
  let results: MfmParticipantRecord[] = [];

  // Strategy 1: Headered tabular text (pipe, tab, semicolon, multi-space, or balanced CSV)
  const matrix = tryBuildMatrixFromTextLines(nonEmptyLines);
  if (matrix) {
    const detected = detectColumnMappings(matrix);
    results = extractParticipantsFromMatrix(
      matrix,
      detected.mappings,
      detected.headerRowIndex,
      defaults
    );
  }

  // Strategy 2: Key-value registration blocks (e.g. "Full Name: ...\nEmail: ...\nDietary Requirements: ...")
  if (results.length === 0) {
    results = parseKeyValueLines(allLines, defaults);
  }

  // Strategy 3: Line-by-line delimited or strict inline-email entries
  if (results.length === 0) {
    for (const line of nonEmptyLines) {
      const parsed = parseSingleParticipantLine(line, defaults);
      if (parsed) results.push(parsed);
    }
  }

  // Strategy 4: Name-only attendance list fallback (common for photographed paper sheets)
  if (results.length === 0) {
    const numberedLines = nonEmptyLines.filter((l) => /^\d+[.):\-]\s*[A-Za-z]/.test(l));
    const candidateLines = numberedLines.length >= 2 ? numberedLines : nonEmptyLines;
    for (const line of candidateLines) {
      const cleanName = line.replace(/^\d+[.):\-]\s*/, '').replace(/^[-•*]\s*/, '').trim();
      if (!isLikelyHeaderOrNoiseLine(line) && isLikelyPersonNameValue(cleanName)) {
        const rec = normalizeExtractedParticipant({ fullName: cleanName }, defaults);
        if (!rec.extractionWarnings?.some((w) => w.includes('No email address'))) {
          rec.extractionWarnings = [
            ...(rec.extractionWarnings || []),
            'No email address found (optional — verify or add manually if emailing certificate).',
          ];
        }
        rec.status = 'needs_review';
        results.push(rec);
      }
    }
  }

  const deduped = deduplicateAndMergeParticipants(results);

  if (typeof defaults.ocrConfidence === 'number' && defaults.ocrConfidence < 1) {
    for (const rec of deduped) {
      rec.confidenceScore = Math.min(rec.confidenceScore ?? 1, Number(defaults.ocrConfidence.toFixed(2)));
      if (defaults.ocrConfidence < 0.72) {
        const warn = `Low OCR confidence (${Math.round(defaults.ocrConfidence * 100)}%). Please verify spelling manually.`;
        if (!rec.extractionWarnings?.includes(warn)) {
          rec.extractionWarnings = [...(rec.extractionWarnings || []), warn];
        }
        if (rec.status === 'extracted') rec.status = 'needs_review';
      }
    }
  }

  return deduped;
}

// ------------------------------------------------------------------
// DOCX Extraction via Mammoth.js (Tables + Paragraphs)
// ------------------------------------------------------------------
function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code) || 32))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMatricesFromMammothHtml(html: string): string[][][] {
  const tables: string[][][] = [];
  const tableMatches = html.match(/<table\b[\s\S]*?<\/table>/gi) || [];
  for (const tblHtml of tableMatches) {
    const rows: string[][] = [];
    const rowMatches = tblHtml.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
    for (const tr of rowMatches) {
      const cellMatches = tr.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) || [];
      const cells = cellMatches.map((cell) =>
        decodeHtmlEntities(cell.replace(/<[^>]+>/g, ' '))
      );
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    }
    if (rows.length >= 2) tables.push(rows);
  }
  return tables;
}

export async function extractDocxWithMammoth(
  input: ArrayBuffer | Uint8Array,
  defaults: NormalizeParticipantDefaults & { fileName?: string }
): Promise<ClientDocumentExtractionResult> {
  const mammothMod: any = await import('mammoth');
  const mammoth = mammothMod.default || mammothMod;

  const isNode =
    typeof Buffer !== 'undefined' && typeof process !== 'undefined' && Boolean(process.versions?.node);
  const mammothInput = isNode
    ? { buffer: Buffer.from(input instanceof Uint8Array ? input : new Uint8Array(input)) }
    : {
        arrayBuffer:
          input instanceof ArrayBuffer
            ? input
            : input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength),
      };

  const [htmlRes, textRes] = await Promise.all([
    mammoth.convertToHtml(mammothInput),
    mammoth.extractRawText(mammothInput),
  ]);

  const html = String(htmlRes?.value || '');
  const rawText = String(textRes?.value || '').trim();
  const warnings: string[] = [];
  let participants: MfmParticipantRecord[] = [];
  let extractionMethod = 'mammoth_text_parser';
  let detectedMatrix: string[][] | undefined;
  let detectedHeaderRowIndex: number | undefined;
  let detectedColumnMappings: MfmColumnMappingItem[] | undefined;

  // 1. Structured tables via Mammoth HTML output
  const tables = extractMatricesFromMammothHtml(html);
  for (const matrix of tables) {
    const detected = detectColumnMappings(matrix);
    const extracted = extractParticipantsFromMatrix(
      matrix,
      detected.mappings,
      detected.headerRowIndex,
      { ...defaults, source: 'docx', sourceFileName: defaults.fileName || defaults.sourceFileName }
    );
    if (extracted.length > 0) {
      participants.push(...extracted);
      extractionMethod = 'mammoth_table_parser';
      if (!detectedMatrix) {
        detectedMatrix = matrix;
        detectedHeaderRowIndex = detected.headerRowIndex;
        detectedColumnMappings = detected.mappings;
      }
    }
  }

  // 2. Fallback to paragraph / list / key-value extraction if no tables yielded records
  if (participants.length === 0 && rawText) {
    const parsed = parseParticipantsFromExtractedText(rawText, {
      ...defaults,
      source: 'docx',
      sourceFileName: defaults.fileName || defaults.sourceFileName,
    });
    participants.push(...parsed);
  }

  participants = deduplicateAndMergeParticipants(participants);

  if (Array.isArray(htmlRes?.messages)) {
    for (const msg of htmlRes.messages.slice(0, 3)) {
      if (msg?.type === 'warning' && msg?.message) warnings.push(String(msg.message));
    }
  }

  return {
    source: 'docx',
    fileName: defaults.fileName || defaults.sourceFileName || 'document.docx',
    extractionMethod,
    participants,
    rawText,
    pagesProcessed: 1,
    ocrPagesCount: 0,
    warnings,
    extractionQuality: evaluateExtractionQuality(participants),
    detectedMatrix,
    detectedHeaderRowIndex,
    detectedColumnMappings,
  };
}

// ------------------------------------------------------------------
// Browser Canvas Image Preprocessing for Better OCR Accuracy
// ------------------------------------------------------------------
async function preprocessImageCanvasForOcr(
  sourceCanvas: HTMLCanvasElement,
  mode: ImagePreprocessMode = 'auto'
): Promise<HTMLCanvasElement> {
  if (mode === 'original') return sourceCanvas;

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  let scale = 1;
  if (srcW < 1500) scale = Math.min(2.5, 1600 / Math.max(1, srcW));
  if (srcW * scale > 2800) scale = 2800 / srcW;

  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceCanvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const d = imgData.data;
  const pixelCount = targetW * targetH;
  const gray = new Uint8Array(pixelCount);

  const hist = new Uint32Array(256);
  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const lum = Math.round(0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]);
    gray[i] = lum;
    hist[lum]++;
  }

  let lo = 0;
  let hi = 255;
  let acc = 0;
  const loCut = Math.floor(pixelCount * 0.02);
  const hiCut = Math.floor(pixelCount * 0.98);
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= loCut) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= hiCut) {
      hi = v;
      break;
    }
  }
  const range = Math.max(16, hi - lo);

  let sum = 0;
  const stretched = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const val = Math.max(0, Math.min(255, Math.round(((gray[i] - lo) * 255) / range)));
    stretched[i] = val;
    sum += val;
  }
  const globalMean = sum / Math.max(1, pixelCount);
  const threshold = Math.min(200, Math.max(105, globalMean * 0.88));

  for (let i = 0; i < pixelCount; i++) {
    const v =
      mode === 'binarized'
        ? stretched[i] < threshold
          ? 0
          : 255
        : stretched[i] > 215
        ? 255
        : Math.max(0, Math.min(255, Math.round((stretched[i] - 128) * 1.2 + 128)));
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

async function fileToOrientedCanvas(file: File): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close?.();
        return canvas;
      }
      bitmap.close?.();
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to decode image "${file.name}".`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser canvas context is unavailable for image preprocessing.');
    ctx.drawImage(img, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ------------------------------------------------------------------
// Shared Tesseract.js OCR Worker Helper (Returns Text + Word BBoxes!)
// ------------------------------------------------------------------
function extractTesseractPositionedWords(data: any, pageNum: number): PositionedTextItem[] {
  const out: PositionedTextItem[] = [];
  const pushWord = (w: any) => {
    const text = String(w?.text || '').trim();
    const bbox = w?.bbox;
    if (!text || !bbox) return;
    const x0 = Number(bbox.x0 ?? 0);
    const y0 = Number(bbox.y0 ?? 0);
    const x1 = Number(bbox.x1 ?? x0 + 8);
    const y1 = Number(bbox.y1 ?? y0 + 10);
    out.push({
      str: text,
      x: x0,
      y: (y0 + y1) / 2,
      width: Math.max(4, x1 - x0),
      height: Math.max(4, y1 - y0),
      page: pageNum,
    });
  };

  if (Array.isArray(data?.words) && data.words.length > 0) {
    for (const w of data.words) pushWord(w);
    return out;
  }

  // Tesseract.js v5/v6 hierarchical blocks -> paragraphs -> lines -> words
  if (Array.isArray(data?.blocks)) {
    for (const block of data.blocks) {
      for (const para of block?.paragraphs || []) {
        for (const line of para?.lines || []) {
          for (const word of line?.words || []) pushWord(word);
        }
      }
    }
  }
  return out;
}

async function runTesseractOcrOnCanvas(
  canvas: HTMLCanvasElement,
  pageNum: number,
  onProgress?: (pct: number) => void
): Promise<{ text: string; confidence: number; positionedItems: PositionedTextItem[] }> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m?.progress === 'number') {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });
  try {
    const result = await worker.recognize(canvas, {}, { text: true, blocks: true } as any);
    const text = String(result?.data?.text || '');
    const conf = typeof result?.data?.confidence === 'number' ? result.data.confidence / 100 : 0.75;
    const positionedItems = extractTesseractPositionedWords(result?.data, pageNum);
    return { text, confidence: Math.max(0, Math.min(1, conf)), positionedItems };
  } finally {
    await worker.terminate();
  }
}

// ------------------------------------------------------------------
// Image OCR (JPG / JPEG / PNG / WEBP — Single or Multiple Files)
// ------------------------------------------------------------------
export async function extractImagesWithTesseract(
  files: File[],
  defaults: NormalizeParticipantDefaults,
  options: {
    preprocessMode?: ImagePreprocessMode;
    onProgress?: (evt: ExtractionProgressEvent) => void;
  } = {}
): Promise<ClientDocumentExtractionResult> {
  const preprocessMode = options.preprocessMode || 'auto';
  const allTextParts: string[] = [];
  const allParticipants: MfmParticipantRecord[] = [];
  const warnings: string[] = [];
  let detectedMatrix: string[][] | undefined;
  let detectedHeaderRowIndex: number | undefined;
  let detectedColumnMappings: MfmColumnMappingItem[] | undefined;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const basePct = Math.round((i / Math.max(1, files.length)) * 100);
    options.onProgress?.({
      stage: 'preprocessing',
      percent: basePct,
      currentItem: i + 1,
      totalItems: files.length,
      fileName: file.name,
      message: `Image ${i + 1} of ${files.length}: enhancing "${file.name}" for OCR...`,
    });

    const rawCanvas = await fileToOrientedCanvas(file);
    const processed = await preprocessImageCanvasForOcr(rawCanvas, preprocessMode);

    options.onProgress?.({
      stage: 'ocr',
      percent: basePct + Math.round(10 / Math.max(1, files.length)),
      currentItem: i + 1,
      totalItems: files.length,
      fileName: file.name,
      message: `Image ${i + 1} of ${files.length}: running English OCR (Tesseract.js)...`,
    });

    const ocr = await runTesseractOcrOnCanvas(processed, i + 1, (ocrPct) => {
      options.onProgress?.({
        stage: 'ocr',
        percent: Math.min(99, basePct + Math.round((ocrPct / 100) * (100 / Math.max(1, files.length)))),
        currentItem: i + 1,
        totalItems: files.length,
        fileName: file.name,
        message: `Image ${i + 1} of ${files.length}: recognizing text (${ocrPct}%)...`,
      });
    });

    allTextParts.push(`--- ${file.name} ---\n${ocr.text.trim()}`);
    if (ocr.confidence < 0.65) {
      warnings.push(
        `"${file.name}" had low OCR legibility (${Math.round(ocr.confidence * 100)}%). Review text manually below.`
      );
    }

    let parsed: MfmParticipantRecord[] = [];
    if (ocr.positionedItems.length > 0) {
      const coordRes = extractParticipantsFromPositionedItems(ocr.positionedItems, {
        ...defaults,
        source: 'image',
        sourceFileName: file.name,
        ocrConfidenceByPage: { [i + 1]: ocr.confidence },
      });
      if (coordRes.participants.length > 0 && coordRes.usedCoordinateTable) {
        parsed = coordRes.participants;
        if (!detectedMatrix && coordRes.matrix.length > 0) {
          detectedMatrix = coordRes.matrix;
          detectedHeaderRowIndex = coordRes.headerRowIndex;
          detectedColumnMappings = coordRes.columnMappings;
        }
      }
    }

    if (parsed.length === 0) {
      parsed = parseParticipantsFromExtractedText(ocr.text, {
        ...defaults,
        source: 'image',
        sourceFileName: file.name,
        ocrConfidence: ocr.confidence,
      });
    }

    allParticipants.push(...parsed);
  }

  const deduped = deduplicateAndMergeParticipants(allParticipants);
  const quality = evaluateExtractionQuality(deduped);

  options.onProgress?.({
    stage: 'done',
    percent: 100,
    currentItem: files.length,
    totalItems: files.length,
    message:
      quality === 'manual_review'
        ? `OCR complete (${files.length} image${files.length === 1 ? '' : 's'}) — participant records require manual review.`
        : `OCR complete: extracted ${deduped.length} participant${deduped.length === 1 ? '' : 's'} from ${files.length} image${files.length === 1 ? '' : 's'}.`,
  });

  return {
    source: 'image',
    fileName: files.length === 1 ? files[0].name : `${files.length} uploaded images`,
    extractionMethod: `tesseract_js_ocr_${preprocessMode}`,
    participants: deduped,
    rawText: allTextParts.join('\n\n'),
    pagesProcessed: files.length,
    ocrPagesCount: files.length,
    warnings,
    extractionQuality: quality,
    detectedMatrix,
    detectedHeaderRowIndex,
    detectedColumnMappings,
  };
}

// ------------------------------------------------------------------
// PDF Extraction via PDF.js Coordinates + Automatic Tesseract.js OCR
// ------------------------------------------------------------------
async function loadPdfJsBrowser(): Promise<any> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  return pdfjsLib;
}

function pdfTextItemsToPositioned(items: any[], pageNum: number, pageHeight: number): PositionedTextItem[] {
  return (items || [])
    .filter((it) => it && typeof it.str === 'string' && it.str.trim().length > 0)
    .map((it) => {
      const tx = Array.isArray(it.transform) ? it.transform : [1, 0, 0, 1, 0, 0];
      const x = Number(tx[4] || 0);
      const rawY = Number(tx[5] || 0);
      const scaleH = Math.abs(Number(tx[3] || tx[0] || 10));
      const height = Math.max(4, Number(it.height || scaleH || 10));
      const width = Math.max(2, Number(it.width || String(it.str).length * height * 0.45));
      // Convert PDF bottom-up Y to consistent top-down Y
      const topY = pageHeight > 0 ? Math.max(0, pageHeight - rawY) : -rawY;
      return {
        str: String(it.str).trim(),
        x,
        y: topY,
        width,
        height,
        page: pageNum,
      };
    });
}

function formatLinesForRawPreview(items: PositionedTextItem[]): string {
  if (items.length === 0) return '';
  const medH = median(
    items.map((it) => it.height).filter((h) => h > 2 && h < 40),
    10
  );
  const lines = clusterItemsIntoVisualLines(items);
  return lines.map((l) => lineToText(l, medH)).join('\n');
}

export async function extractPdfWithPdfJsAndOcr(
  file: File,
  defaults: NormalizeParticipantDefaults,
  options: {
    forceOcr?: boolean;
    preprocessMode?: ImagePreprocessMode;
    onProgress?: (evt: ExtractionProgressEvent) => void;
  } = {}
): Promise<ClientDocumentExtractionResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  options.onProgress?.({
    stage: 'preparing',
    percent: 2,
    fileName: file.name,
    message: `Loading "${file.name}" with PDF.js...`,
  });

  const pdfjsLib = await loadPdfJsBrowser();
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;

  const pageTextBlocks: string[] = [];
  const allPositionedItems: PositionedTextItem[] = [];
  const ocrConfidenceByPage: Record<number, number> = {};
  const warnings: string[] = [];
  let ocrPagesCount = 0;

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const basePct = Math.round(((pageNum - 1) / Math.max(1, totalPages)) * 100);
    options.onProgress?.({
      stage: 'pdf_text',
      percent: basePct,
      currentItem: pageNum,
      totalItems: totalPages,
      fileName: file.name,
      message: `Page ${pageNum} of ${totalPages}: reading PDF structure & coordinates...`,
    });

    const page = await pdf.getPage(pageNum);
    const viewportBase = page.getViewport({ scale: 1 });
    let pagePositioned: PositionedTextItem[] = [];
    let pageText = '';

    if (!options.forceOcr) {
      const content = await page.getTextContent();
      pagePositioned = pdfTextItemsToPositioned(content.items || [], pageNum, viewportBase.height);
      pageText = formatLinesForRawPreview(pagePositioned).trim();
    }

    const alphaWordCount = (pageText.match(/[A-Za-z]{2,}/g) || []).length;
    const isScannedPage = options.forceOcr || pageText.length < 25 || alphaWordCount < 4;

    if (isScannedPage) {
      ocrPagesCount += 1;
      options.onProgress?.({
        stage: 'ocr',
        percent: basePct + Math.round(15 / Math.max(1, totalPages)),
        currentItem: pageNum,
        totalItems: totalPages,
        fileName: file.name,
        message: `Page ${pageNum} of ${totalPages}: scanned page detected — running Tesseract.js OCR...`,
      });

      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const enhanced = await preprocessImageCanvasForOcr(canvas, options.preprocessMode || 'auto');
        const ocr = await runTesseractOcrOnCanvas(enhanced, pageNum, (ocrPct) => {
          options.onProgress?.({
            stage: 'ocr',
            percent: Math.min(99, basePct + Math.round((ocrPct / 100) * (100 / Math.max(1, totalPages)))),
            currentItem: pageNum,
            totalItems: totalPages,
            fileName: file.name,
            message: `Page ${pageNum} of ${totalPages}: running OCR (${ocrPct}%)...`,
          });
        });
        pageText = ocr.text.trim();
        ocrConfidenceByPage[pageNum] = ocr.confidence;
        if (ocr.positionedItems.length > 0) {
          pagePositioned = ocr.positionedItems;
        }
        if (ocr.confidence < 0.65) {
          warnings.push(`Page ${pageNum} had low OCR confidence (${Math.round(ocr.confidence * 100)}%). Review carefully.`);
        }
      }
    }

    if (pagePositioned.length > 0) {
      allPositionedItems.push(...pagePositioned);
    }
    if (pageText) {
      pageTextBlocks.push(`--- Page ${pageNum} ---\n${pageText}`);
    }
  }

  const rawText = pageTextBlocks.join('\n\n');

  // 1. Primary strategy: Coordinate-based table & multi-line record reconstruction
  const coordResult = extractParticipantsFromPositionedItems(allPositionedItems, {
    ...defaults,
    source: 'pdf',
    sourceFileName: file.name,
    ocrConfidenceByPage,
  });

  let participants = coordResult.participants;
  let detectedMatrix: string[][] | undefined =
    coordResult.matrix.length > 0 ? coordResult.matrix : undefined;
  let detectedHeaderRowIndex: number | undefined = coordResult.headerRowIndex;
  let detectedColumnMappings: MfmColumnMappingItem[] | undefined =
    coordResult.columnMappings.length > 0 ? coordResult.columnMappings : undefined;

  // 2. Fallback: Deterministic text/key-value/inline-email parser if no coordinate table matched
  if (participants.length === 0 && rawText.trim()) {
    participants = parseParticipantsFromExtractedText(rawText, {
      ...defaults,
      source: 'pdf',
      sourceFileName: file.name,
    });
  }

  participants = deduplicateAndMergeParticipants(participants);
  const quality = evaluateExtractionQuality(participants);

  options.onProgress?.({
    stage: 'done',
    percent: 100,
    currentItem: totalPages,
    totalItems: totalPages,
    fileName: file.name,
    message:
      quality === 'manual_review'
        ? 'Document text extracted, but participant records require manual review.'
        : `PDF complete (${totalPages} page${totalPages === 1 ? '' : 's'}, ${ocrPagesCount} OCR): found ${participants.length} participant${participants.length === 1 ? '' : 's'}.`,
  });

  const extractionMethod =
    ocrPagesCount === 0
      ? coordResult.usedCoordinateTable
        ? 'pdfjs_coordinate_table_parser'
        : 'pdfjs_text_extraction'
      : ocrPagesCount === totalPages
      ? 'pdfjs_tesseract_ocr'
      : 'pdfjs_hybrid_text_and_ocr';

  return {
    source: 'pdf',
    fileName: file.name,
    extractionMethod,
    participants,
    rawText,
    pagesProcessed: totalPages,
    ocrPagesCount,
    warnings,
    extractionQuality: quality,
    detectedMatrix,
    detectedHeaderRowIndex,
    detectedColumnMappings,
  };
}

// ------------------------------------------------------------------
// Unified Spreadsheet Helper (SheetJS + Native CSV)
// ------------------------------------------------------------------
export async function parseSpreadsheetFileLocal(
  file: File
): Promise<{
  source: 'xlsx' | 'xls' | 'csv';
  sheetNames: string[];
  matrix: string[][];
  bytes: Uint8Array;
}> {
  const lower = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = new TextDecoder('utf-8').decode(bytes);
    return { source: 'csv', sheetNames: ['CSV'], matrix: parseCsvMatrix(text), bytes };
  }
  const source: 'xlsx' | 'xls' = lower.endsWith('.xls') && !lower.endsWith('.xlsx') ? 'xls' : 'xlsx';
  const parsed = parseSpreadsheetBytesToMatrix(bytes);
  return { source, sheetNames: parsed.sheetNames, matrix: parsed.matrix, bytes };
}

export function buildPdfDefaults(params: {
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
  sourceFileName?: string;
}): NormalizeParticipantDefaults {
  return {
    source: 'pdf',
    sourceFileName: params.sourceFileName || '',
    trainingId: params.trainingId || null,
    trainingTitle: params.trainingTitle || '',
    certificateType: params.certificateType || '',
  };
}
