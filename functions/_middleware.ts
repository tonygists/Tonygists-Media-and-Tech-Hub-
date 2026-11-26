/**
 * Cloudflare Pages Middleware
 * Intercepts requests across Cloudflare Pages.
 * Allows both tonygists.name.ng and www.tonygists.name.ng to be served directly
 * without forced redirect collisions, maintaining full SPA routing and API access.
 */

interface Env {
  [key: string]: any;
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
          return applyPublicCachePolicy(indexRes, '/index.html');
        }
      } catch (e) {}
    }
  }
  return applyPublicCachePolicy(response, path);
};
