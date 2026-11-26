import React, { useState, useEffect, useMemo } from 'react';
import {
  Award, TrendingUp, Folder, Tag, Mail, Share2,
  ExternalLink, Search, Check, Play, ArrowRight, Calendar,
  Globe, Youtube, Twitter, Facebook, Linkedin, Instagram, MessageCircle,
  Github, Send, ChevronDown, ShieldCheck, Code, Megaphone, Video,
  Image as ImageIcon, Cpu, Bot, Smartphone, GraduationCap, Briefcase,
  BookOpen, AlertCircle
} from 'lucide-react';
import {
  SidebarWidget,
  SidebarSettings,
  BlogPost
} from '../../types';
import {
  subscribeToSidebarWidgets,
  fetchSidebarSettings,
  fetchSiteSettings,
  DEFAULT_SIDEBAR_SETTINGS,
  subscribeToBlogPosts,
  subscribeToNewsletter,
  parseToMs
} from '../../lib/db';
import { getUniquePostImage } from '../../lib/blogDeduplication';
import { CustomHtmlRenderer } from '../CustomHtmlInjections';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';

export interface GlobalSidebarProps {
  pageType: 'home' | 'blog_listing' | 'blog_post' | 'category' | 'tag' | 'search' | 'static' | 'about' | 'contact' | 'info_hub' | 'services' | 'products' | 'downloads' | 'general';
  currentPageId?: string;
  currentCategory?: string | null;
  currentTag?: string | null;
  currentPost?: BlogPost | null;
  onNavigate?: (tab: string, itemId?: string | null, postId?: string | null) => void;
  isDarkMode?: boolean;
  className?: string;
  sticky?: boolean;
  customWidgets?: SidebarWidget[]; // Optional override (e.g. for preview in admin)
}

function formatPublishedDate(publishedAt: any): string {
  const ms = parseToMs(publishedAt);
  if (ms > 0) {
    return new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }
  return 'Editorial';
}

function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function getShortExcerpt(summary?: string, content?: string, maxLen = 96): string {
  const clean = stripHtmlTags(summary || '') || stripHtmlTags(content || '');
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen).replace(/\s+\S*$/, '') + '…';
}

function getCategorySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function getCategoryIcon(categoryName: string) {
  const lower = categoryName.toLowerCase();
  if (lower.includes('ai') || lower.includes('artificial')) return Bot;
  if (lower.includes('software') || lower.includes('dev') || lower.includes('code') || lower.includes('web')) return Code;
  if (lower.includes('cyber') || lower.includes('security') || lower.includes('privacy')) return ShieldCheck;
  if (lower.includes('mobile') || lower.includes('app') || lower.includes('android')) return Smartphone;
  if (lower.includes('edu') || lower.includes('cbt') || lower.includes('skill') || lower.includes('learn')) return GraduationCap;
  if (lower.includes('tech') || lower.includes('cloud') || lower.includes('infra')) return Cpu;
  if (lower.includes('business') || lower.includes('startup') || lower.includes('fintech')) return Briefcase;
  if (lower.includes('nigeria') || lower.includes('news') || lower.includes('media')) return Globe;
  return Folder;
}

function isCcnaWidget(widget: SidebarWidget): boolean {
  const html = (widget.content?.htmlCode || (widget.content as any)?.code || '').toLowerCase();
  const title = (widget.title || '').toLowerCase();
  return (
    widget.id === 'widget-ccna-founder' ||
    title.includes('ccna') ||
    title.includes('cisco') ||
    html.includes('3220df8c-fede-46a1-ad0f-a729d342038e')
  );
}

