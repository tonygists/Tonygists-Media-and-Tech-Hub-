/**
 * Post Title Generation System for TonyGists Media & Tech Hub
 * Automatically generates or validates a generic, meaningful post title based on the actual content of the post.
 * Eliminates random post IDs, numbers, timestamps, or generic placeholder titles (e.g., "Post 178726873441", "Untitled Post").
 */

/**
 * Checks if a title is a random post ID, number, timestamp, or generic placeholder.
 */
export function isPlaceholderTitle(title?: string | null): boolean {
  if (!title || typeof title !== 'string') return true;
  const clean = title.trim();
  if (!clean) return true;

  const lower = clean.toLowerCase();
  if (
    lower === 'untitled post' ||
    lower === 'untitled' ||
    lower === 'no title' ||
    lower === 'draft' ||
    lower === 'good news' ||
    lower === 'article' ||
    lower === 'post'
  ) {
    return true;
  }

  // Pure digits or timestamps (e.g., "178726873441", "12345678")
  if (/^\d+$/.test(clean)) return true;

  // Pattern "Post 178726873441", "Post_178726873441", "Post-178726873441", "Post 1"
  if (/^post[\s_#-]*\d+/i.test(clean)) return true;

  // Pattern "Article 12345", "Article_12345"
  if (/^article[\s_#-]*\d+/i.test(clean)) return true;

  // Pattern "post_12345_abc"
  if (/^(post|article)_[a-z0-9_]+/i.test(clean)) return true;

  // Check if string is predominantly numbers/dashes without real words
  const letters = clean.replace(/[^a-zA-Z]/g, '');
  if (letters.length < 3) return true;

  return false;
}

/**
 * Capitalizes text into proper Title Case.
 */
export function formatAsTitleCase(text: string): string {
  const minorWords = new Set(['in', 'on', 'at', 'to', 'for', 'with', 'and', 'or', 'the', 'a', 'an', 'of', 'by', 'from']);
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && minorWords.has(lower)) {
        return lower;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Generates a generic, meaningful title based directly on the actual content of the generated post.
 */
export function deriveMeaningfulTitleFromContent(
  content: string, 
  existingTitle?: string, 
  fallbackTopic?: string
): string {
  const cleanExisting = (existingTitle || '').trim();

  // If existing title is already valid, human-readable, and not a placeholder/ID, preserve it permanently!
  if (!isPlaceholderTitle(cleanExisting)) {
    return cleanExisting;
  }

  const cleanContent = (content || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .trim();

  // 1. Try extracting the first descriptive <h1> or <h2> tag from HTML content if available
  const h1Match = cleanContent.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match && h1Match[1]) {
    const textH1 = h1Match[1].replace(/<[^>]+>/g, '').trim();
    if (!isPlaceholderTitle(textH1) && textH1.length >= 8 && textH1.length <= 120) {
      return formatAsTitleCase(textH1);
    }
  }

  const h2Match = cleanContent.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
  if (h2Match && h2Match[1]) {
    const textH2 = h2Match[1].replace(/<[^>]+>/g, '').trim();
    // Exclude generic section headers
    if (
      !isPlaceholderTitle(textH2) &&
      textH2.length >= 8 &&
      textH2.length <= 120 &&
      !/^(conclusion|introduction|summary|overview|1\.|2\.|3\.|step \d+)/i.test(textH2)
    ) {
      return formatAsTitleCase(textH2);
    }
  }

  // 2. Strip HTML tags to get raw plain text
  const plainText = cleanContent
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 3. Try constructing from fallbackTopic if provided and not generic/ID-based
  if (fallbackTopic) {
    const cleanTopic = fallbackTopic
      .replace(/^post[\s_#-]*\d+/i, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!isPlaceholderTitle(cleanTopic) && cleanTopic.length >= 6) {
      return formatAsTitleCase(cleanTopic);
    }
  }

  // 4. Extract first meaningful phrase from content body
  const sentences = plainText.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 15);
  if (sentences.length > 0) {
    const firstSentence = sentences[0].replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const words = firstSentence.split(/\s+/).slice(0, 7);
    if (words.length >= 3) {
      const candidate = formatAsTitleCase(words.join(' '));
      if (!isPlaceholderTitle(candidate) && candidate.length >= 10) {
        return candidate;
      }
    }
  }

  const lowerText = plainText.toLowerCase();

  // 5. Smart domain-specific title synthesis as last resort
  if (lowerText.includes('bible') || lowerText.includes('scripture') || lowerText.includes('tonygists bible')) {
    if (lowerText.includes('tech') || lowerText.includes('technology') || lowerText.includes('app')) {
      return 'Technology in Using TonyGists Bible';
    }
    return 'Exploring Spiritual Growth with TonyGists Bible App';
  }

  if (lowerText.includes('cbt') || lowerText.includes('test hub') || lowerText.includes('exam') || lowerText.includes('smart test')) {
    return 'Empowering Education through Digital CBT and Smart Test Hubs';
  }

  if (lowerText.includes('vtu') || lowerText.includes('airtime') || lowerText.includes('data topup') || lowerText.includes('telecom')) {
    return 'Modern VTU Telecom Solutions for Fast Airtime and Data Processing';
  }

  if (lowerText.includes('school administration') || lowerText.includes('principal') || lowerText.includes('admissions') || lowerText.includes('school management')) {
    return 'Streamlining School Administration and Academic Operations';
  }

  if (lowerText.includes('software development') || lowerText.includes('coding') || lowerText.includes('developer') || lowerText.includes('software engineering')) {
    return 'Software Development Trends and Modern Engineering Innovations';
  }

  if (lowerText.includes('website') || lowerText.includes('sme') || lowerText.includes('e-commerce') || lowerText.includes('small business')) {
    return 'Building High-Performance Custom Websites for SME Growth';
  }

  if (lowerText.includes('mobile app') || lowerText.includes('android') || lowerText.includes('ios') || lowerText.includes('app development')) {
    return 'Innovations in Mobile Application Development and User Experience';
  }

  if (lowerText.includes('artificial intelligence') || lowerText.includes('machine learning') || lowerText.includes(' ai ')) {
    return 'Leveraging Artificial Intelligence for Modern Business Automation';
  }

  if (lowerText.includes('cloud') || lowerText.includes('serverless') || lowerText.includes('hosting') || lowerText.includes('devops')) {
    return 'Securing and Scaling Enterprise Infrastructure with Cloud Technology';
  }

  return 'Innovative Technology Solutions for Modern Operations';
}

/**
 * Generates an SEO-friendly, URL-safe slug and disambiguates collisions against existingSlugs.
 */
export function generateSeoSlug(title: string, existingSlugs?: Set<string>): string {
  const base = String(title || 'article')
    .toLowerCase()
    .trim()
    .replace(/['’"]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 78)
    .replace(/-+$/g, '') || 'article';

  if (!existingSlugs || !existingSlugs.has(base)) {
    return base;
  }

  let counter = 2;
  while (existingSlugs.has(`${base}-${counter}`)) {
    counter++;
  }
  return `${base}-${counter}`;
}
