import React, { useState } from 'react';
import {
  Share2, Plus, Trash2, Edit, ExternalLink, Check, Loader2, AlertCircle, CheckCircle2, X
} from 'lucide-react';
import { SiteSettings } from '../../types';
import {
  SOCIAL_PLATFORM_OPTIONS,
  DisplaySocialLink,
  resolveAdminSocialLinks,
  applySocialLinkSave,
  applySocialLinkDelete,
  validateAndNormalizeSocialUrl,
} from '../../lib/socialUtils';
import { updateSiteSettings } from '../../lib/db';
import { CenteredViewportModal } from '../common/CenteredViewportModal';

interface GlobalSocialLinksManagerProps {
  siteSettings: SiteSettings;
  setSiteSettings?: React.Dispatch<React.SetStateAction<SiteSettings | null>> | React.Dispatch<React.SetStateAction<SiteSettings>>;
  onPersistSettings?: (updatedSettings: SiteSettings) => Promise<SiteSettings>;
}

export const GlobalSocialLinksManager: React.FC<GlobalSocialLinksManagerProps> = ({
  siteSettings,
  setSiteSettings,
  onPersistSettings,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('Facebook');
  const [customPlatformName, setCustomPlatformName] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [linkIcon, setLinkIcon] = useState<string>('📘');
  const [linkActive, setLinkActive] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteItem, setConfirmDeleteItem] = useState<DisplaySocialLink | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const currentLinks = resolveAdminSocialLinks(siteSettings);

  const persistNextSettings = async (nextSettings: SiteSettings): Promise<SiteSettings> => {
    if (onPersistSettings) {
      return onPersistSettings(nextSettings);
    }
    const saved = await updateSiteSettings(nextSettings);
    if (setSiteSettings) {
      (setSiteSettings as React.Dispatch<React.SetStateAction<SiteSettings | null>>)(saved);
    }
    return saved;
  };

  const handleOpenAddModal = () => {
    setEditingId(null);
    setSelectedPlatform('Facebook');
    setCustomPlatformName('');
    setLinkUrl('');
    setLinkIcon('📘');
    setLinkActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: DisplaySocialLink) => {
    setEditingId(item.id);
    const matchedOpt = SOCIAL_PLATFORM_OPTIONS.find(
      (o) =>
        o.name.toLowerCase() === item.platform.toLowerCase() ||
        (item.platform === 'Website' && o.name === 'Website / Portal')
    );
    if (matchedOpt) {
      setSelectedPlatform(matchedOpt.name);
      setCustomPlatformName('');
    } else {
      setSelectedPlatform('Other');
      setCustomPlatformName(item.platform);
    }
    setLinkUrl(item.url);
    setLinkIcon(item.iconEmoji || matchedOpt?.defaultIcon || '🔗');
    setLinkActive(item.active !== false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handlePlatformChange = (platformName: string) => {
    setSelectedPlatform(platformName);
    setFormError(null);
    const matched = SOCIAL_PLATFORM_OPTIONS.find((o) => o.name === platformName);
    if (matched) {
      setLinkIcon(matched.defaultIcon);
    } else {
      setLinkIcon('🔗');
    }
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setFormError(null);
  };

  const handleSaveLink = async (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (isSubmitting) return;

    setFormError(null);
    setBannerFeedback(null);

    const result = applySocialLinkSave(siteSettings, {
      editingId,
      selectedPlatform,
      customPlatformName,
      url: linkUrl,
      icon: linkIcon,
      active: linkActive,
    });

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setIsSubmitting(true);
    try {
      await persistNextSettings(result.settings);
      setIsModalOpen(false);
      setEditingId(null);
      setFormError(null);
      setBannerFeedback({
        type: 'success',
        text: editingId
          ? `${result.platformName} social media link updated and synced.`
          : `${result.platformName} social media link added and synced.`,
      });
    } catch (err: any) {
      setFormError(
        err?.message
          ? `Failed to save social media link: ${err.message}`
          : 'Failed to save social media link to the database. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestDelete = (item: DisplaySocialLink) => {
    setBannerFeedback(null);
    setConfirmDeleteItem(item);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem || isDeleting) return;

    setIsDeleting(true);
    setBannerFeedback(null);
    try {
      const nextSettings = applySocialLinkDelete(siteSettings, {
        id: confirmDeleteItem.id,
        presetKey: confirmDeleteItem.presetKey,
      });
      await persistNextSettings(nextSettings);
      const deletedName = confirmDeleteItem.platform;
      setConfirmDeleteItem(null);
      setBannerFeedback({
        type: 'success',
        text: `${deletedName} social media link permanently deleted.`,
      });
    } catch (err: any) {
      setBannerFeedback({
        type: 'error',
        text: err?.message
          ? `Failed to delete link: ${err.message}`
          : 'Failed to delete social media link from the database.',
      });
      setConfirmDeleteItem(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleKeyDownInModal = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveLink(e);
    }
  };

  return (
    <div className="space-y-6 pt-2 text-left">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h4 className="text-rose-400 font-mono text-sm uppercase font-bold flex items-center gap-2">
            <Share2 className="w-4 h-4 text-rose-500" />
            <span>Global Social Media Links ({currentLinks.length})</span>
          </h4>
          <p className="text-slate-400 text-xs mt-1">
            Manage official social media profiles and custom public links across Contact Us, About Us, and Global Site Settings.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer font-mono shadow-md active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add Social Media Link</span>
        </button>
      </div>

      {/* Inline Status Feedback Banner */}
      {bannerFeedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            bannerFeedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-950/60 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {bannerFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="truncate">{bannerFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerFeedback(null)}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Current Social Links Grid */}
      {currentLinks.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/60 border border-slate-850 rounded-2xl">
          <Share2 className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-slate-300 font-mono text-xs font-bold">No social media links added yet.</p>
          <p className="text-slate-500 text-[11px] mt-1">Click "+ Add Social Media Link" above to configure your social profiles.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {currentLinks.map((item) => {
            const urlValidation = validateAndNormalizeSocialUrl(item.url);
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3 hover:border-slate-700 transition-all"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-base shrink-0">
                    {item.iconEmoji || '🔗'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{item.platform}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
                          item.active !== false
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/20'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {item.active !== false ? 'ACTIVE' : 'HIDDEN'}
                      </span>
                    </div>
                    {urlValidation.valid ? (
                      <a
                        href={urlValidation.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-slate-400 hover:text-rose-400 truncate block mt-0.5"
                      >
                        {item.url}
                      </a>
                    ) : (
                      <span className="text-[11px] font-mono text-amber-400 truncate block mt-0.5">
                        {item.url}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {urlValidation.valid ? (
                    <a
                      href={urlValidation.normalizedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                      title={`Open ${item.platform} link in new tab`}
                      aria-label={`Open ${item.platform} link`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(item)}
                      className="p-1.5 rounded-lg bg-amber-950/60 text-amber-400 hover:bg-amber-900 transition-colors cursor-pointer"
                      title="Invalid URL — click to edit"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(item)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-2 cursor-pointer"
                    title="Edit link"
                  >
                    <Edit className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-[11px] font-mono">Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequestDelete(item)}
                    className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-2 cursor-pointer"
                    title="Delete link"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    <span className="text-[11px] font-mono">Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Social Link Centered Modal */}
      <CenteredViewportModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        ariaLabelledBy="social-link-modal-title"
        maxWidthClass="max-w-lg"
        closeOnBackdropClick={!isSubmitting}
      >
        <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full p-6 space-y-5 shadow-2xl text-left">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h4
              id="social-link-modal-title"
              className="text-white font-bold text-sm font-display flex items-center gap-2"
            >
              <Share2 className="w-4 h-4 text-rose-500" />
              <span>{editingId ? 'Edit Social Media Link' : 'Add New Social Media Link'}</span>
            </h4>
            <button
              type="button"
              onClick={handleCloseModal}
              disabled={isSubmitting}
              className="text-slate-400 hover:text-white disabled:opacity-50 text-xs font-mono cursor-pointer"
            >
              ✕ Close
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-4 text-xs" onKeyDown={handleKeyDownInModal}>
            {/* Social Media Platform Selection */}
            <div className="space-y-1">
              <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">
                Social Media Platform *
              </label>
              <select
                value={selectedPlatform}
                disabled={isSubmitting}
                onChange={(e) => handlePlatformChange(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500 disabled:opacity-60"
              >
                {SOCIAL_PLATFORM_OPTIONS.map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.defaultIcon} {opt.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Platform Name if "Other" */}
            {selectedPlatform === 'Other' && (
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">
                  Custom Platform Name *
                </label>
                <input
                  type="text"
                  required
                  disabled={isSubmitting}
                  placeholder="e.g. Medium, Podcast, Spotify, Substack"
                  value={customPlatformName}
                  onChange={(e) => {
                    setCustomPlatformName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500 disabled:opacity-60"
                />
              </div>
            )}

            {/* Social Media URL / Link */}
            <div className="space-y-1">
              <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">
                Social Media URL / Link *
              </label>
              <input
                type="url"
                required
                disabled={isSubmitting}
                placeholder={
                  SOCIAL_PLATFORM_OPTIONS.find((o) => o.name === selectedPlatform)?.placeholder || 'https://...'
                }
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs focus:outline-none focus:border-rose-500 disabled:opacity-60"
              />
            </div>

            {/* Optional Platform Icon & Status */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">
                  Platform Icon (Optional)
                </label>
                <input
                  type="text"
                  disabled={isSubmitting}
                  placeholder="Emoji e.g. 📘 📸 👻 📌"
                  value={linkIcon}
                  onChange={(e) => setLinkIcon(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-rose-500 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">
                  Active / Visible Status
                </label>
                <select
                  value={linkActive ? 'active' : 'hidden'}
                  disabled={isSubmitting}
                  onChange={(e) => setLinkActive(e.target.value === 'active')}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500 disabled:opacity-60"
                >
                  <option value="active">Active (Visible Publicly)</option>
                  <option value="hidden">Hidden / Disabled</option>
                </select>
              </div>
            </div>

            {/* Form Buttons */}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveLink}
                disabled={isSubmitting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{editingId ? 'Updating social media link...' : 'Saving social media link...'}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{editingId ? 'Update Link' : 'Save Social Media Link'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </CenteredViewportModal>

      {/* Delete Confirmation Centered Modal */}
      <CenteredViewportModal
        isOpen={Boolean(confirmDeleteItem)}
        onClose={() => {
          if (!isDeleting) setConfirmDeleteItem(null);
        }}
        ariaLabelledBy="delete-social-link-title"
        maxWidthClass="max-w-md"
        closeOnBackdropClick={!isDeleting}
      >
        {confirmDeleteItem && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full p-6 space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4
                id="delete-social-link-title"
                className="text-white font-bold text-sm font-display flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4 text-rose-500" />
                <span>Delete Social Media Link?</span>
              </h4>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteItem(null)}
                className="text-slate-400 hover:text-white text-xs font-mono cursor-pointer disabled:opacity-50"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <p>
                Are you sure you want to permanently remove the{' '}
                <strong className="text-white">{confirmDeleteItem.platform}</strong> link?
              </p>
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-400 break-all">
                {confirmDeleteItem.url}
              </div>
              <p className="text-[11px] text-slate-400">
                This will remove the link from the database and public site sections immediately.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </CenteredViewportModal>
    </div>
  );
};
