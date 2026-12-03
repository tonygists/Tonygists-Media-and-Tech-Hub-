import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlertTriangle,
  BarChart3,
  Bold,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  Globe,
  Heading2,
  Heading3,
  History,
  Image as ImageIcon,
  Italic,
  Layers,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Mail,
  Monitor,
  Moon,
  MousePointerClick,
  Paperclip,
  Pause,
  Play,
  Plus,
  Quote,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Underline,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  NewsletterAnalyticsSummary,
  NewsletterAttachment,
  NewsletterScheduleRecurrence,
  NewsletterScheduleStatus,
  ScheduledNewsletter,
  Subscriber,
} from '../../types';
import {
  cancelScheduledNewsletter,
  createScheduledNewsletter,
  deleteScheduledNewsletter,
  duplicateScheduledNewsletter,
  fetchAdminApi,
  fetchNewsletterAnalytics,
  fetchScheduledNewsletters,
  formatSubscriberCount,
  getNewsletterSubscriberCount,
  importNewsletterSubscribers,
  pauseScheduledNewsletter,
  resumeScheduledNewsletter,
  retryScheduledCampaignFailed,
  runScheduledNewsletterTick,
  sendScheduledNewsletterNow,
  updateScheduledNewsletter,
} from '../../lib/db';
import {
  BLOCKED_UNSUBSCRIBED_WARNING,
  buildCombinedSuppressionSet,
  buildNewsletterReportCsv,
  evaluateNewsletterRecipientEligibility,
  parseSpecificEmailList,
} from '../../lib/newsletterHelpers';
import {
  DEFAULT_NEWSLETTER_TIMEZONE,
  NEWSLETTER_TIMEZONES,
  computeBatchDistributionPlan,
  formatScheduledDateTime,
  normalizePastedNewsletterHtml,
  renderNewsletterEmailHtml,
  sanitizeNewsletterRichHtml,
  utcIsoToZonedParts,
  zonedDateTimeToUtcIso,
} from '../../lib/newsletterScheduling';
import {
  NewsletterEmailImageItem,
  validateNewsletterImageFile,
  uploadNewsletterImageAsset,
  normalizePersistedEmailImages,
  serializeEmailImagesForPayload,
  removeEmailImageReferencesFromHtml,
  formatNewsletterImageSize,
} from '../../lib/newsletterImageHelper';
import { NewsletterSubscribersSection } from './NewsletterSubscribersSection';

interface NewsletterSchedulingSectionProps {
  subscribers: Subscriber[];
  onRefreshSubscribers: () => Promise<void>;
  isRefreshingSubscribers: boolean;
  isLoadingSubscribers?: boolean;
  subscribersError?: string | null;
  onResubscribeSubscriber: (email: string) => Promise<void>;
  isResubscribingEmail: string | null;
  resubscribedSuccessEmail: string | null;
  onUnsubscribeSubscriber: (email: string) => Promise<void>;
  isUnsubscribingEmail: string | null;
  onDeleteSubscriber?: (idOrEmail: string) => Promise<void>;
  adminEmail?: string;
}

type StudioTab = 'composer' | 'campaigns' | 'subscribers' | 'analytics';
type CampaignFilterTab = 'all' | 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';

const AUDIENCE_GROUPS = [
  { value: 'allUpdates', label: 'All Updates (Entire Active Audience)' },
  { value: 'blogPosts', label: 'Blog Posts & Articles' },
  { value: 'newPages', label: 'New Pages & Features' },
  { value: 'newContent', label: 'New Content Releases' },
  { value: 'portfolio', label: 'Portfolio Case Studies' },
  { value: 'announcements', label: 'Company Announcements' },
  { value: 'specialUpdates', label: 'Special Deals & VTU Updates' },
];

const RECURRENCE_LABELS: Record<NewsletterScheduleRecurrence, string> = {
  none: 'One-time',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDefaultFutureSchedule(tz: string = DEFAULT_NEWSLETTER_TIMEZONE): { date: string; time: string } {
  const futureUtc = new Date(Date.now() + 60 * 60_000).toISOString();
  const parts = utcIsoToZonedParts(futureUtc, tz);
  return {
    date: parts.dateStr || new Date(Date.now() + 60 * 60_000).toISOString().slice(0, 10),
    time: parts.timeStr || '09:00',
  };
}

function getStatusDisplay(status: NewsletterScheduleStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'scheduled':
      return { label: 'Scheduled', colorClass: 'text-sky-300' };
    case 'sending':
      return { label: 'Sending', colorClass: 'text-amber-300' };
    case 'sent':
    case 'completed':
      return { label: 'Completed', colorClass: 'text-emerald-300' };
    case 'partially_failed':
      return { label: 'Partially failed', colorClass: 'text-amber-300' };
    case 'failed':
      return { label: 'Failed', colorClass: 'text-rose-300' };
    case 'paused':
      return { label: 'Paused', colorClass: 'text-orange-300' };
    case 'cancelled':
      return { label: 'Cancelled', colorClass: 'text-slate-400' };
    case 'draft':
    default:
      return { label: 'Draft', colorClass: 'text-slate-300' };
  }
}

