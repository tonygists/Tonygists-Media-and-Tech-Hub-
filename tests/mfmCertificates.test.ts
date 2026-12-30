import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import JSZip from 'jszip';

import type {
  MfmBulkGenerationBatch,
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmTrainingProgramme,
} from '../src/types';
import type { AdminAuthorizationResult } from '../src/lib/firebaseTokenVerifier';
import {
  MFM_OFFICIAL_BRANDING,
  MFM_TOPICS_HEADING,
  MFM_TRAINING_TOPICS,
  buildBulkPreviewFromMatrix,
  buildMfmCertificatesCsv,
  buildMfmDeliveryReportCsv,
  checkMfmVerifyRateLimit,
  formatMfmTrainingTopics,
  parseBulkEmailList,
  parseCsvMatrix,
  parseMfmTrainingTopics,
  validateMfmCertificatePayload,
} from '../src/lib/mfmCertificateHelpers';
import {
  buildBulkMfmCertificatesZip,
  buildMfmCertificatePdfFilename,
  generateMfmCertificatePdfBytes,
} from '../src/lib/mfmCertificatePdf';
import {
  buildBulkMfmCertificatesCombinedZip,
  buildBulkMfmCertificatesDocxZip,
  buildMfmCertificateDocxFilename,
  generateMfmCertificateDocxBytes,
} from '../src/lib/mfmCertificateDocx';
import {
  handleMfmCertificateRequestCore,
  type MfmEmailSenderFn,
  type MfmStoreAdapter,
} from '../src/lib/workerMfmCertificateRoutes';
import { MfmCertificatePreview } from '../src/components/mfm/MfmCertificatePreview';
import { MfmTopicsMultiSelect } from '../src/components/mfm/MfmTopicsMultiSelect';
import { MfmCertificatesPortalView } from '../src/components/views/MfmCertificatesPortalView';
import { MfmBulkEmailGeneratorPanel } from '../src/components/views/admin/MfmBulkEmailGeneratorPanel';

