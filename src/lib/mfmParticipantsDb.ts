import { collection, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import type {
  MfmCertificateType,
  MfmFormsListItem,
  MfmFormsSyncResponse,
  MfmParticipantDuplicateAction,
  MfmParticipantImportBatch,
  MfmParticipantImportSource,
  MfmParticipantRecord,
} from '../types';
import { fetchAdminApi } from './db';
import { formatMfmApiError, safeFetchMfmAdmin } from './mfmCertificatesDb';
import { auth, db, handleFirestoreError, isUserAdmin, OperationType } from './firebase';

export interface MfmFallbackListResult<T> {
  items: T[];
  source: 'api' | 'firestore_fallback';
  warning?: string;
}

const OUTDATED_DEPLOY_WARNING =
  'Showing synced Firestore records because the live backend is running an older Cloudflare Pages build without the new Participant Import API routes. Redeploy the latest build to enable full D1 sync, document OCR, and Forms proxy endpoints.';

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

/**
 * Best-effort mirror to Firestore `mfm_participants` / `mfm_import_batches`
 * strictly when signed in as a verified admin (never breaks primary API saves).
 */
async function mirrorBatchToFirestore(batch: MfmParticipantImportBatch): Promise<void> {
  if (!auth.currentUser || !isUserAdmin(auth.currentUser)) return;
  const path = `mfm_import_batches/${batch.id}`;
  try {
    await setDoc(doc(db, 'mfm_import_batches', batch.id), stripUndefined(batch), { merge: true });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Logged by handleFirestoreError; primary server DB remains authoritative
    }
  }
}

async function mirrorParticipantToFirestore(p: MfmParticipantRecord): Promise<void> {
  if (!auth.currentUser || !isUserAdmin(auth.currentUser)) return;
  const path = `mfm_participants/${p.id}`;
  try {
    await setDoc(doc(db, 'mfm_participants', p.id), stripUndefined(p), { merge: true });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Logged by handleFirestoreError; primary server DB remains authoritative
    }
  }
}

async function readParticipantsFromFirestoreFallback(): Promise<MfmParticipantRecord[]> {
  if (!auth.currentUser || !isUserAdmin(auth.currentUser)) return [];
  const path = 'mfm_participants';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    const rows: MfmParticipantRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as MfmParticipantRecord;
      if (data && data.id) rows.push(data);
    });
    return rows.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // Fall back to empty array with warning shown by caller
    }
    return [];
  }
}

