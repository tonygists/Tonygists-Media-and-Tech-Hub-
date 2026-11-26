import React, { useState, useEffect } from 'react';
import { 
  Sparkles, TrendingUp, Cpu, Monitor, BookOpen, 
  ArrowRight, Users, CheckCircle, Mail, ExternalLink, HelpCircle, Link as LinkIcon,
  Download, FileText, GraduationCap, Calendar, Clock, Award,
  Smartphone, Bot, Zap, ShieldCheck, RefreshCw, Star, Video, Plus, MessageSquare,
  Heart, CreditCard, Globe, Briefcase, Copyright, FileCheck, BadgeCheck, Info, Lock
} from 'lucide-react';
import { BlogPost, AdPlacement, DownloadItem, SiteSettings, Comment, SitePage, SidebarSettings } from '../../types';
import { 
  fetchBlogPosts, fetchAds, subscribeToNewsletter, fetchDownloads, incrementDownloadCount,
  subscribeToBlogPosts, subscribeToAds, subscribeToDownloads, subscribeToComments, getPostCommentsCount, parseToMs,
  subscribeToSitePages, fetchSitePages,
  formatCommentCount, formatExactCommentCount, extractEmailsFromText,
  fetchSidebarSettings, DEFAULT_SIDEBAR_SETTINGS
} from '../../lib/db';
import { BulkSubscriberModal } from '../common/BulkSubscriberModal';
import { FALLBACK_POSTS, AD_SLOTS_FALLBACK } from '../../data/mockData';
import { getUniquePostImage } from '../../lib/blogDeduplication';
import { PRIORITY_EDITORIAL_CATEGORIES } from '../../lib/blogAutomation';
import { TestimonialCarousel } from '../TestimonialCarousel';
import { motion } from 'motion/react';
import { GlobalSidebar } from '../sidebar/GlobalSidebar';

const isImageFile = (url: string | undefined): boolean => {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
  return cleanUrl.endsWith('.png') || 
         cleanUrl.endsWith('.jpg') || 
         cleanUrl.endsWith('.jpeg') || 
         cleanUrl.endsWith('.gif') || 
         cleanUrl.endsWith('.webp') ||
         cleanUrl.endsWith('.svg');
};

const renderParsedDescription = (desc: string) => {
  if (!desc) return null;

  const lines = desc.split('\n');
  let listCounter = 1;

  return (
    <div className="space-y-1.5 text-left text-xs text-slate-700 dark:text-slate-300">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-2" />;
        }

        // Check if it's a bullet/list item
        const isListItem = /^[•\-*\d]/.test(trimmed) || /^[1-9]\./.test(trimmed);
        const cleanLine = trimmed.replace(/^[•\-*\d\s.]+\s*/, '').trim();

        if (isListItem) {
          const num = listCounter++;
          return (
              <div key={idx} className="flex items-start space-x-2 py-0.5 pl-1">
                <span className="font-bold text-rose-600 dark:text-rose-450 font-mono text-[10px] bg-rose-500/10 px-1.5 py-0.5 rounded min-w-[18px] text-center select-none">
                  {num}
                </span>
                <span className="leading-relaxed flex-1">{cleanLine}</span>
              </div>
          );
        }

        // Otherwise a standard descriptive line (could be header or paragraph)
        // Let's reset list counter if it's a paragraph header (like "Features")
        const lower = trimmed.toLowerCase();
        if (lower === 'features' || lower === 'features:' || lower.includes('features') || lower.includes('what we added') || lower.includes('clients we added')) {
          listCounter = 1; // Reset counter for new lists
          return (
              <h4 key={idx} className="font-bold text-slate-900 dark:text-white mt-3 mb-1 text-xs tracking-wide uppercase font-mono text-rose-500 dark:text-rose-400">
                {trimmed}
              </h4>
          );
        }

        return (
            <p key={idx} className="leading-relaxed font-normal text-slate-600 dark:text-slate-400">
              {trimmed}
            </p>
        );
      })}
    </div>
  );
};

interface HomeViewProps {
  setTab: (tab: string) => void;
  setSelectedPostId: (id: string | null) => void;
  isDarkMode: boolean;
  siteSettings: SiteSettings | null;
}

