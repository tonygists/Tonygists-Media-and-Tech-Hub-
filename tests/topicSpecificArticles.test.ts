import assert from 'node:assert/strict';
import {
  extractTopicAndUrls,
  isSafePublicHttpUrl,
  parseAppPageMetadata,
  checkArticleQuality,
  FORBIDDEN_GENERIC_FILLER_PATTERNS,
} from '../src/lib/topicContext';
import {
  detectTopicDomain,
  buildAiArticlePrompt,
  buildStructuredFallbackArticle,
  parseAndNormalizeAiArticle,
} from '../src/lib/blogAutomation';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
};

const CALL_BLOCKER_TOPIC =
  'How to download Tonygists Call Blocker https://appstore.tonygists.name.ng/app/tonygists-call-blocker';
const CALL_BLOCKER_URL = 'https://appstore.tonygists.name.ng/app/tonygists-call-blocker';

test('Extracts clean topic, app name, Tonygists App Store URL, and intent accurately', () => {
  const info = extractTopicAndUrls(CALL_BLOCKER_TOPIC);
  assert.equal(info.cleanTopic, 'How to download Tonygists Call Blocker');
  assert.equal(info.primaryUrl, CALL_BLOCKER_URL);
  assert.equal(info.isTonygistsAppStoreUrl, true);
  assert.equal(info.isAppDownloadTopic, true);
  assert.equal(info.isApkOrAndroidTopic, true);
  assert.equal(info.extractedAppName, 'Tonygists Call Blocker');
  assert.equal(detectTopicDomain(CALL_BLOCKER_TOPIC), 'app_download');
});

