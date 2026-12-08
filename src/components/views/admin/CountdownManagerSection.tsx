import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Code,
  Copy,
  Edit2,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Monitor,
  Palette,
  Plus,
  Power,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CountdownEvent,
  CountdownEventType,
  CountdownGradientPresetId,
  CountdownPermissionAction,
  CountdownPermissionMatrix,
  CountdownSettings,
  CountdownStatus,
  CountdownThemeMode,
} from '../../../types';
import {
  COUNTDOWN_EVENT_TYPES,
  COUNTDOWN_GRADIENT_PRESETS,
  COUNTDOWN_PERMISSION_ACTIONS,
  DEFAULT_COUNTDOWN_SETTINGS,
  FULL_COUNTDOWN_PERMISSIONS,
  buildCountdownEmbedSnippet,
  computeCountdownRemaining,
  getNextHolidayIsoDate,
  isCountdownPubliclyVisible,
  normalizeAllowedOrigins,
  normalizeCountdownSettings,
} from '../../../lib/countdownHelpers';
import {
  deleteAdminCountdownEvent,
  duplicateAdminCountdownEvent,
  fetchAdminCountdowns,
  saveAdminCountdownEvent,
  saveAdminCountdownSettings,
  updateAdminCountdownStatus,
  uploadCountdownBackgroundImage,
} from '../../../lib/countdownDb';

interface CountdownManagerSectionProps {
  isDarkMode?: boolean;
  userEmail?: string | null;
}

const TIMEZONE_OPTIONS = [
  'Africa/Lagos',
  'UTC',
  'Europe/London',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toISOString();
}

function createDraftFormState(defaultBrandingText: string, defaultBrandingUrl: string) {
  const defaultType = COUNTDOWN_EVENT_TYPES[0];
  const preset = COUNTDOWN_GRADIENT_PRESETS[defaultType.suggestedPreset];
  return {
    id: '',
    title: '',
    description: '',
    eventType: 'custom' as CountdownEventType,
    targetDateLocal: toDatetimeLocalValue(getNextHolidayIsoDate('custom')),
    timezone: 'Africa/Lagos',
    completionMessage: 'The wait is over! Welcome to the celebration.',
    themeMode: preset.themeMode as CountdownThemeMode,
    gradientPreset: 'aurora_prism' as CountdownGradientPresetId,
    backgroundColor: COUNTDOWN_GRADIENT_PRESETS.aurora_prism.primaryColor,
    secondaryBackgroundColor: COUNTDOWN_GRADIENT_PRESETS.aurora_prism.secondaryColor,
    accentColor: COUNTDOWN_GRADIENT_PRESETS.aurora_prism.accentColor,
    textColor: COUNTDOWN_GRADIENT_PRESETS.aurora_prism.textColor,
    backgroundImageUrl: '',
    showBranding: true,
    brandingText: defaultBrandingText || 'Powered by TonyGists',
    brandingUrl: defaultBrandingUrl || 'https://www.tonygists.name.ng',
    isActive: true,
    status: 'published' as CountdownStatus,
    isDefaultActive: false,
    publishAtLocal: '',
    unpublishAtLocal: '',
    allowedOriginsText: '',
    ctaLabel: '',
    ctaUrl: '',
  };
}