function extractCredlyBadgeId(widget: SidebarWidget): string | null {
  const html = widget.content?.htmlCode || (widget.content as any)?.code || '';
  const match = html.match(/data-share-badge-id=["']([a-zA-Z0-9-]+)["']/i);
  return match ? match[1] : null;
}

export const GlobalSidebar: React.FC<GlobalSidebarProps> = ({
  pageType,
  currentPageId = pageType,
  currentCategory,
  currentTag,
  currentPost,
  onNavigate,
  isDarkMode = true,
  className = '',
  sticky,
  customWidgets
}) => {
  const [widgets, setWidgets] = useState<SidebarWidget[]>(customWidgets || []);
  const [settings, setSettings] = useState<SidebarSettings>(() => {
    try {
      if (typeof window !== 'undefined') {
        const local = localStorage.getItem('tonygists_sidebar_settings');
        if (local) return { ...DEFAULT_SIDEBAR_SETTINGS, ...JSON.parse(local) };
      }
    } catch {}
    return DEFAULT_SIDEBAR_SETTINGS;
  });
  const [adsEnabled, setAdsEnabled] = useState(false);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [newsletterMessage, setNewsletterMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Track independently expanded accordion panels by widget ID
  const [expandedWidgets, setExpandedWidgets] = useState<Record<string, boolean>>(() => {
    if (customWidgets && customWidgets.length > 0) {
      return Object.fromEntries(customWidgets.map(w => [w.id, true]));
    }
    return {};
  });

  const toggleWidget = (widgetId: string) => {
    setExpandedWidgets(prev => ({
      ...prev,
      [widgetId]: !prev[widgetId]
    }));
  };

  // 1. Subscribe to widgets and settings
  useEffect(() => {
    if (customWidgets) {
      setWidgets(customWidgets);
      setExpandedWidgets(Object.fromEntries(customWidgets.map(w => [w.id, true])));
      return;
    }

    const unsubWidgets = subscribeToSidebarWidgets((data) => {
      setWidgets(data);
    });

    fetchSidebarSettings().then(setSettings).catch(() => {});
    fetchSiteSettings().then((s) => setAdsEnabled(Boolean(s?.adsEnabled))).catch(() => {});

    const handleSettingsUpdate = (e: any) => {
      if (e.detail) setSettings(e.detail);
    };
    window.addEventListener('tonygists:sidebar-settings-updated', handleSettingsUpdate);

    return () => {
      unsubWidgets();
      window.removeEventListener('tonygists:sidebar-settings-updated', handleSettingsUpdate);
    };
  }, [customWidgets]);

  // 2. Fetch posts for dynamic widgets (Recent, Popular, Categories, etc.)
  useEffect(() => {
    const unsubPosts = subscribeToBlogPosts((data) => {
      setPosts(data);
    });
    return () => unsubPosts();
  }, []);

  // 3. Filter widgets based on display rules
  const activeWidgets = useMemo(() => {
    return widgets
      .filter(w => w.isActive)
      .filter(w => adsEnabled || w.type !== 'advertisement')
      .filter(w => {
        if (w.excludePages && w.excludePages.length > 0) {
          if (w.excludePages.includes(currentPageId) || w.excludePages.includes(pageType)) {
            return false;
          }
        }

        switch (w.displayRule) {
          case 'all':
            return true;
          case 'home_only':
            return pageType === 'home' || currentPageId === 'home';
          case 'blog_posts_only':
            return pageType === 'blog_post' || !!currentPost;
          case 'blog_listings_only':
            return pageType === 'blog_listing' || pageType === 'category' || pageType === 'tag' || pageType === 'search';
          case 'category_only':
            if (currentCategory && w.targetCategories && w.targetCategories.length > 0) {
              return w.targetCategories.some(c => c.toLowerCase() === currentCategory.toLowerCase());
            }
            if (currentPost?.category && w.targetCategories && w.targetCategories.length > 0) {
              return w.targetCategories.some(c => c.toLowerCase() === currentPost.category.toLowerCase());
            }
            return pageType === 'category' || (w.targetCategories && w.targetCategories.length === 0);
          case 'tag_only':
            if (currentTag && w.targetTags && w.targetTags.length > 0) {
              return w.targetTags.some(t => t.toLowerCase() === currentTag.toLowerCase());
            }
            if (currentPost?.tags && w.targetTags && w.targetTags.length > 0) {
              return currentPost.tags.some(pt => w.targetTags?.some(t => t.toLowerCase() === pt.toLowerCase()));
            }
            return pageType === 'tag';
          case 'specific_pages':
            if (!w.targetPages || w.targetPages.length === 0) return true;
            return w.targetPages.includes(currentPageId) || w.targetPages.includes(pageType);
          default:
            return true;
        }
      })
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [widgets, adsEnabled, pageType, currentPageId, currentCategory, currentTag, currentPost]);

  // Handle Newsletter Submission
  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = newsletterEmail.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanedEmail || !emailPattern.test(cleanedEmail)) {
      setNewsletterStatus('error');
      setNewsletterMessage('Please enter a valid email address (e.g. name@example.com).');
      return;
    }

    setNewsletterStatus('loading');
    setNewsletterMessage('');
    try {
      await subscribeToNewsletter(cleanedEmail);
      setNewsletterStatus('success');
      setNewsletterMessage('Subscribed! Welcome to TonyGists weekly tech updates.');
      setNewsletterEmail('');
      setTimeout(() => {
        setNewsletterStatus('idle');
        setNewsletterMessage('');
      }, 6000);
    } catch (err: any) {
      setNewsletterStatus('error');
      setNewsletterMessage(err?.message || 'Subscription failed. Please try again.');
    }
  };

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    if (onNavigate) {
      onNavigate('blog', null, null);
      window.dispatchEvent(new CustomEvent('tonygists:search', { detail: { query: searchQuery.trim() } }));
    }
  };

  // Editorial articles only
  const editorialPosts = useMemo(() => {
    return posts.filter(
      (p) => !p.isComplianceDocument && p.category !== 'App Privacy Policies' && (p.status || 'published') === 'published'
    );
  }, [posts]);

  // Extract Categories with count
  const categoriesWithCount = useMemo(() => {
    const map = new Map<string, number>();
    editorialPosts.forEach(p => {
      const cat = p.category || 'Technology and Innovation';
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [editorialPosts]);

  // Extract Tags
  const allTags = useMemo(() => {
    const tagsSet = new Set<string>();
    editorialPosts.forEach(p => {
      (p.tags || []).forEach(t => {
        if (t && t.toLowerCase() !== 'imported' && t.toLowerCase() !== 'privacy policy') {
          tagsSet.add(t);
        }
      });
    });
    return Array.from(tagsSet).slice(0, 16);
  }, [editorialPosts]);

  // Sorted Featured/Recommended Editorial posts
  const popularPosts = useMemo(() => {
    return [...editorialPosts]
      .sort((a, b) => {
        const featDiff = (b.isFeatured || b.isPopular ? 1 : 0) - (a.isFeatured || a.isPopular ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        const timeA = parseToMs(a.publishedAt);
        const timeB = parseToMs(b.publishedAt);
        return timeB - timeA;
      })
      .slice(0, 10);
  }, [editorialPosts]);

  // Sorted Recent posts
  const recentPosts = useMemo(() => {
    return [...editorialPosts]
      .sort((a, b) => {
        const timeA = parseToMs(a.publishedAt);
        const timeB = parseToMs(b.publishedAt);
        return timeB - timeA;
      })
      .slice(0, 10);
  }, [editorialPosts]);

  // Related posts
  const relatedPosts = useMemo(() => {
    if (!currentPost) return recentPosts.slice(0, 4);
    return editorialPosts
      .filter(p => p.id !== currentPost.id && (p.category === currentPost.category || p.tags?.some(t => currentPost.tags?.includes(t))))
      .slice(0, 5);
  }, [editorialPosts, currentPost, recentPosts]);

  const isSticky = sticky === true && settings.stickySidebar === false ? false : false;

  const getWidgetMetaInfo = (widget: SidebarWidget) => {
    if (isCcnaWidget(widget)) {
      return {
        Icon: Award,
        iconBg: isDarkMode ? 'bg-sky-500/15 text-sky-400 border-sky-500/30' : 'bg-sky-50 text-sky-600 border-sky-200',
        subtitle: 'Verified Cisco Credential'
      };
    }
    switch (widget.type) {
      case 'popular_posts': {
        const count = Math.min(popularPosts.length, widget.content?.postCount || 5);
        return {
          Icon: TrendingUp,
          iconBg: isDarkMode ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-600 border-rose-200',
          subtitle: count > 0 ? `${count} featured articles` : 'Curated reads'
        };
      }
      case 'newsletter':
        return {
          Icon: Mail,
          iconBg: isDarkMode ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-600 border-emerald-200',
          subtitle: 'Weekly tech digest'
        };
      case 'categories':
        return {
          Icon: Folder,
          iconBg: isDarkMode ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-amber-50 text-amber-600 border-amber-200',
          subtitle: categoriesWithCount.length > 0 ? `${categoriesWithCount.length} topics` : 'Browse topics'
        };
      case 'social_media': {
        const socialCount = widget.content?.socialItems?.filter(i => i?.url?.trim()).length || 7;
        return {
          Icon: Share2,
          iconBg: isDarkMode ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-600 border-rose-200',
          subtitle: `${socialCount} official channels`
        };
      }
      case 'recent_posts': {
        const count = Math.min(recentPosts.length, widget.content?.postCount || 4);
        return {
          Icon: BookOpen,
          iconBg: isDarkMode ? 'bg-blue-500/15 text-blue-400 border-blue-500/30' : 'bg-blue-50 text-blue-600 border-blue-200',
          subtitle: count > 0 ? `${count} latest articles` : 'Latest updates'
        };
      }
      case 'tags':
        return {
          Icon: Tag,
          iconBg: isDarkMode ? 'bg-purple-500/15 text-purple-400 border-purple-500/30' : 'bg-purple-50 text-purple-600 border-purple-200',
          subtitle: `${allTags.length} tags`
        };
      case 'advertisement':
        return {
          Icon: Megaphone,
          iconBg: isDarkMode ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-amber-50 text-amber-600 border-amber-200',
          subtitle: 'Sponsored'
        };
      case 'youtube':
        return {
          Icon: Video,
          iconBg: isDarkMode ? 'bg-red-500/15 text-red-400 border-red-500/30' : 'bg-red-50 text-red-600 border-red-200',
          subtitle: 'Featured video'
        };
      case 'image':
        return {
          Icon: ImageIcon,
          iconBg: isDarkMode ? 'bg-blue-500/15 text-blue-400 border-blue-500/30' : 'bg-blue-50 text-blue-600 border-blue-200',
          subtitle: 'Visual highlight'
        };
      case 'search':
        return {
          Icon: Search,
          iconBg: isDarkMode ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200',
          subtitle: 'Search publications'
        };
      case 'html':
      default:
        return {
          Icon: Code,
          iconBg: isDarkMode ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-600 border-rose-200',
          subtitle: 'Interactive gadget'
        };
    }
  };

  return (
    <aside
      data-sticky={isSticky ? 'true' : 'false'}
      style={{ overflowAnchor: 'none' }}
      className={`tg-global-sidebar w-full flex flex-col space-y-3.5 text-left transition-colors ${className}`}
      aria-label="Sidebar Gadgets"
    >
      {activeWidgets.map((widget) => {
        const isExpanded = Boolean(expandedWidgets[widget.id]);
        const headerId = `sidebar-header-${widget.id}`;
        const panelId = `sidebar-panel-${widget.id}`;
        const meta = getWidgetMetaInfo(widget);
        const HeaderIcon = meta.Icon;
        const displayTitle = widget.title || (isCcnaWidget(widget) ? 'Cisco CCNA Certification' : 'Sidebar Section');
        const noHeaderCard = widget.type === 'html' && widget.content?.noCardWrapper && widget.content?.hideTitle;

        if (noHeaderCard) {
          return (
            <div key={widget.id} id={`sidebar-widget-${widget.id}`} className="tg-sidebar-gadget w-full">
              <HtmlGadgetRenderer widget={widget} />
            </div>
          );
        }

        return (
          <div
            key={widget.id}
            id={`sidebar-widget-${widget.id}`}
            className={`tg-sidebar-gadget rounded-2xl border transition-all duration-200 ${
              isDarkMode
                ? `bg-slate-950/60 border-slate-800/90 shadow-lg shadow-black/20 ${isExpanded ? 'border-slate-700' : 'hover:border-slate-700/90'}`
                : `bg-white border-slate-200/90 shadow-md shadow-slate-200/50 ${isExpanded ? 'border-slate-300' : 'hover:border-slate-300'}`
            }`}
          >
            {/* Interactive Accordion Header */}
            <button
              type="button"
              id={headerId}
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={() => toggleWidget(widget.id)}
              className={`group w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left rounded-2xl transition-colors cursor-pointer min-h-[54px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                isDarkMode
                  ? 'hover:bg-white/[0.03]'
                  : 'hover:bg-slate-50/90'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${meta.iconBg}`}>
                  <HeaderIcon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className={`font-display font-bold text-xs sm:text-[13px] tracking-tight leading-snug ${
                    isDarkMode ? 'text-white' : 'text-slate-900'
                  }`}>
                    {displayTitle}
                  </h3>
                  <p className={`text-[11px] font-medium truncate mt-0.5 ${
                    isDarkMode ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    {meta.subtitle}
                  </p>
                </div>
              </div>

              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isExpanded
                  ? isDarkMode ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-600'
                  : isDarkMode ? 'bg-slate-900 text-slate-400 group-hover:text-white' : 'bg-slate-100 text-slate-500 group-hover:text-slate-900'
              }`}>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isExpanded ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </span>
            </button>

            {/* Smooth CSS Grid Accordion Panel (never clips expanded content) */}
            <div
              id={panelId}
              role="region"
              aria-labelledby={headerId}
              aria-hidden={!isExpanded}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className={`min-h-0 ${isExpanded ? 'overflow-visible' : 'overflow-hidden invisible pointer-events-none'}`}>
                <div className={`px-4 pb-4 pt-3 border-t ${
                  isDarkMode ? 'border-slate-800/80' : 'border-slate-100'
                }`}>
                  {renderWidgetContent(widget, {
                    isDarkMode,
                    onNavigate,
                    posts: editorialPosts,
                    popularPosts,
                    recentPosts,
                    relatedPosts,
                    categoriesWithCount,
                    allTags,
                    newsletterEmail,
                    setNewsletterEmail,
                    newsletterStatus,
                    newsletterMessage,
                    handleNewsletterSubmit,
                    searchQuery,
                    setSearchQuery,
                    handleSearchSubmit
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Dynamic HTML Gadgets configured via HTML/JS Gadget Manager with placement="sidebar" */}
      <CustomHtmlRenderer placement="sidebar" className="w-full space-y-4" />
    </aside>
  );
};

// ==========================================
// SUB-RENDERER FOR ALL 16 WIDGET TYPES
// ==========================================

const HtmlGadgetRenderer: React.FC<{ widget: SidebarWidget }> = ({ widget }) => {
  const rawHtml = widget.content?.htmlCode || (widget.content as any)?.code || (widget.content as any)?.html || '';
  if (!rawHtml.trim()) return null;

  return (
    <SafeHtmlEmbedRenderer
      id={`sidebar-html-gadget-${widget.id}`}
      html={rawHtml}
      trustedAdminHtml={true}
      className="tg-custom-html-widget"
    />
  );
};

function renderWidgetContent(widget: SidebarWidget, ctx: any) {
  const { content, type } = widget;
  const { isDarkMode, onNavigate } = ctx;

  switch (type) {
    // 1. HTML / Custom Code (Supports Cisco CCNA Founder Badge & Details, AdSense, custom embeds)
    case 'html': {
      const isCcna = isCcnaWidget(widget);
      const badgeId = extractCredlyBadgeId(widget);
      const verifyUrl = badgeId
        ? `https://www.credly.com/badges/${badgeId}/public_url`
        : 'https://www.credly.com/badges/3220df8c-fede-46a1-ad0f-a729d342038e/public_url';

      return (
        <div className="space-y-3">
          <HtmlGadgetRenderer widget={widget} />
          {isCcna && (
            <div className={`pt-3 border-t space-y-2.5 text-left ${
              isDarkMode ? 'border-slate-800/80' : 'border-slate-200/80'
            }`}>
              <div className="space-y-1">
                <p className={`text-xs font-bold leading-snug ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                  Cisco Certified Network Associate (CCNA)
                </p>
                <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                  Credential Holder: <span className={`font-semibold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Tony Odijie</span> · Founder &amp; CEO, TonyGists Media &amp; Tech Hub
                </p>
                <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                  Verified networking, routing, switching, IP connectivity, and infrastructure security qualification issued by Cisco.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition-colors shadow-sm cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify on Credly</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {onNavigate && (
                  <a
                    href="/certifications"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onNavigate('certifications');
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      isDarkMode
                        ? 'border-slate-700 text-slate-300 hover:text-white hover:border-slate-600 bg-slate-900/60'
                        : 'border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 bg-slate-50'
                    }`}
                  >
                    <span>All Credentials</span>
                    <ArrowRight className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    // 2. Text Widget
    case 'text': {
      return (
        <div className={`space-y-2.5 text-xs leading-relaxed ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
          {content.textSubtitle && (
            <p className="font-bold text-xs uppercase font-mono tracking-wider text-rose-500">
              {content.textSubtitle}
            </p>
          )}
          <div className="whitespace-pre-line">
            {content.textBody || 'Welcome to Tonygists Media & Technology Hub.'}
          </div>
        </div>
      );
    }

    // 3. Image Widget
    case 'image': {
      const imgUrl = content.imageUrl;
      if (!imgUrl) return null;
      const fit = content.imageFit || 'cover';
      const imageEl = (
        <div className="space-y-2 group">
          <div className="relative overflow-hidden rounded-xl bg-slate-950/20 border border-slate-800/20 dark:border-white/10">
            <img
              src={imgUrl}
              alt={content.imageAlt || widget.title}
              className={`w-full max-h-64 rounded-xl transition-transform duration-300 group-hover:scale-102 ${
                fit === 'contain' ? 'object-contain bg-slate-950 p-2' : 'object-cover'
              }`}
              referrerPolicy="no-referrer"
            />
          </div>
          {content.imageCaption && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic text-center">
              {content.imageCaption}
            </p>
          )}
        </div>
      );

      if (content.imageLink) {
        return (
          <a
            href={content.imageLink}
            target={content.imageTargetNewTab ? '_blank' : '_self'}
            rel="noopener noreferrer"
            className="block cursor-pointer"
          >
            {imageEl}
          </a>
        );
      }
      return imageEl;
    }

    // 4. YouTube Video Widget
    case 'youtube': {
      let videoId = content.youtubeVideoId;
      if (!videoId && content.youtubeUrl) {
        const match = content.youtubeUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
        videoId = match ? match[1] : undefined;
      }
      if (!videoId) return null;

      return (
        <div className="space-y-2">
          <div className="relative aspect-video rounded-xl overflow-hidden shadow-md border border-slate-800/40 bg-black">
            <iframe
              src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
              title={widget.title || 'YouTube video'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        </div>
      );
    }

    // 5. Advertisement Widget
    case 'advertisement': {
      if (content.adCode) {
        return (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
              <span className="uppercase tracking-wider">{content.adBadgeText || 'Sponsored Ad'}</span>
            </div>
            <SafeHtmlEmbedRenderer html={content.adCode} id={`sidebar-ad-${widget.id}`} />
          </div>
        );
      }
      if (content.adImageUrl) {
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
              <span className="uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{content.adBadgeText || 'Sponsored'}</span>
            </div>
            <a
              href={content.adTargetUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl overflow-hidden border border-slate-800 hover:opacity-95 transition-opacity"
            >
              <img
                src={content.adImageUrl}
                alt={widget.title}
                className="w-full h-auto object-cover rounded-xl"
                referrerPolicy="no-referrer"
              />
            </a>
          </div>
        );
      }
      return null;
    }

    // 6. Recent Publications Widget
    case 'recent_posts': {
      const postsList = ctx.recentPosts.slice(0, content.postCount || 4);
      if (postsList.length === 0) {
        return (
          <p className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            No recent publications available yet.
          </p>
        );
      }
      return (
        <div className="space-y-3">
          {postsList.map((post: BlogPost) => {
            const postUrl = `/blog/${post.slug || post.id}`;
            const shouldOpenNewTab = content.openInNewTab ?? false;

            const handleNavigate = (e: React.MouseEvent) => {
              if (shouldOpenNewTab) {
                e.preventDefault();
                window.open(postUrl, '_blank', 'noopener,noreferrer');
              } else if (onNavigate && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                onNavigate('blog', null, post.slug || post.id);
              }
            };

            return (
              <div
                key={post.id}
                className={`group relative flex items-start justify-between gap-2.5 p-2.5 rounded-xl border transition-all ${
                  isDarkMode
                    ? 'border-slate-800/70 bg-slate-900/40 hover:border-rose-500/40 hover:bg-slate-900/80'
                    : 'border-slate-200/80 bg-slate-50/60 hover:border-rose-300 hover:bg-white'
                }`}
              >
                <a
                  href={postUrl}
                  onClick={handleNavigate}
                  target={shouldOpenNewTab ? '_blank' : undefined}
                  rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
                  className="flex items-start space-x-3 flex-1 min-w-0 cursor-pointer"
                >
                  {content.showPostThumbnail !== false && (
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-800/60">
                      <img
                        src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className={`text-xs font-bold group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug ${
                      isDarkMode ? 'text-slate-100' : 'text-slate-900'
                    }`}>
                      {post.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                      {content.showPostDate !== false && (
                        <span>{formatPublishedDate(post.publishedAt)}</span>
                      )}
                      {post.category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-500 font-medium truncate">{post.category}</span>
                        </>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 group-hover:underline pt-0.5">
                      <span>Read Article</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </a>

                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open article in new tab"
                  aria-label={`Open "${post.title}" in new tab`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            );
          })}

          {onNavigate && (
            <div className="pt-1">
              <a
                href="/blog"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('blog', null, null);
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <span>View All Publications</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      );
    }

    // 7. Featured Editorial Reads Widget (Popular Posts)
    case 'popular_posts': {
      const postsList = ctx.popularPosts.slice(0, content.postCount || 5);
      if (postsList.length === 0) {
        return (
          <p className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            No featured editorial articles available yet.
          </p>
        );
      }
      return (
        <div className="space-y-3">
          {postsList.map((post: BlogPost, index: number) => {
            const postUrl = `/blog/${post.slug || post.id}`;
            const shouldOpenNewTab = content.openInNewTab ?? false;
            const excerpt = getShortExcerpt(post.summary, post.content, 88);

            const handleNavigate = (e: React.MouseEvent) => {
              if (shouldOpenNewTab) {
                e.preventDefault();
                window.open(postUrl, '_blank', 'noopener,noreferrer');
              } else if (onNavigate && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                onNavigate('blog', null, post.slug || post.id);
              }
            };

            return (
              <article
                key={post.id}
                className={`group relative rounded-xl border p-3 transition-all ${
                  isDarkMode
                    ? 'border-slate-800/80 bg-slate-900/40 hover:border-rose-500/40 hover:bg-slate-900/80'
                    : 'border-slate-200/80 bg-slate-50/70 hover:border-rose-300 hover:bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  {content.showPostThumbnail !== false && (
                    <a
                      href={postUrl}
                      onClick={handleNavigate}
                      target={shouldOpenNewTab ? '_blank' : undefined}
                      rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
                      className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-800/60 cursor-pointer"
                    >
                      <img
                        src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                      <span className="absolute top-1 left-1 w-5 h-5 rounded bg-slate-950/85 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {index + 1}
                      </span>
                    </a>
                  )}

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <a
                        href={postUrl}
                        onClick={handleNavigate}
                        target={shouldOpenNewTab ? '_blank' : undefined}
                        rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
                        className={`text-xs font-bold group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug cursor-pointer ${
                          isDarkMode ? 'text-slate-100' : 'text-slate-900'
                        }`}
                      >
                        {post.title}
                      </a>
                      <a
                        href={postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Open featured article in new tab"
                        aria-label={`Open "${post.title}" in new tab`}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    {excerpt && (
                      <p className={`text-[11px] line-clamp-2 leading-relaxed ${
                        isDarkMode ? 'text-slate-400' : 'text-slate-600'
                      }`}>
                        {excerpt}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                        <span className="shrink-0">{formatPublishedDate(post.publishedAt)}</span>
                        {post.category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{post.category}</span>
                          </>
                        )}
                      </div>
                      <a
                        href={postUrl}
                        onClick={handleNavigate}
                        target={shouldOpenNewTab ? '_blank' : undefined}
                        rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-400 shrink-0 cursor-pointer"
                      >
                        <span>Read More</span>
                        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {onNavigate && (
            <div className="pt-1">
              <a
                href="/blog"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('blog', null, null);
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <span>Explore All Editorial Articles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      );
    }

    // 8. Featured Post Widget
    case 'featured_post': {
      const featured = ctx.posts.find((p: BlogPost) => p.id === content.featuredPostId) || ctx.posts[0];
      if (!featured) return null;
      return (
        <div
          onClick={() => onNavigate?.('blog', null, featured.slug || featured.id)}
          className="space-y-3 cursor-pointer group"
        >
          <div className="relative h-40 rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
            <img
              src={getUniquePostImage(featured.title, featured.category, featured.imageUrl, featured.content)}
              alt={featured.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-2 left-2 bg-rose-600 text-white font-mono text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
              {content.featuredPostCustomBadge || 'Featured'}
            </div>
          </div>
          <div className="space-y-1 text-left">
            <h4 className={`font-bold text-sm group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug ${
              isDarkMode ? 'text-white' : 'text-slate-900'
            }`}>
              {featured.title}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {featured.summary || featured.title}
            </p>
            <div className="pt-2 flex items-center text-xs font-bold text-rose-500 space-x-1 group-hover:translate-x-1 transition-transform">
              <span>Read Story</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      );
    }

    // 9. Follow TonyGists Social Media Widget
    case 'social_media': {
      const getPlatformMeta = (platformKey: string) => {
        const p = platformKey.toLowerCase();
        if (p.includes('youtube')) {
          return {
            icon: Youtube,
            style: isDarkMode
              ? 'text-red-400 border-red-500/25 bg-red-500/5 hover:bg-red-500/15 hover:border-red-500/50'
              : 'text-red-600 border-red-200 bg-red-50/70 hover:bg-red-100/70 hover:border-red-300'
          };
        }
        if (p.includes('twitter') || p === 'x') {
          return {
            icon: Twitter,
            style: isDarkMode
              ? 'text-sky-400 border-sky-500/25 bg-sky-500/5 hover:bg-sky-500/15 hover:border-sky-500/50'
              : 'text-sky-600 border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 hover:border-sky-300'
          };
        }
        if (p.includes('facebook')) {
          return {
            icon: Facebook,
            style: isDarkMode
              ? 'text-blue-400 border-blue-500/25 bg-blue-500/5 hover:bg-blue-500/15 hover:border-blue-500/50'
              : 'text-blue-600 border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 hover:border-blue-300'
          };
        }
        if (p.includes('linkedin')) {
          return {
            icon: Linkedin,
            style: isDarkMode
              ? 'text-blue-300 border-blue-400/25 bg-blue-500/5 hover:bg-blue-500/15 hover:border-blue-400/50'
              : 'text-blue-700 border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 hover:border-blue-300'
          };
        }
        if (p.includes('instagram')) {
          return {
            icon: Instagram,
            style: isDarkMode
              ? 'text-pink-400 border-pink-500/25 bg-pink-500/5 hover:bg-pink-500/15 hover:border-pink-500/50'
              : 'text-pink-600 border-pink-200 bg-pink-50/70 hover:bg-pink-100/70 hover:border-pink-300'
          };
        }
        if (p.includes('whatsapp')) {
          return {
            icon: MessageCircle,
            style: isDarkMode
              ? 'text-emerald-400 border-emerald-500/25 bg-emerald-500/5 hover:bg-emerald-500/15 hover:border-emerald-500/50'
              : 'text-emerald-700 border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 hover:border-emerald-300'
          };
        }
        if (p.includes('github')) {
          return {
            icon: Github,
            style: isDarkMode
              ? 'text-slate-200 border-slate-600/60 bg-slate-800/40 hover:bg-slate-800 hover:border-slate-500'
              : 'text-slate-800 border-slate-300 bg-slate-100/80 hover:bg-slate-200/80 hover:border-slate-400'
          };
        }
        if (p.includes('telegram')) {
          return {
            icon: Send,
            style: isDarkMode
              ? 'text-sky-400 border-sky-500/25 bg-sky-500/5 hover:bg-sky-500/15'
              : 'text-sky-600 border-sky-200 bg-sky-50/70 hover:bg-sky-100/70'
          };
        }
        if (p.includes('tiktok')) {
          return {
            icon: Play,
            style: isDarkMode
              ? 'text-fuchsia-400 border-fuchsia-500/25 bg-fuchsia-500/5 hover:bg-fuchsia-500/15'
              : 'text-fuchsia-600 border-fuchsia-200 bg-fuchsia-50/70 hover:bg-fuchsia-100/70'
          };
        }
        return {
          icon: Globe,
          style: isDarkMode
            ? 'text-slate-300 border-slate-700 bg-slate-900/50 hover:bg-slate-800'
            : 'text-slate-700 border-slate-200 bg-slate-50 hover:bg-slate-100'
        };
      };

      const formatSocialUrl = (platform: string, rawUrl: string): string => {
        if (!rawUrl) return '';
        const trimmed = rawUrl.trim();
        if (platform.toLowerCase().includes('whatsapp')) {
          if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            return trimmed.replace('2348030000000', '2347058016223');
          }
          const cleanNumber = trimmed.replace(/[^0-9]/g, '');
          return `https://wa.me/${cleanNumber || '2347058016223'}`;
        }
        if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('mailto:') && !trimmed.startsWith('tel:')) {
          return `https://${trimmed}`;
        }
        return trimmed;
      };

      let activeItems: Array<{ id: string; platform: string; label: string; url: string }> = [];

      if (content.socialItems && Array.isArray(content.socialItems)) {
        activeItems = content.socialItems.filter(item => item && item.url && item.url.trim() !== '');
      } else {
        const links = content.socialLinks || {};
        const defaultList = [
          { platform: 'youtube', label: 'YouTube', url: links.youtube || 'https://youtube.com/@tonygiststv' },
          { platform: 'twitter', label: 'Twitter / X', url: links.twitter || 'https://twitter.com/tonygists1' },
          { platform: 'facebook', label: 'Facebook', url: links.facebook || 'https://facebook.com/tonygists' },
          { platform: 'linkedin', label: 'LinkedIn', url: links.linkedin || 'https://linkedin.com/in/tonygists' },
          { platform: 'instagram', label: 'Instagram', url: links.instagram || 'https://instagram.com/tonygists' },
          { platform: 'whatsapp', label: 'WhatsApp', url: (links.whatsapp && !links.whatsapp.includes('2348030000000')) ? links.whatsapp : 'https://wa.me/2347058016223' },
          { platform: 'github', label: 'GitHub', url: links.github || 'https://github.com/tonygists' }
        ];
        activeItems = defaultList
          .filter(item => item.url && item.url.trim() !== '')
          .map((item, idx) => ({ id: `legacy-${idx}`, ...item }));
      }

      return (
        <div className="space-y-2.5">
          <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
            Connect with TonyGists across our official channels for tutorials, software updates, and tech news.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeItems.map(item => {
              const meta = getPlatformMeta(item.platform);
              const Icon = meta.icon;
              const finalUrl = formatSocialUrl(item.platform, item.url);
              return (
                <a
                  key={item.id}
                  href={finalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all text-xs font-semibold cursor-pointer min-h-[42px] ${meta.style}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 shrink-0 transition-opacity" />
                </a>
              );
            })}
          </div>
        </div>
      );
    }

    // 10. Editorial Newsletter Widget
    case 'newsletter': {
      return (
        <div className="space-y-3">
          {content.newsletterHeading && (
            <p className={`text-xs font-bold leading-snug ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              {content.newsletterHeading}
            </p>
          )}
          <p className={`text-xs leading-relaxed ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
            {content.newsletterSubtext || 'Subscribe to receive practical technology guides, AI briefings, software tutorials, and TonyGists updates straight to your inbox.'}
          </p>
          <form onSubmit={ctx.handleNewsletterSubmit} noValidate className="space-y-2.5">
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-label="Email address for TonyGists editorial newsletter"
              placeholder="Enter your email address"
              value={ctx.newsletterEmail}
              onChange={(e) => ctx.setNewsletterEmail(e.target.value)}
              className={`w-full px-3.5 py-2.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500 transition-colors ${
                isDarkMode
                  ? 'bg-slate-900/90 border-slate-700 text-white placeholder-slate-400'
                  : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500'
              }`}
              required
            />
            <button
              type="submit"
              disabled={ctx.newsletterStatus === 'loading'}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all shadow-md flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 min-h-[40px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{ctx.newsletterStatus === 'loading' ? 'Subscribing...' : (content.newsletterButtonText || 'Subscribe Free')}</span>
            </button>
          </form>
          {ctx.newsletterStatus === 'success' && (
            <div role="status" className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 text-[11px] font-medium flex items-start space-x-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ctx.newsletterMessage}</span>
            </div>
          )}
          {ctx.newsletterStatus === 'error' && (
            <div role="alert" className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-[11px] font-medium flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ctx.newsletterMessage}</span>
            </div>
          )}
        </div>
      );
    }

    // 11. Search Widget
    case 'search': {
      return (
        <form onSubmit={ctx.handleSearchSubmit} className="relative">
          <input
            type="text"
            placeholder={content.searchPlaceholder || 'Search Tonygists articles...'}
            value={ctx.searchQuery}
            onChange={(e) => ctx.setSearchQuery(e.target.value)}
            className={`w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border focus:outline-none focus:border-rose-500 transition-colors ${
              isDarkMode
                ? 'bg-slate-900/80 border-slate-700 text-white placeholder-slate-500'
                : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500'
            }`}
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
        </form>
      );
    }

    // 12. Explore Categories Widget
    case 'categories': {
      const categories = ctx.categoriesWithCount;
      if (!categories || categories.length === 0) {
        return (
          <p className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            No categories available yet.
          </p>
        );
      }
      return (
        <div className="space-y-1.5">
          {categories.map((cat: { name: string; count: number }) => {
            const CatIcon = getCategoryIcon(cat.name);
            const catUrl = `/blog/category/${getCategorySlug(cat.name)}`;
            return (
              <a
                key={cat.name}
                href={catUrl}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    try {
                      sessionStorage.setItem('tonygists_pending_category', cat.name);
                    } catch {}
                    onNavigate?.('blog', null, null);
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('tonygists:category', { detail: { category: cat.name } }));
                    }, 40);
                  }
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-all cursor-pointer text-xs group text-left min-h-[42px] ${
                  isDarkMode
                    ? 'border-slate-800/70 bg-slate-900/35 hover:border-rose-500/40 hover:bg-slate-900/80'
                    : 'border-slate-200/70 bg-slate-50/70 hover:border-rose-300 hover:bg-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 flex-1">
                  <CatIcon className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className={`font-semibold group-hover:text-rose-500 transition-colors truncate ${
                    isDarkMode ? 'text-slate-200' : 'text-slate-800'
                  }`}>
                    {cat.name}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {content.showItemCount !== false && (
                    <span className={`text-[11px] font-mono tabular-nums ${
                      isDarkMode ? 'text-slate-400 group-hover:text-rose-400' : 'text-slate-500 group-hover:text-rose-600'
                    }`}>
                      {cat.count}
                    </span>
                  )}
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 group-hover:translate-x-0.5 transition-all" />
                </span>
              </a>
            );
          })}
        </div>
      );
    }

    // 13. Tags Widget
    case 'tags': {
      const tags = ctx.allTags.slice(0, content.maxItems || 15);
      return (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag: string) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                onNavigate?.('blog', null, null);
                window.dispatchEvent(new CustomEvent('tonygists:search', { detail: { query: tag } }));
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border transition-all cursor-pointer ${
                isDarkMode
                  ? 'bg-slate-900 text-slate-300 border-slate-800 hover:border-rose-500 hover:text-rose-400'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-400 hover:text-rose-600'
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      );
    }

    // 14. Custom Banner Widget
    case 'custom_banner': {
      const themeColors: Record<string, string> = {
        rose: 'from-rose-600 to-rose-800 border-rose-500/30',
        blue: 'from-blue-600 to-blue-800 border-blue-500/30',
        purple: 'from-purple-600 to-purple-800 border-purple-500/30',
        emerald: 'from-emerald-600 to-emerald-800 border-emerald-500/30',
        amber: 'from-amber-600 to-amber-800 border-amber-500/30',
        slate: 'from-slate-800 to-slate-950 border-slate-700'
      };
      const theme = themeColors[content.bannerColorTheme || 'rose'] || themeColors.rose;

      return (
        <div className={`p-4 rounded-xl bg-gradient-to-br ${theme} text-white space-y-2.5 shadow-lg border`}>
          <h4 className="font-display font-bold text-sm leading-snug">
            {content.bannerTitle || widget.title}
          </h4>
          {content.bannerSubtitle && (
            <p className="text-xs text-white/80 leading-relaxed">
              {content.bannerSubtitle}
            </p>
          )}
          {content.bannerButtonText && (
            <a
              href={content.bannerButtonLink || '#'}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-white/90 font-bold text-xs transition-all cursor-pointer shadow"
            >
              <span>{content.bannerButtonText}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      );
    }

    // 15. Custom Link Widget
    case 'custom_link': {
      const links = content.customLinks || [];
      return (
        <div className="space-y-2">
          {links.map((link) => (
            <a
              key={link.id || link.url}
              href={link.url}
              target={link.newTab ? '_blank' : '_self'}
              rel="noopener noreferrer"
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-800/40 hover:border-rose-500/40 hover:bg-slate-500/10 transition-all text-xs group"
            >
              <div className="space-y-0.5">
                <span className={`font-bold group-hover:text-rose-500 transition-colors ${
                  isDarkMode ? 'text-white' : 'text-slate-900'
                }`}>
                  {link.title}
                </span>
                {link.description && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {link.description}
                  </p>
                )}
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-rose-500 shrink-0" />
            </a>
          ))}
        </div>
      );
    }

    // 16. Related Posts Widget
    case 'related_posts': {
      const postsList = ctx.relatedPosts.slice(0, content.postCount || 4);
      return (
        <div className="space-y-3">
          {postsList.map((post: BlogPost) => {
            const postUrl = `/blog/${post.slug || post.id}`;
            const shouldOpenNewTab = content.openInNewTab ?? false;

            const handleNavigate = (e: React.MouseEvent) => {
              if (shouldOpenNewTab) {
                e.preventDefault();
                window.open(postUrl, '_blank', 'noopener,noreferrer');
              } else if (onNavigate && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                onNavigate('blog', null, post.slug || post.id);
              }
            };

            return (
              <div
                key={post.id}
                className="group relative flex items-center justify-between p-2 rounded-xl hover:bg-slate-500/10 transition-colors"
              >
                <a
                  href={postUrl}
                  onClick={handleNavigate}
                  target={shouldOpenNewTab ? '_blank' : undefined}
                  rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
                  className="flex items-center space-x-3 flex-1 min-w-0 cursor-pointer"
                >
                  {content.showPostThumbnail !== false && (
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-800">
                      <img
                        src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-bold group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug ${
                      isDarkMode ? 'text-slate-100' : 'text-slate-900'
                    }`}>
                      {post.title}
                    </p>
                    <span className="text-[10px] text-rose-500 font-mono font-semibold">
                      {post.category}
                    </span>
                  </div>
                </a>

                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open related story in new tab"
                  aria-label={`Open "${post.title}" in new tab`}
                  className="ml-2 p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition-all shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            );
          })}
        </div>
      );
    }

    default:
      return null;
  }
}
