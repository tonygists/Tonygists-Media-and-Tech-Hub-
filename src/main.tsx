import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Suppress unhandled Google AdSense TagError or cross-origin Script error exceptions in development or sandbox
if (typeof window !== 'undefined') {
  // 1. Anti-Auto-Scroll Shield: Prevent scripts, timers, ad embeds, focus calls, or scroll restoration from forcing unwanted page movement
  (function() {
    if ((window as any).__tgAntiAutoScrollInstalled) return;
    (window as any).__tgAntiAutoScrollInstalled = true;

    try {
      if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
      }
    } catch {}

    let lastUserGestureTime = 0;
    const markUserGesture = (e: Event) => {
      if (e && e.isTrusted) {
        lastUserGestureTime = Date.now();
      }
    };

    ['pointerdown', 'mousedown', 'click', 'touchstart', 'keydown'].forEach(evt => {
      window.addEventListener(evt, markUserGesture, { passive: true, capture: true });
    });

    const isUserInitiated = () => (Date.now() - lastUserGestureTime) < 600;
    (window as any).__tgIsUserInitiated = isUserInitiated;

    const nativeScrollTo = window.scrollTo.bind(window);
    const nativeScrollBy = window.scrollBy.bind(window);
    const nativeScrollIntoView = Element.prototype.scrollIntoView;
    const nativeElemScrollTo = (Element.prototype as any).scrollTo;
    const nativeElemScrollBy = (Element.prototype as any).scrollBy;
    const nativeElemScroll = (Element.prototype as any).scroll;
    const nativeHtmlFocus = HTMLElement.prototype.focus;
    const nativeSvgFocus = typeof SVGElement !== 'undefined' ? SVGElement.prototype.focus : null;

    window.scrollTo = function(...args: any[]) {
      try {
        if (isUserInitiated()) {
          return nativeScrollTo.apply(window, args as any);
        }
        // Only allow initial top=0 normalization if page hasn't moved
        let top: number | undefined;
        if (typeof args[0] === 'object' && args[0] !== null) {
          top = args[0].top;
        } else if (args.length >= 2) {
          top = args[1];
        }
        if (top === 0 && window.scrollY === 0) {
          return nativeScrollTo.apply(window, args as any);
        }
      } catch {
        // Ignore blocked scroll
      }
    };

    window.scroll = window.scrollTo;

    window.scrollBy = function(...args: any[]) {
      try {
        if (isUserInitiated()) {
          return nativeScrollBy.apply(window, args as any);
        }
      } catch {}
    };

    Element.prototype.scrollIntoView = function(...args: any[]) {
      try {
        if (isUserInitiated()) {
          return nativeScrollIntoView.apply(this, args);
        }
      } catch {}
    };

    const isRootScroller = (el: any) =>
      el === document.documentElement || el === document.body;

    if (typeof nativeElemScrollTo === 'function') {
      (Element.prototype as any).scrollTo = function(...args: any[]) {
        if (isRootScroller(this) && !isUserInitiated()) return;
        return nativeElemScrollTo.apply(this, args);
      };
    }

    if (typeof nativeElemScrollBy === 'function') {
      (Element.prototype as any).scrollBy = function(...args: any[]) {
        if (isRootScroller(this) && !isUserInitiated()) return;
        return nativeElemScrollBy.apply(this, args);
      };
    }

    if (typeof nativeElemScroll === 'function') {
      (Element.prototype as any).scroll = function(...args: any[]) {
        if (isRootScroller(this) && !isUserInitiated()) return;
        return nativeElemScroll.apply(this, args);
      };
    }

    // Prevent unprovoked .focus() calls from third-party scripts/embeds from scrolling the viewport
    HTMLElement.prototype.focus = function(options?: FocusOptions) {
      try {
        if (!isUserInitiated()) {
          return nativeHtmlFocus.call(this, { ...(options || {}), preventScroll: true });
        }
        return nativeHtmlFocus.call(this, options);
      } catch {
        try {
          return nativeHtmlFocus.call(this, { preventScroll: true });
        } catch {}
      }
    };

    if (nativeSvgFocus) {
      SVGElement.prototype.focus = function(options?: FocusOptions) {
        try {
          if (!isUserInitiated()) {
            return nativeSvgFocus.call(this, { ...(options || {}), preventScroll: true });
          }
          return nativeSvgFocus.call(this, options);
        } catch {
          try {
            return nativeSvgFocus.call(this, { preventScroll: true });
          } catch {}
        }
      };
    }

    // Guard direct root scrollTop / scrollLeft assignments when not triggered by user
    try {
      const elemScrollTopDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
      if (elemScrollTopDesc && elemScrollTopDesc.set && elemScrollTopDesc.get && elemScrollTopDesc.configurable) {
        Object.defineProperty(Element.prototype, 'scrollTop', {
          configurable: true,
          enumerable: elemScrollTopDesc.enumerable,
          get() {
            return elemScrollTopDesc.get!.call(this);
          },
          set(val: number) {
            if (isRootScroller(this) && !isUserInitiated()) {
              return;
            }
            elemScrollTopDesc.set!.call(this, val);
          }
        });
      }
    } catch {}
  })();

  // 2. Wrap window.adsbygoogle.push to catch internal AdSense exceptions
  (function() {
    let originalAdsbygoogle = (window as any).adsbygoogle || [];
    
    function wrapPush(obj: any) {
      if (obj && typeof obj.push === 'function' && !obj.push.__wrapped) {
        const originalPush = obj.push;
        obj.push = function(...args: any[]) {
          try {
            return originalPush.apply(this, args);
          } catch (e) {
            console.warn('Caught and suppressed adsbygoogle push error:', e);
          }
        };
        obj.push.__wrapped = true;
      }
    }

    wrapPush(originalAdsbygoogle);

    Object.defineProperty(window, 'adsbygoogle', {
      get() {
        return originalAdsbygoogle;
      },
      set(val) {
        originalAdsbygoogle = val;
        wrapPush(originalAdsbygoogle);
      },
      configurable: true
    });
  })();

  const isIgnorableScriptError = (msg?: string | null) => {
    if (!msg) return false;
    const lower = msg.toLowerCase();
    return (
      lower.includes('adsbygoogle') ||
      lower.includes('tagerror') ||
      lower.includes('script error') ||
      lower.includes('websocket closed without opened') ||
      msg === 'Script error.'
    );
  };

  window.addEventListener('error', (event) => {
    if (isIgnorableScriptError(event?.message)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  const prevOnError = window.onerror;
  window.onerror = function(message, source, lineno, colno, error) {
    if (typeof message === 'string' && isIgnorableScriptError(message)) {
      return true; // suppresses "Script error." browser overlay/console noise
    }
    if (prevOnError) {
      return prevOnError.call(window, message, source, lineno, colno, error);
    }
    return false;
  };

  window.addEventListener('unhandledrejection', (event) => {
    const reasonMsg = event?.reason?.message || (typeof event?.reason === 'string' ? event.reason : '');
    if (isIgnorableScriptError(reasonMsg)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

if (typeof window !== 'undefined') {
  (window as any).__REACT_HYDRATED__ = true;
}

