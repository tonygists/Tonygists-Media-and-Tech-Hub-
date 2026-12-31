import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ExternalLink } from 'lucide-react';
import type { PublicCountdownPayload } from '../../types';
import {
  COUNTDOWN_GRADIENT_PRESETS,
  computeCountdownRemaining,
  sanitizeCountdownUrl,
  sanitizeHexColor,
} from '../../lib/countdownHelpers';
import {
  COUNTDOWN_UPDATED_EVENT,
  fetchPublicHomepageCountdowns,
} from '../../lib/countdownDb';

interface HomepageCountdownSectionProps {
  isDarkMode: boolean;
}

function formatHomepageCountdownDate(iso: string, timezone?: string): string {
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '';
    const opts: Intl.DateTimeFormatOptions = {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    };
    if (timezone) {
      opts.timeZone = timezone;
      opts.timeZoneName = 'short';
    }
    return new Intl.DateTimeFormat(undefined, opts).format(dt);
  } catch {
    return '';
  }
}

export const HomepageCountdownSection: React.FC<HomepageCountdownSectionProps> = ({
  isDarkMode,
}) => {
  const [countdowns, setCountdowns] = useState<PublicCountdownPayload[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadCountdowns = useCallback(async () => {
    try {
      const list = await fetchPublicHomepageCountdowns();
      setCountdowns(list);
      if (list[0]?.serverTime) {
        const srv = Date.parse(list[0].serverTime);
        if (Number.isFinite(srv)) {
          setClockOffsetMs(srv - Date.now());
        }
      }
      setSelectedIndex((prev) => (prev < list.length ? prev : 0));
    } catch {
      // Keep current rendered countdowns if background refresh fails
    }
  }, []);

  useEffect(() => {
    loadCountdowns();
    const tickId = window.setInterval(() => setNowMs(Date.now()), 1000);
    let lastSyncAt = Date.now();
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        lastSyncAt = Date.now();
        loadCountdowns();
      }
    }, 300000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncAt >= 60000) {
        lastSyncAt = Date.now();
        loadCountdowns();
      }
    };
    const onCustomUpdate = () => {
      lastSyncAt = Date.now();
      loadCountdowns();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tonygists_countdown_updated_at') {
        lastSyncAt = Date.now();
        loadCountdowns();
      }
    };

    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener(COUNTDOWN_UPDATED_EVENT, onCustomUpdate);
    window.addEventListener('storage', onStorage);

    return () => {
      window.clearInterval(tickId);
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener(COUNTDOWN_UPDATED_EVENT, onCustomUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, [loadCountdowns]);

  const active = countdowns[selectedIndex] || countdowns[0] || null;

  const remaining = useMemo(() => {
    if (!active) return null;
    return computeCountdownRemaining(active.targetDate, nowMs + clockOffsetMs);
  }, [active, nowMs, clockOffsetMs]);

  if (!active || !remaining) {
    return null;
  }

  const preset =
    COUNTDOWN_GRADIENT_PRESETS[active.gradientPreset] || COUNTDOWN_GRADIENT_PRESETS.aurora_prism;
  const isLight =
    active.themeMode === 'light' ||
    (active.themeMode === 'auto' && !isDarkMode);

  const c1 = sanitizeHexColor(active.backgroundColor, preset.primaryColor);
  const c2 = sanitizeHexColor(active.secondaryBackgroundColor, preset.secondaryColor);
  const c3 = sanitizeHexColor(active.accentColor, preset.accentColor);
  const textColor = isLight
    ? sanitizeHexColor(active.textColor === '#ffffff' ? '#0f172a' : active.textColor, '#0f172a')
    : sanitizeHexColor(active.textColor === '#0f172a' ? '#ffffff' : active.textColor, '#ffffff');
  const safeBgImg = sanitizeCountdownUrl(active.backgroundImageUrl, true);
  const safeCtaUrl = sanitizeCountdownUrl(active.ctaUrl, false);
  const safeBrandUrl = sanitizeCountdownUrl(active.brandingUrl, false) || 'https://www.tonygists.name.ng';
  const formattedDate = formatHomepageCountdownDate(active.targetDate, active.timezone);

  return (
    <section
      id="ecosystem-countdown"
      aria-label={active.title}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10"
    >
      {countdowns.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-[0.16em] text-[#315BFF] dark:text-[#7FA0FF]">
            <CalendarClock className="w-4 h-4" />
            <span>Upcoming Events ({countdowns.length})</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {countdowns.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  idx === selectedIndex
                    ? 'bg-[#10152B] text-white border-[#10152B] dark:bg-white dark:text-[#10152B] dark:border-white'
                    : 'bg-white dark:bg-[#10152B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#315BFF]'
                }`}
              >
                {item.title}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className={`relative overflow-hidden rounded-[22px] p-6 sm:p-8 lg:p-10 shadow-xl border ${
          isLight ? 'border-slate-900/10' : 'border-white/20'
        }`}
        style={{
          backgroundImage: `linear-gradient(135deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`,
          color: textColor,
        }}
      >
        {safeBgImg && (
          <>
            <img
              src={safeBgImg}
              alt=""
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              loading="lazy"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: isLight
                  ? 'linear-gradient(160deg, rgba(255,255,255,0.84) 0%, rgba(248,250,252,0.92) 100%)'
                  : 'linear-gradient(160deg, rgba(10,15,30,0.58) 0%, rgba(15,23,42,0.75) 100%)',
              }}
            />
          </>
        )}

        <div className="relative z-10 flex flex-col gap-6 items-center text-center">
          <div className="space-y-2 max-w-2xl">
            {formattedDate && (
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.14em] opacity-90">
                {formattedDate}
              </p>
            )}
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight">
              {active.title}
            </h2>
            {active.description && (
              <p className="text-sm sm:text-base opacity-90 leading-relaxed">
                {active.description}
              </p>
            )}
          </div>

          {remaining.isCompleted ? (
            <div
              className={`w-full max-w-3xl py-6 px-5 rounded-2xl border backdrop-blur-md text-lg sm:text-xl font-display font-bold ${
                isLight
                  ? 'bg-white/85 border-slate-900/10'
                  : 'bg-white/15 border-white/25'
              }`}
            >
              {active.completionMessage}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 w-full max-w-3xl">
              {[
                { label: 'Days', value: String(remaining.days) },
                { label: 'Hours', value: String(remaining.hours).padStart(2, '0') },
                { label: 'Minutes', value: String(remaining.minutes).padStart(2, '0') },
                { label: 'Seconds', value: String(remaining.seconds).padStart(2, '0') },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className={`py-4 sm:py-5 px-3 rounded-2xl border backdrop-blur-md transition-transform ${
                    isLight
                      ? 'bg-white/80 border-slate-900/10 shadow-sm'
                      : 'bg-white/15 border-white/20'
                  }`}
                >
                  <div className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl tabular-nums leading-none tracking-tight">
                    {unit.value}
                  </div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-85 mt-2">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>
          )}

          {((active.ctaLabel && safeCtaUrl) || active.showBranding) && (
            <div className="w-full max-w-3xl flex flex-wrap items-center justify-center sm:justify-between gap-3 pt-1 text-xs">
              {active.ctaLabel && safeCtaUrl && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold border transition ${
                    isLight
                      ? 'bg-slate-900/10 border-slate-900/15 hover:bg-slate-900/15'
                      : 'bg-white/20 border-white/30 hover:bg-white/30'
                  }`}
                >
                  <span>{active.ctaLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {active.showBranding && (
                <a
                  href={safeBrandUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold opacity-85 hover:opacity-100 hover:underline ml-auto"
                >
                  {active.brandingText || 'Powered by TonyGists'}
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
