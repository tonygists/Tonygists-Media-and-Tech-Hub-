import type { GalleryImage, GallerySection, GalleryUploadSettings } from '../types';

export const DEFAULT_GALLERY_SETTINGS: GalleryUploadSettings = {
  id: 'default',
  userUploadsEnabled: false,
  moderationRequired: true,
  homepageMaxAlbums: 6,
  homepageMaxPictures: 8,
  showOnlyFeaturedAlbumsOnHomepage: false,
  showOnlyFeaturedPicturesOnHomepage: false,
  updatedAt: '',
};

export interface PublicGalleryAlbum extends GallerySection {
  imageCount: number;
  resolvedCoverImage: string;
}

export interface PublicGalleryShowcasePayload {
  settings: GalleryUploadSettings;
  albums: PublicGalleryAlbum[];
  allPublishedAlbums: PublicGalleryAlbum[];
  allPublishedAlbumsCount: number;
  images: GalleryImage[];
  totalImagesCount: number;
  hasMoreImages: boolean;
  categories: string[];
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeGallerySettings(raw?: Partial<GalleryUploadSettings> | null): GalleryUploadSettings {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    id: typeof source.id === 'string' && source.id.trim() ? source.id.trim() : 'default',
    userUploadsEnabled: source.userUploadsEnabled === true,
    moderationRequired: source.moderationRequired !== false,
    homepageMaxAlbums: clampInt(source.homepageMaxAlbums, 6, 1, 24),
    homepageMaxPictures: clampInt(source.homepageMaxPictures, 8, 1, 48),
    showOnlyFeaturedAlbumsOnHomepage: source.showOnlyFeaturedAlbumsOnHomepage === true,
    showOnlyFeaturedPicturesOnHomepage: source.showOnlyFeaturedPicturesOnHomepage === true,
    updatedAt: source.updatedAt || '',
  };
}

export function normalizeGalleryImageUrl(url?: string | null): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('javascript:')) return '';
  return trimmed;
}

export function isGallerySectionPublic(section?: Partial<GallerySection> | null): boolean {
  if (!section || typeof section !== 'object') return false;
  if (!section.id || !section.title) return false;
  return section.status === 'published';
}

export function isGalleryImagePublic(
  image?: Partial<GalleryImage> | null,
  publishedSectionIds?: Set<string>
): boolean {
  if (!image || typeof image !== 'object') return false;
  if (!image.id || !image.sectionId) return false;
  if (!normalizeGalleryImageUrl(image.imageUrl)) return false;
  if (image.status !== 'approved') return false;
  if (image.published === false) return false;
  if (publishedSectionIds && !publishedSectionIds.has(image.sectionId)) return false;
  return true;
}

function toTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string' || typeof value === 'number') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return Number((value as any).seconds || 0) * 1000;
  }
  return 0;
}

export function sortGallerySections<T extends Partial<GallerySection>>(sections: T[]): T[] {
  return [...sections].sort((a, b) => {
    const aFeat = a.featured === true ? 1 : 0;
    const bFeat = b.featured === true ? 1 : 0;
    if (aFeat !== bFeat) return bFeat - aFeat;

    const aOrder = aFeat && typeof a.featuredOrder === 'number'
      ? a.featuredOrder
      : (typeof a.displayOrder === 'number' ? a.displayOrder : 999);
    const bOrder = bFeat && typeof b.featuredOrder === 'number'
      ? b.featuredOrder
      : (typeof b.displayOrder === 'number' ? b.displayOrder : 999);
    if (aOrder !== bOrder) return aOrder - bOrder;

    return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
  });
}

export function sortGalleryImages<T extends Partial<GalleryImage>>(
  images: T[],
  prioritizeFeatured: boolean = true
): T[] {
  return [...images].sort((a, b) => {
    if (prioritizeFeatured) {
      const aFeat = a.featured === true ? 1 : 0;
      const bFeat = b.featured === true ? 1 : 0;
      if (aFeat !== bFeat) return bFeat - aFeat;
    }

    const aOrder = typeof a.displayOrder === 'number' ? a.displayOrder : 999;
    const bOrder = typeof b.displayOrder === 'number' ? b.displayOrder : 999;
    if (aOrder !== bOrder) return aOrder - bOrder;

    return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
  });
}

