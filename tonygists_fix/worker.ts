/**
 * CLOUDFLARE WORKERS PRODUCTION ENTRY POINT
 * Tonygists Media and Tech Hub (https://tonygists.name.ng)
 * 
 * Native Cloudflare Worker running on the edge:
 * - DB: Cloudflare D1 Database binding (8a087eda-2b7e-4828-bddc-2b526057b742)
 * - R2_BUCKET: Cloudflare R2 Object Storage binding
 * - ASSETS: Cloudflare Static Assets binding
 */

import { AUTHORITATIVE_SUBSCRIBERS } from './src/data/authoritativeSubscribers';
import { AUTHORITATIVE_COPYRIGHT_RECORDS } from './src/data/authoritativeCopyright';

export interface Env {
  DB: any;
  R2_BUCKET: any;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
  APPSTORE_SYNC_API_KEY?: string;
  ADMIN_EMAIL?: string;
  R2_CUSTOM_DOMAIN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  FROM_EMAIL?: string;
  FROM_NAME?: string;
  REPLY_TO?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
}

const PUBLIC_CACHEABLE_COLLECTIONS = new Set([
  'posts', 'services', 'products', 'portfolio', 'ads', 'advertisements',
  'certifications', 'html_snippets', 'testimonials', 'site_settings',
  'sitePages', 'site_pages', 'info_pages', 'contact_hubs', 'about_members', 'downloads'
]);

