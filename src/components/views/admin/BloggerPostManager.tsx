import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Globe,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Eye,
  ExternalLink,
  Copy,
  Check,
  Calendar,
  Clock,
  Layers,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileText,
  AlertCircle,
  FileEdit,
  Trash2,
  ChevronDown,
  CheckSquare,
  Square,
  MinusSquare,
  AlertTriangle,
  FolderOpen,
  Filter,
  Sparkles,
  FolderKanban
} from 'lucide-react';
import { BlogPost } from '../../../types';
import {
  fetchAdminBloggerPostsDetailed,
  updateBlogPostPublishStatus,
  bulkUpdateBlogPostStatus,
  bulkDeleteBlogPosts,
  deleteBlogPost,
  isBlogspotPost,
  deleteAllBlogspotPosts,
  draftAllBlogspotPosts,
  publishAllBlogspotPosts,
  fetchAdminApi,
  emitBlogPostsUpdated
} from '../../../lib/db';
import { deduplicateBlogPosts } from '../../../lib/blogDeduplication';
import {
  getCanonicalPostStatus,
  resolvePostUrls,
  formatWatDateTime,
  getPostTimestampMs,
  TONYGISTS_PUBLIC_ORIGIN
} from '../../../lib/blogPublishing';
import { deriveMeaningfulTitleFromContent, isPlaceholderTitle } from '../../../lib/postTitleGenerator';
import { AiBlogGeneratorModal } from './AiBlogGeneratorModal';

interface BloggerPostManagerProps {
  isDarkMode?: boolean;
  onRefreshPosts?: () => void;
  onOpenCreatePost?: () => void;
  onOpenPostTemplate?: () => void;
}

type TargetStatus = 'published' | 'draft' | 'unpublished' | 'deleted';

