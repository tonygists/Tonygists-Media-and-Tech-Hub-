import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Award, TrendingUp, Sparkles, Folder, Tag, Mail, Share2, 
  ExternalLink, Search, Check, Play, ArrowRight, Calendar,
  Globe, Youtube, Twitter, Facebook, Linkedin, Instagram, MessageCircle,
  Github, Send, ChevronRight, ShieldCheck, HelpCircle, Link as LinkIcon,
  X, CheckCircle, Info, Code, Megaphone, Video, Image as ImageIcon
} from 'lucide-react';
import { 
  SidebarWidget, 
  SidebarSettings, 
  BlogPost, 
  SidebarWidgetType 
} from '../../types';
import { 
  subscribeToSidebarWidgets, 
  fetchSidebarSettings, 
  fetchSiteSettings,
  DEFAULT_SIDEBAR_WIDGETS, 
  DEFAULT_SIDEBAR_SETTINGS,
  subscribeToBlogPosts,
  subscribeToNewsletter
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

  // 1. Subscribe to widgets and settings
  useEffect(() => {
    if (customWidgets) {
      setWidgets(customWidgets);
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
        // Exclude pages check
        if (w.excludePages && w.excludePages.length > 0) {
          if (w.excludePages.includes(currentPageId) || w.excludePages.includes(pageType)) {
            return false;
          }
        }

        // Display Rule Check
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
  }, [widgets, pageType, currentPageId, currentCategory, currentTag, currentPost]);

  // Handle Newsletter Submission
  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail || !newsletterEmail.includes('@')) {
      setNewsletterStatus('error');
      setNewsletterMessage('Please provide a valid email address');
      return;
    }

    setNewsletterStatus('loading');
    try {
      await subscribeToNewsletter(newsletterEmail);
      setNewsletterStatus('success');
      setNewsletterMessage('Successfully subscribed to Tonygists updates!');
      setNewsletterEmail('');
      setTimeout(() => {
        setNewsletterStatus('idle');
        setNewsletterMessage('');
      }, 5000);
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
      // Dispatches custom event so BlogView can catch query
      window.dispatchEvent(new CustomEvent('tonygists:search', { detail: { query: searchQuery.trim() } }));
    }
  };

  // Only surface editorial articles in sidebar widgets (exclude isolated Play Store compliance docs)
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

  // Sorted Featured/Recommended Editorial posts (no fake view counts)
  const popularPosts = useMemo(() => {
    return [...editorialPosts]
      .sort((a, b) => {
        const featDiff = (b.isFeatured || b.isPopular ? 1 : 0) - (a.isFeatured || a.isPopular ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        const timeA = a.publishedAt?.seconds ? a.publishedAt.seconds * 1000 : new Date(a.publishedAt || 0).getTime();
        const timeB = b.publishedAt?.seconds ? b.publishedAt.seconds * 1000 : new Date(b.publishedAt || 0).getTime();
        return timeB - timeA;
      })
      .slice(0, 10);
  }, [editorialPosts]);

  // Sorted Recent posts
  const recentPosts = useMemo(() => {
    return [...editorialPosts]
      .sort((a, b) => {
        const timeA = a.publishedAt?.seconds ? a.publishedAt.seconds * 1000 : new Date(a.publishedAt || 0).getTime();
        const timeB = b.publishedAt?.seconds ? b.publishedAt.seconds * 1000 : new Date(b.publishedAt || 0).getTime();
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

  const isSticky = sticky !== undefined ? sticky : settings.stickySidebar;

  return (
    <aside 
      className={`tg-global-sidebar w-full flex flex-col space-y-6 text-left transition-all ${
        isSticky ? 'lg:sticky lg:top-24 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto scrollbar-thin' : ''
      } ${className}`}
      aria-label="Sidebar Gadgets"
    >
      {activeWidgets.map((widget) => {
        return (
          <div 
            key={widget.id}
            id={`sidebar-widget-${widget.id}`}
            className={`tg-sidebar-gadget rounded-2xl transition-all duration-200 overflow-hidden ${
              widget.type === 'html' && widget.content?.noCardWrapper
                ? '' // HTML widget controls its own inner frame
                : isDarkMode
                  ? 'bg-slate-950/40 border border-slate-800/80 p-5 shadow-lg shadow-black/20 hover:border-slate-700/80'
                  : 'bg-white border border-slate-200/90 p-5 shadow-md shadow-slate-200/50 hover:border-slate-300'
            }`}
          >
            {/* Widget Title Header */}
            {widget.title && (widget.type !== 'html' || !widget.content?.hideTitle) && (
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800/20 dark:border-white/10">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                  <h3 className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white">
                    {widget.title}
                  </h3>
                </div>
                {widget.type === 'html' && <Code className="w-4 h-4 text-rose-500" />}
                {widget.type === 'popular_posts' && (
                  <div className="flex items-center space-x-1.5">
                    <a
                      href="/blog"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open all popular stories in new tab"
                      aria-label="Open all popular stories in new tab"
                      className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-500/10 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <TrendingUp className="w-4 h-4 text-rose-500" />
                  </div>
                )}
                {widget.type === 'recent_posts' && (
                  <div className="flex items-center space-x-1.5">
                    <a
                      href="/blog"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open all publications in new tab"
                      aria-label="Open all publications in new tab"
                      className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-500/10 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <Calendar className="w-4 h-4 text-blue-500" />
                  </div>
                )}
                {widget.type === 'categories' && <Folder className="w-4 h-4 text-amber-500" />}
                {widget.type === 'tags' && <Tag className="w-4 h-4 text-purple-500" />}
                {widget.type === 'newsletter' && <Mail className="w-4 h-4 text-emerald-500" />}
                {widget.type === 'social_media' && <Share2 className="w-4 h-4 text-rose-500" />}
                {widget.type === 'advertisement' && <Megaphone className="w-4 h-4 text-amber-500" />}
                {widget.type === 'youtube' && <Video className="w-4 h-4 text-rose-500" />}
                {widget.type === 'image' && <ImageIcon className="w-4 h-4 text-blue-500" />}
                {widget.type === 'search' && <Search className="w-4 h-4 text-slate-400" />}
              </div>
            )}

            {/* Render Specific Widget Body */}
            {renderWidgetContent(
              widget, 
              {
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
              }
            )}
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
    // 1. HTML / Custom Code (Most critical - supports CCNA founder card, AdSense, custom embeds)
    case 'html': {
      return <HtmlGadgetRenderer widget={widget} />;
    }

    // 2. Text Widget
    case 'text': {
      return (
        <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {content.textSubtitle && (
            <p className="font-bold text-slate-900 dark:text-white text-xs uppercase font-mono tracking-wider text-rose-500">
              {content.textSubtitle}
            </p>
          )}
          <div className="whitespace-pre-line">
            {content.textBody || 'Welcome to Tonygists Media & Technology Hub.'}
          </div>
        </div>
      );
    }

    // 3. Image Widget (Supports responsive image without distortion, CCNA certificate, etc.)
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
              title={widget.title || "YouTube video"}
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

    // 6. Recent Posts Widget
    case 'recent_posts': {
      const postsList = ctx.recentPosts.slice(0, content.postCount || 4);
      return (
        <div className="space-y-3">
          {postsList.map((post: BlogPost) => {
            const postUrl = `/blog/${post.slug || post.id}`;
            const shouldOpenNewTab = content.openInNewTab ?? false;

            const handleNavigate = (e: React.MouseEvent) => {
              if (shouldOpenNewTab) {
                e.preventDefault();
                window.open(postUrl, '_blank', 'noopener,noreferrer');
              } else if (onNavigate) {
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
                  target={shouldOpenNewTab ? "_blank" : undefined}
                  rel={shouldOpenNewTab ? "noopener noreferrer" : undefined}
                  className="flex items-center space-x-3 flex-1 min-w-0 cursor-pointer"
                >
                  {content.showPostThumbnail !== false && (
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-800">
                      <img 
                        src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)} 
                        alt={post.title} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug">
                      {post.title}
                    </p>
                    <div className="flex items-center space-x-2 text-[10px] text-slate-500 font-mono">
                      {content.showPostDate !== false && (
                        <span>
                          {post.publishedAt?.seconds 
                            ? new Date(post.publishedAt.seconds * 1000).toLocaleDateString() 
                            : 'Recently'}
                        </span>
                      )}
                      {post.category && (
                        <>
                          <span>•</span>
                          <span className="text-rose-500 font-semibold">{post.category}</span>
                        </>
                      )}
                    </div>
                  </div>
                </a>

                {/* Option to Open in New Tab Button */}
                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open article in new tab"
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

    // 7. Popular Posts Widget
    case 'popular_posts': {
      const postsList = ctx.popularPosts.slice(0, content.postCount || 5);
      return (
        <div className="space-y-3">
          {postsList.map((post: BlogPost, index: number) => {
            const postUrl = `/blog/${post.slug || post.id}`;
            const shouldOpenNewTab = content.openInNewTab ?? false;

            const handleNavigate = (e: React.MouseEvent) => {
              if (shouldOpenNewTab) {
                e.preventDefault();
                window.open(postUrl, '_blank', 'noopener,noreferrer');
              } else if (onNavigate) {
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
                  target={shouldOpenNewTab ? "_blank" : undefined}
                  rel={shouldOpenNewTab ? "noopener noreferrer" : undefined}
                  className="flex items-center space-x-3 flex-1 min-w-0 cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-rose-500/10 border border-rose-500/30 text-rose-500 font-mono font-black text-xs flex items-center justify-center shrink-0">
                    {index + 1}
                  </div>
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
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug">
                      {post.title}
                    </p>
                    <div className="flex items-center space-x-2 text-[10px] text-slate-500 font-mono">
                      <span>
                        {post.publishedAt?.seconds
                          ? new Date(post.publishedAt.seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                          : post.publishedAt
                            ? new Date(post.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                            : 'Editorial'}
                      </span>
                      {post.category && (
                        <>
                          <span>•</span>
                          <span className="truncate">{post.category}</span>
                        </>
                      )}
                    </div>
                  </div>
                </a>

                {/* Option to Open in New Tab Button */}
                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open popular story in new tab"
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
            <h4 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug">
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

    // 9. Social Media Widget
    case 'social_media': {
      const getPlatformMeta = (platformKey: string) => {
        const p = platformKey.toLowerCase();
        if (p.includes('youtube')) return { icon: Youtube, color: 'text-red-500 hover:bg-red-500/10 border-red-500/20' };
        if (p.includes('twitter') || p === 'x') return { icon: Twitter, color: 'text-sky-400 hover:bg-sky-500/10 border-sky-500/20' };
        if (p.includes('facebook')) return { icon: Facebook, color: 'text-blue-500 hover:bg-blue-500/10 border-blue-500/20' };
        if (p.includes('linkedin')) return { icon: Linkedin, color: 'text-blue-400 hover:bg-blue-500/10 border-blue-500/20' };
        if (p.includes('instagram')) return { icon: Instagram, color: 'text-pink-500 hover:bg-pink-500/10 border-pink-500/20' };
        if (p.includes('whatsapp')) return { icon: MessageCircle, color: 'text-emerald-500 hover:bg-emerald-500/10 border-emerald-500/20' };
        if (p.includes('github')) return { icon: Github, color: 'text-slate-300 hover:bg-slate-500/10 border-slate-500/20' };
        if (p.includes('telegram')) return { icon: Send, color: 'text-sky-500 hover:bg-sky-500/10 border-sky-500/20' };
        if (p.includes('tiktok')) return { icon: Play, color: 'text-fuchsia-400 hover:bg-fuchsia-500/10 border-fuchsia-500/20' };
        return { icon: Globe, color: 'text-slate-300 hover:bg-slate-500/10 border-slate-500/20' };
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

      // Determine items from socialItems array or legacy socialLinks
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
        <div className="grid grid-cols-2 gap-2">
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
                className={`flex items-center space-x-2 p-2 rounded-xl border transition-all text-xs font-medium cursor-pointer ${meta.color}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </a>
            );
          })}
        </div>
      );
    }

    // 10. Newsletter Widget
    case 'newsletter': {
      return (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {content.newsletterSubtext || 'Get the latest tech stories, AI breakthroughs, and tutorials directly in your inbox.'}
          </p>
          <form onSubmit={ctx.handleNewsletterSubmit} className="space-y-2">
            <input 
              type="email"
              placeholder="Enter your email"
              value={ctx.newsletterEmail}
              onChange={(e) => ctx.setNewsletterEmail(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900/80 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
              required
            />
            <button 
              type="submit"
              disabled={ctx.newsletterStatus === 'loading'}
              className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all shadow-md flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{ctx.newsletterStatus === 'loading' ? 'Subscribing...' : (content.newsletterButtonText || 'Subscribe')}</span>
            </button>
          </form>
          {ctx.newsletterStatus === 'success' && (
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] flex items-center space-x-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{ctx.newsletterMessage}</span>
            </div>
          )}
          {ctx.newsletterStatus === 'error' && (
            <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-[11px]">
              {ctx.newsletterMessage}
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
            placeholder={content.searchPlaceholder || "Search Tonygists articles..."}
            value={ctx.searchQuery}
            onChange={(e) => ctx.setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-900/80 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        </form>
      );
    }

    // 12. Categories Widget
    case 'categories': {
      const categories = ctx.categoriesWithCount.slice(0, content.maxItems || 8);
      return (
        <div className="space-y-1.5">
          {categories.map((cat: { name: string, count: number }) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => {
                onNavigate?.('blog', null, null);
                window.dispatchEvent(new CustomEvent('tonygists:category', { detail: { category: cat.name } }));
              }}
              className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-500/10 transition-colors cursor-pointer text-xs group text-left"
            >
              <span className="text-slate-700 dark:text-slate-300 group-hover:text-rose-500 font-medium transition-colors truncate pr-2">
                {cat.name}
              </span>
              {content.showItemCount !== false && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-400 group-hover:bg-rose-500/20 group-hover:text-rose-400 shrink-0">
                  {cat.count}
                </span>
              )}
            </button>
          ))}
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
              className="px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:border-rose-500 hover:text-rose-400 transition-all cursor-pointer"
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
                <span className="font-bold text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors">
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
              } else if (onNavigate) {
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
                  target={shouldOpenNewTab ? "_blank" : undefined}
                  rel={shouldOpenNewTab ? "noopener noreferrer" : undefined}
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
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-rose-500 transition-colors line-clamp-2 leading-snug">
                      {post.title}
                    </p>
                    <span className="text-[10px] text-rose-500 font-mono font-semibold">
                      {post.category}
                    </span>
                  </div>
                </a>

                {/* Option to Open in New Tab Button */}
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
