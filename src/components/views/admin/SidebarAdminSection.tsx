import React, { useState, useEffect } from 'react';
import { 
  Plus, Edit3, Trash2, ArrowUp, ArrowDown, Eye, EyeOff, 
  Settings, CheckCircle, AlertCircle, Sparkles, RefreshCw,
  Code, Image as ImageIcon, Video, DollarSign, List,
  TrendingUp, Star, Share2, Mail, Search, Folder, Tag,
  Layout, Link2, HelpCircle, Layers, X, ShieldCheck, Check, ExternalLink,
  MessageCircle, Youtube, Twitter, Facebook, Linkedin, Instagram, Github, Send, Globe
} from 'lucide-react';
import { 
  SidebarWidget, 
  SidebarSettings, 
  SidebarWidgetType, 
  SidebarDisplayRule,
  SidebarWidgetPosition
} from '../../../types';
import { 
  subscribeToSidebarWidgets, 
  saveSidebarWidget, 
  deleteSidebarWidget, 
  toggleSidebarWidgetStatus, 
  reorderSidebarWidgets, 
  fetchSidebarSettings, 
  saveSidebarSettings,
  seedDefaultSidebarWidgetsIfEmpty,
  DEFAULT_SIDEBAR_WIDGETS,
  DEFAULT_SIDEBAR_SETTINGS
} from '../../../lib/db';
import { GlobalSidebar } from '../../sidebar/GlobalSidebar';
import { SafeHtmlEmbedRenderer } from '../../common/SafeHtmlEmbedRenderer';

