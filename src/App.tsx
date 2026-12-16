import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth, loginWithGoogle, logoutUser, isUserAdmin, checkRedirectLoginResult } from './lib/firebase';
import { Header, Footer } from './components/HeaderFooter';
import { HomeView } from './components/views/HomeView';
import { ViewLoadingSkeleton } from './components/common/ViewLoadingSkeleton';
import { seedDatabaseIfEmpty, fetchSiteSettings, subscribeToSiteSettings, updateSiteSettings, syncUserProfile, fetchSitePages, subscribeToSitePages } from './lib/db';
import { SiteSettings, SitePage } from './types';
import { saveAuthReturnState, getAndClearAuthReturnState } from './lib/authRedirect';
import { FALLBACK_POSTS, FALLBACK_SERVICES, FALLBACK_PRODUCTS } from './data/mockData';
import IMPORTED_POSTS from './data/importedPosts.json';
import { PRIORITY_EDITORIAL_CATEGORIES } from './lib/blogAutomation';
import { useCustomHtmlInjections, CustomHtmlRenderer } from './components/CustomHtmlInjections';
import { LiveChatWidget } from './components/LiveChatWidget';
import { GlobalReaderActivityWidget } from './components/GlobalReaderActivityWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import { resolveAllSocialLinks } from './lib/socialUtils';

// Helper for robust code-splitting with automatic network-retry
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ [key: string]: any }>,
  namedExport?: string
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const module = await factory();
      return { default: namedExport ? module[namedExport] : (module.default || module) };
    } catch (err: any) {
      console.warn(`[TonyGists] Retrying dynamic import for ${namedExport || 'component'}:`, err);
      await new Promise(r => setTimeout(r, 400));
      try {
        const module = await factory();
        return { default: namedExport ? module[namedExport] : (module.default || module) };
      } catch (retryErr) {
        console.error(`[TonyGists] Failed dynamic import for ${namedExport || 'component'}:`, retryErr);
        throw retryErr;
      }
    }
  });
}

// Code-split all secondary routes with retry-enabled React.lazy to keep initial load lightweight
const BlogView = lazyWithRetry(() => import('./components/views/BlogView'), 'BlogView');
const ServicesView = lazyWithRetry(() => import('./components/views/ServicesView'), 'ServicesView');
const ProductsView = lazyWithRetry(() => import('./components/views/ProductsView'), 'ProductsView');
const OtherViews = lazyWithRetry(() => import('./components/views/OtherViews'), 'OtherViews');
const DashboardView = lazyWithRetry(() => import('./components/views/DashboardView'), 'DashboardView');
const CertificationsView = lazyWithRetry(() => import('./components/views/CertificationsView'), 'CertificationsView');
const GalleryPicturesView = lazyWithRetry(() => import('./components/views/GalleryPicturesView'), 'GalleryPicturesView');
const RssFeedView = lazyWithRetry(() => import('./components/views/RssFeedView'), 'RssFeedView');
const DownloadsView = lazyWithRetry(() => import('./components/views/DownloadsView'), 'DownloadsView');
const ResearchView = lazyWithRetry(() => import('./components/views/ResearchView'), 'ResearchView');
const SmartTestHubView = lazyWithRetry(() => import('./components/views/SmartTestHubView'), 'SmartTestHubView');
const AdvertBookingView = lazyWithRetry(() => import('./components/views/AdvertBookingView'), 'AdvertBookingView');
const MyAdvertBookingsView = lazyWithRetry(() => import('./components/views/MyAdvertBookingsView'), 'MyAdvertBookingsView');
const InfoHubView = lazyWithRetry(() => import('./components/views/InfoHubView'), 'InfoHubView');
const TonyGistsMailView = lazyWithRetry(() => import('./components/views/TonyGistsMailView'), 'TonyGistsMailView');
const DonationsPaymentView = lazyWithRetry(() => import('./components/views/DonationsPaymentView'), 'DonationsPaymentView');
const DynamicPageView = lazyWithRetry(() => import('./components/views/DynamicPageView'), 'DynamicPageView');
const CommunityGuidelinesView = lazyWithRetry(() => import('./components/views/CommunityGuidelinesView'), 'CommunityGuidelinesView');
const TonyGistsMoneyTransferView = lazyWithRetry(() => import('./components/views/TonyGistsMoneyTransferView'), 'TonyGistsMoneyTransferView');
const CopyrightVerificationView = lazyWithRetry(() => import('./components/views/CopyrightVerificationView'), 'CopyrightVerificationView');
const AuthorProfileView = lazyWithRetry(() => import('./components/views/AuthorProfileView'), 'AuthorProfileView');
const CommunicationView = lazyWithRetry(() => import('./components/views/ecosystem/CommunicationView'), 'CommunicationView');
const ProductivityView = lazyWithRetry(() => import('./components/views/ecosystem/ProductivityView'), 'ProductivityView');
const BusinessSolutionsView = lazyWithRetry(() => import('./components/views/ecosystem/BusinessSolutionsView'), 'BusinessSolutionsView');
const EducationView = lazyWithRetry(() => import('./components/views/ecosystem/EducationView'), 'EducationView');
const CreativeTechView = lazyWithRetry(() => import('./components/views/ecosystem/CreativeTechView'), 'CreativeTechView');
const AppStoreView = lazyWithRetry(() => import('./components/views/ecosystem/AppStoreView'), 'AppStoreView');
const SupportView = lazyWithRetry(() => import('./components/views/ecosystem/SupportView'), 'SupportView');
const LoginModal = lazyWithRetry(() => import('./components/LoginModal'), 'LoginModal');

