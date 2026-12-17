import React, { useState, useEffect, useRef } from 'react';
import { Globe, X } from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { 
  initVisitorHeartbeat, 
  subscribeToVisitorSessions, 
  calculateVisitorMetrics 
} from '../lib/visitorTracking';
import {
  READER_ACTIVITY_DISMISSED_KEY,
  getReaderActivityVisibilityState,
  saveReaderActivityDismissal,
  clearReaderActivityDismissal
} from '../lib/readerActivityStorage';
import { VisitorSession } from '../types';

const VisitorMonitoringModal = React.lazy(() => 
  import('./admin/VisitorMonitoringModal').then(m => ({ default: m.VisitorMonitoringModal }))
);

interface GlobalReaderActivityWidgetProps {
  setTab?: (tab: string) => void;
  onOpenChat?: () => void;
  user?: FirebaseUser | null;
  isAdmin?: boolean;
  onAdminLogin?: () => void;
}

/**
 * GlobalReaderActivityWidget
 * Displays live global reader activity metrics, glowing pulses, smooth count-up
 * number updates, and country rotations cleanly alongside the support chat launcher.
 * Clicking X minimizes the bar to a compact floating globe button and automatically
 * restores the full bar after 24 hours (or immediately when clicking the globe icon).
 */
export const GlobalReaderActivityWidget: React.FC<GlobalReaderActivityWidgetProps> = ({ 
  user = null,
  isAdmin = false,
  onAdminLogin
}) => {
  // 1. Visibility & Modal State (hydrated safely across browsers)
  const [isVisible, setIsVisible] = useState<boolean>(() => !getReaderActivityVisibilityState().isDismissed);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  
  // 2. Metric States
  const [targetCount, setTargetCount] = useState<number>(321);
  const [displayedCount, setDisplayedCount] = useState<number>(321);
  const [activeCountries, setActiveCountries] = useState<string[]>(['Australia', 'Nigeria', 'Japan']);
  const [isTextAnimating, setIsTextAnimating] = useState<boolean>(false);
  const [hasPulse, setHasPulse] = useState<boolean>(false);

  const prevCountRef = useRef<number>(321);
  const animFrameRef = useRef<number | null>(null);
  const autoRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Helper to schedule automatic restoration when the 24-hour window expires
  const syncVisibilityFromStorage = () => {
    if (autoRestoreTimerRef.current) {
      clearTimeout(autoRestoreTimerRef.current);
      autoRestoreTimerRef.current = null;
    }

    const state = getReaderActivityVisibilityState();
    setIsVisible(!state.isDismissed);

    if (state.isDismissed && state.remainingMs > 0) {
      const safeDelay = Math.min(state.remainingMs, 2_147_483_647);
      autoRestoreTimerRef.current = setTimeout(() => {
        clearReaderActivityDismissal();
        setIsVisible(true);
      }, safeDelay);
    }
  };

  // 3. Initialize Visitor Session Heartbeat during idle time to avoid blocking First Paint
  useEffect(() => {
    let cleanupHeartbeat: (() => void) | null = null;
    let timer: any = null;

    const startHeartbeat = () => {
      cleanupHeartbeat = initVisitorHeartbeat();
    };

    if (typeof window !== 'undefined') {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(startHeartbeat, { timeout: 3000 });
      } else {
        timer = setTimeout(startHeartbeat, 1500);
      }
    }

    return () => {
      if (timer) clearTimeout(timer);
      if (cleanupHeartbeat) cleanupHeartbeat();
    };
  }, []);

  // 4. Real-time Subscription to Visitor Sessions (deferred until after first paint)
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let timer: any = null;

    const startSubscription = () => {
      unsubscribe = subscribeToVisitorSessions(
        (sessions: VisitorSession[]) => {
          if (sessions && sessions.length > 0) {
            const metrics = calculateVisitorMetrics(sessions);
            const realOnline = metrics.visitorsOnlineNow;
            
            if (realOnline > 0) {
              setTargetCount(realOnline);
              setHasPulse(true);
              setTimeout(() => setHasPulse(false), 900);
            }

            if (metrics.countriesVisiting && metrics.countriesVisiting.length > 0) {
              const topCountryNames = metrics.countriesVisiting
                .slice(0, 5)
                .map(c => c.country);
              if (topCountryNames.length > 0) {
                setIsTextAnimating(true);
                setTimeout(() => {
                  setActiveCountries(topCountryNames.slice(0, 3));
                  setIsTextAnimating(false);
                }, 250);
              }
            }
          }
        },
        () => {}
      );
    };

    if (typeof window !== 'undefined') {
      timer = setTimeout(startSubscription, 1000);
    }

    return () => {
      if (timer) clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // A. Check cross-browser storage persistence on mount & sync across tabs
  useEffect(() => {
    syncVisibilityFromStorage();

    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key || e.key === READER_ACTIVITY_DISMISSED_KEY) {
        syncVisibilityFromStorage();
      }
    };

    const handleVisibilityCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncVisibilityFromStorage();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageChange);
      document.addEventListener('visibilitychange', handleVisibilityCheck);
    }

    return () => {
      if (autoRestoreTimerRef.current) {
        clearTimeout(autoRestoreTimerRef.current);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageChange);
        document.removeEventListener('visibilitychange', handleVisibilityCheck);
      }
    };
  }, []);

  // C. Smooth Count-Up & Count-Down Animation with Easing
  useEffect(() => {
    const startCount = prevCountRef.current;
    const endCount = targetCount;
    if (startCount === endCount) return;

    const duration = 650; // ms
    const startTime = performance.now();

    const animateStep = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Smooth easeOutCubic curve for organic acceleration/deceleration
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const currentVal = Math.round(startCount + (endCount - startCount) * easeProgress);
      
      setDisplayedCount(currentVal);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animateStep);
      } else {
        setDisplayedCount(endCount);
        prevCountRef.current = endCount;
      }
    };

    animFrameRef.current = requestAnimationFrame(animateStep);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [targetCount]);

  // D. Minimize / Dismiss Bar Handler (stores timestamp, shows restore icon)
  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    const state = saveReaderActivityDismissal(Date.now());
    setIsVisible(false);

    if (autoRestoreTimerRef.current) {
      clearTimeout(autoRestoreTimerRef.current);
    }
    if (state.remainingMs > 0) {
      const safeDelay = Math.min(state.remainingMs, 2_147_483_647);
      autoRestoreTimerRef.current = setTimeout(() => {
        clearReaderActivityDismissal();
        setIsVisible(true);
      }, safeDelay);
    }
  };

  // E. Immediate Restore Handler (from floating globe button)
  const handleRestore = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearReaderActivityDismissal();
    if (autoRestoreTimerRef.current) {
      clearTimeout(autoRestoreTimerRef.current);
      autoRestoreTimerRef.current = null;
    }
    setIsVisible(true);
  };

  // F. Open Visitor Monitoring Dashboard
  const handleCardClick = () => {
    setIsModalOpen(true);
  };

  return (
    <>
      {/* Anchored cleanly to the left of LiveChatWidget (right-4/right-6) with zero overlap */}
      <div
        data-visitor-monitor="true"
        className="fixed bottom-4 right-[4.5rem] sm:bottom-6 sm:right-[5.5rem] z-30 pointer-events-auto select-none max-w-[calc(100vw-5.5rem)] sm:max-w-md transition-all duration-300 ease-out"
      >
        {isVisible ? (
          <div className="relative flex items-center group transition-all duration-300 ease-out animate-fadeIn">
            {/* Glow backdrop pulse effect */}
            <div className="absolute -inset-1 rounded-[26px] bg-gradient-to-r from-sky-500/30 via-emerald-500/20 to-blue-600/30 blur-md opacity-75 group-hover:opacity-100 transition duration-500 animate-pulse pointer-events-none" />

            {/* Main Dark Glassmorphism Card (Clickable) */}
            <div 
              onClick={handleCardClick}
              className="relative flex items-center justify-between gap-2.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-[22px] sm:rounded-[24px] bg-[#0F172A]/95 backdrop-blur-md border border-slate-700/80 hover:border-sky-500/70 shadow-2xl shadow-slate-950/80 text-white w-full transition-all duration-300 transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              role="button"
              tabIndex={0}
              title="Click to open Live Visitor Monitoring Dashboard"
              aria-label="Open global reader visitor monitoring dashboard"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleCardClick();
                }
              }}
            >
              {/* Content Column */}
              <div className="space-y-1 text-left pr-7 sm:pr-8 min-w-0">
                {/* Header Row: Globe icon, Title & Live Status Dot */}
                <div className="flex items-center space-x-1.5 sm:space-x-2">
                  <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0 animate-spin-slow" />
                  
                  <span className="font-mono font-bold text-[10px] sm:text-xs text-sky-400 uppercase tracking-wider sm:tracking-widest truncate">
                    GLOBAL READER ACTIVITY
                  </span>

                  {/* Live Status Green Dot Indicator */}
                  <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0" title="Service Live & Synchronized">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 bg-emerald-500 border border-slate-900"></span>
                  </span>
                </div>

                {/* Live Stats Row with Fade and Slide Animation */}
                <div className={`transition-all duration-300 ease-in-out ${
                  isTextAnimating ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
                }`}>
                  <p className="text-[11px] sm:text-sm font-medium text-slate-200 truncate leading-tight flex items-center">
                    <span className="shrink-0">Visitors Online: </span>
                    <strong className={`text-white font-mono font-bold text-xs sm:text-sm tracking-wide px-1.5 sm:px-2 py-0.5 rounded transition-all duration-500 inline-block min-w-[36px] sm:min-w-[42px] text-center ml-1 shrink-0 ${
                      hasPulse 
                        ? 'bg-sky-500/30 border border-sky-400/80 text-sky-200 shadow-sm shadow-sky-500/50 scale-105' 
                        : 'bg-slate-800/90 border border-slate-700/60 scale-100'
                    }`}>
                      {displayedCount}
                    </strong>
                    <span className="text-emerald-400 font-bold ml-1.5 shrink-0">
                      Active
                    </span>
                    <span className="text-slate-400 font-normal ml-1 truncate">
                      ({activeCountries.join(', ')}...)
                    </span>
                  </p>
                </div>
              </div>

              {/* Minimize / Dismiss Button (top-right of card) */}
              <button
                type="button"
                onClick={handleClose}
                className="absolute top-2 right-2 p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/80 transition-all cursor-pointer z-10"
                title="Minimize Global Reader Activity (Auto-restores in 24 hours)"
                aria-label="Minimize Global Reader Activity"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* Minimized Floating Globe Restore Button */
          <button
            type="button"
            onClick={handleRestore}
            title="Restore Global Reader Activity"
            aria-label="Restore Global Reader Activity"
            className="relative group flex items-center gap-2 px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-full bg-[#0F172A]/95 hover:bg-slate-900 backdrop-blur-md border border-slate-700/80 hover:border-sky-500/80 text-sky-400 shadow-xl shadow-slate-950/60 transition-all duration-300 transform hover:scale-105 active:scale-95 cursor-pointer animate-fadeIn"
          >
            <span className="relative flex items-center justify-center">
              <Globe className="w-5 h-5 text-sky-400 group-hover:text-sky-300 transition-colors" />
              <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-[#0F172A]"></span>
              </span>
            </span>
            <span className="hidden sm:inline font-mono font-bold text-[11px] text-slate-200 tracking-wide">
              {displayedCount}
            </span>
          </button>
        )}
      </div>

      {/* Live Visitor Intelligence & Monitoring Modal (Loaded dynamically on demand) */}
      {isModalOpen && (
        <React.Suspense fallback={null}>
          <VisitorMonitoringModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            user={user}
            isAdmin={isAdmin}
            onAdminLogin={onAdminLogin}
          />
        </React.Suspense>
      )}
    </>
  );
};
