import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  ImageIcon,
  Images,
  LayoutGrid,
  Plus,
  Save,
  Settings,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { GalleryImage, GallerySection, GalleryUploadSettings } from '../../../types';
import {
  DEFAULT_GALLERY_SETTINGS,
  buildPublicGalleryShowcasePayload,
  normalizeGallerySettings,
  sortGalleryImages,
  sortGallerySections,
} from '../../../lib/galleryHelpers';
import { getSafeGalleryImageUrl, handleImageErrorFallback } from '../../../lib/imageFallback';

interface GalleryPicturesAdminSectionProps {
  gallerySections: GallerySection[];
  galleryImages: GalleryImage[];
  galleryUploadSettings: GalleryUploadSettings | null;
  onOpenCreateSection: () => void;
  onOpenEditSection: (section: GallerySection) => void;
  onDeleteSection: (id: string) => void;
  onUpdateSection: (id: string, updates: Partial<GallerySection>) => Promise<void>;
  onApproveImage: (id: string) => void;
  onRejectImage: (id: string) => void;
  onDeleteImage: (id: string) => void;
  onUpdateImage: (id: string, updates: Partial<GalleryImage>) => Promise<void>;
  onSaveUploadSettings: (settings: Partial<GalleryUploadSettings>) => Promise<void>;
}

