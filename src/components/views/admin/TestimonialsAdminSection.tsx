import React from 'react';
import { Users, Plus, Edit2, Trash2, Star, CheckCircle } from 'lucide-react';
import { Testimonial } from '../../../types';

interface TestimonialsAdminSectionProps {
  testimonials: Testimonial[];
  onOpenCreate: () => void;
  onOpenEdit: (t: Testimonial) => void;
  onDelete: (id: string) => void;
}

export const TestimonialsAdminSection: React.FC<TestimonialsAdminSectionProps> = ({
  testimonials,
  onOpenCreate,
  onOpenEdit,
  onDelete,
}) => {
  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Users className="w-5 h-5 text-rose-500" />
            <span>Client Testimonials & Reviews ({testimonials.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage public testimonials, client ratings, and social proof shown across the application.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Testimonial</span>
        </button>
      </div>

      {testimonials.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No client testimonials recorded.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {testimonials.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1 text-amber-400">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx < (item.rating || 5)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Testimonial"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Delete Testimonial"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-slate-300 text-xs italic line-clamp-3">"{item.quote}"</p>

                <div className="flex items-center space-x-2.5 pt-2 border-t border-slate-900">
                  {item.avatarUrl ? (
                    <img
                      src={item.avatarUrl}
                      alt={item.authorName}
                      className="w-8 h-8 rounded-full object-cover border border-slate-800"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 font-bold text-xs flex items-center justify-center">
                      {item.authorName?.charAt(0) || 'C'}
                    </div>
                  )}
                  <div>
                    <h4 className="text-white text-xs font-bold">{item.authorName}</h4>
                    <p className="text-[10px] text-slate-400">
                      {item.role} {item.company ? `• ${item.company}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {item.featured && (
                <div className="pt-2 border-t border-slate-900 flex items-center text-[10px] text-emerald-400 gap-1 font-semibold">
                  <CheckCircle className="w-3 h-3" />
                  <span>Featured on Home</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
