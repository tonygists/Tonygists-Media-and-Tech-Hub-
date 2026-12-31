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
// Shared Error Formatting & Backend Health Diagnostics
// ------------------------------------------------------------------
export interface MfmBackendHealth {
  ok: boolean;
  status: 'healthy' | 'degraded' | 'outdated_deployment' | 'unreachable';
  runtime?: string;
  checkedAt: string;
  httpStatus?: number;
  message?: string;
  database?: {
    connected: boolean;
    certificatesCount: number;
    trainingsCount: number;
    participantsCount: number;
    importBatchesCount: number;
  };
  services?: {
    emailConfigured: boolean;
    privateStorageConfigured: boolean;
    openSourceExtraction?: boolean;
    localOcrEngine?: string;
  };
  routes?: {
    overview: boolean;
    participants: boolean;
    importBatches: boolean;
    extractDocument: boolean;
    formsSync: boolean;
    verify: boolean;
    pdfAndDocx: boolean;
  };
}

export function formatMfmApiError(
  res: Response | null,
  data: any,
  fallback: string,
  endpoint: string
): string {
  const serverMsg = typeof data?.error === 'string' ? data.error.trim() : '';
  const serverCode = typeof data?.code === 'string' ? data.code.trim() : '';

  if (!res) {
    return `${fallback} Could not reach the certificate backend (${endpoint}). Check your internet connection and retry.`;
  }

  if (res.status === 401) {
    return serverCode === 'AUTH_MISSING_TOKEN'
      ? 'Your admin session has expired or is missing. Please sign in again and click Refresh.'
      : 'Admin authentication failed (HTTP 401). Please sign out, sign back in, and retry.';
  }

  if (res.status === 403) {
    return serverMsg || 'Access denied (HTTP 403). This account does not have administrator permissions for the certificate suite.';
  }

  if (res.status === 404) {
    return `API route ${endpoint} is missing on the currently deployed backend (HTTP 404). Redeploy the latest Cloudflare Pages build to activate the newest certificate endpoints.`;
  }

  if (res.status === 429) {
    if (serverCode === 'D1_QUOTA_EXCEEDED') {
      return (
        serverMsg ||
        'Daily database read allowance temporarily reached. Cached information is shown where available; please retry after the daily quota resets.'
      );
    }
    return serverMsg || 'Too many requests (HTTP 429). Please wait a moment and click Refresh.';
  }

  if (res.status === 503) {
    return serverMsg || 'Certificate database or backend service is temporarily unavailable (HTTP 503). Please try again shortly.';
  }

  if (res.status === 502 || res.status === 504) {
    return serverMsg || `Upstream certificate service timed out or failed (HTTP ${res.status}).`;
  }

  if (res.status >= 500) {
    return serverMsg || `Server error (HTTP ${res.status}) while calling ${endpoint}.`;
  }

  return serverMsg || `${fallback} (HTTP ${res.status}).`;
}

export function formatMfmNetworkError(err: any, fallback: string, endpoint: string): string {
  const raw = String(err?.message || '').trim();
  if (err?.name === 'AbortError' || /timeout|aborted/i.test(raw)) {
    return `Request to ${endpoint} timed out. Check your connection and click Refresh.`;
  }
  if (/failed to fetch|networkerror|load failed|connection refused/i.test(raw)) {
    return `Unable to reach the certificate backend (${endpoint}). Check your network connection or server availability.`;
  }
  return raw || fallback;
}

