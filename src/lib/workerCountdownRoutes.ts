import type { CountdownEvent, CountdownSettings } from '../types';
import type { AdminAuthorizationResult } from './firebaseTokenVerifier';
import {
  DEFAULT_COUNTDOWN_SETTINGS,
  getCountdownPublicCorsHeaders,
  hasCountdownPermission,
  normalizeCountdownSettings,
  resolveEffectiveCountdownPermissions,
  sanitizeCountdownId,
  selectAllPublicCountdownEvents,
  selectPublicCountdownEvent,
  sortCountdownEvents,
  toPublicCountdownPayload,
  validateAndBuildCountdownEvent,
} from './countdownHelpers';
import { renderCountdownWidgetScript } from './countdownWidgetScript';
import {
  buildD1QuotaExceededResponse,
  createTtlCache,
  isD1QuotaExceededError,
} from './d1Optimization';

const COLLECTION_EVENTS = 'countdown_events';
const COLLECTION_SETTINGS = 'countdown_settings';

const countdownEventsCache = createTtlCache<any[]>(60_000, { maxEntries: 4, staleGraceMs: 600_000 });
const countdownSettingsCache = createTtlCache<CountdownSettings>(60_000, { maxEntries: 4, staleGraceMs: 600_000 });

export function invalidateCountdownCache(): void {
  countdownEventsCache.clear();
  countdownSettingsCache.clear();
}

async function readD1Docs(db: any, collectionName: string, useCache = false): Promise<any[]> {
  if (!db || !db.prepare) return [];
  if (useCache && collectionName === COLLECTION_EVENTS) {
    const cached = countdownEventsCache.get('all');
    if (cached) return cached;
  }
  try {
    const res = await db
      .prepare('SELECT data FROM documents WHERE collection = ? LIMIT 1000')
      .bind(collectionName)
      .all();
    if (!res || !Array.isArray(res.results)) return [];
    const items: any[] = [];
    for (const row of res.results) {
      try {
        const parsed = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
        if (parsed && typeof parsed === 'object') items.push(parsed);
      } catch {}
    }
    if (useCache && collectionName === COLLECTION_EVENTS) {
      countdownEventsCache.set('all', items);
    }
    return items;
  } catch (err) {
    if (useCache && collectionName === COLLECTION_EVENTS && isD1QuotaExceededError(err)) {
      const stale = countdownEventsCache.getStale('all');
      if (stale) return stale;
    }
    throw err;
  }
}

async function readD1DocById(db: any, collectionName: string, id: string): Promise<any | null> {
  if (!db || !db.prepare) return null;
  try {
    const row = await db
      .prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
      .bind(collectionName, id)
      .first();
    if (!row?.data) return null;
    return typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
  } catch (err) {
    if (isD1QuotaExceededError(err)) throw err;
    return null;
  }
}

async function upsertD1Doc(db: any, collectionName: string, id: string, doc: any): Promise<void> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO documents (collection, id, data, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
    )
    .bind(collectionName, id, JSON.stringify(doc), nowIso)
    .run();
  invalidateCountdownCache();
}

export async function getD1CountdownSettings(db: any, useCache = false): Promise<CountdownSettings> {
  if (useCache) {
    const cached = countdownSettingsCache.get('default');
    if (cached) return cached;
  }
  try {
    const raw = await readD1DocById(db, COLLECTION_SETTINGS, 'default');
    const normalized = normalizeCountdownSettings(raw || DEFAULT_COUNTDOWN_SETTINGS);
    if (useCache) {
      countdownSettingsCache.set('default', normalized);
    }
    return normalized;
  } catch (err) {
    if (useCache && isD1QuotaExceededError(err)) {
      const stale = countdownSettingsCache.getStale('default');
      if (stale) return stale;
    }
    return normalizeCountdownSettings(DEFAULT_COUNTDOWN_SETTINGS);
  }
}