export const GalleryPicturesAdminSection: React.FC<GalleryPicturesAdminSectionProps> = ({
  gallerySections,
  galleryImages,
  galleryUploadSettings,
  onOpenCreateSection,
  onOpenEditSection,
  onDeleteSection,
  onUpdateSection,
  onApproveImage,
  onRejectImage,
  onDeleteImage,
  onUpdateImage,
  onSaveUploadSettings,
}) => {
  const [activeTab, setActiveTab] = useState<
    'sections' | 'pictures' | 'pending' | 'settings' | 'preview'
  >('sections');
  const [settingsForm, setSettingsForm] = useState<GalleryUploadSettings>(() =>
    normalizeGallerySettings(galleryUploadSettings || DEFAULT_GALLERY_SETTINGS)
  );
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedKeys, setFailedKeys] = useState<Record<string, boolean>>({});

  // Picture management filters & inline edit
  const [pictureAlbumFilter, setPictureAlbumFilter] = useState<string>('all');
  const [pictureStatusFilter, setPictureStatusFilter] = useState<string>('all');
  const [pictureFeaturedOnly, setPictureFeaturedOnly] = useState<boolean>(false);
  const [editingPictureId, setEditingPictureId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState<string>('');
  const [editingOrder, setEditingOrder] = useState<number>(10);

  React.useEffect(() => {
    if (galleryUploadSettings) {
      setSettingsForm(normalizeGallerySettings(galleryUploadSettings));
    }
  }, [galleryUploadSettings]);

  const sortedSections = useMemo(() => sortGallerySections(gallerySections), [gallerySections]);
  const sectionMap = useMemo(() => {
    const map = new Map<string, GallerySection>();
    for (const s of gallerySections) map.set(s.id, s);
    return map;
  }, [gallerySections]);

  const pendingImages = useMemo(
    () => galleryImages.filter((img) => img.status === 'pending'),
    [galleryImages]
  );

  const filteredPictures = useMemo(() => {
    const base = sortGalleryImages(galleryImages, true);
    return base.filter((img) => {
      if (pictureAlbumFilter !== 'all' && img.sectionId !== pictureAlbumFilter) return false;
      if (pictureStatusFilter !== 'all' && img.status !== pictureStatusFilter) return false;
      if (pictureFeaturedOnly && !img.featured) return false;
      return true;
    });
  }, [galleryImages, pictureAlbumFilter, pictureStatusFilter, pictureFeaturedOnly]);

  const publicPreviewPayload = useMemo(
    () =>
      buildPublicGalleryShowcasePayload({
        sections: gallerySections,
        images: galleryImages,
        settings: settingsForm,
        homepageMode: true,
      }),
    [gallerySections, galleryImages, settingsForm]
  );

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    try {
      setIsSavingSettings(true);
      await onSaveUploadSettings(settingsForm);
      setSettingsFeedback({
        type: 'success',
        message: 'Gallery showcase & upload settings saved successfully.',
      });
    } catch (err: any) {
      setSettingsFeedback({
        type: 'error',
        message: 'Error saving settings: ' + (err?.message || err),
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const runSectionAction = async (secId: string, updates: Partial<GallerySection>) => {
    setBusyId(secId);
    try {
      await onUpdateSection(secId, updates);
    } catch (err: any) {
      console.error('Section update failed:', err);
    } finally {
      setBusyId(null);
    }
  };

  const runImageAction = async (imgId: string, updates: Partial<GalleryImage>) => {
    setBusyId(imgId);
    try {
      await onUpdateImage(imgId, updates);
    } catch (err: any) {
      console.error('Image update failed:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleShiftSectionOrder = async (index: number, delta: -1 | 1) => {
    const current = sortedSections[index];
    const neighbor = sortedSections[index + delta];
    if (!current || !neighbor) return;

    const currentOrder = current.featuredOrder ?? current.displayOrder ?? index * 10;
    const neighborOrder = neighbor.featuredOrder ?? neighbor.displayOrder ?? (index + delta) * 10;
    const swappedCurrent = currentOrder === neighborOrder ? neighborOrder + delta : neighborOrder;

    setBusyId(current.id);
    try {
      await Promise.all([
        onUpdateSection(current.id, {
          featuredOrder: swappedCurrent,
          displayOrder: swappedCurrent,
        }),
        onUpdateSection(neighbor.id, {
          featuredOrder: currentOrder,
          displayOrder: currentOrder,
        }),
      ]);
    } finally {
      setBusyId(null);
    }
  };

  const markFailed = (key: string, e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    handleImageErrorFallback(e);
    setFailedKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-rose-500" />
            <span>Gallery Pictures &amp; Media Hub</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Manage albums, publish/unpublish states, featured homepage curation, display order, and live public preview.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex flex-wrap bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'sections'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Albums ({gallerySections.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pictures')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pictures'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Pictures ({galleryImages.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Pending ({pendingImages.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Showcase Settings
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                activeTab === 'preview'
                  ? 'bg-[#315BFF] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Public Preview</span>
            </button>
          </div>

          {activeTab === 'sections' && (
            <button
              type="button"
              onClick={onOpenCreateSection}
              className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Album</span>
            </button>
          )}
        </div>
      </div>

      {/* ==================== TAB 1: ALBUMS ==================== */}
      {activeTab === 'sections' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedSections.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-slate-950/50 border border-slate-800 rounded-2xl">
              <p className="text-slate-400 text-xs">
                No gallery album sections found. Create one to start organizing uploaded pictures.
              </p>
            </div>
          ) : (
            sortedSections.map((sec, idx) => {
              const secImgs = galleryImages.filter((img) => img.sectionId === sec.id);
              const coverUrl = getSafeGalleryImageUrl(
                sec.coverImage || secImgs[0]?.thumbnailUrl || secImgs[0]?.imageUrl
              );
              const coverFailed = !coverUrl || failedKeys[`adm-sec-${sec.id}`];
              const isPublished = sec.status === 'published';
              const isBusy = busyId === sec.id;

              return (
                <div
                  key={sec.id}
                  className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-700 transition-all"
                >
                  <div className="space-y-3">
                    <div className="w-full h-36 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden relative">
                      {coverFailed ? (
                        <div className="w-full h-full flex items-center justify-center text-slate-600">
                          <Camera className="w-8 h-8" />
                        </div>
                      ) : (
                        <img
                          src={coverUrl}
                          alt={sec.title}
                          onError={(e) => markFailed(`adm-sec-${sec.id}`, e)}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                            isPublished
                              ? 'bg-emerald-600/90 text-white'
                              : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                        {sec.featured && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-600/90 text-white inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Featured
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md">
                        {sec.category || 'Events'} &middot; Order #
                        {sec.featured ? sec.featuredOrder ?? sec.displayOrder : sec.displayOrder}
                      </span>

                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          disabled={isBusy || idx === 0}
                          onClick={() => handleShiftSectionOrder(idx, -1)}
                          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded disabled:opacity-30 cursor-pointer"
                          title="Move earlier"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || idx === sortedSections.length - 1}
                          onClick={() => handleShiftSectionOrder(idx, 1)}
                          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded disabled:opacity-30 cursor-pointer"
                          title="Move later"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditSection(sec)}
                          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                          title="Edit Album Section"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSection(sec.id)}
                          className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                          title="Delete Album Section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-white font-bold text-sm font-display">{sec.title}</h4>
                      {sec.description && (
                        <p className="text-slate-400 text-xs mt-1 line-clamp-2">
                          {sec.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-900">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runSectionAction(sec.id, {
                            status: isPublished ? 'draft' : 'published',
                          })
                        }
                        className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                          isPublished
                            ? 'bg-slate-800 hover:bg-amber-600/30 text-slate-200 border border-slate-700'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {isPublished ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runSectionAction(sec.id, {
                            featured: !sec.featured,
                          })
                        }
                        className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                          sec.featured
                            ? 'bg-blue-600/20 border border-blue-500/40 text-blue-300 hover:bg-blue-600/30'
                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-blue-500/40'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{sec.featured ? 'Featured' : 'Feature'}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{secImgs.length} Pictures</span>
                      <span className="font-mono text-[10px] text-slate-500">/{sec.slug}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ==================== TAB 2: ALL PICTURES ==================== */}
      {activeTab === 'pictures' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 p-3.5 rounded-2xl border border-slate-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={pictureAlbumFilter}
                onChange={(e) => setPictureAlbumFilter(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#315BFF]"
              >
                <option value="all">All Albums ({gallerySections.length})</option>
                {sortedSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.status})
                  </option>
                ))}
              </select>

              <select
                value={pictureStatusFilter}
                onChange={(e) => setPictureStatusFilter(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#315BFF]"
              >
                <option value="all">All Moderation Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>

              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pictureFeaturedOnly}
                  onChange={(e) => setPictureFeaturedOnly(e.target.checked)}
                  className="accent-blue-500"
                />
                <span>Featured Only</span>
              </label>
            </div>

            <span className="text-xs font-mono text-slate-400">
              Showing {filteredPictures.length} of {galleryImages.length} pictures
            </span>
          </div>

          {filteredPictures.length === 0 ? (
            <div className="p-10 text-center bg-slate-950/60 border border-slate-800 rounded-2xl">
              <p className="text-slate-400 text-xs">No pictures match the selected filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredPictures.map((img) => {
                const parentAlbum = sectionMap.get(img.sectionId);
                const isPublished = img.status === 'approved' && img.published !== false;
                const isBusy = busyId === img.id;
                const isEditing = editingPictureId === img.id;
                const thumbUrl = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                const broken = !thumbUrl || failedKeys[`adm-pic-${img.id}`];

                return (
                  <div
                    key={img.id}
                    className="p-3.5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="relative h-36 rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
                        {broken ? (
                          <div className="w-full h-full flex items-center justify-center text-slate-600">
                            <Camera className="w-7 h-7" />
                          </div>
                        ) : (
                          <img
                            src={thumbUrl}
                            alt={img.caption || img.originalFilename || 'Gallery image'}
                            onError={(e) => markFailed(`adm-pic-${img.id}`, e)}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                              isPublished
                                ? 'bg-emerald-600/90 text-white'
                                : img.status === 'pending'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {isPublished
                              ? 'Live'
                              : img.status === 'approved'
                                ? 'Unpublished'
                                : img.status}
                          </span>
                          {img.featured && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-600/90 text-white">
                              Featured
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteImage(img.id)}
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                          title="Delete Picture"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 bg-slate-900 p-2.5 rounded-xl border border-slate-700">
                          <input
                            type="text"
                            value={editingCaption}
                            onChange={(e) => setEditingCaption(e.target.value)}
                            placeholder="Picture caption"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] font-mono text-slate-400">
                              Order:
                              <input
                                type="number"
                                value={editingOrder}
                                onChange={(e) => setEditingOrder(Number(e.target.value) || 0)}
                                className="ml-1.5 w-16 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                              />
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await runImageAction(img.id, {
                                    caption: editingCaption,
                                    displayOrder: editingOrder,
                                  });
                                  setEditingPictureId(null);
                                }}
                                className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                                title="Save"
                              >
                                <Save className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPictureId(null)}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-white text-xs font-semibold line-clamp-1">
                              {img.caption || img.originalFilename || 'Untitled Picture'}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPictureId(img.id);
                                setEditingCaption(img.caption || '');
                                setEditingOrder(img.displayOrder ?? 10);
                              }}
                              className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
                              title="Edit caption & order"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono truncate">
                            {parentAlbum ? parentAlbum.title : img.sectionId} &middot; Order #
                            {img.displayOrder}
                          </p>
                          {parentAlbum?.status === 'draft' && (
                            <p className="text-[10px] text-amber-400 font-mono mt-0.5">
                              Parent album is Draft (hidden publicly)
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-900">
                      {img.status !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => onApproveImage(img.id)}
                          className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            runImageAction(img.id, {
                              published: img.published === false,
                            })
                          }
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            img.published === false
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-slate-800 hover:bg-amber-600/30 text-slate-200 border border-slate-700'
                          }`}
                        >
                          {img.published === false ? 'Publish' : 'Unpublish'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runImageAction(img.id, {
                            featured: !img.featured,
                          })
                        }
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                          img.featured
                            ? 'bg-blue-600/20 border border-blue-500/40 text-blue-300'
                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-blue-500/40'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{img.featured ? 'Featured' : 'Feature'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: PENDING MODERATION ==================== */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          {pendingImages.length === 0 ? (
            <div className="p-8 text-center bg-slate-950/50 border border-slate-800 rounded-2xl">
              <p className="text-slate-400 text-xs">No pending photos requiring moderation.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {pendingImages.map((img) => {
                const thumbUrl = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                return (
                  <div
                    key={img.id}
                    className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5 flex flex-col justify-between"
                  >
                    <img
                      src={thumbUrl}
                      alt={img.caption || 'Pending Image'}
                      onError={(e) => handleImageErrorFallback(e)}
                      className="w-full h-32 object-cover rounded-lg border border-slate-800"
                    />
                    <div>
                      <p className="text-white text-xs font-semibold truncate">
                        {img.caption || img.originalFilename || 'Untitled'}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        By: {img.uploadedBy || (img as any).uploaderName || 'Contributor'}
                      </p>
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: SHOWCASE & UPLOAD SETTINGS ==================== */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSettingsSubmit}
          className="max-w-2xl bg-slate-950 p-6 rounded-2xl border border-slate-800 space-y-5"
        >
          <div>
            <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
              <Settings className="w-4 h-4 text-rose-500" />
              <span>Homepage Showcase &amp; Community Upload Controls</span>
            </h4>
            <p className="text-slate-400 text-xs mt-1">
              Control how many albums and pictures appear in the public homepage showcase, featured filters, and public upload permissions.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs text-slate-300 font-semibold">
                Max Homepage Albums (1–24)
              </span>
              <input
                type="number"
                min={1}
                max={24}
                value={settingsForm.homepageMaxAlbums ?? 6}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    homepageMaxAlbums: Number(e.target.value) || 6,
                  }))
                }
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs text-slate-300 font-semibold">
                Max Homepage Pictures Per Page (1–48)
              </span>
              <input
                type="number"
                min={1}
                max={48}
                value={settingsForm.homepageMaxPictures ?? 8}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    homepageMaxPictures: Number(e.target.value) || 8,
                  }))
                }
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
              />
            </label>
          </div>

          <div className="space-y-3">
            <label className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.showOnlyFeaturedAlbumsOnHomepage === true}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    showOnlyFeaturedAlbumsOnHomepage: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
              <span className="text-slate-300 text-xs">
                Show only albums marked as Featured on the homepage
              </span>
            </label>

            <label className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.showOnlyFeaturedPicturesOnHomepage === true}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    showOnlyFeaturedPicturesOnHomepage: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
              <span className="text-slate-300 text-xs">
                Show only pictures marked as Featured on the homepage
              </span>
            </label>

            <label className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.userUploadsEnabled === true}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    userUploadsEnabled: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-rose-600 cursor-pointer"
              />
              <span className="text-slate-300 text-xs">
                Allow community members to upload pictures
              </span>
            </label>

            <label className="flex items-center space-x-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.moderationRequired !== false}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    moderationRequired: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-rose-600 cursor-pointer"
              />
              <span className="text-slate-300 text-xs">
                Require admin approval before community pictures appear publicly
              </span>
            </label>
          </div>

          {settingsFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border ${
                settingsFeedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {settingsFeedback.message}
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={isSavingSettings}
              className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all cursor-pointer"
            >
              {isSavingSettings ? 'Saving...' : 'Save Showcase & Upload Settings'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== TAB 5: PUBLIC HOMEPAGE PREVIEW ==================== */}
      {activeTab === 'preview' && (
        <div className="space-y-6 bg-slate-950 p-6 rounded-2xl border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-[#315BFF]" />
                <span>Live Public Homepage Preview</span>
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Exact albums and pictures currently visible to public visitors under active publish, moderation, and featured filters.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                Visible Albums: {publicPreviewPayload.albums.length} /{' '}
                {publicPreviewPayload.allPublishedAlbumsCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-500/20">
                Visible Homepage Photos: {publicPreviewPayload.images.length} /{' '}
                {publicPreviewPayload.totalImagesCount}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
                Hidden / Draft / Pending Photos:{' '}
                {Math.max(0, galleryImages.length - publicPreviewPayload.totalImagesCount)}
              </span>
            </div>
          </div>

          {publicPreviewPayload.albums.length === 0 && publicPreviewPayload.images.length === 0 ? (
            <div className="p-10 text-center border border-dashed border-slate-800 rounded-2xl space-y-2">
              <Images className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-slate-300 text-xs font-semibold">
                Nothing is currently visible on the public homepage showcase.
              </p>
              <p className="text-slate-500 text-xs">
                Publish at least one album and approve/publish pictures (or adjust Featured-only settings) to populate the public showcase.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {publicPreviewPayload.albums.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                    Albums Visible on Homepage ({publicPreviewPayload.albums.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {publicPreviewPayload.albums.map((album) => {
                      const cover = getSafeGalleryImageUrl(
                        album.resolvedCoverImage || album.coverImage
                      );
                      return (
                        <div
                          key={album.id}
                          className="rounded-xl overflow-hidden bg-slate-900 border border-slate-800"
                        >
                          <div className="aspect-[16/9] bg-slate-950">
                            {cover ? (
                              <img
                                src={cover}
                                alt={album.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-700">
                                <Camera className="w-6 h-6" />
                              </div>
                            )}
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="text-xs font-bold text-white truncate">{album.title}</p>
                            <p className="text-[10px] font-mono text-slate-400">
                              {album.featured ? 'Featured · ' : ''}
                              {album.category || 'Events'} · {album.imageCount} Pictures
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {publicPreviewPayload.images.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                    First Page Pictures Visible on Homepage ({publicPreviewPayload.images.length})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                    {publicPreviewPayload.images.map((img) => {
                      const src = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                      return (
                        <div
                          key={img.id}
                          className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 border border-slate-800 relative"
                        >
                          <img
                            src={src}
                            alt={img.caption || 'Preview'}
                            className="w-full h-full object-cover"
                          />
                          {img.caption && (
                            <div className="absolute inset-x-0 bottom-0 bg-black/75 p-1.5 text-[10px] text-white truncate">
                              {img.caption}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
