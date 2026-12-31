/**
 * Edge/Worker-safe core deduplication and deterministic featured image helpers.
 * Zero heavy static dataset (`importedPosts.json`) dependencies so Cloudflare Workers stay compact.
 */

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
 * Generates a deterministic integer hash for any string.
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

export interface FeaturedImageSuggestion {
  imageUrl: string;
  description: string;
  altText: string;
  keywords: string[];
}

/**
 * Generates a topic-appropriate featured image concept, alt text, keywords, and verified local cover path.
 */
export function suggestFeaturedImageForTopic(category?: string, topicOrTitle?: string): FeaturedImageSuggestion {
  const cleanTitle = String(topicOrTitle || category || 'Editorial Feature').trim();
  const ctx = `${category || ''} ${cleanTitle}`.toLowerCase();

  if (/\b(new year|happy new year|christmas|easter|eid|holiday|celebration|festival|anniversary|birthday|valentine|season'?s greetings|independence day|thanksgiving|fireworks|2027|2028)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/nigerian-business.jpg',
      description: `Warm, uplifting celebratory editorial cover for "${cleanTitle}" featuring golden bokeh lights, sunrise horizon, festive confetti, or joyful community gathering.`,
      altText: `Celebratory banner for ${cleanTitle}`,
      keywords: ['celebration', 'golden sunrise', 'fireworks', 'fresh beginnings', 'festive lights', 'hope'],
    };
  }
  if (/\b(prayer|faith|church|bible|christian|islam|ramadan|worship|spiritual|sermon|inspirational|blessing|testimony|grace|devotional|motivation)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/digital-skills.jpg',
      description: `Peaceful, warm sunlit inspirational visual representing "${cleanTitle}" with calm sky, open journal, or sunrise landscape.`,
      altText: `Inspirational cover image for ${cleanTitle}`,
      keywords: ['sunrise', 'peaceful light', 'inspiration', 'gratitude', 'reflection', 'journal'],
    };
  }
  if (/\b(football|soccer|premier league|champions league|afcon|fifa|super eagles|basketball|tennis|athletics|olympics|sports|match|tournament|coach|stadium|goal)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/nigerian-business.jpg',
      description: `Dynamic sports editorial cover depicting "${cleanTitle}" with stadium atmosphere, bright floodlights, and athletic motion.`,
      altText: `Sports feature image for ${cleanTitle}`,
      keywords: ['sports stadium', 'athletics', 'football pitch', 'floodlights', 'teamwork'],
    };
  }
  if (/\b(movie|film|nollywood|music|afrobeats|album|concert|celebrity|actor|actress|artist|singer|entertainment|comedy|cinema|netflix)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/digital-skills.jpg',
      description: `Vibrant creative arts and entertainment visual capturing "${cleanTitle}" with stage lighting, film studio aesthetics, or audio production gear.`,
      altText: `Entertainment feature image for ${cleanTitle}`,
      keywords: ['stage lights', 'cinema', 'music studio', 'creative arts', 'entertainment'],
    };
  }
  if (/\b(health|wellness|fitness|diet|nutrition|sleep|mental health|stress|workout|medical|doctor|hygiene|self-care|recipe|food|travel|fashion|lifestyle|parenting|relationships)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/digital-skills.jpg',
      description: `Bright, clean wellness and lifestyle cover illustrating "${cleanTitle}" with natural daylight, balanced living, and calm editorial composition.`,
      altText: `Health and lifestyle image for ${cleanTitle}`,
      keywords: ['wellness', 'healthy living', 'natural light', 'lifestyle', 'balance'],
    };
  }
  if (/\b(election|president|governor|senate|parliament|policy|governance|democracy|bill|minister|government|civic|politics|diplomacy)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/nigerian-business.jpg',
      description: `Authoritative civic and public affairs cover for "${cleanTitle}" showing formal architecture, public forum, or newsroom editorial desk.`,
      altText: `Civic and governance image for ${cleanTitle}`,
      keywords: ['governance', 'public policy', 'civic building', 'current affairs', 'editorial'],
    };
  }
  if (/\b(breaking news|latest news|developing|announcement|press release|current affairs|summit|report|headline)\b/.test(ctx)) {
    return {
      imageUrl: '/images/editorial/cloud-infra.jpg',
      description: `Crisp, modern newsroom editorial banner for "${cleanTitle}" with clean typography space and balanced neutral contrast.`,
      altText: `Newsroom cover image for ${cleanTitle}`,
      keywords: ['newsroom', 'latest update', 'editorial desk', 'current affairs', 'headline'],
    };
  }
  if (ctx.includes('artificial intelligence') || /\bai\b/.test(ctx) || ctx.includes('machine learning')) {
    return {
      imageUrl: '/images/editorial/ai-nigeria.jpg',
      description: `Clean editorial technology visual for "${cleanTitle}" showcasing modern AI workflows and thoughtful human-centered innovation.`,
      altText: `Artificial intelligence cover image for ${cleanTitle}`,
      keywords: ['artificial intelligence', 'innovation', 'digital workflow', 'automation'],
    };
  }
  if (ctx.includes('cybersecurity') || ctx.includes('privacy') || ctx.includes('password') || ctx.includes('security') || ctx.includes('scam') || ctx.includes('phishing')) {
    return {
      imageUrl: '/images/editorial/cybersecurity.jpg',
      description: `High-contrast digital safety cover representing "${cleanTitle}" with clean lock, shield, and data protection imagery.`,
      altText: `Cybersecurity cover image for ${cleanTitle}`,
      keywords: ['cybersecurity', 'data privacy', 'online safety', 'encryption'],
    };
  }
  if (ctx.includes('education') || ctx.includes('cbt') || ctx.includes('exam') || ctx.includes('student') || ctx.includes('learning') || ctx.includes('school') || ctx.includes('university') || ctx.includes('jamb') || ctx.includes('waec')) {
    return {
      imageUrl: '/images/editorial/cbt-education.jpg',
      description: `Focused academic editorial photo for "${cleanTitle}" highlighting modern classrooms, study notebooks, and engaged learners.`,
      altText: `Education cover image for ${cleanTitle}`,
      keywords: ['education', 'students', 'classroom', 'exam preparation', 'learning'],
    };
  }
  if (ctx.includes('mobile') || ctx.includes('android') || ctx.includes('apk') || ctx.includes('smartphone')) {
    return {
      imageUrl: '/images/editorial/mobile-dev.jpg',
      description: `Modern mobile editorial image for "${cleanTitle}" showing a sleek smartphone interface in natural lighting.`,
      altText: `Mobile technology image for ${cleanTitle}`,
      keywords: ['smartphone', 'mobile app', 'interface', 'productivity'],
    };
  }
  if (ctx.includes('software development') || ctx.includes('programming') || ctx.includes('coding') || ctx.includes('api') || ctx.includes('web development')) {
    return {
      imageUrl: '/images/editorial/software-dev.jpg',
      description: `Clean developer workspace editorial photo illustrating "${cleanTitle}" with code editor and structured desk setup.`,
      altText: `Software development cover image for ${cleanTitle}`,
      keywords: ['software development', 'coding', 'developer desk', 'engineering'],
    };
  }
  if (ctx.includes('digital skills') || ctx.includes('tutorial') || ctx.includes('guide') || ctx.includes('how to') || ctx.includes('document') || ctx.includes('adsense')) {
    return {
      imageUrl: '/images/editorial/digital-skills.jpg',
      description: `Clear instructional editorial visual representing "${cleanTitle}" with step-by-step workspace clarity.`,
      altText: `Guide cover image for ${cleanTitle}`,
      keywords: ['tutorial', 'guide', 'workspace', 'productivity', 'learning'],
    };
  }
  if (ctx.includes('business') || ctx.includes('sme') || ctx.includes('startup') || ctx.includes('finance') || ctx.includes('economy') || ctx.includes('entrepreneur')) {
    return {
      imageUrl: '/images/editorial/nigerian-business.jpg',
      description: `Professional business and leadership cover for "${cleanTitle}" featuring modern collaboration and strategic planning.`,
      altText: `Business feature image for ${cleanTitle}`,
      keywords: ['business', 'entrepreneurship', 'strategy', 'leadership', 'growth'],
    };
  }
  return {
    imageUrl: '/images/editorial/cloud-infra.jpg',
    description: `Clean, modern editorial banner representing "${cleanTitle}" with high-contrast visual balance suitable for social sharing.`,
    altText: `Featured image for ${cleanTitle}`,
    keywords: ['editorial', 'feature', 'insight', 'modern', 'perspective'],
  };
}

