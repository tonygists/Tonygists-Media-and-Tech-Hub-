import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Sparkles } from 'lucide-react';
import { SiteSettings } from '../../types';
import {
  extractUserFirstName,
  formatFullDashboardDate,
  formatLiveDigitalClock,
  formatTimezoneLabel,
  getGreetingByHour,
} from '../../lib/dateTimeGreeting';

interface DashboardGreetingCardProps {
  user: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  profileDisplayName?: string | null;
  siteSettings?: Partial<SiteSettings> | null;
}

export const DashboardGreetingCard: React.FC<DashboardGreetingCardProps> = ({
  user,
  profileDisplayName,
  siteSettings,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    updateClock();

    const intervalId = window.setInterval(updateClock, 1000);
    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        updateClock();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  const firstName = extractUserFirstName(user, profileDisplayName);
  const greeting = getGreetingByHour(now.getHours());
  const formattedDate = formatFullDashboardDate(now);
  const formattedTime = formatLiveDigitalClock(now);
  const timezoneLabel = formatTimezoneLabel(now);
  const customLogoUrl = siteSettings?.logoUrl?.trim();

  return (
    <section
      aria-label="Dashboard greeting and live clock"
      className="relative overflow-hidden rounded-3xl bg-white text-slate-900 border border-purple-200/80 shadow-[0_10px_30px_-10px_rgba(108,53,217,0.16)] p-4 sm:p-6 md:p-7"
    >
      {/* Subtle purple top accent & soft ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#315BFF] via-[#6C35D9] to-[#8B5CF6]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-purple-100/70 blur-3xl"
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 sm:gap-6">
        {/* Left: Brand Logo + Personalised Greeting + Full Date */}
        <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
          {customLogoUrl ? (
            <div className="flex items-center justify-center w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-purple-50 border border-purple-200 overflow-hidden shadow-xs shrink-0">
              <img
                src={customLogoUrl}
                alt="Tonygists Media and Tech Hub"
                className="w-full h-full object-contain p-1.5"
              />
            </div>
          ) : (
            <div className="flex items-center justify-center w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#315BFF] via-[#4D47EC] to-[#6C35D9] text-white font-display font-extrabold text-sm sm:text-lg tracking-tight shadow-md shadow-purple-600/20 shrink-0">
              TG
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1.5 text-left">
            <div className="flex items-start gap-1.5 text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.06em] sm:tracking-[0.12em] leading-snug text-[#6C35D9]">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
              <span className="min-w-0 break-words">Tonygists Media and Tech Hub</span>
            </div>

            <h1 className="font-display font-extrabold text-xl sm:text-3xl text-[#10152B] tracking-tight leading-tight break-words">
              {greeting}, <span className="text-[#6C35D9]">{firstName}</span>
            </h1>

            <div className="flex items-start sm:items-center gap-2 text-xs sm:text-sm font-medium text-slate-600">
              <Calendar className="w-4 h-4 text-[#6C35D9] shrink-0 mt-0.5 sm:mt-0" />
              <span className="min-w-0 break-words">{formattedDate}</span>
            </div>
          </div>
        </div>

        {/* Right: Live Digital Clock + Detected Timezone */}
        <div className="flex items-center gap-2.5 sm:gap-3 bg-purple-50/80 border border-purple-200/80 rounded-2xl px-3.5 py-3 sm:px-5 sm:py-4 shadow-xs w-full lg:w-auto min-w-0 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-white border border-purple-200 flex items-center justify-center text-[#6C35D9] shadow-2xs shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
            <time
              dateTime={now.toISOString()}
              className="font-mono font-extrabold text-lg sm:text-2xl text-[#10152B] tracking-tight tabular-nums"
            >
              {formattedTime}
            </time>
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#6C35D9] text-white font-mono font-bold text-[10px] sm:text-xs tracking-wide shadow-2xs">
              {timezoneLabel}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
