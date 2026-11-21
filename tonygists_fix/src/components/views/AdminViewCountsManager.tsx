import React, { useState, useMemo } from 'react';
import { 
  Eye, Search, Filter, RefreshCw, CheckCircle2, 
  RotateCcw, SlidersHorizontal, Sparkles, TrendingUp,
  ArrowUpDown, ExternalLink, Edit3, X, Check, AlertCircle,
  Database, ShieldCheck, Flame, BarChart3
} from 'lucide-react';
import { BlogPost } from '../../types';
import { 
  formatViewCount, 
  formatExactViewCount, 
  getPostViewCount, 
  setPostViewCount, 
  resetPostViewCount, 
  migratePostsViewCounts,
  MAX_ALLOWED_VIEWS
} from '../../lib/viewCount';

interface AdminViewCountsManagerProps {
  posts: BlogPost[];
  onRefreshPosts?: () => void | Promise<void>;
  isDarkMode?: boolean;
}

export const AdminViewCountsManager: React.FC<AdminViewCountsManagerProps> = ({
  posts,
  onRefreshPosts,
  isDarkMode = true
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'views_desc' | 'views_asc' | 'date_desc' | 'date_asc' | 'title'>('views_desc');
  const [viewFilter, setViewFilter] = useState<'all' | 'mega' | 'viral' | 'high' | 'mid' | 'low'>('all');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const POSTS_PER_PAGE = 25;

  // Edit / Set Modal State
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [inputViewCount, setInputViewCount] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Bulk Migration State
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationResult, setMigrationResult] = useState<{ updated: number; message: string } | null>(null);

  // Categories extraction
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    posts.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return ['All', ...Array.from(set).sort()];
  }, [posts]);

  // Global Statistics
  const stats = useMemo(() => {
    let totalViews = 0;
    let maxViews = 0;
    let topPost: BlogPost | null = null;

    posts.forEach(p => {
      const v = getPostViewCount(p);
      totalViews += v;
      if (v > maxViews) {
        maxViews = v;
        topPost = p;
      }
    });

    const avgViews = posts.length > 0 ? Math.round(totalViews / posts.length) : 0;

    return {
      totalPosts: posts.length,
      totalViews,
      avgViews,
      topPost,
      maxViews
    };
  }, [posts]);

  // Filter & Sort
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

    if (viewFilter !== 'all') {
      list = list.filter(p => {
        const v = getPostViewCount(p);
        if (viewFilter === 'mega') return v >= 100000000; // >= 100M
        if (viewFilter === 'viral') return v >= 10000000 && v < 100000000; // 10M - 100M
        if (viewFilter === 'high') return v >= 1000000 && v < 10000000; // 1M - 10M
        if (viewFilter === 'mid') return v >= 100000 && v < 1000000; // 100K - 1M
        if (viewFilter === 'low') return v < 100000; // < 100K
        return true;
      });
    }

    list.sort((a, b) => {
      const vA = getPostViewCount(a);
      const vB = getPostViewCount(b);
      if (sortBy === 'views_desc') return vB - vA;
      if (sortBy === 'views_asc') return vA - vB;
      if (sortBy === 'date_desc') {
        const dA = new Date(a.publishedAt || 0).getTime();
        const dB = new Date(b.publishedAt || 0).getTime();
        return dB - dA;
      }
      if (sortBy === 'date_asc') {
        const dA = new Date(a.publishedAt || 0).getTime();
        const dB = new Date(b.publishedAt || 0).getTime();
        return dA - dB;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return list;
  }, [posts, searchTerm, selectedCategory, viewFilter, sortBy]);

  const totalPages = Math.ceil(filteredPosts.length / POSTS_PER_PAGE) || 1;
  const paginatedPosts = useMemo(() => {
    const start = (currentPage - 1) * POSTS_PER_PAGE;
    return filteredPosts.slice(start, start + POSTS_PER_PAGE);
  }, [filteredPosts, currentPage]);

  const handleOpenEdit = (post: BlogPost) => {
    setEditingPost(post);
    setInputViewCount(String(getPostViewCount(post)));
    setActionNotice(null);
  };

  const handleSaveViewCount = async () => {
    if (!editingPost) return;
    const num = parseInt(inputViewCount.replace(/[^0-9]/g, ''), 10);
    if (isNaN(num) || num < 0) {
      setActionNotice({ type: 'error', message: 'Please enter a valid non-negative integer number.' });
      return;
    }
    if (num > MAX_ALLOWED_VIEWS) {
      setActionNotice({ type: 'error', message: `View count cannot exceed ${MAX_ALLOWED_VIEWS.toLocaleString()} (1 Billion max).` });
      return;
    }

    setIsSaving(true);
    try {
      const ok = await setPostViewCount(editingPost.id, num);
      if (ok) {
        editingPost.viewCount = num;
        editingPost.views = num;
        setActionNotice({ type: 'success', message: `Updated view count for "${editingPost.title.substring(0, 40)}..." to ${formatViewCount(num)} (${formatExactViewCount(num)} views).` });
        if (onRefreshPosts) await onRefreshPosts();
        setTimeout(() => {
          setEditingPost(null);
        }, 1200);
      } else {
        setActionNotice({ type: 'error', message: 'Failed to update view count on server.' });
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Exception setting view count.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetViewCount = async (post: BlogPost) => {
    const confirmReset = window.confirm(`Reset view count for "${post.title}" to its persistent organic initial baseline?`);
    if (!confirmReset) return;

    try {
      const ok = await resetPostViewCount(post.id, true);
      if (ok) {
        const baselineViews = getPostViewCount(post);
        post.viewCount = baselineViews;
        post.views = baselineViews;
        setActionNotice({ type: 'success', message: `Reset views for "${post.title.substring(0, 30)}..." to baseline (${formatViewCount(baselineViews)}).` });
        if (onRefreshPosts) await onRefreshPosts();
      } else {
        setActionNotice({ type: 'error', message: 'Failed to reset view count.' });
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err?.message || 'Error resetting view count.' });
    }
  };

  const handleBulkMigrate = async () => {
    const confirmMigrate = window.confirm(`Scan and ensure all ${posts.length.toLocaleString()} posts have verified, persistent public view counts in database/cache?`);
    if (!confirmMigrate) return;

    setIsMigrating(true);
    setMigrationResult(null);
    try {
      const res = await migratePostsViewCounts(posts);
      setMigrationResult({
        updated: res.updatedCount,
        message: `Successfully verified and synchronized ${res.updatedCount.toLocaleString()} posts with persistent public view counters!`
      });
      if (onRefreshPosts) await onRefreshPosts();
    } catch (err: any) {
      setMigrationResult({
        updated: 0,
        message: `Migration notice: ${err?.message || err}`
      });
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div className={`space-y-6 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`} id="admin-view-count-manager">
      
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-rose-950/40 via-slate-900 to-indigo-950/40 border border-rose-500/20 shadow-lg">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono text-[11px] font-bold uppercase tracking-wider">
            <Eye className="w-3.5 h-3.5" />
            <span>Public View Count Management</span>
          </div>
          <h2 className="text-xl md:text-2xl font-bold font-display text-white">
            Blog Post Public View System
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Manage, audit, and calibrate public view counts across all articles. Large numbers format automatically (e.g. 5.2M, 250K, 1B max) and remain persistent across page refreshes.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleBulkMigrate}
            disabled={isMigrating}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-xs shadow-md transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
            title="Ensure all posts have verified view count entries"
          >
            {isMigrating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Synchronizing...</span>
              </>
            ) : (
              <>
                <Database className="w-4 h-4" />
                <span>Bulk Sync & Migrate</span>
              </>
            )}
          </button>

          {onRefreshPosts && (
            <button
              onClick={() => onRefreshPosts()}
              className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh Post Views Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Migration / Action Alerts */}
      {migrationResult && (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center space-x-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="flex-1 font-medium">{migrationResult.message}</p>
          <button onClick={() => setMigrationResult(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div className={`p-4 rounded-xl text-xs flex items-center space-x-3 ${
          actionNotice.type === 'success' 
            ? 'bg-emerald-950/40 border border-emerald-500/30 text-emerald-300' 
            : 'bg-rose-950/40 border border-rose-500/30 text-rose-300'
        }`}>
          {actionNotice.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <p className="flex-1 font-medium">{actionNotice.message}</p>
          <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Metrics Overview Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-1">
          <p className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider">Total Indexed Posts</p>
          <p className="text-2xl font-bold font-mono text-white">{stats.totalPosts.toLocaleString()}</p>
          <span className="text-[10px] text-slate-400 font-mono">100% active coverage</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-1">
          <p className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider">Total Public Views</p>
          <p className="text-2xl font-bold font-mono text-rose-400 flex items-center gap-1.5">
            <Eye className="w-5 h-5" />
            <span>{formatViewCount(stats.totalViews)}</span>
          </p>
          <span className="text-[10px] text-slate-400 font-mono" title={`${stats.totalViews.toLocaleString()} exact views`}>
            {formatExactViewCount(stats.totalViews)} total hits
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-1">
          <p className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider">Average per Post</p>
          <p className="text-2xl font-bold font-mono text-amber-400 flex items-center gap-1.5">
            <TrendingUp className="w-5 h-5" />
            <span>{formatViewCount(stats.avgViews)}</span>
          </p>
          <span className="text-[10px] text-slate-400 font-mono">{formatExactViewCount(stats.avgViews)} avg views</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-1">
          <p className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider">Highest Viewed Post</p>
          <p className="text-2xl font-bold font-mono text-emerald-400 flex items-center gap-1.5">
            <Flame className="w-5 h-5" />
            <span>{formatViewCount(stats.maxViews)}</span>
          </p>
          <span className="text-[10px] text-slate-400 truncate block font-mono">
            {stats.topPost ? stats.topPost.title.substring(0, 24) + '...' : 'None'}
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          
          {/* Keyword Search */}
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search post title, category, or slug..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-rose-500"
            >
              {categoriesList.map(cat => (
                <option key={cat} value={cat}>Category: {cat}</option>
              ))}
            </select>
          </div>

          {/* View Tier Filter */}
          <div>
            <select
              value={viewFilter}
              onChange={(e: any) => {
                setViewFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-rose-500"
            >
              <option value="all">Views: All Brackets</option>
              <option value="mega">Mega Reach (100M+)</option>
              <option value="viral">Viral (10M - 100M)</option>
              <option value="high">High Reach (1M - 10M)</option>
              <option value="mid">Mid Tier (100K - 1M)</option>
              <option value="low">Emerging (&lt; 100K)</option>
            </select>
          </div>

        </div>

        {/* Sort Selector & Count summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60 text-xs">
          <div className="flex items-center space-x-2">
            <span className="text-slate-500 font-mono text-[11px]">Sort By:</span>
            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-300 font-mono focus:outline-none focus:border-rose-500"
            >
              <option value="views_desc">🔥 Most Views (Highest First)</option>
              <option value="views_asc">🧊 Lowest Views First</option>
              <option value="date_desc">⏱️ Newest Published</option>
              <option value="date_asc">⏳ Oldest Published</option>
              <option value="title">🔤 Title (A-Z)</option>
            </select>
          </div>

          <p className="text-slate-400 font-mono text-[11px]">
            Showing <strong className="text-white">{filteredPosts.length.toLocaleString()}</strong> articles matching filters
          </p>
        </div>
      </div>

      {/* Main Posts View Counts Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/90 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
            <tr>
              <th className="p-3.5">#</th>
              <th className="p-3.5">Article Title</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Published</th>
              <th className="p-3.5">Public View Count</th>
              <th className="p-3.5">Exact Counter</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {paginatedPosts.length > 0 ? (
              paginatedPosts.map((p, idx) => {
                const globalIdx = (currentPage - 1) * POSTS_PER_PAGE + idx + 1;
                const viewCount = getPostViewCount(p);
                const isTopTier = viewCount >= 1000000;

                return (
                  <tr key={p.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="p-3.5 font-mono text-slate-500 text-[11px]">{globalIdx}</td>
                    
                    <td className="p-3.5 max-w-sm">
                      <div className="flex items-start space-x-2.5">
                        {p.imageUrl && (
                          <img 
                            src={p.imageUrl} 
                            alt="" 
                            className="w-10 h-10 rounded-lg object-cover bg-slate-900 shrink-0 border border-slate-800"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-semibold text-white line-clamp-1 hover:text-rose-400 transition-colors">
                            {p.title}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono truncate">
                            /blog/{p.slug || p.id}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="p-3.5 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 font-mono text-[10px] text-rose-400 font-semibold uppercase">
                        {p.category || 'General'}
                      </span>
                    </td>

                    <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-slate-400">
                      {p.publishedAt ? new Date(p.publishedAt).toLocaleDateString() : 'N/A'}
                    </td>

                    <td className="p-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono font-bold text-xs">
                        <Eye className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>{formatViewCount(viewCount)} views</span>
                      </div>
                    </td>

                    <td className="p-3.5 whitespace-nowrap font-mono text-xs text-slate-300">
                      {formatExactViewCount(viewCount)}
                    </td>

                    <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        onClick={() => handleOpenEdit(p)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold transition-colors inline-flex items-center space-x-1 cursor-pointer"
                        title="Set View Count"
                      >
                        <Edit3 className="w-3 h-3 text-amber-400" />
                        <span>Set Views</span>
                      </button>

                      <button
                        onClick={() => handleResetViewCount(p)}
                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white text-[11px] font-mono transition-colors cursor-pointer"
                        title="Reset to Baseline"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>

                      <a
                        href={`/blog/${p.slug || p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white text-[11px] transition-colors inline-flex items-center"
                        title="Open Article in New Tab"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="p-12 text-center text-slate-500 font-mono">
                  No blog articles found matching the selected filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500 font-mono">
            Page {currentPage} of {totalPages} ({filteredPosts.length.toLocaleString()} items)
          </p>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 disabled:opacity-40 hover:bg-slate-800 cursor-pointer font-mono"
            >
              Previous
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 disabled:opacity-40 hover:bg-slate-800 cursor-pointer font-mono"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Set View Count Modal Dialog */}
      {editingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-6 text-left relative">
            
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono font-bold text-amber-400 flex items-center gap-1">
                  <Edit3 className="w-3 h-3" />
                  <span>Admin View Override</span>
                </span>
                <h3 className="text-lg font-bold text-white line-clamp-1">
                  Set View Count for Article
                </h3>
              </div>
              <button 
                onClick={() => setEditingPost(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-300 font-semibold">{editingPost.title}</p>
              <p className="text-[10px] text-slate-500 font-mono">ID: {editingPost.id} &bull; Slug: /blog/{editingPost.slug || editingPost.id}</p>
            </div>

            {/* Input & Live Formatted Output Preview */}
            <div className="space-y-3 p-4 rounded-2xl bg-slate-950 border border-slate-800">
              <label className="block text-xs font-mono text-slate-400 font-bold uppercase">
                Target View Count (Integer number &le; 1,000,000,000)
              </label>
              
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max={MAX_ALLOWED_VIEWS}
                  value={inputViewCount}
                  onChange={(e) => setInputViewCount(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl text-lg font-mono text-white focus:outline-none focus:border-rose-500"
                  placeholder="e.g. 5200000"
                />
              </div>

              {/* Live Preview Pill */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <span className="text-[11px] text-slate-400 font-mono">Public Formatted Display:</span>
                <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 font-mono font-bold text-xs">
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {formatViewCount(parseInt(inputViewCount || '0', 10))} views ({formatExactViewCount(parseInt(inputViewCount || '0', 10))})
                  </span>
                </span>
              </div>
            </div>

            {/* Quick Adjustment Presets */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-mono uppercase text-slate-500 font-bold">Quick Presets</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: '50K', val: 50000 },
                  { label: '250K', val: 250000 },
                  { label: '1.2M', val: 1200000 },
                  { label: '5.2M', val: 5200000 },
                  { label: '25M', val: 25000000 },
                  { label: '100M', val: 100000000 }
                ].map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setInputViewCount(String(preset.val))}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => setEditingPost(null)}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveViewCount}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md flex items-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving to DB...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save View Count</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
