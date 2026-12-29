import { readSheet } from 'read-excel-file/universal-single-thread';
import writeXlsxFile from 'write-excel-file/browser';
import type {
  MfmBulkGenerationBatch,
  MfmBulkImportPreviewRow,
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmCertificateType,
  MfmDashboardOverview,
  MfmPublicVerificationResponse,
  MfmRecipientLookupMatch,
  MfmTrainingProgramme,
} from '../types';
import { fetchAdminApi, fetchApiWithWorkerFallback, getAdminAuthHeaders } from './db';
import {
  buildBulkPreviewFromMatrix,
  buildMfmCertificatesCsv,
  buildMfmDeliveryReportCsv,
  formatMfmCertificateTypeLabel,
  parseCsvMatrix,
} from './mfmCertificateHelpers';
import {
  buildBulkMfmCertificatesZip,
  buildMfmCertificatePdfDocument,
  buildMfmCertificatePdfFilename,
  generateMfmCertificatePdfBytes,
} from './mfmCertificatePdf';
import {
  buildBulkMfmCertificatesCombinedZip,
  buildBulkMfmCertificatesDocxZip,
  buildMfmCertificateDocxFilename,
  generateMfmCertificateDocxBytes,
} from './mfmCertificateDocx';

// ------------------------------------------------------------------
// Public Verification API (No Admin Auth Required)
// ------------------------------------------------------------------
export async function verifyMfmCertificatePublic(
  tokenOrId: string
): Promise<MfmPublicVerificationResponse> {
  const clean = String(tokenOrId || '').trim();
  const res = await fetchApiWithWorkerFallback(
    `/api/mfm-certificates/verify/${encodeURIComponent(clean)}`,
    { method: 'GET' }
  );
  const data = await res.json().catch(() => null);
  if (data && typeof data.status === 'string') {
    return data as MfmPublicVerificationResponse;
  }
  return {
    success: false,
    status: 'INVALID',
    message: 'Unable to verify certificate at this moment.',
    verifiedAt: new Date().toISOString(),
    certificate: null,
  };
}

// ------------------------------------------------------------------
// Admin Overview & Management APIs
// ------------------------------------------------------------------
export async function fetchMfmOverview(): Promise<{
  overview: MfmDashboardOverview;
  resendConfigured: boolean;
}> {
  const res = await fetchAdminApi('/api/mfm-certificates/overview');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load certificate overview.');
  }
  return {
    overview: data.overview,
    resendConfigured: Boolean(data.resendConfigured),
  };
}