export async function safeFetchMfmAdmin(
  endpoint: string,
  init?: RequestInit,
  fallbackError: string = 'Certificate API request failed.'
): Promise<{ res: Response; data: any }> {
  let res: Response;
  try {
    res = await fetchAdminApi(endpoint, init);
  } catch (err: any) {
    throw new Error(formatMfmNetworkError(err, fallbackError, endpoint));
  }
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export async function checkMfmBackendHealth(options?: { forceFresh?: boolean }): Promise<MfmBackendHealth> {
  const now = Date.now();
  if (!options?.forceFresh && mfmHealthClientCache && now < mfmHealthClientCache.expiresAt) {
    return mfmHealthClientCache.data;
  }
  if (!options?.forceFresh && mfmHealthInFlight) {
    return mfmHealthInFlight;
  }
  const promise = (async (): Promise<MfmBackendHealth> => {
    const checkedAt = new Date().toISOString();
    const endpoint = '/api/mfm-certificates/health';
    let res: Response;
    try {
      res = await fetchAdminApi(endpoint, { method: 'GET' }, 10000);
    } catch (err: any) {
      return {
        ok: false,
        status: 'unreachable',
        checkedAt,
        message: formatMfmNetworkError(err, 'Unable to reach certificate backend.', endpoint),
      };
    }

    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      const result: MfmBackendHealth = {
        ok: true,
        status: 'healthy',
        runtime: data.runtime,
        checkedAt: data.checkedAt || checkedAt,
        httpStatus: res.status,
        database: data.database,
        services: data.services,
        routes: data.routes,
      };
      mfmHealthClientCache = { data: result, expiresAt: Date.now() + 30_000 };
      return result;
    }

    if (res.status === 404) {
      return {
        ok: false,
        status: 'outdated_deployment',
        checkedAt,
        httpStatus: 404,
        message:
          'The live website is running an older backend deployment without the latest Participant Import & Health Check routes. Deploy the latest Cloudflare Pages build to sync all endpoints.',
      };
    }

    return {
      ok: false,
      status: 'degraded',
      runtime: data?.runtime,
      checkedAt,
      httpStatus: res.status,
      message: formatMfmApiError(res, data, 'Backend health check failed.', endpoint),
    };
  })();

  mfmHealthInFlight = promise;
  try {
    return await promise;
  } finally {
    if (mfmHealthInFlight === promise) mfmHealthInFlight = null;
  }
}

// ------------------------------------------------------------------
// Admin Overview & Management APIs
// ------------------------------------------------------------------
let mfmOverviewClientCache: {
  data: { overview: MfmDashboardOverview; resendConfigured: boolean };
  expiresAt: number;
} | null = null;
let mfmOverviewInFlight: Promise<{ overview: MfmDashboardOverview; resendConfigured: boolean }> | null = null;

let mfmHealthClientCache: { data: MfmBackendHealth; expiresAt: number } | null = null;
let mfmHealthInFlight: Promise<MfmBackendHealth> | null = null;
let mfmTrainingsClientCache: { data: MfmTrainingProgramme[]; expiresAt: number } | null = null;
let mfmTrainingsInFlight: Promise<MfmTrainingProgramme[]> | null = null;
let mfmBatchesClientCache: { data: MfmBulkGenerationBatch[]; expiresAt: number } | null = null;
let mfmBatchesInFlight: Promise<MfmBulkGenerationBatch[]> | null = null;

export function invalidateMfmOverviewClientCache(): void {
  mfmOverviewClientCache = null;
}

export function invalidateMfmAllClientCaches(): void {
  mfmOverviewClientCache = null;
  mfmHealthClientCache = null;
  mfmTrainingsClientCache = null;
  mfmBatchesClientCache = null;
}

export async function fetchMfmOverview(options?: { forceFresh?: boolean }): Promise<{
  overview: MfmDashboardOverview;
  resendConfigured: boolean;
}> {
  const now = Date.now();
  if (!options?.forceFresh && mfmOverviewClientCache && now < mfmOverviewClientCache.expiresAt) {
    return mfmOverviewClientCache.data;
  }
  if (!options?.forceFresh && mfmOverviewInFlight) {
    return mfmOverviewInFlight;
  }
  const endpoint = options?.forceFresh
    ? '/api/mfm-certificates/overview?fresh=1'
    : '/api/mfm-certificates/overview';
  const promise = (async () => {
    const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load certificate overview.');
    if (!res.ok || !data?.success) {
      throw new Error(formatMfmApiError(res, data, 'Failed to load certificate overview.', endpoint));
    }
    const result = {
      overview: data.overview,
      resendConfigured: Boolean(data.resendConfigured),
    };
    mfmOverviewClientCache = { data: result, expiresAt: Date.now() + 30_000 };
    return result;
  })();

  mfmOverviewInFlight = promise;
  try {
    return await promise;
  } finally {
    if (mfmOverviewInFlight === promise) mfmOverviewInFlight = null;
  }
}