export function buildPublicGalleryShowcasePayload(params: {
  sections: GallerySection[];
  images: GalleryImage[];
  settings?: Partial<GalleryUploadSettings> | null;
  category?: string;
  sectionId?: string;
  limit?: number;
  offset?: number;
  homepageMode?: boolean;
}): PublicGalleryShowcasePayload {
  const settings = normalizeGallerySettings(params.settings);
  const homepageMode = params.homepageMode !== false;

  const publishedSections = sortGallerySections(
    (Array.isArray(params.sections) ? params.sections : []).filter(isGallerySectionPublic)
  );
  const publishedSectionIds = new Set(publishedSections.map((s) => s.id));
  const sectionById = new Map(publishedSections.map((s) => [s.id, s]));

  const allPublicImages = sortGalleryImages(
    (Array.isArray(params.images) ? params.images : []).filter((img) =>
      isGalleryImagePublic(img, publishedSectionIds)
    ),
    true
  );

  const countBySection = new Map<string, number>();
  const firstImageBySection = new Map<string, GalleryImage>();
  for (const img of allPublicImages) {
    countBySection.set(img.sectionId, (countBySection.get(img.sectionId) || 0) + 1);
    if (!firstImageBySection.has(img.sectionId)) {
      firstImageBySection.set(img.sectionId, img);
    }
  }

  const allPublishedAlbums: PublicGalleryAlbum[] = publishedSections.map((sec) => {
    const firstImg = firstImageBySection.get(sec.id);
    const resolvedCoverImage =
      normalizeGalleryImageUrl(sec.coverImage) ||
      normalizeGalleryImageUrl(firstImg?.thumbnailUrl || firstImg?.imageUrl);
    return {
      ...sec,
      imageCount: countBySection.get(sec.id) || 0,
      resolvedCoverImage,
    };
  });

  const categoryFilter = typeof params.category === 'string' ? params.category.trim() : '';
  const hasCategoryFilter = Boolean(categoryFilter && categoryFilter.toLowerCase() !== 'all');

  let albumsPool = allPublishedAlbums;
  if (homepageMode && settings.showOnlyFeaturedAlbumsOnHomepage) {
    albumsPool = albumsPool.filter((a) => a.featured === true);
  }
  if (hasCategoryFilter) {
    albumsPool = albumsPool.filter(
      (a) => (a.category || '').trim().toLowerCase() === categoryFilter.toLowerCase()
    );
  }

  const maxAlbums = homepageMode ? (settings.homepageMaxAlbums || 6) : albumsPool.length;
  const albums = albumsPool.slice(0, maxAlbums);

  let filteredImages = allPublicImages;
  if (params.sectionId) {
    filteredImages = filteredImages.filter((img) => img.sectionId === params.sectionId);
  }
  if (homepageMode && !params.sectionId && settings.showOnlyFeaturedPicturesOnHomepage) {
    filteredImages = filteredImages.filter((img) => img.featured === true);
  }
  if (hasCategoryFilter) {
    filteredImages = filteredImages.filter((img) => {
      const imgCat = (img.category || sectionById.get(img.sectionId)?.category || '').trim().toLowerCase();
      return imgCat === categoryFilter.toLowerCase();
    });
  }

  const offset = Math.max(0, Number(params.offset) || 0);
  const effectiveLimit =
    typeof params.limit === 'number' && params.limit > 0
      ? params.limit
      : homepageMode
        ? (settings.homepageMaxPictures || 8)
        : filteredImages.length;

  const slicedImages = effectiveLimit > 0 ? filteredImages.slice(offset, offset + effectiveLimit) : [];
  const hasMoreImages = offset + slicedImages.length < filteredImages.length;

  const categorySet = new Set<string>();
  for (const sec of allPublishedAlbums) {
    if (sec.category && sec.category.trim()) {
      categorySet.add(sec.category.trim());
    }
  }
  for (const img of allPublicImages) {
    if (img.category && img.category.trim()) {
      categorySet.add(img.category.trim());
    }
  }

  return {
    settings,
    albums,
    allPublishedAlbums,
    allPublishedAlbumsCount: allPublishedAlbums.length,
    images: slicedImages,
    totalImagesCount: filteredImages.length,
    hasMoreImages,
    categories: ['All', ...Array.from(categorySet)],
  };
}

