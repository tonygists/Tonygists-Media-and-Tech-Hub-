/**
 * Cloudflare Pages Function for /uploads/* and /uploads/** media delivery.
 * Serves uploaded newsletter images, blog assets, and certificates directly
 * from Cloudflare R2 (R2_BUCKET) instead of falling through to SPA index.html.
 */

interface PagesUploadEnv {
  R2_BUCKET?: {
    get: (key: string) => Promise<{
      body: ReadableStream | ArrayBuffer | Uint8Array | string;
      httpEtag?: string;
      writeHttpMetadata?: (headers: Headers) => void;
    } | null>;
  };
}

function inferUploadMimeType(key: string): string {
  const lower = String(key || '').toLowerCase().split('?')[0];
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  return 'application/octet-stream';
}

export async function onRequest(context: {
  request: Request;
  env: PagesUploadEnv;
}): Promise<Response> {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const url = new URL(request.url);
  const path = decodeURIComponent(url.pathname || '');
  const objectKey = path.startsWith('/') ? path.slice(1) : path;

  if (!objectKey || objectKey.includes('..')) {
    return new Response('Invalid upload key', { status: 400 });
  }

  if (!env.R2_BUCKET || typeof env.R2_BUCKET.get !== 'function') {
    return new Response('Storage bucket unavailable', { status: 503 });
  }

  let object = await env.R2_BUCKET.get(objectKey);
  if (!object && path.startsWith('/uploads/')) {
    const legacyName = path.replace(/^\/uploads\//, '');
    object = await env.R2_BUCKET.get(`certificates/${legacyName}`);
  }

  if (!object) {
    return new Response('Uploaded asset not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  const headers = new Headers();
  if (typeof object.writeHttpMetadata === 'function') {
    object.writeHttpMetadata(headers);
  }
  if (!headers.get('Content-Type')) {
    headers.set('Content-Type', inferUploadMimeType(objectKey));
  }
  if (!headers.get('Cache-Control')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  }
  if (object.httpEtag) {
    headers.set('ETag', object.httpEtag);
  }
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.set('X-Content-Type-Options', 'nosniff');

  if (method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }

  return new Response(object.body as any, { status: 200, headers });
}
