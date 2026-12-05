import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderOpen,
  Image as ImageIcon,
  Images,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
} from 'lucide-react';
import { GalleryImage, GallerySection, GalleryUploadSettings } from '../../types';
import {
  createGalleryImage,
  fetchAdminApi,
  fetchGalleryImages,
  fetchGallerySections,
  fetchGalleryUploadSettings,
  safeFormatDate,
  subscribeToGalleryUpdated,
} from '../../lib/db';
import {
  DEFAULT_GALLERY_SETTINGS,
  isGalleryImagePublic,
  isGallerySectionPublic,
  sortGalleryImages,
  sortGallerySections,
} from '../../lib/galleryHelpers';
import { getSafeGalleryImageUrl, handleImageErrorFallback } from '../../lib/imageFallback';

interface GalleryPicturesViewProps {
  isDarkMode: boolean;
  selectedSectionId: string | null;
  setSelectedSectionId: (id: string | null) => void;
  user: any;
  isAdmin: boolean;
  onLogin: () => void;
}

const PICTURES_PAGE_SIZE = 24;

export const GalleryPicturesView: React.FC<GalleryPicturesViewProps> = ({
  isDarkMode,
  selectedSectionId,
  setSelectedSectionId,
  user,
  isAdmin,
}) => {
  const [sections, setSections] = useState<GallerySection[]>([]);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [settings, setSettings] = useState<GalleryUploadSettings>(DEFAULT_GALLERY_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isImagesLoading, setIsImagesLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMorePictures, setHasMorePictures] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [failedImageKeys, setFailedImageKeys] = useState<Record<string, boolean>>({});

  const [browseMode, setBrowseMode] = useState<'albums' | 'pictures'>('albums');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Lightbox State
  const [lightboxList, setLightboxList] = useState<GalleryImage[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  // User Upload State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadSectionId, setUploadSectionId] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadFiles, setUploadFiles] = useState<{ file: File; preview: string }[]>([]);
  const [uploadingProgress, setUploadingProgress] = useState<{
    active: boolean;
    current: number;
    total: number;
  }>({
    active: false,
    current: 0,
    total: 0,
  });
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Slideshow Auto-play State
  const [isPlayingSlideshow, setIsPlayingSlideshow] = useState(false);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const slideshowTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const touchStartXRef = useRef<number>(0);
  const touchEndXRef = useRef<number>(0);

  const loadData = useCallback(
    async (bypassCache = false) => {
      setFetchError(null);
      setIsLoading(true);
      try {
        const [sects, imgs, setts] = await Promise.all([
          fetchGallerySections({ includeAll: isAdmin, bypassCache }),
          fetchGalleryImages(selectedSectionId || undefined, PICTURES_PAGE_SIZE, 0, {
            includeAll: isAdmin,
            bypassCache,
          }),
          fetchGalleryUploadSettings(),
        ]);

        setSections(Array.isArray(sects) ? sects : []);
        const loadedImages = Array.isArray(imgs) ? imgs : [];
        setImages(loadedImages);
        setHasMorePictures(loadedImages.length >= PICTURES_PAGE_SIZE);
        if (setts) setSettings(setts);
      } catch (err) {
        console.error('Error loading gallery data:', err);
        setFetchError('Gallery images are temporarily unavailable. Please try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [isAdmin, selectedSectionId]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const unsub = subscribeToGalleryUpdated(() => {
      loadData(true);
    });
    return unsub;
  }, [loadData]);

  // Fetch all pictures inside a selected album when an album is opened
  useEffect(() => {
    if (!selectedSectionId) return;
    const matched = sections.find(
      (s) => s.id === selectedSectionId || s.slug === selectedSectionId
    );
    const targetSectionId = matched?.id || selectedSectionId;

    setIsImagesLoading(true);
    fetchGalleryImages(targetSectionId, undefined, 0, {
      includeAll: isAdmin,
      bypassCache: true,
    })
      .then((secImages) => {
        if (Array.isArray(secImages) && secImages.length > 0) {
          setImages((prev) => {
            const incomingIds = new Set(secImages.map((img) => img.id));
            const preserved = prev.filter((img) => !incomingIds.has(img.id));
            return [...preserved, ...secImages];
          });
        }
      })
      .catch(() => {})
      .finally(() => setIsImagesLoading(false));
  }, [selectedSectionId, sections, isAdmin]);

  const handleLoadMorePictures = async () => {
    if (isLoadingMore || !hasMorePictures) return;
    setIsLoadingMore(true);
    try {
      const nextBatch = await fetchGalleryImages(undefined, PICTURES_PAGE_SIZE, images.length, {
        includeAll: isAdmin,
        bypassCache: true,
      });
      setImages((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const additions = nextBatch.filter((img) => !existingIds.has(img.id));
        return [...prev, ...additions];
      });
      setHasMorePictures(nextBatch.length >= PICTURES_PAGE_SIZE);
    } catch (err) {
      console.error('Failed to load more pictures:', err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Visibility-enforced lists
  const visibleSections = useMemo(() => {
    const base = isAdmin ? sections : sections.filter(isGallerySectionPublic);
    return sortGallerySections(base);
  }, [sections, isAdmin]);

  const publishedSectionIds = useMemo(
    () => new Set(sections.filter(isGallerySectionPublic).map((s) => s.id)),
    [sections]
  );

  const sectionTitleMap = useMemo(() => {
    const map = new Map<string, GallerySection>();
    for (const sec of visibleSections) {
      map.set(sec.id, sec);
    }
    return map;
  }, [visibleSections]);

  const visibleImages = useMemo(() => {
    const filtered = images.filter((img) =>
      isAdmin ? true : isGalleryImagePublic(img, publishedSectionIds)
    );
    return sortGalleryImages(filtered, true);
  }, [images, isAdmin, publishedSectionIds]);

  const activeSection = useMemo(() => {
    if (!selectedSectionId) return null;
    return (
      visibleSections.find((s) => s.id === selectedSectionId || s.slug === selectedSectionId) ||
      null
    );
  }, [selectedSectionId, visibleSections]);

  const activeSectionImages = useMemo(() => {
    if (!activeSection) return [];
    return visibleImages.filter((img) => img.sectionId === activeSection.id);
  }, [activeSection, visibleImages]);

  // Reset slide index if out of bounds
  useEffect(() => {
    if (currentSlideIndex >= activeSectionImages.length) {
      setCurrentSlideIndex(0);
    }
  }, [activeSectionImages.length, currentSlideIndex]);

  // Slideshow auto-play
  useEffect(() => {
    if (isPlayingSlideshow && activeSectionImages.length > 0) {
      slideshowTimerRef.current = setInterval(() => {
        setCurrentSlideIndex((prev) => (prev + 1) % activeSectionImages.length);
      }, 4000);
    } else if (slideshowTimerRef.current) {
      clearInterval(slideshowTimerRef.current);
    }
    return () => {
      if (slideshowTimerRef.current) clearInterval(slideshowTimerRef.current);
    };
  }, [isPlayingSlideshow, activeSectionImages.length]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    visibleSections.forEach((s) => {
      if (s.category && s.category.trim()) set.add(s.category.trim());
    });
    visibleImages.forEach((img) => {
      if (img.category && img.category.trim()) set.add(img.category.trim());
    });
    return ['All', ...Array.from(set)];
  }, [visibleSections, visibleImages]);

  const filteredSections = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return visibleSections.filter((sec) => {
      const matchesCategory = selectedCategory === 'All' || sec.category === selectedCategory;
      const matchesSearch =
        !query ||
        sec.title.toLowerCase().includes(query) ||
        (sec.description && sec.description.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [visibleSections, selectedCategory, searchTerm]);

  const filteredPictures = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return visibleImages.filter((img) => {
      const parentSec = sectionTitleMap.get(img.sectionId);
      const effectiveCat = img.category || parentSec?.category || '';
      const matchesCategory = selectedCategory === 'All' || effectiveCat === selectedCategory;
      const matchesSearch =
        !query ||
        (img.caption && img.caption.toLowerCase().includes(query)) ||
        (img.description && img.description.toLowerCase().includes(query)) ||
        (parentSec?.title && parentSec.title.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [visibleImages, sectionTitleMap, selectedCategory, searchTerm]);

  // Lightbox handlers
  const openLightbox = (sourceList: GalleryImage[], index: number) => {
    setLightboxList(sourceList);
    setLightboxIndex(index);
    setIsZoomed(false);
  };

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    setIsZoomed(false);
  }, []);

  const nextLightboxImage = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || lightboxList.length === 0) return prev;
      return (prev + 1) % lightboxList.length;
    });
    setIsZoomed(false);
  }, [lightboxList.length]);

  const prevLightboxImage = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || lightboxList.length === 0) return prev;
      return (prev - 1 + lightboxList.length) % lightboxList.length;
    });
    setIsZoomed(false);
  }, [lightboxList.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'ArrowRight') nextLightboxImage();
      if (e.key === 'ArrowLeft') prevLightboxImage();
      if (e.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, nextLightboxImage, prevLightboxImage, closeLightbox]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (action: 'lightbox' | 'carousel') => {
    const diff = touchStartXRef.current - touchEndXRef.current;
    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        if (action === 'lightbox') nextLightboxImage();
        else if (activeSectionImages.length > 0) {
          setCurrentSlideIndex((prev) => (prev + 1) % activeSectionImages.length);
        }
      } else {
        if (action === 'lightbox') prevLightboxImage();
        else if (activeSectionImages.length > 0) {
          setCurrentSlideIndex(
            (prev) => (prev - 1 + activeSectionImages.length) % activeSectionImages.length
          );
        }
      }
    }
  };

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

  // Image optimization & community upload handling
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];
    const validExtensions = ['jpg', 'jpeg', 'png', 'webp'];
    const loadedFiles: { file: File; preview: string }[] = [];

    for (const f of files) {
      const ext = f.name.split('.').pop()?.toLowerCase() || '';
      if (!validExtensions.includes(ext)) {
        setUploadError(
          `File type .${ext} is not allowed. Only JPG, JPEG, PNG, and WEBP images are supported.`
        );
        return;
      }
      if (f.size > 8 * 1024 * 1024) {
        setUploadError(`Image ${f.name} exceeds 8MB limit. Please choose smaller files.`);
        return;
      }
      loadedFiles.push({
        file: f,
        preview: URL.createObjectURL(f),
      });
    }

    setUploadError(null);
    setUploadFiles((prev) => [...prev, ...loadedFiles]);
  };

  const removeFileFromQueue = (index: number) => {
    setUploadFiles((prev) => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].preview);
      updated.splice(index, 1);
      return updated;
    });
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = document.createElement('img');
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxWidth = 1200;
          let width = img.width;
          let height = img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(event.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => reject(new Error('Image render failed'));
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadSectionId) {
      setUploadError('Please select a target gallery album.');
      return;
    }
    if (uploadFiles.length === 0) {
      setUploadError('Please select at least one picture from your device.');
      return;
    }

    setUploadError(null);
    setUploadStatusMsg(null);
    setUploadingProgress({ active: true, current: 0, total: uploadFiles.length });

    try {
      let successCount = 0;
      for (let i = 0; i < uploadFiles.length; i++) {
        setUploadingProgress((p) => ({ ...p, current: i + 1 }));
        const queueItem = uploadFiles[i];
        const compressedBase64 = await compressImage(queueItem.file);

        let serverUrl = '';
        if (isAdmin) {
          try {
            const res = await fetchAdminApi('/api/upload', {
              method: 'POST',
              body: JSON.stringify({
                name: queueItem.file.name,
                type: 'image/jpeg',
                content: compressedBase64,
              }),
            });
            if (res.ok) {
              const data = await res.json();
              serverUrl = data.url;
            }
          } catch (postErr) {
            console.warn('Static upload mirror bypassed, using compressed asset:', postErr);
          }
        }

        const finalImageUrl = serverUrl || compressedBase64;
        const requireModeration = !isAdmin && settings.moderationRequired !== false;

        await createGalleryImage(
          {
            sectionId: uploadSectionId,
            imageUrl: finalImageUrl,
            thumbnailUrl: finalImageUrl,
            originalFilename: queueItem.file.name,
            caption: uploadCaption.trim() || undefined,
            displayOrder: i + 10,
            published: !requireModeration,
            featured: false,
            status: requireModeration ? 'pending' : 'approved',
            uploadedBy: user?.displayName || (isAdmin ? 'Admin Team' : 'Guest Contributor'),
            uploadedByEmail: user?.email || 'guest@tonygists.name.ng',
          },
          { isPublicSubmission: !isAdmin }
        );

        successCount++;
      }

      setUploadStatusMsg(
        `${successCount} picture${successCount > 1 ? 's' : ''} uploaded successfully! ${
          !isAdmin && settings.moderationRequired !== false
            ? 'Waiting for admin approval before displaying.'
            : ''
        }`
      );
      setUploadFiles([]);
      setUploadCaption('');
      setUploadSectionId('');
      loadData(true);
      setTimeout(() => setIsUploadModalOpen(false), 2500);
    } catch (err: any) {
      console.error(err);
      setUploadError(
        err?.message || 'An error occurred during multi-picture uploads. Please try again.'
      );
    } finally {
      setUploadingProgress((p) => ({ ...p, active: false }));
    }
  };

  function handleNavigateToAdminGallery() {
    setSelectedSectionId(null);
    const dashboardTrigger =
      document.getElementById('admin-sidebar-gallery_pictures') ||
      document.getElementById('nav-item-dashboard');
    if (dashboardTrigger) {
      dashboardTrigger.click();
    } else {
      window.location.href = '/dashboard';
    }
  }

  const uploadableSections = useMemo(
    () => visibleSections.filter((s) => isAdmin || isGallerySectionPublic(s)),
    [visibleSections, isAdmin]
  );

  const currentLightboxImage =
    lightboxIndex !== null && lightboxList[lightboxIndex] ? lightboxList[lightboxIndex] : null;
  const currentLightboxSection = currentLightboxImage
    ? sectionTitleMap.get(currentLightboxImage.sectionId)
    : null;

  return (
    <div
      className={`min-h-[75vh] py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto transition-colors duration-300 ${
        isDarkMode ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {/* Headings */}
      <div className="text-center max-w-3xl mx-auto space-y-4 mb-10">
        <p className="text-rose-600 dark:text-rose-400 font-mono text-xs uppercase tracking-widest font-bold">
          Moments, Events &amp; Community Activities
        </p>
        <h1 className="text-3xl md:text-5xl font-display font-extrabold leading-tight tracking-tight">
          GALLERY PICTURES &amp; MOMENTS
        </h1>
        <p
          className={`text-sm md:text-base leading-relaxed ${
            isDarkMode ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          Explore memorable moments, events, activities, achievements and experiences from the Tongists community.
        </p>

        {/* Action controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {selectedSectionId && (
            <button
              type="button"
              onClick={() => {
                setSelectedSectionId(null);
                setCurrentSlideIndex(0);
                setIsPlayingSlideshow(false);
              }}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Gallery</span>
            </button>
          )}

          {(settings.userUploadsEnabled || isAdmin) && uploadableSections.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setUploadSectionId(activeSection?.id || uploadableSections[0].id);
                setIsUploadModalOpen(true);
              }}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Pictures</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleNavigateToAdminGallery}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Gallery Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {fetchError && visibleSections.length === 0 ? (
        <div className="text-center py-16 px-4 max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{fetchError}</p>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow transition-all cursor-pointer flex items-center gap-2 mx-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : isLoading && visibleSections.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto py-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-3 animate-pulse"
            >
              <div className="aspect-video w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-5 w-3/4 rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          ))}
        </div>
      ) : activeSection ? (
        /* ==================== VIEW 1: SPECIFIC ALBUM DETAIL ==================== */
        <div className="space-y-8">
          <div
            className={`p-6 sm:p-8 rounded-3xl border ${
              isDarkMode
                ? 'bg-slate-900/70 border-slate-800'
                : 'bg-white border-slate-200 shadow-xs'
            } text-left space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase font-mono tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold flex items-center gap-2 flex-wrap">
                  {activeSection.featured && (
                    <>
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Sparkles className="w-3 h-3" />
                        Featured Album
                      </span>
                      <span>&middot;</span>
                    </>
                  )}
                  <span>{activeSection.category || 'Events'}</span>
                  <span>&middot;</span>
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {safeFormatDate(activeSection.createdAt)}
                  </span>
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                  {activeSection.title}
                </h2>
              </div>

              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 flex items-center gap-1.5 font-semibold">
                <Images className="w-4 h-4 text-[#315BFF]" />
                <span>
                  {activeSectionImages.length}{' '}
                  {activeSectionImages.length === 1 ? 'Picture' : 'Pictures'}
                </span>
              </p>
            </div>

            {activeSection.description && (
              <p
                className={`text-sm leading-relaxed max-w-4xl whitespace-pre-line ${
                  isDarkMode ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                {activeSection.description}
              </p>
            )}
          </div>

          {isImagesLoading && activeSectionImages.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="aspect-[4/3] rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : activeSectionImages.length === 0 ? (
            <div className="text-center py-20 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl">
              <ImageIcon className="w-12 h-12 mx-auto text-slate-400 dark:text-slate-600 mb-4" />
              <p className="text-slate-700 dark:text-slate-300 font-bold font-mono text-sm">
                This album has no published pictures yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Check back later or upload pictures to this album if enabled.
              </p>
            </div>
          ) : (
            <>
              {(activeSection.displayStyle === 'carousel' ||
                activeSection.displayStyle === 'slideshow') && (
                <div className="max-w-4xl mx-auto space-y-4">
                  <div
                    className="relative bg-slate-950 aspect-video rounded-3xl overflow-hidden shadow-xl border border-slate-800 group"
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={() => handleTouchEnd('carousel')}
                  >
                    {(() => {
                      const slideImg = activeSectionImages[currentSlideIndex];
                      const slideUrl = getSafeGalleryImageUrl(slideImg.imageUrl);
                      const slideKey = `slide-${slideImg.id}`;
                      return !slideUrl || failedImageKeys[slideKey] ? (
                        renderFallbackFrame(slideImg.caption || activeSection.title)
                      ) : (
                        <img
                          src={slideUrl}
                          alt={slideImg.altText || slideImg.caption || activeSection.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => markImageFailed(slideKey, e)}
                          className="w-full h-full object-contain cursor-zoom-in"
                          onClick={() => openLightbox(activeSectionImages, currentSlideIndex)}
                        />
                      );
                    })()}

                    {activeSectionImages[currentSlideIndex]?.caption && (
                      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 text-left text-white">
                        <p className="font-medium text-sm md:text-base leading-tight">
                          {activeSectionImages[currentSlideIndex].caption}
                        </p>
                        {activeSectionImages[currentSlideIndex].description && (
                          <p className="text-xs text-slate-300 mt-1">
                            {activeSectionImages[currentSlideIndex].description}
                          </p>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setCurrentSlideIndex(
                          (prev) =>
                            (prev - 1 + activeSectionImages.length) % activeSectionImages.length
                        )
                      }
                      aria-label="Previous slide"
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentSlideIndex((prev) => (prev + 1) % activeSectionImages.length)
                      }
                      aria-label="Next slide"
                      className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>

                    <div className="absolute top-4 right-4 flex items-center space-x-2 z-10">
                      {activeSection.displayStyle === 'slideshow' && (
                        <button
                          type="button"
                          onClick={() => setIsPlayingSlideshow(!isPlayingSlideshow)}
                          className="px-3 py-1.5 rounded-full bg-black/60 text-white text-xs font-bold flex items-center space-x-1.5 border border-white/10 cursor-pointer"
                        >
                          {isPlayingSlideshow ? (
                            <>
                              <Pause className="w-3.5 h-3.5 text-[#315BFF]" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Auto Play</span>
                            </>
                          )}
                        </button>
                      )}
                      <span className="px-3 py-1 rounded-full bg-black/60 text-white font-mono text-[11px] border border-white/10 font-bold">
                        {currentSlideIndex + 1} / {activeSectionImages.length}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 overflow-x-auto py-2 px-1 max-w-full">
                    {activeSectionImages.map((img, idx) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => {
                          setCurrentSlideIndex(idx);
                          setIsPlayingSlideshow(false);
                        }}
                        className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          currentSlideIndex === idx
                            ? 'border-[#315BFF] scale-105'
                            : 'border-slate-700 opacity-65 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl)}
                          onError={(e) => markImageFailed(`thumb-${img.id}`, e)}
                          className="w-full h-full object-cover"
                          alt={img.caption || 'thumbnail'}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(activeSection.displayStyle === 'grid' ||
                activeSection.displayStyle === '4-picture-grid' ||
                activeSection.displayStyle === 'single-image') && (
                <div
                  className={`grid gap-6 ${
                    activeSection.displayStyle === '4-picture-grid'
                      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {activeSectionImages.map((img, index) => {
                    const imgUrl = getSafeGalleryImageUrl(img.imageUrl);
                    const imgKey = `sec-grid-${img.id}`;
                    const broken = !imgUrl || failedImageKeys[imgKey];
                    return (
                      <div
                        key={img.id}
                        onClick={() => openLightbox(activeSectionImages, index)}
                        className={`group relative rounded-3xl overflow-hidden border cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-sm hover:shadow-lg ${
                          isDarkMode
                            ? 'bg-slate-900 border-slate-800 hover:border-[#315BFF]/60'
                            : 'bg-white border-slate-200 hover:border-[#315BFF]/60'
                        }`}
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-950 relative">
                          {broken ? (
                            renderFallbackFrame(img.caption || activeSection.title)
                          ) : (
                            <img
                              src={imgUrl}
                              alt={img.altText || img.caption || activeSection.title}
                              onError={(e) => markImageFailed(imgKey, e)}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transform group-hover:scale-105 transition-all duration-500"
                            />
                          )}

                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-5 text-left text-white">
                            <Maximize2 className="w-5 h-5 text-rose-400 absolute top-4 right-4" />
                            <p className="font-bold text-[10px] uppercase font-mono tracking-wider text-rose-400">
                              Preview
                            </p>
                            <p className="font-medium text-sm line-clamp-2 mt-0.5">
                              {img.caption || 'Click to view full picture'}
                            </p>
                            {img.uploadedBy && (
                              <p className="text-[10px] text-slate-300 font-mono mt-1">
                                By: {img.uploadedBy}
                              </p>
                            )}
                          </div>
                        </div>

                        {img.caption && (
                          <div className="p-4 text-left border-t border-slate-200 dark:border-slate-800">
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 line-clamp-1">
                              {img.caption}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeSection.displayStyle === 'masonry' && (
                <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-6 space-y-6">
                  {activeSectionImages.map((img, index) => {
                    const imgUrl = getSafeGalleryImageUrl(img.imageUrl);
                    const imgKey = `sec-mas-${img.id}`;
                    const broken = !imgUrl || failedImageKeys[imgKey];
                    return (
                      <div
                        key={img.id}
                        onClick={() => openLightbox(activeSectionImages, index)}
                        className="break-inside-avoid rounded-3xl overflow-hidden relative group cursor-pointer border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] transition-all duration-300 hover:shadow-xl shadow-sm bg-slate-100 dark:bg-slate-900"
                      >
                        {broken ? (
                          <div className="aspect-[4/3]">{renderFallbackFrame(img.caption)}</div>
                        ) : (
                          <img
                            src={imgUrl}
                            alt={img.altText || img.caption || activeSection.title}
                            onError={(e) => markImageFailed(imgKey, e)}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-auto object-cover group-hover:scale-105 transition-all duration-500"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/75 opacity-0 group-hover:opacity-100 transition-all duration-300 flex flex-col justify-end p-5 text-left text-white">
                          <Maximize2 className="w-5 h-5 text-rose-400 absolute top-4 right-4" />
                          <p className="font-medium text-sm mt-0.5">
                            {img.caption || 'Click to zoom'}
                          </p>
                          {img.description && (
                            <p className="text-xs text-slate-300 mt-1">{img.description}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* ==================== VIEW 2: ALBUMS & ALL PICTURES DIRECTORY ==================== */
        <div className="space-y-8">
          {/* Controls Row: Browse Mode, Categories, Search */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* View Switcher */}
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setBrowseMode('albums')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-display font-bold transition-all cursor-pointer ${
                    browseMode === 'albums'
                      ? 'bg-[#315BFF] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Albums ({filteredSections.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrowseMode('pictures')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-display font-bold transition-all cursor-pointer ${
                    browseMode === 'pictures'
                      ? 'bg-[#315BFF] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Images className="w-3.5 h-3.5" />
                  <span>All Pictures ({filteredPictures.length})</span>
                </button>
              </div>

              {/* Category Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-rose-600 text-white shadow-xs'
                        : isDarkMode
                          ? 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:text-slate-950'
                    }`}
                  >
                    {cat === 'All' ? 'All Categories' : cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  browseMode === 'albums' ? 'Search gallery albums...' : 'Search photo captions...'
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full px-4 py-2.5 pl-10 rounded-xl text-xs border focus:outline-none transition-all ${
                  isDarkMode
                    ? 'bg-slate-900 border-slate-800 text-white focus:border-[#315BFF]'
                    : 'bg-white border-slate-200 text-slate-900 focus:border-[#315BFF]'
                }`}
              />
            </div>
          </div>

          {browseMode === 'albums' ? (
            filteredSections.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl max-w-4xl mx-auto">
                <ImageIcon className="w-12 h-12 mx-auto text-slate-400 dark:text-slate-600 mb-4" />
                <p className="text-slate-700 dark:text-slate-300 font-bold font-mono text-sm">
                  No published gallery albums found.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Try clearing your filters or check back once albums are published.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filteredSections.map((sec) => {
                  const sectionImgs = visibleImages.filter((img) => img.sectionId === sec.id);
                  const rawCover =
                    sec.coverImage || sectionImgs[0]?.thumbnailUrl || sectionImgs[0]?.imageUrl;
                  const coverImgSrc = getSafeGalleryImageUrl(rawCover);
                  const coverKey = `sec-card-${sec.id}`;
                  const brokenCover = !coverImgSrc || failedImageKeys[coverKey];

                  return (
                    <article
                      key={sec.id}
                      onClick={() => {
                        setSelectedSectionId(sec.slug || sec.id);
                        setCurrentSlideIndex(0);
                      }}
                      className={`group rounded-3xl overflow-hidden border cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-xs hover:shadow-xl flex flex-col justify-between ${
                        isDarkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-[#315BFF]/60'
                          : 'bg-white border-slate-200 hover:border-[#315BFF]/60'
                      }`}
                    >
                      <div>
                        <div className="aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-950 relative">
                          {brokenCover ? (
                            renderFallbackFrame(sec.title)
                          ) : (
                            <img
                              src={coverImgSrc}
                              alt={sec.title}
                              onError={(e) => markImageFailed(coverKey, e)}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-500"
                            />
                          )}
                        </div>

                        <div className="p-6 text-left space-y-2">
                          <p className="text-[11px] font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold flex items-center gap-1.5 flex-wrap">
                            {sec.featured && (
                              <>
                                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                  <Sparkles className="w-3 h-3" />
                                  Featured
                                </span>
                                <span>&middot;</span>
                              </>
                            )}
                            {sec.status === 'draft' && (
                              <>
                                <span className="text-amber-600 dark:text-amber-400">Draft</span>
                                <span>&middot;</span>
                              </>
                            )}
                            <span>{sec.category || 'Events'}</span>
                            <span>&middot;</span>
                            <span>{sectionImgs.length} Pictures</span>
                          </p>
                          <h3 className="font-display font-bold text-lg leading-snug text-slate-900 dark:text-white group-hover:text-[#315BFF] dark:group-hover:text-[#7FA0FF] transition-colors">
                            {sec.title}
                          </h3>
                          {sec.description && (
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed whitespace-pre-line">
                              {sec.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-6 pb-6 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {safeFormatDate(sec.createdAt)}
                        </span>
                        <span className="font-display font-bold text-[#315BFF] dark:text-[#7FA0FF] inline-flex items-center gap-1 group-hover:underline">
                          <span>View Album</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : filteredPictures.length === 0 ? (
            <div className="text-center py-20 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl max-w-4xl mx-auto">
              <Images className="w-12 h-12 mx-auto text-slate-400 dark:text-slate-600 mb-4" />
              <p className="text-slate-700 dark:text-slate-300 font-bold font-mono text-sm">
                No published pictures match your current filters.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {filteredPictures.map((img, idx) => {
                  const url = getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl);
                  const picKey = `all-pic-${img.id}`;
                  const broken = !url || failedImageKeys[picKey];
                  const album = sectionTitleMap.get(img.sectionId);
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => openLightbox(filteredPictures, idx)}
                      className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] shadow-xs hover:shadow-lg transition-all duration-300 text-left cursor-pointer"
                    >
                      {broken ? (
                        renderFallbackFrame(img.caption || album?.title)
                      ) : (
                        <img
                          src={url}
                          alt={img.altText || img.caption || album?.title || 'Gallery photo'}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => markImageFailed(picKey, e)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 p-3.5 flex flex-col justify-between text-white">
                        <div className="flex justify-end">
                          <span className="p-1.5 rounded-lg bg-black/55 border border-white/15">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </span>
                        </div>
                        <div>
                          {album && (
                            <p className="text-[10px] font-mono uppercase tracking-wider text-blue-300 truncate">
                              {album.title}
                            </p>
                          )}
                          <p className="text-xs font-display font-bold line-clamp-2">
                            {img.caption || img.altText || 'View moment'}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {hasMorePictures && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleLoadMorePictures}
                    disabled={isLoadingMore}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#315BFF] text-xs font-display font-bold text-slate-900 dark:text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading More Pictures...</span>
                      </>
                    ) : (
                      <span>Load More Pictures</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== MULTI-PICTURE LIGHTBOX VIEWER ==================== */}
      {lightboxIndex !== null && currentLightboxImage && (
        <div
          className="fixed inset-0 bg-black/95 backdrop-blur-sm z-[200] flex flex-col justify-between p-4 transition-all"
          onClick={closeLightbox}
        >
          <div
            className="flex items-center justify-between text-white py-2 px-4"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono text-xs font-bold">
              {lightboxIndex + 1} of {lightboxList.length} Pictures
            </span>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => setIsZoomed(!isZoomed)}
                className="p-2 rounded-full hover:bg-white/10 transition-colors text-slate-300 hover:text-white cursor-pointer"
                title="Zoom Toggle"
                aria-label="Toggle zoom"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                className="p-2 rounded-full hover:bg-white/10 transition-colors text-slate-300 hover:text-white cursor-pointer"
                title="Close Lightbox"
                aria-label="Close lightbox"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 flex items-center justify-center relative overflow-hidden px-4"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => handleTouchEnd('lightbox')}
          >
            {lightboxList.length > 1 && (
              <button
                type="button"
                onClick={prevLightboxImage}
                aria-label="Previous picture"
                className="absolute left-4 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all z-10 cursor-pointer"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
            )}

            {failedImageKeys[`lb-${currentLightboxImage.id}`] ? (
              <div className="w-80 h-60 rounded-2xl overflow-hidden border border-white/10">
                {renderFallbackFrame(currentLightboxImage.caption || 'Image unavailable')}
              </div>
            ) : (
              <img
                src={getSafeGalleryImageUrl(currentLightboxImage.imageUrl)}
                alt={
                  currentLightboxImage.altText ||
                  currentLightboxImage.caption ||
                  'Full screen preview'
                }
                referrerPolicy="no-referrer"
                onError={(e) => markImageFailed(`lb-${currentLightboxImage.id}`, e)}
                className={`max-w-full max-h-[75vh] object-contain transition-all duration-300 select-none ${
                  isZoomed ? 'scale-125 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
                }`}
                onClick={() => setIsZoomed(!isZoomed)}
              />
            )}

            {lightboxList.length > 1 && (
              <button
                type="button"
                onClick={nextLightboxImage}
                aria-label="Next picture"
                className="absolute right-4 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all z-10 cursor-pointer"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            )}
          </div>

          <div
            className="text-white max-w-3xl mx-auto py-5 px-4 space-y-1 text-center bg-black/45 rounded-2xl border border-white/10 w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {(activeSection?.title || currentLightboxSection?.title) && (
              <h4 className="font-display font-medium text-base text-rose-400">
                {activeSection?.title || currentLightboxSection?.title}
              </h4>
            )}
            {currentLightboxImage.caption && (
              <p className="text-sm font-medium leading-relaxed">{currentLightboxImage.caption}</p>
            )}
            {currentLightboxImage.description && (
              <p className="text-xs text-slate-300">{currentLightboxImage.description}</p>
            )}
            {currentLightboxImage.uploadedBy && (
              <p className="text-[10px] text-slate-400 font-mono">
                Contributor: {currentLightboxImage.uploadedBy} | Submitted:{' '}
                {safeFormatDate(currentLightboxImage.createdAt)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== USER PICTURES UPLOAD MODAL ==================== */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-6 text-left relative shadow-2xl">
            <button
              type="button"
              onClick={() => {
                if (uploadingProgress.active) return;
                setIsUploadModalOpen(false);
                setUploadFiles([]);
                setUploadError(null);
                setUploadStatusMsg(null);
              }}
              aria-label="Close upload modal"
              className="absolute top-5 right-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-xl font-display font-medium text-white flex items-center gap-2">
                <Camera className="w-5 h-5 text-rose-500" />
                <span>Upload Pictures to Gallery</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Submit memorable community moments for review and publication.
              </p>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">
                  Gallery Album *
                </label>
                <select
                  required
                  value={uploadSectionId}
                  onChange={(e) => setUploadSectionId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="" disabled>
                    -- Select Gallery Album --
                  </option>
                  {uploadableSections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Enter caption for these pictures..."
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">
                  Select Images (PNG, JPG, WEBP) *
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-800 hover:border-rose-500 rounded-2xl p-6 text-center cursor-pointer transition-all bg-slate-950/50 hover:bg-slate-950"
                >
                  <UploadCloud className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-300">Tap to browse files</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Supports multi-file select (JPG, PNG, WEBP up to 8MB each)
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {uploadFiles.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                    Selected Files ({uploadFiles.length})
                  </p>
                  <div className="grid grid-cols-4 gap-2 max-h-[120px] overflow-y-auto p-1 bg-slate-950 rounded-xl border border-slate-800">
                    {uploadFiles.map((queueItem, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-square rounded-lg overflow-hidden border border-slate-800 group"
                      >
                        <img
                          src={queueItem.preview}
                          className="w-full h-full object-cover"
                          alt="preview"
                        />
                        <button
                          type="button"
                          onClick={() => removeFileFromQueue(idx)}
                          className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start space-x-2 text-red-400 text-xs text-left">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadStatusMsg && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-start space-x-2 text-emerald-400 text-xs text-left">
                  <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadStatusMsg}</span>
                </div>
              )}

              {uploadingProgress.active && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>
                      Uploading {uploadingProgress.current} of {uploadingProgress.total} pictures...
                    </span>
                    <span>
                      {Math.round((uploadingProgress.current / uploadingProgress.total) * 100)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="bg-gradient-to-r from-blue-600 to-rose-600 h-full transition-all duration-300"
                      style={{
                        width: `${(uploadingProgress.current / uploadingProgress.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end space-x-3 pt-3">
                <button
                  type="button"
                  disabled={uploadingProgress.active}
                  onClick={() => {
                    setIsUploadModalOpen(false);
                    setUploadFiles([]);
                    setUploadError(null);
                    setUploadStatusMsg(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingProgress.active || uploadFiles.length === 0}
                  className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-xs rounded-xl shadow-lg disabled:opacity-50 active:scale-95 transition-all cursor-pointer"
                >
                  <span>Start Upload</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
