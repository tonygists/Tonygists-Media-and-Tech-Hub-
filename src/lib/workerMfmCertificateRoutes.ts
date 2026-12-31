import type {
  MfmBulkGenerationBatch,
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmDashboardOverview,
  MfmParticipantDuplicateAction,
  MfmParticipantImportBatch,
  MfmParticipantImportSource,
  MfmParticipantRecord,
  MfmRecipientLookupMatch,
  MfmTrainingProgramme,
} from '../types';
import {
  buildD1QuotaExceededResponse,
  chunkArray,
  createTtlCache,
  isD1QuotaExceededError,
  parsePaginationParams,
  safeSqlCount,
} from './d1Optimization';
import {
  extractFromDocxBytes,
  hydrateMfmImportBatchFromRow,
  hydrateMfmParticipantFromRow,
  makeParticipantId,
  normalizeExtractedParticipant,
  normalizeNameForCompare,
} from './mfmParticipantExtractor';
import type { AdminAuthorizationResult } from './firebaseTokenVerifier';
import {
  MFM_OFFICIAL_BRANDING,
  buildMfmCertificateEmailContent,
  buildMfmCertificatesCsv,
  buildMfmDashboardOverview,
  buildMfmVerificationUrl,
  checkMfmVerifyRateLimit,
  generateCryptographicVerificationToken,
  generateUniqueCertificateNumber,
  hydrateMfmAuditLogFromRow,
  hydrateMfmBatchFromRow,
  hydrateMfmCertificateFromRow,
  hydrateMfmEmailLogFromRow,
  hydrateMfmTrainingFromRow,
  isValidMfmEmail,
  sanitizeCleanText,
  toPublicMfmVerificationPayload,
  validateMfmCertificatePayload,
  validateMfmTrainingPayload,
} from './mfmCertificateHelpers';
import {
  buildMfmCertificatePdfFilename,
  generateMfmCertificatePdfBase64,
  generateMfmCertificatePdfBytes,
} from './mfmCertificatePdf';
import {
  buildMfmCertificateDocxFilename,
  generateMfmCertificateDocxBytes,
} from './mfmCertificateDocx';

export interface MfmDirectoryLookupHit {
  email: string;
  fullName: string;
  studentId?: string;
  source: string;
}

export interface MfmStoreAdapter {
  listCertificates(): Promise<MfmCertificateRecord[]>;
  getCertificateById(id: string): Promise<MfmCertificateRecord | null>;
  findCertificateByTokenOrNumber(tokenOrNumber: string): Promise<MfmCertificateRecord | null>;
  saveCertificate(cert: MfmCertificateRecord): Promise<void>;
  deleteCertificate(id: string): Promise<boolean>;
  listTrainings(): Promise<MfmTrainingProgramme[]>;
  getTrainingById(id: string): Promise<MfmTrainingProgramme | null>;
  saveTraining(training: MfmTrainingProgramme): Promise<void>;
  listEmails(certificateId?: string): Promise<MfmCertificateEmailLog[]>;
  getEmailById(id: string): Promise<MfmCertificateEmailLog | null>;
  saveEmail(log: MfmCertificateEmailLog): Promise<void>;
  listAuditLogs(limit?: number): Promise<MfmCertificateAuditLog[]>;
  appendAuditLog(log: MfmCertificateAuditLog): Promise<void>;
  listBatches?(): Promise<MfmBulkGenerationBatch[]>;
  getBatchById?(id: string): Promise<MfmBulkGenerationBatch | null>;
  saveBatch?(batch: MfmBulkGenerationBatch): Promise<void>;
  listParticipants?(): Promise<MfmParticipantRecord[]>;
  getParticipantById?(id: string): Promise<MfmParticipantRecord | null>;
  saveParticipant?(participant: MfmParticipantRecord): Promise<void>;
  deleteParticipant?(id: string): Promise<boolean>;
  listImportBatches?(): Promise<MfmParticipantImportBatch[]>;
  getImportBatchById?(id: string): Promise<MfmParticipantImportBatch | null>;
  saveImportBatch?(batch: MfmParticipantImportBatch): Promise<void>;
  lookupDirectoryByEmails?(emails: string[]): Promise<MfmDirectoryLookupHit[]>;
  getDashboardOverviewStats?(): Promise<MfmDashboardOverview>;
  getHealthCounts?(): Promise<{
    certificatesCount: number;
    trainingsCount: number;
    participantsCount: number;
    importBatchesCount: number;
  }>;
  listCertificatesByEmails?(emails: string[]): Promise<MfmCertificateRecord[]>;
  getCertificateEmailStatusesByIds?(ids: string[]): Promise<Map<string, string>>;
  listCertificatesPaginated?(opts: {
    limit: number;
    offset: number;
    search?: string;
    programme?: string;
    type?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<{ certificates: MfmCertificateRecord[]; totalCount: number }>;
  listParticipantsPaginated?(opts: {
    limit: number;
    offset: number;
    search?: string;
    programme?: string;
    batchId?: string;
    source?: string;
    status?: string;
  }): Promise<{ participants: MfmParticipantRecord[]; total: number }>;
  listEmailsPaginated?(opts: {
    certificateId?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ emails: MfmCertificateEmailLog[]; totalCount: number }>;
  listAuditLogsPaginated?(opts: {
    limit: number;
    offset: number;
  }): Promise<{ logs: MfmCertificateAuditLog[]; totalCount: number }>;
  listCertificateNumbers?(yearPrefix?: string): Promise<string[]>;
  saveCertificatesBatch?(certs: MfmCertificateRecord[]): Promise<void>;
  saveParticipantsBatch?(participants: MfmParticipantRecord[]): Promise<void>;
  appendAuditLogsBatch?(logs: MfmCertificateAuditLog[]): Promise<void>;
}

// Per-isolate caches for read-heavy MFM dashboard & catalog endpoints (invalidated on every write)
const MFM_OVERVIEW_TTL_MS = 60_000;
const MFM_HEALTH_TTL_MS = 60_000;
const MFM_TRAININGS_TTL_MS = 60_000;
const MFM_BATCHES_TTL_MS = 45_000;

export const mfmOverviewCache = createTtlCache<{ overview: MfmDashboardOverview; resendConfigured: boolean }>(
  MFM_OVERVIEW_TTL_MS,
  { maxEntries: 16, staleGraceMs: 600_000 }
);
export const mfmHealthCache = createTtlCache<{
  certificatesCount: number;
  trainingsCount: number;
  participantsCount: number;
  importBatchesCount: number;
}>(MFM_HEALTH_TTL_MS, { maxEntries: 16, staleGraceMs: 600_000 });
export const mfmTrainingsCache = createTtlCache<MfmTrainingProgramme[]>(MFM_TRAININGS_TTL_MS, {
  maxEntries: 16,
  staleGraceMs: 600_000,
});
export const mfmBatchesCache = createTtlCache<MfmBulkGenerationBatch[]>(MFM_BATCHES_TTL_MS, {
  maxEntries: 16,
  staleGraceMs: 600_000,
});

export function invalidateMfmCaches(scope: 'all' | 'overview' | 'trainings' | 'batches' | 'health' = 'all'): void {
  if (scope === 'all') {
    mfmOverviewCache.clear();
    mfmHealthCache.clear();
    mfmTrainingsCache.clear();
    mfmBatchesCache.clear();
    return;
  }
  if (scope === 'overview') mfmOverviewCache.clear();
  if (scope === 'trainings') mfmTrainingsCache.clear();
  if (scope === 'batches') mfmBatchesCache.clear();
  if (scope === 'health') mfmHealthCache.clear();
}

// Explicit SQL column lists (avoid SELECT * overhead)
const MFM_CERT_COLS = [
  'id', 'certificate_number', 'verification_token', 'version',
  'parent_certificate_id', 'supersedes_certificate_number', 'superseded_by_certificate_id',
  'training_id', 'training_title', 'certificate_type', 'student_name', 'student_email',
  'commencement_date', 'completion_date', 'issue_date', 'remarks',
  'student_id', 'signatory', 'institution_name', 'template', 'category_label', 'batch_id',
  'status', 'revocation_reason', 'revoked_at', 'revoked_by',
  'verification_count', 'last_verified_at', 'email_status', 'last_emailed_at',
  'created_by', 'created_at', 'updated_at',
].join(', ');

const MFM_TRAINING_COLS = [
  'id', 'title', 'description', 'default_certificate_type',
  'commencement_date', 'completion_date', 'default_issue_date',
  'facilitator', 'venue', 'remarks', 'status',
  'created_by', 'updated_by', 'created_at', 'updated_at',
].join(', ');

const MFM_EMAIL_COLS = [
  'id', 'certificate_id', 'certificate_number', 'recipient_email', 'recipient_name',
  'subject', 'status', 'provider', 'provider_message_id', 'error_message',
  'attempt_count', 'sent_by', 'created_at', 'updated_at',
].join(', ');

const MFM_AUDIT_COLS = [
  'id', 'certificate_id', 'certificate_number', 'training_id',
  'action', 'actor', 'actor_role', 'details', 'metadata_json',
  'ip_hash', 'user_agent', 'created_at',
].join(', ');

const MFM_BATCH_COLS = [
  'id', 'source', 'training_id', 'training_title', 'certificate_type',
  'category_label', 'signatory', 'institution_name', 'template',
  'total_recipients', 'generated_count', 'skipped_duplicate_count', 'failed_count',
  'emails_sent_count', 'emails_failed_count', 'certificate_ids_json',
  'download_count', 'last_downloaded_at', 'created_by', 'created_at', 'updated_at',
].join(', ');

const MFM_PARTICIPANT_COLS = [
  'id', 'full_name', 'first_name', 'middle_name', 'last_name', 'email', 'phone', 'gender',
  'organisation', 'department', 'position', 'state', 'country', 'registration_number',
  'training_id', 'training_title', 'certificate_type', 'custom_fields_json',
  'source', 'source_file_name', 'import_batch_id', 'forms_submission_id', 'forms_slug',
  'status', 'confidence_score', 'extraction_warnings_json', 'extraction_errors_json',
  'certificate_id', 'certificate_number', 'created_by', 'updated_by', 'created_at', 'updated_at',
].join(', ');

const MFM_IMPORT_BATCH_COLS = [
  'id', 'source', 'source_file_name', 'source_file_mime', 'source_file_size',
  'private_storage_key', 'forms_slug', 'forms_title', 'training_id', 'training_title',
  'total_detected', 'extracted_count', 'saved_count', 'updated_count',
  'skipped_duplicate_count', 'review_count', 'invalid_count', 'status',
  'error_message', 'notes', 'created_by', 'created_at', 'updated_at',
].join(', ');

export interface MfmEmailSendResult {
  success: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  code?: string;
  statusCode?: number;
}

export type MfmEmailSenderFn = (params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  fromName: string;
  attachments: Array<{ filename: string; content: string; content_type: string }>;
  idempotencyKey?: string;
}) => Promise<MfmEmailSendResult>;

let mfmD1TablesEnsured = false;

export async function ensureMfmCertificatesD1Tables(db: any): Promise<void> {
  if (!db || !db.prepare || mfmD1TablesEnsured) return;
  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_trainings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        default_certificate_type TEXT NOT NULL DEFAULT 'completion',
        commencement_date TEXT NOT NULL,
        completion_date TEXT NOT NULL,
        default_issue_date TEXT NOT NULL,
        facilitator TEXT NOT NULL DEFAULT '',
        venue TEXT NOT NULL DEFAULT '13 Olasimbo Street, Onike, Yaba',
        remarks TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        created_by TEXT DEFAULT '',
        updated_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`
      CREATE INDEX IF NOT EXISTS idx_mfm_trainings_status ON mfm_trainings(status, updated_at DESC)
    `)
    .run();

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_certificates (
        id TEXT PRIMARY KEY,
        certificate_number TEXT UNIQUE NOT NULL,
        verification_token TEXT UNIQUE NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        parent_certificate_id TEXT,
        supersedes_certificate_number TEXT,
        superseded_by_certificate_id TEXT,
        training_id TEXT,
        training_title TEXT NOT NULL,
        certificate_type TEXT NOT NULL DEFAULT 'completion',
        student_name TEXT NOT NULL,
        student_email TEXT NOT NULL,
        commencement_date TEXT NOT NULL,
        completion_date TEXT NOT NULL,
        issue_date TEXT NOT NULL,
        remarks TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'valid',
        revocation_reason TEXT DEFAULT '',
        revoked_at TEXT,
        revoked_by TEXT DEFAULT '',
        verification_count INTEGER NOT NULL DEFAULT 0,
        last_verified_at TEXT,
        email_status TEXT NOT NULL DEFAULT 'not_sent',
        last_emailed_at TEXT,
        created_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_number ON mfm_certificates(certificate_number)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_token ON mfm_certificates(verification_token)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_status_issue ON mfm_certificates(status, issue_date DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_created ON mfm_certificates(created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_training ON mfm_certificates(training_id, created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_email ON mfm_certificates(student_email)`)
    .run();
  try {
    await db
      .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_email_lower ON mfm_certificates(LOWER(student_email))`)
      .run();
  } catch {
    // Ignore if expression index unsupported in SQLite build
  }

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_certificate_emails (
        id TEXT PRIMARY KEY,
        certificate_id TEXT NOT NULL,
        certificate_number TEXT NOT NULL,
        recipient_email TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        subject TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        provider TEXT NOT NULL DEFAULT 'resend',
        provider_message_id TEXT DEFAULT '',
        error_message TEXT DEFAULT '',
        attempt_count INTEGER NOT NULL DEFAULT 1,
        sent_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_cert_emails_cert ON mfm_certificate_emails(certificate_id, created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_cert_emails_created ON mfm_certificate_emails(created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_cert_emails_status ON mfm_certificate_emails(status, created_at DESC)`)
    .run();

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_certificate_audit_logs (
        id TEXT PRIMARY KEY,
        certificate_id TEXT,
        certificate_number TEXT,
        training_id TEXT,
        action TEXT NOT NULL,
        actor TEXT NOT NULL DEFAULT 'system',
        actor_role TEXT NOT NULL DEFAULT 'system',
        details TEXT NOT NULL DEFAULT '',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        ip_hash TEXT DEFAULT '',
        user_agent TEXT DEFAULT '',
        created_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_cert_audit_created ON mfm_certificate_audit_logs(created_at DESC)`)
    .run();

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_certificate_batches (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL DEFAULT 'email_paste',
        training_id TEXT,
        training_title TEXT NOT NULL,
        certificate_type TEXT NOT NULL DEFAULT 'completion',
        category_label TEXT DEFAULT '',
        signatory TEXT DEFAULT '',
        institution_name TEXT DEFAULT '',
        template TEXT DEFAULT 'official_mfm_v1',
        total_recipients INTEGER NOT NULL DEFAULT 0,
        generated_count INTEGER NOT NULL DEFAULT 0,
        skipped_duplicate_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        emails_sent_count INTEGER NOT NULL DEFAULT 0,
        emails_failed_count INTEGER NOT NULL DEFAULT 0,
        certificate_ids_json TEXT NOT NULL DEFAULT '[]',
        download_count INTEGER NOT NULL DEFAULT 0,
        last_downloaded_at TEXT,
        created_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_batches_created ON mfm_certificate_batches(created_at DESC)`)
    .run();

  // Safely add optional columns on existing 0008 databases without failing if already present
  const alterStatements = [
    `ALTER TABLE mfm_certificates ADD COLUMN student_id TEXT DEFAULT ''`,
    `ALTER TABLE mfm_certificates ADD COLUMN signatory TEXT DEFAULT ''`,
    `ALTER TABLE mfm_certificates ADD COLUMN institution_name TEXT DEFAULT ''`,
    `ALTER TABLE mfm_certificates ADD COLUMN template TEXT DEFAULT 'official_mfm_v1'`,
    `ALTER TABLE mfm_certificates ADD COLUMN category_label TEXT DEFAULT ''`,
    `ALTER TABLE mfm_certificates ADD COLUMN batch_id TEXT`,
  ];
  for (const stmt of alterStatements) {
    try {
      await db.prepare(stmt).run();
    } catch {
      // Column likely already exists
    }
  }
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_certs_batch ON mfm_certificates(batch_id)`)
    .run()
    .catch(() => {});

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_import_batches (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        source_file_name TEXT NOT NULL DEFAULT '',
        source_file_mime TEXT NOT NULL DEFAULT '',
        source_file_size INTEGER NOT NULL DEFAULT 0,
        private_storage_key TEXT,
        forms_slug TEXT,
        forms_title TEXT,
        training_id TEXT,
        training_title TEXT NOT NULL DEFAULT '',
        total_detected INTEGER NOT NULL DEFAULT 0,
        extracted_count INTEGER NOT NULL DEFAULT 0,
        saved_count INTEGER NOT NULL DEFAULT 0,
        updated_count INTEGER NOT NULL DEFAULT 0,
        skipped_duplicate_count INTEGER NOT NULL DEFAULT 0,
        review_count INTEGER NOT NULL DEFAULT 0,
        invalid_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'completed',
        error_message TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_import_batches_created ON mfm_import_batches(created_at DESC)`)
    .run();

  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS mfm_participants (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        first_name TEXT NOT NULL DEFAULT '',
        middle_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        gender TEXT NOT NULL DEFAULT '',
        organisation TEXT NOT NULL DEFAULT '',
        department TEXT NOT NULL DEFAULT '',
        position TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        registration_number TEXT NOT NULL DEFAULT '',
        training_id TEXT,
        training_title TEXT NOT NULL DEFAULT '',
        certificate_type TEXT NOT NULL DEFAULT '',
        custom_fields_json TEXT NOT NULL DEFAULT '{}',
        source TEXT NOT NULL DEFAULT 'manual',
        source_file_name TEXT NOT NULL DEFAULT '',
        import_batch_id TEXT,
        forms_submission_id TEXT,
        forms_slug TEXT,
        status TEXT NOT NULL DEFAULT 'approved',
        confidence_score REAL,
        extraction_warnings_json TEXT NOT NULL DEFAULT '[]',
        extraction_errors_json TEXT NOT NULL DEFAULT '[]',
        certificate_id TEXT,
        certificate_number TEXT,
        created_by TEXT NOT NULL DEFAULT '',
        updated_by TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_participants_email ON mfm_participants(email)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_participants_batch ON mfm_participants(import_batch_id)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_participants_created ON mfm_participants(created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_mfm_participants_status_created ON mfm_participants(status, created_at DESC)`)
    .run();

  mfmD1TablesEnsured = true;
}

export function createD1MfmStore(db: any): MfmStoreAdapter {
  return {
    async listCertificates() {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_CERT_COLS} FROM mfm_certificates ORDER BY created_at DESC LIMIT 2000`)
        .all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map(hydrateMfmCertificateFromRow);
    },

    async listCertificatesPaginated(opts) {
      await ensureMfmCertificatesD1Tables(db);
      const conditions: string[] = [];
      const bindings: any[] = [];
      if (opts.programme && opts.programme !== 'all') {
        conditions.push('LOWER(training_title) = LOWER(?)');
        bindings.push(opts.programme);
      }
      if (opts.type && opts.type !== 'all') {
        conditions.push('LOWER(certificate_type) = LOWER(?)');
        bindings.push(opts.type);
      }
      if (opts.status && opts.status !== 'all') {
        conditions.push('LOWER(status) = LOWER(?)');
        bindings.push(opts.status);
      }
      if (opts.dateFrom) {
        conditions.push('issue_date >= ?');
        bindings.push(opts.dateFrom);
      }
      if (opts.dateTo) {
        conditions.push('issue_date <= ?');
        bindings.push(opts.dateTo);
      }
      if (opts.search && opts.search.trim()) {
        const like = `%${opts.search.trim().toLowerCase()}%`;
        conditions.push(
          '(LOWER(student_name) LIKE ? OR LOWER(certificate_number) LIKE ? OR LOWER(training_title) LIKE ? OR LOWER(student_email) LIKE ? OR LOWER(COALESCE(student_id, \'\')) LIKE ?)'
        );
        bindings.push(like, like, like, like, like);
      }
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [countRow, rowsRes] = await Promise.all([
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM mfm_certificates ${whereSql}`)
          .bind(...bindings)
          .first(),
        db
          .prepare(
            `SELECT ${MFM_CERT_COLS} FROM mfm_certificates ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
          )
          .bind(...bindings, opts.limit, opts.offset)
          .all(),
      ]);
      const rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
      return {
        certificates: rows.map(hydrateMfmCertificateFromRow),
        totalCount: safeSqlCount(countRow, 'cnt'),
      };
    },

    async listCertificatesByEmails(emails: string[]) {
      await ensureMfmCertificatesD1Tables(db);
      const unique = Array.from(
        new Set(emails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))
      );
      if (unique.length === 0) return [];
      const results: MfmCertificateRecord[] = [];
      for (const batch of chunkArray(unique, 80)) {
        const placeholders = batch.map(() => '?').join(',');
        const res = await db
          .prepare(
            `SELECT ${MFM_CERT_COLS} FROM mfm_certificates WHERE LOWER(student_email) IN (${placeholders}) ORDER BY created_at DESC`
          )
          .bind(...batch)
          .all();
        const rows = Array.isArray(res?.results) ? res.results : [];
        for (const r of rows) results.push(hydrateMfmCertificateFromRow(r));
      }
      return results;
    },

    async getCertificateEmailStatusesByIds(ids: string[]) {
      await ensureMfmCertificatesD1Tables(db);
      const map = new Map<string, string>();
      const unique = Array.from(new Set(ids.map((i) => String(i || '').trim()).filter(Boolean)));
      if (unique.length === 0) return map;
      for (const batch of chunkArray(unique, 80)) {
        const placeholders = batch.map(() => '?').join(',');
        const res = await db
          .prepare(`SELECT id, email_status FROM mfm_certificates WHERE id IN (${placeholders})`)
          .bind(...batch)
          .all();
        for (const r of Array.isArray(res?.results) ? res.results : []) {
          if (r?.id) map.set(String(r.id), String(r.email_status || 'not_sent'));
        }
      }
      return map;
    },

    async getDashboardOverviewStats(): Promise<MfmDashboardOverview> {
      await ensureMfmCertificatesD1Tables(db);
      const [certTotalsRow, progRes, emailStatsRes, trnCountRow, auditRes] = await Promise.all([
        db
          .prepare(`
            SELECT
              COUNT(*) AS total_generated,
              COALESCE(SUM(CASE WHEN status = 'valid' THEN 1 ELSE 0 END), 0) AS total_valid,
              COALESCE(SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END), 0) AS total_revoked,
              COALESCE(SUM(CASE WHEN status = 'superseded' THEN 1 ELSE 0 END), 0) AS total_superseded,
              COALESCE(SUM(COALESCE(verification_count, 0)), 0) AS total_verified
            FROM mfm_certificates
          `)
          .first(),
        db
          .prepare(`
            SELECT
              COALESCE(NULLIF(TRIM(training_title), ''), 'Untitled Training') AS training_title,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'valid' THEN 1 ELSE 0 END), 0) AS valid,
              COALESCE(SUM(CASE WHEN status != 'valid' THEN 1 ELSE 0 END), 0) AS revoked,
              COALESCE(SUM(COALESCE(verification_count, 0)), 0) AS verified
            FROM mfm_certificates
            GROUP BY COALESCE(NULLIF(TRIM(training_title), ''), 'Untitled Training')
            ORDER BY total DESC
            LIMIT 100
          `)
          .all(),
        db
          .prepare(`
            SELECT
              COALESCE(SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END), 0) AS emails_sent,
              COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS emails_failed
            FROM mfm_certificate_emails
          `)
          .first(),
        db.prepare(`SELECT COUNT(*) AS cnt FROM mfm_trainings`).first(),
        db
          .prepare(`SELECT ${MFM_AUDIT_COLS} FROM mfm_certificate_audit_logs ORDER BY created_at DESC LIMIT 25`)
          .all(),
      ]);

      const progRows = Array.isArray(progRes?.results) ? progRes.results : [];
      const auditRows = Array.isArray(auditRes?.results) ? auditRes.results : [];

      return {
        totalGenerated: safeSqlCount(certTotalsRow, 'total_generated'),
        totalValid: safeSqlCount(certTotalsRow, 'total_valid'),
        totalVerified: safeSqlCount(certTotalsRow, 'total_verified'),
        totalRevoked: safeSqlCount(certTotalsRow, 'total_revoked'),
        totalSuperseded: safeSqlCount(certTotalsRow, 'total_superseded'),
        emailsSent: safeSqlCount(emailStatsRes, 'emails_sent'),
        emailsFailed: safeSqlCount(emailStatsRes, 'emails_failed'),
        totalTrainings: safeSqlCount(trnCountRow, 'cnt'),
        programmeBreakdown: progRows.map((r: any) => ({
          trainingTitle: String(r?.training_title || 'Untitled Training'),
          total: safeSqlCount(r, 'total'),
          valid: safeSqlCount(r, 'valid'),
          revoked: safeSqlCount(r, 'revoked'),
          verified: safeSqlCount(r, 'verified'),
        })),
        recentActivity: auditRows.map(hydrateMfmAuditLogFromRow),
      };
    },

    async getHealthCounts() {
      await ensureMfmCertificatesD1Tables(db);
      const [cRow, tRow, pRow, bRow] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS cnt FROM mfm_certificates').first(),
        db.prepare('SELECT COUNT(*) AS cnt FROM mfm_trainings').first(),
        db.prepare('SELECT COUNT(*) AS cnt FROM mfm_participants').first(),
        db.prepare('SELECT COUNT(*) AS cnt FROM mfm_import_batches').first(),
      ]);
      return {
        certificatesCount: safeSqlCount(cRow, 'cnt'),
        trainingsCount: safeSqlCount(tRow, 'cnt'),
        participantsCount: safeSqlCount(pRow, 'cnt'),
        importBatchesCount: safeSqlCount(bRow, 'cnt'),
      };
    },

    async getCertificateById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_CERT_COLS} FROM mfm_certificates WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmCertificateFromRow(row) : null;
    },

    async findCertificateByTokenOrNumber(tokenOrNumber: string) {
      await ensureMfmCertificatesD1Tables(db);
      const clean = String(tokenOrNumber || '').trim();
      if (!clean) return null;
      const byToken = await db
        .prepare(`SELECT ${MFM_CERT_COLS} FROM mfm_certificates WHERE verification_token = ? LIMIT 1`)
        .bind(clean)
        .first();
      if (byToken) return hydrateMfmCertificateFromRow(byToken);
      const byNumber = await db
        .prepare(`SELECT ${MFM_CERT_COLS} FROM mfm_certificates WHERE UPPER(certificate_number) = UPPER(?) LIMIT 1`)
        .bind(clean)
        .first();
      return byNumber ? hydrateMfmCertificateFromRow(byNumber) : null;
    },

    async saveCertificate(cert: MfmCertificateRecord) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_certificates (
            id, certificate_number, verification_token, version,
            parent_certificate_id, supersedes_certificate_number, superseded_by_certificate_id,
            training_id, training_title, certificate_type, student_name, student_email,
            commencement_date, completion_date, issue_date, remarks,
            student_id, signatory, institution_name, template, category_label, batch_id,
            status, revocation_reason, revoked_at, revoked_by,
            verification_count, last_verified_at, email_status, last_emailed_at,
            created_by, created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?
          )
          ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            superseded_by_certificate_id = excluded.superseded_by_certificate_id,
            revocation_reason = excluded.revocation_reason,
            revoked_at = excluded.revoked_at,
            revoked_by = excluded.revoked_by,
            verification_count = excluded.verification_count,
            last_verified_at = excluded.last_verified_at,
            email_status = excluded.email_status,
            last_emailed_at = excluded.last_emailed_at,
            updated_at = excluded.updated_at
        `)
        .bind(
          cert.id,
          cert.certificateNumber,
          cert.verificationToken,
          cert.version,
          cert.parentCertificateId ?? null,
          cert.supersedesCertificateNumber ?? null,
          cert.supersededByCertificateId ?? null,
          cert.trainingId ?? null,
          cert.trainingTitle,
          cert.certificateType,
          cert.studentName,
          cert.studentEmail,
          cert.commencementDate,
          cert.completionDate,
          cert.issueDate,
          cert.remarks || '',
          cert.studentId || '',
          cert.signatory || '',
          cert.institutionName || '',
          cert.template || 'official_mfm_v1',
          cert.categoryLabel || '',
          cert.batchId ?? null,
          cert.status,
          cert.revocationReason || '',
          cert.revokedAt ?? null,
          cert.revokedBy ?? null,
          cert.verificationCount,
          cert.lastVerifiedAt ?? null,
          cert.emailStatus,
          cert.lastEmailedAt ?? null,
          cert.createdBy || '',
          cert.createdAt,
          cert.updatedAt
        )
        .run();
      invalidateMfmCaches('overview');
      invalidateMfmCaches('batches');
      invalidateMfmCaches('health');
    },