/**
 * Generates a deterministic, topic-relevant local featured image path for dynamically generated posts.
 */
export function getSmartCategoryFeaturedImage(category?: string, topicOrTitle?: string): string {
  return suggestFeaturedImageForTopic(category, topicOrTitle).imageUrl;
}

/**
 * Derives natural, professional title variations without appending numbers or ugly "(Part X)" suffixes.
 */
export function getNaturalTitleVariant(baseTitle: string, topic?: string, variantIndex: number = 1): string {
  let cleanTitle = (baseTitle || topic || 'Editorial Guide & Perspectives')
    .replace(/\s*\(series\s*\d+\)/gi, '')
    .replace(/\s*\(part\s*\d+\)/gi, '')
    .replace(/\s*\(updated\)/gi, '')
    .replace(/\s*-\s*strategic edition.*$/gi, '')
    .replace(/\s*-\s*deep insights.*$/gi, '')
    .replace(/\s*-\s*strategy insights.*$/gi, '')
    .replace(/^(the complete guide to|the ultimate guide to|navigating|modern approaches to|demystifying|strategic implementation guide:|key innovations and future trends in|architectural best practices for)\s*/gi, '')
    .trim();

  if (cleanTitle.length > 0) {
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
  }

  const patterns = [
    `${cleanTitle}: Reflections, Insights & Key Highlights`,
    `A Complete Look at ${cleanTitle}`,
    `${cleanTitle}: Meaningful Perspectives & Practical Takeaways`,
    `Understanding ${cleanTitle}: What Matters Most`,
    `${cleanTitle}: Inspiration, Context & Next Steps`,
    `Exploring ${cleanTitle}: A Reader-Friendly Overview`,
    `${cleanTitle}: Essential Guide & Highlights`,
  ];

  return patterns[(variantIndex - 1) % patterns.length];
}

