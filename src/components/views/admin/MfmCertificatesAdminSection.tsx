import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  Loader2,
  Mail,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  MfmBulkGenerationBatch,
  MfmBulkImportPreviewRow,
  MfmCertificateAuditLog,
  MfmCertificateEmailLog,
  MfmCertificateRecord,
  MfmCertificateType,
  MfmDashboardOverview,
  MfmParticipantRecord,
  MfmTrainingProgramme,
} from '../../../types';
import {
  MFM_OFFICIAL_BRANDING,
  buildMfmVerificationUrl,
  formatDisplayDateLong,
  formatMfmCertificateTypeLabel,
  formatMfmTrainingTopics,
  parseMfmTrainingTopics,
  revalidateBulkPreviewRow,
} from '../../../lib/mfmCertificateHelpers';
import {
  bulkDeleteMfmCertificatesAdmin,
  bulkGenerateMfmCertificatesAdmin,
  checkMfmBackendHealth,
  deleteMfmCertificateAdmin,
  downloadBulkMfmCertificatesCombinedZip,
  downloadBulkMfmCertificatesDocxZip,
  downloadBulkMfmCertificatesZip,
  downloadSampleBulkSpreadsheet,
  downloadSingleMfmCertificateDocx,
  downloadSingleMfmCertificatePdf,
  exportMfmCertificatesToCsvDownload,
  exportMfmCertificatesToExcel,
  exportMfmDeliveryReportCsv,
  exportMfmDeliveryReportExcel,
  printMfmCertificatePdf,
  fetchMfmAuditLogsAdmin,
  fetchMfmBatchesAdmin,
  fetchMfmCertificatesList,
  fetchMfmEmailLogsAdmin,
  fetchMfmOverview,
  fetchMfmTrainingsAdmin,
  generateMfmCertificateAdmin,
  type MfmBackendHealth,
  parseSpreadsheetFileToPreview,
  reissueMfmCertificateAdmin,
  retryMfmCertificateEmailAdmin,
  revokeMfmCertificateAdmin,
  saveMfmBatchAdmin,
  saveMfmTrainingAdmin,
  sendBulkMfmCertificateEmailsAdmin,
  sendMfmCertificateEmailAdmin,
  trackMfmBatchDownloadAdmin,
} from '../../../lib/mfmCertificatesDb';
import { MfmCertificatePreview } from '../../mfm/MfmCertificatePreview';
import { MfmTopicsMultiSelect } from '../../mfm/MfmTopicsMultiSelect';
import { CenteredViewportModal } from '../../common/CenteredViewportModal';
import {
  MfmBulkEmailGeneratorPanel,
  type MfmPreloadedParticipantsPayload,
} from './MfmBulkEmailGeneratorPanel';
import { MfmParticipantsImportPanel } from './MfmParticipantsImportPanel';

type SubTab =
  | 'overview'
  | 'certificates'
  | 'generate'
  | 'import_participants'
  | 'bulk_email'
  | 'bulk'
  | 'trainings'
  | 'emails'
  | 'reports'
  | 'audit';