function createMemoryMfmStore(): {
  store: MfmStoreAdapter;
  certificates: Map<string, MfmCertificateRecord>;
  trainings: Map<string, MfmTrainingProgramme>;
  emails: Map<string, MfmCertificateEmailLog>;
  batches: Map<string, MfmBulkGenerationBatch>;
  auditLogs: MfmCertificateAuditLog[];
} {
  const certificates = new Map<string, MfmCertificateRecord>();
  const trainings = new Map<string, MfmTrainingProgramme>();
  const emails = new Map<string, MfmCertificateEmailLog>();
  const batches = new Map<string, MfmBulkGenerationBatch>();
  const auditLogs: MfmCertificateAuditLog[] = [];

  const store: MfmStoreAdapter = {
    async listCertificates() {
      return Array.from(certificates.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },
    async getCertificateById(id: string) {
      return certificates.get(id) || null;
    },
    async findCertificateByTokenOrNumber(tokenOrNumber: string) {
      const clean = String(tokenOrNumber || '').trim();
      if (!clean) return null;
      for (const cert of certificates.values()) {
        if (
          cert.verificationToken === clean ||
          cert.certificateNumber.toUpperCase() === clean.toUpperCase()
        ) {
          return cert;
        }
      }
      return null;
    },
    async saveCertificate(cert: MfmCertificateRecord) {
      certificates.set(cert.id, cert);
    },
    async deleteCertificate(id: string) {
      const existed = certificates.delete(id);
      for (const [eid, email] of emails.entries()) {
        if (email.certificateId === id) emails.delete(eid);
      }
      return existed;
    },
    async listTrainings() {
      return Array.from(trainings.values());
    },
    async getTrainingById(id: string) {
      return trainings.get(id) || null;
    },
    async saveTraining(training: MfmTrainingProgramme) {
      trainings.set(training.id, training);
    },
    async listEmails(certificateId?: string) {
      const all = Array.from(emails.values());
      return certificateId ? all.filter((e) => e.certificateId === certificateId) : all;
    },
    async getEmailById(id: string) {
      return emails.get(id) || null;
    },
    async saveEmail(log: MfmCertificateEmailLog) {
      emails.set(log.id, log);
    },
    async listAuditLogs(limit = 250) {
      return auditLogs.slice(0, limit);
    },
    async appendAuditLog(log: MfmCertificateAuditLog) {
      auditLogs.unshift(log);
    },
    async listBatches() {
      return Array.from(batches.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },
    async getBatchById(id: string) {
      return batches.get(id) || null;
    },
    async saveBatch(batch: MfmBulkGenerationBatch) {
      batches.set(batch.id, batch);
    },
    async lookupDirectoryByEmails(list: string[]) {
      const wanted = new Set(list.map((e) => e.toLowerCase()));
      const sample = [
        { email: 'directory.user@example.org', fullName: 'Chinedu Okonkwo', studentId: 'DIR-009', source: 'registered_user' },
      ];
      return sample.filter((s) => wanted.has(s.email));
    },
  };

  return { store, certificates, trainings, emails, batches, auditLogs };
}

const adminAuthOk = async (): Promise<AdminAuthorizationResult> => ({
  isAdmin: true,
  isSuperAdmin: true,
  role: 'admin',
  actor: 'admin@tonygists.name.ng',
  authMethod: 'firebase_jwt',
});

const unauthRejected = async (): Promise<AdminAuthorizationResult> => ({
  isAdmin: false,
  isSuperAdmin: false,
  role: 'anonymous',
  actor: 'anonymous',
  code: 'AUTH_UNAUTHORIZED',
  reason: 'Authentication required',
});

const noopEmailSender: MfmEmailSenderFn = async () => ({
  success: false,
  provider: 'resend',
  code: 'RESEND_KEY_MISSING',
  error: 'RESEND_API_KEY not configured in test',
});

test('Official MFM branding constants match institutional specification', () => {
  assert.equal(MFM_OFFICIAL_BRANDING.institution, 'MOUNTAIN OF FIRE AND MIRACLES MINISTRIES');
  assert.equal(MFM_OFFICIAL_BRANDING.headquarters, 'INTERNATIONAL HEADQUARTERS');
  assert.equal(MFM_OFFICIAL_BRANDING.address, '13 Olasimbo Street, Onike, Yaba');
  assert.equal(MFM_OFFICIAL_BRANDING.department, 'DIGITAL INNOVATION DEPARTMENT');
  assert.equal(
    MFM_OFFICIAL_BRANDING.poweredBy,
    'Certificate technology powered by Tonygists.'
  );
});

test('Single certificate generation enforces certificate type, cryptographic token, PDF creation, and long-text resilience', async () => {
  const { store, auditLogs } = createMemoryMfmStore();

  // Missing certificateType must fail validation
  const invalidRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Samuel Adebayo',
      studentEmail: 'samuel@example.com',
      trainingTitle: 'Cloud Infrastructure Bootcamp',
      commencementDate: '2026-03-01',
      completionDate: '2026-03-14',
      issueDate: '2026-03-15',
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(invalidRes.status, 400);

  // Valid Certificate of Attendance with long participant name and training title
  const attRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Bartholomew Chukwuemeka Oluwatobiloba-Adeyemi',
      studentEmail: 'bartholomew@example.com',
      trainingTitle:
        'Enterprise Full-Stack Software Architecture, Digital Evangelism Media Workflows and Cybersecurity Operations',
      certificateType: 'attendance',
      commencementDate: '2026-03-01',
      completionDate: '2026-03-14',
      issueDate: '2026-03-15',
      remarks: 'Attended all physical sessions at Headquarters.',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(attRes.status, 201);
  const attData: any = await attRes.json();
  assert.equal(attData.success, true);
  assert.equal(attData.certificate.certificateType, 'attendance');
  assert.match(attData.certificate.certificateNumber, /^MFM-DID-2026-\d{6}$/);
  assert.equal(attData.certificate.verificationToken.length, 32);

  // Valid Certificate of Completion
  const compRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Esther Olaitan Olatunde',
      studentEmail: 'esther@example.com',
      trainingTitle: 'Digital Media & Web Engineering Cohort 4',
      certificateType: 'completion',
      commencementDate: '2026-04-01',
      completionDate: '2026-04-20',
      issueDate: '2026-04-21',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(compRes.status, 201);
  const compData: any = await compRes.json();
  assert.notEqual(
    attData.certificate.certificateNumber,
    compData.certificate.certificateNumber
  );
  assert.notEqual(
    attData.certificate.verificationToken,
    compData.certificate.verificationToken
  );

  // PDF generation & ZIP archive verification
  const pdfBytes = generateMfmCertificatePdfBytes(
    attData.certificate,
    'https://www.tonygists.name.ng'
  );
  const headerText = new TextDecoder().decode(pdfBytes.slice(0, 8));
  assert.ok(headerText.startsWith('%PDF-1.'), `Expected PDF header, got ${headerText}`);
  assert.ok(pdfBytes.length > 2000, 'Generated PDF should contain full graphic content');

  const zipBytes = await buildBulkMfmCertificatesZip(
    [attData.certificate, compData.certificate],
    'https://www.tonygists.name.ng'
  );
  const parsedZip = await JSZip.loadAsync(zipBytes);
  const pdfFiles = Object.keys(parsedZip.files).filter((k) => k.endsWith('.pdf'));
  assert.equal(pdfFiles.length, 2);

  assert.equal(auditLogs.length, 2);
  assert.equal(auditLogs[0].action, 'generated');
});

test('Public verification exposes zero PII, honors revocation/reissue immutability, and rate-limits abuse', async () => {
  const { store, certificates } = createMemoryMfmStore();

  const genRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Grace Nwosu',
      studentEmail: 'grace.private@example.com',
      trainingTitle: 'Data Analytics & Church Operations',
      certificateType: 'completion',
      commencementDate: '2026-02-01',
      completionDate: '2026-02-15',
      issueDate: '2026-02-16',
      remarks: 'Internal confidential admin note',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  const created = ((await genRes.json()) as any).certificate as MfmCertificateRecord;

  // Verify via cryptographic token (simulating QR scan)
  const verifyRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/verify/${encodeURIComponent(created.verificationToken)}`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '10.0.0.42',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(verifyRes.status, 200);
  const verifyJson: any = await verifyRes.json();
  assert.equal(verifyJson.status, 'VALID');
  assert.equal(verifyJson.certificate.studentName, 'Grace Nwosu');
  assert.equal(verifyJson.certificate.studentEmail, undefined);
  assert.equal(verifyJson.certificate.remarks, undefined);
  assert.equal(verifyJson.certificate.createdBy, undefined);

  // Unknown certificate ID -> 404 INVALID
  const invalidVerifyRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/verify/MFM-DID-2026-999999',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '10.0.0.42',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(invalidVerifyRes.status, 404);
  const invalidJson: any = await invalidVerifyRes.json();
  assert.equal(invalidJson.status, 'INVALID');

  // Reissue -> new v2 VALID, old superseded -> public lookup returns REVOKED + replacement ref
  const reissueRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: `/api/mfm-certificates/${created.id}/reissue`,
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Grace Chisom Nwosu',
      reason: 'Added middle name',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(reissueRes.status, 201);
  const reissuedJson: any = await reissueRes.json();
  assert.equal(reissuedJson.certificate.version, 2);
  assert.equal(reissuedJson.certificate.status, 'valid');
  assert.equal(reissuedJson.supersededCertificate.status, 'superseded');

  const oldVerifyAfterReissue = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/verify/${encodeURIComponent(created.certificateNumber)}`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '10.0.0.43',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  const oldVerifyJson: any = await oldVerifyAfterReissue.json();
  assert.equal(oldVerifyJson.status, 'REVOKED');
  assert.equal(
    oldVerifyJson.certificate.supersededByCertificateNumber,
    reissuedJson.certificate.certificateNumber
  );

  // Revoke replacement v2 — row preserved in DB
  const revokeRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: `/api/mfm-certificates/${reissuedJson.certificate.id}/revoke`,
    searchParams: new URLSearchParams(),
    body: { reason: 'Duplicate participant record' },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(revokeRes.status, 200);
  assert.equal(certificates.size, 2); // Neither record was deleted

  const verifyRevoked = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/verify/${encodeURIComponent(
      reissuedJson.certificate.verificationToken
    )}`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '10.0.0.44',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  const verifyRevokedJson: any = await verifyRevoked.json();
  assert.equal(verifyRevokedJson.status, 'REVOKED');
  assert.equal(verifyRevokedJson.certificate.revocationReason, undefined);

  // Verify rate limiter enforces threshold cleanly
  const testIp = `rate-test-${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkMfmVerifyRateLimit(testIp, 3, 60_000).allowed, true);
  }
  const blocked = checkMfmVerifyRateLimit(testIp, 3, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

test('Admin certificate endpoints reject unauthenticated callers with 401', async () => {
  const { store } = createMemoryMfmStore();
  const protectedCalls: Array<{ method: string; path: string }> = [
    { method: 'GET', path: '/api/mfm-certificates' },
    { method: 'GET', path: '/api/mfm-certificates/overview' },
    { method: 'GET', path: '/api/mfm-certificates/export' },
    { method: 'POST', path: '/api/mfm-certificates/generate' },
    { method: 'POST', path: '/api/mfm-certificates/bulk-generate' },
    { method: 'POST', path: '/api/mfm-certificates/cert_123/revoke' },
    { method: 'POST', path: '/api/mfm-certificates/cert_123/reissue' },
  ];

  for (const call of protectedCalls) {
    const res = await handleMfmCertificateRequestCore({
      method: call.method,
      path: call.path,
      searchParams: new URLSearchParams(),
      body: {},
      origin: 'https://www.tonygists.name.ng',
      clientIp: '127.0.0.1',
      corsHeaders: {},
      authorizeAdmin: unauthRejected,
      store,
      sendEmail: noopEmailSender,
      resendConfigured: false,
    });
    assert.equal(res.status, 401, `Expected 401 for ${call.method} ${call.path}`);
  }
});

test('Bulk CSV parsing validates errors, duplicates, batch generation, and CSV export', async () => {
  const csvInput = [
    'Student Name,Student Email,Training Programme Title,Certificate Type,Commencement Date,Completion Date,Issue Date,Remarks',
    'Daniel Ogunleye,daniel@example.com,AI Engineering Workshop,Completion,2026-05-01,2026-05-05,2026-05-06,Top Cohort',
    'Daniel Ogunleye,daniel@example.com,AI Engineering Workshop,Completion,2026-05-01,2026-05-05,2026-05-06,Duplicate row',
    'Broken User,not-an-email,AI Engineering Workshop,UnknownType,2026-05-01,2026-05-05,2026-05-06,',
    ',missing@example.com,AI Engineering Workshop,Attendance,2026-05-01,2026-05-05,2026-05-06,',
  ].join('\n');

  const matrix = parseCsvMatrix(csvInput);
  const previewRows = buildBulkPreviewFromMatrix(matrix, { existingCertificates: [] });

  assert.equal(previewRows.length, 4);
  assert.equal(previewRows[0].isValid, true);
  assert.equal(previewRows[1].isDuplicateInFile, true);
  assert.equal(previewRows[2].isValid, false);
  assert.ok(previewRows[2].errors.length >= 1);
  assert.equal(previewRows[3].isValid, false);

  const { store } = createMemoryMfmStore();
  const bulkRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/bulk-generate',
    searchParams: new URLSearchParams(),
    body: {
      rows: [
        previewRows[0],
        {
          studentName: 'Miriam Bello',
          studentEmail: 'miriam@example.com',
          trainingTitle: 'AI Engineering Workshop',
          certificateType: 'attendance',
          commencementDate: '2026-05-01',
          completionDate: '2026-05-05',
          issueDate: '2026-05-06',
        },
      ],
      sendEmails: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(bulkRes.status, 201);
  const bulkData: any = await bulkRes.json();
  assert.equal(bulkData.generated.length, 2);
  assert.equal(bulkData.failedRows.length, 0);

  const exportedCsv = buildMfmCertificatesCsv(await store.listCertificates());
  assert.ok(exportedCsv.includes('Daniel Ogunleye'));
  assert.ok(exportedCsv.includes('Miriam Bello'));
});

test('Email delivery attaches PDF, records failure logs, and supports admin retry', async () => {
  const { store, emails } = createMemoryMfmStore();
  let shouldSucceed = false;
  let capturedAttachmentCount = 0;
  let capturedSubject = '';

  const mockResendSender: MfmEmailSenderFn = async (params) => {
    capturedSubject = params.subject;
    capturedAttachmentCount = params.attachments.length;
    if (!shouldSucceed) {
      return {
        success: false,
        provider: 'resend',
        code: 'RESEND_SEND_ERROR',
        error: 'Simulated temporary gateway timeout',
        statusCode: 502,
      };
    }
    return {
      success: true,
      provider: 'resend',
      messageId: 'msg_test_999',
    };
  };

  // Generate with immediate email (fails initially)
  const genRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Tunde Balogun',
      studentEmail: 'tunde@example.com',
      trainingTitle: 'Network Systems Security',
      certificateType: 'completion',
      commencementDate: '2026-06-01',
      completionDate: '2026-06-10',
      issueDate: '2026-06-11',
      sendEmail: true,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: mockResendSender,
    resendConfigured: true,
  });

  const genJson: any = await genRes.json();
  assert.equal(capturedSubject, 'Your MFM International Headquarters Training Certificate');
  assert.equal(capturedAttachmentCount, 1);
  assert.equal(genJson.certificate.emailStatus, 'failed');
  assert.equal(genJson.emailResult.sent, false);

  const logs = Array.from(emails.values());
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, 'failed');
  assert.equal(logs[0].attemptCount, 1);

  // Now flip mock to succeed and trigger retry endpoint
  shouldSucceed = true;
  const retryRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: `/api/mfm-certificates/emails/${logs[0].id}/retry`,
    searchParams: new URLSearchParams(),
    body: {},
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: mockResendSender,
    resendConfigured: true,
  });
  assert.equal(retryRes.status, 200);
  const retryJson: any = await retryRes.json();
  assert.equal(retryJson.success, true);
  assert.equal(retryJson.emailLog.status, 'sent');
  assert.equal(retryJson.emailLog.attemptCount, 2);
});

