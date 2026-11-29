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
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { fetchContactHubs, fetchSiteSettings, subscribeToContactHubs } from '../lib/db';
import { resolveAllSocialLinks, SocialIcon } from '../lib/socialUtils';
import { ContactHub, SiteSettings, SitePage } from '../types';
import { CustomHtmlRenderer } from './CustomHtmlInjections';
import {
  ECOSYSTEM_SERVICES,
  filterEcosystemServices,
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
  const [openDropdown, setOpenDropdown] = useState<'services' | 'products' | 'solutions' | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<'products' | 'solutions' | 'policies' | null>(null);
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

  const scrollToHomeSection = (sectionId: string) => {
    setOpenDropdown(null);
    setMobileOpen(false);
    if (activeTab !== 'home') {
      setTab('home');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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

  const productLinks = [
    {
      id: 'talkio',
      label: 'TonyGists Talkio',
      sub: 'Video meetings & collaboration',
      href: 'https://talkio.tonygists.name.ng',
      external: true,
    },
    {
      id: 'keep',
      label: 'TonyGists Keep',
      sub: 'Notes, ideas & checklists',
      href: 'https://keep.tonygists.name.ng',
      external: true,
    },
    {
      id: 'admin-portal',
      label: 'TonyGists Admin Portal',
      sub: 'Workforce & HR portal',
      href: 'https://hrm.tonygists.name.ng',
      external: true,
    },
    {
      id: 'appstore',
      label: 'TonyGists App Store',
      sub: 'Android & utility builds',
      href: 'https://appstore.tonygists.name.ng/',
      external: true,
    },
    {
      id: 'mail',
      label: 'TonyGists Mail',
      sub: 'Webmail & messaging',
      href: 'https://www.tonygistsmail.name.ng/',
      external: true,
    },
    {
      id: 'smart-test-hub',
      label: 'Smart Test Hub',
      sub: 'CBT assessment platform',
      href: sthPage?.externalUrl || 'https://sth.tonygists.name.ng/',
      external: true,
    },
    {
      id: 'video-call',
      label: 'TonyGists Video Call',
      sub: 'Quick browser calls',
      href: 'https://videocall.tonygists.name.ng/',
      external: true,
    },
  ];

  const serviceSubLinks = [
    { id: 'services', label: 'Tech & Software Services', path: '/services', external: false },
    { id: 'products', label: 'Applications Directory', path: '/products', external: false },
    { id: 'copyright-verify', label: 'Copyright Documentation', path: '/copyright/', external: false, pushPath: '/copyright/' },
    { id: 'research', label: 'Research & Assignment Portal', path: '/research', external: false },
    { id: 'smart-test-hub', label: 'Smart Test Hub Overview', path: '/smart-test-hub', external: false },
    { id: 'tonygists-mail', label: 'TonyGists Mail Overview', path: '/tonygists-mail', external: false },
    { id: 'portfolio', label: 'Tony Odijie Portfolio', path: '/portfolio', external: false },
    { id: 'downloads', label: 'Software Downloads', path: '/downloads', external: false },
    { id: 'advert-booking', label: 'Book Advert Slot', path: '/advert-booking', external: false },
    { id: 'donations-payment', label: siteSettings?.donationPageTitle || 'Donations / Payment', path: '/donations-payment', external: false },
  ].filter((item) => isAdmin || checkPublished(item.id));

  const solutionSubLinks = [
    { id: 'blog', label: 'Editorial Tech Journal', path: '/blog', type: 'tab' as const },
    { id: 'featured-solutions', label: 'Featured Digital Solutions', path: '/#featured-solutions', type: 'scroll' as const },
    { id: 'ecosystem-services', label: 'All Ecosystem Platforms', path: '/#ecosystem-services', type: 'scroll' as const },
    { id: 'certifications', label: 'Certifications & Credentials', path: '/certifications', type: 'tab' as const },
    { id: 'tonygists-money-transfer', label: 'Payment Integrations', path: '/services/tonygists-money-transfer', type: 'tab' as const },
    { id: 'rss-feed', label: 'RSS Feed', path: '/rss', type: 'tab' as const },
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

  const searchResults = filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', searchQuery);

  return (
    <>
      <header
        ref={navContainerRef}
        className="sticky top-0 z-50 backdrop-blur-md bg-white/92 dark:bg-slate-950/92 border-b border-slate-200/80 dark:border-slate-800/80 text-slate-900 dark:text-slate-100 transition-colors duration-200"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-[72px] gap-4">
            {/* Brand Logo */}
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, 'home')}
              className="flex items-center gap-3 shrink-0 group"
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-sm text-white font-display font-extrabold text-sm tracking-tight group-hover:scale-105 transition-transform">
                TG
              </div>
              <div className="text-left">
                <span className="font-display font-extrabold text-lg tracking-tight text-slate-950 dark:text-white block leading-none">
                  Tony<span className="text-blue-600 dark:text-blue-400">Gists</span>
                </span>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 block mt-1 leading-none">
                  Media &amp; Tech Hub
                </span>
              </div>
            </a>

            {/* Desktop Primary Navigation */}
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1"
            >
              <a
                href="/"
                onClick={(e) => handleInternalLink(e, 'home')}
                className={`px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'home'
                    ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                Home
              </a>

              {/* Our Services Dropdown */}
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
                  className={`px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    serviceSubLinks.some((s) => s.id === activeTab)
                      ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Our Services</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'services' && (
                  <div className="absolute left-0 top-full pt-2 w-64 z-50">
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2">
                      <button
                        type="button"
                        onClick={() => scrollToHomeSection('ecosystem-services')}
                        className="w-full text-left px-4 py-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                      >
                        Browse All Ecosystem Services
                      </button>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      {serviceSubLinks.map((sub) => (
                        <a
                          key={sub.id}
                          href={sub.path}
                          onClick={(e) => handleInternalLink(e, sub.id, null, sub.pushPath)}
                          className={`block px-4 py-2 text-xs font-semibold transition-colors ${
                            activeTab === sub.id
                              ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/10'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </a>
                      ))}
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
                  className="px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <span>Products</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'products' && (
                  <div className="absolute left-0 top-full pt-2 w-72 z-50">
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2">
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
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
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
                  className={`px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap flex items-center gap-1 transition-colors cursor-pointer ${
                    activeTab === 'blog' || activeTab === 'info-hub'
                      ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span>Solutions</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {openDropdown === 'solutions' && (
                  <div className="absolute right-0 top-full pt-2 w-64 z-50">
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2 max-h-[75vh] overflow-y-auto">
                      {solutionSubLinks.map((sub) =>
                        sub.type === 'scroll' ? (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => scrollToHomeSection(sub.id)}
                            className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            {sub.label}
                          </button>
                        ) : (
                          <a
                            key={sub.id}
                            href={sub.path}
                            onClick={(e) => handleInternalLink(e, sub.id)}
                            className="block px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
                          >
                            {sub.label}
                          </a>
                        )
                      )}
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
                          className="block px-4 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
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
                className={`px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'about'
                    ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                About
              </a>

              <a
                href="/contact"
                onClick={(e) => handleInternalLink(e, 'contact')}
                className={`px-3 py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'contact'
                    ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                Contact
              </a>
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Quick Search Trigger */}
              <button
                type="button"
                onClick={() => setSearchModalOpen(true)}
                aria-label="Search TonyGists ecosystem"
                title="Search TonyGists products and services (Ctrl+K)"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={handleDarkModeToggle}
                aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-amber-400 transition-colors cursor-pointer"
              >
                {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Admin / Auth Actions */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setTab('dashboard')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-xs shadow-sm transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
              )}

              {user ? (
                <div className="flex items-center gap-1.5">
                  <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[140px]">
                    <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">{user.displayName || user.email?.split('@')[0]}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sign out"
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onLogin(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-display font-bold text-xs shadow-sm transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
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
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 max-h-[82vh] overflow-y-auto px-4 py-4 space-y-3">
            <div className="space-y-1">
              <a
                href="/"
                onClick={(e) => handleInternalLink(e, 'home')}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                Home
              </a>
              <button
                type="button"
                onClick={() => scrollToHomeSection('ecosystem-services')}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                Our Services
              </button>

              {/* Mobile Products Accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setMobileAccordion(mobileAccordion === 'products' ? null : 'products')}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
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

              {/* Mobile Solutions Accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setMobileAccordion(mobileAccordion === 'solutions' ? null : 'solutions')}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                >
                  <span>Solutions &amp; Journal</span>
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
                      className="block px-3 py-2 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-900"
                    >
                      Editorial Journal
                    </a>
                  </div>
                )}
              </div>

              <a
                href="/about"
                onClick={(e) => handleInternalLink(e, 'about')}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                About
              </a>
              <a
                href="/contact"
                onClick={(e) => handleInternalLink(e, 'contact')}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-display font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900"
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
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('dashboard');
                    setMobileOpen(false);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-display font-bold text-xs cursor-pointer"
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
                  className="flex-1 py-2.5 rounded-xl bg-slate-950 dark:bg-blue-600 text-white font-display font-bold text-xs cursor-pointer"
                >
                  Admin Login
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Global Ecosystem & Journal Search Modal */}
      {searchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search TonyGists products, services, and guides"
          className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-4 sm:pt-20"
          onClick={() => setSearchModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search TonyGists products and services..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {searchResults.length > 0 ? (
                searchResults.map((item) => (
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
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 text-left">
                      <ServiceIconBadge serviceId={item.id} accent={item.accent} size="sm" />
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.primaryCategory} &middot; {item.tagline}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </a>
                ))
              ) : (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No ecosystem service matched "{searchQuery}".
                </div>
              )}
            </div>

            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Looking for tutorials or news?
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
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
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

    async function loadData() {
      try {
        const list = await fetchContactHubs();
        if (list && list.length > 0) setHubs(list);
      } catch (err) {
        console.warn('Failed to load footer hubs:', err);
      }

      if (!siteSettings) {
        try {
          const siteSet = await fetchSiteSettings();
          setSettings(siteSet);
        } catch (err) {
          console.warn('Failed to load footer settings:', err);
        }
      }
    }
    loadData();

    return () => unsubscribeHubs();
  }, [siteSettings]);

  const socialLinks = resolveAllSocialLinks(settings);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800/90 pt-16 pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 mb-14 text-left">
          {/* Column 1: Brand Info, Verified Contact & Social */}
          <div className="lg:col-span-4 space-y-5">
            {hubs.length > 0 ? (
              hubs.slice(0, 1).map((hub) => (
                <div key={hub.id} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white font-display font-extrabold text-sm">
                      {hub.initials || 'TG'}
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-base text-white leading-tight">
                        {hub.title}
                      </h3>
                      {hub.subtitle && (
                        <p className="text-[10px] uppercase font-mono tracking-wider text-blue-400">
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
                      <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>{hub.phone}</span>
                    </div>
                  )}
                  {hub.email && (
                    <div className="flex items-center gap-2.5 text-sm text-slate-400">
                      <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{hub.email}</span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white font-display font-extrabold text-sm">
                    TG
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-white leading-tight">
                      TonyGists
                    </h3>
                    <p className="text-[10px] uppercase font-mono tracking-wider text-blue-400">
                      Media &amp; Tech Hub
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-400">
                  A growing digital technology ecosystem connecting communication, productivity, education, workforce management, and software tools at tonygists.name.ng.
                </p>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2.5 text-sm text-slate-400">
                    <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>{settings?.contactPhone || '+234 705 801 6223'}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm text-slate-400">
                    <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{settings?.contactEmail || 'tonygists@gmail.com'}</span>
                  </div>
                </div>
              </div>
            )}

            {socialLinks.length > 0 && (
              <div className="pt-4 border-t border-slate-800/80">
                <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-2.5 font-semibold">
                  Connect
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {socialLinks.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-slate-300 hover:text-white transition-colors text-xs font-mono flex items-center gap-1.5 border border-slate-800"
                      title={link.platform}
                    >
                      <SocialIcon platform={link.platform} url={link.url} emoji={link.iconEmoji} className="w-3.5 h-3.5" />
                      <span>{link.platform}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Column 2: Explore */}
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
                <a href="/services" onClick={(e) => handleFooterNavClick(e, 'services')} className="hover:text-white transition-colors">
                  Our Services
                </a>
              </li>
              <li>
                <a href="/products" onClick={(e) => handleFooterNavClick(e, 'products')} className="hover:text-white transition-colors">
                  Products Directory
                </a>
              </li>
              <li>
                <a href="/blog" onClick={(e) => handleFooterNavClick(e, 'blog')} className="hover:text-white transition-colors">
                  Editorial Journal
                </a>
              </li>
              <li>
                <a href="/about" onClick={(e) => handleFooterNavClick(e, 'about')} className="hover:text-white transition-colors">
                  About Us
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => handleFooterNavClick(e, 'contact')} className="hover:text-white transition-colors">
                  Contact Us
                </a>
              </li>
              <li>
                <a href="/author/tony-odijie" onClick={(e) => handleFooterNavClick(e, 'author', 'tony-odijie')} className="hover:text-white transition-colors">
                  Tony Odijie
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Platforms */}
          <div className="lg:col-span-3">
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
                  <span>TonyGists Admin Portal</span>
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
                  <span>TonyGists App Store</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a href="https://videocall.tonygists.name.ng/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>TonyGists Video Call</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Services & Support */}
          <div className="lg:col-span-3">
            <h4 className="font-display font-bold text-white text-sm tracking-wide mb-4">
              Services &amp; Support
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/smart-test-hub" onClick={(e) => handleFooterNavClick(e, 'smart-test-hub')} className="hover:text-white transition-colors">
                  TonyGists Smart Test Hub
                </a>
              </li>
              <li>
                <a href="/copyright/" onClick={(e) => handleFooterNavClick(e, 'copyright-verify', undefined, '/copyright/')} className="hover:text-white transition-colors">
                  TonyGists Copyright
                </a>
              </li>
              <li>
                <a href="/research" onClick={(e) => handleFooterNavClick(e, 'research')} className="hover:text-white transition-colors">
                  Research &amp; Assignment
                </a>
              </li>
              <li>
                <a href="https://www.tonyodijie.com.ng/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <span>Tony Odijie Portfolio</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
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
              <li>
                <a href="/copyright-policy" onClick={(e) => handleFooterNavClick(e, 'info-hub', 'dmca')} className="hover:text-white transition-colors">
                  Copyright &amp; DMCA Policy
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Dynamic Custom HTML Widget Placement */}
        <CustomHtmlRenderer placement="footer" className="my-6" />

        {/* Bottom Legal Bar */}
        <div className="pt-8 border-t border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>&copy; {currentYear} TonyGists. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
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
