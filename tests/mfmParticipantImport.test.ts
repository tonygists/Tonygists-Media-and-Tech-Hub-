import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
} from 'docx';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  computeExtractionSummary,
  detectColumnMappings,
  detectParticipantDuplicates,
  extractFromDocxBytes,
  extractParticipantsFromMatrix,
  normalizeExtractedParticipant,
  parseSpreadsheetBytesToMatrix,
} from '../src/lib/mfmParticipantExtractor';
import {
  buildParticipantsCsvString,
  buildParticipantsDocxBytes,
  buildParticipantsPdfBytes,
} from '../src/lib/mfmParticipantExports';
import {
  handleMfmCertificateRequestCore,
  type MfmStoreAdapter,
} from '../src/lib/workerMfmCertificateRoutes';
import type {
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmParticipantImportBatch,
  MfmParticipantRecord,
  MfmTrainingProgramme,
} from '../src/types';

function createInMemoryStore(): MfmStoreAdapter {
  const certs: MfmCertificateRecord[] = [];
  const trainings: MfmTrainingProgramme[] = [];
  const emails: MfmCertificateEmailLog[] = [];
  const audits: MfmCertificateAuditLog[] = [];
  const participants: MfmParticipantRecord[] = [];
  const importBatches: MfmParticipantImportBatch[] = [];

  return {
    listCertificates: async () => [...certs],
    getCertificateById: async (id) => certs.find((c) => c.id === id) || null,
    findCertificateByTokenOrNumber: async (t) =>
      certs.find((c) => c.verificationToken === t || c.certificateNumber === t) || null,
    saveCertificate: async (c) => {
      const i = certs.findIndex((x) => x.id === c.id);
      if (i >= 0) certs[i] = c;
      else certs.unshift(c);
    },
    deleteCertificate: async (id) => {
      const idx = certs.findIndex((c) => c.id === id);
      if (idx < 0) return false;
      certs.splice(idx, 1);
      return true;
    },
    listTrainings: async () => [...trainings],
    getTrainingById: async (id) => trainings.find((t) => t.id === id) || null,
    saveTraining: async (t) => {
      const i = trainings.findIndex((x) => x.id === t.id);
      if (i >= 0) trainings[i] = t;
      else trainings.unshift(t);
    },
    listEmails: async () => [...emails],
    getEmailById: async (id) => emails.find((e) => e.id === id) || null,
    saveEmail: async (e) => {
      const i = emails.findIndex((x) => x.id === e.id);
      if (i >= 0) emails[i] = e;
      else emails.unshift(e);
    },
    listAuditLogs: async () => [...audits],
    appendAuditLog: async (a) => {
      audits.unshift(a);
    },
    listParticipants: async () => [...participants],
    getParticipantById: async (id) => participants.find((p) => p.id === id) || null,
    saveParticipant: async (p) => {
      const i = participants.findIndex((x) => x.id === p.id);
      if (i >= 0) participants[i] = p;
      else participants.unshift(p);
    },
    deleteParticipant: async (id) => {
      const idx = participants.findIndex((p) => p.id === id);
      if (idx < 0) return false;
      participants.splice(idx, 1);
      return true;
    },
    listImportBatches: async () => [...importBatches],
    getImportBatchById: async (id) => importBatches.find((b) => b.id === id) || null,
    saveImportBatch: async (b) => {
      const i = importBatches.findIndex((x) => x.id === b.id);
      if (i >= 0) importBatches[i] = b;
      else importBatches.unshift(b);
    },
  };
}

test('auto-detects arbitrary Excel columns and leaves missing fields blank', () => {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['S/N', 'Department', 'Email Address', 'Participant Full Name', 'Mobile'],
    ['1', 'IT Support', 'ada@example.com', 'Ada Okafor', '+2348012345678'],
    ['2', 'Media', '', 'Bola Adeyemi', ''],
  ]);
  XLSX.utils.book_append_sheet(wb, sheet, 'Attendees');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));

  const parsed = parseSpreadsheetBytesToMatrix(bytes);
  assert.deepEqual(parsed.sheetNames, ['Attendees']);

  const detected = detectColumnMappings(parsed.matrix);
  assert.equal(detected.hasHeaderRow, true);
  assert.equal(detected.mappings[0].mappedField, 'ignore');
  assert.equal(detected.mappings[1].mappedField, 'department');
  assert.equal(detected.mappings[2].mappedField, 'email');
  assert.equal(detected.mappings[3].mappedField, 'fullName');
  assert.equal(detected.mappings[4].mappedField, 'phone');

  const rows = extractParticipantsFromMatrix(
    parsed.matrix,
    detected.mappings,
    detected.headerRowIndex,
    { source: 'xlsx', trainingTitle: 'Cloud Bootcamp 2026' }
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].fullName, 'Ada Okafor');
  assert.equal(rows[0].email, 'ada@example.com');
  assert.equal(rows[0].organisation, ''); // never invented
  assert.equal(rows[1].email, '');
  assert.equal(rows[1].status, 'needs_review');
});

