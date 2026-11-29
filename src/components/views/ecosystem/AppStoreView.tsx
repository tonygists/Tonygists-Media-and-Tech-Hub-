import React from 'react';
import {
  Smartphone,
  Download,
  ShieldCheck,
  ExternalLink,
  ArrowRight,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { AppStorePhoneMockup } from '../../ecosystem/PlatformMockups';

interface AppStoreViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const AppStoreView: React.FC<AppStoreViewProps> = ({ setTab }) => {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists App Store & Downloads"
        title="Discover Apps Designed for Everyday Life."
        subtitle="Explore verified TonyGists Android builds, educational utilities, and curated productivity software from one official distribution center."
        accent="purple"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'App Store' },
        ]}
        actions={
          <>
            <a
              href="https://appstore.tonygists.name.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#6C35D9] hover:bg-[#5927BC] text-white font-display font-bold text-sm shadow-lg shadow-[#6C35D9]/20 transition-colors"
            >
              <span>Explore App Store</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => setTab('downloads')}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Browse Applications</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        }
        aside={<AppStorePhoneMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-10 text-left">
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: Smartphone,
              title: 'Mobile-First Utilities',
              desc: 'Download Android application packages tailored for study readiness, daily note-taking, and ecosystem tools.',
              accent: 'text-[#6C35D9] bg-[#F5F3FF] dark:bg-[#6C35D9]/15',
            },
            {
              icon: ShieldCheck,
              title: 'Official Distribution Source',
              desc: 'Access releases published directly at appstore.tonygists.name.ng without relying on unverified third-party mirrors.',
              accent: 'text-[#11B7A4] bg-teal-50 dark:bg-[#11B7A4]/15',
            },
            {
              icon: Download,
              title: 'Clear Version Notes',
              desc: 'Review release summaries, platform compatibility notes, and direct install instructions before downloading.',
              accent: 'text-[#315BFF] bg-[#EFF6FF] dark:bg-[#315BFF]/15',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 space-y-3 shadow-xs"
              >
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-display font-extrabold text-lg text-[#10152B] dark:text-white">
                  {card.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.desc}
                </p>
              </div>
            );
          })}
        </section>

        <section className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h3 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
              Looking for desktop software or offline CBT builds?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Browse the Software Downloads hub and Applications Directory inside TonyGists for additional installers and web products.
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> Android APK packages
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" /> Desktop study companions
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setTab('downloads')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Software Downloads</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('products')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white font-display font-bold text-xs cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Products Directory</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
