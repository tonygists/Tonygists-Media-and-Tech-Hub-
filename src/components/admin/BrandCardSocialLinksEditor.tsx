import React, { useState } from 'react';
import {
  Share2, Plus, Trash2, Edit, ExternalLink, Check, AlertCircle, X
} from 'lucide-react';
import { ContactHub } from '../../types';
import { validateAndNormalizeSocialUrl, normalizeSocialUrlForComparison } from '../../lib/socialUtils';
import { CenteredViewportModal } from '../common/CenteredViewportModal';

interface BrandCardSocialLinksEditorProps {
  editingHub: Partial<ContactHub>;
  setEditingHub: React.Dispatch<React.SetStateAction<Partial<ContactHub>>>;
}

export interface BrandSocialLinkItem {
  id: string;
  platform: string;
  url: string;
  icon?: string;
  active?: boolean;
  isPresetKey?: string;
}

const PLATFORM_OPTIONS = [
  { name: 'Facebook', defaultIcon: '📘', presetKey: 'facebookUrl', placeholder: 'https://facebook.com/yourprofile' },
  { name: 'Instagram', defaultIcon: '📸', presetKey: 'instagramUrl', placeholder: 'https://instagram.com/yourprofile' },
  { name: 'X / Twitter', defaultIcon: '🐦', presetKey: 'twitterUrl', placeholder: 'https://x.com/yourprofile' },
  { name: 'LinkedIn', defaultIcon: '💼', presetKey: 'linkedinUrl', placeholder: 'https://linkedin.com/company/yourcompany' },
  { name: 'YouTube', defaultIcon: '▶️', presetKey: 'youtubeUrl', placeholder: 'https://youtube.com/@yourchannel' },
  { name: 'TikTok', defaultIcon: '🎵', presetKey: 'tiktokUrl', placeholder: 'https://tiktok.com/@yourhandle' },
  { name: 'WhatsApp', defaultIcon: '💬', presetKey: 'whatsappUrl', placeholder: 'https://wa.me/2347058016223' },
  { name: 'Telegram', defaultIcon: '✈️', presetKey: 'telegramUrl', placeholder: 'https://t.me/yourchannel' },
  { name: 'Threads', defaultIcon: '🧵', presetKey: 'threadsUrl', placeholder: 'https://threads.net/@yourhandle' },
  { name: 'GitHub', defaultIcon: '🐙', presetKey: 'githubUrl', placeholder: 'https://github.com/yourorg' },
  { name: 'Discord', defaultIcon: '🎮', presetKey: 'discordUrl', placeholder: 'https://discord.gg/yourserver' },
  { name: 'Website', defaultIcon: '🌐', presetKey: 'websiteUrl', placeholder: 'https://www.tonygists.name.ng' },
  { name: 'Snapchat', defaultIcon: '👻', presetKey: '', placeholder: 'https://snapchat.com/add/yourusername' },
  { name: 'Pinterest', defaultIcon: '📌', presetKey: '', placeholder: 'https://pinterest.com/yourusername' },
  { name: 'Other', defaultIcon: '🔗', presetKey: '', placeholder: 'https://yourcustomlink.com' },
];

