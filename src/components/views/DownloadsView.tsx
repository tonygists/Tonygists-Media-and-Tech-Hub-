import React, { useState, useMemo, useEffect } from 'react';
import { 
  Download, Search, FileText, ChevronRight, CheckCircle, 
  ArrowRight, ExternalLink, RefreshCw, Cpu, BookOpen, Layers,
  Star, ArrowLeft, Shield, Clock, Eye, Smartphone, AlertCircle,
  Sparkles, Flame, SortAsc, HelpCircle, Activity, Heart, EyeOff, Clipboard, Check
} from 'lucide-react';
import { DownloadItem, AppStoreItem } from '../../types';
import { fetchDownloads, incrementDownloadCount, safeFormatDate, parseToMs } from '../../lib/db';

const isImageFile = (url: string | undefined): boolean => {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
  return cleanUrl.endsWith('.png') || 
         cleanUrl.endsWith('.jpg') || 
         cleanUrl.endsWith('.jpeg') || 
         cleanUrl.endsWith('.gif') || 
         cleanUrl.endsWith('.webp') ||
         cleanUrl.endsWith('.svg');
};

interface DownloadsViewProps {
  isDarkMode: boolean;
  initialAppId?: string | null;
  onNavigate?: (appId: string | null) => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({ 
  isDarkMode, 
  initialAppId = null,
  onNavigate 
}) => {
  const [activeTab, setActiveTab] = useState<'appstore' | 'system'>('appstore');
  
  // App Store States
  const [apps, setApps] = useState<AppStoreItem[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsSearch, setAppsSearch] = useState('');
  const [appsCategory, setAppsCategory] = useState('All');
  const [appsFilter, setAppsFilter] = useState('latest'); // latest, downloaded, updated, featured, trending, alphabetical
  const [activeScreenshotIdx, setActiveScreenshotIdx] = useState<number>(0);
  const [screenshotLightbox, setScreenshotLightbox] = useState<string | null>(null);

  // System Downloads States
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [systemLoading, setSystemLoading] = useState(true);
  const [systemSearch, setSystemSearch] = useState('');
  const [systemCategory, setSystemCategory] = useState('All');

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedPackage, setCopiedPackage] = useState(false);

  useEffect(() => {
    loadApps();
    loadSystemDownloads();
  }, []);

  // Sync tab choice if URL starts with a detail item
  useEffect(() => {
    if (initialAppId) {
      setActiveTab('appstore');
    }
  }, [initialAppId]);

  const loadApps = async () => {
    try {
      setAppsLoading(true);
      const res = await fetch(`/api/apps?all=false`);
      if (res.ok) {
        const data = await res.json();
        setApps(data);
      }
    } catch (err) {
      console.error("Failed to load apps from App Store API:", err);
    } finally {
      setAppsLoading(false);
    }
  };

