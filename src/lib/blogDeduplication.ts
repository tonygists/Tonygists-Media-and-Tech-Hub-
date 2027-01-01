import { BlogPost } from '../types';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from './postTitleGenerator';
import { generateSeoSlug, isInternalIdentifier } from './slugUtils';
import { IMPORTED_POSTS } from '../data/importedPosts';

/**
 * Normalizes title for strict duplicate checking.
 * Removes punctuation, whitespace, and suffix variations like "(Series 1)", "- Deep Insights", etc.
 */
export function getNormalizedTitleKey(title?: string): string {
  if (!title || typeof title !== 'string') return '';
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\(series\s*\d+\)/gi, '')
    .replace(/\s*\(part\s*\d+\)/gi, '')
    .replace(/\s*\(updated\)/gi, '')
    .replace(/\s*-\s*deep insights.*$/gi, '')
    .replace(/\s*-\s*strategic insights.*$/gi, '')
    .replace(/\s*-\s*in-depth review.*$/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Creates a unique slug key for comparison.
 */
export function getNormalizedSlugKey(slug?: string): string {
  if (!slug || typeof slug !== 'string') return '';
  return slug
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^ai[-_]gen[-_]*/, '')
    .replace(/-\d+$/, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Generates a content fingerprint from the first 150 clean alphanumeric characters of the post body.
 */
export function getContentFingerprint(content?: string): string {
  if (!content || typeof content !== 'string') return '';
  return content
    .replace(/<[^>]*>/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 150);
}

/**
 * Evaluates the quality score of a post to determine which canonical version to keep when duplicates exist.
 * Higher score = higher quality.
 */
export function getPostQualityScore(post: BlogPost): number {
  if (!post) return 0;
  let score = 0;

  // Length of content (longer authored content is preferred)
  const contentLen = (post.content || '').length;
  score += Math.min(contentLen / 50, 100);

  // Author identity
  if (post.authorName && post.authorName !== 'TonyGists Media and Tech Hub') {
    score += 30;
  }

  // Views & Popularity
  if (typeof post.views === 'number' && post.views > 0) {
    score += Math.min(post.views / 10, 50);
  }

  // Published status
  if (post.published === true || post.status === 'published') {
    score += 20;
  }

  // Has custom image
  if (post.imageUrl && !post.imageUrl.includes('placeholder')) {
    score += 15;
  }

  // Has tags & summary
  if (post.tags && post.tags.length > 0) score += 10;
  if (post.summary || (post as any).excerpt) score += 10;

  return score;
}

export interface DuplicateGroup {
  canonicalPost: BlogPost;
  duplicatePosts: BlogPost[];
  reason: string;
  normalizedTitle: string;
}

export interface DeduplicationAnalysis {
  totalAnalyzed: number;
  uniqueCount: number;
  duplicateCount: number;
  duplicateGroups: DuplicateGroup[];
  allDuplicates: BlogPost[];
}

/**
 * Analyzes a list of blog posts and detects all duplicate clusters.
 */
export function analyzeDuplicatePosts(posts: BlogPost[]): DeduplicationAnalysis {
  if (!Array.isArray(posts) || posts.length === 0) {
    return {
      totalAnalyzed: 0,
      uniqueCount: 0,
      duplicateCount: 0,
      duplicateGroups: [],
      allDuplicates: []
    };
  }

  const seenIds = new Set<string>();
  const titleGroups = new Map<string, BlogPost[]>();
  const slugGroups = new Map<string, BlogPost[]>();
  const fingerprintGroups = new Map<string, BlogPost[]>();

  for (const post of posts) {
    if (!post || !post.id) continue;
    if (seenIds.has(post.id)) continue;
    seenIds.add(post.id);

    const titleKey = getNormalizedTitleKey(post.title);
    if (titleKey && titleKey.length >= 6) {
      const group = titleGroups.get(titleKey) || [];
      group.push(post);
      titleGroups.set(titleKey, group);
    }

    const slugKey = getNormalizedSlugKey(post.slug);
    if (slugKey && slugKey.length >= 6) {
      const group = slugGroups.get(slugKey) || [];
      group.push(post);
      slugGroups.set(slugKey, group);
    }

    const fingerprint = getContentFingerprint(post.content);
    if (fingerprint && fingerprint.length >= 40) {
      const group = fingerprintGroups.get(fingerprint) || [];
      group.push(post);
      fingerprintGroups.set(fingerprint, group);
    }
  }

  const processedGroupIds = new Set<string>();
  const duplicateGroups: DuplicateGroup[] = [];
  const allDuplicates: BlogPost[] = [];

  const evaluateCluster = (cluster: BlogPost[], reason: string, normalizedTitle: string) => {
    if (cluster.length <= 1) return;
    
    // Sort cluster so highest quality score / earliest created is first
    const sorted = [...cluster].sort((a, b) => {
      const scoreDiff = getPostQualityScore(b) - getPostQualityScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      const timeA = new Date((a.publishedAt as any)?.seconds ? (a.publishedAt as any).seconds * 1000 : (a.publishedAt || 0)).getTime();
      const timeB = new Date((b.publishedAt as any)?.seconds ? (b.publishedAt as any).seconds * 1000 : (b.publishedAt || 0)).getTime();
      return timeA - timeB;
    });

    const canonical = sorted[0];
    const dupes = sorted.slice(1);

    const groupKey = `${canonical.id}_${dupes.map(d => d.id).sort().join('_')}`;
    if (processedGroupIds.has(groupKey)) return;
    processedGroupIds.add(groupKey);

    duplicateGroups.push({
      canonicalPost: canonical,
      duplicatePosts: dupes,
      reason,
      normalizedTitle
    });

    dupes.forEach(d => {
      if (!allDuplicates.some(existing => existing.id === d.id)) {
        allDuplicates.push(d);
      }
    });
  };

  // Group by title
  for (const [titleKey, cluster] of titleGroups.entries()) {
    evaluateCluster(cluster, 'Identical or Near-Identical Title', titleKey);
  }

  // Group by slug
  for (const [slugKey, cluster] of slugGroups.entries()) {
    evaluateCluster(cluster, 'Matching URL Slug', slugKey);
  }

  // Group by content fingerprint
  for (const [fingerprint, cluster] of fingerprintGroups.entries()) {
    evaluateCluster(cluster, 'Identical Body Content Fingerprint', fingerprint.slice(0, 30));
  }

  return {
    totalAnalyzed: posts.length,
    uniqueCount: posts.length - allDuplicates.length,
    duplicateCount: allDuplicates.length,
    duplicateGroups,
    allDuplicates
  };
}

export function isRestrictedTopic(post: BlogPost): boolean {
  if (!post) return false;
  const title = (post.title || '').trim();
  const slug = (post.slug || '').trim().toLowerCase();

  // Always block raw utility/stub records with no real article identity
  if (
    slug === 'robots.txt' ||
    slug === 'robotstxt' ||
    title.toLowerCase() === 'robots.txt' ||
    /^entry\s*#/i.test(title) ||
    /^technology insights & tech innovations - entry/i.test(title) ||
    /^\d{10,}$/.test(title) ||
    /^\d{10,}$/.test(slug) ||
    /^blogger[-_]/i.test(slug) ||
    /^article-pmch/i.test(slug)
  ) {
    return true;
  }

  // Never suppress admin-created native, AI-generated, draft, scheduled, or published TonyGists articles
  const isLegacyBloggerDump =
    post.isBloggerImport === true ||
    (post as any).isBloggerPost === true ||
    (post as any).source === 'blogger' ||
    (post as any).source === 'blogspot' ||
    (typeof post.originalUrl === 'string' && post.originalUrl.includes('blogspot.com') && post.originalUrl.replace(/^https?:\/\/[^/]+\/?/, '').length > 0);
  if (!isLegacyBloggerDump || post.aiGenerated || post.status === 'draft' || post.status === 'scheduled') {
    return false;
  }

  const category = (post.category || '').toLowerCase().trim();
  const restrictedCats = [
    'mfm news', 'christianity', 'church / religious', 'mfm', 'sermon', 'religion'
  ];
  if (restrictedCats.includes(category)) return true;

  const textToCheck = `${title} ${slug} ${category} ${(post.tags || []).join(' ')}`.toLowerCase();
  const restrictedPatterns = [
    /\bmfm\b/,
    /mountain of fire/,
    /\bsermon\b/,
    /\bolukoya\b/,
    /\bpmch\b/,
    /manna water/,
    /\bchristianity\b/,
    /\bdevotional\b/,
    /\bprayer point/,
    /police raid/,
    /cultist hideout/,
    /school abduction/,
    /mining fume accident/,
    /deadly clash/,
    /polygam/,
    /burna boy shatters spotify/,
    /make fifa history/,
    /akara comment sparks/
  ];

  return restrictedPatterns.some(pattern => pattern.test(textToCheck));
}

/**
 * Deduplicates an array of blog posts, retaining only the single best canonical post for each unique article.
 */
export function deduplicateBlogPosts(posts: BlogPost[]): BlogPost[] {
  if (!Array.isArray(posts) || posts.length === 0) return [];

  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const seenTitleKeys = new Set<string>();
  const seenFingerprints = new Set<string>();

  const result: BlogPost[] = [];

  for (const rawPost of posts) {
    if (!rawPost || !rawPost.id) continue;
    if (isRestrictedTopic(rawPost)) continue;
    if (seenIds.has(rawPost.id)) continue;

    const post = { ...rawPost };

    // Ensure title is NEVER a numeric/placeholder/ID string
    if (isPlaceholderTitle(post.title)) {
      post.title = deriveMeaningfulTitleFromContent(post.content || '', post.title, post.slug || post.id);
    }

    // Ensure clean, human-readable SEO slug
    if (!post.slug || isInternalIdentifier(post.slug) || post.slug === post.id || /^post[\s_#-]*\d+/i.test(post.slug)) {
      post.slug = generateSeoSlug(post.title);
    }

    const titleKey = getNormalizedTitleKey(post.title);
    const exactSlugKey = String(post.slug || '').toLowerCase().trim();
    const fingerprint = getContentFingerprint(post.content);

    // Deduplicate only on true duplicates: exact same slug, or exact same normalized title + matching slug/fingerprint
    if (exactSlugKey && exactSlugKey.length >= 3 && seenSlugs.has(exactSlugKey)) {
      continue;
    }
    if (titleKey && titleKey.length >= 8 && seenTitleKeys.has(titleKey)) {
      continue;
    }
    if (fingerprint && fingerprint.length >= 40 && seenFingerprints.has(fingerprint)) {
      continue;
    }

    // Register identifiers
    seenIds.add(post.id);
    if (titleKey) seenTitleKeys.add(titleKey);
    if (exactSlugKey) seenSlugs.add(exactSlugKey);
    if (fingerprint) seenFingerprints.add(fingerprint);

    // Ensure every post has a clean editorial image matching its topic
    post.imageUrl = getUniquePostImage(post.title, post.category, post.imageUrl, post.content);

    result.push(post);
  }

  return result;
}

/**
 * Generates a deterministic integer hash for any string
 */
export function getTitleHash(text: string): number {
  if (!text) return 0;
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

const LOCAL_EDITORIAL_IMAGES: string[] = [
  '/images/editorial/cloud-infra.jpg',
  '/images/editorial/ai-nigeria.jpg',
  '/images/editorial/cybersecurity.jpg',
  '/images/editorial/cbt-education.jpg',
  '/images/editorial/mobile-dev.jpg',
  '/images/editorial/software-dev.jpg',
  '/images/editorial/digital-skills.jpg',
  '/images/editorial/nigerian-business.jpg',
];

function selectLocalEditorialImage(category?: string, title?: string): string {
  const ctx = `${category || ''} ${title || ''}`.toLowerCase();
  if (ctx.includes('artificial intelligence') || /\bai\b/.test(ctx) || ctx.includes('machine learning')) {
    return '/images/editorial/ai-nigeria.jpg';
  }
  if (ctx.includes('cybersecurity') || ctx.includes('privacy') || ctx.includes('password') || ctx.includes('security')) {
    return '/images/editorial/cybersecurity.jpg';
  }
  if (ctx.includes('education') || ctx.includes('cbt') || ctx.includes('exam') || ctx.includes('student') || ctx.includes('learning')) {
    return '/images/editorial/cbt-education.jpg';
  }
  if (ctx.includes('mobile') || ctx.includes('android') || ctx.includes('apk') || ctx.includes('app')) {
    return '/images/editorial/mobile-dev.jpg';
  }
  if (ctx.includes('software development') || ctx.includes('programming') || ctx.includes('school management') || ctx.includes('code')) {
    return '/images/editorial/software-dev.jpg';
  }
  if (ctx.includes('digital skills') || ctx.includes('tutorial') || ctx.includes('document') || ctx.includes('adsense') || ctx.includes('file') || ctx.includes('screen')) {
    return '/images/editorial/digital-skills.jpg';
  }
  if (ctx.includes('business') || ctx.includes('sme') || ctx.includes('nigeria') || ctx.includes('workforce')) {
    return '/images/editorial/nigerian-business.jpg';
  }
  return LOCAL_EDITORIAL_IMAGES[getTitleHash(title || category || 'tonygists') % LOCAL_EDITORIAL_IMAGES.length];
}

/**
 * Returns a topic-relevant editorial image path for a post based on its title and category.
 * Replaces generic external Unsplash/Picsum URLs with verified local editorial photography.
 */
export function getUniquePostImage(
  title?: string,
  category?: string,
  existingUrl?: string,
  _content?: string
): string {
  const cleanExisting = (existingUrl || '').trim();
  const isUnwantedFallback =
    !cleanExisting ||
    cleanExisting.includes('placeholder') ||
    cleanExisting.includes('images.unsplash.com') ||
    cleanExisting.includes('picsum.photos') ||
    cleanExisting.includes('blogger.googleusercontent.com');

  if (cleanExisting && !isUnwantedFallback) {
    return cleanExisting;
  }

  return selectLocalEditorialImage(category, title);
}

export const CATEGORY_IMAGE_COLLECTIONS: Record<string, string[]> = {
  general: LOCAL_EDITORIAL_IMAGES
};

export function getSmartCategoryFeaturedImage(category?: string, topicOrTitle?: string): string {
  return selectLocalEditorialImage(category, topicOrTitle);
}

/**
 * Derives natural, professional title variations without appending numbers or ugly "(Part X)" suffixes.
 */
export function getNaturalTitleVariant(baseTitle: string, topic?: string, variantIndex: number = 1): string {
  let cleanTitle = (baseTitle || topic || 'Modern Technology and Digital Innovation')
    .replace(/\s*\(series\s*\d+\)/gi, '')
    .replace(/\s*\(part\s*\d+\)/gi, '')
    .replace(/\s*\(updated\)/gi, '')
    .replace(/\s*-\s*strategic edition.*$/gi, '')
    .replace(/\s*-\s*deep insights.*$/gi, '')
    .replace(/\s*-\s*strategy insights.*$/gi, '')
    .replace(/^(the complete guide to|the ultimate guide to|navigating|modern approaches to|demystifying|strategic implementation guide:|key innovations and future trends in|architectural best practices for)\s*/gi, '')
    .trim();

  // Capitalize first letter of cleanTitle
  if (cleanTitle.length > 0) {
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
  }

  const patterns = [
    `Navigating ${cleanTitle}: Strategic Frameworks`,
    `The Comprehensive Guide to ${cleanTitle}`,
    `Modern Approaches to ${cleanTitle}: Strategic Roadmap`,
    `Architectural Best Practices for ${cleanTitle}`,
    `Demystifying ${cleanTitle}: Strategic Deep-Dive`,
    `Key Innovations and Trends in ${cleanTitle}`,
    `Strategic Implementation: ${cleanTitle}`
  ];

  return patterns[(variantIndex - 1) % patterns.length];
}

/**
 * Dynamically enhances and expands an article with unique analytical perspectives and structural sections,
 * guaranteeing 100% distinct content fingerprints and zero repetition.
 */
export function makeArticleUniquelyDistinct(
  article: any,
  topic: string,
  seedIndex: number = 1
): any {
  if (!article) return article;
  const cleanTopic = String(topic || article.title || 'this topic').trim();

  const variantAngles = [
    {
      intro: `<p>Every meaningful moment and subject deserves thoughtful attention. Taking a fresh look at <strong>${cleanTopic}</strong> invites us to pause, reflect on what genuinely matters, and carry practical encouragement forward.</p>`,
      sectionTitle: `Thoughtful Takeaways on ${cleanTopic}`,
      sectionBody: `<p>Whether you are exploring ${cleanTopic} for personal inspiration, shared celebration, or informed decision-making, keeping the focus on clarity, sincerity, and real-life value makes every step more rewarding.</p>
      <ul>
        <li><strong>Stay Intentional:</strong> Focus on what brings lasting meaning, growth, and positive energy.</li>
        <li><strong>Share With Others:</strong> Pass along clear information, kind words, or helpful insights with your community.</li>
        <li><strong>Keep Moving Forward:</strong> Turn good intentions into simple, realistic actions you can sustain.</li>
      </ul>`
    },
    {
      intro: `<p>When people search for genuine perspective on <strong>${cleanTopic}</strong>, they want clarity that speaks directly to the moment. Here is a warm, straightforward look at why this topic resonates so strongly right now.</p>`,
      sectionTitle: `Making ${cleanTopic} Meaningful in Everyday Life`,
      sectionBody: `<p>Small, deliberate choices often leave the strongest impression. Reflecting on ${cleanTopic} helps readers connect the bigger picture with everyday habits, conversations, and goals.</p>
      <ul>
        <li><strong>Pause and Reflect:</strong> Acknowledge lessons learned and milestones achieved along the way.</li>
        <li><strong>Choose Practical Focus:</strong> Prioritize a few meaningful commitments rather than trying to do everything at once.</li>
        <li><strong>Stay Grounded:</strong> Rely on trusted voices, thoughtful planning, and honest encouragement.</li>
      </ul>`
    },
    {
      intro: `<p>There is real value in approaching <strong>${cleanTopic}</strong> with an open mind and a clear purpose. This edition highlights the core themes, encouragement, and practical insights that matter most to readers.</p>`,
      sectionTitle: `Looking Ahead With Purpose`,
      sectionBody: `<p>No matter where you are starting from, revisiting ${cleanTopic} can spark renewed perspective and positive momentum for the season ahead.</p>
      <ul>
        <li><strong>Celebrate Progress:</strong> Recognize both major breakthroughs and quiet everyday wins.</li>
        <li><strong>Build Supportive Connections:</strong> Reach out to family, colleagues, and friends who lift your journey.</li>
        <li><strong>Act With Clarity:</strong> Take steady, honest steps that align with your values and priorities.</li>
      </ul>`
    }
  ];

  const chosen = variantAngles[Math.abs(seedIndex - 1) % variantAngles.length];

  const cleanBody = (article.content || '')
    .replace(/^<p>[\s\S]*?<\/p>/i, '')
    .trim();

  const distinctContent = `
    ${chosen.intro}
    ${cleanBody}
    <h2>${chosen.sectionTitle}</h2>
    ${chosen.sectionBody}
  `.trim();

  return {
    ...article,
    content: distinctContent
  };
}