export async function fetchMfmCertificatesList(filters?: {
  search?: string;
  programme?: string;
  type?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<MfmCertificateRecord[]> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.programme && filters.programme !== 'all') qs.set('programme', filters.programme);
  if (filters?.type && filters.type !== 'all') qs.set('type', filters.type);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetchAdminApi(`/api/mfm-certificates${suffix}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load certificates.');
  }
  return Array.isArray(data.certificates) ? data.certificates : [];
}

export async function generateMfmCertificateAdmin(payload: {
  studentName: string;
  studentEmail: string;
  trainingId?: string | null;
  trainingTitle: string;
  certificateType: MfmCertificateType;
  commencementDate: string;
  completionDate: string;
  issueDate: string;
  remarks?: string;
  template?: string;
  sendEmail?: boolean;
}): Promise<{
  certificate: MfmCertificateRecord;
  verificationUrl: string;
  emailResult?: { sent: boolean; error?: string | null } | null;
}> {
  const res = await fetchAdminApi('/api/mfm-certificates/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to generate certificate.');
  }
  return {
    certificate: data.certificate,
    verificationUrl: data.verificationUrl,
    emailResult: data.emailResult || null,
  };
}

export async function lookupMfmRecipientsAdmin(payload: {
  emails: string[];
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
}): Promise<{
  matches: MfmRecipientLookupMatch[];
  foundCount: number;
  missingCount: number;
  duplicateCount: number;
}> {
  const res = await fetchAdminApi('/api/mfm-certificates/lookup-recipients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to look up recipient details.');
  }
  return {
    matches: Array.isArray(data.matches) ? data.matches : [],
    foundCount: Number(data.foundCount || 0),
    missingCount: Number(data.missingCount || 0),
    duplicateCount: Number(data.duplicateCount || 0),
  };
}

export async function fetchMfmBatchesAdmin(): Promise<MfmBulkGenerationBatch[]> {
  const res = await fetchAdminApi('/api/mfm-certificates/batches');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load bulk batch history.');
  }
  return Array.isArray(data.batches) ? data.batches : [];
}

export async function saveMfmBatchAdmin(
  payload: Partial<MfmBulkGenerationBatch>
): Promise<MfmBulkGenerationBatch> {
  const res = await fetchAdminApi('/api/mfm-certificates/batches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to record bulk generation batch.');
  }
  return data.batch;
}

export async function trackMfmBatchDownloadAdmin(
  batchId: string,
  format: string = 'zip'
): Promise<void> {
  try {
    await fetchAdminApi(
      `/api/mfm-certificates/batches/${encodeURIComponent(batchId)}/track-download`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format }),
      }
    );
  } catch {}
}

export async function bulkGenerateMfmCertificatesAdmin(payload: {
  rows: Array<{
    studentName: string;
    studentEmail: string;
    studentId?: string;
    trainingId?: string | null;
    trainingTitle: string;
    certificateType: MfmCertificateType | '';
    categoryLabel?: string;
    signatory?: string;
    institutionName?: string;
    template?: string;
    commencementDate: string;
    completionDate: string;
    issueDate: string;
    remarks?: string;
    allowReplacement?: boolean;
  }>;
  trainingId?: string | null;
  batchId?: string | null;
  categoryLabel?: string;
  signatory?: string;
  institutionName?: string;
  template?: string;
  allowReplacement?: boolean;
  sendEmails?: boolean;
}): Promise<{
  generated: MfmCertificateRecord[];
  skippedDuplicates: Array<{
    index: number;
    studentName: string;
    studentEmail: string;
    existingCertificateNumber: string;
  }>;
  failedRows: Array<{ index: number; studentName: string; studentEmail: string; error: string }>;
  emailFailures: Array<{ certificateNumber: string; email: string; error: string }>;
}> {
  const res = await fetchAdminApi('/api/mfm-certificates/bulk-generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to process bulk certificate generation.');
  }
  return {
    generated: Array.isArray(data.generated) ? data.generated : [],
    skippedDuplicates: Array.isArray(data.skippedDuplicates) ? data.skippedDuplicates : [],
    failedRows: Array.isArray(data.failedRows) ? data.failedRows : [],
    emailFailures: Array.isArray(data.emailFailures) ? data.emailFailures : [],
  };
}

export async function reissueMfmCertificateAdmin(
  certificateId: string,
  payload: {
    studentName: string;
    studentEmail: string;
    trainingId?: string | null;
    trainingTitle: string;
    certificateType: MfmCertificateType;
    commencementDate: string;
    completionDate: string;
    issueDate: string;
    remarks?: string;
    reason: string;
    sendEmail?: boolean;
  }
): Promise<{
  certificate: MfmCertificateRecord;
  supersededCertificate: MfmCertificateRecord;
  emailResult?: { sent: boolean; error?: string | null } | null;
}> {
  const res = await fetchAdminApi(
    `/api/mfm-certificates/${encodeURIComponent(certificateId)}/reissue`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to reissue certificate.');
  }
  return {
    certificate: data.certificate,
    supersededCertificate: data.supersededCertificate,
    emailResult: data.emailResult || null,
  };
}

export async function revokeMfmCertificateAdmin(
  certificateId: string,
  reason: string
): Promise<MfmCertificateRecord> {
  const res = await fetchAdminApi(
    `/api/mfm-certificates/${encodeURIComponent(certificateId)}/revoke`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to revoke certificate.');
  }
  return data.certificate;
}

export async function deleteMfmCertificateAdmin(
  certificateId: string,
  reason?: string
): Promise<{ deletedId: string; certificateNumber: string }> {
  const res = await fetchAdminApi(
    `/api/mfm-certificates/${encodeURIComponent(certificateId)}`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason || '' }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to delete certificate.');
  }
  return {
    deletedId: data.deletedId || certificateId,
    certificateNumber: data.certificateNumber || '',
  };
}

export async function bulkDeleteMfmCertificatesAdmin(
  certificateIds: string[],
  reason?: string
): Promise<{ deletedCount: number; deletedIds: string[]; failedCount: number }> {
  const res = await fetchAdminApi('/api/mfm-certificates/bulk-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ certificateIds, reason: reason || '' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to delete selected certificates.');
  }
  return {
    deletedCount: Number(data.deletedCount || 0),
    deletedIds: Array.isArray(data.deletedIds) ? data.deletedIds : [],
    failedCount: Number(data.failedCount || 0),
  };
}

export async function sendMfmCertificateEmailAdmin(certificateId: string): Promise<{
  certificate: MfmCertificateRecord;
  emailLog: MfmCertificateEmailLog;
}> {
  const res = await fetchAdminApi(
    `/api/mfm-certificates/${encodeURIComponent(certificateId)}/send-email`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to send certificate email.');
  }
  return { certificate: data.certificate, emailLog: data.emailLog };
}

export async function sendBulkMfmCertificateEmailsAdmin(certificateIds: string[]): Promise<{
  sentCount: number;
  failedCount: number;
  failed: Array<{ certificateId: string; certificateNumber: string; error: string }>;
}> {
  const res = await fetchAdminApi('/api/mfm-certificates/send-bulk-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ certificateIds }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data?.sentCount) {
    throw new Error(data?.error || 'Bulk email delivery failed.');
  }
  return {
    sentCount: Number(data?.sentCount || 0),
    failedCount: Number(data?.failedCount || 0),
    failed: Array.isArray(data?.failed) ? data.failed : [],
  };
}

export async function fetchMfmEmailLogsAdmin(
  status?: string
): Promise<{ emails: MfmCertificateEmailLog[]; resendConfigured: boolean }> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetchAdminApi(`/api/mfm-certificates/emails${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to fetch email delivery logs.');
  }
  return {
    emails: Array.isArray(data.emails) ? data.emails : [],
    resendConfigured: Boolean(data.resendConfigured),
  };
}

export async function retryMfmCertificateEmailAdmin(emailId: string): Promise<{
  emailLog: MfmCertificateEmailLog;
  certificate: MfmCertificateRecord;
}> {
  const res = await fetchAdminApi(
    `/api/mfm-certificates/emails/${encodeURIComponent(emailId)}/retry`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Retry delivery failed.');
  }
  return { emailLog: data.emailLog, certificate: data.certificate };
}

export async function fetchMfmTrainingsAdmin(): Promise<MfmTrainingProgramme[]> {
  const res = await fetchAdminApi('/api/mfm-certificates/trainings');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to fetch training programmes.');
  }
  return Array.isArray(data.trainings) ? data.trainings : [];
}

