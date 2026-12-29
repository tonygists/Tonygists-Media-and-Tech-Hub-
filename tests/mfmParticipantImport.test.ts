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

test('strict email, phone, registration number, dietary, and name validators reject misclassifications', async () => {
  const {
    isValidMfmEmail,
    isValidMfmPhone,
    isLikelyRegistrationNumber,
    isLikelyDietaryOrAllergyText,
    isLikelyPersonNameValue,
  } = await import('../src/lib/mfmCertificateHelpers');

  // Valid emails
  for (const good of [
    'tony@gmail.com',
    'john.doe@yahoo.com',
    'participant@organisation.org',
    'name123@example.com.ng',
  ]) {
    assert.equal(isValidMfmEmail(good), true, `Expected valid email: ${good}`);
  }

  // Invalid emails (never ordinary text, dietary info, names, or phones)
  for (const bad of [
    'harvesters alimosho dinner party',
    'no allergies',
    'dairy, soy',
    'John Michael',
    '08012345678',
    'a@b',
    'foo..bar@gmail.com',
    'foo@-bar.com',
    'not an email@gmail.com',
  ]) {
    assert.equal(isValidMfmEmail(bad), false, `Expected invalid email: ${bad}`);
  }

  // Valid Nigerian & international phones
  for (const good of [
    '08012345678',
    '07012345678',
    '09012345678',
    '+2348012345678',
    '2348012345678',
    '07059959782',
    '07058016223',
    '+44 7911 123456',
  ]) {
    assert.equal(isValidMfmPhone(good), true, `Expected valid phone: ${good}`);
  }

  // Registration numbers & dates must NEVER classify as phones
  for (const bad of ['DPR-2026121', 'DPR-2026120', 'MFM/2026/001', '2026-12-29', '12/29/2026', '12345']) {
    assert.equal(isValidMfmPhone(bad), false, `Expected non-phone: ${bad}`);
  }

  // Registration numbers detected accurately
  assert.equal(isLikelyRegistrationNumber('DPR-2026121'), true);
  assert.equal(isLikelyRegistrationNumber('DPR-2026120'), true);
  assert.equal(isLikelyRegistrationNumber('MFM/2026/001'), true);
  assert.equal(isLikelyRegistrationNumber('07059959782'), false);
  assert.equal(isLikelyRegistrationNumber('+2348012345678'), false);

  // Dietary / allergy detection
  assert.equal(isLikelyDietaryOrAllergyText('no allergies'), true);
  assert.equal(isLikelyDietaryOrAllergyText('dairy, soy'), true);
  assert.equal(isLikelyDietaryOrAllergyText('Vegetarian'), true);
  assert.equal(isLikelyPersonNameValue('John Michael'), true);
  assert.equal(isLikelyPersonNameValue('harvesters alimosho dinner party'), false);
  assert.equal(isLikelyPersonNameValue('no allergies'), false);
  assert.equal(isLikelyPersonNameValue('DPR-2026121'), false);
});

test('semantic cross-field guards reroute misplaced dietary, phone, and reg number values', () => {
  const row = normalizeExtractedParticipant(
    {
      fullName: 'Adaeze Okonkwo',
      email: 'no allergies',
      phone: 'DPR-2026121',
      registrationNumber: '07059959782',
    },
    { source: 'pdf' }
  );
  assert.equal(row.fullName, 'Adaeze Okonkwo');
  assert.equal(row.email, '');
  assert.equal(row.phone, '07059959782');
  assert.equal(row.registrationNumber, 'DPR-2026121');
  assert.equal(row.dietaryRequirements, 'no allergies');
  assert.notEqual(row.status, 'invalid');

  const row2 = normalizeExtractedParticipant(
    {
      fullName: 'Bola Ade',
      email: 'dairy, soy',
    },
    { source: 'pdf' }
  );
  assert.equal(row2.email, '');
  assert.equal(row2.allergies, 'dairy, soy');
  assert.notEqual(row2.status, 'invalid');
});

