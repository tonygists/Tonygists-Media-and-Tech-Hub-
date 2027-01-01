import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isProtectedAdminPath,
  sanitizeInternalRoute,
} from '../src/lib/authRedirect';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

test('isProtectedAdminPath recognizes /admin, /admin/*, /dashboard, /dashboard/* only', () => {
  assert.equal(isProtectedAdminPath('/admin'), true);
  assert.equal(isProtectedAdminPath('/admin/blog_posts'), true);
  assert.equal(isProtectedAdminPath('/ADMIN/newsletter-scheduling?page=2'), true);
  assert.equal(isProtectedAdminPath('/dashboard'), true);
  assert.equal(isProtectedAdminPath('/dashboard/settings#top'), true);
  assert.equal(isProtectedAdminPath('/blog'), false);
  assert.equal(isProtectedAdminPath('/administrator'), false);
  assert.equal(isProtectedAdminPath('/'), false);
  assert.equal(isProtectedAdminPath(null), false);
});

test('sanitizeInternalRoute preserves /admin/blog_posts and blocks unsafe redirects', () => {
  assert.equal(sanitizeInternalRoute('/admin/blog_posts'), '/admin/blog_posts');
  assert.equal(
    sanitizeInternalRoute('https://www.tonygists.name.ng/admin/blog_posts?tab=published'),
    '/admin/blog_posts?tab=published'
  );
  assert.equal(sanitizeInternalRoute('https://evil.example/admin/blog_posts'), null);
  assert.equal(sanitizeInternalRoute('//evil.example/admin'), null);
  assert.equal(sanitizeInternalRoute('javascript:alert(1)'), null);
});

test('firebase.ts uses single app init, durable persistence, and awaits persistence before auth calls', () => {
  const src = read('src/lib/firebase.ts');
  assert.match(src, /getApps\(\)\.length\s*>\s*0\s*\?\s*getApp\(\)\s*:\s*initializeApp/);
  assert.match(src, /initializeAuth\(app,\s*\{[\s\S]*indexedDBLocalPersistence[\s\S]*browserLocalPersistence/);
  assert.match(src, /export function ensureAuthPersistence/);
  assert.match(src, /export async function waitForAuthInit/);
  assert.match(src, /loginWithGoogle[\s\S]{0,160}await ensureAuthPersistence\(\)/);
  assert.match(src, /loginWithGoogleRedirect[\s\S]{0,360}await ensureAuthPersistence\(\)/);
  assert.match(src, /checkRedirectLoginResult[\s\S]{0,240}await ensureAuthPersistence\(\)/);
  assert.match(src, /loginWithEmail[\s\S]{0,160}await ensureAuthPersistence\(\)/);
  assert.match(src, /logoutUser[\s\S]{0,220}sessionStorage\.removeItem\('tg_admin_email'\)/);
});

test('App.tsx waits for auth init + claims check, handles redirect once, and resets cleanly on logout', () => {
  const src = read('src/App.tsx');
  assert.match(src, /isUserAuthorizedAdminWithClaims/);
  assert.match(src, /waitForAuthInit/);
  assert.match(src, /initialRedirectConsumed/);
  assert.match(src, /authSeqRef/);
  assert.match(src, /authChecking=\{authChecking\}/);
  assert.match(src, /onAuthSuccess=\{handleLoginSuccess\}/);
  assert.match(src, /handleLogout[\s\S]{0,360}handleNavigate\('home'\)/);
  // Security invariant: never read tg_admin_email to grant admin access
  assert.doesNotMatch(src, /getItem\(['"]tg_admin_email['"]\)/);
});

test('DashboardView gates AdminLoginPortal behind authChecking and forwards onAuthSuccess', () => {
  const src = read('src/components/views/DashboardView.tsx');
  const authGateIdx = src.indexOf('if (authChecking)');
  const loginPortalIdx = src.indexOf('if (!user)');
  assert.ok(authGateIdx !== -1, 'DashboardView must check authChecking');
  assert.ok(loginPortalIdx !== -1, 'DashboardView must check !user');
  assert.ok(authGateIdx < loginPortalIdx, 'authChecking gate must run before !user login screen');
  assert.match(src, /if \(onAuthSuccess\) onAuthSuccess\(loggedInUser, adminStatus\)/);
});

test('AdminLoginPortal and LoginModal preserve exact /admin/* route instead of hardcoding /admin or /dashboard', () => {
  const portal = read('src/components/admin/AdminLoginPortal.tsx');
  assert.match(portal, /isProtectedAdminPath\(window\.location\.pathname\)/);
  assert.doesNotMatch(portal, /href="https:\/\/tonygists\.name\.ng\/dashboard"/);
  assert.doesNotMatch(portal, /saveAuthReturnState\(\{\s*tab:\s*'dashboard',\s*url:\s*'\/admin'\s*\}\)/);

  const modal = read('src/components/LoginModal.tsx');
  assert.match(modal, /isProtectedAdminPath\(window\.location\.pathname\)/);
  assert.doesNotMatch(modal, /url:\s*isAdminMode\s*\?\s*'\/dashboard'/);
});

test('No source file grants admin authorization from localStorage or sessionStorage tg_admin_email', () => {
  const files = [
    'src/App.tsx',
    'src/lib/firebase.ts',
    'src/components/views/DashboardView.tsx',
    'src/components/admin/AdminLoginPortal.tsx',
    'src/components/LoginModal.tsx',
  ];
  for (const file of files) {
    const src = read(file);
    assert.doesNotMatch(
      src,
      /(sessionStorage|localStorage)\.getItem\(['"]tg_admin_email['"]\)/,
      `${file} must not trust stored tg_admin_email`
    );
  }
});

console.log('ALL ADMIN AUTH PERSISTENCE TESTS PASSED');
