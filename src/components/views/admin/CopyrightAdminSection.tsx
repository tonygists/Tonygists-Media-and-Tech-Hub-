import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldAlert, 
  ShieldCheck, 
  Plus, 
  Search, 
  Filter, 
  Download, 
  Printer, 
  Mail, 
  ExternalLink, 
  RefreshCw, 
  FileText, 
  Award, 
  Trash2, 
  Edit3, 
  Eye, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  Lock, 
  FileCheck, 
  Upload, 
  Layers, 
  History, 
  Calendar,
  User,
  Globe,
  Building,
  Radio,
  FileSpreadsheet
} from 'lucide-react';
import { 
  CopyrightRecord, 
  CopyrightWorkType, 
  CopyrightDocumentStatus,
  CopyrightEvidenceItem 
} from '../../../types';
import { 
  fetchCopyrightRecords, 
  subscribeToCopyrightRecords,
  saveCopyrightRecord, 
  revokeCopyrightRecord, 
  archiveCopyrightRecord, 
  deleteCopyrightRecord,
  generateNextDocNumber,
  calculateLowestAvailableDocNumber,
  isSuperAdmin,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_EMAILS,
  detectRecipientNameFromEmail
} from '../../../lib/copyrightDb';
import { CopyrightCertificateModal } from './CopyrightCertificateModal';
import { generateCopyrightPdf } from '../../../lib/pdfGenerator';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from '../../../lib/db';

interface Props {
  user: any;
  isDarkMode?: boolean;
}

const WORK_TYPES: CopyrightWorkType[] = [
  'Music',
  'Video',
  'Film',
  'Photograph',
  'Artwork',
  'Software',
  'Website',
  'Book',
  'Article',
  'Logo',
  'Graphic Design',
  'Sound Recording',
  'Other'
];

const COMPETENT_AUTHORITIES = [
  'Nigerian Copyright Commission (NCC)',
  'U.S. Copyright Office (USCO)',
  'UK Intellectual Property Office (UKIPO)',
  'Canadian Intellectual Property Office (CIPO)',
  'World Intellectual Property Organization (WIPO)',
  'Australian Copyright Council (ACC)',
  'National Copyright Administration of China (NCAC)',
  'Other Recognized Authority'
];