    async listCertificateNumbers(yearPrefix?: string) {
      await ensureMfmCertificatesD1Tables(db);
      const cleanPrefix = String(yearPrefix || '').trim();
      const res = cleanPrefix
        ? await db
            .prepare('SELECT certificate_number FROM mfm_certificates WHERE certificate_number LIKE ?')
            .bind(`${cleanPrefix}%`)
            .all()
        : await db.prepare('SELECT certificate_number FROM mfm_certificates').all();
      return (Array.isArray(res?.results) ? res.results : [])
        .map((r: any) => String(r?.certificate_number || '').trim())
        .filter(Boolean);
    },

    async saveCertificatesBatch(certs: MfmCertificateRecord[]) {
      if (!Array.isArray(certs) || certs.length === 0) return;
      await ensureMfmCertificatesD1Tables(db);
      const sql = `
        INSERT INTO mfm_certificates (
          id, certificate_number, verification_token, version,
          parent_certificate_id, supersedes_certificate_number, superseded_by_certificate_id,
          training_id, training_title, certificate_type, student_name, student_email,
          commencement_date, completion_date, issue_date, remarks,
          student_id, signatory, institution_name, template, category_label, batch_id,
          status, revocation_reason, revoked_at, revoked_by,
          verification_count, last_verified_at, email_status, last_emailed_at,
          created_by, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?
        )
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          superseded_by_certificate_id = excluded.superseded_by_certificate_id,
          revocation_reason = excluded.revocation_reason,
          revoked_at = excluded.revoked_at,
          revoked_by = excluded.revoked_by,
          verification_count = excluded.verification_count,
          last_verified_at = excluded.last_verified_at,
          email_status = excluded.email_status,
          last_emailed_at = excluded.last_emailed_at,
          updated_at = excluded.updated_at
      `;
      const bindCert = (cert: MfmCertificateRecord) =>
        db.prepare(sql).bind(
          cert.id,
          cert.certificateNumber,
          cert.verificationToken,
          cert.version,
          cert.parentCertificateId ?? null,
          cert.supersedesCertificateNumber ?? null,
          cert.supersededByCertificateId ?? null,
          cert.trainingId ?? null,
          cert.trainingTitle,
          cert.certificateType,
          cert.studentName,
          cert.studentEmail,
          cert.commencementDate,
          cert.completionDate,
          cert.issueDate,
          cert.remarks || '',
          cert.studentId || '',
          cert.signatory || '',
          cert.institutionName || '',
          cert.template || 'official_mfm_v1',
          cert.categoryLabel || '',
          cert.batchId ?? null,
          cert.status,
          cert.revocationReason || '',
          cert.revokedAt ?? null,
          cert.revokedBy ?? null,
          cert.verificationCount,
          cert.lastVerifiedAt ?? null,
          cert.emailStatus,
          cert.lastEmailedAt ?? null,
          cert.createdBy || '',
          cert.createdAt,
          cert.updatedAt
        );
      for (const chunk of chunkArray(certs, 40)) {
        const stmts = chunk.map(bindCert);
        if (typeof db.batch === 'function') {
          await db.batch(stmts);
        } else {
          for (const stmt of stmts) await stmt.run();
        }
      }
      invalidateMfmCaches('overview');
      invalidateMfmCaches('batches');
      invalidateMfmCaches('health');
    },

    async deleteCertificate(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare('DELETE FROM mfm_certificate_emails WHERE certificate_id = ?')
        .bind(id)
        .run()
        .catch(() => {});
      const res = await db
        .prepare('DELETE FROM mfm_certificates WHERE id = ?')
        .bind(id)
        .run();
      invalidateMfmCaches('overview');
      invalidateMfmCaches('batches');
      invalidateMfmCaches('health');
      return Number(res?.meta?.changes || 0) > 0;
    },

