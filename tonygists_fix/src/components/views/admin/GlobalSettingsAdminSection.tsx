import React, { useState } from 'react';
import { Settings, Save, Globe, Shield, Code, Activity, Search, RefreshCw, Upload, Image as ImageIcon, Loader2, CheckCircle2, Trash2 } from 'lucide-react';
import { SiteSettings } from '../../../types';
import { GlobalSocialLinksManager } from '../../admin/GlobalSocialLinksManager';
import { compressImageFile } from '../../../lib/imageFallback';

interface GlobalSettingsAdminSectionProps {
  siteSettings: SiteSettings | null;
  onSaveSettings: (e: React.FormEvent) => Promise<void>;
  setSiteSettings: React.Dispatch<React.SetStateAction<SiteSettings | null>>;
  onRefreshData: () => Promise<void>;
}

export const GlobalSettingsAdminSection: React.FC<GlobalSettingsAdminSectionProps> = ({
  siteSettings,
  onSaveSettings,
  setSiteSettings,
  onRefreshData,
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetField: 'logoUrl' | 'faviconUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate that the selected file is an image
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file from your device (PNG, JPG, WEBP, SVG, ICO).');
      if (e.target) e.target.value = '';
      return;
    }

    const setUploading = targetField === 'logoUrl' ? setIsUploadingLogo : setIsUploadingFavicon;
    setUploading(true);

    try {
      // 1. Process image client-side into lightweight representation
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

      // 2. Upload to existing /api/upload endpoint if available
      try {
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
          },
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'image/jpeg',
            content: base64Content
          })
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

      if (finalUrl) {
        setSiteSettings(prev => prev ? { ...prev, [targetField]: finalUrl } : null);
      }
    } catch (err: any) {
      alert(`Error uploading image: ${err?.message || err}`);
    } finally {
      setUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveSettings(e);
      alert('Global site settings updated successfully!');
    } catch (err: any) {
      alert('Error saving global settings: ' + (err?.message || err));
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
          onClick={onRefreshData}
          className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
        >
          <RefreshCw className="w-3.5 h-3.5 text-rose-500" />
          <span>Reload Config</span>
        </button>
      </div>

      {siteSettings && (
        <div className="space-y-6 max-w-4xl">
          {/* Social Profiles & Channel Links */}
          <GlobalSocialLinksManager
            siteSettings={siteSettings}
            onUpdateSettings={onSaveSettings}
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
                  <label className="text-slate-400 text-xs">Site Title / Portal Name</label>
                  <input
                    type="text"
                    value={siteSettings.siteTitle || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, siteTitle: e.target.value } : null)}
                    placeholder="TonyGists"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Primary Brand Tagline</label>
                  <input
                    type="text"
                    value={siteSettings.siteDescription || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, siteDescription: e.target.value } : null)}
                    placeholder="Tech, Code & Entertainment Network"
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

                  {/* Device/Phone Gallery Upload Controls & Image Preview */}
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
                          onClick={() => setSiteSettings(prev => prev ? { ...prev, logoUrl: '' } : null)}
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

                  {/* Device/Phone Gallery Upload Controls & Image Preview */}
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
                          onClick={() => setSiteSettings(prev => prev ? { ...prev, faviconUrl: '' } : null)}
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

            {/* Ads & Analytics */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Activity className="w-4 h-4 text-rose-500" />
                <span>Google AdSense & Measurement Tracking</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Google AdSense Publisher ID</label>
                  <input
                    type="text"
                    value={siteSettings.adsenseClientId || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, adsenseClientId: e.target.value } : null)}
                    placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-400 text-xs">Google Analytics Measurement ID</label>
                  <input
                    type="text"
                    value={siteSettings.googleAnalyticsId || ''}
                    onChange={(e) => setSiteSettings(prev => prev ? { ...prev, googleAnalyticsId: e.target.value } : null)}
                    placeholder="G-XXXXXXXXXX"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* System Switches */}
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-3">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Shield className="w-4 h-4 text-rose-500" />
                <span>Security & Operations Mode</span>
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
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all flex items-center space-x-2 cursor-pointer active:scale-97"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving Changes...' : 'Save All Global Settings'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
