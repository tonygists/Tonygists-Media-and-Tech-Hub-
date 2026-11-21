import React, { useState } from 'react';
import { Smartphone, Plus, Edit2, Trash2, RefreshCw, ExternalLink, Power, RotateCcw, CheckCircle, SmartphoneNfc } from 'lucide-react';
import { AppStoreItem } from '../../../types';

interface AppStoreMirrorAdminSectionProps {
  adminApps: AppStoreItem[];
  isSyncing: boolean;
  onForceSync: () => void;
  onOpenCreate: () => void;
  onOpenEdit: (app: AppStoreItem) => void;
  onTogglePublish: (app: AppStoreItem) => void;
  onSoftDelete: (id: string) => void;
  onRestore: (id: string) => void;
}

export const AppStoreMirrorAdminSection: React.FC<AppStoreMirrorAdminSectionProps> = ({
  adminApps,
  isSyncing,
  onForceSync,
  onOpenCreate,
  onOpenEdit,
  onTogglePublish,
  onSoftDelete,
  onRestore,
}) => {
  const [filterState, setFilterState] = useState<'all' | 'published' | 'draft' | 'archived'>('all');

  const filteredApps = adminApps.filter(app => {
    if (filterState === 'published') return app.published && !app.isDeleted;
    if (filterState === 'draft') return !app.published && !app.isDeleted;
    if (filterState === 'archived') return app.isDeleted;
    return true;
  });

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-rose-500" />
            <span>App Store Mirror Sync ({adminApps.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Synchronize mobile and desktop application releases, APK mirrors, package IDs, and app catalog entries.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onForceSync}
            disabled={isSyncing}
            className="bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-50 text-slate-300 px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
            title="Force Synchronize with Central Server"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-rose-500 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Force Cloud Sync'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Mobile App</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(['all', 'published', 'draft', 'archived'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setFilterState(mode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
              filterState === mode
                ? 'bg-rose-600 text-white shadow shadow-rose-900/30'
                : 'bg-slate-950 text-slate-400 border border-slate-850 hover:text-white'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {filteredApps.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No applications match this filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredApps.map((app) => (
            <div
              key={app.id}
              className={`p-4 bg-slate-950 border rounded-2xl flex flex-col justify-between space-y-4 transition-all ${
                app.isDeleted
                  ? 'border-red-900/40 opacity-70'
                  : 'border-slate-850 hover:border-slate-800'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    {app.iconUrl ? (
                      <img
                        src={app.iconUrl}
                        alt={app.title}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-800"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
                        <Smartphone className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <h4 className="text-white font-bold text-sm font-display">{app.title}</h4>
                      <p className="text-[10px] text-slate-400 font-mono">{app.packageName || 'com.tonygists.app'}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(app)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Application"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {app.isDeleted ? (
                      <button
                        type="button"
                        onClick={() => onRestore(app.id)}
                        className="p-1.5 text-emerald-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        title="Restore Application"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSoftDelete(app.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        title="Archive Application"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {app.shortDescription && (
                  <p className="text-slate-400 text-xs line-clamp-2">{app.shortDescription}</p>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-900">
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded">
                    v{app.version || '1.0.0'}
                  </span>
                  {app.platform && (
                    <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded">
                      {app.platform}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onTogglePublish(app)}
                    className={`ml-auto px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                      app.published
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    }`}
                  >
                    {app.published ? 'Published' : 'Draft'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