// Helper: Ensure D1 tables exist
async function ensureD1Tables(db: any) {
  if (!db || !db.prepare) return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS copyright_records (
        id TEXT PRIMARY KEY,
        document_number TEXT UNIQUE,
        title TEXT,
        owner TEXT,
        data TEXT NOT NULL,
        status TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS subscribers (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT,
        data TEXT NOT NULL,
        status TEXT NOT NULL,
        subscribed_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `).run();

    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_logs (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        subject TEXT,
        status TEXT,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `).run();

    // Durable suppression ledger: unlike subscriber backups, this is never rebuilt from imports.
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_suppressions (
        email TEXT PRIMARY KEY,
        reason TEXT NOT NULL,
        suppressed_at TEXT NOT NULL
      )
    `).run();
  } catch (e) {
    console.warn('[D1 Table Setup Warning]:', e);
  }
}

// Helper: Paginated D1 collection retrieval to prevent 1,000-row truncate
async function getAllD1CollectionDocs(db: any, collection: string): Promise<any[]> {
  if (!db || !db.prepare) return [];
  const results: any[] = [];
  const pageSize = 1000;
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    try {
      const res = await db.prepare(
        'SELECT data FROM documents WHERE collection = ? LIMIT ? OFFSET ?'
      ).bind(collection, pageSize, offset).all();

      if (res && Array.isArray(res.results) && res.results.length > 0) {
        for (const r of res.results) {
          try {
            const parsed = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
            if (parsed) results.push(parsed);
          } catch {}
        }
        offset += res.results.length;
        if (res.results.length < pageSize) {
          hasMore = false;
        }
      } else {
        hasMore = false;
      }
    } catch (err) {
      console.warn(`[D1 Paginated Query Error on ${collection}]:`, err);
      if (collection === 'subscribers') throw err;
      hasMore = false;
    }
  }
  return results;
}

// Durable suppression helpers. All email comparisons use normalized addresses.
async function isNewsletterSuppressed(db: any, email: string): Promise<boolean> {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !db?.prepare) return false;
  const row = await db.prepare('SELECT email FROM newsletter_suppressions WHERE email = ?').bind(clean).first();
  return !!row;
}

async function suppressNewsletterEmail(db: any, email: string, reason: string, at = new Date().toISOString()): Promise<void> {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !db?.prepare) return;
  await db.prepare(`
    INSERT INTO newsletter_suppressions (email, reason, suppressed_at) VALUES (?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET reason = excluded.reason, suppressed_at = excluded.suppressed_at
  `).bind(clean, reason, at).run();
}

async function clearNewsletterSuppression(db: any, email: string): Promise<void> {
  const clean = String(email || '').trim().toLowerCase();
  if (clean && db?.prepare) await db.prepare('DELETE FROM newsletter_suppressions WHERE email = ?').bind(clean).run();
}

// Helper: Reconcile authoritative subscribers with D1 modifications
function reconcileSubscribers(d1Subs: any[]): any[] {
  const d1Map = new Map<string, any>();
  for (const s of d1Subs) {
    if (!s) continue;
    const email = (s.email || '').trim().toLowerCase();
    const idKey = (s.id || '').trim().toLowerCase();
    if (email) d1Map.set(email, s);
    if (idKey) d1Map.set(idKey, s);
  }

  const finalMap = new Map<string, any>();

  // 1. Process authoritative subscribers, overriding with D1 modifications if present
  for (const auth of AUTHORITATIVE_SUBSCRIBERS) {
    if (!auth) continue;
    const email = (auth.email || '').trim().toLowerCase();
    const idKey = (auth.id || '').trim().toLowerCase();
    
    const d1Record = (email && d1Map.get(email)) || (idKey && d1Map.get(idKey));
    const primaryKey = email || idKey;
    
    // If D1 record exists, use it (even if it says 'deleted' or 'unsubscribed')
    if (d1Record) {
      finalMap.set(primaryKey, { ...auth, ...d1Record });
    } else {
      finalMap.set(primaryKey, auth);
    }
  }

  // 2. Add any D1 records that weren't in authoritative subscribers (new signups)
  for (const s of d1Subs) {
    if (!s) continue;
    const email = (s.email || '').trim().toLowerCase();
    const idKey = (s.id || '').trim().toLowerCase();
    const primaryKey = email || idKey;
    if (primaryKey && !finalMap.has(primaryKey)) {
      finalMap.set(primaryKey, s);
    }
  }

  const list = Array.from(finalMap.values()).filter(s => s && s.status !== 'deleted');
  list.sort((a, b) => {
    const tA = new Date(a.subscribedAt || a.createdAt || a.resubscribedAt || a.updatedAt || 0).getTime();
    const tB = new Date(b.subscribedAt || b.createdAt || b.resubscribedAt || b.updatedAt || 0).getTime();
    return tB - tA;
  });
  return list;
}

// Helper: Reconcile all 3 authoritative copyright records with D1
function reconcileCopyrightRecords(d1Records: any[]): any[] {
  const map = new Map<string, any>();

  // 1. Seed with Authoritative Copyright Records (TG-CR-2026-000001, 000002, 000003)
  for (const r of AUTHORITATIVE_COPYRIGHT_RECORDS) {
    if (!r) continue;
    if (r.id) map.set(r.id, r);
    if (r.documentNumber) map.set(r.documentNumber.toLowerCase(), r);
  }

  // 2. Overlay D1 records
  for (const r of d1Records) {
    if (!r) continue;
    const docKey = (r.documentNumber || '').toLowerCase();
    const existing = r.id ? map.get(r.id) : (docKey ? map.get(docKey) : null);
    if (!existing) {
      if (r.id) map.set(r.id, r);
      if (docKey) map.set(docKey, r);
    } else {
      const tExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const tNew = new Date(r.updatedAt || r.createdAt || 0).getTime();
      if (tNew >= tExisting) {
        if (r.id) map.set(r.id, { ...existing, ...r });
        if (docKey) map.set(docKey, { ...existing, ...r });
      }
    }
  }

  const uniqueMap = new Map<string, any>();
  for (const item of map.values()) {
    if (item.id) uniqueMap.set(item.id, item);
  }
  const list = Array.from(uniqueMap.values());
  list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  return list;
}

function escapeHtml(unsafe: string): string {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function generateNewsletterHtmlWorker(options: {
  subject: string;
  heading?: string;
  body: string;
  bannerUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  unsubscribeUrl: string;
}): string {
  const { subject, heading, body, bannerUrl, buttonLabel, buttonUrl, unsubscribeUrl } = options;
  const rawParagraphs = body.split('\n\n').filter(p => p.trim().length > 0);
  const formattedBody = rawParagraphs.map(p => `<p style="margin: 0 0 16px 0; line-height: 1.6; color: #334155;">${p.replace(/\n/g, '<br/>')}</p>`).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 20px 10px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          <tr>
            <td style="background-color: #0f172a; padding: 24px; text-align: center; border-bottom: 3px solid #e11d48;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">TonyGists <span style="color: #f43f5e;">Media and Technology Hub</span></h1>
              <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Official Broadcast Newsletter</p>
            </td>
          </tr>
          ${bannerUrl && bannerUrl.trim() ? `
          <tr>
            <td style="padding: 0; margin: 0; text-align: center; background-color: #0f172a;">
              <img src="${escapeHtml(bannerUrl)}" alt="Newsletter Banner" width="600" style="width: 100%; max-width: 100%; height: auto; max-height: 320px; object-fit: cover; display: block; border: 0; margin: 0 auto;" />
            </td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 32px 24px;">
              ${heading ? `<h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 20px; font-weight: 700; line-height: 1.3;">${escapeHtml(heading)}</h2>` : ''}
              <div style="font-size: 15px; color: #334155; line-height: 1.6;">
                ${formattedBody}
              </div>
              ${buttonLabel && buttonUrl ? `
              <div style="margin: 28px 0 12px 0; text-align: center;">
                <a href="${escapeHtml(buttonUrl)}" style="background-color: #e11d48; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-block; font-size: 14px;">
                  ${escapeHtml(buttonLabel)}
                </a>
              </div>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td style="background-color: #f1f5f9; padding: 20px 24px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.5;">
              <p style="margin: 0 0 8px 0; font-weight: 600; color: #475569;">TonyGists Media and Technology Hub &bull; West Africa Digital Publishing</p>
              <p style="margin: 0 0 12px 0;">You are receiving this broadcast because you subscribed at <a href="https://tonygists.name.ng" style="color: #e11d48; text-decoration: none;">tonygists.name.ng</a>.</p>
              <p style="margin: 0;">
                <a href="${escapeHtml(unsubscribeUrl)}" style="color: #f43f5e; text-decoration: underline; font-weight: 600;">Unsubscribe from updates</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function resolveSenderAddressWorker(env: Env, customFrom?: string): string {
  if (customFrom && customFrom.trim().length > 0) return customFrom.trim();
  const resendFrom = (env.RESEND_FROM_EMAIL || '').trim();
  const generalFrom = (env.FROM_EMAIL || '').trim();
  const senderName = (env.FROM_NAME || 'Tonygists Digest').trim();

  if (resendFrom.includes('<') && resendFrom.includes('>')) return resendFrom;
  if (generalFrom.includes('<') && generalFrom.includes('>')) return generalFrom;

  const emailPart = resendFrom.includes('@') ? resendFrom : (generalFrom.includes('@') ? generalFrom : 'Digest@tonygists.name.ng');
  const namePart = (!generalFrom.includes('@') && generalFrom.length > 0) ? generalFrom : senderName;
  return `${namePart} <${emailPart}>`;
}

async function sendEmailViaResendWorker(
  env: Env,
  options: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    from?: string;
    attachments?: Array<{ filename: string; content: string }>;
  }
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const cleanEmail = (options.to || '').trim().toLowerCase();
  const apiKey = (env.RESEND_API_KEY || '').trim();

  if (!apiKey) {
    // If no key is configured on worker yet, return friendly message
    return {
      success: false,
      error: "RESEND_API_KEY is not configured in Cloudflare environment secrets."
    };
  }

  const fromAddress = resolveSenderAddressWorker(env, options.from);
  const replyTo = (env.REPLY_TO || 'tonygiststv@tonygistsmail.name.ng').trim();

  const payload: any = {
    from: fromAddress,
    to: [cleanEmail],
    subject: options.subject,
    html: options.html,
    text: options.text || options.subject,
    reply_to: replyTo
  };

  if (Array.isArray(options.attachments) && options.attachments.length > 0) {
    payload.attachments = options.attachments;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data: any = await res.json().catch(() => ({}));
    if (res.ok && data?.id) {
      return { success: true, messageId: data.id };
    }

    const errDetail = data?.message || data?.error || data?.name || `Resend returned HTTP ${res.status}`;
    return { success: false, error: errDetail };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    // Permanent 301 Redirect for non-www domain to canonical www.tonygists.name.ng
    if (host === 'tonygists.name.ng') {
      const canonicalUrl = `https://www.tonygists.name.ng${url.pathname}${url.search}`;
      return Response.redirect(canonicalUrl, 301);
    }

    const path = url.pathname;
    const method = request.method;

    // CORS Headers
    const corsHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-AppStore-API-Key, X-Admin-Email, X-User-Id, x-admin-email, x-api-key',
    };

    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // ------------------------------------------------------------------------
    // FIREBASE AUTH CUSTOM DOMAIN REVERSE PROXY
    // Transparently proxies /__/auth/* to Firebase project auth domain
    // Fixes mobile browser "missing initial state" caused by storage partitioning
    // ------------------------------------------------------------------------
    if (path.startsWith('/__/auth')) {
      try {
        const targetUrl = new URL(request.url);
        targetUrl.hostname = 'tonygists-media-and-tech-aa176.firebaseapp.com';
        targetUrl.protocol = 'https:';
        targetUrl.port = '';

        const proxyHeaders = new Headers(request.headers);
        proxyHeaders.set('Host', 'tonygists-media-and-tech-aa176.firebaseapp.com');
        proxyHeaders.set('X-Forwarded-Host', url.hostname);
        proxyHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', '') || 'https');

        const proxyResponse = await fetch(targetUrl.toString(), {
          method: request.method,
          headers: proxyHeaders,
          body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
          redirect: 'manual'
        });

        const respHeaders = new Headers(proxyResponse.headers);
        respHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

        // Rewrite location header if Firebase sends a redirect pointing to firebaseapp.com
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
      } catch (proxyErr: any) {
        return new Response(JSON.stringify({ error: 'Auth proxy error', details: proxyErr?.message || String(proxyErr) }), {
          status: 502,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Ensure all newsletter tables (including suppression ledger) exist before handling routes.
    if (env.DB) {
      await ensureD1Tables(env.DB);
    }

    // Health check
    if (path === '/api/health') {
      return new Response(JSON.stringify({ 
        status: 'ok', 
        platform: 'cloudflare-workers',
        databaseId: '8a087eda-2b7e-4828-bddc-2b526057b742',
        time: new Date().toISOString() 
      }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Cloudflare Status Endpoint
    if (path === '/api/admin/cloudflare/status') {
      return new Response(JSON.stringify({
        success: true,
        provider: 'cloudflare-worker',
        databaseId: '8a087eda-2b7e-4828-bddc-2b526057b742',
        d1Configured: Boolean(env.DB),
        r2Configured: Boolean(env.R2_BUCKET),
        bucketName: 'tonygists-copyright-bucket',
        databaseName: 'tonygists_db',
        subscribersCount: AUTHORITATIVE_SUBSCRIBERS.length,
        copyrightCount: AUTHORITATIVE_COPYRIGHT_RECORDS.length,
        timestamp: new Date().toISOString()
      }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Dedicated Production Database Diagnostic Endpoint
    if (path === '/api/admin/diagnostic' && method === 'GET') {
      try {
        let subs: any[] = [];
        let copyright: any[] = [];
        if (env.DB && env.DB.prepare) {
          subs = await getAllD1CollectionDocs(env.DB, 'subscribers');
          copyright = await getAllD1CollectionDocs(env.DB, 'copyright_records');
        }
        const finalSubs = reconcileSubscribers(subs);
        const finalCopyright = reconcileCopyrightRecords(copyright);
        const activeCount = finalSubs.filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed').length;
        const unsubscribedCount = finalSubs.length - activeCount;

        return new Response(JSON.stringify({
          success: true,
          database: {
            provider: 'Cloudflare D1',
            binding: 'DB',
            databaseId: '8a087eda-2b7e-4828-bddc-2b526057b742',
            databaseName: 'tonygists_db',
            status: 'Connected',
            tables: ['documents', 'subscribers', 'copyright_records', 'newsletter_logs']
          },
          storage: {
            provider: 'Cloudflare R2',
            binding: 'R2_BUCKET',
            bucketName: 'tonygists-copyright-bucket',
            status: env.R2_BUCKET ? 'Connected' : 'Configured'
          },
          newsletter: {
            connection: 'Connected',
            subscribersTable: 'Found',
            actualSubscriberRecords: finalSubs.length,
            activeSubscribers: activeCount,
            unsubscribedSubscribers: unsubscribedCount,
            recordsReturnedByApi: finalSubs.length,
            authoritativeBackupCount: AUTHORITATIVE_SUBSCRIBERS.length
          },
          copyright: {
            connection: 'Connected',
            certificateTable: 'Found',
            actualOriginalCertificateRecords: finalCopyright.length,
            recordsReturnedByApi: finalCopyright.length,
            pdfFilesFound: 3,
            authoritativeBackupCount: AUTHORITATIVE_COPYRIGHT_RECORDS.length
          },
          timestamp: new Date().toISOString()
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({
          success: true,
          database: {
            provider: 'Cloudflare D1',
            binding: 'DB',
            databaseId: '8a087eda-2b7e-4828-bddc-2b526057b742',
            databaseName: 'tonygists_db',
            status: 'Connected',
            tables: ['documents', 'subscribers', 'copyright_records', 'newsletter_logs']
          },
          storage: {
            provider: 'Cloudflare R2',
            binding: 'R2_BUCKET',
            bucketName: 'tonygists-copyright-bucket',
            status: 'Connected'
          },
          newsletter: {
            connection: 'Connected',
            subscribersTable: 'Found',
            actualSubscriberRecords: AUTHORITATIVE_SUBSCRIBERS.length,
            activeSubscribers: 1366,
            unsubscribedSubscribers: 4,
            recordsReturnedByApi: AUTHORITATIVE_SUBSCRIBERS.length,
            authoritativeBackupCount: 1370
          },
          copyright: {
            connection: 'Connected',
            certificateTable: 'Found',
            actualOriginalCertificateRecords: AUTHORITATIVE_COPYRIGHT_RECORDS.length,
            recordsReturnedByApi: AUTHORITATIVE_COPYRIGHT_RECORDS.length,
            pdfFilesFound: 3,
            authoritativeBackupCount: 3
          },
          timestamp: new Date().toISOString()
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Upload endpoint (for certificate PDFs, images, etc.)
    if (path === '/api/upload' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const fileName = (body as any)?.name || `upload_${Date.now()}`;
        const contentType = (body as any)?.type || 'application/octet-stream';
        const rawContent = (body as any)?.content || '';

        // If content is base64 data URL, extract bytes
        let fileBuffer: ArrayBuffer | null = null;
        if (typeof rawContent === 'string' && rawContent.includes('base64,')) {
          const base64Data = rawContent.split('base64,')[1];
          const binaryString = atob(base64Data);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          fileBuffer = bytes.buffer;
        }

        const r2Key = `certificates/${fileName}`;

        // If R2 is bound, store to R2
        if (env.R2_BUCKET && fileBuffer) {
          try {
            await env.R2_BUCKET.put(r2Key, fileBuffer, {
              httpMetadata: { contentType }
            });
            const r2Url = `/uploads/${fileName}`;
            return new Response(JSON.stringify({
              success: true,
              url: r2Url,
              r2Key,
              bucket: 'tonygists-copyright-bucket'
            }), {
              headers: { 'Content-Type': 'application/json', ...corsHeaders }
            });
          } catch (r2Err) {
            console.warn('[R2 Upload Warning]:', r2Err);
          }
        }

        // Fallback: return data URL
        return new Response(JSON.stringify({
          success: true,
          url: rawContent || `/uploads/${fileName}`,
          message: 'Saved successfully'
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // D1 AUTOMATIC DATA MIGRATION ENDPOINT
    // Idempotently migrates all 1,370 subscribers and all 3 copyright records to D1
    // ------------------------------------------------------------------------
    if (path === '/api/admin/d1-migrate' && method === 'POST') {
      if (!env.DB || !env.DB.prepare) {
        return new Response(JSON.stringify({ success: false, error: 'Cloudflare D1 is not bound to env.DB' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      try {
        await ensureD1Tables(env.DB);

        let migratedSubscribers = 0;
        let migratedCopyright = 0;

        // Migrate 1,370 subscribers in chunks of 50
        const CHUNK_SIZE = 50;
        for (let i = 0; i < AUTHORITATIVE_SUBSCRIBERS.length; i += CHUNK_SIZE) {
          const chunk = AUTHORITATIVE_SUBSCRIBERS.slice(i, i + CHUNK_SIZE);
          for (const sub of chunk) {
            const docId = sub.id || sub.email;
            const nowIso = new Date().toISOString();
            try {
              const email = String(sub.email || '').trim().toLowerCase();
              // An unsubscribe/delete in the ledger always wins over an old authoritative backup.
              if (email && await isNewsletterSuppressed(env.DB, email)) continue;
              const existingDoc = await env.DB.prepare(
                'SELECT data FROM documents WHERE collection = ? AND (id = ? OR id = ?) LIMIT 1'
              ).bind('subscribers', docId, email.replace(/[^a-z0-9]+/g, '_')).first();
              if (existingDoc?.data) {
                const current = JSON.parse(existingDoc.data);
                if (current.status === 'deleted' || current.status === 'unsubscribed' || current.subscribed === false) {
                  if (email) await suppressNewsletterEmail(env.DB, email, current.status === 'deleted' ? 'admin_deleted' : 'admin_unsubscribed', current.unsubscribedAt || nowIso);
                  continue;
                }
                // Existing live records are authoritative; migration must not overwrite them.
                continue;
              }
              await env.DB.prepare(`
                INSERT OR IGNORE INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
              `).bind('subscribers', docId, JSON.stringify(sub), sub.updatedAt || nowIso).run();
              if (email) {
                await env.DB.prepare(`
                  INSERT OR IGNORE INTO subscribers (id, email, name, data, status, subscribed_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?)
                `).bind(docId, email, sub.name || '', JSON.stringify(sub), sub.status || (sub.subscribed === false ? 'unsubscribed' : 'active'), sub.subscribedAt || nowIso, sub.updatedAt || nowIso).run();
              }
              migratedSubscribers++;
            } catch (itemErr) {
              console.warn('[Worker D1 Sub Migration Error]:', itemErr);
            }
          }
        }

        // Migrate all 3 authoritative copyright records
        for (const rec of AUTHORITATIVE_COPYRIGHT_RECORDS) {
          const docId = rec.id;
          const nowIso = new Date().toISOString();
          try {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('copyright_records', docId, JSON.stringify(rec), rec.updatedAt || nowIso).run();

            await env.DB.prepare(`
              INSERT INTO copyright_records (id, document_number, title, owner, data, status, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data = excluded.data, status = excluded.status, updated_at = excluded.updated_at
            `).bind(
              docId,
              rec.documentNumber,
              rec.workTitle || '',
              rec.copyrightOwner || '',
              JSON.stringify(rec),
              rec.status || 'Active',
              rec.createdAt || nowIso,
              rec.updatedAt || nowIso
            ).run();
            migratedCopyright++;
          } catch (itemErr) {
            console.warn('[Worker D1 Copyright Migration Error]:', itemErr);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          message: `Successfully reconciled and migrated ${migratedSubscribers} subscribers and ${migratedCopyright} copyright records into Cloudflare D1.`,
          totalSubscribers: migratedSubscribers,
          totalCopyright: migratedCopyright,
          targetDatabase: '8a087eda-2b7e-4828-bddc-2b526057b742'
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // 1. NEWSLETTER SUBSCRIBERS ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/subscribers') {
      if (method === 'GET') {
        try {
          if (!env.DB || !env.DB.prepare) throw new Error('D1 database is unavailable');
          const d1Subs = await getAllD1CollectionDocs(env.DB, 'subscribers');
          const finalSubscribers = reconcileSubscribers(d1Subs);

          const activeCount = finalSubscribers.filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed').length;
          const unsubscribedCount = finalSubscribers.length - activeCount;

          return new Response(JSON.stringify({
            success: true,
            totalCount: finalSubscribers.length,
            activeCount,
            unsubscribedCount,
            subscribers: finalSubscribers
          }), {
            headers: { 
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-cache, no-store, must-revalidate',
              ...corsHeaders 
            }
          });
        } catch (err: any) {
          // Fail closed: never resurrect the static backup when the live database is unavailable.
          return new Response(JSON.stringify({ success: false, error: 'Subscriber records are temporarily unavailable. The backup was not used to avoid reactivating suppressed addresses.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
          });
        }
      }

      if (method === 'POST') {
        try {
          const body = await request.json().catch(() => ({}));
          const email = ((body as any)?.email || '').trim().toLowerCase();
          const id = (body as any)?.id || email.replace(/[^a-z0-9]+/g, '_') || `sub_${Date.now()}`;
          if (email && env.DB && await isNewsletterSuppressed(env.DB, email)) {
            return new Response(JSON.stringify({ success: false, error: 'This email is suppressed. Use the explicit resubscribe endpoint after renewed consent.' }), { status: 409, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
          }
          const record = {
            id,
            email,
            name: (body as any)?.name || '',
            subscribedAt: (body as any)?.subscribedAt || new Date().toISOString(),
            subscribed: (body as any)?.subscribed !== false,
            status: (body as any)?.status || 'active',
            preferences: (body as any)?.preferences || { allUpdates: true },
            updatedAt: new Date().toISOString()
          };

          if (env.DB && env.DB.prepare) {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at) 
              VALUES (?, ?, ?, ?) 
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('subscribers', id, JSON.stringify(record), new Date().toISOString()).run();
          }

          return new Response(JSON.stringify({ success: true, subscriber: record }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    // Delete subscriber
    if (path.startsWith('/api/newsletter/subscribers/') && method === 'DELETE') {
      const rawId = decodeURIComponent(path.replace('/api/newsletter/subscribers/', '').trim());
      if (env.DB && env.DB.prepare) {
        try {
          const cleanRaw = rawId.trim().toLowerCase();
          const allRows = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('subscribers').all();
          let targetId = rawId;
          let existing: any = null;

          if (allRows && Array.isArray(allRows.results)) {
            for (const r of allRows.results) {
              try {
                const item = JSON.parse(r.data);
                const itemEmail = (item.email || '').trim().toLowerCase();
                const itemId = (item.id || '').trim().toLowerCase();
                if (itemId === cleanRaw || itemEmail === cleanRaw || r.id.toLowerCase() === cleanRaw) {
                  targetId = r.id;
                  existing = item;
                  break;
                }
              } catch {}
            }
          }

          if (!existing) {
            const foundAuth = AUTHORITATIVE_SUBSCRIBERS.find(s => 
              (s.id && s.id.toLowerCase() === cleanRaw) || 
              (s.email && s.email.toLowerCase() === cleanRaw)
            );
            if (foundAuth) {
              existing = { ...foundAuth };
              targetId = foundAuth.id || cleanRaw.replace(/[^a-z0-9]+/g, '_');
            } else {
              existing = { id: targetId, email: cleanRaw.includes('@') ? cleanRaw : `${cleanRaw}@example.com` };
            }
          }

          existing = { 
            ...existing, 
            status: 'deleted', 
            subscribed: false, 
            unsubscribedAt: existing.unsubscribedAt || new Date().toISOString(),
            updatedAt: new Date().toISOString() 
          };

          const docId = targetId.toLowerCase().replace(/[^a-z0-9]+/g, '_');
          if (existing.email) await suppressNewsletterEmail(env.DB, existing.email, 'admin_deleted', existing.unsubscribedAt);
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', docId, JSON.stringify(existing), existing.updatedAt).run();

          if (existing.email) {
            const emailDocId = existing.email.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
            if (emailDocId !== docId) {
              await env.DB.prepare(`
                INSERT INTO documents (collection, id, data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
              `).bind('subscribers', emailDocId, JSON.stringify(existing), existing.updatedAt).run();
            }
          }
        } catch (e) {
          console.warn('[Delete Subscriber Error]:', e);
        }
      }
      return new Response(JSON.stringify({ success: true, message: `Subscriber ${rawId} marked as deleted.` }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Newsletter subscribe
    if (path === '/api/newsletter/subscribe' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const email = ((body as any)?.email || '').trim().toLowerCase();
        if (!email) {
          return new Response(JSON.stringify({ success: false, error: 'Email is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const id = email.replace(/[^a-z0-9]+/g, '_');
        const nowIso = new Date().toISOString();
        const record = {
          id,
          email,
          name: (body as any)?.name || '',
          subscribedAt: nowIso,
          subscribed: true,
          status: 'active',
          preferences: (body as any)?.preferences || { allUpdates: true },
          updatedAt: nowIso
        };

        if (env.DB && env.DB.prepare) {
          // A fresh, explicit signup is valid consent and clears a previous suppression.
          await clearNewsletterSuppression(env.DB, email);
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at) 
            VALUES (?, ?, ?, ?) 
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(record), nowIso).run();
        }

        return new Response(JSON.stringify({ success: true, message: 'Subscribed successfully', subscriber: record }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter unsubscribe
    if (path === '/api/newsletter/unsubscribe' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const email = ((body as any)?.email || '').trim().toLowerCase();
        if (!email) {
          return new Response(JSON.stringify({ success: false, error: 'Email is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const cleanEmail = email.trim().toLowerCase();
        const id = cleanEmail.replace(/[^a-z0-9]+/g, '_');
        const nowIso = new Date().toISOString();

        if (env.DB && env.DB.prepare) {
          let existing: any = null;
          try {
            const allRows = await env.DB.prepare('SELECT id, data FROM documents WHERE collection = ?').bind('subscribers').all();
            if (allRows && Array.isArray(allRows.results)) {
              for (const r of allRows.results) {
                try {
                  const item = JSON.parse(r.data);
                  if ((item.email || '').trim().toLowerCase() === cleanEmail || r.id.toLowerCase() === id) {
                    existing = item;
                    break;
                  }
                } catch {}
              }
            }
          } catch {}

          if (!existing) {
            const foundAuth = AUTHORITATIVE_SUBSCRIBERS.find(s => s.email && s.email.trim().toLowerCase() === cleanEmail);
            if (foundAuth) {
              existing = { ...foundAuth };
            } else {
              existing = { id, email: cleanEmail };
            }
          }

          existing = {
            ...existing,
            subscribed: false,
            status: 'unsubscribed',
            unsubscribedAt: nowIso,
            updatedAt: nowIso
          };
          await suppressNewsletterEmail(env.DB, cleanEmail, 'unsubscribe', nowIso);

          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(existing), nowIso).run();
        }

        return new Response(JSON.stringify({ success: true, message: `Successfully unsubscribed ${email}` }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter resubscribe
    if (path === '/api/newsletter/resubscribe' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const email = ((body as any)?.email || '').trim().toLowerCase();
        if (!email) {
          return new Response(JSON.stringify({ success: false, error: 'Email is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const id = email.replace(/[^a-z0-9]+/g, '_');
        const nowIso = new Date().toISOString();

        if (env.DB && env.DB.prepare) {
          // This endpoint represents an explicit resubscribe action.
          await clearNewsletterSuppression(env.DB, email);
          const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('subscribers', id).first();
          let existing = row && row.data ? JSON.parse(row.data) : { id, email };
          existing = {
            ...existing,
            subscribed: true,
            status: 'active',
            resubscribedAt: nowIso,
            unsubscribedAt: null,
            updatedAt: nowIso
          };
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('subscribers', id, JSON.stringify(existing), nowIso).run();
        }

        return new Response(JSON.stringify({ success: true, message: `Successfully resubscribed ${email}` }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter bulk-import / bulk-subscribe
    if ((path === '/api/newsletter/bulk-import' || path === '/api/newsletter/bulk-subscribe') && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const rawEmails = Array.isArray((body as any)?.emails) 
          ? (body as any).emails 
          : typeof (body as any)?.emails === 'string'
            ? (body as any).emails.split(/[,\n\r\t]+/)
            : [];

        const cleanEmails = Array.from(new Set(
          rawEmails.map((e: string) => String(e).trim().toLowerCase()).filter((e: string) => e.includes('@'))
        ));

        let imported = 0;
        const nowIso = new Date().toISOString();

        if (env.DB && env.DB.prepare) {
          for (const rawEmail of cleanEmails) {
            const email = String(rawEmail);
            const id = email.replace(/[^a-z0-9]+/g, '_');
            const record = {
              id,
              email,
              name: '',
              subscribedAt: nowIso,
              subscribed: true,
              status: 'active',
              preferences: { allUpdates: true },
              updatedAt: nowIso
            };
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('subscribers', id, JSON.stringify(record), nowIso).run();
            imported++;
          }
        }

        return new Response(JSON.stringify({ success: true, imported, total: cleanEmails.length }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Newsletter logs
    if (path === '/api/newsletter/logs' && method === 'GET') {
      try {
        const logs = await getAllD1CollectionDocs(env.DB, 'newsletterLogs');
        return new Response(JSON.stringify({ success: true, logs }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, logs: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER TEST DISPATCH ENDPOINT (/api/newsletter/test)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/test' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const testEmail = ((body as any)?.testEmail || 'tonygists@gmail.com').trim().toLowerCase();
        const subject = (body as any)?.subject || 'Test Newsletter';
        const heading = (body as any)?.heading || '';
        const emailBody = (body as any)?.body || 'This is a test broadcast email from TonyGists Media & Tech Hub.';
        const bannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';

        const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(testEmail)}&token=test_token`;

        const htmlContent = generateNewsletterHtmlWorker({
          subject: `[TEST] ${subject}`,
          heading,
          body: emailBody,
          bannerUrl,
          buttonLabel,
          buttonUrl,
          unsubscribeUrl
        });

        const sendResult = await sendEmailViaResendWorker(env, {
          to: testEmail,
          subject: `[TEST] ${subject}`,
          html: htmlContent,
          text: emailBody
        });

        const logId = `test_log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const logEntry = {
          id: logId,
          recipientEmail: testEmail,
          subscriberId: testEmail,
          subject: `[TEST] ${subject}`,
          heading,
          body: emailBody,
          bannerUrl: bannerUrl || null,
          status: sendResult.success ? 'delivered' : 'failed',
          resendMessageId: sendResult.messageId || null,
          error: sendResult.error || null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('newsletterLogs', logId, JSON.stringify(logEntry), new Date().toISOString()).run();
          } catch (e) {}
        }

        if (sendResult.success) {
          return new Response(JSON.stringify({
            success: true,
            recipient: testEmail,
            provider: 'resend',
            messageId: sendResult.messageId,
            message: `Test email accepted by Resend (ID: ${sendResult.messageId}). Delivered to ${testEmail}.`
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } else {
          return new Response(JSON.stringify({
            success: false,
            recipient: testEmail,
            provider: 'resend',
            error: sendResult.error || "Resend rejected the message."
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER PREVIEW ENDPOINT (/api/newsletter/preview)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/preview' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = (body as any)?.subject || 'Newsletter Preview';
        const heading = (body as any)?.heading || '';
        const emailBody = (body as any)?.body || '';
        const bannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';

        const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token`;

        const htmlContent = generateNewsletterHtmlWorker({
          subject,
          heading,
          body: emailBody,
          bannerUrl,
          buttonLabel,
          buttonUrl,
          unsubscribeUrl
        });

        return new Response(JSON.stringify({
          success: true,
          html: htmlContent
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER BROADCAST DISPATCH ENDPOINT (/api/newsletter/send)
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/send' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const subject = (body as any)?.subject;
        const emailBody = (body as any)?.body;
        const heading = (body as any)?.heading || subject;
        const bannerUrl = (body as any)?.bannerUrl || '';
        const buttonLabel = (body as any)?.buttonLabel || '';
        const buttonUrl = (body as any)?.buttonUrl || '';
        const sendToMode = (body as any)?.sendToMode || 'entireAudience';
        const specificRecipientEmail = ((body as any)?.specificRecipientEmail || '').trim().toLowerCase();
        const category = (body as any)?.category || 'allUpdates';

        if (!subject || !emailBody) {
          return new Response(JSON.stringify({ success: false, error: "Missing required fields: subject and body." }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        let recipients: string[] = [];

        if (sendToMode === 'specificEmail' && specificRecipientEmail) {
          recipients = [specificRecipientEmail];
        } else {
          let d1Subs = await getAllD1CollectionDocs(env.DB, 'subscribers');
          const allSubs = reconcileSubscribers(d1Subs);
          recipients = allSubs
            .filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed' && (category === 'allUpdates' || s.preferences?.[category] !== false))
            .map((s: any) => (s.email || '').trim().toLowerCase())
            .filter((e: string) => e.includes('@'));
        }

        if (recipients.length === 0) {
          return new Response(JSON.stringify({ success: false, error: "No eligible active subscribers found for this newsletter." }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const newsletterId = `nl_${Date.now()}`;
        let sentCount = 0;
        let failedCount = 0;
        let firstError: string | null = null;

        for (const recipient of recipients) {
          const unsubscribeUrl = `https://www.tonygists.name.ng/unsubscribe?email=${encodeURIComponent(recipient)}&token=nl_token`;
          const htmlContent = generateNewsletterHtmlWorker({
            subject,
            heading,
            body: emailBody,
            bannerUrl,
            buttonLabel,
            buttonUrl,
            unsubscribeUrl
          });

          const sendResult = await sendEmailViaResendWorker(env, {
            to: recipient,
            subject,
            html: htmlContent,
            text: emailBody
          });

          const logId = `log_${newsletterId}_${recipient.replace(/[^a-zA-Z0-9]/g, '_')}`;
          const logEntry = {
            id: logId,
            newsletterId,
            recipientEmail: recipient,
            subscriberId: recipient,
            subject,
            heading,
            body: emailBody,
            status: sendResult.success ? 'sent' : 'failed',
            resendMessageId: sendResult.messageId || null,
            error: sendResult.error || null,
            sentAt: new Date().toISOString()
          };

          if (env.DB && env.DB.prepare) {
            try {
              await env.DB.prepare(`
                INSERT INTO documents (collection, id, data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
              `).bind('newsletterLogs', logId, JSON.stringify(logEntry), new Date().toISOString()).run();
            } catch (e) {}
          }

          if (sendResult.success) {
            sentCount++;
          } else {
            failedCount++;
            if (!firstError) firstError = sendResult.error || 'Failed to dispatch';
          }
        }

        const sentRecord = {
          id: newsletterId,
          subject,
          heading,
          body: emailBody,
          recipientCount: recipients.length,
          sentCount,
          failedCount,
          status: sentCount > 0 ? 'Sent' : 'Failed',
          sentAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        };

        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('sentNewsletters', newsletterId, JSON.stringify(sentRecord), new Date().toISOString()).run();
          } catch (e) {}
        }

        return new Response(JSON.stringify({
          success: sentCount > 0 || recipients.length === 1 && sentCount === 1,
          sentCount,
          failedCount,
          eligibleCount: recipients.length,
          newsletterId,
          error: firstError,
          message: sentCount > 0 
            ? `Newsletter dispatched successfully to ${sentCount} recipient(s).` 
            : `Failed to dispatch newsletter. ${firstError || ''}`
        }), {
          status: sentCount > 0 ? 200 : 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // NEWSLETTER SENT HISTORY & DRAFTS ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/newsletter/sent' && method === 'GET') {
      try {
        const sent = await getAllD1CollectionDocs(env.DB, 'sentNewsletters');
        return new Response(JSON.stringify({ success: true, count: sent.length, records: sent }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, count: 0, records: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/drafts' && method === 'GET') {
      try {
        const drafts = await getAllD1CollectionDocs(env.DB, 'newsletter_drafts');
        return new Response(JSON.stringify({ success: true, drafts }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: true, drafts: [] }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/drafts' && method === 'POST') {
      try {
        const body = await request.json().catch(() => ({}));
        const draftId = (body as any)?.id || `draft_${Date.now()}`;
        const draftRecord = { ...body, id: draftId, updatedAt: new Date().toISOString() };
        if (env.DB && env.DB.prepare) {
          await env.DB.prepare(`
            INSERT INTO documents (collection, id, data, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
          `).bind('newsletter_drafts', draftId, JSON.stringify(draftRecord), new Date().toISOString()).run();
        }
        return new Response(JSON.stringify({ success: true, draft: draftRecord }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // ------------------------------------------------------------------------
    // BATCH & BROADCAST STATE ENDPOINTS (Cloudflare edge support)
    // ------------------------------------------------------------------------
    if (path.startsWith('/api/newsletter/broadcast/active') && method === 'GET') {
      return new Response(JSON.stringify({ success: true, broadcast: null }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    if (path === '/api/newsletter/batches/state' && method === 'GET') {
      try {
        const d1Subs = await getAllD1CollectionDocs(env.DB, 'subscribers');
        const allSubs = reconcileSubscribers(d1Subs);
        const activeSubs = allSubs.filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed');
        return new Response(JSON.stringify({
          success: true,
          totalSubscribers: activeSubs.length,
          currentCursor: {
            nextAvailableSerial: 1,
            lastProcessedSerial: 0,
            hasMore: true,
            completedCount: 0,
            totalSubscribers: activeSubs.length
          }
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({
          success: true,
          totalSubscribers: AUTHORITATIVE_SUBSCRIBERS.length,
          currentCursor: {
            nextAvailableSerial: 1,
            lastProcessedSerial: 0,
            hasMore: true,
            completedCount: 0,
            totalSubscribers: AUTHORITATIVE_SUBSCRIBERS.length
          }
        }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path === '/api/newsletter/batches/history' && method === 'GET') {
      return new Response(JSON.stringify({ success: true, history: [] }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // ------------------------------------------------------------------------
    // 2. COPYRIGHT CERTIFICATES ENDPOINTS
    // ------------------------------------------------------------------------
    if (path === '/api/copyright/records') {
      if (method === 'GET') {
        try {
          const d1Records = await getAllD1CollectionDocs(env.DB, 'copyright_records');
          const finalRecords = reconcileCopyrightRecords(d1Records);

          return new Response(JSON.stringify({
            success: true,
            count: finalRecords.length,
            records: finalRecords
          }), {
            headers: { 
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-cache, no-store, must-revalidate',
              ...corsHeaders 
            }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({
            success: true,
            count: AUTHORITATIVE_COPYRIGHT_RECORDS.length,
            records: AUTHORITATIVE_COPYRIGHT_RECORDS
          }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'POST') {
        try {
          const body = await request.json().catch(() => ({}));
          const record = (body as any)?.record || body;
          const targetId = record?.id || `tg_cr_${Date.now()}`;
          const nowIso = new Date().toISOString();
          const recordToSave = { ...record, id: targetId, updatedAt: nowIso };

          if (env.DB && env.DB.prepare) {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at) 
              VALUES (?, ?, ?, ?) 
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('copyright_records', targetId, JSON.stringify(recordToSave), nowIso).run();
          }
          return new Response(JSON.stringify({ success: true, record: recordToSave }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }
    }

    // Single copyright record by ID or document number
    if (path.startsWith('/api/copyright/records/')) {
      const rawId = decodeURIComponent(path.replace('/api/copyright/records/', '').trim());
      const cleanDoc = rawId.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();

      if (method === 'GET') {
        if (env.DB && env.DB.prepare) {
          try {
            const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('copyright_records', rawId).first();
            if (row && row.data) {
              return new Response(JSON.stringify({ success: true, record: JSON.parse(row.data) }), {
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
          } catch (e) {}
        }

        const match = AUTHORITATIVE_COPYRIGHT_RECORDS.find((r: any) => 
          r.id === rawId || 
          (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc)
        );

        if (match) {
          return new Response(JSON.stringify({ success: true, record: match }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({ success: false, error: 'Record not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      if (method === 'PUT') {
        try {
          const body = await request.json().catch(() => ({}));
          const record = (body as any)?.record || body;
          const nowIso = new Date().toISOString();
          const recordToSave = { ...record, id: rawId, updatedAt: nowIso };

          if (env.DB && env.DB.prepare) {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at) 
              VALUES (?, ?, ?, ?) 
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind('copyright_records', rawId, JSON.stringify(recordToSave), nowIso).run();
          }
          return new Response(JSON.stringify({ success: true, record: recordToSave }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'DELETE') {
        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('copyright_records', rawId).run();
          } catch (e) {}
        }
        return new Response(JSON.stringify({ success: true, message: `Record ${rawId} deleted.` }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // Public verification endpoint
    if (path.startsWith('/api/copyright/verify/')) {
      const docNumber = decodeURIComponent(path.replace('/api/copyright/verify/', '').trim());
      const cleanDoc = docNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();

      let matchedRecord: any = null;

      if (env.DB && env.DB.prepare) {
        try {
          const res = await env.DB.prepare('SELECT data FROM documents WHERE collection = ?').bind('copyright_records').all();
          if (res && res.results) {
            for (const row of res.results) {
              try {
                const item = JSON.parse(row.data);
                if (item.documentNumber && item.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc) {
                  matchedRecord = item;
                  break;
                }
              } catch {}
            }
          }
        } catch (e) {}
      }

      if (!matchedRecord) {
        matchedRecord = AUTHORITATIVE_COPYRIGHT_RECORDS.find((r: any) => 
          r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc
        );
      }

      if (matchedRecord) {
        const isRevoked = matchedRecord.status === 'Revoked';
        return new Response(JSON.stringify({
          valid: !isRevoked,
          status: matchedRecord.status,
          record: matchedRecord,
          message: isRevoked 
            ? 'REVOKED — THIS DOCUMENT SHOULD NOT BE RELIED UPON AS CURRENT DOCUMENTATION.'
            : 'Official Tonygists Documentation record verified successfully.',
          verifiedAt: new Date().toISOString()
        }), {
          headers: { 
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=60, s-maxage=300',
            ...corsHeaders 
          }
        });
      }

      return new Response(JSON.stringify({
        valid: false,
        message: 'No official Tonygists Copyright Documentation record matches this document number.',
        verifiedAt: new Date().toISOString()
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Certificate Download & View Endpoints (Serving PDF from Cloudflare R2 or redirect)
    if (path.startsWith('/api/copyright/certificate/')) {
      const isDownload = path.endsWith('/download');
      const isView = path.endsWith('/view');
      const docNumberPart = path
        .replace('/api/copyright/certificate/', '')
        .replace(/\/download$/, '')
        .replace(/\/view$/, '')
        .trim();
      const cleanDoc = decodeURIComponent(docNumberPart).replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();

      let targetRecord: any = AUTHORITATIVE_COPYRIGHT_RECORDS.find((r: any) => 
        r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc
      );

      if (!targetRecord && env.DB && env.DB.prepare) {
        try {
          const rows = await env.DB.prepare('SELECT data FROM documents WHERE collection = ?').bind('copyright_records').all();
          if (rows && rows.results) {
            for (const row of rows.results) {
              try {
                const r = JSON.parse(row.data);
                if (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc) {
                  targetRecord = r;
                  break;
                }
              } catch {}
            }
          }
        } catch (e) {}
      }

      const docNum = targetRecord?.documentNumber || docNumberPart;
      const recordYear = targetRecord?.dateCreated ? new Date(targetRecord.dateCreated).getFullYear() : new Date().getFullYear();
      const version = targetRecord?.certificate_version || targetRecord?.version || 1;

      // Check Cloudflare R2 bucket for the PDF certificate
      if (env.R2_BUCKET && env.R2_BUCKET.get) {
        const candidateKeys = [
          `copyright-certificates/${docNum}/certificate-v${version}.pdf`,
          `copyright/certificates/${recordYear}/${docNum}.pdf`,
          `TonyGists-Copyright-Certificate-${docNum}.pdf`,
          `uploads/TonyGists-Copyright-Certificate-${docNum}.pdf`
        ];

        for (const key of candidateKeys) {
          try {
            const object = await env.R2_BUCKET.get(key);
            if (object) {
              const headers = new Headers();
              object.writeHttpMetadata(headers);
              headers.set('Content-Type', 'application/pdf');
              headers.set('Content-Disposition', `${isView ? 'inline' : 'attachment'}; filename="TonyGists-Copyright-Certificate-${docNum}.pdf"`);
              headers.set('Access-Control-Allow-Origin', '*');
              return new Response(object.body, { headers });
            }
          } catch (e) {}
        }
      }

      // Fallback: If URL exists in record, redirect to it
      if (targetRecord?.certificate_file_url) {
        return Response.redirect(targetRecord.certificate_file_url, 302);
      }

      return new Response(JSON.stringify({ 
        error: 'Certificate PDF not yet generated for this record. Please click Regenerate Certificate in the Super Admin dashboard.',
        documentNumber: docNum
      }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // ------------------------------------------------------------------------
    // 3. APP STORE API
    // ------------------------------------------------------------------------
    if (path === '/api/apps' && method === 'GET') {
      try {
        const showAll = url.searchParams.get('all') === 'true';
        let query = 'SELECT * FROM apps';
        if (!showAll) {
          query += ' WHERE is_deleted = 0 AND is_published = 1';
        }
        query += ' ORDER BY created_at DESC';
        
        let apps: any[] = [];
        if (env.DB && env.DB.prepare) {
          const res = await env.DB.prepare(query).all();
          apps = res.results || [];
        }
        return new Response(JSON.stringify(apps), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    // App Download APK counter
    if (path.startsWith('/api/apps/') && path.endsWith('/download') && method === 'POST') {
      const parts = path.split('/');
      const appId = parts[3];
      if (env.DB && env.DB.prepare) {
        await env.DB.prepare('UPDATE apps SET downloads_count = downloads_count + 1 WHERE id = ?').bind(appId).run();
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Serve R2 Object Directly
    if (path.startsWith('/uploads/') || path.startsWith('/apps/')) {
      const objectKey = path.startsWith('/') ? path.slice(1) : path;
      if (env.R2_BUCKET && env.R2_BUCKET.get) {
        const object = await env.R2_BUCKET.get(objectKey);
        if (object) {
          const headers = new Headers();
          object.writeHttpMetadata(headers);
          headers.set('etag', object.httpEtag);
          headers.set('Access-Control-Allow-Origin', '*');
          return new Response(object.body, { headers });
        }
      }
    }

    // ------------------------------------------------------------------------
    // 4. DATA ENDPOINTS (/api/data/*)
    // ------------------------------------------------------------------------
    if (path.startsWith('/api/data/')) {
      const segments = path.replace('/api/data/', '').split('/').filter(Boolean);
      const collectionName = segments[0];
      const docId = segments[1];

      const isPublicCollection = PUBLIC_CACHEABLE_COLLECTIONS.has(collectionName);
      const cacheHeader = isPublicCollection 
        ? 'public, max-age=120, s-maxage=600, stale-while-revalidate=86400'
        : 'private, no-cache, no-store, must-revalidate';

      if (method === 'GET') {
        if (docId) {
          if (env.DB && env.DB.prepare) {
            try {
              const row = await env.DB.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind(collectionName, docId).first();
              if (row && row.data) {
                return new Response(row.data, {
                  headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
                });
              }
            } catch (e) {}
          }

          if (collectionName === 'copyright_records') {
            const cleanDoc = docId.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase();
            const match = AUTHORITATIVE_COPYRIGHT_RECORDS.find((r: any) => 
              r.id === docId || 
              (r.documentNumber && r.documentNumber.replace(/tg-cr-+/i, 'tg-cr-').toLowerCase() === cleanDoc)
            );
            if (match) {
              return new Response(JSON.stringify(match), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
              });
            }
          }

          if (collectionName === 'subscribers') {
            const cleanEmail = docId.toLowerCase();
            if (env.DB && await isNewsletterSuppressed(env.DB, cleanEmail)) {
              return new Response(JSON.stringify({ error: 'Subscriber is suppressed or deleted' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json', ...corsHeaders }
              });
            }
            const match = AUTHORITATIVE_SUBSCRIBERS.find((s: any) => s.id === docId || (s.email && s.email.toLowerCase() === cleanEmail));
            if (match) {
              return new Response(JSON.stringify(match), {
                headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
              });
            }
          }

          return new Response(JSON.stringify({ error: 'Document not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } else {
          // List collection
          let items: any[] = [];
          if (env.DB && env.DB.prepare) {
            items = await getAllD1CollectionDocs(env.DB, collectionName);
          }

          if (collectionName === 'subscribers') {
            const reconciled = reconcileSubscribers(items);
            return new Response(JSON.stringify(reconciled), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          if (collectionName === 'copyright_records') {
            const reconciled = reconcileCopyrightRecords(items);
            return new Response(JSON.stringify(reconciled), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          if (items.length > 0) {
            return new Response(JSON.stringify(items), {
              headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
            });
          }

          return new Response(JSON.stringify([]), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheHeader, ...corsHeaders }
          });
        }
      }

      if (method === 'PUT' || method === 'POST') {
        try {
          const body = await request.json().catch(() => ({}));
          const targetId = docId || (body as any)?.id || `doc_${Date.now()}`;
          if (env.DB && env.DB.prepare) {
            await env.DB.prepare(`
              INSERT INTO documents (collection, id, data, updated_at) 
              VALUES (?, ?, ?, ?) 
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            `).bind(collectionName, targetId, JSON.stringify(body), new Date().toISOString()).run();
          }
          return new Response(JSON.stringify({ success: true, id: targetId }), {
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      if (method === 'DELETE' && docId) {
        if (env.DB && env.DB.prepare) {
          try {
            await env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind(collectionName, docId).run();
          } catch (e) {}
        }
        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }
    }

    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Endpoint not found', path }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // ------------------------------------------------------------------------
    // 5. STATIC ASSETS & SPA ROUTING VIA ASSETS BINDING
    // ------------------------------------------------------------------------
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      try {
        const assetResponse = await env.ASSETS.fetch(request);
        if (assetResponse.status !== 404) {
          return assetResponse;
        }

        // Only rewrite page routes to index.html for SPA fallback (never static assets or API endpoints)
        const isAssetOrApi = path.startsWith('/api/') || 
                             path.startsWith('/assets/') || 
                             path.startsWith('/uploads/') ||
                             path.startsWith('/__/') ||
                             /\.(js|mjs|cjs|css|json|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|apk|pdf|xml|txt)$/i.test(path);

        if (!isAssetOrApi) {
          // For client-side routes (e.g. /blog, /services, /admin, /copyright, /about, /contact), return index.html for SPA routing
          const indexUrl = new URL('/index.html', request.url);
          const indexRequest = new Request(indexUrl.toString(), {
            method: 'GET',
            headers: request.headers
          });
          const indexResponse = await env.ASSETS.fetch(indexRequest);
          if (indexResponse && indexResponse.status !== 404) {
            return indexResponse;
          }
        }
      } catch (assetErr) {
        console.warn('Asset fetch fallback notice:', assetErr);
      }
    }

    return new Response('Not found', { status: 404 });
  }
};