    async listTrainings() {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_TRAINING_COLS} FROM mfm_trainings ORDER BY updated_at DESC LIMIT 500`)
        .all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map(hydrateMfmTrainingFromRow);
    },

    async getTrainingById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_TRAINING_COLS} FROM mfm_trainings WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmTrainingFromRow(row) : null;
    },

    async saveTraining(training: MfmTrainingProgramme) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_trainings (
            id, title, description, default_certificate_type,
            commencement_date, completion_date, default_issue_date,
            facilitator, venue, remarks, status,
            created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            description = excluded.description,
            default_certificate_type = excluded.default_certificate_type,
            commencement_date = excluded.commencement_date,
            completion_date = excluded.completion_date,
            default_issue_date = excluded.default_issue_date,
            facilitator = excluded.facilitator,
            venue = excluded.venue,
            remarks = excluded.remarks,
            status = excluded.status,
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at
        `)
        .bind(
          training.id,
          training.title,
          training.description,
          training.defaultCertificateType,
          training.commencementDate,
          training.completionDate,
          training.defaultIssueDate,
          training.facilitator,
          training.venue,
          training.remarks,
          training.status,
          training.createdBy || '',
          training.updatedBy || '',
          training.createdAt,
          training.updatedAt
        )
        .run();
      invalidateMfmCaches('trainings');
      invalidateMfmCaches('overview');
      invalidateMfmCaches('health');
    },

    async listEmails(certificateId?: string) {
      await ensureMfmCertificatesD1Tables(db);
      const res = certificateId
        ? await db
            .prepare(`SELECT ${MFM_EMAIL_COLS} FROM mfm_certificate_emails WHERE certificate_id = ? ORDER BY created_at DESC LIMIT 500`)
            .bind(certificateId)
            .all()
        : await db
            .prepare(`SELECT ${MFM_EMAIL_COLS} FROM mfm_certificate_emails ORDER BY created_at DESC LIMIT 1000`)
            .all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map(hydrateMfmEmailLogFromRow);
    },

    async listEmailsPaginated(opts) {
      await ensureMfmCertificatesD1Tables(db);
      const conditions: string[] = [];
      const bindings: any[] = [];
      if (opts.certificateId) {
        conditions.push('certificate_id = ?');
        bindings.push(opts.certificateId);
      }
      if (opts.status && opts.status !== 'all') {
        conditions.push('LOWER(status) = LOWER(?)');
        bindings.push(opts.status);
      }
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [countRow, rowsRes] = await Promise.all([
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM mfm_certificate_emails ${whereSql}`)
          .bind(...bindings)
          .first(),
        db
          .prepare(
            `SELECT ${MFM_EMAIL_COLS} FROM mfm_certificate_emails ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
          )
          .bind(...bindings, opts.limit, opts.offset)
          .all(),
      ]);
      const rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
      return {
        emails: rows.map(hydrateMfmEmailLogFromRow),
        totalCount: safeSqlCount(countRow, 'cnt'),
      };
    },

    async getEmailById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_EMAIL_COLS} FROM mfm_certificate_emails WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmEmailLogFromRow(row) : null;
    },

    async saveEmail(log: MfmCertificateEmailLog) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_certificate_emails (
            id, certificate_id, certificate_number, recipient_email, recipient_name,
            subject, status, provider, provider_message_id, error_message,
            attempt_count, sent_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            provider_message_id = excluded.provider_message_id,
            error_message = excluded.error_message,
            attempt_count = excluded.attempt_count,
            updated_at = excluded.updated_at
        `)
        .bind(
          log.id,
          log.certificateId,
          log.certificateNumber,
          log.recipientEmail,
          log.recipientName,
          log.subject,
          log.status,
          log.provider,
          log.providerMessageId || '',
          log.errorMessage || '',
          log.attemptCount,
          log.sentBy || '',
          log.createdAt,
          log.updatedAt
        )
        .run();
      invalidateMfmCaches('overview');
    },

    async listAuditLogs(limit: number = 500) {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_AUDIT_COLS} FROM mfm_certificate_audit_logs ORDER BY created_at DESC LIMIT ?`)
        .bind(limit)
        .all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map(hydrateMfmAuditLogFromRow);
    },

    async listAuditLogsPaginated(opts) {
      await ensureMfmCertificatesD1Tables(db);
      const [countRow, rowsRes] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS cnt FROM mfm_certificate_audit_logs').first(),
        db
          .prepare(`SELECT ${MFM_AUDIT_COLS} FROM mfm_certificate_audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?`)
          .bind(opts.limit, opts.offset)
          .all(),
      ]);
      const rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
      return {
        logs: rows.map(hydrateMfmAuditLogFromRow),
        totalCount: safeSqlCount(countRow, 'cnt'),
      };
    },

    async appendAuditLog(log: MfmCertificateAuditLog) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_certificate_audit_logs (
            id, certificate_id, certificate_number, training_id,
            action, actor, actor_role, details, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          log.id,
          log.certificateId ?? null,
          log.certificateNumber ?? null,
          log.trainingId ?? null,
          log.action,
          log.actor,
          log.actorRole,
          log.details,
          JSON.stringify(log.metadata || {}),
          log.createdAt
        )
        .run();
      invalidateMfmCaches('overview');
    },

    async appendAuditLogsBatch(logs: MfmCertificateAuditLog[]) {
      if (!Array.isArray(logs) || logs.length === 0) return;
      await ensureMfmCertificatesD1Tables(db);
      const sql = `
        INSERT INTO mfm_certificate_audit_logs (
          id, certificate_id, certificate_number, training_id,
          action, actor, actor_role, details, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      const bindLog = (log: MfmCertificateAuditLog) =>
        db.prepare(sql).bind(
          log.id,
          log.certificateId ?? null,
          log.certificateNumber ?? null,
          log.trainingId ?? null,
          log.action,
          log.actor,
          log.actorRole,
          log.details,
          JSON.stringify(log.metadata || {}),
          log.createdAt
        );
      for (const chunk of chunkArray(logs, 40)) {
        const stmts = chunk.map(bindLog);
        if (typeof db.batch === 'function') {
          await db.batch(stmts);
        } else {
          for (const stmt of stmts) await stmt.run();
        }
      }
      invalidateMfmCaches('overview');
    },

    async listBatches() {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_BATCH_COLS} FROM mfm_certificate_batches ORDER BY created_at DESC LIMIT 200`)
        .all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map(hydrateMfmBatchFromRow);
    },

    async getBatchById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_BATCH_COLS} FROM mfm_certificate_batches WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmBatchFromRow(row) : null;
    },

    async saveBatch(batch: MfmBulkGenerationBatch) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_certificate_batches (
            id, source, training_id, training_title, certificate_type,
            category_label, signatory, institution_name, template,
            total_recipients, generated_count, skipped_duplicate_count, failed_count,
            emails_sent_count, emails_failed_count, certificate_ids_json,
            download_count, last_downloaded_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            generated_count = excluded.generated_count,
            skipped_duplicate_count = excluded.skipped_duplicate_count,
            failed_count = excluded.failed_count,
            emails_sent_count = excluded.emails_sent_count,
            emails_failed_count = excluded.emails_failed_count,
            certificate_ids_json = excluded.certificate_ids_json,
            download_count = excluded.download_count,
            last_downloaded_at = excluded.last_downloaded_at,
            updated_at = excluded.updated_at
        `)
        .bind(
          batch.id,
          batch.source,
          batch.trainingId ?? null,
          batch.trainingTitle,
          batch.certificateType,
          batch.categoryLabel || '',
          batch.signatory || '',
          batch.institutionName || '',
          batch.template || 'official_mfm_v1',
          batch.totalRecipients,
          batch.generatedCount,
          batch.skippedDuplicateCount,
          batch.failedCount,
          batch.emailsSentCount,
          batch.emailsFailedCount,
          JSON.stringify(batch.certificateIds || []),
          batch.downloadCount,
          batch.lastDownloadedAt ?? null,
          batch.createdBy || '',
          batch.createdAt,
          batch.updatedAt
        )
        .run();
      invalidateMfmCaches('batches');
    },

    async lookupDirectoryByEmails(emails: string[]) {
      const hits: MfmDirectoryLookupHit[] = [];
      const wantedList = Array.from(
        new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
      );
      if (wantedList.length === 0) return hits;

      // Indexed chunked lookup against users table in D1 (avoids full 2,000-row scan)
      for (const batch of chunkArray(wantedList, 80)) {
        const placeholders = batch.map(() => '?').join(',');
        try {
          const res = await db
            .prepare(
              `SELECT email, display_name, name, full_name FROM users WHERE LOWER(email) IN (${placeholders})`
            )
            .bind(...batch)
            .all();
          for (const r of Array.isArray(res?.results) ? res.results : []) {
            const email = String(r.email || '').trim().toLowerCase();
            const fullName = String(r.full_name || r.display_name || r.name || '').trim();
            if (email && fullName) {
              hits.push({ email, fullName, source: 'registered_user' });
            }
          }
        } catch {}

        // Indexed chunked lookup against subscribers table in D1 (avoids full 2,000-row scan)
        try {
          const res = await db
            .prepare(
              `SELECT email, name, full_name FROM subscribers WHERE LOWER(email) IN (${placeholders})`
            )
            .bind(...batch)
            .all();
          for (const r of Array.isArray(res?.results) ? res.results : []) {
            const email = String(r.email || '').trim().toLowerCase();
            const fullName = String(r.full_name || r.name || '').trim();
            if (email && fullName) {
              hits.push({ email, fullName, source: 'subscriber' });
            }
          }
        } catch {}
      }

      return hits;
    },
    async listParticipants() {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_PARTICIPANT_COLS} FROM mfm_participants ORDER BY created_at DESC LIMIT 5000`)
        .all();
      return (Array.isArray(res?.results) ? res.results : []).map(hydrateMfmParticipantFromRow);
    },
    async listParticipantsPaginated(opts) {
      await ensureMfmCertificatesD1Tables(db);
      const conditions: string[] = [];
      const bindings: any[] = [];
      if (opts.programme && opts.programme !== 'all') {
        conditions.push('LOWER(training_title) = LOWER(?)');
        bindings.push(opts.programme);
      }
      if (opts.batchId && opts.batchId !== 'all') {
        conditions.push('import_batch_id = ?');
        bindings.push(opts.batchId);
      }
      if (opts.source && opts.source !== 'all') {
        conditions.push('LOWER(source) = LOWER(?)');
        bindings.push(opts.source);
      }
      if (opts.status && opts.status !== 'all') {
        conditions.push('LOWER(status) = LOWER(?)');
        bindings.push(opts.status);
      }
      if (opts.search && opts.search.trim()) {
        const like = `%${opts.search.trim().toLowerCase()}%`;
        conditions.push(
          '(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(organisation) LIKE ? OR LOWER(department) LIKE ? OR LOWER(registration_number) LIKE ? OR LOWER(training_title) LIKE ?)'
        );
        bindings.push(like, like, like, like, like, like, like);
      }
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [countRow, rowsRes] = await Promise.all([
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM mfm_participants ${whereSql}`)
          .bind(...bindings)
          .first(),
        db
          .prepare(
            `SELECT ${MFM_PARTICIPANT_COLS} FROM mfm_participants ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
          )
          .bind(...bindings, opts.limit, opts.offset)
          .all(),
      ]);
      return {
        participants: (Array.isArray(rowsRes?.results) ? rowsRes.results : []).map(hydrateMfmParticipantFromRow),
        total: safeSqlCount(countRow, 'cnt'),
      };
    },
    async getParticipantById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_PARTICIPANT_COLS} FROM mfm_participants WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmParticipantFromRow(row) : null;
    },
    async saveParticipant(p: MfmParticipantRecord) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_participants (
            id, full_name, first_name, middle_name, last_name, email, phone, gender,
            organisation, department, position, state, country, registration_number,
            training_id, training_title, certificate_type, custom_fields_json,
            source, source_file_name, import_batch_id, forms_submission_id, forms_slug,
            status, confidence_score, extraction_warnings_json, extraction_errors_json,
            certificate_id, certificate_number, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            full_name=excluded.full_name, first_name=excluded.first_name, middle_name=excluded.middle_name,
            last_name=excluded.last_name, email=excluded.email, phone=excluded.phone, gender=excluded.gender,
            organisation=excluded.organisation, department=excluded.department, position=excluded.position,
            state=excluded.state, country=excluded.country, registration_number=excluded.registration_number,
            training_id=excluded.training_id, training_title=excluded.training_title,
            certificate_type=excluded.certificate_type, custom_fields_json=excluded.custom_fields_json,
            status=excluded.status, extraction_warnings_json=excluded.extraction_warnings_json,
            extraction_errors_json=excluded.extraction_errors_json, certificate_id=excluded.certificate_id,
            certificate_number=excluded.certificate_number, updated_by=excluded.updated_by, updated_at=excluded.updated_at
        `)
        .bind(
          p.id, p.fullName, p.firstName, p.middleName, p.lastName, p.email, p.phone, p.gender,
          p.organisation, p.department, p.position, p.state, p.country, p.registrationNumber,
          p.trainingId || null, p.trainingTitle, p.certificateType || '', JSON.stringify(p.customFields || {}),
          p.source, p.sourceFileName || '', p.importBatchId || null, p.formsSubmissionId || null, p.formsSlug || null,
          p.status, p.confidenceScore ?? null, JSON.stringify(p.extractionWarnings || []),
          JSON.stringify(p.extractionErrors || []), p.certificateId || null, p.certificateNumber || null,
          p.createdBy || '', p.updatedBy || '', p.createdAt, p.updatedAt
        )
        .run();
      invalidateMfmCaches('health');
    },
    async saveParticipantsBatch(participants: MfmParticipantRecord[]) {
      if (!Array.isArray(participants) || participants.length === 0) return;
      await ensureMfmCertificatesD1Tables(db);
      const sql = `
        INSERT INTO mfm_participants (
          id, full_name, first_name, middle_name, last_name, email, phone, gender,
          organisation, department, position, state, country, registration_number,
          training_id, training_title, certificate_type, custom_fields_json,
          source, source_file_name, import_batch_id, forms_submission_id, forms_slug,
          status, confidence_score, extraction_warnings_json, extraction_errors_json,
          certificate_id, certificate_number, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          full_name=excluded.full_name, first_name=excluded.first_name, middle_name=excluded.middle_name,
          last_name=excluded.last_name, email=excluded.email, phone=excluded.phone, gender=excluded.gender,
          organisation=excluded.organisation, department=excluded.department, position=excluded.position,
          state=excluded.state, country=excluded.country, registration_number=excluded.registration_number,
          training_id=excluded.training_id, training_title=excluded.training_title,
          certificate_type=excluded.certificate_type, custom_fields_json=excluded.custom_fields_json,
          status=excluded.status, extraction_warnings_json=excluded.extraction_warnings_json,
          extraction_errors_json=excluded.extraction_errors_json, certificate_id=excluded.certificate_id,
          certificate_number=excluded.certificate_number, updated_by=excluded.updated_by, updated_at=excluded.updated_at
      `;
      const bindParticipant = (p: MfmParticipantRecord) =>
        db.prepare(sql).bind(
          p.id, p.fullName, p.firstName, p.middleName, p.lastName, p.email, p.phone, p.gender,
          p.organisation, p.department, p.position, p.state, p.country, p.registrationNumber,
          p.trainingId || null, p.trainingTitle, p.certificateType || '', JSON.stringify(p.customFields || {}),
          p.source, p.sourceFileName || '', p.importBatchId || null, p.formsSubmissionId || null, p.formsSlug || null,
          p.status, p.confidenceScore ?? null, JSON.stringify(p.extractionWarnings || []),
          JSON.stringify(p.extractionErrors || []), p.certificateId || null, p.certificateNumber || null,
          p.createdBy || '', p.updatedBy || '', p.createdAt, p.updatedAt
        );
      for (const chunk of chunkArray(participants, 40)) {
        const stmts = chunk.map(bindParticipant);
        if (typeof db.batch === 'function') {
          await db.batch(stmts);
        } else {
          for (const stmt of stmts) await stmt.run();
        }
      }
      invalidateMfmCaches('health');
    },
    async deleteParticipant(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db.prepare('DELETE FROM mfm_participants WHERE id = ?').bind(id).run();
      invalidateMfmCaches('health');
      return Boolean(res?.meta?.changes);
    },
    async listImportBatches() {
      await ensureMfmCertificatesD1Tables(db);
      const res = await db
        .prepare(`SELECT ${MFM_IMPORT_BATCH_COLS} FROM mfm_import_batches ORDER BY created_at DESC LIMIT 500`)
        .all();
      return (Array.isArray(res?.results) ? res.results : []).map(hydrateMfmImportBatchFromRow);
    },
    async getImportBatchById(id: string) {
      await ensureMfmCertificatesD1Tables(db);
      const row = await db
        .prepare(`SELECT ${MFM_IMPORT_BATCH_COLS} FROM mfm_import_batches WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      return row ? hydrateMfmImportBatchFromRow(row) : null;
    },
    async saveImportBatch(b: MfmParticipantImportBatch) {
      await ensureMfmCertificatesD1Tables(db);
      await db
        .prepare(`
          INSERT INTO mfm_import_batches (
            id, source, source_file_name, source_file_mime, source_file_size, private_storage_key,
            forms_slug, forms_title, training_id, training_title, total_detected, extracted_count,
            saved_count, updated_count, skipped_duplicate_count, review_count, invalid_count,
            status, error_message, notes, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            total_detected=excluded.total_detected, extracted_count=excluded.extracted_count,
            saved_count=excluded.saved_count, updated_count=excluded.updated_count,
            skipped_duplicate_count=excluded.skipped_duplicate_count, review_count=excluded.review_count,
            invalid_count=excluded.invalid_count, status=excluded.status,
            error_message=excluded.error_message, notes=excluded.notes, updated_at=excluded.updated_at
        `)
        .bind(
          b.id, b.source, b.sourceFileName || '', b.sourceFileMime || '', Number(b.sourceFileSize || 0),
          b.privateStorageKey || null, b.formsSlug || null, b.formsTitle || null,
          b.trainingId || null, b.trainingTitle || '', Number(b.totalDetected || 0),
          Number(b.extractedCount || 0), Number(b.savedCount || 0), Number(b.updatedCount || 0),
          Number(b.skippedDuplicateCount || 0), Number(b.reviewCount || 0), Number(b.invalidCount || 0),
          b.status, b.errorMessage || '', b.notes || '', b.createdBy || '', b.createdAt, b.updatedAt
        )
        .run();
      invalidateMfmCaches('health');
    },
  };
}

