import React, { useState, useEffect, useMemo } from 'react';
import { 
  Globe, 
  X, 
  Search, 
  Filter, 
  RefreshCw, 
  Shield, 
  Laptop, 
  Smartphone, 
  Tablet, 
  ExternalLink, 
  Copy, 
  Check, 
  Clock, 
  MapPin, 
  Eye, 
  Radio, 
  TrendingUp, 
  Activity, 
  Compass, 
  Lock, 
  Info,
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { VisitorSession, VisitorActivitySummary } from '../../types';
import { 
  subscribeToVisitorSessions, 
  calculateVisitorMetrics, 
  deleteVisitorSession,
  getCountryFlagEmoji,
  ONLINE_THRESHOLD_MS 
} from '../../lib/visitorTracking';
import { isUserAdmin } from '../../lib/firebase';

interface VisitorMonitoringModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: FirebaseUser | null;
  isAdmin: boolean;
  onAdminLogin?: () => void;
  isDarkMode?: boolean;
}

export const VisitorMonitoringModal: React.FC<VisitorMonitoringModalProps> = ({
  isOpen,
  onClose,
  user,
  isAdmin,
  onAdminLogin,
  isDarkMode = true,
}) => {
  // 1. Data States
  const [sessions, setSessions] = useState<VisitorSession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedVisitor, setSelectedVisitor] = useState<VisitorSession | null>(null);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  
  // 2. Filter and Search States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'mobile' | 'desktop' | 'tablet'>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [sortBy, setSortBy] = useState<'activity' | 'country' | 'ip' | 'page'>('activity');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // 3. UI Tab States
  const [activeTab, setActiveTab] = useState<'live' | 'countries' | 'pages' | 'devices' | 'privacy'>('live');
  const [showStatsOnMobile, setShowStatsOnMobile] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setViewMode('table');
    } else {
      setViewMode('cards');
    }
  }, []);

  // Real-time Firestore live listener
  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    const unsubscribe = subscribeToVisitorSessions(
      (data) => {
        setSessions(data);
        setLoading(false);
        setLastRefreshed(new Date());
      },
      (err) => {
        console.warn('Real-time visitor subscription notice:', err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [isOpen]);

  // Aggregate Metrics
  const metrics: VisitorActivitySummary = useMemo(() => {
    return calculateVisitorMetrics(sessions);
  }, [sessions]);

  // Distinct country list for filter dropdown
  const distinctCountries = useMemo(() => {
    const map = new Map<string, string>();
    sessions.forEach(s => {
      if (s.country) {
        map.set(s.country, s.countryFlag || getCountryFlagEmoji(s.countryCode));
      }
    });
    return Array.from(map.entries()).map(([country, flag]) => ({ country, flag }));
  }, [sessions]);

  // Filtered and Sorted Sessions
  const filteredSessions = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const weekMs = now - (7 * 24 * 60 * 60 * 1000);
    const monthMs = now - (30 * 24 * 60 * 60 * 1000);

    return sessions.filter((s) => {
      const lastActiveMs = s.lastActiveAt ? Date.parse(s.lastActiveAt) : 0;
      const isOnline = lastActiveMs > 0 && (now - lastActiveMs <= ONLINE_THRESHOLD_MS);

      // Status filter
      if (statusFilter === 'online' && !isOnline) return false;
      if (statusFilter === 'offline' && isOnline) return false;

      // Device filter
      if (deviceFilter !== 'all') {
        const cat = s.deviceCategory || (s.device?.toLowerCase().includes('phone') || s.device?.toLowerCase().includes('mobile') ? 'mobile' : 'desktop');
        if (cat !== deviceFilter) return false;
      }

      // Country filter
      if (countryFilter !== 'all' && s.country !== countryFilter) {
        return false;
      }

      // Time filter
      if (timeFilter === 'today' && lastActiveMs < todayMs) return false;
      if (timeFilter === 'week' && lastActiveMs < weekMs) return false;
      if (timeFilter === 'month' && lastActiveMs < monthMs) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const ip = (s.ipAddress || '').toLowerCase();
        const country = (s.country || '').toLowerCase();
        const city = (s.city || '').toLowerCase();
        const region = (s.region || '').toLowerCase();
        const page = (s.currentPage || '').toLowerCase();
        const browser = (s.browser || '').toLowerCase();
        const os = (s.operatingSystem || '').toLowerCase();

        return (
          ip.includes(q) ||
          country.includes(q) ||
          city.includes(q) ||
          region.includes(q) ||
          page.includes(q) ||
          browser.includes(q) ||
          os.includes(q)
        );
      }

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'activity') {
        const timeA = a.lastActiveAt ? Date.parse(a.lastActiveAt) : 0;
        const timeB = b.lastActiveAt ? Date.parse(b.lastActiveAt) : 0;
        comparison = timeB - timeA;
      } else if (sortBy === 'country') {
        comparison = (a.country || '').localeCompare(b.country || '');
      } else if (sortBy === 'ip') {
        comparison = (a.ipAddress || '').localeCompare(b.ipAddress || '');
      } else if (sortBy === 'page') {
        comparison = (a.currentPage || '').localeCompare(b.currentPage || '');
      }

      return sortOrder === 'desc' ? comparison : -comparison;
    });
  }, [sessions, statusFilter, deviceFilter, countryFilter, timeFilter, searchQuery, sortBy, sortOrder]);

  const handleCopyIp = (ip: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(ip);
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp(null), 2000);
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to remove this visitor session log?')) {
      try {
        await deleteVisitorSession(sessionId);
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (selectedVisitor?.id === sessionId) setSelectedVisitor(null);
      } catch (err) {
        console.error('Error deleting session:', err);
      }
    }
  };

  const formatRelativeTime = (isoString?: string): string => {
    if (!isoString) return 'Inactive';
    const ms = Date.parse(isoString);
    if (isNaN(ms) || ms <= 0) return 'Inactive';
    const diffSec = Math.floor((Date.now() - ms) / 1000);

    if (diffSec < 15) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDays = Math.floor(diffHour / 24);
    return `${diffDays}d ago`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden bg-slate-950/80 backdrop-blur-md animate-fade-in select-none">
      
      {/* Outer Modal Container */}
      <div 
        className="relative w-full max-w-7xl h-[96vh] sm:h-[92vh] max-h-[96vh] flex flex-col rounded-2xl sm:rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl text-slate-100 overflow-hidden"
        style={{ backgroundColor: '#0B132B' }}
      >
        
        {/* ========================================================================= */}
        {/* 1. MODAL TOP HEADER */}
        {/* ========================================================================= */}
        <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-2.5 sm:py-4 border-b border-slate-800 bg-slate-950/80 shrink-0 z-30">
          
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 animate-spin-slow" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 sm:space-x-2">
                <h2 className="font-mono font-bold text-xs sm:text-base text-sky-400 tracking-wider uppercase truncate">
                  GLOBAL READER ACTIVITY
                </h2>
                <span className="flex items-center space-x-1 px-1.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] sm:text-xs font-mono font-bold shrink-0">
                  <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-500"></span>
                  </span>
                  <span>LIVE</span>
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-slate-400 truncate">
                Real-Time Visitor Monitoring & Geolocation Intelligence • tonygists.name.ng
              </p>
            </div>
          </div>

          {/* Action Tools & Close */}
          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            <div className="hidden sm:flex items-center space-x-1 text-xs text-slate-400 px-3 py-1.5 rounded-xl bg-slate-800/60 border border-slate-700/40">
              <Clock className="w-3.5 h-3.5 text-slate-400 mr-1" />
              <span>Synced: {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            </div>

            <button
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 400);
              }}
              disabled={loading}
              className="p-1.5 sm:p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700/50 transition-all cursor-pointer"
              title="Refresh live visitor streams"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-rose-500/20 border border-slate-700/50 hover:border-rose-500/40 transition-all cursor-pointer"
              title="Close visitor dashboard"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. ADMIN SECURITY GATE (IF NOT ADMIN LOGGED IN) */}
        {/* ========================================================================= */}
        {!isAdmin && (
          <div className="px-3 py-2 sm:px-6 sm:py-3 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center space-x-2 min-w-0">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="text-[11px] sm:text-xs text-amber-200 truncate">
                <strong className="text-amber-300 inline font-semibold mr-1">Admin Mode:</strong>
                <span className="hidden sm:inline">Detailed visitor IP addresses and direct inspection streams are restricted to authorized Tonygists administrators.</span>
                <span className="inline sm:hidden">Full visitor IPs restricted to authorized admins.</span>
              </div>
            </div>

            {onAdminLogin && (
              <button
                onClick={onAdminLogin}
                className="px-2.5 py-1 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] sm:text-xs shadow-md transition-all cursor-pointer shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MAIN SCROLLABLE CONTAINER (Metrics + Tabs + Visitor Stream) */}
        {/* ========================================================================= */}
        <div className="flex-1 overflow-y-auto min-h-0">

          {/* ========================================================================= */}
          {/* 3. TOP METRICS CARDS */}
          {/* ========================================================================= */}
          <div className="p-3 sm:p-6 border-b border-slate-800/80 bg-slate-900/40">
            
            {/* Mobile Header for Metrics toggle */}
            <div className="flex items-center justify-between mb-2.5 sm:hidden">
              <span className="text-xs font-mono font-bold text-slate-300 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                <span>Live Traffic Overview ({metrics.visitorsOnlineNow} Online)</span>
              </span>
              <button
                onClick={() => setShowStatsOnMobile(prev => !prev)}
                className="text-[11px] font-mono text-sky-400 hover:text-sky-200 font-semibold px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/20 cursor-pointer"
              >
                {showStatsOnMobile ? 'Hide Stats ▲' : 'Show Stats ▼'}
              </button>
            </div>

            {showStatsOnMobile && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                
                {/* Metric 1: Online Now */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500/10 to-slate-900 border border-emerald-500/20 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-emerald-400 font-mono">ONLINE NOW</span>
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-white">
                    {metrics.visitorsOnlineNow.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    Active readers right now
                  </p>
                </div>

                {/* Metric 2: Total Today */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-800/40 border border-slate-700/50 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-sky-400 font-mono">TODAY</span>
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-white">
                    {metrics.totalVisitorsToday.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    Visitors since 00:00 UTC
                  </p>
                </div>

                {/* Metric 3: This Week */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-800/40 border border-slate-700/50 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-indigo-400 font-mono">THIS WEEK</span>
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-white">
                    {metrics.visitorsThisWeek.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    Rolling 7-day traffic
                  </p>
                </div>

                {/* Metric 4: This Month */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-800/40 border border-slate-700/50 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-purple-400 font-mono">THIS MONTH</span>
                    <Globe className="w-3.5 h-3.5 text-purple-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-white">
                    {metrics.visitorsThisMonth.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    Monthly cumulative readers
                  </p>
                </div>

                {/* Metric 5: Active Countries */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-800/40 border border-slate-700/50 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-amber-400 font-mono">COUNTRIES</span>
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono text-white">
                    {metrics.countriesVisiting.length}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    {metrics.countriesVisiting.slice(0, 3).map(c => c.countryFlag).join(' ')} Global reach
                  </p>
                </div>

                {/* Metric 6: Top Device */}
                <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-800/40 border border-slate-700/50 shadow-sm">
                  <div className="flex items-center justify-between text-slate-400 mb-1">
                    <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-rose-400 font-mono">DEVICES</span>
                    <Smartphone className="w-3.5 h-3.5 text-rose-400" />
                  </div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-white flex items-center space-x-1.5 pt-0.5">
                    <span>📱 {metrics.deviceBreakdown.mobile}</span>
                    <span className="text-slate-500">•</span>
                    <span>💻 {metrics.deviceBreakdown.desktop}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5 sm:mt-1 truncate">
                    Mobile vs Desktop ratio
                  </p>
                </div>

              </div>
            )}

          </div>

          {/* ========================================================================= */}
          {/* 4. NAVIGATION TABS */}
          {/* ========================================================================= */}
          <div className="sticky top-0 z-20 bg-[#0B132B]/95 backdrop-blur-md px-3 sm:px-6 py-2 border-b border-slate-800 flex items-center space-x-1 sm:space-x-2 overflow-x-auto text-xs shrink-0">
            
            <button
              onClick={() => setActiveTab('live')}
              className={`px-3 py-1.5 sm:py-2 rounded-xl font-medium transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 sm:space-x-2 text-[11px] sm:text-xs ${
                activeTab === 'live' 
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              <span>Live Visitors Stream ({filteredSessions.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('countries')}
              className={`px-3 py-1.5 sm:py-2 rounded-xl font-medium transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 sm:space-x-2 text-[11px] sm:text-xs ${
                activeTab === 'countries' 
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span>Country Summary ({metrics.countriesVisiting.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('pages')}
              className={`px-3 py-1.5 sm:py-2 rounded-xl font-medium transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 sm:space-x-2 text-[11px] sm:text-xs ${
                activeTab === 'pages' 
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-indigo-400" />
              <span>Most Visited Pages</span>
            </button>

            <button
              onClick={() => setActiveTab('privacy')}
              className={`px-3 py-1.5 sm:py-2 rounded-xl font-medium transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 sm:space-x-2 text-[11px] sm:text-xs ${
                activeTab === 'privacy' 
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span>Security & Privacy Compliance</span>
            </button>

          </div>

          {/* ========================================================================= */}
          {/* 5. TAB CONTENT BODY */}
          {/* ========================================================================= */}
          <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">

            {/* ------------------------------------------------------------- */}
            {/* TAB 1: LIVE VISITORS STREAM */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'live' && (
              <div className="space-y-4">
                
                {/* Search and Filters Toolbar */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  
                  {/* Search Bar */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search IP, country, city, URL, browser..."
                      className="w-full pl-10 pr-8 py-2 rounded-xl bg-slate-900 border border-slate-700/60 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filter Controls Row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    
                    {/* View Mode Switcher (Cards vs Table) */}
                    <div className="flex items-center space-x-1 bg-slate-900 rounded-xl border border-slate-700/60 p-1">
                      <button
                        onClick={() => setViewMode('cards')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                          viewMode === 'cards' 
                            ? 'bg-sky-500/20 text-sky-300 font-bold border border-sky-500/40 shadow-sm' 
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Display as cards"
                      >
                        📱 Cards
                      </button>
                      <button
                        onClick={() => setViewMode('table')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                          viewMode === 'table' 
                            ? 'bg-sky-500/20 text-sky-300 font-bold border border-sky-500/40 shadow-sm' 
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Display as full multi-column table (horizontal scrollable on mobile)"
                      >
                        📊 Full Table
                      </button>
                    </div>

                    {/* Status Filter */}
                    <select
                      value={statusFilter}
                      onChange={(e: any) => setStatusFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/60 text-slate-200 text-xs focus:outline-none focus:border-sky-500 cursor-pointer"
                    >
                      <option value="all">All Statuses (🟢 ⚪)</option>
                      <option value="online">🟢 Online Now Only</option>
                      <option value="offline">⚪ Offline Only</option>
                    </select>

                    {/* Device Filter */}
                    <select
                      value={deviceFilter}
                      onChange={(e: any) => setDeviceFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/60 text-slate-200 text-xs focus:outline-none focus:border-sky-500 cursor-pointer"
                    >
                      <option value="all">All Devices (📱 💻)</option>
                      <option value="mobile">📱 Mobile / Phones</option>
                      <option value="desktop">💻 Desktop / PC / Mac</option>
                      <option value="tablet">📟 Tablet / iPads</option>
                    </select>

                    {/* Country Filter */}
                    <select
                      value={countryFilter}
                      onChange={(e) => setCountryFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/60 text-slate-200 text-xs focus:outline-none focus:border-sky-500 cursor-pointer max-w-[140px]"
                    >
                      <option value="all">All Countries (🌐)</option>
                      {distinctCountries.map(c => (
                        <option key={c.country} value={c.country}>
                          {c.flag} {c.country}
                        </option>
                      ))}
                    </select>

                    {/* Sort Selector */}
                    <div className="flex items-center space-x-1 bg-slate-900 rounded-xl border border-slate-700/60 px-2 py-1">
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={sortBy}
                        onChange={(e: any) => setSortBy(e.target.value)}
                        className="bg-transparent text-slate-200 focus:outline-none cursor-pointer text-xs"
                      >
                        <option value="activity">Latest Activity</option>
                        <option value="country">Country</option>
                        <option value="ip">IP Address</option>
                        <option value="page">Current Page</option>
                      </select>
                      <button
                        onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                        className="p-1 hover:text-sky-400 font-mono font-bold cursor-pointer"
                        title="Toggle sort order"
                      >
                        {sortOrder === 'desc' ? '↓' : '↑'}
                      </button>
                    </div>

                  </div>

                </div>

                {/* VIEW MODE 1: FULL TABLE VIEW (HORIZONTALLY SCROLLABLE) */}
                {viewMode === 'table' && (
                  <div className="rounded-2xl border border-slate-800 overflow-x-auto bg-slate-950/40">
                    <table className="w-full text-left text-xs min-w-[700px]">
                      <thead className="bg-slate-950/80 text-slate-400 uppercase font-mono tracking-wider border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Country</th>
                          <th className="py-3 px-4">IP Address</th>
                          <th className="py-3 px-4">City / Region</th>
                          <th className="py-3 px-4">Device & OS</th>
                          <th className="py-3 px-4">Browser</th>
                          <th className="py-3 px-4">Current Page</th>
                          <th className="py-3 px-4 text-right">Last Active</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {filteredSessions.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-slate-500">
                              <Globe className="w-8 h-8 mx-auto mb-2 opacity-30 animate-pulse" />
                              <p className="font-medium">No visitor sessions matched the current filter criteria.</p>
                              <button 
                                onClick={() => {
                                  setSearchQuery('');
                                  setStatusFilter('all');
                                  setDeviceFilter('all');
                                  setCountryFilter('all');
                                }} 
                                className="mt-3 px-4 py-1.5 rounded-xl bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 text-xs font-semibold cursor-pointer"
                              >
                                Clear Filters
                              </button>
                            </td>
                          </tr>
                        ) : (
                          filteredSessions.map((session) => (
                            <tr
                              key={session.id}
                              onClick={() => setSelectedVisitor(session)}
                              className="hover:bg-slate-800/40 transition-colors cursor-pointer group"
                            >
                              {/* Status */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className={`inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${
                                  session.isOnline 
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' 
                                    : 'bg-slate-800 text-slate-400 border border-slate-700/40'
                                }`}>
                                  <span>{session.isOnline ? '🟢' : '⚪'}</span>
                                  <span>{session.isOnline ? 'Online' : 'Offline'}</span>
                                </span>
                              </td>

                              {/* Country */}
                              <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-200">
                                <span className="text-base mr-1.5">{session.countryFlag || '🌐'}</span>
                                <span>{session.country}</span>
                              </td>

                              {/* IP Address */}
                              <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-300">
                                <div className="flex items-center space-x-1.5">
                                  <span>
                                    {isAdmin ? session.ipAddress : `${(session.ipAddress || '102.xxx').split('.').slice(0, 2).join('.')}.xxx.xxx`}
                                  </span>
                                  {isAdmin && (
                                    <button
                                      onClick={(e) => handleCopyIp(session.ipAddress, e)}
                                      className="p-1 text-slate-500 hover:text-sky-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                      title="Copy IP Address"
                                    >
                                      {copiedIp === session.ipAddress ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </td>

                              {/* City / Region */}
                              <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                                <span className="font-medium">{session.city || 'Lagos'}</span>
                                {session.region && <span className="text-slate-500 text-[11px]">, {session.region}</span>}
                              </td>

                              {/* Device & OS */}
                              <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                                <span className="font-mono text-xs">{session.device || 'Desktop'}</span>
                                <span className="block text-[11px] text-slate-500">{session.operatingSystem}</span>
                              </td>

                              {/* Browser */}
                              <td className="py-3 px-4 whitespace-nowrap text-slate-300 font-mono text-xs">
                                {session.browser}
                              </td>

                              {/* Current Page */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/50 font-mono text-sky-300 text-xs truncate max-w-[140px] inline-block">
                                  {session.currentPage || '/'}
                                </span>
                              </td>

                              {/* Last Active */}
                              <td className="py-3 px-4 whitespace-nowrap text-right font-mono text-slate-400 text-xs">
                                {formatRelativeTime(session.lastActiveAt)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VIEW MODE 2: RESPONSIVE CARDS VIEW */}
                {viewMode === 'cards' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredSessions.length === 0 ? (
                      <div className="col-span-full py-12 text-center text-slate-500 bg-slate-950/40 rounded-2xl border border-slate-800 p-6">
                        <Globe className="w-8 h-8 mx-auto mb-2 opacity-30 animate-pulse" />
                        <p className="font-medium text-xs">No visitor sessions matched the current filter criteria.</p>
                      </div>
                    ) : (
                      filteredSessions.map((session) => (
                        <div
                          key={session.id}
                          onClick={() => setSelectedVisitor(session)}
                          className="p-3.5 sm:p-4 rounded-2xl bg-slate-950/60 border border-slate-800 hover:border-sky-500/50 transition-all cursor-pointer space-y-2.5 shadow-sm hover:shadow-sky-500/5"
                        >
                          {/* Top Row: Country, Flag & Status Badge */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2 min-w-0">
                              <span className="text-xl shrink-0">{session.countryFlag || '🌐'}</span>
                              <span className="font-bold text-sm text-slate-100 truncate">{session.country}</span>
                            </div>
                            
                            <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium shrink-0 ${
                              session.isOnline 
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' 
                                : 'bg-slate-800 text-slate-400 border border-slate-700/40'
                            }`}>
                              <span>{session.isOnline ? '🟢' : '⚪'}</span>
                              <span>{session.isOnline ? 'Online' : 'Offline'}</span>
                            </span>
                          </div>

                          {/* Location & IP Address */}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="text-slate-400 truncate">
                              <span className="text-slate-500 block text-[10px] uppercase font-mono">Location</span>
                              <span className="text-slate-200 font-medium">{session.city}, {session.region || session.country}</span>
                            </div>

                            <div className="text-slate-400 truncate font-mono">
                              <span className="text-slate-500 block text-[10px] uppercase">IP Address</span>
                              <span className="text-sky-300">
                                {isAdmin ? session.ipAddress : `${(session.ipAddress || '102.xxx').split('.').slice(0, 2).join('.')}.xxx.xxx`}
                              </span>
                            </div>
                          </div>

                          {/* Device, Browser & Page */}
                          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                            <div className="truncate">
                              <span className="text-slate-500 block text-[10px] uppercase font-mono">Device / OS</span>
                              <span className="text-slate-300">{session.device} • {session.browser}</span>
                            </div>

                            <div className="truncate">
                              <span className="text-slate-500 block text-[10px] uppercase font-mono">Current Page</span>
                              <span className="text-emerald-400 font-mono">{session.currentPage || '/'}</span>
                            </div>
                          </div>

                          {/* Footer: Last active timestamp */}
                          <div className="pt-1.5 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-800/50">
                            <span>Last active: {formatRelativeTime(session.lastActiveAt)}</span>
                            <span className="text-sky-400 font-medium flex items-center hover:underline">
                              Inspect <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

              </div>
            )}

          {/* ------------------------------------------------------------- */}
          {/* TAB 2: COUNTRY SUMMARY (Section 5 Requirements) */}
          {/* ------------------------------------------------------------- */}
          {activeTab === 'countries' && (
            <div className="space-y-6">
              
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
                <h3 className="font-bold text-sm text-slate-200 mb-1 flex items-center space-x-2">
                  <Globe className="w-4 h-4 text-sky-400" />
                  <span>Global Visitor Geographic Breakdown</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Real-time geographic distribution of Tonygists active and historical reader sessions.
                </p>
              </div>

              {/* Country List Items */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {metrics.countriesVisiting.length === 0 ? (
                  <div className="col-span-2 py-12 text-center text-slate-500">
                    No country metrics recorded yet.
                  </div>
                ) : (
                  metrics.countriesVisiting.map((c) => (
                    <div
                      key={c.country}
                      className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 space-y-2 hover:border-slate-700 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <span className="text-2xl">{c.countryFlag}</span>
                          <div>
                            <h4 className="font-bold text-sm text-slate-100">{c.country}</h4>
                            <span className="text-[11px] text-slate-500 font-mono">Code: {c.countryCode}</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="font-mono font-bold text-base text-white">{c.totalVisitors}</span>
                          <span className="text-xs text-slate-400 ml-1">visitors</span>
                          {c.onlineVisitors > 0 && (
                            <span className="block text-[11px] text-emerald-400 font-medium">
                              🟢 {c.onlineVisitors} online now
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Percentage Progress Bar */}
                      <div className="space-y-1">
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500"
                            style={{ width: `${Math.max(c.percentage, 4)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                          <span>Traffic Share</span>
                          <span>{c.percentage}%</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

            </div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* TAB 3: MOST VISITED PAGES */}
          {/* ------------------------------------------------------------- */}
          {activeTab === 'pages' && (
            <div className="space-y-4">
              
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
                <h3 className="font-bold text-sm text-slate-200 mb-1 flex items-center space-x-2">
                  <Compass className="w-4 h-4 text-indigo-400" />
                  <span>Most Visited URLs & Real-Time Reader Distribution</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Ranking of Tonygists platform sections based on live engagement and active views.
                </p>
              </div>

              <div className="space-y-3">
                {metrics.mostVisitedPages.length === 0 ? (
                  <div className="py-12 text-center text-slate-500">
                    No page session data available.
                  </div>
                ) : (
                  metrics.mostVisitedPages.map((page, idx) => (
                    <div
                      key={page.path}
                      className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-slate-800 flex items-center justify-center font-mono font-bold text-xs text-sky-400 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h4 className="font-mono text-sm font-semibold text-sky-300 truncate">
                            {page.path}
                          </h4>
                          <p className="text-xs text-slate-400 truncate">{page.title}</p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-4 shrink-0 text-right">
                        <div>
                          <span className="font-mono font-bold text-base text-white">{page.views}</span>
                          <span className="text-xs text-slate-400 ml-1">views</span>
                        </div>
                        {page.activeNow > 0 && (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold">
                            🟢 {page.activeNow} active now
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

            </div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* TAB 4: PRIVACY & COMPLIANCE (Section 10 Requirements) */}
          {/* ------------------------------------------------------------- */}
          {activeTab === 'privacy' && (
            <div className="space-y-6 max-w-3xl mx-auto p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
              
              <div className="flex items-center space-x-3 pb-4 border-b border-slate-800">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-100">Tonygists Visitor Analytics & Privacy Policy</h3>
                  <p className="text-xs text-slate-400">GDPR & NDPR Compliant Real-Time Visitor Telemetry Protocol</p>
                </div>
              </div>

              <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
                <p>
                  Tonygists Media & Tech Hub collects approximate geographical coordinates, IP addresses, browser user agents, and page session heartbeats strictly for cybersecurity diagnostics, DDOS mitigation, real-time reader counter telemetry, and content delivery network optimization.
                </p>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  <strong className="text-white block font-semibold">Data Protection Safeguards:</strong>
                  <ul className="list-disc pl-5 space-y-1 text-slate-400">
                    <li>Visitor IP addresses are protected under administrative role-based access control and are never exposed publicly.</li>
                    <li>No personally identifying information (such as personal names, email addresses, or phone numbers) is recorded as part of standard visitor tracking.</li>
                    <li>Geolocation is resolved to approximate municipal and regional boundaries via trusted geolocation networks.</li>
                    <li>Session heartbeats are stored with strict retention intervals.</li>
                  </ul>
                </div>

                <p className="text-slate-400">
                  For further information on our platform data handling practices, visit our official <a href="/privacy" className="text-sky-400 underline font-semibold">Privacy Policy</a> and <a href="/cookie-policy" className="text-sky-400 underline font-semibold">Cookie Policy</a> pages.
                </p>
              </div>

            </div>
          )}

        </div>
      </div>

        {/* ========================================================================= */}
        {/* 6. INDIVIDUAL VISITOR INSPECTOR DRAWER (MODAL OVERLAY) */}
        {/* ========================================================================= */}
        {selectedVisitor && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5 text-left text-slate-200">
              
              {/* Drawer Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <span className="text-3xl">{selectedVisitor.countryFlag || '🌐'}</span>
                  <div>
                    <h3 className="font-bold text-base text-white">{selectedVisitor.country}</h3>
                    <p className="text-xs text-slate-400">{selectedVisitor.city}, {selectedVisitor.region || selectedVisitor.country}</p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedVisitor(null)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status & Timing Banner */}
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2">
                  <span>{selectedVisitor.isOnline ? '🟢' : '⚪'}</span>
                  <span className="font-bold">{selectedVisitor.isOnline ? 'Online Now' : 'Offline'}</span>
                </div>
                <span className="text-slate-400 font-mono">
                  Active: {formatRelativeTime(selectedVisitor.lastActiveAt)}
                </span>
              </div>

              {/* Technical Specifications Grid */}
              <div className="space-y-2.5 text-xs">
                
                {/* IP Address */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">IP Address:</span>
                  <div className="flex items-center space-x-1.5 font-mono text-sky-400 font-bold">
                    <span>{isAdmin ? selectedVisitor.ipAddress : `${(selectedVisitor.ipAddress || '102.xxx').split('.').slice(0, 2).join('.')}.xxx.xxx`}</span>
                    {isAdmin && (
                      <button
                        onClick={(e) => handleCopyIp(selectedVisitor.ipAddress, e)}
                        className="p-1 text-slate-400 hover:text-white"
                        title="Copy IP"
                      >
                        {copiedIp === selectedVisitor.ipAddress ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Device & OS */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Device & OS:</span>
                  <span className="font-medium text-white">{selectedVisitor.device} ({selectedVisitor.operatingSystem})</span>
                </div>

                {/* Browser */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Browser:</span>
                  <span className="font-medium text-white">{selectedVisitor.browser}</span>
                </div>

                {/* Current Page */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Current Page:</span>
                  <span className="font-mono text-emerald-400 font-semibold">{selectedVisitor.currentPage}</span>
                </div>

                {/* Referrer */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Referrer / Source:</span>
                  <span className="text-slate-300 truncate max-w-[200px]">{selectedVisitor.referrer || 'Direct'}</span>
                </div>

                {/* Timezone */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Approx Timezone:</span>
                  <span className="font-mono text-slate-300">{selectedVisitor.timezone || 'Africa/Lagos'}</span>
                </div>

                {/* First Visit Timestamp */}
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">First Connected:</span>
                  <span className="text-slate-300">{new Date(selectedVisitor.firstVisitAt || Date.now()).toLocaleString()}</span>
                </div>

                {/* ISP Network */}
                {selectedVisitor.isp && (
                  <div className="flex justify-between py-1.5 border-b border-slate-800">
                    <span className="text-slate-400">ISP / Network:</span>
                    <span className="text-slate-300 truncate max-w-[200px]">{selectedVisitor.isp}</span>
                  </div>
                )}

              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-2">
                {isAdmin && (
                  <button
                    onClick={(e) => handleDeleteSession(selectedVisitor.id, e)}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-medium flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Record</span>
                  </button>
                )}

                <button
                  onClick={() => setSelectedVisitor(null)}
                  className="ml-auto px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Done
                </button>
              </div>

            </div>
          </div>
        )}

      </div>

    </div>
  );
};
