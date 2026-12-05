import React from 'react';
import { normalizeGalleryImageUrl } from './galleryHelpers';

/**
 * Gallery Image & Compression Utilities
 * Preserves actual user/admin uploaded URLs and never injects unrelated stock/editorial placeholder photos.
 */

export function getSafeGalleryImageUrl(url?: string, _category?: string, _index: number = 0): string {
  return normalizeGalleryImageUrl(url);
}

/**
 * Safely hides broken image elements without substituting fake placeholder photos,
 * allowing parent containers to reveal clean styled fallback frames.
 */
export function handleImageErrorFallback(
  e: React.SyntheticEvent<HTMLImageElement, Event>,
  _category?: string,
  _index: number = 0
) {
  const target = e.currentTarget;
  target.dataset.imageError = 'true';
  target.style.display = 'none';
}

/**
 * Compresses an image file client-side into a lightweight JPEG Data URL
 * suitable for fast upload and responsive display.
 */
export async function compressImageFile(file: File, maxWidth: number = 1000, quality: number = 0.78): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => resolve((e.target?.result as string) || '');
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}