export const NewsletterSchedulingSection: React.FC<NewsletterSchedulingSectionProps> = ({
  subscribers,
  onRefreshSubscribers,
  isRefreshingSubscribers,
  isLoadingSubscribers,
  subscribersError,
  onResubscribeSubscriber,
  isResubscribingEmail,
  resubscribedSuccessEmail,
  onUnsubscribeSubscriber,
  isUnsubscribingEmail,
  onDeleteSubscriber,
  adminEmail,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('composer');
  const [campaigns, setCampaigns] = useState<ScheduledNewsletter[]>([]);
  const [analytics, setAnalytics] = useState<NewsletterAnalyticsSummary | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isRefreshingData, setIsRefreshingData] = useState(false);

  // Campaign list filters
  const [campaignFilter, setCampaignFilter] = useState<CampaignFilterTab>('all');
  const [campaignSearch, setCampaignSearch] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Notifications
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Composer State
  const initialSlot = useMemo(() => getDefaultFutureSchedule(DEFAULT_NEWSLETTER_TIMEZONE), []);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [heading, setHeading] = useState('');
  const [bodyHtml, setBodyHtml] = useState('<p>Hello reader,</p><p>Here are the latest technology briefings and updates from <strong>TonyGists Media &amp; Tech Hub</strong>.</p>');
  const [editorMode, setEditorMode] = useState<'visual' | 'html'>('visual');
  const [bannerUrl, setBannerUrl] = useState('');
  const [buttonLabel, setButtonLabel] = useState('');
  const [buttonUrl, setButtonUrl] = useState('');
  const [category, setCategory] = useState('allUpdates');
  const [sendToMode, setSendToMode] = useState<'entireAudience' | 'batch' | 'specificEmail'>('entireAudience');
  const [specificRecipientEmail, setSpecificRecipientEmail] = useState('');
  const [emailImages, setEmailImages] = useState<NewsletterEmailImageItem[]>([]);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [imageRefreshNonce, setImageRefreshNonce] = useState<Record<string, number>>({});
  const [imageDeliveryMethod, setImageDeliveryMethod] = useState<'embed' | 'attach' | 'both'>('embed');
  const [imagePosition, setImagePosition] = useState<'top' | 'middle' | 'bottom'>('top');
  const [attachments, setAttachments] = useState<NewsletterAttachment[]>([]);

  // Scheduling & Batch Delivery State
  const [scheduleMode, setScheduleMode] = useState<'scheduled' | 'immediate'>('scheduled');
  const [scheduledDate, setScheduledDate] = useState(initialSlot.date);
  const [scheduledTime, setScheduledTime] = useState(initialSlot.time);
  const [timezone, setTimezone] = useState(DEFAULT_NEWSLETTER_TIMEZONE);
  const [recurrence, setRecurrence] = useState<NewsletterScheduleRecurrence>('none');
  const [batchSizeMode, setBatchSizeMode] = useState<'all' | '100' | '200' | '300' | '500' | 'custom'>(() => {
    try {
      return (localStorage.getItem('tonygists_sched_batch_size_mode') as any) || 'all';
    } catch {
      return 'all';
    }
  });
  const [customBatchSize, setCustomBatchSize] = useState<string>(() => {
    try {
      return localStorage.getItem('tonygists_sched_custom_batch_size') || '283';
    } catch {
      return '283';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('tonygists_sched_batch_size_mode', batchSizeMode);
    } catch {}
  }, [batchSizeMode]);

  useEffect(() => {
    try {
      localStorage.setItem('tonygists_sched_custom_batch_size', customBatchSize);
    } catch {}
  }, [customBatchSize]);
  const [batchIntervalMode, setBatchIntervalMode] = useState<'0' | '5' | '10' | '15' | '30' | 'custom'>('5');
  const [customBatchInterval, setCustomBatchInterval] = useState<string>('20');
  const [maxRetries, setMaxRetries] = useState<number>(3);
  const [subscriberScopeMode, setSubscriberScopeMode] = useState<'all' | 'custom'>('all');
  const [startSerialInput, setStartSerialInput] = useState<string>('1');
  const [endSerialInput, setEndSerialInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Upload & Editor Popovers
  const editorRef = useRef<HTMLDivElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);
  const emailImageInputRef = useRef<HTMLInputElement | null>(null);
  const replaceEmailImageInputRef = useRef<HTMLInputElement | null>(null);
  const replacingImageIdRef = useRef<string | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('https://');
  const [linkTextInput, setLinkTextInput] = useState('');

  // Preview & Test Send Modals
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light');
  const [previewSourceCampaign, setPreviewSourceCampaign] = useState<ScheduledNewsletter | null>(null);
  const [previewWarning, setPreviewWarning] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmailInput, setTestEmailInput] = useState(adminEmail || 'tonygists@gmail.com');
  const [testTargetCampaign, setTestTargetCampaign] = useState<ScheduledNewsletter | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  // Reschedule Modal
  const [rescheduleCampaign, setRescheduleCampaign] = useState<ScheduledNewsletter | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleTimezone, setRescheduleTimezone] = useState(DEFAULT_NEWSLETTER_TIMEZONE);
  const [rescheduleRecurrence, setRescheduleRecurrence] = useState<NewsletterScheduleRecurrence>('none');
  const [isSavingReschedule, setIsSavingReschedule] = useState(false);

  // History / Logs Modal
  const [historyCampaign, setHistoryCampaign] = useState<ScheduledNewsletter | null>(null);

  // Subscriber Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importCategory, setImportCategory] = useState('allUpdates');
  const [isImportingSubs, setIsImportingSubs] = useState(false);

  // Keep contentEditable synced when entering visual mode or resetting form
  useEffect(() => {
    if (editorMode === 'visual' && editorRef.current) {
      if (editorRef.current.innerHTML !== bodyHtml) {
        editorRef.current.innerHTML = bodyHtml;
      }
    }
  }, [editorMode, editingCampaignId]);

  const loadData = useCallback(async (silent: boolean = false) => {
    try {
      if (!silent) setIsRefreshingData(true);
      const res = await fetchScheduledNewsletters();
      setCampaigns(res.campaigns);
      if (res.analytics) {
        setAnalytics(res.analytics);
      } else {
        const aRes = await fetchNewsletterAnalytics().catch(() => null);
        if (aRes?.summary) setAnalytics(aRes.summary);
      }
    } catch (err: any) {
      if (!silent) {
        setFeedbackError(err?.message || 'Unable to load scheduled newsletters.');
      }
    } finally {
      setIsLoadingData(false);
      setIsRefreshingData(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Background polling while campaigns are actively sending or due soon
  useEffect(() => {
    const hasActiveOrSoon = campaigns.some((c) => {
      if (c.status === 'sending') return true;
      if (c.status === 'scheduled' && c.nextRunAtUtc) {
        const diff = Date.parse(c.nextRunAtUtc) - Date.now();
        return diff <= 90_000;
      }
      return false;
    });
    if (!hasActiveOrSoon) return;
    const timer = setInterval(() => {
      loadData(true);
    }, 8000);
    return () => clearInterval(timer);
  }, [campaigns, loadData]);

  // Helper to parse explicit ranges like "1359-1368", "1359 - 1368", "1359..1368", "1359 to 1368"
  const parseRangeString = (val: string): { isRange: boolean; start?: number; end?: number } => {
    if (!val) return { isRange: false };
    const trimmed = val.trim();
    const m = trimmed.match(/^(\d+)\s*(?:[-–—]|to|\.\.)\s*(\d+)$/i);
    if (m) {
      const s = parseInt(m[1], 10);
      const e = parseInt(m[2], 10);
      if (!isNaN(s) && !isNaN(e) && s > 0 && e > 0) {
        return { isRange: true, start: Math.min(s, e), end: Math.max(s, e) };
      }
    }
    return { isRange: false };
  };

  const detectedRange = useMemo(() => {
    if (batchSizeMode === 'custom') {
      const r = parseRangeString(customBatchSize);
      if (r.isRange) return r;
    }
    if (subscriberScopeMode === 'custom') {
      const sNum = parseInt(startSerialInput, 10);
      const eNum = parseInt(endSerialInput, 10);
      if (!isNaN(sNum) && sNum > 0) {
        return { isRange: true, start: sNum, end: !isNaN(eNum) && eNum >= sNum ? eNum : undefined };
      }
    }
    return { isRange: false };
  }, [batchSizeMode, customBatchSize, subscriberScopeMode, startSerialInput, endSerialInput]);

  const combinedSuppressedSet = useMemo(() => {
    return buildCombinedSuppressionSet(null, Array.isArray(subscribers) ? subscribers : []);
  }, [subscribers]);

  const unsubscribedAudienceCount = useMemo(() => {
    if (!Array.isArray(subscribers)) return 0;
    return subscribers.filter(
      (s) => !evaluateNewsletterRecipientEligibility(s?.email, { subscriberRecord: s }).eligible
    ).length;
  }, [subscribers]);

  const specificEmailAnalysis = useMemo(() => {
    return parseSpecificEmailList(specificRecipientEmail, combinedSuppressedSet);
  }, [specificRecipientEmail, combinedSuppressedSet]);

  const totalAudienceCount = useMemo(() => {
    return getNewsletterSubscriberCount(subscribers, category);
  }, [subscribers, category]);

  // Live recipient & batch plan calculation
  const estimatedRecipients = useMemo(() => {
    if (sendToMode === 'specificEmail') {
      return specificEmailAnalysis.eligible.length;
    }
    if (detectedRange.isRange && detectedRange.start) {
      const end = detectedRange.end ? Math.min(totalAudienceCount, detectedRange.end) : totalAudienceCount;
      return Math.max(0, end - detectedRange.start + 1);
    }
    return totalAudienceCount;
  }, [sendToMode, specificEmailAnalysis.eligible.length, detectedRange, totalAudienceCount]);

  const resolvedBatchSize = useMemo(() => {
    if (batchSizeMode === 'all') return 0;
    if (batchSizeMode === 'custom') {
      const r = parseRangeString(customBatchSize);
      if (r.isRange && r.start && r.end) {
        return Math.max(1, r.end - r.start + 1);
      }
      const parsed = parseInt(customBatchSize, 10);
      if (isNaN(parsed) || customBatchSize.trim() === '') return 200;
      return Math.max(100, Math.min(1823, parsed));
    }
    return parseInt(batchSizeMode, 10) || 200;
  }, [batchSizeMode, customBatchSize]);

  const resolvedBatchInterval = useMemo(() => {
    if (resolvedBatchSize <= 0) return 0;
    if (batchIntervalMode === 'custom') {
      return Math.max(0, Math.min(1440, parseInt(customBatchInterval, 10) || 5));
    }
    return parseInt(batchIntervalMode, 10);
  }, [resolvedBatchSize, batchIntervalMode, customBatchInterval]);

  const scheduleBatchPlan = useMemo(() => {
    const totalCount = totalAudienceCount;
    if (estimatedRecipients <= 0 || totalCount <= 0) {
      return computeBatchDistributionPlan(0, resolvedBatchSize || 200);
    }
    const startVal = detectedRange.isRange && detectedRange.start ? detectedRange.start : 1;
    const endVal = detectedRange.isRange && detectedRange.end ? detectedRange.end : (detectedRange.isRange ? totalCount : undefined);
    const effectiveBatchSize = resolvedBatchSize > 0 ? resolvedBatchSize : estimatedRecipients;
    return computeBatchDistributionPlan(totalCount, effectiveBatchSize, startVal, endVal);
  }, [totalAudienceCount, estimatedRecipients, detectedRange, resolvedBatchSize]);

  // Computed scheduled UTC time
  const computedScheduledUtc = useMemo(() => {
    if (scheduleMode !== 'scheduled' || !scheduledDate || !scheduledTime) return null;
    return zonedDateTimeToUtcIso(scheduledDate, scheduledTime, timezone);
  }, [scheduleMode, scheduledDate, scheduledTime, timezone]);

  const isScheduleInPast = useMemo(() => {
    if (scheduleMode !== 'scheduled' || !computedScheduledUtc) return false;
    return Date.parse(computedScheduledUtc) <= Date.now() - 30_000;
  }, [scheduleMode, computedScheduledUtc]);

  // Campaign counts per status
  const campaignCounts = useMemo(() => {
    const counts = { all: campaigns.length, draft: 0, scheduled: 0, sending: 0, sent: 0, failed: 0 };
    for (const c of campaigns) {
      if (c.status === 'draft') counts.draft++;
      else if (c.status === 'scheduled' || c.status === 'paused') counts.scheduled++;
      else if (c.status === 'sending') counts.sending++;
      else if (c.status === 'sent' || c.status === 'completed') counts.sent++;
      else if (c.status === 'failed' || c.status === 'partially_failed' || c.status === 'cancelled') counts.failed++;
    }
    return counts;
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    return campaigns.filter((c) => {
      const matchTab =
        campaignFilter === 'all' ||
        (campaignFilter === 'draft' && c.status === 'draft') ||
        (campaignFilter === 'scheduled' && (c.status === 'scheduled' || c.status === 'paused')) ||
        (campaignFilter === 'sending' && c.status === 'sending') ||
        (campaignFilter === 'sent' && (c.status === 'sent' || c.status === 'completed')) ||
        (campaignFilter === 'failed' && (c.status === 'failed' || c.status === 'partially_failed' || c.status === 'cancelled'));

      if (!matchTab) return false;
      if (!q) return true;
      return (
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.subject || '').toLowerCase().includes(q) ||
        String(c.category || '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, campaignFilter, campaignSearch]);

  // Editor toolbar commands
  const execEditorCmd = (cmd: string, value?: string) => {
    if (editorMode !== 'visual' || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, value);
    setBodyHtml(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrlInput.trim();
    if (!cleanUrl) return;
    if (editorMode === 'visual' && editorRef.current) {
      editorRef.current.focus();
      const sel = window.getSelection();
      const hasSel = sel && sel.toString().trim().length > 0;
      if (hasSel && !linkTextInput.trim()) {
        document.execCommand('createLink', false, cleanUrl);
      } else {
        const text = (linkTextInput.trim() || cleanUrl).replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const safeUrl = cleanUrl.replace(/"/g, '&quot;');
        document.execCommand(
          'insertHTML',
          false,
          `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${text}</a>`
        );
      }
      setBodyHtml(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
    } else {
      const text = linkTextInput.trim() || cleanUrl;
      setBodyHtml((prev) => `${prev}\n<p><a href="${cleanUrl}" target="_blank" rel="noopener noreferrer">${text}</a></p>`);
    }
    setShowLinkInput(false);
    setLinkUrlInput('https://');
    setLinkTextInput('');
  };

  const validateImagesReady = (): string | null => {
    if (emailImages.some((img) => img.status === 'uploading')) {
      return 'Please wait for all selected images to finish uploading.';
    }
    if (emailImages.some((img) => img.status === 'failed') || Object.values(brokenImageIds).some(Boolean)) {
      return 'One or more photos failed to upload or load. Please click Retry or remove the failed photo(s).';
    }
    return null;
  };

  const uploadSinglePhotoItem = async (id: string, file: File) => {
    try {
      const uploaded = await uploadNewsletterImageAsset(file);
      setBrokenImageIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setEmailImages((prev) =>
        prev.map((img) =>
          img.id === id
            ? {
                ...img,
                url: uploaded.url,
                publicUrl: uploaded.url,
                relativeUrl: uploaded.relativeUrl,
                r2Key: uploaded.r2Key,
                mimeType: uploaded.mimeType,
                status: 'uploaded',
                error: undefined,
              }
            : img
        )
      );
    } catch (err: any) {
      const msg = err?.message || 'Image upload failed.';
      setEmailImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, status: 'failed', error: msg } : img))
      );
      setFeedbackError(msg);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    const validation = validateNewsletterImageFile(file);
    if (!validation.valid) {
      setFeedbackError(validation.error || 'Unsupported banner image format.');
      return;
    }
    try {
      setIsUploadingAsset(true);
      setFeedbackError(null);
      const uploaded = await uploadNewsletterImageAsset(file);
      setBannerUrl(uploaded.url);
      setFeedbackSuccess('Banner image uploaded.');
    } catch (err: any) {
      setFeedbackError(err?.message || 'Banner upload failed.');
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleInlineBodyImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    const validation = validateNewsletterImageFile(file);
    if (!validation.valid) {
      setFeedbackError(validation.error || 'Unsupported inline image format.');
      return;
    }
    try {
      setIsUploadingAsset(true);
      setFeedbackError(null);
      const uploaded = await uploadNewsletterImageAsset(file);
      const url = uploaded.url;
      const imgHtml = `<p style="text-align:center;"><img src="${url}" alt="${file.name.replace(/"/g, '')}" style="max-width:100%;height:auto;border-radius:10px;" /></p>`;
      if (editorMode === 'visual' && editorRef.current) {
        editorRef.current.focus();
        document.execCommand('insertHTML', false, imgHtml);
        setBodyHtml(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
      } else {
        setBodyHtml((prev) => `${prev}\n${imgHtml}`);
      }
      setFeedbackSuccess('Inline image inserted into newsletter body.');
    } catch (err: any) {
      setFeedbackError(err?.message || 'Inline image upload failed.');
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleAddEmailImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setFeedbackError(null);
    const queued: Array<{ id: string; file: File }> = [];
    const newItems: NewsletterEmailImageItem[] = [];

    for (const file of Array.from(files) as File[]) {
      const validation = validateNewsletterImageFile(file);
      if (!validation.valid) {
        setFeedbackError(validation.error || `Unsupported image "${file.name}".`);
        continue;
      }
      const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const localPreviewUrl = URL.createObjectURL(file);
      newItems.push({
        id,
        filename: file.name,
        mimeType: validation.mimeType,
        url: localPreviewUrl,
        localPreviewUrl,
        size: formatNewsletterImageSize(file.size),
        status: 'uploading',
        _retryFile: file,
      });
      queued.push({ id, file });
    }

    if (e.target) e.target.value = '';
    if (queued.length === 0) return;

    setEmailImages((prev) => [...prev, ...newItems]);
    setIsUploadingAsset(true);
    try {
      for (const job of queued) {
        await uploadSinglePhotoItem(job.id, job.file);
      }
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleRetryEmailImage = async (id: string) => {
    const target = emailImages.find((img) => img.id === id);
    if (!target || target.status === 'uploading') return;

    setFeedbackError(null);
    setBrokenImageIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

    if (target._retryFile) {
      setEmailImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, status: 'uploading', error: undefined } : img))
      );
      setIsUploadingAsset(true);
      try {
        await uploadSinglePhotoItem(id, target._retryFile);
      } finally {
        setIsUploadingAsset(false);
      }
      return;
    }

    if (target.url && !target.url.startsWith('blob:')) {
      setEmailImages((prev) =>
        prev.map((img) =>
          img.id === id
            ? { ...img, status: img.status === 'failed' ? 'uploaded' : img.status, error: undefined }
            : img
        )
      );
      setImageRefreshNonce((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
      return;
    }

    replacingImageIdRef.current = id;
    replaceEmailImageInputRef.current?.click();
  };

  const handleReplaceEmailImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replacingImageIdRef.current;
    if (e.target) e.target.value = '';
    replacingImageIdRef.current = null;
    if (!file || !targetId) return;

    const validation = validateNewsletterImageFile(file);
    if (!validation.valid) {
      setFeedbackError(validation.error || `Unsupported image "${file.name}".`);
      return;
    }

    const existing = emailImages.find((img) => img.id === targetId);
    if (existing?.localPreviewUrl && existing.localPreviewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(existing.localPreviewUrl);
      } catch {}
    }

    const localPreviewUrl = URL.createObjectURL(file);
    setBrokenImageIds((prev) => {
      if (!prev[targetId]) return prev;
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setEmailImages((prev) =>
      prev.map((img) =>
        img.id === targetId
          ? {
              ...img,
              url: localPreviewUrl,
              localPreviewUrl,
              filename: file.name,
              size: formatNewsletterImageSize(file.size),
              mimeType: validation.mimeType,
              status: 'uploading',
              error: undefined,
              _retryFile: file,
            }
          : img
      )
    );

    setIsUploadingAsset(true);
    try {
      await uploadSinglePhotoItem(targetId, file);
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleRemoveEmailImage = (id: string) => {
    const target = emailImages.find((img) => img.id === id);
    if (target?.localPreviewUrl && target.localPreviewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(target.localPreviewUrl);
      } catch {}
    }
    setEmailImages((prev) => prev.filter((img) => img.id !== id));
    setBrokenImageIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (target) {
      const nextHtml = sanitizeNewsletterRichHtml(removeEmailImageReferencesFromHtml(getCurrentEditorHtml(), target));
      setBodyHtml(nextHtml);
      if (editorRef.current && editorMode === 'visual') {
        editorRef.current.innerHTML = nextHtml;
      }
    }
  };

  const handleAttachmentFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFeedbackError(null);
    const list: NewsletterAttachment[] = [];
    for (const file of Array.from(files) as File[]) {
      if (file.size > 5 * 1024 * 1024) {
        setFeedbackError(`Attachment "${file.name}" exceeds the 5 MB email limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      list.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        sizeLabel: formatFileSize(file.size),
        contentBase64: base64,
      });
    }
    if (list.length > 0) {
      setAttachments((prev) => [...prev, ...list].slice(0, 6));
    }
    if (e.target) e.target.value = '';
  };

  const resetComposer = () => {
    const slot = getDefaultFutureSchedule(DEFAULT_NEWSLETTER_TIMEZONE);
    emailImages.forEach((img) => {
      if (img.localPreviewUrl && img.localPreviewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(img.localPreviewUrl);
        } catch {}
      }
    });
    setEditingCampaignId(null);
    setTitle('');
    setSubject('');
    setHeading('');
    setBodyHtml('<p>Hello reader,</p><p>Here are the latest technology briefings and updates from <strong>TonyGists Media &amp; Tech Hub</strong>.</p>');
    setBannerUrl('');
    setButtonLabel('');
    setButtonUrl('');
    setCategory('allUpdates');
    setSendToMode('entireAudience');
    setSpecificRecipientEmail('');
    setEmailImages([]);
    setBrokenImageIds({});
    setAttachments([]);
    setImageDeliveryMethod('embed');
    setImagePosition('top');
    setScheduleMode('scheduled');
    setScheduledDate(slot.date);
    setScheduledTime(slot.time);
    setTimezone(DEFAULT_NEWSLETTER_TIMEZONE);
    setRecurrence('none');
    setBatchSizeMode('all');
    setCustomBatchSize('200');
    setBatchIntervalMode('5');
    setCustomBatchInterval('20');
    setMaxRetries(3);
    setSubscriberScopeMode('all');
    setStartSerialInput('1');
    setEndSerialInput('');
  };

  const loadCampaignIntoComposer = (c: ScheduledNewsletter) => {
    setEditingCampaignId(c.id);
    setTitle(c.title || '');
    setSubject(c.subject || '');
    setHeading(c.heading || '');
    setBodyHtml(c.body || '');
    setBannerUrl(c.bannerUrl || '');
    setButtonLabel(c.buttonLabel || '');
    setButtonUrl(c.buttonUrl || '');
    setCategory(c.category || 'allUpdates');
    setSendToMode(c.sendToMode === 'specificEmail' ? 'specificEmail' : c.sendToMode === 'batch' ? 'batch' : 'entireAudience');
    setSpecificRecipientEmail(c.specificRecipientEmail || '');
    setBrokenImageIds({});
    setEmailImages(normalizePersistedEmailImages(c.emailImages));
    setAttachments(Array.isArray(c.attachments) ? c.attachments : []);
    setImageDeliveryMethod(c.imageDeliveryMethod || 'embed');
    setImagePosition(c.imagePosition || 'top');
    setScheduleMode(c.scheduleMode === 'immediate' ? 'immediate' : 'scheduled');
    const slot = getDefaultFutureSchedule(c.timezone || DEFAULT_NEWSLETTER_TIMEZONE);
    setScheduledDate(c.scheduledDate || slot.date);
    setScheduledTime(c.scheduledTime || slot.time);
    setTimezone(c.timezone || DEFAULT_NEWSLETTER_TIMEZONE);
    setRecurrence(c.recurrence || 'none');

    const hasRange = Boolean(c.startSerial && c.endSerial && c.endSerial >= c.startSerial);
    if (hasRange) {
      setSubscriberScopeMode('custom');
      setStartSerialInput(String(c.startSerial));
      setEndSerialInput(String(c.endSerial));
      setBatchSizeMode('custom');
      setCustomBatchSize(`${c.startSerial}-${c.endSerial}`);
    } else {
      setSubscriberScopeMode(Boolean(c.startSerial && c.startSerial > 1) ? 'custom' : 'all');
      setStartSerialInput(c.startSerial ? String(c.startSerial) : '1');
      setEndSerialInput(c.endSerial ? String(c.endSerial) : '');
      const bs = Number(c.batchSize || 0);
      if (bs <= 0) {
        setBatchSizeMode('all');
      } else if (['100', '200', '300', '500'].includes(String(bs))) {
        setBatchSizeMode(String(bs) as '100' | '200' | '300' | '500');
      } else {
        setBatchSizeMode('custom');
        setCustomBatchSize(String(bs));
      }
    }

    const bi = Number(c.batchIntervalMinutes ?? 5);
    if (['0', '5', '10', '15', '30'].includes(String(bi))) {
      setBatchIntervalMode(String(bi) as '0' | '5' | '10' | '15' | '30');
    } else {
      setBatchIntervalMode('custom');
      setCustomBatchInterval(String(bi));
    }
    setMaxRetries(Math.max(1, Math.min(5, Number(c.maxRetries || 3))));

    setActiveTab('composer');
    setFeedbackError(null);
    setFeedbackSuccess(`Loaded "${c.title || c.subject}" into editor.`);
  };

  const getCurrentEditorHtml = (): string => {
    if (editorMode === 'visual' && editorRef.current) {
      return sanitizeNewsletterRichHtml(editorRef.current.innerHTML || bodyHtml);
    }
    return sanitizeNewsletterRichHtml(bodyHtml);
  };

  const handleSaveOrSchedule = async (saveAsDraft: boolean) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const cleanBody = getCurrentEditorHtml();
    setBodyHtml(cleanBody);

    const imgErr = validateImagesReady();
    if (imgErr) {
      setFeedbackError(imgErr);
      return;
    }

    if (!saveAsDraft) {
      if (batchSizeMode === 'custom') {
        const r = parseRangeString(customBatchSize);
        if (!r.isRange) {
          const parsed = parseInt(customBatchSize, 10);
          if (isNaN(parsed) || parsed < 100 || parsed > 1823 || !Number.isInteger(Number(customBatchSize))) {
            setFeedbackError('Custom batch size must be an integer between 100 and 1,823 inclusive (or enter a range like 1359-1368).');
            return;
          }
        }
      }
      if (!subject.trim()) {
        setFeedbackError('Newsletter subject line is required.');
        return;
      }
      if (!cleanBody.replace(/<[^>]+>/g, '').trim()) {
        setFeedbackError('Newsletter body content cannot be empty.');
        return;
      }
      if (sendToMode === 'specificEmail' && specificEmailAnalysis.suppressed.length > 0 && specificEmailAnalysis.eligible.length === 0) {
        setFeedbackError(BLOCKED_UNSUBSCRIBED_WARNING);
        return;
      }
      if (estimatedRecipients === 0) {
        setFeedbackError('There are 0 active eligible recipients for the selected audience.');
        return;
      }
      if (scheduleMode === 'scheduled' && (!scheduledDate || !scheduledTime || isScheduleInPast)) {
        setFeedbackError('Please choose a valid future delivery date and time.');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const isRange = Boolean(detectedRange.isRange && detectedRange.start);
      const finalStartSerial = isRange ? detectedRange.start : (subscriberScopeMode === 'custom' ? parseInt(startSerialInput, 10) || 1 : undefined);
      const finalEndSerial = isRange && detectedRange.end ? detectedRange.end : (subscriberScopeMode === 'custom' && endSerialInput.trim() ? parseInt(endSerialInput, 10) || undefined : undefined);
      const finalRecipientCount = estimatedRecipients;
      const finalBatchSize = isRange ? (detectedRange.end ? detectedRange.end - detectedRange.start! + 1 : resolvedBatchSize) : resolvedBatchSize;

      const payload = {
        title: title.trim() || subject.trim() || 'Untitled Newsletter',
        subject: subject.trim(),
        heading: heading.trim() || undefined,
        body: cleanBody,
        category,
        sendToMode,
        specificRecipientEmail,
        bannerUrl: bannerUrl.trim() || null,
        buttonLabel: buttonLabel.trim() || null,
        buttonUrl: buttonUrl.trim() || null,
        emailImages: serializeEmailImagesForPayload(emailImages),
        attachments,
        imageDeliveryMethod,
        imagePosition,
        scheduleMode,
        scheduledDate,
        scheduledTime,
        timezone,
        recurrence,
        batchSize: finalBatchSize,
        batchIntervalMinutes: resolvedBatchInterval,
        subscriberScopeMode: isRange ? 'custom' : subscriberScopeMode,
        startSerial: finalStartSerial,
        endSerial: finalEndSerial,
        recipientCountEstimate: finalRecipientCount,
        totalBatches: scheduleBatchPlan.totalBatches,
        maxRetries,
        saveAsDraft,
        reschedule: !saveAsDraft && scheduleMode === 'scheduled',
      };

      if (editingCampaignId) {
        if (!saveAsDraft && scheduleMode === 'immediate') {
          await updateScheduledNewsletter(editingCampaignId, { ...payload, keepStatus: true });
          const sentRes = await sendScheduledNewsletterNow(editingCampaignId);
          setFeedbackSuccess(sentRes.message || 'Newsletter dispatched immediately.');
        } else {
          const updRes = await updateScheduledNewsletter(editingCampaignId, payload);
          setFeedbackSuccess(updRes.message || (saveAsDraft ? 'Draft updated.' : 'Scheduled newsletter updated.'));
        }
      } else {
        const res = await createScheduledNewsletter(payload);
        setFeedbackSuccess(res.message || (saveAsDraft ? 'Saved to Drafts.' : 'Newsletter scheduled.'));
      }

      await loadData(true);
      if (!saveAsDraft) {
        resetComposer();
        setActiveTab('campaigns');
      }
    } catch (err: any) {
      setFeedbackError(err?.message || 'Could not save newsletter.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenPreview = async (fromCampaign?: ScheduledNewsletter | null, themeOverride?: 'light' | 'dark') => {
    const activeCampaign = fromCampaign === undefined ? null : fromCampaign;
    const activeTheme = themeOverride || previewTheme;
    setPreviewSourceCampaign(activeCampaign);
    setPreviewTheme(activeTheme);
    setFeedbackError(null);

    const imgErr = !activeCampaign ? validateImagesReady() : null;
    const rawEmbedded = activeCampaign
      ? normalizePersistedEmailImages(activeCampaign.emailImages || [])
      : emailImages;
    const payloadImages = serializeEmailImagesForPayload(rawEmbedded);

    const payload = activeCampaign
      ? {
          subject: activeCampaign.subject || 'Newsletter Preview',
          heading: activeCampaign.heading || activeCampaign.title || activeCampaign.subject,
          body: activeCampaign.body || 'Your email message body will appear here.',
          bannerUrl: activeCampaign.bannerUrl || '',
          buttonLabel: activeCampaign.buttonLabel || '',
          buttonUrl: activeCampaign.buttonUrl || '',
          emailImages: payloadImages,
          attachments: activeCampaign.attachments || [],
          imageDeliveryMethod: activeCampaign.imageDeliveryMethod || 'embed',
          imagePosition: activeCampaign.imagePosition || 'top',
          theme: activeTheme,
        }
      : {
          subject: subject.trim() || 'Newsletter Preview',
          heading: heading.trim() || title.trim() || subject.trim(),
          body: getCurrentEditorHtml() || 'Your email message body will appear here.',
          bannerUrl: bannerUrl.trim(),
          buttonLabel: buttonLabel.trim(),
          buttonUrl: buttonUrl.trim(),
          emailImages: payloadImages,
          attachments,
          imageDeliveryMethod,
          imagePosition,
          theme: activeTheme,
        };

    const localFallbackHtml = renderNewsletterEmailHtml({
      subject: payload.subject,
      heading: payload.heading,
      body: payload.body,
      bannerUrl: payload.bannerUrl || undefined,
      buttonLabel: payload.buttonLabel || undefined,
      buttonUrl: payload.buttonUrl || undefined,
      unsubscribeUrl: 'https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token',
      embeddedImages: rawEmbedded.map((img) => ({
        url: img.publicUrl || img.dataUrl || '',
        publicUrl: img.publicUrl || img.dataUrl || '',
        filename: img.filename,
        cid: img.cid,
        mimeType: img.mimeType,
      })),
      imageDeliveryMethod: payload.imageDeliveryMethod,
      imagePosition: payload.imagePosition,
      useCidForEmail: false,
      theme: activeTheme,
    });

    setPreviewTitle(payload.subject || 'Newsletter Preview');
    setPreviewWarning(imgErr);
    setPreviewHtml(localFallbackHtml);
    setPreviewModalOpen(true);
    setIsLoadingPreview(true);

    try {
      const res = await fetchAdminApi('/api/newsletter/preview', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.html) {
        setPreviewHtml(data.html);
        if (Array.isArray(data.warnings) && data.warnings.length > 0) {
          setPreviewWarning(data.warnings.join(' '));
        }
        if (!activeCampaign && payloadImages.length > 0) {
          setEmailImages((prev) =>
            prev.map((img) => (img.status === 'uploaded' ? { ...img, status: 'embedded' } : img))
          );
        }
      } else if (data?.error) {
        setPreviewWarning(imgErr ? `${imgErr} (${data.error})` : data.error);
      }
    } catch (err: any) {
      if (!imgErr) {
        setPreviewWarning(`Showing instant local preview (server renderer unreachable: ${err?.message || 'network error'}).`);
      }
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = testEmailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFeedbackError('Please enter a valid test recipient email address.');
      return;
    }
    if (combinedSuppressedSet.has(cleanEmail)) {
      setFeedbackError(BLOCKED_UNSUBSCRIBED_WARNING);
      return;
    }

    const c = testTargetCampaign;
    if (!c) {
      const imgErr = validateImagesReady();
      if (imgErr) {
        setFeedbackError(imgErr);
        return;
      }
    }

    try {
      setIsSendingTest(true);
      setFeedbackError(null);
      const payloadImages = c
        ? serializeEmailImagesForPayload(normalizePersistedEmailImages(c.emailImages || []))
        : serializeEmailImagesForPayload(emailImages);
      const payload = c
        ? {
            testEmail: cleanEmail,
            subject: c.subject,
            heading: c.heading || c.title || c.subject,
            body: c.body,
            bannerUrl: c.bannerUrl || '',
            buttonLabel: c.buttonLabel || '',
            buttonUrl: c.buttonUrl || '',
            emailImages: payloadImages,
            attachments: c.attachments || [],
            imageDeliveryMethod: c.imageDeliveryMethod || 'embed',
            imagePosition: c.imagePosition || 'top',
          }
        : {
            testEmail: cleanEmail,
            subject: subject.trim() || 'Newsletter Test Dispatch',
            heading: heading.trim() || title.trim() || subject.trim(),
            body: getCurrentEditorHtml(),
            bannerUrl: bannerUrl.trim(),
            buttonLabel: buttonLabel.trim(),
            buttonUrl: buttonUrl.trim(),
            emailImages: payloadImages,
            attachments,
            imageDeliveryMethod,
            imagePosition,
          };

      const res = await fetchAdminApi('/api/newsletter/test', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Test email delivery failed.');
      }
      if (!c && payloadImages.length > 0) {
        setEmailImages((prev) =>
          prev.map((img) => (img.status === 'uploaded' ? { ...img, status: 'embedded' } : img))
        );
      }
      setFeedbackSuccess(data.message || `Test newsletter sent to ${cleanEmail}.`);
      setTestModalOpen(false);
      setTestTargetCampaign(null);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Failed to send test email.');
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleCampaignAction = async (
    c: ScheduledNewsletter,
    action: 'pause' | 'resume' | 'cancel' | 'duplicate' | 'send-now' | 'retry-failed' | 'delete'
  ) => {
    try {
      setActionBusyId(c.id);
      setFeedbackError(null);
      setFeedbackSuccess(null);

      if (action === 'pause') {
        const res = await pauseScheduledNewsletter(c.id);
        setFeedbackSuccess(res.message || 'Campaign paused.');
      } else if (action === 'resume') {
        const res = await resumeScheduledNewsletter(c.id);
        setFeedbackSuccess(res.message || 'Campaign resumed.');
      } else if (action === 'cancel') {
        const res = await cancelScheduledNewsletter(c.id);
        setFeedbackSuccess(res.message || 'Campaign cancelled.');
      } else if (action === 'duplicate') {
        const res = await duplicateScheduledNewsletter(c.id);
        setFeedbackSuccess(res.message || 'Campaign duplicated as draft.');
      } else if (action === 'send-now') {
        const res = await sendScheduledNewsletterNow(c.id);
        setFeedbackSuccess(res.message || 'Campaign dispatch started.');
      } else if (action === 'retry-failed') {
        const res = await retryScheduledCampaignFailed(c.id);
        setFeedbackSuccess(res.message || 'Retrying failed recipients only.');
      } else if (action === 'delete') {
        await deleteScheduledNewsletter(c.id);
        setConfirmDeleteId(null);
        setFeedbackSuccess('Newsletter campaign deleted.');
      }

      await loadData(true);
    } catch (err: any) {
      setFeedbackError(err?.message || `Action failed on campaign "${c.title || c.subject}".`);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleExportHistoryCsv = (c: ScheduledNewsletter) => {
    const runs = Array.isArray(c.history) ? c.history : [];
    const rows = runs.map((run, idx) => ({
      serialNumber: idx + 1,
      email: `Run ${run.runId} (${run.recipientCount} recipients)`,
      status: run.status,
      resendMessageId: run.broadcastId || '',
      sentAt: run.executedAt || '',
      deliveredAt: run.completedAt || '',
      updatedAt: c.updatedAt || '',
      lastError: run.error || (run.failedCount > 0 ? `${run.failedCount} failed` : ''),
    }));
    const csv = buildNewsletterReportCsv(rows, {
      campaignId: c.id,
      subject: c.subject || c.title || 'Scheduled Campaign Report',
      serialOffset: 1,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tonygists-scheduled-report-${c.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openRescheduleModal = (c: ScheduledNewsletter) => {
    const slot = getDefaultFutureSchedule(c.timezone || DEFAULT_NEWSLETTER_TIMEZONE);
    setRescheduleCampaign(c);
    setRescheduleDate(c.scheduledDate || slot.date);
    setRescheduleTime(c.scheduledTime || slot.time);
    setRescheduleTimezone(c.timezone || DEFAULT_NEWSLETTER_TIMEZONE);
    setRescheduleRecurrence(c.recurrence || 'none');
  };

  const handleSubmitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleCampaign) return;
    const utcIso = zonedDateTimeToUtcIso(rescheduleDate, rescheduleTime, rescheduleTimezone);
    if (!utcIso || Date.parse(utcIso) <= Date.now() - 30_000) {
      setFeedbackError('Rescheduled delivery time must be in the future.');
      return;
    }

    try {
      setIsSavingReschedule(true);
      setFeedbackError(null);
      const res = await updateScheduledNewsletter(rescheduleCampaign.id, {
        scheduledDate: rescheduleDate,
        scheduledTime: rescheduleTime,
        timezone: rescheduleTimezone,
        recurrence: rescheduleRecurrence,
        scheduleMode: 'scheduled',
        reschedule: true,
      });
      setFeedbackSuccess(res.message || 'Newsletter rescheduled.');
      setRescheduleCampaign(null);
      await loadData(true);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Failed to reschedule newsletter.');
    } finally {
      setIsSavingReschedule(false);
    }
  };

  const handleImportSubscribers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCsvText.trim()) {
      setFeedbackError('Paste email addresses or CSV rows to import.');
      return;
    }
    try {
      setIsImportingSubs(true);
      setFeedbackError(null);
      const res = await importNewsletterSubscribers({
        csvText: importCsvText,
        category: importCategory,
      });
      setFeedbackSuccess(res.message);
      setImportCsvText('');
      setImportModalOpen(false);
      await onRefreshSubscribers();
      await loadData(true);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Subscriber import failed.');
    } finally {
      setIsImportingSubs(false);
    }
  };

  const handleCsvFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportCsvText(text);
    if (e.target) e.target.value = '';
  };

  const handleManualTick = async () => {
    try {
      setIsRefreshingData(true);
      setFeedbackError(null);
      const res = await runScheduledNewsletterTick();
      if (res.dispatched.length > 0) {
        setFeedbackSuccess(`Dispatched ${res.dispatched.length} due scheduled campaign(s).`);
      } else {
        setFeedbackSuccess(`Scheduler checked ${res.checked} campaign(s); none due right now.`);
      }
      await loadData(true);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Scheduler tick failed.');
    } finally {
      setIsRefreshingData(false);
    }
  };

  return (
    <div id="newsletter-scheduling-studio" className="space-y-6 text-left">
      {/* HEADER BAR */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-850 pb-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-white text-lg font-display font-bold tracking-tight">
                NEWSLETTER SCHEDULING STUDIO
              </h3>
              <p className="text-slate-400 text-xs mt-1 max-w-2xl">
                Compose rich-text editions, schedule automated UTC &amp; Africa/Lagos dispatches, manage recurring digests, and track real delivery, open, click &amp; unsubscribe analytics.
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-1.5">
                Sender: <span className="text-slate-300">Tonygists Digest &lt;Digest@tonygists.name.ng&gt;</span> · Reply-To:{' '}
                <span className="text-slate-300">tonygiststv@tonygistsmail.name.ng</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualTick}
              disabled={isRefreshingData}
              className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              title="Run background scheduler check now"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingData ? 'animate-spin text-rose-400' : 'text-slate-400'}`} />
              <span>Sync Scheduler</span>
            </button>

            <button
              type="button"
              onClick={() => {
                resetComposer();
                setActiveTab('composer');
              }}
              className="px-3.5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer shadow-sm shadow-rose-600/25"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Newsletter</span>
            </button>
          </div>
        </div>

        {/* PRIMARY WORKSPACE TABS */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('composer')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'composer'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{editingCampaignId ? 'Edit Newsletter' : 'Create & Schedule'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('campaigns')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'campaigns'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Campaigns ({campaigns.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('subscribers')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'subscribers'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Subscribers ({subscribers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics</span>
          </button>
        </div>
      </div>

      {/* FEEDBACK BANNERS */}
      {feedbackError && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-500/40 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-200">
          <div className="flex items-center gap-2.5 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{feedbackError}</span>
          </div>
          <button type="button" onClick={() => setFeedbackError(null)} className="text-rose-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackSuccess && (
        <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2.5 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackSuccess}</span>
          </div>
          <button type="button" onClick={() => setFeedbackSuccess(null)} className="text-emerald-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =====================================================================
          TAB 1: COMPOSER & SCHEDULING STUDIO
          ===================================================================== */}
      {activeTab === 'composer' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* LEFT 2 COLS: CONTENT & MEDIA COMPOSER */}
          <div className="xl:col-span-2 bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-850 pb-4">
              <div>
                <h4 className="text-white text-sm font-display font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-rose-400" />
                  <span>{editingCampaignId ? 'Edit Scheduled / Draft Newsletter' : 'Compose Newsletter Edition'}</span>
                </h4>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Craft your subject, headline, rich formatted body, inline photos, CTA button, and downloadable attachments.
                </p>
              </div>
              {editingCampaignId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Exit Edit Mode</span>
                </button>
              )}
            </div>

            {/* Title & Subject */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                  Newsletter Title (Campaign Name) *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. November Tech Briefing #14"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                  Email Subject Line *
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. What's New in AI & West Africa Tech This Week"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                />
              </div>
            </div>

            {/* Email Heading & Banner */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                  Article Heading Inside Email (Optional)
                </label>
                <input
                  type="text"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  placeholder="Defaults to Subject if left blank"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
                    Banner Header Image URL
                  </label>
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    disabled={isUploadingAsset}
                    className="text-[11px] font-bold text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{isUploadingAsset ? 'Uploading...' : 'Upload Banner'}</span>
                  </button>
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                    onChange={handleBannerUpload}
                    className="hidden"
                  />
                </div>
                <input
                  type="url"
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://... or upload image"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                />
              </div>
            </div>

            {bannerUrl && (
              <div className="p-3 bg-slate-900/70 border border-slate-800 rounded-xl flex items-center justify-between gap-4">
                <img src={bannerUrl} alt="Newsletter Banner" className="h-16 w-28 object-contain bg-slate-950 rounded-lg border border-slate-800" />
                <div className="flex-1 min-w-0 text-xs text-slate-300 truncate font-mono">{bannerUrl}</div>
                <button
                  type="button"
                  onClick={() => setBannerUrl('')}
                  className="px-2.5 py-1.5 bg-slate-950 hover:bg-rose-950 text-slate-400 hover:text-rose-300 border border-slate-800 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            {/* RICH-TEXT EDITOR */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-slate-400 font-mono text-[10px] uppercase font-bold">
                  Newsletter Content (Rich-Text Editor) *
                </label>
                <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setBodyHtml((prev) => sanitizeNewsletterRichHtml(prev));
                      setEditorMode('visual');
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      editorMode === 'visual' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Visual Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editorRef.current) setBodyHtml(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
                      setEditorMode('html');
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer ${
                      editorMode === 'html' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>HTML Source</span>
                  </button>
                </div>
              </div>

              {/* Formatting Toolbar */}
              {editorMode === 'visual' && (
                <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-900 border border-slate-800 rounded-t-xl border-b-0">
                  <button type="button" onClick={() => execEditorCmd('bold')} title="Bold" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('italic')} title="Italic" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('underline')} title="Underline" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-5 bg-slate-800 mx-1" />
                  <button type="button" onClick={() => execEditorCmd('formatBlock', 'h2')} title="Heading 2" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('formatBlock', 'h3')} title="Heading 3" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Heading3 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('formatBlock', 'blockquote')} title="Quote" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-5 bg-slate-800 mx-1" />
                  <button type="button" onClick={() => execEditorCmd('insertUnorderedList')} title="Bullet List" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('insertOrderedList')} title="Numbered List" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <ListOrdered className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-5 bg-slate-800 mx-1" />
                  <button type="button" onClick={() => execEditorCmd('justifyLeft')} title="Align Left" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => execEditorCmd('justifyCenter')} title="Align Center" className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-5 bg-slate-800 mx-1" />
                  <button
                    type="button"
                    onClick={() => setShowLinkInput((v) => !v)}
                    title="Insert Link"
                    className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-xs font-bold cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-rose-400" />
                    <span>Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => inlineImageInputRef.current?.click()}
                    disabled={isUploadingAsset}
                    title="Insert Image into Content"
                    className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-xs font-bold cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                    <span>Inline Image</span>
                  </button>
                  <input
                    ref={inlineImageInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                    onChange={handleInlineBodyImageUpload}
                    className="hidden"
                  />
                </div>
              )}

              {showLinkInput && (
                <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Link label (optional if text selected)"
                    value={linkTextInput}
                    onChange={(e) => setLinkTextInput(e.target.value)}
                    className="flex-1 min-w-[160px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-rose-500"
                  />
                  <input
                    type="url"
                    placeholder="https://tonygists.name.ng/..."
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Insert Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLinkInput(false)}
                    className="px-2.5 py-1.5 bg-slate-800 text-slate-300 rounded-lg font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {editorMode === 'visual' ? (
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  data-empty={(!bodyHtml.replace(/<[^>]+>/g, '').trim() && !/<img\b/i.test(bodyHtml)) ? 'true' : 'false'}
                  data-placeholder={'Hello reader,\n\nHere are the latest technology briefings and updates...'}
                  onInput={(e) => setBodyHtml(sanitizeNewsletterRichHtml((e.target as HTMLDivElement).innerHTML))}
                  onPaste={(e) => {
                    e.preventDefault();
                    const html = e.clipboardData.getData('text/html');
                    const text = e.clipboardData.getData('text/plain');
                    const contentToInsert = html
                      ? normalizePastedNewsletterHtml(html)
                      : text
                          .replace(/&/g, '&amp;')
                          .replace(/</g, '&lt;')
                          .replace(/>/g, '&gt;')
                          .replace(/\n/g, '<br/>');
                    document.execCommand('insertHTML', false, contentToInsert);
                    if (editorRef.current) {
                      setBodyHtml(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
                    }
                  }}
                  className="tg-newsletter-rich-editor min-h-[260px] w-full bg-[#0b1220] border border-slate-700/80 rounded-b-xl p-4 text-sm text-[#f3f4f6] caret-white leading-relaxed focus:outline-none focus:border-rose-500 max-w-none"
                />
              ) : (
                <textarea
                  rows={11}
                  value={bodyHtml}
                  onChange={(e) => setBodyHtml(e.target.value)}
                  placeholder="<p>Hello reader,</p>"
                  className="tg-newsletter-source-editor w-full bg-[#0b1220] border border-slate-700/80 rounded-xl p-3.5 text-xs font-mono text-[#f3f4f6] placeholder:text-slate-400 caret-white focus:outline-none focus:border-rose-500 leading-relaxed"
                />
              )}
            </div>

            {/* CALL TO ACTION BUTTON */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                  CTA Button Label (Optional)
                </label>
                <input
                  type="text"
                  value={buttonLabel}
                  onChange={(e) => setButtonLabel(e.target.value)}
                  placeholder="e.g. Read Full Guide"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                  CTA Button Destination URL
                </label>
                <input
                  type="url"
                  value={buttonUrl}
                  onChange={(e) => setButtonUrl(e.target.value)}
                  placeholder="https://tonygists.name.ng/blog/..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* MEDIA & FILE ATTACHMENTS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Featured / Embedded Images */}
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-rose-400" />
                    <span>Newsletter Photos ({emailImages.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => emailImageInputRef.current?.click()}
                    disabled={isUploadingAsset}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-rose-300 rounded-lg font-bold cursor-pointer"
                  >
                    + Add Photo
                  </button>
                  <input
                    ref={emailImageInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                    multiple
                    onChange={handleAddEmailImage}
                    className="hidden"
                  />
                  <input
                    ref={replaceEmailImageInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                    onChange={handleReplaceEmailImage}
                    className="hidden"
                  />
                </div>

                {emailImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={imageDeliveryMethod}
                      onChange={(e) => setImageDeliveryMethod(e.target.value as any)}
                      className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                    >
                      <option value="embed">Embed Inline (CID)</option>
                      <option value="attach">Attach Only</option>
                      <option value="both">Both Inline &amp; Attach</option>
                    </select>
                    <select
                      value={imagePosition}
                      onChange={(e) => setImagePosition(e.target.value as any)}
                      className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                    >
                      <option value="top">Place at Top</option>
                      <option value="middle">Place in Middle</option>
                      <option value="bottom">Place at Bottom</option>
                    </select>
                  </div>
                )}

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {emailImages.map((img, idx) => {
                    const isBroken = Boolean(brokenImageIds[img.id]);
                    const rawPreviewSrc =
                      img.status === 'uploading'
                        ? img.localPreviewUrl || img.url
                        : img.url || img.localPreviewUrl || '';
                    const nonce = imageRefreshNonce[img.id];
                    const displaySrc =
                      nonce && rawPreviewSrc && !rawPreviewSrc.startsWith('blob:') && !rawPreviewSrc.startsWith('data:')
                        ? `${rawPreviewSrc}${rawPreviewSrc.includes('?') ? '&' : '?'}_v=${nonce}`
                        : rawPreviewSrc;

                    const statusLabel =
                      img.status === 'uploading'
                        ? 'Uploading'
                        : img.status === 'failed'
                        ? 'Failed'
                        : img.status === 'embedded'
                        ? imageDeliveryMethod === 'attach'
                          ? 'Attached'
                          : 'Embedded'
                        : 'Uploaded';

                    const statusColorClass =
                      img.status === 'uploading'
                        ? 'text-amber-400'
                        : img.status === 'failed'
                        ? 'text-rose-400'
                        : img.status === 'embedded'
                        ? 'text-emerald-400'
                        : 'text-sky-400';

                    return (
                      <div
                        key={img.id || idx}
                        className={`flex items-center gap-2.5 p-2 bg-slate-950 border rounded-lg ${
                          img.status === 'failed' ? 'border-rose-500/40' : 'border-slate-800'
                        }`}
                      >
                        <div className="w-12 h-12 bg-slate-900 border border-slate-800 rounded-md overflow-hidden shrink-0 flex items-center justify-center relative p-0.5">
                          {isBroken || !displaySrc ? (
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                          ) : (
                            <img
                              src={displaySrc}
                              alt={img.filename || `Photo ${idx + 1}`}
                              className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                              onLoad={() => {
                                setBrokenImageIds((prev) => {
                                  if (!prev[img.id]) return prev;
                                  const next = { ...prev };
                                  delete next[img.id];
                                  return next;
                                });
                              }}
                              onError={() => {
                                if (img.status === 'uploading') return;
                                setBrokenImageIds((prev) => ({ ...prev, [img.id]: true }));
                                setEmailImages((prev) =>
                                  prev.map((item) =>
                                    item.id === img.id
                                      ? { ...item, status: 'failed', error: item.error || 'Preview failed to load. Click Retry.' }
                                      : item
                                  )
                                );
                              }}
                            />
                          )}
                          {img.status === 'uploading' && (
                            <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                              <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="truncate text-slate-200 font-mono text-[11px] font-semibold">{img.filename || img.url}</div>
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                            <span>{img.size || 'Image'}</span>
                            <span>•</span>
                            <span className={`${statusColorClass} font-bold uppercase`}>{statusLabel}</span>
                          </div>
                          {img.status === 'failed' && img.error && (
                            <div className="text-[10px] text-rose-400 truncate mt-0.5">{img.error}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRetryEmailImage(img.id)}
                            disabled={img.status === 'uploading'}
                            className="text-slate-400 hover:text-amber-400 p-1 cursor-pointer disabled:opacity-40"
                            title={img.status === 'failed' || isBroken ? 'Retry upload / reload preview' : 'Refresh preview'}
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${img.status === 'uploading' ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              replacingImageIdRef.current = img.id;
                              replaceEmailImageInputRef.current?.click();
                            }}
                            disabled={img.status === 'uploading'}
                            className="text-slate-400 hover:text-sky-400 p-1 cursor-pointer disabled:opacity-40"
                            title="Replace image"
                          >
                            <Upload className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveEmailImage(img.id)}
                            className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                            title="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {emailImages.length === 0 && (
                    <p className="text-[11px] text-slate-500">Supports JPG, JPEG, PNG, WEBP (Max 10MB).</p>
                  )}
                </div>
              </div>

              {/* File Attachments */}
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-sky-400" />
                    <span>File Attachments ({attachments.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => attachmentInputRef.current?.click()}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded-lg font-bold cursor-pointer"
                  >
                    + Attach File
                  </button>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                    onChange={handleAttachmentFiles}
                    className="hidden"
                  />
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {attachments.map((att) => (
                    <div key={att.id || att.filename} className="flex items-center justify-between gap-2 p-2 bg-slate-950 border border-slate-800 rounded-lg">
                      <div className="min-w-0">
                        <div className="truncate text-slate-200 font-mono text-[11px]">{att.filename}</div>
                        <div className="text-[10px] text-slate-500">{att.sizeLabel || att.contentType}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id && a.filename !== att.filename))}
                        className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {attachments.length === 0 && (
                    <p className="text-[11px] text-slate-500">Attach PDFs, guides, or documents (max 5 MB per file).</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COL: AUDIENCE TARGETING, SCHEDULE & ACTIONS */}
          <div className="space-y-5">
            {/* AUDIENCE CARD */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-850 pb-3">
                <h5 className="text-white font-display font-bold text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-rose-400" />
                  <span>Audience &amp; Recipients</span>
                </h5>
                <span className="font-mono text-xs font-bold text-emerald-300">
                  {formatSubscriberCount(estimatedRecipients)}
                </span>
              </div>

              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-2">
                  Recipient Delivery Options *
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setSendToMode('entireAudience')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                      sendToMode === 'entireAudience'
                        ? 'bg-rose-600/20 border-rose-500 text-white shadow-sm'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-rose-400" />
                        <span>1. Send to All Subscribers</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Send immediately or on schedule to all eligible subscribers.</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-300">{formatSubscriberCount(estimatedRecipients)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSendToMode('batch')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                      sendToMode === 'batch'
                        ? 'bg-sky-600/20 border-sky-500 text-white shadow-sm'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-sky-400" />
                        <span>2. Batch Sending (Sequential Multi-Batch)</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Automated batch delivery with custom sizes &amp; timed intervals.</p>
                    </div>
                    <span className="font-mono text-[10px] bg-sky-950 text-sky-300 px-2 py-0.5 rounded border border-sky-800">
                      {scheduleBatchPlan.totalBatches} batches
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSendToMode('specificEmail')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                      sendToMode === 'specificEmail'
                        ? 'bg-amber-600/20 border-amber-500 text-white shadow-sm'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-amber-400" />
                        <span>3. Specific Email Addresses</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">Send directly to individual or comma-separated email addresses.</p>
                    </div>
                  </button>
                </div>
              </div>

              {(sendToMode === 'entireAudience' || sendToMode === 'batch') && (
                <div>
                  <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                    Target Subscriber Group / Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-rose-500"
                  >
                    {AUDIENCE_GROUPS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {sendToMode === 'specificEmail' && (
                <div className="space-y-2.5">
                  <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                    Recipient Emails (Comma or Newline)
                  </label>
                  <textarea
                    rows={3}
                    value={specificRecipientEmail}
                    onChange={(e) => {
                      setSpecificRecipientEmail(e.target.value);
                      setFeedbackError(null);
                    }}
                    placeholder="reader1@example.com, reader2@example.com"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white font-mono text-xs focus:outline-none focus:border-rose-500"
                  />
                  {specificEmailAnalysis.suppressed.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-[11px] font-mono space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span>{BLOCKED_UNSUBSCRIBED_WARNING}</span>
                      </p>
                      <p className="text-[10px] text-amber-300">
                        Unsubscribed / Excluded ({specificEmailAnalysis.suppressed.length}): {specificEmailAnalysis.suppressed.join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Eligible Subscribers before send</span>
                  <span className="text-emerald-300 font-display font-bold text-base">{estimatedRecipients}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-500">Unsubscribed / Excluded</span>
                  <span className="text-amber-300 font-bold">
                    {sendToMode === 'specificEmail'
                      ? specificEmailAnalysis.suppressed.length
                      : unsubscribedAudienceCount}
                  </span>
                </div>
              </div>
            </div>

            {/* NEWSLETTER DELIVERY SCHEDULE CARD */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
              <div className="border-b border-slate-850 pb-3">
                <h5 className="text-white font-display font-bold text-sm flex items-center gap-2 tracking-tight">
                  <CalendarClock className="w-4 h-4 text-sky-400" />
                  <span>NEWSLETTER DELIVERY SCHEDULE</span>
                </h5>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Send immediately or schedule future timed batch delivery.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleMode('immediate')}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl font-bold border text-center transition-colors cursor-pointer ${
                    scheduleMode === 'immediate'
                      ? 'bg-rose-600/20 border-rose-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  A. SEND IMMEDIATELY
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('scheduled')}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl font-bold border text-center transition-colors cursor-pointer ${
                    scheduleMode === 'scheduled'
                      ? 'bg-sky-600/20 border-sky-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  B. SCHEDULE FOR LATER
                </button>
              </div>

              {scheduleMode === 'scheduled' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                        Delivery Date *
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                        Delivery Time *
                      </label>
                      <input
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                      Time Zone (Default: Africa/Lagos)
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-rose-500"
                    >
                      {NEWSLETTER_TIMEZONES.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                      Recurring Cadence
                    </label>
                    <select
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as NewsletterScheduleRecurrence)}
                      className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-rose-500"
                    >
                      <option value="none">One-time (No recurrence)</option>
                      <option value="daily">Daily Recurring</option>
                      <option value="weekly">Weekly Recurring</option>
                      <option value="monthly">Monthly Recurring</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Batch Size & Delivery Interval Options */}
              <div className="space-y-4 pt-2 border-t border-slate-850">
                {/* Target Subscriber Scope */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
                      Target Subscriber Scope (Serial Range)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSubscriberScopeMode('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                          subscriberScopeMode === 'all'
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        All Active
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubscriberScopeMode('custom')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                          subscriberScopeMode === 'custom'
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        Custom Range
                      </button>
                    </div>
                  </div>
                  {subscriberScopeMode === 'custom' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">Start Serial #</label>
                        <input
                          type="number"
                          min={1}
                          value={startSerialInput}
                          onChange={(e) => setStartSerialInput(e.target.value)}
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono text-xs font-bold"
                          placeholder="e.g. 1359"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono text-slate-400 mb-1">End Serial #</label>
                        <input
                          type="number"
                          min={1}
                          value={endSerialInput}
                          onChange={(e) => setEndSerialInput(e.target.value)}
                          className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono text-xs font-bold"
                          placeholder="e.g. 1368"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1.5">
                    Batch Size
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'all', label: 'All at once' },
                      { id: '100', label: '100 / batch' },
                      { id: '200', label: '200 / batch' },
                      { id: '300', label: '300 / batch' },
                      { id: '500', label: '500 / batch' },
                      { id: 'custom', label: 'Custom' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBatchSizeMode(opt.id)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                          batchSizeMode === opt.id
                            ? 'bg-rose-600 border-rose-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {batchSizeMode === 'custom' && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-400 font-mono">
                          Subscribers/batch (100–1823 or Range):
                        </span>
                        <input
                          type="text"
                          value={customBatchSize}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomBatchSize(val);
                            const r = parseRangeString(val);
                            if (r.isRange && r.start && r.end) {
                              setSubscriberScopeMode('custom');
                              setStartSerialInput(String(r.start));
                              setEndSerialInput(String(r.end));
                            }
                          }}
                          className="w-56 min-h-[40px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono font-bold tabular-nums focus:outline-none focus:border-rose-500"
                          placeholder="e.g. 283 or 1359-1368"
                        />
                      </div>
                      {customBatchSize.trim() !== '' && (() => {
                        const r = parseRangeString(customBatchSize);
                        if (r.isRange && r.start && r.end) {
                          const rangeCount = r.end - r.start + 1;
                          return (
                            <p className="text-[11px] text-emerald-400 font-mono font-semibold">
                              ✓ Range detected: Subscribers #{r.start} – #{r.end} ({rangeCount} {rangeCount === 1 ? 'recipient' : 'recipients'} in 1 batch).
                            </p>
                          );
                        }
                        const num = Number(customBatchSize);
                        if (isNaN(num) || num < 100 || num > 1823 || !Number.isInteger(num)) {
                          return (
                            <p className="text-[11px] text-rose-400 font-medium">
                              Custom batch size must be an integer between 100 and 1,823 inclusive (or enter a range like 1359-1368).
                            </p>
                          );
                        }
                        return (
                          <p className="text-[11px] text-emerald-400/90 font-mono">
                            ✓ {num} subscribers per batch.
                          </p>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {batchSizeMode !== 'all' && (
                  <div className="space-y-2">
                    <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
                      Batch Interval (Delay Between Batches)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: '0', label: '0 min' },
                        { id: '5', label: '5 min' },
                        { id: '10', label: '10 min' },
                        { id: '15', label: '15 min' },
                        { id: '30', label: '30 min' },
                        { id: 'custom', label: 'Custom' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBatchIntervalMode(opt.id)}
                          className={`min-h-[40px] px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                            batchIntervalMode === opt.id
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {batchIntervalMode === 'custom' && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400 font-mono">Minutes between batches:</span>
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          value={customBatchInterval}
                          onChange={(e) => setCustomBatchInterval(e.target.value)}
                          className="w-24 min-h-[40px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold tabular-nums focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                    Retry Limit on Transient Failures
                  </label>
                  <select
                    value={maxRetries}
                    onChange={(e) => setMaxRetries(Number(e.target.value) || 3)}
                    className="w-full min-h-[40px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value={1}>1 retry attempt</option>
                    <option value={2}>2 retry attempts</option>
                    <option value={3}>3 retry attempts (Recommended)</option>
                    <option value={4}>4 retry attempts</option>
                    <option value={5}>5 retry attempts</option>
                  </select>
                </div>
              </div>

              {/* Delivery Summary */}
              <div
                className={`p-4 rounded-xl border space-y-2.5 ${
                  isScheduleInPast
                    ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                    : 'bg-slate-900/90 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                  <div className="font-mono text-[11px] uppercase font-bold tracking-wider text-sky-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>{isScheduleInPast ? 'Selected Schedule Time Is In The Past' : 'Delivery Summary & Batch Plan'}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {scheduleMode === 'immediate' ? 'Immediate Send' : 'Scheduled Delivery'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono">
                  <dt className="text-slate-400">Subject:</dt>
                  <dd className="text-white font-semibold truncate text-right">{subject.trim() || '(Not set)'}</dd>

                  <dt className="text-slate-400">Audience group:</dt>
                  <dd className="text-slate-200 text-right truncate">
                    {sendToMode === 'specificEmail' ? 'Specific Emails' : category}
                  </dd>

                  <dt className="text-slate-400">Subscriber scope:</dt>
                  <dd className="text-sky-300 font-bold text-right">
                    {detectedRange.isRange && detectedRange.start
                      ? `Range: #${detectedRange.start} – #${detectedRange.end || 'end'}`
                      : subscriberScopeMode === 'custom' && startSerialInput
                      ? `Range: #${startSerialInput} – #${endSerialInput || 'end'}`
                      : `All Active (#1 – #${totalAudienceCount})`}
                  </dd>

                  <dt className="text-slate-400">Total recipients:</dt>
                  <dd className="text-emerald-300 font-bold tabular-nums text-right text-xs">
                    {scheduleBatchPlan.targetRecipientCount.toLocaleString()}
                  </dd>

                  <dt className="text-slate-400">Selected batch size:</dt>
                  <dd className="text-white tabular-nums text-right">
                    {detectedRange.isRange && detectedRange.start
                      ? `${scheduleBatchPlan.batchSize} / batch (Range Scope)`
                      : resolvedBatchSize > 0
                      ? `${resolvedBatchSize} / batch`
                      : 'All at once'}
                  </dd>

                  <dt className="text-slate-400">Number of batches:</dt>
                  <dd className="text-white tabular-nums text-right font-bold">
                    {scheduleBatchPlan.totalBatches} {scheduleBatchPlan.totalBatches === 1 ? 'batch' : 'batches'}
                  </dd>

                  <dt className="text-slate-400">Delivery interval:</dt>
                  <dd className="text-white tabular-nums text-right">
                    {scheduleBatchPlan.totalBatches > 1 ? `${resolvedBatchInterval} min between batches` : 'Single dispatch (0 min)'}
                  </dd>

                  <dt className="text-slate-400">Scheduled start date:</dt>
                  <dd className="text-white tabular-nums text-right">
                    {scheduleMode === 'immediate' ? 'Immediate' : scheduledDate || '—'}
                  </dd>

                  <dt className="text-slate-400">Scheduled start time:</dt>
                  <dd className="text-white tabular-nums text-right">
                    {scheduleMode === 'immediate' ? 'Now' : scheduledTime || '—'}
                  </dd>

                  <dt className="text-slate-400">Time zone:</dt>
                  <dd className="text-slate-300 text-right truncate">{timezone}</dd>

                  <dt className="text-slate-400">Retry limit:</dt>
                  <dd className="text-slate-300 text-right">{maxRetries} retry attempts</dd>
                </dl>

                {/* Batch Breakdown List */}
                {scheduleBatchPlan.batches.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                      Batch Breakdown:
                    </div>
                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {scheduleBatchPlan.batches.slice(0, 4).map((b) => (
                        <div
                          key={b.batchNumber}
                          className="flex items-center justify-between text-[11px] font-mono px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80"
                        >
                          <span className="text-sky-300 font-bold">Batch #{b.batchNumber}</span>
                          <span className="text-slate-300">
                            Subscribers #{b.startSerial} – #{b.endSerial}
                          </span>
                          <span className="text-emerald-400 font-bold">{b.recipientCount} recipients</span>
                        </div>
                      ))}
                      {scheduleBatchPlan.batches.length > 4 && (
                        <div className="text-[10px] font-mono text-slate-400 text-center italic">
                          + {scheduleBatchPlan.batches.length - 4} more batches
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {scheduleMode === 'scheduled' && computedScheduledUtc && (
                  <div className="pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                    <span>Dispatch window:</span>
                    <span className="text-slate-200 font-bold">{formatScheduledDateTime(computedScheduledUtc, timezone)}</span>
                  </div>
                )}
              </div>

              {/* ACTION BUTTONS */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSaveOrSchedule(false)}
                  className="w-full min-h-[48px] py-3 px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm shadow-rose-600/30"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarClock className="w-4 h-4" />}
                  <span>
                    {scheduleMode === 'immediate'
                      ? `Send Immediately (${estimatedRecipients})`
                      : editingCampaignId
                      ? 'CONFIRM NEWSLETTER SCHEDULE (UPDATE)'
                      : 'CONFIRM NEWSLETTER SCHEDULE'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSaveOrSchedule(true)}
                    className="min-h-[44px] py-2.5 px-3 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-amber-400" />
                    <span>Save Draft</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenPreview(null)}
                    className="min-h-[44px] py-2.5 px-3 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    <span>Preview</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTestTargetCampaign(null);
                    setTestModalOpen(true);
                  }}
                  className="w-full min-h-[44px] py-2.5 px-3 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-emerald-300 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Test Newsletter</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: CAMPAIGN MANAGEMENT (ALL, DRAFTS, SCHEDULED, SENDING, SENT, FAILED)
          ===================================================================== */}
      {activeTab === 'campaigns' && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-5">
          {/* Sub-Tabs & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-850 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: `All Newsletters (${campaignCounts.all})` },
                { id: 'draft', label: `Drafts (${campaignCounts.draft})` },
                { id: 'scheduled', label: `Scheduled (${campaignCounts.scheduled})` },
                { id: 'sending', label: `Sending (${campaignCounts.sending})` },
                { id: 'sent', label: `Sent (${campaignCounts.sent})` },
                { id: 'failed', label: `Failed (${campaignCounts.failed})` },
              ] as Array<{ id: CampaignFilterTab; label: string }>).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCampaignFilter(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    campaignFilter === t.id
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[230px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={campaignSearch}
                onChange={(e) => setCampaignSearch(e.target.value)}
                placeholder="Search title or subject..."
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {isLoadingData ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-rose-400 mx-auto mb-2" />
              <p>Loading scheduled newsletters...</p>
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="py-12 px-4 text-center bg-slate-900/40 border border-dashed border-slate-800 rounded-xl space-y-3">
              <CalendarClock className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-slate-300 text-sm font-semibold">No newsletters in this tab</p>
              <button
                type="button"
                onClick={() => setActiveTab('composer')}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Newsletter</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCampaigns.map((c) => {
                const statusInfo = getStatusDisplay(c.status);
                const busy = actionBusyId === c.id;
                const scheduledText = c.nextRunAtUtc || c.scheduledForUtc
                  ? formatScheduledDateTime(c.nextRunAtUtc || c.scheduledForUtc, c.timezone || DEFAULT_NEWSLETTER_TIMEZONE)
                  : c.scheduledDate && c.scheduledTime
                  ? `${c.scheduledDate} ${c.scheduledTime} (${c.timezone || DEFAULT_NEWSLETTER_TIMEZONE})`
                  : 'Not scheduled';

                // Reconcile and calculate scope details cleanly
                const isRangeScope = Boolean(c.startSerial && c.endSerial && c.endSerial >= c.startSerial);
                const targetRecipientCount = isRangeScope
                  ? c.endSerial! - c.startSerial! + 1
                  : (c.recipientCountEstimate || 0);

                const effectiveBatchSize = c.batchSize && c.batchSize > 0
                  ? Math.min(c.batchSize, targetRecipientCount > 0 ? targetRecipientCount : c.batchSize)
                  : (targetRecipientCount > 0 ? targetRecipientCount : 200);

                const calculatedTotalBatches = isRangeScope
                  ? Math.max(1, Math.ceil(targetRecipientCount / effectiveBatchSize))
                  : (c.totalBatches || 1);

                return (
                  <div
                    key={c.id}
                    className="p-5 bg-slate-900/80 hover:bg-slate-900 border border-slate-800 rounded-2xl transition-all shadow-sm space-y-3.5"
                  >
                    {/* TOP TIER: STATUS BADGES & SCOPE METADATA */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${statusInfo.colorClass} bg-slate-950/80 border-slate-800`}>
                        {c.status === 'sent' || c.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : c.status === 'failed' || c.status === 'partially_failed' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                        ) : c.status === 'sending' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        <span>{statusInfo.label}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-300 text-[11px] font-mono">
                        {RECURRENCE_LABELS[c.recurrence || 'none']}
                      </span>

                      {/* Subscriber Scope Badge */}
                      {isRangeScope ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-600/40 text-sky-300 text-[11px] font-mono font-bold">
                          <span>Range:</span>
                          <span className="text-white">#{c.startSerial} – #{c.endSerial}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-400 text-[11px] font-mono">
                          <span>Scope: All Active</span>
                        </span>
                      )}

                      {/* Target Recipients Count Badge */}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-600/40 text-emerald-300 text-[11px] font-mono font-bold tabular-nums">
                        <span>{targetRecipientCount.toLocaleString()} {targetRecipientCount === 1 ? 'recipient' : 'recipients'}</span>
                      </span>

                      {/* Batch Plan Badge */}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-950/60 border border-purple-600/40 text-purple-300 text-[11px] font-mono tabular-nums font-bold">
                        <span>Batch {c.currentBatch || 0} of {calculatedTotalBatches} ({effectiveBatchSize}/batch · {c.batchIntervalMinutes ?? 0}m)</span>
                      </span>

                      {/* Audience Category */}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-slate-400 text-[11px] font-mono">
                        Audience: <span className="text-slate-200">{c.sendToMode === 'specificEmail' ? 'Specific Emails' : c.category || 'allUpdates'}</span>
                      </span>
                    </div>

                    {/* TITLE & SUBJECT (Full Width, crystal clear) */}
                    <div className="space-y-1">
                      <h4 className="text-white font-display font-bold text-base tracking-tight leading-snug">
                        {c.title || c.subject || 'Untitled Newsletter'}
                      </h4>
                      <p className="text-slate-300 text-xs flex items-baseline gap-1.5">
                        <span className="text-slate-500 font-mono text-[11px] uppercase font-bold">Subject:</span>
                        <span className="text-slate-200 font-medium">{c.subject || '(No subject)'}</span>
                      </p>
                    </div>

                    {/* DELIVERY & METADATA DETAILS */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono text-slate-400 bg-slate-950/60 border border-slate-850 p-2.5 rounded-xl">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">Delivery: <strong className="text-slate-200">{scheduledText}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-bold">ID:</span>
                        <span className="text-slate-300 truncate">{c.id}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-bold">Retries:</span>
                        <span className="text-slate-300">Max {c.maxRetries ?? 3}</span>
                      </div>
                      {c.stats && (c.stats.totalSent > 0 || c.stats.failed > 0) && (
                        <div className="col-span-full pt-1 border-t border-slate-850 text-slate-300 flex flex-wrap items-center gap-3">
                          <span>Delivered: <strong className="text-emerald-400">{c.stats.delivered}/{c.stats.totalSent}</strong></span>
                          <span>Failed: <strong className="text-rose-400">{c.stats.failed}</strong></span>
                          <span>Opens: <strong className="text-sky-400">{c.stats.opened}</strong></span>
                          <span>Clicks: <strong className="text-amber-400">{c.stats.clicked}</strong></span>
                        </div>
                      )}
                    </div>

                    {c.lastError && (
                      <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-300 font-mono">
                        <strong>Delivery Error:</strong> {c.lastError}
                      </div>
                    )}

                    {/* ACTION TOOLBAR (Dedicated Bottom Row with divider - NEVER squashing details) */}
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={busy || c.status === 'sending'}
                        onClick={() => loadCampaignIntoComposer(c)}
                        className="min-h-[38px] px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        title="Edit newsletter in composer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy || c.status === 'sending'}
                        onClick={() => openRescheduleModal(c)}
                        className="min-h-[38px] px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        title="Reschedule delivery date & time"
                      >
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        <span>Reschedule</span>
                      </button>

                      {(c.status === 'scheduled' || c.status === 'sending') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCampaignAction(c, 'pause')}
                          className="min-h-[38px] px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          title="Pause campaign dispatch"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}

                      {c.status === 'paused' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCampaignAction(c, 'resume')}
                          className="min-h-[38px] px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          title="Resume campaign"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      )}

                      {((c.stats?.failed || 0) > 0 || c.status === 'failed' || c.status === 'partially_failed') && (
                        <button
                          type="button"
                          disabled={busy || c.status === 'sending'}
                          onClick={() => handleCampaignAction(c, 'retry-failed')}
                          className="min-h-[38px] px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          title="Resend only to failed recipients"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Resend Failed Only</span>
                        </button>
                      )}

                      {(c.status === 'scheduled' || c.status === 'paused') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCampaignAction(c, 'cancel')}
                          className="min-h-[38px] px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          title="Cancel scheduled send"
                        >
                          <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          <span>Cancel</span>
                        </button>
                      )}

                      {c.status !== 'sending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCampaignAction(c, 'send-now')}
                          className="min-h-[38px] px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          title="Send campaign right now"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Now</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCampaignAction(c, 'duplicate')}
                        className="min-h-[38px] min-w-[38px] p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl cursor-pointer disabled:opacity-40 flex items-center justify-center"
                        title="Duplicate newsletter"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPreview(c)}
                        className="min-h-[38px] min-w-[38px] p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl cursor-pointer flex items-center justify-center"
                        title="Preview rendered email"
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-400" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTestTargetCampaign(c);
                          setTestModalOpen(true);
                        }}
                        className="min-h-[38px] min-w-[38px] p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-emerald-300 rounded-xl cursor-pointer flex items-center justify-center"
                        title="Send test email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setHistoryCampaign(c)}
                        className="min-h-[38px] min-w-[38px] p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl cursor-pointer flex items-center justify-center"
                        title="View delivery logs & run history"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteId === c.id ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCampaignAction(c, 'delete')}
                          className="min-h-[38px] px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="min-h-[38px] min-w-[38px] p-2 bg-slate-950 hover:bg-rose-950 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-400 rounded-xl cursor-pointer flex items-center justify-center"
                          title="Delete newsletter"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: SUBSCRIBER MANAGEMENT + CSV IMPORT
          ===================================================================== */}
      {activeTab === 'subscribers' && (
        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-white text-sm font-display font-bold">
                Audience Groups &amp; CSV Import
              </h4>
              <p className="text-slate-400 text-xs mt-0.5">
                Import CSV or plain email lists, assign preference groups, export CSV, or unsubscribe/restore contacts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV / Subscribers</span>
            </button>
          </div>

          <NewsletterSubscribersSection
            subscribers={subscribers}
            onRefresh={onRefreshSubscribers}
            isRefreshing={isRefreshingSubscribers}
            isLoading={isLoadingSubscribers}
            error={subscribersError}
            onResubscribe={onResubscribeSubscriber}
            isResubscribingEmail={isResubscribingEmail}
            resubscribedSuccessEmail={resubscribedSuccessEmail}
            onUnsubscribe={onUnsubscribeSubscriber}
            isUnsubscribingEmail={isUnsubscribingEmail}
            onDeleteSubscriber={onDeleteSubscriber}
          />
        </div>
      )}

      {/* =====================================================================
          TAB 4: NEWSLETTER ANALYTICS
          ===================================================================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-850 pb-4">
              <div>
                <h4 className="text-white text-sm font-display font-bold flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-rose-400" />
                  <span>Newsletter Delivery &amp; Engagement Analytics</span>
                </h4>
                <p className="text-slate-400 text-xs mt-0.5">
                  Aggregated across Resend webhooks, broadcast delivery logs, and subscriber suppression records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadData(false)}
                disabled={isRefreshingData}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingData ? 'animate-spin text-rose-400' : ''}`} />
                <span>Refresh Metrics</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-slate-400 font-bold flex items-center justify-between">
                  <span>Total Emails Sent</span>
                  <Send className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-3xl font-display font-bold text-white mt-2">
                  {analytics?.totalSent ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Across {analytics?.totalCampaigns ?? campaigns.length} campaigns
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-emerald-400 font-bold flex items-center justify-between">
                  <span>Successfully Delivered</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-3xl font-display font-bold text-emerald-300 mt-2">
                  {analytics?.totalDelivered ?? 0}
                </div>
                <div className="text-[11px] text-emerald-400/80 mt-1">
                  Delivery Rate: {analytics?.deliveryRatePct ?? 0}%
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-rose-400 font-bold flex items-center justify-between">
                  <span>Failed Emails</span>
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-3xl font-display font-bold text-rose-300 mt-2">
                  {analytics?.totalFailed ?? 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Includes rejected &amp; hard-bounced messages
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-sky-400 font-bold flex items-center justify-between">
                  <span>Open Rate</span>
                  <Eye className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-3xl font-display font-bold text-sky-300 mt-2">
                  {analytics?.openRatePct ?? 0}%
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {analytics?.totalOpened ?? 0} tracked email opens
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-amber-400 font-bold flex items-center justify-between">
                  <span>Click Rate</span>
                  <MousePointerClick className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-3xl font-display font-bold text-amber-300 mt-2">
                  {analytics?.clickRatePct ?? 0}%
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {analytics?.totalClicked ?? 0} tracked link clicks
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
                <div className="text-[11px] font-mono uppercase text-slate-400 font-bold flex items-center justify-between">
                  <span>Unsubscribed / Excluded</span>
                  <XCircle className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-3xl font-display font-bold text-white mt-2">
                  {Math.max(analytics?.totalUnsubscribes ?? 0, unsubscribedAudienceCount)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Rate: {analytics?.unsubscribeRatePct ?? 0}% · Eligible Subscribers: {analytics?.activeSubscribers ?? totalAudienceCount}
                </div>
              </div>
            </div>

            {/* Per-campaign breakdown table */}
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                    <th className="py-3 px-4">Campaign</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Sent</th>
                    <th className="py-3 px-4 text-right">Delivered</th>
                    <th className="py-3 px-4 text-right">Failed</th>
                    <th className="py-3 px-4 text-right">Opens</th>
                    <th className="py-3 px-4 text-right">Clicks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850 bg-slate-950">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No scheduled or sent campaigns recorded yet.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((c) => {
                      const s = getStatusDisplay(c.status);
                      return (
                        <tr key={c.id} className="hover:bg-slate-900/50">
                          <td className="py-3 px-4 font-sans">
                            <div className="text-white font-bold">{c.title || c.subject}</div>
                            <div className="text-[11px] text-slate-500">{c.subject}</div>
                          </td>
                          <td className={`py-3 px-4 font-bold ${s.colorClass}`}>{s.label}</td>
                          <td className="py-3 px-4 text-right text-slate-200">{c.stats?.totalSent ?? 0}</td>
                          <td className="py-3 px-4 text-right text-emerald-300">{c.stats?.delivered ?? 0}</td>
                          <td className="py-3 px-4 text-right text-rose-300">{c.stats?.failed ?? 0}</td>
                          <td className="py-3 px-4 text-right text-sky-300">{c.stats?.opened ?? 0}</td>
                          <td className="py-3 px-4 text-right text-amber-300">{c.stats?.clicked ?? 0}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: EMAIL PREVIEW MODAL (LIGHT / DARK + DESKTOP / MOBILE)
          ===================================================================== */}
      {previewModalOpen && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => setPreviewModalOpen(false)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-4 sm:p-5 space-y-4 shadow-2xl max-h-[92vh] flex flex-col my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <h4 className="text-white font-display font-bold text-sm truncate">Newsletter Preview: {previewTitle}</h4>
                <p className="text-[11px] text-slate-400 font-mono truncate">
                  From: Tonygists Digest &lt;Digest@tonygists.name.ng&gt; &bull; 16px body, 1.7 line height
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenPreview(previewSourceCampaign, 'light')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    previewTheme === 'light' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light Background</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPreview(previewSourceCampaign, 'dark')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    previewTheme === 'dark' ? 'bg-sky-600 text-white' : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Background</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    previewDevice === 'desktop' ? 'bg-rose-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    previewDevice === 'mobile' ? 'bg-rose-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="min-h-[40px] min-w-[40px] p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer flex items-center justify-center"
                  aria-label="Close newsletter preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {previewWarning && (
              <div className="px-3.5 py-2.5 bg-amber-950/60 border border-amber-500/30 rounded-xl text-amber-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{previewWarning}</span>
              </div>
            )}

            <div
              className={`flex-1 overflow-auto rounded-xl p-2 sm:p-4 flex flex-col items-center ${
                previewTheme === 'dark' ? 'bg-slate-950' : 'bg-slate-200'
              }`}
            >
              {isLoadingPreview && !previewHtml ? (
                <div className="py-20 text-slate-400 text-xs flex items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-rose-400" />
                  <span>Rendering email preview...</span>
                </div>
              ) : (
                <iframe
                  title="Newsletter Email Preview"
                  srcDoc={previewHtml}
                  className={`rounded-xl border transition-all ${
                    previewTheme === 'dark' ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-300'
                  } ${
                    previewDevice === 'mobile' ? 'w-full max-w-[375px] h-[640px]' : 'w-full max-w-[660px] h-[640px]'
                  }`}
                />
              )}

              {((previewSourceCampaign?.attachments || attachments) || []).length > 0 && (
                <div className="mt-3 p-3 bg-slate-900 border border-slate-800 rounded-xl max-w-[660px] w-full flex flex-wrap gap-2 items-center">
                  <span className="text-[10px] font-mono uppercase text-rose-400 font-bold">Attachments:</span>
                  {((previewSourceCampaign?.attachments || attachments) || []).map((att: any, idx: number) => (
                    <span
                      key={att.id || idx}
                      className="px-2.5 py-1 bg-slate-950 border border-slate-800 text-slate-200 rounded-lg text-xs font-mono"
                    >
                      {att.filename || `attachment_${idx + 1}`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: SEND TEST EMAIL MODAL
          ===================================================================== */}
      {testModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTestModalOpen(false)}
        >
          <form
            onSubmit={handleSendTestEmail}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-white font-display font-bold text-sm flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-400" />
                <span>Send Test Newsletter</span>
              </h4>
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-2">
              <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
                Test Recipient Email Address *
              </label>
              <input
                type="email"
                required
                value={testEmailInput}
                onChange={(e) => setTestEmailInput(e.target.value)}
                placeholder="admin@tonygists.name.ng"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500"
              />
              <p className="text-[11px] text-slate-500">
                Dispatched via Resend with From <span className="text-slate-300">Digest@tonygists.name.ng</span> &amp; Reply-To{' '}
                <span className="text-slate-300">tonygiststv@tonygistsmail.name.ng</span>.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSendingTest}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Send Test Email</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: RESCHEDULE MODAL
          ===================================================================== */}
      {rescheduleCampaign && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRescheduleCampaign(null)}
        >
          <form
            onSubmit={handleSubmitReschedule}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-white font-display font-bold text-sm flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-400" />
                <span>Reschedule Newsletter</span>
              </h4>
              <button type="button" onClick={() => setRescheduleCampaign(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-300 font-semibold">{rescheduleCampaign.title || rescheduleCampaign.subject}</p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">New Date *</label>
                <input
                  type="date"
                  required
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">New Time *</label>
                <input
                  type="time"
                  required
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">Time Zone</label>
              <select
                value={rescheduleTimezone}
                onChange={(e) => setRescheduleTimezone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-rose-500"
              >
                {NEWSLETTER_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">Recurrence</label>
              <select
                value={rescheduleRecurrence}
                onChange={(e) => setRescheduleRecurrence(e.target.value as NewsletterScheduleRecurrence)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-rose-500"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleCampaign(null)}
                className="px-4 py-2 bg-slate-800 text-slate-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingReschedule}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingReschedule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save New Schedule</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: RUN HISTORY & LOGS MODAL
          ===================================================================== */}
      {historyCampaign && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setHistoryCampaign(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-white font-display font-bold text-sm">
                  Delivery History &amp; Failed Reports — {historyCampaign.title || historyCampaign.subject}
                </h4>
                <p className="text-slate-400 font-mono text-[11px] mt-0.5">Campaign ID: {historyCampaign.id}</p>
              </div>
              <div className="flex items-center gap-2">
                {((historyCampaign.stats?.failed || 0) > 0 || historyCampaign.status === 'failed' || historyCampaign.status === 'partially_failed') && (
                  <button
                    type="button"
                    disabled={actionBusyId === historyCampaign.id}
                    onClick={() => handleCampaignAction(historyCampaign, 'retry-failed')}
                    className="px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Resend Failed Only</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportHistoryCsv(historyCampaign)}
                  className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  <span>Export CSV Report</span>
                </button>
                <button type="button" onClick={() => setHistoryCampaign(null)} className="text-slate-400 hover:text-white p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {(!historyCampaign.history || historyCampaign.history.length === 0) ? (
              <div className="py-8 text-center text-slate-500">
                No execution runs logged for this campaign yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {historyCampaign.history.map((run) => (
                  <div key={run.runId} className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1 font-mono tabular-nums">
                    <div className="flex items-center justify-between text-white font-bold">
                      <span>Run {run.runId}</span>
                      <span className={`uppercase text-[11px] ${run.failedCount > 0 ? 'text-amber-300' : 'text-sky-400'}`}>
                        {run.status}
                      </span>
                    </div>
                    <div className="text-slate-400 text-[11px]">
                      Executed: {new Date(run.executedAt).toLocaleString()} · Broadcast: {run.broadcastId}
                    </div>
                    <div className="text-slate-300 text-[11px]">
                      Recipients: {run.recipientCount} · Sent: {run.sentCount} · Delivered: {run.deliveredCount} · Failed: {run.failedCount}
                    </div>
                    {run.error && <div className="text-rose-400 text-[11px]">Error: {run.error}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: CSV / SUBSCRIBER IMPORT MODAL
          ===================================================================== */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setImportModalOpen(false)}
        >
          <form
            onSubmit={handleImportSubscribers}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-white font-display font-bold text-sm flex items-center gap-2">
                <Upload className="w-4 h-4 text-rose-400" />
                <span>Import Subscribers (CSV or Email List)</span>
              </h4>
              <button type="button" onClick={() => setImportModalOpen(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-1">
                  Assign Default Group
                </label>
                <select
                  value={importCategory}
                  onChange={(e) => setImportCategory(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                >
                  {AUDIENCE_GROUPS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400 font-mono text-[10px] uppercase font-bold">
                    Paste Emails or CSV Rows
                  </label>
                  <label className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer">
                    Load .csv / .txt file
                    <input type="file" accept=".csv,.txt" onChange={handleCsvFileImport} className="hidden" />
                  </label>
                </div>
                <textarea
                  rows={6}
                  value={importCsvText}
                  onChange={(e) => setImportCsvText(e.target.value)}
                  placeholder={'alice@example.com, Alice\nbob@example.com, Bob'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white font-mono text-xs focus:outline-none focus:border-rose-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Duplicates, invalid formats, and previously suppressed/unsubscribed addresses are automatically skipped.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isImportingSubs}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isImportingSubs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                <span>Import Subscribers</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
