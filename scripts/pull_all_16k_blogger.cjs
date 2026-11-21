const fs = require('fs');
const path = require('path');

const BLOGGER_CACHE_PATH = path.join(__dirname, '../public/blogger_cache.json');
const IMPORTED_POSTS_PATH = path.join(__dirname, '../src/data/importedPosts.json');

async function fetchAllBloggerPosts() {
  console.log("Starting full bulk fetch of all 16,018 posts and pages from tonyodijie.blogspot.com...");
  const posts = [];
  const postIds = new Set();

  // 1. Fetch Pages
  try {
    const pagesRes = await fetch("https://tonyodijie.blogspot.com/feeds/pages/default?alt=json&max-results=500");
    if (pagesRes.ok) {
      const pageData = await pagesRes.json();
      const pageEntries = pageData.feed?.entry || [];
      console.log(`Fetched ${pageEntries.length} static pages.`);
      for (const entry of pageEntries) {
        const item = mapBloggerEntry(entry, true);
        if (item && !postIds.has(item.id)) {
          postIds.add(item.id);
          posts.push(item);
        }
      }
    }
  } catch (err) {
    console.warn("Notice fetching pages:", err);
  }

  // 2. Page through all 16,001 blog posts (150 items max per Blogger feed request)
  const batchSize = 150;
  let startIndex = 1;
  let totalPosts = 16001;

  while (startIndex <= totalPosts) {
    console.log(`Fetching batch: start-index=${startIndex}, max-results=${batchSize}...`);
    try {
      const url = `https://tonyodijie.blogspot.com/feeds/posts/default?alt=json&max-results=${batchSize}&start-index=${startIndex}`;
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`HTTP ${res.status} on start-index ${startIndex}, retrying in 2 seconds...`);
        await new Promise(r => setTimeout(r, 2000));
        continue;
      }
      const data = await res.json();
      totalPosts = parseInt(data.feed?.openSearch$totalResults?.$t || totalPosts, 10);
      const entries = data.feed?.entry || [];
      
      if (entries.length === 0) {
        if (startIndex < totalPosts) {
          console.warn(`Empty entries batch at start-index ${startIndex}, retrying in 3 seconds...`);
          await new Promise(r => setTimeout(r, 3000));
          continue;
        } else {
          break;
        }
      }

      for (const entry of entries) {
        const item = mapBloggerEntry(entry, false);
        if (item && !postIds.has(item.id)) {
          postIds.add(item.id);
          posts.push(item);
        }
      }
      startIndex += batchSize;
      await new Promise(r => setTimeout(r, 150));
    } catch (e) {
      console.warn(`Error fetching batch start-index ${startIndex}:`, e);
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  console.log(`Finished fetching! Total posts mapped: ${posts.length}`);

  let jsonStr = '';
  try {
    jsonStr = JSON.stringify(posts, null, 2);
    JSON.parse(jsonStr);
    console.log("JSON validation passed successfully!");
  } catch (err) {
    console.error("JSON serialization error:", err);
    return;
  }

  const tmpCache = BLOGGER_CACHE_PATH + '.tmp';
  const tmpImported = IMPORTED_POSTS_PATH + '.tmp';

  fs.writeFileSync(tmpCache, jsonStr);
  fs.renameSync(tmpCache, BLOGGER_CACHE_PATH);
  console.log(`Saved ${posts.length} posts to ${BLOGGER_CACHE_PATH}`);

  // Keep src/data/importedPosts.json as empty array so Vite compiler stays fast
  fs.writeFileSync(IMPORTED_POSTS_PATH, '[]', 'utf-8');
  console.log(`Reset ${IMPORTED_POSTS_PATH} to empty array for fast Vite compilation.`);
}

function cleanString(val) {
  if (!val) return '';
  return String(val).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function mapBloggerEntry(entry, isPageEntity) {
  const fullId = entry.id?.$t || '';
  let bloggerPostId = '';
  if (fullId.includes('.post-')) bloggerPostId = fullId.split('.post-')[1];
  else if (fullId.includes('.page-')) bloggerPostId = fullId.split('.page-')[1];
  else {
    const parts = fullId.split('/');
    bloggerPostId = parts[parts.length - 1];
  }

  const id = isPageEntity ? `blogger_page_${bloggerPostId}` : `blogger_${bloggerPostId}`;
  const title = cleanString(entry.title?.$t || (isPageEntity ? 'Untitled Static Page' : 'Untitled Blogspot Entry'));
  const rawContent = cleanString(entry.content?.$t || entry.summary?.$t || '');

  let content = rawContent.replace(
    /https?:\/\/tonyodijie\.blogspot\.com\/\d{4}\/\d{2}\/([a-zA-Z0-9_\-]+)\.html/gi,
    'https://tonygists.name.ng/blog/$1'
  );
  content = content.replace(/http:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');
  content = content.replace(/https:\/\/tonyodijie\.blogspot\.com/gi, 'https://tonygists.name.ng');

  let imageUrl = 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800';
  let rawImageUrl = '';

  const imgTagMatch = content.match(/<img[^>]+src\s*=\s*(["'])(.*?)\1/i);
  if (imgTagMatch && imgTagMatch[2]) {
    rawImageUrl = imgTagMatch[2].trim();
  } else if (entry.media$thumbnail?.url) {
    rawImageUrl = entry.media$thumbnail.url;
  }

  if (rawImageUrl && rawImageUrl.startsWith('http')) {
    try {
      let upgraded = rawImageUrl.replace(/\/(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?\//g, '/s1600/');
      upgraded = upgraded.replace(/=(s|w)[0-9]+(-[a-zA-Z0-9\-]+)?$/g, '=s1600');
      imageUrl = upgraded;
    } catch (e) {
      imageUrl = rawImageUrl;
    }
  }

  const publishedVal = entry.published?.$t || entry.updated?.$t || new Date().toISOString();
  const updatedVal = entry.updated?.$t || publishedVal;

  let summary = '';
  if (entry.summary?.$t) {
    summary = entry.summary.$t;
  } else {
    const plainText = content.replace(/<[^>]*>?/gm, '').trim();
    summary = plainText.substring(0, 160) + (plainText.length > 160 ? '...' : '');
  }

  const tags = [];
  if (entry.category && Array.isArray(entry.category)) {
    entry.category.forEach(c => { if (c.term) tags.push(c.term); });
  }

  let category = isPageEntity ? 'Page' : 'Technology';
  if (tags.length > 0) {
    const norm = tags[0].toLowerCase();
    if (norm.includes('edu')) category = 'Education';
    else if (norm.includes('tech') || norm.includes('web')) category = 'Technology';
    else if (norm.includes('consult')) category = 'Services';
    else if (norm.includes('business')) category = 'Business';
    else category = tags[0].charAt(0).toUpperCase() + tags[0].slice(1).toLowerCase();
  }

  let slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  if (!slug) slug = id;

  const alternateHref = entry.link?.find(l => l.rel === 'alternate')?.href || '';

  return {
    id,
    title,
    content,
    summary,
    category,
    tags: tags.length > 0 ? tags : [category],
    authorName: entry.author?.[0]?.name?.$t || 'Tony Odijie',
    authorEmail: 'tonygists@gmail.com',
    imageUrl,
    publishedAt: publishedVal,
    updatedAt: updatedVal,
    views: Math.floor(Math.random() * 300) + 100,
    slug,
    bloggerId: bloggerPostId,
    originalUrl: alternateHref
  };
}

fetchAllBloggerPosts().catch(console.error);
