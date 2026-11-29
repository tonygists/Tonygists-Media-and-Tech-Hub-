import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronDown,
  HelpCircle,
  MessageSquare,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { PageHeader } from '../../common/PageHeader';

interface SupportViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

type SupportCategory =
  | 'All Topics'
  | 'General'
  | 'Apps & Downloads'
  | 'Communication'
  | 'Education'
  | 'Business Solutions'
  | 'Account & Access';

interface FaqEntry {
  id: string;
  category: Exclude<SupportCategory, 'All Topics'>;
  question: string;
  answer: string;
  linkLabel?: string;
  linkTab?: string;
  externalUrl?: string;
}

const SUPPORT_CATEGORIES: SupportCategory[] = [
  'All Topics',
  'General',
  'Apps & Downloads',
  'Communication',
  'Education',
  'Business Solutions',
  'Account & Access',
];

const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'faq-what-is-tonygists',
    category: 'General',
    question: 'What is the TonyGists digital ecosystem?',
    answer:
      'TonyGists is an integrated technology ecosystem at tonygists.name.ng connecting communication platforms (Talkio, Mail, Video Call), productivity tools (Keep), educational solutions (Smart Test Hub and Research Assistance), workforce administration (Admin Portal), creative documentation (TonyGists Copyright), and software distribution (App Store).',
    linkLabel: 'Explore About TonyGists',
    linkTab: 'about',
  },
  {
    id: 'faq-contact-support',
    category: 'General',
    question: 'How do I contact the TonyGists support team for a specific service?',
    answer:
      'Visit our Contact page and select the exact TonyGists platform or service you are enquiring about in the dropdown. You can also reach our support desk directly via email or WhatsApp.',
    linkLabel: 'Open Contact Form',
    linkTab: 'contact',
  },
  {
    id: 'faq-appstore-install',
    category: 'Apps & Downloads',
    question: 'Where can I download official TonyGists Android and utility apps?',
    answer:
      'Official releases are listed on TonyGists App Store (appstore.tonygists.name.ng) as well as our Software Downloads hub. Always download packages directly from tonygists.name.ng subdomains to verify integrity.',
    linkLabel: 'Open App Store Hub',
    linkTab: 'app-store',
  },
  {
    id: 'faq-keep-usage',
    category: 'Apps & Downloads',
    question: 'What is TonyGists Keep designed for?',
    answer:
      'TonyGists Keep (keep.tonygists.name.ng) helps individuals and students capture quick notes, manage interactive checklists, save important reference links, and organize folders without distraction.',
    linkLabel: 'Open TonyGists Keep',
    externalUrl: 'https://keep.tonygists.name.ng',
  },
  {
    id: 'faq-talkio-vs-videocall',
    category: 'Communication',
    question: 'What is the difference between TonyGists Talkio and TonyGists Video Call?',
    answer:
      'TonyGists Talkio (talkio.tonygists.name.ng) is built for structured team meetings, classes, screen sharing, and multi-participant collaboration rooms. TonyGists Video Call (videocall.tonygists.name.ng) provides a lightweight browser call link utility for quick one-click check-ins.',
    linkLabel: 'Explore Communication Suite',
    linkTab: 'communication',
  },
  {
    id: 'faq-mail-access',
    category: 'Communication',
    question: 'How do I open TonyGists Mail?',
    answer:
      'You can access TonyGists Mail directly at tonygistsmail.name.ng or view service overview details from the Communication page and Services menu.',
    linkLabel: 'View TonyGists Mail Overview',
    linkTab: 'tonygists-mail',
  },
  {
    id: 'faq-smart-test-hub',
    category: 'Education',
    question: 'How can schools or learners use TonyGists Smart Test Hub?',
    answer:
      'Smart Test Hub (sth.tonygists.name.ng) supports timed computer-based exams, structured question banks, and automated scoring reports for schools, training centers, and practice readiness.',
    linkLabel: 'Explore Education Solutions',
    linkTab: 'education',
  },
  {
    id: 'faq-research-ethics',
    category: 'Education',
    question: 'Does Research & Assignment Assistance guarantee specific academic grades?',
    answer:
      'No. TonyGists Research & Assignment Assistance provides structured topic planning, citation style formatting help, and study clarity support. Outcomes depend on your own institutional submission and evaluation.',
    linkLabel: 'Open Research Portal',
    linkTab: 'research',
  },
  {
    id: 'faq-admin-portal',
    category: 'Business Solutions',
    question: 'What capabilities are included in TonyGists Admin Portal?',
    answer:
      'TonyGists Admin Portal (hrm.tonygists.name.ng) centralizes employee profiles, staff directories, attendance tracking, leave approvals, department trees, role tracking, and organizational oversight.',
    linkLabel: 'Explore Business Solutions',
    linkTab: 'business',
  },
  {
    id: 'faq-copyright-legal',
    category: 'Business Solutions',
    question: 'Is a TonyGists Copyright Certificate a government-issued registration?',
    answer:
      'No. TonyGists Copyright issues an independent "Certificate of Copyright Registration and Record of Claim — Issued by Tonygists" as a private timestamped documentation and verification record. It is not a government copyright office filing.',
    linkLabel: 'Open Copyright Verification',
    linkTab: 'copyright-verify',
  },
  {
    id: 'faq-account-access',
    category: 'Account & Access',
    question: 'Do I need one single login for every external subdomain tool?',
    answer:
      'Each specialized subdomain platform (such as Mail, Talkio, Keep, Admin Portal, or Smart Test Hub) maintains its own dedicated workspace interface for reliability and focus. Use the Explore navigation or Ecosystem Search (Ctrl+K) to jump directly to any platform.',
    linkLabel: 'Ask Access Support',
    linkTab: 'contact',
  },
];

