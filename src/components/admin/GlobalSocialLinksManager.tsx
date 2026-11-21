import React, { useState } from 'react';
import { 
  Share2, Plus, Trash2, Edit, ExternalLink, Globe, 
  Facebook, Twitter, Linkedin, Youtube, Instagram, 
  Send, MessageSquare, Check, Sparkles, Link, CheckCircle2, Eye, EyeOff
} from 'lucide-react';
import { SiteSettings } from '../../types';

interface GlobalSocialLinksManagerProps {
  siteSettings: SiteSettings;
  setSiteSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
}

export interface SocialLinkItem {
  id: string;
  platform: string;
  url: string;
  icon?: string;
  active?: boolean;
  label?: string;
  isPresetKey?: string;
}

const PLATFORM_OPTIONS = [
  { name: 'Facebook', defaultIcon: '📘', color: 'blue', presetKey: 'socialFacebookUrl', placeholder: 'https://facebook.com/yourprofile' },
  { name: 'Instagram', defaultIcon: '📸', color: 'pink', presetKey: 'socialInstagramUrl', placeholder: 'https://instagram.com/yourprofile' },
  { name: 'X / Twitter', defaultIcon: '🐦', color: 'sky', presetKey: 'socialTwitterUrl', placeholder: 'https://x.com/yourprofile' },
  { name: 'LinkedIn', defaultIcon: '💼', color: 'indigo', presetKey: 'socialLinkedinUrl', placeholder: 'https://linkedin.com/company/yourcompany' },
  { name: 'YouTube', defaultIcon: '▶️', color: 'red', presetKey: 'socialYoutubeUrl', placeholder: 'https://youtube.com/@yourchannel' },
  { name: 'TikTok', defaultIcon: '🎵', color: 'purple', presetKey: 'socialTikTokUrl', placeholder: 'https://tiktok.com/@yourhandle' },
  { name: 'WhatsApp', defaultIcon: '💬', color: 'emerald', presetKey: 'socialWhatsappUrl', placeholder: 'https://wa.me/2347058016223' },
  { name: 'Telegram', defaultIcon: '✈️', color: 'cyan', presetKey: 'socialTelegramUrl', placeholder: 'https://t.me/yourchannel' },
  { name: 'Snapchat', defaultIcon: '👻', color: 'amber', presetKey: '', placeholder: 'https://snapchat.com/add/yourusername' },
  { name: 'Pinterest', defaultIcon: '📌', color: 'rose', presetKey: '', placeholder: 'https://pinterest.com/yourusername' },
  { name: 'Other', defaultIcon: '🔗', color: 'slate', presetKey: '', placeholder: 'https://yourcustomlink.com' },
];

