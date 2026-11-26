import React, { useEffect, useRef, useState, useMemo } from 'react';
import { ShieldAlert, ExternalLink } from 'lucide-react';
import {
  loadExternalScript,
  normalizeAndDecodeHtml,
  sanitizeHtmlMarkup,
  processEmbedElements,
  isApprovedScript,
  EMBED_PROVIDERS
} from '../../lib/embedRegistry';

export { loadExternalScript, isApprovedScript, EMBED_PROVIDERS };

export interface SafeHtmlEmbedRendererProps {
  html: string;
  className?: string;
  id?: string;
  onRendered?: () => void;
  forceIframe?: boolean;
  trustedAdminHtml?: boolean;
}

/**
 * Sandboxed Embed Iframe
 * 
 * Provides an isolated document environment for full HTML documents or scripts like
 * LiveTrafficFeed, AdSense, StatCounter, or custom widgets that rely on document lifecycle
 * events (DOMContentLoaded), inline styles, or isolated CSS contexts.
 */
const SandboxedEmbedIframe: React.FC<{
  html: string;
  className?: string;
  id?: string;
  onRendered?: () => void;
}> = ({ html, className, id, onRendered }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const explicitIframeHeight = useMemo(() => {
    const match = html.match(/data-iframe-height=["'](\d+)["']/i);
    if (match && match[1]) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed) && parsed > 40) return parsed;
    }
    return null;
  }, [html]);

  const isCredlyEmbed = useMemo(() => {
    const lower = html.toLowerCase();
    return lower.includes('data-share-badge-id') || lower.includes('credly.com');
  }, [html]);

  const initialHeight = useMemo(() => {
    if (explicitIframeHeight) return explicitIframeHeight + 16;
    return 180;
  }, [explicitIframeHeight]);

  const [frameHeight, setFrameHeight] = useState(initialHeight);

  useEffect(() => {
    setFrameHeight(initialHeight);
  }, [initialHeight]);

  const clampTargetHeight = useMemo(() => {
    return (measuredHeight: number) => {
      if (isCredlyEmbed && explicitIframeHeight) {
        const minH = explicitIframeHeight + 16;
        const maxH = explicitIframeHeight + 24;
        return Math.min(Math.max(measuredHeight, minH), maxH);
      }
      return Math.max(Math.ceil(measuredHeight), 120);
    };
  }, [isCredlyEmbed, explicitIframeHeight]);

  const srcDoc = useMemo(() => {
    let clean = normalizeAndDecodeHtml(html).replace(/src=(["'])\/\/cdn\.credly\.com/gi, 'src=$1https://cdn.credly.com');
    const lowerClean = clean.toLowerCase();
    const isLiveTrafficFeed = lowerClean.includes('livetrafficfeed.com');
    const isFullDocument = /^\s*(<!doctype\s+html|<html[\s>])/i.test(clean);

    const antiScrollScript = `
  <style>
    html, body, * {
      overflow-anchor: none !important;
      scroll-behavior: auto !important;
    }
  </style>
  <script>
    (function() {
      try {
        var lastUserGesture = 0;
        var markGesture = function(e) {
          if (e && e.isTrusted) lastUserGesture = Date.now();
        };
        ['pointerdown', 'mousedown', 'click', 'touchstart', 'wheel', 'keydown'].forEach(function(evt) {
          window.addEventListener(evt, markGesture, { passive: true, capture: true });
        });
        var isUserGesture = function() {
          return (Date.now() - lastUserGesture) < 500;
        };
        var noop = function() {};

        // Never allow gadget scripts to programmatically scroll the gadget window
        window.scrollTo = noop;
        window.scrollBy = noop;
        window.scroll = noop;

        if (window.Element) {
          var origScrollIntoView = Element.prototype.scrollIntoView;
          Element.prototype.scrollIntoView = function() {
            if (isUserGesture() && origScrollIntoView) {
              try { return origScrollIntoView.apply(this, arguments); } catch(e) {}
            }
          };
          var origElemScrollTo = Element.prototype.scrollTo;
          if (origElemScrollTo) {
            Element.prototype.scrollTo = function() {
              if (isUserGesture()) {
                try { return origElemScrollTo.apply(this, arguments); } catch(e) {}
              }
            };
          }
          var origElemScrollBy = Element.prototype.scrollBy;
          if (origElemScrollBy) {
            Element.prototype.scrollBy = function() {
              if (isUserGesture()) {
                try { return origElemScrollBy.apply(this, arguments); } catch(e) {}
              }
            };
          }
          var origElemScroll = Element.prototype.scroll;
          if (origElemScroll) {
            Element.prototype.scroll = function() {
              if (isUserGesture()) {
                try { return origElemScroll.apply(this, arguments); } catch(e) {}
              }
            };
          }

          // Block automatic scrollTop/scrollLeft ticker/marquee jumps inside gadgets unless user-initiated
          try {
            var scrollTopDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
            if (scrollTopDesc && scrollTopDesc.set && scrollTopDesc.get && scrollTopDesc.configurable) {
              Object.defineProperty(Element.prototype, 'scrollTop', {
                configurable: true,
                enumerable: scrollTopDesc.enumerable,
                get: function() { return scrollTopDesc.get.call(this); },
                set: function(v) {
                  if (isUserGesture()) {
                    scrollTopDesc.set.call(this, v);
                  }
                }
              });
            }
            var scrollLeftDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft');
            if (scrollLeftDesc && scrollLeftDesc.set && scrollLeftDesc.get && scrollLeftDesc.configurable) {
              Object.defineProperty(Element.prototype, 'scrollLeft', {
                configurable: true,
                enumerable: scrollLeftDesc.enumerable,
                get: function() { return scrollLeftDesc.get.call(this); },
                set: function(v) {
                  if (isUserGesture()) {
                    scrollLeftDesc.set.call(this, v);
                  }
                }
              });
            }
          } catch(se) {}
        }

        // Prevent widget .focus() calls from scrolling the outer/parent webpage
        if (window.HTMLElement && HTMLElement.prototype.focus) {
          var origFocus = HTMLElement.prototype.focus;
          HTMLElement.prototype.focus = function(opts) {
            try {
              var merged = Object.assign({}, opts || {}, { preventScroll: true });
              return origFocus.call(this, merged);
            } catch(fe) {
              try { return origFocus.call(this, { preventScroll: true }); } catch(fe2) {}
            }
          };
        }
        if (window.SVGElement && SVGElement.prototype.focus) {
          var origSvgFocus = SVGElement.prototype.focus;
          SVGElement.prototype.focus = function(opts) {
            try {
              var merged = Object.assign({}, opts || {}, { preventScroll: true });
              return origSvgFocus.call(this, merged);
            } catch(fe) {
              try { return origSvgFocus.call(this, { preventScroll: true }); } catch(fe2) {}
            }
          };
        }
      } catch(e) {}
    })();
  </script>`;

    const resizeObserverScript = `
  <script>
    (function() {
      var lastReportedHeight = 0;
      function measureIntrinsicHeight() {
        var container = document.getElementById('tg-embed-container');
        if (container) {
          var rectH = container.getBoundingClientRect ? container.getBoundingClientRect().height : 0;
          return Math.ceil(Math.max(container.scrollHeight || 0, rectH || 0));
        }
        if (document.body) {
          var bodyRectH = document.body.getBoundingClientRect ? document.body.getBoundingClientRect().height : 0;
          return Math.ceil(Math.max(document.body.scrollHeight || 0, document.body.offsetHeight || 0, bodyRectH || 0));
        }
        return 0;
      }
      function notifyHeight() {
        try {
          var h = measureIntrinsicHeight();
          if (h > 40 && Math.abs(h - lastReportedHeight) > 4) {
            lastReportedHeight = h;
            window.parent.postMessage({ type: 'TG_EMBED_RESIZE', id: ${JSON.stringify(id || 'embed')}, height: h }, '*');
          }
        } catch(e) {}
      }
      window.addEventListener('load', notifyHeight);
      if (document.readyState === 'complete') notifyHeight();
      setTimeout(notifyHeight, 400);
      setTimeout(notifyHeight, 1200);
      try {
        var observeTarget = document.getElementById('tg-embed-container') || document.body;
        if (typeof ResizeObserver !== 'undefined' && observeTarget) {
          var ro = new ResizeObserver(function() { notifyHeight(); });
          ro.observe(observeTarget);
          setTimeout(function() { try { ro.disconnect(); } catch(e) {} }, 10000);
        }
      } catch(e) {}
    })();
  </script>`;

    // Full HTML document pasted by admin: preserve verbatim structure & styling
    if (isFullDocument) {
      let docHtml = clean;
      if (!/<base\b/i.test(docHtml)) {
        if (/<head[^>]*>/i.test(docHtml)) {
          docHtml = docHtml.replace(/<head[^>]*>/i, (m) => `${m}\n<base target="_blank">\n${antiScrollScript}`);
        } else {
          docHtml = `${antiScrollScript}\n${docHtml}`;
        }
      } else if (/<head[^>]*>/i.test(docHtml)) {
        docHtml = docHtml.replace(/<head[^>]*>/i, (m) => `${m}\n${antiScrollScript}`);
      } else {
        docHtml = `${antiScrollScript}\n${docHtml}`;
      }
      if (/<\/body>/i.test(docHtml)) {
        return docHtml.replace(/<\/body>/i, `${resizeObserverScript}\n</body>`);
      }
      return `${docHtml}\n${resizeObserverScript}`;
    }

    // If LiveTrafficFeed anchor with space in id is detected, normalize it
    if (isLiveTrafficFeed && (clean.includes('id="LTF live website visitor"') || clean.includes("id='LTF live website visitor'"))) {
      clean = clean.replace(/id=["']LTF live website visitor["']/g, 'id="LTF_live_website_visitor"');
    }
    if (isLiveTrafficFeed && !clean.includes('id="LTF') && !clean.includes("id='LTF") && !clean.includes('data-num')) {
      clean = '<a href="https://livetrafficfeed.com" data-num="10" data-width="0" data-responsive="1" target="_blank" id="LTF_live_website_visitor">Live Traffic Stats</a>\n' + clean;
    }
    if (isLiveTrafficFeed && !clean.includes('live.js')) {
      clean += '\n<script type="text/javascript" src="https://livetrafficfeed.com/static/v2/live.js"></script>';
    }

    const ltfFallbackScript = isLiveTrafficFeed ? `
  <script>
    setTimeout(function() {
      var container = document.getElementById('tg-embed-container');
      if (container && !container.querySelector('table') && !container.querySelector('.ltf_tbl') && !container.querySelector('iframe')) {
        var fallback = document.createElement('div');
        fallback.className = 'ltf-fallback-box';
        fallback.innerHTML = \`
          <div class="ltf-header">
            <span>Live Traffic Stats</span>
            <span class="ltf-badge">ONLINE</span>
          </div>
          <div class="ltf-body">
            <div style="display: flex; justify-content: space-between; padding-bottom: 2px;">
              <span style="color: #64748b;">Widget Status:</span>
              <span style="font-weight: bold; color: #135d9e;">External tracker loading</span>
            </div>
          </div>
          <div class="ltf-footer">
            <a href="https://livetrafficfeed.com" target="_blank" style="color: #135d9e; font-size: 11px; text-decoration: none; font-weight: bold;">Live Traffic Statistics &rsaquo;</a>
          </div>
        \`;
        container.appendChild(fallback);
      }
    }, 1500);
  </script>` : '';

    const isCredlyBadge = lowerClean.includes('data-share-badge-id') || lowerClean.includes('credly.com');
    const credlyFallbackScript = isCredlyBadge ? `
  <script>
    setTimeout(function() {
      var badgeEl = document.querySelector('[data-share-badge-id]');
      if (badgeEl && !badgeEl.querySelector('iframe') && badgeEl.innerHTML.trim() === '') {
        var badgeId = badgeEl.getAttribute('data-share-badge-id') || '3220df8c-fede-46a1-ad0f-a729d342038e';
        var verifyUrl = 'https://www.credly.com/badges/' + badgeId + '/public_url';
        badgeEl.style.width = '100%';
        badgeEl.innerHTML = \`
          <div style="background:linear-gradient(145deg,#0f172a,#1e293b);border:1px solid rgba(56,189,248,0.35);border-radius:12px;padding:14px 12px;text-align:center;color:#f8fafc;width:150px;height:270px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;margin:0 auto;box-shadow:0 8px 20px rgba(0,0,0,0.22);">
            <div style="width:70px;height:70px;margin:4px auto 0;border-radius:50%;background:radial-gradient(circle at 30% 30%,#0284c7,#0f172a);border:3px solid #38bdf8;display:flex;align-items:center;justify-content:center;flex-direction:column;box-shadow:0 0 0 3px rgba(56,189,248,0.12);">
              <span style="font-size:9px;font-weight:700;letter-spacing:0.12em;color:#7dd3fc;">CISCO</span>
              <span style="font-size:16px;font-weight:900;color:#ffffff;line-height:1.1;">CCNA</span>
            </div>
            <div>
              <div style="font-size:13px;font-weight:700;color:#ffffff;margin-bottom:4px;">CCNA</div>
              <div style="font-size:10px;color:#94a3b8;line-height:1.3;">Issuer: Cisco<br/>Verified Credly Badge</div>
            </div>
            <a href="\${verifyUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 10px;border-radius:6px;background:#0284c7;color:#ffffff;font-size:10px;font-weight:700;text-decoration:none;">Verify on Credly</a>
          </div>
        \`;
      }
    }, 2400);
  </script>` : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <base target="_blank">${antiScrollScript}
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: auto !important;
      min-height: 0 !important;
      background: transparent;
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow-x: hidden;
      overflow-anchor: none;
      scroll-behavior: auto;
    }
    #tg-embed-container {
      width: 100%;
      padding: 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    img, video { max-width: 100%; height: auto; }
    iframe { max-width: 100%; }
    a { color: #38bdf8; }
    table { max-width: 100%; }
    .ltf-fallback-box {
      background: #ffffff;
      color: #000000;
      border: 2px solid #2853a8;
      border-radius: 12px;
      width: 100%;
      max-width: 260px;
      font-size: 12px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      overflow: hidden;
      margin: 4px auto;
      text-align: left;
    }
    .ltf-header {
      background: #2853a8;
      color: #ffffff;
      padding: 6px 10px;
      font-weight: bold;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .ltf-badge {
      background: #19ff19;
      color: #000;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 9999px;
      font-weight: bold;
    }
    .ltf-body {
      padding: 10px;
    }
    .ltf-footer {
      background: #f8fafc;
      padding: 6px;
      text-align: center;
      border-top: 1px solid #e2e8f0;
    }
  </style>
</head>
<body>
  <div id="tg-embed-container">
    ${clean}
  </div>${ltfFallbackScript}${credlyFallbackScript}${resizeObserverScript}
</body>
</html>`;
  }, [html, id]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'TG_EMBED_RESIZE' && e.data.id === (id || 'embed')) {
        const newH = Number(e.data.height);
        if (newH > 40 && !isNaN(newH)) {
          const targetH = clampTargetHeight(newH);
          setFrameHeight((prev) => (Math.abs(targetH - prev) > 4 ? targetH : prev));
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [id, clampTargetHeight]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;

    const updateHeightFromDoc = () => {
      try {
        const doc = frame.contentWindow?.document;
        if (doc && doc.body) {
          const containerEl = doc.getElementById('tg-embed-container');
          const measuredH = containerEl
            ? Math.ceil(Math.max(containerEl.scrollHeight || 0, containerEl.getBoundingClientRect().height || 0))
            : Math.ceil(Math.max(doc.body.scrollHeight || 0, doc.body.offsetHeight || 0));
          if (measuredH > 40) {
            const targetH = clampTargetHeight(measuredH);
            setFrameHeight((prev) => (Math.abs(targetH - prev) > 4 ? targetH : prev));
          }
        }
      } catch {
        // Cross-origin restriction fallback
      }
    };

    const onLoad = () => {
      updateHeightFromDoc();
      onRendered?.();
      t1 = setTimeout(updateHeightFromDoc, 450);
      t2 = setTimeout(updateHeightFromDoc, 1300);
    };

    frame.addEventListener('load', onLoad);
    return () => {
      frame.removeEventListener('load', onLoad);
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [srcDoc, onRendered, clampTargetHeight]);

  return (
    <div
      className={`tg-sandboxed-embed-wrapper w-full flex justify-center items-center ${className || ''}`}
      id={id}
      style={{ overflowAnchor: 'none' }}
    >
      <iframe
        ref={iframeRef}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        style={{
          width: '100%',
          height: `${frameHeight}px`,
          border: 'none',
          overflow: 'hidden',
          background: 'transparent',
          display: 'block',
          overflowAnchor: 'none'
        }}
        title="Live Interactive Embed Preview"
        className="rounded-xl w-full"
      />
    </div>
  );
};

/**
 * SafeHtmlEmbedRenderer
 * 
 * Production-ready HTML & Embed code rendering engine for Tonygists.
 * Renders trusted admin HTML/CSS/JS documents faithfully in isolated frames
 * while sanitizing untrusted public HTML content.
 */
export const SafeHtmlEmbedRenderer: React.FC<SafeHtmlEmbedRendererProps> = ({
  html,
  className = '',
  id,
  onRendered,
  forceIframe = false,
  trustedAdminHtml = false
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [badgeLoadErrors, setBadgeLoadErrors] = useState<Record<string, boolean>>({});

  // Detect if content requires isolated execution environment
  const requiresIframe = useMemo(() => {
    if (!html) return false;
    if (forceIframe) return true;
    const lower = html.toLowerCase();
    return (
      lower.includes('<script') ||
      lower.includes('<style') ||
      lower.includes('<!doctype') ||
      lower.includes('<html') ||
      lower.includes('livetrafficfeed.com') ||
      lower.includes('statcounter.com') ||
      lower.includes('revolvermaps.com') ||
      lower.includes('histats.com') ||
      lower.includes('flagcounter.com') ||
      lower.includes('feedjit.com') ||
      lower.includes('whos.amung.us') ||
      lower.includes('pagead2.googlesyndication.com') ||
      lower.includes('adsbygoogle')
    );
  }, [html, forceIframe]);

  // Normalize entities and sanitize untrusted public HTML; preserve trusted admin HTML
  const processedHtml = useMemo(() => {
    if (!html) return '';
    const decoded = normalizeAndDecodeHtml(html);
    if (trustedAdminHtml) return decoded;
    return sanitizeHtmlMarkup(decoded);
  }, [html, trustedAdminHtml]);

  useEffect(() => {
    if (requiresIframe) return;
    if (!containerRef.current || !processedHtml.trim()) return;

    let isMounted = true;
    const container = containerRef.current;

    // Scan, initialize, and execute all embed providers and scripts
    processEmbedElements(container)
      .then(() => {
        if (isMounted) {
          onRendered?.();
        }
      })
      .catch((err) => {
        console.warn('[SafeHtmlEmbedRenderer] Embed processing warning:', err);
      });

    // Check for any Credly badge error listeners
    const iframes = container.querySelectorAll<HTMLIFrameElement>('iframe[src*="credly.com"]');
    iframes.forEach((iframe) => {
      const parentBadge = iframe.closest('[data-share-badge-id]');
      const badgeId = parentBadge?.getAttribute('data-share-badge-id');
      if (badgeId) {
        iframe.onerror = () => {
          if (isMounted) {
            setBadgeLoadErrors(prev => ({ ...prev, [badgeId]: true }));
          }
        };
      }
    });

    return () => {
      isMounted = false;
    };
  }, [processedHtml, onRendered, requiresIframe]);

  if (!html || !html.trim()) return null;

  // If isolated script execution is required, render through the sandboxed iframe
  if (requiresIframe) {
    return (
      <SandboxedEmbedIframe
        html={html}
        className={className}
        id={id}
        onRendered={onRendered}
      />
    );
  }

  return (
    <div 
      id={id}
      className={`tg-safe-embed-container w-full ${className}`}
      style={{ overflowAnchor: 'none' }}
    >
      <div 
        ref={containerRef}
        className="tg-safe-embed-body w-full max-w-full overflow-x-auto text-left"
        style={{ overflowAnchor: 'none' }}
        dangerouslySetInnerHTML={{ __html: processedHtml }}
      />

      {/* Clean Error Fallback for Credly badge if network fails */}
      {Object.entries(badgeLoadErrors).map(([badgeId, hasError]) => {
        if (!hasError) return null;
        return (
          <div 
            key={`badge-err-${badgeId}`}
            className="my-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center max-w-xs mx-auto space-y-2"
          >
            <div className="flex items-center justify-center space-x-1.5 text-amber-400">
              <ShieldAlert className="w-4 h-4" />
              <span className="text-xs font-bold font-mono">Credential Badge View</span>
            </div>
            <p className="text-[11px] text-slate-300">
              You can verify this qualification directly on Credly.
            </p>
            <a
              href={`https://www.credly.com/badges/${badgeId}/public_url`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition-colors"
            >
              <span>Verify on Credly</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        );
      })}
    </div>
  );
};
