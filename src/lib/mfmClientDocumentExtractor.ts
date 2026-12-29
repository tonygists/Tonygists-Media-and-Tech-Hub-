import type {
  MfmCertificateType,
  MfmParticipantImportSource,
  MfmParticipantRecord,
} from '../types';
import { isValidMfmEmail, parseCsvMatrix } from './mfmCertificateHelpers';
import {
  detectColumnMappings,
  extractParticipantsFromMatrix,
  normalizeExtractedParticipant,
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

export interface ClientDocumentExtractionResult {
  source: MfmParticipantImportSource;
  fileName: string;
  extractionMethod: string;
  participants: MfmParticipantRecord[];
  rawText: string;
  pagesProcessed: number;
  ocrPagesCount: number;
  warnings: string[];
}

export type ImagePreprocessMode = 'auto' | 'binarized' | 'original';

// ------------------------------------------------------------------
// Shared Text-to-Participant Deterministic Parser (Zero AI / Zero API)
// ------------------------------------------------------------------
const IGNORED_LINE_PATTERNS = [
  /^page\s+\d+(\s+of\s+\d+)?$/i,
  /^s\/?n\b/i,
  /^attendance\s*(sheet|list|register|record)?$/i,
  /^participant\s*(list|register|directory|details|roster)$/i,
  /^mountain\s+of\s+fire/i,
  /^international\s+headquarters/i,
  /^digital\s+innovation\s+department/i,
  /^13\s+olasimbo/i,
  /^signature\b/i,
  /^signed\b/i,
  /^approved\s+by\b/i,
  /^date\s*[:\-]?\s*\d{0,4}/i,
  /^total\s*(participants|attendees|count|records)?\s*[:\-]?\s*\d*$/i,
  /^programme\s*[:\-]/i,
  /^training\s*title\s*[:\-]/i,
  /^venue\s*[:\-]/i,
  /^facilitator\s*[:\-]/i,
  /^copyright\b/i,
  /^[-=_*#~\s]{3,}$/,
];

const HEADER_WORD_SET = new Set([
  'sn', 's/n', 'no', 'name', 'fullname', 'full name', 'first name', 'last name',
  'surname', 'email', 'e-mail', 'email address', 'phone', 'mobile', 'tel',
  'telephone', 'whatsapp', 'gender', 'sex', 'department', 'dept', 'unit',
  'organisation', 'organization', 'institution', 'church', 'company',
  'position', 'designation', 'role', 'state', 'country', 'reg', 'reg no',
  'registration', 'signature', 'sign', 'remarks', 'status', 'programme',
  'participant', 'attendee', 'delegate', 'student id', 'date',
]);

function isLikelyHeaderOrNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 3) return true;
  if (IGNORED_LINE_PATTERNS.some((rx) => rx.test(trimmed))) return true;
  if (/^\d+$/.test(trimmed)) return true;

  // Check if line consists mostly of table header labels
  const parts = trimmed
    .split(/[|\t;,]+|\s{2,}/)
    .map((p) => p.trim().toLowerCase().replace(/[:.]/g, ''))
    .filter(Boolean);
  if (parts.length >= 2) {
    const headerHits = parts.filter((p) => HEADER_WORD_SET.has(p)).length;
    if (headerHits >= 2 && headerHits / parts.length >= 0.5) return true;
  }
  return false;
}

