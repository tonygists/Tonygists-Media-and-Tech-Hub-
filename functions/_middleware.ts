/**
 * Cloudflare Pages Middleware
 * Intercepts requests across Cloudflare Pages.
 * Allows both tonygists.name.ng and www.tonygists.name.ng to be served directly
 * without forced redirect collisions, maintaining full SPA routing and API access.
 */

import { EXPANDED_BLOG_POSTS } from '../src/data/blogArticles';
import {
  resolvePageSeoMetadata,
  injectSeoMetadataIntoHtml,
} from '../src/lib/seoMetadata';

interface Env {
  [key: string]: any;
}

async function queryD1DocSafe(db: any, collection: string, id: string): Promise<any | null> {
  if (!db || typeof db.prepare !== 'function') return null;
  try {
    const row = await db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind(collection, id).first();
    if (row && row.data) {
      return typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
    }
  } catch {}
  return null;
}

async function queryD1CollectionSafe(db: any, collection: string): Promise<any[]> {
  if (!db || typeof db.prepare !== 'function') return [];
  try {
    const res = await db.prepare('SELECT data FROM documents WHERE collection = ? LIMIT 1000').bind(collection).all();
    if (res && Array.isArray(res.results)) {
      return res.results
        .map((r: any) => {
          try {
            return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
  } catch {}
  return [];
}

export const onRequest = async (context: {
  request: Request;
  next: () => Promise<Response>;
  env: Env;
  params?: any;
  data?: any;
}): Promise<Response> => {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  // Permanent 301 Redirect for non-www domain to canonical www.tonygists.name.ng
  if (host === 'tonygists.name.ng') {
    const canonicalUrl = `https://www.tonygists.name.ng${url.pathname}${url.search}`;
    return Response.redirect(canonicalUrl, 301);
  }

  const path = url.pathname;
  const method = context.request.method.toUpperCase();

  // Intercept and reverse-proxy Firebase Auth endpoints on custom domain
  if (path.startsWith('/__/auth')) {
    try {
      const targetUrl = new URL(context.request.url);
      targetUrl.hostname = 'tonygists-media-and-tech-aa176.firebaseapp.com';
      targetUrl.protocol = 'https:';
      targetUrl.port = '';

      const proxyHeaders = new Headers(context.request.headers);
      proxyHeaders.set('Host', 'tonygists-media-and-tech-aa176.firebaseapp.com');
      proxyHeaders.set('X-Forwarded-Host', url.hostname);
      proxyHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', '') || 'https');

      const proxyResponse = await fetch(targetUrl.toString(), {
        method: context.request.method,
        headers: proxyHeaders,
        body: context.request.method !== 'GET' && context.request.method !== 'HEAD' ? context.request.body : undefined,
        redirect: 'manual'
      });

      const respHeaders = new Headers(proxyResponse.headers);
      respHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

      const loc = respHeaders.get('Location') || respHeaders.get('location');
      if (loc) {
        const rewritten = loc.replace('https://tonygists-media-and-tech-aa176.firebaseapp.com', url.origin);
        respHeaders.set('Location', rewritten);
      }

      return new Response(proxyResponse.body, {
        status: proxyResponse.status,
        statusText: proxyResponse.statusText,
        headers: respHeaders
      });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: 'Auth proxy error', details: e?.message || String(e) }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  const injectPagesSeoMetadata = async (res: Response, reqPath: string): Promise<Response> => {
    if (method !== 'GET' && method !== 'HEAD') return res;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html') || reqPath === '/' || reqPath === '/index.html';
    if (!isHtml || res.status !== 200) return res;

    try {
      const lowerPath = reqPath.toLowerCase();
      const queryPostId = (url.searchParams.get('postId') || '').trim();
      const isArticleRoute =
        ((lowerPath.startsWith('/blog/') && !lowerPath.startsWith('/blog/category/') && !lowerPath.startsWith('/blog/tag/')) ||
          lowerPath.startsWith('/post/') ||
          lowerPath.startsWith('/posts/') ||
          (Boolean(queryPostId) && (lowerPath === '/' || lowerPath === '/index.html')));
      const isAuthorRoute = lowerPath === '/author' || lowerPath.startsWith('/author/');
      const isServiceDetail = lowerPath.startsWith('/services/');
      const isProductDetail = lowerPath.startsWith('/products/');

      let siteSettings: any | null = null;
      let members: any[] = [];
      let services: any[] = [];
      let products: any[] = [];
      let posts: any[] = isArticleRoute ? [...EXPANDED_BLOG_POSTS] : [];

      const db = context.env?.DB;
      if (db && typeof db.prepare === 'function') {
        siteSettings = await queryD1DocSafe(db, 'site_settings', 'main');
        if (isAuthorRoute) members = await queryD1CollectionSafe(db, 'about_members');
        if (isServiceDetail) services = await queryD1CollectionSafe(db, 'services');
        if (isProductDetail) products = await queryD1CollectionSafe(db, 'products');
        if (isArticleRoute) {
          const d1Posts = await queryD1CollectionSafe(db, 'posts');
          if (d1Posts.length > 0) posts = [...d1Posts, ...posts];
        }
      }

      const rawHtml = await res.text();
      const seoMeta = resolvePageSeoMetadata({
        pathname: reqPath,
        search: url.search || '',
        siteSettings,
        posts,
        members,
        services,
        products,
      });
      const enrichedHtml = injectSeoMetadataIntoHtml(rawHtml, seoMeta);

      const headers = new Headers(res.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      headers.delete('content-length');
      headers.delete('etag');
      headers.delete('content-encoding');

      return new Response(method === 'HEAD' ? null : enrichedHtml, {
        status: 200,
        headers,
      });
    } catch {
      return res;
    }
  };

  const applyPublicCachePolicy = (res: Response, reqPath: string): Response => {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html') || reqPath === '/' || reqPath === '/index.html';
    const isServiceWorker = reqPath === '/sw.js';
    const isHashedAsset = reqPath.startsWith('/assets/') && /-[a-zA-Z0-9_-]{6,}\.[a-z0-9]+$/i.test(reqPath);

    if (!isHtml && !isServiceWorker && !isHashedAsset) {
      return res;
    }

    const headers = new Headers(res.headers);
    if (isHtml || isServiceWorker) {
      headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (isHashedAsset) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers
    });
  };

  const response = await context.next();
  if (response.status === 404) {
    const isAssetOrApi = path.startsWith('/api/') || 
                         path.startsWith('/assets/') || 
                         path.startsWith('/uploads/') ||
                         path.startsWith('/__/') ||
                         /\.(js|mjs|cjs|css|json|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|apk|pdf|xml|txt)$/i.test(path);
    if (!isAssetOrApi && context.env && context.env.ASSETS && typeof context.env.ASSETS.fetch === 'function') {
      try {
        const indexUrl = new URL('/index.html', context.request.url);
        const indexRes = await context.env.ASSETS.fetch(new Request(indexUrl.toString(), {
          method: 'GET',
          headers: context.request.headers
        }));
        if (indexRes && indexRes.status === 200) {
          return await injectPagesSeoMetadata(indexRes, path);
        }
      } catch (e) {}
    }
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.status === 200 && (contentType.includes('text/html') || path === '/' || path === '/index.html')) {
    return await injectPagesSeoMetadata(response, path);
  }
  return applyPublicCachePolicy(response, path);
};
