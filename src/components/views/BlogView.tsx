import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, Calendar, User, ArrowLeft, MessageSquare, 
  Share2, Send, LogIn, Sparkles, Facebook, Bookmark,
  Link, Check, Instagram, Twitter, SlidersHorizontal, RotateCcw, ChevronDown,
  Rss, FolderTree, Volume2, ArrowRight, Clock, BookOpen, ChevronRight,
  AlertCircle, ExternalLink, CheckCircle, Award, Linkedin, Reply, ShieldCheck, Mail
} from 'lucide-react';
import { BlogPost, Comment, AdPlacement, SiteSettings, SidebarSettings, EditorialPersona } from '../../types';
import { 
  fetchBlogPosts, fetchSingleBlogPost, fetchComments, fetchPostPublicComments, createComment, addCommentReply, incrementPostViews,
  subscribeToBlogPosts, subscribeToComments, subscribeToAds, getPostComments, getPostCommentsCount, parseToMs,
  formatCommentCount, formatExactCommentCount, isPostDeleted, isEditorialComment, isCommentPublished, ensurePostEditorialStarters,
  fetchSidebarSettings, DEFAULT_SIDEBAR_SETTINGS, DEFAULT_EDITORIAL_PERSONAS, fetchEditorialPersonas, resolvePersonaForComment,
  commentBelongsToPost, mergeCommentReplies
} from '../../lib/db';
import { User as FirebaseUser } from 'firebase/auth';
import { FALLBACK_POSTS } from '../../data/mockData';
import IMPORTED_POSTS from '../../data/importedPosts.json';
import { CustomHtmlRenderer } from '../CustomHtmlInjections';
import { AdSenseSlot } from '../AdSenseSlot';
import { getUniquePostImage } from '../../lib/blogDeduplication';
import { isPostPubliclyVisible } from '../../lib/blogPublishing';
import { PRIORITY_EDITORIAL_CATEGORIES } from '../../lib/blogAutomation';
import { GlobalSidebar } from '../sidebar/GlobalSidebar';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';
import { PersonaAvatar } from '../common/PersonaAvatar';
import { 
  saveAuthReturnState, 
  saveCommentDraft, 
  getCommentDraft, 
  clearCommentDraft 
} from '../../lib/authRedirect';
import { fixBloggerTemplateLinks } from '../../lib/linkUtils';
import { AuthorBox } from '../AuthorBox';
import {
  resolvePageSeoMetadata,
  applySeoMetadataToDocument,
} from '../../lib/seoMetadata';
import { ShareArticleModal } from '../common/ShareArticleModal';
import {
  buildArticleShareData,
  buildSocialShareUrls,
  canUseNativeMobileShare,
  triggerNativeShare,
  copyTextToClipboard,
} from '../../lib/shareUtils';

const LEGACY_URL_ALIASES: Record<string, string> = {
  'check-out-some-of-tony-gists-graphics': 'tony-gists-graphics-design',
  'imported_check-out-some-of-tony-gists-graphics': 'tony-gists-graphics-design',
  'blog-page_25': 'contact-us-tonygists-media',
  'imported_blog-page_25': 'contact-us-tonygists-media',
  'about-us': 'about-tonygists-media',
  'imported_about-us': 'about-tonygists-media',
  'download-tony-odijies-android': 'download-tony-odijie-android-app',
  'imported_download-tony-odijies-android': 'download-tony-odijie-android-app'
};


interface BlogViewProps {
  user: FirebaseUser | null;
  onLogin: () => void;
  selectedPostId: string | null;
  setSelectedPostId: (id: string | null) => void;
  setTab: (tab: string, itemId?: string | null, postId?: string | null) => void;
  isDarkMode: boolean;
  siteSettings?: SiteSettings | null;
}

const safeToISOString = (timestamp: any): string => {
  const fallbackIso = '2026-08-01T12:00:00.000Z';
  if (!timestamp) return fallbackIso;
  try {
    const ms = parseToMs(timestamp);
    if (ms <= 0) return fallbackIso;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? fallbackIso : d.toISOString();
  } catch {
    return fallbackIso;
  }
};

