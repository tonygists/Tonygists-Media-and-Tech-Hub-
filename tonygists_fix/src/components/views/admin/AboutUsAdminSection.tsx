import React, { useState } from 'react';
import { HelpCircle, Save, Upload, Users, ShieldCheck, Mail, Phone, MapPin, Globe, Loader2, CheckCircle2, Image as ImageIcon, Trash2 } from 'lucide-react';
import { SiteSettings, AboutMember } from '../../../types';
import { updateSiteSettings } from '../../../lib/db';
import { compressImageFile } from '../../../lib/imageFallback';

interface AboutUsAdminSectionProps {
  siteSettings: SiteSettings | null;
  members: AboutMember[];
  onSaveSettings: (e: React.FormEvent) => Promise<void>;
  onOpenSpecialists: () => void;
  onUploadAboutPhoto?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUploadContactPhoto?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  setSiteSettings: React.Dispatch<React.SetStateAction<SiteSettings | null>>;
}

export const AboutUsAdminSection: React.FC<AboutUsAdminSectionProps> = ({
  siteSettings,
  members,
  onSaveSettings,
  onOpenSpecialists,
  onUploadAboutPhoto,
  onUploadContactPhoto,
  setSiteSettings,
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAbout, setIsUploadingAbout] = useState(false);
  const [isUploadingContact, setIsUploadingContact] = useState(false);

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetField: 'about' | 'contact'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate image format
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file from your device (PNG, JPG, WEBP, etc.).');
      if (e.target) e.target.value = '';
      return;
    }

    const setUploading = targetField === 'about' ? setIsUploadingAbout : setIsUploadingContact;
    setUploading(true);

    try {
      // 1. Process client-side compression for high performance and fast upload
      let compressedBase64 = '';
      try {
        compressedBase64 = await compressImageFile(file, 1400, 0.88);
      } catch (err) {
        console.warn('Compression error, using direct file reader:', err);
        compressedBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      // 2. Upload to existing server storage endpoint
      let finalUrl = '';
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-AppStore-API-Key': 'tonygists_appstore_sync_secret_2026'
          },
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'image/jpeg',
            content: compressedBase64
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.url) {
            finalUrl = data.url;
          }
        } else {
          console.error('Server upload endpoint responded with status:', res.status);
        }
      } catch (uploadErr) {
        console.error('Upload API request error:', uploadErr);
      }

      // If backend static upload endpoint wasn't reachable, use high-quality base64 data URL
      if (!finalUrl && compressedBase64 && compressedBase64.startsWith('data:image/')) {
        finalUrl = compressedBase64;
      }

      if (!finalUrl) {
        console.error('Upload failed: No valid URL returned');
        alert('Image upload failed. Please try again.');
        return;
      }

      // 3. Save to database / global settings permanently
      const updatePayload: Partial<SiteSettings> = targetField === 'about'
        ? { aboutPhoto: finalUrl, aboutImage: finalUrl }
        : { contactPhoto: finalUrl, contactImage: finalUrl };

      try {
        await updateSiteSettings(updatePayload);
      } catch (dbErr) {
        console.error('Database write error for image setting:', dbErr);
        alert('Image uploaded, but the setting could not be saved. Please try again.');
        return;
      }

      // 4. Update UI state in Admin
      setSiteSettings(prev => prev ? {
        ...prev,
        ...updatePayload
      } : null);

    } catch (err: any) {
      console.error('General upload error:', err);
      alert('Image upload failed. Please try again.');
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
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-rose-500" />
            <span>About Us & Contact Portal Manager</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage company background, leadership profile, contact headquarters, emergency numbers, and banner imagery.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSpecialists}
          className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
        >
          <Users className="w-3.5 h-3.5 text-rose-500" />
          <span>Manage Team Specialists ({members.length})</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
        {/* About Company Section */}
        <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
          <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
            <Globe className="w-4 h-4 text-rose-500" />
            <span>Company Profile & Mission Statement</span>
          </h4>

          <div className="space-y-1.5">
            <label className="text-slate-400 text-xs">About Page Heading / Tagline</label>
            <input
              type="text"
              value={siteSettings?.aboutTagline || ''}
              onChange={(e) => setSiteSettings(prev => prev ? { ...prev, aboutTagline: e.target.value } : null)}
              placeholder="e.g. Empowering Next-Gen Digital Ecosystems & Tech Innovation"
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-400 text-xs">Company Biography & Story</label>
            <textarea
              rows={4}
              value={siteSettings?.aboutDescription || ''}
              onChange={(e) => setSiteSettings(prev => prev ? { ...prev, aboutDescription: e.target.value } : null)}
              placeholder="Write the company biography and background story..."
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-400 text-xs">Core Mission & Vision</label>
            <textarea
              rows={3}
              value={siteSettings?.aboutMission || ''}
              onChange={(e) => setSiteSettings(prev => prev ? { ...prev, aboutMission: e.target.value } : null)}
              placeholder="Detail the corporate mission, principles, and strategic vision..."
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* About Page Header Cover Photo */}
            <div className="space-y-2 bg-slate-900/40 p-3.5 rounded-xl border border-slate-850">
              <div className="flex items-center justify-between">
                <label className="text-slate-400 text-xs font-medium flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                  <span>About Page Header Cover Photo</span>
                </label>
                {(siteSettings?.aboutPhoto || siteSettings?.aboutImage) && (
                  <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Active
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 pt-1">
                {(siteSettings?.aboutPhoto || siteSettings?.aboutImage) ? (
                  <div className="relative group shrink-0">
                    <img
                      src={siteSettings.aboutPhoto || siteSettings.aboutImage}
                      alt="About cover preview"
                      className="w-16 h-12 object-cover rounded-lg border border-slate-800 bg-slate-950 shadow-sm"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.opacity = '0.4';
                      }}
                    />
                  </div>
                ) : (
                  <div className="w-16 h-12 rounded-lg border border-dashed border-slate-800 bg-slate-950 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5 text-slate-600" />
                  </div>
                )}

                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <label className={`px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border border-slate-700 shadow-sm active:scale-95 ${isUploadingAbout ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}>
                    {isUploadingAbout ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-rose-500" />
                        <span>{(siteSettings?.aboutPhoto || siteSettings?.aboutImage) ? 'Replace Image' : 'Upload Image'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingAbout}
                      onChange={(e) => handleUploadImage(e, 'about')}
                      className="hidden"
                    />
                  </label>

                  {(siteSettings?.aboutPhoto || siteSettings?.aboutImage) && (
                    <button
                      type="button"
                      disabled={isUploadingAbout}
                      onClick={async () => {
                        try {
                          await updateSiteSettings({ aboutPhoto: '', aboutImage: '' });
                          setSiteSettings(prev => prev ? { ...prev, aboutPhoto: '', aboutImage: '' } : null);
                        } catch (err) {
                          alert('Failed to remove photo.');
                        }
                      }}
                      className="px-2.5 py-2 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-xl text-xs transition-colors border border-slate-800 cursor-pointer"
                      title="Clear About Header Photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Contact Page Banner Photo */}
            <div className="space-y-2 bg-slate-900/40 p-3.5 rounded-xl border border-slate-850">
              <div className="flex items-center justify-between">
                <label className="text-slate-400 text-xs font-medium flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                  <span>Contact Page Banner Photo</span>
                </label>
                {(siteSettings?.contactPhoto || siteSettings?.contactImage) && (
                  <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Active
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 pt-1">
                {(siteSettings?.contactPhoto || siteSettings?.contactImage) ? (
                  <div className="relative group shrink-0">
                    <img
                      src={siteSettings.contactPhoto || siteSettings.contactImage}
                      alt="Contact cover preview"
                      className="w-16 h-12 object-cover rounded-lg border border-slate-800 bg-slate-950 shadow-sm"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.opacity = '0.4';
                      }}
                    />
                  </div>
                ) : (
                  <div className="w-16 h-12 rounded-lg border border-dashed border-slate-800 bg-slate-950 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5 text-slate-600" />
                  </div>
                )}

                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <label className={`px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border border-slate-700 shadow-sm active:scale-95 ${isUploadingContact ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}>
                    {isUploadingContact ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-rose-500" />
                        <span>{(siteSettings?.contactPhoto || siteSettings?.contactImage) ? 'Replace Image' : 'Upload Image'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingContact}
                      onChange={(e) => handleUploadImage(e, 'contact')}
                      className="hidden"
                    />
                  </label>

                  {(siteSettings?.contactPhoto || siteSettings?.contactImage) && (
                    <button
                      type="button"
                      disabled={isUploadingContact}
                      onClick={async () => {
                        try {
                          await updateSiteSettings({ contactPhoto: '', contactImage: '' });
                          setSiteSettings(prev => prev ? { ...prev, contactPhoto: '', contactImage: '' } : null);
                        } catch (err) {
                          alert('Failed to remove photo.');
                        }
                      }}
                      className="px-2.5 py-2 bg-slate-900 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 rounded-xl text-xs transition-colors border border-slate-800 cursor-pointer"
                      title="Clear Contact Banner Photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contact Headquarters Section */}
        <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
          <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
            <MapPin className="w-4 h-4 text-rose-500" />
            <span>Headquarters & Public Contact Channels</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-400 text-xs">Official Support Email</label>
              <input
                type="email"
                value={siteSettings?.contactEmail || ''}
                onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactEmail: e.target.value } : null)}
                placeholder="contact@tonygists.com"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-400 text-xs">Direct Telephone / WhatsApp Line</label>
              <input
                type="text"
                value={siteSettings?.contactPhone || ''}
                onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactPhone: e.target.value } : null)}
                placeholder="+234..."
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-400 text-xs">Office / Headquarters Address</label>
            <input
              type="text"
              value={siteSettings?.contactAddress || ''}
              onChange={(e) => setSiteSettings(prev => prev ? { ...prev, contactAddress: e.target.value } : null)}
              placeholder="e.g. Lagos, Nigeria / Global Online Support"
              className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving || isUploadingAbout || isUploadingContact}
          className="px-6 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all flex items-center space-x-2 cursor-pointer active:scale-97"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving Changes...' : (isUploadingAbout || isUploadingContact) ? 'Uploading Image...' : 'Save About & Contact Settings'}</span>
        </button>
      </form>
    </div>
  );
};

