import { BlogPost, Comment } from '../types';

export interface BloggerImportResult {
  posts: Partial<BlogPost>[];
  comments: Partial<Comment>[];
  categories: string[];
  totalEntries: number;
}

/**
 * Parses blogger/blogspot XML export files into BlogPosts and associated Comments.
 * Considers SEO-friendly custom URLs, categories, dates, and scrapable hero image references.
 */
export function parseBloggerXML(xmlString: string): BloggerImportResult {
  const result: BloggerImportResult = {
    posts: [],
    comments: [],
    categories: [],
    totalEntries: 0
  };

  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
    
    // Namespace-insensitive & prefix-stripping DOM selectors
    const getElements = (parent: Element | Document | null, localName: string): Element[] => {
      if (!parent) return [];
      const targetName = localName.includes(':') ? localName.split(':').pop()! : localName;

      // Try standard selector
      const standard = parent.getElementsByTagName(localName);
      if (standard.length > 0) {
        return Array.from(standard);
      }

      // Try search without original namespace prefix if localName had any
      if (localName !== targetName) {
        const standardNoPrefix = parent.getElementsByTagName(targetName);
        if (standardNoPrefix.length > 0) {
          return Array.from(standardNoPrefix);
        }
      }

      // Deep fallback filter by localName
      const all = parent.getElementsByTagName('*');
      const matches: Element[] = [];
      const targetLower = targetName.toLowerCase();
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        const elLocal = el.localName || el.tagName.split(':').pop();
        if (elLocal && elLocal.toLowerCase() === targetLower) {
          matches.push(el);
        }
      }
      return matches;
    };

    const getFirstElement = (parent: Element | Document | null, localName: string): Element | null => {
      const elms = getElements(parent, localName);
      return elms.length > 0 ? elms[0] : null;
    };

    // Check for parse errors
    const parserError = getElements(xmlDoc, 'parsererror');
    if (parserError.length > 0 && getElements(xmlDoc, 'entry').length === 0) {
      throw new Error("This XML file is corrupted or not a valid formatted XML document. Please export from Blogger Settings > Manage blog > Back up content.");
    }

    // 1. Detect Atom Feed Structure
    const rootEl = xmlDoc.documentElement;
    const isAtomFeed = rootEl && (
      rootEl.localName === 'feed' || 
      rootEl.tagName.split(':').pop() === 'feed' ||
      rootEl.getAttribute('xmlns')?.includes('Atom') ||
      xmlString.includes('<feed')
    );

    // 2. See if there are <entry> tags present
    const entries = getElements(xmlDoc, 'entry');

    // 3. See if Blogger post/page category schemas are present
    const categoryElements = getElements(xmlDoc, 'category');
    let hasBloggerSchema = false;
    for (let c = 0; c < categoryElements.length; c++) {
      const cat = categoryElements[c];
      const scheme = cat.getAttribute('scheme') || '';
      const term = cat.getAttribute('term') || '';
      if (
        scheme.toLowerCase().includes('schemas.google.com/g/2005#kind') ||
        scheme.toLowerCase().includes('schemas.google.com/blogger/2008/kind') ||
        term.toLowerCase().includes('schemas.google.com/blogger/2008/kind') ||
        term.toLowerCase().includes('#post') ||
        term.toLowerCase().includes('#comment') ||
        term.toLowerCase().includes('#settings') ||
        term.toLowerCase().includes('#template') ||
        term.toLowerCase() === 'post' ||
        term.toLowerCase() === 'comment'
      ) {
        hasBloggerSchema = true;
        break;
      }
    }

    if (!isAtomFeed || entries.length === 0) {
      throw new Error("This file is not a valid Blogger backup XML structure. It must be an Atom XML feed containing <entry> tags.");
    }

    result.totalEntries = entries.length;

    // We store blogger entry IDs map to associate comments with posts
    const bloggerIdToPostIdMap = new Map<string, string>();
    // Store posts temporarily to link comments
    const parsedPosts: {
      id: string;
      bloggerId: string;
      title: string;
      content: string;
      summary: string;
      category: string;
      tags: string[];
      authorName: string;
      authorEmail: string;
      imageUrl: string;
      publishedAt: Date;
      views: number;
      slug: string;
    }[] = [];

    const rawComments: {
      id: string;
      postBloggerId: string;
      authorName: string;
      authorEmail: string;
      content: string;
      publishedAt: Date;
    }[] = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];

      // Identify the entry ID
      const idEl = getFirstElement(entry, 'id');
      const origBloggerId = idEl ? idEl.textContent || '' : '';
      
      // Determine what kind of Entry this is (post, comment, template, page)
      const categoriesEls = getElements(entry, 'category');
      let isPost = false;
      let isComment = false;
      const terms: string[] = [];

      for (let j = 0; j < categoriesEls.length; j++) {
        const cat = categoriesEls[j];
        const scheme = cat.getAttribute('scheme') || '';
        const term = cat.getAttribute('term') || '';
        const termLower = term.toLowerCase();
        const schemeLower = scheme.toLowerCase();
        
        if (
          schemeLower.includes('g/2005#kind') ||
          termLower.endsWith('#post') ||
          termLower.endsWith('#comment') ||
          termLower.endsWith('#page') ||
          termLower === 'post' ||
          termLower === 'comment' ||
          termLower === 'page'
        ) {
          if (termLower.endsWith('#post') || termLower === 'post') isPost = true;
          if (termLower.endsWith('#page') || termLower === 'page') isPost = true;
          if (termLower.endsWith('#comment') || termLower === 'comment') isComment = true;
        } else if (term) {
          // General categories / tags
          terms.push(term);
        }
      }

      // Ignore drafts or templates or settings entries
      let isSettingsOrTemplate = false;
      for (let j = 0; j < categoriesEls.length; j++) {
        const cat = categoriesEls[j];
        const term = cat.getAttribute('term') || '';
        if (
          term.includes('#settings') || 
          term.includes('#template') || 
          term.includes('#layout') ||
          term.includes('#widget')
        ) {
          isSettingsOrTemplate = true;
          break;
        }
      }
      if (isSettingsOrTemplate) continue;

      const control = getFirstElement(entry, 'app:control') || getFirstElement(entry, 'control');
      const draft = control ? getFirstElement(control, 'app:draft') || getFirstElement(control, 'draft') : null;
      const isDraft = draft && draft.textContent === 'yes';

      if (isDraft) continue;

      // Extract Published Date
      const publishedEl = getFirstElement(entry, 'published');
      const publishedDate = publishedEl ? new Date(publishedEl.textContent || '') : new Date();

      // Extract Author Info
      const authorEl = getFirstElement(entry, 'author');
      const authorName = authorEl ? (getFirstElement(authorEl, 'name')?.textContent || 'Tony Odijie') : 'Tony Odijie';
      const authorEmail = authorEl ? (getFirstElement(authorEl, 'email')?.textContent || 'tonygists@gmail.com') : 'tonygists@gmail.com';

      // Robust fallback post/comment detection
      if (!isPost && !isComment) {
        const inReplyTo = getFirstElement(entry, 'thr:in-reply-to') || getFirstElement(entry, 'in-reply-to');
        if (inReplyTo) {
          isComment = true;
        } else {
          const links = getElements(entry, 'link');
          let hasHtmlAlternate = false;
          for (let j = 0; j < links.length; j++) {
            const l = links[j];
            const rel = l.getAttribute('rel');
            const href = l.getAttribute('href') || '';
            if (rel === 'alternate' && href.includes('.html')) {
              hasHtmlAlternate = true;
              break;
            }
          }
          if (hasHtmlAlternate) {
            isPost = true;
          } else {
            // Ultimate fallback: if there is a title or content, it represents a post/document
            const titleEl = getFirstElement(entry, 'title');
            const contentEl = getFirstElement(entry, 'content');
            if ((titleEl && titleEl.textContent) || (contentEl && contentEl.textContent)) {
              isPost = true;
            }
          }
        }
      }

      if (isPost) {
        // Post Title
        const titleEl = getFirstElement(entry, 'title');
        const title = titleEl ? titleEl.textContent || 'Untitled Post' : 'Untitled Post';

        // Post Content
        const contentEl = getFirstElement(entry, 'content');
        const rawContent = contentEl ? contentEl.textContent || '' : '';
        let content = rawContent.replace(
          /https?:\/\/tonyodijie\.blogspot\.com\/\d{4}\/\d{2}\/([a-zA-Z0-9_\-]+)\.html/gi,
          'https://tonygists.name.ng/blog/$1'
        );
        content = content.replace(/http:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');
        content = content.replace(/https:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');

        // Extract SEO-friendly slug from custom URL link
        let slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const links = getElements(entry, 'link');
        for (let j = 0; j < links.length; j++) {
          const l = links[j];
          const rel = l.getAttribute('rel');
          const href = l.getAttribute('href') || '';
          if (rel === 'alternate' && href) {
            const urlParts = href.split('/');
            const filename = urlParts[urlParts.length - 1];
            if (filename && filename.includes('.html')) {
              slug = filename.replace('.html', '');
              break;
            }
          }
        }

        // Scaffold local database document ID
        const cleanPostId = 'post_' + slug.replace(/[^a-zA-Z0-9_\-]+/g, '_').toLowerCase();
        bloggerIdToPostIdMap.set(origBloggerId, cleanPostId);

        // Web Scrape images from content html to use as hero
        let imageUrl = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60';
        let rawImageUrl = '';

        // Robust case-insensitive check for img tags with single or double quotes
        const imgTagMatch = content.match(/<img[^>]+src\s*=\s*(["'])(.*?)\1/i);
        if (imgTagMatch && imgTagMatch[2]) {
          rawImageUrl = imgTagMatch[2].trim();
        } else {
          // Loose check if quotes are missing
          const looseImgTagMatch = content.match(/<img[^>]+src\s*=\s*([^>\s"']+)/i);
          if (looseImgTagMatch && looseImgTagMatch[1]) {
            rawImageUrl = looseImgTagMatch[1].trim();
          }
        }

        if (rawImageUrl && rawImageUrl.startsWith('http')) {
          // Upgrade thumbnail/size parameters (e.g. s72-c) to crystal-clear high quality s1600
          try {
            let upgraded = rawImageUrl;
            upgraded = upgraded.replace(/\/(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?\//g, '/s1600/');
            upgraded = upgraded.replace(/=(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?$/g, '=s1600');
            imageUrl = upgraded;
          } catch (err) {
            imageUrl = rawImageUrl;
          }
        }

        // Summary extract (remove HTML tags and clip)
        const summary = (() => {
          if (typeof document !== 'undefined') {
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = content;
            const plainText = tempDiv.textContent || tempDiv.innerText || '';
            return plainText.substring(0, 160).trim() + (plainText.length > 160 ? '...' : '');
          }
          return content.replace(/<[^>]*>/g, '').substring(0, 160).trim() + (content.length > 160 ? '...' : '');
        })();

        // Main category
        const mainCategory = terms[0] || 'Technology';
        
        // Collect category metrics
        terms.forEach(t => {
          if (!result.categories.includes(t)) result.categories.push(t);
        });

        parsedPosts.push({
          id: cleanPostId,
          bloggerId: origBloggerId,
          title,
          content,
          summary,
          category: mainCategory,
          tags: terms,
          authorName,
          authorEmail,
          imageUrl,
          publishedAt: publishedDate,
          views: Math.floor(Math.random() * 400) + 12, // Allocate realistic views
          slug
        });

      } else if (isComment) {
        // Extract comment text
        const contentEl = getFirstElement(entry, 'content');
        const content = contentEl ? contentEl.textContent || '' : '';

        // Extract parent link in Blogger
        let postBloggerId = '';
        const inReplyTo = getFirstElement(entry, 'thr:in-reply-to') || getFirstElement(entry, 'in-reply-to');
        if (inReplyTo) {
          postBloggerId = inReplyTo.getAttribute('ref') || '';
        } else {
          // blogger alternate links references
          const links = getElements(entry, 'link');
          for (let j = 0; j < links.length; j++) {
            const l = links[j];
            const href = l.getAttribute('href') || '';
            if (href && href.includes('blogspot.com') && href.includes('#comment-')) {
              // Extract post ID guessing from alternate references
              const parts = href.split('/');
              if (parts.length > 0) {
                // Approximate fallback
                postBloggerId = parts[parts.length - 1].split('?')[0];
              }
            }
          }
        }

        rawComments.push({
          id: 'comment_' + Math.random().toString(36).substring(2, 11),
          postBloggerId,
          authorName,
          authorEmail,
          content,
          publishedAt: publishedDate
        });
      }
    }

    // Map comments to actual Firestore formatted documents
    const mappedComments: Partial<Comment>[] = [];
    rawComments.forEach(rc => {
      const parentPostId = bloggerIdToPostIdMap.get(rc.postBloggerId);
      if (parentPostId) {
        const correspondingPost = parsedPosts.find(p => p.id === parentPostId);
        mappedComments.push({
          id: rc.id,
          postId: parentPostId,
          postSlug: correspondingPost ? correspondingPost.slug : 'post',
          authorName: rc.authorName,
          authorEmail: rc.authorEmail,
          content: rc.content,
          publishedAt: rc.publishedAt,
          isApproved: true // Auto-approve trusted old backup comments
        });
      }
    });

    result.posts = parsedPosts;
    result.comments = mappedComments;

  } catch (error) {
    console.error("Blogger XML parsing exception:", error);
    throw error;
  }

  return result;
}
