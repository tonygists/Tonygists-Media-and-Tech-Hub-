/**
 * TonyGists Media & Tech Hub — Unified SEO, Open Graph & Social Preview Engine
 *
 * Pure TypeScript, zero Node.js `fs` dependencies so it runs identically in:
 *  - Express server (`server.ts`)
 *  - Cloudflare Worker (`worker.ts`)
 *  - Cloudflare Pages Middleware (`functions/_middleware.ts`)
 *  - React Browser SPA (`src/App.tsx`, `src/components/views/BlogView.tsx`)
 */

import { TONY_ODIJIE_AUTHOR } from '../data/authorData';
import { MASTER_BLOG_CATEGORIES, getCategorySlug } from './blogAutomation';
import { getSmartCategoryFeaturedImage } from './blogDeduplicationCore';

export const CANONICAL_ORIGIN = 'https://www.tonygists.name.ng';
export const SITE_NAME = 'TonyGists Media & Tech Hub';
export const SITE_TAGLINE = 'Technology, AI, Software & EdTech';
export const DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/images/og/tonygists-og-default.jpg`;
export const DEFAULT_AUTHOR_OG_IMAGE = `${CANONICAL_ORIGIN}/images/og/tony-odijie-og.jpg`;
export const DEFAULT_LOGO_IMAGE = `${CANONICAL_ORIGIN}/favicon.png`;

export const HOMEPAGE_SEO = {
  title: 'TonyGists Media & Tech Hub | Technology, AI, Software & EdTech',
  description:
    'Practical technology guides, artificial intelligence analysis, software engineering insights, digital innovation and educational technology.',
  keywords:
    'Tonygists Media and Tech Hub, TonyGists, software development company, web development services, mobile app development, CBT examination software, educational technology solutions, school management systems, digital media and technology, business technology solutions, digital innovation company in Nigeria',
};

export const TONY_ODIJIE_SEO = {
  title: 'Tony Odijie | TonyGists Media & Tech Hub',
  description:
    "Discover Tony Odijie's profile, technology insights, articles and contributions to TonyGists Media & Tech Hub.",
};

export interface SeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogType: 'website' | 'article' | 'profile';
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogImageAlt: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogImageType?: string;
  ogUrl: string;
  ogSiteName: string;
  ogLocale: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  twitterImageAlt: string;
  robots: string;
  author?: string;
  article?: {
    publishedTime?: string;
    modifiedTime?: string;
    author?: string;
    section?: string;
    tags?: string[];
  };
  profile?: {
    firstName?: string;
    lastName?: string;
    username?: string;
  };
  jsonLd: Record<string, any>;
}

export interface SeoResolutionContext {
  pathname: string;
  search?: string;
  siteSettings?: any | null;
  posts?: any[];
  members?: any[];
  services?: any[];
  products?: any[];
  post?: any | null;
  service?: any | null;
  product?: any | null;
  tabHint?: string;
  selectedItemId?: string | null;
  selectedPostId?: string | null;
}

const STATIC_PAGE_SEO: Record<string, { title: string; description: string; image?: string; pageType?: string; canonicalPath?: string }> = {
  '/blog': {
    title: 'Editorial Journal — Technology, AI & Software | TonyGists',
    description:
      'In-depth technology guides, artificial intelligence analysis, software engineering tutorials, cybersecurity briefings, and EdTech insights from TonyGists Media & Tech Hub.',
    image: `${CANONICAL_ORIGIN}/images/editorial/software-dev.jpg`,
    pageType: 'CollectionPage',
    canonicalPath: '/blog',
  },
  '/about': {
    title: 'About Us | TonyGists Media & Tech Hub',
    description:
      'Learn about Tonygists Media and Tech Hub — our vision, mission, core values, software engineering services, educational technology solutions, and digital product ecosystem.',
    pageType: 'AboutPage',
    canonicalPath: '/about',
  },
  '/contact': {
    title: 'Contact Us | TonyGists Media & Tech Hub',
    description:
      'Contact Tonygists Media and Tech Hub in Lagos, Nigeria for software development, web and mobile solutions, CBT systems, school management software, and digital media inquiries.',
    pageType: 'ContactPage',
    canonicalPath: '/contact',
  },
  '/services': {
    title: 'Tech Services & Digital Solutions | TonyGists Media & Tech Hub',
    description:
      'Explore software engineering, web development services, mobile app development, CBT examination software, school management systems, AI solutions, and business automation by Tonygists Media and Tech Hub.',
    image: `${CANONICAL_ORIGIN}/images/editorial/software-dev.jpg`,
    canonicalPath: '/services',
  },
  '/products': {
    title: 'Digital Products & Platforms | TonyGists Media & Tech Hub',
    description:
      'Explore digital products and platforms from Tonygists Media and Tech Hub across education, communication, productivity, mobile applications, and digital services.',
    image: `${CANONICAL_ORIGIN}/images/editorial/mobile-dev.jpg`,
    canonicalPath: '/products',
  },
  '/smart-test-hub': {
    title: 'TonyGists Smart Test Hub | Interactive CBT Practice',
    description:
      'Practice timed Computer-Based Tests (CBT) for JAMB UTME, WAEC, NECO, and institutional aptitude assessments on TonyGists Smart Test Hub.',
    image: `${CANONICAL_ORIGIN}/images/editorial/cbt-education.jpg`,
    canonicalPath: '/smart-test-hub',
  },
  '/downloads': {
    title: 'Software Downloads & Android Utilities | TonyGists',
    description:
      'Download official TonyGists desktop utilities, CBT packages, and Android applications.',
    image: `${CANONICAL_ORIGIN}/images/editorial/mobile-dev.jpg`,
    canonicalPath: '/downloads',
  },
  '/gallery-pictures': {
    title: 'Gallery Pictures & Moments | TonyGists Media & Tech Hub',
    description:
      'Explore memorable moments, events, activities, product interfaces, achievements, and experiences from the TonyGists community.',
    canonicalPath: '/gallery-pictures',
  },
  '/research': {
    title: 'Technical Research & Systems Architecture | TonyGists',
    description:
      'Field notes on cybersecurity, offline LAN assessment systems, and Nigerian digital education infrastructure from TonyGists Media & Tech Hub.',
    image: `${CANONICAL_ORIGIN}/images/editorial/cloud-infra.jpg`,
    canonicalPath: '/research',
  },
  '/tonygists-mail': {
    title: 'TonyGists Mail | Webmail & Communication Portal',
    description:
      'Access TonyGists Mail for organization email, team communication, and productivity workflows from any device.',
    canonicalPath: '/tonygists-mail',
  },
  '/donations-payment': {
    title: 'Donations & Payment Portal | TonyGists Media & Tech Hub',
    description:
      'Support TonyGists Media & Tech Hub and help sustain independent educational resources, CBT utilities, and open technical publishing.',
    canonicalPath: '/donations-payment',
  },
  '/rss': {
    title: 'Editorial Feed & Updates | TonyGists Media & Tech Hub',
    description: 'Follow recent TonyGists technology briefings, tutorials, and software releases.',
    canonicalPath: '/rss',
  },
  '/portfolio': {
    title: 'Project Portfolio & Case Studies | TonyGists Media & Tech Hub',
    description:
      'View web platforms, mobile applications, CBT examination hubs, and enterprise digital solutions engineered by TonyGists Media & Tech Hub.',
    image: `${CANONICAL_ORIGIN}/images/editorial/software-dev.jpg`,
    canonicalPath: '/portfolio',
  },
  '/certifications': {
    title: 'Certifications & Credentials | TonyGists Media & Tech Hub',
    description:
      'Explore verified software engineering, systems administration, cloud, and cybersecurity credentials awarded to Tony Odijie and TonyGists.',
    image: `${CANONICAL_ORIGIN}/images/editorial/cybersecurity.jpg`,
    canonicalPath: '/certifications',
  },
  '/certificates': {
    title: 'MFM Certificate Verification Portal | Digital Innovation Department',
    description:
      'Verify official Training Certificates issued by Mountain of Fire and Miracles Ministries (MFM) International Headquarters, Digital Innovation Department.',
    image: `${CANONICAL_ORIGIN}/images/editorial/cybersecurity.jpg`,
    canonicalPath: '/certificates',
  },
  '/community-guidelines': {
    title: 'Community Guidelines | TonyGists Media & Tech Hub',
    description:
      'Community standards for safety, respect, authenticity, privacy, and responsible technical discussions across TonyGists.',
    canonicalPath: '/community-guidelines',
  },
  '/services/tonygists-money-transfer': {
    title: 'Fintech & Payment Integration Solutions | TonyGists',
    description:
      'Payment workflow, virtual account, and institutional billing integration services from TonyGists Media & Tech Hub.',
    canonicalPath: '/services/tonygists-money-transfer',
  },
  '/communication': {
    title: 'Communication Platforms | TonyGists Talkio & Mail',
    description:
      'Connect teams, classrooms, and communities with TonyGists Talkio video meetings, TonyGists Mail, and browser video calling.',
    canonicalPath: '/communication',
  },
  '/productivity': {
    title: 'Productivity Tools | TonyGists Keep Digital Notes',
    description:
      'Organize ideas, pinned notes, task checklists, and digital reminders cleanly across your devices with TonyGists Keep.',
    canonicalPath: '/productivity',
  },
  '/business': {
    title: 'Business Solutions & Admin Portal | TonyGists',
    description:
      'Smarter workforce management, employee onboarding, attendance, payroll coordination, and enterprise systems via TonyGists Admin Portal.',
    image: `${CANONICAL_ORIGIN}/images/editorial/nigerian-business.jpg`,
    canonicalPath: '/business',
  },
  '/education': {
    title: 'Education Platforms | Smart Test Hub & Research',
    description:
      'Interactive Computer-Based Test (CBT) exam preparation, progress review, and structured research support tools on TonyGists.',
    image: `${CANONICAL_ORIGIN}/images/editorial/cbt-education.jpg`,
    canonicalPath: '/education',
  },
  '/creative-tech': {
    title: 'Creative & Tech Solutions | Copyright & Portfolio',
    description:
      'Explore independent copyright documentation and verification alongside Tony Odijie’s software development portfolio.',
    canonicalPath: '/creative-tech',
  },
  '/app-store': {
    title: 'TonyGists App Store | Digital Products & Downloads',
    description:
      'Discover and download mobile applications, software tools, and desktop utilities built across the TonyGists ecosystem.',
    image: `${CANONICAL_ORIGIN}/images/editorial/mobile-dev.jpg`,
    canonicalPath: '/app-store',
  },
  '/support': {
    title: 'Help & Support Center | TonyGists Media & Tech Hub',
    description:
      'Search frequently asked questions across TonyGists communication tools, apps, education systems, business portals, and access.',
    canonicalPath: '/support',
  },
  '/faq': {
    title: 'Frequently Asked Questions | TonyGists Media & Tech Hub',
    description:
      'Find answers to common questions about TonyGists platforms, Smart Test Hub CBT systems, software services, and support.',
    canonicalPath: '/faq',
  },
  '/copyright': {
    title: 'Copyright Registration & Verification | TonyGists',
    description:
      'Verify registered creative and software works or explore independent copyright documentation on TonyGists Media & Tech Hub.',
    canonicalPath: '/copyright',
  },
  '/advert-booking': {
    title: 'Advertise With Us | TonyGists Media & Tech Hub',
    description:
      'Promote your technology brand, product, or educational service to engaged readers across TonyGists Media & Tech Hub.',
    canonicalPath: '/advert-booking',
  },
  '/privacy': {
    title: 'Privacy Policy | TonyGists Media & Tech Hub',
    description: 'Read how TonyGists Media & Tech Hub collects, protects, and handles visitor and user data.',
    canonicalPath: '/privacy',
  },
  '/terms': {
    title: 'Terms & Conditions | TonyGists Media & Tech Hub',
    description: 'Terms and conditions governing use of TonyGists Media & Tech Hub websites, portals, and services.',
    canonicalPath: '/terms',
  },
  '/editorial-policy': {
    title: 'Editorial Policy | TonyGists Media & Tech Hub',
    description: 'Editorial standards, independence, review workflow, and publishing principles of TonyGists Media & Tech Hub.',
    canonicalPath: '/editorial-policy',
  },
  '/corrections': {
    title: 'Corrections Policy | TonyGists Media & Tech Hub',
    description: 'How TonyGists Media & Tech Hub handles factual corrections, clarifications, and article updates.',
    canonicalPath: '/corrections',
  },
  '/fact-checking': {
    title: 'Fact-Checking Policy | TonyGists Media & Tech Hub',
    description: 'Verification standards and primary-source fact-checking methodology followed by TonyGists editors.',
    canonicalPath: '/fact-checking',
  },
  '/copyright-policy': {
    title: 'Copyright & DMCA Policy | TonyGists Media & Tech Hub',
    description: 'Intellectual property protections, attribution rules, and DMCA takedown procedures for TonyGists Media & Tech Hub.',
    canonicalPath: '/copyright-policy',
  },
  '/disclaimer': {
    title: 'Disclaimer | TonyGists Media & Tech Hub',
    description: 'Important legal and editorial disclaimers for content published on TonyGists Media & Tech Hub.',
    canonicalPath: '/disclaimer',
  },
  '/cookie-policy': {
    title: 'Cookie Policy | TonyGists Media & Tech Hub',
    description: 'Information about cookies, preferences, and local storage used on TonyGists Media & Tech Hub.',
    canonicalPath: '/cookie-policy',
  },
  '/adsense-policy': {
    title: 'Advertising Disclosure | TonyGists Media & Tech Hub',
    description: 'Disclosure on sponsorships, advertisements, and monetization standards at TonyGists Media & Tech Hub.',
    canonicalPath: '/adsense-policy',
  },
  '/accessibility': {
    title: 'Accessibility Statement | TonyGists Media & Tech Hub',
    description: 'Our commitment to accessible digital reading experiences across TonyGists Media & Tech Hub.',
    canonicalPath: '/accessibility',
  },
  '/sitemap': {
    title: 'Visual Sitemap | TonyGists Media & Tech Hub',
    description: 'Navigate all sections, editorial categories, tools, and trust pages across TonyGists Media & Tech Hub.',
    canonicalPath: '/sitemap',
  },
  '/info-hub': {
    title: 'Policies & Legal Information Hub | TonyGists Media & Tech Hub',
    description: 'Central directory of privacy, editorial, copyright, corrections, and legal policies for TonyGists Media & Tech Hub.',
    canonicalPath: '/info-hub',
  },
};

const PATH_ALIASES: Record<string, string> = {
  '/about-us': '/about',
  '/contact-us': '/contact',
  '/rss-feed': '/rss',
  '/feed': '/rss',
  '/gallery': '/gallery-pictures',
  '/test-hub': '/smart-test-hub',
  '/advertise': '/advert-booking',
  '/booking': '/advert-booking',
  '/mail': '/tonygists-mail',
  '/tonygistsmail': '/tonygists-mail',
  '/donate': '/donations-payment',
  '/donations': '/donations-payment',
  '/payment': '/donations-payment',
  '/business-solutions': '/business',
  '/solutions': '/business',
  '/creative': '/creative-tech',
  '/apps': '/app-store',
  '/help': '/support',
  '/help-support': '/support',
  '/frequently-asked-questions': '/faq',
  '/help-faq': '/faq',
  '/community-guideline': '/community-guidelines',
  '/guidelines': '/community-guidelines',
  '/privacy-policy': '/privacy',
  '/terms-and-conditions': '/terms',
  '/terms-conditions': '/terms',
  '/editorial': '/editorial-policy',
  '/corrections-policy': '/corrections',
  '/fact-checking-policy': '/fact-checking',
  '/dmca': '/copyright-policy',
  '/dmca-policy': '/copyright-policy',
  '/cookies': '/cookie-policy',
  '/accessibility-statement': '/accessibility',
  '/policies': '/info-hub',
  '/legal': '/info-hub',
  '/tony-gists-certifications': '/certifications',
  '/money-transfer': '/services/tonygists-money-transfer',
  '/services/money-transfer': '/services/tonygists-money-transfer',
};

const CATEGORY_OG_IMAGES: Record<string, string> = {
  'technology-and-innovation': `${CANONICAL_ORIGIN}/images/editorial/cloud-infra.jpg`,
  'artificial-intelligence': `${CANONICAL_ORIGIN}/images/editorial/ai-nigeria.jpg`,
  'software-development': `${CANONICAL_ORIGIN}/images/editorial/software-dev.jpg`,
  cybersecurity: `${CANONICAL_ORIGIN}/images/editorial/cybersecurity.jpg`,
  'mobile-applications': `${CANONICAL_ORIGIN}/images/editorial/mobile-dev.jpg`,
  'digital-skills-and-tutorials': `${CANONICAL_ORIGIN}/images/editorial/digital-skills.jpg`,
  'nigerian-technology-and-business': `${CANONICAL_ORIGIN}/images/editorial/nigerian-business.jpg`,
  'education-and-digital-learning': `${CANONICAL_ORIGIN}/images/editorial/cbt-education.jpg`,
};

export function escapeHtmlAttr(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripHtmlAndTruncate(raw: string | undefined | null, maxLen: number = 160): string {
  if (!raw) return '';
  const cleaned = String(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function slugifyText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function titleCaseSlug(slug: string): string {
  return decodeURIComponent(String(slug || ''))
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Guarantees a canonical, publicly fetchable HTTPS URL using `https://www.tonygists.name.ng`.
 * Rejects unsafe schemes and avoids non-www redirect hops for social crawlers.
 */