function makeShortId(prefix: string): string {
  const token = generateCryptographicVerificationToken(10).replace(/[^a-zA-Z0-9]/g, '');
  return `${prefix}_${Date.now().toString(36)}_${token}`;
}

export function createWorkerResendEmailSender(env: any): MfmEmailSenderFn {
  return async (params) => {
    const apiKey = String(env?.RESEND_API_KEY || '').trim();
    if (!apiKey) {
      return {
        success: false,
        provider: 'resend',
        code: 'RESEND_KEY_MISSING',
        error: 'RESEND_API_KEY is not configured in environment secrets.',
      };
    }

    const rawFrom =
      String(env?.MFM_FROM_EMAIL || env?.RESEND_FROM_EMAIL || env?.FROM_EMAIL || '').trim();
    const angleMatch = rawFrom.match(/<\s*([^<>\s]+@[^<>\s]+)\s*>/);
    const emailPart = angleMatch
      ? angleMatch[1]
      : /^[^\s<>]+@[^\s<>]+$/.test(rawFrom)
      ? rawFrom
      : 'Digest@tonygists.name.ng';
    const fromHeader = `${params.fromName} <${emailPart}>`;
    const replyTo = String(env?.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey;
    }

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          from: fromHeader,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          reply_to: replyTo,
          attachments: params.attachments,
        }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.id) {
        return {
          success: true,
          provider: 'resend',
          messageId: String(data.id),
          statusCode: res.status,
        };
      }
      return {
        success: false,
        provider: 'resend',
        statusCode: res.status,
        error: data?.message || data?.error || `Email provider returned HTTP ${res.status}`,
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'resend',
        error: err?.message || 'Network error dispatching certificate email.',
      };
    }
  };
}

