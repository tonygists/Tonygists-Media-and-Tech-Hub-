import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Images,
  Loader2,
  Maximize2,
  RefreshCw,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { GalleryImage, GalleryUploadSettings } from '../../types';
import {
  fetchPublicGalleryShowcase,
  safeFormatDate,
  subscribeToGalleryUpdated,
} from '../../lib/db';
import {
  DEFAULT_GALLERY_SETTINGS,
  PublicGalleryAlbum,
  PublicGalleryShowcasePayload,
} from '../../lib/galleryHelpers';
import { getSafeGalleryImageUrl, handleImageErrorFallback } from '../../lib/imageFallback';

interface GalleryShowcaseSectionProps {
  isDarkMode: boolean;
  onViewAllGallery: () => void;
  onOpenAlbum?: (slugOrId: string) => void;
}

export const GalleryShowcaseSection: React.FC<GalleryShowcaseSectionProps> = ({
  isDarkMode,
  onViewAllGallery,
  onOpenAlbum,
}) => {
  const [albums, setAlbums] = useState<PublicGalleryAlbum[]>([]);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [categories, setCategories] = useState<string[]>(['All']);
  const [settings, setSettings] = useState<GalleryUploadSettings>(DEFAULT_GALLERY_SETTINGS);
  const [totalImagesCount, setTotalImagesCount] = useState(0);
  const [hasMoreImages, setHasMoreImages] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [failedImageKeys, setFailedImageKeys] = useState<Record<string, boolean>>({});

  // Lightbox state
  const [lightboxImages, setLightboxImages] = useState<GalleryImage[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  // Album detail modal state
  const [activeAlbumModal, setActiveAlbumModal] = useState<PublicGalleryAlbum | null>(null);
  const [albumModalImages, setAlbumModalImages] = useState<GalleryImage[]>([]);
  const [isAlbumModalLoading, setIsAlbumModalLoading] = useState(false);

  // Touch swipe tracking
  const touchStartXRef = useRef<number>(0);
  const touchEndXRef = useRef<number>(0);

  const albumTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const album of albums) {
      map.set(album.id, album.title);
    }
    return map;
  }, [albums]);

  const loadShowcase = useCallback(
    async (categoryToLoad: string, bypassCache = false) => {
      setFetchError(null);
      setIsLoading(true);
      try {
        const payload: PublicGalleryShowcasePayload = await fetchPublicGalleryShowcase({
          category: categoryToLoad,
          offset: 0,
          mode: 'homepage',
          bypassCache,
        });
        setAlbums(payload.albums);
        setImages(payload.images);
        setCategories(payload.categories.length > 0 ? payload.categories : ['All']);
        setSettings(payload.settings);
        setTotalImagesCount(payload.totalImagesCount);
        setHasMoreImages(payload.hasMoreImages);
      } catch (err) {
        console.error('Error loading homepage gallery showcase:', err);
        setFetchError('Unable to load gallery moments right now.');
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadShowcase(selectedCategory);
  }, [selectedCategory, loadShowcase]);

  useEffect(() => {
    const unsub = subscribeToGalleryUpdated(() => {
      loadShowcase(selectedCategory, true);
    });
    return unsub;
  }, [selectedCategory, loadShowcase]);

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMoreImages) return;
    setIsLoadingMore(true);
    try {
      const payload = await fetchPublicGalleryShowcase({
        category: selectedCategory,
        limit: settings.homepageMaxPictures || 8,
        offset: images.length,
        mode: 'homepage',
        bypassCache: true,
      });
      setImages((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const nextItems = payload.images.filter((img) => !existingIds.has(img.id));
        return [...prev, ...nextItems];
      });
      setTotalImagesCount(payload.totalImagesCount);
      setHasMoreImages(payload.hasMoreImages);
    } catch (err) {
      console.error('Failed to load more gallery pictures:', err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleOpenAlbumModal = async (album: PublicGalleryAlbum) => {
    setActiveAlbumModal(album);
    setAlbumModalImages([]);
    setIsAlbumModalLoading(true);
    try {
      const payload = await fetchPublicGalleryShowcase({
        sectionId: album.id,
        mode: 'all',
        bypassCache: true,
      });
      setAlbumModalImages(payload.images);
    } catch (err) {
      console.error('Failed to load album images:', err);
    } finally {
      setIsAlbumModalLoading(false);
    }
  };

  const openLightbox = (sourceList: GalleryImage[], index: number) => {
    setLightboxImages(sourceList);
    setLightboxIndex(index);
    setIsZoomed(false);
  };

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    setIsZoomed(false);
  }, []);

  const nextLightboxImage = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || lightboxImages.length === 0) return prev;
      return (prev + 1) % lightboxImages.length;
    });
    setIsZoomed(false);
  }, [lightboxImages.length]);

  const prevLightboxImage = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || lightboxImages.length === 0) return prev;
      return (prev - 1 + lightboxImages.length) % lightboxImages.length;
    });
    setIsZoomed(false);
  }, [lightboxImages.length]);

  useEffect(() => {
    if (lightboxIndex === null && !activeAlbumModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (e.key === 'ArrowRight') nextLightboxImage();
        if (e.key === 'ArrowLeft') prevLightboxImage();
        if (e.key === 'Escape') closeLightbox();
      } else if (activeAlbumModal && e.key === 'Escape') {
        setActiveAlbumModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, activeAlbumModal, nextLightboxImage, prevLightboxImage, closeLightbox]);

  const markImageFailed = (key: string, e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    handleImageErrorFallback(e);
    setFailedImageKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const renderFallbackFrame = (label?: string) => (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-950 text-slate-400 dark:text-slate-600 p-4 text-center">
      <Camera className="w-7 h-7 mb-1.5 opacity-60" />
      {label && <span className="text-[11px] font-mono line-clamp-1 max-w-full">{label}</span>}
    </div>
  );

  const currentLightboxImage =
    lightboxIndex !== null && lightboxImages[lightboxIndex] ? lightboxImages[lightboxIndex] : null;

  return (
    <section
      id="gallery-moments"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left"
      aria-labelledby="gallery-moments-heading"
    >
      <div className="space-y-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF] flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" />
              <span>Community Media Hub</span>
            </p>
            <h2
              id="gallery-moments-heading"
              className="font-display font-extrabold text-3xl sm:text-4xl text-[#10152B] dark:text-white tracking-tight"
            >
              GALLERY PICTURES &amp; MOMENTS
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Explore memorable moments, events, activities, achievements and experiences from the Tongists community.
            </p>
          </div>

          <a
            href="/gallery-pictures"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                onViewAllGallery();
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#10152B] hover:bg-[#315BFF] dark:bg-[#315BFF] dark:hover:bg-blue-500 text-white font-display font-bold text-xs tracking-wider shadow-sm transition-colors shrink-0 w-fit"
          >
            <span>VIEW ALL GALLERY</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>

        {/* Category Filter Tabs */}
        {categories.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-display font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#315BFF] text-white shadow-sm'
                    : isDarkMode
                      ? 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:text-[#10152B]'
                }`}
              >
                {cat === 'All' ? 'All Moments' : cat}
              </button>
            ))}
          </div>
        )}

        {/* Loading State */}
        {isLoading ? (
          <div className="space-y-8" aria-busy="true" aria-label="Loading gallery showcase">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-4 space-y-3 animate-pulse"
                >
                  <div className="aspect-[16/10] rounded-xl bg-slate-200 dark:bg-slate-800" />
                  <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((tile) => (
                <div
                  key={tile}
                  className="aspect-[4/3] rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : fetchError ? (
          <div className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadShowcase(selectedCategory, true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#315BFF] hover:bg-blue-700 text-white text-xs font-display font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : albums.length === 0 && images.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#10152B] border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-900 text-slate-400 flex items-center justify-center mx-auto">
              <Images className="w-6 h-6" />
            </div>
            <h3 className="font-display font-bold text-lg text-[#10152B] dark:text-white">
              No published gallery moments yet
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Published albums and approved community photographs will appear here automatically once an administrator publishes them.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Featured / Published Albums Strip */}
            {albums.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-[#10152B] dark:text-white flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#315BFF] dark:text-[#7FA0FF]" />
                    <span>Featured Albums</span>
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {albums.length} {albums.length === 1 ? 'Album' : 'Albums'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {albums.map((album) => {
                    const coverUrl = getSafeGalleryImageUrl(album.resolvedCoverImage || album.coverImage);
                    const coverKey = `album-${album.id}`;
                    const showFallback = !coverUrl || failedImageKeys[coverKey];

                    return (
                      <article
                        key={album.id}
                        className="group rounded-2xl overflow-hidden bg-white dark:bg-[#10152B] border border-slate-200/90 dark:border-slate-800 hover:border-[#315BFF]/60 shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => handleOpenAlbumModal(album)}
                            className="block w-full aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-950 relative text-left cursor-pointer"
                          >
                            {showFallback ? (
                              renderFallbackFrame(album.title)
                            ) : (
                              <img
                                src={coverUrl}
                                alt={album.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => markImageFailed(coverKey, e)}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            )}
                          </button>

                          <div className="p-5 space-y-2">
                            <p className="text-[11px] font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold flex items-center gap-1.5 flex-wrap">
                              {album.featured && (
                                <>
                                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                    <Sparkles className="w-3 h-3" />
                                    Featured
                                  </span>
                                  <span>&middot;</span>
                                </>
                              )}
                              <span>{album.category || 'Community'}</span>
                              <span>&middot;</span>
                              <span>
                                {album.imageCount} {album.imageCount === 1 ? 'Picture' : 'Pictures'}
                              </span>
                            </p>

                            <h4 className="font-display font-bold text-lg text-[#10152B] dark:text-white group-hover:text-[#315BFF] dark:group-hover:text-[#7FA0FF] transition-colors">
                              <button
                                type="button"
                                onClick={() => handleOpenAlbumModal(album)}
                                className="text-left cursor-pointer"
                              >
                                {album.title}
                              </button>
                            </h4>

                            {album.description && (
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                                {album.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleOpenAlbumModal(album)}
                            className="inline-flex items-center gap-1.5 font-display font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:underline cursor-pointer"
                          >
                            <span>View Album</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          {onOpenAlbum && (
                            <button
                              type="button"
                              onClick={() => onOpenAlbum(album.slug || album.id)}
                              className="text-slate-500 dark:text-slate-400 hover:text-[#10152B] dark:hover:text-white font-mono text-[11px] cursor-pointer"
                            >
                              Full Page
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Photo Gallery Grid */}
            {images.length > 0 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-[#10152B] dark:text-white flex items-center gap-2">
                    <Images className="w-4 h-4 text-rose-500" />
                    <span>Captured Moments</span>
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Showing {images.length} of {totalImagesCount}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                  {images.map((img, idx) => {
                    const imgUrl = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                    const imgKey = `tile-${img.id}`;
                    const isBroken = !imgUrl || failedImageKeys[imgKey];
                    const albumTitle = albumTitleMap.get(img.sectionId);

                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => openLightbox(images, idx)}
                        className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-[#315BFF]/70 shadow-xs hover:shadow-lg transition-all duration-300 text-left cursor-pointer"
                      >
                        {isBroken ? (
                          renderFallbackFrame(img.caption || albumTitle || 'Photo')
                        ) : (
                          <img
                            src={imgUrl}
                            alt={img.altText || img.caption || albumTitle || 'Tongists community moment'}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => markImageFailed(imgKey, e)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        )}

                        {/* Hover Overlay Scrim */}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 p-3.5 flex flex-col justify-between text-white">
                          <div className="flex justify-end">
                            <span className="p-1.5 rounded-lg bg-black/55 backdrop-blur-xs border border-white/15">
                              <Maximize2 className="w-3.5 h-3.5" />
                            </span>
                          </div>
                          <div className="space-y-0.5">
                            {albumTitle && (
                              <p className="text-[10px] font-mono uppercase tracking-wider text-blue-300 truncate">
                                {albumTitle}
                              </p>
                            )}
                            <p className="text-xs font-display font-bold line-clamp-2 leading-snug">
                              {img.caption || img.altText || 'View moment'}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Pagination & Secondary View All */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {hasMoreImages && (
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] text-xs font-display font-bold text-[#10152B] dark:text-white transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading More...</span>
                        </>
                      ) : (
                        <span>Load More Moments</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Album Detail Modal */}
      {activeAlbumModal && (
        <div
          className="fixed inset-0 z-[180] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveAlbumModal(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 p-5 sm:p-6 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                  {activeAlbumModal.category || 'Community'} &middot; {safeFormatDate(activeAlbumModal.createdAt)}
                </p>
                <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#10152B] dark:text-white">
                  {activeAlbumModal.title}
                </h3>
                {activeAlbumModal.description && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                    {activeAlbumModal.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveAlbumModal(null)}
                aria-label="Close album viewer"
                className="p-2 rounded-xl text-slate-500 hover:text-[#10152B] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {isAlbumModalLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="aspect-[4/3] rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
              ) : albumModalImages.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-2xl space-y-2">
                  <Images className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    No published pictures in this album yet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {albumModalImages.map((img, idx) => {
                    const url = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                    const modalKey = `modal-${img.id}`;
                    const broken = !url || failedImageKeys[modalKey];
                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => openLightbox(albumModalImages, idx)}
                        className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] transition-all cursor-pointer text-left"
                      >
                        {broken ? (
                          renderFallbackFrame(img.caption || activeAlbumModal.title)
                        ) : (
                          <img
                            src={url}
                            alt={img.altText || img.caption || activeAlbumModal.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => markImageFailed(modalKey, e)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        {img.caption && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-white text-xs font-medium line-clamp-1">
                            {img.caption}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {albumModalImages.length} {albumModalImages.length === 1 ? 'Picture' : 'Pictures'}
                </span>
                <div className="flex items-center gap-2">
                  {onOpenAlbum && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeAlbumModal.slug || activeAlbumModal.id;
                        setActiveAlbumModal(null);
                        onOpenAlbum(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#315BFF] hover:bg-blue-700 text-white text-xs font-display font-bold cursor-pointer"
                    >
                      <span>Open Album Page</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Lightbox Viewer */}
      {lightboxIndex !== null && currentLightboxImage && (
        <div
          className="fixed inset-0 bg-black/95 backdrop-blur-sm z-[220] flex flex-col justify-between p-4"
          onClick={closeLightbox}
        >
          <div
            className="flex items-center justify-between text-white py-2 px-3 sm:px-6"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono text-xs font-bold">
              {lightboxIndex + 1} / {lightboxImages.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsZoomed((z) => !z)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition-colors cursor-pointer"
                title="Toggle zoom"
                aria-label="Toggle zoom"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 hover:text-white transition-colors cursor-pointer"
                title="Close viewer"
                aria-label="Close viewer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 flex items-center justify-center relative overflow-hidden px-4"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0].clientX;
            }}
            onTouchMove={(e) => {
              touchEndXRef.current = e.touches[0].clientX;
            }}
            onTouchEnd={() => {
              const diff = touchStartXRef.current - touchEndXRef.current;
              if (Math.abs(diff) > 50) {
                if (diff > 0) nextLightboxImage();
                else prevLightboxImage();
              }
            }}
          >
            {lightboxImages.length > 1 && (
              <button
                type="button"
                onClick={prevLightboxImage}
                aria-label="Previous image"
                className="absolute left-2 sm:left-5 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {failedImageKeys[`lb-${currentLightboxImage.id}`] ? (
              <div className="w-80 h-60 rounded-2xl overflow-hidden border border-white/10">
                {renderFallbackFrame(currentLightboxImage.caption || 'Image unavailable')}
              </div>
            ) : (
              <img
                src={getSafeGalleryImageUrl(currentLightboxImage.imageUrl)}
                alt={currentLightboxImage.altText || currentLightboxImage.caption || 'Gallery image preview'}
                referrerPolicy="no-referrer"
                onError={(e) => markImageFailed(`lb-${currentLightboxImage.id}`, e)}
                onClick={() => setIsZoomed((z) => !z)}
                className={`max-w-full max-h-[75vh] object-contain transition-transform duration-300 select-none ${
                  isZoomed ? 'scale-125 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
                }`}
              />
            )}

            {lightboxImages.length > 1 && (
              <button
                type="button"
                onClick={nextLightboxImage}
                aria-label="Next image"
                className="absolute right-2 sm:right-5 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          <div
            className="text-white max-w-3xl mx-auto py-4 px-5 space-y-1 text-center bg-black/50 rounded-2xl border border-white/10 w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {albumTitleMap.get(currentLightboxImage.sectionId) && (
              <p className="font-mono text-[11px] uppercase tracking-wider text-blue-300 font-semibold">
                {albumTitleMap.get(currentLightboxImage.sectionId)}
              </p>
            )}
            {currentLightboxImage.caption && (
              <p className="text-sm font-medium leading-relaxed">{currentLightboxImage.caption}</p>
            )}
            {currentLightboxImage.description && (
              <p className="text-xs text-slate-300">{currentLightboxImage.description}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
