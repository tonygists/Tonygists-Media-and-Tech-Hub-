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
import { getSmartCategoryFeaturedImage } from './blogDeduplicationCore';
import { deriveMeaningfulTitleFromContent, generateSeoSlug } from './postTitleGenerator';
import { DEFAULT_EDITORIAL_PERSONAS } from './editorialPersonas';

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

  const pool: Array<{ name: string; keywords: string[] }> = [];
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
        });
      }
    }
  }
  for (const c of MASTER_BLOG_CATEGORIES) {
    if (!seenNames.has(c.name.toLowerCase())) {
      seenNames.add(c.name.toLowerCase());
      pool.push({ name: c.name, keywords: c.keywords });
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

  let bestName = 'Technology';
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const cat of pool) {
    let score = 0;
    const matches: string[] = [];
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase().trim();
      if (!k) continue;
      // Avoid substring collisions for short 2-letter tokens like "ai"
      const regex = k.length <= 3 ? new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : null;
      const inTitle = regex ? regex.test(titleLower) : titleLower.includes(k);
      const inBody = regex ? regex.test(bodyLower) : bodyLower.includes(k);
      if (inTitle) {
        score += 3;
        matches.push(kw);
      } else if (inBody) {
        score += 1;
        matches.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestName = cat.name;
      bestMatches = matches;
    }
  }

  const confidence = Math.min(0.99, bestScore > 0 ? 0.45 + bestScore * 0.08 : 0.4);
  return {
    category: bestName,
    confidence: Number(confidence.toFixed(2)),
    matchedKeywords: Array.from(new Set(bestMatches)).slice(0, 6),
    reason: bestMatches.length > 0
      ? `Detected from keywords: ${Array.from(new Set(bestMatches)).slice(0, 4).join(', ')}`
      : 'Default editorial classification',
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
  existingTitles: string[] = []
): string {
  const language = settings.language || 'English';
  const wordRange = getTargetWordRange(settings);
  const style = settings.style || 'journalistic';
  const audience = settings.targetAudience || 'General readers, tech professionals, and business owners in Africa and globally';
  const seoLevel = settings.seoLevel || 'advanced';
  const categoryInstruction = settings.category && !settings.autoDetectCategory && settings.category !== 'auto'
    ? `Assign exact category "${settings.category}".`
    : `Analyze the content and assign the single most accurate category from: Politics, Breaking News, General News, Technology, Artificial Intelligence, Entertainment, Celebrity News, Business, Education, Sports, Lifestyle, Health, Science, Finance, International News.`;

  const customNote = settings.customInstruction ? `\nADDITIONAL EDITORIAL NOTE: ${settings.customInstruction}` : '';
  const avoidTitles = existingTitles.length > 0
    ? `\nAVOID DUPLICATING EXISTING TITLES LIKE: ${existingTitles.slice(0, 12).join(' | ')}`
    : '';

  return `
You are a senior editor and subject-matter journalist at TonyGists Media & Tech Hub (https://www.tonygists.name.ng).
Write an original, high-value, Google AdSense-compliant article on the topic:
"${topic}"

STRICT EDITORIAL & FACT-CHECKING RULES:
1. ZERO FABRICATION: Never invent breaking events, quotes, named sources, exact survey percentages, dollar figures, or study citations. Focus on verifiable principles, educational explanations, practical frameworks, and factual context.
2. ORIGINALITY: Write completely fresh phrasing and examples; do not duplicate headlines or boilerplate.
3. LANGUAGE & STYLE: Write fluently in ${language}. Use a ${style} writing tone tailored for: ${audience}.
4. LENGTH & HTML FORMAT: Return clean, semantic HTML in the "content" field using ONLY <h2>, <h3>, <p>, <ul>, <li>, <strong>, and <blockquote> tags (no markdown, no <h1>, no inline scripts). Target length: ${wordRange}.
5. CATEGORY: ${categoryInstruction}
6. SEO OPTIMIZATION (${seoLevel.toUpperCase()}): Craft a compelling SEO title (<= 65 chars), clean URL slug, 145-160 character metaDescription, concise metaTitle, and 5-8 relevant comma-separated seoKeywords.${customNote}${avoidTitles}

Return ONLY a valid JSON object with these exact keys:
{
  "title": "Informative, original headline",
  "slug": "clean-seo-url-slug",
  "excerpt": "Concise 1-2 sentence summary for cards and feeds",
  "content": "<p>Full structured HTML body...</p>",
  "category": "Detected or specified category",
  "tags": ["Tag1", "Tag2", "Tag3", "Tag4"],
  "metaTitle": "SEO Meta Title | TonyGists Media & Tech Hub",
  "metaDescription": "Compelling 145-160 character SEO meta description",
  "seoKeywords": "keyword one, keyword two, keyword three, keyword four",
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

export function buildStructuredFallbackArticle(
  topic: string,
  settings: Partial<GenerationJobSettings> = {},
  seed: number = Date.now(),
  customCategories?: BlogCategory[]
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
} {
  const cleanTopic = String(topic || 'Digital Technology and Practical Innovation').trim();
  const classification = classifyArticleCategory(
    cleanTopic,
    cleanTopic,
    settings.autoDetectCategory ? undefined : settings.category,
    customCategories
  );
  const category = classification.category;
  const language = settings.language || 'English';
  const audience = settings.targetAudience || 'readers, creators, and professionals';
  const lengthMode = settings.length || 'medium';
  const style = settings.style || 'journalistic';

  const variantOpeners = [
    'Understanding the real-world fundamentals behind',
    'How forward-thinking teams and everyday readers approach',
    'A practical, structured breakdown of',
    'Essential strategies and clear insights on',
  ];
  const opener = variantOpeners[Math.abs(seed) % variantOpeners.length];

  const baseTitle = cleanTopic.length >= 18 && cleanTopic.length <= 85
    ? cleanTopic
    : `${cleanTopic}: Practical Insights & Complete Guide`;
  const title = deriveMeaningfulTitleFromContent(`<p>${cleanTopic}</p>`, baseTitle, cleanTopic);
  const slug = generateSeoSlug(title);

  const deepDiveParagraph = lengthMode === 'long'
    ? `
      <h2>Operational Checklist for Sustained Results</h2>
      <p>Organizations and individual contributors examining ${cleanTopic} benefit most when they establish repeatable review habits. Rather than reacting to every passing headline, building a documented workflow ensures consistent quality, measurable user satisfaction, and long-term sustainability.</p>
      <ul>
        <li><strong>Audit Current Foundations:</strong> Identify bottlenecks, outdated assumptions, and accessibility gaps before introducing new complexity.</li>
        <li><strong>Verify Information Sources:</strong> Rely on primary documentation, official notices, and transparent methodology before acting on claims.</li>
        <li><strong>Measure Real Outcomes:</strong> Track genuine reader engagement, reliability metrics, and practical user feedback over time.</li>
      </ul>
      <h2>Looking Ahead</h2>
      <p>As tools, standards, and reader expectations continue to mature across Nigeria and global digital ecosystems, clear communication and disciplined execution remain decisive advantages in ${category.toLowerCase()}.</p>
    `
    : '';

  const middleSections = lengthMode === 'short'
    ? `
      <h2>Key Takeaways for ${audience}</h2>
      <ul>
        <li><strong>Clarity First:</strong> Focus on verifiable facts and practical steps that solve concrete problems.</li>
        <li><strong>Built for Real Conditions:</strong> Prioritize speed, mobile usability, and reliable execution over hype.</li>
        <li><strong>Continuous Improvement:</strong> Review outcomes regularly and refine workflows using genuine feedback.</li>
      </ul>
    `
    : `
      <h2>Why ${category} Standards Matter Today</h2>
      <p>Across modern digital platforms, ${audience} increasingly demand clear, reliable, and actionable context when evaluating ${cleanTopic}. Separating verifiable fundamentals from short-lived noise helps decision-makers allocate time and resources wisely.</p>
      <h2>Practical Pillars and Implementation Framework</h2>
      <ul>
        <li><strong>Structured Planning:</strong> Define clear objectives, constraints, and measurable milestones before launching new initiatives.</li>
        <li><strong>Quality &amp; Verification:</strong> Cross-check primary information, avoid unverified claims, and maintain transparent editorial standards.</li>
        <li><strong>Audience Accessibility:</strong> Present insights in plain, well-organized language that works smoothly across desktop and mobile screens.</li>
      </ul>
      <h3>Applying These Principles in Daily Practice</h3>
      <p>Using a ${style} approach, teams can break complex subjects around ${cleanTopic} into manageable, step-by-step decisions that build reader trust and deliver lasting value.</p>
      ${deepDiveParagraph}
    `;

  const content = `
    <p>${opener} <strong>${cleanTopic}</strong> requires clear perspective, verified context, and practical execution tailored for ${audience}.</p>
    ${middleSections}
    <h2>Conclusion</h2>
    <p>Taking a disciplined, reader-first perspective on ${cleanTopic} ensures stronger decisions, higher editorial quality, and durable value across the ${category} landscape.</p>
  `.trim();

  const excerpt = `A practical, fact-checked overview of ${cleanTopic}, highlighting core principles, actionable best practices, and key takeaways for ${audience}.`.slice(0, 200);
  const metaTitle = `${title} | TonyGists Media & Tech Hub`;
  const metaDescription = excerpt.slice(0, 158);
  const rawTags = [
    category,
    ...cleanTopic.split(/\s+/).filter((w) => w.length > 4).slice(0, 3),
    'TonyGists',
  ];
  const tags = Array.from(new Set(rawTags.map((t) => t.replace(/[^a-zA-Z0-9\s-]/g, '').trim()).filter(Boolean))).slice(0, 6);
  const seoKeywords = tags.join(', ').toLowerCase();
  const featuredImage = getSmartCategoryFeaturedImage(category, title);

  return {
    title,
    slug,
    excerpt,
    summary: excerpt,
    content,
    category,
    tags,
    metaTitle,
    metaDescription,
    seoKeywords,
    language,
    readingTime: estimateReadingTime(content),
    featuredImage,
    imageUrl: featuredImage,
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
  options: { strict?: boolean } = {}
) {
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
    const fb = buildStructuredFallbackArticle(topic, settings, Date.now(), customCategories);
    const slug = generateSeoSlug(fb.title, existingSlugs);
    return { ...fb, slug };
  }

  const sanitizedContent = String(parsed.content)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .trim();

  const title = deriveMeaningfulTitleFromContent(sanitizedContent, String(parsed.title).trim(), topic);
  const classification = classifyArticleCategory(
    title,
    sanitizedContent,
    settings.autoDetectCategory ? undefined : (settings.category || parsed.category),
    customCategories
  );
  const category = classification.category;
  const slug = generateSeoSlug(parsed.slug || title, existingSlugs);
  const plainSummary = stripHtmlTags(sanitizedContent).slice(0, 175);
  const excerpt = String(parsed.excerpt || parsed.summary || plainSummary).trim();
  const metaTitle = String(parsed.metaTitle || `${title} | TonyGists Media & Tech Hub`).trim();
  const metaDescription = String(parsed.metaDescription || excerpt).slice(0, 160).trim();
  const tags: string[] = Array.isArray(parsed.tags) && parsed.tags.length > 0
    ? parsed.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 7)
    : [category, 'TonyGists', 'Insights'];
  const seoKeywords = String(parsed.seoKeywords || tags.join(', ')).trim();
  const featuredImage = getSmartCategoryFeaturedImage(category, title);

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
