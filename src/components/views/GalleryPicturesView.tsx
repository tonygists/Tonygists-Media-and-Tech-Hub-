import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Camera, Image as ImageIcon, Images, ChevronLeft, ChevronRight, X, 
  Maximize2, ZoomIn, Clock, Plus, Trash2, Edit, Check, Settings, 
  UploadCloud, Filter, Folder, Play, Pause, ChevronDown, CheckCircle, AlertCircle,
  RefreshCw
} from 'lucide-react';
import { GallerySection, GalleryImage, GalleryUploadSettings } from '../../types';
import { 
  fetchGallerySections, fetchGalleryImages, createGalleryImage, 
  fetchGalleryUploadSettings, safeFormatDate,
  DEFAULT_GALLERY_SECTIONS, DEFAULT_GALLERY_IMAGES,
  fetchAdminApi
} from '../../lib/db';
import { getSafeGalleryImageUrl, handleImageErrorFallback } from '../../lib/imageFallback';

interface GalleryPicturesViewProps {
  isDarkMode: boolean;
  selectedSectionId: string | null;
  setSelectedSectionId: (id: string | null) => void;
  user: any;
  isAdmin: boolean;
  onLogin: () => void;
}

export const GalleryPicturesView: React.FC<GalleryPicturesViewProps> = ({
  isDarkMode,
  selectedSectionId,
  setSelectedSectionId,
  user,
  isAdmin,
  onLogin
}) => {
  const [sections, setSections] = useState<GallerySection[]>(() => DEFAULT_GALLERY_SECTIONS);
  const [images, setImages] = useState<GalleryImage[]>(() => DEFAULT_GALLERY_IMAGES);
  const [settings, setSettings] = useState<GalleryUploadSettings>({
    id: 'default',
    userUploadsEnabled: false,
    moderationRequired: true,
    updatedAt: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isImagesLoading, setIsImagesLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Lightbox State
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  // User Upload State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadSectionId, setUploadSectionId] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadFiles, setUploadFiles] = useState<{ file: File; preview: string }[]>([]);
  const [uploadingProgress, setUploadingProgress] = useState<{ active: boolean; current: number; total: number }>({
    active: false,
    current: 0,
    total: 0
  });
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Slideshow Auto-play State
  const [isPlayingSlideshow, setIsPlayingSlideshow] = useState(false);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const slideshowTimerRef = useRef<NodeJS.Timeout | null>(null);

  // File input ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Swipe Gestures variables
  const touchStartXRef = useRef<number>(0);
  const touchEndXRef = useRef<number>(0);

  // Progressive non-blocking loader
  const loadData = async () => {
    setFetchError(null);
    try {
      const sects = await fetchGallerySections();
      if (sects && sects.length > 0) {
        setSections(sects);
      }
      
      // Fetch initial batch of 24 images
      const imgs = await fetchGalleryImages(selectedSectionId || undefined, 24);
      if (imgs && imgs.length > 0) {
        setImages(imgs);
      }

      fetchGalleryUploadSettings().then(setts => {
        if (setts) setSettings(setts);
      }).catch(() => {});
    } catch (err) {
      console.error("Error loading gallery data:", err);
      if (sections.length === 0 && images.length === 0) {
        setFetchError("Gallery images are temporarily unavailable. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // When a section is selected, fetch images for it progressively
  useEffect(() => {
    if (selectedSectionId) {
      setIsImagesLoading(true);
      fetchGalleryImages(selectedSectionId, 48)
        .then((secImages) => {
          if (secImages && secImages.length > 0) {
            setImages(prev => {
              const existingIds = new Set(secImages.map(img => img.id));
              const filteredOld = prev.filter(img => !existingIds.has(img.id));
              return [...filteredOld, ...secImages];
            });
          }
        })
        .catch(() => {})
        .finally(() => setIsImagesLoading(false));
    }
  }, [selectedSectionId]);

  // Sync route slug to actual section selection
  const activeSection = useMemo(() => {
    if (!selectedSectionId) return null;
    return sections.find(s => s.id === selectedSectionId || s.slug === selectedSectionId) || null;
  }, [selectedSectionId, sections]);

  // Images for the currently active section (approved images only unless admin is viewing)
  const activeSectionImages = useMemo(() => {
    if (!activeSection) return [];
    return images.filter(img => 
      img.sectionId === activeSection.id && 
      (img.status === 'approved' || isAdmin)
    );
  }, [activeSection, images, isAdmin]);

  // Automatically cycle slides in Carousel/Slideshow if auto-play is on
  useEffect(() => {
    if (isPlayingSlideshow && activeSectionImages.length > 0) {
      slideshowTimerRef.current = setInterval(() => {
        setCurrentSlideIndex(prev => (prev + 1) % activeSectionImages.length);
      }, 4000);
    } else {
      if (slideshowTimerRef.current) {
        clearInterval(slideshowTimerRef.current);
      }
    }
    return () => {
      if (slideshowTimerRef.current) {
        clearInterval(slideshowTimerRef.current);
      }
    };
  }, [isPlayingSlideshow, activeSectionImages]);

  // Unique categories helper
  const categories = useMemo(() => {
    const list = new Set<string>();
    sections.forEach(s => {
      if (s.category && s.status === 'published') {
        list.add(s.category);
      }
    });
    return ['All', ...Array.from(list)];
  }, [sections]);

  // Filtered sections for listing
  const filteredSections = useMemo(() => {
    return sections.filter(sec => {
      // Must be published unless admin
      if (sec.status !== 'published' && !isAdmin) return false;

      const matchesCategory = selectedCategory === 'All' || sec.category === selectedCategory;
      const matchesSearch = sec.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            (sec.description && sec.description.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
  }, [sections, selectedCategory, searchTerm, isAdmin]);

  // Lightbox handlers
  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setIsZoomed(false);
  };

  const closeLightbox = () => {
    setLightboxIndex(null);
    setIsZoomed(false);
  };

  const nextLightboxImage = () => {
    if (lightboxIndex === null) return;
    setLightboxIndex((lightboxIndex + 1) % activeSectionImages.length);
    setIsZoomed(false);
  };

  const prevLightboxImage = () => {
    if (lightboxIndex === null) return;
    setLightboxIndex((lightboxIndex - 1 + activeSectionImages.length) % activeSectionImages.length);
    setIsZoomed(false);
  };

  // Keyboard navigation for Lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'ArrowRight') nextLightboxImage();
      if (e.key === 'ArrowLeft') prevLightboxImage();
      if (e.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, activeSectionImages]);

  // Swipe handling
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (action: 'lightbox' | 'carousel') => {
    const diff = touchStartXRef.current - touchEndXRef.current;
    const threshold = 50; // swipe offset minimum
    if (Math.abs(diff) > threshold) {
      if (diff > 0) {
        // Swiped left -> next
        if (action === 'lightbox') nextLightboxImage();
        else setCurrentSlideIndex(prev => (prev + 1) % activeSectionImages.length);
      } else {
        // Swiped right -> prev
        if (action === 'lightbox') prevLightboxImage();
        else setCurrentSlideIndex(prev => (prev - 1 + activeSectionImages.length) % activeSectionImages.length);
      }
    }
  };

  // Image optimization & file upload handling
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];
    
    const validExtensions = ['jpg', 'jpeg', 'png', 'webp'];
    const loadedFiles: { file: File; preview: string }[] = [];

    for (const f of files) {
      const ext = f.name.split('.').pop()?.toLowerCase() || '';
      if (!validExtensions.includes(ext)) {
        setUploadError(`File type .${ext} is not allowed. Only JPG, JPEG, PNG, and WEBP images are supported.`);
        return;
      }
      if (f.size > 8 * 1024 * 1024) {
        setUploadError(`Image ${f.name} exceeds 8MB limit. Please choose optimized files.`);
        return;
      }

      loadedFiles.push({
        file: f,
        preview: URL.createObjectURL(f)
      });
    }

    setUploadError(null);
    setUploadFiles(prev => [...prev, ...loadedFiles]);
  };

  const removeFileFromQueue = (index: number) => {
    setUploadFiles(prev => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].preview);
      updated.splice(index, 1);
      return updated;
    });
  };

  // Modern browser-side compression & sizing to keep uploads lightning fast and responsive!
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = document.createElement('img');
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const max_width = 1200; // max width for compressed images
          let width = img.width;
          let height = img.height;

          if (width > max_width) {
            height = Math.round((height * max_width) / width);
            width = max_width;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(event.target?.result as string); // fallback to original base64 if context failed
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.82); // high-performance 82% quality compression
          resolve(compressedBase64);
        };
        img.onerror = () => reject(new Error("Image render failed"));
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadSectionId) {
      setUploadError("Please select a target gallery section.");
      return;
    }
    if (uploadFiles.length === 0) {
      setUploadError("Please select at least one picture from your device.");
      return;
    }

    setUploadError(null);
    setUploadStatusMsg(null);
    setUploadingProgress({ active: true, current: 0, total: uploadFiles.length });

    try {
      let successCount = 0;
      for (let i = 0; i < uploadFiles.length; i++) {
        setUploadingProgress(p => ({ ...p, current: i + 1 }));
        const queueItem = uploadFiles[i];
        
        // 1. Client-side compression
        const compressedBase64 = await compressImage(queueItem.file);

        // 2. Post to server static /uploads path when authenticated as admin
        let serverUrl = '';
        if (isAdmin) {
          try {
            const res = await fetchAdminApi('/api/upload', {
              method: 'POST',
              body: JSON.stringify({
                name: queueItem.file.name,
                type: 'image/jpeg',
                content: compressedBase64
              })
            });
            if (res.ok) {
              const data = await res.json();
              serverUrl = data.url;
            }
          } catch (postErr) {
            console.warn("Static upload mirror bypassed, storing direct compressed asset:", postErr);
          }
        }

        const finalImageUrl = compressedBase64 || serverUrl;

        // 3. Save Image document to Firestore (permanently self-contained)
        await createGalleryImage({
          sectionId: uploadSectionId,
          imageUrl: finalImageUrl,
          thumbnailUrl: finalImageUrl,
          originalFilename: queueItem.file.name,
          caption: uploadCaption.trim() || undefined,
          displayOrder: i + 10,
          status: settings.moderationRequired ? 'pending' : 'approved',
          uploadedBy: user?.displayName || 'Guest User',
          uploadedByEmail: user?.email || 'guest@tonygists.name.ng'
        });

        successCount++;
      }

      setUploadStatusMsg(`${successCount} picture${successCount > 1 ? 's' : ''} uploaded successfully! ${settings.moderationRequired ? 'Waiting for admin approval before displaying.' : ''}`);
      setUploadFiles([]);
      setUploadCaption('');
      setUploadSectionId('');
      loadData(); // reload
      setTimeout(() => setIsUploadModalOpen(false), 3000);
    } catch (err: any) {
      console.error(err);
      setUploadError(err.message || "An error occurred during multi-picture uploads. Please try again.");
    } finally {
      setUploadingProgress(p => ({ ...p, active: false }));
    }
  };

  return (
    <div className={`min-h-[75vh] py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto transition-colors duration-300 ${
      isDarkMode ? 'text-slate-100' : 'text-slate-900'
    }`}>
      
      {/* 1. SEO Rich Headings */}
      <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
        <span className="text-rose-600 font-mono text-xs uppercase tracking-widest font-bold">Moments, Events & Community Activities</span>
        <h1 className="text-3xl md:text-5xl font-display font-medium leading-tight">
          Gallery Pictures
        </h1>
        <p className={`text-sm md:text-base leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
          Explore pictures, media coverages, software events, and special community moments from TonyGists. Browse by dynamic event sections or filter by category.
        </p>

        {/* Action controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          {selectedSectionId && (
            <button
              onClick={() => {
                setSelectedSectionId(null);
                setCurrentSlideIndex(0);
                setIsPlayingSlideshow(false);
              }}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-slate-300 border border-slate-800 hover:text-white transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Sections</span>
            </button>
          )}

          {settings.userUploadsEnabled && (
            <button
              onClick={() => {
                if (sections.length === 0) {
                  alert("No sections available for upload. Please create a section first.");
                  return;
                }
                setUploadSectionId(selectedSectionId || sections[0].id);
                setIsUploadModalOpen(true);
              }}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/10 active:scale-95 transition-all cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Pictures</span>
            </button>
          )}

          {isAdmin && (
            <button
              onClick={() => handleNavigateToAdminGallery()}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Gallery Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {fetchError && sections.length === 0 ? (
        <div className="text-center py-16 px-4 max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Gallery images are temporarily unavailable. Please try again.
          </p>
          <button
            onClick={() => loadData()}
            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow transition-all cursor-pointer flex items-center gap-2 mx-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : isLoading && sections.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto py-8">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/50 p-4 space-y-3 opacity-75">
              <div className="aspect-video w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-5 w-3/4 rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-1/2 rounded bg-slate-200/70 dark:bg-slate-800/60" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* ==================== VIEW 1: SPECIFIC SECTION DETAIL ==================== */}
          {activeSection ? (
            <div className="space-y-8 animate-fadeIn">
              
              {/* Header Section Details */}
              <div className={`p-6 sm:p-8 rounded-3xl border ${
                isDarkMode ? 'bg-slate-950/40 border-slate-900' : 'bg-white border-slate-200 shadow-sm'
              } text-left space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      {activeSection.category && (
                        <span className="text-[10px] uppercase font-mono tracking-wider text-[#315BFF] dark:text-blue-400 bg-[#315BFF]/10 px-2.5 py-1 rounded-full font-bold">
                          {activeSection.category}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {safeFormatDate(activeSection.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-display font-medium text-slate-900 dark:text-white mt-1">
                      {activeSection.title}
                    </h2>
                  </div>
                  <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full text-[10px] font-mono text-slate-400 font-bold">
                    <Images className="w-3.5 h-3.5 text-[#315BFF]" />
                    <span>{activeSectionImages.length} Pictures ({activeSection.displayStyle.toUpperCase()})</span>
                  </div>
                </div>

                {activeSection.description && (
                  <p className={`text-sm leading-relaxed max-w-4xl whitespace-pre-line ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    {activeSection.description}
                  </p>
                )}
              </div>

              {/* No Images State */}
              {activeSectionImages.length === 0 ? (
                <div className="text-center py-20 border border-dashed border-slate-800 rounded-3xl">
                  <ImageIcon className="w-12 h-12 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-300 font-bold font-mono text-sm">This section has no approved pictures yet.</p>
                  <p className="text-xs text-slate-500 mt-1">Check back later or upload pictures to this section if enabled.</p>
                </div>
              ) : (
                <>
                  {/* DISPLAY STYLE RENDERS */}
                  
                  {/* STYLE A: CAROUSEL or SLIDESHOW */}
                  {(activeSection.displayStyle === 'carousel' || activeSection.displayStyle === 'slideshow') && (
                    <div className="max-w-4xl mx-auto space-y-4">
                      <div 
                        className="relative bg-slate-950 aspect-video rounded-3xl overflow-hidden shadow-2xl border border-slate-900 group"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={() => handleTouchEnd('carousel')}
                      >
                        {/* Slide Image */}
                        <img
                          src={getSafeGalleryImageUrl(activeSectionImages[currentSlideIndex].imageUrl, activeSection.category, currentSlideIndex)}
                          alt={activeSectionImages[currentSlideIndex].altText || activeSectionImages[currentSlideIndex].caption || activeSection.title}
                          onError={(e) => handleImageErrorFallback(e, activeSection.category, currentSlideIndex)}
                          className="w-full h-full object-contain cursor-zoom-in"
                          onClick={() => openLightbox(currentSlideIndex)}
                        />

                        {/* Slide Overlay Caption */}
                        {activeSectionImages[currentSlideIndex].caption && (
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

                        {/* Navigation Arrows */}
                        <button
                          onClick={() => setCurrentSlideIndex(prev => (prev - 1 + activeSectionImages.length) % activeSectionImages.length)}
                          className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>
                        <button
                          onClick={() => setCurrentSlideIndex(prev => (prev + 1) % activeSectionImages.length)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>

                        {/* Slideshow play/pause & counter badges */}
                        <div className="absolute top-4 right-4 flex items-center space-x-2 z-10">
                          {activeSection.displayStyle === 'slideshow' && (
                            <button
                              onClick={() => setIsPlayingSlideshow(!isPlayingSlideshow)}
                              className="px-3 py-1.5 rounded-full bg-black/60 text-white text-xs font-bold flex items-center space-x-1.5 border border-white/10"
                            >
                              {isPlayingSlideshow ? (
                                <><Pause className="w-3.5 h-3.5 text-[#315BFF]" /> <span>Pause</span></>
                              ) : (
                                <><Play className="w-3.5 h-3.5 text-emerald-400" /> <span>Auto Play</span></>
                              )}
                            </button>
                          )}
                          <span className="px-3 py-1 rounded-full bg-black/60 text-white font-mono text-[11px] border border-white/10 font-bold">
                            {currentSlideIndex + 1} / {activeSectionImages.length}
                          </span>
                        </div>
                      </div>

                      {/* Thumbnails preview strip */}
                      <div className="flex items-center justify-center gap-2 overflow-x-auto py-2 px-1 max-w-full">
                        {activeSectionImages.map((img, idx) => (
                          <button
                            key={img.id}
                            onClick={() => {
                              setCurrentSlideIndex(idx);
                              setIsPlayingSlideshow(false);
                            }}
                            className={`w-14 h-14 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${
                              currentSlideIndex === idx ? 'border-[#315BFF] scale-105' : 'border-slate-800 opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl, activeSection.category, idx)}
                              onError={(e) => handleImageErrorFallback(e, activeSection.category, idx)}
                              className="w-full h-full object-cover"
                              alt="thumbnail"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* STYLE B: 4-PICTURE GRID or GRID */}
                  {(activeSection.displayStyle === 'grid' || activeSection.displayStyle === '4-picture-grid' || activeSection.displayStyle === 'single-image') && (
                    <div className={`grid gap-6 ${
                      activeSection.displayStyle === '4-picture-grid' 
                        ? 'grid-cols-2 md:grid-cols-2 max-w-3xl mx-auto' 
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}>
                      {activeSectionImages.map((img, index) => (
                        <div 
                          key={img.id}
                          onClick={() => openLightbox(index)}
                          className={`group relative rounded-3xl overflow-hidden border cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-md hover:shadow-xl ${
                            isDarkMode ? 'bg-slate-900 border-slate-850 hover:border-rose-500/40' : 'bg-white border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="aspect-square w-full overflow-hidden bg-slate-950 relative">
                            <img
                              src={getSafeGalleryImageUrl(img.imageUrl, activeSection.category, index)}
                              alt={img.altText || img.caption || activeSection.title}
                              onError={(e) => handleImageErrorFallback(e, activeSection.category, index)}
                              loading="lazy"
                              className="w-full h-full object-cover transform group-hover:scale-105 transition-all duration-500"
                            />
                            {/* Hover caption Overlay */}
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-5 text-left text-white">
                              <Maximize2 className="w-5 h-5 text-rose-500 absolute top-4 right-4" />
                              <p className="font-bold text-xs uppercase font-mono tracking-wider text-rose-500">Caption</p>
                              <p className="font-medium text-sm line-clamp-2 mt-0.5">{img.caption || "Click to zoom / view"}</p>
                              {img.uploadedBy && (
                                <p className="text-[10px] text-slate-400 font-mono mt-1">Uploaded by: {img.uploadedBy}</p>
                              )}
                            </div>
                          </div>
                          
                          {/* Constant small footer caption (ensuring legibility when not hovered) */}
                          {img.caption && (
                            <div className="p-4 text-left border-t border-slate-850">
                              <p className="text-xs font-medium text-slate-300 line-clamp-1">{img.caption}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* STYLE C: MASONRY STYLE */}
                  {activeSection.displayStyle === 'masonry' && (
                    <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-6 space-y-6">
                      {activeSectionImages.map((img, index) => (
                        <div 
                          key={img.id}
                          onClick={() => openLightbox(index)}
                          className="break-inside-avoid rounded-3xl overflow-hidden relative group cursor-pointer border border-slate-850 hover:border-rose-500 transition-all duration-300 hover:shadow-xl shadow-lg"
                        >
                          <img
                            src={getSafeGalleryImageUrl(img.imageUrl, activeSection.category, index)}
                            alt={img.altText || img.caption || activeSection.title}
                            onError={(e) => handleImageErrorFallback(e, activeSection.category, index)}
                            loading="lazy"
                            className="w-full h-auto object-cover transform group-hover:scale-102 transition-all duration-500"
                          />
                          <div className="absolute inset-0 bg-black/75 opacity-0 group-hover:opacity-100 transition-all duration-300 flex flex-col justify-end p-5 text-left text-white">
                            <Maximize2 className="w-5 h-5 text-rose-500 absolute top-4 right-4" />
                            <p className="font-bold text-xs uppercase font-mono tracking-wider text-rose-500">Caption</p>
                            <p className="font-medium text-sm mt-0.5">{img.caption || "Click to zoom"}</p>
                            {img.description && <p className="text-xs text-slate-400 mt-1">{img.description}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            // ==================== VIEW 2: CATEGORIZED SECTION LISTINGS ====================
            <div className="space-y-10 animate-fadeIn">
              
              {/* Filter and Search Bar */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 max-w-5xl mx-auto">
                {/* Category Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 scrollbar-none scroll-smooth">
                  {categories.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-rose-600 text-white shadow-md'
                          : isDarkMode 
                            ? 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-100' 
                            : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 shadow-sm'
                      }`}
                    >
                      {cat === 'All' ? 'All Activities' : cat}
                    </button>
                  ))}
                </div>

                {/* Search query input */}
                <div className="relative w-full md:max-w-xs">
                  <input
                    type="text"
                    placeholder="Search gallery..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className={`w-full px-4 py-2.5 pl-10 rounded-xl text-xs border focus:outline-none transition-all ${
                      isDarkMode
                        ? 'bg-slate-950 border-slate-850 text-white focus:border-rose-500'
                        : 'bg-white border-slate-250 text-slate-900 focus:border-rose-500 shadow-sm'
                    }`}
                  />
                  <ImageIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                </div>
              </div>

              {/* Grid listings */}
              {filteredSections.length === 0 ? (
                <div className="text-center py-20 border border-dashed border-slate-850 rounded-3xl max-w-4xl mx-auto">
                  <ImageIcon className="w-12 h-12 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-300 font-bold font-mono text-sm">No gallery sections found matching filters.</p>
                  <p className="text-xs text-slate-500 mt-1">Try resetting filters or checking back again later.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {filteredSections.map(sec => {
                    const sectionImgs = images.filter(img => img.sectionId === sec.id && (img.status === 'approved' || isAdmin));
                    const rawCover = sec.coverImage || (sectionImgs[0]?.imageUrl);
                    const coverImgSrc = getSafeGalleryImageUrl(rawCover, sec.category, 0);
                    
                    return (
                      <div
                        key={sec.id}
                        onClick={() => {
                          setSelectedSectionId(sec.id);
                          setCurrentSlideIndex(0);
                        }}
                        className={`group rounded-3xl overflow-hidden border cursor-pointer transition-all duration-300 hover:-translate-y-1.5 shadow-xl hover:shadow-2xl flex flex-col justify-between ${
                          isDarkMode ? 'bg-slate-950 border-slate-850 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div>
                          {/* Cover preview image */}
                          <div className="aspect-video w-full overflow-hidden bg-slate-950 relative">
                            <img
                              src={coverImgSrc}
                              alt={sec.title}
                              onError={(e) => handleImageErrorFallback(e, sec.category, 0)}
                              loading="lazy"
                              className="w-full h-full object-cover transform group-hover:scale-103 transition-transform duration-500"
                            />
                            <div className="absolute top-4 left-4 flex gap-1.5 flex-wrap">
                              {sec.category && (
                                <span className="bg-black/75 backdrop-blur-md text-[10px] uppercase font-mono tracking-wider text-rose-500 px-3 py-1 rounded-full font-bold">
                                  {sec.category}
                                </span>
                              )}
                              {sec.status === 'draft' && (
                                <span className="bg-amber-500 text-slate-950 text-[9px] uppercase font-mono tracking-wider px-2 py-0.5 rounded-full font-bold">
                                  Admin Draft
                                </span>
                              )}
                            </div>
                            <div className="absolute bottom-4 right-4 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl text-[10px] font-mono text-white flex items-center space-x-1 border border-white/10 font-bold">
                              <Images className="w-3.5 h-3.5 text-rose-500" />
                              <span>{sectionImgs.length} Pictures</span>
                            </div>
                          </div>

                          {/* Info block */}
                          <div className="p-6 text-left space-y-2">
                            <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {safeFormatDate(sec.createdAt)}
                            </span>
                            <h3 className="font-display font-bold text-lg leading-snug group-hover:text-rose-500 transition-colors">
                              {sec.title}
                            </h3>
                            {sec.description && (
                              <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed whitespace-pre-line">
                                {sec.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-6 pb-6 pt-2 text-left">
                          <button className="text-xs font-bold text-rose-500 flex items-center space-x-1 hover:underline cursor-pointer">
                            <span>Open Gallery Section</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ==================== MULTI-PICTURE LIGHTBOX VIEWER ==================== */}
      {lightboxIndex !== null && activeSectionImages[lightboxIndex] && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-sm z-[200] flex flex-col justify-between p-4 transition-all animate-fadeIn">
          
          {/* Header Close & actions */}
          <div className="flex items-center justify-between text-white py-2 px-4">
            <span className="font-mono text-xs font-bold">
              {lightboxIndex + 1} of {activeSectionImages.length} Pictures
            </span>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setIsZoomed(!isZoomed)}
                className="p-2 rounded-full hover:bg-white/10 transition-colors text-slate-300 hover:text-white cursor-pointer"
                title="Zoom Toggle"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                onClick={closeLightbox}
                className="p-2 rounded-full hover:bg-white/10 transition-colors text-slate-300 hover:text-white cursor-pointer"
                title="Close Lightbox"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Main Large Image frame */}
          <div 
            className="flex-1 flex items-center justify-center relative overflow-hidden px-4"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => handleTouchEnd('lightbox')}
          >
            {/* Nav Left */}
            <button
              onClick={prevLightboxImage}
              className="absolute left-4 p-3 rounded-full bg-white/5 hover:bg-white/15 text-white transition-all z-10 cursor-pointer"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>

            {/* Core Image element */}
            <img
              src={getSafeGalleryImageUrl(activeSectionImages[lightboxIndex].imageUrl, activeSection?.category, lightboxIndex)}
              alt={activeSectionImages[lightboxIndex].altText || activeSectionImages[lightboxIndex].caption || "Full screen preview"}
              onError={(e) => handleImageErrorFallback(e, activeSection?.category, lightboxIndex)}
              className={`max-w-full max-h-[75vh] object-contain transition-all duration-350 select-none ${
                isZoomed ? 'scale-135 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
              }`}
              onClick={() => setIsZoomed(!isZoomed)}
            />

            {/* Nav Right */}
            <button
              onClick={nextLightboxImage}
              className="absolute right-4 p-3 rounded-full bg-white/5 hover:bg-white/15 text-white transition-all z-10 cursor-pointer"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>

          {/* Footer Caption & Meta info */}
          <div className="text-white max-w-3xl mx-auto py-6 px-4 space-y-1 text-center bg-black/40 rounded-2xl border border-white/5 w-full">
            <h4 className="font-display font-medium text-base text-rose-500">
              {activeSection?.title}
            </h4>
            {activeSectionImages[lightboxIndex].caption && (
              <p className="text-sm font-medium leading-relaxed">
                {activeSectionImages[lightboxIndex].caption}
              </p>
            )}
            {activeSectionImages[lightboxIndex].description && (
              <p className="text-xs text-slate-400">
                {activeSectionImages[lightboxIndex].description}
              </p>
            )}
            {activeSectionImages[lightboxIndex].uploadedBy && (
              <p className="text-[10px] text-slate-500 font-mono">
                Contributor: {activeSectionImages[lightboxIndex].uploadedBy} | Submitted: {safeFormatDate(activeSectionImages[lightboxIndex].createdAt)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== USER PICTURES UPLOAD MODAL ==================== */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-6 text-left relative shadow-2xl">
            <button
              onClick={() => {
                if (uploadingProgress.active) return;
                setIsUploadModalOpen(false);
                setUploadFiles([]);
                setUploadError(null);
                setUploadStatusMsg(null);
              }}
              className="absolute top-5 right-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-xl font-display font-medium text-white flex items-center gap-2">
                <Camera className="w-5 h-5 text-rose-500" />
                <span>Upload Pictures to Gallery</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">Submit beautiful moments for review and moderation by our team.</p>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Select target section */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">Gallery Event Section *</label>
                <select
                  required
                  value={uploadSectionId}
                  onChange={(e) => setUploadSectionId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="" disabled>-- Select Gallery Section --</option>
                  {sections.map(s => (
                    <option key={s.id} value={s.id}>{s.title}</option>
                  ))}
                </select>
              </div>

              {/* Optional Caption */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">Caption (Optional)</label>
                <input
                  type="text"
                  placeholder="Enter caption for these pictures..."
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              {/* Mobile friendly multi-file selection */}
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 font-bold mb-1.5">Select Images (PNG, JPG, WEBP) *</label>
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-800 hover:border-rose-500 rounded-2xl p-6 text-center cursor-pointer transition-all bg-slate-950/45 hover:bg-slate-950"
                >
                  <UploadCloud className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-300">Tap to browse files</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Supports multi-file select (1, 2, 4, 10, or 20+ images)</p>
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

              {/* Queue Previews */}
              {uploadFiles.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-mono uppercase text-slate-400 font-bold">Selected Files Queue ({uploadFiles.length})</p>
                  <div className="grid grid-cols-4 gap-2 max-h-[120px] overflow-y-auto p-1 bg-slate-950 rounded-xl border border-slate-850">
                    {uploadFiles.map((queueItem, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-slate-800 group">
                        <img src={queueItem.preview} className="w-full h-full object-cover" alt="preview" />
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

              {/* Status and Errors */}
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

              {/* Upload Progress bar */}
              {uploadingProgress.active && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Uploading {uploadingProgress.current} of {uploadingProgress.total} pictures...</span>
                    <span>{Math.round((uploadingProgress.current / uploadingProgress.total) * 100)}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div 
                      className="bg-gradient-to-r from-blue-600 to-rose-600 h-full transition-all duration-350"
                      style={{ width: `${(uploadingProgress.current / uploadingProgress.total) * 100}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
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
                  className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/10 disabled:opacity-50 active:scale-95 transition-all cursor-pointer"
                >
                  <span>Start Upload Queue</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );

  function handleNavigateToAdminGallery() {
    // Open admin dashboard specifically to Gallery Pictures section
    setSelectedSectionId(null);
    const dashboardTrigger = document.getElementById('admin-sidebar-gallery_pictures') || document.getElementById('nav-item-dashboard');
    if (dashboardTrigger) {
      dashboardTrigger.click();
    } else {
      window.location.href = '/dashboard';
    }
  }
};