export const BrandCardSocialLinksEditor: React.FC<BrandCardSocialLinksEditorProps> = ({
  editingHub,
  setEditingHub
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('Facebook');
  const [customPlatformName, setCustomPlatformName] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [linkIcon, setLinkIcon] = useState<string>('📘');
  const [linkActive, setLinkActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<BrandSocialLinkItem | null>(null);

  const getLinksList = (): BrandSocialLinkItem[] => {
    const list: BrandSocialLinkItem[] = [];

    PLATFORM_OPTIONS.forEach(opt => {
      if (opt.presetKey && (editingHub as any)[opt.presetKey]) {
        list.push({
          id: `preset_${opt.presetKey}`,
          platform: opt.name,
          url: (editingHub as any)[opt.presetKey],
          icon: opt.defaultIcon,
          active: true,
          isPresetKey: opt.presetKey
        });
      }
    });

    const customLinks = editingHub.customSocialLinks || [];
    customLinks.forEach(c => {
      list.push({
        id: c.id,
        platform: c.label || c.platform,
        url: c.url,
        icon: (c as any).icon || '🔗',
        active: c.active !== false
      });
    });

    return list;
  };

  const links = getLinksList();

  const handleOpenAdd = () => {
    setEditingId(null);
    setSelectedPlatform('Facebook');
    setCustomPlatformName('');
    setLinkUrl('');
    setLinkIcon('📘');
    setLinkActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: BrandSocialLinkItem) => {
    setEditingId(item.id);
    const matched = PLATFORM_OPTIONS.find(o => o.name.toLowerCase() === item.platform.toLowerCase());
    if (matched) {
      setSelectedPlatform(matched.name);
      setCustomPlatformName('');
    } else {
      setSelectedPlatform('Other');
      setCustomPlatformName(item.platform);
    }
    setLinkUrl(item.url);
    setLinkIcon(item.icon || matched?.defaultIcon || '🔗');
    setLinkActive(item.active !== false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handlePlatformChange = (pName: string) => {
    setSelectedPlatform(pName);
    setFormError(null);
    const matched = PLATFORM_OPTIONS.find(o => o.name === pName);
    if (matched) {
      setLinkIcon(matched.defaultIcon);
    } else {
      setLinkIcon('🔗');
    }
  };

  const handleSave = (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && 'stopPropagation' in e && typeof e.stopPropagation === 'function') e.stopPropagation();

    setFormError(null);
    const urlCheck = validateAndNormalizeSocialUrl(linkUrl);
    if (!urlCheck.valid) {
      setFormError(urlCheck.error || 'Please enter a valid social link URL.');
      return;
    }

    if (selectedPlatform === 'Other' && !customPlatformName.trim()) {
      setFormError('Please enter a custom platform name.');
      return;
    }

    const platformName = selectedPlatform === 'Other'
      ? customPlatformName.trim()
      : selectedPlatform;

    const normalizedCmp = normalizeSocialUrlForComparison(urlCheck.normalizedUrl);
    const dup = links.find(
      (l) => l.id !== editingId && normalizeSocialUrlForComparison(l.url) === normalizedCmp
    );
    if (dup) {
      setFormError(`This URL already exists under "${dup.platform}".`);
      return;
    }

    const matchedOpt = PLATFORM_OPTIONS.find(o => o.name === selectedPlatform);
    const finalIcon = linkIcon.trim() || matchedOpt?.defaultIcon || '🔗';

    if (editingId && editingId.startsWith('preset_')) {
      const oldKey = editingId.replace('preset_', '');
      if (matchedOpt && matchedOpt.presetKey === oldKey && linkActive) {
        setEditingHub(prev => ({
          ...prev,
          [oldKey]: urlCheck.normalizedUrl
        }));
      } else {
        setEditingHub(prev => ({
          ...prev,
          [oldKey]: '',
          ...(matchedOpt?.presetKey && linkActive && !(prev as any)[matchedOpt.presetKey]
            ? { [matchedOpt.presetKey]: urlCheck.normalizedUrl }
            : {
                customSocialLinks: [
                  ...(prev.customSocialLinks || []),
                  {
                    id: 'brand_custom_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
                    platform: platformName,
                    label: platformName,
                    url: urlCheck.normalizedUrl,
                    icon: finalIcon,
                    active: linkActive
                  }
                ]
              })
        }));
      }
    } else if (editingId) {
      setEditingHub(prev => ({
        ...prev,
        customSocialLinks: (prev.customSocialLinks || []).map(l => {
          if (l.id === editingId) {
            return {
              ...l,
              platform: platformName,
              label: platformName,
              url: urlCheck.normalizedUrl,
              icon: finalIcon,
              active: linkActive
            };
          }
          return l;
        })
      }));
    } else {
      if (matchedOpt && matchedOpt.presetKey && linkActive && !(editingHub as any)[matchedOpt.presetKey]) {
        setEditingHub(prev => ({
          ...prev,
          [matchedOpt.presetKey]: urlCheck.normalizedUrl
        }));
      } else {
        const newLink = {
          id: 'brand_custom_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          platform: platformName,
          label: platformName,
          url: urlCheck.normalizedUrl,
          icon: finalIcon,
          active: linkActive
        };
        setEditingHub(prev => ({
          ...prev,
          customSocialLinks: [...(prev.customSocialLinks || []), newLink]
        }));
      }
    }

    setIsModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteItem) return;
    if (confirmDeleteItem.isPresetKey) {
      setEditingHub(prev => ({
        ...prev,
        [confirmDeleteItem.isPresetKey!]: ''
      }));
    } else {
      setEditingHub(prev => ({
        ...prev,
        customSocialLinks: (prev.customSocialLinks || []).filter(l => l.id !== confirmDeleteItem.id)
      }));
    }
    setConfirmDeleteItem(null);
  };

  return (
    <div className="space-y-4 pt-3 border-t border-slate-800 text-left">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-slate-200 font-bold text-xs">
          <Share2 className="w-4 h-4 text-rose-500" />
          <span>Contact Us Social Media Links ({links.length})</span>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="text-[11px] font-mono text-rose-300 hover:text-white flex items-center gap-1 bg-rose-600 hover:bg-rose-500 px-3 py-1.5 rounded-xl font-bold transition-all shadow-sm cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add Social Media Link</span>
        </button>
      </div>

      {links.length === 0 ? (
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center">
          <p className="text-xs text-slate-400 font-mono">No social links configured for this contact hub.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {links.map((link) => {
            const urlCheck = validateAndNormalizeSocialUrl(link.url);
            return (
              <div
                key={link.id}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-sm shrink-0">{link.icon || '🔗'}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white block truncate">{link.platform}</span>
                      {link.active === false && (
                        <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400 font-mono">HIDDEN</span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 block truncate">{link.url}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {urlCheck.valid && (
                    <a
                      href={urlCheck.normalizedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 rounded bg-slate-900 text-slate-400 hover:text-white"
                      title="Open link in new tab"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(link)}
                    className="p-1 rounded bg-slate-900 text-slate-300 hover:text-white text-[10px] font-mono flex items-center gap-0.5 px-1.5 cursor-pointer"
                  >
                    <Edit className="w-3 h-3 text-blue-400" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteItem(link)}
                    className="p-1 rounded bg-rose-950 text-rose-400 hover:text-rose-200 text-[10px] font-mono flex items-center gap-0.5 px-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Social Modal (Centered Portal — avoids nested <form> inside Brand Card form) */}
      <CenteredViewportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        ariaLabelledBy="brand-social-modal-title"
        maxWidthClass="max-w-md"
        zIndexClass="z-[10000]"
      >
        <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-5 space-y-4 shadow-2xl text-left">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span id="brand-social-modal-title" className="text-xs font-bold font-mono text-rose-400 uppercase">
              {editingId ? 'Edit Social Media Link' : 'Add Social Media Link'}
            </span>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="text-slate-400 hover:text-white text-xs cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div
            className="space-y-3 text-xs"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSave(e);
              }
            }}
          >
            <div className="space-y-1">
              <label className="text-slate-300 font-mono text-[10px] uppercase font-bold">Platform</label>
              <select
                value={selectedPlatform}
                onChange={(e) => handlePlatformChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
              >
                {PLATFORM_OPTIONS.map(opt => (
                  <option key={opt.name} value={opt.name}>
                    {opt.defaultIcon} {opt.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedPlatform === 'Other' && (
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[10px] uppercase font-bold">Custom Platform Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Medium, Podcast, Spotify"
                  value={customPlatformName}
                  onChange={(e) => setCustomPlatformName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-slate-300 font-mono text-[10px] uppercase font-bold">Target URL / Link</label>
              <input
                type="url"
                required
                placeholder="https://..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[10px] uppercase font-bold">Icon</label>
                <input
                  type="text"
                  value={linkIcon}
                  onChange={(e) => setLinkIcon(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[10px] uppercase font-bold">Visibility</label>
                <select
                  value={linkActive ? 'active' : 'hidden'}
                  onChange={(e) => setLinkActive(e.target.value === 'active')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs"
                >
                  <option value="active">Active</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs font-mono flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingId ? 'Update Link' : 'Save Link'}</span>
              </button>
            </div>
          </div>
        </div>
      </CenteredViewportModal>

      {/* Confirm Delete Modal */}
      <CenteredViewportModal
        isOpen={Boolean(confirmDeleteItem)}
        onClose={() => setConfirmDeleteItem(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-[10000]"
      >
        {confirmDeleteItem && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-5 space-y-4 shadow-2xl text-left">
            <h4 className="text-white font-bold text-sm font-display">Delete {confirmDeleteItem.platform} Link?</h4>
            <p className="text-xs text-slate-400 break-all">{confirmDeleteItem.url}</p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </CenteredViewportModal>
    </div>
  );
};
