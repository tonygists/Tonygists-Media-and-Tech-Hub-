/**
 * Gallery Showcase & Dynamic Admin Integration Test Suite
 *
 * Verifies:
 *   1. Pure gallery helper curation, filtering, ordering, pagination & zero fake fallbacks
 *   2. Worker & Pages Functions API endpoints (/api/gallery/showcase, /sections, /images, /settings)
 *   3. Strict public filtering (excludes draft albums, images in draft albums, pending, rejected, published:false)
 *   4. Admin auth enforcement across /api/gallery/* and /api/data/gallery_*
 *   5. Community submission moderation coercion when userUploadsEnabled is enabled
 *   6. Real backup preservation & frontend copy/zero-placeholder structural checks
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import {
  clearFirebaseJwksCacheForTests,
  SUPER_ADMIN_EMAIL,
} from '../src/lib/firebaseTokenVerifier';
import {
  buildPublicGalleryShowcasePayload,
  isGalleryImagePublic,
  isGallerySectionPublic,
  normalizeGallerySettings,
  sanitizeGalleryImageWritePayload,
  sortGallerySections,
} from '../src/lib/galleryHelpers';
import type { GalleryImage, GallerySection } from '../src/types';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-gallery-showcase-key-2026';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const publicJwk = publicKey.export({ format: 'jwk' }) as Record<string, any>;
publicJwk.kid = TEST_KID;
publicJwk.use = 'sig';
publicJwk.alg = 'RS256';

function b64UrlJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signFirebaseJwt(claims: Record<string, any>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', kid: TEST_KID, typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    aud: FIREBASE_PROJECT_ID,
    auth_time: nowSec - 60,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    sub: claims.sub || 'uid_super_admin',
    user_id: claims.sub || 'uid_super_admin',
    ...claims,
  };
  const signingInput = `${b64UrlJson(header)}.${b64UrlJson(payload)}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), privateKey)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${signingInput}.${signature}`;
}

function createGalleryMockD1() {
  const docs = new Map<
    string,
    { collection: string; id: string; data: string; updated_at: string }
  >();
  const docKey = (collection: string, id: string) => `${collection}::${id}`;

  const db: any = {
    docs,
    async batch(stmts: any[]) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
    prepare(sql: string) {
      let args: any[] = [];
      const stmt = {
        bind(...params: any[]) {
          args = params;
          return stmt;
        },
        async run() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/^CREATE TABLE/i.test(norm) || /^CREATE INDEX/i.test(norm)) {
            return { success: true };
          }
          if (/^INSERT INTO documents/i.test(norm)) {
            const [collection, id, data, updated_at] = args;
            const k = docKey(String(collection), String(id));
            if (/ON CONFLICT\(collection, id\) DO NOTHING/i.test(norm) && docs.has(k)) {
              return { success: true };
            }
            docs.set(k, {
              collection: String(collection),
              id: String(id),
              data: String(data),
              updated_at: String(updated_at || new Date().toISOString()),
            });
            return { success: true };
          }
          if (/^DELETE FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            docs.delete(docKey(String(args[0]), String(args[1])));
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \? AND id = \?/i.test(norm)) {
            return docs.get(docKey(String(args[0]), String(args[1]))) || null;
          }
          return null;
        },
        async all() {
          const norm = sql.replace(/\s+/g, ' ').trim();
          if (/FROM documents WHERE collection = \?/i.test(norm)) {
            const col = String(args[0]);
            const results = Array.from(docs.values()).filter((d) => d.collection === col);
            return { results };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };

  return db;
}

const adminJwt = signFirebaseJwt({
  email: SUPER_ADMIN_EMAIL,
  email_verified: true,
});

const originalFetch = globalThis.fetch;

async function withMockedJwks<T>(fn: () => Promise<T>): Promise<T> {
  clearFirebaseJwksCacheForTests();
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.startsWith(FIREBASE_JWKS_URL)) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch in gallery test: ${url}`);
  }) as typeof fetch;

  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }
}

async function runTests() {
  console.log('Running Gallery Showcase & Admin Controls verification suite...\n');

  // 1. Unit tests for galleryHelpers curation, strict visibility, ordering & empty DB
  {
    const emptyPayload = buildPublicGalleryShowcasePayload({
      sections: [],
      images: [],
      settings: undefined,
      homepageMode: true,
    });
    assert.equal(emptyPayload.albums.length, 0, 'Empty DB must render zero albums (no hardcoded fallback)');
    assert.equal(emptyPayload.images.length, 0, 'Empty DB must render zero images (no hardcoded fallback)');
    assert.equal(emptyPayload.totalImagesCount, 0);
    assert.deepEqual(emptyPayload.categories, ['All']);

    const sections: GallerySection[] = [
      {
        id: 'sec_pub_nonfeat',
        title: 'Published General Album',
        slug: 'published-general',
        category: 'Events',
        displayStyle: 'grid',
        displayOrder: 1,
        featured: false,
        status: 'published',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'sec_pub_feat',
        title: 'Featured Tech Meetup',
        slug: 'featured-tech-meetup',
        category: 'Tech',
        displayStyle: 'grid',
        displayOrder: 20,
        featured: true,
        featuredOrder: 1,
        status: 'published',
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'sec_draft',
        title: 'Secret Draft Album',
        slug: 'secret-draft',
        category: 'Events',
        displayStyle: 'grid',
        displayOrder: 0,
        featured: true,
        status: 'draft',
        createdAt: '2026-01-03T00:00:00Z',
        updatedAt: '2026-01-03T00:00:00Z',
      },
    ];

    const images: GalleryImage[] = [
      {
        id: 'img_visible_1',
        sectionId: 'sec_pub_nonfeat',
        imageUrl: 'https://tonygists.name.ng/uploads/a.jpg',
        displayOrder: 20,
        featured: false,
        published: true,
        status: 'approved',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'img_visible_featured',
        sectionId: 'sec_pub_feat',
        imageUrl: 'https://tonygists.name.ng/uploads/b.jpg',
        displayOrder: 30,
        featured: true,
        published: true,
        status: 'approved',
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'img_pending',
        sectionId: 'sec_pub_feat',
        imageUrl: 'https://tonygists.name.ng/uploads/pending.jpg',
        displayOrder: 1,
        featured: true,
        published: false,
        status: 'pending',
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'img_rejected',
        sectionId: 'sec_pub_feat',
        imageUrl: 'https://tonygists.name.ng/uploads/rejected.jpg',
        displayOrder: 2,
        featured: true,
        published: false,
        status: 'rejected',
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'img_unpublished',
        sectionId: 'sec_pub_feat',
        imageUrl: 'https://tonygists.name.ng/uploads/hidden.jpg',
        displayOrder: 3,
        featured: true,
        published: false,
        status: 'approved',
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'img_in_draft_album',
        sectionId: 'sec_draft',
        imageUrl: 'https://tonygists.name.ng/uploads/draft-leak.jpg',
        displayOrder: 1,
        featured: true,
        published: true,
        status: 'approved',
        createdAt: '2026-01-03T00:00:00Z',
        updatedAt: '2026-01-03T00:00:00Z',
      },
    ];

    const payload = buildPublicGalleryShowcasePayload({
      sections,
      images,
      settings: normalizeGallerySettings({ homepageMaxAlbums: 6, homepageMaxPictures: 8 }),
      homepageMode: true,
    });

    assert.deepEqual(
      payload.albums.map((a) => a.id),
      ['sec_pub_feat', 'sec_pub_nonfeat'],
      'Draft album excluded; featured album prioritized first'
    );
    assert.deepEqual(
      payload.images.map((i) => i.id),
      ['img_visible_featured', 'img_visible_1'],
      'Pending, rejected, unpublished, and draft-album images must all be excluded; featured image sorted first'
    );

    const featOnly = buildPublicGalleryShowcasePayload({
      sections,
      images,
      settings: {
        showOnlyFeaturedAlbumsOnHomepage: true,
        showOnlyFeaturedPicturesOnHomepage: true,
      },
      homepageMode: true,
    });
    assert.deepEqual(featOnly.albums.map((a) => a.id), ['sec_pub_feat']);
    assert.deepEqual(featOnly.images.map((i) => i.id), ['img_visible_featured']);

    const paged1 = buildPublicGalleryShowcasePayload({
      sections,
      images,
      limit: 1,
      offset: 0,
      homepageMode: true,
    });
    assert.equal(paged1.images.length, 1);
    assert.equal(paged1.images[0].id, 'img_visible_featured');
    assert.equal(paged1.hasMoreImages, true);

    const paged2 = buildPublicGalleryShowcasePayload({
      sections,
      images,
      limit: 1,
      offset: 1,
      homepageMode: true,
    });
    assert.equal(paged2.images.length, 1);
    assert.equal(paged2.images[0].id, 'img_visible_1');
    assert.equal(paged2.hasMoreImages, false);

    assert.equal(isGallerySectionPublic(sections[2]), false);
    assert.equal(isGalleryImagePublic(images[4], new Set(['sec_pub_feat'])), false);
    console.log('✓ Test 1 passed: Gallery curation helpers, ordering, pagination & strict visibility');
  }

  // 2. Worker & Pages Functions API, Security & Moderation Tests
  await withMockedJwks(async () => {
    const db = createGalleryMockD1();
    const env: any = { DB: db, R2_BUCKET: {} as any };
    const ctx: any = { waitUntil() {}, passThroughOnException() {} };

    // 2a. First-boot showcase returns real authoritative NYSC album & 7 real images (zero editorial stock)
    const showcaseRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/showcase'),
      env,
      ctx
    );
    assert.equal(showcaseRes.status, 200);
    assert.match(showcaseRes.headers.get('Cache-Control') || '', /no-store/i);
    const showcaseJson = (await showcaseRes.json()) as any;
    assert.equal(showcaseJson.success, true);
    assert.equal(showcaseJson.albums.length, 1);
    assert.equal(showcaseJson.albums[0].id, 'sec_1787768781310_7yyg2');
    assert.equal(showcaseJson.images.length, 7);
    assert.ok(
      showcaseJson.images.every((img: any) => !String(img.imageUrl).includes('/images/editorial/')),
      'Showcase must never contain stock editorial fallback images'
    );

    // 2b. Unauthenticated writes MUST fail with 401
    for (const req of [
      new Request('https://www.tonygists.name.ng/api/gallery/sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'hack_sec', title: 'Hack' }),
      }),
      new Request('https://www.tonygists.name.ng/api/gallery/sections/sec_1787768781310_7yyg2', {
        method: 'DELETE',
      }),
      new Request('https://www.tonygists.name.ng/api/gallery/images/img_1', {
        method: 'DELETE',
      }),
      new Request('https://www.tonygists.name.ng/api/gallery/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userUploadsEnabled: true }),
      }),
      new Request('https://www.tonygists.name.ng/api/data/gallery_sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'hack_data', title: 'Hack' }),
      }),
      new Request('https://www.tonygists.name.ng/api/data/gallery_images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'hack_img', sectionId: 'sec_1787768781310_7yyg2', imageUrl: 'https://x.com/a.jpg' }),
      }),
    ]) {
      const res = await worker.fetch(req, env, ctx);
      assert.equal(res.status, 401, `Unauthenticated request to ${req.url} must return 401`);
    }

    // 2c. Community upload rejected (403) when userUploadsEnabled === false
    const blockedUploadRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'img_community_blocked',
          sectionId: 'sec_1787768781310_7yyg2',
          imageUrl: 'https://tonygists.name.ng/uploads/test.jpg',
        }),
      }),
      env,
      ctx
    );
    assert.equal(blockedUploadRes.status, 403);

    // 2d. Admin creates draft album + unpublished/pending images -> hidden from public
    const createDraftRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/sections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          id: 'sec_draft_test',
          title: 'Private Draft Event',
          category: 'Summit',
          status: 'draft',
          featured: true,
        }),
      }),
      env,
      ctx
    );
    assert.equal(createDraftRes.status, 200);

    const createHiddenImgRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          id: 'img_unpub_test',
          sectionId: 'sec_1787768781310_7yyg2',
          imageUrl: 'https://tonygists.name.ng/uploads/unpub.jpg',
          caption: 'Hidden until published',
          status: 'approved',
          published: false,
        }),
      }),
      env,
      ctx
    );
    assert.equal(createHiddenImgRes.status, 200);

    // Public list & includeAll=1 spoof without auth must NOT reveal draft album or unpublished image
    const publicSectionsSpoof = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/sections?includeAll=1'),
      env,
      ctx
    );
    const spoofSecJson = (await publicSectionsSpoof.json()) as any;
    assert.equal(
      spoofSecJson.sections.some((s: any) => s.id === 'sec_draft_test'),
      false,
      'Unauthenticated includeAll=1 must NOT leak draft albums'
    );

    const publicImagesSpoof = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/images?includeAll=1'),
      env,
      ctx
    );
    const spoofImgJson = (await publicImagesSpoof.json()) as any;
    assert.equal(
      spoofImgJson.images.some((i: any) => i.id === 'img_unpub_test'),
      false,
      'Unauthenticated includeAll=1 must NOT leak unpublished images'
    );

    const publicDataSections = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/data/gallery_sections'),
      env,
      ctx
    );
    const publicDataSecJson = (await publicDataSections.json()) as any;
    const publicDataItems = Array.isArray(publicDataSecJson) ? publicDataSecJson : (publicDataSecJson?.items || []);
    assert.equal(
      publicDataItems.some((s: any) => s.id === 'sec_draft_test'),
      false,
      '/api/data/gallery_sections must exclude draft albums for unauthenticated visitors'
    );

    // 2e. Admin publishes album + enables featured + updates showcase settings
    await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/sections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          id: 'sec_draft_test',
          title: 'Private Draft Event',
          status: 'published',
          featured: true,
          featuredOrder: 1,
        }),
      }),
      env,
      ctx
    );

    await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          id: 'img_unpub_test',
          sectionId: 'sec_draft_test',
          published: true,
          featured: true,
        }),
      }),
      env,
      ctx
    );

    const saveSettingsRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          userUploadsEnabled: true,
          moderationRequired: true,
          homepageMaxAlbums: 1,
          homepageMaxPictures: 2,
          showOnlyFeaturedAlbumsOnHomepage: true,
        }),
      }),
      env,
      ctx
    );
    assert.equal(saveSettingsRes.status, 200);

    // Showcase now prioritizes featured album & enforces homepageMaxAlbums=1, homepageMaxPictures=2
    const updatedShowcaseRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/showcase'),
      env,
      ctx
    );
    const updatedShowcase = (await updatedShowcaseRes.json()) as any;
    assert.equal(updatedShowcase.albums.length, 1);
    assert.equal(updatedShowcase.albums[0].id, 'sec_draft_test');
    assert.equal(updatedShowcase.images.length, 2);
    assert.equal(updatedShowcase.images[0].id, 'img_unpub_test');
    assert.equal(updatedShowcase.hasMoreImages, true);

    // 2f. Community upload coercion: even if client tries to force status:'approved', published:true, featured:true,
    // backend forces status:'pending', published:false, featured:false when moderationRequired is true!
    const communityUploadRes = await worker.fetch(
      new Request('https://www.tonygists.name.ng/api/gallery/images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'img_community_forged',
          sectionId: 'sec_draft_test',
          imageUrl: 'https://tonygists.name.ng/uploads/community.jpg',
          status: 'approved',
          published: true,
          featured: true,
        }),
      }),
      env,
      ctx
    );
    assert.equal(communityUploadRes.status, 200);
    const communityJson = (await communityUploadRes.json()) as any;
    assert.equal(communityJson.image.status, 'pending');
    assert.equal(communityJson.image.published, false);
    assert.equal(communityJson.image.featured, false);

    // 2g. Pages Function parity check
    const pagesShowcaseRes = await pagesOnRequest({
      request: new Request('https://www.tonygists.name.ng/api/gallery/showcase'),
      env,
    });
    assert.equal(pagesShowcaseRes.status, 200);
    const pagesJson = (await pagesShowcaseRes.json()) as any;
    assert.equal(pagesJson.success, true);
    assert.equal(pagesJson.albums[0].id, 'sec_draft_test');

    console.log('✓ Test 2 passed: Worker & Pages API endpoints, auth enforcement & moderation coercion');
  });

  // 3. Real backup files & frontend structural assertions
  {
    const rootDir = path.resolve(process.cwd());
    const backupSections = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'data/backup/gallery_sections.json'), 'utf8')
    );
    const backupImages = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'data/backup/gallery_images.json'), 'utf8')
    );
    assert.equal(backupSections.length, 1);
    assert.equal(backupSections[0].id, 'sec_1787768781310_7yyg2');
    assert.equal(backupImages.length, 7);

    const homeViewSource = fs.readFileSync(
      path.join(rootDir, 'src/components/views/HomeView.tsx'),
      'utf8'
    );
    assert.ok(homeViewSource.includes('GalleryShowcaseSection'), 'HomeView must render GalleryShowcaseSection');

    const showcaseSource = fs.readFileSync(
      path.join(rootDir, 'src/components/home/GalleryShowcaseSection.tsx'),
      'utf8'
    );
    assert.ok(showcaseSource.includes('GALLERY PICTURES &amp; MOMENTS') || showcaseSource.includes('GALLERY PICTURES & MOMENTS'));
    assert.ok(
      showcaseSource.includes(
        'Explore memorable moments, events, activities, achievements and experiences from the Tongists community.'
      )
    );
    assert.ok(showcaseSource.includes('VIEW ALL GALLERY'));

    const dbSource = fs.readFileSync(path.join(rootDir, 'src/lib/db.ts'), 'utf8');
    assert.ok(dbSource.includes('export const DEFAULT_GALLERY_SECTIONS: GallerySection[] = [];'));
    assert.ok(dbSource.includes('export const DEFAULT_GALLERY_IMAGES: GalleryImage[] = [];'));

    const fallbackSource = fs.readFileSync(path.join(rootDir, 'src/lib/imageFallback.ts'), 'utf8');
    assert.equal(
      fallbackSource.includes('/images/editorial/'),
      false,
      'imageFallback.ts must not inject fake /images/editorial/ stock photos'
    );

    const viewSource = fs.readFileSync(
      path.join(rootDir, 'src/components/views/GalleryPicturesView.tsx'),
      'utf8'
    );
    assert.equal(
      viewSource.includes('DEFAULT_GALLERY_SECTIONS'),
      false,
      'GalleryPicturesView must not initialize from hardcoded fake default sections'
    );

    console.log('✓ Test 3 passed: Backup preservation & zero-placeholder frontend structural checks');
  }

  console.log('\nALL GALLERY SHOWCASE TESTS PASSED SUCCESSFULLY!');
}

runTests().catch((err) => {
  console.error('❌ Gallery Showcase Test Suite Failed:', err);
  process.exit(1);
});