test('coordinate-based PDF table parser groups wrapped 3-participant rows without splitting or shifting columns', async () => {
  const { extractParticipantsFromPositionedItems } = await import(
    '../src/lib/mfmClientDocumentExtractor'
  );
  type Item = { str: string; x: number; y: number; width: number; height: number; page: number };

  // Simulated 2-line wrapped header + 3 vertically-centered wrapped participant rows
  // Column X positions:
  // Reg No (40), Participant Name (125), Email Address (250), Phone Number (375), Programme Name (465), Dietary Requirements (585)
  const items: Item[] = [
    // Title
    { str: 'Harvesters Alimosho Registration Report', x: 40, y: 30, width: 220, height: 14, page: 1 },
    // 2-line wrapped header
    { str: 'Reg.', x: 40, y: 65, width: 24, height: 10, page: 1 },
    { str: 'Participant', x: 125, y: 65, width: 55, height: 10, page: 1 },
    { str: 'Email', x: 250, y: 65, width: 28, height: 10, page: 1 },
    { str: 'Phone', x: 375, y: 65, width: 32, height: 10, page: 1 },
    { str: 'Programme', x: 465, y: 65, width: 58, height: 10, page: 1 },
    { str: 'Dietary', x: 585, y: 65, width: 38, height: 10, page: 1 },

    { str: 'Number', x: 40, y: 77, width: 38, height: 10, page: 1 },
    { str: 'Name', x: 125, y: 77, width: 30, height: 10, page: 1 },
    { str: 'Address', x: 250, y: 77, width: 40, height: 10, page: 1 },
    { str: 'Number', x: 375, y: 77, width: 38, height: 10, page: 1 },
    { str: 'Name', x: 465, y: 77, width: 30, height: 10, page: 1 },
    { str: 'Requirements', x: 585, y: 77, width: 65, height: 10, page: 1 },

    // Participant 1 (Programme wraps top/bottom around vertically centered anchor)
    { str: 'Harvesters Alimosho', x: 465, y: 102, width: 95, height: 9, page: 1 },
    { str: 'DPR-2026121', x: 40, y: 112, width: 65, height: 9, page: 1 },
    { str: 'John Michael', x: 125, y: 112, width: 65, height: 9, page: 1 },
    { str: 'john@gmail.com', x: 250, y: 112, width: 78, height: 9, page: 1 },
    { str: '08012345678', x: 375, y: 112, width: 65, height: 9, page: 1 },
    { str: 'No allergies', x: 585, y: 112, width: 58, height: 9, page: 1 },
    { str: 'Dinner Party', x: 465, y: 122, width: 58, height: 9, page: 1 },

    // Participant 2 (MISSING email cell — dietary MUST NOT shift left into Email!)
    { str: 'DPR-2026120', x: 40, y: 155, width: 65, height: 9, page: 1 },
    { str: 'Mary James', x: 125, y: 155, width: 60, height: 9, page: 1 },
    { str: '07059959782', x: 375, y: 155, width: 65, height: 9, page: 1 },
    { str: 'Harvesters Alimosho', x: 465, y: 150, width: 95, height: 9, page: 1 },
    { str: 'Dinner Party', x: 465, y: 162, width: 58, height: 9, page: 1 },
    { str: 'No allergies', x: 585, y: 155, width: 58, height: 9, page: 1 },

    // Participant 3 (MISSING email cell + wrapped allergy "Dairy, soy")
    { str: 'DPR-2026119', x: 40, y: 198, width: 65, height: 9, page: 1 },
    { str: 'Peter David', x: 125, y: 198, width: 60, height: 9, page: 1 },
    { str: '07058016223', x: 375, y: 198, width: 65, height: 9, page: 1 },
    { str: 'Harvesters Alimosho', x: 465, y: 192, width: 95, height: 9, page: 1 },
    { str: 'Dinner Party', x: 465, y: 204, width: 58, height: 9, page: 1 },
    { str: 'Dairy, soy', x: 585, y: 198, width: 48, height: 9, page: 1 },

    // Footer
    { str: 'Page 1 of 1', x: 300, y: 260, width: 55, height: 9, page: 1 },
  ];

  const res = extractParticipantsFromPositionedItems(items, {
    source: 'pdf',
    sourceFileName: 'dinner-party.pdf',
  });

  assert.equal(res.usedCoordinateTable, true);
  assert.equal(res.participants.length, 3, 'Must extract EXACTLY 3 participants, never 5');

  const [p1, p2, p3] = res.participants;
  assert.equal(p1.fullName, 'John Michael');
  assert.equal(p1.email, 'john@gmail.com');
  assert.equal(p1.phone, '08012345678');
  assert.equal(p1.registrationNumber, 'DPR-2026121');
  assert.equal(p1.dietaryRequirements, 'No allergies');
  assert.notEqual(p1.status, 'invalid');

  assert.equal(p2.fullName, 'Mary James');
  assert.equal(p2.email, '');
  assert.equal(p2.phone, '07059959782');
  assert.equal(p2.registrationNumber, 'DPR-2026120');
  assert.equal(p2.dietaryRequirements, 'No allergies');
  assert.notEqual(p2.status, 'invalid');

  assert.equal(p3.fullName, 'Peter David');
  assert.equal(p3.email, '');
  assert.equal(p3.phone, '07058016223');
  assert.equal(p3.registrationNumber, 'DPR-2026119');
  assert.equal(p3.dietaryRequirements, 'Dairy, soy');
  assert.notEqual(p3.status, 'invalid');
});

