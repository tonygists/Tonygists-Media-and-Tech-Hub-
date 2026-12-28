import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
  Mail,
  Phone,
  ExternalLink,
  ChevronDown,
  Search,
  Sun,
  Moon,
  ArrowRight,
  BookOpen,
  Compass,
  FolderKanban,
  FileText,
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { fetchContactHubs, fetchSiteSettings, subscribeToContactHubs, subscribeToSiteSettings } from '../lib/db';
import { resolveAllSocialLinks, SocialIcon } from '../lib/socialUtils';
import { ContactHub, SiteSettings, SitePage } from '../types';
import { CustomHtmlRenderer } from './CustomHtmlInjections';
import {
  ACCENT_TOKENS,
  ECOSYSTEM_CATEGORY_HUBS,
  searchEcosystemCatalog,
} from './home/ecosystemData';
import { ServiceIconBadge } from './home/ServiceIconBadge';

interface HeaderProps {
  currentTab?: string;
  tab?: string;
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
  user: FirebaseUser | null;
  isAdmin: boolean;
  onLogin: (forAdmin?: boolean) => void;
  onLogout?: () => void;
  isDarkMode: boolean;
  setDarkMode?: (val: boolean) => void;
  toggleTheme?: () => void;
  sitePages?: SitePage[];
  siteSettings?: SiteSettings | null;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  tab,
  setTab,
  user,
  isAdmin,
  onLogin,
  onLogout,
  isDarkMode,
  setDarkMode,
  toggleTheme,
  sitePages,
  siteSettings,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'explore' | 'products' | 'services' | 'solutions' | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<'explore' | 'products' | 'solutions' | 'policies' | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const activeTab = currentTab || tab || 'home';
  const navContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setOpenDropdown(null);
      }
    };
    window.addEventListener('click', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (searchModalOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchModalOpen]);

  const handleDarkModeToggle = () => {
    if (setDarkMode) {
      setDarkMode(!isDarkMode);
    } else if (toggleTheme) {
      toggleTheme();
    }
  };

  const checkPublished = (id: string) => {
    if (id === 'donations-payment') {
      if (siteSettings?.donationPageEnabled === false || siteSettings?.donationShowInNav === false) {
        return false;
      }
    }
    if (!sitePages) return true;
    const mapId: Record<string, string> = {
      videocall: 'video-call',
      'video-call': 'video-call',
      appstore: 'downloads',
      downloads: 'downloads',
      'tonygists-mail': 'tonygists-mail',
      'donations-payment': 'donations-payment',
      blog: 'blog',
      services: 'services',
      'tonygists-money-transfer': 'tonygists-money-transfer',
      products: 'products',
      portfolio: 'portfolio',
      'rss-feed': 'rss-feed',
      research: 'research',
      'smart-test-hub': 'smart-test-hub',
      'advert-booking': 'advert-booking',
      about: 'about',
      faq: 'faq',
      contact: 'contact',
    };
    const pageKey = mapId[id] || id;
    const sp = sitePages.find((p) => p.pageId === pageKey);
    return sp ? sp.published : true;
  };

  const handleInternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetTab: string,
    itemId?: string | null,
    pushPath?: string
  ) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setOpenDropdown(null);
    setMobileOpen(false);
    setTab(targetTab, itemId ?? undefined);
    if (pushPath && typeof window !== 'undefined' && window.history) {
      window.history.pushState(null, '', pushPath);
    }
  };

  const sthPage = sitePages?.find((p) => p.pageId === 'smart-test-hub');

  // Explore Mega Menu Groups
  const exploreGroups = [
    {
      title: 'Communication',
      hubTab: 'communication',
      hubPath: '/communication',
      links: [
        { label: 'TonyGists Mail', href: 'https://www.tonygistsmail.name.ng/', external: true, sub: 'Webmail workspace' },
        { label: 'TonyGists Talkio', href: 'https://talkio.tonygists.name.ng', external: true, sub: 'Video meetings' },
        { label: 'TonyGists Video Call', href: 'https://videocall.tonygists.name.ng/', external: true, sub: 'Instant browser calls' },
      ],
    },
    {
      title: 'Productivity',
      hubTab: 'productivity',
      hubPath: '/productivity',
      links: [
        { label: 'TonyGists Keep', href: 'https://keep.tonygists.name.ng', external: true, sub: 'Notes & checklists' },
        { label: 'TonyGists Apps', href: '/products', internalTab: 'products', external: false, sub: 'Applications directory' },
      ],
    },
    {
      title: 'Education',
      hubTab: 'education',
      hubPath: '/education',
      links: [
        { label: 'TonyGists Smart Test Hub', href: sthPage?.externalUrl || 'https://sth.tonygists.name.ng/', external: true, sub: 'Timed CBT testing' },
        { label: 'Research & Assignment Assistance', href: 'https://research.tonygists.name.ng/', external: true, sub: 'Study & citation guide' },
      ],
    },
    {
      title: 'Business',
      hubTab: 'business',
      hubPath: '/business',
      links: [
        { label: 'TonyGists Admin Portal', href: 'https://hrm.tonygists.name.ng', external: true, sub: 'Workforce & HR portal' },
      ],
    },
    {
      title: 'Creative',
      hubTab: 'creative-tech',
      hubPath: '/creative-tech',
      links: [
        { label: 'TonyGists Copyright', href: '/copyright/', internalTab: 'copyright-verify', pushPath: '/copyright/', external: false, sub: 'Authorship & verification' },
        { label: 'Tony Odijie Portfolio', href: 'https://www.tonyodijie.com.ng/', external: true, sub: 'Engineering & architecture' },
      ],
    },
    {
      title: 'Other',
      hubTab: 'app-store',
      hubPath: '/app-store',
      links: [
        { label: 'TonyGists App Store', href: 'https://appstore.tonygists.name.ng/', external: true, sub: 'Official mobile builds' },
      ],
    },
  ];

  const productLinks = [
    { id: 'talkio', label: 'TonyGists Talkio', sub: 'Video meetings & collaboration', href: 'https://talkio.tonygists.name.ng' },
    { id: 'keep', label: 'TonyGists Keep', sub: 'Notes, ideas & checklists', href: 'https://keep.tonygists.name.ng' },
    { id: 'admin-portal', label: 'TonyGists Admin Portal', sub: 'Workforce & HR portal', href: 'https://hrm.tonygists.name.ng' },
    { id: 'appstore', label: 'TonyGists App Store', sub: 'Android & utility builds', href: 'https://appstore.tonygists.name.ng/' },
    { id: 'mail', label: 'TonyGists Mail', sub: 'Webmail & messaging', href: 'https://www.tonygistsmail.name.ng/' },
    { id: 'smart-test-hub', label: 'Smart Test Hub', sub: 'CBT assessment platform', href: sthPage?.externalUrl || 'https://sth.tonygists.name.ng/' },
    { id: 'video-call', label: 'TonyGists Video Call', sub: 'Quick browser calls', href: 'https://videocall.tonygists.name.ng/' },
  ];

  const serviceSubLinks = [
    { id: 'services', label: 'Tech & Software Services', path: '/services' },
    { id: 'products', label: 'Applications Directory', path: '/products' },
    { id: 'copyright-verify', label: 'Copyright Documentation', path: '/copyright/', pushPath: '/copyright/' },
    { id: 'mfm-certificates', label: 'MFM Certificate Verification', path: '/certificates', pushPath: '/certificates' },
    { id: 'research', label: 'Research & Assignment Portal', path: '/research' },
    { id: 'smart-test-hub', label: 'Smart Test Hub Overview', path: '/smart-test-hub' },
    { id: 'tonygists-mail', label: 'TonyGists Mail Overview', path: '/tonygists-mail' },
    { id: 'portfolio', label: 'Tony Odijie Portfolio', path: '/portfolio' },
    { id: 'downloads', label: 'Software Downloads', path: '/downloads' },
    { id: 'advert-booking', label: 'Book Advert Slot', path: '/advert-booking' },
    { id: 'donations-payment', label: siteSettings?.donationPageTitle || 'Donations / Payment', path: '/donations-payment' },
  ].filter((item) => isAdmin || checkPublished(item.id));

  const solutionSubLinks = [
    { id: 'communication', label: 'Communication Hub', path: '/communication' },
    { id: 'productivity', label: 'Productivity Hub', path: '/productivity' },
    { id: 'education', label: 'Education Solutions', path: '/education' },
    { id: 'business', label: 'Business Solutions', path: '/business' },
    { id: 'app-store', label: 'App Store Showcase', path: '/app-store' },
    { id: 'creative-tech', label: 'Creative & Tech', path: '/creative-tech' },
    { id: 'blog', label: 'Editorial Tech Journal', path: '/blog' },
    { id: 'gallery-pictures', label: 'Gallery Pictures & Moments', path: '/gallery-pictures' },
    { id: 'certifications', label: 'Certifications & Credentials', path: '/certifications' },
    { id: 'tonygists-money-transfer', label: 'Payment Integrations', path: '/services/tonygists-money-transfer' },
    { id: 'support', label: 'Help & Support Center', path: '/support' },
    { id: 'rss-feed', label: 'RSS Feed', path: '/rss' },
  ];

  const policyNavItems = [
    { id: 'author', label: 'Author: Tony Odijie', href: '/author/tony-odijie' },
    { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
    { id: 'terms', label: 'Terms and Conditions', href: '/terms' },
    { id: 'editorial', label: 'Editorial Policy', href: '/editorial-policy' },
    { id: 'disclaimer', label: 'Disclaimer', href: '/disclaimer' },
    { id: 'dmca', label: 'Copyright & DMCA Policy', href: '/copyright-policy' },
    { id: 'corrections', label: 'Corrections Policy', href: '/corrections' },
    { id: 'cookies', label: 'Cookie Policy', href: '/cookie-policy' },
    { id: 'community-guidelines', label: 'Community Guidelines', href: '/community-guidelines' },
    { id: 'sitemap', label: 'Visual Sitemap', href: '/sitemap' },
  ];

  const searchCatalog = searchEcosystemCatalog(searchQuery);
  const hasAnySearchResults =
    searchCatalog.services.length > 0 ||
    searchCatalog.categories.length > 0 ||
    searchCatalog.pages.length > 0;

  return (
    <>
      <header
        ref={navContainerRef}
        className="sticky top-0 z-50 backdrop-blur-md bg-white/92 dark:bg-[#10152B]/92 border-b border-slate-200/80 dark:border-slate-800/80 text-[#10152B] dark:text-slate-100 transition-colors duration-200"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-5">
          <div className="flex items-center justify-between min-h-16 sm:min-h-[72px] py-1.5 gap-1.5 xl:gap-2.5">
            {/* Brand Logo */}
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, 'home')}
              className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial lg:max-w-[205px] xl:max-w-[260px] 2xl:max-w-[310px] group"
            >
              {siteSettings?.logoUrl ? (
                <div className="flex items-center justify-center w-9 h-9 xl:w-10 xl:h-10 rounded-xl bg-slate-950/90 border border-slate-200/80 dark:border-slate-700 overflow-hidden shadow-sm shrink-0 group-hover:scale-105 transition-transform">
                  <img
                    src={siteSettings.logoUrl}
                    alt={siteSettings.siteTitle || 'TonyGists'}
                    className="w-full h-full object-contain p-1"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center w-9 h-9 xl:w-10 xl:h-10 rounded-xl bg-gradient-to-br from-[#315BFF] via-[#4D47EC] to-[#6C35D9] shadow-sm text-white font-display font-extrabold text-xs xl:text-sm tracking-tight shrink-0 group-hover:scale-105 transition-transform">
                  TG
                </div>
              )}
              <div className="text-left min-w-0">
                <span className="font-display font-extrabold text-[13px] sm:text-sm xl:text-[15px] tracking-tight text-[#10152B] dark:text-white block leading-tight break-words">
                  {siteSettings?.siteTitle && siteSettings.siteTitle.trim() && siteSettings.siteTitle.trim().toLowerCase() !== 'tonygists' ? (
                    siteSettings.siteTitle.trim()
                  ) : (
                    <>
                      Tony<span className="text-[#315BFF] dark:text-[#7FA0FF]">Gists</span>
                    </>
                  )}
                </span>
                <span className="text-[8px] sm:text-[8.5px] xl:text-[9px] font-mono uppercase tracking-[0.04em] xl:tracking-[0.06em] text-slate-500 dark:text-slate-400 block mt-0.5 leading-snug break-words">
                  {siteSettings?.siteDescription?.trim() || 'Media & Tech Hub'}
                </span>
              </div>
            </a>

            {/* Desktop Primary Navigation */}
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 shrink-0">
              <a
                href="/"
                onClick={(e) => handleInternalLink(e, 'home')}
                className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'home'
                    ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                Home
              </a>

              {/* Explore Mega Menu */}
              <div
                className="relative"
                onMouseEnter={() => setOpenDropdown('explore')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenDropdown(openDropdown === 'explore' ? null : 'explore');
                  }}
                  className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    ECOSYSTEM_CATEGORY_HUBS.some((h) => h.tabId === activeTab)
                      ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Explore</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'explore' && (
                  <div className="absolute -left-24 top-full pt-2 w-[660px] z-50">
                    <div className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 text-left">
                      <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#315BFF] dark:text-[#7FA0FF] font-semibold">
                            TonyGists Digital Ecosystem
                          </p>
                          <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">
                            Explore platforms grouped by discipline
                          </p>
                        </div>
                        <a
                          href="/support"
                          onClick={(e) => handleInternalLink(e, 'support')}
                          className="text-xs font-semibold text-[#315BFF] dark:text-[#7FA0FF] hover:underline"
                        >
                          Help &amp; Support
                        </a>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        {exploreGroups.map((group) => (
                          <div key={group.title} className="space-y-2">
                            <a
                              href={group.hubPath}
                              onClick={(e) => handleInternalLink(e, group.hubTab)}
                              className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-[#315BFF] dark:hover:text-[#7FA0FF]"
                            >
                              <span>{group.title}</span>
                              <ArrowRight className="w-3 h-3" />
                            </a>
                            <div className="space-y-1">
                              {group.links.map((item) =>
                                item.external ? (
                                  <a
                                    key={item.label}
                                    href={item.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setOpenDropdown(null)}
                                    className="block p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                                  >
                                    <p className="text-xs font-bold text-[#10152B] dark:text-white flex items-center justify-between gap-1">
                                      <span className="truncate">{item.label}</span>
                                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {item.sub}
                                    </p>
                                  </a>
                                ) : (
                                  <a
                                    key={item.label}
                                    href={item.href}
                                    onClick={(e) =>
                                      handleInternalLink(
                                        e,
                                        item.internalTab || 'services',
                                        null,
                                        item.pushPath
                                      )
                                    }
                                    className="block p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                                  >
                                    <p className="text-xs font-bold text-[#10152B] dark:text-white truncate">
                                      {item.label}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {item.sub}
                                    </p>
                                  </a>
                                )
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Products Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => setOpenDropdown('products')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenDropdown(openDropdown === 'products' ? null : 'products');
                  }}
                  className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'products'
                      ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Products</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'products' && (
                  <div className="absolute left-0 top-full pt-2 w-72 z-50">
                    <div className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 shadow-xl py-2">
                      <a
                        href="/products"
                        onClick={(e) => handleInternalLink(e, 'products')}
                        className="block px-4 py-2 text-xs font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                      >
                        Browse Products Catalog
                      </a>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      {productLinks.map((prod) => (
                        <a
                          key={prod.id}
                          href={prod.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpenDropdown(null)}
                          className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                        >
                          <div className="text-left">
                            <p className="text-xs font-bold text-[#10152B] dark:text-white">
                              {prod.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {prod.sub}
                            </p>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Services Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => setOpenDropdown('services')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenDropdown(openDropdown === 'services' ? null : 'services');
                  }}
                  className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    serviceSubLinks.some((s) => s.id === activeTab)
                      ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Services</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'services' && (
                  <div className="absolute left-0 top-full pt-2 w-64 z-50">
                    <div className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 shadow-xl py-2">
                      {serviceSubLinks.map((sub) => (
                        <a
                          key={sub.id}
                          href={sub.path}
                          onClick={(e) => handleInternalLink(e, sub.id, null, sub.pushPath)}
                          className={`block px-4 py-2 text-xs font-semibold transition-colors ${
                            activeTab === sub.id
                              ? 'text-[#315BFF] dark:text-[#7FA0FF] bg-[#EFF6FF] dark:bg-[#315BFF]/10'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#10152B] dark:hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Solutions Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => setOpenDropdown('solutions')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenDropdown(openDropdown === 'solutions' ? null : 'solutions');
                  }}
                  className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'blog' || activeTab === 'info-hub' || activeTab === 'support'
                      ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Solutions</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'solutions' && (
                  <div className="absolute right-0 top-full pt-2 w-64 z-50">
                    <div className="rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 shadow-xl py-2 max-h-[75vh] overflow-y-auto">
                      {solutionSubLinks.map((sub) => (
                        <a
                          key={sub.id}
                          href={sub.path}
                          onClick={(e) => handleInternalLink(e, sub.id)}
                          className={`block px-4 py-2 text-xs font-semibold transition-colors ${
                            activeTab === sub.id
                              ? 'text-[#315BFF] dark:text-[#7FA0FF] bg-[#EFF6FF] dark:bg-[#315BFF]/10'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#10152B] dark:hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </a>
                      ))}
                      <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                      <p className="px-4 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        Policies &amp; Legal
                      </p>
                      {policyNavItems.map((pol) => (
                        <a
                          key={pol.id}
                          href={pol.href}
                          onClick={(e) => {
                            if (pol.id === 'community-guidelines') {
                              handleInternalLink(e, 'community-guidelines');
                            } else if (pol.id === 'author') {
                              handleInternalLink(e, 'author', 'tony-odijie');
                            } else {
                              handleInternalLink(e, 'info-hub', pol.id);
                            }
                          }}
                          className="block px-4 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#10152B] dark:hover:text-white transition-colors"
                        >
                          {pol.label}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <a
                href="/about"
                onClick={(e) => handleInternalLink(e, 'about')}
                className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'about'
                    ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                About
              </a>

              <a
                href="/contact"
                onClick={(e) => handleInternalLink(e, 'contact')}
                className={`px-1.5 xl:px-2.5 py-2 rounded-lg text-[11px] xl:text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'contact'
                    ? 'bg-[#EFF6FF] dark:bg-slate-800 text-[#315BFF] dark:text-[#7FA0FF]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#10152B] dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                Contact
              </a>
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-1 xl:gap-1.5 shrink-0">
              {/* Quick Search Trigger */}
              <button
                type="button"
                onClick={() => setSearchModalOpen(true)}
                aria-label="Search TonyGists ecosystem"
                title="Search TonyGists products, services, and pages (Ctrl+K)"
                className="inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-[10px] font-mono text-slate-400">Ctrl+K</span>
              </button>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={handleDarkModeToggle}
                aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-[#F59A23] transition-colors cursor-pointer"
              >
                {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Admin / Auth Actions */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setTab('dashboard')}
                  className="hidden sm:inline-flex items-center gap-1 px-2 xl:px-2.5 py-2 rounded-xl bg-[#315BFF] hover:bg-[#2348DB] text-white font-display font-bold text-[11px] xl:text-xs shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin</span>
                </button>
              )}

              {user ? (
                <div className="flex items-center gap-1 xl:gap-1.5">
                  <div className="hidden md:flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] xl:text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[84px] xl:max-w-[108px]">
                    <User className="w-3.5 h-3.5 text-[#315BFF] dark:text-[#7FA0FF] shrink-0" />
                    <span className="truncate">{user.displayName || user.email?.split('@')[0]}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sign out"
                    className="inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] xl:text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#EC4899] dark:hover:text-[#F472B6] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onLogin(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 rounded-xl bg-[#10152B] hover:bg-[#315BFF] dark:bg-[#315BFF] dark:hover:bg-[#2348DB] text-white font-display font-bold text-[11px] xl:text-xs shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin Login</span>
                </button>
              )}

              {/* Mobile Menu Button */}
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10152B] max-h-[82vh] overflow-y-auto px-4 py-4 space-y-2.5 text-left">
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, 'home')}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              Home
            </a>

            {/* Explore Categories Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setMobileAccordion(mobileAccordion === 'explore' ? null : 'explore')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <span>Explore Categories</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileAccordion === 'explore' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileAccordion === 'explore' && (
                <div className="pl-3 space-y-2 py-1">
                  {exploreGroups.map((group) => (
                    <div key={group.title} className="space-y-1">
                      <a
                        href={group.hubPath}
                        onClick={(e) => handleInternalLink(e, group.hubTab)}
                        className="block px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[#315BFF] dark:text-[#7FA0FF]"
                      >
                        {group.title}
                      </a>
                      {group.links.map((item) =>
                        item.external ? (
                          <a
                            key={item.label}
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            <span>{item.label}</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        ) : (
                          <a
                            key={item.label}
                            href={item.href}
                            onClick={(e) =>
                              handleInternalLink(
                                e,
                                item.internalTab || 'services',
                                null,
                                item.pushPath
                              )
                            }
                            className="block px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {item.label}
                          </a>
                        )
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Products Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setMobileAccordion(mobileAccordion === 'products' ? null : 'products')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <span>Products</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileAccordion === 'products' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileAccordion === 'products' && (
                <div className="pl-3 space-y-1 py-1">
                  <a
                    href="/products"
                    onClick={(e) => handleInternalLink(e, 'products')}
                    className="block px-3 py-2 rounded-lg text-xs font-bold text-[#315BFF] dark:text-[#7FA0FF]"
                  >
                    Products Directory
                  </a>
                  {productLinks.map((prod) => (
                    <a
                      key={prod.id}
                      href={prod.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                    >
                      <span>{prod.label}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Services & Solutions Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setMobileAccordion(mobileAccordion === 'solutions' ? null : 'solutions')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <span>Services &amp; Solutions</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileAccordion === 'solutions' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileAccordion === 'solutions' && (
                <div className="pl-3 space-y-1 py-1">
                  {serviceSubLinks.map((sub) => (
                    <a
                      key={sub.id}
                      href={sub.path}
                      onClick={(e) => handleInternalLink(e, sub.id, null, sub.pushPath)}
                      className="block px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                    >
                      {sub.label}
                    </a>
                  ))}
                  <a
                    href="/blog"
                    onClick={(e) => handleInternalLink(e, 'blog')}
                    className="block px-3 py-2 rounded-lg text-xs font-semibold text-[#315BFF] dark:text-[#7FA0FF]"
                  >
                    Editorial Journal
                  </a>
                  <a
                    href="/support"
                    onClick={(e) => handleInternalLink(e, 'support')}
                    className="block px-3 py-2 rounded-lg text-xs font-semibold text-[#11B7A4]"
                  >
                    Help &amp; Support Center
                  </a>
                </div>
              )}
            </div>

            <a
              href="/about"
              onClick={(e) => handleInternalLink(e, 'about')}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => handleInternalLink(e, 'contact')}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-[#10152B] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              Contact
            </a>

            {/* Policies Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setMobileAccordion(mobileAccordion === 'policies' ? null : 'policies')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <span>Policies &amp; Legal</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    mobileAccordion === 'policies' ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileAccordion === 'policies' && (
                <div className="pl-3 space-y-1 py-1">
                  {policyNavItems.map((pol) => (
                    <a
                      key={pol.id}
                      href={pol.href}
                      onClick={(e) => {
                        if (pol.id === 'community-guidelines') {
                          handleInternalLink(e, 'community-guidelines');
                        } else if (pol.id === 'author') {
                          handleInternalLink(e, 'author', 'tony-odijie');
                        } else {
                          handleInternalLink(e, 'info-hub', pol.id);
                        }
                      }}
                      className="block px-3 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400"
                    >
                      {pol.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {user && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-3.5 h-3.5 text-[#315BFF] dark:text-[#7FA0FF] shrink-0" />
                    <span className="truncate font-medium">{user.displayName || user.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      setMobileOpen(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#EC4899] shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('dashboard');
                      setMobileOpen(false);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[#315BFF] text-white font-display font-bold text-xs cursor-pointer"
                  >
                    Admin Dashboard
                  </button>
                )}
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      onLogin(true);
                      setMobileOpen(false);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[#10152B] dark:bg-[#315BFF] text-white font-display font-bold text-xs cursor-pointer"
                  >
                    Admin Login
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Global Ecosystem Search Modal */}
      {searchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search TonyGists services, products, pages, and categories"
          className="fixed inset-0 z-[120] bg-[#10152B]/65 backdrop-blur-xs flex items-start justify-center p-4 sm:pt-16"
          onClick={() => setSearchModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-[#315BFF] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, services, categories, or pages..."
                className="flex-1 bg-transparent text-sm text-[#10152B] dark:text-white placeholder-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-mono text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-2 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[62vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {!hasAnySearchResults ? (
                <div className="p-8 text-center space-y-2">
                  <p className="font-display font-bold text-sm text-[#10152B] dark:text-white">
                    No ecosystem result matched "{searchQuery}"
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Try keywords like "Talkio", "Keep", "Admin Portal", "CBT", "Copyright", or search our Editorial Journal below.
                  </p>
                </div>
              ) : (
                <>
                  {/* Category Hubs */}
                  {searchCatalog.categories.length > 0 && (
                    <div className="py-2">
                      <p className="px-4 py-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                        Categories ({searchCatalog.categories.length})
                      </p>
                      {searchCatalog.categories.map((hub) => {
                        const token = ACCENT_TOKENS[hub.accent];
                        return (
                          <button
                            key={hub.id}
                            type="button"
                            onClick={() => {
                              setSearchModalOpen(false);
                              setTab(hub.tabId);
                            }}
                            className="w-full flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${token.iconBg} ${token.iconText}`}>
                                <FolderKanban className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="font-display font-bold text-xs sm:text-sm text-[#10152B] dark:text-white truncate">
                                  {hub.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {hub.summary}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                              Category
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Services & Products */}
                  {searchCatalog.services.length > 0 && (
                    <div className="py-2">
                      <p className="px-4 py-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                        Platforms &amp; Services ({searchCatalog.services.length})
                      </p>
                      {searchCatalog.services.map((item) => (
                        <a
                          key={item.id}
                          href={item.externalUrl}
                          target={item.id === 'copyright' ? undefined : '_blank'}
                          rel={item.id === 'copyright' ? undefined : 'noopener noreferrer'}
                          onClick={(e) => {
                            if (item.id === 'copyright' || item.id === 'research') {
                              e.preventDefault();
                              setSearchModalOpen(false);
                              setTab(item.internalTab || 'services');
                              if (item.internalUrlPush && window.history) {
                                window.history.pushState(null, '', item.internalUrlPush);
                              }
                            } else {
                              setSearchModalOpen(false);
                            }
                          }}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 text-left">
                            <ServiceIconBadge serviceId={item.id} accent={item.accent} size="sm" />
                            <div className="min-w-0">
                              <p className="font-display font-bold text-xs sm:text-sm text-[#10152B] dark:text-white truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {item.primaryCategory} &middot; {item.description}
                              </p>
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Internal Pages */}
                  {searchCatalog.pages.length > 0 && (
                    <div className="py-2">
                      <p className="px-4 py-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                        Pages &amp; Support ({searchCatalog.pages.length})
                      </p>
                      {searchCatalog.pages.map((page) => (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => {
                            setSearchModalOpen(false);
                            setTab(page.tabId, page.itemId ?? undefined);
                            if (page.path === '/copyright/' && window.history) {
                              window.history.pushState(null, '', '/copyright/');
                            }
                          }}
                          className="w-full flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-display font-bold text-xs sm:text-sm text-[#10152B] dark:text-white truncate">
                                {page.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {page.description}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            {page.categoryTag}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#315BFF]" />
                <span>Looking for tutorials or editorial analysis?</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const q = searchQuery.trim();
                  setSearchModalOpen(false);
                  setTab('blog');
                  if (q) {
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('tonygists:search', { detail: { query: q } }));
                    }, 60);
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#315BFF] dark:text-[#7FA0FF] hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Search Editorial Journal</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface FooterProps {
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
  isDarkMode: boolean;
  siteSettings?: SiteSettings | null;
}

export const Footer: React.FC<FooterProps> = ({ setTab, siteSettings }) => {
  const [hubs, setHubs] = useState<ContactHub[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(siteSettings || null);

  useEffect(() => {
    if (siteSettings) {
      setSettings(siteSettings);
    }
  }, [siteSettings]);

  const handleFooterNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetTab: string,
    itemId?: string,
    pushPath?: string
  ) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    setTab(targetTab, itemId);
    if (pushPath && typeof window !== 'undefined' && window.history) {
      window.history.pushState(null, '', pushPath);
    }
  };

  useEffect(() => {
    const unsubscribeHubs = subscribeToContactHubs((list) => {
      if (list && list.length > 0) {
        setHubs(list);
      }
    });

    const unsubscribeSettings = subscribeToSiteSettings((updated) => {
      if (updated) {
        setSettings(updated);
      }
    });

    async function loadData() {
      try {
        const list = await fetchContactHubs();
        if (list && list.length > 0) setHubs(list);
      } catch (err) {
        console.warn('Failed to load footer hubs:', err);
      }

      try {
        const siteSet = await fetchSiteSettings();
        if (siteSet) setSettings(siteSet);
      } catch (err) {
        console.warn('Failed to load footer settings:', err);
      }
    }
    loadData();

    return () => {
      unsubscribeHubs();
      unsubscribeSettings();
    };
  }, [siteSettings]);

  const socialLinks = resolveAllSocialLinks(settings);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#10152B] text-slate-300 border-t border-slate-800/90 pt-16 pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 mb-14 text-left">
          {/* Brand Info, Verified Contact & Social */}
          <div className="lg:col-span-4 space-y-5">
            {hubs.length > 0 ? (
              hubs.slice(0, 1).map((hub) => (
                <div key={hub.id} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-[#315BFF] to-[#6C35D9] text-white font-display font-extrabold text-sm">
                      {hub.initials || 'TG'}
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-base text-white leading-tight">
                        {hub.title}
                      </h3>
                      {hub.subtitle && (
                        <p className="text-[10px] uppercase font-mono tracking-wider text-[#7FA0FF]">
                          {hub.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-400">
                    {hub.description}
                  </p>
                  {hub.phone && (
                    <div className="flex items-center gap-2.5 text-sm text-slate-400">
                      <Phone className="w-4 h-4 text-[#7FA0FF] shrink-0" />
                      <span>{hub.phone}</span>
                    </div>
                  )}
                  {hub.email && (
                    <div className="flex items-center gap-2.5 text-sm text-slate-400">
                      <Mail className="w-4 h-4 text-[#11B7A4] shrink-0" />
                      <span>{hub.email}</span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-[#315BFF] to-[#6C35D9] text-white font-display font-extrabold text-sm">
                    TG
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-white leading-tight">
                      Tonygists Media and Tech Hub
                    </h3>
                    <p className="text-[10px] uppercase font-mono tracking-wider text-[#7FA0FF]">
                      Innovating Technology. Empowering People.
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-400">
                  A modern digital technology company delivering solutions that make businesses smarter, education more accessible and everyday digital experiences better.
                </p>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2.5 text-sm text-slate-400">
                    <Phone className="w-4 h-4 text-[#7FA0FF] shrink-0" />
                    <span>{settings?.contactPhone || '+234 705 801 6223'}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm text-slate-400">
                    <Mail className="w-4 h-4 text-[#11B7A4] shrink-0" />
                    <span>{settings?.contactEmail || 'tonygists@gmail.com'}</span>
                  </div>
                </div>
              </div>
            )}

            {socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {socialLinks.map((social) => (
                  <a
                    key={social.id || social.platform}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={social.platform}
                    aria-label={social.platform}
                    className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-[#315BFF] text-slate-300 hover:text-white border border-slate-800 transition-colors"
                  >
                    <SocialIcon platform={social.platform} url={social.url} emoji={social.iconEmoji} className="w-4 h-4" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Column 1: Explore */}
          <div className="lg:col-span-2">
            <h4 className="font-display font-bold text-white text-sm tracking-wide mb-4">
              Explore
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/" onClick={(e) => handleFooterNavClick(e, 'home')} className="hover:text-white transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="/products" onClick={(e) => handleFooterNavClick(e, 'products')} className="hover:text-white transition-colors">
                  Products
                </a>
              </li>
              <li>
                <a href="/services" onClick={(e) => handleFooterNavClick(e, 'services')} className="hover:text-white transition-colors">
                  Our Services
                </a>
              </li>
              <li>
                <a href="/blog" onClick={(e) => handleFooterNavClick(e, 'blog')} className="hover:text-white transition-colors">
                  Editorial Journal
                </a>
              </li>
              <li>
                <a href="/gallery-pictures" onClick={(e) => handleFooterNavClick(e, 'gallery-pictures')} className="hover:text-white transition-colors">
                  Gallery Pictures
                </a>
              </li>
              <li>
                <a href="/about" onClick={(e) => handleFooterNavClick(e, 'about')} className="hover:text-white transition-colors">
                  About Us
                </a>
              </li>
              <li>
                <a href="/author/tony-odijie" onClick={(e) => handleFooterNavClick(e, 'author', 'tony-odijie')} className="hover:text-white transition-colors">
                  Tony Odijie
                </a>
              </li>
            </ul>
          </div>

          {/* Column 2: Platforms */}
          <div className="lg:col-span-2">
            <h4 className="font-display font-bold text-white text-sm tracking-wide mb-4">
              Platforms
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="https://talkio.tonygists.name.ng" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>TonyGists Talkio</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://keep.tonygists.name.ng" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>TonyGists Keep</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://hrm.tonygists.name.ng" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>Admin Portal</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://www.tonygistsmail.name.ng/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>TonyGists Mail</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://appstore.tonygists.name.ng/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>App Store</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://videocall.tonygists.name.ng/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>Video Call</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Solutions */}
          <div className="lg:col-span-2">
            <h4 className="font-display font-bold text-white text-sm tracking-wide mb-4">
              Solutions
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/communication" onClick={(e) => handleFooterNavClick(e, 'communication')} className="hover:text-white transition-colors">
                  Communication
                </a>
              </li>
              <li>
                <a href="/productivity" onClick={(e) => handleFooterNavClick(e, 'productivity')} className="hover:text-white transition-colors">
                  Productivity
                </a>
              </li>
              <li>
                <a href="/education" onClick={(e) => handleFooterNavClick(e, 'education')} className="hover:text-white transition-colors">
                  Education
                </a>
              </li>
              <li>
                <a href="/business" onClick={(e) => handleFooterNavClick(e, 'business')} className="hover:text-white transition-colors">
                  Business Solutions
                </a>
              </li>
              <li>
                <a href="/creative-tech" onClick={(e) => handleFooterNavClick(e, 'creative-tech')} className="hover:text-white transition-colors">
                  Creative &amp; Tech
                </a>
              </li>
              <li>
                <a href="/copyright/" onClick={(e) => handleFooterNavClick(e, 'copyright-verify', undefined, '/copyright/')} className="hover:text-white transition-colors">
                  Copyright Verification
                </a>
              </li>
              <li>
                <a href="/certificates" onClick={(e) => handleFooterNavClick(e, 'mfm-certificates', undefined, '/certificates')} className="hover:text-white transition-colors">
                  MFM Certificate Verification
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Support */}
          <div className="lg:col-span-2">
            <h4 className="font-display font-bold text-white text-sm tracking-wide mb-4">
              Support
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/support" onClick={(e) => handleFooterNavClick(e, 'support')} className="hover:text-white transition-colors">
                  Help &amp; FAQ Center
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => handleFooterNavClick(e, 'contact')} className="hover:text-white transition-colors">
                  Contact Us
                </a>
              </li>
              <li>
                <a href="/downloads" onClick={(e) => handleFooterNavClick(e, 'downloads')} className="hover:text-white transition-colors">
                  Software Downloads
                </a>
              </li>
              <li>
                <a href="/privacy" onClick={(e) => handleFooterNavClick(e, 'info-hub', 'privacy')} className="hover:text-white transition-colors">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="/terms" onClick={(e) => handleFooterNavClick(e, 'info-hub', 'terms')} className="hover:text-white transition-colors">
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a href="/editorial-policy" onClick={(e) => handleFooterNavClick(e, 'info-hub', 'editorial')} className="hover:text-white transition-colors">
                  Editorial Policy
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Dynamic Custom HTML Widget Placement */}
        <CustomHtmlRenderer placement="footer" className="my-6" />

        {/* Bottom Legal Bar */}
        <div className="pt-8 border-t border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>{settings?.footerCopyrightText?.trim() || `© ${currentYear} Tonygists Media and Tech Hub. All rights reserved.`}</p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/copyright-policy"
              onClick={(e) => handleFooterNavClick(e, 'info-hub', 'dmca')}
              className="hover:text-white transition-colors"
            >
              Copyright &amp; DMCA
            </a>
            <span className="text-slate-700">&middot;</span>
            <a
              href="/disclaimer"
              onClick={(e) => handleFooterNavClick(e, 'info-hub', 'disclaimer')}
              className="hover:text-white transition-colors"
            >
              Disclaimer
            </a>
            <span className="text-slate-700">&middot;</span>
            <a
              href="/sitemap"
              onClick={(e) => handleFooterNavClick(e, 'info-hub', 'sitemap')}
              className="hover:text-white transition-colors"
            >
              Sitemap Index
            </a>
            <span className="text-slate-700">&middot;</span>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors font-mono"
            >
              XML Sitemap
            </a>
            <span className="text-slate-700">&middot;</span>
            <span className="font-mono text-slate-400">tonygists.name.ng</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
