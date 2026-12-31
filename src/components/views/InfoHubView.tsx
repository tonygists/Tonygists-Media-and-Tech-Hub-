import React, { useState, useEffect } from 'react';
import { 
  Shield, FileText, AlertTriangle, Cookie, PenTool, 
  Eye, HelpCircle, Map, ExternalLink, MessageSquare, 
  Phone, Mail, Check, ChevronRight, Home, ArrowLeft,
  BookOpen, Download, Cpu, Award, FileSpreadsheet, Send, Info,
  CheckCircle, RefreshCw, Scale
} from 'lucide-react';
import { saveInquiry, fetchInfoPages, fetchSiteSettings } from '../../lib/db';
import { InfoPage, SiteSettings } from '../../types';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';

interface InfoHubViewProps {
  isDarkMode: boolean;
  initialSubTab?: string | null;
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const InfoHubView: React.FC<InfoHubViewProps> = ({ isDarkMode, initialSubTab, setTab }) => {
  const [activeSubTab, setActiveSubTab] = useState<string>('privacy');
  const [infoPages, setInfoPages] = useState<InfoPage[]>([]);
  const [loadingPages, setLoadingPages] = useState<boolean>(true);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  
  // Contact state in support tab
  const [supportData, setSupportData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function loadInfoPages() {
      try {
        const pages = await fetchInfoPages();
        setInfoPages(pages);
        try {
          const settings = await fetchSiteSettings();
          setSiteSettings(settings);
        } catch (settingsErr) {
          console.error("Failed to load site settings inside InfoHubView:", settingsErr);
        }
      } catch (err) {
        console.error("Failed to load info pages from cloud db:", err);
      } finally {
        setLoadingPages(false);
      }
    }
    loadInfoPages();
  }, []);

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (!loadingPages && infoPages.length > 0) {
      const activeExists = infoPages.some(p => p.id === activeSubTab) || activeSubTab === 'sitemap';
      if (!activeExists) {
        setActiveSubTab(infoPages[0]?.id || 'sitemap');
      }
    }
  }, [loadingPages, infoPages, activeSubTab]);

  const handleSubTabChange = (sub: string) => {
    setActiveSubTab(sub);
    let prettyPath = `/${sub}`;
    if (sub === 'cookies') prettyPath = '/cookie-policy';
    if (sub === 'editorial') prettyPath = '/editorial-policy';
    if (sub === 'dmca') prettyPath = '/copyright-policy';
    if (sub === 'corrections') prettyPath = '/corrections';
    if (sub === 'fact-checking') prettyPath = '/fact-checking';
    if (sub === 'accessibility') prettyPath = '/accessibility';
    window.history.pushState(null, '', prettyPath);
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!supportData.name || !supportData.email || !supportData.message) {
      setErrorMsg("Please fill in your name, email address, and inquiry details.");
      return;
    }
    setIsSubmitting(true);
    try {
      await saveInquiry({
        name: supportData.name,
        email: supportData.email,
        phone: '',
        subject: `[SUPPORT HUB] ${supportData.subject || 'General Assistance'}`,
        message: supportData.message
      });
      setSuccessMsg("Support ticket recorded. Our technical coordinator will reply via email.");
      setSupportData({ name: '', email: '', subject: '', message: '' });
      setTimeout(() => setSuccessMsg(''), 7000);
    } catch {
      setErrorMsg("Unable to send support ticket right now. Please email tonygists@gmail.com directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatWhatsAppNumber = (num?: string): string => {
    if (!num) return '2347058016223';
    let clean = num.replace(/[^0-9]/g, '');
    if (!clean) return '2347058016223';
    if (clean.startsWith('234')) {
      let rest = clean.slice(3);
      if (rest.startsWith('0')) {
        rest = rest.slice(1);
      }
      return '234' + rest;
    }
    if (clean.startsWith('0')) {
      return '234' + clean.slice(1);
    }
    if (clean.length === 10) {
      return '234' + clean;
    }
    return clean;
  };

  const defaultItems = [
    { id: 'privacy', label: 'Privacy Policy', icon: Shield },
    { id: 'adsense-policy', label: 'AdSense & Advertising Disclosure', icon: Award },
    { id: 'about', label: 'About Us & Publisher Story', icon: Info },
    { id: 'contact', label: 'Contact Us & Editorial Office', icon: Mail },
    { id: 'terms', label: 'Terms and Conditions', icon: FileText },
    { id: 'editorial', label: 'Editorial Policy & Standards', icon: PenTool },
    { id: 'fact-checking', label: 'Fact-Checking Policy', icon: CheckCircle },
    { id: 'corrections', label: 'Corrections Policy', icon: RefreshCw },
    { id: 'disclaimer', label: 'Disclaimer Notice', icon: AlertTriangle },
    { id: 'cookies', label: 'Cookie Policy', icon: Cookie },
    { id: 'dmca', label: 'DMCA & Copyright Policy', icon: Scale },
    { id: 'accessibility', label: 'Accessibility Statement', icon: Eye },
    { id: 'support', label: 'Support & FAQs', icon: HelpCircle },
    { id: 'sitemap', label: 'Visual Sitemap', icon: Map }
  ];

  const iconMap: Record<string, any> = {
    about: Info,
    contact: Mail,
    privacy: Shield,
    terms: FileText,
    'adsense-policy': Award,
    editorial: PenTool,
    'fact-checking': CheckCircle,
    corrections: RefreshCw,
    disclaimer: AlertTriangle,
    cookies: Cookie,
    dmca: Scale,
    accessibility: Eye,
    support: HelpCircle,
    sitemap: Map
  };

  const menuItems: { id: string; label: string; icon: any }[] = [];
  if (loadingPages) {
    menuItems.push(...defaultItems);
  } else {
    infoPages.forEach(p => {
      menuItems.push({
        id: p.id,
        label: p.title,
        icon: iconMap[p.id] || FileText
      });
    });
    if (!menuItems.some(item => item.id === 'sitemap')) {
      menuItems.push({
        id: 'sitemap',
        label: 'Visual Sitemap',
        icon: Map
      });
    }
  }

  const handleHomeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    setTab('home');
  };

  return (
    <div className="space-y-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fadeIn text-left">
      {/* Top Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <nav className="flex items-center space-x-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <a href="/" onClick={handleHomeClick} className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center space-x-1">
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </a>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-900 dark:text-white font-semibold">Information Hub</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-rose-600 dark:text-rose-400 font-mono font-bold capitalize">
            {menuItems.find(m => m.id === activeSubTab)?.label}
          </span>
        </nav>

        <a
          href="/"
          onClick={handleHomeClick}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-all w-fit shadow-sm cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </a>
      </div>

      {/* Main Hub Interface Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Side menu navigation - Desktop / Top Dropdown on mobile */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <h3 className="font-display font-bold text-xs text-slate-400 dark:text-slate-500 uppercase tracking-widest px-3 mb-4">
              Document Index
            </h3>
            
            {/* Desktop List */}
            <div className="hidden sm:flex flex-col space-y-1">
              {menuItems.map((item) => {
                const IconComponent = item.icon;
                const isSelected = activeSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSubTabChange(item.id)}
                    className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${
                      isSelected 
                        ? 'bg-rose-600 text-white shadow-md' 
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <IconComponent className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-slate-400 dark:text-slate-500'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Mobile Dropdown representation */}
            <div className="sm:hidden w-full">
              <label className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block mb-1 font-bold">Select Section</label>
              <select
                value={activeSubTab}
                onChange={(e) => handleSubTabChange(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                {menuItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Standalone Community Guidelines Link */}
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <a
                href="/community-guidelines"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    setTab('community-guidelines');
                  }
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-rose-500/10 to-blue-500/10 hover:from-rose-500/20 hover:to-blue-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs transition-all group"
              >
                <div className="flex items-center space-x-2">
                  <Shield className="w-4 h-4 text-rose-500" />
                  <span>Community Guidelines</span>
                </div>
                <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </a>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="font-display font-bold text-xs uppercase tracking-wide text-slate-900 dark:text-white">Quick Assistance</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Have any direct legal questions regarding our software licensing or custom service delivery contracts?
            </p>
            <div className="flex flex-col space-y-2 text-xs font-semibold">
              <a href="mailto:tonygists@gmail.com" className="flex items-center space-x-2 text-rose-600 dark:text-rose-400 hover:underline">
                <Mail className="w-3.5 h-3.5" />
                <span>tonygists@gmail.com</span>
              </a>
              <a href={`https://wa.me/${formatWhatsAppNumber(siteSettings?.whatsappNumber)}`} target="_blank" rel="noopener noreferrer" className="flex items-center space-x-2 text-rose-600 dark:text-rose-400 hover:underline">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp support line</span>
              </a>
            </div>
          </div>
        </div>

        {/* Right Side detailed contents viewport */}
        <div className="lg:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm min-h-[500px]">
          
          {infoPages.some(p => p.id === activeSubTab) ? (
            (() => {
              const dbPage = infoPages.find(p => p.id === activeSubTab)!;
              return (
                <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
                  <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60 text-left">
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">{dbPage.category || 'Policy / Help'}</span>
                    <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">{dbPage.title}</h2>
                    <p className="text-xs text-slate-400">Last updated: {dbPage.lastUpdated || 'June 21, 2026'}</p>
                  </div>

                  <div className="prose dark:prose-invert max-w-none text-left space-y-4 text-slate-600 dark:text-slate-300">
                    <SafeHtmlEmbedRenderer html={dbPage.content} />
                  </div>

                  {/* If active subtab is support, append the interactive form */}
                  {activeSubTab === 'support' && (
                    <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
                      <div className="bg-slate-50/50 dark:bg-slate-950/50 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-4">
                        <div className="space-y-1">
                          <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">Open A Support Ticket</h4>
                          <p className="text-xs text-slate-500">Need direct engineering assistance? Submit a ticket and our coordinator will respond.</p>
                        </div>

                        {successMsg ? (
                          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {successMsg}
                          </div>
                        ) : (
                          <form onSubmit={handleSupportSubmit} className="space-y-4 text-xs font-semibold">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <label className="text-slate-700 dark:text-slate-300">Name *</label>
                                <input 
                                  type="text" 
                                  required 
                                  value={supportData.name}
                                  onChange={(e) => setSupportData({...supportData, name: e.target.value})}
                                  placeholder="Your Name"
                                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-slate-700 dark:text-slate-300">Email *</label>
                                <input 
                                  type="email" 
                                  required 
                                  value={supportData.email}
                                  onChange={(e) => setSupportData({...supportData, email: e.target.value})}
                                  placeholder="you@example.com"
                                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-slate-700 dark:text-slate-300">Subject *</label>
                              <input 
                                type="text" 
                                required 
                                value={supportData.subject}
                                onChange={(e) => setSupportData({...supportData, subject: e.target.value})}
                                placeholder="e.g. Licensing activation failure"
                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-slate-700 dark:text-slate-300">Message *</label>
                              <textarea 
                                rows={4} 
                                required 
                                value={supportData.message}
                                onChange={(e) => setSupportData({...supportData, message: e.target.value})}
                                placeholder="Please write down technical details..."
                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                            <button 
                              type="submit" 
                              disabled={isSubmitting}
                              className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-md text-xs"
                            >
                              <Send className="w-4 h-4" />
                              <span>{isSubmitting ? 'Logging Ticket...' : 'Submit Support Ticket'}</span>
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  )}

                  {/* If active subtab is sitemap, append the visual links */}
                  {activeSubTab === 'sitemap' && (
                    <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                          <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                            <Home className="w-4 h-4 text-rose-500" />
                            <span>Primary Pages &amp; Author</span>
                          </h4>
                          <div className="flex flex-col space-y-2 text-xs font-semibold pl-4">
                            <button onClick={() => setTab('home')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Home (TonyGists Media &amp; Tech Hub)</button>
                            <button onClick={() => setTab('blog')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Editorial Articles &amp; Technology Guides</button>
                            <button onClick={() => setTab('author', 'tony-odijie')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Author Profile: Tony Odijie</button>
                            <button onClick={() => setTab('about')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; About Us</button>
                            <button onClick={() => setTab('contact')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Contact Us</button>
                            <button onClick={() => setTab('services')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Technology Consulting &amp; Services</button>
                            <button onClick={() => setTab('products')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Software &amp; Applications Directory</button>
                            <button onClick={() => setTab('portfolio')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">&bull; Case Studies Portfolio</button>
                          </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                          <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                            <BookOpen className="w-4 h-4 text-emerald-500" />
                            <span>8 Core Editorial Categories</span>
                          </h4>
                          <div className="flex flex-col space-y-2 text-xs font-semibold pl-4">
                            {[
                              'Technology and Innovation',
                              'Artificial Intelligence',
                              'Software Development',
                              'Cybersecurity',
                              'Mobile Applications',
                              'Digital Skills and Tutorials',
                              'Nigerian Technology and Business',
                              'Education and Digital Learning',
                            ].map((cat) => (
                              <button
                                key={cat}
                                onClick={() => {
                                  setTab('blog');
                                  window.dispatchEvent(new CustomEvent('tonygists:category', { detail: { category: cat } }));
                                }}
                                className="text-left text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                &bull; {cat}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                          <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                            <Cpu className="w-4 h-4 text-blue-500" />
                            <span>Tools &amp; Interactive Hubs</span>
                          </h4>
                          <div className="flex flex-col space-y-2 text-xs font-semibold pl-4">
                            <button onClick={() => setTab('smart-test-hub')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; Smart Test Hub (CBT Practice)</button>
                            <button onClick={() => setTab('downloads')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; Software &amp; APK Downloads</button>
                            <button onClick={() => setTab('tonygists-mail')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; TonyGists Mail Portal</button>
                            <button onClick={() => setTab('research')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; Technical Research &amp; Briefings</button>
                            <button onClick={() => setTab('certifications')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; Publisher &amp; Technical Certifications</button>
                            <button onClick={() => setTab('donations-payment')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">&bull; Donations &amp; Support Payments</button>
                          </div>
                        </div>

                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                          <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                            <Shield className="w-4 h-4 text-amber-500" />
                            <span>Legal, Trust &amp; Editorial Policies</span>
                          </h4>
                          <div className="flex flex-col space-y-2 text-xs font-semibold pl-4">
                            <button onClick={() => handleSubTabChange('privacy')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Privacy Policy</button>
                            <button onClick={() => handleSubTabChange('terms')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Terms and Conditions</button>
                            <button onClick={() => handleSubTabChange('editorial')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Editorial Policy</button>
                            <button onClick={() => handleSubTabChange('disclaimer')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Disclaimer</button>
                            <button onClick={() => handleSubTabChange('dmca')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Copyright &amp; DMCA Policy</button>
                            <button onClick={() => handleSubTabChange('corrections')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Corrections Policy</button>
                            <button onClick={() => handleSubTabChange('fact-checking')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Fact-Checking Policy</button>
                            <button onClick={() => handleSubTabChange('cookies')} className="text-left text-amber-600 dark:text-amber-400 hover:underline">&bull; Cookie Policy</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            <>
              {/* ==========================================
                  0. ABOUT US & PUBLISHER STORY
                  ========================================== */}
              {activeSubTab === 'about' && (
                <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
                  <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Company Overview</span>
                    <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">About Tonygists Media and Tech Hub</h2>
                    <p className="text-xs text-slate-400">Innovating Technology. Empowering People. Connecting Possibilities.</p>
                  </div>

                  <p>
                    <strong>Tonygists Media and Tech Hub</strong> (accessible at <code>https://www.tonygists.name.ng</code>) is a digital media, software engineering, and technology solutions company committed to developing innovative digital products, providing professional technology services, and delivering information-driven media experiences.
                  </p>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Core Focus Areas</h3>
                    <ul className="list-disc pl-5 space-y-2">
                      <li><strong>Software Engineering, Web &amp; Mobile Development:</strong> Practical websites, custom software, and Android applications built for individuals, businesses, and institutions.</li>
                      <li><strong>Educational Technology &amp; School Systems:</strong> Computer-Based Testing (CBT) platforms through Smart Test Hub, school management systems, and academic research support.</li>
                      <li><strong>Digital Media &amp; Technology Education:</strong> Original technology journalism, artificial intelligence analysis, software guides, cybersecurity briefings, and practical digital skills resources.</li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Editorial Leadership</h3>
                    <p>
                      Founded and edited by Nigerian technology entrepreneur and software engineer <a href="/author/tony-odijie" onClick={(e) => { if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); setTab('author', 'tony-odijie'); } }} className="font-bold text-rose-600 dark:text-rose-400 hover:underline">Tony Odijie</a>, every publication on Tonygists Media and Tech Hub undergoes editorial review, clear attribution, and ongoing accuracy maintenance.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. Direct Contact</h3>
                    <ul className="list-disc pl-5 space-y-1">
                      <li><strong>Email:</strong> tonygists@gmail.com</li>
                      <li><strong>Phone:</strong> +234 705 801 6223</li>
                      <li><strong>Official Website:</strong> https://www.tonygists.name.ng</li>
                      <li><strong>Operations Base:</strong> Lagos, Nigeria.</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* ==========================================
                  0.5. ADSENSE & ADVERTISING DISCLOSURE
                  ========================================== */}
              {activeSubTab === 'adsense-policy' && (
                <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
                  <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Compliance & Standards</span>
                    <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Google AdSense & Advertising Transparency Policy</h2>
                    <p className="text-xs text-slate-400">Published in accordance with Google Publisher Policies & FTC Guidelines</p>
                  </div>

                  <p>
                    At <strong>TonyGists Media & Tech Hub</strong>, we maintain complete transparency regarding our revenue models, display advertising, and reader privacy.
                  </p>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Google AdSense & Third-Party Advertising</h3>
                    <p>
                      This website uses <strong>Google AdSense</strong> to display relevant, family-safe advertisements to our visitors. Google AdSense utilizes cookies (including the DoubleClick DART cookie) to serve ads based on a user's prior visits to our website or other websites on the Internet.
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Users may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" className="text-rose-600 hover:underline">Google Ads Settings</a>.</li>
                      <li>Alternatively, users can opt out of third-party vendor's use of cookies for personalized advertising by visiting <a href="http://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" className="text-rose-600 hover:underline">aboutads.info</a>.</li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Strict Anti-Click-Fraud Commitment</h3>
                    <p>
                      TonyGists strictly enforces Google Publisher Policies:
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>We never encourage, coerce, or incentivize users to click on advertisement banners.</li>
                      <li>Ad placements are clearly labeled as "Advertisement" or "Sponsored" and kept visually distinct from main article content and navigation buttons.</li>
                      <li>We do not place ads near interactive controls, download triggers, or video playback buttons where accidental clicks could occur.</li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. Editorial Independence</h3>
                    <p>
                      Advertisers and Google AdSense inventory do not influence our editorial opinion, news reporting, or software software reviews. Sponsored posts or advertorials are explicitly flagged at the top of the article.
                    </p>
                  </div>
                </div>
              )}

              {/* ==========================================
                  1. PRIVACY POLICY
                  ========================================== */}
              {activeSubTab === 'privacy' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Secure Document</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Privacy Policy</h2>
                <p className="text-xs text-slate-400">Last updated: June 21, 2026 | Effective Globally</p>
              </div>

              <p>
                At <strong>TonyGists Media & Tech Hub</strong>, accessible from our official domains, one of our main priorities is the privacy of our visitors. This Privacy Policy document contains types of information that is collected and recorded by TonyGists and how we use it.
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Information We Collect</h3>
                <p>
                  The personal information that you are asked to provide, and the reasons why you are asked to provide it, will be made clear to you at the point we ask you to provide your personal information.
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Account Credentials:</strong> When you create or sign into an account, we collect basic profile details (name, email address, and profile image URL) protected through secure authentication and access-control measures.</li>
                  <li><strong>Support Tickets & Contact Forms:</strong> When you contact us directly or register support requests, we collect your name, email, phone number, and content of files/messages sent.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. How We Use Your Information</h3>
                <p>We use the information we collect in various ways, including to:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Provide, operate, and maintain our web applications.</li>
                  <li>Improve, personalize, and expand our CBT software and school portal services.</li>
                  <li>Understand and analyze how you interact with our online platform tools.</li>
                  <li>Develop new products, services, features, and functionality.</li>
                  <li>Communicate with you regarding technical support inquiries or software updates.</li>
                  <li>Send automatic transactional emails (e.g. invoice receipts).</li>
                  <li>Prevent fraudulent activities on result-checkers.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. Third-Party Integrations</h3>
                <p>
                  Our applications integrate with reliable third-party APIs. Each of these vendors maintains their own privacy regulations:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Advanced Security &amp; Account Protection:</strong> Your security and privacy are our priority. Our platform uses secure authentication and access-control measures to protect user accounts, safeguard information, and ensure that access is restricted to authorized individuals.</li>
                  <li><strong>Google AdSense:</strong> We display contextual educational and technology-related advertising. AdSense utilizes DoubleClick cookies to serve ads based on user history.</li>
                  <li><strong>WhatsApp Support Api:</strong> Used to offer direct instant messaging for order checkout.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">4. GDPR and CCPA Data Protection Rights</h3>
                <p>
                  We want to make sure you are fully aware of all of your data protection rights. Every user is entitled to the following:
                </p>
                <p>
                  The right to access, the right to rectification, the right to erasure, the right to restrict processing, and the right to data portability. If you make a request, we have one month to respond to you. Please contact us if you wish to exercise any of these.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              2. TERMS AND CONDITIONS
              ========================================== */}
          {activeSubTab === 'terms' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Secure Document</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Terms and Conditions</h2>
                <p className="text-xs text-slate-400">Last updated: June 21, 2026 | Effective Globally</p>
              </div>

              <p>
                Welcome to <strong>TonyGists Media & Tech Hub</strong>. These terms and conditions outline the rules and regulations for the use of our educational software applications, online portal tools, and content syndications.
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Software License Agreements</h3>
                <p>
                  All software code, script files, CBT examination modules, and result-checker portal packages downloaded or purchased from our Hub remain the intellectual property of TonyGists. We grant you a limited, non-transferable, single-instance license to execute the software solely within the registered school campus or personal machine specified at checkout.
                </p>
                <p>You must not:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Republish our binary code packages or scripts on other marketplaces.</li>
                  <li>Sell, rent, or sub-license the CBT engine software to unauthorized educational centers.</li>
                  <li>Decompile, reverse-engineer, or tamper with result-verification security keys.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Advertisement Bookings</h3>
                <p>
                  Any advertisement slots booked on our news portals or blog layouts must comply with global advertising standards. We reserve the absolute right to reject, suspend, or edit any media campaign containing deceptive links, adult content, unauthorized financial schemes, or defamatory materials.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">4. Governing Law</h3>
                <p>
                  These Terms and Conditions shall be governed by and construed in accordance with the laws of the Federal Republic of Nigeria, without giving effect to any principles of conflicts of law.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              3. DISCLAIMER
              ========================================== */}
          {activeSubTab === 'disclaimer' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Legal Disclaimer</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Disclaimer</h2>
                <p className="text-xs text-slate-400">Last updated: June 21, 2026 | Legal Clarifications</p>
              </div>

              <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl text-xs text-amber-800 dark:text-amber-300">
                <strong>Notice:</strong> Technical guides, tutorials, software summaries, and educational practice modules published on TonyGists are provided for general educational and informational purposes.
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Technical &amp; Educational Information</h3>
                <p>
                  While every article and tutorial is reviewed carefully prior to publication, technology frameworks, APIs, government education timetables, and cybersecurity practices evolve continuously. Always validate changes against official institutional portals before taking high-stakes actions.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Independent Publishing Status</h3>
                <p>
                  TonyGists is an independent media and software engineering publication. References to third-party platforms (such as JAMB, WAEC, Google, or hardware vendors) are strictly for editorial analysis and educational clarity and do not imply institutional endorsement.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. Software &amp; Practice Assessment Usage</h3>
                <p>
                  All practice CBT modules, downloads, and utilities on this site are provided on an &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; basis. Administrators deploying examination software should run full hardware dry-runs on their campus network ahead of scheduled assessments.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              4. COOKIE POLICY
              ========================================== */}
          {activeSubTab === 'cookies' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Device Storage</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Cookie Policy</h2>
                <p className="text-xs text-slate-400">Last updated: June 21, 2026 | User Cookies</p>
              </div>

              <p>
                This is the Cookie Policy for <strong>TonyGists Media & Tech Hub</strong>. Like most professional web services, we use cookies and local browser storage to optimize your experience.
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. What Are Cookies?</h3>
                <p>
                  Cookies are tiny files that are downloaded to your computer to improve your browsing experience. This page describes what information they gather, how we use it, and why we sometimes need to store these cookies. We will also share how you can prevent these cookies from being stored; however, this may downgrade or break certain elements of the application's functionality.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. How We Use Cookies & Storage</h3>
                <p>We utilize cookies and HTML5 LocalStorage for the following purposes:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Theme Preferences:</strong> We store your selected theme (dark mode or light mode) directly inside LocalStorage to maintain eye-safety preferences when navigating pages.</li>
                  <li><strong>User Session State:</strong> We store authorization tokens securely using protected session controls when logging into your registered account.</li>
                  <li><strong>Smart Test Hub States:</strong> The virtual JAMB and CBT exam practice hub stores temporary answers so that refreshing the page does not wipe out your exam progress.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. Third Party Cookies</h3>
                <p>In some special cases, we also use cookies provided by trusted third parties:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Google AdSense:</strong> Serves more relevant ads across the web and limits the number of times a given ad is shown to you.</li>
                  <li><strong>Google Analytics:</strong> Helps us compile traffic statistics regarding page duration, browser agents, and tech product checkouts.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">4. Disabling Cookies</h3>
                <p>
                  You can prevent the setting of cookies by adjusting the settings on your browser. Be aware that disabling cookies will affect the functionality of this and many other websites that you visit. Disabling cookies will usually result in also disabling certain functionality and features of this site.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              5. EDITORIAL POLICY
              ========================================== */}
          {activeSubTab === 'editorial' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Publishing Standards</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Editorial Policy</h2>
                <p className="text-xs text-slate-400">Last updated: June 21, 2026 | Integrity & Verification</p>
              </div>

              <p>
                As a prominent digital technology and educational news hub in West Africa, <strong>TonyGists</strong> holds a deep responsibility to deliver accurate, objective, and authenticated journalistic publications.
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Core Standards</h3>
                <p>Our editing desk adheres to four fundamental pillars of media integrity:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Accuracy:</strong> All technical reviews, software release notes, and educational policy changes are thoroughly cross-verified with official government portals or developer release feeds.</li>
                  <li><strong>Objectivity:</strong> Product reviews (e.g. data reselling scripts, VTU scripts, third-party hosting packages) are conducted without external financial bias. Paid promotions are clearly marked.</li>
                  <li><strong>Respect for Intellectual Property:</strong> We source illustrations and data references with proper licensing and attribution. We respect copyright limitations.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Correction & Rectification Protocol</h3>
                <p>
                  Despite strict editing protocols, mistakes may occur. If a reader or institution flags a factual error in our reporting or a miscalculation in our past question databases, our policy dictates that we verify the report and issue a correction note within 24 hours of notification.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">3. User-Generated Comments</h3>
                <p>
                  Our blog supports comments to encourage collaborative discussion. However, we strictly moderate submissions. Comments containing cyberbullying, hate speech, spam promotion links, or unauthorized personal contact numbers are immediately expunged from the server.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              6. ACCESSIBILITY STATEMENT
              ========================================== */}
          {activeSubTab === 'accessibility' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Universal Access</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Accessibility Statement</h2>
                <p className="text-xs text-slate-400">Conforming to WCAG 2.1 Guidelines</p>
              </div>

              <p>
                <strong>TonyGists Media & Tech Hub</strong> is committed to ensuring digital accessibility for people with disabilities. We are continually improving the user experience for everyone, and applying the relevant accessibility standards.
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">1. Measures Implemented</h3>
                <p>To ensure universal ease of navigation, we have integrated the following architectural features:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Semantic HTML:</strong> Proper use of headers, buttons, inputs, and section structures to facilitate compatibility with screen-reader software.</li>
                  <li><strong>Contrast Ratios:</strong> Colors have been mapped to satisfy WCAG AA contrast parameters, ensuring text remains highly legible against background containers.</li>
                  <li><strong>Keyboard Navigation:</strong> All primary interactive buttons, dropdowns, and test practice fields can be fully focused and toggled via standard keyboard arrows and spacebar triggers.</li>
                  <li><strong>Theme Control:</strong> Users can toggle dark mode seamlessly to alleviate visual strain in low-light environments.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">2. Feedback & Support</h3>
                <p>
                  We welcome your feedback on the accessibility of our tools. If you encounter any barriers while practicing JAMB past questions or navigating our software, please notify us immediately so we can refine our responsive elements.
                </p>
              </div>
            </div>
          )}

          {/* ==========================================
              7. SUPPORT & FAQS
              ========================================== */}
          {activeSubTab === 'support' && (
            <div className="space-y-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Helpdesk</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Support & FAQs</h2>
                <p className="text-xs text-slate-400">Technical documentation, guides, and contact ticket logging.</p>
              </div>

              {/* Direct Support & Inquiries Desk */}
              <div className="p-6 rounded-2xl bg-gradient-to-br from-rose-500/10 via-slate-900/5 to-blue-500/10 dark:from-rose-500/15 dark:via-slate-900/40 dark:to-blue-500/15 border border-rose-500/20 dark:border-rose-500/30 space-y-4 shadow-sm">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold text-xs shadow">
                    ✉️
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">Official Communication & Support Channels</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Reach our verified engineering coordinators and editorial management team directly.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <span className="text-[10px] font-mono uppercase font-bold text-rose-600 dark:text-rose-400 tracking-wider">Primary Editorial &amp; Support Email</span>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      <a href="mailto:tonygists@gmail.com" className="hover:underline text-rose-600 dark:text-rose-400">
                        tonygists@gmail.com
                      </a>
                    </p>
                    <p className="text-[11px] text-slate-400">Editorial inquiries, software licensing, and general assistance.</p>
                  </div>

                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <span className="text-[10px] font-mono uppercase font-bold text-blue-600 dark:text-blue-400 tracking-wider">WhatsApp Desk</span>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      <a href={`https://wa.me/${formatWhatsAppNumber(siteSettings?.whatsappNumber)}`} target="_blank" rel="noopener noreferrer" className="hover:underline text-blue-600 dark:text-blue-400">
                        +234 705 801 6223
                      </a>
                    </p>
                    <p className="text-[11px] text-slate-400">Direct project consultations and technical support.</p>
                  </div>
                </div>
              </div>

              {/* Support Form */}
              <div className="bg-slate-50/50 dark:bg-slate-950/50 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-4">
                <div className="space-y-1">
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">Open A Support Ticket</h4>
                  <p className="text-xs text-slate-500">Need direct engineering assistance? Submit a ticket and our coordinator will respond.</p>
                </div>

                {errorMsg && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {errorMsg}
                  </div>
                )}

                {successMsg ? (
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {successMsg}
                  </div>
                ) : (
                  <form onSubmit={handleSupportSubmit} className="space-y-4 text-xs font-semibold">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-slate-700 dark:text-slate-300">Name *</label>
                        <input 
                          type="text" 
                          required 
                          value={supportData.name}
                          onChange={(e) => setSupportData({...supportData, name: e.target.value})}
                          placeholder="Your Name"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-slate-700 dark:text-slate-300">Email *</label>
                        <input 
                          type="email" 
                          required 
                          value={supportData.email}
                          onChange={(e) => setSupportData({...supportData, email: e.target.value})}
                          placeholder="you@example.com"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-slate-700 dark:text-slate-300">Subject *</label>
                      <input 
                        type="text" 
                        required 
                        value={supportData.subject}
                        onChange={(e) => setSupportData({...supportData, subject: e.target.value})}
                        placeholder="e.g. Software license inquiry"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-slate-700 dark:text-slate-300">Message *</label>
                      <textarea 
                        rows={4} 
                        required 
                        value={supportData.message}
                        onChange={(e) => setSupportData({...supportData, message: e.target.value})}
                        placeholder="Please provide clear details of your inquiry..."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                    <button 
                      type="submit" 
                      disabled={isSubmitting}
                      className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-md text-xs"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSubmitting ? 'Logging Ticket...' : 'Submit Support Ticket'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* ==========================================
              8. VISUAL SITEMAP
              ========================================== */}
          {activeSubTab === 'sitemap' && (
            <div className="space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300 animate-fadeIn">
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800/60">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400 font-mono uppercase tracking-wider">Site Index</span>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">Visual Sitemap</h2>
                <p className="text-xs text-slate-400">Complete architectural layout and quick navigation tree of the TonyGists Tech Hub.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                {/* Section A */}
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                    <Home className="w-4.5 h-4.5 text-rose-500" />
                    <span>Primary Pages</span>
                  </h4>
                  <div className="flex flex-col space-y-2 text-xs font-semibold pl-6.5">
                    <button onClick={() => setTab('home')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; Main Home View
                    </button>
                    <button onClick={() => setTab('blog')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; News Blog Portal
                    </button>
                    <button onClick={() => setTab('services')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; Tech Consulting & Services
                    </button>
                    <button onClick={() => setTab('products')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; Software Products & CBT Suites
                    </button>
                    <button onClick={() => setTab('portfolio')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; Case Studies Portfolio
                    </button>
                    <button onClick={() => setTab('about')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; About Headquarters
                    </button>
                    <button onClick={() => setTab('contact')} className="text-left text-rose-600 dark:text-rose-400 hover:underline">
                      &bull; Contact Support Desk
                    </button>
                  </div>
                </div>

                {/* Section B */}
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                    <Cpu className="w-4.5 h-4.5 text-blue-500" />
                    <span>Educational & CBT Hubs</span>
                  </h4>
                  <div className="flex flex-col space-y-2 text-xs font-semibold pl-6.5">
                    <button onClick={() => setTab('smart-test-hub')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; Interactive Practice Test Hub (JAMB/WAEC)
                    </button>
                    <button onClick={() => setTab('downloads')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; CBT Licensing Downloads
                    </button>
                    <button onClick={() => setTab('research')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; Assignment & Academic Research summaries
                    </button>
                    <button onClick={() => setTab('certifications')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; TonyGists Professional Certifications
                    </button>
                    <button onClick={() => setTab('rss-feed')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; Syndicated RSS XML Feed Reader
                    </button>
                    <button onClick={() => setTab('advert-booking')} className="text-left text-blue-600 dark:text-blue-400 hover:underline">
                      &bull; Book News Advertisement Banners
                    </button>
                    <button onClick={() => setTab('tonygists-mail')} className="text-left text-emerald-600 dark:text-emerald-400 font-bold hover:underline">
                      &bull; TonyGists Mail Service
                    </button>
                  </div>
                </div>

                {/* Section C */}
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3 md:col-span-2">
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                    <Shield className="w-4.5 h-4.5 text-emerald-500" />
                    <span>Unified Information Hub</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold pl-6.5">
                    <button onClick={() => handleSubTabChange('privacy')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Privacy Policy
                    </button>
                    <button onClick={() => handleSubTabChange('terms')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Terms & Conditions
                    </button>
                    <button onClick={() => handleSubTabChange('disclaimer')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Disclaimer Notice
                    </button>
                    <button onClick={() => handleSubTabChange('cookies')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Cookie Statement
                    </button>
                    <button onClick={() => handleSubTabChange('editorial')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Editorial Guidelines
                    </button>
                    <button onClick={() => handleSubTabChange('accessibility')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Accessibility Standard
                    </button>
                    <button onClick={() => handleSubTabChange('support')} className="text-left text-emerald-600 dark:text-emerald-400 hover:underline">
                      &bull; Helpdesk & Contact Ticket
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          </>
          )}

        </div>

      </div>

    </div>
  );
};
