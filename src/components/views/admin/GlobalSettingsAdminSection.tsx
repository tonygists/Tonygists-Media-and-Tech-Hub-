import React, { useState } from 'react';
import {
  Settings, Save, Globe, Shield, Activity, Search, RefreshCw, Upload,
  Image as ImageIcon, Loader2, CheckCircle2, Trash2, AlertCircle, Phone, X
} from 'lucide-react';
import { SiteSettings } from '../../../types';
import { GlobalSocialLinksManager } from '../../admin/GlobalSocialLinksManager';
import { compressImageFile } from '../../../lib/imageFallback';
import { fetchAdminApi, fetchSiteSettings, updateSiteSettings } from '../../../lib/db';

interface GlobalSettingsAdminSectionProps {
  siteSettings: SiteSettings | null;
  onSaveSettings: (e: React.FormEvent) => Promise<any>;
  onPersistSettings?: (updatedSettings: SiteSettings) => Promise<SiteSettings>;
  setSiteSettings: React.Dispatch<React.SetStateAction<SiteSettings | null>>;
  onRefreshData: () => Promise<void>;
}

function isValidHttpOrDataImageUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const GlobalSettingsAdminSection: React.FC<GlobalSettingsAdminSectionProps> = ({
  siteSettings,
  onSaveSettings,
  onPersistSettings,
  setSiteSettings,
  onRefreshData,
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [isUploadingOgImage, setIsUploadingOgImage] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const persistSettingsDirect = async (nextSettings: SiteSettings): Promise<SiteSettings> => {
    if (onPersistSettings) {
      return onPersistSettings(nextSettings);
    }
    const saved = await updateSiteSettings(nextSettings);
    const fresh = await fetchSiteSettings().catch(() => saved);
    setSiteSettings(fresh);
    return fresh;
  };

  const handleReloadConfig = async () => {
    if (isReloading) return;
    setIsReloading(true);
    setFeedback(null);
    try {
      const freshSettings = await fetchSiteSettings();
      setSiteSettings(freshSettings);
      await onRefreshData();
      setFeedback({ type: 'success', text: 'Configuration reloaded successfully.' });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message ? `Failed to reload configuration: ${err.message}` : 'Failed to reload configuration from database.',
      });
    } finally {
      setIsReloading(false);
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetField: 'logoUrl' | 'faviconUrl' | 'globalOgImageUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFeedback({
        type: 'error',
        text: 'Please select a valid image file from your device (PNG, JPG, WEBP, SVG, ICO).',
      });
      if (e.target) e.target.value = '';
      return;
    }

    const setUploading =
      targetField === 'logoUrl'
        ? setIsUploadingLogo
        : targetField === 'faviconUrl'
        ? setIsUploadingFavicon
        : setIsUploadingOgImage;

    setUploading(true);
    setFeedback(null);

    try {
      const maxWidth = targetField === 'faviconUrl' ? 256 : 1200;
      let base64Content = '';

      if (file.type.includes('svg') || file.name.endsWith('.ico') || file.type.includes('icon')) {
        base64Content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string) || '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      } else {
        base64Content = await compressImageFile(file, maxWidth, 0.88);
      }

      let finalUrl = base64Content;

      try {
        const uploadRes = await fetchAdminApi('/api/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'image/jpeg',
            content: base64Content,
          }),
        });

        if (uploadRes.ok) {
          const result = await uploadRes.json();
          if (result && result.url) {
            finalUrl = result.url;
          }
        }
      } catch (err) {
        console.warn('Upload API fallback to Data URI:', err);
      }

      if (!finalUrl) {
        setFeedback({ type: 'error', text: 'Failed to process selected image file.' });
        return;
      }

      if (siteSettings) {
        const nextSettings: SiteSettings = { ...siteSettings, [targetField]: finalUrl };
        await persistSettingsDirect(nextSettings);
        const label =
          targetField === 'logoUrl' ? 'Logo' : targetField === 'faviconUrl' ? 'Favicon' : 'OpenGraph share image';
        setFeedback({ type: 'success', text: `${label} uploaded and saved successfully.` });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: `Error uploading image: ${err?.message || err}` });
    } finally {
      setUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleClearImageField = async (targetField: 'logoUrl' | 'faviconUrl' | 'globalOgImageUrl', label: string) => {
    if (!siteSettings || isSaving) return;
    setFeedback(null);
    try {
      const nextSettings: SiteSettings = { ...siteSettings, [targetField]: '' };
      await persistSettingsDirect(nextSettings);
      setFeedback({ type: 'success', text: `${label} cleared and saved.` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: `Failed to clear ${label}: ${err?.message || err}` });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSettings || isSaving) return;

    setFeedback(null);

    if (!String(siteSettings.siteTitle || '').trim()) {
      setFeedback({ type: 'error', text: 'Validation Error: Site Title / Portal Name cannot be empty.' });
      return;
    }
    if (!String(siteSettings.contactPhone || '').trim()) {
      setFeedback({ type: 'error', text: 'Validation Error: Official Contact Phone cannot be empty.' });
      return;
    }
    const emailTrimmed = String(siteSettings.contactEmail || '').trim();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setFeedback({ type: 'error', text: 'Validation Error: Please enter a valid Official Contact Email address.' });
      return;
    }
    if (!String(siteSettings.whatsappNumber || '').trim()) {
      setFeedback({ type: 'error', text: 'Validation Error: WhatsApp Support Number cannot be empty.' });
      return;
    }
    if (siteSettings.logoUrl && !isValidHttpOrDataImageUrl(siteSettings.logoUrl)) {
      setFeedback({ type: 'error', text: 'Validation Error: Logo Image URL must be a valid https://, http://, /, or image data URL.' });
      return;
    }
    if (siteSettings.faviconUrl && !isValidHttpOrDataImageUrl(siteSettings.faviconUrl)) {
      setFeedback({ type: 'error', text: 'Validation Error: Favicon URL must be a valid https://, http://, /, or image data URL.' });
      return;
    }
    if (siteSettings.globalOgImageUrl && !isValidHttpOrDataImageUrl(siteSettings.globalOgImageUrl)) {
      setFeedback({ type: 'error', text: 'Validation Error: OpenGraph Share Image URL must be a valid URL.' });
      return;
    }
    const adsenseTrimmed = String(siteSettings.adsenseClientId || '').trim();
    if (adsenseTrimmed && !/^ca-pub-\d{8,}$/i.test(adsenseTrimmed)) {
      setFeedback({
        type: 'error',
        text: 'Validation Error: Google AdSense Publisher ID should follow the format ca-pub-XXXXXXXXXXXXXXXX.',
      });
      return;
    }
    const gaTrimmed = String(siteSettings.googleAnalyticsId || '').trim();
    if (gaTrimmed && !/^(G|UA|GT|AW)-[A-Z0-9-]+$/i.test(gaTrimmed)) {
      setFeedback({
        type: 'error',
        text: 'Validation Error: Google Analytics Measurement ID should follow the format G-XXXXXXXXXX or UA-XXXXXX-Y.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const normalizedPayload: SiteSettings = {
        ...siteSettings,
        siteTitle: String(siteSettings.siteTitle || '').trim(),
        siteDescription: String(siteSettings.siteDescription || '').trim(),
        contactEmail: emailTrimmed,
        contactPhone: String(siteSettings.contactPhone || '').trim(),
        whatsappNumber: String(siteSettings.whatsappNumber || '').trim(),
        adsenseClientId: adsenseTrimmed,
        googleAnalyticsId: gaTrimmed,
        heroTitle: String(siteSettings.globalSeoTitle || siteSettings.heroTitle || siteSettings.siteTitle || '').trim(),
        heroSubtitle: String(siteSettings.globalSeoDescription || siteSettings.heroSubtitle || siteSettings.siteDescription || '').trim(),
      };
      if (onPersistSettings) {
        await onPersistSettings(normalizedPayload);
      } else {
        setSiteSettings(normalizedPayload);
        await onSaveSettings(e);
      }
      setFeedback({
        type: 'success',
        text: 'All global site & platform settings saved and synchronized with the public website.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message ? `Error saving global settings: ${err.message}` : 'Error saving global settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Settings className="w-5 h-5 text-rose-500" />
            <span>Global Site & Platform Settings</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Configure site identity, branding, global SEO tags, Adsense keys, analytics IDs, and syndicated social accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReloadConfig}
          disabled={isReloading || isSaving}
          className="bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-60 text-slate-300 px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-rose-500 ${isReloading ? 'animate-spin' : ''}`} />
          <span>{isReloading ? 'Reloading...' : 'Reload Config'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-950/60 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {siteSettings && (
        <div className="space-y-6 max-w-4xl">
          {/* Social Profiles & Channel Links */}
          <GlobalSocialLinksManager
            siteSettings={siteSettings}
            setSiteSettings={setSiteSettings}
            onPersistSettings={persistSettingsDirect}
          />

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* General Site Identity */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Globe className="w-4 h-4 text-rose-500" />
                <span>Site Identity & Brand Setup</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Site Title / Portal Name *</label>
                  <input
                    type="text"
                    required
                    value={siteSettings.siteTitle ?? siteSettings.heroTitle ?? ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, siteTitle: e.target.value } : null)}
                    placeholder="TonyGists"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Primary Brand Tagline</label>
                  <input
                    type="text"
                    value={siteSettings.siteDescription ?? ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, siteDescription: e.target.value } : null)}
                    placeholder="Media & Tech Hub"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Logo Image URL & Direct Gallery/Device Uploader */}
                <div className="space-y-2 bg-slate-900/40 p-3.5 rounded-xl border border-slate-850">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-400 text-xs font-medium flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                      <span>Logo Image URL</span>
                    </label>
                    {siteSettings.logoUrl && (
                      <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Logo Active
                      </span>
                    )}
                  </div>

                  <input
                    type="url"
                    value={siteSettings.logoUrl || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, logoUrl: e.target.value } : null)}
                    placeholder="https://... or upload from gallery below"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />

                  <div className="flex items-center gap-3 pt-1">
                    {siteSettings.logoUrl ? (
                      <div className="relative group shrink-0">
                        <img
                          src={siteSettings.logoUrl}
                          alt="Website Logo Preview"
                          className="w-12 h-12 object-contain bg-slate-950 p-1 rounded-lg border border-slate-800"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.opacity = '0.4';
                          }}
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-dashed border-slate-800 bg-slate-950 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5 text-slate-600" />
                      </div>
                    )}

                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors border border-slate-700 shadow-sm active:scale-95">
                        {isUploadingLogo ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5 text-rose-400" />
                            <span>{siteSettings.logoUrl ? 'Replace Logo' : 'Upload Image'}</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingLogo}
                          onChange={(e) => handleImageUpload(e, 'logoUrl')}
                          className="hidden"
                        />
                      </label>

                      {siteSettings.logoUrl && (
                        <button
                          type="button"
                          onClick={() => handleClearImageField('logoUrl', 'Logo URL')}
                          className="px-2.5 py-2 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-xl text-xs transition-colors border border-slate-800 cursor-pointer"
                          title="Clear Logo URL"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Favicon URL & Direct Gallery/Device Uploader */}
                <div className="space-y-2 bg-slate-900/40 p-3.5 rounded-xl border border-slate-850">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-400 text-xs font-medium flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                      <span>Favicon URL</span>
                    </label>
                    {siteSettings.faviconUrl && (
                      <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Favicon Active
                      </span>
                    )}
                  </div>

                  <input
                    type="url"
                    value={siteSettings.faviconUrl || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, faviconUrl: e.target.value } : null)}
                    placeholder="https://... or upload from gallery below"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />

                  <div className="flex items-center gap-3 pt-1">
                    {siteSettings.faviconUrl ? (
                      <div className="relative group shrink-0">
                        <img
                          src={siteSettings.faviconUrl}
                          alt="Favicon Preview"
                          className="w-12 h-12 object-contain bg-slate-950 p-1.5 rounded-lg border border-slate-800"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.opacity = '0.4';
                          }}
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-dashed border-slate-800 bg-slate-950 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5 text-slate-600" />
                      </div>
                    )}

                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors border border-slate-700 shadow-sm active:scale-95">
                        {isUploadingFavicon ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5 text-rose-400" />
                            <span>{siteSettings.faviconUrl ? 'Replace Favicon' : 'Upload Image'}</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingFavicon}
                          onChange={(e) => handleImageUpload(e, 'faviconUrl')}
                          className="hidden"
                        />
                      </label>

                      {siteSettings.faviconUrl && (
                        <button
                          type="button"
                          onClick={() => handleClearImageField('faviconUrl', 'Favicon URL')}
                          className="px-2.5 py-2 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-xl text-xs transition-colors border border-slate-800 cursor-pointer"
                          title="Clear Favicon URL"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-400 text-xs">Footer Copyright Notice</label>
                <input
                  type="text"
                  value={siteSettings.footerCopyrightText || ''}
                  onChange={(e) => setSiteSettings(prev => prev ? { ...prev, footerCopyrightText: e.target.value } : null)}
                  placeholder="© 2026 TonyGists. All Rights Reserved."
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Global SEO Tags & Meta Defaults */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Search className="w-4 h-4 text-rose-500" />
                <span>Global SEO Tags &amp; OpenGraph Metadata</span>
              </h4>

              <div className="space-y-1.5">
                <label className="text-slate-400 text-xs">Global SEO Meta Title (Homepage &amp; Fallback)</label>
                <input
                  type="text"
                  value={siteSettings.globalSeoTitle ?? siteSettings.heroTitle ?? ''}
                  onChange={(e) => setSiteSettings(prev => prev ? { ...prev, globalSeoTitle: e.target.value } : null)}
                  placeholder="TonyGists Media & Tech Hub | Digital Ecosystem & Tech Portal"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-400 text-xs">Global SEO Meta Description</label>
                <textarea
                  rows={2}
                  value={siteSettings.globalSeoDescription ?? siteSettings.heroSubtitle ?? ''}
                  onChange={(e) => setSiteSettings(prev => prev ? { ...prev, globalSeoDescription: e.target.value } : null)}
                  placeholder="Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions."
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Global SEO Keywords (Comma Separated)</label>
                  <input
                    type="text"
                    value={siteSettings.globalSeoKeywords || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, globalSeoKeywords: e.target.value } : null)}
                    placeholder="TonyGists, Nigeria Tech, Smart Test Hub, CBT Software"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">OpenGraph Social Share Image URL</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={siteSettings.globalOgImageUrl || ''}
                      onChange={(e) => setSiteSettings(prev => prev ? { ...prev, globalOgImageUrl: e.target.value } : null)}
                      placeholder="https://..."
                      className="flex-1 px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                    />
                    <label className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer border border-slate-700 shrink-0">
                      {isUploadingOgImage ? <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" /> : <Upload className="w-3.5 h-3.5 text-rose-400" />}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingOgImage}
                        onChange={(e) => handleImageUpload(e, 'globalOgImageUrl')}
                        className="hidden"
                      />
                    </label>
                    {siteSettings.globalOgImageUrl && (
                      <button
                        type="button"
                        onClick={() => handleClearImageField('globalOgImageUrl', 'OpenGraph Image')}
                        className="px-2.5 py-2.5 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-xl text-xs border border-slate-800 cursor-pointer shrink-0"
                        title="Clear OG Image URL"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Public Contact & Support Channels */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Phone className="w-4 h-4 text-rose-500" />
                <span>Public Contact Us &amp; Support Links</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Official Contact Email *</label>
                  <input
                    type="email"
                    required
                    value={siteSettings.contactEmail || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactEmail: e.target.value } : null)}
                    placeholder="tonygists@gmail.com"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Official Contact Phone *</label>
                  <input
                    type="text"
                    required
                    value={siteSettings.contactPhone || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactPhone: e.target.value } : null)}
                    placeholder="+234 705 801 6223"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">WhatsApp Support Number *</label>
                  <input
                    type="text"
                    required
                    value={siteSettings.whatsappNumber || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, whatsappNumber: e.target.value } : null)}
                    placeholder="2347058016223"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Headquarters Location</label>
                  <input
                    type="text"
                    value={siteSettings.contactAddress || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactAddress: e.target.value } : null)}
                    placeholder="Lagos, Nigeria"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Ads & Analytics */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Activity className="w-4 h-4 text-rose-500" />
                <span>Google AdSense &amp; Measurement Tracking</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <label className="text-slate-400 text-xs">Google AdSense Publisher ID</label>
                    <input
                      type="text"
                      value={siteSettings.adsenseClientId || ''}
                      onChange={(e) => setSiteSettings(prev => prev ? { ...prev, adsenseClientId: e.target.value } : null)}
                      placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                      className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-mono focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <label className="flex items-center space-x-2.5 bg-slate-900/60 p-2.5 rounded-xl border border-slate-850 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(siteSettings.adsEnabled)}
                      onChange={(e) => setSiteSettings(prev => prev ? { ...prev, adsEnabled: e.target.checked } : null)}
                      className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded accent-rose-600 cursor-pointer"
                    />
                    <span className="text-slate-300 text-xs">Enable Google AdSense Slots Publicly</span>
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <label className="text-slate-400 text-xs">Google Analytics Measurement ID</label>
                    <input
                      type="text"
                      value={siteSettings.googleAnalyticsId || ''}
                      onChange={(e) => setSiteSettings(prev => prev ? { ...prev, googleAnalyticsId: e.target.value } : null)}
                      placeholder="G-XXXXXXXXXX"
                      className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-mono focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <label className="flex items-center space-x-2.5 bg-slate-900/60 p-2.5 rounded-xl border border-slate-850 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(siteSettings.googleAnalyticsActive)}
                      onChange={(e) => setSiteSettings(prev => prev ? { ...prev, googleAnalyticsActive: e.target.checked } : null)}
                      className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded accent-rose-600 cursor-pointer"
                    />
                    <span className="text-slate-300 text-xs">Activate Google Analytics Script Injection</span>
                  </label>
                </div>
              </div>
            </div>

            {/* System Switches */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-3">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Shield className="w-4 h-4 text-rose-500" />
                <span>Security &amp; Operations Mode</span>
              </h4>

              <div className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-850">
                <input
                  type="checkbox"
                  id="maintenance-mode"
                  checked={siteSettings.maintenanceMode || false}
                  onChange={(e) => setSiteSettings(prev => prev ? { ...prev, maintenanceMode: e.target.checked } : null)}
                  className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
                />
                <label htmlFor="maintenance-mode" className="text-slate-300 text-xs cursor-pointer select-none">
                  Enable Maintenance Mode (Restricts public access to staff only)
                </label>
              </div>

              <div className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-850">
                <input
                  type="checkbox"
                  id="smart-test-hub-online"
                  checked={siteSettings.smartTestHubOnline !== false}
                  onChange={(e) => setSiteSettings(prev => prev ? { ...prev, smartTestHubOnline: e.target.checked } : null)}
                  className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
                />
                <label htmlFor="smart-test-hub-online" className="text-slate-300 text-xs cursor-pointer select-none">
                  Smart Test Hub Public Availability (Keep CBT portal online)
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving || isUploadingLogo || isUploadingFavicon || isUploadingOgImage}
              className="px-6 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all flex items-center space-x-2 cursor-pointer active:scale-97"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'Saving Changes...' : 'Save All Global Settings'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
