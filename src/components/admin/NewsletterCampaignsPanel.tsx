import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Pause,
  Play,
  RotateCcw,
  Eye,
  Edit3,
  Users,
  FileBarChart2,
  ShieldAlert,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Send,
  Layers,
  Download,
  X,
  Loader2,
  GraduationCap,
  Mail,
  Trash2,
} from 'lucide-react';
import { CenteredViewportModal } from '../common/CenteredViewportModal';
import {
  fetchIndependentCampaigns,
  createIndependentCampaign,
  updateIndependentCampaign,
  startIndependentCampaign,
  pauseIndependentCampaign,
  resumeIndependentCampaign,
  retryIndependentCampaignFailed,
  deleteIndependentCampaign,
  fetchIndependentCampaignRecipients,
  fetchIndependentCampaignReports,
} from '../../lib/db';
import type {
  IndependentNewsletterCampaign,
  IndependentCampaignStatus,
  DailySendingQuotaState,
} from '../../lib/newsletterCampaigns';

interface NewsletterCampaignsPanelProps {
  openCreateNonce?: number;
  onCampaignsChanged?: () => void;
}

const STATUS_META: Record<IndependentCampaignStatus, { label: string; badgeClass: string }> = {
  draft: {
    label: 'Draft',
    badgeClass: 'bg-slate-800 text-slate-200 border-slate-600/60',
  },
  queued: {
    label: 'Queued',
    badgeClass: 'bg-sky-950/70 text-sky-300 border-sky-500/40',
  },
  sending: {
    label: 'Sending',
    badgeClass: 'bg-amber-950/70 text-amber-300 border-amber-500/40',
  },
  paused: {
    label: 'Paused',
    badgeClass: 'bg-orange-950/80 text-orange-300 border-orange-500/50',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-500/50',
  },
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAudienceLabel(mode: string): string {
  if (mode === 'specificEmail') return 'Selected Customer(s)';
  if (mode === 'education') return 'Education Institutions';
  if (mode === 'batch') return 'Batch Selection';
  return 'All Subscribers';
}

export const NewsletterCampaignsPanel: React.FC<NewsletterCampaignsPanelProps> = ({
  openCreateNonce = 0,
  onCampaignsChanged,
}) => {
  const [campaigns, setCampaigns] = useState<IndependentNewsletterCampaign[]>([]);
  const [dailyLimit, setDailyLimit] = useState<DailySendingQuotaState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | IndependentCampaignStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create / Edit modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<IndependentNewsletterCampaign | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formHeading, setFormHeading] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formCategory, setFormCategory] = useState('allUpdates');
  const [formSendMode, setFormSendMode] = useState<'specificEmail' | 'education' | 'entireAudience' | 'batch'>('specificEmail');
  const [formSpecificEmails, setFormSpecificEmails] = useState('');
  const [formBatchStart, setFormBatchStart] = useState('1');
  const [formBatchEnd, setFormBatchEnd] = useState('100');
  const [formBannerUrl, setFormBannerUrl] = useState('');
  const [formButtonLabel, setFormButtonLabel] = useState('');
  const [formButtonUrl, setFormButtonUrl] = useState('');
  const [isSubmittingEditor, setIsSubmittingEditor] = useState(false);

  // View Campaign modal
  const [viewingCampaign, setViewingCampaign] = useState<IndependentNewsletterCampaign | null>(null);

  // View Recipients modal
  const [recipientsCampaign, setRecipientsCampaign] = useState<IndependentNewsletterCampaign | null>(null);
  const [recipientsList, setRecipientsList] = useState<any[]>([]);
  const [recipientsPage, setRecipientsPage] = useState(1);
  const [recipientsTotalPages, setRecipientsTotalPages] = useState(1);
  const [recipientsTotal, setRecipientsTotal] = useState(0);
  const [recipientsStatus, setRecipientsStatus] = useState('all');
  const [recipientsSearch, setRecipientsSearch] = useState('');
  const [isLoadingRecipients, setIsLoadingRecipients] = useState(false);

  // View Reports modal
  const [reportsCampaign, setReportsCampaign] = useState<IndependentNewsletterCampaign | null>(null);
  const [reportsData, setReportsData] = useState<{ metrics: any; failures: any[]; history: any[]; csv: string } | null>(null);
  const [isLoadingReports, setIsLoadingReports] = useState(false);

  // Delete & bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTargets, setDeleteTargets] = useState<IndependentNewsletterCampaign[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadCampaigns = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);
    try {
      const data = await fetchIndependentCampaigns();
      setCampaigns(data.campaigns);
      setDailyLimit(data.dailyLimit);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load independent campaigns.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  // Auto-poll while any campaign is actively sending
  useEffect(() => {
    const hasSending = campaigns.some((c) => c.status === 'sending');
    if (!hasSending) return;
    const timer = window.setInterval(() => loadCampaigns(true), 2000);
    return () => window.clearInterval(timer);
  }, [campaigns, loadCampaigns]);

  const openCreateModal = useCallback(() => {
    setEditingDraft(null);
    setFormTitle('');
    setFormSubject('');
    setFormHeading('');
    setFormBody('');
    setFormCategory('allUpdates');
    setFormSendMode('specificEmail');
    setFormSpecificEmails('');
    setFormBatchStart('1');
    setFormBatchEnd('100');
    setFormBannerUrl('');
    setFormButtonLabel('');
    setFormButtonUrl('');
    setIsEditorOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateNonce > 0) {
      openCreateModal();
    }
  }, [openCreateNonce, openCreateModal]);

  const openEditDraftModal = (campaign: IndependentNewsletterCampaign) => {
    setEditingDraft(campaign);
    setFormTitle(campaign.title || '');
    setFormSubject(campaign.subject || '');
    setFormHeading(campaign.heading || '');
    setFormBody(campaign.body || '');
    setFormCategory(campaign.category || 'allUpdates');
    setFormSendMode(campaign.sendToMode || 'specificEmail');
    setFormSpecificEmails(campaign.specificRecipientEmail || '');
    setFormBannerUrl(campaign.bannerUrl || '');
    setFormButtonLabel(campaign.buttonLabel || '');
    setFormButtonUrl(campaign.buttonUrl || '');
    setIsEditorOpen(true);
  };

  const handleSaveCampaign = async (mode: 'draft' | 'queue' | 'sendNow') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!formSubject.trim() || !formBody.trim()) {
      setErrorMsg('Please enter both an email subject and message body.');
      return;
    }
    if (formSendMode === 'specificEmail' && !formSpecificEmails.trim()) {
      setErrorMsg('Please enter at least one recipient email address.');
      return;
    }
    setIsSubmittingEditor(true);
    try {
      if (editingDraft) {
        await updateIndependentCampaign(editingDraft.id, {
          title: formTitle.trim() || formSubject.trim(),
          subject: formSubject.trim(),
          heading: formHeading.trim() || formSubject.trim(),
          body: formBody.trim(),
          category: formCategory,
          bannerUrl: formBannerUrl.trim() || null,
          buttonLabel: formButtonLabel.trim() || null,
          buttonUrl: formButtonUrl.trim() || null,
          updateAudience: true,
          sendToMode: formSendMode,
          specificRecipientEmails: formSpecificEmails.trim(),
        });
        if (mode === 'sendNow') {
          await startIndependentCampaign(editingDraft.id);
          setSuccessMsg(`Draft "${formTitle.trim() || formSubject.trim()}" started independently.`);
        } else {
          setSuccessMsg(`Draft "${formTitle.trim() || formSubject.trim()}" updated.`);
        }
      } else {
        const res = await createIndependentCampaign({
          title: formTitle.trim() || formSubject.trim(),
          subject: formSubject.trim(),
          heading: formHeading.trim() || formSubject.trim(),
          body: formBody.trim(),
          bannerUrl: formBannerUrl.trim() || null,
          buttonLabel: formButtonLabel.trim() || null,
          buttonUrl: formButtonUrl.trim() || null,
          category: formCategory,
          sendToMode: formSendMode,
          specificRecipientEmails: formSendMode === 'specificEmail' ? formSpecificEmails.trim() : undefined,
          batchStart: formSendMode === 'batch' ? Number(formBatchStart || 1) : undefined,
          batchEnd: formSendMode === 'batch' ? Number(formBatchEnd || 100) : undefined,
          saveAsDraft: mode === 'draft',
          startImmediately: mode === 'sendNow',
        });
        setSuccessMsg(res.message);
      }
      setIsEditorOpen(false);
      await loadCampaigns(true);
      onCampaignsChanged?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save campaign.');
    } finally {
      setIsSubmittingEditor(false);
    }
  };

  const handleScopedAction = async (
    campaign: IndependentNewsletterCampaign,
    action: 'start' | 'pause' | 'resume' | 'retry'
  ) => {
    setActionBusyId(campaign.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      let msg = '';
      if (action === 'start') msg = (await startIndependentCampaign(campaign.id)).message;
      else if (action === 'pause') msg = (await pauseIndependentCampaign(campaign.id)).message;
      else if (action === 'resume') msg = (await resumeIndependentCampaign(campaign.id)).message;
      else if (action === 'retry') msg = (await retryIndependentCampaignFailed(campaign.id)).message;
      setSuccessMsg(msg);
      await loadCampaigns(true);
      onCampaignsChanged?.();
    } catch (err: any) {
      setErrorMsg(err?.message || `Action failed for campaign "${campaign.title}".`);
    } finally {
      setActionBusyId(null);
    }
  };

  const toggleSelectCampaign = (campaignId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(campaignId)) next.delete(campaignId);
      else next.add(campaignId);
      return next;
    });
  };

  const requestDeleteCampaigns = (targets: IndependentNewsletterCampaign[]) => {
    if (targets.length === 0) return;
    setErrorMsg(null);
    setDeleteTargets(targets);
  };

  const confirmDeleteCampaigns = async () => {
    if (deleteTargets.length === 0 || isDeleting) return;
    setIsDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const results = await Promise.allSettled(
        deleteTargets.map((target) => deleteIndependentCampaign(target.id))
      );
      const deletedIdSet = new Set<string>();
      const errors: string[] = [];
      results.forEach((res, idx) => {
        const target = deleteTargets[idx];
        if (res.status === 'fulfilled') {
          deletedIdSet.add(target.id);
        } else {
          errors.push(`${target.title || target.id}: ${res.reason?.message || 'Delete failed'}`);
        }
      });

      if (deletedIdSet.size > 0) {
        setCampaigns((prev) => prev.filter((c) => !deletedIdSet.has(c.id)));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          deletedIdSet.forEach((id) => next.delete(id));
          return next;
        });
        if (viewingCampaign && deletedIdSet.has(viewingCampaign.id)) setViewingCampaign(null);
        if (recipientsCampaign && deletedIdSet.has(recipientsCampaign.id)) setRecipientsCampaign(null);
        if (reportsCampaign && deletedIdSet.has(reportsCampaign.id)) setReportsCampaign(null);
        setSuccessMsg(
          deletedIdSet.size === 1
            ? 'Campaign deleted permanently.'
            : `${deletedIdSet.size} campaigns deleted permanently.`
        );
        onCampaignsChanged?.();
        await loadCampaigns(true);
      }

      if (errors.length > 0) {
        setErrorMsg(`Could not delete ${errors.length} item(s): ${errors.join('; ')}`);
      }
      setDeleteTargets([]);
    } finally {
      setIsDeleting(false);
    }
  };

  const loadRecipientsPage = useCallback(async (campaignId: string, page: number, status: string, search: string) => {
    setIsLoadingRecipients(true);
    try {
      const data = await fetchIndependentCampaignRecipients(campaignId, { page, limit: 25, status, search });
      setRecipientsList(data.recipients);
      setRecipientsPage(data.pagination.page);
      setRecipientsTotalPages(data.pagination.totalPages);
      setRecipientsTotal(data.pagination.total);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load campaign recipients.');
    } finally {
      setIsLoadingRecipients(false);
    }
  }, []);

  const openRecipientsModal = (campaign: IndependentNewsletterCampaign) => {
    setRecipientsCampaign(campaign);
    setRecipientsStatus('all');
    setRecipientsSearch('');
    setRecipientsPage(1);
    loadRecipientsPage(campaign.id, 1, 'all', '');
  };

  const openReportsModal = async (campaign: IndependentNewsletterCampaign) => {
    setReportsCampaign(campaign);
    setReportsData(null);
    setIsLoadingReports(true);
    try {
      const data = await fetchIndependentCampaignReports(campaign.id);
      setReportsData({ metrics: data.metrics, failures: data.failures, history: data.history, csv: data.csv });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load campaign delivery report.');
    } finally {
      setIsLoadingReports(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!reportsData?.csv || !reportsCampaign) return;
    const blob = new Blob([reportsData.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campaign-report-${reportsCampaign.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const pausedCampaigns = useMemo(() => campaigns.filter((c) => c.status === 'paused'), [campaigns]);
  const counts = useMemo(() => {
    return {
      all: campaigns.length,
      paused: campaigns.filter((c) => c.status === 'paused').length,
      sending: campaigns.filter((c) => c.status === 'sending').length,
      queued: campaigns.filter((c) => c.status === 'queued').length,
      draft: campaigns.filter((c) => c.status === 'draft').length,
      completed: campaigns.filter((c) => c.status === 'completed').length,
      failed: campaigns.filter((c) => c.status === 'failed').length,
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return `${c.id} ${c.title} ${c.subject} ${c.sendToMode}`.toLowerCase().includes(q);
    });
  }, [campaigns, statusFilter, searchQuery]);

  const allFilteredSelected =
    filteredCampaigns.length > 0 && filteredCampaigns.every((c) => selectedIds.has(c.id));

  const selectedCampaignObjects = useMemo(
    () => campaigns.filter((c) => selectedIds.has(c.id)),
    [campaigns, selectedIds]
  );

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredCampaigns.forEach((c) => next.delete(c.id));
      } else {
        filteredCampaigns.forEach((c) => next.add(c.id));
      }
      return next;
    });
  };

  const quotaPct = useMemo(() => {
    if (!dailyLimit || !dailyLimit.dailyLimit || dailyLimit.dailyLimit <= 0) return 0;
    return Math.min(100, Math.round((dailyLimit.sentCount / dailyLimit.dailyLimit) * 100));
  }, [dailyLimit]);

  return (
    <div className="space-y-5">
      {/* Header Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h4 className="text-white text-sm font-bold tracking-wide uppercase">
              Independent Newsletter Campaigns
            </h4>
            <p className="text-slate-400 text-xs mt-1 max-w-2xl">
              Create and send separate campaigns to single customers, Education recipients, batches, or all subscribers without resetting or interfering with any paused campaign.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadCampaigns(true)}
            disabled={isRefreshing}
            className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-rose-400' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-extrabold tracking-wide uppercase flex items-center gap-2 cursor-pointer shadow-md shadow-rose-600/25 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Newsletter Campaign</span>
          </button>
        </div>
      </div>

      {/* Preserved Paused Campaign Alert */}
      {pausedCampaigns.length > 0 && (
        <div className="bg-orange-950/40 border border-orange-500/40 rounded-2xl p-4 space-y-2">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-orange-200 text-xs font-bold uppercase tracking-wide">
                {pausedCampaigns.length === 1
                  ? '1 Paused Campaign Is Protected & Waiting to Resume'
                  : `${pausedCampaigns.length} Paused Campaigns Are Protected & Waiting to Resume`}
              </p>
              <p className="text-orange-100/80 text-xs">
                Creating or sending a new independent campaign will never reset, delete, or modify the queue or delivery progress of paused campaigns below.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {pausedCampaigns.map((pc) => (
                  <span
                    key={pc.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-orange-500/30 text-[11px] text-orange-200 font-mono"
                  >
                    <Pause className="w-3 h-3 text-orange-400" />
                    <span className="font-sans font-semibold text-white truncate max-w-[180px]">{pc.title}</span>
                    <span>· {pc.processedCount}/{pc.eligibleCount} ({pc.progressPct}%) · {pc.pendingCount} pending</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shared Daily Sending Limit Meter */}
      {dailyLimit && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <Mail className="w-3.5 h-3.5 text-sky-400" />
              <span>Shared Daily Sending Usage ({dailyLimit.dateKey} UTC)</span>
              {dailyLimit.providerQuotaHit && (
                <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-500/40 text-[10px] uppercase">
                  Limit Reached
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Shared across all campaigns. Starting a new campaign never resets this counter.
            </p>
          </div>
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="text-right">
              <div className="text-xs font-mono font-bold text-white">
                {dailyLimit.sentCount}
                {dailyLimit.dailyLimit > 0 ? ` / ${dailyLimit.dailyLimit}` : ' sent today'}
              </div>
              {dailyLimit.dailyLimit > 0 && (
                <div className="text-[10px] text-slate-400">
                  {dailyLimit.remainingCount} remaining
                </div>
              )}
            </div>
            {dailyLimit.dailyLimit > 0 && (
              <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    dailyLimit.limitReached ? 'bg-rose-500' : quotaPct > 80 ? 'bg-amber-400' : 'bg-sky-500'
                  }`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Feedback Messages */}
      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xl flex items-center justify-between gap-2 text-xs text-rose-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-200">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'all', label: `All (${counts.all})` },
            { id: 'paused', label: `Paused (${counts.paused})` },
            { id: 'sending', label: `Sending (${counts.sending})` },
            { id: 'queued', label: `Queued (${counts.queued})` },
            { id: 'draft', label: `Draft (${counts.draft})` },
            { id: 'completed', label: `Completed (${counts.completed})` },
            { id: 'failed', label: `Failed (${counts.failed})` },
          ] as Array<{ id: 'all' | IndependentCampaignStatus; label: string }>).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                statusFilter === f.id
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[230px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search campaign ID, title, subject..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
          />
        </div>
      </div>

      {/* Bulk Select / Delete Bar */}
      {!isLoading && filteredCampaigns.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-900/50 border border-slate-800/80 rounded-xl">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 font-semibold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAllFiltered}
              className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-950 accent-rose-600 cursor-pointer"
            />
            <span>
              {allFilteredSelected
                ? `All ${filteredCampaigns.length} shown selected`
                : `Select all shown (${filteredCampaigns.length})`}
            </span>
          </label>
          {selectedCampaignObjects.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => requestDeleteCampaigns(selectedCampaignObjects)}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedCampaignObjects.length})</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Campaign Cards Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-slate-400 text-xs gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
          <span>Loading campaigns...</span>
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <Layers className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-slate-300 text-sm font-semibold">No matching campaigns yet</p>
          <p className="text-slate-500 text-xs max-w-md mx-auto">
            Click <strong className="text-white">+ CREATE NEW NEWSLETTER CAMPAIGN</strong> to send an independent newsletter to a single customer, Education subscribers, or another audience.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredCampaigns.map((c) => {
            const meta = STATUS_META[c.status] || STATUS_META.queued;
            const busy = actionBusyId === c.id;
            const isLegacyBroadcast = c.sourceType === 'legacy_broadcast';
            const isLegacyScheduled = c.sourceType === 'legacy_scheduled';
            const canPause = c.status === 'sending' || c.status === 'queued';
            const canResume = c.status === 'paused' && !isLegacyScheduled && c.pendingCount > 0;
            const canStart = (c.status === 'draft' || c.status === 'queued') && !isLegacyBroadcast && !isLegacyScheduled;
            const canEditDraft = c.status === 'draft' && c.sourceType === 'independent';
            const canRetryFailed = c.failedCount > 0 && !isLegacyScheduled;

            return (
              <div
                key={c.id}
                className={`bg-slate-900/80 border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  c.status === 'paused'
                    ? 'border-orange-500/40'
                    : c.status === 'sending'
                      ? 'border-amber-500/40'
                      : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="space-y-3">
                  {/* Top row: Title & status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(c.id)}
                        onChange={() => toggleSelectCampaign(c.id)}
                        aria-label={`Select ${c.title}`}
                        className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-950 accent-rose-600 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700 text-[10px] text-slate-300 font-semibold">
                            {isLegacyBroadcast ? 'Preserved Broadcast' : isLegacyScheduled ? 'Scheduled' : 'Independent'}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono truncate max-w-[160px]" title={c.id}>
                            {c.id}
                          </span>
                        </div>
                        <h5 className="text-white text-sm font-bold truncate" title={c.title}>
                          {c.title}
                        </h5>
                      <p className="text-slate-400 text-xs truncate mt-0.5" title={c.subject}>
                        Subject: {c.subject}
                      </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-mono font-bold text-white leading-none">
                        {c.progressPct}%
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {c.processedCount}/{c.eligibleCount}
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        c.status === 'paused'
                          ? 'bg-orange-400'
                          : c.status === 'completed'
                            ? 'bg-emerald-500'
                            : c.status === 'failed'
                              ? 'bg-rose-500'
                              : 'bg-sky-500'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, c.progressPct))}%` }}
                    />
                  </div>

                  {/* Counters Grid */}
                  <div className="grid grid-cols-5 gap-2 text-center">
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg py-2 px-1">
                      <div className="text-xs font-mono font-bold text-white">{c.eligibleCount}</div>
                      <div className="text-[10px] text-slate-400">Eligible</div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg py-2 px-1">
                      <div className="text-xs font-mono font-bold text-emerald-400">{c.sentCount}</div>
                      <div className="text-[10px] text-slate-400">Sent</div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg py-2 px-1">
                      <div className="text-xs font-mono font-bold text-amber-300">{c.pendingCount}</div>
                      <div className="text-[10px] text-slate-400">Pending</div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg py-2 px-1">
                      <div className="text-xs font-mono font-bold text-rose-400">{c.failedCount}</div>
                      <div className="text-[10px] text-slate-400">Failed</div>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg py-2 px-1">
                      <div className="text-xs font-mono font-bold text-slate-300">{c.excludedCount}</div>
                      <div className="text-[10px] text-slate-400">Excluded</div>
                    </div>
                  </div>

                  {/* Meta line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Audience: <strong className="text-slate-200">{formatAudienceLabel(c.sendToMode)}</strong></span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      {formatDateTime(c.lastActivityAt)}
                    </span>
                  </div>

                  {c.pausedReason === 'daily_limit' && c.status === 'paused' && (
                    <div className="text-[11px] text-orange-200 bg-orange-950/50 border border-orange-500/30 rounded-lg px-2.5 py-1.5">
                      Paused due to daily email sending limit. Queue ({c.pendingCount}) preserved for resumption.
                    </div>
                  )}
                  {c.lastError && c.status !== 'completed' && c.pausedReason !== 'daily_limit' && (
                    <div className="text-[11px] text-rose-200 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5 truncate" title={c.lastError}>
                      {c.lastError}
                    </div>
                  )}
                </div>

                {/* Scoped Per-Campaign Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setViewingCampaign(c)}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Campaign</span>
                  </button>

                  {canEditDraft && (
                    <button
                      type="button"
                      onClick={() => openEditDraftModal(c)}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Draft</span>
                    </button>
                  )}

                  {canStart && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleScopedAction(c, 'start')}
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Start Sending</span>
                    </button>
                  )}

                  {canPause && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleScopedAction(c, 'pause')}
                      className="px-2.5 py-1.5 bg-orange-600/90 hover:bg-orange-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>Pause Sending</span>
                    </button>
                  )}

                  {canResume && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleScopedAction(c, 'resume')}
                      className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Resume Sending</span>
                    </button>
                  )}

                  {canRetryFailed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleScopedAction(c, 'retry')}
                      className="px-2.5 py-1.5 bg-rose-600/90 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                      <span>Retry Failed Emails ({c.failedCount})</span>
                    </button>
                  )}

                  {!isLegacyScheduled && (
                    <button
                      type="button"
                      onClick={() => openRecipientsModal(c)}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>View Recipients</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openReportsModal(c)}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileBarChart2 className="w-3.5 h-3.5" />
                    <span>View Delivery Reports</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy || isDeleting}
                    onClick={() => requestDeleteCampaigns([c])}
                    className="ml-auto px-2.5 py-1.5 bg-rose-950/70 hover:bg-rose-600 border border-rose-500/40 text-rose-300 hover:text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                    title="Delete this campaign permanently"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT CAMPAIGN MODAL */}
      <CenteredViewportModal
        isOpen={isEditorOpen}
        onClose={() => !isSubmittingEditor && setIsEditorOpen(false)}
        title={editingDraft ? `Edit Draft: ${editingDraft.title}` : 'Create New Newsletter Campaign'}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 p-1">
          {pausedCampaigns.length > 0 && !editingDraft && (
            <div className="p-3 bg-orange-950/40 border border-orange-500/40 rounded-xl text-[11px] text-orange-100 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
              <span>
                Your {pausedCampaigns.length} paused campaign(s) remain untouched and ready to resume at their exact stopped position. This new campaign runs completely independently.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Campaign Title *</label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g., VIP Customer Follow-Up"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Category</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
              >
                <option value="allUpdates">All Updates</option>
                <option value="techNews">Tech News</option>
                <option value="promotions">Promotions</option>
                <option value="education">Education</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Email Subject *</label>
            <input
              type="text"
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value)}
              placeholder="Enter email subject line..."
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Recipient Selection *</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                { id: 'specificEmail', label: 'Customer(s)', icon: Mail },
                { id: 'education', label: 'Education', icon: GraduationCap },
                { id: 'entireAudience', label: 'All Subscribers', icon: Users },
                { id: 'batch', label: 'Batch Range', icon: Layers },
              ] as const).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormSendMode(opt.id)}
                    className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      formSendMode === opt.id
                        ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {formSendMode === 'specificEmail' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Recipient Email Address(es) * <span className="text-slate-500 font-normal">(1 email or comma/newline separated)</span>
              </label>
              <textarea
                rows={2}
                value={formSpecificEmails}
                onChange={(e) => setFormSpecificEmails(e.target.value)}
                placeholder="customer@example.com"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>
          )}

          {formSendMode === 'batch' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Batch Start (#)</label>
                <input
                  type="number"
                  min={1}
                  value={formBatchStart}
                  onChange={(e) => setFormBatchStart(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Batch End (#)</label>
                <input
                  type="number"
                  min={1}
                  value={formBatchEnd}
                  onChange={(e) => setFormBatchEnd(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Email Heading (Optional)</label>
            <input
              type="text"
              value={formHeading}
              onChange={(e) => setFormHeading(e.target.value)}
              placeholder="Defaults to subject if left blank"
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Email Content (HTML or plain text) *</label>
            <textarea
              rows={5}
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              placeholder="Write your newsletter message here..."
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={formBannerUrl}
              onChange={(e) => setFormBannerUrl(e.target.value)}
              placeholder="Banner URL (optional)"
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
            <input
              type="text"
              value={formButtonLabel}
              onChange={(e) => setFormButtonLabel(e.target.value)}
              placeholder="Button label (optional)"
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
            <input
              type="text"
              value={formButtonUrl}
              onChange={(e) => setFormButtonUrl(e.target.value)}
              placeholder="Button URL (optional)"
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              disabled={isSubmittingEditor}
              onClick={() => setIsEditorOpen(false)}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmittingEditor}
              onClick={() => handleSaveCampaign('draft')}
              className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Save Draft
            </button>
            {!editingDraft && (
              <button
                type="button"
                disabled={isSubmittingEditor}
                onClick={() => handleSaveCampaign('queue')}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Save to Queue
              </button>
            )}
            <button
              type="button"
              disabled={isSubmittingEditor}
              onClick={() => handleSaveCampaign('sendNow')}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmittingEditor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{editingDraft ? 'Save & Start Sending' : 'Create & Send Now'}</span>
            </button>
          </div>
        </div>
      </CenteredViewportModal>

      {/* VIEW CAMPAIGN MODAL */}
      <CenteredViewportModal
        isOpen={Boolean(viewingCampaign)}
        onClose={() => setViewingCampaign(null)}
        title={viewingCampaign ? viewingCampaign.title : 'Campaign Details'}
        maxWidth="max-w-xl"
      >
        {viewingCampaign && (
          <div className="space-y-4 text-xs text-slate-200">
            <div className="grid grid-cols-2 gap-3 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div><span className="text-slate-400">Campaign ID:</span> <span className="font-mono text-white">{viewingCampaign.id}</span></div>
              <div><span className="text-slate-400">Status:</span> <span className="font-bold uppercase text-white">{viewingCampaign.status}</span></div>
              <div><span className="text-slate-400">Audience:</span> <span>{formatAudienceLabel(viewingCampaign.sendToMode)}</span></div>
              <div><span className="text-slate-400">Progress:</span> <span className="font-mono">{viewingCampaign.processedCount}/{viewingCampaign.eligibleCount} ({viewingCampaign.progressPct}%)</span></div>
              <div><span className="text-slate-400">Created:</span> <span>{formatDateTime(viewingCampaign.createdAt)}</span></div>
              <div><span className="text-slate-400">Last Activity:</span> <span>{formatDateTime(viewingCampaign.lastActivityAt)}</span></div>
            </div>
            <div>
              <p className="text-slate-400 font-bold mb-1">Subject</p>
              <p className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white">{viewingCampaign.subject}</p>
            </div>
            <div>
              <p className="text-slate-400 font-bold mb-1">Message Preview</p>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 max-h-60 overflow-y-auto whitespace-pre-wrap text-slate-300">
                {viewingCampaign.body || '(No message content recorded)'}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => requestDeleteCampaigns([viewingCampaign])}
                className="px-3.5 py-2 bg-rose-950/80 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Campaign</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingCampaign(null)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </CenteredViewportModal>

      {/* VIEW RECIPIENTS MODAL */}
      <CenteredViewportModal
        isOpen={Boolean(recipientsCampaign)}
        onClose={() => setRecipientsCampaign(null)}
        title={recipientsCampaign ? `Recipients — ${recipientsCampaign.title}` : 'Campaign Recipients'}
        maxWidth="max-w-3xl"
      >
        {recipientsCampaign && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2 justify-between">
              <div className="flex flex-wrap gap-1.5">
                {['all', 'pending', 'sent', 'failed', 'suppressed'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setRecipientsStatus(st);
                      loadRecipientsPage(recipientsCampaign.id, 1, st, recipientsSearch);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                      recipientsStatus === st ? 'bg-rose-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={recipientsSearch}
                  onChange={(e) => setRecipientsSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadRecipientsPage(recipientsCampaign.id, 1, recipientsStatus, recipientsSearch);
                  }}
                  placeholder="Filter email..."
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => loadRecipientsPage(recipientsCampaign.id, 1, recipientsStatus, recipientsSearch)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Filter
                </button>
              </div>
            </div>

            {isLoadingRecipients ? (
              <div className="py-10 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                <span>Loading recipients...</span>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Email</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Message ID / Error</th>
                      <th className="py-2 px-3">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {recipientsList.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-slate-500">No recipients match this filter.</td></tr>
                    ) : (
                      recipientsList.map((r, idx) => (
                        <tr key={r.id || idx} className="hover:bg-slate-900/40">
                          <td className="py-2 px-3 font-mono text-slate-500">{r.serialNumber || ((recipientsPage - 1) * 25 + idx + 1)}</td>
                          <td className="py-2 px-3 text-white font-mono">{r.email}</td>
                          <td className="py-2 px-3 capitalize font-bold text-slate-200">{r.status}</td>
                          <td className="py-2 px-3 text-slate-400 max-w-[220px] truncate" title={r.lastError || r.resendMessageId || ''}>
                            {r.lastError ? <span className="text-rose-300">{r.lastError}</span> : (r.resendMessageId || '—')}
                          </td>
                          <td className="py-2 px-3 text-slate-400">{formatDateTime(r.sentAt || r.updatedAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{recipientsTotal} recipient(s)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={recipientsPage <= 1}
                  onClick={() => loadRecipientsPage(recipientsCampaign.id, recipientsPage - 1, recipientsStatus, recipientsSearch)}
                  className="px-2.5 py-1 bg-slate-800 rounded disabled:opacity-40 cursor-pointer text-white"
                >
                  Prev
                </button>
                <span className="font-mono">Page {recipientsPage} / {recipientsTotalPages}</span>
                <button
                  type="button"
                  disabled={recipientsPage >= recipientsTotalPages}
                  onClick={() => loadRecipientsPage(recipientsCampaign.id, recipientsPage + 1, recipientsStatus, recipientsSearch)}
                  className="px-2.5 py-1 bg-slate-800 rounded disabled:opacity-40 cursor-pointer text-white"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </CenteredViewportModal>

      {/* VIEW DELIVERY REPORTS MODAL */}
      <CenteredViewportModal
        isOpen={Boolean(reportsCampaign)}
        onClose={() => setReportsCampaign(null)}
        title={reportsCampaign ? `Delivery Report — ${reportsCampaign.title}` : 'Delivery Report'}
        maxWidth="max-w-2xl"
      >
        {reportsCampaign && (
          <div className="space-y-4">
            {isLoadingReports || !reportsData ? (
              <div className="py-10 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                <span>Generating delivery report...</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-white">{reportsData.metrics.totalRecipients}</div><div className="text-[10px] text-slate-400">Total</div></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-white">{reportsData.metrics.eligibleCount}</div><div className="text-[10px] text-slate-400">Eligible</div></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-emerald-400">{reportsData.metrics.sentCount}</div><div className="text-[10px] text-slate-400">Sent</div></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-amber-300">{reportsData.metrics.pendingCount}</div><div className="text-[10px] text-slate-400">Pending</div></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-rose-400">{reportsData.metrics.failedCount}</div><div className="text-[10px] text-slate-400">Failed</div></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5"><div className="text-sm font-mono font-bold text-slate-300">{reportsData.metrics.excludedCount}</div><div className="text-[10px] text-slate-400">Excluded</div></div>
                </div>

                {reportsData.failures.length > 0 && (
                  <div className="space-y-2">
                    <h6 className="text-xs font-bold text-rose-300">Failed / Bounced Recipients ({reportsData.failures.length})</h6>
                    <div className="max-h-40 overflow-y-auto border border-slate-800 rounded-xl divide-y divide-slate-800/70">
                      {reportsData.failures.map((f, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-white">{f.email}</span>
                          <span className="text-rose-300 truncate max-w-[280px]" title={f.error}>{f.error}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h6 className="text-xs font-bold text-slate-200">Sending History</h6>
                  <div className="max-h-44 overflow-y-auto border border-slate-800 rounded-xl divide-y divide-slate-800/70">
                    {(reportsData.history || []).length === 0 ? (
                      <div className="p-3 text-xs text-slate-500">No history events recorded yet.</div>
                    ) : (
                      reportsData.history.map((h: any, idx: number) => (
                        <div key={h.id || idx} className="px-3 py-2 flex items-start justify-between gap-3 text-[11px]">
                          <div>
                            <span className="font-bold text-white uppercase">{h.action}</span>
                            {h.note && <span className="text-slate-400 ml-2">{h.note}</span>}
                          </div>
                          <span className="text-slate-500 shrink-0">{formatDateTime(h.timestamp)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download CSV Report</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </CenteredViewportModal>

      {/* DELETE CONFIRMATION MODAL */}
      <CenteredViewportModal
        isOpen={deleteTargets.length > 0}
        onClose={() => !isDeleting && setDeleteTargets([])}
        title={deleteTargets.length === 1 ? 'Delete Campaign Permanently?' : `Delete ${deleteTargets.length} Campaigns Permanently?`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-slate-200">
          <div className="p-3 bg-rose-950/50 border border-rose-500/40 rounded-xl flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-rose-200">
                This action cannot be undone.
              </p>
              <p className="text-rose-100/80">
                {deleteTargets.length === 1
                  ? 'This campaign record and its recipient/report history will be permanently removed from the database.'
                  : `These ${deleteTargets.length} campaign records and their recipient/report history will be permanently removed from the database.`}
              </p>
              {deleteTargets.some((t) => t.status === 'sending' || t.status === 'queued') && (
                <p className="text-amber-300 font-semibold pt-1">
                  Active sending will stop immediately for any queued or in-progress campaign selected.
                </p>
              )}
            </div>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1.5 bg-slate-900/70 border border-slate-800 rounded-xl p-2.5">
            {deleteTargets.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 text-[11px] py-1 px-1.5 rounded bg-slate-950/70 border border-slate-800/70">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{t.title || t.subject}</div>
                  <div className="text-[10px] font-mono text-slate-500 truncate">{t.id}</div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] uppercase font-bold text-slate-300 shrink-0">
                  {t.status}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteTargets([])}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={confirmDeleteCampaigns}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{isDeleting ? 'Deleting...' : 'Delete Permanently'}</span>
            </button>
          </div>
        </div>
      </CenteredViewportModal>
    </div>
  );
};
