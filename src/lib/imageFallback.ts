import React from 'react';

/**
 * Image Fallback and Compression Utilities
 * Ensures media photos (such as NYSC pictures, event photos, CBT center setups)
 * are permanently resilient against container reboots and always load seamlessly.
 */

export const NYSC_FALLBACK_IMAGES: string[] = [
  '/images/editorial/nigerian-business.jpg',
  '/images/editorial/cbt-education.jpg',
  '/images/editorial/digital-skills.jpg',
  '/images/editorial/cloud-infra.jpg',
  '/images/editorial/software-dev.jpg'
];

export const TECH_EVENT_FALLBACK_IMAGES: string[] = [
  '/images/editorial/cloud-infra.jpg',
  '/images/editorial/software-dev.jpg',
  '/images/editorial/ai-nigeria.jpg',
  '/images/editorial/cybersecurity.jpg',
  '/images/editorial/mobile-dev.jpg',
  '/images/editorial/digital-skills.jpg',
  '/images/editorial/nigerian-business.jpg',
  '/images/editorial/cbt-education.jpg'
];

/**
 * Returns a guaranteed valid image URL, preserving any user-uploaded image URL (including data URIs and local server URLs)
 * and only providing a themed fallback placeholder if no image URL is provided.
 */
export function getSafeGalleryImageUrl(url?: string, category?: string, index: number = 0): string {
  if (!url || url.trim() === '') {
    if (category && category.toLowerCase().includes('nysc')) {
      return NYSC_FALLBACK_IMAGES[index % NYSC_FALLBACK_IMAGES.length];
    }
    return TECH_EVENT_FALLBACK_IMAGES[index % TECH_EVENT_FALLBACK_IMAGES.length];
  }

  // Always return the user's actual uploaded URL / data URL without replacing it
  return url;
}

/**
 * Image error handler that replaces broken image source on the fly
 */
export function handleImageErrorFallback(
  e: React.SyntheticEvent<HTMLImageElement, Event>,
  category?: string,
  index: number = 0
) {
  const target = e.currentTarget;
  const isNYSC = (category && category.toLowerCase().includes('nysc')) || (target.alt && target.alt.toLowerCase().includes('nysc')) || target.src.toLowerCase().includes('dsc_');
  const pool = isNYSC ? NYSC_FALLBACK_IMAGES : TECH_EVENT_FALLBACK_IMAGES;
  const fallback = pool[index % pool.length];
  if (target.src !== fallback) {
    target.src = fallback;
  }
}

/**
 * Compresses an image file client-side into a lightweight WebP/JPEG Data URL
 * suitable for permanent Firestore document storage without relying on container disk.
 */
export async function compressImageFile(file: File, maxWidth: number = 1000, quality: number = 0.75): Promise<string> {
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
      img.onerror = () => resolve(e.target?.result as string || '');
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}
