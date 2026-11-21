import React, { useState } from 'react';
import { 
  Sparkles, 
  Search, 
  Filter, 
  ArrowRight, 
  Check, 
  Eye, 
  Wand2, 
  ShieldCheck, 
  Layers, 
  HelpCircle, 
  FileText, 
  ChevronRight, 
  Star, 
  CheckCircle2, 
  Grid, 
  Zap, 
  X,
  Lock,
  Globe,
  LayoutDashboard,
  LogOut
} from 'lucide-react';
import { FormTemplate, FormCategory, UserProfile } from '../../types';
import { BUILTIN_TEMPLATES, FORM_CATEGORIES } from '../../lib/templatesDb';

interface LandingPageViewProps {
  onSelectTemplate: (template: FormTemplate) => void;
  onOpenAiGenerator: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onNavigateDashboard: () => void;
  currentUser: UserProfile | null;
  onLogout?: () => void;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onSelectTemplate,
  onOpenAiGenerator,
  onOpenAuth,
  onNavigateDashboard,
  currentUser,
  onLogout
}) => {
  const [activeTab, setActiveTab] = useState<'home' | 'templates' | 'pricing' | 'about' | 'faq'>('home');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewTemplate, setPreviewTemplate] = useState<FormTemplate | null>(null);

  // Filter templates
  const filteredTemplates = BUILTIN_TEMPLATES.filter((tpl) => {
    const matchesCat = selectedCategory === 'All' || tpl.category === selectedCategory;
    const matchesSearch = searchQuery === '' || 
      tpl.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tpl.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tpl.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-purple-500 selection:text-white">
      
      {/* Top Main Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          
          {/* Logo Brand */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('home')}>
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-700 via-indigo-600 to-purple-800 text-white flex items-center justify-center font-black text-lg shadow-md shadow-purple-900/20">
              TF
            </div>
            <div>
              <span className="font-black text-lg text-slate-900 dark:text-white tracking-tight flex items-center gap-1">
                Tonygists <span className="text-purple-600 dark:text-purple-400">Forms</span>
              </span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block -mt-1">
                Enterprise Platform
              </span>
            </div>
          </div>

          {/* Nav Items */}
          <nav className="hidden md:flex items-center gap-1 font-semibold text-xs text-slate-600 dark:text-slate-300">
            <button
              onClick={() => setActiveTab('home')}
              className={`px-3 py-2 rounded-xl transition-colors ${activeTab === 'home' ? 'text-purple-600 font-bold bg-purple-50 dark:bg-purple-950/50' : 'hover:text-purple-600'}`}
            >
              Home
            </button>
            <button
              onClick={() => setActiveTab('templates')}
              className={`px-3 py-2 rounded-xl transition-colors ${activeTab === 'templates' ? 'text-purple-600 font-bold bg-purple-50 dark:bg-purple-950/50' : 'hover:text-purple-600'}`}
            >
              160+ Templates
            </button>
            <button
              onClick={() => setActiveTab('pricing')}
              className={`px-3 py-2 rounded-xl transition-colors ${activeTab === 'pricing' ? 'text-purple-600 font-bold bg-purple-50 dark:bg-purple-950/50' : 'hover:text-purple-600'}`}
            >
              Pricing
            </button>
            <a
              href="/about"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl transition-colors hover:text-purple-600 flex items-center gap-1"
            >
              <span>About</span>
            </a>
            <a
              href="/faq"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl transition-colors hover:text-purple-600 flex items-center gap-1"
            >
              <span>Help & FAQ</span>
            </a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenAiGenerator}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-bold text-xs border border-purple-300 dark:border-purple-800 hover:bg-purple-200 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" /> AI Generator
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={onNavigateDashboard}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold text-xs shadow-md hover:from-purple-700 transition-all flex items-center gap-1.5"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
                </button>
                {onLogout && (
                  <button
                    onClick={onLogout}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
                    title="Log Out of Tonygists Forms"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={() => onOpenAuth('login')}
                  className="px-3.5 py-2 rounded-xl text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Sign In
                </button>
                <button
                  onClick={() => onOpenAuth('register')}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-900/20 transition-all"
                >
                  Get Started Free
                </button>
              </>
            )}
          </div>

        </div>
      </header>

      {/* Hero Section on Home */}
      {activeTab === 'home' && (
        <section className="relative overflow-hidden py-16 sm:py-24 bg-gradient-to-b from-purple-50/60 via-slate-50 to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-6">
            
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 text-xs font-extrabold border border-purple-200 dark:border-purple-800 shadow-sm">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span>Next-Gen Enterprise Form Builder</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-900 dark:text-white max-w-4xl mx-auto leading-tight">
              Build Smart, High-Converting Online Forms in <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-800">Seconds</span>
            </h1>

            <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg max-w-2xl mx-auto font-medium">
              Create school admissions, patient registrations, job applications, church memberships, and surveys with AI generation or 160+ templates.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={onOpenAiGenerator}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 text-white font-black text-sm shadow-xl shadow-purple-900/30 hover:scale-105 transition-all flex items-center gap-2"
              >
                <Wand2 className="w-4 h-4 text-yellow-300" /> Build with AI Assistant
              </button>
              <button
                onClick={() => setActiveTab('templates')}
                className="px-6 py-3.5 rounded-2xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm border border-slate-300 dark:border-slate-700 hover:bg-slate-50 transition-all flex items-center gap-2 shadow-sm"
              >
                <Grid className="w-4 h-4 text-purple-600" /> Browse 160+ Templates
              </button>
            </div>

            {/* Quick feature callouts */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto pt-10 text-left">
              {[
                { title: 'Passport Capture', desc: 'Camera, cropping & rotation', icon: CameraIcon },
                { title: 'Digital Signatures', desc: 'Touch pad draw & save', icon: PenToolIcon },
                { title: 'Native Date/Time', desc: 'Instant calendar & clock', icon: CalendarIcon },
                { title: 'AI Architect', desc: 'Natural language forms', icon: Sparkles }
              ].map((item, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 shrink-0">
                    <item.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">{item.title}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </section>
      )}

      {/* Templates Gallery Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        
        {/* Gallery Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <span className="text-xs font-black text-purple-600 dark:text-purple-400 uppercase tracking-widest block mb-1">
              Professional Library
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              160+ Ready-To-Use Form Templates
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Select any template to preview or start customizing immediately.
            </p>
          </div>

          {/* Search bar */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search school, hospital, job..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-600"
            />
          </div>
        </div>

        {/* Categories Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
              selectedCategory === 'All'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-900/20'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-purple-300'
            }`}
          >
            All Categories ({BUILTIN_TEMPLATES.length})
          </button>
          {FORM_CATEGORIES.map((cat) => {
            const count = BUILTIN_TEMPLATES.filter(t => t.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-900/20'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-purple-300'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.slice(0, 18).map((tpl) => (
            <div
              key={tpl.id}
              className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-800 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-extrabold uppercase tracking-wide border border-purple-200 dark:border-purple-800">
                    {tpl.category}
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {tpl.questions.length} questions
                  </span>
                </div>

                <h3 className="font-extrabold text-slate-900 dark:text-white text-base group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors line-clamp-1">
                  {tpl.title}
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {tpl.description}
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  onClick={() => setPreviewTemplate(tpl)}
                  className="px-3 py-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  onClick={() => onSelectTemplate(tpl)}
                  className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm flex items-center gap-1"
                >
                  Use Template <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

      </section>

      {/* Template Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-xl border border-slate-200 dark:border-slate-800 overflow-hidden my-8">
            <div className="bg-gradient-to-r from-purple-700 to-indigo-700 p-6 text-white relative">
              <button
                onClick={() => setPreviewTemplate(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="text-[10px] font-bold uppercase tracking-widest text-purple-200 bg-white/20 px-2.5 py-0.5 rounded-full">
                {previewTemplate.category} Template
              </span>
              <h2 className="text-2xl font-black mt-2">{previewTemplate.title}</h2>
              <p className="text-xs text-purple-100 mt-1">{previewTemplate.description}</p>
            </div>

            <div className="p-6 space-y-4 max-h-96 overflow-y-auto">
              <span className="text-xs font-bold text-slate-500 uppercase">
                Questions Included ({previewTemplate.questions.length}):
              </span>
              <div className="space-y-2">
                {previewTemplate.questions.map((q, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs">
                    <span className="font-bold text-slate-800 dark:text-white">
                      {idx + 1}. {q.title}
                    </span>
                    <span className="text-slate-400 capitalize block text-[11px]">
                      Type: {q.type.replace('_', ' ')} {q.required && '• Required'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                onClick={() => setPreviewTemplate(null)}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 font-bold text-xs"
              >
                Close Preview
              </button>
              <button
                onClick={() => {
                  onSelectTemplate(previewTemplate);
                  setPreviewTemplate(null);
                }}
                className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md"
              >
                Use This Template
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10 mt-20">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500 space-y-2">
          <p className="font-bold text-slate-700 dark:text-slate-300">
            Tonygists Forms — Enterprise Online Form Builder
          </p>
          <p>© 2026 Tonygists Forms. All rights reserved.</p>
          <div className="flex items-center justify-center space-x-4 pt-2">
            <a href="/about" target="_blank" rel="noopener noreferrer" className="hover:text-purple-600 transition-colors">About</a>
            <span>•</span>
            <a href="/faq" target="_blank" rel="noopener noreferrer" className="hover:text-purple-600 transition-colors">FAQ</a>
            <span>•</span>
            <a href="/forms" className="hover:text-purple-600 transition-colors">Form Dashboard</a>
          </div>
        </div>
      </footer>

    </div>
  );
};

// Helper icons
function CameraIcon(props: any) { return <span className="font-black text-xs">📷</span>; }
function PenToolIcon(props: any) { return <span className="font-black text-xs">✍️</span>; }
function CalendarIcon(props: any) { return <span className="font-black text-xs">📅</span>; }
