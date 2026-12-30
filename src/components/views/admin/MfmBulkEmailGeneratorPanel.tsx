import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  MfmBulkGenerationBatch,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmCertificateType,
  MfmParticipantRecord,
  MfmTrainingProgramme,
} from '../../../types';
import {
  MFM_OFFICIAL_BRANDING,
  formatMfmCertificateTypeLabel,
  formatMfmTrainingTopics,
  isValidMfmEmail,
  parseBulkEmailList,
  parseMfmTrainingTopics,
} from '../../../lib/mfmCertificateHelpers';
import { MfmTopicsMultiSelect } from '../../mfm/MfmTopicsMultiSelect';
import {
  bulkGenerateMfmCertificatesAdmin,
  downloadBulkMfmCertificatesCombinedZip,
  downloadBulkMfmCertificatesDocxZip,
  downloadBulkMfmCertificatesZip,
  downloadSingleMfmCertificateDocx,
  downloadSingleMfmCertificatePdf,
  exportMfmCertificatesToCsvDownload,
  exportMfmCertificatesToExcel,
  exportMfmDeliveryReportCsv,
  exportMfmDeliveryReportExcel,
  fetchMfmEmailLogsAdmin,
  lookupMfmRecipientsAdmin,
  parseSpreadsheetFileToPreview,
  saveMfmBatchAdmin,
  sendBulkMfmCertificateEmailsAdmin,
  trackMfmBatchDownloadAdmin,
} from '../../../lib/mfmCertificatesDb';

export interface MfmBulkEmailRecipientRow {
  id: string;
  email: string;
  studentName: string;
  studentId: string;
  certificateType: MfmCertificateType;
  trainingTitle: string;
  source: 'email_paste' | 'previous_certificate' | 'registered_user' | 'subscriber' | 'newsletter_recipient' | 'team_member' | 'spreadsheet' | 'manual';
  existingDuplicate: boolean;
  existingCertificateNumber?: string | null;
  lookedUp: boolean;
}

export interface MfmPreloadedParticipantsPayload {
  token: number;
  participants: MfmParticipantRecord[];
  trainingId?: string | null;
  trainingTitle?: string;
  certificateType?: MfmCertificateType;
}

interface MfmBulkEmailGeneratorPanelProps {
  trainings: MfmTrainingProgramme[];
  existingCertificates: MfmCertificateRecord[];
  resendConfigured: boolean;
  preloadedPayload?: MfmPreloadedParticipantsPayload | null;
  onImportParticipantsClick?: () => void;
  onBatchCompleted: () => Promise<void> | void;
  onPreviewCertificate: (cert: MfmCertificateRecord) => void;
  onNotice: (notice: { type: 'success' | 'error'; text: string }) => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const GENERATE_CHUNK_SIZE = 25;
const EMAIL_CHUNK_SIZE = 10;

export const MfmBulkEmailGeneratorPanel: React.FC<MfmBulkEmailGeneratorPanelProps> = ({
  trainings,
  existingCertificates,
  resendConfigured,
  preloadedPayload,
  onImportParticipantsClick,
  onBatchCompleted,
  onPreviewCertificate,
  onNotice,
}) => {
  // Step 1: Bulk email paste input
  const [rawEmailsText, setRawEmailsText] = useState('');
  const [rows, setRows] = useState<MfmBulkEmailRecipientRow[]>([]);
  const [invalidEntries, setInvalidEntries] = useState<string[]>([]);
  const [duplicatesRemovedCount, setDuplicatesRemovedCount] = useState(0);
  const [tableFilter, setTableFilter] = useState<'all' | 'missing_name' | 'duplicates' | 'ready'>('all');
  const [tableSearch, setTableSearch] = useState('');

  // Step 2: Bulk certificate configuration
  const [selectedTrainingId, setSelectedTrainingId] = useState('');
  const [trainingTitle, setTrainingTitle] = useState('');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicsError, setTopicsError] = useState('');
  const [certificateType, setCertificateType] = useState<MfmCertificateType>('completion');
  const [categoryLabel, setCategoryLabel] = useState('');
  const [commencementDate, setCommencementDate] = useState(todayIso());
  const [completionDate, setCompletionDate] = useState(todayIso());
  const [issueDate, setIssueDate] = useState(todayIso());
  const [signatory, setSignatory] = useState('Head of Department');
  const [institutionName, setInstitutionName] = useState<string>(MFM_OFFICIAL_BRANDING.institution);
  const [template, setTemplate] = useState('official_mfm_v1');
  const [outputFormat, setOutputFormat] = useState<'pdf' | 'docx' | 'both'>('both');
  const [allowReplacement, setAllowReplacement] = useState(false);