test('Generates exact Tonygists Call Blocker download article with zero filler and clean CTA', () => {
  const article = buildStructuredFallbackArticle(CALL_BLOCKER_TOPIC, {
    strictCustomTopic: true,
    autoDetectCategory: true,
  });

  assert.equal(article.title, 'How to Download and Install Tonygists Call Blocker on Android');
  assert.equal(article.slug, 'how-to-download-and-install-tonygists-call-blocker-on-android');
  assert.equal(article.category, 'Mobile Applications');

  // Required sections
  for (const heading of [
    'About Tonygists Call Blocker',
    'Where to Download Tonygists Call Blocker',
    'Step-by-Step Instructions for Downloading Tonygists Call Blocker',
    'How to Install the Downloaded APK on an Android Phone',
    'How to Open and Get Started with Tonygists Call Blocker',
    'Frequently Asked Questions',
    'Conclusion',
  ]) {
    assert.ok(article.content.includes(heading), `Missing expected heading: ${heading}`);
  }

  // Proper clickable Download Now CTA and NO raw URL in title, slug, or plain text
  assert.ok(article.content.includes(`href="${CALL_BLOCKER_URL}"`));
  assert.ok(article.content.includes('Download Now'));
  assert.ok(!/https?:\/\//i.test(article.title));
  assert.ok(!article.slug.includes('http'));
  const plainText = article.content.replace(/<[^>]+>/g, ' ');
  assert.ok(!/https?:\/\//i.test(plainText), 'Raw URL should not appear inside article prose');

  // Zero forbidden generic filler
  for (const rule of FORBIDDEN_GENERIC_FILLER_PATTERNS) {
    assert.ok(!rule.rx.test(article.content), `Found forbidden filler: ${rule.label}`);
  }

  const qc = checkArticleQuality({ title: article.title, content: article.content }, CALL_BLOCKER_TOPIC);
  assert.equal(qc.ok, true, `Quality check failed: ${qc.issues.join('; ')}`);
});

test('Uses real fetched app page metadata when provided without inventing missing fields', () => {
  const html = `
    <html>
      <head>
        <title>Tonygists Call Blocker - Tonygists App Store</title>
        <meta property="og:description" content="Block spam and unwanted callers quickly on your Android smartphone." />
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Tonygists Call Blocker",
            "applicationCategory": "Communication",
            "softwareVersion": "1.2.0",
            "operatingSystem": "Android",
            "author": { "name": "Tonygists Media & Tech Hub" }
          }
        </script>
      </head>
      <body><h1>Tonygists Call Blocker</h1></body>
    </html>
  `;
  const ctx = parseAppPageMetadata(html, CALL_BLOCKER_URL);
  assert.ok(ctx);
  assert.equal(ctx.name, 'Tonygists Call Blocker');
  assert.equal(ctx.version, '1.2.0');
  assert.equal(ctx.category, 'Communication');
  assert.equal(ctx.developer, 'Tonygists Media & Tech Hub');
  assert.ok(ctx.description?.includes('Block spam and unwanted callers'));

  const article = buildStructuredFallbackArticle(
    CALL_BLOCKER_TOPIC,
    { strictCustomTopic: true, autoDetectCategory: true },
    123,
    undefined,
    ctx
  );
  assert.ok(article.content.includes('1.2.0'));
  assert.ok(article.content.includes('Block spam and unwanted callers quickly'));
  assert.ok(checkArticleQuality({ title: article.title, content: article.content }, CALL_BLOCKER_TOPIC).ok);
});

test('SSRF protection blocks private/local/non-http URLs and permits public HTTPS URLs', () => {
  assert.ok(isSafePublicHttpUrl(CALL_BLOCKER_URL));
  assert.equal(isSafePublicHttpUrl('http://localhost:3000/admin'), null);
  assert.equal(isSafePublicHttpUrl('http://127.0.0.1/secret'), null);
  assert.equal(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(isSafePublicHttpUrl('http://10.0.0.5/internal'), null);
  assert.equal(isSafePublicHttpUrl('http://192.168.1.1/router'), null);
  assert.equal(isSafePublicHttpUrl('file:///etc/passwd'), null);
  assert.equal(isSafePublicHttpUrl('javascript:alert(1)'), null);
});

test('Prompt includes strict anti-filler bans, clean topic, and official download URL', () => {
  const prompt = buildAiArticlePrompt(CALL_BLOCKER_TOPIC, { strictCustomTopic: true });
  assert.ok(prompt.includes('Clarify Your Goal First'));
  assert.ok(prompt.includes('Prepare Your Essentials'));
  assert.ok(prompt.includes('Complete One Step at a Time'));
  assert.ok(prompt.includes('Common Mistakes to Avoid'));
  assert.ok(prompt.includes('Test and Refine'));
  assert.ok(prompt.includes('With patience and a structured checklist'));
  assert.ok(prompt.includes(CALL_BLOCKER_URL));
  assert.ok(prompt.includes('Download Now'));
});

test('Quality gate rejects generic AI filler output and rewrites into a clean topic-specific article', () => {
  const badAiJson = JSON.stringify({
    title: 'How to download Tonygists Call Blocker',
    slug: 'bad-slug',
    content: `
      <p>Getting started becomes much simpler when you plan carefully.</p>
      <h2>Step-by-Step Guide</h2>
      <ol>
        <li><strong>Clarify Your Goal First:</strong> Write down the exact result you want before making changes.</li>
        <li><strong>Prepare Your Essentials:</strong> Gather the materials, notes, or settings you need.</li>
        <li><strong>Complete One Step at a Time:</strong> Focus on finishing each small milestone cleanly.</li>
        <li><strong>Test and Refine:</strong> Review the final outcome from a fresh perspective.</li>
      </ol>
      <h2>Common Mistakes to Avoid</h2>
      <ul><li>Skipping initial planning and trying to rush multiple steps at once.</li></ul>
      <h2>Conclusion</h2>
      <p>With patience and a structured checklist, mastering this task is well within reach.</p>
    `,
  });

  const normalized = parseAndNormalizeAiArticle(badAiJson, CALL_BLOCKER_TOPIC, { strictCustomTopic: true });
  assert.equal(normalized.title, 'How to Download and Install Tonygists Call Blocker on Android');
  assert.ok(normalized.content.includes(`href="${CALL_BLOCKER_URL}"`));
  assert.ok(!/Clarify Your Goal First/i.test(normalized.content));
  assert.ok(!/With patience and a structured checklist/i.test(normalized.content));
  assert.ok(checkArticleQuality({ title: normalized.title, content: normalized.content }, CALL_BLOCKER_TOPIC).ok);
});

test('Tutorial, review, overview, and celebration topics produce relevant zero-filler articles', () => {
  const tutorial = buildStructuredFallbackArticle('How to enable two-factor authentication on Gmail');
  assert.ok(checkArticleQuality({ title: tutorial.title, content: tutorial.content }, 'How to enable two-factor authentication on Gmail').ok);
  assert.ok(!/Clarify Your Goal First/i.test(tutorial.content));

  const review = buildStructuredFallbackArticle('Tonygists Call Blocker review');
  assert.equal(detectTopicDomain('Tonygists Call Blocker review'), 'product_review');
  assert.ok(checkArticleQuality({ title: review.title, content: review.content }, 'Tonygists Call Blocker review').ok);

  const overview = buildStructuredFallbackArticle('What is Tonygists App Store');
  assert.equal(detectTopicDomain('What is Tonygists App Store'), 'product_overview');
  assert.ok(checkArticleQuality({ title: overview.title, content: overview.content }, 'What is Tonygists App Store').ok);

  const holiday = buildStructuredFallbackArticle('Happy New Year 2027');
  assert.equal(detectTopicDomain('Happy New Year 2027'), 'celebrations');
  assert.ok(holiday.content.includes('2027'));
  assert.ok(!/Clarify Your Goal First/i.test(holiday.content));
});

console.log(`\nAll ${passed} topic-specific article tests passed.`);