async function readImportBatchesFromFirestoreFallback(): Promise<MfmParticipantImportBatch[]> {
  if (!auth.currentUser || !isUserAdmin(auth.currentUser)) return [];
  const path = 'mfm_import_batches';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const rows: MfmParticipantImportBatch[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as MfmParticipantImportBatch;
      if (data && data.id) rows.push(data);
    });
    return rows.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch {
      // Fall back to empty array with warning shown by caller
    }
    return [];
  }
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error(`Unable to read file "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function archiveSourceDocumentOnServer(params: {
  file: File;
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
}): Promise<{
  importBatchId: string;
  privateStorageArchived: boolean;
  participants: MfmParticipantRecord[];
} | null> {
  try {
    if (params.file.size > 15 * 1024 * 1024) return null;
    const base64Data = await fileToBase64(params.file);
    const endpoint = '/api/mfm-certificates/extract-document';
    const { res, data } = await safeFetchMfmAdmin(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: params.file.name,
          mimeType: params.file.type || '',
          base64Data,
          trainingId: params.trainingId || null,
          trainingTitle: params.trainingTitle || '',
          certificateType: params.certificateType || '',
        }),
      },
      `Could not archive "${params.file.name}".`
    );
    if (!res.ok || !data?.success) return null;
    return {
      importBatchId: data.importBatchId,
      privateStorageArchived: Boolean(data.privateStorageArchived),
      participants: Array.isArray(data.participants) ? data.participants : [],
    };
  } catch {
    return null;
  }
}

export async function extractDocumentOnServer(params: {
  file: File;
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
}): Promise<{
  importBatchId: string;
  source: MfmParticipantImportSource;
  fileName: string;
  extractionMethod: string;
  clientOcrRequired?: boolean;
  privateStorageArchived: boolean;
  participants: MfmParticipantRecord[];
}> {
  const base64Data = await fileToBase64(params.file);
  const endpoint = '/api/mfm-certificates/extract-document';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: params.file.name,
        mimeType: params.file.type || '',
        base64Data,
        trainingId: params.trainingId || null,
        trainingTitle: params.trainingTitle || '',
        certificateType: params.certificateType || '',
      }),
    },
    `Failed to validate "${params.file.name}".`
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, `Failed to validate "${params.file.name}".`, endpoint));
  }
  return {
    importBatchId: data.importBatchId,
    source: data.source,
    fileName: data.fileName || params.file.name,
    extractionMethod: data.extractionMethod || 'open_source_extraction',
    clientOcrRequired: Boolean(data.clientOcrRequired),
    privateStorageArchived: Boolean(data.privateStorageArchived),
    participants: Array.isArray(data.participants) ? data.participants : [],
  };
}

export async function fetchMfmParticipantsWithFallback(filters?: {
  search?: string;
  programme?: string;
  batchId?: string;
  source?: string;
  status?: string;
}): Promise<MfmFallbackListResult<MfmParticipantRecord>> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.programme && filters.programme !== 'all') qs.set('programme', filters.programme);
  if (filters?.batchId && filters.batchId !== 'all') qs.set('batchId', filters.batchId);
  if (filters?.source && filters.source !== 'all') qs.set('source', filters.source);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const endpoint = `/api/mfm-certificates/participants${suffix}`;

  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load registered participants.');
  if (res.ok && data?.success) {
    return {
      items: Array.isArray(data.participants) ? data.participants : [],
      source: 'api',
    };
  }

  if (res.status === 404) {
    const items = await readParticipantsFromFirestoreFallback();
    return {
      items,
      source: 'firestore_fallback',
      warning: OUTDATED_DEPLOY_WARNING,
    };
  }

  throw new Error(formatMfmApiError(res, data, 'Failed to load registered participants.', endpoint));
}

export async function fetchMfmParticipantsAdmin(filters?: {
  search?: string;
  programme?: string;
  batchId?: string;
  source?: string;
  status?: string;
}): Promise<MfmParticipantRecord[]> {
  const result = await fetchMfmParticipantsWithFallback(filters);
  return result.items;
}

export async function bulkSaveMfmParticipantsAdmin(params: {
  participants: MfmParticipantRecord[];
  duplicateStrategy: MfmParticipantDuplicateAction;
  importBatchId?: string | null;
  source: MfmParticipantImportSource;
  sourceFileName?: string;
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType | '';
  formsSlug?: string;
  formsTitle?: string;
  notes?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<{
  importBatchId: string;
  saved: MfmParticipantRecord[];
  updated: MfmParticipantRecord[];
  skipped: Array<{ fullName: string; email: string; reason: string }>;
  failed: Array<{ fullName: string; email: string; error: string }>;
}> {
  const CHUNK = 100;
  const allSaved: MfmParticipantRecord[] = [];
  const allUpdated: MfmParticipantRecord[] = [];
  const allSkipped: Array<{ fullName: string; email: string; reason: string }> = [];
  const allFailed: Array<{ fullName: string; email: string; error: string }> = [];
  let activeBatchId = params.importBatchId || `mfm_imp_${Date.now().toString(36)}`;

  for (let i = 0; i < params.participants.length; i += CHUNK) {
    const slice = params.participants.slice(i, i + CHUNK);
    const endpoint = '/api/mfm-certificates/participants/bulk-save';
    const { res, data } = await safeFetchMfmAdmin(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participants: slice,
          duplicateStrategy: params.duplicateStrategy,
          importBatchId: activeBatchId,
          source: params.source,
          sourceFileName: params.sourceFileName || '',
          trainingId: params.trainingId || null,
          trainingTitle: params.trainingTitle || '',
          certificateType: params.certificateType || '',
          formsSlug: params.formsSlug || '',
          formsTitle: params.formsTitle || '',
          notes: params.notes || '',
        }),
      },
      'Failed to save participant batch.'
    );
    if (!res.ok || !data?.success) {
      throw new Error(formatMfmApiError(res, data, 'Failed to save participant batch.', endpoint));
    }
    activeBatchId = data.importBatchId || activeBatchId;
    const savedRows: MfmParticipantRecord[] = Array.isArray(data.saved) ? data.saved : [];
    const updatedRows: MfmParticipantRecord[] = Array.isArray(data.updated) ? data.updated : [];
    allSaved.push(...savedRows);
    allUpdated.push(...updatedRows);
    if (Array.isArray(data.skipped)) allSkipped.push(...data.skipped);
    if (Array.isArray(data.failed)) allFailed.push(...data.failed);
    params.onProgress?.(Math.min(i + slice.length, params.participants.length), params.participants.length);
  }

  // Optional Firestore mirror for cross-device admin visibility (first 50 records to protect quota)
  for (const rec of [...allSaved, ...allUpdated].slice(0, 50)) {
    void mirrorParticipantToFirestore(rec);
  }
  const nowIso = new Date().toISOString();
  void mirrorBatchToFirestore({
    id: activeBatchId,
    source: params.source,
    sourceFileName: params.sourceFileName || '',
    trainingId: params.trainingId || null,
    trainingTitle: params.trainingTitle || '',
    totalDetected: params.participants.length,
    extractedCount: allSaved.length + allUpdated.length,
    savedCount: allSaved.length,
    updatedCount: allUpdated.length,
    skippedDuplicateCount: allSkipped.length,
    reviewCount: allSaved.filter((p) => p.status === 'needs_review').length,
    invalidCount: allFailed.length,
    status: 'completed',
    createdBy: auth.currentUser?.email || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    importBatchId: activeBatchId,
    saved: allSaved,
    updated: allUpdated,
    skipped: allSkipped,
    failed: allFailed,
  };
}

export async function updateMfmParticipantAdmin(
  id: string,
  patch: Partial<MfmParticipantRecord>
): Promise<MfmParticipantRecord> {
  const endpoint = `/api/mfm-certificates/participants/${encodeURIComponent(id)}`;
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
    'Failed to update participant record.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to update participant record.', endpoint));
  }
  return data.participant;
}

export async function deleteMfmParticipantAdmin(id: string): Promise<void> {
  const endpoint = `/api/mfm-certificates/participants/${encodeURIComponent(id)}`;
  const { res, data } = await safeFetchMfmAdmin(endpoint, { method: 'DELETE' }, 'Failed to delete participant record.');
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to delete participant record.', endpoint));
  }
}

export async function bulkDeleteMfmParticipantsAdmin(ids: string[]): Promise<number> {
  const endpoint = '/api/mfm-certificates/participants/bulk-delete';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    },
    'Failed to delete selected participants.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to delete selected participants.', endpoint));
  }
  return Number(data.deletedCount || 0);
}

export async function fetchMfmImportBatchesWithFallback(): Promise<MfmFallbackListResult<MfmParticipantImportBatch>> {
  const endpoint = '/api/mfm-certificates/import-batches';
  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to load import history.');
  if (res.ok && data?.success) {
    return {
      items: Array.isArray(data.batches) ? data.batches : [],
      source: 'api',
    };
  }

  if (res.status === 404) {
    const items = await readImportBatchesFromFirestoreFallback();
    return {
      items,
      source: 'firestore_fallback',
      warning: OUTDATED_DEPLOY_WARNING,
    };
  }

  throw new Error(formatMfmApiError(res, data, 'Failed to load import history.', endpoint));
}

export async function fetchMfmImportBatchesAdmin(): Promise<MfmParticipantImportBatch[]> {
  const result = await fetchMfmImportBatchesWithFallback();
  return result.items;
}

export async function downloadPrivateImportSourceFile(batch: MfmParticipantImportBatch): Promise<void> {
  const endpoint = `/api/mfm-certificates/import-batches/${encodeURIComponent(batch.id)}/file`;
  let res: Response;
  try {
    res = await fetchAdminApi(endpoint, { method: 'GET' });
  } catch (err: any) {
    throw new Error(err?.message || 'Unable to reach server to download archived source document.');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(formatMfmApiError(res, err, 'Unable to download archived source document.', endpoint));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = batch.sourceFileName || `import_${batch.id}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchTonyGistsFormsList(): Promise<{
  configured: boolean;
  setupRequired?: boolean;
  message?: string;
  forms: MfmFormsListItem[];
}> {
  const endpoint = '/api/mfm-certificates/forms/list';
  const { res, data } = await safeFetchMfmAdmin(endpoint, undefined, 'Failed to fetch TonyGists Forms list.');
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to fetch TonyGists Forms list.', endpoint));
  }
  return {
    configured: Boolean(data.configured),
    setupRequired: Boolean(data.setupRequired),
    message: data.message,
    forms: Array.isArray(data.forms) ? data.forms : [],
  };
}

export async function fetchTonyGistsFormSubmissions(params: {
  formUrlOrSlug: string;
  trainingId?: string | null;
  trainingTitle?: string;
  onlyNew?: boolean;
}): Promise<MfmFormsSyncResponse> {
  const endpoint = '/api/mfm-certificates/forms/submissions';
  const { res, data } = await safeFetchMfmAdmin(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    'Failed to retrieve form submissions.'
  );
  if (!res.ok || !data?.success) {
    throw new Error(formatMfmApiError(res, data, 'Failed to retrieve form submissions.', endpoint));
  }
  return data as MfmFormsSyncResponse;
}
