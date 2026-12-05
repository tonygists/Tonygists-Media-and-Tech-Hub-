import type { GalleryImage, GallerySection, GalleryUploadSettings } from '../types';
import {
  AUTHORITATIVE_GALLERY_IMAGES,
  AUTHORITATIVE_GALLERY_SECTIONS,
} from '../data/authoritativeGallery';
import {
  buildPublicGalleryShowcasePayload,
  isGalleryImagePublic,
  isGallerySectionPublic,
  normalizeGallerySettings,
  sanitizeGalleryImageWritePayload,
  sanitizeGallerySectionWritePayload,
  sortGalleryImages,
  sortGallerySections,
} from './galleryHelpers';

async function readD1Docs(db: any, collectionName: string): Promise<any[]> {
  if (!db || !db.prepare) return [];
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
    return items;
  } catch {
    return [];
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
}

async function ensureD1GallerySeeded(db: any): Promise<void> {
  if (!db || !db.prepare) return;
  try {
    const marker = await db
      .prepare('SELECT id FROM documents WHERE collection = ? AND id = ?')
      .bind('_system_meta', 'gallery_v1_seeded')
      .first();
    if (marker) return;

    const existingSections = await readD1Docs(db, 'gallery_sections');
    if (existingSections.length === 0) {
      for (const sec of AUTHORITATIVE_GALLERY_SECTIONS) {
        await upsertD1Doc(db, 'gallery_sections', sec.id, sec);
      }
      for (const img of AUTHORITATIVE_GALLERY_IMAGES) {
        await upsertD1Doc(db, 'gallery_images', img.id, img);
      }
    }

    await upsertD1Doc(db, '_system_meta', 'gallery_v1_seeded', {
      id: 'gallery_v1_seeded',
      seededAt: new Date().toISOString(),
    });
  } catch {}
}

export async function getD1GallerySettings(db: any): Promise<GalleryUploadSettings> {
  if (!db || !db.prepare) return normalizeGallerySettings();
  try {
    const row = await db
      .prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
      .bind('gallery_upload_settings', 'default')
      .first();
    if (row?.data) {
      return normalizeGallerySettings(JSON.parse(row.data));
    }
  } catch {}
  return normalizeGallerySettings();
}

