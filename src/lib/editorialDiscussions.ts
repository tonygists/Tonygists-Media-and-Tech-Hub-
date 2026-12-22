/**
 * Content-Aware Editorial Discussion Starter Engine
 *
 * Generates natural, non-repetitive, article-specific discussion starters
 * strictly attributed to the "Tonygists Editorial Team".
 *
 * Zero fictional visitor identities, zero fake avatars, zero fabricated verified badges.
 */

import type { BlogPost, Comment } from '../types';

export const EDITORIAL_AUTHOR_NAME = 'Tonygists Editorial Team';
export const EDITORIAL_AUTHOR_EMAIL = 'editorial@tonygists.name.ng';
export const DEFAULT_STARTERS_PER_POST = 3;
export const MIN_STARTERS_PER_POST = 1;
export const MAX_STARTERS_PER_POST = 6;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'their', 'about',
  'when', 'where', 'what', 'which', 'how', 'why', 'who', 'will', 'would', 'should', 'could',
  'have', 'has', 'had', 'been', 'being', 'more', 'most', 'some', 'such', 'only', 'also',
  'over', 'under', 'than', 'then', 'they', 'them', 'were', 'was', 'are', 'not', 'but',
  'can', 'all', 'any', 'our', 'out', 'new', 'one', 'two', 'three', 'four', 'five', 'six',
  'use', 'using', 'used', 'make', 'making', 'made', 'just', 'like', 'very', 'well', 'best',
  'top', 'guide', 'guides', 'complete', 'practical', 'step', 'ways', 'tips', 'things',
  'need', 'know', 'read', 'post', 'article', 'story', 'news', 'here', 'there', 'every',
  'through', 'between', 'across', 'after', 'before', 'during', 'while', 'many', 'much',
  'even', 'still', 'both', 'each', 'other', 'its', 'his', 'her', 'you', 'may', 'might',
  'really', 'actually', 'simply', 'around', 'today', 'now', 'get', 'got', 'set', 'way',
  'does', 'did', 'done', 'good', 'great', 'high', 'better', 'key', 'help', 'helps',
  'full', 'view', 'click', 'visit', 'page', 'link', 'tonygists', 'media', 'tech', 'hub',
  'odijie', 'tony', 'nbsp', 'amp', 'quot', 'https', 'http', 'www', 'com', 'name'
]);

export function stripHtmlToText(html: string): string {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractArticleHeadings(html: string): string[] {
  const headings: string[] = [];
  const regex = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(String(html || ''))) !== null && headings.length < 6) {
    const clean = stripHtmlToText(match[1]).replace(/[:?!.]+$/, '').trim();
    if (clean.length >= 8 && clean.length <= 95 && !/^(conclusion|introduction|final thoughts|summary|related|share|read more)/i.test(clean)) {
      headings.push(clean);
    }
  }
  return headings;
}

