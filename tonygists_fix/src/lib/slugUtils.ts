/**
 * SEO-Friendly Slug Utilities for TonyGists Media & Tech Hub
 * Ensures all blog posts use clean, human-readable, SEO-optimized permalinks
 * and completely eliminates ai_gen_*, database IDs, UUIDs, and random hashes from public URLs.
 */

/**
 * Generates a clean, SEO-friendly slug from an article title.
 * 
 * Rules:
 * 1. Convert to lowercase
 * 2. Transliterate accents/diacritics
 * 3. Replace punctuation and special characters with spaces/hyphens
 * 4. Replace spaces and consecutive hyphens with a single hyphen
 * 5. Strip leading and trailing hyphens
 * 6. Strip any inadvertent ai_gen_* prefixes
 * 7. Enforce uniqueness if a list of existing slugs is provided
 */
export function generateSeoSlug(title: string, existingSlugs?: (string | undefined)[] | Set<string>): string {
  if (!title || typeof title !== 'string') {
    title = 'article';
  }

  let slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove accent marks
    .replace(/[^a-z0-9\s-]/g, '') // remove special chars/punctuation
    .replace(/[\s_]+/g, '-') // spaces and underscores to hyphens
    .replace(/-+/g, '-') // collapse multiple hyphens
    .replace(/^-+|-+$/g, ''); // trim hyphens

  // Remove any ai_gen prefixes or internal ID remnants
  slug = slug.replace(/^ai[-_]gen[-_]*/, '').replace(/^-+|-+$/g, '');

  if (!slug) {
    slug = 'article';
  }

  // Ensure uniqueness
  if (existingSlugs) {
    const slugSet = Array.isArray(existingSlugs)
      ? new Set(existingSlugs.filter(Boolean) as string[])
      : existingSlugs;

    let candidate = slug;
    let counter = 2;
    while (slugSet.has(candidate)) {
      candidate = `${slug}-${counter}`;
      counter++;
    }
    slug = candidate;
  }

  return slug;
}

/**
 * Checks if a given string looks like an internal/ai_gen identifier rather than a clean slug.
 */
export function isInternalIdentifier(slugOrId?: string | null): boolean {
  if (!slugOrId) return false;
  const s = slugOrId.toLowerCase();
  return (
    s.startsWith('ai_gen_') ||
    s.startsWith('ai-gen-') ||
    s.startsWith('imported_ai_gen') ||
    s.startsWith('post-ai_gen') ||
    /^post_\d+_[a-z0-9]+$/i.test(s) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  );
}

/**
 * Sanitizes an existing or manually entered slug to ensure it conforms to SEO standards.
 */
export function sanitizeSlug(inputSlug: string, fallbackTitle?: string): string {
  if (!inputSlug || isInternalIdentifier(inputSlug)) {
    return generateSeoSlug(fallbackTitle || 'article');
  }

  let slug = inputSlug
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  slug = slug.replace(/^ai[-_]gen[-_]*/, '').replace(/^-+|-+$/g, '');

  if (!slug) {
    return generateSeoSlug(fallbackTitle || 'article');
  }

  return slug;
}
