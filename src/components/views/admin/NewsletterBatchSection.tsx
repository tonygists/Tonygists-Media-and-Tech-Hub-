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
  Play,
  Download,
  Monitor,
  Smartphone,
  Sun,
  Moon,
  SlidersHorizontal
} from 'lucide-react';
import {
  buildNewsletterReportCsv,
  computeMultiBatchDashboardMetrics
} from '../../../lib/newsletterHelpers';
import {
  computeBatchDistributionPlan,
  formatNewsletterBodyForEmail,
  formatScheduledDateTime,
  renderNewsletterEmailHtml,
  DEFAULT_NEWSLETTER_TIMEZONE
} from '../../../lib/newsletterScheduling';
import { CenteredViewportModal } from '../../common/CenteredViewportModal';
import {
  MultiBatchCampaignPlan,
  NewsletterBatch,
  NewsletterBatchRecipient,
  NewsletterBatchJobProgress,
  NewsletterBatchState
} from '../../../types';
import {
  fetchAdminApi,
  fetchNewsletterBatchState,
  prepareNewsletterBatch,
  startNewsletterBatchJob,
  fetchBatchJobStatus,
  fetchNewsletterBatchHistory,
  fetchNewsletterBatchDetail,
  retryFailedBatchRecipients,
  pauseNewsletterBatch,
  resumeNewsletterBatch,
  cancelNewsletterBatch,
  resetNewsletterBatchState,
  startMultiBatchCampaignPlan,
  fetchMultiBatchCampaignPlans,
  controlMultiBatchCampaignPlan,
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

  // Batch State (populated exclusively from live database telemetry)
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
  const [inlinePreviewTheme, setInlinePreviewTheme] = useState<'light' | 'dark'>('light');
  const [fullPreviewOpen, setFullPreviewOpen] = useState<boolean>(false);
  const [fullPreviewHtml, setFullPreviewHtml] = useState<string>('');
  const [fullPreviewWarning, setFullPreviewWarning] = useState<string | null>(null);
  const [fullPreviewTheme, setFullPreviewTheme] = useState<'light' | 'dark'>('light');
  const [fullPreviewDevice, setFullPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [isLoadingFullPreview, setIsLoadingFullPreview] = useState<boolean>(false);

  // Delivery Strategy & Multi-Batch Campaign Plan State
  const [deliveryStrategy, setDeliveryStrategy] = useState<'multi_plan' | 'single_batch'>('multi_plan');
  const [planBatchSizeMode, setPlanBatchSizeMode] = useState<'100' | '200' | '300' | '500' | 'custom'>(() => {
    try {
      return (localStorage.getItem('tonygists_plan_batch_size_mode') as any) || '200';
    } catch {
      return '200';
    }
  });
  const [planCustomBatchSize, setPlanCustomBatchSize] = useState<string>(() => {
    try {
      return localStorage.getItem('tonygists_plan_custom_batch_size') || '283';
    } catch {
      return '283';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('tonygists_plan_batch_size_mode', planBatchSizeMode);
    } catch {}
  }, [planBatchSizeMode]);

  useEffect(() => {
    try {
      localStorage.setItem('tonygists_plan_custom_batch_size', planCustomBatchSize);
    } catch {}
  }, [planCustomBatchSize]);
  const [planRangeMode, setPlanRangeMode] = useState<'all' | 'custom'>('all');
  const [planStartSerialInput, setPlanStartSerialInput] = useState<string>('1');
  const [planEndSerialInput, setPlanEndSerialInput] = useState<string>('');
  const [planIntervalMode, setPlanIntervalMode] = useState<'0' | '5' | '10' | '15' | '30' | 'custom'>('10');
  const [planCustomIntervalInput, setPlanCustomIntervalInput] = useState<string>('20');
  const [planMaxRetries, setPlanMaxRetries] = useState<number>(3);
  const [campaignPlans, setCampaignPlans] = useState<MultiBatchCampaignPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [isLaunchingPlan, setIsLaunchingPlan] = useState<boolean>(false);
  const [planActionBusyId, setPlanActionBusyId] = useState<string | null>(null);
  const [showAllSlices, setShowAllSlices] = useState<boolean>(false);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  
  // Job Execution & Live Progress
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<NewsletterBatchJobProgress | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [autoContinueBatches, setAutoContinueBatches] = useState<boolean>(false);
  const autoContinueRef = React.useRef<boolean>(false);
  autoContinueRef.current = autoContinueBatches;
  const lastDispatchPayloadRef = React.useRef<{
    subject: string;
    heading: string;
    body: string;
    bannerUrl: string;
    buttonLabel: string;
    buttonUrl: string;
    category: string;
    campaignId: string;
    emailImages: any[];
    imageDeliveryMethod: string;
    imagePosition: string;
    quantityInput: string;
  } | null>(null);
  const [batchNotice, setBatchNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isPanelDismissed, setIsPanelDismissed] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string>('');
  const pollIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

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

  const effectivePlanBatchSize = useMemo(() => {
    if (planBatchSizeMode === 'custom') {
      const parsed = parseInt(planCustomBatchSize, 10);
      if (isNaN(parsed) || planCustomBatchSize.trim() === '') return 200;
      return Math.max(100, Math.min(1823, parsed));
    }
    return parseInt(planBatchSizeMode, 10) || 200;
  }, [planBatchSizeMode, planCustomBatchSize]);

  const effectivePlanIntervalMinutes = useMemo(() => {
    if (planIntervalMode === 'custom') {
      return Math.max(0, Math.min(1440, parseInt(planCustomIntervalInput || '10', 10) || 0));
    }
    return parseInt(planIntervalMode, 10) || 0;
  }, [planIntervalMode, planCustomIntervalInput]);

  const liveDistributionPlan = useMemo(() => {
    const startVal = planRangeMode === 'custom' ? parseInt(planStartSerialInput || '1', 10) || 1 : 1;
    const endVal =
      planRangeMode === 'custom' && planEndSerialInput.trim()
        ? parseInt(planEndSerialInput, 10) || undefined
        : undefined;
    return computeBatchDistributionPlan(
      batchState.totalSubscribers,
      effectivePlanBatchSize,
      startVal,
      endVal
    );
  }, [
    batchState.totalSubscribers,
    effectivePlanBatchSize,
    planRangeMode,
    planStartSerialInput,
    planEndSerialInput
  ]);

  const activeCampaignPlan = useMemo(() => {
    if (selectedPlanId) {
      const matched = campaignPlans.find((p) => p.id === selectedPlanId);
      if (matched) return matched;
    }
    return campaignPlans[0] || batchState.activeCampaignPlan || null;
  }, [campaignPlans, selectedPlanId, batchState.activeCampaignPlan]);

  const activePlanMetrics = useMemo(() => {
    return activeCampaignPlan ? computeMultiBatchDashboardMetrics(activeCampaignPlan) : null;
  }, [activeCampaignPlan]);

  const sanitizedInlinePreviewHtml = useMemo(() => {
    return formatNewsletterBodyForEmail(body || 'Your newsletter body content is currently blank.', {
      theme: inlinePreviewTheme
    });
  }, [body, inlinePreviewTheme]);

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

  // 2b. Load persisted Multi-Batch Campaign Plans
  const loadCampaignPlans = async () => {
    try {
      const list = await fetchMultiBatchCampaignPlans();
      setCampaignPlans(list);
      if (!selectedPlanId && list.length > 0) {
        setSelectedPlanId(list[0].id);
      }
    } catch (err) {
      console.warn('[Batch Section] Campaign plans fetch warning:', err);
    }
  };

  useEffect(() => {
    loadState();
    loadHistory();
    loadCampaignPlans();
  }, [category, effectiveCampaignKey, heading, subject]);

  // Countdown tick & background sync when any multi-batch plan is sending or waiting for next scheduled batch
  useEffect(() => {
    const hasRunningPlan = campaignPlans.some((p) => p.status === 'sending' || p.status === 'scheduled');
    if (!hasRunningPlan) return;
    const tickTimer = setInterval(() => setNowTickMs(Date.now()), 1000);
    const pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadCampaignPlans();
      loadHistory();
      loadState();
    }, 12000);
    return () => {
      clearInterval(tickTimer);
      clearInterval(pollTimer);
    };
  }, [campaignPlans]);

  // Check for any ongoing or paused-with-pending job to display on load / refresh
  useEffect(() => {
    let isMounted = true;
    const resumeCheck = async () => {
      try {
        const hist = await fetchNewsletterBatchHistory();
        if (!isMounted || !Array.isArray(hist)) return;
        const activeSending = hist.find(h => h.status === 'sending' || h.status === 'retrying');
        const recentPausedWithPending = hist.find((h) => {
          if (h.status !== 'paused') return false;
          const totalReq = h.requestedCount || h.actualRecipientCount || 0;
          const done = (h.successfulCount || 0) + (h.failedCount || 0);
          const hasPending = totalReq > done || (Array.isArray(h.recipients) && h.recipients.some(r => r.status === 'pending' || r.status === 'retrying'));
          if (!hasPending) return false;
          const createdMs = new Date(h.createdAt || 0).getTime();
          return (Date.now() - createdMs) < 24 * 60 * 60 * 1000;
        });
        const targetItem = activeSending || recentPausedWithPending;
        if (targetItem && targetItem.id) {
          const job = await fetchBatchJobStatus(targetItem.id);
          if (!isMounted) return;
          if (job && !job.isCompleted && (job.totalRequested || 0) > 0) {
            setJobProgress(job);
            setActiveJobId(targetItem.id);
            setIsPanelDismissed(false);
            if (job.status === 'sending' || job.status === 'retrying') {
              setIsSending(true);
              pollJobStatus(targetItem.id);
            } else {
              setIsSending(false);
            }
          }
        }
      } catch (e) {}
    };
    resumeCheck();
    return () => {
      isMounted = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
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
      setBatchNotice({ text: 'Please enter a newsletter subject and body in the composer above before sending.', isError: true });
      setShowConfirmSendModal(false);
      return;
    }

    setShowConfirmSendModal(false);
    setIsPanelDismissed(false);
    setIsSending(true);
    setSendError('');
    setBatchNotice(null);

    try {
      // Re-verify sequential cursor only for sequential continuations (explicit serial ranges deduplicate server-side)
      const freshState = await fetchNewsletterBatchState(category, effectiveCampaignKey, heading, subject);
      if (!preparedBatch.isExplicitRange && freshState && freshState.highestCompletedPosition >= preparedBatch.startSerial) {
        setBatchNotice({
          text: `Duplicate Range Prevented: Serials #${preparedBatch.startSerial}–#${preparedBatch.endSerial} were already completed. Refreshed latest cursor.`,
          isError: true
        });
        await loadState();
        setIsSending(false);
        setPreparedBatch(null);
        return;
      }

      lastDispatchPayloadRef.current = {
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
        quantityInput: preparedBatch.isExplicitRange ? String(preparedBatch.cappedQuantity || 15) : requestedQuantityInput
      };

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

      if (jobRes && jobRes.success && jobRes.jobId) {
        const initialCount = jobRes.recipientCount ?? preparedBatch.cappedQuantity ?? Math.max(0, (preparedBatch.endSerial - preparedBatch.startSerial + 1));
        setJobProgress({
          id: jobRes.jobId,
          batchId: jobRes.jobId,
          batchNumber: jobRes.batchNumber || preparedBatch.batchNumber || 1,
          campaignId: effectiveCampaignKey,
          startPosition: jobRes.startSerial || preparedBatch.startSerial || 1,
          endPosition: jobRes.endSerial || preparedBatch.endSerial || initialCount,
          sentCount: 0,
          failedCount: 0,
          totalRequested: initialCount,
          remaining: initialCount,
          isCompleted: false,
          status: 'sending'
        });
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
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    const checkOnce = async () => {
      try {
        const job = await fetchBatchJobStatus(jobId);
        if (job) {
          setJobProgress(job);
          if (job.errorSummary && job.failedCount > 0 && job.sentCount === 0) {
            setSendError(job.errorSummary);
          }
          if (job.isCompleted || job.status === 'paused' || job.status === 'failed' || job.status === 'partially_completed') {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setIsSending(false);
            if (job.isCompleted) {
              setPreparedBatch(null);
            }
            const nextState = await fetchNewsletterBatchState(category, effectiveCampaignKey, heading, subject);
            if (nextState) setBatchState(nextState);
            await loadHistory();
            if (onSendComplete) onSendComplete();

            // Optional sequential auto-continue when remaining eligible recipients exist
            if (
              job.isCompleted &&
              job.status === 'completed' &&
              autoContinueRef.current &&
              nextState &&
              nextState.remainingSubscribers > 0 &&
              lastDispatchPayloadRef.current
            ) {
              const savedPayload = lastDispatchPayloadRef.current;
              const nextQtyStr = /^\d+$/.test(savedPayload.quantityInput.trim())
                ? savedPayload.quantityInput.trim()
                : String(job.totalRequested || 15);
              try {
                const nextPrep = await prepareNewsletterBatch(
                  nextQtyStr,
                  savedPayload.category,
                  savedPayload.campaignId,
                  savedPayload.heading,
                  savedPayload.subject
                );
                if (nextPrep?.success && !nextPrep.isCompleted && (nextPrep.cappedQuantity || 0) > 0) {
                  setIsSending(true);
                  const nextRes = await startNewsletterBatchJob({
                    ...savedPayload,
                    startSerial: nextPrep.startSerial,
                    endSerial: nextPrep.endSerial,
                    requestedQuantity: nextPrep.cappedQuantity
                  });
                  if (nextRes?.success && nextRes.jobId) {
                    setActiveJobId(nextRes.jobId);
                    pollJobStatus(nextRes.jobId);
                    return;
                  }
                }
              } catch (autoErr) {
                console.warn('[Auto-continue Batch Warning]:', autoErr);
              }
              setIsSending(false);
            }
          }
        }
      } catch (e) {
        console.warn("[Batch Poll Warning]:", e);
      }
    };

    checkOnce();
    pollIntervalRef.current = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      checkOnce();
    }, 3000);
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
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setIsSending(false);
      setIsPanelDismissed(false);
      const updatedJob = await fetchBatchJobStatus(batchId);
      if (updatedJob) {
        setJobProgress(updatedJob);
        setActiveJobId(batchId);
      }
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
      setIsPanelDismissed(false);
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

  // Handle Cancel Single Batch
  const handleCancelSingleBatch = async (batchId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveActionBatchId(batchId);
    try {
      const res = await cancelNewsletterBatch(batchId);
      if (!res.success) {
        setBatchNotice({ text: res.error || 'Failed to cancel batch.', isError: true });
      } else {
        setBatchNotice({ text: res.message || 'Batch cancelled. Sent deliveries preserved.' });
      }
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setIsSending(false);
      await loadHistory();
      await loadState();
      await loadCampaignPlans();
      if (selectedDetailBatch && selectedDetailBatch.id === batchId) {
        const refreshed = await fetchNewsletterBatchDetail(batchId);
        if (refreshed) setSelectedDetailBatch(refreshed);
      }
    } catch (err: any) {
      setBatchNotice({ text: err?.message || 'Error cancelling batch.', isError: true });
    } finally {
      setActiveActionBatchId(null);
    }
  };

  // Launch Multi-Batch Automated Campaign Plan
  const handleLaunchMultiBatchPlan = async () => {
    if (!subject.trim() || !body.trim()) {
      setBatchNotice({ text: 'Please enter a newsletter subject and body in the composer above before starting.', isError: true });
      return;
    }
    if (planBatchSizeMode === 'custom') {
      const parsed = parseInt(planCustomBatchSize, 10);
      if (isNaN(parsed) || parsed < 100 || parsed > 1823 || !Number.isInteger(Number(planCustomBatchSize))) {
        setBatchNotice({ text: 'Custom batch size must be an integer between 100 and 1,823 inclusive.', isError: true });
        return;
      }
    }
    if (liveDistributionPlan.totalBatches === 0 || liveDistributionPlan.targetRecipientCount === 0) {
      setBatchNotice({ text: 'No eligible subscribers match the selected range.', isError: true });
      return;
    }

    setIsLaunchingPlan(true);
    setBatchNotice(null);
    setSendError('');
    try {
      const res = await startMultiBatchCampaignPlan({
        subject,
        heading: heading || subject,
        body,
        bannerUrl: bannerUrl || null,
        buttonLabel: buttonLabel || null,
        buttonUrl: buttonUrl || null,
        category,
        campaignId: effectiveCampaignKey,
        emailImages,
        imageDeliveryMethod,
        imagePosition,
        batchSize: liveDistributionPlan.batchSize,
        batchIntervalMinutes: effectivePlanIntervalMinutes,
        startSerial: liveDistributionPlan.startSerial,
        endSerial: liveDistributionPlan.endSerial,
        maxRetries: planMaxRetries
      });

      if (res.success && res.plan) {
        setSelectedPlanId(res.plan.id);
        setBatchNotice({ text: res.message || `Started ${res.plan.totalBatches} batches cleanly.` });
        await loadCampaignPlans();
        await loadHistory();
        await loadState();
        if (onSendComplete) onSendComplete();
      } else {
        setSendError(res.error || 'Failed to launch automated multi-batch delivery plan.');
      }
    } catch (err: any) {
      setSendError(err?.message || 'Failed to start batch newsletter delivery.');
    } finally {
      setIsLaunchingPlan(false);
    }
  };

  // Control Multi-Batch Plan (pause / resume / cancel / retry-failed)
  const handleControlMultiBatchPlan = async (
    planId: string,
    action: 'pause' | 'resume' | 'cancel' | 'retry-failed'
  ) => {
    setPlanActionBusyId(planId);
    setBatchNotice(null);
    try {
      const res = await controlMultiBatchCampaignPlan(planId, action);
      if (res.success) {
        setBatchNotice({ text: res.message || `Plan action (${action}) completed.` });
        await loadCampaignPlans();
        await loadHistory();
        await loadState();
      } else {
        setBatchNotice({ text: res.error || `Unable to ${action} campaign plan.`, isError: true });
      }
    } catch (err: any) {
      setBatchNotice({ text: err?.message || `Error during ${action}`, isError: true });
    } finally {
      setPlanActionBusyId(null);
    }
  };

  // Open High-Contrast Light / Dark + Desktop / Mobile Full Email Preview Modal
  const handleOpenFullPreview = async (themeOverride?: 'light' | 'dark') => {
    const targetTheme = themeOverride || fullPreviewTheme;
    setFullPreviewTheme(targetTheme);

    const localFallbackHtml = renderNewsletterEmailHtml({
      subject: subject.trim() || 'Newsletter Preview',
      heading: heading.trim() || subject.trim() || 'TonyGists Briefing',
      body: body || 'No newsletter body entered yet.',
      bannerUrl: bannerUrl || undefined,
      buttonLabel: buttonLabel || undefined,
      buttonUrl: buttonUrl || undefined,
      unsubscribeUrl: 'https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token',
      embeddedImages: (emailImages || []).map((img: any) => ({
        url: img.publicUrl || img.dataUrl || '',
        publicUrl: img.publicUrl || img.dataUrl || '',
        filename: img.filename,
        cid: img.cid,
        mimeType: img.mimeType,
      })),
      imageDeliveryMethod,
      imagePosition,
      useCidForEmail: false,
      theme: targetTheme,
    });

    setFullPreviewWarning(null);
    setFullPreviewHtml(localFallbackHtml);
    setFullPreviewOpen(true);
    setIsLoadingFullPreview(true);
    try {
      const res = await fetchAdminApi('/api/newsletter/preview', {
        method: 'POST',
        body: JSON.stringify({
          subject: subject.trim() || 'Newsletter Preview',
          heading: heading.trim() || subject.trim() || 'TonyGists Briefing',
          body: body || 'No newsletter body entered yet.',
          bannerUrl: bannerUrl || '',
          buttonLabel: buttonLabel || '',
          buttonUrl: buttonUrl || '',
          emailImages,
          imageDeliveryMethod,
          imagePosition,
          theme: targetTheme
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.html) {
        setFullPreviewHtml(data.html);
        if (Array.isArray(data.warnings) && data.warnings.length > 0) {
          setFullPreviewWarning(data.warnings.join(' '));
        }
      } else if (data?.error) {
        setFullPreviewWarning(data.error);
      }
    } catch (err: any) {
      setFullPreviewWarning(`Showing instant local preview (${err?.message || 'server unavailable'}).`);
    } finally {
      setIsLoadingFullPreview(false);
    }
  };

  // Export Multi-Batch Plan Progress & Slice CSV
  const handleExportPlanCsv = (plan: MultiBatchCampaignPlan) => {
    const rows = (plan.batches || []).map((slice, idx) => ({
      serialNumber: slice.batchNumber || idx + 1,
      email: `Batch #${slice.batchNumber}: #${(slice as any).startPosition ?? slice.startSerial}–#${(slice as any).endPosition ?? slice.endSerial} (${slice.recipientCount} subscribers)`,
      status: slice.status,
      resendMessageId: slice.batchId || '',
      sentAt: slice.startedAt || '',
      deliveredAt: slice.completedAt || '',
      updatedAt: plan.updatedAt || '',
      lastError: slice.failedCount ? `${slice.failedCount} failed` : ''
    }));
    const csv = buildNewsletterReportCsv(rows, {
      campaignId: plan.id,
      subject: plan.subject || 'Batch Plan Summary',
      serialOffset: 1
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tonygists-batch-plan-${plan.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const formatCountdownText = (iso?: string | null): string => {
    if (!iso) return 'Not scheduled';
    const targetMs = Date.parse(iso);
    if (!Number.isFinite(targetMs)) return 'Not scheduled';
    const diffSec = Math.max(0, Math.floor((targetMs - nowTickMs) / 1000));
    if (diffSec === 0) return 'Due now';
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
    return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  };

  // Handle Manual Job Status Refresh
  const handleManualRefreshJob = async (batchId: string) => {
    setActiveActionBatchId(batchId);
    try {
      const job = await fetchBatchJobStatus(batchId);
      if (job) {
        setJobProgress(job);
        if ((job.status === 'sending' || job.status === 'retrying') && !job.isCompleted) {
          setIsSending(true);
          pollJobStatus(batchId);
        } else {
          setIsSending(false);
        }
      }
      await loadHistory();
      await loadState();
      await loadCampaignPlans();
    } catch (err) {
      console.warn('[Batch Manual Refresh Warning]:', err);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 gap-3">
        <div className="space-y-1">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-white text-base sm:text-lg font-bold font-display tracking-tight">
                BATCH NEWSLETTER DELIVERY
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Split large subscriber audiences into automated timed batches or custom serial ranges with full duplicate protection.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenFullPreview()}
            className="min-h-[44px] px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-700 text-sky-300 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Content</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadState();
              loadHistory();
              loadCampaignPlans();
            }}
            disabled={isLoadingState || isLoadingHistory}
            className="min-h-[44px] px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-700 text-slate-300 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 whitespace-nowrap"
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
            className="min-h-[44px] px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-400 hover:text-amber-400 rounded-xl font-mono text-xs transition-colors cursor-pointer inline-flex items-center space-x-1.5 whitespace-nowrap"
            title="Protected campaign reset controls"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        </div>
      </div>

      {/* 2. METRICS CARDS ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Recipients */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">Total Recipients</p>
          <p className="text-xl font-extrabold text-white font-mono">
            {(batchState.totalCandidatesCount ?? batchState.totalSubscribers).toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-500 font-mono">Audience scope</p>
        </div>

        {/* Eligible Subscribers */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-emerald-400 font-bold tracking-wider">Eligible Subscribers</p>
          <p className="text-xl font-extrabold text-emerald-300 font-mono">
            {(batchState.eligibleCount ?? batchState.totalSubscribers).toLocaleString()}
          </p>
          <p className="text-[10px] text-emerald-400/80 font-mono">Active verified</p>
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

        {/* Unsubscribed / Excluded */}
        <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
          <p className="text-[10px] font-mono uppercase text-amber-400 font-bold tracking-wider">Unsubscribed / Excluded</p>
          <p className="text-xl font-extrabold text-amber-300 font-mono">
            {(batchState.unsubscribedExcludedCount ?? 0).toLocaleString()}
          </p>
          <p className="text-[10px] text-slate-500 font-mono">Opt-out protected</p>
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

      {/* 4. DELIVERY MODE SWITCHER: AUTOMATED MULTI-BATCH PLAN VS SINGLE SEQUENTIAL BATCH */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-xl">
        <button
          type="button"
          onClick={() => setDeliveryStrategy('multi_plan')}
          className={`flex-1 min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${
            deliveryStrategy === 'multi_plan'
              ? 'bg-rose-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-850'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Automated Multi-Batch Plan</span>
        </button>
        <button
          type="button"
          onClick={() => setDeliveryStrategy('single_batch')}
          className={`flex-1 min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${
            deliveryStrategy === 'single_batch'
              ? 'bg-rose-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-850'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Single Batch / Sequential Cursor</span>
        </button>
      </div>

      {/* 4A. AUTOMATED MULTI-BATCH DELIVERY PLANNER */}
      {deliveryStrategy === 'multi_plan' && (
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-xl space-y-5">
          {/* Batch Size Presets */}
          <div className="space-y-2.5">
            <label className="block text-slate-300 font-mono text-xs uppercase font-bold">
              Preset Batch Sizes (Subscribers Per Batch)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(['100', '200', '300', '500', 'custom'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPlanBatchSizeMode(preset)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-mono text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    planBatchSizeMode === preset
                      ? 'bg-rose-600 text-white border-rose-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {preset === 'custom' ? 'Custom Size' : `${preset} / batch`}
                </button>
              ))}
            </div>
            {planBatchSizeMode === 'custom' && (
              <div className="pt-1 space-y-1.5">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-mono text-slate-400">Custom batch size (100–1823):</label>
                  <input
                    type="number"
                    min={100}
                    max={1823}
                    value={planCustomBatchSize}
                    onChange={(e) => setPlanCustomBatchSize(e.target.value)}
                    className="w-36 min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm font-bold tabular-nums focus:outline-none focus:border-rose-500"
                  />
                  <span className="text-xs font-mono text-slate-400">/ batch</span>
                </div>
                {planCustomBatchSize.trim() !== '' && (isNaN(parseInt(planCustomBatchSize, 10)) || parseInt(planCustomBatchSize, 10) < 100 || parseInt(planCustomBatchSize, 10) > 1823 || !Number.isInteger(Number(planCustomBatchSize))) && (
                  <p className="text-[11px] text-rose-400 font-medium">
                    Custom batch size must be an integer between 100 and 1,823 inclusive.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Custom Subscriber Serial Range */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-slate-300 font-mono text-xs uppercase font-bold">
                Target Subscriber Scope
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlanRangeMode('all')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    planRangeMode === 'all'
                      ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  All Active ({batchState.totalSubscribers.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => setPlanRangeMode('custom')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    planRangeMode === 'custom'
                      ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Custom Range
                </button>
              </div>
            </div>

            {planRangeMode === 'custom' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">Start Serial #</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, batchState.totalSubscribers)}
                      value={planStartSerialInput}
                      onChange={(e) => setPlanStartSerialInput(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm font-bold tabular-nums focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">End Serial #</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, batchState.totalSubscribers)}
                      placeholder={String(batchState.totalSubscribers || 1361)}
                      value={planEndSerialInput}
                      onChange={(e) => setPlanEndSerialInput(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm font-bold tabular-nums focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="text-slate-500">Range Examples:</span>
                  {[
                    [1, 100],
                    [101, 200],
                    [109, 200],
                    [201, 500]
                  ].map(([s, e]) => (
                    <button
                      key={`${s}-${e}`}
                      type="button"
                      onClick={() => {
                        setPlanStartSerialInput(String(s));
                        setPlanEndSerialInput(String(e));
                      }}
                      className="min-h-[36px] px-2.5 py-1 bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-lg cursor-pointer tabular-nums"
                    >
                      {s}–{e}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Delivery Interval & Retry Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <div className="space-y-2">
              <label className="block text-slate-300 font-mono text-xs uppercase font-bold">
                Batch Delivery Interval
              </label>
              <div className="flex flex-wrap gap-2">
                {([
                  { id: '0', label: 'Immediate (0m)' },
                  { id: '5', label: '5 min' },
                  { id: '10', label: '10 min' },
                  { id: '15', label: '15 min' },
                  { id: '30', label: '30 min' },
                  { id: 'custom', label: 'Custom' }
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlanIntervalMode(opt.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      planIntervalMode === opt.id
                        ? 'bg-rose-600 text-white border-rose-500'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {planIntervalMode === 'custom' && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={planCustomIntervalInput}
                    onChange={(e) => setPlanCustomIntervalInput(e.target.value)}
                    className="w-28 min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm tabular-nums"
                  />
                  <span className="text-xs text-slate-400 font-mono">minutes between batches</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-slate-300 font-mono text-xs uppercase font-bold">
                Automatic Retry Limit (On Provider Errors)
              </label>
              <select
                value={planMaxRetries}
                onChange={(e) => setPlanMaxRetries(Number(e.target.value))}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-xs font-bold focus:outline-none focus:border-rose-500"
              >
                <option value={1}>Up to 1 retry per failed recipient</option>
                <option value={2}>Up to 2 retries per failed recipient</option>
                <option value={3}>Up to 3 retries per failed recipient (Recommended)</option>
                <option value={4}>Up to 4 retries per failed recipient</option>
                <option value={5}>Up to 5 retries per failed recipient</option>
              </select>
            </div>
          </div>

          {/* Live Automatic Batch Distribution Breakdown */}
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-xs font-mono uppercase font-bold text-slate-300">
                  Automatic Batch Distribution Plan
                </h4>
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  {liveDistributionPlan.targetRecipientCount.toLocaleString()} subscribers (#{liveDistributionPlan.startSerial}–#{liveDistributionPlan.endSerial}) ÷ {liveDistributionPlan.batchSize.toLocaleString()} per batch ={' '}
                  <strong className="text-white">{liveDistributionPlan.totalBatches} {liveDistributionPlan.totalBatches === 1 ? 'batch' : 'batches'}</strong>
                </p>
              </div>
              {liveDistributionPlan.batches.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllSlices((v) => !v)}
                  className="text-xs font-mono text-sky-400 hover:text-sky-300 underline cursor-pointer"
                >
                  {showAllSlices ? 'Show summary' : `View all ${liveDistributionPlan.batches.length} batches`}
                </button>
              )}
            </div>

            {liveDistributionPlan.batches.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                {(showAllSlices
                  ? liveDistributionPlan.batches
                  : liveDistributionPlan.batches.slice(0, 6)
                ).map((b) => (
                  <div
                    key={b.batchNumber}
                    className="px-3 py-2 bg-slate-900/70 border border-slate-800 rounded-lg flex items-center justify-between"
                  >
                    <span className="text-slate-200 font-bold">
                      Batch {b.batchNumber}
                    </span>
                    <span className="text-slate-400">
                      #{b.startSerial}–#{b.endSerial} ({b.recipientCount.toLocaleString()})
                    </span>
                  </div>
                ))}
                {!showAllSlices && liveDistributionPlan.batches.length > 6 && (
                  <div className="px-3 py-2 bg-slate-900/40 border border-slate-800 rounded-lg text-slate-400">
                    +{liveDistributionPlan.batches.length - 6} more batch(es) queued automatically
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-400 font-mono">
                No eligible subscribers available in the selected range.
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleLaunchMultiBatchPlan}
              disabled={isLaunchingPlan || liveDistributionPlan.totalBatches === 0}
              className="min-h-[44px] px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>
                {isLaunchingPlan
                  ? 'Starting Batch Delivery...'
                  : `Start Batch Newsletter Delivery (${liveDistributionPlan.totalBatches} ${liveDistributionPlan.totalBatches === 1 ? 'Batch' : 'Batches'})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenFullPreview()}
              className="min-h-[44px] px-4 py-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4 text-sky-400" />
              <span>Preview Email Readability</span>
            </button>
          </div>
        </div>
      )}

      {/* 4B. LEGACY SINGLE BATCH / SEQUENTIAL CURSOR CONTROLS */}
      {deliveryStrategy === 'single_batch' && !batchState.isCompleted && (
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
                  placeholder="e.g. 200 or 101-200 or 109-200"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white font-mono text-sm font-bold tabular-nums focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">Quick Presets:</span>
                {['100', '200', '300', '500', '1-100', '101-200', '109-200', '201-500'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setRequestedQuantityInput(preset);
                      setPrepareError('');
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer border tabular-nums ${
                      requestedQuantityInput === preset
                        ? 'bg-rose-600 text-white border-rose-500'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 pt-2 text-[11px] font-mono text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoContinueBatches}
                  onChange={(e) => setAutoContinueBatches(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-rose-600 focus:ring-rose-500"
                />
                <span>Auto-continue next batch automatically until all remaining subscribers finish</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => handlePrepareBatch()}
              disabled={isPreparing || !requestedQuantityInput.trim()}
              className="min-h-[44px] px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{isPreparing ? 'Calculating Range...' : 'Continue / Prepare Batch'}</span>
            </button>
          </div>

          {/* Live Dynamic Range Projection Info */}
          {parsedRange && parsedRange.isValid && (
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
              <div className="flex items-center space-x-2 text-amber-400 font-mono font-bold text-xs">
                <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{parsedRange.displayText}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono border-t border-slate-900 pt-2 text-slate-400 tabular-nums">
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

      {batchNotice && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
          batchNotice.isError
            ? 'text-rose-300 bg-rose-500/10 border-rose-500/30'
            : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
        }`}>
          <span>{batchNotice.text}</span>
          <button type="button" onClick={() => setBatchNotice(null)} className="ml-2 text-slate-400 hover:text-white cursor-pointer p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4C. PERSISTED MULTI-BATCH CAMPAIGN PROGRESS DASHBOARD */}
      {activeCampaignPlan && activePlanMetrics && (
        <div className="p-5 bg-slate-900 border border-slate-700 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="text-slate-400 font-bold uppercase">Batch Progress Dashboard</span>
                <span className="text-slate-600">·</span>
                <span className="font-bold text-white truncate max-w-md">{activeCampaignPlan.subject}</span>
                <span className="text-slate-600">·</span>
                <span className="font-bold text-amber-300">
                  {activePlanMetrics.status === 'completed'
                    ? 'Completed'
                    : activePlanMetrics.status === 'partially_failed'
                    ? 'Partially failed'
                    : activePlanMetrics.status === 'paused'
                    ? 'Paused'
                    : activePlanMetrics.status === 'cancelled'
                    ? 'Cancelled'
                    : activePlanMetrics.status === 'sending'
                    ? 'Sending'
                    : 'Scheduled'}
                </span>
              </div>
              {campaignPlans.length > 1 && (
                <select
                  value={activeCampaignPlan.id}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono rounded-lg px-2.5 py-1.5"
                >
                  {campaignPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.subject} ({p.totalBatches} batches · {p.status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeCampaignPlan.status === 'sending' || activeCampaignPlan.status === 'scheduled' ? (
                <button
                  type="button"
                  disabled={planActionBusyId === activeCampaignPlan.id}
                  onClick={() => handleControlMultiBatchPlan(activeCampaignPlan.id, 'pause')}
                  className="min-h-[44px] px-3.5 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              ) : null}

              {activeCampaignPlan.status === 'paused' ? (
                <button
                  type="button"
                  disabled={planActionBusyId === activeCampaignPlan.id}
                  onClick={() => handleControlMultiBatchPlan(activeCampaignPlan.id, 'resume')}
                  className="min-h-[44px] px-3.5 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              ) : null}

              {activeCampaignPlan.status !== 'completed' && activeCampaignPlan.status !== 'cancelled' ? (
                <button
                  type="button"
                  disabled={planActionBusyId === activeCampaignPlan.id}
                  onClick={() => handleControlMultiBatchPlan(activeCampaignPlan.id, 'cancel')}
                  className="min-h-[44px] px-3.5 py-2 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              ) : null}

              {activePlanMetrics.failedCount > 0 && (
                <button
                  type="button"
                  disabled={planActionBusyId === activeCampaignPlan.id}
                  onClick={() => handleControlMultiBatchPlan(activeCampaignPlan.id, 'retry-failed')}
                  className="min-h-[44px] px-3.5 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Failed Only ({activePlanMetrics.failedCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleExportPlanCsv(activeCampaignPlan)}
                className="min-h-[44px] px-3.5 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Metrics Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono tabular-nums">
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Eligible Subscribers</span>
              <strong className="text-base text-white font-bold">{activePlanMetrics.eligibleSubscribers.toLocaleString()}</strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Unsubscribed / Excluded</span>
              <strong className="text-base text-amber-300 font-bold">{activePlanMetrics.unsubscribedExcludedCount.toLocaleString()}</strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Current Batch</span>
              <strong className="text-base text-sky-400 font-bold">Batch {activePlanMetrics.currentBatch} of {activePlanMetrics.totalBatches}</strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Sent / Delivered</span>
              <strong className="text-base text-emerald-400 font-bold">
                {activePlanMetrics.sentCount.toLocaleString()} / {activePlanMetrics.deliveredCount.toLocaleString()}
              </strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Pending</span>
              <strong className="text-base text-amber-300 font-bold">{activePlanMetrics.pendingCount.toLocaleString()}</strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Failed</span>
              <strong className={`text-base font-bold ${activePlanMetrics.failedCount > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {activePlanMetrics.failedCount.toLocaleString()}
              </strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Delivery %</span>
              <strong className="text-base text-rose-400 font-bold">{activePlanMetrics.deliveryPercentage}%</strong>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <span className="text-[10px] text-slate-400 uppercase block">Next Batch Time</span>
              <strong className="text-xs text-slate-200 font-bold block mt-0.5">
                {activePlanMetrics.nextBatchAtUtc
                  ? `${formatCountdownText(activePlanMetrics.nextBatchAtUtc)} · ${formatScheduledDateTime(activePlanMetrics.nextBatchAtUtc, DEFAULT_NEWSLETTER_TIMEZONE)}`
                  : activePlanMetrics.status === 'completed'
                  ? 'All sent'
                  : 'Active'}
              </strong>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="space-y-1">
            <div className="w-full bg-slate-950 rounded-full h-2.5 p-0.5 border border-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  activePlanMetrics.status === 'completed'
                    ? 'bg-emerald-500'
                    : activePlanMetrics.status === 'paused'
                    ? 'bg-amber-500'
                    : activePlanMetrics.status === 'cancelled' || activePlanMetrics.status === 'failed'
                    ? 'bg-rose-500'
                    : 'bg-sky-500'
                }`}
                style={{ width: `${Math.max(activePlanMetrics.deliveryPercentage > 0 ? 3 : 0, activePlanMetrics.deliveryPercentage)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. PREPARED BATCH PREVIEW CARD */}
      {preparedBatch && !preparedBatch.isCompleted && (
        <div id="prepared-batch-preview-anchor" className="p-5 bg-slate-900 border border-rose-500/30 rounded-2xl space-y-4 shadow-xl mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-2">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-rose-400 shrink-0" />
              <h4 className="text-white font-bold text-sm font-display">
                PREPARE NEWSLETTER BATCH #{preparedBatch.batchNumber || 1}
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Database Tracking Code: <strong className="text-slate-300 uppercase font-bold">{campaignId}</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs font-mono tabular-nums">
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Batch Number</p>
              <p className="text-base font-extrabold text-white">Batch #{preparedBatch.batchNumber || 1}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Recipient Range</p>
              <p className="text-base font-extrabold text-amber-400">
                #{preparedBatch.startSerial} – #{preparedBatch.endSerial}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Emails in This Batch</p>
              <p className="text-base font-extrabold text-white">
                {preparedBatch.cappedQuantity?.toLocaleString() || 0}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Remaining After Batch</p>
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

          {/* Active Newsletter Content Preview Box (High-Contrast Readability + Light/Dark Switch) */}
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-xs font-mono text-slate-200 uppercase font-bold tracking-wider">
                Newsletter Content Preview (Subscribers Will Receive This)
              </h5>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInlinePreviewTheme('light')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer border ${
                    inlinePreviewTheme === 'light'
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInlinePreviewTheme('dark')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer border ${
                    inlinePreviewTheme === 'dark'
                      ? 'bg-slate-800 text-white border-slate-500'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenFullPreview(inlinePreviewTheme)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-600/20 text-sky-300 border border-sky-500/40 hover:bg-sky-600/30 cursor-pointer inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Full Preview</span>
                </button>
              </div>
            </div>

            <div
              className={`p-5 rounded-xl border transition-colors ${
                inlinePreviewTheme === 'dark'
                  ? 'bg-slate-900 text-slate-100 border-slate-700'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <div className={`space-y-1.5 pb-3 mb-3 border-b ${inlinePreviewTheme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                <p className={`text-xs font-mono ${inlinePreviewTheme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  Subject: <strong className={inlinePreviewTheme === 'dark' ? 'text-white' : 'text-slate-900'}>{subject || 'No Subject Provided'}</strong>
                </p>
                {heading && (
                  <h6 className={`text-lg font-bold font-display ${inlinePreviewTheme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                    {heading}
                  </h6>
                )}
              </div>

              <div
                className="max-h-72 overflow-y-auto text-base leading-[1.7] [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizedInlinePreviewHtml }}
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-1 text-xs font-mono text-slate-300">
              <span>Banner: {bannerUrl ? 'Included' : 'None'}</span>
              <span aria-hidden="true">·</span>
              <span>
                Recipient Images:{' '}
                {Array.isArray(emailImages) && emailImages.length > 0
                  ? `${emailImages.length} file(s) · ${imageDeliveryMethod === 'both' ? 'Embed + Attach' : imageDeliveryMethod === 'attach' ? 'Attach' : 'Embed'} (${imagePosition})`
                  : 'None'}
              </span>
            </div>
          </div>

          {/* Action Buttons with high-visibility stacked layout on mobile to prevent overlapping */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowConfirmSendModal(true)}
              className="min-h-[44px] px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl transition-colors cursor-pointer flex items-center justify-center space-x-2 order-first sm:order-none"
            >
              <Send className="w-4 h-4" />
              <span>Confirm &amp; Start Sending</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRecipientsPreviewModal(true)}
              className="min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-750 border border-slate-700 text-sky-300 rounded-xl font-bold text-xs transition-colors cursor-pointer flex items-center justify-center space-x-2"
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

      {/* Visible Batch Error Banner (rendered even if dispatch stops/fails early) */}
      {sendError && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/40 rounded-xl flex items-start justify-between gap-3 text-rose-300">
          <div className="flex items-start space-x-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <p className="font-bold text-rose-200">Batch Dispatch Error</p>
              <p className="text-rose-300/90 mt-0.5">{sendError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSendError('')}
            className="text-rose-400 hover:text-rose-200 p-1 cursor-pointer"
            title="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 6. LIVE SENDING / PAUSED / COMPLETED PROGRESS PANEL */}
      {!isPanelDismissed && (isSending || jobProgress) && (() => {
        const effectiveJobId = jobProgress?.batchId || jobProgress?.id || activeJobId || '';
        const effectiveBatchNum = jobProgress?.batchNumber || preparedBatch?.batchNumber || (history.length + 1);
        const effectiveStart = jobProgress?.startPosition ?? preparedBatch?.startSerial ?? batchState.nextStartingSerial ?? 1;
        const effectiveEnd = jobProgress?.endPosition ?? preparedBatch?.endSerial ?? (batchState.totalSubscribers || 1);
        const effectiveTotal = (jobProgress?.totalRequested && jobProgress.totalRequested > 0)
          ? jobProgress.totalRequested
          : (preparedBatch?.cappedQuantity && preparedBatch.cappedQuantity > 0)
            ? preparedBatch.cappedQuantity
            : Math.max(0, effectiveEnd - effectiveStart + 1);
        const effectiveSent = jobProgress?.sentCount ?? 0;
        const effectiveFailed = jobProgress?.failedCount ?? 0;
        const processedCount = Math.min(effectiveTotal, effectiveSent + effectiveFailed);
        const effectiveRemaining = jobProgress
          ? Math.max(0, typeof jobProgress.remaining === 'number' ? jobProgress.remaining : (effectiveTotal - processedCount))
          : effectiveTotal;
        const progressPct = effectiveTotal > 0 ? Math.min(100, Math.round((processedCount / effectiveTotal) * 100)) : 0;
        const currentStatus = jobProgress?.status || (isSending ? 'sending' : 'paused');
        const isLiveActive = currentStatus === 'sending' || currentStatus === 'retrying';
        const isPausedState = currentStatus === 'paused' || (currentStatus === 'partially_completed' && effectiveRemaining > 0);
        const isCompletedState = jobProgress?.isCompleted || currentStatus === 'completed';

        const statusBadgeLabel = isLiveActive
          ? (currentStatus === 'retrying' ? 'RETRYING' : 'LIVE BROADCAST')
          : isPausedState
          ? 'PAUSED'
          : isCompletedState
          ? 'COMPLETED'
          : currentStatus === 'failed'
          ? 'INTERRUPTED / FAILED'
          : 'PARTIAL';

        const statusBadgeClass = isLiveActive
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
          : isPausedState
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
          : isCompletedState
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

        const cardBorderClass = isLiveActive
          ? 'border-rose-500/50'
          : isPausedState
          ? 'border-amber-500/40'
          : isCompletedState
          ? 'border-emerald-500/40'
          : 'border-slate-700';

        return (
          <div className={`p-4 sm:p-6 bg-slate-900 border ${cardBorderClass} rounded-2xl space-y-4 shadow-2xl w-full max-w-full overflow-hidden`}>
            {/* Responsive Header: Batch #, Serial Range & Contained Status Badge */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="flex items-start space-x-2.5 min-w-0 flex-1">
                {isLiveActive ? (
                  <RefreshCw className="w-5 h-5 text-rose-500 animate-spin shrink-0 mt-0.5" />
                ) : isPausedState ? (
                  <Pause className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                ) : isCompletedState ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h4 className="text-white font-bold text-sm sm:text-base font-display">
                      Batch #{effectiveBatchNum}
                    </h4>
                    <span className="text-xs sm:text-sm font-mono font-bold text-amber-400">
                      Serials #{effectiveStart}–#{effectiveEnd}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono">
                    {isLiveActive
                      ? 'Sequential chunked dispatch in progress'
                      : isPausedState
                      ? `Paused after ${effectiveSent.toLocaleString()} delivered · ${effectiveRemaining.toLocaleString()} remaining`
                      : isCompletedState
                      ? `Completed processing all ${effectiveTotal.toLocaleString()} eligible recipients`
                      : 'Dispatch interrupted before completion'}
                  </p>
                </div>
              </div>

              <span className={`px-3 py-1 border font-mono text-[11px] font-bold rounded-lg shrink-0 self-start whitespace-nowrap ${statusBadgeClass}`}>
                {statusBadgeLabel}
              </span>
            </div>

            {/* Dedicated Current Recipient Strip (Never Truncated) */}
            <div className="p-3 bg-slate-950/90 border border-slate-800 rounded-xl space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400 uppercase font-bold tracking-wider">Current Recipient</span>
                {jobProgress?.currentSerial ? (
                  <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded font-bold">
                    Serial #{jobProgress.currentSerial}
                  </span>
                ) : (
                  <span className="text-slate-500">Range #{effectiveStart}–#{effectiveEnd}</span>
                )}
              </div>
              <p className="font-mono text-xs sm:text-sm font-bold text-white break-all select-all">
                {jobProgress?.currentEmail
                  ? jobProgress.currentEmail
                  : isCompletedState
                  ? 'All eligible recipients in this batch have been processed.'
                  : isPausedState
                  ? 'Paused — click Resume Sending below to continue with the next unsent recipient.'
                  : `Preparing sequential queue for ${effectiveTotal.toLocaleString()} recipients...`}
              </p>
            </div>

            {/* Overall Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-slate-300 font-semibold">
                  Overall Progress: <strong className="text-white tabular-nums">{processedCount.toLocaleString()}</strong> / <strong className="text-slate-300 tabular-nums">{effectiveTotal.toLocaleString()}</strong>
                </span>
                <span className="font-bold text-rose-400 tabular-nums">{progressPct}%</span>
              </div>
              <div className="w-full bg-slate-950 rounded-full h-2.5 p-0.5 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isCompletedState
                      ? 'bg-emerald-500'
                      : isPausedState
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.max(processedCount > 0 ? 2 : 0, progressPct)}%` }}
                />
              </div>
            </div>

            {/* 4 Clean Metric Cards - Full unwrapped titles, single-line numbers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 min-w-0">
                <p className="text-[11px] font-mono text-slate-400 uppercase font-bold">Successful</p>
                <p className="text-lg sm:text-xl font-extrabold text-emerald-400 font-mono mt-1 tabular-nums whitespace-nowrap">
                  {effectiveSent.toLocaleString()}
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums whitespace-nowrap">
                  of {effectiveTotal.toLocaleString()} total
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 min-w-0">
                <p className="text-[11px] font-mono text-slate-400 uppercase font-bold">Failed</p>
                <p className="text-lg sm:text-xl font-extrabold text-rose-400 font-mono mt-1 tabular-nums whitespace-nowrap">
                  {effectiveFailed.toLocaleString()}
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5 whitespace-nowrap">
                  Delivery errors
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 min-w-0">
                <p className="text-[11px] font-mono text-slate-400 uppercase font-bold">Remaining</p>
                <p className="text-lg sm:text-xl font-extrabold text-amber-300 font-mono mt-1 tabular-nums whitespace-nowrap">
                  {effectiveRemaining.toLocaleString()}
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5 whitespace-nowrap">
                  Awaiting send
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 min-w-0">
                <p className="text-[11px] font-mono text-slate-400 uppercase font-bold">Batch Total</p>
                <p className="text-lg sm:text-xl font-extrabold text-white font-mono mt-1 tabular-nums whitespace-nowrap">
                  {effectiveTotal.toLocaleString()}
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums whitespace-nowrap">
                  #{effectiveStart}–#{effectiveEnd}
                </p>
              </div>
            </div>

            {(jobProgress?.unsubscribedExcludedCount ?? 0) > 0 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-mono text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {jobProgress!.unsubscribedExcludedCount!.toLocaleString()} unsubscribed / suppressed recipient(s) excluded from this batch dispatch.
                </span>
              </div>
            )}

            {/* Dedicated Bottom LIVE CONTROL Strip - Never overlaps metric cards */}
            <div className="p-3.5 bg-slate-950/90 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-[11px] font-mono text-slate-400 uppercase font-bold">LIVE CONTROL</p>
                <p className="text-xs text-slate-300">
                  {isLiveActive
                    ? 'Sending continues automatically across chunks with duplicate prevention.'
                    : isPausedState
                    ? 'Paused safely. Resume sends only remaining unsent recipients.'
                    : isCompletedState
                    ? 'All eligible recipients in this batch were processed.'
                    : 'Use Retry Failed or Resume Sending to complete delivery.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {effectiveJobId && isLiveActive && (
                  <button
                    type="button"
                    onClick={() => handlePauseBatch(effectiveJobId)}
                    disabled={activeActionBatchId === effectiveJobId}
                    className="min-h-[40px] px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>{activeActionBatchId === effectiveJobId ? 'Pausing...' : 'Pause'}</span>
                  </button>
                )}

                {effectiveJobId && !isLiveActive && effectiveRemaining > 0 && (
                  <button
                    type="button"
                    onClick={() => handleResumeBatch(effectiveJobId)}
                    disabled={activeActionBatchId === effectiveJobId}
                    className="min-h-[40px] px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{activeActionBatchId === effectiveJobId ? 'Resuming...' : `Resume Sending (${effectiveRemaining})`}</span>
                  </button>
                )}

                {effectiveJobId && !isLiveActive && effectiveFailed > 0 && (
                  <button
                    type="button"
                    onClick={() => handleRetryFailed(effectiveJobId)}
                    disabled={retryingBatchId === effectiveJobId}
                    className="min-h-[40px] px-3.5 py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{retryingBatchId === effectiveJobId ? 'Retrying...' : `Retry Failed (${effectiveFailed})`}</span>
                  </button>
                )}

                {effectiveJobId && (
                  <button
                    type="button"
                    onClick={() => handleManualRefreshJob(effectiveJobId)}
                    disabled={activeActionBatchId === effectiveJobId}
                    className="min-h-[40px] px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${activeActionBatchId === effectiveJobId ? 'animate-spin text-rose-400' : ''}`} />
                    <span>Refresh Status</span>
                  </button>
                )}

                {!isLiveActive && (
                  <button
                    type="button"
                    onClick={() => setIsPanelDismissed(true)}
                    className="min-h-[40px] px-3 py-2 bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300 rounded-xl text-xs font-bold inline-flex items-center space-x-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Dismiss</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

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
                          className={`text-xs font-bold ${
                            item.status === 'completed'
                              ? 'text-emerald-400'
                              : item.status === 'sending'
                              ? 'text-sky-400'
                              : item.status === 'paused'
                              ? 'text-amber-300'
                              : item.status === 'retrying'
                              ? 'text-purple-300'
                              : item.status === 'partially_completed' || item.status === 'partially_failed'
                              ? 'text-amber-400'
                              : item.status === 'cancelled'
                              ? 'text-slate-400'
                              : 'text-rose-400'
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
                            : item.status === 'partially_completed' || item.status === 'partially_failed'
                            ? 'Partially failed'
                            : item.status === 'cancelled'
                            ? 'Cancelled'
                            : 'Failed'}
                        </span>
                      </td>
                      <td className="p-3 text-center space-x-1.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedDetailBatch(item)}
                          className="min-h-[36px] px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-lg text-[10px] cursor-pointer inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3 h-3 text-sky-400" />
                          <span>View Details</span>
                        </button>

                        {(item.status === 'paused' || (hasPending && item.status !== 'cancelled' && item.status !== 'sending')) && (
                          <button
                            type="button"
                            onClick={(e) => handleResumeBatch(item.id, e)}
                            disabled={activeActionBatchId === item.id}
                            className="min-h-[36px] px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 text-emerald-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center space-x-1"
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
                            className="min-h-[36px] px-2.5 py-1 bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 text-amber-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center space-x-1"
                          >
                            <Pause className="w-3 h-3 text-amber-400" />
                            <span>{activeActionBatchId === item.id ? 'Pausing...' : 'Pause'}</span>
                          </button>
                        )}

                        {(item.status === 'sending' || item.status === 'paused' || item.status === 'retrying') && (
                          <button
                            type="button"
                            onClick={(e) => handleCancelSingleBatch(item.id, e)}
                            disabled={activeActionBatchId === item.id}
                            className="min-h-[36px] px-2.5 py-1 bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 text-rose-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center space-x-1"
                          >
                            <XCircle className="w-3 h-3 text-rose-400" />
                            <span>Cancel</span>
                          </button>
                        )}

                        {hasFailed && (
                          <button
                            type="button"
                            onClick={(e) => handleRetryFailed(item.id, e)}
                            disabled={retryingBatchId === item.id}
                            className="min-h-[36px] px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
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
      <CenteredViewportModal
        isOpen={Boolean(showRecipientsPreviewModal && preparedBatch)}
        onClose={() => setShowRecipientsPreviewModal(false)}
        maxWidthClass="max-w-2xl"
      >
        {preparedBatch && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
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
        )}
      </CenteredViewportModal>

      {/* 9. CONFIRM & START SENDING MODAL */}
      <CenteredViewportModal
        isOpen={Boolean(showConfirmSendModal && preparedBatch)}
        onClose={() => setShowConfirmSendModal(false)}
        maxWidthClass="max-w-lg"
      >
        {preparedBatch && (
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl w-full p-6 space-y-5 shadow-2xl">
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
        )}
      </CenteredViewportModal>

      {/* 10. BATCH DETAILS DEDICATED MODAL (FIXES CRASH PERMANENTLY) */}
      <CenteredViewportModal
        isOpen={Boolean(selectedDetailBatch)}
        onClose={() => {
          setSelectedDetailBatch(null);
          setDetailSearchQuery('');
        }}
        maxWidthClass="max-w-4xl"
      >
        {selectedDetailBatch && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] flex flex-col text-left">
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
                        : selectedDetailBatch.status === 'cancelled'
                        ? 'bg-slate-800 border border-slate-700 text-slate-300'
                        : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                    }`}
                  >
                    Status:{' '}
                    {selectedDetailBatch.status === 'completed'
                      ? 'Completed'
                      : selectedDetailBatch.status === 'paused'
                      ? 'Paused'
                      : selectedDetailBatch.status === 'cancelled'
                      ? 'Cancelled'
                      : selectedDetailBatch.status === 'sending'
                      ? 'Sending'
                      : selectedDetailBatch.status === 'failed'
                      ? 'Failed'
                      : 'Partially failed'}
                  </span>
                  <span className="px-2.5 py-1 bg-slate-800 border border-slate-700 text-slate-300 font-mono text-xs rounded-lg">
                    ID: {selectedDetailBatch.id}
                  </span>
                </div>
                <h3 className="text-white font-bold text-lg font-display pt-1">
                  Recipient Range: Emails {selectedDetailBatch.startPosition ?? 1}–{selectedDetailBatch.endPosition ?? 1}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const csv = buildNewsletterReportCsv(
                      (selectedDetailBatch.recipients || []).map(r => ({
                        serialNumber: r.serialNumber,
                        email: r.email,
                        status: r.status,
                        resendMessageId: r.messageId || r.resendMessageId,
                        lastError: r.error,
                        sentAt: r.sentAt,
                        deliveredAt: r.deliveredAt,
                        updatedAt: r.updatedAt || r.sentAt
                      })),
                      {
                        campaignId: selectedDetailBatch.id,
                        subject: selectedDetailBatch.subject || selectedDetailBatch.campaignId,
                        serialOffset: selectedDetailBatch.startPosition || 1
                      }
                    );
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `tonygists-batch-${selectedDetailBatch.id}.csv`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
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
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-xs font-mono tabular-nums">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Requested</p>
                <p className="text-base font-bold text-white mt-1">
                  {selectedDetailBatch.requestedCount ?? 'Not available'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Actual</p>
                <p className="text-base font-bold text-white mt-1">
                  {selectedDetailBatch.actualRecipientCount ?? 'Not available'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Successfully Sent</p>
                <p className="text-base font-bold text-emerald-400 mt-1">
                  {selectedDetailBatch.successfulCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Failed</p>
                <p className={`text-base font-bold mt-1 ${(selectedDetailBatch.failedCount || 0) > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                  {selectedDetailBatch.failedCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-amber-400 uppercase font-bold">Excluded / Unsubscribed</p>
                <p className="text-base font-bold text-amber-300 mt-1">
                  {selectedDetailBatch.unsubscribedExcludedCount ?? selectedDetailBatch.skippedCount ?? '0'}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <p className="text-[10px] text-slate-500 uppercase font-bold">Created Date</p>
                <p className="text-[11px] font-bold text-slate-300 mt-1">
                  {safeFormatDate(selectedDetailBatch.createdAt)}
                </p>
              </div>
            </div>

            {/* Timestamps Row */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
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

              {Array.isArray(selectedDetailBatch.recipients) && selectedDetailBatch.recipients.some(r => r.status === 'pending' || r.status === 'retrying') && selectedDetailBatch.status !== 'cancelled' && (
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

              {(selectedDetailBatch.status === 'sending' || selectedDetailBatch.status === 'paused' || selectedDetailBatch.status === 'retrying') && (
                <button
                  type="button"
                  onClick={() => handleCancelSingleBatch(selectedDetailBatch.id)}
                  disabled={activeActionBatchId === selectedDetailBatch.id}
                  className="px-3 py-1 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel Batch</span>
                </button>
              )}

              {((selectedDetailBatch.failedCount || 0) > 0 || (selectedDetailBatch.failedRecipients && selectedDetailBatch.failedRecipients.length > 0)) && (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailStatusFilter(detailStatusFilter === 'failed' ? 'all' : 'failed')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      detailStatusFilter === 'failed'
                        ? 'bg-rose-600 text-white border-rose-500'
                        : 'bg-slate-900 text-rose-300 border-slate-700'
                    }`}
                  >
                    {detailStatusFilter === 'failed' ? 'Showing Failed Report' : 'Failed Delivery Report'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRetryFailed(selectedDetailBatch.id)}
                    disabled={retryingBatchId === selectedDetailBatch.id}
                    className="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    {retryingBatchId === selectedDetailBatch.id ? 'Retrying Failed...' : 'Retry Failed Emails'}
                  </button>
                </>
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
                  <option value="delivered">Confirmed Delivered</option>
                  <option value="sent">Accepted by Resend</option>
                  <option value="bounced">Bounced</option>
                  <option value="complained">Complained / Spam</option>
                  <option value="failed">Failed Delivery</option>
                  <option value="skipped">Excluded / Unsubscribed</option>
                  <option value="pending">Pending / Queued</option>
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
                              rec.status === 'delivered'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : rec.status === 'sent'
                                ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30'
                                : rec.status === 'bounced' || rec.status === 'complained' || rec.status === 'failed'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                                : rec.status === 'skipped'
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {rec.status === 'skipped' ? 'Excluded' : rec.status || 'pending'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-400 text-[11px]">
                          {rec.sentAt && rec.sentAt !== 'Not available' ? `${safeFormatDate(rec.sentAt)} ${safeFormatTime(rec.sentAt)}` : 'Not available'}
                        </td>
                        <td className="p-3 text-[11px]">
                          {rec.status === 'failed' ? (
                            <span className="text-rose-400 font-sans">{rec.error || 'Dispatch rejected'}</span>
                          ) : rec.status === 'skipped' ? (
                            <span className="text-amber-300 font-sans">{rec.error || 'Excluded: Unsubscribed from newsletter'}</span>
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
        )}
      </CenteredViewportModal>

      {/* 11. PROTECTED CAMPAIGN RESET MODAL */}
      <CenteredViewportModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        maxWidthClass="max-w-md"
      >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-6 space-y-4 shadow-2xl text-left">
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
      </CenteredViewportModal>

      {/* 12. FULL HIGH-CONTRAST NEWSLETTER PREVIEW MODAL (LIGHT/DARK + DESKTOP/MOBILE) */}
      <CenteredViewportModal
        isOpen={fullPreviewOpen}
        onClose={() => setFullPreviewOpen(false)}
        maxWidthClass="max-w-4xl"
      >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-4 sm:p-5 space-y-4 shadow-2xl max-h-[92vh] flex flex-col"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <h4 className="text-white font-display font-bold text-sm truncate">
                  Newsletter Content Preview — {subject || 'Untitled Newsletter'}
                </h4>
                <p className="text-[11px] text-slate-400 font-mono truncate">
                  From: Tonygists Digest &lt;Digest@tonygists.name.ng&gt; &bull; {fullPreviewTheme === 'dark' ? 'Dark Background' : 'Light Background'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenFullPreview('light')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                    fullPreviewTheme === 'light'
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light Background</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenFullPreview('dark')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                    fullPreviewTheme === 'dark'
                      ? 'bg-slate-800 text-white border-slate-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Background</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullPreviewDevice('desktop')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    fullPreviewDevice === 'desktop' ? 'bg-rose-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullPreviewDevice('mobile')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    fullPreviewDevice === 'mobile' ? 'bg-rose-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullPreviewOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                  aria-label="Close full newsletter preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {fullPreviewWarning && (
              <div className="px-3.5 py-2.5 bg-amber-950/60 border border-amber-500/30 rounded-xl text-amber-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{fullPreviewWarning}</span>
              </div>
            )}

            <div
              className={`flex-1 overflow-auto rounded-xl p-2 sm:p-4 flex justify-center ${
                fullPreviewTheme === 'dark' ? 'bg-slate-950' : 'bg-slate-200'
              }`}
            >
              {isLoadingFullPreview && !fullPreviewHtml ? (
                <div className="py-20 text-slate-400 text-xs flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-rose-400" />
                  <span>Rendering email template preview...</span>
                </div>
              ) : (
                <iframe
                  title="Batch Newsletter Full Preview"
                  srcDoc={fullPreviewHtml}
                  className={`rounded-xl border transition-all ${
                    fullPreviewTheme === 'dark' ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-300'
                  } ${fullPreviewDevice === 'mobile' ? 'w-full max-w-[375px] h-[640px]' : 'w-full max-w-[660px] h-[640px]'}`}
                />
              )}
            </div>
          </div>
      </CenteredViewportModal>
    </div>
  );
};