export async function handleWorkerGalleryRoutes(params: {
  request: Request;
  db: any;
  corsHeaders: Record<string, string>;
  authorizeAdmin: () => Promise<{ isAdmin: boolean; actor?: string }>;
}): Promise<Response | null> {
  const { request, db, corsHeaders, authorizeAdmin } = params;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!path.startsWith('/api/gallery/')) {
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

  await ensureD1GallerySeeded(db);

  // 1. GET /api/gallery/settings
  if (path === '/api/gallery/settings' && method === 'GET') {
    const settings = await getD1GallerySettings(db);
    return new Response(JSON.stringify({ success: true, settings }), { headers: noCacheHeaders });
  }

  // 2. POST /api/gallery/settings (Admin Only)
  if (path === '/api/gallery/settings' && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
    const auth = await authorizeAdmin();
    if (!auth.isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized administrator access required.' }),
        { status: 401, headers: noCacheHeaders }
      );
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid settings payload.' }),
        { status: 400, headers: noCacheHeaders }
      );
    }
    const existing = await getD1GallerySettings(db);
    const updated = normalizeGallerySettings({
      ...existing,
      ...body,
      id: 'default',
      updatedAt: new Date().toISOString(),
    });
    await upsertD1Doc(db, 'gallery_upload_settings', 'default', updated);
    return new Response(JSON.stringify({ success: true, settings: updated }), { headers: noCacheHeaders });
  }

  // 3. GET /api/gallery/showcase (Public Homepage & Public Gallery Showcase)
  if (path === '/api/gallery/showcase' && method === 'GET') {
    const [sections, images, settings] = await Promise.all([
      readD1Docs(db, 'gallery_sections') as Promise<GallerySection[]>,
      readD1Docs(db, 'gallery_images') as Promise<GalleryImage[]>,
      getD1GallerySettings(db),
    ]);
    const category = url.searchParams.get('category') || undefined;
    const sectionId = url.searchParams.get('sectionId') || undefined;
    const limitParam = url.searchParams.get('limit');
    const offsetParam = url.searchParams.get('offset');
    const homepageMode = url.searchParams.get('mode') !== 'all';

    const payload = buildPublicGalleryShowcasePayload({
      sections,
      images,
      settings,
      category,
      sectionId,
      limit: limitParam ? parseInt(limitParam, 10) : undefined,
      offset: offsetParam ? parseInt(offsetParam, 10) : 0,
      homepageMode,
    });

    return new Response(JSON.stringify({ success: true, ...payload }), { headers: noCacheHeaders });
  }

  // 4. GET /api/gallery/sections
  if (path === '/api/gallery/sections' && method === 'GET') {
    const includeAll = url.searchParams.get('includeAll') === '1';
    const isAdmin = includeAll ? (await authorizeAdmin()).isAdmin : false;
    const [rawSections, rawImages] = await Promise.all([
      readD1Docs(db, 'gallery_sections') as Promise<GallerySection[]>,
      readD1Docs(db, 'gallery_images') as Promise<GalleryImage[]>,
    ]);

    const visibleSections = isAdmin
      ? sortGallerySections(rawSections)
      : sortGallerySections(rawSections.filter(isGallerySectionPublic));

    const publishedIds = new Set(rawSections.filter(isGallerySectionPublic).map((s) => s.id));
    const countMap = new Map<string, number>();
    for (const img of rawImages) {
      if (isAdmin || isGalleryImagePublic(img, publishedIds)) {
        countMap.set(img.sectionId, (countMap.get(img.sectionId) || 0) + 1);
      }
    }

    const enriched = visibleSections.map((sec) => ({
      ...sec,
      imageCount: countMap.get(sec.id) || 0,
    }));

    return new Response(
      JSON.stringify({ success: true, sections: enriched, totalCount: enriched.length }),
      { headers: noCacheHeaders }
    );
  }

  // 5. POST /api/gallery/sections (Admin Only)
  if (path === '/api/gallery/sections' && method === 'POST') {
    const auth = await authorizeAdmin();
    if (!auth.isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized administrator access required.' }),
        { status: 401, headers: noCacheHeaders }
      );
    }
    const body = await request.json().catch(() => null);
    const existingRow = body?.id
      ? await db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('gallery_sections', body.id).first().catch(() => null)
      : null;
    let existingDoc: GallerySection | null = null;
    if (existingRow?.data) {
      try { existingDoc = JSON.parse(existingRow.data); } catch {}
    }

    const sanitized = sanitizeGallerySectionWritePayload(body, existingDoc, auth.actor);
    if (!sanitized.ok) {
      return new Response(
        JSON.stringify({ success: false, error: (sanitized as { ok: false; error: string }).error }),
        { status: 400, headers: noCacheHeaders }
      );
    }
    await upsertD1Doc(db, 'gallery_sections', sanitized.section.id, sanitized.section);
    return new Response(
      JSON.stringify({ success: true, section: sanitized.section, message: 'Gallery section saved permanently.' }),
      { headers: noCacheHeaders }
    );
  }

  // 6. DELETE /api/gallery/sections/:id (Admin Only)
  if (path.startsWith('/api/gallery/sections/') && method === 'DELETE') {
    const auth = await authorizeAdmin();
    if (!auth.isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized administrator access required.' }),
        { status: 401, headers: noCacheHeaders }
      );
    }
    const sectionId = decodeURIComponent(path.replace('/api/gallery/sections/', '').trim());
    if (!sectionId) {
      return new Response(JSON.stringify({ success: false, error: 'Section ID is required.' }), {
        status: 400,
        headers: noCacheHeaders,
      });
    }
    await db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('gallery_sections', sectionId).run();
    const images = (await readD1Docs(db, 'gallery_images')) as GalleryImage[];
    for (const img of images) {
      if (img.sectionId === sectionId) {
        await db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('gallery_images', img.id).run();
      }
    }
    return new Response(
      JSON.stringify({ success: true, message: 'Gallery section deleted permanently.' }),
      { headers: noCacheHeaders }
    );
  }

  // 7. GET /api/gallery/images
  if (path === '/api/gallery/images' && method === 'GET') {
    const includeAll = url.searchParams.get('includeAll') === '1';
    const isAdmin = includeAll ? (await authorizeAdmin()).isAdmin : false;
    const sectionId = url.searchParams.get('sectionId') || undefined;
    const category = url.searchParams.get('category') || undefined;
    const featuredOnly = url.searchParams.get('featured') === 'true';
    const limitParam = url.searchParams.get('limit');
    const offsetParam = url.searchParams.get('offset');
    const limitNum = limitParam ? parseInt(limitParam, 10) : undefined;
    const offsetNum = offsetParam ? Math.max(0, parseInt(offsetParam, 10)) : 0;

    const [rawSections, rawImages] = await Promise.all([
      readD1Docs(db, 'gallery_sections') as Promise<GallerySection[]>,
      readD1Docs(db, 'gallery_images') as Promise<GalleryImage[]>,
    ]);

    const publishedSections = rawSections.filter(isGallerySectionPublic);
    const publishedIds = new Set(publishedSections.map((s) => s.id));
    const sectionMap = new Map(rawSections.map((s) => [s.id, s]));

    let images = isAdmin
      ? sortGalleryImages(rawImages, false)
      : sortGalleryImages(rawImages.filter((img) => isGalleryImagePublic(img, publishedIds)), true);

    if (sectionId) {
      images = images.filter((img) => img.sectionId === sectionId);
    }
    if (featuredOnly) {
      images = images.filter((img) => img.featured === true);
    }
    if (category && category.toLowerCase() !== 'all') {
      images = images.filter((img) => {
        const cat = (img.category || sectionMap.get(img.sectionId)?.category || '').trim().toLowerCase();
        return cat === category.trim().toLowerCase();
      });
    }

    const totalCount = images.length;
    const sliced = typeof limitNum === 'number' && limitNum > 0
      ? images.slice(offsetNum, offsetNum + limitNum)
      : images;

    return new Response(
      JSON.stringify({
        success: true,
        images: sliced,
        totalCount,
        hasMore: offsetNum + sliced.length < totalCount,
        limit: limitNum,
        offset: offsetNum,
      }),
      { headers: noCacheHeaders }
    );
  }

  // 8. POST /api/gallery/images (Admin OR Controlled Community Submission)
  if (path === '/api/gallery/images' && method === 'POST') {
    const auth = await authorizeAdmin();
    const body = await request.json().catch(() => null);
    const settings = await getD1GallerySettings(db);

    const existingRow = body?.id
      ? await db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('gallery_images', body.id).first().catch(() => null)
      : null;
    let existingImg: GalleryImage | null = null;
    if (existingRow?.data) {
      try { existingImg = JSON.parse(existingRow.data); } catch {}
    }

    const targetSectionRow = body?.sectionId
      ? await db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?').bind('gallery_sections', body.sectionId).first().catch(() => null)
      : null;
    let targetSection: GallerySection | null = null;
    if (targetSectionRow?.data) {
      try { targetSection = JSON.parse(targetSectionRow.data); } catch {}
    }

    const sanitized = sanitizeGalleryImageWritePayload({
      payload: body,
      existing: existingImg,
      isAdmin: auth.isAdmin,
      settings,
      section: targetSection,
    });

    if (!sanitized.ok) {
      const fail = sanitized as { ok: false; status: number; error: string };
      return new Response(
        JSON.stringify({ success: false, error: fail.error }),
        { status: fail.status, headers: noCacheHeaders }
      );
    }

    await upsertD1Doc(db, 'gallery_images', sanitized.image.id, sanitized.image);
    return new Response(
      JSON.stringify({ success: true, image: sanitized.image, message: 'Gallery image saved permanently.' }),
      { headers: noCacheHeaders }
    );
  }

  // 9. DELETE /api/gallery/images/:id (Admin Only)
  if (path.startsWith('/api/gallery/images/') && method === 'DELETE') {
    const auth = await authorizeAdmin();
    if (!auth.isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized administrator access required.' }),
        { status: 401, headers: noCacheHeaders }
      );
    }
    const imageId = decodeURIComponent(path.replace('/api/gallery/images/', '').trim());
    if (!imageId) {
      return new Response(JSON.stringify({ success: false, error: 'Image ID is required.' }), {
        status: 400,
        headers: noCacheHeaders,
      });
    }
    await db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('gallery_images', imageId).run();
    return new Response(
      JSON.stringify({ success: true, message: 'Gallery image deleted permanently.' }),
      { headers: noCacheHeaders }
    );
  }

  return new Response(JSON.stringify({ success: false, error: 'Gallery endpoint not found.' }), {
    status: 404,
    headers: noCacheHeaders,
  });
}
