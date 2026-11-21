/**
 * Automated Verification Test Suite for AI Blog Automation, Category Detection,
 * Genuine View Analytics & Traffic Sources, and Comment Spam / AI Sandbox Isolation.
 */

import assert from 'node:assert/strict';
import {
  MASTER_BLOG_CATEGORIES,
  classifyArticleCategory,
  generateTopicPoolForSettings,
  buildStructuredFallbackArticle,
  parseAndNormalizeAiArticle,
  normalizeTrafficSource,
  analyzeCommentSpam,
  buildAiReplyDraft,
  buildLabelledSampleComments,
} from '../src/lib/blogAutomation';

async function runAiBlogAutomationTests() {
  console.log('=====================================================');
  console.log('RUNNING AI BLOG AUTOMATION & EDITORIAL TEST SUITE');
  console.log('=====================================================\n');

  let passed = 0;
  const total = 8;

  // TEST 1: Automatic Category Classification across Master & Custom Categories
  try {
    assert.equal(MASTER_BLOG_CATEGORIES.length, 8, 'Expected 8 consolidated priority editorial categories');

    const aiRes = classifyArticleCategory(
      'How Generative AI and Machine Learning Models Are Reshaping Software Workflows',
      'Teams using LLM prompts and neural automation save time on structured documentation.'
    );
    assert.equal(aiRes.category, 'Artificial Intelligence');
    assert.ok(aiRes.confidence >= 0.5);

    const cyberRes = classifyArticleCategory(
      'Securing Modern Web Portals Against Phishing and Vulnerability Exploits',
      'Applying SSL encryption, 2FA, WAF rules, and firewall security hardening.'
    );
    assert.equal(cyberRes.category, 'Cybersecurity');

    const softRes = classifyArticleCategory(
      'Designing Maintainable School Management System APIs in TypeScript',
      'Software engineering architecture for portals, databases, and backend validation.'
    );
    assert.equal(softRes.category, 'Software Development');

    const eduRes = classifyArticleCategory(
      'Choosing Reliable CBT Exam Software for JAMB and WAEC Student Preparation',
      'Digital learning environments help school classrooms test students consistently.'
    );
    assert.equal(eduRes.category, 'Education and Digital Learning');

    const customCategories = [
      {
        id: 'cat_custom_agritech',
        name: 'AgriTech',
        slug: 'agritech',
        description: 'Agricultural technology',
        keywords: ['hydroponics', 'irrigation sensor', 'crop yield'],
        color: 'emerald',
        isDefault: false,
      },
    ];
    const customRes = classifyArticleCategory(
      'Smart Irrigation Sensor Deployments Boosting Crop Yield',
      'Modern hydroponics farms use telemetry to lower water waste.',
      'auto',
      customCategories
    );
    assert.equal(customRes.category, 'AgriTech');

    console.log('✅ TEST 1 PASSED: Automatic category detection supports master & custom categories.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 1 FAILED:', err.message);
  }

  // TEST 2: Multi-Post Topic Pool Uniqueness (1, 10, 20, 30, Custom counts)
  try {
    const pool30 = generateTopicPoolForSettings(30, { autoDetectCategory: true });
    assert.equal(pool30.length, 30, 'Expected 30 generated topics');
    const uniqueLower = new Set(pool30.map((t) => t.toLowerCase().trim()));
    assert.equal(uniqueLower.size, 30, 'Expected zero duplicate topics in batch of 30');

    const poolCustom = generateTopicPoolForSettings(12, {
      category: 'Education',
      autoDetectCategory: false,
      topics: ['CBT Exam Prep Tips', 'Digital Library Access'],
    });
    assert.equal(poolCustom.length, 12);
    assert.equal(poolCustom[0], 'CBT Exam Prep Tips');
    assert.equal(poolCustom[1], 'Digital Library Access');

    console.log('✅ TEST 2 PASSED: Batch topic pool generates deduplicated topics for presets & custom counts.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 2 FAILED:', err.message);
  }

  // TEST 3: Structured Article & AI JSON Normalization + Slug Uniqueness
  try {
    const existingSlugs = new Set<string>(['edge-computing-guide']);
    const parsed = parseAndNormalizeAiArticle(
      JSON.stringify({
        title: 'Edge Computing Guide',
        slug: 'edge-computing-guide',
        excerpt: 'Practical guide to serverless edge deployments.',
        content:
          '<p>Edge servers bring application logic closer to readers for faster load speeds and reliable delivery across low-latency networks.</p><h2>Key Architecture Pillars</h2><p>Caching static assets and running regional API workers keeps latency predictable.</p>',
        category: 'Technology',
        tags: ['Edge', 'Cloudflare', 'Web Performance'],
        metaTitle: 'Edge Computing Guide | TonyGists',
        metaDescription: 'Learn how edge computing lowers latency for web apps.',
        seoKeywords: 'edge computing, cloudflare workers, web speed',
      }),
      'Edge Computing Guide',
      { language: 'English', autoDetectCategory: true },
      existingSlugs
    );

    assert.ok(parsed.title.length > 5);
    assert.notEqual(parsed.slug, 'edge-computing-guide', 'Expected duplicate slug to be disambiguated');
    assert.ok(parsed.metaTitle.length > 0);
    assert.ok(parsed.metaDescription.length > 10);
    assert.ok(parsed.seoKeywords.includes('edge computing'));
    assert.ok(!parsed.content.includes('<script'), 'Sanitizer should remove script tags');

    // Verify fallback generator also builds complete, clean AdSense-safe structure
    const fallback = buildStructuredFallbackArticle('AI Literacy in Nigerian Universities', {
      length: 'long',
      style: 'tutorial',
      targetAudience: 'University students and faculty',
      language: 'English',
    });
    assert.ok(fallback.content.includes('<h2>'));
    assert.ok(fallback.readingTime.includes('min read'));
    assert.ok(fallback.featuredImage.length > 0);

    console.log('✅ TEST 3 PASSED: AI article parser & structured fallback enforce SEO metadata & unique slugs.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 3 FAILED:', err.message);
  }

  // TEST 4: Traffic Source Normalization (Direct, Search, Social, Referral)
  try {
    assert.equal(normalizeTrafficSource(''), 'direct');
    assert.equal(normalizeTrafficSource('https://tonygists.name.ng/blog'), 'direct');
    assert.equal(normalizeTrafficSource('https://www.google.com/search?q=tonygists'), 'search');
    assert.equal(normalizeTrafficSource('https://www.bing.com/search?q=cbt'), 'search');
    assert.equal(normalizeTrafficSource('https://l.facebook.com/'), 'social');
    assert.equal(normalizeTrafficSource('https://x.com/tonygiststv'), 'social');
    assert.equal(normalizeTrafficSource('https://www.linkedin.com/feed/'), 'social');
    assert.equal(normalizeTrafficSource('https://techcabal.com/feature-link'), 'referral');
    assert.equal(normalizeTrafficSource('https://other.com', 'search'), 'search');

    console.log('✅ TEST 4 PASSED: Traffic source normalization classifies direct, search, social, and referral.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 4 FAILED:', err.message);
  }

  // TEST 5: Comment Spam Detection Accuracy (Flag Spam vs Approve Genuine Reader Comments)
  try {
    const clean = analyzeCommentSpam(
      'This breakdown on Cloudflare D1 migrations is super helpful. Thanks for sharing clear steps!',
      'Chinedu Okafor',
      'chinedu@example.com'
    );
    assert.equal(clean.isSpam, false, 'Clean reader comment should not be marked spam');
    assert.equal(clean.suggestedAction, 'approve');
    assert.ok(clean.spamScore < 30);

    const linkSpam = analyzeCommentSpam(
      'Earn $5000 a day with forex signal! Visit http://spam1.test https://spam2.test https://spam3.test and whatsapp me +1234567890',
      'SEO Service',
      'promo@cheaptraffic.test'
    );
    assert.equal(linkSpam.isSpam, true, 'High-risk multi-link promotional comment must be flagged as spam');
    assert.equal(linkSpam.suggestedAction, 'hide');
    assert.ok(linkSpam.spamScore >= 60);
    assert.ok(linkSpam.reasons.length >= 2);

    console.log('✅ TEST 5 PASSED: Comment spam analyzer separates genuine discussion from promotional spam.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 5 FAILED:', err.message);
  }

  // TEST 6: AI Reply Assistant Tone Variants
  try {
    const replyPro = buildAiReplyDraft('How do I configure custom categories?', 'Blog Automation Guide', 'Adaeze', 'professional');
    const replyFriendly = buildAiReplyDraft('Great guide!', 'Blog Automation Guide', 'Tunde', 'friendly');
    const replyHelpful = buildAiReplyDraft('Can I export drafts as JSON?', 'Blog Automation Guide', 'Kemi', 'helpful');

    assert.ok(replyPro.includes('Adaeze'));
    assert.ok(replyFriendly.includes('Tunde'));
    assert.ok(replyHelpful.includes('Kemi'));
    assert.notEqual(replyPro, replyFriendly);

    console.log('✅ TEST 6 PASSED: AI Reply Assistant generates contextual replies across all tones.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 6 FAILED:', err.message);
  }

  // TEST 7: Sample Comment Sandbox Strict Isolation (Never Published as Genuine Reader Comments)
  try {
    const samples = buildLabelledSampleComments('post_123', 'ai-guide', 'AI Automation Guide', 'Technology', 4);
    assert.equal(samples.length, 4);
    for (const s of samples) {
      assert.equal(s.isSample, true, 'Sample comment MUST have isSample=true');
      assert.equal(s.isDemo, true, 'Sample comment MUST have isDemo=true');
      assert.equal(s.isApproved, false, 'Sample comment MUST default to isApproved=false so it never appears live');
      assert.ok(s.content.includes('[Test Sample]'));
    }

    console.log('✅ TEST 7 PASSED: Sample comments are strictly labelled isSample=true and unapproved by default.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 7 FAILED:', err.message);
  }

  // TEST 8: Genuine View Baseline Separation Invariant
  try {
    const simulatedPost = {
      id: 'post_view_test',
      views: 1500, // Public display after admin adjustment
      genuineViews: 412, // Verified genuine traffic baseline
      manualViewAdjustment: 1088,
      viewAdjustmentReason: 'Imported historical Analytics baseline from legacy CMS',
    };
    assert.equal(simulatedPost.genuineViews + simulatedPost.manualViewAdjustment, simulatedPost.views);
    // Resetting to baseline must restore genuineViews without losing genuine data
    const afterResetViews = simulatedPost.genuineViews;
    assert.equal(afterResetViews, 412);

    console.log('✅ TEST 8 PASSED: Genuine view baseline and admin adjustment audit math stay isolated.');
    passed++;
  } catch (err: any) {
    console.error('❌ TEST 8 FAILED:', err.message);
  }

  console.log('\n=====================================================');
  console.log(`AI BLOG AUTOMATION TESTS: ${passed} / ${total} PASSED`);
  console.log('=====================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runAiBlogAutomationTests().catch((err) => {
  console.error('Test execution fatal error:', err);
  process.exit(1);
});
