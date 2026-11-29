import React from 'react';
import { ChevronRight, Home } from 'lucide-react';

export interface PageBreadcrumb {
  label: string;
  onClick?: () => void;
}

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  breadcrumbs?: PageBreadcrumb[];
  accent?: 'electric' | 'purple' | 'teal' | 'orange' | 'pink' | 'emerald';
  actions?: React.ReactNode;
  aside?: React.ReactNode;
}

const ACCENT_MAP = {
  electric: {
    eyebrow: 'text-[#315BFF] dark:text-[#7FA0FF]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(49, 91, 255, 0.11), transparent 44%), radial-gradient(circle at 82% 20%, rgba(108, 53, 217, 0.08), transparent 46%)',
  },
  purple: {
    eyebrow: 'text-[#6C35D9] dark:text-[#B494FF]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(108, 53, 217, 0.12), transparent 44%), radial-gradient(circle at 82% 20%, rgba(236, 72, 153, 0.07), transparent 46%)',
  },
  teal: {
    eyebrow: 'text-[#0E9384] dark:text-[#11B7A4]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(17, 183, 164, 0.12), transparent 44%), radial-gradient(circle at 82% 20%, rgba(49, 91, 255, 0.08), transparent 46%)',
  },
  orange: {
    eyebrow: 'text-[#D67D0D] dark:text-[#F59A23]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(245, 154, 35, 0.12), transparent 44%), radial-gradient(circle at 82% 20%, rgba(49, 91, 255, 0.07), transparent 46%)',
  },
  pink: {
    eyebrow: 'text-[#DB2777] dark:text-[#F472B6]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(236, 72, 153, 0.11), transparent 44%), radial-gradient(circle at 82% 20%, rgba(108, 53, 217, 0.08), transparent 46%)',
  },
  emerald: {
    eyebrow: 'text-[#059669] dark:text-[#10B981]',
    glow: 'radial-gradient(circle at 18% 15%, rgba(16, 185, 129, 0.11), transparent 44%), radial-gradient(circle at 82% 20%, rgba(49, 91, 255, 0.08), transparent 46%)',
  },
};

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  breadcrumbs,
  accent = 'electric',
  actions,
  aside,
}) => {
  const palette = ACCENT_MAP[accent];

  return (
    <section className="relative overflow-hidden bg-white dark:bg-[#10152B] border-b border-slate-200/85 dark:border-slate-800/80">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-85 dark:opacity-55"
        style={{ backgroundImage: palette.glow }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(16,21,43,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(16,21,43,0.025)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:40px_40px]"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-5">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                {crumb.onClick ? (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="inline-flex items-center gap-1 font-medium hover:text-[#315BFF] dark:hover:text-[#7FA0FF] transition-colors cursor-pointer"
                  >
                    {idx === 0 && <Home className="w-3 h-3" />}
                    <span>{crumb.label}</span>
                  </button>
                ) : (
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center text-left">
          <div className={aside ? 'lg:col-span-7 space-y-4' : 'lg:col-span-10 space-y-4'}>
            <p className={`text-xs font-mono font-semibold uppercase tracking-[0.18em] ${palette.eyebrow}`}>
              {eyebrow}
            </p>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[2.85rem] text-[#10152B] dark:text-white tracking-tight leading-[1.1]">
              {title}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {subtitle}
            </p>
            {actions && <div className="flex flex-wrap items-center gap-3 pt-2">{actions}</div>}
          </div>

          {aside && <div className="lg:col-span-5">{aside}</div>}
        </div>
      </div>
    </section>
  );
};
