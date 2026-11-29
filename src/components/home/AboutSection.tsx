import React from 'react';
import {
  Sparkles,
  Zap,
  Network,
  Layers,
  Globe,
  RefreshCw,
  GraduationCap,
  Briefcase,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

interface AboutSectionProps {
  onOpenAbout: () => void;
  onExploreServices: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({
  onOpenAbout,
  onExploreServices,
}) => {
  const highlights = [
    {
      title: 'Innovation',
      description:
        'Practical web, mobile, and assessment software shaped around real challenges faced by creators, schools, and growing teams.',
      icon: Sparkles,
      accent: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10',
    },
    {
      title: 'Productivity',
      description:
        'Focused tools for structured notes, communication, workforce coordination, and examination workflows without bloated overhead.',
      icon: Zap,
      accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10',
    },
    {
      title: 'Connectivity',
      description:
        'Every platform sits inside one coherent TonyGists gateway so users move smoothly between learning, work, and collaboration.',
      icon: Network,
      accent: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10',
    },
  ];

  const pillars = [
    {
      title: 'Multiple Digital Solutions',
      description:
        'Communication, note-taking, CBT testing, workforce management, and copyright documentation under one umbrella.',
      icon: Layers,
    },
    {
      title: 'Connected Technology Ecosystem',
      description:
        'Consistent navigation and unified access across subdomain platforms at tonygists.name.ng.',
      icon: Network,
    },
    {
      title: 'Accessible Platforms',
      description:
        'Clean, responsive interfaces built to work smoothly across mobile phones, tablets, laptops, and desktop browsers.',
      icon: Globe,
    },
    {
      title: 'Continuous Innovation',
      description:
        'Ongoing engineering updates, editorial technology guides, and practical tools refined over time.',
      icon: RefreshCw,
    },
    {
      title: 'Productivity-Focused Tools',
      description:
        'Designed to help individuals capture ideas, collaborate clearly, and coordinate teams with less friction.',
      icon: CheckCircle2,
    },
    {
      title: 'Educational and Business Solutions',
      description:
        'Purpose-built software supporting schools, researchers, independent creators, and modern organizations.',
      icon: GraduationCap,
    },
  ];

  return (
    <div className="space-y-16">
      {/* Section 5: About TonyGists */}
      <section
        id="about-ecosystem"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6"
      >
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-10 lg:p-12 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5 text-left">
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
                About TonyGists
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-950 dark:text-white tracking-tight leading-tight">
                A Growing Digital Ecosystem Built for Everyday Innovation
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                TonyGists is an umbrella technology ecosystem created by Tony Odijie to bring essential communication, productivity, educational testing, workforce administration, and creative documentation tools together in one unified hub.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  <span>Read Full Story</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onExploreServices}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Custom Tech Services</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 p-5 text-left space-y-3"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.accent}`}
                      aria-hidden="true"
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-extrabold text-base text-slate-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Why Explore TonyGists? */}
      <section
        id="why-tonygists"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="text-left max-w-2xl space-y-2 mb-8">
          <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF]">
            Why Explore TonyGists?
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#10152B] dark:text-white tracking-tight">
            Built for clarity, reliability, and practical value
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Whether you need digital collaboration, organized study workflows, school examination tools, or administrative infrastructure, every TonyGists service focuses on usability.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200/90 dark:border-slate-800 p-6 text-left space-y-3 shadow-xs hover:border-[#315BFF]/50 dark:hover:border-[#315BFF]/50 transition-colors"
              >
                <div
                  className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-[#315BFF]/15 text-[#315BFF] dark:text-[#7FA0FF] flex items-center justify-center"
                  aria-hidden="true"
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-base text-slate-950 dark:text-white">
                  {pillar.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
