import React, { useState } from 'react';
import { ImageIcon, Plus, Edit2, Trash2, CheckCircle2, XCircle, Settings, Upload, Eye } from 'lucide-react';
import { GallerySection, GalleryImage, GalleryUploadSettings } from '../../../types';

interface GalleryPicturesAdminSectionProps {
  gallerySections: GallerySection[];
  galleryImages: GalleryImage[];
  galleryUploadSettings: GalleryUploadSettings | null;
  onOpenCreateSection: () => void;
  onOpenEditSection: (section: GallerySection) => void;
  onDeleteSection: (id: string) => void;
  onApproveImage: (id: string) => void;
  onRejectImage: (id: string) => void;
  onDeleteImage: (id: string) => void;
  onSaveUploadSettings: (settings: Partial<GalleryUploadSettings>) => Promise<void>;
}

export const GalleryPicturesAdminSection: React.FC<GalleryPicturesAdminSectionProps> = ({
  gallerySections,
  galleryImages,
  galleryUploadSettings,
  onOpenCreateSection,
  onOpenEditSection,
  onDeleteSection,
  onApproveImage,
  onRejectImage,
  onDeleteImage,
  onSaveUploadSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'sections' | 'pending' | 'settings'>('sections');
  const [settingsForm, setSettingsForm] = useState<Partial<GalleryUploadSettings>>(
    galleryUploadSettings || {
      requireApproval: true,
      maxImagesPerUpload: 10,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
      maxFileSizeMb: 15,
      watermarkEnabled: true,
      watermarkText: 'TonyGists'
    }
  );
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const pendingImages = galleryImages.filter(img => img.status === 'pending');

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingSettings(true);
      await onSaveUploadSettings(settingsForm);
      alert('Gallery upload settings saved successfully!');
    } catch (err: any) {
      alert('Error saving gallery settings: ' + (err?.message || err));
    } finally {
      setIsSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-rose-500" />
            <span>Gallery Pictures & Media Hub</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Organize photo albums, categories, community submissions, and automated watermarking.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-850">
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'sections' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Albums ({gallerySections.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pending' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Pending Moderation ({pendingImages.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'settings' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Upload Settings
            </button>
          </div>
          {activeTab === 'sections' && (
            <button
              type="button"
              onClick={onOpenCreateSection}
              className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Album Section</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'sections' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {gallerySections.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
              <p className="text-slate-400 text-xs">No gallery album sections found.</p>
            </div>
          ) : (
            gallerySections.map((sec) => {
              const secImgs = galleryImages.filter(img => img.sectionId === sec.id);
              return (
                <div
                  key={sec.id}
                  className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
                >
                  <div className="space-y-3">
                    {sec.coverImage ? (
                      <img
                        src={sec.coverImage}
                        alt={sec.title}
                        className="w-full h-36 object-cover rounded-xl border border-slate-850"
                      />
                    ) : (
                      <div className="w-full h-36 bg-slate-900 rounded-xl border border-slate-850 flex items-center justify-center text-slate-600">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md">
                        {sec.category || 'General'}
                      </span>
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => onOpenEditSection(sec)}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Edit Album Section"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSection(sec.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Delete Album Section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-white font-bold text-sm font-display">{sec.title}</h4>
                      {sec.description && (
                        <p className="text-slate-400 text-xs mt-1 line-clamp-2">{sec.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{secImgs.length} Images</span>
                    <span className="font-mono text-[10px] text-slate-500">/{sec.slug}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'pending' && (
        <div className="space-y-4">
          {pendingImages.length === 0 ? (
            <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
              <p className="text-slate-400 text-xs">No pending photos requiring moderation.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="p-3 bg-slate-950 border border-slate-850 rounded-xl space-y-2.5 flex flex-col justify-between"
                >
                  <img
                    src={img.imageUrl}
                    alt={img.caption || 'Pending Image'}
                    className="w-full h-32 object-cover rounded-lg border border-slate-800"
                  />
                  <div>
                    <p className="text-white text-xs font-semibold truncate">{img.caption || 'Untitled'}</p>
                    <p className="text-[10px] text-slate-500 font-mono">By: {img.uploaderName || 'Anonymous'}</p>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-900">
                    <button
                      type="button"
                      onClick={() => onApproveImage(img.id)}
                      className="flex-1 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/30 text-emerald-300 hover:text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectImage(img.id)}
                      className="flex-1 py-1.5 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/30 text-rose-300 hover:text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <form onSubmit={handleSettingsSubmit} className="max-w-2xl bg-slate-950 p-6 rounded-2xl border border-slate-850 space-y-4">
          <h4 className="text-white font-bold text-sm font-display">Gallery Media Policies & Watermark</h4>

          <div className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-850">
            <input
              type="checkbox"
              id="req-approval"
              checked={settingsForm.requireApproval !== false}
              onChange={(e) => setSettingsForm(prev => ({ ...prev, requireApproval: e.target.checked }))}
              className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
            />
            <label htmlFor="req-approval" className="text-slate-300 text-xs cursor-pointer select-none">
              Require Admin Approval for public visitor uploads
            </label>
          </div>

          <div className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-850">
            <input
              type="checkbox"
              id="watermark-enabled"
              checked={settingsForm.watermarkEnabled !== false}
              onChange={(e) => setSettingsForm(prev => ({ ...prev, watermarkEnabled: e.target.checked }))}
              className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
            />
            <label htmlFor="watermark-enabled" className="text-slate-300 text-xs cursor-pointer select-none">
              Enable Automatic Watermark Overlay on uploads
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-400 text-xs">Watermark Text</label>
              <input
                type="text"
                value={settingsForm.watermarkText || ''}
                onChange={(e) => setSettingsForm(prev => ({ ...prev, watermarkText: e.target.value }))}
                placeholder="e.g. TonyGists Official"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-400 text-xs">Max File Size (MB)</label>
              <input
                type="number"
                value={settingsForm.maxFileSizeMb || 15}
                onChange={(e) => setSettingsForm(prev => ({ ...prev, maxFileSizeMb: parseInt(e.target.value) || 15 }))}
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSavingSettings}
              className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all cursor-pointer"
            >
              {isSavingSettings ? 'Saving...' : 'Save Gallery Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
