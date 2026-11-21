import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  ArrowLeft, 
  ExternalLink, 
  Share2, 
  Copy, 
  Check, 
  Heart, 
  AlertTriangle, 
  Lock, 
  UserX, 
  Sparkles, 
  ShieldAlert, 
  HelpCircle, 
  FileText, 
  Scale, 
  RefreshCw, 
  Compass, 
  Send,
  MessageSquare,
  Globe,
  CheckCircle2,
  ChevronRight,
  BookOpen,
  Printer,
  Search,
  Settings,
  Edit3,
  Award
} from 'lucide-react';
import { onSnapshot, collection } from '../../lib/firestoreMock';
const db = null;
import { fetchCommunityGuidelines, DEFAULT_COMMUNITY_GUIDELINES } from '../../lib/db';
import { CommunityGuidelineSection } from '../../types';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';

interface CommunityGuidelinesViewProps {
  isDarkMode: boolean;
  onBack?: () => void;
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
  isAdmin?: boolean;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Heart,
  ShieldCheck,
  AlertTriangle,
  UserX,
  Lock,
  CheckCircle2,
  FileText,
  ShieldAlert,
  Sparkles,
  Compass,
  HelpCircle,
  Scale,
  RefreshCw,
  Globe,
  Award
};

export const CommunityGuidelinesView: React.FC<CommunityGuidelinesViewProps> = ({
  isDarkMode,
  onBack,
  setTab,
  isAdmin = false
}) => {
  const [guidelines, setGuidelines] = useState<CommunityGuidelineSection[]>(DEFAULT_COMMUNITY_GUIDELINES);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('section-1');
  const [showShareModal, setShowShareModal] = useState(false);

  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/community-guidelines` : 'https://tonygists.name.ng/community-guidelines';

  useEffect(() => {
    // Set Document Title and Meta tags
    document.title = "Community Guidelines | Tonygists";
    
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', 'Community Guidelines for Tonygists.name.ng. Learn our community standards for safety, respect, authenticity, privacy, responsible AI use, and enforcement.');

    // Scroll to top on page load
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Initial load
    fetchCommunityGuidelines().then(data => {
      if (data && data.length > 0) {
        setGuidelines(data);
      }
      setLoading(false);
    }).catch(() => setLoading(false));


  }, []);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(pageUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleBackClick = () => {
    if (onBack) {
      onBack();
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      setTab('home');
    }
  };

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      const yOffset = -90; // account for sticky header
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  const filteredGuidelines = guidelines.filter(item => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      (item.summary && item.summary.toLowerCase().includes(q)) ||
      (item.bullets && item.bullets.some(b => b.toLowerCase().includes(q)))
    );
  });

  return (
    <div className={`min-h-screen ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'} pb-24 transition-colors duration-300`}>
      
      {/* Top Breadcrumb & Action Bar */}
      <div className={`border-b ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'} sticky top-20 z-30 backdrop-blur-md`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Back & Breadcrumb */}
          <div className="flex items-center space-x-3">
            <button
              onClick={handleBackClick}
              id="community-guidelines-back-btn"
              className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold font-mono transition-all cursor-pointer ${
                isDarkMode 
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div className="hidden sm:flex items-center space-x-1 text-xs text-slate-400 font-mono">
              <button onClick={() => setTab('home')} className="hover:text-rose-500 cursor-pointer">Home</button>
              <ChevronRight className="w-3 h-3 text-slate-500" />
              <button onClick={() => setTab('info-hub')} className="hover:text-rose-500 cursor-pointer">Policies</button>
              <ChevronRight className="w-3 h-3 text-slate-500" />
              <span className="text-slate-200 dark:text-slate-300 font-bold truncate">Community Guidelines</span>
            </div>
          </div>

          {/* Quick Action Tools: Admin Edit, Share, Open in New Tab, Copy URL */}
          <div className="flex items-center space-x-2">
            {isAdmin && (
              <button
                onClick={() => setTab('dashboard', 'community_guidelines')}
                id="guidelines-admin-edit-btn"
                title="Edit Community Guidelines in Admin Section"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold font-mono transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                <span>Admin Edit</span>
              </button>
            )}

            <a
              href="/community-guidelines"
              target="_blank"
              rel="noopener noreferrer"
              title="Open Community Guidelines in a New Browser Tab"
              id="guidelines-open-new-tab-btn"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-xs font-semibold font-mono transition-all cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Open in New Tab</span>
            </a>

            <button
              onClick={handleCopyLink}
              title="Copy page link"
              id="guidelines-copy-link-btn"
              className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold font-mono transition-all cursor-pointer ${
                isDarkMode 
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
              }`}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>

            <button
              onClick={() => setShowShareModal(true)}
              title="Share Guidelines"
              id="guidelines-share-btn"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold font-mono shadow-sm transition-all cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>

            <button
              onClick={handlePrint}
              title="Print document"
              className={`hidden md:inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-mono transition-all cursor-pointer ${
                isDarkMode ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Layout Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        
        {/* Header Hero Banner */}
        <div className={`relative rounded-3xl p-6 sm:p-10 md:p-12 mb-10 overflow-hidden border shadow-xl transition-all ${
          isDarkMode 
            ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border-slate-800 shadow-slate-950/60' 
            : 'bg-gradient-to-br from-rose-50/70 via-white to-blue-50/70 border-slate-200 shadow-slate-900/5'
        }`}>
          <div className="relative z-10 max-w-4xl">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 font-mono text-xs font-bold uppercase tracking-widest mb-4">
              <ShieldCheck className="w-4 h-4 text-rose-500" />
              <span>Safety, Ethics & Platform Trust</span>
            </div>
            
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black font-display tracking-tight text-slate-900 dark:text-white mb-3">
              Community Guidelines
            </h1>

            <p className="text-sm sm:text-base font-mono font-bold text-rose-600 dark:text-rose-400 mb-6">
              Community Guidelines for Tonygists.name.ng
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-700 dark:text-slate-300 font-mono text-xs font-medium">
                <FileText className="w-3.5 h-3.5 text-blue-500" />
                <span><strong>Effective Date:</strong> August 2026</span>
              </div>
              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-700 dark:text-slate-300 font-mono text-xs font-medium">
                <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                <span>{guidelines.length} Documented Sections</span>
              </div>
              {isAdmin && (
                <button
                  onClick={() => setTab('dashboard', 'community_guidelines')}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-xs font-bold hover:bg-amber-500/30 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-amber-400" />
                  <span>Admin: Manage, Edit or Add Rules</span>
                </button>
              )}
            </div>
          </div>

          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 pointer-events-none hidden lg:flex items-center justify-end pr-8">
            <ShieldCheck className="w-72 h-72 text-rose-500" />
          </div>
        </div>

        {/* Content & Quick Navigator Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Quick Table of Contents Sticky Sidebar (lg:col-span-4) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-36 space-y-6 order-2 lg:order-1">
            <div className={`rounded-2xl p-5 border shadow-sm ${
              isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800/40">
                <div className="flex items-center space-x-2">
                  <BookOpen className="w-4 h-4 text-rose-500" />
                  <h2 className="font-display font-bold text-sm tracking-wide uppercase">Table of Contents</h2>
                </div>
                <span className="text-[11px] font-mono text-slate-400">{guidelines.length} Sections</span>
              </div>

              {/* Search guidelines */}
              <div className="relative mb-3">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search guidelines..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-8 pr-3 py-1.5 text-xs font-mono rounded-xl border outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-800 text-white focus:border-rose-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-rose-500'
                  }`}
                />
              </div>

              <nav className="space-y-1 max-h-[60vh] overflow-y-auto pr-1 text-xs font-mono">
                {guidelines.map((sec) => {
                  const Icon = ICON_MAP[sec.iconName || 'ShieldCheck'] || ShieldCheck;
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => scrollToSection(sec.id)}
                      className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-rose-600 text-white font-bold shadow-sm'
                          : isDarkMode 
                            ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60' 
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {sec.num}
                      </span>
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{sec.title}</span>
                    </button>
                  );
                })}
              </nav>

              {isAdmin && (
                <div className="mt-4 pt-3 border-t border-slate-800/40">
                  <button
                    onClick={() => setTab('dashboard', 'community_guidelines')}
                    className="w-full py-2 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-mono font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Open Admin Guidelines Editor</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Contact Box */}
            <div className={`rounded-2xl p-5 border shadow-sm space-y-3 ${
              isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <h3 className="font-display font-bold text-xs uppercase tracking-wider text-rose-500 flex items-center space-x-1.5">
                <HelpCircle className="w-4 h-4" />
                <span>Need Support or Report?</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Notice a violation or need guidance on community rules? Contact our compliance desk.
              </p>
              <div className="space-y-1.5 text-xs font-mono">
                <p className="text-slate-300"><strong>Support Email:</strong></p>
                <a href="mailto:tonygiststv@tonygistsmail.name.ng" className="text-rose-500 hover:underline block truncate font-bold">
                  tonygiststv@tonygistsmail.name.ng
                </a>
                <p className="text-slate-300 pt-1"><strong>General Inquiries:</strong></p>
                <a href="mailto:tony@tonygists.name.ng" className="text-blue-400 hover:underline block truncate font-bold">
                  tony@tonygists.name.ng
                </a>
              </div>
            </div>
          </aside>

          {/* Main Guidelines Body Column (lg:col-span-8) */}
          <main className="lg:col-span-8 space-y-8 order-1 lg:order-2">
            
            {filteredGuidelines.length === 0 ? (
              <div className={`p-8 rounded-3xl border text-center ${
                isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}>
                <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                <p className="font-bold text-sm">No guideline sections found matching "{searchQuery}".</p>
                <button
                  onClick={() => setSearchQuery('')}
                  className="mt-3 px-4 py-1.5 rounded-xl bg-rose-600 text-white font-mono text-xs font-bold"
                >
                  Clear Filter
                </button>
              </div>
            ) : (
              filteredGuidelines.map((sec) => {
                const Icon = ICON_MAP[sec.iconName || 'ShieldCheck'] || ShieldCheck;
                const isSpecial = sec.num === 15 || sec.num === '15' || sec.isHighlighted;

                return (
                  <section
                    key={sec.id}
                    id={sec.id}
                    className={`p-6 sm:p-8 rounded-3xl border transition-all scroll-mt-28 ${
                      isSpecial
                        ? isDarkMode
                          ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border-rose-500/30 shadow-lg'
                          : 'bg-gradient-to-br from-rose-50/80 via-white to-blue-50/80 border-rose-200 shadow-sm'
                        : isDarkMode
                          ? 'bg-slate-900/70 border-slate-800 hover:border-slate-700/80 shadow-md'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-start space-x-3">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold font-mono text-sm shrink-0 shadow ${
                          isSpecial
                            ? 'bg-gradient-to-br from-rose-600 to-blue-600 text-white'
                            : 'bg-rose-600/15 text-rose-500 border border-rose-500/30'
                        }`}>
                          {sec.num}
                        </div>
                        <div>
                          <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                            <span>{sec.num}. {sec.title}</span>
                          </h2>
                          {sec.summary && (
                            <p className="text-xs text-rose-500 font-mono mt-0.5">{sec.summary}</p>
                          )}
                        </div>
                      </div>

                      <div className="w-8 h-8 rounded-xl bg-slate-800/40 flex items-center justify-center text-slate-400 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed space-y-4 pl-0 sm:pl-11">
                      {/* Detailed Write-Up */}
                      <SafeHtmlEmbedRenderer 
                        html={sec.content}
                        className="font-sans"
                      />

                      {/* Bullet points if any */}
                      {sec.bullets && sec.bullets.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <ul className="space-y-1.5 text-xs sm:text-sm font-sans list-none">
                            {sec.bullets.map((bullet, bIdx) => (
                              <li key={bIdx} className="flex items-start space-x-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 mt-2"></span>
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </section>
                );
              })
            )}

            {/* Bottom Navigation & Share Actions */}
            <div className={`p-6 rounded-3xl border flex flex-col sm:flex-row items-center justify-between gap-4 ${
              isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <button
                onClick={handleBackClick}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold font-mono text-xs flex items-center justify-center space-x-2 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Previous Page</span>
              </button>

              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <a
                  href="/community-guidelines"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-initial px-4 py-3 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 font-semibold font-mono text-xs flex items-center justify-center space-x-1.5 transition-all text-center"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open in New Tab</span>
                </a>
                <button
                  onClick={handleCopyLink}
                  className="flex-1 sm:flex-initial px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold font-mono text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer shadow"
                >
                  {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedLink ? 'Link Copied' : 'Share Guidelines'}</span>
                </button>
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className={`w-full max-w-md rounded-3xl p-6 border shadow-2xl space-y-5 ${
            isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/40">
              <div className="flex items-center space-x-2">
                <Share2 className="w-5 h-5 text-rose-500" />
                <h3 className="font-display font-bold text-lg">Share Community Guidelines</h3>
              </div>
              <button
                onClick={() => setShowShareModal(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed font-mono">
              Share Tonygists Community Guidelines across your social channels or copy the direct permanent link.
            </p>

            <div className="flex items-center space-x-2 p-2 rounded-xl bg-slate-950/50 border border-slate-800">
              <input
                type="text"
                readOnly
                value={pageUrl}
                className="w-full bg-transparent text-xs font-mono text-slate-300 outline-none px-2"
              />
              <button
                onClick={handleCopyLink}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-bold shrink-0 cursor-pointer flex items-center space-x-1"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono font-bold">
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent('Read the official Community Guidelines for Tonygists.name.ng')}&url=${encodeURIComponent(pageUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center space-x-2 transition-colors"
              >
                <span>Share on X / Twitter</span>
              </a>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Tonygists Community Guidelines: ${pageUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 flex items-center justify-center space-x-2 transition-colors"
              >
                <span>Share on WhatsApp</span>
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 flex items-center justify-center space-x-2 transition-colors"
              >
                <span>Share on Facebook</span>
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent('Tonygists Community Guidelines')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 text-sky-400 border border-sky-500/30 flex items-center justify-center space-x-2 transition-colors"
              >
                <span>Share on Telegram</span>
              </a>
            </div>

            <div className="pt-2">
              <a
                href="/community-guidelines"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs font-bold flex items-center justify-center space-x-1.5 transition-all text-center"
              >
                <span>Open in Standalone New Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
