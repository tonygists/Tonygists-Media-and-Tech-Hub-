import React from 'react';
import { User, Calendar, RefreshCw, ExternalLink, ArrowRight, ShieldCheck, Award } from 'lucide-react';
import { TONY_ODIJIE_AUTHOR } from '../data/authorData';

interface AuthorBoxProps {
  publishedDate?: string;
  updatedDate?: string;
  onNavigate?: (tab: string, itemId?: string) => void;
  isDarkMode?: boolean;
  variant?: 'full' | 'compact' | 'header';
}

export const AuthorBox: React.FC<AuthorBoxProps> = ({
  publishedDate,
  updatedDate,
  onNavigate,
  isDarkMode = true,
  variant = 'full'
}) => {
  const author = TONY_ODIJIE_AUTHOR;

  const handleAuthorClick = (e: React.MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    if (onNavigate) {
      onNavigate('author', 'tony-odijie');
    }
  };

  // Header attribution strip (displayed right under the article title)
  if (variant === 'header') {
    return (
      <div className="flex flex-wrap items-center gap-y-2 gap-x-4 py-3 px-4 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/80 text-xs">
        <div className="flex items-center space-x-2.5">
          <div 
            className="w-8 h-8 rounded-lg bg-gradient-to-tr from-rose-600 to-blue-600 text-white font-bold flex items-center justify-center font-display text-xs shadow-sm flex-shrink-0"
            aria-label="Tony Odijie Author Avatar"
          >
            {author.avatarPlaceholderText}
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Written by</span>
              <a
                href={`/author/${author.slug}`}
                onClick={handleAuthorClick}
                className="font-bold text-slate-900 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 underline decoration-rose-500/40 hover:decoration-rose-500 transition-colors"
              >
                {author.name}
              </a>
              <ShieldCheck className="w-3.5 h-3.5 text-rose-500" title="Verified Author" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight line-clamp-1">
              {author.shortDescription}
            </p>
          </div>
        </div>

        {(publishedDate || updatedDate) && (
          <div className="ml-auto flex items-center space-x-3 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
            {publishedDate && (
              <span className="flex items-center space-x-1" title={`Published on ${publishedDate}`}>
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Published: {publishedDate}</span>
              </span>
            )}
            {updatedDate && updatedDate !== publishedDate && (
              <span className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400" title={`Updated on ${updatedDate}`}>
                <RefreshCw className="w-3 h-3 text-emerald-500" />
                <span>Updated: {updatedDate}</span>
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Compact sidebar widget
  if (variant === 'compact') {
    return (
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-3 text-left">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-mono uppercase font-bold text-rose-600 dark:text-rose-400 tracking-wider">
            Author Profile
          </span>
          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold flex items-center space-x-1">
            <ShieldCheck className="w-3 h-3" />
            <span>Verified Author</span>
          </span>
        </div>

        <div className="flex items-center space-x-3">
          <div 
            className="w-11 h-11 rounded-xl bg-gradient-to-tr from-rose-600 via-rose-500 to-blue-600 text-white font-bold flex items-center justify-center font-display text-sm shadow-md flex-shrink-0"
            aria-label="Tony Odijie Author Avatar"
          >
            {author.avatarPlaceholderText}
          </div>
          <div className="min-w-0">
            <a
              href={`/author/${author.slug}`}
              onClick={handleAuthorClick}
              className="font-display font-bold text-sm text-slate-900 dark:text-white hover:text-rose-500 transition-colors block truncate"
            >
              {author.name}
            </a>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {author.jobTitle}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
          {author.shortDescription}
        </p>

        <a
          href={`/author/${author.slug}`}
          onClick={handleAuthorClick}
          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-sm active:scale-95"
        >
          <span>View Author Profile & Articles</span>
          <ArrowRight className="w-3.5 h-3.5 text-rose-400" />
        </a>
      </div>
    );
  }

  // Full biography card at article footer
  return (
    <div 
      className="p-6 md:p-7 rounded-2xl bg-gradient-to-br from-rose-50/80 via-slate-50 to-blue-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950 border border-rose-200 dark:border-rose-500/20 shadow-sm space-y-4 text-left"
      itemScope
      itemType="https://schema.org/Person"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-rose-100 dark:border-slate-800/80">
        <div className="flex items-start space-x-4">
          <div 
            className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-600 via-rose-500 to-blue-600 text-white font-bold flex items-center justify-center font-display text-xl shadow-lg flex-shrink-0"
            aria-label="Tony Odijie Author Avatar"
          >
            {author.avatarPlaceholderText}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase font-bold text-rose-600 dark:text-rose-400 tracking-wider">
                About the Author
              </span>
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" />
                <span>Verified Publisher & Author</span>
              </span>
            </div>
            <h3 
              itemProp="name" 
              className="font-display font-bold text-lg md:text-xl text-slate-900 dark:text-white mt-0.5"
            >
              <a 
                href={`/author/${author.slug}`}
                onClick={handleAuthorClick}
                className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                itemProp="url"
              >
                {author.name}
              </a>
            </h3>
            <p 
              itemProp="jobTitle" 
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {author.jobTitle}
            </p>
          </div>
        </div>

        <a
          href={`/author/${author.slug}`}
          onClick={handleAuthorClick}
          className="self-start px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-1.5 transition-all shadow-md hover:shadow-rose-600/20 active:scale-95 whitespace-nowrap"
        >
          <span>Author Profile & All Articles</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="space-y-2.5 text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed" itemProp="description">
        <p>
          {author.fullBiography[0]}
        </p>
        <p>
          Tony Odijie studied Industrial Chemistry at the University of Benin (UNIBEN), developing extensive multidisciplinary software development expertise across web technologies, Android mobile applications, network engineering, cybersecurity, systems administration, and cloud infrastructure.
        </p>
      </div>

      {(publishedDate || updatedDate) && (
        <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {publishedDate && (
              <span className="flex items-center space-x-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Published: {publishedDate}</span>
              </span>
            )}
            {updatedDate && updatedDate !== publishedDate && (
              <span className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <RefreshCw className="w-3 h-3 text-emerald-500" />
                <span>Last Updated: {updatedDate}</span>
              </span>
            )}
          </div>

          <a 
            href={`/author/${author.slug}`}
            onClick={handleAuthorClick}
            className="text-rose-600 dark:text-rose-400 hover:underline font-semibold flex items-center space-x-1"
          >
            <span>View all articles by Tony Odijie</span>
            <ArrowRight className="w-3 h-3 ml-0.5" />
          </a>
        </div>
      )}
    </div>
  );
};