function parseKeyValueLines(
  lines: string[],
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord[] {
  const records: MfmParticipantRecord[] = [];
  const rules: Array<{ field: keyof MfmParticipantRecord; rx: RegExp }> = [
    { field: 'fullName', rx: /^(full\s*name|participant(\s*name)?|attendee(\s*name)?|student\s*name|name)$/i },
    { field: 'firstName', rx: /^(first\s*name|given\s*name)$/i },
    { field: 'middleName', rx: /^(middle\s*name|other\s*name)$/i },
    { field: 'lastName', rx: /^(last\s*name|surname)$/i },
    { field: 'email', rx: /^(e[\s-]*mail(\s*address)?)$/i },
    { field: 'phone', rx: /^(phone(\s*number|\s*no\.?)?|mobile|tel|whatsapp|contact)$/i },
    { field: 'gender', rx: /^(gender|sex)$/i },
    { field: 'organisation', rx: /^(organi[sz]ation|institution|company|church)$/i },
    { field: 'department', rx: /^(department|dept|unit)$/i },
    { field: 'position', rx: /^(position|designation|role|title)$/i },
    { field: 'state', rx: /^(state|region)$/i },
    { field: 'country', rx: /^(country|nationality)$/i },
    { field: 'registrationNumber', rx: /^(reg(\.|istration)?\s*(no\.?|number|id)?|student\s*id|id\s*no\.?)$/i },
    { field: 'trainingTitle', rx: /^(training(\s*programme|\s*title)?|programme|course)$/i },
  ];

  let current: Partial<MfmParticipantRecord> & { customFields: Record<string, string> } = {
    customFields: {},
  };
  let hasField = false;

  const flush = () => {
    if (hasField && (current.fullName || current.firstName || current.lastName || current.email)) {
      records.push(normalizeExtractedParticipant(current, defaults));
    }
    current = { customFields: {} };
    hasField = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const kv = line.match(/^([A-Za-z][A-Za-z0-9\s./-]{1,32})\s*[:=]\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    const val = kv[2].trim();
    if (!val) continue;
    const rule = rules.find((r) => r.rx.test(key));
    if (!rule) continue;
    if (rule.field === 'fullName' && hasField && current.fullName) {
      flush();
    }
    (current as any)[rule.field] = val;
    hasField = true;
  }
  flush();
  return records;
}

function tryBuildMatrixFromTextLines(lines: string[]): string[][] | null {
  // Detect consistent delimiter: pipe, tab, semicolon, comma, or multi-space columns
  const candidates: Array<{ sep: string | RegExp; minCols: number }> = [
    { sep: '|', minCols: 2 },
    { sep: '\t', minCols: 2 },
    { sep: ';', minCols: 2 },
    { sep: /\s{2,}/, minCols: 2 },
    { sep: ',', minCols: 2 },
  ];

  for (const cand of candidates) {
    const rows = lines
      .map((line) =>
        line
          .split(cand.sep)
          .map((cell) => cell.trim())
          .filter((c, i, arr) => !(i === 0 && c === '' && arr.length > 1))
      )
      .filter((cells) => cells.length >= cand.minCols && cells.some((c) => c.length > 0));

    if (rows.length >= 2) {
      const detected = detectColumnMappings(rows);
      const mappedUseful = detected.mappings.filter(
        (m) => m.mappedField === 'fullName' || m.mappedField === 'email' || m.mappedField === 'firstName'
      );
      if (detected.hasHeaderRow && mappedUseful.length >= 1) {
        return rows;
      }
    }
  }
  return null;
}

function looksLikePersonNameOnly(text: string): boolean {
  const clean = text.replace(/^\d+[.):\-]\s*/, '').replace(/^[-•*]\s*/, '').trim();
  if (clean.length < 4 || clean.length > 65) return false;
  if (/[@\d:/\\?=]/.test(clean)) return false;
  if (isLikelyHeaderOrNoiseLine(clean)) return false;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  // Every word should look like a name token (letters, apostrophe, hyphen, dot initial)
  return words.every((w) => /^[A-Za-z][A-Za-z'.-]{0,24}$/.test(w));
}

function parseSingleParticipantLine(
  rawLine: string,
  defaults: NormalizeParticipantDefaults
): MfmParticipantRecord | null {
  const line = rawLine.trim();
  if (isLikelyHeaderOrNoiseLine(line)) return null;

  const clean = line.replace(/^\d+[.):\-]\s*/, '').replace(/^[-•*]\s*/, '').trim();
  if (!clean || clean.length < 3) return null;

  // Normalize common OCR email typos (e.g. "john @gmail . com" -> "john@gmail.com")
  const normalizedEmailLine = clean
    .replace(/\s*@\s*/g, '@')
    .replace(/@([A-Za-z0-9-]+)\s*\.\s*(com|org|net|ng|edu|gov|io|co|uk)\b/gi, '@$1.$2');

  // 1. Delimited row (pipe, tab, semicolon, or multi-space)
  const sep = normalizedEmailLine.includes('|')
    ? '|'
    : normalizedEmailLine.includes('\t')
    ? '\t'
    : normalizedEmailLine.includes(';')
    ? ';'
    : /\s{2,}/.test(normalizedEmailLine)
    ? /\s{2,}/
    : normalizedEmailLine.includes(',')
    ? ','
    : null;

  if (sep) {
    const parts = normalizedEmailLine
      .split(sep)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const draft: Partial<MfmParticipantRecord> = {};
      for (const p of parts) {
        if (/^\d{1,4}$/.test(p)) continue; // skip serial number
        if (!draft.email && isValidMfmEmail(p)) {
          draft.email = p.toLowerCase();
        } else if (!draft.phone && /^\+?[\d\s\-().]{7,20}$/.test(p) && p.replace(/\D/g, '').length >= 7) {
          draft.phone = p;
        } else if (!draft.gender && /^(male|female|m|f)$/i.test(p)) {
          draft.gender = p;
        } else if (!draft.registrationNumber && /^[A-Z]{2,6}[-/]\d{2,}/i.test(p)) {
          draft.registrationNumber = p;
        } else if (!draft.fullName && /[A-Za-z]{2,}/.test(p)) {
          draft.fullName = p;
        } else if (!draft.department && /[A-Za-z]{2,}/.test(p)) {
          draft.department = p;
        } else if (!draft.organisation && /[A-Za-z]{2,}/.test(p)) {
          draft.organisation = p;
        }
      }
      if (draft.fullName || draft.email) {
        return normalizeExtractedParticipant(draft, defaults);
      }
    }
  }

  // 2. Inline email anywhere in the line
  const emailMatch = normalizedEmailLine.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = normalizedEmailLine.match(/(?:\+?\d[\d\s\-().]{6,18}\d)/);
  if (emailMatch) {
    let remainder = normalizedEmailLine
      .replace(emailMatch[0], ' ')
      .replace(phoneMatch ? phoneMatch[0] : '', ' ')
      .replace(/[<>()\[\]|;,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // Strip trailing dash/slash noise
    remainder = remainder.replace(/^[-–—/\s]+|[-–—/\s]+$/g, '').trim();
    return normalizeExtractedParticipant(
      {
        fullName: remainder,
        email: emailMatch[0].toLowerCase(),
        phone: phoneMatch ? phoneMatch[0].trim() : '',
      },
      defaults
    );
  }

  return null;
}

/**
 * Deterministic parser converting raw text extracted by PDF.js, Tesseract.js,
 * or Mammoth.js into structured participant records. Never invents missing fields.
 */
export function parseParticipantsFromExtractedText(
  rawText: string,
  defaults: NormalizeParticipantDefaults & { ocrConfidence?: number }
): MfmParticipantRecord[] {
  const text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!text.trim()) return [];

  const allLines = text.split('\n').map((l) => l.trim());
  const nonEmptyLines = allLines.filter(Boolean);
  const results: MfmParticipantRecord[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (rec: MfmParticipantRecord) => {
    const emailKey = (rec.email || '').trim().toLowerCase();
    const nameKey = (rec.fullName || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const key = emailKey ? `em:${emailKey}` : nameKey ? `nm:${nameKey}` : '';
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);

    if (typeof defaults.ocrConfidence === 'number' && defaults.ocrConfidence < 1) {
      rec.confidenceScore = Math.min(rec.confidenceScore ?? 1, Number(defaults.ocrConfidence.toFixed(2)));
      if (defaults.ocrConfidence < 0.72) {
        const warn = `Low OCR confidence (${Math.round(defaults.ocrConfidence * 100)}%). Please verify spelling manually.`;
        if (!rec.extractionWarnings.includes(warn)) rec.extractionWarnings.push(warn);
        if (rec.status === 'extracted') rec.status = 'needs_review';
      }
    }
    results.push(rec);
  };

  // Strategy 1: Headered tabular text (from PDF.js / Mammoth / OCR table output)
  const matrix = tryBuildMatrixFromTextLines(nonEmptyLines);
  if (matrix) {
    const detected = detectColumnMappings(matrix);
    const extracted = extractParticipantsFromMatrix(
      matrix,
      detected.mappings,
      detected.headerRowIndex,
      defaults
    );
    for (const r of extracted) pushUnique(r);
  }

  // Strategy 2: Key-value registration blocks (e.g. "Full Name: ...\nEmail: ...")
  if (results.length === 0) {
    const kv = parseKeyValueLines(allLines, defaults);
    for (const r of kv) pushUnique(r);
  }

  // Strategy 3: Line-by-line delimited or inline-email entries
  if (results.length === 0) {
    for (const line of nonEmptyLines) {
      const parsed = parseSingleParticipantLine(line, defaults);
      if (parsed) pushUnique(parsed);
    }
  }

  // Strategy 4: Name-only attendance list fallback (common for photographed paper sheets)
  if (results.length === 0) {
    const numberedLines = nonEmptyLines.filter((l) => /^\d+[.):\-]\s*[A-Za-z]/.test(l));
    const candidateLines = numberedLines.length >= 2 ? numberedLines : nonEmptyLines;
    for (const line of candidateLines) {
      if (looksLikePersonNameOnly(line)) {
        const cleanName = line.replace(/^\d+[.):\-]\s*/, '').replace(/^[-•*]\s*/, '').trim();
        const rec = normalizeExtractedParticipant({ fullName: cleanName }, defaults);
        if (!rec.extractionWarnings.some((w) => w.includes('No email address'))) {
          rec.extractionWarnings.push('No email address found (verify or add manually if emailing certificate).');
        }
        rec.status = 'needs_review';
        pushUnique(rec);
      }
    }
  }

  return results;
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

  const isNode = typeof Buffer !== 'undefined' && typeof process !== 'undefined' && Boolean(process.versions?.node);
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
  const participants: MfmParticipantRecord[] = [];
  let extractionMethod = 'mammoth_text_parser';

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

  // Upscale smaller photos so Tesseract sees crisp glyphs (~1600–2600px wide)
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

  // Convert to grayscale luminance & build histogram for percentile contrast stretch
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

  // Compute global mean threshold for binarized mode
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
        : // Auto mode: crisp grayscale with slight shadow lift
          stretched[i] > 215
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
// Shared Tesseract.js OCR Worker Helper (Browser-Side, Zero API Key)
// ------------------------------------------------------------------
async function runTesseractOcrOnCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: (pct: number) => void
): Promise<{ text: string; confidence: number }> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m?.progress === 'number') {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });
  try {
    const result = await worker.recognize(canvas);
    const text = String(result?.data?.text || '');
    const conf = typeof result?.data?.confidence === 'number' ? result.data.confidence / 100 : 0.75;
    return { text, confidence: Math.max(0, Math.min(1, conf)) };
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
  const seenKeys = new Set<string>();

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

    const { text, confidence } = await runTesseractOcrOnCanvas(processed, (ocrPct) => {
      options.onProgress?.({
        stage: 'ocr',
        percent: Math.min(99, basePct + Math.round((ocrPct / 100) * (100 / Math.max(1, files.length)))),
        currentItem: i + 1,
        totalItems: files.length,
        fileName: file.name,
        message: `Image ${i + 1} of ${files.length}: recognizing text (${ocrPct}%)...`,
      });
    });

    allTextParts.push(`--- ${file.name} ---\n${text.trim()}`);
    if (confidence < 0.65) {
      warnings.push(`"${file.name}" had low OCR legibility (${Math.round(confidence * 100)}%). Review text manually below.`);
    }

    const parsed = parseParticipantsFromExtractedText(text, {
      ...defaults,
      source: 'image',
      sourceFileName: file.name,
      ocrConfidence: confidence,
    });
    for (const p of parsed) {
      const k = p.email ? `em:${p.email}` : `nm:${p.fullName.toLowerCase()}`;
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        allParticipants.push(p);
      }
    }
  }

  options.onProgress?.({
    stage: 'done',
    percent: 100,
    currentItem: files.length,
    totalItems: files.length,
    message: `OCR complete: extracted ${allParticipants.length} participant${allParticipants.length === 1 ? '' : 's'} from ${files.length} image${files.length === 1 ? '' : 's'}.`,
  });

  return {
    source: 'image',
    fileName: files.length === 1 ? files[0].name : `${files.length} uploaded images`,
    extractionMethod: `tesseract_js_ocr_${preprocessMode}`,
    participants: allParticipants,
    rawText: allTextParts.join('\n\n'),
    pagesProcessed: files.length,
    ocrPagesCount: files.length,
    warnings,
  };
}

