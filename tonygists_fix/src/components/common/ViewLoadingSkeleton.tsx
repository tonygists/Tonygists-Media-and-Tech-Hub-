import React from 'react';

interface ViewLoadingSkeletonProps {
  title?: string;
  isDarkMode?: boolean;
}

export const ViewLoadingSkeleton: React.FC<ViewLoadingSkeletonProps> = ({ 
  title = 'Loading content...', 
  isDarkMode = false 
}) => {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 animate-pulse">
      {/* Skeleton Header */}
      <div className="space-y-3">
        <div className={`h-8 w-48 rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
        <div className={`h-4 w-72 rounded-lg ${isDarkMode ? 'bg-slate-800/60' : 'bg-slate-200/60'}`} />
      </div>

      {/* Skeleton Content Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div 
            key={i} 
            className={`rounded-2xl p-5 space-y-4 border ${
              isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className={`aspect-video w-full rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
            <div className="space-y-2">
              <div className={`h-5 w-3/4 rounded-lg ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
              <div className={`h-3.5 w-full rounded ${isDarkMode ? 'bg-slate-800/60' : 'bg-slate-200/60'}`} />
              <div className={`h-3.5 w-2/3 rounded ${isDarkMode ? 'bg-slate-800/60' : 'bg-slate-200/60'}`} />
            </div>
            <div className="flex justify-between items-center pt-2">
              <div className={`h-3 w-20 rounded ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
              <div className={`h-7 w-24 rounded-lg ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
            </div>
          </div>
        ))}
      </div>
      <div className="text-center pt-4">
        <span className="text-xs font-mono text-slate-400 dark:text-slate-500">{title}</span>
      </div>
    </div>
  );
};
