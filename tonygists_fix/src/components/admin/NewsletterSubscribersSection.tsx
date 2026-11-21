import React, { useState, useMemo } from 'react';
import {
  Mail, Users, Search, Copy, Check, Eye, X, RefreshCw,
  UserCheck, XCircle, ChevronLeft, ChevronRight, CheckCircle2, ShieldCheck,
  Calendar, Clock, Hash, Tag, Filter, Download, Plus, Trash2
} from 'lucide-react';
import { Subscriber } from '../../types';
import {
  parseToMs,
  formatSubscriberDate,
  formatSubscriberTime,
  formatSubscriberDateTime
} from '../../lib/db';
import { BulkSubscriberModal } from '../common/BulkSubscriberModal';

interface NewsletterSubscribersSectionProps {
  subscribers: Subscriber[];
  onRefresh: () => Promise<void>;
  isRefreshing: boolean;
  onResubscribe: (email: string) => Promise<void>;
  isResubscribingEmail: string | null;
  resubscribedSuccessEmail: string | null;
  onUnsubscribe: (email: string) => Promise<void>;
  isUnsubscribingEmail: string | null;
  onDeleteSubscriber?: (idOrEmail: string) => Promise<void>;
}

export const NewsletterSubscribersSection: React.FC<NewsletterSubscribersSectionProps> = ({
  subscribers,
  onRefresh,
  isRefreshing,
  onResubscribe,
  isResubscribingEmail,
  resubscribedSuccessEmail,
  onUnsubscribe,
  isUnsubscribingEmail,
  onDeleteSubscriber
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'unsubscribed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedSubscriber, setSelectedSubscriber] = useState<Subscriber | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [copiedAllStatus, setCopiedAllStatus] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkSuccessNotification, setBulkSuccessNotification] = useState<string | null>(null);

  // Copy email helper
  const handleCopyEmail = (email: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!email) return;
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2000);
  };

  // Copy all filtered emails helper
  const handleCopyAll = (emails: string[]) => {
    if (!emails.length) return;
    navigator.clipboard.writeText(emails.join(', '));
    setCopiedAllStatus(true);
    setTimeout(() => setCopiedAllStatus(false), 2500);
  };

  // Export CSV
  const handleExportCsv = (list: Subscriber[]) => {
    if (!list.length) return;
    const headers = ['Subscriber ID', 'Email', 'Status', 'Subscribed Date', 'Subscribed Time', 'Subscribed At ISO'];
    const rows = list.map(s => [
      `"${s.id || ''}"`,
      `"${s.email || ''}"`,
      `"${s.subscribed === false || s.status === 'unsubscribed' ? 'Unsubscribed' : 'Active'}"`,
      `"${formatSubscriberDate(s.subscribedAt || s.createdAt || s.resubscribedAt || s.updatedAt)}"`,
      `"${formatSubscriberTime(s.subscribedAt || s.createdAt || s.resubscribedAt || s.updatedAt)}"`,
      `"${s.subscribedAt || s.createdAt || s.updatedAt || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `tonygists_newsletter_subscribers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Sort strictly DESCENDING: newest subscription first
  const sortedSubscribers = useMemo(() => {
    if (!Array.isArray(subscribers)) return [];
    return [...subscribers].filter(Boolean).sort((a, b) => {
      const timeA = parseToMs(a?.subscribedAt || a?.createdAt || a?.resubscribedAt || a?.updatedAt);
      const timeB = parseToMs(b?.subscribedAt || b?.createdAt || b?.resubscribedAt || b?.updatedAt);
      return timeB - timeA;
    });
  }, [subscribers]);

  // Filter subscribers based on search term, status, and preferences
  const filteredSubscribers = useMemo(() => {
    return sortedSubscribers.filter(s => {
      if (!s) return false;
      const isUnsub = Boolean(s.subscribed === false || s.status === 'unsubscribed');

      // Search matching (email or subscriber id)
      const cleanQuery = searchTerm.trim().toLowerCase();
      const matchSearch =
        !cleanQuery ||
        (s.email && s.email.toLowerCase().includes(cleanQuery)) ||
        (s.id && s.id.toLowerCase().includes(cleanQuery)) ||
        (s.name && s.name.toLowerCase().includes(cleanQuery));

      // Status matching
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && !isUnsub) ||
        (statusFilter === 'unsubscribed' && isUnsub);

      // Category preference matching
      const matchCategory =
        categoryFilter === 'all' ||
        !s.preferences ||
        Boolean((s.preferences as any)[categoryFilter]);

      return matchSearch && matchStatus && matchCategory;
    });
  }, [sortedSubscribers, searchTerm, statusFilter, categoryFilter]);

  // Reset current page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, categoryFilter, pageSize]);

  // Metrics
  const validSubscribers = useMemo(() => (Array.isArray(subscribers) ? subscribers.filter(Boolean) : []), [subscribers]);
  const totalCount = validSubscribers.length;
  const activeCount = useMemo(() => {
    return validSubscribers.filter(s => s && s.subscribed !== false && s.status !== 'unsubscribed').length;
  }, [validSubscribers]);
  const unsubscribedCount = Math.max(0, totalCount - activeCount);

  // Pagination calculation
  const totalFiltered = filteredSubscribers.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalFiltered / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);

  const paginatedSubscribers = useMemo(() => {
    if (pageSize === 0) return filteredSubscribers;
    const startIdx = (effectivePage - 1) * pageSize;
    return filteredSubscribers.slice(startIdx, startIdx + pageSize);
  }, [filteredSubscribers, effectivePage, pageSize]);

  const startIndex = totalFiltered === 0 ? 0 : (effectivePage - 1) * (pageSize || totalFiltered) + 1;
  const endIndex = pageSize === 0 ? totalFiltered : Math.min(effectivePage * pageSize, totalFiltered);

  return (
    <div id="newsletter-subscribers-container" className="space-y-6 text-left">
      {/* SECTION HEADER & ACTIONS */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 relative overflow-hidden shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-850 pb-5">
          <div>
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-white text-lg font-display font-bold tracking-tight">
                  NEWSLETTER SUBSCRIBERS
                </h3>
                <p className="text-slate-400 text-xs mt-0.5">
                  Complete directory of real verified subscriber registrations with persistent subscription timestamps.
                </p>
              </div>
            </div>
          </div>

          {/* Top Actions: Bulk Add, Refresh & Export */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="bulk-add-subscribers-btn"
              type="button"
              onClick={() => setIsBulkModalOpen(true)}
              className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition-all transform active:scale-95 cursor-pointer shadow-sm shadow-rose-600/30"
              title="Add multiple subscribers at once by pasting email addresses"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bulk Add Subscribers</span>
            </button>

            <button
              id="refresh-subscribers-btn"
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-200 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-2 transition-colors cursor-pointer disabled:opacity-50"
              title="Re-query latest subscribers from database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-rose-400' : 'text-slate-400'}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Subscribers'}</span>
            </button>

            <button
              id="export-subscribers-btn"
              type="button"
              onClick={() => handleExportCsv(filteredSubscribers)}
              className="bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-200 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-2 transition-colors cursor-pointer"
              title="Download CSV export of subscribers"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* BULK SUCCESS BANNER */}
        {bulkSuccessNotification && (
          <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl flex items-center justify-between text-xs text-emerald-200 animate-in fade-in">
            <div className="flex items-center space-x-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{bulkSuccessNotification}</span>
            </div>
            <button
              type="button"
              onClick={() => setBulkSuccessNotification(null)}
              className="text-emerald-400 hover:text-white p-1 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* METRICS ROW */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-5">
          {/* Total Subscribers */}
          <div className="bg-slate-900/80 border border-slate-800/80 p-3.5 rounded-xl">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center justify-between">
              <span>Total Subscribers</span>
              <Users className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="text-2xl font-display font-bold text-white mt-1.5">
              {totalCount}
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-0.5">
              Database source of truth
            </div>
          </div>

          {/* Active Subscribers */}
          <div className="bg-emerald-950/20 border border-emerald-500/20 p-3.5 rounded-xl">
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center justify-between">
              <span>Active</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-2xl font-display font-bold text-emerald-300 mt-1.5">
              {activeCount}
            </div>
            <div className="text-[10px] text-emerald-400/70 font-mono mt-0.5">
              Ready for broadcasts
            </div>
          </div>

          {/* Unsubscribed */}
          <div className="bg-amber-950/20 border border-amber-500/20 p-3.5 rounded-xl">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold flex items-center justify-between">
              <span>Unsubscribed</span>
              <Filter className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-2xl font-display font-bold text-amber-300 mt-1.5">
              {unsubscribedCount}
            </div>
            <div className="text-[10px] text-amber-400/70 font-mono mt-0.5">
              Excluded from dispatches
            </div>
          </div>

          {/* Newest Subscription */}
          <div className="bg-slate-900/80 border border-slate-800/80 p-3.5 rounded-xl">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center justify-between">
              <span>Newest Subscriber</span>
              <Clock className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="text-xs font-bold text-white mt-1.5 truncate">
              {sortedSubscribers[0]?.email || 'None'}
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
              {sortedSubscribers[0]
                ? formatSubscriberDateTime(sortedSubscribers[0].subscribedAt || sortedSubscribers[0].createdAt || sortedSubscribers[0].updatedAt)
                : 'N/A'}
            </div>
          </div>
        </div>
      </div>

      {/* SUCCESS BANNER FOR RESUBSCRIPTION */}
      {resubscribedSuccessEmail && (
        <div className="flex items-center gap-2 p-3 bg-emerald-950/70 border border-emerald-500/50 rounded-xl text-xs font-mono text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Subscriber <strong className="text-white">{resubscribedSuccessEmail}</strong> has been successfully subscribed back and restored to the active audience!
          </span>
        </div>
      )}

      {/* DIRECTORY CONTROLS & TABLE */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
        {/* Controls Bar: Search, Status Filter, Category Filter, Per Page */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 border-b border-slate-850 pb-4">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              id="search-subscribers-input"
              type="text"
              placeholder="Search subscribers by email address or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-sans"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2.5 text-slate-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pickers */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <select
              id="subscribers-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-medium"
            >
              <option value="all">All Statuses ({totalCount})</option>
              <option value="active">Active Subscribers ({activeCount})</option>
              <option value="unsubscribed">Unsubscribed ({unsubscribedCount})</option>
            </select>

            {/* Category Preferences Filter */}
            <select
              id="subscribers-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-medium"
            >
              <option value="all">All Preference Topics</option>
              <option value="allUpdates">All Updates</option>
              <option value="blogPosts">Blog Posts</option>
              <option value="products">Products</option>
              <option value="portfolio">Portfolio</option>
              <option value="announcements">Announcements</option>
              <option value="specialUpdates">Special Updates</option>
            </select>

            {/* Page Size */}
            <select
              id="subscribers-page-size"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-mono font-medium"
            >
              <option value="25">25 per page</option>
              <option value="50">50 per page</option>
              <option value="100">100 per page</option>
              <option value="0">Show All ({totalFiltered})</option>
            </select>
          </div>
        </div>

        {/* Directory Sub-Header: Counts & Copy All */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs">
          <div className="text-slate-400 font-mono text-[11px]">
            {totalFiltered === 0 ? (
              <span>No subscribers matching filter</span>
            ) : (
              <span>
                Showing <strong className="text-white">{startIndex}–{endIndex}</strong> of <strong className="text-white">{totalFiltered}</strong> matching subscriber{totalFiltered === 1 ? '' : 's'}
                {totalFiltered < totalCount && (
                  <span className="text-slate-500 ml-1.5">({totalCount} total in database)</span>
                )}
              </span>
            )}
          </div>

          {totalFiltered > 0 && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                id="copy-all-subscribers-btn"
                type="button"
                onClick={() => handleCopyAll(filteredSubscribers.map(s => s.email).filter(Boolean))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all cursor-pointer ${
                  copiedAllStatus
                    ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-300 hover:text-white'
                }`}
                title="Copy all matching email addresses to clipboard"
              >
                {copiedAllStatus ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400 font-bold">Copied {filteredSubscribers.length} Emails!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-rose-400" />
                    <span>Copy All Matching ({filteredSubscribers.length})</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* SUBSCRIBER TABLE / DIRECTORY LIST */}
        {totalFiltered === 0 ? (
          <div className="py-12 px-4 text-center bg-slate-900/30 border border-dashed border-slate-800 rounded-xl">
            <Users className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-slate-400 text-sm font-medium">No subscribers match the current filter</p>
            <p className="text-slate-600 text-xs mt-1">Try clearing your search term or changing the status filter.</p>
            {(searchTerm || statusFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className="mt-3.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-750 text-slate-300 text-xs font-bold rounded-lg cursor-pointer transition-colors"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800/80">
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="bg-slate-900/90 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                  <th className="py-3 px-4 font-bold">#</th>
                  <th className="py-3 px-4 font-bold">EMAIL ADDRESS</th>
                  <th className="py-3 px-4 font-bold">SUBSCRIPTION DATE / TIME</th>
                  <th className="py-3 px-4 font-bold text-center">STATUS</th>
                  <th className="py-3 px-4 font-bold hidden md:table-cell">SUBSCRIBER ID</th>
                  <th className="py-3 px-4 font-bold text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850/60 bg-slate-950">
                {paginatedSubscribers.map((sub, index) => {
                  const itemNumber = (effectivePage - 1) * (pageSize || totalFiltered) + index + 1;
                  const isUnsub = Boolean(sub.subscribed === false || sub.status === 'unsubscribed');
                  const subTimeVal = sub.subscribedAt || sub.createdAt || sub.resubscribedAt || sub.updatedAt;
                  const formattedDate = formatSubscriberDate(subTimeVal);
                  const formattedTime = formatSubscriberTime(subTimeVal);
                  const isThisCopied = copiedEmail === sub.email;

                  return (
                    <tr
                      key={sub.id || sub.email || index}
                      onClick={() => setSelectedSubscriber(sub)}
                      className={`hover:bg-slate-900/60 transition-colors cursor-pointer group ${
                        isUnsub ? 'bg-amber-950/10' : ''
                      }`}
                    >
                      {/* Row index */}
                      <td className="py-3.5 px-4 text-slate-500 text-[11px] font-mono">
                        {itemNumber}
                      </td>

                      {/* Email address */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center space-x-2">
                          <span
                            className="font-bold text-white group-hover:text-rose-400 transition-colors select-all font-sans text-xs"
                            title="Click row to inspect full details"
                          >
                            {sub.email}
                          </span>
                          {sub.name && (
                            <span className="text-slate-500 text-[11px] font-sans">
                              ({sub.name})
                            </span>
                          )}
                        </div>
                        {/* Mobile ID preview */}
                        <div className="text-[10px] text-slate-500 font-mono md:hidden mt-0.5 truncate max-w-[200px]">
                          ID: {sub.id || 'N/A'}
                        </div>
                      </td>

                      {/* Subscription Date & Time */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="text-slate-200 font-semibold font-sans text-xs">
                            {formattedDate}
                          </span>
                          <span className="text-slate-400 text-[11px] font-mono flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {formattedTime}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-sans tracking-wide ${
                            isUnsub
                              ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
                              : 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400'
                          }`}
                        >
                          {isUnsub ? 'Unsubscribed' : 'Active'}
                        </span>
                      </td>

                      {/* Subscriber ID */}
                      <td className="py-3.5 px-4 hidden md:table-cell">
                        <span
                          className="text-slate-400 text-[11px] font-mono bg-slate-900/90 px-2 py-1 rounded border border-slate-800 select-all truncate block max-w-[220px]"
                          title={sub.id}
                        >
                          {sub.id || 'N/A'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          {/* Copy Email */}
                          <button
                            type="button"
                            onClick={(e) => handleCopyEmail(sub.email, e)}
                            className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                              isThisCopied
                                ? 'bg-emerald-950 border-emerald-500/60 text-emerald-300'
                                : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                            title="Copy email address"
                          >
                            {isThisCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* Subscribe Back (if unsubscribed) */}
                          {isUnsub && (
                            <button
                              type="button"
                              disabled={isResubscribingEmail === sub.email}
                              onClick={() => onResubscribe(sub.email)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 hover:text-emerald-100 rounded-lg text-[10px] font-bold font-sans transition-all cursor-pointer disabled:opacity-50"
                              title="Restore subscriber to active newsletter list"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{isResubscribingEmail === sub.email ? 'Restoring...' : 'Subscribe Back'}</span>
                            </button>
                          )}

                          {/* Unsubscribe (if active) */}
                          {!isUnsub && (
                            <button
                              type="button"
                              disabled={isUnsubscribingEmail === sub.email}
                              onClick={() => onUnsubscribe(sub.email)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-950/70 hover:bg-amber-900 border border-amber-500/40 text-amber-300 hover:text-amber-100 rounded-lg text-[10px] font-bold font-sans transition-all cursor-pointer disabled:opacity-50"
                              title="Unsubscribe this email address"
                            >
                              <XCircle className="w-3.5 h-3.5 text-amber-400" />
                              <span>{isUnsubscribingEmail === sub.email ? 'Unsubscribing...' : 'Unsubscribe'}</span>
                            </button>
                          )}

                          {/* Inspect Details */}
                          <button
                            type="button"
                            onClick={() => setSelectedSubscriber(sub)}
                            className="p-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-400 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                            title="View subscriber details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Subscriber (if handler provided) */}
                          {onDeleteSubscriber && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteSubscriber(sub.email || sub.id);
                              }}
                              className="p-1.5 bg-slate-900 hover:bg-rose-950 border border-slate-850 hover:border-rose-500/50 text-slate-500 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                              title="Delete subscriber record permanently"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION BAR */}
        {pageSize > 0 && totalPages > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-850 px-1 text-xs">
            <div className="text-slate-400 font-mono text-[11px]">
              Page <strong className="text-white">{effectivePage}</strong> of <strong className="text-white">{totalPages}</strong>
            </div>

            <div className="flex items-center space-x-2 self-center sm:self-auto">
              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={effectivePage <= 1}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl font-bold font-sans text-xs flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              {/* Page Number Chips (up to 5 around current page) */}
              <div className="hidden sm:flex items-center space-x-1 font-mono">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - effectivePage) <= 1)
                  .map((p, idx, arr) => {
                    const prevP = arr[idx - 1];
                    const showEllipsis = prevP && p - prevP > 1;
                    return (
                      <React.Fragment key={p}>
                        {showEllipsis && <span className="px-1 text-slate-600">...</span>}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            effectivePage === p
                              ? 'bg-rose-500 text-white shadow-sm'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={effectivePage >= totalPages}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-200 rounded-xl font-bold font-sans text-xs flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SUBSCRIBER DETAIL MODAL */}
      {selectedSubscriber && (
        <div
          id="subscriber-detail-modal"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedSubscriber(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-5 text-left shadow-2xl relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-white text-base font-display font-bold">
                    Subscriber Profile
                  </h4>
                  <p className="text-slate-400 text-xs mt-0.5 font-mono">
                    ID: {selectedSubscriber.id || 'N/A'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubscriber(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Subscriber Details Cards */}
            <div className="space-y-3.5 text-xs">
              {/* Email Address */}
              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                <div className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold flex items-center justify-between">
                  <span>Email Address</span>
                  <button
                    type="button"
                    onClick={() => handleCopyEmail(selectedSubscriber.email)}
                    className="text-rose-400 hover:text-rose-300 font-mono text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedEmail === selectedSubscriber.email ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400 font-bold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="text-white text-sm font-bold font-sans select-all">
                  {selectedSubscriber.email}
                </div>
                {selectedSubscriber.name && (
                  <div className="text-slate-400 text-xs font-sans">
                    Name: {selectedSubscriber.name}
                  </div>
                )}
              </div>

              {/* Status & Subscribed At */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Status */}
                <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold">
                    Subscription Status
                  </div>
                  <div>
                    {selectedSubscriber.subscribed === false || selectedSubscriber.status === 'unsubscribed' ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 border border-amber-500/40 text-amber-300">
                        Unsubscribed
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
                        Active Subscriber
                      </span>
                    )}
                  </div>
                </div>

                {/* Subscriber ID */}
                <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold flex items-center space-x-1">
                    <Hash className="w-3 h-3 text-slate-500" />
                    <span>Database ID</span>
                  </div>
                  <div className="text-slate-300 font-mono text-[11px] truncate select-all">
                    {selectedSubscriber.id || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Exact Dates Breakdown */}
              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5 font-mono">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold flex items-center space-x-1.5">
                  <Calendar className="w-3.5 h-3.5 text-rose-400" />
                  <span>Subscription Timestamps</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Subscribed Date:</span>
                    <strong className="text-white font-sans text-xs">
                      {formatSubscriberDate(selectedSubscriber.subscribedAt || selectedSubscriber.createdAt || selectedSubscriber.updatedAt)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Subscribed Time:</span>
                    <strong className="text-slate-200 font-mono">
                      {formatSubscriberTime(selectedSubscriber.subscribedAt || selectedSubscriber.createdAt || selectedSubscriber.updatedAt)}
                    </strong>
                  </div>
                </div>

                {/* Raw ISO timestamp */}
                <div className="pt-1.5 border-t border-slate-850 text-[10px] text-slate-400">
                  <span className="text-slate-500">ISO Timestamp: </span>
                  <span className="text-slate-300 font-mono select-all">
                    {typeof selectedSubscriber.subscribedAt === 'string'
                      ? selectedSubscriber.subscribedAt
                      : (selectedSubscriber.createdAt || selectedSubscriber.updatedAt || 'N/A')}
                  </span>
                </div>

                {selectedSubscriber.resubscribedAt && (
                  <div className="text-[10px] text-emerald-400 pt-1">
                    Resubscribed At: {formatSubscriberDateTime(selectedSubscriber.resubscribedAt)}
                  </div>
                )}

                {selectedSubscriber.unsubscribedAt && (
                  <div className="text-[10px] text-amber-400 pt-1">
                    Unsubscribed At: {formatSubscriberDateTime(selectedSubscriber.unsubscribedAt)}
                  </div>
                )}
              </div>

              {/* Preferences / Topics */}
              <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                <div className="text-[10px] uppercase font-mono tracking-wider text-slate-500 font-bold flex items-center space-x-1.5">
                  <Tag className="w-3.5 h-3.5 text-rose-400" />
                  <span>Category Preferences</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedSubscriber.preferences ? (
                    Object.entries(selectedSubscriber.preferences).map(([key, enabled]) => (
                      <span
                        key={key}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                          enabled
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            : 'bg-slate-900 border-slate-850 text-slate-600 line-through'
                        }`}
                      >
                        {key}
                      </span>
                    ))
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-500/10 border border-rose-500/30 text-rose-300">
                      allUpdates (Default)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              {(selectedSubscriber.subscribed === false || selectedSubscriber.status === 'unsubscribed') ? (
                <button
                  type="button"
                  disabled={isResubscribingEmail === selectedSubscriber.email}
                  onClick={async () => {
                    await onResubscribe(selectedSubscriber.email);
                    setSelectedSubscriber(prev => prev ? { ...prev, subscribed: true, status: 'active', unsubscribedAt: undefined, resubscribedAt: new Date().toISOString() } : null);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold font-sans text-xs flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{isResubscribingEmail === selectedSubscriber.email ? 'Restoring...' : 'Subscribe Back'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isUnsubscribingEmail === selectedSubscriber.email}
                  onClick={async () => {
                    await onUnsubscribe(selectedSubscriber.email);
                    setSelectedSubscriber(prev => prev ? { ...prev, subscribed: false, status: 'unsubscribed', unsubscribedAt: new Date().toISOString(), resubscribedAt: undefined } : null);
                  }}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold font-sans text-xs flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  <span>{isUnsubscribingEmail === selectedSubscriber.email ? 'Unsubscribing...' : 'Unsubscribe Email'}</span>
                </button>
              )}

              {onDeleteSubscriber && (
                <button
                  type="button"
                  onClick={async () => {
                    const target = selectedSubscriber.email || selectedSubscriber.id;
                    setSelectedSubscriber(null);
                    await onDeleteSubscriber(target);
                  }}
                  className="px-3.5 py-2 bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 rounded-xl font-bold font-sans text-xs flex items-center space-x-1.5 transition-colors cursor-pointer ml-2"
                  title="Delete subscriber permanently"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedSubscriber(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-xl font-bold font-sans text-xs transition-colors cursor-pointer ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Subscriber Modal */}
      <BulkSubscriberModal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        sourceContext="admin"
        onSuccess={async (stats) => {
          setBulkSuccessNotification(`Successfully subscribed ${stats.totalIdentified} email addresses (${stats.newSubscribers} newly added, ${stats.resubscribed} restored, ${stats.alreadyActive} already active)!`);
          await onRefresh();
          setTimeout(() => setBulkSuccessNotification(null), 10000);
        }}
      />
    </div>
  );
};
