import React, { useState, useEffect } from 'react';
import { SitePage } from '../../types';
import { 
  Globe, 
  ExternalLink, 
  Copy, 
  Check, 
  PlayCircle, 
  RefreshCw, 
  AlertTriangle,
  ArrowRight,
  Sparkles
} from 'lucide-react';

interface DynamicPageViewProps {
  page: SitePage;
  isDarkMode: boolean;
  isAdmin: boolean;
}

export const DynamicPageView: React.FC<DynamicPageViewProps> = ({ page, isDarkMode, isAdmin }) => {
  const [iframeLoading, setIframeLoading] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [viewMode, setViewMode] = useState<'overview' | 'interactive'>('overview');

  const pageTitle = page.title || page.pageName;
  const pageDescription = page.description || '';
  const externalUrl = page.externalUrl || '';
  const buttonText = page.buttonText || 'Open Website';
  const openInNewTab = page.openInNewTab !== false;
  const bannerImage = page.featuredImage || page.bannerImageUrl;

  const handleRefreshIframe = () => {
    setIframeLoading(true);
    const iframe = document.getElementById('dynamic-page-iframe') as HTMLIFrameElement;
    if (iframe && externalUrl) {
      iframe.src = externalUrl;
    }
  };

  const handleLaunchExternal = () => {
    if (!externalUrl) return;
    if (openInNewTab) {
      window.open(externalUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = externalUrl;
    }
  };

  const handleCopyUrl = () => {
    const cleanSlug = page.slug.replace(/^\/+|\/+$/g, '');
    const fullUrl = `${window.location.origin}/${cleanSlug}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="animate-fadeIn pb-16">
      {/* Hero Banner Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className={`relative rounded-3xl overflow-hidden border shadow-xl p-6 sm:p-10 md:p-12 transition-all ${
          isDarkMode 
            ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border-slate-800 shadow-slate-950/60' 
            : 'bg-gradient-to-br from-blue-50/70 via-white to-slate-50 border-slate-200 shadow-slate-900/5'
        }`}>
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center text-left">
            {/* Left Column */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-600 dark:text-blue-300 font-mono text-[11px] font-bold uppercase tracking-widest">
                  <Globe className="w-3.5 h-3.5 text-blue-500" />
                  <span>{page.pageType === 'external' ? 'External Platform Portal' : 'Featured Page'}</span>
                </div>

                <button
                  onClick={handleCopyUrl}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-slate-500/10 hover:bg-slate-500/20 text-slate-500 dark:text-slate-400 border border-slate-500/20 text-[11px] font-mono cursor-pointer transition-colors"
                  title="Copy Page URL"
                >
                  {copiedUrl ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUrl ? 'Copied' : 'Share Link'}</span>
                </button>
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                  {pageTitle}
                </h1>
                {page.subtitle && (
                  <p className="text-sm sm:text-base font-semibold text-blue-600 dark:text-blue-300 font-mono">
                    {page.subtitle}
                  </p>
                )}
              </div>

              {pageDescription && (
                <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed font-normal">
                  {pageDescription}
                </p>
              )}

              {/* Action Buttons */}
              <div className="pt-3 flex flex-wrap items-center gap-3">
                {externalUrl && (
                  <button
                    onClick={handleLaunchExternal}
                    className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-900/30 hover:shadow-blue-900/50 transition-all duration-200 flex items-center space-x-2 cursor-pointer active:scale-97 font-mono uppercase tracking-wider"
                  >
                    <Globe className="w-4 h-4" />
                    <span>{buttonText}</span>
                    <ExternalLink className="w-4 h-4 ml-0.5" />
                  </button>
                )}

                {externalUrl && page.enableIframe && (
                  <button
                    onClick={() => setViewMode(viewMode === 'interactive' ? 'overview' : 'interactive')}
                    className={`px-4 py-3.5 rounded-xl font-bold text-xs sm:text-sm border transition-all duration-200 flex items-center space-x-1.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider ${
                      viewMode === 'interactive'
                        ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                        : (isDarkMode ? 'border-slate-800 text-slate-400 hover:text-white bg-slate-900/60' : 'border-slate-300 text-slate-600 bg-slate-100 hover:bg-slate-200')
                    }`}
                  >
                    <PlayCircle className="w-4 h-4" />
                    <span>{viewMode === 'interactive' ? 'Close Preview' : 'Interactive Embedded Preview'}</span>
                  </button>
                )}
              </div>

              {externalUrl && (
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center space-x-2">
                  <span>Destination:</span>
                  <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline font-bold truncate">
                    {externalUrl}
                  </a>
                </div>
              )}
            </div>

            {/* Right Column: Featured Banner */}
            <div className="lg:col-span-5 space-y-4">
              <div className={`p-4 rounded-2xl border text-left overflow-hidden transition-all duration-300 ${
                isDarkMode 
                  ? 'bg-slate-950/80 border-slate-800 shadow-xl' 
                  : 'bg-white border-slate-200/80 shadow-md'
              }`}>
                {bannerImage ? (
                  <div className="relative h-56 w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                    <img 
                      src={bannerImage || undefined} 
                      alt={pageTitle}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-3">
                      <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-blue-600 text-white shadow">
                        Official Page
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="h-56 w-full rounded-xl bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950 flex flex-col items-center justify-center p-4 text-center border border-blue-500/20">
                    <Globe className="w-12 h-12 text-blue-400 mb-2" />
                    <p className="font-display font-bold text-white text-base">{pageTitle}</p>
                    {externalUrl && (
                      <p className="text-[11px] text-blue-300 font-mono mt-1 max-w-[250px] truncate">{externalUrl}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Embedded Iframe Preview Viewer (If enabled and active) */}
      {viewMode === 'interactive' && externalUrl && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
          <div className={`p-4 rounded-3xl border shadow-2xl space-y-4 ${
            isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
          }`}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-800/40 pb-3 px-2">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
                <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">
                  Embedded Live Preview
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleRefreshIframe}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-mono font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${iframeLoading ? 'animate-spin' : ''}`} />
                  <span>Reload</span>
                </button>
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-mono font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <span>Open Fullscreen</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="relative w-full rounded-2xl overflow-hidden border border-slate-800" style={{ minHeight: '75vh' }}>
              {iframeLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/70 backdrop-blur-sm space-y-3">
                  <div className="w-10 h-10 rounded-full border-4 border-blue-500/30 border-t-blue-500 animate-spin"></div>
                  <p className="text-xs font-mono font-bold text-slate-300">
                    Connecting to {externalUrl}...
                  </p>
                </div>
              )}
              <iframe
                id="dynamic-page-iframe"
                src={externalUrl || undefined}
                title={pageTitle}
                className="w-full border-0 rounded-2xl"
                style={{ 
                  height: '75vh', 
                  width: '100%', 
                  opacity: iframeLoading ? 0.3 : 1 
                }}
                onLoad={() => setIframeLoading(false)}
                allow="fullscreen; clipboard-read; clipboard-write; microphone; camera; geolocation"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
