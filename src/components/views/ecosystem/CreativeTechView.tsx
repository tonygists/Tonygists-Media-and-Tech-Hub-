import React from 'react';
import {
  ShieldCheck,
  Code2,
  ExternalLink,
  ArrowRight,
  FileCheck2,
  Info,
  Layers,
  Globe,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { CopyrightCertificateMockup } from '../../ecosystem/PlatformMockups';

interface CreativeTechViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const CreativeTechView: React.FC<CreativeTechViewProps> = ({ setTab }) => {
  const handleCopyrightOpen = () => {
    setTab('copyright-verify');
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState(null, '', '/copyright/');
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Creative & Technology"
        title="Creative Ideas. Digital Innovation."
        subtitle="Protect your original creative records through independent documentation and explore software architecture, systems, and web platforms engineered by Tony Odijie."
        accent="purple"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Creative & Tech' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={handleCopyrightOpen}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#6C35D9] hover:bg-[#5927BC] text-white font-display font-bold text-sm shadow-lg shadow-[#6C35D9]/20 transition-colors cursor-pointer"
            >
              <span>Register Your Work</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="https://www.tonyodijie.com.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors"
            >
              <span>Tony Odijie Portfolio</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </>
        }
        aside={<CopyrightCertificateMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-8 text-left">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
          {/* 1. TonyGists Copyright */}
          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#6C35D9]/12 text-[#6C35D9] dark:text-[#B494FF] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#6C35D9] dark:text-[#B494FF] font-semibold">
                Independent Documentation &amp; Verification
              </p>
              <h2 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                TonyGists Copyright
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-[#6C35D9] dark:text-[#B494FF]">
                Certificate of Copyright Registration and Record of Claim — Issued by Tonygists.
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                An independent copyright documentation and verification service helping authors, developers, musicians, and creators timestamp work records and verify authenticity publicly.
              </p>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-4 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <Info className="w-4 h-4 text-[#6C35D9] shrink-0 mt-0.5" />
                <span>
                  Legal Notice: Records documented on TonyGists Copyright represent an independent private record of claim issued by Tonygists and are not a government copyright office filing.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCopyrightOpen}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C35D9] hover:bg-[#5927BC] text-white font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Register Your Work</span>
              </button>
              <button
                type="button"
                onClick={handleCopyrightOpen}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Verify Certificate ID</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>

          {/* 2. Tony Odijie Portfolio */}
          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#F59A23]/12 text-[#D67D0D] dark:text-[#F59A23] flex items-center justify-center">
                <Code2 className="w-6 h-6" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#D67D0D] dark:text-[#F59A23] font-semibold">
                Software Architecture &amp; Builds &middot; tonyodijie.com.ng
              </p>
              <h2 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                Tony Odijie Portfolio
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Explore production web applications, institutional portals, UI/UX engineering systems, and software builds created by founder Tony Odijie.
              </p>
              <ul className="space-y-2 pt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#F59A23] shrink-0" />
                  <span>Full-stack platforms &amp; cloud architecture case studies</span>
                </li>
                <li className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#F59A23] shrink-0" />
                  <span>School systems, SaaS hubs &amp; public utility interfaces</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <a
                href="https://www.tonyodijie.com.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F59A23] hover:bg-[#DC8614] text-white font-display font-bold text-xs transition-colors"
              >
                <span>Visit Portfolio Website</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setTab('portfolio')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>View Built-In Showcase</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
