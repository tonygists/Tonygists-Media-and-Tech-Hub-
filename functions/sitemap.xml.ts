import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import importedPostsRaw from '../src/data/importedPosts.json';
import { getCategorySlug, PRIORITY_EDITORIAL_CATEGORIES } from '../src/lib/blogAutomation';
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

  const posts = Array.from(merged.values()).sort(
    (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
  );

  const today = new Date().toISOString().split('T')[0];

  const staticRoutes: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: '', changefreq: 'daily', priority: '1.0' },
    { path: 'blog', changefreq: 'daily', priority: '0.95' },
    { path: 'author/tony-odijie', changefreq: 'monthly', priority: '0.75' },
    ...PRIORITY_EDITORIAL_CATEGORIES.map((cat) => ({
      path: `blog/category/${getCategorySlug(cat)}`,
      changefreq: 'weekly',
      priority: '0.85',
    })),
    { path: 'about', changefreq: 'monthly', priority: '0.8' },
    { path: 'contact', changefreq: 'monthly', priority: '0.8' },
    { path: 'privacy', changefreq: 'monthly', priority: '0.6' },
    { path: 'terms', changefreq: 'monthly', priority: '0.6' },
    { path: 'editorial-policy', changefreq: 'monthly', priority: '0.6' },
    { path: 'disclaimer', changefreq: 'monthly', priority: '0.6' },
    { path: 'copyright-policy', changefreq: 'monthly', priority: '0.6' },
    { path: 'corrections', changefreq: 'monthly', priority: '0.6' },
    { path: 'cookie-policy', changefreq: 'monthly', priority: '0.5' },
    { path: 'accessibility', changefreq: 'monthly', priority: '0.5' },
    { path: 'support', changefreq: 'monthly', priority: '0.6' },
    { path: 'smart-test-hub', changefreq: 'weekly', priority: '0.85' },
    { path: 'services', changefreq: 'weekly', priority: '0.8' },
    { path: 'products', changefreq: 'weekly', priority: '0.8' },
    { path: 'downloads', changefreq: 'weekly', priority: '0.75' },
    { path: 'portfolio', changefreq: 'monthly', priority: '0.7' },
    { path: 'tonygists-mail', changefreq: 'weekly', priority: '0.7' },
    { path: 'donations-payment', changefreq: 'monthly', priority: '0.6' },
    { path: 'copyright', changefreq: 'monthly', priority: '0.6' },
  ];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
  xml += `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

  for (const r of staticRoutes) {
    const loc = r.path ? `${CANONICAL_BASE}/${r.path}` : `${CANONICAL_BASE}/`;
    xml += `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>\n`;
  }

  for (const p of posts) {
    const loc = `${CANONICAL_BASE}/blog/${p.slug}`;
    let lastmod = today;
    if (p.publishedAt) {
      const parsed = new Date(p.publishedAt);
      if (!Number.isNaN(parsed.getTime())) {
        lastmod = parsed.toISOString().split('T')[0];
      }
    }
    xml += `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.85</priority>\n`;
    if (p.imageUrl && typeof p.imageUrl === 'string' && !p.imageUrl.startsWith('data:')) {
      const absImg = p.imageUrl.startsWith('http')
        ? p.imageUrl
        : `${CANONICAL_BASE}${p.imageUrl.startsWith('/') ? '' : '/'}${p.imageUrl}`;
      xml += `    <image:image>\n      <image:loc>${escapeXml(absImg)}</image:loc>\n      <image:title>${escapeXml(p.title || 'TonyGists Editorial Article')}</image:title>\n    </image:image>\n`;
    }
    xml += `  </url>\n`;
  }

  xml += `</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  });
};
