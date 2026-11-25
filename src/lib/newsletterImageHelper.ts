import { fetchAdminApi } from './db';

export type EmailImageStatus = 'uploading' | 'uploaded' | 'embedded' | 'failed';

export interface NewsletterEmailImageItem {
  id: string;
  cid?: string;
  url: string;
  publicUrl?: string;
  relativeUrl?: string;
  localPreviewUrl?: string;
  filename: string;
  size?: string;
  r2Key?: string;
  mimeType?: string;
  status: EmailImageStatus;
  error?: string;
  /** Retained strictly in-memory for retrying failed uploads without re-picking */
  _retryFile?: File;
}

const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
]);

export const MAX_NEWSLETTER_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function formatNewsletterImageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`;
}

export function inferCanonicalImageMimeType(file: Pick<File, 'name' | 'type'>): string {
  const rawType = String(file.type || '').trim().toLowerCase();
  if (rawType === 'image/jpg' || rawType === 'image/pjpeg' || rawType === 'image/jpeg') {
    return 'image/jpeg';
  }
  if (rawType === 'image/png') return 'image/png';
  if (rawType === 'image/webp') return 'image/webp';

  const ext = String(file.name || '').trim().toLowerCase().split('.').pop() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return rawType;
}

export function validateNewsletterImageFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): { valid: boolean; mimeType: string; error?: string } {
  const filename = String(file?.name || '').trim();
  const ext = filename.toLowerCase().includes('.') ? filename.toLowerCase().split('.').pop() || '' : '';
  const canonicalMime = inferCanonicalImageMimeType(file);

  const mimeOk = ALLOWED_IMAGE_MIME_TYPES.has(canonicalMime);
  const extOk = ext ? ALLOWED_IMAGE_EXTENSIONS.has(ext) : false;

  // Accept if MIME is supported AND (if extension is present, extension is also supported),
  // or if browser omitted MIME (common on Android file pickers) and extension is supported.
  const isSupported =
    (mimeOk && (!ext || extOk)) ||
    (!file.type && extOk);

  if (!isSupported) {
    return {
      valid: false,
      mimeType: canonicalMime || 'application/octet-stream',
      error: `"${filename || 'File'}" is not a supported image format. Supported formats: JPG, JPEG, PNG, WEBP.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      mimeType: canonicalMime,
      error: `"${filename}" appears empty (0 bytes).`,
    };
  }

  if (file.size > MAX_NEWSLETTER_IMAGE_BYTES) {
    return {
      valid: false,
      mimeType: canonicalMime,
      error: `Image "${filename}" exceeds the 10 MB upload limit (${formatNewsletterImageSize(file.size)}).`,
    };
  }

  return { valid: true, mimeType: canonicalMime };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      if (!res || !res.includes('base64,')) {
        reject(new Error(`Could not encode "${file.name}" as base64 image data.`));
        return;
      }
      resolve(res);
    };
    reader.onerror = () => reject(new Error(`Failed to read image file "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export function resolveReachableUploadUrl(rawUrl: string, relativeUrl?: string): string {
  const trimmedRaw = String(rawUrl || '').trim();
  const trimmedRel = String(relativeUrl || '').trim();
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';

  if (trimmedRaw.startsWith('http://') || trimmedRaw.startsWith('https://')) {
    return trimmedRaw;
  }
  if (trimmedRaw.startsWith('/')) {
    return origin ? `${origin}${trimmedRaw}` : trimmedRaw;
  }
  if (trimmedRel.startsWith('/')) {
    return origin ? `${origin}${trimmedRel}` : trimmedRel;
  }
  return trimmedRaw;
}

export async function uploadNewsletterImageAsset(file: File): Promise<{
  url: string;
  relativeUrl?: string;
  r2Key?: string;
  mimeType: string;
}> {
  const validation = validateNewsletterImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Unsupported image file.');
  }

  const base64Content = await readFileAsDataUrl(file);
  const res = await fetchAdminApi('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      name: file.name,
      type: validation.mimeType,
      folder: 'uploads',
      content: base64Content,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || (!data?.url && !data?.relativeUrl)) {
    throw new Error(data?.error || `Image upload failed (HTTP ${res.status}).`);
  }

  const resolvedUrl = resolveReachableUploadUrl(data.url || '', data.relativeUrl || '');
  if (!resolvedUrl || resolvedUrl.startsWith('blob:')) {
    throw new Error('Server returned an invalid or temporary image URL.');
  }

  return {
    url: resolvedUrl,
    relativeUrl: data.relativeUrl || undefined,
    r2Key: data.r2Key || data.r2ObjectKey || undefined,
    mimeType: data.mimeType || validation.mimeType,
  };
}

export function normalizePersistedEmailImages(rawImages: any): NewsletterEmailImageItem[] {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .filter(Boolean)
    .map((img: any, idx: number) => {
      const url = String(img.url || img.publicUrl || '').trim();
      const hasValidPermanentUrl =
        Boolean(url) && !url.startsWith('blob:') && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/') || url.startsWith('data:image/'));
      return {
        id: String(img.id || `img_${idx + 1}`),
        cid: img.cid ? String(img.cid) : undefined,
        url,
        publicUrl: img.publicUrl ? String(img.publicUrl) : url,
        relativeUrl: img.relativeUrl ? String(img.relativeUrl) : undefined,
        filename: String(img.filename || `image_${idx + 1}.jpg`),
        size: img.size ? String(img.size) : '',
        r2Key: img.r2Key ? String(img.r2Key) : undefined,
        mimeType: img.mimeType ? String(img.mimeType) : undefined,
        status: hasValidPermanentUrl
          ? (img.status === 'embedded' ? 'embedded' : 'uploaded')
          : 'failed',
        error: hasValidPermanentUrl ? undefined : 'Image URL missing or expired. Click Retry to re-upload.',
      };
    });
}

export function serializeEmailImagesForPayload(images: NewsletterEmailImageItem[]): Array<{
  id: string;
  cid?: string;
  url: string;
  publicUrl?: string;
  relativeUrl?: string;
  filename: string;
  size?: string;
  r2Key?: string;
  mimeType?: string;
  status: EmailImageStatus;
}> {
  return (images || [])
    .filter((img) => img && img.status !== 'failed' && img.status !== 'uploading' && img.url && !img.url.startsWith('blob:'))
    .map((img) => ({
      id: img.id,
      ...(img.cid ? { cid: img.cid } : {}),
      url: img.url,
      publicUrl: img.publicUrl || img.url,
      ...(img.relativeUrl ? { relativeUrl: img.relativeUrl } : {}),
      filename: img.filename,
      ...(img.size ? { size: img.size } : {}),
      ...(img.r2Key ? { r2Key: img.r2Key } : {}),
      ...(img.mimeType ? { mimeType: img.mimeType } : {}),
      status: img.status === 'embedded' ? 'embedded' : 'uploaded',
    }));
}

/**
 * Strips any <img> (or wrapping block if it only held that image) referencing the
 * removed image URL, relative path, r2Key, or CID from HTML newsletter content.
 */
export function removeEmailImageReferencesFromHtml(
  html: string,
  img: Pick<NewsletterEmailImageItem, 'url' | 'publicUrl' | 'relativeUrl' | 'r2Key' | 'cid'>
): string {
  if (!html || typeof html !== 'string') return '';
  const needles = [
    img.url,
    img.publicUrl,
    img.relativeUrl,
    img.r2Key ? `/${img.r2Key}` : '',
    img.cid ? `cid:${img.cid}` : '',
  ]
    .map((s) => String(s || '').trim())
    .filter((s) => s.length >= 6);

  if (needles.length === 0) return html;

  let out = html;
  for (const needle of needles) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Remove wrapping <p|div> that solely contains the matching <img ...>
    out = out.replace(
      new RegExp(`<\\s*(p|div)[^>]*>\\s*<img[^>]*src=["'][^"']*${escaped}[^"']*["'][^>]*>\\s*<\\/\\s*\\1\\s*>`, 'gi'),
      ''
    );
    // Remove standalone <img ...> tags referencing the removed image
    out = out.replace(
      new RegExp(`<img[^>]*src=["'][^"']*${escaped}[^"']*["'][^>]*>`, 'gi'),
      ''
    );
  }
  return out.trim();
}