export const CopyrightAdminSection: React.FC<Props> = ({ user, isDarkMode = true }) => {
  // 1. STRICT SUPER ADMIN VERIFICATION
  const isAuthorized = isSuperAdmin(user);

  // States
  const [records, setRecords] = useState<CopyrightRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [workTypeFilter, setWorkTypeFilter] = useState<string>('all');

  // Modal states
  const [selectedRecordForModal, setSelectedRecordForModal] = useState<CopyrightRecord | null>(null);
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false);

  // Wizard / Editor states
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [changeSummary, setChangeSummary] = useState<string>('');

  // Form State
  const [formData, setFormData] = useState<Partial<CopyrightRecord>>({
    intendedFor: {
      fullName: '',
      email: '',
      phone: '',
      country: 'Nigeria',
      address: '',
      roleRelationship: 'Copyright Owner'
    },
    workTitle: '',
    workType: 'Music',
    workDescription: '',
    copyrightOwner: '',
    authorCreator: '',
    dateCreated: new Date().toISOString().split('T')[0],
    dateFirstPublished: '',
    publicationPlatform: '',
    originalUrl: '',
    youtubeUrl: '',
    infringingUrl: '',
    countryJurisdiction: 'Nigeria',
    officialRegistration: {
      hasOfficialRegistration: false,
      competentAuthority: 'Nigerian Copyright Commission (NCC)',
      officialRegistrationNumber: '',
      registrationDate: '',
      officialCertificateReference: '',
      officialVerificationUrl: '',
      jurisdiction: ''
    },
    evidenceFiles: [],
    status: 'Active'
  });

  // Revocation Modal State
  const [isRevokeModalOpen, setIsRevokeModalOpen] = useState(false);
  const [recordToRevoke, setRecordToRevoke] = useState<CopyrightRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [isRevoking, setIsRevoking] = useState(false);

  // Delete Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<CopyrightRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Certificate Processing State
  const [isProcessingCertificate, setIsProcessingCertificate] = useState<string | null>(null);

  const handleGenerateOrRegenerateCertificate = async (recordToProcess: CopyrightRecord) => {
    try {
      setIsProcessingCertificate(recordToProcess.id);
      
      // 1. Generate PDF Certificate
      const pdf = await generateCopyrightPdf(recordToProcess);
      const blob = pdf.output('blob');
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('FileReader failed to read PDF blob'));
        reader.readAsDataURL(blob);
      });

      let uploadUrl = '';

      // 2. Attempt upload to authoritative Worker/Server R2 storage with fallback
      try {
        const headers = await getAdminAuthHeaders(true, user?.email);
        const uploadRes = await fetchApiWithWorkerFallback('/api/upload', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: `TonyGists-Copyright-Certificate-${recordToProcess.documentNumber}.pdf`,
            type: 'application/pdf',
            content: pdfBase64,
            adminEmail: user?.email || SUPER_ADMIN_EMAIL
          })
        });

        if (uploadRes.ok) {
          const uploadData = await uploadRes.json().catch(() => ({}));
          if (uploadData && uploadData.url) {
            uploadUrl = uploadData.url;
          }
        }
      } catch (uploadErr) {
        console.warn('Network upload notice; falling back to secure data URL storage:', uploadErr);
      }

      // Fallback to pdfBase64 data URL if network upload failed or was offline
      if (!uploadUrl) {
        uploadUrl = pdfBase64;
      }

      // 3. Determine next version and status
      const isRegen = recordToProcess.certificate_status === 'GENERATED' || recordToProcess.certificate_status === 'UPDATED';
      const nextVersion = isRegen ? (recordToProcess.certificate_version || 1) + 1 : 1;
      const nextStatus = isRegen ? 'UPDATED' : 'GENERATED';

      const updatedRecord: CopyrightRecord = {
        ...recordToProcess,
        certificate_file_url: uploadUrl,
        certificate_file_name: `TonyGists-Copyright-Certificate-${recordToProcess.documentNumber}.pdf`,
        certificate_generated_at: new Date().toISOString(),
        certificate_version: nextVersion,
        certificate_status: nextStatus as any
      };

      // 4. Save to the authoritative copyright database
      await saveCopyrightRecord(updatedRecord, isRegen ? `Regenerated PDF certificate v${nextVersion}` : 'Generated PDF certificate v1', user);

      setActionNotice({
        type: 'success',
        message: `Certificate ${recordToProcess.documentNumber} successfully ${isRegen ? 'regenerated to version ' + nextVersion : 'generated and attached'}!`
      });
      await loadRecords();
    } catch (err: any) {
      console.error('Certificate generation failed:', err);
      setActionNotice({
        type: 'error',
        message: `Failed to process certificate: ${err?.message || err}`
      });
    } finally {
      setIsProcessingCertificate(null);
    }
  };

  // Load records from authoritative Cloudflare D1 API
  const loadRecords = async (ensuredRecord?: CopyrightRecord) => {
    if (!isAuthorized) return;
    try {
      setIsLoading(true);
      setLoadError(null);
      const data = await fetchCopyrightRecords(user);
      const list = Array.isArray(data) ? [...data] : [];
      if (ensuredRecord && ensuredRecord.id && !list.some(r => r.id === ensuredRecord.id)) {
        list.unshift(ensuredRecord);
      }
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setRecords(list);
    } catch (err: any) {
      console.error('Error loading copyright records:', err);
      setLoadError(err?.message || 'Failed to load copyright records from Cloudflare D1.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      loadRecords();
    }
  }, [isAuthorized, user]);

  // Statistics
  const stats = useMemo(() => {
    const validRecords = (records || []).filter(Boolean);
    const total = validRecords.length;
    const officialCount = validRecords.filter(r => r?.officialRegistration?.hasOfficialRegistration && r?.officialRegistration?.officialRegistrationNumber).length;
    const activeCount = validRecords.filter(r => r && (r.status === 'Active' || r.status === 'Official Registration Supplied')).length;
    const pendingCount = validRecords.filter(r => r && r.status === 'Pending Verification').length;
    const revokedCount = validRecords.filter(r => r && r.status === 'Revoked').length;

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const thisMonthCount = validRecords.filter(r => {
      const d = r?.createdAt ? new Date(r.createdAt) : new Date(0);
      return !isNaN(d.getTime()) && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }).length;

    return { total, officialCount, activeCount, pendingCount, revokedCount, thisMonthCount };
  }, [records]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return (records || []).filter(record => {
      if (!record) return false;
      const q = searchQuery.toLowerCase().trim();
      const normQ = q.replace(/tg-cr-+/i, 'tg-cr-');
      const normDoc = (record.documentNumber || '').toLowerCase().replace(/tg-cr-+/i, 'tg-cr-');

      const matchesSearch = !q || (
        (record.documentNumber && record.documentNumber.toLowerCase().includes(q)) ||
        normDoc.includes(normQ) ||
        (record.workTitle || '').toLowerCase().includes(q) ||
        (record.copyrightOwner || '').toLowerCase().includes(q) ||
        (record.intendedFor?.fullName || '').toLowerCase().includes(q) ||
        (record.intendedFor?.email || '').toLowerCase().includes(q) ||
        (record.officialRegistration?.officialRegistrationNumber && record.officialRegistration.officialRegistrationNumber.toLowerCase().includes(q))
      );

      const matchesStatus = statusFilter === 'all' || record.status === statusFilter;
      const matchesWorkType = workTypeFilter === 'all' || record.workType === workTypeFilter;

      return matchesSearch && matchesStatus && matchesWorkType;
    });
  }, [records, searchQuery, statusFilter, workTypeFilter]);

  // If not super admin, show strict authorization screen
  if (!isAuthorized) {
    return (
      <div className="p-8 bg-red-950/40 border-2 border-red-800 rounded-3xl text-center space-y-4 max-w-2xl mx-auto my-12">
        <div className="w-16 h-16 bg-red-900/60 text-red-400 rounded-2xl flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white font-display">Super Admin Restricted Access</h2>
        <p className="text-sm text-red-200">
          The <strong>Copyright Registration & Certificate Management System</strong> is strictly restricted to the Super Administrator accounts:
        </p>
        <div className="p-3 bg-slate-950 border border-red-900/80 rounded-xl font-mono text-xs font-bold text-amber-400 inline-block space-y-1">
          {SUPER_ADMIN_EMAILS.map(email => <div key={email}>{email}</div>)}
        </div>
        <p className="text-xs text-slate-400">
          Your current account ({user?.email || 'Unauthenticated'}) is not authorized to open, view, or generate copyright certificates.
        </p>
      </div>
    );
  }

  // Open Wizard immediately for new record, then sync next server doc number asynchronously
  const handleOpenNewWizard = () => {
    const provisionalDocNo = calculateLowestAvailableDocNumber(records);
    setEditingRecordId(null);
    setWizardError(null);
    setChangeSummary('');
    setFormData({
      documentNumber: provisionalDocNo,
      intendedFor: {
        fullName: '',
        email: '',
        phone: '',
        country: 'Nigeria',
        address: '',
        roleRelationship: 'Copyright Owner'
      },
      workTitle: '',
      workType: 'Music',
      workDescription: '',
      copyrightOwner: '',
      authorCreator: '',
      dateCreated: new Date().toISOString().split('T')[0],
      dateFirstPublished: '',
      publicationPlatform: 'Direct / Original Release',
      originalUrl: '',
      youtubeUrl: '',
      countryJurisdiction: 'Nigeria',
      officialRegistration: {
        hasOfficialRegistration: false,
        competentAuthority: 'Nigerian Copyright Commission (NCC)',
        officialRegistrationNumber: '',
        registrationDate: '',
        officialCertificateReference: '',
        officialVerificationUrl: '',
        jurisdiction: ''
      },
      evidenceFiles: [],
      status: 'Active'
    });
    setWizardStep(1);
    setIsWizardOpen(true);

    generateNextDocNumber(user)
      .then(serverDocNo => {
        if (serverDocNo && serverDocNo !== provisionalDocNo) {
          setFormData(prev => (prev.id ? prev : { ...prev, documentNumber: serverDocNo }));
        }
      })
      .catch(() => {});
  };

  // Open Wizard for editing
  const handleOpenEditWizard = (record: CopyrightRecord) => {
    setEditingRecordId(record.id);
    setWizardError(null);
    setChangeSummary('');
    setFormData(JSON.parse(JSON.stringify(record)));
    setWizardStep(1);
    setIsWizardOpen(true);
  };

  // Save Wizard
  const handleSaveRecord = async () => {
    const missingStep1: string[] = [];
    if (!formData.intendedFor?.fullName?.trim()) missingStep1.push('Intended Recipient Full Name');
    if (!formData.intendedFor?.email?.trim()) missingStep1.push('Intended Recipient Email');

    const missingStep2: string[] = [];
    if (!formData.workTitle?.trim()) missingStep2.push('Work Title');
    if (!formData.copyrightOwner?.trim()) missingStep2.push('Copyright Owner');

    if (missingStep1.length > 0 || missingStep2.length > 0) {
      const missingAll = [...missingStep1, ...missingStep2];
      const targetStep = missingStep1.length > 0 ? 1 : 2;
      setWizardStep(targetStep);
      const errMsg = `Please complete required fields before issuing: ${missingAll.join(', ')}.`;
      setWizardError(errMsg);
      setActionNotice({ type: 'error', message: errMsg });
      return;
    }

    try {
      setIsSaving(true);
      setWizardError(null);
      setActionNotice(null);
      const saved = await saveCopyrightRecord(
        formData,
        changeSummary || (editingRecordId ? 'Updated record metadata' : 'Initial certificate issuance'),
        user
      );
      setSearchQuery('');
      setStatusFilter('all');
      setWorkTypeFilter('all');
      setRecords(prev => {
        const filtered = prev.filter(r => r.id !== saved.id);
        const updated = [saved, ...filtered];
        updated.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        return updated;
      });
      setIsWizardOpen(false);
      setWizardError(null);
      setSelectedRecordForModal(saved);
      setIsCertificateModalOpen(true);
      setActionNotice({ type: 'success', message: `Saved copyright certificate ${saved.documentNumber}.` });
      await loadRecords(saved);
    } catch (err: any) {
      console.error('Failed to save copyright record:', err);
      const errMsg = err?.message || 'Error saving copyright record.';
      setWizardError(errMsg);
      setActionNotice({ type: 'error', message: errMsg });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Revoke
  const handleConfirmRevoke = async () => {
    if (!recordToRevoke) return;
    if (!revokeReason) {
      setActionNotice({ type: 'error', message: 'Please state a reason for revoking this certificate.' });
      return;
    }

    try {
      setIsRevoking(true);
      setActionNotice(null);
      await revokeCopyrightRecord(recordToRevoke.id, revokeReason, user);
      const docNo = recordToRevoke.documentNumber;
      setIsRevokeModalOpen(false);
      setRecordToRevoke(null);
      setRevokeReason('');
      setActionNotice({ type: 'success', message: `Certificate ${docNo} has been revoked.` });
      await loadRecords();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Error revoking certificate.' });
    } finally {
      setIsRevoking(false);
    }
  };

  // Handle Delete Certificate
  const handleConfirmDelete = async () => {
    if (!recordToDelete) return;
    try {
      setIsDeleting(true);
      setActionNotice(null);
      const docNo = recordToDelete.documentNumber;
      await deleteCopyrightRecord(recordToDelete.id, user);
      setIsDeleteModalOpen(false);
      setRecordToDelete(null);
      setActionNotice({ type: 'success', message: `Certificate ${docNo} permanently deleted from D1.` });
      await loadRecords();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Error deleting certificate.' });
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle Archive
  const handleArchive = async (record: CopyrightRecord) => {
    try {
      setActionNotice(null);
      await archiveCopyrightRecord(record.id, user);
      setActionNotice({ type: 'success', message: `Document ${record.documentNumber} archived.` });
      await loadRecords();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Error archiving record.' });
    }
  };

  // Quick PDF Download
  const handleQuickDownloadPdf = async (record: CopyrightRecord) => {
    try {
      const pdf = await generateCopyrightPdf(record);
      pdf.save(`Tonygists-Copyright-${record.documentNumber}.pdf`);
    } catch (err) {
      console.error(err);
      setActionNotice({ type: 'error', message: 'Error generating PDF.' });
    }
  };

  // Export records backup
  const handleExportJson = () => {
    const jsonStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(records, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute("href", jsonStr);
    dlAnchor.setAttribute("download", `Tonygists-Copyright-Backup-${new Date().toISOString().split('T')[0]}.json`);
    dlAnchor.click();
  };

  return (
    <div className="space-y-6 text-slate-100">
      
      {/* 1. SECTION HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white font-display">
                Copyright Registration & Certificate Management
              </h2>
              <p className="text-xs text-slate-400">
                Super Admin Module • Strictly Restricted to <span className="text-amber-400 font-mono">Authorized Administrators</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => loadRecords()}
            disabled={isLoading}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportJson}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export Backup</span>
          </button>

          <button
            onClick={handleOpenNewWizard}
            className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-bold rounded-xl text-xs shadow-lg transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Copyright Record</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-red-950/60 border border-red-700/80 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-red-200">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span>Failed to load copyright records from Cloudflare D1: {loadError}</span>
          </div>
          <button
            onClick={() => loadRecords()}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {actionNotice && (
        <div className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-xs border ${
          actionNotice.type === 'success'
            ? 'bg-emerald-950/50 border-emerald-600/60 text-emerald-200'
            : 'bg-red-950/60 border-red-700/80 text-red-200'
        }`}>
          <div className="flex items-center space-x-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            )}
            <span>{actionNotice.message}</span>
          </div>
          <button
            onClick={() => setActionNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. STATISTICAL METRICS OVERVIEW */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Total Records</span>
          <span className="text-2xl font-black text-white font-mono">{stats.total}</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider block">Official Regs</span>
          <span className="text-2xl font-black text-emerald-400 font-mono">{stats.officialCount}</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-purple-400 uppercase tracking-wider block">Active Docs</span>
          <span className="text-2xl font-black text-purple-400 font-mono">{stats.activeCount}</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-amber-400 uppercase tracking-wider block">Pending</span>
          <span className="text-2xl font-black text-amber-400 font-mono">{stats.pendingCount}</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-red-400 uppercase tracking-wider block">Revoked</span>
          <span className="text-2xl font-black text-red-400 font-mono">{stats.revokedCount}</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">This Month</span>
          <span className="text-2xl font-black text-amber-400 font-mono">+{stats.thisMonthCount}</span>
        </div>
      </div>

      {/* 3. SEARCH & FILTERS TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-900/80 border border-slate-800 rounded-2xl">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by Document No, Work Title, Owner, Recipient, Official Reg Number..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center space-x-1 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="bg-transparent text-slate-300 font-medium focus:outline-none cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Official Registration Supplied">Official Reg Supplied</option>
              <option value="Pending Verification">Pending Verification</option>
              <option value="Revoked">Revoked</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <div className="flex items-center space-x-1 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={workTypeFilter}
              onChange={e => setWorkTypeFilter(e.target.value)}
              className="bg-transparent text-slate-300 font-medium focus:outline-none cursor-pointer"
            >
              <option value="all">All Work Types</option>
              {WORK_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4. MAIN RECORDS TABLE */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Document No.</th>
                <th className="py-3.5 px-4">Work Information</th>
                <th className="py-3.5 px-4">Copyright Owner</th>
                <th className="py-3.5 px-4">Intended For</th>
                <th className="py-3.5 px-4">Date Created</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Certificate</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 font-mono animate-pulse">
                    Loading copyright records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No copyright records match your query. Click "Create Copyright Record" to issue one.
                  </td>
                </tr>
              ) : (
                filteredRecords.map(record => (
                  <tr key={record.id} className="hover:bg-slate-850/50 transition-colors">
                    
                    {/* Document Number & Version */}
                    <td className="py-3.5 px-4 font-mono font-bold text-amber-400">
                      <div>{record.documentNumber}</div>
                      <div className="text-[10px] text-slate-500 font-normal">v{record.version}</div>
                    </td>

                    {/* Work Title & Medium */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-white text-sm max-w-[200px] truncate" title={record.workTitle}>
                        {record.workTitle}
                      </div>
                      <div className="text-[10px] text-purple-400 flex items-center space-x-1">
                        <span>{record.workType}</span>
                        {record.officialRegistration?.hasOfficialRegistration && (
                          <span className="text-emerald-400 font-semibold">• Official Reg</span>
                        )}
                      </div>
                    </td>

                    {/* Owner */}
                    <td className="py-3.5 px-4 text-slate-300 font-medium">
                      {record.copyrightOwner}
                    </td>

                    {/* Intended For */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-200">{record.intendedFor?.fullName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{record.intendedFor?.email}</div>
                    </td>

                    {/* Date Created */}
                    <td className="py-3.5 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(record.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        record.status === 'Revoked'
                          ? 'bg-red-950 text-red-400 border border-red-800'
                          : record.status === 'Official Registration Supplied'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : record.status === 'Pending Verification'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-purple-950 text-purple-300 border border-purple-800'
                      }`}>
                        {record.status}
                      </span>
                    </td>

                    {/* Certificate Status Column */}
                    <td className="py-3.5 px-4 font-mono font-bold text-[11px]">
                      {record.certificate_status === 'GENERATED' || record.certificate_status === 'UPDATED' ? (
                        <div className="flex flex-col">
                          <span className={record.certificate_status === 'UPDATED' ? "text-sky-400 flex items-center gap-1" : "text-emerald-400 flex items-center gap-1"}>
                            {record.certificate_status === 'UPDATED' ? '✓ Updated' : '✓ Generated'}
                          </span>
                          {record.certificate_version > 1 && (
                            <span className="text-[9px] text-slate-500 font-normal">v{record.certificate_version}</span>
                          )}
                        </div>
                      ) : record.certificate_status === 'REVOKED' || record.status === 'Revoked' ? (
                        <span className="text-red-400 flex items-center gap-1">
                          ⚠ Revoked
                        </span>
                      ) : (
                        <span className="text-amber-500 flex items-center gap-1">
                          ⚠ Not Generated
                        </span>
                      )}
                    </td>

                    {/* Action Controls */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        
                        {/* VIEW Detail Modal */}
                        <button
                          onClick={() => {
                            setSelectedRecordForModal(record);
                            setIsCertificateModalOpen(true);
                          }}
                          className="p-1.5 bg-slate-800 hover:bg-purple-600 hover:text-white rounded-lg text-slate-300 transition-colors"
                          title="View Details & Certificate"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* EDIT Record */}
                        <button
                          onClick={() => handleOpenEditWizard(record)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition-colors"
                          title="Edit / New Version"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        {/* VIEW CERTIFICATE (Direct Open) */}
                        <a
                          href={`/api/copyright/certificate/${record.documentNumber}/view`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 bg-slate-800 hover:bg-emerald-600 hover:text-white rounded-lg text-slate-300 transition-colors inline-flex items-center justify-center"
                          title="View Certificate PDF File"
                        >
                          <Award className="w-4 h-4" />
                        </a>

                        {/* GENERATE CERTIFICATE / REGENERATE */}
                        <button
                          onClick={() => handleGenerateOrRegenerateCertificate(record)}
                          disabled={isProcessingCertificate === record.id}
                          className={`p-1.5 rounded-lg transition-colors ${
                            isProcessingCertificate === record.id
                              ? 'bg-purple-900 text-white animate-pulse'
                              : record.certificate_file_url
                              ? 'bg-slate-800 hover:bg-sky-600 hover:text-white text-slate-300'
                              : 'bg-amber-600/20 hover:bg-amber-600 hover:text-slate-950 text-amber-400 border border-amber-600/30'
                          }`}
                          title={record.certificate_file_url ? 'Regenerate Certificate' : 'Generate Certificate'}
                        >
                          {isProcessingCertificate === record.id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : record.certificate_file_url ? (
                            <RefreshCw className="w-4 h-4" />
                          ) : (
                            <FileCheck className="w-4 h-4" />
                          )}
                        </button>

                        {/* DOWNLOAD (Direct Attached PDF or Local PDF Generation fallback) */}
                        <a
                          href={`/api/copyright/certificate/${record.documentNumber}/download`}
                          className="p-1.5 bg-slate-800 hover:bg-amber-600 hover:text-slate-950 rounded-lg text-slate-300 transition-colors inline-flex items-center justify-center"
                          title="Download Certificate PDF"
                        >
                          <Download className="w-4 h-4" />
                        </a>

                        {/* PRINT (Triggers print inside the Certificate Modal) */}
                        <button
                          onClick={() => {
                            setSelectedRecordForModal(record);
                            setIsCertificateModalOpen(true);
                          }}
                          className="p-1.5 bg-slate-800 hover:bg-blue-600 hover:text-white rounded-lg text-slate-300 transition-colors"
                          title="Print Certificate (Opens Viewer)"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        {/* Revoke Option */}
                        {record.status !== 'Revoked' && (
                          <button
                            onClick={() => {
                              setRecordToRevoke(record);
                              setRevokeReason('');
                              setIsRevokeModalOpen(true);
                            }}
                            className="p-1.5 bg-slate-800 hover:bg-red-600 hover:text-white rounded-lg text-slate-400 hover:text-white transition-colors"
                            title="Revoke Certificate"
                          >
                            <ShieldAlert className="w-4 h-4" />
                          </button>
                        )}

                        {/* VERIFY Public Link */}
                        <a
                          href={`/copyright/verify/${record.documentNumber}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
                          title="Open Public Verification Link"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>

                        {/* Delete Certificate Option */}
                        <button
                          onClick={() => {
                            setRecordToDelete(record);
                            setIsDeleteModalOpen(true);
                          }}
                          className="p-1.5 bg-slate-800 hover:bg-rose-600 hover:text-white rounded-lg text-rose-400 hover:text-white transition-colors cursor-pointer"
                          title="Delete Certificate Permanently"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. MULTI-STEP CREATION & EDITING WIZARD MODAL */}
      {isWizardOpen && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/80 backdrop-blur-sm flex flex-col items-center justify-start sm:justify-center p-3 sm:p-5 pb-28 sm:pb-32">
          <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden text-xs flex flex-col max-h-[calc(100dvh-130px)] sm:max-h-[calc(100dvh-150px)] my-auto">
            
            {/* Wizard Header */}
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-950 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Award className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-white font-display">
                    {editingRecordId ? `Edit Copyright Record (Document No: ${formData.documentNumber})` : 'New Copyright Documentation Certificate'}
                  </h3>
                  <p className="text-[11px] text-slate-400">Step {wizardStep} of 5</p>
                </div>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/80 transition-colors"
                title="Close Form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Wizard Progress Steps Indicator */}
            <div className="shrink-0 grid grid-cols-5 bg-slate-950/60 border-b border-slate-800 text-center text-[10px] sm:text-xs font-semibold overflow-x-auto">
              {[
                { step: 1, label: '1. Intended For' },
                { step: 2, label: '2. Work Info' },
                { step: 3, label: '3. Official Reg' },
                { step: 4, label: '4. Evidence' },
                { step: 5, label: '5. Review & Issue' }
              ].map(s => (
                <button
                  key={s.step}
                  onClick={() => setWizardStep(s.step)}
                  className={`py-2.5 transition-colors border-b-2 whitespace-nowrap px-1 ${
                    wizardStep === s.step
                      ? 'border-purple-500 text-purple-400 bg-purple-950/20'
                      : wizardStep > s.step
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Wizard Step Content Container with Independent Scrolling and Safe Bottom Padding */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 pb-20 sm:pb-24">
              {wizardError && (
                <div className="p-3 bg-red-950/70 border border-red-600/80 rounded-xl flex items-start justify-between gap-2 text-xs text-red-200">
                  <div className="flex items-start space-x-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{wizardError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWizardError(null)}
                    className="text-red-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              
              {/* STEP 1: INTENDED FOR */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div className="p-3 bg-purple-950/30 border border-purple-800/60 rounded-xl text-slate-300 text-xs">
                    <span className="font-bold text-purple-300 block mb-1">Copyright Intended For:</span>
                    Enter the recipient details for whom this official documentation record is prepared.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Full Name / Organization *</label>
                      <input
                        type="text"
                        required
                        value={formData.intendedFor?.fullName || ''}
                        onChange={e => setFormData({
                          ...formData,
                          intendedFor: { ...formData.intendedFor!, fullName: e.target.value }
                        })}
                        placeholder="e.g. John Doe / Apex Media Ltd"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Email Address *</label>
                      <input
                        type="email"
                        required
                        value={formData.intendedFor?.email || ''}
                        onChange={e => {
                          const newEmail = e.target.value;
                          const currentName = formData.intendedFor?.fullName || '';
                          const detectedName = detectRecipientNameFromEmail(newEmail, currentName);
                          
                          setFormData({
                            ...formData,
                            intendedFor: { 
                              ...formData.intendedFor!, 
                              email: newEmail,
                              fullName: (!currentName || newEmail.includes('disputes+') || newEmail.includes('google.com') || newEmail.includes('youtube.com')) ? detectedName : currentName
                            }
                          });
                        }}
                        placeholder="recipient@example.com"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 font-mono text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Role / Relationship to Work</label>
                      <select
                        value={formData.intendedFor?.roleRelationship || 'Copyright Owner'}
                        onChange={e => setFormData({
                          ...formData,
                          intendedFor: { ...formData.intendedFor!, roleRelationship: e.target.value }
                        })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                      >
                        <option value="Copyright Owner">Copyright Owner</option>
                        <option value="Author / Creator">Author / Creator</option>
                        <option value="Licensee">Licensee</option>
                        <option value="Legal Representative">Legal Representative</option>
                        <option value="Publisher">Publisher</option>
                        <option value="Content Creator">Content Creator</option>
                        <option value="Production Studio">Production Studio</option>
                        <option value="Broadcaster / Distributor">Broadcaster / Distributor</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={formData.intendedFor?.phone || ''}
                        onChange={e => setFormData({
                          ...formData,
                          intendedFor: { ...formData.intendedFor!, phone: e.target.value }
                        })}
                        placeholder="+234 ..."
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Country</label>
                      <input
                        type="text"
                        value={formData.intendedFor?.country || ''}
                        onChange={e => setFormData({
                          ...formData,
                          intendedFor: { ...formData.intendedFor!, country: e.target.value }
                        })}
                        placeholder="e.g. Nigeria, United States, United Kingdom"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Physical / Business Address</label>
                      <input
                        type="text"
                        value={formData.intendedFor?.address || ''}
                        onChange={e => setFormData({
                          ...formData,
                          intendedFor: { ...formData.intendedFor!, address: e.target.value }
                        })}
                        placeholder="Street, City, State"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: COPYRIGHTED WORK INFORMATION */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-slate-300 font-semibold mb-1">Copyrighted Work Title *</label>
                      <input
                        type="text"
                        required
                        value={formData.workTitle || ''}
                        onChange={e => setFormData({ ...formData, workTitle: e.target.value })}
                        placeholder="e.g. Mountain of Fire PMCH Devotional Audio Track #4"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-bold focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Work Type / Medium *</label>
                      <select
                        value={formData.workType || 'Music'}
                        onChange={e => setFormData({ ...formData, workType: e.target.value as CopyrightWorkType })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                      >
                        {WORK_TYPES.map(t => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Jurisdiction / Country</label>
                      <input
                        type="text"
                        value={formData.countryJurisdiction || ''}
                        onChange={e => setFormData({ ...formData, countryJurisdiction: e.target.value })}
                        placeholder="e.g. Nigeria / International"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Copyright Owner *</label>
                      <input
                        type="text"
                        required
                        value={formData.copyrightOwner || ''}
                        onChange={e => setFormData({ ...formData, copyrightOwner: e.target.value })}
                        placeholder="Owner name or corporate legal entity"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Author / Creator *</label>
                      <input
                        type="text"
                        required
                        value={formData.authorCreator || ''}
                        onChange={e => setFormData({ ...formData, authorCreator: e.target.value })}
                        placeholder="Original composer, designer, writer"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Date Created *</label>
                      <input
                        type="date"
                        value={formData.dateCreated || ''}
                        onChange={e => setFormData({ ...formData, dateCreated: e.target.value })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Date First Published</label>
                      <input
                        type="date"
                        value={formData.dateFirstPublished || ''}
                        onChange={e => setFormData({ ...formData, dateFirstPublished: e.target.value })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Publication Platform</label>
                      <input
                        type="text"
                        value={formData.publicationPlatform || ''}
                        onChange={e => setFormData({ ...formData, publicationPlatform: e.target.value })}
                        placeholder="e.g. YouTube, Spotify, Website, Print"
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Status</label>
                      <select
                        value={formData.status || 'Active'}
                        onChange={e => setFormData({ ...formData, status: e.target.value as CopyrightDocumentStatus })}
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                      >
                        <option value="Active">Active</option>
                        <option value="Pending Verification">Pending Verification</option>
                        <option value="Official Registration Supplied">Official Registration Supplied</option>
                        <option value="Superseded">Superseded</option>
                        <option value="Revoked">Revoked</option>
                        <option value="Archived">Archived</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-slate-300 font-semibold mb-1">Original URL</label>
                      <input
                        type="url"
                        value={formData.originalUrl || ''}
                        onChange={e => setFormData({ ...formData, originalUrl: e.target.value })}
                        placeholder="https://..."
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 font-mono text-[11px]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-slate-300 font-semibold">YouTube Video URL (If applicable)</label>
                        <span className="text-[10px] text-slate-500">YouTube assesses claims under its own policies</span>
                      </div>
                      <input
                        type="url"
                        value={formData.youtubeUrl || ''}
                        onChange={e => setFormData({ ...formData, youtubeUrl: e.target.value })}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 font-mono text-[11px]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-slate-300 font-semibold">Infringing Content / Video URL</label>
                        <span className="text-[10px] text-slate-500">URL of alleged infringing video or re-upload</span>
                      </div>
                      <input
                        type="url"
                        value={formData.infringingUrl || ''}
                        onChange={e => setFormData({ ...formData, infringingUrl: e.target.value })}
                        placeholder="https://www.youtube.com/watch?v=... or https://..."
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 font-mono text-[11px]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-slate-300 font-semibold mb-1">Description / Summary of the Work</label>
                      <textarea
                        rows={3}
                        value={formData.workDescription || ''}
                        onChange={e => setFormData({ ...formData, workDescription: e.target.value })}
                        placeholder="Provide detailed description of the copyrighted creation, lyrics, code, design, or composition..."
                        className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 leading-relaxed"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: OFFICIAL REGISTRATION INFORMATION */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="p-3.5 bg-amber-950/30 border border-amber-700/60 rounded-xl text-amber-200 text-xs leading-relaxed space-y-1">
                    <div className="flex items-center space-x-1.5 font-bold text-amber-300">
                      <Award className="w-4 h-4" />
                      <span>Official Registration Disclosure</span>
                    </div>
                    <p>
                      Only record official registration details if the work has been genuinely registered with an official government or recognized copyright authority (e.g. NCC, USCO, UKIPO). Tonygists will never fabricate government seals or numbers.
                    </p>
                  </div>

                  <label className="flex items-center space-x-3 p-3 bg-slate-950 border border-slate-800 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.officialRegistration?.hasOfficialRegistration)}
                      onChange={e => setFormData({
                        ...formData,
                        officialRegistration: {
                          ...formData.officialRegistration!,
                          hasOfficialRegistration: e.target.checked
                        }
                      })}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-0"
                    />
                    <span className="font-bold text-slate-200">
                      Official Copyright Registration Certificate Has Been Obtained
                    </span>
                  </label>

                  {formData.officialRegistration?.hasOfficialRegistration && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Competent Authority *</label>
                        <select
                          value={formData.officialRegistration?.competentAuthority || 'Nigerian Copyright Commission (NCC)'}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, competentAuthority: e.target.value }
                          })}
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                        >
                          {COMPETENT_AUTHORITIES.map(a => (
                            <option key={a} value={a}>{a}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Official Registration Number *</label>
                        <input
                          type="text"
                          required
                          value={formData.officialRegistration?.officialRegistrationNumber || ''}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, officialRegistrationNumber: e.target.value }
                          })}
                          placeholder="e.g. NCC/LW/2026/98214"
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white font-mono focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Official Registration Date</label>
                        <input
                          type="date"
                          value={formData.officialRegistration?.registrationDate || ''}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, registrationDate: e.target.value }
                          })}
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Official Jurisdiction</label>
                        <input
                          type="text"
                          value={formData.officialRegistration?.jurisdiction || ''}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, jurisdiction: e.target.value }
                          })}
                          placeholder="e.g. Federal Republic of Nigeria"
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Official Certificate Ref / Code</label>
                        <input
                          type="text"
                          value={formData.officialRegistration?.officialCertificateReference || ''}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, officialCertificateReference: e.target.value }
                          })}
                          placeholder="Certificate barcode or reference ID"
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white font-mono focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">Official Registry Verification URL</label>
                        <input
                          type="url"
                          value={formData.officialRegistration?.officialVerificationUrl || ''}
                          onChange={e => setFormData({
                            ...formData,
                            officialRegistration: { ...formData.officialRegistration!, officialVerificationUrl: e.target.value }
                          })}
                          placeholder="https://copyright.gov.ng/verify/..."
                          className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white font-mono text-[11px] focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 4: EVIDENCE & SUPPORTING FILES */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 text-xs">
                    Attach supporting evidence such as source code repository links, raw masters, publication screenshots, contracts, receipts, or official certificate scans.
                  </div>

                  {/* Add Evidence Item Controls */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                    <h5 className="font-bold text-white text-xs">Add Supporting Evidence Item</h5>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <input
                          type="text"
                          id="evidence-title-input"
                          placeholder="Evidence title (e.g. Master Audio WAV)"
                          className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-white"
                        />
                      </div>
                      <div>
                        <select
                          id="evidence-type-input"
                          className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-white"
                        >
                          <option value="source_file">Original Source File</option>
                          <option value="contract">Contract / Agreement</option>
                          <option value="screenshot">Screenshot Evidence</option>
                          <option value="receipt">Registration Receipt</option>
                          <option value="licensing">Licensing Agreement</option>
                          <option value="url">External Link / URL</option>
                        </select>
                      </div>
                      <div>
                        <input
                          type="text"
                          id="evidence-url-input"
                          placeholder="URL or file reference"
                          className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-white"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const titleEl = document.getElementById('evidence-title-input') as HTMLInputElement;
                        const typeEl = document.getElementById('evidence-type-input') as HTMLSelectElement;
                        const urlEl = document.getElementById('evidence-url-input') as HTMLInputElement;
                        if (!titleEl.value) return;

                        const newItem: CopyrightEvidenceItem = {
                          id: `ev_${Date.now()}`,
                          title: titleEl.value,
                          type: typeEl.value as any,
                          externalUrl: urlEl.value || '',
                          uploadedAt: new Date().toISOString()
                        };

                        setFormData({
                          ...formData,
                          evidenceFiles: [...(formData.evidenceFiles || []), newItem]
                        });

                        titleEl.value = '';
                        urlEl.value = '';
                      }}
                      className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-xl text-xs"
                    >
                      + Add Evidence Entry
                    </button>
                  </div>

                  {/* List of current evidence items */}
                  {formData.evidenceFiles && formData.evidenceFiles.length > 0 && (
                    <div className="space-y-2">
                      <h6 className="font-bold text-slate-300 text-xs">Attached Evidence ({formData.evidenceFiles.length})</h6>
                      {formData.evidenceFiles.map((item, idx) => (
                        <div key={item.id || idx} className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                          <div>
                            <span className="font-bold text-white mr-2">{item.title}</span>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-slate-900 text-purple-400 rounded">
                              {item.type}
                            </span>
                            {item.externalUrl && (
                              <span className="text-[10px] text-slate-500 ml-2 font-mono">{item.externalUrl}</span>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              setFormData({
                                ...formData,
                                evidenceFiles: formData.evidenceFiles?.filter((_, i) => i !== idx)
                              });
                            }}
                            className="text-red-400 hover:text-red-300 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 5: REVIEW & ISSUE */}
              {wizardStep === 5 && (
                <div className="space-y-4">
                  {editingRecordId && (
                    <div className="p-3 bg-amber-950/40 border border-amber-800 rounded-xl">
                      <label className="block text-amber-300 font-bold mb-1">Reason for Revision / Change Summary *</label>
                      <input
                        type="text"
                        required
                        value={changeSummary}
                        onChange={e => setChangeSummary(e.target.value)}
                        placeholder="e.g. Updated recipient legal representation details / Added NCC Official Reg"
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                    <h5 className="font-bold text-amber-400 text-sm">Certificate Summary Review</h5>
                    
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div><span className="text-slate-400">Document No:</span> <strong className="text-white font-mono">{formData.documentNumber}</strong></div>
                      <div><span className="text-slate-400">Work Type:</span> <strong className="text-purple-400">{formData.workType}</strong></div>
                      <div><span className="text-slate-400">Work Title:</span> <strong className="text-white">{formData.workTitle}</strong></div>
                      <div><span className="text-slate-400">Owner:</span> <strong className="text-white">{formData.copyrightOwner}</strong></div>
                      <div><span className="text-slate-400">Intended For:</span> <strong className="text-white">{formData.intendedFor?.fullName}</strong></div>
                      <div><span className="text-slate-400">Recipient Email:</span> <strong className="text-white font-mono">{formData.intendedFor?.email}</strong></div>
                      <div><span className="text-slate-400">Official Reg:</span> <strong className={formData.officialRegistration?.hasOfficialRegistration ? 'text-emerald-400' : 'text-slate-500'}>
                        {formData.officialRegistration?.hasOfficialRegistration ? formData.officialRegistration.officialRegistrationNumber || 'Supplied' : 'Not Provided'}
                      </strong></div>
                      <div><span className="text-slate-400">Status:</span> <strong className="text-amber-400">{formData.status}</strong></div>
                    </div>
                  </div>

                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-[11px] leading-relaxed space-y-1.5">
                    <strong className="block text-amber-400 uppercase tracking-wider text-[10px]">
                      MANDATORY LEGAL NOTICE & AUTHORITY CLARIFICATION
                    </strong>
                    <p>
                      This document is issued by Tonygists as an independent record of copyright information supplied and maintained by the authorized administrator.
                    </p>
                    <p>
                      This document serves as a record of the information submitted to and maintained by Tonygists and may be presented as supporting documentation where appropriate.
                    </p>
                    <p>
                      The legal effect, evidentiary value, and acceptance of this document are subject to the applicable laws, policies, and requirements of the relevant country, platform, institution, or authority.
                    </p>
                  </div>
                </div>
              )}

            </div>

            {/* Wizard Navigation Footer */}
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-950 border-t border-slate-800">
              <button
                type="button"
                disabled={wizardStep === 1}
                onClick={() => setWizardStep(prev => prev - 1)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 font-semibold rounded-xl cursor-pointer"
              >
                Back
              </button>

              <div className="flex items-center space-x-2">
                {wizardStep < 5 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep(prev => prev + 1)}
                    className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-xl shadow cursor-pointer transition-colors"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveRecord}
                    className="flex items-center space-x-1.5 px-5 sm:px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl shadow cursor-pointer disabled:opacity-50 transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSaving ? 'Issuing...' : editingRecordId ? 'Save & Issue New Version' : 'Generate & Issue Certificate'}</span>
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 6. REVOCATION MODAL */}
      {isRevokeModalOpen && recordToRevoke && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-32">
          <div className="w-full max-w-md bg-slate-900 border border-red-900 rounded-3xl p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center space-x-2 text-red-500 font-bold text-sm">
              <ShieldAlert className="w-5 h-5" />
              <span>Revoke Copyright Certificate</span>
            </div>

            <p className="text-slate-300">
              You are about to revoke certificate <strong className="text-amber-400 font-mono">{recordToRevoke.documentNumber}</strong> for work <strong className="text-white">"{recordToRevoke.workTitle}"</strong>.
            </p>

            <div>
              <label className="block text-slate-400 font-semibold mb-1">Reason for Revocation *</label>
              <textarea
                rows={3}
                required
                value={revokeReason}
                onChange={e => setRevokeReason(e.target.value)}
                placeholder="Explain the legal or factual basis for revoking this certificate..."
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRevokeModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRevoking || !revokeReason}
                onClick={handleConfirmRevoke}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-xl shadow cursor-pointer"
              >
                {isRevoking ? 'Revoking...' : 'Confirm Revocation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. DELETE CONFIRMATION MODAL */}
      {isDeleteModalOpen && recordToDelete && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-32">
          <div className="w-full max-w-md bg-slate-900 border border-rose-900 rounded-3xl p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center space-x-2 text-rose-500 font-bold text-sm">
              <Trash2 className="w-5 h-5" />
              <span>Delete Copyright Certificate</span>
            </div>

            <p className="text-slate-300">
              Are you sure you want to permanently delete certificate <strong className="text-amber-400 font-mono">{recordToDelete.documentNumber}</strong> for work <strong className="text-white">"{recordToDelete.workTitle}"</strong>?
            </p>

            <div className="p-3 bg-rose-950/40 border border-rose-800/80 rounded-xl text-rose-200 text-[11px] space-y-1">
              <strong className="block text-rose-400 font-bold">Warning: Permanent Action</strong>
              <p>This will permanently remove the copyright certificate from the registry database and verification system. This action cannot be undone.</p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setRecordToDelete(null);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold rounded-xl shadow cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. CERTIFICATE VIEWER & PRINT / EMAIL MODAL */}
      {selectedRecordForModal && (
        <CopyrightCertificateModal
          record={selectedRecordForModal}
          isOpen={isCertificateModalOpen}
          user={user}
          onClose={() => {
            setIsCertificateModalOpen(false);
            setSelectedRecordForModal(null);
          }}
          onRefresh={() => loadRecords()}
        />
      )}

    </div>
  );
};
