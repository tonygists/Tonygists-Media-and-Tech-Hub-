import assert from 'node:assert/strict';
import {
  MAX_NEWSLETTER_IMAGE_BYTES,
  inferCanonicalImageMimeType,
  normalizePersistedEmailImages,
  removeEmailImageReferencesFromHtml,
  resolveReachableUploadUrl,
  serializeEmailImagesForPayload,
  validateNewsletterImageFile,
} from '../src/lib/newsletterImageHelper';
import { onRequest as uploadsOnRequest } from '../functions/uploads/[[catchall]]';

async function runTests() {
  console.log('Running Newsletter Image Attachment & /uploads/* Media Delivery Test Suite...\n');

  // 1. Validate supported image formats (JPG, JPEG, PNG, WEBP) + edge cases
  assert.equal(inferCanonicalImageMimeType({ name: 'photo.jpg', type: 'image/jpg' }), 'image/jpeg');
  assert.equal(inferCanonicalImageMimeType({ name: 'photo.jpeg', type: 'image/pjpeg' }), 'image/jpeg');
  assert.equal(inferCanonicalImageMimeType({ name: 'banner.png', type: '' }), 'image/png');
  assert.equal(inferCanonicalImageMimeType({ name: 'hero.webp', type: '' }), 'image/webp');

  assert.equal(validateNewsletterImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validateNewsletterImageFile({ name: 'photo.jpeg', type: 'image/jpeg', size: 2048 }).valid, true);
  assert.equal(validateNewsletterImageFile({ name: 'photo.png', type: 'image/png', size: 4096 }).valid, true);
  assert.equal(validateNewsletterImageFile({ name: 'photo.webp', type: 'image/webp', size: 4096 }).valid, true);
  // Android gallery pickers sometimes omit file.type
  const androidPick = validateNewsletterImageFile({ name: 'IMG_20261124.WEBP', type: '', size: 51200 });
  assert.equal(androidPick.valid, true);
  assert.equal(androidPick.mimeType, 'image/webp');

  // Reject invalid / oversized / empty files
  assert.equal(validateNewsletterImageFile({ name: 'doc.pdf', type: 'application/pdf', size: 2048 }).valid, false);
  assert.equal(validateNewsletterImageFile({ name: 'vector.svg', type: 'image/svg+xml', size: 2048 }).valid, false);
  assert.equal(validateNewsletterImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid, false);
  assert.equal(
    validateNewsletterImageFile({ name: 'huge.jpg', type: 'image/jpeg', size: MAX_NEWSLETTER_IMAGE_BYTES + 1 }).valid,
    false
  );
  console.log('✅ Test 1 passed: Image format, Android blank-MIME & size validations verified.');

  // 2. Reachable URL resolution, persistence normalization & HTML reference stripping
  assert.equal(
    resolveReachableUploadUrl('/uploads/newsletter_pic.png', '/uploads/newsletter_pic.png'),
    '/uploads/newsletter_pic.png'
  );
  assert.equal(
    resolveReachableUploadUrl('https://www.tonygists.name.ng/uploads/a.webp', '/uploads/a.webp'),
    'https://www.tonygists.name.ng/uploads/a.webp'
  );

  const normalized = normalizePersistedEmailImages([
    { id: 'img_1', url: 'https://www.tonygists.name.ng/uploads/1.jpg', filename: '1.jpg', status: 'embedded' },
    { id: 'img_2', url: 'blob:https://example.com/temp-uuid', filename: 'expired.jpg', status: 'uploaded' },
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].status, 'embedded');
  assert.equal(normalized[1].status, 'failed');

  const serialized = serializeEmailImagesForPayload([
    normalized[0],
    normalized[1],
    { id: 'img_3', url: 'blob:temp', filename: 'uploading.png', status: 'uploading' },
  ]);
  assert.equal(serialized.length, 1);
  assert.equal(serialized[0].id, 'img_1');

  const htmlBefore =
    '<p>Intro paragraph</p><p style="text-align:center;"><img src="https://www.tonygists.name.ng/uploads/1.jpg" alt="photo" /></p><p>Keep this<img src="/uploads/2.png" /></p>';
  const htmlAfterFirstRemoved = removeEmailImageReferencesFromHtml(htmlBefore, {
    url: 'https://www.tonygists.name.ng/uploads/1.jpg',
    r2Key: 'uploads/1.jpg',
  });
  assert.equal(htmlAfterFirstRemoved.includes('uploads/1.jpg'), false);
  assert.equal(htmlAfterFirstRemoved.includes('Intro paragraph'), true);
  assert.equal(htmlAfterFirstRemoved.includes('/uploads/2.png'), true);
  console.log('✅ Test 2 passed: Upload URL resolution, serialization & HTML image stripping verified.');

  // 3. Direct Pages Function test for /functions/uploads/[[catchall]].ts
  const r2Store = new Map<string, { bytes: Uint8Array; contentType?: string; etag: string }>([
    ['uploads/sample-banner.webp', { bytes: new Uint8Array([82, 73, 70, 70]), contentType: 'image/webp', etag: '"etag-webp"' }],
    ['uploads/no-meta.png', { bytes: new Uint8Array([137, 80, 78, 71]), etag: '"etag-png"' }],
    ['certificates/cert_2026.jpg', { bytes: new Uint8Array([255, 216, 255]), contentType: 'image/jpeg', etag: '"etag-cert"' }],
  ]);

  const mockBucket = {
    async get(key: string) {
      const entry = r2Store.get(key);
      if (!entry) return null;
      return {
        body: entry.bytes,
        httpEtag: entry.etag,
        writeHttpMetadata(headers: Headers) {
          if (entry.contentType) {
            headers.set('Content-Type', entry.contentType);
          }
        },
      };
    },
  };

  // 3a. Serves stored R2 WEBP image cleanly
  const webpRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/sample-banner.webp', { method: 'GET' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(webpRes.status, 200);
  assert.equal(webpRes.headers.get('Content-Type'), 'image/webp');
  assert.equal(webpRes.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(webpRes.headers.get('ETag'), '"etag-webp"');

  // 3b. Infers PNG MIME type when R2 httpMetadata has no Content-Type
  const pngRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/no-meta.png', { method: 'GET' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(pngRes.status, 200);
  assert.equal(pngRes.headers.get('Content-Type'), 'image/png');

  // 3c. Falls back cleanly to certificates/<name> when /uploads/<name> is missing
  const legacyRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/cert_2026.jpg', { method: 'HEAD' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(legacyRes.status, 200);
  assert.equal(legacyRes.headers.get('Content-Type'), 'image/jpeg');

  // 3d. Missing upload returns HTTP 404 plain text (NOT 200 HTML SPA fallback)
  const missingRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/does-not-exist.jpg', { method: 'GET' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(missingRes.status, 404);
  const missingBody = await missingRes.text();
  assert.equal(missingRes.headers.get('Content-Type')?.includes('text/plain'), true);
  assert.equal(missingBody.toLowerCase().includes('<!doctype html'), false);
  assert.equal(missingBody, 'Uploaded asset not found');

  // 3e. Path traversal & OPTIONS / POST handling
  const traversalRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/%2e%2e%2fsecret.png', { method: 'GET' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(traversalRes.status, 400);

  const optionsRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/sample-banner.webp', { method: 'OPTIONS' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(optionsRes.status, 204);

  const postRes = await uploadsOnRequest({
    request: new Request('https://www.tonygists.name.ng/uploads/sample-banner.webp', { method: 'POST' }),
    env: { R2_BUCKET: mockBucket },
  });
  assert.equal(postRes.status, 405);

  console.log('✅ Test 3 passed: /functions/uploads/[[catchall]].ts serves R2 images & never returns HTML 404 fallback.');
}

runTests().catch((err) => {
  console.error('❌ Newsletter image attachment test failed:', err);
  process.exit(1);
});
