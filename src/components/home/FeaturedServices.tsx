import React from 'react';
import {
  Video,
  Mic,
  MonitorUp,
  Users,
  CheckSquare,
  StickyNote,
  FolderOpen,
  Smartphone,
  Download,
  ExternalLink,
  CalendarCheck,
  Building2,
  Shield,
  ClipboardList,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

export const FeaturedServices: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="featured-solutions"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 text-left">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF]">
            Featured Digital Solutions
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[#10152B] dark:text-white">
            Discover Our Featured Platforms
          </h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
          Launch directly into TonyGists communication, workforce administration, knowledge capture, online forms, and official application storefronts.
        </p>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. TonyGists Talkio — Large Featured Card */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#10152B] via-[#1B2246] to-[#10152B] text-white p-7 sm:p-8 border border-[#315BFF]/25 shadow-xl flex flex-col justify-between gap-7"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[#315BFF]/20 blur-3xl"
          />

          <div className="relative space-y-4 text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-300 font-semibold">
                    Communication &amp; Collaboration
                  </p>
                  <h3 className="font-display font-extrabold text-2xl text-white">
                    TonyGists Talkio
                  </h3>
                </div>
              </div>
              <span className="hidden sm:inline-block text-xs font-mono text-indigo-200/80">
                talkio.tonygists.name.ng
              </span>
            </div>

            <p className="font-display font-bold text-lg text-indigo-200">
              Connect. Communicate. Collaborate.
            </p>
            <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
              Online video meeting and collaboration rooms built for team check-ins, remote classes, project reviews, and direct conversations without unnecessary setup.
            </p>
          </div>

          {/* Custom Video Conference UI Illustration */}
          <div
            aria-hidden="true"
            className="relative rounded-2xl bg-slate-900/90 border border-white/10 p-4 shadow-inner"
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-3">
              <span className="text-slate-200 font-semibold">Product Design Sync &middot; Room Active</span>
              <span className="text-indigo-300">3 Participants</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 mb-3">
              <div className="rounded-xl bg-gradient-to-br from-indigo-600/35 to-blue-600/20 border border-indigo-400/25 p-3 h-20 flex flex-col justify-between">
                <div className="w-6 h-6 rounded-full bg-indigo-500 text-white text-[10px] font-bold flex items-center justify-center">
                  TO
                </div>
                <span className="text-[10px] text-slate-200 font-medium truncate">Host Screen</span>
              </div>
              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 h-20 flex flex-col justify-between">
                <div className="w-6 h-6 rounded-full bg-violet-500/80 text-white text-[10px] font-bold flex items-center justify-center">
                  AD
                </div>
                <span className="text-[10px] text-slate-300 font-medium truncate">Team Lead</span>
              </div>
              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 h-20 flex flex-col justify-between">
                <div className="w-6 h-6 rounded-full bg-sky-500/80 text-white text-[10px] font-bold flex items-center justify-center">
                  EM
                </div>
                <span className="text-[10px] text-slate-300 font-medium truncate">Engineering</span>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <span className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-[10px] flex items-center gap-1">
                <Mic className="w-3 h-3 text-emerald-400" /> Mic
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-[10px] flex items-center gap-1">
                <Video className="w-3 h-3 text-indigo-400" /> Cam
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-indigo-600/80 text-white text-[10px] flex items-center gap-1">
                <MonitorUp className="w-3 h-3" /> Present
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="relative flex flex-wrap items-center gap-3">
            <a
              href="https://talkio.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-display font-bold text-xs sm:text-sm transition-colors shadow-lg shadow-indigo-950/50"
            >
              <span>Start a Meeting</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="https://talkio.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-display font-bold text-xs sm:text-sm transition-colors"
            >
              <span>Join a Meeting</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </motion.article>

        {/* 2. TonyGists Admin Portal — Large Featured Card */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-5 relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 shadow-sm hover:shadow-xl transition-shadow flex flex-col justify-between gap-6"
        >
          <div className="space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/12 dark:bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                  Business &amp; Enterprise
                </p>
                <h3 className="font-display font-extrabold text-2xl text-slate-950 dark:text-white">
                  TonyGists Admin Portal
                </h3>
              </div>
            </div>

            <p className="font-display font-bold text-base text-slate-800 dark:text-slate-200">
              Smarter Workforce Management. Better Organizations.
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Manage staff profiles, attendance workflows, leave approvals, and organizational structure cleanly from one unified HR command dashboard.
            </p>
          </div>

          {/* Custom HR Dashboard UI Illustration */}
          <div
            aria-hidden="true"
            className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Workforce Directory
              </span>
              <span>hrm.tonygists.name.ng</span>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Attendance &amp; Shifts</span>
                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CalendarCheck className="w-3 h-3" /> Tracked
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Leave &amp; Time Off</span>
                <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400">Approval Queue</span>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Departments &amp; Roles</span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Org Tree</span>
              </div>
            </div>
          </div>

          <div>
            <a
              href="https://hrm.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-display font-bold text-xs sm:text-sm transition-colors shadow-md shadow-amber-600/20"
            >
              <span>Open Admin Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </motion.article>

        {/* 3. TonyGists Keep — Medium Featured Card */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 shadow-sm hover:shadow-xl transition-shadow flex flex-col justify-between gap-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-7 space-y-3 text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <StickyNote className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 font-semibold">
                    Productivity &amp; Organization
                  </p>
                  <h3 className="font-display font-extrabold text-xl text-slate-950 dark:text-white">
                    TonyGists Keep
                  </h3>
                </div>
              </div>
              <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
                Your Ideas. Your Notes. Your Digital Memory.
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Capture quick thoughts, project checklists, lecture notes, and structured folders in one clean digital workspace.
              </p>
            </div>

            {/* Custom Notes & Checklist UI Illustration */}
            <div
              aria-hidden="true"
              className="sm:col-span-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5 text-left"
            >
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 p-2.5">
                <p className="text-[11px] font-bold text-amber-900 dark:text-amber-300">Project Ideas</p>
                <p className="text-[10px] text-amber-800/80 dark:text-amber-200/75 mt-0.5">Draft architecture &amp; sprint notes</p>
              </div>
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  <CheckSquare className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                  <span>Review weekly sprint</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <FolderOpen className="w-3 h-3 text-violet-500" />
                  <span>Research folders</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <a
              href="https://keep.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-xs sm:text-sm transition-colors shadow-md shadow-blue-600/20"
            >
              <span>Open TonyGists Keep</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              keep.tonygists.name.ng
            </span>
          </div>
        </motion.article>

        {/* 4. TonyGists App Store — Medium Featured Card */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 shadow-sm hover:shadow-xl transition-shadow flex flex-col justify-between gap-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-7 space-y-3 text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-600/10 dark:bg-violet-500/15 flex items-center justify-center text-violet-600 dark:text-violet-400">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-violet-600 dark:text-violet-400 font-semibold">
                    Digital Tools &amp; Apps
                  </p>
                  <h3 className="font-display font-extrabold text-xl text-slate-950 dark:text-white">
                    TonyGists App Store
                  </h3>
                </div>
              </div>
              <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
                Official Android Builds &amp; Utility Software
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Download verified TonyGists Android packages, educational study companions, and productivity utilities from our central software catalog.
              </p>
            </div>

            {/* Custom App Store Showcase UI Illustration */}
            <div
              aria-hidden="true"
              className="sm:col-span-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2 text-left"
            >
              <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center">
                    TG
                  </span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Mobile Apps</span>
                </div>
                <Download className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              </div>
              <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-teal-600/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                    <Shield className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Official Packages</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">APK</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <a
              href="https://appstore.tonygists.name.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-display font-bold text-xs sm:text-sm transition-colors shadow-md shadow-violet-600/20"
            >
              <span>Explore App Store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              appstore.tonygists.name.ng
            </span>
          </div>
        </motion.article>

        {/* 5. TonyGists Forms — Featured Platform Card */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 shadow-sm hover:shadow-xl transition-shadow flex flex-col justify-between gap-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3 text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#6C35D9]/10 dark:bg-[#6C35D9]/15 flex items-center justify-center text-[#6C35D9] dark:text-[#B494FF]">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#6C35D9] dark:text-[#B494FF] font-semibold">
                    Digital Tools &amp; Productivity
                  </p>
                  <h3 className="font-display font-extrabold text-xl sm:text-2xl text-slate-950 dark:text-white">
                    TonyGists Forms
                  </h3>
                </div>
              </div>
              <p className="font-display font-bold text-sm sm:text-base text-slate-800 dark:text-slate-200">
                Online Forms, Surveys &amp; Registrations
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Create, manage, distribute and collect online forms, registrations, surveys and responses with ease.
              </p>
            </div>

            {/* Custom Forms Builder UI Illustration */}
            <div
              aria-hidden="true"
              className="lg:col-span-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5 text-left"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-[#6C35D9] dark:text-[#B494FF]" />
                  Event Registration Form
                </span>
                <span className="text-[#6C35D9] dark:text-[#B494FF]">Live</span>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Custom Fields &amp; Surveys</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Structured Responses</span>
                <span className="text-[11px] font-mono text-[#6C35D9] dark:text-[#B494FF] flex items-center gap-1">
                  <BarChart3 className="w-3 h-3" /> Exportable
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <a
              href="https://forms.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C35D9] hover:bg-[#5927BC] text-white font-display font-bold text-xs sm:text-sm transition-colors shadow-md shadow-[#6C35D9]/20"
            >
              <span>Visit Platform</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">
              forms.tonygists.name.ng
            </span>
          </div>
        </motion.article>
      </div>
    </section>
  );
};
