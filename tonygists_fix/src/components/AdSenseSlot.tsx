import React, { useEffect, useRef } from 'react';

interface AdSenseSlotProps {
  client?: string;
  slot?: string;
  format?: 'auto' | 'fluid' | 'rectangle' | 'horizontal' | 'vertical';
  responsive?: boolean;
  className?: string;
  label?: string;
}

export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({
  client = 'ca-pub-2828177243285851',
  slot = '8829104812',
  format = 'auto',
  responsive = true,
  className = '',
  label = 'Advertisement'
}) => {
  const adRef = useRef<HTMLDivElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const pushedRef = useRef<boolean>(false);

  useEffect(() => {
    // Prevent duplicate pushing on React StrictMode or re-renders
    if (pushedRef.current) return;

    const insEl = insRef.current;
    if (!insEl) return;

    // If AdSense script has already processed this ins element
    if (insEl.getAttribute('data-adsbygoogle-status') || insEl.getAttribute('data-ad-pushed') === 'true' || insEl.children.length > 0) {
      pushedRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      if (pushedRef.current) return;
      if (!insEl || insEl.getAttribute('data-adsbygoogle-status') || insEl.getAttribute('data-ad-pushed') === 'true' || insEl.children.length > 0) {
        pushedRef.current = true;
        return;
      }

      try {
        if (typeof window !== 'undefined') {
          // Check if there are uninitialized <ins class="adsbygoogle"> elements in DOM
          const unfilled = document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status]):not([data-ad-pushed])');
          if (unfilled.length > 0) {
            pushedRef.current = true;
            insEl.setAttribute('data-ad-pushed', 'true');
            const adsbygoogle = (window as any).adsbygoogle || [];
            adsbygoogle.push({});
          }
        }
      } catch (e) {
        // Suppress AdSense execution/TagError in development or adblock environments
      }
    }, 100);

    return () => {
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={adRef} className={`my-6 text-center overflow-hidden ${className}`}>
      <div className="text-[10px] uppercase font-mono tracking-widest text-slate-400 dark:text-slate-500 mb-1 flex items-center justify-center space-x-2">
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-800"></span>
        <span>{label}</span>
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-800"></span>
      </div>
      <div className="bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-2 min-h-[90px] flex items-center justify-center relative">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block', minWidth: '250px', width: '100%' }}
          data-ad-client={client}
          data-ad-slot={slot}
          data-ad-format={format}
          data-full-width-responsive={responsive ? 'true' : 'false'}
        />
        {/* Visual Fallback / Preview placeholder when adblocker or pending approval */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-slate-100/10 dark:bg-slate-950/20 backdrop-blur-[1px] opacity-0 hover:opacity-100 transition-opacity">
          <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500">Google AdSense Certified Slot ({slot})</p>
        </div>
      </div>
    </div>
  );
};

export default AdSenseSlot;
