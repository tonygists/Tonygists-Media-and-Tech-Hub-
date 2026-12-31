import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildArticleShareData,
  buildSocialShareUrls,
  canUseNativeMobileShare,
  triggerNativeShare,
  copyTextToClipboard,
} from '../src/lib/shareUtils';

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  };

  // 1. Exact Merry Christmas 2026 article share URL & dynamic metadata
  await check('Merry Christmas 2026 generates exact dynamic URL and all official share URLs', () => {
    const post = {
      id: 'post_1798698746768_gaotg',
      slug: 'merry-christmas-2026',
      title: 'Merry Christmas 2026: Warm Wishes, Reflections, and Meaningful Ways to Celebrate',
      summary: 'Warm reflections, thoughtful messages, and meaningful ideas to celebrate Merry Christmas 2026.',
      featuredImage: '/assets/christmas-2026.jpg',
    };
    const data = buildArticleShareData(post, 'https://www.tonygists.name.ng');
    assert.equal(data.url, 'https://www.tonygists.name.ng/blog/merry-christmas-2026');
    assert.equal(data.imageUrl, 'https://www.tonygists.name.ng/assets/christmas-2026.jpg');
    assert.ok(data.emailSubject.includes(post.title));
    assert.ok(data.emailBody.includes(data.url));

    const urls = buildSocialShareUrls(data);
    const encUrl = encodeURIComponent(data.url);
    const encTitle = encodeURIComponent(data.title);

    assert.ok(urls.facebook.startsWith('https://www.facebook.com/sharer/sharer.php?'));
    assert.ok(urls.facebook.includes(`u=${encUrl}`));
    assert.ok(urls.facebook.includes(`quote=${encTitle}`));

    assert.ok(urls.twitter.startsWith('https://twitter.com/intent/tweet?'));
    assert.ok(urls.twitter.includes(`url=${encUrl}`));
    assert.ok(urls.twitter.includes(`text=${encTitle}`));

    assert.ok(urls.whatsapp.startsWith('https://api.whatsapp.com/send?text='));
    assert.ok(decodeURIComponent(urls.whatsapp).includes(data.url));
    assert.ok(decodeURIComponent(urls.whatsapp).includes(data.title));

    assert.ok(urls.telegram.startsWith('https://t.me/share/url?'));
    assert.ok(urls.telegram.includes(`url=${encUrl}`));
    assert.ok(decodeURIComponent(urls.telegram).includes(data.title));

    assert.ok(urls.linkedin.startsWith('https://www.linkedin.com/sharing/share-offsite/?'));
    assert.ok(urls.linkedin.includes(`url=${encUrl}`));

    assert.ok(urls.email.startsWith('mailto:?subject='));
    assert.ok(decodeURIComponent(urls.email).includes(data.title));
    assert.ok(decodeURIComponent(urls.email).includes(data.url));
  });

  // 2. Special characters in AI-generated and manually created articles
  await check('Encodes special characters safely in both AI-generated and manual articles', () => {
    const manualPost = {
      id: 'post_manual_1',
      slug: 'tech-ai-2027-guide',
      title: "Q&A: What's Next for AI, Web & Cloud in 2027?",
      summary: 'A practical breakdown of trends & tools.',
    };
    const data = buildArticleShareData(manualPost, 'https://www.tonygists.name.ng/');
    assert.equal(data.url, 'https://www.tonygists.name.ng/blog/tech-ai-2027-guide');

    const urls = buildSocialShareUrls(data);
    assert.ok(urls.twitter.includes(encodeURIComponent("Q&A: What's Next for AI, Web & Cloud in 2027?")));
    assert.ok(!urls.twitter.includes("Q&A:"));
    assert.ok(urls.whatsapp.includes(encodeURIComponent(data.url)));
    assert.ok(urls.email.includes(encodeURIComponent(data.url)));

    const slugSpecialPost = {
      id: 'post_fallback_id',
      slug: 'guide 2027 & beyond',
      title: 'Guide 2027 & Beyond',
    };
    const specialData = buildArticleShareData(slugSpecialPost, 'https://www.tonygists.name.ng');
    assert.equal(specialData.url, 'https://www.tonygists.name.ng/blog/guide%202027%20%26%20beyond');
  });

  // 3. Different articles never share each other's URL
  await check('Distinct articles produce strictly distinct share URLs', () => {
    const a = buildArticleShareData({ id: '1', slug: 'merry-christmas-2026', title: 'Christmas' }, 'https://www.tonygists.name.ng');
    const b = buildArticleShareData({ id: '2', slug: 'happy-new-year-2027', title: 'New Year' }, 'https://www.tonygists.name.ng');
    assert.notEqual(a.url, b.url);
    assert.notEqual(buildSocialShareUrls(a).facebook, buildSocialShareUrls(b).facebook);
    assert.notEqual(buildSocialShareUrls(a).whatsapp, buildSocialShareUrls(b).whatsapp);
  });

  // 4. Native mobile share detection & triggerNativeShare outcomes
  await check('canUseNativeMobileShare distinguishes desktop vs mobile and triggerNativeShare handles outcomes', async () => {
    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const setNav = (value: any) => {
      Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
    };

    try {
      // Desktop with navigator.share should return false so desktop opens the Share popup
      setNav({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 0,
        share: async () => {},
      });
      assert.equal(canUseNativeMobileShare(), false);

      // Android mobile with navigator.share
      setNav({
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
        share: async () => {},
      });
      assert.equal(canUseNativeMobileShare(), true);

      // iPhone Safari with navigator.share
      let sharedPayload: any = null;
      setNav({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
        share: async (payload: any) => {
          sharedPayload = payload;
        },
      });
      assert.equal(canUseNativeMobileShare(), true);
      const data = buildArticleShareData(
        { slug: 'merry-christmas-2026', title: 'Merry Christmas 2026' },
        'https://www.tonygists.name.ng'
      );
      assert.equal(await triggerNativeShare(data), 'shared');
      assert.equal(sharedPayload.url, 'https://www.tonygists.name.ng/blog/merry-christmas-2026');

      // AbortError -> cancelled (do not open fallback popup)
      setNav({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',
        share: async () => {
          const err = new Error('Share canceled');
          err.name = 'AbortError';
          throw err;
        },
      });
      assert.equal(await triggerNativeShare(data), 'cancelled');

      // Unexpected error -> unavailable (open fallback popup)
      setNav({
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile',
        share: async () => {
          throw new Error('Not supported in iframe');
        },
      });
      assert.equal(await triggerNativeShare(data), 'unavailable');

      // Missing navigator.share
      setNav({ userAgent: 'Mozilla/5.0 (iPhone) Mobile' });
      assert.equal(canUseNativeMobileShare(), false);
      assert.equal(await triggerNativeShare(data), 'unavailable');
    } finally {
      if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
    }
  });

  // 5. Clipboard API success, execCommand fallback, and permission error
  await check('copyTextToClipboard supports Clipboard API, execCommand fallback, and permission error handling', async () => {
    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const origDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');

    const setNav = (value: any) =>
      Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
    const setDoc = (value: any) =>
      Object.defineProperty(globalThis, 'document', { value, configurable: true, writable: true });

    try {
      // Modern Clipboard API succeeds
      let written = '';
      setNav({
        clipboard: {
          writeText: async (txt: string) => {
            written = txt;
          },
        },
      });
      const res1 = await copyTextToClipboard('https://www.tonygists.name.ng/blog/merry-christmas-2026');
      assert.deepEqual(res1, { ok: true, method: 'clipboard-api' });
      assert.equal(written, 'https://www.tonygists.name.ng/blog/merry-christmas-2026');

      // Clipboard API rejected -> fallback execCommand succeeds
      let removed = false;
      const fakeTextarea: any = {
        value: '',
        style: {},
        parentNode: null,
        setAttribute() {},
        focus() {},
        select() {},
        setSelectionRange() {},
      };
      setNav({
        clipboard: {
          writeText: async () => {
            const err = new Error('Permission denied');
            err.name = 'NotAllowedError';
            throw err;
          },
        },
      });
      setDoc({
        body: {
          appendChild(el: any) {
            el.parentNode = this;
          },
          removeChild() {
            removed = true;
          },
        },
        createElement: () => fakeTextarea,
        execCommand: (cmd: string) => cmd === 'copy',
      });
      const res2 = await copyTextToClipboard('https://www.tonygists.name.ng/blog/merry-christmas-2026');
      assert.deepEqual(res2, { ok: true, method: 'exec-command' });
      assert.equal(removed, true);

      // Both Clipboard API (NotAllowedError) and execCommand fail -> helpful permission error
      setDoc({
        body: {
          appendChild(el: any) {
            el.parentNode = this;
          },
          removeChild() {},
        },
        createElement: () => fakeTextarea,
        execCommand: () => false,
      });
      const res3 = await copyTextToClipboard('https://www.tonygists.name.ng/blog/merry-christmas-2026');
      assert.equal(res3.ok, false);
      assert.equal(res3.method, 'none');
      assert.ok(res3.error && /permission/i.test(res3.error));
    } finally {
      if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
      if (origDoc) Object.defineProperty(globalThis, 'document', origDoc);
    }
  });

  // 6. Static check: zero hardcoded article slugs or window.open in share code
  await check('No hardcoded article URLs or window.open in shareUtils/ShareArticleModal', () => {
    const shareUtilsSrc = fs.readFileSync(path.resolve('src/lib/shareUtils.ts'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve('src/components/common/ShareArticleModal.tsx'), 'utf8');
    for (const [name, src] of [
      ['shareUtils.ts', shareUtilsSrc],
      ['ShareArticleModal.tsx', modalSrc],
    ] as const) {
      assert.ok(!src.includes('merry-christmas-2026'), `${name} must not hardcode merry-christmas-2026`);
      assert.ok(!src.includes('window.open'), `${name} must not use window.open`);
    }
    assert.ok(modalSrc.includes('Article link copied successfully!'));
  });

  console.log(`\nAll ${passed} share utility tests passed.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
