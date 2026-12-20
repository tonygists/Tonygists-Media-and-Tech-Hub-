import React from 'react';
import { ArrowRight, Layers, Mail, Phone, MapPin } from 'lucide-react';
import { SiteSettings } from '../../types';

interface ContactSectionProps {
  siteSettings: SiteSettings | null;
  onContactClick: () => void;
  onExploreAllClick: () => void;
}

export const ContactSection: React.FC<ContactSectionProps> = ({
  siteSettings,
  onContactClick,
  onExploreAllClick,
}) => {
  const contactEmail = siteSettings?.contactEmail || 'tonygists@gmail.com';
  const contactPhone = siteSettings?.contactPhone || '+234 705 801 6223';
  const contactAddress = siteSettings?.contactAddress || 'Lagos, Nigeria';

  return (
    <section
      id="contact-ecosystem"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    >
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-8 sm:p-12 shadow-2xl border border-slate-800">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-violet-600/15 blur-3xl"
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4 text-left">
            <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-blue-400">
              Contact &amp; Support
            </p>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-white tracking-tight">
              Need Help Finding the Right Service?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Have questions about software development, web and mobile solutions, school CBT and management systems, or any platform from Tonygists Media and Tech Hub? Reach our team directly.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onContactClick}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-sm shadow-lg shadow-blue-950/50 transition-colors cursor-pointer"
              >
                <span>Contact Us</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExploreAllClick}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-display font-bold text-sm transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4 text-blue-300" />
                <span>Explore All Services</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 gap-3 text-left">
            <a
              href={`mailto:${contactEmail}`}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-4 flex items-center gap-3.5 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Direct Email
                </p>
                <p className="text-sm font-semibold text-white truncate">{contactEmail}</p>
              </div>
            </a>

            <a
              href={`tel:${contactPhone.replace(/[^+\d]/g, '')}`}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-4 flex items-center gap-3.5 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Phone / WhatsApp Support
                </p>
                <p className="text-sm font-semibold text-white truncate">{contactPhone}</p>
              </div>
            </a>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 text-violet-300 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Headquarters
                </p>
                <p className="text-sm font-semibold text-white truncate">{contactAddress}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
