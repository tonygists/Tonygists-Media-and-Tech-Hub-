import React from 'react';

/**
 * Image Fallback and Compression Utilities
 * Ensures media photos (such as NYSC pictures, event photos, CBT center setups)
 * are permanently resilient against container reboots and always load seamlessly.
 */

export const NYSC_FALLBACK_IMAGES: string[] = [
  'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1531545514256-b1400bc00f31?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1527529482837-4698179dc6ce?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517048676732-d65bc937f952?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544717305-2782549b5136?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1526976668912-1a811878dd37?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1560523159-4a9692d222ef?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507537297725-24a1c029d3ca?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1511578314322-379afb476865?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=1000&auto=format&fit=crop&q=80'
];

export const TECH_EVENT_FALLBACK_IMAGES: string[] = [
  'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1000&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=1000&auto=format&fit=crop&q=80'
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
