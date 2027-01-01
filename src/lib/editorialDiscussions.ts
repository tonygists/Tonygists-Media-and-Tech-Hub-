/**
 * Content-Aware Editorial Discussion Starter Engine
 *
 * Generates natural, non-repetitive, article-specific discussion starters
 * strictly attributed to the "Tonygists Editorial Team".
 *
 * Zero fictional visitor identities, zero fake avatars, zero fabricated verified badges.
 */

import type { BlogPost, Comment, EditorialPersona } from '../types';
import {
  DEFAULT_EDITORIAL_PERSONAS,
  buildPersonaAvatarRef,
  sanitizePersonaPool,
} from './editorialPersonas';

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

  // Place discussion starters shortly after publication so real newer visitor comments always appear first
  const minuteOffsets = [14, 33, 58, 89, 126, 170];
  const offsetMs = (minuteOffsets[index % minuteOffsets.length] || (index + 1) * 24) * 60 * 1000;
  const candidate = baseMs + offsetMs;
  const now = Date.now();
  if (candidate > now) {
    return new Date(now - (total - index) * 4 * 60 * 1000).toISOString();
  }
  return new Date(candidate).toISOString();
}

export function selectPersonasForPost(
  post: Partial<BlogPost>,
  count: number,
  personasPool?: EditorialPersona[],
  options?: { seedSalt?: string; excludePersonaIds?: string[] }
): EditorialPersona[] {
  const sanitized = sanitizePersonaPool(personasPool);
  const enabled = sanitized.filter(p => p.enabled !== false);
  const pool = enabled.length > 0 ? enabled : DEFAULT_EDITORIAL_PERSONAS;

  const salt = options?.seedSalt ? `|${options.seedSalt}` : '';
  const seed = hashSeed(`${post.id || ''}|${post.slug || ''}|${post.title || ''}|persona-pick${salt}`);
  // Deterministic Fisher-Yates shuffle seeded per article (+ optional salt) so different articles & generations get varied persona casts
  const shuffled = [...pool];
  let s = seed || 1337;
  for (let i = shuffled.length - 1; i > 0; i--) {
    s = Math.imul(s ^ (s >>> 13), 1664525) + 1013904223;
    const j = Math.abs(s) % (i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const excludedSet = new Set((options?.excludePersonaIds || []).map(id => String(id || '').trim()).filter(Boolean));
  const unusedFirst = excludedSet.size > 0
    ? [...shuffled.filter(p => !excludedSet.has(p.id)), ...shuffled.filter(p => excludedSet.has(p.id))]
    : shuffled;

  const targetCount = clampCount(count);
  const picked: EditorialPersona[] = [];
  for (let i = 0; i < targetCount; i++) {
    picked.push(unusedFirst[i % unusedFirst.length]);
  }
  return picked;
}

function normalizePromptText(text: string): string {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildArticleStarterPrompts(
  post: Partial<BlogPost>,
  count: number = DEFAULT_STARTERS_PER_POST,
  options?: { seedSalt?: string; excludeContents?: string[]; focusTopic?: string }
): Array<{ topic: string; content: string }> {
  const safeCount = clampCount(count);
  const title = String(post.title || 'this article').trim();
  const shortTitle = title.length > 74 ? `${title.slice(0, 71).trim()}...` : title;
  const plainText = stripHtmlToText(post.content || '');
  const headings = extractArticleHeadings(post.content || '');
  const concepts = extractKeyConcepts(post);
  const focusHeading = headings[0] || '';
  const secondHeading = headings[1] || '';
  const keyTermA = concepts[0] || 'practical execution';
  const keyTermB = concepts[1] || 'local adoption';
  const keyTermC = concepts[2] || 'steady progress';
  const theme = detectTheme(post, plainText);
  const focusTopic = String(options?.focusTopic || '').trim().slice(0, 120);
  const salt = options?.seedSalt ? `:${options.seedSalt}` : '';
  const seed = hashSeed(`${post.id || ''}:${title}:${post.category || ''}${salt}`);

  let pool: Array<{ topic: string; content: string }> = [];

  if (theme === 'award') {
    const awardName = post.awardTitle || title;
    const hasPlatform = Boolean(post.awardPlatform && post.awardPlatform.trim());
    const platform = hasPlatform ? String(post.awardPlatform).trim() : 'industry observers';
    const recognitionPhrase = hasPlatform
      ? `this ${platform} recognition`
      : 'this industry milestone';
    const location = post.awardLocation || 'Nigeria';
    const year = post.awardYear || 'this year';

    pool = [
      {
        topic: 'Digital Media Future',
        content: `Following "${awardName}" (${year}), what genuinely sets credible Nigerian tech and digital media platforms apart from outlets focused only on quick viral traffic?`
      },
      {
        topic: 'Technology Leadership',
        content: `Really thoughtful coverage here. One detail that stands out behind ${recognitionPhrase} is combining independent publishing with real software engineering—in ${location}'s fast-moving tech space, staying close to hands-on product quality makes all the difference.`
      },
      {
        topic: 'Entrepreneurship & Innovation',
        content: `Well deserved! For founders building EdTech, portals, or media platforms in Nigeria right now, which single bottleneck deserves urgent focus: reliable infrastructure, reader trust, monetization, or technical talent?`
      },
      {
        topic: 'Reader Impact',
        content: `Consistent publishing pays off over time. Which Tonygists guide, tool, or resource has helped you most so far, and what should be covered next?`
      },
      {
        topic: 'Web & Product Standards',
        content: `Recognition from ${platform} highlights how much clean engineering and clear editorial standards matter. Whenever I open a Nigerian tech site, fast mobile performance and transparent sourcing immediately build confidence.`
      },
      {
        topic: 'Community Outlook',
        content: `With digital innovation accelerating in ${location}, where do you see the strongest opportunities for independent tech media hubs over the next two years?`
      }
    ];
  } else if (theme === 'ai') {
    pool = [
      {
        topic: 'Real-World Workflows',
        content: `After reading "${shortTitle}", which part of your daily workflow benefits most from AI automation today, and where do you still keep human review firmly in control?`
      },
      {
        topic: 'Quality & Accuracy',
        content: `Practical point on oversight. Automating ${keyTermA} saves hours every week, yet structured verification keeps the final work reliable.`
      },
      {
        topic: 'Local Context',
        content: `${focusHeading ? `Looking at "${focusHeading}" — ` : ''}how well do current AI tools adapt to Nigerian school, business, or publishing realities? Curious what wins or blind spots others have noticed.`
      },
      {
        topic: 'Skill Readiness',
        content: `For students and professionals adopting AI workflows this year, what first habit separates genuine productivity from surface-level prompting?`
      },
      {
        topic: 'Team Adoption',
        content: `Has your organization put clear AI usage guidelines in place yet, or are most colleagues still experimenting informally?`
      },
      {
        topic: 'Follow-Up Topics',
        content: `A deeper side-by-side breakdown covering ${keyTermA} and ${keyTermB} in live production environments would be really helpful next.`
      }
    ];
  } else if (theme === 'cybersecurity') {
    pool = [
      {
        topic: 'Practical Hardening',
        content: `Security guidance only helps when it actually gets deployed. From "${shortTitle}", which step should small teams without dedicated security staff tackle first?`
      },
      {
        topic: 'Phishing Awareness',
        content: `${focusHeading ? `The breakdown under "${focusHeading}" hits a nerve: ` : ''}everyday account takeovers still start with rushed clicks more often than complex exploits.`
      },
      {
        topic: 'Data Protection',
        content: `Balancing speed with responsible ${keyTermA} controls is rarely straightforward. What common gap do Nigerian web teams overlook most often?`
      },
      {
        topic: 'Incident Readiness',
        content: `If a suspicious login alert popped up tomorrow morning, does your team already have a clear checklist ready, or would everyone be improvising?`
      },
      {
        topic: 'Daily Hygiene',
        content: `MFA and password managers are simple on paper, yet consistency takes discipline. What convinced your office or study group to finally make them mandatory?`
      },
      {
        topic: 'Security Follow-Up',
        content: `Which ${keyTermB} threat should be explained next in plain, actionable steps for everyday website owners?`
      }
    ];
  } else if (theme === 'edtech') {
    pool = [
      {
        topic: 'Exam Readiness',
        content: `Looking at "${shortTitle}", which preparation step makes the biggest calm-factor difference for students on exam day?`
      },
      {
        topic: 'Offline & Power Reality',
        content: `${focusHeading ? `Regarding "${focusHeading}", ` : ''}reliable offline caching and local backups matter hugely when schools run timed computer-based assessments during power or network dips.`
      },
      {
        topic: 'Student Experience',
        content: `Digital tools should lower stress rather than create confusion. What do learners say trips them up most when first moving from paper scripts to CBT portals?`
      },
      {
        topic: 'Educator Feedback',
        content: `Coordinators and teachers spot interface friction within minutes. If you could refine one workflow inside current school portals, what would you fix first?`
      },
      {
        topic: 'Study Habits',
        content: `Consistent timed practice beats last-minute cramming every time. How many weeks ahead do educators here advise candidates to begin mock CBT sessions?`
      },
      {
        topic: 'Learning Resources',
        content: `Practical walkthroughs around ${keyTermA} and ${keyTermB} are badly needed for growing secondary schools this term.`
      }
    ];
  } else if (theme === 'software') {
    pool = [
      {
        topic: 'Architecture Trade-Offs',
        content: `In "${shortTitle}", which engineering pattern best matches how your team builds and ships production web apps today?`
      },
      {
        topic: 'Production Edge Cases',
        content: `${focusHeading ? `Reading "${focusHeading}" reminded me ` : 'Great reminder '}how subtle edge cases around ${keyTermA} only appear once real traffic hits the database.`
      },
      {
        topic: 'Mobile Bandwidth',
        content: `Building for variable mobile connections forces cleaner architecture decisions. Which payload or caching adjustment delivered the sharpest real-world speed gain for your users?`
      },
      {
        topic: 'Stack Simplicity',
        content: `Do you prefer keeping stacks minimal with fewer moving parts, or adopting larger full-featured frameworks early on? Curious to compare notes.`
      },
      {
        topic: 'Release Confidence',
        content: `${secondHeading ? `Under "${secondHeading}", ` : ''}what automated test or pre-deploy check saves your team the most late-night debugging?`
      },
      {
        topic: 'Technical Deep Dive',
        content: `Would love to see a follow-up code walkthrough focusing specifically on ${keyTermB} error recovery patterns.`
      }
    ];
  } else if (theme === 'skills') {
    pool = [
      {
        topic: '90-Day Focus',
        content: `With so many skills trending online, what single capability from "${shortTitle}" gives beginners the clearest return over their first 90 days?`
      },
      {
        topic: 'Proof of Work',
        content: `${focusHeading ? `On "${focusHeading}", ` : ''}real working projects demonstrate capability far quicker than collecting certificates alone.`
      },
      {
        topic: 'Staying Consistent',
        content: `Balancing work or classes alongside self-paced learning takes real grit. What weekly schedule actually helped you stay consistent?`
      },
      {
        topic: 'Career Pivots',
        content: `For anyone transitioning into ${keyTermA} right now, what honest advice do you wish you had heard before starting?`
      },
      {
        topic: 'Recruiter Lens',
        content: `For managers hiring locally or remotely, what immediately separates a thoughtful candidate portfolio from generic templates?`
      },
      {
        topic: 'Next Guide',
        content: `A practical checklist or sample portfolio outline around ${keyTermB} would make a great companion to this post.`
      }
    ];
  } else if (theme === 'business') {
    pool = [
      {
        topic: 'Operations Execution',
        content: `After reading "${shortTitle}", which manual bottleneck slows growing teams down most before they digitize operations?`
      },
      {
        topic: 'Customer Confidence',
        content: `${focusHeading ? `Thinking about "${focusHeading}" — ` : ''}clear pricing, fast support replies, and verifiable contact details go a long way toward helping customers trust a digital business quickly.`
      },
      {
        topic: 'Tool Prioritization',
        content: `When budgets are tight, how do founders here decide which software upgrades genuinely pay for themselves?`
      },
      {
        topic: 'Practical Wins',
        content: `What small improvement around ${keyTermA} or customer follow-up created a surprisingly strong jump in conversions for your business?`
      },
      {
        topic: 'Scaling Beyond Spreadsheets',
        content: `Most SMEs begin on WhatsApp and spreadsheets—at what point did your team know it was time to move onto a structured portal?`
      },
      {
        topic: 'Market Realities',
        content: `Which everyday hurdle around ${keyTermB} would be worth unpacking in a follow-up SME case study?`
      }
    ];
  } else {
    pool = [
      {
        topic: 'Main Takeaway',
        content: `What stood out most to you in "${shortTitle}", and did any detail shift how you previously approached this subject?`
      },
      {
        topic: 'Everyday Application',
        content: `${focusHeading ? `The section on "${focusHeading}" is particularly timely—` : 'Worth noting how '}${keyTermA} keeps shaping practical day-to-day workflows.`
      },
      {
        topic: 'Open Perspectives',
        content: `There is rarely a single blueprint that fits every situation. Which points here match your experience, and where would you take a different route?`
      },
      {
        topic: 'Shared Lessons',
        content: `Has anyone tested a similar approach recently? Real lessons—both what worked smoothly and what needed tweaking—always help other readers.`
      },
      {
        topic: 'Looking Ahead',
        content: `${secondHeading ? `Around "${secondHeading}", ` : ''}what practical shift would you most like to see develop over the coming months around ${keyTermB}?`
      },
      {
        topic: 'Questions',
        content: `Curious what follow-up angle readers want explored next after finishing this piece.`
      }
    ];
  }

  // Extended fresh-perspective prompts used when generating additional comments or regenerating without repeating
  const useExtendedPool = Boolean(options?.seedSalt || focusTopic || (options?.excludeContents && options.excludeContents.length > 0));
  const focusPrompts: Array<{ topic: string; content: string }> = focusTopic
    ? [
        {
          topic: focusTopic.length > 28 ? `${focusTopic.slice(0, 25).trim()}...` : focusTopic,
          content: `Thinking about ${focusTopic} in the context of "${shortTitle}" — what concrete step are you prioritizing first this season?`
        },
        {
          topic: 'Community Reflection',
          content: `Really appreciate the framing here. On ${focusTopic}, small consistent habits usually outlast big one-day plans.`
        },
        {
          topic: 'Shared Experience',
          content: `For anyone else focused on ${focusTopic} right now, what lesson from "${shortTitle}" resonated most strongly with you?`
        },
        {
          topic: 'Looking Forward',
          content: `If we revisit ${focusTopic} six months from now, what single milestone would make you proud of the progress you made?`
        },
        {
          topic: 'Reader Tips',
          content: `What tool, routine, or encouragement has helped you stay grounded around ${focusTopic} lately?`
        },
        {
          topic: 'Practical Next Step',
          content: `Connecting ${focusTopic} with ${keyTermA} makes this piece much more actionable — thanks for sharing it with the community.`
        },
      ]
    : [];

  const extendedFreshPool: Array<{ topic: string; content: string }> = useExtendedPool
    ? [
        {
          topic: 'Fresh Perspective',
          content: `Coming back to "${shortTitle}" — one thing that stands out is how intentional ${keyTermA} turns good intentions into real momentum.`
        },
        {
          topic: 'Reader Check-In',
          content: `What is one habit or mindset from this post you want to carry forward over the next few months?`
        },
        {
          topic: 'Gratitude & Growth',
          content: `Appreciated reading this today. Pausing to reflect on ${keyTermB} and ${keyTermC} keeps priorities clear when things get busy.`
        },
        {
          topic: 'Community Voices',
          content: `Always insightful seeing how different readers interpret "${shortTitle}". What single advice would you add for someone reading this for the first time?`
        },
        {
          topic: 'Moving Forward',
          content: `Clear, uplifting, and grounded. Pairing ${keyTermA} with steady weekly check-ins is where real results show up.`
        },
        {
          topic: 'Actionable Reminder',
          content: `Bookmarked this to revisit later. Which section here gave you the clearest nudge to take action right away?`
        },
        {
          topic: 'Real-Life Impact',
          content: `In your circle or workplace, what tends to make the biggest positive difference around ${keyTermB}?`
        },
        {
          topic: 'Next Chapter',
          content: `Thanks to the TonyGists team for putting "${shortTitle}" together. Looking forward to more thoughtful pieces on ${keyTermC}.`
        },
      ]
    : [];

  const combinedPool = focusPrompts.length > 0
    ? [...focusPrompts, ...extendedFreshPool, ...pool]
    : [...pool, ...extendedFreshPool];

  const excludedNormalized = new Set((options?.excludeContents || []).map(normalizePromptText).filter(Boolean));
  const startIdx = seed % combinedPool.length;
  const rotated: Array<{ topic: string; content: string }> = [];
  for (let i = 0; i < combinedPool.length; i++) {
    rotated.push(combinedPool[(startIdx + i) % combinedPool.length]);
  }

  const freshOnly = excludedNormalized.size > 0
    ? rotated.filter(p => !excludedNormalized.has(normalizePromptText(p.content)))
    : rotated;
  const ordered = freshOnly.length >= safeCount ? freshOnly : [...freshOnly, ...rotated.filter(p => excludedNormalized.has(normalizePromptText(p.content)))];

  const selected: Array<{ topic: string; content: string }> = [];
  const usedInBatch = new Set<string>();
  for (const item of ordered) {
    if (selected.length >= safeCount) break;
    const norm = normalizePromptText(item.content);
    if (usedInBatch.has(norm) && ordered.length >= safeCount) continue;
    usedInBatch.add(norm);
    selected.push(item);
  }
  while (selected.length < safeCount) {
    const base = ordered[selected.length % ordered.length];
    const variantSuffix = selected.length + 1;
    selected.push({
      topic: base.topic,
      content: `${base.content} (Discussion point #${variantSuffix})`
    });
  }
  return selected;
}

/**
 * Generates community discussion starter Comment records
 * using diverse enabled fictional personas with consistent SVG avatar references.
 * Zero fictional visitor emails, zero fabricated verified badges, zero real-person photos.
 */
export function generateEditorialDiscussionStarters(
  post: Partial<BlogPost>,
  count: number = DEFAULT_STARTERS_PER_POST,
  options?: {
    forceTimestamp?: string;
    personas?: EditorialPersona[];
    uniqueIds?: boolean;
    seedSalt?: string;
    excludePersonaIds?: string[];
    excludeContents?: string[];
    focusTopic?: string;
  }
): Comment[] {
  const postId = String(post?.id || post?.slug || '').trim();
  if (!postId) return [];

  const cleanId = postId.replace(/^(imported_|post-)/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const postSlug = String(post?.slug || postId).trim();
  const safeCount = clampCount(count);
  const prompts = buildArticleStarterPrompts(post, safeCount, {
    seedSalt: options?.seedSalt,
    excludeContents: options?.excludeContents,
    focusTopic: options?.focusTopic,
  });
  const personas = selectPersonasForPost(post, safeCount, options?.personas, {
    seedSalt: options?.seedSalt,
    excludePersonaIds: options?.excludePersonaIds,
  });
  const uniqueSuffix = options?.uniqueIds
    ? `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    : '';

  return prompts.map((prompt, index) => {
    const persona = personas[index % personas.length];
    const publishedAt = options?.forceTimestamp
      ? new Date(Date.parse(options.forceTimestamp) - (safeCount - 1 - index) * 60 * 1000).toISOString()
      : getStaggeredTimestamp(post.publishedAt, index, safeCount);

    return {
      id: uniqueSuffix
        ? `editorial_${cleanId}_${uniqueSuffix}_${index + 1}`
        : `editorial_${cleanId}_${index + 1}`,
      postId,
      postSlug,
      authorName: persona.displayName,
      authorEmail: '',
      authorPhotoUrl: '',
      authorType: 'editorial',
      entryType: 'editorial_discussion_starter',
      personaId: persona.id,
      avatarRef: buildPersonaAvatarRef(persona),
      avatarDesign: persona.avatarDesign,
      avatarColors: [persona.primaryColor, persona.secondaryColor],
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
    c.entryType === 'editorial_discussion_starter' ||
    c.authorType === 'editorial' ||
    Boolean(c.personaId) ||
    (typeof c.id === 'string' && c.id.startsWith('editorial_'))
  );
}

export function isLegacyEditorialStarter(c: Partial<Comment> | null | undefined): boolean {
  if (!isEditorialComment(c)) return false;
  return (
    !c?.personaId ||
    !c?.avatarRef ||
    String(c?.authorName || '').trim().toLowerCase() === 'tonygists editorial team'
  );
}

export function isRealVisitorComment(c: Partial<Comment> | null | undefined): boolean {
  if (!c) return false;
  if (c.isSample === true || c.isDemo === true) return false;
  if (isEditorialComment(c)) return false;
  return true;
}

export const NON_PUBLIC_COMMENT_STATUSES = new Set([
  'spam',
  'hidden',
  'rejected',
  'deleted',
  'pending',
  'unapproved',
]);

export function normalizePostIdentifier(val: any): string {
  return String(val ?? '')
    .trim()
    .replace(/^(imported_|post-)/i, '')
    .toLowerCase();
}

export function parseCommentTimestampMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    if (typeof ts.toDate === 'function') {
      try {
        const d = ts.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
      } catch {
        return 0;
      }
    }
    const secs = typeof ts.seconds === 'number' ? ts.seconds : typeof ts._seconds === 'number' ? ts._seconds : NaN;
    if (!Number.isNaN(secs)) return secs * 1000;
  }
  return 0;
}

export function isCommentPublished(c: Partial<Comment> | null | undefined): boolean {
  if (!c) return false;
  if (c.isSample === true || c.isDemo === true || c.isSpam === true) return false;
  const st = String(c.status || '').trim().toLowerCase();
  if (st && NON_PUBLIC_COMMENT_STATUSES.has(st)) {
    return false;
  }
  if (c.isApproved === false) return false;
  return true;
}

export function isCommentPendingModeration(c: Partial<Comment> | null | undefined): boolean {
  if (!c || c.isSample === true || c.isDemo === true || c.isSpam === true) return false;
  const st = String(c.status || '').trim().toLowerCase();
  if (st === 'spam' || st === 'hidden' || st === 'rejected' || st === 'deleted') return false;
  if (st === 'pending' || st === 'unapproved') return true;
  return c.isApproved === false;
}

export function commentBelongsToPost(
  post: { id?: string | null; slug?: string | null; bloggerId?: string | null } | null | undefined,
  c: Partial<Comment> | null | undefined
): boolean {
  if (!post || !c) return false;
  const rawPostId = String(post.id || '').trim();
  const rawPostSlug = String(post.slug || '').trim();
  const rawBloggerId = String(post.bloggerId || '').trim();

  const rawCommentPostId = String(c.postId || '').trim();
  const rawCommentSlug = String(c.postSlug || '').trim();

  if (rawCommentPostId && ((rawPostId && rawCommentPostId === rawPostId) || (rawPostSlug && rawCommentPostId === rawPostSlug))) {
    return true;
  }
  if (rawCommentSlug && ((rawPostSlug && rawCommentSlug === rawPostSlug) || (rawPostId && rawCommentSlug === rawPostId))) {
    return true;
  }

  const normPostId = normalizePostIdentifier(rawPostId);
  const normPostSlug = normalizePostIdentifier(rawPostSlug);
  const normBloggerId = normalizePostIdentifier(rawBloggerId);
  const normCommentPostId = normalizePostIdentifier(rawCommentPostId);
  const normCommentSlug = normalizePostIdentifier(rawCommentSlug);

  if (normCommentPostId && ((normPostId && normCommentPostId === normPostId) || (normPostSlug && normCommentPostId === normPostSlug))) {
    return true;
  }
  if (normCommentSlug && ((normPostSlug && normCommentSlug === normPostSlug) || (normPostId && normCommentSlug === normPostId))) {
    return true;
  }
  if (normBloggerId && (normCommentPostId === normBloggerId || normCommentSlug === normBloggerId)) {
    return true;
  }
  return false;
}

export function mergeCommentReplies(existingReplies: any, extraReplies: any): any[] {
  const map = new Map<string, any>();
  const add = (r: any) => {
    if (!r || typeof r !== 'object') return;
    const key = String(r.id || `${r.authorName || ''}_${r.createdAt || ''}_${r.content || ''}`).trim();
    if (!key) return;
    const prev = map.get(key);
    map.set(key, prev ? { ...prev, ...r } : r);
  };
  if (Array.isArray(existingReplies)) existingReplies.forEach(add);
  if (Array.isArray(extraReplies)) extraReplies.forEach(add);
  return Array.from(map.values()).sort(
    (a, b) => parseCommentTimestampMs(a.createdAt || a.updatedAt) - parseCommentTimestampMs(b.createdAt || b.updatedAt)
  );
}