export async function fetchMfmCertificatesList(filters?: {
  search?: string;
  programme?: string;
  type?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  offset?: number;
  page?: number;
}): Promise<MfmCertificateRecord[]> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.programme && filters.programme !== 'all') qs.set('programme', filters.programme);
  if (filters?.type && filters.type !== 'all') qs.set('type', filters.type);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
  if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
  if (typeof filters?.limit === 'number' && filters.limit > 0) qs.set('limit', String(filters.limit));
  if (typeof filters?.offset === 'number' && filters.offset >= 0) qs.set('offset', String(filters.offset));
  if (typeof filters?.page === 'number' && filters.page >= 1) qs.set('page', String(filters.page));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const endpoint = `/api/mfm-certificates${suffix}`;
  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load certificates.');
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to load certificates.', endpoint));
  }
  return Array.isArray(data.certificates) ? data.certificates : [];
}

export async function generateMfmCertificateAdmin(payload: {
  studentName: string;
  studentEmail: string;
  trainingId?: string | null;
  trainingTitle: string;
  trainingTopics?: string[];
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
  const endpoint = '/api/mfm-certificates/generate';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to generate certificate.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to generate certificate.', endpoint));
  }
  invalidateMfmAllClientCaches();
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
  const endpoint = '/api/mfm-certificates/lookup-recipients';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to look up recipient details.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to look up recipient details.', endpoint));
  }
  return {
    matches: Array.isArray(data.matches) ? data.matches : [],
    foundCount: Number(data.foundCount || 0),
    missingCount: Number(data.missingCount || 0),
    duplicateCount: Number(data.duplicateCount || 0),
  };
}

export async function fetchMfmBatchesAdmin(options?: { forceFresh?: boolean }): Promise<MfmBulkGenerationBatch[]> {
  const now = Date.now();
  if (!options?.forceFresh && mfmBatchesClientCache && now < mfmBatchesClientCache.expiresAt) {
    return mfmBatchesClientCache.data;
  }
  if (!options?.forceFresh && mfmBatchesInFlight) {
    return mfmBatchesInFlight;
  }
  const promise = (async () => {
    const endpoint = '/api/mfm-certificates/batches';
    const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load bulk batch history.');
    if (!res.ok || !data?.success) {
      throw new Error(formatMfmApiError(res, data, 'Failed to load bulk batch history.', endpoint));
    }
    const list = Array.isArray(data.batches) ? data.batches : [];
    mfmBatchesClientCache = { data: list, expiresAt: Date.now() + 30_000 };
    return list;
  })();

  mfmBatchesInFlight = promise;
  try {
    return await promise;
  } finally {
    if (mfmBatchesInFlight === promise) mfmBatchesInFlight = null;
  }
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
  invalidateMfmAllClientCaches();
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
    trainingTopics?: string[];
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
  const endpoint = '/api/mfm-certificates/bulk-generate';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to process bulk certificate generation.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to process bulk certificate generation.', endpoint));
  }
  invalidateMfmAllClientCaches();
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
    trainingTopics?: string[];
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
  const endpoint = `/api/mfm-certificates/${encodeURIComponent(certificateId)}/reissue`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to reissue certificate.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to reissue certificate.', endpoint));
  }
  invalidateMfmAllClientCaches();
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
  const endpoint = `/api/mfm-certificates/${encodeURIComponent(certificateId)}/revoke`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    },
    'Failed to revoke certificate.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to revoke certificate.', endpoint));
  }
  invalidateMfmAllClientCaches();
  return data.certificate;
}

export async function deleteMfmCertificateAdmin(
  certificateId: string,
  reason?: string
): Promise<{ deletedId: string; certificateNumber: string }> {
  const endpoint = `/api/mfm-certificates/${encodeURIComponent(certificateId)}`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason || '' }),
    },
    'Failed to delete certificate.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to delete certificate.', endpoint));
  }
  invalidateMfmAllClientCaches();
  return {
    deletedId: data.deletedId || certificateId,
    certificateNumber: data.certificateNumber || '',
  };
}

