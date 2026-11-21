import React, { useState, useEffect, useMemo, Component, ErrorInfo } from 'react';
import {
  Layers,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Users,
  Eye,
  Clock,
  RotateCcw,
  Check,
  X,
  List,
  ShieldAlert,
  ArrowRight,
  Search,
  ChevronRight,
  Filter,
  CheckSquare,
  FileText,
  Calendar,
  Hash,
  Sparkles,
  Pause,
  Play
} from 'lucide-react';
import {
  NewsletterBatch,
  NewsletterBatchRecipient,
  NewsletterBatchJobProgress,
  NewsletterBatchState
} from '../../../types';
import {
  fetchNewsletterBatchState,
  prepareNewsletterBatch,
  startNewsletterBatchJob,
  fetchBatchJobStatus,
  fetchNewsletterBatchHistory,
  fetchNewsletterBatchDetail,
  retryFailedBatchRecipients,
  pauseNewsletterBatch,
  resumeNewsletterBatch,
  resetNewsletterBatchState,
  normalizeBatchRecord,
  deriveCampaignKey,
  parseRangeInput
} from '../../../lib/db';

// Component-Level Local Error Boundary to ensure batch errors never trigger global "Something went wrong"
interface LocalErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface LocalErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class LocalErrorBoundary extends (React.Component as any)<LocalErrorBoundaryProps, LocalErrorBoundaryState> {
  constructor(props: LocalErrorBoundaryProps) {
    super(props);
    (this as any).state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: any): LocalErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || String(error)
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn("[Local Batch Error Caught]:", error, errorInfo);
  }

  render() {
    if ((this as any).state?.hasError) {
      return (
        <div className="p-6 bg-slate-900 border border-rose-500/30 rounded-2xl space-y-4 text-left">
          <div className="flex items-center space-x-3 text-rose-400">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div>
              <h4 className="font-bold text-sm text-white">
                {(this as any).props?.fallbackTitle || 'Unable to display batch content'}
              </h4>
              <p className="text-xs text-rose-300/80">
                A non-critical rendering error occurred. The newsletter application remains fully functional.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (this as any).setState({ hasError: false, errorMessage: '' })}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-xs font-bold text-slate-200 rounded-xl transition-all cursor-pointer"
          >
            Retry Section
          </button>
        </div>
      );
    }
    return (this as any).props?.children;
  }
}

interface NewsletterBatchSectionProps {
  category: string;
  subject: string;
  heading: string;
  body: string;
  bannerUrl: string;
  buttonLabel: string;
  buttonUrl: string;
  emailImages: any[];
  imageDeliveryMethod: string;
  imagePosition: string;
  onSendComplete?: () => void;
}

export const NewsletterBatchSection: React.FC<NewsletterBatchSectionProps> = (props) => {
  return (
    <LocalErrorBoundary fallbackTitle="Newsletter Batch Section">
      <NewsletterBatchSectionInner {...props} />
    </LocalErrorBoundary>
  );
};