test('SSR rendering of Public Portal and Certificate Preview displays official MFM branding without errors', () => {
  const portalHtml = renderToStaticMarkup(
    React.createElement(MfmCertificatesPortalView, {
      isDarkMode: false,
      initialVerifyQuery: null,
    })
  );
  assert.ok(portalHtml.includes(MFM_OFFICIAL_BRANDING.institution));
  assert.ok(portalHtml.includes(MFM_OFFICIAL_BRANDING.department));
  assert.ok(portalHtml.includes(MFM_OFFICIAL_BRANDING.poweredBy));

  const previewHtml = renderToStaticMarkup(
    React.createElement(MfmCertificatePreview, {
      studentName: 'Samuel Adeyemi',
      trainingTitle: 'Digital Innovation Foundations',
      certificateType: 'completion',
      commencementDate: '2026-01-10',
      completionDate: '2026-01-20',
      issueDate: '2026-01-21',
      certificateNumber: 'MFM-DID-2026-000001',
      verificationUrl: 'https://www.tonygists.name.ng/certificates/verify/sample_token',
      status: 'valid',
    })
  );
  assert.ok(previewHtml.includes('MOUNTAIN OF FIRE AND MIRACLES MINISTRIES'));
  assert.ok(previewHtml.includes('13 Olasimbo Street, Onike, Yaba'));
  assert.ok(previewHtml.includes('Samuel Adeyemi'));
  assert.ok(previewHtml.includes('MFM-DID-2026-000001'));
  assert.ok(previewHtml.includes('/assets/aistudio/3333_e24adf91.png'));
  assert.equal(previewHtml.includes('IHQ DID'), false);
});

