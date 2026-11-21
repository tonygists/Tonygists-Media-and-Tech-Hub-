import React, { useState, useEffect, useRef } from 'react';
import { Globe, X, MessageSquare, Shield, Activity, ChevronRight } from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { 
  initVisitorHeartbeat, 
  subscribeToVisitorSessions, 
  calculateVisitorMetrics,
  getCountryFlagEmoji 
} from '../lib/visitorTracking';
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

// Master fallback pool of countries for smooth live visitor displays
const COUNTRY_POOL = [
  'Nigeria', 'Australia', 'Japan', 'USA', 'UK', 'Canada', 
  'Ghana', 'Germany', 'South Africa', 'Kenya', 'France', 
  'Brazil', 'UAE', 'Singapore', 'Ireland', 'Netherlands'
];

/**
 * GlobalReaderActivityWidget
 * A modern, animated floating widget fixed at the bottom-right of the screen.
 * Displays live global reader activity metrics, glowing pulses, smooth count-up 
 * number updates, country rotations, and an attached quick-access chat trigger button.
 * 
 * Clicking the panel opens the real-time Live Visitor Monitoring Dashboard.
 */
export const GlobalReaderActivityWidget: React.FC<GlobalReaderActivityWidgetProps> = ({ 
  setTab,
  onOpenChat,
  user = null,
  isAdmin = false,
  onAdminLogin
}) => {
  // 1. Visibility & Modal State
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  
  // 2. Metric States
  const [targetCount, setTargetCount] = useState<number>(321);
  const [displayedCount, setDisplayedCount] = useState<number>(321);
  const [activeCountries, setActiveCountries] = useState<string[]>(['Australia', 'Nigeria', 'Japan']);
  const [isTextAnimating, setIsTextAnimating] = useState<boolean>(false);
  const [hasPulse, setHasPulse] = useState<boolean>(false);

  const prevCountRef = useRef<number>(321);
  const animFrameRef = useRef<number | null>(null);
  const baseCountRef = useRef<number>(321);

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

  // A. Check localStorage persistence on mount (24-hour expiration rule)
  useEffect(() => {
    const closedTimeStr = localStorage.getItem('tonygists_reader_activity_closed_time');
    if (closedTimeStr) {
      const closedTime = parseInt(closedTimeStr, 10);
      const now = Date.now();
      const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
      
      // If closed less than 24 hours ago, hide widget
      if (!isNaN(closedTime) && (now - closedTime < TWENTY_FOUR_HOURS)) {
        setIsVisible(false);
      } else {
        // Reset timestamp if 24h passed
        localStorage.removeItem('tonygists_reader_activity_closed_time');
        setIsVisible(true);
      }
    }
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

  // D. Close Widget Handler
  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    localStorage.setItem('tonygists_reader_activity_closed_time', Date.now().toString());
    setIsVisible(false);
  };

  // E. Trigger Chat Action
  const handleChatClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenChat) {
      onOpenChat();
    } else {
      window.dispatchEvent(new CustomEvent('open-tonygists-chat'));
      if (setTab) {
        // Fallback tab navigation
      }
    }
  };

  // F. Open Visitor Monitoring Dashboard
  const handleCardClick = () => {
    setIsModalOpen(true);
  };

  if (!isVisible) return null;

  return (
    <>
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30 pointer-events-auto transition-all duration-500 ease-out animate-fade-in select-none">
        
        {/* Outer Wrapper with glowing pulse and responsive layout */}
        <div className="relative flex items-center group">
          
          {/* Glow backdrop pulse effect */}
          <div className="absolute -inset-1 rounded-[26px] bg-gradient-to-r from-sky-500/30 via-emerald-500/20 to-blue-600/30 blur-md opacity-75 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-pulse pointer-events-none" />

          {/* Main Dark Glassmorphism Card (Clickable) */}
          <div 
            onClick={handleCardClick}
            className="relative flex items-center justify-between gap-3 px-4 sm:px-5 py-3 rounded-[24px] bg-[#0F172A]/95 backdrop-blur-md border border-slate-700/80 hover:border-sky-500/70 shadow-2xl shadow-slate-950/80 text-white max-w-[calc(100vw-40px)] sm:max-w-md transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.99] cursor-pointer"
            style={{ backgroundColor: '#0F172A' }}
            role="button"
            tabIndex={0}
            title="Click to open Live Visitor Monitoring Dashboard"
            aria-label="Open global reader visitor monitoring dashboard"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                handleCardClick();
              }
            }}
          >
            
            {/* Content Column */}
            <div className="space-y-1.5 text-left pr-8 sm:pr-10 truncate">
              
              {/* Header Row: Globe icon, Title & Live Status Dot */}
              <div className="flex items-center space-x-2">
                <Globe className="w-4 h-4 text-sky-400 shrink-0 animate-spin-slow" />
                
                <span className="font-mono font-bold text-[11px] sm:text-xs text-sky-400 uppercase tracking-widest truncate">
                  GLOBAL READER ACTIVITY
                </span>

                {/* Live Status Green Dot Indicator */}
                <span className="relative flex h-2.5 w-2.5 shrink-0" title="Service Live & Synchronized">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-slate-900"></span>
                </span>
              </div>

              {/* Live Stats Row with Fade and Slide Animation */}
              <div className={`transition-all duration-300 ease-in-out ${
                isTextAnimating ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
              }`}>
                <p className="text-xs sm:text-sm font-medium text-slate-200 truncate leading-tight flex items-center">
                  <span>Visitors Online: </span>
                  <strong className={`text-white font-mono font-bold text-sm tracking-wide px-2 py-0.5 rounded transition-all duration-500 inline-block min-w-[42px] text-center ml-1 ${
                    hasPulse 
                      ? 'bg-sky-500/30 border border-sky-400/80 text-sky-200 shadow-sm shadow-sky-500/50 scale-105' 
                      : 'bg-slate-800/90 border border-slate-700/60 scale-100'
                  }`}>
                    {displayedCount}
                  </strong>
                  <span className="text-emerald-400 font-bold ml-1.5 flex items-center">
                    <span>Active</span>
                  </span>
                  <span className="text-slate-400 font-normal ml-1 truncate">
                    ({activeCountries.join(', ')}...)
                  </span>
                </p>
              </div>

            </div>

            {/* Close Button (top-right of card) */}
            <button
              onClick={handleClose}
              className="absolute top-2.5 right-2.5 p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/80 transition-all cursor-pointer z-10"
              title="Dismiss widget (Appears again in 24 hours)"
              aria-label="Close activity widget"
            >
              <X className="w-3.5 h-3.5" />
            </button>

          </div>

          {/* Attached Floating Chat / Help Button on the right side */}
          <button
            onClick={handleChatClick}
            className="relative -ml-3 sm:-ml-4 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-500 hover:from-rose-500 hover:to-pink-600 text-white shadow-lg shadow-rose-950/50 border-2 border-[#0F172A] flex items-center justify-center transition-all duration-300 transform hover:scale-110 active:scale-95 cursor-pointer group/chat"
            title="Open TonyGists Live Support Chat"
            aria-label="Open support chat"
          >
            <MessageSquare className="w-5 h-5 text-white transform group-hover/chat:rotate-12 transition-transform" />

            {/* Green Online Badge Indicator on Chat Button */}
            <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-[#0F172A]"></span>
            </span>
          </button>

        </div>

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
