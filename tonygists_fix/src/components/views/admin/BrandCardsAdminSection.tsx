import React, { useState } from 'react';
import { Phone, Plus, Edit2, Trash2, RefreshCw, ExternalLink, Globe, Mail, ShieldCheck } from 'lucide-react';
import { ContactHub } from '../../../types';
import { BrandCardSocialLinksEditor } from '../../admin/BrandCardSocialLinksEditor';

interface BrandCardsAdminSectionProps {
  contactHubs: ContactHub[];
  onOpenCreate: () => void;
  onOpenEdit: (hub: ContactHub) => void;
  onDelete: (id: string) => void;
  onSeedDefaults: () => void;
}

export const BrandCardsAdminSection: React.FC<BrandCardsAdminSectionProps> = ({
  contactHubs,
  onOpenCreate,
  onOpenEdit,
  onDelete,
  onSeedDefaults,
}) => {
  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
            <Phone className="w-5 h-5 text-rose-500" />
            <span>TonyGists Brand Cards ({contactHubs.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage corporate identity profiles, contact channels, and customized social portals.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onSeedDefaults}
            className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
            title="Reset to 6 official TonyGists Brand Cards"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-500" />
            <span>Reset 6 Official Cards</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg shadow-rose-950/40 transition-all active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Brand Card</span>
          </button>
        </div>
      </div>

      {contactHubs.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/50 border border-slate-850 rounded-2xl">
          <p className="text-slate-400 text-xs">No brand cards found.</p>
          <button
            type="button"
            onClick={onSeedDefaults}
            className="mt-3 text-xs text-rose-500 hover:underline cursor-pointer"
          >
            Click to load 6 official brand cards
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {contactHubs.map((hub) => (
            <div
              key={hub.id}
              className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-600 to-amber-500 text-white font-bold font-mono text-xs flex items-center justify-center">
                    {hub.initials || 'TG'}
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => onOpenEdit(hub)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Edit Brand Card"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(hub.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Delete Brand Card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-white font-bold text-sm font-display">{hub.title}</h4>
                  {hub.subtitle && <p className="text-[11px] text-rose-400 font-medium">{hub.subtitle}</p>}
                </div>

                {hub.description && (
                  <p className="text-slate-400 text-xs line-clamp-2">{hub.description}</p>
                )}

                <div className="pt-2 border-t border-slate-900 space-y-1 text-[11px] text-slate-400">
                  {hub.email && (
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3 h-3 text-slate-500" />
                      <span className="truncate">{hub.email}</span>
                    </div>
                  )}
                  {hub.phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-slate-500" />
                      <span>{hub.phone}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] text-slate-500">
                <span>Custom Socials: {hub.customSocialLinks?.length || 0}</span>
                <span className="font-mono text-slate-400">ID: {hub.id.substring(0, 8)}...</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