export const BloggerPostManager: React.FC<BloggerPostManagerProps> = ({
  isDarkMode = true,
  onRefreshPosts,
  onOpenCreatePost,
  onOpenPostTemplate
}) => {
  // 1. Data States
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPartialLoad, setIsPartialLoad] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString());
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // 2. Selection & Filter States
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'scheduled' | 'draft' | 'unpublished' | 'deleted'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'blogger' | 'native'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'title' | 'status' | 'views'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // 3. Pagination States
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  // 4. Modal / Toast / Copy States
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [aiInitialTab, setAiInitialTab] = useState<'generator' | 'drafts' | 'categories'>('generator');
  const [previewPost, setPreviewPost] = useState<BlogPost | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<{
    isOpen: boolean;
    mode: 'single' | 'bulk' | 'all' | 'all_blogger';
    targetId?: string;
    targetPost?: BlogPost;
    permanent: boolean;
    count: number;
  }>({ isOpen: false, mode: 'bulk', permanent: false, count: 0 });

  // 5. Synced Top Horizontal Scrollbar Refs (jitter-free, no smooth-scroll feedback loop)
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const scrollSyncSourceRef = useRef<'top' | 'table' | null>(null);
  const scrollSyncTimerRef = useRef<number | null>(null);
  const preservedScrollLeftRef = useRef<number>(0);
  const [tableScrollWidth, setTableScrollWidth] = useState<number>(1418);
  const [showTopScrollbar, setShowTopScrollbar] = useState<boolean>(true);

  // Show Toast
  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Fetch all posts (D1 + Firestore + catalog merged; never falsely reports 0 on error)
  const loadPosts = async (forceRefresh: boolean = false, silent: boolean = false) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError(null);
    setIsPartialLoad(false);
    try {
      const result = await fetchAdminBloggerPostsDetailed(forceRefresh);
      const nextPosts = deduplicateBlogPosts(result.posts || []);
      setPosts(nextPosts);
      setLoadError(result.error || null);
      setIsPartialLoad(Boolean(result.partial));
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err: any) {
      const msg = err?.message || 'Unable to load blog posts right now.';
      setLoadError(msg);
      if (!silent) showToast(msg, 'error');
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadPosts(false, false);
    const handleExternalUpdate = () => {
      loadPosts(false, true);
    };
    window.addEventListener('tonygists:posts-updated', handleExternalUpdate);
    return () => {
      window.removeEventListener('tonygists:posts-updated', handleExternalUpdate);
    };
  }, []);

  // Keep top horizontal scrollbar width synchronized with the actual table width (stable, no state churn)
  useEffect(() => {
    const updateWidths = () => {
      const tableEl = tableRef.current;
      const scrollerEl = tableScrollRef.current;
      if (!tableEl || !scrollerEl) return;
      const fullWidth = Math.max(Math.round(tableEl.scrollWidth), Math.round(tableEl.offsetWidth), 1418);
      setTableScrollWidth(prev => (Math.abs(prev - fullWidth) > 1 ? fullWidth : prev));
      const needsScroll = fullWidth > scrollerEl.clientWidth + 2;
      setShowTopScrollbar(prev => (prev !== needsScroll ? needsScroll : prev));

      // Preserve horizontal scroll position when post data refreshes
      if (preservedScrollLeftRef.current > 0 && Math.abs(scrollerEl.scrollLeft - preservedScrollLeftRef.current) > 1) {
        const clamped = Math.min(preservedScrollLeftRef.current, Math.max(0, fullWidth - scrollerEl.clientWidth));
        scrollerEl.scrollLeft = clamped;
        if (topScrollRef.current) topScrollRef.current.scrollLeft = clamped;
      }
    };

    updateWidths();
    const rafId = window.requestAnimationFrame(updateWidths);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateWidths);
      if (tableRef.current) ro.observe(tableRef.current);
      if (tableScrollRef.current) ro.observe(tableScrollRef.current);
    }
    window.addEventListener('resize', updateWidths);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateWidths);
      if (scrollSyncTimerRef.current !== null) {
        window.clearTimeout(scrollSyncTimerRef.current);
      }
    };
  }, [posts.length, currentPage, pageSize, statusFilter, sourceFilter, categoryFilter, searchQuery, loading]);

  const scheduleUnlockScrollSync = () => {
    if (scrollSyncTimerRef.current !== null) {
      window.clearTimeout(scrollSyncTimerRef.current);
    }
    scrollSyncTimerRef.current = window.setTimeout(() => {
      scrollSyncSourceRef.current = null;
      scrollSyncTimerRef.current = null;
    }, 100);
  };

  const handleTopScroll = () => {
    if (scrollSyncSourceRef.current === 'table') return;
    const topEl = topScrollRef.current;
    const tableEl = tableScrollRef.current;
    if (!topEl || !tableEl) return;
    const nextLeft = topEl.scrollLeft;
    preservedScrollLeftRef.current = nextLeft;
    if (Math.abs(tableEl.scrollLeft - nextLeft) <= 1) return;
    scrollSyncSourceRef.current = 'top';
    tableEl.scrollLeft = nextLeft;
    scheduleUnlockScrollSync();
  };

  const handleTableScroll = () => {
    if (scrollSyncSourceRef.current === 'top') return;
    const topEl = topScrollRef.current;
    const tableEl = tableScrollRef.current;
    if (!topEl || !tableEl) return;
    const nextLeft = tableEl.scrollLeft;
    preservedScrollLeftRef.current = nextLeft;
    if (Math.abs(topEl.scrollLeft - nextLeft) <= 1) return;
    scrollSyncSourceRef.current = 'table';
    topEl.scrollLeft = nextLeft;
    scheduleUnlockScrollSync();
  };

  const nudgeHorizontalScroll = (delta: number) => {
    const tableEl = tableScrollRef.current;
    const topEl = topScrollRef.current;
    if (!tableEl) return;
    const maxScroll = Math.max(0, tableEl.scrollWidth - tableEl.clientWidth);
    const nextLeft = Math.max(0, Math.min(maxScroll, tableEl.scrollLeft + delta));
    preservedScrollLeftRef.current = nextLeft;
    scrollSyncSourceRef.current = null;
    tableEl.scrollLeft = nextLeft;
    if (topEl) topEl.scrollLeft = nextLeft;
  };

  // Sync feed from Blogger
  const handleSyncFromBlogger = async () => {
    setSyncing(true);
    try {
      const res = await fetchAdminApi('/api/blogger/sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.posts) {
        setPosts(deduplicateBlogPosts(data.posts));
        setLastSyncTime(new Date().toLocaleTimeString());
        showToast(`Successfully refreshed ${data.posts.length} posts from Blogger!`, 'success');
        if (onRefreshPosts) onRefreshPosts();
      } else {
        throw new Error(data.error || 'Failed to sync');
      }
    } catch (err: any) {
      showToast('Sync notice: ' + (err?.message || 'Could not sync from Blogger'), 'error');
    } finally {
      setSyncing(false);
    }
  };

  // -------------------------------------------------------------
  // STATUS UPDATE HANDLERS: Mark Some, Mark All, Single
  // -------------------------------------------------------------

  // Single post status update
  const handleSetSingleStatus = async (post: BlogPost, targetStatus: TargetStatus) => {
    setActionInProgress(post.id);
    const isPub = targetStatus === 'published';
    try {
      const success = await updateBlogPostPublishStatus(post.id, targetStatus);
      if (success) {
        setPosts(prev =>
          prev.map(p =>
            p.id === post.id
              ? {
                  ...p,
                  published: isPub,
                  status: targetStatus,
                  updatedAt: new Date().toISOString()
                }
              : p
          )
        );
        if (previewPost && previewPost.id === post.id) {
          setPreviewPost(prev =>
            prev
              ? {
                  ...prev,
                  published: isPub,
                  status: targetStatus,
                  updatedAt: new Date().toISOString()
                }
              : null
          );
        }
        showToast(
          `Marked "${post.title.substring(0, 25)}..." as ${targetStatus.toUpperCase()}.`,
          'success'
        );
        emitBlogPostsUpdated({ action: 'single-status', postId: post.id, status: targetStatus });
        if (onRefreshPosts) onRefreshPosts();
      } else {
        throw new Error('Failed to update status');
      }
    } catch (err: any) {
      showToast('Error: ' + (err?.message || 'Could not update status'), 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Bulk status update for selected items ("Mark Some")
  const handleBulkSetStatus = async (targetStatus: TargetStatus) => {
    const idsArray: string[] = Array.from(selectedIds);
    if (idsArray.length === 0) {
      showToast('Please select at least one post first.', 'info');
      return;
    }

    setActionInProgress('bulk');
    const isPub = targetStatus === 'published';
    try {
      const res = await bulkUpdateBlogPostStatus(idsArray, targetStatus);
      if (res.success) {
        setPosts(prev =>
          prev.map(p =>
            selectedIds.has(p.id)
              ? {
                  ...p,
                  published: isPub,
                  status: targetStatus,
                  updatedAt: new Date().toISOString()
                }
              : p
          )
        );
        setSelectedIds(new Set());
        showToast(
          `Successfully marked ${res.count || idsArray.length} posts as ${targetStatus.toUpperCase()}!`,
          'success'
        );
        if (onRefreshPosts) onRefreshPosts();
      }
    } catch (err: any) {
      showToast('Bulk update failed: ' + (err?.message || 'Unknown error'), 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // Mark All (All filtered or All in database)
  const handleMarkAllStatus = async (targetStatus: TargetStatus, scope: 'filtered' | 'all') => {
    const targetPosts = scope === 'filtered' ? filteredPosts : posts;
    const allIds = targetPosts.map(p => p.id);

    if (allIds.length === 0) {
      showToast('No posts to update.', 'info');
      return;
    }

    const confirmMsg = `Are you sure you want to mark ALL ${allIds.length} ${scope === 'filtered' ? 'filtered' : ''} posts as ${targetStatus.toUpperCase()}?`;
    if (!window.confirm(confirmMsg)) return;

    setActionInProgress('all');
    const isPub = targetStatus === 'published';
    try {
      const res = await bulkUpdateBlogPostStatus(allIds, targetStatus);
      if (res.success) {
        const affectedSet = new Set(allIds);
        setPosts(prev =>
          prev.map(p =>
            affectedSet.has(p.id)
              ? {
                  ...p,
                  published: isPub,
                  status: targetStatus,
                  updatedAt: new Date().toISOString()
                }
              : p
          )
        );
        setSelectedIds(new Set());
        showToast(
          `Marked all ${res.count || allIds.length} posts as ${targetStatus.toUpperCase()}!`,
          'success'
        );
        if (onRefreshPosts) onRefreshPosts();
      }
    } catch (err: any) {
      showToast('Operation failed: ' + (err?.message || 'Error'), 'error');
    } finally {
      setActionInProgress(null);
    }
  };

  // -------------------------------------------------------------
  // DELETION HANDLERS: Soft Delete (Trash) & Permanent Delete
  // -------------------------------------------------------------

  const executeDeleteAction = async () => {
    const { mode, targetId, permanent } = showDeleteConfirm;
    setActionInProgress(mode === 'single' ? (targetId || 'single') : mode);

    try {
      if (mode === 'single' && targetId) {
        const targetPost = showDeleteConfirm.targetPost || posts.find(p => p.id === targetId || p.slug === targetId);
        await deleteBlogPost(targetId, targetPost);
        // Only when the database operation succeeds:
        setPosts(prev => prev.filter(p => p.id !== targetId && p.slug !== targetId && p.id !== targetPost?.id && p.slug !== targetPost?.slug));
        if (previewPost?.id === targetId || previewPost?.slug === targetId) setPreviewPost(null);
        showToast('Post deleted permanently', 'success');
        if (onRefreshPosts) onRefreshPosts();
      } else if (mode === 'bulk') {
        const idsArray: string[] = Array.from(selectedIds);
        const res = await bulkDeleteBlogPosts(idsArray, permanent);
        if (res.success) {
          if (permanent) {
            setPosts(prev => prev.filter(p => !selectedIds.has(p.id)));
          } else {
            setPosts(prev =>
              prev.map(p =>
                selectedIds.has(p.id)
                  ? { ...p, published: false, status: 'deleted', updatedAt: new Date().toISOString() }
                  : p
              )
            );
          }
          setSelectedIds(new Set());
          showToast(
            permanent
              ? `Permanently deleted ${res.count || idsArray.length} posts.`
              : `Moved ${res.count || idsArray.length} posts to Trash.`,
            'success'
          );
        }
      } else if (mode === 'all_blogger') {
        const blogspotPosts = posts.filter(isBlogspotPost);
        const blogspotIds = blogspotPosts.map(p => p.id);
        const res = await deleteAllBlogspotPosts(permanent, blogspotIds);
        if (res.success) {
          if (permanent) {
            setPosts(prev => prev.filter(p => !isBlogspotPost(p)));
          } else {
            setPosts(prev =>
              prev.map(p =>
                isBlogspotPost(p)
                  ? { ...p, published: false, status: 'deleted', updatedAt: new Date().toISOString() }
                  : p
              )
            );
          }
          setSelectedIds(prev => {
            const next = new Set(prev);
            blogspotIds.forEach(id => next.delete(id));
            return next;
          });
          showToast(
            permanent
              ? `Permanently deleted all ${res.count || blogspotPosts.length} Blogspot posts.`
              : `Moved all ${res.count || blogspotPosts.length} Blogspot posts to Trash.`,
            'success'
          );
        }
      } else if (mode === 'all') {
        const allIds = posts.map(p => p.id);
        const res = await bulkDeleteBlogPosts(allIds, permanent);
        if (res.success) {
          if (permanent) {
            setPosts([]);
          } else {
            setPosts(prev =>
              prev.map(p => ({ ...p, published: false, status: 'deleted', updatedAt: new Date().toISOString() }))
            );
          }
          setSelectedIds(new Set());
          showToast(
            permanent
              ? `Permanently deleted all ${allIds.length} posts.`
              : `Moved all ${allIds.length} posts to Trash.`,
            'success'
          );
        }
      }
      if (onRefreshPosts) onRefreshPosts();
    } catch (err: any) {
      showToast('Deletion error: ' + (err?.message || 'Could not delete posts'), 'error');
    } finally {
      setActionInProgress(null);
      setShowDeleteConfirm({ isOpen: false, mode: 'bulk', permanent: false, count: 0 });
    }
  };

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyUrl = (url: string, id: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrlId(id);
    showToast('Article URL copied to clipboard!', 'success');
    setTimeout(() => setCopiedUrlId(null), 2000);
  };

  // Extract categories for filter
  const categories = useMemo(() => {
    const set = new Set<string>();
    posts.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [posts]);

  // Aggregate Metrics (scoped by source filter; every post counted in exactly one bucket)
  const metrics = useMemo(() => {
    const nowMs = Date.now();
    const scoped = posts.filter(p => {
      if (sourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
      if (sourceFilter === 'native' && isBlogspotPost(p)) return false;
      return true;
    });

    let published = 0;
    let scheduled = 0;
    let draft = 0;
    let unpublished = 0;
    let deleted = 0;

    for (const p of scoped) {
      const bucket = getCanonicalPostStatus(p, nowMs);
      if (bucket === 'published') published++;
      else if (bucket === 'scheduled') scheduled++;
      else if (bucket === 'draft') draft++;
      else if (bucket === 'deleted') deleted++;
      else unpublished++;
    }

    const total = scoped.length;
    const blogspotCount = posts.filter(isBlogspotPost).length;
    const nativeCount = posts.filter(p => !isBlogspotPost(p)).length;

    return { total, published, scheduled, draft, unpublished, deleted, blogspotCount, nativeCount };
  }, [posts, sourceFilter]);

  // Filtered and Sorted list
  const filteredPosts = useMemo(() => {
    const nowMs = Date.now();
    return posts.filter(p => {
      // 0. Source filter
      if (sourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
      if (sourceFilter === 'native' && isBlogspotPost(p)) return false;

      const bucket = getCanonicalPostStatus(p, nowMs);

      // 1. Status filter
      if (statusFilter === 'published' && bucket !== 'published') return false;
      if (statusFilter === 'scheduled' && bucket !== 'scheduled') return false;
      if (statusFilter === 'draft' && bucket !== 'draft') return false;
      if (statusFilter === 'unpublished' && bucket !== 'unpublished') return false;
      if (statusFilter === 'deleted' && bucket !== 'deleted') return false;

      // 2. Category filter
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const urls = resolvePostUrls(p, TONYGISTS_PUBLIC_ORIGIN);
        const title = (p.title || '').toLowerCase();
        const postIdStr = (p.bloggerId || p.id || '').toLowerCase();
        const slugStr = (p.slug || '').toLowerCase();
        const summary = (p.summary || '').toLowerCase();
        const publicUrlStr = urls.publicUrl.toLowerCase();
        const bloggerUrlStr = (urls.bloggerUrl || '').toLowerCase();

        return (
          title.includes(q) ||
          postIdStr.includes(q) ||
          slugStr.includes(q) ||
          summary.includes(q) ||
          publicUrlStr.includes(q) ||
          bloggerUrlStr.includes(q)
        );
      }

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'date') {
        const timeA = getPostTimestampMs(a.scheduledAt || a.publishedAt);
        const timeB = getPostTimestampMs(b.scheduledAt || b.publishedAt);
        comparison = timeB - timeA;
      } else if (sortBy === 'title') {
        comparison = (a.title || '').localeCompare(b.title || '');
      } else if (sortBy === 'status') {
        const rank = (p: BlogPost) => {
          const bucket = getCanonicalPostStatus(p, nowMs);
          if (bucket === 'published') return 4;
          if (bucket === 'scheduled') return 3;
          if (bucket === 'draft') return 2;
          if (bucket === 'unpublished') return 1;
          return 0;
        };
        comparison = rank(b) - rank(a);
      } else if (sortBy === 'views') {
        comparison = (b.views || 0) - (a.views || 0);
      }

      return sortOrder === 'asc' ? -comparison : comparison;
    });
  }, [posts, searchQuery, sourceFilter, statusFilter, categoryFilter, sortBy, sortOrder]);

  // Paginated Posts
  const totalPages = Math.ceil(filteredPosts.length / pageSize) || 1;
  const paginatedPosts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPosts.slice(start, start + pageSize);
  }, [filteredPosts, currentPage, pageSize]);

  // Selection state calculations
  const isAllCurrentPageSelected =
    paginatedPosts.length > 0 && paginatedPosts.every(p => selectedIds.has(p.id));
  const isSomeCurrentPageSelected =
    paginatedPosts.some(p => selectedIds.has(p.id)) && !isAllCurrentPageSelected;

  const handleToggleSelectPage = () => {
    const next = new Set(selectedIds);
    if (isAllCurrentPageSelected) {
      paginatedPosts.forEach(p => next.delete(p.id));
    } else {
      paginatedPosts.forEach(p => next.add(p.id));
    }
    setSelectedIds(next);
  };

  const handleSelectAllFiltered = () => {
    const next = new Set(selectedIds);
    filteredPosts.forEach(p => next.add(p.id));
    setSelectedIds(next);
    showToast(`Selected all ${filteredPosts.length} filtered posts.`, 'info');
  };

  const handleSelectAllInDb = () => {
    const next = new Set(posts.map(p => p.id));
    setSelectedIds(next);
    showToast(`Selected all ${posts.length} posts in database.`, 'info');
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleToggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const formatDate = (dateStr?: string | Date) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return 'N/A';
    }
  };

  const formatDateTime = (dateStr?: string | Date) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'N/A';
    }
  };

  // Helper for badge display
  const getStatusBadge = (p: BlogPost) => {
    const bucket = getCanonicalPostStatus(p);
    if (bucket === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          Scheduled
        </span>
      );
    }
    if (bucket === 'published') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          Published
        </span>
      );
    }
    if (bucket === 'draft') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          Draft
        </span>
      );
    }
    if (bucket === 'deleted') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
          Deleted (Trash)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
        Unpublished
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-sm font-medium transition-all animate-bounce ${
            toastMessage.type === 'success'
              ? 'bg-emerald-600 text-white'
              : toastMessage.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-blue-600 text-white'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : toastMessage.type === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-3 mb-1.5">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Blog Posts
              </h2>
              <p className="text-xs text-rose-500 font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                Blogger Source Deactivated & Permanently Blocked: tonyodijie.blogspot.com
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl mt-1">
            Bulk & single controls to <strong>Mark All</strong> or <strong>Mark Selected</strong> for <strong>Draft, Publish, Unpublish, Trash, or Permanent Delete</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Prominent AI AUTO GENERATE POSTS Button */}
          <button
            type="button"
            id="blogger-ai-auto-generate-btn"
            onClick={() => {
              setAiInitialTab('generator');
              setIsAiModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white rounded-xl text-xs font-extrabold shadow-lg shadow-rose-950/30 transition cursor-pointer"
            title="Open AI Automatic Blog Post Generator, Draft Review & Categories Manager"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>AI AUTO GENERATE POSTS</span>
          </button>

          {/* Categories Manager Shortcut */}
          <button
            type="button"
            onClick={() => {
              setAiInitialTab('categories');
              setIsAiModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer"
            title="Manage blog categories and bulk reassign articles"
          >
            <FolderKanban className="w-3.5 h-3.5 text-indigo-400" />
            <span>Categories</span>
          </button>

          {/* Create New Post Action */}
          {onOpenCreatePost && (
            <button
              type="button"
              onClick={onOpenCreatePost}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer"
              title="Create a new article (automatically pre-loads saved Post Template if configured)"
            >
              <FileEdit className="w-3.5 h-3.5 text-white" />
              <span>+ Create New Post</span>
            </button>
          )}

          {/* Post Template Settings Link */}
          {onOpenPostTemplate && (
            <button
              type="button"
              onClick={onOpenPostTemplate}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-rose-400 border border-slate-700 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer"
              title="Configure default Blogger-style Post Template"
            >
              <FileText className="w-3.5 h-3.5 text-rose-500" />
              <span>Post Template</span>
            </button>
          )}

          {/* Blogspot Quick Actions */}
          {posts.filter(isBlogspotPost).length > 0 && (
            <>
              {/* Draft All Blogspot */}
              <button
                type="button"
                onClick={async () => {
                  const blogspotPosts = posts.filter(isBlogspotPost);
                  const count = blogspotPosts.length;
                  if (!confirm(`Put all ${count} Blogspot-imported articles into DRAFT mode?`)) return;

                  setActionInProgress('all_blogger_draft');
                  try {
                    const blogspotIds = blogspotPosts.map(p => p.id);
                    setPosts(prev =>
                      prev.map(p =>
                        isBlogspotPost(p)
                          ? { ...p, published: false, status: 'draft', updatedAt: new Date().toISOString() }
                          : p
                      )
                    );
                    const res = await draftAllBlogspotPosts(blogspotIds);
                    showToast(`Successfully put all ${res.count || count} Blogspot articles into DRAFT!`, 'success');
                    if (onRefreshPosts) onRefreshPosts();
                  } catch (err: any) {
                    showToast(`Failed to draft Blogspot posts: ${err?.message || String(err)}`, 'error');
                  } finally {
                    setActionInProgress(null);
                  }
                }}
                disabled={loading || actionInProgress !== null}
                className="flex items-center gap-1.5 px-3 py-2 bg-amber-950/80 hover:bg-amber-900 border border-amber-800/80 text-amber-300 rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
                title="Put all articles imported from Blogspot into Draft"
              >
                <FileEdit className="w-3.5 h-3.5 text-amber-400" />
                <span>Draft All Blogspot ({posts.filter(isBlogspotPost).length})</span>
              </button>

              {/* Publish All Blogspot */}
              <button
                type="button"
                onClick={async () => {
                  const blogspotPosts = posts.filter(isBlogspotPost);
                  const count = blogspotPosts.length;
                  if (!confirm(`Publish all ${count} Blogspot-imported articles?`)) return;

                  setActionInProgress('all_blogger_publish');
                  try {
                    const blogspotIds = blogspotPosts.map(p => p.id);
                    setPosts(prev =>
                      prev.map(p =>
                        isBlogspotPost(p)
                          ? { ...p, published: true, status: 'published', updatedAt: new Date().toISOString() }
                          : p
                      )
                    );
                    const res = await publishAllBlogspotPosts(blogspotIds);
                    showToast(`Successfully published all ${res.count || count} Blogspot articles!`, 'success');
                    if (onRefreshPosts) onRefreshPosts();
                  } catch (err: any) {
                    showToast(`Failed to publish Blogspot posts: ${err?.message || String(err)}`, 'error');
                  } finally {
                    setActionInProgress(null);
                  }
                }}
                disabled={loading || actionInProgress !== null}
                className="flex items-center gap-1.5 px-3 py-2 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-300 rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
                title="Publish all articles imported from Blogspot"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Publish All Blogspot ({posts.filter(isBlogspotPost).length})</span>
              </button>

              {/* Delete All Blogspot button */}
              <button
                onClick={() => {
                  const count = posts.filter(isBlogspotPost).length;
                  if (count === 0) {
                    showToast('No Blogspot imported posts found to delete.', 'info');
                    return;
                  }
                  setShowDeleteConfirm({
                    isOpen: true,
                    mode: 'all_blogger',
                    permanent: false,
                    count
                  });
                }}
                disabled={loading || actionInProgress !== null}
                className="flex items-center gap-1.5 px-3 py-2 bg-rose-950/80 hover:bg-rose-900 border border-rose-800/80 text-rose-300 rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
                title="Delete or Trash all posts imported from Blogspot"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Delete All Blogspot ({posts.filter(isBlogspotPost).length})</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => loadPosts(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
            title="Refresh native and saved blog posts without contacting the blocked Blogger source"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Posts</span>
          </button>

          <button
            disabled={true}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-xl text-xs font-bold shadow-sm cursor-not-allowed"
            title="Importing from tonyodijie.blogspot.com is permanently blocked"
          >
            <RefreshCw className="w-3.5 h-3.5 opacity-60" />
            <span>Sync Blocked</span>
          </button>

          {/* Quick Mark All dropdown menu */}
          <div className="relative group">
            <button
              disabled={loading || actionInProgress !== null || posts.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-indigo-400" />
              <span>Mark All ({posts.length})</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            <div className="hidden group-hover:block absolute right-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 p-1.5 space-y-1">
              <button
                onClick={() => handleMarkAllStatus('published', 'all')}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark All as Published</span>
              </button>
              <button
                onClick={() => handleMarkAllStatus('draft', 'all')}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 cursor-pointer"
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Mark All as Draft</span>
              </button>
              <button
                onClick={() => handleMarkAllStatus('unpublished', 'all')}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Mark All as Unpublished</span>
              </button>
              <button
                onClick={() => handleMarkAllStatus('deleted', 'all')}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Move All to Trash</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Partial Load Notice Banner */}
      {isPartialLoad && !loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Showing all available records. One secondary source was temporarily slow or unreachable.</span>
          </div>
          <button
            type="button"
            onClick={() => loadPosts(true)}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metrics Summary Strip (all 6 canonical buckets visible & clickable) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div 
          onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'all' ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Posts
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            {metrics.total}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{lastSyncTime}</span>
          </div>
        </div>

        <div 
          onClick={() => { setStatusFilter('published'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'published' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Published
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {metrics.published}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Visible on live app
          </div>
        </div>

        <div 
          onClick={() => { setStatusFilter('scheduled'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'scheduled' ? 'border-sky-500 ring-2 ring-sky-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            Scheduled
          </div>
          <div className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
            {metrics.scheduled}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Awaiting WAT time
          </div>
        </div>

        <div 
          onClick={() => { setStatusFilter('draft'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'draft' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Drafts
          </div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
            {metrics.draft}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Saved in draft
          </div>
        </div>

        <div 
          onClick={() => { setStatusFilter('unpublished'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'unpublished' ? 'border-slate-500 ring-2 ring-slate-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Unpublished
          </div>
          <div className="text-2xl font-extrabold text-slate-700 dark:text-slate-300 mt-0.5">
            {metrics.unpublished}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Hidden from feed
          </div>
        </div>

        <div 
          onClick={() => { setStatusFilter('deleted'); setCurrentPage(1); }}
          className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'deleted' ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Trash (Deleted)
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
            {metrics.deleted}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Soft-deleted items
          </div>
        </div>
      </div>

      {/* Control Bar: Filters, Search & Bulk Actions */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by post title, Post ID, slug, summary, or URL..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Source Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto text-xs font-semibold">
              <button
                onClick={() => {
                  setSourceFilter('all');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  sourceFilter === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                All Sources ({posts.length})
              </button>
              <button
                onClick={() => {
                  setSourceFilter('blogger');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                  sourceFilter === 'blogger'
                    ? 'bg-amber-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-amber-600'
                }`}
              >
                <span>🌐 Blogspot ({metrics.blogspotCount})</span>
              </button>
              <button
                onClick={() => {
                  setSourceFilter('native');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                  sourceFilter === 'native'
                    ? 'bg-purple-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-purple-600'
                }`}
              >
                <span>✍️ Native ({metrics.nativeCount})</span>
              </button>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto text-xs font-semibold">
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                All ({metrics.total})
              </button>
              <button
                onClick={() => {
                  setStatusFilter('published');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'published'
                    ? 'bg-emerald-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
                }`}
              >
                Published ({metrics.published})
              </button>
              <button
                onClick={() => {
                  setStatusFilter('scheduled');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'scheduled'
                    ? 'bg-sky-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-sky-600'
                }`}
              >
                Scheduled ({metrics.scheduled})
              </button>
              <button
                onClick={() => {
                  setStatusFilter('draft');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'draft'
                    ? 'bg-amber-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-amber-600'
                }`}
              >
                Drafts ({metrics.draft})
              </button>
              <button
                onClick={() => {
                  setStatusFilter('unpublished');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'unpublished'
                    ? 'bg-slate-700 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Unpublished ({metrics.unpublished})
              </button>
              <button
                onClick={() => {
                  setStatusFilter('deleted');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'deleted'
                    ? 'bg-rose-600 text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-rose-600'
                }`}
              >
                Trash ({metrics.deleted})
              </button>
            </div>

            {/* Category Filter */}
            {categories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={e => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">All Categories</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="date">Sort by Date</option>
              <option value="title">Sort by Title</option>
              <option value="status">Sort by Status</option>
              <option value="views">Sort by Views</option>
            </select>

            <button
              onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
              className="p-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 cursor-pointer"
              title={`Sorting: ${sortOrder === 'asc' ? 'Ascending' : 'Descending'}`}
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* =========================================================================
            BULK ACTION TOOLBAR (When 1 or more posts are marked/checked)
            ========================================================================= */}
        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 rounded-xl animate-fade-in">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-300">
              <span className="bg-indigo-600 text-white px-2 py-0.5 rounded-md font-mono">{selectedIds.size}</span>
              <span>post{selectedIds.size > 1 ? 's' : ''} marked / selected</span>

              {/* Selection helpers */}
              <div className="flex items-center gap-1.5 ml-2 border-l border-indigo-200 dark:border-indigo-800 pl-3">
                <button
                  onClick={handleSelectAllFiltered}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Select all {filteredPosts.length} filtered
                </button>
                <span className="text-indigo-300">•</span>
                <button
                  onClick={() => {
                    const blogspotIds = posts.filter(isBlogspotPost).map(p => p.id);
                    setSelectedIds(new Set(blogspotIds));
                    showToast(`Selected all ${blogspotIds.length} Blogspot posts.`, 'info');
                  }}
                  className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Select all {metrics.blogspotCount} Blogspot
                </button>
                <span className="text-indigo-300">•</span>
                <button
                  onClick={handleSelectAllInDb}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Select all {posts.length} in DB
                </button>
              </div>
            </div>

            {/* Mark Selected Action Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-mono text-slate-500 uppercase mr-1">Mark Selected As:</span>

              {/* Mark Published */}
              <button
                onClick={() => handleBulkSetStatus('published')}
                disabled={actionInProgress !== null}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition cursor-pointer"
                title="Publish selected posts on Tonygists"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Publish</span>
              </button>

              {/* Mark Draft */}
              <button
                onClick={() => handleBulkSetStatus('draft')}
                disabled={actionInProgress !== null}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs transition cursor-pointer"
                title="Mark selected posts as Draft"
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Draft</span>
              </button>

              {/* Mark Unpublished */}
              <button
                onClick={() => handleBulkSetStatus('unpublished')}
                disabled={actionInProgress !== null}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-700 hover:bg-slate-800 text-slate-100 rounded-lg text-xs font-bold shadow-xs transition cursor-pointer"
                title="Hide selected posts from feed"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Unpublish</span>
              </button>

              {/* Move to Trash */}
              <button
                onClick={() => handleBulkSetStatus('deleted')}
                disabled={actionInProgress !== null}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs transition cursor-pointer"
                title="Move selected posts to Trash (Soft delete)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Move to Trash</span>
              </button>

              {/* Permanent Delete */}
              <button
                onClick={() => setShowDeleteConfirm({ isOpen: true, mode: 'bulk', permanent: true, count: selectedIds.size })}
                disabled={actionInProgress !== null}
                className="flex items-center gap-1 px-2 py-1.5 bg-red-950 hover:bg-red-900 text-red-300 border border-red-800/60 rounded-lg text-xs font-bold transition cursor-pointer"
                title="Permanently remove selected posts from Firestore"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                <span>Delete Permanently</span>
              </button>

              <button
                onClick={handleDeselectAll}
                className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
              >
                Deselect
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Posts Table View — bold, smooth, jitter-free horizontal scrolling with sticky top scrollbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-clip min-w-0 max-w-full">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw className="w-8 h-8 animate-spin text-orange-500" />
            <p className="text-sm font-medium">Loading blog posts...</p>
          </div>
        ) : loadError && posts.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-500 mb-3">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Could not load blog posts</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => loadPosts(true)}
              className="mt-4 px-4 py-2 bg-[#315BFF] hover:bg-[#254EDB] text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Retry Loading Posts
            </button>
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
              <FileText className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">No posts found</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              {searchQuery || statusFilter !== 'all' || sourceFilter !== 'all' || categoryFilter !== 'all'
                ? 'No posts match your current search or filter selection.'
                : 'No blog posts available yet.'}
            </p>
            {(searchQuery || statusFilter !== 'all' || sourceFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setSourceFilter('all');
                  setCategoryFilter('all');
                  setCurrentPage(1);
                }}
                className="mt-4 px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="min-w-0 max-w-full">
            {/* Sticky Bold Top Horizontal Scrollbar (always reachable without scrolling down) */}
            {showTopScrollbar && (
              <div className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs rounded-t-2xl px-3 pt-2 pb-2 shadow-xs">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#315BFF]" />
                    <span>Horizontal Table Scroll</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="hidden sm:inline font-mono text-[10px] font-medium normal-case text-slate-500 dark:text-slate-400">
                      Drag bar, use trackpad, or swipe
                    </span>
                    <button
                      type="button"
                      onClick={() => nudgeHorizontalScroll(-320)}
                      aria-label="Scroll table left"
                      className="p-1 rounded-md bg-slate-200/80 dark:bg-slate-800 hover:bg-[#315BFF] hover:text-white text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeHorizontalScroll(320)}
                      aria-label="Scroll table right"
                      className="p-1 rounded-md bg-slate-200/80 dark:bg-slate-800 hover:bg-[#315BFF] hover:text-white text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div
                  ref={topScrollRef}
                  onScroll={handleTopScroll}
                  aria-label="Top horizontal table scrollbar"
                  className="tg-admin-hscroll overflow-x-auto overflow-y-hidden w-full h-[20px] min-h-[20px]"
                >
                  <div style={{ width: `${tableScrollWidth}px`, height: '2px' }} />
                </div>
              </div>
            )}

            {/* Independent Scrollable Table Container with Sticky Header & Fixed Column Widths */}
            <div
              ref={tableScrollRef}
              onScroll={handleTableScroll}
              className="tg-admin-hscroll overflow-x-auto overflow-y-auto max-h-[68vh] relative w-full"
            >
              <table
                ref={tableRef}
                className="w-[1418px] min-w-[1418px] table-fixed text-left border-collapse text-sm"
              >
                <colgroup>
                  <col style={{ width: '48px' }} />
                  <col style={{ width: '300px' }} />
                  <col style={{ width: '165px' }} />
                  <col style={{ width: '165px' }} />
                  <col style={{ width: '230px' }} />
                  <col style={{ width: '130px' }} />
                  <col style={{ width: '165px' }} />
                  <col style={{ width: '215px' }} />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 shadow-xs">
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    {/* Select Header with state */}
                    <th className="py-3.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={handleToggleSelectPage}
                        className="text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition cursor-pointer"
                        title={isAllCurrentPageSelected ? "Deselect Page" : "Select Entire Page"}
                      >
                        {isAllCurrentPageSelected ? (
                          <CheckSquare className="w-4 h-4 text-orange-600" />
                        ) : isSomeCurrentPageSelected ? (
                          <MinusSquare className="w-4 h-4 text-orange-500" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="py-3.5 px-4">Post & Featured Image</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Post ID</th>
                    <th className="py-3.5 px-4">Blog URL</th>
                    <th className="py-3.5 px-4 text-center">Current Status</th>
                    <th className="py-3.5 px-4">Last Updated</th>
                    <th className="py-3.5 px-4 text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {paginatedPosts.map(post => {
                    const bucket = getCanonicalPostStatus(post);
                    const isScheduled = bucket === 'scheduled';
                    const isPub = bucket === 'published';
                    const isSelected = selectedIds.has(post.id);
                    const isProcessing = actionInProgress === post.id || actionInProgress === 'bulk' || actionInProgress === 'all';
                    const displayPostId = post.bloggerId || post.id.replace('blogger_', '').replace('imported_', '');
                    const urls = resolvePostUrls(post, TONYGISTS_PUBLIC_ORIGIN);
                    const displayDate = isScheduled
                      ? formatWatDateTime(post.scheduledAt || post.publishedAt)
                      : formatDate(post.publishedAt);

                    return (
                      <tr
                        key={post.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          isSelected ? 'bg-orange-50/50 dark:bg-orange-950/20' : ''
                        }`}
                      >
                        {/* Checkbox (Mark Some) */}
                        <td className="py-3.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectOne(post.id)}
                            className="rounded text-orange-600 focus:ring-orange-500 cursor-pointer"
                          />
                        </td>

                        {/* Featured Image & Title */}
                        <td className="py-3.5 px-4 max-w-[300px]">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-11 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 relative">
                              {post.imageUrl ? (
                                <img
                                  src={post.imageUrl}
                                  alt={post.title}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                  onError={e => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <FileText className="w-5 h-5" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <button
                                onClick={() => setPreviewPost(post)}
                                className="text-left font-semibold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 line-clamp-1 transition cursor-pointer"
                                title={post.title}
                              >
                                {post.title}
                              </button>
                              <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                                {urls.isBloggerHosted ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 rounded text-[10px] font-bold">
                                    <span>🌐 Blogspot</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 rounded text-[10px] font-bold">
                                    <span>✍️ Native</span>
                                  </span>
                                )}
                                <span className="inline-block px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-medium">
                                  {post.category || 'General'}
                                </span>
                                {post.views !== undefined && (
                                  <span className="flex items-center gap-1">
                                    <Eye className="w-3 h-3" />
                                    {post.views} views
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Publication / Scheduled Date */}
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {isScheduled ? (
                              <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            ) : (
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{displayDate}</span>
                          </div>
                        </td>

                        {/* Post ID */}
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-2 py-1 rounded-md max-w-fit">
                            <span>{displayPostId.substring(0, 18)}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(displayPostId, post.id)}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              title="Copy Post ID"
                            >
                              {copiedId === post.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Actual Unique Blog URL (+ Copy Link) */}
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-[240px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <a
                              href={urls.publicUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline min-w-0"
                              title={urls.publicUrl}
                            >
                              <span className="truncate">{urls.publicPath}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(urls.publicUrl, post.id)}
                              className="p-1 text-slate-400 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition shrink-0 cursor-pointer"
                              title={`Copy full URL: ${urls.publicUrl}`}
                            >
                              {copiedUrlId === post.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                          {urls.isBloggerHosted && urls.bloggerUrl && (
                            <a
                              href={urls.bloggerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mt-0.5 text-[10px] text-amber-600 dark:text-amber-400 hover:underline max-w-full"
                              title={urls.bloggerUrl}
                            >
                              <span className="truncate">Blogger source</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          )}
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {getStatusBadge(post)}
                        </td>

                        {/* Last Updated */}
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(post.lastSyncedAt || post.updatedAt)}
                        </td>

                        {/* Action Buttons: Mark Draft, Mark Publish, Mark Delete, Preview */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {/* Publish button if not published */}
                            {!isPub && (
                              <button
                                onClick={() => handleSetSingleStatus(post, 'published')}
                                disabled={isProcessing}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition disabled:opacity-50 cursor-pointer"
                                title="Publish on Tonygists"
                              >
                                Publish
                              </button>
                            )}

                            {/* Draft button if not draft */}
                            {post.status !== 'draft' && (
                              <button
                                onClick={() => handleSetSingleStatus(post, 'draft')}
                                disabled={isProcessing}
                                className="px-2 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                                title="Set to Draft"
                              >
                                Draft
                              </button>
                            )}

                            {/* Unpublish button if published */}
                            {isPub && (
                              <button
                                onClick={() => handleSetSingleStatus(post, 'unpublished')}
                                disabled={isProcessing}
                                className="px-2 py-1 bg-slate-700 hover:bg-slate-800 text-slate-200 rounded-lg text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                                title="Unpublish (Hide from feed)"
                              >
                                Unpublish
                              </button>
                            )}

                            {/* Delete Post Button */}
                            <button
                              onClick={() => setShowDeleteConfirm({
                                isOpen: true,
                                mode: 'single',
                                targetId: post.id,
                                targetPost: post,
                                permanent: true,
                                count: 1
                              })}
                              disabled={isProcessing}
                              className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition disabled:opacity-50 cursor-pointer"
                              title="Delete Post"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Preview Details */}
                            <button
                              onClick={() => setPreviewPost(post)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Preview Post Details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Pagination Bar */}
        {filteredPosts.length > 0 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, filteredPosts.length)} of {filteredPosts.length} posts
              </span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="ml-2 px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
              >
                <option value={10}>10 / page</option>
                <option value={15}>15 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-700 dark:text-slate-300 px-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          PREVIEW POST DRAWER / MODAL
          ========================================================================= */}
      {previewPost && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {getStatusBadge(previewPost)}
                  <span className="text-xs text-slate-500 font-mono">
                    ID: {previewPost.id}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {previewPost.title}
                </h3>
              </div>
              <button
                onClick={() => setPreviewPost(null)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {previewPost.imageUrl && (
              <div className="h-56 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <img
                  src={previewPost.imageUrl}
                  alt={previewPost.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Quick Status Changers inside Modal */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Set Status:</span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => handleSetSingleStatus(previewPost, 'published')}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Mark Published
                </button>
                <button
                  onClick={() => handleSetSingleStatus(previewPost, 'draft')}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Mark Draft
                </button>
                <button
                  onClick={() => handleSetSingleStatus(previewPost, 'unpublished')}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-slate-100 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Mark Unpublished
                </button>
                <button
                  onClick={() => handleSetSingleStatus(previewPost, 'deleted')}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Move to Trash
                </button>
              </div>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl">
              <div>
                <span className="text-slate-500">Category:</span>{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {previewPost.category || 'General'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Published Date:</span>{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatDate(previewPost.publishedAt)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Views:</span>{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {previewPost.views || 0}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Post ID:</span>{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {previewPost.bloggerId || previewPost.id}
                </span>
              </div>
            </div>

            {previewPost.summary && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Summary / Excerpt
                </h4>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/30 p-3 rounded-xl">
                  {previewPost.summary}
                </p>
              </div>
            )}

            {(() => {
              const previewUrls = resolvePostUrls(previewPost, TONYGISTS_PUBLIC_ORIGIN);
              return (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold">Public Article URL</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(previewUrls.publicUrl, previewPost.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                      >
                        {copiedUrlId === previewPost.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedUrlId === previewPost.id ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={previewUrls.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold truncate max-w-[260px]"
                        title={previewUrls.publicUrl}
                      >
                        <span className="truncate">{previewUrls.publicPath}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  </div>
                  {previewUrls.isBloggerHosted && previewUrls.bloggerUrl && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Original Blogger Source</span>
                      <a
                        href={previewUrls.bloggerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <span>Open Blogger Post</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* =========================================================================
          DELETE CONFIRMATION MODAL
          ========================================================================= */}
      {showDeleteConfirm.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-rose-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {showDeleteConfirm.mode === 'single'
                  ? 'Delete Post'
                  : showDeleteConfirm.mode === 'all_blogger'
                  ? 'Delete All Blogspot Posts'
                  : showDeleteConfirm.permanent
                  ? 'Confirm Permanent Deletion'
                  : 'Move Posts to Trash'}
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {showDeleteConfirm.mode === 'single' ? (
                <>Are you sure you want to permanently delete this post?</>
              ) : showDeleteConfirm.mode === 'all_blogger' ? (
                <>
                  Are you sure you want to delete all{' '}
                  <strong className="text-rose-500 font-bold">{showDeleteConfirm.count}</strong> posts imported from Blogspot? You can move them to trash or permanently remove them from Firestore and cache.
                </>
              ) : (
                <>
                  Are you sure you want to {showDeleteConfirm.permanent ? 'permanently delete' : 'move to Trash'}{' '}
                  <strong className="text-rose-500 font-bold">{showDeleteConfirm.count}</strong> post
                  {showDeleteConfirm.count > 1 ? 's' : ''}?
                  {showDeleteConfirm.permanent && ' This action cannot be undone.'}
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setShowDeleteConfirm({ isOpen: false, mode: 'bulk', permanent: false, count: 0 })}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>

              {showDeleteConfirm.mode === 'all_blogger' ? (
                <>
                  <button
                    onClick={() => {
                      showDeleteConfirm.permanent = false;
                      executeDeleteAction();
                    }}
                    disabled={actionInProgress !== null}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer transition"
                  >
                    Move to Trash
                  </button>
                  <button
                    onClick={() => {
                      showDeleteConfirm.permanent = true;
                      executeDeleteAction();
                    }}
                    disabled={actionInProgress !== null}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-950 hover:bg-red-900 border border-red-800 text-red-300 shadow-md cursor-pointer transition"
                  >
                    Permanent Delete
                  </button>
                </>
              ) : (
                <button
                  onClick={executeDeleteAction}
                  disabled={actionInProgress !== null}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer transition flex items-center gap-1.5"
                >
                  {actionInProgress !== null
                    ? 'Deleting...'
                    : showDeleteConfirm.mode === 'single'
                    ? 'Delete'
                    : showDeleteConfirm.permanent
                    ? 'Delete Permanently'
                    : 'Move to Trash'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Blog Automation Modal */}
      <AiBlogGeneratorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        posts={posts}
        initialTab={aiInitialTab}
        onPostsChanged={async () => {
          await loadPosts(true);
          if (onRefreshPosts) onRefreshPosts();
        }}
      />
    </div>
  );
};
