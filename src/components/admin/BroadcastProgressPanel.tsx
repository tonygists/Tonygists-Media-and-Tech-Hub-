import React, { useState, useMemo } from 'react';
import {
  Send,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Pause,
  Play,
  Square,
  RotateCcw,
  Search,
  Copy,
  Check,
  RefreshCw,
  Mail,
  ShieldCheck,
  AlertCircle,
  Download,
  History,
  Zap,
  Timer
} from 'lucide-react';
import { buildNewsletterReportCsv } from '../../lib/newsletterHelpers';
import { CenteredViewportModal } from '../common/CenteredViewportModal';

export type BroadcastRecipientStatus =
  | 'Queued'
  | 'Processing'
  | 'Sending'
  | 'Accepted by Resend'
  | 'Delivered'
  | 'Delivery delayed'
  | 'Bounced'
  | 'Complained'
  | 'Failed'
  | 'Suppressed';

export type BroadcastJobStatus =
  | 'Preparing'
  | 'Queued'
  | 'Sending'
  | 'Paused'
  | 'Completed'
  | 'Completed with Errors'
  | 'Failed';

export interface BroadcastRecipient {
  id: string;
  email: string;
  serialNumber?: number;
  status: BroadcastRecipientStatus;
  resendMessageId?: string;
  attempts: number;
  lastError?: string;
  sentAt?: string;
  deliveredAt?: string;
  updatedAt: string;
}

export interface BroadcastJob {
  id: string;
  campaignId: string;
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  category: string;
  sendToMode: 'entireAudience' | 'specificEmail' | 'batch' | 'education';
  status: BroadcastJobStatus;
  totalRecipients: number;
  totalCandidatesCount?: number;
  eligibleCount?: number;
  unsubscribedExcludedCount?: number;
  preExcludedCount?: number;
  processedCount: number;
  acceptedCount: number;
  deliveredCount: number;
  delayedCount: number;
  bouncedCount: number;
  complainedCount?: number;
  failedCount: number;
  suppressedCount: number;
  pendingCount: number;
  currentEmail?: string;
  currentPosition?: number;
  startTime: string;
  completionTime?: string;
  lastUpdatedAt: string;
  errorMessage?: string;
  processingCount?: number;
  sendingRatePerMin?: number;
  estimatedRemainingSeconds?: number | null;
  deliveryMode?: string;
  batchSizeUsed?: number;
  rateLimitHits?: number;
  currentWave?: number;
  recipientsPaginated?: boolean;
  recipientsTotalCount?: number;
  recipientsFilteredCount?: number;
  recipientsPage?: number;
  recipientsPageSize?: number;
  recipientsTotalPages?: number;
  recipients?: BroadcastRecipient[];
}

export interface BroadcastHistorySummary {
  id: string;
  subject: string;
  status: BroadcastJobStatus | string;
  totalRecipients: number;
  acceptedCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  startTime: string;
  completionTime?: string;
  sendToMode?: string;
}

export interface BroadcastRecipientQuery {
  page: number;
  status: 'all' | 'accepted' | 'delivered' | 'failed' | 'pending' | 'suppressed';
  search: string;
}

interface BroadcastProgressPanelProps {
  broadcast: BroadcastJob | null;
  broadcastHistory?: BroadcastHistorySummary[];
  onSelectBroadcast?: (broadcastId: string) => Promise<void> | void;
  onRefresh: () => void;
  onPause: (broadcastId: string) => Promise<void>;
  onResume: (broadcastId: string) => Promise<void>;
  onCancel: (broadcastId: string) => Promise<void>;
  onRetryFailed: (broadcastId: string) => Promise<void>;
  onExportCsv?: (broadcastId: string) => Promise<void> | void;
  onRecipientsQueryChange?: (query: BroadcastRecipientQuery) => void;
  isActionLoading?: boolean;
}