test('Authorized admins can delete single or bulk certificates while unauthenticated callers are rejected', async () => {
  const { store, certificates, auditLogs } = createMemoryMfmStore();

  const genA = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Delete Test One',
      studentEmail: 'del1@example.com',
      trainingTitle: 'Introduction to IT',
      certificateType: 'attendance',
      commencementDate: '2026-12-01',
      completionDate: '2026-12-28',
      issueDate: '2026-12-28',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  const certA = ((await genA.json()) as any).certificate as MfmCertificateRecord;

  const genB = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Delete Test Two',
      studentEmail: 'del2@example.com',
      trainingTitle: 'Introduction to IT',
      certificateType: 'completion',
      commencementDate: '2026-12-01',
      completionDate: '2026-12-28',
      issueDate: '2026-12-28',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  const certB = ((await genB.json()) as any).certificate as MfmCertificateRecord;
  assert.equal(certificates.size, 2);

  // Unauthenticated delete must return 401
  const unauthDel = await handleMfmCertificateRequestCore({
    method: 'DELETE',
    path: `/api/mfm-certificates/${certA.id}`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(unauthDel.status, 401);
  assert.equal(certificates.size, 2);

  // Authenticated single delete removes certA & logs audit entry
  const delRes = await handleMfmCertificateRequestCore({
    method: 'DELETE',
    path: `/api/mfm-certificates/${certA.id}`,
    searchParams: new URLSearchParams(),
    body: { reason: 'Duplicate entry' },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(delRes.status, 200);
  assert.equal(certificates.size, 1);

  // Public verification for deleted certificate returns 404 INVALID
  const verifyDeleted = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/verify/${encodeURIComponent(certA.verificationToken)}`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(verifyDeleted.status, 404);

  // Bulk delete removes certB
  const bulkDelRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/bulk-delete',
    searchParams: new URLSearchParams(),
    body: { certificateIds: [certB.id], reason: 'Cleanup batch' },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(bulkDelRes.status, 200);
  const bulkDelJson: any = await bulkDelRes.json();
  assert.equal(bulkDelJson.deletedCount, 1);
  assert.equal(certificates.size, 0);
  assert.ok(auditLogs.some((a) => a.action === 'deleted'));
});

test('parseBulkEmailList handles mixed delimiters, duplicates, invalid tokens, and Name <email> hints', () => {
  const pasted = [
    'alice@example.com',
    'BOB@example.com, alice@example.com; "Clara Osei" <clara@example.org>',
    'david@example.net   bad-email@@oops',
    'notanemail, bob@example.com',
  ].join('\n');

  const parsed = parseBulkEmailList(pasted);
  assert.deepEqual(parsed.validEmails, [
    'clara@example.org',
    'alice@example.com',
    'bob@example.com',
    'david@example.net',
  ]);
  assert.equal(parsed.duplicateCount, 2);
  assert.equal(parsed.invalidEntries.length, 2);
  assert.equal(parsed.entries[0].nameHint, 'Clara Osei');
});

test('Bulk recipient lookup, duplicate protection vs replacement, batch history, delivery reports, and 50+ chunked certificates', async () => {
  const { store, certificates, batches, emails, auditLogs } = createMemoryMfmStore();

  // Seed one prior certificate for auto-lookup & duplicate test
  await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Adaeze Nwankwo',
      studentEmail: 'adaeze@example.org',
      studentId: 'MFM-REG-101',
      trainingTitle: 'Digital Leadership 2026',
      certificateType: 'completion',
      commencementDate: '2026-07-01',
      completionDate: '2026-07-10',
      issueDate: '2026-07-12',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });

  // Unauthenticated lookup & batches must return 401
  const unauthLookup = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/lookup-recipients',
    searchParams: new URLSearchParams(),
    body: { emails: ['adaeze@example.org'] },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(unauthLookup.status, 401);

  const unauthBatches = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: '/api/mfm-certificates/batches',
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(unauthBatches.status, 401);

  // Authenticated lookup retrieves prior cert + directory hit + duplicate warning
  const lookupRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/lookup-recipients',
    searchParams: new URLSearchParams(),
    body: {
      emails: ['adaeze@example.org', 'directory.user@example.org', 'new.person@example.org'],
      trainingTitle: 'Digital Leadership 2026',
      certificateType: 'completion',
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(lookupRes.status, 200);
  const lookupJson: any = await lookupRes.json();
  assert.equal(lookupJson.foundCount, 2);
  assert.equal(lookupJson.missingCount, 1);
  assert.equal(lookupJson.duplicateCount, 1);
  assert.equal(lookupJson.matches[0].fullName, 'Adaeze Nwankwo');
  assert.equal(lookupJson.matches[0].studentId, 'MFM-REG-101');
  assert.equal(lookupJson.matches[0].existingDuplicate, true);
  assert.equal(lookupJson.matches[1].fullName, 'Chinedu Okonkwo');
  assert.equal(lookupJson.matches[1].source, 'registered_user');

  // Create batch record
  const createBatchRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/batches',
    searchParams: new URLSearchParams(),
    body: {
      source: 'email_paste',
      trainingTitle: 'Digital Leadership 2026',
      certificateType: 'completion',
      totalRecipients: 51,
      signatory: 'Director of Digital Innovation',
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(createBatchRes.status, 201);
  const batchId = ((await createBatchRes.json()) as any).batch.id;

  // Bulk generate skips duplicate by default
  const skipRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/bulk-generate',
    searchParams: new URLSearchParams(),
    body: {
      batchId,
      allowReplacement: false,
      rows: [
        {
          studentName: 'Adaeze Nwankwo',
          studentEmail: 'adaeze@example.org',
          trainingTitle: 'Digital Leadership 2026',
          certificateType: 'completion',
          commencementDate: '2026-07-01',
          completionDate: '2026-07-10',
          issueDate: '2026-07-12',
        },
        ...Array.from({ length: 50 }, (_, idx) => ({
          studentName: `Participant ${idx + 1}`,
          studentEmail: `p${idx + 1}@example.org`,
          studentId: `STU-${idx + 1}`,
          trainingTitle: 'Digital Leadership 2026',
          certificateType: 'completion',
          commencementDate: '2026-07-01',
          completionDate: '2026-07-10',
          issueDate: '2026-07-12',
        })),
      ],
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(skipRes.status, 201);
  const skipJson: any = await skipRes.json();
  assert.equal(skipJson.generated.length, 50);
  assert.equal(skipJson.skippedDuplicates.length, 1);

  // Verify uniqueness across all 51 certificates (1 seeded + 50 newly generated)
  const uniqueNums = new Set(Array.from(certificates.values()).map((c) => c.certificateNumber));
  const uniqueTokens = new Set(Array.from(certificates.values()).map((c) => c.verificationToken));
  assert.equal(uniqueNums.size, 51);
  assert.equal(uniqueTokens.size, 51);

  // Approved replacement supersedes previous cert and issues v2
  const replaceRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/bulk-generate',
    searchParams: new URLSearchParams(),
    body: {
      batchId,
      allowReplacement: true,
      rows: [
        {
          studentName: 'Adaeze Nwankwo',
          studentEmail: 'adaeze@example.org',
          trainingTitle: 'Digital Leadership 2026',
          certificateType: 'completion',
          commencementDate: '2026-07-01',
          completionDate: '2026-07-10',
          issueDate: '2026-07-15',
        },
      ],
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(replaceRes.status, 201);
  const replaceJson: any = await replaceRes.json();
  assert.equal(replaceJson.generated.length, 1);
  assert.equal(replaceJson.generated[0].version, 2);

  // Track batch download & verify audit log
  const trackRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: `/api/mfm-certificates/batches/${batchId}/track-download`,
    searchParams: new URLSearchParams(),
    body: { format: 'zip' },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(trackRes.status, 200);
  assert.equal(batches.get(batchId)?.downloadCount, 1);
  assert.ok(auditLogs.some((a) => a.action === 'bulk_downloaded'));

  // Delivery CSV filtering test
  emails.set('em_1', {
    id: 'em_1',
    certificateId: 'c1',
    certificateNumber: 'MFM-DID-2026-000001',
    recipientEmail: 'ok@example.org',
    recipientName: 'OK User',
    subject: 'Cert',
    status: 'sent',
    provider: 'resend',
    attemptCount: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  emails.set('em_2', {
    id: 'em_2',
    certificateId: 'c2',
    certificateNumber: 'MFM-DID-2026-000002',
    recipientEmail: 'fail@example.org',
    recipientName: 'Fail User',
    subject: 'Cert',
    status: 'failed',
    provider: 'resend',
    errorMessage: 'Mailbox full',
    attemptCount: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const sentCsv = buildMfmDeliveryReportCsv(Array.from(emails.values()), 'sent');
  const failedCsv = buildMfmDeliveryReportCsv(Array.from(emails.values()), 'failed');
  assert.ok(sentCsv.includes('ok@example.org') && !sentCsv.includes('fail@example.org'));
  assert.ok(failedCsv.includes('fail@example.org') && failedCsv.includes('Mailbox full'));

  // Verify Bulk Email Generator Panel SSR renders cleanly
  const bulkPanelHtml = renderToStaticMarkup(
    React.createElement(MfmBulkEmailGeneratorPanel, {
      trainings: [],
      existingCertificates: [],
      resendConfigured: true,
      onBatchCompleted: () => {},
      onPreviewCertificate: () => {},
      onNotice: () => {},
    })
  );
  assert.ok(bulkPanelHtml.includes('Bulk Certificate Generation by Email'));
  assert.ok(bulkPanelHtml.includes('Bulk Certificate Configuration'));
  assert.ok(bulkPanelHtml.includes('Output Format:'));
  assert.ok(bulkPanelHtml.includes('Official MFM A4 Portrait'));
});

test('Section 14: PDF & genuine editable DOCX formats, A4 Portrait, exact filenames, combined ZIP, and auth-gated /docx route', async () => {
  const { store, certificates, auditLogs } = createMemoryMfmStore();

  // Generate a portrait certificate record
  const genRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/generate',
    searchParams: new URLSearchParams(),
    body: {
      studentName: 'Oluwaseun Daniel Adeyemi',
      studentEmail: 'oluwaseun@example.org',
      studentId: 'MFM-REG-2026-44',
      trainingTitle: 'Cloud Engineering & Ministry Media Systems',
      certificateType: 'completion',
      template: 'official_mfm_portrait',
      commencementDate: '2026-08-01',
      completionDate: '2026-08-14',
      issueDate: '2026-08-15',
      signatory: 'Director of Digital Innovation',
      remarks: 'Awarded with honours',
      sendEmail: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(genRes.status, 201);
  const cert = ((await genRes.json()) as any).certificate as MfmCertificateRecord;
  assert.equal(cert.template, 'official_mfm_portrait');
  // Exactly ONE DB record created
  assert.equal(certificates.size, 1);

  // Exact file naming convention: MFM_<Recipient_Name>_<Certificate_Number>.(pdf|docx)
  const pdfName = buildMfmCertificatePdfFilename(cert);
  const docxName = buildMfmCertificateDocxFilename(cert);
  assert.equal(pdfName, `MFM_Oluwaseun_Daniel_Adeyemi_${cert.certificateNumber}.pdf`);
  assert.equal(docxName, `MFM_Oluwaseun_Daniel_Adeyemi_${cert.certificateNumber}.docx`);

  // A4 Portrait PDF validity check
  const pdfBytes = generateMfmCertificatePdfBytes(cert, 'https://www.tonygists.name.ng');
  const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 8));
  assert.ok(pdfHeader.startsWith('%PDF-1.'), `Expected valid PDF header, got ${pdfHeader}`);
  assert.ok(pdfBytes.length > 2000);

  // Genuine editable DOCX check (must be OOXML ZIP, NOT renamed PDF)
  const docxBytes = await generateMfmCertificateDocxBytes(cert, 'https://www.tonygists.name.ng');
  assert.equal(docxBytes[0], 0x50); // 'P'
  assert.equal(docxBytes[1], 0x4b); // 'K'
  const docxZip = await JSZip.loadAsync(docxBytes);
  const documentXml = await docxZip.file('word/document.xml')?.async('string');
  assert.ok(documentXml, 'DOCX must contain word/document.xml');
  assert.ok(documentXml.includes('MOUNTAIN OF FIRE AND MIRACLES MINISTRIES'));
  assert.ok(documentXml.includes('Oluwaseun Daniel Adeyemi'));
  assert.ok(documentXml.includes(cert.certificateNumber));
  assert.ok(documentXml.includes('Cloud Engineering &amp; Ministry Media Systems'));
  assert.ok(documentXml.includes('Director of Digital Innovation'));
  assert.ok(documentXml.includes(cert.verificationToken));
  // Embedded PNG media: official MFM logo + crisp QR code PNG
  const mediaFiles = Object.keys(docxZip.files).filter((k) => k.startsWith('word/media/'));
  assert.ok(mediaFiles.length >= 2, `Expected embedded logo and QR PNGs, found: ${mediaFiles.join(', ')}`);

  // Bulk DOCX ZIP check
  const docxZipBytes = await buildBulkMfmCertificatesDocxZip(
    [cert],
    'https://www.tonygists.name.ng'
  );
  const parsedDocxZip = await JSZip.loadAsync(docxZipBytes);
  const docxEntries = Object.keys(parsedDocxZip.files).filter((k) => k.endsWith('.docx'));
  assert.equal(docxEntries.length, 1);
  assert.ok(docxEntries[0].endsWith(docxName));

  // Combined PDF + DOCX ZIP check (separate folders, zero duplicate DB records)
  const combinedBytes = await buildBulkMfmCertificatesCombinedZip(
    [cert],
    'https://www.tonygists.name.ng'
  );
  const parsedCombined = await JSZip.loadAsync(combinedBytes);
  assert.ok(parsedCombined.file(`PDF/${pdfName}`), 'Combined ZIP must include PDF/<name>.pdf');
  assert.ok(parsedCombined.file(`DOCX/${docxName}`), 'Combined ZIP must include DOCX/<name>.docx');
  assert.equal(certificates.size, 1);

  // Unauthenticated GET /api/mfm-certificates/:id/docx must return 401
  const unauthDocxRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/${cert.id}/docx`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: unauthRejected,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(unauthDocxRes.status, 401);

  // Authenticated GET /api/mfm-certificates/:id/docx returns 200 with OOXML Content-Type & logs audit
  const authDocxRes = await handleMfmCertificateRequestCore({
    method: 'GET',
    path: `/api/mfm-certificates/${cert.id}/docx`,
    searchParams: new URLSearchParams(),
    body: null,
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(authDocxRes.status, 200);
  assert.equal(
    authDocxRes.headers.get('Content-Type'),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  assert.ok((authDocxRes.headers.get('Content-Disposition') || '').includes(docxName));
  const respBytes = new Uint8Array(await authDocxRes.arrayBuffer());
  assert.equal(respBytes[0], 0x50);
  assert.equal(respBytes[1], 0x4b);
  assert.ok(auditLogs.some((a) => a.action === 'downloaded' && a.details.includes('DOCX')));
});

test('Training Programme / Topics Covered: exact 18 topics, no truncation, PDF/DOCX/Preview, bulk uniformity & legacy compatibility', async () => {
  const expected18Topics = [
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
  ];

  // 1. Exact 18 topics verbatim
  assert.equal(MFM_TRAINING_TOPICS.length, 18);
  assert.deepEqual([...MFM_TRAINING_TOPICS], expected18Topics);

  // 2. Deduplication, formatting, and round-trip parsing including comma-containing topics
  const formattedAll = formatMfmTrainingTopics([
    ...expected18Topics,
    'IT Foundations',
    'cloud computing',
  ]);
  assert.ok(formattedAll.length > 400, 'All 18 formatted topics must exceed the legacy 200-char limit');
  const parsedBack = parseMfmTrainingTopics(formattedAll);
  assert.deepEqual(parsedBack, expected18Topics);

  // Legacy custom titles remain untouched (return empty topic list)
  assert.deepEqual(parseMfmTrainingTopics('Introduction to IT'), []);
  assert.deepEqual(parseMfmTrainingTopics('Digital Leadership Bootcamp 2026'), []);

  // 3. Validation rejects empty selection and accepts all 18 topics without truncation
  const emptyRes = validateMfmCertificatePayload({
    studentName: 'Adaeze Okafor',
    studentEmail: 'adaeze@example.org',
    trainingTitle: '',
    trainingTopics: [],
    certificateType: 'completion',
    commencementDate: '2026-09-01',
    completionDate: '2026-09-10',
    issueDate: '2026-09-12',
  });
  assert.equal(emptyRes.ok, false);

  const allRes = validateMfmCertificatePayload({
    studentName: 'Adaeze Okafor',
    studentEmail: 'adaeze@example.org',
    trainingTitle: formattedAll,
    trainingTopics: expected18Topics,
    certificateType: 'completion',
    commencementDate: '2026-09-01',
    completionDate: '2026-09-10',
    issueDate: '2026-09-12',
  });
  assert.equal(allRes.ok, true);
  if (allRes.ok) {
    assert.equal(allRes.data.trainingTitle, formattedAll);
    assert.deepEqual(allRes.data.trainingTopics, expected18Topics);
  }

  // 4. Bulk generation applies exact selected topics to every cert in batch & stores without truncation
  const { store } = createMemoryMfmStore();
  const bulkRes = await handleMfmCertificateRequestCore({
    method: 'POST',
    path: '/api/mfm-certificates/bulk-generate',
    searchParams: new URLSearchParams(),
    body: {
      rows: [
        {
          studentName: 'Samuel Adeoye',
          studentEmail: 'samuel@example.org',
          trainingTitle: formattedAll,
          trainingTopics: expected18Topics,
          certificateType: 'completion',
          commencementDate: '2026-09-01',
          completionDate: '2026-09-10',
          issueDate: '2026-09-12',
        },
        {
          studentName: 'Grace Nwosu',
          studentEmail: 'grace@example.org',
          trainingTitle: formattedAll,
          trainingTopics: expected18Topics,
          certificateType: 'attendance',
          commencementDate: '2026-09-01',
          completionDate: '2026-09-10',
          issueDate: '2026-09-12',
        },
      ],
      sendEmails: false,
    },
    origin: 'https://www.tonygists.name.ng',
    clientIp: '127.0.0.1',
    corsHeaders: {},
    authorizeAdmin: adminAuthOk,
    store,
    sendEmail: noopEmailSender,
    resendConfigured: false,
  });
  assert.equal(bulkRes.status, 201);
  const bulkJson = (await bulkRes.json()) as any;
  assert.equal(bulkJson.generated.length, 2);
  for (const cert of bulkJson.generated as MfmCertificateRecord[]) {
    assert.equal(cert.trainingTitle, formattedAll);
    assert.deepEqual(cert.trainingTopics, expected18Topics);
  }

  const [completionCert, attendanceCert] = bulkJson.generated as MfmCertificateRecord[];

  // 5. PDF rendering works for 1 topic and all 18 topics across Landscape & Portrait + both categories
  for (const template of ['official_mfm_v1', 'official_mfm_portrait']) {
    const pdfAllComp = generateMfmCertificatePdfBytes(
      { ...completionCert, template, remarks: 'Outstanding performance across all modules.' },
      'https://www.tonygists.name.ng'
    );
    assert.ok(new TextDecoder().decode(pdfAllComp.slice(0, 8)).startsWith('%PDF-1.'));
    assert.ok(pdfAllComp.length > 2000);

    const pdfAllAtt = generateMfmCertificatePdfBytes(
      { ...attendanceCert, template },
      'https://www.tonygists.name.ng'
    );
    assert.ok(new TextDecoder().decode(pdfAllAtt.slice(0, 8)).startsWith('%PDF-1.'));

    const pdfOne = generateMfmCertificatePdfBytes(
      {
        ...completionCert,
        template,
        trainingTitle: 'IT Foundations',
        trainingTopics: ['IT Foundations'],
      },
      'https://www.tonygists.name.ng'
    );
    assert.ok(new TextDecoder().decode(pdfOne.slice(0, 8)).startsWith('%PDF-1.'));
  }

  // 6. Editable DOCX preserves heading & all 18 topics verbatim inside word/document.xml
  const docxBytes = await generateMfmCertificateDocxBytes(
    { ...completionCert, template: 'official_mfm_v1' },
    'https://www.tonygists.name.ng'
  );
  const zip = await JSZip.loadAsync(docxBytes);
  const xml = await zip.file('word/document.xml')?.async('string');
  assert.ok(xml, 'DOCX must include word/document.xml');
  assert.ok(xml.includes(MFM_TOPICS_HEADING.toUpperCase()));
  for (const topic of expected18Topics) {
    assert.ok(xml.includes(topic), `Expected DOCX XML to include topic: ${topic}`);
  }

  // 7. Preview & Multi-select component SSR checks
  const selectHtml = renderToStaticMarkup(
    React.createElement(MfmTopicsMultiSelect, {
      value: ['IT Foundations', 'IT In Education, Church And Community'],
      onChange: () => {},
    })
  );
  assert.ok(selectHtml.includes(MFM_TOPICS_HEADING));
  assert.ok(selectHtml.includes('IT Foundations'));
  assert.ok(selectHtml.includes('IT In Education, Church And Community'));

  const previewHtml = renderToStaticMarkup(
    React.createElement(MfmCertificatePreview, {
      certificateNumber: completionCert.certificateNumber,
      verificationToken: completionCert.verificationToken,
      studentName: completionCert.studentName,
      trainingTitle: completionCert.trainingTitle,
      trainingTopics: completionCert.trainingTopics,
      certificateType: 'completion',
      commencementDate: completionCert.commencementDate,
      completionDate: completionCert.completionDate,
      issueDate: completionCert.issueDate,
    })
  );
  assert.ok(previewHtml.includes(MFM_TOPICS_HEADING));
  for (const topic of expected18Topics) {
    assert.ok(previewHtml.includes(topic), `Expected preview HTML to include topic: ${topic}`);
  }
});