export async function saveMfmTrainingAdmin(
  payload: Partial<MfmTrainingProgramme>,
  existingId?: string
): Promise<MfmTrainingProgramme> {
  const url = existingId
    ? `/api/mfm-certificates/trainings/${encodeURIComponent(existingId)}`
    : '/api/mfm-certificates/trainings';
  const res = await fetchAdminApi(url, {
    method: existingId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to save training programme.');
  }
  return data.training;
}

export async function fetchMfmAuditLogsAdmin(): Promise<MfmCertificateAuditLog[]> {
  const res = await fetchAdminApi('/api/mfm-certificates/audit-logs');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load audit logs.');
  }
  return Array.isArray(data.logs) ? data.logs : [];
}

// ------------------------------------------------------------------
// Browser Spreadsheet Parse / Export & PDF / ZIP Download Helpers
// ------------------------------------------------------------------
export async function parseSpreadsheetFileToPreview(
  file: File,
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
): Promise<MfmBulkImportPreviewRow[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') {
    const text = await file.text();
    const matrix = parseCsvMatrix(text);
    return buildBulkPreviewFromMatrix(matrix, options);
  }

  if (name.endsWith('.xlsx')) {
    const rows = await readSheet(file);
    return buildBulkPreviewFromMatrix(rows as any[][], options);
  }

  if (name.endsWith('.xls')) {
    // Check if file is actually tab/CSV text or XLSX zip masquerading with .xls extension
    const headerBytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (headerBytes[0] === 0x50 && headerBytes[1] === 0x4b) {
      const rows = await readSheet(file);
      return buildBulkPreviewFromMatrix(rows as any[][], options);
    }
    throw new Error(
      'Legacy binary .xls spreadsheets are not supported directly in the browser. Please save your workbook as .xlsx or .csv and upload again.'
    );
  }

  throw new Error('Unsupported file format. Upload an Excel (.xlsx) or CSV (.csv) spreadsheet.');
}