export const SupportView: React.FC<SupportViewProps> = ({ setTab }) => {
  const [selectedCategory, setSelectedCategory] = useState<SupportCategory>('All Topics');
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>('faq-what-is-tonygists');

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FAQ_ENTRIES.filter((entry) => {
      const catMatch = selectedCategory === 'All Topics' || entry.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        entry.question.toLowerCase().includes(q) ||
        entry.answer.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-[#10152B] dark:text-slate-100 pb-20">
      <PageHeader
        eyebrow="TonyGists Help & Support Center"
        title="How Can We Help?"
        subtitle="Find clear answers across TonyGists communication platforms, productivity apps, educational tools, business solutions, and copyright verification."
        accent="electric"
        breadcrumbs={[
          { label: 'Home', onClick: () => setTab('home') },
          { label: 'Help & Support' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setTab('contact')}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-sm shadow-lg shadow-[#315BFF]/20 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Contact Support Team</span>
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-8 text-left">
        {/* Search & Category Tabs */}
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search help articles and questions..."
              className="w-full rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 py-3.5 pl-11 pr-4 text-sm text-[#10152B] dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#315BFF]/30 focus:border-[#315BFF]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {SUPPORT_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-display font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#10152B] text-white border-[#10152B] dark:bg-[#315BFF] dark:border-[#315BFF]'
                      : 'bg-white dark:bg-[#10152B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accordion FAQ List */}
        <div className="space-y-3">
          {filteredFaqs.length > 0 ? (
            filteredFaqs.map((entry) => {
              const isOpen = openFaqId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : entry.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                        {entry.category}
                      </span>
                      <p className="font-display font-bold text-sm sm:text-base text-[#10152B] dark:text-white">
                        {entry.question}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#315BFF]' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-6 pb-5 pt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {entry.answer}
                      </p>
                      {entry.linkLabel && (
                        entry.externalUrl ? (
                          <a
                            href={entry.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:underline"
                          >
                            <span>{entry.linkLabel}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : entry.linkTab ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTab(entry.linkTab!);
                              if (entry.linkTab === 'copyright-verify' && window.history) {
                                window.history.pushState(null, '', '/copyright/');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:underline cursor-pointer"
                          >
                            <span>{entry.linkLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : null
                      )}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
              <HelpCircle className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="font-display font-bold text-base text-[#10152B] dark:text-white">
                No questions matched "{searchQuery}"
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All Topics');
                  setSearchQuery('');
                }}
                className="text-xs font-bold text-[#315BFF] hover:underline cursor-pointer"
              >
                Reset search &amp; filters
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
