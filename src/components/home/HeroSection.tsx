import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  Layers,
  MessageSquare,
  Video,
  StickyNote,
  Users,
  Mail,
  GraduationCap,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface HeroSectionProps {
  onExploreEcosystem: () => void;
  onDiscoverServices: () => void;
  onContactClick: () => void;
  onOpenEditorial: () => void;
  heroTitleOverride?: string;
  heroSubtitleOverride?: string;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreEcosystem,
  onDiscoverServices,
  onContactClick,
  onOpenEditorial,
  heroTitleOverride,
  heroSubtitleOverride,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const quickNodes = [
    {
      label: 'Talkio',
      sub: 'Video Meetings',
      href: 'https://talkio.tonygists.name.ng',
      icon: Video,
      accent: 'text-[#315BFF] dark:text-[#7FA0FF] bg-[#EFF6FF] dark:bg-[#315BFF]/15 border-[#315BFF]/20',
    },
    {
      label: 'Keep',
      sub: 'Notes & Tasks',
      href: 'https://keep.tonygists.name.ng',
      icon: StickyNote,
      accent: 'text-[#315BFF] dark:text-[#7FA0FF] bg-[#EFF6FF] dark:bg-[#315BFF]/15 border-[#315BFF]/20',
    },
    {
      label: 'Admin Portal',
      sub: 'HR & Staff Ops',
      href: 'https://hrm.tonygists.name.ng',
      icon: Users,
      accent: 'text-[#D67D0D] dark:text-[#F59A23] bg-[#FFF7EB] dark:bg-[#F59A23]/15 border-[#F59A23]/25',
    },
    {
      label: 'Mail',
      sub: 'Email Workspace',
      href: 'https://www.tonygistsmail.name.ng/',
      icon: Mail,
      accent: 'text-[#059669] dark:text-[#10B981] bg-emerald-50 dark:bg-[#10B981]/15 border-[#10B981]/25',
    },
    {
      label: 'Smart Test Hub',
      sub: 'CBT Assessments',
      href: 'https://sth.tonygists.name.ng/',
      icon: GraduationCap,
      accent: 'text-[#0E9384] dark:text-[#11B7A4] bg-teal-50 dark:bg-[#11B7A4]/15 border-[#11B7A4]/25',
    },
    {
      label: 'App Store',
      sub: 'Mobile & Tools',
      href: 'https://appstore.tonygists.name.ng/',
      icon: Smartphone,
      accent: 'text-[#6C35D9] dark:text-[#B494FF] bg-[#F5F3FF] dark:bg-[#6C35D9]/15 border-[#6C35D9]/25',
    },
  ];

  return (
    <section className="relative overflow-hidden bg-white dark:bg-[#10152B] border-b border-slate-200/80 dark:border-slate-800/80">
      {/* Subtle architectural background mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75 dark:opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 18%, rgba(49, 91, 255, 0.11), transparent 42%), radial-gradient(circle at 82% 24%, rgba(108, 53, 217, 0.10), transparent 44%), radial-gradient(circle at 52% 88%, rgba(17, 183, 164, 0.08), transparent 45%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(16,21,43,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(16,21,43,0.03)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_30%,#000_60%,transparent_100%)]"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Copy & Primary CTAs */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="lg:col-span-7 space-y-5 text-left"
          >
            <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF]">
              TonyGists Media &amp; Tech Hub &middot; tonygists.name.ng
            </p>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[3.35rem] tracking-tight text-[#10152B] dark:text-white leading-[1.08]">
              {heroTitleOverride && heroTitleOverride.trim() !== 'TonyGists Media'
                ? heroTitleOverride
                : (
                  <>
                    Technology. Creativity.{' '}
                    <span className="bg-gradient-to-r from-[#315BFF] via-[#4D47EC] to-[#6C35D9] dark:from-[#7FA0FF] dark:via-[#9E8CFF] dark:to-[#B494FF] bg-clip-text text-transparent">
                      Productivity. Connected.
                    </span>
                  </>
                )}
            </h1>

            <p className="font-display font-bold text-lg sm:text-xl text-slate-800 dark:text-slate-200">
              Explore the TonyGists Digital Ecosystem.
            </p>

            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl font-normal">
              {heroSubtitleOverride &&
              heroSubtitleOverride.trim().length > 20 &&
              !heroSubtitleOverride.includes("Nigeria's tier-one")
                ? heroSubtitleOverride
                : 'A connected gateway of digital products, communication tools, educational systems, workforce administration portals, software releases, and creative verification services.'}
            </p>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onExploreEcosystem}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 rounded-xl bg-[#10152B] hover:bg-[#315BFF] dark:bg-[#315BFF] dark:hover:bg-[#2348DB] text-white font-display font-bold text-sm shadow-lg shadow-[#10152B]/12 dark:shadow-[#315BFF]/25 transition-all duration-200 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Our Ecosystem</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onDiscoverServices}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100/80 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-slate-100 border border-[#315BFF]/20 dark:border-slate-700 font-display font-bold text-sm transition-all duration-200 cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#315BFF] dark:text-[#7FA0FF]" />
                <span>Discover Our Services</span>
              </button>

              <button
                type="button"
                onClick={onContactClick}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-950/60 dark:hover:bg-slate-900 text-[#10152B] dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-all duration-200 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#6C35D9] dark:text-[#B494FF]" />
                <span>Contact Us</span>
              </button>
            </div>

            {/* Domain Pillars Summary Row (unboxed, typographic) */}
            <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl">
              <div>
                <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">Communication</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Talkio, Mail &amp; Video Call</p>
              </div>
              <div>
                <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">Work &amp; Productivity</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Keep &amp; Admin Portal</p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">Learning &amp; Trust</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Smart Test Hub &middot;{' '}
                  <button
                    type="button"
                    onClick={onOpenEditorial}
                    className="text-[#315BFF] dark:text-[#7FA0FF] hover:underline font-semibold cursor-pointer"
                  >
                    Editorial Journal
                  </button>
                </p>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Connected Ecosystem Architecture Preview */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: 'easeOut' }}
            className="lg:col-span-5"
          >
            <div className="relative rounded-3xl bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-2xl shadow-[#10152B]/6 dark:shadow-black/40 backdrop-blur-sm">
              {/* Top Window Header */}
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#315BFF] to-[#6C35D9] text-white font-display font-extrabold text-xs flex items-center justify-center shadow-sm">
                    TG
                  </div>
                  <div className="text-left">
                    <p className="font-display font-bold text-xs text-[#10152B] dark:text-white leading-tight">
                      TonyGists Gateway
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      tonygists.name.ng
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[#11B7A4]">
                  Connected Hub
                </span>
              </div>

              {/* Central Connected Hub + App Grid */}
              <div className="grid grid-cols-2 gap-3">
                {quickNodes.map((node) => {
                  const Icon = node.icon;
                  return (
                    <a
                      key={node.label}
                      href={node.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#10152B]/90 border border-slate-200/80 dark:border-slate-800 hover:border-[#315BFF]/50 dark:hover:border-[#315BFF]/50 shadow-xs hover:shadow-md transition-all duration-200"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${node.accent}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="text-left min-w-0">
                          <p className="font-display font-bold text-xs text-[#10152B] dark:text-white truncate group-hover:text-[#315BFF] dark:group-hover:text-[#7FA0FF] transition-colors">
                            {node.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {node.sub}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#315BFF] dark:group-hover:text-[#7FA0FF] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </a>
                  );
                })}
              </div>

              {/* Bottom Integrity / Creative Trust Strip */}
              <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-[#6C35D9] dark:text-[#B494FF] shrink-0" />
                  <span className="font-medium truncate">
                    Copyright Documentation &middot; Research &middot; Portfolio
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDiscoverServices}
                  className="text-xs font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:underline shrink-0 cursor-pointer"
                >
                  View all 10
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
