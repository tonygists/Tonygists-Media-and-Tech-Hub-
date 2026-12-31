import type { WebsitePopup } from '../types';
import type { AdminAuthorizationResult } from './firebaseTokenVerifier';
import {
  hydrateWebsitePopupFromRow,
  sanitizePopupId,
  selectActivePublicPopups,
  sortWebsitePopupsForAdmin,
  toPublicWebsitePopupPayload,
  validateAndBuildWebsitePopup,
} from './popupHelpers';
import {
  buildD1QuotaExceededResponse,
  createTtlCache,
  isD1QuotaExceededError,
} from './d1Optimization';

const POPUP_COLS = [
  'id', 'title', 'headline', 'description', 'banner_image', 'logo',
  'button_text', 'button_action_type', 'button_destination', 'email_subject', 'open_in_new_tab',
  'popup_status', 'is_enabled', 'display_delay', 'display_frequency', 'start_date', 'end_date',
  'background_color', 'button_color', 'button_text_color', 'text_color', 'font_family',
  'popup_width', 'popup_height', 'border_radius', 'close_on_overlay_click',
  'created_by', 'updated_by', 'created_at', 'updated_at',
].join(', ');

const popupPublicCache = createTtlCache<WebsitePopup[]>(60_000, {
  maxEntries: 8,
  staleGraceMs: 600_000,
});

export function invalidateWebsitePopupCache(): void {
  popupPublicCache.clear();
}