function filterCertificatesList(
  list: MfmCertificateRecord[],
  query: URLSearchParams
): MfmCertificateRecord[] {
  const search = String(query.get('search') || '').trim().toLowerCase();
  const programme = String(query.get('programme') || '').trim().toLowerCase();
  const type = String(query.get('type') || '').trim().toLowerCase();
  const status = String(query.get('status') || '').trim().toLowerCase();
  const dateFrom = String(query.get('dateFrom') || '').trim();
  const dateTo = String(query.get('dateTo') || '').trim();

  return list.filter((c) => {
    if (search) {
      const hay = `${c.studentName} ${c.certificateNumber} ${c.trainingTitle} ${c.studentEmail}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (programme && programme !== 'all') {
      if (
        c.trainingTitle.toLowerCase() !== programme &&
        String(c.trainingId || '').toLowerCase() !== programme
      ) {
        return false;
      }
    }
    if (type && type !== 'all' && c.certificateType !== type) {
      return false;
    }
    if (status && status !== 'all' && c.status !== status) {
      return false;
    }
    if (dateFrom && c.issueDate < dateFrom) return false;
    if (dateTo && c.issueDate > dateTo) return false;
    return true;
  });
}

async function dispatchSingleCertificateEmail(params: {
  cert: MfmCertificateRecord;
  origin: string;
  actor: string;
  actorRole: string;
  store: MfmStoreAdapter;
  sendEmail: MfmEmailSenderFn;
  existingEmailLog?: MfmCertificateEmailLog | null;
}): Promise<{ ok: boolean; log: MfmCertificateEmailLog; cert: MfmCertificateRecord; error?: string; statusCode?: number }> {
  const { cert, origin, actor, actorRole, store, sendEmail, existingEmailLog } = params;
  const nowIso = new Date().toISOString();
  const verificationUrl = buildMfmVerificationUrl(origin, cert.verificationToken);
  const content = buildMfmCertificateEmailContent(cert, verificationUrl);
  const pdfBase64 = generateMfmCertificatePdfBase64(cert, origin);
  const filename = buildMfmCertificatePdfFilename(cert);

  const sendRes = await sendEmail({
    to: cert.studentEmail,
    subject: content.subject,
    html: content.html,
    text: content.text,
    fromName: MFM_OFFICIAL_BRANDING.senderDisplayName,
    attachments: [
      {
        filename,
        content: pdfBase64,
        content_type: 'application/pdf',
      },
    ],
    idempotencyKey: `mfm_cert_${cert.id}_${existingEmailLog ? existingEmailLog.attemptCount + 1 : Date.now()}`,
  });

  const emailLog: MfmCertificateEmailLog = existingEmailLog
    ? {
        ...existingEmailLog,
        status: sendRes.success ? 'sent' : 'failed',
        provider: sendRes.provider || 'resend',
        providerMessageId: sendRes.messageId || existingEmailLog.providerMessageId || '',
        errorMessage: sendRes.success ? '' : sendRes.error || 'Email delivery failed.',
        attemptCount: existingEmailLog.attemptCount + 1,
        sentBy: actor,
        updatedAt: nowIso,
      }
    : {
        id: makeShortId('mfm_em'),
        certificateId: cert.id,
        certificateNumber: cert.certificateNumber,
        recipientEmail: cert.studentEmail,
        recipientName: cert.studentName,
        subject: content.subject,
        status: sendRes.success ? 'sent' : 'failed',
        provider: sendRes.provider || 'resend',
        providerMessageId: sendRes.messageId || '',
        errorMessage: sendRes.success ? '' : sendRes.error || 'Email delivery failed.',
        attemptCount: 1,
        sentBy: actor,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  await store.saveEmail(emailLog);

  const updatedCert: MfmCertificateRecord = {
    ...cert,
    emailStatus: sendRes.success ? 'sent' : 'failed',
    lastEmailedAt: sendRes.success ? nowIso : cert.lastEmailedAt || null,
    updatedAt: nowIso,
  };
  await store.saveCertificate(updatedCert);

  await store.appendAuditLog({
    id: makeShortId('mfm_aud'),
    certificateId: cert.id,
    certificateNumber: cert.certificateNumber,
    trainingId: cert.trainingId || null,
    action: sendRes.success
      ? existingEmailLog
        ? 'email_retried'
        : 'emailed'
      : 'email_failed',
    actor,
    actorRole,
    details: sendRes.success
      ? `Dispatched PDF certificate email to ${cert.studentEmail}`
      : `Failed to email certificate to ${cert.studentEmail}: ${sendRes.error || 'Unknown error'}`,
    metadata: {
      emailLogId: emailLog.id,
      providerMessageId: sendRes.messageId || null,
      attemptCount: emailLog.attemptCount,
    },
    createdAt: nowIso,
  });

  return {
    ok: sendRes.success,
    log: emailLog,
    cert: updatedCert,
    error: sendRes.error,
    statusCode: sendRes.code === 'RESEND_KEY_MISSING' ? 400 : sendRes.success ? 200 : 502,
  };
}

export async function handleMfmCertificateRequestCore(params: {
  method: string;
  path: string;
  searchParams: URLSearchParams;
  body: any;
  origin: string;
  clientIp: string;
  corsHeaders: Record<string, string>;
  authorizeAdmin: () => Promise<AdminAuthorizationResult>;
  store: MfmStoreAdapter;
  sendEmail: MfmEmailSenderFn;
  resendConfigured: boolean;
  env?: any;
  runtime?: 'express' | 'cloudflare';
  capabilities?: {
    r2Configured?: boolean;
  };
}): Promise<Response | null> {
  const {
    method,
    path,
    searchParams,
    body,
    origin,
    clientIp,
    corsHeaders,
    authorizeAdmin,
    store,
    sendEmail,
    resendConfigured,
    env,
    runtime = 'cloudflare',
    capabilities,
  } = params;

  if (path !== '/api/mfm-certificates' && !path.startsWith('/api/mfm-certificates/')) {
    return null;
  }

  const jsonHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...corsHeaders,
  };

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: jsonHeaders });
  }

  // ------------------------------------------------------------------
  // 1. PUBLIC VERIFICATION ENDPOINTS (Rate-limited, Zero PII Exposed)
  // ------------------------------------------------------------------
  const isVerifyGet =
    method === 'GET' &&
    (path === '/api/mfm-certificates/verify' || path.startsWith('/api/mfm-certificates/verify/'));
  const isVerifyPost = method === 'POST' && path === '/api/mfm-certificates/verify';

  if (isVerifyGet || isVerifyPost) {
    const rate = checkMfmVerifyRateLimit(`verify:${clientIp}`, 40, 60_000);
    if (!rate.allowed) {
      return new Response(
        JSON.stringify({
          success: false,
          status: 'INVALID',
          error: 'Too many verification requests. Please wait briefly before retrying.',
          retryAfterSeconds: rate.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            ...jsonHeaders,
            'Retry-After': String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const rawLookup = isVerifyPost
      ? body?.query || body?.token || body?.certificateNumber || ''
      : path.startsWith('/api/mfm-certificates/verify/')
      ? decodeURIComponent(path.replace('/api/mfm-certificates/verify/', ''))
      : searchParams.get('q') || searchParams.get('token') || searchParams.get('id') || '';

    const lookupValue = String(rawLookup || '').trim();
    if (!lookupValue || lookupValue.length > 160) {
      return new Response(
        JSON.stringify(toPublicMfmVerificationPayload(null)),
        { status: 404, headers: jsonHeaders }
      );
    }

    const cert = await store.findCertificateByTokenOrNumber(lookupValue);
    if (!cert) {
      return new Response(
        JSON.stringify(toPublicMfmVerificationPayload(null)),
        { status: 404, headers: jsonHeaders }
      );
    }

    const nowIso = new Date().toISOString();
    const updatedCert: MfmCertificateRecord = {
      ...cert,
      verificationCount: Number(cert.verificationCount || 0) + 1,
      lastVerifiedAt: nowIso,
      updatedAt: nowIso,
    };
    await store.saveCertificate(updatedCert);

    let replacementNumber: string | null = null;
    if (updatedCert.status === 'superseded' && updatedCert.supersededByCertificateId) {
      const replacement = await store.getCertificateById(updatedCert.supersededByCertificateId);
      replacementNumber = replacement?.certificateNumber || null;
    }

    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: updatedCert.id,
      certificateNumber: updatedCert.certificateNumber,
      trainingId: updatedCert.trainingId || null,
      action: 'verified',
      actor: 'public_verifier',
      actorRole: 'public',
      details: `Public verification checked for ${updatedCert.certificateNumber} (status: ${
        updatedCert.status === 'valid' ? 'VALID' : 'REVOKED'
      })`,
      metadata: {
        lookupMode:
          lookupValue === updatedCert.verificationToken ? 'qr_token' : 'certificate_id',
      },
      createdAt: nowIso,
    });

    return new Response(
      JSON.stringify(toPublicMfmVerificationPayload(updatedCert, replacementNumber)),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 2. ADMIN AUTHENTICATION GATE FOR ALL MANAGEMENT ROUTES
  // ------------------------------------------------------------------
  const auth = await authorizeAdmin();
  if (!auth.isAdmin) {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Unauthorized administrator access required.',
        code: auth.code || 'AUTH_UNAUTHORIZED',
      }),
      { status: 401, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 2B. BACKEND HEALTH & DIAGNOSTICS CHECK (ADMIN-ONLY)
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/health' && method === 'GET') {
    try {
      const r2Configured =
        capabilities?.r2Configured ?? Boolean(env?.R2_BUCKET && typeof env.R2_BUCKET.put === 'function');
      let counts = mfmHealthCache.get('default');
      if (!counts) {
        if (store.getHealthCounts) {
          counts = await store.getHealthCounts();
        } else {
          const [certificates, trainings, participants, importBatches] = await Promise.all([
            store.listCertificates(),
            store.listTrainings(),
            store.listParticipants ? store.listParticipants() : Promise.resolve([]),
            store.listImportBatches ? store.listImportBatches() : Promise.resolve([]),
          ]);
          counts = {
            certificatesCount: certificates.length,
            trainingsCount: trainings.length,
            participantsCount: participants.length,
            importBatchesCount: importBatches.length,
          };
        }
        mfmHealthCache.set('default', counts);
      }

      return new Response(
        JSON.stringify({
          success: true,
          status: 'healthy',
          runtime,
          checkedAt: new Date().toISOString(),
          actor: auth.actor,
          database: {
            connected: true,
            certificatesCount: counts.certificatesCount,
            trainingsCount: counts.trainingsCount,
            participantsCount: counts.participantsCount,
            importBatchesCount: counts.importBatchesCount,
          },
          services: {
            emailConfigured: resendConfigured,
            privateStorageConfigured: r2Configured,
            openSourceExtraction: true,
            localOcrEngine: 'pdfjs+tesseract+mammoth+xlsx',
          },
          routes: {
            overview: true,
            participants: Boolean(store.listParticipants),
            importBatches: Boolean(store.listImportBatches),
            extractDocument: true,
            formsSync: true,
            verify: true,
            pdfAndDocx: true,
          },
        }),
        {
          status: 200,
          headers: {
            ...jsonHeaders,
            'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
          },
        }
      );
    } catch (err: any) {
      if (isD1QuotaExceededError(err)) {
        const stale = mfmHealthCache.getStale('default');
        if (stale) {
          return new Response(
            JSON.stringify({
              success: true,
              status: 'degraded',
              stale: true,
              quotaWarning: true,
              runtime,
              checkedAt: new Date().toISOString(),
              database: { connected: true, ...stale },
              services: {
                emailConfigured: resendConfigured,
                privateStorageConfigured:
                  capabilities?.r2Configured ?? Boolean(env?.R2_BUCKET && typeof env.R2_BUCKET.put === 'function'),
              },
              message: 'Daily database read limit temporarily reached. Showing cached counts.',
            }),
            { status: 200, headers: jsonHeaders }
          );
        }
        return buildD1QuotaExceededResponse(corsHeaders);
      }
      return new Response(
        JSON.stringify({
          success: false,
          status: 'degraded',
          runtime,
          code: 'DB_HEALTH_CHECK_FAILED',
          error: err?.message || 'Certificate database health check failed.',
        }),
        { status: 503, headers: jsonHeaders }
      );
    }
  }

  // ------------------------------------------------------------------
  // 2C. CLOUDFLARE-COMPATIBLE UPLOAD VALIDATION, R2 ARCHIVAL & DOCX PARSER
  // (No Gemini API key, no external OCR API, no mandatory Forms API credentials)
  // ------------------------------------------------------------------
  const parseFormsInput = (input: string): { slug: string; draft: string } => {
    const trimmed = String(input || '').trim();
    if (!trimmed) return { slug: '', draft: '' };
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      try {
        const u = new URL(trimmed);
        const parts = u.pathname.split('/').filter(Boolean);
        const fIdx = parts.findIndex((p) => p === 'f' || p === 'forms');
        const slug = fIdx >= 0 && parts[fIdx + 1] ? parts[fIdx + 1] : parts[parts.length - 1] || '';
        const draft = u.searchParams.get('draft') || '';
        return {
          slug: slug.replace(/[^a-zA-Z0-9_-]/g, ''),
          draft: draft.replace(/[^a-zA-Z0-9_-]/g, ''),
        };
      } catch {
        return { slug: '', draft: '' };
      }
    }
    return { slug: trimmed.replace(/[^a-zA-Z0-9_-]/g, ''), draft: '' };
  };

  const base64ToUint8 = (b64: string): Uint8Array => {
    const clean = b64.includes(',') ? b64.split(',')[1] : b64;
    if (typeof atob === 'function') {
      const bin = atob(clean);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(clean, 'base64'));
  };

  const safeR2Name = (name: string): string =>
    String(name || 'document')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/\.{2,}/g, '.')
      .slice(0, 120) || 'document';

  if (path === '/api/mfm-certificates/extract-document' && method === 'POST') {
    try {
      const fileName = String(body?.fileName || 'uploaded-document').trim().slice(0, 240);
      const mimeTypeRaw = String(body?.mimeType || '').trim().toLowerCase();
      const rawBase64Input = String(body?.base64Data || '').trim();
      const trainingId = String(body?.trainingId || '').trim() || null;
      const trainingTitle = String(body?.trainingTitle || '').trim();
      const certificateType =
        body?.certificateType === 'attendance' || body?.certificateType === 'completion'
          ? body.certificateType
          : '';

      const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
      const resolvedMime =
        mimeTypeRaw ||
        (ext === 'pdf'
          ? 'application/pdf'
          : ext === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
          ? 'image/webp'
          : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : '');

      const allowedMimes = new Set([
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
      ]);
      if (!allowedMimes.has(resolvedMime)) {
        return new Response(
          JSON.stringify({
            success: false,
            code: 'UNSUPPORTED_FILE_TYPE',
            error: 'Unsupported file type. Upload PDF, Word (.docx), JPG, JPEG, PNG, or WEBP.',
          }),
          { status: 400, headers: jsonHeaders }
        );
      }

      const base64Clean = rawBase64Input.includes(',') ? rawBase64Input.split(',')[1] : rawBase64Input;
      if (!base64Clean) {
        return new Response(
          JSON.stringify({ success: false, code: 'EMPTY_FILE', error: 'Uploaded file payload is empty.' }),
          { status: 400, headers: jsonHeaders }
        );
      }
      const bytes = base64ToUint8(base64Clean);
      if (bytes.byteLength === 0 || bytes.byteLength > 15 * 1024 * 1024) {
        return new Response(
          JSON.stringify({
            success: false,
            code: 'INVALID_FILE_SIZE',
            error: bytes.byteLength === 0 ? 'Uploaded file is empty.' : 'File exceeds the 15 MB upload limit.',
          }),
          { status: 400, headers: jsonHeaders }
        );
      }

      const importBatchId = makeParticipantId('mfm_imp');
      const source: MfmParticipantImportSource =
        resolvedMime === 'application/pdf'
          ? 'pdf'
          : resolvedMime.includes('wordprocessingml')
          ? 'docx'
          : 'image';

      let privateStorageKey: string | null = null;
      if (env?.R2_BUCKET && typeof env.R2_BUCKET.put === 'function') {
        const key = `mfm/imports/${importBatchId}/${safeR2Name(fileName)}`;
        try {
          await env.R2_BUCKET.put(key, bytes, {
            httpMetadata: { contentType: resolvedMime },
            customMetadata: {
              uploadedBy: auth.actor,
              importBatchId,
              visibility: 'private-admin-only',
            },
          });
          privateStorageKey = key;
        } catch {}
      }

      let participants: MfmParticipantRecord[] = [];
      let extractionMethod = 'client_open_source_ocr';
      let clientOcrRequired = false;

      if (source === 'docx') {
        const docxRes = await extractFromDocxBytes(bytes, {
          source: 'docx',
          sourceFileName: fileName,
          importBatchId,
          trainingId,
          trainingTitle,
          certificateType,
          createdBy: auth.actor,
        });
        participants = docxRes.participants;
        extractionMethod = docxRes.usedTableExtraction ? 'docx_table_parser' : 'docx_text_parser';
      } else {
        clientOcrRequired = true;
        extractionMethod = source === 'pdf' ? 'client_pdfjs_tesseract' : 'client_tesseract_ocr';
      }

      const nowIso = new Date().toISOString();
      if (store.saveImportBatch) {
        await store.saveImportBatch({
          id: importBatchId,
          source,
          sourceFileName: fileName,
          sourceFileMime: resolvedMime,
          sourceFileSize: bytes.byteLength,
          privateStorageKey,
          trainingId,
          trainingTitle,
          totalDetected: participants.length,
          extractedCount: participants.filter((p) => p.status !== 'invalid').length,
          savedCount: 0,
          updatedCount: 0,
          skippedDuplicateCount: 0,
          reviewCount: participants.filter((p) => p.status === 'needs_review').length,
          invalidCount: participants.filter((p) => p.status === 'invalid').length,
          status: 'preview',
          notes: `Extraction method: ${extractionMethod}`,
          createdBy: auth.actor,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          importBatchId,
          source,
          fileName,
          extractionMethod,
          clientOcrRequired,
          privateStorageArchived: Boolean(privateStorageKey),
          participants,
          ...(clientOcrRequired
            ? {
                message:
                  'File validated and archived. Text extraction and OCR run locally in the browser using PDF.js and Tesseract.js — no external AI API key required.',
              }
            : {}),
        }),
        { status: 200, headers: jsonHeaders }
      );
    } catch (err: any) {
      const status = Number(err?.statusCode) || 500;
      return new Response(
        JSON.stringify({
          success: false,
          code: 'EXTRACTION_FAILED',
          error: err?.message || 'Failed to process uploaded document.',
        }),
        { status: status >= 400 && status < 600 ? status : 500, headers: jsonHeaders }
      );
    }
  }

  if (
    path.startsWith('/api/mfm-certificates/import-batches/') &&
    path.endsWith('/file') &&
    method === 'GET'
  ) {
    const batchId = decodeURIComponent(
      path.slice('/api/mfm-certificates/import-batches/'.length, -'/file'.length)
    );
    const batch = store.getImportBatchById ? await store.getImportBatchById(batchId) : null;
    if (!batch || !batch.privateStorageKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Archived source document not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    if (!env?.R2_BUCKET || typeof env.R2_BUCKET.get !== 'function') {
      return new Response(
        JSON.stringify({ success: false, error: 'Private R2 storage binding is unavailable.' }),
        { status: 503, headers: jsonHeaders }
      );
    }
    const obj = await env.R2_BUCKET.get(batch.privateStorageKey);
    if (!obj) {
      return new Response(
        JSON.stringify({ success: false, error: 'Source document missing in private storage.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const headers: Record<string, string> = {
      'Content-Type': batch.sourceFileMime || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeR2Name(batch.sourceFileName)}"`,
      'Cache-Control': 'no-store, private',
      ...corsHeaders,
    };
    return new Response(await obj.arrayBuffer(), { status: 200, headers });
  }

  if (path === '/api/mfm-certificates/forms/list' && method === 'GET') {
    return new Response(
      JSON.stringify({
        success: true,
        configured: false,
        externalApiDisabled: true,
        source: 'none',
        forms: [],
        message:
          'External Forms API credentials are not required. Export form responses as Excel (.xlsx), CSV, PDF, or Word (.docx) and upload them directly in Import Participants.',
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/forms/submissions' && method === 'POST') {
    const { slug } = parseFormsInput(String(body?.formUrlOrSlug || body?.slug || ''));
    return new Response(
      JSON.stringify({
        success: true,
        configured: false,
        externalApiDisabled: true,
        source: 'none',
        form: slug ? { id: slug, slug, title: slug, url: `https://forms.tonygists.name.ng/f/${slug}` } : undefined,
        totalRegistered: 0,
        newCount: 0,
        alreadyImportedCount: 0,
        participants: [],
        message:
          'External Forms API credentials are not used in this deployment. Export your registration responses as Excel/CSV/PDF/DOCX and upload them directly under Import Participants.',
      }),
      { status: 200, headers: jsonHeaders }
    );
  }


  // ------------------------------------------------------------------
  // 3. OVERVIEW & ANALYTICS (SQL aggregates + per-isolate TTL cache + quota fallback)
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/overview' && method === 'GET') {
    const forceFresh = searchParams.get('fresh') === '1';
    const overviewHeaders: Record<string, string> = {
      ...jsonHeaders,
      'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
    };
    const cacheKey = 'default';
    if (!forceFresh) {
      const cached = mfmOverviewCache.get(cacheKey);
      if (cached) {
        return new Response(
          JSON.stringify({
            success: true,
            overview: cached.overview,
            resendConfigured,
            cached: true,
          }),
          { status: 200, headers: overviewHeaders }
        );
      }
    }

    try {
      let overview: MfmDashboardOverview;
      if (store.getDashboardOverviewStats) {
        overview = await store.getDashboardOverviewStats();
      } else {
        const [certificates, trainings, emails, auditLogs] = await Promise.all([
          store.listCertificates(),
          store.listTrainings(),
          store.listEmails(),
          store.listAuditLogs(100),
        ]);
        overview = buildMfmDashboardOverview({
          certificates,
          trainings,
          emails,
          auditLogs,
        });
      }
      mfmOverviewCache.set(cacheKey, { overview, resendConfigured });
      return new Response(
        JSON.stringify({
          success: true,
          overview,
          resendConfigured,
        }),
        { status: 200, headers: overviewHeaders }
      );
    } catch (err: any) {
      if (isD1QuotaExceededError(err)) {
        const stale = mfmOverviewCache.getStale(cacheKey);
        if (stale) {
          return new Response(
            JSON.stringify({
              success: true,
              overview: stale.overview,
              resendConfigured,
              stale: true,
              quotaWarning: true,
              message:
                'Daily database read limit temporarily reached. Showing cached overview statistics.',
            }),
            { status: 200, headers: jsonHeaders }
          );
        }
        return buildD1QuotaExceededResponse(corsHeaders);
      }
      throw err;
    }
  }

  // ------------------------------------------------------------------
  // 4. TRAININGS MANAGEMENT
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/trainings' && method === 'GET') {
    const cacheKey = 'default';
    const cached = mfmTrainingsCache.get(cacheKey);
    if (cached) {
      return new Response(
        JSON.stringify({ success: true, trainings: cached, cached: true }),
        {
          status: 200,
          headers: { ...jsonHeaders, 'Cache-Control': 'private, max-age=30, stale-while-revalidate=60' },
        }
      );
    }
    try {
      const trainings = await store.listTrainings();
      mfmTrainingsCache.set(cacheKey, trainings);
      return new Response(
        JSON.stringify({ success: true, trainings }),
        {
          status: 200,
          headers: { ...jsonHeaders, 'Cache-Control': 'private, max-age=30, stale-while-revalidate=60' },
        }
      );
    } catch (err: any) {
      if (isD1QuotaExceededError(err)) {
        const stale = mfmTrainingsCache.getStale(cacheKey);
        if (stale) {
          return new Response(
            JSON.stringify({ success: true, trainings: stale, stale: true, quotaWarning: true }),
            { status: 200, headers: jsonHeaders }
          );
        }
        return buildD1QuotaExceededResponse(corsHeaders);
      }
      throw err;
    }
  }

  if (path === '/api/mfm-certificates/trainings' && method === 'POST') {
    const validated = validateMfmTrainingPayload(body);
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: jsonHeaders,
      });
    }
    const nowIso = new Date().toISOString();
    const training: MfmTrainingProgramme = {
      id: makeShortId('mfm_trn'),
      ...validated.data,
      createdBy: auth.actor,
      updatedBy: auth.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await store.saveTraining(training);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      trainingId: training.id,
      action: 'training_created',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Created training programme "${training.title}"`,
      createdAt: nowIso,
    });
    return new Response(
      JSON.stringify({ success: true, training }),
      { status: 201, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/trainings/') && method === 'PUT') {
    const trainingId = decodeURIComponent(path.replace('/api/mfm-certificates/trainings/', ''));
    const existing = await store.getTrainingById(trainingId);
    if (!existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Training programme not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const validated = validateMfmTrainingPayload(body);
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: jsonHeaders,
      });
    }
    const nowIso = new Date().toISOString();
    const updated: MfmTrainingProgramme = {
      ...existing,
      ...validated.data,
      updatedBy: auth.actor,
      updatedAt: nowIso,
    };
    await store.saveTraining(updated);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      trainingId: updated.id,
      action: 'training_updated',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Updated training programme "${updated.title}"`,
      createdAt: nowIso,
    });
    return new Response(
      JSON.stringify({ success: true, training: updated }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 5. AUDIT LOGS & EMAIL LOGS & EXPORT
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/audit-logs' && method === 'GET') {
    const { limit, offset, page, hasExplicitPagination } = parsePaginationParams(searchParams, {
      defaultLimit: 200,
      maxLimit: 500,
    });
    if (store.listAuditLogsPaginated && hasExplicitPagination) {
      const { logs, totalCount } = await store.listAuditLogsPaginated({ limit, offset });
      return new Response(
        JSON.stringify({ success: true, logs, totalCount, page, limit, offset }),
        { status: 200, headers: jsonHeaders }
      );
    }
    const logs = await store.listAuditLogs(hasExplicitPagination ? limit : 200);
    return new Response(
      JSON.stringify({ success: true, logs, totalCount: logs.length }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/emails' && method === 'GET') {
    const certId = searchParams.get('certificateId') || undefined;
    const statusFilter = String(searchParams.get('status') || '').trim().toLowerCase();
    const { limit, offset, page, hasExplicitPagination } = parsePaginationParams(searchParams, {
      defaultLimit: 500,
      maxLimit: 1000,
    });
    if (store.listEmailsPaginated && hasExplicitPagination) {
      const { emails, totalCount } = await store.listEmailsPaginated({
        certificateId: certId,
        status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
        limit,
        offset,
      });
      return new Response(
        JSON.stringify({ success: true, emails, totalCount, page, limit, offset, resendConfigured }),
        { status: 200, headers: jsonHeaders }
      );
    }
    let emails = await store.listEmails(certId);
    if (statusFilter && statusFilter !== 'all') {
      emails = emails.filter((e) => e.status === statusFilter);
    }
    return new Response(
      JSON.stringify({ success: true, emails, totalCount: emails.length, resendConfigured }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/export' && method === 'GET') {
    const all = await store.listCertificates();
    const filtered = filterCertificatesList(all, searchParams);
    const format = String(searchParams.get('format') || 'csv').toLowerCase();
    if (format === 'json') {
      return new Response(
        JSON.stringify({ success: true, certificates: filtered }),
        { status: 200, headers: jsonHeaders }
      );
    }
    const csv = buildMfmCertificatesCsv(filtered);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="mfm_certificates_${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
        'Cache-Control': 'no-store',
        ...corsHeaders,
      },
    });
  }

  // ------------------------------------------------------------------
  // 5B. RECIPIENT LOOKUP & BULK GENERATION BATCH HISTORY
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/lookup-recipients' && method === 'POST') {
    const rawEmails = Array.isArray(body?.emails) ? body.emails : [];
    const cleanedEmails: string[] = Array.from(
      new Set<string>(
        rawEmails
          .map((e: unknown) => String(e || '').trim().toLowerCase())
          .filter((e: string) => isValidMfmEmail(e))
      )
    ).slice(0, 2000);

    if (cleanedEmails.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'Provide at least one valid email address to look up.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const filterTrainingTitle = sanitizeCleanText(body?.trainingTitle, 200).toLowerCase();
    const filterCertType = String(body?.certificateType || '').trim().toLowerCase();

    const [certs, directoryHits] = await Promise.all([
      store.listCertificatesByEmails
        ? store.listCertificatesByEmails(cleanedEmails)
        : store.listCertificates(),
      store.lookupDirectoryByEmails ? store.lookupDirectoryByEmails(cleanedEmails) : Promise.resolve([]),
    ]);

    const certByEmail = new Map<string, MfmCertificateRecord>();
    const activeDuplicateByEmail = new Map<string, MfmCertificateRecord>();

    for (const c of certs) {
      const em = String(c.studentEmail || '').trim().toLowerCase();
      if (!em) continue;
      if (!certByEmail.has(em)) {
        certByEmail.set(em, c);
      }
      if (
        c.status === 'valid' &&
        filterTrainingTitle &&
        c.trainingTitle.trim().toLowerCase() === filterTrainingTitle &&
        (!filterCertType || c.certificateType === filterCertType)
      ) {
        if (!activeDuplicateByEmail.has(em)) {
          activeDuplicateByEmail.set(em, c);
        }
      }
    }

    const dirByEmail = new Map<string, MfmDirectoryLookupHit>();
    for (const hit of directoryHits) {
      const em = String(hit.email || '').trim().toLowerCase();
      if (em && hit.fullName && !dirByEmail.has(em)) {
        dirByEmail.set(em, hit);
      }
    }

    const matches: MfmRecipientLookupMatch[] = cleanedEmails.map((email) => {
      const priorCert = certByEmail.get(email);
      const dirHit = dirByEmail.get(email);
      const dupCert = activeDuplicateByEmail.get(email);

      if (priorCert) {
        return {
          email,
          found: true,
          fullName: priorCert.studentName,
          studentId: priorCert.studentId || dirHit?.studentId || '',
          certificateType: priorCert.certificateType,
          trainingTitle: priorCert.trainingTitle,
          source: 'previous_certificate',
          existingDuplicate: Boolean(dupCert),
          existingCertificateNumber: dupCert?.certificateNumber || null,
        };
      }

      if (dirHit) {
        return {
          email,
          found: true,
          fullName: dirHit.fullName,
          studentId: dirHit.studentId || '',
          certificateType: '',
          trainingTitle: '',
          source: dirHit.source,
          existingDuplicate: Boolean(dupCert),
          existingCertificateNumber: dupCert?.certificateNumber || null,
        };
      }

      return {
        email,
        found: false,
        fullName: '',
        studentId: '',
        certificateType: '',
        trainingTitle: '',
        source: 'manual',
        existingDuplicate: Boolean(dupCert),
        existingCertificateNumber: dupCert?.certificateNumber || null,
      };
    });

    const foundCount = matches.filter((m) => m.found).length;
    const duplicateCount = matches.filter((m) => m.existingDuplicate).length;

    return new Response(
      JSON.stringify({
        success: true,
        matches,
        foundCount,
        missingCount: matches.length - foundCount,
        duplicateCount,
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 5b. PARTICIPANT REGISTRY & IMPORT BATCH HISTORY (ADMIN-ONLY)
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/participants' && method === 'GET') {
    const search = (searchParams.get('search') || '').trim();
    const programme = (searchParams.get('programme') || '').trim();
    const batchId = (searchParams.get('batchId') || '').trim();
    const source = (searchParams.get('source') || '').trim();
    const status = (searchParams.get('status') || '').trim();
    const { limit, offset, page, hasExplicitPagination } = parsePaginationParams(searchParams, {
      defaultLimit: 1000,
      maxLimit: 5000,
    });

    if (store.listParticipantsPaginated && hasExplicitPagination) {
      const { participants, total } = await store.listParticipantsPaginated({
        limit,
        offset,
        search,
        programme,
        batchId,
        source,
        status,
      });
      return new Response(
        JSON.stringify({ success: true, participants, total, page, limit, offset }),
        { status: 200, headers: jsonHeaders }
      );
    }

    const all = store.listParticipants ? await store.listParticipants() : [];
    const searchLc = search.toLowerCase();
    const programmeLc = programme.toLowerCase();
    const sourceLc = source.toLowerCase();
    const statusLc = status.toLowerCase();

    const filtered = all.filter((p) => {
      if (programmeLc && programmeLc !== 'all' && p.trainingTitle.toLowerCase() !== programmeLc) return false;
      if (batchId && batchId !== 'all' && p.importBatchId !== batchId) return false;
      if (sourceLc && sourceLc !== 'all' && p.source.toLowerCase() !== sourceLc) return false;
      if (statusLc && statusLc !== 'all' && p.status.toLowerCase() !== statusLc) return false;
      if (searchLc) {
        const hay = `${p.fullName} ${p.email} ${p.phone} ${p.organisation} ${p.department} ${p.registrationNumber} ${p.trainingTitle}`.toLowerCase();
        if (!hay.includes(searchLc)) return false;
      }
      return true;
    });

    return new Response(
      JSON.stringify({ success: true, participants: filtered, total: all.length }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/participants/bulk-save' && method === 'POST') {
    if (!store.saveParticipant || !store.listParticipants) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant registry storage unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }

    const rawItems: any[] = Array.isArray(body?.participants) ? body.participants : [];
    if (rawItems.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'No participant records provided to save.' }),
        { status: 400, headers: jsonHeaders }
      );
    }
    if (rawItems.length > 2000) {
      return new Response(
        JSON.stringify({ success: false, error: 'Maximum 2,000 participants per save request.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const duplicateStrategy: MfmParticipantDuplicateAction =
      body?.duplicateStrategy === 'update' ||
      body?.duplicateStrategy === 'replace' ||
      body?.duplicateStrategy === 'keep_review'
        ? body.duplicateStrategy
        : 'skip';
    const importBatchId = sanitizeCleanText(body?.importBatchId, 120) || makeParticipantId('mfm_imp');
    const sourceFileName = sanitizeCleanText(body?.sourceFileName, 260) || '';
    const source: MfmParticipantImportSource = (body?.source || 'manual') as MfmParticipantImportSource;
    const defaultTrainingId = sanitizeCleanText(body?.trainingId, 120) || null;
    const defaultTrainingTitle = sanitizeCleanText(body?.trainingTitle, 1500) || '';
    const defaultCertType = body?.certificateType === 'attendance' || body?.certificateType === 'completion'
      ? body.certificateType
      : '';

    const existingList = await store.listParticipants();
    const byEmail = new Map<string, MfmParticipantRecord>();
    const byReg = new Map<string, MfmParticipantRecord>();
    const byFormsSub = new Map<string, MfmParticipantRecord>();
    const byNameProg = new Map<string, MfmParticipantRecord>();
    for (const ex of existingList) {
      if (ex.email) byEmail.set(ex.email.toLowerCase(), ex);
      if (ex.registrationNumber) byReg.set(ex.registrationNumber.toUpperCase(), ex);
      if (ex.formsSubmissionId) byFormsSub.set(ex.formsSubmissionId, ex);
      const np = `${normalizeNameForCompare(ex.fullName)}|${normalizeNameForCompare(ex.trainingTitle)}`;
      if (normalizeNameForCompare(ex.fullName)) byNameProg.set(np, ex);
    }

    const saved: MfmParticipantRecord[] = [];
    const updated: MfmParticipantRecord[] = [];
    const skipped: Array<{ fullName: string; email: string; reason: string }> = [];
    const failed: Array<{ fullName: string; email: string; error: string }> = [];
    const nowIso = new Date().toISOString();

    for (const raw of rawItems) {
      const normalized = normalizeExtractedParticipant(
        { ...raw, source: raw?.source || source, sourceFileName: raw?.sourceFileName || sourceFileName },
        {
          source,
          sourceFileName,
          importBatchId,
          trainingId: defaultTrainingId,
          trainingTitle: defaultTrainingTitle,
          certificateType: defaultCertType,
          createdBy: auth.actor,
        }
      );

      if ((normalized.extractionErrors || []).length > 0 && !normalized.fullName) {
        failed.push({
          fullName: normalized.fullName || '(missing)',
          email: normalized.email,
          error: normalized.extractionErrors?.join('; ') || 'Invalid participant row.',
        });
        continue;
      }

      const normNameProg = `${normalizeNameForCompare(normalized.fullName)}|${normalizeNameForCompare(normalized.trainingTitle)}`;
      const matched =
        (normalized.formsSubmissionId && byFormsSub.get(normalized.formsSubmissionId)) ||
        (normalized.registrationNumber && byReg.get(normalized.registrationNumber.toUpperCase())) ||
        (normalized.email && byEmail.get(normalized.email.toLowerCase())) ||
        (normalizeNameForCompare(normalized.fullName) && normalized.trainingTitle ? byNameProg.get(normNameProg) : undefined);

      const actionForRow: MfmParticipantDuplicateAction =
        raw?.duplicateAction === 'skip' ||
        raw?.duplicateAction === 'update' ||
        raw?.duplicateAction === 'replace' ||
        raw?.duplicateAction === 'keep_review'
          ? raw.duplicateAction
          : duplicateStrategy;

      if (matched && actionForRow === 'skip') {
        skipped.push({
          fullName: normalized.fullName,
          email: normalized.email,
          reason: `Matched existing record: ${matched.fullName}${matched.email ? ` (${matched.email})` : ''}`,
        });
        continue;
      }

      if (matched && (actionForRow === 'update' || actionForRow === 'replace')) {
        const merged: MfmParticipantRecord = {
          ...matched,
          fullName: actionForRow === 'replace' ? normalized.fullName : (normalized.fullName || matched.fullName),
          firstName: normalized.firstName || matched.firstName,
          middleName: normalized.middleName || matched.middleName,
          lastName: normalized.lastName || matched.lastName,
          email: normalized.email || matched.email,
          phone: normalized.phone || matched.phone,
          gender: normalized.gender || matched.gender,
          organisation: normalized.organisation || matched.organisation,
          department: normalized.department || matched.department,
          position: normalized.position || matched.position,
          state: normalized.state || matched.state,
          country: normalized.country || matched.country,
          registrationNumber: normalized.registrationNumber || matched.registrationNumber,
          trainingId: normalized.trainingId || matched.trainingId || null,
          trainingTitle: normalized.trainingTitle || matched.trainingTitle,
          certificateType: normalized.certificateType || matched.certificateType,
          customFields: { ...(matched.customFields || {}), ...(normalized.customFields || {}) },
          formsSubmissionId: normalized.formsSubmissionId || matched.formsSubmissionId || null,
          formsSlug: normalized.formsSlug || matched.formsSlug || null,
          status: matched.status === 'certified' ? 'certified' : 'approved',
          updatedBy: auth.actor,
          updatedAt: nowIso,
        };
        updated.push(merged);
        if (merged.email) byEmail.set(merged.email.toLowerCase(), merged);
        continue;
      }

      const toSave: MfmParticipantRecord = {
        ...normalized,
        id: makeParticipantId('mfm_ptc'),
        status: normalized.extractionErrors && normalized.extractionErrors.length > 0
          ? 'needs_review'
          : actionForRow === 'keep_review' && matched
          ? 'needs_review'
          : 'approved',
        importBatchId,
        createdBy: auth.actor,
        updatedBy: auth.actor,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      saved.push(toSave);
      if (toSave.email) byEmail.set(toSave.email.toLowerCase(), toSave);
      if (toSave.registrationNumber) byReg.set(toSave.registrationNumber.toUpperCase(), toSave);
      if (toSave.formsSubmissionId) byFormsSub.set(toSave.formsSubmissionId, toSave);
    }

    const participantsToPersist = [...updated, ...saved];
    if (participantsToPersist.length > 0) {
      if (store.saveParticipantsBatch) {
        await store.saveParticipantsBatch(participantsToPersist);
      } else {
        for (const rec of participantsToPersist) {
          await store.saveParticipant(rec);
        }
      }
    }

    if (store.saveImportBatch) {
      const existingBatch = store.getImportBatchById ? await store.getImportBatchById(importBatchId) : null;
      const batchRecord: MfmParticipantImportBatch = {
        id: importBatchId,
        source: existingBatch?.source || source,
        sourceFileName: existingBatch?.sourceFileName || sourceFileName || `${source} import`,
        sourceFileMime: existingBatch?.sourceFileMime || '',
        sourceFileSize: existingBatch?.sourceFileSize || 0,
        privateStorageKey: existingBatch?.privateStorageKey || body?.privateStorageKey || null,
        formsSlug: existingBatch?.formsSlug || sanitizeCleanText(body?.formsSlug, 160) || null,
        formsTitle: existingBatch?.formsTitle || sanitizeCleanText(body?.formsTitle, 200) || null,
        trainingId: defaultTrainingId || existingBatch?.trainingId || null,
        trainingTitle: defaultTrainingTitle || existingBatch?.trainingTitle || '',
        totalDetected: Math.max(existingBatch?.totalDetected || 0, rawItems.length),
        extractedCount: Math.max(existingBatch?.extractedCount || 0, saved.length + updated.length),
        savedCount: (existingBatch?.savedCount || 0) + saved.length,
        updatedCount: (existingBatch?.updatedCount || 0) + updated.length,
        skippedDuplicateCount: (existingBatch?.skippedDuplicateCount || 0) + skipped.length,
        reviewCount: saved.filter((s) => s.status === 'needs_review').length,
        invalidCount: failed.length,
        status: 'completed',
        notes: sanitizeCleanText(body?.notes, 300) || '',
        createdBy: existingBatch?.createdBy || auth.actor,
        createdAt: existingBatch?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await store.saveImportBatch(batchRecord);
    }

    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      trainingId: defaultTrainingId,
      action: 'participants_imported',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Imported participants from ${source}${sourceFileName ? ` (${sourceFileName})` : ''}: ${saved.length} saved, ${updated.length} updated, ${skipped.length} duplicate(s) skipped, ${failed.length} failed.`,
      metadata: {
        importBatchId,
        source,
        savedCount: saved.length,
        updatedCount: updated.length,
        skippedCount: skipped.length,
        failedCount: failed.length,
      },
      createdAt: nowIso,
    });

    return new Response(
      JSON.stringify({
        success: true,
        importBatchId,
        saved,
        updated,
        skipped,
        failed,
        savedCount: saved.length,
        updatedCount: updated.length,
        skippedCount: skipped.length,
        failedCount: failed.length,
      }),
      { status: 201, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/participants/bulk-delete' && method === 'POST') {
    if (!store.deleteParticipant) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant deletion unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [];
    let deletedCount = 0;
    for (const id of ids.slice(0, 1000)) {
      const ok = await store.deleteParticipant(id);
      if (ok) deletedCount += 1;
    }
    return new Response(
      JSON.stringify({ success: true, deletedCount }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/participants/') && method === 'PUT') {
    if (!store.getParticipantById || !store.saveParticipant) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant storage unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }
    const id = decodeURIComponent(path.slice('/api/mfm-certificates/participants/'.length));
    const existing = await store.getParticipantById(id);
    if (!existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const merged = normalizeExtractedParticipant(
      {
        ...existing,
        ...body,
        id: existing.id,
        source: existing.source,
        createdBy: existing.createdBy,
        createdAt: existing.createdAt,
        updatedBy: auth.actor,
        updatedAt: new Date().toISOString(),
        status: body?.status || existing.status,
      },
      { source: existing.source, createdBy: existing.createdBy }
    );
    await store.saveParticipant(merged);
    return new Response(
      JSON.stringify({ success: true, participant: merged }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/participants/') && method === 'DELETE') {
    if (!store.deleteParticipant) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant deletion unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }
    const id = decodeURIComponent(path.slice('/api/mfm-certificates/participants/'.length));
    const ok = await store.deleteParticipant(id);
    if (!ok) {
      return new Response(
        JSON.stringify({ success: false, error: 'Participant not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    return new Response(
      JSON.stringify({ success: true, deletedId: id }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/import-batches' && method === 'GET') {
    const batches = store.listImportBatches ? await store.listImportBatches() : [];
    return new Response(
      JSON.stringify({ success: true, batches }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/import-batches' && method === 'POST') {
    if (!store.saveImportBatch) {
      return new Response(
        JSON.stringify({ success: false, error: 'Import batch storage unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }
    const nowIso = new Date().toISOString();
    const record = hydrateMfmImportBatchFromRow({
      ...body,
      id: sanitizeCleanText(body?.id, 120) || makeParticipantId('mfm_imp'),
      createdBy: auth.actor,
      createdAt: body?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    await store.saveImportBatch(record);
    return new Response(
      JSON.stringify({ success: true, batch: record }),
      { status: 201, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/batches' && method === 'GET') {
    const cached = mfmBatchesCache.get('default');
    if (cached) {
      return new Response(
        JSON.stringify({ success: true, batches: cached, cached: true }),
        { status: 200, headers: { ...jsonHeaders, 'Cache-Control': 'private, max-age=20, stale-while-revalidate=60' } }
      );
    }
    const batches = store.listBatches ? await store.listBatches() : [];
    const neededCertIds: string[] = [];
    for (const b of batches) {
      if (Array.isArray(b.certificateIds)) {
        for (const cid of b.certificateIds) if (cid) neededCertIds.push(cid);
      }
    }

    let statusMap: Map<string, string> | null = null;
    if (neededCertIds.length > 0 && store.getCertificateEmailStatusesByIds) {
      statusMap = await store.getCertificateEmailStatusesByIds(neededCertIds);
    } else if (neededCertIds.length > 0) {
      const certs = await store.listCertificates();
      statusMap = new Map(certs.map((c) => [c.id, c.emailStatus]));
    }

    // Recompute live email stats from actual certificate records for accuracy
    const enriched = batches.map((b) => {
      if (!statusMap || !b.certificateIds || b.certificateIds.length === 0) return b;
      let sent = 0;
      let failed = 0;
      for (const cid of b.certificateIds) {
        const emailStatus = statusMap.get(cid);
        if (!emailStatus) continue;
        if (emailStatus === 'sent') sent++;
        else if (emailStatus === 'failed') failed++;
      }
      return {
        ...b,
        emailsSentCount: Math.max(b.emailsSentCount, sent),
        emailsFailedCount: failed,
      };
    });

    mfmBatchesCache.set('default', enriched);
    return new Response(
      JSON.stringify({ success: true, batches: enriched }),
      { status: 200, headers: { ...jsonHeaders, 'Cache-Control': 'private, max-age=20, stale-while-revalidate=60' } }
    );
  }

  if (path === '/api/mfm-certificates/batches' && method === 'POST') {
    if (!store.saveBatch) {
      return new Response(
        JSON.stringify({ success: false, error: 'Batch storage unavailable.' }),
        { status: 501, headers: jsonHeaders }
      );
    }
    const nowIso = new Date().toISOString();
    const existingId = sanitizeCleanText(body?.id, 100);
    const existingBatch =
      existingId && store.getBatchById ? await store.getBatchById(existingId) : null;

    const batch: MfmBulkGenerationBatch = existingBatch
      ? {
          ...existingBatch,
          totalRecipients: Number(body?.totalRecipients ?? existingBatch.totalRecipients),
          generatedCount: Number(body?.generatedCount ?? existingBatch.generatedCount),
          skippedDuplicateCount: Number(
            body?.skippedDuplicateCount ?? existingBatch.skippedDuplicateCount
          ),
          failedCount: Number(body?.failedCount ?? existingBatch.failedCount),
          emailsSentCount: Number(body?.emailsSentCount ?? existingBatch.emailsSentCount),
          emailsFailedCount: Number(body?.emailsFailedCount ?? existingBatch.emailsFailedCount),
          certificateIds: Array.isArray(body?.certificateIds)
            ? body.certificateIds.map((x: unknown) => String(x)).filter(Boolean)
            : existingBatch.certificateIds,
          updatedAt: nowIso,
        }
      : {
          id: existingId || makeShortId('mfm_batch'),
          source: body?.source === 'spreadsheet' ? 'spreadsheet' : 'email_paste',
          trainingId: sanitizeCleanText(body?.trainingId, 100) || null,
          trainingTitle: sanitizeCleanText(body?.trainingTitle, 1500) || 'Bulk Training Batch',
          certificateType:
            String(body?.certificateType || '').toLowerCase() === 'attendance'
              ? 'attendance'
              : 'completion',
          categoryLabel: sanitizeCleanText(body?.categoryLabel, 80),
          signatory: sanitizeCleanText(body?.signatory, 120),
          institutionName: sanitizeCleanText(body?.institutionName, 160),
          template: sanitizeCleanText(body?.template, 60) || 'official_mfm_v1',
          totalRecipients: Number(body?.totalRecipients || 0),
          generatedCount: Number(body?.generatedCount || 0),
          skippedDuplicateCount: Number(body?.skippedDuplicateCount || 0),
          failedCount: Number(body?.failedCount || 0),
          emailsSentCount: Number(body?.emailsSentCount || 0),
          emailsFailedCount: Number(body?.emailsFailedCount || 0),
          certificateIds: Array.isArray(body?.certificateIds)
            ? body.certificateIds.map((x: unknown) => String(x)).filter(Boolean)
            : [],
          downloadCount: 0,
          lastDownloadedAt: null,
          createdBy: auth.actor,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    await store.saveBatch(batch);

    if (!existingBatch) {
      await store.appendAuditLog({
        id: makeShortId('mfm_aud'),
        trainingId: batch.trainingId || null,
        action: 'bulk_batch_created',
        actor: auth.actor,
        actorRole: auth.role,
        details: `Created bulk generation batch ${batch.id} (${batch.totalRecipients} recipients) for "${batch.trainingTitle}"`,
        metadata: { batchId: batch.id, source: batch.source, totalRecipients: batch.totalRecipients },
        createdAt: nowIso,
      });
    }

    return new Response(
      JSON.stringify({ success: true, batch }),
      { status: existingBatch ? 200 : 201, headers: jsonHeaders }
    );
  }

  if (
    path.startsWith('/api/mfm-certificates/batches/') &&
    path.endsWith('/track-download') &&
    method === 'POST'
  ) {
    const batchId = decodeURIComponent(
      path.replace('/api/mfm-certificates/batches/', '').replace(/\/track-download$/, '')
    );
    const existingBatch = store.getBatchById ? await store.getBatchById(batchId) : null;
    if (!existingBatch || !store.saveBatch) {
      return new Response(
        JSON.stringify({ success: false, error: 'Batch record not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const nowIso = new Date().toISOString();
    const updated: MfmBulkGenerationBatch = {
      ...existingBatch,
      downloadCount: Number(existingBatch.downloadCount || 0) + 1,
      lastDownloadedAt: nowIso,
      updatedAt: nowIso,
    };
    await store.saveBatch(updated);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      trainingId: updated.trainingId || null,
      action: 'bulk_downloaded',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Downloaded ${sanitizeCleanText(body?.format, 30) || 'ZIP'} archive for bulk batch ${updated.id} (${updated.generatedCount} certificates)`,
      metadata: { batchId: updated.id, format: body?.format || 'zip', downloadCount: updated.downloadCount },
      createdAt: nowIso,
    });
    return new Response(
      JSON.stringify({ success: true, batch: updated }),
      { status: 200, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 6. CERTIFICATE LISTING & GENERATION
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates' && method === 'GET') {
    const { limit, offset, page, hasExplicitPagination } = parsePaginationParams(searchParams, {
      defaultLimit: 250,
      maxLimit: 2000,
    });
    if (store.listCertificatesPaginated && hasExplicitPagination) {
      const { certificates, totalCount } = await store.listCertificatesPaginated({
        limit,
        offset,
        search: searchParams.get('search') || undefined,
        programme: searchParams.get('programme') || undefined,
        type: searchParams.get('type') || undefined,
        status: searchParams.get('status') || undefined,
        dateFrom: searchParams.get('dateFrom') || undefined,
        dateTo: searchParams.get('dateTo') || undefined,
      });
      return new Response(
        JSON.stringify({
          success: true,
          certificates,
          totalCount,
          page,
          limit,
          offset,
        }),
        { status: 200, headers: jsonHeaders }
      );
    }
    const all = await store.listCertificates();
    const certificates = filterCertificatesList(all, searchParams);
    return new Response(
      JSON.stringify({
        success: true,
        certificates,
        totalCount: certificates.length,
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/generate' && method === 'POST') {
    const validated = validateMfmCertificatePayload(body);
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: jsonHeaders,
      });
    }

    const issueYear = String(validated.data.issueDate || '').match(/^(\d{4})/)?.[1];
    const existingNumbers = store.listCertificateNumbers
      ? await store.listCertificateNumbers(issueYear ? `MFM-${issueYear}-` : undefined)
      : (await store.listCertificates()).map((c) => c.certificateNumber);
    const nowIso = new Date().toISOString();
    const certificateNumber = generateUniqueCertificateNumber(
      existingNumbers,
      validated.data.issueDate
    );
    const verificationToken = generateCryptographicVerificationToken(32);

    const record: MfmCertificateRecord = {
      id: makeShortId('mfm_cert'),
      certificateNumber,
      verificationToken,
      version: 1,
      parentCertificateId: null,
      supersedesCertificateNumber: null,
      supersededByCertificateId: null,
      trainingId: validated.data.trainingId,
      trainingTitle: validated.data.trainingTitle,
      trainingTopics: validated.data.trainingTopics,
      certificateType: validated.data.certificateType,
      studentName: validated.data.studentName,
      studentEmail: validated.data.studentEmail,
      commencementDate: validated.data.commencementDate,
      completionDate: validated.data.completionDate,
      issueDate: validated.data.issueDate,
      remarks: validated.data.remarks,
      studentId: validated.data.studentId,
      signatory: validated.data.signatory,
      institutionName: validated.data.institutionName,
      template: validated.data.template,
      categoryLabel: validated.data.categoryLabel,
      batchId: validated.data.batchId,
      status: 'valid',
      revocationReason: '',
      revokedAt: null,
      revokedBy: null,
      verificationCount: 0,
      lastVerifiedAt: null,
      emailStatus: 'not_sent',
      lastEmailedAt: null,
      createdBy: auth.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await store.saveCertificate(record);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: record.id,
      certificateNumber: record.certificateNumber,
      trainingId: record.trainingId || null,
      action: 'generated',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Generated ${record.certificateType} certificate ${record.certificateNumber} for ${record.studentName}`,
      createdAt: nowIso,
    });

    let emailResult: any = null;
    let finalCert = record;
    if (body?.sendEmail === true) {
      const dispatch = await dispatchSingleCertificateEmail({
        cert: record,
        origin,
        actor: auth.actor,
        actorRole: auth.role,
        store,
        sendEmail,
      });
      finalCert = dispatch.cert;
      emailResult = {
        sent: dispatch.ok,
        error: dispatch.error || null,
        log: dispatch.log,
      };
    }

    return new Response(
      JSON.stringify({
        success: true,
        certificate: finalCert,
        verificationUrl: buildMfmVerificationUrl(origin, finalCert.verificationToken),
        emailResult,
      }),
      { status: 201, headers: jsonHeaders }
    );
  }

  if (path === '/api/mfm-certificates/bulk-generate' && method === 'POST') {
    const rawRows = Array.isArray(body?.rows) ? body.rows : [];
    if (rawRows.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'At least one participant row is required for bulk generation.' }),
        { status: 400, headers: jsonHeaders }
      );
    }
    if (rawRows.length > 250) {
      return new Response(
        JSON.stringify({ success: false, error: 'Please process at most 250 rows per bulk batch.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const existingAll = await store.listCertificates();
    const usedNumbers = new Set(existingAll.map((c) => c.certificateNumber.toUpperCase()));
    const activeByKey = new Map<string, MfmCertificateRecord>();
    for (const c of existingAll) {
      if (c.status === 'valid') {
        const key = `${c.studentEmail.trim().toLowerCase()}|${c.trainingTitle.trim().toLowerCase()}|${c.certificateType}`;
        if (!activeByKey.has(key)) activeByKey.set(key, c);
      }
    }

    const sendEmails = body?.sendEmails === true;
    const allowReplacementGlobal = body?.allowReplacement === true;
    const batchId = sanitizeCleanText(body?.batchId, 100) || null;

    const generated: MfmCertificateRecord[] = [];
    const skippedDuplicates: Array<{
      index: number;
      studentName: string;
      studentEmail: string;
      existingCertificateNumber: string;
    }> = [];
    const failedRows: Array<{ index: number; studentName: string; studentEmail: string; error: string }> = [];
    const emailFailures: Array<{ certificateNumber: string; email: string; error: string }> = [];

    const certsToSave: MfmCertificateRecord[] = [];
    const auditLogsToSave: MfmCertificateAuditLog[] = [];
    const certsForGeneration: MfmCertificateRecord[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const item = rawRows[i];
      const validated = validateMfmCertificatePayload({
        ...item,
        trainingId: item?.trainingId ?? body?.trainingId ?? null,
        batchId: item?.batchId ?? batchId,
        signatory: item?.signatory ?? body?.signatory ?? '',
        institutionName: item?.institutionName ?? body?.institutionName ?? '',
        categoryLabel: item?.categoryLabel ?? body?.categoryLabel ?? '',
        template: item?.template ?? body?.template ?? 'official_mfm_v1',
      });
      if (!validated.ok) {
        const fail = validated as { ok: false; error: string };
        failedRows.push({
          index: i,
          studentName: String(item?.studentName || ''),
          studentEmail: String(item?.studentEmail || ''),
          error: fail.error,
        });
        continue;
      }

      const dedupeKey = `${validated.data.studentEmail}|${validated.data.trainingTitle.toLowerCase()}|${validated.data.certificateType}`;
      const existingActive = activeByKey.get(dedupeKey);
      const allowRowReplacement = allowReplacementGlobal || item?.allowReplacement === true;

      if (existingActive && !allowRowReplacement) {
        skippedDuplicates.push({
          index: i,
          studentName: validated.data.studentName,
          studentEmail: validated.data.studentEmail,
          existingCertificateNumber: existingActive.certificateNumber,
        });
        continue;
      }

      const nowIso = new Date().toISOString();
      const certificateNumber = generateUniqueCertificateNumber(
        usedNumbers,
        validated.data.issueDate
      );
      usedNumbers.add(certificateNumber.toUpperCase());
      const verificationToken = generateCryptographicVerificationToken(32);

      const cert: MfmCertificateRecord = {
        id: makeShortId('mfm_cert'),
        certificateNumber,
        verificationToken,
        version: existingActive ? Number(existingActive.version || 1) + 1 : 1,
        parentCertificateId: existingActive
          ? existingActive.parentCertificateId || existingActive.id
          : null,
        supersedesCertificateNumber: existingActive ? existingActive.certificateNumber : null,
        supersededByCertificateId: null,
        trainingId: validated.data.trainingId,
        trainingTitle: validated.data.trainingTitle,
        trainingTopics: validated.data.trainingTopics,
        certificateType: validated.data.certificateType,
        studentName: validated.data.studentName,
        studentEmail: validated.data.studentEmail,
        studentId: validated.data.studentId,
        signatory: validated.data.signatory,
        institutionName: validated.data.institutionName,
        template: validated.data.template,
        categoryLabel: validated.data.categoryLabel,
        batchId: validated.data.batchId,
        commencementDate: validated.data.commencementDate,
        completionDate: validated.data.completionDate,
        issueDate: validated.data.issueDate,
        remarks: validated.data.remarks,
        status: 'valid',
        revocationReason: '',
        revokedAt: null,
        revokedBy: null,
        verificationCount: 0,
        lastVerifiedAt: null,
        emailStatus: 'not_sent',
        lastEmailedAt: null,
        createdBy: auth.actor,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      certsToSave.push(cert);
      if (existingActive) {
        const superseded: MfmCertificateRecord = {
          ...existingActive,
          status: 'superseded',
          supersededByCertificateId: cert.id,
          revocationReason: `Replaced during bulk generation by ${cert.certificateNumber} (v${cert.version})`,
          revokedAt: nowIso,
          revokedBy: auth.actor,
          updatedAt: nowIso,
        };
        certsToSave.push(superseded);
      }
      activeByKey.set(dedupeKey, cert);

      auditLogsToSave.push({
        id: makeShortId('mfm_aud'),
        certificateId: cert.id,
        certificateNumber: cert.certificateNumber,
        trainingId: cert.trainingId || null,
        action: existingActive ? 'reissued' : 'generated',
        actor: auth.actor,
        actorRole: auth.role,
        details: existingActive
          ? `Bulk replacement certificate ${cert.certificateNumber} (v${cert.version}) issued for ${cert.studentName}, superseding ${existingActive.certificateNumber}`
          : `Bulk generated certificate ${cert.certificateNumber} for ${cert.studentName}`,
        metadata: batchId ? { batchId } : undefined,
        createdAt: nowIso,
      });

      certsForGeneration.push(cert);
    }

    // Flush certificates in D1 batches (chunks of 40) with a single cache invalidation
    if (certsToSave.length > 0) {
      if (store.saveCertificatesBatch) {
        await store.saveCertificatesBatch(certsToSave);
      } else {
        for (const c of certsToSave) {
          await store.saveCertificate(c);
        }
      }
    }

    if (sendEmails) {
      for (let i = 0; i < certsForGeneration.length; i++) {
        let cert = certsForGeneration[i];
        const dispatch = await dispatchSingleCertificateEmail({
          cert,
          origin,
          actor: auth.actor,
          actorRole: auth.role,
          store,
          sendEmail,
        });
        cert = dispatch.cert;
        if (!dispatch.ok) {
          emailFailures.push({
            certificateNumber: cert.certificateNumber,
            email: cert.studentEmail,
            error: dispatch.error || 'Email delivery failed.',
          });
        }
        generated.push(cert);
      }
    } else {
      generated.push(...certsForGeneration);
    }

    auditLogsToSave.push({
      id: makeShortId('mfm_aud'),
      trainingId: body?.trainingId || null,
      action: 'bulk_imported',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Bulk import processed ${rawRows.length} rows: ${generated.length} generated, ${skippedDuplicates.length} duplicate(s) skipped, ${failedRows.length} failed.`,
      metadata: {
        batchId,
        totalSubmitted: rawRows.length,
        generatedCount: generated.length,
        skippedDuplicateCount: skippedDuplicates.length,
        failedCount: failedRows.length,
        emailsAttempted: sendEmails ? generated.length : 0,
        emailFailureCount: emailFailures.length,
      },
      createdAt: new Date().toISOString(),
    });

    if (store.appendAuditLogsBatch) {
      await store.appendAuditLogsBatch(auditLogsToSave);
    } else {
      for (const log of auditLogsToSave) {
        await store.appendAuditLog(log);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        generated,
        skippedDuplicates,
        failedRows,
        emailFailures,
      }),
      { status: 201, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 7. BULK EMAIL & RETRY EMAIL
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/send-bulk-email' && method === 'POST') {
    const ids: string[] = Array.isArray(body?.certificateIds)
      ? body.certificateIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [];
    if (ids.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'Select at least one certificate to email.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const sent: string[] = [];
    const failed: Array<{ certificateId: string; certificateNumber: string; error: string }> = [];
    for (const certId of ids.slice(0, 100)) {
      const cert = await store.getCertificateById(certId);
      if (!cert) {
        failed.push({ certificateId: certId, certificateNumber: certId, error: 'Certificate not found.' });
        continue;
      }
      if (cert.status !== 'valid') {
        failed.push({
          certificateId: cert.id,
          certificateNumber: cert.certificateNumber,
          error: `Cannot email ${cert.status} certificate.`,
        });
        continue;
      }
      const dispatch = await dispatchSingleCertificateEmail({
        cert,
        origin,
        actor: auth.actor,
        actorRole: auth.role,
        store,
        sendEmail,
      });
      if (dispatch.ok) sent.push(cert.id);
      else {
        failed.push({
          certificateId: cert.id,
          certificateNumber: cert.certificateNumber,
          error: dispatch.error || 'Email delivery failed.',
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: sent.length > 0 || failed.length === 0,
        sentCount: sent.length,
        failedCount: failed.length,
        sentIds: sent,
        failed,
      }),
      { status: sent.length === 0 && failed.length > 0 ? 502 : 200, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/emails/') && path.endsWith('/retry') && method === 'POST') {
    const emailId = decodeURIComponent(
      path.replace('/api/mfm-certificates/emails/', '').replace(/\/retry$/, '')
    );
    const existingLog = await store.getEmailById(emailId);
    if (!existingLog) {
      return new Response(
        JSON.stringify({ success: false, error: 'Email delivery record not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const cert = await store.getCertificateById(existingLog.certificateId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Associated certificate record not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }

    const dispatch = await dispatchSingleCertificateEmail({
      cert,
      origin,
      actor: auth.actor,
      actorRole: auth.role,
      store,
      sendEmail,
      existingEmailLog: existingLog,
    });

    return new Response(
      JSON.stringify({
        success: dispatch.ok,
        emailLog: dispatch.log,
        certificate: dispatch.cert,
        error: dispatch.error || undefined,
      }),
      { status: dispatch.ok ? 200 : dispatch.statusCode || 502, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 8. PER-CERTIFICATE ACTIONS: PDF, REVOKE, REISSUE, SEND EMAIL
  // ------------------------------------------------------------------
  if (path.startsWith('/api/mfm-certificates/') && path.endsWith('/pdf') && method === 'GET') {
    const certId = decodeURIComponent(
      path.replace('/api/mfm-certificates/', '').replace(/\/pdf$/, '')
    );
    const cert = await store.getCertificateById(certId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const pdfBytes = generateMfmCertificatePdfBytes(cert, origin);
    const filename = buildMfmCertificatePdfFilename(cert);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: cert.id,
      certificateNumber: cert.certificateNumber,
      trainingId: cert.trainingId || null,
      action: 'downloaded',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Downloaded PDF for ${cert.certificateNumber}`,
      createdAt: new Date().toISOString(),
    });

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        ...corsHeaders,
      },
    });
  }

  if (path.startsWith('/api/mfm-certificates/') && path.endsWith('/docx') && method === 'GET') {
    const certId = decodeURIComponent(
      path.replace('/api/mfm-certificates/', '').replace(/\/docx$/, '')
    );
    const cert = await store.getCertificateById(certId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const docxBytes = await generateMfmCertificateDocxBytes(cert, origin);
    const filename = buildMfmCertificateDocxFilename(cert);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: cert.id,
      certificateNumber: cert.certificateNumber,
      trainingId: cert.trainingId || null,
      action: 'downloaded',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Downloaded editable DOCX for ${cert.certificateNumber}`,
      createdAt: new Date().toISOString(),
    });

    return new Response(docxBytes, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        ...corsHeaders,
      },
    });
  }

  if (path.startsWith('/api/mfm-certificates/') && path.endsWith('/send-email') && method === 'POST') {
    const certId = decodeURIComponent(
      path.replace('/api/mfm-certificates/', '').replace(/\/send-email$/, '')
    );
    const cert = await store.getCertificateById(certId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    if (cert.status !== 'valid') {
      return new Response(
        JSON.stringify({ success: false, error: `Cannot email a ${cert.status} certificate.` }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const dispatch = await dispatchSingleCertificateEmail({
      cert,
      origin,
      actor: auth.actor,
      actorRole: auth.role,
      store,
      sendEmail,
    });

    return new Response(
      JSON.stringify({
        success: dispatch.ok,
        certificate: dispatch.cert,
        emailLog: dispatch.log,
        error: dispatch.error || undefined,
      }),
      { status: dispatch.ok ? 200 : dispatch.statusCode || 502, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/') && path.endsWith('/revoke') && method === 'POST') {
    const certId = decodeURIComponent(
      path.replace('/api/mfm-certificates/', '').replace(/\/revoke$/, '')
    );
    const cert = await store.getCertificateById(certId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    if (cert.status === 'revoked') {
      return new Response(
        JSON.stringify({ success: true, certificate: cert, message: 'Certificate is already revoked.' }),
        { status: 200, headers: jsonHeaders }
      );
    }
    const reason = sanitizeCleanText(body?.reason, 300);
    if (reason.length < 3) {
      return new Response(
        JSON.stringify({ success: false, error: 'Please provide a brief revocation reason for the audit trail.' }),
        { status: 400, headers: jsonHeaders }
      );
    }
    const nowIso = new Date().toISOString();
    const revokedCert: MfmCertificateRecord = {
      ...cert,
      status: 'revoked',
      revocationReason: reason,
      revokedAt: nowIso,
      revokedBy: auth.actor,
      updatedAt: nowIso,
    };
    await store.saveCertificate(revokedCert);
    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: revokedCert.id,
      certificateNumber: revokedCert.certificateNumber,
      trainingId: revokedCert.trainingId || null,
      action: 'revoked',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Revoked certificate ${revokedCert.certificateNumber}: ${reason}`,
      metadata: { reason },
      createdAt: nowIso,
    });
    return new Response(
      JSON.stringify({ success: true, certificate: revokedCert }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (path.startsWith('/api/mfm-certificates/') && path.endsWith('/reissue') && method === 'POST') {
    const certId = decodeURIComponent(
      path.replace('/api/mfm-certificates/', '').replace(/\/reissue$/, '')
    );
    const prevCert = await store.getCertificateById(certId);
    if (!prevCert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Original certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }
    const validated = validateMfmCertificatePayload({
      studentName: body?.studentName ?? prevCert.studentName,
      studentEmail: body?.studentEmail ?? prevCert.studentEmail,
      trainingId: body?.trainingId !== undefined ? body.trainingId : prevCert.trainingId,
      trainingTitle: body?.trainingTitle ?? prevCert.trainingTitle,
      trainingTopics: body?.trainingTopics ?? prevCert.trainingTopics,
      certificateType: body?.certificateType ?? prevCert.certificateType,
      commencementDate: body?.commencementDate ?? prevCert.commencementDate,
      completionDate: body?.completionDate ?? prevCert.completionDate,
      issueDate: body?.issueDate ?? prevCert.issueDate,
      remarks: body?.remarks !== undefined ? body.remarks : prevCert.remarks,
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: jsonHeaders,
      });
    }

    const reason =
      sanitizeCleanText(body?.reason, 300) || 'Corrected and reissued by administrator';
    const issueYear = String(validated.data.issueDate || '').match(/^(\d{4})/)?.[1];
    const existingNumbers = store.listCertificateNumbers
      ? await store.listCertificateNumbers(issueYear ? `MFM-${issueYear}-` : undefined)
      : (await store.listCertificates()).map((c) => c.certificateNumber);
    const certificateNumber = generateUniqueCertificateNumber(
      existingNumbers,
      validated.data.issueDate
    );
    const verificationToken = generateCryptographicVerificationToken(32);
    const nowIso = new Date().toISOString();

    const newCert: MfmCertificateRecord = {
      id: makeShortId('mfm_cert'),
      certificateNumber,
      verificationToken,
      version: Number(prevCert.version || 1) + 1,
      parentCertificateId: prevCert.parentCertificateId || prevCert.id,
      supersedesCertificateNumber: prevCert.certificateNumber,
      supersededByCertificateId: null,
      trainingId: validated.data.trainingId,
      trainingTitle: validated.data.trainingTitle,
      trainingTopics: validated.data.trainingTopics,
      certificateType: validated.data.certificateType,
      studentName: validated.data.studentName,
      studentEmail: validated.data.studentEmail,
      commencementDate: validated.data.commencementDate,
      completionDate: validated.data.completionDate,
      issueDate: validated.data.issueDate,
      remarks: validated.data.remarks,
      status: 'valid',
      revocationReason: '',
      revokedAt: null,
      revokedBy: null,
      verificationCount: 0,
      lastVerifiedAt: null,
      emailStatus: 'not_sent',
      lastEmailedAt: null,
      createdBy: auth.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const updatedPrev: MfmCertificateRecord = {
      ...prevCert,
      status: 'superseded',
      supersededByCertificateId: newCert.id,
      revocationReason: `Superseded by ${newCert.certificateNumber} (v${newCert.version}): ${reason}`,
      revokedAt: nowIso,
      revokedBy: auth.actor,
      updatedAt: nowIso,
    };

    await store.saveCertificate(newCert);
    await store.saveCertificate(updatedPrev);

    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: newCert.id,
      certificateNumber: newCert.certificateNumber,
      trainingId: newCert.trainingId || null,
      action: 'reissued',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Reissued ${prevCert.certificateNumber} as ${newCert.certificateNumber} (v${newCert.version}): ${reason}`,
      metadata: {
        previousCertificateId: prevCert.id,
        previousCertificateNumber: prevCert.certificateNumber,
        reason,
      },
      createdAt: nowIso,
    });

    let emailResult: any = null;
    let finalNewCert = newCert;
    if (body?.sendEmail === true) {
      const dispatch = await dispatchSingleCertificateEmail({
        cert: newCert,
        origin,
        actor: auth.actor,
        actorRole: auth.role,
        store,
        sendEmail,
      });
      finalNewCert = dispatch.cert;
      emailResult = {
        sent: dispatch.ok,
        error: dispatch.error || null,
        log: dispatch.log,
      };
    }

    return new Response(
      JSON.stringify({
        success: true,
        certificate: finalNewCert,
        supersededCertificate: updatedPrev,
        verificationUrl: buildMfmVerificationUrl(origin, finalNewCert.verificationToken),
        emailResult,
      }),
      { status: 201, headers: jsonHeaders }
    );
  }

  // ------------------------------------------------------------------
  // 9. DELETE CERTIFICATE (SINGLE & BULK)
  // ------------------------------------------------------------------
  if (path === '/api/mfm-certificates/bulk-delete' && method === 'POST') {
    const rawIds = Array.isArray(body?.certificateIds) ? body.certificateIds : [];
    const ids: string[] = Array.from(
      new Set<string>(
        rawIds.map((v: unknown) => String(v || '').trim()).filter(Boolean)
      )
    );
    if (ids.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'Select at least one certificate to delete.' }),
        { status: 400, headers: jsonHeaders }
      );
    }
    if (ids.length > 250) {
      return new Response(
        JSON.stringify({ success: false, error: 'Delete at most 250 certificates at a time.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const reason = sanitizeCleanText(body?.reason, 300) || 'Deleted by administrator';
    const deletedIds: string[] = [];
    const deletedNumbers: string[] = [];
    const failedIds: string[] = [];
    const nowIso = new Date().toISOString();

    for (const id of ids) {
      const existing = await store.getCertificateById(id);
      if (!existing) {
        failedIds.push(id);
        continue;
      }
      const deleted = await store.deleteCertificate(id);
      if (!deleted) {
        failedIds.push(id);
        continue;
      }
      deletedIds.push(id);
      deletedNumbers.push(existing.certificateNumber);
      await store.appendAuditLog({
        id: makeShortId('mfm_aud'),
        certificateId: existing.id,
        certificateNumber: existing.certificateNumber,
        trainingId: existing.trainingId || null,
        action: 'deleted',
        actor: auth.actor,
        actorRole: auth.role,
        details: `Deleted certificate ${existing.certificateNumber} (${existing.studentName}): ${reason}`,
        metadata: {
          deletedCertificateId: existing.id,
          studentName: existing.studentName,
          studentEmail: existing.studentEmail,
          reason,
        },
        createdAt: nowIso,
      });
    }

    return new Response(
      JSON.stringify({
        success: deletedIds.length > 0,
        deletedCount: deletedIds.length,
        deletedIds,
        deletedNumbers,
        failedCount: failedIds.length,
        failedIds,
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  if (
    path.startsWith('/api/mfm-certificates/') &&
    method === 'DELETE'
  ) {
    const rawSegment = path.slice('/api/mfm-certificates/'.length);
    if (
      !rawSegment ||
      rawSegment.includes('/') ||
      ['overview', 'trainings', 'audit-logs', 'emails', 'export', 'generate', 'bulk-generate', 'bulk-delete', 'send-bulk-email', 'verify', 'lookup-recipients', 'batches', 'participants', 'import-batches', 'extract-document', 'forms'].includes(rawSegment)
    ) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid certificate identifier.' }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const certId = decodeURIComponent(rawSegment);
    const cert = await store.getCertificateById(certId);
    if (!cert) {
      return new Response(
        JSON.stringify({ success: false, error: 'Certificate not found.' }),
        { status: 404, headers: jsonHeaders }
      );
    }

    const reason =
      sanitizeCleanText(body?.reason ?? searchParams.get('reason'), 300) ||
      'Deleted by administrator';

    const deleted = await store.deleteCertificate(cert.id);
    if (!deleted) {
      return new Response(
        JSON.stringify({ success: false, error: 'Could not delete certificate.' }),
        { status: 500, headers: jsonHeaders }
      );
    }

    await store.appendAuditLog({
      id: makeShortId('mfm_aud'),
      certificateId: cert.id,
      certificateNumber: cert.certificateNumber,
      trainingId: cert.trainingId || null,
      action: 'deleted',
      actor: auth.actor,
      actorRole: auth.role,
      details: `Deleted certificate ${cert.certificateNumber} (${cert.studentName}): ${reason}`,
      metadata: {
        deletedCertificateId: cert.id,
        studentName: cert.studentName,
        studentEmail: cert.studentEmail,
        reason,
      },
      createdAt: new Date().toISOString(),
    });

    return new Response(
      JSON.stringify({
        success: true,
        deletedId: cert.id,
        certificateNumber: cert.certificateNumber,
      }),
      { status: 200, headers: jsonHeaders }
    );
  }

  return new Response(
    JSON.stringify({
      success: false,
      code: 'ENDPOINT_NOT_FOUND',
      path,
      method,
      runtime,
      error: `MFM Certificate API endpoint not found (${method} ${path}).`,
    }),
    { status: 404, headers: jsonHeaders }
  );
}

export async function handleWorkerMfmCertificateRoutes(params: {
  request: Request;
  env: any;
  corsHeaders: Record<string, string>;
  authorizeAdmin: () => Promise<AdminAuthorizationResult>;
  origin?: string;
}): Promise<Response | null> {
  const { request, env, corsHeaders, authorizeAdmin } = params;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path !== '/api/mfm-certificates' && !path.startsWith('/api/mfm-certificates/')) {
    return null;
  }

  const db = env?.DB;
  if (!db || !db.prepare) {
    return new Response(
      JSON.stringify({ success: false, error: 'Database binding unavailable.' }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          ...corsHeaders,
        },
      }
    );
  }

  const method = request.method.toUpperCase();
  const body =
    method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE'
      ? await request.json().catch(() => null)
      : null;

  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';

  const resolvedOrigin = params.origin || url.origin || 'https://www.tonygists.name.ng';

  try {
    return await handleMfmCertificateRequestCore({
      method,
      path,
      searchParams: url.searchParams,
      body,
      origin: resolvedOrigin,
      clientIp,
      corsHeaders,
      authorizeAdmin,
      store: createD1MfmStore(db),
      sendEmail: createWorkerResendEmailSender(env),
      resendConfigured: Boolean(String(env?.RESEND_API_KEY || '').trim()),
      env,
      runtime: 'cloudflare',
    });
  } catch (err: any) {
    if (isD1QuotaExceededError(err)) {
      return buildD1QuotaExceededResponse(corsHeaders);
    }
    return new Response(
      JSON.stringify({
        success: false,
        code: 'MFM_CERTIFICATE_API_ERROR',
        error: err?.message || 'Unexpected certificate API error.',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          ...corsHeaders,
        },
      }
    );
  }
}
