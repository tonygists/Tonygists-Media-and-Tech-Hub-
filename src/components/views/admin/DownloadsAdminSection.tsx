import React from 'react';
import { Download, Plus, Edit2, Trash2, ExternalLink, HardDrive, Tag } from 'lucide-react';
import { DownloadItem } from '../../../types';

interface DownloadsAdminSectionProps {
  downloads: DownloadItem[];
  onOpenCreate: () => void;
  onOpenEdit: (dl: DownloadItem) => void;
  onDelete: (id: string) => void;
}

export const DownloadsAdminSection: React.FC<DownloadsAdminSectionProps> = ({
  downloads,
  onOpenCreate,
  onOpenEdit,
  onDelete,
}) => {
  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Download className="w-5 h-5 text-rose-500" />
            <span>Downloads Repository ({downloads.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage software installers, SDKs, whitepapers, APKs, and resource assets available for download.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Download Item</span>
        </button>
      </div>

      {downloads.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No download resources added yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {downloads.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
            >
              <div className="space-y-3">
                {item.bannerImage && (
                  <img
                    src={item.bannerImage}
                    alt={item.title}
                    className="w-full h-32 object-cover rounded-xl border border-slate-850"
                  />
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md">
                    {item.category || 'Software'}
                  </span>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Download Item"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Delete Download Item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-white font-bold text-sm font-display">{item.title}</h4>
                  {item.version && (
                    <span className="text-[10px] text-rose-400 font-mono">v{item.version}</span>
                  )}
                  {item.description && (
                    <p className="text-slate-400 text-xs mt-1 line-clamp-2">{item.description}</p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px] text-slate-400">
                  {item.fileSize && (
                    <div className="flex items-center gap-1">
                      <HardDrive className="w-3 h-3 text-slate-500" />
                      <span>{item.fileSize}</span>
                    </div>
                  )}
                  <span className="font-mono text-[10px] text-slate-500">
                    {item.downloadCount || 0} Downloads
                  </span>
                </div>
              </div>

              {item.downloadUrl && (
                <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px]">
                  <a
                    href={item.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>Download Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span className="text-[10px] text-slate-500 font-mono">ID: {item.id}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