export async function downloadSampleBulkSpreadsheet(): Promise<void> {
  const headers = [
    { value: 'Full Name', fontWeight: 'bold' as const },
    { value: 'Email Address', fontWeight: 'bold' as const },
    { value: 'Student ID', fontWeight: 'bold' as const },
    { value: 'Training Programme', fontWeight: 'bold' as const },
    { value: 'Certificate Category', fontWeight: 'bold' as const },
    { value: 'Commencement Date', fontWeight: 'bold' as const },
    { value: 'Completion Date', fontWeight: 'bold' as const },
    { value: 'Issue Date', fontWeight: 'bold' as const },
    { value: 'Remarks', fontWeight: 'bold' as const },
  ];
  const sampleRow = [
    { value: 'Adeola Oluwaseun Balogun', type: String },
    { value: 'adeola.balogun@example.org', type: String },
    { value: 'MFM-REG-2026-001', type: String },
    { value: 'Digital Innovation & Ministry Systems Bootcamp', type: String },
    { value: 'Certificate of Completion', type: String },
    { value: '2026-04-06', type: String },
    { value: '2026-04-10', type: String },
    { value: '2026-04-12', type: String },
    { value: 'Completed with distinction', type: String },
  ];
  await writeXlsxFile([headers, sampleRow] as any, {
    sheet: 'Participants',
  }).toFile('MFM_Certificate_Bulk_Template.xlsx');
}

