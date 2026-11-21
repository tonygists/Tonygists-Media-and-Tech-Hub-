import React from 'react';
import { Briefcase, Plus, Edit2, Trash2, ExternalLink } from 'lucide-react';
import { PortfolioItem } from '../../../types';

interface PortfolioAdminSectionProps {
  portfolio: PortfolioItem[];
  onOpenCreate: () => void;
  onOpenEdit: (item: PortfolioItem) => void;
  onDelete: (id: string) => void;
}

export const PortfolioAdminSection: React.FC<PortfolioAdminSectionProps> = ({
  portfolio,
  onOpenCreate,
  onOpenEdit,
  onDelete,
}) => {
  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-rose-500" />
            <span>Portfolio Projects ({portfolio.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage showcase works, case studies, technologies, and client deliverables.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Project</span>
        </button>
      </div>

      {portfolio.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No portfolio projects found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {portfolio.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
            >
              <div className="space-y-3">
                {item.image && (
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-full h-36 object-cover rounded-xl border border-slate-850"
                  />
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md">
                    {item.category}
                  </span>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Project"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Delete Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-white font-bold text-sm font-display">{item.title}</h4>
                  <p className="text-slate-400 text-xs mt-1 line-clamp-2">{item.description}</p>
                </div>

                {item.tech && item.tech.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-2">
                    {item.tech.map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[9px] font-mono px-1.5 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {item.link && (
                <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px]">
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>View Project</span>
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
