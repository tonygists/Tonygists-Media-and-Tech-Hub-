import React from 'react';
import {
  StickyNote,
  CheckSquare,
  FolderOpen,
  ExternalLink,
  ArrowRight,
  Layers,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { KeepMockup } from '../../ecosystem/PlatformMockups';

interface ProductivityViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const ProductivityView: React.FC<ProductivityViewProps> = ({ setTab }) => {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Productivity Suite"
        title="Organize Your Digital Life."
        subtitle="Capture thoughts fast, manage structured checklists, organize folders, and run lightweight workflow tools built to keep your day clear."
        accent="electric"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Productivity' },
        ]}
        actions={
          <>
            <a
              href="https://keep.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-sm shadow-lg shadow-[#315BFF]/20 transition-colors"
            >
              <span>Open TonyGists Keep</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => setTab('products')}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Explore All Apps</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        }
        aside={<KeepMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-12 text-left">
        {/* Highlight: TonyGists Keep */}
        <section className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-10 shadow-xs space-y-8">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
              Featured Workspace &middot; keep.tonygists.name.ng
            </p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#10152B] dark:text-white">
              Your Ideas. Your Notes. Your Digital Memory.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              TonyGists Keep eliminates clutter so students, engineers, writers, and teams can capture drafts, organize research bookmarks, and track daily checklists across devices.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: StickyNote,
                title: 'Fast Note Capture',
                desc: 'Jot down lecture points, meeting takeaways, and quick drafts cleanly without heavy formatting friction.',
                color: 'text-[#315BFF] bg-[#EFF6FF] dark:bg-[#315BFF]/15',
              },
              {
                icon: CheckSquare,
                title: 'Interactive Checklists',
                desc: 'Turn scattered reminders into clear step-by-step action items for projects, study plans, and sprints.',
                color: 'text-[#11B7A4] bg-teal-50 dark:bg-[#11B7A4]/15',
              },
              {
                icon: FolderOpen,
                title: 'Color & Folder Clarity',
                desc: 'Group notes by topic, coursework, or personal workflow using clean categories and visual labels.',
                color: 'text-[#6C35D9] bg-[#F5F3FF] dark:bg-[#6C35D9]/15',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-6 space-y-3"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-base text-[#10152B] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Connected Productivity & Digital Tools */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-[#6C35D9]/12 text-[#6C35D9] dark:text-[#B494FF] flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#10152B] dark:text-white">
              TonyGists Applications Directory
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Browse web utilities, educational tools, and software offerings maintained across the TonyGists catalog.
            </p>
            <button
              type="button"
              onClick={() => setTab('products')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C35D9] hover:bg-[#5927BC] text-white font-display font-bold text-xs transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Browse TonyGists Apps</span>
            </button>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-[#F59A23]/12 text-[#D67D0D] dark:text-[#F59A23] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#10152B] dark:text-white">
              Custom Workflow Engineering
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Need a tailored internal tool, web workspace, or utility app built for your school or organization? Partner with TonyGists Services.
            </p>
            <button
              type="button"
              onClick={() => setTab('services')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#10152B] hover:bg-[#315BFF] dark:bg-[#315BFF] text-white font-display font-bold text-xs transition-colors cursor-pointer"
            >
              <span>View Tech Services</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
