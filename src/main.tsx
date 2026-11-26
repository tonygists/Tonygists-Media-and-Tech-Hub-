import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Suppress unhandled Google AdSense TagError or cross-origin Script error exceptions in development or sandbox
if (typeof window !== 'undefined') {
  // 1. Anti-Auto-Scroll Shield: Prevent scripts, timers, ad embeds, or scroll restoration from forcing unwanted page movement
  (function() {
    try {
      if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
      }
    } catch {}

    let lastUserGestureTime = 0;
    const markUserGesture = () => {
      lastUserGestureTime = Date.now();
    };

    ['pointerdown', 'mousedown', 'touchstart', 'touchmove', 'wheel', 'keydown'].forEach(evt => {
      window.addEventListener(evt, markUserGesture, { passive: true, capture: true });
    });

    const isUserInitiated = () => (Date.now() - lastUserGestureTime) < 1500;

    const nativeScrollTo = window.scrollTo.bind(window);
    const nativeScrollBy = window.scrollBy.bind(window);
    const nativeScrollIntoView = Element.prototype.scrollIntoView;

    window.scrollTo = function(...args: any[]) {
      try {
        let top = 0;
        if (typeof args[0] === 'object' && args[0] !== null) {
          top = args[0].top ?? 0;
        } else if (args.length >= 2) {
          top = args[1] ?? 0;
        }
        // Always allow returning to top (top === 0)
        if (top === 0) {
          return nativeScrollTo.apply(window, args as any);
        }
        // Allow programmatic scroll down ONLY if recently initiated by legitimate user gesture
        if (isUserInitiated()) {
          return nativeScrollTo.apply(window, args as any);
        }
        // Block background/timer/script-forced scroll
      } catch {
        return nativeScrollTo.apply(window, args as any);
      }
    };

    window.scroll = window.scrollTo;

    window.scrollBy = function(...args: any[]) {
      try {
        if (isUserInitiated()) {
          return nativeScrollBy.apply(window, args as any);
        }
      } catch {
        return nativeScrollBy.apply(window, args as any);
      }
    };

    Element.prototype.scrollIntoView = function(...args: any[]) {
      try {
        // If called within legitimate user gesture (e.g. click table of contents), allow
        if (isUserInitiated()) {
          return nativeScrollIntoView.apply(this, args);
        }
        // Block automatic unprovoked scrollIntoView from background widgets
      } catch {
        return nativeScrollIntoView.apply(this, args);
      }
    };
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

