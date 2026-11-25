import React, { useState, useEffect, useMemo } from 'react';
import { 
  Send, 
  Mail, 
  Search, 
  Filter, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle, 
  Clock, 
  Calendar, 
  User, 
  Users, 
  Eye, 
  Copy, 
  ExternalLink, 
  Trash2, 
  X, 
  Lock, 
  FileText, 
  ChevronRight, 
  ShieldCheck, 
  Layers, 
  Check, 
  Info, 
  Smartphone,
  Monitor
} from 'lucide-react';
import { SentNewsletter } from '../../../types';
import { 
  fetchSentNewsletters, 
  deleteSentNewsletter, 
  saveSentNewsletter,
  DEFAULT_SENT_NEWSLETTERS 
} from '../../../lib/db';
import { 
  isSuperAdmin, 
  SUPER_ADMIN_EMAILS 
} from '../../../lib/copyrightDb';

interface Props {
  user: any;
  isDarkMode?: boolean;
  onSelectSection?: (section: any) => void;
  onEditNewsletter?: (newsletter: SentNewsletter) => void;
}

export const NewsletterSentAdminSection: React.FC<Props> = ({ 
  user, 
  isDarkMode = true,
  onSelectSection,
  onEditNewsletter
}) => {
  // 1. STRICT SUPER ADMIN ACCESS CONTROL
  const isAuthorized = isSuperAdmin(user);

  // States
  const [sentNewsletters, setSentNewsletters] = useState<SentNewsletter[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'recipients'>('newest');
  
  // Selected newsletter for detailed view
  const [selectedNewsletter, setSelectedNewsletter] = useState<SentNewsletter | null>(null);
  const [detailTab, setDetailTab] = useState<'content' | 'live_preview' | 'recipients'>('content');
  const [copiedText, setCopiedText] = useState(false);

  // Delete confirmation
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Load sent newsletters
  const loadSentNewsletters = async () => {
    setIsLoading(true);
    try {
      const data = await fetchSentNewsletters();
      setSentNewsletters(data);
    } catch (err) {
      console.error('Failed to load sent newsletters:', err);
      setSentNewsletters(DEFAULT_SENT_NEWSLETTERS);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      loadSentNewsletters();
    } else {
      setIsLoading(false);
    }
  }, [isAuthorized]);

  // Copy body helper
  const handleCopyBody = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  // Delete sent newsletter
  const handleDelete = async (id: string) => {
    try {
      setIsDeleting(true);
      await deleteSentNewsletter(id);
      setSentNewsletters(prev => prev.filter(n => n.id !== id));
      if (selectedNewsletter?.id === id) {
        setSelectedNewsletter(null);
      }
      setDeletingId(null);
    } catch (err) {
      console.error('Error deleting sent newsletter:', err);
      alert('Could not delete record. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtered and sorted newsletters
  const filteredNewsletters = useMemo(() => {
    return sentNewsletters
      .filter(item => {
        // Search query filter
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch = !q || (
          (item.subject && item.subject.toLowerCase().includes(q)) ||
          (item.heading && item.heading.toLowerCase().includes(q)) ||
          (item.body && item.body.toLowerCase().includes(q)) ||
          (item.sender && item.sender.toLowerCase().includes(q)) ||
          (item.specificRecipientEmail && item.specificRecipientEmail.toLowerCase().includes(q))
        );

        // Status filter
        const matchesStatus = statusFilter === 'all' || 
          (item.status && item.status.toLowerCase() === statusFilter.toLowerCase());

        // Category filter
        const matchesCategory = categoryFilter === 'all' || 
          (item.category && item.category.toLowerCase() === categoryFilter.toLowerCase());

        return matchesSearch && matchesStatus && matchesCategory;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          const tA = new Date(a.sentAt || a.createdAt || 0).getTime();
          const tB = new Date(b.sentAt || b.createdAt || 0).getTime();
          return tB - tA;
        } else if (sortBy === 'oldest') {
          const tA = new Date(a.sentAt || a.createdAt || 0).getTime();
          const tB = new Date(b.sentAt || b.createdAt || 0).getTime();
          return tA - tB;
        } else if (sortBy === 'recipients') {
          return (b.recipientCount || 0) - (a.recipientCount || 0);
        }
        return 0;
      });
  }, [sentNewsletters, searchQuery, statusFilter, categoryFilter, sortBy]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalSentNewsletters = sentNewsletters.length;
    const totalRecipientsDispatched = sentNewsletters.reduce((acc, curr) => acc + (curr.recipientCount || 0), 0);
    const totalDelivered = sentNewsletters.reduce((acc, curr) => acc + (curr.sentCount || 0), 0);
    const totalFailed = sentNewsletters.reduce((acc, curr) => acc + (curr.failedCount || 0), 0);
    const successRate = totalRecipientsDispatched > 0 
      ? Math.round((totalDelivered / totalRecipientsDispatched) * 100) 
      : 100;
    
    return {
      totalSentNewsletters,
      totalRecipientsDispatched,
      totalDelivered,
      totalFailed,
      successRate
    };
  }, [sentNewsletters]);

  // Format date helper
  const formatDateTime = (dateVal: any): string => {
    if (!dateVal) return 'Unknown date';
    try {
      const d = typeof dateVal.toDate === 'function' ? dateVal.toDate() : new Date(dateVal);
      if (isNaN(d.getTime())) return String(dateVal);
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hour12: true
      }).format(d);
    } catch {
      return String(dateVal);
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (status?: string) => {
    const s = (status || 'Sent').toLowerCase();
    if (s === 'sent' || s === 'completed' || s === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Delivered</span>
        </span>
      );
    }
    if (s.includes('partially')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Partially Sent</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
        <AlertCircle className="w-3.5 h-3.5" />
        <span>Failed</span>
      </span>
    );
  };

  // STRICT ACCESS DENIED SCREEN
  if (!isAuthorized) {
    return (
      <div className="p-8 bg-slate-900/90 border border-red-900/60 rounded-3xl text-center space-y-5 max-w-2xl mx-auto my-12 shadow-2xl">
        <div className="w-16 h-16 bg-red-950/80 text-rose-400 border border-rose-800/40 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white font-display">Super Admin Restricted Access</h2>
          <p className="text-xs text-rose-400 font-mono tracking-wide uppercase font-semibold">Strict Authentication Required</p>
        </div>
        <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
          The <strong>Newsletter Sent History</strong> section is strictly restricted to authorized Super Administrator accounts:
        </p>
        <div className="p-3.5 bg-slate-950 border border-red-900/50 rounded-2xl font-mono text-xs font-bold text-amber-400 inline-flex flex-col gap-1 shadow-inner">
          {SUPER_ADMIN_EMAILS.map(email => (
            <div key={email} className="flex items-center justify-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>{email}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-400">
          Your current account (<span className="font-mono text-rose-300">{user?.email || 'Unauthenticated'}</span>) does not have Super Admin privileges to view dispatched newsletter archives or recipient logs.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-100">
      
      {/* 1. SECTION HEADER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 p-6 sm:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-2xl shadow-sm">
                <Send className="w-6 h-6" />
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                Super Admin
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
              Newsletter Sent
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
              Complete dispatch archives and recipient telemetry for all newsletters sent through the Tonygists newsletter broadcast system. Click any newsletter to inspect full content and sending metrics.
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={loadSentNewsletters}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200 border border-slate-700/60 hover:border-slate-600 text-xs font-semibold transition-all shadow-sm"
              title="Refresh sent newsletters"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
              <span>Refresh</span>
            </button>

            {onSelectSection && (
              <button
                onClick={() => onSelectSection('subscribers')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-bold transition-all shadow-lg shadow-rose-950/40"
              >
                <Mail className="w-4 h-4" />
                <span>Compose Newsletter</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mt-6 pt-6 border-t border-slate-800/80">
          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-850">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Campaigns Sent</span>
              <Send className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-xl font-bold text-white font-display mt-1">
              {metrics.totalSentNewsletters}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-850">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Recipients Targeted</span>
              <Users className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-xl font-bold text-white font-display mt-1">
              {metrics.totalRecipientsDispatched.toLocaleString()}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-850">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Delivered Messages</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xl font-bold text-emerald-400 font-display mt-1">
              {metrics.totalDelivered.toLocaleString()}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-850">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Delivery Rate</span>
              <ShieldCheck className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-xl font-bold text-white font-display mt-1">
              {metrics.successRate}%
            </p>
          </div>
        </div>
      </div>

      {/* 2. SEARCH & FILTER TOOLBAR */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 bg-slate-950 border border-slate-850 rounded-2xl">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject, sender, body snippet, or recipient..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl text-xs text-white placeholder-slate-500 outline-none transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filters & Sorting */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by sending status"
              className="bg-transparent text-slate-300 font-medium outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900">All Statuses</option>
              <option value="sent" className="bg-slate-900">Delivered / Sent</option>
              <option value="partially sent" className="bg-slate-900">Partially Sent</option>
              <option value="failed" className="bg-slate-900">Failed</option>
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="bg-transparent text-slate-300 font-medium outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900">All Audiences</option>
              <option value="allupdates" className="bg-slate-900">All Updates (General)</option>
              <option value="technews" className="bg-slate-900">Tech & News</option>
              <option value="specificrecipient" className="bg-slate-900">Single Recipient</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs">
            <span className="text-slate-500">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort newsletters by"
              className="bg-transparent text-slate-300 font-medium outline-none cursor-pointer"
            >
              <option value="newest" className="bg-slate-900">Newest First</option>
              <option value="oldest" className="bg-slate-900">Oldest First</option>
              <option value="recipients" className="bg-slate-900">Most Recipients</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. NEWSLETTER LIST / TABLE */}
      <div className="bg-slate-950 border border-slate-850 rounded-3xl overflow-hidden shadow-xl">
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3 text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin text-amber-500" />
            <p className="text-sm font-medium">Loading sent newsletter archives...</p>
          </div>
        ) : filteredNewsletters.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-4">
            <div className="w-16 h-16 bg-slate-900 border border-slate-800 rounded-3xl flex items-center justify-center mx-auto text-slate-500">
              <Mail className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white font-display">No Sent Newsletters Found</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {searchQuery || statusFilter !== 'all' || categoryFilter !== 'all'
                  ? "No sent newsletters match your active search and filter criteria. Try resetting filters."
                  : "No newsletters have been dispatched through the Tonygists newsletter system yet."}
              </p>
            </div>
            {(searchQuery || statusFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded-xl text-slate-200 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-850 bg-slate-900/60 text-slate-400 font-mono uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4 font-semibold">Subject / Title</th>
                  <th className="py-3.5 px-4 font-semibold">Date & Time Sent</th>
                  <th className="py-3.5 px-4 font-semibold">Sender</th>
                  <th className="py-3.5 px-4 font-semibold">Recipients</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850/60 font-sans">
                {filteredNewsletters.map((newsletter) => {
                  const isSingle = newsletter.sendToMode === 'specificEmail' || !!newsletter.specificRecipientEmail;
                  return (
                    <tr
                      key={newsletter.id}
                      onClick={() => setSelectedNewsletter(newsletter)}
                      className="group hover:bg-slate-900/50 cursor-pointer transition-colors"
                    >
                      {/* Subject & snippet */}
                      <td className="py-4 px-4 max-w-xs sm:max-w-md">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white group-hover:text-amber-400 transition-colors line-clamp-1">
                              {newsletter.subject}
                            </span>
                            {isSingle && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20 whitespace-nowrap">
                                Single
                              </span>
                            )}
                          </div>
                          {newsletter.heading && newsletter.heading !== newsletter.subject && (
                            <p className="text-[11px] text-slate-400 line-clamp-1 font-medium">
                              {newsletter.heading}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 line-clamp-1">
                            {newsletter.body}
                          </p>
                        </div>
                      </td>

                      {/* Date & Time Sent */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-0.5 text-slate-300">
                          <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-slate-500" />
                            <span>{formatDateTime(newsletter.sentAt)}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {newsletter.sentAt ? new Date(newsletter.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </p>
                        </div>
                      </td>

                      {/* Sender */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2 max-w-[200px]">
                          <div className="w-7 h-7 rounded-full bg-slate-850 flex items-center justify-center flex-shrink-0 text-slate-300 font-bold text-[11px]">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <div className="overflow-hidden">
                            <p className="font-medium text-slate-200 truncate text-[11px]">
                              {newsletter.sender || 'Tonygists Digest'}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate font-mono">
                              {newsletter.fromEmail || 'Digest@tonygists.name.ng'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Number of recipients */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-bold text-white font-display">
                            <Users className="w-3.5 h-3.5 text-slate-500" />
                            <span>{(newsletter.recipientCount || 0).toLocaleString()}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2">
                            <span className="text-emerald-400 font-mono">✓ {newsletter.sentCount || 0}</span>
                            {(newsletter.failedCount || 0) > 0 && (
                              <span className="text-rose-400 font-mono">✗ {newsletter.failedCount}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Sending status */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {renderStatusBadge(newsletter.status)}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              if (onEditNewsletter) {
                                onEditNewsletter(newsletter);
                              } else if (onSelectSection) {
                                try {
                                  sessionStorage.setItem('tonygists_edit_newsletter', JSON.stringify(newsletter));
                                } catch (e) {}
                                onSelectSection('newsletter');
                              }
                            }}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-rose-400 hover:text-rose-300 border border-slate-800 transition-colors"
                            title="Edit & Reuse in Newsletter Composer"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setSelectedNewsletter(newsletter)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors"
                            title="View complete newsletter details"
                          >
                            <Eye className="w-4 h-4 text-amber-400" />
                          </button>
                          <button
                            onClick={() => setDeletingId(newsletter.id)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/40 text-slate-500 hover:text-rose-400 border border-slate-800 hover:border-rose-900/60 transition-colors"
                            title="Delete sent newsletter from history"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ==========================================
          4. DETAILED VIEW MODAL / SLIDE-OVER
          ========================================== */}
      {selectedNewsletter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto animate-fadeIn">
          <div className="relative w-full max-w-4xl bg-slate-950 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-850 bg-slate-900/80 flex items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {renderStatusBadge(selectedNewsletter.status)}
                  <span className="px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-slate-800 text-slate-300 border border-slate-700">
                    ID: {selectedNewsletter.id}
                  </span>
                  {selectedNewsletter.category && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      Audience: {selectedNewsletter.category}
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold font-display text-white">
                  {selectedNewsletter.subject}
                </h2>
                {selectedNewsletter.heading && (
                  <p className="text-sm font-medium text-slate-300">
                    {selectedNewsletter.heading}
                  </p>
                )}
              </div>

              <button
                onClick={() => setSelectedNewsletter(null)}
                className="p-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                title="Close detailed view"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex items-center border-b border-slate-850 px-6 bg-slate-900/40 text-xs font-semibold">
              <button
                onClick={() => setDetailTab('content')}
                className={`py-3 px-4 border-b-2 flex items-center gap-2 transition-all ${
                  detailTab === 'content'
                    ? 'border-amber-500 text-amber-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Newsletter Content & Body</span>
              </button>

              <button
                onClick={() => setDetailTab('live_preview')}
                className={`py-3 px-4 border-b-2 flex items-center gap-2 transition-all ${
                  detailTab === 'live_preview'
                    ? 'border-amber-500 text-amber-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Monitor className="w-4 h-4" />
                <span>Live Email Inbox Preview</span>
              </button>

              <button
                onClick={() => setDetailTab('recipients')}
                className={`py-3 px-4 border-b-2 flex items-center gap-2 transition-all ${
                  detailTab === 'recipients'
                    ? 'border-amber-500 text-amber-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Sending Info & Telemetry</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-6">
              
              {/* TAB 1: NEWSLETTER CONTENT & BODY */}
              {detailTab === 'content' && (
                <div className="space-y-6">
                  {/* Banner Image Preview */}
                  {selectedNewsletter.bannerUrl && (
                    <div className="space-y-2">
                      <p className="text-xs font-mono uppercase text-slate-400 tracking-wider">Email Banner</p>
                      <div className="relative rounded-2xl overflow-hidden border border-slate-800 max-h-64 bg-slate-900">
                        <img
                          src={selectedNewsletter.bannerUrl}
                          alt="Newsletter Banner"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Attached & Embedded Email Images */}
                  {Array.isArray(selectedNewsletter.emailImages) && selectedNewsletter.emailImages.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-mono uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                        <span className="text-amber-400">📎</span>
                        <span>Attached / Embedded Newsletter Images ({selectedNewsletter.emailImages.length})</span>
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {selectedNewsletter.emailImages.map((img, idx) => (
                          <div key={img.id || idx} className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5">
                            <div className="h-28 rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center border border-slate-850">
                              <img
                                src={img.url || img.publicUrl || ''}
                                alt={img.filename || 'Attached image'}
                                className="max-w-full max-h-full w-auto h-auto object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                            <p className="text-[11px] font-mono text-slate-300 truncate" title={img.filename}>{img.filename || `Image ${idx + 1}`}</p>
                            {img.size && <p className="text-[10px] font-mono text-slate-500">{img.size}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Body Text Box */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-mono uppercase text-slate-400 tracking-wider">
                        Full Newsletter Body
                      </p>
                      <button
                        onClick={() => handleCopyBody(selectedNewsletter.body)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-850 hover:bg-slate-800 text-slate-200 rounded-lg text-xs font-semibold transition-colors border border-slate-700/60"
                      >
                        {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                        <span>{copiedText ? 'Copied!' : 'Copy Body'}</span>
                      </button>
                    </div>

                    <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl text-slate-200 text-sm leading-relaxed whitespace-pre-wrap font-sans shadow-inner selection:bg-amber-500/30 selection:text-white">
                      {selectedNewsletter.body}
                    </div>
                  </div>

                  {/* Call to Action Button Preview (if present) */}
                  {(selectedNewsletter.buttonLabel || selectedNewsletter.buttonUrl) && (
                    <div className="p-4 bg-slate-900/60 border border-slate-850 rounded-2xl space-y-2">
                      <p className="text-xs font-mono uppercase text-slate-400 tracking-wider">
                        Call-To-Action Button
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 text-white font-bold text-xs shadow-md">
                          {selectedNewsletter.buttonLabel || 'Read More'}
                        </span>
                        {selectedNewsletter.buttonUrl && (
                          <a
                            href={selectedNewsletter.buttonUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-sky-400 hover:underline inline-flex items-center gap-1 font-mono"
                          >
                            <span>{selectedNewsletter.buttonUrl}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: LIVE EMAIL INBOX PREVIEW */}
              {detailTab === 'live_preview' && (
                <div className="space-y-4">
                  <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-400 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Info className="w-4 h-4 text-amber-400" />
                      Visual mockup showing how this newsletter renders in recipient email inboxes.
                    </span>
                    <span className="font-mono text-slate-500">From: {selectedNewsletter.fromEmail || 'Tonygists Digest <Digest@tonygists.name.ng>'}</span>
                  </div>

                  {/* Mock Email Frame */}
                  <div className="max-w-2xl mx-auto bg-[#ffffff] text-[#1e293b] rounded-2xl shadow-2xl border border-slate-700 overflow-hidden font-sans">
                    {/* Mock Email Header */}
                    <div className="bg-[#0f172a] text-white p-6 text-center border-b-4 border-amber-500">
                      <p className="text-xl font-bold tracking-tight">TONYGISTS</p>
                      <p className="text-xs text-slate-400 tracking-wider uppercase mt-0.5">Media & Technology Hub</p>
                    </div>

                    {/* Banner if exists */}
                    {selectedNewsletter.bannerUrl && (
                      <img
                        src={selectedNewsletter.bannerUrl}
                        alt="Newsletter Banner"
                        className="w-full max-h-56 object-cover"
                      />
                    )}

                    {/* Content Body */}
                    <div className="p-6 sm:p-8 space-y-6">
                      <div>
                        <h3 className="text-xl font-bold text-[#0f172a] leading-tight">
                          {selectedNewsletter.heading || selectedNewsletter.subject}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          Dispatched: {formatDateTime(selectedNewsletter.sentAt)}
                        </p>
                      </div>

                      <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {selectedNewsletter.body}
                      </div>

                      {/* CTA Button */}
                      {(selectedNewsletter.buttonLabel || selectedNewsletter.buttonUrl) && (
                        <div className="text-center pt-3">
                          <a
                            href={selectedNewsletter.buttonUrl || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block px-7 py-3 bg-[#e11d48] text-white text-sm font-bold rounded-xl shadow-lg hover:bg-[#be123c] transition-all pointer-events-none"
                          >
                            {selectedNewsletter.buttonLabel || 'Read More on Tonygists'}
                          </a>
                        </div>
                      )}

                      {/* Email Footer */}
                      <div className="pt-8 border-t border-slate-200 text-center space-y-2 text-xs text-slate-500">
                        <p className="font-semibold text-slate-700">Tonygists Media & Technology Services</p>
                        <p>You received this email because you subscribed to updates at tonygists.name.ng</p>
                        <p className="text-[11px] text-slate-400">
                          To manage subscription preferences or unsubscribe, click the link in your live email.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SENDING INFO & TELEMETRY */}
              {detailTab === 'recipients' && (
                <div className="space-y-6">
                  {/* Detailed Sending Info Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Date and time sent */}
                    <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Calendar className="w-4 h-4 text-amber-400" />
                        <span className="font-mono uppercase">Date and Time Sent</span>
                      </div>
                      <p className="text-sm font-semibold text-white">
                        {formatDateTime(selectedNewsletter.sentAt)}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        ISO: {selectedNewsletter.sentAt || 'N/A'}
                      </p>
                    </div>

                    {/* Sender */}
                    <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <User className="w-4 h-4 text-sky-400" />
                        <span className="font-mono uppercase">Sender Information</span>
                      </div>
                      <p className="text-sm font-semibold text-white">
                        {selectedNewsletter.sender || 'Tonygists Digest'}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        Mailbox: {selectedNewsletter.fromEmail || 'Digest@tonygists.name.ng'}
                      </p>
                    </div>

                    {/* Number of Recipients */}
                    <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Users className="w-4 h-4 text-purple-400" />
                        <span className="font-mono uppercase">Number of Recipients</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="text-lg font-bold text-white font-display">
                          {(selectedNewsletter.recipientCount || 0).toLocaleString()} recipients
                        </p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-emerald-400 font-medium">✓ {selectedNewsletter.sentCount || 0} sent</span>
                          {(selectedNewsletter.failedCount || 0) > 0 && (
                            <span className="text-rose-400 font-medium">✗ {selectedNewsletter.failedCount} failed</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Sending Status */}
                    <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span className="font-mono uppercase">Sending Status</span>
                      </div>
                      <div className="pt-1">
                        {renderStatusBadge(selectedNewsletter.status)}
                      </div>
                      <p className="text-xs text-slate-500">
                        Processed via Tonygists Resend broadcast pipeline.
                      </p>
                    </div>
                  </div>

                  {/* Extra Technical Specs */}
                  <div className="p-4 bg-slate-900/60 border border-slate-850 rounded-2xl space-y-3">
                    <p className="text-xs font-mono uppercase text-slate-400 tracking-wider">
                      Technical Audit Telemetry
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500">Dispatch Mode:</span>
                        <p className="font-mono text-slate-200 mt-0.5">
                          {selectedNewsletter.sendToMode === 'specificEmail' ? 'Single Recipient Direct' : 'Broadcast to Entire Audience'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Delivery Provider:</span>
                        <p className="font-mono text-slate-200 mt-0.5">
                          {selectedNewsletter.provider || 'Resend HTTP API'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Message / Tracking ID:</span>
                        <p className="font-mono text-slate-200 mt-0.5 truncate">
                          {selectedNewsletter.resendMessageId || selectedNewsletter.id}
                        </p>
                      </div>
                    </div>

                    {/* Recipient sample list if available */}
                    {Array.isArray(selectedNewsletter.recipients) && selectedNewsletter.recipients.length > 0 && (
                      <div className="pt-3 border-t border-slate-800 space-y-1.5">
                        <span className="text-slate-500 text-xs">
                          Targeted Recipient Sample ({selectedNewsletter.recipients.length}):
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 bg-slate-950 border border-slate-850 rounded-xl">
                          {selectedNewsletter.recipients.map((rcpt, idx) => (
                            <span key={idx} className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 font-mono text-[11px] border border-slate-800">
                              {rcpt}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-6 border-t border-slate-850 bg-slate-900/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopyBody(selectedNewsletter.body)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors border border-slate-700"
                >
                  {copiedText ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
                  <span>{copiedText ? 'Content Copied!' : 'Copy Content'}</span>
                </button>
                <button
                  onClick={() => {
                    const toEdit = selectedNewsletter;
                    setSelectedNewsletter(null);
                    if (onEditNewsletter) {
                      onEditNewsletter(toEdit);
                    } else if (onSelectSection) {
                      try {
                        sessionStorage.setItem('tonygists_edit_newsletter', JSON.stringify(toEdit));
                      } catch (e) {}
                      onSelectSection('newsletter');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Edit in Newsletter Composer</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setDeletingId(selectedNewsletter.id)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-900/50 text-xs font-semibold transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Record</span>
                </button>
                <button
                  onClick={() => setSelectedNewsletter(null)}
                  className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 5. DELETE CONFIRMATION MODAL */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="max-w-md w-full bg-slate-950 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-950/80 text-rose-400 border border-rose-800/40 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white font-display">Delete Sent History Record?</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Are you sure you want to delete this newsletter from the sent history? This removes the audit record from the Super Admin dashboard.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setDeletingId(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition-colors border border-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deletingId)}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors shadow-lg shadow-rose-950/40"
              >
                {isDeleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
