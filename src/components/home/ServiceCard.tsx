import React from 'react';
import { ArrowRight, Check, ExternalLink, Info } from 'lucide-react';
import { ACCENT_TOKENS, EcosystemService } from './ecosystemData';
import { ServiceIconBadge } from './ServiceIconBadge';

interface ServiceCardProps {
  service: EcosystemService;
  resolvedUrl: string;
  resolvedTitle?: string;
  resolvedDescription?: string;
  onNavigateInternal: (tab: string, itemId?: string | null, pushPath?: string) => void;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({
  service,
  resolvedUrl,
  resolvedTitle,
  resolvedDescription,
  onNavigateInternal,
}) => {
  const token = ACCENT_TOKENS[service.accent];
  const title = resolvedTitle || service.name;
  const description = resolvedDescription || service.description;

  const isPrimaryInternal = service.id === 'research';

  const handleInternalClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!service.internalTab) return;
    e.preventDefault();
    onNavigateInternal(service.internalTab, null, service.internalUrlPush);
  };

  const isFullCardExternal = service.id === 'weddings';

  const cardClasses = `group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-slate-800 ${token.borderHover} p-6 shadow-xs hover:shadow-xl hover:shadow-slate-900/5 dark:hover:shadow-black/30 transition-all duration-300 flex flex-col justify-between gap-5 text-left`;

  const cardBody = (
    <>
      {/* Top Hairline Hover Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${token.softGlow} opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
      />

      <div className="relative space-y-4">
        {/* Card Header: Icon + Unboxed Category Metadata */}
        <div className="flex items-start justify-between gap-3">
          <ServiceIconBadge serviceId={service.id} accent={service.accent} size="md" />
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right leading-snug pt-1">
            {service.primaryCategory}
          </p>
        </div>

        {/* Title & Tagline */}
        <div className="space-y-1.5">
          <h3 className="font-display font-extrabold text-lg sm:text-xl text-slate-950 dark:text-white tracking-tight leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
            {title}
          </h3>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-snug">
            {service.tagline}
          </p>
        </div>

        {/* Description */}
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>

        {/* Key Features List */}
        <ul className="space-y-1.5 pt-1">
          {service.features.slice(0, 3).map((feature) => (
            <li
              key={feature}
              className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400"
            >
              <Check className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${token.iconText}`} />
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        {/* Legal Notice (Copyright Registry Compliance) */}
        {service.legalNotice && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 p-3 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            <Info className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <span>{service.legalNotice}</span>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="relative pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2.5">
        {isFullCardExternal ? (
          <span
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-display font-bold text-xs shadow-sm transition-all whitespace-nowrap ${token.buttonBg}`}
          >
            <span>{service.primaryCtaLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </span>
        ) : isPrimaryInternal && service.internalTab ? (
          <button
            type="button"
            onClick={() => onNavigateInternal(service.internalTab!)}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-display font-bold text-xs shadow-sm transition-all cursor-pointer ${token.buttonBg}`}
          >
            <span>{service.primaryCtaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <a
            href={resolvedUrl}
            target={service.id === 'copyright' ? undefined : '_blank'}
            rel={service.id === 'copyright' ? undefined : 'noopener noreferrer'}
            onClick={service.id === 'copyright' ? handleInternalClick : undefined}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-display font-bold text-xs shadow-sm transition-all ${token.buttonBg}`}
          >
            <span>{service.primaryCtaLabel}</span>
            {service.id === 'copyright' ? (
              <ArrowRight className="w-3.5 h-3.5" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5" />
            )}
          </a>
        )}

        {!isFullCardExternal && service.secondaryCtaLabel && (
          service.secondaryMode === 'internal' && service.internalTab ? (
            <button
              type="button"
              onClick={() => onNavigateInternal(service.internalTab!, null, service.internalUrlPush)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
            >
              <span>{service.secondaryCtaLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <a
              href={service.secondaryUrl || resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors"
            >
              <span>{service.secondaryCtaLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )
        )}
      </div>
    </>
  );

  if (isFullCardExternal) {
    return (
      <a
        href={resolvedUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${title} — ${service.primaryCtaLabel}`}
        className={cardClasses}
      >
        {cardBody}
      </a>
    );
  }

  return <article className={cardClasses}>{cardBody}</article>;
};
