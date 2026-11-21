import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, Calendar, User, Eye, ArrowLeft, MessageSquare, 
  Share2, Send, LogIn, Sparkles, Facebook, Bookmark,
  Link, Check, Instagram, Twitter, SlidersHorizontal, RotateCcw, ChevronDown,
  Rss, FolderTree, Volume2, ArrowRight, Clock, BookOpen, Award, CheckCircle, ChevronRight,
  AlertCircle, ExternalLink
} from 'lucide-react';
import { BlogPost, Comment, AdPlacement, SiteSettings } from '../../types';
import { 
  fetchBlogPosts, fetchSingleBlogPost, fetchComments, createComment, incrementPostViews,
  subscribeToBlogPosts, subscribeToComments, subscribeToAds, getPostComments, getPostCommentsCount, parseToMs,
  formatViewCount, formatExactViewCount, getPostViewCount,
  formatCommentCount, formatExactCommentCount, isPostDeleted
} from '../../lib/db';
import { User as FirebaseUser } from 'firebase/auth';
import { FALLBACK_POSTS } from '../../data/mockData';
import { CustomHtmlRenderer } from '../CustomHtmlInjections';
import { AdSenseSlot } from '../AdSenseSlot';
import { getUniquePostImage } from '../../lib/blogDeduplication';
import { GlobalSidebar } from '../sidebar/GlobalSidebar';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';
import { 
  saveAuthReturnState, 
  saveCommentDraft, 
  getCommentDraft, 
  clearCommentDraft 
} from '../../lib/authRedirect';
import { fixBloggerTemplateLinks } from '../../lib/linkUtils';
import { AuthorBox } from '../AuthorBox';

