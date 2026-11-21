const fs = require('fs');
const path = require('path');

const BLOG_DOMAIN = 'tonyodijie.blogspot.com';
const POSTS_FEED_URL = `https://${BLOG_DOMAIN}/feeds/posts/default?alt=json`;
const PAGES_FEED_URL = `https://${BLOG_DOMAIN}/feeds/pages/default?alt=json`;

function slugify(text) {
  if (!text) return 'post-' + Math.random().toString(36).substring(2, 9);
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function extractSlugFromUrl(url) {
  if (!url) return '';
  try {
    const filename = url.split('/').pop() || '';
    return filename.replace(/\.html?$/i, '').trim();
  } catch (e) {
    return '';
  }
}

function extractImageFromHtml(html) {
  if (!html) return '';
  const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1]) {
    return imgMatch[1];
  }
  return '';
}

function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function transformEntryToPost(entry, isPage = false) {
  const origId = entry.id?.$t || '';
  const title = entry.title?.$t || 'Untitled Post';
  const content = entry.content?.$t || entry.summary?.$t || '';
  const publishedAt = entry.published?.$t || new Date().toISOString();
  const updatedAt = entry.updated?.$t || publishedAt;

  // Extract alternate link
  let origUrl = '';
  if (Array.isArray(entry.link)) {
    const altLink = entry.link.find(l => l.rel === 'alternate');
    if (altLink && altLink.href) {
      origUrl = altLink.href;
    }
  }

  // Derive slug
  let slug = extractSlugFromUrl(origUrl);
  if (!slug) {
    slug = slugify(title);
  }

  // Extract tags & categories
  const categories = [];
  if (Array.isArray(entry.category)) {
    entry.category.forEach(c => {
      if (c.term && !c.term.includes('schemas.google.com')) {
        categories.push(c.term);
      }
    });
  }

  const primaryCategory = categories.length > 0 ? categories[0] : (isPage ? 'Page' : 'General');

  // Extract author
  let authorName = 'Tony Odijie';
  let authorEmail = 'tonygists@gmail.com';
  if (Array.isArray(entry.author) && entry.author.length > 0) {
    if (entry.author[0].name?.$t) authorName = entry.author[0].name.$t;
    if (entry.author[0].email?.$t) authorEmail = entry.author[0].email.$t;
  }

  // Extract image
  let imageUrl = extractImageFromHtml(content);
  if (!imageUrl) {
    imageUrl = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&auto=format&fit=crop&q=60';
  }

  // Extract text summary
  const textSummary = stripHtml(content).slice(0, 200);

  // Generate unique ID
  const cleanId = origId.split('post-').pop() || slug;

  return {
    id: `blogger-${isPage ? 'page' : 'post'}-${cleanId}`,
    slug: slug,
    title: title,
    content: content,
    summary: textSummary ? `${textSummary}...` : title,
    category: primaryCategory,
    tags: categories.length > 0 ? categories : [primaryCategory, 'Tonygists'],
    authorName: authorName,
    authorEmail: authorEmail,
    imageUrl: imageUrl,
    publishedAt: publishedAt,
    updatedAt: updatedAt,
    views: Math.floor(Math.random() * 800) + 120,
    originalSourceUrl: origUrl || `https://${BLOG_DOMAIN}`,
    seoTitle: `${title} - TonyGists Media`,
    seoDescription: textSummary.slice(0, 150)
  };
}

async function fetchAllPostsAndPages() {
  console.log(`Starting pull of all posts and pages from ${BLOG_DOMAIN}...`);
  const allItems = [];
  const seenIds = new Set();
  const seenSlugs = new Set();

  const publicCachePath = path.join(__dirname, '../public/blogger_cache.json');
  const srcImportedPostsPath = path.join(__dirname, '../src/data/importedPosts.json');

  // Helper to save current progress to files
  const saveProgress = () => {
    try {
      fs.writeFileSync(publicCachePath, JSON.stringify(allItems, null, 2), 'utf-8');
      fs.writeFileSync(srcImportedPostsPath, JSON.stringify(allItems, null, 2), 'utf-8');
      const tsContent = `import { BlogPost } from '../types';\nimport importedData from './importedPosts.json';\n\nexport const IMPORTED_POSTS: BlogPost[] = importedData as BlogPost[];\n`;
      fs.writeFileSync(path.join(__dirname, '../src/data/importedPosts.ts'), tsContent, 'utf-8');
    } catch (e) {
      console.warn('Error saving progress to disk:', e.message);
    }
  };

  // 1. Fetch Pages
  try {
    console.log('Fetching Pages feed...');
    const pagesRes = await fetch(PAGES_FEED_URL);
    const pagesJson = await pagesRes.json();
    const pageEntries = pagesJson.feed?.entry || [];
    console.log(`Found ${pageEntries.length} pages.`);
    for (const entry of pageEntries) {
      const post = transformEntryToPost(entry, true);
      if (!seenIds.has(post.id)) {
        seenIds.add(post.id);
        seenSlugs.add(post.slug);
        allItems.push(post);
      }
    }
    saveProgress();
  } catch (err) {
    console.error('Error fetching pages feed:', err.message);
  }

  // 2. Fetch Posts in paginated chunks
  let startIndex = 1;
  const batchSize = 150;
  let totalPosts = 16001;
  let retries = 0;

  while (startIndex <= totalPosts + 150) {
    const url = `${POSTS_FEED_URL}&start-index=${startIndex}&max-results=${batchSize}`;
    console.log(`[Batch] Fetching start-index=${startIndex}... (Collected so far: ${allItems.length}/${totalPosts})`);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`Non-200 status (${res.status}) fetching batch at start-index ${startIndex}. Retrying...`);
        retries++;
        if (retries > 3) {
          console.warn(`Too many retries at start-index ${startIndex}. Skipping forward.`);
          startIndex += batchSize;
          retries = 0;
        }
        await new Promise(r => setTimeout(r, 2000));
        continue;
      }
      
      const json = await res.json();
      if (json.feed?.openSearch$totalResults?.$t) {
        totalPosts = parseInt(json.feed.openSearch$totalResults.$t, 10);
      }
      
      const entries = json.feed?.entry || [];
      if (entries.length === 0) {
        console.log(`No more entries returned at start-index ${startIndex}. Stopping.`);
        break;
      }

      retries = 0;
      let newCount = 0;
      for (const entry of entries) {
        const post = transformEntryToPost(entry, false);
        if (!seenIds.has(post.id)) {
          seenIds.add(post.id);
          // Guarantee slug uniqueness
          let uniqueSlug = post.slug;
          let counter = 1;
          while (seenSlugs.has(uniqueSlug)) {
            uniqueSlug = `${post.slug}-${counter}`;
            counter++;
          }
          post.slug = uniqueSlug;
          seenSlugs.add(uniqueSlug);
          allItems.push(post);
          newCount++;
        }
      }

      console.log(`Added ${newCount} new posts from batch. Total collected: ${allItems.length}`);
      saveProgress();

      startIndex += entries.length;

      // Gentle pause to respect rate limits
      await new Promise(r => setTimeout(r, 100));
    } catch (err) {
      console.error(`Error in batch at start-index ${startIndex}:`, err.message);
      retries++;
      if (retries > 3) {
        startIndex += batchSize;
        retries = 0;
      }
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  console.log(`\nPull complete! Total posts & pages collected: ${allItems.length} (out of ${totalPosts} reported by Blogger).`);
  saveProgress();
  console.log(`Successfully saved ${allItems.length} posts and pages to public/blogger_cache.json!`);
}

fetchAllPostsAndPages();