export const BroadcastProgressPanel: React.FC<BroadcastProgressPanelProps> = ({
  broadcast,
  broadcastHistory = [],
  onSelectBroadcast,
  onRefresh,
  onPause,
  onResume,
  onCancel,
  onRetryFailed,
  onExportCsv,
  onRecipientsQueryChange,
  isActionLoading = false
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'accepted' | 'delivered' | 'failed' | 'pending' | 'suppressed'>('all');
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const pageSize = 25;

  const updateRecipientQuery = (next: Partial<BroadcastRecipientQuery>) => {
    const merged: BroadcastRecipientQuery = {
      page: next.page ?? page,
      status: next.status ?? statusFilter,
      search: next.search ?? recipientSearch,
    };
    if (next.page !== undefined) setPage(next.page);
    if (next.status !== undefined) setStatusFilter(next.status);
    if (next.search !== undefined) setRecipientSearch(next.search);
    if (onRecipientsQueryChange) {
      onRecipientsQueryChange(merged);
    }
  };

  const recipients = useMemo(() => {
    return broadcast?.recipients || [];
  }, [broadcast?.recipients]);

  const firstFailureDetail = useMemo(() => {
    return broadcast?.errorMessage || recipients.find((r) => r?.lastError)?.lastError || '';
  }, [broadcast?.errorMessage, recipients]);

  const isQueueStalled = useMemo(() => {
    if (!broadcast) return false;
    if (broadcast.status !== 'Sending' && broadcast.status !== 'Queued') return false;
    if ((broadcast.pendingCount || 0) <= 0) return false;
    if (!broadcast.lastUpdatedAt) return true;
    const ageMs = Date.now() - new Date(broadcast.lastUpdatedAt).getTime();
    if (Number.isNaN(ageMs)) return true;
    const neverStarted = (broadcast.processedCount || 0) === 0 && Number((broadcast as any).chunkNumber || 0) === 0;
    return neverStarted ? ageMs > 10000 : ageMs > 25000;
  }, [broadcast]);

  const isServerPaginated = Boolean(broadcast?.recipientsPaginated);

  const filteredRecipients = useMemo(() => {
    if (isServerPaginated) return recipients;
    let list = recipients;
    if (recipientSearch.trim()) {
      const q = recipientSearch.trim().toLowerCase();
      list = list.filter(r => r.email.toLowerCase().includes(q) || (r.resendMessageId && r.resendMessageId.toLowerCase().includes(q)));
    }
    if (statusFilter === 'accepted') {
      list = list.filter(r => r.status === 'Accepted by Resend' || r.status === 'Delivered');
    } else if (statusFilter === 'delivered') {
      list = list.filter(r => r.status === 'Delivered');
    } else if (statusFilter === 'failed') {
      list = list.filter(r => r.status === 'Failed' || r.status === 'Bounced' || r.status === 'Complained');
    } else if (statusFilter === 'pending') {
      list = list.filter(r => r.status === 'Queued' || r.status === 'Processing' || r.status === 'Sending');
    } else if (statusFilter === 'suppressed') {
      list = list.filter(r => r.status === 'Suppressed');
    }
    return list;
  }, [recipients, recipientSearch, statusFilter, isServerPaginated]);

  const paginatedRecipients = useMemo(() => {
    if (isServerPaginated) return recipients;
    const start = (page - 1) * pageSize;
    return filteredRecipients.slice(start, start + pageSize);
  }, [filteredRecipients, recipients, page, pageSize, isServerPaginated]);

  if (!broadcast) return null;

  const processed = broadcast.processedCount || 0;
  const total = broadcast.totalRecipients || 0;
  const progressPercent = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : (broadcast.status === 'Completed' ? 100 : 0);
  const complainedCount = broadcast.complainedCount || 0;
  const unsubscribedExcludedCount =
    broadcast.unsubscribedExcludedCount ??
    ((broadcast.preExcludedCount || 0) + (broadcast.suppressedCount || 0));
  const totalCandidatesCount =
    broadcast.totalCandidatesCount ??
    (total + (broadcast.preExcludedCount || 0));
  const eligibleSubscribersCount =
    broadcast.eligibleCount ??
    Math.max(0, total - (broadcast.suppressedCount || 0));
  const processingNowCount = broadcast.processingCount ?? (broadcast.status === 'Sending' && broadcast.pendingCount > 0 ? 1 : 0);
  const sendingRatePerMin = Math.max(0, Number(broadcast.sendingRatePerMin || 0));
  const estimatedRemainingSeconds = broadcast.estimatedRemainingSeconds;

  const formatEta = (seconds?: number | null) => {
    if ((broadcast.pendingCount || 0) === 0 || broadcast.status === 'Completed') return 'Done';
    if (broadcast.status === 'Paused') return 'Paused';
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return 'Calculating...';
    if (seconds < 60) return `~${Math.ceil(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    if (mins < 60) return `~${mins}m ${secs}s`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `~${hrs}h ${remMins}m`;
  };

  const totalRecipientsInRegistry = isServerPaginated
    ? Number(broadcast.recipientsTotalCount ?? total)
    : recipients.length;
  const filteredTotalCount = isServerPaginated
    ? Number(broadcast.recipientsFilteredCount ?? filteredRecipients.length)
    : filteredRecipients.length;
  const activePageSize = isServerPaginated
    ? Number(broadcast.recipientsPageSize || pageSize)
    : pageSize;
  const totalPages = isServerPaginated
    ? Math.max(1, Number(broadcast.recipientsTotalPages || Math.ceil(filteredTotalCount / activePageSize) || 1))
    : Math.max(1, Math.ceil(filteredRecipients.length / pageSize) || 1);

  const handleExportCsv = async () => {
    try {
      setIsExporting(true);
      if (isServerPaginated && onExportCsv) {
        await onExportCsv(broadcast.id);
        return;
      }
      if (!broadcast.recipients?.length && onExportCsv) {
        await onExportCsv(broadcast.id);
        return;
      }
      const csv = buildNewsletterReportCsv(broadcast.recipients || [], {
        campaignId: broadcast.campaignId || broadcast.id,
        subject: broadcast.subject,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `broadcast-report-${broadcast.campaignId || broadcast.id}-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export CSV report:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyMessageId = (id: string) => {
    try {
      navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy message ID:', err);
    }
  };

  // Format timestamps cleanly
  const formatTime = (iso?: string) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
      return iso;
    }
  };

  // Status Badge Rendering
  const renderStatusBadge = (status: BroadcastJobStatus) => {
    switch (status) {
      case 'Preparing':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />
            <span>Preparing Recipients</span>
          </span>
        );
      case 'Queued':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            <span>Queued in Durable Buffer</span>
          </span>
        );
      case 'Sending':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/40 shadow-sm shadow-rose-950/50">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span>Sending In Progress (Live)</span>
          </span>
        );
      case 'Paused':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <Pause className="w-3.5 h-3.5 text-amber-400" />
            <span>Broadcast Paused</span>
          </span>
        );
      case 'Completed':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Broadcast Completed</span>
          </span>
        );
      case 'Completed with Errors':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Completed with Errors</span>
          </span>
        );
      case 'Failed':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3.5 h-3.5 text-rose-400" />
            <span>Broadcast Failed</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-300">
            <span>{status}</span>
          </span>
        );
    }
  };

  const renderRecipientStatusPill = (status: BroadcastRecipientStatus) => {
    switch (status) {
      case 'Delivered':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1 w-max">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span>Delivered</span>
          </span>
        );
      case 'Accepted by Resend':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center space-x-1 w-max">
            <Send className="w-3 h-3 text-cyan-400" />
            <span>Accepted by Resend</span>
          </span>
        );
      case 'Processing':
      case 'Sending':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center space-x-1 w-max">
            <RefreshCw className="w-3 h-3 text-rose-400 animate-spin" />
            <span>{status}</span>
          </span>
        );
      case 'Delivery delayed':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center space-x-1 w-max">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>Delivery delayed</span>
          </span>
        );
      case 'Bounced':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/15 text-orange-400 border border-orange-500/30 flex items-center space-x-1 w-max">
            <AlertTriangle className="w-3 h-3 text-orange-400" />
            <span>Bounced</span>
          </span>
        );
      case 'Complained':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center space-x-1 w-max">
            <AlertTriangle className="w-3 h-3 text-purple-400" />
            <span>Complained</span>
          </span>
        );
      case 'Failed':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center space-x-1 w-max">
            <XCircle className="w-3 h-3 text-rose-400" />
            <span>Failed</span>
          </span>
        );
      case 'Suppressed':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 flex items-center space-x-1 w-max">
            <AlertCircle className="w-3 h-3 text-slate-400" />
            <span>Suppressed</span>
          </span>
        );
      case 'Queued':
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800/80 text-slate-400 border border-slate-700 flex items-center space-x-1 w-max">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>Queued</span>
          </span>
        );
    }
  };

  return (
    <div className="p-3.5 sm:p-6 bg-slate-950 border-2 border-rose-500/40 rounded-2xl space-y-5 sm:space-y-6 shadow-2xl relative overflow-hidden text-left min-w-0">
      {/* Background ambient gradient glow */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-rose-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* Top Header Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-4 relative z-10 min-w-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded font-mono text-[10px] font-bold uppercase tracking-wider">
              {broadcast.deliveryMode === 'resend_batch'
                ? `Resend Batch API (${broadcast.batchSizeUsed || 50}/wave)`
                : broadcast.deliveryMode === 'parallel_individual'
                ? 'Parallel Dispatch Engine'
                : 'Resend Durable Dispatch Engine'}
            </span>
            <span className="px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-400 rounded font-mono text-[10px] break-all">
              ID: {broadcast.id}
            </span>
            <span className="px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-300 rounded font-mono text-[10px]">
              Category: {broadcast.category}
            </span>
            {Number(broadcast.rateLimitHits || 0) > 0 && (
              <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded font-mono text-[10px]">
                Rate-limit auto-throttled ({broadcast.rateLimitHits})
              </span>
            )}
          </div>
          <h3 className="text-white text-base sm:text-lg font-bold font-display flex items-start gap-2 min-w-0">
            <Mail className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <span className="break-words min-w-0">Broadcast: {broadcast.subject || 'Untitled Broadcast'}</span>
          </h3>
          {broadcast.heading && (
            <p className="text-xs text-slate-400 mt-0.5 break-words">Heading: {broadcast.heading}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto w-full md:w-auto">
          {broadcastHistory.length > 0 && onSelectBroadcast && (
            <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 max-w-full">
              <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={broadcast.id}
                onChange={(e) => onSelectBroadcast(e.target.value)}
                className="bg-transparent text-xs font-mono text-slate-200 focus:outline-none cursor-pointer max-w-[190px]"
                aria-label="Switch newsletter campaign history"
              >
                {!broadcastHistory.some(h => h.id === broadcast.id) && (
                  <option value={broadcast.id} className="bg-slate-900 text-white">
                    Current: {broadcast.subject || broadcast.id}
                  </option>
                )}
                {broadcastHistory.map(item => (
                  <option key={item.id} value={item.id} className="bg-slate-900 text-white">
                    {item.subject || item.id} ({item.acceptedCount}/{item.totalRecipients})
                  </option>
                ))}
              </select>
            </div>
          )}
          {renderStatusBadge(broadcast.status)}
          {(broadcast.status === 'Paused' || isQueueStalled || (broadcast.status === 'Failed' && broadcast.pendingCount > 0)) && (
            <button
              type="button"
              onClick={() => onResume(broadcast.id)}
              disabled={isActionLoading}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 shadow-sm disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Resume</span>
            </button>
          )}
          {broadcast.status === 'Sending' && (
            <button
              type="button"
              onClick={() => onPause(broadcast.id)}
              disabled={isActionLoading}
              className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExporting}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-bold text-slate-200 hover:text-white transition-colors cursor-pointer inline-flex items-center space-x-1.5 disabled:opacity-50"
            title="Export recipient delivery report as CSV"
          >
            <Download className={`w-3.5 h-3.5 text-emerald-400 ${isExporting ? 'animate-pulse' : ''}`} />
            <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isActionLoading}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Refresh broadcast status"
          >
            <RefreshCw className={`w-4 h-4 ${isActionLoading ? 'animate-spin text-rose-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Surface Dispatch Errors & Stalled Queue Recovery Banners */}
      {firstFailureDetail && (broadcast.status === 'Failed' || broadcast.status === 'Completed with Errors' || broadcast.failedCount > 0) && (
        <div className="p-4 bg-rose-950/50 border border-rose-500/40 rounded-xl flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-start space-x-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-rose-200 uppercase tracking-wider">Resend Dispatch Error Detected</p>
              <p className="text-xs text-rose-100/90 leading-relaxed break-words">{firstFailureDetail}</p>
            </div>
          </div>
          {broadcast.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => onResume(broadcast.id)}
              disabled={isActionLoading}
              className="shrink-0 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Resume Remaining
            </button>
          )}
        </div>
      )}

      {isQueueStalled && (
        <div className="p-4 bg-amber-950/40 border border-amber-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
          <div className="flex items-start space-x-2.5">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-amber-200 uppercase tracking-wider">Queue Waiting for Worker Continuation</p>
              <p className="text-xs text-amber-100/80">
                Dispatch progress has not synced recently ({broadcast.pendingCount.toLocaleString()} recipients remaining). Auto-recovery is running, or click Resume Dispatch Now to continue from the last processed recipient without duplicates.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onResume(broadcast.id)}
            disabled={isActionLoading}
            className="shrink-0 px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Resume Dispatch Now</span>
          </button>
        </div>
      )}

      {/* Primary Live Progress Counter & Bar */}
      <div className="bg-slate-900/90 border border-slate-800 p-3.5 sm:p-5 rounded-2xl space-y-4 relative z-10 shadow-inner">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[11px] font-mono uppercase text-slate-400 font-bold tracking-wide">
                Emails Processed:
              </span>
              <span className="text-xl sm:text-2xl font-mono font-extrabold text-white whitespace-nowrap">
                <span className="text-rose-400">{processed.toLocaleString()}</span> of <span className="text-slate-300">{total.toLocaleString()}</span>
              </span>
            </div>
            {broadcast.status === 'Sending' && broadcast.currentEmail && (
              <p className="text-[11px] font-mono text-slate-400 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block shrink-0" />
                <span>Currently dispatching to: </span>
                <span className="text-rose-300 font-bold underline break-all select-all">{broadcast.currentEmail}</span>
              </p>
            )}
          </div>

          <div className="flex sm:block items-baseline justify-between sm:text-right sm:self-center">
            <span className="text-2xl sm:text-3xl font-mono font-black text-rose-400">
              {progressPercent}%
            </span>
            <span className="block text-[10px] font-mono uppercase text-slate-500">
              {broadcast.status === 'Completed' ? '100% Finalized' : 'Progress Rate'}
            </span>
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="w-full bg-slate-950 rounded-full h-3.5 p-0.5 border border-slate-800 overflow-hidden shadow-inner">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${
              broadcast.status === 'Completed'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                : broadcast.status === 'Paused'
                ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                : 'bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500'
            }`}
            style={{ width: `${Math.max(1, progressPercent)}%` }}
          />
        </div>

        {/* Live Speed, ETA & Active Processing Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="px-3 py-2 bg-slate-950/80 border border-slate-800/90 rounded-xl flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Sending Speed</span>
            </span>
            <span className="text-xs sm:text-sm font-mono font-bold text-amber-300 whitespace-nowrap">
              {sendingRatePerMin > 0 ? `${sendingRatePerMin.toLocaleString()} emails/min` : '—'}
            </span>
          </div>

          <div className="px-3 py-2 bg-slate-950/80 border border-slate-800/90 rounded-xl flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Est. Remaining</span>
            </span>
            <span className="text-xs sm:text-sm font-mono font-bold text-cyan-300 whitespace-nowrap">
              {formatEta(estimatedRemainingSeconds)}
            </span>
          </div>

          <div className="px-3 py-2 bg-slate-950/80 border border-slate-800/90 rounded-xl flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold flex items-center gap-1.5">
              <RefreshCw className={`w-3.5 h-3.5 text-rose-400 shrink-0 ${processingNowCount > 0 && broadcast.status === 'Sending' ? 'animate-spin' : ''}`} />
              <span>Processing Now</span>
            </span>
            <span className="text-xs sm:text-sm font-mono font-bold text-rose-300 whitespace-nowrap">
              {processingNowCount.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {unsubscribedExcludedCount > 0 && (
        <div className="p-3.5 bg-amber-950/35 border border-amber-500/35 rounded-xl flex items-start space-x-2.5 relative z-10">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100/90 leading-relaxed">
            <span className="font-bold text-amber-200 uppercase tracking-wider font-mono text-[10px] block">
              Global Unsubscribe Protection Active
            </span>
            <span>
              {unsubscribedExcludedCount.toLocaleString()} unsubscribed, bounced, or suppressed recipient{unsubscribedExcludedCount === 1 ? '' : 's'} automatically excluded from sending.
            </span>
          </div>
        </div>
      )}

      {/* Key Delivery Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 relative z-10">
        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-slate-400 font-bold">
            Total Recipients
          </span>
          <span className="text-lg font-mono font-extrabold text-white mt-1 block">
            {totalCandidatesCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Audience Scope</span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-sky-400 font-bold">
            Eligible Subscribers
          </span>
          <span className="text-lg font-mono font-extrabold text-sky-300 mt-1 block">
            {eligibleSubscribersCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Active Verified</span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-cyan-400 font-bold">
            Successfully Dispatched
          </span>
          <span className="text-lg font-mono font-extrabold text-cyan-300 mt-1 block">
            {broadcast.acceptedCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Accepted by Resend</span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-emerald-400 font-bold">
            Confirmed Delivered
          </span>
          <span className="text-lg font-mono font-extrabold text-emerald-300 mt-1 block">
            {broadcast.deliveredCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Via Resend Webhooks</span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-indigo-400 font-bold">
            Pending / In Queue
          </span>
          <span className="text-lg font-mono font-extrabold text-indigo-300 mt-1 block">
            {broadcast.pendingCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Awaiting Send</span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-rose-400 font-bold">
            Failed / Bounced
          </span>
          <span className="text-lg font-mono font-extrabold text-rose-300 mt-1 block">
            {(broadcast.failedCount + broadcast.bouncedCount + complainedCount).toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {broadcast.failedCount} fail, {broadcast.bouncedCount} bounce{broadcast.delayedCount > 0 ? `, ${broadcast.delayedCount} delay` : ''}
          </span>
        </div>

        <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
          <span className="block text-[10px] font-mono uppercase text-amber-400 font-bold">
            Unsubscribed / Excluded
          </span>
          <span className="text-lg font-mono font-extrabold text-amber-300 mt-1 block">
            {unsubscribedExcludedCount.toLocaleString()}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Opt-Out Protected</span>
        </div>
      </div>

      {/* Timestamp Audit Strip & Controls */}
      <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-bold">Start Time</span>
            <span className="text-slate-300">{formatTime(broadcast.startTime)}</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-bold">Completion Time</span>
            <span className="text-slate-300">
              {broadcast.completionTime ? formatTime(broadcast.completionTime) : '— In Progress —'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px] uppercase font-bold">Last Database Sync</span>
            <span className="text-rose-400 font-bold">{formatTime(broadcast.lastUpdatedAt)}</span>
          </div>
        </div>

        {/* Action Controls: Pause, Resume, Cancel, Retry */}
        <div className="flex flex-wrap items-center gap-2">
          {broadcast.status === 'Sending' && (
            <button
              type="button"
              onClick={() => onPause(broadcast.id)}
              disabled={isActionLoading}
              className="px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause Broadcast</span>
            </button>
          )}

          {(broadcast.status === 'Paused' || isQueueStalled || (broadcast.status === 'Failed' && broadcast.pendingCount > 0)) && (
            <button
              type="button"
              onClick={() => onResume(broadcast.id)}
              disabled={isActionLoading}
              className="px-3.5 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isQueueStalled ? 'Resume Stalled Broadcast' : 'Resume Broadcast'}</span>
            </button>
          )}

          {(broadcast.status === 'Sending' || broadcast.status === 'Paused' || broadcast.status === 'Queued') && (
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              disabled={isActionLoading}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-500/40 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Cancel Broadcast</span>
            </button>
          )}

          {(broadcast.failedCount > 0 || broadcast.bouncedCount > 0) &&
            broadcast.status !== 'Sending' && (
              <button
                type="button"
                onClick={() => onRetryFailed(broadcast.id)}
                disabled={isActionLoading}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer shadow-md shadow-rose-950/40 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Failed Recipients ({broadcast.failedCount + broadcast.bouncedCount})</span>
              </button>
            )}
        </div>
      </div>

      {/* Recipient-Level Audit Trail Table */}
      <div className="space-y-3 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-850 pb-2">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-rose-500" />
            <h4 className="text-white text-xs font-bold uppercase tracking-wider font-mono">
              Recipient-Level Audit Table ({filteredTotalCount.toLocaleString()})
            </h4>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search recipient email..."
                value={recipientSearch}
                onChange={e => updateRecipientQuery({ search: e.target.value, page: 1 })}
                className="bg-slate-900 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono w-full sm:w-60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1 text-[10px] font-mono w-full sm:w-auto">
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'all', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'all' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({totalRecipientsInRegistry.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'accepted', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'accepted' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Accepted ({broadcast.acceptedCount.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'delivered', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'delivered' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Delivered ({broadcast.deliveredCount.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'failed', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'failed' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Failed ({(broadcast.failedCount + broadcast.bouncedCount).toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'pending', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'pending' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Pending ({broadcast.pendingCount.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ status: 'suppressed', page: 1 })}
                className={`px-2 py-1 rounded cursor-pointer ${
                  statusFilter === 'suppressed' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Excluded ({(broadcast.suppressedCount || 0).toLocaleString()})
              </button>
            </div>
          </div>
        </div>

        {/* The Audit Table */}
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-900/40">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="bg-slate-900/80 text-slate-400 border-b border-slate-800 text-[10px] uppercase font-bold">
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Recipient Email</th>
                <th className="py-2.5 px-3">Sending Status</th>
                <th className="py-2.5 px-3">Resend Email ID</th>
                <th className="py-2.5 px-3">Attempts</th>
                <th className="py-2.5 px-3">Diagnostics / Error</th>
                <th className="py-2.5 px-3">Timestamp</th>
              </tr>
            </thead>
              <tbody className="divide-y divide-slate-850">
              {paginatedRecipients.length > 0 ? (
                paginatedRecipients.map((rec, idx) => {
                  const serial = rec.serialNumber || ((page - 1) * pageSize + idx + 1);
                  return (
                    <tr key={rec.id || rec.email} className="hover:bg-slate-900/70 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 font-bold">{serial}</td>
                      <td className="py-2.5 px-3 text-white font-medium">
                        <span className="select-all break-all">{rec.email}</span>
                      </td>
                      <td className="py-2.5 px-3">{renderRecipientStatusPill(rec.status)}</td>
                      <td className="py-2.5 px-3">
                        {rec.resendMessageId ? (
                          <div className="flex items-center space-x-1.5">
                            <span className="text-[11px] text-slate-300 font-mono select-all">
                              {rec.resendMessageId.length > 18
                                ? rec.resendMessageId.substring(0, 18) + '...'
                                : rec.resendMessageId}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyMessageId(rec.resendMessageId!)}
                              className="p-1 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title="Copy Resend Message ID"
                            >
                              {copiedId === rec.resendMessageId ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-600 italic text-[11px]">Pending submission</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">{rec.attempts || 0}</td>
                      <td className="py-2.5 px-3">
                        {rec.lastError ? (
                          <span className="text-rose-400 text-[11px] block max-w-xs truncate" title={rec.lastError}>
                            {rec.lastError}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                        {formatTime(rec.deliveredAt || rec.sentAt || rec.updatedAt)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                    No recipients match the current search or filter query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs font-mono text-slate-400">
            <span>
              Showing {Math.min(filteredTotalCount, (page - 1) * activePageSize + 1)}–
              {Math.min(filteredTotalCount, page * activePageSize)} of {filteredTotalCount.toLocaleString()} recipients
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => updateRecipientQuery({ page: Math.max(1, page - 1) })}
                disabled={page <= 1}
                className="px-3 py-1 bg-slate-900 border border-slate-800 rounded-lg disabled:opacity-40 hover:text-white transition-colors cursor-pointer"
              >
                Previous
              </button>
              <span className="text-slate-300 font-bold">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => updateRecipientQuery({ page: Math.min(totalPages, page + 1) })}
                disabled={page >= totalPages}
                className="px-3 py-1 bg-slate-900 border border-slate-800 rounded-lg disabled:opacity-40 hover:text-white transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Confirmation Modal */}
      <CenteredViewportModal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        maxWidthClass="max-w-md"
      >
        <div className="bg-slate-900 border border-rose-500/30 rounded-2xl w-full p-6 space-y-4 shadow-2xl">
          <div className="flex items-center space-x-3 text-rose-500 border-b border-slate-800 pb-3">
            <AlertTriangle className="w-6 h-6 text-rose-500 shrink-0" />
            <h3 className="text-white font-bold text-base">Cancel Broadcast Dispatch?</h3>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Cancelling will permanently stop remaining unsent queued recipients ({broadcast.pendingCount} recipients).
            Emails already accepted or sent via Resend ({broadcast.acceptedCount} recipients) cannot be recalled.
          </p>

          <div className="flex items-center justify-end space-x-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowCancelConfirm(false)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer"
            >
              Keep Sending
            </button>
            <button
              type="button"
              onClick={async () => {
                setShowCancelConfirm(false);
                await onCancel(broadcast.id);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-all shadow-lg shadow-rose-950/50 flex items-center space-x-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Confirm Cancel</span>
            </button>
          </div>
        </div>
      </CenteredViewportModal>
    </div>
  );
};