export function slugifyGalleryTitle(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function sanitizeGallerySectionWritePayload(
  payload: any,
  existing?: GallerySection | null,
  actorEmail?: string
): { ok: true; section: GallerySection } | { ok: false; error: string } {
  const merged = { ...(existing || {}), ...(payload || {}) };
  const title = typeof merged.title === 'string' ? merged.title.trim() : '';
  const id = typeof merged.id === 'string' ? merged.id.trim() : '';
  if (!id || !title) {
    return { ok: false, error: 'Section id and title are required.' };
  }

  const now = new Date().toISOString();
  const allowedStyles = new Set([
    'grid',
    'carousel',
    '4-picture-grid',
    'masonry',
    'single-image',
    'slideshow',
  ]);
  const displayStyle = allowedStyles.has(String(merged.displayStyle))
    ? merged.displayStyle
    : 'grid';
  const status = merged.status === 'draft' ? 'draft' : 'published';
  const slug = slugifyGalleryTitle(merged.slug || title) || id;

  const section: GallerySection = {
    id,
    title,
    slug,
    description: typeof merged.description === 'string' ? merged.description : '',
    category: typeof merged.category === 'string' && merged.category.trim() ? merged.category.trim() : 'Events',
    coverImage: normalizeGalleryImageUrl(merged.coverImage),
    displayStyle,
    displayOrder: Number.isFinite(Number(merged.displayOrder)) ? Number(merged.displayOrder) : 10,
    featured: merged.featured === true,
    featuredOrder: Number.isFinite(Number(merged.featuredOrder))
      ? Number(merged.featuredOrder)
      : (Number.isFinite(Number(merged.displayOrder)) ? Number(merged.displayOrder) : 10),
    status,
    createdBy: merged.createdBy || actorEmail || 'admin@tonygists.name.ng',
    createdAt: existing?.createdAt || merged.createdAt || now,
    updatedAt: now,
  };

  return { ok: true, section };
}

export function sanitizeGalleryImageWritePayload(params: {
  payload: any;
  existing?: GalleryImage | null;
  isAdmin: boolean;
  settings?: Partial<GalleryUploadSettings> | null;
  section?: GallerySection | null;
}): { ok: true; image: GalleryImage } | { ok: false; status: number; error: string } {
  const { payload, existing, isAdmin, section } = params;
  const settings = normalizeGallerySettings(params.settings);
  const raw = payload && typeof payload === 'object' ? payload : {};

  if (!isAdmin) {
    if (!settings.userUploadsEnabled) {
      return { ok: false, status: 403, error: 'Community gallery uploads are currently disabled.' };
    }
    if (existing) {
      return { ok: false, status: 401, error: 'Unauthorized administrator access required to modify gallery items.' };
    }
    if (!section || section.status !== 'published') {
      return { ok: false, status: 400, error: 'Target gallery album must exist and be published.' };
    }
  }

  const merged = { ...(existing || {}), ...raw };
  const id = typeof merged.id === 'string' ? merged.id.trim() : '';
  const sectionId = typeof merged.sectionId === 'string' ? merged.sectionId.trim() : '';
  const imageUrl = normalizeGalleryImageUrl(merged.imageUrl);
  const thumbnailUrl = normalizeGalleryImageUrl(merged.thumbnailUrl) || imageUrl;

  if (!id || !imageUrl) {
    return { ok: false, status: 400, error: 'Image id and valid imageUrl are required.' };
  }
  if (!sectionId) {
    return { ok: false, status: 400, error: 'Image sectionId is required.' };
  }

  const now = new Date().toISOString();
  let status: 'pending' | 'approved' | 'rejected' = 'approved';
  let published = true;
  let featured = merged.featured === true;

  if (isAdmin) {
    status =
      merged.status === 'pending' || merged.status === 'rejected' || merged.status === 'approved'
        ? merged.status
        : 'approved';
    published = status === 'approved' ? merged.published !== false : false;
  } else {
    const needsModeration = settings.moderationRequired !== false;
    status = needsModeration ? 'pending' : 'approved';
    published = !needsModeration;
    featured = false;
  }

  const image: GalleryImage = {
    id,
    sectionId,
    imageUrl,
    thumbnailUrl,
    originalFilename: typeof merged.originalFilename === 'string' ? merged.originalFilename : '',
    caption: typeof merged.caption === 'string' ? merged.caption.slice(0, 400) : '',
    description: typeof merged.description === 'string' ? merged.description.slice(0, 1000) : undefined,
    altText: typeof merged.altText === 'string' ? merged.altText.slice(0, 250) : undefined,
    category: typeof merged.category === 'string' && merged.category.trim() ? merged.category.trim() : undefined,
    displayOrder: Number.isFinite(Number(merged.displayOrder)) ? Number(merged.displayOrder) : 10,
    featured,
    published,
    status,
    uploadedBy: typeof merged.uploadedBy === 'string' && merged.uploadedBy.trim() ? merged.uploadedBy.trim() : 'Contributor',
    uploadedByEmail: typeof merged.uploadedByEmail === 'string' ? merged.uploadedByEmail : undefined,
    createdAt: existing?.createdAt || merged.createdAt || now,
    updatedAt: now,
  };

  return { ok: true, image };
}