export async function exportMfmCertificatesToExcel(
  records: MfmCertificateRecord[],
  fileName?: string
): Promise<void> {
  const headerRow = [
    { value: 'Certificate ID', fontWeight: 'bold' as const },
    { value: 'Student ID', fontWeight: 'bold' as const },
    { value: 'Version', fontWeight: 'bold' as const },
    { value: 'Student Full Name', fontWeight: 'bold' as const },
    { value: 'Student Email', fontWeight: 'bold' as const },
    { value: 'Training Programme', fontWeight: 'bold' as const },
    { value: 'Certificate Type', fontWeight: 'bold' as const },
    { value: 'Commencement Date', fontWeight: 'bold' as const },
    { value: 'Completion Date', fontWeight: 'bold' as const },
    { value: 'Issue Date', fontWeight: 'bold' as const },
    { value: 'Signatory', fontWeight: 'bold' as const },
    { value: 'Status', fontWeight: 'bold' as const },
    { value: 'Verifications', fontWeight: 'bold' as const },
    { value: 'Email Status', fontWeight: 'bold' as const },
    { value: 'Remarks', fontWeight: 'bold' as const },
    { value: 'Revocation Reason', fontWeight: 'bold' as const },
  ];

  const dataRows = records.map((r) => [
    { value: r.certificateNumber, type: String },
    { value: r.studentId || '', type: String },
    { value: r.version, type: Number },
    { value: r.studentName, type: String },
    { value: r.studentEmail, type: String },
    { value: r.trainingTitle, type: String },
    { value: formatMfmCertificateTypeLabel(r.certificateType, r.categoryLabel), type: String },
    { value: r.commencementDate, type: String },
    { value: r.completionDate, type: String },
    { value: r.issueDate, type: String },
    { value: r.signatory || 'Head of Department', type: String },
    { value: r.status.toUpperCase(), type: String },
    { value: Number(r.verificationCount || 0), type: Number },
    { value: r.emailStatus, type: String },
    { value: r.remarks || '', type: String },
    { value: r.revocationReason || '', type: String },
  ]);

  await writeXlsxFile([headerRow, ...dataRows] as any, {
    sheet: 'MFM Certificates',
  }).toFile(
    fileName || `MFM_Certificates_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export function exportMfmCertificatesToCsvDownload(
  records: MfmCertificateRecord[],
  fileName?: string
): void {
  const csv = buildMfmCertificatesCsv(records);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  triggerBrowserBlobDownload(
    blob,
    fileName || `MFM_Certificates_Report_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export function exportMfmDeliveryReportCsv(
  logs: MfmCertificateEmailLog[],
  filter: 'sent' | 'failed' | 'all',
  fileName?: string
): void {
  const csv = buildMfmDeliveryReportCsv(logs, filter);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const label = filter === 'sent' ? 'Successful_Deliveries' : filter === 'failed' ? 'Failed_Deliveries' : 'All_Deliveries';
  triggerBrowserBlobDownload(
    blob,
    fileName || `MFM_${label}_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export async function exportMfmDeliveryReportExcel(
  logs: MfmCertificateEmailLog[],
  filter: 'sent' | 'failed' | 'all',
  fileName?: string
): Promise<void> {
  const filtered = filter === 'all' ? logs : logs.filter((l) => l.status === filter);
  const headerRow = [
    { value: 'Certificate ID', fontWeight: 'bold' as const },
    { value: 'Recipient Name', fontWeight: 'bold' as const },
    { value: 'Recipient Email', fontWeight: 'bold' as const },
    { value: 'Delivery Status', fontWeight: 'bold' as const },
    { value: 'Attempts', fontWeight: 'bold' as const },
    { value: 'Provider', fontWeight: 'bold' as const },
    { value: 'Message ID', fontWeight: 'bold' as const },
    { value: 'Error Message', fontWeight: 'bold' as const },
    { value: 'Last Updated At', fontWeight: 'bold' as const },
  ];
  const dataRows = filtered.map((l) => [
    { value: l.certificateNumber, type: String },
    { value: l.recipientName, type: String },
    { value: l.recipientEmail, type: String },
    { value: l.status.toUpperCase(), type: String },
    { value: Number(l.attemptCount || 1), type: Number },
    { value: l.provider, type: String },
    { value: l.providerMessageId || '', type: String },
    { value: l.errorMessage || '', type: String },
    { value: l.updatedAt || l.createdAt, type: String },
  ]);
  const label = filter === 'sent' ? 'Successful_Deliveries' : filter === 'failed' ? 'Failed_Deliveries' : 'All_Deliveries';
  await writeXlsxFile([headerRow, ...dataRows] as any, {
    sheet: 'Delivery Report',
  }).toFile(
    fileName || `MFM_${label}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export async function downloadSingleMfmCertificatePdf(
  cert: MfmCertificateRecord,
  origin?: string
): Promise<void> {
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');
  const doc = buildMfmCertificatePdfDocument(cert, resolvedOrigin);
  doc.save(buildMfmCertificatePdfFilename(cert));

  // Best-effort download audit recording via server PDF endpoint if admin session active
  try {
    const headers = await getAdminAuthHeaders();
    fetchApiWithWorkerFallback(`/api/mfm-certificates/${encodeURIComponent(cert.id)}/pdf`, {
      method: 'GET',
      headers,
    }).catch(() => {});
  } catch {}
}

export async function downloadSingleMfmCertificateDocx(
  cert: MfmCertificateRecord,
  origin?: string
): Promise<void> {
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');
  const docxBytes = await generateMfmCertificateDocxBytes(cert, resolvedOrigin);
  const blob = new Blob([docxBytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  triggerBrowserBlobDownload(blob, buildMfmCertificateDocxFilename(cert));

  // Best-effort download audit recording via server DOCX endpoint if admin session active
  try {
    const headers = await getAdminAuthHeaders();
    fetchApiWithWorkerFallback(`/api/mfm-certificates/${encodeURIComponent(cert.id)}/docx`, {
      method: 'GET',
      headers,
    }).catch(() => {});
  } catch {}
}

export async function downloadBulkMfmCertificatesZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<void> {
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');
  const zipBytes = await buildBulkMfmCertificatesZip(certificates, resolvedOrigin, onProgress);
  const blob = new Blob([zipBytes], { type: 'application/zip' });
  triggerBrowserBlobDownload(
    blob,
    `MFM_Certificates_PDF_Batch_${new Date().toISOString().slice(0, 10)}.zip`
  );
}

export async function downloadBulkMfmCertificatesDocxZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<void> {
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');
  const zipBytes = await buildBulkMfmCertificatesDocxZip(certificates, resolvedOrigin, onProgress);
  const blob = new Blob([zipBytes], { type: 'application/zip' });
  triggerBrowserBlobDownload(
    blob,
    `MFM_Certificates_DOCX_Batch_${new Date().toISOString().slice(0, 10)}.zip`
  );
}

export async function downloadBulkMfmCertificatesCombinedZip(
  certificates: MfmCertificateRecord[],
  origin?: string,
  onProgress?: (completed: number, total: number) => void
): Promise<void> {
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://www.tonygists.name.ng');
  const zipBytes = await buildBulkMfmCertificatesCombinedZip(certificates, resolvedOrigin, onProgress);
  const blob = new Blob([zipBytes], { type: 'application/zip' });
  triggerBrowserBlobDownload(
    blob,
    `MFM_Certificates_PDF_and_DOCX_Batch_${new Date().toISOString().slice(0, 10)}.zip`
  );
}

export function printMfmCertificatePdf(
  cert: MfmCertificateRecord,
  origin?: string
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const resolvedOrigin = origin || window.location.origin;
  const pdfBytes = generateMfmCertificatePdfBytes(cert, resolvedOrigin);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.src = blobUrl;

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      URL.revokeObjectURL(blobUrl);
    }, 60_000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // Fallback: trigger PDF download if iframe print is restricted by browser sandbox
      triggerBrowserBlobDownload(blob, buildMfmCertificatePdfFilename(cert));
    } finally {
      cleanup();
    }
  };

  document.body.appendChild(iframe);
}

function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