// ------------------------------------------------------------------
// PDF Extraction via PDF.js + Automatic Tesseract.js OCR for Scanned Pages
// ------------------------------------------------------------------
async function loadPdfJsBrowser(): Promise<any> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  return pdfjsLib;
}

function reconstructLinesFromPdfTextItems(items: any[]): string[] {
  const positioned = items
    .filter((it) => it && typeof it.str === 'string' && it.str.trim().length > 0)
    .map((it) => ({
      str: String(it.str).trim(),
      x: Array.isArray(it.transform) ? Number(it.transform[4] || 0) : 0,
      y: Array.isArray(it.transform) ? Number(it.transform[5] || 0) : 0,
      w: Number(it.width || 0),
    }));

  if (positioned.length === 0) return [];

  // Sort top-to-bottom (higher Y first in PDF coords), then left-to-right
  positioned.sort((a, b) => (Math.abs(a.y - b.y) > 4 ? b.y - a.y : a.x - b.x));

  const rows: Array<typeof positioned> = [];
  for (const item of positioned) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= 4.5) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd = -1;
    for (const token of row) {
      if (prevEnd >= 0) {
        const gap = token.x - prevEnd;
        line += gap > 18 ? ' | ' : ' ';
      }
      line += token.str;
      prevEnd = token.x + Math.max(token.w, token.str.length * 4);
    }
    return line.trim();
  });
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
  const allParticipants: MfmParticipantRecord[] = [];
  const seenKeys = new Set<string>();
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
      message: `Page ${pageNum} of ${totalPages}: inspecting embedded PDF text...`,
    });

    const page = await pdf.getPage(pageNum);
    let pageText = '';
    let pageConfidence = 1;

    if (!options.forceOcr) {
      const content = await page.getTextContent();
      const lines = reconstructLinesFromPdfTextItems(content.items || []);
      pageText = lines.join('\n').trim();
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
        message: `Page ${pageNum} of ${totalPages}: scanned page detected — rendering for Tesseract.js OCR...`,
      });

      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const enhanced = await preprocessImageCanvasForOcr(canvas, options.preprocessMode || 'auto');
        const ocr = await runTesseractOcrOnCanvas(enhanced, (ocrPct) => {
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
        pageConfidence = ocr.confidence;
        if (ocr.confidence < 0.65) {
          warnings.push(`Page ${pageNum} had low OCR confidence (${Math.round(ocr.confidence * 100)}%). Review carefully.`);
        }
      }
    }

    if (pageText) {
      pageTextBlocks.push(`--- Page ${pageNum} ---\n${pageText}`);
      const pageRecords = parseParticipantsFromExtractedText(pageText, {
        ...defaults,
        source: 'pdf',
        sourceFileName: file.name,
        ocrConfidence: isScannedPage ? pageConfidence : undefined,
      });
      for (const rec of pageRecords) {
        const key = rec.email ? `em:${rec.email}` : `nm:${rec.fullName.toLowerCase().replace(/\s+/g, ' ')}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          allParticipants.push(rec);
        }
      }
    }
  }

  options.onProgress?.({
    stage: 'done',
    percent: 100,
    currentItem: totalPages,
    totalItems: totalPages,
    fileName: file.name,
    message: `PDF complete (${totalPages} page${totalPages === 1 ? '' : 's'}, ${ocrPagesCount} OCR): found ${allParticipants.length} participant${allParticipants.length === 1 ? '' : 's'}.`,
  });

  const extractionMethod =
    ocrPagesCount === 0
      ? 'pdfjs_text_extraction'
      : ocrPagesCount === totalPages
      ? 'pdfjs_tesseract_ocr'
      : 'pdfjs_hybrid_text_and_ocr';

  return {
    source: 'pdf',
    fileName: file.name,
    extractionMethod,
    participants: allParticipants,
    rawText: pageTextBlocks.join('\n\n'),
    pagesProcessed: totalPages,
    ocrPagesCount,
    warnings,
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