export function extractKeyConcepts(post: Partial<BlogPost>): string[] {
  const corpus = [
    post.title || '',
    post.subtitle || '',
    post.summary || '',
    (post.tags || []).join(' '),
    post.awardTitle || '',
    post.awardPlatform || '',
    stripHtmlToText(post.content || '').slice(0, 3500),
  ].join(' ');

  const freq = new Map<string, number>();
  const words = corpus
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map(w => w.replace(/^-+|-+$/g, ''))
    .filter(w => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

  for (const w of words) {
    freq.set(w, (freq.get(w) || 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function clampCount(raw?: number): number {
  const n = Math.floor(Number(raw ?? DEFAULT_STARTERS_PER_POST));
  if (isNaN(n)) return DEFAULT_STARTERS_PER_POST;
  return Math.max(MIN_STARTERS_PER_POST, Math.min(MAX_STARTERS_PER_POST, n));
}

function detectTheme(post: Partial<BlogPost>, plainText: string):
  | 'award'
  | 'ai'
  | 'software'
  | 'cybersecurity'
  | 'edtech'
  | 'skills'
  | 'business'
  | 'general' {
  const hay = `${post.title || ''} ${post.subtitle || ''} ${post.category || ''} ${(post.tags || []).join(' ')} ${post.awardTitle || ''} ${plainText.slice(0, 1200)}`.toLowerCase();

  if (
    hay.includes('awards & recognition') ||
    hay.includes('leader of the year') ||
    hay.includes('most influential ceo') ||
    hay.includes('recognised as') ||
    hay.includes('recognized as') ||
    Boolean(post.awardTitle || post.awardOfficialUrl)
  ) {
    return 'award';
  }
  if (/\b(artificial intelligence|ai workflow|ai tool|chatgpt|gemini|llm|machine learning|generative ai|prompt engineering|automation)\b/.test(hay)) {
    return 'ai';
  }
  if (/\b(cybersecurity|phishing|ndpc|data protection|encryption|vulnerability|ransomware|malware|zero trust|security audit|infosec)\b/.test(hay)) {
    return 'cybersecurity';
  }
  if (/\b(cbt|computer-based testing|jamb|waec|neco|edtech|school portal|classroom|exam preparation|blended learning|student)\b/.test(hay)) {
    return 'edtech';
  }
  if (/\b(software|programming|typescript|react|javascript|web development|api|cloud|cloudflare|database|deployment|full-stack|architecture|mobile app)\b/.test(hay)) {
    return 'software';
  }
  if (/\b(digital skill|career|remote work|portfolio|freelanc|upskill|productivity|certification|cv|job market)\b/.test(hay)) {
    return 'skills';
  }
  if (/\b(sme|startup|business|entrepreneur|paystack|payment|fintech|nira|ecommerce|nigeria|growth|revenue|operations)\b/.test(hay)) {
    return 'business';
  }
  return 'general';
}

function getStaggeredTimestamp(basePublishedAt: any, index: number, total: number): string {
  let baseMs = Date.now();
  if (basePublishedAt) {
    if (typeof basePublishedAt === 'number' && basePublishedAt > 0) {
      baseMs = basePublishedAt;
    } else if (basePublishedAt instanceof Date && !isNaN(basePublishedAt.getTime())) {
      baseMs = basePublishedAt.getTime();
    } else if (typeof basePublishedAt === 'string') {
      const parsed = Date.parse(basePublishedAt);
      if (!isNaN(parsed) && parsed > 0) baseMs = parsed;
    } else if (typeof basePublishedAt?.toDate === 'function') {
      try {
        const d = basePublishedAt.toDate();
        if (d && !isNaN(d.getTime())) baseMs = d.getTime();
      } catch {}
    } else if (basePublishedAt?.seconds) {
      baseMs = Number(basePublishedAt.seconds) * 1000;
    }
  }

  // Place editorial starters shortly after publication so real newer visitor comments always appear first
  const minuteOffsets = [12, 28, 47, 74, 110, 155];
  const offsetMs = (minuteOffsets[index % minuteOffsets.length] || (index + 1) * 20) * 60 * 1000;
  const candidate = baseMs + offsetMs;
  const now = Date.now();
  if (candidate > now) {
    return new Date(now - (total - index) * 4 * 60 * 1000).toISOString();
  }
  return new Date(candidate).toISOString();
}

export function buildArticleStarterPrompts(
  post: Partial<BlogPost>,
  count: number = DEFAULT_STARTERS_PER_POST
): Array<{ topic: string; content: string }> {
  const safeCount = clampCount(count);
  const title = String(post.title || 'this article').trim();
  const shortTitle = title.length > 78 ? `${title.slice(0, 75).trim()}...` : title;
  const plainText = stripHtmlToText(post.content || '');
  const headings = extractArticleHeadings(post.content || '');
  const concepts = extractKeyConcepts(post);
  const focusHeading = headings[0] || '';
  const secondHeading = headings[1] || '';
  const keyTermA = concepts[0] || 'practical execution';
  const keyTermB = concepts[1] || 'local adoption';
  const theme = detectTheme(post, plainText);
  const seed = hashSeed(`${post.id || ''}:${title}:${post.category || ''}`);

  let pool: Array<{ topic: string; content: string }> = [];

  if (theme === 'award') {
    const awardName = post.awardTitle || title;
    const hasPlatform = Boolean(post.awardPlatform && post.awardPlatform.trim());
    const platform = hasPlatform ? String(post.awardPlatform).trim() : 'industry peers';
    const recognitionPhrase = hasPlatform
      ? `this ${platform} recognition`
      : 'this industry recognition';
    const location = post.awardLocation || 'Nigeria';
    const year = post.awardYear || 'this year';

    pool = [
      {
        topic: 'Digital Media Future',
        content: `Following "${awardName}" (${year}), what do you think separates Nigerian digital media platforms that earn lasting credibility from those that simply chase quick viral clicks?`
      },
      {
        topic: 'Technology Leadership',
        content: `One theme behind ${recognitionPhrase} is pairing independent publishing with hands-on software engineering. In ${location}'s evolving tech space, how important is it for founders to stay close to product execution as their teams grow?`
      },
      {
        topic: 'Entrepreneurship & Innovation',
        content: `Congratulations to the community that made this milestone possible. For emerging founders building digital media, EdTech, or web platforms across Nigeria, what single obstacle deserves more attention right now — infrastructure, trust, monetization, or talent?`
      },
      {
        topic: 'Reader Impact',
        content: `Milestones like this reflect years of consistent publishing and tool-building. Which Tonygists guide, portal, or resource has been most useful in your work, study, or business so far, and what topics should we explore next?`
      },
      {
        topic: 'Web & Product Standards',
        content: `Recognition from ${platform} underscores how much quality web architecture and clear editorial standards matter. When you evaluate a Nigerian tech platform today, what signals tell you immediately that the team builds with long-term care?`
      },
      {
        topic: 'Community Conversation',
        content: `As digital innovation accelerates in ${location}, where do you see the biggest opportunity for local tech-driven media hubs over the next two years? Share your perspective below.`
      }
    ];
  } else if (theme === 'ai') {
    pool = [
      {
        topic: 'Real-World Workflows',
        content: `Reading through "${shortTitle}", which part of your daily workflow could genuinely benefit from AI right now — and where do you still prefer full human review?`
      },
      {
        topic: 'Quality & Accuracy',
        content: `Automation around ${keyTermA} and ${keyTermB} saves real time, but oversight keeps outputs trustworthy. What checks or habits have worked best for your team when reviewing AI-assisted work?`
      },
      {
        topic: 'Local Context',
        content: `${focusHeading ? `On "${focusHeading}" — ` : ''}how well do current AI tools adapt to Nigerian business, school, or publishing realities? Share the wins or gaps you have noticed firsthand.`
      },
      {
        topic: 'Skill Readiness',
        content: `For students and professionals catching up on AI workflows this year, what is the most practical first step to move beyond casual prompting into measurable results?`
      },
      {
        topic: 'Team Adoption',
        content: `Have you introduced AI guidelines inside your organization yet, or is adoption still informal? Curious to hear what convinced colleagues to buy in.`
      },
      {
        topic: 'Next Follow-Up',
        content: `What follow-up walkthrough on ${keyTermA} would be most valuable — tool comparisons, privacy checklists, or hands-on implementation examples?`
      }
    ];
  } else if (theme === 'cybersecurity') {
    pool = [
      {
        topic: 'Practical Hardening',
        content: `Security advice only helps when it actually gets implemented. After reading "${shortTitle}", which safeguard would you prioritize first for a small team with limited IT staff?`
      },
      {
        topic: 'Data Protection Awareness',
        content: `${focusHeading ? `The section on "${focusHeading}" raises an important point: ` : ''}how confident are you that everyday users around you can spot modern phishing or account-takeover attempts before clicking?`
      },
      {
        topic: 'Compliance Reality',
        content: `Balancing fast operations with responsible ${keyTermA} and privacy controls is rarely simple. What common mistake do you see Nigerian websites or organizations overlook most often?`
      },
      {
        topic: 'Incident Readiness',
        content: `If a suspicious login or data issue popped up tomorrow morning, does your team already have a clear response checklist — or would it be mostly improvisation?`
      },
      {
        topic: 'User Habits',
        content: `MFA, password managers, and regular backups are well known, yet still skipped. What helped you (or your office) finally stick to safer daily habits?`
      },
      {
        topic: 'Further Questions',
        content: `Are there specific ${keyTermB} risks you want broken down in plain language in a future Tonygists security brief?`
      }
    ];
  } else if (theme === 'edtech') {
    pool = [
      {
        topic: 'Classroom & Exam Readiness',
        content: `Schools and centres face real pressure during assessment periods. Looking at "${shortTitle}", which practical step makes the biggest difference on exam day?`
      },
      {
        topic: 'Connectivity & Reliability',
        content: `${focusHeading ? `Regarding "${focusHeading}" — ` : ''}how does your institution handle power or internet interruptions during digital tests and online assignments?`
      },
      {
        topic: 'Student Experience',
        content: `Technology should reduce anxiety, not add to it. What do students or parents tell you they find most confusing about modern CBT and school portals?`
      },
      {
        topic: 'Educator Perspective',
        content: `Teachers and coordinators often spot usability issues first. If you could change one thing about current digital learning platforms in Nigeria, what would it be?`
      },
      {
        topic: 'Preparation Habits',
        content: `Consistent timed practice tends to outperform last-minute cramming. How early do you recommend candidates start rehearsing on computer-based interfaces?`
      },
      {
        topic: 'Community Exchange',
        content: `What resources around ${keyTermA} or ${keyTermB} would help your school or study group prepare more smoothly this term?`
      }
    ];
  } else if (theme === 'software') {
    pool = [
      {
        topic: 'Architecture Trade-Offs',
        content: `Every technical decision comes with trade-offs. In "${shortTitle}", which approach resonates most with how you build and maintain production apps today?`
      },
      {
        topic: 'Reliability at Scale',
        content: `${focusHeading ? `Thinking about "${focusHeading}" — ` : ''}what subtle edge case around ${keyTermA} has bitten your team in production before?`
      },
      {
        topic: 'Performance & Bandwidth',
        content: `Designing for fast load times on variable mobile networks forces cleaner engineering choices. Which optimization gives you the biggest real-world gain for users in Nigeria?`
      },
      {
        topic: 'Developer Experience',
        content: `Do you lean toward keeping stacks lean with fewer dependencies, or reaching for full-featured frameworks from day one? Would love to compare perspectives.`
      },
      {
        topic: 'Debugging & Testing',
        content: `${secondHeading ? `Around "${secondHeading}", ` : ''}what testing habit has saved you the most time before shipping an update to live users?`
      },
      {
        topic: 'Community Insights',
        content: `If we turn this guide into a deeper technical breakdown covering ${keyTermB}, which specific problem or pattern would you like to see solved end to end?`
      }
    ];
  } else if (theme === 'skills') {
    pool = [
      {
        topic: 'Learning Priorities',
        content: `It is easy to feel overwhelmed by the number of skills people recommend online. From "${shortTitle}", which single skill would you advise a beginner to focus on for the next 90 days?`
      },
      {
        topic: 'Building Proof of Work',
        content: `${focusHeading ? `On "${focusHeading}" — ` : ''}how important have practical portfolio projects been in opening doors compared with certificates alone?`
      },
      {
        topic: 'Consistency & Focus',
        content: `Staying consistent while balancing work or school is the hardest part of upskilling. What routine actually helped you keep momentum?`
      },
      {
        topic: 'Career Transitions',
        content: `For anyone pivoting into ${keyTermA} right now, what honest lesson do you wish someone had told you at the start?`
      },
      {
        topic: 'Hiring Reality',
        content: `If you review CVs or hire talent locally, what immediately makes a candidate stand out beyond buzzwords?`
      },
      {
        topic: 'Next Resource',
        content: `What template, roadmap, or practical example around ${keyTermB} would be most useful in a future post?`
      }
    ];
  } else if (theme === 'business') {
    pool = [
      {
        topic: 'Operational Reality',
        content: `Running a growing business comes down to execution details. After reading "${shortTitle}", which bottleneck hits teams hardest when moving processes online?`
      },
      {
        topic: 'Customer Trust',
        content: `${focusHeading ? `Focusing on "${focusHeading}", ` : ''}what practical signal helps Nigerian customers trust a new digital business enough to pay or register for the first time?`
      },
      {
        topic: 'Cost vs. Value',
        content: `Every software or operational upgrade has to pay for itself. How do you decide which digital tools deserve budget priority right now?`
      },
      {
        topic: 'Growth Lessons',
        content: `What low-cost change in ${keyTermA} or customer follow-up produced a surprisingly strong result for your business or team?`
      },
      {
        topic: 'Founder Perspective',
        content: `Many SMEs start with manual spreadsheets and WhatsApp before adopting structured portals. At what stage did your team realize it was time to standardize?`
      },
      {
        topic: 'Local Insights',
        content: `Are there specific ${keyTermB} hurdles you would like us to examine more closely in an upcoming guide?`
      }
    ];
  } else {
    pool = [
      {
        topic: 'Key Takeaway',
        content: `What stood out most to you while reading "${shortTitle}" — and did anything challenge how you previously viewed this topic?`
      },
      {
        topic: 'Practical Perspective',
        content: `${focusHeading ? `Looking specifically at "${focusHeading}", ` : ''}how do you see ${keyTermA} playing out in everyday life or work over the coming months?`
      },
      {
        topic: 'Community Viewpoint',
        content: `There is rarely one simple answer to issues like this. Do you agree with the main points outlined here, or is there an angle you think deserves closer attention?`
      },
      {
        topic: 'Real Experience',
        content: `Have you encountered a situation similar to what is covered in this article? Feel free to share your experience or advice for other readers.`
      },
      {
        topic: 'Looking Ahead',
        content: `${secondHeading ? `In relation to "${secondHeading}", ` : ''}what meaningful change or outcome would you like to see next around ${keyTermB}?`
      },
      {
        topic: 'Questions & Follow-Up',
        content: `What unanswered question do you still have after finishing this piece? Drop it below so our editorial team can consider it for a follow-up.`
      }
    ];
  }

  // Deterministic rotation so adjacent posts never start with the same opening sentence
  const startIdx = seed % pool.length;
  const selected: Array<{ topic: string; content: string }> = [];
  for (let i = 0; i < safeCount; i++) {
    selected.push(pool[(startIdx + i) % pool.length]);
  }
  return selected;
}

/**
 * Generates deterministic, idempotent editorial discussion starter Comment records
 * for any blog post. Attributed strictly to "Tonygists Editorial Team".
 */
export function generateEditorialDiscussionStarters(
  post: Partial<BlogPost>,
  count: number = DEFAULT_STARTERS_PER_POST,
  options?: { forceTimestamp?: string }
): Comment[] {
  const postId = String(post?.id || post?.slug || '').trim();
  if (!postId) return [];

  const cleanId = postId.replace(/^(imported_|post-)/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const postSlug = String(post?.slug || postId).trim();
  const safeCount = clampCount(count);
  const prompts = buildArticleStarterPrompts(post, safeCount);

  return prompts.map((prompt, index) => {
    const publishedAt = options?.forceTimestamp
      ? new Date(Date.parse(options.forceTimestamp) - (safeCount - index) * 60 * 1000).toISOString()
      : getStaggeredTimestamp(post.publishedAt, index, safeCount);

    return {
      id: `editorial_${cleanId}_${index + 1}`,
      postId,
      postSlug,
      authorName: EDITORIAL_AUTHOR_NAME,
      authorEmail: EDITORIAL_AUTHOR_EMAIL,
      authorPhotoUrl: '',
      authorType: 'editorial',
      isEditorialStarter: true,
      isVerifiedUser: false,
      starterTopic: prompt.topic,
      content: prompt.content,
      publishedAt,
      updatedAt: publishedAt,
      isApproved: true,
      status: 'published',
      isSample: false,
      isDemo: false,
      isSpam: false,
      spamScore: 0,
      isReadByAdmin: true,
      replies: []
    };
  });
}

export function isEditorialComment(c: Partial<Comment> | null | undefined): boolean {
  if (!c) return false;
  return (
    c.isEditorialStarter === true ||
    c.authorType === 'editorial' ||
    (typeof c.id === 'string' && c.id.startsWith('editorial_'))
  );
}

export function isRealVisitorComment(c: Partial<Comment> | null | undefined): boolean {
  if (!c) return false;
  if (c.isSample === true || c.isDemo === true) return false;
  if (isEditorialComment(c)) return false;
  return true;
}