export function resolveAbsoluteHttpsUrl(
  rawUrl: string | undefined | null,
  fallback: string = DEFAULT_OG_IMAGE,
  postIdOrSlug?: string
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  if (/^data:image\//i.test(trimmed)) {
    if (postIdOrSlug) {
      return `${CANONICAL_ORIGIN}/api/post-images/${encodeURIComponent(postIdOrSlug)}/cover.jpg`;
    }
    return fallback;
  }

  if (/^(javascript|vbscript|file):/i.test(trimmed)) {
    return fallback;
  }

  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`.replace(/^https:\/\/tonygists\.name\.ng/i, CANONICAL_ORIGIN);
  }

  if (trimmed.startsWith('/')) {
    return `${CANONICAL_ORIGIN}${trimmed}`;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host === 'tonygists.name.ng' || host === 'www.tonygists.name.ng') {
        return `${CANONICAL_ORIGIN}${parsed.pathname}${parsed.search}`;
      }
      if (parsed.protocol === 'http:') {
        parsed.protocol = 'https:';
      }
      return parsed.toString();
    } catch {
      return fallback;
    }
  }

  return `${CANONICAL_ORIGIN}/${trimmed.replace(/^\/+/, '')}`;
}

function guessImageMimeType(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function toIsoDate(value: any): string | undefined {
  if (!value) return undefined;
  try {
    if (typeof value === 'string') {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }
    if (typeof value === 'number') {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }
    if (typeof value === 'object') {
      const seconds = value.seconds ?? value._seconds;
      if (typeof seconds === 'number') {
        return new Date(seconds * 1000).toISOString();
      }
      if (typeof value.toDate === 'function') {
        return value.toDate().toISOString();
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractPostImage(post: any): string {
  if (!post) return DEFAULT_OG_IMAGE;

  let candidate = typeof post.imageUrl === 'string' ? post.imageUrl.trim() : '';
  if (!candidate && typeof post.featuredImage === 'string') {
    candidate = post.featuredImage.trim();
  }
  if (!candidate && typeof post.content === 'string' && post.content) {
    const match =
      post.content.match(/<img[^>]+src=["']([^"']+)["']/i) ||
      post.content.match(/<img[^>]+src=([^>\s"']+)/i);
    if (match && match[1]) {
      candidate = match[1].trim();
    }
  }

  // Replace placeholder/external Unsplash fallbacks with branded/local editorial images
  if (!candidate || /unsplash\.com/i.test(candidate)) {
    const catImg = getSmartCategoryFeaturedImage(post.category || '', post.title || '');
    candidate = catImg || DEFAULT_OG_IMAGE;
  }

  return resolveAbsoluteHttpsUrl(candidate, DEFAULT_OG_IMAGE, post.id || post.slug);
}

function normalizePathname(rawPathname: string): string {
  let clean = (rawPathname || '/').split('?')[0].split('#')[0].trim();
  if (!clean.startsWith('/')) clean = `/${clean}`;
  clean = clean.replace(/\/{2,}/g, '/');
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  if (clean === '/index.html') return '/';
  return clean;
}

function resolveAuthorProfileImage(members: any[], siteSettings: any, slug: string): string | null {
  const normalizedSlug = slug.toLowerCase();
  if (Array.isArray(members) && members.length > 0) {
    const matched = members.find((m) => {
      if (!m || !m.name) return false;
      const memberSlug = slugifyText(m.slug || m.name);
      if (memberSlug === normalizedSlug) return true;
      if (normalizedSlug === 'tony-odijie' && m.name.toLowerCase().includes('tony odijie')) return true;
      return false;
    });
    const photo = matched?.imageUrl || matched?.photoUrl || matched?.avatarUrl || matched?.image;
    if (typeof photo === 'string' && photo.trim() && !/^data:/i.test(photo.trim())) {
      return resolveAbsoluteHttpsUrl(photo.trim(), DEFAULT_AUTHOR_OG_IMAGE);
    }
  }

  if (normalizedSlug === 'tony-odijie') {
    const aboutPhoto = siteSettings?.aboutPhoto || siteSettings?.aboutImage;
    if (typeof aboutPhoto === 'string' && aboutPhoto.trim() && !/^data:/i.test(aboutPhoto.trim())) {
      return resolveAbsoluteHttpsUrl(aboutPhoto.trim(), DEFAULT_AUTHOR_OG_IMAGE);
    }
  }

  return null;
}

function buildBaseOrganizationGraph(siteSettings?: any) {
  const orgName = siteSettings?.siteTitle?.trim() || SITE_NAME;
  const orgLogo = resolveAbsoluteHttpsUrl(siteSettings?.logoUrl, DEFAULT_LOGO_IMAGE);
  const contactEmail = siteSettings?.contactEmail?.trim() || 'tonygists@gmail.com';
  return {
    '@type': 'NewsMediaOrganization',
    '@id': `${CANONICAL_ORIGIN}/#organization`,
    name: orgName,
    url: `${CANONICAL_ORIGIN}/`,
    logo: {
      '@type': 'ImageObject',
      url: orgLogo,
    },
    publishingPrinciples: `${CANONICAL_ORIGIN}/editorial-policy`,
    correctionsPolicy: `${CANONICAL_ORIGIN}/corrections`,
    masthead: `${CANONICAL_ORIGIN}/about`,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'editorial and support',
      email: contactEmail,
      areaServed: ['NG', 'GH', 'GB', 'US'],
      availableLanguage: ['en'],
    },
    sameAs: [
      `${CANONICAL_ORIGIN}/author/tony-odijie`,
      'https://twitter.com/tonygists',
      'https://facebook.com/tonygists',
    ],
  };
}

