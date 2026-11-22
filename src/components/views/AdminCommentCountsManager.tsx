import React, { useState, useMemo } from 'react';
import { 
  MessageSquare, Search, Filter, RefreshCw, CheckCircle2, 
  RotateCcw, SlidersHorizontal, Sparkles, TrendingUp,
  ArrowUpDown, ExternalLink, Edit3, X, Check, AlertCircle,
  Database, ShieldCheck, Flame, BarChart3, Clock, User, 
  CheckCircle, Eye, Trash2, EyeOff
} from 'lucide-react';
import { BlogPost, Comment } from '../../types';
import { 
  formatCommentCount, 
  formatExactCommentCount, 
  getPostCommentCount, 
  getRealApprovedCommentsCount,
  filterPostApprovedComments,
  setPostCommentCount, 
  resetPostCommentCount, 
  migratePostsCommentCounts,
  MAX_ALLOWED_COMMENTS
} from '../../lib/commentCount';
import { 
  formatViewCount, 
  formatExactViewCount, 
  getPostViewCount 
} from '../../lib/viewCount';
import { approveComment, hideComment, deleteComment, fetchAdminApi } from '../../lib/db';

interface AdminCommentCountsManagerProps {
  posts: BlogPost[];
  comments: Comment[];
  onRefreshData?: () => void | Promise<void>;
  onSelectPost?: (postIdOrSlug: string) => void;
  isDarkMode?: boolean;
}

