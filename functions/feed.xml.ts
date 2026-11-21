import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import importedPostsRaw from '../src/data/importedPosts.json';
import { isRestrictedTopic } from '../src/lib/blogDeduplication';

const CANONICAL_BASE = 'https://www.tonygists.name.ng';

function escapeXml(unsafe: string): string {
  return String(unsafe || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const onRequestGet = async (): Promise<Response> => {
  const merged = new Map<string, any>();

  for (const post of EXPANDED_BLOG_POSTS) {
    if (post && post.slug && !post.isComplianceDocument) {
      merged.set(post.slug, post);
    }
  }

  for (const raw of Array.isArray(importedPostsRaw) ? (importedPostsRaw as any[]) : []) {
    if (
      raw &&
      raw.slug &&
      !raw.isComplianceDocument &&
      raw.category !== 'App Privacy Policies' &&
      !isRestrictedTopic(raw) &&
      !merged.has(raw.slug)
    ) {
      merged.set(raw.slug, raw);
    }
  }

  const posts = Array.from(merged.values())
    .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime())
    .slice(0, 50);

  const nowRfc = new Date().toUTCString();

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">\n`;
  xml += `<channel>\n`;
  xml += `  <title>TonyGists Media &amp; Tech Hub</title>\n`;
  xml += `  <link>${CANONICAL_BASE}/</link>\n`;
  xml += `  <description>Original guides and tutorials covering Nigerian technology, artificial intelligence, software development, cybersecurity, mobile applications, digital skills, and education technology.</description>\n`;
  xml += `  <language>en-us</language>\n`;
  xml += `  <pubDate>${nowRfc}</pubDate>\n`;
  xml += `  <lastBuildDate>${nowRfc}</lastBuildDate>\n`;
  xml += `  <atom:link href="${CANONICAL_BASE}/feed.xml" rel="self" type="application/rss+xml" />\n`;

  for (const p of posts) {
    const postUrl = `${CANONICAL_BASE}/blog/${p.slug}`;
    const pubDate = p.publishedAt ? new Date(p.publishedAt).toUTCString() : nowRfc;
    const summary = String(p.summary || p.content || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);

    xml += `  <item>\n`;
    xml += `    <title>${escapeXml(p.title || 'Editorial Article')}</title>\n`;
    xml += `    <link>${escapeXml(postUrl)}</link>\n`;
    xml += `    <guid isPermaLink="true">${escapeXml(postUrl)}</guid>\n`;
    xml += `    <pubDate>${pubDate}</pubDate>\n`;
    xml += `    <description>${escapeXml(summary)}</description>\n`;
    xml += `    <content:encoded><![CDATA[${p.content || summary}]]></content:encoded>\n`;
    xml += `    <author>tonygists@gmail.com (${escapeXml(p.authorName || 'Tony Odijie')})</author>\n`;
    xml += `    <category>${escapeXml(p.category || 'Technology and Innovation')}</category>\n`;
    xml += `  </item>\n`;
  }

  xml += `</channel>\n</rss>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  });
};
