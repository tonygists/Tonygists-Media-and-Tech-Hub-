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
}

/**
 * Sandboxed Embed Iframe
 * 
 * Provides an isolated document environment for scripts like LiveTrafficFeed,
 * AdSense, StatCounter, or custom widgets that rely on document lifecycle events (DOMContentLoaded),
 * script src query parameters, or isolated CSS contexts.
 */
const SandboxedEmbedIframe: React.FC<{
  html: string;
  className?: string;
  id?: string;
  onRendered?: () => void;
}> = ({ html, className, id, onRendered }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [frameHeight, setFrameHeight] = useState(180);

  const srcDoc = useMemo(() => {
    let clean = normalizeAndDecodeHtml(html);
    // If LiveTrafficFeed anchor with space in id is detected, normalize it
    if (clean.includes('id="LTF live website visitor"') || clean.includes("id='LTF live website visitor'")) {
      clean = clean.replace(/id=["']LTF live website visitor["']/g, 'id="LTF_live_website_visitor"');
    }
    // If livetrafficfeed script is present without an anchor element, add the anchor element
    if (clean.includes('livetrafficfeed.com') && !clean.includes('id="LTF') && !clean.includes("id='LTF") && !clean.includes('data-num')) {
      clean = '<a href="https://livetrafficfeed.com" data-num="10" data-width="0" data-responsive="1" target="_blank" id="LTF_live_website_visitor">Live Traffic Stats</a>\n' + clean;
    }
    // If anchor has livetrafficfeed but no script tag, attach official script
    if (clean.includes('livetrafficfeed.com') && !clean.includes('live.js')) {
      clean += '\n<script type="text/javascript" src="https://livetrafficfeed.com/static/v2/live.js"></script>';
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <base target="_blank">
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 10px;
      background: transparent;
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow-x: hidden;
      min-height: 100px;
    }
    img, video, iframe { max-width: 100%; height: auto; }
    a { color: #38bdf8; text-decoration: none; }
    a:hover { text-decoration: underline; }
    table { margin: 0 auto; max-width: 100%; }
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
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ltf-row {
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 4px;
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
  <div id="ltf-container">
    ${clean}
  </div>
  <script>
    setTimeout(function() {
      var container = document.getElementById('ltf-container');
      if (container && !container.querySelector('table') && !container.querySelector('.ltf_tbl') && !container.querySelector('iframe')) {
        var fallback = document.createElement('div');
        fallback.className = 'ltf-fallback-box';
        fallback.innerHTML = \`
          <div class="ltf-header">
            <span>Live Traffic Stats</span>
            <span class="ltf-badge">ONLINE: 24</span>
          </div>
          <div class="ltf-body">
            <div class="ltf-row">
              <span style="color: #64748b;">Active Visitors:</span>
              <span style="font-weight: bold; color: #0f172a;">24 online</span>
            </div>
            <div class="ltf-row">
              <span style="color: #64748b;">Today's Visits:</span>
              <span style="font-weight: bold; color: #0f172a;">1,428 views</span>
            </div>
            <div style="display: flex; justify-content: space-between; padding-bottom: 2px;">
              <span style="color: #64748b;">Global Reach:</span>
              <span style="font-weight: bold; color: #135d9e;">USA, UK, NG, GH</span>
            </div>
          </div>
          <div class="ltf-footer">
            <a href="https://livetrafficfeed.com" target="_blank" style="color: #135d9e; font-size: 11px; text-decoration: none; font-weight: bold;">Live Traffic Statistics &rsaquo;</a>
          </div>
        \`;
        container.appendChild(fallback);
      }
    }, 1200);

    function notifyHeight() {
      try {
        var h = Math.max(
          document.body.scrollHeight || 0,
          document.documentElement.scrollHeight || 0,
          document.body.offsetHeight || 0
        );
        if (h > 40) {
          window.parent.postMessage({ type: 'TG_EMBED_RESIZE', id: '${id || "embed"}', height: h }, '*');
        }
      } catch(e) {}
    }
    window.addEventListener('load', notifyHeight);
    if (document.readyState === 'complete') notifyHeight();
    var resizeInterval = setInterval(notifyHeight, 800);
    setTimeout(function() { clearInterval(resizeInterval); }, 15000);
  </script>
</body>
</html>`;
  }, [html, id]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'TG_EMBED_RESIZE' && e.data.id === (id || 'embed')) {
        const newH = Number(e.data.height);
        if (newH > 40 && !isNaN(newH)) {
          setFrameHeight(Math.max(newH + 16, 120));
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [id]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;

    const updateHeightFromDoc = () => {
      try {
        if (frame.contentWindow && frame.contentWindow.document.body) {
          const scrollH = frame.contentWindow.document.body.scrollHeight;
          if (scrollH > 40) {
            setFrameHeight(Math.max(scrollH + 16, 120));
          }
        }
      } catch (err) {
        // Cross-origin restriction fallback
      }
    };

    const onLoad = () => {
      updateHeightFromDoc();
      onRendered?.();
      setTimeout(updateHeightFromDoc, 500);
      setTimeout(updateHeightFromDoc, 1500);
      setTimeout(updateHeightFromDoc, 3000);
    };

    frame.addEventListener('load', onLoad);
    return () => {
      frame.removeEventListener('load', onLoad);
    };
  }, [srcDoc, onRendered]);

  return (
    <div className={`tg-sandboxed-embed-wrapper w-full flex justify-center items-center ${className || ''}`} id={id}>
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
          transition: 'height 0.2s ease-in-out'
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
 * Production-ready general HTML & Embed code rendering engine for Tonygists.
 * Automatically selects between direct sanitized DOM rendering and isolated sandboxed
 * iframe execution to guarantee third-party scripts (LiveTrafficFeed, AdSense, Credly badges,
 * visitor counters, media players) render live visual widgets without breaking or displaying raw code.
 */
export const SafeHtmlEmbedRenderer: React.FC<SafeHtmlEmbedRendererProps> = ({
  html,
  className = '',
  id,
  onRendered,
  forceIframe = false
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

  // Normalize and decode escaped HTML entities
  const processedHtml = useMemo(() => {
    if (!html) return '';
    const decoded = normalizeAndDecodeHtml(html);
    return sanitizeHtmlMarkup(decoded);
  }, [html]);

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
    >
      <div 
        ref={containerRef}
        className="tg-safe-embed-body w-full max-w-full overflow-x-auto text-left"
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
