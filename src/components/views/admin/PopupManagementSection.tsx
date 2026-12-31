import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mail,
  Megaphone,
  Monitor,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  WebsitePopup,
  WebsitePopupActionType,
  WebsitePopupEffectiveStatus,
  WebsitePopupFrequency,
  WebsitePopupStoredStatus,
} from '../../../types';
import {
  DEFAULT_WEBSITE_POPUP_DRAFT,
  WEBSITE_POPUP_FONT_OPTIONS,
  computeEffectivePopupStatus,
  resolvePopupCtaHref,
} from '../../../lib/popupHelpers';
import {
  deleteAdminWebsitePopup,
  fetchAdminWebsitePopups,
  saveAdminWebsitePopup,
  updateAdminWebsitePopupStatus,
  uploadPopupImageAsset,
} from '../../../lib/popupDb';
import { CenteredViewportModal } from '../../common/CenteredViewportModal';

interface PopupManagementSectionProps {
  isDarkMode?: boolean;
  userEmail?: string | null;
}

interface PopupFormState {
  id: string;
  title: string;
  headline: string;
  description: string;
  banner_image: string;
  logo: string;
  button_text: string;
  button_action_type: WebsitePopupActionType;
  button_destination: string;
  email_subject: string;
  open_in_new_tab: boolean;
  popup_status: WebsitePopupStoredStatus;
  is_enabled: boolean;
  display_delay: number;
  display_frequency: WebsitePopupFrequency;
  start_date_local: string;
  end_date_local: string;
  background_color: string;
  button_color: string;
  button_text_color: string;
  text_color: string;
  font_family: string;
  popup_width: number;
  popup_height: string;
  border_radius: number;
  close_on_overlay_click: boolean;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  if (!val || !val.trim()) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatReadableDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createEmptyFormState(): PopupFormState {
  return {
    id: '',
    title: DEFAULT_WEBSITE_POPUP_DRAFT.title,
    headline: DEFAULT_WEBSITE_POPUP_DRAFT.headline,
    description: DEFAULT_WEBSITE_POPUP_DRAFT.description,
    banner_image: DEFAULT_WEBSITE_POPUP_DRAFT.banner_image,
    logo: DEFAULT_WEBSITE_POPUP_DRAFT.logo,
    button_text: DEFAULT_WEBSITE_POPUP_DRAFT.button_text,
    button_action_type: DEFAULT_WEBSITE_POPUP_DRAFT.button_action_type,
    button_destination: DEFAULT_WEBSITE_POPUP_DRAFT.button_destination,
    email_subject: DEFAULT_WEBSITE_POPUP_DRAFT.email_subject,
    open_in_new_tab: DEFAULT_WEBSITE_POPUP_DRAFT.open_in_new_tab,
    popup_status: 'draft',
    is_enabled: true,
    display_delay: DEFAULT_WEBSITE_POPUP_DRAFT.display_delay,
    display_frequency: DEFAULT_WEBSITE_POPUP_DRAFT.display_frequency,
    start_date_local: '',
    end_date_local: '',
    background_color: DEFAULT_WEBSITE_POPUP_DRAFT.background_color,
    button_color: DEFAULT_WEBSITE_POPUP_DRAFT.button_color,
    button_text_color: DEFAULT_WEBSITE_POPUP_DRAFT.button_text_color,
    text_color: DEFAULT_WEBSITE_POPUP_DRAFT.text_color,
    font_family: DEFAULT_WEBSITE_POPUP_DRAFT.font_family,
    popup_width: DEFAULT_WEBSITE_POPUP_DRAFT.popup_width,
    popup_height: DEFAULT_WEBSITE_POPUP_DRAFT.popup_height,
    border_radius: DEFAULT_WEBSITE_POPUP_DRAFT.border_radius,
    close_on_overlay_click: DEFAULT_WEBSITE_POPUP_DRAFT.close_on_overlay_click,
  };
}

function mapPopupToFormState(p: WebsitePopup): PopupFormState {
  return {
    id: p.id,
    title: p.title,
    headline: p.headline,
    description: p.description,
    banner_image: p.banner_image,
    logo: p.logo,
    button_text: p.button_text,
    button_action_type: p.button_action_type,
    button_destination: p.button_destination,
    email_subject: p.email_subject,
    open_in_new_tab: p.open_in_new_tab,
    popup_status: p.popup_status,
    is_enabled: p.is_enabled,
    display_delay: p.display_delay,
    display_frequency: p.display_frequency,
    start_date_local: toDatetimeLocalValue(p.start_date),
    end_date_local: toDatetimeLocalValue(p.end_date),
    background_color: p.background_color,
    button_color: p.button_color,
    button_text_color: p.button_text_color,
    text_color: p.text_color,
    font_family: p.font_family,
    popup_width: p.popup_width,
    popup_height: p.popup_height,
    border_radius: p.border_radius,
    close_on_overlay_click: p.close_on_overlay_click,
  };
}

function getMonogram(title: string): string {
  const parts = String(title || 'Brand').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(title || 'TG').trim().slice(0, 2).toUpperCase() || 'TG';
}

function renderStatusLabel(status: WebsitePopupEffectiveStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'published':
      return {
        label: 'Published',
        className: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
      };
    case 'scheduled':
      return {
        label: 'Scheduled',
        className: 'bg-sky-950/70 text-sky-300 border-sky-700/60',
      };
    case 'expired':
      return {
        label: 'Expired',
        className: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
      };
    case 'disabled':
      return {
        label: 'Disabled',
        className: 'bg-slate-900 text-slate-400 border-slate-700',
      };
    case 'draft':
    default:
      return {
        label: 'Draft',
        className: 'bg-slate-900 text-slate-200 border-slate-700',
      };
  }
}

