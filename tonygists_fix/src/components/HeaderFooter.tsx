import React, { useState, useEffect, useRef } from 'react';
import { 
  Menu, X, LogIn, LogOut, ShieldCheck, 
  User, Mail, Phone, ExternalLink, Globe, LayoutGrid, ChevronDown, Smartphone,
  Facebook, Twitter, Linkedin, Youtube, Instagram, Share2, FileText, Video,
  Send, MessageSquare
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { fetchContactHubs, fetchSiteSettings, subscribeToContactHubs } from '../lib/db';
import { resolveAllSocialLinks, SocialIcon } from '../lib/socialUtils';
import { ContactHub, SiteSettings, SitePage } from '../types';

interface HeaderProps {
  currentTab?: string;
  tab?: string;
  setTab: (tab: string, itemId?: string) => void;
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
  siteSettings
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [portalsDropdownOpen, setPortalsDropdownOpen] = useState(false);
  const [policiesDropdownOpen, setPoliciesDropdownOpen] = useState(false);
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const [mobilePortalsOpen, setMobilePortalsOpen] = useState(false);
  const [mobilePoliciesOpen, setMobilePoliciesOpen] = useState(false);
  const activeTab = currentTab || tab || 'home';

  const portalsRef = useRef<HTMLDivElement>(null);
  const policiesRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        portalsRef.current && !portalsRef.current.contains(target) &&
        policiesRef.current && !policiesRef.current.contains(target) &&
        moreRef.current && !moreRef.current.contains(target)
      ) {
        setPortalsDropdownOpen(false);
        setPoliciesDropdownOpen(false);
        setMoreDropdownOpen(false);
      }
    };
    window.addEventListener('click', handleOutsideClick);
    return () => {
      window.removeEventListener('click', handleOutsideClick);
    };
  }, []);

  const handleDarkModeToggle = () => {
    if (setDarkMode) {
      setDarkMode(!isDarkMode);
    } else if (toggleTheme) {
      toggleTheme();
    }
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, targetTab: string, external?: boolean) => {
    if (external) {
      setMobileOpen(false);
      return;
    }
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    setTab(targetTab);
    setMobileOpen(false);
  };

  const primaryNavItems = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'forms', label: 'TonyGists Forms', path: 'https://tonygists.name.ng/forms/', external: true },
    { id: 'videocall', label: 'Video Call', path: 'https://videocall.tonygists.name.ng/', external: true },
    { id: 'appstore', label: 'App Store', path: 'https://appstore.tonygists.name.ng/', external: true },
    { id: 'tonygists-mail', label: 'TonyGists Mail', path: '/tonygists-mail' },
    { id: 'blog', label: 'Blog & News', path: '/blog' },
    { id: 'gallery-pictures', label: 'Gallery Pictures', path: '/gallery-pictures' },
    { id: 'services', label: 'Tech Services', path: '/services' },
    { id: 'tonygists-money-transfer', label: 'TonyGists Money Transfer', path: '/services/tonygists-money-transfer' },
    { id: 'products', label: 'Applications Directory', path: '/products' },
    { id: 'portfolio', label: 'Portfolio', path: '/portfolio' },
    { id: 'certifications', label: 'Certifications', path: '/certifications' },
    { id: 'rss-feed', label: 'RSS News Feed', path: '/rss' },
    { id: 'downloads', label: 'Downloads', path: '/downloads' },
    { id: 'donations-payment', label: siteSettings?.donationPageTitle || 'Donations / Payment', path: '/donations-payment' },
    { id: 'research', label: 'Research & Assignments', path: '/research' },
  ];

  const checkPublished = (id: string) => {
    if (id === 'donations-payment') {
      if (siteSettings?.donationPageEnabled === false || siteSettings?.donationShowInNav === false) {
        return false;
      }
    }
    if (!sitePages) return true;
    const mapId: Record<string, string> = {
      'forms': 'forms',
      'videocall': 'video-call',
      'video-call': 'video-call',
      'appstore': 'downloads',
      'downloads': 'downloads',
      'tonygists-mail': 'tonygists-mail',
      'donations-payment': 'donations-payment',
      'blog': 'blog',
      'services': 'services',
      'tonygists-money-transfer': 'tonygists-money-transfer',
      'products': 'products',
      'portfolio': 'portfolio',
      'rss-feed': 'rss-feed',
      'research': 'research',
      'smart-test-hub': 'smart-test-hub',
      'advert-booking': 'advert-booking',
      'about': 'about',
      'faq': 'faq',
      'contact': 'contact'
    };
    const pageKey = mapId[id] || id;
    const sp = sitePages.find(p => p.pageId === pageKey);
    return sp ? sp.published : true;
  };

  const filteredPrimary = primaryNavItems.filter(item => {
    return isAdmin || checkPublished(item.id);
  });
  const academicNavItemsRaw = [
    { id: 'smart-test-hub', label: 'Smart Test Hub', path: '/smart-test-hub' },
    { id: 'advert-booking', label: 'Book Advert', path: '/advert-booking' },
    { id: 'about', label: 'About Us', path: '/about' },
    { id: 'contact', label: 'Contact Us', path: '/contact' }
  ];
  const academicNavItems = academicNavItemsRaw.filter(item => isAdmin || checkPublished(item.id));

  const visibleNavItems = filteredPrimary.slice(0, 6);
  const moreNavItems = filteredPrimary.slice(6);

  const policyNavItems = [
    { id: 'about', label: 'About Us & Publisher Story' },
    { id: 'community-guidelines', label: 'Community Guidelines' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms & Conditions' },
    { id: 'adsense-policy', label: 'AdSense & Advertising Policy' },
    { id: 'disclaimer', label: 'Disclaimer Notice' },
    { id: 'cookies', label: 'Cookie Policy' },
    { id: 'editorial', label: 'Editorial Guidelines' },
    { id: 'accessibility', label: 'Accessibility Standard' },
    { id: 'support', label: 'Helpdesk & Support' },
    { id: 'sitemap', label: 'Visual Sitemap Index' }
  ];

  const navItems = [...primaryNavItems, ...academicNavItems];

  return (
    <header className={`sticky top-0 z-50 backdrop-blur-md border-b ${
      isDarkMode 
        ? 'bg-slate-950/90 border-slate-800 text-slate-100' 
        : 'bg-white/90 border-slate-200 text-slate-900'
    } transition-all duration-300`}>
      <div className="w-full max-w-full mx-auto px-4 sm:px-6 lg:px-8 xl:pr-12 overflow-visible">
        <div className="flex items-center justify-between h-20 overflow-visible">
          
          {/* Logo Brand */}
          <a href="/" className="flex items-center space-x-3 cursor-pointer shrink-0" onClick={(e) => { e.preventDefault(); setTab('home'); }}>
            <div className="relative flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-rose-600 to-blue-600 shadow-md transform hover:rotate-6 transition-all">
              <span className="font-display font-bold text-white text-xl">TG</span>
              <div className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
              </div>
            </div>
            <div>
              <h1 className="font-display font-bold text-lg md:text-xl tracking-tight flex items-center">
                Tony<span className="text-rose-600">Gists</span>
              </h1>
              <p className="text-[10px] font-mono text-slate-500 tracking-widest uppercase">Media & Tech Hub</p>
            </div>
          </a>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center justify-center space-x-0.5 xl:space-x-1 2xl:space-x-2 flex-nowrap py-1 z-[100] overflow-visible flex-1 px-1 lg:px-2 xl:px-4">
            {visibleNavItems.map((item) => (
              <a
                key={item.id}
                id={`nav-item-${item.id}`}
                href={item.path}
                target={item.external ? "_blank" : undefined}
                rel={item.external ? "noopener noreferrer" : undefined}
                onClick={(e) => handleNavClick(e, item.id, item.external)}
                className={`px-1 py-1 xl:px-1.5 xl:py-1.5 2xl:px-3 2xl:py-2 rounded-lg text-[10px] xl:text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  item.id === 'appstore'
                    ? 'bg-purple-600 text-white shadow-sm font-bold hover:bg-purple-700 flex items-center space-x-1'
                    : item.id === 'tonygists-mail'
                      ? 'bg-emerald-600 text-white shadow-sm font-bold hover:bg-emerald-700 flex items-center space-x-1'
                      : activeTab === item.id 
                        ? 'bg-rose-600 text-white shadow-sm font-bold' 
                        : isDarkMode 
                          ? 'hover:bg-slate-800 hover:text-slate-100 text-slate-300' 
                          : 'hover:bg-slate-100 hover:text-slate-900 text-slate-600'
                }`}
              >
                {item.id === 'appstore' && <Smartphone className="w-3 h-3 text-white inline-block mr-1" />}
                {item.id === 'tonygists-mail' && <Mail className="w-3 h-3 text-white inline-block mr-1" />}
                <span>{item.label}</span>
              </a>
            ))}

            {/* More Dropdown */}
            <div 
              ref={moreRef}
              className="relative overflow-visible"
              onMouseEnter={() => setMoreDropdownOpen(true)}
              onMouseLeave={() => setMoreDropdownOpen(false)}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMoreDropdownOpen(!moreDropdownOpen);
                  setPortalsDropdownOpen(false);
                  setPoliciesDropdownOpen(false);
                }}
                className={`px-1.5 py-1.5 xl:px-2 xl:py-2 2xl:px-3 2xl:py-2 rounded-lg text-[10px] xl:text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap flex items-center space-x-1 cursor-pointer shrink-0 ${
                  moreNavItems.some(i => activeTab === i.id)
                    ? 'bg-rose-600 text-white shadow-sm' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 hover:text-slate-100 text-slate-300' 
                      : 'hover:bg-slate-100 hover:text-slate-900 text-slate-600'
                }`}
              >
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              
              {moreDropdownOpen && (
                <div className="absolute left-0 top-full pt-2 w-56 z-[110] overflow-visible">
                  <div className={`w-full rounded-xl border shadow-xl py-2 ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-200 shadow-slate-950/80' 
                      : 'bg-white border-slate-200 text-slate-800 shadow-slate-200/50'
                  } animate-fadeIn`}>
                    {moreNavItems.map((sub) => (
                      <a
                        key={sub.id}
                        href={sub.path}
                        onClick={(e) => {
                          handleNavClick(e, sub.id);
                          setMoreDropdownOpen(false);
                        }}
                        className={`block w-full text-left px-4 py-2 text-xs font-semibold hover:bg-rose-600 hover:text-white transition-colors ${
                          activeTab === sub.id 
                            ? 'text-rose-600 bg-rose-500/10 dark:bg-rose-500/5' 
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sub.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Portals Dropdown */}
            <div 
              ref={portalsRef}
              className="relative overflow-visible"
              onMouseEnter={() => setPortalsDropdownOpen(true)}
              onMouseLeave={() => setPortalsDropdownOpen(false)}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPortalsDropdownOpen(!portalsDropdownOpen);
                  setPoliciesDropdownOpen(false);
                  setMoreDropdownOpen(false);
                }}
                className={`px-1 py-1 xl:px-1.5 xl:py-1.5 2xl:px-3 2xl:py-2 rounded-lg text-[10px] xl:text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap flex items-center space-x-1 cursor-pointer shrink-0 ${
                  academicNavItems.some(i => activeTab === i.id)
                    ? 'bg-rose-600 text-white shadow-sm font-bold' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 hover:text-slate-100 text-slate-300' 
                      : 'hover:bg-slate-100 hover:text-slate-900 text-slate-600'
                }`}
              >
                <span>Portal Services</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              
              {portalsDropdownOpen && (
                <div className="absolute right-0 top-full pt-2 w-56 z-[110] overflow-visible">
                  <div className={`w-full rounded-xl border shadow-xl py-2 ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-200 shadow-slate-950/80' 
                      : 'bg-white border-slate-200 text-slate-800 shadow-slate-200/50'
                  } animate-fadeIn`}>
                    {academicNavItems.map((sub) => (
                      <a
                        key={sub.id}
                        href={sub.path}
                        onClick={(e) => {
                          handleNavClick(e, sub.id);
                          setPortalsDropdownOpen(false);
                        }}
                        className={`block w-full text-left px-4 py-2 text-xs font-semibold hover:bg-rose-600 hover:text-white transition-colors ${
                          activeTab === sub.id 
                            ? 'text-rose-600 bg-rose-500/10 dark:bg-rose-500/5' 
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sub.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Policies Dropdown */}
            <div 
              ref={policiesRef}
              className="relative overflow-visible"
              onMouseEnter={() => setPoliciesDropdownOpen(true)}
              onMouseLeave={() => setPoliciesDropdownOpen(false)}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPoliciesDropdownOpen(!policiesDropdownOpen);
                  setPortalsDropdownOpen(false);
                  setMoreDropdownOpen(false);
                }}
                className={`px-1 py-1 xl:px-1.5 xl:py-1.5 2xl:px-3 2xl:py-2 rounded-lg text-[10px] xl:text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap flex items-center space-x-1 cursor-pointer shrink-0 ${
                  activeTab === 'info-hub'
                    ? 'bg-rose-600 text-white shadow-sm font-bold' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 hover:text-slate-100 text-slate-300' 
                      : 'hover:bg-slate-100 hover:text-slate-900 text-slate-600'
                }`}
              >
                <span>Policies & Info</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              
              {policiesDropdownOpen && (
                <div className="absolute right-0 top-full pt-2 w-56 z-[110] overflow-visible">
                  <div className={`w-full rounded-xl border shadow-xl py-2 ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-200 shadow-slate-950/80' 
                      : 'bg-white border-slate-200 text-slate-800 shadow-slate-200/50'
                  } animate-fadeIn`}>
                    {policyNavItems.map((sub) => (
                      <a
                        key={sub.id}
                        href={sub.id === 'community-guidelines' ? '/community-guidelines' : sub.id === 'about' ? '/about' : `/${sub.id}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                            e.preventDefault();
                            if (sub.id === 'community-guidelines') {
                              setTab('community-guidelines');
                            } else if (sub.id === 'about') {
                              setTab('about');
                            } else {
                              setTab('info-hub', sub.id);
                            }
                            setPoliciesDropdownOpen(false);
                          }
                        }}
                        className="block w-full text-left px-4 py-2 text-xs font-semibold hover:bg-rose-600 hover:text-white transition-colors cursor-pointer text-slate-600 dark:text-slate-300"
                      >
                        {sub.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Controls: Mode, Auth & Dashboard */}
          <div className="hidden lg:flex items-center space-x-2 2xl:space-x-3 shrink-0">
            {/* Dark Mode Switcher (placed immediately before Admin Login on desktop) */}
            <button
              onClick={handleDarkModeToggle}
              title="Toggle Theme"
              className={`p-2 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 duration-200 ${
                isDarkMode 
                  ? 'border-slate-800 bg-slate-900 text-yellow-400 hover:bg-slate-800' 
                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
              } transition-colors`}
            >
              {isDarkMode ? '☀️' : '🌙'}
            </button>

            {/* Google Authentication Section / Admin Login */}
            {user ? (
              <div className="flex items-center space-x-2 bg-slate-950/20 dark:bg-white/5 border border-slate-800/10 dark:border-white/10 rounded-xl p-1 pr-2.5 shrink-0">
                <button 
                  onClick={() => setTab('dashboard')}
                  className="flex items-center space-x-1.5 max-w-[130px] 2xl:max-w-xs focus:outline-none"
                >
                  {user.photoURL ? (
                    <img 
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 2xl:h-8 2xl:w-8 rounded-lg object-cover border border-rose-500" 
                      src={user.photoURL || undefined} 
                      alt="avatar" 
                    />
                  ) : (
                    <div className="h-7 w-7 2xl:h-8 2xl:w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-[10px] font-bold font-mono">
                      {user.displayName?.substr(0, 2).toUpperCase() || 'US'}
                    </div>
                  )}
                  <div className="text-left max-w-[70px] 2xl:max-w-[100px] truncate">
                    <p className="text-[10px] 2xl:text-xs font-semibold leading-3 truncate">{user.displayName || 'Admin'}</p>
                    <p className="text-[8px] 2xl:text-[9px] text-slate-400 leading-none truncate mt-0.5">{user.email}</p>
                  </div>
                </button>
                <button
                  onClick={onLogout}
                  title="Sign Out"
                  className="p-1 px-1.5 rounded-md hover:bg-rose-600 hover:text-white text-[10px] 2xl:text-xs font-medium font-mono text-slate-400 transition-all flex items-center space-x-0.5"
                >
                  <LogOut className="w-2.5 h-2.5 2xl:w-3 2xl:h-3" />
                  <span>Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => onLogin(true)}
                className="flex items-center space-x-1.5 bg-gradient-to-r from-blue-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-semibold text-xs 2xl:text-sm px-3.5 py-2 rounded-xl shadow-md transition-all active:scale-95 whitespace-nowrap cursor-pointer hover:shadow-lg hover:scale-105 duration-200"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Admin Login</span>
              </button>
            )}

            {/* Admin Shield Badge */}
            {isAdmin && (
              <div 
                onClick={() => setTab('dashboard')}
                className="flex items-center space-x-1 border border-rose-500/30 bg-rose-500/10 text-rose-500 text-[10px] 2xl:text-xs font-mono font-bold px-1.5 py-0.5 rounded-full cursor-pointer animate-pulse shrink-0"
              >
                <ShieldCheck className="w-3 h-3 2xl:w-3.5 2xl:h-3.5" />
                <span>ADMIN</span>
              </div>
            )}
          </div>

          {/* Mobile hamburger menu */}
          <div className="flex lg:hidden items-center space-x-2 sm:space-x-3">
            {/* Tablet-friendly Admin Login Button in the header */}
            {!user ? (
              <button
                onClick={() => onLogin(true)}
                className="hidden md:flex items-center space-x-1 bg-gradient-to-r from-blue-600 to-rose-600 text-white font-semibold text-xs px-2.5 py-1.5 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap cursor-pointer hover:shadow-md hover:scale-105 duration-200"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Admin Login</span>
              </button>
            ) : (
              <button
                onClick={() => setTab('dashboard')}
                className="hidden md:flex items-center space-x-1.5 bg-slate-950/20 dark:bg-white/5 border border-slate-800/10 dark:border-white/10 rounded-lg p-1 shrink-0"
              >
                {user.photoURL ? (
                  <img referrerPolicy="no-referrer" className="h-6 w-6 rounded-md object-cover border border-rose-500" src={user.photoURL || undefined} alt="avatar" />
                ) : (
                  <div className="h-6 w-6 rounded-md bg-blue-600 flex items-center justify-center text-white text-[9px] font-bold font-mono">
                    {user.displayName?.substr(0, 2).toUpperCase() || 'AD'}
                  </div>
                )}
                {isAdmin && <ShieldCheck className="w-3 h-3 text-rose-500 animate-pulse" />}
              </button>
            )}

            <button
              onClick={handleDarkModeToggle}
              title="Toggle Theme"
              className={`p-2 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 duration-200 ${
                isDarkMode 
                  ? 'border-slate-800 bg-slate-900 text-yellow-400 hover:bg-slate-800' 
                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {isDarkMode ? '☀️' : '🌙'}
            </button>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className={`p-2.5 rounded-lg border focus:outline-none ${
                isDarkMode 
                  ? 'border-slate-800 text-slate-200 hover:bg-slate-800' 
                  : 'border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileOpen && (
        <div className={`lg:hidden border-t max-h-[calc(100vh-5rem)] overflow-y-auto ${
          isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        } py-4 px-4 space-y-4 animate-fadeIn`}>
          
          {/* Top Authentication and Theme Block for Quick Mobile Access */}
          <div className={`pb-4 border-b ${isDarkMode ? 'border-slate-850' : 'border-slate-150'} flex flex-col space-y-3`}>
            <div className="flex items-center justify-between gap-3">
              {/* Theme Toggle inside the mobile navigation menu at the top */}
              <button
                onClick={handleDarkModeToggle}
                className={`flex-1 flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isDarkMode 
                    ? 'bg-slate-900 border-slate-800 text-yellow-400 hover:bg-slate-800' 
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center space-x-1.5">
                  <span>Theme: {isDarkMode ? 'Dark' : 'Light'}</span>
                </span>
                <span className="text-sm">{isDarkMode ? '☀️' : '🌙'}</span>
              </button>
              
              {/* Admin Badge if admin */}
              {user && isAdmin && (
                <div 
                  onClick={() => { setTab('dashboard'); setMobileOpen(false); }}
                  className="flex items-center space-x-1 border border-rose-500/30 bg-rose-500/10 text-rose-500 text-[10px] font-mono font-bold px-2.5 py-2.5 rounded-xl cursor-pointer animate-pulse shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>ADMIN</span>
                </div>
              )}
            </div>

            {user ? (
              <div className={`flex items-center justify-between p-3 rounded-xl border ${
                isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div 
                  onClick={() => { setTab('dashboard'); setMobileOpen(false); }}
                  className="flex items-center space-x-3 cursor-pointer"
                >
                  {user.photoURL ? (
                    <img referrerPolicy="no-referrer" className="h-9 w-9 rounded-lg object-cover border border-rose-500" src={user.photoURL || undefined} alt="avatar" />
                  ) : (
                    <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-mono font-bold">
                      {user.displayName?.substr(0, 2).toUpperCase() || 'US'}
                    </div>
                  )}
                  <div className="text-left">
                    <p className="text-xs font-bold leading-tight">{user.displayName || 'Client'}</p>
                    <p className="text-[10px] text-slate-400 leading-none truncate max-w-[140px] mt-0.5">{user.email}</p>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => { onLogout?.(); setMobileOpen(false); }}
                    className="p-1 px-2 bg-rose-650/10 hover:bg-rose-600 hover:text-white rounded text-[10px] font-bold font-mono text-rose-500 transition-all flex items-center space-x-1 cursor-pointer"
                  >
                    <LogOut className="w-2.5 h-2.5" />
                    <span>Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => { onLogin(true); setMobileOpen(false); }}
                className="w-full py-3 bg-gradient-to-r from-blue-600 via-purple-600 to-rose-600 hover:from-blue-700 hover:to-rose-750 text-white rounded-xl text-center font-bold text-xs flex items-center justify-center space-x-2 shadow-md active:scale-95 transition-all cursor-pointer"
              >
                <LogIn className="w-4 h-4 animate-pulse" />
                <span>Admin Login Portal</span>
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <div className="space-y-1">
            {primaryNavItems.map((item) => (
              <a
                key={item.id}
                href={item.path}
                onClick={(e) => handleNavClick(e, item.id)}
                className={`block w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === item.id 
                    ? 'bg-rose-600 text-white shadow-sm font-bold' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 text-slate-300 hover:text-white' 
                      : 'hover:bg-slate-100 text-slate-700 hover:text-slate-900'
                }`}
              >
                {item.label}
              </a>
            ))}

            {/* Mobile Portals Accordion */}
            <div className="space-y-1">
              <button
                onClick={() => setMobilePortalsOpen(!mobilePortalsOpen)}
                className={`flex items-center justify-between w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  academicNavItems.some(i => activeTab === i.id)
                    ? 'bg-rose-600/10 text-rose-500 font-bold' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 text-slate-300' 
                      : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>Portal Services</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobilePortalsOpen ? 'rotate-180' : ''}`} />
              </button>
              {mobilePortalsOpen && (
                <div className="pl-4 space-y-1 border-l border-slate-200 dark:border-slate-800 ml-4">
                  {academicNavItems.map((sub) => (
                    <a
                      key={sub.id}
                      href={sub.path}
                      onClick={(e) => {
                        handleNavClick(e, sub.id);
                        setMobileOpen(false);
                      }}
                      className={`block w-full text-left px-4 py-2 rounded-lg text-xs font-semibold ${
                        activeTab === sub.id
                          ? 'text-rose-500 font-bold'
                          : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {sub.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Policies Accordion */}
            <div className="space-y-1">
              <button
                onClick={() => setMobilePoliciesOpen(!mobilePoliciesOpen)}
                className={`flex items-center justify-between w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === 'info-hub'
                    ? 'bg-rose-600/10 text-rose-500 font-bold' 
                    : isDarkMode 
                      ? 'hover:bg-slate-800 text-slate-300' 
                      : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>Policies & Info</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobilePoliciesOpen ? 'rotate-180' : ''}`} />
              </button>
              {mobilePoliciesOpen && (
                <div className="pl-4 space-y-1 border-l border-slate-200 dark:border-slate-800 ml-4">
                  {policyNavItems.map((sub) => (
                    <a
                      key={sub.id}
                      href={sub.id === 'community-guidelines' ? '/community-guidelines' : sub.id === 'about' ? '/about' : `/${sub.id}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                          e.preventDefault();
                          if (sub.id === 'community-guidelines') {
                            setTab('community-guidelines');
                          } else if (sub.id === 'about') {
                            setTab('about');
                          } else {
                            setTab('info-hub', sub.id);
                          }
                          setMobileOpen(false);
                        }
                      }}
                      className={`block w-full text-left px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {sub.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Theme Toggle Option */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 mt-2">
              <button
                onClick={() => {
                  handleDarkModeToggle();
                }}
                className={`flex items-center justify-between w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  isDarkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100/60'
                }`}
              >
                <span>{isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                <span className="text-base">{isDarkMode ? '☀️' : '🌙'}</span>
              </button>
            </div>
          </div>

        </div>
      )}
    </header>
  );
};

import { CustomHtmlRenderer } from './CustomHtmlInjections';

interface FooterProps {
  setTab: (tab: string, itemId?: string) => void;
  isDarkMode: boolean;
  siteSettings?: SiteSettings | null;
}

export const Footer: React.FC<FooterProps> = ({ setTab, isDarkMode, siteSettings }) => {
  const [hubs, setHubs] = useState<ContactHub[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(siteSettings || null);

  useEffect(() => {
    if (siteSettings) {
      setSettings(siteSettings);
    }
  }, [siteSettings]);

  const handleFooterNavClick = (e: React.MouseEvent<HTMLAnchorElement>, targetTab: string) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    setTab(targetTab);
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
        console.warn("Failed to load footer hubs:", err);
      }

      if (!siteSettings) {
        try {
          const siteSet = await fetchSiteSettings();
          setSettings(siteSet);
        } catch (err) {
          console.warn("Failed to load footer settings:", err);
        }
      }
    }
    loadData();

    return () => unsubscribeHubs();
  }, []);

  const socialLinks = resolveAllSocialLinks(settings);

  return (
    <footer className={`${
      isDarkMode ? 'bg-slate-950 text-slate-400 border-t border-slate-900' : 'bg-slate-900 text-slate-300'
    } pt-16 pb-8 transition-colors duration-300`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
          
          {/* Column 1: Brand Info & Social Media Links */}
          <div className="space-y-6">
            {hubs.length > 0 ? (
              hubs.map((hub) => (
                <div key={hub.id} className="space-y-3 pb-4 border-b border-slate-800 last:border-b-0">
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-blue-600 shadow text-white font-bold font-display text-lg">
                      {hub.initials || 'TG'}
                    </div>
                    <div>
                      <h3 className="font-display font-medium text-lg text-white leading-tight">{hub.title}</h3>
                      {hub.subtitle && (
                        <p className="text-[10px] uppercase font-mono tracking-wider text-rose-500">{hub.subtitle}</p>
                      )}
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-400">
                    {hub.description}
                  </p>
                  {hub.phone && (
                    <div className="flex items-center space-x-3 text-sm text-slate-400">
                      <Phone className="w-4 h-4 text-rose-500" />
                      <span>{hub.phone}</span>
                    </div>
                  )}
                  {hub.email && (
                    <div className="flex items-center space-x-3 text-sm text-slate-400">
                      <Mail className="w-4 h-4 text-blue-500" />
                      <span>{hub.email}</span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-blue-600 shadow text-white font-bold font-display text-lg">TG</div>
                  <div>
                    <h3 className="font-display font-medium text-lg text-white">{settings?.heroTitle || 'TonyGists Media'}</h3>
                    <p className="text-[10px] uppercase font-mono tracking-wider text-rose-500">Tech Hub Integration</p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-400">
                  {settings?.heroSubtitle || "Nigeria's tier-one digital technology hub. We build premium, localized CBT examination complexes, report portals, websites, and deliver professional technology solutions."}
                </p>
                <div className="flex items-center space-x-3 text-sm text-slate-400">
                  <Phone className="w-4 h-4 text-rose-500" />
                  <span>{settings?.contactPhone || '+234 705 801 6223'}</span>
                </div>
                <div className="flex items-center space-x-3 text-sm text-slate-400">
                  <Mail className="w-4 h-4 text-blue-500" />
                  <span>{settings?.contactEmail || 'tonygists@gmail.com'}</span>
                </div>
                </div>
            )}

            {/* Always Render Global Social Media Links */}
            {socialLinks.length > 0 && (
              <div className="pt-2 border-t border-slate-800/80">
                <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-2.5 font-bold">Connect On Social Media</p>
                <div className="flex flex-wrap items-center gap-2">
                  {socialLinks.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-600 text-slate-300 hover:text-white transition-all text-xs font-mono flex items-center gap-1.5 border border-slate-700/50 shadow-sm"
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

          {/* Column 2: Tech Services */}
          <div>
            <h4 className="font-display font-semibold text-white tracking-wide mb-6 uppercase text-sm">Tech Services</h4>
            <ul className="space-y-3 text-sm text-left">
              <li>
                <a 
                  href="/services/school-portal" 
                  onClick={(e) => { e.preventDefault(); setTab('services', 'school-portal'); }}
                  className="hover:text-rose-500 text-slate-400 transition-colors block text-left"
                >
                  School Portal Integration
                </a>
              </li>
              <li>
                <a 
                  href="/services/cbt-software" 
                  onClick={(e) => { e.preventDefault(); setTab('services', 'cbt-software'); }}
                  className="hover:text-rose-500 text-slate-400 transition-colors block text-left"
                >
                  CBT Software Installation
                </a>
              </li>
              <li>
                <a 
                  href="/services/mobile-app" 
                  onClick={(e) => { e.preventDefault(); setTab('services', 'mobile-app'); }}
                  className="hover:text-rose-500 text-slate-400 transition-colors block text-left"
                >
                  Mobile App Development
                </a>
              </li>
              <li>
                <a 
                  href="/services/web-dev" 
                  onClick={(e) => { e.preventDefault(); setTab('services', 'web-dev'); }}
                  className="hover:text-rose-500 text-slate-400 transition-colors block text-left"
                >
                  Website Development
                </a>
              </li>
              <li>
                <a 
                  href="/services/ecommerce-dev" 
                  onClick={(e) => { e.preventDefault(); setTab('services', 'ecommerce-dev'); }}
                  className="hover:text-rose-500 text-slate-400 transition-colors block text-left"
                >
                  E-commerce Solutions
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Policies & Helpdesk */}
          <div>
            <h4 className="font-display font-semibold text-white tracking-wide mb-6 uppercase text-sm">Policies & Compliance</h4>
            <ul className="space-y-2.5 text-sm text-left">
              <li>
                <div className="flex items-center justify-between group/cg">
                  <a 
                    href="/community-guidelines" 
                    onClick={(e) => { 
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault(); 
                        setTab('community-guidelines'); 
                      }
                    }}
                    id="footer-nav-community-guidelines"
                    className="hover:text-rose-400 text-slate-300 font-semibold transition-colors block text-left flex-1"
                  >
                    Community Guidelines
                  </a>
                  <a
                    href="/community-guidelines"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open Community Guidelines in new tab"
                    className="opacity-60 hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 transition-opacity"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </li>
              <li>
                <a 
                  href="/privacy" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'privacy'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a 
                  href="/adsense-policy" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'adsense-policy'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  AdSense & Ads Policy
                </a>
              </li>
              <li>
                <a 
                  href="/terms" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'terms'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Terms & Conditions
                </a>
              </li>
              <li>
                <a 
                  href="/editorial-policy" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'editorial'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Editorial Standards
                </a>
              </li>
              <li>
                <a 
                  href="/fact-checking" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'fact-checking'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Fact-Checking Policy
                </a>
              </li>
              <li>
                <a 
                  href="/corrections" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'corrections'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Corrections Policy
                </a>
              </li>
              <li>
                <a 
                  href="/dmca" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'dmca'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  DMCA Copyright
                </a>
              </li>
              <li>
                <a 
                  href="/disclaimer" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'disclaimer'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Disclaimer Notice
                </a>
              </li>
              <li>
                <a 
                  href="/cookie-policy" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'cookies'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Cookie Policy
                </a>
              </li>
              <li>
                <a 
                  href="/accessibility" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'accessibility'); }}
                  className="hover:text-rose-400 text-slate-400 transition-colors block text-left"
                >
                  Accessibility Statement
                </a>
              </li>
              <li>
                <a 
                  href="/support" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'support'); }}
                  className="hover:text-rose-400 text-slate-400 font-semibold transition-colors block text-left"
                >
                  Helpdesk Support
                </a>
              </li>
              <li>
                <a 
                  href="/sitemap" 
                  onClick={(e) => { e.preventDefault(); setTab('info-hub', 'sitemap'); }}
                  className="hover:text-rose-400 text-slate-400 font-semibold transition-colors block text-left"
                >
                  Visual Sitemap
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* Search Engine Indexes & Spiritual Portals sitemap removed from public view as requested */}

        {/* Dynamic Custom HTML Widget / AdSense Placement */}
        <CustomHtmlRenderer placement="footer" className="my-6" />

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-slate-800/80 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500">
          <p>© {new Date().getFullYear()} TonyGists Media & Tech Hub. All rights reserved globally.</p>
          <div className="flex space-x-6 mt-4 md:mt-0">
            <a href="https://tonyodijie.blogspot.com" target="_blank" rel="noopener noreferrer" className="hover:text-white flex items-center space-x-1 transition-colors">
              <span>Original Blogspot Portal</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-slate-800">|</span>
            <span className="font-mono">LAGOS // ABUJA // PORT HARCOURT</span>
          </div>
        </div>

      </div>
    </footer>
  );
};