export async function bulkDeleteMfmCertificatesAdmin(
  certificateIds: string[],
  reason?: string
): Promise<{ deletedCount: number; deletedIds: string[]; failedCount: number }> {
  const endpoint = '/api/mfm-certificates/bulk-delete';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ certificateIds, reason: reason || '' }),
    },
    'Failed to delete selected certificates.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to delete selected certificates.', endpoint));
  }
  invalidateMfmAllClientCaches();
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
  const endpoint = `/api/mfm-certificates/${encodeURIComponent(certificateId)}/send-email`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
    'Failed to send certificate email.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to send certificate email.', endpoint));
  }
  invalidateMfmOverviewClientCache();
  return { certificate: data.certificate, emailLog: data.emailLog };
}

export async function sendBulkMfmCertificateEmailsAdmin(certificateIds: string[]): Promise<{
  sentCount: number;
  failedCount: number;
  failed: Array<{ certificateId: string; certificateNumber: string; error: string }>;
}> {
  const endpoint = '/api/mfm-certificates/send-bulk-email';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ certificateIds }),
    },
    'Bulk email delivery failed.'
  );
  if (!res.ok && !data?.sentCount) {
    throw new Error(formatMfmApiError(res, data, 'Bulk email delivery failed.', endpoint));
  }
  invalidateMfmOverviewClientCache();
  return {
    sentCount: Number(data?.sentCount || 0),
    failedCount: Number(data?.failedCount || 0),
    failed: Array.isArray(data?.failed) ? data.failed : [],
  };
}

export async function fetchMfmEmailLogsAdmin(
  status?: string
): Promise<{ emails: MfmCertificateEmailLog[]; resendConfigured: boolean }> {
  const endpoint = '/api/mfm-certificates/emails' + (status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '');
  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to fetch email delivery logs.');
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to fetch email delivery logs.', endpoint));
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
  const endpoint = `/api/mfm-certificates/emails/${encodeURIComponent(emailId)}/retry`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
    'Retry delivery failed.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Retry delivery failed.', endpoint));
  }
  invalidateMfmOverviewClientCache();
  return { emailLog: data.emailLog, certificate: data.certificate };
}

export async function fetchMfmTrainingsAdmin(options?: { forceFresh?: boolean }): Promise<MfmTrainingProgramme[]> {
  const now = Date.now();
  if (!options?.forceFresh && mfmTrainingsClientCache && now < mfmTrainingsClientCache.expiresAt) {
    return mfmTrainingsClientCache.data;
  }
  if (!options?.forceFresh && mfmTrainingsInFlight) {
    return mfmTrainingsInFlight;
  }
  const promise = (async () => {
    const endpoint = '/api/mfm-certificates/trainings';
    const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to fetch training programmes.');
    if (!res.ok || !data?.success) {
      throw new Error(formatMfmApiError(res, data, 'Failed to fetch training programmes.', endpoint));
    }
    const list = Array.isArray(data.trainings) ? data.trainings : [];
    mfmTrainingsClientCache = { data: list, expiresAt: Date.now() + 30_000 };
    return list;
  })();

  mfmTrainingsInFlight = promise;
  try {
    return await promise;
  } finally {
    if (mfmTrainingsInFlight === promise) mfmTrainingsInFlight = null;
  }
}

export async function saveMfmTrainingAdmin(
  payload: Partial<MfmTrainingProgramme>,
  existingId?: string
): Promise<MfmTrainingProgramme> {
  const endpoint = existingId
    ? `/api/mfm-certificates/trainings/${encodeURIComponent(existingId)}`
    : '/api/mfm-certificates/trainings';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: existingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to save training programme.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to save training programme.', endpoint));
  }
  invalidateMfmAllClientCaches();
  return data.training;
}

export async function fetchMfmAuditLogsAdmin(): Promise<MfmCertificateAuditLog[]> {
  const endpoint = '/api/mfm-certificates/audit-logs';
  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load audit logs.');
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to load audit logs.', endpoint));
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
