import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Award,
  Calendar,
  Clock,
  CreditCard,
  ExternalLink,
  Heart,
  Link as LinkIcon,
  Mail,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AdPlacement,
  BlogPost,
  Comment,
  SidebarSettings,
  SitePage,
  SiteSettings,
} from '../../types';
import {
  DEFAULT_SIDEBAR_SETTINGS,
  extractEmailsFromText,
  fetchSidebarSettings,
  fetchSitePages,
  formatCommentCount,
  formatExactCommentCount,
  getPostCommentsCount,
  parseToMs,
  subscribeToAds,
  subscribeToBlogPosts,
  subscribeToComments,
  subscribeToNewsletter,
  subscribeToSitePages,
} from '../../lib/db';
import { PRIORITY_EDITORIAL_CATEGORIES } from '../../lib/blogAutomation';
import { getUniquePostImage } from '../../lib/blogDeduplication';
import { TestimonialCarousel } from '../TestimonialCarousel';
import { BulkSubscriberModal } from '../common/BulkSubscriberModal';
import { GlobalSidebar } from '../sidebar/GlobalSidebar';
import {
  ACCENT_TOKENS,
  ECOSYSTEM_CATEGORY_HUBS,
  ECOSYSTEM_SERVICES,
  EcosystemCategory,
  filterEcosystemServices,
} from '../home/ecosystemData';
import { HeroSection } from '../home/HeroSection';
import { FeaturedServices } from '../home/FeaturedServices';
import { SearchBar } from '../home/SearchBar';
import { ServiceCategories } from '../home/ServiceCategories';
import { ServiceCard } from '../home/ServiceCard';
import { AboutSection } from '../home/AboutSection';
import { ContactSection } from '../home/ContactSection';
import { GalleryShowcaseSection } from '../home/GalleryShowcaseSection';
import { HomepageCountdownSection } from '../home/HomepageCountdownSection';