export const HomeView: React.FC<HomeViewProps> = ({ 
  setTab, 
  setSelectedPostId, 
  isDarkMode,
  siteSettings
}) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [allComments, setAllComments] = useState<Comment[]>([]);
  const [sitePages, setSitePages] = useState<SitePage[]>([]);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribedMessage, setSubscribedMessage] = useState('');
  const [subscribeError, setSubscribeError] = useState('');
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkModalInitialText, setBulkModalInitialText] = useState('');
  const [sidebarSettings, setSidebarSettings] = useState<SidebarSettings>(() => {
    try {
      if (typeof window !== 'undefined') {
        const local = localStorage.getItem('tonygists_sidebar_settings');
        if (local) return { ...DEFAULT_SIDEBAR_SETTINGS, ...JSON.parse(local) };
      }
    } catch {}
    return DEFAULT_SIDEBAR_SETTINGS;
  });

  useEffect(() => {
    fetchSidebarSettings().then(setSidebarSettings).catch(() => {});
    const onSettingsUpdate = (e: any) => {
      if (e.detail) setSidebarSettings(e.detail);
    };
    window.addEventListener('tonygists:sidebar-settings-updated', onSettingsUpdate);
    return () => window.removeEventListener('tonygists:sidebar-settings-updated', onSettingsUpdate);
  }, []);

  const copySectionUrl = (sectionId: string) => {
    const url = `${window.location.origin}/#${sectionId}`;
    navigator.clipboard.writeText(url);
    window.history.pushState(null, '', `/#${sectionId}`);
    
    // Show a clean user-facing alert
    const toast = document.createElement('div');
    toast.className = 'fixed bottom-24 left-6 z-55 bg-slate-900 border border-slate-800 text-white text-xs px-3.5 py-3 rounded-xl shadow-lg border-rose-500/10 flex items-center space-x-2 animate-bounce';
    toast.innerHTML = `<span class="text-rose-500 font-bold">✓</span> <span>Section URL copied!</span>`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  };
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchSitePages().then(pages => {
      if (active) setSitePages(pages);
    });
    const unsubSitePages = subscribeToSitePages((pages) => {
      if (active) setSitePages(pages);
    });

    const unsubPosts = subscribeToBlogPosts((data) => {
      if (active) {
        setPosts(data);
        setIsLoading(false);
      }
    });

    const unsubAds = subscribeToAds((data) => {
      if (active) {
        setAds(data);
      }
    });

    const unsubDownloads = subscribeToDownloads((data) => {
      if (active) {
        setDownloads(data);
      }
    });

    const unsubComments = subscribeToComments((data) => {
      if (active) {
        setAllComments(data);
      }
    });

    return () => {
      active = false;
      unsubSitePages();
      unsubPosts();
      unsubAds();
      unsubDownloads();
      unsubComments();
    };
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubscribeError('');
    const raw = (newsletterEmail || '').trim();
    if (!raw) {
      setSubscribeError("Please enter a valid email address or paste a list of emails.");
      return;
    }

    // Check if multiple emails are present in the input
    const extraction = extractEmailsFromText(raw);
    if (extraction.validEmails.length > 1) {
      setBulkModalInitialText(raw);
      setIsBulkModalOpen(true);
      return;
    }

    const cleanEmail = extraction.validEmails[0] || raw.toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setSubscribeError("Please enter a valid email address.");
      return;
    }

    try {
      const res = await subscribeToNewsletter(cleanEmail);
      if (res.status === 'resubscribed') {
        setSubscribedMessage("Welcome back! You have been successfully subscribed to the TonyGists newsletter.");
      } else if (res.status === 'already_subscribed') {
        setSubscribedMessage("Welcome! You are already subscribed to the TonyGists newsletter.");
      } else {
        setSubscribedMessage("Welcome! You have been successfully added to our newsletter list.");
      }
      setNewsletterEmail('');
      setTimeout(() => setSubscribedMessage(''), 8000);
    } catch (err: any) {
      setSubscribeError(err?.message || "Could not subscribe right now. Please try again.");
    }
  };

  // --- Dynamic TonyGists Blog Section States & Helpers ---
  const [blogCategory, setBlogCategory] = useState('All');
  const [blogVisibleCount, setBlogVisibleCount] = useState(6);

  const prefersReducedMotion = typeof window !== 'undefined' 
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches 
    : false;

  const matchesBlogCategory = (post: BlogPost, cat: string) => {
    if (cat === 'All') return true;
    const c = cat.toLowerCase();
    
    // Direct category match
    if (post.category && post.category.toLowerCase() === c) return true;
    
    // Tags match
    if (post.tags && post.tags.some(t => t.toLowerCase() === c)) return true;
    
    // Substring match in category
    if (post.category && post.category.toLowerCase().includes(c)) return true;
    
    // Custom smart mappings
    if (c === 'ai' && (post.title?.toLowerCase().includes(' ai ') || post.title?.toLowerCase().includes('artificial intelligence') || post.category?.toLowerCase().includes('ai'))) return true;
    if (c === 'cbt' && (post.title?.toLowerCase().includes('cbt') || post.category?.toLowerCase().includes('cbt'))) return true;
    if (c === 'news' && (post.title?.toLowerCase().includes('news') || post.category?.toLowerCase().includes('news') || post.tags?.some(t => t.toLowerCase().includes('news')))) return true;

    return false;
  };

  const formatDate = (dateVal: any) => {
    if (!dateVal) return 'Recently';
    try {
      const ms = parseToMs(dateVal);
      if (ms <= 0) return 'Recently';
      const d = new Date(ms);
      return isNaN(d.getTime()) ? 'Recently' : d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return 'Recently';
    }
  };

  const safeToISOString = (timestamp: any): string => {
    const fallbackIso = '2026-08-01T12:00:00.000Z';
    if (!timestamp) return fallbackIso;
    const ms = parseToMs(timestamp);
    if (ms <= 0) return fallbackIso;
    try {
      return new Date(ms).toISOString();
    } catch {
      return fallbackIso;
    }
  };

  const getExcerpt = (contentOrSummary: string) => {
    if (!contentOrSummary) return '';
    const clean = contentOrSummary.replace(/<[^>]*>?/gm, '').trim();
    return clean.length > 120 ? clean.substring(0, 120) + '...' : clean;
  };

  const getReadingTime = (content: string, summary: string) => {
    const text = (content || '') + ' ' + (summary || '');
    const words = text.split(/\s+/).filter(Boolean).length;
    const time = Math.max(1, Math.ceil(words / 200));
    return `${time} min read`;
  };

  const editorialPosts = posts.filter(
    p => !p.isComplianceDocument &&
         p.category !== 'App Privacy Policies' &&
         (p.status || 'published') === 'published'
  );

  const filteredBlogPosts = editorialPosts.filter(p => matchesBlogCategory(p, blogCategory));
  const blogPostsToDisplay = filteredBlogPosts.slice(0, blogVisibleCount);

  // Framer Motion staggered grid animations
  const blogContainerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.1,
      }
    }
  };

  const blogCardVariants = {
    hidden: { opacity: 0, y: 25 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: {
        type: "spring",
        stiffness: 90,
        damping: 14
      }
    }
  };

  // Divide editorial posts into logical sections
  const featuredPost = editorialPosts.find(p => p.isFeatured) || editorialPosts[0];
  const listPosts = editorialPosts.filter(p => !featuredPost || p.id !== featuredPost.id).slice(0, 3);
  const popularPosts = editorialPosts.filter(p => p.isPopular).slice(0, 4);
  const trendingPosts = (editorialPosts.filter(p => p.isTrending).length > 0
    ? editorialPosts.filter(p => p.isTrending)
    : editorialPosts
  ).slice(0, 4);

  // Ads only render after AdSense / monetization approval is explicitly enabled
  const adsApproved = siteSettings?.adsEnabled === true;
  const headerAd = adsApproved
    ? (ads.find(a => (a.slot === 'header' || a.slot === 'post-top') && a.isActive) || ads.find(a => a.isActive))
    : undefined;
  const inlineAds = adsApproved ? ads.filter(a => a.id !== headerAd?.id && a.isActive) : [];

  return (
    <div className={`space-y-16 py-8 ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      
      {/* 0. Brand Logo Branding Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center pt-2 pb-2" id="tonygists-brand-header">
        <div className="flex flex-col items-center justify-center">
          
          {/* Logo container card */}
          <div className={`relative w-full max-w-xl p-6 sm:p-8 rounded-3xl overflow-hidden transition-all duration-300 ${
            isDarkMode 
              ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border border-slate-800 shadow-[0_20px_50px_rgba(0,0,0,0.5)]' 
              : 'bg-gradient-to-b from-white via-slate-50/50 to-slate-100 border border-slate-200/80 shadow-[0_15px_30px_rgba(0,0,0,0.03)]'
          }`}>
            {/* Ambient gold glowing light source inside the card when dark */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none dark:block hidden"></div>
            
            {/* Mini HWS (Honest Web Solutions) Badge in top corner */}
            <div className="absolute top-4 left-4 flex items-center space-x-2 opacity-80">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center text-slate-950 font-sans font-black text-[8px] tracking-wider shadow">
                HWS
              </div>
              <div className="hidden sm:block text-left text-[8px] leading-tight text-slate-500">
                <span className="block font-bold">HONEST WEB</span>
                <span className="font-mono">SOLUTIONS</span>
              </div>
            </div>

            <div className="flex flex-col items-center">
              {/* Premium Gold/Silver TG Logo SVG */}
              <svg 
                viewBox="0 0 400 180" 
                className="w-full max-w-xs h-auto filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.4)]"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  {/* Gold metallic gradient with multiple stops for 3D realism */}
                  <linearGradient id="gold-gradient-logo" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#8a6f27" />
                    <stop offset="15%" stopColor="#e5c158" />
                    <stop offset="50%" stopColor="#f3e5ab" />
                    <stop offset="65%" stopColor="#d1a736" />
                    <stop offset="100%" stopColor="#6e5015" />
                  </linearGradient>

                  {/* Brushed aluminum/steel silver gradient */}
                  <linearGradient id="silver-gradient-logo" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#4a4b4c" />
                    <stop offset="30%" stopColor="#dfdfdf" />
                    <stop offset="50%" stopColor="#f4f4f4" />
                    <stop offset="75%" stopColor="#8a8d8f" />
                    <stop offset="100%" stopColor="#303132" />
                  </linearGradient>

                  {/* Real 3D depth filter */}
                  <filter id="logo-bevel-shadow" x="-10%" y="-10%" width="120%" height="120%">
                    <feDropShadow dx="3" dy="6" stdDeviation="4" floodColor="#000000" floodOpacity="0.5" />
                  </filter>
                </defs>

                {/* Overlapping Monogram */}
                <g filter="url(#logo-bevel-shadow)">
                  {/* Gold curve of the G */}
                  <path 
                    d="M 180,95
                       C 140,100 120,40 155,25
                       C 185,10 195,35 195,35
                       L 175,45
                       C 175,45 165,30 155,37
                       C 145,45 155,80 175,83
                       C 195,85 230,85 240,85
                       L 240,60
                       L 215,60
                       L 215,48
                       L 253,48
                       L 253,97
                       C 230,97 200,95 180,95 Z" 
                    fill="url(#gold-gradient-logo)" 
                    stroke="#5a4511" 
                    strokeWidth="0.5"
                  />

                  {/* Brushed Silver horizontal & vertical parts of T */}
                  <path 
                    d="M 158,17
                       L 258,17
                       L 258,34
                       L 222,34
                       L 222,84
                       L 205,84
                       L 205,34
                       L 158,34
                       Z" 
                    fill="url(#silver-gradient-logo)" 
                    stroke="#333333" 
                    strokeWidth="0.5"
                  />
                </g>

                {/* Display Brand Name */}
                <text 
                  x="200" 
                  y="136" 
                  textAnchor="middle" 
                  fill="url(#gold-gradient-logo)" 
                  fontWeight="900" 
                  fontSize="32" 
                  fontFamily="'Space Grotesk', 'Impact', sans-serif" 
                  letterSpacing="3"
                  stroke="#4a370b"
                  strokeWidth="0.5"
                  filter="url(#logo-bevel-shadow)"
                >
                  TONY GISTS
                </text>

                {/* Domain name subscript */}
                <text 
                  x="200" 
                  y="162" 
                  textAnchor="middle" 
                  fill={isDarkMode ? "#cbd5e1" : "#475569"} 
                  fontSize="12" 
                  fontWeight="700"
                  fontFamily="'JetBrains Mono', monospace" 
                  letterSpacing="4"
                  opacity="0.85"
                >
                  www.TonyGists.name.ng
                </text>
              </svg>
              
              {/* Dynamic responsive sub-pills */}
              <div className="flex items-center space-x-2 mt-4 select-none">
                <span className={`text-[9px] uppercase font-mono tracking-widest px-2.5 py-0.5 rounded-full border ${
                  isDarkMode 
                    ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' 
                    : 'bg-rose-50 border-rose-200 text-rose-600'
                }`}>
                  Media Hub
                </span>
                <span className="text-slate-400 font-mono text-[10px]">&bull;</span>
                <span className={`text-[9px] uppercase font-mono tracking-widest px-2.5 py-0.5 rounded-full border ${
                  isDarkMode 
                    ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' 
                    : 'bg-blue-50 border-blue-200 text-blue-600'
                }`}>
                  Tech Solutions
                </span>
              </div>
            </div>

          </div>
          
        </div>
      </div>

      {/* 1. Header Advertisement space */}
      {headerAd && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <a 
            href={headerAd.targetUrl && headerAd.targetUrl !== '#' ? headerAd.targetUrl : '#contact'} 
            target={headerAd.targetUrl?.startsWith('http') ? '_blank' : '_self'}
            rel="noopener noreferrer"
            className="block group relative overflow-hidden rounded-2xl border border-rose-500/20 bg-slate-950/80 shadow-lg hover:border-rose-500/50 transition-all"
          >
            <div className="relative w-full flex items-center justify-center p-2 bg-slate-950/90 min-h-[100px]">
              <img 
                referrerPolicy="no-referrer"
                src={headerAd.imageUrl || undefined} 
                alt={headerAd.title} 
                className="w-full h-auto max-h-56 md:max-h-64 object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]"
              />
            </div>
            {headerAd.title && (
              <div className="p-3 bg-slate-900/95 border-t border-slate-800 flex justify-between items-center gap-4">
                <span className="text-[10px] uppercase font-mono tracking-widest text-rose-400 border border-rose-500/40 px-2.5 py-0.5 rounded-full bg-rose-500/10 font-bold shrink-0">
                  Sponsored
                </span>
                <p className="text-slate-200 text-xs md:text-sm font-semibold truncate group-hover:text-rose-400 transition-colors">
                  {headerAd.title}
                </p>
              </div>
            )}
          </a>
        </div>
      )}

      {/* 2. Hero Banner Showcase */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-hidden rounded-3xl">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/80 via-slate-900/90 to-rose-950/80 z-0"></div>
        {/* Abstract design elements to eliminate slop and look highly styled */}
        <div className="absolute -top-16 -right-16 w-60 h-60 bg-blue-600/20 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-16 -left-16 w-60 h-60 bg-rose-600/20 rounded-full blur-3xl"></div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 py-16 px-6 md:px-12 items-center">
          <div className="space-y-6 text-left">
            <div className="inline-flex items-center space-x-2 border border-rose-500/20 bg-rose-500/10 text-rose-500 text-xs font-mono font-bold px-3 py-1.5 rounded-full uppercase tracking-widest leading-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Nigerian Media & Tech Hub</span>
            </div>
            
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl tracking-tight text-white leading-[1.1]">
              {siteSettings?.heroTitle || "Connecting Media, Software & Training."}
            </h1>
            
            <p className="text-base md:text-lg text-slate-300 leading-relaxed max-w-xl">
              {siteSettings?.heroSubtitle || "TonyGists Media & Tech Hub powers interactive school solutions, computer exam systems, web programming, and professional media coverage across West Africa."}
            </p>

            <div className="flex flex-wrap gap-4 pt-2">
              <button 
                onClick={() => setTab('services')}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-lg shadow-rose-900/20 transition-all flex items-center space-x-2 active:scale-95 cursor-pointer"
              >
                <span>Hire Our Services</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setTab('products')}
                className="bg-transparent hover:bg-white/10 text-white border border-white/20 font-bold text-sm px-6 py-3.5 rounded-xl transition-all flex items-center space-x-2 active:scale-95 cursor-pointer"
              >
                <span>Explore Products</span>
              </button>
              {(siteSettings?.donationShowHomepageCta !== false) && (
                <button 
                  onClick={() => setTab('donations-payment')}
                  className="bg-emerald-600/90 hover:bg-emerald-600 text-white border border-emerald-500/30 font-bold text-sm px-6 py-3.5 rounded-xl shadow-lg shadow-emerald-950/30 transition-all flex items-center space-x-2 active:scale-95 cursor-pointer"
                >
                  <Heart className="w-4 h-4 text-emerald-200 fill-emerald-200/20" />
                  <span>{siteSettings?.donationHomepageCtaText || "Support TonyGists"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative lg:block">
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-rose-600 to-blue-600 blur-sm opacity-30"></div>
            <div className="relative bg-slate-900/40 backdrop-blur-md rounded-2xl border border-white/10 overflow-hidden group">
              <div className="p-1">
                <img 
                  src="/images/editorial/cloud-infra.jpg" 
                  alt="TonyGists Media & Tech Hub digital engineering operations" 
                  className="rounded-xl w-full h-64 md:h-80 object-cover group-hover:scale-102 transition-transform duration-700" 
                />
              </div>
              <div className="p-4 bg-slate-950/80 border-t border-white/5 flex items-center justify-between">
                <div>
                  <h4 className="text-white text-sm font-bold">Education &amp; Tech Infrastructure</h4>
                  <p className="text-slate-400 text-xs">Offline-first CBT suites, school portals, and technical publications.</p>
                </div>
                <button 
                  onClick={() => setTab('portfolio')} 
                  className="text-rose-500 hover:text-white p-2 hover:bg-rose-600 rounded-lg transition-all cursor-pointer"
                  title="View Portfolio"
                  aria-label="View Portfolio"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2.6 TonyGists Mail Official Email Service Banner / Card */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-left" id="tonygists-mail-banner">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group ${
            isDarkMode 
              ? 'bg-gradient-to-br from-emerald-950/80 via-slate-900/90 to-teal-950/80 border-emerald-500/30 shadow-emerald-950/40' 
              : 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/80 border-emerald-200 shadow-emerald-900/10'
          }`}
        >
          {/* Ambient Glow Effects */}
          <div className="absolute -top-20 -right-20 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-teal-600/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6">
            
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                <Mail className="w-3.5 h-3.5 text-emerald-500" />
                <span>Official Ecosystem Webmail</span>
                <button 
                  onClick={() => copySectionUrl('tonygists-mail-banner')} 
                  className="hover:text-emerald-600 dark:hover:text-emerald-200 text-emerald-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                  title="Copy section direct link"
                  aria-label="Copy section link"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                TonyGists Mail
              </h2>

              <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed font-medium">
                Secure Email Service – Send, receive, and manage your emails with TonyGists Mail.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Secure TLS/SSL
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" /> Instant Delivery
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5" /> Mobile Friendly
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full lg:w-auto">
              <a
                href="https://www.tonygistsmail.name.ng/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-900/20 transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer active:scale-97 font-mono uppercase tracking-wider shrink-0"
              >
                <Mail className="w-4 h-4" />
                <span>Open Mail</span>
                <ExternalLink className="w-4 h-4 ml-1" />
              </a>

              <button
                onClick={() => setTab('tonygists-mail')}
                className={`w-full sm:w-auto px-6 py-3.5 rounded-2xl font-bold text-sm border transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer shrink-0 ${
                  isDarkMode 
                    ? 'border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/15 hover:border-emerald-400' 
                    : 'border-emerald-300 text-emerald-700 bg-white/80 hover:bg-emerald-100 hover:border-emerald-500'
                }`}
              >
                <span>Learn More</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </motion.div>
      </section>

      {/* 2.6b Tonygists Copyright Platform Promotion Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-left" id="tonygists-copyright-section">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 md:p-10 border shadow-xl hover:shadow-2xl ${
            isDarkMode 
              ? 'bg-gradient-to-br from-slate-900 via-indigo-950/60 to-slate-950 border-indigo-500/30 shadow-indigo-950/40' 
              : 'bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 border-indigo-200/90 shadow-indigo-900/10'
          }`}
        >
          {/* Ambient Background Lighting */}
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-indigo-500/10 dark:bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-purple-600/10 dark:bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-8 lg:gap-10">
            
            {/* Left Narrative Column */}
            <div className="space-y-4 flex-1">
              
              {/* Category Eyebrow Badge */}
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                <span>Tonygists Copyright Protection</span>
                <span className="text-xs">©</span>
                <button 
                  onClick={() => copySectionUrl('tonygists-copyright-section')} 
                  className="hover:text-indigo-600 dark:hover:text-indigo-200 text-indigo-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                  title="Copy section direct link"
                  aria-label="Copy section link"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* MAIN HEADING */}
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                Protect Your Creative Works Against Copyright Theft
              </h2>

              {/* SUBHEADING */}
              <h3 className="text-sm sm:text-base md:text-lg font-bold text-indigo-600 dark:text-indigo-400 font-sans tracking-tight">
                Certificate of Copyright Registration and Record of Claim — Issued by Tonygists
              </h3>

              {/* DESCRIPTION & NARRATIVE */}
              <div className="space-y-2.5 text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                <div className="flex items-center space-x-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>An independent copyright documentation and verification service.</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Your original work deserves to be properly documented and easy to verify. Tonygists provides an independent platform where creators, authors, musicians, filmmakers, photographers, developers, designers, publishers, and other rights holders can document their creative works and maintain verifiable records of their claims.
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Create a documented record of your work, ownership information, registration details, and supporting information, with a unique verification record that can be checked online.
                </p>
                <p className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  Register and document your creative works with Tonygists.
                </p>
              </div>

              {/* Feature / Visual Badges */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" /> Secure Record of Claim
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-purple-500" /> Digital Certificate & QR
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500" /> Online Verification Check
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-cyan-500" /> Documented Metadata
                </span>
              </div>

              {/* TRUST / INFORMATION MESSAGE */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 mt-3 flex items-start space-x-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <Info className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Tonygists Copyright is an independent copyright documentation and verification service. Documents issued by Tonygists are records maintained by Tonygists and are not government-issued copyright registration certificates.
                </span>
              </div>

            </div>

            {/* Right Column: "Visit Now" Prominent Card */}
            <div className="lg:w-96 shrink-0 w-full">
              <a
                href="https://www.tonygists.name.ng/copyright/"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                    e.preventDefault();
                    if (setTab) {
                      setTab('copyright-verify');
                      window.history.pushState(null, '', '/copyright/');
                    } else {
                      window.location.href = 'https://www.tonygists.name.ng/copyright/';
                    }
                  }
                }}
                className={`group/card block rounded-2xl p-6 sm:p-7 border transition-all duration-300 cursor-pointer relative overflow-hidden shadow-lg hover:shadow-2xl hover:-translate-y-1 ${
                  isDarkMode 
                    ? 'bg-gradient-to-b from-slate-900/95 to-slate-950/95 border-indigo-500/40 hover:border-indigo-400 shadow-indigo-950/50' 
                    : 'bg-gradient-to-b from-white to-indigo-50/50 border-indigo-200 hover:border-indigo-400 shadow-indigo-900/10'
                }`}
                title="Visit Tonygists Copyright platform"
              >
                {/* Subtle sheen highlight on hover */}
                <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/0 via-indigo-500/5 to-purple-500/0 opacity-0 group-hover/card:opacity-100 transition-opacity duration-300 pointer-events-none" />

                {/* Card Title: "Visit Now" */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-indigo-600 text-white font-mono text-xs font-bold uppercase tracking-wider shadow-sm group-hover/card:bg-indigo-500 transition-colors">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Visit Now</span>
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-emerald-500 dark:text-emerald-400 flex items-center space-x-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Registry Portal</span>
                  </span>
                </div>

                {/* Card Brand Header */}
                <div className="space-y-2 mb-5">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 rounded-xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                      ©
                    </div>
                    <h4 className="text-xl font-black font-display text-slate-900 dark:text-white tracking-tight">
                      Tonygists Copyright
                    </h4>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                    Register and document your creative works with Tonygists.
                  </p>
                </div>

                {/* Visual Digital Record / Mini Certificate Emblem */}
                <div className="p-3.5 rounded-xl bg-slate-950/5 dark:bg-slate-950/70 border border-indigo-500/20 mb-5 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pb-2 border-b border-slate-200/50 dark:border-slate-800/80">
                    <span className="flex items-center space-x-1">
                      <FileCheck className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Official Certificate</span>
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-bold">VERIFIED</span>
                  </div>

                  <div className="space-y-1 text-left">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-mono tracking-wider">
                      Document Format
                    </div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                      Certificate & Record of Claim
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    <span className="flex items-center space-x-1">
                      <Lock className="w-3 h-3 text-emerald-500" />
                      <span>Tamper-evident</span>
                    </span>
                    <span className="text-indigo-500 dark:text-indigo-400">www.tonygists.name.ng</span>
                  </div>
                </div>

                {/* Action Button: Visit Tonygists Copyright */}
                <div className="w-full px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-900/20 transition-all duration-200 flex items-center justify-center space-x-2 font-mono uppercase tracking-wider group-hover/card:shadow-indigo-500/25">
                  <span>Visit Tonygists Copyright</span>
                  <ArrowRight className="w-4 h-4 ml-1 group-hover/card:translate-x-1 transition-transform" />
                  <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </div>
              </a>
            </div>

          </div>
        </motion.div>
      </section>

      {/* 2.7 TonyGists Ecosystem Featured Services: TonyGists Smart Test Hub, Tony Odijie Portfolio, Forms & Video Call */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-left" id="tonygists-featured-services">
        {(() => {
          const sthPage = sitePages.find(p => p.pageId === 'smart-test-hub');
          const isSthPublished = sthPage ? sthPage.published : true;
          const showSthOnHome = sthPage ? sthPage.showOnHomepage !== false : true;
          const sthUrl = sthPage?.externalUrl || 'https://sth.tonygists.name.ng/';
          const sthTitle = sthPage?.title || sthPage?.pageName || 'Tonygists Smart Test Hub';
          const sthDesc = sthPage?.description || 'Experience high-performance Computer-Based Testing (CBT), timed JAMB UTME & WAEC past questions simulations, instant score grading, and comprehensive performance analytics.';
          const sthButtonText = sthPage?.buttonText || 'Open Smart Test Hub';
          const sthOpenInNewTab = sthPage?.openInNewTab !== false;

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-6">
              
              {/* Service: Tonygists Smart Test Hub (Dynamic Page Link) */}
              {showSthOnHome && isSthPublished && (
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  onClick={() => {
                    if (sthOpenInNewTab) {
                      window.open(sthUrl, '_blank', 'noopener,noreferrer');
                    } else {
                      window.location.href = sthUrl;
                    }
                  }}
                  className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group flex flex-col justify-between cursor-pointer ${
                    isDarkMode 
                      ? 'bg-gradient-to-br from-teal-950/80 via-slate-900/90 to-cyan-950/80 border-teal-500/30 shadow-teal-950/40 hover:border-teal-400/60' 
                      : 'bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/80 border-teal-200 shadow-teal-900/10 hover:border-teal-300'
                  }`}
                >
                  {/* Ambient Glow */}
                  <div className="absolute -top-16 -right-16 w-64 h-64 bg-teal-500/15 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

                  <div className="relative z-10 space-y-4">
                    <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                      <Cpu className="w-3.5 h-3.5 text-teal-500" />
                      <span>CBT Examination Suite</span>
                      <button 
                        onClick={(e) => { e.stopPropagation(); copySectionUrl('tonygists-featured-services'); }} 
                        className="hover:text-teal-600 dark:hover:text-teal-200 text-teal-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                        title="Copy section link"
                        aria-label="Copy section link"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h2 className="text-2xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight flex items-center gap-2 group-hover:text-teal-600 dark:group-hover:text-teal-300 transition-colors">
                      <span>🎯 {sthTitle}</span>
                    </h2>

                    <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed font-medium line-clamp-3">
                      {sthDesc}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" /> JAMB / WAEC CBT
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Timed Practice
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Auto-Grading
                      </span>
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-6 mt-4 border-t border-teal-500/20">
                    <a
                      href={sthUrl}
                      target={sthOpenInNewTab ? '_blank' : '_self'}
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 min-w-[120px] px-4 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-lg shadow-teal-900/20 transition-all duration-200 flex items-center justify-center space-x-1.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider text-center"
                    >
                      <Globe className="w-4 h-4" />
                      <span>{sthButtonText}</span>
                      <ExternalLink className="w-3.5 h-3.5 ml-0.5" />
                    </a>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setTab('smart-test-hub');
                      }}
                      className={`px-3.5 py-3 rounded-2xl font-bold text-xs border transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer font-mono uppercase tracking-wider text-center ${
                        isDarkMode 
                          ? 'border-teal-500/40 text-teal-200 hover:bg-teal-500/20 hover:border-teal-400' 
                          : 'border-teal-300 text-teal-700 bg-white/90 hover:bg-teal-100 hover:border-teal-500'
                      }`}
                    >
                      <span>Explore Page</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Service: Tony Odijie Portfolio */}
              <motion.div 
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: 0.05, ease: "easeOut" }}
                onClick={() => window.open('https://www.tonyodijie.com.ng/', '_blank', 'noopener,noreferrer')}
                className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group flex flex-col justify-between cursor-pointer ${
                  isDarkMode 
                    ? 'bg-gradient-to-br from-amber-950/80 via-slate-900/90 to-rose-950/80 border-amber-500/30 shadow-amber-950/40 hover:border-amber-400/60' 
                    : 'bg-gradient-to-br from-amber-50/90 via-white to-rose-50/80 border-amber-200 shadow-amber-900/10 hover:border-amber-300'
                }`}
              >
                {/* Ambient Glow */}
                <div className="absolute -top-16 -right-16 w-64 h-64 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-4">
                  <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                    <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                    <span>Creative & Tech Showcase</span>
                    <button 
                      onClick={(e) => { e.stopPropagation(); copySectionUrl('tonygists-featured-services'); }} 
                      className="hover:text-amber-600 dark:hover:text-amber-200 text-amber-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                      title="Copy section link"
                      aria-label="Copy section link"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h2 className="text-2xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight flex items-center gap-2 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                    <span>💼 Tony Odijie Portfolio</span>
                  </h2>

                  <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed font-medium line-clamp-3">
                    Explore the official portfolio of Tony Odijie, featuring full-stack web platforms, CBT exam engines, architectural case studies, and enterprise software deliverables.
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" /> Verified Works
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5" /> Tech Architecture
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Case Studies
                    </span>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-6 mt-4 border-t border-amber-500/20">
                  <a
                    href="https://www.tonyodijie.com.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-[120px] px-4 py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-lg shadow-amber-900/20 transition-all duration-200 flex items-center justify-center space-x-1.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider text-center"
                  >
                    <Briefcase className="w-4 h-4" />
                    <span>Visit Now</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                  </a>

                  <a
                    href="https://www.tonyodijie.com.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`px-3.5 py-3 rounded-2xl font-bold text-xs border transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer font-mono uppercase tracking-wider text-center ${
                      isDarkMode 
                        ? 'border-amber-500/40 text-amber-200 hover:bg-amber-500/20 hover:border-amber-400' 
                        : 'border-amber-300 text-amber-700 bg-white/90 hover:bg-amber-100 hover:border-amber-500'
                    }`}
                  >
                    <span>View Studies</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </motion.div>

              {/* Service 1: TonyGists Forms */}
              <motion.div 
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                onClick={() => window.open('https://www.tonygists.name.ng/forms/', '_blank', 'noopener,noreferrer')}
                className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group flex flex-col justify-between cursor-pointer ${
                  isDarkMode 
                    ? 'bg-gradient-to-br from-purple-950/80 via-slate-900/90 to-indigo-950/80 border-purple-500/30 shadow-purple-950/40 hover:border-purple-400/60' 
                    : 'bg-gradient-to-br from-purple-50/90 via-white to-indigo-50/80 border-purple-200 shadow-purple-900/10 hover:border-purple-300'
                }`}
              >
                {/* Ambient Glow */}
                <div className="absolute -top-16 -right-16 w-64 h-64 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-4">
                  <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-600 dark:text-purple-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                    <FileText className="w-3.5 h-3.5 text-purple-500" />
                    <span>Online Form Builder</span>
                    <button 
                      onClick={(e) => { e.stopPropagation(); copySectionUrl('tonygists-featured-services'); }} 
                      className="hover:text-purple-600 dark:hover:text-purple-200 text-purple-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                      title="Copy section link"
                      aria-label="Copy section link"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h2 className="text-2xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight flex items-center gap-2 group-hover:text-purple-600 dark:group-hover:text-purple-300 transition-colors">
                    <span>📋 TonyGists Forms</span>
                  </h2>

                  <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed font-medium line-clamp-3">
                    Create professional online forms, surveys, registrations, applications, quizzes, and data collection forms with instant response alerts.
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5" /> AI Architect
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Email Alerts
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" /> Mobile UI
                    </span>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-6 mt-4 border-t border-purple-500/20">
                  <a
                    href="https://www.tonygists.name.ng/forms/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-[120px] px-4 py-3 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-lg shadow-purple-900/20 transition-all duration-200 flex items-center justify-center space-x-1.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider text-center"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Open Forms</span>
                    <ExternalLink className="w-3.5 h-3.5 ml-0.5" />
                  </a>

                  <a
                    href="https://www.tonygists.name.ng/forms/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`px-3.5 py-3 rounded-2xl font-bold text-xs border transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer font-mono uppercase tracking-wider text-center ${
                      isDarkMode 
                        ? 'border-purple-500/40 text-purple-200 hover:bg-purple-500/20 hover:border-purple-400' 
                        : 'border-purple-300 text-purple-700 bg-white/90 hover:bg-purple-100 hover:border-purple-500'
                    }`}
                  >
                    <Plus className="w-4 h-4 text-purple-500" />
                    <span>Create</span>
                  </a>
                </div>
              </motion.div>

              {/* Service 2: TonyGists Video Call */}
              <motion.div 
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
                onClick={() => window.open('https://videocall.tonygists.name.ng/', '_blank', 'noopener,noreferrer')}
                className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-6 sm:p-8 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group flex flex-col justify-between cursor-pointer ${
                  isDarkMode 
                    ? 'bg-gradient-to-br from-blue-950/80 via-slate-900/90 to-cyan-950/80 border-blue-500/30 shadow-blue-950/40 hover:border-blue-400/60' 
                    : 'bg-gradient-to-br from-blue-50/90 via-white to-cyan-50/80 border-blue-200 shadow-blue-900/10 hover:border-blue-300'
                }`}
              >
                {/* Ambient Glow */}
                <div className="absolute -top-16 -right-16 w-64 h-64 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-4">
                  <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-600 dark:text-blue-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                    <Video className="w-3.5 h-3.5 text-blue-500" />
                    <span>HD Video Meetings</span>
                    <button 
                      onClick={(e) => { e.stopPropagation(); copySectionUrl('tonygists-featured-services'); }} 
                      className="hover:text-blue-600 dark:hover:text-blue-200 text-blue-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                      title="Copy section link"
                      aria-label="Copy section link"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h2 className="text-2xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight flex items-center gap-2 group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors">
                    <span>🎥 TonyGists Video Call</span>
                  </h2>

                  <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed font-medium line-clamp-3">
                    Start secure HD video meetings, join online conferences, collaborate with your team, and connect with peers seamlessly.
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Encrypted HD
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> Team Work
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5" /> 1-Click Connect
                    </span>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-6 mt-4 border-t border-blue-500/20">
                  <a
                    href="https://videocall.tonygists.name.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-[120px] px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg shadow-blue-900/20 transition-all duration-200 flex items-center justify-center space-x-1.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider text-center"
                  >
                    <Video className="w-4 h-4" />
                    <span>Start Call</span>
                    <ExternalLink className="w-3.5 h-3.5 ml-0.5" />
                  </a>

                  <a
                    href="https://videocall.tonygists.name.ng/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`px-3.5 py-3 rounded-2xl font-bold text-xs border transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer font-mono uppercase tracking-wider text-center ${
                      isDarkMode 
                        ? 'border-blue-500/40 text-blue-200 hover:bg-blue-500/20 hover:border-blue-400' 
                        : 'border-blue-300 text-blue-700 bg-white/90 hover:bg-blue-100 hover:border-blue-500'
                    }`}
                  >
                    <Users className="w-4 h-4 text-blue-500" />
                    <span>Join</span>
                  </a>
                </div>
              </motion.div>

            </div>
          );
        })()}
      </section>



      {/* 4. Technology Highlights Info Banner */}
      <section className="bg-slate-950 py-16 -mx-4 sm:-mx-8 lg:-mx-12 border-y border-slate-900" id="why-choose-us">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12 space-y-4">
            <span className="text-rose-500 uppercase font-mono tracking-widest text-xs font-bold">Premium Deliverables</span>
            <h2 className="text-3xl font-bold font-display text-white flex items-center justify-center space-x-2 group">
              <span>Why Establishments Choose TonyGists Hub</span>
              <button 
                onClick={() => copySectionUrl('why-choose-us')} 
                className="opacity-0 group-hover:opacity-100 hover:text-rose-500 text-slate-500 p-1 rounded transition-opacity ml-1 cursor-pointer"
                title="Copy section direct link"
              >
                <LinkIcon className="w-5 h-5" />
              </button>
            </h2>
            <p className="text-slate-400 text-sm md:text-base leading-relaxed">
              We engineer specialized portal frameworks, tailored standalone kiosk soft modules, and fast web templates delivering absolute cybersecurity and performance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-slate-900/60 p-8 rounded-2xl border border-slate-800 text-left space-y-4">
              <div className="w-12 h-12 bg-blue-600/20 border border-blue-500/30 rounded-xl flex items-center justify-center text-blue-500">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">Offline Intranet Resilience</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Our CBT software and School portals deploy custom localized servers that cache data synchronously, operating completely offline when regional ISPs experience power downtime.
              </p>
            </div>

            <div className="bg-slate-900/60 p-8 rounded-2xl border border-slate-800 text-left space-y-4">
              <div className="w-12 h-12 bg-rose-600/20 border border-rose-500/30 rounded-xl flex items-center justify-center text-rose-500">
                <Monitor className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">Kiosk-Grade Security Shields</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Anti-escaping hooks intercept any candidate navigation during examinations. Block keyboard shortcuts, tab-shifting, or folder-snooping to secure grading logs.
              </p>
            </div>

            <div className="bg-slate-900/60 p-8 rounded-2xl border border-slate-800 text-left space-y-4">
              <div className="w-12 h-12 bg-emerald-600/20 border border-emerald-500/30 rounded-xl flex items-center justify-center text-emerald-500">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">Consolidated Fee Gateways</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                We integrate trusted Nigerian fintech aggregators (Paystack, Flutterwave) to process scratch pins checkout, school bills payments, and software template checkouts.
              </p>
            </div>
          </div>
        </div>
      </section>



      {/* Dynamic Testimonial Carousel */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <TestimonialCarousel isDarkMode={isDarkMode} />
      </div>

      {/* 5. Trending & Popular Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          
          {/* Trending Articles columns */}
          <div className="text-left space-y-6" id="trending-tech">
            <h3 className="font-display font-bold text-xl flex items-center space-x-2 border-b border-slate-100 dark:border-slate-800 pb-3 group">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
              <span>Featured Editorial Guides</span>
              <button 
                onClick={() => copySectionUrl('trending-tech')} 
                className="opacity-0 group-hover:opacity-100 hover:text-rose-500 text-slate-500 p-1 rounded transition-opacity ml-1 cursor-pointer"
                title="Copy section direct link"
              >
                <LinkIcon className="w-4 h-4" />
              </button>
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/40">
              {trendingPosts.length > 0 ? (
                trendingPosts.map((p, idx) => (
                  <div key={p.id} className="py-4 flex items-start space-x-4 group">
                    <span className="font-mono text-3xl font-extrabold text-slate-300 dark:text-slate-700 group-hover:text-rose-500 transition-colors">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="space-y-1">
                      <p className="text-[10px] text-slate-500 font-mono tracking-widest uppercase flex items-center gap-2">
                        <span>{p.category}</span>
                        <span>&bull;</span>
                        <span className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-400">
                          <Clock className="w-3 h-3 text-rose-500" />
                          <span>{getReadingTime(p.content, p.summary)}</span>
                        </span>
                      </p>
                      <a 
                        href={`/blog/${p.slug || p.id}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                            e.preventDefault();
                            const targetSlug = p.slug || p.id;
                            setSelectedPostId(targetSlug);
                            setTab('blog', null, targetSlug);
                          }
                        }}
                        className="text-base font-bold text-slate-900 dark:text-white hover:text-rose-500 cursor-pointer transition-colors leading-snug block"
                      >
                        {p.title}
                      </a>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">{p.summary}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-slate-500 text-sm">No editorial guides currently indexed.</p>
              )}
            </div>
          </div>

          {/* Priority Editorial Categories section */}
          <div className="text-left space-y-6" id="popular-categories">
            <h3 className="font-display font-bold text-xl flex items-center space-x-2 border-b border-slate-100 dark:border-slate-800 pb-3 group">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
              <span>Editorial Desks</span>
              <button 
                onClick={() => copySectionUrl('popular-categories')} 
                className="opacity-0 group-hover:opacity-100 hover:text-rose-500 text-slate-500 p-1 rounded transition-opacity ml-1 cursor-pointer"
                title="Copy section direct link"
              >
                <LinkIcon className="w-4 h-4" />
              </button>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {PRIORITY_EDITORIAL_CATEGORIES.map((categoryName) => (
                <button
                  key={categoryName}
                  type="button"
                  onClick={() => {
                    setTab('blog');
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('tonygists:category', { detail: { category: categoryName } }));
                    }, 50);
                  }}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-rose-500/40 transition-all text-left flex items-center justify-between gap-2 group cursor-pointer"
                >
                  <span className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors">
                    {categoryName}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* 5.5: NEWEST BLOG POSTS SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-left" id="newest-blog-posts">
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="space-y-2">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 font-mono text-[11px] font-bold uppercase tracking-widest">
                <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                <span>Tonygists Editorial &amp; Analysis</span>
              </div>
              <h2 className="font-display font-black text-2xl sm:text-3xl md:text-4xl text-slate-900 dark:text-white tracking-tight">
                Latest Articles &amp; Practical Guides
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl font-normal">
                Original analysis across Technology, Artificial Intelligence, Software Development, Cybersecurity, Digital Skills, and Nigerian Tech.
              </p>
            </div>
            <button
              onClick={() => setTab('blog')}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md transition-all flex items-center space-x-2 cursor-pointer w-fit shrink-0 active:scale-95"
            >
              <span>Explore All Articles ({editorialPosts.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Responsive 12-column layout with Right Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left/Main Column: 6 Newest Editorial Posts (8 cols) */}
            <div className={`lg:col-span-8 ${sidebarSettings.mobilePlacement === 'top' ? 'order-2 lg:order-1' : 'order-1 lg:order-1'}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {editorialPosts.slice(0, 6).map((post) => {
                  const targetSlug = post.slug || post.id;
                  const postUrl = `/blog/${targetSlug}`;
                  return (
                    <motion.article
                      key={post.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      className={`group rounded-2xl overflow-hidden border transition-all duration-300 flex flex-col justify-between ${
                        isDarkMode
                          ? 'bg-slate-900/60 border-slate-800 hover:border-rose-500/40 hover:shadow-xl'
                          : 'bg-white border-slate-200/80 hover:border-rose-300 hover:shadow-lg'
                      }`}
                    >
                      <div className="space-y-4">
                        <div className="relative h-48 overflow-hidden bg-slate-950">
                          <img
                            src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)}
                            alt={post.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-3 left-3 bg-rose-600 text-white font-mono text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider shadow">
                            {post.category}
                          </div>
                          {/* Option to Open in New Tab Button on image top right */}
                          <a
                            href={postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Open post in new tab"
                            aria-label={`Open "${post.title}" in new tab`}
                            className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/70 hover:bg-rose-600 text-white backdrop-blur-xs border border-white/10 transition-all opacity-80 hover:opacity-100 shadow-md cursor-pointer flex items-center justify-center group/tabbtn z-10"
                          >
                            <ExternalLink className="w-3.5 h-3.5 transition-transform group-hover/tabbtn:scale-110" />
                          </a>
                        </div>

                        <div className="p-5 space-y-3 text-left">
                          <div className="flex items-center space-x-2.5 text-[11px] text-slate-500 font-mono flex-wrap gap-y-1">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-rose-500" />
                              {formatDate(post.publishedAt)}
                            </span>
                            <span>&bull;</span>
                            <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                              <Clock className="w-3 h-3 text-rose-500" />
                              {getReadingTime(post.content, post.summary)}
                            </span>
                            <span>&bull;</span>
                            <span className="flex items-center gap-1" title={`${formatExactCommentCount(getPostCommentsCount(post, allComments))} comments`}>
                              <MessageSquare className="w-3 h-3 text-rose-500" />
                              {formatCommentCount(getPostCommentsCount(post, allComments))} comments
                            </span>
                          </div>

                          <h3 className="font-display font-bold text-base md:text-lg text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug">
                            <a
                              href={postUrl}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                  e.preventDefault();
                                  setSelectedPostId(targetSlug);
                                  setTab('blog', null, targetSlug);
                                }
                              }}
                              className="hover:underline cursor-pointer"
                            >
                              {post.title}
                            </a>
                          </h3>

                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                            {getExcerpt(post.summary || post.content)}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-slate-500 dark:text-slate-400 text-[11px] truncate">
                          By {(!post.authorName || post.authorName === 'TonyGists AI Editorial' || post.authorName === 'Tonygists Editorial Team') ? 'Tony Odijie' : post.authorName}
                        </span>
                        <div className="flex items-center space-x-2 shrink-0">
                          {/* Option to Open in New Tab */}
                          <a
                            href={postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in new tab"
                            aria-label={`Open "${post.title}" in new tab`}
                            className="px-2 py-1 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 border border-slate-200 dark:border-slate-800 transition-all flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="hidden sm:inline">New Tab</span>
                          </a>

                          <button
                            onClick={() => {
                              setSelectedPostId(targetSlug);
                              setTab('blog', null, targetSlug);
                            }}
                            className="text-rose-500 hover:text-rose-600 font-bold flex items-center gap-1 group/btn cursor-pointer py-1"
                          >
                            <span>Read Post</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Global Blogger Sidebar (4 cols on desktop, stacks below on mobile) */}
            <div className={`lg:col-span-4 w-full self-start ${sidebarSettings.stickySidebar ? 'lg:sticky lg:top-24' : ''} ${sidebarSettings.mobilePlacement === 'top' ? 'order-1 lg:order-2' : 'order-2 lg:order-2'}`}>
              <GlobalSidebar 
                pageType="home"
                onNavigate={setTab}
                isDarkMode={isDarkMode}
                sticky={sidebarSettings.stickySidebar}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5.5: Additional Active Promotional Banners / Inline Ads */}
      {inlineAds.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 space-y-4">
          {inlineAds.map((ad) => (
            <a 
              key={ad.id}
              href={ad.targetUrl && ad.targetUrl !== '#' ? ad.targetUrl : '#contact'} 
              target={ad.targetUrl?.startsWith('http') ? '_blank' : '_self'}
              rel="noopener noreferrer"
              className="block group relative overflow-hidden rounded-2xl border border-indigo-500/20 bg-slate-950/80 shadow-md hover:border-indigo-500/50 transition-all"
            >
              <div className="relative w-full flex items-center justify-center p-2 bg-slate-950/90 min-h-[90px]">
                <img 
                  referrerPolicy="no-referrer"
                  src={ad.imageUrl || undefined} 
                  alt={ad.title} 
                  className="w-full h-auto max-h-52 object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]"
                />
              </div>
              {ad.title && (
                <div className="p-3 bg-slate-900/95 border-t border-slate-800 flex justify-between items-center gap-4">
                  <span className="text-[10px] uppercase font-mono tracking-widest text-indigo-400 border border-indigo-500/40 px-2.5 py-0.5 rounded-full bg-indigo-500/10 font-bold shrink-0">
                    Sponsored Banner
                  </span>
                  <p className="text-slate-200 text-xs md:text-sm font-semibold truncate group-hover:text-indigo-400 transition-colors">
                    {ad.title}
                  </p>
                </div>
              )}
            </a>
          ))}
        </div>
      )}

      {/* 5.7: TONYGISTS APP STORE HOMEPAGE SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-left" id="tonygists-app-store">
        {/* JSON-LD Structured Data for TonyGists App Store */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "TonyGists App Store",
            "operatingSystem": "Android",
            "applicationCategory": "MobileApplication",
            "url": "https://appstore.tonygists.name.ng/",
            "description": "Discover useful, secure, and lightweight Android applications created by TonyGists. Browse our growing collection of productivity, AI, utility, media, and educational apps.",
            "publisher": {
              "@type": "Organization",
              "name": "TonyGists Media & Tech Hub",
              "url": "https://www.tonygists.name.ng"
            },
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "USD"
            }
          })
        }} />

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className={`relative rounded-3xl overflow-hidden transition-all duration-300 p-8 md:p-12 border shadow-xl hover:shadow-2xl hover:-translate-y-1 group ${
            isDarkMode 
              ? 'bg-gradient-to-br from-[#180830] via-slate-900/90 to-[#120524] border-purple-500/30 shadow-purple-950/40' 
              : 'bg-gradient-to-br from-[#FAF8FF] via-white to-[#F3EEFF] border-purple-200 shadow-purple-900/10'
          }`}
        >
          {/* Ambient Purple Glow Effects */}
          <div className="absolute -top-20 -right-20 w-96 h-96 bg-[#6A0DAD]/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

          {/* Main Section Content Grid */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            
            {/* Left Column: Heading, Subtitle, Description, Features & Actions */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Badge Header */}
              <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-[#6A0DAD]/15 border border-[#6A0DAD]/30 text-[#6A0DAD] dark:text-purple-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                <Smartphone className="w-3.5 h-3.5 text-[#6A0DAD] dark:text-purple-400" />
                <span>Official App Marketplace</span>
                <button 
                  onClick={() => copySectionUrl('tonygists-app-store')} 
                  className="hover:text-purple-600 dark:hover:text-purple-200 text-purple-400 p-0.5 rounded transition-opacity cursor-pointer ml-1"
                  title="Copy section direct link"
                  aria-label="Copy section link"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Title & Subtitle */}
              <div className="space-y-2">
                <h2 className="text-3xl md:text-4xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                  TonyGists App Store
                </h2>
                <p className="text-base md:text-lg font-bold text-[#6A0DAD] dark:text-purple-300 font-display">
                  Download trusted Android apps developed by TonyGists.
                </p>
              </div>

              {/* Description */}
              <p className="text-slate-600 dark:text-slate-300 text-sm md:text-base leading-relaxed font-normal">
                Discover useful, secure, and lightweight Android applications created by TonyGists. Browse our growing collection of productivity, AI, utility, media, and educational apps—all available in one place.
              </p>

              {/* Feature Chips / Tags Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {[
                  { icon: Smartphone, label: "Android Apps" },
                  { icon: Bot, label: "AI Tools" },
                  { icon: Zap, label: "Fast Downloads" },
                  { icon: ShieldCheck, label: "Safe & Secure" },
                  { icon: RefreshCw, label: "Regular Updates" },
                  { icon: Star, label: "Trusted Community" },
                ].map((feat, idx) => {
                  const IconComp = feat.icon;
                  return (
                    <div 
                      key={idx}
                      className={`flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        isDarkMode 
                          ? 'bg-purple-950/30 border-purple-800/40 text-purple-200 hover:border-purple-500/50' 
                          : 'bg-white/80 border-purple-100 text-slate-700 shadow-sm hover:border-purple-300'
                      }`}
                    >
                      <IconComp className="w-3.5 h-3.5 text-[#6A0DAD] dark:text-purple-400 shrink-0" />
                      <span className="truncate">{feat.label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Primary & Secondary Call To Action Buttons */}
              <div className="pt-3 flex flex-wrap items-center gap-3.5">
                <a
                  href="https://appstore.tonygists.name.ng/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3.5 rounded-xl bg-[#6A0DAD] hover:bg-[#580B92] text-white font-bold text-xs md:text-sm shadow-lg shadow-purple-900/25 hover:shadow-purple-900/40 transition-all duration-200 flex items-center space-x-2 cursor-pointer active:scale-97 font-mono uppercase tracking-wider"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Visit App Store</span>
                  <ExternalLink className="w-4 h-4 ml-0.5" />
                </a>

                <a
                  href="https://appstore.tonygists.name.ng/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-6 py-3.5 rounded-xl font-bold text-xs md:text-sm border transition-all duration-200 flex items-center space-x-2 cursor-pointer active:scale-97 font-mono uppercase tracking-wider ${
                    isDarkMode 
                      ? 'border-purple-500/40 text-purple-200 hover:bg-purple-500/15 hover:border-purple-400' 
                      : 'border-[#6A0DAD]/30 text-[#6A0DAD] bg-white/60 hover:bg-[#6A0DAD]/10 hover:border-[#6A0DAD]'
                  }`}
                >
                  <span>Browse Apps</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>

            </div>

            {/* Right Column: Featured Promo Card & Statistics */}
            <div className="lg:col-span-5 space-y-5">
              
              {/* Featured Promotional Card */}
              <div className={`p-6 rounded-2xl border text-left space-y-4 relative overflow-hidden transition-all duration-300 hover:border-[#6A0DAD]/50 ${
                isDarkMode 
                  ? 'bg-slate-950/80 border-purple-800/40 shadow-xl' 
                  : 'bg-white border-purple-200/80 shadow-md'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#6A0DAD]/15 border border-[#6A0DAD]/30 flex items-center justify-center text-[#6A0DAD] dark:text-purple-300">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Live Mobile Store
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    TonyGists App Store
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Explore lightweight, high-performance Android & AI apps built specifically for speed, security, and productivity.
                  </p>
                </div>

                <a
                  href="https://appstore.tonygists.name.ng/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#6A0DAD] hover:bg-[#580B92] text-white font-bold text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center space-x-2 shadow-md hover:shadow-lg cursor-pointer"
                >
                  <span>Explore Now</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Capability Highlights Grid (No fabricated metrics) */}
              <div className="grid grid-cols-2 gap-3">
                <div className={`p-4 rounded-2xl border text-center space-y-1 ${
                  isDarkMode ? 'bg-slate-950/60 border-purple-900/30' : 'bg-white/90 border-purple-100'
                }`}>
                  <p className="text-lg font-black font-display text-[#6A0DAD] dark:text-purple-300">Android</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider font-mono">Native APK Builds</p>
                </div>

                <div className={`p-4 rounded-2xl border text-center space-y-1 ${
                  isDarkMode ? 'bg-slate-950/60 border-purple-900/30' : 'bg-white/90 border-purple-100'
                }`}>
                  <p className="text-lg font-black font-display text-[#6A0DAD] dark:text-purple-300">Offline-First</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider font-mono">Utility &amp; Study Apps</p>
                </div>

                <div className={`p-4 rounded-2xl border text-center space-y-1 ${
                  isDarkMode ? 'bg-slate-950/60 border-purple-900/30' : 'bg-white/90 border-purple-100'
                }`}>
                  <p className="text-lg font-black font-display text-[#6A0DAD] dark:text-purple-300">Direct</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider font-mono">Release Notes &amp; Privacy</p>
                </div>

                <div className={`p-4 rounded-2xl border text-center space-y-1 ${
                  isDarkMode ? 'bg-slate-950/60 border-purple-900/30' : 'bg-white/90 border-purple-100'
                }`}>
                  <p className="text-lg font-black font-display text-emerald-600 dark:text-emerald-400">HTTPS</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider font-mono">Verified Hosting</p>
                </div>
              </div>

            </div>

          </div>
        </motion.div>
      </section>

      {/* 5.8: TONYGISTS RESEARCH & ASSIGNMENT ASSISTANCE SPOTLIGHT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-left" id="home-research">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-indigo-950/20 via-slate-900/40 to-slate-950/80 border border-slate-200 dark:border-slate-850 p-8 md:p-12 text-left group">
          <div className="absolute top-0 right-0 w-80 h-80 bg-rose-500/5 rounded-full blur-3xl -z-10"></div>
          
          <div className="flex flex-col lg:flex-row gap-10 items-stretch">
            
            <div className="lg:w-1/2 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                  <span className="font-mono font-bold text-[10px] text-rose-500 uppercase tracking-widest bg-rose-500/10 px-2.5 py-0.5 rounded-full">Academia & Consulting</span>
                </div>
                <h3 className="font-display text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  Tonygists Research & Assignment Assistance!
                </h3>
                <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-normal">
                  Elevate your educational performance with structured essay design, comprehensive bibliography compilations, custom thesis coaching, and strict Turnitin-verified plagiarism guidelines. We support local and international university students across diverse disciplines.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center space-x-3 text-xs text-slate-700 dark:text-slate-300">
                  <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>APA, MLA, Harvard, and Chicago citation standards aligned</span>
                </div>
                <div className="flex items-center space-x-3 text-xs text-slate-700 dark:text-slate-300">
                  <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>100% genuine non-AI, expert drafted coursework structures</span>
                </div>
              </div>

              <div className="pt-4 flex flex-wrap gap-4">
                <button 
                  onClick={() => setTab('research')}
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-lg hover:shadow-rose-600/10 transition-all flex items-center space-x-2 cursor-pointer hover:scale-103 active:scale-97"
                >
                  <span>Enter Interactive Research Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a 
                  href="https://research.tonygists.name.ng/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3 rounded-xl border border-slate-250 dark:border-slate-800 hover:border-rose-500/30 text-slate-800 dark:text-slate-300 text-xs font-bold transition-all flex items-center space-x-1.5 bg-white/50 dark:bg-slate-950/40 cursor-pointer"
                >
                  <span>Launch Direct Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:w-1/2 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div onClick={() => setTab('research')} className="p-5 bg-white dark:bg-slate-950/40 border border-slate-150 dark:border-slate-900 rounded-2xl hover:border-rose-500/20 transition-all text-left space-y-3 cursor-pointer group/card">
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                  <BookOpen className="w-4 h-4" />
                </div>
                <h4 className="font-display font-medium text-xs text-slate-900 dark:text-white uppercase tracking-wider group-hover/card:text-rose-500 transition-colors">Literature Reviews</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                  Thematic analysis, comprehensive conceptual frameworks, and historical synthesis across verified scholar databases.
                </p>
              </div>

              <div onClick={() => setTab('research')} className="p-5 bg-white dark:bg-slate-950/40 border border-slate-150 dark:border-slate-900 rounded-2xl hover:border-rose-500/20 transition-all text-left space-y-3 cursor-pointer group/card">
                <div className="w-9 h-9 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <h4 className="font-display font-medium text-xs text-slate-900 dark:text-white uppercase tracking-wider group-hover/card:text-rose-500 transition-colors">Task Proofreading</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                  Rigorous grammatical review, readability enhancement, structural feedback, and flow evaluation of submission packages.
                </p>
              </div>


            </div>

          </div>
        </div>
      </section>

      {/* 5.9: TONYGISTS CERTIFICATIONS FEATURE CARD / SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-left" id="home-certifications">
        <a 
          href="/certifications"
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
              e.preventDefault();
              setTab('certifications');
            }
          }}
          className={`block w-full text-left relative rounded-3xl overflow-hidden transition-all duration-300 p-8 md:p-12 border shadow-sm hover:shadow-xl hover:-translate-y-1 group cursor-pointer ${
            isDarkMode 
              ? 'bg-gradient-to-br from-amber-950/20 via-slate-900/40 to-slate-950/80 border-slate-850 hover:border-amber-500/40' 
              : 'bg-gradient-to-br from-amber-500/5 via-white to-slate-50 border-slate-200 hover:border-amber-500/40'
          }`}
        >
          <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>

          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-4 max-w-3xl">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                <span className="font-mono font-bold text-[10px] text-amber-600 dark:text-amber-400 uppercase tracking-widest bg-amber-500/10 px-2.5 py-0.5 rounded-full">Professional Credentials</span>
              </div>

              <div className="flex items-center space-x-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 group-hover:scale-110 transition-transform duration-300">
                  <Award className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                  Certifications &amp; Credentials
                </h3>
              </div>

              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-normal">
                Explore professional certifications, technical credentials, completed coursework, and documented engineering milestones.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0 w-full lg:w-auto pt-2 lg:pt-0">
              <span className="w-full lg:w-auto px-6 py-3.5 rounded-2xl bg-amber-600 group-hover:bg-amber-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-amber-600/15 transition-all flex items-center justify-center space-x-2">
                <span>View Certifications</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </div>
        </a>
      </section>

      {/* 5.10: ABOUT US & CONTACT US FEATURE CARDS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-left" id="home-about-contact">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* About Us Card */}
          <a 
            href="/about"
            onClick={(e) => {
              if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                setTab('about');
              }
            }}
            className={`block relative rounded-3xl overflow-hidden transition-all duration-300 p-8 border shadow-sm hover:shadow-xl hover:-translate-y-1 group cursor-pointer ${
              isDarkMode 
                ? 'bg-slate-900/60 border-slate-800 hover:border-rose-500/40' 
                : 'bg-white border-slate-200 hover:border-rose-500/40'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                <span className="font-mono font-bold text-[10px] text-rose-600 dark:text-rose-400 uppercase tracking-widest bg-rose-500/10 px-2.5 py-0.5 rounded-full">Company Profile</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0 group-hover:scale-110 transition-transform duration-300">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                  About Us
                </h3>
              </div>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Learn more about TonyGists Media &amp; Tech Hub, our editorial standards, leadership, and software services in Lagos, Nigeria.
              </p>
              <div className="pt-2 flex items-center text-rose-600 dark:text-rose-400 font-bold text-xs space-x-1.5 group-hover:translate-x-1 transition-transform">
                <span>Discover Our Profile</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </a>

          {/* Contact Us Card */}
          <a 
            href="/contact"
            onClick={(e) => {
              if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                setTab('contact');
              }
            }}
            className={`block relative rounded-3xl overflow-hidden transition-all duration-300 p-8 border shadow-sm hover:shadow-xl hover:-translate-y-1 group cursor-pointer ${
              isDarkMode 
                ? 'bg-slate-900/60 border-slate-800 hover:border-blue-500/40' 
                : 'bg-white border-slate-200 hover:border-blue-500/40'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                <span className="font-mono font-bold text-[10px] text-blue-600 dark:text-blue-400 uppercase tracking-widest bg-blue-500/10 px-2.5 py-0.5 rounded-full">Support &amp; Desk</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 group-hover:scale-110 transition-transform duration-300">
                  <Mail className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  Contact Us
                </h3>
              </div>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Reach out to our engineering support team or Lagos headquarters. Submit ticket inquiries, book consultations, or connect via WhatsApp.
              </p>
              <div className="pt-2 flex items-center text-blue-600 dark:text-blue-400 font-bold text-xs space-x-1.5 group-hover:translate-x-1 transition-transform">
                <span>Get In Touch</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </a>

        </div>
      </section>

      {/* 5.11: DEDICATED DONATIONS / SUPPORT CALLOUT CARD */}
      {(siteSettings?.donationPageEnabled !== false && siteSettings?.donationShowHomepageCta !== false) && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 text-left" id="home-donations-cta">
          <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-emerald-950/80 via-slate-900 to-indigo-950/80 border border-emerald-500/30 p-8 md:p-10 shadow-lg group">
            <div className="absolute top-0 right-0 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl -z-10"></div>
            
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center space-x-2 border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-mono font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                  <Heart className="w-3.5 h-3.5 fill-emerald-400/20" />
                  <span>Support Our Mission</span>
                </div>

                <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {siteSettings?.donationHeroTitle || "Support TonyGists"} &mdash; {siteSettings?.donationHeroSubtitle || "Help Us Keep Building and Serving"}
                </h3>

                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                  {siteSettings?.donationHomepageCtaSubtitle || "Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services. We accept Paystack and PayPal."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto shrink-0">
                {siteSettings?.donationHomepageCtaDestination && siteSettings.donationHomepageCtaDestination.startsWith('http') ? (
                  <a
                    href={siteSettings.donationHomepageCtaDestination}
                    target={siteSettings.donationHomepageCtaOpenInNewTab !== false ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm px-7 py-3.5 rounded-xl shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center space-x-2 active:scale-95 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{siteSettings?.donationHomepageCtaButtonText || siteSettings?.donationHomepageCtaText || "Support TonyGists / Make a Payment"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <button
                    onClick={() => setTab('donations-payment')}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm px-7 py-3.5 rounded-xl shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center space-x-2 active:scale-95 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{siteSettings?.donationHomepageCtaButtonText || siteSettings?.donationHomepageCtaText || "Support TonyGists / Make a Payment"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Ad Placement Slot 2 and Newsletter Block */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" id="newsletter-bulletin">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-blue-900/60 via-slate-900 to-rose-900/60 border border-slate-800 p-8 md:p-12 text-left group">
          
          <div className="absolute top-0 right-0 w-80 h-80 bg-rose-600/15 rounded-full blur-3xl -z-10"></div>
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-600/15 rounded-full blur-3xl -z-10"></div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-4">
              <span className="text-blue-400 font-mono text-xs uppercase tracking-widest font-bold">STAY SYNCHRONIZED</span>
              <h3 className="font-display text-2xl md:text-3xl font-bold text-white flex items-center space-x-2">
                <span>Subscribe to TonyGists Tech Bulletin</span>
                <button 
                  onClick={() => copySectionUrl('newsletter-bulletin')} 
                  className="opacity-0 group-hover:opacity-100 hover:text-rose-500 text-slate-500 p-1 rounded transition-opacity ml-1 cursor-pointer"
                  title="Copy section direct link"
                >
                  <LinkIcon className="w-5 h-5" />
                </button>
              </h3>
              <p className="text-slate-300 text-sm md:text-base leading-relaxed">
                Receive weekly blueprints, CBT program releases, school system updates, and discounts on our web scripts. No spam, withdraw anytime.
              </p>
            </div>

            <div>
              <form onSubmit={handleSubscribe} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail className="absolute left-4 top-3.5 h-5 w-5 text-slate-500" />
                    <input 
                      type="text" 
                      placeholder="Your professional email (or paste multiple emails)" 
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3.5 pl-12 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
                    />
                  </div>
                  <button 
                    type="submit" 
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm px-6 py-3.5 rounded-xl transition-all duration-300 transform active:scale-95 flex items-center justify-center space-x-2 cursor-pointer"
                  >
                    <span>Keep Me Synced</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkModalInitialText(newsletterEmail);
                      setIsBulkModalOpen(true);
                    }}
                    className="text-rose-400 hover:text-rose-300 font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer group"
                  >
                    <Users className="w-3.5 h-3.5 text-rose-400 group-hover:scale-110 transition-transform" />
                    <span>Add Bulk Email Subscriptions</span>
                  </button>
                  <span className="text-slate-500 text-[11px]">Paste multiple addresses separated by commas, newlines, or spaces</span>
                </div>

                {subscribeError && (
                  <p className="text-rose-400 text-xs font-semibold">{subscribeError}</p>
                )}
                {subscribedMessage && (
                  <p className="text-emerald-400 text-xs font-semibold">{subscribedMessage}</p>
                )}
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Bulk Subscriber Modal */}
      <BulkSubscriberModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        initialText={bulkModalInitialText}
        sourceContext="homepage"
        onSuccess={(stats) => {
          setSubscribedMessage(`Welcome! Successfully subscribed ${stats.totalIdentified} email addresses (${stats.newSubscribers} newly added, ${stats.resubscribed} restored, ${stats.alreadyActive} already active)!`);
          setNewsletterEmail('');
          setTimeout(() => setSubscribedMessage(''), 10000);
        }}
      />
    </div>
  );
};