export const BlogView: React.FC<BlogViewProps> = ({
  user,
  onLogin,
  selectedPostId,
  setSelectedPostId,
  setTab,
  isDarkMode,
  siteSettings
}) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [currentPost, setCurrentPost] = useState<BlogPost | null>(null);
  const [allComments, setAllComments] = useState<Comment[]>([]);
  const [activePostComments, setActivePostComments] = useState<Comment[] | null>(null);
  const [activePostCommentsKey, setActivePostCommentsKey] = useState<string>('');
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

  // Dynamically computed published comments (real visitor + approved discussion personas) strictly for the active post
  const postComments = useMemo(() => {
    if (!currentPost) return [];
    const currentKey = `${currentPost.id || ''}::${currentPost.slug || ''}`;
    const byId = new Map<string, Comment>();

    const fromAll = getPostComments(currentPost, allComments, false);
    const fromDedicated = (activePostCommentsKey === currentKey && Array.isArray(activePostComments))
      ? activePostComments.filter(c => c && isCommentPublished(c) && commentBelongsToPost(currentPost, c))
      : [];

    for (const c of fromAll) {
      if (c && c.id) byId.set(c.id, c);
    }
    for (const c of fromDedicated) {
      if (!c || !c.id) continue;
      const prev = byId.get(c.id);
      if (prev) {
        byId.set(c.id, {
          ...prev,
          ...c,
          replies: mergeCommentReplies(prev.replies, c.replies),
        });
      } else {
        byId.set(c.id, c);
      }
    }

    return Array.from(byId.values()).sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
  }, [currentPost, allComments, activePostComments, activePostCommentsKey]);
  
  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  // Advanced Filter state
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'comments' | 'title'>('recent');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const POSTS_PER_PAGE = 24;

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory, activeTag, selectedAuthor, startDate, endDate, sortBy]);
  const [commentSubmittedMessage, setCommentSubmittedMessage] = useState('');
  const [commentContent, setCommentContent] = useState('');
  const [authRequiredNotice, setAuthRequiredNotice] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState('');
  const [commentHoneypot, setCommentHoneypot] = useState('');
  const [visibleCommentsLimit, setVisibleCommentsLimit] = useState(10);
  const [commentsPage, setCommentsPage] = useState(1);
  const COMMENTS_PER_PAGE = 10;
  const [commentsDisplayMode, setCommentsDisplayMode] = useState<'load_more' | 'pages'>('load_more');
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [editorialPersonas, setEditorialPersonas] = useState<EditorialPersona[]>(DEFAULT_EDITORIAL_PERSONAS);
  const adsApproved = siteSettings?.adsEnabled === true;

  useEffect(() => {
    let mounted = true;
    fetchEditorialPersonas(false).then(list => {
      if (mounted && Array.isArray(list) && list.length > 0) {
        setEditorialPersonas(list);
      }
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  // Reset discussion pagination/reply draft when switching articles
  useEffect(() => {
    setVisibleCommentsLimit(10);
    setCommentsPage(1);
    setReplyingToId(null);
    setReplyText('');
    setReplyNotice(null);
  }, [currentPost?.id, currentPost?.slug]);

  const formatCommentDateTime = (ts: any): string => {
    const ms = parseToMs(ts);
    if (!ms || ms <= 0) return formatDate(ts);
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }).format(new Date(ms));
    } catch {
      return formatDate(ts);
    }
  };

  // Listen to category & search dispatch events from Header, Footer, Sidebar, and HomeView
  useEffect(() => {
    try {
      const pendingCat = sessionStorage.getItem('tonygists_pending_category');
      if (pendingCat) {
        sessionStorage.removeItem('tonygists_pending_category');
        setActiveCategory(pendingCat);
        setActiveTag(null);
        setSelectedPostId(null);
      }
    } catch {}

    const handleCategoryEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ category?: string }>).detail;
      if (detail?.category) {
        try { sessionStorage.removeItem('tonygists_pending_category'); } catch {}
        setActiveCategory(detail.category);
        setActiveTag(null);
        setSelectedPostId(null);
      }
    };
    const handleSearchEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string }>).detail;
      if (typeof detail?.query === 'string') {
        setSearchQuery(detail.query);
        setSelectedPostId(null);
      }
    };
    window.addEventListener('tonygists:category', handleCategoryEvent);
    window.addEventListener('tonygists:search', handleSearchEvent);
    return () => {
      window.removeEventListener('tonygists:category', handleCategoryEvent);
      window.removeEventListener('tonygists:search', handleSearchEvent);
    };
  }, [setSelectedPostId]);

  // Editorial feed posts: exclude App Privacy Policies & compliance docs from main blog listings
  const editorialPosts = useMemo(() => {
    const nowMs = Date.now();
    return posts.filter(
      (p) =>
        !p.isComplianceDocument &&
        p.category !== 'App Privacy Policies' &&
        !isPostDeleted(p.id) &&
        !isPostDeleted(p.slug) &&
        isPostPubliclyVisible(p, nowMs)
    );
  }, [posts]);

  // Custom Social Sharing states
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [shareFeedbackType, setShareFeedbackType] = useState<'success' | 'error'>('success');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  // Clean consolidated editorial categories
  const categories = useMemo(() => {
    return ['All', ...PRIORITY_EDITORIAL_CATEGORIES];
  }, []);

  const allTags = Array.from(new Set(editorialPosts.flatMap(p => p.tags || [])))
    .filter(t => String(t).toLowerCase() !== 'imported' && !String(t).toLowerCase().includes('privacy policy'))
    .slice(0, 15);

  // Content analysis
  const textOnly = useMemo(() => {
    if (!currentPost || !currentPost.content) return '';
    return currentPost.content.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }, [currentPost]);

  const wordCount = useMemo(() => {
    if (!textOnly) return 0;
    return textOnly.split(' ').filter(Boolean).length;
  }, [textOnly]);

  const readTimeMinutes = useMemo(() => {
    return Math.max(2, Math.ceil(wordCount / 200));
  }, [wordCount]);

  const relatedPosts = useMemo(() => {
    if (!currentPost) return [];
    const pool = editorialPosts;
    const sameCategory = pool.filter(
      p => (p.id !== currentPost.id && p.slug !== currentPost.slug) &&
           p.category?.toLowerCase() === currentPost.category?.toLowerCase()
    );
    if (sameCategory.length >= 3) {
      return sameCategory.slice(0, 3);
    }
    const otherPosts = pool.filter(
      p => p.id !== currentPost.id && p.slug !== currentPost.slug && !sameCategory.includes(p)
    );
    return [...sameCategory, ...otherPosts].slice(0, 3);
  }, [currentPost, editorialPosts]);

  // Inject BlogPosting JSON-LD schema with canonical www host
  useEffect(() => {
    if (currentPost) {
      const postUrl = `https://www.tonygists.name.ng/blog/${currentPost.slug || currentPost.id}`;
      const resolvedImage = getUniquePostImage(currentPost.title, currentPost.category, currentPost.imageUrl, currentPost.content);
      const schemaImageUrl = resolvedImage.startsWith('/') ? `https://www.tonygists.name.ng${resolvedImage}` : resolvedImage;
      const schemaData = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "mainEntityOfPage": {
          "@type": "WebPage",
          "@id": postUrl
        },
        "headline": currentPost.title,
        "image": [schemaImageUrl],
        "datePublished": safeToISOString(currentPost.publishedAt),
        "dateModified": safeToISOString(currentPost.updatedAt || currentPost.publishedAt),
        "author": {
          "@type": "Person",
          "name": "Tony Odijie",
          "url": "https://www.tonygists.name.ng/author/tony-odijie",
          "jobTitle": "Founder, Software Engineer & Editor",
          "description": "Founder and Chief Editor at TonyGists Media & Tech Hub."
        },
        "publisher": {
          "@type": "Organization",
          "name": "TonyGists Media & Tech Hub",
          "url": "https://www.tonygists.name.ng",
          "logo": {
            "@type": "ImageObject",
            "url": "https://www.tonygists.name.ng/favicon.png"
          }
        },
        "description": currentPost.seoDescription || currentPost.summary || currentPost.title,
        "articleSection": currentPost.category,
        ...(currentPost.seoKeywords || (currentPost.tags && currentPost.tags.length > 0)
          ? { "keywords": currentPost.seoKeywords || currentPost.tags?.join(', ') }
          : {})
      };

      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'jsonld-blog-post';
      script.text = JSON.stringify(schemaData);
      
      const existing = document.getElementById('jsonld-blog-post');
      if (existing) {
        existing.remove();
      }
      document.head.appendChild(script);

      return () => {
        const el = document.getElementById('jsonld-blog-post');
        if (el) el.remove();
      };
    }
  }, [currentPost]);

  // First Effect - Load all posts, subscribe to ads and live real-time comments
  useEffect(() => {
    let active = true;
    const unsubPosts = subscribeToBlogPosts((data) => {
      if (active) {
        setPosts(data);
        setIsLoading(false);
      }
    });

    const unsubAds = subscribeToAds((adsData) => {
      if (active) {
        setAds(adsData);
      }
    });

    const unsubComments = subscribeToComments((commentsData) => {
      if (active) {
        setAllComments(commentsData);
        setCommentsLoading(false);
      }
    });

    return () => {
      active = false;
      unsubPosts();
      unsubAds();
      unsubComments();
    };
  }, []);

  // Track viewed post IDs in memory to avoid duplicate view count increments
  const viewedPostIdsRef = useRef<Set<string>>(new Set());
  // Monotonic request token so out-of-order async responses can never overwrite the active article
  const requestIdRef = useRef<number>(0);

  const findExactPostInList = (list: BlogPost[], rawTarget: string): BlogPost | null => {
    if (!rawTarget || !Array.isArray(list) || list.length === 0) return null;
    const decoded = decodeURIComponent(rawTarget).trim();
    const lower = decoded.toLowerCase();
    const aliasTarget = LEGACY_URL_ALIASES[decoded] || LEGACY_URL_ALIASES[rawTarget];
    if (aliasTarget) {
      const aliased = list.find(p => p && (p.slug === aliasTarget || p.id === aliasTarget));
      if (aliased) return aliased;
    }

    // 1. Exact slug match (case-sensitive then case-insensitive)
    const exactSlug = list.find(p => p && typeof p.slug === 'string' && p.slug === decoded);
    if (exactSlug) return exactSlug;
    const ciSlug = list.find(p => p && typeof p.slug === 'string' && p.slug.toLowerCase() === lower);
    if (ciSlug) return ciSlug;

    // 2. Exact ID match
    const exactId = list.find(p => p && p.id === decoded);
    if (exactId) return exactId;
    const ciId = list.find(p => p && p.id && String(p.id).toLowerCase() === lower);
    if (ciId) return ciId;

    // 3. Exact legacy bloggerId match
    const exactBlogger = list.find(p => p && p.bloggerId && String(p.bloggerId) === decoded);
    if (exactBlogger) return exactBlogger;

    // 4. Only strip legacy imported_/post- prefixes if no exact slug/ID matched
    const stripped = decoded.replace(/^imported_/, '').replace(/^post-/, '');
    if (stripped && stripped !== decoded) {
      const strippedAlias = LEGACY_URL_ALIASES[stripped];
      if (strippedAlias) {
        const aliased = list.find(p => p && (p.slug === strippedAlias || p.id === strippedAlias));
        if (aliased) return aliased;
      }
      const byStripped = list.find(p => p && (p.slug === stripped || p.id === stripped || p.id === 'post-' + stripped));
      if (byStripped) return byStripped;
    }

    return null;
  };

  // Second Effect - Load single post details strictly keyed by selectedPostId
  useEffect(() => {
    let active = true;
    const reqId = ++requestIdRef.current;

    if (selectedPostId) {
      const rawTarget = selectedPostId;
      const decoded = decodeURIComponent(rawTarget).trim();

      // Immediately clear previous article if it does not strictly match the newly requested URL slug/ID
      setCurrentPost((prev) => {
        if (!prev) return null;
        const matchesPrev =
          prev.slug === decoded ||
          prev.id === decoded ||
          (prev.slug && prev.slug.toLowerCase() === decoded.toLowerCase()) ||
          (prev.bloggerId && prev.bloggerId === decoded);
        return matchesPrev ? prev : null;
      });
      setIsLoading(true);

      async function loadPostDetail() {
        const aliasTarget = LEGACY_URL_ALIASES[decoded] || LEGACY_URL_ALIASES[rawTarget];
        if (aliasTarget && aliasTarget !== decoded) {
          setSelectedPostId(aliasTarget);
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', `/blog/${encodeURIComponent(aliasTarget)}`);
          }
          return;
        }

        const existing = findExactPostInList(posts, rawTarget);
        if (existing) {
          if (active && reqId === requestIdRef.current) {
            setCurrentPost(existing);
            setIsLoading(false);
          }
          // Only canonicalize URL when the URL currently holds an internal ID / bloggerId / alias
          const isIdUrl =
            existing.id === decoded ||
            (existing.bloggerId && existing.bloggerId === decoded);
          if (isIdUrl && existing.slug && existing.slug !== decoded) {
            setSelectedPostId(existing.slug);
            if (window.history && window.history.replaceState) {
              window.history.replaceState(null, '', `/blog/${encodeURIComponent(existing.slug)}`);
            }
          }
          if (!viewedPostIdsRef.current.has(existing.id)) {
            viewedPostIdsRef.current.add(existing.id);
            incrementPostViews(existing.id, typeof document !== 'undefined' ? document.referrer : '');
          }
          return;
        }

        try {
          const postObj = await fetchSingleBlogPost(decoded);
          if (!active || reqId !== requestIdRef.current) return;

          if (postObj) {
            setCurrentPost(postObj);
            const isIdUrl =
              postObj.id === decoded ||
              (postObj.bloggerId && postObj.bloggerId === decoded);
            if (isIdUrl && postObj.slug && postObj.slug !== decoded) {
              setSelectedPostId(postObj.slug);
              if (window.history && window.history.replaceState) {
                window.history.replaceState(null, '', `/blog/${encodeURIComponent(postObj.slug)}`);
              }
            }
            if (!viewedPostIdsRef.current.has(postObj.id)) {
              viewedPostIdsRef.current.add(postObj.id);
              incrementPostViews(postObj.id, typeof document !== 'undefined' ? document.referrer : '');
            }
          } else {
            const localPool = [...FALLBACK_POSTS, ...(IMPORTED_POSTS as BlogPost[])].filter(
              p => p && !isPostDeleted(p.id) && !isPostDeleted(p.slug)
            );
            const localObj = !isPostDeleted(decoded) ? findExactPostInList(localPool, decoded) : null;
            if (localObj) {
              setCurrentPost(localObj);
              if (localObj.id === decoded && localObj.slug && localObj.slug !== decoded) {
                setSelectedPostId(localObj.slug);
                if (window.history && window.history.replaceState) {
                  window.history.replaceState(null, '', `/blog/${encodeURIComponent(localObj.slug)}`);
                }
              }
            } else {
              // Strictly show 404 Article Not Found — never substitute another article
              setCurrentPost(null);
            }
          }
        } catch (err) {
          console.error("Could not load post detail logs", err);
          if (active && reqId === requestIdRef.current) {
            setCurrentPost(null);
          }
        } finally {
          if (active && reqId === requestIdRef.current) {
            setIsLoading(false);
          }
        }
      }
      loadPostDetail();
    } else {
      setCurrentPost(null);
    }

    return () => {
      active = false;
    };
  }, [selectedPostId]);

  // Third Effect - Smoothly synchronize currentPost when posts array updates in background (strictly same article only)
  useEffect(() => {
    if (selectedPostId && posts.length > 0) {
      const match = findExactPostInList(posts, selectedPostId);
      if (!match) return;
      if (!currentPost) {
        setCurrentPost(match);
      } else if (
        currentPost.id === match.id &&
        match.content &&
        (!currentPost.content || match.content.length > currentPost.content.length)
      ) {
        setCurrentPost(match);
      }
    }
  }, [posts, selectedPostId, currentPost]);

  // Synchronize client-side SEO and social sharing meta tags when viewing a blog post or 404
  useEffect(() => {
    if (currentPost) {
      const slugOrId = currentPost.slug || currentPost.id;
      const resolvedImg = getUniquePostImage(currentPost.title, currentPost.category, currentPost.imageUrl, currentPost.content);
      const meta = resolvePageSeoMetadata({
        pathname: `/blog/${encodeURIComponent(slugOrId)}`,
        post: { ...currentPost, imageUrl: currentPost.imageUrl || resolvedImg },
      });
      applySeoMetadataToDocument(meta);
    } else if (selectedPostId && !isLoading) {
      const meta = resolvePageSeoMetadata({
        pathname: `/blog/${encodeURIComponent(selectedPostId)}`,
        posts: [],
      });
      applySeoMetadataToDocument(meta);
    }
  }, [currentPost, selectedPostId, isLoading]);

  // Parent and Child posts calculation
  const parentPost = useMemo(() => {
    if (!currentPost?.parentPostId) return null;
    return posts.find(p => p.id === currentPost.parentPostId) || FALLBACK_POSTS.find(p => p.id === currentPost.parentPostId) || null;
  }, [currentPost, posts]);

  const childPosts = useMemo(() => {
    if (!currentPost) return [];
    return posts.filter(p => p.parentPostId === currentPost.id || (currentPost.childPostIds && currentPost.childPostIds.includes(p.id)));
  }, [currentPost, posts]);

  // Track posts for which we have already attempted idempotent editorial starter activation
  const ensuredStarterPostIdsRef = useRef<Set<string>>(new Set());

  // Automatically activate content-aware editorial discussion starters for opened published posts
  useEffect(() => {
    if (!currentPost || commentsLoading || currentPost.isComplianceDocument) return;
    if (currentPost.status && currentPost.status !== 'published') return;
    const key = currentPost.id || currentPost.slug;
    if (!key || ensuredStarterPostIdsRef.current.has(key)) return;
    ensuredStarterPostIdsRef.current.add(key);

    const hasStarter = postComments.some(c => isEditorialComment(c));
    if (!hasStarter) {
      ensurePostEditorialStarters(currentPost).then((created) => {
        if (Array.isArray(created) && created.length > 0) {
          const publishedCreated = created.filter(c => isCommentPublished(c));
          setActivePostComments(prev => {
            const base = Array.isArray(prev) ? prev : [];
            const ids = new Set(base.map(x => x.id));
            return [...publishedCreated.filter(c => !ids.has(c.id)), ...base]
              .sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
          });
          setAllComments(prev => {
            const ids = new Set(prev.map(x => x.id));
            const merged = [...publishedCreated.filter(c => !ids.has(c.id)), ...prev];
            return merged.sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
          });
        }
      }).catch(() => {});
    }
  }, [currentPost?.id, currentPost?.slug, commentsLoading, postComments.length]);

  // Fetch the active article's published comments directly from the dedicated public endpoint (/api/comments)
  useEffect(() => {
    if (!currentPost || (!currentPost.id && !currentPost.slug)) {
      setActivePostComments(null);
      setActivePostCommentsKey('');
      return;
    }
    let cancelled = false;
    const postKey = `${currentPost.id || ''}::${currentPost.slug || ''}`;
    const loadActivePostComments = async () => {
      try {
        const fetched = await fetchPostPublicComments(currentPost);
        if (cancelled) return;
        setActivePostComments(fetched);
        setActivePostCommentsKey(postKey);
        setCommentsLoading(false);
        if (fetched.length > 0) {
          setAllComments(prev => {
            const map = new Map<string, Comment>();
            for (const c of prev) {
              if (c && c.id) map.set(c.id, c);
            }
            for (const c of fetched) {
              if (c && c.id) {
                const existing = map.get(c.id);
                map.set(c.id, existing ? { ...existing, ...c, replies: mergeCommentReplies(existing.replies, c.replies) } : c);
              }
            }
            return Array.from(map.values()).sort((a, b) => parseToMs(b.publishedAt) - parseToMs(a.publishedAt));
          });
        }
      } catch {
        if (!cancelled) setCommentsLoading(false);
      }
    };
    loadActivePostComments();

    const handleCommentsUpdated = () => {
      loadActivePostComments();
    };
    window.addEventListener('tonygists:comments-updated', handleCommentsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('tonygists:comments-updated', handleCommentsUpdated);
    };
  }, [currentPost?.id, currentPost?.slug, currentPost?.bloggerId]);

  // Restore saved comment draft for current article if available
  useEffect(() => {
    if (currentPost) {
      const postKey = currentPost.slug || currentPost.id || selectedPostId || '';
      const savedDraft = getCommentDraft(postKey);
      if (savedDraft) {
        setCommentContent(savedDraft);
      }
      setAuthRequiredNotice(null);
      setCommentSubmittedMessage('');
    }
  }, [currentPost?.id, currentPost?.slug, selectedPostId]);

  // Launch login flow while securely preserving the typed comment draft and exact post URL
  const handleTriggerLoginFromComment = () => {
    const postKey = currentPost?.slug || currentPost?.id || selectedPostId || '';
    if (commentContent.trim()) {
      saveCommentDraft(postKey, commentContent);
    }
    const currentUrl = window.location.pathname + window.location.search + window.location.hash;
    saveAuthReturnState({
      tab: 'blog',
      postId: postKey,
      url: currentUrl
    });
    onLogin();
  };

  const handlePostCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (commentHoneypot) return; // Anti-spam trap

    const postKey = currentPost?.slug || currentPost?.id || selectedPostId || '';

    // Requirement: Comments must require authentication
    if (!user) {
      if (commentContent.trim()) {
        saveCommentDraft(postKey, commentContent);
      }
      setAuthRequiredNotice("Please sign in to post a comment.");
      setCommentSubmittedMessage('');
      return;
    }

    if (!commentContent.trim()) {
      setAuthRequiredNotice("Please enter your comment before submitting.");
      return;
    }
    if (commentContent.trim().length < 3) {
      setAuthRequiredNotice("Comment is too short. Please provide meaningful feedback.");
      return;
    }

    if (isSubmittingComment) return; // Prevent duplicate submissions

    setIsSubmittingComment(true);
    setAuthRequiredNotice(null);

    const author = user.displayName || user.email?.split('@')[0] || 'Verified Reader';
    const email = user.email || '';
    const photo = user.photoURL || '';

    try {
      const isVerified = Boolean(user.emailVerified);
      const newCommentId = await createComment(
        currentPost!.id,
        postKey,
        author,
        email,
        commentContent.trim(),
        photo,
        false,
        user.uid,
        isVerified
      );

      // Optimistic instant state update (latest first)
      const newCommentObj: Comment = {
        id: newCommentId || `real_${Date.now()}`,
        postId: currentPost!.id,
        postSlug: postKey,
        userId: user.uid,
        authorName: author,
        authorEmail: email,
        authorPhotoUrl: photo,
        authorType: 'visitor',
        isEditorialStarter: false,
        isVerifiedUser: isVerified,
        content: commentContent.trim(),
        publishedAt: new Date().toISOString(),
        isApproved: true,
        status: 'published',
        isDemo: false,
        isSample: false,
        replies: []
      };

      setAllComments(prev => [newCommentObj, ...prev]);
      setCommentContent('');
      clearCommentDraft(postKey);
      setCommentSubmittedMessage("Comment submitted successfully!");
      setTimeout(() => setCommentSubmittedMessage(''), 7000);
    } catch (err: any) {
      console.error("Error submitting comment:", err);
      setAuthRequiredNotice("Failed to submit comment. Please check your internet connection.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleSubmitReply = async (comment: Comment) => {
    if (!user) {
      setReplyNotice("Please sign in with Google to post a reply.");
      handleTriggerLoginFromComment();
      return;
    }
    const clean = replyText.trim();
    if (clean.length < 2) {
      setReplyNotice("Please enter a short reply before posting.");
      return;
    }
    if (isSubmittingReply) return;
    setIsSubmittingReply(true);
    setReplyNotice(null);
    try {
      const author = user.displayName || user.email?.split('@')[0] || 'Reader';
      const reply = await addCommentReply({
        commentId: comment.id,
        postId: comment.postId || currentPost?.id || '',
        content: clean,
        authorName: author,
        authorEmail: user.email || '',
        authorPhotoUrl: user.photoURL || '',
        userId: user.uid,
        isVerifiedUser: Boolean(user.emailVerified),
        isAdminReply: false
      });
      if (reply) {
        setAllComments(prev =>
          prev.map(item =>
            item.id === comment.id
              ? { ...item, replies: [...(Array.isArray(item.replies) ? item.replies : []), reply] }
              : item
          )
        );
      }
      setReplyText('');
      setReplyingToId(null);
    } catch (err: any) {
      console.error('Reply submission error:', err);
      setReplyNotice("Could not submit reply. Please try again.");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const shareData = useMemo(
    () => (currentPost ? buildArticleShareData(currentPost) : null),
    [currentPost]
  );

  const shareUrls = useMemo(
    () => (shareData ? buildSocialShareUrls(shareData) : null),
    [shareData]
  );

  useEffect(() => {
    setIsShareModalOpen(false);
    setCopiedLink(false);
    setShareFeedback(null);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, [selectedPostId, currentPost?.id, currentPost?.slug]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const showShareFeedback = (message: string, type: 'success' | 'error' = 'success', duration = 5000) => {
    setShareFeedbackType(type);
    setShareFeedback(message);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setShareFeedback(null);
      feedbackTimerRef.current = null;
    }, duration);
  };

  const handleOpenShare = async () => {
    if (!shareData) return;
    if (canUseNativeMobileShare()) {
      const outcome = await triggerNativeShare(shareData);
      if (outcome === 'unavailable') {
        setIsShareModalOpen(true);
      }
      return;
    }
    setIsShareModalOpen(true);
  };

  const handleCopyArticleLink = async () => {
    if (!shareData) return;
    const result = await copyTextToClipboard(shareData.url);
    if (result.ok) {
      setCopiedLink(true);
      showShareFeedback('Article link copied successfully!', 'success', 4500);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copyTimerRef.current = null;
      }, 3000);
    } else {
      setCopiedLink(false);
      showShareFeedback(
        result.error || 'Unable to copy automatically. Please copy the URL from your browser address bar.',
        'error',
        6500
      );
    }
  };

  const handleInstagramShare = async () => {
    if (!shareData) return;
    const result = await copyTextToClipboard(shareData.url);
    if (result.ok) {
      setCopiedLink(true);
      showShareFeedback(
        'Article link copied successfully! Paste it in your Instagram Story, Bio, or Direct Message.',
        'success',
        7500
      );
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copyTimerRef.current = null;
      }, 3000);
    } else {
      showShareFeedback(
        result.error || 'Unable to copy automatically. Please copy the URL from your browser address bar.',
        'error',
        6500
      );
    }
  };

  const getPostDateValue = (timestamp: any): Date => {
    if (!timestamp) return new Date(0);
    try {
      const ms = parseToMs(timestamp);
      return ms <= 0 ? new Date(0) : new Date(ms);
    } catch {
      return new Date(0);
    }
  };

  // Advanced Filter over public editorial posts (compliance documents accessible directly via slug)
  const filteredPosts = useMemo(() => {
    let result = [...editorialPosts];

    // 1. Text Search Filter (title, content, summary)
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase();
      result = result.filter(post => 
        post.title.toLowerCase().includes(query) || 
        post.content.toLowerCase().includes(query) || 
        (post.summary && post.summary.toLowerCase().includes(query))
      );
    }

    // 2. Category Filter
    if (activeCategory !== 'All') {
      result = result.filter(post => post.category === activeCategory);
    }

    // 3. Tag Filter
    if (activeTag) {
      result = result.filter(post => post.tags && post.tags.includes(activeTag));
    }

    // 4. Author Filter
    if (selectedAuthor !== 'All') {
      result = result.filter(post => post.authorName === selectedAuthor);
    }

    // 5. Date Range Filter
    if (startDate) {
      const startDateTime = new Date(startDate).getTime();
      result = result.filter(post => {
        const pDate = getPostDateValue(post.publishedAt).getTime();
        return pDate >= startDateTime;
      });
    }
    if (endDate) {
      const endDateTime = new Date(endDate).getTime() + 86399999;
      result = result.filter(post => {
        const pDate = getPostDateValue(post.publishedAt).getTime();
        return pDate <= endDateTime;
      });
    }

    // 6. Sorting logic
    result.sort((a, b) => {
      if (sortBy === 'recent') {
        const dateA = getPostDateValue(a.publishedAt).getTime();
        const dateB = getPostDateValue(b.publishedAt).getTime();
        return dateB - dateA; // Newest first
      }
      if (sortBy === 'comments') {
        const commentsA = getPostCommentsCount(a, allComments);
        const commentsB = getPostCommentsCount(b, allComments);
        return commentsB - commentsA; // Most comments first
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title); // Alphabetical A-Z
      }
      return 0;
    });

    return result;
  }, [editorialPosts, allComments, searchQuery, activeCategory, activeTag, selectedAuthor, startDate, endDate, sortBy]);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'No Date';
    try {
      const ms = parseToMs(timestamp);
      if (ms <= 0) return 'No Date';
      const d = new Date(ms);
      return isNaN(d.getTime()) ? 'No Date' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
      return 'No Date';
    }
  };

  return (
    <div className={`py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      
      {/* If an individual blog post is targeted */}
      {selectedPostId ? (
        currentPost ? (
          /* DETAILED SINGLE-POST EXPANSION MODE */
          <div className="space-y-8 animate-fadeIn">
          
          {/* Breadcrumbs & Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
            <nav className="flex items-center space-x-2 text-xs font-medium text-slate-500 dark:text-slate-400 overflow-x-auto py-1">
              <button onClick={() => setTab('home')} className="hover:text-rose-500 transition-colors flex items-center space-x-1 shrink-0">
                <span>Home</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button onClick={() => { setSelectedPostId(null); setTab('blog', null, null); }} className="hover:text-rose-500 transition-colors shrink-0">
                <span>News & Articles</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-rose-600 dark:text-rose-400 font-mono font-bold uppercase shrink-0">{currentPost.category}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-900 dark:text-white font-semibold truncate max-w-[180px] sm:max-w-xs">{currentPost.title}</span>
            </nav>

            <div className="flex items-center space-x-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenShare}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#315BFF] hover:bg-[#254EDB] text-white text-xs font-bold shadow-sm active:scale-95 transition-all cursor-pointer"
                aria-label="Share this article"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
              <button 
                type="button"
                onClick={() => {
                  setSelectedPostId(null);
                  setTab('blog', null, null);
                }}
                className="inline-flex items-center space-x-2 text-xs font-mono font-bold text-rose-500 hover:text-rose-600 active:scale-95 transition-all w-fit cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Blog</span>
              </button>
            </div>
          </div>

          {/* Top of Post Banner Slot - Renders only when monetization/adsApproved is true */}
          {adsApproved && ads.filter(a => (a.slot === 'post-top' || a.slot === 'header') && a.isActive).length > 0 && (
            <div className="my-6 space-y-4">
              {ads.filter(a => (a.slot === 'post-top' || a.slot === 'header') && a.isActive).map(ad => (
                <a 
                  key={ad.id}
                  href={ad.targetUrl && ad.targetUrl !== '#' ? ad.targetUrl : '#contact'}
                  target={ad.targetUrl?.startsWith('http') ? '_blank' : '_self'}
                  rel="noopener noreferrer"
                  className="block group relative overflow-hidden rounded-2xl border border-rose-500/20 bg-slate-950/80 shadow-md hover:border-rose-500/50 transition-all"
                >
                  <div className="relative w-full flex items-center justify-center p-2 bg-slate-950/90 min-h-[90px]">
                    <img 
                      referrerPolicy="no-referrer"
                      src={ad.imageUrl || undefined} 
                      alt={ad.title} 
                      className="w-full h-auto max-h-56 object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]"
                    />
                  </div>
                  {ad.title && (
                    <div className="p-2.5 bg-slate-900/95 border-t border-slate-800 flex justify-between items-center gap-4">
                      <span className="text-[10px] uppercase font-mono tracking-widest text-rose-400 border border-rose-500/40 px-2 py-0.5 rounded-full bg-rose-500/10 font-bold shrink-0">
                        Sponsored
                      </span>
                      <p className="text-slate-200 text-xs font-semibold truncate group-hover:text-rose-400 transition-colors">
                        {ad.title}
                      </p>
                    </div>
                  )}
                </a>
              ))}
            </div>
          )}

          {/* Hero Banner / Full Featured Image (uncropped, preserved aspect ratio) */}
          <div className={`rounded-2xl overflow-hidden border bg-slate-950 ${
            currentPost.category === 'Awards & Recognition' || currentPost.awardOfficialUrl
              ? 'border-amber-500/40 dark:border-amber-400/35'
              : 'border-slate-800/20 dark:border-white/10'
          }`}>
            <div className="w-full flex items-center justify-center bg-slate-950">
              <img 
                referrerPolicy="no-referrer"
                src={getUniquePostImage(currentPost.title, currentPost.category, currentPost.featuredImage || currentPost.imageUrl, currentPost.content)} 
                alt={currentPost.imageAlt || currentPost.title} 
                className="w-full h-auto max-h-[75vh] object-contain object-center block"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied) return;
                  img.dataset.fallbackApplied = '1';
                  img.src = getUniquePostImage(currentPost.title, currentPost.category, '', currentPost.content);
                }}
              />
            </div>
            <div className={`p-5 sm:p-7 space-y-3 ${
              currentPost.category === 'Awards & Recognition' || currentPost.awardOfficialUrl
                ? 'bg-gradient-to-br from-[#120721] via-[#190c2f] to-slate-950'
                : 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950'
            }`}>
              <div className="flex flex-wrap items-center gap-2">
                {currentPost.category === 'Awards & Recognition' || currentPost.awardOfficialUrl ? (
                  <span className="inline-flex items-center space-x-1.5 bg-purple-950/90 text-amber-300 border border-amber-400/45 text-xs font-bold font-mono px-3 py-1 rounded-full uppercase tracking-wider">
                    <Award className="w-3.5 h-3.5" />
                    <span>{currentPost.category}{currentPost.awardYear ? ` · ${currentPost.awardYear}` : ''}</span>
                  </span>
                ) : (
                  <span className="bg-rose-600 text-white text-xs font-bold font-mono px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    {currentPost.category}
                  </span>
                )}
                <span className="inline-flex items-center space-x-1.5 bg-slate-900/90 text-slate-200 text-xs font-mono px-3 py-1 rounded-full border border-white/10">
                  <Calendar className="w-3.5 h-3.5 text-rose-400" />
                  <span>{formatDate(currentPost.publishedAt)}</span>
                </span>
                <span className="inline-flex items-center space-x-1.5 bg-slate-900/90 text-slate-200 text-xs font-mono px-3 py-1 rounded-full border border-white/10">
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                  <span>{readTimeMinutes} min read</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('discussion');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center space-x-1.5 bg-slate-900/90 hover:bg-slate-800/90 text-slate-200 text-xs font-mono px-3 py-1 rounded-full border border-white/10 transition-colors cursor-pointer"
                  title={`${formatExactCommentCount(postComments.length)} published ${postComments.length === 1 ? 'comment' : 'comments'} — jump to discussion`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-rose-400" />
                  <span>{formatExactCommentCount(postComments.length)} {postComments.length === 1 ? 'comment' : 'comments'}</span>
                </button>
              </div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-display font-medium text-white tracking-tight leading-tight max-w-4xl">
                {currentPost.title}
              </h1>
              {currentPost.subtitle && (
                <p className="text-sm sm:text-base md:text-lg text-amber-100/95 max-w-3xl leading-relaxed font-normal">
                  {currentPost.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
            
            {/* Blogger Right Sidebar on Desktop (col-span-4), Stacks Below on Mobile by default */}
            <div className={`lg:col-span-4 space-y-6 self-start ${sidebarSettings.mobilePlacement === 'top' ? 'order-1 lg:order-2' : 'order-2 lg:order-2'}`}>
              
              <div className="space-y-6 bg-slate-950/15 dark:bg-white/5 border border-slate-800/10 dark:border-white/10 rounded-2xl p-6">
              
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-mono text-slate-500">Published Date</p>
                <p className="text-sm font-semibold flex items-center space-x-2">
                  <Calendar className="w-4 h-4 text-emerald-500" />
                  <span>{formatDate(currentPost.publishedAt)}</span>
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] uppercase font-mono text-slate-500">Author</p>
                <a
                  href="/author/tony-odijie"
                  onClick={(e) => {
                    if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      setTab('author', 'tony-odijie');
                    }
                  }}
                  className="flex items-start space-x-2 group/authlink hover:text-rose-500 transition-colors"
                >
                  <User className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold truncate group-hover/authlink:underline text-slate-900 dark:text-white group-hover/authlink:text-rose-500">
                      Written by Tony Odijie
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Software Developer & Entrepreneur
                    </p>
                  </div>
                </a>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] uppercase font-mono text-slate-500 font-semibold tracking-wider">Reading Length</p>
                <p className="text-sm font-semibold flex items-center space-x-2 text-slate-700 dark:text-slate-300">
                  <Clock className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className="font-mono font-bold">{readTimeMinutes} min ({wordCount} words)</span>
                </p>
              </div>

              {/* Tag links */}
              <div className="space-y-2 pt-4 border-t border-slate-800/10 dark:border-white/10">
                <p className="text-[10px] uppercase font-mono text-slate-500">Taxonomy Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {currentPost.tags?.map(t => (
                    <span key={t} className="bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300 px-2 py-0.5 rounded-md">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>

              {/* Share triggers */}
              {shareUrls && (
              <div className="space-y-3 pt-4 border-t border-slate-800/10 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] uppercase font-mono text-slate-500 font-bold">Share Story</p>
                  <div className="flex items-center space-x-2">
                    {copiedLink && (
                      <span className="text-[10px] text-emerald-500 font-bold flex items-center space-x-1">
                        <Check className="w-3 h-3" />
                        <span>Copied!</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenShare}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-[#315BFF] hover:bg-[#254EDB] text-white text-[10px] font-bold transition-colors cursor-pointer active:scale-95"
                      title="Open sharing menu"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
                
                {shareFeedback ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`p-2.5 rounded-lg text-[11px] leading-relaxed border font-medium transition-all ${
                      shareFeedbackType === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300 select-all'
                    }`}
                  >
                    {shareFeedback}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-1.5">
                  {/* WhatsApp */}
                  <a 
                    href={shareUrls.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via WhatsApp"
                  >
                    <span>WhatsApp</span>
                  </a>

                  {/* Facebook */}
                  <a 
                    href={shareUrls.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via Facebook"
                  >
                    <Facebook className="w-3 h-3" />
                    <span>Facebook</span>
                  </a>

                  {/* LinkedIn */}
                  <a 
                    href={shareUrls.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-[#0A66C2] hover:bg-[#084e96] text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via LinkedIn"
                  >
                    <Linkedin className="w-3 h-3" />
                    <span>LinkedIn</span>
                  </a>

                  {/* Twitter / X */}
                  <a 
                    href={shareUrls.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 dark:border-transparent text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via X / Twitter"
                  >
                    <Twitter className="w-3 h-3 text-sky-400" />
                    <span>X</span>
                  </a>

                  {/* Telegram */}
                  <a 
                    href={shareUrls.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via Telegram"
                  >
                    <Send className="w-3 h-3 text-white" />
                    <span>Telegram</span>
                  </a>

                  {/* Email */}
                  <a 
                    href={shareUrls.email}
                    className="p-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via Email"
                  >
                    <Mail className="w-3 h-3 text-white" />
                    <span>Email</span>
                  </a>

                  {/* Instagram */}
                  <button 
                    type="button"
                    onClick={handleInstagramShare}
                    className="p-2 rounded-lg bg-gradient-to-tr from-yellow-500 via-pink-600 to-purple-600 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Copy link for Instagram"
                  >
                    <Instagram className="w-3 h-3" />
                    <span>Instagram</span>
                  </button>

                  {/* Reddit */}
                  <a 
                    href={shareUrls.reddit}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-[#FF4500] hover:bg-[#E03D00] text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share to Reddit"
                  >
                    <span className="font-mono text-white text-[10px] font-black mr-0.5">r/</span>
                    <span>Reddit</span>
                  </a>

                  {/* Pinterest */}
                  <a 
                    href={shareUrls.pinterest}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-[#BD081C] hover:bg-[#A30718] text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share to Pinterest"
                  >
                    <span className="font-serif text-[11px] italic font-black mr-0.5">P</span>
                    <span>Pinterest</span>
                  </a>
                </div>

                {/* Copy Article Link Button */}
                <button 
                  type="button"
                  onClick={handleCopyArticleLink}
                  className={`w-full p-2.5 mt-1 rounded-lg border transition-all text-[11px] flex items-center justify-center space-x-1.5 font-bold cursor-pointer active:scale-95 ${
                    copiedLink
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-900 border-slate-800 hover:bg-slate-800 dark:bg-white/5 dark:border-white/10 dark:hover:bg-white/10 text-slate-100 hover:text-white'
                  }`}
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-white" /> : <Link className="w-3.5 h-3.5 text-[#315BFF]" />}
                  <span>{copiedLink ? 'Copied!' : 'Copy Article Link'}</span>
                </button>
              </div>
              )}

              </div>

              {/* Central Blogger Widget System */}
              <GlobalSidebar 
                pageType="blog_post"
                currentPost={currentPost}
                currentCategory={currentPost.category}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
                sticky={false}
              />

              {/* Side / Sidebar Column Banner Ads (Only when monetization is enabled) */}
              {adsApproved && ads.filter(a => (a.slot === 'post-sidebar' || a.slot === 'sidebar') && a.isActive).map(ad => (
                <div key={ad.id} className="pt-4 border-t border-slate-800/10 dark:border-white/10 space-y-2 text-left">
                  <p className="text-[10px] uppercase font-mono text-slate-500 font-bold">Sponsored Sidebar Ad</p>
                  <a 
                    href={ad.targetUrl && ad.targetUrl !== '#' ? ad.targetUrl : '#contact'}
                    target={ad.targetUrl?.startsWith('http') ? '_blank' : '_self'}
                    rel="noopener noreferrer"
                    className="block group overflow-hidden rounded-xl border border-rose-500/20 bg-slate-950/80 hover:border-rose-500/50 transition-all p-1"
                  >
                    <img 
                      referrerPolicy="no-referrer"
                      src={ad.imageUrl || undefined} 
                      alt={ad.title} 
                      className="w-full h-auto max-h-64 object-contain rounded-lg"
                    />
                    {ad.title && (
                      <p className="p-2 text-[11px] font-semibold text-slate-200 truncate group-hover:text-rose-400 transition-colors">
                        {ad.title}
                      </p>
                    )}
                  </a>
                </div>
              ))}

            </div>

            {/* Main content body (Left column on desktop: col-span-8, Top on mobile by default) */}
            <div className={`lg:col-span-8 space-y-8 ${sidebarSettings.mobilePlacement === 'top' ? 'order-2 lg:order-1' : 'order-1 lg:order-1'}`}>
              
              {/* Author Attribution Strip */}
              <AuthorBox 
                variant="header"
                publishedDate={formatDate(currentPost.publishedAt)}
                updatedDate={formatDate(currentPost.updatedAt)}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
              />

              {/* Article Reading Metadata Strip */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-300 font-semibold">
                    <Clock className="w-4 h-4 text-rose-500" />
                    <span>Estimated Read Time: {readTimeMinutes} min ({wordCount} words)</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('info-hub', 'editorial-policy')}
                  className="text-[11px] font-mono text-slate-600 dark:text-slate-400 hover:text-rose-500 underline cursor-pointer"
                >
                  Reviewed under TonyGists Editorial Policy
                </button>
              </div>

              {/* Parent Series Header Banner if this post is a child article */}
              {parentPost && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
                      <FolderTree className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-mono text-amber-400 font-bold tracking-wider">Part of Series / Master Directory</p>
                      <p className="text-sm font-bold text-white leading-snug">{parentPost.title}</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      const targetSlug = parentPost.slug || parentPost.id;
                      setSelectedPostId(targetSlug);
                      setTab('blog', null, targetSlug);
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-all active:scale-95 flex items-center space-x-1.5 self-start md:self-auto cursor-pointer"
                  >
                    <span>View Series Directory</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Official Award Recognition Details Panel */}
              {(currentPost.category === 'Awards & Recognition' || currentPost.awardOfficialUrl || currentPost.awardTitle) && (
                <section
                  aria-label="Official Award Details"
                  className="rounded-2xl border border-amber-500/45 bg-gradient-to-br from-[#1d0e33] via-[#170b29] to-slate-950 text-white p-6 sm:p-7 space-y-5 shadow-lg"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-amber-300 flex items-center space-x-2">
                        <Award className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Official Award Recognition</span>
                      </p>
                      <h2 className="text-xl sm:text-2xl font-display font-bold text-white leading-snug">
                        {currentPost.awardTitle || currentPost.title}
                      </h2>
                    </div>
                    {currentPost.awardYear && (
                      <span className="self-start text-sm font-mono font-bold text-amber-300 border border-amber-400/40 px-3 py-1 rounded-lg bg-amber-400/10 tabular-nums">
                        {currentPost.awardYear}
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-white/10 text-sm">
                    {currentPost.awardTitle && (
                      <div>
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-purple-200/75">Award Title</dt>
                        <dd className="font-semibold text-white mt-0.5 leading-snug">{currentPost.awardTitle}</dd>
                      </div>
                    )}
                    {currentPost.awardYear && (
                      <div>
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-purple-200/75">Recognition Year</dt>
                        <dd className="font-semibold text-white mt-0.5 tabular-nums">{currentPost.awardYear}</dd>
                      </div>
                    )}
                    {currentPost.awardLocation && (
                      <div>
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-purple-200/75">Location / Country</dt>
                        <dd className="font-semibold text-white mt-0.5">{currentPost.awardLocation}</dd>
                      </div>
                    )}
                    {currentPost.awardPlatform && (
                      <div>
                        <dt className="text-[10px] font-mono uppercase tracking-wider text-purple-200/75">Award Platform</dt>
                        <dd className="font-semibold text-white mt-0.5">{currentPost.awardPlatform}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-xs text-purple-100/80">
                      Honouree: <span className="font-semibold text-white">Engr. Tony Odijie &amp; Tonygists Media &amp; Tech Hub</span>
                    </p>
                    {currentPost.awardOfficialUrl && (
                      <a
                        href={currentPost.awardOfficialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#160a28] font-bold text-sm transition-colors shadow-sm"
                      >
                        <span>View Official Award Recognition</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </section>
              )}

              {/* HTML Content injection with Safe Third-Party Embeds (Credly, AdSense, etc.) */}
              <article 
                className="prose max-w-none text-base md:text-lg leading-relaxed text-slate-800 dark:text-slate-200 space-y-6"
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  const anchor = target.closest('a');
                  if (anchor) {
                    const href = anchor.getAttribute('href');
                    if (href && (href.includes('blogger.com') || href === '#')) {
                      // Retrieve correct link from attributes as dynamic backup
                      let trueUrl: string | null = null;
                      const originalAttrsStr = anchor.getAttribute('data-original-attrs');
                      if (originalAttrsStr) {
                        try {
                          const attrs = JSON.parse(originalAttrsStr);
                          if (attrs && attrs['data-original-href']) {
                            trueUrl = attrs['data-original-href'];
                          } else if (attrs && attrs.href) {
                            trueUrl = attrs.href;
                          }
                        } catch (err) {
                          console.warn('[ClickBackup] Error parsing JSON:', err);
                        }
                      }
                      if (!trueUrl) {
                        const origHref = anchor.getAttribute('data-original-href');
                        if (origHref) {
                          trueUrl = origHref;
                        }
                      }
                      if (!trueUrl) {
                        const text = anchor.textContent?.trim() || '';
                        if (text.startsWith('http://') || text.startsWith('https://')) {
                          trueUrl = text;
                        }
                      }
                      if (trueUrl) {
                        e.preventDefault();
                        e.stopPropagation();
                        window.open(trueUrl, '_blank', 'noopener,noreferrer');
                      }
                    }
                  }
                }}
              >
                <SafeHtmlEmbedRenderer
                  html={(() => {
                    let content = currentPost.content || '';
                    if (siteSettings?.postTemplate && siteSettings.postTemplate.trim()) {
                      const trimmedTemplate = siteSettings.postTemplate.trim();
                      if (!content.includes(trimmedTemplate)) {
                        content = `${content}<div class="post-template-container mt-8 pt-8 border-t border-slate-200 dark:border-slate-800">${trimmedTemplate}</div>`;
                      }
                    }
                    return fixBloggerTemplateLinks(content);
                  })()}
                />
              </article>

              {/* Closing Official Award Verification & Share Strip */}
              {(currentPost.category === 'Awards & Recognition' || currentPost.awardOfficialUrl) && (
                <div className="rounded-2xl border border-amber-500/40 dark:border-amber-400/35 bg-purple-50/70 dark:bg-[#190c2c]/80 p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-purple-900 dark:text-amber-300 flex items-center space-x-1.5">
                        <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Verified External Recognition</span>
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        Read the original publication directly on {currentPost.awardPlatform || 'the official award website'}.
                      </p>
                    </div>
                    {currentPost.awardOfficialUrl && (
                      <a
                        href={currentPost.awardOfficialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl bg-purple-950 hover:bg-purple-900 dark:bg-amber-400 dark:hover:bg-amber-300 text-amber-300 dark:text-[#160a28] font-bold text-sm transition-colors shrink-0"
                      >
                        <span>View Official Award Recognition</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                  {shareUrls && (
                  <div className="pt-4 border-t border-purple-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Share this milestone:</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={shareUrls.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Facebook className="w-3.5 h-3.5" />
                        <span>Facebook</span>
                      </a>
                      <a
                        href={shareUrls.whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <a
                        href={shareUrls.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#0A66C2] hover:bg-[#084e96] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Linkedin className="w-3.5 h-3.5" />
                        <span>LinkedIn</span>
                      </a>
                      <a
                        href={shareUrls.twitter}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Twitter className="w-3.5 h-3.5 text-sky-400" />
                        <span>X</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleOpenShare}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#315BFF] hover:bg-[#254EDB] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>More</span>
                      </button>
                    </div>
                  </div>
                  )}
                </div>
              )}

              {/* Middle / In-Article Custom Banner Ads */}
              {adsApproved && ads.filter(a => (a.slot === 'post-inline' || a.slot === 'inline') && a.isActive).map(ad => (
                <div key={ad.id} className="my-6">
                  <a 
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
                        className="w-full h-auto max-h-56 object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]"
                      />
                    </div>
                    {ad.title && (
                      <div className="p-2.5 bg-slate-900/95 border-t border-slate-800 flex justify-between items-center gap-4">
                        <span className="text-[10px] uppercase font-mono tracking-widest text-indigo-400 border border-indigo-500/40 px-2 py-0.5 rounded-full bg-indigo-500/10 font-bold shrink-0">
                          Sponsored In-Article Ad
                        </span>
                        <p className="text-slate-200 text-xs font-semibold truncate group-hover:text-indigo-400 transition-colors">
                          {ad.title}
                        </p>
                      </div>
                    )}
                  </a>
                </div>
              ))}

              {/* Child Sub-articles Grid if this post is a parent directory */}
              {childPosts.length > 0 && (
                <div className="p-6 rounded-3xl bg-slate-900/90 border border-amber-500/30 text-left space-y-5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center space-x-2.5">
                      <Volume2 className="w-6 h-6 text-amber-400" />
                      <h3 className="font-display font-bold text-lg text-white">Sub-Articles & Audio Downloads in This Series ({childPosts.length})</h3>
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full border border-amber-500/30">
                      Linked Series Content
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {childPosts.map(child => (
                      <div 
                        key={child.id}
                        onClick={() => {
                          const targetSlug = child.slug || child.id;
                          setSelectedPostId(targetSlug);
                          setTab('blog', null, targetSlug);
                        }}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 hover:border-amber-500/60 transition-all cursor-pointer group space-y-2.5 shadow-md hover:shadow-amber-500/10"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-amber-400 font-bold uppercase tracking-wider">{child.category}</span>
                          <span className="text-[10px] text-slate-500 font-mono">{formatDate(child.publishedAt)}</span>
                        </div>
                        <h4 className="font-display font-bold text-sm text-slate-100 group-hover:text-amber-400 transition-colors line-clamp-2 leading-snug">
                          {child.title}
                        </h4>
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{child.summary}</p>
                        <div className="text-[11px] font-bold text-amber-400 flex items-center space-x-1.5 pt-1">
                          <span>Read Sub-Article & Listen Audio</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Author Biography Section */}
              <AuthorBox 
                variant="full"
                publishedDate={formatDate(currentPost.publishedAt)}
                updatedDate={formatDate(currentPost.updatedAt)}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
              />

              {/* Recommended Related Articles Grid */}
              {relatedPosts.length > 0 && (
                <div className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Sparkles className="w-5 h-5 text-amber-500" />
                      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">Recommended Stories & Related Publications</h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {relatedPosts.map(rel => {
                      const targetSlug = rel.slug || rel.id;
                      const postUrl = `/blog/${encodeURIComponent(targetSlug)}`;
                      return (
                        <div 
                          key={rel.id}
                          className="relative p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 hover:border-rose-500/50 transition-all group flex flex-col justify-between shadow-sm"
                        >
                          <a
                            href={postUrl}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                                e.preventDefault();
                                setSelectedPostId(targetSlug);
                                setTab('blog', null, targetSlug);
                              }
                            }}
                            className="block space-y-2 flex-1 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono font-bold text-rose-500 uppercase truncate">{rel.category}</span>
                            </div>
                            <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors line-clamp-2">
                              {rel.title}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{rel.summary}</p>
                          </a>

                          <div className="pt-3 mt-2 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPostId(targetSlug);
                                setTab('blog', null, targetSlug);
                              }}
                              className="text-rose-500 hover:underline font-semibold text-xs inline-flex items-center space-x-1 cursor-pointer"
                            >
                              <span>Read story</span>
                              <span>→</span>
                            </button>
                            <a
                              href={postUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Open "${rel.title}" in new tab`}
                              aria-label={`Open "${rel.title}" in new tab`}
                              className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-slate-200/70 hover:bg-rose-500 hover:text-white dark:bg-slate-800 dark:hover:bg-rose-600 text-slate-600 dark:text-slate-300 transition-colors text-[11px] font-medium"
                            >
                              <span>New tab</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom of Post Custom Banner Slot */}
              {adsApproved && ads.filter(a => (a.slot === 'post-bottom' || a.slot === 'footer') && a.isActive).map(ad => (
                <div key={ad.id} className="my-6">
                  <a 
                    href={ad.targetUrl && ad.targetUrl !== '#' ? ad.targetUrl : '#contact'}
                    target={ad.targetUrl?.startsWith('http') ? '_blank' : '_self'}
                    rel="noopener noreferrer"
                    className="block group relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-slate-950/80 shadow-md hover:border-emerald-500/50 transition-all"
                  >
                    <div className="relative w-full flex items-center justify-center p-2 bg-slate-950/90 min-h-[90px]">
                      <img 
                        referrerPolicy="no-referrer"
                        src={ad.imageUrl || undefined} 
                        alt={ad.title} 
                        className="w-full h-auto max-h-56 object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]"
                      />
                    </div>
                    {ad.title && (
                      <div className="p-2.5 bg-slate-900/95 border-t border-slate-800 flex justify-between items-center gap-4">
                        <span className="text-[10px] uppercase font-mono tracking-widest text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-full bg-emerald-500/10 font-bold shrink-0">
                          Sponsored Post Footer
                        </span>
                        <p className="text-slate-200 text-xs font-semibold truncate group-hover:text-emerald-400 transition-colors">
                          {ad.title}
                        </p>
                      </div>
                    )}
                  </a>
                </div>
              ))}

              {/* Comments Discussion Section */}
              <div id="discussion" className="space-y-6 pt-10 border-t border-slate-200 dark:border-slate-800/40">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display font-semibold text-lg flex items-center space-x-2 text-slate-900 dark:text-white">
                    <MessageSquare className="w-5 h-5 text-rose-500" />
                    <span>Discussion ({formatExactCommentCount(postComments.length)} {postComments.length === 1 ? 'Comment' : 'Comments'})</span>
                  </h3>
                  {postComments.length > 0 && (
                    <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>
                        {commentsDisplayMode === 'pages'
                          ? `Page ${commentsPage} of ${Math.max(1, Math.ceil(postComments.length / COMMENTS_PER_PAGE))}`
                          : `Showing ${Math.min(visibleCommentsLimit, postComments.length)} of ${formatExactCommentCount(postComments.length)}`}
                      </span>
                      {postComments.length > COMMENTS_PER_PAGE && (
                        <button
                          type="button"
                          onClick={() => {
                            setCommentsDisplayMode(m => (m === 'load_more' ? 'pages' : 'load_more'));
                            setCommentsPage(1);
                          }}
                          className="text-rose-500 hover:underline font-semibold cursor-pointer"
                        >
                          {commentsDisplayMode === 'load_more' ? 'Use Pages' : 'Show Load More'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Listing comments (latest first) */}
                <div className="space-y-3">
                  {commentsLoading ? (
                    <div className="py-8 flex items-center justify-center space-x-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-slate-300 dark:border-slate-700 border-t-rose-500" />
                      <span>Loading discussion entries...</span>
                    </div>
                  ) : postComments.length > 0 ? (
                    (() => {
                      const displayed = commentsDisplayMode === 'pages'
                        ? postComments.slice((commentsPage - 1) * COMMENTS_PER_PAGE, commentsPage * COMMENTS_PER_PAGE)
                        : postComments.slice(0, visibleCommentsLimit);
                      return displayed.map(c => {
                        const isEditorial = isEditorialComment(c);
                        const persona = isEditorial ? resolvePersonaForComment(c, editorialPersonas) : null;
                        const displayAuthorName = isEditorial
                          ? (c.authorName && c.authorName !== 'Tonygists Editorial Team'
                              ? c.authorName
                              : (persona?.displayName || 'Community Reader'))
                          : (c.authorName || 'Reader');
                        const visitorInitials = (c.authorName || 'Reader')
                          .split(' ')
                          .map(n => n[0])
                          .join('')
                          .substring(0, 2)
                          .toUpperCase() || 'Reader'.slice(0, 2).toUpperCase();
                        return (
                          <div
                            key={c.id}
                            className={`p-4 rounded-xl border text-left flex items-start space-x-3.5 shadow-sm transition-all ${
                              isEditorial
                                ? 'bg-purple-50/70 dark:bg-[#190c2c]/60 border-purple-200 dark:border-amber-400/25'
                                : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            {isEditorial && persona ? (
                              <PersonaAvatar
                                displayName={displayAuthorName}
                                personaId={c.personaId || persona.id}
                                avatarDesign={c.avatarDesign || persona.avatarDesign}
                                primaryColor={c.avatarColors?.[0] || persona.primaryColor}
                                secondaryColor={c.avatarColors?.[1] || persona.secondaryColor}
                                size="md"
                                sizeClassName="w-10 h-10"
                                className="border border-purple-200/80 dark:border-amber-400/30 shadow-sm"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 overflow-hidden border bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-inner">
                                {c.authorPhotoUrl ? (
                                  <img referrerPolicy="no-referrer" src={c.authorPhotoUrl} alt={displayAuthorName} className="w-full h-full object-cover" />
                                ) : (
                                  <span>{visitorInitials}</span>
                                )}
                              </div>
                            )}
                            <div className="space-y-1.5 w-full min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {displayAuthorName}
                                  </span>
                                  {isEditorial ? (
                                    <span className="text-[10px] font-mono font-semibold text-purple-900 dark:text-amber-300 bg-purple-100 dark:bg-amber-400/10 border border-purple-200 dark:border-amber-400/30 px-1.5 py-0.5 rounded">
                                      Community Discussion Persona
                                    </span>
                                  ) : c.isVerifiedUser ? (
                                    <span className="inline-flex items-center space-x-0.5 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>Verified</span>
                                    </span>
                                  ) : null}
                                  {isEditorial && c.starterTopic && (
                                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                      · {c.starterTopic}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono shrink-0">
                                  {formatCommentDateTime(c.publishedAt)}
                                </span>
                              </div>
                              <p className="text-xs md:text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-normal break-words">
                                {c.content}
                              </p>

                              {/* Reply trigger */}
                              <div className="pt-1 flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (replyingToId === c.id) {
                                      setReplyingToId(null);
                                      setReplyText('');
                                      setReplyNotice(null);
                                    } else {
                                      setReplyingToId(c.id);
                                      setReplyText('');
                                      setReplyNotice(null);
                                    }
                                  }}
                                  className="inline-flex items-center space-x-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                                >
                                  <Reply className="w-3 h-3" />
                                  <span>{replyingToId === c.id ? 'Cancel Reply' : 'Reply'}</span>
                                </button>
                                {Array.isArray(c.replies) && c.replies.length > 0 && (
                                  <span className="text-[10px] font-mono text-slate-400">
                                    {c.replies.length} {c.replies.length === 1 ? 'reply' : 'replies'}
                                  </span>
                                )}
                              </div>

                              {/* Nested replies */}
                              {Array.isArray(c.replies) && c.replies.length > 0 && (
                                <div className="mt-2.5 pl-3 border-l border-rose-500/35 space-y-2">
                                  {c.replies.map((rep) => (
                                    <div key={rep.id} className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 space-y-1">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{rep.authorName}</span>
                                          {rep.isAdminReply && (
                                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-mono text-[9px] font-bold uppercase">
                                              Admin Reply
                                            </span>
                                          )}
                                          {!rep.isAdminReply && rep.isVerifiedUser && (
                                            <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                                          )}
                                        </div>
                                        <span className="text-[10px] font-mono text-slate-400 shrink-0">{formatCommentDateTime(rep.createdAt)}</span>
                                      </div>
                                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed break-words">{rep.content}</p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Inline reply composer */}
                              {replyingToId === c.id && (
                                <div className="mt-2.5 p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                                  <textarea
                                    rows={2}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder={user ? `Reply as ${user.displayName || user.email || 'Reader'}...` : 'Sign in with Google to reply...'}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                                  />
                                  {replyNotice && (
                                    <p className="text-[11px] text-amber-600 dark:text-amber-400">{replyNotice}</p>
                                  )}
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => { setReplyingToId(null); setReplyText(''); setReplyNotice(null); }}
                                      className="px-3 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmittingReply}
                                      onClick={() => handleSubmitReply(c)}
                                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center space-x-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>{isSubmittingReply ? 'Posting...' : (user ? 'Post Reply' : 'Sign in & Reply')}</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      });
                    })()
                  ) : (
                    <p className="text-xs text-slate-500 italic py-4">No comments published on this story yet. Be the first to join the conversation!</p>
                  )}

                  {/* Load More / Pagination Controls */}
                  {!commentsLoading && postComments.length > COMMENTS_PER_PAGE && (
                    commentsDisplayMode === 'load_more' ? (
                      postComments.length > visibleCommentsLimit && (
                        <div className="text-center pt-2">
                          <button
                            type="button"
                            onClick={() => setVisibleCommentsLimit(prev => prev + COMMENTS_PER_PAGE)}
                            className="px-4 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-700 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl transition-all cursor-pointer"
                          >
                            Load More Comments ({formatExactCommentCount(postComments.length - visibleCommentsLimit)} remaining)
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-3 font-mono text-xs">
                        <button
                          type="button"
                          disabled={commentsPage === 1}
                          onClick={() => setCommentsPage(p => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-rose-600 hover:text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          Prev
                        </button>
                        <span className="px-2 text-slate-600 dark:text-slate-300">
                          Page {commentsPage} / {Math.ceil(postComments.length / COMMENTS_PER_PAGE)}
                        </span>
                        <button
                          type="button"
                          disabled={commentsPage >= Math.ceil(postComments.length / COMMENTS_PER_PAGE)}
                          onClick={() => setCommentsPage(p => Math.min(Math.ceil(postComments.length / COMMENTS_PER_PAGE), p + 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-rose-600 hover:text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          Next
                        </button>
                      </div>
                    )
                  )}
                </div>

                {/* Submitting Comment box */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6 space-y-4 shadow-sm text-left">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                    <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">Leave a Comment</h4>
                    {!user && (
                      <button
                        type="button"
                        onClick={handleTriggerLoginFromComment}
                        className="text-[11px] font-bold text-rose-500 hover:text-rose-600 transition-colors flex items-center space-x-1 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign in with Google</span>
                      </button>
                    )}
                  </div>

                  <form onSubmit={handlePostCommentSubmit} className="space-y-4">
                    {/* Hidden anti-spam trap */}
                    <input 
                      type="text" 
                      name="honeypot_field" 
                      value={commentHoneypot} 
                      onChange={(e) => setCommentHoneypot(e.target.value)} 
                      tabIndex={-1} 
                      autoComplete="off" 
                      className="hidden" 
                    />

                    {user ? (
                      <div className="flex items-center space-x-2.5 bg-slate-100 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                        {user.photoURL ? (
                          <img referrerPolicy="no-referrer" className="w-7 h-7 rounded-lg object-cover" src={user.photoURL || undefined} alt={user.displayName || 'User'} />
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-rose-600 text-white font-mono text-xs font-bold flex items-center justify-center">
                            {(user.displayName || 'U')[0]}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-1.5">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{user.displayName || 'Verified Reader'}</p>
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">Verified</span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono truncate">{user.email}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/30 rounded-xl text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center space-x-2">
                          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          <span>Comments require Google authentication to verify authors.</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleTriggerLoginFromComment}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center space-x-1.5 cursor-pointer shrink-0 active:scale-95"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Sign in with Google</span>
                        </button>
                      </div>
                    )}

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Your Comment <span className="text-rose-500">*</span>
                      </label>
                      <textarea 
                        rows={3} 
                        placeholder="Write your feedback, questions, or perspectives on this article..." 
                        value={commentContent}
                        onChange={(e) => {
                          setCommentContent(e.target.value);
                          if (currentPost) {
                            saveCommentDraft(currentPost.slug || currentPost.id || selectedPostId || '', e.target.value);
                          }
                          if (authRequiredNotice) setAuthRequiredNotice(null);
                        }}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors leading-relaxed"
                      />
                    </div>

                    {authRequiredNotice && (
                      <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-700 dark:text-amber-300 text-xs font-medium flex items-center justify-between gap-3 flex-wrap animate-fadeIn">
                        <div className="flex items-center space-x-2">
                          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>{authRequiredNotice}</span>
                        </div>
                        {!user && (
                          <button
                            type="button"
                            onClick={handleTriggerLoginFromComment}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center space-x-1.5 cursor-pointer shrink-0 active:scale-95"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            <span>Sign in with Google</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                      <button 
                        type="submit" 
                        disabled={isSubmittingComment}
                        className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center space-x-2 shadow-sm active:scale-95 transition-all cursor-pointer"
                      >
                        {isSubmittingComment ? (
                          <>
                            <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white"></div>
                            <span>Posting...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>Post Comment</span>
                          </>
                        )}
                      </button>

                      {commentSubmittedMessage && (
                        <p className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-1.5 animate-fadeIn">
                          <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>{commentSubmittedMessage}</span>
                        </p>
                      )}
                    </div>
                  </form>
                </div>

              </div>

            </div>

          </div>

          {shareData && shareUrls && (
            <ShareArticleModal
              isOpen={isShareModalOpen}
              onClose={() => setIsShareModalOpen(false)}
              shareData={shareData}
              shareUrls={shareUrls}
              isDarkMode={isDarkMode}
            />
          )}
        </div>
      ) : isLoading ? (
        /* High-fidelity single-post skeleton loading state (prevents blog listing flash) */
        <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto py-6">
          {/* Breadcrumb skeleton */}
          <div className="flex items-center space-x-2 opacity-75">
            <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded"></div>
          </div>

          {/* Banner placeholder */}
          <div className="rounded-2xl h-64 md:h-[380px] bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
            <div className="flex flex-col items-center space-y-3">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#315BFF]"></div>
              <p className="text-xs font-mono text-slate-500">Loading Article...</p>
            </div>
          </div>

          {/* Title & meta skeleton */}
          <div className="space-y-3 opacity-75">
            <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/4"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2"></div>
          </div>

          {/* Body lines skeleton */}
          <div className="space-y-3 pt-4 opacity-75">
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-4/6"></div>
          </div>
        </div>
      ) : (
        /* Strict 404 Article Not Found state — never substitutes another article */
        <div className="max-w-xl mx-auto my-16 p-8 text-center space-y-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 animate-fadeIn">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto font-mono font-bold text-lg">
            404
          </div>
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">Article Not Found</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            We couldn&apos;t find a published article matching <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200">/blog/{selectedPostId}</span>. It may have been removed, unpublished, or the link may be incorrect.
          </p>
          <button
            onClick={() => {
              setSelectedPostId(null);
              setTab('blog', null, null);
            }}
            className="px-5 py-2.5 bg-[#315BFF] hover:bg-[#254EDB] text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer active:scale-95 inline-flex items-center space-x-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to All Blog Posts</span>
          </button>
        </div>
      )) : (
        /* GRID LISTING OF BLOG POSTS */
        <div className="space-y-12 animate-fadeIn">
          
          {/* Header section with page focus */}
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <h1 className="text-3xl md:text-4xl font-display font-medium text-slate-900 dark:text-white tracking-tight">
              TonyGists Editorial <span className="text-[#315BFF]">&amp;</span> Tech Hub
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm">
              Original analysis and practical guides across Technology, Artificial Intelligence, Software Development, Cybersecurity, Digital Skills, and Nigerian Tech.
            </p>
          </div>

          {/* Search bar & Categories Selector */}
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between border-y border-slate-800/10 dark:border-white/10 py-6">
            
            {/* Category tabs */}
            <div className="flex flex-wrap gap-1.5">
              {categories.map(cat => {
                const isAwardTab = cat === 'Awards & Recognition';
                const isActive = activeCategory === cat && !activeTag;
                return (
                  <button
                    key={cat}
                    onClick={() => { setActiveCategory(cat); setActiveTag(null); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all inline-flex items-center space-x-1.5 cursor-pointer ${
                      isAwardTab
                        ? isActive
                          ? 'bg-purple-950 text-amber-300 border border-amber-400/60 shadow'
                          : isDarkMode
                            ? 'bg-purple-950/60 text-amber-300 border border-amber-400/30 hover:bg-purple-900/80'
                            : 'bg-purple-50 text-purple-950 border border-amber-500/45 hover:bg-purple-100'
                        : isActive
                          ? 'bg-[#315BFF] text-white shadow'
                          : isDarkMode 
                            ? 'bg-slate-900 text-slate-300 hover:bg-slate-800' 
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {isAwardTab && <Award className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />}
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>

            {/* Search Input & Advanced Toggle */}
            <div className="flex items-center space-x-2 w-full md:w-auto">
              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input 
                  type="text" 
                  placeholder="Search articles..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full border rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-rose-500 transition-all ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-100 placeholder-slate-500' 
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 shadow-sm'
                  }`}
                />
              </div>
              <button
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`p-2 rounded-xl border text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
                  showAdvancedFilters || startDate || endDate || selectedAuthor !== 'All' || sortBy !== 'recent'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                    : isDarkMode
                      ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-250 bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title="Advanced Search Filters"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Advanced Filters</span>
              </button>
            </div>

          </div>

          {/* Collapsible Advanced Filters Drawer panel */}
          {showAdvancedFilters && (
            <div className={`border rounded-2xl p-5 text-left grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 animate-fadeIn pb-6 ${
              isDarkMode 
                ? 'bg-slate-950/40 border-slate-800' 
                : 'bg-slate-50 border-slate-200'
            }`}>
              
              {/* Date Start Filter */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-mono tracking-wider uppercase block ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>From Date</label>
                <input 
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`w-full text-xs font-mono rounded-xl px-3 py-2 focus:outline-none focus:border-rose-500 border transition-all ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-300' 
                      : 'bg-white border-slate-250 text-slate-700'
                  }`}
                />
              </div>

              {/* Date End Filter */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-mono tracking-wider uppercase block ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>To Date</label>
                <input 
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`w-full text-xs font-mono rounded-xl px-3 py-2 focus:outline-none focus:border-rose-500 border transition-all ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-300' 
                      : 'bg-white border-slate-250 text-slate-700'
                  }`}
                />
              </div>

              {/* Author Filter */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-mono tracking-wider uppercase block ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Author</label>
                <select
                  value={selectedAuthor}
                  onChange={(e) => setSelectedAuthor(e.target.value)}
                  className={`w-full text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-rose-500 border cursor-pointer transition-all ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-300' 
                      : 'bg-white border-slate-250 text-slate-700'
                  }`}
                >
                  <option value="All">All Authors ({Array.from(new Set(editorialPosts.map(p => p.authorName))).filter(Boolean).length})</option>
                  {Array.from(new Set(editorialPosts.map(p => p.authorName))).filter(Boolean).map(author => (
                    <option key={author} value={author}>{author}</option>
                  ))}
                </select>
              </div>

              {/* Sort By Setting */}
              <div className="space-y-1.5">
                <label className={`text-[10px] font-mono tracking-wider uppercase block ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Sort By</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className={`w-full text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-rose-500 border cursor-pointer transition-all ${
                    isDarkMode 
                      ? 'bg-slate-950 border-slate-800 text-slate-300' 
                      : 'bg-white border-slate-250 text-slate-700'
                  }`}
                >
                  <option value="recent">Most Recent (Newest)</option>
                  <option value="comments">Most Discussed (Comments)</option>
                  <option value="title">Alphabetical (A-Z)</option>
                </select>
              </div>

              {/* Summary Indicator / Reset Trigger */}
              <div className={`col-span-1 sm:col-span-2 md:col-span-4 flex flex-wrap items-center justify-between pt-4 border-t border-dashed text-xs gap-2 ${
                isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
              }`}>
                <p className="font-mono text-[11px]">
                  Showing <span className="text-rose-500 font-bold">{filteredPosts.length}</span> of {editorialPosts.length} editorial articles matching criteria.
                </p>
                {(startDate || endDate || selectedAuthor !== 'All' || sortBy !== 'recent' || searchQuery) && (
                  <button
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                      setSelectedAuthor('All');
                      setSortBy('recent');
                      setSearchQuery('');
                      setActiveCategory('All');
                      setActiveTag(null);
                    }}
                    className="text-[10px] uppercase font-mono tracking-wider text-rose-500 hover:text-rose-600 font-bold flex items-center space-x-1 border border-rose-500/20 px-2.5 py-1 rounded-lg bg-rose-500/5 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3" />
                    <span>Reset All Filters</span>
                  </button>
                )}
              </div>
            </div>
          )}



          {/* Main Grid Content: 12-column responsive layout with Blogger Right Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            <div className={`lg:col-span-8 space-y-8 ${sidebarSettings.mobilePlacement === 'top' ? 'order-2 lg:order-1' : 'order-1 lg:order-1'}`}>
              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div key={idx} className="opacity-75 bg-slate-900/10 dark:bg-white/5 border border-slate-800/15 dark:border-white/10 rounded-2xl h-80 p-5 space-y-4 flex flex-col justify-between">
                      <div className="bg-slate-300 dark:bg-slate-800 h-44 rounded-xl w-full" />
                      <div className="space-y-2">
                        <div className="bg-slate-300 dark:bg-slate-800 h-4 rounded w-3/4" />
                        <div className="bg-slate-300 dark:bg-slate-800 h-3 rounded w-full" />
                        <div className="bg-slate-300 dark:bg-slate-800 h-3 rounded w-1/2" />
                      </div>
                      <div className="pt-3 border-t border-slate-800/10 dark:border-white/5 flex justify-between">
                        <div className="bg-slate-300 dark:bg-slate-800 h-3 rounded w-24" />
                        <div className="bg-slate-300 dark:bg-slate-800 h-3 rounded w-16" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {filteredPosts.length > 0 ? (
                    filteredPosts.slice((currentPage - 1) * POSTS_PER_PAGE, currentPage * POSTS_PER_PAGE).map((post, postIndex) => {
                      const isAwardPost = post.category === 'Awards & Recognition' || Boolean(post.awardTitle || post.awardOfficialUrl);
                      return (
                      <article
                        key={post.id || post.slug || `post-card-${postIndex}`}
                        className={`group rounded-2xl overflow-hidden transition-all flex flex-col justify-between text-left border ${
                          isAwardPost
                            ? 'bg-white dark:bg-[#140a24] border-amber-500/50 dark:border-amber-400/40 hover:border-amber-400 shadow-sm hover:shadow-md'
                            : 'bg-slate-950/20 dark:bg-white/5 border-slate-800/15 dark:border-white/10 hover:border-rose-500/20'
                        }`}
                      >
                        <div className="relative h-48 bg-slate-900 flex items-center justify-center overflow-hidden">
                          <img 
                            referrerPolicy="no-referrer"
                            src={getUniquePostImage(post.title, post.category, post.featuredImage || post.imageUrl, post.content)} 
                            alt={post.imageAlt || post.title} 
                            className="w-full h-full object-contain object-center group-hover:scale-102 transition-transform duration-500 text-slate-200 text-xs p-2"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fallbackApplied) return;
                              img.dataset.fallbackApplied = '1';
                              img.src = getUniquePostImage(post.title, post.category, '', post.content);
                            }}
                          />
                          {isAwardPost ? (
                            <span className="absolute bottom-3 left-3 inline-flex items-center space-x-1.5 bg-purple-950/95 text-amber-300 border border-amber-400/45 font-semibold text-[10px] px-2.5 py-1 rounded-md uppercase tracking-wide">
                              <Award className="w-3 h-3" />
                              <span>{post.category}{post.awardYear ? ` · ${post.awardYear}` : ''}</span>
                            </span>
                          ) : (
                            <span className="absolute bottom-3 left-3 bg-slate-950/80 text-white font-semibold text-[10px] px-2 py-0.5 rounded-md uppercase">
                              {post.category}
                            </span>
                          )}
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono flex items-center flex-wrap gap-x-2.5 gap-y-1">
                              <span className="flex items-center space-x-1">
                                <Calendar className={`w-3 h-3 ${isAwardPost ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'}`} />
                                <span>{formatDate(post.publishedAt)}</span>
                              </span>
                              <span className="text-slate-400 dark:text-slate-600">•</span>
                              <span className="flex items-center space-x-1 font-semibold text-slate-700 dark:text-slate-200">
                                <Clock className={`w-3.5 h-3.5 ${isAwardPost ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'}`} />
                                <span>{Math.max(2, Math.ceil((post.content || '').replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length / 200))} min read</span>
                              </span>
                              <span className="text-slate-400 dark:text-slate-600">•</span>
                              <span className="flex items-center space-x-1" title={`${formatExactCommentCount(getPostCommentsCount(post, allComments))} comments`}>
                                <MessageSquare className={`w-3 h-3 ${isAwardPost ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'}`} />
                                <span>{formatCommentCount(getPostCommentsCount(post, allComments))} comments</span>
                              </span>
                            </p>
                            {isAwardPost && post.awardTitle && (
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-purple-900 dark:text-amber-300">
                                {post.awardTitle}
                              </p>
                            )}
                            <a 
                              href={`/blog/${encodeURIComponent(post.slug || post.id)}`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                                  e.preventDefault();
                                  const targetSlug = post.slug || post.id;
                                  setSelectedPostId(targetSlug);
                                  setTab('blog', null, targetSlug);
                                }
                              }}
                              className={`text-base font-bold font-display cursor-pointer line-clamp-2 leading-snug transition-colors block ${
                                isAwardPost
                                  ? 'text-slate-950 dark:text-white group-hover:text-purple-800 dark:group-hover:text-amber-300'
                                  : 'hover:text-rose-500'
                              }`}
                            >
                              {post.title}
                            </a>
                            <p className="text-sm md:text-[15px] font-medium line-clamp-3 leading-[1.6] text-[#374151] dark:text-slate-300">
                              {post.summary}
                            </p>
                          </div>
                          <div className={`flex items-center justify-between pt-4 border-t ${
                            isAwardPost ? 'border-amber-500/25 dark:border-amber-400/20' : 'border-slate-800/10 dark:border-white/5'
                          }`}>
                            <a 
                              href="/author/tony-odijie"
                              onClick={(e) => {
                                if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setTab('author', 'tony-odijie');
                                }
                              }}
                              className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors"
                            >
                              Tony Odijie
                            </a>
                            <a 
                              href={post.originalUrl || `/blog/${encodeURIComponent(post.slug || post.id)}`}
                              target={post.originalUrl ? "_blank" : "_self"}
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                if (!post.originalUrl && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                                  e.preventDefault();
                                  const targetSlug = post.slug || post.id;
                                  setSelectedPostId(targetSlug);
                                  setTab('blog', null, targetSlug);
                                }
                              }}
                              className={`text-xs font-bold inline-flex items-center space-x-1 hover:underline cursor-pointer ${
                                isAwardPost
                                  ? 'text-purple-900 dark:text-amber-300'
                                  : 'text-rose-500'
                              }`}
                            >
                              <span>{isAwardPost ? 'Read Full Story' : 'Read More'}</span>
                              {isAwardPost ? <ArrowRight className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                            </a>
                          </div>
                        </div>
                      </article>
                      );
                    })
                  ) : (
                    <div className="md:col-span-2 text-center py-12 space-y-2">
                      <p className="text-sm text-slate-400">{posts.length === 0 ? "No posts published yet." : "No blog posts found matching your current filters."}</p>
                      <button 
                        onClick={() => { setSearchQuery(''); setActiveCategory('All'); setActiveTag(null); }}
                        className="text-rose-500 font-mono text-xs font-bold hover:underline"
                      >
                        Clear all filters
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* PAGINATION NAVIGATION FOR 16k+ POSTS */}
              {filteredPosts.length > POSTS_PER_PAGE && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-800/20 dark:border-white/10 font-mono text-xs">
                  <div className="text-slate-500 text-[11px]">
                    Showing <span className="text-[#315BFF] dark:text-blue-400 font-bold">{Math.min(filteredPosts.length, (currentPage - 1) * POSTS_PER_PAGE + 1)}</span>–<span className="text-[#315BFF] dark:text-blue-400 font-bold">{Math.min(filteredPosts.length, currentPage * POSTS_PER_PAGE)}</span> of <span className="font-bold">{filteredPosts.length}</span> articles (Page {currentPage} of {Math.ceil(filteredPosts.length / POSTS_PER_PAGE)})
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => { setCurrentPage(1); }}
                      disabled={currentPage === 1}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-800 disabled:opacity-30 hover:bg-[#315BFF] hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                      title="First Page"
                    >
                      « First
                    </button>

                    <button
                      onClick={() => { setCurrentPage(p => Math.max(1, p - 1)); }}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-800 disabled:opacity-30 hover:bg-[#315BFF] hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      ‹ Prev
                    </button>

                    {/* Active Page Indicator */}
                    <span className="px-3 py-1.5 rounded-lg bg-[#315BFF] text-white font-bold text-xs shadow">
                      {currentPage}
                    </span>

                    <button
                      onClick={() => { setCurrentPage(p => Math.min(Math.ceil(filteredPosts.length / POSTS_PER_PAGE), p + 1)); }}
                      disabled={currentPage >= Math.ceil(filteredPosts.length / POSTS_PER_PAGE)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-800 disabled:opacity-30 hover:bg-[#315BFF] hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next ›
                    </button>

                    <button
                      onClick={() => { setCurrentPage(Math.ceil(filteredPosts.length / POSTS_PER_PAGE)); }}
                      disabled={currentPage >= Math.ceil(filteredPosts.length / POSTS_PER_PAGE)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-800 disabled:opacity-30 hover:bg-[#315BFF] hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                      title="Last Page"
                    >
                      Last »
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right sidebar listing Blogger gadgets, tag clouds and promos */}
            <div className={`lg:col-span-4 space-y-6 self-start ${sidebarSettings.mobilePlacement === 'top' ? 'order-1 lg:order-2' : 'order-2 lg:order-2'}`}>

              {/* Central Blogger Widget System */}
              <GlobalSidebar 
                pageType={searchQuery ? 'search' : activeTag ? 'tag' : activeCategory !== 'All' ? 'category' : 'blog_listing'}
                currentCategory={activeCategory !== 'All' ? activeCategory : null}
                currentTag={activeTag}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
                sticky={false}
              />

              {/* Tag Cloud */}
              <div className={`p-6 rounded-2xl text-left space-y-3 border ${
                isDarkMode 
                  ? 'bg-slate-950/20 border-slate-800/10 dark:bg-white/5 dark:border-white/10' 
                  : 'bg-white border-slate-200'
              }`}>
                <h4 className={`font-display font-bold text-sm pb-2 border-b ${
                  isDarkMode ? 'text-slate-300 border-slate-800' : 'text-slate-800 border-slate-100'
                }`}>Filter by Tag</h4>
                <div className="flex flex-wrap gap-1.5">
                  {allTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => { setActiveTag(activeTag === tag ? null : tag); }}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold transition-all ${
                        activeTag === tag
                          ? 'bg-[#315BFF] text-white'
                          : isDarkMode
                            ? 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-transparent'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
                {activeTag && (
                  <button 
                    onClick={() => setActiveTag(null)} 
                    className="text-[10px] font-mono text-rose-500 hover:underline block pt-2"
                  >
                    Reset tag filter
                  </button>
                )}
              </div>

              {/* Dynamic custom HTML / AdSense Script widget */}
              <CustomHtmlRenderer placement="sidebar" className="mt-4 border-t border-slate-800/10 dark:border-white/5 pt-4" />

            </div>

          </div>

        </div>
      )}

    </div>
  );
};