export async function ensureWebsitePopupsD1Table(db: any): Promise<void> {
  if (!db || !db.prepare) return;
  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS website_popups (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        headline TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        banner_image TEXT NOT NULL DEFAULT '',
        logo TEXT NOT NULL DEFAULT '',
        button_text TEXT NOT NULL DEFAULT 'Learn More',
        button_action_type TEXT NOT NULL DEFAULT 'WEBSITE',
        button_destination TEXT NOT NULL DEFAULT '',
        email_subject TEXT NOT NULL DEFAULT '',
        open_in_new_tab INTEGER NOT NULL DEFAULT 1,
        popup_status TEXT NOT NULL DEFAULT 'draft',
        is_enabled INTEGER NOT NULL DEFAULT 1,
        display_delay INTEGER NOT NULL DEFAULT 2,
        display_frequency TEXT NOT NULL DEFAULT 'once_per_session',
        start_date TEXT,
        end_date TEXT,
        background_color TEXT NOT NULL DEFAULT '#FFFFFF',
        button_color TEXT NOT NULL DEFAULT '#B91C1C',
        button_text_color TEXT NOT NULL DEFAULT '#FFFFFF',
        text_color TEXT NOT NULL DEFAULT '#0F172A',
        font_family TEXT NOT NULL DEFAULT 'Manrope',
        popup_width INTEGER NOT NULL DEFAULT 540,
        popup_height TEXT NOT NULL DEFAULT 'auto',
        border_radius INTEGER NOT NULL DEFAULT 18,
        close_on_overlay_click INTEGER NOT NULL DEFAULT 1,
        created_by TEXT DEFAULT '',
        updated_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_website_popups_status_enabled ON website_popups(popup_status, is_enabled, updated_at DESC)`
    )
    .run();
}

async function listAllPopupsFromD1(db: any): Promise<WebsitePopup[]> {
  await ensureWebsitePopupsD1Table(db);
  const res = await db
    .prepare(`SELECT ${POPUP_COLS} FROM website_popups ORDER BY updated_at DESC LIMIT 200`)
    .all();
  const rows = Array.isArray(res?.results) ? res.results : [];
  return sortWebsitePopupsForAdmin(rows.map(hydrateWebsitePopupFromRow));
}

async function listPublishedEnabledPopupsFromD1(db: any): Promise<WebsitePopup[]> {
  await ensureWebsitePopupsD1Table(db);
  const res = await db
    .prepare(
      `SELECT ${POPUP_COLS} FROM website_popups WHERE popup_status = 'published' AND is_enabled = 1 ORDER BY updated_at DESC LIMIT 50`
    )
    .all();
  const rows = Array.isArray(res?.results) ? res.results : [];
  return sortWebsitePopupsForAdmin(rows.map(hydrateWebsitePopupFromRow));
}

async function getPopupByIdFromD1(db: any, id: string): Promise<WebsitePopup | null> {
  await ensureWebsitePopupsD1Table(db);
  const row = await db
    .prepare(`SELECT ${POPUP_COLS} FROM website_popups WHERE id = ? LIMIT 1`)
    .bind(id)
    .first();
  return row ? hydrateWebsitePopupFromRow(row) : null;
}

async function upsertPopupInD1(db: any, popup: WebsitePopup): Promise<void> {
  await ensureWebsitePopupsD1Table(db);
  await db
    .prepare(`
      INSERT INTO website_popups (
        id, title, headline, description, banner_image, logo,
        button_text, button_action_type, button_destination, email_subject, open_in_new_tab,
        popup_status, is_enabled, display_delay, display_frequency, start_date, end_date,
        background_color, button_color, button_text_color, text_color, font_family,
        popup_width, popup_height, border_radius, close_on_overlay_click,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        headline = excluded.headline,
        description = excluded.description,
        banner_image = excluded.banner_image,
        logo = excluded.logo,
        button_text = excluded.button_text,
        button_action_type = excluded.button_action_type,
        button_destination = excluded.button_destination,
        email_subject = excluded.email_subject,
        open_in_new_tab = excluded.open_in_new_tab,
        popup_status = excluded.popup_status,
        is_enabled = excluded.is_enabled,
        display_delay = excluded.display_delay,
        display_frequency = excluded.display_frequency,
        start_date = excluded.start_date,
        end_date = excluded.end_date,
        background_color = excluded.background_color,
        button_color = excluded.button_color,
        button_text_color = excluded.button_text_color,
        text_color = excluded.text_color,
        font_family = excluded.font_family,
        popup_width = excluded.popup_width,
        popup_height = excluded.popup_height,
        border_radius = excluded.border_radius,
        close_on_overlay_click = excluded.close_on_overlay_click,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `)
    .bind(
      popup.id,
      popup.title,
      popup.headline,
      popup.description,
      popup.banner_image,
      popup.logo,
      popup.button_text,
      popup.button_action_type,
      popup.button_destination,
      popup.email_subject,
      popup.open_in_new_tab ? 1 : 0,
      popup.popup_status,
      popup.is_enabled ? 1 : 0,
      popup.display_delay,
      popup.display_frequency,
      popup.start_date,
      popup.end_date,
      popup.background_color,
      popup.button_color,
      popup.button_text_color,
      popup.text_color,
      popup.font_family,
      popup.popup_width,
      popup.popup_height,
      popup.border_radius,
      popup.close_on_overlay_click ? 1 : 0,
      popup.created_by || 'admin',
      popup.updated_by || 'admin',
      popup.created_at,
      popup.updated_at
    )
    .run();
  invalidateWebsitePopupCache();
}

export async function handleWorkerPopupRoutes(params: {
  request: Request;
  db: any;
  corsHeaders: Record<string, string>;
  authorizeAdmin: () => Promise<AdminAuthorizationResult>;
}): Promise<Response | null> {
  const { request, db, corsHeaders, authorizeAdmin } = params;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path !== '/api/popups' && !path.startsWith('/api/popups/')) {
    return null;
  }

  const noCacheHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...corsHeaders,
  };

  if (!db || !db.prepare) {
    return new Response(
      JSON.stringify({ success: false, error: 'Database binding unavailable.' }),
      { status: 503, headers: noCacheHeaders }
    );
  }

  // 1. PUBLIC READ-ONLY ENDPOINT: GET /api/popups/public
  if (path === '/api/popups/public') {
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: noCacheHeaders });
    }
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response(
        JSON.stringify({ success: false, error: 'Public endpoint is read-only.' }),
        { status: 405, headers: noCacheHeaders }
      );
    }
    const publicCacheHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
      ...corsHeaders,
    };
    try {
      let candidatePopups = popupPublicCache.get('active');
      if (!candidatePopups) {
        candidatePopups = await listPublishedEnabledPopupsFromD1(db);
        popupPublicCache.set('active', candidatePopups);
      }
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const activeList = selectActivePublicPopups(candidatePopups, nowMs);
      const payloads = activeList.map((p) => toPublicWebsitePopupPayload(p, nowIso));
      const primary = payloads[0] || null;

      return new Response(
        method === 'HEAD'
          ? null
          : JSON.stringify({
              success: true,
              popup: primary,
              popups: payloads,
              version: primary ? `${primary.id}:${primary.updated_at}` : 'none',
              serverTime: nowIso,
            }),
        { status: 200, headers: publicCacheHeaders }
      );
    } catch (err: any) {
      if (isD1QuotaExceededError(err)) {
        const stale = popupPublicCache.getStale('active');
        if (stale) {
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const activeList = selectActivePublicPopups(stale, nowMs);
          const payloads = activeList.map((p) => toPublicWebsitePopupPayload(p, nowIso));
          const primary = payloads[0] || null;
          return new Response(
            method === 'HEAD'
              ? null
              : JSON.stringify({
                  success: true,
                  popup: primary,
                  popups: payloads,
                  version: primary ? `${primary.id}:${primary.updated_at}` : 'none',
                  serverTime: nowIso,
                  stale: true,
                }),
            { status: 200, headers: publicCacheHeaders }
          );
        }
        return buildD1QuotaExceededResponse(corsHeaders);
      }
      return new Response(
        JSON.stringify({ success: false, error: err?.message || 'Failed to fetch active popup.' }),
        { status: 500, headers: noCacheHeaders }
      );
    }
  }

  // All admin popup management endpoints require authenticated Admin authorization
  const auth = await authorizeAdmin();
  if (!auth.isAdmin) {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Unauthorized administrator access required.',
        code: auth.code || 'AUTH_UNAUTHORIZED',
      }),
      { status: 401, headers: noCacheHeaders }
    );
  }

  // 2. GET /api/popups — List all popups for Admin Dashboard
  if (path === '/api/popups' && method === 'GET') {
    const popups = await listAllPopupsFromD1(db);
    return new Response(
      JSON.stringify({
        success: true,
        popups,
        totalCount: popups.length,
      }),
      { status: 200, headers: noCacheHeaders }
    );
  }

  // 3. POST /api/popups — Create new popup (or upsert when id provided)
  if (path === '/api/popups' && method === 'POST') {
    const body = await request.json().catch(() => null);
    const candidateId = body?.id ? sanitizePopupId(body.id) : '';
    const existing = candidateId ? await getPopupByIdFromD1(db, candidateId) : null;

    const validated = validateAndBuildWebsitePopup({
      payload: body,
      existing,
      actor: auth.actor || 'admin',
      forceId: existing?.id,
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(
        JSON.stringify({ success: false, error: fail.error }),
        { status: fail.status, headers: noCacheHeaders }
      );
    }

    await upsertPopupInD1(db, validated.popup);
    return new Response(
      JSON.stringify({
        success: true,
        popup: validated.popup,
        message: validated.popup.popup_status === 'published' && validated.popup.is_enabled
          ? 'Popup saved and published live.'
          : 'Popup saved.',
      }),
      { status: existing ? 200 : 201, headers: noCacheHeaders }
    );
  }

  // 4. PATCH / POST /api/popups/:id/status — Publish, Disable, or Set Draft
  if (path.startsWith('/api/popups/') && path.endsWith('/status') && (method === 'PATCH' || method === 'POST')) {
    const targetId = sanitizePopupId(
      decodeURIComponent(path.replace('/api/popups/', '').replace(/\/status$/, ''))
    );
    const existing = targetId ? await getPopupByIdFromD1(db, targetId) : null;
    if (!existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Popup not found.' }),
        { status: 404, headers: noCacheHeaders }
      );
    }
    const body = await request.json().catch(() => ({}));
    const nextStatus = body?.popup_status !== undefined ? body.popup_status : existing.popup_status;
    const nextEnabled =
      body?.is_enabled !== undefined
        ? Boolean(body.is_enabled)
        : nextStatus === 'disabled'
        ? false
        : nextStatus === 'published'
        ? true
        : existing.is_enabled;

    const validated = validateAndBuildWebsitePopup({
      payload: {
        ...existing,
        popup_status: nextStatus,
        is_enabled: nextEnabled,
      },
      existing,
      actor: auth.actor || 'admin',
      forceId: existing.id,
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(
        JSON.stringify({ success: false, error: fail.error }),
        { status: fail.status, headers: noCacheHeaders }
      );
    }

    await upsertPopupInD1(db, validated.popup);
    return new Response(
      JSON.stringify({
        success: true,
        popup: validated.popup,
        message: 'Popup status updated.',
      }),
      { status: 200, headers: noCacheHeaders }
    );
  }

  // 5. PUT / PATCH / POST /api/popups/:id — Edit existing popup
  if (path.startsWith('/api/popups/') && (method === 'PUT' || method === 'PATCH' || method === 'POST')) {
    const targetId = sanitizePopupId(decodeURIComponent(path.replace('/api/popups/', '')));
    const existing = targetId ? await getPopupByIdFromD1(db, targetId) : null;
    if (!existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Popup not found.' }),
        { status: 404, headers: noCacheHeaders }
      );
    }
    const body = await request.json().catch(() => null);
    const validated = validateAndBuildWebsitePopup({
      payload: body,
      existing,
      actor: auth.actor || 'admin',
      forceId: existing.id,
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(
        JSON.stringify({ success: false, error: fail.error }),
        { status: fail.status, headers: noCacheHeaders }
      );
    }

    await upsertPopupInD1(db, validated.popup);
    return new Response(
      JSON.stringify({
        success: true,
        popup: validated.popup,
        message: 'Popup updated and synced.',
      }),
      { status: 200, headers: noCacheHeaders }
    );
  }

  // 6. DELETE /api/popups/:id — Delete popup
  if (path.startsWith('/api/popups/') && method === 'DELETE') {
    const targetId = sanitizePopupId(decodeURIComponent(path.replace('/api/popups/', '')));
    if (!targetId) {
      return new Response(
        JSON.stringify({ success: false, error: 'Popup ID is required.' }),
        { status: 400, headers: noCacheHeaders }
      );
    }
    const existing = await getPopupByIdFromD1(db, targetId);
    if (!existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Popup not found.' }),
        { status: 404, headers: noCacheHeaders }
      );
    }
    await db
      .prepare('DELETE FROM website_popups WHERE id = ?')
      .bind(targetId)
      .run();
    invalidateWebsitePopupCache();

    return new Response(
      JSON.stringify({
        success: true,
        deletedId: targetId,
        message: 'Popup deleted.',
      }),
      { status: 200, headers: noCacheHeaders }
    );
  }

  return new Response(
    JSON.stringify({ success: false, error: 'Popup API endpoint not found.' }),
    { status: 404, headers: noCacheHeaders }
  );
}
