import React, { useState, useEffect } from 'react';
import { doc, getDoc, onSnapshot, updateDoc, setDoc } from '../../lib/firestoreMock';
const db = null;
import { SiteSettings, SitePage, PageCustomSection } from '../../types';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';
import { 
  RefreshCw, 
  Globe, 
  Wifi, 
  WifiOff, 
  Lock, 
  ShieldAlert, 
  EyeOff, 
  CheckCircle2, 
  ExternalLink,
  BookOpen,
  Cpu,
  Clock,
  Award,
  BarChart2,
  CheckSquare,
  ShieldCheck,
  Zap,
  Smartphone,
  Undo2,
  Copy,
  Check,
  Sparkles,
  Layers,
  HelpCircle,
  PlayCircle,
  Edit3,
  Plus,
  Trash2,
  Save,
  X,
  FileText
} from 'lucide-react';

interface SmartTestHubViewProps {
  isDarkMode: boolean;
  isAdmin: boolean;
  setTab?: (tab: string, itemId?: string | null, postId?: string | null) => void;
}

export const SmartTestHubView: React.FC<SmartTestHubViewProps> = ({ isDarkMode, isAdmin, setTab }) => {
  const [iframeLoading, setIframeLoading] = useState(true);
  const [sitePageData, setSitePageData] = useState<SitePage | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [viewMode, setViewMode] = useState<'overview' | 'interactive'>('overview');

  // Admin Quick Content Edit Modal State
  const [isEditContentModalOpen, setIsEditContentModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<SitePage>>({});
  const [editSections, setEditSections] = useState<PageCustomSection[]>([]);
  const [isSavingContent, setIsSavingContent] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // Default parameters
  const DEFAULT_PORTAL_URL = 'https://sth.tonygists.name.ng/';
  const DEFAULT_TITLE = 'Tonygists Smart Test Hub';
  const DEFAULT_DESC = 'Experience high-performance Computer-Based Testing (CBT), timed JAMB UTME & WAEC past questions simulations, instant score grading, and comprehensive performance analytics.';

  // Default fallback sections if none in database
  const DEFAULT_SECTIONS: PageCustomSection[] = [
    {
      id: 'feature-1',
      title: 'Authentic Exam Past Questions',
      content: 'Curated past questions covering JAMB UTME, WAEC, NECO, and Post-UTME across Sciences, Arts, and Commercial disciplines with verified answers and explanations.',
      iconName: 'CheckSquare'
    },
    {
      id: 'feature-2',
      title: 'Realistic Countdown Timer & Auto-Submit',
      content: 'Real-time countdown clocks, warning thresholds, and automatic submission protocols ensure students practice under true examination conditions.',
      iconName: 'Clock'
    },
    {
      id: 'feature-3',
      title: 'Instant Diagnostic Scorecards',
      content: 'Immediate grade computation, score breakdown by subject, and detailed solution reviews highlighting strengths and areas for revision.',
      iconName: 'BarChart2'
    },
    {
      id: 'feature-4',
      title: 'Kiosk Security & Anti-Cheat Engine',
      content: 'Prevents tab switching, blocks unauthorized keyboard shortcuts, and maintains examination integrity for testing centers and educational institutions.',
      iconName: 'ShieldCheck'
    },
    {
      id: 'feature-5',
      title: 'Offline School Intranet Resilience',
      content: 'Localized caching server architecture allows CBT centers to administer exams seamlessly even during intermittent regional ISP internet outages.',
      iconName: 'Zap'
    },
    {
      id: 'feature-6',
      title: 'Responsive Mobile & Desktop UI',
      content: 'Fully optimized for Android smartphones, tablets, laptops, and desktop computer labs with zero-latency navigation.',
      iconName: 'Smartphone'
    }
  ];

  // Load sitePages/smart-test-hub doc
  useEffect(() => {
    let active = true;
    const pageDocRef = doc(db, 'sitePages', 'smart-test-hub');
    getDoc(pageDocRef).then((snap) => {
      if (!active) return;
      if (snap.exists()) {
        const data = { pageId: snap.id, ...snap.data() } as SitePage;
        setSitePageData(data);
      } else {
        const defaultPage: SitePage = {
          pageId: 'smart-test-hub',
          pageName: DEFAULT_TITLE,
          title: DEFAULT_TITLE,
          slug: '/smart-test-hub',
          description: DEFAULT_DESC,
          externalUrl: DEFAULT_PORTAL_URL,
          buttonText: 'Open Smart Test Hub',
          featuredImage: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200',
          bannerImageUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200',
          openInNewTab: true,
          showOnHomepage: true,
          iframeEnabled: true,
          published: true,
          subtitle: 'Comprehensive CBT Examination Simulation & Instant Scoring Platform',
          customSections: DEFAULT_SECTIONS,
          updatedAt: new Date().toISOString(),
          updatedBy: 'admin',
          createdAt: new Date().toISOString()
        };
        setSitePageData(defaultPage);
      }
      setLoading(false);
    }).catch(() => {
      if (active) setLoading(false);
    });

    const settingsDocRef = doc(db, 'site_settings', 'main');
    getDoc(settingsDocRef).then((snap) => {
      if (active && snap.exists()) {
        setSiteSettings(snap.data() as SiteSettings);
      }
    }).catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const portalUrl = sitePageData?.externalUrl || DEFAULT_PORTAL_URL;
  const pageTitle = sitePageData?.title || sitePageData?.pageName || DEFAULT_TITLE;
  const pageSubtitle = sitePageData?.subtitle || 'Comprehensive CBT Examination Simulation & Instant Scoring Platform';
  const pageDescription = sitePageData?.description || DEFAULT_DESC;
  const pageContent = sitePageData?.content || '';
  const buttonText = sitePageData?.buttonText || 'Open Smart Test Hub';
  const openInNewTab = sitePageData?.openInNewTab !== false;
  const isPublished = sitePageData?.published !== false;
  const isOnline = (siteSettings?.smartTestHubOnline !== false) && isPublished;

  const displaySections = (sitePageData?.customSections && sitePageData.customSections.length > 0)
    ? sitePageData.customSections
    : DEFAULT_SECTIONS;

  const handleRefreshIframe = () => {
    setIframeLoading(true);
    const iframe = document.getElementById('smart-test-hub-iframe') as HTMLIFrameElement;
    if (iframe) {
      iframe.src = portalUrl;
    }
  };

  const handleLaunchExternal = () => {
    if (openInNewTab) {
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = portalUrl;
    }
  };

  const handleCopyUrl = () => {
    const fullUrl = window.location.origin + (sitePageData?.slug || '/smart-test-hub');
    navigator.clipboard.writeText(fullUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const togglePortalStatus = async (status: boolean) => {
    if (!isAdmin) return;
    setIsUpdating(true);
    try {
      const pageDocRef = doc(db, 'sitePages', 'smart-test-hub');
      await updateDoc(pageDocRef, {
        published: status,
        updatedAt: new Date().toISOString()
      });
      const settingsDocRef = doc(db, 'site_settings', 'main');
      await updateDoc(settingsDocRef, {
        smartTestHubOnline: status
      });
    } catch (err) {
      console.error("Error updating portal accessibility status:", err);
    } finally {
      setIsUpdating(false);
    }
  };

  // Open Edit Modal for Admin
  const handleOpenEditModal = () => {
    if (!sitePageData) return;
    setEditFormData({
      pageName: sitePageData.pageName || DEFAULT_TITLE,
      title: sitePageData.title || DEFAULT_TITLE,
      subtitle: sitePageData.subtitle || pageSubtitle,
      description: sitePageData.description || DEFAULT_DESC,
      content: sitePageData.content || '',
      buttonText: sitePageData.buttonText || 'Open Smart Test Hub',
      externalUrl: sitePageData.externalUrl || DEFAULT_PORTAL_URL,
      bannerImageUrl: sitePageData.bannerImageUrl || ''
    });
    setEditSections(
      sitePageData.customSections && sitePageData.customSections.length > 0
        ? JSON.parse(JSON.stringify(sitePageData.customSections))
        : JSON.parse(JSON.stringify(DEFAULT_SECTIONS))
    );
    setIsEditContentModalOpen(true);
  };

  // Add new section to page
  const handleAddSection = () => {
    const newSec: PageCustomSection = {
      id: 'section-' + Date.now(),
      title: 'New Section Title',
      subtitle: '',
      content: 'Add your write-up or detailed instructions here...',
      iconName: 'Sparkles',
      displayOrder: editSections.length + 1
    };
    setEditSections([...editSections, newSec]);
  };

  // Update a specific section
  const handleUpdateSection = (index: number, field: keyof PageCustomSection, value: any) => {
    const updated = [...editSections];
    updated[index] = { ...updated[index], [field]: value };
    setEditSections(updated);
  };

  // Delete a section
  const handleDeleteSection = (index: number) => {
    const updated = editSections.filter((_, i) => i !== index);
    setEditSections(updated);
  };

  // Save all page write-ups and sections
  const handleSavePageDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingContent(true);
    try {
      const pageDocRef = doc(db, 'sitePages', 'smart-test-hub');
      const payload: Partial<SitePage> = {
        ...editFormData,
        customSections: editSections,
        updatedAt: new Date().toISOString(),
        updatedBy: 'admin'
      };

      await setDoc(pageDocRef, payload, { merge: true });
      
      // Update local storage cache
      if (typeof localStorage !== 'undefined') {
        const localRaw = localStorage.getItem('tonygists_site_pages');
        if (localRaw) {
          try {
            const pages: SitePage[] = JSON.parse(localRaw);
            const idx = pages.findIndex(p => p.pageId === 'smart-test-hub');
            if (idx >= 0) {
              pages[idx] = { ...pages[idx], ...payload };
              localStorage.setItem('tonygists_site_pages', JSON.stringify(pages));
            }
          } catch (e) {}
        }
      }

      setSaveSuccessMsg('Page write-ups and details saved successfully!');
      setTimeout(() => {
        setSaveSuccessMsg('');
        setIsEditContentModalOpen(false);
      }, 1500);
    } catch (err: any) {
      alert("Error saving page details: " + (err?.message || err));
    } finally {
      setIsSavingContent(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8">
        <div className="w-10 h-10 rounded-full border-4 border-slate-700 border-t-teal-500 animate-spin"></div>
        <p className="text-xs text-slate-400 font-mono mt-4">Loading Smart Test Hub Page...</p>
      </div>
    );
  }

  // PUBLIC OFFLINE VIEW: Shown when unpublished and visitor is NOT an admin
  if (!isOnline && !isAdmin) {
    return (
      <div className="animate-fadeIn min-h-[80vh] py-12 px-4 flex items-center justify-center">
        <div className={`max-w-xl w-full p-8 md:p-12 rounded-3xl border shadow-2xl text-center space-y-6 ${
          isDarkMode ? 'bg-slate-950/70 border-slate-850/80' : 'bg-white border-slate-200'
        }`}>
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <div className="absolute inset-0 bg-rose-500/10 rounded-full animate-ping opacity-60"></div>
            <div className="relative w-20 h-20 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-lg">
              <Lock className="w-10 h-10" />
            </div>
          </div>

          <div className="space-y-3">
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-500/10 text-rose-500">
              <WifiOff className="w-3.5 h-3.5" />
              <span className="text-[10px] uppercase font-mono font-black tracking-wider">CBT Environment Offline</span>
            </div>
            <h2 className="font-display font-black text-2xl md:text-3xl text-slate-900 dark:text-white tracking-tight leading-tight">
              Page Temporarily Unavailable
            </h2>
            <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed font-sans">
              The administrator has temporarily taken the Tonygists Smart Test Hub page offline for scheduled maintenance or database optimization. Please return shortly.
            </p>
          </div>

          <div className="pt-2">
            <button
              onClick={() => window.history.back()}
              className={`inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
                isDarkMode 
                  ? 'bg-slate-900 hover:bg-slate-850 text-white border border-slate-800' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Go Back Home</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn pb-16">
      {/* 1. ADMIN OVERLAY ALERTS / STATUS SWITCH BAR */}
      {isAdmin && (
        <div className={`py-3 px-4 border-b font-mono font-medium text-xs text-left transition-colors duration-200 ${
          isOnline 
            ? 'bg-teal-500/10 border-teal-500/20 text-teal-400' 
            : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
        }`}>
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center space-x-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <div>
                <span className="font-bold uppercase text-[10px] bg-slate-950 px-2 py-0.5 rounded mr-1.5 border border-slate-800">
                  Admin Control
                </span>
                <span className="opacity-90 text-[11px]">
                  {isOnline 
                    ? `Page is PUBLISHED & Live (Target URL: ${portalUrl})` 
                    : "⚠️ Page is currently UNPUBLISHED to public visitors (Admin Preview Mode Active)."}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={handleOpenEditModal}
                className="px-3.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 cursor-pointer flex items-center space-x-1.5 transition-all shadow"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                <span>Edit Page Write-ups & Content</span>
              </button>

              {setTab && (
                <button
                  onClick={() => setTab('dashboard', 'page_management')}
                  className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer flex items-center space-x-1"
                >
                  <span>Admin Page Manager</span>
                </button>
              )}

              <button
                disabled={isUpdating}
                onClick={() => togglePortalStatus(!isOnline)}
                className={`px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer active:scale-95 transition-all flex items-center space-x-1.5 ${
                  isOnline 
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-md' 
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                }`}
              >
                {isOnline ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Unpublish Page</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Publish Page Live</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. HERO INTRO & ACTION HEADER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className={`relative rounded-3xl p-6 sm:p-10 md:p-12 overflow-hidden border shadow-xl text-left transition-all ${
          isDarkMode 
            ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-teal-950/40 border-slate-800 shadow-slate-950/60' 
            : 'bg-gradient-to-br from-teal-50/80 via-white to-cyan-50/70 border-slate-200 shadow-slate-900/5'
        }`}>
          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-400 font-mono text-xs font-bold uppercase tracking-widest">
              <Cpu className="w-4 h-4 text-teal-500" />
              <span>Smart CBT Examination Portal</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black font-display tracking-tight text-slate-900 dark:text-white">
              {pageTitle}
            </h1>

            <p className="text-sm sm:text-base font-semibold font-mono text-teal-600 dark:text-teal-400">
              {pageSubtitle}
            </p>

            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed font-sans max-w-2xl">
              {pageDescription}
            </p>

            {/* Custom Admin Write-up Body if present */}
            {pageContent && (
              <SafeHtmlEmbedRenderer 
                html={pageContent}
                className="mt-4 p-4 rounded-2xl bg-white/40 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-sans"
              />
            )}

            {/* Action Buttons Bar */}
            <div className="flex flex-wrap items-center gap-3 pt-4">
              <button
                onClick={handleLaunchExternal}
                className="px-6 py-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-600/30 transition-all flex items-center space-x-2 font-mono uppercase tracking-wider cursor-pointer"
              >
                <span>{buttonText}</span>
                <ExternalLink className="w-4 h-4" />
              </button>

              <button
                onClick={() => setViewMode(viewMode === 'interactive' ? 'overview' : 'interactive')}
                className={`px-5 py-3.5 rounded-xl font-bold text-xs font-mono transition-all flex items-center space-x-2 cursor-pointer border ${
                  viewMode === 'interactive'
                    ? 'bg-rose-600 text-white border-rose-500 shadow-md'
                    : isDarkMode
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 shadow-sm'
                }`}
              >
                {viewMode === 'interactive' ? (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>Switch to Overview Mode</span>
                  </>
                ) : (
                  <>
                    <PlayCircle className="w-4 h-4 text-teal-500" />
                    <span>Test In-Page Simulator</span>
                  </>
                )}
              </button>

              <button
                onClick={handleCopyUrl}
                title="Copy direct share URL"
                className={`p-3.5 rounded-xl text-xs font-mono transition-all cursor-pointer border ${
                  isDarkMode ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700' : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-300'
                }`}
              >
                {copiedUrl ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 pointer-events-none hidden lg:flex items-center justify-end pr-8">
            <Cpu className="w-72 h-72 text-teal-500" />
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE SIMULATOR IFRAME (If activated) */}
      {viewMode === 'interactive' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 text-left">
          <div className={`rounded-3xl border overflow-hidden shadow-2xl ${
            isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950 text-white">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-rose-500"></div>
                <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
                <span className="font-mono text-xs text-slate-400 pl-2 truncate max-w-xs sm:max-w-md">
                  {portalUrl}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleRefreshIframe}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  title="Reload test window"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${iframeLoading ? 'animate-spin' : ''}`} />
                </button>
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-mono font-bold flex items-center space-x-1"
                >
                  <span>Open Fullscreen</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="relative w-full bg-slate-950">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 z-10">
                  <div className="w-8 h-8 rounded-full border-2 border-teal-500 border-t-transparent animate-spin"></div>
                  <p className="text-xs font-mono text-slate-400 mt-2">Connecting to Smart Test Hub Secure Engine...</p>
                </div>
              )}
              <iframe
                id="smart-test-hub-iframe"
                src={portalUrl || undefined}
                title="Smart Test Hub Portal"
                className="w-full border-0 rounded-b-2xl"
                style={{ 
                  height: '75vh', 
                  width: '100%',
                  opacity: iframeLoading ? 0.3 : 1 
                }}
                onLoad={() => setIframeLoading(false)}
                allow="fullscreen; clipboard-read; clipboard-write; microphone; camera; geolocation"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </section>
      )}

      {/* 4. COMPREHENSIVE FEATURES & WRITE-UPS BREAKDOWN */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 text-left space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1 max-w-2xl">
            <span className="text-teal-600 dark:text-teal-400 uppercase font-mono tracking-widest text-xs font-bold">
              Platform Features & Architecture
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-white">
              Engineered for Modern Examination Excellence
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed">
              Tonygists Smart Test Hub combines cutting-edge web infrastructure with specialized CBT modules designed to emulate official testing bodies.
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={handleOpenEditModal}
              className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold flex items-center space-x-1.5 self-start sm:self-auto cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Add / Edit Write-ups & Features</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {displaySections.map((sec, idx) => (
            <div
              key={sec.id || idx}
              className={`p-6 rounded-2xl border text-left space-y-3 relative group transition-all ${
                isDarkMode 
                  ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700' 
                  : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-sm'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-500">
                <CheckSquare className="w-5 h-5" />
              </div>

              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {sec.title}
              </h3>

              {sec.subtitle && (
                <p className="text-xs text-teal-500 font-mono font-semibold">{sec.subtitle}</p>
              )}

              <SafeHtmlEmbedRenderer 
                html={sec.content}
                className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed font-sans"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 5. CALL TO ACTION BOTTOM BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 text-left">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-teal-950 via-slate-900 to-cyan-950 border border-teal-500/30 p-8 md:p-12 text-white shadow-xl">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="font-mono text-xs text-teal-400 uppercase tracking-wider font-bold">
                Start Practicing Today
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-black tracking-tight">
                Ready to Test Your Knowledge on Smart Test Hub?
              </h3>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                Launch the portal directly or share it with your students and colleagues. Free practice tests and full examination simulations available 24/7.
              </p>
              <div className="pt-2 text-xs font-mono text-slate-400">
                <span>Support Email: </span>
                <a href="mailto:tonygiststv@tonygistsmail.name.ng" className="text-teal-300 underline font-bold">
                  tonygiststv@tonygistsmail.name.ng
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={portalUrl}
                target={openInNewTab ? '_blank' : '_self'}
                rel="noopener noreferrer"
                className="px-6 py-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-teal-950/50 transition-all flex items-center space-x-2 font-mono uppercase tracking-wider cursor-pointer"
              >
                <span>{buttonText}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ADMIN INLINE EDIT WRITE-UPS & CONTENT MODAL */}
      {isAdmin && isEditContentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-6 shadow-2xl my-8 text-left text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-teal-400" />
                  <span>Edit Smart Test Hub Page Content & Details</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Add, edit, or delete write-up paragraphs, features, instructions, and headlines on this page.
                </p>
              </div>
              <button
                onClick={() => setIsEditContentModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {saveSuccessMsg && (
              <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleSavePageDetails} className="space-y-6 text-xs font-semibold">
              {/* Primary Headings */}
              <div className="space-y-4 bg-slate-950/50 p-4 rounded-2xl border border-slate-800">
                <h4 className="font-mono text-teal-400 uppercase text-[11px] font-bold">Primary Page Headlines</h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-slate-300">Page Heading (Title)</label>
                    <input
                      type="text"
                      value={editFormData.title || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300">Action Button Text</label>
                    <input
                      type="text"
                      value={editFormData.buttonText || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, buttonText: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300">Subtitle / Tagline</label>
                  <input
                    type="text"
                    value={editFormData.subtitle || ''}
                    onChange={(e) => setEditFormData({ ...editFormData, subtitle: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300">Page Description / Summary</label>
                  <textarea
                    rows={3}
                    value={editFormData.description || ''}
                    onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300">Comprehensive Page Write-Up / Body Content (Optional HTML / Text)</label>
                  <textarea
                    rows={4}
                    placeholder="Enter in-depth examination instructions, portal rules, or custom HTML write-ups..."
                    value={editFormData.content || ''}
                    onChange={(e) => setEditFormData({ ...editFormData, content: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white outline-none focus:border-teal-500 font-mono text-[11px]"
                  />
                </div>
              </div>

              {/* Dynamic Feature Sections & Write-up Blocks */}
              <div className="space-y-4 bg-slate-950/50 p-4 rounded-2xl border border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-mono text-teal-400 uppercase text-[11px] font-bold">Write-Up Cards & Feature Sections ({editSections.length})</h4>
                    <p className="text-[10px] text-slate-400">Add, edit, or remove specific write-up boxes displayed on the page.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSection}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-mono text-[10px] font-bold flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Write-Up Section</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {editSections.map((sec, idx) => (
                    <div key={sec.id || idx} className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-slate-400 font-bold">Section #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSection(idx)}
                          className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                          title="Delete section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Section Title"
                          value={sec.title}
                          onChange={(e) => handleUpdateSection(idx, 'title', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Optional Subtitle / Badge"
                          value={sec.subtitle || ''}
                          onChange={(e) => handleUpdateSection(idx, 'subtitle', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs"
                        />
                      </div>

                      <textarea
                        rows={2}
                        placeholder="Write-up content or description..."
                        value={sec.content}
                        onChange={(e) => handleUpdateSection(idx, 'content', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs font-sans"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditContentModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingContent}
                  className="px-6 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold flex items-center space-x-1.5 cursor-pointer shadow"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingContent ? 'Saving...' : 'Save Page Content'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
