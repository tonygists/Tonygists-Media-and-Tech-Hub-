import React from 'react';
import {
  Users,
  Building2,
  CalendarCheck,
  ClipboardList,
  Shield,
  FolderKanban,
  UserCheck,
  Briefcase,
  LineChart,
  Layers,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { AdminPortalMockup } from '../../ecosystem/PlatformMockups';

interface BusinessSolutionsViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const BusinessSolutionsView: React.FC<BusinessSolutionsViewProps> = ({ setTab }) => {
  const hrCapabilities = [
    { icon: Users, title: 'Employee Profiles', desc: 'Maintain structured personnel records and contact information in one central database.' },
    { icon: UserCheck, title: 'Staff Directory', desc: 'Find team members quickly by unit, title, role, or organizational branch.' },
    { icon: CalendarCheck, title: 'Attendance Tracking', desc: 'Monitor daily attendance records and work-shift logs clearly across teams.' },
    { icon: ClipboardList, title: 'Leave Management', desc: 'Process leave requests, approvals, and time-off balances transparently.' },
    { icon: Building2, title: 'Department Structure', desc: 'Organize teams, schools, and business units into clean reporting lines.' },
    { icon: Shield, title: 'Administrative Oversight', desc: 'Give leadership clear visibility into operational staffing status.' },
    { icon: Layers, title: 'Organization Records', desc: 'Keep employment documentation and administrative milestones accessible.' },
    { icon: Briefcase, title: 'Role Management', desc: 'Assign responsibilities, access tiers, and team supervision cleanly.' },
    { icon: FolderKanban, title: 'Workforce Coordination', desc: 'Align staff scheduling and unit operations without scattered spreadsheets.' },
    { icon: LineChart, title: 'Productivity Management', desc: 'Track operational readiness and support stronger team accountability.' },
  ];

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Business & Enterprise Solutions"
        title="Technology for Smarter Organizations."
        subtitle="Empowering institutions, schools, and growing enterprises with centralized workforce administration, HR coordination, and custom software solutions."
        accent="orange"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Business Solutions' },
        ]}
        actions={
          <>
            <a
              href="https://hrm.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F59A23] hover:bg-[#DC8614] text-white font-display font-bold text-sm shadow-lg shadow-[#F59A23]/20 transition-colors"
            >
              <span>Open Admin Portal</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="#admin-portal-capabilities"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors"
            >
              <span>Explore Admin Portal</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </>
        }
        aside={<AdminPortalMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-12 text-left">
        {/* Main HR Portal Overview */}
        <section
          id="admin-portal-capabilities"
          className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-10 shadow-xs space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D67D0D] dark:text-[#F59A23] font-semibold">
                TonyGists Admin Portal &middot; hrm.tonygists.name.ng
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#10152B] dark:text-white">
                Smarter Workforce Management. Better Organizations.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Designed for growing teams, academic institutions, and modern companies seeking structured staff administration without bloated setup.
              </p>
            </div>
            <a
              href="https://hrm.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#10152B] hover:bg-[#315BFF] dark:bg-[#315BFF] text-white font-display font-bold text-xs transition-colors w-fit shrink-0"
            >
              <span>Launch Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {hrCapabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-5 space-y-2.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#F59A23]/12 text-[#D67D0D] dark:text-[#F59A23] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-display font-bold text-sm text-[#10152B] dark:text-white">
                    {cap.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {cap.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Custom Enterprise Services CTA */}
        <section className="rounded-3xl bg-[#10152B] text-white p-8 sm:p-10 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#F59A23]">
              Tailored Business Engineering
            </p>
            <h3 className="font-display font-extrabold text-2xl sm:text-3xl">
              Need custom deployment or enterprise web engineering?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Combine TonyGists Admin Portal with custom web platforms, school portals, or payment workflows configured around your organization.
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#11B7A4]" /> Dedicated deployment guidance
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#11B7A4]" /> Direct technical support
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setTab('services')}
              className="px-5 py-3 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Explore Tech Services
            </button>
            <button
              type="button"
              onClick={() => setTab('contact')}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Contact Team
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
