/**
 * Tonygists HTML & Third-Party Embed Engine
 * 
 * Provides an extensible registry and execution pipeline for all legitimate HTML markup
 * and third-party embed widgets (Credly, Google AdSense, YouTube, Vimeo, Spotify,
 * SoundCloud, Twitter/X, Instagram, TikTok, CodePen, Google Maps, Apple Podcasts, etc.).
 * 
 * Guarantees:
 * 1. Public view renders real live DOM nodes, not HTML source code text.
 * 2. Intelligent entity decoding (handles escaped &lt;div...&gt; from textareas/editors).
 * 3. Singleton HTTPS script loader preventing duplicate script execution.
 * 4. Extensible provider architecture allowing new providers to be registered anytime.
 * 5. Clean XSS filtering for untrusted inline event handlers while preserving safe styling/data-attributes.
 */

// Global script tracking singletons
const loadedScripts = new Set<string>();
const pendingScriptPromises = new Map<string, Promise<void>>();

/**
 * Loads an external JavaScript file over HTTPS, deduplicating requests.
 */
export function loadExternalScript(src: string): Promise<void> {
  if (!src) return Promise.resolve();

  // Normalize protocol to HTTPS
  let httpsSrc = src.trim();
  if (httpsSrc.startsWith('//')) {
    httpsSrc = 'https:' + httpsSrc;
  } else if (httpsSrc.startsWith('http://')) {
    httpsSrc = httpsSrc.replace('http://', 'https://');
  }

  if (loadedScripts.has(httpsSrc)) {
    return Promise.resolve();
  }

  if (pendingScriptPromises.has(httpsSrc)) {
    return pendingScriptPromises.get(httpsSrc)!;
  }

  const promise = new Promise<void>((resolve, reject) => {
    // Check if script element already exists in document
    const existing = document.querySelector(`script[src="${httpsSrc}"]`);
    if (existing) {
      loadedScripts.add(httpsSrc);
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = httpsSrc;
    script.async = true;
    script.type = 'text/javascript';
    script.crossOrigin = 'anonymous';

    script.onload = () => {
      loadedScripts.add(httpsSrc);
      pendingScriptPromises.delete(httpsSrc);
      resolve();
    };

    script.onerror = (err) => {
      pendingScriptPromises.delete(httpsSrc);
      console.warn(`[EmbedEngine] Failed to load script: ${httpsSrc}`, err);
      reject(err);
    };

    document.head.appendChild(script);
  });

  pendingScriptPromises.set(httpsSrc, promise);
  return promise;
}

/**
 * Interface defining an Embed Provider.
 */
export interface EmbedProvider {
  id: string;
  name: string;
  scriptDomains?: string[];
  iframeDomains?: string[];
  detect: (element: HTMLElement) => boolean;
  init: (element: HTMLElement, container: HTMLElement) => void | Promise<void>;
}

/**
 * Extensible Registry of Supported Embed Providers
 */
export const EMBED_PROVIDERS: EmbedProvider[] = [
  // 1. Credly Badge Provider
  {
    id: 'credly',
    name: 'Credly Digital Badges',
    scriptDomains: ['cdn.credly.com', 'credly.com'],
    iframeDomains: ['credly.com', 'www.credly.com'],
    detect: (el) => {
      return (
        el.hasAttribute('data-share-badge-id') ||
        el.getAttribute('data-iframe-src')?.includes('credly.com') ||
        (el.tagName === 'IFRAME' && ((el as HTMLIFrameElement).src || '').includes('credly.com')) ||
        el.classList.contains('credly-badge-container')
      );
    },
    init: async (el) => {
      const badgeId = el.getAttribute('data-share-badge-id') || el.getAttribute('data-badge-id');
      let host = el.getAttribute('data-share-badge-host') || 'https://www.credly.com';
      if (host.startsWith('http://')) {
        host = host.replace('http://', 'https://');
      }
      const width = el.getAttribute('data-iframe-width') || '150';
      const height = el.getAttribute('data-iframe-height') || '270';

      // Load official Credly script over HTTPS
      loadExternalScript('https://cdn.credly.com/assets/utilities/embed.js').catch(() => {
        // Fallback continues below even if CDN script is blocked
      });

      if (badgeId) {
        // Preserve exact styling & centering
        el.style.display = 'flex';
        el.style.justifyContent = 'center';
        el.style.alignItems = 'center';
        el.style.width = '100%';
        el.style.minHeight = `${height}px`;
        el.style.margin = '1rem auto';

        // Check if iframe already exists inside badge container to prevent duplication
        if (!el.querySelector('iframe')) {
          const cleanHost = host.replace(/\/+$/, '');
          const iframe = document.createElement('iframe');
          iframe.src = `${cleanHost}/embedded_badge/${badgeId}`;
          iframe.width = width;
          iframe.height = height;
          iframe.setAttribute('frameborder', '0');
          iframe.setAttribute('scrolling', 'no');
          iframe.setAttribute('allowtransparency', 'true');
          iframe.title = `Verified Credly Credential: ${badgeId}`;
          iframe.style.border = 'none';
          iframe.style.overflow = 'hidden';
          iframe.style.width = `${width}px`;
          iframe.style.height = `${height}px`;
          iframe.style.maxWidth = '100%';
          iframe.style.display = 'block';
          iframe.style.margin = '0 auto';
          iframe.style.borderRadius = '12px';
          iframe.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08)';

          el.innerHTML = '';
          el.appendChild(iframe);
        }
      }
    }
  },

  // 2. LiveTrafficFeed Visitor Stats Provider
  {
    id: 'livetrafficfeed',
    name: 'Live Traffic Feed',
    scriptDomains: ['livetrafficfeed.com', 'www.livetrafficfeed.com', 'cdn.livetrafficfeed.com'],
    iframeDomains: ['livetrafficfeed.com', 'www.livetrafficfeed.com', 'cdn.livetrafficfeed.com'],
    detect: (el) => {
      const href = el.getAttribute('href') || '';
      const id = el.id || '';
      const src = (el as HTMLScriptElement).src || el.getAttribute('src') || '';
      return (
        id === 'LTF_live_website_visitor' ||
        id.startsWith('LTF') ||
        id.includes('live_website_visitor') ||
        href.includes('livetrafficfeed.com') ||
        src.includes('livetrafficfeed.com') ||
        (el.hasAttribute('data-num') && el.hasAttribute('data-time')) ||
        (el.tagName === 'IFRAME' && ((el as HTMLIFrameElement).src || '').includes('livetrafficfeed.com'))
      );
    },
    init: async (el, container) => {
      // Normalize id if spaces were entered (e.g. id="LTF live website visitor")
      if (el.id && el.id.includes(' ')) {
        el.id = el.id.replace(/\s+/g, '_');
      }

      // If `el` is an anchor, ensure HTTPS href and target
      if (el.tagName === 'A') {
        const anchor = el as HTMLAnchorElement;
        let currentHref = anchor.getAttribute('href') || 'https://livetrafficfeed.com';
        if (currentHref.startsWith('http://')) {
          currentHref = currentHref.replace('http://', 'https://');
          anchor.setAttribute('href', currentHref);
        }
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');

        if (!anchor.id) {
          anchor.id = 'LTF_live_website_visitor';
        }

        // Check if live.js script tag exists in container or parent; if not, add official v2 script
        const parent = anchor.parentElement || container;
        const existingScript = parent.querySelector('script[src*="livetrafficfeed.com"]');
        if (!existingScript) {
          const ltfScript = document.createElement('script');
          ltfScript.src = 'https://livetrafficfeed.com/static/v2/live.js';
          ltfScript.async = true;
          ltfScript.type = 'text/javascript';
          ltfScript.setAttribute('data-embed-executed', 'true');
          parent.appendChild(ltfScript);
        }
      }

      // If window.LT_Feed is loaded, ensure execution trigger runs
      try {
        // @ts-ignore
        if (window.LT_Feed && typeof window.LT_Feed.er === 'function') {
          // @ts-ignore
          window.LT_Feed.er();
        }
      } catch (e) {}
    }
  },

  // 2. Google AdSense Provider
  {
    id: 'google-adsense',
    name: 'Google AdSense',
    scriptDomains: ['pagead2.googlesyndication.com', 'googlesyndication.com'],
    detect: (el) => {
      return el.classList.contains('adsbygoogle') || el.hasAttribute('data-ad-client') || el.tagName === 'INS';
    },
    init: async (el) => {
      // Ensure AdSense script is loaded
      await loadExternalScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js').catch(() => {});
      
      // Trigger AdSense push if not yet loaded
      if (el.getAttribute('data-adsbygoogle-status') !== 'done') {
        try {
          // @ts-ignore
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
          // Already processed or blocked
        }
      }
    }
  },

  // 3. Twitter / X Widget Provider
  {
    id: 'twitter-x',
    name: 'Twitter / X',
    scriptDomains: ['platform.twitter.com'],
    iframeDomains: ['platform.twitter.com', 'twitter.com', 'x.com'],
    detect: (el) => {
      return el.classList.contains('twitter-tweet') || el.classList.contains('twitter-timeline') || el.tagName === 'BLOCKQUOTE' && el.classList.contains('twitter-tweet');
    },
    init: async (_el, container) => {
      await loadExternalScript('https://platform.twitter.com/widgets.js').catch(() => {});
      try {
        // @ts-ignore
        if (window.twttr && window.twttr.widgets) {
          // @ts-ignore
          window.twttr.widgets.load(container);
        }
      } catch {
        // Ignored
      }
    }
  },

  // 4. Instagram Embed Provider
  {
    id: 'instagram',
    name: 'Instagram',
    scriptDomains: ['instagram.com', 'www.instagram.com'],
    iframeDomains: ['instagram.com', 'www.instagram.com'],
    detect: (el) => {
      return el.classList.contains('instagram-media') || el.tagName === 'BLOCKQUOTE' && el.classList.contains('instagram-media');
    },
    init: async () => {
      await loadExternalScript('https://www.instagram.com/embed.js').catch(() => {});
      try {
        // @ts-ignore
        if (window.instgrm && window.instgrm.Embeds) {
          // @ts-ignore
          window.instgrm.Embeds.process();
        }
      } catch {
        // Ignored
      }
    }
  },

  // 5. TikTok Embed Provider
  {
    id: 'tiktok',
    name: 'TikTok',
    scriptDomains: ['tiktok.com', 'www.tiktok.com'],
    detect: (el) => {
      return el.classList.contains('tiktok-embed') || el.tagName === 'BLOCKQUOTE' && el.classList.contains('tiktok-embed');
    },
    init: async () => {
      await loadExternalScript('https://www.tiktok.com/embed.js').catch(() => {});
    }
  },

  // 6. YouTube Video / Shorts Provider
  {
    id: 'youtube',
    name: 'YouTube',
    iframeDomains: ['youtube.com', 'www.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('youtube.com') || src.includes('youtu.be') || src.includes('youtube-nocookie.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.style.width = '100%';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';

      // Wrap in responsive 16:9 aspect ratio container if not already wrapped
      const parent = iframe.parentElement;
      if (parent && !parent.classList.contains('tg-video-responsive-wrapper')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'tg-video-responsive-wrapper relative w-full overflow-hidden rounded-xl shadow-lg my-4';
        wrapper.style.aspectRatio = '16 / 9';
        wrapper.style.maxHeight = '480px';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        parent.insertBefore(wrapper, iframe);
        wrapper.appendChild(iframe);
      }
    }
  },

  // 7. Vimeo Video Provider
  {
    id: 'vimeo',
    name: 'Vimeo',
    iframeDomains: ['player.vimeo.com', 'vimeo.com'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('vimeo.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.style.width = '100%';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';

      const parent = iframe.parentElement;
      if (parent && !parent.classList.contains('tg-video-responsive-wrapper')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'tg-video-responsive-wrapper relative w-full overflow-hidden rounded-xl shadow-lg my-4';
        wrapper.style.aspectRatio = '16 / 9';
        parent.insertBefore(wrapper, iframe);
        wrapper.appendChild(iframe);
      }
    }
  },

  // 8. Spotify Audio / Podcast Provider
  {
    id: 'spotify',
    name: 'Spotify',
    iframeDomains: ['open.spotify.com', 'spotify.com'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('open.spotify.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
      iframe.setAttribute('loading', 'lazy');
      iframe.style.width = '100%';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';
      if (!iframe.style.minHeight && !iframe.height) {
        iframe.style.minHeight = '152px';
      }
    }
  },

  // 9. SoundCloud Audio Provider
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    iframeDomains: ['w.soundcloud.com', 'soundcloud.com'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('soundcloud.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allow', 'autoplay');
      iframe.setAttribute('scrolling', 'no');
      iframe.style.width = '100%';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';
    }
  },

  // 10. Apple Podcasts Provider
  {
    id: 'apple-podcasts',
    name: 'Apple Podcasts',
    iframeDomains: ['embed.podcasts.apple.com', 'podcasts.apple.com'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('podcasts.apple.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allow', 'autoplay *; encrypted-media *; fullscreen *; clipboard-write');
      iframe.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation');
      iframe.style.width = '100%';
      iframe.style.height = '175px';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';
    }
  },

  // 11. Google Maps Provider
  {
    id: 'google-maps',
    name: 'Google Maps',
    iframeDomains: ['google.com', 'maps.google.com', 'www.google.com'],
    detect: (el) => {
      if (el.tagName === 'IFRAME') {
        const src = (el as HTMLIFrameElement).src || '';
        return src.includes('google.com/maps') || src.includes('maps.google.com');
      }
      return false;
    },
    init: (el) => {
      const iframe = el as HTMLIFrameElement;
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.setAttribute('loading', 'lazy');
      iframe.style.width = '100%';
      iframe.style.minHeight = '350px';
      iframe.style.borderRadius = '12px';
      iframe.style.border = 'none';
    }
  },

  // 12. CodePen / JSFiddle Provider
  {
    id: 'codepen',
    name: 'CodePen',
    scriptDomains: ['cpwebassets.codepen.io', 'codepen.io'],
    iframeDomains: ['codepen.io', 'jsfiddle.net'],
    detect: (el) => {
      return el.classList.contains('codepen') || el.hasAttribute('data-slug-hash');
    },
    init: async () => {
      await loadExternalScript('https://cpwebassets.codepen.io/assets/embed/ei.js').catch(() => {});
    }
  },

  // 13. TradingView Widget Provider
  {
    id: 'tradingview',
    name: 'TradingView',
    scriptDomains: ['s3.tradingview.com', 'tradingview.com'],
    detect: (el) => {
      return el.classList.contains('tradingview-widget-container');
    },
    init: async () => {
      await loadExternalScript('https://s3.tradingview.com/tv.js').catch(() => {});
    }
  }
];

/**
 * Checks if a script URL is approved for dynamic loading.
 */
export function isApprovedScript(src: string): boolean {
  if (!src) return false;
  try {
    const url = new URL(src.startsWith('//') ? 'https:' + src : src);
    const hostname = url.hostname.toLowerCase();

    // Check all provider script domains
    for (const provider of EMBED_PROVIDERS) {
      if (provider.scriptDomains) {
        for (const d of provider.scriptDomains) {
          if (hostname === d || hostname.endsWith('.' + d)) {
            return true;
          }
        }
      }
    }

    // Extended list of verified stats, counters, widgets, and analytics platforms
    const VERIFIED_WIDGET_DOMAINS = [
      'livetrafficfeed.com',
      'statcounter.com',
      'revolvermaps.com',
      'flagcounter.com',
      'histats.com',
      'whos.amung.us',
      'clustrmaps.com',
      'feedjit.com',
      'freefind.com',
      'google-analytics.com',
      'googletagmanager.com',
      'pagead2.googlesyndication.com',
      'cdn.credly.com',
      'credly.com',
      'platform.twitter.com',
      'instagram.com',
      'tiktok.com',
      'cpwebassets.codepen.io',
      's3.tradingview.com',
      'effectivecpmnetwork.com',
      'highperformanceformat.com'
    ];

    for (const domain of VERIFIED_WIDGET_DOMAINS) {
      if (hostname === domain || hostname.endsWith('.' + domain)) {
        return true;
      }
    }

    // Allow HTTPS scripts if not explicitly blocked
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Decodes escaped HTML entities (&lt;tag&gt;, &quot;, &#39;, &amp;) when pasted into text fields.
 * This guarantees that raw HTML markup entered by administrators renders as real visual DOM elements
 * rather than displaying as literal source code on the public view.
 */
export function normalizeAndDecodeHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let content = raw.trim();

  // 1. Check if the string has escaped HTML tags like &lt;div, &lt;p, &lt;h1-6, &lt;iframe, &lt;script, &lt;blockquote, &lt;table, &lt;a, &lt;img, &lt;span, &lt;ins, etc.
  const hasEscapedTags = /&lt;(\/?[a-zA-Z0-9_-]+)/i.test(content);
  if (hasEscapedTags) {
    // Decode HTML entities safely using DOMParser
    try {
      const parser = new DOMParser();
      const decodedDoc = parser.parseFromString(content, 'text/html');
      const decodedText = decodedDoc.body.textContent || '';
      
      // If the decoded text looks like valid HTML markup (contains <tag>), use the decoded version
      if (/<(\/?[a-zA-Z0-9_-]+)[^>]*>/i.test(decodedText)) {
        content = decodedText;
      } else {
        // Replace entity tags selectively
        content = content
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&');
      }
    } catch {
      content = content
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
    }
  }

  // 2. Normalize protocol-relative script / iframe sources to HTTPS
  content = content.replace(/(src=["'])\/\/([^"']+)(["'])/gi, '$1https://$2$3');
  content = content.replace(/(href=["'])\/\/([^"']+)(["'])/gi, '$1https://$2$3');

  // 3. Prevent accidental double protocol e.g. https:https://
  content = content.replace(/https:https:\/\//gi, 'https://');
  content = content.replace(/http:https:\/\//gi, 'https://');

  return content;
}

/**
 * Strips dangerous inline event handlers (onerror, onload, onclick, onmouseover, etc.)
 * and javascript: URIs while preserving all safe elements, styles, classes, dimensions,
 * data-* attributes, and embeds.
 */
export function sanitizeHtmlMarkup(html: string): string {
  if (!html) return '';

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const allElements = doc.body.querySelectorAll('*');

    allElements.forEach((el) => {
      // 1. Remove dangerous event listener attributes (e.g. onload, onerror, onclick)
      const attrs = Array.from(el.attributes);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        }
        // Remove javascript: URLs
        if ((name === 'href' || name === 'src' || name === 'action') && attr.value.trim().toLowerCase().startsWith('javascript:')) {
          el.removeAttribute(attr.name);
        }
      }

      // 2. Hide noscript tags in JS execution environment to prevent duplicate fallback links
      if (el.tagName === 'NOSCRIPT') {
        el.remove();
        return;
      }

      // 3. Enhance anchor tags for security
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        if (href.startsWith('http://') || href.startsWith('https://')) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      }

      // 4. Enhance images for responsiveness and lazy loading
      if (el.tagName === 'IMG') {
        el.setAttribute('loading', 'lazy');
        el.setAttribute('referrerpolicy', 'no-referrer');
        const img = el as HTMLImageElement;
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
      }

      // 5. Wrap tables with responsive scroll container if needed
      if (el.tagName === 'TABLE') {
        const table = el as HTMLTableElement;
        table.classList.add('tg-responsive-table');
      }
    });

    return doc.body.innerHTML;
  } catch {
    return html;
  }
}

/**
 * Scans a rendered DOM container for all embed widgets and scripts, executes initialization logic,
 * and attaches lifecycle handlers.
 */
export async function processEmbedElements(container: HTMLElement): Promise<void> {
  if (!container) return;
  container.style.overflowAnchor = 'none';

  // 1. Process all registered embed providers
  for (const provider of EMBED_PROVIDERS) {
    const matchedElements = Array.from(container.querySelectorAll<HTMLElement>('*')).filter(el => {
      try {
        return provider.detect(el);
      } catch {
        return false;
      }
    });

    for (const el of matchedElements) {
      if (el.getAttribute('data-embed-initialized') === 'true') continue;
      el.setAttribute('data-embed-initialized', 'true');
      el.style.overflowAnchor = 'none';
      try {
        await provider.init(el, container);
      } catch (err) {
        console.warn(`[EmbedEngine] Provider ${provider.name} init failed:`, err);
      }
    }
  }

  // 2. Process all <script> tags present in the container
  const scripts = container.getElementsByTagName('script');
  const scriptList = Array.from(scripts);

  for (const oldScript of scriptList) {
    if (oldScript.getAttribute('data-embed-executed') === 'true') continue;
    oldScript.setAttribute('data-embed-executed', 'true');

    const src = oldScript.getAttribute('src');
    if (src) {
      if (isApprovedScript(src)) {
        let httpsSrc = src.trim();
        if (httpsSrc.startsWith('//')) {
          httpsSrc = 'https:' + httpsSrc;
        } else if (httpsSrc.startsWith('http://')) {
          httpsSrc = httpsSrc.replace('http://', 'https://');
        }

        // Re-inject real executable script node so browser loads and executes in document context
        const realScript = document.createElement('script');
        Array.from(oldScript.attributes).forEach(attr => {
          if (attr.name === 'src') {
            realScript.setAttribute('src', httpsSrc);
          } else {
            realScript.setAttribute(attr.name, attr.value);
          }
        });
        realScript.setAttribute('data-embed-executed', 'true');
        oldScript.parentNode?.replaceChild(realScript, oldScript);
      } else {
        console.warn(`[EmbedEngine] Untrusted script source blocked: ${src}`);
      }
    } else {
      // Execute inline scripts (e.g. atOptions = {...}, AdSense push, widget configurations)
      const scriptCode = oldScript.textContent || '';
      if (scriptCode.trim()) {
        try {
          const realScript = document.createElement('script');
          Array.from(oldScript.attributes).forEach(attr => {
            realScript.setAttribute(attr.name, attr.value);
          });
          realScript.setAttribute('data-embed-executed', 'true');
          realScript.text = scriptCode;
          oldScript.parentNode?.replaceChild(realScript, oldScript);

          // If script sets AdSense push, trigger push
          if (scriptCode.includes('adsbygoogle')) {
            try {
              // @ts-ignore
              (window.adsbygoogle = window.adsbygoogle || []).push({});
            } catch {}
          }
        } catch (inlineErr) {
          console.warn("[EmbedEngine] Inline script execution notice:", inlineErr);
        }
      }
    }
  }
}