export const SidebarAdminSection: React.FC = () => {
  const [widgets, setWidgets] = useState<SidebarWidget[]>([]);
  const [settings, setSettings] = useState<SidebarSettings>(DEFAULT_SIDEBAR_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [editingWidget, setEditingWidget] = useState<Partial<SidebarWidget> | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [originalHtmlCode, setOriginalHtmlCode] = useState<string>('');
  const [pendingOverwriteConfirm, setPendingOverwriteConfirm] = useState<boolean>(false);
  const [pendingDeleteWidgetId, setPendingDeleteWidgetId] = useState<string | null>(null);
  const [pendingResetDefaults, setPendingResetDefaults] = useState<boolean>(false);
  const [pendingDraftRestore, setPendingDraftRestore] = useState<{ code: string; savedAt: string } | null>(null);

  // Social Media items addition state
  const [newSocialPlatform, setNewSocialPlatform] = useState<string>('whatsapp');
  const [newSocialLabel, setNewSocialLabel] = useState<string>('WhatsApp');
  const [newSocialUrl, setNewSocialUrl] = useState<string>('+2347058016223');

  const getSidebarDraftKey = (id?: string) => `tg_sidebar_html_draft_${id || 'new'}`;

  // Subscribe to widgets
  useEffect(() => {
    const unsub = subscribeToSidebarWidgets((data) => {
      setWidgets(data);
      setLoading(false);
    });

    fetchSidebarSettings().then(setSettings).catch(() => {});

    return () => unsub();
  }, []);

  const showToast = (msg: string, isError = false) => {
    setToastMessage({ text: msg, isError });
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Reorder Handler
  const handleMove = async (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === widgets.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const newWidgets = [...widgets];
    const temp = newWidgets[index];
    newWidgets[index] = newWidgets[targetIndex];
    newWidgets[targetIndex] = temp;

    setWidgets(newWidgets);
    try {
      await reorderSidebarWidgets(newWidgets.map(w => w.id));
      showToast(`Reordered "${temp.title}" ${direction}`);
    } catch (err: any) {
      showToast(`Failed to save widget order: ${err?.message || 'Database error'}`, true);
    }
  };

  // Toggle Status
  const handleToggle = async (widget: SidebarWidget) => {
    const newStatus = !widget.isActive;
    try {
      await toggleSidebarWidgetStatus(widget.id, newStatus);
      showToast(`Widget "${widget.title}" is now ${newStatus ? 'ACTIVE' : 'DISABLED'}`);
    } catch (err: any) {
      showToast(`Failed to update widget status: ${err?.message || 'Database error'}`, true);
    }
  };

  // Delete
  const handleDelete = async (widget: SidebarWidget) => {
    try {
      await deleteSidebarWidget(widget.id);
      setPendingDeleteWidgetId(null);
      showToast(`Widget "${widget.title}" deleted.`);
    } catch (err: any) {
      showToast(`Failed to delete widget: ${err?.message || 'Database error'}`, true);
    }
  };

  // Seed default widgets if empty
  const handleSeedDefaults = async () => {
    setLoading(true);
    setPendingResetDefaults(false);
    try {
      for (const w of DEFAULT_SIDEBAR_WIDGETS) {
        await saveSidebarWidget(w);
      }
      showToast("Standard sidebar gadgets restored successfully!");
    } catch (err: any) {
      showToast(`Failed to restore defaults: ${err?.message || 'Database error'}`, true);
    } finally {
      setLoading(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (widget?: SidebarWidget) => {
    setModalError(null);
    setPendingOverwriteConfirm(false);
    setPendingDraftRestore(null);

    if (widget) {
      let content = { ...widget.content };
      if (widget.type === 'social_media') {
        let items = content.socialItems ? [...content.socialItems] : [];
        if (items.length === 0) {
          const links = content.socialLinks || {};
          items = [
            { id: 's-youtube', platform: 'youtube', label: 'YouTube', url: links.youtube || 'https://youtube.com/@tonygiststv' },
            { id: 's-twitter', platform: 'twitter', label: 'Twitter / X', url: links.twitter || 'https://twitter.com/tonygists1' },
            { id: 's-facebook', platform: 'facebook', label: 'Facebook', url: links.facebook || 'https://facebook.com/tonygists' },
            { id: 's-linkedin', platform: 'linkedin', label: 'LinkedIn', url: links.linkedin || 'https://linkedin.com/in/tonygists' },
            { id: 's-instagram', platform: 'instagram', label: 'Instagram', url: links.instagram || 'https://instagram.com/tonygists' },
            { id: 's-whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: (links.whatsapp && !links.whatsapp.includes('2348030000000')) ? links.whatsapp : '+2347058016223' },
            { id: 's-github', platform: 'github', label: 'GitHub', url: links.github || 'https://github.com/tonygists' }
          ];
        } else {
          // Replace any old whatsapp number 2348030000000 with +2347058016223
          items = items.map(it => {
            if (it.platform === 'whatsapp' && (it.url.includes('8030000000') || it.url.includes('803 000 0000'))) {
              return { ...it, url: '+2347058016223' };
            }
            return it;
          });
        }
        content.socialItems = items;
      }
      const existingHtml = typeof content.htmlCode === 'string' ? content.htmlCode : '';
      setOriginalHtmlCode(existingHtml);
      setEditingWidget({ ...widget, content });

      try {
        const rawDraft = localStorage.getItem(getSidebarDraftKey(widget.id));
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (parsedDraft?.code && parsedDraft.code !== existingHtml) {
            setPendingDraftRestore({ code: parsedDraft.code, savedAt: parsedDraft.savedAt || '' });
          }
        }
      } catch {}
    } else {
      const newId = `widget_${Date.now()}`;
      setOriginalHtmlCode('');
      setEditingWidget({
        id: newId,
        title: 'New Sidebar Gadget',
        type: 'html',
        position: 'right_sidebar',
        order: widgets.length + 1,
        isActive: true,
        displayRule: 'all',
        content: {
          htmlCode: `<div class="tg-sidebar-card p-4 bg-slate-900 text-white rounded-xl border border-slate-800 text-center">
  <h4 class="font-bold text-sm mb-2">Custom Gadget</h4>
  <p class="text-xs text-slate-400">Add your custom text or HTML here.</p>
</div>`
        }
      });
    }
    setNewSocialPlatform('whatsapp');
    setNewSocialLabel('WhatsApp');
    setNewSocialUrl('+2347058016223');
    setIsModalOpen(true);
  };

  // Update an individual social media item detail
  const handleUpdateSocialItem = (id: string, field: 'platform' | 'label' | 'url', value: string) => {
    if (!editingWidget || !editingWidget.content) return;
    const currentItems = editingWidget.content.socialItems || [];
    const updated = currentItems.map(item => {
      if (item.id === id) {
        const next = { ...item, [field]: value };
        if (field === 'platform' && (!item.label || item.label.toLowerCase() === item.platform.toLowerCase())) {
          next.label = value === 'whatsapp' ? 'WhatsApp' : (value.charAt(0).toUpperCase() + value.slice(1));
          if (value === 'whatsapp' && (!next.url || next.url.includes('8030000000'))) {
            next.url = '+2347058016223';
          }
        }
        return next;
      }
      return item;
    });

    const nextLinks: Record<string, string> = {};
    updated.forEach(it => {
      if (it.platform && it.url) nextLinks[it.platform] = it.url;
    });

    setEditingWidget({
      ...editingWidget,
      content: {
        ...editingWidget.content,
        socialItems: updated,
        socialLinks: nextLinks
      }
    });
  };

  // Delete an individual social media item
  const handleDeleteSocialItem = (id: string) => {
    if (!editingWidget || !editingWidget.content) return;
    const currentItems = editingWidget.content.socialItems || [];
    const updated = currentItems.filter(item => item.id !== id);

    const nextLinks: Record<string, string> = {};
    updated.forEach(it => {
      if (it.platform && it.url) nextLinks[it.platform] = it.url;
    });

    setEditingWidget({
      ...editingWidget,
      content: {
        ...editingWidget.content,
        socialItems: updated,
        socialLinks: nextLinks
      }
    });
  };

  // Add a new social media item or preset
  const handleAddSocialItem = (platform = newSocialPlatform, label = newSocialLabel, url = newSocialUrl) => {
    if (!editingWidget || !editingWidget.content) return;
    const chosenPlatform = platform || 'whatsapp';
    const chosenLabel = label.trim() || (chosenPlatform === 'whatsapp' ? 'WhatsApp' : chosenPlatform.charAt(0).toUpperCase() + chosenPlatform.slice(1));
    const chosenUrl = url.trim() || (chosenPlatform === 'whatsapp' ? '+2347058016223' : '');

    const currentItems = editingWidget.content.socialItems || [];
    const newItem = {
      id: `social-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      platform: chosenPlatform,
      label: chosenLabel,
      url: chosenUrl
    };

    const updated = [...currentItems, newItem];

    const nextLinks: Record<string, string> = {};
    updated.forEach(it => {
      if (it.platform && it.url) nextLinks[it.platform] = it.url;
    });

    setEditingWidget({
      ...editingWidget,
      content: {
        ...editingWidget.content,
        socialItems: updated,
        socialLinks: nextLinks
      }
    });

    setNewSocialPlatform('whatsapp');
    setNewSocialLabel('WhatsApp');
    setNewSocialUrl('+2347058016223');
  };

  // Save Widget
  const handleSaveWidget = async (e?: React.FormEvent, bypassOverwriteCheck = false) => {
    if (e) e.preventDefault();
    setModalError(null);

    if (!editingWidget || !editingWidget.title?.trim()) {
      setModalError('Please specify a widget title before saving.');
      return;
    }

    const isExistingWidget = Boolean(editingWidget.id && widgets.some(w => w.id === editingWidget.id));
    if (editingWidget.type === 'html') {
      const htmlCode = typeof editingWidget.content?.htmlCode === 'string' ? editingWidget.content.htmlCode : '';
      if (!htmlCode.trim()) {
        setModalError(
          isExistingWidget
            ? 'HTML code cannot be empty. Existing saved HTML was preserved without overwriting.'
            : 'HTML code cannot be empty. Paste valid HTML, CSS, or script code before saving.'
        );
        return;
      }

      if (
        isExistingWidget &&
        originalHtmlCode.trim().length > 0 &&
        htmlCode !== originalHtmlCode &&
        !bypassOverwriteCheck &&
        !pendingOverwriteConfirm
      ) {
        setPendingOverwriteConfirm(true);
        return;
      }
    }

    setIsSaving(true);
    try {
      await saveSidebarWidget(editingWidget as any);
      try {
        localStorage.removeItem(getSidebarDraftKey(editingWidget.id));
      } catch {}
      setIsSaving(false);
      setPendingOverwriteConfirm(false);
      setIsModalOpen(false);
      setEditingWidget(null);
      showToast(`Widget "${editingWidget.title}" saved permanently to database!`);
    } catch (err: any) {
      setIsSaving(false);
      setModalError(err?.message || 'Database save failed. Your local draft is preserved.');
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    try {
      await saveSidebarSettings(settings);
      setIsSettingsOpen(false);
      showToast("Sidebar display settings updated!");
    } catch (err: any) {
      showToast(`Error saving settings: ${err?.message || 'Database error'}`, true);
    }
  };

  // Quick Template Injector
  const applyTemplate = (templateName: string) => {
    if (!editingWidget) return;

    if (templateName === 'ccna_founder') {
      setEditingWidget({
        ...editingWidget,
        title: 'TONY GISTS FOUNDER IS A CERTIFIED CISCO CCNA',
        type: 'html',
        displayRule: 'all',
        content: {
          ...editingWidget.content,
          htmlCode: `<div data-iframe-width="150" data-iframe-height="270" data-share-badge-id="3220df8c-fede-46a1-ad0f-a729d342038e" data-share-badge-host="https://www.credly.com"></div><script type="text/javascript" async="async" src="//cdn.credly.com/assets/utilities/embed.js"></script>`
        }
      });
      showToast("Cisco CCNA Credly Badge code loaded!");
    } else if (templateName === 'adsense') {
      setEditingWidget({
        ...editingWidget,
        title: 'Sponsored Partner',
        type: 'html',
        content: {
          ...editingWidget.content,
          htmlCode: `<div class="tg-ad-container text-center p-3 bg-slate-900/60 rounded-xl border border-dashed border-slate-700">
  <div class="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-2">Advertisement</div>
  <!-- Replace with your Google AdSense code or sponsor banner -->
  <div class="h-60 flex flex-col items-center justify-center bg-slate-950/80 rounded-lg p-4 text-slate-400 border border-slate-800">
    <p class="text-xs font-semibold text-slate-300">Responsive Ad Unit (300x250 / 300x600)</p>
    <p class="text-[10px] text-slate-500 mt-1">Paste your AdSense script code in this HTML widget</p>
  </div>
</div>`
        }
      });
      showToast("AdSense snippet template loaded!");
    } else if (templateName === 'popular') {
      setEditingWidget({
        ...editingWidget,
        title: 'Popular Trending Stories',
        type: 'popular_posts',
        content: {
          ...editingWidget.content,
          postCount: 5,
          showPostThumbnail: true,
          showPostViews: true,
          showPostDate: true
        }
      });
    } else if (templateName === 'newsletter') {
      setEditingWidget({
        ...editingWidget,
        title: 'Newsletter Subscription',
        type: 'newsletter',
        content: {
          ...editingWidget.content,
          newsletterHeading: 'Get Tech Intel Delivered',
          newsletterSubtext: 'Join 15,000+ developers, tech enthusiasts, and media professionals.',
          newsletterButtonText: 'Subscribe Free'
        }
      });
      showToast("Newsletter subscription template loaded!");
    } else if (templateName === 'social') {
      setEditingWidget({
        ...editingWidget,
        title: 'Follow Tonygists',
        type: 'social_media',
        content: {
          ...editingWidget.content,
          socialStyle: 'buttons',
          socialLinks: {
            youtube: 'https://youtube.com/@tonygiststv',
            twitter: 'https://twitter.com/tonygists1',
            facebook: 'https://facebook.com/tonygists',
            linkedin: 'https://linkedin.com/in/tonygists',
            instagram: 'https://instagram.com/tonygists',
            whatsapp: 'https://wa.me/2347058016223',
            github: 'https://github.com/tonygists'
          },
          socialItems: [
            { id: 's-youtube', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@tonygiststv' },
            { id: 's-twitter', platform: 'twitter', label: 'Twitter / X', url: 'https://twitter.com/tonygists1' },
            { id: 's-facebook', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/tonygists' },
            { id: 's-linkedin', platform: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/tonygists' },
            { id: 's-instagram', platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/tonygists' },
            { id: 's-whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: '+2347058016223' },
            { id: 's-github', platform: 'github', label: 'GitHub', url: 'https://github.com/tonygists' }
          ]
        }
      });
      showToast("Social Media template loaded with WhatsApp +2347058016223!");
    }
  };

  const getWidgetTypeIcon = (type: SidebarWidgetType) => {
    switch (type) {
      case 'html': return <Code className="w-4 h-4 text-amber-400" />;
      case 'image': return <ImageIcon className="w-4 h-4 text-blue-400" />;
      case 'youtube': return <Video className="w-4 h-4 text-red-500" />;
      case 'advertisement': return <DollarSign className="w-4 h-4 text-emerald-400" />;
      case 'recent_posts': return <List className="w-4 h-4 text-indigo-400" />;
      case 'popular_posts': return <TrendingUp className="w-4 h-4 text-rose-400" />;
      case 'featured_post': return <Star className="w-4 h-4 text-yellow-400" />;
      case 'social_media': return <Share2 className="w-4 h-4 text-pink-400" />;
      case 'newsletter': return <Mail className="w-4 h-4 text-teal-400" />;
      case 'search': return <Search className="w-4 h-4 text-slate-400" />;
      case 'categories': return <Folder className="w-4 h-4 text-amber-500" />;
      case 'tags': return <Tag className="w-4 h-4 text-purple-400" />;
      case 'custom_banner': return <Layout className="w-4 h-4 text-rose-500" />;
      case 'custom_link': return <Link2 className="w-4 h-4 text-blue-400" />;
      case 'related_posts': return <Layers className="w-4 h-4 text-cyan-400" />;
      default: return <Sparkles className="w-4 h-4 text-slate-400" />;
    }
  };

  const formatDisplayRule = (rule: SidebarDisplayRule) => {
    switch (rule) {
      case 'all': return 'Show Everywhere (All Pages)';
      case 'home_only': return 'Homepage Only';
      case 'blog_posts_only': return 'Blog Posts Only';
      case 'blog_listings_only': return 'Blog Archives & Listings';
      case 'category_only': return 'Category Pages';
      case 'tag_only': return 'Tag Pages';
      case 'specific_pages': return 'Custom Specific Pages';
      default: return rule;
    }
  };

  return (
    <div className="space-y-6 text-left">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl border shadow-2xl flex items-center space-x-2 animate-fade-in ${toastMessage.isError ? 'border-red-500/60' : 'border-rose-500/40'}`}>
          {toastMessage.isError ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-medium">{toastMessage.text}</span>
        </div>
      )}

      {/* Header & Stats Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-mono font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3 h-3" />
              <span>Blogger / Blogspot Style Widget Engine</span>
            </div>
            <h2 className="text-xl md:text-2xl font-display font-bold">
              Central Right Sidebar & Gadgets System
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl mt-1">
              Configure widgets once to deploy across the homepage, all blog posts, categories, and archive pages automatically. Changes update in real-time across the entire Tonygists website without manually editing articles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center space-x-1.5 cursor-pointer transition-colors shadow-sm"
            >
              <Settings className="w-4 h-4" />
              <span>Display Settings</span>
            </button>
            <button
              onClick={() => setPendingResetDefaults(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center space-x-1.5 cursor-pointer transition-colors shadow-sm"
              title="Restores standard gadgets including Cisco CCNA qualification card"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reset Defaults</span>
            </button>
            <button
              onClick={() => openEditModal()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/30 flex items-center space-x-1.5 cursor-pointer transition-all hover:scale-102"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Gadget</span>
            </button>
          </div>
        </div>

        {pendingResetDefaults && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
            <p className="text-xs text-amber-200">
              Restore standard Blogger gadgets (CCNA Founder Card, Popular Posts, Categories, Newsletter, Social Follow)? Existing matching IDs will be refreshed.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSeedDefaults}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Confirm Restore
              </button>
              <button
                type="button"
                onClick={() => setPendingResetDefaults(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-800/80">
          <div className="p-3 rounded-xl bg-slate-950/60 border border-white/5">
            <span className="text-[10px] font-mono uppercase text-slate-400">Total Gadgets</span>
            <p className="text-lg font-bold font-mono text-white mt-0.5">{widgets.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-950/60 border border-white/5">
            <span className="text-[10px] font-mono uppercase text-emerald-400">Active Online</span>
            <p className="text-lg font-bold font-mono text-emerald-400 mt-0.5">
              {widgets.filter(w => w.isActive).length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-950/60 border border-white/5">
            <span className="text-[10px] font-mono uppercase text-slate-400">Sidebar Behavior</span>
            <p className="text-sm font-bold text-white mt-1">
              Stationary Flow
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-950/60 border border-white/5">
            <span className="text-[10px] font-mono uppercase text-slate-400">Mobile Stacking</span>
            <p className="text-sm font-bold text-white mt-1">
              {settings.mobilePlacement === 'bottom' ? 'Below Content' : 'Above Content'}
            </p>
          </div>
        </div>
      </div>

      {/* Widgets List Table / Cards */}
      <div className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-white flex items-center space-x-2">
            <span>Configured Sidebar Gadgets</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-mono">
              {widgets.length} items
            </span>
          </h3>
          <span className="text-xs text-slate-400">
            Use arrows to reorder gadget sequence
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            Loading sidebar widgets...
          </div>
        ) : widgets.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <HelpCircle className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-300">No Sidebar Gadgets Configured</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Click &quot;Reset Defaults&quot; to automatically load the Cisco CCNA Founder qualification, Popular Posts, Categories, and Social gadgets.
            </p>
            <button
              onClick={handleSeedDefaults}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow"
            >
              Restore Standard Blogger Gadgets
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {widgets.map((widget, idx) => (
              <div 
                key={widget.id}
                className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  widget.isActive ? 'hover:bg-slate-800/30' : 'opacity-60 bg-slate-950/20'
                }`}
              >
                {/* Left: Reorder controls & Details */}
                <div className="flex items-center space-x-3">
                  {/* Reorder Arrows */}
                  <div className="flex flex-col space-y-1">
                    <button
                      onClick={() => handleMove(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleMove(idx, 'down')}
                      disabled={idx === widgets.length - 1}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Order number */}
                  <div className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </div>

                  {/* Widget Icon & Title */}
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <div className="p-1.5 rounded-md bg-slate-800/80">
                        {getWidgetTypeIcon(widget.type)}
                      </div>
                      <h4 className="font-bold text-sm text-white leading-tight">
                        {widget.title}
                      </h4>
                      {widget.id === 'widget-ccna-founder' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 border border-amber-500/30 text-amber-300 font-semibold">
                          Cisco CCNA
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize">
                        {widget.type.replace('_', ' ')}
                      </span>
                      <span>•</span>
                      <span className="text-[11px] text-rose-400 font-medium">
                        {formatDisplayRule(widget.displayRule)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center space-x-2 self-end md:self-center">
                  <button
                    onClick={() => handleToggle(widget)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                      widget.isActive 
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20' 
                        : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {widget.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{widget.isActive ? 'Active' : 'Disabled'}</span>
                  </button>

                  <button
                    onClick={() => openEditModal(widget)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer transition-colors"
                    title="Edit Gadget"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  {pendingDeleteWidgetId === widget.id ? (
                    <div className="flex items-center space-x-1.5 bg-red-950/60 border border-red-500/40 rounded-lg px-2 py-1">
                      <span className="text-[10px] text-red-200 font-semibold">Delete?</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(widget)}
                        className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteWidgetId(null)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setPendingDeleteWidgetId(widget.id)}
                      className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 cursor-pointer transition-colors"
                      title="Delete Gadget"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Widget Modal */}
      {isModalOpen && editingWidget && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl animate-scale-in my-auto">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-900 z-10 rounded-t-2xl">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-white">
                    {editingWidget.id && widgets.some(w => w.id === editingWidget.id) ? 'Edit Sidebar Gadget' : 'Add New Sidebar Gadget'}
                  </h3>
                  <p className="text-xs text-slate-400">Configure content, styling, and page display rules.</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Templates Toolbar */}
            <div className="p-3.5 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                Quick Templates:
              </span>
              <button
                type="button"
                onClick={() => applyTemplate('ccna_founder')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 cursor-pointer transition-all"
              >
                ⚡ Cisco CCNA Founder Card
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('adsense')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer transition-all"
              >
                ⚡ AdSense Display Unit
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('popular')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 cursor-pointer transition-all"
              >
                ⚡ Popular Posts
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('newsletter')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-500/10 border border-teal-500/30 text-teal-400 hover:bg-teal-500/20 cursor-pointer transition-all"
              >
                ⚡ Newsletter Subscription
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('social')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-pink-500/10 border border-pink-500/30 text-pink-400 hover:bg-pink-500/20 cursor-pointer transition-all"
              >
                ⚡ Social Media (+2347058016223)
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveWidget} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Title */}
                <div>
                  <label className="block text-xs font-mono font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Gadget Title *
                  </label>
                  <input 
                    type="text"
                    value={editingWidget.title || ''}
                    onChange={(e) => setEditingWidget({ ...editingWidget, title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500 font-medium"
                    placeholder="e.g. Follow Tonygists"
                    required
                  />
                </div>

                {/* Widget Type Selector (16 Types) */}
                <div>
                  <label className="block text-xs font-mono font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Gadget Type
                  </label>
                  <select
                    value={editingWidget.type || 'html'}
                    onChange={(e) => {
                      const newType = e.target.value as SidebarWidgetType;
                      let content = { ...editingWidget.content };
                      if (newType === 'social_media' && (!content.socialItems || content.socialItems.length === 0)) {
                        content.socialItems = [
                          { id: 's-youtube', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@tonygiststv' },
                          { id: 's-twitter', platform: 'twitter', label: 'Twitter / X', url: 'https://twitter.com/tonygists1' },
                          { id: 's-facebook', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/tonygists' },
                          { id: 's-linkedin', platform: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/tonygists' },
                          { id: 's-instagram', platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/tonygists' },
                          { id: 's-whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: '+2347058016223' },
                          { id: 's-github', platform: 'github', label: 'GitHub', url: 'https://github.com/tonygists' }
                        ];
                      }
                      setEditingWidget({ ...editingWidget, type: newType, content });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500 font-medium"
                  >
                    <option value="html">HTML / Custom Code (Cisco CCNA, Scripts, Embeds)</option>
                    <option value="text">Text Widget (Formatted description & notes)</option>
                    <option value="image">Image / Certificate Banner</option>
                    <option value="youtube">YouTube Video Player</option>
                    <option value="advertisement">Advertisement (Sponsored unit)</option>
                    <option value="popular_posts">Popular Trending Posts</option>
                    <option value="recent_posts">Recent Publications</option>
                    <option value="featured_post">Featured Article Spotlight</option>
                    <option value="newsletter">Newsletter Subscription Form</option>
                    <option value="social_media">Social Media Connect Links</option>
                    <option value="search">Search Input Box</option>
                    <option value="categories">Categories List</option>
                    <option value="tags">Taxonomy Tag Cloud</option>
                    <option value="custom_banner">Custom Gradient Banner</option>
                    <option value="custom_link">Custom Quick Links</option>
                    <option value="related_posts">Related Stories</option>
                  </select>
                </div>
              </div>

              {/* Display Rules Configuration */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                <label className="block text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                  Page Display Rule (Where should this appear?)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {[
                    { id: 'all', label: 'Show Everywhere (All Pages)', desc: 'Homepage, all articles, archives' },
                    { id: 'home_only', label: 'Homepage Only', desc: 'Landing page only' },
                    { id: 'blog_posts_only', label: 'Blog Posts Only', desc: 'Single article reading pages' },
                    { id: 'blog_listings_only', label: 'Blog Listings Only', desc: 'Archive & feed listing views' },
                    { id: 'category_only', label: 'Category Pages Only', desc: 'Category filter archives' },
                    { id: 'specific_pages', label: 'Specific Pages', desc: 'Custom selected routes' }
                  ].map(rule => (
                    <label 
                      key={rule.id}
                      className={`p-3 rounded-xl border flex flex-col cursor-pointer transition-all ${
                        editingWidget.displayRule === rule.id
                          ? 'bg-rose-500/10 border-rose-500 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <input 
                          type="radio"
                          name="displayRule"
                          checked={editingWidget.displayRule === rule.id}
                          onChange={() => setEditingWidget({ ...editingWidget, displayRule: rule.id as SidebarDisplayRule })}
                          className="text-rose-600 focus:ring-rose-500"
                        />
                        <span className="font-bold text-xs text-white">{rule.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 pl-5">{rule.desc}</span>
                    </label>
                  ))}
                </div>

                {/* Specific pages checkboxes if selected */}
                {editingWidget.displayRule === 'specific_pages' && (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <span className="text-[11px] font-mono text-slate-400">Select target pages:</span>
                    <div className="flex flex-wrap gap-2">
                      {['home', 'blog', 'about', 'contact', 'services', 'products', 'downloads', 'privacy', 'terms'].map(page => {
                        const targetPages = editingWidget.targetPages || [];
                        const isChecked = targetPages.includes(page);
                        return (
                          <label key={page} className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 cursor-pointer">
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                const updated = e.target.checked
                                  ? [...targetPages, page]
                                  : targetPages.filter(p => p !== page);
                                setEditingWidget({ ...editingWidget, targetPages: updated });
                              }}
                              className="rounded text-rose-600 focus:ring-rose-500"
                            />
                            <span className="capitalize">{page}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Content Configuration based on Widget Type */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                    Content Settings ({editingWidget.type?.toUpperCase()})
                  </span>
                </div>

                {/* TYPE 1: HTML / Custom Code */}
                {editingWidget.type === 'html' && (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-400">
                      Write raw HTML or embed snippets. Perfect for CCNA qualification cards, custom badges, iframes, AdSense banners, visitor counters, and custom scripts.
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => applyTemplate('ccna_founder')}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-semibold hover:bg-amber-500/20 cursor-pointer transition"
                      >
                        Load CCNA Founder Template
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTemplate('adsense')}
                        className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400 text-[11px] font-semibold hover:bg-blue-500/20 cursor-pointer transition"
                      >
                        Load AdSense Ad Template
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                        <input 
                          type="checkbox"
                          checked={editingWidget.content?.hideTitle !== true}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, hideTitle: !e.target.checked }
                          })}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span>Show Gadget Title Header</span>
                      </label>

                      <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                        <input 
                          type="checkbox"
                          checked={editingWidget.content?.noCardWrapper !== true}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, noCardWrapper: !e.target.checked }
                          })}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span>Enclose in Sidebar Card Container</span>
                      </label>
                    </div>

                    {pendingDraftRestore && (
                      <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="text-xs text-amber-200">
                          <span className="font-bold">Unsaved local draft detected</span>
                          {pendingDraftRestore.savedAt ? ` (from ${new Date(pendingDraftRestore.savedAt).toLocaleString()})` : ''}.
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWidget({
                                ...editingWidget,
                                content: { ...editingWidget.content, htmlCode: pendingDraftRestore.code }
                              });
                              setPendingDraftRestore(null);
                              setPendingOverwriteConfirm(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                          >
                            Restore Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              try { localStorage.removeItem(getSidebarDraftKey(editingWidget.id)); } catch {}
                              setPendingDraftRestore(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                          >
                            Discard
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label className="block text-[11px] font-mono text-slate-400">Raw HTML / CSS / JavaScript Document or Embed Code</label>
                        <div className="flex items-center gap-2 text-[10px] font-mono">
                          <span className="text-slate-400">
                            {(editingWidget.content?.htmlCode || '').split('\n').length} lines • {(new Blob([editingWidget.content?.htmlCode || '']).size / 1024).toFixed(2)} KB
                          </span>
                          <span className="text-emerald-400">Tab indents • Verbatim storage</span>
                        </div>
                      </div>
                      <textarea 
                        rows={10}
                        spellCheck={false}
                        value={editingWidget.content?.htmlCode || ''}
                        onKeyDown={(e) => {
                          if (e.key === 'Tab') {
                            e.preventDefault();
                            const target = e.currentTarget;
                            const start = target.selectionStart;
                            const end = target.selectionEnd;
                            const val = target.value;
                            const nextVal = val.substring(0, start) + '  ' + val.substring(end);
                            setEditingWidget({
                              ...editingWidget,
                              content: { ...editingWidget.content, htmlCode: nextVal }
                            });
                            setPendingOverwriteConfirm(false);
                            try {
                              localStorage.setItem(getSidebarDraftKey(editingWidget.id), JSON.stringify({ code: nextVal, savedAt: new Date().toISOString() }));
                            } catch {}
                            requestAnimationFrame(() => {
                              target.selectionStart = target.selectionEnd = start + 2;
                            });
                          }
                        }}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setModalError(null);
                          setPendingOverwriteConfirm(false);
                          setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, htmlCode: nextVal }
                          });
                          try {
                            localStorage.setItem(getSidebarDraftKey(editingWidget.id), JSON.stringify({ code: nextVal, savedAt: new Date().toISOString() }));
                          } catch {}
                        }}
                        className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 font-mono text-xs focus:outline-none focus:border-rose-500 leading-relaxed"
                        placeholder="Paste HTML, <!DOCTYPE html> documents, <style>, or <script> embed code..."
                      />
                    </div>

                    {/* Real-time Rendered HTML Preview */}
                    {editingWidget.content?.htmlCode && editingWidget.content.htmlCode.trim() && (
                      <div className="space-y-1 pt-1">
                        <label className="text-[10px] font-mono text-emerald-400 uppercase font-bold flex items-center gap-1">
                          <Eye className="w-3 h-3" />
                          <span>Live Rendered Widget Output</span>
                        </label>
                        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 max-h-96 overflow-y-auto">
                          <SafeHtmlEmbedRenderer html={editingWidget.content.htmlCode} trustedAdminHtml={true} forceIframe={true} />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TYPE 2: Text Widget */}
                {editingWidget.type === 'text' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Subtitle / Eyebrow (Optional)</label>
                      <input 
                        type="text"
                        value={editingWidget.content?.textSubtitle || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, textSubtitle: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="e.g. SPECIAL ANNOUNCEMENT"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Text Body</label>
                      <textarea 
                        rows={4}
                        value={editingWidget.content?.textBody || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, textBody: e.target.value }
                        })}
                        className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="Enter text message..."
                      />
                    </div>
                  </div>
                )}

                {/* TYPE 3: Image Widget */}
                {editingWidget.type === 'image' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Image URL *</label>
                      <input 
                        type="url"
                        value={editingWidget.content?.imageUrl || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, imageUrl: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="https://..."
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">Alt Text</label>
                        <input 
                          type="text"
                          value={editingWidget.content?.imageAlt || ''}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, imageAlt: e.target.value }
                          })}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                          placeholder="Tony Gists Founder Cisco CCNA"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">Caption</label>
                        <input 
                          type="text"
                          value={editingWidget.content?.imageCaption || ''}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, imageCaption: e.target.value }
                          })}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                          placeholder="Certified Cisco Network Associate"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Target Click Link (Optional)</label>
                      <input 
                        type="text"
                        value={editingWidget.content?.imageLink || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, imageLink: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="#about or https://..."
                      />
                    </div>
                  </div>
                )}

                {/* TYPE 4: YouTube */}
                {editingWidget.type === 'youtube' && (
                  <div className="space-y-3">
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">YouTube Video URL or Video ID</label>
                    <input 
                      type="text"
                      value={editingWidget.content?.youtubeUrl || ''}
                      onChange={(e) => setEditingWidget({
                        ...editingWidget,
                        content: { ...editingWidget.content, youtubeUrl: e.target.value }
                      })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                      placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
                    />
                  </div>
                )}

                {/* TYPE 5: Advertisement */}
                {editingWidget.type === 'advertisement' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Ad Image URL</label>
                      <input 
                        type="url"
                        value={editingWidget.content?.adImageUrl || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, adImageUrl: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="https://..."
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Target Click URL</label>
                      <input 
                        type="url"
                        value={editingWidget.content?.adTargetUrl || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, adTargetUrl: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="https://..."
                      />
                    </div>
                  </div>
                )}

                {/* TYPE 6 & 7: Recent / Popular Posts */}
                {(editingWidget.type === 'recent_posts' || editingWidget.type === 'popular_posts' || editingWidget.type === 'related_posts') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Number of Posts to Display
                      </label>
                      <input 
                        type="number"
                        min={1}
                        max={10}
                        value={editingWidget.content?.postCount || 5}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, postCount: parseInt(e.target.value) || 5 }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                      />
                    </div>
                    <div className="flex flex-col justify-center space-y-2">
                      <label className="flex items-center space-x-2 text-xs text-slate-300">
                        <input 
                          type="checkbox"
                          checked={editingWidget.content?.showPostThumbnail !== false}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, showPostThumbnail: e.target.checked }
                          })}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span>Show Article Thumbnail</span>
                      </label>
                      <label className="flex items-center space-x-2 text-xs text-slate-300">
                        <input 
                          type="checkbox"
                          checked={editingWidget.content?.showPostViews !== false}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, showPostViews: e.target.checked }
                          })}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span>Show View Count Badge</span>
                      </label>
                      <label className="flex items-center space-x-2 text-xs text-slate-300">
                        <input 
                          type="checkbox"
                          checked={editingWidget.content?.openInNewTab ?? false}
                          onChange={(e) => setEditingWidget({
                            ...editingWidget,
                            content: { ...editingWidget.content, openInNewTab: e.target.checked }
                          })}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span className="flex items-center space-x-1">
                          <span>Open Publications in New Tab by Default</span>
                          <ExternalLink className="w-3 h-3 text-sky-400" />
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* TYPE 10: Newsletter */}
                {editingWidget.type === 'newsletter' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Subtext / Pitch</label>
                      <input 
                        type="text"
                        value={editingWidget.content?.newsletterSubtext || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, newsletterSubtext: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="Join 15,000+ readers..."
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">Button Label</label>
                      <input 
                        type="text"
                        value={editingWidget.content?.newsletterButtonText || ''}
                        onChange={(e) => setEditingWidget({
                          ...editingWidget,
                          content: { ...editingWidget.content, newsletterButtonText: e.target.value }
                        })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs"
                        placeholder="Subscribe"
                      />
                    </div>
                  </div>
                )}

                {/* TYPE: Social Media */}
                {editingWidget.type === 'social_media' && (
                  <div className="space-y-4 pt-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                      <div>
                        <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200 flex items-center space-x-1.5">
                          <Share2 className="w-3.5 h-3.5 text-pink-400" />
                          <span>Social Media & Contact Channels</span>
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Configure, edit, delete, or add your social links. WhatsApp phone number is set to <strong className="text-emerald-400 font-mono">+2347058016223</strong>.
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {(editingWidget.content?.socialItems?.length || 0)} channels
                        </span>
                      </div>
                    </div>

                    {/* Style format */}
                    <div className="flex items-center space-x-3 text-xs">
                      <span className="text-[11px] font-mono text-slate-400">Display Format:</span>
                      {(['buttons', 'icons', 'badges'] as const).map((style) => (
                        <label key={style} className="inline-flex items-center space-x-1.5 cursor-pointer text-slate-300 hover:text-white">
                          <input
                            type="radio"
                            name="socialStyle"
                            value={style}
                            checked={(editingWidget.content?.socialStyle || 'buttons') === style}
                            onChange={() => setEditingWidget({
                              ...editingWidget,
                              content: { ...editingWidget.content, socialStyle: style }
                            })}
                            className="text-rose-500 focus:ring-rose-500"
                          />
                          <span className="capitalize text-xs">{style}</span>
                        </label>
                      ))}
                    </div>

                    {/* Existing Social Media Items List */}
                    <div className="space-y-2.5">
                      {(editingWidget.content?.socialItems || []).map((item, idx) => {
                        const isWhatsapp = item.platform.toLowerCase().includes('whatsapp');
                        return (
                          <div 
                            key={item.id || idx}
                            className={`p-3 rounded-xl border transition-all ${
                              isWhatsapp 
                                ? 'bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/20' 
                                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                              {/* Platform Selector */}
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-mono text-slate-400 mb-1 flex items-center space-x-1">
                                  {isWhatsapp ? <MessageCircle className="w-3 h-3 text-emerald-400" /> : <Globe className="w-3 h-3 text-slate-400" />}
                                  <span>Platform</span>
                                </label>
                                <select
                                  value={item.platform}
                                  onChange={(e) => handleUpdateSocialItem(item.id, 'platform', e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
                                >
                                  <option value="whatsapp">WhatsApp</option>
                                  <option value="youtube">YouTube</option>
                                  <option value="twitter">Twitter / X</option>
                                  <option value="facebook">Facebook</option>
                                  <option value="linkedin">LinkedIn</option>
                                  <option value="instagram">Instagram</option>
                                  <option value="github">GitHub</option>
                                  <option value="telegram">Telegram</option>
                                  <option value="tiktok">TikTok</option>
                                  <option value="custom">Custom / Other</option>
                                </select>
                              </div>

                              {/* Label Field */}
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-mono text-slate-400 mb-1">Button Label</label>
                                <input
                                  type="text"
                                  value={item.label}
                                  onChange={(e) => handleUpdateSocialItem(item.id, 'label', e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
                                  placeholder="e.g. WhatsApp"
                                />
                              </div>

                              {/* URL / Phone Number Field */}
                              <div className="sm:col-span-5">
                                <label className="block text-[10px] font-mono text-slate-400 mb-1">
                                  {isWhatsapp ? (
                                    <span className="text-emerald-400 font-bold">WhatsApp Phone / Link (Active: +2347058016223)</span>
                                  ) : (
                                    <span>Target Link / URL</span>
                                  )}
                                </label>
                                <input
                                  type="text"
                                  value={item.url}
                                  onChange={(e) => handleUpdateSocialItem(item.id, 'url', e.target.value)}
                                  className={`w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border text-xs focus:outline-none font-mono ${
                                    isWhatsapp 
                                      ? 'border-emerald-500/60 text-emerald-400 font-bold focus:border-emerald-400 focus:ring-1 focus:ring-emerald-500' 
                                      : 'border-slate-700 text-slate-200 focus:border-rose-500'
                                  }`}
                                  placeholder={isWhatsapp ? '+2347058016223' : 'https://...'}
                                />
                              </div>

                              {/* Delete Action */}
                              <div className="sm:col-span-1 flex sm:justify-end items-end pt-1 sm:pt-0">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSocialItem(item.id)}
                                  title="Delete this social item"
                                  className="p-2 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700/60 hover:border-rose-500/30 cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {(editingWidget.content?.socialItems || []).length === 0 && (
                        <div className="p-4 rounded-xl bg-slate-900 border border-dashed border-slate-800 text-center text-slate-400 text-xs">
                          No social channels currently added. Use the form below to add WhatsApp or any other channel.
                        </div>
                      )}
                    </div>

                    {/* Add Social Channel / Link Card */}
                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
                          <Plus className="w-3.5 h-3.5 text-rose-500" />
                          <span>Add Social Channel / Link</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Platform</label>
                          <select
                            value={newSocialPlatform}
                            onChange={(e) => {
                              const p = e.target.value;
                              setNewSocialPlatform(p);
                              if (p === 'whatsapp') {
                                setNewSocialLabel('WhatsApp');
                                setNewSocialUrl('+2347058016223');
                              } else if (p === 'youtube') {
                                setNewSocialLabel('YouTube');
                                setNewSocialUrl('https://youtube.com/@tonygiststv');
                              } else if (p === 'twitter') {
                                setNewSocialLabel('Twitter / X');
                                setNewSocialUrl('https://twitter.com/tonygists1');
                              } else if (p === 'telegram') {
                                setNewSocialLabel('Telegram');
                                setNewSocialUrl('https://t.me/tonygists');
                              } else if (p === 'tiktok') {
                                setNewSocialLabel('TikTok');
                                setNewSocialUrl('https://tiktok.com/@tonygists');
                              } else if (p === 'facebook') {
                                setNewSocialLabel('Facebook');
                                setNewSocialUrl('https://facebook.com/tonygists');
                              } else if (p === 'linkedin') {
                                setNewSocialLabel('LinkedIn');
                                setNewSocialUrl('https://linkedin.com/in/tonygists');
                              } else if (p === 'instagram') {
                                setNewSocialLabel('Instagram');
                                setNewSocialUrl('https://instagram.com/tonygists');
                              } else if (p === 'github') {
                                setNewSocialLabel('GitHub');
                                setNewSocialUrl('https://github.com/tonygists');
                              } else {
                                setNewSocialLabel('Custom Link');
                                setNewSocialUrl('https://');
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
                          >
                            <option value="whatsapp">WhatsApp (+2347058016223)</option>
                            <option value="youtube">YouTube</option>
                            <option value="twitter">Twitter / X</option>
                            <option value="facebook">Facebook</option>
                            <option value="linkedin">LinkedIn</option>
                            <option value="instagram">Instagram</option>
                            <option value="github">GitHub</option>
                            <option value="telegram">Telegram</option>
                            <option value="tiktok">TikTok</option>
                            <option value="custom">Custom Link</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Label</label>
                          <input
                            type="text"
                            value={newSocialLabel}
                            onChange={(e) => setNewSocialLabel(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
                            placeholder="e.g. WhatsApp"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-mono text-slate-400 mb-1">Phone Number or URL</label>
                          <input
                            type="text"
                            value={newSocialUrl}
                            onChange={(e) => setNewSocialUrl(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500 font-mono"
                            placeholder="+2347058016223"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            onClick={() => handleAddSocialItem()}
                            className="w-full py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer transition-all shadow"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>

                      {/* Quick Preset Buttons */}
                      <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono text-slate-500 mr-1">Quick Add Presets:</span>
                        <button
                          type="button"
                          onClick={() => handleAddSocialItem('whatsapp', 'WhatsApp', '+2347058016223')}
                          className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-pointer transition-colors"
                        >
                          + WhatsApp (+2347058016223)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSocialItem('telegram', 'Telegram', 'https://t.me/tonygists')}
                          className="px-2 py-0.5 rounded text-[10px] bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 cursor-pointer transition-colors"
                        >
                          + Telegram
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSocialItem('tiktok', 'TikTok', 'https://tiktok.com/@tonygists')}
                          className="px-2 py-0.5 rounded text-[10px] bg-pink-500/10 hover:bg-pink-500/20 text-pink-400 border border-pink-500/30 cursor-pointer transition-colors"
                        >
                          + TikTok
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSocialItem('custom', 'Custom Link', 'https://')}
                          className="px-2 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer transition-colors"
                        >
                          + Custom Link
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Status Toggle */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div>
                  <span className="font-bold text-xs text-white">Enable this Gadget</span>
                  <p className="text-[11px] text-slate-400">When enabled, it will be visible on specified pages.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox"
                    checked={editingWidget.isActive ?? true}
                    onChange={(e) => setEditingWidget({ ...editingWidget, isActive: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600"></div>
                </label>
              </div>

              {/* Live Preview Inside Modal */}
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                  Live Gadget Preview
                </span>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 max-w-sm">
                  <GlobalSidebar 
                    pageType="general" 
                    customWidgets={[editingWidget as SidebarWidget]}
                  />
                </div>
              </div>

              {modalError && (
                <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/50 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-red-300">Could not save widget</p>
                    <p className="mt-0.5">{modalError}</p>
                  </div>
                </div>
              )}

              {pendingOverwriteConfirm && (
                <div className="p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/50 text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-amber-300">Confirm Replacing Existing HTML</p>
                    <p className="text-amber-200/90 mt-0.5">You modified existing HTML code in this widget. Confirm to overwrite and save permanently to the database.</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveWidget(undefined, true)}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? 'Saving...' : 'Confirm & Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingOverwriteConfirm(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Keep Editing
                    </button>
                  </div>
                </div>
              )}

              {/* Modal Actions (Fixed at bottom) */}
              <div className="sticky bottom-0 bg-slate-900/95 backdrop-blur-md -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-4 sm:p-5 border-t border-slate-800 flex items-center justify-between sm:justify-end gap-3 z-20 rounded-b-2xl shadow-xl">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 cursor-pointer transition-all disabled:opacity-50 flex items-center space-x-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSaving ? 'Saving Gadget...' : 'Save & Publish Gadget'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center space-x-2">
                <Settings className="w-5 h-5 text-rose-500" />
                <h3 className="font-display font-bold text-base text-white">Global Sidebar Settings</h3>
              </div>
              <button 
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Sticky Sidebar (disabled on live site to keep sidebar stationary) */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div>
                  <span className="font-bold text-xs text-white">Sidebar Scrolling Mode</span>
                  <p className="text-[11px] text-slate-400">Stationary normal flow is active so the sidebar never auto-scrolls or moves on its own.</p>
                </div>
                <input 
                  type="checkbox"
                  checked={false}
                  disabled
                  onChange={(e) => setSettings({ ...settings, stickySidebar: e.target.checked })}
                  className="rounded text-rose-600 focus:ring-rose-500 w-5 h-5 opacity-50 cursor-not-allowed"
                />
              </div>

              {/* Mobile Placement */}
              <div className="space-y-1.5">
                <label className="block text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                  Mobile Stacking Position
                </label>
                <p className="text-[11px] text-slate-400 mb-2">
                  On mobile devices, widgets stack seamlessly. Recommended Blogger style is below the main story content.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, mobilePlacement: 'bottom' })}
                    className={`p-3 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                      settings.mobilePlacement === 'bottom'
                        ? 'bg-rose-500/10 border-rose-500 text-rose-400'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Below Main Content (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, mobilePlacement: 'top' })}
                    className={`p-3 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                      settings.mobilePlacement === 'top'
                        ? 'bg-rose-500/10 border-rose-500 text-rose-400'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Above Main Content
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSettings}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
