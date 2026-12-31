/**
 * TonyGists Media & Tech Hub - Shared AI Blog Automation, Category Classifier,
 * Traffic Source Analytics, Spam Detection & AI Comment Assistant Utilities.
 *
 * Pure TypeScript (Edge/Worker, Browser, and Node safe — zero Node `fs` imports).
 */

import {
  BlogCategory,
  Comment,
  CommentModerationSettings,
  GenerationJobSettings,
} from '../types';
import { getSmartCategoryFeaturedImage, suggestFeaturedImageForTopic } from './blogDeduplicationCore';
import { deriveMeaningfulTitleFromContent, generateSeoSlug } from './postTitleGenerator';
import { DEFAULT_EDITORIAL_PERSONAS } from './editorialPersonas';
import {
  extractTopicAndUrls,
  checkArticleQuality,
  isSafePublicHttpUrl,
  ParsedTopicInfo,
  AppPageContext,
} from './topicContext';
export { extractTopicAndUrls, checkArticleQuality, fetchSafePageContext } from './topicContext';
export type { ParsedTopicInfo, AppPageContext, ArticleQualityReport } from './topicContext';

export interface CategoryDefinition {
  id: string;
  name: string;
  slug: string;
  description: string;
  keywords: string[];
  color: string;
  isDefault: boolean;
}

export const PRIORITY_EDITORIAL_CATEGORIES: string[] = [
  'Technology and Innovation',
  'Artificial Intelligence',
  'Software Development',
  'Cybersecurity',
  'Mobile Applications',
  'Digital Skills and Tutorials',
  'Nigerian Technology and Business',
  'Education and Digital Learning',
  'Awards & Recognition',
];

export const MASTER_BLOG_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'cat_technology_innovation',
    name: 'Technology and Innovation',
    slug: 'technology-and-innovation',
    description: 'Cloud computing, edge infrastructure, web architecture, connectivity trends, and emerging technology in Nigeria and globally.',
    keywords: ['technology', 'innovation', 'cloud', 'cloudflare', 'hosting', 'domain', 'infrastructure', 'server', 'internet', 'edge computing', 'digital'],
    color: 'indigo',
    isDefault: true,
  },
  {
    id: 'cat_ai',
    name: 'Artificial Intelligence',
    slug: 'artificial-intelligence',
    description: 'Practical AI adoption, machine learning workflows, editorial guardrails, automation systems, and responsible intelligence engineering.',
    keywords: ['artificial intelligence', 'ai', 'machine learning', 'llm', 'neural', 'automation', 'gemini', 'generative', 'deep learning', 'model'],
    color: 'violet',
    isDefault: true,
  },
  {
    id: 'cat_software_dev',
    name: 'Software Development',
    slug: 'software-development',
    description: 'Full-stack architecture, school management portals, TypeScript, APIs, database design, and maintainable systems engineering.',
    keywords: ['software development', 'software engineering', 'code', 'typescript', 'react', 'api', 'database', 'school management system', 'portal', 'devops', 'backend'],
    color: 'blue',
    isDefault: true,
  },
  {
    id: 'cat_cybersecurity',
    name: 'Cybersecurity',
    slug: 'cybersecurity',
    description: 'Website hardening, password hygiene, two-factor authentication, data privacy protection, and defensive threat mitigation.',
    keywords: ['cybersecurity', 'security', 'privacy', 'password', '2fa', 'https', 'ssl', 'phishing', 'firewall', 'waf', 'vulnerability', 'encryption'],
    color: 'rose',
    isDefault: true,
  },
  {
    id: 'cat_mobile_apps',
    name: 'Mobile Applications',
    slug: 'mobile-applications',
    description: 'Android development, Play Store release readiness, offline-first mobile architecture, and trustworthy productivity utilities.',
    keywords: ['mobile app', 'android', 'ios', 'apk', 'google play', 'kotlin', 'react native', 'utility app', 'browser', 'smartphone'],
    color: 'orange',
    isDefault: true,
  },
  {
    id: 'cat_digital_skills',
    name: 'Digital Skills and Tutorials',
    slug: 'digital-skills-and-tutorials',
    description: 'Step-by-step guides for AdSense website readiness, digital document creation, safe file conversion, and clear screen walkthroughs.',
    keywords: ['tutorial', 'guide', 'how to', 'digital skills', 'adsense', 'document', 'pdf', 'file conversion', 'screen recording', 'productivity'],
    color: 'emerald',
    isDefault: true,
  },
  {
    id: 'cat_nigerian_tech_business',
    name: 'Nigerian Technology and Business',
    slug: 'nigerian-technology-and-business',
    description: 'Practical digital transformation for Nigerian SMEs, school administration digitization, workforce software, and tech entrepreneurship.',
    keywords: ['nigeria', 'nigerian', 'sme', 'business', 'startup', 'entrepreneur', 'lagos', 'payment', 'paystack', 'nira', 'ndpc', 'hr management', 'website'],
    color: 'amber',
    isDefault: true,
  },
  {
    id: 'cat_education_learning',
    name: 'Education and Digital Learning',
    slug: 'education-and-digital-learning',
    description: 'Computer-Based Testing (CBT) software selection, student digital productivity habits, blended classrooms, and exam preparation systems.',
    keywords: ['education', 'learning', 'student', 'school', 'cbt', 'exam', 'jamb', 'waec', 'neco', 'edtech', 'classroom', 'academic'],
    color: 'sky',
    isDefault: true,
  },
  {
    id: 'cat_awards_recognition',
    name: 'Awards & Recognition',
    slug: 'awards-recognition',
    description: 'Official award announcements, industry honours, and leadership milestones celebrating Tonygists Media & Tech Hub and Engr. Tony Odijie.',
    keywords: ['awards', 'recognition', 'tonygists awards', 'tony odijie', 'leader of the year', 'most influential ceo', 'c-suite insider', 'ceo review', 'milestone'],
    color: 'amber',
    isDefault: true,
  },
];

export const DEFAULT_COMMENT_MODERATION_SETTINGS: CommentModerationSettings = {
  id: 'default',
  autoApproveClean: true,
  autoHideSpam: true,
  spamScoreThreshold: 60,
  blockLinksThreshold: 3,
  blockedKeywords: [
    'viagra',
    'cialis',
    'casino',
    'forex signal',
    'crypto airdrop',
    'whatsapp me for spell',
    'loan shark',
    'quick money hack',
    'hacked account',
    'buy followers',
  ],
  requireAuth: true,
  autoGenerateStarters: true,
  startersPerPost: 3,
  personas: DEFAULT_EDITORIAL_PERSONAS,
};

export function getCategorySlug(name: string): string {
  return String(name || 'general-news')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'general-news';
}

