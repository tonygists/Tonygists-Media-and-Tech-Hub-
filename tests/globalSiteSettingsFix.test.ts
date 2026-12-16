/**
 * Global Site & Platform Settings + Social Media Links Regression Suite
 *
 * Verifies:
 *  1. Social Link CRUD helpers (`applySocialLinkSave`, `applySocialLinkDelete`, `resolveAdminSocialLinks`, `resolveAllSocialLinks`)
 *  2. Update Link in-place behavior (no duplicates), visibility hiding (`active: false`), icon persistence, platform migration, and duplicate URL rejection
 *  3. Shared server-side SiteSettings validation & XSS/unsafe-URL rejection (`sanitizeAndValidateSiteSettingsPayload`)
 *  4. Cloudflare Worker & Pages `/api/data/site_settings/main` auth guard (401/403), validation (400), persistence, & GET reload parity
 *  5. Structural wiring checks across Admin & Public components (`GlobalSettingsAdminSection`, `DashboardView`, `BrandCardSocialLinksEditor`, `OtherViews`, `HeaderFooter`, `App`, `AdSenseSlot`)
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
  applySocialLinkDelete,
  applySocialLinkSave,
  resolveAdminSocialLinks,
  resolveAllSocialLinks,
  validateAndNormalizeSocialUrl,
} from '../src/lib/socialUtils';
import { sanitizeAndValidateSiteSettingsPayload } from '../src/lib/siteSettingsValidation';
import { SiteSettings } from '../src/types';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_PROJECT_ID = 'tonygists-media-and-tech-aa176';
const TEST_KID = 'test-global-settings-key-2026';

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

function createMockD1() {
  const docs = new Map<string, { collection: string; id: string; data: string; updated_at: string }>();

  const makeStmt = (sql: string, bindings: any[] = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    const runResult = async () => {
      if (normalized.startsWith('INSERT INTO documents')) {
        const [collection, id, data, updatedAt] = bindings;
        docs.set(`${collection}::${id}`, {
          collection,
          id,
          data: String(data),
          updated_at: String(updatedAt || new Date().toISOString()),
        });
      }
      return { success: true, meta: { changes: 1 } };
    };

    const firstResult = async () => {
      if (normalized.includes('FROM documents') && normalized.includes('WHERE collection = ? AND id = ?')) {
        const [collection, id] = bindings;
        return docs.get(`${collection}::${id}`) || null;
      }
      return null;
    };

    const allResult = async () => {
      if (normalized.includes('FROM documents') && normalized.includes('WHERE collection = ?')) {
        const [collection] = bindings;
        const rows = Array.from(docs.values()).filter((d) => d.collection === collection);
        return { results: rows };
      }
      return { results: [] };
    };

    return {
      bind: (...args: any[]) => makeStmt(sql, args),
      run: runResult,
      first: firstResult,
      all: allResult,
    };
  };

  return {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: any[]) => {
      const results = [];
      for (const s of stmts) results.push(await s.run());
      return results;
    },
    docs,
  };
}

function baseSettings(): SiteSettings {
  return {
    id: 'main',
    siteTitle: 'TonyGists',
    siteDescription: 'Media & Tech Hub',
    heroTitle: 'TonyGists Media & Tech Hub',
    heroSubtitle: 'Independent tech portal',
    contactEmail: 'tonygists@gmail.com',
    contactPhone: '+234 705 801 6223',
    whatsappNumber: '2347058016223',
    contactAddress: 'Lagos, Nigeria',
    socialFacebookUrl: 'https://facebook.com/tonygists',
    socialTwitterUrl: 'https://twitter.com/tonygists1',
    socialLinkedinUrl: 'https://linkedin.com/in/tonygists',
    socialYoutubeUrl: 'https://youtube.com/@tonygiststv',
    socialWhatsappUrl: 'https://wa.me/2347058016223',
    socialInstagramUrl: 'https://instagram.com/tonygists',
    socialTikTokUrl: '',
    socialTelegramUrl: '',
    socialThreadsUrl: '',
    socialGithubUrl: 'https://github.com/tonygists',
    socialDiscordUrl: '',
    socialWebsiteUrl: 'https://www.tonygists.name.ng',
    presetSocialMeta: {},
    customSocialLinks: [],
    smartTestHubOnline: true,
    maintenanceMode: false,
  };
}

async function runTests() {
  console.log('Running Global Site Settings & Social Links Fix Tests...');

  // 1. Editing preset social link (YouTube -> @OfficialTonyGist) updates in place without duplicating
  {
    const initial = baseSettings();
    const res = applySocialLinkSave(initial, {
      editingId: 'preset_socialYoutubeUrl',
      selectedPlatform: 'YouTube',
      url: 'https://www.youtube.com/@OfficialTonyGist',
      icon: '🎥',
      active: true,
    });
    assert.equal(res.ok, true);
    if (!res.ok) throw new Error('Expected ok');
    assert.equal(res.savedId, 'preset_socialYoutubeUrl');
    assert.equal(res.settings.socialYoutubeUrl, 'https://www.youtube.com/@OfficialTonyGist');
    assert.equal(res.settings.presetSocialMeta?.socialYoutubeUrl?.icon, '🎥');
    assert.equal(res.settings.presetSocialMeta?.socialYoutubeUrl?.active, true);
    assert.equal((res.settings.customSocialLinks || []).length, 0);

    const adminList = resolveAdminSocialLinks(res.settings);
    const ytEntries = adminList.filter((l) => l.platform === 'YouTube');
    assert.equal(ytEntries.length, 1, 'YouTube preset must be updated in place with zero duplicates');
    assert.equal(ytEntries[0].url, 'https://www.youtube.com/@OfficialTonyGist');
    assert.equal(ytEntries[0].iconEmoji, '🎥');
  }

  // 2. Adding a new custom social link & rejecting duplicate URLs or invalid/unsafe URLs
  {
    const initial = baseSettings();
    const added = applySocialLinkSave(initial, {
      editingId: null,
      selectedPlatform: 'Snapchat',
      url: 'https://snapchat.com/add/tonygists',
      icon: '👻',
      active: true,
    });
    assert.equal(added.ok, true);
    if (!added.ok) throw new Error('Expected Snapchat add ok');
    assert.equal(added.settings.customSocialLinks?.length, 1);

    // Duplicate URL rejected cleanly (trailing slash differences caught)
    const dupAttempt = applySocialLinkSave(added.settings, {
      editingId: null,
      selectedPlatform: 'Other',
      customPlatformName: 'Snap Mirror',
      url: 'https://snapchat.com/add/tonygists/',
      icon: '🔗',
      active: true,
    });
    assert.equal(dupAttempt.ok, false);
    if (!dupAttempt.ok) {
      assert.match(dupAttempt.error, /already exists/i);
    }

    // Editing custom link updates in place
    const customId = added.settings.customSocialLinks![0].id;
    const edited = applySocialLinkSave(added.settings, {
      editingId: customId,
      selectedPlatform: 'Snapchat',
      url: 'https://snapchat.com/add/officialtonygists',
      icon: '⭐',
      active: true,
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) throw new Error('Expected custom edit ok');
    assert.equal(edited.settings.customSocialLinks?.length, 1);
    assert.equal(edited.settings.customSocialLinks![0].url, 'https://snapchat.com/add/officialtonygists');
    assert.equal(edited.settings.customSocialLinks![0].icon, '⭐');

    // XSS / javascript: URL blocked
    const xssCheck = validateAndNormalizeSocialUrl('javascript:alert(1)');
    assert.equal(xssCheck.valid, false);
  }

  // 3. Hiding a social link keeps it in Admin (HIDDEN) while hiding from Public views
  {
    const initial = baseSettings();
    const hiddenRes = applySocialLinkSave(initial, {
      editingId: 'preset_socialFacebookUrl',
      selectedPlatform: 'Facebook',
      url: 'https://facebook.com/tonygists',
      icon: '📘',
      active: false,
    });
    assert.equal(hiddenRes.ok, true);
    if (!hiddenRes.ok) throw new Error('Expected hide ok');

    const adminLinks = resolveAdminSocialLinks(hiddenRes.settings);
    const fbAdmin = adminLinks.find((l) => l.id === 'preset_socialFacebookUrl');
    assert.ok(fbAdmin);
    assert.equal(fbAdmin?.active, false);

    const publicLinks = resolveAllSocialLinks(hiddenRes.settings);
    const fbPublic = publicLinks.find((l) => l.id === 'preset_socialFacebookUrl');
    assert.equal(fbPublic, undefined, 'Hidden preset link must not appear on public Contact/About/Footer');
  }

  // 4. Deleting a social link removes it cleanly (preset & custom)
  {
    const initial = baseSettings();
    const withCustom = applySocialLinkSave(initial, {
      editingId: null,
      selectedPlatform: 'Pinterest',
      url: 'https://pinterest.com/tonygists',
      icon: '📌',
      active: true,
    });
    assert.equal(withCustom.ok, true);
    if (!withCustom.ok) throw new Error('Expected add ok');

    const customId = withCustom.settings.customSocialLinks![0].id;
    const afterPresetDel = applySocialLinkDelete(withCustom.settings, { id: 'preset_socialTwitterUrl' });
    assert.equal(afterPresetDel.socialTwitterUrl, '');
    assert.equal(
      resolveAllSocialLinks(afterPresetDel).some((l) => l.id === 'preset_socialTwitterUrl'),
      false
    );

    const afterCustomDel = applySocialLinkDelete(afterPresetDel, { id: customId });
    assert.equal(afterCustomDel.customSocialLinks?.length, 0);
  }

  // 5. Server-side validator blocks unsafe protocols & preserves valid fields
  {
    const badSocial = sanitizeAndValidateSiteSettingsPayload({
      socialYoutubeUrl: 'javascript:alert(document.cookie)',
    });
    assert.equal(badSocial.ok, false);

    const badLogo = sanitizeAndValidateSiteSettingsPayload({
      logoUrl: 'data:text/html,<script>alert(1)</script>',
    });
    assert.equal(badLogo.ok, false);

    const badEmail = sanitizeAndValidateSiteSettingsPayload({
      contactEmail: 'not-an-email',
    });
    assert.equal(badEmail.ok, false);

    const goodSave = sanitizeAndValidateSiteSettingsPayload(
      {
        siteTitle: '  TonyGists Global  ',
        socialYoutubeUrl: 'https://www.youtube.com/@OfficialTonyGist',
        customSocialLinks: [
          {
            id: 'c_1',
            platform: 'Snapchat',
            label: 'Snapchat',
            url: 'https://snapchat.com/add/tonygists',
            icon: '👻',
            active: true,
          },
          {
            id: 'c_dup',
            platform: 'Snapchat',
            url: 'https://snapchat.com/add/tonygists/',
            active: true,
          },
        ],
        presetSocialMeta: {
          socialYoutubeUrl: { icon: '🎥', active: true, platform: 'YouTube' },
        },
      },
      baseSettings(),
      'main'
    );
    assert.equal(goodSave.ok, true);
    if (!goodSave.ok) throw new Error('Expected goodSave ok');
    assert.equal(goodSave.settings.siteTitle, 'TonyGists Global');
    assert.equal(goodSave.settings.customSocialLinks.length, 1, 'Duplicate customSocialLinks should be deduplicated server-side');
    assert.equal(goodSave.settings.customSocialLinks[0].icon, '👻');
  }

  // 6. Worker & Cloudflare Pages Function API end-to-end persistence & auth checks
  clearFirebaseJwksCacheForTests();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url === FIREBASE_JWKS_URL) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  try {
    const mockD1 = createMockD1();
    const env = { DB: mockD1 };
    const adminToken = signFirebaseJwt({ email: SUPER_ADMIN_EMAIL, email_verified: true });
    const nonAdminToken = signFirebaseJwt({ email: 'visitor@example.com', email_verified: true });

    // Unauthenticated PUT -> 401/403 rejected
    const unauthReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteTitle: 'Hacked' }),
    });
    const unauthRes = await worker.fetch(unauthReq, env as any, {} as any);
    assert.ok(unauthRes.status === 401 || unauthRes.status === 403, `Expected 401/403, got ${unauthRes.status}`);

    // Non-admin PUT -> 403 rejected
    const nonAdminReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${nonAdminToken}`,
      },
      body: JSON.stringify({ siteTitle: 'Hacked' }),
    });
    const nonAdminRes = await worker.fetch(nonAdminReq, env as any, {} as any);
    assert.ok(nonAdminRes.status === 401 || nonAdminRes.status === 403, `Expected 401/403, got ${nonAdminRes.status}`);

    // Admin PUT with malicious javascript: URL -> 400 rejected
    const badWorkerReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ socialYoutubeUrl: 'javascript:alert(1)' }),
    });
    const badWorkerRes = await worker.fetch(badWorkerReq, env as any, {} as any);
    assert.equal(badWorkerRes.status, 400);

    // Admin PUT via Worker saves updated link + full site settings -> 200
    const updatedPayload: SiteSettings = {
      ...baseSettings(),
      siteTitle: 'TonyGists Digital',
      siteDescription: 'Global Tech Ecosystem',
      footerCopyrightText: '© 2026 TonyGists Digital. All Rights Reserved.',
      globalSeoTitle: 'TonyGists Digital | Official Hub',
      globalSeoDescription: 'Global software, media, and CBT solutions.',
      adsenseClientId: 'ca-pub-9999888877776666',
      adsEnabled: true,
      googleAnalyticsId: 'G-TEST123456',
      googleAnalyticsActive: true,
      maintenanceMode: true,
      socialYoutubeUrl: 'https://www.youtube.com/@OfficialTonyGist',
      presetSocialMeta: {
        socialYoutubeUrl: { icon: '🎥', active: true, platform: 'YouTube' },
      },
    };

    const saveWorkerReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(updatedPayload),
    });
    const saveWorkerRes = await worker.fetch(saveWorkerReq, env as any, {} as any);
    assert.equal(saveWorkerRes.status, 200);
    const savedWorkerJson: any = await saveWorkerRes.json();
    assert.equal(savedWorkerJson.socialYoutubeUrl, 'https://www.youtube.com/@OfficialTonyGist');
    assert.equal(savedWorkerJson.maintenanceMode, true);
    assert.equal(savedWorkerJson.adsenseClientId, 'ca-pub-9999888877776666');

    // Public GET reads persisted settings uncached
    const getWorkerReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'GET',
    });
    const getWorkerRes = await worker.fetch(getWorkerReq, env as any, {} as any);
    assert.equal(getWorkerRes.status, 200);
    assert.match(getWorkerRes.headers.get('Cache-Control') || '', /no-store|no-cache/i);
    const fetchedJson: any = await getWorkerRes.json();
    assert.equal(fetchedJson.socialYoutubeUrl, 'https://www.youtube.com/@OfficialTonyGist');
    assert.equal(fetchedJson.footerCopyrightText, '© 2026 TonyGists Digital. All Rights Reserved.');
    assert.equal(fetchedJson.presetSocialMeta?.socialYoutubeUrl?.icon, '🎥');

    // Pages Function parity check
    const savePagesReq = new Request('https://www.tonygists.name.ng/api/data/site_settings/main', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ...fetchedJson,
        contactAddress: 'Abuja & Lagos, Nigeria',
        maintenanceMode: false,
      }),
    });
    const savePagesRes = await pagesOnRequest({ request: savePagesReq, env } as any);
    assert.equal(savePagesRes.status, 200);
    const pagesSavedJson: any = await savePagesRes.json();
    assert.equal(pagesSavedJson.contactAddress, 'Abuja & Lagos, Nigeria');
    assert.equal(pagesSavedJson.maintenanceMode, false);
    assert.equal(pagesSavedJson.socialYoutubeUrl, 'https://www.youtube.com/@OfficialTonyGist');
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwksCacheForTests();
  }

  // 7. Structural code regression guards across UI files
  {
    const rootDir = process.cwd();
    const globalSectionSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/views/admin/GlobalSettingsAdminSection.tsx'),
      'utf8'
    );
    assert.match(globalSectionSrc, /setSiteSettings=\{setSiteSettings\}/, 'GlobalSettingsAdminSection must pass setSiteSettings');
    assert.match(globalSectionSrc, /onPersistSettings=\{persistSettingsDirect\}/, 'GlobalSettingsAdminSection must pass onPersistSettings');

    const dashboardSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/views/DashboardView.tsx'),
      'utf8'
    );
    assert.match(
      dashboardSrc,
      /onPersistSettings=\{handlePersistSiteSettingsObject\}/,
      'DashboardView must pass onPersistSettings to GlobalSettingsAdminSection'
    );

    const brandEditorSrc = fs
      .readFileSync(path.join(rootDir, 'src/components/admin/BrandCardSocialLinksEditor.tsx'), 'utf8')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    assert.equal(/<form[\s>]/i.test(brandEditorSrc), false, 'BrandCardSocialLinksEditor must not use nested <form> tags');

    const otherViewsSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/views/OtherViews.tsx'),
      'utf8'
    );
    assert.match(
      otherViewsSrc,
      /socialFacebookUrl:\s*settings\s*\?\s*\(settings\.socialFacebookUrl\s*\?\?\s*''\)/,
      'OtherViews must use nullish coalescing so deleted social links do not revert to hardcoded defaults'
    );

    const headerFooterSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/HeaderFooter.tsx'),
      'utf8'
    );
    assert.match(headerFooterSrc, /subscribeToSiteSettings/);
    assert.match(headerFooterSrc, /emoji=\{social\.iconEmoji\}/);
    assert.match(headerFooterSrc, /footerCopyrightText/);

    const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
    assert.match(appSrc, /globalSeoTitle/);
    assert.match(appSrc, /faviconUrl/);
    assert.match(appSrc, /maintenanceMode/);
    assert.match(appSrc, /resolveAllSocialLinks/);
  }

  console.log('ALL GLOBAL SITE SETTINGS & SOCIAL LINKS FIX TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