test('real PDF.js coordinate extraction parses 3-participant PDF table and multi-page dedupe accurately', async () => {
  const { jsPDF } = await import('jspdf');
  const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { extractParticipantsFromPositionedItems } = await import(
    '../src/lib/mfmClientDocumentExtractor'
  );

  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(10);
  // Page 1 header
  doc.text('Participant Name', 15, 25);
  doc.text('Email', 75, 25);
  doc.text('Mobile', 145, 25);
  doc.text('Reg Number', 195, 25);
  doc.text('Dietary Requirements', 235, 25);

  // Page 1 rows (3 participants, Mary has no email)
  doc.text('John Michael', 15, 38);
  doc.text('john@gmail.com', 75, 38);
  doc.text('08012345678', 145, 38);
  doc.text('DPR-001', 195, 38);
  doc.text('No allergies', 235, 38);

  doc.text('Mary James', 15, 50);
  doc.text('07012345678', 145, 50);
  doc.text('DPR-002', 195, 50);
  doc.text('Dairy, soy', 235, 50);

  doc.text('Peter David', 15, 62);
  doc.text('peter@gmail.com', 75, 62);
  doc.text('09012345678', 145, 62);
  doc.text('DPR-003', 195, 62);
  doc.text('Vegetarian', 235, 62);

  // Page 2 repeats header and repeats Peter David (duplicate across pages!)
  doc.addPage();
  doc.text('Participant Name', 15, 25);
  doc.text('Email', 75, 25);
  doc.text('Mobile', 145, 25);
  doc.text('Reg Number', 195, 25);
  doc.text('Dietary Requirements', 235, 25);

  doc.text('Peter David', 15, 38);
  doc.text('peter@gmail.com', 75, 38);
  doc.text('09012345678', 145, 38);
  doc.text('DPR-003', 195, 38);
  doc.text('Vegetarian', 235, 38);

  const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
  const pdf = await pdfjsLib.getDocument({ data: pdfBytes, useSystemFonts: true }).promise;
  assert.equal(pdf.numPages, 2);

  const positioned: Array<{ str: string; x: number; y: number; width: number; height: number; page: number }> = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    for (const it of content.items || []) {
      const s = String((it as any).str || '').trim();
      if (!s) continue;
      const tx = (it as any).transform;
      positioned.push({
        str: s,
        x: Number(tx[4] || 0),
        y: vp.height - Number(tx[5] || 0),
        width: Number((it as any).width || s.length * 5),
        height: Number((it as any).height || 10),
        page: p,
      });
    }
  }

  const res = extractParticipantsFromPositionedItems(positioned, {
    source: 'pdf',
    sourceFileName: 'three-participants-multipage.pdf',
  });

  assert.equal(res.participants.length, 3, 'Cross-page duplicate must not inflate count past 3');
  assert.equal(res.participants[0].fullName, 'John Michael');
  assert.equal(res.participants[0].email, 'john@gmail.com');
  assert.equal(res.participants[0].phone, '08012345678');
  assert.equal(res.participants[0].registrationNumber, 'DPR-001');
  assert.equal(res.participants[1].fullName, 'Mary James');
  assert.equal(res.participants[1].email, '');
  assert.equal(res.participants[1].phone, '07012345678');
  assert.equal(res.participants[1].registrationNumber, 'DPR-002');
  assert.equal(res.participants[1].dietaryRequirements, 'Dairy, soy');
  assert.equal(res.participants[2].fullName, 'Peter David');
  assert.equal(res.participants[2].email, 'peter@gmail.com');
  assert.equal(res.participants[2].phone, '09012345678');
  assert.equal(res.participants[2].registrationNumber, 'DPR-003');
  assert.ok(res.participants.every((p) => p.status !== 'invalid'));
});

test('key-value registration blocks map dietary, allergies, and emergency contact separately and prose returns empty', async () => {
  const { parseParticipantsFromExtractedText } = await import(
    '../src/lib/mfmClientDocumentExtractor'
  );

  const kvText = [
    'Full Name: Samuel Adeyemi',
    'Email: samuel.adeyemi@example.org',
    'Phone Number: +2348099887766',
    'Registration Number: DPR-2026201',
    'Dietary Requirements: No allergies',
    'Emergency Contact: Grace Adeyemi 08033445566',
    '',
    'Full Name: Esther Ogunleye',
    'Phone: 07055443322',
    'Reg No: DPR-2026202',
    'Allergies: Dairy, soy',
  ].join('\n');

  const kvRes = parseParticipantsFromExtractedText(kvText, { source: 'pdf' });
  assert.equal(kvRes.length, 2);
  assert.equal(kvRes[0].fullName, 'Samuel Adeyemi');
  assert.equal(kvRes[0].email, 'samuel.adeyemi@example.org');
  assert.equal(kvRes[0].phone, '+2348099887766');
  assert.equal(kvRes[0].registrationNumber, 'DPR-2026201');
  assert.equal(kvRes[0].dietaryRequirements, 'No allergies');
  assert.equal(kvRes[0].emergencyContact, 'Grace Adeyemi 08033445566');
  assert.equal(kvRes[1].fullName, 'Esther Ogunleye');
  assert.equal(kvRes[1].email, '');
  assert.equal(kvRes[1].allergies, 'Dairy, soy');
  assert.equal(kvRes[1].registrationNumber, 'DPR-2026202');

  // Unstructured prose / event flyer must return 0 bogus participants
  const proseText = [
    'Harvesters Alimosho Dinner Party',
    'No allergies noted for general catering service.',
    'Dairy, soy free options are prepared upon arrival.',
  ].join('\n');
  const proseRes = parseParticipantsFromExtractedText(proseText, { source: 'pdf' });
  assert.equal(proseRes.length, 0);
});