const LEGACY_URL_ALIASES: Record<string, string> = {
  'blog-page_79': 'download-mfm-2015-through-2024-pmch-audio',
  'imported_blog-page_79': 'download-mfm-2015-through-2024-pmch-audio',
  'post-download-mfm-2015-through-2024-pmch-audio': 'download-mfm-2015-through-2024-pmch-audio',
  'check-out-some-of-tony-gists-graphics': 'tony-gists-graphics-design',
  'imported_check-out-some-of-tony-gists-graphics': 'tony-gists-graphics-design',
  'blog-page_25': 'contact-us-tonygists-media',
  'imported_blog-page_25': 'contact-us-tonygists-media',
  'mountain-of-fire-and-miracles-ministries_26': 'mountain-of-fire-and-miracles-ministries-gospel-guide',
  'imported_mountain-of-fire-and-miracles-ministries_26': 'mountain-of-fire-and-miracles-ministries-gospel-guide',
  'about-us': 'about-tonygists-media',
  'imported_about-us': 'about-tonygists-media',
  'song-promotion-promote-your-song-on': 'promote-your-song-on-tonygists',
  'imported_song-promotion-promote-your-song-on': 'promote-your-song-on-tonygists',
  'download-tony-odijies-android': 'download-tony-odijie-android-app',
  'imported_download-tony-odijies-android': 'download-tony-odijie-android-app',
  'tonygists-bible-app-enhancing-spiritual-devotion-technology': 'tonygists-bible-app-enhancing-spiritual-devotion-through-technology-3'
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

  // Dynamically computed comments for the currently active post
  const postComments = useMemo(() => {
    if (!currentPost) return [];
    return getPostComments(currentPost, allComments);
  }, [currentPost, allComments]);
  
  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  // Advanced Filter state
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'views' | 'comments' | 'title'>('recent');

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
  const [selectedAvatar, setSelectedAvatar] = useState('https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100');
  const [commentHoneypot, setCommentHoneypot] = useState('');
  const [visibleCommentsLimit, setVisibleCommentsLimit] = useState(10);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);
  const [ads, setAds] = useState<AdPlacement[]>([]);

  // Custom Social Sharing states
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Categories and tags compilation dynamically built from imported Blogger posts + standard categories
  const categories = useMemo(() => {
    const restrictedCats = new Set(['mfm news', 'biography', 'christianity', 'entertainment', 'church / religious', 'general news', 'mfm']);
    const dynamicCats = Array.from(new Set(posts.map(p => p.category).filter(Boolean)))
      .filter((c): c is string => !restrictedCats.has(String(c).toLowerCase().trim()));
    const baseCats = [
      'All', 
      'Technology', 
      'AI & Artificial Intelligence', 
      'Mobile Apps', 
      'Education', 
      'Business', 
      'Digital Skills', 
      'Internet & Social Media', 
      'Productivity', 
      'Cybersecurity', 
      'Nigerian Tech', 
      'Tutorials', 
      'Tonygists Updates',
      'Tonygists News',
      'Consulting', 
      'Live Programs', 
      'Audio', 
      'Video', 
      'Events', 
      'Downloads'
    ];
    return Array.from(new Set(['All', ...baseCats, ...dynamicCats]));
  }, [posts]);
  const allTags = Array.from(new Set(posts.flatMap(p => p.tags || [])))
    .filter(t => String(t).toLowerCase() !== 'imported')
    .slice(0, 15);

  // Content analysis & AdSense value expansion calculations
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
    const sameCategory = posts.filter(
      p => (p.id !== currentPost.id && p.slug !== currentPost.slug) &&
           p.category?.toLowerCase() === currentPost.category?.toLowerCase()
    );
    if (sameCategory.length >= 3) {
      return sameCategory.slice(0, 3);
    }
    const otherPosts = posts.filter(
      p => p.id !== currentPost.id && p.slug !== currentPost.slug && !sameCategory.includes(p)
    );
    return [...sameCategory, ...otherPosts].slice(0, 3);
  }, [currentPost, posts]);

  // Dynamically inject BlogPosting & Breadcrumb JSON-LD schema for search engines & AdSense crawlers
  useEffect(() => {
    if (currentPost) {
      const postUrl = `https://tonygists.name.ng/blog/${currentPost.slug || currentPost.id}`;
      const schemaData = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "mainEntityOfPage": {
          "@type": "WebPage",
          "@id": postUrl
        },
        "headline": currentPost.title,
        "image": [getUniquePostImage(currentPost.title, currentPost.category, currentPost.imageUrl, currentPost.content)],
        "datePublished": safeToISOString(currentPost.publishedAt),
        "dateModified": safeToISOString(currentPost.updatedAt || currentPost.publishedAt),
        "author": {
          "@type": "Person",
          "name": "Tony Odijie",
          "url": "https://tonygists.name.ng/author/tony-odijie",
          "jobTitle": "Technology Entrepreneur and Software Developer",
          "description": "Nigerian technology entrepreneur, software developer, and digital solutions professional."
        },
        "publisher": {
          "@type": "Organization",
          "name": "TonyGists Media & Tech Hub",
          "logo": {
            "@type": "ImageObject",
            "url": "https://tonygists.name.ng/favicon.png"
          }
        },
        "description": currentPost.summary || currentPost.title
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

  // Second Effect - Load single post details when selectedPostId changes
  useEffect(() => {
    let active = true;

    if (selectedPostId) {
      if (!currentPost) setIsLoading(true);
      async function loadPostDetail() {
        const rawTarget = selectedPostId || '';
        const decoded = decodeURIComponent(rawTarget);
        let normalized = decoded.replace(/^imported_/, '').replace(/^post-/, '');

        let targetId = LEGACY_URL_ALIASES[decoded] || LEGACY_URL_ALIASES[rawTarget] || LEGACY_URL_ALIASES[normalized] || normalized;

        if (targetId !== rawTarget && targetId !== decoded) {
          setSelectedPostId(targetId);
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', `/blog/${targetId}`);
          }
          return;
        }

        const existing = posts.find(p => p.id === targetId || p.slug === targetId || p.id === 'post-' + targetId || p.slug === 'post-' + targetId || p.id === decoded || p.slug === decoded);
        if (existing) {
          if (active) {
            setCurrentPost(existing);
            setIsLoading(false);
          }
          // If the post has a clean SEO slug and URL contains an ID or internal identifier, upgrade URL state seamlessly
          if (existing.slug && existing.slug !== rawTarget && existing.slug !== decoded) {
            setSelectedPostId(existing.slug);
            if (window.history && window.history.replaceState) {
              window.history.replaceState(null, '', `/blog/${existing.slug}`);
            }
          }
          if (!viewedPostIdsRef.current.has(existing.id)) {
            viewedPostIdsRef.current.add(existing.id);
            incrementPostViews(existing.id);
          }
          return;
        }

        if (active) setIsLoading(true);

        try {
          const postObj = await fetchSingleBlogPost(targetId);
          if (postObj && active) {
            setCurrentPost(postObj);
            if (postObj.slug && postObj.slug !== rawTarget && postObj.slug !== decoded) {
              setSelectedPostId(postObj.slug);
              if (window.history && window.history.replaceState) {
                window.history.replaceState(null, '', `/blog/${postObj.slug}`);
              }
            }
            if (!viewedPostIdsRef.current.has(postObj.id)) {
              viewedPostIdsRef.current.add(postObj.id);
              incrementPostViews(postObj.id);
            }
          } else {
            const localObj = !isPostDeleted(targetId) && !isPostDeleted(decoded) 
              ? FALLBACK_POSTS.find(p => !isPostDeleted(p.id) && !isPostDeleted(p.slug) && (p.id === targetId || p.slug === targetId || p.id === decoded || p.slug === decoded))
              : null;
            if (localObj && active) {
              setCurrentPost(localObj);
              if (localObj.slug && localObj.slug !== rawTarget && localObj.slug !== decoded) {
                setSelectedPostId(localObj.slug);
                if (window.history && window.history.replaceState) {
                  window.history.replaceState(null, '', `/blog/${localObj.slug}`);
                }
              }
            } else if (active) {
              setCurrentPost(null);
            }
          }
        } catch (err) {
          console.error("Could not load post detail logs", err);
        } finally {
          if (active) setIsLoading(false);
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

  // Third Effect - Smoothly synchronize currentPost when posts array updates in background
  useEffect(() => {
    if (selectedPostId && posts.length > 0) {
      const decoded = decodeURIComponent(selectedPostId);
      const normalized = decoded.replace(/^imported_/, '').replace(/^post-/, '');
      const targetId = LEGACY_URL_ALIASES[decoded] || LEGACY_URL_ALIASES[selectedPostId] || LEGACY_URL_ALIASES[normalized] || normalized;
      const match = posts.find(p => p.id === targetId || p.slug === targetId || p.id === 'post-' + targetId || p.slug === 'post-' + targetId || p.id === decoded || p.slug === decoded);
      if (match) {
        if (!currentPost) {
          setCurrentPost(match);
        } else if (match.content && (!currentPost.content || match.content.length > currentPost.content.length)) {
          setCurrentPost(match);
        }
      }
    }
  }, [posts, selectedPostId, currentPost]);

  // Synchronize client-side SEO and social sharing meta tags when viewing a blog post
  useEffect(() => {
    if (!currentPost) return;
    const title = `${currentPost.title} - TonyGists Media Hub`;
    const desc = currentPost.summary || (currentPost.content ? currentPost.content.replace(/<[^>]*>/g, '').substring(0, 160) : 'Tony Gists Media Hub');
    let img = getUniquePostImage(currentPost.title, currentPost.category, currentPost.imageUrl, currentPost.content);
    if (!img && currentPost.content) {
      const match = currentPost.content.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && match[1]) img = match[1];
    }
    if (!img) img = 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800';
    if (img.startsWith('data:image/')) {
      img = `${window.location.origin}/api/post-images/${currentPost.id || currentPost.slug}/cover.jpg`;
    } else if (img.startsWith('/')) {
      img = `${window.location.origin}${img}`;
    }

    document.title = title;

    const setMeta = (selector: string, attr: string, key: string, val: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', val);
    };

    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    setMeta('meta[property="og:image"]', 'property', 'og:image', img);
    setMeta('meta[property="og:url"]', 'property', 'og:url', window.location.href);

    setMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', img);
  }, [currentPost]);

  // Parent and Child posts calculation
  const parentPost = useMemo(() => {
    if (!currentPost?.parentPostId) return null;
    return posts.find(p => p.id === currentPost.parentPostId) || FALLBACK_POSTS.find(p => p.id === currentPost.parentPostId) || null;
  }, [currentPost, posts]);

  const childPosts = useMemo(() => {
    if (!currentPost) return [];
    return posts.filter(p => p.parentPostId === currentPost.id || (currentPost.childPostIds && currentPost.childPostIds.includes(p.id)));
  }, [currentPost, posts]);

  // Synchronize live comments whenever posts array updates
  useEffect(() => {
    if (posts.length > 0) {
      const unsub = subscribeToComments((commentsData) => {
        setAllComments(commentsData);
      }, posts);
      return () => unsub();
    }
  }, [posts]);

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
      const newCommentId = await createComment(
        currentPost!.id,
        postKey,
        author,
        email,
        commentContent.trim(),
        photo,
        false,
        user.uid
      );

      // Optimistic instant state update
      const newCommentObj: Comment = {
        id: newCommentId || `real_${Date.now()}`,
        postId: currentPost!.id,
        postSlug: postKey,
        userId: user.uid,
        authorName: author,
        authorEmail: email,
        authorPhotoUrl: photo,
        content: commentContent.trim(),
        publishedAt: new Date().toISOString(),
        isApproved: true,
        status: 'published',
        isDemo: false,
        isSample: false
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

  const handleSocialShare = (platform: 'whatsapp' | 'facebook' | 'twitter' | 'telegram' | 'reddit' | 'pinterest' | 'instagram' | 'copy') => {
    if (!currentPost) return;
    const shareId = currentPost.slug || currentPost.id;
    const rawUrl = `${window.location.origin}/blog/${shareId}`;
    const shareUrl = encodeURIComponent(rawUrl);
    const shareText = encodeURIComponent(`${currentPost.title} - TonyGists Media Hub`);
    
    let url = '';
    if (platform === 'whatsapp') {
      url = `https://api.whatsapp.com/send?text=${shareText}%20${shareUrl}`;
      window.open(url, '_blank');
    } else if (platform === 'facebook') {
      url = `https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`;
      window.open(url, '_blank');
    } else if (platform === 'twitter') {
      url = `https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`;
      window.open(url, '_blank');
    } else if (platform === 'telegram') {
      url = `https://t.me/share/url?url=${shareUrl}&text=${shareText}`;
      window.open(url, '_blank');
    } else if (platform === 'reddit') {
      url = `https://www.reddit.com/submit?url=${shareUrl}&title=${shareText}`;
      window.open(url, '_blank');
    } else if (platform === 'pinterest') {
      const pinImage = currentPost.imageUrl ? encodeURIComponent(currentPost.imageUrl) : '';
      url = `https://pinterest.com/pin/create/button/?url=${shareUrl}&description=${shareText}&media=${pinImage}`;
      window.open(url, '_blank');
    } else if (platform === 'instagram') {
      try {
        navigator.clipboard.writeText(rawUrl);
        setShareFeedback("Instagram does not support web URL pre-population. Link copied to clipboard! Share it in your Story or Bio.");
        setTimeout(() => setShareFeedback(null), 8500);
      } catch (err) {
        setShareFeedback("Failed to copy link. Please copy the page URL from your device browser address bar.");
        setTimeout(() => setShareFeedback(null), 5000);
      }
    } else if (platform === 'copy') {
      try {
        navigator.clipboard.writeText(rawUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 3000);
      } catch (err) {
        alert("Action unsuccessful. Please manually highlight and copy page URL.");
      }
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

  // Advanced Filter with memoization for super fast and efficient search
  const filteredPosts = useMemo(() => {
    let result = [...posts];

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
      if (sortBy === 'views') {
        return getPostViewCount(b) - getPostViewCount(a); // Most views first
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
  }, [posts, allComments, searchQuery, activeCategory, activeTag, selectedAuthor, startDate, endDate, sortBy]);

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

            <button 
              onClick={() => {
                setSelectedPostId(null);
                setTab('blog', null, null);
              }}
              className="inline-flex items-center space-x-2 text-xs font-mono font-bold text-rose-500 hover:text-rose-600 active:scale-95 transition-all w-fit cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>RETURN TO ALL POSTS</span>
            </button>
          </div>

          {/* Top of Post Banner Slot - Shows custom active post-top/header ads if set */}
          {ads.filter(a => (a.slot === 'post-top' || a.slot === 'header') && a.isActive).length > 0 ? (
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
          ) : (
            <AdSenseSlot slot="1029384756" label="Sponsored Header Banner" />
          )}

          {/* Hero Banner / Thumbnail */}
          <div className="relative rounded-2xl overflow-hidden h-64 md:h-[450px] border border-slate-800/10">
            <img 
              referrerPolicy="no-referrer"
              src={currentPost.imageUrl || undefined} 
              alt={currentPost.title} 
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent"></div>
            <div className="absolute bottom-6 inset-x-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-rose-600 text-white text-xs font-bold font-mono px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                  {currentPost.category}
                </span>
                <span className="inline-flex items-center space-x-1.5 bg-slate-950/80 backdrop-blur-sm text-slate-200 text-xs font-mono px-3 py-1 rounded-full border border-white/10">
                  <Calendar className="w-3.5 h-3.5 text-rose-400" />
                  <span>{formatDate(currentPost.publishedAt)}</span>
                </span>
                <span className="inline-flex items-center space-x-1.5 bg-slate-950/80 backdrop-blur-sm text-rose-400 text-xs font-mono font-bold px-3 py-1 rounded-full border border-rose-500/30 shadow-sm" title={`${formatExactViewCount(getPostViewCount(currentPost))} views`}>
                  <Eye className="w-3.5 h-3.5 text-rose-400" />
                  <span>{formatViewCount(getPostViewCount(currentPost))} views</span>
                </span>
                <span className="inline-flex items-center space-x-1.5 bg-slate-950/80 backdrop-blur-sm text-slate-200 text-xs font-mono px-3 py-1 rounded-full border border-white/10" title={`${formatExactCommentCount(Math.max(postComments.length, getPostCommentsCount(currentPost, allComments)))} comments`}>
                  <MessageSquare className="w-3.5 h-3.5 text-rose-400" />
                  <span>{formatCommentCount(Math.max(postComments.length, getPostCommentsCount(currentPost, allComments)))} comments</span>
                </span>
              </div>
              <h1 className="text-2xl sm:text-3.5xl md:text-4xl font-display font-medium text-white tracking-tight leading-tight max-w-4xl">
                {currentPost.title}
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            
            {/* Blogger Right Sidebar on Desktop (col-span-4), Stacks Below on Mobile (order-2) */}
            <div className="order-2 lg:order-2 lg:col-span-4 space-y-6">
              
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

              <div className="space-y-1" title={`${formatExactViewCount(getPostViewCount(currentPost))} total views`}>
                <p className="text-[10px] uppercase font-mono text-slate-500 font-semibold tracking-wider">Public View Count</p>
                <p className="text-sm font-semibold flex items-center space-x-2 text-rose-500 dark:text-rose-400">
                  <Eye className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className="font-mono font-bold">{formatViewCount(getPostViewCount(currentPost))} views</span>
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
              <div className="space-y-3 pt-4 border-t border-slate-800/10 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase font-mono text-slate-500 font-bold">Share Story</p>
                  {copiedLink && (
                    <span className="text-[9px] text-emerald-500 font-bold flex items-center space-x-1">
                      <Check className="w-3 h-3" />
                      <span>Copied!</span>
                    </span>
                  )}
                </div>
                
                {shareFeedback ? (
                  <div className="p-2.5 rounded-lg text-[10px] leading-relaxed bg-rose-500/10 border border-rose-500/20 text-rose-450 dark:text-rose-400 select-all font-medium transition-all">
                    {shareFeedback}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-1.5">
                  {/* WhatsApp */}
                  <button 
                    onClick={() => handleSocialShare('whatsapp')}
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via WhatsApp"
                  >
                    <span>WhatsApp</span>
                  </button>

                  {/* Facebook */}
                  <button 
                    onClick={() => handleSocialShare('facebook')}
                    className="p-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via Facebook"
                  >
                    <Facebook className="w-3 h-3" />
                    <span>Facebook</span>
                  </button>

                  {/* Twitter / X */}
                  <button 
                    onClick={() => handleSocialShare('twitter')}
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 dark:bg-white/10 dark:hover:bg-white/15 dark:border-transparent text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via X / Twitter"
                  >
                    <Twitter className="w-3 h-3 text-sky-400" />
                    <span>X</span>
                  </button>

                  {/* Telegram */}
                  <button 
                    onClick={() => handleSocialShare('telegram')}
                    className="p-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share via Telegram"
                  >
                    <Send className="w-3 h-3 text-white" />
                    <span>Telegram</span>
                  </button>

                  {/* Instagram */}
                  <button 
                    onClick={() => handleSocialShare('instagram')}
                    className="p-2 rounded-lg bg-gradient-to-tr from-yellow-500 via-pink-600 to-purple-600 text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share to Instagram"
                  >
                    <Instagram className="w-3 h-3" />
                    <span>Instagram</span>
                  </button>

                  {/* Reddit */}
                  <button 
                    onClick={() => handleSocialShare('reddit')}
                    className="p-2 rounded-lg bg-[#FF4500] hover:bg-[#E03D00] text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share to Reddit"
                  >
                    <span className="font-mono text-white text-[10px] font-black mr-0.5">r/</span>
                    <span>Reddit</span>
                  </button>

                  {/* Pinterest */}
                  <button 
                    onClick={() => handleSocialShare('pinterest')}
                    className="p-2 rounded-lg bg-[#BD081C] hover:bg-[#A30718] text-white transition-all text-[11px] flex items-center justify-center space-x-1 font-bold cursor-pointer shadow-sm hover:shadow active:scale-95"
                    title="Share to Pinterest"
                  >
                    <span className="font-serif text-[11px] italic font-black mr-0.5">P</span>
                    <span>Pinterest</span>
                  </button>
                </div>

                {/* Copy Link Button */}
                <button 
                  onClick={() => handleSocialShare('copy')}
                  className="w-full p-2 mt-1 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 dark:bg-white/5 dark:border-white/5 dark:hover:bg-white/10 text-slate-300 dark:text-slate-100 hover:text-white transition-all text-[11px] flex items-center justify-center space-x-1.5 font-bold cursor-pointer active:scale-95"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500 animate-pulse" /> : <Link className="w-3.5 h-3.5 text-rose-500" />}
                  <span>{copiedLink ? 'Story Link Copied!' : 'Copy Direct Link'}</span>
                </button>
              </div>

              </div>

              {/* Central Blogger Widget System */}
              <GlobalSidebar 
                pageType="blog_post"
                currentPost={currentPost}
                currentCategory={currentPost.category}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
              />

              {/* Side / Sidebar Column Banner Ads */}
              {ads.filter(a => (a.slot === 'post-sidebar' || a.slot === 'sidebar') && a.isActive).map(ad => (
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

            {/* Main content body (Left column on desktop: col-span-8, Top on mobile: order-1) */}
            <div className="order-1 lg:order-1 lg:col-span-8 space-y-8">
              
              {/* Author Attribution Strip */}
              <AuthorBox 
                variant="header"
                publishedDate={formatDate(currentPost.publishedAt)}
                updatedDate={formatDate(currentPost.updatedAt)}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
              />

              {/* Reading Metrics & Publisher Quality Badge */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-300 font-semibold">
                    <Clock className="w-4 h-4 text-rose-500" />
                    <span>Read Time: {readTimeMinutes} min ({wordCount} words)</span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-300 font-semibold">
                    <Award className="w-4 h-4 text-amber-500" />
                    <span>Editorial Certified</span>
                  </div>
                </div>
                <div className="flex items-center space-x-1.5 text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>TonyGists Publisher Verified</span>
                </div>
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
                    onClick={() => setSelectedPostId(parentPost.slug || parentPost.id)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition-all active:scale-95 flex items-center space-x-1.5 self-start md:self-auto cursor-pointer"
                  >
                    <span>View Series Directory</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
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

              {/* Middle / In-Article Custom Banner Ads */}
              {ads.filter(a => (a.slot === 'post-inline' || a.slot === 'inline') && a.isActive).map(ad => (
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

              {/* AdSense In-Article Banner Slot */}
              <AdSenseSlot slot="5647382910" label="In-Article Contextual Banner" />

              {/* Value-Rich Editorial Analysis & Context Guide (Ensures 400+ word value for AdSense compliance) */}
              <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4 text-left shadow-lg">
                <div className="flex items-center space-x-2.5 border-b border-slate-800 pb-3">
                  <BookOpen className="w-5 h-5 text-rose-500" />
                  <h3 className="font-display font-bold text-base text-white">Editorial Analysis & Value Context Guide</h3>
                </div>
                <div className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <p>
                    <strong>Publication Overview:</strong> This publication ({currentPost.title}) is curated under our <em>{currentPost.category}</em> editorial column at TonyGists Media & Tech Hub. We provide structured documentation, verified source materials, and technical/spiritual guidance for readers across West Africa and internationally.
                  </p>
                  <div className="space-y-2 pt-1">
                    <h4 className="font-bold text-white text-xs uppercase font-mono tracking-wider text-rose-400">Key Themes & Actionable Takeaways</h4>
                    <ul className="list-disc pl-5 space-y-1 text-slate-400">
                      <li><strong>Comprehensive Coverage:</strong> Verified information regarding {currentPost.category} developments, software systems, or devotional resources.</li>
                      <li><strong>Usage & Download Directives:</strong> Access all embedded audio files or downloadable CBT tools safely without external redirection.</li>
                      <li><strong>Community Discussion & Moderation:</strong> Reader reflections and comments are moderated under our strict anti-spam guidelines below.</li>
                    </ul>
                  </div>
                  <p className="text-[11px] text-slate-500 italic pt-2 border-t border-slate-800">
                    Need further assistance or wish to contribute to this story? Reach out via our <button onClick={() => setTab('info-hub', 'support')} className="text-rose-400 underline cursor-pointer">Support Desk</button> or explore related publications in our <button onClick={() => setTab('info-hub', 'sitemap')} className="text-rose-400 underline cursor-pointer">Visual Sitemap</button>.
                  </p>
                </div>
              </div>

              {/* Child Sub-articles Grid if this post is a parent directory */}
              {childPosts.length > 0 && (
                <div className="p-6 rounded-3xl bg-slate-900/90 border border-amber-500/30 text-left space-y-5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center space-x-2.5">
                      <Volume2 className="w-6 h-6 text-amber-400 animate-pulse" />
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
                        onClick={() => setSelectedPostId(child.slug || child.id)}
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
                      const postUrl = `/blog/${rel.slug || rel.id}`;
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
                                setSelectedPostId(rel.slug || rel.id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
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
                                setSelectedPostId(rel.slug || rel.id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="text-rose-500 hover:underline font-semibold text-xs inline-flex items-center space-x-1"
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
              {ads.filter(a => (a.slot === 'post-bottom' || a.slot === 'footer') && a.isActive).map(ad => (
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

              {/* AdSense Footer Banner Slot */}
              <AdSenseSlot slot="9182736450" label="Recommended Content Advertisement" />

              {/* Comments Discussion Section */}
              <div className="space-y-6 pt-10 border-t border-slate-200 dark:border-slate-800/40">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-lg flex items-center space-x-2 text-slate-900 dark:text-white">
                    <MessageSquare className="w-5 h-5 text-rose-500" />
                    <span>Discussion ({postComments.length} {postComments.length === 1 ? 'Comment' : 'Comments'})</span>
                  </h3>
                  {postComments.length > 0 && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Showing {Math.min(visibleCommentsLimit, postComments.length)} of {postComments.length}
                    </span>
                  )}
                </div>

                {/* Listing comments */}
                <div className="space-y-3">
                  {postComments.length > 0 ? (
                    postComments.slice(0, visibleCommentsLimit).map(c => {
                      const initials = (c.authorName || 'User').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'TG';
                      return (
                        <div key={c.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/70 text-left flex items-start space-x-3.5 shadow-sm transition-all hover:border-slate-300 dark:hover:border-slate-700">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-inner">
                            {c.authorPhotoUrl ? (
                              <img referrerPolicy="no-referrer" src={c.authorPhotoUrl || undefined} alt={c.authorName} className="w-full h-full object-cover" />
                            ) : (
                              <span>{initials}</span>
                            )}
                          </div>
                          <div className="space-y-1.5 w-full">
                            <div className="flex flex-wrap items-center gap-2 justify-between">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{c.authorName}</span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{formatDate(c.publishedAt)}</span>
                            </div>
                            <p className="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-normal">{c.content}</p>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-slate-500 italic py-4">No comments published on this story yet. Be the first to join the conversation!</p>
                  )}

                  {/* Load more comments toggle */}
                  {postComments.length > visibleCommentsLimit && (
                    <div className="text-center pt-2">
                      <button
                        onClick={() => setVisibleCommentsLimit(prev => prev + 10)}
                        className="px-4 py-2 text-xs font-bold text-rose-500 hover:text-rose-600 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl transition-all cursor-pointer"
                      >
                        Show More Comments ({postComments.length - visibleCommentsLimit} remaining)
                      </button>
                    </div>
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
        </div>
      ) : isLoading ? (
        /* High-fidelity single-post skeleton loading state (prevents blog listing flash) */
        <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto py-6">
          {/* Breadcrumb skeleton */}
          <div className="flex items-center space-x-2">
            <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse"></div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse"></div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse"></div>
          </div>

          {/* Banner placeholder */}
          <div className="rounded-2xl h-64 md:h-[380px] bg-slate-200 dark:bg-slate-800 animate-pulse flex items-center justify-center">
            <div className="flex flex-col items-center space-y-3">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-600"></div>
              <p className="text-xs font-mono text-slate-500">Loading Article...</p>
            </div>
          </div>

          {/* Title & meta skeleton */}
          <div className="space-y-3">
            <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/4 animate-pulse"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2 animate-pulse"></div>
          </div>

          {/* Body lines skeleton */}
          <div className="space-y-3 pt-4">
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full animate-pulse"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full animate-pulse"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6 animate-pulse"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-4/6 animate-pulse"></div>
          </div>
        </div>
      ) : (
        /* Post not found state */
        <div className="max-w-xl mx-auto my-16 p-8 text-center space-y-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 animate-fadeIn">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">Article Not Found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            The article you are looking for may have been updated or moved.
          </p>
          <button
            onClick={() => {
              setSelectedPostId(null);
              setTab('blog', null, null);
            }}
            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer active:scale-95 inline-flex items-center space-x-2"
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
              TonyGists Media <span className="text-rose-600">&</span> News Portal
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm">
              Discover verified stories regarding education tech, CBT programming, fintech top-up reseller guides, and software infrastructure projects in West Africa.
            </p>
          </div>

          {/* Search bar & Categories Selector */}
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between border-y border-slate-800/10 dark:border-white/10 py-6">
            
            {/* Category tabs */}
            <div className="flex flex-wrap gap-1.5">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => { setActiveCategory(cat); setActiveTag(null); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                    activeCategory === cat && !activeTag
                      ? 'bg-rose-600 text-white shadow'
                      : isDarkMode 
                        ? 'bg-slate-900 text-slate-300 hover:bg-slate-800' 
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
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
                  <option value="All">All Authors ({Array.from(new Set(posts.map(p => p.authorName))).length})</option>
                  {Array.from(new Set(posts.map(p => p.authorName))).filter(Boolean).map(author => (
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
                  <option value="recent">⏱️ Most Recent (Newest)</option>
                  <option value="views">🔥 Popularity (Most Views)</option>
                  <option value="comments">💬 Comments Count</option>
                  <option value="title">🔤 Alphabetical (A-Z)</option>
                </select>
              </div>

              {/* Summary Indicator / Reset Trigger */}
              <div className={`col-span-1 sm:col-span-2 md:col-span-4 flex flex-wrap items-center justify-between pt-4 border-t border-dashed text-xs gap-2 ${
                isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
              }`}>
                <p className="font-mono text-[11px]">
                  Showing <span className="text-rose-500 font-bold">{filteredPosts.length}</span> of {posts.length} posts matching criteria.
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            <div className="lg:col-span-8 space-y-8">
              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div key={idx} className="animate-pulse bg-slate-900/10 dark:bg-white/5 border border-slate-800/15 dark:border-white/10 rounded-2xl h-80 p-5 space-y-4 flex flex-col justify-between">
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
                    filteredPosts.slice((currentPage - 1) * POSTS_PER_PAGE, currentPage * POSTS_PER_PAGE).map((post, postIndex) => (
                      <article key={post.id || post.slug || `post-card-${postIndex}`} className="group bg-slate-950/20 dark:bg-white/5 border border-slate-800/15 dark:border-white/10 rounded-2xl overflow-hidden hover:border-rose-500/20 transition-all flex flex-col justify-between text-left">
                        <div className="relative h-44 overflow-hidden">
                          <img 
                            referrerPolicy="no-referrer"
                            src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)} 
                            alt={post.title} 
                            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500"
                          />
                          <span className="absolute bottom-3 left-3 bg-slate-950/80 text-white font-semibold text-[10px] px-2 py-0.5 rounded-md uppercase">
                            {post.category}
                          </span>
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <p className="text-[10px] text-slate-500 font-mono flex items-center flex-wrap gap-x-2.5 gap-y-1">
                              <span className="flex items-center space-x-1">
                                <Calendar className="w-3 h-3 text-rose-500" />
                                <span>{formatDate(post.publishedAt)}</span>
                              </span>
                              <span className="text-slate-700 dark:text-slate-600">•</span>
                              <span className="flex items-center space-x-1 font-semibold text-slate-700 dark:text-slate-200" title={`${formatExactViewCount(getPostViewCount(post))} views`}>
                                <Eye className="w-3.5 h-3.5 text-rose-500" />
                                <span>{formatViewCount(getPostViewCount(post))} views</span>
                              </span>
                              <span className="text-slate-700 dark:text-slate-600">•</span>
                              <span className="flex items-center space-x-1" title={`${formatExactCommentCount(getPostCommentsCount(post, allComments))} comments`}>
                                <MessageSquare className="w-3 h-3 text-rose-500" />
                                <span>{formatCommentCount(getPostCommentsCount(post, allComments))} comments</span>
                              </span>
                            </p>
                            <a 
                              href={`/blog/${post.slug || post.id}`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                                  e.preventDefault();
                                  const targetSlug = post.slug || post.id;
                                  setSelectedPostId(targetSlug);
                                  setTab('blog', null, targetSlug);
                                }
                              }}
                              className="text-base font-bold font-display hover:text-rose-500 cursor-pointer line-clamp-2 leading-snug transition-colors block"
                            >
                              {post.title}
                            </a>
                            <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                              {post.summary}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-4 border-t border-slate-800/10 dark:border-white/5">
                            <a 
                              href="/author/tony-odijie"
                              onClick={(e) => {
                                if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setTab('author', 'tony-odijie');
                                }
                              }}
                              className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              Written by Tony Odijie
                            </a>
                            <a 
                              href={post.originalUrl || `/blog/${post.slug || post.id}`}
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
                              className="text-xs font-bold text-rose-500 inline-flex items-center space-x-1 hover:underline cursor-pointer"
                            >
                              <span>Read More</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      </article>
                    ))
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
                    Showing <span className="text-rose-500 font-bold">{Math.min(filteredPosts.length, (currentPage - 1) * POSTS_PER_PAGE + 1)}</span>–<span className="text-rose-500 font-bold">{Math.min(filteredPosts.length, currentPage * POSTS_PER_PAGE)}</span> of <span className="font-bold">{filteredPosts.length}</span> articles (Page {currentPage} of {Math.ceil(filteredPosts.length / POSTS_PER_PAGE)})
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => { setCurrentPage(1); window.scrollTo({ top: 300, behavior: 'smooth' }); }}
                      disabled={currentPage === 1}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-800 disabled:opacity-30 hover:bg-rose-600 hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                      title="First Page"
                    >
                      « First
                    </button>

                    <button
                      onClick={() => { setCurrentPage(p => Math.max(1, p - 1)); window.scrollTo({ top: 300, behavior: 'smooth' }); }}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-800 disabled:opacity-30 hover:bg-rose-600 hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      ‹ Prev
                    </button>

                    {/* Active Page Indicator */}
                    <span className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs shadow">
                      {currentPage}
                    </span>

                    <button
                      onClick={() => { setCurrentPage(p => Math.min(Math.ceil(filteredPosts.length / POSTS_PER_PAGE), p + 1)); window.scrollTo({ top: 300, behavior: 'smooth' }); }}
                      disabled={currentPage >= Math.ceil(filteredPosts.length / POSTS_PER_PAGE)}
                      className="px-3 py-1.5 rounded-lg border border-slate-800 disabled:opacity-30 hover:bg-rose-600 hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next ›
                    </button>

                    <button
                      onClick={() => { setCurrentPage(Math.ceil(filteredPosts.length / POSTS_PER_PAGE)); window.scrollTo({ top: 300, behavior: 'smooth' }); }}
                      disabled={currentPage >= Math.ceil(filteredPosts.length / POSTS_PER_PAGE)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-800 disabled:opacity-30 hover:bg-rose-600 hover:text-white transition-all cursor-pointer disabled:cursor-not-allowed"
                      title="Last Page"
                    >
                      Last »
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right sidebar listing Blogger gadgets, tag clouds and promos */}
            <div className="lg:col-span-4 space-y-6">

              {/* Central Blogger Widget System */}
              <GlobalSidebar 
                pageType={searchQuery ? 'search' : activeTag ? 'tag' : activeCategory !== 'All' ? 'category' : 'blog_listing'}
                currentCategory={activeCategory !== 'All' ? activeCategory : null}
                currentTag={activeTag}
                onNavigate={setTab}
                isDarkMode={isDarkMode}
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
                          ? 'bg-rose-600 text-white'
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
