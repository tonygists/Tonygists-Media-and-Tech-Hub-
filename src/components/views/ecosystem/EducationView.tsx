import React from 'react';
import {
  GraduationCap,
  BookOpen,
  Clock,
  CheckCircle2,
  FileSearch,
  ExternalLink,
  ArrowRight,
  Award,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { SmartTestHubMockup } from '../../ecosystem/PlatformMockups';

interface EducationViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const EducationView: React.FC<EducationViewProps> = ({ setTab }) => {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Education & Learning"
        title="Learning. Practice. Progress."
        subtitle="Supporting schools, academies, instructors, and students with computer-based assessments and structured academic research guidance."
        accent="teal"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Education' },
        ]}
        actions={
          <>
            <a
              href="https://sth.tonygists.name.ng/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#11B7A4] hover:bg-[#0E9A8A] text-white font-display font-bold text-sm shadow-lg shadow-[#11B7A4]/20 transition-colors"
            >
              <span>Open Smart Test Hub</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => setTab('research')}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Research Assistance</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        }
        aside={<SmartTestHubMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-8 text-left">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
          {/* 1. Smart Test Hub */}
          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#11B7A4]/12 text-[#0E9384] dark:text-[#11B7A4] flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#0E9384] dark:text-[#11B7A4] font-semibold">
                Computer-Based Testing &middot; sth.tonygists.name.ng
              </p>
              <h2 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                TonyGists Smart Test Hub
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                A dedicated computer-based testing environment built for schools, training academies, and learners to run timed assessments, organize subject question banks, and review clear performance sheets.
              </p>
              <ul className="space-y-2 pt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#11B7A4] shrink-0" />
                  <span>Timed exam sessions and practice drills</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#11B7A4] shrink-0" />
                  <span>Automated grading and structured reporting</span>
                </li>
                <li className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#11B7A4] shrink-0" />
                  <span>Institution &amp; subject test bank organization</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <a
                href="https://sth.tonygists.name.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#11B7A4] hover:bg-[#0E9A8A] text-white font-display font-bold text-xs transition-colors"
              >
                <span>Open Smart Test Hub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setTab('smart-test-hub')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Suite Overview</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>

          {/* 2. Research & Assignment Assistance */}
          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#EC4899]/12 text-[#DB2777] dark:text-[#F472B6] flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#DB2777] dark:text-[#F472B6] font-semibold">
                Academic &amp; Study Support &middot; research.tonygists.name.ng
              </p>
              <h2 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                Research &amp; Assignment Assistance
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Structured study support, research outlining, citation style formatting, and topic clarity assistance designed to help students understand complex coursework responsibly.
              </p>
              <ul className="space-y-2 pt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <FileSearch className="w-4 h-4 text-[#EC4899] shrink-0" />
                  <span>Literature structuring &amp; research methodology guidance</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#EC4899] shrink-0" />
                  <span>APA, MLA, Harvard &amp; IEEE citation formatting help</span>
                </li>
                <li className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#EC4899] shrink-0" />
                  <span>Ethical academic support without grade guarantees</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('research')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EC4899] hover:bg-[#DB2777] text-white font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Open Research Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <a
                href="https://research.tonygists.name.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors"
              >
                <span>Direct Subdomain</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