export const PopupManagementSection: React.FC<PopupManagementSectionProps> = () => {
  const [popups, setPopups] = useState<WebsitePopup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [uploadingKind, setUploadingKind] = useState<'banner' | 'logo' | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WebsitePopupEffectiveStatus>('all');

  // Editor & Modals
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [form, setForm] = useState<PopupFormState>(() => createEmptyFormState());
  const [previewTarget, setPreviewTarget] = useState<PopupFormState | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [deleteTarget, setDeleteTarget] = useState<WebsitePopup | null>(null);

  const bannerFileRef = useRef<HTMLInputElement>(null);
  const logoFileRef = useRef<HTMLInputElement>(null);

  const loadPopups = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAdminWebsitePopups();
      setPopups(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load website popups from database.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPopups();
  }, [loadPopups]);

  const filteredPopups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return popups.filter((p) => {
      const eff = p.effective_status || computeEffectivePopupStatus(p);
      if (statusFilter !== 'all' && eff !== statusFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.headline} ${p.button_action_type} ${p.button_destination}`
        .toLowerCase()
        .includes(q);
    });
  }, [popups, searchQuery, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = { all: popups.length, published: 0, draft: 0, disabled: 0, expired: 0, scheduled: 0 };
    for (const p of popups) {
      const eff = p.effective_status || computeEffectivePopupStatus(p);
      counts[eff] += 1;
    }
    return counts;
  }, [popups]);

  const openCreateForm = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setForm(createEmptyFormState());
    setIsEditorOpen(true);
  };

  const openEditForm = (popup: WebsitePopup) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setForm(mapPopupToFormState(popup));
    setIsEditorOpen(true);
  };

  const updateFormField = <K extends keyof PopupFormState>(key: K, value: PopupFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleActionTypeSwitch = (nextType: WebsitePopupActionType) => {
    setForm((prev) => {
      let nextDest = prev.button_destination;
      const cur = prev.button_destination.trim();
      if (nextType === 'EMAIL' && (!cur || /^https?:\/\//i.test(cur) || /^\+?\d/.test(cur))) {
        nextDest = 'tonygiststv@gmail.com';
      } else if (nextType === 'PHONE' && (!cur || cur.includes('@') || /^https?:\/\//i.test(cur))) {
        nextDest = '+2348005550199';
      } else if (nextType === 'WEBSITE' && (!cur || cur.includes('@') || /^\+?\d/.test(cur))) {
        nextDest = 'https://www.tonygists.name.ng/contact';
      }
      return { ...prev, button_action_type: nextType, button_destination: nextDest };
    });
  };

  const handleImageFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'banner' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingKind(kind);
    setErrorMsg(null);
    try {
      const uploadedUrl = await uploadPopupImageAsset(file, kind);
      if (!uploadedUrl) {
        throw new Error('Upload succeeded but server returned no image URL.');
      }
      updateFormField(kind === 'banner' ? 'banner_image' : 'logo', uploadedUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to upload image.');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSavePopup = async (targetMode: 'draft' | 'publish' | 'preserve') => {
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const resolvedStatus: WebsitePopupStoredStatus =
        targetMode === 'publish'
          ? 'published'
          : targetMode === 'draft'
          ? 'draft'
          : form.popup_status;

      const resolvedEnabled =
        targetMode === 'publish'
          ? true
          : resolvedStatus === 'disabled'
          ? false
          : form.is_enabled;

      const payload: Partial<WebsitePopup> = {
        id: form.id || undefined,
        title: form.title,
        headline: form.headline,
        description: form.description,
        banner_image: form.banner_image,
        logo: form.logo,
        button_text: form.button_text,
        button_action_type: form.button_action_type,
        button_destination: form.button_destination,
        email_subject: form.email_subject,
        open_in_new_tab: form.open_in_new_tab,
        popup_status: resolvedStatus,
        is_enabled: resolvedEnabled,
        display_delay: Number(form.display_delay) || 0,
        display_frequency: form.display_frequency,
        start_date: fromDatetimeLocalValue(form.start_date_local),
        end_date: fromDatetimeLocalValue(form.end_date_local),
        background_color: form.background_color,
        button_color: form.button_color,
        button_text_color: form.button_text_color,
        text_color: form.text_color,
        font_family: form.font_family,
        popup_width: Number(form.popup_width) || 540,
        popup_height: form.popup_height,
        border_radius: Number(form.border_radius) || 18,
        close_on_overlay_click: form.close_on_overlay_click,
      };

      const res = await saveAdminWebsitePopup(payload);
      setSuccessMsg(res.message || 'Popup saved and synchronized to live website.');
      setIsEditorOpen(false);
      await loadPopups();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save popup.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleRowStatus = async (
    popup: WebsitePopup,
    nextStatus: WebsitePopupStoredStatus,
    nextEnabled: boolean
  ) => {
    setBusyRowId(popup.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await updateAdminWebsitePopupStatus(popup.id, {
        popup_status: nextStatus,
        is_enabled: nextEnabled,
      });
      setSuccessMsg(res.message || 'Popup status updated live.');
      await loadPopups();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update popup status.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyRowId(deleteTarget.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteAdminWebsitePopup(deleteTarget.id);
      setSuccessMsg(`Deleted "${deleteTarget.title}" from database and public website.`);
      setDeleteTarget(null);
      await loadPopups();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete popup.');
    } finally {
      setBusyRowId(null);
    }
  };

  const renderPreviewCard = (target: PopupFormState) => {
    const cta = resolvePopupCtaHref({
      button_action_type: target.button_action_type,
      button_destination: target.button_destination,
      email_subject: target.email_subject,
    });
    const maxW = previewDevice === 'mobile' ? 350 : Math.min(target.popup_width || 540, 620);

    const renderBold = (text: string) =>
      String(text || '')
        .split(/(\*\*[^*]+\*\*)/g)
        .map((part, idx) =>
          part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
            <strong key={idx} className="font-bold">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        );

    return (
      <div
        className="relative w-full mx-auto flex flex-col overflow-hidden transition-all"
        style={{
          maxWidth: `${maxW}px`,
          borderRadius: `${target.border_radius ?? 18}px`,
          backgroundColor: target.background_color || '#FFFFFF',
          color: target.text_color || '#0F172A',
          fontFamily: `"${target.font_family || 'Manrope'}", "Plus Jakarta Sans", system-ui, sans-serif`,
          height: target.popup_height && target.popup_height !== 'auto' ? target.popup_height : 'auto',
          maxHeight: 'calc(100dvh - 140px)',
          boxShadow: '0 24px 60px rgba(2,6,23,0.5)',
        }}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-400/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {target.logo ? (
              <img
                src={target.logo}
                alt={`${target.title} logo`}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-xs font-bold shrink-0"
                style={{
                  backgroundColor: target.button_color || '#B91C1C',
                  color: target.button_text_color || '#FFFFFF',
                }}
              >
                {getMonogram(target.title)}
              </span>
            )}
            <span className="text-sm font-bold truncate">{target.title || 'Popup Name'}</span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewTarget(null)}
            aria-label="Close preview modal"
            className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-sm cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {target.banner_image ? (
          <div className="w-full shrink-0 bg-slate-950 flex items-center justify-center overflow-hidden">
            <img
              src={target.banner_image}
              alt={target.headline}
              referrerPolicy="no-referrer"
              className="w-full h-auto max-h-[38vh] object-contain object-center block"
            />
          </div>
        ) : (
          <div className="w-full h-36 shrink-0 bg-slate-900 flex items-center justify-center text-slate-400 text-xs">
            <ImageIcon className="w-6 h-6 mr-2" />
            No promotional banner uploaded
          </div>
        )}

        <div className="px-4 pt-3.5 pb-2 text-center space-y-2 min-h-0 overflow-y-auto flex-1">
          <h3
            className="font-extrabold leading-tight text-balance"
            style={{ fontSize: previewDevice === 'mobile' ? '18px' : '21px' }}
          >
            {target.headline || 'Promotional Headline'}
          </h3>
          {target.description && (
            <p className="text-[13px] sm:text-sm leading-relaxed opacity-90 max-w-[50ch] mx-auto">
              {renderBold(target.description)}
            </p>
          )}
        </div>

        <div className="px-4 pt-2 pb-3.5 flex flex-col items-center gap-1.5 shrink-0">
          <a
            href={cta.href}
            target={cta.isExternalWeb && target.open_in_new_tab ? '_blank' : undefined}
            rel={cta.isExternalWeb && target.open_in_new_tab ? 'noopener noreferrer' : undefined}
            className="w-full max-w-[320px] min-h-[42px] px-5 py-2.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
            style={{
              backgroundColor: target.button_color || '#B91C1C',
              color: target.button_text_color || '#FFFFFF',
            }}
          >
            {target.button_action_type === 'EMAIL' && <Mail className="w-4 h-4 shrink-0" />}
            {target.button_action_type === 'PHONE' && <Phone className="w-4 h-4 shrink-0" />}
            {target.button_action_type === 'WEBSITE' && <ExternalLink className="w-4 h-4 shrink-0" />}
            <span className="truncate">{target.button_text || 'Claim Offer'}</span>
          </a>
          <span className="text-[11px] opacity-65 underline underline-offset-4">
            No thanks, continue to website
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 text-left">
      {/* Section Header */}
      <div className="border-b border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Live Database Synced</span>
            <span aria-hidden="true">·</span>
            <span>Public Website Auto-Refresh</span>
          </div>
          <h3 className="text-white text-xl font-display font-bold flex items-center gap-2.5">
            <Megaphone className="w-5 h-5 text-rose-500 shrink-0" />
            <span>Popup Management</span>
          </h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Create, customize, preview, publish, schedule, disable, and delete promotional popups.
            Any published change synchronizes automatically to visitors on the live website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadPopups}
            disabled={isLoading}
            className="min-h-[40px] px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-rose-400' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[40px] px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Create Popup</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-1 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="p-1 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Tabs & Search */}
      {!isEditorOpen && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            {(
              [
                { id: 'all', label: `All (${statusCounts.all})` },
                { id: 'published', label: `Published (${statusCounts.published})` },
                { id: 'draft', label: `Draft (${statusCounts.draft})` },
                { id: 'disabled', label: `Disabled (${statusCounts.disabled})` },
                { id: 'expired', label: `Expired (${statusCounts.expired})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, headline, CTA..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
            />
          </div>
        </div>
      )}

      {/* CREATE / EDIT POPUP WORKSPACE */}
      {isEditorOpen && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h4 className="text-white text-base font-bold">
                {form.id ? `Edit Popup: ${form.title || 'Untitled'}` : 'Create New Promotional Popup'}
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure content, upload images, pick CTA actions, and preview before publishing.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewTarget(form);
                  setPreviewDevice('desktop');
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Popup</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1: Copy & Media Uploads */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">Popup Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateFormField('title', e.target.value)}
                  placeholder="e.g., Holiday Hospitality Promotion"
                  className="w-full min-h-[42px] px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">Promotional Headline *</label>
                <input
                  type="text"
                  value={form.headline}
                  onChange={(e) => updateFormField('headline', e.target.value)}
                  placeholder="Main headline shown prominently inside popup"
                  className="w-full min-h-[42px] px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">Promotional Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateFormField('description', e.target.value)}
                  placeholder="Supporting value proposition for website visitors..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Banner Image Upload */}
              <div className="space-y-2 p-4 rounded-xl bg-slate-950 border border-slate-800">
                <label className="block text-xs font-bold text-slate-300">Promotional Banner Image</label>
                {form.banner_image && (
                  <div className="w-full aspect-video rounded-lg overflow-hidden bg-slate-900 border border-slate-800">
                    <img
                      src={form.banner_image}
                      alt="Promotional banner preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                )}
                <input
                  type="text"
                  value={form.banner_image}
                  onChange={(e) => updateFormField('banner_image', e.target.value)}
                  placeholder="https://... or upload an image file"
                  className="w-full min-h-[40px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={bannerFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleImageFileSelect(e, 'banner')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingKind === 'banner'}
                    onClick={() => bannerFileRef.current?.click()}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {uploadingKind === 'banner' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingKind === 'banner' ? 'Uploading...' : 'Upload Banner Image'}</span>
                  </button>
                  {form.banner_image && (
                    <button
                      type="button"
                      onClick={() => updateFormField('banner_image', '')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Remove Banner
                    </button>
                  )}
                </div>
              </div>

              {/* Business Logo Upload */}
              <div className="space-y-2 p-4 rounded-xl bg-slate-950 border border-slate-800">
                <label className="block text-xs font-bold text-slate-300">Business Logo (Optional)</label>
                <div className="flex items-center gap-3">
                  {form.logo ? (
                    <img
                      src={form.logo}
                      alt="Business logo"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-lg bg-slate-800 text-slate-400 text-xs font-bold flex items-center justify-center shrink-0">
                      {getMonogram(form.title)}
                    </span>
                  )}
                  <input
                    type="text"
                    value={form.logo}
                    onChange={(e) => updateFormField('logo', e.target.value)}
                    placeholder="Logo URL or upload..."
                    className="w-full min-h-[40px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleImageFileSelect(e, 'logo')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingKind === 'logo'}
                    onClick={() => logoFileRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {uploadingKind === 'logo' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingKind === 'logo' ? 'Uploading...' : 'Upload Logo'}</span>
                  </button>
                  {form.logo && (
                    <button
                      type="button"
                      onClick={() => updateFormField('logo', '')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Clear Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Column 2: Design, CTA Action, Schedule & Frequency */}
            <div className="space-y-4">
              {/* CTA Action */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3.5">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Call-To-Action Button
                </h5>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-400">Button Text</label>
                  <input
                    type="text"
                    value={form.button_text}
                    onChange={(e) => updateFormField('button_text', e.target.value)}
                    placeholder="e.g., Claim Holiday Offer"
                    className="w-full min-h-[40px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-400">CTA Action Type</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['WEBSITE', 'EMAIL', 'PHONE'] as WebsitePopupActionType[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleActionTypeSwitch(mode)}
                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          form.button_action_type === mode
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {mode === 'WEBSITE' && <Globe className="w-3.5 h-3.5" />}
                        {mode === 'EMAIL' && <Mail className="w-3.5 h-3.5" />}
                        {mode === 'PHONE' && <Phone className="w-3.5 h-3.5" />}
                        <span>{mode}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-400">
                    {form.button_action_type === 'WEBSITE'
                      ? 'Destination Website URL *'
                      : form.button_action_type === 'EMAIL'
                      ? 'Destination Email Address *'
                      : 'Destination Telephone Number *'}
                  </label>
                  <input
                    type="text"
                    value={form.button_destination}
                    onChange={(e) => updateFormField('button_destination', e.target.value)}
                    placeholder={
                      form.button_action_type === 'WEBSITE'
                        ? 'https://www.tonygists.name.ng/contact'
                        : form.button_action_type === 'EMAIL'
                        ? 'sales@yourbusiness.com'
                        : '+2348005550199'
                    }
                    className="w-full min-h-[40px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-white"
                  />
                </div>

                {form.button_action_type === 'EMAIL' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-400">Email Subject (Optional)</label>
                    <input
                      type="text"
                      value={form.email_subject}
                      onChange={(e) => updateFormField('email_subject', e.target.value)}
                      placeholder="Holiday Promotional Offer Inquiry"
                      className="w-full min-h-[40px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                    />
                  </div>
                )}

                {form.button_action_type === 'WEBSITE' && (
                  <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                    <span>Open destination URL in a new tab</span>
                    <input
                      type="checkbox"
                      checked={form.open_in_new_tab}
                      onChange={(e) => updateFormField('open_in_new_tab', e.target.checked)}
                      className="w-4 h-4 accent-rose-600 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* Design Customization */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3.5">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Colors, Fonts &amp; Dimensions
                </h5>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Background Color</label>
                    <div className="flex items-center gap-2 px-2.5 min-h-[38px] bg-slate-900 border border-slate-800 rounded-lg">
                      <input
                        type="color"
                        value={form.background_color}
                        onChange={(e) => updateFormField('background_color', e.target.value)}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={form.background_color}
                        onChange={(e) => updateFormField('background_color', e.target.value)}
                        className="w-full text-xs font-mono text-white bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Text Color</label>
                    <div className="flex items-center gap-2 px-2.5 min-h-[38px] bg-slate-900 border border-slate-800 rounded-lg">
                      <input
                        type="color"
                        value={form.text_color}
                        onChange={(e) => updateFormField('text_color', e.target.value)}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={form.text_color}
                        onChange={(e) => updateFormField('text_color', e.target.value)}
                        className="w-full text-xs font-mono text-white bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">CTA Button Color</label>
                    <div className="flex items-center gap-2 px-2.5 min-h-[38px] bg-slate-900 border border-slate-800 rounded-lg">
                      <input
                        type="color"
                        value={form.button_color}
                        onChange={(e) => updateFormField('button_color', e.target.value)}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={form.button_color}
                        onChange={(e) => updateFormField('button_color', e.target.value)}
                        className="w-full text-xs font-mono text-white bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">CTA Text Color</label>
                    <div className="flex items-center gap-2 px-2.5 min-h-[38px] bg-slate-900 border border-slate-800 rounded-lg">
                      <input
                        type="color"
                        value={form.button_text_color}
                        onChange={(e) => updateFormField('button_text_color', e.target.value)}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={form.button_text_color}
                        onChange={(e) => updateFormField('button_text_color', e.target.value)}
                        className="w-full text-xs font-mono text-white bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Typography Font</label>
                    <select
                      value={form.font_family}
                      onChange={(e) => updateFormField('font_family', e.target.value)}
                      className="w-full min-h-[38px] px-2.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                    >
                      {WEBSITE_POPUP_FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Width (px)</label>
                    <input
                      type="number"
                      min={320}
                      max={780}
                      value={form.popup_width}
                      onChange={(e) => updateFormField('popup_width', Number(e.target.value) || 540)}
                      className="w-full min-h-[38px] px-2.5 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Radius (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={36}
                      value={form.border_radius}
                      onChange={(e) => updateFormField('border_radius', Number(e.target.value) || 0)}
                      className="w-full min-h-[38px] px-2.5 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Display Rules & Scheduling */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3.5">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Display Rules &amp; Schedule
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Display Delay (seconds)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={form.display_delay}
                      onChange={(e) => updateFormField('display_delay', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[38px] px-3 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Display Frequency</label>
                    <select
                      value={form.display_frequency}
                      onChange={(e) => updateFormField('display_frequency', e.target.value as WebsitePopupFrequency)}
                      className="w-full min-h-[38px] px-3 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                    >
                      <option value="once_per_session">Once per session</option>
                      <option value="once_per_visitor">Once per visitor</option>
                      <option value="every_visit">On every page visit</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Start Date (Optional)</label>
                    <input
                      type="datetime-local"
                      value={form.start_date_local}
                      onChange={(e) => updateFormField('start_date_local', e.target.value)}
                      className="w-full min-h-[38px] px-3 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-400">Expiration Date (Optional)</label>
                    <input
                      type="datetime-local"
                      value={form.end_date_local}
                      onChange={(e) => updateFormField('end_date_local', e.target.value)}
                      className="w-full min-h-[38px] px-3 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white"
                    />
                  </div>
                </div>

                <div className="pt-1 space-y-2 border-t border-slate-800">
                  <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer pt-1">
                    <span>Enable popup display on public website</span>
                    <input
                      type="checkbox"
                      checked={form.is_enabled}
                      onChange={(e) => updateFormField('is_enabled', e.target.checked)}
                      className="w-4 h-4 accent-rose-600 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
                    <span>Close popup when visitor clicks outside backdrop</span>
                    <input
                      type="checkbox"
                      checked={form.close_on_overlay_click}
                      onChange={(e) => updateFormField('close_on_overlay_click', e.target.checked)}
                      className="w-4 h-4 accent-rose-600 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Save & Publish Action Bar */}
          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPreviewTarget(form);
                setPreviewDevice('desktop');
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Preview Before Publishing</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSavePopup('draft')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save as Draft</span>
            </button>

            {form.id && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSavePopup('preserve')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>Save Changes</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSavePopup('publish')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Publish Live</span>
            </button>
          </div>
        </div>
      )}

      {/* POPUP LISTING TABLE */}
      {!isEditorOpen && (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden">
          {isLoading ? (
            <div className="py-16 text-center text-xs text-slate-400 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
              <span>Loading database popups...</span>
            </div>
          ) : filteredPopups.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-3">
              <Megaphone className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-white">No popups found</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click Create Popup to design a promotional overlay and publish it to your live website.
              </p>
              <button
                type="button"
                onClick={openCreateForm}
                className="min-h-[40px] px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Popup</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-4">Banner</th>
                    <th className="py-3.5 px-4">Popup Name &amp; Headline</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Start Date</th>
                    <th className="py-3.5 px-4">Expiration Date</th>
                    <th className="py-3.5 px-4">Last Updated</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {filteredPopups.map((popup) => {
                    const effStatus = popup.effective_status || computeEffectivePopupStatus(popup);
                    const badge = renderStatusLabel(effStatus);
                    const isBusy = busyRowId === popup.id;
                    const canPublish = popup.popup_status !== 'published' || !popup.is_enabled;

                    return (
                      <tr key={popup.id} className="hover:bg-slate-900/60 transition-colors">
                        <td className="py-3.5 px-4 align-middle">
                          {popup.banner_image ? (
                            <img
                              src={popup.banner_image}
                              alt={popup.title}
                              referrerPolicy="no-referrer"
                              className="w-20 h-12 rounded-lg object-cover border border-slate-800 bg-slate-950"
                            />
                          ) : (
                            <div className="w-20 h-12 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-center text-slate-600">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-middle max-w-xs">
                          <div className="font-bold text-white truncate">{popup.title}</div>
                          <div className="text-slate-400 truncate mt-0.5">{popup.headline}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                            {popup.button_action_type} · Delay {popup.display_delay}s · {popup.display_frequency.replace(/_/g, ' ')}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-middle text-slate-300 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {formatReadableDate(popup.start_date)}
                        </td>

                        <td className="py-3.5 px-4 align-middle text-slate-300 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {formatReadableDate(popup.end_date)}
                        </td>

                        <td className="py-3.5 px-4 align-middle text-slate-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                          {formatReadableDate(popup.updated_at)}
                        </td>

                        <td className="py-3.5 px-4 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => openEditForm(popup)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPreviewTarget(mapPopupToFormState(popup));
                                setPreviewDevice('desktop');
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>

                            {canPublish ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleRowStatus(popup, 'published', true)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <Power className="w-3.5 h-3.5" />
                                <span>Publish</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleRowStatus(popup, 'disabled', false)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <Power className="w-3.5 h-3.5" />
                                <span>Disable</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(popup)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-700 border border-rose-800/70 text-rose-200 hover:text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PREVIEW MODAL (DESKTOP + MOBILE MODES) */}
      <CenteredViewportModal
        isOpen={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        maxWidthClass="max-w-3xl"
      >
        {previewTarget && (
          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-white text-sm font-bold">Popup Live Preview</h4>
                <p className="text-[11px] text-slate-400">
                  Switch between desktop and mobile viewports before publishing.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`px-3 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      previewDevice === 'desktop' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`px-3 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      previewDevice === 'mobile' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-10 bg-slate-900/90 flex items-center justify-center min-h-[460px]">
              {renderPreviewCard(previewTarget)}
            </div>
          </div>
        )}
      </CenteredViewportModal>

      {/* DELETE CONFIRMATION MODAL */}
      <CenteredViewportModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-950 border border-rose-800 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div className="space-y-1">
                <h4 className="text-white text-base font-bold">Delete Popup?</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-white">{deleteTarget.title}</strong>? If published,
                  it will be removed immediately from your public website.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[38px] px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyRowId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {busyRowId === deleteTarget.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        )}
      </CenteredViewportModal>
    </div>
  );
};

export default PopupManagementSection;