export default function App() {
  const [tab, setTab] = useState<string>('home');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = sessionStorage.getItem('tg_site_settings');
        if (cached) return JSON.parse(cached);
      }
    } catch {}
    return null;
  });

  const loadSiteSettings = async () => {
    try {
      const settings = await fetchSiteSettings();
      setSiteSettings(settings);
      try {
        if (typeof window !== 'undefined' && settings) {
          sessionStorage.setItem('tg_site_settings', JSON.stringify(settings));
        }
      } catch {}
    } catch (err) {
      console.warn("Failed to load site settings in App:", err);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeToSiteSettings((data) => {
      setSiteSettings(data);
      try {
        if (typeof window !== 'undefined' && data) {
          sessionStorage.setItem('tg_site_settings', JSON.stringify(data));
        }
      } catch {}
    });
    return () => unsubscribe();
  }, []);
  
  // Use custom background scripts and HTML block injections dynamically
  useCustomHtmlInjections();
  
  // Theme context state (reads from local storage default light)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme_preference') === 'dark';
  });

  // Client Session States
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);

  // Site Pages Publishing Management State & Helpers
  const [sitePages, setSitePages] = useState<SitePage[]>(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = sessionStorage.getItem('tg_site_pages');
        if (cached) return JSON.parse(cached);
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    fetchSitePages().then(pages => {
      if (pages && pages.length > 0) {
        setSitePages(pages);
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('tg_site_pages', JSON.stringify(pages));
          }
        } catch {}
      }
    });
    const unsub = subscribeToSitePages(pages => {
      if (pages && pages.length > 0) {
        setSitePages(pages);
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('tg_site_pages', JSON.stringify(pages));
          }
        } catch {}
      }
    });
    return () => unsub();
  }, []);

  const getPageIdForTab = (t: string): string => {
    switch (t) {
      case 'tonygists-mail': return 'tonygists-mail';
      case 'downloads': return 'downloads';
      case 'research': return 'research';
      case 'blog': return 'blog';
      case 'rss-feed': return 'rss-feed';
      case 'services': return 'services';
      case 'products': return 'products';
      case 'smart-test-hub': return 'smart-test-hub';
      case 'advert-booking': return 'advert-booking';
      case 'portfolio': return 'portfolio';
      case 'about': return 'about';
      case 'faq': return 'faq';
      case 'support': return 'support';
      case 'communication': return 'communication';
      case 'productivity': return 'productivity';
      case 'business': case 'business-solutions': case 'solutions': return 'business';
      case 'education': return 'education';
      case 'creative-tech': return 'creative-tech';
      case 'app-store': return 'app-store';
      case 'contact': return 'contact';
      case 'community-guidelines': case 'guidelines': return 'community-guidelines';
      case 'info-hub': case 'privacy': case 'terms': case 'disclaimer': case 'cookies': return 'info-hub';
      case 'video-call': case 'videocall': return 'video-call';
      case 'donations-payment': case 'donations': case 'donate': case 'payment': return 'donations-payment';
      default: {
        const found = sitePages.find(p => p.pageId === t || p.slug.replace(/^\/+|\/+$/g, '') === t.replace(/^\/+|\/+$/g, ''));
        return found ? found.pageId : t;
      }
    }
  };

  const isPagePublished = (t: string): boolean => {
    const pageId = getPageIdForTab(t);
    if (!pageId) return true;
    const p = sitePages.find(sp => sp.pageId === pageId);
    return p ? p.published : true;
  };

  const renderViewWithPublishCheck = (currentTab: string, element: React.ReactNode) => {
    const wrapped = (
      <ErrorBoundary inline onReset={() => handleNavigate('home')}>
        <React.Suspense fallback={<ViewLoadingSkeleton />}>
          {element}
        </React.Suspense>
      </ErrorBoundary>
    );

    if (currentTab === 'home' || currentTab === 'dashboard') return wrapped;
    const published = isPagePublished(currentTab);
    if (published) return wrapped;

    if (isAdmin) {
      return (
        <div className="space-y-4 max-w-5xl mx-auto px-4 pt-4">
          <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 px-4 py-3 rounded-xl text-xs flex items-center justify-between">
            <span className="font-mono">⚠️ Admin Preview Mode: This page is currently UNPUBLISHED to public visitors.</span>
            <button onClick={() => handleNavigate('dashboard')} className="underline font-bold cursor-pointer">Manage in Dashboard</button>
          </div>
          {wrapped}
        </div>
      );
    }

    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center bg-slate-900 text-white rounded-2xl shadow-xl my-12 mx-auto max-w-2xl border border-slate-800">
        <div className="w-16 h-16 bg-red-500/10 text-red-400 rounded-full flex items-center justify-center mb-4 text-2xl font-bold">⚠️</div>
        <h2 className="text-2xl font-bold mb-2">Page Unavailable</h2>
        <p className="text-slate-300 mb-6 text-sm">This page is currently unavailable.</p>
        <p className="text-xs text-slate-500 mb-6">The administrator has temporarily unpublished this section for maintenance or review.</p>
        <button onClick={() => handleNavigate('home')} className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-xl transition-colors shadow-lg shadow-blue-600/20 cursor-pointer">
          Return to Homepage
        </button>
      </div>
    );
  };

  const resolveRouteFromUrl = () => {
    const originalPath = window.location.pathname;
    const path = originalPath.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    
    let resolvedTab = 'home';
    let resolvedPostId: string | null = null;
    let resolvedItemId: string | null = null;
    
    // Path-based pretty routing
    if (path === '/forms' || path.startsWith('/forms/') || params.get('tab') === 'forms') {
      resolvedTab = 'not-found';
    } else if (path.startsWith('/blog/category/') || path.startsWith('/category/')) {
      resolvedTab = 'blog';
      const catSlug = originalPath.replace(/^\/(?:blog\/category|category)\//i, '').split('/')[0]?.trim();
      if (catSlug) {
        const matchedCat = PRIORITY_EDITORIAL_CATEGORIES.find(
          (c) => c.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === catSlug.toLowerCase()
        ) || decodeURIComponent(catSlug);
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('tonygists:category', { detail: { category: matchedCat } }));
        }, 60);
      }
    } else if (path.startsWith('/blog') || path.startsWith('/post') || path.startsWith('/posts')) {
      resolvedTab = 'blog';
      // Match patterns like /blog/how-digital-services-..., /post/slug, /posts/slug
      const blogMatch = originalPath.match(/^\/(?:blog|post|posts)(?:\/([^/?#]+))?/i);
      if (blogMatch && blogMatch[1]) {
        const rawSlug = blogMatch[1].trim();
        if (rawSlug) {
          resolvedPostId = decodeURIComponent(rawSlug);
        }
      }
    } else if (path === '/services/tonygists-money-transfer' || path === '/tonygists-money-transfer' || path === '/services/money-transfer' || path === '/money-transfer') {
      resolvedTab = 'tonygists-money-transfer';
    } else if (path.startsWith('/services')) {
      const segments = originalPath.split('/');
      if (segments.length > 2 && (segments[2] === 'tonygists-money-transfer' || segments[2] === 'money-transfer')) {
        resolvedTab = 'tonygists-money-transfer';
      } else {
        resolvedTab = 'services';
        if (segments.length > 2 && segments[2]) {
          resolvedItemId = segments[2];
        }
      }
    } else if (path.startsWith('/products')) {
      resolvedTab = 'products';
      const segments = originalPath.split('/');
      if (segments.length > 2 && segments[2]) {
        resolvedItemId = segments[2];
      }
    } else if (path === '/portfolio') {
      resolvedTab = 'portfolio';
    } else if (path === '/certifications' || path === '/tony-gists-certifications') {
      resolvedTab = 'certifications';
    } else if (path === '/rss' || path === '/rss-feed' || path === '/feed') {
      resolvedTab = 'rss-feed';
    } else if (path.startsWith('/downloads')) {
      resolvedTab = 'downloads';
      const segments = originalPath.split('/');
      if (segments.length > 2 && segments[2]) {
        resolvedItemId = decodeURIComponent(segments[2]);
      }
    } else if (path.startsWith('/gallery-pictures') || path.startsWith('/gallery')) {
      resolvedTab = 'gallery-pictures';
      const segments = originalPath.split('/');
      if (segments.length > 2 && segments[2]) {
        resolvedItemId = decodeURIComponent(segments[2]);
      }
    } else if (path === '/research') {
      resolvedTab = 'research';
    } else if (path === '/smart-test-hub' || path === '/test-hub') {
      resolvedTab = 'smart-test-hub';
    } else if (path === '/advert-booking' || path === '/advertise' || path === '/booking') {
      resolvedTab = 'advert-booking';
    } else if (path === '/tonygists-mail' || path === '/mail' || path === '/tonygistsmail') {
      resolvedTab = 'tonygists-mail';
    } else if (path === '/donations-payment' || path === '/donate' || path === '/donations' || path === '/payment') {
      resolvedTab = 'donations-payment';
    } else if (path === '/my-advert-bookings' || path === '/my-adverts') {
      resolvedTab = 'my-advert-bookings';
    } else if (path.startsWith('/author')) {
      resolvedTab = 'author';
      const segments = originalPath.split('/');
      if (segments.length > 2 && segments[2]) {
        resolvedItemId = decodeURIComponent(segments[2]);
      } else {
        resolvedItemId = 'tony-odijie';
      }
    } else if (path === '/about' || path === '/about-us') {
      resolvedTab = 'about';
    } else if (path === '/communication') {
      resolvedTab = 'communication';
    } else if (path === '/productivity') {
      resolvedTab = 'productivity';
    } else if (path === '/business' || path === '/business-solutions' || path === '/solutions') {
      resolvedTab = 'business';
    } else if (path === '/education') {
      resolvedTab = 'education';
    } else if (path === '/creative-tech' || path === '/creative') {
      resolvedTab = 'creative-tech';
    } else if (path === '/app-store' || path === '/apps') {
      resolvedTab = 'app-store';
    } else if (path === '/support' || path === '/help' || path === '/help-support') {
      resolvedTab = 'support';
    } else if (path === '/faq' || path === '/frequently-asked-questions' || path === '/help-faq') {
      resolvedTab = 'faq';
    } else if (path === '/contact' || path === '/contact-us') {
      resolvedTab = 'contact';
    } else if (path === '/community-guidelines' || path === '/community-guideline' || path === '/guidelines') {
      resolvedTab = 'community-guidelines';
    } else if (path === '/privacy' || path === '/privacy-policy') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'privacy';
    } else if (path === '/terms' || path === '/terms-and-conditions' || path === '/terms-conditions') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'terms';
    } else if (path === '/disclaimer') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'disclaimer';
    } else if (path === '/cookie-policy' || path === '/cookies') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'cookies';
    } else if (path === '/editorial-policy' || path === '/editorial') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'editorial';
    } else if (path === '/corrections' || path === '/corrections-policy') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'corrections';
    } else if (path === '/fact-checking' || path === '/fact-checking-policy') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'fact-checking';
    } else if (path === '/copyright-policy' || path === '/dmca' || path === '/dmca-policy') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'dmca';
    } else if (path === '/adsense-policy') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'adsense-policy';
    } else if (path === '/accessibility' || path === '/accessibility-statement') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'accessibility';
    } else if (path === '/sitemap') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'sitemap';
    } else if (path === '/info-hub' || path === '/policies' || path === '/legal') {
      resolvedTab = 'info-hub';
      resolvedItemId = 'privacy';
    } else if (path.startsWith('/copyright/verify') || path.startsWith('/verify-copyright') || path.startsWith('/copyright')) {
      resolvedTab = 'copyright-verify';
      const match = originalPath.match(/^\/(?:copyright\/verify|verify-copyright|copyright)(?:\/([^/?#]+))?/i);
      if (match && match[1]) {
        resolvedItemId = decodeURIComponent(match[1]);
      }
    } else if (path === '/dashboard' || path === '/admin' || path.startsWith('/admin/') || path.startsWith('/dashboard/')) {
      resolvedTab = 'dashboard';
    } else {
      const cleanPath = path.replace(/^\/+|\/+$/g, '');
      const dynamicMatch = sitePages.find(p => p.slug.replace(/^\/+|\/+$/g, '') === cleanPath);
      if (dynamicMatch) {
        resolvedTab = dynamicMatch.pageId === 'smart-test-hub' ? 'smart-test-hub' : dynamicMatch.pageId;
      } else {
        const urlTab = params.get('tab');
        if (urlTab) resolvedTab = urlTab;
      }
    }
    
    const urlPostId = params.get('postId');
    const urlItem = params.get('item');
    if (urlPostId) resolvedPostId = urlPostId;
    if (urlItem) resolvedItemId = urlItem;
    
    setTab(resolvedTab);
    setSelectedPostId(resolvedPostId);
    setSelectedItemId(resolvedItemId);
  };

  // Check url params on load and set proper tab + post + item + popstate sync
  useEffect(() => {
    resolveRouteFromUrl();

    const handlePopState = () => {
      resolveRouteFromUrl();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const handleNavigate = (newTab: string, itemId?: string | null, postId?: string | null) => {
    const normalizedTab = (newTab === 'business-solutions' || newTab === 'solutions') ? 'business' : newTab;
    setTab(normalizedTab);
    setSelectedPostId(postId || null);
    setSelectedItemId(itemId || null);
    
    // Generate beautiful pretty URLs
    let newPath = '/';
    if (normalizedTab === 'author') {
      newPath = itemId ? `/author/${itemId}` : '/author/tony-odijie';
    } else if (normalizedTab === 'about') {
      newPath = '/about';
    } else if (normalizedTab === 'contact') {
      newPath = '/contact';
    } else if (normalizedTab === 'blog') {
      newPath = postId ? `/blog/${postId}` : '/blog';
    } else if (normalizedTab === 'services') {
      newPath = itemId ? `/services/${itemId}` : '/services';
    } else if (normalizedTab === 'products') {
      newPath = itemId ? `/products/${itemId}` : '/products';
    } else if (normalizedTab === 'portfolio') {
      newPath = '/portfolio';
    } else if (normalizedTab === 'certifications') {
      newPath = '/certifications';
    } else if (normalizedTab === 'donations-payment' || normalizedTab === 'donations' || normalizedTab === 'donate') {
      newPath = '/donations-payment';
    } else if (normalizedTab === 'gallery-pictures') {
      newPath = itemId ? `/gallery-pictures/${itemId}` : '/gallery-pictures';
    } else if (normalizedTab === 'rss-feed') {
      newPath = '/rss';
    } else if (normalizedTab === 'downloads') {
      newPath = itemId ? `/downloads/${itemId}` : '/downloads';
    } else if (normalizedTab === 'research') {
      newPath = '/research';
    } else if (normalizedTab === 'smart-test-hub') {
      newPath = '/smart-test-hub';
    } else if (normalizedTab === 'communication') {
      newPath = '/communication';
    } else if (normalizedTab === 'productivity') {
      newPath = '/productivity';
    } else if (normalizedTab === 'business') {
      newPath = '/business';
    } else if (normalizedTab === 'education') {
      newPath = '/education';
    } else if (normalizedTab === 'creative-tech') {
      newPath = '/creative-tech';
    } else if (normalizedTab === 'app-store') {
      newPath = '/app-store';
    } else if (normalizedTab === 'support') {
      newPath = '/support';
    } else if (normalizedTab === 'community-guidelines') {
      newPath = '/community-guidelines';
    } else if (normalizedTab === 'tonygists-money-transfer') {
      newPath = '/services/tonygists-money-transfer';
    } else if (normalizedTab === 'dashboard') {
      newPath = '/dashboard';
    } else if (normalizedTab === 'info-hub') {
      newPath = itemId ? `/${itemId}` : '/privacy';
      if (itemId === 'cookies') newPath = '/cookie-policy';
      if (itemId === 'editorial') newPath = '/editorial-policy';
      if (itemId === 'dmca') newPath = '/copyright-policy';
      if (itemId === 'corrections') newPath = '/corrections';
      if (itemId === 'fact-checking') newPath = '/fact-checking';
      if (itemId === 'accessibility') newPath = '/accessibility';
    } else if (normalizedTab !== 'home') {
      newPath = `/${normalizedTab}`;
    }
    
    window.history.pushState(null, '', newPath);
    if (normalizedTab !== tab && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Sync Class-list changes to root HTML elements for complete Tailwind retro-fitting
  useEffect(() => {
    const root = window.document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      localStorage.setItem('theme_preference', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme_preference', 'light');
    }
  }, [isDarkMode]);

  // Dynamic SEO & Search Engine Optimization Metadata Sync
  useEffect(() => {
    const canonicalOrigin = 'https://www.tonygists.name.ng';
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    const configuredTitle = siteSettings?.globalSeoTitle?.trim() || (siteSettings?.siteTitle?.trim() ? `${siteSettings.siteTitle.trim()} - Media & Tech Hub` : '');
    let pageTitle = configuredTitle || "TonyGists Media & Tech Hub - Technology, AI, Software & Digital Learning";
    let pageDesc = siteSettings?.globalSeoDescription?.trim() || siteSettings?.siteDescription?.trim() || "Independent Nigerian technology journalism, AI guides, software development tutorials, cybersecurity briefings, and educational CBT software solutions.";
    let pageKeywords = siteSettings?.globalSeoKeywords?.trim() || "TonyGists, Nigerian Technology, Software Development, Artificial Intelligence, Cybersecurity, Mobile Applications, CBT Software, Digital Skills";
    let pageImage = siteSettings?.globalOgImageUrl?.trim() || `${canonicalOrigin}/images/editorial/cloud-infra.jpg`;
    let pageUrl = `${canonicalOrigin}${currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '')}`;
    let schemaMarkup: any = null;

    const allKnownPosts: any[] = [...FALLBACK_POSTS, ...(Array.isArray(IMPORTED_POSTS) ? IMPORTED_POSTS : [])];

    // Determine current metadata based on tab, postId or itemId
    if (tab === 'blog' && selectedPostId) {
      const activePost = allKnownPosts.find(p => p.id === selectedPostId || p.slug === selectedPostId);
      if (activePost) {
        pageTitle = activePost.seoTitle || `${activePost.title} | TonyGists`;
        pageDesc = activePost.seoDescription || activePost.summary || activePost.content.replace(/<[^>]*>/g, '').substring(0, 160);
        if (activePost.tags && activePost.tags.length > 0) {
          pageKeywords = activePost.tags.join(', ');
        }
        const resolvedImg = activePost.imageUrl && activePost.imageUrl.startsWith('/')
          ? `${canonicalOrigin}${activePost.imageUrl}`
          : (activePost.imageUrl || pageImage);
        pageImage = resolvedImg;
        pageUrl = `${canonicalOrigin}/blog/${activePost.slug || activePost.id}`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "Article",
          "mainEntityOfPage": {
            "@type": "WebPage",
            "@id": pageUrl
          },
          "headline": activePost.title,
          "description": pageDesc,
          "image": pageImage,
          "author": {
            "@type": "Person",
            "name": activePost.authorName || 'Tony Odijie',
            "url": `${canonicalOrigin}/author/tony-odijie`
          },
          "publisher": {
            "@type": "Organization",
            "name": "TonyGists Media & Tech Hub",
            "logo": {
              "@type": "ImageObject",
              "url": `${canonicalOrigin}/images/editorial/cloud-infra.jpg`
            }
          },
          "datePublished": activePost.publishedAt || "2026-08-01T00:00:00Z",
          "dateModified": activePost.updatedAt || activePost.publishedAt || "2026-08-30T00:00:00Z"
        };
      }
    } else if (tab === 'services' && selectedItemId) {
      const activeService = FALLBACK_SERVICES.find(s => s.id === selectedItemId || s.slug === selectedItemId);
      if (activeService) {
        pageTitle = `${activeService.title} | TonyGists Tech Services`;
        pageDesc = activeService.description;
        pageImage = `${canonicalOrigin}/images/editorial/software-dev.jpg`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "Service",
          "name": activeService.title,
          "description": activeService.description,
          "provider": {
            "@type": "Organization",
            "name": "TonyGists Media & Tech Hub"
          }
        };
      }
    } else if (tab === 'products' && selectedItemId) {
      const activeProduct = FALLBACK_PRODUCTS.find(p => p.id === selectedItemId || p.slug === selectedItemId);
      if (activeProduct) {
        pageTitle = `${activeProduct.title} | TonyGists Applications Directory`;
        pageDesc = activeProduct.description;
        pageImage = activeProduct.screenshots?.[0] || pageImage;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "Product",
          "name": activeProduct.title,
          "description": activeProduct.description,
          "image": pageImage,
          "offers": {
            "@type": "Offer",
            "price": activeProduct.numericPrice || 0,
            "priceCurrency": "NGN",
            "availability": "https://schema.org/InStock"
          }
        };
      }
    } else {
      if (tab === 'blog') {
        pageTitle = "Technology, AI & Digital Skills Editorial | TonyGists";
        pageDesc = "In-depth Nigerian technology guides, software engineering tutorials, cybersecurity advice, and education technology coverage.";
        pageUrl = `${canonicalOrigin}/blog`;
      } else if (tab === 'downloads') {
        pageTitle = "Software Downloads & Android Utilities | TonyGists";
        pageDesc = "Download official TonyGists desktop utilities, CBT packages, and Android applications.";
        pageUrl = `${canonicalOrigin}/downloads`;
      } else if (tab === 'rss-feed') {
        pageTitle = "Editorial Feed & Updates | TonyGists Media & Tech Hub";
        pageDesc = "Follow recent TonyGists technology briefings, tutorials, and software releases.";
        pageUrl = `${canonicalOrigin}/rss`;
      } else if (tab === 'smart-test-hub') {
        pageTitle = "TonyGists Smart Test Hub | Interactive CBT Practice";
        pageDesc = "Practice timed Computer-Based Tests for JAMB UTME, WAEC, and institutional aptitude assessments.";
        pageUrl = `${canonicalOrigin}/smart-test-hub`;
      } else if (tab === 'gallery-pictures') {
        pageTitle = "Gallery & Visual Showcase | TonyGists";
        pageDesc = "Explore product interfaces, technical workshops, and community milestones from TonyGists.";
        pageUrl = `${canonicalOrigin}/gallery-pictures`;
      } else if (tab === 'research') {
        pageTitle = "Technical Research & Systems Architecture | TonyGists";
        pageDesc = "Field notes on cybersecurity, offline LAN assessment systems, and Nigerian digital education infrastructure.";
        pageUrl = `${canonicalOrigin}/research`;
      } else if (tab === 'tonygists-mail') {
        pageTitle = "TonyGists Mail | Webmail & Communication Portal";
        pageDesc = "Access TonyGists Mail for organization email and workflow communication.";
        pageUrl = `${canonicalOrigin}/tonygists-mail`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "name": "TonyGists Mail",
          "url": "https://www.tonygistsmail.name.ng/",
          "applicationCategory": "BusinessApplication",
          "description": "Access TonyGists Mail to send, receive, and manage your emails from any device."
        };
      } else if (tab === 'donations-payment') {
        const donationTitle = siteSettings?.donationPageTitle || "Donations / Payment";
        pageTitle = `${donationTitle} | TonyGists Media & Tech Hub`;
        pageDesc = "Support TonyGists and help sustain independent educational resources, CBT utilities, and open technical publishing.";
        pageUrl = `${canonicalOrigin}/donations-payment`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "WebPage",
          "name": donationTitle,
          "url": pageUrl,
          "description": pageDesc
        };
      } else if (tab === 'about') {
        pageTitle = "About Us | TonyGists Media & Tech Hub";
        pageDesc = "Learn about TonyGists Media & Tech Hub, our editorial mission, publisher Tony Odijie, and educational technology work in Nigeria.";
        pageUrl = `${canonicalOrigin}/about`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "AboutPage",
          "name": "About TonyGists Media & Tech Hub",
          "url": pageUrl,
          "description": pageDesc
        };
      } else if (tab === 'contact') {
        pageTitle = "Contact Us | TonyGists Media & Tech Hub";
        pageDesc = "Reach TonyGists Media & Tech Hub in Lagos, Nigeria via official email, WhatsApp support, or the direct inquiry form.";
        pageUrl = `${canonicalOrigin}/contact`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "ContactPage",
          "name": "Contact TonyGists Media & Tech Hub",
          "url": pageUrl,
          "description": pageDesc
        };
      } else if (tab === 'author') {
        pageTitle = "Tony Odijie - Founder & Technology Author | TonyGists";
        pageDesc = "Tony Odijie is a Nigerian technology entrepreneur, software developer, and founder of TonyGists Media & Tech Hub.";
        pageUrl = `${canonicalOrigin}/author/tony-odijie`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          "mainEntity": {
            "@type": "Person",
            "@id": `${canonicalOrigin}/author/tony-odijie#person`,
            "name": "Tony Odijie",
            "url": `${canonicalOrigin}/author/tony-odijie`,
            "jobTitle": "Technology Entrepreneur and Software Developer",
            "description": "Nigerian technology entrepreneur, software developer, and founder of TonyGists Media & Tech Hub.",
            "worksFor": {
              "@type": "Organization",
              "name": "TonyGists Media & Tech Hub",
              "url": canonicalOrigin
            }
          }
        };
      } else if (tab === 'info-hub') {
        const subTitleMap: Record<string, string> = {
          privacy: 'Privacy Policy',
          terms: 'Terms and Conditions',
          editorial: 'Editorial Policy',
          corrections: 'Corrections Policy',
          'fact-checking': 'Fact-Checking Policy',
          dmca: 'Copyright & DMCA Policy',
          disclaimer: 'Disclaimer',
          cookies: 'Cookie Policy',
          'adsense-policy': 'Advertising Disclosure',
          accessibility: 'Accessibility Statement',
          support: 'Support & FAQs',
          sitemap: 'Sitemap'
        };
        const label = subTitleMap[selectedItemId || 'privacy'] || 'Legal & Editorial Policies';
        pageTitle = `${label} | TonyGists Media & Tech Hub`;
        pageDesc = `${label} for TonyGists Media & Tech Hub (${canonicalOrigin}).`;
      } else if (tab === 'community-guidelines') {
        pageTitle = "Community Guidelines | TonyGists";
        pageDesc = "Community participation standards for respectful, authentic technical discussions on TonyGists.";
        pageUrl = `${canonicalOrigin}/community-guidelines`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "WebPage",
          "name": pageTitle,
          "url": pageUrl,
          "description": pageDesc
        };
      } else if (tab === 'tonygists-money-transfer') {
        pageTitle = "Fintech & Payment Integration Solutions | TonyGists";
        pageDesc = "Payment workflow and institutional billing integration services from TonyGists Media & Tech Hub.";
        pageUrl = `${canonicalOrigin}/services/tonygists-money-transfer`;
      } else if (tab === 'communication') {
        pageTitle = "Communication Platforms | TonyGists Talkio & Mail";
        pageDesc = "Connect teams, classrooms, and communities with TonyGists Talkio video meetings, TonyGists Mail, and browser video calling.";
        pageUrl = `${canonicalOrigin}/communication`;
      } else if (tab === 'productivity') {
        pageTitle = "Productivity Tools | TonyGists Keep Digital Notes";
        pageDesc = "Organize ideas, pinned notes, task checklists, and digital reminders cleanly across your devices with TonyGists Keep.";
        pageUrl = `${canonicalOrigin}/productivity`;
      } else if (tab === 'business') {
        pageTitle = "Business Solutions & Admin Portal | TonyGists";
        pageDesc = "Smarter workforce management, employee onboarding, attendance, payroll coordination, and enterprise systems via TonyGists Admin Portal.";
        pageUrl = `${canonicalOrigin}/business`;
      } else if (tab === 'education') {
        pageTitle = "Education Platforms | Smart Test Hub & Research";
        pageDesc = "Interactive Computer-Based Test (CBT) exam preparation, progress review, and structured research support tools on TonyGists.";
        pageUrl = `${canonicalOrigin}/education`;
      } else if (tab === 'creative-tech') {
        pageTitle = "Creative & Tech Solutions | Copyright & Portfolio";
        pageDesc = "Explore independent copyright documentation and verification alongside Tony Odijie's software development portfolio.";
        pageUrl = `${canonicalOrigin}/creative-tech`;
      } else if (tab === 'app-store') {
        pageTitle = "TonyGists App Store | Digital Products & Downloads";
        pageDesc = "Discover and download mobile applications, software tools, and desktop utilities built across the TonyGists ecosystem.";
        pageUrl = `${canonicalOrigin}/app-store`;
      } else if (tab === 'support' || tab === 'faq') {
        pageTitle = "Help & Support Center | TonyGists Media & Tech Hub";
        pageDesc = "Search frequently asked questions across TonyGists communication tools, apps, education systems, business portals, and access.";
        pageUrl = `${canonicalOrigin}/${tab === 'faq' ? 'faq' : 'support'}`;
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "WebPage",
          "name": pageTitle,
          "url": pageUrl,
          "description": pageDesc
        };
      }

      if (!schemaMarkup) {
        schemaMarkup = {
          "@context": "https://schema.org",
          "@type": "WebSite",
          "name": "TonyGists Media & Tech Hub",
          "url": canonicalOrigin,
          "description": pageDesc
        };
      }
    }

    // Apply document and header updates
    document.title = pageTitle;

    const updateMetaTag = (selector: string, attributeName: string, attributeValue: string, contentValue: string) => {
      let metaNode = document.head.querySelector(selector);
      if (!metaNode) {
        metaNode = document.createElement('meta');
        metaNode.setAttribute(attributeName, attributeValue);
        document.head.appendChild(metaNode);
      }
      metaNode.setAttribute('content', contentValue);
    };

    const updateLinkTag = (selector: string, attributeName: string, attributeValue: string, hrefValue: string) => {
      let linkNode = document.head.querySelector(selector);
      if (!linkNode) {
        linkNode = document.createElement('link');
        linkNode.setAttribute(attributeName, attributeValue);
        document.head.appendChild(linkNode);
      }
      linkNode.setAttribute('href', hrefValue);
    };

    updateLinkTag('link[rel="canonical"]', 'rel', 'canonical', pageUrl);
    updateMetaTag('meta[name="description"]', 'name', 'description', pageDesc);
    updateMetaTag('meta[name="keywords"]', 'name', 'keywords', pageKeywords);

    updateMetaTag('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    updateMetaTag('meta[property="og:description"]', 'property', 'og:description', pageDesc);
    updateMetaTag('meta[property="og:image"]', 'property', 'og:image', pageImage);
    updateMetaTag('meta[property="og:url"]', 'property', 'og:url', pageUrl);
    updateMetaTag('meta[property="og:type"]', 'property', 'og:type', tab === 'blog' && selectedPostId ? 'article' : 'website');

    updateMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    updateMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', pageTitle);
    updateMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', pageDesc);
    updateMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', pageImage);

    if (siteSettings?.faviconUrl?.trim()) {
      updateLinkTag('link[rel="icon"]', 'rel', 'icon', siteSettings.faviconUrl.trim());
    }

    const dynamicSameAs = resolveAllSocialLinks(siteSettings).map(l => l.url).filter(Boolean);

    const orgSchema = {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${canonicalOrigin}/#organization`,
      "name": siteSettings?.siteTitle?.trim() || "TonyGists Media & Tech Hub",
      "url": canonicalOrigin,
      "logo": siteSettings?.logoUrl?.trim() || `${canonicalOrigin}/images/editorial/cloud-infra.jpg`,
      "sameAs": dynamicSameAs.length > 0 ? dynamicSameAs : [
        "https://facebook.com/tonygists",
        "https://www.tonygistsmail.name.ng/"
      ],
      "contactPoint": {
        "@type": "ContactPoint",
        "email": siteSettings?.contactEmail?.trim() || "tonygists@gmail.com",
        "contactType": "customer service"
      }
    };

    const websiteSchema = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${canonicalOrigin}/#website`,
      "name": "TonyGists Media & Tech Hub",
      "url": canonicalOrigin,
      "description": pageDesc,
      "publisher": { "@id": `${canonicalOrigin}/#organization` },
      "potentialAction": {
        "@type": "SearchAction",
        "target": {
          "@type": "EntryPoint",
          "urlTemplate": `${canonicalOrigin}/blog?search={search_term_string}`
        },
        "query-input": "required name=search_term_string"
      }
    };

    const tabNameFormatted = tab === 'home' ? 'Home' : tab.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
    const breadcrumbSchema = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Home",
          "item": `${canonicalOrigin}/`
        },
        ...(tab !== 'home' ? [{
          "@type": "ListItem",
          "position": 2,
          "name": tabNameFormatted,
          "item": pageUrl
        }] : [])
      ]
    };

    const combinedGraph = {
      "@context": "https://schema.org",
      "@graph": [
        orgSchema,
        websiteSchema,
        breadcrumbSchema,
        ...(schemaMarkup ? [schemaMarkup] : [])
      ]
    };

    let schemaScript = document.getElementById('tonygists-jsonld') as HTMLScriptElement;
    if (!schemaScript) {
      schemaScript = document.createElement('script');
      schemaScript.id = 'tonygists-jsonld';
      schemaScript.type = 'application/ld+json';
      document.head.appendChild(schemaScript);
    }
    schemaScript.innerHTML = JSON.stringify(combinedGraph, null, 2);

  }, [tab, selectedPostId, selectedItemId, siteSettings]);

  // Launch initial Firestores seeding checks and session locks
  useEffect(() => {
    async function performInitialization() {
      try {
        loadSiteSettings();
        const redirectUser = await checkRedirectLoginResult();
        if (redirectUser) {
          const isAdm = isUserAdmin(redirectUser);
          setUser(redirectUser);
          setIsAdmin(isAdm);
          const returnState = getAndClearAuthReturnState();
          if (returnState) {
            if (returnState.tab) {
              setTab(returnState.tab);
            } else if (isAdm) {
              setTab('dashboard');
            }
            if (returnState.postId !== undefined) setSelectedPostId(returnState.postId);
            if (returnState.itemId !== undefined) setSelectedItemId(returnState.itemId);
            if (returnState.url && window.history && window.history.replaceState) {
              window.history.replaceState(null, '', returnState.url);
            }
          } else if (isAdm) {
            setTab('dashboard');
            window.history.replaceState(null, '', '/dashboard');
          }
        }

        // Run auto seeding in background after page is interactive
        setTimeout(() => {
          seedDatabaseIfEmpty().catch(err => {
            console.warn("Auto seeding is bypassable or already complete:", err);
          });
        }, 2000);
      } catch (err) {
        console.warn("Initialization notice:", err);
      }
    }
    performInitialization();

    // Listen to Google OAuth state locks
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        const isAdm = isUserAdmin(currentUser);
        setIsAdmin(isAdm);
        if (isAdm && currentUser.email) {
          try {
            sessionStorage.setItem('tg_admin_email', currentUser.email.toLowerCase().trim());
          } catch {}
        }
        try {
          await syncUserProfile(currentUser);
        } catch (err) {
          console.warn("User profile sync notice:", err);
        }
      } else {
        setUser(null);
        setIsAdmin(false);
        try {
          sessionStorage.removeItem('tg_admin_email');
        } catch {}
      }
      setAuthChecking(false);
    });

    return () => unsubscribe();
  }, []);

  const [isAdminLoginModalMode, setIsAdminLoginModalMode] = useState(false);

  const handleLogin = (forAdmin: boolean = false) => {
    setIsAdminLoginModalMode(Boolean(forAdmin));
    // Persist current route, post slug, and item context before triggering authentication
    saveAuthReturnState({
      tab: forAdmin ? 'dashboard' : tab,
      postId: selectedPostId,
      itemId: selectedItemId,
      url: forAdmin ? '/dashboard' : (window.location.pathname + window.location.search + window.location.hash)
    });
    setIsLoginModalOpen(true);
  };

  const handleLoginSuccess = (loggedInUser: FirebaseUser, emailIsAdmin: boolean) => {
    setUser(loggedInUser);
    setIsAdmin(emailIsAdmin);

    // Retrieve and restore exact return URL and state if preserved
    const returnState = getAndClearAuthReturnState();
    if (returnState) {
      if (returnState.tab) {
        setTab(returnState.tab);
      } else if (emailIsAdmin && isAdminLoginModalMode) {
        setTab('dashboard');
      }
      if (returnState.postId !== undefined) {
        setSelectedPostId(returnState.postId);
      }
      if (returnState.itemId !== undefined) {
        setSelectedItemId(returnState.itemId);
      }
      if (returnState.url && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', returnState.url);
      }
    } else if (emailIsAdmin && isAdminLoginModalMode) {
      setTab('dashboard');
      window.history.pushState(null, '', '/dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser(null);
      setIsAdmin(false);
      setTab('home');
    } catch (err) {
      console.error(err);
      setUser(null);
      setIsAdmin(false);
      setTab('home');
    }
  };

  const handleToggleTheme = () => {
    setIsDarkMode(prev => !prev);
  };

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${
      isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
    }`}>
      
      {/* Site-wide Body Start Custom HTML Placement */}
      <CustomHtmlRenderer placement="body_start" className="w-full text-center py-2 bg-transparent z-10" />

      {/* Dynamic Header Component */}
      <Header 
        tab={tab} 
        setTab={handleNavigate} 
        user={user}
        isAdmin={isAdmin}
        onLogin={handleLogin}
        onLogout={handleLogout}
        isDarkMode={isDarkMode}
        toggleTheme={handleToggleTheme}
        sitePages={sitePages}
        siteSettings={siteSettings}
      />

      {/* Main viewport Container with fade routing */}
      <main className="flex-1 w-full relative">
        <div key={tab} className="mx-auto tg-page-transition">
          {siteSettings?.maintenanceMode && !isAdmin && tab !== 'dashboard' ? (
            <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 py-16 text-center max-w-2xl mx-auto space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 text-2xl font-bold">
                !
              </div>
              <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white">
                Scheduled Maintenance in Progress
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {siteSettings?.siteTitle || 'TonyGists Media & Tech Hub'} is currently undergoing scheduled platform maintenance. Please check back shortly.
              </p>
              <button
                type="button"
                onClick={() => handleLogin(true)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Staff / Admin Sign In
              </button>
            </div>
          ) : (
            <>
          {tab === 'home' && (
            <ErrorBoundary inline onReset={() => handleNavigate('home')}>
              <HomeView 
                setTab={handleNavigate} 
                setSelectedPostId={setSelectedPostId} 
                isDarkMode={isDarkMode} 
                siteSettings={siteSettings}
              />
            </ErrorBoundary>
          )}

          {tab === 'blog' && renderViewWithPublishCheck('blog', (
            <BlogView 
              user={user}
              onLogin={handleLogin}
              selectedPostId={selectedPostId} 
              setSelectedPostId={setSelectedPostId}
              setTab={handleNavigate}
              isDarkMode={isDarkMode}
              siteSettings={siteSettings}
            />
          ))}

          {tab === 'services' && renderViewWithPublishCheck('services', (
            <ServicesView 
              isDarkMode={isDarkMode} 
              selectedServiceId={selectedItemId}
              setSelectedServiceId={setSelectedItemId}
            />
          ))}

          {tab === 'products' && renderViewWithPublishCheck('products', (
            <ProductsView 
              user={user}
              onLogin={handleLogin}
              setTab={handleNavigate}
              isDarkMode={isDarkMode}
              selectedProductId={selectedItemId}
              setSelectedProductId={setSelectedItemId}
              siteSettings={siteSettings}
            />
          ))}

          {(tab === 'portfolio' || tab === 'about' || tab === 'contact') && renderViewWithPublishCheck(tab, (
            <OtherViews 
              viewType={tab as 'portfolio' | 'about' | 'contact'} 
              isDarkMode={isDarkMode} 
              setTab={handleNavigate}
              siteSettings={siteSettings}
            />
          ))}

          {tab === 'author' && (
            <ErrorBoundary inline onReset={() => handleNavigate('home')}>
              <React.Suspense fallback={<ViewLoadingSkeleton />}>
                <AuthorProfileView 
                  setTab={handleNavigate}
                  isDarkMode={isDarkMode}
                  setSelectedPostId={setSelectedPostId}
                />
              </React.Suspense>
            </ErrorBoundary>
          )}

          {tab === 'certifications' && renderViewWithPublishCheck('certifications', (
            <CertificationsView isDarkMode={isDarkMode} />
          ))}

          {tab === 'gallery-pictures' && renderViewWithPublishCheck('gallery-pictures', (
            <GalleryPicturesView 
              isDarkMode={isDarkMode} 
              selectedSectionId={selectedItemId}
              setSelectedSectionId={setSelectedItemId}
              user={user}
              isAdmin={isAdmin}
              onLogin={handleLogin}
            />
          ))}

          {tab === 'rss-feed' && renderViewWithPublishCheck('rss-feed', (
            <RssFeedView isDarkMode={isDarkMode} />
          ))}

          {tab === 'downloads' && renderViewWithPublishCheck('downloads', (
            <DownloadsView 
              isDarkMode={isDarkMode} 
              initialAppId={selectedItemId}
              onNavigate={(appId) => handleNavigate('downloads', appId)}
            />
          ))}

          {tab === 'research' && renderViewWithPublishCheck('research', (
            <ResearchView isDarkMode={isDarkMode} />
          ))}

          {tab === 'smart-test-hub' && renderViewWithPublishCheck('smart-test-hub', (
            <SmartTestHubView isDarkMode={isDarkMode} isAdmin={isAdmin} />
          ))}

          {tab === 'advert-booking' && renderViewWithPublishCheck('advert-booking', (
            <AdvertBookingView 
              setTab={handleNavigate}
              user={user}
            />
          ))}

          {tab === 'my-advert-bookings' && renderViewWithPublishCheck('advert-booking', (
            <MyAdvertBookingsView 
              setTab={handleNavigate}
              user={user}
            />
          ))}

          {tab === 'tonygists-mail' && renderViewWithPublishCheck('tonygists-mail', (
            <TonyGistsMailView 
              isDarkMode={isDarkMode}
              setTab={handleNavigate}
            />
          ))}

          {tab === 'donations-payment' && renderViewWithPublishCheck('donations-payment', (
            (siteSettings?.donationPageEnabled !== false || isAdmin) ? (
              <DonationsPaymentView 
                isDarkMode={isDarkMode}
                siteSettings={siteSettings}
                setTab={handleNavigate}
              />
            ) : (
              <div className="py-20 text-center space-y-4 max-w-md mx-auto">
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Donations Portal Offline</h2>
                <p className="text-sm text-slate-500">The donations and payment portal is currently undergoing scheduled updates. Please check back shortly.</p>
                <button 
                  onClick={() => handleNavigate('home')} 
                  className="px-6 py-2.5 rounded-xl bg-[#315BFF] hover:bg-[#254EDB] text-white font-bold text-xs cursor-pointer"
                >
                  Return Home
                </button>
              </div>
            )
          ))}

          {tab === 'dashboard' && (
            <ErrorBoundary inline onReset={() => handleNavigate('home')}>
              <React.Suspense fallback={<ViewLoadingSkeleton />}>
                <DashboardView 
                  user={user}
                  isAdmin={isAdmin}
                  onLogin={handleLogin}
                  onLogout={handleLogout}
                  isDarkMode={isDarkMode}
                  setTab={handleNavigate}
                  setSelectedPostId={setSelectedPostId}
                  onSettingsSaved={loadSiteSettings}
                />
              </React.Suspense>
            </ErrorBoundary>
          )}

          {tab === 'communication' && renderViewWithPublishCheck('communication', (
            <CommunicationView setTab={handleNavigate} />
          ))}

          {tab === 'productivity' && renderViewWithPublishCheck('productivity', (
            <ProductivityView setTab={handleNavigate} />
          ))}

          {tab === 'business' && renderViewWithPublishCheck('business', (
            <BusinessSolutionsView setTab={handleNavigate} />
          ))}

          {tab === 'education' && renderViewWithPublishCheck('education', (
            <EducationView setTab={handleNavigate} />
          ))}

          {tab === 'creative-tech' && renderViewWithPublishCheck('creative-tech', (
            <CreativeTechView setTab={handleNavigate} />
          ))}

          {tab === 'app-store' && renderViewWithPublishCheck('app-store', (
            <AppStoreView setTab={handleNavigate} />
          ))}

          {(tab === 'support' || tab === 'faq') && renderViewWithPublishCheck(tab, (
            <SupportView setTab={handleNavigate} />
          ))}

          {tab === 'info-hub' && renderViewWithPublishCheck('info-hub', (
            <InfoHubView 
              isDarkMode={isDarkMode}
              initialSubTab={selectedItemId}
              setTab={handleNavigate}
            />
          ))}

          {tab === 'community-guidelines' && renderViewWithPublishCheck('community-guidelines', (
            <CommunityGuidelinesView 
              isDarkMode={isDarkMode}
              setTab={handleNavigate}
              onBack={() => handleNavigate('home')}
            />
          ))}

          {tab === 'tonygists-money-transfer' && renderViewWithPublishCheck('tonygists-money-transfer', (
            <TonyGistsMoneyTransferView 
              isDarkMode={isDarkMode}
              setTab={handleNavigate}
            />
          ))}

          {tab === 'copyright-verify' && (
            <ErrorBoundary inline onReset={() => handleNavigate('home')}>
              <React.Suspense fallback={<ViewLoadingSkeleton />}>
                <CopyrightVerificationView 
                  isDarkMode={isDarkMode}
                  documentNumber={selectedItemId || undefined}
                  setTab={handleNavigate}
                />
              </React.Suspense>
            </ErrorBoundary>
          )}

          {tab === 'not-found' && (
            <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center my-12 mx-auto max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
              <h2 className="text-2xl font-bold mb-2 text-slate-900 dark:text-white">Page Not Found</h2>
              <p className="text-slate-600 dark:text-slate-300 mb-6 text-sm">
                This page is no longer available on TonyGists.
              </p>
              <button
                onClick={() => handleNavigate('home')}
                className="px-6 py-2.5 bg-[#315BFF] hover:bg-[#254EDB] text-white font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Return to Homepage
              </button>
            </div>
          )}

          {/* Dynamic Custom Pages Handler */}
          {(() => {
            const customPage = sitePages.find(p => p.pageId === tab || p.slug.replace(/^\/+|\/+$/g, '') === tab.replace(/^\/+|\/+$/g, ''));
            if (customPage && !['home', 'blog', 'services', 'products', 'portfolio', 'about', 'contact', 'author', 'certifications', 'gallery-pictures', 'rss-feed', 'downloads', 'research', 'smart-test-hub', 'advert-booking', 'my-advert-bookings', 'tonygists-mail', 'donations-payment', 'dashboard', 'faq', 'support', 'communication', 'productivity', 'business', 'education', 'creative-tech', 'app-store', 'info-hub', 'forms', 'not-found', 'community-guidelines', 'tonygists-money-transfer', 'copyright-verify'].includes(tab)) {
              return renderViewWithPublishCheck(customPage.pageId, (
                <DynamicPageView page={customPage} isDarkMode={isDarkMode} isAdmin={isAdmin} />
              ));
            }
            return null;
          })()}
            </>
          )}

        </div>
      </main>

      {/* Dynamic Footer Component */}
      <Footer 
        setTab={handleNavigate} 
        isDarkMode={isDarkMode} 
        siteSettings={siteSettings}
      />

      {/* Fallback Login Modal overlay */}
      {isLoginModalOpen && (
        <React.Suspense fallback={null}>
          <LoginModal 
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            isDarkMode={isDarkMode}
            onLoginSuccess={handleLoginSuccess}
            isAdminMode={isAdminLoginModalMode}
          />
        </React.Suspense>
      )}

      {/* Floating Support Live Chat Widget */}
      <LiveChatWidget isDarkMode={isDarkMode} user={user} isAdmin={isAdmin} />

      {/* Global Reader Activity Floating Widget */}
      <GlobalReaderActivityWidget 
        setTab={handleNavigate} 
        user={user}
        isAdmin={isAdmin}
        onAdminLogin={() => handleLogin(true)}
      />

      {/* Sidebar HTML gadgets render inline inside GlobalSidebar instead of floating fixed over the viewport */}

      {/* Site-wide Body End Custom HTML Placement */}
      <CustomHtmlRenderer placement="body_end" className="w-full text-center py-2 bg-transparent z-10" />

    </div>
  );
}
