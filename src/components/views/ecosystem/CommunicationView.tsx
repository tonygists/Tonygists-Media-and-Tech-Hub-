import React from 'react';
import {
  Video,
  Mail,
  PhoneCall,
  ExternalLink,
  ArrowRight,
  Users,
  ShieldCheck,
  MonitorUp,
  Globe,
  Check,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';
import { TalkioMockup } from '../../ecosystem/PlatformMockups';

interface CommunicationViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const CommunicationView: React.FC<CommunicationViewProps> = ({ setTab }) => {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Communication Suite"
        title="Communication Without Boundaries."
        subtitle="Connect teams, classrooms, clients, and communities through reliable browser video meetings, dedicated webmail, and instant call rooms."
        accent="electric"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Communication' },
        ]}
        actions={
          <>
            <a
              href="https://talkio.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-sm shadow-lg shadow-[#315BFF]/20 transition-colors"
            >
              <span>Start a Meeting</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="https://talkio.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#10152B] dark:text-white border border-slate-200 dark:border-slate-700 font-display font-bold text-sm transition-colors"
            >
              <span>Join a Meeting</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </>
        }
        aside={<TalkioMockup />}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-12">
        {/* Highlight: TonyGists Talkio */}
        <section className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-10 shadow-xs text-left">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                <Video className="w-4 h-4" />
                <span>TonyGists Talkio &middot; talkio.tonygists.name.ng</span>
              </div>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#10152B] dark:text-white">
                Connect. Communicate. Collaborate.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                TonyGists Talkio powers structured video conferencing and online collaboration rooms for teams, educators, project groups, and organizations—directly from your browser.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  { icon: MonitorUp, label: 'Screen sharing & live presentations' },
                  { icon: Users, label: 'Organized multi-participant rooms' },
                  { icon: Globe, label: 'Accessible browser-first links' },
                  { icon: ShieldCheck, label: 'Dedicated room controls for hosts' },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.label} className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      <Icon className="w-4 h-4 text-[#315BFF] shrink-0" />
                      <span>{feat.label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="pt-3 flex flex-wrap gap-3">
                <a
                  href="https://talkio.tonygists.name.ng"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-xs sm:text-sm transition-colors"
                >
                  <span>Launch TonyGists Talkio</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#EFF6FF] dark:bg-slate-900/90 border border-[#315BFF]/20 p-6 space-y-3">
              <p className="text-xs font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                Built For Real Sessions
              </p>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#11B7A4] shrink-0 mt-0.5" />
                  <span>Daily team check-ins and remote standups</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#11B7A4] shrink-0 mt-0.5" />
                  <span>Online lectures, tutoring, and mentorship calls</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#11B7A4] shrink-0 mt-0.5" />
                  <span>Client onboarding and technical reviews</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Mail & Quick Video Call Comparison Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#10B981]/12 text-[#059669] dark:text-[#10B981] flex items-center justify-center">
                <Mail className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#059669] dark:text-[#10B981] font-semibold">
                Dedicated Webmail
              </p>
              <h3 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                TonyGists Mail
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                A dedicated webmail workspace at <span className="font-mono text-xs">tonygistsmail.name.ng</span> built for reliable inbox workflows, organizational communication, and clean daily correspondence.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <a
                href="https://www.tonygistsmail.name.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white font-display font-bold text-xs transition-colors"
              >
                <span>Open TonyGists Mail</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setTab('tonygists-mail')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Learn More</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>

          <article className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6 shadow-xs">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#315BFF]/12 text-[#315BFF] dark:text-[#7FA0FF] flex items-center justify-center">
                <PhoneCall className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                Lightweight Instant Calls
              </p>
              <h3 className="font-display font-extrabold text-2xl text-[#10152B] dark:text-white">
                TonyGists Video Call
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Complementing Talkio&apos;s multi-team rooms, TonyGists Video Call at <span className="font-mono text-xs">videocall.tonygists.name.ng</span> offers a fast, lightweight browser utility for one-click direct check-ins and quick voice/video rooms.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <a
                href="https://videocall.tonygists.name.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-xs transition-colors"
              >
                <span>Open Video Call</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setTab('contact')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Request Setup Help</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        </section>
      </div>
    </div>
  );
};
