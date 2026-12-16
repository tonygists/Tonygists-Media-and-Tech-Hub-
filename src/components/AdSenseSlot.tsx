import React, { useEffect, useRef, useState } from 'react';
import { fetchSiteSettings, subscribeToSiteSettings } from '../lib/db';

interface AdSenseSlotProps {
  client?: string;
  slot?: string;
  format?: 'auto' | 'fluid' | 'rectangle' | 'horizontal' | 'vertical';
  responsive?: boolean;
  className?: string;
  label?: string;
}

/**
 * AdSense placement wrapper.
 * Pre-approval hygiene: renders nothing and executes zero adsbygoogle calls
 * until siteSettings.adsEnabled is explicitly enabled after Google AdSense approval.
 */
export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({
  client = 'ca-pub-2828177243285851',
  slot = '8829104812',
  format = 'auto',
  responsive = true,
  className = '',
  label = 'Advertisement'
}) => {
  const [adsEnabled, setAdsEnabled] = useState(false);
  const [clientId, setClientId] = useState(client);
  const adRef = useRef<HTMLDivElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const pushedRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const apply = (settings: any) => {
      if (!active) return;
      setAdsEnabled(Boolean(settings?.adsEnabled));
      const configured = String(settings?.adsenseClientId || '').trim();
      setClientId(configured || client);
    };

    fetchSiteSettings()
      .then(apply)
      .catch(() => {
        if (active) setAdsEnabled(false);
      });

    const unsub = subscribeToSiteSettings(apply);
    return () => {
      active = false;
      unsub();
    };
  }, [client]);

  useEffect(() => {
    if (!adsEnabled || pushedRef.current) return;

    const insEl = insRef.current;
    if (!insEl) return;

    if (
      insEl.getAttribute('data-adsbygoogle-status') ||
      insEl.getAttribute('data-ad-pushed') === 'true' ||
      insEl.children.length > 0
    ) {
      pushedRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      if (!adsEnabled || pushedRef.current) return;
      if (
        !insEl ||
        insEl.getAttribute('data-adsbygoogle-status') ||
        insEl.getAttribute('data-ad-pushed') === 'true' ||
        insEl.children.length > 0
      ) {
        pushedRef.current = true;
        return;
      }

      try {
        if (typeof window !== 'undefined' && Array.isArray((window as any).adsbygoogle)) {
          const unfilled = document.querySelectorAll(
            'ins.adsbygoogle:not([data-adsbygoogle-status]):not([data-ad-pushed])'
          );
          if (unfilled.length > 0) {
            pushedRef.current = true;
            insEl.setAttribute('data-ad-pushed', 'true');
            const adsbygoogle = (window as any).adsbygoogle || [];
            adsbygoogle.push({});
          }
        }
      } catch {
        // Suppress AdSense execution errors in restricted environments
      }
    }, 150);

    return () => {
      clearTimeout(timer);
    };
  }, [adsEnabled]);

  if (!adsEnabled) {
    return null;
  }

  return (
    <div ref={adRef} className={`my-6 text-center overflow-hidden ${className}`}>
      <div className="text-[10px] uppercase font-mono tracking-widest text-slate-400 dark:text-slate-500 mb-1 flex items-center justify-center space-x-2">
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-800" />
        <span>{label}</span>
        <span className="w-8 h-[1px] bg-slate-300 dark:bg-slate-800" />
      </div>
      <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-2 min-h-[90px] flex items-center justify-center relative">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block', minWidth: '250px', width: '100%' }}
          data-ad-client={clientId}
          data-ad-slot={slot}
          data-ad-format={format}
          data-full-width-responsive={responsive ? 'true' : 'false'}
        />
      </div>
    </div>
  );
};

export default AdSenseSlot;
