import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Image as ImageIcon, Mail, Phone, X } from 'lucide-react';
import type { PublicWebsitePopupPayload } from '../types';
import { resolvePopupCtaHref } from '../lib/popupHelpers';
import {
  POPUP_BROADCAST_CHANNEL,
  POPUP_UPDATED_EVENT,
  POPUP_UPDATED_STORAGE_KEY,
  fetchPublicActivePopup,
} from '../lib/popupDb';

interface PublicWebsitePopupProps {
  disabled?: boolean;
}

const SESSION_KEY_PREFIX = 'tg_website_popup_session_';
const VISITOR_KEY_PREFIX = 'tg_website_popup_visitor_';

function getMonogram(title: string): string {
  const parts = String(title || 'Brand')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(title || 'TG').trim().slice(0, 2).toUpperCase() || 'TG';
}

function renderInlineBoldText(text: string): React.ReactNode {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isDismissedByFrequency(
  popup: PublicWebsitePopupPayload,
  dismissedThisMountRef: React.MutableRefObject<Set<string>>
): boolean {
  if (typeof window === 'undefined') return false;
  if (popup.display_frequency === 'once_per_visitor') {
    try {
      return window.localStorage.getItem(`${VISITOR_KEY_PREFIX}${popup.id}`) === '1';
    } catch {
      return false;
    }
  }
  if (popup.display_frequency === 'once_per_session') {
    try {
      return window.sessionStorage.getItem(`${SESSION_KEY_PREFIX}${popup.id}`) === '1';
    } catch {
      return false;
    }
  }
  // 'every_visit': suppress only after visitor closes during this same page view
  return dismissedThisMountRef.current.has(popup.id);
}

function recordDismissalForFrequency(
  popup: PublicWebsitePopupPayload,
  dismissedThisMountRef: React.MutableRefObject<Set<string>>
): void {
  dismissedThisMountRef.current.add(popup.id);
  if (typeof window === 'undefined') return;
  try {
    if (popup.display_frequency === 'once_per_visitor') {
      window.localStorage.setItem(`${VISITOR_KEY_PREFIX}${popup.id}`, '1');
    } else if (popup.display_frequency === 'once_per_session') {
      window.sessionStorage.setItem(`${SESSION_KEY_PREFIX}${popup.id}`, '1');
    }
  } catch {}
}

export const PublicWebsitePopup: React.FC<PublicWebsitePopupProps> = ({ disabled = false }) => {
  const [activePopup, setActivePopup] = useState<PublicWebsitePopupPayload | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isAnimatingIn, setIsAnimatingIn] = useState(false);
  const [bannerError, setBannerError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const dismissedThisMountRef = useRef<Set<string>>(new Set());
  const delayTimerRef = useRef<number | null>(null);
  const currentPopupIdRef = useRef<string | null>(null);

  const clearPendingTimer = () => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
  };

  const hideImmediately = useCallback(() => {
    clearPendingTimer();
    setIsAnimatingIn(false);
    window.setTimeout(() => {
      setIsVisible(false);
    }, 200);
  }, []);

  const syncFromDatabase = useCallback(async () => {
    if (disabled) {
      setActivePopup(null);
      hideImmediately();
      return;
    }
    try {
      const { popup } = await fetchPublicActivePopup();
      if (!popup) {
        currentPopupIdRef.current = null;
        setActivePopup(null);
        hideImmediately();
        return;
      }

      const idChanged = currentPopupIdRef.current !== popup.id;
      currentPopupIdRef.current = popup.id;
      setBannerError(false);
      setLogoError(false);
      setActivePopup(popup);

      if (isDismissedByFrequency(popup, dismissedThisMountRef)) {
        hideImmediately();
        return;
      }

      if (isVisible && !idChanged) {
        return;
      }

      clearPendingTimer();
      const delayMs = Math.max(0, (Number(popup.display_delay) || 0) * 1000);
      if (delayMs === 0) {
        setIsVisible(true);
      } else {
        delayTimerRef.current = window.setTimeout(() => {
          setIsVisible(true);
        }, delayMs);
      }
    } catch {
      // Keep current state silently if background network poll experiences transient error
    }
  }, [disabled, hideImmediately, isVisible]);

  // Initial load + Real-Time Cross-Tab & Background Synchronization Polling
  useEffect(() => {
    syncFromDatabase();

    let lastFocusSyncAt = Date.now();
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        lastFocusSyncAt = Date.now();
        syncFromDatabase();
      }
    }, 300000);

    const onCustomSync = () => {
      lastFocusSyncAt = Date.now();
      syncFromDatabase();
    };
    const onStorageSync = (e: StorageEvent) => {
      if (e.key === POPUP_UPDATED_STORAGE_KEY) {
        lastFocusSyncAt = Date.now();
        syncFromDatabase();
      }
    };
    const onFocusOrVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFocusSyncAt >= 60000) {
        lastFocusSyncAt = Date.now();
        syncFromDatabase();
      }
    };

    window.addEventListener(POPUP_UPDATED_EVENT, onCustomSync);
    window.addEventListener('storage', onStorageSync);
    window.addEventListener('focus', onFocusOrVisibility);
    document.addEventListener('visibilitychange', onFocusOrVisibility);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window.BroadcastChannel !== 'undefined') {
        bc = new window.BroadcastChannel(POPUP_BROADCAST_CHANNEL);
        bc.onmessage = () => syncFromDatabase();
      }
    } catch {}

    return () => {
      clearPendingTimer();
      window.clearInterval(pollInterval);
      window.removeEventListener(POPUP_UPDATED_EVENT, onCustomSync);
      window.removeEventListener('storage', onStorageSync);
      window.removeEventListener('focus', onFocusOrVisibility);
      document.removeEventListener('visibilitychange', onFocusOrVisibility);
      if (bc) bc.close();
    };
  }, [syncFromDatabase]);

  const handleClose = useCallback(() => {
    if (activePopup) {
      recordDismissalForFrequency(activePopup, dismissedThisMountRef);
    }
    hideImmediately();
  }, [activePopup, hideImmediately]);

  // Smooth fade-in + background scroll lock + Escape key dismissal while modal is open
  useEffect(() => {
    if (!isVisible) return;
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const frame = window.requestAnimationFrame(() => {
      setIsAnimatingIn(true);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [isVisible, handleClose]);

  const resolvedCta = useMemo(() => {
    if (!activePopup) return { href: '#', isExternalWeb: false };
    return resolvePopupCtaHref(activePopup);
  }, [activePopup]);

  if (disabled || !activePopup || !isVisible) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activePopup.headline || activePopup.title}
      onClick={(e) => {
        if (activePopup.close_on_overlay_click && e.target === e.currentTarget) {
          handleClose();
        }
      }}
      className={`fixed inset-0 z-[2147483000] flex items-center justify-center p-3 sm:p-4 transition-opacity duration-200 backdrop-blur-sm ${
        isAnimatingIn ? 'opacity-100 bg-slate-950/75' : 'opacity-0 bg-slate-950/0'
      }`}
    >
      <div
        className={`relative w-full flex flex-col overflow-hidden transition-all duration-200 ${
          isAnimatingIn ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.97]'
        }`}
        style={{
          maxWidth: `${activePopup.popup_width || 540}px`,
          height: activePopup.popup_height && activePopup.popup_height !== 'auto' ? activePopup.popup_height : 'auto',
          maxHeight: 'calc(100dvh - 24px)',
          borderRadius: `${activePopup.border_radius ?? 18}px`,
          backgroundColor: activePopup.background_color || '#FFFFFF',
          color: activePopup.text_color || '#0F172A',
          fontFamily: `"${activePopup.font_family || 'Manrope'}", "Plus Jakarta Sans", system-ui, sans-serif`,
          boxShadow: '0 28px 70px -12px rgba(2, 6, 23, 0.52), 0 0 0 1px rgba(15, 23, 42, 0.08)',
        }}
      >
        {/* Header with Business Logo, Popup Name & Close (X) Button */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-slate-400/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {activePopup.logo && !logoError ? (
              <img
                src={activePopup.logo}
                alt={`${activePopup.title} logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-8 h-8 rounded-lg object-cover shrink-0 bg-slate-900/10"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-xs font-bold tracking-wide shrink-0"
                style={{
                  backgroundColor: activePopup.button_color || '#B91C1C',
                  color: activePopup.button_text_color || '#FFFFFF',
                }}
              >
                {getMonogram(activePopup.title)}
              </span>
            )}
            <span className="text-sm font-bold tracking-tight truncate">
              {activePopup.title}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close promotional popup"
            className="w-8 h-8 rounded-full bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shrink-0 shadow-sm transition-transform hover:scale-105 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Full Uncropped Promotional Banner Image */}
        {activePopup.banner_image && (
          <div className="w-full shrink-0 bg-slate-950 flex items-center justify-center overflow-hidden">
            {!bannerError ? (
              <img
                src={activePopup.banner_image}
                alt={activePopup.headline}
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="w-full h-auto max-h-[36vh] sm:max-h-[42vh] object-contain object-center block"
              />
            ) : (
              <div className="w-full h-36 flex flex-col items-center justify-center gap-2 p-4 text-white/80 text-center">
                <ImageIcon className="w-8 h-8 text-amber-300" />
                <span className="text-xs font-medium">{activePopup.title}</span>
              </div>
            )}
          </div>
        )}

        {/* Headline & Supporting Text (scrolls only on ultra-short viewports) */}
        <div className="px-4 pt-3.5 pb-2 sm:px-6 sm:pt-4 sm:pb-2.5 flex flex-col items-center text-center gap-2 min-h-0 overflow-y-auto flex-1">
          <h2
            className="font-extrabold tracking-tight leading-tight text-balance"
            style={{ fontSize: 'clamp(18px, 2.2vw, 22px)' }}
          >
            {activePopup.headline}
          </h2>

          {activePopup.description && (
            <p className="text-[13px] sm:text-sm leading-relaxed max-w-[50ch] opacity-90">
              {renderInlineBoldText(activePopup.description)}
            </p>
          )}
        </div>

        {/* Always-Visible CTA Button & Dismiss Link */}
        <div className="px-4 pt-2 pb-3.5 sm:px-6 sm:pt-2 sm:pb-4 flex flex-col items-center gap-1.5 shrink-0">
          <a
            href={resolvedCta.href}
            target={resolvedCta.isExternalWeb && activePopup.open_in_new_tab ? '_blank' : undefined}
            rel={resolvedCta.isExternalWeb && activePopup.open_in_new_tab ? 'noopener noreferrer' : undefined}
            onClick={handleClose}
            className="w-full max-w-[340px] min-h-[42px] px-5 py-2.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md transition-transform hover:-translate-y-0.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            style={{
              backgroundColor: activePopup.button_color || '#B91C1C',
              color: activePopup.button_text_color || '#FFFFFF',
            }}
          >
            {activePopup.button_action_type === 'EMAIL' && <Mail className="w-4 h-4 shrink-0" />}
            {activePopup.button_action_type === 'PHONE' && <Phone className="w-4 h-4 shrink-0" />}
            {activePopup.button_action_type === 'WEBSITE' && <ExternalLink className="w-4 h-4 shrink-0" />}
            <span className="truncate">{activePopup.button_text || 'Learn More'}</span>
          </a>

          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-medium opacity-70 hover:opacity-100 underline underline-offset-4 py-0.5 cursor-pointer"
          >
            No thanks, continue to website
          </button>
        </div>
      </div>
    </div>
  );
};

export default PublicWebsitePopup;