test('extracts participant records from genuine Word (.docx) table', async () => {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun('Training Attendance Sheet')] }),
          new Table({
            rows: [
              new TableRow({
                children: ['Full Name', 'Email', 'Phone', 'Organisation'].map(
                  (h) => new TableCell({ children: [new Paragraph(h)] })
                ),
              }),
              new TableRow({
                children: ['Chinedu Eze', 'chinedu@example.com', '08090001122', 'MFM HQ'].map(
                  (v) => new TableCell({ children: [new Paragraph(v)] })
                ),
              }),
              new TableRow({
                children: ['Grace Bello', 'grace@example.org', '', 'Yaba Unit'].map(
                  (v) => new TableCell({ children: [new Paragraph(v)] })
                ),
              }),
            ],
          }),
        ],
      },
    ],
  });
  const docxBytes = new Uint8Array(await Packer.toBuffer(doc));
  const result = await extractFromDocxBytes(docxBytes, {
    source: 'docx',
    sourceFileName: 'attendance.docx',
    trainingTitle: 'Digital Media Summit',
  });

  assert.equal(result.usedTableExtraction, true);
  assert.equal(result.tablesFound, 1);
  assert.equal(result.participants.length, 2);
  assert.equal(result.participants[0].fullName, 'Chinedu Eze');
  assert.equal(result.participants[0].email, 'chinedu@example.com');
  assert.equal(result.participants[0].organisation, 'MFM HQ');
  assert.equal(result.participants[1].phone, '');
});

test('extracts participant records from DOCX delimited paragraph lines', async () => {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph('1. Samuel Okonkwo | samuel@example.com | +2348022223333'),
          new Paragraph('2. Ruth Martins | ruth@example.com'),
        ],
      },
    ],
  });
  const docxBytes = new Uint8Array(await Packer.toBuffer(doc));
  const result = await extractFromDocxBytes(docxBytes, { source: 'docx' });
  assert.equal(result.participants.length, 2);
  assert.equal(result.participants[0].email, 'samuel@example.com');
  assert.equal(result.participants[1].fullName, 'Ruth Martins');
});

test('smart duplicate detection flags exact matches and similar names without auto-deleting', () => {
  const existing = [
    normalizeExtractedParticipant(
      {
        id: 'ex_1',
        fullName: 'Emeka Daniel Nwosu',
        email: 'emeka@example.com',
        registrationNumber: 'REG-100',
        trainingTitle: 'IT Bootcamp',
        status: 'approved',
      },
      { source: 'manual' }
    ),
  ];

  const incoming = [
    normalizeExtractedParticipant(
      { fullName: 'Emeka Nwosu', email: 'emeka@example.com', trainingTitle: 'IT Bootcamp' },
      { source: 'csv' }
    ),
    normalizeExtractedParticipant(
      { fullName: 'Emeka Daniel Nwosu Jr', email: 'different@example.com', trainingTitle: 'IT Bootcamp' },
      { source: 'csv' }
    ),
    normalizeExtractedParticipant(
      { fullName: 'Unique Person', email: 'unique@example.com', trainingTitle: 'IT Bootcamp' },
      { source: 'csv' }
    ),
  ];

  const checked = detectParticipantDuplicates(incoming, existing, []);
  assert.equal(checked[0].duplicateType, 'exact_email');
  assert.equal(checked[1].duplicateType, 'similar_name');
  assert.equal(checked[1].duplicateAction, 'keep_review'); // NOT skipped or deleted
  assert.equal(checked[2].duplicateType, 'none');

  const summary = computeExtractionSummary(checked);
  assert.equal(summary.totalDetected, 3);
  assert.equal(summary.duplicateRecords, 2);
  assert.equal(summary.successfullyExtracted, 1);
});