function buildBaseWebsiteNode(description: string) {
  return {
    '@type': 'WebSite',
    '@id': `${CANONICAL_ORIGIN}/#website`,
    url: `${CANONICAL_ORIGIN}/`,
    name: SITE_NAME,
    description,
    publisher: { '@id': `${CANONICAL_ORIGIN}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${CANONICAL_ORIGIN}/blog?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

function buildBreadcrumbNode(items: Array<{ name: string; url: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * Computes complete, unique SEO & Open Graph metadata for any TonyGists route.
 */
export function resolvePageSeoMetadata(ctx: SeoResolutionContext): SeoMetadata {
  const pathname = normalizePathname(ctx.pathname || '/');
  const lowerPath = pathname.toLowerCase();
  const params = new URLSearchParams(ctx.search || '');
  const siteSettings = ctx.siteSettings || null;
  const globalOgFallback = resolveAbsoluteHttpsUrl(siteSettings?.globalOgImageUrl, DEFAULT_OG_IMAGE);
  const searchTerm = (params.get('search') || params.get('q') || '').trim();
  const queryPostId = (params.get('postId') || '').trim();

  const makeMeta = (overrides: Partial<SeoMetadata> & {
    title: string;
    description: string;
    canonicalUrl: string;
    breadcrumbs?: Array<{ name: string; url: string }>;
    entityNode?: Record<string, any>;
  }): SeoMetadata => {
    const ogType = overrides.ogType || 'website';
    const ogImage = resolveAbsoluteHttpsUrl(overrides.ogImage || globalOgFallback, DEFAULT_OG_IMAGE);
    const ogImageAlt = overrides.ogImageAlt || overrides.title;
    const isDefaultBanner = ogImage === DEFAULT_OG_IMAGE || ogImage === DEFAULT_AUTHOR_OG_IMAGE;
    const breadcrumbs = overrides.breadcrumbs || [
      { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
      ...(overrides.canonicalUrl !== `${CANONICAL_ORIGIN}/`
        ? [{ name: overrides.title.split('|')[0].trim(), url: overrides.canonicalUrl }]
        : []),
    ];

    const graphNodes: Record<string, any>[] = [
      buildBaseOrganizationGraph(siteSettings),
      buildBaseWebsiteNode(HOMEPAGE_SEO.description),
      buildBreadcrumbNode(breadcrumbs),
    ];
    if (overrides.entityNode) graphNodes.push(overrides.entityNode);

    return {
      title: overrides.title,
      description: overrides.description,
      keywords: overrides.keywords || HOMEPAGE_SEO.keywords,
      canonicalUrl: overrides.canonicalUrl,
      ogType,
      ogTitle: overrides.ogTitle || overrides.title,
      ogDescription: overrides.ogDescription || overrides.description,
      ogImage,
      ogImageAlt,
      ogImageWidth: overrides.ogImageWidth ?? (isDefaultBanner ? 1200 : undefined),
      ogImageHeight: overrides.ogImageHeight ?? (isDefaultBanner ? 630 : undefined),
      ogImageType: overrides.ogImageType || guessImageMimeType(ogImage),
      ogUrl: overrides.ogUrl || overrides.canonicalUrl,
      ogSiteName: overrides.ogSiteName || SITE_NAME,
      ogLocale: overrides.ogLocale || 'en_NG',
      twitterCard: overrides.twitterCard || 'summary_large_image',
      twitterTitle: overrides.twitterTitle || overrides.ogTitle || overrides.title,
      twitterDescription: overrides.twitterDescription || overrides.ogDescription || overrides.description,
      twitterImage: overrides.twitterImage || ogImage,
      twitterImageAlt: overrides.twitterImageAlt || ogImageAlt,
      robots: overrides.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      author: overrides.author,
      article: overrides.article,
      profile: overrides.profile,
      jsonLd: overrides.jsonLd || {
        '@context': 'https://schema.org',
        '@graph': graphNodes,
      },
    };
  };

  // 1. Admin / Private routes (never indexed)
  if (
    lowerPath === '/admin' ||
    lowerPath.startsWith('/admin/') ||
    lowerPath === '/dashboard' ||
    lowerPath.startsWith('/dashboard/') ||
    lowerPath === '/my-advert-bookings' ||
    lowerPath === '/my-adverts'
  ) {
    return makeMeta({
      title: `Dashboard | ${SITE_NAME}`,
      description: 'Administrative management workspace for TonyGists Media & Tech Hub.',
      canonicalUrl: `${CANONICAL_ORIGIN}${pathname}`,
      ogImage: DEFAULT_OG_IMAGE,
      robots: 'noindex, nofollow',
    });
  }

  // 2. Author Profile Pages (/author, /author/tony-odijie, /author/:slug)
  if (lowerPath === '/author' || lowerPath.startsWith('/author/')) {
    const rawSlug = lowerPath.startsWith('/author/')
      ? pathname.slice('/author/'.length).split('/')[0]
      : 'tony-odijie';
    const slug = slugifyText(decodeURIComponent(rawSlug || 'tony-odijie')) || 'tony-odijie';

    const dynamicMember =
      Array.isArray(ctx.members) && slug !== 'tony-odijie'
        ? ctx.members.find((m) => m && slugifyText(m.slug || m.name || '') === slug)
        : null;

    if (dynamicMember) {
      const name = String(dynamicMember.name).trim();
      const role = String(dynamicMember.role || dynamicMember.jobTitle || 'Contributor').trim();
      const bio = stripHtmlAndTruncate(
        dynamicMember.bio || dynamicMember.description || `Explore ${name}'s profile, ${role} at ${SITE_NAME}.`,
        160
      );
      const authorImg = resolveAuthorProfileImage(ctx.members || [], siteSettings, slug) || DEFAULT_OG_IMAGE;
      const canonicalUrl = `${CANONICAL_ORIGIN}/author/${encodeURIComponent(slug)}`;
      const parts = name.split(/\s+/);
      return makeMeta({
        title: `${name} | ${SITE_NAME}`,
        description: bio,
        keywords: `${name}, ${role}, TonyGists author, ${SITE_NAME}`,
        canonicalUrl,
        ogType: 'profile',
        ogImage: authorImg,
        ogImageAlt: `${name} — ${role} at ${SITE_NAME}`,
        twitterCard: 'summary_large_image',
        author: name,
        profile: {
          firstName: parts[0],
          lastName: parts.length > 1 ? parts.slice(1).join(' ') : undefined,
          username: slug,
        },
        breadcrumbs: [
          { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
          { name: 'Authors', url: `${CANONICAL_ORIGIN}/about` },
          { name, url: canonicalUrl },
        ],
        entityNode: {
          '@type': 'ProfilePage',
          '@id': `${canonicalUrl}#profilepage`,
          url: canonicalUrl,
          name: `${name} | ${SITE_NAME}`,
          description: bio,
          mainEntity: {
            '@type': 'Person',
            '@id': `${canonicalUrl}#person`,
            name,
            url: canonicalUrl,
            jobTitle: role,
            description: bio,
            image: authorImg,
            worksFor: { '@id': `${CANONICAL_ORIGIN}/#organization` },
          },
        },
      });
    }

    // Primary / Canonical Author Profile: Tony Odijie
    const authorCanonical = `${CANONICAL_ORIGIN}/author/tony-odijie`;
    const uploadedAuthorImg = resolveAuthorProfileImage(ctx.members || [], siteSettings, 'tony-odijie');
    const authorImage = uploadedAuthorImg || DEFAULT_AUTHOR_OG_IMAGE;

    return makeMeta({
      title: TONY_ODIJIE_SEO.title,
      description: TONY_ODIJIE_SEO.description,
      keywords:
        'Tony Odijie, TonyGists founder, Nigerian technology entrepreneur, software developer, EdTech, AI, CBT systems, TonyGists Media & Tech Hub',
      canonicalUrl: authorCanonical,
      ogType: 'profile',
      ogImage: authorImage,
      ogImageAlt: 'Tony Odijie — Founder & Technology Author at TonyGists Media & Tech Hub',
      ogImageWidth: uploadedAuthorImg ? undefined : 1200,
      ogImageHeight: uploadedAuthorImg ? undefined : 630,
      twitterCard: 'summary_large_image',
      author: TONY_ODIJIE_AUTHOR.name,
      profile: {
        firstName: 'Tony',
        lastName: 'Odijie',
        username: 'tony-odijie',
      },
      breadcrumbs: [
        { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
        { name: 'Author', url: authorCanonical },
        { name: TONY_ODIJIE_AUTHOR.name, url: authorCanonical },
      ],
      entityNode: {
        '@type': 'ProfilePage',
        '@id': `${authorCanonical}#profilepage`,
        url: authorCanonical,
        name: TONY_ODIJIE_SEO.title,
        description: TONY_ODIJIE_SEO.description,
        mainEntity: {
          '@type': 'Person',
          '@id': `${authorCanonical}#person`,
          name: TONY_ODIJIE_AUTHOR.name,
          url: authorCanonical,
          image: authorImage,
          jobTitle: TONY_ODIJIE_AUTHOR.jobTitle,
          description: TONY_ODIJIE_AUTHOR.shortDescription,
          alumniOf: {
            '@type': 'CollegeOrUniversity',
            name: 'University of Benin',
            alternateName: 'UNIBEN',
          },
          knowsAbout: TONY_ODIJIE_AUTHOR.areasOfExpertise,
          worksFor: { '@id': `${CANONICAL_ORIGIN}/#organization` },
        },
      },
    });
  }

  // 3. Blog Category Hub (/blog/category/:slug or /category/:slug)
  if (lowerPath.startsWith('/blog/category/') || lowerPath.startsWith('/category/')) {
    const rawCatSlug = pathname.replace(/^\/(?:blog\/category|category)\//i, '').split('/')[0] || '';
    const catSlug = slugifyText(decodeURIComponent(rawCatSlug));
    const matchedCategory = MASTER_BLOG_CATEGORIES.find(
      (c) => c.slug === catSlug || getCategorySlug(c.name) === catSlug
    );
    const catName = matchedCategory ? matchedCategory.name : titleCaseSlug(rawCatSlug || 'Technology');
    const catDesc = matchedCategory
      ? matchedCategory.description
      : `Explore ${catName} guides, tutorials, analysis, and practical insights on ${SITE_NAME}.`;
    const canonicalUrl = `${CANONICAL_ORIGIN}/blog/category/${matchedCategory ? matchedCategory.slug : catSlug}`;
    const catImage = CATEGORY_OG_IMAGES[matchedCategory ? matchedCategory.slug : catSlug] || globalOgFallback;

    return makeMeta({
      title: `${catName} Articles & Guides | ${SITE_NAME}`,
      description: stripHtmlAndTruncate(catDesc, 160),
      keywords: matchedCategory ? matchedCategory.keywords.join(', ') : `${catName}, TonyGists`,
      canonicalUrl,
      ogType: 'website',
      ogImage: catImage,
      ogImageAlt: `${catName} — ${SITE_NAME}`,
      breadcrumbs: [
        { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
        { name: 'Editorial Journal', url: `${CANONICAL_ORIGIN}/blog` },
        { name: catName, url: canonicalUrl },
      ],
      entityNode: {
        '@type': 'CollectionPage',
        name: `${catName} | ${SITE_NAME}`,
        url: canonicalUrl,
        description: stripHtmlAndTruncate(catDesc, 160),
      },
    });
  }

  // 4. Blog Tag Pages (/blog/tag/:slug or /tag/:slug)
  if (lowerPath.startsWith('/blog/tag/') || lowerPath.startsWith('/tag/')) {
    const rawTag = pathname.replace(/^\/(?:blog\/tag|tag)\//i, '').split('/')[0] || '';
    const tagSlug = slugifyText(decodeURIComponent(rawTag));
    const tagName = titleCaseSlug(rawTag || 'Technology');
    const canonicalUrl = `${CANONICAL_ORIGIN}/blog/tag/${tagSlug}`;
    return makeMeta({
      title: `${tagName} — Tagged Articles | ${SITE_NAME}`,
      description: `Browse articles, guides, and tutorials tagged with "${tagName}" on ${SITE_NAME}.`,
      keywords: `${tagName}, TonyGists articles, ${SITE_TAGLINE}`,
      canonicalUrl,
      ogType: 'website',
      ogImage: globalOgFallback,
      ogImageAlt: `${tagName} articles on ${SITE_NAME}`,
      breadcrumbs: [
        { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
        { name: 'Editorial Journal', url: `${CANONICAL_ORIGIN}/blog` },
        { name: `#${tagName}`, url: canonicalUrl },
      ],
    });
  }

  // 5. Individual Blog Article (/blog/:slug, /post/:slug, /posts/:slug, or /?postId=...)
  const articleMatch = pathname.match(/^\/(?:blog|post|posts)\/([^/?#]+)/i);
  const resolvedPostKey =
    ctx.selectedPostId ||
    (articleMatch ? decodeURIComponent(articleMatch[1].trim()) : '') ||
    (queryPostId && (pathname === '/' || lowerPath === '/blog') ? queryPostId : '');

  if (resolvedPostKey && !['category', 'tag'].includes(resolvedPostKey.toLowerCase())) {
    const lowerKey = resolvedPostKey.toLowerCase();
    const eligiblePosts = Array.isArray(ctx.posts)
      ? ctx.posts.filter((p) => {
          if (!p) return false;
          const st = String(p.status || '').toLowerCase();
          return st !== 'deleted' && st !== 'draft' && st !== 'unpublished' && st !== 'scheduled' && p.published !== false;
        })
      : [];
    const matchedPost =
      ctx.post ||
      eligiblePosts.find((p) => p && typeof p.slug === 'string' && p.slug === resolvedPostKey) ||
      eligiblePosts.find((p) => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lowerKey) ||
      eligiblePosts.find((p) => p && p.id && String(p.id) === resolvedPostKey) ||
      eligiblePosts.find((p) => p && p.id && String(p.id).toLowerCase() === lowerKey) ||
      eligiblePosts.find((p) => p && p.bloggerId && String(p.bloggerId).toLowerCase() === lowerKey) ||
      null;

    if (matchedPost) {
      const rawTitle = String(matchedPost.seoTitle || matchedPost.title || 'Editorial Article').trim();
      const pageTitle = /\|\s*TonyGists/i.test(rawTitle) ? rawTitle : `${rawTitle} | TonyGists`;
      const desc = stripHtmlAndTruncate(
        matchedPost.seoDescription ||
          matchedPost.summary ||
          matchedPost.excerpt ||
          matchedPost.content ||
          HOMEPAGE_SEO.description,
        160
      );
      const imageUrl = extractPostImage(matchedPost);
      const slug = matchedPost.slug || matchedPost.id || resolvedPostKey;
      const canonicalUrl = `${CANONICAL_ORIGIN}/blog/${encodeURIComponent(slug)}`;
      const publishedIso = toIsoDate(matchedPost.publishedAt || matchedPost.createdAt);
      const modifiedIso = toIsoDate(matchedPost.updatedAt) || publishedIso;
      const authorName = String(matchedPost.authorName || TONY_ODIJIE_AUTHOR.name).trim();
      const section = matchedPost.category ? String(matchedPost.category).trim() : 'Technology';
      const tags = Array.isArray(matchedPost.tags)
        ? matchedPost.tags.map((t: any) => String(t).trim()).filter(Boolean)
        : [];
      const keywords = String(matchedPost.seoKeywords || '').trim()
        || (tags.length > 0 ? tags.join(', ') : `${section}, TonyGists, ${SITE_TAGLINE}`);

      return makeMeta({
        title: pageTitle,
        description: desc,
        keywords,
        canonicalUrl,
        ogType: 'article',
        ogTitle: rawTitle,
        ogDescription: desc,
        ogImage: imageUrl,
        ogImageAlt: matchedPost.imageAlt || rawTitle,
        ogUrl: canonicalUrl,
        twitterCard: 'summary_large_image',
        author: authorName,
        article: {
          publishedTime: publishedIso,
          modifiedTime: modifiedIso,
          author: authorName,
          section,
          tags,
        },
        breadcrumbs: [
          { name: 'Home', url: `${CANONICAL_ORIGIN}/` },
          { name: 'Editorial Journal', url: `${CANONICAL_ORIGIN}/blog` },
          ...(section
            ? [
                {
                  name: section,
                  url: `${CANONICAL_ORIGIN}/blog/category/${getCategorySlug(section)}`,
                },
              ]
            : []),
          { name: rawTitle, url: canonicalUrl },
        ],
        entityNode: {
          '@type': 'BlogPosting',
          '@id': `${canonicalUrl}#article`,
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl,
          },
          headline: rawTitle,
          description: desc,
          image: [imageUrl],
          datePublished: publishedIso,
          dateModified: modifiedIso,
          articleSection: section,
          keywords: tags.length > 0 ? tags : undefined,
          author: {
            '@type': 'Person',
            name: authorName,
            url: `${CANONICAL_ORIGIN}/author/${slugifyText(authorName)}`,
          },
          publisher: { '@id': `${CANONICAL_ORIGIN}/#organization` },
        },
      });
    }

    // Never substitute an unrelated or homepage article when a specific blog slug does not exist
    const notFoundCanonical = `${CANONICAL_ORIGIN}/blog/${encodeURIComponent(resolvedPostKey)}`;
    return makeMeta({
      title: `Article Not Found | ${SITE_NAME}`,
      description: `The requested article could not be found on ${SITE_NAME}.`,
      canonicalUrl: notFoundCanonical,
      ogImage: globalOgFallback,
      robots: 'noindex, nofollow',
    });
  }

  // 6. Search Pages (/blog?search=... or /search?q=...)
  if ((lowerPath === '/blog' || lowerPath === '/search') && searchTerm) {
    const safeQuery = stripHtmlAndTruncate(searchTerm, 80);
    const canonicalUrl = `${CANONICAL_ORIGIN}${lowerPath === '/search' ? '/search' : '/blog'}?search=${encodeURIComponent(safeQuery)}`;
    return makeMeta({
      title: `Search: ${safeQuery} | ${SITE_NAME}`,
      description: `Search results for "${safeQuery}" across articles, guides, and resources on ${SITE_NAME}.`,
      canonicalUrl,
      ogImage: globalOgFallback,
      robots: 'noindex, follow',
    });
  }
  if (lowerPath === '/search') {
    return makeMeta({
      title: `Search | ${SITE_NAME}`,
      description: `Search technology guides, AI analysis, software tutorials, and products across ${SITE_NAME}.`,
      canonicalUrl: `${CANONICAL_ORIGIN}/search`,
      ogImage: globalOgFallback,
      robots: 'noindex, follow',
    });
  }

  // 7. Service Detail Page (/services/:slug)
  if (lowerPath.startsWith('/services/') && lowerPath !== '/services/tonygists-money-transfer') {
    const svcSlug = decodeURIComponent(pathname.slice('/services/'.length).split('/')[0] || '');
    const matchedService =
      ctx.service ||
      (Array.isArray(ctx.services)
        ? ctx.services.find((s) => s && (s.slug === svcSlug || s.id === svcSlug))
        : null);
    if (matchedService) {
      const title = `${matchedService.title} | ${SITE_NAME}`;
      const desc = stripHtmlAndTruncate(matchedService.description, 160);
      const canonicalUrl = `${CANONICAL_ORIGIN}/services/${encodeURIComponent(matchedService.slug || matchedService.id || svcSlug)}`;
      return makeMeta({
        title,
        description: desc,
        canonicalUrl,
        ogImage: resolveAbsoluteHttpsUrl(matchedService.imageUrl, `${CANONICAL_ORIGIN}/images/editorial/software-dev.jpg`),
        ogImageAlt: `${matchedService.title} — ${SITE_NAME}`,
        entityNode: {
          '@type': 'Service',
          name: matchedService.title,
          description: desc,
          provider: { '@id': `${CANONICAL_ORIGIN}/#organization` },
        },
      });
    }
  }

  // 8. Product Detail Page (/products/:slug)
  if (lowerPath.startsWith('/products/')) {
    const prodSlug = decodeURIComponent(pathname.slice('/products/'.length).split('/')[0] || '');
    const matchedProduct =
      ctx.product ||
      (Array.isArray(ctx.products)
        ? ctx.products.find((p) => p && (p.slug === prodSlug || p.id === prodSlug))
        : null);
    if (matchedProduct) {
      const title = `${matchedProduct.title} | ${SITE_NAME}`;
      const desc = stripHtmlAndTruncate(matchedProduct.description, 160);
      const img = resolveAbsoluteHttpsUrl(
        matchedProduct.imageUrl || matchedProduct.screenshots?.[0],
        `${CANONICAL_ORIGIN}/images/editorial/mobile-dev.jpg`
      );
      const canonicalUrl = `${CANONICAL_ORIGIN}/products/${encodeURIComponent(matchedProduct.slug || matchedProduct.id || prodSlug)}`;
      return makeMeta({
        title,
        description: desc,
        canonicalUrl,
        ogImage: img,
        ogImageAlt: `${matchedProduct.title} — ${SITE_NAME}`,
        entityNode: {
          '@type': 'Product',
          name: matchedProduct.title,
          description: desc,
          image: img,
          offers: {
            '@type': 'Offer',
            price: matchedProduct.numericPrice || 0,
            priceCurrency: 'NGN',
            availability: 'https://schema.org/InStock',
          },
        },
      });
    }
  }

  // 9. Info Hub selected sub-page via tabHint + selectedItemId
  if (ctx.tabHint === 'info-hub' && ctx.selectedItemId && lowerPath === '/info-hub') {
    const subMap: Record<string, string> = {
      privacy: '/privacy',
      terms: '/terms',
      editorial: '/editorial-policy',
      corrections: '/corrections',
      'fact-checking': '/fact-checking',
      dmca: '/copyright-policy',
      disclaimer: '/disclaimer',
      cookies: '/cookie-policy',
      'adsense-policy': '/adsense-policy',
      accessibility: '/accessibility',
      support: '/support',
      sitemap: '/sitemap',
    };
    const mapped = subMap[ctx.selectedItemId];
    if (mapped && STATIC_PAGE_SEO[mapped]) {
      const info = STATIC_PAGE_SEO[mapped];
      const canonicalUrl = `${CANONICAL_ORIGIN}${info.canonicalPath || mapped}`;
      return makeMeta({
        title: info.title,
        description: info.description,
        canonicalUrl,
        ogImage: info.image || globalOgFallback,
      });
    }
  }

  // 9b. MFM Certificate Verification detail path (/certificates/verify/:tokenOrId)
  if (lowerPath.startsWith('/certificates/verify/')) {
    const tokenPart = pathname.slice('/certificates/verify/'.length).split('/')[0] || '';
    return makeMeta({
      title: 'Certificate Verification | MFM Digital Innovation Department',
      description:
        'Official certificate authenticity lookup for Mountain of Fire and Miracles Ministries (MFM) International Headquarters Digital Innovation Department training programmes.',
      canonicalUrl: `${CANONICAL_ORIGIN}/certificates/verify/${encodeURIComponent(decodeURIComponent(tokenPart))}`,
      ogImage: globalOgFallback,
      robots: 'noindex, nofollow',
    });
  }

  // 10. Exact Static & Hub Pages (with alias normalization)
  const aliasedPath = PATH_ALIASES[lowerPath] || lowerPath;
  if (STATIC_PAGE_SEO[aliasedPath]) {
    const info = STATIC_PAGE_SEO[aliasedPath];
    const canonicalPath = info.canonicalPath || aliasedPath;
    const canonicalUrl = `${CANONICAL_ORIGIN}${canonicalPath}`;
    return makeMeta({
      title: info.title,
      description: info.description,
      canonicalUrl,
      ogImage: info.image || globalOgFallback,
      ogImageAlt: info.title,
      entityNode: info.pageType
        ? {
            '@type': info.pageType,
            name: info.title,
            url: canonicalUrl,
            description: info.description,
          }
        : undefined,
    });
  }

  // 11. Homepage (default authoritative metadata)
  const homeTitle =
    pathname === '/'
      ? HOMEPAGE_SEO.title
      : siteSettings?.globalSeoTitle?.trim() || HOMEPAGE_SEO.title;
  const homeDesc =
    pathname === '/'
      ? HOMEPAGE_SEO.description
      : stripHtmlAndTruncate(siteSettings?.globalSeoDescription || siteSettings?.siteDescription, 160) ||
        HOMEPAGE_SEO.description;

  const isKnownHome = pathname === '/';
  const canonicalUrl = isKnownHome ? `${CANONICAL_ORIGIN}/` : `${CANONICAL_ORIGIN}${pathname}`;

  return makeMeta({
    title: homeTitle,
    description: homeDesc,
    keywords: siteSettings?.globalSeoKeywords?.trim() || HOMEPAGE_SEO.keywords,
    canonicalUrl,
    ogType: 'website',
    ogImage: globalOgFallback,
    ogImageAlt: `${SITE_NAME} — ${SITE_TAGLINE}`,
  });
}

/**
 * Removes existing SEO/Open Graph/Twitter/Canonical tags so injected tags are NEVER duplicated.
 */
export function stripExistingSeoTags(html: string): string {
  return html
    .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta[^>]+(?:name|property)=["'](?:description|keywords|author|publisher|robots|googlebot|bingbot|twitter:[^"']+|og:[^"']+|article:[^"']+|profile:[^"']+)["'][^>]*>\s*/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<!--\s*(?:Open Graph Meta Tags|Twitter Card Meta Tags|Search Engine Optimizations[^-]*|Robots Directives[^-]*|Rich Schema Markup[^-]*|Schema\.org JSON-LD[^-]*|Unified SEO[^-]*)\s*-->\s*/gi, '')
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');
}

/**
 * Renders the complete, clean, non-duplicated `<head>` SEO block for server-generated HTML.
 */
export function renderSeoHeadTags(meta: SeoMetadata): string {
  const lines: string[] = [
    '<!-- Unified SEO & Social Media Preview Metadata -->',
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="keywords" content="${escapeHtmlAttr(meta.keywords)}" />`,
    `<meta name="author" content="${escapeHtmlAttr(meta.author || 'Tony Odijie — TonyGists Media & Tech Hub')}" />`,
    `<meta name="publisher" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<meta name="googlebot" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<meta name="bingbot" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(meta.ogSiteName)}" />`,
    `<meta property="og:locale" content="${escapeHtmlAttr(meta.ogLocale)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.ogDescription)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.ogUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`,
    `<meta property="og:image:secure_url" content="${escapeHtmlAttr(meta.ogImage)}" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`,
  ];

  if (meta.ogImageType) {
    lines.push(`<meta property="og:image:type" content="${escapeHtmlAttr(meta.ogImageType)}" />`);
  }
  if (meta.ogImageWidth && meta.ogImageHeight) {
    lines.push(`<meta property="og:image:width" content="${meta.ogImageWidth}" />`);
    lines.push(`<meta property="og:image:height" content="${meta.ogImageHeight}" />`);
  }

  if (meta.ogType === 'article' && meta.article) {
    if (meta.article.publishedTime) {
      lines.push(`<meta property="article:published_time" content="${escapeHtmlAttr(meta.article.publishedTime)}" />`);
    }
    if (meta.article.modifiedTime) {
      lines.push(`<meta property="article:modified_time" content="${escapeHtmlAttr(meta.article.modifiedTime)}" />`);
    }
    if (meta.article.author) {
      lines.push(`<meta property="article:author" content="${escapeHtmlAttr(meta.article.author)}" />`);
    }
    if (meta.article.section) {
      lines.push(`<meta property="article:section" content="${escapeHtmlAttr(meta.article.section)}" />`);
    }
    if (Array.isArray(meta.article.tags)) {
      for (const tag of meta.article.tags.slice(0, 8)) {
        lines.push(`<meta property="article:tag" content="${escapeHtmlAttr(tag)}" />`);
      }
    }
  }

  if (meta.ogType === 'profile' && meta.profile) {
    if (meta.profile.firstName) {
      lines.push(`<meta property="profile:first_name" content="${escapeHtmlAttr(meta.profile.firstName)}" />`);
    }
    if (meta.profile.lastName) {
      lines.push(`<meta property="profile:last_name" content="${escapeHtmlAttr(meta.profile.lastName)}" />`);
    }
    if (meta.profile.username) {
      lines.push(`<meta property="profile:username" content="${escapeHtmlAttr(meta.profile.username)}" />`);
    }
  }

  lines.push(`<meta name="twitter:card" content="${escapeHtmlAttr(meta.twitterCard)}" />`);
  lines.push(`<meta name="twitter:title" content="${escapeHtmlAttr(meta.twitterTitle)}" />`);
  lines.push(`<meta name="twitter:description" content="${escapeHtmlAttr(meta.twitterDescription)}" />`);
  lines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(meta.twitterImage)}" />`);
  lines.push(`<meta name="twitter:image:alt" content="${escapeHtmlAttr(meta.twitterImageAlt)}" />`);

  const safeJsonLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
  lines.push(`<script id="tonygists-jsonld" type="application/ld+json">${safeJsonLd}</script>`);

  return lines.join('\n    ');
}

/**
 * Injects clean, de-duplicated SEO & Open Graph tags into raw HTML template strings.
 */
export function injectSeoMetadataIntoHtml(rawHtml: string, meta: SeoMetadata): string {
  const cleaned = stripExistingSeoTags(rawHtml);
  const block = `\n    ${renderSeoHeadTags(meta)}\n`;
  if (/<head[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<head[^>]*>/i, (match) => `${match}${block}`);
  }
  return cleaned;
}

/**
 * Synchronizes browser DOM `<head>` tags during client-side SPA navigation.
 */
export function applySeoMetadataToDocument(meta: SeoMetadata): void {
  if (typeof document === 'undefined' || !document.head) return;

  document.title = meta.title;

  const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    const existing = Array.from(document.head.querySelectorAll(`meta[${attr}="${key}"]`));
    if (existing.length > 1) {
      existing.slice(1).forEach((el) => el.remove());
    }
    let node = existing[0] as HTMLMetaElement | undefined;
    if (!node) {
      node = document.createElement('meta');
      node.setAttribute(attr, key);
      document.head.appendChild(node);
    }
    node.setAttribute('content', content);
  };

  const removeMetaByPrefix = (attr: 'name' | 'property', prefixes: string[]) => {
    document.head.querySelectorAll(`meta[${attr}]`).forEach((el) => {
      const val = el.getAttribute(attr) || '';
      if (prefixes.some((p) => val.startsWith(p))) {
        el.remove();
      }
    });
  };

  const upsertCanonical = (href: string) => {
    const existing = Array.from(document.head.querySelectorAll('link[rel="canonical"]'));
    if (existing.length > 1) {
      existing.slice(1).forEach((el) => el.remove());
    }
    let link = existing[0] as HTMLLinkElement | undefined;
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  };

  upsertCanonical(meta.canonicalUrl);
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'keywords', meta.keywords);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('name', 'googlebot', meta.robots);
  upsertMeta('name', 'bingbot', meta.robots);
  if (meta.author) upsertMeta('name', 'author', meta.author);

  upsertMeta('property', 'og:site_name', meta.ogSiteName);
  upsertMeta('property', 'og:locale', meta.ogLocale);
  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:title', meta.ogTitle);
  upsertMeta('property', 'og:description', meta.ogDescription);
  upsertMeta('property', 'og:url', meta.ogUrl);
  upsertMeta('property', 'og:image', meta.ogImage);
  upsertMeta('property', 'og:image:secure_url', meta.ogImage);
  upsertMeta('property', 'og:image:alt', meta.ogImageAlt);

  if (meta.ogImageType) upsertMeta('property', 'og:image:type', meta.ogImageType);
  if (meta.ogImageWidth && meta.ogImageHeight) {
    upsertMeta('property', 'og:image:width', String(meta.ogImageWidth));
    upsertMeta('property', 'og:image:height', String(meta.ogImageHeight));
  } else {
    removeMetaByPrefix('property', ['og:image:width', 'og:image:height']);
  }

  // Clear previous page-type-specific tags before applying new ones
  removeMetaByPrefix('property', ['article:', 'profile:']);

  if (meta.ogType === 'article' && meta.article) {
    if (meta.article.publishedTime) upsertMeta('property', 'article:published_time', meta.article.publishedTime);
    if (meta.article.modifiedTime) upsertMeta('property', 'article:modified_time', meta.article.modifiedTime);
    if (meta.article.author) upsertMeta('property', 'article:author', meta.article.author);
    if (meta.article.section) upsertMeta('property', 'article:section', meta.article.section);
    if (Array.isArray(meta.article.tags)) {
      meta.article.tags.slice(0, 8).forEach((tag) => {
        const el = document.createElement('meta');
        el.setAttribute('property', 'article:tag');
        el.setAttribute('content', tag);
        document.head.appendChild(el);
      });
    }
  }

  if (meta.ogType === 'profile' && meta.profile) {
    if (meta.profile.firstName) upsertMeta('property', 'profile:first_name', meta.profile.firstName);
    if (meta.profile.lastName) upsertMeta('property', 'profile:last_name', meta.profile.lastName);
    if (meta.profile.username) upsertMeta('property', 'profile:username', meta.profile.username);
  }

  upsertMeta('name', 'twitter:card', meta.twitterCard);
  upsertMeta('name', 'twitter:title', meta.twitterTitle);
  upsertMeta('name', 'twitter:description', meta.twitterDescription);
  upsertMeta('name', 'twitter:image', meta.twitterImage);
  upsertMeta('name', 'twitter:image:alt', meta.twitterImageAlt);

  let script = document.getElementById('tonygists-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'tonygists-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(meta.jsonLd);
}