export const GlobalSocialLinksManager: React.FC<GlobalSocialLinksManagerProps> = ({
  siteSettings,
  setSiteSettings
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('Facebook');
  const [customPlatformName, setCustomPlatformName] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [linkIcon, setLinkIcon] = useState<string>('📘');
  const [linkActive, setLinkActive] = useState<boolean>(true);
  const [presetKeyTarget, setPresetKeyTarget] = useState<string>('');

  // Gather all existing social media links (preset & custom)
  const getAllSocialLinks = (): SocialLinkItem[] => {
    const list: SocialLinkItem[] = [];

    // Check preset platforms
    PLATFORM_OPTIONS.forEach(opt => {
      if (opt.presetKey && (siteSettings as any)[opt.presetKey]) {
        list.push({
          id: `preset_${opt.presetKey}`,
          platform: opt.name,
          url: (siteSettings as any)[opt.presetKey] || '',
          icon: opt.defaultIcon,
          active: true,
          label: opt.name,
          isPresetKey: opt.presetKey
        });
      }
    });

    // Check other preset keys not in the main 10 (Threads, GitHub, Discord, Website)
    const extraPresets = [
      { key: 'socialThreadsUrl', platform: 'Threads', icon: '🧵' },
      { key: 'socialGithubUrl', platform: 'GitHub', icon: '🐙' },
      { key: 'socialDiscordUrl', platform: 'Discord', icon: '🎮' },
      { key: 'socialWebsiteUrl', platform: 'Website / Portal', icon: '🌐' },
    ];
    extraPresets.forEach(p => {
      if ((siteSettings as any)[p.key]) {
        list.push({
          id: `preset_${p.key}`,
          platform: p.platform,
          url: (siteSettings as any)[p.key] || '',
          icon: p.icon,
          active: true,
          label: p.platform,
          isPresetKey: p.key
        });
      }
    });

    // Custom links
    const customLinks = siteSettings.customSocialLinks || [];
    customLinks.forEach(c => {
      list.push({
        id: c.id,
        platform: c.platform,
        url: c.url,
        icon: c.icon || '🔗',
        active: c.active !== false,
        label: c.label || c.platform
      });
    });

    return list;
  };

  const currentLinks = getAllSocialLinks();

  const handleOpenAddModal = () => {
    setEditingId(null);
    setSelectedPlatform('Facebook');
    setCustomPlatformName('');
    setLinkUrl('');
    setLinkIcon('📘');
    setLinkActive(true);
    setPresetKeyTarget('socialFacebookUrl');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: SocialLinkItem) => {
    setEditingId(item.id);
    const matchedOpt = PLATFORM_OPTIONS.find(o => o.name.toLowerCase() === item.platform.toLowerCase());
    if (matchedOpt) {
      setSelectedPlatform(matchedOpt.name);
      setCustomPlatformName('');
      setPresetKeyTarget(item.isPresetKey || matchedOpt.presetKey || '');
    } else {
      setSelectedPlatform('Other');
      setCustomPlatformName(item.platform);
      setPresetKeyTarget(item.isPresetKey || '');
    }
    setLinkUrl(item.url);
    setLinkIcon(item.icon || matchedOpt?.defaultIcon || '🔗');
    setLinkActive(item.active !== false);
    setIsModalOpen(true);
  };

  const handlePlatformChange = (platformName: string) => {
    setSelectedPlatform(platformName);
    const matched = PLATFORM_OPTIONS.find(o => o.name === platformName);
    if (matched) {
      setLinkIcon(matched.defaultIcon);
      if (matched.presetKey && !editingId) {
        setPresetKeyTarget(matched.presetKey);
      }
    } else {
      setLinkIcon('🔗');
      setPresetKeyTarget('');
    }
  };

  const handleSaveLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) {
      alert('Please enter a valid social media URL/link.');
      return;
    }

    const platformName = selectedPlatform === 'Other'
      ? (customPlatformName.trim() || 'Custom Channel')
      : selectedPlatform;

    const finalIcon = linkIcon || (PLATFORM_OPTIONS.find(o => o.name === selectedPlatform)?.defaultIcon || '🔗');

    // If editing a preset key
    if (editingId && editingId.startsWith('preset_')) {
      const pKey = editingId.replace('preset_', '');
      setSiteSettings(prev => ({
        ...prev,
        [pKey]: linkUrl.trim()
      }));
    } else if (editingId) {
      // Editing an existing custom link
      setSiteSettings(prev => ({
        ...prev,
        customSocialLinks: (prev.customSocialLinks || []).map(l => {
          if (l.id === editingId) {
            return {
              ...l,
              platform: platformName,
              label: platformName,
              url: linkUrl.trim(),
              icon: finalIcon,
              active: linkActive
            };
          }
          return l;
        })
      }));
    } else {
      // Adding a NEW social media link
      const matchedOpt = PLATFORM_OPTIONS.find(o => o.name === selectedPlatform);
      // If selected platform is a standard preset key and currently empty, fill that key!
      if (matchedOpt && matchedOpt.presetKey && !(siteSettings as any)[matchedOpt.presetKey]) {
        setSiteSettings(prev => ({
          ...prev,
          [matchedOpt.presetKey]: linkUrl.trim()
        }));
      } else {
        // Otherwise append as a new custom link object (never overwriting old ones)
        const newCustom = {
          id: 'social_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          platform: platformName,
          label: platformName,
          url: linkUrl.trim(),
          icon: finalIcon,
          active: linkActive
        };
        setSiteSettings(prev => ({
          ...prev,
          customSocialLinks: [...(prev.customSocialLinks || []), newCustom]
        }));
      }
    }

    setIsModalOpen(false);
  };

  const handleDeleteLink = (item: SocialLinkItem) => {
    if (!confirm(`Are you sure you want to delete the ${item.platform} social media link?`)) {
      return;
    }

    if (item.isPresetKey) {
      setSiteSettings(prev => ({
        ...prev,
        [item.isPresetKey!]: ''
      }));
    } else {
      setSiteSettings(prev => ({
        ...prev,
        customSocialLinks: (prev.customSocialLinks || []).filter(l => l.id !== item.id)
      }));
    }
  };

  return (
    <div className="space-y-6 pt-2 text-left">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h4 className="text-rose-400 font-mono text-sm uppercase font-bold flex items-center gap-2">
            <Share2 className="w-4 h-4 text-rose-500" />
            <span>Global Social Media Links ({currentLinks.length})</span>
          </h4>
          <p className="text-slate-400 text-xs mt-1">
            Manage official social media profiles and custom public links across Contact Us, About Us, and Global Site Settings.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer font-mono shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add Social Media Link</span>
        </button>
      </div>

      {/* Current Social Links Grid */}
      {currentLinks.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/60 border border-slate-850 rounded-2xl">
          <Share2 className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-slate-300 font-mono text-xs font-bold">No social media links added yet.</p>
          <p className="text-slate-500 text-[11px] mt-1">Click "+ Add Social Media Link" above to configure your social profiles.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {currentLinks.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3 hover:border-slate-700 transition-all"
            >
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-base shrink-0">
                  {item.icon || '🔗'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white truncate">{item.platform}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
                      item.active !== false 
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/20' 
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {item.active !== false ? 'ACTIVE' : 'HIDDEN'}
                    </span>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-mono text-slate-400 hover:text-rose-400 truncate block mt-0.5"
                  >
                    {item.url}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Test Link"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(item)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-2"
                  title="Edit link"
                >
                  <Edit className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-[11px] font-mono">Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLink(item)}
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-2"
                  title="Delete link"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span className="text-[11px] font-mono">Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Social Link Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl my-8 text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-white font-bold text-sm font-display flex items-center gap-2">
                <Share2 className="w-4 h-4 text-rose-500" />
                <span>{editingId ? 'Edit Social Media Link' : 'Add New Social Media Link'}</span>
              </h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs font-mono"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Social Media Platform Selection */}
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">Social Media Platform *</label>
                <select
                  value={selectedPlatform}
                  onChange={(e) => handlePlatformChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500"
                >
                  {PLATFORM_OPTIONS.map(opt => (
                    <option key={opt.name} value={opt.name}>
                      {opt.defaultIcon} {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Platform Name if "Other" */}
              {selectedPlatform === 'Other' && (
                <div className="space-y-1">
                  <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">Custom Platform Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Medium, Podcast, Spotify, Substack"
                    value={customPlatformName}
                    onChange={(e) => setCustomPlatformName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              {/* Social Media URL / Link */}
              <div className="space-y-1">
                <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">Social Media URL / Link *</label>
                <input
                  type="url"
                  required
                  placeholder={PLATFORM_OPTIONS.find(o => o.name === selectedPlatform)?.placeholder || 'https://...'}
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Optional Platform Icon */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">Platform Icon (Optional)</label>
                  <input
                    type="text"
                    placeholder="Emoji e.g. 📘 📸 👻 📌"
                    value={linkIcon}
                    onChange={(e) => setLinkIcon(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-mono text-[11px] uppercase font-bold">Active / Visible Status</label>
                  <select
                    value={linkActive ? 'active' : 'hidden'}
                    onChange={(e) => setLinkActive(e.target.value === 'active')}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-medium focus:outline-none focus:border-rose-500"
                  >
                    <option value="active">Active (Visible Publicly)</option>
                    <option value="hidden">Hidden / Disabled</option>
                  </select>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveLink}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs font-mono flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingId ? 'Update Link' : 'Save Social Media Link'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