test('participant export builders generate valid CSV, PDF, and editable DOCX', async () => {
  const sample = [
    normalizeExtractedParticipant(
      {
        fullName: 'Tunde Balogun',
        email: 'tunde@example.com',
        phone: '+2348055556666',
        organisation: 'MFM HQ',
        department: 'Digital Innovation',
        trainingTitle: 'Cybersecurity Basics',
        status: 'approved',
      },
      { source: 'xlsx' }
    ),
  ];

  const csv = buildParticipantsCsvString(sample);
  assert.ok(csv.startsWith('\uFEFFFull Name,'));
  assert.ok(csv.includes('Tunde Balogun'));
  assert.ok(csv.includes('tunde@example.com'));

  const pdfBytes = buildParticipantsPdfBytes(sample, { title: 'Test Register' });
  const pdfHead = new TextDecoder().decode(pdfBytes.slice(0, 7));
  assert.equal(pdfHead, '%PDF-1.');

  const docxBytes = await buildParticipantsDocxBytes(sample, { title: 'Test Register' });
  const zip = await JSZip.loadAsync(docxBytes);
  const docXml = await zip.file('word/document.xml')?.async('text');
  assert.ok(docXml && docXml.includes('Tunde Balogun'));
  assert.ok(docXml && docXml.includes('Digital Innovation'));
});

test('participant API enforces 401 auth gate and handles bulk-save duplicate strategies', async () => {
  const store = createInMemoryStore();

  const unauthRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/participants',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: async () => ({ isAdmin: false, isSuperAdmin: false, actor: 'anon', role: 'anonymous' as const }),
    store,
    resendConfigured: false,
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(unauthRes?.status, 401);

  const authAdmin = async () => ({
    isAdmin: true,
    isSuperAdmin: true,
    actor: 'tonygists@gmail.com',
    role: 'super_admin' as const,
  });

  // First save creates 1 participant
  const save1 = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/participants/bulk-save',
    searchParams: new URLSearchParams(),
    body: {
      source: 'csv',
      sourceFileName: 'batch1.csv',
      duplicateStrategy: 'skip',
      trainingTitle: 'Digital Innovation 2026',
      participants: [
        { fullName: 'Ngozi Umeh', email: 'ngozi@example.com', phone: '08011112222' },
      ],
    },
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(save1?.status, 201);
  const d1: any = await save1?.json();
  assert.equal(d1.savedCount, 1);

  // Second save with skip ignores duplicate
  const save2 = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/participants/bulk-save',
    searchParams: new URLSearchParams(),
    body: {
      source: 'csv',
      duplicateStrategy: 'skip',
      trainingTitle: 'Digital Innovation 2026',
      participants: [
        { fullName: 'Ngozi Umeh', email: 'ngozi@example.com', department: 'Media' },
      ],
    },
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  const d2: any = await save2?.json();
  assert.equal(d2.savedCount, 0);
  assert.equal(d2.skippedCount, 1);

  // Third save with update enriches existing record
  const save3 = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/participants/bulk-save',
    searchParams: new URLSearchParams(),
    body: {
      source: 'csv',
      duplicateStrategy: 'update',
      trainingTitle: 'Digital Innovation 2026',
      participants: [
        { fullName: 'Ngozi Umeh', email: 'ngozi@example.com', department: 'Media' },
      ],
    },
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  const d3: any = await save3?.json();
  assert.equal(d3.updatedCount, 1);
  assert.equal(d3.updated[0].department, 'Media');
});

test('health endpoint enforces auth and returns live counts and route flags', async () => {
  const store = createInMemoryStore();
  const unauthRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/health',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: async () => ({
      isAdmin: false,
      isSuperAdmin: false,
      actor: 'anon',
      role: 'anonymous' as const,
      code: 'AUTH_MISSING_TOKEN',
    }),
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(unauthRes?.status, 401);

  const authRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/health',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: async () => ({
      isAdmin: true,
      isSuperAdmin: true,
      actor: 'tonygists@gmail.com',
      role: 'super_admin' as const,
    }),
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    env: {},
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(authRes?.status, 200);
  const body: any = await authRes?.json();
  assert.equal(body.success, true);
  assert.equal(body.status, 'healthy');
  assert.equal(body.runtime, 'cloudflare');
  assert.equal(body.database.connected, true);
  assert.equal(body.routes.participants, true);
  assert.equal(body.routes.importBatches, true);
  assert.equal(body.routes.extractDocument, true);
  assert.equal(body.routes.formsSync, true);
  assert.equal(body.services.emailConfigured, false);
  assert.equal(body.services.openSourceExtraction, true);
  assert.equal(body.services.localOcrEngine, 'pdfjs+tesseract+mammoth+xlsx');
  assert.equal('geminiOcrConfigured' in body.services, false);
  assert.equal('tonyGistsFormsConfigured' in body.services, false);
});