export function getDefaultBlogCategories(): BlogCategory[] {
  const nowIso = new Date().toISOString();
  return MASTER_BLOG_CATEGORIES.map((c) => ({
    ...c,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export type EditorialTopicDomain =
  | 'app_download'
  | 'product_review'
  | 'product_overview'
  | 'celebrations'
  | 'faith_inspirational'
  | 'sports'
  | 'entertainment'
  | 'politics'
  | 'health_lifestyle'
  | 'breaking_news'
  | 'education'
  | 'business'
  | 'cybersecurity'
  | 'ai'
  | 'tutorials'
  | 'technology'
  | 'general';

export const EXTENDED_AUTO_DETECT_CATEGORIES: Array<{
  name: string;
  domain: EditorialTopicDomain;
  keywords: string[];
}> = [
  {
    name: 'Lifestyle & Celebrations',
    domain: 'celebrations',
    keywords: [
      'happy new year', 'new year', 'christmas', 'easter', 'eid', 'sallah', 'valentine',
      'independence day', 'birthday', 'anniversary', 'holiday', 'celebration', 'celebrate',
      'festival', 'thanksgiving', 'season greetings', "season's greetings", 'mother\'s day',
      'father\'s day', 'children\'s day', 'workers day', 'democracy day', 'festive', 'fireworks',
      'new year wishes', 'new year message', 'new year goals', 'new year resolutions', 'boxing day',
    ],
  },
  {
    name: 'Faith & Inspiration',
    domain: 'faith_inspirational',
    keywords: [
      'prayer', 'faith', 'church', 'bible', 'christian', 'christianity', 'islam', 'ramadan',
      'worship', 'sermon', 'inspirational', 'inspiration', 'motivational', 'motivation',
      'blessing', 'grace', 'testimony', 'devotional', 'spiritual', 'god', 'scripture', 'thanksgiving prayer',
    ],
  },
  {
    name: 'Sports',
    domain: 'sports',
    keywords: [
      'football', 'soccer', 'premier league', 'champions league', 'afcon', 'fifa', 'super eagles',
      'basketball', 'nba', 'tennis', 'athletics', 'olympics', 'sports', 'match', 'tournament',
      'coach', 'goal', 'striker', 'stadium', 'league', 'world cup', 'boxing', 'cricket', 'formula 1',
    ],
  },
  {
    name: 'Entertainment',
    domain: 'entertainment',
    keywords: [
      'movie', 'film', 'nollywood', 'music', 'afrobeats', 'album', 'concert', 'celebrity',
      'actor', 'actress', 'artist', 'singer', 'entertainment', 'comedy', 'cinema', 'netflix',
      'grammy', 'headies', 'soundtrack', 'showbiz', 'tv show', 'series', 'viral video',
    ],
  },
  {
    name: 'Politics & Governance',
    domain: 'politics',
    keywords: [
      'election', 'president', 'governor', 'senate', 'parliament', 'policy', 'governance',
      'democracy', 'bill', 'minister', 'government', 'civic', 'politics', 'diplomacy',
      'legislation', 'public service', 'national assembly', 'cabinet', 'budget speech',
    ],
  },
  {
    name: 'Health & Lifestyle',
    domain: 'health_lifestyle',
    keywords: [
      'health', 'wellness', 'fitness', 'diet', 'nutrition', 'sleep', 'mental health', 'stress',
      'workout', 'exercise', 'medical', 'doctor', 'hygiene', 'self-care', 'recipe', 'food',
      'travel', 'fashion', 'lifestyle', 'parenting', 'relationship', 'relationships', 'morning routine',
      'habits', 'mindfulness', 'healthy living', 'balance', 'hydration',
    ],
  },
  {
    name: 'Breaking News',
    domain: 'breaking_news',
    keywords: [
      'breaking news', 'breaking', 'latest news', 'developing story', 'press release', 'official announcement',
      'current affairs', 'headline', 'urgent update', 'just in', 'live update', 'national news',
    ],
  },
  {
    name: 'Business & Entrepreneurship',
    domain: 'business',
    keywords: [
      'entrepreneurship', 'entrepreneur', 'small business', 'marketing', 'sales', 'finance',
      'economy', 'economic', 'investment', 'profit', 'leadership', 'management', 'strategy',
      'career', 'money', 'budget', 'tax', 'inflation', 'freelance', 'side hustle', 'customer',
    ],
  },
  {
    name: 'General News',
    domain: 'general',
    keywords: [
      'community', 'society', 'culture', 'trending', 'public', 'africa', 'world',
    ],
  },
];

export const ALL_SUGGESTED_CATEGORY_NAMES: string[] = Array.from(
  new Set([
    ...MASTER_BLOG_CATEGORIES.map((c) => c.name),
    ...EXTENDED_AUTO_DETECT_CATEGORIES.map((c) => c.name),
  ])
);

export function detectTopicDomain(title: string, content: string = ''): EditorialTopicDomain {
  const parsed = extractTopicAndUrls(title);
  if (parsed.isAppDownloadTopic) {
    return 'app_download';
  }
  if (parsed.isReviewTopic) {
    return 'product_review';
  }

  const titleLower = parsed.cleanTopic.toLowerCase();
  const bodySample = String(content || '').replace(/<[^>]*>/g, ' ').toLowerCase().slice(0, 600);

  const checkPatterns: Array<{ domain: EditorialTopicDomain; rx: RegExp }> = [
    { domain: 'celebrations', rx: /\b(happy new year|new year|christmas|easter|eid|sallah|valentine|independence day|birthday|anniversary|holiday|celebration|celebrate|festival|thanksgiving|season'?s greetings|mother'?s day|father'?s day|children'?s day|workers'? day|democracy day|boxing day|fireworks)\b/i },
    { domain: 'faith_inspirational', rx: /\b(prayer|faith|church|bible|christian|christianity|islam|ramadan|worship|sermon|inspirational|motivational|blessing|grace|testimony|devotional|spiritual|scripture)\b/i },
    { domain: 'sports', rx: /\b(football|soccer|premier league|champions league|afcon|fifa|super eagles|basketball|nba|tennis|athletics|olympics|sports|tournament|match preview|world cup|boxing|formula 1)\b/i },
    { domain: 'entertainment', rx: /\b(movie|film|nollywood|music|afrobeats|album|concert|celebrity|actor|actress|singer|entertainment|comedy|cinema|netflix|grammy|headies|showbiz)\b/i },
    { domain: 'politics', rx: /\b(election|president|governor|senate|parliament|governance|democracy|minister|government|politics|diplomacy|legislation|national assembly)\b/i },
    { domain: 'product_overview', rx: /\b(what is|introducing|features of|overview of)\b/i },
    { domain: 'tutorials', rx: /\b(how to|step[- ]by[- ]step|beginner'?s guide|tutorial|walkthrough|guide to|set\s*up|configure|enable|disable|remove|reset|backup|back\s+up|fix)\b/i },
    { domain: 'cybersecurity', rx: /\b(cybersecurity|cyber security|phishing|malware|ransomware|firewall|encryption|2fa|data breach|password hygiene|online scam|waf)\b/i },
    { domain: 'ai', rx: /\b(artificial intelligence|machine learning|deep learning|llm|generative ai|neural network|chatbot|prompt engineering|gemini)\b/i },
    { domain: 'education', rx: /\b(education|school|university|college|student|exam|examination|jamb|waec|neco|cbt|scholarship|curriculum|teacher|academic|study tips|classroom|edtech|admissions)\b/i },
    { domain: 'health_lifestyle', rx: /\b(health|wellness|fitness|diet|nutrition|sleep|mental health|stress|workout|exercise|medical|doctor|hygiene|self-care|recipe|cooking|travel|fashion|lifestyle|parenting|relationship|morning routine)\b/i },
    { domain: 'breaking_news', rx: /\b(breaking news|latest news|developing story|official announcement|current affairs|just in|press release)\b/i },
    { domain: 'business', rx: /\b(business|entrepreneurship|entrepreneur|startup|sme|marketing|sales|finance|economy|investment|profit|leadership|management|budget|tax|inflation|freelance|side hustle|e-commerce)\b/i },
    { domain: 'technology', rx: /\b(technology|tech|software|cloud|hosting|domain|server|internet|coding|programming|typescript|react|api|database|android|ios|mobile app|smartphone|computer|hardware|digital)\b/i },
  ];

  // Strongly prioritize the exact title first
  for (const item of checkPatterns) {
    if (item.rx.test(titleLower)) {
      return item.domain;
    }
  }

  // Fallback to body text if title itself was ambiguous
  if (bodySample) {
    for (const item of checkPatterns) {
      if (item.rx.test(bodySample)) {
        return item.domain;
      }
    }
  }

  return 'general';
}

export function classifyArticleCategory(
  title: string,
  content: string,
  explicitCategory?: string,
  customCategories?: BlogCategory[]
): { category: string; confidence: number; matchedKeywords: string[]; reason: string } {
  const cleanExplicit = String(explicitCategory || '').trim();
  const isAuto = !cleanExplicit || ['auto', 'auto-detect', 'all', 'detect'].includes(cleanExplicit.toLowerCase());

  const titleLower = String(title || '').toLowerCase();
  const bodyLower = String(content || '').replace(/<[^>]*>/g, ' ').toLowerCase();

  const pool: Array<{ name: string; keywords: string[]; source: 'custom' | 'master' | 'extended' }> = [];
  const seenNames = new Set<string>();

  if (Array.isArray(customCategories)) {
    for (const c of customCategories) {
      if (c && c.name && !seenNames.has(c.name.toLowerCase())) {
        seenNames.add(c.name.toLowerCase());
        pool.push({
          name: c.name,
          keywords: Array.isArray(c.keywords) && c.keywords.length > 0
            ? c.keywords
            : [c.name.toLowerCase()],
          source: 'custom',
        });
      }
    }
  }
  for (const c of MASTER_BLOG_CATEGORIES) {
    if (!seenNames.has(c.name.toLowerCase())) {
      seenNames.add(c.name.toLowerCase());
      pool.push({ name: c.name, keywords: c.keywords, source: 'master' });
    }
  }
  for (const c of EXTENDED_AUTO_DETECT_CATEGORIES) {
    if (!seenNames.has(c.name.toLowerCase())) {
      seenNames.add(c.name.toLowerCase());
      pool.push({ name: c.name, keywords: c.keywords, source: 'extended' });
    }
  }

  if (!isAuto) {
    const matchedDef = pool.find((c) => c.name.toLowerCase() === cleanExplicit.toLowerCase());
    return {
      category: matchedDef ? matchedDef.name : cleanExplicit,
      confidence: 1,
      matchedKeywords: [],
      reason: 'Selected by administrator',
    };
  }

  let bestName = '';
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const cat of pool) {
    let score = 0;
    const matches: string[] = [];
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase().trim();
      if (!k) continue;
      // Avoid substring collisions for short tokens like "ai" or "god"
      const useWordBoundary = k.length <= 4 && !k.includes(' ');
      const regex = useWordBoundary ? new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : null;
      const inTitle = regex ? regex.test(titleLower) : titleLower.includes(k);
      const inBody = regex ? regex.test(bodyLower) : bodyLower.includes(k);
      // Multi-word phrases in title get extra precision weight (e.g. "happy new year")
      const phraseBonus = k.includes(' ') ? 3 : 0;
      if (inTitle) {
        score += 5 + phraseBonus;
        matches.push(kw);
      } else if (inBody) {
        score += 1 + (k.includes(' ') ? 1 : 0);
        matches.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestName = cat.name;
      bestMatches = matches;
    }
  }

  // If no strong keyword hit was found, use domain detection instead of blindly defaulting to Technology
  if (!bestName || bestScore === 0) {
    const domain = detectTopicDomain(title, content);
    const domainToCategory: Record<EditorialTopicDomain, string> = {
      app_download: 'Mobile Applications',
      product_review: 'Technology and Innovation',
      product_overview: 'Technology and Innovation',
      celebrations: 'Lifestyle & Celebrations',
      faith_inspirational: 'Faith & Inspiration',
      sports: 'Sports',
      entertainment: 'Entertainment',
      politics: 'Politics & Governance',
      health_lifestyle: 'Health & Lifestyle',
      breaking_news: 'Breaking News',
      education: 'Education and Digital Learning',
      business: 'Business & Entrepreneurship',
      cybersecurity: 'Cybersecurity',
      ai: 'Artificial Intelligence',
      tutorials: 'Digital Skills and Tutorials',
      technology: 'Technology and Innovation',
      general: 'General News',
    };
    bestName = domainToCategory[domain] || 'General News';
  }

  const confidence = Math.min(0.99, bestScore > 0 ? 0.5 + bestScore * 0.06 : 0.65);
  return {
    category: bestName,
    confidence: Number(confidence.toFixed(2)),
    matchedKeywords: Array.from(new Set(bestMatches)).slice(0, 6),
    reason: bestMatches.length > 0
      ? `Detected from keywords: ${Array.from(new Set(bestMatches)).slice(0, 4).join(', ')}`
      : `Matched topic domain: ${bestName}`,
  };
}

export function generateTopicPoolForSettings(
  count: number,
  settings: Partial<GenerationJobSettings>,
  customCategories?: BlogCategory[]
): string[] {
  const safeCount = Math.max(1, Math.min(100, Number(count) || 1));
  const explicitTopics = Array.isArray(settings.topics)
    ? settings.topics.map((t) => String(t).trim()).filter(Boolean)
    : [];

  if (explicitTopics.length >= safeCount) {
    return explicitTopics.slice(0, safeCount);
  }

  const selectedCat = settings.category && !settings.autoDetectCategory && settings.category !== 'auto'
    ? settings.category
    : null;

  const categoryTopicTemplates: Record<string, string[]> = {
    Technology: [
      'Edge Computing and Serverless Web Architectures for Fast African Web Portals',
      'Practical Cybersecurity Hygiene Checklist for Small Businesses and Remote Teams',
      'Progressive Web Apps vs Native Android Apps: Choosing the Right Architecture',
      'API Reliability and Offline-First Caching Strategies for Mobile-First Markets',
      'Cloud Database Scaling Fundamentals: Indexing, Backups, and Zero-Downtime Migrations',
    ],
    'Artificial Intelligence': [
      'How Editorial Teams Use AI Assistants Responsibly Without Compromising Fact-Checking',
      'Practical Workflows for Automating Content Classification and Metadata Tagging with AI',
      'Evaluating Small vs Frontier Language Models for Edge Deployment Costs',
      'Building Guardrails Against Hallucinations in Automated Publishing Pipelines',
      'Prompt Engineering Frameworks for Structured Technical Documentation',
    ],
    Politics: [
      'Digital Public Infrastructure and E-Governance Policy Frameworks in Emerging Economies',
      'How Civic Technology Portals Improve Transparency in Public Service Delivery',
      'Understanding Data Protection and Digital Rights Legislation for Online Publishers',
      'Youth Participation in Civic Policy Dialogues Through Verified Digital Media',
    ],
    'Breaking News': [
      'How Newsrooms Verify Fast-Moving Developing Stories Before Publishing',
      'Editorial Standards for Live Event Coverage and Official Source Attribution',
      'Building Resilient High-Traffic Media Infrastructure for Breaking News Surges',
    ],
    'General News': [
      'Urban Digital Connectivity Trends and Community Internet Hubs Across Nigeria',
      'How Local Journalism Adaptations Build Reader Trust in the Mobile Era',
      'Public Digital Literacy Initiatives Bridging Rural and Urban Information Gaps',
    ],
    Entertainment: [
      'How Independent Nollywood Creators Use Digital Distribution to Reach Global Audiences',
      'Audio Streaming Analytics and Creator Monetization Models in West Africa',
      'Behind the Rise of Short-Form Documentary Storytelling on African Social Platforms',
    ],
    'Celebrity News': [
      'How Modern Public Figures Use Verified Digital Hubs to Manage Fan Communities',
      'Brand Partnerships and Creative Entrepreneurship Among Contemporary African Entertainers',
      'Media Literacy for Readers Navigating Celebrity Profile Updates Online',
    ],
    Business: [
      'Transitioning SMEs From Messaging-Only Selling to Owned E-Commerce Websites',
      'Operational Playbooks for B2B Software Vendors Serving Growing Businesses',
      'Customer Retention Systems: Email Deliverability, Support Tickets, and CRM Basics',
      'Practical Unit Economics for Bootstrapped Digital Media and Software Startups',
    ],
    Education: [
      'Designing Accessible CBT Practice Environments for Secondary and Tertiary Students',
      'Digital Study Habits: Structuring Exam Revision With Spaced Repetition Tools',
      'How Schools Deploy Lightweight Learning Management Portals on Low-Bandwidth Connections',
      'Essential Digital Skills Every Graduate Should Master Before Entering Tech Careers',
    ],
    Sports: [
      'Data Analytics in Modern Football Scouting and Match Preparation',
      'Grassroots Sports Academies and Digital Media Exposure for Emerging Talent',
      'Sports Broadcast Rights and Mobile Streaming Habits Among African Supporters',
    ],
    Lifestyle: [
      'Designing a Sustainable Remote Work Routine Without Digital Burnout',
      'Minimalist Productivity Toolkits for Writers, Developers, and Solo Founders',
      'Balancing Screen Time, Deep Focus, and Creative Habits in an Always-On World',
    ],
    Health: [
      'Telemedicine Adoption and Digital Health Records for Primary Care Access',
      'Ergonomics, Eye Care, and Healthy Posture for Software Developers and Desk Workers',
      'Evidence-Based Sleep Hygiene Habits That Improve Daily Cognitive Focus',
    ],
    Science: [
      'Solar Microgrids and Clean Energy Engineering Innovations for Off-Grid Communities',
      'Earth Observation Satellites and Precision Agriculture Monitoring in West Africa',
      'Open-Access Scientific Repositories Empowering University Researchers',
    ],
    Finance: [
      'Digital Payment Rails, Settlement Reliability, and Merchant Fraud Prevention',
      'Foundational Personal Budgeting Frameworks for Freelancers and Variable Earners',
      'Understanding Merchant Fees, Chargebacks, and Multi-Currency Invoicing Online',
    ],
    'International News': [
      'Cross-Border Digital Trade Agreements and Remote Software Export Opportunities',
      'Global Submarine Fiber Optic Upgrades Expanding Bandwidth Across Continents',
      'International AI Safety Standards and Their Impact on Global Web Publishers',
    ],
    Apps: [
      'Optimizing Android APK Size and Cold-Start Speed for Budget Smartphones',
      'Designing Offline-Ready Study and Utility Apps With Instant Sync',
    ],
  };

  const availableCats = selectedCat
    ? [selectedCat]
    : Array.from(new Set([
        ...MASTER_BLOG_CATEGORIES.map((c) => c.name),
        ...(customCategories || []).map((c) => c.name),
      ]));

  const generatedPool: string[] = [...explicitTopics];
  const usedSet = new Set(generatedPool.map((t) => t.toLowerCase()));
  let cursor = 0;

  while (generatedPool.length < safeCount) {
    const catName = availableCats[cursor % availableCats.length];
    const bank = categoryTopicTemplates[catName] || [
      `Comprehensive Guide to Modern ${catName} Practices and Emerging Perspectives`,
      `Key Fundamentals Shaping ${catName} Readers and Professionals Today`,
      `Practical Frameworks and Verified Insights for ${catName} Decision Makers`,
    ];
    const baseTopic = bank[Math.floor(cursor / availableCats.length) % bank.length];
    const angles = [
      '',
      ' — Practical Implementation Guide',
      ' — Strategic Insights & Best Practices',
      ' — Reader & Operator Checklist',
      ' — Deep-Dive Editorial Analysis',
    ];
    const cycle = Math.floor(cursor / (availableCats.length * bank.length));
    const candidate = cycle === 0 ? baseTopic : `${baseTopic}${angles[cycle % angles.length]} (${cursor + 1})`;
    if (!usedSet.has(candidate.toLowerCase())) {
      usedSet.add(candidate.toLowerCase());
      generatedPool.push(candidate);
    }
    cursor++;
    if (cursor > safeCount * 10 + 100) break;
  }

  return generatedPool.slice(0, safeCount);
}

export function getTargetWordRange(settings?: Partial<GenerationJobSettings>): string {
  if (settings?.wordCountTarget && settings.wordCountTarget >= 250) {
    const minW = Math.max(250, settings.wordCountTarget - 120);
    const maxW = settings.wordCountTarget + 150;
    return `${minW}-${maxW} words`;
  }
  switch (settings?.length) {
    case 'short':
      return '450-650 words';
    case 'long':
      return '1300-1700 words';
    case 'medium':
    default:
      return '800-1150 words';
  }
}

export function buildAiArticlePrompt(
  topic: string,
  settings: Partial<GenerationJobSettings> = {},
  existingTitles: string[] = [],
  pageContext?: AppPageContext | null
): string {
  const parsed = extractTopicAndUrls(topic);
  const cleanTopic = parsed.cleanTopic || String(topic || '').trim();
  const domain = detectTopicDomain(topic);
  const language = settings.language || 'English';
  const wordRange = getTargetWordRange(settings);
  const style = settings.style || 'journalistic';
  const audience = settings.targetAudience || 'General readers, families, professionals, and community members';
  const seoLevel = settings.seoLevel || 'advanced';
  const isManualCat = Boolean(settings.category && !settings.autoDetectCategory && settings.category !== 'auto');
  const categoryList = ALL_SUGGESTED_CATEGORY_NAMES.join(', ');
  const categoryInstruction = isManualCat
    ? `Assign exact category "${settings.category}".`
    : `Analyze the exact topic "${cleanTopic}" and assign the SINGLE most accurate category from: ${categoryList}. NEVER default to Technology unless the topic is genuinely about technology.`;

  const domainToneHint: Record<EditorialTopicDomain, string> = {
    app_download: `This is an APPLICATION DOWNLOAD & INSTALLATION GUIDE for "${pageContext?.name || parsed.extractedAppName || cleanTopic}". Structure it specifically around:
- Introduction explaining what the app is and why someone would download it.
- About ${pageContext?.name || parsed.extractedAppName || 'the App'} (using ONLY verified facts from the topic or supplied page — never invent permissions, file sizes, version numbers, or compatibility).
- Where to Download ${pageContext?.name || parsed.extractedAppName || 'the App'} (reference the official store cleanly without dumping raw URLs inside prose).
- Step-by-Step Instructions for Downloading the Application (numbered list).
- How to Install the Downloaded APK on an Android Phone (if Android/APK or Tonygists App Store applies; otherwise clear platform-neutral installation steps).
- How to Open and Get Started with the Application.
- Frequently Asked Questions relevant specifically to downloading and installing this app.
- Conclusion encouraging readers to use the official destination and ending with a clearly formatted Download Now CTA anchor link (<a href="..." target="_blank" rel="noopener noreferrer">Download Now</a>).`,
    product_review: `This is a PRODUCT/APP REVIEW for "${pageContext?.name || parsed.extractedProductName || cleanTopic}". Cover what the product is, actual verified features/highlights, practical pros and considerations, who it suits best, and a grounded verdict. Never invent fake benchmark scores, pricing, or unverified specs.`,
    product_overview: `This is a PRODUCT OVERVIEW for "${pageContext?.name || parsed.extractedProductName || cleanTopic}". Explain clearly what the product is, what problem it addresses, its real verified features, practical use cases, and how to get started. Never invent unverified features or requirements.`,
    celebrations: 'This is a celebratory/holiday article. Write with warmth, gratitude, hope, meaningful reflection, heartfelt shareable wishes/messages, practical fresh-start ideas, and an uplifting conclusion. Do NOT inject software or technology jargon.',
    faith_inspirational: 'Write with sincerity, warmth, hope, and encouraging reflection suitable for a general faith-friendly and inspirational readership.',
    sports: 'Write with energetic, fair sports journalism covering context, key storylines, teamwork, fan engagement, and verified principles without fabricating scores, dates, or player quotes.',
    entertainment: 'Write with engaging cultural and entertainment journalism exploring creative craft, audience trends, and industry context without inventing gossip or quotes.',
    politics: 'Write with balanced, neutral, non-partisan civic journalism focused on verified public-policy principles, citizen participation, and official sources.',
    health_lifestyle: 'Write practical, supportive wellness and lifestyle guidance rooted in widely accepted everyday habits, explicitly avoiding unverified medical claims.',
    breaking_news: 'Write clear, objective newsroom prose. Do NOT fabricate breaking events, quotes, casualty counts, dates, or named sources. Clearly note where readers should verify developing facts through official announcements.',
    education: 'Write clear, encouraging educational journalism offering actionable study strategies, academic insights, and verified learning frameworks.',
    business: 'Write sharp, practical business and entrepreneurship guidance with realistic strategies for operators, freelancers, and growing teams.',
    cybersecurity: 'Write clear, defensive digital safety advice with actionable hygiene steps for everyday users and organizations.',
    ai: 'Write balanced, accurate analysis of artificial intelligence grounded in verifiable capabilities, limitations, and responsible use.',
    tutorials: 'Write a genuine, topic-specific step-by-step tutorial with concrete numbered steps tied directly to the requested subject. Explain technical processes in simple language and include practical examples.',
    technology: 'Write insightful, accessible technology journalism focusing on real-world utility, trade-offs, and practical reliability.',
    general: 'Write clear, engaging, human-readable editorial journalism directly addressing every angle of the requested title.',
  };

  const urlContextLines: string[] = [];
  if (parsed.primaryUrl) {
    urlContextLines.push(`SUPPLIED OFFICIAL URL: ${parsed.primaryUrl}`);
    urlContextLines.push(
      parsed.isAppDownloadTopic
        ? '- Present this URL cleanly as a clickable Download Now call-to-action link (<a href="' + parsed.primaryUrl + '" target="_blank" rel="noopener noreferrer">Download Now</a>). NEVER paste the raw URL inside the article title, headings, slug, or awkwardly inside sentences.'
        : '- Reference this URL cleanly as an HTML anchor link (<a href="' + parsed.primaryUrl + '" target="_blank" rel="noopener noreferrer">...</a>) with descriptive link text. NEVER paste the raw URL inside the title, headings, or slug.'
    );
  }
  if (pageContext) {
    urlContextLines.push('VERIFIED INFORMATION FETCHED FROM THE SUPPLIED PAGE (use only these real details; do NOT invent missing specs):');
    if (pageContext.name) urlContextLines.push(`- Name: ${pageContext.name}`);
    if (pageContext.description) urlContextLines.push(`- Description: ${pageContext.description}`);
    if (pageContext.category) urlContextLines.push(`- Category: ${pageContext.category}`);
    if (pageContext.version) urlContextLines.push(`- Version: ${pageContext.version}`);
    if (pageContext.developer) urlContextLines.push(`- Developer: ${pageContext.developer}`);
    if (pageContext.operatingSystem) urlContextLines.push(`- Operating System: ${pageContext.operatingSystem}`);
  } else if (parsed.primaryUrl) {
    urlContextLines.push('NOTE: Automated page details were not available. Do NOT invent version numbers, file sizes, specific permissions, minimum Android versions, or unverified features.');
  }

  const urlContextBlock = urlContextLines.length > 0 ? `\n\n${urlContextLines.join('\n')}` : '';
  const customNote = settings.customInstruction ? `\nADDITIONAL EDITORIAL GUIDELINES: ${settings.customInstruction}` : '';
  const avoidTitles = existingTitles.length > 0
    ? `\nAVOID DUPLICATING EXISTING HEADLINES LIKE: ${existingTitles.slice(0, 12).join(' | ')}`
    : '';

  return `
You are a senior editor and subject-matter journalist at TonyGists Media & Tech Hub (https://www.tonygists.name.ng).
Write a complete, original, high-value, topic-specific article directly addressing the exact topic below:
"${cleanTopic}"${urlContextBlock}

STRICT TOPIC FIDELITY (HIGHEST PRIORITY):
- Every section, heading, subheading, example, keyword, tag, URL slug, and featured image suggestion MUST directly serve "${cleanTopic}".
- NEVER change the user's topic into a general motivational, productivity, or generic checklist article.
- DOMAIN GUIDANCE: ${domainToneHint[domain]}

STRICTLY PROHIBITED GENERIC AI FILLER (DO NOT USE ANY OF THESE):
- "Clarify Your Goal First"
- "Prepare Your Essentials"
- "Complete One Step at a Time"
- "Common Mistakes to Avoid"
- "Test and Refine"
- "With patience and a structured checklist"
- Any vague advice about writing down goals, gathering notes/materials, rushing multiple steps, or bookmarking for a refresher.

STRICT EDITORIAL & FACT-CHECKING RULES:
1. ZERO FABRICATION: Never invent application features, permissions, file sizes, version numbers, compatibility requirements, breaking news events, quotes, exact percentages, scores, or citations.
2. ORIGINALITY & RELEVANCE: Write for the reader, not to fill space. Relevance, accuracy, and usefulness matter more than article length.
3. LANGUAGE & STYLE: Write fluently in ${language}. Use a ${style} writing tone tailored for: ${audience}.
4. STRUCTURE & HTML FORMAT: Return clean semantic HTML in "content" using ONLY <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <a>, and <blockquote> tags (no markdown, no <h1>, no inline scripts). Include an engaging introduction, topic-specific headings/subheadings, practical steps or explanations, and a meaningful conclusion directly tied to "${cleanTopic}". Target length: ${wordRange}.
5. CATEGORY: ${categoryInstruction}
6. SEO & VISUALS (${seoLevel.toUpperCase()}): Craft a clean, compelling SEO title (<= 75 chars, NO raw URLs), a clean lowercase hyphenated URL slug (NO URLs), a 140-160 character metaDescription, concise metaTitle, 5-8 relevant tags, comma-separated seoKeywords, a descriptive featuredImageSuggestion, and 4-6 suggestedImageKeywords.${customNote}${avoidTitles}

Return ONLY a valid JSON object with these exact keys:
{
  "title": "Clean, topic-specific headline without raw URLs",
  "slug": "clean-seo-url-slug",
  "excerpt": "Concise 1-2 sentence summary directly about the topic",
  "content": "<p>Engaging introduction...</p><h2>...</h2><p>...</p>",
  "category": "Single most accurate category",
  "tags": ["Tag1", "Tag2", "Tag3", "Tag4", "Tag5"],
  "metaTitle": "SEO Meta Title | TonyGists Media & Tech Hub",
  "metaDescription": "Compelling 140-160 character SEO meta description",
  "seoKeywords": "keyword one, keyword two, keyword three, keyword four, keyword five",
  "featuredImageSuggestion": "Clear description of the ideal featured cover image for this article",
  "suggestedImageKeywords": ["keyword1", "keyword2", "keyword3", "keyword4"],
  "language": "${language}"
}
`.trim();
}

export function stripHtmlTags(html: string): string {
  return String(html || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateReadingTime(html: string): string {
  const words = stripHtmlTags(html).split(' ').filter(Boolean).length;
  const mins = Math.max(2, Math.ceil(words / 200));
  return `${mins} min read`;
}

function escapeHtmlBasic(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCleanDestinationLabel(parsed: ParsedTopicInfo, pageContext?: AppPageContext | null): string {
  if (parsed.isTonygistsAppStoreUrl) return 'Tonygists App Store';
  if (pageContext?.developer && parsed.urlHost) return `${parsed.urlHost}`;
  if (parsed.urlHost) return parsed.urlHost.replace(/^www\./i, '');
  return 'the official download page';
}

function buildReferenceLinkBlock(parsed: ParsedTopicInfo, pageContext?: AppPageContext | null): string {
  if (!parsed.primaryUrl) return '';
  const valid = isSafePublicHttpUrl(parsed.primaryUrl);
  if (!valid) return '';
  const href = escapeHtmlBasic(valid.toString());
  const label = escapeHtmlBasic(pageContext?.name || getCleanDestinationLabel(parsed, pageContext));
  return `<p><strong>Official Resource:</strong> <a href="${href}" target="_blank" rel="noopener noreferrer">Visit ${label}</a></p>`;
}

function buildAppDownloadArticleContent(
  parsed: ParsedTopicInfo,
  pageContext?: AppPageContext | null,
  customInstruction?: string
): { headline: string; excerpt: string; content: string; tags: string[] } {
  const appName = (pageContext?.name || parsed.extractedAppName || parsed.cleanTopic)
    .replace(/\b(how to download|download|install)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || 'the Application';
  const safeApp = escapeHtmlBasic(appName);
  const storeLabel = getCleanDestinationLabel(parsed, pageContext);
  const safeStore = escapeHtmlBasic(storeLabel);
  const isAndroid =
    parsed.isApkOrAndroidTopic ||
    Boolean(pageContext?.operatingSystem && /android/i.test(pageContext.operatingSystem));
  const validUrl = parsed.primaryUrl ? isSafePublicHttpUrl(parsed.primaryUrl) : null;
  const safeHref = validUrl ? escapeHtmlBasic(validUrl.toString()) : '';

  const headline = isAndroid
    ? `How to Download and Install ${appName} on Android`
    : `How to Download and Install ${appName}`;

  const verifiedDesc = pageContext?.description ? pageContext.description.trim() : '';
  const safeVerifiedDesc = verifiedDesc ? escapeHtmlBasic(verifiedDesc) : '';
  const isCallBlocker = /call\s*blocker/i.test(appName);

  const introPurpose = safeVerifiedDesc
    ? safeVerifiedDesc
    : isCallBlocker
      ? `${safeApp} is a utility application designed to help users manage and reduce unwanted phone calls.`
      : `${safeApp} is a software application listed on ${safeStore}.`;

  const excerpt = safeVerifiedDesc
    ? `Learn how to safely download and install ${appName} from ${storeLabel}. ${verifiedDesc}`.slice(0, 195)
    : `Step-by-step instructions to find, download, and install ${appName}${isAndroid ? ' on Android' : ''} from ${storeLabel}.`;

  const verifiedDetailsItems: string[] = [];
  if (pageContext?.developer) {
    verifiedDetailsItems.push(`<li><strong>Publisher / Developer:</strong> ${escapeHtmlBasic(pageContext.developer)}</li>`);
  }
  if (pageContext?.category) {
    verifiedDetailsItems.push(`<li><strong>Category:</strong> ${escapeHtmlBasic(pageContext.category)}</li>`);
  }
  if (pageContext?.version) {
    verifiedDetailsItems.push(`<li><strong>Listed Version:</strong> ${escapeHtmlBasic(pageContext.version)}</li>`);
  }
  if (pageContext?.operatingSystem) {
    verifiedDetailsItems.push(`<li><strong>Platform:</strong> ${escapeHtmlBasic(pageContext.operatingSystem)}</li>`);
  }

  const downloadCtaBlock = safeHref
    ? `<p><strong>Download Now:</strong> <a href="${safeHref}" target="_blank" rel="noopener noreferrer">Download ${safeApp} from ${safeStore}</a></p>`
    : '';

  const instructionBlock = customInstruction && customInstruction.trim()
    ? `<h3>Editorial Note</h3><p>${escapeHtmlBasic(customInstruction.trim())}</p>`
    : '';

  const installSection = isAndroid
    ? `
      <h2>How to Install the Downloaded APK on an Android Phone</h2>
      <p>Because ${safeApp} is downloaded directly as an Android installation file (APK) from ${safeStore}, follow these simple steps to complete installation:</p>
      <ol>
        <li><strong>Open Your Downloads Folder:</strong> Pull down your notification bar and tap the completed download notification, or open your phone&apos;s File Manager and go to the <strong>Downloads</strong> folder.</li>
        <li><strong>Tap the ${safeApp} APK File:</strong> Select the downloaded installation file to begin setup.</li>
        <li><strong>Allow Browser Installation (If Prompted):</strong> Android may ask you to allow your browser or file manager to install apps. Tap <strong>Settings</strong>, switch on the permission for that source, and return to the installer.</li>
        <li><strong>Confirm Installation:</strong> Tap <strong>Install</strong> and wait a few moments until Android finishes installing the application.</li>
        <li><strong>Finish Setup:</strong> Once installed, tap <strong>Open</strong> (or <strong>Done</strong>) to exit the installer cleanly.</li>
      </ol>
      <p><em>Tip:</em> After installation completes, you can switch off the temporary &ldquo;Install unknown apps&rdquo; toggle for your browser in your device settings for added peace of mind.</p>
    `
    : `
      <h2>How to Install ${safeApp}</h2>
      <ol>
        <li><strong>Locate the Downloaded File:</strong> Open your device&apos;s Downloads folder or notification shade after the download completes.</li>
        <li><strong>Start the Installer:</strong> Open the downloaded file and follow the standard installation prompts displayed by your device.</li>
        <li><strong>Review Official Listing Requirements:</strong> Check the official listing page on ${safeStore} if your device displays a compatibility or storage notice.</li>
      </ol>
    `;

  const content = `
    <p>${introPurpose} If you want a reliable, straightforward way to get ${safeApp}${isAndroid ? ' on your Android phone' : ''}, downloading it from the official source ensures you receive the authentic application listing without risking misleading third-party downloads.</p>

    <h2>About ${safeApp}</h2>
    <p>${safeVerifiedDesc || `${safeApp} is offered through ${safeStore}, where visitors can review the app&apos;s current listing details, description, and download options before installing.`}${isCallBlocker && !safeVerifiedDesc ? ' Checking the official app listing lets you see the exact call-blocking options, supported devices, and release details currently provided by the publisher.' : ''}</p>
    ${verifiedDetailsItems.length > 0 ? `<ul>${verifiedDetailsItems.join('\n')}</ul>` : ''}

    <h2>Where to Download ${safeApp}</h2>
    <p>Always download ${safeApp} directly from the official ${safeStore} listing rather than random mirror sites or forwarded chat files. Using the official page helps ensure you get the latest published package directly from the source.</p>
    ${downloadCtaBlock}

    <h2>Step-by-Step Instructions for Downloading ${safeApp}</h2>
    <ol>
      <li><strong>Open the Official Download Page:</strong> Use the <strong>Download Now</strong> link above to go straight to the ${safeApp} listing on ${safeStore}.</li>
      <li><strong>Confirm the App Listing:</strong> Check that the title clearly shows <strong>${safeApp}</strong> and review any version, publisher, or compatibility information displayed on the page.</li>
      <li><strong>Tap the Download Button:</strong> Start the download using your mobile browser over a stable Wi-Fi or mobile data connection.</li>
      <li><strong>Wait for the Download to Finish:</strong> Keep your browser open until the file download notification shows that it has completed cleanly.</li>
    </ol>

    ${installSection}

    <h2>How to Open and Get Started with ${safeApp}</h2>
    <ol>
      <li><strong>Launch ${safeApp}:</strong> Find the ${safeApp} icon on your home screen or in your app drawer and tap it to open.</li>
      <li><strong>Follow the In-App Prompts:</strong> Complete any on-screen setup prompts shown inside the app so it can function as intended on your device.</li>
      <li><strong>Review Your Settings:</strong> Take a moment to explore the app&apos;s main controls and customize preferences according to your needs.</li>
    </ol>

    <h2>Frequently Asked Questions</h2>
    <h3>Where should I download ${safeApp} safely?</h3>
    <p>Download ${safeApp} directly from the official ${safeStore} listing linked in this article. Avoid unofficial download directories or modified files shared elsewhere.</p>
    <h3>What if the APK file does not install on my Android phone?</h3>
    <p>First check that your phone has enough free storage space and that the file finished downloading completely. If Android blocks the installer, grant temporary permission for your browser or file manager to install apps from that source, then tap the file again. You can also check the official listing page for any stated device compatibility details.</p>
    <h3>How do I check the latest version or app details?</h3>
    <p>Visit the official ${safeApp} listing on ${safeStore} at any time to confirm current release information, publisher notes, and updates.</p>
    <h3>Do I need to pay to use the official download page?</h3>
    <p>Check the official listing on ${safeStore} directly for current availability and any app details provided by the publisher.</p>

    ${instructionBlock}

    <h2>Conclusion</h2>
    <p>Getting ${safeApp} installed${isAndroid ? ' on your Android phone' : ''} is quick and straightforward when you use the official ${safeStore} page and follow the download and installation steps above. Use the link below to visit the official destination and download ${safeApp} safely.</p>
    ${downloadCtaBlock}
  `.trim();

  const tags = Array.from(
    new Set([
      appName.slice(0, 32),
      isAndroid ? 'Android Apps' : 'App Download',
      isAndroid ? 'APK Installation' : 'Software Guide',
      parsed.isTonygistsAppStoreUrl ? 'Tonygists App Store' : 'Mobile Applications',
      'Download Guide',
    ])
  ).slice(0, 6);

  return { headline, excerpt, content, tags };
}

function buildDomainArticleContent(
  cleanTopic: string,
  domain: EditorialTopicDomain,
  category: string,
  audience: string,
  lengthMode: 'short' | 'medium' | 'long',
  style: string,
  seed: number,
  customInstruction?: string,
  parsedInfo?: ParsedTopicInfo,
  pageContext?: AppPageContext | null
): { headline: string; excerpt: string; content: string; tags: string[] } {
  const parsed = parsedInfo || extractTopicAndUrls(cleanTopic);
  const topicText = parsed.cleanTopic || cleanTopic;
  const safeTopic = escapeHtmlBasic(topicText);
  const safeAudience = escapeHtmlBasic(audience);
  const yearMatch = topicText.match(/\b(20\d{2})\b/);
  const topicYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear() + 1);
  const instructionBlock = customInstruction && customInstruction.trim()
    ? `<h3>Editorial Note</h3><p>${escapeHtmlBasic(customInstruction.trim())}</p>`
    : '';
  const refLinkBlock = domain !== 'app_download' ? buildReferenceLinkBlock(parsed, pageContext) : '';

  if (domain === 'app_download') {
    return buildAppDownloadArticleContent(parsed, pageContext, customInstruction);
  }

  if (domain === 'product_review') {
    const productName = pageContext?.name || parsed.extractedProductName || topicText;
    const safeProduct = escapeHtmlBasic(productName);
    const descLine = pageContext?.description
      ? escapeHtmlBasic(pageContext.description)
      : `${safeProduct} offers a dedicated option worth evaluating carefully against your actual needs.`;
    const headline = /review/i.test(topicText) ? topicText : `${productName} Review: Features, Practical Value & Verdict`;
    const excerpt = `An honest, grounded review of ${productName}, examining what it offers, who it suits best, and what to verify before using it.`.slice(0, 195);
    const content = `
      <p>${descLine} This review takes a straightforward look at <strong>${safeProduct}</strong> so you can decide whether it fits your day-to-day workflow before trying it out.</p>
      <h2>Overview of ${safeProduct}</h2>
      <p>${pageContext?.description ? escapeHtmlBasic(pageContext.description) : `Before installing or choosing ${safeProduct}, check the official product page to verify current features, supported platforms, and release information.`}</p>
      ${pageContext?.category || pageContext?.version || pageContext?.developer ? `<ul>
        ${pageContext.developer ? `<li><strong>Developer:</strong> ${escapeHtmlBasic(pageContext.developer)}</li>` : ''}
        ${pageContext.category ? `<li><strong>Category:</strong> ${escapeHtmlBasic(pageContext.category)}</li>` : ''}
        ${pageContext.version ? `<li><strong>Version Listed:</strong> ${escapeHtmlBasic(pageContext.version)}</li>` : ''}
      </ul>` : ''}
      <h2>What to Evaluate Before Using ${safeProduct}</h2>
      <ul>
        <li><strong>Core Purpose:</strong> Check whether the main functions listed on the official page match the exact problem you want to solve.</li>
        <li><strong>Ease of Setup:</strong> Review how straightforward it is to install, configure, and access everyday options.</li>
        <li><strong>Compatibility &amp; Updates:</strong> Confirm supported devices and recent update notes directly from the publisher.</li>
      </ul>
      <h2>Who ${safeProduct} Is Best Suited For</h2>
      <p>${safeProduct} is most useful for ${safeAudience} looking for a focused tool that matches the capabilities described on its official listing page.</p>
      ${refLinkBlock}
      ${instructionBlock}
      <h2>Final Verdict</h2>
      <p>Choosing <strong>${safeProduct}</strong> comes down to verifying that its official features meet your real needs. Review the official listing directly and test how well it fits your daily routine.</p>
    `.trim();
    return {
      headline,
      excerpt,
      content,
      tags: [productName.slice(0, 32), 'Review', 'Apps & Software', 'TonyGists'],
    };
  }

  if (domain === 'product_overview') {
    const productName = pageContext?.name || parsed.extractedProductName || topicText;
    const safeProduct = escapeHtmlBasic(productName);
    const headline = topicText.length >= 18 && topicText.length <= 78 ? topicText : `${productName}: What It Is and How It Works`;
    const excerpt = (pageContext?.description || `A clear introduction to ${productName}, explaining its purpose, verified details, and how readers can get started.`).slice(0, 195);
    const content = `
      <p>${pageContext?.description ? escapeHtmlBasic(pageContext.description) : `<strong>${safeProduct}</strong> is designed to address a specific user need in a straightforward way. Here is a clear overview of what it is and how to explore it responsibly.`}</p>
      <h2>What ${safeProduct} Does</h2>
      <p>Understanding <strong>${safeProduct}</strong> starts with reviewing its primary purpose directly on the official page, so you know exactly what features and capabilities are currently included.</p>
      <h2>How to Get Started With ${safeProduct}</h2>
      <ol>
        <li>Visit the official page for ${safeProduct} to confirm the latest available information.</li>
        <li>Check compatibility with your device and review any setup guidance provided by the publisher.</li>
        <li>Start with the core features and adjust settings only as needed.</li>
      </ol>
      ${refLinkBlock}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Whether you are evaluating <strong>${safeProduct}</strong> for personal or professional use, relying on verified official details ensures a smooth and reliable experience.</p>
    `.trim();
    return {
      headline,
      excerpt,
      content,
      tags: [productName.slice(0, 32), 'Product Overview', 'Technology', 'TonyGists'],
    };
  }

  if (domain === 'celebrations') {
    const isNewYear = /new year/i.test(cleanTopic);
    const headline = isNewYear
      ? `${cleanTopic}: Welcoming a Year of Hope, Gratitude, and Fresh Beginnings`
      : `${cleanTopic}: Warm Wishes, Reflections, and Meaningful Ways to Celebrate`;
    const excerpt = isNewYear
      ? `Celebrate ${cleanTopic} with heartfelt wishes, quiet reflections on the year behind us, and practical ideas for stepping into ${topicYear} with hope, purpose, and gratitude.`
      : `Warm reflections, thoughtful messages, and meaningful ideas to celebrate ${cleanTopic} with family, friends, and community.`;
    const extraLong = lengthMode === 'long'
      ? `
        <h2>Simple Rituals for a More Meaningful ${isNewYear ? topicYear : 'Season'}</h2>
        <p>Meaningful celebrations rarely depend on grand spending. Small, intentional traditions create memories that stay with loved ones long after the decorations come down.</p>
        <ol>
          <li><strong>Write Down Three Moments of Gratitude:</strong> Capture lessons, relationships, and quiet breakthroughs worth remembering.</li>
          <li><strong>Reconnect With Someone You Appreciate:</strong> Send a sincere voice note, call, or handwritten message to a mentor, relative, or old friend.</li>
          <li><strong>Set One Gentle Focus for the Season:</strong> Pick a guiding theme—such as peace, learning, consistency, or generosity—to shape your everyday choices.</li>
          <li><strong>Give Back Locally:</strong> Sharing encouragement, time, or a thoughtful gesture brings joy to both the giver and the community.</li>
        </ol>
      `
      : '';
    const content = isNewYear
      ? `
        <p>As the calendar turns, <strong>${safeTopic}</strong> invites us to pause between where we have been and everything waiting ahead. A new year is more than a change of date—it is a welcome chance to breathe deeply, appreciate the people who walked with us, and step forward into ${topicYear} with renewed hope and clarity.</p>
        <h2>Reflecting With Gratitude Before Looking Ahead</h2>
        <p>Every passing year carries a mix of proud milestones, quiet endurance, and unexpected lessons. Before rushing into resolutions, take a moment to acknowledge the progress you made—the challenges you navigated, the skills you strengthened, and the kindness you received along the way. Gratitude anchors our optimism and reminds us how far we have come.</p>
        <h2>Heartfelt ${safeTopic} Wishes to Share</h2>
        <p>Whether you are greeting family members, colleagues, friends, or readers, sincere words always mean the most. Here are warm wishes you can share freely:</p>
        <ul>
          <li><strong>For Family:</strong> Wishing our home warmth, good health, laughter, and peaceful moments throughout ${topicYear}. Happy New Year!</li>
          <li><strong>For Friends:</strong> May ${topicYear} reward your patience with brighter mornings, meaningful opportunities, and memories worth smiling about.</li>
          <li><strong>For Colleagues &amp; Community:</strong> Thank you for every shared effort over the past year. Wishing you steady growth, fulfillment, and joyful breakthroughs in ${topicYear}.</li>
        </ul>
        ${lengthMode === 'short' ? '' : `
        <h2>Practical Ways to Begin ${topicYear} With Purpose</h2>
        <p>Lasting progress comes from small, steady habits rather than overwhelming lists. As you welcome ${safeTopic}, consider focusing on a few realistic priorities:</p>
        <ul>
          <li><strong>Protect Your Well-Being:</strong> Prioritize restful sleep, regular movement, and calm moments away from constant noise.</li>
          <li><strong>Choose Clear, Realistic Goals:</strong> Narrow your ambitions down to two or three commitments you genuinely care about and review them monthly.</li>
          <li><strong>Nurture Real Relationships:</strong> Make time for honest conversations, shared meals, and community encouragement.</li>
          <li><strong>Keep Learning With Curiosity:</strong> Pick one skill, habit, or subject that excites you and grow steadily week by week.</li>
        </ul>
        <h3>Celebrating Responsibly and Inclusively</h3>
        <p>As communities gather to celebrate, remember that everyone enters a new year from a different chapter. A kind check-in, a thoughtful greeting, or a calm moment of encouragement can brighten someone else's start to ${topicYear}.</p>
        `}
        ${extraLong}
        ${instructionBlock}
        <h2>Wishing You a Bright and Joyful ${topicYear}</h2>
        <p>From all of us at TonyGists Media &amp; Tech Hub, we wish you and your loved ones peace, sound health, renewed courage, and genuine joy in ${topicYear}. May the days ahead be filled with purpose, kindness, and meaningful beginnings. <strong>${safeTopic}!</strong></p>
      `.trim()
      : `
        <p><strong>${safeTopic}</strong> is a special occasion that brings people together to pause, express gratitude, and celebrate what matters most. Shared moments of joy strengthen bonds across families, friendships, and communities.</p>
        <h2>Why ${safeTopic} Means So Much</h2>
        <p>Celebrations give us space to appreciate everyday blessings, honor traditions, and welcome fresh encouragement. Whether marked with a quiet reflection at home or a cheerful gathering, the heart of the occasion lies in sincerity and togetherness.</p>
        <h2>Warm Messages You Can Share</h2>
        <ul>
          <li><strong>To Loved Ones:</strong> Wishing you warmth, peace, laughter, and lasting happiness on ${safeTopic}.</li>
          <li><strong>To Friends &amp; Neighbors:</strong> May this celebration bring fresh hope, bright moments, and joyful memories your way.</li>
          <li><strong>To Colleagues &amp; Readers:</strong> Thank you for being part of our journey—wishing you a wonderful and uplifting ${safeTopic}.</li>
        </ul>
        ${extraLong}
        ${instructionBlock}
        <h2>Conclusion</h2>
        <p>As you mark <strong>${safeTopic}</strong>, cherish the people around you, take pride in the road traveled so far, and carry kindness and optimism into the days ahead.</p>
      `.trim();

    return {
      headline,
      excerpt: excerpt.slice(0, 195),
      content,
      tags: isNewYear
        ? ['Happy New Year 2027', 'New Year Wishes', 'Celebrations', 'Fresh Beginnings', 'Inspiration', 'Lifestyle'].map((t) => t.replace('2027', topicYear))
        : [cleanTopic.slice(0, 32), 'Celebrations', 'Wishes', 'Lifestyle', 'Community'],
    };
  }

  if (domain === 'faith_inspirational') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Words of Hope, Strength, and Daily Encouragement`;
    const excerpt = `An uplifting, heartfelt reflection on ${cleanTopic}, offering calm perspective, encouragement, and practical wisdom for everyday life.`;
    const content = `
      <p>In busy and uncertain seasons, taking a quiet moment to reflect on <strong>${safeTopic}</strong> restores peace and renews inner strength. Sincere reflection helps us move forward with steady hope and deeper gratitude.</p>
      <h2>Finding Calm and Purpose Today</h2>
      <p>Lasting encouragement begins with honest presence—acknowledging what feels heavy while choosing to focus on what builds resilience, compassion, and peace of mind for ${safeAudience}.</p>
      <h2>Simple Steps to Carry This Message Forward</h2>
      <ul>
        <li><strong>Begin With Gratitude:</strong> Take a quiet minute each morning to name one blessing or lesson worth appreciating.</li>
        <li><strong>Practice Patience and Kindness:</strong> Extend grace both to yourself and to those navigating their own quiet challenges.</li>
        <li><strong>Stay Consistent in Reflection:</strong> Small daily habits of prayer, journaling, or quiet reading cultivate enduring clarity.</li>
      </ul>
      ${lengthMode === 'long' ? `<h2>Sharing Encouragement With Your Community</h2><p>A thoughtful note, an honest conversation, or a gentle word of reassurance can lift someone else when they need it most. Encouragement multiplies whenever it is shared sincerely.</p>` : ''}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>May your reflections on <strong>${safeTopic}</strong> bring renewed courage, quiet peace, and steady purpose throughout the season ahead.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Faith', 'Inspiration', 'Encouragement', 'Gratitude', 'Reflection'] };
  }

  if (domain === 'education') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Key Insights, Study Tips, and Practical Guidance`;
    const excerpt = `A clear, practical guide covering ${cleanTopic}, structured to help students, educators, and parents stay informed and prepared.`;
    const content = `
      <p>Staying informed and prepared around <strong>${safeTopic}</strong> gives students, educators, and families a clear advantage. Whether revising for upcoming assessments or tracking important academic developments, reliable preparation makes every milestone more manageable.</p>
      <h2>Why ${safeTopic} Matters for Learners and Educators</h2>
      <p>Education works best when information is accurate, easy to understand, and focused on real student progress. For ${safeAudience}, separating verified guidance from unconfirmed rumors prevents unnecessary stress and wasted effort.</p>
      <h2>Practical Preparation &amp; Study Strategies</h2>
      <ul>
        <li><strong>Follow Official Announcements:</strong> Confirm schedules, registration requirements, and policy updates directly from recognized education bodies and school portals.</li>
        <li><strong>Break Topics Into Focused Blocks:</strong> Short, consistent revision sessions with active recall consistently outperform last-minute cramming.</li>
        <li><strong>Track Weak Areas Early:</strong> Practice past questions or review summaries weekly so difficult topics receive steady attention.</li>
        <li><strong>Protect Rest and Focus:</strong> Adequate sleep, hydration, and distraction-free study spaces support stronger memory and calm exam performance.</li>
      </ul>
      ${lengthMode === 'long' ? `<h2>Supporting Students Beyond the Classroom</h2><p>Parents and mentors play a vital role by fostering encouraging routines, realistic expectations, and consistent access to reliable learning materials rather than high-pressure comparisons.</p>` : ''}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Approaching <strong>${safeTopic}</strong> with calm structure, verified sources, and steady effort sets learners up for lasting academic confidence.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Education', 'Students', 'Study Tips', 'Learning', 'Academic Guide'] };
  }

  if (domain === 'health_lifestyle') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Practical Everyday Habits for Balanced Living`;
    const excerpt = `Thoughtful, realistic advice on ${cleanTopic} to support energy, well-being, and sustainable daily routines.`;
    const content = `
      <p>Small daily habits often create the biggest difference in how we feel and perform. Exploring <strong>${safeTopic}</strong> with a realistic, balanced mindset makes healthy living far easier to maintain over the long run.</p>
      <h2>Focusing on What Truly Supports Well-Being</h2>
      <p>Lasting wellness rarely comes from extreme short-term rules. For ${safeAudience}, steady foundations—quality rest, nutritious meals, movement, and supportive social connections—carry far more value than fleeting trends.</p>
      <h2>Actionable Daily Steps</h2>
      <ul>
        <li><strong>Start Small and Consistent:</strong> Pick one manageable adjustment you can repeat daily before adding another.</li>
        <li><strong>Listen to Your Energy Levels:</strong> Notice which routines genuinely leave you refreshed and which quietly drain your focus.</li>
        <li><strong>Seek Qualified Guidance When Needed:</strong> For personal medical or clinical concerns, always consult a licensed healthcare professional rather than relying solely on online summaries.</li>
      </ul>
      ${lengthMode === 'long' ? `<h2>Building a Sustainable Weekly Rhythm</h2><p>Pairing simple evening wind-down routines with planned breaks during the day helps protect mental clarity and prevents gradual burnout.</p>` : ''}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Approaching <strong>${safeTopic}</strong> with patience and consistency turns good intentions into calm, sustainable habits that support everyday life.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Health & Lifestyle', 'Wellness', 'Daily Habits', 'Self-Care', 'Well-Being'] };
  }

  if (domain === 'sports') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Key Storylines, Analysis, and What to Watch`;
    const excerpt = `A balanced sports perspective on ${cleanTopic}, examining preparation, teamwork, tactics, and what fans should watch next.`;
    const content = `
      <p>Few moments unite fans and spark conversation like <strong>${safeTopic}</strong>. Beyond the excitement of competition, great sporting stories are shaped by preparation, discipline, teamwork, and composure under pressure.</p>
      <h2>Key Factors That Shape High-Level Performance</h2>
      <ul>
        <li><strong>Tactical Preparation:</strong> Adapting formations, pacing, and game plans to opponents rather than relying on reputation alone.</li>
        <li><strong>Squad Depth &amp; Recovery:</strong> Managing training loads and travel fatigue so players stay sharp in decisive moments.</li>
        <li><strong>Composure &amp; Teamwork:</strong> Clear communication and shared accountability turn individual talent into consistent results.</li>
      </ul>
      <h3>Following Updates Responsibly</h3>
      <p>Before sharing breaking match news, lineups, or transfer reports, confirm details through official league, club, or federation announcements to avoid unverified speculation.</p>
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>As attention builds around <strong>${safeTopic}</strong>, preparation, discipline, and smart teamwork remain the defining factors that turn memorable fixtures into lasting sporting highlights.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Sports', 'Analysis', 'Teamwork', 'Match Preview', 'Athletics'] };
  }

  if (domain === 'entertainment') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Culture, Creative Highlights, and Audience Perspective`;
    const excerpt = `An engaging look at ${cleanTopic}, exploring storytelling, creative trends, and why audiences are paying attention.`;
    const content = `
      <p><strong>${safeTopic}</strong> highlights how music, film, storytelling, and creative culture continue to connect audiences across borders. Great entertainment resonates because it reflects real emotion, originality, and shared human experience.</p>
      <h2>What Makes Creative Stories Stand Out</h2>
      <ul>
        <li><strong>Authentic Storytelling:</strong> Audiences connect quickly with fresh voices and honest perspectives over recycled formulas.</li>
        <li><strong>Craft &amp; Production Quality:</strong> Thoughtful visuals, sound design, and pacing turn good concepts into lasting favorites.</li>
        <li><strong>Community Engagement:</strong> Fans love sharing reactions, discoveries, and creative conversations around the releases that move them.</li>
      </ul>
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Whether you follow entertainment for relaxation, inspiration, or cultural insight, <strong>${safeTopic}</strong> reminds us of the enduring power of creativity to bring people together.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Entertainment', 'Culture', 'Creative Arts', 'Trending', 'Lifestyle'] };
  }

  if (domain === 'breaking_news' || domain === 'politics') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Context, Key Questions, and Verified Updates`;
    const excerpt = `A balanced editorial overview of ${cleanTopic}, outlining key context and advising readers on tracking verified official updates.`;
    const content = `
      <p>Interest around <strong>${safeTopic}</strong> underscores the importance of clear, calm, and verified reporting. In fast-moving news cycles, separating confirmed facts from early speculation helps readers stay accurately informed.</p>
      <h2>Understanding the Broader Context</h2>
      <p>Developing stories and public affairs topics rarely unfold in isolation. For ${safeAudience}, looking at official statements, established policy frameworks, and long-term public impact provides much stronger clarity than chasing sensational headlines.</p>
      <h2>How to Verify Developing Information</h2>
      <ul>
        <li><strong>Check Primary Sources First:</strong> Look for official releases, verified institutional announcements, and published documentation.</li>
        <li><strong>Watch for Context and Dates:</strong> Confirm whether clips, statements, or headlines are current rather than recycled from earlier events.</li>
        <li><strong>Compare Reputable Outlets:</strong> Cross-checking independent reporting reduces the risk of misinformation and premature conclusions.</li>
      </ul>
      <blockquote>
        <p>Editorial Note: Because developing news can evolve quickly, this draft focuses on verified context and framework rather than unconfirmed figures or quotes. Update specific facts from official primary sources before publishing live.</p>
      </blockquote>
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Staying informed on <strong>${safeTopic}</strong> takes patience, critical reading, and reliance on credible sources. Checking confirmed updates ensures responsible, trustworthy journalism.</p>
    `.trim();
    return {
      headline,
      excerpt,
      content,
      tags: domain === 'politics'
        ? ['Politics', 'Governance', 'Public Affairs', 'Civic Update', 'Analysis']
        : ['Breaking News', 'Latest Update', 'Current Affairs', 'Verified News', 'Editorial'],
    };
  }

  if (domain === 'business') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Practical Strategies for Sustainable Growth`;
    const excerpt = `Actionable business and leadership insights on ${cleanTopic}, focused on clear execution, customer value, and disciplined planning.`;
    const content = `
      <p>Success around <strong>${safeTopic}</strong> comes down to clear thinking, disciplined execution, and genuine value for the people you serve. For ${safeAudience}, strong fundamentals consistently outlast short-lived hype.</p>
      <h2>Core Principles for Smart Execution</h2>
      <ul>
        <li><strong>Solve a Real Customer Need:</strong> Start by understanding the exact problem your audience cares about most before investing heavily.</li>
        <li><strong>Protect Cash Flow &amp; Clarity:</strong> Track real expenses, margins, and measurable outcomes rather than vanity indicators.</li>
        <li><strong>Build Reliable Trust:</strong> Consistent communication, honest pricing, and dependable delivery turn first-time buyers into loyal advocates.</li>
      </ul>
      ${lengthMode === 'long' ? `<h2>Turning Strategy Into Weekly Action</h2><p>Review priorities each week, remove unnecessary complexity, and gather direct customer feedback early so decisions stay grounded in real market needs.</p>` : ''}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Approaching <strong>${safeTopic}</strong> with practical discipline and customer-first focus builds durable momentum and stronger long-term resilience.</p>
    `.trim();
    return { headline, excerpt, content, tags: ['Business', 'Entrepreneurship', 'Strategy', 'Leadership', 'Growth'] };
  }

  if (domain === 'tutorials') {
    const action = (parsed.actionSubject || topicText).replace(/[?!.]+$/g, '').trim();
    const safeAction = escapeHtmlBasic(action);
    const headline = topicText.length >= 20 && topicText.length <= 78
      ? topicText
      : `How to ${action.replace(/^how\s+to\s+/i, '')}: Practical Guide`;
    const excerpt = `A practical, straightforward guide explaining how to ${action.replace(/^how\s+to\s+/i, '')}, with clear instructions and helpful answers.`.slice(0, 195);
    const lowerAction = action.toLowerCase();
    const isAccountOrSecurity = /\b(password|2fa|two[- ]factor|account|login|privacy|security|email|gmail|whatsapp|facebook)\b/i.test(lowerAction);
    const isDeviceOrSettings = /\b(phone|android|iphone|windows|laptop|pc|browser|cache|screen|storage|wifi|wi-fi|bluetooth|settings|update|backup|back up)\b/i.test(lowerAction);

    const stepsHtml = isAccountOrSecurity
      ? `
        <ol>
          <li><strong>Open the Official App or Website:</strong> Sign in directly through the trusted service or official app settings rather than clicking links from messages.</li>
          <li><strong>Go to Account Security or Privacy Settings:</strong> Locate the section related to <strong>${safeAction}</strong> in your account menu.</li>
          <li><strong>Update and Confirm the Setting:</strong> Follow the exact on-screen prompts to apply the change and verify it with your registered phone number, email, or authenticator app if requested.</li>
          <li><strong>Sign Out and Verify It Works:</strong> Refresh your settings page or check your security dashboard to confirm the change is active.</li>
        </ol>
      `
      : isDeviceOrSettings
        ? `
          <ol>
            <li><strong>Open Your Device or App Settings:</strong> Navigate directly to the settings menu responsible for <strong>${safeAction}</strong>.</li>
            <li><strong>Locate the Relevant Option:</strong> Use the Settings search bar if available so you jump straight to the exact control without digging through unrelated menus.</li>
            <li><strong>Apply the Change Carefully:</strong> Toggle or adjust the required setting and read any confirmation prompt before proceeding.</li>
            <li><strong>Confirm the Result:</strong> Re-check the feature or restart the app/device if required so the new configuration takes effect cleanly.</li>
          </ol>
        `
        : `
          <ol>
            <li><strong>Open the Right Tool or Official Source:</strong> Go directly to the platform, menu, or resource required for <strong>${safeAction}</strong>.</li>
            <li><strong>Follow the Required Process for ${safeAction}:</strong> Work through the exact options shown on screen, checking labels carefully before confirming each action.</li>
            <li><strong>Verify the Output:</strong> Confirm that <strong>${safeAction}</strong> completed successfully and check that everything displays or behaves as expected.</li>
            <li><strong>Save Your Changes:</strong> Keep any confirmation notice, updated file, or reference link so you can confirm the outcome later.</li>
          </ol>
        `;

    const content = `
      <p>If you are looking for a clear explanation of <strong>${safeTopic}</strong>, this guide walks through the practical steps in simple language so you can complete <strong>${safeAction}</strong> accurately without guesswork.</p>
      <h2>What You Should Know About ${safeTopic}</h2>
      <p>Before changing settings or starting <strong>${safeAction}</strong>, make sure you are working inside the official app, website, or device menu designed for that task. Following the official process keeps your device and information safe.</p>
      <h2>How to ${escapeHtmlBasic(action.replace(/^how\s+to\s+/i, ''))}</h2>
      ${stepsHtml}
      <h2>Quick Troubleshooting Checks</h2>
      <ul>
        <li>If an option mentioned above appears under a slightly different label, use the search bar inside your app or device settings.</li>
        <li>If a page fails to load or save, check your internet connection and verify that you are signed into the correct account or using an updated version of the app.</li>
      </ul>
      ${refLinkBlock}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>Following the exact official steps for <strong>${safeAction}</strong> helps you finish quickly and accurately. Always check official documentation whenever a platform updates its menus or interface.</p>
    `.trim();
    return { headline, excerpt, content, tags: [action.slice(0, 32), 'How-To', 'Tutorial', 'Practical Guide'] };
  }

  if (domain === 'cybersecurity' || domain === 'ai' || domain === 'technology') {
    const headline = cleanTopic.length >= 20 && cleanTopic.length <= 78 ? cleanTopic : `${cleanTopic}: Benefits, Practical Insights, and What to Know`;
    const excerpt = `A balanced, reader-friendly overview of ${cleanTopic}, highlighting real-world benefits, responsible use, and practical takeaways.`;
    const content = `
      <p>Across work, education, and everyday communication, <strong>${safeTopic}</strong> continues to shape how people solve problems and stay connected. Understanding both its practical strengths and real-world limits helps ${safeAudience} make smarter choices.</p>
      <h2>Key Benefits and Real-World Value</h2>
      <ul>
        <li><strong>Efficiency &amp; Accessibility:</strong> Thoughtful tools streamline repetitive work and expand access to useful information and services.</li>
        <li><strong>Better Organization &amp; Collaboration:</strong> Clear digital workflows help teams, students, and families communicate and coordinate reliably.</li>
        <li><strong>Informed Decision-Making:</strong> Reliable systems make it easier to compare options, track progress, and verify important records.</li>
      </ul>
      <h2>Using Tools Wisely and Safely</h2>
      <p>Technology delivers the most value when paired with strong habits: verify unfamiliar links, protect accounts with strong passwords and multi-factor authentication, safeguard personal privacy, and maintain a healthy balance between screen time and offline life.</p>
      ${lengthMode === 'long' ? `<h2>Looking Ahead With Practical Clarity</h2><p>Rather than chasing every new headline, focus on tools and skills that genuinely save time, improve quality, and remain dependable over time.</p>` : ''}
      ${instructionBlock}
      <h2>Conclusion</h2>
      <p>When approached thoughtfully, <strong>${safeTopic}</strong> becomes a practical asset that supports learning, productivity, and safer everyday living.</p>
    `.trim();
    return {
      headline,
      excerpt,
      content,
      tags: domain === 'cybersecurity'
        ? ['Cybersecurity', 'Online Safety', 'Privacy', 'Data Protection', 'Digital Literacy']
        : domain === 'ai'
          ? ['Artificial Intelligence', 'Innovation', 'Productivity', 'Responsible AI', 'Technology']
          : ['Technology', 'Digital Life', 'Innovation', 'Productivity', 'Insights'],
    };
  }

  // General & Trending domain (completely neutral — zero tech bias)
  const variantOpeners = [
    `Exploring <strong>${safeTopic}</strong> offers a clear opportunity to look closer at what truly matters to readers today.`,
    `People everywhere are paying closer attention to <strong>${safeTopic}</strong>—and for good reason. Clear, honest perspective makes every decision and conversation easier.`,
    `A thoughtful look at <strong>${safeTopic}</strong> starts with practical context, calm analysis, and takeaways designed for ${safeAudience}.`,
  ];
  const opener = variantOpeners[Math.abs(seed) % variantOpeners.length];
  const headline = cleanTopic.length >= 18 && cleanTopic.length <= 80
    ? cleanTopic
    : `${cleanTopic}: Key Insights & Complete Overview`;
  const excerpt = `A clear, balanced overview of ${cleanTopic}, highlighting key perspectives, practical takeaways, and helpful context for ${audience}.`.slice(0, 195);
  const content = `
    <p>${opener}</p>
    <h2>Why ${safeTopic} Deserves Thoughtful Attention</h2>
    <p>Whether you are reading out of curiosity, planning ahead, or sharing helpful information with others, relying on clear and balanced context saves time and builds confidence in a ${style} format tailored for ${safeAudience}.</p>
    <h2>Key Perspectives and Practical Takeaways</h2>
    <ul>
      <li><strong>Focus on Clear Facts:</strong> Separate reliable, verified information from hasty rumors or exaggerated headlines.</li>
      <li><strong>Think About Real-Life Impact:</strong> Ask how the key ideas around ${safeTopic} connect to everyday priorities, communities, and long-term goals.</li>
      <li><strong>Turn Insight Into Action:</strong> Choose simple, realistic next steps rather than trying to change everything overnight.</li>
    </ul>
    ${lengthMode === 'long' ? `<h2>Looking Ahead</h2><p>As conversations around ${safeTopic} continue to evolve, staying curious, grounded, and open to thoughtful perspectives ensures smarter choices and richer discussions.</p>` : ''}
    ${instructionBlock}
    <h2>Conclusion</h2>
    <p>Taking a clear, reader-first look at <strong>${safeTopic}</strong> brings lasting value, deeper understanding, and practical encouragement for the journey ahead.</p>
  `.trim();

  const rawTags = [
    category,
    ...cleanTopic.split(/\s+/).filter((w) => w.length > 4).slice(0, 3),
    'TonyGists',
  ];
  const tags = Array.from(new Set(rawTags.map((t) => t.replace(/[^a-zA-Z0-9\s-]/g, '').trim()).filter(Boolean))).slice(0, 6);
  return { headline, excerpt, content, tags };
}

export function buildStructuredFallbackArticle(
  topic: string,
  settings: Partial<GenerationJobSettings> = {},
  seed: number = Date.now(),
  customCategories?: BlogCategory[],
  pageContext?: AppPageContext | null
): {
  title: string;
  slug: string;
  excerpt: string;
  summary: string;
  content: string;
  category: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
  seoKeywords: string;
  language: string;
  readingTime: string;
  featuredImage: string;
  imageUrl: string;
  featuredImageSuggestion: string;
  suggestedImageKeywords: string[];
} {
  const parsed = extractTopicAndUrls(topic || 'Latest Editorial Insights & Practical Perspectives');
  const cleanTopic = parsed.cleanTopic || String(topic || 'Latest Editorial Insights & Practical Perspectives').trim();
  const domain = detectTopicDomain(topic);
  const classification = classifyArticleCategory(
    cleanTopic,
    cleanTopic,
    settings.autoDetectCategory ? undefined : settings.category,
    customCategories
  );
  const category = domain === 'app_download' && (!settings.category || settings.autoDetectCategory || settings.category === 'auto')
    ? 'Mobile Applications'
    : classification.category;
  const language = settings.language || 'English';
  const audience = settings.targetAudience || 'general readers, families, and professionals';
  const lengthMode = settings.length || 'medium';
  const style = settings.style || 'journalistic';

  const built = buildDomainArticleContent(
    cleanTopic,
    domain,
    category,
    audience,
    lengthMode,
    style,
    seed,
    settings.customInstruction,
    parsed,
    pageContext
  );

  const title = deriveMeaningfulTitleFromContent(built.content, built.headline, cleanTopic);
  const slug = generateSeoSlug(title || cleanTopic);
  const metaTitle = `${title.slice(0, 60)} | TonyGists Media & Tech Hub`;
  const metaDescription = built.excerpt.slice(0, 158);
  const seoKeywords = Array.from(
    new Set([
      ...(parsed.extractedAppName ? [parsed.extractedAppName.toLowerCase()] : []),
      cleanTopic.toLowerCase(),
      ...built.tags.map((t) => t.toLowerCase()),
    ])
  ).slice(0, 8).join(', ');
  const imageHint = suggestFeaturedImageForTopic(category, title);

  return {
    title,
    slug,
    excerpt: built.excerpt,
    summary: built.excerpt,
    content: built.content,
    category,
    tags: built.tags,
    metaTitle,
    metaDescription,
    seoKeywords,
    language,
    readingTime: estimateReadingTime(built.content),
    featuredImage: imageHint.imageUrl,
    imageUrl: imageHint.imageUrl,
    featuredImageSuggestion: imageHint.description,
    suggestedImageKeywords: imageHint.keywords,
  };
}

export class AiGenerationError extends Error {
  code: string;
  statusCode: number;
  retryable: boolean;

  constructor(code: string, message: string, statusCode = 500, retryable = false) {
    super(sanitizeAiErrorMessage(message));
    this.name = 'AiGenerationError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export function sanitizeAiErrorMessage(input: unknown): string {
  const raw = input instanceof Error ? input.message : String(input ?? 'AI generation failed.');
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]{12,}/gi, '$1[REDACTED_TOKEN]')
    .replace(/(re_[0-9A-Za-z_]{12,})/g, '[REDACTED_KEY]')
    .trim();
}

export function parseAndNormalizeAiArticle(
  rawText: string,
  topic: string,
  settings: Partial<GenerationJobSettings> = {},
  existingSlugs?: Set<string>,
  customCategories?: BlogCategory[],
  options: { strict?: boolean } = {},
  pageContext?: AppPageContext | null
) {
  const parsedTopic = extractTopicAndUrls(topic);
  let parsed: any = null;
  if (rawText) {
    try {
      const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch {
          parsed = null;
        }
      }
    }
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.title || !parsed.content || String(parsed.content).trim().length < 80) {
    if (options.strict) {
      throw new AiGenerationError(
        'AI_INVALID_RESPONSE',
        'Invalid AI response: model output did not contain a valid JSON article with title and body content.',
        502,
        true
      );
    }
    const fb = buildStructuredFallbackArticle(topic, settings, Date.now(), customCategories, pageContext);
    const slug = generateSeoSlug(fb.title, existingSlugs);
    return { ...fb, slug };
  }

  const sanitizedContent = String(parsed.content)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .trim();

  // Strip raw URLs if the AI accidentally copied them into the headline
  const cleanedRawTitle = String(parsed.title || '')
    .replace(/https?:\/\/[^\s<>()[\]"']+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const title = deriveMeaningfulTitleFromContent(sanitizedContent, cleanedRawTitle, parsedTopic.cleanTopic);

  // Enforce final quality-control gate: reject generic AI filler or off-topic output
  const quality = checkArticleQuality({ title, content: sanitizedContent }, topic);
  if (!quality.ok) {
    if (options.strict) {
      throw new AiGenerationError(
        'AI_QUALITY_CHECK_FAILED',
        `Generated article failed quality check: ${quality.issues.join(' ')}`,
        502,
        true
      );
    }
    const fb = buildStructuredFallbackArticle(topic, settings, Date.now(), customCategories, pageContext);
    const slug = generateSeoSlug(fb.title, existingSlugs);
    return { ...fb, slug };
  }

  const classification = classifyArticleCategory(
    title,
    sanitizedContent,
    settings.autoDetectCategory ? undefined : (settings.category || parsed.category),
    customCategories
  );
  const category = parsedTopic.isAppDownloadTopic && (!settings.category || settings.autoDetectCategory || settings.category === 'auto')
    ? 'Mobile Applications'
    : classification.category;
  const cleanedRawSlug = String(parsed.slug || '')
    .replace(/https?:\/\/[^\s<>()[\]"']+/gi, '')
    .trim();
  const slug = generateSeoSlug(cleanedRawSlug || title, existingSlugs);
  const plainSummary = stripHtmlTags(sanitizedContent).slice(0, 175);
  const excerpt = String(parsed.excerpt || parsed.summary || plainSummary).trim();
  const metaTitle = String(parsed.metaTitle || `${title} | TonyGists Media & Tech Hub`).trim();
  const metaDescription = String(parsed.metaDescription || excerpt).slice(0, 160).trim();
  const tags: string[] = Array.isArray(parsed.tags) && parsed.tags.length > 0
    ? parsed.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 7)
    : [category, 'TonyGists', 'Insights'];
  const seoKeywords = String(parsed.seoKeywords || tags.join(', ')).trim();
  const imageHint = suggestFeaturedImageForTopic(category, title);
  const featuredImageSuggestion = String(parsed.featuredImageSuggestion || imageHint.description).trim();
  const suggestedImageKeywords: string[] = Array.isArray(parsed.suggestedImageKeywords) && parsed.suggestedImageKeywords.length > 0
    ? parsed.suggestedImageKeywords.map((k: any) => String(k).trim()).filter(Boolean).slice(0, 6)
    : imageHint.keywords;
  const featuredImage = imageHint.imageUrl || getSmartCategoryFeaturedImage(category, title);

  return {
    title,
    slug,
    excerpt,
    summary: excerpt,
    content: sanitizedContent,
    category,
    tags,
    metaTitle,
    metaDescription,
    seoKeywords,
    language: String(parsed.language || settings.language || 'English'),
    readingTime: estimateReadingTime(sanitizedContent),
    featuredImage,
    imageUrl: featuredImage,
    featuredImageSuggestion,
    suggestedImageKeywords,
  };
}

export function normalizeTrafficSource(
  referrer?: string,
  explicitSource?: string
): 'direct' | 'search' | 'social' | 'referral' {
  const exp = String(explicitSource || '').toLowerCase().trim();
  if (exp === 'direct' || exp === 'search' || exp === 'social' || exp === 'referral') {
    return exp;
  }
  const ref = String(referrer || '').toLowerCase().trim();
  if (!ref || ref === 'direct' || ref.includes('tonygists.name.ng') || ref.includes('localhost')) {
    return 'direct';
  }
  if (
    ref.includes('google.') ||
    ref.includes('bing.') ||
    ref.includes('yahoo.') ||
    ref.includes('duckduckgo.') ||
    ref.includes('yandex.') ||
    ref.includes('baidu.') ||
    ref.includes('ecosia.')
  ) {
    return 'search';
  }
  if (
    ref.includes('facebook.') ||
    ref.includes('fb.com') ||
    ref.includes('l.facebook') ||
    ref.includes('instagram.') ||
    ref.includes('twitter.') ||
    ref.includes('t.co') ||
    ref.includes('x.com') ||
    ref.includes('linkedin.') ||
    ref.includes('tiktok.') ||
    ref.includes('whatsapp.') ||
    ref.includes('youtube.') ||
    ref.includes('reddit.') ||
    ref.includes('pinterest.')
  ) {
    return 'social';
  }
  return 'referral';
}

export function analyzeCommentSpam(
  content: string,
  authorName: string = '',
  authorEmail: string = '',
  rules: Partial<CommentModerationSettings> = DEFAULT_COMMENT_MODERATION_SETTINGS
): {
  isSpam: boolean;
  spamScore: number;
  reasons: string[];
  suggestedAction: 'approve' | 'review' | 'hide';
} {
  const text = String(content || '').trim();
  const lower = text.toLowerCase();
  const reasons: string[] = [];
  let score = 0;

  if (!text || text.length < 3) {
    score += 45;
    reasons.push('Extremely short or empty comment');
  }

  // Link count check
  const urlMatches = text.match(/(https?:\/\/|www\.|\.[a-z]{2,4}\/)/gi) || [];
  const maxLinks = rules.blockLinksThreshold ?? 3;
  if (urlMatches.length >= maxLinks) {
    score += 55;
    reasons.push(`Contains ${urlMatches.length} external links (threshold: ${maxLinks})`);
  } else if (urlMatches.length > 0) {
    score += 18;
    reasons.push('Contains an external URL');
  }

  // Blocked phrases / spam indicators
  const blocked = rules.blockedKeywords && rules.blockedKeywords.length > 0
    ? rules.blockedKeywords
    : DEFAULT_COMMENT_MODERATION_SETTINGS.blockedKeywords;

  for (const kw of blocked) {
    const cleanKw = String(kw || '').trim().toLowerCase();
    if (cleanKw && lower.includes(cleanKw)) {
      score += 50;
      reasons.push(`Matched blocked phrase: "${cleanKw}"`);
    }
  }

  // High-frequency spam patterns
  const highRiskPatterns: Array<{ pattern: RegExp; reason: string; weight: number }> = [
    { pattern: /(make|earn)\s+\$?\d+\s+(a day|per day|daily|weekly)/i, reason: 'Suspicious income claim', weight: 45 },
    { pattern: /(telegram|whatsapp)\s*(me|us|at|\+?\d{7,})/i, reason: 'Unsolicited messaging solicitation', weight: 35 },
    { pattern: /\b(bitcoin|usdt|forex|binary option|recovery agent)\b/i, reason: 'Promotional financial spam keywords', weight: 35 },
    { pattern: /(.)\1{6,}/, reason: 'Excessive repeated characters', weight: 25 },
  ];

  for (const check of highRiskPatterns) {
    if (check.pattern.test(text)) {
      score += check.weight;
      reasons.push(check.reason);
    }
  }

  // Excessive ALL CAPS check (for longer comments)
  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 16) {
    const upperCount = (letters.match(/[A-Z]/g) || []).length;
    if (upperCount / letters.length > 0.72) {
      score += 22;
      reasons.push('Excessive uppercase text');
    }
  }

  // Disposable/spammy author string check
  if (/(seo service|backlink|cheap traffic|casino)/i.test(`${authorName} ${authorEmail}`)) {
    score += 40;
    reasons.push('Spam keywords in author metadata');
  }

  const finalScore = Math.min(100, score);
  const threshold = rules.spamScoreThreshold ?? 60;
  const isSpam = finalScore >= threshold;
  const suggestedAction = isSpam ? 'hide' : finalScore >= 30 ? 'review' : 'approve';

  return {
    isSpam,
    spamScore: finalScore,
    reasons: Array.from(new Set(reasons)),
    suggestedAction,
  };
}

export function buildAiReplyDraft(
  commentContent: string,
  postTitle: string,
  authorName: string = 'Reader',
  tone: 'helpful' | 'professional' | 'friendly' = 'professional'
): string {
  const firstName = String(authorName || 'there').trim().split(/\s+/)[0] || 'there';
  const snippet = String(commentContent || '').trim();
  const isQuestion = snippet.includes('?') || /\b(how|what|why|when|where|can|could|does)\b/i.test(snippet);

  if (tone === 'friendly') {
    if (isQuestion) {
      return `Hi ${firstName}, thanks for reading "${postTitle}" and asking a great question! We've noted your point and are glad to clarify further—feel free to share more context on your setup so we can give the most tailored guidance.`;
    }
    return `Hi ${firstName}, thank you so much for sharing your perspective on "${postTitle}"! We genuinely appreciate thoughtful feedback from the TonyGists community.`;
  }

  if (tone === 'helpful') {
    if (isQuestion) {
      return `Hello ${firstName}, thank you for your question on "${postTitle}". Based on our editorial workflow, we recommend reviewing the core implementation steps highlighted in the guide and reaching out via our Contact page if you need specific technical assistance.`;
    }
    return `Hello ${firstName}, thanks for adding your insights to "${postTitle}". Readers exploring this topic will find your practical note very useful.`;
  }

  if (isQuestion) {
    return `Thank you for raising this question on "${postTitle}", ${firstName}. We appreciate your engagement and will expand on these practical details in our follow-up resources.`;
  }
  return `Thank you for your thoughtful comment on "${postTitle}", ${firstName}. We appreciate your readership at TonyGists Media & Tech Hub.`;
}

export function buildLabelledSampleComments(
  postId: string,
  postSlug: string,
  postTitle: string,
  category: string = 'Technology',
  count: number = 3
): Comment[] {
  const safeCount = Math.max(1, Math.min(5, count));
  const now = Date.now();
  const templates = [
    {
      authorName: 'QA Sample Reviewer (Test Only)',
      authorEmail: 'qa-sample-1@test.tonygists.local',
      content: `[Test Sample] Clear breakdown in "${postTitle}". Testing comment layout and moderation queue flow for the ${category} section.`,
    },
    {
      authorName: 'Editorial QA Tester (Test Only)',
      authorEmail: 'qa-sample-2@test.tonygists.local',
      content: `[Test Sample] Helpful overview! Could future updates also cover mobile performance benchmarks for ${category}? (Generated strictly for admin testing.)`,
    },
    {
      authorName: 'Moderation Sandbox User (Test Only)',
      authorEmail: 'qa-sample-3@test.tonygists.local',
      content: `[Test Sample] Verifying threaded admin reply preview and notification counters on "${postTitle}".`,
    },
    {
      authorName: 'UI Verification Sample (Test Only)',
      authorEmail: 'qa-sample-4@test.tonygists.local',
      content: `[Test Sample] Checking responsive comment card alignment and long-word wrapping behavior.`,
    },
    {
      authorName: 'Spam Filter Check Sample (Test Only)',
      authorEmail: 'qa-sample-5@test.tonygists.local',
      content: `[Test Sample] Sample discussion item labelled isSample=true to verify separation from genuine reader comments.`,
    },
  ];

  return templates.slice(0, safeCount).map((tpl, idx) => ({
    id: `sample_test_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    postId,
    postSlug: postSlug || postId,
    authorName: tpl.authorName,
    authorEmail: tpl.authorEmail,
    content: tpl.content,
    publishedAt: new Date(now - idx * 60000).toISOString(),
    updatedAt: new Date(now - idx * 60000).toISOString(),
    isApproved: false,
    status: 'pending',
    isSample: true,
    isDemo: true,
    seedVersion: 'ai_assistant_test_v1',
    spamScore: 0,
    spamReasons: [],
    isSpam: false,
    moderationNotes: 'AI Assistant Test Sample (never published as genuine reader comment)',
    isReadByAdmin: false,
    replies: [],
  }));
}