  // Lookup & spreadsheet enrichment states
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isMergingSheet, setIsMergingSheet] = useState(false);
  const [lookupSummary, setLookupSummary] = useState<{
    found: number;
    missing: number;
    duplicates: number;
  } | null>(null);

  // Live Generation Progress Dashboard state
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState<{
    total: number;
    processed: number;
    generated: number;
    skippedDuplicates: number;
    failed: number;
    errors: Array<{ studentEmail: string; studentName: string; error: string }>;
  } | null>(null);

  // Post-generation results & active batch
  const [activeBatch, setActiveBatch] = useState<MfmBulkGenerationBatch | null>(null);
  const [generatedCerts, setGeneratedCerts] = useState<MfmCertificateRecord[]>([]);
  const [skippedDuplicateDetails, setSkippedDuplicateDetails] = useState<
    Array<{ studentName: string; studentEmail: string; existingCertificateNumber: string }>
  >([]);

  // Live Bulk Email Delivery Progress state
  const [isSendingEmails, setIsSendingEmails] = useState(false);
  const [emailProgress, setEmailProgress] = useState<{
    total: number;
    attempted: number;
    sent: number;
    failed: number;
    failedItems: Array<{ certificateId: string; certificateNumber: string; error: string }>;
  } | null>(null);
  const [batchEmailLogs, setBatchEmailLogs] = useState<MfmCertificateEmailLog[]>([]);
  const [zipProgress, setZipProgress] = useState<{
    done: number;
    total: number;
    mode: 'pdf' | 'docx' | 'both';
  } | null>(null);

  const livePasteStats = useMemo(() => parseBulkEmailList(rawEmailsText), [rawEmailsText]);

  React.useEffect(() => {
    if (!preloadedPayload || !preloadedPayload.participants.length) return;
    if (preloadedPayload.trainingId) {
      setSelectedTrainingId(preloadedPayload.trainingId);
      const found = trainings.find((t) => t.id === preloadedPayload.trainingId);
      if (found) {
        const parsed = parseMfmTrainingTopics(found.title);
        setSelectedTopics(parsed);
        setTrainingTitle(parsed.length > 0 ? formatMfmTrainingTopics(parsed) : found.title);
        setTopicsError('');
        setCertificateType(preloadedPayload.certificateType || found.defaultCertificateType);
        setCommencementDate(found.commencementDate);
        setCompletionDate(found.completionDate);
        setIssueDate(found.defaultIssueDate);
      }
    } else if (preloadedPayload.trainingTitle) {
      const parsed = parseMfmTrainingTopics(preloadedPayload.trainingTitle);
      setSelectedTopics(parsed);
      setTrainingTitle(parsed.length > 0 ? formatMfmTrainingTopics(parsed) : preloadedPayload.trainingTitle);
      setTopicsError('');
    }
    if (preloadedPayload.certificateType) {
      setCertificateType(preloadedPayload.certificateType);
    }

    const mapped: MfmBulkEmailRecipientRow[] = preloadedPayload.participants.map((p, idx) => ({
      id: `imp_${preloadedPayload.token}_${idx}_${p.id}`,
      email: (p.email || '').trim().toLowerCase(),
      studentName: p.fullName || '',
      studentId: p.registrationNumber || '',
      certificateType:
        (p.certificateType === 'attendance' || p.certificateType === 'completion'
          ? p.certificateType
          : preloadedPayload.certificateType) || 'completion',
      trainingTitle: p.trainingTitle || preloadedPayload.trainingTitle || '',
      source: 'spreadsheet',
      existingDuplicate: false,
      existingCertificateNumber: null,
      lookedUp: true,
    }));
    setRows(mapped);
    setInvalidEntries([]);
    setDuplicatesRemovedCount(0);
    onNotice({
      type: 'success',
      text: `Loaded ${mapped.length} confirmed participant${mapped.length === 1 ? '' : 's'} into Bulk Certificate Generator. Review details below and click Generate Certificates.`,
    });
  }, [preloadedPayload?.token]);

  const handleSelectTraining = (id: string) => {
    setSelectedTrainingId(id);
    const found = trainings.find((t) => t.id === id);
    if (found) {
      const parsed = parseMfmTrainingTopics(found.title);
      const nextTitle = parsed.length > 0 ? formatMfmTrainingTopics(parsed) : found.title;
      setSelectedTopics(parsed);
      setTrainingTitle(nextTitle);
      setTopicsError('');
      setCertificateType(found.defaultCertificateType);
      setCommencementDate(found.commencementDate);
      setCompletionDate(found.completionDate);
      setIssueDate(found.defaultIssueDate);
      if (rows.length > 0) {
        setRows((prev) => applyDuplicateCheckLocally(prev, nextTitle, found.defaultCertificateType));
      }
    } else {
      setSelectedTopics([]);
      setTrainingTitle('');
      setTopicsError('');
    }
  };

  const handleBulkTopicsChange = (topics: string[]) => {
    setSelectedTopics(topics);
    const formatted = formatMfmTrainingTopics(topics);
    setTrainingTitle(formatted);
    if (topics.length > 0) setTopicsError('');
    if (rows.length > 0) {
      setRows((prev) => applyDuplicateCheckLocally(prev, formatted, certificateType));
    }
  };

  const applyDuplicateCheckLocally = (
    targetRows: MfmBulkEmailRecipientRow[],
    programmeTitle: string,
    certType: MfmCertificateType
  ): MfmBulkEmailRecipientRow[] => {
    const cleanProg = programmeTitle.trim().toLowerCase();
    if (!cleanProg) return targetRows;
    const activeMap = new Map<string, string>();
    for (const c of existingCertificates) {
      if (
        c.status === 'valid' &&
        c.trainingTitle.trim().toLowerCase() === cleanProg &&
        c.certificateType === certType
      ) {
        activeMap.set(c.studentEmail.trim().toLowerCase(), c.certificateNumber);
      }
    }
    return targetRows.map((r) => {
      const existingNum = activeMap.get(r.email.toLowerCase()) || null;
      return {
        ...r,
        existingDuplicate: Boolean(existingNum),
        existingCertificateNumber: existingNum,
      };
    });
  };

  const handleParseAndRetrieve = async () => {
    const parsed = parseBulkEmailList(rawEmailsText);
    setInvalidEntries(parsed.invalidEntries);
    setDuplicatesRemovedCount(parsed.duplicateCount);

    if (parsed.validEmails.length === 0) {
      onNotice({
        type: 'error',
        text: 'No valid email addresses detected. Paste emails separated by commas, spaces, semicolons, or new lines.',
      });
      return;
    }

    setIsLookingUp(true);
    try {
      const lookup = await lookupMfmRecipientsAdmin({
        emails: parsed.validEmails,
        trainingTitle: trainingTitle.trim() || undefined,
        certificateType,
      });
      const matchMap = new Map(lookup.matches.map((m) => [m.email.toLowerCase(), m]));

      const built: MfmBulkEmailRecipientRow[] = parsed.entries.map((entry, idx) => {
        const match = matchMap.get(entry.email.toLowerCase());
        const resolvedName = match?.fullName || entry.nameHint || '';
        const source = match?.found
          ? (match.source as MfmBulkEmailRecipientRow['source'])
          : entry.nameHint
          ? 'email_paste'
          : 'manual';

        return {
          id: `row_${idx}_${entry.email}`,
          email: entry.email,
          studentName: resolvedName,
          studentId: match?.studentId || '',
          certificateType: match?.certificateType || certificateType,
          trainingTitle: match?.trainingTitle || trainingTitle,
          source,
          existingDuplicate: Boolean(match?.existingDuplicate),
          existingCertificateNumber: match?.existingCertificateNumber || null,
          lookedUp: true,
        };
      });

      setRows(built);
      setLookupSummary({
        found: lookup.foundCount,
        missing: built.filter((r) => !r.studentName.trim()).length,
        duplicates: lookup.duplicateCount,
      });
      onNotice({
        type: 'success',
        text: `Loaded ${built.length} unique email(s). Auto-matched ${lookup.foundCount} from existing records${
          parsed.duplicateCount > 0 ? `, removed ${parsed.duplicateCount} duplicate(s)` : ''
        }.`,
      });
    } catch (err: any) {
      // Fallback: populate rows locally without lookup if endpoint temporarily fails
      const fallbackRows: MfmBulkEmailRecipientRow[] = parsed.entries.map((entry, idx) => ({
        id: `row_${idx}_${entry.email}`,
        email: entry.email,
        studentName: entry.nameHint || '',
        studentId: '',
        certificateType,
        trainingTitle,
        source: entry.nameHint ? 'email_paste' : 'manual',
        existingDuplicate: false,
        existingCertificateNumber: null,
        lookedUp: false,
      }));
      setRows(applyDuplicateCheckLocally(fallbackRows, trainingTitle, certificateType));
      onNotice({
        type: 'error',
        text: err?.message || 'Automatic recipient lookup failed. You can still enter names manually or upload a spreadsheet.',
      });
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleMergeSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsMergingSheet(true);
    try {
      const sheetRows = await parseSpreadsheetFileToPreview(file, {
        existingCertificates,
        defaults: {
          trainingTitle: trainingTitle || undefined,
          certificateType,
          commencementDate,
          completionDate,
          issueDate,
        },
      });
      if (sheetRows.length === 0) {
        onNotice({ type: 'error', text: 'No participant rows found in the uploaded spreadsheet.' });
        return;
      }
      const byEmail = new Map(sheetRows.map((s) => [s.studentEmail.trim().toLowerCase(), s]));
      let enrichedCount = 0;
      let addedCount = 0;

      setRows((prev) => {
        const next = prev.map((r) => {
          const hit = byEmail.get(r.email.toLowerCase());
          if (!hit) return r;
          byEmail.delete(r.email.toLowerCase());
          enrichedCount++;
          return {
            ...r,
            studentName: hit.studentName || r.studentName,
            studentId: hit.studentId || r.studentId,
            certificateType: hit.certificateType || r.certificateType,
            trainingTitle: hit.trainingTitle || r.trainingTitle,
            source: 'spreadsheet' as const,
          };
        });
        // Add any spreadsheet emails that weren't pasted yet
        byEmail.forEach((s, email) => {
          if (!isValidMfmEmail(email)) return;
          addedCount++;
          next.push({
            id: `sheet_${Date.now()}_${addedCount}_${email}`,
            email,
            studentName: s.studentName || '',
            studentId: s.studentId || '',
            certificateType: s.certificateType || certificateType,
            trainingTitle: s.trainingTitle || trainingTitle,
            source: 'spreadsheet',
            existingDuplicate: s.isDuplicateInDb,
            existingCertificateNumber: null,
            lookedUp: true,
          });
        });
        return applyDuplicateCheckLocally(next, trainingTitle, certificateType);
      });

      onNotice({
        type: 'success',
        text: `Spreadsheet merged: updated ${enrichedCount} existing recipient(s)${
          addedCount > 0 ? ` and added ${addedCount} new recipient(s)` : ''
        }.`,
      });
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Could not parse spreadsheet.' });
    } finally {
      setIsMergingSheet(false);
    }
  };

  const handleUpdateRow = (id: string, patch: Partial<MfmBulkEmailRecipientRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRemoveInvalidEntry = (entry: string) => {
    setInvalidEntries((prev) => prev.filter((item) => item !== entry));
  };

  const missingNameCount = useMemo(
    () => rows.filter((r) => !r.studentName.trim() || r.studentName.trim().length < 2).length,
    [rows]
  );
  const invalidEmailRowCount = useMemo(
    () => rows.filter((r) => !isValidMfmEmail(r.email)).length,
    [rows]
  );
  const duplicateRowCount = useMemo(
    () => rows.filter((r) => r.existingDuplicate).length,
    [rows]
  );

  const filteredPreviewRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (tableFilter === 'missing_name' && r.studentName.trim().length >= 2) return false;
      if (tableFilter === 'duplicates' && !r.existingDuplicate) return false;
      if (tableFilter === 'ready' && (r.studentName.trim().length < 2 || !isValidMfmEmail(r.email))) {
        return false;
      }
      if (q) {
        const hay = `${r.studentName} ${r.email} ${r.studentId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, tableFilter, tableSearch]);

  const handleGenerateAllCertificates = async () => {
    if (rows.length === 0) {
      onNotice({ type: 'error', text: 'Paste and load at least one recipient email first.' });
      return;
    }
    const resolvedTopics = selectedTopics.length > 0 ? selectedTopics : parseMfmTrainingTopics(trainingTitle);
    const resolvedTitle =
      resolvedTopics.length > 0 ? formatMfmTrainingTopics(resolvedTopics) : trainingTitle.trim();
    if (resolvedTitle.length < 3) {
      setTopicsError('Please select at least one Training Programme / Topic Covered before generating.');
      onNotice({
        type: 'error',
        text: 'Select at least one topic under Training Programme / Topics Covered before generating.',
      });
      return;
    }
    setTopicsError('');
    if (!commencementDate || !completionDate || !issueDate) {
      onNotice({ type: 'error', text: 'Commencement, completion, and issue dates are required.' });
      return;
    }
    if (completionDate < commencementDate) {
      onNotice({ type: 'error', text: 'Completion date cannot be earlier than commencement date.' });
      return;
    }
    if (missingNameCount > 0) {
      setTableFilter('missing_name');
      onNotice({
        type: 'error',
        text: `Cannot generate yet: ${missingNameCount} recipient(s) are missing a valid full name. Fill them in, upload a spreadsheet, or remove them first.`,
      });
      return;
    }
    if (invalidEmailRowCount > 0) {
      onNotice({
        type: 'error',
        text: `${invalidEmailRowCount} row(s) contain invalid email addresses. Fix or remove them before generating.`,
      });
      return;
    }

    setIsGenerating(true);
    setGeneratedCerts([]);
    setSkippedDuplicateDetails([]);
    setEmailProgress(null);
    setBatchEmailLogs([]);

    const total = rows.length;
    setGenProgress({
      total,
      processed: 0,
      generated: 0,
      skippedDuplicates: 0,
      failed: 0,
      errors: [],
    });

    let batchRecord: MfmBulkGenerationBatch | null = null;
    try {
      batchRecord = await saveMfmBatchAdmin({
        source: 'email_paste',
        trainingId: selectedTrainingId || null,
        trainingTitle: resolvedTitle,
        certificateType,
        categoryLabel: categoryLabel.trim(),
        signatory: signatory.trim(),
        institutionName: institutionName.trim(),
        template,
        totalRecipients: total,
        generatedCount: 0,
        skippedDuplicateCount: 0,
        failedCount: 0,
        emailsSentCount: 0,
        emailsFailedCount: 0,
        certificateIds: [],
      });
      setActiveBatch(batchRecord);
    } catch {
      // Proceed even if batch metadata endpoint is temporarily unavailable
    }

    const allGenerated: MfmCertificateRecord[] = [];
    const allSkipped: Array<{ studentName: string; studentEmail: string; existingCertificateNumber: string }> = [];
    const allErrors: Array<{ studentEmail: string; studentName: string; error: string }> = [];
    let processed = 0;

    try {
      for (let i = 0; i < total; i += GENERATE_CHUNK_SIZE) {
        const chunk = rows.slice(i, i + GENERATE_CHUNK_SIZE);
        const res = await bulkGenerateMfmCertificatesAdmin({
          rows: chunk.map((r) => ({
            studentName: r.studentName.trim(),
            studentEmail: r.email.trim().toLowerCase(),
            studentId: r.studentId.trim(),
            trainingId: selectedTrainingId || null,
            trainingTitle: resolvedTitle,
            trainingTopics: resolvedTopics,
            certificateType,
            categoryLabel: categoryLabel.trim(),
            signatory: signatory.trim(),
            institutionName: institutionName.trim(),
            template,
            commencementDate,
            completionDate,
            issueDate,
            allowReplacement,
          })),
          trainingId: selectedTrainingId || null,
          batchId: batchRecord?.id || null,
          categoryLabel: categoryLabel.trim(),
          signatory: signatory.trim(),
          institutionName: institutionName.trim(),
          template,
          allowReplacement,
          sendEmails: false,
        });

        allGenerated.push(...res.generated);
        allSkipped.push(...res.skippedDuplicates);
        for (const f of res.failedRows) {
          allErrors.push({
            studentEmail: f.studentEmail,
            studentName: f.studentName,
            error: f.error,
          });
        }
        processed += chunk.length;

        setGenProgress({
          total,
          processed,
          generated: allGenerated.length,
          skippedDuplicates: allSkipped.length,
          failed: allErrors.length,
          errors: [...allErrors],
        });
        setGeneratedCerts([...allGenerated]);
        setSkippedDuplicateDetails([...allSkipped]);
      }

      if (batchRecord) {
        const updatedBatch = await saveMfmBatchAdmin({
          id: batchRecord.id,
          totalRecipients: total,
          generatedCount: allGenerated.length,
          skippedDuplicateCount: allSkipped.length,
          failedCount: allErrors.length,
          certificateIds: allGenerated.map((c) => c.id),
        }).catch(() => batchRecord);
        if (updatedBatch) setActiveBatch(updatedBatch);
      }

      onNotice({
        type: allErrors.length > 0 ? 'error' : 'success',
        text: `Bulk generation complete: ${allGenerated.length} individual certificate(s) issued${
          allSkipped.length > 0 ? `, ${allSkipped.length} duplicate(s) skipped` : ''
        }${allErrors.length > 0 ? `, ${allErrors.length} failed` : ''}.`,
      });
      await onBatchCompleted();
    } catch (err: any) {
      onNotice({
        type: 'error',
        text: err?.message || 'Bulk generation interrupted. Completed certificates are already saved.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const runChunkedEmailDelivery = async (certsToSend: MfmCertificateRecord[], isRetry: boolean) => {
    if (certsToSend.length === 0) return;
    setIsSendingEmails(true);

    const total = certsToSend.length;
    let attempted = 0;
    let sent = 0;
    let failed = 0;
    const failedItems: Array<{ certificateId: string; certificateNumber: string; error: string }> = [];
    const sentIdSet = new Set<string>();

    setEmailProgress({
      total,
      attempted: 0,
      sent: 0,
      failed: 0,
      failedItems: [],
    });

    try {
      for (let i = 0; i < total; i += EMAIL_CHUNK_SIZE) {
        const chunk = certsToSend.slice(i, i + EMAIL_CHUNK_SIZE);
        const ids = chunk.map((c) => c.id);
        const res = await sendBulkMfmCertificateEmailsAdmin(ids);

        const failedChunkIds = new Set(res.failed.map((f) => f.certificateId));
        for (const id of ids) {
          if (!failedChunkIds.has(id)) sentIdSet.add(id);
        }
        attempted += ids.length;
        sent += res.sentCount;
        failed += res.failedCount;
        failedItems.push(...res.failed);

        setEmailProgress({
          total,
          attempted,
          sent,
          failed,
          failedItems: [...failedItems],
        });

        setGeneratedCerts((prev) =>
          prev.map((c) => {
            if (sentIdSet.has(c.id)) {
              return { ...c, emailStatus: 'sent', lastEmailedAt: new Date().toISOString() };
            }
            if (failedChunkIds.has(c.id)) {
              return { ...c, emailStatus: 'failed' };
            }
            return c;
          })
        );
      }

      // Fetch fresh email logs filtered to this batch
      const allLogsRes = await fetchMfmEmailLogsAdmin().catch(() => ({ emails: [] as MfmCertificateEmailLog[] }));
      const batchIdSet = new Set(generatedCerts.map((c) => c.id));
      const scopedLogs = allLogsRes.emails.filter((l) => batchIdSet.has(l.certificateId));
      setBatchEmailLogs(scopedLogs);

      if (activeBatch) {
        const updatedBatch = await saveMfmBatchAdmin({
          id: activeBatch.id,
          emailsSentCount: generatedCerts.filter((c) => c.emailStatus === 'sent' || sentIdSet.has(c.id)).length,
          emailsFailedCount: failed,
        }).catch(() => null);
        if (updatedBatch) setActiveBatch(updatedBatch);
      }

      onNotice({
        type: failed > 0 ? 'error' : 'success',
        text: `${isRetry ? 'Retry' : 'Bulk email delivery'} finished: ${sent} sent, ${failed} failed.`,
      });
      await onBatchCompleted();
    } catch (err: any) {
      onNotice({
        type: 'error',
        text: err?.message || 'Bulk email delivery encountered an error.',
      });
    } finally {
      setIsSendingEmails(false);
    }
  };

  const handleDownloadBatchZip = async (mode: 'pdf' | 'docx' | 'both' = 'pdf') => {
    if (generatedCerts.length === 0) return;
    setZipProgress({ done: 0, total: generatedCerts.length, mode });
    try {
      const onProg = (done: number, total: number) => setZipProgress({ done, total, mode });
      if (mode === 'docx') {
        await downloadBulkMfmCertificatesDocxZip(generatedCerts, window.location.origin, onProg);
        if (activeBatch?.id) await trackMfmBatchDownloadAdmin(activeBatch.id, 'docx_zip');
        onNotice({
          type: 'success',
          text: `Downloaded ZIP containing ${generatedCerts.length} editable Word (.docx) certificates.`,
        });
      } else if (mode === 'both') {
        await downloadBulkMfmCertificatesCombinedZip(generatedCerts, window.location.origin, onProg);
        if (activeBatch?.id) await trackMfmBatchDownloadAdmin(activeBatch.id, 'combined_zip');
        onNotice({
          type: 'success',
          text: `Downloaded combined ZIP with ${generatedCerts.length} PDF and ${generatedCerts.length} editable DOCX certificates.`,
        });
      } else {
        await downloadBulkMfmCertificatesZip(generatedCerts, window.location.origin, onProg);
        if (activeBatch?.id) await trackMfmBatchDownloadAdmin(activeBatch.id, 'pdf_zip');
        onNotice({
          type: 'success',
          text: `Downloaded ZIP containing ${generatedCerts.length} PDF certificates.`,
        });
      }
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Could not generate ZIP archive.' });
    } finally {
      setZipProgress(null);
    }
  };

  const failedGeneratedCerts = useMemo(
    () => generatedCerts.filter((c) => c.emailStatus === 'failed'),
    [generatedCerts]
  );

  const syntheticEmailLogs: MfmCertificateEmailLog[] = useMemo(() => {
    if (batchEmailLogs.length > 0) return batchEmailLogs;
    return generatedCerts
      .filter((c) => c.emailStatus === 'sent' || c.emailStatus === 'failed')
      .map((c) => ({
        id: `batch_em_${c.id}`,
        certificateId: c.id,
        certificateNumber: c.certificateNumber,
        recipientEmail: c.studentEmail,
        recipientName: c.studentName,
        subject: MFM_OFFICIAL_BRANDING.emailSubject,
        status: c.emailStatus === 'sent' ? 'sent' : 'failed',
        provider: 'resend',
        errorMessage:
          emailProgress?.failedItems.find((f) => f.certificateId === c.id)?.error || '',
        attemptCount: 1,
        createdAt: c.lastEmailedAt || c.updatedAt,
        updatedAt: c.lastEmailedAt || c.updatedAt,
      }));
  }, [batchEmailLogs, generatedCerts, emailProgress]);

  const genPercent =
    genProgress && genProgress.total > 0
      ? Math.round((genProgress.processed / genProgress.total) * 100)
      : 0;
  const emailPercent =
    emailProgress && emailProgress.total > 0
      ? Math.round((emailProgress.attempted / emailProgress.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* SECTION 1: BULK CERTIFICATE GENERATION BY EMAIL */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-amber-400 font-bold mb-1">
              <Layers className="w-3.5 h-3.5" />
              <span>High-Volume Chunked Engine</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Bulk Certificate Generation by Email
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Paste hundreds or thousands of email addresses from Gmail, Excel, Google Sheets, or any list separated by commas, spaces, semicolons, or new lines. Duplicates are removed automatically.
            </p>
          </div>
          <label className="px-3.5 py-2 rounded-xl border border-slate-700 hover:border-amber-500/70 bg-slate-950 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>{isMergingSheet ? 'Merging Sheet…' : 'Merge Excel / CSV Names'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.txt"
              onChange={handleMergeSpreadsheet}
              className="hidden"
            />
          </label>
        </div>

        <textarea
          rows={6}
          value={rawEmailsText}
          onChange={(e) => setRawEmailsText(e.target.value)}
          placeholder={`student1@gmail.com\nstudent2@yahoo.com, student3@outlook.com; "Adaeze Okafor" <adaeze@example.org>\nstudent4@mfmhq.org`}
          className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-[#B88D18] focus:outline-none px-4 py-3 text-xs sm:text-sm font-mono text-white placeholder:text-slate-600 leading-relaxed"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap text-xs">
            <span className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-semibold tabular-nums">
              {livePasteStats.validEmails.length} Valid Email(s)
            </span>
            <span className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold tabular-nums">
              {livePasteStats.duplicateCount} Duplicate(s) Removed
            </span>
            <span
              className={`px-3 py-1 rounded-lg border font-semibold tabular-nums ${
                livePasteStats.invalidEntries.length > 0
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {livePasteStats.invalidEntries.length} Invalid Entry
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {rawEmailsText && (
              <button
                type="button"
                onClick={() => {
                  setRawEmailsText('');
                  setRows([]);
                  setInvalidEntries([]);
                  setDuplicatesRemovedCount(0);
                  setLookupSummary(null);
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Clear List
              </button>
            )}
            <button
              type="button"
              disabled={isLookingUp || livePasteStats.validEmails.length === 0}
              onClick={handleParseAndRetrieve}
              className="px-5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-[#183466] border border-[#B88D18] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {isLookingUp ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#E8CE80]" />
                  <span>Retrieving Recipient Info…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#E8CE80]" />
                  <span>Detect Emails &amp; Retrieve Info</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Invalid entries strip with individual remove */}
        {invalidEntries.length > 0 && (
          <div className="rounded-xl bg-rose-950/30 border border-rose-800/60 p-3.5 space-y-2">
            <p className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {invalidEntries.length} Invalid email token(s) ignored (remove or fix in textarea above):
              </span>
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {invalidEntries.slice(0, 60).map((bad, idx) => (
                <span
                  key={`${bad}-${idx}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-900/50 text-rose-200 font-mono text-[11px]"
                >
                  <span>{bad}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveInvalidEntry(bad)}
                    className="hover:text-white cursor-pointer"
                    aria-label="Dismiss invalid token"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: BULK CERTIFICATE CONFIGURATION */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              Bulk Certificate Configuration
            </h3>
            <p className="text-xs text-slate-400">
              Applied uniformly to every certificate issued in this batch. Defaults preserve the official MFM International Headquarters template.
            </p>
          </div>
          {lookupSummary && (
            <div className="text-[11px] font-mono text-slate-300 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg">
              Matched: <strong className="text-emerald-400">{lookupSummary.found}</strong> &middot; Manual:{' '}
              <strong className="text-amber-300">{missingNameCount}</strong> &middot; Duplicates:{' '}
              <strong className="text-rose-400">{duplicateRowCount}</strong>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Saved Training Programme (Optional)</label>
            <select
              value={selectedTrainingId}
              onChange={(e) => handleSelectTraining(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            >
              <option value="">Custom / Manual Programme Title</option>
              {trainings.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 xl:col-span-2">
            <MfmTopicsMultiSelect
              id="bulk-training-topics-select"
              value={selectedTopics}
              onChange={handleBulkTopicsChange}
              error={topicsError}
              helperText="All selected topics will be applied uniformly to every certificate generated in this batch."
              legacyTitleNotice={
                selectedTopics.length === 0 && trainingTitle.trim() ? trainingTitle.trim() : undefined
              }
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">
              Certificate Category <span className="text-amber-400">*</span>
            </label>
            <select
              value={certificateType}
              onChange={(e) => {
                const nextType = e.target.value as MfmCertificateType;
                setCertificateType(nextType);
                if (rows.length > 0) {
                  setRows((prev) => applyDuplicateCheckLocally(prev, trainingTitle, nextType));
                }
              }}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            >
              <option value="completion">Certificate of Completion</option>
              <option value="attendance">Certificate of Attendance</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Commencement Date *</label>
            <input
              type="date"
              value={commencementDate}
              onChange={(e) => setCommencementDate(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Completion Date *</label>
            <input
              type="date"
              value={completionDate}
              onChange={(e) => setCompletionDate(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Certificate Issue Date *</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Certificate Signatory</label>
            <input
              type="text"
              value={signatory}
              onChange={(e) => setSignatory(e.target.value)}
              placeholder="Head of Department"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Certificate Template / Layout</label>
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            >
              <option value="official_mfm_v1">Official MFM A4 Landscape (Navy &amp; Gold)</option>
              <option value="official_mfm_portrait">Official MFM A4 Portrait (Navy &amp; Gold)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-semibold block">Custom Category Heading (Optional)</label>
            <input
              type="text"
              value={categoryLabel}
              onChange={(e) => setCategoryLabel(e.target.value)}
              placeholder={`Leave blank for ${formatMfmCertificateTypeLabel(certificateType)}`}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-slate-300 font-semibold block">Organisation / Institution Name</label>
            <input
              type="text"
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-white"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-start gap-2.5 cursor-pointer bg-slate-950 border border-slate-800 rounded-xl p-3 w-full">
              <input
                type="checkbox"
                checked={allowReplacement}
                onChange={(e) => setAllowReplacement(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span className="text-[11px] leading-snug text-slate-300">
                <strong className="text-white block">Allow Approved Replacement</strong>
                When unchecked, duplicates for the same recipient &amp; programme are safely skipped.
              </span>
            </label>
          </div>
        </div>

        {/* Output Format Selector (No Duplicate DB Records) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-800 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-300 font-semibold">Output Format:</span>
            {([
              { id: 'pdf', label: 'PDF only' },
              { id: 'docx', label: 'DOCX only' },
              { id: 'both', label: 'Both PDF and DOCX' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOutputFormat(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                  outputFormat === opt.id
                    ? 'bg-[#0F1E3D] border border-[#B88D18] text-[#E8CE80]'
                    : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400">
            Selecting Both produces separate PDF &amp; editable Word files per recipient without creating duplicate database records.
          </span>
        </div>
      </div>

      {/* SECTION 3: BULK GENERATION PREVIEW TABLE */}
      {rows.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <span>Bulk Generation Preview ({rows.length} Recipients)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verify recipient names and Student IDs before generating. Each recipient receives a unique certificate number and QR verification code.
              </p>
            </div>
            <button
              type="button"
              disabled={isGenerating || rows.length === 0 || missingNameCount > 0}
              onClick={handleGenerateAllCertificates}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Batch…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Generate All Certificates ({rows.length})</span>
                </>
              )}
            </button>
          </div>

          {missingNameCount > 0 && (
            <div className="rounded-xl bg-amber-950/30 border border-amber-600/40 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>{missingNameCount}</strong> recipient(s) are missing a full name. Enter their names inline below, upload a matching Excel/CSV sheet, or remove those rows to enable generation.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTableFilter('missing_name')}
                className="text-amber-300 underline font-semibold cursor-pointer"
              >
                Show Missing Names
              </button>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              {[
                { id: 'all', label: `All (${rows.length})` },
                { id: 'ready', label: `Ready (${rows.length - missingNameCount})` },
                { id: 'missing_name', label: `Missing Name (${missingNameCount})` },
                { id: 'duplicates', label: `Duplicates (${duplicateRowCount})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTableFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                    tableFilter === f.id
                      ? 'bg-[#0F1E3D] border border-[#B88D18] text-white'
                      : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search name, email, ID…"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px] border border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase z-10">
                <tr>
                  <th className="p-2.5 w-12">S/N</th>
                  <th className="p-2.5 min-w-[200px]">Recipient Name *</th>
                  <th className="p-2.5 min-w-[210px]">Email Address</th>
                  <th className="p-2.5 min-w-[140px]">Student ID</th>
                  <th className="p-2.5 min-w-[170px]">Status</th>
                  <th className="p-2.5 text-right w-14">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredPreviewRows.map((row, idx) => {
                  const hasValidName = row.studentName.trim().length >= 2;
                  const hasValidEmail = isValidMfmEmail(row.email);
                  return (
                    <tr
                      key={row.id}
                      className={
                        !hasValidName || !hasValidEmail
                          ? 'bg-amber-950/15'
                          : row.existingDuplicate && !allowReplacement
                          ? 'bg-rose-950/15'
                          : 'bg-slate-900 hover:bg-slate-800/40'
                      }
                    >
                      <td className="p-2.5 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.studentName}
                          onChange={(e) =>
                            handleUpdateRow(row.id, { studentName: e.target.value })
                          }
                          placeholder="Enter full name…"
                          className={`w-full rounded-lg bg-slate-950 border px-2.5 py-1.5 text-xs text-white ${
                            hasValidName ? 'border-slate-700' : 'border-amber-500/80'
                          }`}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="email"
                          value={row.email}
                          onChange={(e) =>
                            handleUpdateRow(row.id, { email: e.target.value.trim().toLowerCase() })
                          }
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-200"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.studentId}
                          onChange={(e) => handleUpdateRow(row.id, { studentId: e.target.value })}
                          placeholder="Optional"
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-200"
                        />
                      </td>
                      <td className="p-2.5">
                        {!hasValidEmail ? (
                          <span className="text-rose-400 font-bold text-[11px]">INVALID EMAIL</span>
                        ) : !hasValidName ? (
                          <span className="text-amber-400 font-bold text-[11px]">MISSING NAME</span>
                        ) : row.existingDuplicate ? (
                          <span className="text-amber-300 text-[11px] font-medium block">
                            {allowReplacement ? 'REPLACEMENT' : 'DUPLICATE — WILL SKIP'}
                            {row.existingCertificateNumber && (
                              <span className="block font-mono text-[10px] text-slate-400">
                                {row.existingCertificateNumber}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-emerald-400 font-mono font-bold text-[11px] block">
                            READY
                            <span className="block font-sans font-normal text-[10px] text-slate-500 capitalize">
                              {row.source.replace(/_/g, ' ')}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          title="Remove recipient"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPreviewRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No recipients match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {duplicatesRemovedCount > 0 && (
            <p className="text-[11px] text-slate-500">
              {duplicatesRemovedCount} duplicate email address(es) were automatically removed when loading this list.
            </p>
          )}
        </div>
      )}

      {/* SECTION 4: LIVE BULK GENERATION PROGRESS DASHBOARD */}
      {genProgress && (
        <div className="rounded-2xl bg-slate-900 border border-[#B88D18]/60 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                <span>
                  {isGenerating ? 'Bulk Certificate Generation in Progress…' : 'Bulk Generation Progress & Results'}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Live updates processed in safe batches of {GENERATE_CHUNK_SIZE}. Do not close this tab while processing.
              </p>
            </div>
            <span className="font-mono text-lg font-bold text-amber-300 tabular-nums">
              {genPercent}%
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-[#B88D18] to-emerald-500 transition-all duration-300"
              style={{ width: `${genPercent}%` }}
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <p className="text-[11px] font-mono uppercase text-slate-400">Total Recipients</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">{genProgress.total}</p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-emerald-800/50 p-4">
              <p className="text-[11px] font-mono uppercase text-emerald-400">Successfully Generated</p>
              <p className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums">{genProgress.generated}</p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-sky-800/50 p-4">
              <p className="text-[11px] font-mono uppercase text-sky-400">Pending</p>
              <p className="text-2xl font-bold text-sky-400 mt-1 tabular-nums">
                {Math.max(0, genProgress.total - genProgress.processed)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-rose-800/50 p-4">
              <p className="text-[11px] font-mono uppercase text-rose-400">Failed / Skipped</p>
              <p className="text-2xl font-bold text-rose-400 mt-1 tabular-nums">
                {genProgress.failed + genProgress.skippedDuplicates}
              </p>
            </div>
          </div>

          {skippedDuplicateDetails.length > 0 && (
            <div className="rounded-xl bg-amber-950/20 border border-amber-800/50 p-3.5 text-xs text-amber-200">
              <p className="font-bold mb-1">
                {skippedDuplicateDetails.length} duplicate certificate(s) skipped (already valid for this programme):
              </p>
              <p className="text-[11px] text-amber-300/90 font-mono">
                {skippedDuplicateDetails
                  .slice(0, 8)
                  .map((s) => `${s.studentEmail} (${s.existingCertificateNumber})`)
                  .join(', ')}
                {skippedDuplicateDetails.length > 8 ? ` +${skippedDuplicateDetails.length - 8} more` : ''}
              </p>
            </div>
          )}

          {genProgress.errors.length > 0 && (
            <div className="rounded-xl bg-rose-950/20 border border-rose-800/50 p-3.5 text-xs text-rose-200 space-y-1">
              <p className="font-bold">Generation Errors ({genProgress.errors.length}):</p>
              {genProgress.errors.slice(0, 10).map((err, idx) => (
                <p key={idx} className="text-[11px] font-mono">
                  {err.studentEmail}: {err.error}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: BULK EMAIL DELIVERY & DOWNLOAD CENTER */}
      {generatedCerts.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-emerald-700/50 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-400" />
                <span>Send &amp; Download Generated Batch ({generatedCerts.length} Certificates)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Each recipient email receives only their own individual PDF certificate attachment with QR verification link.
              </p>
              {!resendConfigured && (
                <p className="text-[11px] text-amber-300 mt-1 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>RESEND_API_KEY is not configured. Email attempts will be recorded as failed until configured.</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                disabled={isSendingEmails || isGenerating}
                onClick={() => runChunkedEmailDelivery(generatedCerts, false)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {isSendingEmails ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending Emails…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send All Certificates by Email</span>
                  </>
                )}
              </button>

              {failedGeneratedCerts.length > 0 && (
                <button
                  type="button"
                  disabled={isSendingEmails}
                  onClick={() => runChunkedEmailDelivery(failedGeneratedCerts, true)}
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Failed Emails ({failedGeneratedCerts.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Email Progress Bar */}
          {emailProgress && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Email Delivery Progress: {emailProgress.attempted}/{emailProgress.total} ({emailPercent}%)
                </span>
                <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
                  <span className="text-emerald-400">Sent: {emailProgress.sent}</span>
                  <span className="text-rose-400">Failed: {emailProgress.failed}</span>
                </div>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${emailPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Bulk Download Options */}
          <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={Boolean(zipProgress)}
              onClick={() => handleDownloadBatchZip('pdf')}
              className={`px-4 py-2 rounded-xl disabled:opacity-50 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                outputFormat === 'pdf'
                  ? 'bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D]'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {zipProgress?.mode === 'pdf'
                  ? `Building PDF ZIP (${zipProgress.done}/${zipProgress.total})…`
                  : 'Download All as PDF (ZIP)'}
              </span>
            </button>

            <button
              type="button"
              disabled={Boolean(zipProgress)}
              onClick={() => handleDownloadBatchZip('docx')}
              className={`px-4 py-2 rounded-xl disabled:opacity-50 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                outputFormat === 'docx'
                  ? 'bg-sky-600 hover:bg-sky-500 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-sky-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {zipProgress?.mode === 'docx'
                  ? `Building DOCX ZIP (${zipProgress.done}/${zipProgress.total})…`
                  : 'Download All as DOCX (ZIP)'}
              </span>
            </button>

            <button
              type="button"
              disabled={Boolean(zipProgress)}
              onClick={() => handleDownloadBatchZip('both')}
              className={`px-4 py-2 rounded-xl disabled:opacity-50 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                outputFormat === 'both'
                  ? 'bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D]'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {zipProgress?.mode === 'both'
                  ? `Building Combined ZIP (${zipProgress.done}/${zipProgress.total})…`
                  : 'Download PDFs and DOCX Files (ZIP)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportMfmCertificatesToExcel(
                  generatedCerts,
                  `MFM_Batch_Register_${new Date().toISOString().slice(0, 10)}.xlsx`
                );
                if (activeBatch?.id) trackMfmBatchDownloadAdmin(activeBatch.id, 'xlsx_register');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Download Certificate Register (Excel)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportMfmCertificatesToCsvDownload(
                  generatedCerts,
                  `MFM_Batch_Register_${new Date().toISOString().slice(0, 10)}.csv`
                );
                if (activeBatch?.id) trackMfmBatchDownloadAdmin(activeBatch.id, 'csv_register');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              <span>Register (CSV)</span>
            </button>

            <button
              type="button"
              disabled={!syntheticEmailLogs.some((l) => l.status === 'sent')}
              onClick={() => exportMfmDeliveryReportCsv(syntheticEmailLogs, 'sent')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-emerald-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Successful Delivery Report (CSV)</span>
            </button>

            <button
              type="button"
              disabled={!syntheticEmailLogs.some((l) => l.status === 'failed')}
              onClick={() => exportMfmDeliveryReportExcel(syntheticEmailLogs, 'failed')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-rose-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Failed Delivery Report (Excel)</span>
            </button>
          </div>

          {/* Generated Certificates Individual Quick Access Table */}
          <div className="overflow-x-auto max-h-[340px] border border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase">
                <tr>
                  <th className="p-2.5">Certificate ID</th>
                  <th className="p-2.5">Recipient</th>
                  <th className="p-2.5">Student ID</th>
                  <th className="p-2.5">Email Status</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {generatedCerts.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-800/40">
                    <td className="p-2.5 font-mono text-amber-300 font-bold tabular-nums whitespace-nowrap">
                      {cert.certificateNumber}
                    </td>
                    <td className="p-2.5">
                      <p className="font-semibold text-white">{cert.studentName}</p>
                      <p className="text-[11px] font-mono text-slate-400">{cert.studentEmail}</p>
                    </td>
                    <td className="p-2.5 font-mono text-slate-300">{cert.studentId || '—'}</td>
                    <td className="p-2.5 font-mono font-bold uppercase text-[11px]">
                      {cert.emailStatus === 'sent' ? (
                        <span className="text-emerald-400">SENT</span>
                      ) : cert.emailStatus === 'failed' ? (
                        <span className="text-rose-400">FAILED</span>
                      ) : (
                        <span className="text-slate-400">NOT SENT</span>
                      )}
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewCertificate(cert)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          title="Preview Certificate"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSingleMfmCertificatePdf(cert, window.location.origin)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-[#B88D18] hover:text-[#0F1E3D] text-amber-300 cursor-pointer"
                          title="Download Individual PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSingleMfmCertificateDocx(cert, window.location.origin)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 hover:text-white text-sky-300 cursor-pointer"
                          title="Download Individual DOCX"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