interface HomeViewProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
  setSelectedPostId: (id: string | null) => void;
  isDarkMode: boolean;
  siteSettings: SiteSettings | null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  setTab,
  setSelectedPostId,
  isDarkMode,
  siteSettings,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [allComments, setAllComments] = useState<Comment[]>([]);
  const [sitePages, setSitePages] = useState<SitePage[]>([]);

  const [selectedCategory, setSelectedCategory] = useState<EcosystemCategory>('All Services');
  const [searchQuery, setSearchQuery] = useState('');
  const [showBackToTop, setShowBackToTop] = useState(false);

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
    const onSettingsUpdate = (e: CustomEvent<SidebarSettings>) => {
      if (e.detail) setSidebarSettings(e.detail);
    };
    window.addEventListener('tonygists:sidebar-settings-updated', onSettingsUpdate as EventListener);
    return () =>
      window.removeEventListener('tonygists:sidebar-settings-updated', onSettingsUpdate as EventListener);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 480);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    fetchSitePages().then((pages) => {
      if (active) setSitePages(pages);
    });
    const unsubSitePages = subscribeToSitePages((pages) => {
      if (active) setSitePages(pages);
    });
    const unsubPosts = subscribeToBlogPosts((data) => {
      if (active) setPosts(data);
    });
    const unsubAds = subscribeToAds((data) => {
      if (active) setAds(data);
    });
    const unsubComments = subscribeToComments((data) => {
      if (active) setAllComments(data);
    });

    return () => {
      active = false;
      unsubSitePages();
      unsubPosts();
      unsubAds();
      unsubComments();
    };
  }, []);

  const scrollToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const copySectionUrl = (sectionId: string) => {
    const url = `${window.location.origin}/#${sectionId}`;
    navigator.clipboard.writeText(url);
    window.history.pushState(null, '', `/#${sectionId}`);

    const toast = document.createElement('div');
    toast.className =
      'fixed bottom-20 left-6 z-50 bg-slate-900 border border-slate-800 text-white text-xs px-3.5 py-2.5 rounded-xl shadow-lg flex items-center gap-2';
    toast.innerHTML = `<span class="text-emerald-400 font-bold">&#10003;</span> <span>Section link copied</span>`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubscribeError('');
    const raw = (newsletterEmail || '').trim();
    if (!raw) {
      setSubscribeError('Please enter a valid email address or paste a list of emails.');
      return;
    }

    const extraction = extractEmailsFromText(raw);
    if (extraction.validEmails.length > 1) {
      setBulkModalInitialText(raw);
      setIsBulkModalOpen(true);
      return;
    }

    const cleanEmail = extraction.validEmails[0] || raw.toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setSubscribeError('Please enter a valid email address.');
      return;
    }

    try {
      const res = await subscribeToNewsletter(cleanEmail);
      if (res.status === 'resubscribed') {
        setSubscribedMessage('Welcome back! You have been subscribed to the TonyGists newsletter.');
      } else if (res.status === 'already_subscribed') {
        setSubscribedMessage('Welcome! You are already subscribed to the TonyGists newsletter.');
      } else {
        setSubscribedMessage('Welcome! You have been added to our newsletter list.');
      }
      setNewsletterEmail('');
      setTimeout(() => setSubscribedMessage(''), 8000);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Could not subscribe right now. Please try again.';
      setSubscribeError(message);
    }
  };

  const formatDate = (dateVal: unknown) => {
    if (!dateVal) return 'Recently';
    try {
      const ms = parseToMs(dateVal);
      if (ms <= 0) return 'Recently';
      const d = new Date(ms);
      return isNaN(d.getTime())
        ? 'Recently'
        : d.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          });
    } catch {
      return 'Recently';
    }
  };

  const getExcerpt = (contentOrSummary: string) => {
    if (!contentOrSummary) return '';
    const clean = contentOrSummary.replace(/<[^>]*>?/gm, '').trim();
    return clean.length > 125 ? clean.substring(0, 125) + '...' : clean;
  };

  const getReadingTime = (content: string, summary: string) => {
    const text = (content || '') + ' ' + (summary || '');
    const words = text.split(/\s+/).filter(Boolean).length;
    const time = Math.max(1, Math.ceil(words / 200));
    return `${time} min read`;
  };

  const filteredServices = useMemo(
    () => filterEcosystemServices(ECOSYSTEM_SERVICES, selectedCategory, searchQuery),
    [selectedCategory, searchQuery]
  );

  const editorialPosts = posts.filter(
    (p) =>
      !p.isComplianceDocument &&
      p.category !== 'App Privacy Policies' &&
      (p.status || 'published') === 'published'
  );

  const trendingPosts = (
    editorialPosts.filter((p) => p.isTrending).length > 0
      ? editorialPosts.filter((p) => p.isTrending)
      : editorialPosts
  ).slice(0, 4);

  // Ads only render after AdSense / monetization approval is explicitly enabled
  const adsApproved = siteSettings?.adsEnabled === true;
  const headerAd = adsApproved
    ? ads.find((a) => (a.slot === 'header' || a.slot === 'post-top') && a.isActive) ||
      ads.find((a) => a.isActive)
    : undefined;
  const inlineAds = adsApproved ? ads.filter((a) => a.id !== headerAd?.id && a.isActive) : [];

  const sthPage = sitePages.find((p) => p.pageId === 'smart-test-hub');

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 transition-colors duration-200">
      {/* Structured Data for TonyGists App Store */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'TonyGists App Store',
            operatingSystem: 'Android',
            applicationCategory: 'MobileApplication',
            url: 'https://appstore.tonygists.name.ng/',
            description:
              'Official mobile applications, productivity utilities, and educational software distributed by TonyGists.',
            publisher: {
              '@type': 'Organization',
              name: 'TonyGists Media & Tech Hub',
              url: 'https://www.tonygists.name.ng',
            },
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
          }),
        }}
      />

      {/* 1. HERO SECTION */}
      <HeroSection
        onExploreEcosystem={() => scrollToSection('ecosystem-overview')}
        onDiscoverServices={() => scrollToSection('ecosystem-services')}
        onContactClick={() => setTab('contact')}
        onOpenEditorial={() => setTab('blog')}
        heroTitleOverride={siteSettings?.heroTitle}
        heroSubtitleOverride={siteSettings?.heroSubtitle}
      />

      <div className="space-y-16 sm:space-y-20">
        {/* LIVE SMART COUNTDOWN SHOWCASE */}
        <HomepageCountdownSection isDarkMode={isDarkMode} />

        {/* Optional Approved Header Banner */}
        {headerAd && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
            <a
              href={headerAd.targetUrl && headerAd.targetUrl !== '#' ? headerAd.targetUrl : '#contact'}
              target={headerAd.targetUrl?.startsWith('http') ? '_blank' : '_self'}
              rel="noopener noreferrer"
              className="block rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:shadow-md transition-all"
            >
              <div className="w-full flex items-center justify-center p-2 min-h-[80px]">
                <img
                  referrerPolicy="no-referrer"
                  src={headerAd.imageUrl || undefined}
                  alt={headerAd.title}
                  className="w-full h-auto max-h-40 object-contain rounded-xl"
                />
              </div>
            </a>
          </div>
        )}

        {/* 2. ECOSYSTEM OVERVIEW / 6 SOLUTION CATEGORY HUBS */}
        <section
          id="ecosystem-overview"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 text-left"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF]">
                Ecosystem Overview
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#10152B] dark:text-white tracking-tight">
                One Ecosystem. Endless Possibilities.
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              Navigate directly into each TonyGists technology pillar across communication, productivity, education, enterprise operations, and creative tools.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {ECOSYSTEM_CATEGORY_HUBS.map((hub) => {
              const token = ACCENT_TOKENS[hub.accent];
              return (
                <a
                  key={hub.id}
                  href={hub.path}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault();
                      setTab(hub.tabId);
                    }
                  }}
                  className={`group rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200/90 dark:border-slate-800 ${token.borderHover} p-6 shadow-xs hover:shadow-lg transition-all flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${token.badgeText}`}>
                        {hub.title}
                      </span>
                      <ArrowRight className={`w-4 h-4 ${token.iconText} transition-transform group-hover:translate-x-0.5`} />
                    </div>
                    <h3 className="font-display font-extrabold text-lg text-[#10152B] dark:text-white group-hover:text-[#315BFF] dark:group-hover:text-[#7FA0FF] transition-colors">
                      {hub.headline}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {hub.summary}
                    </p>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80 truncate">
                    {hub.platforms.join(' · ')}
                  </p>
                </a>
              );
            })}

            {/* Dedicated Ecosystem Platform Card: TonyGists Weddings */}
            <a
              href="https://wed.tonygists.name.ng"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TonyGists Weddings — Explore Platform"
              className={`group relative overflow-hidden sm:col-span-2 lg:col-span-3 rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200/90 dark:border-slate-800 ${ACCENT_TOKENS.rose.borderHover} p-6 sm:p-7 shadow-xs hover:shadow-xl hover:shadow-pink-500/5 dark:hover:shadow-black/30 transition-all duration-300`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#EC4899]/10 via-[#6C35D9]/5 to-transparent opacity-80 group-hover:opacity-100 transition-opacity duration-300"
              />
              <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-8 space-y-3 text-left">
                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-2xl ${ACCENT_TOKENS.rose.iconBg} ${ACCENT_TOKENS.rose.iconText} border border-[#EC4899]/20 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105`}
                      aria-hidden="true"
                    >
                      <Heart className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <p className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${ACCENT_TOKENS.rose.badgeText}`}>
                        Weddings &amp; Celebrations
                      </p>
                      <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#10152B] dark:text-white tracking-tight group-hover:text-[#DB2777] dark:group-hover:text-[#F472B6] transition-colors">
                        TonyGists Weddings
                      </h3>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                    Your complete wedding companion. Discover wedding inspiration, connect with vendors, explore wedding services, and plan your perfect celebration.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-4">
                    <span
                      className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm shadow-md transition-colors whitespace-nowrap ${ACCENT_TOKENS.rose.buttonBg}`}
                    >
                      <span>Explore Platform</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      wed.tonygists.name.ng
                    </span>
                  </div>
                </div>

                {/* Wedding-themed preview visual matching existing ecosystem UI cards */}
                <div
                  aria-hidden="true"
                  className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-pink-50/90 via-white to-rose-50/70 dark:from-[#1B132C] dark:via-slate-900/95 dark:to-[#241227] border border-[#EC4899]/20 dark:border-[#EC4899]/25 p-4 space-y-2.5 text-left"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pb-1 border-b border-pink-200/60 dark:border-pink-500/20">
                    <span className="font-semibold text-[#DB2777] dark:text-[#F472B6] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Wedding Companion
                    </span>
                    <Heart className="w-3.5 h-3.5 text-[#EC4899] fill-[#EC4899]/20" />
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-pink-100 dark:border-slate-800 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
                      Wedding Inspiration
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-pink-100 dark:border-slate-800 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
                      Vendors &amp; Services
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-pink-100 dark:border-slate-800 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
                      Celebration Planning
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </div>
            </a>
          </div>
        </section>

        {/* 3. FEATURED DIGITAL SOLUTIONS (BENTO GRID) */}
        <FeaturedServices />

        {/* 4 & 5. COMPLETE SERVICE DIRECTORY WITH LIVE SEARCH & CATEGORIES */}
        <section
          id="ecosystem-services"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 text-left"
        >
          <div className="space-y-6 mb-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF]">
                  Complete Ecosystem Directory
                </p>
                <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#10152B] dark:text-white tracking-tight">
                  Explore the TonyGists Ecosystem
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Filter by discipline or search directly across communication, productivity, CBT education, workforce administration, and independent creative records.
                </p>
              </div>

              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                totalMatches={filteredServices.length}
                totalServices={ECOSYSTEM_SERVICES.length}
              />
            </div>

            <ServiceCategories
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
            />
          </div>

          {filteredServices.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredServices.map((service) => {
                const isDynamicSth = service.sitePageId === 'smart-test-hub' && sthPage;
                return (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    resolvedUrl={
                      isDynamicSth && sthPage.externalUrl
                        ? sthPage.externalUrl
                        : service.externalUrl
                    }
                    resolvedTitle={isDynamicSth ? sthPage.title : service.name}
                    resolvedDescription={isDynamicSth ? sthPage.description : service.description}
                    onNavigateInternal={(targetTab, itemId, pushPath) => {
                      setTab(targetTab, itemId ?? undefined);
                      if (pushPath && window.history) {
                        window.history.pushState(null, '', pushPath);
                      }
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
              <p className="font-display font-bold text-lg text-slate-900 dark:text-white">
                No platforms matched your current filter
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Try clearing your search term or switching back to All Services to browse the full TonyGists ecosystem.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All Services');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-xs transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            </div>
          )}
        </section>

        {/* 5. ABOUT TONYGISTS & WHY TONYGISTS */}
        <AboutSection
          onOpenAbout={() => setTab('about')}
          onExploreServices={() => setTab('services')}
        />

        {/* 5B. GALLERY PICTURES & MOMENTS */}
        <GalleryShowcaseSection
          isDarkMode={isDarkMode}
          onViewAllGallery={() => setTab('gallery-pictures')}
          onOpenAlbum={(slug) => setTab('gallery-pictures', slug)}
        />

        {/* 6. LATEST EDITORIAL JOURNAL ARTICLES & SIDEBAR */}
        <section
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left"
          id="newest-blog-posts"
        >
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="space-y-2">
                <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-rose-600 dark:text-rose-400">
                  TonyGists Editorial &amp; Analysis
                </p>
                <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-950 dark:text-white tracking-tight">
                  Latest Articles &amp; Practical Guides
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                  Technology briefings, artificial intelligence walkthroughs, software engineering tutorials, cybersecurity advice, and Nigerian digital skills coverage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('blog')}
                className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-rose-600 dark:bg-rose-600 dark:hover:bg-rose-500 text-white font-display font-bold text-xs shadow-sm transition-colors flex items-center gap-2 cursor-pointer w-fit shrink-0"
              >
                <span>Explore All Articles ({editorialPosts.length})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Main Articles Grid */}
              <div
                className={`lg:col-span-8 ${
                  sidebarSettings.mobilePlacement === 'top'
                    ? 'order-2 lg:order-1'
                    : 'order-1 lg:order-1'
                }`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {editorialPosts.slice(0, 6).map((post) => {
                    const targetSlug = post.slug || post.id;
                    const postUrl = `/blog/${targetSlug}`;
                    const isAwardPost = post.category === 'Awards & Recognition' || Boolean(post.awardTitle || post.awardOfficialUrl);
                    return (
                      <motion.article
                        key={post.id}
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        whileInView={{ opacity: 1 }}
                        viewport={{ once: true }}
                        className={`group rounded-2xl overflow-hidden border shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between ${
                          isAwardPost
                            ? 'bg-white dark:bg-[#140a24] border-amber-500/50 dark:border-amber-400/40 hover:border-amber-400'
                            : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-500/40'
                        }`}
                      >
                        <div>
                          <div className="relative h-48 overflow-hidden bg-slate-100 dark:bg-slate-950">
                            <img
                              src={getUniquePostImage(
                                post.title,
                                post.category,
                                post.imageUrl,
                                post.content
                              )}
                              alt={post.imageAlt || post.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.dataset.fallbackApplied) return;
                                img.dataset.fallbackApplied = '1';
                                img.src = getUniquePostImage(post.title, post.category, '', post.content);
                              }}
                            />
                            <a
                              href={postUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Open post in new tab"
                              aria-label={`Open "${post.title}" in new tab`}
                              className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/75 hover:bg-blue-600 text-white backdrop-blur-xs border border-white/10 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>

                          <div className="p-5 space-y-2.5 text-left">
                            <p className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                              isAwardPost
                                ? 'text-purple-900 dark:text-amber-300'
                                : 'text-blue-600 dark:text-blue-400'
                            }`}>
                              {post.category}{isAwardPost && post.awardYear ? ` (${post.awardYear})` : ''} &middot; {formatDate(post.publishedAt)} &middot;{' '}
                              {getReadingTime(post.content, post.summary)}
                            </p>

                            <h3 className={`font-display font-bold text-base sm:text-lg text-slate-950 dark:text-white transition-colors line-clamp-2 leading-snug ${
                              isAwardPost
                                ? 'group-hover:text-purple-800 dark:group-hover:text-amber-300'
                                : 'group-hover:text-blue-600 dark:group-hover:text-blue-400'
                            }`}>
                              <a
                                href={postUrl}
                                onClick={(e) => {
                                  if (
                                    !e.ctrlKey &&
                                    !e.metaKey &&
                                    !e.shiftKey &&
                                    e.button === 0
                                  ) {
                                    e.preventDefault();
                                    setSelectedPostId(targetSlug);
                                    setTab('blog', null, targetSlug);
                                  }
                                }}
                              >
                                {post.title}
                              </a>
                            </h3>

                            <p className="text-sm md:text-[15px] font-medium text-[#374151] dark:text-slate-300 line-clamp-3 leading-[1.6]">
                              {getExcerpt(post.summary || post.content)}
                            </p>
                          </div>
                        </div>

                        <div className={`px-5 pb-5 pt-3 border-t flex items-center justify-between text-xs gap-2 ${
                          isAwardPost ? 'border-amber-500/25 dark:border-amber-400/20' : 'border-slate-100 dark:border-slate-800/80'
                        }`}>
                          <span
                            className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate"
                            title={`${formatExactCommentCount(
                              getPostCommentsCount(post, allComments)
                            )} comments`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {!post.authorName ||
                              post.authorName === 'TonyGists AI Editorial' ||
                              post.authorName === 'Tonygists Editorial Team'
                                ? 'Tony Odijie'
                                : post.authorName}
                            </span>
                            <span>&middot;</span>
                            <MessageSquare className="w-3 h-3 shrink-0" />
                            <span>{formatCommentCount(getPostCommentsCount(post, allComments))}</span>
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPostId(targetSlug);
                              setTab('blog', null, targetSlug);
                            }}
                            className={`hover:underline font-display font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                              isAwardPost
                                ? 'text-purple-900 dark:text-amber-300'
                                : 'text-blue-600 dark:text-blue-400'
                            }`}
                          >
                            <span>{isAwardPost ? 'Read Full Story' : 'Read'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>

                {/* Featured Guides & Editorial Desks Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-10">
                  <div className="space-y-4" id="trending-tech">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5 group">
                      <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                        Featured Editorial Guides
                      </h3>
                      <button
                        type="button"
                        onClick={() => copySectionUrl('trending-tech')}
                        className="text-slate-400 hover:text-blue-600 p-1 rounded cursor-pointer"
                        title="Copy section direct link"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {trendingPosts.map((p, idx) => (
                        <div key={p.id} className="py-3.5 flex items-start gap-3.5">
                          <span className="font-mono text-2xl font-extrabold text-slate-300 dark:text-slate-700 leading-none">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <span className="truncate">{p.category}</span>
                              <span>&middot;</span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <Clock className="w-3 h-3" />
                                {getReadingTime(p.content, p.summary)}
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
                              className="text-sm font-display font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 leading-snug block"
                            >
                              {p.title}
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4" id="popular-categories">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                      <h3 className="font-display font-bold text-lg text-slate-950 dark:text-white">
                        Editorial Desks
                      </h3>
                      <button
                        type="button"
                        onClick={() => copySectionUrl('popular-categories')}
                        className="text-slate-400 hover:text-blue-600 p-1 rounded cursor-pointer"
                        title="Copy section direct link"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PRIORITY_EDITORIAL_CATEGORIES.map((categoryName) => (
                        <button
                          key={categoryName}
                          type="button"
                          onClick={() => {
                            setTab('blog');
                            setTimeout(() => {
                              window.dispatchEvent(
                                new CustomEvent('tonygists:category', {
                                  detail: { category: categoryName },
                                })
                              );
                            }, 50);
                          }}
                          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/50 transition-colors text-left flex items-center justify-between gap-2 group cursor-pointer"
                        >
                          <span className="font-display font-bold text-xs text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                            {categoryName}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Global Sidebar */}
              <div
                className={`lg:col-span-4 w-full self-start ${
                  sidebarSettings.mobilePlacement === 'top'
                    ? 'order-1 lg:order-2'
                    : 'order-2 lg:order-2'
                }`}
              >
                <GlobalSidebar
                  pageType="home"
                  onNavigate={setTab}
                  isDarkMode={isDarkMode}
                  sticky={false}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Optional Approved Inline Promotional Banners */}
        {inlineAds.length > 0 && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            {inlineAds.map((ad) => (
              <a
                key={ad.id}
                href={ad.targetUrl && ad.targetUrl !== '#' ? ad.targetUrl : '#contact'}
                target={ad.targetUrl?.startsWith('http') ? '_blank' : '_self'}
                rel="noopener noreferrer"
                className="block rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:shadow-md transition-all"
              >
                <div className="w-full flex items-center justify-center p-2 min-h-[80px]">
                  <img
                    referrerPolicy="no-referrer"
                    src={ad.imageUrl || undefined}
                    alt={ad.title}
                    className="w-full h-auto max-h-52 object-contain rounded-xl"
                  />
                </div>
              </a>
            ))}
          </div>
        )}

        {/* Testimonials Carousel */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TestimonialCarousel isDarkMode={isDarkMode} />
        </section>

        {/* Certifications & Credentials Spotlight + Support Callout */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 text-left">
          <a
            href="/certifications"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                e.preventDefault();
                setTab('certifications');
              }
            }}
            className="block rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400/60 p-7 sm:p-9 shadow-xs hover:shadow-lg transition-all group"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                    Professional Credentials
                  </p>
                  <h3 className="font-display font-extrabold text-xl sm:text-2xl text-slate-950 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    Certifications &amp; Technical Credentials
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Review verified technical training milestones, coursework, and documented engineering credentials.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-600 group-hover:bg-amber-700 text-white font-display font-bold text-xs sm:text-sm shrink-0 transition-colors">
                <span>View Certifications</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </a>

          {siteSettings?.donationPageEnabled !== false &&
            siteSettings?.donationShowHomepageCta !== false && (
              <div
                id="home-donations-cta"
                className="rounded-3xl bg-gradient-to-r from-emerald-50 via-white to-teal-50 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-500/30 p-7 sm:p-9"
              >
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5" />
                      <span>Support Our Mission</span>
                    </p>
                    <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-950 dark:text-white tracking-tight">
                      {siteSettings?.donationHeroTitle || 'Support TonyGists'} &mdash;{' '}
                      {siteSettings?.donationHeroSubtitle || 'Help Us Keep Building'}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {siteSettings?.donationHomepageCtaSubtitle ||
                        'Your support helps TonyGists continue developing digital platforms, educational resources, and practical software tools.'}
                    </p>
                  </div>

                  <div className="shrink-0 w-full lg:w-auto">
                    {siteSettings?.donationHomepageCtaDestination &&
                    siteSettings.donationHomepageCtaDestination.startsWith('http') ? (
                      <a
                        href={siteSettings.donationHomepageCtaDestination}
                        target={
                          siteSettings.donationHomepageCtaOpenInNewTab !== false
                            ? '_blank'
                            : undefined
                        }
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm shadow-md transition-colors"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>
                          {siteSettings?.donationHomepageCtaButtonText ||
                            siteSettings?.donationHomepageCtaText ||
                            'Support TonyGists / Make a Payment'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTab('donations-payment')}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm shadow-md transition-colors cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>
                          {siteSettings?.donationHomepageCtaButtonText ||
                            siteSettings?.donationHomepageCtaText ||
                            'Support TonyGists / Make a Payment'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
        </section>

        {/* 7. CONTACT & SUPPORT SECTION */}
        <ContactSection
          siteSettings={siteSettings}
          onContactClick={() => setTab('contact')}
          onExploreAllClick={() => scrollToSection('ecosystem-services')}
        />

        {/* 8. NEWSLETTER SUBSCRIPTION BULLETIN */}
        <section
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left"
          id="newsletter-bulletin"
        >
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 sm:p-10 shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-3">
                <p className="text-xs font-mono font-semibold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
                  Stay Synchronized
                </p>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-950 dark:text-white">
                    Subscribe to TonyGists Tech Bulletin
                  </h3>
                  <button
                    type="button"
                    onClick={() => copySectionUrl('newsletter-bulletin')}
                    className="text-slate-400 hover:text-blue-600 p-1 rounded cursor-pointer"
                    title="Copy section direct link"
                  >
                    <LinkIcon className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Receive product releases, editorial guides, Smart Test Hub updates, and engineering notes directly in your inbox. Unsubscribe anytime.
                </p>
              </div>

              <div className="lg:col-span-6">
                <form onSubmit={handleSubscribe} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Your email address (or paste multiple emails)"
                        value={newsletterEmail}
                        onChange={(e) => setNewsletterEmail(e.target.value)}
                        required
                        className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 py-3.5 pl-11 pr-4 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-sm transition-colors cursor-pointer shrink-0"
                    >
                      Keep Me Synced
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setBulkModalInitialText(newsletterEmail);
                        setIsBulkModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Add Bulk Email Subscriptions</span>
                    </button>
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                      Supports comma, space, or newline separated emails
                    </span>
                  </div>

                  {subscribeError && (
                    <p className="text-rose-600 dark:text-rose-400 text-xs font-semibold">
                      {subscribeError}
                    </p>
                  )}
                  {subscribedMessage && (
                    <p className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                      {subscribedMessage}
                    </p>
                  )}
                </form>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Smooth Back-to-Top Button (Bottom-Left to avoid Bottom-Right Chat/Activity widgets) */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
          }
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-20 p-3 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-lg hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-all cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Bulk Subscriber Modal */}
      <BulkSubscriberModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        initialText={bulkModalInitialText}
        sourceContext="homepage"
        onSuccess={(stats) => {
          setSubscribedMessage(
            `Welcome! Successfully subscribed ${stats.totalIdentified} email addresses (${stats.newSubscribers} newly added, ${stats.resubscribed} restored, ${stats.alreadyActive} already active)!`
          );
          setNewsletterEmail('');
          setTimeout(() => setSubscribedMessage(''), 10000);
        }}
      />
    </div>
  );
};