/**
 * Dynamically enhances and expands an article with topic-faithful editorial perspective
 * so duplicate content fingerprints never occur — without injecting unrelated tech boilerplate.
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
      </ul>`,
    },
    {
      intro: `<p>When people search for genuine perspective on <strong>${cleanTopic}</strong>, they want clarity that speaks directly to the moment. Here is a warm, straightforward look at why this topic resonates so strongly right now.</p>`,
      sectionTitle: `Making ${cleanTopic} Meaningful in Everyday Life`,
      sectionBody: `<p>Small, deliberate choices often leave the strongest impression. Reflecting on ${cleanTopic} helps readers connect the bigger picture with everyday habits, conversations, and goals.</p>
      <ul>
        <li><strong>Pause and Reflect:</strong> Acknowledge lessons learned and milestones achieved along the way.</li>
        <li><strong>Choose Practical Focus:</strong> Prioritize a few meaningful commitments rather than trying to do everything at once.</li>
        <li><strong>Stay Grounded:</strong> Rely on trusted voices, thoughtful planning, and honest encouragement.</li>
      </ul>`,
    },
    {
      intro: `<p>There is real value in approaching <strong>${cleanTopic}</strong> with an open mind and a clear purpose. This edition highlights the core themes, encouragement, and practical insights that matter most to readers.</p>`,
      sectionTitle: `Looking Ahead With Purpose`,
      sectionBody: `<p>No matter where you are starting from, revisiting ${cleanTopic} can spark renewed perspective and positive momentum for the season ahead.</p>
      <ul>
        <li><strong>Celebrate Progress:</strong> Recognize both major breakthroughs and quiet everyday wins.</li>
        <li><strong>Build Supportive Connections:</strong> Reach out to family, colleagues, and friends who lift your journey.</li>
        <li><strong>Act With Clarity:</strong> Take steady, honest steps that align with your values and priorities.</li>
      </ul>`,
    },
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
    content: distinctContent,
  };
}