export async function handleWorkerCountdownRoutes(params: {
  request: Request;
  db: any;
  corsHeaders: Record<string, string>;
  authorizeAdmin: () => Promise<AdminAuthorizationResult>;
}): Promise<Response | null> {
  const { request, db, corsHeaders, authorizeAdmin } = params;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Serve embeddable standalone widget JS
  if (path === '/countdown-widget.js' && (method === 'GET' || method === 'HEAD')) {
    const script = renderCountdownWidgetScript(url.origin);
    return new Response(method === 'HEAD' ? null : script, {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (path !== '/api/countdowns' && !path.startsWith('/api/countdowns/')) {
    return null;
  }

  const noCacheHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...corsHeaders,
  };

  if (!db || !db.prepare) {
    return new Response(
      JSON.stringify({ success: false, error: 'Database unavailable.' }),
      { status: 503, headers: noCacheHeaders }
    );
  }

  // 1. PUBLIC READ-ONLY ENDPOINT: GET /api/countdowns/public
  if (path === '/api/countdowns/public') {
    const reqOrigin =
      request.headers.get('Origin') ||
      request.headers.get('Referer') ||
      url.searchParams.get('origin') ||
      '';

    if (method === 'OPTIONS') {
      const publicCors = getCountdownPublicCorsHeaders({ requestOrigin: reqOrigin });
      return new Response(null, { status: 204, headers: publicCors });
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return new Response(
        JSON.stringify({ success: false, error: 'Method not allowed on public countdown endpoint.' }),
        { status: 405, headers: noCacheHeaders }
      );
    }

    const forceFresh = url.searchParams.get('fresh') === '1';
    let events: CountdownEvent[] = [];
    let settings: CountdownSettings;
    try {
      [events, settings] = await Promise.all([
        readD1Docs(db, COLLECTION_EVENTS, !forceFresh) as Promise<CountdownEvent[]>,
        getD1CountdownSettings(db, !forceFresh),
      ]);
    } catch (err: any) {
      if (isD1QuotaExceededError(err)) {
        return buildD1QuotaExceededResponse(getCountdownPublicCorsHeaders({ requestOrigin: reqOrigin }));
      }
      events = [];
      settings = normalizeCountdownSettings(DEFAULT_COUNTDOWN_SETTINGS);
    }

    const eventId = url.searchParams.get('eventId') || url.searchParams.get('id') || 'default';
    const modeAll = url.searchParams.get('mode') === 'all';
    const cacheControlHeader = forceFresh
      ? 'no-store, no-cache, must-revalidate'
      : 'public, max-age=60, s-maxage=180, stale-while-revalidate=600';

    if (modeAll) {
      const visibleList = selectAllPublicCountdownEvents({
        events,
        settings,
        requestOrigin: reqOrigin || undefined,
      });
      const payloads = visibleList.map((ev) => toPublicCountdownPayload(ev, settings));
      const allowedForCors = visibleList[0]?.allowedOrigins?.length
        ? visibleList[0].allowedOrigins
        : settings.globalAllowedOrigins;
      const publicCors = getCountdownPublicCorsHeaders({
        requestOrigin: reqOrigin,
        allowedOrigins: allowedForCors,
      });
      const publicHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Cache-Control': cacheControlHeader,
        ...publicCors,
      };
      return new Response(
        method === 'HEAD'
          ? null
          : JSON.stringify({
              success: true,
              countdown: payloads[0] || null,
              countdowns: payloads,
            }),
        { status: 200, headers: publicHeaders }
      );
    }

    const selection = selectPublicCountdownEvent({
      events,
      settings,
      eventId,
      requestOrigin: reqOrigin || undefined,
    });

    const allowedForCors = selection.event?.allowedOrigins?.length
      ? selection.event.allowedOrigins
      : settings.globalAllowedOrigins;

    const publicCors = getCountdownPublicCorsHeaders({
      requestOrigin: reqOrigin,
      allowedOrigins: allowedForCors,
    });

    const publicHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': cacheControlHeader,
      ...publicCors,
    };

    if (!selection.event) {
      const status = selection.reason === 'origin_denied' ? 403 : 404;
      const msg =
        selection.reason === 'origin_denied'
          ? 'This website domain is not authorized to display this countdown.'
          : 'No active published countdown event found.';
      return new Response(JSON.stringify({ success: false, error: msg }), {
        status,
        headers: {
          ...publicHeaders,
          'Cache-Control': 'no-store',
        },
      });
    }

    const payload = toPublicCountdownPayload(selection.event, settings);
    return new Response(
      method === 'HEAD' ? null : JSON.stringify({ success: true, countdown: payload }),
      { status: 200, headers: publicHeaders }
    );
  }

  // All remaining /api/countdowns* routes require verified Admin auth + granular RBAC checks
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

  const settings = await getD1CountdownSettings(db);
  const effectivePermissions = resolveEffectiveCountdownPermissions(auth, settings);

  const forbidden = (action: string) =>
    new Response(
      JSON.stringify({
        success: false,
        error: `Forbidden: Your account does not have '${action}' permission for Smart Countdown Manager.`,
        code: 'COUNTDOWN_PERMISSION_DENIED',
      }),
      { status: 403, headers: noCacheHeaders }
    );

  // 2. GET /api/countdowns/settings
  if (path === '/api/countdowns/settings' && method === 'GET') {
    if (!hasCountdownPermission(auth, 'view', settings)) return forbidden('view');
    return new Response(
      JSON.stringify({ success: true, settings, permissions: effectivePermissions }),
      { headers: noCacheHeaders }
    );
  }

  // 3. POST / PUT / PATCH /api/countdowns/settings
  if (path === '/api/countdowns/settings' && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
    if (!hasCountdownPermission(auth, 'configure', settings)) return forbidden('configure');
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid settings payload.' }),
        { status: 400, headers: noCacheHeaders }
      );
    }

    const nextSettings = normalizeCountdownSettings({
      ...settings,
      ...body,
      id: 'default',
      updatedBy: auth.actor || 'admin',
      updatedAt: new Date().toISOString(),
    });
    await upsertD1Doc(db, COLLECTION_SETTINGS, 'default', nextSettings);

    // Sync defaultEventId flag across stored events
    if (body.defaultEventId !== undefined) {
      const allEvents = (await readD1Docs(db, COLLECTION_EVENTS)) as CountdownEvent[];
      for (const ev of allEvents) {
        const shouldBeDefault = Boolean(nextSettings.defaultEventId && ev.id === nextSettings.defaultEventId);
        if (Boolean(ev.isDefaultActive) !== shouldBeDefault) {
          await upsertD1Doc(db, COLLECTION_EVENTS, ev.id, {
            ...ev,
            isDefaultActive: shouldBeDefault,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, settings: nextSettings, permissions: effectivePermissions }),
      { headers: noCacheHeaders }
    );
  }

  // 4. GET /api/countdowns (List all countdown events + settings + permissions)
  if (path === '/api/countdowns' && method === 'GET') {
    if (!hasCountdownPermission(auth, 'view', settings)) return forbidden('view');
    const events = sortCountdownEvents((await readD1Docs(db, COLLECTION_EVENTS)) as CountdownEvent[]);
    return new Response(
      JSON.stringify({
        success: true,
        events,
        totalCount: events.length,
        settings,
        permissions: effectivePermissions,
      }),
      { headers: noCacheHeaders }
    );
  }

  // 5. POST /api/countdowns (Create or update countdown event)
  if (path === '/api/countdowns' && method === 'POST') {
    const body = await request.json().catch(() => null);
    const candidateId = body?.id ? sanitizeCountdownId(body.id) : '';
    const existingDoc = candidateId
      ? ((await readD1DocById(db, COLLECTION_EVENTS, candidateId)) as CountdownEvent | null)
      : null;

    if (existingDoc) {
      if (!hasCountdownPermission(auth, 'edit', settings)) return forbidden('edit');
      const statusChanged =
        (body?.status !== undefined && body.status !== existingDoc.status) ||
        (body?.isActive !== undefined && Boolean(body.isActive) !== Boolean(existingDoc.isActive)) ||
        (body?.isDefaultActive !== undefined && Boolean(body.isDefaultActive) !== Boolean(existingDoc.isDefaultActive));
      if (statusChanged && !hasCountdownPermission(auth, 'publish', settings)) {
        return forbidden('publish');
      }
    } else {
      if (!hasCountdownPermission(auth, 'create', settings)) return forbidden('create');
      if ((body?.status === 'published' || body?.isDefaultActive === true) && !hasCountdownPermission(auth, 'publish', settings)) {
        return forbidden('publish');
      }
    }

    const validated = validateAndBuildCountdownEvent({
      payload: body,
      existing: existingDoc,
      actor: auth.actor || 'admin',
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: noCacheHeaders,
      });
    }

    const saved = validated.event;
    if (saved.isDefaultActive) {
      const allEvents = (await readD1Docs(db, COLLECTION_EVENTS)) as CountdownEvent[];
      for (const other of allEvents) {
        if (other.id !== saved.id && other.isDefaultActive) {
          await upsertD1Doc(db, COLLECTION_EVENTS, other.id, {
            ...other,
            isDefaultActive: false,
            updatedAt: new Date().toISOString(),
          });
        }
      }
      const nextSettings = normalizeCountdownSettings({
        ...settings,
        defaultEventId: saved.id,
        updatedBy: auth.actor || 'admin',
        updatedAt: new Date().toISOString(),
      });
      await upsertD1Doc(db, COLLECTION_SETTINGS, 'default', nextSettings);
    }

    await upsertD1Doc(db, COLLECTION_EVENTS, saved.id, saved);
    return new Response(
      JSON.stringify({ success: true, event: saved, message: 'Countdown event saved.' }),
      { status: existingDoc ? 200 : 201, headers: noCacheHeaders }
    );
  }

  // 6. POST /api/countdowns/:id/duplicate
  if (path.startsWith('/api/countdowns/') && path.endsWith('/duplicate') && method === 'POST') {
    if (!hasCountdownPermission(auth, 'create', settings)) return forbidden('create');
    const sourceId = sanitizeCountdownId(
      decodeURIComponent(path.replace('/api/countdowns/', '').replace(/\/duplicate$/, ''))
    );
    const source = sourceId
      ? ((await readD1DocById(db, COLLECTION_EVENTS, sourceId)) as CountdownEvent | null)
      : null;
    if (!source) {
      return new Response(JSON.stringify({ success: false, error: 'Source countdown event not found.' }), {
        status: 404,
        headers: noCacheHeaders,
      });
    }
    const copyId = `cd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const duplicated: CountdownEvent = {
      ...source,
      id: copyId,
      title: `${source.title} (Copy)`.slice(0, 140),
      status: 'draft',
      isActive: false,
      isDefaultActive: false,
      createdBy: auth.actor || 'admin',
      updatedBy: auth.actor || 'admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await upsertD1Doc(db, COLLECTION_EVENTS, duplicated.id, duplicated);
    return new Response(
      JSON.stringify({ success: true, event: duplicated, message: 'Countdown event duplicated as draft.' }),
      { status: 201, headers: noCacheHeaders }
    );
  }

  // 7. PATCH /api/countdowns/:id/status
  if (path.startsWith('/api/countdowns/') && path.endsWith('/status') && (method === 'PATCH' || method === 'POST')) {
    if (!hasCountdownPermission(auth, 'publish', settings)) return forbidden('publish');
    const targetId = sanitizeCountdownId(
      decodeURIComponent(path.replace('/api/countdowns/', '').replace(/\/status$/, ''))
    );
    const existingDoc = targetId
      ? ((await readD1DocById(db, COLLECTION_EVENTS, targetId)) as CountdownEvent | null)
      : null;
    if (!existingDoc) {
      return new Response(JSON.stringify({ success: false, error: 'Countdown event not found.' }), {
        status: 404,
        headers: noCacheHeaders,
      });
    }
    const body = await request.json().catch(() => ({}));
    const validated = validateAndBuildCountdownEvent({
      payload: {
        ...existingDoc,
        isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existingDoc.isActive,
        status: body?.status !== undefined ? body.status : existingDoc.status,
        isDefaultActive: body?.isDefaultActive !== undefined ? Boolean(body.isDefaultActive) : existingDoc.isDefaultActive,
      },
      existing: existingDoc,
      actor: auth.actor || 'admin',
      forceId: existingDoc.id,
    });
    if (!validated.ok) {
      const fail = validated as { ok: false; status: number; error: string };
      return new Response(JSON.stringify({ success: false, error: fail.error }), {
        status: fail.status,
        headers: noCacheHeaders,
      });
    }

    const updated = validated.event;
    if (body?.isDefaultActive === true) {
      const allEvents = (await readD1Docs(db, COLLECTION_EVENTS)) as CountdownEvent[];
      for (const other of allEvents) {
        if (other.id !== updated.id && other.isDefaultActive) {
          await upsertD1Doc(db, COLLECTION_EVENTS, other.id, {
            ...other,
            isDefaultActive: false,
            updatedAt: new Date().toISOString(),
          });
        }
      }
      await upsertD1Doc(
        db,
        COLLECTION_SETTINGS,
        'default',
        normalizeCountdownSettings({
          ...settings,
          defaultEventId: updated.id,
          updatedBy: auth.actor || 'admin',
          updatedAt: new Date().toISOString(),
        })
      );
    } else if (body?.isDefaultActive === false && settings.defaultEventId === updated.id) {
      await upsertD1Doc(
        db,
        COLLECTION_SETTINGS,
        'default',
        normalizeCountdownSettings({
          ...settings,
          defaultEventId: null,
          updatedBy: auth.actor || 'admin',
          updatedAt: new Date().toISOString(),
        })
      );
    }

    await upsertD1Doc(db, COLLECTION_EVENTS, updated.id, updated);
    return new Response(
      JSON.stringify({ success: true, event: updated, message: 'Countdown status updated.' }),
      { headers: noCacheHeaders }
    );
  }

  // 8. DELETE /api/countdowns/:id
  if (path.startsWith('/api/countdowns/') && method === 'DELETE') {
    if (!hasCountdownPermission(auth, 'delete', settings)) return forbidden('delete');
    const targetId = sanitizeCountdownId(decodeURIComponent(path.replace('/api/countdowns/', '')));
    if (!targetId) {
      return new Response(JSON.stringify({ success: false, error: 'Countdown event ID is required.' }), {
        status: 400,
        headers: noCacheHeaders,
      });
    }
    await db
      .prepare('DELETE FROM documents WHERE collection = ? AND id = ?')
      .bind(COLLECTION_EVENTS, targetId)
      .run();
    invalidateCountdownCache();

    if (settings.defaultEventId === targetId) {
      await upsertD1Doc(
        db,
        COLLECTION_SETTINGS,
        'default',
        normalizeCountdownSettings({
          ...settings,
          defaultEventId: null,
          updatedBy: auth.actor || 'admin',
          updatedAt: new Date().toISOString(),
        })
      );
    }

    return new Response(
      JSON.stringify({ success: true, message: 'Countdown event deleted.' }),
      { headers: noCacheHeaders }
    );
  }

  return new Response(JSON.stringify({ success: false, error: 'Countdown endpoint not found.' }), {
    status: 404,
    headers: noCacheHeaders,
  });
}