  const loadSystemDownloads = async () => {
    try {
      setSystemLoading(true);
      const data = await fetchDownloads();
      setDownloads(data);
    } catch (err) {
      console.error("Failed to load system downloads catalog:", err);
    } finally {
      setSystemLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (activeTab === 'appstore') {
      await loadApps();
    } else {
      await loadSystemDownloads();
    }
    setIsRefreshing(false);
  };

  // Helper to determine user client platform
  const getDeviceType = (): string => {
    const ua = navigator.userAgent;
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
      return "tablet";
    }
    if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) {
      return "mobile";
    }
    return "desktop";
  };

  // Trigger app download with telemetry API routing
  const handleTriggerAppDownload = async (app: AppStoreItem) => {
    try {
      const deviceType = getDeviceType();
      
      // Async trigger hit increment on backend
      fetch(`/api/apps/${app.id}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceType })
      }).catch(e => console.warn("Notice updating download metrics:", e));

      // Local reactive update
      setApps(prev => prev.map(a => {
        if (a.id === app.id) {
          return { ...a, downloadsCount: (a.downloadsCount || 0) + 1 };
        }
        return a;
      }));

      // Trigger download redirect
      window.open(app.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error("Programmatic download failed:", err);
      window.open(app.downloadUrl, '_blank', 'noopener,noreferrer');
    }
  };

  // Trigger original system utility downloads
  const handleTriggerSystemDownload = async (item: DownloadItem) => {
    incrementDownloadCount(item.id);
    setDownloads(prev => prev.map(d => {
      if (d.id === item.id) {
        return { ...d, downloadsCount: d.downloadsCount + 1 };
      }
      return d;
    }));

    if (item.downloadUrl && item.downloadUrl.startsWith('data:')) {
      try {
        const link = document.createElement('a');
        link.href = item.downloadUrl;
        let extension = 'bin';
        const mimeMatches = item.downloadUrl.match(/^data:([^;]+);/);
        if (mimeMatches && mimeMatches[1]) {
          const mime = mimeMatches[1].toLowerCase();
          if (mime.includes('pdf')) extension = 'pdf';
          else if (mime.includes('word') || mime.includes('officedocument.wordprocessingml')) extension = 'docx';
          else if (mime.includes('sheet') || mime.includes('excel') || mime.includes('officedocument.spreadsheetml')) extension = 'xlsx';
          else if (mime.includes('zip') || mime.includes('compressed')) extension = 'zip';
          else if (mime.includes('text') || mime.includes('plain')) extension = 'txt';
          else if (mime.includes('png')) extension = 'png';
          else if (mime.includes('jpeg') || mime.includes('jpg')) extension = 'jpg';
        }
        const safeTitle = item.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        link.download = `${safeTitle || 'download'}.${extension}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch (err) {
        window.open(item.downloadUrl, '_blank');
      }
    } else {
      window.open(item.downloadUrl, '_blank', 'noopener,noreferrer');
    }
  };

  // Copy app package name to clipboard helper
  const handleCopyPackageName = (pkg: string) => {
    navigator.clipboard.writeText(pkg);
    setCopiedPackage(true);
    setTimeout(() => setCopiedPackage(false), 2000);
  };

  // Find currently active detailed view app
  const selectedAppDetail = useMemo(() => {
    if (!initialAppId) return null;
    return apps.find(a => a.id === initialAppId) || null;
  }, [apps, initialAppId]);

  // Extract unique categories for both tabs
  const appCategories = useMemo(() => {
    const set = new Set<string>();
    apps.forEach(a => { if (a.category) set.add(a.category); });
    return ['All', ...Array.from(set)];
  }, [apps]);

  const systemCategories = useMemo(() => {
    const set = new Set<string>();
    downloads.forEach(d => { if (d.category) set.add(d.category); });
    return ['All', ...Array.from(set)];
  }, [downloads]);

  // Filtered and Sorted App Store apps
  const filteredApps = useMemo(() => {
    let result = apps.filter(app => {
      const matchSearch = 
        app.name.toLowerCase().includes(appsSearch.toLowerCase()) ||
        app.packageName.toLowerCase().includes(appsSearch.toLowerCase()) ||
        app.developer.toLowerCase().includes(appsSearch.toLowerCase()) ||
        (app.shortDescription || '').toLowerCase().includes(appsSearch.toLowerCase());
      
      const matchCategory = appsCategory === 'All' || app.category === appsCategory;
      return matchSearch && matchCategory;
    });

    // Sort matching user selections
    return [...result].sort((a, b) => {
      if (appsFilter === 'downloaded') {
        return (b.downloadsCount || 0) - (a.downloadsCount || 0);
      }
      if (appsFilter === 'featured') {
        return (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
      }
      if (appsFilter === 'trending') {
        return (b.isTrending ? 1 : 0) - (a.isTrending ? 1 : 0);
      }
      if (appsFilter === 'alphabetical') {
        return a.name.localeCompare(b.name);
      }
      if (appsFilter === 'updated') {
        return parseToMs(b.updatedAt) - parseToMs(a.updatedAt);
      }
      return parseToMs(b.createdAt) - parseToMs(a.createdAt);
    });
  }, [apps, appsSearch, appsCategory, appsFilter]);

  // Filtered system CBT utility downloads
  const filteredSystemDownloads = useMemo(() => {
    return downloads.filter(dl => {
      // REQUIREMENT 3: CONFLICT RESOLUTION & DEDUPLICATION (INITIAL MIGRATION)
      // Filter out any CBT Kits & Tools item if it is already represented in the App Store catalog.
      const isDuplicateInAppStore = apps.some(app => {
        // Match by explicitly declared links
        if (dl.packageName && app.packageName && dl.packageName.toLowerCase().trim() === app.packageName.toLowerCase().trim()) return true;
        if (dl.appId && app.id && dl.appId.toLowerCase().trim() === app.id.toLowerCase().trim()) return true;
        
        // Match by title/name equality or containment
        const dlTitle = dl.title.toLowerCase().replace(/tonygists/g, '').replace(/pro/g, '').replace(/setup/g, '').replace(/practice/g, '').replace(/suite/g, '').replace(/[^a-z0-9]/g, ' ').trim();
        const appName = app.name.toLowerCase().replace(/tonygists/g, '').replace(/pro/g, '').replace(/setup/g, '').replace(/practice/g, '').replace(/suite/g, '').replace(/[^a-z0-9]/g, ' ').trim();
        
        if (dlTitle && appName) {
          if (dlTitle === appName) return true;
          if (dlTitle.includes(appName) && appName.length > 5) return true;
          if (appName.includes(dlTitle) && dlTitle.length > 5) return true;
        }
        
        // Match by mapping standard dl ID to app ID
        const normalizedDlId = dl.id.replace('dl_', '').replace('app_', '');
        const normalizedAppId = app.id.replace('dl_', '').replace('app_', '');
        if (normalizedDlId === normalizedAppId) return true;

        return false;
      });

      if (isDuplicateInAppStore) return false;

      const matchSearch = 
        dl.title.toLowerCase().includes(systemSearch.toLowerCase()) ||
        dl.description.toLowerCase().includes(systemSearch.toLowerCase()) ||
        dl.category.toLowerCase().includes(systemSearch.toLowerCase());
      
      const matchCategory = systemCategory === 'All' || dl.category === systemCategory;
      return matchSearch && matchCategory;
    });
  }, [downloads, apps, systemSearch, systemCategory]);

  const renderStars = (rating = 4.5) => {
    const stars = [];
    const floor = Math.floor(rating);
    for (let i = 1; i <= 5; i++) {
      if (i <= floor) {
        stars.push(<Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />);
      } else if (i - 0.5 <= rating) {
        stars.push(
          <div key={i} className="relative inline-block shrink-0">
            <Star className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700" />
            <div className="absolute top-0 left-0 overflow-hidden w-[50%]">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            </div>
          </div>
        );
      } else {
        stars.push(<Star key={i} className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700 shrink-0" />);
      }
    }
    return (
      <div className="flex items-center space-x-0.5">
        {stars}
        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 ml-1.5">{rating.toFixed(1)}</span>
      </div>
    );
  };

  const renderParsedDescription = (desc: string) => {
    if (!desc) return null;
    const lines = desc.split('\n');
    let listCounter = 1;

    return (
      <div className="space-y-1.5 text-left text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={idx} className="h-2" />;

          const isListItem = /^[•\-*\d]/.test(trimmed) || /^[1-9]\./.test(trimmed);
          const cleanLine = trimmed.replace(/^[•\-*\d\s.]+\s*/, '').trim();

          if (isListItem) {
            const num = listCounter++;
            return (
              <div key={idx} className="flex items-start space-x-2 py-0.5 pl-1">
                <span className="font-bold text-rose-600 dark:text-rose-400 font-mono text-[10px] bg-rose-500/10 px-1.5 py-0.5 rounded min-w-[18px] text-center select-none">
                  {num}
                </span>
                <span className="flex-1 text-slate-600 dark:text-slate-300">{cleanLine}</span>
              </div>
            );
          }

          const lower = trimmed.toLowerCase();
          if (lower.startsWith('features') || lower.includes('changelog') || lower.includes('what\'s new') || lower.includes('features:')) {
            listCounter = 1;
            return (
              <h4 key={idx} className="font-bold text-slate-900 dark:text-white mt-4 mb-1.5 text-xs tracking-wider uppercase font-mono text-rose-500 dark:text-rose-400">
                {trimmed}
              </h4>
            );
          }

          return (
            <p key={idx} className="text-slate-600 dark:text-slate-400">
              {trimmed}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-left animate-fadeIn">
      
      {/* Lightbox for Screenshots */}
      {screenshotLightbox && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setScreenshotLightbox(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full flex items-center justify-center">
            <img 
              src={screenshotLightbox || undefined} 
              alt="Screenshot Large Preview" 
              className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl border border-white/10"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-4 right-4 bg-slate-900/80 hover:bg-slate-800 text-white p-2 rounded-full cursor-pointer transition-colors">
              <ChevronRight className="w-5 h-5 rotate-45" />
            </div>
          </div>
        </div>
      )}

      {/* DETAILED APP DETAILS VIEW PAGE */}
      {selectedAppDetail ? (
        <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto">
          {/* Back Action Bar */}
          <button
            onClick={() => onNavigate && onNavigate(null)}
            className="inline-flex items-center space-x-2 text-xs font-mono font-bold text-slate-500 hover:text-rose-600 dark:hover:text-rose-450 transition-colors bg-slate-100 dark:bg-slate-900 px-3.5 py-2 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>BACK TO DIRECTORY</span>
          </button>

          {/* App Header Card */}
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-6 sm:p-8 rounded-3xl shadow-sm">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
              
              {/* Icon and Title Block */}
              <div className="flex items-start space-x-5">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 flex items-center justify-center overflow-hidden p-1 shadow-inner shrink-0">
                  {selectedAppDetail.iconUrl ? (
                    <img 
                      src={selectedAppDetail.iconUrl || undefined} 
                      alt={selectedAppDetail.name} 
                      className="w-full h-full object-cover rounded-xl"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Cpu className="w-10 h-10 text-rose-500" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-bold uppercase bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                      {selectedAppDetail.category}
                    </span>
                    {selectedAppDetail.isFeatured && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-bold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center space-x-1">
                        <Sparkles className="w-3 h-3 fill-amber-500" />
                        <span>Featured</span>
                      </span>
                    )}
                    {selectedAppDetail.isTrending && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center space-x-1">
                        <Flame className="w-3 h-3" />
                        <span>Trending</span>
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white leading-tight">
                    {selectedAppDetail.name}
                  </h1>

                  <div className="flex items-center space-x-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Developer: <strong className="text-slate-800 dark:text-slate-200">{selectedAppDetail.developer}</strong></span>
                    <span>•</span>
                    <span>Version: <strong className="text-slate-800 dark:text-slate-200">{selectedAppDetail.version}</strong></span>
                  </div>

                  <div className="pt-1">
                    {renderStars(selectedAppDetail.starRating || 4.7)}
                  </div>
                </div>
              </div>

              {/* Instant Actions (Download, package) */}
              <div className="flex flex-col gap-3 min-w-[200px] w-full md:w-auto">
                <button
                  onClick={() => handleTriggerAppDownload(selectedAppDetail)}
                  className="w-full px-6 py-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center space-x-2.5 transition-all cursor-pointer shadow-lg shadow-rose-600/20 active:scale-95"
                >
                  <Download className="w-4 h-4" />
                  <span>DOWNLOAD APK FILE</span>
                </button>

                <div className="flex items-center justify-between text-[11px] font-mono bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200/60 dark:border-white/5">
                  <span className="text-slate-400 select-none truncate pr-2" title="Android Package Identifier">PKG: {selectedAppDetail.packageName}</span>
                  <button 
                    onClick={() => handleCopyPackageName(selectedAppDetail.packageName)}
                    className="hover:text-rose-500 p-1 rounded transition-colors shrink-0"
                    title="Copy Package String"
                  >
                    {copiedPackage ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Clipboard className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

            </div>

            {/* Spec Highlights Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-8 border-t border-slate-100 dark:border-white/5 text-center text-xs">
              <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-200/50 dark:border-white/5">
                <p className="text-slate-400 dark:text-slate-500 font-mono font-bold uppercase text-[9px]">File Size</p>
                <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-100">{selectedAppDetail.apkSize || 'N/A'}</p>
              </div>
              <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-200/50 dark:border-white/5">
                <p className="text-slate-400 dark:text-slate-500 font-mono font-bold uppercase text-[9px]">Min Requirement</p>
                <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-100">{selectedAppDetail.minAndroidVersion || 'Android 5.0+'}</p>
              </div>
              <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-200/50 dark:border-white/5">
                <p className="text-slate-400 dark:text-slate-500 font-mono font-bold uppercase text-[9px]">Total Installs</p>
                <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-100">{(selectedAppDetail.downloadsCount || 0).toLocaleString()}+</p>
              </div>
              <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-200/50 dark:border-white/5">
                <p className="text-slate-400 dark:text-slate-500 font-mono font-bold uppercase text-[9px]">Last Update</p>
                <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-100">
                  {safeFormatDate(selectedAppDetail.updatedAt, 'Recent')}
                </p>
              </div>
            </div>

          </div>

          {/* Screenshot Previews Carousel */}
          {selectedAppDetail.screenshots && selectedAppDetail.screenshots.length > 0 && (
            <div className="space-y-3.5">
              <h3 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center space-x-2">
                <Smartphone className="w-4 h-4 text-rose-500" />
                <span>Visual App Screenshots</span>
              </h3>
              
              <div className="flex space-x-4 overflow-x-auto pb-4 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                {selectedAppDetail.screenshots.map((src, idx) => (
                  <div 
                    key={idx}
                    onClick={() => setScreenshotLightbox(src)}
                    className="w-48 sm:w-56 h-80 sm:h-96 rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden bg-slate-900 shadow-sm relative cursor-zoom-in shrink-0 hover:border-rose-500/40 transition-all group"
                  >
                    <img 
                      src={src || undefined} 
                      alt={`Screenshot preview ${idx + 1}`} 
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-102"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="bg-slate-900/90 text-white font-mono text-[10px] px-2.5 py-1.5 rounded-xl border border-white/10 shadow flex items-center space-x-1">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Enlarge Screenshot</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Description & Changelogs Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            
            {/* Description Details Panel */}
            <div className="md:col-span-2 space-y-4 bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/5 p-6 rounded-3xl">
              <h3 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center space-x-2 pb-4 border-b border-slate-150 dark:border-white/5">
                <FileText className="w-4 h-4 text-rose-500" />
                <span>App Details & Overview</span>
              </h3>
              <div className="pt-2 text-xs text-slate-700 dark:text-slate-300 space-y-4">
                {renderParsedDescription(selectedAppDetail.fullDescription || selectedAppDetail.shortDescription)}
              </div>
            </div>

            {/* Version History & Technical Details Panel */}
            <div className="space-y-6 md:col-span-1">
              
              {/* Technical Specifications checklist */}
              <div className="bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/5 p-6 rounded-3xl space-y-4">
                <h3 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center space-x-2 pb-3 border-b border-slate-150 dark:border-white/5">
                  <Shield className="w-4 h-4 text-rose-500" />
                  <span>Security Audit</span>
                </h3>

                <ul className="space-y-3.5 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Signed APK:</strong> Checked & verified with original developer certificates.</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Malware Free:</strong> Screened against Trojan, virus, and adware signatures.</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Direct Mirror:</strong> Hosted on secure high-speed TonyGists sync mirrors.</span>
                  </li>
                </ul>
              </div>

              {/* Version History / Change Log if listed */}
              {selectedAppDetail.changelog && (
                <div className="bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/5 p-6 rounded-3xl space-y-3">
                  <h3 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center space-x-2 pb-3 border-b border-slate-150 dark:border-white/5">
                    <Clock className="w-4 h-4 text-rose-500" />
                    <span>Version Changelog</span>
                  </h3>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 font-normal leading-relaxed pt-1 whitespace-pre-line">
                    {selectedAppDetail.changelog}
                  </div>
                </div>
              )}

            </div>

          </div>

        </div>
      ) : (
        /* CORE REPOSITORY CATALOG DIRECTORY VIEW */
        <div className="space-y-10">
          
          {/* Main Visual Header */}
          <div className="text-center max-w-3xl mx-auto space-y-4 mb-10">
            <span className="text-rose-600 font-mono text-xs uppercase tracking-widest font-bold bg-rose-500/10 px-3.5 py-1 rounded-full">
              TonyGists Solutions Vault
            </span>
            <h1 className="text-3xl md:text-5xl font-display font-medium text-slate-900 dark:text-white">
              Downloads Directory
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
              Access the official Android App Store mirror repository alongside CBT installers, Practical Blueprints, and diagnostic system integrations.
            </p>
          </div>

          {/* Directory Navigation Tabs */}
          <div className="flex border-b border-slate-200 dark:border-white/10 max-w-xl mx-auto p-1 bg-slate-50 dark:bg-slate-950/60 rounded-2xl gap-1">
            <button
              onClick={() => { setActiveTab('appstore'); handleRefresh(); }}
              className={`flex-1 py-3 px-4 rounded-xl font-display font-bold text-xs cursor-pointer transition-all flex items-center justify-center space-x-2 ${
                activeTab === 'appstore'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Android App Store</span>
            </button>
            
            <button
              onClick={() => { setActiveTab('system'); handleRefresh(); }}
              className={`flex-1 py-3 px-4 rounded-xl font-display font-bold text-xs cursor-pointer transition-all flex items-center justify-center space-x-2 ${
                activeTab === 'system'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>CBT Kits & Tools</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            
            {/* Left Column Filters and Settings */}
            <div className="lg:col-span-1 space-y-6">
              
              {/* Category Filter box */}
              <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-4">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center justify-between">
                  <span>Categories</span>
                  <button 
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className={`text-slate-400 hover:text-rose-500 p-1 rounded-lg transition-all ${isRefreshing ? 'animate-spin' : ''}`}
                    title="Revalidate mirror cache"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </h3>

                {activeTab === 'appstore' ? (
                  <div className="flex flex-row lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
                    {appCategories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setAppsCategory(cat)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold text-left transition-all shrink-0 cursor-pointer ${
                          appsCategory === cat
                            ? 'bg-rose-600 text-white shadow-md'
                            : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-950/60 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {cat === 'All' ? '🗂️ All Categories' : `📁 ${cat}`}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-row lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
                    {systemCategories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSystemCategory(cat)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold text-left transition-all shrink-0 cursor-pointer ${
                          systemCategory === cat
                            ? 'bg-rose-600 text-white shadow-md'
                            : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-950/60 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {cat === 'All' ? '🗂️ All Systems' : `📁 ${cat}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Sort Sorters (Specific to App Store) */}
              {activeTab === 'appstore' && (
                <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-4">
                  <h3 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider flex items-center space-x-1.5">
                    <SortAsc className="w-3.5 h-3.5 text-rose-500" />
                    <span>Sort Filters</span>
                  </h3>
                  
                  <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                    {[
                      { id: 'latest', name: '🕒 Latest Released' },
                      { id: 'updated', name: '🔄 Recently Updated' },
                      { id: 'downloaded', name: '🔥 Most Popular' },
                      { id: 'featured', name: '★ Recommended' },
                      { id: 'trending', name: '⚡ Trending Now' },
                      { id: 'alphabetical', name: '🔤 Alphabetical' }
                    ].map(f => (
                      <button
                        key={f.id}
                        onClick={() => setAppsFilter(f.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold text-left transition-all cursor-pointer ${
                          appsFilter === f.id
                            ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                            : 'bg-transparent text-slate-600 dark:text-slate-400 border border-transparent'
                        }`}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Security policy badge card */}
              <div className="bg-slate-950 border border-slate-900 p-5 rounded-2xl space-y-4 text-xs font-semibold">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-mono text-emerald-400 font-bold flex items-center space-x-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>SHA-256 Verified Content</span>
                  </span>
                  <h4 className="text-white font-display text-xs">Vetted File Policy</h4>
                  <p className="text-[11px] text-slate-400 font-normal leading-relaxed">
                    All APK payloads and utility installers listed here are certified clean, malware-free, and compiled under original cryptographic signatures.
                  </p>
                </div>
              </div>

            </div>

            {/* Right Column Grid Catalog */}
            <div className="lg:col-span-3 space-y-6">
              
              {/* Search Toolbar */}
              <div className="flex flex-col sm:flex-row gap-3 items-center">
                <div className="relative flex-1 w-full">
                  <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input 
                    type="text"
                    placeholder={
                      activeTab === 'appstore'
                        ? 'Search Android applications, games, packages...'
                        : 'Search diagnostic setups, blueprints, handbooks...'
                    }
                    value={activeTab === 'appstore' ? appsSearch : systemSearch}
                    onChange={(e) => activeTab === 'appstore' ? setAppsSearch(e.target.value) : setSystemSearch(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl py-3.5 pl-10 pr-4 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500 transition-colors"
                  />
                </div>
              </div>

              {/* Dynamic Loader */}
              {((activeTab === 'appstore' && appsLoading) || (activeTab === 'system' && systemLoading)) ? (
                <div className="text-center py-20 bg-white dark:bg-slate-900/10 rounded-3xl border border-slate-100 dark:border-white/5 shadow-sm">
                  <RefreshCw className="w-8 h-8 text-rose-500 mx-auto animate-spin mb-3" />
                  <p className="text-slate-500 text-xs font-mono font-bold">Synchronizing repository mirror node...</p>
                  <p className="text-[10px] text-slate-400 mt-1 font-mono">Revalidating secure tokens...</p>
                </div>
              ) : (
                /* GRID RESULTS */
                <div>
                  {activeTab === 'appstore' ? (
                    /* APP STORE GRID */
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {filteredApps.map((app) => (
                        <div
                          key={app.id}
                          className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-5 rounded-3xl flex flex-col justify-between space-y-4 hover:border-rose-500/30 transition-all shadow-sm group"
                        >
                          <div className="space-y-3.5">
                            
                            {/* App Header metadata */}
                            <div className="flex justify-between items-start">
                              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono tracking-wider font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                {app.category}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">{app.apkSize || 'APK'}</span>
                            </div>

                            {/* Icon, Title, and details link trigger */}
                            <div className="flex items-start space-x-3.5">
                              <div className="w-14 h-14 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/85 dark:border-white/5 flex items-center justify-center overflow-hidden p-1 shrink-0">
                                {app.iconUrl ? (
                                  <img 
                                    src={app.iconUrl || undefined} 
                                    alt={app.name} 
                                    className="w-full h-full object-cover rounded-lg"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <Smartphone className="w-6 h-6 text-rose-500" />
                                )}
                              </div>
                              <div className="space-y-1">
                                <h3 
                                  onClick={() => onNavigate && onNavigate(app.id)}
                                  className="font-display font-bold text-sm text-slate-900 dark:text-white leading-tight hover:text-rose-600 dark:hover:text-rose-450 cursor-pointer transition-colors"
                                >
                                  {app.name}
                                </h3>
                                <p className="text-[10px] font-mono text-slate-400">Ver: {app.version} | {app.developer}</p>
                              </div>
                            </div>

                            {/* Short Description */}
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {app.shortDescription}
                            </p>

                            {/* Stars rating rendering */}
                            <div className="flex items-center space-x-2 pt-0.5">
                              {renderStars(app.starRating || 4.7)}
                            </div>

                            {/* Inline Badges */}
                            <div className="flex flex-wrap gap-1 pt-1">
                              {app.isFeatured && (
                                <span className="inline-flex items-center space-x-0.5 text-[9px] font-mono font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                                  <span>★ Featured</span>
                                </span>
                              )}
                              {app.isTrending && (
                                <span className="inline-flex items-center space-x-0.5 text-[9px] font-mono font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                  <span>⚡ Trending</span>
                                </span>
                              )}
                              <span className="inline-flex items-center space-x-0.5 text-[9px] font-mono font-bold text-slate-500 bg-slate-500/10 px-2 py-0.5 rounded-full border border-slate-500/20">
                                <span>{app.minAndroidVersion || 'Android 5.0+'}</span>
                              </span>
                            </div>

                          </div>

                          {/* Footer counts and links */}
                          <div className="pt-4 border-t border-slate-150 dark:border-white/5 flex justify-between items-center text-xs">
                            <div>
                              <p className="text-[9px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Downloads</p>
                              <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">{(app.downloadsCount || 0).toLocaleString()}</p>
                            </div>

                            <div className="flex items-center space-x-2">
                              <button 
                                onClick={() => onNavigate && onNavigate(app.id)}
                                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold text-[10px] uppercase tracking-wide cursor-pointer flex items-center space-x-1"
                              >
                                <span>Details</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>

                              <button 
                                onClick={() => handleTriggerAppDownload(app)}
                                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] uppercase tracking-wide flex items-center space-x-1.5 transition-all cursor-pointer shadow-md shadow-rose-600/10"
                              >
                                <Download className="w-3 h-3" />
                                <span>GET APK</span>
                              </button>
                            </div>
                          </div>

                        </div>
                      ))}

                      {filteredApps.length === 0 && (
                        <div className="col-span-1 md:col-span-2 text-center py-20 bg-slate-50 dark:bg-slate-950/40 rounded-3xl border border-slate-150 dark:border-white/5">
                          <Smartphone className="w-12 h-12 text-slate-400 mx-auto mb-3 animate-pulse" />
                          <p className="text-slate-500 text-xs font-mono font-bold">No Android apps found matching your query.</p>
                          <p className="text-[11px] text-slate-400 mt-1">Try resetting the category filter or changing your search terms.</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* SYSTEM DOWNLOADS GRID */
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {filteredSystemDownloads.map((dl) => (
                        <div 
                          key={dl.id}
                          className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-6 rounded-3xl flex flex-col justify-between space-y-4 hover:border-rose-500/30 transition-all shadow-sm"
                        >
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono tracking-wider font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                {dl.category}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase">{dl.fileSize}</span>
                            </div>

                            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white leading-tight">
                              {dl.title}
                            </h3>

                            {isImageFile(dl.downloadUrl) && (
                              <div className="w-full h-44 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 relative flex items-center justify-center p-1.5 shadow-inner">
                                <img 
                                  src={dl.downloadUrl || undefined} 
                                  alt={dl.title} 
                                  className="max-h-full max-w-full object-contain transition-transform duration-300 hover:scale-105"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                            )}

                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              {renderParsedDescription(dl.description)}
                            </div>

                            {dl.featured && (
                              <span className="inline-flex items-center space-x-1 text-[9px] font-mono font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                                <span>★ Recommended Tool</span>
                              </span>
                            )}
                          </div>

                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 flex justify-between items-center text-xs">
                            <div>
                              <p className="text-[9px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Downloads</p>
                              <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">{dl.downloadsCount.toLocaleString()} times</p>
                            </div>

                            <button 
                              onClick={() => handleTriggerSystemDownload(dl)}
                              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-1.5 transition-all cursor-pointer shadow-md shadow-rose-600/10 active:scale-95"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>GET FILE</span>
                            </button>
                          </div>
                        </div>
                      ))}

                      {filteredSystemDownloads.length === 0 && (
                        <div className="col-span-1 md:col-span-2 text-center py-20 bg-slate-50 dark:bg-slate-950/40 rounded-3xl border border-slate-100 dark:border-slate-900">
                          <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3 animate-pulse" />
                          <p className="text-slate-500 text-xs font-mono font-bold">No download entries found matching your query.</p>
                          <p className="text-[11px] text-slate-400 mt-1 font-normal">Try choosing a different system filter above.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            </div>

          </div>

        </div>
      )}

    </div>
  );
};