test('worker-native extract-document, forms routes, and 404 operate with zero Gemini or Forms API keys', async () => {
  const store = createInMemoryStore();
  const authAdmin = async () => ({
    isAdmin: true,
    isSuperAdmin: true,
    actor: 'tonygists@gmail.com',
    role: 'super_admin' as const,
  });

  // Unauthenticated extract-document -> 401
  const unauthExtract = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/extract-document',
    searchParams: new URLSearchParams(),
    body: { fileName: 'test.exe', base64Data: 'AAAA' },
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: async () => ({
      isAdmin: false,
      isSuperAdmin: false,
      actor: 'anon',
      role: 'anonymous' as const,
    }),
    store,
    resendConfigured: false,
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(unauthExtract?.status, 401);

  // Authenticated unsupported file -> 400
  const badExtract = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/extract-document',
    searchParams: new URLSearchParams(),
    body: { fileName: 'notes.exe', mimeType: 'application/octet-stream', base64Data: 'AAAA' },
    origin: 'http://localhost:3000',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    env: {},
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(badExtract?.status, 400);

  // PDF upload WITHOUT GEMINI_API_KEY -> succeeds with clientOcrRequired: true (no 503 Gemini error!)
  const pdfValidate = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/extract-document',
    searchParams: new URLSearchParams(),
    body: {
      fileName: 'attendees.pdf',
      mimeType: 'application/pdf',
      base64Data: Buffer.from('%PDF-1.4\n%test').toString('base64'),
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    env: {},
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(pdfValidate?.status, 200);
  const pdfValidateBody: any = await pdfValidate?.json();
  assert.equal(pdfValidateBody.success, true);
  assert.equal(pdfValidateBody.clientOcrRequired, true);
  assert.equal(pdfValidateBody.extractionMethod, 'client_pdfjs_tesseract');

  // Forms list without API key -> externalApiDisabled: true, zero fake forms, no secret error
  const formsList = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/forms/list',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    env: {},
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(formsList?.status, 200);
  const formsBody: any = await formsList?.json();
  assert.equal(formsBody.configured, false);
  assert.equal(formsBody.externalApiDisabled, true);
  assert.deepEqual(formsBody.forms, []);

  // Forms submissions without API key -> externalApiDisabled: true, zero fake rows
  const formsSubs = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/forms/submissions',
    searchParams: new URLSearchParams(),
    body: { formUrlOrSlug: 'https://forms.tonygists.name.ng/f/training-bootcamp-registration' },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    env: {},
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(formsSubs?.status, 200);
  const subsBody: any = await formsSubs?.json();
  assert.equal(subsBody.configured, false);
  assert.equal(subsBody.externalApiDisabled, true);
  assert.deepEqual(subsBody.participants, []);

  // Unknown route -> structured 404 with code, path, method, runtime
  const missingRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/does-not-exist',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: authAdmin,
    store,
    resendConfigured: false,
    runtime: 'cloudflare',
    sendEmail: async () => ({ success: false, provider: 'none' }),
  });
  assert.equal(missingRes?.status, 404);
  const missingBody: any = await missingRes?.json();
  assert.equal(missingBody.code, 'ENDPOINT_NOT_FOUND');
  assert.equal(missingBody.path, '/api/mfm-certificates/does-not-exist');
  assert.equal(missingBody.method, 'GET');
  assert.equal(missingBody.runtime, 'cloudflare');
});