const NewsletterBatchSectionInner: React.FC<NewsletterBatchSectionProps> = ({
  category,
  subject,
  heading,
  body,
  bannerUrl,
  buttonLabel,
  buttonUrl,
  emailImages,
  imageDeliveryMethod,
  imagePosition,
  onSendComplete
}) => {
  // Derive heading-specific campaign key dynamically
  const effectiveCampaignKey = useMemo(() => {
    return deriveCampaignKey(heading, subject);
  }, [heading, subject]);
  const campaignId = effectiveCampaignKey;

  // Batch State
  const [batchState, setBatchState] = useState<NewsletterBatchState>({
    campaignId: effectiveCampaignKey,
    category: category || 'allUpdates',
    totalSubscribers: 0,
    lastSuccessfullyProcessedSerial: 0,
    highestCompletedPosition: 0,
    nextStartingSerial: 1,
    remainingSubscribers: 0,
    isCompleted: false
  });

  const [isLoadingState, setIsLoadingState] = useState<boolean>(true);
  const [requestedQuantityInput, setRequestedQuantityInput] = useState<string>('300');
  const [preparedBatch, setPreparedBatch] = useState<any | null>(null);
  const [isPreparing, setIsPreparing] = useState<boolean>(false);
  const [prepareError, setPrepareError] = useState<string>('');

  // Modals
  const [showRecipientsPreviewModal, setShowRecipientsPreviewModal] = useState<boolean>(false);
  const [showConfirmSendModal, setShowConfirmSendModal] = useState<boolean>(false);
  
  // Job Execution & Live Progress
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<NewsletterBatchJobProgress | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string>('');

  // History & Detailed Modal
  const [history, setHistory] = useState<NewsletterBatch[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [retryingBatchId, setRetryingBatchId] = useState<string | null>(null);
  const [activeActionBatchId, setActiveActionBatchId] = useState<string | null>(null);
  const [selectedDetailBatch, setSelectedDetailBatch] = useState<NewsletterBatch | null>(null);
  const [detailSearchQuery, setDetailSearchQuery] = useState<string>('');
  const [detailStatusFilter, setDetailStatusFilter] = useState<string>('all');
  
  // Reset Campaign Progress Modal
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [resetSerialInput, setResetSerialInput] = useState<string>('0');
  const [isResetting, setIsResetting] = useState<boolean>(false);

  // Parsed Range Result (Handles single numbers like 200 or explicit ranges like 101-200)
  const parsedRange = useMemo(() => {
    return parseRangeInput(requestedQuantityInput, batchState.highestCompletedPosition, batchState.totalSubscribers);
  }, [requestedQuantityInput, batchState.highestCompletedPosition, batchState.totalSubscribers]);

  // Safe date formatter helper
  const safeFormatDate = (val: any): string => {
    if (!val || val === 'Not available') return 'Not available';
    try {
      const d = typeof val?.toDate === 'function' ? val.toDate() : new Date(val);
      if (isNaN(d.getTime())) return String(val);
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }).format(d);
    } catch {
      return 'Not available';
    }
  };

  const safeFormatTime = (val: any): string => {
    if (!val || val === 'Not available') return '';
    try {
      const d = typeof val?.toDate === 'function' ? val.toDate() : new Date(val);
      if (isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }).format(d);
    } catch {
      return '';
    }
  };

  // 1. Load authoritative batch state
  const loadState = async () => {
    setIsLoadingState(true);
    try {
      const data = await fetchNewsletterBatchState(category, effectiveCampaignKey, heading, subject);
      if (data) {
        setBatchState(data);
      }
    } catch (err) {
      console.warn("[Batch Section] State fetch warning:", err);
    } finally {
      setIsLoadingState(false);
    }
  };

  // 2. Load batch history with defensive normalization
  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const list = await fetchNewsletterBatchHistory();
      const safeList = Array.isArray(list)
        ? list.map((b, idx) => normalizeBatchRecord(b, list.length - idx))
        : [];
      setHistory(safeList);
    } catch (err) {
      console.warn("[Batch Section] History fetch warning:", err);
      setHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadState();
    loadHistory();
  }, [category, effectiveCampaignKey, heading, subject]);

  // Check for any ongoing job to resume on load / refresh
  useEffect(() => {
    const resumeCheck = async () => {
      try {
        const hist = await fetchNewsletterBatchHistory();
        const activeItem = hist.find(h => h.status === 'sending');
        if (activeItem) {
          console.log(`[BATCH RESUME] Found active in-progress batch #${activeItem.batchNumber} (${activeItem.id}). Resuming progress polling...`);
          setIsSending(true);
          setActiveJobId(activeItem.id);
          pollJobStatus(activeItem.id);
        }
      } catch (e) {}
    };
    resumeCheck();
  }, []);

  // 3. Handle prepare batch
  const handlePrepareBatch = async (overrideInput?: string) => {
    const rawVal = overrideInput !== undefined ? overrideInput : requestedQuantityInput;
    if (!rawVal.trim()) {
      setPrepareError("Enter a number (e.g. 200) or explicit range (e.g. 101-200).");
      return;
    }

    setIsPreparing(true);
    setPrepareError('');
    setPreparedBatch(null);

    try {
      const data = await prepareNewsletterBatch(rawVal, category, effectiveCampaignKey, heading, subject);
      if (data && data.success) {
        setPreparedBatch(data);
        if (data.isCompleted || data.remainingSubscribers <= 0) {
          setPrepareError("All newsletter recipients have been processed for this heading.");
        }
        setTimeout(() => {
          const element = document.getElementById('prepared-batch-preview-anchor');
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 150);
      } else {
        setPrepareError(data?.error || "Failed to prepare newsletter batch.");
      }
    } catch (err: any) {
      setPrepareError(err?.message || "Error preparing newsletter batch.");
    } finally {
      setIsPreparing(false);
    }
  };

  // 4. Handle confirm send
  const handleConfirmSend = async () => {
    if (!preparedBatch) return;
    if (!subject.trim() || !body.trim()) {
      alert("Please enter a newsletter subject and body in the composer above before sending.");
      setShowConfirmSendModal(false);
      return;
    }

    setShowConfirmSendModal(false);
    setIsSending(true);
    setSendError('');

    try {
      // Re-verify atomic cursor before initiating
      const freshState = await fetchNewsletterBatchState(category, effectiveCampaignKey, heading, subject);
      if (freshState && freshState.highestCompletedPosition >= preparedBatch.startSerial) {
        alert(`Duplicate Range Prevented: Serials #${preparedBatch.startSerial}–#${preparedBatch.endSerial} were already completed. Refreshing latest cursor...`);
        await loadState();
        setIsSending(false);
        setPreparedBatch(null);
        return;
      }

      const jobRes = await startNewsletterBatchJob({
        subject,
        heading: heading || subject,
        body,
        bannerUrl,
        buttonLabel,
        buttonUrl,
        category,
        campaignId: effectiveCampaignKey,
        emailImages,
        imageDeliveryMethod,
        imagePosition,
        startSerial: preparedBatch.startSerial,
        endSerial: preparedBatch.endSerial,
        requestedQuantity: preparedBatch.cappedQuantity
      });

      if (jobRes && jobRes.success) {
        setActiveJobId(jobRes.jobId);
        pollJobStatus(jobRes.jobId);
      } else {
        setSendError(jobRes?.error || "Failed to start newsletter batch dispatch.");
        setIsSending(false);
      }
    } catch (err: any) {
      setSendError(err?.message || "Error starting batch send job.");
      setIsSending(false);
    }
  };

  // 5. Poll active job status
  const pollJobStatus = (jobId: string) => {
    const interval = setInterval(async () => {
      try {
        const job = await fetchBatchJobStatus(jobId);
        if (job) {
          setJobProgress(job);
          if (job.isCompleted) {
            clearInterval(interval);
            setIsSending(false);
            setPreparedBatch(null);
            await loadState();
            await loadHistory();
            if (onSendComplete) onSendComplete();
          }
        }
      } catch (e) {
        console.warn("[Batch Poll Warning]:", e);
      }
    }, 1200);
  };

  // 6. Handle retry failed recipients for a specific batch
  const handleRetryFailed = async (batchId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm("Retry sending emails to all failed recipients in this batch?")) return;
    setRetryingBatchId(batchId);
    try {
      const res = await retryFailedBatchRecipients(batchId);
      alert(`Retry completed! Successfully sent: ${res.newlySentCount}, Still failed: ${res.remainingFailedCount}`);
      await loadState();
      await loadHistory();
      if (selectedDetailBatch && selectedDetailBatch.id === batchId) {
        const refreshed = await fetchNewsletterBatchDetail(batchId);
        if (refreshed) setSelectedDetailBatch(refreshed);
      }
    } catch (err: any) {
      alert("Retry failed: " + (err?.message || String(err)));
    } finally {
      setRetryingBatchId(null);
    }
  };

  // Handle Pause Batch
  const handlePauseBatch = async (batchId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveActionBatchId(batchId);
    try {
      const res = await pauseNewsletterBatch(batchId);
      if (!res.success) {
        alert(res.error || "Failed to pause batch");
      }
      setIsSending(false);
      await loadHistory();
      await loadState();
      if (selectedDetailBatch && selectedDetailBatch.id === batchId) {
        const refreshed = await fetchNewsletterBatchDetail(batchId);
        if (refreshed) setSelectedDetailBatch(refreshed);
      }
    } catch (err: any) {
      alert("Error pausing batch: " + (err?.message || String(err)));
    } finally {
      setActiveActionBatchId(null);
    }
  };

  // Handle Resume Batch
  const handleResumeBatch = async (batchId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveActionBatchId(batchId);
    try {
      const res = await resumeNewsletterBatch(batchId);
      if (!res.success) {
        alert(res.error || "Failed to resume batch");
        return;
      }
      setIsSending(true);
      setActiveJobId(batchId);
      pollJobStatus(batchId);
      await loadHistory();
      await loadState();
      if (selectedDetailBatch && selectedDetailBatch.id === batchId) {
        const refreshed = await fetchNewsletterBatchDetail(batchId);
        if (refreshed) setSelectedDetailBatch(refreshed);
      }
    } catch (err: any) {
      alert("Error resuming batch: " + (err?.message || String(err)));
    } finally {
      setActiveActionBatchId(null);
    }
  };

  // 7. Handle reset campaign progress
  const handleConfirmReset = async () => {
    const num = parseInt(resetSerialInput, 10);
    if (isNaN(num) || num < 0) {
      alert("Please enter a valid serial number (0 or higher).");
      return;
    }
    setIsResetting(true);
    try {
      await resetNewsletterBatchState(category, num, campaignId);
      alert(`Campaign progress for ${campaignId} reset to serial #${num}.`);
      setShowResetModal(false);
      await loadState();
      setPreparedBatch(null);
    } catch (err: any) {
      alert("Reset error: " + (err?.message || String(err)));
    } finally {
      setIsResetting(false);
    }
  };

  // Filtered recipients inside the Batch Detail Modal
  const filteredDetailRecipients = useMemo(() => {
    if (!selectedDetailBatch) return [];
    const recs = Array.isArray(selectedDetailBatch.recipients) ? selectedDetailBatch.recipients : [];
    return recs.filter((r) => {
      const matchesSearch = !detailSearchQuery || 
        (r.email && r.email.toLowerCase().includes(detailSearchQuery.toLowerCase())) ||
        String(r.serialNumber).includes(detailSearchQuery);
      
      const matchesStatus = detailStatusFilter === 'all' || r.status === detailStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [selectedDetailBatch, detailSearchQuery, detailStatusFilter]);

  return (
    <div className="p-6 bg-slate-950 border border-slate-800 rounded-2xl space-y-6 text-left shadow-xl">
      {/* 1. HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-850 pb-4 gap-3">
        <div className="space-y-1">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-white text-base font-bold font-display flex flex-wrap items-center gap-2">
                Newsletter Batch System
                <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-md text-[10px] font-mono font-bold uppercase">
                  Persistent Sequential Cursor
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Process recipient lists sequentially with automatic cursor advancement based on verified delivery responses.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              loadState();
              loadHistory();
            }}
            disabled={isLoadingState || isLoadingHistory}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-750 text-slate-300 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
            title="Refresh current batch state from backend storage"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingState ? 'animate-spin text-rose-400' : ''}`} />
            <span>Refresh State</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setResetSerialInput(String(batchState.highestCompletedPosition || 0));
              setShowResetModal(true);
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-400 hover:text-amber-400 rounded-xl font-mono text-xs transition-all cursor-pointer flex items-center space-x-1"
            title="Protected campaign reset controls"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        </div>
      </div>

      {/* 2. METRICS CARDS ROW */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Total Recipients */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">Total Recipients</p>
          <p className="text-xl font-extrabold text-white font-mono">
            {batchState.totalSubscribers.toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-500 font-mono">Campaign eligible</p>
        </div>

        {/* Successfully Sent (Cursor) */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">Successfully Sent</p>
          <p className="text-xl font-extrabold text-amber-400 font-mono">
            {batchState.highestCompletedPosition > 0 ? `${batchState.highestCompletedPosition.toLocaleString()}` : '0 (None)'}
          </p>
          <p className="text-[10px] text-amber-400/80 font-mono">
            {batchState.highestCompletedPosition > 0 ? `Cursor at #${batchState.highestCompletedPosition}` : 'Cursor at start'}
          </p>
        </div>

        {/* Next Available Range */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">Next Starting Position</p>
          <p className="text-xl font-extrabold text-sky-400 font-mono">
            {batchState.remainingSubscribers > 0 ? `#${batchState.nextStartingSerial}` : 'Completed'}
          </p>
          <p className="text-[10px] text-sky-400/80 font-mono">
            {parsedRange && parsedRange.isValid ? `Target Range: #${parsedRange.startSerial}–#${parsedRange.endSerial}` : 'All processed'}
          </p>
        </div>

        {/* Remaining Recipients */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">Remaining Recipients</p>
          <p className={`text-xl font-extrabold font-mono ${batchState.remainingSubscribers === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {batchState.remainingSubscribers.toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-500 font-mono">Unprocessed subscribers</p>
        </div>
      </div>

      {/* 3. COMPLETION BANNER */}
      {batchState.isCompleted && (
        <div className="p-4 bg-emerald-950/60 border border-emerald-500/40 rounded-xl flex items-center space-x-3 text-emerald-300">
          <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-400" />
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-emerald-200">All newsletter recipients have been processed for this campaign.</h4>
            <p className="text-xs text-emerald-400/90 font-mono">
              Successfully completed all {batchState.totalSubscribers.toLocaleString()} recipients (Serials #1–#{batchState.highestCompletedPosition}).
            </p>
          </div>
        </div>
      )}

      {/* 4. NUMBER OF EMAILS TO SEND IN BATCH & CONTROLS */}
      {!batchState.isCompleted && (
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-xl space-y-4">
          <div className="flex flex-col md:flex-row md:items-end gap-4">
            <div className="flex-1 space-y-2">
              <label className="block text-slate-300 font-mono text-xs uppercase font-bold">
                Number of Emails or Explicit Range (e.g. 200 or 101-200)
              </label>
              
              <div className="relative">
                <input
                  id="batch-size-input"
                  type="text"
                  value={requestedQuantityInput}
                  onChange={(e) => {
                    setRequestedQuantityInput(e.target.value);
                    setPrepareError('');
                  }}
                  placeholder="e.g. 200 or 101-200 or 1-100"
                  className="w-full bg-slate-950 border border-slate-750 rounded-xl px-4 py-2.5 text-white font-mono text-sm font-bold focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">Quick Presets:</span>
                {['100', '200', '300', '500', '1-100', '101-200', '201-300'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setRequestedQuantityInput(preset);
                      setPrepareError('');
                    }}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer border ${
                      requestedQuantityInput === preset
                        ? 'bg-rose-600 text-white border-rose-500'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handlePrepareBatch()}
              disabled={isPreparing || !requestedQuantityInput.trim()}
              className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center space-x-2 shadow-lg shadow-rose-950/40 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{isPreparing ? 'Calculating Range...' : 'Continue / Prepare Batch'}</span>
            </button>
          </div>

          {/* Live Dynamic Range Projection Info */}
          {parsedRange && parsedRange.isValid && (
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
              <div className="flex items-center space-x-2 text-amber-400 font-mono font-bold text-xs">
                <Sparkles className="w-4 h-4 shrink-0 text-amber-400 animate-pulse" />
                <span>{parsedRange.displayText}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono border-t border-slate-900 pt-2 text-slate-400">
                <div>
                  <span className="text-slate-500 uppercase block">Target Serial Range</span>
                  <strong className="text-white font-bold">#{parsedRange.startSerial} – #{parsedRange.endSerial}</strong>
                </div>
                <div>
                  <span className="text-slate-500 uppercase block">Total Emails</span>
                  <strong className="text-sky-400 font-bold">{parsedRange.requestedCount} emails</strong>
                </div>
                <div>
                  <span className="text-slate-500 uppercase block">Previous Completed</span>
                  <strong className="text-amber-400 font-bold">#{batchState.highestCompletedPosition}</strong>
                </div>
                <div>
                  <span className="text-slate-500 uppercase block">Mode</span>
                  <strong className="text-rose-400 font-bold">{parsedRange.isExplicitRange ? 'Explicit Range' : 'Sequential Continuation'}</strong>
                </div>
              </div>
            </div>
          )}

          {prepareError && (
            <p className="text-xs font-semibold text-rose-400 bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">
              {prepareError}
            </p>
          )}
        </div>
      )}

      {/* 5. PREPARED BATCH PREVIEW CARD */}
      {preparedBatch && !preparedBatch.isCompleted && (
        <div id="prepared-batch-preview-anchor" className="p-5 bg-slate-900 border border-rose-500/30 rounded-2xl space-y-4 shadow-xl animate-fadeIn mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-2">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
              <h4 className="text-white font-bold text-sm font-display">
                PREPARE NEWSLETTER BATCH #{preparedBatch.batchNumber || 1}
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-500">
              Database Tracking Code: <strong className="text-slate-400 uppercase font-bold">{campaignId}</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-850 text-xs font-mono">
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold">Batch Number</p>
              <p className="text-base font-extrabold text-white">Batch #{preparedBatch.batchNumber || 1}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold">Recipient Range</p>
              <p className="text-base font-extrabold text-amber-400">
                #{preparedBatch.startSerial} – #{preparedBatch.endSerial}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold">Emails in This Batch</p>
              <p className="text-base font-extrabold text-white">
                {preparedBatch.cappedQuantity?.toLocaleString() || 0}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold">Remaining After Batch</p>
              <p className="text-base font-extrabold text-rose-400">
                {preparedBatch.remainingAfterThisBatch?.toLocaleString() || 0}
              </p>
            </div>
          </div>

          {preparedBatch.isExceedingRemaining && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center space-x-2.5 text-amber-300 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Only {preparedBatch.remainingSubscribers} recipients remain. The batch has been adjusted to include all remaining recipients.
              </span>
            </div>
          )}

          {/* Active Newsletter Content Preview Box */}
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl space-y-3 text-xs text-left">
            <h5 className="text-[10px] font-mono text-slate-400 uppercase font-bold tracking-wider pb-1.5 border-b border-slate-900 flex items-center gap-1.5">
              <span>📬</span>
              <span>Your Composed Email Content (Subscribers will receive this)</span>
            </h5>
            <div className="space-y-2">
              <p className="text-slate-300">
                <span className="font-mono text-slate-500 font-bold">Email Subject:</span>{" "}
                <strong className="text-white font-sans">{subject || "No Subject Provided"}</strong>
              </p>
              {heading && (
                <p className="text-slate-300">
                  <span className="font-mono text-slate-500 font-bold">Email Headline:</span>{" "}
                  <strong className="text-slate-200 font-sans">{heading}</strong>
                </p>
              )}
              <div className="text-slate-400 bg-slate-900/40 p-2.5 rounded-lg border border-slate-900 font-sans leading-relaxed text-[11px] line-clamp-3 whitespace-pre-line">
                {body || "Your message body is currently blank."}
              </div>
            </div>
            <p className="p-2 bg-slate-900/60 border border-slate-900 text-amber-400 text-[10px] font-medium font-mono rounded">
              💡 Note: The folder ID "{campaignId}" is used strictly inside our database logs for range cursor matching and will never be seen by any subscribers in their email inboxes.
            </p>
          </div>

          {/* Action Buttons with high-visibility stacked layout on mobile to prevent overlapping */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowConfirmSendModal(true)}
              className="px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl transition-all cursor-pointer flex items-center justify-center space-x-2 shadow-lg shadow-rose-950/50 order-first sm:order-none animate-bounce"
              style={{ animationDuration: '2s' }}
            >
              <Send className="w-4 h-4" />
              <span>Confirm &amp; Start Sending</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRecipientsPreviewModal(true)}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-755 border border-slate-700 text-sky-300 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center space-x-2"
            >
              <List className="w-4 h-4 text-sky-400" />
              <span>Review Batch Recipients ({preparedBatch.recipientsPreview?.length || preparedBatch.recipients?.length || 0})</span>
            </button>

            <button
              type="button"
              onClick={() => setPreparedBatch(null)}
              className="px-3 py-2.5 text-slate-400 hover:text-white rounded-xl text-xs transition-colors cursor-pointer text-center sm:ml-auto"
            >
              Cancel Preview
            </button>
          </div>
        </div>
      )}

      {/* 6. LIVE SENDING PROGRESS MODAL / PANEL */}
      {isSending && (
        <div className="p-6 bg-slate-900 border border-rose-500/50 rounded-2xl space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2.5">
              <RefreshCw className="w-5 h-5 text-rose-500 animate-spin" />
              <div>
                <h4 className="text-white font-bold text-sm font-display">
                  Sending Batch #{preparedBatch?.batchNumber || ''} (Serials #{jobProgress?.startPosition || preparedBatch?.startSerial}–#{jobProgress?.endPosition || preparedBatch?.endSerial})
                </h4>
                <p className="text-xs text-slate-400 font-mono">
                  {jobProgress?.currentEmail ? `Sending to: ${jobProgress.currentEmail} (#${jobProgress.currentSerial})` : 'Processing sequential dispatches...'}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 bg-rose-500/20 text-rose-300 font-mono text-xs font-bold rounded-full animate-pulse">
              LIVE BROADCAST
            </span>
          </div>

          {/* Stat Badges - Responsive on mobile (2 cols mobile, 4 cols desktop) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center">
              <p className="text-[10px] font-mono text-slate-500 uppercase font-bold truncate">Successfully Sent</p>
              <p className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5">
                {jobProgress?.sentCount || 0} / {jobProgress?.totalRequested || preparedBatch?.cappedQuantity || 0}
              </p>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center">
              <p className="text-[10px] font-mono text-slate-500 uppercase font-bold truncate">Failed</p>
              <p className="text-base sm:text-lg font-bold text-rose-400 font-mono mt-0.5">
                {jobProgress?.failedCount || 0}
              </p>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center">
              <p className="text-[10px] font-mono text-slate-500 uppercase font-bold truncate">Remaining</p>
              <p className="text-base sm:text-lg font-bold text-slate-300 font-mono mt-0.5">
                {jobProgress ? jobProgress.remaining : preparedBatch?.cappedQuantity || 0}
              </p>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center flex flex-col justify-center items-center">
              <p className="text-[10px] font-mono text-slate-500 uppercase font-bold truncate mb-1">Live Control</p>
              {jobProgress?.batchId ? (
                <button
                  type="button"
                  onClick={() => handlePauseBatch(jobProgress.batchId)}
                  disabled={activeActionBatchId === jobProgress.batchId}
                  className="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold inline-flex items-center space-x-1 cursor-pointer transition-colors"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{activeActionBatchId === jobProgress.batchId ? 'Pausing...' : 'Pause'}</span>
                </button>
              ) : (
                <span className="text-[10px] font-mono text-slate-500">Active</span>
              )}
            </div>
          </div>

          {sendError && (
            <p className="text-xs text-rose-400 font-semibold bg-rose-500/10 p-3 rounded-xl border border-rose-500/20">
              {sendError}
            </p>
          )}
        </div>
      )}

      {/* 7. BATCH SENDING HISTORY */}
      <div className="pt-4 border-t border-slate-850 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Clock className="w-4 h-4 text-slate-400" />
            <h4 className="text-white font-bold text-xs uppercase font-mono tracking-wider">BATCH SENDING HISTORY</h4>
          </div>
          <span className="text-[10px] font-mono text-slate-500">
            {history.length} records stored (Click any batch to inspect details)
          </span>
        </div>

        {isLoadingHistory ? (
          <p className="text-xs text-slate-500 py-4 italic">Loading batch history records...</p>
        ) : history.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 italic">No batch sending history recorded yet.</p>
        ) : (
          <div className="overflow-x-auto border border-slate-850 rounded-xl">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-900 border-b border-slate-850 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Batch</th>
                  <th className="p-3">Email Range</th>
                  <th className="p-3 text-right">Recipients</th>
                  <th className="p-3 text-right">Sent</th>
                  <th className="p-3 text-right">Failed</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center">Inspect / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850/60 bg-slate-950/60">
                {history.map((item, idx) => {
                  const safeRecipients = Array.isArray(item.recipients) ? item.recipients : [];
                  const hasFailed = (item.failedCount || 0) > 0 || (item.failedRecipients && item.failedRecipients.length > 0);
                  const hasPending = safeRecipients.some(r => r.status === 'pending' || r.status === 'retrying');

                  return (
                    <tr
                      key={item.id || idx}
                      onClick={() => setSelectedDetailBatch(item)}
                      className="hover:bg-slate-900/60 cursor-pointer transition-colors group"
                      title="Click to view detailed telemetry for this batch"
                    >
                      <td className="p-3 font-bold text-white group-hover:text-rose-400 transition-colors">
                        Batch #{item.batchNumber || (history.length - idx)}
                      </td>
                      <td className="p-3 font-bold text-amber-400">
                        Emails {item.startPosition ?? 1}–{item.endPosition ?? 1}
                      </td>
                      <td className="p-3 text-right text-slate-300">
                        {item.requestedCount || item.actualRecipientCount || safeRecipients.length || 0}
                      </td>
                      <td className="p-3 text-right text-emerald-400 font-bold">
                        {item.successfulCount ?? 0}
                      </td>
                      <td className={`p-3 text-right font-bold ${hasFailed ? 'text-rose-400' : 'text-slate-500'}`}>
                        {item.failedCount ?? 0}
                      </td>
                      <td className="p-3 text-slate-400 text-[11px]">
                        {safeFormatDate(item.createdAt)}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.status === 'completed'
                              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                              : item.status === 'sending'
                              ? 'bg-sky-500/10 border border-sky-500/30 text-sky-400 animate-pulse'
                              : item.status === 'paused'
                              ? 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
                              : item.status === 'retrying'
                              ? 'bg-purple-500/10 border border-purple-500/30 text-purple-300'
                              : item.status === 'partially_completed'
                              ? 'bg-indigo-500/10 border border-indigo-500/30 text-indigo-300'
                              : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                          }`}
                        >
                          {item.status === 'completed'
                            ? 'Completed'
                            : item.status === 'sending'
                            ? 'Sending'
                            : item.status === 'paused'
                            ? 'Paused'
                            : item.status === 'retrying'
                            ? 'Retrying'
                            : item.status === 'partially_completed'
                            ? 'Partially Sent'
                            : 'Failed'}
                        </span>
                      </td>
                      <td className="p-3 text-center space-x-1.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedDetailBatch(item)}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-750 text-slate-300 rounded-lg text-[10px] cursor-pointer inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3 h-3 text-sky-400" />
                          <span>View Details</span>
                        </button>

                        {(item.status === 'paused' || hasPending) && (
                          <button
                            type="button"
                            onClick={(e) => handleResumeBatch(item.id, e)}
                            disabled={activeActionBatchId === item.id}
                            className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 text-emerald-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center space-x-1"
                          >
                            <Play className="w-3 h-3 text-emerald-400" />
                            <span>{activeActionBatchId === item.id ? 'Resuming...' : 'Resume Batch'}</span>
                          </button>
                        )}

                        {item.status === 'sending' && (
                          <button
                            type="button"
                            onClick={(e) => handlePauseBatch(item.id, e)}
                            disabled={activeActionBatchId === item.id}
                            className="px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 text-amber-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center space-x-1"
                          >
                            <Pause className="w-3 h-3 text-amber-400" />
                            <span>{activeActionBatchId === item.id ? 'Pausing...' : 'Pause'}</span>
                          </button>
                        )}

                        {hasFailed && (
                          <button
                            type="button"
                            onClick={(e) => handleRetryFailed(item.id, e)}
                            disabled={retryingBatchId === item.id}
                            className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            {retryingBatchId === item.id ? 'Retrying...' : 'Retry Failed'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 8. RECIPIENTS PREVIEW MODAL (BEFORE SENDING) */}
      {showRecipientsPreviewModal && preparedBatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-sky-400" />
                <h3 className="text-white font-bold text-base font-display">
                  Batch Recipients Preview (Serials #{preparedBatch.startSerial}–#{preparedBatch.endSerial})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRecipientsPreviewModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-2 pr-1 font-mono text-xs">
              {(preparedBatch.recipients || preparedBatch.recipientsPreview || []).map((rec: any, idx: number) => (
                <div
                  key={rec.serialNumber || idx}
                  className="p-3 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-between"
                >
                  <div className="flex items-center space-x-3">
                    <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded text-[11px] font-bold">
                      #{rec.serialNumber || (preparedBatch.startSerial + idx)}
                    </span>
                    <div>
                      <p className="text-white font-bold">{rec.email || rec}</p>
                      {rec.name && <p className="text-[10px] text-slate-500">{rec.name}</p>}
                    </div>
                  </div>
                  <span className="text-[10px] text-emerald-400 font-bold uppercase">Ready to send</span>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowRecipientsPreviewModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. CONFIRM & START SENDING MODAL */}
      {showConfirmSendModal && preparedBatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3 text-rose-400">
              <ShieldAlert className="w-7 h-7 shrink-0 text-rose-500 mt-0.5" />
              <div>
                <h3 className="text-white font-bold text-base font-display">Confirm Batch Broadcast Dispatch</h3>
                <p className="text-xs text-rose-300 font-medium pt-1">
                  You are about to dispatch real newsletter emails to live subscribers.
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-950 border border-rose-500/20 rounded-xl space-y-2 text-xs font-mono">
              <p className="text-white font-bold">
                Batch #{preparedBatch.batchNumber || 1} &mdash; {preparedBatch.cappedQuantity?.toLocaleString() || 0} Recipients
              </p>
              <p className="text-amber-400 font-bold">
                Recipient Range: #{preparedBatch.startSerial} – #{preparedBatch.endSerial}
              </p>
              <p className="text-slate-400">
                Subject: <span className="text-slate-200">{subject || 'Untitled Subject'}</span>
              </p>
              <p className="text-slate-400">
                Campaign: <span className="text-slate-200">{campaignId}</span>
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowConfirmSendModal(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmSend}
                className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition-all cursor-pointer flex items-center space-x-2 shadow-lg shadow-rose-950/50"
              >
                <Send className="w-4 h-4" />
                <span>Confirm &amp; Start Sending</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 10. BATCH DETAILS DEDICATED MODAL (FIXES CRASH PERMANENTLY) */}
      {selectedDetailBatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] flex flex-col my-auto text-left">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-800 pb-4 gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 bg-rose-500/10 border border-rose-500/30 text-rose-400 font-mono font-bold text-xs rounded-lg">
                    BATCH #{selectedDetailBatch.batchNumber || 1}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                      selectedDetailBatch.status === 'completed'
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                        : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                    }`}
                  >
                    Status: {selectedDetailBatch.status === 'completed' ? 'Completed' : 'Partially Sent'}
                  </span>
                  <span className="px-2.5 py-1 bg-slate-800 border border-slate-700 text-slate-300 font-mono text-xs rounded-lg">
                    ID: {selectedDetailBatch.id}
                  </span>
                </div>
                <h3 className="text-white font-bold text-lg font-display pt-1">
                  Recipient Range: Emails {selectedDetailBatch.startPosition ?? 1}–{selectedDetailBatch.endPosition ?? 1}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedDetailBatch(null);
                  setDetailSearchQuery('');
                }}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 hover:bg-slate-750 cursor-pointer"
                title="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-xs font-mono">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Requested</p>
                <p className="text-base font-bold text-white mt-1">
                  {selectedDetailBatch.requestedCount ?? 'Not available'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Actual</p>
                <p className="text-base font-bold text-white mt-1">
                  {selectedDetailBatch.actualRecipientCount ?? 'Not available'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Successfully Sent</p>
                <p className="text-base font-bold text-emerald-400 mt-1">
                  {selectedDetailBatch.successfulCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Failed</p>
                <p className={`text-base font-bold mt-1 ${(selectedDetailBatch.failedCount || 0) > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                  {selectedDetailBatch.failedCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Skipped</p>
                <p className="text-base font-bold text-slate-400 mt-1">
                  {selectedDetailBatch.skippedCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Created Date</p>
                <p className="text-[11px] font-bold text-slate-300 mt-1">
                  {safeFormatDate(selectedDetailBatch.createdAt)}
                </p>
              </div>
            </div>

            {/* Timestamps Row */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400 bg-slate-950/60 p-3 rounded-xl border border-slate-850">
              <div>
                <span className="text-slate-500">Started: </span>
                <span className="text-slate-200">
                  {selectedDetailBatch.startedAt ? `${safeFormatDate(selectedDetailBatch.startedAt)} ${safeFormatTime(selectedDetailBatch.startedAt)}` : 'Not available'}
                </span>
              </div>
              <div>•</div>
              <div>
                <span className="text-slate-500">Completed: </span>
                <span className="text-slate-200">
                  {selectedDetailBatch.completedAt ? `${safeFormatDate(selectedDetailBatch.completedAt)} ${safeFormatTime(selectedDetailBatch.completedAt)}` : 'Not available'}
                </span>
              </div>
              <div>•</div>
              <div>
                <span className="text-slate-500">Campaign: </span>
                <span className="text-amber-400 font-bold">{selectedDetailBatch.campaignId || 'TG-NEWSLETTER-2026'}</span>
              </div>

              {Array.isArray(selectedDetailBatch.recipients) && selectedDetailBatch.recipients.some(r => r.status === 'pending' || r.status === 'retrying') && (
                <button
                  type="button"
                  onClick={() => handleResumeBatch(selectedDetailBatch.id)}
                  disabled={activeActionBatchId === selectedDetailBatch.id}
                  className="ml-auto px-3 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{activeActionBatchId === selectedDetailBatch.id ? 'Resuming...' : 'Resume Batch'}</span>
                </button>
              )}

              {selectedDetailBatch.status === 'sending' && (
                <button
                  type="button"
                  onClick={() => handlePauseBatch(selectedDetailBatch.id)}
                  disabled={activeActionBatchId === selectedDetailBatch.id}
                  className="ml-auto px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{activeActionBatchId === selectedDetailBatch.id ? 'Pausing...' : 'Pause'}</span>
                </button>
              )}

              {((selectedDetailBatch.failedCount || 0) > 0 || (selectedDetailBatch.failedRecipients && selectedDetailBatch.failedRecipients.length > 0)) && (
                <button
                  type="button"
                  onClick={() => handleRetryFailed(selectedDetailBatch.id)}
                  disabled={retryingBatchId === selectedDetailBatch.id}
                  className="ml-2 px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  {retryingBatchId === selectedDetailBatch.id ? 'Retrying Failed...' : 'Retry Failed Emails'}
                </button>
              )}
            </div>

            {/* Search & Filter Toolbar for Recipients */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={detailSearchQuery}
                  onChange={(e) => setDetailSearchQuery(e.target.value)}
                  placeholder="Filter recipients by email address or serial number..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs font-mono text-white placeholder-slate-500 outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={detailStatusFilter}
                  onChange={(e) => setDetailStatusFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-slate-300 text-xs font-mono rounded-xl px-3 py-2 outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="sent">Successfully Sent</option>
                  <option value="failed">Failed Delivery</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>

            {/* Recipient Table */}
            <div className="overflow-y-auto flex-1 max-h-[40vh] border border-slate-850 rounded-xl">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950 border-b border-slate-850 text-slate-400 uppercase text-[10px] sticky top-0">
                  <tr>
                    <th className="p-3">Serial</th>
                    <th className="p-3">Email Address</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Sent Time</th>
                    <th className="p-3">Message ID / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850/60 bg-slate-950/40">
                  {filteredDetailRecipients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500 italic">
                        No recipient records match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDetailRecipients.map((rec, i) => (
                      <tr key={rec.serialNumber || i} className="hover:bg-slate-900/40 transition-colors">
                        <td className="p-3 text-amber-400 font-bold">
                          #{rec.serialNumber || 'Not available'}
                        </td>
                        <td className="p-3 text-white font-medium">
                          {rec.email || 'Not available'}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rec.status === 'sent'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                : (rec.status === 'failed'
                                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                                    : 'bg-slate-800 text-slate-300')
                            }`}
                          >
                            {rec.status || 'Not available'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-400 text-[11px]">
                          {rec.sentAt && rec.sentAt !== 'Not available' ? `${safeFormatDate(rec.sentAt)} ${safeFormatTime(rec.sentAt)}` : 'Not available'}
                        </td>
                        <td className="p-3 text-[11px]">
                          {rec.status === 'failed' ? (
                            <span className="text-rose-400 font-sans">{rec.error || 'Dispatch rejected'}</span>
                          ) : (
                            <span className="text-slate-400 font-mono truncate block max-w-xs" title={rec.messageId || ''}>
                              {rec.messageId || 'Not available'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <span className="text-[11px] font-mono text-slate-500">
                Showing {filteredDetailRecipients.length} of {selectedDetailBatch.recipients?.length || 0} batch recipients
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedDetailBatch(null);
                  setDetailSearchQuery('');
                }}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs transition-all cursor-pointer"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. PROTECTED CAMPAIGN RESET MODAL */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2 text-amber-400">
                <RotateCcw className="w-5 h-5" />
                <h3 className="text-white font-bold text-sm font-display">Reset Campaign Progress</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <p className="text-slate-300 leading-relaxed font-sans">
                Reset newsletter campaign progress? This will allow previously processed recipients to become eligible again. This action should only be used when starting a new campaign.
              </p>

              <div className="p-3 bg-slate-950 border border-slate-850 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold">Active Campaign</span>
                <p className="text-rose-400 font-bold">{campaignId}</p>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">
                  Reset Last Sent Position (Enter 0 for complete reset)
                </label>
                <input
                  type="number"
                  min="0"
                  max={batchState.totalSubscribers}
                  value={resetSerialInput}
                  onChange={(e) => setResetSerialInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={isResetting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                {isResetting ? 'Saving...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