interface MfmCertificatesAdminSectionProps {
  isDarkMode?: boolean;
  userEmail?: string | null;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const MfmCertificatesAdminSection: React.FC<MfmCertificatesAdminSectionProps> = ({
  userEmail,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [backendHealth, setBackendHealth] = useState<MfmBackendHealth | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);

  const [overview, setOverview] = useState<MfmDashboardOverview | null>(null);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [certificates, setCertificates] = useState<MfmCertificateRecord[]>([]);
  const [trainings, setTrainings] = useState<MfmTrainingProgramme[]>([]);
  const [emailLogs, setEmailLogs] = useState<MfmCertificateEmailLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<MfmCertificateAuditLog[]>([]);
  const [batches, setBatches] = useState<MfmBulkGenerationBatch[]>([]);
  const [preloadedBulkPayload, setPreloadedBulkPayload] =
    useState<MfmPreloadedParticipantsPayload | null>(null);

  // Certificate filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProgramme, setFilterProgramme] = useState('all');
  const [filterType, setFilterType] = useState<'all' | MfmCertificateType>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'valid' | 'revoked' | 'superseded'>('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [selectedCertIds, setSelectedCertIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyCertId, setBusyCertId] = useState<string | null>(null);

  // Preview / Revoke / Reissue / Delete Modals
  const [previewCert, setPreviewCert] = useState<MfmCertificateRecord | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<MfmCertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MfmCertificateRecord | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteReason, setBulkDeleteReason] = useState('');
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [reissueTarget, setReissueTarget] = useState<MfmCertificateRecord | null>(null);
  const [reissueForm, setReissueForm] = useState({
    studentName: '',
    studentEmail: '',
    trainingId: '',
    trainingTitle: '',
    trainingTopics: [] as string[],
    certificateType: 'completion' as MfmCertificateType,
    commencementDate: todayIso(),
    completionDate: todayIso(),
    issueDate: todayIso(),
    remarks: '',
    reason: '',
    sendEmail: false,
  });
  const [reissueTopicsError, setReissueTopicsError] = useState('');

  // Single Generate Form
  const [singleForm, setSingleForm] = useState({
    studentName: '',
    studentEmail: '',
    trainingId: '',
    trainingTitle: '',
    trainingTopics: [] as string[],
    certificateType: '' as '' | MfmCertificateType,
    template: 'official_mfm_v1',
    commencementDate: todayIso(),
    completionDate: todayIso(),
    issueDate: todayIso(),
    remarks: '',
    sendEmail: true,
  });
  const [singleTopicsError, setSingleTopicsError] = useState('');
  const [isGeneratingSingle, setIsGeneratingSingle] = useState(false);
  const [lastGeneratedSingleCert, setLastGeneratedSingleCert] =
    useState<MfmCertificateRecord | null>(null);

  // Bulk Upload State
  const [bulkDefaultTrainingId, setBulkDefaultTrainingId] = useState('');
  const [bulkDefaultType, setBulkDefaultType] = useState<MfmCertificateType>('completion');
  const [bulkTemplate, setBulkTemplate] = useState('official_mfm_v1');
  const [bulkOutputFormat, setBulkOutputFormat] = useState<'pdf' | 'docx' | 'both'>('both');
  const [bulkRows, setBulkRows] = useState<MfmBulkImportPreviewRow[]>([]);
  const [bulkSendEmails, setBulkSendEmails] = useState(false);
  const [isParsingBulk, setIsParsingBulk] = useState(false);
  const [isRunningBulk, setIsRunningBulk] = useState(false);
  const [bulkSheetProgress, setBulkSheetProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkZipProgress, setBulkZipProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [bulkOutcome, setBulkOutcome] = useState<{
    generated: MfmCertificateRecord[];
    skippedDuplicates?: Array<{
      index: number;
      studentName: string;
      studentEmail: string;
      existingCertificateNumber: string;
    }>;
    failedRows: Array<{ index: number; studentName: string; studentEmail: string; error: string }>;
    emailFailures: Array<{ certificateNumber: string; email: string; error: string }>;
  } | null>(null);

  // Training Form State
  const [editingTraining, setEditingTraining] = useState<MfmTrainingProgramme | null>(null);
  const [trainingForm, setTrainingForm] = useState({
    title: '',
    description: '',
    defaultCertificateType: 'completion' as MfmCertificateType,
    commencementDate: todayIso(),
    completionDate: todayIso(),
    defaultIssueDate: todayIso(),
    facilitator: '',
    venue: MFM_OFFICIAL_BRANDING.address,
    remarks: '',
    status: 'active' as 'active' | 'archived',
  });
  const [isSavingTraining, setIsSavingTraining] = useState(false);

  // Email log filters
  const [emailStatusFilter, setEmailStatusFilter] = useState<'all' | 'sent' | 'failed' | 'pending'>('all');
  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);

  const loadedTabsRef = React.useRef<{
    certificates: boolean;
    emails: boolean;
    audit: boolean;
    batches: boolean;
  }>({ certificates: false, emails: false, audit: false, batches: false });

  const loadTabDataset = async (target: SubTab, force: boolean = false) => {
    try {
      const needsCerts =
        target === 'certificates' || target === 'reports' || target === 'bulk' || target === 'emails';
      const needsEmails = target === 'emails' || target === 'reports';
      const needsAudit = target === 'audit';
      const needsBatches = target === 'bulk_email' || target === 'bulk' || target === 'reports';

      const tasks: Array<Promise<any>> = [];
      if (needsCerts && (force || !loadedTabsRef.current.certificates)) {
        tasks.push(
          fetchMfmCertificatesList().then((list) => {
            setCertificates(list);
            loadedTabsRef.current.certificates = true;
          })
        );
      }
      if (needsEmails && (force || !loadedTabsRef.current.emails)) {
        tasks.push(
          fetchMfmEmailLogsAdmin().then((res) => {
            setEmailLogs(res.emails);
            loadedTabsRef.current.emails = true;
          })
        );
      }
      if (needsAudit && (force || !loadedTabsRef.current.audit)) {
        tasks.push(
          fetchMfmAuditLogsAdmin().then((logs) => {
            setAuditLogs(logs);
            loadedTabsRef.current.audit = true;
          })
        );
      }
      if (needsBatches && (force || !loadedTabsRef.current.batches)) {
        tasks.push(
          fetchMfmBatchesAdmin().then((list) => {
            setBatches(list);
            loadedTabsRef.current.batches = true;
          })
        );
      }
      if (tasks.length > 0) {
        await Promise.allSettled(tasks);
      }
    } catch {
      // Handled per-request on manual refresh
    }
  };

  const loadAllData = async (isManualRefresh: boolean = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
      setNotice(null);
    } else {
      setLoading(true);
    }
    try {
      const shouldLoadCerts = isManualRefresh || loadedTabsRef.current.certificates || subTab === 'certificates' || subTab === 'reports';
      const shouldLoadEmails = isManualRefresh || loadedTabsRef.current.emails || subTab === 'emails' || subTab === 'reports';
      const shouldLoadAudit = isManualRefresh || loadedTabsRef.current.audit || subTab === 'audit';
      const shouldLoadBatches = isManualRefresh || loadedTabsRef.current.batches || subTab === 'bulk_email' || subTab === 'bulk' || subTab === 'reports';

      const [healthRes, ovRes, trnsRes, certsRes, emsRes, audsRes, batchRes] = await Promise.allSettled([
        checkMfmBackendHealth({ forceFresh: isManualRefresh }),
        fetchMfmOverview({ forceFresh: isManualRefresh }),
        fetchMfmTrainingsAdmin({ forceFresh: isManualRefresh }),
        shouldLoadCerts ? fetchMfmCertificatesList() : Promise.resolve(null),
        shouldLoadEmails ? fetchMfmEmailLogsAdmin() : Promise.resolve(null),
        shouldLoadAudit ? fetchMfmAuditLogsAdmin() : Promise.resolve(null),
        shouldLoadBatches ? fetchMfmBatchesAdmin({ forceFresh: isManualRefresh }) : Promise.resolve(null),
      ]);

      const health = healthRes.status === 'fulfilled' ? healthRes.value : null;
      if (health) setBackendHealth(health);

      const errors: string[] = [];
      if (ovRes.status === 'fulfilled') {
        setOverview(ovRes.value.overview);
        setResendConfigured(ovRes.value.resendConfigured);
      } else {
        errors.push(ovRes.reason?.message || 'Failed to load overview metrics.');
      }

      if (trnsRes.status === 'fulfilled') {
        setTrainings(trnsRes.value);
      } else {
        errors.push(trnsRes.reason?.message || 'Failed to load trainings.');
      }

      if (certsRes.status === 'fulfilled' && certsRes.value !== null) {
        setCertificates(certsRes.value);
        loadedTabsRef.current.certificates = true;
      } else if (certsRes.status === 'rejected') {
        errors.push(certsRes.reason?.message || 'Failed to load certificates.');
      }

      if (emsRes.status === 'fulfilled' && emsRes.value !== null) {
        setEmailLogs(emsRes.value.emails);
        loadedTabsRef.current.emails = true;
      } else if (emsRes.status === 'rejected') {
        errors.push(emsRes.reason?.message || 'Failed to load email logs.');
      }

      if (audsRes.status === 'fulfilled' && audsRes.value !== null) {
        setAuditLogs(audsRes.value);
        loadedTabsRef.current.audit = true;
      }

      if (batchRes.status === 'fulfilled' && batchRes.value !== null) {
        setBatches(batchRes.value);
        loadedTabsRef.current.batches = true;
      }

      // Trigger child participant registry refresh too without reloading the page
      if (isManualRefresh) {
        setRefreshSignal((prev) => prev + 1);
      }

      if (errors.length > 0) {
        setNotice({ type: 'error', text: errors[0] });
      } else if (isManualRefresh) {
        if (health && !health.ok) {
          setNotice({
            type: 'warning',
            text: health.message || 'Certificate data reloaded, but backend health reported a warning.',
          });
        } else {
          setNotice({
            type: 'success',
            text: 'Certificate dashboard, statistics, and participant registry refreshed.',
          });
        }
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to refresh certificate workspace.' });
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadAllData(false);
  }, []);

  useEffect(() => {
    if (!loading) {
      void loadTabDataset(subTab, false);
    }
  }, [subTab, loading]);

  const filteredCertificates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return certificates.filter((c) => {
      if (q) {
        const hay = `${c.studentName} ${c.certificateNumber} ${c.trainingTitle} ${c.studentEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterProgramme !== 'all' && c.trainingTitle !== filterProgramme) return false;
      if (filterType !== 'all' && c.certificateType !== filterType) return false;
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (filterDateFrom && c.issueDate < filterDateFrom) return false;
      if (filterDateTo && c.issueDate > filterDateTo) return false;
      return true;
    });
  }, [certificates, searchQuery, filterProgramme, filterType, filterStatus, filterDateFrom, filterDateTo]);

  const uniqueProgrammes = useMemo(() => {
    const set = new Set<string>();
    for (const t of trainings) if (t.title) set.add(t.title);
    for (const c of certificates) if (c.trainingTitle) set.add(c.trainingTitle);
    return Array.from(set).sort();
  }, [trainings, certificates]);

  const filteredEmails = useMemo(() => {
    if (emailStatusFilter === 'all') return emailLogs;
    return emailLogs.filter((e) => e.status === emailStatusFilter);
  }, [emailLogs, emailStatusFilter]);

  const handleSelectTrainingForSingle = (trainingId: string) => {
    const found = trainings.find((t) => t.id === trainingId);
    if (!found) {
      setSingleForm((prev) => ({ ...prev, trainingId: '' }));
      return;
    }
    const parsedTopics = parseMfmTrainingTopics(found.title);
    setSingleTopicsError('');
    setSingleForm((prev) => ({
      ...prev,
      trainingId: found.id,
      trainingTitle: parsedTopics.length > 0 ? formatMfmTrainingTopics(parsedTopics) : found.title,
      trainingTopics: parsedTopics,
      certificateType: found.defaultCertificateType,
      commencementDate: found.commencementDate,
      completionDate: found.completionDate,
      issueDate: found.defaultIssueDate,
      remarks: prev.remarks || found.remarks || '',
    }));
  };

  const handleGenerateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.certificateType) {
      setNotice({
        type: 'error',
        text: 'Please select Certificate of Attendance or Certificate of Completion before generating.',
      });
      return;
    }
    const resolvedTopics =
      singleForm.trainingTopics.length > 0
        ? singleForm.trainingTopics
        : parseMfmTrainingTopics(singleForm.trainingTitle);
    const resolvedTitle =
      resolvedTopics.length > 0
        ? formatMfmTrainingTopics(resolvedTopics)
        : singleForm.trainingTitle.trim();
    if (resolvedTitle.length < 3) {
      setSingleTopicsError('Please select at least one Training Programme / Topic Covered.');
      setNotice({
        type: 'error',
        text: 'Please select at least one topic under Training Programme / Topics Covered before generating.',
      });
      return;
    }
    setSingleTopicsError('');
    setIsGeneratingSingle(true);
    setNotice(null);
    try {
      const res = await generateMfmCertificateAdmin({
        studentName: singleForm.studentName,
        studentEmail: singleForm.studentEmail,
        trainingId: singleForm.trainingId || null,
        trainingTitle: resolvedTitle,
        trainingTopics: resolvedTopics,
        certificateType: singleForm.certificateType,
        template: singleForm.template,
        commencementDate: singleForm.commencementDate,
        completionDate: singleForm.completionDate,
        issueDate: singleForm.issueDate,
        remarks: singleForm.remarks,
        sendEmail: singleForm.sendEmail,
      });

      const emailMsg = singleForm.sendEmail
        ? res.emailResult?.sent
          ? ' Email with attached PDF delivered to student.'
          : ` Certificate saved, but email dispatch reported: ${res.emailResult?.error || 'Check email logs.'}`
        : '';

      setNotice({
        type: res.emailResult && !res.emailResult.sent ? 'error' : 'success',
        text: `Generated certificate ${res.certificate.certificateNumber} for ${res.certificate.studentName}.${emailMsg}`,
      });
      setLastGeneratedSingleCert(res.certificate);
      setPreviewCert(res.certificate);
      setSingleForm((prev) => ({
        ...prev,
        studentName: '',
        studentEmail: '',
        remarks: '',
      }));
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Certificate generation failed.' });
    } finally {
      setIsGeneratingSingle(false);
    }
  };

  const handleCopyVerifyLink = async (cert: MfmCertificateRecord) => {
    const url = buildMfmVerificationUrl(window.location.origin, cert.verificationToken);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(cert.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  const handleSendSingleEmail = async (cert: MfmCertificateRecord) => {
    setBusyCertId(cert.id);
    setNotice(null);
    try {
      await sendMfmCertificateEmailAdmin(cert.id);
      setNotice({
        type: 'success',
        text: `Certificate PDF emailed to ${cert.studentEmail}.`,
      });
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to send certificate email.' });
      await loadAllData();
    } finally {
      setBusyCertId(null);
    }
  };

  const handleBulkActionEmail = async () => {
    const ids: string[] = Array.from(selectedCertIds) as string[];
    if (ids.length === 0) return;
    setNotice(null);
    try {
      const res = await sendBulkMfmCertificateEmailsAdmin(ids);
      setNotice({
        type: res.failedCount > 0 ? 'error' : 'success',
        text: `Bulk email complete: ${res.sentCount} delivered, ${res.failedCount} failed.`,
      });
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Bulk email dispatch failed.' });
    }
  };

  const handleBulkZipSelected = async (format: 'pdf' | 'docx' | 'both' = 'pdf') => {
    const selected = certificates.filter((c) => selectedCertIds.has(c.id));
    if (selected.length === 0) return;
    const label = format === 'docx' ? 'DOCX' : format === 'both' ? 'PDF + DOCX' : 'PDF';
    setBulkZipProgress({ done: 0, total: selected.length, label });
    try {
      const onProg = (done: number, total: number) => setBulkZipProgress({ done, total, label });
      if (format === 'docx') {
        await downloadBulkMfmCertificatesDocxZip(selected, window.location.origin, onProg);
      } else if (format === 'both') {
        await downloadBulkMfmCertificatesCombinedZip(selected, window.location.origin, onProg);
      } else {
        await downloadBulkMfmCertificatesZip(selected, window.location.origin, onProg);
      }
    } finally {
      setBulkZipProgress(null);
    }
  };

  const handleRevokeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setBusyCertId(revokeTarget.id);
    try {
      await revokeMfmCertificateAdmin(revokeTarget.id, revokeReason);
      setNotice({
        type: 'success',
        text: `Certificate ${revokeTarget.certificateNumber} has been revoked and logged.`,
      });
      setRevokeTarget(null);
      setRevokeReason('');
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Revocation failed.' });
    } finally {
      setBusyCertId(null);
    }
  };

  const handleDeleteConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setBusyCertId(deleteTarget.id);
    setNotice(null);
    try {
      const deleted = await deleteMfmCertificateAdmin(deleteTarget.id, deleteReason);
      setNotice({
        type: 'success',
        text: `Certificate ${deleted.certificateNumber || deleteTarget.certificateNumber} (${deleteTarget.studentName}) has been permanently deleted.`,
      });
      setSelectedCertIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      if (previewCert?.id === deleteTarget.id) setPreviewCert(null);
      setDeleteTarget(null);
      setDeleteReason('');
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to delete certificate.' });
    } finally {
      setBusyCertId(null);
    }
  };

  const handleBulkDeleteConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids: string[] = Array.from(selectedCertIds) as string[];
    if (ids.length === 0) return;
    setIsBulkDeleting(true);
    setNotice(null);
    try {
      const res = await bulkDeleteMfmCertificatesAdmin(ids, bulkDeleteReason);
      setNotice({
        type: 'success',
        text: `Deleted ${res.deletedCount} certificate(s) permanently.`,
      });
      setSelectedCertIds(new Set());
      setBulkDeleteOpen(false);
      setBulkDeleteReason('');
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Bulk delete failed.' });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const openReissueModal = (cert: MfmCertificateRecord) => {
    const parsedTopics = parseMfmTrainingTopics(cert.trainingTitle, cert.trainingTopics);
    setReissueTarget(cert);
    setReissueTopicsError('');
    setReissueForm({
      studentName: cert.studentName,
      studentEmail: cert.studentEmail,
      trainingId: cert.trainingId || '',
      trainingTitle: parsedTopics.length > 0 ? formatMfmTrainingTopics(parsedTopics) : cert.trainingTitle,
      trainingTopics: parsedTopics,
      certificateType: cert.certificateType,
      commencementDate: cert.commencementDate,
      completionDate: cert.completionDate,
      issueDate: todayIso(),
      remarks: cert.remarks || '',
      reason: '',
      sendEmail: false,
    });
  };

  const handleReissueConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reissueTarget) return;
    const resolvedTopics =
      reissueForm.trainingTopics.length > 0
        ? reissueForm.trainingTopics
        : parseMfmTrainingTopics(reissueForm.trainingTitle);
    const resolvedTitle =
      resolvedTopics.length > 0
        ? formatMfmTrainingTopics(resolvedTopics)
        : reissueForm.trainingTitle.trim();
    if (resolvedTitle.length < 3) {
      setReissueTopicsError('Please select at least one Training Programme / Topic Covered.');
      return;
    }
    setReissueTopicsError('');
    setBusyCertId(reissueTarget.id);
    try {
      const res = await reissueMfmCertificateAdmin(reissueTarget.id, {
        ...reissueForm,
        trainingTitle: resolvedTitle,
        trainingTopics: resolvedTopics,
        trainingId: reissueForm.trainingId || null,
      });
      setNotice({
        type: 'success',
        text: `Reissued corrected Certificate ${res.certificate.certificateNumber} (v${res.certificate.version}). Previous record ${reissueTarget.certificateNumber} marked superseded.`,
      });
      setReissueTarget(null);
      setPreviewCert(res.certificate);
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Reissue failed.' });
    } finally {
      setBusyCertId(null);
    }
  };

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingBulk(true);
    setBulkOutcome(null);
    setNotice(null);
    try {
      const trn = trainings.find((t) => t.id === bulkDefaultTrainingId);
      const preview = await parseSpreadsheetFileToPreview(file, {
        existingCertificates: certificates,
        defaults: {
          trainingTitle: trn?.title,
          certificateType: bulkDefaultType,
          commencementDate: trn?.commencementDate,
          completionDate: trn?.completionDate,
          issueDate: trn?.defaultIssueDate,
        },
      });
      setBulkRows(preview);
      if (preview.length === 0) {
        setNotice({ type: 'error', text: 'No participant data rows found in uploaded file.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Could not parse uploaded spreadsheet.' });
    } finally {
      setIsParsingBulk(false);
      e.target.value = '';
    }
  };

  const updateBulkRowField = (
    rowIdx: number,
    patch: Partial<MfmBulkImportPreviewRow>
  ) => {
    const existingKeys = new Set<string>(
      certificates
        .filter((c) => c.status === 'valid')
        .map(
          (c) =>
            `${c.studentEmail.trim().toLowerCase()}|${c.trainingTitle.trim().toLowerCase()}|${c.certificateType}`
        )
    );
    setBulkRows((prev) => {
      const next = prev.map((r, i) => (i === rowIdx ? { ...r, ...patch } : r));
      const seen = new Set<string>();
      return next.map((r) => {
        const revalidated = revalidateBulkPreviewRow(r, { seenInFile: seen, existingKeys });
        if (revalidated.studentEmail && revalidated.trainingTitle && revalidated.certificateType) {
          seen.add(
            `${revalidated.studentEmail.toLowerCase()}|${revalidated.trainingTitle.toLowerCase()}|${revalidated.certificateType}`
          );
        }
        return revalidated;
      });
    });
  };

  const handleRunBulkGenerate = async () => {
    const validRows = bulkRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setNotice({ type: 'error', text: 'Fix validation errors before generating certificates.' });
      return;
    }
    setIsRunningBulk(true);
    setBulkSheetProgress({ done: 0, total: validRows.length });
    setNotice(null);

    const chunkSize = 25;
    const allGenerated: MfmCertificateRecord[] = [];
    const allSkipped: Array<{
      index: number;
      studentName: string;
      studentEmail: string;
      existingCertificateNumber: string;
    }> = [];
    const allFailed: Array<{ index: number; studentName: string; studentEmail: string; error: string }> = [];
    const allEmailFailures: Array<{ certificateNumber: string; email: string; error: string }> = [];

    let batchRecord: MfmBulkGenerationBatch | null = null;
    try {
      batchRecord = await saveMfmBatchAdmin({
        source: 'spreadsheet',
        trainingId: bulkDefaultTrainingId || null,
        trainingTitle: validRows[0]?.trainingTitle || 'Spreadsheet Bulk Batch',
        certificateType: bulkDefaultType,
        totalRecipients: validRows.length,
        generatedCount: 0,
        skippedDuplicateCount: 0,
        failedCount: 0,
        emailsSentCount: 0,
        emailsFailedCount: 0,
        certificateIds: [],
      }).catch(() => null);

      for (let i = 0; i < validRows.length; i += chunkSize) {
        const chunk = validRows.slice(i, i + chunkSize);
        const outcome = await bulkGenerateMfmCertificatesAdmin({
          rows: chunk.map((r) => ({
            studentName: r.studentName,
            studentEmail: r.studentEmail,
            studentId: r.studentId || '',
            trainingId: bulkDefaultTrainingId || null,
            trainingTitle: r.trainingTitle,
            certificateType: r.certificateType,
            template: bulkTemplate,
            commencementDate: r.commencementDate,
            completionDate: r.completionDate,
            issueDate: r.issueDate,
            remarks: r.remarks,
          })),
          trainingId: bulkDefaultTrainingId || null,
          batchId: batchRecord?.id || null,
          template: bulkTemplate,
          sendEmails: bulkSendEmails,
        });
        allGenerated.push(...outcome.generated);
        allSkipped.push(...(outcome.skippedDuplicates || []));
        allFailed.push(...outcome.failedRows);
        allEmailFailures.push(...outcome.emailFailures);
        setBulkSheetProgress({
          done: Math.min(validRows.length, i + chunk.length),
          total: validRows.length,
        });
      }

      if (batchRecord) {
        await saveMfmBatchAdmin({
          id: batchRecord.id,
          totalRecipients: validRows.length,
          generatedCount: allGenerated.length,
          skippedDuplicateCount: allSkipped.length,
          failedCount: allFailed.length,
          emailsSentCount: bulkSendEmails
            ? allGenerated.filter((c) => c.emailStatus === 'sent').length
            : 0,
          emailsFailedCount: allEmailFailures.length,
          certificateIds: allGenerated.map((c) => c.id),
        }).catch(() => null);
      }

      setBulkOutcome({
        generated: allGenerated,
        skippedDuplicates: allSkipped,
        failedRows: allFailed,
        emailFailures: allEmailFailures,
      });
      setNotice({
        type: allFailed.length > 0 || allEmailFailures.length > 0 ? 'error' : 'success',
        text: `Generated ${allGenerated.length} certificates. ${allSkipped.length} duplicate(s) skipped, ${allFailed.length} row errors, ${allEmailFailures.length} email errors.`,
      });
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Bulk generation failed.' });
    } finally {
      setIsRunningBulk(false);
      setBulkSheetProgress(null);
    }
  };

  const handleSaveTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingTraining(true);
    setNotice(null);
    try {
      await saveMfmTrainingAdmin(trainingForm, editingTraining?.id);
      setNotice({
        type: 'success',
        text: editingTraining ? 'Training programme updated.' : 'Training programme created.',
      });
      setEditingTraining(null);
      setTrainingForm({
        title: '',
        description: '',
        defaultCertificateType: 'completion',
        commencementDate: todayIso(),
        completionDate: todayIso(),
        defaultIssueDate: todayIso(),
        facilitator: '',
        venue: MFM_OFFICIAL_BRANDING.address,
        remarks: '',
        status: 'active',
      });
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Could not save training programme.' });
    } finally {
      setIsSavingTraining(false);
    }
  };

  const handleRetryEmail = async (emailId: string) => {
    setRetryingEmailId(emailId);
    try {
      await retryMfmCertificateEmailAdmin(emailId);
      setNotice({ type: 'success', text: 'Email delivery retried and delivered.' });
      await loadAllData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Retry delivery failed.' });
      await loadAllData();
    } finally {
      setRetryingEmailId(null);
    }
  };

  const subTabs: Array<{ id: SubTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'certificates', label: 'Certificates', icon: Award },
    { id: 'generate', label: 'Generate Single', icon: Plus },
    { id: 'import_participants', label: 'Import Participants', icon: Upload },
    { id: 'bulk_email', label: 'Bulk Generate', icon: Layers },
    { id: 'bulk', label: 'Bulk Excel / CSV', icon: FileSpreadsheet },
    { id: 'trainings', label: 'Trainings', icon: BookOpen },
    { id: 'emails', label: 'Email Delivery', icon: Mail },
    { id: 'reports', label: 'Reports & Export', icon: FileText },
    { id: 'audit', label: 'Audit Trail', icon: History },
  ];

  return (
    <div className="space-y-6 text-left">
      {/* Institutional Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-amber-400 font-bold">
            {MFM_OFFICIAL_BRANDING.institution} &middot; {MFM_OFFICIAL_BRANDING.headquarters}
          </p>
          <h2 className="text-xl font-display font-bold text-white mt-1">
            MFM Digital Innovation Department &mdash; Certificate Suite
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {MFM_OFFICIAL_BRANDING.address} &middot; Signed in as {userEmail || 'Administrator'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/certificates"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl border border-slate-700 hover:border-amber-500/60 bg-slate-900 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>Public Verification Portal</span>
          </a>
          <button
            type="button"
            onClick={() => void loadAllData(true)}
            disabled={loading || isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${(loading || isRefreshing) ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Backend Health Warning Banner (Outdated Deployment / Degraded / Unreachable) */}
      {backendHealth && !backendHealth.ok && !loading && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            backendHealth.status === 'outdated_deployment'
              ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
          }`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              backendHealth.status === 'outdated_deployment' ? 'text-amber-400' : 'text-rose-400'
            }`}
          />
          <span>{backendHealth.message}</span>
        </div>
      )}

      {/* Resend Status Notice if Missing */}
      {!resendConfigured && !loading && (
        <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Live email delivery requires <code className="font-mono">RESEND_API_KEY</code> in server/Worker secrets. PDF generation, QR verification, and spreadsheet workflows remain fully active.
          </span>
        </div>
      )}

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-600/50 text-emerald-200'
              : notice.type === 'warning'
                ? 'bg-amber-950/40 border-amber-600/50 text-amber-200'
                : 'bg-rose-950/40 border-rose-600/50 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-800">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2.5 rounded-t-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F1E3D] text-[#E8CE80] border border-b-0 border-[#B88D18]/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Total Generated', value: overview?.totalGenerated ?? certificates.length, tone: 'text-white' },
          { label: 'Active & Valid', value: overview?.totalValid ?? 0, tone: 'text-emerald-400' },
          { label: 'QR Verifications', value: overview?.totalVerified ?? 0, tone: 'text-sky-400' },
          { label: 'Revoked / Superseded', value: (overview?.totalRevoked ?? 0) + (overview?.totalSuperseded ?? 0), tone: 'text-rose-400' },
          { label: 'Emails Delivered', value: overview?.emailsSent ?? 0, tone: 'text-amber-300' },
          { label: 'Failed Emails', value: overview?.emailsFailed ?? 0, tone: 'text-orange-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1"
          >
            <div className="text-[11px] text-slate-400 font-medium">{kpi.label}</div>
            <div className={`text-2xl font-mono font-bold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* ================================================================
          SUB-TAB 1: OVERVIEW & ANALYTICS
          ================================================================ */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Issuance &amp; Verification by Training Programme</h3>
                <p className="text-xs text-slate-400">Live breakdown across active and historical training cohorts</p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('generate')}
                className="px-3.5 py-2 rounded-xl bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Issue Certificate</span>
              </button>
            </div>
            {overview && overview.programmeBreakdown.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.programmeBreakdown.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="trainingTitle"
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 18)}…` : v)}
                    />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="valid" name="Valid Certificates" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="verified" name="QR Verifications" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="revoked" name="Revoked" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-16 text-center text-slate-500 text-xs">
                No certificates generated yet. Use Generate Single or Bulk Excel / CSV to issue the first MFM certificate.
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Recent Certificate Activity</h3>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {(overview?.recentActivity || auditLogs.slice(0, 15)).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                      {log.action.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {log.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-snug">{log.details}</p>
                  <p className="text-[10px] text-slate-500 font-mono">Actor: {log.actor}</p>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="text-slate-500 text-xs py-8 text-center">No audit events recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 2: CERTIFICATE REGISTRY & MANAGEMENT
          ================================================================ */}
      {subTab === 'certificates' && (
        <div className="space-y-4">
          {/* Search & Filters Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-2.5 p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <div className="xl:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name, email, or Certificate ID..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <select
              value={filterProgramme}
              onChange={(e) => setFilterProgramme(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">All Programmes</option>
              {uniqueProgrammes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">All Categories</option>
              <option value="completion">Certificate of Completion</option>
              <option value="attendance">Certificate of Attendance</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="valid">Valid</option>
              <option value="revoked">Revoked</option>
              <option value="superseded">Superseded (Reissued)</option>
            </select>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => setFilterDateFrom(e.target.value)}
                title="Issue date from"
                className="w-1/2 bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-[11px] text-slate-200"
              />
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => setFilterDateTo(e.target.value)}
                title="Issue date to"
                className="w-1/2 bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-[11px] text-slate-200"
              />
            </div>
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedCertIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0F1E3D] border border-[#B88D18]/60 text-xs">
              <span className="font-bold text-[#E8CE80]">
                {selectedCertIds.size} certificate(s) selected
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleBulkActionEmail}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Email Selected</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkZipSelected('pdf')}
                  disabled={Boolean(bulkZipProgress)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {bulkZipProgress?.label === 'PDF'
                      ? `Zipping ${bulkZipProgress.done}/${bulkZipProgress.total}…`
                      : 'PDFs (ZIP)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkZipSelected('docx')}
                  disabled={Boolean(bulkZipProgress)}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {bulkZipProgress?.label === 'DOCX'
                      ? `Zipping ${bulkZipProgress.done}/${bulkZipProgress.total}…`
                      : 'DOCX (ZIP)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkZipSelected('both')}
                  disabled={Boolean(bulkZipProgress)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-[#B88D18]/60 text-[#E8CE80] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {bulkZipProgress?.label === 'PDF + DOCX'
                      ? `Zipping ${bulkZipProgress.done}/${bulkZipProgress.total}…`
                      : 'Both (ZIP)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkDeleteReason('');
                    setBulkDeleteOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCertIds(new Set())}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Certificates Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={
                        filteredCertificates.length > 0 &&
                        filteredCertificates.every((c) => selectedCertIds.has(c.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCertIds(new Set(filteredCertificates.map((c) => c.id)));
                        } else {
                          setSelectedCertIds(new Set());
                        }
                      }}
                    />
                  </th>
                  <th className="p-3">Certificate ID</th>
                  <th className="p-3">Participant</th>
                  <th className="p-3">Training Programme</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Issued</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Email</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredCertificates.map((cert) => {
                  const isBusy = busyCertId === cert.id;
                  return (
                    <tr key={cert.id} className="hover:bg-slate-800/40">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedCertIds.has(cert.id)}
                          onChange={(e) => {
                            const next = new Set(selectedCertIds);
                            if (e.target.checked) next.add(cert.id);
                            else next.delete(cert.id);
                            setSelectedCertIds(next);
                          }}
                        />
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-100 tabular-nums whitespace-nowrap">
                        {cert.certificateNumber}
                        {cert.version > 1 && (
                          <span className="ml-1.5 text-[10px] text-amber-300">v{cert.version}</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-white">{cert.studentName}</div>
                        <div className="text-[11px] text-slate-400">{cert.studentEmail}</div>
                      </td>
                      <td className="p-3 max-w-[230px]" title={cert.trainingTitle}>
                        <div className="text-slate-200 line-clamp-2">{cert.trainingTitle}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-300">
                        {cert.certificateType === 'attendance' ? 'Attendance' : 'Completion'}
                      </td>
                      <td className="p-3 font-mono tabular-nums whitespace-nowrap text-slate-300">
                        {cert.issueDate}
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono font-bold">
                        {cert.status === 'valid' ? (
                          <span className="text-emerald-400">VALID ({cert.verificationCount})</span>
                        ) : cert.status === 'superseded' ? (
                          <span className="text-amber-400">SUPERSEDED</span>
                        ) : (
                          <span className="text-rose-400">REVOKED</span>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono text-[11px]">
                        {cert.emailStatus === 'sent' ? (
                          <span className="text-emerald-400">SENT</span>
                        ) : cert.emailStatus === 'failed' ? (
                          <span className="text-rose-400">FAILED</span>
                        ) : (
                          <span className="text-slate-500">NOT SENT</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewCert(cert)}
                            title="Preview Certificate"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSingleMfmCertificatePdf(cert)}
                            title="Download PDF"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-[#B88D18] hover:text-[#0F1E3D] text-slate-200 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSingleMfmCertificateDocx(cert)}
                            title="Download Editable Word (.docx)"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 hover:text-white text-sky-300 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyVerifyLink(cert)}
                            title="Copy Verification Link"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          >
                            {copiedId === cert.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {cert.status === 'valid' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSendSingleEmail(cert)}
                                title="Send / Resend Email with PDF"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-200 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openReissueModal(cert)}
                                title="Correct & Reissue New Version"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeTarget(cert);
                                  setRevokeReason('');
                                }}
                                title="Revoke Certificate"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 cursor-pointer"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setDeleteTarget(cert);
                              setDeleteReason('');
                            }}
                            title="Delete Certificate"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-700 hover:text-white text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredCertificates.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-slate-500">
                      No matching certificates found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 3: GENERATE SINGLE CERTIFICATE + LIVE PREVIEW
          ================================================================ */}
      {subTab === 'generate' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSubTab('generate')}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0F1E3D] border-2 border-[#B88D18] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#E8CE80]" />
                <span>Generate Single Certificate</span>
              </span>
              <span className="text-[10px] font-mono uppercase text-[#E8CE80]">Active</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bulk_email')}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-[#B88D18]/60 text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>Bulk Generate Certificates</span>
              </span>
              <span className="text-[10px] font-mono uppercase text-slate-400">100s–1,000s</span>
            </button>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleGenerateSingle}
            className="xl:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-3">
              Generate Individual MFM Certificate
            </h3>

            {/* 1. Explicit Certificate Type Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-amber-300 block">
                Certificate Category *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['completion', 'attendance'] as MfmCertificateType[]).map((type) => {
                  const selected = singleForm.certificateType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSingleForm((p) => ({ ...p, certificateType: type }))}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#0F1E3D] border-[#B88D18] text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="font-bold text-xs">{formatMfmCertificateTypeLabel(type)}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">
                        {type === 'attendance'
                          ? 'Verified participation & attendance'
                          : 'Full programme completion'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Existing Training Selector */}
            {trainings.length > 0 && (
              <div className="space-y-1">
                <label className="text-slate-400 block">Load from Saved Training Programme (Optional)</label>
                <select
                  value={singleForm.trainingId}
                  onChange={(e) => handleSelectTrainingForSingle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">-- Enter programme manually --</option>
                  {trainings
                    .filter((t) => t.status === 'active')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.commencementDate} to {t.completionDate})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-slate-300 block font-semibold">Student Full Name *</label>
              <input
                type="text"
                required
                value={singleForm.studentName}
                onChange={(e) => setSingleForm((p) => ({ ...p, studentName: e.target.value }))}
                placeholder="e.g. Chukwuemeka Daniel Okafor"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 block font-semibold">Student Email Address *</label>
              <input
                type="email"
                required
                value={singleForm.studentEmail}
                onChange={(e) => setSingleForm((p) => ({ ...p, studentEmail: e.target.value }))}
                placeholder="participant@example.org"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>

            <MfmTopicsMultiSelect
              id="single-training-topics-select"
              value={singleForm.trainingTopics}
              onChange={(topics) => {
                setSingleForm((p) => ({
                  ...p,
                  trainingTopics: topics,
                  trainingTitle: formatMfmTrainingTopics(topics),
                }));
                if (topics.length > 0) setSingleTopicsError('');
              }}
              error={singleTopicsError}
              helperText="Search and select one or more official topics covered in this training."
              legacyTitleNotice={
                singleForm.trainingTopics.length === 0 && singleForm.trainingTitle.trim()
                  ? singleForm.trainingTitle.trim()
                  : undefined
              }
            />

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-slate-400 block">Commencement *</label>
                <input
                  type="date"
                  required
                  value={singleForm.commencementDate}
                  onChange={(e) =>
                    setSingleForm((p) => ({ ...p, commencementDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Completion *</label>
                <input
                  type="date"
                  required
                  value={singleForm.completionDate}
                  onChange={(e) => setSingleForm((p) => ({ ...p, completionDate: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Issue Date *</label>
                <input
                  type="date"
                  required
                  value={singleForm.issueDate}
                  onChange={(e) => setSingleForm((p) => ({ ...p, issueDate: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block">Template / Page Layout</label>
              <select
                value={singleForm.template}
                onChange={(e) => setSingleForm((p) => ({ ...p, template: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="official_mfm_v1">Official MFM A4 Landscape (Navy &amp; Gold)</option>
                <option value="official_mfm_portrait">Official MFM A4 Portrait (Navy &amp; Gold)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block">Optional Remarks</label>
              <textarea
                rows={2}
                value={singleForm.remarks}
                onChange={(e) => setSingleForm((p) => ({ ...p, remarks: e.target.value }))}
                placeholder="e.g. Awarded for outstanding capstone delivery"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={singleForm.sendEmail}
                onChange={(e) => setSingleForm((p) => ({ ...p, sendEmail: e.target.checked }))}
              />
              <span>Automatically email PDF certificate to student upon generation</span>
            </label>

            <button
              type="submit"
              disabled={isGeneratingSingle}
              className="w-full py-3 rounded-xl bg-[#B88D18] hover:bg-[#a17a12] disabled:opacity-60 text-[#0F1E3D] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isGeneratingSingle ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating &amp; Recording Certificate...</span>
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" />
                  <span>Generate &amp; Issue Certificate</span>
                </>
              )}
            </button>
          </form>

          {/* Live Certificate Preview & Post-Generation Download Actions */}
          <div className="xl:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono uppercase tracking-[0.14em] text-slate-400">
                Live Official Certificate Preview ({singleForm.template === 'official_mfm_portrait' ? 'A4 Portrait' : 'A4 Landscape'} Layout)
              </h3>
            </div>
            <MfmCertificatePreview
              certificateNumber="MFM-DID-2026-PREVIEW"
              verificationToken="PREVIEW_TOKEN_QR"
              studentName={singleForm.studentName || 'Participant Full Name'}
              trainingTitle={singleForm.trainingTitle || 'Select training topic(s) to display'}
              trainingTopics={singleForm.trainingTopics}
              certificateType={singleForm.certificateType || 'completion'}
              template={singleForm.template}
              commencementDate={singleForm.commencementDate}
              completionDate={singleForm.completionDate}
              issueDate={singleForm.issueDate}
              remarks={singleForm.remarks}
              showRemarks={true}
            />

            {lastGeneratedSingleCert && (
              <div className="rounded-2xl bg-slate-900 border border-emerald-600/50 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-emerald-300">
                      Certificate Issued: {lastGeneratedSingleCert.certificateNumber}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {lastGeneratedSingleCert.studentName} &middot; Both PDF and editable Word DOCX share the exact same certificate number and QR verification code.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSingleMfmCertificatePdf(lastGeneratedSingleCert)}
                    className="px-4 py-2 rounded-xl bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download as PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSingleMfmCertificateDocx(lastGeneratedSingleCert)}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Download as DOCX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printMfmCertificatePdf(lastGeneratedSingleCert)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Certificate</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyCertId === lastGeneratedSingleCert.id}
                    onClick={() => handleSendSingleEmail(lastGeneratedSingleCert)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Certificate</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 3B: BULK GENERATE CERTIFICATES BY EMAIL (CHUNKED ENGINE)
          ================================================================ */}
      {subTab === 'import_participants' && (
        <MfmParticipantsImportPanel
          trainings={trainings}
          existingCertificates={certificates}
          refreshSignal={refreshSignal}
          onNotice={(n) => setNotice(n)}
          onSendToCertificateGenerator={(participants: MfmParticipantRecord[], meta) => {
            setPreloadedBulkPayload({
              token: Date.now(),
              participants,
              trainingId: meta.trainingId,
              trainingTitle: meta.trainingTitle,
              certificateType: meta.certificateType,
            });
            setSubTab('bulk_email');
          }}
        />
      )}

      {subTab === 'bulk_email' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setSubTab('generate')}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-[#B88D18]/60 text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Generate Single Certificate</span>
              </span>
              <span className="text-[10px] font-mono uppercase text-slate-400">Individual</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('import_participants')}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-[#B88D18]/50 hover:border-[#E8CE80] text-[#E8CE80] text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#E8CE80]" />
                <span>Import Participants' Data</span>
              </span>
              <span className="text-[10px] font-mono uppercase text-slate-300">PDF / DOCX / OCR</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bulk_email')}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0F1E3D] border-2 border-[#B88D18] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#E8CE80]" />
                <span>Bulk Generate Certificates</span>
              </span>
              <span className="text-[10px] font-mono uppercase text-[#E8CE80]">Active</span>
            </button>
          </div>
          <MfmBulkEmailGeneratorPanel
            trainings={trainings}
            existingCertificates={certificates}
            resendConfigured={resendConfigured}
            preloadedPayload={preloadedBulkPayload}
            onImportParticipantsClick={() => setSubTab('import_participants')}
            onBatchCompleted={loadAllData}
            onPreviewCertificate={(cert) => setPreviewCert(cert)}
            onNotice={(n) => setNotice(n)}
          />
        </div>
      )}

      {/* ================================================================
          SUB-TAB 4: BULK EXCEL / CSV IMPORT + LIVE EDITABLE PREVIEW
          ================================================================ */}
      {subTab === 'bulk' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Bulk Certificate Generation via Excel (.xlsx) or CSV (.csv)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload participant rosters to validate, preview, fix missing cells inline, batch-generate PDFs, download as ZIP, or email automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadSampleBulkSpreadsheet()}
                className="px-3.5 py-2 rounded-xl border border-slate-700 hover:border-amber-500 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Download Sample .xlsx Template</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-slate-400 block">Fallback Training Programme</label>
                <select
                  value={bulkDefaultTrainingId}
                  onChange={(e) => setBulkDefaultTrainingId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Read programme column from spreadsheet</option>
                  {trainings.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Default Certificate Type (if blank in row)</label>
                <select
                  value={bulkDefaultType}
                  onChange={(e) => setBulkDefaultType(e.target.value as MfmCertificateType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="completion">Certificate of Completion</option>
                  <option value="attendance">Certificate of Attendance</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Template / Layout</label>
                <select
                  value={bulkTemplate}
                  onChange={(e) => setBulkTemplate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="official_mfm_v1">A4 Landscape (Navy &amp; Gold)</option>
                  <option value="official_mfm_portrait">A4 Portrait (Navy &amp; Gold)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Upload .xlsx or .csv Spreadsheet *</label>
                <label className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-[#183466] border border-[#B88D18]/70 text-white font-bold cursor-pointer">
                  <Upload className="w-4 h-4 text-[#E8CE80]" />
                  <span>{isParsingBulk ? 'Parsing file…' : 'Choose Excel / CSV File'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    onChange={handleBulkFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-400 font-semibold">Output Format:</span>
                {([
                  { id: 'pdf', label: 'PDF only' },
                  { id: 'docx', label: 'DOCX only' },
                  { id: 'both', label: 'Both PDF and DOCX' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBulkOutputFormat(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                      bulkOutputFormat === opt.id
                        ? 'bg-[#0F1E3D] border border-[#B88D18] text-[#E8CE80]'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500">
                Both formats are generated from one database record with identical Certificate ID and QR link.
              </span>
            </div>
          </div>

          {/* Interactive Spreadsheet Preview & Inline Correction Table */}
          {bulkRows.length > 0 && (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <strong className="text-white">{bulkRows.length} rows parsed</strong> &middot;{' '}
                  <span className="text-emerald-400 font-bold">
                    {bulkRows.filter((r) => r.isValid).length} valid
                  </span>{' '}
                  &middot;{' '}
                  <span className="text-rose-400 font-bold">
                    {bulkRows.filter((r) => !r.isValid).length} needing attention
                  </span>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkSendEmails}
                      onChange={(e) => setBulkSendEmails(e.target.checked)}
                    />
                    <span>Email PDFs automatically after generating</span>
                  </label>
                  <button
                    type="button"
                    disabled={isRunningBulk || bulkRows.filter((r) => r.isValid).length === 0}
                    onClick={handleRunBulkGenerate}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isRunningBulk ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {bulkSheetProgress
                            ? `Processing ${bulkSheetProgress.done}/${bulkSheetProgress.total}…`
                            : 'Processing Batch…'}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          Generate {bulkRows.filter((r) => r.isValid).length} Valid Certificates
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {bulkSheetProgress && (
                <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#B88D18] to-emerald-500 transition-all duration-300"
                    style={{
                      width: `${Math.round((bulkSheetProgress.done / Math.max(1, bulkSheetProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              )}

              <div className="overflow-x-auto max-h-[420px] border border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase">
                    <tr>
                      <th className="p-2.5">Row</th>
                      <th className="p-2.5">Student Name</th>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Student ID</th>
                      <th className="p-2.5">Training Programme</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Dates (Start / End / Issue)</th>
                      <th className="p-2.5">Validation</th>
                      <th className="p-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {bulkRows.map((row, idx) => (
                      <tr
                        key={`${row.rowIndex}-${idx}`}
                        className={row.isValid ? 'bg-slate-900' : 'bg-rose-950/20'}
                      >
                        <td className="p-2 font-mono text-slate-400 tabular-nums">#{row.rowIndex}</td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.studentName}
                            onChange={(e) =>
                              updateBulkRowField(idx, { studentName: e.target.value })
                            }
                            className="w-40 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="email"
                            value={row.studentEmail}
                            onChange={(e) =>
                              updateBulkRowField(idx, { studentEmail: e.target.value })
                            }
                            className="w-44 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.studentId || ''}
                            onChange={(e) =>
                              updateBulkRowField(idx, { studentId: e.target.value })
                            }
                            placeholder="Optional"
                            className="w-28 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.trainingTitle}
                            onChange={(e) =>
                              updateBulkRowField(idx, { trainingTitle: e.target.value })
                            }
                            className="w-48 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.certificateType}
                            onChange={(e) =>
                              updateBulkRowField(idx, {
                                certificateType: e.target.value as MfmCertificateType,
                              })
                            }
                            className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white"
                          >
                            <option value="">Select…</option>
                            <option value="completion">Completion</option>
                            <option value="attendance">Attendance</option>
                          </select>
                        </td>
                        <td className="p-2 font-mono text-[10px] text-slate-300 whitespace-nowrap">
                          {row.commencementDate || '?'} / {row.completionDate || '?'} /{' '}
                          {row.issueDate || '?'}
                        </td>
                        <td className="p-2 max-w-[200px]">
                          {row.errors.length > 0 ? (
                            <span className="text-rose-400 text-[11px] font-medium">
                              {row.errors.join('; ')}
                            </span>
                          ) : row.warnings.length > 0 ? (
                            <span className="text-amber-300 text-[11px]">
                              {row.warnings.join('; ')}
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-mono font-bold text-[11px]">
                              READY
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setBulkRows((prev) => prev.filter((_, i) => i !== idx))
                            }
                            title="Remove row"
                            className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Post-Batch Results + Multi-Format ZIP Downloads */}
          {bulkOutcome && (
            <div className="rounded-2xl bg-slate-900 border border-emerald-700/50 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Batch Generation Complete: {bulkOutcome.generated.length} Certificates Issued
                  </h4>
                  <p className="text-xs text-slate-400">
                    Failed rows: {bulkOutcome.failedRows.length} &middot; Email failures:{' '}
                    {bulkOutcome.emailFailures.length} &middot; Format preference: {bulkOutputFormat === 'both' ? 'Both PDF and DOCX' : bulkOutputFormat.toUpperCase()}
                  </p>
                </div>
              </div>

              {bulkOutcome.generated.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(bulkZipProgress)}
                    onClick={async () => {
                      setBulkZipProgress({ done: 0, total: bulkOutcome.generated.length, label: 'PDF' });
                      try {
                        await downloadBulkMfmCertificatesZip(
                          bulkOutcome.generated,
                          window.location.origin,
                          (done, total) => setBulkZipProgress({ done, total, label: 'PDF' })
                        );
                      } finally {
                        setBulkZipProgress(null);
                      }
                    }}
                    className={`px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      bulkOutputFormat === 'pdf'
                        ? 'bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D]'
                        : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {bulkZipProgress?.label === 'PDF'
                        ? `Building PDF ZIP (${bulkZipProgress.done}/${bulkZipProgress.total})…`
                        : 'Download All as PDF (ZIP)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(bulkZipProgress)}
                    onClick={async () => {
                      setBulkZipProgress({ done: 0, total: bulkOutcome.generated.length, label: 'DOCX' });
                      try {
                        await downloadBulkMfmCertificatesDocxZip(
                          bulkOutcome.generated,
                          window.location.origin,
                          (done, total) => setBulkZipProgress({ done, total, label: 'DOCX' })
                        );
                      } finally {
                        setBulkZipProgress(null);
                      }
                    }}
                    className={`px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      bulkOutputFormat === 'docx'
                        ? 'bg-sky-600 hover:bg-sky-500 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-sky-300'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>
                      {bulkZipProgress?.label === 'DOCX'
                        ? `Building DOCX ZIP (${bulkZipProgress.done}/${bulkZipProgress.total})…`
                        : 'Download All as DOCX (ZIP)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(bulkZipProgress)}
                    onClick={async () => {
                      setBulkZipProgress({ done: 0, total: bulkOutcome.generated.length, label: 'BOTH' });
                      try {
                        await downloadBulkMfmCertificatesCombinedZip(
                          bulkOutcome.generated,
                          window.location.origin,
                          (done, total) => setBulkZipProgress({ done, total, label: 'BOTH' })
                        );
                      } finally {
                        setBulkZipProgress(null);
                      }
                    }}
                    className={`px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      bulkOutputFormat === 'both'
                        ? 'bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D]'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>
                      {bulkZipProgress?.label === 'BOTH'
                        ? `Building Combined ZIP (${bulkZipProgress.done}/${bulkZipProgress.total})…`
                        : 'Download PDFs and DOCX Files (ZIP)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      exportMfmCertificatesToExcel(
                        bulkOutcome.generated,
                        `MFM_Spreadsheet_Register_${new Date().toISOString().slice(0, 10)}.xlsx`
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Download Certificate Register (Excel)</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          SUB-TAB 5: TRAINING PROGRAMMES
          ================================================================ */}
      {subTab === 'trainings' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTraining}
            className="xl:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-white">
                {editingTraining ? 'Edit Training Programme' : 'Create Training Programme'}
              </h3>
              {editingTraining && (
                <button
                  type="button"
                  onClick={() => setEditingTraining(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-semibold block">Programme Title *</label>
              <input
                type="text"
                required
                value={trainingForm.title}
                onChange={(e) => setTrainingForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Digital Media & AI Innovation Cohort"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block">Description</label>
              <textarea
                rows={2}
                value={trainingForm.description}
                onChange={(e) => setTrainingForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-slate-400 block">Default Certificate Type</label>
                <select
                  value={trainingForm.defaultCertificateType}
                  onChange={(e) =>
                    setTrainingForm((p) => ({
                      ...p,
                      defaultCertificateType: e.target.value as MfmCertificateType,
                    }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="completion">Certificate of Completion</option>
                  <option value="attendance">Certificate of Attendance</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Status</label>
                <select
                  value={trainingForm.status}
                  onChange={(e) =>
                    setTrainingForm((p) => ({
                      ...p,
                      status: e.target.value as 'active' | 'archived',
                    }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-slate-400 block">Start Date</label>
                <input
                  type="date"
                  required
                  value={trainingForm.commencementDate}
                  onChange={(e) =>
                    setTrainingForm((p) => ({ ...p, commencementDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">End Date</label>
                <input
                  type="date"
                  required
                  value={trainingForm.completionDate}
                  onChange={(e) =>
                    setTrainingForm((p) => ({ ...p, completionDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Issue Date</label>
                <input
                  type="date"
                  required
                  value={trainingForm.defaultIssueDate}
                  onChange={(e) =>
                    setTrainingForm((p) => ({ ...p, defaultIssueDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-slate-400 block">Facilitator / Coordinator</label>
                <input
                  type="text"
                  value={trainingForm.facilitator}
                  onChange={(e) => setTrainingForm((p) => ({ ...p, facilitator: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Venue</label>
                <input
                  type="text"
                  value={trainingForm.venue}
                  onChange={(e) => setTrainingForm((p) => ({ ...p, venue: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingTraining}
              className="w-full py-2.5 rounded-xl bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] font-bold text-xs cursor-pointer"
            >
              {isSavingTraining
                ? 'Saving…'
                : editingTraining
                ? 'Update Training Programme'
                : 'Save Training Programme'}
            </button>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {trainings.map((trn) => {
              const issuedCount = certificates.filter(
                (c) => c.trainingId === trn.id || c.trainingTitle === trn.title
              ).length;
              return (
                <div
                  key={trn.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">{trn.title}</span>
                      <span className="text-[10px] font-mono uppercase text-amber-300">
                        {trn.defaultCertificateType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {formatDisplayDateLong(trn.commencementDate)} &ndash;{' '}
                      {formatDisplayDateLong(trn.completionDate)} &middot; Venue: {trn.venue}
                    </p>
                    <p className="text-[11px] font-mono text-emerald-400 tabular-nums">
                      {issuedCount} certificate(s) issued
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectTrainingForSingle(trn.id);
                        setSubTab('generate');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] border border-[#B88D18]/60 text-white text-xs font-bold cursor-pointer"
                    >
                      Issue Certificate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTraining(trn);
                        setTrainingForm({
                          title: trn.title,
                          description: trn.description,
                          defaultCertificateType: trn.defaultCertificateType,
                          commencementDate: trn.commencementDate,
                          completionDate: trn.completionDate,
                          defaultIssueDate: trn.defaultIssueDate,
                          facilitator: trn.facilitator,
                          venue: trn.venue,
                          remarks: trn.remarks,
                          status: trn.status,
                        });
                      }}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {trainings.length === 0 && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-slate-500">
                No training programmes created yet. Add one on the left to standardize certificate issuance across cohorts.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 6: EMAIL DELIVERY LOGS & RETRY
          ================================================================ */}
      {subTab === 'emails' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              {(['all', 'sent', 'failed', 'pending'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEmailStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    emailStatusFilter === st
                      ? 'bg-[#B88D18] text-[#0F1E3D]'
                      : 'bg-slate-900 border border-slate-800 text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => exportMfmDeliveryReportCsv(emailLogs, 'sent')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-700/50 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sent Report (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => exportMfmDeliveryReportExcel(emailLogs, 'failed')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-rose-700/50 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Failed Report (Excel)</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Certificate ID</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3">Details / Error</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredEmails.map((em) => (
                  <tr key={em.id} className="hover:bg-slate-800/40">
                    <td className="p-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {em.updatedAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="p-3 font-mono font-bold text-slate-200 tabular-nums">
                      {em.certificateNumber}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-white">{em.recipientName}</div>
                      <div className="text-[11px] text-slate-400">{em.recipientEmail}</div>
                    </td>
                    <td className="p-3 font-mono font-bold uppercase">
                      <span
                        className={
                          em.status === 'sent'
                            ? 'text-emerald-400'
                            : em.status === 'failed'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }
                      >
                        {em.status}
                      </span>
                    </td>
                    <td className="p-3 font-mono tabular-nums">{em.attemptCount}</td>
                    <td className="p-3 max-w-xs text-slate-300">
                      {em.status === 'sent'
                        ? em.providerMessageId
                          ? `Message ID: ${em.providerMessageId}`
                          : 'Delivered via Resend'
                        : em.errorMessage || 'Delivery failed'}
                    </td>
                    <td className="p-3 text-right">
                      {em.status === 'failed' && (
                        <button
                          type="button"
                          disabled={retryingEmailId === em.id}
                          onClick={() => handleRetryEmail(em.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw
                            className={`w-3 h-3 ${retryingEmailId === em.id ? 'animate-spin' : ''}`}
                          />
                          <span>Retry</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredEmails.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-500">
                      No email delivery records match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 7: REPORTS & EXPORTS (EXCEL & CSV)
          ================================================================ */}
      {subTab === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-white">
                Export Official Certificate Registry &amp; Verification Reports
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Export all {certificates.length} certificate records for institutional reporting and archiving.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => exportMfmCertificatesToExcel(certificates)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export to Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => exportMfmCertificatesToCsvDownload(certificates)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export to CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                  <th className="p-3">Training Programme</th>
                  <th className="p-3">Total Issued</th>
                  <th className="p-3">Valid</th>
                  <th className="p-3">Revoked / Superseded</th>
                  <th className="p-3">Public Verifications</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(overview?.programmeBreakdown || []).map((row) => (
                  <tr key={row.trainingTitle}>
                    <td className="p-3 font-semibold text-white">{row.trainingTitle}</td>
                    <td className="p-3 font-mono tabular-nums">{row.total}</td>
                    <td className="p-3 font-mono tabular-nums text-emerald-400">{row.valid}</td>
                    <td className="p-3 font-mono tabular-nums text-rose-400">{row.revoked}</td>
                    <td className="p-3 font-mono tabular-nums text-sky-400">{row.verified}</td>
                  </tr>
                ))}
                {(overview?.programmeBreakdown || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No certificate analytics data available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bulk Generation Activity & Batch History Table */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white">Bulk Generation Batch History</h4>
                <p className="text-xs text-slate-400">
                  Tracks every bulk batch including responsible administrator, delivery counts, and download activity.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportMfmDeliveryReportCsv(emailLogs, 'sent')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] font-semibold cursor-pointer"
                >
                  Successful Emails (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => exportMfmDeliveryReportExcel(emailLogs, 'failed')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-[11px] font-semibold cursor-pointer"
                >
                  Failed Emails (Excel)
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase">
                    <th className="p-3">Date</th>
                    <th className="p-3">Programme / Source</th>
                    <th className="p-3">Administrator</th>
                    <th className="p-3">Generated</th>
                    <th className="p-3">Emails Sent / Failed</th>
                    <th className="p-3">Downloads</th>
                    <th className="p-3 text-right">Quick Export</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {batches.map((b) => {
                    const batchCerts = certificates.filter((c) => b.certificateIds?.includes(c.id));
                    return (
                      <tr key={b.id} className="hover:bg-slate-800/40">
                        <td className="p-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                          {b.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="p-3">
                          <p className="font-semibold text-white">{b.trainingTitle}</p>
                          <p className="text-[10px] font-mono text-amber-300 uppercase">
                            {b.source === 'spreadsheet' ? 'Excel / CSV' : 'Email Paste'} &middot; {b.id}
                          </p>
                        </td>
                        <td className="p-3 text-slate-300">{b.createdBy || '—'}</td>
                        <td className="p-3 font-mono tabular-nums text-white">
                          {b.generatedCount}/{b.totalRecipients}
                          {b.skippedDuplicateCount > 0 && (
                            <span className="block text-[10px] text-amber-400">
                              {b.skippedDuplicateCount} skipped
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono tabular-nums">
                          <span className="text-emerald-400">{b.emailsSentCount}</span> /{' '}
                          <span className="text-rose-400">{b.emailsFailedCount}</span>
                        </td>
                        <td className="p-3 font-mono tabular-nums text-slate-300">
                          {b.downloadCount || 0}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={batchCerts.length === 0}
                              onClick={async () => {
                                await downloadBulkMfmCertificatesZip(batchCerts, window.location.origin);
                                await trackMfmBatchDownloadAdmin(b.id, 'pdf_zip');
                                await loadAllData();
                              }}
                              title={`Download ${batchCerts.length} PDF(s)`}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-[#B88D18] hover:text-[#0F1E3D] disabled:opacity-40 text-amber-300 text-[11px] font-semibold cursor-pointer"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              disabled={batchCerts.length === 0}
                              onClick={async () => {
                                await downloadBulkMfmCertificatesDocxZip(batchCerts, window.location.origin);
                                await trackMfmBatchDownloadAdmin(b.id, 'docx_zip');
                                await loadAllData();
                              }}
                              title={`Download ${batchCerts.length} editable DOCX file(s)`}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-sky-600 hover:text-white disabled:opacity-40 text-sky-300 text-[11px] font-semibold cursor-pointer"
                            >
                              DOCX
                            </button>
                            <button
                              type="button"
                              disabled={batchCerts.length === 0}
                              onClick={async () => {
                                await downloadBulkMfmCertificatesCombinedZip(batchCerts, window.location.origin);
                                await trackMfmBatchDownloadAdmin(b.id, 'combined_zip');
                                await loadAllData();
                              }}
                              title={`Download ${batchCerts.length} PDF + DOCX pair(s)`}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Both ({batchCerts.length})
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {batches.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No bulk generation batches recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          SUB-TAB 8: IMMUTABLE AUDIT LOG
          ================================================================ */}
      {subTab === 'audit' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                <th className="p-3">Timestamp</th>
                <th className="p-3">Event</th>
                <th className="p-3">Certificate ID</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/40">
                  <td className="p-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                    {log.createdAt.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="p-3 font-mono font-bold uppercase text-amber-300 whitespace-nowrap">
                    {log.action.replace(/_/g, ' ')}
                  </td>
                  <td className="p-3 font-mono text-slate-200 tabular-nums whitespace-nowrap">
                    {log.certificateNumber || '—'}
                  </td>
                  <td className="p-3 text-slate-300 whitespace-nowrap">{log.actor}</td>
                  <td className="p-3 text-slate-200">{log.details}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500">
                    Audit ledger is empty.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ================================================================
          MODALS: PREVIEW, REVOKE, REISSUE
          ================================================================ */}
      {previewCert && (
        <CenteredViewportModal
          isOpen={true}
          onClose={() => setPreviewCert(null)}
          title={`Certificate Preview — ${previewCert.certificateNumber}`}
          maxWidthClass="max-w-5xl"
        >
          <div className="space-y-4">
            <MfmCertificatePreview
              certificateNumber={previewCert.certificateNumber}
              verificationToken={previewCert.verificationToken}
              studentName={previewCert.studentName}
              trainingTitle={previewCert.trainingTitle}
              trainingTopics={previewCert.trainingTopics}
              certificateType={previewCert.certificateType}
              template={previewCert.template}
              commencementDate={previewCert.commencementDate}
              completionDate={previewCert.completionDate}
              issueDate={previewCert.issueDate}
              remarks={previewCert.remarks}
              studentId={previewCert.studentId}
              signatory={previewCert.signatory}
              categoryLabel={previewCert.categoryLabel}
              institutionName={previewCert.institutionName}
              status={previewCert.status}
              showRemarks={true}
            />
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleCopyVerifyLink(previewCert)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Verification URL</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSingleMfmCertificatePdf(previewCert)}
                className="px-4 py-2 rounded-xl bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download as PDF</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSingleMfmCertificateDocx(previewCert)}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download as DOCX</span>
              </button>
              <button
                type="button"
                onClick={() => printMfmCertificatePdf(previewCert)}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Certificate</span>
              </button>
              {previewCert.status === 'valid' && (
                <button
                  type="button"
                  disabled={busyCertId === previewCert.id}
                  onClick={() => handleSendSingleEmail(previewCert)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email Certificate</span>
                </button>
              )}
            </div>
          </div>
        </CenteredViewportModal>
      )}

      {revokeTarget && (
        <CenteredViewportModal
          isOpen={true}
          onClose={() => setRevokeTarget(null)}
          title={`Revoke Certificate ${revokeTarget.certificateNumber}`}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleRevokeConfirm} className="space-y-4 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Revoking <strong>{revokeTarget.certificateNumber}</strong> ({revokeTarget.studentName}) retains the permanent registry entry for audit compliance and immediately marks QR verification checks as <strong className="text-rose-400">REVOKED</strong>.
            </p>
            <div className="space-y-1">
              <label className="text-slate-300 font-bold block">Revocation Reason *</label>
              <textarea
                rows={3}
                required
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="State official reason for revocation..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyCertId === revokeTarget.id}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Confirm Revocation
              </button>
            </div>
          </form>
        </CenteredViewportModal>
      )}

      {reissueTarget && (
        <CenteredViewportModal
          isOpen={true}
          onClose={() => setReissueTarget(null)}
          title={`Correct & Reissue ${reissueTarget.certificateNumber}`}
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={handleReissueConfirm} className="space-y-3.5 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Issued certificates are never silently overwritten. Reissuing generates a new unique Certificate ID (v{reissueTarget.version + 1}) and cryptographic token, marks the previous version superseded, and logs an immutable audit event.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-400 block">Student Full Name *</label>
                <input
                  type="text"
                  required
                  value={reissueForm.studentName}
                  onChange={(e) => setReissueForm((p) => ({ ...p, studentName: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Student Email *</label>
                <input
                  type="email"
                  required
                  value={reissueForm.studentEmail}
                  onChange={(e) => setReissueForm((p) => ({ ...p, studentEmail: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <MfmTopicsMultiSelect
                  id="reissue-training-topics-select"
                  value={reissueForm.trainingTopics}
                  onChange={(topics) => {
                    setReissueForm((p) => ({
                      ...p,
                      trainingTopics: topics,
                      trainingTitle: formatMfmTrainingTopics(topics),
                    }));
                    if (topics.length > 0) setReissueTopicsError('');
                  }}
                  error={reissueTopicsError}
                  legacyTitleNotice={
                    reissueForm.trainingTopics.length === 0 && reissueForm.trainingTitle.trim()
                      ? reissueForm.trainingTitle.trim()
                      : undefined
                  }
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-slate-400 block">Certificate Type *</label>
                <select
                  value={reissueForm.certificateType}
                  onChange={(e) =>
                    setReissueForm((p) => ({
                      ...p,
                      certificateType: e.target.value as MfmCertificateType,
                    }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="completion">Certificate of Completion</option>
                  <option value="attendance">Certificate of Attendance</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="text-slate-400 block">Commencement</label>
                <input
                  type="date"
                  required
                  value={reissueForm.commencementDate}
                  onChange={(e) =>
                    setReissueForm((p) => ({ ...p, commencementDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Completion</label>
                <input
                  type="date"
                  required
                  value={reissueForm.completionDate}
                  onChange={(e) =>
                    setReissueForm((p) => ({ ...p, completionDate: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-400 block">Issue Date</label>
                <input
                  type="date"
                  required
                  value={reissueForm.issueDate}
                  onChange={(e) => setReissueForm((p) => ({ ...p, issueDate: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-bold block">Correction / Reissue Reason *</label>
              <input
                type="text"
                required
                value={reissueForm.reason}
                onChange={(e) => setReissueForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="e.g. Corrected participant middle name spelling"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={reissueForm.sendEmail}
                onChange={(e) => setReissueForm((p) => ({ ...p, sendEmail: e.target.checked }))}
              />
              <span>Email corrected certificate PDF to student immediately</span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReissueTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyCertId === reissueTarget.id}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
              >
                Issue Corrected Replacement
              </button>
            </div>
          </form>
        </CenteredViewportModal>
      )}

      {deleteTarget && (
        <CenteredViewportModal
          isOpen={true}
          onClose={() => setDeleteTarget(null)}
          title={`Delete Certificate ${deleteTarget.certificateNumber}`}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleDeleteConfirm} className="space-y-4 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Permanently delete certificate{' '}
              <strong className="font-mono text-white">{deleteTarget.certificateNumber}</strong>{' '}
              issued to <strong>{deleteTarget.studentName}</strong>? This action removes the
              certificate from the active registry and its verification link will show as{' '}
              <strong className="text-rose-400">INVALID</strong>. An entry will remain in the audit log.
            </p>
            <div className="space-y-1">
              <label className="text-slate-300 font-bold block">Deletion Reason (Optional)</label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Test record or duplicate entry removed"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyCertId === deleteTarget.id}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{busyCertId === deleteTarget.id ? 'Deleting...' : 'Delete Permanently'}</span>
              </button>
            </div>
          </form>
        </CenteredViewportModal>
      )}

      {bulkDeleteOpen && selectedCertIds.size > 0 && (
        <CenteredViewportModal
          isOpen={true}
          onClose={() => setBulkDeleteOpen(false)}
          title={`Delete ${selectedCertIds.size} Selected Certificate(s)`}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleBulkDeleteConfirm} className="space-y-4 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Permanently delete <strong>{selectedCertIds.size}</strong> selected certificate(s)?
              Deleted certificates are removed from the registry and their QR verification URLs
              will show <strong className="text-rose-400">INVALID</strong>.
            </p>
            <div className="space-y-1">
              <label className="text-slate-300 font-bold block">Deletion Reason (Optional)</label>
              <input
                type="text"
                value={bulkDeleteReason}
                onChange={(e) => setBulkDeleteReason(e.target.value)}
                placeholder="e.g. Cleanup of batch test certificates"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBulkDeleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isBulkDeleting ? 'Deleting...' : `Delete ${selectedCertIds.size} Certificate(s)`}</span>
              </button>
            </div>
          </form>
        </CenteredViewportModal>
      )}
    </div>
  );
};