test('Mammoth.js extracts real DOCX tables and deterministic parser handles OCR text without Gemini', async () => {
  const { extractDocxWithMammoth, parseParticipantsFromExtractedText } = await import(
    '../src/lib/mfmClientDocumentExtractor'
  );

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph('MFM Digital Innovation Attendance Register'),
          new Table({
            rows: [
              new TableRow({
                children: ['Full Name', 'Email Address', 'Phone', 'Department'].map(
                  (h) => new TableCell({ children: [new Paragraph(h)] })
                ),
              }),
              new TableRow({
                children: ['Esther Adebola', 'esther@example.org', '+2348033334444', 'Media'].map(
                  (v) => new TableCell({ children: [new Paragraph(v)] })
                ),
              }),
              new TableRow({
                children: ['Daniel Ojo', 'daniel.ojo@example.com', '08077778888', 'Engineering'].map(
                  (v) => new TableCell({ children: [new Paragraph(v)] })
                ),
              }),
            ],
          }),
        ],
      },
    ],
  });
  const docxBytes = new Uint8Array(await Packer.toBuffer(doc));
  const mRes = await extractDocxWithMammoth(docxBytes, {
    source: 'docx',
    fileName: 'mammoth-attendance.docx',
    trainingTitle: 'Digital Innovation 2026',
  });
  assert.equal(mRes.extractionMethod, 'mammoth_table_parser');
  assert.equal(mRes.participants.length, 2);
  assert.equal(mRes.participants[0].fullName, 'Esther Adebola');
  assert.equal(mRes.participants[0].email, 'esther@example.org');
  assert.equal(mRes.participants[1].department, 'Engineering');

  // OCR text with header noise, spacing glitches around @, and page markers
  const ocrSample = [
    'MOUNTAIN OF FIRE AND MIRACLES MINISTRIES',
    'Attendance Sheet',
    'Page 1 of 2',
    '1. Deborah Akande | deborah @example . com | +2348011119999',
    '2. Victor Chukwu | victor.chukwu@example.org | 08022228888',
    'Signature: _______________',
  ].join('\n');
  const parsedOcr = parseParticipantsFromExtractedText(ocrSample, {
    source: 'image',
    ocrConfidence: 0.68,
    trainingTitle: 'Bootcamp 2026',
  });
  assert.equal(parsedOcr.length, 2);
  assert.equal(parsedOcr[0].fullName, 'Deborah Akande');
  assert.equal(parsedOcr[0].email, 'deborah@example.com');
  assert.equal(parsedOcr[0].status, 'needs_review'); // flagged low OCR confidence honestly
  assert.equal(parsedOcr[1].email, 'victor.chukwu@example.org');

  // Name-only attendance list fallback (never fabricates emails)
  const namesOnly = [
    'Attendance List',
    '1. Grace Oluwatobi',
    '2. Samuel Ibrahim',
  ].join('\n');
  const parsedNames = parseParticipantsFromExtractedText(namesOnly, { source: 'image' });
  assert.equal(parsedNames.length, 2);
  assert.equal(parsedNames[0].email, '');
  assert.equal(parsedNames[0].status, 'needs_review');
});

test('PDF.js extracts real participant text from a generated PDF without Gemini', async () => {
  const { jsPDF } = await import('jspdf');
  const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { parseParticipantsFromExtractedText } = await import('../src/lib/mfmClientDocumentExtractor');

  const doc = new jsPDF();
  doc.setFontSize(12);
  doc.text('Full Name | Email Address | Phone | Department', 14, 20);
  doc.text('Kemi Adeyinka | kemi.adeyinka@example.org | +2348044445555 | Choir', 14, 32);
  doc.text('Peter Okeke | peter.okeke@example.com | 08066667777 | Technical', 14, 44);
  const pdfBytes = new Uint8Array(doc.output('arraybuffer'));

  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes, useSystemFonts: true });
  const pdf = await loadingTask.promise;
  assert.equal(pdf.numPages, 1);
  const page = await pdf.getPage(1);
  const textContent = await page.getTextContent();
  const extractedText = (textContent.items || [])
    .map((it: any) => String(it.str || ''))
    .join(' ');
  assert.ok(extractedText.includes('Kemi Adeyinka'));
  assert.ok(extractedText.includes('peter.okeke@example.com'));

  // Group lines with our parser (newline-separated rows)
  const lineText = [
    'Full Name | Email Address | Phone | Department',
    'Kemi Adeyinka | kemi.adeyinka@example.org | +2348044445555 | Choir',
    'Peter Okeke | peter.okeke@example.com | 08066667777 | Technical',
  ].join('\n');
  const parsed = parseParticipantsFromExtractedText(lineText, {
    source: 'pdf',
    sourceFileName: 'attendees.pdf',
    trainingTitle: 'Media Summit',
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].fullName, 'Kemi Adeyinka');
  assert.equal(parsed[1].email, 'peter.okeke@example.com');
  assert.equal(parsed[1].department, 'Technical');
});