export const CountdownManagerSection: React.FC<CountdownManagerSectionProps> = ({
  isDarkMode = true,
  userEmail,
}) => {
  const [activeTab, setActiveTab] = useState<'events' | 'settings'>('events');
  const [events, setEvents] = useState<CountdownEvent[]>([]);
  const [settings, setSettings] = useState<CountdownSettings>(DEFAULT_COUNTDOWN_SETTINGS);
  const [permissions, setPermissions] = useState<CountdownPermissionMatrix>(FULL_COUNTDOWN_PERMISSIONS);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived' | 'active'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [isUploadingBg, setIsUploadingBg] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewThemeOverride, setPreviewThemeOverride] = useState<'configured' | 'dark' | 'light'>('configured');
  const [previewCompleted, setPreviewCompleted] = useState(false);
  const [formState, setFormState] = useState(() =>
    createDraftFormState(DEFAULT_COUNTDOWN_SETTINGS.defaultBrandingText, DEFAULT_COUNTDOWN_SETTINGS.defaultBrandingUrl)
  );

  // Embed Code Modal State
  const [embedModalEvent, setEmbedModalEvent] = useState<CountdownEvent | 'default' | null>(null);
  const [embedThemeOverride, setEmbedThemeOverride] = useState<'auto' | 'dark' | 'light'>('auto');
  const [embedContainerId, setEmbedContainerId] = useState('tonygists-countdown');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Settings Tab State
  const [settingsDraft, setSettingsDraft] = useState<CountdownSettings>(DEFAULT_COUNTDOWN_SETTINGS);
  const [globalOriginsText, setGlobalOriginsText] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchAdminCountdowns();
      setEvents(data.events);
      setSettings(data.settings);
      setSettingsDraft(data.settings);
      setGlobalOriginsText((data.settings.globalAllowedOrigins || []).join('\n'));
      setPermissions(data.permissions);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load Countdown Manager data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const metrics = useMemo(() => {
    const total = events.length;
    const live = events.filter((e) => isCountdownPubliclyVisible(e, nowMs)).length;
    const upcoming = events.filter((e) => e.isActive && Date.parse(e.targetDate) > nowMs).length;
    const defaultEv = events.find((e) => e.id === settings.defaultEventId || e.isDefaultActive) || null;
    return { total, live, upcoming, defaultEv };
  }, [events, settings.defaultEventId, nowMs]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (statusFilter === 'active' && !isCountdownPubliclyVisible(ev, nowMs)) return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && ev.status !== statusFilter) return false;
      if (typeFilter !== 'all' && ev.eventType !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${ev.title} ${ev.description} ${ev.eventType} ${(ev.allowedOrigins || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, statusFilter, typeFilter, searchQuery, nowMs]);

  const effectiveWidgetBaseUrl = useMemo(() => {
    if (settings.widgetBaseUrl && settings.widgetBaseUrl.startsWith('http')) {
      return settings.widgetBaseUrl.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://www.tonygists.name.ng';
  }, [settings.widgetBaseUrl]);

  const openCreateModal = () => {
    if (!permissions.create) {
      showToast('error', 'Your account does not have permission to create countdown events.');
      return;
    }
    setPreviewCompleted(false);
    setPreviewThemeOverride('configured');
    setFormState(createDraftFormState(settings.defaultBrandingText, settings.defaultBrandingUrl));
    setIsEditorOpen(true);
  };

  const openEditModal = (ev: CountdownEvent) => {
    if (!permissions.edit) {
      showToast('error', 'Your account does not have permission to edit countdown events.');
      return;
    }
    setPreviewCompleted(false);
    setPreviewThemeOverride('configured');
    const preset = COUNTDOWN_GRADIENT_PRESETS[ev.gradientPreset] || COUNTDOWN_GRADIENT_PRESETS.aurora_prism;
    setFormState({
      id: ev.id,
      title: ev.title,
      description: ev.description || '',
      eventType: ev.eventType || 'custom',
      targetDateLocal: toDatetimeLocalValue(ev.targetDate),
      timezone: ev.timezone || 'Africa/Lagos',
      completionMessage: ev.completionMessage || 'The event has started!',
      themeMode: ev.themeMode || preset.themeMode,
      gradientPreset: ev.gradientPreset || 'aurora_prism',
      backgroundColor: ev.backgroundColor || preset.primaryColor,
      secondaryBackgroundColor: ev.secondaryBackgroundColor || preset.secondaryColor,
      accentColor: ev.accentColor || preset.accentColor,
      textColor: ev.textColor || preset.textColor,
      backgroundImageUrl: ev.backgroundImageUrl || '',
      showBranding: ev.showBranding !== false,
      brandingText: ev.brandingText || settings.defaultBrandingText,
      brandingUrl: ev.brandingUrl || settings.defaultBrandingUrl,
      isActive: Boolean(ev.isActive),
      status: ev.status || 'published',
      isDefaultActive: Boolean(ev.isDefaultActive || ev.id === settings.defaultEventId),
      publishAtLocal: toDatetimeLocalValue(ev.publishAt),
      unpublishAtLocal: toDatetimeLocalValue(ev.unpublishAt),
      allowedOriginsText: (ev.allowedOrigins || []).join('\n'),
      ctaLabel: ev.ctaLabel || '',
      ctaUrl: ev.ctaUrl || '',
    });
    setIsEditorOpen(true);
  };

  const handleApplyEventTypeTemplate = (typeId: CountdownEventType) => {
    const spec = COUNTDOWN_EVENT_TYPES.find((t) => t.id === typeId);
    if (!spec) return;
    const preset = COUNTDOWN_GRADIENT_PRESETS[spec.suggestedPreset];
    setFormState((prev) => ({
      ...prev,
      eventType: typeId,
      title: prev.title.trim() ? prev.title : spec.defaultTitle,
      description: prev.description.trim() ? prev.description : spec.defaultDescription,
      completionMessage: spec.defaultCompletionMessage,
      targetDateLocal: toDatetimeLocalValue(getNextHolidayIsoDate(typeId)),
      gradientPreset: preset.id,
      themeMode: preset.themeMode,
      backgroundColor: preset.primaryColor,
      secondaryBackgroundColor: preset.secondaryColor,
      accentColor: preset.accentColor,
      textColor: preset.textColor,
    }));
  };

  const handleSelectGradientPreset = (presetId: CountdownGradientPresetId) => {
    const preset = COUNTDOWN_GRADIENT_PRESETS[presetId];
    setFormState((prev) => ({
      ...prev,
      gradientPreset: presetId,
      themeMode: preset.themeMode,
      backgroundColor: preset.primaryColor,
      secondaryBackgroundColor: preset.secondaryColor,
      accentColor: preset.accentColor,
      textColor: preset.textColor,
    }));
  };

  const handleBackgroundImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const uploadedUrl = await uploadCountdownBackgroundImage(file);
      setFormState((prev) => ({ ...prev, backgroundImageUrl: uploadedUrl }));
      showToast('success', 'Background image uploaded.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to upload image.');
    } finally {
      setIsUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim()) {
      showToast('error', 'Please enter an event title.');
      return;
    }
    const targetIso = fromDatetimeLocalValue(formState.targetDateLocal);
    if (!targetIso) {
      showToast('error', 'Please choose a valid target date and time.');
      return;
    }

    setIsSavingEvent(true);
    try {
      const publishAt = formState.publishAtLocal ? fromDatetimeLocalValue(formState.publishAtLocal) : null;
      const unpublishAt = formState.unpublishAtLocal ? fromDatetimeLocalValue(formState.unpublishAtLocal) : null;

      await saveAdminCountdownEvent({
        id: formState.id || undefined,
        title: formState.title.trim(),
        description: formState.description.trim(),
        eventType: formState.eventType,
        targetDate: targetIso,
        timezone: formState.timezone,
        completionMessage: formState.completionMessage.trim(),
        themeMode: formState.themeMode,
        gradientPreset: formState.gradientPreset,
        backgroundColor: formState.backgroundColor,
        secondaryBackgroundColor: formState.secondaryBackgroundColor,
        accentColor: formState.accentColor,
        textColor: formState.textColor,
        backgroundImageUrl: formState.backgroundImageUrl.trim() || undefined,
        showBranding: formState.showBranding,
        brandingText: formState.brandingText.trim(),
        brandingUrl: formState.brandingUrl.trim(),
        isActive: formState.isActive,
        status: formState.status,
        isDefaultActive: formState.isDefaultActive,
        publishAt,
        unpublishAt,
        allowedOrigins: normalizeAllowedOrigins(formState.allowedOriginsText),
        ctaLabel: formState.ctaLabel.trim() || undefined,
        ctaUrl: formState.ctaUrl.trim() || undefined,
      });

      setIsEditorOpen(false);
      await loadAll();
      showToast('success', formState.id ? 'Countdown event updated.' : 'Countdown event created.');
    } catch (err: any) {
      showToast('error', err?.message || 'Could not save countdown event.');
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleDuplicate = async (ev: CountdownEvent) => {
    if (!permissions.create) {
      showToast('error', 'Permission denied: cannot duplicate events.');
      return;
    }
    setBusyId(ev.id);
    try {
      await duplicateAdminCountdownEvent(ev.id);
      await loadAll();
      showToast('success', `Duplicated "${ev.title}" as draft.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to duplicate event.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (ev: CountdownEvent) => {
    if (!permissions.publish) {
      showToast('error', 'Permission denied: cannot activate or deactivate events.');
      return;
    }
    setBusyId(ev.id);
    try {
      const nextActive = !ev.isActive;
      await updateAdminCountdownStatus(ev.id, {
        isActive: nextActive,
        status: nextActive && ev.status === 'draft' ? 'published' : ev.status,
      });
      await loadAll();
      showToast('success', nextActive ? `"${ev.title}" is now active.` : `"${ev.title}" deactivated.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update event status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefaultEvent = async (ev: CountdownEvent) => {
    if (!permissions.publish) {
      showToast('error', 'Permission denied: cannot change the default countdown event.');
      return;
    }
    setBusyId(ev.id);
    try {
      await updateAdminCountdownStatus(ev.id, {
        isActive: true,
        status: 'published',
        isDefaultActive: true,
      });
      await loadAll();
      showToast('success', `"${ev.title}" is now the Default Active Countdown.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to set default countdown.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ev: CountdownEvent) => {
    if (!permissions.delete) {
      showToast('error', 'Permission denied: cannot delete countdown events.');
      return;
    }
    setBusyId(ev.id);
    try {
      await deleteAdminCountdownEvent(ev.id);
      await loadAll();
      showToast('success', `Deleted "${ev.title}".`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete countdown event.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.configure) {
      showToast('error', 'Permission denied: configure permission is required.');
      return;
    }
    setIsSavingSettings(true);
    try {
      const result = await saveAdminCountdownSettings({
        ...settingsDraft,
        globalAllowedOrigins: normalizeAllowedOrigins(globalOriginsText),
      });
      setSettings(result.settings);
      setSettingsDraft(result.settings);
      setPermissions(result.permissions);
      await loadAll();
      showToast('success', 'Global countdown settings & permissions saved.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save global settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddUserOverride = () => {
    const clean = newAdminEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      showToast('error', 'Enter a valid administrator email address.');
      return;
    }
    setSettingsDraft((prev) => ({
      ...prev,
      userPermissionOverrides: {
        ...prev.userPermissionOverrides,
        [clean]: { ...prev.defaultAdminPermissions },
      },
    }));
    setNewAdminEmail('');
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2200);
      showToast('success', 'Embed HTML copied to clipboard.');
    } catch {
      showToast('error', 'Clipboard copy failed — select and copy manually.');
    }
  };

  // Live preview computed values inside editor modal
  const previewRemaining = useMemo(() => {
    if (previewCompleted) {
      return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, isCompleted: true };
    }
    const iso = fromDatetimeLocalValue(formState.targetDateLocal);
    return computeCountdownRemaining(iso, nowMs);
  }, [previewCompleted, formState.targetDateLocal, nowMs]);

  const previewResolvedLight = useMemo(() => {
    if (previewThemeOverride === 'light') return true;
    if (previewThemeOverride === 'dark') return false;
    if (formState.themeMode === 'light') return true;
    if (formState.themeMode === 'auto' && typeof window !== 'undefined') {
      return window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;
    }
    return false;
  }, [previewThemeOverride, formState.themeMode]);

  const previewSnippet = useMemo(
    () =>
      buildCountdownEmbedSnippet({
        eventId: formState.id || 'default',
        baseUrl: effectiveWidgetBaseUrl,
        themeOverride: formState.themeMode,
      }),
    [formState.id, formState.themeMode, effectiveWidgetBaseUrl]
  );

  const surfaceClass = isDarkMode
    ? 'bg-slate-900/75 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const inputClass = isDarkMode
    ? 'bg-slate-950 border-slate-800 text-slate-100 placeholder-slate-500 focus:border-rose-500'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-rose-500';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-500">
            <CalendarClock className="w-4 h-4" />
            <span>Ecosystem Countdown Engine</span>
          </div>
          <h2 className="text-2xl font-display font-bold tracking-tight mt-1">
            TonyGists Smart Countdown Manager
          </h2>
          <p className={`text-sm mt-1 ${mutedText}`}>
            Create, customize, schedule, and embed responsive countdown widgets across all websites and subdomains from one central hub.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEmbedModalEvent('default')}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
              isDarkMode
                ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
            }`}
          >
            <Code className="w-4 h-4 text-rose-500" />
            <span>Copy Default Embed</span>
          </button>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className={`p-2.5 rounded-xl border text-xs font-semibold transition ${
              isDarkMode
                ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Refresh events"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {permissions.create && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Countdown</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-xl border text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{toast.message}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`p-4 rounded-2xl border ${surfaceClass}`}>
          <p className={`text-xs font-medium ${mutedText}`}>Total Countdowns</p>
          <p className="text-2xl font-display font-bold tabular-nums mt-1">{metrics.total}</p>
        </div>
        <div className={`p-4 rounded-2xl border ${surfaceClass}`}>
          <p className={`text-xs font-medium ${mutedText}`}>Live on Widgets</p>
          <p className="text-2xl font-display font-bold tabular-nums text-emerald-400 mt-1">{metrics.live}</p>
        </div>
        <div className={`p-4 rounded-2xl border ${surfaceClass}`}>
          <p className={`text-xs font-medium ${mutedText}`}>Upcoming Active</p>
          <p className="text-2xl font-display font-bold tabular-nums text-amber-400 mt-1">{metrics.upcoming}</p>
        </div>
        <div className={`p-4 rounded-2xl border ${surfaceClass}`}>
          <p className={`text-xs font-medium ${mutedText}`}>Default Active Event</p>
          <p className="text-sm font-bold truncate mt-1.5">
            {metrics.defaultEv ? metrics.defaultEv.title : 'Auto (Nearest Active)'}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3 flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'events'
                ? 'bg-rose-600 text-white'
                : isDarkMode
                ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Countdown Events ({events.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeTab === 'settings'
                ? 'bg-rose-600 text-white'
                : isDarkMode
                ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Widget Configuration &amp; RBAC</span>
          </button>
        </div>

        <div className={`text-xs flex items-center gap-1.5 ${mutedText}`}>
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            Access:{' '}
            {COUNTDOWN_PERMISSION_ACTIONS.filter((a) => permissions[a.key])
              .map((a) => a.label)
              .join(' · ') || 'Read-only'}
          </span>
        </div>
      </div>

      {/* TAB 1: COUNTDOWN EVENTS */}
      {activeTab === 'events' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search countdown events by title, description, or website domain..."
                className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs focus:outline-none ${inputClass}`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${inputClass}`}
            >
              <option value="all">All Statuses</option>
              <option value="active">Currently Live</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${inputClass}`}
            >
              <option value="all">All Event Types</option>
              {COUNTDOWN_EVENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-semibold flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={loadAll} className="underline">
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className={`p-12 rounded-2xl border text-center ${surfaceClass}`}>
              <Loader2 className="w-6 h-6 animate-spin text-rose-500 mx-auto mb-2" />
              <p className={`text-xs font-medium ${mutedText}`}>Loading Smart Countdown Manager...</p>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className={`p-12 rounded-2xl border text-center space-y-3 ${surfaceClass}`}>
              <CalendarClock className="w-8 h-8 text-rose-500 mx-auto opacity-80" />
              <h3 className="text-base font-bold">
                {events.length === 0 ? 'No countdown events created yet' : 'No matching countdown events'}
              </h3>
              <p className={`text-xs max-w-md mx-auto ${mutedText}`}>
                Create your first countdown for Christmas, New Year, Conferences, Product Launches, or School Examinations and embed it on any site with one script tag.
              </p>
              {permissions.create && events.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Countdown</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredEvents.map((ev) => {
                const rem = computeCountdownRemaining(ev.targetDate, nowMs);
                const isLive = isCountdownPubliclyVisible(ev, nowMs);
                const isDefault = Boolean(ev.isDefaultActive || ev.id === settings.defaultEventId);
                const typeSpec = COUNTDOWN_EVENT_TYPES.find((t) => t.id === ev.eventType);
                const presetSpec = COUNTDOWN_GRADIENT_PRESETS[ev.gradientPreset] || COUNTDOWN_GRADIENT_PRESETS.aurora_prism;
                const isBusy = busyId === ev.id;

                return (
                  <div
                    key={ev.id}
                    className={`rounded-2xl border p-5 transition ${surfaceClass}`}
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      {/* Swatch + Event Summary */}
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div
                          className="w-12 h-12 rounded-xl flex-shrink-0 border border-white/20 shadow-inner"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${ev.backgroundColor || presetSpec.primaryColor}, ${ev.secondaryBackgroundColor || presetSpec.secondaryColor}, ${ev.accentColor || presetSpec.accentColor})`,
                          }}
                          title={presetSpec.label}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`font-bold uppercase tracking-wider ${
                                isLive ? 'text-emerald-400' : ev.status === 'draft' ? 'text-amber-400' : mutedText
                              }`}
                            >
                              {isLive ? 'Live' : ev.isActive ? ev.status : 'Paused'}
                            </span>
                            <span className={mutedText}>·</span>
                            <span className={mutedText}>{typeSpec?.label || 'Custom Event'}</span>
                            {isDefault && (
                              <>
                                <span className={mutedText}>·</span>
                                <span className="text-amber-400 font-bold inline-flex items-center gap-1">
                                  <Star className="w-3 h-3 fill-amber-400" /> Default Active
                                </span>
                              </>
                            )}
                            <span className={mutedText}>·</span>
                            <span className={mutedText}>
                              {ev.allowedOrigins && ev.allowedOrigins.length > 0
                                ? `${ev.allowedOrigins.length} domain rule(s)`
                                : 'All authorized sites'}
                            </span>
                          </div>

                          <h3 className="text-base font-display font-bold truncate">{ev.title}</h3>
                          {ev.description && (
                            <p className={`text-xs line-clamp-2 ${mutedText}`}>{ev.description}</p>
                          )}

                          <div className={`text-[11px] flex flex-wrap items-center gap-3 pt-1 ${mutedText}`}>
                            <span>Target: {new Date(ev.targetDate).toLocaleString()} ({ev.timezone})</span>
                            <span>ID: <code className="font-mono">{ev.id}</code></span>
                          </div>
                        </div>
                      </div>

                      {/* Live Mini Remaining Display */}
                      <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
                        {rem.isCompleted ? (
                          <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold">
                            Completed
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 gap-1.5 text-center">
                            {[
                              { label: 'D', val: String(rem.days) },
                              { label: 'H', val: String(rem.hours).padStart(2, '0') },
                              { label: 'M', val: String(rem.minutes).padStart(2, '0') },
                              { label: 'S', val: String(rem.seconds).padStart(2, '0') },
                            ].map((u) => (
                              <div
                                key={u.label}
                                className={`px-2.5 py-1.5 rounded-lg border min-w-[44px] ${
                                  isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="font-bold text-sm">{u.val}</div>
                                <div className={`text-[10px] ${mutedText}`}>{u.label}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEmbedModalEvent(ev)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                            isDarkMode
                              ? 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200'
                              : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                          }`}
                          title="Get Embed HTML"
                        >
                          <Code className="w-3.5 h-3.5 text-rose-500" />
                          <span>Embed</span>
                        </button>

                        {permissions.publish && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(ev)}
                              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                                ev.isActive
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                              }`}
                              title={ev.isActive ? 'Deactivate event' : 'Activate event'}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{ev.isActive ? 'Active' : 'Inactive'}</span>
                            </button>

                            {!isDefault && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSetDefaultEvent(ev)}
                                className={`p-2 rounded-xl border text-xs transition ${
                                  isDarkMode
                                    ? 'border-slate-800 bg-slate-950 hover:bg-slate-800 text-amber-400'
                                    : 'border-slate-300 bg-white hover:bg-slate-50 text-amber-600'
                                }`}
                                title="Set as Default Active Event"
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {permissions.edit && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditModal(ev)}
                            className={`p-2 rounded-xl border text-xs transition ${
                              isDarkMode
                                ? 'border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-300'
                                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                            title="Edit countdown"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {permissions.create && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDuplicate(ev)}
                            className={`p-2 rounded-xl border text-xs transition ${
                              isDarkMode
                                ? 'border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-300'
                                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                            title="Duplicate event"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {permissions.delete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(ev)}
                            className="p-2 rounded-xl border border-rose-500/20 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-400 text-xs transition"
                            title="Delete event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GLOBAL CONFIGURATION & RBAC */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveGlobalSettings} className="space-y-6">
          {!permissions.configure && (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs font-semibold">
              Read-only view: only administrators with &ldquo;Configure&rdquo; permission (or the Super Administrator) can save changes here.
            </div>
          )}

          <div className={`p-6 rounded-2xl border space-y-5 ${surfaceClass}`}>
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Globe className="w-4 h-4 text-rose-500" />
              <h3 className="text-base font-bold">Widget Endpoint, Default Branding &amp; Authorized Sites</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold block">Default Active Countdown Event</label>
                <select
                  disabled={!permissions.configure}
                  value={settingsDraft.defaultEventId || ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, defaultEventId: e.target.value || null }))
                  }
                  className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                >
                  <option value="">Auto-select nearest active published event</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold block">Canonical Widget Host URL</label>
                <input
                  type="url"
                  disabled={!permissions.configure}
                  value={settingsDraft.widgetBaseUrl}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, widgetBaseUrl: e.target.value }))
                  }
                  placeholder="https://www.tonygists.name.ng"
                  className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold block">Default TonyGists Branding Text</label>
                <input
                  type="text"
                  disabled={!permissions.configure}
                  value={settingsDraft.defaultBrandingText}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, defaultBrandingText: e.target.value }))
                  }
                  className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold block">Default Branding Link URL</label>
                <input
                  type="url"
                  disabled={!permissions.configure}
                  value={settingsDraft.defaultBrandingUrl}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, defaultBrandingUrl: e.target.value }))
                  }
                  className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                />
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-semibold block">
                Global Authorized Domains / Subdomains (leave empty to allow all websites, or list one per line e.g. <code>*.tonygists.name.ng</code>, <code>blog.example.com</code>)
              </label>
              <textarea
                rows={3}
                disabled={!permissions.configure}
                value={globalOriginsText}
                onChange={(e) => setGlobalOriginsText(e.target.value)}
                placeholder={'*.tonygists.name.ng\ntalkio.tonygists.name.ng'}
                className={`w-full px-3.5 py-2.5 rounded-xl border font-mono text-xs ${inputClass}`}
              />
            </div>
          </div>

          {/* Role-Based Permissions Matrix */}
          <div className={`p-6 rounded-2xl border space-y-5 ${surfaceClass}`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="text-base font-bold">Role-Based Countdown Permissions (RBAC)</h3>
              </div>
              <span className={`text-xs ${mutedText}`}>
                Super Admin always retains full View · Create · Edit · Delete · Publish · Configure rights
              </span>
            </div>

            {/* Standard Admin Baseline */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                Standard Administrator Default Permissions
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {COUNTDOWN_PERMISSION_ACTIONS.map((act) => {
                  const checked = settingsDraft.defaultAdminPermissions[act.key];
                  return (
                    <label
                      key={act.key}
                      className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 text-xs ${
                        checked
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : isDarkMode
                          ? 'border-slate-800 bg-slate-950'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!permissions.configure}
                        checked={checked}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            defaultAdminPermissions: {
                              ...prev.defaultAdminPermissions,
                              [act.key]: e.target.checked,
                            },
                          }))
                        }
                        className="mt-0.5 accent-rose-600"
                      />
                      <div>
                        <div className="font-bold">{act.label}</div>
                        <div className={`text-[10px] leading-snug mt-0.5 ${mutedText}`}>{act.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Per-Admin Email Overrides */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Per-Administrator Permission Overrides
                </h4>
                {permissions.configure && (
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="admin@tonygists.name.ng"
                      className={`px-3 py-1.5 rounded-lg border text-xs ${inputClass}`}
                    />
                    <button
                      type="button"
                      onClick={handleAddUserOverride}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                    >
                      Add Admin
                    </button>
                  </div>
                )}
              </div>

              {Object.keys(settingsDraft.userPermissionOverrides || {}).length === 0 ? (
                <p className={`text-xs ${mutedText}`}>
                  No individual admin overrides added. Standard administrators inherit the baseline permissions above.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {Object.entries(settingsDraft.userPermissionOverrides).map(([emailKey, matrix]) => (
                    <div
                      key={emailKey}
                      className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-mono font-bold truncate">
                        {emailKey}
                        {userEmail && userEmail.toLowerCase() === emailKey && (
                          <span className="ml-2 text-emerald-400 font-sans">(You)</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {COUNTDOWN_PERMISSION_ACTIONS.map((act) => {
                          const val =
                            matrix?.[act.key] !== undefined
                              ? Boolean(matrix[act.key])
                              : settingsDraft.defaultAdminPermissions[act.key];
                          return (
                            <label key={act.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!permissions.configure}
                                checked={val}
                                onChange={(e) =>
                                  setSettingsDraft((prev) => ({
                                    ...prev,
                                    userPermissionOverrides: {
                                      ...prev.userPermissionOverrides,
                                      [emailKey]: {
                                        ...prev.userPermissionOverrides[emailKey],
                                        [act.key]: e.target.checked,
                                      },
                                    },
                                  }))
                                }
                                className="accent-rose-600"
                              />
                              <span>{act.label}</span>
                            </label>
                          );
                        })}
                        {permissions.configure && (
                          <button
                            type="button"
                            onClick={() =>
                              setSettingsDraft((prev) => {
                                const next = { ...prev.userPermissionOverrides };
                                delete next[emailKey];
                                return { ...prev, userPermissionOverrides: next };
                              })
                            }
                            className="text-rose-400 hover:text-rose-300 text-xs font-semibold ml-2"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {permissions.configure && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2"
                >
                  {isSavingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Save Global Configuration</span>
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* EVENT EDITOR + LIVE INTERACTIVE PREVIEW MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div
            className={`w-full max-w-6xl rounded-2xl border shadow-2xl overflow-hidden max-h-[94vh] flex flex-col ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Modal Top Bar */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-display font-bold">
                  {formState.id ? 'Edit Countdown Event' : 'Create Smart Countdown Event'}
                </h3>
                <p className={`text-xs ${mutedText}`}>
                  Changes publish automatically to every embedded website using this countdown without changing embed HTML.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1">
              {/* Left Column: Form Controls */}
              <div className="lg:col-span-6 p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-800 overflow-y-auto text-xs">
                {/* Event Type + Template Quick-Fill */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="font-semibold block">Event Category / Type</label>
                    <select
                      value={formState.eventType}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, eventType: e.target.value as CountdownEventType }))
                      }
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    >
                      {COUNTDOWN_EVENT_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyEventTypeTemplate(formState.eventType)}
                    className="px-3 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Apply Template</span>
                  </button>
                </div>

                {/* Title & Description */}
                <div className="space-y-1.5">
                  <label className="font-semibold block">Event Title *</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={formState.title}
                    onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. TonyGists Innovation Summit 2027"
                    className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold block">Event Description</label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={formState.description}
                    onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Brief description shown below the title..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                  />
                </div>

                {/* Target Date & Timezone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="font-semibold block">Target Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={formState.targetDateLocal}
                      onChange={(e) => setFormState((p) => ({ ...p, targetDateLocal: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold block">Display Timezone</label>
                    <select
                      value={formState.timezone}
                      onChange={(e) => setFormState((p) => ({ ...p, timezone: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    >
                      {TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Custom Completion Message */}
                <div className="space-y-1.5">
                  <label className="font-semibold block">Custom Completion Message (shown at 00:00:00)</label>
                  <input
                    type="text"
                    maxLength={400}
                    value={formState.completionMessage}
                    onChange={(e) => setFormState((p) => ({ ...p, completionMessage: e.target.value }))}
                    placeholder="e.g. Merry Christmas! Join our live celebration."
                    className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                  />
                </div>

                {/* Theme & Gradient Presets */}
                <div className="space-y-3 p-4 rounded-xl border border-slate-800 bg-slate-900/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-rose-500" />
                      Theme &amp; Animated Gradient Colors
                    </span>
                    <select
                      value={formState.themeMode}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, themeMode: e.target.value as CountdownThemeMode }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs ${inputClass}`}
                    >
                      <option value="dark">Dark Theme</option>
                      <option value="light">Light Theme</option>
                      <option value="auto">Auto (Visitor System)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.values(COUNTDOWN_GRADIENT_PRESETS).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectGradientPreset(preset.id)}
                        className={`p-2 rounded-xl border text-left transition ${
                          formState.gradientPreset === preset.id
                            ? 'border-rose-500 ring-1 ring-rose-500'
                            : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div
                          className="h-5 w-full rounded-md mb-1.5"
                          style={{ backgroundImage: preset.gradientCss }}
                        />
                        <div className="text-[11px] font-semibold truncate">{preset.label}</div>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {[
                      { key: 'backgroundColor', label: 'Start Color' },
                      { key: 'secondaryBackgroundColor', label: 'Mid Color' },
                      { key: 'accentColor', label: 'End / Gold' },
                      { key: 'textColor', label: 'Text Color' },
                    ].map((c) => (
                      <label key={c.key} className="space-y-1 block">
                        <span className={`text-[11px] block ${mutedText}`}>{c.label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={(formState as any)[c.key]}
                            onChange={(e) =>
                              setFormState((p) => ({
                                ...p,
                                gradientPreset: 'custom',
                                [c.key]: e.target.value,
                              }))
                            }
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                          <input
                            type="text"
                            value={(formState as any)[c.key]}
                            onChange={(e) =>
                              setFormState((p) => ({
                                ...p,
                                gradientPreset: 'custom',
                                [c.key]: e.target.value,
                              }))
                            }
                            className={`w-full px-2 py-1 rounded-lg border font-mono text-[11px] ${inputClass}`}
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Background Image Upload */}
                <div className="space-y-2">
                  <label className="font-semibold flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-rose-500" />
                    <span>Optional Background Image</span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={formState.backgroundImageUrl}
                      onChange={(e) => setFormState((p) => ({ ...p, backgroundImageUrl: e.target.value }))}
                      placeholder="https://... or upload an image"
                      className={`flex-1 px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    />
                    <label className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                      {isUploadingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>Upload</span>
                      <input type="file" accept="image/*" onChange={handleBackgroundImageUpload} className="hidden" />
                    </label>
                    {formState.backgroundImageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormState((p) => ({ ...p, backgroundImageUrl: '' }))}
                        className="px-3 py-2.5 rounded-xl border border-slate-700 text-slate-400 hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Call-To-Action & Tonygists Branding */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="font-semibold block">Optional CTA Button Label</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={formState.ctaLabel}
                      onChange={(e) => setFormState((p) => ({ ...p, ctaLabel: e.target.value }))}
                      placeholder="e.g. Register Now"
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold block">Optional CTA Link URL</label>
                    <input
                      type="url"
                      value={formState.ctaUrl}
                      onChange={(e) => setFormState((p) => ({ ...p, ctaUrl: e.target.value }))}
                      placeholder="https://www.tonygists.name.ng/..."
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${inputClass}`}
                    />
                  </div>
                </div>

                {/* Publishing, Scheduling, Default & Domain Restrictions */}
                <div className="space-y-3 p-4 rounded-xl border border-slate-800 bg-slate-900/40">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="font-semibold block">Publication Status</label>
                      <select
                        disabled={!permissions.publish}
                        value={formState.status}
                        onChange={(e) => setFormState((p) => ({ ...p, status: e.target.value as CountdownStatus }))}
                        className={`w-full px-3 py-2 rounded-xl border ${inputClass}`}
                      >
                        <option value="published">Published</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-2 pb-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          disabled={!permissions.publish}
                          checked={formState.isActive}
                          onChange={(e) => setFormState((p) => ({ ...p, isActive: e.target.checked }))}
                          className="accent-rose-600"
                        />
                        <span>Widget Active (Visible when published)</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          disabled={!permissions.publish}
                          checked={formState.isDefaultActive}
                          onChange={(e) => setFormState((p) => ({ ...p, isDefaultActive: e.target.checked }))}
                          className="accent-amber-500"
                        />
                        <span>Set as Default Active Countdown</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="font-semibold block">Schedule Start (Publish At)</label>
                      <input
                        type="datetime-local"
                        value={formState.publishAtLocal}
                        onChange={(e) => setFormState((p) => ({ ...p, publishAtLocal: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-xl border ${inputClass}`}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="font-semibold block">Schedule End (Unpublish At)</label>
                      <input
                        type="datetime-local"
                        value={formState.unpublishAtLocal}
                        onChange={(e) => setFormState((p) => ({ ...p, unpublishAtLocal: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-xl border ${inputClass}`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold block">
                      Authorized Target Websites / Subdomains (blank = all sites)
                    </label>
                    <textarea
                      rows={2}
                      value={formState.allowedOriginsText}
                      onChange={(e) => setFormState((p) => ({ ...p, allowedOriginsText: e.target.value }))}
                      placeholder={'*.tonygists.name.ng\ntalkio.tonygists.name.ng'}
                      className={`w-full px-3 py-2 rounded-xl border font-mono text-xs ${inputClass}`}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={formState.showBranding}
                        onChange={(e) => setFormState((p) => ({ ...p, showBranding: e.target.checked }))}
                        className="accent-rose-600"
                      />
                      <span>Display TonyGists Branding</span>
                    </label>
                    {formState.showBranding && (
                      <input
                        type="text"
                        value={formState.brandingText}
                        onChange={(e) => setFormState((p) => ({ ...p, brandingText: e.target.value }))}
                        placeholder="Powered by TonyGists"
                        className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${inputClass}`}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Live Interactive Preview & Instant Embed Code */}
              <div className="lg:col-span-6 p-6 space-y-5 bg-slate-900/25 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                    <Eye className="w-4 h-4" />
                    <span>Live Interactive Preview</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="flex rounded-lg border border-slate-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setPreviewViewport('desktop')}
                        className={`px-2.5 py-1 flex items-center gap-1 ${
                          previewViewport === 'desktop' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" /> Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewViewport('mobile')}
                        className={`px-2.5 py-1 flex items-center gap-1 ${
                          previewViewport === 'mobile' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" /> Mobile
                      </button>
                    </div>

                    <select
                      value={previewThemeOverride}
                      onChange={(e) => setPreviewThemeOverride(e.target.value as any)}
                      className={`px-2.5 py-1 rounded-lg border text-xs ${inputClass}`}
                    >
                      <option value="configured">Configured Theme</option>
                      <option value="dark">Preview Dark</option>
                      <option value="light">Preview Light</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setPreviewCompleted((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                        previewCompleted
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {previewCompleted ? 'Showing Completion' : 'Simulate Zero'}
                    </button>
                  </div>
                </div>

                {/* Live Widget Render Box */}
                <div className="flex justify-center py-2">
                  <div
                    className={`w-full transition-all duration-300 ${
                      previewViewport === 'mobile' ? 'max-w-[360px]' : 'max-w-full'
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden rounded-[20px] p-6 sm:p-7 shadow-xl border ${
                        previewResolvedLight ? 'border-slate-900/10' : 'border-white/20'
                      }`}
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${formState.backgroundColor} 0%, ${formState.secondaryBackgroundColor} 52%, ${formState.accentColor} 100%)`,
                        color: previewResolvedLight
                          ? formState.textColor === '#ffffff'
                            ? '#0f172a'
                            : formState.textColor
                          : formState.textColor === '#0f172a'
                          ? '#ffffff'
                          : formState.textColor,
                      }}
                    >
                      {formState.backgroundImageUrl && (
                        <>
                          <img
                            src={formState.backgroundImageUrl}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                          />
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: previewResolvedLight
                                ? 'linear-gradient(160deg, rgba(255,255,255,0.82), rgba(248,250,252,0.9))'
                                : 'linear-gradient(160deg, rgba(10,15,30,0.56), rgba(15,23,42,0.74))',
                            }}
                          />
                        </>
                      )}

                      <div className="relative z-10 flex flex-col gap-4 text-center items-center">
                        {formState.targetDateLocal && (
                          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-90">
                            {new Date(fromDatetimeLocalValue(formState.targetDateLocal) || Date.now()).toLocaleString(
                              undefined,
                              {
                                weekday: 'short',
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              }
                            )}
                          </div>
                        )}

                        <h4 className="text-xl sm:text-2xl font-display font-extrabold tracking-tight leading-tight">
                          {formState.title.trim() || 'Upcoming Event Countdown'}
                        </h4>

                        {formState.description.trim() && (
                          <p className="text-xs sm:text-sm opacity-90 max-w-lg leading-relaxed">
                            {formState.description}
                          </p>
                        )}

                        {previewRemaining.isCompleted ? (
                          <div
                            className={`w-full py-5 px-4 rounded-2xl border backdrop-blur-md text-base sm:text-lg font-bold ${
                              previewResolvedLight
                                ? 'bg-white/85 border-slate-900/10'
                                : 'bg-white/15 border-white/25'
                            }`}
                          >
                            {formState.completionMessage.trim() || 'The countdown has ended!'}
                          </div>
                        ) : (
                          <div
                            className={`grid w-full gap-2.5 ${
                              previewViewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-4'
                            }`}
                          >
                            {[
                              { label: 'Days', val: String(previewRemaining.days) },
                              { label: 'Hours', val: String(previewRemaining.hours).padStart(2, '0') },
                              { label: 'Minutes', val: String(previewRemaining.minutes).padStart(2, '0') },
                              { label: 'Seconds', val: String(previewRemaining.seconds).padStart(2, '0') },
                            ].map((u) => (
                              <div
                                key={u.label}
                                className={`py-3.5 px-2 rounded-2xl border backdrop-blur-md ${
                                  previewResolvedLight
                                    ? 'bg-white/80 border-slate-900/10 shadow-sm'
                                    : 'bg-white/15 border-white/20'
                                }`}
                              >
                                <div className="text-2xl sm:text-3xl font-display font-extrabold tabular-nums leading-none">
                                  {u.val}
                                </div>
                                <div className="text-[10px] font-bold uppercase tracking-widest opacity-80 mt-1.5">
                                  {u.label}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {(formState.ctaLabel.trim() || formState.showBranding) && (
                          <div className="w-full flex flex-wrap items-center justify-center sm:justify-between gap-2 pt-1 text-xs">
                            {formState.ctaLabel.trim() && (
                              <span
                                className={`px-4 py-1.5 rounded-lg font-bold border ${
                                  previewResolvedLight
                                    ? 'bg-slate-900/10 border-slate-900/15'
                                    : 'bg-white/20 border-white/30'
                                }`}
                              >
                                {formState.ctaLabel}
                              </span>
                            )}
                            {formState.showBranding && (
                              <span className="font-semibold opacity-85 ml-auto">
                                {formState.brandingText || 'Powered by TonyGists'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Embed Code Preview */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">Copy-and-Paste HTML Widget Snippet</span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(previewSnippet, 'editor-snippet')}
                      className="text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1"
                    >
                      {copiedId === 'editor-snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === 'editor-snippet' ? 'Copied' : 'Copy HTML'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                    {previewSnippet}
                  </pre>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="lg:col-span-12 px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-3 bg-slate-950">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEvent}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2"
                >
                  {isSavingEvent ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{formState.id ? 'Save & Publish Updates' : 'Create Countdown Event'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EMBED CODE MODAL */}
      {embedModalEvent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`w-full max-w-2xl rounded-2xl border p-6 space-y-4 shadow-2xl ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-display font-bold">Embed TonyGists Countdown Widget</h3>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  {embedModalEvent === 'default'
                    ? 'Dynamic Default Active Widget — automatically displays whichever countdown is set as Default Active.'
                    : `Dedicated Embed for "${embedModalEvent.title}"`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmbedModalEvent(null)}
                className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold block">Target Container ID</label>
                <input
                  type="text"
                  value={embedContainerId}
                  onChange={(e) => setEmbedContainerId(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border font-mono ${inputClass}`}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold block">Theme Mode Override</label>
                <select
                  value={embedThemeOverride}
                  onChange={(e) => setEmbedThemeOverride(e.target.value as any)}
                  className={`w-full px-3 py-2 rounded-xl border ${inputClass}`}
                >
                  <option value="auto">Use Event Setting</option>
                  <option value="dark">Force Dark Theme</option>
                  <option value="light">Force Light Theme</option>
                </select>
              </div>
            </div>

            {(() => {
              const code = buildCountdownEmbedSnippet({
                eventId: embedModalEvent === 'default' ? 'default' : embedModalEvent.id,
                baseUrl: effectiveWidgetBaseUrl,
                containerId: embedContainerId,
                themeOverride: embedThemeOverride,
              });
              return (
                <div className="space-y-2">
                  <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                    {code}
                  </pre>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className={`text-[11px] ${mutedText}`}>
                      Paste this HTML into WordPress, Blogger, Shopify, Wix, Webflow, or any custom HTML page.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(code, 'modal-embed')}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 whitespace-nowrap"
                    >
                      {copiedId === 'modal-embed' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedId === 'modal-embed' ? 'Copied!' : 'Copy Embed Code'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
