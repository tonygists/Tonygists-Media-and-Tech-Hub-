import React, { useState } from 'react';
import { Rss, Copy, Check, ExternalLink, ShieldCheck, Wifi, BookOpen, Clock } from 'lucide-react';

interface RssFeedViewProps {
  isDarkMode: boolean;
}

export const RssFeedView: React.FC<RssFeedViewProps> = ({ isDarkMode }) => {
  const [copiedFeed1, setCopiedFeed1] = useState(false);
  const [copiedFeed2, setCopiedFeed2] = useState(false);

  const rssUrl1 = "https://www.tonygists.name.ng/feed.xml";
  const rssUrl2 = `${window.location.origin}/feed.xml`;

  const handleCopy = (text: string, setCopiedState: React.Dispatch<React.SetStateAction<boolean>>) => {
    navigator.clipboard.writeText(text);
    setCopiedState(true);
    setTimeout(() => {
      setCopiedState(false);
    }, 2500);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12 animate-fadeIn selection:bg-rose-500/20">
      {/* Hero Header */}
      <div className="text-center space-y-4">
        <div className="inline-flex items-center space-x-2 px-3 py-1 bg-[#315BFF]/10 text-[#315BFF] dark:text-blue-400 border border-[#315BFF]/20 rounded-full text-xs font-mono font-bold tracking-wider uppercase">
          <Rss className="w-3.5 h-3.5" />
          <span>Verified RSS Syndication</span>
        </div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900 dark:text-white tracking-tight">
          TonyGists RSS News Gateway
        </h1>
        <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Access automated headlines, WAEC programming structures, top-up guide updates, and CBT portal news through standard XML feeds.
        </p>
      </div>

      {/* Main Syndication Showcase */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Primary Cloud Feed */}
        <div className={`p-6 rounded-3xl border flex flex-col justify-between space-y-6 ${
          isDarkMode 
            ? 'bg-slate-950/40 border-slate-900 shadow-xl' 
            : 'bg-white border-slate-200/90 shadow'
        }`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-teal-500 bg-teal-500/10 border border-teal-500/20 px-2.5 py-1 rounded-full">
                Primary Domain Feed
              </span>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs font-mono">
                <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                <span>Active</span>
              </div>
            </div>

            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight">
              Official Hub Syndication Feed
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Consolidated, stable XML stream mapping articles directly from the core TonyGists database cluster. Use this feed inside Feedly, NetNewsWire, or private enterprise bots.
            </p>

            <div className="p-3 bg-slate-900 dark:bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between gap-3 overflow-hidden">
              <span className="text-xs font-mono text-slate-300 truncate select-all">{rssUrl1}</span>
              <button 
                onClick={() => handleCopy(rssUrl1, setCopiedFeed1)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer"
                title="Copy RSS URL"
              >
                {copiedFeed1 ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-900/10 dark:border-slate-900/60 flex items-center justify-between gap-4">
            <span className="text-[10px] text-slate-400 font-mono">XML Version 2.0</span>
            <a 
              href={rssUrl1} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs font-bold text-[#315BFF] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer font-mono"
            >
              <span>View Source</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Local Sync Gateway */}
        <div className={`p-6 rounded-3xl border flex flex-col justify-between space-y-6 ${
          isDarkMode 
            ? 'bg-slate-950/40 border-slate-900 shadow-xl' 
            : 'bg-white border-slate-200/90 shadow'
        }`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-[#6C35D9] dark:text-purple-400 bg-[#6C35D9]/10 border border-[#6C35D9]/20 px-2.5 py-1 rounded-full">
                Applet Local Feed
              </span>
              <div className="flex items-center space-x-1.5 text-slate-400 text-xs font-mono">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                <span>Encrypted</span>
              </div>
            </div>

            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight">
              Merged Local Host Feed
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Provides near real-time updates for custom drafted administrative blogs, client feedback announcements, and latest product releases. Runs seamlessly on the proxy server.
            </p>

            <div className="p-3 bg-slate-900 dark:bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between gap-3 overflow-hidden">
              <span className="text-xs font-mono text-slate-300 truncate select-all">{rssUrl2}</span>
              <button 
                onClick={() => handleCopy(rssUrl2, setCopiedFeed2)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer"
                title="Copy RSS URL"
              >
                {copiedFeed2 ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-900/10 dark:border-slate-900/60 flex items-center justify-between gap-4">
            <span className="text-[10px] text-slate-400 font-mono">JSON/XML Restructured</span>
            <a 
              href={rssUrl2} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs font-bold text-[#315BFF] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer font-mono"
            >
              <span>Verify Feed XML</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Educational Guide Card */}
      <div className={`p-8 rounded-3xl border relative overflow-hidden ${
        isDarkMode ? 'bg-slate-950/20 border-slate-900' : 'bg-slate-100/50 border-slate-200'
      }`}>
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#315BFF]/5 rounded-full blur-2xl pointer-events-none"></div>
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <div className="p-3 bg-[#315BFF]/10 text-[#315BFF] dark:text-blue-400 rounded-2xl flex-shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="space-y-3">
            <h4 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Why use TonyGists Syndicated RSS Feeds?
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
              <div className="space-y-1">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">Instant CBT Updates</span>
                <p>Ensure that school management systems, CBT program nodes, and candidate notification lists remain instantly updated on changes.</p>
              </div>
              <div className="space-y-1">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">Bandwidth Efficient</span>
                <p>Instead of manually loading heavy pictures, pull text-only and encoded blog feeds automatically in a micro-second.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
