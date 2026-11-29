import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  totalMatches: number;
  totalServices: number;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  totalMatches,
  totalServices,
}) => {
  return (
    <div className="relative w-full lg:max-w-md">
      <label htmlFor="ecosystem-search-input" className="sr-only">
        Search TonyGists products and services
      </label>
      <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        id="ecosystem-search-input"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search products, platforms, and services..."
        className="w-full rounded-xl bg-white dark:bg-[#10152B] border border-slate-200 dark:border-slate-700/80 pl-11 pr-24 py-3 text-sm text-[#10152B] dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#315BFF]/30 focus:border-[#315BFF] transition-all"
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
        {value.trim() ? (
          <>
            <span className="text-[11px] font-mono text-slate-400">
              {totalMatches}/{totalServices}
            </span>
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear service search"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
};