export const AdminCommentCountsManager: React.FC<AdminCommentCountsManagerProps> = ({
  posts,
  comments,
  onRefreshData,
  onSelectPost,
  isDarkMode = true
}) => {
  // Navigation tabs within Comment Manager
  const [activeTab, setActiveTab] = useState<'overview' | 'posts_counts' | 'moderation'>('posts_counts');
  
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'comments_desc' | 'comments_asc' | 'views_desc' | 'date_desc' | 'title'>('comments_desc');
  const [commentFilter, setCommentFilter] = useState<'all' | 'viral' | 'high' | 'mid' | 'low' | 'zero'>('all');
  
  // Moderation filter & AI Comment Tools
  const [modStatusFilter, setModStatusFilter] = useState<'all' | 'approved' | 'pending' | 'spam' | 'hidden' | 'sample'>('all');
  const [isScanningSpam, setIsScanningSpam] = useState(false);
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [isSuggestingAiReply, setIsSuggestingAiReply] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const POSTS_PER_PAGE = 25;

  // Edit / Calibration Modal State
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [inputCommentCount, setInputCommentCount] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Bulk Migration State
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState<{ current: number; total: number; title: string } | null>(null);
  const [migrationResult, setMigrationResult] = useState<{ updated: number; failed: number; message: string } | null>(null);

  // Categories list extraction
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    posts.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return ['All', ...Array.from(set).sort()];
  }, [posts]);

  // Global Comment & Engagement Statistics
  const stats = useMemo(() => {
    let totalPublicComments = 0;
    let totalRealApprovedComments = 0;
    let maxComments = 0;
    let topPost: BlogPost | null = null;

    posts.forEach(p => {
      const c = getPostCommentCount(p, comments);
      totalPublicComments += c;
      const real = getRealApprovedCommentsCount(p, comments);
      totalRealApprovedComments += real;

      if (c > maxComments) {
        maxComments = c;
        topPost = p;
      }
    });

    const avgComments = posts.length > 0 ? Math.round(totalPublicComments / posts.length) : 0;
    const pendingComments = comments.filter(c => c.isApproved === false || c.status === 'pending');
    const hiddenComments = comments.filter(c => c.status === 'hidden' || c.status === 'rejected');

    return {
      totalPosts: posts.length,
      totalPublicComments,
      totalRealApprovedComments,
      totalRawCommentsLogged: comments.length,
      pendingCount: pendingComments.length,
      hiddenCount: hiddenComments.length,
      avgComments,
      topPost,
      maxComments
    };
  }, [posts, comments]);

  // Filter & Sort Posts
  const filteredPosts = useMemo(() => {
    let list = [...posts];

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(p => 
        p.title.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.slug && p.slug.toLowerCase().includes(q))
      );
    }

    if (selectedCategory !== 'All') {
      list = list.filter(p => p.category === selectedCategory);
    }

    if (commentFilter !== 'all') {
      list = list.filter(p => {
        const c = getPostCommentCount(p, comments);
        if (commentFilter === 'viral') return c >= 1000; // >= 1K comments
        if (commentFilter === 'high') return c >= 100 && c < 1000; // 100 - 999 comments
        if (commentFilter === 'mid') return c >= 25 && c < 100; // 25 - 99 comments
        if (commentFilter === 'low') return c > 0 && c < 25; // 1 - 24 comments
        if (commentFilter === 'zero') return c === 0;
        return true;
      });
    }

    list.sort((a, b) => {
      const cA = getPostCommentCount(a, comments);
      const cB = getPostCommentCount(b, comments);
      if (sortBy === 'comments_desc') return cB - cA;
      if (sortBy === 'comments_asc') return cA - cB;
      if (sortBy === 'views_desc') return getPostViewCount(b) - getPostViewCount(a);
      if (sortBy === 'date_desc') {
        const dA = new Date(a.publishedAt || 0).getTime();
        const dB = new Date(b.publishedAt || 0).getTime();
        return dB - dA;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return list;
  }, [posts, comments, searchTerm, selectedCategory, commentFilter, sortBy]);

  const totalPages = Math.ceil(filteredPosts.length / POSTS_PER_PAGE) || 1;
  const paginatedPosts = useMemo(() => {
    const start = (currentPage - 1) * POSTS_PER_PAGE;
    return filteredPosts.slice(start, start + POSTS_PER_PAGE);
  }, [filteredPosts, currentPage]);

  // Filter Comments for moderation view
  const filteredComments = useMemo(() => {
    let list = [...comments];

    if (modStatusFilter !== 'all') {
      list = list.filter(c => {
        if (modStatusFilter === 'sample') return c.isSample === true || c.isDemo === true;
        if (modStatusFilter === 'spam') return c.isSpam === true || c.status === 'spam';
        if (modStatusFilter === 'approved') return !c.isSample && !c.isSpam && c.isApproved !== false && c.status !== 'hidden' && c.status !== 'rejected' && c.status !== 'deleted';
        if (modStatusFilter === 'pending') return !c.isSample && (c.isApproved === false || c.status === 'pending');
        if (modStatusFilter === 'hidden') return c.status === 'hidden' || c.status === 'rejected';
        return true;
      });
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(c => 
        (c.authorName && c.authorName.toLowerCase().includes(q)) ||
        (c.authorEmail && c.authorEmail.toLowerCase().includes(q)) ||
        (c.content && c.content.toLowerCase().includes(q)) ||
        (c.postId && c.postId.toLowerCase().includes(q)) ||
        (c.postSlug && c.postSlug.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime());
  }, [comments, modStatusFilter, searchTerm]);

  // Open edit modal for post
  const handleOpenEdit = (post: BlogPost) => {
    setEditingPost(post);
    setInputCommentCount(String(getPostCommentCount(post, comments)));
    setActionNotice(null);
  };

  // Save comment count
  const handleSaveCommentCount = async () => {
    if (!editingPost) return;
    const parsed = parseInt(inputCommentCount.replace(/,/g, '').trim(), 10);
    if (isNaN(parsed) || parsed < 0) {
      setActionNotice({ type: 'error', message: 'Please enter a valid non-negative integer (e.g. 10, 120, 1200).' });
      return;
    }

    if (parsed > MAX_ALLOWED_COMMENTS) {
      setActionNotice({ type: 'error', message: `Comment count cannot exceed ${MAX_ALLOWED_COMMENTS.toLocaleString()}.` });
      return;
    }

    setIsSaving(true);
    setActionNotice(null);

    try {
      await setPostCommentCount(editingPost.id, parsed);
      editingPost.commentCount = parsed;
      editingPost.legacyCommentCount = parsed;
      
      setActionNotice({ 
        type: 'success', 
        message: `Updated comment count for "${editingPost.title.substring(0, 30)}..." to ${formatExactCommentCount(parsed)} (${formatCommentCount(parsed)} comments).` 
      });

      if (onRefreshData) {
        await onRefreshData();
      }

      setTimeout(() => {
        setEditingPost(null);
      }, 1200);
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Failed to update comment count in database.' });
    } finally {
      setIsSaving(false);
    }
  };

  // Reset comment count
  const handleResetToBaseline = async (post: BlogPost) => {
    const realApproved = getRealApprovedCommentsCount(post, comments);
    if (!confirm(`Reset comment count for "${post.title}" back to actual real approved comments (${realApproved})?`)) return;

    try {
      await resetPostCommentCount(post.id, realApproved);
      post.commentCount = realApproved;
      if (onRefreshData) onRefreshData();
    } catch (err) {
      alert("Failed to reset comment count.");
    }
  };

  // Bulk Migrate & Sync All Posts
  const handleBulkMigrate = async () => {
    if (!confirm(`Synchronize and calibrate comment counts across all ${posts.length} blog posts in the database? This updates all database documents persistently.`)) {
      return;
    }

    setIsMigrating(true);
    setMigrationResult(null);

    try {
      const result = await migratePostsCommentCounts(posts, comments, (current, total, title) => {
        setMigrationProgress({ current, total, title });
      });

      setMigrationResult({
        updated: result.updated,
        failed: result.failed,
        message: `Successfully synchronized ${result.updated} blog posts in database.`
      });

      if (onRefreshData) {
        await onRefreshData();
      }
    } catch (err: any) {
      setMigrationResult({
        updated: 0,
        failed: posts.length,
        message: err?.message || 'Error occurred during bulk migration.'
      });
    } finally {
      setIsMigrating(false);
      setMigrationProgress(null);
    }
  };

  // Quick Preset setter
  const applyPreset = (value: number) => {
    setInputCommentCount(String(value));
  };

  return (
    <div className={`space-y-6 text-left ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>
      
      {/* Top Header & Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 font-mono text-[11px] font-bold uppercase tracking-wider">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>TonyGists Comment Count & Discussion Engine</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-display font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span>Public Comment Counts & Discussion Manager</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Live database synchronization for public comment counts, reader discussions, real-time increments, and granular post calibration.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            onClick={() => onRefreshData && onRefreshData()}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-750 text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
            title="Refresh database records"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>Sync</span>
          </button>

          <button
            onClick={handleBulkMigrate}
            disabled={isMigrating}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
            title="Calibrate and populate comment counts on all posts"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{isMigrating ? 'Migrating...' : 'Bulk Sync All Posts'}</span>
          </button>
        </div>
      </div>

      {/* Migration Progress Bar if Active */}
      {isMigrating && migrationProgress && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-2">
          <div className="flex justify-between items-center text-xs font-mono font-bold">
            <span>Synchronizing Post Comment Counts: {migrationProgress.current} / {migrationProgress.total}</span>
            <span>{Math.round((migrationProgress.current / migrationProgress.total) * 100)}%</span>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div 
              className="bg-rose-500 h-full transition-all duration-150" 
              style={{ width: `${(migrationProgress.current / migrationProgress.total) * 100}%` }}
            />
          </div>
          <p className="text-[11px] truncate text-slate-400 font-mono">Current: {migrationProgress.title}</p>
        </div>
      )}

      {migrationResult && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-between text-xs font-semibold">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{migrationResult.message}</span>
          </div>
          <button 
            onClick={() => setMigrationResult(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center space-x-2 border-b border-slate-200 dark:border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('posts_counts')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center space-x-2 cursor-pointer ${
            activeTab === 'posts_counts'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Post Comment Counts ({filteredPosts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('moderation')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center space-x-2 cursor-pointer ${
            activeTab === 'moderation'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Moderate Comments List ({comments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center space-x-2 cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Analytics & Leaderboard</span>
        </button>
      </div>

      {/* Metric Cards Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <p className="text-[11px] uppercase font-mono text-slate-500 font-bold">Total Public Comments</p>
          <p className="text-xl sm:text-2xl font-black font-mono text-rose-500">
            {formatCommentCount(stats.totalPublicComments)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono">{formatExactCommentCount(stats.totalPublicComments)} total across articles</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <p className="text-[11px] uppercase font-mono text-slate-500 font-bold">Approved Comments</p>
          <p className="text-xl sm:text-2xl font-black font-mono text-emerald-500">
            {formatCommentCount(stats.totalRealApprovedComments)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono">Published reader contributions</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <p className="text-[11px] uppercase font-mono text-slate-500 font-bold">Avg Comments / Article</p>
          <p className="text-xl sm:text-2xl font-black font-mono text-indigo-400">
            {formatCommentCount(stats.avgComments)}
          </p>
          <p className="text-[10px] text-slate-400 font-mono">{stats.totalPosts} articles cataloged</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <p className="text-[11px] uppercase font-mono text-slate-500 font-bold">Most Discussed Story</p>
          <p className="text-xl sm:text-2xl font-black font-mono text-amber-500">
            {formatCommentCount(stats.maxComments)}
          </p>
          <p className="text-[10px] text-slate-400 truncate" title={stats.topPost?.title || 'None'}>
            {stats.topPost?.title || 'None'}
          </p>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: POST COMMENT COUNTS & CALIBRATION TABLE */}
      {/* ========================================================================= */}
      {activeTab === 'posts_counts' && (
        <div className="space-y-4">
          
          {/* Controls Bar: Search, Category, Sort, Filters */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search posts by title, category, slug..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500"
              />
            </div>

            {/* Category Filter */}
            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-500 font-mono">Category:</span>
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
              >
                {categoriesList.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Engagement Filter */}
            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-500 font-mono">Count Range:</span>
              <select
                value={commentFilter}
                onChange={(e) => {
                  setCommentFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
              >
                <option value="all">All Ranges</option>
                <option value="viral">Viral (1K+ comments)</option>
                <option value="high">High (100 - 999 comments)</option>
                <option value="mid">Medium (25 - 99 comments)</option>
                <option value="low">Low (1 - 24 comments)</option>
                <option value="zero">Zero (0 comments)</option>
              </select>
            </div>

            {/* Sort order */}
            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-500 font-mono">Sort By:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
              >
                <option value="comments_desc">Most Comments (High to Low)</option>
                <option value="comments_asc">Fewest Comments (Low to High)</option>
                <option value="views_desc">Most Views</option>
                <option value="date_desc">Newest Published</option>
                <option value="title">Alphabetical Title</option>
              </select>
            </div>

          </div>

          {/* Table of Posts & Comment Counts */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono uppercase text-[10px]">
                    <th className="py-3.5 px-4">Article Title & Category</th>
                    <th className="py-3.5 px-4">Views</th>
                    <th className="py-3.5 px-4">Public Comment Count</th>
                    <th className="py-3.5 px-4">Real Approved</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                  {paginatedPosts.length > 0 ? (
                    paginatedPosts.map((post) => {
                      const commentCount = getPostCommentCount(post, comments);
                      const realApproved = getRealApprovedCommentsCount(post, comments);
                      const viewsCount = getPostViewCount(post);

                      return (
                        <tr 
                          key={post.id} 
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-850/50 transition-colors group"
                        >
                          {/* Title & category */}
                          <td className="py-3.5 px-4 max-w-md">
                            <div className="space-y-1">
                              <p className="font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-rose-500 transition-colors">
                                {post.title}
                              </p>
                              <div className="flex items-center space-x-2 text-[10px] text-slate-400 font-mono">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                                  {post.category || 'General'}
                                </span>
                                <span>ID: {post.id.substring(0, 12)}...</span>
                              </div>
                            </div>
                          </td>

                          {/* Views */}
                          <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap" title={`${formatExactViewCount(viewsCount)} views`}>
                            <span className="flex items-center space-x-1">
                              <Eye className="w-3.5 h-3.5 text-slate-400" />
                              <span>{formatViewCount(viewsCount)} views</span>
                            </span>
                          </td>

                          {/* Public Comment Count */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-mono font-bold text-xs" title={`${formatExactCommentCount(commentCount)} comments in database`}>
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{formatCommentCount(commentCount)} comments</span>
                            </div>
                          </td>

                          {/* Real Approved */}
                          <td className="py-3.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                            <span className="inline-flex items-center space-x-1">
                              <CheckCircle className="w-3 h-3 text-emerald-500" />
                              <span>{realApproved} real</span>
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-2">
                              
                              <button
                                onClick={() => handleOpenEdit(post)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-500 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition-all flex items-center space-x-1 cursor-pointer"
                                title="Calibrate comment count"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Set Count</span>
                              </button>

                              <button
                                onClick={() => handleResetToBaseline(post)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Reset count to real baseline"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>

                              {onSelectPost && (
                                <button
                                  onClick={() => onSelectPost(post.slug || post.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="View article page"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              )}

                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        No blog posts match your current search and filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination footer */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono text-slate-500">
                <span>Showing page {currentPage} of {totalPages} ({filteredPosts.length} posts)</span>
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: COMMENT MODERATION & READER DISCUSSIONS */}
      {/* ========================================================================= */}
      {activeTab === 'moderation' && (
        <div className="space-y-4">
          
          {/* Moderation Filter Controls + AI Spam Scan */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500 font-mono">Status:</span>
              <div className="flex flex-wrap items-center gap-1">
                {(['all', 'approved', 'pending', 'spam', 'hidden', 'sample'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setModStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                      modStatusFilter === st
                        ? 'bg-rose-600 text-white'
                        : 'bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-rose-500'
                    }`}
                  >
                    {st === 'sample' ? 'Test Samples' : st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={isScanningSpam}
                onClick={async () => {
                  setIsScanningSpam(true);
                  try {
                    const res = await fetchAdminApi('/api/admin/comments/auto-moderate', { method: 'POST' });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && data?.success) {
                      setActionNotice({ type: 'success', message: `AI Spam Scan completed: ${data.flaggedSpam || 0} spam flagged, ${data.autoApproved || 0} clean approved.` });
                      if (onRefreshData) await onRefreshData();
                    } else {
                      setActionNotice({ type: 'error', message: data?.error || 'Unauthorized administrator access required for AI Spam Scan.' });
                    }
                  } finally {
                    setIsScanningSpam(false);
                  }
                }}
                className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isScanningSpam ? 'Scanning...' : 'Run AI Spam Scan'}
              </button>
            </div>

            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search comments or authors..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {/* Comments List */}
          <div className="space-y-3">
            {filteredComments.length > 0 ? (
              filteredComments.slice(0, 50).map(c => {
                const targetPost = posts.find(p => p.id === c.postId || p.slug === c.postSlug || p.id === c.postSlug);
                const isApproved = c.isApproved !== false && !c.isSpam && c.status !== 'spam' && c.status !== 'hidden' && c.status !== 'rejected' && c.status !== 'deleted';

                return (
                  <div 
                    key={c.id} 
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-4 text-xs"
                  >
                    <div className="flex items-start space-x-3 w-full">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        {c.authorPhotoUrl ? (
                          <img referrerPolicy="no-referrer" src={c.authorPhotoUrl} alt={c.authorName} className="w-full h-full object-cover rounded-xl" />
                        ) : (
                          <span>{(c.authorName || 'U')[0]}</span>
                        )}
                      </div>

                      <div className="space-y-1.5 w-full">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{c.authorName}</span>
                          {c.authorEmail && <span className="text-[10px] text-slate-400 font-mono">({c.authorEmail})</span>}

                          {c.isSample && (
                            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 font-mono text-[9px] font-bold uppercase">
                              AI Test Sample (Never Live)
                            </span>
                          )}

                          {(c.isSpam || (c.spamScore || 0) >= 40) && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 font-mono text-[9px] font-bold uppercase">
                              Spam Score: {c.spamScore ?? 0}%
                            </span>
                          )}
                          
                          <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase font-bold ${
                            isApproved 
                              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                              : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                          }`}>
                            {isApproved ? 'Approved / Live' : (c.status || 'Pending')}
                          </span>

                          <span className="text-[10px] text-slate-400 font-mono ml-auto">
                            {c.publishedAt ? new Date(c.publishedAt).toLocaleDateString() : 'Recent'}
                          </span>
                        </div>

                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                          {c.content}
                        </p>

                        {Array.isArray(c.replies) && c.replies.length > 0 && (
                          <div className="pl-3 border-l-2 border-rose-500/40 space-y-1.5">
                            {c.replies.map((rep) => (
                              <div key={rep.id} className="p-2 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px]">
                                <span className="font-bold text-rose-400">{rep.authorName}: </span>
                                <span className="text-slate-300">{rep.content}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {replyTargetId === c.id && (
                          <div className="p-2.5 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-2">
                            <textarea
                              rows={2}
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder="Write an official admin reply..."
                              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isSuggestingAiReply}
                                onClick={async () => {
                                  setIsSuggestingAiReply(true);
                                  try {
                                    const res = await fetchAdminApi('/api/admin/comments/ai-assist', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        mode: 'suggest_reply',
                                        commentContent: c.content,
                                        postTitle: targetPost?.title || c.postSlug || 'Article',
                                        authorName: c.authorName,
                                      }),
                                    });
                                    const data = await res.json().catch(() => ({}));
                                    if (res.ok && data?.suggestedReply) {
                                      setReplyDraft(data.suggestedReply);
                                    } else if (!res.ok) {
                                      setActionNotice({ type: 'error', message: data?.error || 'Failed to generate AI reply suggestion.' });
                                    }
                                  } finally {
                                    setIsSuggestingAiReply(false);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 font-bold text-[10px] cursor-pointer"
                              >
                                {isSuggestingAiReply ? 'Thinking...' : 'AI Suggest Reply'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setReplyTargetId(null)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!replyDraft.trim()) return;
                                  const res = await fetchAdminApi(`/api/admin/comments/${encodeURIComponent(c.id)}/reply`, {
                                    method: 'POST',
                                    body: JSON.stringify({ content: replyDraft.trim(), postId: c.postId }),
                                  });
                                  if (res.ok) {
                                    setReplyTargetId(null);
                                    setReplyDraft('');
                                    if (onRefreshData) onRefreshData();
                                  } else {
                                    const errData = await res.json().catch(() => ({}));
                                    setActionNotice({ type: 'error', message: errData?.error || 'Failed to post admin reply.' });
                                  }
                                }}
                                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold text-[10px] cursor-pointer"
                              >
                                Send Reply
                              </button>
                            </div>
                          </div>
                        )}

                        {targetPost && (
                          <p className="text-[10px] text-slate-400 font-mono">
                            Article: <span className="font-bold text-rose-500">{targetPost.title}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Moderation Actions */}
                    <div className="flex md:flex-col items-center gap-1.5 shrink-0 self-end md:self-start">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTargetId(replyTargetId === c.id ? null : c.id);
                          setReplyDraft('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 font-bold text-[10px] transition-all cursor-pointer"
                      >
                        Reply
                      </button>

                      {!isApproved ? (
                        <button
                          onClick={async () => {
                            await approveComment(c.id, c.postId);
                            if (onRefreshData) onRefreshData();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] transition-all flex items-center space-x-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      ) : (
                        <button
                          onClick={async () => {
                            await hideComment(c.id, c.postId);
                            if (onRefreshData) onRefreshData();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-amber-500 hover:text-white text-slate-700 dark:text-slate-300 font-bold text-[10px] transition-all flex items-center space-x-1 cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>Hide</span>
                        </button>
                      )}

                      <button
                        onClick={async () => {
                          if (!confirm("Permanently delete this comment?")) return;
                          await deleteComment(c.id, c.postId);
                          if (onRefreshData) onRefreshData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-400 font-bold text-[10px] transition-all flex items-center space-x-1 cursor-pointer"
                        title="Delete permanently"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>

                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                No comments logged matching this filter.
              </div>
            )}
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ANALYTICS & LEADERBOARD */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center space-x-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <span>Top 10 Most Discussed Stories</span>
            </h3>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...posts]
                .sort((a, b) => getPostCommentCount(b, comments) - getPostCommentCount(a, comments))
                .slice(0, 10)
                .map((post, idx) => {
                  const count = getPostCommentCount(post, comments);
                  const views = getPostViewCount(post);

                  return (
                    <div key={post.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="w-6 font-mono font-black text-slate-400 text-sm">{idx + 1}.</span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">{post.title}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{post.category} • {formatViewCount(views)} views</p>
                        </div>
                      </div>

                      <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 font-mono font-bold shrink-0">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{formatCommentCount(count)} comments</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EDIT / CALIBRATION MODAL */}
      {/* ========================================================================= */}
      {editingPost && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl text-left animate-in fade-in zoom-in-95 duration-150">
            
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-mono text-[10px] font-bold uppercase">
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Public Comment Calibration</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                  {editingPost.title}
                </h3>
              </div>
              <button
                onClick={() => setEditingPost(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current Metrics Info */}
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <p className="text-[10px] text-slate-500 font-mono uppercase font-semibold">Real Approved Comments</p>
                <p className="text-sm font-bold font-mono text-emerald-500">
                  {getRealApprovedCommentsCount(editingPost, comments)} comments
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 font-mono uppercase font-semibold">Current Public Display</p>
                <p className="text-sm font-bold font-mono text-rose-500">
                  {formatCommentCount(getPostCommentCount(editingPost, comments))} ({formatExactCommentCount(getPostCommentCount(editingPost, comments))})
                </p>
              </div>
            </div>

            {/* Input & Form */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Target Public Comment Count (Database Integer):
              </label>
              
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max={MAX_ALLOWED_COMMENTS}
                  value={inputCommentCount}
                  onChange={(e) => setInputCommentCount(e.target.value)}
                  placeholder="e.g. 40, 120, 1200, 5800"
                  className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-base font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-rose-500 shadow-inner"
                />
              </div>

              {/* Formatted Preview Badge */}
              <div className="flex items-center justify-between text-xs font-mono p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                <span className="text-slate-500">Public Display Preview:</span>
                <span className="font-bold text-rose-500">
                  💬 {formatCommentCount(inputCommentCount)} comments ({formatExactCommentCount(inputCommentCount)})
                </span>
              </div>

              {/* Preset Quick Chips */}
              <div className="space-y-1.5">
                <p className="text-[10px] text-slate-400 font-mono uppercase">Quick Engagement Presets:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 12, 27, 40, 85, 120, 450, 1200, 5800].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => applyPreset(val)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500 hover:text-white border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold transition-all cursor-pointer active:scale-95"
                    >
                      {formatCommentCount(val)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {actionNotice && (
              <div className={`p-3 rounded-xl text-xs font-semibold flex items-center space-x-2 ${
                actionNotice.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
              }`}>
                {actionNotice.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                <span>{actionNotice.message}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const real = getRealApprovedCommentsCount(editingPost, comments);
                  setInputCommentCount(String(real));
                }}
                className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Use Real Baseline ({getRealApprovedCommentsCount(editingPost, comments)})</span>
              </button>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingPost(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCommentCount}
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>{isSaving ? 'Saving...' : 'Save Public Count'}</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
