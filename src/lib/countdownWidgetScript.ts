import { DEFAULT_COUNTDOWN_WIDGET_BASE_URL } from './countdownHelpers';

/**
 * Generates the self-contained, zero-dependency embeddable JavaScript widget
 * served at `/countdown-widget.js` across Express, Cloudflare Worker, and Pages.
 *
 * Security & Isolation Guarantees:
 * - Zero admin tokens, API keys, or sensitive internal metadata
 * - Shadow DOM + uniquely prefixed `.tg-cd-*` CSS classes prevent host CSS/JS interference
 * - Strict DOM textContent rendering (no raw HTML injection from dynamic event fields)
 * - Strict URL & hex color sanitization before applying styles or links
 */
export function renderCountdownWidgetScript(defaultOrigin?: string): string {
  const safeDefaultOrigin = String(defaultOrigin || DEFAULT_COUNTDOWN_WIDGET_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/['"\\<>]/g, '');

  return `/* TonyGists Smart Countdown Widget v1.0 */
(function () {
  'use strict';

  var DEFAULT_API_BASE = '${safeDefaultOrigin}';
  var REFRESH_INTERVAL_MS = 300000;
  var HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

  function sanitizeColor(val, fallback) {
    var str = typeof val === 'string' ? val.trim() : '';
    return HEX_RE.test(str) ? str : fallback;
  }

  function resolveSafeUrl(val, apiBase, allowRelative) {
    var str = typeof val === 'string' ? val.trim() : '';
    if (!str) return '';
    var lower = str.toLowerCase();
    if (
      lower.indexOf('javascript:') === 0 ||
      lower.indexOf('vbscript:') === 0 ||
      lower.indexOf('data:text/html') === 0 ||
      lower.indexOf('data:image/svg+xml') === 0
    ) {
      return '';
    }
    if (allowRelative && (str.indexOf('/api/uploads/') === 0 || str.indexOf('/uploads/') === 0)) {
      if (str.indexOf('..') !== -1) return '';
      return apiBase.replace(/\\/+$/, '') + str;
    }
    try {
      var parsed = new URL(str);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch (_) {}
    return '';
  }

  function resolveApiBase(scriptEl) {
    var explicit = scriptEl && scriptEl.getAttribute('data-api-base');
    if (explicit) {
      var cleanExplicit = resolveSafeUrl(explicit, DEFAULT_API_BASE, false);
      if (cleanExplicit) return cleanExplicit.replace(/\\/+$/, '');
    }
    if (scriptEl && scriptEl.src) {
      try {
        var u = new URL(scriptEl.src, window.location.href);
        if (u.protocol === 'https:' || u.protocol === 'http:') {
          return u.origin;
        }
      } catch (_) {}
    }
    return DEFAULT_API_BASE;
  }

  function findWidgetScripts() {
    var list = [];
    if (document.currentScript && !document.currentScript.getAttribute('data-tg-cd-init')) {
      list.push(document.currentScript);
      return list;
    }
    var scripts = document.querySelectorAll('script[src*="countdown-widget.js"]');
    for (var i = 0; i < scripts.length; i++) {
      if (!scripts[i].getAttribute('data-tg-cd-init')) {
        list.push(scripts[i]);
      }
    }
    return list;
  }

  function buildGradientCss(data, isLight) {
    var c1 = sanitizeColor(data.backgroundColor, isLight ? '#ffffff' : '#1d4ed8');
    var c2 = sanitizeColor(data.secondaryBackgroundColor, isLight ? '#eff6ff' : '#7c3aed');
    var c3 = sanitizeColor(data.accentColor, isLight ? '#fef3c7' : '#ec4899');
    var preset = data.gradientPreset || 'aurora_prism';
    if (preset === 'sunset_gold') {
      return 'linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 52%, ' + c3 + ' 100%)';
    }
    if (preset === 'royal_obsidian') {
      return 'linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 56%, ' + c3 + ' 100%)';
    }
    if (preset === 'pearl_daylight') {
      return 'linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 54%, ' + c3 + ' 100%)';
    }
    return 'linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 50%, ' + c3 + ' 100%)';
  }

  function buildStyles() {
    return [
      ':host, .tg-cd-host { display: block; width: 100%; max-width: 100%; box-sizing: border-box; font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; line-height: 1.4; }',
      '.tg-cd-host *, .tg-cd-host *::before, .tg-cd-host *::after { box-sizing: border-box; }',
      '.tg-cd-card { position: relative; width: 100%; max-width: 100%; overflow: hidden; border-radius: 20px; padding: clamp(18px, 3.2vw, 32px); box-shadow: 0 20px 45px -15px rgba(15, 23, 42, 0.38); border: 1px solid rgba(255, 255, 255, 0.18); background-size: 200% 200%; animation: tgCdGradientShift 12s ease infinite; transition: transform 0.25s ease, box-shadow 0.25s ease; }',
      '.tg-cd-card.tg-cd-light { border-color: rgba(15, 23, 42, 0.12); box-shadow: 0 18px 40px -16px rgba(15, 23, 42, 0.16); }',
      '.tg-cd-bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0; pointer-events: none; }',
      '.tg-cd-scrim { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: linear-gradient(160deg, rgba(10, 15, 30, 0.56) 0%, rgba(15, 23, 42, 0.72) 100%); }',
      '.tg-cd-card.tg-cd-light .tg-cd-scrim { background: linear-gradient(160deg, rgba(255, 255, 255, 0.82) 0%, rgba(248, 250, 252, 0.90) 100%); }',
      '.tg-cd-inner { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 18px; width: 100%; max-width: 100%; }',
      '.tg-cd-head { display: flex; flex-direction: column; gap: 6px; text-align: center; align-items: center; }',
      '.tg-cd-meta { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; opacity: 0.9; }',
      '.tg-cd-dot { opacity: 0.55; }',
      '.tg-cd-title { margin: 0; font-size: clamp(1.25rem, 2.8vw, 2rem); font-weight: 800; letter-spacing: -0.02em; line-height: 1.2; word-break: break-word; }',
      '.tg-cd-desc { margin: 0; max-width: 660px; font-size: clamp(0.875rem, 1.5vw, 1rem); opacity: 0.92; line-height: 1.55; word-break: break-word; }',
      '.tg-cd-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(8px, 1.8vw, 16px); width: 100%; }',
      '@media (max-width: 460px) { .tg-cd-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '.tg-cd-unit { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: clamp(12px, 2.2vw, 20px) 8px; border-radius: 16px; background: rgba(255, 255, 255, 0.14); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.22); min-width: 0; }',
      '.tg-cd-card.tg-cd-light .tg-cd-unit { background: rgba(255, 255, 255, 0.78); border-color: rgba(15, 23, 42, 0.1); box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06); }',
      '.tg-cd-num { font-variant-numeric: tabular-nums; font-size: clamp(1.75rem, 4.2vw, 3rem); font-weight: 800; line-height: 1; letter-spacing: -0.03em; transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease; will-change: transform, opacity; }',
      '.tg-cd-num.tg-cd-tick { animation: tgCdDigitPop 0.26s ease; }',
      '.tg-cd-label { margin-top: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; opacity: 0.85; }',
      '.tg-cd-complete { padding: clamp(16px, 2.6vw, 26px); border-radius: 16px; text-align: center; background: rgba(255, 255, 255, 0.16); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.26); font-size: clamp(1rem, 2vw, 1.35rem); font-weight: 700; line-height: 1.4; }',
      '.tg-cd-card.tg-cd-light .tg-cd-complete { background: rgba(255, 255, 255, 0.85); border-color: rgba(15, 23, 42, 0.12); }',
      '.tg-cd-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 4px; font-size: 12px; opacity: 0.9; }',
      '.tg-cd-foot.tg-cd-foot-center { justify-content: center; }',
      '.tg-cd-cta { display: inline-flex; align-items: center; justify-content: center; padding: 9px 18px; border-radius: 10px; font-size: 13px; font-weight: 700; text-decoration: none; background: rgba(255, 255, 255, 0.22); color: inherit; border: 1px solid rgba(255, 255, 255, 0.34); transition: background 0.2s ease, transform 0.2s ease; }',
      '.tg-cd-cta:hover { background: rgba(255, 255, 255, 0.32); transform: translateY(-1px); }',
      '.tg-cd-card.tg-cd-light .tg-cd-cta { background: rgba(15, 23, 42, 0.08); border-color: rgba(15, 23, 42, 0.16); }',
      '.tg-cd-brand { color: inherit; text-decoration: none; font-weight: 600; font-size: 12px; opacity: 0.85; transition: opacity 0.2s ease; }',
      '.tg-cd-brand:hover { opacity: 1; text-decoration: underline; }',
      '.tg-cd-state { padding: 20px; border-radius: 16px; text-align: center; font-size: 14px; font-weight: 500; background: rgba(15, 23, 42, 0.06); color: #475569; border: 1px dashed rgba(100, 116, 139, 0.35); }',
      '@media (prefers-reduced-motion: reduce) { .tg-cd-card { animation: none; } .tg-cd-num.tg-cd-tick { animation: none; } }',
      '@keyframes tgCdGradientShift { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }',
      '@keyframes tgCdDigitPop { 0% { opacity: 0.65; transform: translateY(-3px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }'
    ].join('\\n');
  }

  function formatEventDate(targetIso, timezone) {
    try {
      var dt = new Date(targetIso);
      if (isNaN(dt.getTime())) return '';
      var opts = {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      };
      if (timezone) {
        try {
          opts.timeZone = timezone;
          opts.timeZoneName = 'short';
        } catch (_) {}
      }
      return new Intl.DateTimeFormat(undefined, opts).format(dt);
    } catch (_) {
      return targetIso || '';
    }
  }

  function mountWidget(scriptEl) {
    scriptEl.setAttribute('data-tg-cd-init', '1');
    var eventId = (scriptEl.getAttribute('data-event-id') || 'default').trim();
    var containerId = (scriptEl.getAttribute('data-container-id') || 'tonygists-countdown').trim();
    var themeOverride = (scriptEl.getAttribute('data-theme') || '').trim().toLowerCase();
    var apiBase = resolveApiBase(scriptEl);

    var container = containerId ? document.getElementById(containerId) : null;
    if (!container) {
      container = document.createElement('div');
      container.id = containerId || ('tonygists-countdown-' + Math.random().toString(36).slice(2, 7));
      if (scriptEl.parentNode) {
        scriptEl.parentNode.insertBefore(container, scriptEl);
      } else if (document.body) {
        document.body.appendChild(container);
      }
    }

    var rootTarget;
    var hostWrapper = document.createElement('div');
    hostWrapper.className = 'tg-cd-host';
    container.innerHTML = '';
    container.appendChild(hostWrapper);

    if (typeof hostWrapper.attachShadow === 'function') {
      rootTarget = hostWrapper.attachShadow({ mode: 'open' });
    } else {
      rootTarget = hostWrapper;
    }

    var styleEl = document.createElement('style');
    styleEl.textContent = buildStyles();
    rootTarget.appendChild(styleEl);

    var mountNode = document.createElement('div');
    mountNode.className = 'tg-cd-host';
    rootTarget.appendChild(mountNode);

    var state = {
      data: null,
      clockOffsetMs: 0,
      timerId: null,
      pollId: null,
      lastSignature: '',
      unitRefs: null
    };

    function renderLoading() {
      mountNode.innerHTML = '';
      var box = document.createElement('div');
      box.className = 'tg-cd-state';
      box.textContent = 'Loading event countdown...';
      mountNode.appendChild(box);
    }

    function renderUnavailable(msg) {
      mountNode.innerHTML = '';
      var box = document.createElement('div');
      box.className = 'tg-cd-state';
      box.textContent = msg || 'Countdown event is currently unavailable.';
      mountNode.appendChild(box);
    }

    function updateTickOnly() {
      if (!state.data) return;
      var targetMs = Date.parse(state.data.targetDate);
      if (!isFinite(targetMs)) return;
      var nowServerMs = Date.now() + state.clockOffsetMs;
      var diff = Math.max(0, targetMs - nowServerMs);

      if (diff <= 0) {
        if (state.unitRefs && !state.unitRefs.completedRendered) {
          renderFullWidget();
        }
        return;
      }

      var totalSeconds = Math.floor(diff / 1000);
      var days = Math.floor(totalSeconds / 86400);
      var hours = Math.floor((totalSeconds % 86400) / 3600);
      var minutes = Math.floor((totalSeconds % 3600) / 60);
      var seconds = totalSeconds % 60;

      if (!state.unitRefs || state.unitRefs.completedRendered) {
        renderFullWidget();
        return;
      }

      var map = {
        days: String(days),
        hours: String(hours).padStart(2, '0'),
        minutes: String(minutes).padStart(2, '0'),
        seconds: String(seconds).padStart(2, '0')
      };

      ['days', 'hours', 'minutes', 'seconds'].forEach(function (k) {
        var el = state.unitRefs[k];
        if (!el) return;
        if (el.textContent !== map[k]) {
          el.textContent = map[k];
          el.classList.remove('tg-cd-tick');
          void el.offsetWidth;
          el.classList.add('tg-cd-tick');
        }
      });
    }

    function renderFullWidget() {
      var data = state.data;
      if (!data) return;

      var prefersLight = false;
      try {
        prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      } catch (_) {}

      var resolvedTheme = themeOverride === 'dark' || themeOverride === 'light'
        ? themeOverride
        : (data.themeMode === 'auto' ? (prefersLight ? 'light' : 'dark') : (data.themeMode || 'dark'));
      var isLight = resolvedTheme === 'light';

      var card = document.createElement('section');
      card.className = 'tg-cd-card' + (isLight ? ' tg-cd-light' : '');
      card.setAttribute('aria-label', data.title || 'Countdown timer');
      card.style.backgroundImage = buildGradientCss(data, isLight);
      card.style.color = isLight
        ? sanitizeColor(data.textColor === '#ffffff' ? '#0f172a' : data.textColor, '#0f172a')
        : sanitizeColor(data.textColor === '#0f172a' ? '#ffffff' : data.textColor, '#ffffff');

      var safeBgImg = resolveSafeUrl(data.backgroundImageUrl, apiBase, true);
      if (safeBgImg) {
        var img = document.createElement('img');
        img.className = 'tg-cd-bg-img';
        img.src = safeBgImg;
        img.alt = '';
        img.loading = 'lazy';
        card.appendChild(img);

        var scrim = document.createElement('div');
        scrim.className = 'tg-cd-scrim';
        card.appendChild(scrim);
      }

      var inner = document.createElement('div');
      inner.className = 'tg-cd-inner';

      var head = document.createElement('div');
      head.className = 'tg-cd-head';

      var formattedDate = formatEventDate(data.targetDate, data.timezone);
      if (formattedDate) {
        var meta = document.createElement('div');
        meta.className = 'tg-cd-meta';
        var dateSpan = document.createElement('span');
        dateSpan.textContent = formattedDate;
        meta.appendChild(dateSpan);
        head.appendChild(meta);
      }

      var titleEl = document.createElement('h2');
      titleEl.className = 'tg-cd-title';
      titleEl.textContent = data.title || 'Upcoming Event';
      head.appendChild(titleEl);

      if (data.description) {
        var descEl = document.createElement('p');
        descEl.className = 'tg-cd-desc';
        descEl.textContent = data.description;
        head.appendChild(descEl);
      }

      inner.appendChild(head);

      var targetMs = Date.parse(data.targetDate);
      var nowServerMs = Date.now() + state.clockOffsetMs;
      var diff = isFinite(targetMs) ? Math.max(0, targetMs - nowServerMs) : 0;

      if (diff <= 0) {
        var completeEl = document.createElement('div');
        completeEl.className = 'tg-cd-complete';
        completeEl.textContent = data.completionMessage || 'The event has begun!';
        inner.appendChild(completeEl);
        state.unitRefs = { completedRendered: true };
      } else {
        var totalSeconds = Math.floor(diff / 1000);
        var d = Math.floor(totalSeconds / 86400);
        var h = Math.floor((totalSeconds % 86400) / 3600);
        var m = Math.floor((totalSeconds % 3600) / 60);
        var s = totalSeconds % 60;

        var grid = document.createElement('div');
        grid.className = 'tg-cd-grid';
        var refs = { completedRendered: false };
        var units = [
          { key: 'days', label: 'Days', val: String(d) },
          { key: 'hours', label: 'Hours', val: String(h).padStart(2, '0') },
          { key: 'minutes', label: 'Minutes', val: String(m).padStart(2, '0') },
          { key: 'seconds', label: 'Seconds', val: String(s).padStart(2, '0') }
        ];

        units.forEach(function (u) {
          var box = document.createElement('div');
          box.className = 'tg-cd-unit';
          var num = document.createElement('div');
          num.className = 'tg-cd-num';
          num.textContent = u.val;
          var lbl = document.createElement('div');
          lbl.className = 'tg-cd-label';
          lbl.textContent = u.label;
          box.appendChild(num);
          box.appendChild(lbl);
          grid.appendChild(box);
          refs[u.key] = num;
        });

        inner.appendChild(grid);
        state.unitRefs = refs;
      }

      var safeCtaUrl = resolveSafeUrl(data.ctaUrl, apiBase, false);
      var showBranding = data.showBranding !== false;
      if ((data.ctaLabel && safeCtaUrl) || showBranding) {
        var foot = document.createElement('div');
        foot.className = 'tg-cd-foot' + ((!(data.ctaLabel && safeCtaUrl) || !showBranding) ? ' tg-cd-foot-center' : '');

        if (data.ctaLabel && safeCtaUrl) {
          var ctaLink = document.createElement('a');
          ctaLink.className = 'tg-cd-cta';
          ctaLink.href = safeCtaUrl;
          ctaLink.target = '_blank';
          ctaLink.rel = 'noopener noreferrer';
          ctaLink.textContent = data.ctaLabel;
          foot.appendChild(ctaLink);
        }

        if (showBranding) {
          var safeBrandUrl = resolveSafeUrl(data.brandingUrl, apiBase, false) || DEFAULT_API_BASE;
          var brandLink = document.createElement('a');
          brandLink.className = 'tg-cd-brand';
          brandLink.href = safeBrandUrl;
          brandLink.target = '_blank';
          brandLink.rel = 'noopener noreferrer';
          brandLink.textContent = data.brandingText || 'Powered by TonyGists';
          foot.appendChild(brandLink);
        }

        inner.appendChild(foot);
      }

      card.appendChild(inner);
      mountNode.innerHTML = '';
      mountNode.appendChild(card);
    }

    function fetchConfig(isInitial) {
      if (isInitial && !state.data) renderLoading();
      var endpoint =
        apiBase.replace(/\\/+$/, '') +
        '/api/countdowns/public?eventId=' +
        encodeURIComponent(eventId || 'default') +
        '&origin=' +
        encodeURIComponent(window.location.origin || '') +
        '&_t=' +
        Math.floor(Date.now() / 15000);

      fetch(endpoint, { method: 'GET', mode: 'cors', credentials: 'omit' })
        .then(function (res) {
          return res.json().catch(function () { return null; }).then(function (json) {
            return { ok: res.ok, status: res.status, json: json };
          });
        })
        .then(function (result) {
          if (!result.ok || !result.json || !result.json.success || !result.json.countdown) {
            if (!state.data) {
              var errMsg = (result.json && result.json.error) || 'No active countdown available right now.';
              renderUnavailable(errMsg);
            } else if (result.status === 404 || result.status === 403) {
              state.data = null;
              renderUnavailable((result.json && result.json.error) || 'Countdown is no longer active.');
            }
            return;
          }

          var payload = result.json.countdown;
          if (payload.serverTime) {
            var serverMs = Date.parse(payload.serverTime);
            if (isFinite(serverMs)) {
              state.clockOffsetMs = serverMs - Date.now();
            }
          }

          var signature = JSON.stringify([
            payload.id,
            payload.title,
            payload.description,
            payload.targetDate,
            payload.completionMessage,
            payload.themeMode,
            payload.gradientPreset,
            payload.backgroundColor,
            payload.secondaryBackgroundColor,
            payload.accentColor,
            payload.textColor,
            payload.backgroundImageUrl,
            payload.showBranding,
            payload.brandingText,
            payload.brandingUrl,
            payload.ctaLabel,
            payload.ctaUrl,
            payload.updatedAt
          ]);

          state.data = payload;
          if (signature !== state.lastSignature) {
            state.lastSignature = signature;
            renderFullWidget();
          } else {
            updateTickOnly();
          }
        })
        .catch(function () {
          if (!state.data) {
            renderUnavailable('Unable to connect to countdown service.');
          }
        });
    }

    fetchConfig(true);
    state.timerId = window.setInterval(updateTickOnly, 1000);
    state.pollId = window.setInterval(function () {
      if (document.visibilityState !== 'hidden') {
        fetchConfig(false);
      }
    }, REFRESH_INTERVAL_MS);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        fetchConfig(false);
      }
    });
  }

  function bootstrap() {
    var scripts = findWidgetScripts();
    for (var i = 0; i < scripts.length; i++) {
      mountWidget(scripts[i]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
`;
}
