import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Star, Save, ShieldCheck, User, CreditCard, Download, Settings, FileText, Layers,
  Plus, Edit2, Trash2, Check, Copy, RefreshCw, Upload, FileLock, Mail, Send,
  MessageSquare, ChevronRight, ChevronLeft, CheckCircle, LayoutGrid, Eye, HelpCircle, Phone, 
  Megaphone, FolderPlus, ListFilter, AlertTriangle, LogIn, Users, Activity,
  ExternalLink, Briefcase, X, Film, Image as ImageIcon, Play, Code, Sparkles, Zap, Award, Globe,
  Facebook, Instagram, Twitter, Linkedin, Youtube, Share2, Search, Smartphone,
  RotateCcw, Terminal, ChevronDown, ChevronUp, Loader2, StopCircle, Clock,
  HeartHandshake, Heart, CheckCircle2, CheckSquare, Square, MinusSquare, FileEdit, UserCheck, Layout, Monitor,
  Database, FolderKanban, Bot, Reply, ShieldAlert, Wand2, CalendarClock, Sun, Moon, GraduationCap
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { CommunityGuidelineSection } from '../../types';
import { 
  BlogPost, Comment, TechService, TechProduct, PortfolioItem, 
  Order, Inquiry, Subscriber, SiteSettings, AdPlacement, AboutMember,
  CustomHtmlSnippet, Certification, ContactHub, Testimonial, DownloadItem,
  InfoPage, SiteUser, SubscriberCategoryPreferences,
  SitePage, PageAuditLog,
  GallerySection, GalleryImage, GalleryUploadSettings,
  GenerationJob, GenerationJobItem, GenerationJobLog,
  NewsletterDraft, SentNewsletter,
  BlogCategory, CommentModerationSettings, EditorialPersona, AvatarDesignVariant
} from '../../types';
import {
  fetchCommunityGuidelines, saveCommunityGuidelineSection, deleteCommunityGuidelineSection, resetCommunityGuidelinesToDefault, DEFAULT_COMMUNITY_GUIDELINES,
  fetchBlogPosts, saveBlogPost, deleteBlogPost,
  bulkUpdateBlogPostStatus, bulkDeleteBlogPosts, updateBlogPostPublishStatus,
  isBlogspotPost, deleteAllBlogspotPosts, draftAllBlogspotPosts, publishAllBlogspotPosts,
  fetchComments, fetchAdminComments, approveComment, hideComment, deleteComment,
  fetchServices, saveService, deleteService,
  fetchProducts, saveProduct, deleteProduct,
  fetchPortfolio, savePortfolioItem, deletePortfolioItem,
  fetchInquiries, updateInquiryStatus, deleteInquiry, saveInquiry,
  fetchSubscribers, deleteSubscriber, resubscribeSubscriber, fetchAllOrders, updateOrderStatus,
  fetchUserOrders, fetchSiteSettings, updateSiteSettings, fetchAds, updateAdPlacement, deleteAdPlacement,
  fetchAboutMembers, saveAboutMember, deleteAboutMember, seedDefaultAboutMembers, DEFAULT_ABOUT_MEMBERS,
  fetchHtmlSnippets, saveHtmlSnippet, toggleHtmlSnippetStatus, deleteHtmlSnippet, subscribeToHtmlSnippets, HtmlSnippetSaveError,
  fetchCertifications, saveCertification, deleteCertification,
  fetchContactHubs, saveContactHub, deleteContactHub, seedDefaultContactHubs, DEFAULT_CONTACT_HUBS,
  fetchTestimonials, saveTestimonial, deleteTestimonial,
  fetchDownloads, saveDownload, deleteDownload,
  fetchInfoPages, saveInfoPage, deleteInfoPage,
  fetchAllUsers, updateUserRecord, deleteUserRecord,
  fetchSitePages, updateSitePageStatus, saveSitePage, deleteSitePage, subscribeToSitePages, fetchPageAuditLogs, subscribeToPageAuditLogs,
  subscribeToBlogPosts, subscribeToComments, subscribeToServices, subscribeToProducts, subscribeToAds, subscribeToDownloads, subscribeToSiteSettings,
  subscribeToSubscribers,
  SAMPLE_INQUIRIES,
  safeFormatDate, safeFormatDateTime,
  fetchGallerySections, fetchGalleryImages, createGallerySection,
  updateGallerySection, deleteGallerySection, createGalleryImage,
  updateGalleryImage, deleteGalleryImage, fetchGalleryUploadSettings,
  updateGalleryUploadSettings,
  generateSeoSlug, sanitizeSlug, migrateExistingPostSlugs,
  getNewsletterSubscriberCount, formatSubscriberCount,
  fetchNewsletterDrafts, saveNewsletterDraft, deleteNewsletterDraft,
  fetchNewsletterBatchState, startNewsletterBatchJob, deriveCampaignKey, parseRangeInput,
  unsubscribeSubscriber, fetchApiWithWorkerFallback,
  getAdminAuthHeaders, fetchAdminApi, fetchNewsletterBroadcastHistory as fetchBroadcastHistory, fetchNewsletterBroadcastDetail as fetchBroadcastById,
  fetchEducationNewsletterSubscribers,
  isEditorialComment, isRealVisitorComment, isCommentPublished, isCommentPendingModeration, commentBelongsToPost, emitCommentsUpdated,
  AVATAR_DESIGN_VARIANTS, AVATAR_COLOR_PALETTES, DEFAULT_EDITORIAL_PERSONAS,
  resolvePersonaForComment, sanitizePersonaPool, fetchEditorialPersonas, saveEditorialPersonas
} from '../../lib/db';
import {
  BLOCKED_UNSUBSCRIBED_WARNING,
  buildCombinedSuppressionSet,
  parseSpecificEmailList,
} from '../../lib/newsletterHelpers';
import {
  filterEducationSubscribers,
  type EducationSubscriberCandidate,
} from '../../lib/newsletterEducation';
import { renderNewsletterEmailHtml, stripHtmlToPlainText } from '../../lib/newsletterScheduling';
import {
  NewsletterEmailImageItem,
  validateNewsletterImageFile,
  uploadNewsletterImageAsset,
  normalizePersistedEmailImages,
  serializeEmailImagesForPayload,
  removeEmailImageReferencesFromHtml,
  formatNewsletterImageSize,
} from '../../lib/newsletterImageHelper';
import { getSafeGalleryImageUrl, handleImageErrorFallback, compressImageFile } from '../../lib/imageFallback';
import { parseBloggerXML, BloggerImportResult } from '../../lib/bloggerImporter';
import JSZip from 'jszip';
import { LiveChatAdminSection } from '../LiveChatAdminSection';
import { GlobalSocialLinksManager } from '../admin/GlobalSocialLinksManager';
import { BrandCardSocialLinksEditor } from '../admin/BrandCardSocialLinksEditor';
import { NewsletterSubscribersSection } from '../admin/NewsletterSubscribersSection';
import { NewsletterSchedulingSection } from '../admin/NewsletterSchedulingSection';
import { NewsletterBatchSection } from './admin/NewsletterBatchSection';
import { BroadcastProgressPanel, BroadcastJob } from '../admin/BroadcastProgressPanel';
import { RichTextNewsletterEditor } from '../admin/RichTextNewsletterEditor';
import { CenteredViewportModal } from '../common/CenteredViewportModal';

import { AdvertAdminView } from './AdvertAdminView';
import { BloggerImportAdminSection } from './BloggerImportAdminSection';
import { BloggerPostManager } from './admin/BloggerPostManager';
import { SidebarAdminSection } from './admin/SidebarAdminSection';
import { PostTemplateSettings } from './admin/PostTemplateSettings';
import { DonationsPaymentManager } from './admin/DonationsPaymentManager';
import { BrandCardsAdminSection } from './admin/BrandCardsAdminSection';
import { TestimonialsAdminSection } from './admin/TestimonialsAdminSection';
import { PortfolioAdminSection } from './admin/PortfolioAdminSection';
import { CertificationsAdminSection } from './admin/CertificationsAdminSection';
import { GalleryPicturesAdminSection } from './admin/GalleryPicturesAdminSection';
import { DownloadsAdminSection } from './admin/DownloadsAdminSection';
import { AboutUsAdminSection } from './admin/AboutUsAdminSection';
import { GlobalSettingsAdminSection } from './admin/GlobalSettingsAdminSection';
import { CopyrightAdminSection } from './admin/CopyrightAdminSection';
import { NewsletterSentAdminSection } from './admin/NewsletterSentAdminSection';
import { ProductionDatabaseDiagnostic } from './admin/ProductionDatabaseDiagnostic';
import { AiBlogGeneratorModal } from './admin/AiBlogGeneratorModal';
import { CountdownManagerSection } from './admin/CountdownManagerSection';
import { PopupManagementSection } from './admin/PopupManagementSection';
import { MfmCertificatesAdminSection } from './admin/MfmCertificatesAdminSection';
import { MASTER_BLOG_CATEGORIES, DEFAULT_COMMENT_MODERATION_SETTINGS } from '../../lib/blogAutomation';
import { isSuperAdmin } from '../../lib/copyrightDb';
import { FALLBACK_SERVICES, FALLBACK_PRODUCTS, FALLBACK_PORTFOLIO, FALLBACK_POSTS } from '../../data/mockData';
import { SafeHtmlEmbedRenderer } from '../common/SafeHtmlEmbedRenderer';
import { AdminLoginPortal } from '../admin/AdminLoginPortal';
import { DashboardGreetingCard } from '../dashboard/DashboardGreetingCard';
import { PersonaAvatar } from '../common/PersonaAvatar';

function htmlToNormalText(html: string): string {
  if (!html) return '';
  // If the HTML contains third-party embeds, widgets, badges, iframes, scripts, or custom markup,
  // preserve the original HTML markup completely without stripping or converting to markdown
  if (
    html.includes('<iframe') ||
    html.includes('<script') ||
    html.includes('data-share-badge-id') ||
    html.includes('data-iframe-') ||
    html.includes('<ins class="adsbygoogle"') ||
    html.includes('<audio') ||
    html.includes('<video') ||
    html.includes('<table') ||
    html.includes('<blockquote') ||
    html.includes('<form')
  ) {
    return html;
  }

  let txt = html;

  // Replace warning banner first
  txt = txt.replace(/<div class="bg-amber-500\/10 border-l-4 border-amber-500 p-4 rounded-r-xl text-xs text-amber-800 dark:text-amber-400 mb-4">\s*<strong>(.*?)<\/strong>\s*(.*?)\s*<\/div>/g, '> **$1** $2');

  // Replace headings
  txt = txt.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/g, '### $1\n');

  // Replace lists
  txt = txt.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/g, (match, p1) => {
    return p1.replace(/<li[^>]*>([\s\S]*?)<\/li>/g, (m, liContent) => {
      let cleanedLi = liContent.replace(/<strong>(.*?)<\/strong>/g, '**$1**').trim();
      return `* ${cleanedLi}\n`;
    });
  });

  // Replace standard list items if some are left outside <ul>
  txt = txt.replace(/<li[^>]*>([\s\S]*?)<\/li>/g, '* $1\n');

  // Replace paragraphs
  txt = txt.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, '$1\n\n');

  // Replace strong/bold
  txt = txt.replace(/<strong>(.*?)<\/strong>/g, '**$1**');

  // Clean up excessive newlines
  txt = txt.replace(/\n{3,}/g, '\n\n');

  return txt.trim();
}

function normalTextToHtml(text: string): string {
  if (!text) return '';
  const trimmed = text.trim();
  // If the string contains HTML markup anywhere (e.g. <div, <p, <iframe, <script, etc.), preserve it directly
  if (/<(\/?[a-zA-Z0-9_-]+)[^>]*>/i.test(trimmed)) {
    return text;
  }
  const lines = text.split('\n');
  let htmlResult: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) {
      if (inList) {
        htmlResult.push('</ul>');
        inList = false;
      }
      continue;
    }

    // Process inline bold formatting **text**
    line = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // Blockquote / warning banner
    if (line.startsWith('> ')) {
      if (inList) {
        htmlResult.push('</ul>');
        inList = false;
      }
      let inner = line.substring(2).trim();
      let strongMatch = inner.match(/^<strong>(.*?)<\/strong>(.*)$/);
      if (strongMatch) {
        htmlResult.push(`<div class="bg-amber-500/10 border-l-4 border-amber-500 p-4 rounded-r-xl text-xs text-amber-800 dark:text-amber-400 mb-4">\n  <strong>${strongMatch[1]}</strong>${strongMatch[2]}\n</div>`);
      } else {
        htmlResult.push(`<div class="bg-amber-500/10 border-l-4 border-amber-500 p-4 rounded-r-xl text-xs text-amber-800 dark:text-amber-400 mb-4">\n  ${inner}\n</div>`);
      }
      continue;
    }

    // Headings
    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      if (inList) {
        htmlResult.push('</ul>');
        inList = false;
      }
      const title = line.replace(/^#+\s+/, '');
      htmlResult.push(`<h3 class="font-display font-bold text-base text-slate-900 dark:text-white mt-4 mb-2">${title}</h3>`);
      continue;
    }

    // List items
    if (line.startsWith('* ') || line.startsWith('- ')) {
      if (!inList) {
        htmlResult.push('<ul class="list-disc pl-5 space-y-1">');
        inList = true;
      }
      const itemText = line.substring(2).trim();
      htmlResult.push(`  <li>${itemText}</li>`);
      continue;
    }

    // If it's a regular line
    if (inList) {
      htmlResult.push('</ul>');
      inList = false;
    }
    htmlResult.push(`<p>${line}</p>`);
  }

  if (inList) {
    htmlResult.push('</ul>');
  }

  return htmlResult.join('\n');
}

interface DashboardViewProps {
  user: FirebaseUser | null;
  isAdmin: boolean;
  authChecking?: boolean;
  onLogin: () => void;
  onAuthSuccess?: (user: FirebaseUser, isAdmin: boolean) => void;
  onLogout: () => void;
  isDarkMode: boolean;
  setTab?: (tab: string, itemId?: string | null, postId?: string | null) => void;
  setSelectedPostId?: (id: string | null) => void;
  onSettingsSaved?: () => void;
  siteSettings?: SiteSettings | null;
}

type AdminSection = 
  | 'overview' | 'd1_diagnostic' | 'copyright_registration' | 'newsletter_sent' | 'page_management' | 'users' | 'advert_bookings' | 'live_chat' | 'blogger_import' | 'blogs' | 'blog_posts'
  | 'sidebar_manager'
  | 'services' | 'products' | 'portfolio' | 'specialists'
  | 'comments' | 'inquiries' | 'subscribers' | 'newsletter_batch' | 'newsletter_scheduling'
  | 'ads' | 'settings' | 'about_us_manager' | 'post_template'
  | 'html_snippets' | 'google_analytics' | 'certifications' | 'mfm_certificates' | 'contact_hubs' | 'testimonials' | 'downloads' | 'seo_resources' | 'info_hub' | 'community_guidelines' | 'gallery_pictures' | 'donations_payment' | 'countdown_manager' | 'popup_management';

const toInputDateString = (timestamp: any): string => {
  if (!timestamp) return '';
  let d: Date;
  if (typeof timestamp.toDate === 'function') {
    d = timestamp.toDate();
  } else if (timestamp.seconds !== undefined) {
    d = new Date(timestamp.seconds * 1000);
  } else {
    d = new Date(timestamp);
  }
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  isAdmin,
  authChecking = false,
  onLogin,
  onAuthSuccess,
  onLogout,
  isDarkMode,
  setTab,
  setSelectedPostId,
  onSettingsSaved,
  siteSettings
}) => {
  // Wait for Firebase Authentication session restoration before deciding whether to render the login portal
  if (authChecking) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4">
        <div className={`w-full max-w-md rounded-3xl p-8 text-center border shadow-2xl ${
          isDarkMode
            ? 'bg-[#121826] border-slate-800 text-slate-100 shadow-slate-950/70'
            : 'bg-white border-slate-200 text-slate-900 shadow-slate-200/60'
        }`}>
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 via-purple-600 to-blue-600 flex items-center justify-center mx-auto mb-5 shadow-lg shadow-rose-600/20">
            <div className="w-6 h-6 rounded-full border-2 border-white/40 border-t-white animate-spin" />
          </div>
          <h2 className="text-lg font-bold font-display tracking-tight mb-1.5">
            Verifying Administrator Session...
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Restoring your secure Google authentication status.
          </p>
        </div>
      </div>
    );
  }

  // If no user is authenticated, render the dedicated Admin Login Portal
  if (!user) {
    return (
      <AdminLoginPortal 
        user={null}
        isAdmin={false}
        isDarkMode={isDarkMode}
        onLoginSuccess={(loggedInUser, adminStatus) => {
          if (onAuthSuccess) onAuthSuccess(loggedInUser, adminStatus);
          if (onSettingsSaved) onSettingsSaved();
        }}
        onNavigateHome={() => setTab?.('home')}
      />
    );
  }

  // If user is authenticated with Google but NOT an authorized administrator, render Access Denied Screen
  if (!isAdmin) {
    return (
      <AdminLoginPortal 
        user={user}
        isAdmin={false}
        isDarkMode={isDarkMode}
        onLoginSuccess={(loggedInUser, adminStatus) => {
          if (onAuthSuccess) onAuthSuccess(loggedInUser, adminStatus);
          if (onSettingsSaved) onSettingsSaved();
        }}
        onNavigateHome={() => setTab?.('home')}
      />
    );
  }

  return (
    <div className={`py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      <AdminDashboard 
        user={user} 
        onLogout={onLogout} 
        isDarkMode={isDarkMode} 
        setTab={setTab} 
        setSelectedPostId={setSelectedPostId} 
        onSettingsSaved={onSettingsSaved}
        initialSiteSettings={siteSettings}
      />
    </div>
  );
};


// ==========================================
// A. CLIENT DASHBOARD LAYOUT (Normal Google Users)
// ==========================================

const ClientDashboard: React.FC<{ user: FirebaseUser, onLogout: () => void, isDarkMode: boolean }> = ({
  user,
  onLogout,
  isDarkMode
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [profilePhone, setProfilePhone] = useState(() => localStorage.getItem(`profile_phone_${user.uid}`) || '');
  const [profileLocation, setProfileLocation] = useState(() => localStorage.getItem(`profile_loc_${user.uid}`) || '');
  const [profileUpdatedMessage, setProfileUpdatedMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadClientInfo() {
      try {
        const uOrders = await fetchUserOrders(user.uid);
        setOrders(uOrders);
      } catch (err) {
        console.error("Could not load user transactions history:", err);
      } finally {
        setIsLoading(false);
      }
    }
    loadClientInfo();
  }, [user]);

  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(`profile_phone_${user.uid}`, profilePhone);
    localStorage.setItem(`profile_loc_${user.uid}`, profileLocation);
    setProfileUpdatedMessage("Your personal coordinator profile has been updated locally.");
    setTimeout(() => setProfileUpdatedMessage(''), 4000);
  };

  return (
    <div className="space-y-10 animate-fadeIn">
      <DashboardGreetingCard user={user} />

      {/* Client account summary bar */}
      <div className="flex flex-col md:flex-row items-center justify-between bg-slate-950/20 dark:bg-white/5 border border-slate-805 dark:border-white/10 p-6 rounded-2xl gap-4">
        <div className="flex items-center space-x-3 text-left">
          {user.photoURL && <img referrerPolicy="no-referrer" className="w-12 h-12 rounded-xl object-cover border border-purple-500" src={user.photoURL} alt="photo" />}
          <div>
            <h2 className="font-display font-medium text-lg text-white">Account Workspace</h2>
            <p className="text-xs text-slate-400 leading-none">Access license downloads and track pending payments &mdash; <span className="font-mono text-xs font-bold text-slate-300">{user.email}</span></p>
          </div>
        </div>
        <button 
          onClick={onLogout}
          className="text-xs font-mono font-bold bg-slate-900 border border-slate-800 text-slate-300 hover:bg-rose-600 hover:text-white px-4 py-2.5 rounded-xl transition-all"
        >
          LOG OUT ACCOUNT
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start text-xs">
        
        {/* Left column: Orders Tracking list */}
        <div className="lg:col-span-2 space-y-6">
          <h3 className="font-display font-bold text-lg text-left flex items-center space-x-2">
            <CreditCard className="w-5 h-5 text-rose-500" />
            <span>Purchased Scripts & Licenses ({orders.length})</span>
          </h3>

          {isLoading ? (
            <div className="text-left font-mono py-12 text-slate-500">Querying transactions folders...</div>
          ) : orders.length > 0 ? (
            <div className="space-y-4">
              {orders.map(o => (
                <div key={o.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-850 flex flex-col md:flex-row md:items-center md:justify-between text-left gap-4">
                  <div className="space-y-1.5">
                    <p className="font-mono text-[9px] uppercase tracking-widest text-slate-500">LICENSE ID: {o.id}</p>
                    <h4 className="font-display font-semibold text-white text-sm">{o.productTitle}</h4>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-rose-400 font-bold">Cost: {o.price}</span>
                      <span className="text-slate-500">|</span>
                      <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                        o.paymentStatus === 'completed' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                      }`}>
                        STATUS: {o.paymentStatus.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* direct file download action */}
                  <div>
                    {o.paymentStatus === 'completed' ? (
                      <a 
                        href={o.downloadUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl flex items-center space-x-1.5 justify-center w-full md:w-auto"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Script Package</span>
                      </a>
                    ) : (
                      <div className="p-2 border border-amber-500/20 bg-amber-500/5 text-slate-400 rounded-lg text-[11px] leading-snug">
                        Awaiting manual payments confirmation. Airtime or Bank wire to Wema bank.
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-slate-950 border border-slate-850 text-center space-y-3">
              <p className="text-slate-500">You haven't initiated any product license purchases yet.</p>
              <p className="text-[11px] text-slate-500">Standalone CBT testing suites, scratch pins result viewers, telecommunications VTU scripts codes are available in our Tech store directory.</p>
            </div>
          )}
        </div>

        {/* Right column: Update profile details locally */}
        <div className="space-y-4 bg-slate-950 border border-slate-850 rounded-2xl p-6 text-left">
          <div className="flex items-center space-x-2 border-b border-slate-850 pb-3">
            <User className="w-4 h-4 text-rose-500" />
            <h4 className="font-display font-semibold text-sm text-white">Local Coordinator Panel</h4>
          </div>

          <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs font-semibold">
            <div className="space-y-1">
              <label className="text-slate-500 block">WhatsApp Phone Number</label>
              <input 
                type="text" 
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="+234 (0) 81..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
              />
            </div>
            
            <div className="space-y-1">
              <label className="text-slate-500 block">Residential Location State</label>
              <input 
                type="text" 
                value={profileLocation}
                onChange={(e) => setProfileLocation(e.target.value)}
                placeholder="e.g. Lagos City, Nigeria"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
              />
            </div>

            <button 
              type="submit" 
              className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-lg active:scale-95 transition-all cursor-pointer"
            >
              Update Coordinator Profile
            </button>
            {profileUpdatedMessage && (
              <p className="text-emerald-400 text-center text-[10px] font-semibold animate-pulse">{profileUpdatedMessage}</p>
            )}
          </form>
        </div>

      </div>

    </div>
  );
};


// ==========================================
// B. ADMIN DASHBOARD LAYOUT (Only tonygists@gmail.com)
// ==========================================

const AdminDashboard: React.FC<{ 
  user: FirebaseUser, 
  onLogout: () => void, 
  isDarkMode: boolean,
  setTab?: (tab: string, itemId?: string | null, postId?: string | null) => void,
  setSelectedPostId?: (id: string | null) => void,
  onSettingsSaved?: () => void,
  initialSiteSettings?: SiteSettings | null
}> = ({
  user,
  onLogout,
  isDarkMode,
  setTab,
  setSelectedPostId,
  onSettingsSaved,
  initialSiteSettings
}) => {
  const [activeAdminSection, setActiveAdminSection] = useState<AdminSection>('overview');

  // Search & Filter States for Specialists & Info Pages
  const [specialistsSearch, setSpecialistsSearch] = useState('');
  const [specialistsStatusFilter, setSpecialistsStatusFilter] = useState('All');
  const [policySearch, setPolicySearch] = useState('');
  const [policyCategoryFilter, setPolicyCategoryFilter] = useState('All');
  const [policyStatusFilter, setPolicyStatusFilter] = useState('All');
  // HTML Snippets Search & Tab States
  const [htmlSearchInput, setHtmlSearchInput] = useState('');
  const [htmlSearchQuery, setHtmlSearchQuery] = useState('');
  const [htmlSectionTab, setHtmlSectionTab] = useState<'snippets' | 'adsense_audit'>('snippets');
  const [htmlPreviewMode, setHtmlPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [htmlPreviewKey, setHtmlPreviewKey] = useState<number>(0);

  // URL routing synchronization effect for Admin Portal
  useEffect(() => {
    const syncAdminSectionFromUrl = () => {
      const path = window.location.pathname.toLowerCase();
      if (path.includes('/specialists') || path.includes('/technical-team-specialists')) {
        setActiveAdminSection('specialists');
      } else if (path.includes('/sidebar') || path.includes('/widgets') || path.includes('/gadgets')) {
        setActiveAdminSection('sidebar_manager');
      } else if (path.includes('/donations') || path.includes('/payment') || path.includes('/donation')) {
        setActiveAdminSection('donations_payment');
      } else if (path.includes('/policies') || path.includes('/info_hub') || path.includes('/info-hub') || path.includes('/policy')) {
        setActiveAdminSection('info_hub');
      } else if (path.includes('/blog-posts') || path.includes('/blogger-posts') || path.includes('/blog_posts')) {
        setActiveAdminSection('blog_posts');
      } else if (path.includes('/newsletter-scheduling') || path.includes('/newsletter_scheduling') || path.includes('/newsletter-scheduler')) {
        setActiveAdminSection('newsletter_scheduling');
      } else if (path.includes('/newsletter-sent') || path.includes('/newsletter_sent') || path.includes('/sent-newsletters')) {
        setActiveAdminSection('newsletter_sent');
      } else if (path.includes('/copyright') || path.includes('/copyright-registration')) {
        setActiveAdminSection('copyright_registration');
      } else if (path.includes('/countdown')) {
        setActiveAdminSection('countdown_manager');
      } else if (path.includes('/popup-management') || path.includes('/popups') || path.includes('/popup_management')) {
        setActiveAdminSection('popup_management');
      } else if (path.includes('/mfm-certificates') || path.includes('/mfm_certificates')) {
        setActiveAdminSection('mfm_certificates');
      } else if (path.startsWith('/admin/') || path.startsWith('/dashboard/')) {
        const seg = path.split('/')[2];
        if (seg) {
          const knownSections: AdminSection[] = [
            'overview', 'copyright_registration', 'mfm_certificates', 'newsletter_sent', 'newsletter_scheduling', 'newsletter_batch', 'page_management', 'users', 'advert_bookings', 'live_chat', 'blogger_import', 'blog_posts', 'blogs', 
            'sidebar_manager', 'countdown_manager', 'popup_management',
            'services', 'products', 'portfolio', 'specialists', 'comments', 'inquiries', 
            'subscribers', 'ads', 'settings', 'about_us_manager',
            'html_snippets', 'google_analytics', 'certifications', 'contact_hubs', 'testimonials', 
            'downloads', 'seo_resources', 'info_hub', 'gallery_pictures', 'donations_payment'
          ];
          if (knownSections.includes(seg as AdminSection)) {
            setActiveAdminSection(seg as AdminSection);
          }
        }
      }
    };

    syncAdminSectionFromUrl();
    window.addEventListener('popstate', syncAdminSectionFromUrl);
    return () => window.removeEventListener('popstate', syncAdminSectionFromUrl);
  }, []);

  const handleSelectAdminSection = (sec: AdminSection) => {
    setActiveAdminSection(sec);
    let url = `/admin/${sec}`;
    if (sec === 'sidebar_manager') url = '/admin/sidebar';
    if (sec === 'countdown_manager') url = '/admin/countdown';
    if (sec === 'popup_management') url = '/admin/popup-management';
    if (sec === 'mfm_certificates') url = '/admin/mfm-certificates';
    if (sec === 'specialists') url = '/admin/specialists';
    if (sec === 'info_hub') url = '/admin/policies';
    if (sec === 'newsletter_sent') url = '/admin/newsletter-sent';
    if (sec === 'newsletter_scheduling') url = '/admin/newsletter-scheduling';
    if (sec === 'copyright_registration') url = '/admin/copyright';
    window.history.pushState(null, '', url);
  };

  // Loaded database entities states
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentSearchQuery, setCommentSearchQuery] = useState('');
  const [commentPostFilter, setCommentPostFilter] = useState<string>('all');
  const [commentStatusFilter, setCommentStatusFilter] = useState<'all' | 'visitor' | 'editorial' | 'unread' | 'approved' | 'pending' | 'spam' | 'hidden' | 'sample'>('all');
  const [selectedCommentIds, setSelectedCommentIds] = useState<Set<string>>(new Set());
  const [commentSettings, setCommentSettings] = useState<CommentModerationSettings>(DEFAULT_COMMENT_MODERATION_SETTINGS);
  const [showCommentSettings, setShowCommentSettings] = useState(false);
  const [commentSpamScanning, setCommentSpamScanning] = useState(false);
  const [replyingCommentId, setReplyingCommentId] = useState<string | null>(null);
  const [replyDraftText, setReplyDraftText] = useState('');
  const [aiReplyTone, setAiReplyTone] = useState<'professional' | 'helpful' | 'friendly'>('professional');
  const [isSuggestingReply, setIsSuggestingReply] = useState(false);
  const [editorialRegenPostId, setEditorialRegenPostId] = useState<string>('');
  const [generateCommentCount, setGenerateCommentCount] = useState<number>(3);
  const [generateFocusTopic, setGenerateFocusTopic] = useState<string>('');
  const [isGeneratingNewComments, setIsGeneratingNewComments] = useState(false);
  const [isRegeneratingStarters, setIsRegeneratingStarters] = useState(false);
  const [isEnsuringAllStarters, setIsEnsuringAllStarters] = useState(false);
  const [isSavingDiscussionRules, setIsSavingDiscussionRules] = useState(false);
  const [commentActionNotice, setCommentActionNotice] = useState<string | null>(null);
  const [editorialPersonas, setEditorialPersonas] = useState<EditorialPersona[]>(DEFAULT_EDITORIAL_PERSONAS);
  const [showPersonasManager, setShowPersonasManager] = useState(false);
  const [newPersonaName, setNewPersonaName] = useState('');
  const [newPersonaDesign, setNewPersonaDesign] = useState<AvatarDesignVariant>('monogram-prism');
  const [newPersonaPaletteId, setNewPersonaPaletteId] = useState<string>(AVATAR_COLOR_PALETTES[0].id);
  const [isSavingPersonas, setIsSavingPersonas] = useState(false);
  const [services, setServices] = useState<TechService[]>([]);
  const [products, setProducts] = useState<TechProduct[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [members, setMembers] = useState<AboutMember[]>([]);
  const [deletingMemberId, setDeletingMemberId] = useState<string | null>(null);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [subscribersError, setSubscribersError] = useState<string | null>(null);
  const [isLoadingSubscribers, setIsLoadingSubscribers] = useState<boolean>(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [siteUsers, setSiteUsers] = useState<SiteUser[]>([]);

  // Page Management state & effects
  const [sitePagesList, setSitePagesList] = useState<SitePage[]>([]);
  const [pageAuditLogs, setPageAuditLogs] = useState<PageAuditLog[]>([]);
  const [pageConfirmModal, setPageConfirmModal] = useState<{ open: boolean; pageId: string; pageName: string; targetPublish: boolean } | null>(null);
  const [bulkConfirmModal, setBulkConfirmModal] = useState<'publish_all' | 'unpublish_all' | null>(null);
  const [isPageModalOpen, setIsPageModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<Partial<SitePage> | null>(null);
  const [pageSearchTerm, setPageSearchTerm] = useState('');
  const [pageTypeFilter, setPageTypeFilter] = useState<'all' | 'system' | 'external' | 'custom'>('all');
  const [pageStatusFilter, setPageStatusFilter] = useState<'all' | 'published' | 'unpublished'>('all');
  const [isSavingPage, setIsSavingPage] = useState(false);
  const [isUploadingPageCover, setIsUploadingPageCover] = useState(false);
  const [pageFormError, setPageFormError] = useState<string | null>(null);
  const [pageFormSuccess, setPageFormSuccess] = useState<string | null>(null);
  const [copiedPageSlug, setCopiedPageSlug] = useState<string | null>(null);

  // Gallery Pictures states
  const [gallerySections, setGallerySections] = useState<GallerySection[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [galleryUploadSettings, setGalleryUploadSettings] = useState<GalleryUploadSettings>({
    id: 'default',
    userUploadsEnabled: false,
    moderationRequired: true,
    updatedAt: ''
  });
  const [selectedGallerySectionId, setSelectedGallerySectionId] = useState<string | null>(null);
  const [isGallerySectionModalOpen, setIsGallerySectionModalOpen] = useState(false);
  const [isGalleryImageModalOpen, setIsGalleryImageModalOpen] = useState(false);
  const [stagedModalImages, setStagedModalImages] = useState<Array<{ imageUrl: string; originalFilename?: string; caption: string; displayOrder: number }>>([]);
  const [isUploadingModalImages, setIsUploadingModalImages] = useState(false);
  
  // Modals editing entities
  const [editingGallerySection, setEditingGallerySection] = useState<Partial<GallerySection> | null>(null);
  const [editingGalleryImage, setEditingGalleryImage] = useState<Partial<GalleryImage> | null>(null);
  const [isGalleryLoading, setIsGalleryLoading] = useState(false);
  const [gallerySubTab, setGallerySubTab] = useState<'sections' | 'submissions' | 'settings'>('sections');

  // Donations / Payment Management state
  const [donationSaveStatus, setDonationSaveStatus] = useState<string>('');
  const [donationError, setDonationError] = useState<string>('');
  const [isSavingDonation, setIsSavingDonation] = useState<boolean>(false);

  const loadGalleryDashboardData = async () => {
    setIsGalleryLoading(true);
    try {
      const [sects, imgs, setts] = await Promise.all([
        fetchGallerySections({ includeAll: true, bypassCache: true }),
        fetchGalleryImages(undefined, undefined, 0, { includeAll: true, bypassCache: true }),
        fetchGalleryUploadSettings()
      ]);
      setGallerySections(sects);
      setGalleryImages(imgs);
      setGalleryUploadSettings(setts);
    } catch (e) {
      console.error(e);
    } finally {
      setIsGalleryLoading(false);
    }
  };

  useEffect(() => {
    if (activeAdminSection === 'gallery_pictures') {
      loadGalleryDashboardData();
    }
  }, [activeAdminSection]);

  const handleOpenCreateSection = () => {
    setEditingGallerySection({
      title: '',
      slug: '',
      description: '',
      category: 'Events',
      coverImage: '',
      displayStyle: 'grid',
      displayOrder: (gallerySections?.length || 0) + 10,
      featured: false,
      featuredOrder: (gallerySections?.length || 0) + 10,
      status: 'published'
    });
    setStagedModalImages([]);
    setIsGallerySectionModalOpen(true);
  };

  const handleOpenEditSection = (sec: GallerySection) => {
    setEditingGallerySection(sec);
    setStagedModalImages([]);
    setIsGallerySectionModalOpen(true);
  };

  const handleUploadPicturesToSectionModal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files) as File[];
    setIsUploadingModalImages(true);

    for (const file of files) {
      try {
        const compressedBase64 = await compressImageFile(file);
        let serverUrl = '';
        try {
          const res = await fetchAdminApi('/api/upload', {
            method: 'POST',
            body: JSON.stringify({
              name: file.name,
              type: 'image/jpeg',
              content: compressedBase64
            })
          });
          if (res.ok) {
            const data = await res.json();
            serverUrl = data.url;
          }
        } catch (postErr) {
          console.warn('Upload mirror bypassed:', postErr);
        }

        const finalUrl = compressedBase64 || serverUrl;

        if (finalUrl) {
          if (editingGallerySection?.id) {
            await createGalleryImage({
              sectionId: editingGallerySection.id,
              imageUrl: finalUrl,
              thumbnailUrl: finalUrl,
              originalFilename: file.name,
              caption: '',
              displayOrder: (galleryImages.filter(img => img.sectionId === editingGallerySection.id).length + 1) * 10,
              status: 'approved',
              uploadedBy: 'Admin Team',
              uploadedByEmail: user?.email || 'admin@tonygists.name.ng'
            });
          } else {
            setStagedModalImages(prev => [
              ...prev,
              {
                imageUrl: finalUrl,
                originalFilename: file.name,
                caption: '',
                displayOrder: (prev.length + 1) * 10
              }
            ]);
          }
        }
      } catch (err) {
        console.error('Error uploading file:', err);
      }
    }

    setIsUploadingModalImages(false);
    if (editingGallerySection?.id) {
      loadGalleryDashboardData();
    }
  };

  const handleSaveGallerySection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGallerySection?.title) {
      alert('Please enter a section title.');
      return;
    }

    const titleStr = editingGallerySection.title.trim();
    const finalSlug = (editingGallerySection.slug && editingGallerySection.slug.trim())
      ? editingGallerySection.slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
      : titleStr.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    try {
      let sectionId = editingGallerySection.id;
      if (sectionId) {
        await updateGallerySection(sectionId, {
          title: titleStr,
          slug: finalSlug,
          description: editingGallerySection.description || '',
          category: editingGallerySection.category || 'Events',
          coverImage: editingGallerySection.coverImage || '',
          displayStyle: editingGallerySection.displayStyle || 'grid',
          displayOrder: editingGallerySection.displayOrder ?? 10,
          featured: editingGallerySection.featured === true,
          featuredOrder: editingGallerySection.featuredOrder ?? editingGallerySection.displayOrder ?? 10,
          status: editingGallerySection.status || 'published'
        });
      } else {
        const newSec = await createGallerySection({
          title: titleStr,
          slug: finalSlug,
          description: editingGallerySection.description || '',
          category: editingGallerySection.category || 'Events',
          coverImage: editingGallerySection.coverImage || '',
          displayStyle: editingGallerySection.displayStyle || 'grid',
          displayOrder: editingGallerySection.displayOrder ?? 10,
          featured: editingGallerySection.featured === true,
          featuredOrder: editingGallerySection.featuredOrder ?? editingGallerySection.displayOrder ?? 10,
          status: editingGallerySection.status || 'published',
          createdBy: user?.email || 'admin@tonygists.name.ng'
        });
        sectionId = newSec.id;

        for (let i = 0; i < stagedModalImages.length; i++) {
          const st = stagedModalImages[i];
          await createGalleryImage({
            sectionId: newSec.id,
            imageUrl: st.imageUrl,
            thumbnailUrl: st.imageUrl,
            originalFilename: st.originalFilename || `image_${i + 1}`,
            caption: st.caption || '',
            displayOrder: st.displayOrder || (i + 1) * 10,
            published: true,
            featured: false,
            status: 'approved',
            uploadedBy: 'Admin Team',
            uploadedByEmail: user?.email || 'admin@tonygists.name.ng'
          });
        }
      }

      setIsGallerySectionModalOpen(false);
      setEditingGallerySection(null);
      setStagedModalImages([]);
      await loadGalleryDashboardData();
    } catch (err) {
      alert('Error saving section: ' + err);
    }
  };

  const handleDeleteGallerySectionBtn = async (id: string) => {
    if (!confirm("Are you sure you want to delete this gallery section and ALL images inside it? This action is irreversible!")) return;
    try {
      await deleteGallerySection(id);
      if (selectedGallerySectionId === id) setSelectedGallerySectionId(null);
      loadGalleryDashboardData();
    } catch (err) {
      alert("Error deleting section: " + err);
    }
  };

  const handleUpdateGallerySectionQuick = async (sectionId: string, updates: Partial<GallerySection>) => {
    await updateGallerySection(sectionId, updates);
    await loadGalleryDashboardData();
  };

  const handleApproveGalleryImageBtn = async (imgId: string) => {
    try {
      await updateGalleryImage(imgId, { status: 'approved', published: true });
      loadGalleryDashboardData();
    } catch (err) {
      alert("Error approving image: " + err);
    }
  };

  const handleRejectGalleryImageBtn = async (imgId: string) => {
    try {
      await updateGalleryImage(imgId, { status: 'rejected', published: false });
      loadGalleryDashboardData();
    } catch (err) {
      alert("Error rejecting image: " + err);
    }
  };

  const handleUpdateGalleryImageQuick = async (imgId: string, updates: Partial<GalleryImage>) => {
    await updateGalleryImage(imgId, updates);
    await loadGalleryDashboardData();
  };

  const handleDeleteGalleryImageBtn = async (imgId: string) => {
    if (!confirm("Delete this image?")) return;
    try {
      await deleteGalleryImage(imgId);
      loadGalleryDashboardData();
    } catch (err) {
      alert("Error deleting image: " + err);
    }
  };

  const handleSaveGalleryUploadSettings = async (settings: Partial<GalleryUploadSettings>) => {
    await updateGalleryUploadSettings({
      ...(galleryUploadSettings || {}),
      ...settings,
    });
    await loadGalleryDashboardData();
  };

  const handleAdminUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, targetField: 'cover' | 'section-add') => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async () => {
      try {
        const res = await fetchAdminApi('/api/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            type: file.type,
            content: reader.result as string
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (targetField === 'cover' && editingGallerySection) {
            setEditingGallerySection({ ...editingGallerySection, coverImage: data.url });
          } else if (targetField === 'section-add' && selectedGallerySectionId) {
            // Immediately upload as image to current section
            await createGalleryImage({
              sectionId: selectedGallerySectionId,
              imageUrl: data.url,
              thumbnailUrl: data.url,
              originalFilename: file.name,
              caption: '',
              displayOrder: galleryImages.filter(img => img.sectionId === selectedGallerySectionId).length + 10,
              status: 'approved',
              uploadedBy: 'Admin Team',
              uploadedByEmail: user?.email || 'admin@tonygists.name.ng'
            });
            loadGalleryDashboardData();
          }
        } else {
          const err = await res.json();
          alert("Upload failed: " + err.error);
        }
      } catch (err) {
        alert("Upload error: " + err);
      }
    };
  };


  useEffect(() => {
    fetchSitePages().then(setSitePagesList);
    fetchPageAuditLogs().then(setPageAuditLogs);
    const unsubPages = subscribeToSitePages(setSitePagesList);
    const unsubLogs = subscribeToPageAuditLogs(setPageAuditLogs);
    return () => {
      unsubPages();
      unsubLogs();
    };
  }, []);

  const handleOpenPageConfirm = (pageId: string, pageName: string, targetPublish: boolean) => {
    setPageConfirmModal({ open: true, pageId, pageName, targetPublish });
  };

  const handleExecutePagePublishStatus = async () => {
    if (!pageConfirmModal) return;
    const { pageId, targetPublish } = pageConfirmModal;
    const adminEmail = user?.email || 'tonygiststv@tonygistsmail.name.ng';
    try {
      await updateSitePageStatus(pageId, targetPublish, adminEmail);
      setPageConfirmModal(null);
    } catch (err) {
      alert("Failed to update page status: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleBulkPublishStatus = async (targetPublish: boolean) => {
    const adminEmail = user?.email || 'tonygiststv@tonygistsmail.name.ng';
    try {
      for (const p of sitePagesList) {
        await updateSitePageStatus(p.pageId, targetPublish, adminEmail);
      }
      setBulkConfirmModal(null);
    } catch (err) {
      alert("Failed to update bulk status: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleOpenCreatePage = () => {
    setEditingPage({
      pageId: '',
      pageName: '',
      slug: '',
      title: '',
      description: '',
      externalUrl: 'https://',
      buttonText: 'Open Website',
      featuredImage: '',
      pageType: 'external',
      published: true,
      showOnHomepage: true,
      showInNav: true,
      showInFooter: true,
      openInNewTab: true,
      enableIframe: false,
      downloadUrl: '',
      downloadVersion: '',
      downloadSize: '',
      downloadPlatform: 'Android, iOS, Web',
      downloadStatus: 'active',
      downloadLastUpdated: '',
      displayOrder: sitePagesList.length + 1
    });
    setPageFormError(null);
    setPageFormSuccess(null);
    setIsPageModalOpen(true);
  };

  const handleOpenEditPage = (page: SitePage) => {
    setEditingPage({ ...page });
    setPageFormError(null);
    setPageFormSuccess(null);
    setIsPageModalOpen(true);
  };

  const handleCopyPageLink = (slug: string) => {
    const clean = slug.replace(/^\/+|\/+$/g, '');
    const url = `${window.location.origin}/${clean}`;
    navigator.clipboard.writeText(url);
    setCopiedPageSlug(slug);
    setTimeout(() => setCopiedPageSlug(null), 2500);
  };

  const handleUploadPageImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const reader = new FileReader();
    setIsUploadingPageCover(true);
    reader.onload = async () => {
      try {
        const res = await fetchAdminApi('/api/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            type: file.type,
            content: reader.result as string
          })
        });
        if (res.ok) {
          const data = await res.json();
          setEditingPage(prev => prev ? ({ ...prev, featuredImage: data.url }) : null);
        } else {
          const err = await res.json();
          alert("Image upload failed: " + (err.error || 'Server error'));
        }
      } catch (err) {
        alert("Upload error: " + err);
      } finally {
        setIsUploadingPageCover(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePageForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage) return;
    setPageFormError(null);
    setPageFormSuccess(null);

    const name = (editingPage.pageName || '').trim();
    let slug = (editingPage.slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');

    if (!name) {
      setPageFormError("Please provide a Page Name.");
      return;
    }
    if (!slug) {
      slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }

    // Slug formatting: only letters, numbers, hyphens
    slug = slug.replace(/[^a-z0-9\-_/]/g, '-').replace(/-+/g, '-');

    const targetPageId = editingPage.pageId || slug.replace(/\//g, '-');

    // Slug duplicate check (excluding current pageId)
    const duplicate = sitePagesList.find(p => p.pageId !== targetPageId && p.slug.toLowerCase().replace(/^\/+|\/+$/g, '') === slug);
    if (duplicate) {
      setPageFormError(`Slug "${slug}" is already in use by page "${duplicate.pageName}". Please choose a unique slug.`);
      return;
    }

    setIsSavingPage(true);
    const adminEmail = user?.email || 'tonygiststv@tonygistsmail.name.ng';

    try {
      const pageToSave: SitePage = {
        ...editingPage,
        pageId: targetPageId,
        pageName: name,
        slug: slug.startsWith('/') ? slug : `/${slug}`,
        title: editingPage.title?.trim() || name,
        subtitle: editingPage.subtitle?.trim() || '',
        description: editingPage.description?.trim() || '',
        content: editingPage.content || '',
        customSections: editingPage.customSections || [],
        published: editingPage.published !== false,
        pageType: editingPage.pageType || 'external',
        externalUrl: editingPage.externalUrl?.trim() || '',
        buttonText: editingPage.buttonText?.trim() || 'Open Link',
        featuredImage: editingPage.featuredImage || '',
        showOnHomepage: editingPage.showOnHomepage !== false,
        showInNav: editingPage.showInNav !== false,
        showInFooter: editingPage.showInFooter !== false,
        openInNewTab: editingPage.openInNewTab !== false,
        enableIframe: editingPage.enableIframe || false,
        displayOrder: editingPage.displayOrder !== undefined ? Number(editingPage.displayOrder) : sitePagesList.length + 1,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail
      };

      await saveSitePage(pageToSave, adminEmail);
      setPageFormSuccess("Page saved and synchronized successfully!");
      setTimeout(() => {
        setIsPageModalOpen(false);
        setEditingPage(null);
      }, 1000);
    } catch (err: any) {
      setPageFormError("Error saving page: " + (err.message || String(err)));
    } finally {
      setIsSavingPage(false);
    }
  };

  const handleDeletePageRecord = async (pageId: string, pageName: string) => {
    if (!confirm(`Are you sure you want to permanently delete page "${pageName}" (${pageId})? This action cannot be undone.`)) {
      return;
    }
    const adminEmail = user?.email || 'tonygiststv@tonygistsmail.name.ng';
    try {
      await deleteSitePage(pageId, adminEmail);
    } catch (err: any) {
      alert("Error deleting page: " + (err.message || String(err)));
    }
  };

  // User Management filters & state
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended' | 'blocked'>('all');

  // Subscriber filters & Broadcast Newsletter state
  const [subSearchTerm, setSubSearchTerm] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'active' | 'unsubscribed'>('all');
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('all');
  const [sendToMode, setSendToMode] = useState<'entireAudience' | 'specificEmail' | 'batch' | 'education'>('entireAudience');
  const [specificRecipientEmail, setSpecificRecipientEmail] = useState('');
  const [emailSearchQuery, setEmailSearchQuery] = useState('');
  const [showEmailSearchResults, setShowEmailSearchResults] = useState(false);
  const [educationServerRecipients, setEducationServerRecipients] = useState<EducationSubscriberCandidate[] | null>(null);
  const [educationExcludedMeta, setEducationExcludedMeta] = useState<{
    totalMatchedCandidates: number;
    unsubscribedExcludedCount: number;
  } | null>(null);
  const [isLoadingEducationSubs, setIsLoadingEducationSubs] = useState(false);
  const [educationSubsError, setEducationSubsError] = useState<string | null>(null);
  const [educationPreviewSearch, setEducationPreviewSearch] = useState('');
  const [excludedEducationEmails, setExcludedEducationEmails] = useState<string[]>([]);
  const [newsletterCategory, setNewsletterCategory] = useState<keyof SubscriberCategoryPreferences>('allUpdates');
  const [newsletterSubject, setNewsletterSubject] = useState('');
  const [newsletterHeading, setNewsletterHeading] = useState('');
  const [newsletterBody, setNewsletterBody] = useState('');
  const [newsletterBannerUrl, setNewsletterBannerUrl] = useState('');
  const [newsletterButtonLabel, setNewsletterButtonLabel] = useState('');
  const [newsletterButtonUrl, setNewsletterButtonUrl] = useState('');
  const [emailImages, setEmailImages] = useState<NewsletterEmailImageItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem('tonygists_newsletter_composer_images');
      if (!saved) return [];
      return normalizePersistedEmailImages(JSON.parse(saved));
    } catch {
      return [];
    }
  });
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [imageRefreshNonce, setImageRefreshNonce] = useState<Record<string, number>>({});
  const [imageDeliveryMethod, setImageDeliveryMethod] = useState<'embed' | 'attach' | 'both'>('embed');
  const [imagePosition, setImagePosition] = useState<'top' | 'middle' | 'bottom'>('top');
  const [isUploadingEmailImage, setIsUploadingEmailImage] = useState(false);
  const emailImageInputRef = React.useRef<HTMLInputElement | null>(null);
  const replaceEmailImageInputRef = React.useRef<HTMLInputElement | null>(null);
  const replacingImageIdRef = React.useRef<string | null>(null);
  const [newsletterDrafts, setNewsletterDrafts] = useState<any[]>([]);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(null);
  const [isSendingNewsletter, setIsSendingNewsletter] = useState(false);
  const [isRefreshingSubs, setIsRefreshingSubs] = useState(false);
  const [newsletterSuccessMsg, setNewsletterSuccessMsg] = useState('');
  const [newsletterErrorMsg, setNewsletterErrorMsg] = useState('');
  const [showSendConfirmModal, setShowSendConfirmModal] = useState(false);
  const [testEmailInput, setTestEmailInput] = useState('tonygists@gmail.com');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
    const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const [previewDeviceMode, setPreviewDeviceMode] = useState<'desktop' | 'mobile'>('desktop');
  const [previewThemeMode, setPreviewThemeMode] = useState<'light' | 'dark'>('light');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewWarning, setPreviewWarning] = useState('');
  const [isLoadingPreviewHtml, setIsLoadingPreviewHtml] = useState(false);
  const [copiedSubscriberEmail, setCopiedSubscriberEmail] = useState<string | null>(null);
  const [copiedAllSubsStatus, setCopiedAllSubsStatus] = useState<boolean>(false);
  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastJob | null>(null);
  const [broadcastHistory, setBroadcastHistory] = useState<any[]>([]);
  const selectedBroadcastIdRef = React.useRef<string | null>(null);
  const broadcastRecipientQueryRef = React.useRef<{ page: number; status: string; search: string }>({
    page: 1,
    status: 'all',
    search: '',
  });
  const [isBroadcastActionLoading, setIsBroadcastActionLoading] = useState(false);

  const fetchActiveBroadcast = async (
    overrideBroadcastId?: string,
    overrideQuery?: { page: number; status: string; search: string }
  ) => {
    try {
      const targetId = overrideBroadcastId !== undefined ? overrideBroadcastId : selectedBroadcastIdRef.current;
      const rq = overrideQuery ?? broadcastRecipientQueryRef.current;
      const summaryQuery = {
        summary: true,
        page: rq.page || 1,
        limit: 25,
        status: rq.status || 'all',
        search: rq.search || '',
      };
      const headers = await getAdminAuthHeaders(false);
      if (targetId) {
        const selected = await fetchBroadcastById(targetId, summaryQuery);
        if (selected) setActiveBroadcast(selected);
      } else {
        const params = new URLSearchParams({
          summary: '1',
          page: String(summaryQuery.page),
          limit: String(summaryQuery.limit),
        });
        if (summaryQuery.status && summaryQuery.status !== 'all') params.set('status', summaryQuery.status);
        if (summaryQuery.search.trim()) params.set('search', summaryQuery.search.trim());
        const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/active?${params.toString()}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.broadcast) {
            setActiveBroadcast(data.broadcast);
          }
        }
      }
      const hist = await fetchBroadcastHistory();
      if (Array.isArray(hist)) {
        setBroadcastHistory(hist);
      }
    } catch (err) {
      console.warn("Failed to poll active broadcast:", err);
    }
  };

  const handleSelectBroadcast = async (broadcastId: string) => {
    selectedBroadcastIdRef.current = broadcastId || null;
    broadcastRecipientQueryRef.current = { page: 1, status: 'all', search: '' };
    await fetchActiveBroadcast(broadcastId, broadcastRecipientQueryRef.current);
  };

  const handleBroadcastRecipientsQueryChange = (query: { page: number; status: string; search: string }) => {
    broadcastRecipientQueryRef.current = query;
    fetchActiveBroadcast(undefined, query);
  };

  const handleExportBroadcastCsv = async (broadcastId: string) => {
    try {
      const headers = await getAdminAuthHeaders(false);
      const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/${encodeURIComponent(broadcastId)}/export`, { headers });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `broadcast-report-${broadcastId}-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export broadcast CSV:', err);
    }
  };

  const handlePauseBroadcast = async (broadcastId: string) => {
    try {
      setIsBroadcastActionLoading(true);
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/${broadcastId}/pause`, {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        if (data.broadcast) setActiveBroadcast(data.broadcast);
      }
    } catch (err) {
      console.error("Failed to pause broadcast:", err);
    } finally {
      setIsBroadcastActionLoading(false);
    }
  };

  const handleResumeBroadcast = async (broadcastId: string) => {
    try {
      setIsBroadcastActionLoading(true);
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/${broadcastId}/resume`, {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        if (data.broadcast) setActiveBroadcast(data.broadcast);
      }
    } catch (err) {
      console.error("Failed to resume broadcast:", err);
    } finally {
      setIsBroadcastActionLoading(false);
    }
  };

  const handleCancelBroadcast = async (broadcastId: string) => {
    try {
      setIsBroadcastActionLoading(true);
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/${broadcastId}/cancel`, {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        if (data.broadcast) setActiveBroadcast(data.broadcast);
      }
    } catch (err) {
      console.error("Failed to cancel broadcast:", err);
    } finally {
      setIsBroadcastActionLoading(false);
    }
  };

  const handleRetryFailedBroadcast = async (broadcastId: string) => {
    try {
      setIsBroadcastActionLoading(true);
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback(`/api/newsletter/broadcast/${broadcastId}/retry-failed`, {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        if (data.broadcast) setActiveBroadcast(data.broadcast);
      }
    } catch (err) {
      console.error("Failed to retry failed broadcast:", err);
    } finally {
      setIsBroadcastActionLoading(false);
    }
  };

  const isBroadcastActiveRef = React.useRef(false);
  useEffect(() => {
    const statusLower = String(activeBroadcast?.status || '').toLowerCase();
    isBroadcastActiveRef.current =
      isSendingNewsletter ||
      statusLower === 'sending' ||
      statusLower === 'preparing' ||
      statusLower === 'queued';
  }, [isSendingNewsletter, activeBroadcast?.status]);

  useEffect(() => {
    if (activeAdminSection === 'subscribers' || activeAdminSection === 'newsletter_batch') {
      fetchActiveBroadcast();
      const statusLower = String(activeBroadcast?.status || '').toLowerCase();
      const isBroadcasting = statusLower === 'sending' || statusLower === 'preparing' || statusLower === 'queued';
      if (!isBroadcasting) {
        return; // Don't run repeating interval if nothing is actively broadcasting
      }
      const pollInterval = 1500;
      const timer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        fetchActiveBroadcast();
      }, pollInterval);
      return () => clearInterval(timer);
    }
  }, [activeAdminSection, activeBroadcast?.status, activeBroadcast?.id]);

  const handleCopySubscriberEmail = async (email: string) => {
    if (!email) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(email);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = email;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedSubscriberEmail(email);
      setTimeout(() => {
        setCopiedSubscriberEmail(prev => prev === email ? null : prev);
      }, 2000);
    } catch (err) {
      console.error("Failed to copy email:", err);
      try {
        const textarea = document.createElement('textarea');
        textarea.value = email;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        setCopiedSubscriberEmail(email);
        setTimeout(() => {
          setCopiedSubscriberEmail(prev => prev === email ? null : prev);
        }, 2000);
      } catch (e) {
        alert("Failed to copy email: " + email);
      }
    }
  };

  const handleCopyAllFilteredEmails = async (emails: string[]) => {
    if (!emails || emails.length === 0) return;
    const text = emails.join(', ');
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedAllSubsStatus(true);
      setTimeout(() => setCopiedAllSubsStatus(false), 2200);
    } catch (err) {
      alert("Failed to copy email list.");
    }
  };

  
  const [resubscribingEmail, setResubscribingEmail] = useState<string | null>(null);
  const [resubscribedSuccessEmail, setResubscribedSuccessEmail] = useState<string | null>(null);
  const [unsubscribingEmail, setUnsubscribingEmail] = useState<string | null>(null);

  const handleResubscribeSubscriber = async (email: string) => {
    if (!email) return;
    try {
      setResubscribingEmail(email);
      const success = await resubscribeSubscriber(email);
      if (success) {
        setSubscribers(prev => prev.map(s => {
          if (s.email?.toLowerCase() === email.toLowerCase() || s.id === email.replace(/[^a-z0-9]+/g, "_")) {
            return {
              ...s,
              subscribed: true,
              status: "active",
              unsubscribedAt: undefined,
              resubscribedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
          }
          return s;
        }));
        setResubscribedSuccessEmail(email);
        setTimeout(() => setResubscribedSuccessEmail(prev => prev === email ? null : prev), 3000);
      } else {
        alert(`Could not resubscribe ${email}. Please try again.`);
      }
    } catch (err: any) {
      alert(`Error resubscribing: ${err?.message || err}`);
    } finally {
      setResubscribingEmail(null);
    }
  };

  const handleUnsubscribeSubscriber = async (email: string) => {
    if (!email) return;
    try {
      setUnsubscribingEmail(email);
      const cleanEmail = email.trim().toLowerCase();
      const cleanId = cleanEmail.replace(/[^a-z0-9]+/g, "_");

      const success = await unsubscribeSubscriber(email, 'admin_unsubscribe');
      if (success) {
        const nowIso = new Date().toISOString();
        setSubscribers(prev => prev.map(s => {
          if (s.email?.toLowerCase() === cleanEmail || s.id === cleanId) {
            return {
              ...s,
              subscribed: false,
              status: "unsubscribed",
              unsubscribedAt: nowIso,
              resubscribedAt: undefined,
              updatedAt: nowIso
            };
          }
          return s;
        }));
      } else {
        alert(`Could not unsubscribe ${email}. Please try again.`);
      }
    } catch (err: any) {
      alert(`Error unsubscribing: ${err?.message || err}`);
    } finally {
      setUnsubscribingEmail(null);
    }
  };

  const handleDeleteSubscriber = async (idOrEmail: string) => {
    if (!idOrEmail) return;
    if (!confirm(`Are you sure you want to permanently delete subscriber ${idOrEmail}?`)) return;
    try {
      const cleanInput = idOrEmail.trim().toLowerCase();
      const cleanId = cleanInput.includes('@') ? cleanInput.replace(/[^a-z0-9]+/g, "_") : idOrEmail;

      await deleteSubscriber(idOrEmail);
      setSubscribers(prev => prev.filter(s => s.id !== idOrEmail && s.email?.toLowerCase() !== cleanInput && s.id !== cleanId));
    } catch (err: any) {
      alert(`Error deleting subscriber: ${err?.message || err}`);
    }
  };

  const handleRefreshSubscribers = async () => {
    setIsRefreshingSubs(true);
    setSubscribersError(null);
    try {
      const fresh = await fetchSubscribers(user?.email || undefined);
      if (Array.isArray(fresh)) {
        setSubscribers(fresh.filter(s => s.status !== 'deleted'));
      }
      setSubscribersError(null);
    } catch (e: any) {
      console.error("Error refreshing subscribers:", e);
      setSubscribersError(e?.message || "Failed to refresh subscriber records from the database.");
    } finally {
      setIsRefreshingSubs(false);
      setIsLoadingSubscribers(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const serializable = serializeEmailImagesForPayload(emailImages);
      if (serializable.length > 0) {
        window.localStorage.setItem('tonygists_newsletter_composer_images', JSON.stringify(serializable));
      } else {
        window.localStorage.removeItem('tonygists_newsletter_composer_images');
      }
    } catch {}
  }, [emailImages]);

  const validateEmailImagesReady = (): string | null => {
    if (emailImages.some((img) => img.status === 'uploading')) {
      return 'Please wait for all selected images to finish uploading before continuing.';
    }
    if (emailImages.some((img) => img.status === 'failed') || Object.values(brokenImageIds).some(Boolean)) {
      return 'One or more email images failed to upload or load. Please click Retry or remove the failed image(s).';
    }
    return null;
  };

  const uploadSingleEmailImageItem = async (id: string, file: File) => {
    try {
      const uploaded = await uploadNewsletterImageAsset(file);
      setBrokenImageIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setEmailImages((prev) =>
        prev.map((img) =>
          img.id === id
            ? {
                ...img,
                url: uploaded.url,
                publicUrl: uploaded.url,
                relativeUrl: uploaded.relativeUrl,
                r2Key: uploaded.r2Key,
                mimeType: uploaded.mimeType,
                status: 'uploaded',
                error: undefined,
              }
            : img
        )
      );
    } catch (err: any) {
      const msg = err?.message || 'Image upload failed. Click Retry to try again.';
      setEmailImages((prev) =>
        prev.map((img) =>
          img.id === id
            ? {
                ...img,
                status: 'failed',
                error: msg,
              }
            : img
        )
      );
      setNewsletterErrorMsg(msg);
    }
  };

  const handleEmailImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setNewsletterErrorMsg('');
    const queuedUploads: Array<{ id: string; file: File }> = [];
    const newItems: NewsletterEmailImageItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const validation = validateNewsletterImageFile(file);
      if (!validation.valid) {
        setNewsletterErrorMsg(validation.error || `Unsupported image "${file.name}".`);
        continue;
      }

      const id = `img_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 7)}`;
      const localPreviewUrl = URL.createObjectURL(file);
      newItems.push({
        id,
        url: localPreviewUrl,
        localPreviewUrl,
        filename: file.name,
        size: formatNewsletterImageSize(file.size),
        mimeType: validation.mimeType,
        status: 'uploading',
        _retryFile: file,
      });
      queuedUploads.push({ id, file });
    }

    if (e.target) e.target.value = '';
    if (queuedUploads.length === 0) return;

    setEmailImages((prev) => [...prev, ...newItems]);
    setIsUploadingEmailImage(true);
    try {
      for (const job of queuedUploads) {
        await uploadSingleEmailImageItem(job.id, job.file);
      }
    } finally {
      setIsUploadingEmailImage(false);
    }
  };

  const handleRetryEmailImage = async (id: string) => {
    const target = emailImages.find((img) => img.id === id);
    if (!target || target.status === 'uploading') return;

    setNewsletterErrorMsg('');
    setBrokenImageIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

    if (target._retryFile) {
      setEmailImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, status: 'uploading', error: undefined } : img))
      );
      setIsUploadingEmailImage(true);
      try {
        await uploadSingleEmailImageItem(id, target._retryFile);
      } finally {
        setIsUploadingEmailImage(false);
      }
      return;
    }

    if (target.url && !target.url.startsWith('blob:')) {
      setEmailImages((prev) =>
        prev.map((img) =>
          img.id === id
            ? { ...img, status: img.status === 'failed' ? 'uploaded' : img.status, error: undefined }
            : img
        )
      );
      setImageRefreshNonce((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
      return;
    }

    replacingImageIdRef.current = id;
    replaceEmailImageInputRef.current?.click();
  };

  const handleRemoveEmailImage = (id: string) => {
    const target = emailImages.find((img) => img.id === id);
    if (target?.localPreviewUrl && target.localPreviewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(target.localPreviewUrl);
      } catch {}
    }
    setEmailImages((prev) => prev.filter((img) => img.id !== id));
    setBrokenImageIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (target) {
      setNewsletterBody((prev) => removeEmailImageReferencesFromHtml(prev, target));
    }
  };

  const handleReplaceEmailImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replacingImageIdRef.current;
    if (e.target) e.target.value = '';
    replacingImageIdRef.current = null;
    if (!file || !targetId) return;

    const validation = validateNewsletterImageFile(file);
    if (!validation.valid) {
      setNewsletterErrorMsg(validation.error || `Unsupported image "${file.name}".`);
      return;
    }

    setNewsletterErrorMsg('');
    const existing = emailImages.find((img) => img.id === targetId);
    if (existing?.localPreviewUrl && existing.localPreviewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(existing.localPreviewUrl);
      } catch {}
    }

    const localPreviewUrl = URL.createObjectURL(file);
    setBrokenImageIds((prev) => {
      if (!prev[targetId]) return prev;
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setEmailImages((prev) =>
      prev.map((img) =>
        img.id === targetId
          ? {
              ...img,
              url: localPreviewUrl,
              localPreviewUrl,
              filename: file.name,
              size: formatNewsletterImageSize(file.size),
              mimeType: validation.mimeType,
              status: 'uploading',
              error: undefined,
              _retryFile: file,
            }
          : img
      )
    );

    setIsUploadingEmailImage(true);
    try {
      await uploadSingleEmailImageItem(targetId, file);
    } finally {
      setIsUploadingEmailImage(false);
    }
  };

  const loadDraftsList = async () => {
    try {
      const drafts = await fetchNewsletterDrafts();
      setNewsletterDrafts(drafts);
    } catch (e) {}
  };

  const handleSaveNewsletterDraft = async () => {
    if (!newsletterSubject.trim() && !newsletterBody.trim()) {
      setNewsletterErrorMsg("Please enter a subject or message content to save a draft.");
      return;
    }
    const imgCheckError = validateEmailImagesReady();
    if (imgCheckError) {
      setNewsletterErrorMsg(imgCheckError);
      return;
    }
    setIsSavingDraft(true);
    try {
      const draftData = {
        id: currentDraftId || undefined,
        title: newsletterSubject.trim() || 'Untitled Newsletter Draft',
        subject: newsletterSubject,
        heading: newsletterHeading,
        body: newsletterBody,
        bannerUrl: newsletterBannerUrl,
        buttonLabel: newsletterButtonLabel,
        buttonUrl: newsletterButtonUrl,
        category: newsletterCategory,
        sendToMode,
        specificRecipientEmail,
        excludedEducationEmails,
        emailImages: serializeEmailImagesForPayload(emailImages),
        imageDeliveryMethod,
        imagePosition
      };
      const saved = await saveNewsletterDraft(draftData);
      if (saved && saved.id) {
        setCurrentDraftId(saved.id);
        setNewsletterSuccessMsg('Newsletter draft saved successfully!');
        setTimeout(() => setNewsletterSuccessMsg(''), 4000);
        await loadDraftsList();
      }
    } catch (err: any) {
      setNewsletterErrorMsg("Could not save draft: " + (err?.message || err));
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleLoadDraft = (draft: any) => {
    setCurrentDraftId(draft.id || null);
    setNewsletterSubject(draft.subject || '');
    setNewsletterHeading(draft.heading || '');
    setNewsletterBody(draft.body || '');
    setNewsletterBannerUrl(draft.bannerUrl || '');
    setNewsletterButtonLabel(draft.buttonLabel || '');
    setNewsletterButtonUrl(draft.buttonUrl || '');
    if (draft.category) setNewsletterCategory(draft.category);
    if (draft.sendToMode) setSendToMode(draft.sendToMode);
    if (draft.specificRecipientEmail) setSpecificRecipientEmail(draft.specificRecipientEmail);
    setExcludedEducationEmails(Array.isArray(draft.excludedEducationEmails) ? draft.excludedEducationEmails : []);
    setEducationPreviewSearch('');
    if (draft.imageDeliveryMethod) setImageDeliveryMethod(draft.imageDeliveryMethod);
    if (draft.imagePosition) setImagePosition(draft.imagePosition);
    setBrokenImageIds({});
    setEmailImages(normalizePersistedEmailImages(draft.emailImages));
    setShowDraftsModal(false);
    setNewsletterSuccessMsg(`Draft "${draft.title || draft.subject || 'Newsletter'}" loaded into composer!`);
    setTimeout(() => setNewsletterSuccessMsg(''), 4000);
  };

  const handleDeleteDraft = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this draft?")) return;
    try {
      await deleteNewsletterDraft(id);
      setNewsletterDrafts(prev => prev.filter(d => d.id !== id));
      if (currentDraftId === id) setCurrentDraftId(null);
    } catch (err: any) {
      setNewsletterErrorMsg("Error deleting draft: " + (err?.message || err));
    }
  };

  const handleClearNewsletterForm = () => {
    if (newsletterSubject || newsletterBody || emailImages.length > 0) {
      if (!confirm("Clear all composer fields and start a fresh newsletter?")) return;
    }
    emailImages.forEach((img) => {
      if (img.localPreviewUrl && img.localPreviewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(img.localPreviewUrl);
        } catch {}
      }
    });
    setCurrentDraftId(null);
    setNewsletterSubject('');
    setNewsletterHeading('');
    setNewsletterBody('');
    setNewsletterBannerUrl('');
    setNewsletterButtonLabel('');
    setNewsletterButtonUrl('');
    setEmailImages([]);
    setBrokenImageIds({});
    setImageDeliveryMethod('embed');
    setImagePosition('top');
    setExcludedEducationEmails([]);
    setEducationPreviewSearch('');
    setNewsletterSuccessMsg('');
    setNewsletterErrorMsg('');
  };

  const handleEditSentNewsletter = (newsletter: any) => {
    setCurrentDraftId(null);
    setNewsletterSubject(newsletter.subject || '');
    setNewsletterHeading(newsletter.heading || '');
    setNewsletterBody(newsletter.body || '');
    setNewsletterBannerUrl(newsletter.bannerUrl || '');
    setNewsletterButtonLabel(newsletter.buttonLabel || '');
    setNewsletterButtonUrl(newsletter.buttonUrl || '');
    if (newsletter.category) setNewsletterCategory(newsletter.category);
    if (newsletter.sendToMode) setSendToMode(newsletter.sendToMode);
    if (newsletter.specificRecipientEmail) setSpecificRecipientEmail(newsletter.specificRecipientEmail);
    setExcludedEducationEmails([]);
    setEducationPreviewSearch('');
    if (newsletter.imageDeliveryMethod) setImageDeliveryMethod(newsletter.imageDeliveryMethod);
    if (newsletter.imagePosition) setImagePosition(newsletter.imagePosition);
    setBrokenImageIds({});
    setEmailImages(normalizePersistedEmailImages(newsletter.emailImages));
    setActiveAdminSection('subscribers');
    setNewsletterSuccessMsg(`Loaded "${newsletter.subject}" into composer!`);
    setTimeout(() => setNewsletterSuccessMsg(''), 4000);
  };

  const handleOpenPreview = async (themeOverride?: 'light' | 'dark') => {
    const activeTheme = themeOverride || previewThemeMode;
    setPreviewThemeMode(activeTheme);
    setNewsletterErrorMsg('');
    const imgCheckError = validateEmailImagesReady();

    const embeddedPreviewImages = (emailImages || []).map((img) => ({
      url: img.publicUrl || img.dataUrl || '',
      publicUrl: img.publicUrl || img.dataUrl || '',
      filename: img.filename,
      cid: img.cid,
      mimeType: img.mimeType,
    }));

    const localFallbackHtml = renderNewsletterEmailHtml({
      subject: newsletterSubject.trim() || 'Newsletter Preview',
      heading: newsletterHeading.trim() || newsletterSubject.trim() || 'TonyGists Briefing',
      body: newsletterBody || 'Your email message body will appear here.',
      bannerUrl: newsletterBannerUrl.trim() || undefined,
      buttonLabel: newsletterButtonLabel.trim() || undefined,
      buttonUrl: newsletterButtonUrl.trim() || undefined,
      unsubscribeUrl: 'https://www.tonygists.name.ng/unsubscribe?email=preview%40example.com&token=preview_token',
      embeddedImages: embeddedPreviewImages,
      imagePosition,
      imageDeliveryMethod,
      useCidForEmail: false,
      theme: activeTheme,
    });

    setPreviewWarning(imgCheckError || '');
    setPreviewHtml(localFallbackHtml);
    setIsEmailPreviewOpen(true);
    setIsLoadingPreviewHtml(true);

    try {
      const payloadImages = serializeEmailImagesForPayload(emailImages);
      const res = await fetchAdminApi('/api/newsletter/preview', {
        method: 'POST',
        body: JSON.stringify({
          subject: newsletterSubject.trim() || 'Newsletter Preview',
          heading: newsletterHeading,
          body: newsletterBody || 'Your email message body will appear here.',
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          emailImages: payloadImages,
          imageDeliveryMethod,
          imagePosition,
          theme: activeTheme
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data?.html) {
        setPreviewHtml(data.html);
        if (Array.isArray(data.warnings) && data.warnings.length > 0) {
          setPreviewWarning(data.warnings.join(' '));
        }
        if (payloadImages.length > 0) {
          setEmailImages((prev) =>
            prev.map((img) =>
              img.status === 'uploaded' ? { ...img, status: 'embedded' } : img
            )
          );
        }
      } else if (data?.error) {
        setPreviewWarning(imgCheckError ? `${imgCheckError} (${data.error})` : data.error);
      }
    } catch (err: any) {
      if (!imgCheckError) {
        setPreviewWarning(`Showing instant local preview (server renderer unreachable: ${err?.message || 'network error'}).`);
      }
    } finally {
      setIsLoadingPreviewHtml(false);
    }
  };

  // Newsletter Banner Image Upload & Resend Logs State
  const bannerFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [newsletterLogs, setNewsletterLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [isRetryingFailed, setIsRetryingFailed] = useState(false);

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;

    const validation = validateNewsletterImageFile(file);
    if (!validation.valid) {
      setNewsletterErrorMsg(validation.error || 'Please select a valid JPG, JPEG, PNG, or WEBP image.');
      return;
    }

    try {
      setIsUploadingBanner(true);
      setNewsletterErrorMsg('');
      const uploaded = await uploadNewsletterImageAsset(file);
      setNewsletterBannerUrl(uploaded.url);
    } catch (err: any) {
      console.error("Banner upload exception:", err);
      setNewsletterErrorMsg("Error uploading banner image: " + (err?.message || 'Upload failed.'));
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const fetchNewsletterLogs = async () => {
    try {
      setIsLoadingLogs(true);
      const res = await fetchAdminApi('/api/newsletter/logs');
      if (res.ok) {
        const data = await res.json();
        setNewsletterLogs(data.logs || []);
      }
    } catch (err) {
      console.error("Error loading delivery logs:", err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleRetryFailedDeliveries = async (newsletterId?: string) => {
    try {
      setIsRetryingFailed(true);
      const res = await fetchAdminApi('/api/newsletter/retry-failed', {
        method: 'POST',
        body: JSON.stringify({
          newsletterId,
          subject: newsletterSubject,
          heading: newsletterHeading,
          body: newsletterBody,
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          emailImages: serializeEmailImagesForPayload(emailImages),
          imageDeliveryMethod,
          imagePosition
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNewsletterSuccessMsg(`Retry Completed! Retried: ${data.retriedCount}, Accepted by Resend: ${data.newSentCount}, Still Failed: ${data.stillFailedCount}`);
        fetchNewsletterLogs();
      } else {
        setNewsletterErrorMsg("Retry Error: " + (data.error || data.message || "Failed to retry deliveries."));
      }
    } catch (err: any) {
      setNewsletterErrorMsg("Error retrying failed deliveries: " + (err?.message || err));
    } finally {
      setIsRetryingFailed(false);
    }
  };

  
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    id: 'main',
    heroTitle: 'TonyGists Media & Tech Hub',
    heroSubtitle: 'Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.',
    contactPhone: '+234 705 801 6223',
    contactEmail: 'tonygists@gmail.com',
    whatsappNumber: '2347058016223',
    smartTestHubOnline: true,
    socialFacebookUrl: 'https://facebook.com/tonygists',
    socialTwitterUrl: 'https://twitter.com/tonygists',
    socialLinkedinUrl: 'https://linkedin.com/company/tonygists',
    socialYoutubeUrl: 'https://youtube.com/@tonygists',
    socialWhatsappUrl: 'https://wa.me/2347058016223',
    socialInstagramUrl: 'https://instagram.com/tonygists'
  });
  const [adminFetchError, setAdminFetchError] = useState<string | null>(null);
  const [htmlSnippets, setHtmlSnippets] = useState<CustomHtmlSnippet[]>([]);
  const [togglingHtmlId, setTogglingHtmlId] = useState<string | null>(null);
  const [htmlActionFeedback, setHtmlActionFeedback] = useState<{ id: string; text: string; isError: boolean } | null>(null);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [contactHubs, setContactHubs] = useState<ContactHub[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [infoPages, setInfoPages] = useState<InfoPage[]>([]);
  const [editingInfoPage, setEditingInfoPage] = useState<Partial<InfoPage>>({});
  const [isInfoPageModalOpen, setIsInfoPageModalOpen] = useState(false);
  const [guidelinesList, setGuidelinesList] = useState<CommunityGuidelineSection[]>([]);
  const [guidelineSearchQuery, setGuidelineSearchQuery] = useState('');
  const [isGuidelineModalOpen, setIsGuidelineModalOpen] = useState(false);
  const [editingGuideline, setEditingGuideline] = useState<Partial<CommunityGuidelineSection>>({});
  const [isSavingGuideline, setIsSavingGuideline] = useState(false);
  const [guidelineBulletInput, setGuidelineBulletInput] = useState('');
  const [editingInquiry, setEditingInquiry] = useState<Partial<Inquiry>>({});
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);

  // Editor dialog state objects
  const [isBlogModalOpen, setIsBlogModalOpen] = useState(false);
  const [isHtmlModalOpen, setIsHtmlModalOpen] = useState(false);
  const [editingHtml, setEditingHtml] = useState<Partial<CustomHtmlSnippet>>({});
  const [originalEditingHtml, setOriginalEditingHtml] = useState<{
    code: string;
    version?: number;
    updatedAt?: string;
    isExisting: boolean;
  }>({ code: '', isExisting: false });
  const [isSavingHtml, setIsSavingHtml] = useState(false);
  const [htmlFormError, setHtmlFormError] = useState<string | null>(null);
  const [htmlConflictState, setHtmlConflictState] = useState<{ message: string; latest: CustomHtmlSnippet } | null>(null);
  const [confirmOverwriteHtml, setConfirmOverwriteHtml] = useState(false);
  const [confirmDeleteHtmlId, setConfirmDeleteHtmlId] = useState<string | null>(null);
  const [deletingHtmlId, setDeletingHtmlId] = useState<string | null>(null);
  const [showHtmlHistory, setShowHtmlHistory] = useState(false);
  const [recoverableHtmlDraft, setRecoverableHtmlDraft] = useState<{
    title: string;
    code: string;
    placement: CustomHtmlSnippet['placement'];
    isActive: boolean;
    savedAt: string;
  } | null>(null);

  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [isHubModalOpen, setIsHubModalOpen] = useState(false);
  const [editingHub, setEditingHub] = useState<Partial<ContactHub>>({});
  const [isTestimonialModalOpen, setIsTestimonialModalOpen] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<Partial<Testimonial>>({});
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [editingDownload, setEditingDownload] = useState<Partial<DownloadItem>>({});
  const [attachedFileName, setAttachedFileName] = useState('');

  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [blogAdminSearch, setBlogAdminSearch] = useState('');
  const [blogStatusFilter, setBlogStatusFilter] = useState<'all' | 'published' | 'draft' | 'scheduled' | 'deleted'>('all');
  const [blogSourceFilter, setBlogSourceFilter] = useState<'all' | 'blogger' | 'native'>('all');
  const [selectedBlogAdminIds, setSelectedBlogAdminIds] = useState<Set<string>>(new Set());
  const [isBulkBlogActionRunning, setIsBulkBlogActionRunning] = useState(false);
  const [adSavingId, setAdSavingId] = useState<string | null>(null);
  const [adUploadingId, setAdUploadingId] = useState<string | null>(null);
  const [blogImageUrlUploading, setBlogImageUrlUploading] = useState(false);
  const [blogEditorTab, setBlogEditorTab] = useState<'visual' | 'code'>('visual');
  const [isGeneratingPosts, setIsGeneratingPosts] = useState(false);
  const [activeGenerationJob, setActiveGenerationJob] = useState<GenerationJob | null>(null);
  const [showGenerationTerminal, setShowGenerationTerminal] = useState(false);
  const [showJobItemsDrawer, setShowJobItemsDrawer] = useState(true);
  const [isJobPanelDismissed, setIsJobPanelDismissed] = useState(false);
  const [isTriggeringJob, setIsTriggeringJob] = useState(false);
  const [generationActionMessage, setGenerationActionMessage] = useState<string | null>(null);
  const [isAiGeneratorModalOpen, setIsAiGeneratorModalOpen] = useState(false);
  const [aiGeneratorInitialTab, setAiGeneratorInitialTab] = useState<'generator' | 'drafts' | 'categories'>('generator');
  const [blogCategories, setBlogCategories] = useState<BlogCategory[]>([]);
  const [isDetectingEditorCat, setIsDetectingEditorCat] = useState(false);

  const loadManagedCategories = async () => {
    try {
      const res = await fetchApiWithWorkerFallback('/api/blog/categories');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.categories)) setBlogCategories(data.categories);
      }
    } catch {}
  };

  const loadCommentModerationSettings = async () => {
    try {
      const [settingsRes, personasList] = await Promise.all([
        fetchAdminApi('/api/admin/comments/settings'),
        fetchEditorialPersonas(true),
      ]);
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data?.success && data.settings) {
          setCommentSettings(data.settings);
          if (Array.isArray(data.settings.personas) && data.settings.personas.length > 0) {
            setEditorialPersonas(sanitizePersonaPool(data.settings.personas));
            return;
          }
        }
      }
      if (Array.isArray(personasList) && personasList.length > 0) {
        setEditorialPersonas(personasList);
      }
    } catch {}
  };

  // Poll for active background generation job
  const fetchActiveJobStatus = async () => {
    try {
      const res = await fetchAdminApi('/api/admin/blog/jobs/active');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.job) {
          setActiveGenerationJob(data.job);
          setIsJobPanelDismissed(false);
        }
      }
    } catch (e) {
      console.warn('Error fetching active generation job:', e);
    }
  };

  useEffect(() => {
    fetchActiveJobStatus();
    loadManagedCategories();
    if (activeAdminSection === 'comments') {
      loadCommentModerationSettings();
    }
  }, [activeAdminSection]);

  // Prevent background page scrolling when modal is open
  useEffect(() => {
    if (isMemberModalOpen || isPageModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isMemberModalOpen, isPageModalOpen]);

  const prevCompletedCountRef = React.useRef(0);
  useEffect(() => {
    let pollTimer: any = null;
    if (activeGenerationJob && (activeGenerationJob.status === 'running' || (activeGenerationJob.status as any) === 'generating')) {
      setIsGeneratingPosts(true);
      pollTimer = setInterval(async () => {
        try {
          const res = await fetchAdminApi(`/api/admin/blog/jobs/${activeGenerationJob.jobId}`);
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.job) {
              setActiveGenerationJob(data.job);
              if (data.job.completed > prevCompletedCountRef.current) {
                prevCompletedCountRef.current = data.job.completed;
                reloadAllAdminData();
              }
              if (data.job.status !== 'running') {
                setIsGeneratingPosts(false);
                reloadAllAdminData();
              }
            }
          }
        } catch (err) {
          console.warn('Polling generation job error:', err);
        }
      }, 1500);
    } else {
      setIsGeneratingPosts(false);
    }
    return () => {
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [activeGenerationJob?.jobId, activeGenerationJob?.status]);

  // Bulk Generation Actions
  const handleStartBulkGeneration = async (count: number, customTopics?: string[]) => {
    if (isTriggeringJob) return;
    setIsTriggeringJob(true);
    setIsJobPanelDismissed(false);
    setGenerationActionMessage(`Launching batch generation for ${count} posts...`);

    try {
      const res = await fetchAdminApi('/api/admin/blog/jobs/start', {
        method: 'POST',
        body: JSON.stringify({ count, topics: customTopics })
      }, 60000);

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.job) {
        setActiveGenerationJob(data.job);
        prevCompletedCountRef.current = 0;
        setGenerationActionMessage(null);
      } else {
        alert('Failed to start bulk generation: ' + (data.error || 'Server error'));
        setGenerationActionMessage(null);
      }
    } catch (err: any) {
      alert('Error initiating bulk generation: ' + (err?.message || String(err)));
      setGenerationActionMessage(null);
    } finally {
      setIsTriggeringJob(false);
    }
  };

  const handleCancelGeneration = async () => {
    if (!activeGenerationJob) return;
    try {
      const res = await fetchAdminApi(`/api/admin/blog/jobs/${activeGenerationJob.jobId}/cancel`, {
        method: 'POST'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.job) {
        setActiveGenerationJob(data.job);
        setIsGeneratingPosts(false);
      } else if (!res.ok) {
        alert('Failed to cancel generation job: ' + (data.error || 'Unauthorized or server error'));
      }
    } catch (err: any) {
      alert('Failed to cancel generation job: ' + (err?.message || String(err)));
    }
  };

  const handleResumeGeneration = async () => {
    if (!activeGenerationJob) return;
    try {
      const res = await fetchAdminApi(`/api/admin/blog/jobs/${activeGenerationJob.jobId}/resume`, {
        method: 'POST'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.job) {
        setActiveGenerationJob(data.job);
        setIsGeneratingPosts(true);
      } else if (!res.ok) {
        alert('Failed to resume generation job: ' + (data.error || 'Unauthorized or server error'));
      }
    } catch (err: any) {
      alert('Failed to resume generation job: ' + (err?.message || String(err)));
    }
  };

  const handleRetryFailedGenerations = async () => {
    if (!activeGenerationJob) return;
    try {
      const res = await fetchAdminApi(`/api/admin/blog/jobs/${activeGenerationJob.jobId}/retry-failed`, {
        method: 'POST'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.job) {
        setActiveGenerationJob(data.job);
        setIsGeneratingPosts(true);
      } else if (!res.ok) {
        alert('Failed to retry failed posts: ' + (data.error || 'Unauthorized or server error'));
      }
    } catch (err: any) {
      alert('Failed to retry failed posts: ' + (err?.message || String(err)));
    }
  };

  const handleGenerateSinglePostDirect = async () => {
    if (isTriggeringJob || isGeneratingPosts) return;
    setIsTriggeringJob(true);
    setGenerationActionMessage('Generating fact-checked draft article...');
    try {
      const res = await fetchAdminApi('/api/admin/blog/generate-single', {
        method: 'POST',
        body: JSON.stringify({
          saveAsDraft: true,
          autoDetectCategory: true,
        })
      }, 60000);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.post) {
        alert(`Draft saved for admin review: "${data.post.title}" (${data.post.category}). Open Drafts to review & publish.`);
        await reloadAllAdminData();
      } else {
        alert(`Failed to generate blog post: ${data.error || 'Server error occurred'}`);
      }
    } catch (err: any) {
      alert(`Error generating blog post: ${err?.message || 'Network request failed'}`);
    } finally {
      setIsTriggeringJob(false);
      setGenerationActionMessage(null);
    }
  };

  const blogEditorRef = React.useRef<HTMLDivElement>(null);

  // Active items being edited or created
  const [editingPost, setEditingPost] = useState<Partial<BlogPost> & { id?: string }>({});
  const [editingService, setEditingService] = useState<Partial<TechService>>({});
  const [editingProduct, setEditingProduct] = useState<Partial<TechProduct>>({});
  const [editingPortfolio, setEditingPortfolio] = useState<Partial<PortfolioItem>>({});
  const [newPortfolioImageUrl, setNewPortfolioImageUrl] = useState('');
  const [editingMember, setEditingMember] = useState<Partial<AboutMember>>({});
  const [editingCert, setEditingCert] = useState<Partial<Certification>>({});
  const [skillsText, setSkillsText] = useState('');

  // Media manager input fields
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaType, setNewMediaType] = useState<'image' | 'video'>('image');

  // Blogger XML Importer tool states
  const [bloggerXmlFileText, setBloggerXmlFileText] = useState('');
  const [importResults, setImportResults] = useState<BloggerImportResult | null>(null);
  const [isMigratingXml, setIsMigratingXml] = useState(false);
  const [xmlMigrationSuccess, setXmlMigrationSuccess] = useState('');

  // Non-blocking background sync flag (never blocks rendering of the workspace)
  const [isLoading, setIsLoading] = useState(false);
  const reloadInflightRef = useRef<boolean>(false);

  // Core single blog syndication handler
  const syndicateBlogPost = async (post: BlogPost): Promise<any> => {
    if (!post || !post.title || !post.id) return null;
    
    // Build actual channel credentials map fetched dynamically from active secure siteSettings
    const configsMap = {
      fb_tonygists: { 
        accessToken: siteSettings?.socialFbPageToken1 || '', 
        pageId: siteSettings?.socialFbPageId1 || '' 
      },
      fb_tonygists1: { 
        accessToken: siteSettings?.socialFbPageToken2 || '', 
        pageId: siteSettings?.socialFbPageId2 || '' 
      },
      fb_tonygists2: { 
        accessToken: siteSettings?.socialFbPageToken3 || '', 
        pageId: siteSettings?.socialFbPageId3 || '' 
      },
      ig_tonygists: { 
        accessToken: siteSettings?.socialIgToken || '', 
        pageId: siteSettings?.socialIgUserId || '' 
      },
      tw_tonygists1: { 
        accessToken: siteSettings?.socialTwitterToken || '' 
      }
    };

    const isLive = !!siteSettings?.socialLiveModeActive;

    const res = await fetchAdminApi('/api/social/publish', {
      method: 'POST',
      body: JSON.stringify({
        post,
        configs: configsMap,
        isLiveMode: isLive
      })
    });

    if (!res.ok) {
      throw new Error(`Social syndication proxy failed with HTTP status ${res.status}`);
    }

    const payload = await res.json();
    if (payload.success && payload.results) {
      const currentSync = post.socialSync || {};
      const mergedSync = {
        fb_tonygists: payload.results.fb_tonygists || currentSync.fb_tonygists,
        fb_tonygists1: payload.results.fb_tonygists1 || currentSync.fb_tonygists1,
        fb_tonygists2: payload.results.fb_tonygists2 || currentSync.fb_tonygists2,
        ig_tonygists: payload.results.ig_tonygists || currentSync.ig_tonygists,
        tw_tonygists1: payload.results.tw_tonygists1 || currentSync.tw_tonygists1
      };

      // Persist the outcomes on the BlogPost document node in Cloud Firestore (durable persistence)
      const freshPost = {
        ...post,
        socialSync: mergedSync
      };
      await saveBlogPost(freshPost);
      return mergedSync;
    }
    throw new Error("Invalid reply packet structure from API proxy.");
  };

  // Trigger loading details independently and concurrently in the background
  async function reloadAllAdminData() {
    if (reloadInflightRef.current) return;
    reloadInflightRef.current = true;
    setIsLoading(true);
    setAdminFetchError(null);

    // Promise wrapper with individual timeout guard
    const withGuard = <T,>(p: Promise<T>, fallback: T, timeoutMs = 15000): Promise<T> => {
      let timer: any;
      const timeout = new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), timeoutMs);
      });
      return Promise.race([
        p.then(res => { clearTimeout(timer); return res; }).catch(() => fallback),
        timeout
      ]);
    };

    setSubscribersError(null);
    setIsLoadingSubscribers(true);
    try {
      const subscribersPromise = fetchSubscribers(user?.email || undefined);

      const results = await Promise.allSettled([
        withGuard(fetchBlogPosts(undefined, true, true), FALLBACK_POSTS),
        fetchAdminComments(),
        withGuard(fetchServices(), FALLBACK_SERVICES),
        withGuard(fetchProducts(), FALLBACK_PRODUCTS),
        withGuard(fetchPortfolio(), FALLBACK_PORTFOLIO),
        withGuard(fetchAboutMembers(), DEFAULT_ABOUT_MEMBERS),
        withGuard(fetchInquiries(), SAMPLE_INQUIRIES),
        subscribersPromise,
        withGuard(fetchAllOrders(), []),
        withGuard(fetchSiteSettings(), null),
        withGuard(fetchAds(), []),
        withGuard(fetchHtmlSnippets(), []),
        withGuard(fetchCertifications(), []),
        withGuard(fetchContactHubs(), []),
        withGuard(fetchTestimonials(), []),
        withGuard(fetchDownloads(), []),
        withGuard(fetchInfoPages(), []),
        withGuard(fetchAllUsers(), []),
        withGuard(fetchCommunityGuidelines(), DEFAULT_COMMUNITY_GUIDELINES)
      ]);

      if (results[0].status === 'fulfilled' && Array.isArray(results[0].value) && results[0].value.length > 0) {
        setPosts(results[0].value as BlogPost[]);
      } else {
        setPosts(prev => prev.length > 0 ? prev : FALLBACK_POSTS);
      }

      if (results[1].status === 'fulfilled' && Array.isArray(results[1].value)) {
        setComments(results[1].value as Comment[]);
      }

      if (results[2].status === 'fulfilled' && results[2].value) setServices(results[2].value as TechService[]);
      if (results[3].status === 'fulfilled' && results[3].value) setProducts(results[3].value as TechProduct[]);
      if (results[4].status === 'fulfilled' && results[4].value) setPortfolio(results[4].value as PortfolioItem[]);
      if (results[5].status === 'fulfilled' && Array.isArray(results[5].value) && results[5].value.length > 0) {
        setMembers(results[5].value as AboutMember[]);
      } else {
        setMembers(prev => prev.length > 0 ? prev : DEFAULT_ABOUT_MEMBERS);
      }

      if (results[6].status === 'fulfilled' && Array.isArray(results[6].value) && results[6].value.length > 0) {
        setInquiries(results[6].value as Inquiry[]);
      } else {
        setInquiries(prev => prev.length > 0 ? prev : SAMPLE_INQUIRIES);
      }

      const subResult = results[7];
      if (subResult.status === 'fulfilled' && Array.isArray(subResult.value) && subResult.value.length > 0) {
        setSubscribers(subResult.value as Subscriber[]);
        setSubscribersError(null);
      } else if (subResult.status === 'fulfilled' && Array.isArray(subResult.value)) {
        setSubscribers(prev => prev.length > 0 ? prev : (subResult.value as Subscriber[]));
        setSubscribersError(null);
      } else {
        const subErr = subResult.status === 'rejected'
          ? (subResult.reason?.message || 'Unable to load real subscriber records from the database.')
          : 'Unable to load real subscriber records from the database.';
        setSubscribersError(subErr);
      }
      setIsLoadingSubscribers(false);

      if (results[8].status === 'fulfilled' && results[8].value) setOrders(results[8].value as Order[]);
      if (results[9].status === 'fulfilled' && results[9].value) setSiteSettings(results[9].value as SiteSettings);
      if (results[10].status === 'fulfilled' && results[10].value) setAds(results[10].value as AdPlacement[]);
      if (results[11].status === 'fulfilled' && results[11].value) setHtmlSnippets(results[11].value as CustomHtmlSnippet[]);
      if (results[12].status === 'fulfilled' && results[12].value) setCertifications(results[12].value as Certification[]);
      if (results[13].status === 'fulfilled' && results[13].value) setContactHubs(results[13].value as ContactHub[]);
      if (results[14].status === 'fulfilled' && results[14].value) setTestimonials(results[14].value as Testimonial[]);
      if (results[15].status === 'fulfilled' && results[15].value) setDownloads(results[15].value as DownloadItem[]);
      if (results[16].status === 'fulfilled' && results[16].value) setInfoPages(results[16].value as InfoPage[]);
      if (results[17].status === 'fulfilled' && results[17].value) setSiteUsers(results[17].value as SiteUser[]);
      if (results[18].status === 'fulfilled' && results[18].value) setGuidelinesList(results[18].value as CommunityGuidelineSection[]);

      const rejectedCount = results.filter((r, idx) => idx !== 7 && r.status === 'rejected').length;
      if (rejectedCount > 0) {
        setAdminFetchError(`${rejectedCount} remote service(s) timed out. Using current cached operational data.`);
      }
    } catch (err) {
      console.warn("Administration folders refresh warning:", err);
      setAdminFetchError("Database response delay encountered. Interface restored with safe fallback data.");
    } finally {
      reloadInflightRef.current = false;
      setIsLoading(false);
    }
  }

  useEffect(() => {
    reloadAllAdminData();

    let active = true;
    const unsubPosts = subscribeToBlogPosts((data) => {
      if (active && Array.isArray(data) && data.length > 0) setPosts(data);
    }, undefined, true);
    const unsubComments = subscribeToComments((data) => {
      if (active && Array.isArray(data) && data.length > 0) setComments(data);
    }, undefined, false);
    const onCommentsUpdated = () => {
      fetchAdminComments()
        .then((list) => { if (active) setComments(list); })
        .catch(() => {});
    };
    window.addEventListener('tonygists:comments-updated', onCommentsUpdated);
    const unsubServices = subscribeToServices((data) => {
      if (active) setServices(data);
    });
    const unsubProducts = subscribeToProducts((data) => {
      if (active) setProducts(data);
    });
    const unsubAds = subscribeToAds((data) => {
      if (active) setAds(data);
    });
    const unsubDownloads = subscribeToDownloads((data) => {
      if (active) setDownloads(data);
    });
    const unsubSettings = subscribeToSiteSettings((data) => {
      if (active) setSiteSettings(data);
    });
    const unsubSubscribers = subscribeToSubscribers(
      (data) => {
        if (active && Array.isArray(data)) {
          setSubscribers(data);
          setSubscribersError(null);
          setIsLoadingSubscribers(false);
        }
      },
      (err) => {
        if (active) {
          setSubscribers((current) => {
            if (current.length === 0) {
              setSubscribersError(err?.message || 'Unable to load real subscriber records from the database.');
            }
            return current;
          });
          setIsLoadingSubscribers(false);
        }
      },
      user?.email || undefined,
      { skipInitialFetch: true, shouldPause: () => isBroadcastActiveRef.current }
    );
    const unsubHtmlSnippets = subscribeToHtmlSnippets((data) => {
      if (active && Array.isArray(data)) setHtmlSnippets(data);
    });

    return () => {
      active = false;
      window.removeEventListener('tonygists:comments-updated', onCommentsUpdated);
      unsubPosts();
      unsubComments();
      unsubServices();
      unsubProducts();
      unsubAds();
      unsubDownloads();
      unsubSettings();
      unsubSubscribers();
      unsubHtmlSnippets();
    };
  }, []);

  useEffect(() => {
    if (activeAdminSection !== 'comments') return;
    let active = true;
    fetchAdminComments()
      .then((list) => { if (active) setComments(list); })
      .catch(() => {});
    return () => { active = false; };
  }, [activeAdminSection]);

  // Sync Rich Text Visual editor innerHTML with editingPost.content when modal state changes or switches tabs
  useEffect(() => {
    if (isBlogModalOpen && blogEditorTab === 'visual' && blogEditorRef.current) {
      if (blogEditorRef.current.innerHTML !== (editingPost.content || '')) {
        blogEditorRef.current.innerHTML = editingPost.content || '';
      }
    }
  }, [isBlogModalOpen, blogEditorTab, editingPost.content]);

  useEffect(() => {
    if (activeAdminSection === 'newsletter' || activeAdminSection === 'subscribers') {
      fetchNewsletterLogs();
      loadDraftsList();
      if (subscribers.length === 0 && !isLoadingSubscribers && !isRefreshingSubs) {
        handleRefreshSubscribers();
      }
      try {
        const storedEdit = sessionStorage.getItem('tonygists_edit_newsletter');
        if (storedEdit) {
          sessionStorage.removeItem('tonygists_edit_newsletter');
          const parsed = JSON.parse(storedEdit);
          handleEditSentNewsletter(parsed);
        }
      } catch (e) {}
    }
  }, [activeAdminSection]);

  useEffect(() => {
    if (user?.email && (subscribers.length === 0 || subscribersError) && !isLoadingSubscribers && !isRefreshingSubs && !isBroadcastActiveRef.current) {
      handleRefreshSubscribers();
    }
  }, [user?.email]);

  // Comments moderator callbacks
  const handleApproveComment = async (id: string) => {
    try {
      await approveComment(id);
      setComments(prev => prev.map(c => c.id === id ? { ...c, isApproved: true, status: 'published' } : c));
    } catch (err) {
      alert("Verification write failed. Protect keys rule check.");
    }
  };

  const handleHideComment = async (id: string) => {
    try {
      await hideComment(id);
      setComments(prev => prev.map(c => c.id === id ? { ...c, isApproved: false, status: 'hidden' } : c));
    } catch (err) {
      alert("Failed to hide comment.");
    }
  };

  const handleDeleteComment = async (id: string) => {
    if (!confirm("Are you sure you want to delete this comment?")) return;
    try {
      await deleteComment(id);
      setComments(prev => prev.filter(c => c.id !== id));
    } catch (err) {
      alert("Deletions rejected by server shields.");
    }
  };

  // Orders upgrade trigger
  const handleUpdateOrderStatus = async (id: string, status: 'completed' | 'failed') => {
    try {
      await updateOrderStatus(id, status);
      setOrders(prev => prev.map(o => o.id === id ? { ...o, paymentStatus: status } : o));
    } catch (err) {
      alert("Order update rejected.");
    }
  };

  // ------------------------------------------
  // Blogger XML Import execution
  // ------------------------------------------
  const handleXmlUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.zip')) {
      try {
        const zip = new JSZip();
        const buffer = await file.arrayBuffer();
        const loadedZip = await zip.loadAsync(buffer);
        
        // Find all XML files nested inside the zip archive recursively
        const xmlFiles = Object.keys(loadedZip.files).filter(filename => 
          filename.toLowerCase().endsWith('.xml') && !filename.includes('__MACOSX')
        );

        if (xmlFiles.length === 0) {
          alert("We couldn't find any XML backups inside this .zip file. Please extract it or select a valid Blogger .xml file.");
          return;
        }

        // Try to parse them to locate valid Blogger database feeds and merge them all!
        let combinedPosts: any[] = [];
        let combinedComments: any[] = [];
        let combinedCategories: string[] = [];
        let totalEntries = 0;
        let matchedFiles: string[] = [];
        let primaryXmlContent = '';

        for (const xmlFile of xmlFiles) {
          const content = await loadedZip.files[xmlFile].async('string');
          try {
            const parsed = parseBloggerXML(content);
            if (parsed && (parsed.posts.length > 0 || parsed.comments.length > 0)) {
              if (!primaryXmlContent) {
                primaryXmlContent = content; // For preview/cache backup purposes
              }
              // Combine them with duplicate prevention by slug/ID
              parsed.posts.forEach(post => {
                if (!combinedPosts.some(p => p.id === post.id || p.slug === post.slug)) {
                  combinedPosts.push(post);
                }
              });
              parsed.comments.forEach(comment => {
                if (!combinedComments.some(c => c.id === comment.id)) {
                  combinedComments.push(comment);
                }
              });
              parsed.categories.forEach(cat => {
                if (!combinedCategories.includes(cat)) {
                  combinedCategories.push(cat);
                }
              });
              totalEntries += parsed.totalEntries;
              matchedFiles.push(xmlFile.split('/').pop() || xmlFile);
            }
          } catch (e) {
            // Keep looking through nested files
          }
        }

        if (combinedPosts.length > 0) {
          setBloggerXmlFileText(primaryXmlContent || 'Takeout ZIP Archive Mode');
          setImportResults({
            posts: combinedPosts,
            comments: combinedComments,
            categories: combinedCategories,
            totalEntries: totalEntries
          });
          setXmlMigrationSuccess(`Extracted, processed, and merged Blogger Takeout XML files successfully! Valid documents loaded from: ${matchedFiles.join(', ')}`);
        } else {
          alert("No valid Blogger export fallback backup XML files were found inside your Takeout ZIP.\n\nPlease go to your Blogger dashboard and export a valid backup XML:\n1. Go to Blogger Settings\n2. Scroll down to the 'Manage blog' section\n3. Click 'Back up content' and download your correct XML database backup file.");
        }
      } catch (err: any) {
        alert("Failed to unzip or parse archive file: " + (err.message || err));
      }
    } else {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setBloggerXmlFileText(text);
        try {
          const parsed = parseBloggerXML(text);
          setImportResults(parsed);
          setXmlMigrationSuccess('');
        } catch (err: any) {
          alert(err.message || "Could not parse standard Blogspot Atom Feed. Please ensure your XML was exported from Blogger Settings > Manage blog > Back up content.");
          setImportResults(null);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleExecuteXmlMigration = async () => {
    if (!importResults) return;
    setIsMigratingXml(true);
    setXmlMigrationSuccess('');
    let postsImported = 0;
    try {
      for (const post of importResults.posts) {
        await saveBlogPost(post);
        postsImported++;
      }
      setXmlMigrationSuccess(`Successfully migrated ${postsImported} posts and linked older comments into your new live Firestore database!`);
      setImportResults(null);
      setBloggerXmlFileText('');
      reloadAllAdminData();
    } catch (err) {
      alert(`Migration error. Blocked at index: ${postsImported}`);
    } finally {
      setIsMigratingXml(false);
    }
  };

  const handleClearUploadedXml = () => {
    setBloggerXmlFileText('');
    setImportResults(null);
    setXmlMigrationSuccess('');
    const fileInput = document.getElementById('blogger-xml-input') as HTMLInputElement | null;
    if (fileInput) {
      fileInput.value = '';
    }
  };

  // ------------------------------------------
  // CRUD actions builders (POSTS)
  // ------------------------------------------
  const handleOpenBlogPostEd = (item?: BlogPost) => {
    setEditingPost(item ? { 
      ...item, 
      slug: item.slug || (item.title ? generateSeoSlug(item.title) : '') 
    } : {
      title: '',
      slug: '',
      content: siteSettings?.postTemplate || '',
      summary: '',
      category: 'Technology',
      tags: [],
      authorName: 'Tony Odijie',
      authorEmail: 'tonygists@gmail.com',
      imageUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60'
    });
    setIsBlogModalOpen(true);
  };

  const handleSavePostForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let finalPost = { ...editingPost };
      if (siteSettings?.postTemplate && siteSettings.postTemplate.trim()) {
        const trimmedTemplate = siteSettings.postTemplate.trim();
        const currentContent = finalPost.content || '';
        if (!currentContent.includes(trimmedTemplate)) {
          finalPost.content = `${currentContent}\n\n${trimmedTemplate}`;
        }
      }
      const savedId = await saveBlogPost(finalPost);
      setIsBlogModalOpen(false);
      
      // Fetch fresh blog post lists immediately to locate the newly created/updated entity with standard values
      const freshPostList = await fetchBlogPosts(undefined, true, true);
      setPosts(freshPostList);
      
      const createdPost = freshPostList.find(p => p.id === savedId || p.slug === editingPost.slug);
      if (createdPost) {
        // Automatically syndicate to all 5 requested social media profiles
        try {
          await syndicateBlogPost(createdPost);
        } catch (socialErr) {
          console.warn("Automated Social Media Syndication trigger experienced connection limits:", socialErr);
        }
      }
      
      alert(`Article permanently saved to production database!\n\nPost ID: ${savedId}\nSlug: ${createdPost?.slug || editingPost.slug || savedId}`);
      reloadAllAdminData();
    } catch (err: any) {
      alert(`Publication failed: ${err?.message || String(err)}`);
    }
  };

  const handleDeletePost = async (id: string) => {
    if (!confirm("Are you sure you want to permanently delete this post?")) return;
    try {
      const targetPost = posts.find(p => p.id === id || p.slug === id);
      await deleteBlogPost(id, targetPost);
      // Only when the database operation succeeds:
      setPosts(prev => prev.filter(p => p.id !== id && p.slug !== id && p.id !== targetPost?.id && p.slug !== targetPost?.slug));
      setSelectedBlogAdminIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      alert("Post deleted permanently");
      reloadAllAdminData();
    } catch (err: any) {
      // If deletion fails, display an error message and do NOT remove it from UI state
      alert("Delete failed: " + (err?.message || err));
    }
  };

  // ------------------------------------------
  // CRUD actions builders (CUSTOM HTML SNIPPETS)
  // ------------------------------------------
  const getHtmlDraftKey = (id?: string) => `tg_html_unsaved_draft_${id || 'new'}`;

  useEffect(() => {
    if (!isHtmlModalOpen || !editingHtml?.id) return;
    const key = getHtmlDraftKey(editingHtml.id);
    const currentCode = editingHtml.code || '';
    try {
      if (currentCode !== originalEditingHtml.code && currentCode.trim().length > 0) {
        localStorage.setItem(
          key,
          JSON.stringify({
            title: editingHtml.title || '',
            code: currentCode,
            placement: editingHtml.placement || 'head',
            isActive: Boolean(editingHtml.isActive ?? editingHtml.enabled ?? true),
            savedAt: new Date().toISOString()
          })
        );
      } else {
        localStorage.removeItem(key);
      }
    } catch {}
  }, [
    isHtmlModalOpen,
    editingHtml?.id,
    editingHtml?.title,
    editingHtml?.code,
    editingHtml?.placement,
    editingHtml?.isActive,
    editingHtml?.enabled,
    originalEditingHtml.code
  ]);

  const handleOpenHtmlEd = (item?: CustomHtmlSnippet) => {
    const isAct = item ? Boolean(item.isActive ?? item.enabled ?? false) : true;
    const targetId = item?.id || `snippet_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 5)}`;
    const initialObj: Partial<CustomHtmlSnippet> = item
      ? { ...item, isActive: isAct, enabled: isAct }
      : {
          id: targetId,
          title: '',
          code: '',
          placement: 'head',
          isActive: true,
          enabled: true
        };

    setEditingHtml(initialObj);
    setOriginalEditingHtml({
      code: item?.code || '',
      version: item?.version,
      updatedAt: typeof item?.updatedAt === 'string' ? item.updatedAt : undefined,
      isExisting: Boolean(item)
    });
    setHtmlFormError(null);
    setHtmlConflictState(null);
    setConfirmOverwriteHtml(false);
    setShowHtmlHistory(false);

    // Check for unsaved local recovery draft ONLY if it differs from DB version
    let foundDraft: typeof recoverableHtmlDraft = null;
    try {
      const draftKey = item ? getHtmlDraftKey(item.id) : getHtmlDraftKey('new');
      const rawDraft = typeof localStorage !== 'undefined' ? localStorage.getItem(draftKey) : null;
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && typeof parsed.code === 'string' && parsed.code !== (item?.code || '') && parsed.code.trim().length > 0) {
          foundDraft = {
            title: String(parsed.title || item?.title || ''),
            code: parsed.code,
            placement: parsed.placement || item?.placement || 'head',
            isActive: Boolean(parsed.isActive ?? true),
            savedAt: String(parsed.savedAt || new Date().toISOString())
          };
        }
      }
    } catch {}
    setRecoverableHtmlDraft(foundDraft);
    setIsHtmlModalOpen(true);
  };

  const handleCloseHtmlModal = () => {
    setIsHtmlModalOpen(false);
    setEditingHtml({});
    setHtmlFormError(null);
    setHtmlConflictState(null);
    setConfirmOverwriteHtml(false);
    setRecoverableHtmlDraft(null);
    setShowHtmlHistory(false);
  };

  const handleSaveHtmlForm = async (
    e?: React.FormEvent,
    explicitActive?: boolean,
    opts?: { forceOverwrite?: boolean; skipReplaceConfirm?: boolean }
  ) => {
    if (e) e.preventDefault();
    if (isSavingHtml) return;

    setHtmlFormError(null);
    setHtmlConflictState(null);

    const gadgetId = String(editingHtml.id || '').trim();
    const title = String(editingHtml.title || '').trim();
    const rawCode = typeof editingHtml.code === 'string' ? editingHtml.code : '';

    if (!gadgetId) {
      setHtmlFormError('Missing gadget identifier. Please close and reopen the editor.');
      return;
    }
    if (!title) {
      setHtmlFormError('Please enter a Gadget Title / Name before saving.');
      return;
    }
    if (!rawCode.trim()) {
      setHtmlFormError('HTML / Script Source Code cannot be empty. Existing saved HTML was preserved without overwriting.');
      return;
    }

    const isReplacingExistingCode =
      originalEditingHtml.isExisting &&
      originalEditingHtml.code.trim().length > 0 &&
      rawCode !== originalEditingHtml.code;

    if (isReplacingExistingCode && !opts?.skipReplaceConfirm && !confirmOverwriteHtml && !opts?.forceOverwrite) {
      setConfirmOverwriteHtml(true);
      return;
    }

    const isAct = explicitActive !== undefined
      ? explicitActive
      : Boolean(editingHtml.isActive !== false && editingHtml.enabled !== false);

    setIsSavingHtml(true);
    try {
      const toSave: CustomHtmlSnippet = {
        ...(editingHtml as CustomHtmlSnippet),
        id: gadgetId,
        title,
        code: rawCode,
        placement: editingHtml.placement || 'head',
        isActive: isAct,
        enabled: isAct
      };

      const saved = await saveHtmlSnippet(toSave, {
        expectedVersion: originalEditingHtml.version,
        expectedUpdatedAt: originalEditingHtml.updatedAt,
        forceOverwrite: opts?.forceOverwrite
      });

      // Clear temporary draft ONLY after authoritative DB save confirmation
      try {
        localStorage.removeItem(getHtmlDraftKey(gadgetId));
        localStorage.removeItem(getHtmlDraftKey('new'));
      } catch {}

      setHtmlSnippets(prev => {
        const idx = prev.findIndex(s => s.id === saved.id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = saved;
          return updated;
        }
        return [saved, ...prev];
      });

      // Confirm persisted list with cache-busted re-fetch
      fetchHtmlSnippets({ throwOnError: true })
        .then(freshList => setHtmlSnippets(freshList))
        .catch(() => {});

      handleCloseHtmlModal();
      setHtmlActionFeedback({
        id: saved.id,
        text: isAct
          ? `Saved to database (v${saved.version || 1}) & permanently activated live`
          : `Saved to database (v${saved.version || 1}) as disabled draft`,
        isError: false
      });
      setTimeout(() => {
        setHtmlActionFeedback(prev => prev?.id === saved.id ? null : prev);
      }, 5000);
    } catch (err: any) {
      if (err instanceof HtmlSnippetSaveError && err.conflict && err.latest) {
        setHtmlConflictState({
          message: err.message,
          latest: err.latest
        });
      } else {
        setHtmlFormError(err?.message || 'Failed to persist HTML code to database. Your draft is safely preserved below so you can retry.');
      }
    } finally {
      setIsSavingHtml(false);
      setConfirmOverwriteHtml(false);
    }
  };

  const handleDeleteHtml = async (id: string) => {
    if (!id || deletingHtmlId === id || togglingHtmlId === id) return;
    setConfirmDeleteHtmlId(null);
    setDeletingHtmlId(id);
    setTogglingHtmlId(id);
    try {
      await deleteHtmlSnippet(id);
      setHtmlSnippets(prev => prev.filter(s => s.id !== id));
      try {
        localStorage.removeItem(getHtmlDraftKey(id));
      } catch {}
      setHtmlActionFeedback({
        id: 'global-html-status',
        text: 'HTML code deleted successfully.',
        isError: false
      });
      setTimeout(() => {
        setHtmlActionFeedback(prev => prev?.id === 'global-html-status' ? null : prev);
      }, 5000);
    } catch (err: any) {
      setHtmlActionFeedback({
        id,
        text: 'Delete failed: ' + (err?.message || 'Unable to delete HTML code. Please try again.'),
        isError: true
      });
    } finally {
      setDeletingHtmlId(null);
      setTogglingHtmlId(null);
    }
  };

  // CRUD for Services
  const handleOpenServiceEd = (item?: TechService) => {
    setEditingService(item ? { 
      ...item,
      screenshots: item.screenshots || [],
      videoUrls: item.videoUrls || []
    } : {
      id: 'srv_' + Math.random().toString(36).substr(2, 5),
      title: '',
      description: '',
      features: ['24/7 technical support included'],
      price: '₦',
      imageKey: 'Globe',
      slug: '',
      screenshots: [],
      videoUrls: []
    });
    setNewMediaUrl('');
    setIsServiceModalOpen(true);
  };

  const handleSaveServiceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService.id || !editingService.title) return;
    try {
      // Auto assign slug
      editingService.slug = editingService.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await saveService(editingService as TechService);
      setIsServiceModalOpen(false);
      reloadAllAdminData();
    } catch (err) {
      alert("Write error.");
    }
  };

  // CRUD for Products
  const handleOpenProductEd = (item?: TechProduct) => {
    setEditingProduct(item ? { 
      ...item,
      screenshots: item.screenshots || [],
      videoUrls: item.videoUrls || []
    } : {
      id: 'prod_' + Math.random().toString(36).substr(2, 5),
      title: '',
      description: '',
      features: [],
      screenshots: ['https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&auto=format&fit=crop&q=60'],
      videoUrls: [],
      price: '₦',
      demoUrl: '#demo',
      downloadUrl: '',
      imageKey: 'MonitorCheck',
      slug: ''
    });
    setNewMediaUrl('');
    setIsProductModalOpen(true);
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct.id || !editingProduct.title) return;
    try {
      editingProduct.slug = editingProduct.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await saveProduct(editingProduct as TechProduct);
      setIsProductModalOpen(false);
      reloadAllAdminData();
    } catch (err) {
      alert("Write error.");
    }
  };

  // Site Settings mutations
  const handlePersistSiteSettingsObject = async (nextSettings: SiteSettings): Promise<SiteSettings> => {
    const saved = await updateSiteSettings(nextSettings);
    const freshSettings = await fetchSiteSettings().catch(() => saved);
    setSiteSettings(freshSettings);
    try {
      if (typeof window !== 'undefined' && freshSettings) {
        sessionStorage.setItem('tg_site_settings', JSON.stringify(freshSettings));
      }
    } catch {}
    if (onSettingsSaved) {
      await Promise.resolve(onSettingsSaved());
    }
    return freshSettings;
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSettings) {
      alert("Error: Settings are not loaded yet.");
      return false;
    }
    
    // Validate data
    if (!siteSettings.contactPhone || siteSettings.contactPhone.trim() === '') {
      alert("Validation Error: Contact phone number cannot be empty.");
      return false;
    }
    if (!siteSettings.contactEmail || siteSettings.contactEmail.trim() === '') {
      alert("Validation Error: Contact email address cannot be empty.");
      return false;
    }
    if (!siteSettings.whatsappNumber || siteSettings.whatsappNumber.trim() === '') {
      alert("Validation Error: WhatsApp number cannot be empty.");
      return false;
    }

    try {
      await handlePersistSiteSettingsObject(siteSettings);
      alert("Saved successfully. Settings updated on the cloud database!");
      return true;
    } catch (err: any) {
      alert(`Settings write failed: ${err?.message || err}`);
      return false;
    }
  };

  // --- Donations & Payment Settings mutations ---
  const handleSaveDonationSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setDonationError('');
    setDonationSaveStatus('');

    // Validation
    const paystackUrl = siteSettings.donationPaystackUrl?.trim() || '';
    if (siteSettings.donationShowPaystack !== false && paystackUrl) {
      if (!paystackUrl.startsWith('http://') && !paystackUrl.startsWith('https://')) {
        setDonationError("Validation Error: Paystack Payment URL must start with https:// or http://");
        return;
      }
    }

    const paypalEmail = siteSettings.donationPaypalEmail?.trim() || '';
    if (siteSettings.donationShowPaypal !== false) {
      if (!paypalEmail || !paypalEmail.includes('@')) {
        setDonationError("Validation Error: PayPal account email must be a valid email address (e.g. tonyonosemudiana@yahoo.com).");
        return;
      }
    }

    const paypalUrl = siteSettings.donationPaypalUrl?.trim() || '';
    if (paypalUrl && !paypalUrl.startsWith('http://') && !paypalUrl.startsWith('https://')) {
      setDonationError("Validation Error: PayPal direct link URL must start with https:// or http://");
      return;
    }

    setIsSavingDonation(true);
    try {
      await updateSiteSettings(siteSettings);
      const freshSettings = await fetchSiteSettings();
      setSiteSettings(freshSettings);
      setDonationSaveStatus("Donation & payment settings successfully saved and synced across cloud database!");
      if (onSettingsSaved) {
        onSettingsSaved();
      }
      setTimeout(() => setDonationSaveStatus(''), 6000);
    } catch (err: any) {
      setDonationError(`Settings save failed: ${err?.message || err}`);
    } finally {
      setIsSavingDonation(false);
    }
  };

  const handleResetDonationDefaults = () => {
    if (!confirm("Reset all Donation and Payment settings to the recommended defaults? (Paystack: https://paystack.shop/pay/tonygists, PayPal: tonyonosemudiana@yahoo.com)")) {
      return;
    }
    setSiteSettings(prev => ({
      ...prev,
      donationPageEnabled: true,
      donationPageTitle: "Donations / Payment",
      donationHeroTitle: "Support TonyGists",
      donationHeroSubtitle: "Help Us Keep Building and Serving",
      donationIntroText: "Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.\n\nEvery contribution, no matter the size, makes a difference in helping us maintain and expand our services for students, schools, organizations, and the wider community.",
      donationSupportText: "We provide different payment options so that supporters can choose the method that is most convenient for them.",
      donationShowPaystack: true,
      donationPaystackUrl: "https://paystack.shop/pay/tonygists",
      donationPaystackButtonLabel: "Pay with Paystack",
      donationShowPaypal: true,
      donationPaypalEmail: "tonyonosemudiana@yahoo.com",
      donationPaypalUrl: "",
      donationPaypalButtonLabel: "Pay with PayPal",
      donationShowHomepageCta: true,
      donationHomepageCtaText: "Support TonyGists",
      donationHomepageCtaSubtitle: "Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services. We accept Paystack and PayPal.",
      donationOpenInNewTab: true,
      donationShowInNav: true,
      donationShowInFooter: true,
      donationThankYouMessage: "We sincerely appreciate your generosity and partnership in supporting our work.\n\nFor confirmation, custom payment methods, or sponsorship inquiries, please reach out to us."
    }));
    setDonationSaveStatus("Default donation settings loaded into form. Click 'Save Changes' to update the database.");
  };

  // --- Portfolio mutations ---
  const handleOpenPortfolioCreate = () => {
    setEditingPortfolio({
      id: '',
      title: '',
      description: '',
      category: 'Education',
      imageUrl: '',
      clientName: '',
      completionDate: new Date().toISOString().split('T')[0],
      testimonial: '',
      caseStudy: '',
      images: []
    });
    setIsPortfolioModalOpen(true);
  };

  const handleOpenPortfolioEdit = (item: PortfolioItem) => {
    setEditingPortfolio({
      ...item,
      title: item.title || '',
      category: item.category || '',
      clientName: item.clientName || '',
      completionDate: item.completionDate || '',
      imageUrl: item.imageUrl || item.featuredImageUrl || '',
      featuredImageUrl: item.featuredImageUrl || item.imageUrl || '',
      description: item.description || item.shortDescription || '',
      shortDescription: item.shortDescription || item.description || '',
      testimonial: item.testimonial || item.testimonialQuote || '',
      caseStudy: item.caseStudy || item.caseStudyContent || '',
      images: item.images || item.additionalImages || []
    });
    setIsPortfolioModalOpen(true);
  };

  const handleSavePortfolioForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPortfolio.title || !editingPortfolio.category) {
      alert("Please fill in title and category.");
      return;
    }
    try {
      const targetId = editingPortfolio.id || 'port_' + Math.random().toString(36).substr(2, 9).toUpperCase();
      const payload: PortfolioItem = {
        id: targetId,
        slug: editingPortfolio.slug || editingPortfolio.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        title: editingPortfolio.title,
        shortDescription: editingPortfolio.shortDescription || editingPortfolio.description || '',
        description: editingPortfolio.description || '',
        category: editingPortfolio.category,
        imageUrl: editingPortfolio.imageUrl || 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=400',
        featuredImageUrl: editingPortfolio.featuredImageUrl || editingPortfolio.imageUrl || 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=400',
        clientName: editingPortfolio.clientName || 'General Client',
        completionDate: editingPortfolio.completionDate || new Date().toISOString().split('T')[0],
        testimonial: editingPortfolio.testimonial || '',
        caseStudy: editingPortfolio.caseStudy || '',
        images: editingPortfolio.images || [],
        published: editingPortfolio.published ?? true
      };

      await savePortfolioItem(payload);
      setIsPortfolioModalOpen(false);
      setEditingPortfolio({});
      reloadAllAdminData();
    } catch (err) {
      alert("Error saving portfolio item.");
    }
  };

  const handleDeletePortfolio = async (id: string) => {
    if (!confirm("Are you sure you want to delete this portfolio case study?")) return;
    try {
      await deletePortfolioItem(id);
      reloadAllAdminData();
    } catch (err) {
      alert("Error deleting portfolio item.");
    }
  };

  // --- About member mutations ---
  const handleOpenMemberCreate = () => {
    setEditingMember({
      id: '',
      name: '',
      role: '',
      bio: '',
      avatar: '',
      skills: [],
      socialLinks: { linkedin: '', twitter: '', email: '', github: '', website: '' },
      displayOrder: (members.length || 0) + 1,
      published: true
    });
    setIsMemberModalOpen(true);
  };

  const handleSeedDefaultSpecialists = async () => {
    if (!confirm("This will load and synchronize official TonyGists Technical Specialists (including Tony Odijie - Manager / CEO) to your database. Continue?")) return;
    try {
      const seeded = await seedDefaultAboutMembers();
      setMembers(seeded);
      await reloadAllAdminData();
      alert("Official Technical Specialists have been loaded and synchronized!");
    } catch (err: any) {
      alert("Error loading specialists: " + (err?.message || err));
    }
  };

  const handleOpenMemberEdit = (member: AboutMember) => {
    setEditingMember({
      ...member,
      socialLinks: member.socialLinks || { linkedin: '', twitter: '', email: '', github: '', website: '' }
    });
    setIsMemberModalOpen(true);
  };

  const handleSaveMemberForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember.name || !editingMember.role) {
      alert("Please fill in Specialist Name and Designation Role.");
      return;
    }
    try {
      const targetId = editingMember.id || 'member_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      
      let skillsList: string[] = [];
      if (typeof editingMember.skills === 'string') {
        skillsList = (editingMember.skills as string).split(',').map((s: string) => s.trim()).filter(Boolean);
      } else if (Array.isArray(editingMember.skills)) {
        skillsList = editingMember.skills;
      }

      const payload: AboutMember = {
        id: targetId,
        name: editingMember.name.trim(),
        role: editingMember.role.trim(),
        bio: editingMember.bio || '',
        avatar: editingMember.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
        skills: skillsList,
        socialLinks: editingMember.socialLinks || {},
        displayOrder: editingMember.displayOrder !== undefined ? Number(editingMember.displayOrder) : 1,
        published: editingMember.published !== false
      };

      await saveAboutMember(payload);
      setIsMemberModalOpen(false);
      setEditingMember({});
      const freshMembers = await fetchAboutMembers();
      setMembers(freshMembers);
      alert("Specialist saved successfully in the database.");
    } catch (err: any) {
      console.error("Error saving about specialist: ", err);
      alert("Error saving about specialist: " + (err?.message || err));
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (!id) {
      alert("Invalid specialist ID.");
      return;
    }
    const targetMember = members.find(m => m.id === id);
    const targetName = targetMember ? targetMember.name : id;
    if (!confirm(`Are you sure you want to permanently delete specialist "${targetName}" from the database cluster? This action will immediately remove the specialist from the public website.`)) {
      return;
    }

    setDeletingMemberId(id);
    try {
      // 1. Delete from Firestore database collection using the exact document ID
      await deleteAboutMember(id);

      // 2. Fetch fresh verified database snapshot
      const freshMembers = await fetchAboutMembers();
      setMembers(freshMembers);

      alert(`Specialist "${targetName}" deleted successfully from the cloud database!`);
    } catch (err: any) {
      console.error("Error deleting specialist from database:", err);
      alert("Error deleting specialist from database: " + (err?.message || err));
    } finally {
      setDeletingMemberId(null);
    }
  };

  // --- Certifications mutations ---
  const handleOpenCertCreate = () => {
    setEditingCert({
      id: '',
      title: '',
      issuer: 'Custom',
      date: '',
      credentialId: '',
      description: '',
      skills: [],
      verificationUrl: '',
      featured: false,
      securityHash: ''
    });
    setSkillsText('');
    setIsCertModalOpen(true);
  };

  const handleOpenCertEdit = (cert: Certification) => {
    setEditingCert({
      ...cert,
      title: cert.title || '',
      issuer: cert.issuer || '',
      date: cert.date || (cert as any).issueDate || '',
      credentialId: cert.credentialId || '',
      description: cert.description || '',
      verificationUrl: cert.verificationUrl || '',
      featured: !!cert.featured,
      securityHash: cert.securityHash || ''
    });
    setSkillsText(cert.skills?.join(', ') || '');
    setIsCertModalOpen(true);
  };

  const handleSaveCertForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCert.title || !editingCert.issuer || !editingCert.date) {
      alert("Please fill in Title, Issuer, and Date.");
      return;
    }
    try {
      // Validate or generate credentialId
      const idCode = editingCert.credentialId || 'CRED-' + Math.random().toString(36).substring(2, 11).toUpperCase();
      
      // Parse skills from comma split text content
      const parsedSkills = skillsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const payload: Partial<Certification> & { id?: string } = {
        id: editingCert.id || undefined,
        title: editingCert.title,
        issuer: editingCert.issuer,
        date: editingCert.date,
        credentialId: idCode,
        description: editingCert.description || '',
        skills: parsedSkills,
        verificationUrl: editingCert.verificationUrl || '#',
        featured: !!editingCert.featured,
        securityHash: editingCert.securityHash || undefined
      };

      await saveCertification(payload);
      setIsCertModalOpen(false);
      setEditingCert({});
      setSkillsText('');
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving certification: ", err);
      alert("Error saving certification: " + (err?.message || err));
    }
  };

  const handleDeleteCert = async (id: string) => {
    if (!confirm("Are you sure you want to delete this certification? This action is permanent.")) return;
    try {
      await deleteCertification(id);
      await reloadAllAdminData();
    } catch (err) {
      alert("Error deleting certification.");
    }
  };

  const handleOpenHubCreate = () => {
    setEditingHub({
      initials: 'TG',
      title: '',
      subtitle: '',
      description: '',
      phone: '+234 705 801 6223',
      email: 'tonygists@gmail.com',
      facebookUrl: '',
      twitterUrl: '',
      linkedinUrl: '',
      youtubeUrl: '',
      instagramUrl: '',
      whatsappUrl: 'https://wa.me/2347058016223',
      tiktokUrl: '',
      websiteUrl: 'https://tonygists.name.ng'
    });
    setIsHubModalOpen(true);
  };

  const handleOpenHubEdit = (hub: ContactHub) => {
    setEditingHub({ ...hub });
    setIsHubModalOpen(true);
  };

  const handleSeedDefaultHubs = async () => {
    if (!confirm("This will load and synchronize all 6 official TonyGists Brand Cards to your database. Continue?")) return;
    try {
      const seeded = await seedDefaultContactHubs();
      setContactHubs(seeded);
      await reloadAllAdminData();
      alert("Official Brand Cards have been loaded and synchronized!");
    } catch (err: any) {
      alert("Error loading brand cards: " + (err?.message || err));
    }
  };

  const handleSaveHub = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const savedId = await saveContactHub(editingHub);
      const updatedHub: ContactHub = {
        id: editingHub.id || savedId,
        initials: (editingHub.initials || 'TG').toUpperCase(),
        title: editingHub.title || 'Brand Card',
        subtitle: editingHub.subtitle || '',
        description: editingHub.description || '',
        phone: editingHub.phone || '',
        email: editingHub.email || '',
        facebookUrl: editingHub.facebookUrl || '',
        twitterUrl: editingHub.twitterUrl || '',
        linkedinUrl: editingHub.linkedinUrl || '',
        youtubeUrl: editingHub.youtubeUrl || '',
        instagramUrl: editingHub.instagramUrl || '',
        whatsappUrl: editingHub.whatsappUrl || '',
        tiktokUrl: editingHub.tiktokUrl || '',
        telegramUrl: editingHub.telegramUrl || '',
        threadsUrl: editingHub.threadsUrl || '',
        githubUrl: editingHub.githubUrl || '',
        discordUrl: editingHub.discordUrl || '',
        websiteUrl: editingHub.websiteUrl || '',
        customSocialLinks: editingHub.customSocialLinks || [],
        socialLinks: editingHub.socialLinks || {}
      };
      setContactHubs(prev => {
        const idx = prev.findIndex(h => h.id === updatedHub.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updatedHub;
          return next;
        }
        return [updatedHub, ...prev];
      });
      setIsHubModalOpen(false);
      setEditingHub({});
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving brand card: ", err);
      alert("Error saving brand card: " + (err?.message || err));
    }
  };

  const handleDeleteHub = async (id: string) => {
    if (!confirm("Are you sure you want to delete this brand card? This action is permanent.")) return;
    try {
      setContactHubs(prev => prev.filter(h => h.id !== id));
      await deleteContactHub(id);
      await reloadAllAdminData();
    } catch (err) {
      alert("Error deleting brand card.");
    }
  };

  const handleOpenTestimonialCreate = () => {
    setEditingTestimonial({
      quote: '',
      authorName: '',
      role: '',
      company: '',
      rating: 5,
      avatarUrl: '',
      featured: true
    });
    setIsTestimonialModalOpen(true);
  };

  const handleOpenTestimonialEdit = (t: Testimonial) => {
    setEditingTestimonial({ ...t });
    setIsTestimonialModalOpen(true);
  };

  const handleSaveTestimonialBtn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveTestimonial(editingTestimonial);
      setIsTestimonialModalOpen(false);
      setEditingTestimonial({});
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving testimonial: ", err);
      alert("Error saving testimonial: " + (err?.message || err));
    }
  };

  const handleDeleteTestimonialBtn = async (id: string) => {
    if (!confirm("Are you sure you want to delete this custom client testimonial? This action is permanent.")) return;
    try {
      await deleteTestimonial(id);
      await reloadAllAdminData();
    } catch (err) {
      alert("Error deleting client testimonial.");
    }
  };

  const handleOpenDownloadCreate = () => {
    setEditingDownload({
      title: '',
      description: '',
      downloadUrl: '',
      category: 'Standalone Apps',
      fileSize: '1.2 MB',
      downloadsCount: 0,
      featured: true
    });
    setAttachedFileName('');
    setIsDownloadModalOpen(true);
  };

  const handleOpenDownloadEdit = (dl: DownloadItem) => {
    setEditingDownload({ ...dl });
    setAttachedFileName(dl.downloadUrl && dl.downloadUrl.startsWith('data:') ? 'Attached Document Asset' : '');
    setIsDownloadModalOpen(true);
  };

  const handleSaveDownloadBtn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveDownload(editingDownload);
      setIsDownloadModalOpen(false);
      setEditingDownload({});
      setAttachedFileName('');
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving download resource: ", err);
      alert("Error saving download resource: " + (err?.message || err));
    }
  };

  const handleDeleteDownloadBtn = async (id: string) => {
    if (!confirm("Are you sure you want to delete this downloadable file or folder entry? This action is permanent.")) return;
    try {
      await deleteDownload(id);
      await reloadAllAdminData();
    } catch (err) {
      alert("Error deleting download catalog file.");
    }
  };

  const handleOpenInfoPageCreate = () => {
    setEditingInfoPage({
      id: '',
      title: '',
      content: '',
      lastUpdated: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      iconName: 'FileText',
      category: 'Policy / Legal',
      published: true
    });
    setIsInfoPageModalOpen(true);
  };

  const handleOpenInfoPageEdit = (page: InfoPage) => {
    setEditingInfoPage({ 
      ...page,
      published: page.published !== false,
      content: htmlToNormalText(page.content || '')
    });
    setIsInfoPageModalOpen(true);
  };

  const handleSaveInfoPageBtn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInfoPage.id || !editingInfoPage.title) {
      alert("Page ID (Slug) and Page Title are required!");
      return;
    }
    try {
      const cleanSlug = editingInfoPage.id.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '');
      const pageToSave: InfoPage = {
        ...editingInfoPage,
        id: cleanSlug,
        slug: cleanSlug,
        title: editingInfoPage.title.trim(),
        category: editingInfoPage.category || 'Policy / Legal',
        lastUpdated: editingInfoPage.lastUpdated || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        published: editingInfoPage.published !== false,
        content: normalTextToHtml(editingInfoPage.content || '')
      };
      await saveInfoPage(pageToSave);
      setIsInfoPageModalOpen(false);
      setEditingInfoPage({});
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving info page: ", err);
      alert("Error saving info page: " + (err?.message || err));
    }
  };

  
  // Community Guidelines Handlers
  const handleOpenGuidelineCreate = () => {
    const nextNum = (guidelinesList.length > 0) 
      ? Math.max(...guidelinesList.map(g => Number(g.num) || 0)) + 1 
      : 1;
    setEditingGuideline({
      id: 'section-' + nextNum,
      num: nextNum,
      title: '',
      summary: '',
      content: '',
      bullets: [],
      iconName: 'ShieldCheck',
      displayOrder: nextNum
    });
    setGuidelineBulletInput('');
    setIsGuidelineModalOpen(true);
  };

  const handleOpenGuidelineEdit = (rule: CommunityGuidelineSection) => {
    setEditingGuideline({
      ...rule,
      content: htmlToNormalText(rule.content || '')
    });
    setGuidelineBulletInput(rule.bullets ? rule.bullets.join('\n') : '');
    setIsGuidelineModalOpen(true);
  };

  const handleSaveGuideline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGuideline.title || !editingGuideline.id) {
      alert("Guideline title and identifier are required.");
      return;
    }
    setIsSavingGuideline(true);
    try {
      const parsedBullets = guidelineBulletInput
        .split('\n')
        .map(b => b.trim())
        .filter(b => b.length > 0);

      const sectionToSave: CommunityGuidelineSection = {
        id: editingGuideline.id,
        num: editingGuideline.num || (guidelinesList.length + 1),
        title: editingGuideline.title.trim(),
        summary: editingGuideline.summary?.trim() || '',
        content: normalTextToHtml(editingGuideline.content || ''),
        bullets: parsedBullets,
        iconName: editingGuideline.iconName || 'ShieldCheck',
        displayOrder: editingGuideline.displayOrder !== undefined ? Number(editingGuideline.displayOrder) : Number(editingGuideline.num) || 99
      };
      await saveCommunityGuidelineSection(sectionToSave);
      setIsGuidelineModalOpen(false);
      setEditingGuideline({});
      const updated = await fetchCommunityGuidelines();
      setGuidelinesList(updated);
      alert("Community Guideline saved successfully!");
    } catch (err: any) {
      alert("Error saving guideline: " + (err?.message || err));
    } finally {
      setIsSavingGuideline(false);
    }
  };

  const handleDeleteGuideline = async (id: string, title: string) => {
    if (!confirm('Are you sure you want to delete guideline rule "' + title + '"?')) return;
    try {
      await deleteCommunityGuidelineSection(id);
      const updated = await fetchCommunityGuidelines();
      setGuidelinesList(updated);
      alert("Guideline rule deleted successfully.");
    } catch (err: any) {
      alert("Error deleting guideline: " + (err?.message || err));
    }
  };

  const handleResetGuidelines = async () => {
    if (!confirm("Are you sure you want to reset all Community Guidelines to the 15 standard rules?")) return;
    try {
      await resetCommunityGuidelinesToDefault();
      const updated = await fetchCommunityGuidelines();
      setGuidelinesList(updated);
      alert("Community guidelines restored to default 15 standard sections!");
    } catch (err: any) {
      alert("Error resetting guidelines: " + (err?.message || err));
    }
  };

  const handleDeleteInfoPageBtn = async (id: string) => {
    if (!confirm(`Are you sure you want to delete the policy page "/${id}"?`)) return;
    try {
      await deleteInfoPage(id);
      await reloadAllAdminData();
    } catch (err: any) {
      alert("Error deleting info page: " + (err?.message || err));
    }
  };

  // User Management Actions
  const handleUpdateUserRole = async (uid: string, newRole: 'admin' | 'user') => {
    const userToUpdate = siteUsers.find(u => u.uid === uid);
    if (userToUpdate && userToUpdate.email?.toLowerCase() === 'tonygists@gmail.com' && newRole === 'user') {
      alert("Action Restricted: The primary owner account (tonygists@gmail.com) must remain an Administrator.");
      return;
    }
    if (!confirm(`Are you sure you want to change role for ${userToUpdate?.email || uid} to "${newRole.toUpperCase()}"?`)) return;
    try {
      await updateUserRecord(uid, { role: newRole });
      await reloadAllAdminData();
    } catch (err: any) {
      alert("Error updating user role: " + (err?.message || err));
    }
  };

  const handleUpdateUserStatus = async (uid: string, newStatus: 'active' | 'suspended' | 'blocked') => {
    try {
      await updateUserRecord(uid, { status: newStatus });
      await reloadAllAdminData();
    } catch (err: any) {
      alert("Error updating user status: " + (err?.message || err));
    }
  };

  const handleDeleteUserRecordBtn = async (uid: string, email?: string) => {
    if (email?.toLowerCase() === 'tonygists@gmail.com') {
      alert("Action Restricted: Cannot delete primary owner account.");
      return;
    }
    if (!confirm(`Are you sure you want to delete profile record for ${email || uid}? This action cannot be undone.`)) return;
    try {
      await deleteUserRecord(uid);
      await reloadAllAdminData();
    } catch (err: any) {
      alert("Error deleting user profile: " + (err?.message || err));
    }
  };

  const combinedSuppressedSet = React.useMemo(() => {
    const safeSubscribers = Array.isArray(subscribers) ? subscribers : [];
    return buildCombinedSuppressionSet(null, safeSubscribers);
  }, [subscribers]);

  // Live classification for Specific Email(s) mode supporting comma / newline / semicolon lists
  const specificEmailAnalysis = React.useMemo(() => {
    const parsed = parseSpecificEmailList(specificRecipientEmail || '', combinedSuppressedSet);
    return {
      ...parsed,
      totalRawTokens: parsed.rawTokens.length,
      validEmails: parsed.eligible,
      invalidTokens: parsed.invalid,
      duplicateEmails: parsed.duplicates,
      suppressedEmails: parsed.suppressed,
    };
  }, [specificRecipientEmail, combinedSuppressedSet]);

  // Computed search results for specific email recipient selector
  const emailSearchResults = React.useMemo(() => {
    const safeSubscribers = Array.isArray(subscribers) ? subscribers : [];
    const rawQuery = (emailSearchQuery || '').trim().toLowerCase();
    const lastToken = rawQuery.split(/[\s,;]+/).pop() || '';
    if (!lastToken) return safeSubscribers.slice(0, 8);
    return safeSubscribers.filter(s => s?.email && s.email.toLowerCase().includes(lastToken)).slice(0, 10);
  }, [subscribers, emailSearchQuery]);

  const loadEducationSubscribers = React.useCallback(async () => {
    setIsLoadingEducationSubs(true);
    setEducationSubsError(null);
    try {
      const data = await fetchEducationNewsletterSubscribers('allUpdates');
      setEducationServerRecipients(data.recipients);
      setEducationExcludedMeta({
        totalMatchedCandidates: data.totalMatchedCandidates,
        unsubscribedExcludedCount: data.unsubscribedExcludedCount,
      });
    } catch (err: any) {
      setEducationSubsError(err?.message || 'Could not load live education subscribers from server.');
    } finally {
      setIsLoadingEducationSubs(false);
    }
  }, []);

  React.useEffect(() => {
    if (sendToMode === 'education') {
      loadEducationSubscribers();
    }
  }, [sendToMode, loadEducationSubscribers]);

  const educationAnalysis = React.useMemo(() => {
    const safeSubscribers = Array.isArray(subscribers) ? subscribers : [];
    const localFiltered = filterEducationSubscribers(safeSubscribers, {
      category: 'allUpdates',
    });

    const baseCandidates: EducationSubscriberCandidate[] =
      educationServerRecipients !== null && (educationServerRecipients.length > 0 || safeSubscribers.length === 0)
        ? educationServerRecipients
        : localFiltered.recipients;

    const removedSet = new Set(excludedEducationEmails.map((em) => em.trim().toLowerCase()).filter(Boolean));
    const activeRecipients = baseCandidates.filter(
      (r) => !removedSet.has(r.email.toLowerCase()) && !combinedSuppressedSet.has(r.email.toLowerCase())
    );
    const q = educationPreviewSearch.trim().toLowerCase();
    const visibleRecipients = q
      ? activeRecipients.filter(
          (r) =>
            r.email.toLowerCase().includes(q) ||
            (r.name && r.name.toLowerCase().includes(q)) ||
            r.matchedIndicators.some((ind) => ind.toLowerCase().includes(q))
        )
      : activeRecipients;

    const totalMatchedCandidates = educationExcludedMeta?.totalMatchedCandidates ?? localFiltered.totalMatchedCandidates;
    const unsubscribedExcludedCount = educationExcludedMeta?.unsubscribedExcludedCount ?? localFiltered.unsubscribedExcludedCount;

    return {
      baseCount: baseCandidates.length,
      recipients: activeRecipients,
      visibleRecipients,
      emails: activeRecipients.map((r) => r.email),
      eligibleCount: activeRecipients.length,
      totalMatchedCandidates,
      unsubscribedExcludedCount,
      removedCount: baseCandidates.length - activeRecipients.length,
    };
  }, [subscribers, educationServerRecipients, educationExcludedMeta, excludedEducationEmails, combinedSuppressedSet, educationPreviewSearch]);

  // Newsletter Broadcast Action
  const handleSendNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterErrorMsg('');
    setNewsletterSuccessMsg('');

    const hasBodyContent = Boolean(stripHtmlToPlainText(newsletterBody).trim() || /<img\b/i.test(newsletterBody || ''));
    if (!newsletterSubject.trim() || !hasBodyContent) {
      setNewsletterErrorMsg("Please provide both Subject and Message Content for the newsletter.");
      return;
    }

    const imgCheckError = validateEmailImagesReady();
    if (imgCheckError) {
      setNewsletterErrorMsg(imgCheckError);
      return;
    }

    if (sendToMode === 'specificEmail') {
      if (specificEmailAnalysis.validEmails.length === 0) {
        if (specificEmailAnalysis.suppressedEmails.length > 0) {
          setNewsletterErrorMsg(BLOCKED_UNSUBSCRIBED_WARNING);
        } else {
          setNewsletterErrorMsg("Please enter at least one valid, non-suppressed recipient email address.");
        }
        return;
      }
    }

    if (sendToMode === 'education') {
      if (educationAnalysis.eligibleCount === 0) {
        setNewsletterErrorMsg("No eligible Education subscribers are currently selected for sending.");
        return;
      }
    }

    setShowSendConfirmModal(true);
  };

  const handleConfirmDispatch = async () => {
    if (isSendingNewsletter) return;
    const imgCheckError = validateEmailImagesReady();
    if (imgCheckError) {
      setShowSendConfirmModal(false);
      setNewsletterErrorMsg(imgCheckError);
      return;
    }
    setShowSendConfirmModal(false);
    setIsSendingNewsletter(true);
    setNewsletterSuccessMsg('');
    setNewsletterErrorMsg('');

    const payloadImages = serializeEmailImagesForPayload(emailImages);

    try {
      if (sendToMode === 'batch') {
        const effectiveCampaignKey = deriveCampaignKey(newsletterHeading, newsletterSubject);
        const state = await fetchNewsletterBatchState(newsletterCategory, effectiveCampaignKey, newsletterHeading, newsletterSubject);
        
        const rawInputElem = document.getElementById('batch-size-input') as HTMLInputElement | null;
        const rawInput = rawInputElem ? rawInputElem.value : '100';

        const parsed = parseRangeInput(rawInput, state.highestCompletedPosition, state.totalSubscribers);
        if (!parsed.isValid) {
          setNewsletterErrorMsg(parsed.error || "Please enter a valid batch size or range.");
          setIsSendingNewsletter(false);
          return;
        }

        const startSerial = parsed.startSerial;
        const endSerial = Math.min(parsed.endSerial, state.totalSubscribers || parsed.endSerial);

        const jobRes = await startNewsletterBatchJob({
          subject: newsletterSubject,
          heading: newsletterHeading,
          body: newsletterBody,
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          category: newsletterCategory,
          campaignId: effectiveCampaignKey,
          emailImages: payloadImages,
          imageDeliveryMethod,
          imagePosition,
          startSerial,
          endSerial,
          requestedQuantity: parsed.requestedCount
        });

        if (jobRes && jobRes.success) {
          setNewsletterSuccessMsg(`Newsletter batch dispatch started! Delivering to email serial numbers #${startSerial} - #${endSerial}.`);
          setNewsletterSubject('');
          setNewsletterHeading('');
          setNewsletterBody('');
          setNewsletterBannerUrl('');
          setNewsletterButtonLabel('');
          setNewsletterButtonUrl('');
          setEmailImages([]);
          setBrokenImageIds({});
          setImageDeliveryMethod('embed');
          setImagePosition('top');
          
          fetchNewsletterLogs();
          reloadAllAdminData();
          setActiveAdminSection('newsletter_batch');
        } else {
          setNewsletterErrorMsg(jobRes?.error || "Failed to start background batch send.");
        }
        return;
      }

      if (sendToMode === 'entireAudience' || sendToMode === 'specificEmail' || sendToMode === 'education') {
        const adminHeaders = await getAdminAuthHeaders(true);
        const bcastPayload: Record<string, any> = {
          subject: newsletterSubject,
          heading: newsletterHeading,
          category: sendToMode === 'education' ? 'allUpdates' : newsletterCategory,
          body: newsletterBody,
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          emailImages: payloadImages,
          imageDeliveryMethod,
          imagePosition,
          sendToMode
        };
        if (sendToMode === 'specificEmail') {
          bcastPayload.specificRecipientEmails = specificEmailAnalysis.validEmails;
          bcastPayload.specificRecipientEmail = bcastPayload.specificRecipientEmails[0] || '';
        } else if (sendToMode === 'education') {
          bcastPayload.excludedEducationEmails = excludedEducationEmails;
          bcastPayload.selectedEducationEmails = educationAnalysis.emails;
        }

        const bcastRes = await fetchApiWithWorkerFallback('/api/newsletter/broadcast/start', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify(bcastPayload)
        });

        const bcastData = await bcastRes.json().catch(() => ({}));
        if (bcastRes.ok && bcastData.success) {
          selectedBroadcastIdRef.current = bcastData.broadcast?.id || null;
          setActiveBroadcast(bcastData.broadcast);
          const excludedCount =
            Number(bcastData.unsubscribedExcludedCount || bcastData.broadcast?.unsubscribedExcludedCount || 0) +
            (sendToMode === 'specificEmail' ? specificEmailAnalysis.suppressedEmails.length : 0);
          const excludedSuffix = excludedCount > 0 ? ` (${excludedCount} unsubscribed/suppressed excluded.)` : '';
          const fallbackTargetCount =
            sendToMode === 'education'
              ? educationAnalysis.eligibleCount
              : specificEmailAnalysis.validEmails.length;
          setNewsletterSuccessMsg(`Broadcast initiated for ${bcastData.broadcast?.totalRecipients || fallbackTargetCount} eligible recipient(s). Real-time progress is active below.${excludedSuffix}`);
          setNewsletterSubject('');
          setNewsletterHeading('');
          setNewsletterBody('');
          setNewsletterBannerUrl('');
          setNewsletterButtonLabel('');
          setNewsletterButtonUrl('');
          setEmailImages([]);
          setBrokenImageIds({});
          setImageDeliveryMethod('embed');
          setImagePosition('top');
          setExcludedEducationEmails([]);
          fetchNewsletterLogs();
          fetchActiveBroadcast(bcastData.broadcast?.id);
          reloadAllAdminData();
          setTimeout(() => {
            const el = document.getElementById('broadcast-progress-panel-anchor');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }, 100);
          return;
        } else {
          setNewsletterErrorMsg(bcastData?.error || "Failed to start broadcast dispatch.");
          return;
        }
      }

      const sendHeaders = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback('/api/newsletter/send', {
        method: 'POST',
        headers: sendHeaders,
        body: JSON.stringify({
          subject: newsletterSubject,
          heading: newsletterHeading,
          sender: 'Tonygists Digest',
          fromEmail: 'Digest@tonygists.name.ng',
          category: newsletterCategory,
          sendToMode,
          specificRecipientEmail: specificEmailAnalysis.validEmails[0],
          specificRecipientEmails: specificEmailAnalysis.validEmails,
          body: newsletterBody,
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          emailImages: payloadImages,
          imageDeliveryMethod,
          imagePosition,
          subscribers
        })
      });

      let data: any;
      const resText = await res.text();
      try {
        data = JSON.parse(resText);
      } catch (parseErr) {
        throw new Error("The newsletter server timed out or returned a gateway error. For large audience bases, please use the Batch Sending (Sequential Range) module to safely deliver in smaller daily chunks.");
      }

      if (res.ok && data.success) {
        const excludedCount = Number(data.unsubscribedExcludedCount || 0) + specificEmailAnalysis.suppressedEmails.length;
        if (sendToMode === 'specificEmail') {
          setNewsletterSuccessMsg(
            `Newsletter sent successfully to ${data.sentCount ?? specificEmailAnalysis.validEmails.length} eligible recipient(s).${
              excludedCount > 0 ? ` ${excludedCount} unsubscribed address(es) were excluded.` : ''
            }`
          );
        } else {
          setNewsletterSuccessMsg(
            `Newsletter Dispatched! Accepted by Resend: ${data.sentCount ?? 0} of ${data.eligibleCount ?? 0} eligible recipients.${
              excludedCount > 0 ? ` (${excludedCount} unsubscribed/suppressed excluded.)` : ''
            }`
          );
        }
        setNewsletterSubject('');
        setNewsletterHeading('');
        setNewsletterBody('');
        setNewsletterBannerUrl('');
        setNewsletterButtonLabel('');
        setNewsletterButtonUrl('');
        setEmailImages([]);
        setBrokenImageIds({});
        setImageDeliveryMethod('embed');
        setImagePosition('top');
        fetchNewsletterLogs();
        reloadAllAdminData();
        setTimeout(() => setNewsletterSuccessMsg(''), 12000);
      } else {
        const rawError = String(data.error || data.message || "");
        const errorDetail = rawError || "Newsletter could not be sent. Please check the recipient address and email service configuration.";
        setNewsletterErrorMsg(errorDetail);
      }
    } catch (err: any) {
      setNewsletterErrorMsg("Newsletter could not be sent. " + (err?.message || "Please check the recipient address and email service configuration."));
    } finally {
      setIsSendingNewsletter(false);
    }
  };

  const handleSendTestEmail = async () => {
    const cleanTestEmail = testEmailInput.trim().toLowerCase();
    if (!cleanTestEmail) {
      setNewsletterErrorMsg("Please enter a target test email address.");
      return;
    }
    if (combinedSuppressedSet.has(cleanTestEmail)) {
      setNewsletterErrorMsg(BLOCKED_UNSUBSCRIBED_WARNING);
      return;
    }
    const hasBodyContent = Boolean(stripHtmlToPlainText(newsletterBody).trim() || /<img\b/i.test(newsletterBody || ''));
    if (!newsletterSubject.trim() || !hasBodyContent) {
      setNewsletterErrorMsg("Please enter both Subject and Message Content before dispatching a test email.");
      return;
    }
    const imgCheckError = validateEmailImagesReady();
    if (imgCheckError) {
      setNewsletterErrorMsg(imgCheckError);
      return;
    }

    setIsSendingTestEmail(true);
    setNewsletterErrorMsg('');
    try {
      const payloadImages = serializeEmailImagesForPayload(emailImages);
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback('/api/newsletter/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          testEmail: testEmailInput,
          subject: newsletterSubject,
          heading: newsletterHeading,
          body: newsletterBody,
          bannerUrl: newsletterBannerUrl,
          buttonLabel: newsletterButtonLabel,
          buttonUrl: newsletterButtonUrl,
          emailImages: payloadImages,
          imageDeliveryMethod,
          imagePosition
        })
      });

      let data: any;
      const resText = await res.text();
      try {
        data = JSON.parse(resText);
      } catch (parseErr) {
        throw new Error("The server timed out or returned an unexpected gateway response page. Please verify your connection.");
      }

      if (res.ok && data.success) {
        setNewsletterSuccessMsg(`Test email accepted for ${testEmailInput} (Message ID: ${data.messageId || 'N/A'}).`);
        if (payloadImages.length > 0) {
          setEmailImages((prev) =>
            prev.map((img) =>
              img.status === 'uploaded' ? { ...img, status: 'embedded' } : img
            )
          );
        }
        fetchNewsletterLogs();
      } else {
        setNewsletterErrorMsg(`Test Email Rejected: ${data.error || data.message || "Failed to send test email."}`);
      }
    } catch (err: any) {
      setNewsletterErrorMsg("Error sending test email: " + (err?.message || err));
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const handleOpenInquiryCreate = () => {
    setEditingInquiry({
      name: '',
      email: '',
      phone: '',
      subject: '',
      message: '',
      serviceRequested: 'General Inquiry',
      status: 'pending'
    });
    setIsInquiryModalOpen(true);
  };

  const handleOpenInquiryEdit = (inq: Inquiry) => {
    setEditingInquiry({ ...inq });
    setIsInquiryModalOpen(true);
  };

  const handleSaveInquiryBtn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveInquiry(editingInquiry);
      setIsInquiryModalOpen(false);
      setEditingInquiry({});
      await reloadAllAdminData();
    } catch (err: any) {
      console.error("Error saving inquiry: ", err);
      alert("Error saving inquiry: " + (err?.message || err));
    }
  };

  const handleUploadDownloadItem = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Optional: Calculate proper size of the file
    const calculatedSize = file.size > 1048576 
      ? (file.size / 1048576).toFixed(1) + " MB"
      : (file.size / 1024).toFixed(1) + " KB";

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const base64Content = loadEvent.target?.result as string;
      setEditingDownload(prev => ({
        ...prev,
        title: prev.title || file.name.substring(0, file.name.lastIndexOf('.')) || file.name,
        fileSize: calculatedSize,
        downloadUrl: base64Content
      }));
      setAttachedFileName(file.name);
      alert(`Vetted File "${file.name}" parsed successfully! size: ${calculatedSize}`);
    };
    reader.onerror = () => alert("Optional file parsing timed out.");
    reader.readAsDataURL(file);
  };

  const handleUploadAboutPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !siteSettings) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file from your device (PNG, JPG, WEBP, etc.).');
      if (e.target) e.target.value = '';
      return;
    }

    try {
      let compressedBase64 = '';
      try {
        compressedBase64 = await compressImageFile(file, 1400, 0.88);
      } catch (err) {
        compressedBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      let finalUrl = '';
      try {
        const res = await fetchAdminApi('/api/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'image/jpeg',
            content: compressedBase64
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.url) {
            finalUrl = data.url;
          }
        }
      } catch (uploadErr) {
        console.error('About photo server upload error:', uploadErr);
      }

      if (!finalUrl && compressedBase64 && compressedBase64.startsWith('data:image/')) {
        finalUrl = compressedBase64;
      }

      if (!finalUrl) {
        alert('Image upload failed. Please try again.');
        return;
      }

      await updateSiteSettings({ aboutPhoto: finalUrl, aboutImage: finalUrl });
      setSiteSettings({ ...siteSettings, aboutPhoto: finalUrl, aboutImage: finalUrl });
    } catch (err: any) {
      console.error('About photo upload error:', err);
      alert('Image upload failed. Please try again.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleUploadContactPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !siteSettings) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file from your device (PNG, JPG, WEBP, etc.).');
      if (e.target) e.target.value = '';
      return;
    }

    try {
      let compressedBase64 = '';
      try {
        compressedBase64 = await compressImageFile(file, 1400, 0.88);
      } catch (err) {
        compressedBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      let finalUrl = '';
      try {
        const res = await fetchAdminApi('/api/upload', {
          method: 'POST',
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'image/jpeg',
            content: compressedBase64
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.url) {
            finalUrl = data.url;
          }
        }
      } catch (uploadErr) {
        console.error('Contact photo server upload error:', uploadErr);
      }

      if (!finalUrl && compressedBase64 && compressedBase64.startsWith('data:image/')) {
        finalUrl = compressedBase64;
      }

      if (!finalUrl) {
        alert('Image upload failed. Please try again.');
        return;
      }

      await updateSiteSettings({ contactPhoto: finalUrl, contactImage: finalUrl });
      setSiteSettings({ ...siteSettings, contactPhoto: finalUrl, contactImage: finalUrl });
    } catch (err: any) {
      console.error('Contact photo upload error:', err);
      alert('Image upload failed. Please try again.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleUploadSpecialistAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingMember) return;

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxW = 350;
        const maxH = 350;

        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
        if (height > maxH) {
          width = Math.round((width * maxH) / height);
          height = maxH;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);
          setEditingMember({ ...editingMember, avatar: compressedBase64 });
        }
      };
      img.src = loadEvent.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const currentSiteUserProfile = siteUsers.find(
    (u) =>
      u.uid === user.uid ||
      (user.email && u.email && u.email.toLowerCase() === user.email.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <DashboardGreetingCard
        user={user}
        profileDisplayName={currentSiteUserProfile?.displayName}
        siteSettings={siteSettings?.logoUrl ? siteSettings : initialSiteSettings}
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start select-none">
      
      {/* 1. ADMINISTRATION SIDEBAR MENU */}
      <div className="lg:col-span-1 space-y-4 bg-slate-950 border border-slate-850 p-6 rounded-3xl">
        <div className="space-y-1 pb-4 border-b border-slate-850">
          <div className="flex items-center space-x-1.5 text-rose-500 font-mono text-xs font-bold animate-pulse">
            <ShieldCheck className="w-5 h-5" />
            <span>SECURE TERMINAL</span>
          </div>
          <h2 className="font-display font-bold text-md text-white">Administrator Hub</h2>
          <p className="text-[10px] text-slate-500 font-mono">{user.email}</p>
        </div>

        <nav className="flex flex-col space-y-1.5 text-xs text-left font-semibold">
          {[
            { id: 'overview', label: 'Overview Analytics', icon: LayoutGrid },
            { 
              id: 'd1_diagnostic', 
              label: 'Production D1 & Cloudflare Diagnostic', 
              icon: Database,
              superAdminOnly: true,
              badge: 'Live D1'
            },
            { 
              id: 'copyright_registration', 
              label: 'Copyright Registration', 
              icon: Award,
              superAdminOnly: true,
              badge: 'Super Admin'
            },
            { 
              id: 'newsletter_sent', 
              label: 'Newsletter Sent', 
              icon: Send,
              superAdminOnly: true,
              badge: 'Super Admin'
            },
            { id: 'page_management', label: 'Page Management', icon: Globe },
            { id: 'users', label: 'Registered Users', icon: ShieldCheck },
            { id: 'advert_bookings', label: 'Advertisement Bookings Portal', icon: Megaphone },
            { id: 'live_chat', label: 'Live Chat & AI Trainer', icon: Sparkles },
            { id: 'blog_posts', label: 'Blog Posts', icon: Globe },
            { id: 'blogger_import', label: 'Blogger XML Importer', icon: RefreshCw },
            { id: 'blogs', label: 'Manage Blogs', icon: FileText },
            { id: 'post_template', label: 'Post Template (Blogger)', icon: FileEdit },
            { 
              id: 'sidebar_manager', 
              label: 'Blogger Sidebar & Gadgets', 
              icon: Layout, 
              badge: 'Central' 
            },
            {
              id: 'countdown_manager',
              label: 'Smart Countdown Manager',
              icon: CalendarClock,
              badge: 'Widget'
            },
            {
              id: 'popup_management',
              label: 'Popup Management',
              icon: Megaphone,
              badge: 'Live Sync'
            },
            { id: 'services', label: 'Tech Services List', icon: Settings },
            { id: 'products', label: 'Applications Directory (Tech Store)', icon: CreditCard },
            { id: 'portfolio', label: 'Manage Portfolio', icon: Briefcase },
            { id: 'specialists', label: 'Technical Team Specialists', icon: Users },
            { id: 'certifications', label: 'Manage Certifications', icon: Award },
            { id: 'mfm_certificates', label: 'MFM Certificates', icon: Award, badge: 'MFM IHQ' },
            { id: 'gallery_pictures', label: 'Gallery Pictures & Media', icon: ImageIcon },
            { id: 'about_us_manager', label: 'About & Contact Us', icon: HelpCircle },
            { id: 'contact_hubs', label: 'Brand Cards', icon: Phone },
            { id: 'testimonials', label: 'Client Testimonials', icon: Users },
            { id: 'downloads', label: 'Manage Downloads', icon: Download },
            { id: 'donations_payment', label: 'Donations / Payment', icon: HeartHandshake },
            { id: 'info_hub', label: 'Policies & Help Pages', icon: FileText },
            { id: 'community_guidelines', label: 'Community Guidelines', icon: ShieldCheck },
            {
              id: 'comments',
              label: 'Blog Discussion',
              icon: MessageSquare,
              badge: (() => {
                const unread = comments.filter(c => !c.isReadByAdmin && !c.isSample && !c.isDemo && !isEditorialComment(c)).length;
                return unread > 0 ? `${unread} New` : undefined;
              })()
            },
            { id: 'inquiries', label: 'Customer Inquiries', icon: Mail },
            { id: 'subscribers', label: 'Newsletter List', icon: Users },
            { id: 'newsletter_scheduling', label: 'Campaigns & Scheduler', icon: CalendarClock },
            { id: 'newsletter_batch', label: 'Newsletter Batch Send', icon: Layers },
            { id: 'ads', label: 'Banners & Adverts', icon: Megaphone },
            { id: 'html_snippets', label: 'HTML / JS Gadget Manager', icon: Code },
            { id: 'google_analytics', label: 'Google Analytics Sync', icon: Activity },
            { id: 'seo_resources', label: 'Indexed SEO Resources', icon: Search },
            { id: 'settings', label: 'Global site settings', icon: Settings }
          ].filter((section: any) => !section.superAdminOnly || isSuperAdmin(user)).map((section: any) => {
            const Icon = section.icon;
            const isSuperAdminTab = section.superAdminOnly;
            return (
              <button
                key={section.id}
                onClick={() => handleSelectAdminSection(section.id as AdminSection)}
                className={`flex items-center justify-between p-3 rounded-xl transition-all ${
                  activeAdminSection === section.id
                    ? isSuperAdminTab
                      ? 'bg-gradient-to-r from-amber-600 to-purple-600 text-white shadow-lg shadow-purple-950/40'
                      : 'bg-rose-600 text-white shadow shadow-rose-900/10'
                    : isSuperAdminTab
                    ? 'text-amber-400/90 hover:bg-amber-950/30 hover:text-amber-300 border border-amber-500/20'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span>{section.label}</span>
                </div>
                {section.badge && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono font-bold uppercase tracking-wider">
                    {section.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button 
          onClick={onLogout}
          className="w-full mt-4 py-2 bg-slate-900 text-slate-300 font-mono text-xs hover:bg-rose-600 hover:text-white rounded-xl font-bold transition-colors"
        >
          LOG OUT ADMIN PORTAL
        </button>
      </div>

      {/* 2. MAIN ADMINISTRATION WORKSPACE */}
      <div className="lg:col-span-3 bg-slate-950 border border-slate-850 rounded-3xl p-6 min-h-[500px] text-slate-100">
        <div className="space-y-8 animate-fadeIn text-xs">
            {adminFetchError && (
              <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-between text-xs text-amber-300 font-mono">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>{adminFetchError}</span>
                </div>
                <button
                  onClick={() => reloadAllAdminData()}
                  className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 text-amber-300 rounded-lg transition-all font-bold text-xs cursor-pointer flex items-center space-x-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}
            
            {/* ==========================================
                BLOGGER SIDEBAR & GADGET MANAGER SECTION
                ========================================== */}
            {activeAdminSection === 'sidebar_manager' && (
              <SidebarAdminSection />
            )}

            {/* ==========================================
                SMART COUNTDOWN MANAGER SECTION
                ========================================== */}
            {activeAdminSection === 'countdown_manager' && (
              <CountdownManagerSection
                isDarkMode={isDarkMode}
                userEmail={user?.email}
              />
            )}

            {activeAdminSection === 'popup_management' && (
              <PopupManagementSection
                isDarkMode={isDarkMode}
                userEmail={user?.email}
              />
            )}

            {activeAdminSection === 'mfm_certificates' && (
              <MfmCertificatesAdminSection
                isDarkMode={isDarkMode}
                userEmail={user?.email}
              />
            )}

            {/* ==========================================
                PAGE MANAGEMENT SECTION
                ========================================== */}
            {activeAdminSection === 'page_management' && (
              <div className="space-y-6 text-left">
                {/* Header & Main Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5">
                  <div>
                    <h3 className="text-white text-lg font-display font-bold flex items-center gap-2">
                      <Globe className="w-5 h-5 text-emerald-500" />
                      <span>Page & External Website Management ({sitePagesList.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Manage pages, custom slugs, external portal links (such as Tonygists Smart Test Hub), homepage showcase settings, and publication statuses.
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                    <button
                      onClick={handleOpenCreatePage}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl flex items-center space-x-2 font-bold text-xs cursor-pointer shadow-lg shadow-emerald-950/40 transition-all active:scale-97"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add New Page / Link</span>
                    </button>
                    <button
                      onClick={() => setBulkConfirmModal('publish_all')}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-2.5 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all"
                    >
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>Publish All</span>
                    </button>
                    <button
                      onClick={() => setBulkConfirmModal('unpublish_all')}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-2.5 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all"
                    >
                      <X className="w-4 h-4 text-rose-400" />
                      <span>Unpublish All</span>
                    </button>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search by page name, slug, or URL..."
                      value={pageSearchTerm}
                      onChange={(e) => setPageSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-slate-400 font-mono">Type:</span>
                    <select
                      value={pageTypeFilter}
                      onChange={(e) => setPageTypeFilter(e.target.value as any)}
                      className="flex-1 px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="all">All Page Types</option>
                      <option value="external">External / Linked Pages</option>
                      <option value="system">System Built-in Pages</option>
                      <option value="custom">Custom Dynamic Pages</option>
                    </select>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-slate-400 font-mono">Status:</span>
                    <select
                      value={pageStatusFilter}
                      onChange={(e) => setPageStatusFilter(e.target.value as any)}
                      className="flex-1 px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="all">All Statuses</option>
                      <option value="published">Published Only</option>
                      <option value="unpublished">Unpublished Only</option>
                    </select>
                  </div>
                </div>

                {/* Filtered Pages Table */}
                {(() => {
                  const filtered = sitePagesList.filter(p => {
                    const matchesSearch = !pageSearchTerm || 
                      p.pageName.toLowerCase().includes(pageSearchTerm.toLowerCase()) ||
                      p.slug.toLowerCase().includes(pageSearchTerm.toLowerCase()) ||
                      (p.externalUrl && p.externalUrl.toLowerCase().includes(pageSearchTerm.toLowerCase())) ||
                      (p.description && p.description.toLowerCase().includes(pageSearchTerm.toLowerCase()));
                    const matchesType = pageTypeFilter === 'all' || (p.pageType || 'system') === pageTypeFilter;
                    const matchesStatus = pageStatusFilter === 'all' || 
                      (pageStatusFilter === 'published' ? p.published : !p.published);
                    return matchesSearch && matchesType && matchesStatus;
                  });

                  return (
                    <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40">
                      <table className="w-full text-left text-xs text-slate-300 border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 bg-slate-950/80 text-slate-400 font-mono text-[11px]">
                            <th className="py-3 px-4">PAGE NAME & SLUG</th>
                            <th className="py-3 px-4">TYPE & TARGET</th>
                            <th className="py-3 px-4">HOMEPAGE</th>
                            <th className="py-3 px-4">STATUS</th>
                            <th className="py-3 px-4">LAST UPDATED</th>
                            <th className="py-3 px-4 text-right">ACTIONS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-850">
                          {filtered.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-500 italic">
                                No pages match the current filter criteria.
                              </td>
                            </tr>
                          ) : (
                            filtered.map((p) => {
                              const isPublished = p.published;
                              const cleanSlug = p.slug.replace(/^\/+|\/+$/g, '');
                              const fullUrl = `${window.location.origin}/${cleanSlug}`;
                              const isCopied = copiedPageSlug === p.slug;

                              return (
                                <tr key={p.pageId} className="hover:bg-slate-800/40 transition-colors">
                                  <td className="py-3.5 px-4">
                                    <div className="font-bold text-white text-sm flex items-center gap-2">
                                      <span>{p.pageName}</span>
                                      {p.pageId === 'smart-test-hub' && (
                                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-teal-500/15 text-teal-300 border border-teal-500/30">
                                          CBT Suite
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center space-x-2 mt-0.5">
                                      <span className="text-[11px] font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                                        /{cleanSlug}
                                      </span>
                                      <button
                                        onClick={() => handleCopyPageLink(p.slug)}
                                        className="text-[10px] font-mono text-slate-400 hover:text-emerald-400 transition-colors flex items-center gap-1 cursor-pointer"
                                        title="Copy full page URL"
                                      >
                                        {isCopied ? (
                                          <span className="text-emerald-400 flex items-center gap-0.5 font-bold">
                                            <Check className="w-3 h-3" /> Copied!
                                          </span>
                                        ) : (
                                          <span className="flex items-center gap-0.5">
                                            <Copy className="w-3 h-3" /> Copy Link
                                          </span>
                                        )}
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="space-y-1">
                                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                        p.pageType === 'external' 
                                          ? 'bg-blue-500/10 text-blue-300 border border-blue-500/30'
                                          : p.pageType === 'custom'
                                          ? 'bg-purple-500/10 text-purple-300 border border-purple-500/30'
                                          : 'bg-slate-700/30 text-slate-300 border border-slate-700'
                                      }`}>
                                        {p.pageType === 'external' ? 'External Link' : p.pageType === 'custom' ? 'Custom Page' : 'System Page'}
                                      </span>
                                      {p.externalUrl && (
                                        <div className="text-[11px] font-mono text-blue-400 hover:underline max-w-[220px] truncate">
                                          <a href={p.externalUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1">
                                            <span>{p.externalUrl}</span>
                                            <ExternalLink className="w-3 h-3 shrink-0" />
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                      p.showOnHomepage !== false
                                        ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                                        : 'bg-slate-800 text-slate-500 border border-slate-700'
                                    }`}>
                                      {p.showOnHomepage !== false ? 'Showcase' : 'Hidden'}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                                      isPublished
                                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                                        : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                                    }`}>
                                      {isPublished ? 'PUBLISHED' : 'UNPUBLISHED'}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="font-mono text-[10px] text-slate-400">
                                      {p.updatedAt ? safeFormatDateTime(p.updatedAt) : 'Recently'}
                                    </div>
                                    <div className="font-mono text-[9px] text-slate-500 truncate max-w-[140px]">
                                      {p.updatedBy || 'admin@tonygists.name.ng'}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-right">
                                    <div className="flex items-center justify-end space-x-1.5 flex-wrap gap-y-1">
                                      {/* Preview Button */}
                                      <button
                                        onClick={() => {
                                          if (p.pageId === 'smart-test-hub') {
                                            setTab('smart-test-hub');
                                          } else if (p.pageId === 'tonygists-money-transfer') {
                                            setTab('tonygists-money-transfer');
                                          } else if (p.pageId === 'community-guidelines') {
                                            setTab('community-guidelines');
                                          } else if (p.externalUrl) {
                                            window.open(p.externalUrl, '_blank', 'noopener,noreferrer');
                                          } else {
                                            setTab(cleanSlug);
                                          }
                                        }}
                                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
                                        title="Preview Page"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>

                                      {/* Edit Button */}
                                      <button
                                        onClick={() => handleOpenEditPage(p)}
                                        className="p-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white rounded-lg border border-blue-500/30 transition-colors cursor-pointer"
                                        title="Edit Page Settings"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>

                                      {/* Quick Toggle Publish Button */}
                                      {isPublished ? (
                                        <button
                                          onClick={() => handleOpenPageConfirm(p.pageId, p.pageName, false)}
                                          className="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-300 hover:text-white rounded-lg font-bold text-xs transition-all cursor-pointer"
                                        >
                                          Unpublish
                                        </button>
                                      ) : (
                                        <button
                                          onClick={() => handleOpenPageConfirm(p.pageId, p.pageName, true)}
                                          className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white rounded-lg font-bold text-xs transition-all cursor-pointer"
                                        >
                                          Publish
                                        </button>
                                      )}

                                      {/* Delete custom/external page */}
                                      {p.pageType !== 'system' && (
                                        <button
                                          onClick={() => handleDeletePageRecord(p.pageId, p.pageName)}
                                          className="p-1.5 bg-rose-600/10 hover:bg-rose-600 text-rose-400 hover:text-white rounded-lg border border-rose-500/20 transition-colors cursor-pointer"
                                          title="Delete Page"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Audit Log Section */}
                <div className="pt-6 border-t border-slate-800 space-y-4">
                  <h4 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-500" />
                    <span>Admin Activity & Page Audit Log</span>
                  </h4>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 max-h-[260px] overflow-y-auto space-y-2.5">
                    {pageAuditLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No audit log entries recorded yet.</p>
                    ) : (
                      pageAuditLogs.map(log => (
                        <div key={log.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-slate-950 border border-slate-850 rounded-xl text-xs">
                          <div className="space-y-0.5">
                            <span className="font-bold text-white">{log.pageName}</span>
                            <span className={`ml-2 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                              log.action === 'Published' || log.action === 'Created' 
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' 
                                : log.action === 'Updated'
                                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                            }`}>
                              — {log.action}
                            </span>
                            <div className="text-[10px] text-slate-400 font-mono">Admin: {log.adminEmail}</div>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {safeFormatDateTime(log.timestamp)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Create / Edit Page Modal */}
                {isPageModalOpen && editingPage && (
                  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
                    <div className="modal-content bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full flex flex-col max-h-[90vh] shadow-2xl overflow-hidden text-left animate-in fade-in zoom-in-95">
                      {/* Modal Header */}
                      <div className="flex items-center justify-between border-b border-slate-800 p-5 sm:p-6 shrink-0 bg-slate-900/95 backdrop-blur-sm">
                        <div>
                          <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                            <Globe className="w-5 h-5 text-emerald-500" />
                            <span>{editingPage.pageId ? 'Edit Page Settings' : 'Create New Page / Link'}</span>
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Configure URL slug, destination links, title, description, and visibility.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPageModalOpen(false);
                            setEditingPage(null);
                          }}
                          className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Form wrapping scrollable body and sticky footer */}
                      <form onSubmit={handleSavePageForm} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                        {/* Modal Body (Scrollable Content Area) */}
                        <div className="modal-body flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs font-semibold">
                          {pageFormError && (
                            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl text-xs flex items-center space-x-2">
                              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                              <span>{pageFormError}</span>
                            </div>
                          )}

                          {pageFormSuccess && (
                            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs flex items-center space-x-2">
                              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
                              <span>{pageFormSuccess}</span>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Page Name *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. Tonygists Smart Test Hub"
                                value={editingPage.pageName || ''}
                                onChange={(e) => {
                                  const newName = e.target.value;
                                  setEditingPage(prev => {
                                    if (!prev) return prev;
                                    const autoSlug = !prev.pageId ? newName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : prev.slug;
                                    return { ...prev, pageName: newName, slug: autoSlug || prev.slug };
                                  });
                                }}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Unique URL Slug *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. smart-test-hub"
                                value={editingPage.slug || ''}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, slug: e.target.value }) : null)}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              />
                              <p className="text-[10px] font-mono text-slate-500 truncate">
                                Live URL: {window.location.origin}/{(editingPage.slug || 'slug').replace(/^\/+|\/+$/g, '')}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Page Type</label>
                              <select
                                value={editingPage.pageType || 'external'}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, pageType: e.target.value as any }) : null)}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              >
                                <option value="external">External Website / Linked Page</option>
                                <option value="custom">Custom Dynamic Page</option>
                                <option value="system">System Page</option>
                                <option value="service">Fintech / Tech Service Page</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Destination Website URL</label>
                              <input
                                type="url"
                                placeholder="https://sth.tonygists.name.ng/"
                                value={editingPage.externalUrl || ''}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, externalUrl: e.target.value }) : null)}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Display Title / Heading</label>
                              <input
                                type="text"
                                placeholder="Tonygists Smart Test Hub"
                                value={editingPage.title || ''}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, title: e.target.value }) : null)}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Action Button Text</label>
                              <input
                                type="text"
                                placeholder="Open Smart Test Hub"
                                value={editingPage.buttonText || ''}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, buttonText: e.target.value }) : null)}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-slate-300">Short Summary / Description</label>
                            <textarea
                              rows={4}
                              placeholder="Describe the platform, examinations covered, features and key benefits..."
                              value={editingPage.description || ''}
                              onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, description: e.target.value }) : null)}
                              className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium leading-relaxed focus:outline-none focus:border-emerald-500 min-h-[100px] resize-y scrollbar-thin overflow-y-auto"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-slate-300">Featured Image Banner URL</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                placeholder="https://images.unsplash.com/... or upload image"
                                value={editingPage.featuredImage || ''}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, featuredImage: e.target.value }) : null)}
                                className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white text-xs font-medium focus:outline-none focus:border-emerald-500 animate-none"
                              />
                              <label className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl cursor-pointer flex items-center space-x-1.5 transition-colors text-xs font-medium">
                                <Upload className="w-4 h-4" />
                                <span>{isUploadingPageCover ? 'Uploading...' : 'Upload'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleUploadPageImage}
                                  disabled={isUploadingPageCover}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>

                          {/* Dynamic App Download Section Settings */}
                          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-bold text-sm text-emerald-400 flex items-center space-x-2">
                                <Download className="w-4 h-4" />
                                <span>Dynamic App Download Section (Managed by Administrator)</span>
                              </h4>
                              <span className="text-[10px] text-slate-400">Optional</span>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className="text-slate-300">App Download URL (APK / Direct Link)</label>
                                <input
                                  type="url"
                                  placeholder="https://appstore.tonygists.name.ng/downloads/app.apk"
                                  value={editingPage.downloadUrl || ''}
                                  onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadUrl: e.target.value }) : null)}
                                  className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl font-mono text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-slate-300">App Version</label>
                                <input
                                  type="text"
                                  placeholder="e.g. v2.4.0 (Build 2026)"
                                  value={editingPage.downloadVersion || ''}
                                  onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadVersion: e.target.value }) : null)}
                                  className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="space-y-1.5">
                                <label className="text-slate-300">Package Size</label>
                                <input
                                  type="text"
                                  placeholder="e.g. 28.5 MB"
                                  value={editingPage.downloadSize || ''}
                                  onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadSize: e.target.value }) : null)}
                                  className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-slate-300">Target Platform</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Android 8.0+, iOS, Web"
                                  value={editingPage.downloadPlatform || ''}
                                  onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadPlatform: e.target.value }) : null)}
                                  className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-slate-300">Release / Updated Date</label>
                                <input
                                  type="text"
                                  placeholder="e.g. June 2026"
                                  value={editingPage.downloadLastUpdated || ''}
                                  onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadLastUpdated: e.target.value }) : null)}
                                  className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Download Availability Status</label>
                              <select
                                value={editingPage.downloadStatus || 'active'}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, downloadStatus: e.target.value as any }) : null)}
                                className="w-full px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-emerald-500"
                              >
                                <option value="active">Active & Available for Download</option>
                                <option value="maintenance">Under Maintenance (Temporarily Disabled)</option>
                                <option value="coming_soon">Coming Soon</option>
                              </select>
                            </div>
                          </div>

                          {/* Switches */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingPage.published !== false}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, published: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Published Status (Publicly Live)</span>
                            </label>

                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingPage.showOnHomepage !== false}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, showOnHomepage: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Show in Homepage Showcase</span>
                            </label>

                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingPage.showInNav !== false}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, showInNav: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Show in Header Navigation</span>
                            </label>

                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingPage.showInFooter !== false}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, showInFooter: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Show in Footer Links</span>
                            </label>

                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editingPage.openInNewTab !== false}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, openInNewTab: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Open in New Tab</span>
                            </label>

                            <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!editingPage.enableIframe}
                                onChange={(e) => setEditingPage(prev => prev ? ({ ...prev, enableIframe: e.target.checked }) : null)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-900"
                              />
                              <span className="text-slate-200">Allow Embedded Iframe View</span>
                            </label>
                          </div>
                        </div>

                        {/* Modal Footer (Sticky footer always accessible) */}
                        <div className="modal-footer flex-shrink-0 sticky bottom-0 z-20 bg-slate-900 border-t border-slate-800 px-5 sm:px-6 py-4 flex items-center justify-end space-x-3">
                          <button
                            type="button"
                            onClick={() => {
                              setIsPageModalOpen(false);
                              setEditingPage(null);
                            }}
                            className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors font-bold text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingPage}
                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all shadow-lg shadow-emerald-950/50 flex items-center space-x-2 disabled:opacity-50 cursor-pointer"
                          >
                            {isSavingPage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            <span>{isSavingPage ? 'Saving...' : (editingPage.pageId ? 'Update' : 'Save & Publish Page')}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {/* Quick Toggle Publish Confirmation Modal */}
                {pageConfirmModal && pageConfirmModal.open && (
                  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-left animate-in fade-in zoom-in-95">
                      <div className="flex items-center space-x-3 text-emerald-500 border-b border-slate-800 pb-3">
                        <Globe className="w-5 h-5 text-emerald-500 shrink-0" />
                        <h3 className="text-white font-bold text-base">
                          {pageConfirmModal.targetPublish ? 'Publish Page' : 'Unpublish Page'}
                        </h3>
                      </div>

                      <div className="space-y-3 text-xs text-slate-300">
                        <p className="text-sm text-white font-semibold">
                          Are you sure you want to {pageConfirmModal.targetPublish ? 'publish' : 'unpublish'} the page <span className="text-emerald-400 font-mono font-bold">"{pageConfirmModal.pageName}"</span>?
                        </p>
                        <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px]">
                          {pageConfirmModal.targetPublish 
                            ? 'Publishing this page will make it publicly accessible on the website immediately.' 
                            : 'Unpublishing this page will hide it from the website navigation and public access immediately.'}
                        </p>
                      </div>

                      <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => setPageConfirmModal(null)}
                          className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors font-bold text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleExecutePagePublishStatus}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-lg shadow-emerald-950/50"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bulk Publish / Unpublish Confirmation Modal */}
                {bulkConfirmModal && (
                  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-left animate-in fade-in zoom-in-95">
                      <div className="flex items-center space-x-3 text-emerald-500 border-b border-slate-800 pb-3">
                        <Globe className="w-5 h-5 text-emerald-500 shrink-0" />
                        <h3 className="text-white font-bold text-base">
                          {bulkConfirmModal === 'publish_all' ? 'Publish All Pages' : 'Unpublish All Pages'}
                        </h3>
                      </div>

                      <div className="space-y-3 text-xs text-slate-300">
                        <p className="text-sm text-white font-semibold">
                          Are you sure you want to {bulkConfirmModal === 'publish_all' ? 'publish' : 'unpublish'} ALL site pages?
                        </p>
                        <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px]">
                          This action will apply {bulkConfirmModal === 'publish_all' ? 'published' : 'unpublished'} status to all pages in the list simultaneously.
                        </p>
                      </div>

                      <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => setBulkConfirmModal(null)}
                          className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors font-bold text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkPublishStatus(bulkConfirmModal === 'publish_all')}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-lg shadow-emerald-950/50"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==========================================
                SUPER ADMIN: PRODUCTION D1 & CLOUDFLARE DIAGNOSTIC
                ========================================== */}
            {activeAdminSection === 'd1_diagnostic' && (
              <ProductionDatabaseDiagnostic
                user={user}
                displayedSubscribersCount={subscribers.length}
                dashboardSubscribersError={subscribersError}
                onMigrationComplete={() => reloadAllAdminData()}
              />
            )}

            {/* ==========================================
                SUPER ADMIN: COPYRIGHT REGISTRATION & CERTIFICATES
                ========================================== */}
            {activeAdminSection === 'copyright_registration' && (
              <CopyrightAdminSection user={user} isDarkMode={true} />
            )}

            {/* ==========================================
                SUPER ADMIN: NEWSLETTER SENT HISTORY
                ========================================== */}
            {activeAdminSection === 'newsletter_sent' && (
              <NewsletterSentAdminSection 
                user={user} 
                isDarkMode={true} 
                onSelectSection={handleSelectAdminSection} 
                onEditNewsletter={handleEditSentNewsletter}
              />
            )}

            {/* ==========================================
                B-1: OVERVIEW ANALYTICS DASHBOARD
                ========================================== */}
            {activeAdminSection === 'overview' && (
              <div className="space-y-8 text-left uppercase font-mono font-bold tracking-wider">
                <h3 className="text-white text-md border-b border-slate-800 pb-3">Operational Indices</h3>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-1">
                    <p className="text-slate-500">Blog Posts</p>
                    <p className="text-xl text-white font-display font-medium tracking-tight mt-1">{posts.length}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-1">
                    <p className="text-slate-500">Comments total</p>
                    <p className="text-xl text-white font-display font-medium tracking-tight mt-1">{comments.length}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-1">
                    <p className="text-slate-500">Inquiry tickets</p>
                    <p className="text-xl text-white font-display font-medium tracking-tight mt-1">{inquiries.length}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 space-y-1">
                    <p className="text-slate-500">Newsletter Subs</p>
                    <p className="text-xl text-white font-display font-medium tracking-tight mt-1">{getNewsletterSubscriberCount(subscribers)}</p>
                  </div>
                </div>

                {/* Orders upgrade moderator */}
                <div className="space-y-4 pt-10 border-t border-slate-800/20">
                  <h4 className="text-slate-400 text-sm">Store client Purchases Log ({orders.length})</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left capitalize text-[10px] tracking-normal font-normal">
                      <thead>
                        <tr className="border-b border-slate-850 text-slate-500 uppercase font-mono font-bold">
                          <th className="pb-2">Client Account</th>
                          <th className="pb-2">Voucher Product</th>
                          <th className="pb-2">Cost</th>
                          <th className="pb-2">Status</th>
                          <th className="pb-2 text-right">Moderations</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850 text-slate-300">
                        {orders.map(o => (
                          <tr key={o.id} className="hover:bg-slate-900/40">
                            <td className="py-3 font-mono">{o.userEmail}</td>
                            <td className="py-3">{o.productTitle}</td>
                            <td className="py-3 font-semibold text-rose-500">{o.price}</td>
                            <td className="py-3">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                o.paymentStatus === 'completed' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                              }`}>
                                {o.paymentStatus}
                              </span>
                            </td>
                            <td className="py-3 text-right space-x-1.5">
                              {o.paymentStatus !== 'completed' && (
                                <button 
                                  onClick={() => handleUpdateOrderStatus(o.id, 'completed')}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold p-1 px-2 rounded font-mono text-[9px] cursor-pointer"
                                  title="Approve / Activate Download"
                                >
                                  Activate
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}

            {/* ==========================================
                B-1.5: REGISTERED USERS MANAGEMENT
                ========================================== */}
            {activeAdminSection === 'users' && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 gap-4">
                  <div>
                    <h3 className="text-white text-base font-display font-bold flex items-center space-x-2">
                      <ShieldCheck className="w-5 h-5 text-rose-500" />
                      <span>Registered User Accounts ({siteUsers.length})</span>
                    </h3>
                    <p className="text-slate-400 text-xs mt-1">Manage user roles, access statuses, and permissions across the platform.</p>
                  </div>
                  <button
                    onClick={() => reloadAllAdminData()}
                    className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 cursor-pointer self-start md:self-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Users</span>
                  </button>
                </div>

                {/* Search & Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="Search user name or email..."
                      value={userSearchTerm}
                      onChange={(e) => setUserSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <select
                    value={userRoleFilter}
                    onChange={(e: any) => setUserRoleFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    <option value="all">All Roles</option>
                    <option value="admin">Administrators Only</option>
                    <option value="user">Standard Readers / Users</option>
                  </select>
                  <select
                    value={userStatusFilter}
                    onChange={(e: any) => setUserStatusFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Accounts</option>
                    <option value="suspended">Suspended Accounts</option>
                    <option value="blocked">Blocked Accounts</option>
                  </select>
                </div>

                {/* User Cards / List */}
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                  {(() => {
                    const filteredUsers = siteUsers.filter(u => {
                      const matchSearch = !userSearchTerm || 
                        (u.displayName && u.displayName.toLowerCase().includes(userSearchTerm.toLowerCase())) ||
                        (u.email && u.email.toLowerCase().includes(userSearchTerm.toLowerCase()));
                      const isSuperAdminAccount = u.email?.toLowerCase().trim() === 'tonygists@gmail.com' || u.role === 'super_admin';
                      const matchRole = userRoleFilter === 'all' || (userRoleFilter === 'admin' ? (u.role === 'admin' || u.role === 'super_admin' || isSuperAdminAccount) : (u.role === userRoleFilter && !isSuperAdminAccount));
                      const matchStatus = userStatusFilter === 'all' || (u.status || 'active') === userStatusFilter;
                      return matchSearch && matchRole && matchStatus;
                    });

                    if (filteredUsers.length === 0) {
                      return (
                        <div className="p-8 text-center text-slate-500 italic bg-slate-950/50 rounded-2xl border border-slate-850">
                          No user records found matching the current search criteria.
                        </div>
                      );
                    }

                    return filteredUsers.map(u => {
                      const isSuperAdmin = u.email?.toLowerCase().trim() === 'tonygists@gmail.com' || u.role === 'super_admin';
                      const isUserAdmin = u.role === 'admin' || isSuperAdmin;
                      const userStatus = u.status || 'active';

                      return (
                        <div key={u.uid} className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-left">
                          <div className="flex items-start space-x-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 font-bold text-xs text-slate-300 overflow-hidden">
                              {u.photoURL ? (
                                <img referrerPolicy="no-referrer" src={u.photoURL} alt={u.displayName || 'user'} className="w-full h-full object-cover" />
                              ) : (
                                (u.displayName || u.email || 'U').substring(0, 2).toUpperCase()
                              )}
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2 flex-wrap">
                                <h4 className="font-bold text-sm text-white">{u.displayName || 'Anonymous Reader'}</h4>
                                <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                                  isUserAdmin ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400' : 'bg-blue-500/10 border border-blue-500/30 text-blue-400'
                                }`}>
                                  {isSuperAdmin ? 'SUPER ADMIN' : u.role.toUpperCase()}
                                </span>
                                <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                                  userStatus === 'active' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' :
                                  userStatus === 'suspended' ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400' :
                                  'bg-red-500/10 border border-red-500/30 text-red-400'
                                }`}>
                                  {userStatus.toUpperCase()}
                                </span>
                              </div>
                              <p className="text-xs text-slate-400 font-mono">{u.email}</p>
                              <p className="text-[10px] text-slate-500 font-mono">UID: {u.uid}</p>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2 self-end md:self-auto flex-wrap gap-y-2">
                            {/* Role Switcher */}
                            {!isSuperAdmin && (
                              <button
                                onClick={() => handleUpdateUserRole(u.uid, isUserAdmin ? 'user' : 'admin')}
                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer border ${
                                  isUserAdmin
                                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                                    : 'bg-rose-600/20 border-rose-500/40 text-rose-300 hover:bg-rose-600 hover:text-white'
                                }`}
                              >
                                {isUserAdmin ? 'Demote to Reader' : 'Make Administrator'}
                              </button>
                            )}

                            {/* Status Switcher */}
                            {!isSuperAdmin && (
                              <select
                                value={userStatus}
                                onChange={(e: any) => handleUpdateUserStatus(u.uid, e.target.value)}
                                className="bg-slate-900 border border-slate-800 text-slate-300 rounded-lg text-[10px] font-mono px-2 py-1.5 focus:outline-none focus:border-rose-500 cursor-pointer"
                              >
                                <option value="active">Status: Active</option>
                                <option value="suspended">Status: Suspended</option>
                                <option value="blocked">Status: Blocked</option>
                              </select>
                            )}

                            {/* Delete User Profile */}
                            {!isSuperAdmin && (
                              <button
                                onClick={() => handleDeleteUserRecordBtn(u.uid, u.email)}
                                className="p-1.5 bg-slate-900 hover:bg-rose-950 border border-slate-800 text-slate-400 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                                title="Delete User Record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* ==========================================
                B-1.3: ADVERTISEMENT BOOKINGS REGISTRY ADMIN
                ========================================== */}
            {activeAdminSection === 'advert_bookings' && (
              <AdvertAdminView isDarkMode={isDarkMode} />
            )}

            {/* ==========================================
                B-1.5: LIVE CHAT AND AI ACADEMY MANAGER
                ========================================== */}
            {activeAdminSection === 'live_chat' && (
              <LiveChatAdminSection isDarkMode={isDarkMode} />
            )}

            {/* ==========================================
                B-1.8: BLOG POSTS (BLOGGER FEED & FIRESTORE VISIBILITY MANAGER)
                ========================================== */}
            {/* ==========================================
                POST TEMPLATE SETTINGS
                ========================================== */}
            {activeAdminSection === 'post_template' && (
              <PostTemplateSettings
                isDarkMode={isDarkMode}
                siteSettings={siteSettings}
                onSaveTemplate={async (templateHtml: string) => {
                  if (siteSettings) {
                    await updateSiteSettings({ ...siteSettings, postTemplate: templateHtml });
                    setSiteSettings(prev => prev ? { ...prev, postTemplate: templateHtml } : null);
                  }
                }}
                onOpenCreatePost={() => handleOpenBlogPostEd()}
              />
            )}

            {activeAdminSection === 'blog_posts' && (
              <BloggerPostManager
                isDarkMode={isDarkMode}
                onRefreshPosts={reloadAllAdminData}
                onOpenCreatePost={() => handleOpenBlogPostEd()}
                onOpenPostTemplate={() => setActiveAdminSection('post_template')}
              />
            )}

            {/* ==========================================
                B-2: BLOGGER XML BACKUP MIGRATE TOOL
                ========================================== */}
            {activeAdminSection === 'blogger_import' && (
              <BloggerImportAdminSection
                isDarkMode={isDarkMode}
                onRefreshPosts={reloadAllAdminData}
                setTab={setTab}
                setSelectedPostId={setSelectedPostId}
              />
            )}

            {/* ==========================================
                B-3: BLOGS MANAGER
                ========================================== */}
            {activeAdminSection === 'blogs' && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-white text-base font-display font-bold flex items-center gap-2">
                      <FileText className="w-5 h-5 text-rose-500" />
                      <span>Syndicated Articles list ({posts.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Manage, preview, edit, or create syndicated articles and sync across all 5 social networks.
                    </p>
                  </div>
                  
                  <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                    <button
                      type="button"
                      id="manage-blogs-ai-auto-generate-btn"
                      onClick={() => {
                        setAiGeneratorInitialTab('generator');
                        setIsAiGeneratorModalOpen(true);
                      }}
                      className="bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white px-4 py-2 rounded-xl flex items-center space-x-1.5 font-extrabold text-xs cursor-pointer shadow-lg active:scale-95 transition-all"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>AI AUTO GENERATE POSTS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAiGeneratorInitialTab('categories');
                        setIsAiGeneratorModalOpen(true);
                      }}
                      className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-indigo-300 px-3 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all"
                    >
                      <FolderKanban className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Categories</span>
                    </button>
                    <button 
                      onClick={() => reloadAllAdminData()}
                      className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 px-3 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer transition-all active:scale-95"
                      title="Reload and Sync Articles Pool"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-rose-400 ${isLoading ? 'animate-spin' : ''}`} />
                      <span>Sync Feed</span>
                    </button>
                    <button 
                      onClick={() => handleOpenBlogPostEd()}
                      className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create Article</span>
                    </button>
                    <button 
                      id="admin-generate-blog-post-btn"
                      onClick={handleGenerateSinglePostDirect}
                      disabled={isTriggeringJob || isGeneratingPosts}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all disabled:opacity-50"
                      title="Quick-generate one fact-checked AI draft"
                    >
                      {isTriggeringJob ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Zap className="w-4 h-4" />
                      )}
                      <span>{isTriggeringJob ? 'Generating Draft...' : 'Quick AI Draft'}</span>
                    </button>
                  </div>
                </div>

                {/* Generation Action Toast Message */}
                {generationActionMessage && (
                  <div className="bg-indigo-950/80 border border-indigo-500/40 rounded-xl p-3 flex items-center space-x-3 text-xs text-indigo-200">
                    <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                    <span>{generationActionMessage}</span>
                  </div>
                )}

                {/* Blog Admin Stats Panel */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Total Posts</p>
                    <p className="text-xl font-display font-bold text-white mt-1">{posts.length}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Published</p>
                    <p className="text-xl font-display font-bold text-emerald-400 mt-1">{posts.filter(p => (p.status || 'published') === 'published').length}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Drafts</p>
                    <p className="text-xl font-display font-bold text-amber-400 mt-1">{posts.filter(p => p.status === 'draft').length}</p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Native Posts</p>
                    <p className="text-xl font-display font-bold text-indigo-400 mt-1">
                      {posts.filter(p => !isBlogspotPost(p)).length}
                    </p>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left relative group">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Categories</p>
                    <p className="text-xl font-display font-bold text-indigo-400 mt-1">
                      {Array.from(new Set(posts.map(p => p.category || 'General').filter(Boolean))).length}
                    </p>
                    <div className="hidden group-hover:block absolute bottom-full mb-2 left-0 bg-slate-950 border border-slate-800 p-2 rounded-lg text-[10px] text-slate-300 max-w-xs z-50 shadow-xl">
                      {Array.from(new Set(posts.map(p => p.category || 'General').filter(Boolean))).join(', ')}
                    </div>
                  </div>
                  <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Unique Tags</p>
                    <p className="text-xl font-display font-bold text-teal-400 mt-1">
                      {Array.from(new Set(posts.flatMap(p => p.tags || []).filter(Boolean))).length}
                    </p>
                  </div>
                </div>

                {/* BULK GENERATION COMMAND CENTER */}
                {activeGenerationJob && !isJobPanelDismissed && (
                  <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-5 text-left space-y-4 shadow-2xl relative overflow-hidden backdrop-blur-sm">
                    {/* Top Status Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                      <div className="flex items-center space-x-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          activeGenerationJob.status === 'running'
                            ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/40'
                            : activeGenerationJob.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        }`}>
                          {activeGenerationJob.status === 'running' ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : activeGenerationJob.status === 'completed' ? (
                            <CheckCircle className="w-5 h-5" />
                          ) : (
                            <Clock className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-bold text-white font-display">
                              {activeGenerationJob.status === 'completed' ? 'Generation Complete ✓' : 'AI Blog Generation Queue'}
                            </h4>
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${
                              activeGenerationJob.status === 'running'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                : activeGenerationJob.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              {activeGenerationJob.status === 'completed' ? 'SUCCESS' : activeGenerationJob.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            Job ID: {activeGenerationJob.jobId} • Started: {new Date(activeGenerationJob.startTime).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>

                      {/* Command Center Action Controls */}
                      <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                        {activeGenerationJob.status === 'running' ? (
                          <button
                            onClick={handleCancelGeneration}
                            className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/40 text-rose-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-all active:scale-95"
                            title="Pause generation queue"
                          >
                            <StopCircle className="w-3.5 h-3.5" />
                            <span>Pause Job</span>
                          </button>
                        ) : activeGenerationJob.status !== 'completed' ? (
                          <button
                            onClick={handleResumeGeneration}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow transition-all active:scale-95"
                            title="Resume processing pending/unfinished items in this job"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Resume Job</span>
                          </button>
                        ) : null}

                        <button
                          onClick={() => setShowGenerationTerminal(!showGenerationTerminal)}
                          className={`border px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-all ${
                            showGenerationTerminal
                              ? 'bg-slate-800 border-slate-600 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-850'
                          }`}
                          title="Toggle live execution logs"
                        >
                          <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Logs ({activeGenerationJob.logs?.length || 0})</span>
                        </button>

                        <button
                          onClick={() => setShowJobItemsDrawer(!showJobItemsDrawer)}
                          className="bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-850 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-all"
                          title="Toggle detailed queue breakdown"
                        >
                          <ListFilter className="w-3.5 h-3.5 text-teal-400" />
                          <span>Queue Details</span>
                          {showJobItemsDrawer ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>

                        <button
                          onClick={() => setIsJobPanelDismissed(true)}
                          className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                          title="Hide this monitor panel (background job will continue)"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Metric Cards Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Total</p>
                        <p className="text-base font-bold text-white mt-0.5">{activeGenerationJob.total}</p>
                      </div>
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Completed</p>
                        <p className="text-base font-bold text-emerald-400 mt-0.5">{activeGenerationJob.completed}/{activeGenerationJob.total}</p>
                      </div>
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Current</p>
                        <p className="text-base font-bold text-indigo-400 mt-0.5">
                          {activeGenerationJob.status === 'completed' ? activeGenerationJob.total : activeGenerationJob.current}/{activeGenerationJob.total}
                        </p>
                      </div>
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Pending</p>
                        <p className="text-base font-bold text-slate-300 mt-0.5">
                          {activeGenerationJob.items.filter(it => it.status === 'pending').length}
                        </p>
                      </div>
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Retrying</p>
                        <p className="text-base font-bold text-amber-400 mt-0.5">
                          {activeGenerationJob.items.filter(it => it.status === 'retrying').length}
                        </p>
                      </div>
                      <div className="bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-mono text-slate-400 uppercase">Generating</p>
                        <p className="text-base font-bold text-cyan-400 mt-0.5">
                          {activeGenerationJob.items.filter(it => it.status === 'generating').length}
                        </p>
                      </div>
                    </div>

                    {/* Live Progress Bar & Current Activity Card */}
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-1">
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white text-sm">
                              {activeGenerationJob.status === 'completed' ? (
                                `Generation Complete ✓`
                              ) : (
                                `Generating post ${activeGenerationJob.current}/${activeGenerationJob.total}`
                              )}
                            </span>
                            {activeGenerationJob.status !== 'completed' && (
                              <span className="text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-bold">
                                Attempt: {activeGenerationJob.currentAttempt || 1} • Status: {
                                  activeGenerationJob.currentStatus === 'retrying' || activeGenerationJob.items.find(it => it.index === activeGenerationJob.current)?.status === 'retrying'
                                    ? 'Retrying'
                                    : activeGenerationJob.currentStatus === 'saving'
                                    ? 'Saving'
                                    : 'Generating'
                                }
                              </span>
                            )}
                          </div>
                          <p className="text-slate-300 text-xs truncate max-w-xl">
                            {activeGenerationJob.status === 'completed' ? (
                              <span className="text-emerald-400 font-semibold">
                                Total Posts: {activeGenerationJob.total} • Successfully Generated: {activeGenerationJob.completed} • Pending: 0 • Failed: 0
                              </span>
                            ) : (
                              <span>Current topic: <strong className="text-white">"{activeGenerationJob.currentTitle}"</strong></span>
                            )}
                          </p>
                        </div>
                        <div className="text-indigo-400 font-mono font-bold text-sm shrink-0">
                          {Math.round((activeGenerationJob.completed / Math.max(1, activeGenerationJob.total)) * 100)}%
                        </div>
                      </div>

                      {/* Progress bar track */}
                      <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-emerald-500 h-3 rounded-full transition-all duration-300"
                          style={{ 
                            width: `${Math.min(100, Math.round((activeGenerationJob.completed / Math.max(1, activeGenerationJob.total)) * 100))}%` 
                          }}
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-[11px] text-slate-400 font-mono gap-1 pt-0.5">
                        <span>✓ Continuous auto-retry until 100% success</span>
                        <span>✓ Progressive backoff (5s, 10s, 20s, 40s, 60s)</span>
                        <span>✓ Instant Firestore write verification</span>
                      </div>
                    </div>

                    {/* Live Monospace Execution Terminal */}
                    {showGenerationTerminal && (
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-left">
                        <div className="flex items-center justify-between border-b border-slate-850 pb-2">
                          <div className="flex items-center space-x-2 text-xs font-mono font-bold text-slate-300">
                            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Live Execution Terminal</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Auto-scrolling • Last 250 events
                          </span>
                        </div>
                        <div className="max-h-48 overflow-y-auto font-mono text-[11px] space-y-1.5 pr-2 select-text">
                          {activeGenerationJob.logs && activeGenerationJob.logs.length > 0 ? (
                            activeGenerationJob.logs.map((log) => (
                              <div key={log.id} className="flex items-start space-x-2 leading-relaxed">
                                <span className="text-slate-400 shrink-0 text-[10px]">
                                  [{new Date(log.timestamp).toLocaleTimeString()}]
                                </span>
                                <span className={`break-words ${
                                  log.type === 'success'
                                    ? 'text-emerald-400 font-bold'
                                    : log.type === 'error'
                                    ? 'text-rose-400 font-bold'
                                    : log.type === 'warn'
                                    ? 'text-amber-400'
                                    : 'text-slate-300'
                                }`}>
                                  {log.message}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p className="text-slate-400 text-xs italic">Waiting for queue log events...</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Detailed Queue Items Breakdown Drawer */}
                    {showJobItemsDrawer && (
                      <div className="space-y-2 text-left">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-300 border-b border-slate-850 pb-2">
                          <div className="flex items-center space-x-2">
                            <ListFilter className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Queue Items Detail ({activeGenerationJob.items.length})</span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {activeGenerationJob.completed} published / {activeGenerationJob.total} total
                          </span>
                        </div>
                        <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                          {activeGenerationJob.items.map((item) => (
                            <div 
                              key={item.index} 
                              className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                                item.status === 'generating'
                                  ? 'bg-indigo-950/40 border-indigo-500/50 text-white shadow-sm'
                                  : item.status === 'retrying'
                                  ? 'bg-amber-950/30 border-amber-500/40 text-amber-200 shadow-sm'
                                  : item.status === 'completed'
                                  ? 'bg-slate-950/80 border-emerald-500/20 text-slate-200'
                                  : 'bg-slate-950/40 border-slate-850 text-slate-400'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5 flex-1 min-w-0 pr-3">
                                <span className="font-mono text-[10px] text-slate-400 w-5 shrink-0 text-right">
                                  #{item.index}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-slate-200 truncate">
                                    {item.postTitle || item.topic}
                                  </p>
                                  {item.postSlug ? (
                                    <p className="text-[10px] text-emerald-400 font-mono truncate">/blog/{item.postSlug}</p>
                                  ) : item.error ? (
                                    <p className="text-[10px] text-amber-400 font-mono truncate">Retrying: {item.error}</p>
                                  ) : (
                                    <p className="text-[10px] text-slate-400 truncate">{item.topic}</p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center space-x-2 shrink-0">
                                {item.attempts > 0 && (
                                  <span className="text-[10px] font-mono text-slate-400">
                                    Attempt: {item.attempts}
                                  </span>
                                )}
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase font-mono ${
                                  item.status === 'completed'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : item.status === 'generating'
                                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 animate-pulse'
                                    : item.status === 'retrying'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}>
                                  {item.status === 'completed' ? 'SUCCESS' : item.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Filter Tabs & Search Bar */}
                <div className="space-y-3">
                  {/* Source Categorization Tabs (All, Blogspot Imported, Native App) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 bg-slate-950/80 rounded-xl border border-slate-800">
                    <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-mono px-2">Source:</span>
                      {[
                        { id: 'all', label: 'All Articles', count: posts.length },
                        { id: 'blogger', label: '🌐 Imported from Blogspot', count: posts.filter(isBlogspotPost).length },
                        { id: 'native', label: '✍️ Native / App Created', count: posts.filter(p => !isBlogspotPost(p)).length }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setBlogSourceFilter(tab.id as any);
                            setSelectedBlogAdminIds(new Set());
                          }}
                          className={`px-3 py-1 rounded-lg transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
                            blogSourceFilter === tab.id
                              ? 'bg-rose-600 text-white font-bold shadow-sm'
                              : 'bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${
                            blogSourceFilter === tab.id ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                          }`}>
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Dedicated Blogspot Quick Actions */}
                    {posts.filter(isBlogspotPost).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Draft All Blogspot */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            const blogspotPosts = posts.filter(isBlogspotPost);
                            const count = blogspotPosts.length;
                            if (!confirm(`Put all ${count} Blogspot-imported articles into DRAFT mode?`)) return;

                            setIsBulkBlogActionRunning(true);
                            try {
                              const blogspotIds = blogspotPosts.map(p => p.id);
                              // 1. Update state immediately for instant UI feedback
                              setPosts(prev =>
                                prev.map(p =>
                                  isBlogspotPost(p)
                                    ? { ...p, published: false, status: 'draft', updatedAt: new Date().toISOString() }
                                    : p
                                )
                              );
                              // 2. Persist to Firestore client SDK and server
                              const res = await draftAllBlogspotPosts(blogspotIds);
                              reloadAllAdminData();
                              alert(`Successfully put all ${res.count || count} Blogspot articles into DRAFT!`);
                            } catch (err: any) {
                              alert(`Failed to set Blogspot posts to draft: ${err?.message || String(err)}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1 bg-amber-950/80 hover:bg-amber-900 border border-amber-800/80 text-amber-300 rounded-lg text-xs font-bold cursor-pointer transition shadow-xs"
                          title="Put all articles imported from Blogspot into Draft"
                        >
                          <FileEdit className="w-3.5 h-3.5 text-amber-400" />
                          <span>Draft All Blogspot ({posts.filter(isBlogspotPost).length})</span>
                        </button>

                        {/* Publish All Blogspot */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            const blogspotPosts = posts.filter(isBlogspotPost);
                            const count = blogspotPosts.length;
                            if (!confirm(`Publish all ${count} Blogspot-imported articles?`)) return;

                            setIsBulkBlogActionRunning(true);
                            try {
                              const blogspotIds = blogspotPosts.map(p => p.id);
                              // 1. Update state immediately
                              setPosts(prev =>
                                prev.map(p =>
                                  isBlogspotPost(p)
                                    ? { ...p, published: true, status: 'published', updatedAt: new Date().toISOString() }
                                    : p
                                )
                              );
                              // 2. Persist to Firestore client SDK and server
                              const res = await publishAllBlogspotPosts(blogspotIds);
                              reloadAllAdminData();
                              alert(`Successfully published all ${res.count || count} Blogspot articles!`);
                            } catch (err: any) {
                              alert(`Failed to publish Blogspot posts: ${err?.message || String(err)}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-300 rounded-lg text-xs font-bold cursor-pointer transition shadow-xs"
                          title="Publish all articles imported from Blogspot"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Publish All Blogspot ({posts.filter(isBlogspotPost).length})</span>
                        </button>

                        {/* Delete All Blogspot */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            const blogspotPosts = posts.filter(isBlogspotPost);
                            const count = blogspotPosts.length;
                            if (count === 0) return;

                            const choice = prompt(
                              `DELETE ALL BLOGSPOT POSTS (${count} articles)?\n\n` +
                              `Type "trash" to move all Blogspot posts to Trash.\n` +
                              `Type "delete" or "permanent" to Permanently Delete all from database.\n` +
                              `Or click Cancel to abort.`,
                              "trash"
                            );
                            if (!choice) return;

                            const isPermanent = choice.trim().toLowerCase() === 'delete' || choice.trim().toLowerCase() === 'permanent';
                            const isTrash = choice.trim().toLowerCase() === 'trash';
                            if (!isPermanent && !isTrash) {
                              alert('Invalid choice entered. Action aborted.');
                              return;
                            }

                            setIsBulkBlogActionRunning(true);
                            try {
                              const blogspotIds = blogspotPosts.map(p => p.id);
                              // 1. Immediately update UI state
                              if (isPermanent) {
                                setPosts(prev => prev.filter(p => !isBlogspotPost(p)));
                              } else {
                                setPosts(prev =>
                                  prev.map(p =>
                                    isBlogspotPost(p)
                                      ? { ...p, published: false, status: 'deleted', updatedAt: new Date().toISOString() }
                                      : p
                                  )
                                );
                              }
                              setSelectedBlogAdminIds(prev => {
                                const next = new Set(prev);
                                blogspotIds.forEach(id => next.delete(id));
                                return next;
                              });

                              // 2. Perform deletion on client Firestore + server
                              const res = await deleteAllBlogspotPosts(isPermanent, blogspotIds);
                              reloadAllAdminData();
                              alert(
                                isPermanent
                                  ? `Successfully permanently deleted all ${res.count || count} Blogspot articles from database!`
                                  : `Successfully moved all ${res.count || count} Blogspot articles to Trash!`
                              );
                            } catch (err: any) {
                              alert(`Failed to delete Blogspot posts: ${err?.message || String(err)}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1 bg-red-950/80 hover:bg-red-900 border border-red-800/80 text-red-300 rounded-lg text-xs font-bold cursor-pointer transition shadow-xs"
                          title="Delete or Trash all articles imported from Blogspot"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-400" />
                          <span>Delete All Blogspot ({posts.filter(isBlogspotPost).length})</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Status Filter Tabs & Mark All Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-semibold">
                      {[
                        { 
                          id: 'all', 
                          label: 'All Statuses', 
                          count: posts.filter(p => {
                            if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                            if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                            return true;
                          }).length 
                        },
                        { 
                          id: 'published', 
                          label: 'Published', 
                          count: posts.filter(p => {
                            if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                            if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                            return (p.status || 'published') === 'published';
                          }).length 
                        },
                        { 
                          id: 'draft', 
                          label: 'Drafts', 
                          count: posts.filter(p => {
                            if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                            if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                            return p.status === 'draft';
                          }).length 
                        },
                        { 
                          id: 'scheduled', 
                          label: 'Scheduled', 
                          count: posts.filter(p => {
                            if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                            if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                            return p.status === 'scheduled';
                          }).length 
                        },
                        { 
                          id: 'deleted', 
                          label: 'Trash', 
                          count: posts.filter(p => {
                            if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                            if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                            return p.status === 'deleted';
                          }).length 
                        }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setBlogStatusFilter(tab.id as any)}
                          className={`px-3 py-1.5 rounded-lg transition-all flex items-center space-x-1.5 cursor-pointer whitespace-nowrap ${
                            blogStatusFilter === tab.id
                              ? 'bg-rose-600 text-white font-bold shadow-sm'
                              : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${
                            blogStatusFilter === tab.id ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                          }`}>
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Action buttons: Clean Duplicates & Quick Mark All */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm("Run Duplicate Detection & Cleaner across all blog posts? This will identify identical or duplicate articles, keep the best version, and remove duplicates.")) return;
                          try {
                            const detRes = await fetchAdminApi('/api/admin/blog/detect-duplicates', {
                              method: 'POST'
                            });
                            const detData = await detRes.json();
                            if (!detRes.ok || !detData.success) {
                              alert("Detection failed: " + (detData.error || "Unknown error"));
                              return;
                            }
                            if (detData.duplicateCount === 0) {
                              alert("✓ Great news! No duplicate articles detected. Your catalog is clean.");
                              return;
                            }
                            const doRemove = confirm(`Detected ${detData.duplicateCount} duplicate post(s) across ${detData.totalAnalyzed} analyzed articles.\n\nWould you like to permanently remove these ${detData.duplicateCount} duplicates now?`);
                            if (!doRemove) return;

                            const remRes = await fetchAdminApi('/api/admin/blog/remove-duplicates', {
                              method: 'POST',
                              body: JSON.stringify({ dryRun: false })
                            });
                            const remData = await remRes.json();
                            if (remRes.ok && remData.success) {
                              alert(`✓ Success! Removed ${remData.removedCount} duplicate articles. Your catalog is now clean and unique.`);
                              reloadAllAdminData();
                            } else {
                              alert("Removal failed: " + (remData.error || "Unknown error"));
                            }
                          } catch (err: any) {
                            alert("Error running duplicate cleaner: " + (err?.message || err));
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800/60 text-amber-300 rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition"
                        title="Scan for duplicate AI articles and remove duplicates"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Clean Duplicates</span>
                      </button>

                      {/* Quick Mark All in database dropdown */}
                      <div className="relative group">
                        <button
                          type="button"
                          disabled={posts.length === 0 || isBulkBlogActionRunning}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition"
                        >
                          <CheckSquare className="w-3.5 h-3.5 text-rose-500" />
                          <span>
                            {blogSourceFilter === 'blogger' ? 'Mark All Blogspot' : blogSourceFilter === 'native' ? 'Mark All Native' : 'Mark All'} (
                            {posts.filter(p => {
                              if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                              if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                              return true;
                            }).length}
                            )
                          </span>
                          <ChevronDown className="w-3 h-3 text-slate-500" />
                        </button>
                      <div className="hidden group-hover:block absolute right-0 top-full mt-1 w-56 bg-slate-900 border border-slate-800 rounded-xl shadow-xl z-50 p-1.5 space-y-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const target = posts.filter(p => {
                              if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                              if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                              return true;
                            });
                            if (!confirm(`Mark ALL ${target.length} ${blogSourceFilter === 'blogger' ? 'Blogspot ' : ''}posts as PUBLISHED?`)) return;
                            setIsBulkBlogActionRunning(true);
                            try {
                              const allIds = target.map(p => p.id);
                              await bulkUpdateBlogPostStatus(allIds, 'published');
                              reloadAllAdminData();
                              alert(`Published all ${allIds.length} posts!`);
                            } catch (e: any) {
                              alert(`Error: ${e.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 flex items-center gap-2 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark All as Published</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const target = posts.filter(p => {
                              if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                              if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                              return true;
                            });
                            if (!confirm(`Mark ALL ${target.length} ${blogSourceFilter === 'blogger' ? 'Blogspot ' : ''}posts as DRAFT?`)) return;
                            setIsBulkBlogActionRunning(true);
                            try {
                              const allIds = target.map(p => p.id);
                              await bulkUpdateBlogPostStatus(allIds, 'draft');
                              reloadAllAdminData();
                              alert(`Marked all ${allIds.length} posts as draft.`);
                            } catch (e: any) {
                              alert(`Error: ${e.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-amber-400 hover:bg-amber-500/10 flex items-center gap-2 cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Mark All as Draft</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const target = posts.filter(p => {
                              if (blogSourceFilter === 'blogger' && !isBlogspotPost(p)) return false;
                              if (blogSourceFilter === 'native' && isBlogspotPost(p)) return false;
                              return true;
                            });
                            if (!confirm(`Move ALL ${target.length} ${blogSourceFilter === 'blogger' ? 'Blogspot ' : ''}posts to TRASH (Deleted)?`)) return;
                            setIsBulkBlogActionRunning(true);
                            try {
                              const allIds = target.map(p => p.id);
                              await bulkDeleteBlogPosts(allIds, false);
                              reloadAllAdminData();
                              alert(`Moved all ${allIds.length} posts to trash.`);
                            } catch (e: any) {
                              alert(`Error: ${e.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Move All to Trash</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                  {posts.length > 0 && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={blogAdminSearch}
                        onChange={(e) => setBlogAdminSearch(e.target.value)}
                        placeholder="Search articles by title, category, slug, or ID..."
                        className="w-full bg-slate-900 border border-slate-800 text-white pl-10 pr-4 py-2.5 rounded-xl text-xs focus:outline-none focus:border-rose-500 transition-colors"
                      />
                    </div>
                  )}

                  {/* Bulk Actions Bar for Marked/Selected Items */}
                  {selectedBlogAdminIds.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl animate-fadeIn">
                      <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                        <span className="bg-rose-600 text-white px-2 py-0.5 rounded-md font-mono text-[11px] font-bold">
                          {selectedBlogAdminIds.size}
                        </span>
                        <span>posts marked</span>

                        <div className="flex items-center gap-2 ml-2 pl-2 border-l border-rose-500/30 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              const matching = posts.filter(post => {
                                if (blogSourceFilter === 'blogger' && !isBlogspotPost(post)) return false;
                                if (blogSourceFilter === 'native' && isBlogspotPost(post)) return false;
                                const currentStatus = post.status || 'published';
                                if (blogStatusFilter !== 'all' && currentStatus !== blogStatusFilter) return false;
                                if (!blogAdminSearch.trim()) return true;
                                const q = blogAdminSearch.toLowerCase();
                                return (
                                  post.title?.toLowerCase().includes(q) ||
                                  post.category?.toLowerCase().includes(q) ||
                                  post.slug?.toLowerCase().includes(q) ||
                                  post.id?.toLowerCase().includes(q)
                                );
                              });
                              setSelectedBlogAdminIds(new Set(matching.map(p => p.id)));
                            }}
                            className="text-rose-400 hover:underline cursor-pointer"
                          >
                            Select matching filter
                          </button>
                          <span className="text-rose-500/40">•</span>
                          {blogSourceFilter !== 'blogger' && posts.filter(isBlogspotPost).length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedBlogAdminIds(new Set(posts.filter(isBlogspotPost).map(p => p.id)))}
                                className="text-amber-400 hover:underline cursor-pointer font-medium"
                              >
                                Select all Blogspot ({posts.filter(isBlogspotPost).length})
                              </button>
                              <span className="text-rose-500/40">•</span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedBlogAdminIds(new Set(posts.map(p => p.id)))}
                            className="text-rose-400 hover:underline cursor-pointer"
                          >
                            Select all {posts.length}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-slate-400 uppercase mr-1">Mark Selected As:</span>
                        
                        {/* Publish */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            setIsBulkBlogActionRunning(true);
                            try {
                              const ids: string[] = Array.from(selectedBlogAdminIds);
                              await bulkUpdateBlogPostStatus(ids, 'published');
                              setSelectedBlogAdminIds(new Set());
                              reloadAllAdminData();
                              alert(`Published ${ids.length} posts successfully!`);
                            } catch (err: any) {
                              alert(`Failed to publish: ${err.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Publish</span>
                        </button>

                        {/* Draft */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            setIsBulkBlogActionRunning(true);
                            try {
                              const ids: string[] = Array.from(selectedBlogAdminIds);
                              await bulkUpdateBlogPostStatus(ids, 'draft');
                              setSelectedBlogAdminIds(new Set());
                              reloadAllAdminData();
                              alert(`Marked ${ids.length} posts as draft.`);
                            } catch (err: any) {
                              alert(`Failed: ${err.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Draft</span>
                        </button>

                        {/* Move to Trash */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            if (!confirm(`Move ${selectedBlogAdminIds.size} marked posts to Trash?`)) return;
                            setIsBulkBlogActionRunning(true);
                            try {
                              const ids: string[] = Array.from(selectedBlogAdminIds);
                              await bulkDeleteBlogPosts(ids, false);
                              setSelectedBlogAdminIds(new Set());
                              reloadAllAdminData();
                              alert(`Moved ${ids.length} posts to trash.`);
                            } catch (err: any) {
                              alert(`Failed: ${err.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Move to Trash</span>
                        </button>

                        {/* Permanent Delete */}
                        <button
                          type="button"
                          disabled={isBulkBlogActionRunning}
                          onClick={async () => {
                            if (!confirm(`PERMANENTLY DELETE ${selectedBlogAdminIds.size} marked posts from database? This CANNOT be undone!`)) return;
                            setIsBulkBlogActionRunning(true);
                            try {
                              const ids: string[] = Array.from(selectedBlogAdminIds);
                              await bulkDeleteBlogPosts(ids, true);
                              setSelectedBlogAdminIds(new Set());
                              reloadAllAdminData();
                              alert(`Permanently deleted ${ids.length} posts.`);
                            } catch (err: any) {
                              alert(`Failed: ${err.message}`);
                            } finally {
                              setIsBulkBlogActionRunning(false);
                            }
                          }}
                          className="px-2 py-1 bg-red-950 hover:bg-red-900 border border-red-800 text-red-300 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Permanent Delete</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedBlogAdminIds(new Set())}
                          className="px-2 py-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Articles List / Empty State */}
                <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                  {posts.length === 0 ? (
                    <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/60 space-y-4 my-2">
                      <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto shadow-inner">
                        <FileText className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-display font-bold text-slate-100">No Syndicated Articles Found</h4>
                        <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                          There are currently no articles in your database. You can create a new post manually or import articles.
                        </p>
                      </div>
                      <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                        <button 
                          onClick={() => handleOpenBlogPostEd()}
                          className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Create New Article</span>
                        </button>
                        <button 
                          onClick={() => reloadAllAdminData()}
                          className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-4 py-2.5 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer active:scale-95 transition-all"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-rose-400" />
                          <span>Sync / Refresh Feed</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    posts
                      .filter(post => {
                        if (blogSourceFilter === 'blogger' && !isBlogspotPost(post)) {
                          return false;
                        }
                        if (blogSourceFilter === 'native' && isBlogspotPost(post)) {
                          return false;
                        }
                        const currentStatus = post.status || 'published';
                        if (blogStatusFilter !== 'all' && currentStatus !== blogStatusFilter) {
                          return false;
                        }
                        if (!blogAdminSearch.trim()) return true;
                        const query = blogAdminSearch.toLowerCase();
                        return (
                          post.title?.toLowerCase().includes(query) ||
                          post.category?.toLowerCase().includes(query) ||
                          post.slug?.toLowerCase().includes(query) ||
                          post.id?.toLowerCase().includes(query)
                        );
                      })
                      .map(post => {
                        const statusVal = post.status || 'published';
                        const statusColors: Record<string, string> = {
                          published: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
                          draft: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
                          scheduled: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
                          deleted: 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                        };
                        const formatDate = (d: any) => {
                          if (!d) return 'N/A';
                          try {
                            const ms = typeof d === 'number' ? d : (d.seconds ? d.seconds * 1000 : Date.parse(d));
                            return isNaN(ms) ? 'N/A' : new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
                          } catch (e) {
                            return 'N/A';
                          }
                        };
                        const isChecked = selectedBlogAdminIds.has(post.id);
                        const isFromBlogspot = isBlogspotPost(post);

                        return (
                          <div 
                            key={post.id} 
                            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 transition-colors ${
                              isChecked 
                                ? 'bg-rose-950/20 border-rose-500/40' 
                                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            {/* Checkbox */}
                            <div className="pt-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  setSelectedBlogAdminIds(prev => {
                                    const next = new Set(prev);
                                    if (next.has(post.id)) next.delete(post.id);
                                    else next.add(post.id);
                                    return next;
                                  });
                                }}
                                className="rounded text-rose-600 focus:ring-rose-500 cursor-pointer w-4 h-4"
                              />
                            </div>

                            <div className="space-y-2 text-left flex-1 min-w-0">
                              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${statusColors[statusVal] || statusColors.published}`}>
                                  {statusVal}
                                </span>
                                {isFromBlogspot ? (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] font-mono font-bold flex items-center gap-1">
                                    <span>🌐 Blogspot</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-300 text-[10px] font-mono font-bold flex items-center gap-1">
                                    <span>✍️ Native</span>
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[10px] font-mono font-bold">
                                  {post.category || 'General'}
                                </span>
                                {post.views !== undefined && (
                                  <span className="text-[10px] font-mono text-slate-400">
                                    {post.views} Views
                                  </span>
                                )}
                              </div>
                              <h4 className="font-display font-semibold text-white text-sm" title={post.title}>
                                {post.title}
                              </h4>

                              {/* Detailed Metadata Fields required by Admin Spec */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-850">
                                <div><span className="text-slate-500">Post ID:</span> <span className="text-slate-300 select-all">{post.id}</span></div>
                                <div><span className="text-slate-500">Slug:</span> <span className="text-slate-300 select-all">{post.slug || post.id}</span></div>
                                <div><span className="text-slate-500">Created:</span> <span className="text-slate-300">{formatDate(post.createdAt || post.publishedAt)}</span></div>
                                <div><span className="text-slate-500">Published:</span> <span className="text-slate-300">{formatDate(post.publishedAt)}</span></div>
                                <div><span className="text-slate-500">Updated:</span> <span className="text-slate-300">{formatDate(post.updatedAt || post.publishedAt)}</span></div>
                              </div>
                            </div>
                            
                            <div className="flex items-center space-x-2 flex-wrap gap-y-1.5 justify-end flex-shrink-0 pt-1">
                              {/* Copy Portal Deep-Link */}
                              <button 
                                onClick={() => {
                                  const originUrl = window.location.origin;
                                  const publicUrl = `${originUrl}/blog/${post.slug || post.id}`;
                                  navigator.clipboard.writeText(publicUrl);
                                  setCopiedPostId(post.id);
                                  setTimeout(() => setCopiedPostId(null), 3000);
                                }}
                                className="bg-slate-950 border border-slate-800 hover:bg-emerald-600 hover:text-white text-slate-400 p-2 rounded-lg cursor-pointer transition-colors relative"
                                title="Share App Post Link"
                              >
                                {copiedPostId === post.id ? (
                                  <span className="text-[10px] font-bold text-emerald-400 absolute -top-9 left-1/2 transform -translate-x-1/2 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800 shadow animate-bounce uppercase whitespace-nowrap z-10">Copied Link!</span>
                                ) : null}
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>

                              {/* View in this Portal App */}
                              {setTab && (
                                <button 
                                  onClick={() => {
                                    const targetSlug = post.slug || post.id;
                                    if (setSelectedPostId) setSelectedPostId(targetSlug);
                                    setTab('blog', null, targetSlug);
                                  }}
                                  className="bg-slate-950 border border-slate-800 hover:bg-rose-600 hover:text-white text-slate-400 p-2 rounded-lg cursor-pointer transition-colors"
                                  title="Preview Post in App"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Quick Draft / Publish Toggle */}
                              <button 
                                onClick={async () => {
                                  const currentStatus = post.status || 'published';
                                  const newStatus = currentStatus === 'published' ? 'draft' : 'published';
                                  try {
                                    await saveBlogPost({ ...post, status: newStatus });
                                    reloadAllAdminData();
                                  } catch (err: any) {
                                    alert(`Failed to update status: ${err.message || String(err)}`);
                                  }
                                }}
                                className={`bg-slate-950 border border-slate-800 p-2 rounded-lg cursor-pointer transition-colors ${
                                  (post.status || 'published') === 'published' 
                                    ? 'hover:bg-amber-600/20 hover:text-amber-400 text-amber-500/80 border-amber-500/20' 
                                    : 'hover:bg-emerald-600/20 hover:text-emerald-400 text-emerald-500/80 border-emerald-500/20'
                                }`}
                                title={(post.status || 'published') === 'published' ? 'Unpublish (Set to Draft)' : 'Republish (Set to Published)'}
                              >
                                <FileLock className="w-3.5 h-3.5" />
                              </button>

                              <button 
                                onClick={() => handleOpenBlogPostEd(post)}
                                className="bg-slate-950 border border-slate-800 hover:bg-blue-600 hover:text-white text-slate-400 p-2 rounded-lg cursor-pointer transition-colors"
                                title="Edit"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete Button */}
                              <button 
                                onClick={() => handleDeletePost(post.id)}
                                className="bg-slate-950 border border-slate-800 hover:bg-rose-600 hover:text-white text-slate-400 p-2 rounded-lg cursor-pointer transition-colors"
                                title="Delete Permanently"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>

              </div>
            )}

            {/* ==========================================
                B-4: TECH SERVICES MANAGER
                ========================================== */}
            {activeAdminSection === 'services' && (
              <div className="space-y-6 text-left">
                <div className="flex items-center justify-between border-b border-slate-855 pb-3">
                  <h3 className="text-white text-base font-display font-bold">Dynamic Services Showcase</h3>
                  <button 
                    onClick={() => handleOpenServiceEd()}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1 font-bold text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Service</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[450px] overflow-y-auto pr-2">
                  {services.map(srv => (
                    <div key={srv.id} className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left flex justify-between items-start gap-4">
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono uppercase text-slate-500">ID: {srv.id}</p>
                        <h4 className="font-display font-bold text-xs text-white leading-snug">{srv.title}</h4>
                        <p className="text-[10px] font-mono text-rose-500 font-bold">Cost: {srv.price}</p>
                      </div>
                      <div className="flex space-x-1 flex-shrink-0">
                        <button 
                          onClick={() => handleOpenServiceEd(srv)}
                          className="p-1 px-2 hover:bg-blue-600 hover:text-white text-slate-400 rounded cursor-pointer"
                        >
                          Edit
                        </button>
                        <button 
                          onClick={async () => {
                            if (!confirm("Delete service list?")) return;
                            await deleteService(srv.id);
                            setServices(prev => prev.filter(s => s.id !== srv.id));
                          }}
                          className="p-1 px-2 hover:bg-rose-600 hover:text-white text-slate-400 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* ==========================================
                B-5: TECH PRODUCTS MANAGER
                ========================================== */}
            {activeAdminSection === 'products' && (
              <div className="space-y-6 text-left">
                <div className="flex items-center justify-between border-b border-slate-855 pb-3">
                  <div>
                    <h3 className="text-white text-base font-display font-bold">Applications Directory (Software Store)</h3>
                    <p className="text-slate-400 text-xs">Manage software application listings, pricing, source code packages, and directory headers.</p>
                  </div>
                  <button 
                    onClick={() => handleOpenProductEd()}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1 font-bold text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Application Item</span>
                  </button>
                </div>

                {/* Applications Directory Header & Description Form */}
                <form onSubmit={handleSaveSiteSettings} className="bg-slate-950 p-5 rounded-2xl border border-slate-850 space-y-4">
                  <h4 className="text-white text-xs font-mono uppercase font-bold tracking-wider text-rose-400">Applications Directory Page Header Texts</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-slate-400 text-[10px] font-mono uppercase">Header Title *</label>
                      <input 
                        type="text" 
                        required
                        value={siteSettings.applicationsDirectoryTitle ?? "TonyGists Applications Directory"}
                        onChange={(e) => setSiteSettings({...siteSettings, applicationsDirectoryTitle: e.target.value})}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-slate-400 text-[10px] font-mono uppercase">Header Subtitle / Description *</label>
                      <textarea 
                        rows={2} 
                        required
                        value={siteSettings.applicationsDirectorySubtitle ?? 'Acquire standalone software licenses, custom school automation packages, result checkers, and telecommunication VTU scripts with complete, secure, instant source code downloads.'}
                        onChange={(e) => setSiteSettings({...siteSettings, applicationsDirectorySubtitle: e.target.value})}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                  <button 
                    type="submit" 
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer"
                  >
                    Save Applications Directory Texts
                  </button>
                </form>

                <h4 className="text-white text-xs font-mono uppercase font-bold tracking-wider text-slate-400 pt-2">Application Software Listings</h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[450px] overflow-y-auto pr-2">
                  {products.map(prod => (
                    <div key={prod.id} className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left flex justify-between items-start gap-4">
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono uppercase text-slate-500">ID: {prod.id}</p>
                        <h4 className="font-display font-medium text-xs text-white leading-snug">{prod.title}</h4>
                        <p className="text-[10px] font-mono text-rose-500 font-bold">Price: {prod.price}</p>
                      </div>
                      <div className="flex space-x-1 flex-shrink-0">
                        <button 
                          onClick={() => handleOpenProductEd(prod)}
                          className="p-1 px-2 hover:bg-blue-600 hover:text-white text-slate-400 rounded cursor-pointer"
                        >
                          Edit
                        </button>
                        <button 
                          onClick={async () => {
                            if (!confirm("Delete product?")) return;
                            await deleteProduct(prod.id);
                            setProducts(prev => prev.filter(p => p.id !== prod.id));
                          }}
                          className="p-1 px-2 hover:bg-rose-600 hover:text-white text-slate-400 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* ==========================================
                B-6: BLOG DISCUSSION & COMMENT MANAGEMENT
                ========================================== */}
            {activeAdminSection === 'comments' && (() => {
              const nonSampleComments = comments.filter(c => !c.isSample && !c.isDemo);
              const editorialStarters = nonSampleComments.filter(c => isEditorialComment(c));
              const visitorComments = nonSampleComments.filter(c => isRealVisitorComment(c));

              const unreadVisitorCount = visitorComments.filter(c => !c.isReadByAdmin).length;
              const approvedVisitorCount = visitorComments.filter(c => isCommentPublished(c)).length;
              const publishedEditorialCount = editorialStarters.filter(c => isCommentPublished(c)).length;
              const totalPublicDiscussionCount = approvedVisitorCount + publishedEditorialCount;
              const pendingVisitorCount = visitorComments.filter(c => isCommentPendingModeration(c)).length;
              const spamCount = nonSampleComments.filter(c => c.isSpam || String(c.status || '').toLowerCase() === 'spam').length;
              const hiddenCount = nonSampleComments.filter(c => ['hidden', 'rejected', 'deleted'].includes(String(c.status || '').toLowerCase())).length;
              const sampleCount = comments.filter(c => c.isSample || c.isDemo).length;
              const totalRepliesCount = nonSampleComments
                .filter(c => isCommentPublished(c))
                .reduce((sum, item) => sum + (Array.isArray(item.replies) ? item.replies.length : 0), 0);

              const publishedEditorialPosts = posts.filter(p => !p.isComplianceDocument && p.status !== 'draft');
              const activeRegenPostId = editorialRegenPostId || (publishedEditorialPosts[0]?.id || posts[0]?.id || '');

              const filteredComments = comments.filter(c => {
                if (commentPostFilter !== 'all') {
                  const post = posts.find(p => p.id === commentPostFilter || p.slug === commentPostFilter);
                  const target = post || { id: commentPostFilter, slug: commentPostFilter };
                  if (!commentBelongsToPost(target, c)) return false;
                }

                if (commentStatusFilter === 'visitor' && (c.isSample || c.isDemo || isEditorialComment(c))) return false;
                if (commentStatusFilter === 'editorial' && (c.isSample || c.isDemo || !isEditorialComment(c))) return false;
                if (commentStatusFilter === 'unread' && (c.isReadByAdmin || c.isSample || c.isDemo || isEditorialComment(c))) return false;
                if (commentStatusFilter === 'sample' && !c.isSample && !c.isDemo) return false;
                if (commentStatusFilter === 'spam' && !c.isSpam && String(c.status || '').toLowerCase() !== 'spam') return false;
                if (commentStatusFilter === 'approved' && !isCommentPublished(c)) return false;
                if (commentStatusFilter === 'hidden' && !['hidden', 'rejected', 'deleted'].includes(String(c.status || '').toLowerCase())) return false;
                if (commentStatusFilter === 'pending' && !isCommentPendingModeration(c)) return false;

                if (commentSearchQuery.trim()) {
                  const q = commentSearchQuery.toLowerCase();
                  return (
                    (c.authorName || '').toLowerCase().includes(q) ||
                    (c.authorEmail || '').toLowerCase().includes(q) ||
                    (c.content || '').toLowerCase().includes(q) ||
                    (c.postSlug || '').toLowerCase().includes(q) ||
                    (c.postId || '').toLowerCase().includes(q)
                  );
                }

                return true;
              });

              const runBulkCommentAction = async (action: 'approve' | 'hide' | 'reject' | 'spam' | 'delete' | 'mark_read', ids?: string[]) => {
                const targetIds = ids || Array.from(selectedCommentIds);
                if (targetIds.length === 0) return;
                if (action === 'delete' && !confirm(`Permanently delete ${targetIds.length} discussion entry(ies)?`)) return;
                try {
                  const res = await fetchAdminApi('/api/admin/comments/bulk-action', {
                    method: 'POST',
                    body: JSON.stringify({ commentIds: targetIds, action })
                  });
                  const data = await res.json();
                  if (res.ok && data?.success) {
                    setSelectedCommentIds(new Set());
                    setCommentActionNotice(`Applied "${action}" to ${data.updatedCount || targetIds.length} entry(ies). Live counters synchronized.`);
                    emitCommentsUpdated({ action });
                    await reloadAllAdminData();
                  } else if (!res.ok) {
                    alert(data?.error || 'Unauthorized administrator access required.');
                  }
                } catch {
                  alert('Bulk comment action failed.');
                }
              };

              const handleSaveDiscussionRules = async () => {
                setIsSavingDiscussionRules(true);
                try {
                  const payload: CommentModerationSettings = {
                    ...commentSettings,
                    autoGenerateStarters: commentSettings.autoGenerateStarters !== false,
                    startersPerPost: Math.max(1, Math.min(6, Number(commentSettings.startersPerPost) || 3))
                  };
                  const res = await fetchAdminApi('/api/admin/comments/settings', {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                  });
                  if (res.ok) {
                    const data = await res.json().catch(() => null);
                    if (data?.settings) setCommentSettings(data.settings);
                    setCommentActionNotice('Blog discussion & automatic editorial starter settings saved.');
                  } else {
                    const errData = await res.json().catch(() => ({}));
                    alert(errData?.error || 'Failed to save discussion settings.');
                  }
                } finally {
                  setIsSavingDiscussionRules(false);
                }
              };

              return (
                <div className="space-y-5 text-left">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800 gap-3">
                    <div>
                      <h3 className="text-white text-base font-display font-bold flex items-center gap-2">
                        <span>Blog Discussion Management</span>
                        {unreadVisitorCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono text-[10px] font-bold">
                            {unreadVisitorCount} New Visitor
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Manage real visitor comments separately from clearly identified community discussion personas, customize persona avatars and colors, configure automatic discussion activation, and keep live post counters synchronized.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {unreadVisitorCount > 0 && (
                        <button
                          type="button"
                          onClick={() => runBulkCommentAction('mark_read', visitorComments.filter(c => !c.isReadByAdmin).map(c => c.id))}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer"
                        >
                          Mark Visitor Read ({unreadVisitorCount})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={commentSpamScanning}
                        onClick={async () => {
                          setCommentSpamScanning(true);
                          try {
                            const res = await fetchAdminApi('/api/admin/comments/auto-moderate', { method: 'POST' });
                            const data = await res.json();
                            if (res.ok && data?.success) {
                              setCommentActionNotice(`Spam Scan complete: ${data.flaggedSpam || 0} spam flagged, ${data.autoApproved || 0} clean approved.`);
                              emitCommentsUpdated({ action: 'auto-moderate' });
                              await reloadAllAdminData();
                            } else if (!res.ok) {
                              alert(data?.error || 'Unauthorized administrator access required.');
                            }
                          } finally {
                            setCommentSpamScanning(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{commentSpamScanning ? 'Scanning...' : 'Run Spam Scan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCommentSettings(prev => !prev)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                      >
                        Moderation Rules
                      </button>
                    </div>
                  </div>

                  {commentActionNotice && (
                    <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
                      <span>{commentActionNotice}</span>
                      <button type="button" onClick={() => setCommentActionNotice(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  )}

                  {/* Separated Discussion Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-slate-950 border border-emerald-500/30 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-emerald-400 block">Real Visitor Comments</span>
                      <span className="text-lg font-bold font-mono text-white mt-0.5 block">{visitorComments.length}</span>
                      <span className="text-[10px] font-mono text-emerald-400/80">{approvedVisitorCount} live • {pendingVisitorCount} pending</span>
                    </div>
                    <div className="bg-slate-950 border border-purple-500/30 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-purple-300 block">Persona Starters</span>
                      <span className="text-lg font-bold font-mono text-purple-200 mt-0.5 block">{editorialStarters.length}</span>
                      <span className="text-[10px] font-mono text-purple-300/75">{publishedEditorialCount} live • {editorialPersonas.filter(p => p.enabled !== false).length} personas</span>
                    </div>
                    <div className="bg-slate-950 border border-sky-500/25 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-sky-400 block">Total Public Count</span>
                      <span className="text-lg font-bold font-mono text-sky-300 mt-0.5 block">{totalPublicDiscussionCount}</span>
                      <span className="text-[10px] font-mono text-slate-400">Matches public article headers</span>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">In-Thread Replies</span>
                      <span className="text-lg font-bold font-mono text-white mt-0.5 block">{totalRepliesCount}</span>
                      <span className="text-[10px] font-mono text-slate-500">Visitor &amp; admin replies</span>
                    </div>
                    <div className="bg-slate-950 border border-amber-500/20 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-amber-400 block">Pending Review</span>
                      <span className="text-lg font-bold font-mono text-amber-400 mt-0.5 block">{pendingVisitorCount}</span>
                      <span className="text-[10px] font-mono text-slate-500">{unreadVisitorCount} unread by admin</span>
                    </div>
                    <div className="bg-slate-950 border border-rose-500/20 p-3 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-rose-400 block">Spam / Hidden</span>
                      <span className="text-lg font-bold font-mono text-rose-400 mt-0.5 block">{spamCount + hiddenCount}</span>
                      <span className="text-[10px] font-mono text-slate-500">{spamCount} spam • {hiddenCount} hidden</span>
                    </div>
                  </div>

                  {/* Community Discussion Starters & Personas Control Panel */}
                  <div className="bg-slate-950 border border-purple-500/30 rounded-2xl p-4 space-y-4 text-xs">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-bold text-purple-300">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span>Automatic Discussion Starters &amp; Community Personas</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Generates content-relevant discussion starters across published articles using diverse fictional community personas with distinct SVG avatars. Genuine visitors always retain their real profiles and verified status.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowPersonasManager(prev => !prev)}
                          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-purple-500/40 text-purple-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5 text-amber-400" />
                          <span>{showPersonasManager ? 'Hide Personas' : `Manage Personas (${editorialPersonas.filter(p => p.enabled !== false).length})`}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isEnsuringAllStarters}
                          onClick={async () => {
                            setIsEnsuringAllStarters(true);
                            try {
                              const res = await fetchAdminApi('/api/admin/comments/editorial-starters/ensure-all', {
                                method: 'POST',
                                body: JSON.stringify({
                                  count: Math.max(1, Math.min(6, Number(commentSettings.startersPerPost) || 3))
                                })
                              });
                              const data = await res.json();
                              if (res.ok && data?.success) {
                                setCommentActionNotice(
                                  `Activated ${data.createdTotal ?? data.totalCreated ?? 0} new starter(s) and upgraded ${data.upgradedTotal ?? 0} legacy entry(ies) across ${data.postsProcessed ?? data.postsActivated ?? 0} article(s).`
                                );
                                emitCommentsUpdated({ action: 'ensure-all-starters' });
                                await reloadAllAdminData();
                              } else {
                                alert(data?.error || 'Failed to activate editorial discussion starters.');
                              }
                            } finally {
                              setIsEnsuringAllStarters(false);
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isEnsuringAllStarters ? 'animate-spin' : ''}`} />
                          <span>{isEnsuringAllStarters ? 'Processing...' : 'Activate / Upgrade All Articles'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={commentSettings.autoGenerateStarters !== false}
                          onChange={(e) => setCommentSettings(prev => ({ ...prev, autoGenerateStarters: e.target.checked }))}
                          className="rounded text-purple-600"
                        />
                        <div>
                          <span className="font-bold block">Auto-generate starters on publish</span>
                          <span className="text-[10px] text-slate-400 block">Runs automatically for new &amp; active articles</span>
                        </div>
                      </label>

                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Starters Per Article (1–6)</label>
                          <input
                            type="number"
                            min={1}
                            max={6}
                            value={commentSettings.startersPerPost ?? 3}
                            onChange={(e) => setCommentSettings(prev => ({
                              ...prev,
                              startersPerPost: Math.max(1, Math.min(6, Number(e.target.value) || 3))
                            }))}
                            className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isSavingDiscussionRules}
                          onClick={handleSaveDiscussionRules}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isSavingDiscussionRules ? 'Saving...' : 'Save Setting'}
                        </button>
                      </div>

                      <div className="space-y-2 md:col-span-3 pt-2 border-t border-slate-800/80">
                        {(() => {
                          const selectedPost = posts.find(p => p.id === activeRegenPostId || p.slug === activeRegenPostId);
                          const selectedLiveCount = selectedPost
                            ? nonSampleComments.filter(c => isCommentPublished(c) && commentBelongsToPost(selectedPost, c)).length
                            : 0;
                          const runArticleCommentGeneration = async (mode: 'append' | 'regenerate') => {
                            if (!selectedPost) return;
                            const isAppend = mode === 'append';
                            if (isAppend) setIsGeneratingNewComments(true);
                            else setIsRegeneratingStarters(true);
                            try {
                              const endpoint = isAppend
                                ? '/api/admin/comments/editorial-starters/generate'
                                : '/api/admin/comments/editorial-starters/regenerate';
                              const res = await fetchAdminApi(endpoint, {
                                method: 'POST',
                                body: JSON.stringify({
                                  mode,
                                  post: {
                                    id: selectedPost.id,
                                    slug: selectedPost.slug,
                                    bloggerId: selectedPost.bloggerId,
                                    title: selectedPost.title,
                                    subtitle: selectedPost.subtitle,
                                    summary: selectedPost.summary || selectedPost.excerpt,
                                    excerpt: selectedPost.excerpt,
                                    category: selectedPost.category,
                                    tags: selectedPost.tags,
                                    content: selectedPost.content,
                                    publishedAt: selectedPost.publishedAt,
                                    status: selectedPost.status
                                  },
                                  count: Math.max(1, Math.min(6, Number(generateCommentCount || commentSettings.startersPerPost) || 3)),
                                  focusTopic: generateFocusTopic.trim() || undefined,
                                })
                              });
                              const data = await res.json().catch(() => ({}));
                              if (res.ok && data?.success) {
                                const publishedCount = typeof data.publishedCount === 'number'
                                  ? data.publishedCount
                                  : (Array.isArray(data.starters) ? data.starters.filter((s: any) => isCommentPublished(s)).length : 0);
                                const totalPublic = typeof data.totalPublicCount === 'number' ? data.totalPublicCount : null;
                                const mergedIncoming: Comment[] = Array.isArray(data.allArticleStarters) && data.allArticleStarters.length > 0
                                  ? data.allArticleStarters
                                  : (Array.isArray(data.starters) ? data.starters : []);
                                if (mergedIncoming.length > 0) {
                                  setComments(prev => {
                                    const map = new Map<string, Comment>();
                                    for (const c of prev) {
                                      if (!c || !c.id) continue;
                                      if (!isAppend && isEditorialComment(c) && commentBelongsToPost(selectedPost, c)) continue;
                                      map.set(c.id, c);
                                    }
                                    for (const c of mergedIncoming) {
                                      if (c && c.id) map.set(c.id, c);
                                    }
                                    return Array.from(map.values()).sort((a, b) => Date.parse(String(b.publishedAt || '')) - Date.parse(String(a.publishedAt || '')));
                                  });
                                }
                                setCommentStatusFilter('approved');
                                setCommentPostFilter(selectedPost.id);
                                if (publishedCount > 0) {
                                  const actionWord = isAppend ? 'Generated and published' : 'Regenerated and published';
                                  const totalText = totalPublic !== null ? ` Total live comments on this article: ${totalPublic}.` : '';
                                  setCommentActionNotice(
                                    `${actionWord} ${publishedCount} new community discussion comment(s) for "${selectedPost.title}".${totalText} All real visitor comments were preserved.`
                                  );
                                  if (isAppend) setGenerateFocusTopic('');
                                } else {
                                  setCommentActionNotice(
                                    `Saved ${data.generated || data.created || data.count || 0} comment(s) for "${selectedPost.title}", but 0 are currently publicly visible. Please check comment moderation status.`
                                  );
                                }
                                emitCommentsUpdated({
                                  postId: selectedPost.id,
                                  postSlug: selectedPost.slug,
                                  action: isAppend ? 'generate-new-comments' : 'regenerate-starters',
                                });
                                fetchAdminComments()
                                  .then((freshComments) => setComments(freshComments))
                                  .catch(() => {});
                                await reloadAllAdminData();
                              } else {
                                setCommentActionNotice(data?.error || (isAppend ? 'Failed to generate new comments.' : 'Failed to regenerate discussion starters.'));
                              }
                            } catch (err: any) {
                              setCommentActionNotice(err?.message || 'Unable to reach server to generate comments.');
                            } finally {
                              if (isAppend) setIsGeneratingNewComments(false);
                              else setIsRegeneratingStarters(false);
                            }
                          };

                          return (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-[10px] font-mono uppercase text-slate-400">
                                  Generate New Comments / Regenerate Starters for Article
                                </label>
                                {selectedPost && (
                                  <div className="flex items-center gap-2 text-[10px] font-mono">
                                    <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300">
                                      {selectedLiveCount} live on public article
                                    </span>
                                    {selectedPost.slug && (
                                      <a
                                        href={`/blog/${encodeURIComponent(selectedPost.slug)}#discussion`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 hover:underline font-semibold"
                                      >
                                        <span>View Public</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                                <select
                                  value={activeRegenPostId}
                                  onChange={(e) => setEditorialRegenPostId(e.target.value)}
                                  className="lg:col-span-4 w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white truncate"
                                >
                                  {publishedEditorialPosts.slice(0, 60).map(p => {
                                    const countForOption = nonSampleComments.filter(c => isCommentPublished(c) && commentBelongsToPost(p, c)).length;
                                    return (
                                      <option key={p.id} value={p.id}>
                                        {p.title.slice(0, 44)} ({countForOption} live)
                                      </option>
                                    );
                                  })}
                                </select>
                                <select
                                  aria-label="Number of comments to generate"
                                  value={generateCommentCount}
                                  onChange={(e) => setGenerateCommentCount(Math.max(1, Math.min(6, Number(e.target.value) || 3)))}
                                  className="lg:col-span-2 w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                                >
                                  {[1, 2, 3, 4, 5, 6].map(n => (
                                    <option key={n} value={n}>
                                      {n} {n === 1 ? 'comment' : 'comments'}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={generateFocusTopic}
                                  onChange={(e) => setGenerateFocusTopic(e.target.value)}
                                  maxLength={120}
                                  placeholder="Optional focus topic (e.g., 2027 goals)"
                                  className="lg:col-span-3 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white placeholder-slate-500"
                                />
                                <div className="lg:col-span-3 flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isGeneratingNewComments || isRegeneratingStarters || !activeRegenPostId}
                                    onClick={() => runArticleCommentGeneration('append')}
                                    className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap flex items-center justify-center gap-1.5"
                                    title="Add fresh new community persona comments without removing existing comments"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{isGeneratingNewComments ? 'Generating...' : 'Generate New'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRegeneratingStarters || isGeneratingNewComments || !activeRegenPostId}
                                    onClick={() => runArticleCommentGeneration('regenerate')}
                                    className="px-3 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40 font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    title="Replace existing persona starters with fresh ones while keeping real visitor comments and replies"
                                  >
                                    {isRegeneratingStarters ? 'Updating...' : 'Regenerate'}
                                  </button>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {showPersonasManager && (
                      <div className="pt-4 border-t border-slate-800 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h4 className="text-white font-bold text-xs flex items-center gap-1.5">
                              <span>Fictional Community Discussion Personas</span>
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 font-mono text-[10px]">
                                {editorialPersonas.filter(p => p.enabled !== false).length} Enabled / {editorialPersonas.length} Total
                              </span>
                            </h4>
                            <p className="text-[10px] text-slate-400">
                              Each persona retains a consistent non-photographic SVG avatar across articles. Adjust designs/colors, pause or remove personas, or add custom ones below.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingPersonas}
                              onClick={async () => {
                                if (!confirm('Reset the community persona pool to the 15 default Tonygists fictional personas?')) return;
                                setIsSavingPersonas(true);
                                try {
                                  const res = await fetchAdminApi('/api/admin/comments/personas/reset', { method: 'POST' });
                                  const data = await res.json();
                                  if (res.ok && Array.isArray(data?.personas)) {
                                    setEditorialPersonas(data.personas);
                                    setCommentActionNotice('Reset community persona pool to defaults. Use Regenerate or Activate/Upgrade to refresh existing starters.');
                                  }
                                } finally {
                                  setIsSavingPersonas(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 font-bold text-[11px] cursor-pointer"
                            >
                              Reset Defaults
                            </button>
                            <button
                              type="button"
                              disabled={isSavingPersonas}
                              onClick={async () => {
                                setIsSavingPersonas(true);
                                try {
                                  const saved = await saveEditorialPersonas(editorialPersonas);
                                  setEditorialPersonas(saved);
                                  setCommentActionNotice(`Saved ${saved.filter(p => p.enabled !== false).length} active community discussion persona(s).`);
                                } catch (err: any) {
                                  alert(err?.message || 'Failed to save personas.');
                                } finally {
                                  setIsSavingPersonas(false);
                                }
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                            >
                              {isSavingPersonas ? 'Saving...' : 'Save Persona Changes'}
                            </button>
                          </div>
                        </div>

                        {/* Add Persona Row */}
                        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
                          <div className="lg:col-span-2">
                            <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">New Persona Display Name</label>
                            <input
                              type="text"
                              value={newPersonaName}
                              onChange={(e) => setNewPersonaName(e.target.value)}
                              placeholder="e.g., Rachel Adeyemi"
                              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Avatar Design</label>
                            <select
                              value={newPersonaDesign}
                              onChange={(e) => setNewPersonaDesign(e.target.value as AvatarDesignVariant)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white text-xs"
                            >
                              {AVATAR_DESIGN_VARIANTS.map(v => (
                                <option key={v.id} value={v.id}>{v.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Color Palette</label>
                            <select
                              value={newPersonaPaletteId}
                              onChange={(e) => setNewPersonaPaletteId(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white text-xs"
                            >
                              {AVATAR_COLOR_PALETTES.map(pal => (
                                <option key={pal.id} value={pal.id}>{pal.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center gap-2">
                            {(() => {
                              const pal = AVATAR_COLOR_PALETTES.find(p => p.id === newPersonaPaletteId) || AVATAR_COLOR_PALETTES[0];
                              return (
                                <PersonaAvatar
                                  displayName={newPersonaName.trim() || 'New Persona'}
                                  personaId="preview_new_persona"
                                  avatarDesign={newPersonaDesign}
                                  primaryColor={pal.primaryColor}
                                  secondaryColor={pal.secondaryColor}
                                  size="sm"
                                  sizeClassName="w-8 h-8"
                                />
                              );
                            })()}
                            <button
                              type="button"
                              disabled={isSavingPersonas || !newPersonaName.trim()}
                              onClick={async () => {
                                const pal = AVATAR_COLOR_PALETTES.find(p => p.id === newPersonaPaletteId) || AVATAR_COLOR_PALETTES[0];
                                setIsSavingPersonas(true);
                                try {
                                  const res = await fetchAdminApi('/api/admin/comments/personas', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      displayName: newPersonaName.trim(),
                                      avatarDesign: newPersonaDesign,
                                      primaryColor: pal.primaryColor,
                                      secondaryColor: pal.secondaryColor,
                                      enabled: true
                                    })
                                  });
                                  const data = await res.json();
                                  if (res.ok && Array.isArray(data?.personas)) {
                                    setEditorialPersonas(data.personas);
                                    setNewPersonaName('');
                                    setCommentActionNotice(`Added fictional discussion persona "${data.persona?.displayName}".`);
                                  } else {
                                    alert(data?.error || 'Failed to add persona.');
                                  }
                                } finally {
                                  setIsSavingPersonas(false);
                                }
                              }}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                            >
                              + Add Persona
                            </button>
                          </div>
                        </div>

                        {/* Persona Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                          {editorialPersonas.map(persona => {
                            const matchedPalette = AVATAR_COLOR_PALETTES.find(
                              p => p.primaryColor.toLowerCase() === persona.primaryColor.toLowerCase() &&
                                   p.secondaryColor.toLowerCase() === persona.secondaryColor.toLowerCase()
                            );
                            return (
                              <div
                                key={persona.id}
                                className={`p-3 rounded-xl border space-y-2.5 ${
                                  persona.enabled !== false
                                    ? 'bg-slate-900/90 border-slate-800'
                                    : 'bg-slate-950/60 border-slate-800/50 opacity-65'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <PersonaAvatar
                                      displayName={persona.displayName}
                                      personaId={persona.id}
                                      avatarDesign={persona.avatarDesign}
                                      primaryColor={persona.primaryColor}
                                      secondaryColor={persona.secondaryColor}
                                      size="sm"
                                      sizeClassName="w-8 h-8"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-white truncate">{persona.displayName}</p>
                                      <p className="text-[9px] font-mono text-slate-500 truncate">{persona.id}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const activeCount = editorialPersonas.filter(p => p.enabled !== false).length;
                                        if (persona.enabled !== false && activeCount <= 1) {
                                          alert('At least one persona must stay enabled.');
                                          return;
                                        }
                                        setEditorialPersonas(prev =>
                                          prev.map(p => (p.id === persona.id ? { ...p, enabled: p.enabled === false } : p))
                                        );
                                      }}
                                      className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold cursor-pointer border ${
                                        persona.enabled !== false
                                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                          : 'bg-slate-800 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {persona.enabled !== false ? 'ACTIVE' : 'PAUSED'}
                                    </button>
                                    {editorialPersonas.length > 1 && (
                                      <button
                                        type="button"
                                        title="Remove persona"
                                        onClick={async () => {
                                          if (!confirm(`Remove fictional persona "${persona.displayName}"?`)) return;
                                          const res = await fetchAdminApi(`/api/admin/comments/personas/${encodeURIComponent(persona.id)}`, { method: 'DELETE' });
                                          const data = await res.json();
                                          if (res.ok && Array.isArray(data?.personas)) {
                                            setEditorialPersonas(data.personas);
                                            setCommentActionNotice(`Removed persona "${persona.displayName}".`);
                                          }
                                        }}
                                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <select
                                    value={persona.avatarDesign}
                                    onChange={(e) => {
                                      const design = e.target.value as AvatarDesignVariant;
                                      setEditorialPersonas(prev =>
                                        prev.map(p => (p.id === persona.id ? { ...p, avatarDesign: design } : p))
                                      );
                                    }}
                                    className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-200"
                                  >
                                    {AVATAR_DESIGN_VARIANTS.map(v => (
                                      <option key={v.id} value={v.id}>{v.label}</option>
                                    ))}
                                  </select>
                                  <select
                                    value={matchedPalette?.id || ''}
                                    onChange={(e) => {
                                      const pal = AVATAR_COLOR_PALETTES.find(pl => pl.id === e.target.value);
                                      if (!pal) return;
                                      setEditorialPersonas(prev =>
                                        prev.map(p =>
                                          p.id === persona.id
                                            ? { ...p, primaryColor: pal.primaryColor, secondaryColor: pal.secondaryColor }
                                            : p
                                        )
                                      );
                                    }}
                                    className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-200"
                                  >
                                    {!matchedPalette && <option value="">Custom Palette</option>}
                                    {AVATAR_COLOR_PALETTES.map(pal => (
                                      <option key={pal.id} value={pal.id}>{pal.label}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Auto-Moderation Settings Panel */}
                  {showCommentSettings && (
                    <div className="bg-slate-950 border border-indigo-500/30 rounded-2xl p-4 space-y-3 text-xs">
                      <h4 className="font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                        <span>Automatic Spam Detection &amp; Moderation Rules</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={commentSettings.autoApproveClean}
                            onChange={(e) => setCommentSettings(prev => ({ ...prev, autoApproveClean: e.target.checked }))}
                          />
                          <span>Auto-approve clean visitor comments</span>
                        </label>
                        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={commentSettings.autoHideSpam}
                            onChange={(e) => setCommentSettings(prev => ({ ...prev, autoHideSpam: e.target.checked }))}
                          />
                          <span>Auto-hide detected spam</span>
                        </label>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-1">Spam Threshold Score (0-100)</label>
                          <input
                            type="number"
                            min={10}
                            max={100}
                            value={commentSettings.spamScoreThreshold}
                            onChange={(e) => setCommentSettings(prev => ({ ...prev, spamScoreThreshold: Number(e.target.value) || 60 }))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-1">Max URLs Before Flag</label>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={commentSettings.blockLinksThreshold}
                            onChange={(e) => setCommentSettings(prev => ({ ...prev, blockLinksThreshold: Number(e.target.value) || 3 }))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-400 block">Blocked Spam Keywords (comma-separated)</label>
                        <input
                          type="text"
                          value={(commentSettings.blockedKeywords || []).join(', ')}
                          onChange={(e) => setCommentSettings(prev => ({ ...prev, blockedKeywords: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={async () => {
                            await handleSaveDiscussionRules();
                            setShowCommentSettings(false);
                          }}
                          className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                        >
                          Save Rules
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Filter & Search Bar */}
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-2 relative">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search visitor name, email, editorial starter, or article..."
                          value={commentSearchQuery}
                          onChange={(e) => setCommentSearchQuery(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
                        />
                      </div>

                      <div>
                        <select
                          value={commentStatusFilter}
                          onChange={(e) => setCommentStatusFilter(e.target.value as any)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                        >
                          <option value="all">All Discussion Entries ({comments.length})</option>
                          <option value="visitor">👤 Real Visitor Comments ({visitorComments.length})</option>
                          <option value="editorial">✨ Discussion Persona Starters ({editorialStarters.length})</option>
                          <option value="unread">🔔 Unread Visitor Comments ({unreadVisitorCount})</option>
                          <option value="approved">✅ Published Publicly ({totalPublicDiscussionCount})</option>
                          <option value="pending">⏳ Pending Visitor Review ({pendingVisitorCount})</option>
                          <option value="spam">🛡️ Flagged Spam ({spamCount})</option>
                          <option value="hidden">🚫 Hidden / Rejected ({hiddenCount})</option>
                          {sampleCount > 0 && <option value="sample">🧪 Archived Internal Samples ({sampleCount})</option>}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 pt-1 border-t border-slate-850">
                      <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">Filter by Article:</span>
                      <select
                        value={commentPostFilter}
                        onChange={(e) => setCommentPostFilter(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                      >
                        <option value="all">-- All Blog Articles ({posts.length}) --</option>
                        {posts.map(p => {
                          const pComments = comments.filter(c => !c.isSample && !c.isDemo && commentBelongsToPost(p, c));
                          const pVisitor = pComments.filter(c => isRealVisitorComment(c)).length;
                          const pEditorial = pComments.filter(c => isEditorialComment(c)).length;
                          return (
                            <option key={p.id} value={p.id}>
                              {p.title.length > 52 ? `${p.title.substring(0, 52)}...` : p.title} ({pVisitor} visitor • {pEditorial} starters)
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Multi-select Bulk Moderation Bar */}
                  {selectedCommentIds.size > 0 && (
                    <div className="p-3 rounded-xl bg-indigo-950/60 border border-indigo-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-indigo-200">
                        {selectedCommentIds.size} entry(ies) selected
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button type="button" onClick={() => runBulkCommentAction('approve')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">Approve</button>
                        <button type="button" onClick={() => runBulkCommentAction('hide')} className="px-2.5 py-1 rounded-lg bg-slate-700 text-white font-bold cursor-pointer">Hide</button>
                        <button type="button" onClick={() => runBulkCommentAction('reject')} className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">Reject</button>
                        <button type="button" onClick={() => runBulkCommentAction('spam')} className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-bold cursor-pointer">Mark Spam</button>
                        <button type="button" onClick={() => runBulkCommentAction('delete')} className="px-2.5 py-1 rounded-lg bg-red-900 border border-red-600 text-red-100 font-bold cursor-pointer">Delete</button>
                        <button type="button" onClick={() => setSelectedCommentIds(new Set())} className="px-2 py-1 text-slate-300 cursor-pointer">Clear</button>
                      </div>
                    </div>
                  )}

                  {/* Comment List */}
                  <div className="space-y-3 max-h-[650px] overflow-y-auto pr-1">
                    {filteredComments.length > 0 ? (
                      filteredComments.map(c => {
                        const matchedPost = posts.find(p => p.id === c.postId || p.slug === c.postId || p.slug === c.postSlug || p.id === c.postSlug);
                        const isEditorial = isEditorialComment(c);
                        const persona = isEditorial ? resolvePersonaForComment(c, editorialPersonas) : null;
                        const displayAuthorName = isEditorial
                          ? (c.authorName && c.authorName !== 'Tonygists Editorial Team'
                              ? c.authorName
                              : (persona?.displayName || 'Community Reader'))
                          : (c.authorName || 'Reader');
                        const isApprovedComment = isCommentPublished(c);
                        const isSelected = selectedCommentIds.has(c.id);

                        return (
                          <div 
                            key={c.id} 
                            className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-start md:justify-between gap-4 transition-all ${
                              c.isSample || c.isDemo
                                ? 'bg-slate-900/50 border-slate-700'
                                : isEditorial
                                ? 'bg-purple-950/20 border-purple-500/30'
                                : !isApprovedComment 
                                ? 'bg-rose-950/20 border-rose-500/30' 
                                : 'bg-slate-950 border-slate-800'
                            }`}
                          >
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {
                                  setSelectedCommentIds(prev => {
                                    const next = new Set(prev);
                                    if (next.has(c.id)) next.delete(c.id);
                                    else next.add(c.id);
                                    return next;
                                  });
                                }}
                                className="mt-1 rounded text-rose-600 cursor-pointer shrink-0"
                              />
                              {isEditorial && persona ? (
                                <PersonaAvatar
                                  displayName={displayAuthorName}
                                  personaId={c.personaId || persona.id}
                                  avatarDesign={c.avatarDesign || persona.avatarDesign}
                                  primaryColor={c.avatarColors?.[0] || persona.primaryColor}
                                  secondaryColor={c.avatarColors?.[1] || persona.secondaryColor}
                                  size="sm"
                                  sizeClassName="w-8 h-8"
                                  className="mt-0.5 border border-purple-500/40"
                                />
                              ) : c.authorPhotoUrl ? (
                                <img
                                  referrerPolicy="no-referrer"
                                  src={c.authorPhotoUrl}
                                  alt={displayAuthorName}
                                  className="w-8 h-8 rounded-lg object-cover shrink-0 mt-0.5 border border-slate-700"
                                />
                              ) : null}
                              <div className="space-y-2 text-left flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-white">{displayAuthorName}</span>
                                  {c.authorEmail && !isEditorial && (
                                    <span className="text-[10px] font-mono text-slate-500">({c.authorEmail})</span>
                                  )}

                                  {isEditorial ? (
                                    <span className="px-1.5 py-0.5 bg-purple-500/15 border border-purple-500/35 text-purple-300 rounded font-mono text-[9px] font-bold">
                                      DISCUSSION PERSONA
                                    </span>
                                  ) : !c.isSample && !c.isDemo ? (
                                    <span className="px-1.5 py-0.5 bg-sky-500/15 border border-sky-500/30 text-sky-300 rounded font-mono text-[9px] font-bold">
                                      REAL VISITOR
                                    </span>
                                  ) : null}

                                  {c.isVerifiedUser && !isEditorial && (
                                    <span className="px-1.5 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded font-mono text-[9px] font-bold">
                                      VERIFIED ACCOUNT
                                    </span>
                                  )}

                                  {(c.isSample || c.isDemo) && (
                                    <span className="px-1.5 py-0.5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 rounded font-mono text-[9px] font-bold">
                                      INTERNAL SAMPLE (NOT PUBLIC)
                                    </span>
                                  )}

                                  {!isEditorial && (c.isSpam || (c.spamScore || 0) >= 35) && (
                                    <span className="px-1.5 py-0.5 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded font-mono text-[9px] font-bold">
                                      SPAM SCORE: {c.spamScore ?? 0}%
                                    </span>
                                  )}

                                  {isApprovedComment ? (
                                    <span className="px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded font-mono text-[9px] font-bold">
                                      PUBLISHED
                                    </span>
                                  ) : !c.isSample && !c.isDemo ? (
                                    <span className="px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded font-mono text-[9px] font-bold uppercase">
                                      {c.status || 'HIDDEN'}
                                    </span>
                                  ) : null}

                                  <span className="text-[10px] font-mono text-slate-500 ml-auto">
                                    {safeFormatDateTime(c.publishedAt)}
                                  </span>
                                </div>

                                <div className="text-[10px] font-mono text-slate-400 bg-slate-900/80 px-2.5 py-1 rounded-md border border-slate-800/80 flex items-center gap-1.5 truncate">
                                  <span className="text-slate-500 uppercase">Article:</span>
                                  <span className="text-slate-200 font-semibold truncate">
                                    {matchedPost ? matchedPost.title : (c.postSlug || c.postId || 'General Article')}
                                  </span>
                                </div>

                                <p className="text-xs text-slate-300 font-normal leading-relaxed break-words">
                                  {c.content}
                                </p>

                                {Array.isArray(c.spamReasons) && c.spamReasons.length > 0 && !isEditorial && (
                                  <p className="text-[10px] font-mono text-rose-400">
                                    Flags: {c.spamReasons.join(' • ')}
                                  </p>
                                )}

                                {Array.isArray(c.replies) && c.replies.length > 0 && (
                                  <div className="pl-3 border-l-2 border-purple-500/40 space-y-1.5 pt-1">
                                    {c.replies.map((rep) => (
                                      <div key={rep.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px]">
                                        <span className="font-bold text-rose-400">{rep.authorName}: </span>
                                        <span className="text-slate-300">{rep.content}</span>
                                        {rep.createdAt && (
                                          <span className="block text-[9px] font-mono text-slate-500 mt-0.5">{safeFormatDateTime(rep.createdAt)}</span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {replyingCommentId === c.id && (
                                  <div className="p-3 rounded-xl bg-slate-900 border border-indigo-500/40 space-y-2 mt-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-indigo-300">Official Admin / Editorial Reply</span>
                                      <div className="flex items-center gap-1.5">
                                        <select
                                          value={aiReplyTone}
                                          onChange={(e) => setAiReplyTone(e.target.value as any)}
                                          className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-300"
                                        >
                                          <option value="professional">Professional Tone</option>
                                          <option value="helpful">Helpful Support Tone</option>
                                          <option value="friendly">Friendly Community Tone</option>
                                        </select>
                                        <button
                                          type="button"
                                          disabled={isSuggestingReply}
                                          onClick={async () => {
                                            setIsSuggestingReply(true);
                                            try {
                                              const res = await fetchAdminApi('/api/admin/comments/ai-assist', {
                                                method: 'POST',
                                                body: JSON.stringify({
                                                  mode: 'suggest_reply',
                                                  commentContent: c.content,
                                                  postTitle: matchedPost?.title || c.postSlug || 'Article',
                                                  authorName: c.authorName,
                                                  tone: aiReplyTone
                                                })
                                              });
                                              const data = await res.json();
                                              if (res.ok && data?.suggestedReply) setReplyDraftText(data.suggestedReply);
                                            } finally {
                                              setIsSuggestingReply(false);
                                            }
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 font-bold text-[10px] cursor-pointer"
                                        >
                                          {isSuggestingReply ? 'Drafting...' : '✨ Suggest Reply'}
                                        </button>
                                      </div>
                                    </div>
                                    <textarea
                                      rows={2}
                                      value={replyDraftText}
                                      onChange={(e) => setReplyDraftText(e.target.value)}
                                      placeholder="Write or refine your reply..."
                                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setReplyingCommentId(null)}
                                        className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (!replyDraftText.trim()) return;
                                          const res = await fetchAdminApi(`/api/admin/comments/${encodeURIComponent(c.id)}/reply`, {
                                            method: 'POST',
                                            body: JSON.stringify({
                                              content: replyDraftText.trim(),
                                              postId: c.postId,
                                              authorName: 'Tony Odijie (Admin)',
                                              authorEmail: user.email || 'tonygists@gmail.com'
                                            })
                                          });
                                          if (res.ok) {
                                            setReplyingCommentId(null);
                                            setReplyDraftText('');
                                            setCommentActionNotice('Admin reply posted and synchronized.');
                                            await reloadAllAdminData();
                                          } else {
                                            const errData = await res.json().catch(() => ({}));
                                            alert(errData?.error || 'Failed to post admin reply.');
                                          }
                                        }}
                                        className="px-3.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                      >
                                        Post Admin Reply
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex md:flex-col items-center md:items-end gap-1.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-850">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingCommentId(replyingCommentId === c.id ? null : c.id);
                                  setReplyDraftText('');
                                }}
                                className="bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 font-bold px-2.5 py-1 rounded-lg font-mono text-[10px] cursor-pointer flex items-center gap-1"
                              >
                                <Reply className="w-3 h-3" />
                                <span>REPLY</span>
                              </button>

                              {!isApprovedComment && !c.isSample && !c.isDemo ? (
                                <button 
                                  onClick={() => handleApproveComment(c.id)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded-lg font-mono text-[10px] cursor-pointer transition-colors shadow-sm"
                                >
                                  APPROVE
                                </button>
                              ) : !c.isSample && !c.isDemo ? (
                                <button 
                                  onClick={() => handleHideComment(c.id)}
                                  className="bg-slate-900 border border-slate-750 text-slate-400 hover:text-amber-400 hover:border-amber-500/40 px-2.5 py-1 rounded-lg font-mono text-[10px] cursor-pointer transition-colors"
                                >
                                  HIDE
                                </button>
                              ) : null}

                              <button 
                                onClick={() => handleDeleteComment(c.id)}
                                className="bg-slate-900 border border-slate-800 text-slate-500 hover:bg-rose-600 hover:text-white px-2.5 py-1 rounded-lg font-mono text-[10px] cursor-pointer transition-colors"
                              >
                                DELETE
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-12 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                        <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
                        <p className="text-slate-400 text-xs font-semibold">No discussion entries match the selected filters.</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ==========================================
                B-7: CUSTOMER INQUIRIES & TICKETS
                ========================================== */}
            {activeAdminSection === 'inquiries' && (
              <div className="space-y-6 text-left">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <h3 className="text-white text-base font-display font-medium">Received Quotation & Support Tickets</h3>
                  <button
                    onClick={handleOpenInquiryCreate}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Ticket
                  </button>
                </div>
                
                <div className="space-y-4 max-h-[450px] overflow-y-auto">
                  {inquiries.length > 0 ? (
                    inquiries.map(iq => (
                      <div key={iq.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-850 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-[10px] font-mono text-slate-500">TICKET KEY: {iq.id}</p>
                            <h4 className="text-sm font-bold text-white mt-1">Sender: {iq.name} ({iq.email})</h4>
                            {iq.phone && <p className="text-[10px] text-slate-400 font-mono">WhatsApp: {iq.phone}</p>}
                          </div>
                          <div>
                            <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-mono font-bold ${
                              iq.status === 'resolved' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                            }`}>
                              STATUS: {iq.status || 'PENDING'}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 p-3 bg-slate-900 rounded-lg">
                          <p className="text-[10px] text-slate-400 font-mono">MESSAGE BRIEF:</p>
                          <p className="text-xs text-slate-300 font-normal leading-relaxed">{iq.message}</p>
                        </div>

                        <div className="flex justify-between items-center select-none text-[10px]">
                          {iq.serviceRequested && (
                            <p className="text-rose-500 font-mono font-bold">Requested package: {iq.serviceRequested}</p>
                          )}
                          <div className="space-x-2">
                            <button 
                              onClick={() => handleOpenInquiryEdit(iq)}
                              className="bg-slate-800 border border-slate-700 hover:bg-slate-700 text-white px-2 py-1 rounded"
                            >
                              Edit
                            </button>
                            {iq.status !== 'resolved' && (
                              <button 
                                onClick={async () => {
                                  await updateInquiryStatus(iq.id, 'resolved');
                                  setInquiries(prev => prev.map(i => i.id === iq.id ? { ...i, status: 'resolved' } : i));
                                }}
                                className="bg-emerald-600 text-white hover:bg-emerald-700 px-2 py-1 rounded"
                              >
                                Mark Resolved
                              </button>
                            )}
                            <button 
                              onClick={async () => {
                                if (!confirm("Delete inquiry ticket?")) return;
                                await deleteInquiry(iq.id);
                                setInquiries(prev => prev.filter(i => i.id !== iq.id));
                              }}
                              className="bg-slate-900 border border-slate-800 hover:bg-rose-600 hover:text-white text-slate-400 px-2 py-1 rounded"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 italic py-8">Inbound inquiry registers are currently blank.</p>
                  )}
                </div>

              </div>
            )}

            {/* ==========================================
                B-8A: NEWSLETTER SCHEDULING STUDIO
                ========================================== */}
            {activeAdminSection === 'newsletter_scheduling' && (
              <NewsletterSchedulingSection
                subscribers={subscribers}
                onRefreshSubscribers={handleRefreshSubscribers}
                isRefreshingSubscribers={isRefreshingSubs}
                isLoadingSubscribers={isLoadingSubscribers}
                subscribersError={subscribersError}
                onResubscribeSubscriber={handleResubscribeSubscriber}
                isResubscribingEmail={resubscribingEmail}
                resubscribedSuccessEmail={resubscribedSuccessEmail}
                onUnsubscribeSubscriber={handleUnsubscribeSubscriber}
                isUnsubscribingEmail={unsubscribingEmail}
                onDeleteSubscriber={handleDeleteSubscriber}
                adminEmail={user?.email || undefined}
              />
            )}

            {/* ==========================================
                B-8: NEWSLETTER SUBSCRIBERS & BROADCAST
                ========================================== */}
            {(activeAdminSection === 'subscribers' || activeAdminSection === 'newsletter_batch') && (
              <div className="space-y-8 text-left">
                {/* Header Navigation Tabs between Subscriber List, Scheduler & Batch Sending */}
                <div className="flex flex-wrap items-center gap-2 bg-slate-950 p-2 border border-slate-800 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setActiveAdminSection('subscribers')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
                      activeAdminSection === 'subscribers'
                        ? 'bg-rose-600 text-white shadow-md shadow-rose-950/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Subscriber List ({subscribers.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAdminSection('newsletter_scheduling')}
                    className="px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer text-sky-300 hover:text-white hover:bg-slate-900 bg-sky-500/10 border border-sky-500/20"
                  >
                    <CalendarClock className="w-4 h-4 text-sky-400" />
                    <span>Campaigns &amp; Scheduler</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveAdminSection('newsletter_batch')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
                      activeAdminSection === 'newsletter_batch'
                        ? 'bg-rose-600 text-white shadow-md shadow-rose-950/40 border border-rose-500/40'
                        : 'text-amber-400 hover:text-white hover:bg-slate-900 bg-amber-500/10 border border-amber-500/20'
                    }`}
                  >
                    <Layers className="w-4 h-4 text-amber-400" />
                    <span>Newsletter Batch Send (Choose Batch Size)</span>
                  </button>
                </div>

                {/* Render Batch Section at Top when Batch Send tab is active */}
                {activeAdminSection === 'newsletter_batch' && (
                  <NewsletterBatchSection
                    category={newsletterCategory}
                    subject={newsletterSubject}
                    heading={newsletterHeading}
                    body={newsletterBody}
                    bannerUrl={newsletterBannerUrl}
                    buttonLabel={newsletterButtonLabel}
                    buttonUrl={newsletterButtonUrl}
                    emailImages={serializeEmailImagesForPayload(emailImages)}
                    imageDeliveryMethod={imageDeliveryMethod}
                    imagePosition={imagePosition}
                    onSendComplete={() => {
                      fetchNewsletterLogs();
                    }}
                  />
                )}

                {/* Subscriber List Section */}
                {activeAdminSection === 'subscribers' && (
                  <NewsletterSubscribersSection
                    subscribers={subscribers}
                    onRefresh={handleRefreshSubscribers}
                    isRefreshing={isRefreshingSubs}
                    isLoading={isLoadingSubscribers}
                    error={subscribersError}
                    onResubscribe={handleResubscribeSubscriber}
                    isResubscribingEmail={resubscribingEmail}
                    resubscribedSuccessEmail={resubscribedSuccessEmail}
                    onUnsubscribe={handleUnsubscribeSubscriber}
                    isUnsubscribingEmail={unsubscribingEmail}
                    onDeleteSubscriber={handleDeleteSubscriber}
                  />
                )}

                {/* LIVE REAL-TIME BROADCAST PROGRESS PANEL */}
                <div id="broadcast-progress-panel-anchor">
                  {activeBroadcast && (
                    <BroadcastProgressPanel
                      key={activeBroadcast.id}
                      broadcast={activeBroadcast}
                      broadcastHistory={broadcastHistory}
                      onSelectBroadcast={handleSelectBroadcast}
                      onRefresh={() => fetchActiveBroadcast()}
                      onPause={handlePauseBroadcast}
                      onResume={handleResumeBroadcast}
                      onCancel={handleCancelBroadcast}
                      onRetryFailed={handleRetryFailedBroadcast}
                      onExportCsv={handleExportBroadcastCsv}
                      onRecipientsQueryChange={handleBroadcastRecipientsQueryChange}
                      isActionLoading={isBroadcastActionLoading}
                    />
                  )}
                </div>

                {/* Broadcast Composer */}
                <div className="p-6 bg-slate-950 border border-rose-500/20 rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-850 pb-3 gap-2">
                    <h4 className="text-white text-sm font-bold flex items-center space-x-2 font-display">
                      <Megaphone className="w-4 h-4 text-rose-500" />
                      <span>Compose &amp; Dispatch Newsletter Broadcast</span>
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveNewsletterDraft}
                        disabled={isSavingDraft}
                        className="px-3 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-700/80 text-amber-400 hover:text-amber-300 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center space-x-1"
                        title="Save current newsletter as a reusable draft"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingDraft ? 'Saving...' : 'Save Draft'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          loadDraftsList();
                          setShowDraftsModal(true);
                        }}
                        className="px-3 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-700/80 text-sky-400 hover:text-sky-300 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center space-x-1"
                        title="View and load saved drafts"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Drafts ({newsletterDrafts.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearNewsletterForm}
                        className="px-3 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-700/80 text-slate-400 hover:text-rose-400 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center space-x-1"
                        title="Reset composer fields"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>
                      {/* Live Recipient Counter / Mode Badge */}
                      <span className="px-3 py-1 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-full font-mono text-[11px] font-bold self-start sm:self-auto">
                        {sendToMode === 'entireAudience' ? (
                          <>Target Audience: {formatSubscriberCount(getNewsletterSubscriberCount(subscribers, newsletterCategory))}</>
                        ) : sendToMode === 'batch' ? (
                          <>Sequential Batch Mode ({newsletterCategory})</>
                        ) : sendToMode === 'education' ? (
                          <>Education Eligible: {educationAnalysis.eligibleCount} recipient{educationAnalysis.eligibleCount === 1 ? '' : 's'}</>
                        ) : (
                          <>Specific Eligible: {specificEmailAnalysis.validEmails.length} address{specificEmailAnalysis.validEmails.length === 1 ? '' : 'es'}</>
                        )}
                      </span>
                    </div>
                  </div>

                  {newsletterErrorMsg && (
                    <div className="space-y-3">
                      <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-400 rounded-xl text-xs font-mono font-bold flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                          <span>{newsletterErrorMsg}</span>
                        </div>
                        <button type="button" onClick={() => setNewsletterErrorMsg('')} className="p-1 text-slate-400 hover:text-white">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {newsletterSuccessMsg && (
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-mono font-bold flex items-center space-x-2">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{newsletterSuccessMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleSendNewsletter} className="space-y-4 text-xs">
                    {/* RECIPIENT MODE & CATEGORY SELECTOR */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="col-span-full">
                        <label className="block text-slate-400 font-mono text-[10px] uppercase mb-2 font-bold">
                          RECIPIENT DELIVERY OPTIONS *
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => { setSendToMode('entireAudience'); setNewsletterErrorMsg(''); }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              sendToMode === 'entireAudience'
                                ? 'bg-rose-600/20 border-rose-500 text-white shadow-sm'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center gap-1.5 mb-0.5">
                              <Users className="w-3.5 h-3.5 text-rose-400" />
                              <span>1. All Subscribers</span>
                            </div>
                            <p className="text-[10px] text-slate-400">All eligible subscribers</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => { setSendToMode('batch'); setNewsletterErrorMsg(''); }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              sendToMode === 'batch'
                                ? 'bg-sky-600/20 border-sky-500 text-white shadow-sm'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center gap-1.5 mb-0.5">
                              <Layers className="w-3.5 h-3.5 text-sky-400" />
                              <span>2. Batch</span>
                            </div>
                            <p className="text-[10px] text-slate-400">Sequential &amp; timed batches</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => { setSendToMode('specificEmail'); setNewsletterErrorMsg(''); }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              sendToMode === 'specificEmail'
                                ? 'bg-amber-600/20 border-amber-500 text-white shadow-sm'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center gap-1.5 mb-0.5">
                              <Send className="w-3.5 h-3.5 text-amber-400" />
                              <span>3. Custom</span>
                            </div>
                            <p className="text-[10px] text-slate-400">Specific / manual addresses</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => { setSendToMode('education'); setNewsletterErrorMsg(''); }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              sendToMode === 'education'
                                ? 'bg-indigo-600/25 border-indigo-400 text-white shadow-sm'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center gap-1.5 mb-0.5">
                              <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                              <span>4. Education</span>
                            </div>
                            <p className="text-[10px] text-slate-400">Schools, universities &amp; .edu / .ac</p>
                          </button>
                        </div>
                      </div>

                      {(sendToMode === 'entireAudience' || sendToMode === 'batch') && (
                        <div>
                          <label className="block text-slate-400 font-mono text-[10px] uppercase mb-1 font-bold">
                            TARGET AUDIENCE CATEGORY
                          </label>
                          <select
                            value={newsletterCategory}
                            onChange={(e: any) => setNewsletterCategory(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500 font-medium"
                          >
                            <option value="allUpdates">All Updates (Entire Audience)</option>
                            <option value="blogPosts">Blog Posts &amp; Articles</option>
                            <option value="newPages">New Pages &amp; Features</option>
                            <option value="newContent">New Content Releases</option>
                            <option value="portfolio">Portfolio Case Studies</option>
                            <option value="announcements">Company Announcements</option>
                            <option value="specialUpdates">Special Deals &amp; VTU Updates</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* BATCH SENDING INTEGRATION PANEL WHEN BATCH MODE IS SELECTED */}
                    {sendToMode === 'batch' && (
                      <div id="batch-panel-anchor" className="p-1 rounded-2xl border border-rose-500/30 bg-slate-950/90 shadow-xl">
                        <NewsletterBatchSection
                          category={newsletterCategory}
                          subject={newsletterSubject}
                          heading={newsletterHeading}
                          body={newsletterBody}
                          bannerUrl={newsletterBannerUrl}
                          buttonLabel={newsletterButtonLabel}
                          buttonUrl={newsletterButtonUrl}
                          emailImages={serializeEmailImagesForPayload(emailImages)}
                          imageDeliveryMethod={imageDeliveryMethod}
                          imagePosition={imagePosition}
                          onSendComplete={() => {
                            fetchNewsletterLogs();
                          }}
                        />
                      </div>
                    )}

                    {/* SPECIFIC EMAIL RECIPIENTS MULTI-INPUT & LIVE CLASSIFIER */}
                    {sendToMode === 'specificEmail' && (
                      <div className="p-4 bg-slate-900/90 border border-rose-500/30 rounded-xl space-y-3">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <label className="block text-rose-400 font-mono text-[10px] uppercase font-bold">
                              RECIPIENT EMAIL ADDRESSES (Single, Comma-Separated, or Multi-Line)
                            </label>
                            <span className="text-[10px] font-mono text-slate-400">
                              Automatically deduplicates &amp; removes invalid/suppressed addresses
                            </span>
                          </div>
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                            <textarea
                              rows={3}
                              placeholder="Enter one or multiple emails separated by comma, space, semicolon, or new line&#10;e.g. reader1@example.com, reader2@example.com"
                              value={specificRecipientEmail}
                              onChange={(e) => {
                                setSpecificRecipientEmail(e.target.value);
                                setEmailSearchQuery(e.target.value);
                                setNewsletterErrorMsg('');
                              }}
                              onFocus={() => setShowEmailSearchResults(true)}
                              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono text-xs resize-y"
                            />
                            <button
                              type="button"
                              onClick={() => setShowEmailSearchResults(!showEmailSearchResults)}
                              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-rose-400 border border-slate-700 font-bold rounded-xl text-xs transition-all flex items-center justify-center space-x-1.5 shrink-0 cursor-pointer"
                            >
                              <Search className="w-3.5 h-3.5" />
                              <span>Append Subscriber</span>
                            </button>
                          </div>

                          {/* EMAIL SEARCH DROPDOWN RESULTS */}
                          {showEmailSearchResults && (
                            <div className="mt-2 bg-slate-950 border border-slate-800 rounded-xl p-2 shadow-2xl max-h-52 overflow-y-auto space-y-1">
                              <div className="px-2 py-1 text-[10px] font-mono text-slate-500 uppercase font-bold border-b border-slate-850 flex justify-between items-center">
                                <span>Subscriber Database Search (Click to Append)</span>
                                <button
                                  type="button"
                                  onClick={() => setShowEmailSearchResults(false)}
                                  className="text-slate-400 hover:text-white"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              {emailSearchResults.length > 0 ? (
                                emailSearchResults.map((sub) => {
                                  const nextEmail = String(sub.email || '').trim().toLowerCase();
                                  const isSuppressed = combinedSuppressedSet.has(nextEmail);
                                  return (
                                    <button
                                      type="button"
                                      key={sub.id || sub.email}
                                      onClick={() => {
                                        if (isSuppressed) {
                                          setNewsletterErrorMsg(BLOCKED_UNSUBSCRIBED_WARNING);
                                          setShowEmailSearchResults(false);
                                          return;
                                        }
                                        const existing = specificEmailAnalysis.validEmails;
                                        if (!existing.includes(nextEmail)) {
                                          const prefix = specificRecipientEmail.trim();
                                          setSpecificRecipientEmail(prefix ? `${prefix}\n${nextEmail}` : nextEmail);
                                        }
                                        setShowEmailSearchResults(false);
                                        setNewsletterErrorMsg('');
                                      }}
                                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors group cursor-pointer ${
                                        isSuppressed
                                          ? 'bg-rose-950/20 text-rose-300/80 hover:bg-rose-950/40'
                                          : 'hover:bg-slate-900 text-slate-200 hover:text-rose-400'
                                      }`}
                                    >
                                      <span className="truncate font-semibold">
                                        {isSuppressed ? '✕' : '✓'} {sub.email}
                                      </span>
                                      {isSuppressed ? (
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 uppercase font-sans font-bold">
                                          Unsubscribed — Blocked
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-slate-500 group-hover:text-rose-400 uppercase font-sans">+ Add</span>
                                      )}
                                    </button>
                                  );
                                })
                              ) : (
                                <div className="p-3 text-center text-slate-400 text-xs font-mono">
                                  <p>No matching email found in subscriber database.</p>
                                  <p className="text-[10px] text-slate-500 mt-0.5">Manual addresses entered above are still validated against unsubscribe records before send.</p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* LIVE ADDRESS CLASSIFICATION & DIAGNOSTICS */}
                        {specificEmailAnalysis.totalRawTokens > 0 && (
                          <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2 font-mono text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase">
                                <span className="px-2 py-0.5 bg-slate-900 text-slate-300 border border-slate-700 rounded">
                                  Entered: {specificEmailAnalysis.totalRawTokens}
                                </span>
                                <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded">
                                  Eligible Subscribers: {specificEmailAnalysis.validEmails.length}
                                </span>
                                {specificEmailAnalysis.duplicateEmails.length > 0 && (
                                  <span className="px-2 py-0.5 bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                                    Duplicates Removed: {specificEmailAnalysis.duplicateEmails.length}
                                  </span>
                                )}
                                {specificEmailAnalysis.invalidTokens.length > 0 && (
                                  <span className="px-2 py-0.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                    Invalid Excluded: {specificEmailAnalysis.invalidTokens.length}
                                  </span>
                                )}
                                {specificEmailAnalysis.suppressedEmails.length > 0 && (
                                  <span className="px-2 py-0.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                                    Unsubscribed / Excluded: {specificEmailAnalysis.suppressedEmails.length}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSpecificRecipientEmail('');
                                  setEmailSearchQuery('');
                                  setShowEmailSearchResults(false);
                                }}
                                className="text-slate-400 hover:text-rose-400 text-[11px] font-bold underline cursor-pointer"
                              >
                                Clear List
                              </button>
                            </div>
                            {specificEmailAnalysis.invalidTokens.length > 0 && (
                              <p className="text-[10px] text-rose-400">
                                Excluded malformed entries: {specificEmailAnalysis.invalidTokens.join(', ')}
                              </p>
                            )}
                            {specificEmailAnalysis.suppressedEmails.length > 0 && (
                              <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-[11px] text-rose-300 space-y-1">
                                <p className="font-bold flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                  <span>{BLOCKED_UNSUBSCRIBED_WARNING}</span>
                                </p>
                                <p className="text-[10px] text-amber-300">
                                  Unsubscribed / Excluded addresses: {specificEmailAnalysis.suppressedEmails.join(', ')}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* EDUCATION SUBSCRIBERS TARGETING PREVIEW & INDIVIDUAL REMOVAL */}
                    {sendToMode === 'education' && (
                      <div className="p-4 bg-slate-900/90 border border-indigo-500/35 rounded-xl space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-indigo-300 font-mono text-[11px] uppercase font-bold">
                              <GraduationCap className="w-4 h-4 text-indigo-400" />
                              <span>Education Audience Targeting (Live Subscribers)</span>
                            </div>
                            <p className="text-[10px] text-slate-400">
                              Automatically filters subscribed addresses matching school, college, university, academy, institute, education, .edu, or .ac domains.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {excludedEducationEmails.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExcludedEducationEmails([])}
                                className="px-2.5 py-1.5 bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-500/30 rounded-lg text-[10px] font-mono font-bold cursor-pointer"
                              >
                                Restore Removed ({excludedEducationEmails.length})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={loadEducationSubscribers}
                              disabled={isLoadingEducationSubs}
                              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3 h-3 ${isLoadingEducationSubs ? 'animate-spin' : ''}`} />
                              <span>{isLoadingEducationSubs ? 'Refreshing...' : 'Refresh List'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono font-bold uppercase">
                          <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded">
                            Eligible: {educationAnalysis.eligibleCount}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-950 text-slate-300 border border-slate-700 rounded">
                            Matched Active + Excluded: {educationAnalysis.totalMatchedCandidates}
                          </span>
                          {educationAnalysis.unsubscribedExcludedCount > 0 && (
                            <span className="px-2 py-0.5 bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                              Unsubscribed / Suppressed Excluded: {educationAnalysis.unsubscribedExcludedCount}
                            </span>
                          )}
                          {educationAnalysis.removedCount > 0 && (
                            <span className="px-2 py-0.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded">
                              Manually Removed: {educationAnalysis.removedCount}
                            </span>
                          )}
                        </div>

                        {educationSubsError && (
                          <div className="p-2.5 bg-amber-950/40 border border-amber-500/30 rounded-lg text-[11px] text-amber-200">
                            Using local subscriber database view ({educationSubsError}).
                          </div>
                        )}

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={educationPreviewSearch}
                            onChange={(e) => setEducationPreviewSearch(e.target.value)}
                            placeholder="Search matched Education subscribers by email, name, or keyword..."
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="max-h-56 overflow-y-auto bg-slate-950 border border-slate-800 rounded-xl divide-y divide-slate-900">
                          {isLoadingEducationSubs && educationAnalysis.eligibleCount === 0 ? (
                            <div className="p-4 text-center text-slate-400 text-xs font-mono">
                              Scanning live subscriber database for educational recipients...
                            </div>
                          ) : educationAnalysis.visibleRecipients.length === 0 ? (
                            <div className="p-4 text-center text-slate-400 text-xs font-mono">
                              {educationAnalysis.eligibleCount === 0
                                ? 'No eligible Education subscribers match right now.'
                                : 'No Education subscribers match your search filter.'}
                            </div>
                          ) : (
                            educationAnalysis.visibleRecipients.map((recipient) => (
                              <div
                                key={recipient.email}
                                className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="text-xs font-mono font-semibold text-white truncate">
                                    {recipient.email}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                                    {recipient.name && <span className="text-slate-300 font-sans">{recipient.name}</span>}
                                    {recipient.matchedIndicators.map((ind) => (
                                      <span
                                        key={ind}
                                        className="px-1.5 py-0.2 bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 rounded font-mono"
                                      >
                                        {ind}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExcludedEducationEmails((prev) =>
                                      prev.includes(recipient.email) ? prev : [...prev, recipient.email]
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-500/40 text-[10px] font-mono font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                  title={`Remove ${recipient.email} from this send`}
                                >
                                  <X className="w-3 h-3" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-400 font-mono text-[10px] uppercase mb-1 font-bold">Email Subject Line *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. TonyGists Weekly Tech Briefing & App Releases"
                          value={newsletterSubject}
                          onChange={(e) => setNewsletterSubject(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-400 font-mono text-[10px] uppercase mb-1 font-bold">Heading Title (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. What's New on TonyGists This Week"
                          value={newsletterHeading}
                          onChange={(e) => setNewsletterHeading(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">Banner Image URL (Optional)</label>
                        <button
                          type="button"
                          onClick={() => bannerFileInputRef.current?.click()}
                          disabled={isUploadingBanner}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-rose-400 border border-slate-700 rounded-lg text-xs font-bold transition-all flex items-center space-x-1 cursor-pointer shrink-0"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-rose-400" />
                          <span>{isUploadingBanner ? 'Uploading...' : '📷 Choose Image'}</span>
                        </button>
                        <input
                          type="file"
                          ref={bannerFileInputRef}
                          onChange={handleBannerFileChange}
                          accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                          className="hidden"
                        />
                      </div>

                      <input
                        type="url"
                        placeholder="https://example.com/banner.jpg or click Choose Image"
                        value={newsletterBannerUrl}
                        onChange={(e) => setNewsletterBannerUrl(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                      />

                      {newsletterBannerUrl && (
                        <div className="mt-2 p-2 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">Banner Image Preview</span>
                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => bannerFileInputRef.current?.click()}
                                className="text-[11px] font-bold text-rose-400 hover:text-rose-300 underline cursor-pointer"
                              >
                                Replace Image
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNewsletterBannerUrl('');
                                  if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
                                }}
                                className="text-[11px] font-bold text-slate-400 hover:text-rose-400 underline cursor-pointer"
                              >
                                Remove Image
                              </button>
                            </div>
                          </div>
                          <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                            <img
                              src={newsletterBannerUrl}
                              alt="Banner Preview"
                              className="w-full max-h-48 object-contain bg-slate-950/80"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <RichTextNewsletterEditor
                        label="Message Content *"
                        value={newsletterBody}
                        onChange={setNewsletterBody}
                        defaultCanvasTheme="light"
                        placeholder="Write or paste your formatted broadcast newsletter, business proposal, or announcement here..."
                        minHeightPx={280}
                        isUploadingImage={isUploadingEmailImage}
                        onUploadInlineImage={async (file) => {
                          const validation = validateNewsletterImageFile(file);
                          if (!validation.valid) {
                            setNewsletterErrorMsg(validation.error || 'Unsupported image format.');
                            return null;
                          }
                          try {
                            setIsUploadingEmailImage(true);
                            setNewsletterErrorMsg('');
                            const uploaded = await uploadNewsletterImageAsset(file);
                            return { url: uploaded.url, filename: file.name };
                          } catch (err: any) {
                            setNewsletterErrorMsg('Error uploading inline image: ' + (err?.message || 'Upload failed.'));
                            return null;
                          } finally {
                            setIsUploadingEmailImage(false);
                          }
                        }}
                      />
                    </div>

                    {/* EMAIL IMAGE DELIVERY MANAGEMENT SYSTEM */}
                    <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div>
                          <h5 className="text-white text-xs font-bold font-display flex items-center space-x-2">
                            <ImageIcon className="w-4 h-4 text-rose-500" />
                            <span>Email Image Delivery Management System</span>
                          </h5>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Attach or embed custom high-res images to recipient emails with precision placement control.
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 bg-rose-500/10 text-rose-300 border border-rose-500/30 rounded-full font-mono text-[10px] font-bold self-start sm:self-auto">
                          {emailImages.length} Image{emailImages.length === 1 ? '' : 's'} Selected
                        </span>
                      </div>

                      {/* Delivery Mode Selection Options */}
                      <div>
                        <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-2">
                          Delivery Option Mode *
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setImageDeliveryMethod('embed')}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              imageDeliveryMethod === 'embed'
                                ? 'bg-rose-500/10 border-rose-500 text-white shadow-lg shadow-rose-950/30'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center space-x-1.5 mb-1">
                              <span>📧</span>
                              <span>Embed Image in Email</span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-normal">
                              Display directly inside email body without forced manual download.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setImageDeliveryMethod('attach')}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              imageDeliveryMethod === 'attach'
                                ? 'bg-rose-500/10 border-rose-500 text-white shadow-lg shadow-rose-950/30'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center space-x-1.5 mb-1">
                              <span>📎</span>
                              <span>Send Image as Attachment</span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-normal">
                              Send downloadable full quality image attachment to recipient inbox.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setImageDeliveryMethod('both')}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              imageDeliveryMethod === 'both'
                                ? 'bg-rose-500/10 border-rose-500 text-white shadow-lg shadow-rose-950/30'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold text-xs flex items-center space-x-1.5 mb-1">
                              <span>📧📎</span>
                              <span>Embed + Attach Image</span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-normal">
                              Display inline inside body AND include downloadable file attachment.
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Image Position Selection (When Embedding) */}
                      {(imageDeliveryMethod === 'embed' || imageDeliveryMethod === 'both') && (
                        <div>
                          <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold mb-2">
                            Inline Embedded Image Position *
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => setImagePosition('top')}
                              className={`py-2 px-3 rounded-xl border text-center transition-all cursor-pointer font-medium text-xs ${
                                imagePosition === 'top'
                                  ? 'bg-rose-500/20 border-rose-500 text-rose-300 font-bold'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              ⬆️ Top of Email Body
                            </button>
                            <button
                              type="button"
                              onClick={() => setImagePosition('middle')}
                              className={`py-2 px-3 rounded-xl border text-center transition-all cursor-pointer font-medium text-xs ${
                                imagePosition === 'middle'
                                  ? 'bg-rose-500/20 border-rose-500 text-rose-300 font-bold'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              ↕️ Middle of Email Body
                            </button>
                            <button
                              type="button"
                              onClick={() => setImagePosition('bottom')}
                              className={`py-2 px-3 rounded-xl border text-center transition-all cursor-pointer font-medium text-xs ${
                                imagePosition === 'bottom'
                                  ? 'bg-rose-500/20 border-rose-500 text-rose-300 font-bold'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              ⬇️ Bottom of Email Body
                            </button>
                          </div>
                        </div>
                      )}

                      {/* File Upload Controls & Selected Images List */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
                            Recipient Email Images (JPG, PNG, WEBP)
                          </label>
                          <button
                            type="button"
                            onClick={() => emailImageInputRef.current?.click()}
                            disabled={isUploadingEmailImage}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition-all flex items-center space-x-1.5 cursor-pointer shadow-md"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>{isUploadingEmailImage ? 'Uploading Image...' : '+ Add Image to Email'}</span>
                          </button>
                          <input
                            type="file"
                            ref={emailImageInputRef}
                            onChange={handleEmailImageFileChange}
                            accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                            multiple
                            className="hidden"
                          />
                          <input
                            type="file"
                            ref={replaceEmailImageInputRef}
                            onChange={handleReplaceEmailImageFileChange}
                            accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                            className="hidden"
                          />
                        </div>

                        {emailImages.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {emailImages.map((img) => {
                              const isBroken = Boolean(brokenImageIds[img.id]);
                              const rawPreviewSrc =
                                img.status === 'uploading'
                                  ? img.localPreviewUrl || img.url
                                  : img.url || img.localPreviewUrl || '';
                              const nonce = imageRefreshNonce[img.id];
                              const displaySrc =
                                nonce && rawPreviewSrc && !rawPreviewSrc.startsWith('blob:') && !rawPreviewSrc.startsWith('data:')
                                  ? `${rawPreviewSrc}${rawPreviewSrc.includes('?') ? '&' : '?'}_v=${nonce}`
                                  : rawPreviewSrc;

                              const statusLabel =
                                img.status === 'uploading'
                                  ? 'Uploading'
                                  : img.status === 'failed'
                                  ? 'Failed'
                                  : img.status === 'embedded'
                                  ? imageDeliveryMethod === 'attach'
                                    ? 'Attached'
                                    : 'Embedded'
                                  : 'Uploaded';

                              const statusColorClass =
                                img.status === 'uploading'
                                  ? 'text-amber-400'
                                  : img.status === 'failed'
                                  ? 'text-rose-400'
                                  : img.status === 'embedded'
                                  ? 'text-emerald-400'
                                  : 'text-sky-400';

                              return (
                                <div
                                  key={img.id}
                                  className={`p-2.5 bg-slate-950 border rounded-xl flex items-center space-x-3 ${
                                    img.status === 'failed' ? 'border-rose-500/40' : 'border-slate-800'
                                  }`}
                                >
                                  <div className="w-16 h-16 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden shrink-0 flex items-center justify-center relative p-0.5">
                                    {isBroken || !displaySrc ? (
                                      <div className="flex flex-col items-center justify-center text-amber-400 p-1" title={img.error || 'Preview unavailable'}>
                                        <AlertTriangle className="w-5 h-5" />
                                      </div>
                                    ) : (
                                      <img
                                        src={displaySrc}
                                        alt={img.filename}
                                        className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                                        onLoad={() => {
                                          setBrokenImageIds((prev) => {
                                            if (!prev[img.id]) return prev;
                                            const next = { ...prev };
                                            delete next[img.id];
                                            return next;
                                          });
                                        }}
                                        onError={() => {
                                          if (img.status === 'uploading') return;
                                          setBrokenImageIds((prev) => ({ ...prev, [img.id]: true }));
                                          setEmailImages((prev) =>
                                            prev.map((item) =>
                                              item.id === img.id
                                                ? {
                                                    ...item,
                                                    status: 'failed',
                                                    error: item.error || 'Image preview failed to load. Click Retry to reload or replace.',
                                                  }
                                                : item
                                            )
                                          );
                                        }}
                                      />
                                    )}
                                    {img.status === 'uploading' && (
                                      <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                                        <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-white truncate font-mono">{img.filename}</p>
                                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-[10px] text-slate-400 font-mono">
                                      <span>{img.size || 'Image'}</span>
                                      <span>•</span>
                                      <span className={`${statusColorClass} uppercase font-bold`}>
                                        {statusLabel}
                                      </span>
                                      {img.status !== 'uploading' && img.status !== 'failed' && (
                                        <>
                                          <span>•</span>
                                          <span className="text-slate-500">
                                            {imageDeliveryMethod === 'attach'
                                              ? 'Attachment'
                                              : imageDeliveryMethod === 'both'
                                              ? 'Embed + Attach'
                                              : 'Inline'}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    {img.status === 'failed' && img.error && (
                                      <p className="text-[10px] text-rose-400 mt-1 line-clamp-2 leading-tight">{img.error}</p>
                                    )}
                                  </div>

                                  <div className="flex items-center space-x-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleRetryEmailImage(img.id)}
                                      disabled={img.status === 'uploading'}
                                      className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                                      title={img.status === 'failed' || isBroken ? 'Retry upload / reload preview' : 'Refresh preview'}
                                    >
                                      <RefreshCw className={`w-3.5 h-3.5 ${img.status === 'uploading' ? 'animate-spin' : ''}`} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        replacingImageIdRef.current = img.id;
                                        replaceEmailImageInputRef.current?.click();
                                      }}
                                      disabled={img.status === 'uploading'}
                                      className="p-1.5 text-slate-400 hover:text-sky-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                                      title="Replace with another image"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveEmailImage(img.id)}
                                      className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                                      title="Remove image"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div
                            onClick={() => emailImageInputRef.current?.click()}
                            className="p-5 border-2 border-dashed border-slate-800 hover:border-rose-500/50 bg-slate-950/60 rounded-xl text-center cursor-pointer transition-colors"
                          >
                            <ImageIcon className="w-6 h-6 text-slate-500 mx-auto mb-1.5" />
                            <p className="text-xs text-slate-300 font-semibold">Click to upload image file(s) for recipient email delivery</p>
                            <p className="text-[10px] text-slate-500 mt-1 font-mono">Supports JPG, JPEG, PNG, WEBP (Max 10MB per image)</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-400 font-mono text-[10px] uppercase mb-1 font-bold">CTA Button Label (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Read Full Article"
                          value={newsletterButtonLabel}
                          onChange={(e) => setNewsletterButtonLabel(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-400 font-mono text-[10px] uppercase mb-1 font-bold">CTA Link URL (Optional)</label>
                        <input
                          type="url"
                          placeholder="https://www.tonygists.name.ng/blog"
                          value={newsletterButtonUrl}
                          onChange={(e) => setNewsletterButtonUrl(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-medium"
                        />
                      </div>
                    </div>

                    {/* Test Email Dispatch Box */}
                    <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-rose-400 font-mono text-[10px] uppercase font-bold">
                          Send Test Email First (Test Email Recipient)
                        </label>
                        <span className="text-[10px] font-mono text-slate-500">
                          Independent from broadcast recipient
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="email"
                          placeholder="tonygists@gmail.com"
                          value={testEmailInput}
                          onChange={(e) => setTestEmailInput(e.target.value)}
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-rose-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleSendTestEmail}
                          disabled={isSendingTestEmail}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold rounded-lg text-xs transition-all cursor-pointer flex items-center space-x-1.5 shrink-0"
                        >
                          <Send className="w-3.5 h-3.5 text-rose-400" />
                          <span>{isSendingTestEmail ? 'Sending Test...' : 'Send Test Email'}</span>
                        </button>
                      </div>
                    </div>

                    {/* RECIPIENT SUMMARY BADGE BEFORE SEND BUTTON */}
                    <div className="p-3 bg-slate-900/90 border border-slate-800 rounded-xl flex items-center justify-between text-xs font-mono">
                      <div className="flex items-center space-x-2">
                        <span className="text-slate-400 uppercase text-[10px] font-bold">Sending to:</span>
                        {sendToMode === 'entireAudience' ? (
                          <span className="text-rose-400 font-bold">
                            Entire Audience — {formatSubscriberCount(getNewsletterSubscriberCount(subscribers, newsletterCategory))}
                          </span>
                        ) : sendToMode === 'batch' ? (
                          <span className="text-amber-400 font-bold">
                            Sequential Batch Sending — {newsletterCategory}
                          </span>
                        ) : sendToMode === 'education' ? (
                          <span className="text-indigo-300 font-bold">
                            Education Subscribers — {educationAnalysis.eligibleCount} eligible recipient{educationAnalysis.eligibleCount === 1 ? '' : 's'}
                          </span>
                        ) : (
                          <span className="text-rose-400 font-bold underline">
                            Specific Recipients — {specificEmailAnalysis.validEmails.length} eligible email{specificEmailAnalysis.validEmails.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        onClick={handleSaveNewsletterDraft}
                        disabled={isSavingDraft}
                        className="px-4 py-2.5 bg-slate-900 hover:bg-slate-850 text-amber-400 hover:text-amber-300 font-bold rounded-xl border border-slate-800 transition-all cursor-pointer flex items-center justify-center space-x-2"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingDraft ? 'Saving Draft...' : 'Save as Draft'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPreview()}
                        disabled={isLoadingPreviewHtml}
                        className="px-4 py-2.5 bg-slate-900 hover:bg-slate-850 text-slate-300 font-bold rounded-xl border border-slate-800 transition-all cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50"
                      >
                        {isLoadingPreviewHtml ? (
                          <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
                        ) : (
                          <Eye className="w-4 h-4 text-sky-400" />
                        )}
                        <span>{isLoadingPreviewHtml ? 'Generating Preview...' : 'Preview HTML Email'}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSendingNewsletter}
                        className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center space-x-2 shadow-lg shadow-rose-950/40"
                      >
                        <Mail className="w-4 h-4" />
                        <span>{isSendingNewsletter ? 'Dispatching Broadcast...' : 'Dispatch Broadcast Newsletter'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* DISPATCH CONFIRMATION MODAL */}
                <CenteredViewportModal
                  isOpen={showSendConfirmModal}
                  onClose={() => setShowSendConfirmModal(false)}
                  ariaLabelledBy="confirm-broadcast-dispatch-title"
                  maxWidthClass="max-w-md"
                >
                  <div className="bg-slate-900 border border-rose-500/30 rounded-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center space-x-3 text-rose-500">
                        <AlertTriangle className="w-6 h-6 text-rose-500 shrink-0" />
                        <h3 id="confirm-broadcast-dispatch-title" className="text-white font-bold text-base">
                          Confirm Broadcast Dispatch
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSendConfirmModal(false)}
                        className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                        aria-label="Close confirmation dialog"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-3 text-xs text-slate-300">
                      {sendToMode === 'specificEmail' ? (
                        <>
                          <p className="text-sm text-white font-semibold">
                            Send this newsletter to <span className="text-rose-400 font-mono font-bold underline">{specificEmailAnalysis.validEmails.length}</span> validated manual recipient{specificEmailAnalysis.validEmails.length === 1 ? '' : 's'}?
                          </p>
                          <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px] max-h-24 overflow-y-auto break-all">
                            {specificEmailAnalysis.validEmails.slice(0, 6).join(', ')}
                            {specificEmailAnalysis.validEmails.length > 6 ? ` ... (+${specificEmailAnalysis.validEmails.length - 6} more)` : ''}
                          </p>
                        </>
                      ) : sendToMode === 'education' ? (
                        <>
                          <p className="text-sm text-white font-semibold">
                            Send this newsletter to <span className="text-indigo-400 font-mono font-bold underline">{educationAnalysis.eligibleCount}</span> eligible <span className="text-indigo-300 font-bold">Education</span> subscriber{educationAnalysis.eligibleCount === 1 ? '' : 's'}?
                          </p>
                          <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px] max-h-24 overflow-y-auto break-all">
                            {educationAnalysis.emails.slice(0, 6).join(', ')}
                            {educationAnalysis.emails.length > 6 ? ` ... (+${educationAnalysis.emails.length - 6} more)` : ''}
                          </p>
                        </>
                      ) : sendToMode === 'batch' ? (
                        <>
                          <p className="text-sm text-white font-semibold">
                            Send this newsletter using <span className="text-amber-400 font-mono font-bold">Sequential Batch Sending</span> for category <span className="text-white font-bold">{newsletterCategory}</span>?
                          </p>
                          <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px]">
                            The batch sending system will deliver to your sequential subscriber cursor range. You can also prepare custom batch sizes directly in the batch module.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-sm text-white font-semibold">
                            Send this newsletter to the <span className="text-rose-400 font-mono font-bold">Entire Audience</span> ({
                              formatSubscriberCount(getNewsletterSubscriberCount(subscribers, newsletterCategory))
                            })?
                          </p>
                          <p className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-400 font-mono text-[11px]">
                            The newsletter will be delivered via Resend to active subscribers matching the selected audience category.
                          </p>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-end space-x-3 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setShowSendConfirmModal(false)}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSendingNewsletter}
                        onClick={handleConfirmDispatch}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all shadow-lg shadow-rose-950/50 flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSendingNewsletter ? 'Sending...' : 'Confirm & Send'}</span>
                      </button>
                    </div>
                  </div>
                </CenteredViewportModal>

                {/* NEWSLETTER DRAFTS MODAL */}
                <CenteredViewportModal
                  isOpen={showDraftsModal}
                  onClose={() => setShowDraftsModal(false)}
                  maxWidthClass="max-w-2xl"
                >
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center space-x-2.5">
                        <div className="p-2 bg-rose-500/10 rounded-xl text-rose-400">
                          <FolderPlus className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-white font-bold text-base font-display">Saved Newsletter Drafts</h3>
                          <p className="text-xs text-slate-400">Select a saved draft to load it directly into the composer.</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDraftsModal(false)}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-850 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="overflow-y-auto flex-1 space-y-3 pr-1">
                      {newsletterDrafts.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 space-y-2">
                          <FileEdit className="w-8 h-8 mx-auto text-slate-600" />
                          <p className="text-xs font-semibold">No saved drafts found.</p>
                          <p className="text-[11px] text-slate-600">Click &quot;Save Draft&quot; in the composer to save your work here.</p>
                        </div>
                      ) : (
                        newsletterDrafts.map((draft) => (
                          <div
                            key={draft.id}
                            className="p-4 bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-xl space-y-2.5 transition-all text-left"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <h4 className="text-sm font-bold text-white font-sans">
                                  {draft.subject || draft.title || 'Untitled Draft'}
                                </h4>
                                {draft.heading && (
                                  <p className="text-xs text-slate-400 font-medium">{draft.heading}</p>
                                )}
                                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                                  <span className="flex items-center gap-1 text-slate-500">
                                    <Clock className="w-3 h-3" />
                                    {draft.updatedAt ? new Date(draft.updatedAt).toLocaleDateString() : 'Recent'}
                                  </span>
                                  <span>•</span>
                                  <span className="text-rose-400">
                                    {draft.sendToMode === 'specificEmail'
                                      ? `Specific: ${draft.specificRecipientEmail || 'email'}`
                                      : `Audience: ${draft.category || 'all'}`}
                                  </span>
                                  {Array.isArray(draft.emailImages) && draft.emailImages.length > 0 && (
                                    <>
                                      <span>•</span>
                                      <span className="text-amber-400">
                                        📎 {draft.emailImages.length} image{draft.emailImages.length === 1 ? '' : 's'}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLoadDraft(draft)}
                                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                                >
                                  <FileEdit className="w-3.5 h-3.5" />
                                  <span>Load</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteDraft(draft.id, e)}
                                  className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                                  title="Delete draft"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {draft.body && (
                              <p className="text-xs text-slate-400 line-clamp-2 bg-slate-900/60 p-2 rounded-lg border border-slate-850">
                                {stripHtmlToPlainText(draft.body)}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex items-center justify-end pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setShowDraftsModal(false)}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </CenteredViewportModal>

                {/* Live HTML Email Preview Modal */}
                <CenteredViewportModal
                  isOpen={isEmailPreviewOpen}
                  onClose={() => setIsEmailPreviewOpen(false)}
                  maxWidthClass="max-w-3xl"
                >
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
                    <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <Eye className="w-4 h-4 text-rose-500 shrink-0" />
                          <h3 className="text-white font-bold text-sm truncate">
                            {newsletterSubject.trim() || 'Newsletter Preview'}
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                          From: Tonygists Digest &lt;Digest@tonygists.name.ng&gt;
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPreview('light')}
                          disabled={isLoadingPreviewHtml}
                          className={`px-2.5 py-1.5 text-xs rounded-lg font-mono font-bold transition-colors cursor-pointer flex items-center gap-1 ${previewThemeMode === 'light' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'}`}
                        >
                          <Sun className="w-3.5 h-3.5" />
                          <span>Light Background</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPreview('dark')}
                          disabled={isLoadingPreviewHtml}
                          className={`px-2.5 py-1.5 text-xs rounded-lg font-mono font-bold transition-colors cursor-pointer flex items-center gap-1 ${previewThemeMode === 'dark' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'}`}
                        >
                          <Moon className="w-3.5 h-3.5" />
                          <span>Dark Background</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewDeviceMode('desktop')}
                          className={`px-2.5 py-1.5 text-xs rounded-lg font-mono font-bold transition-colors cursor-pointer ${previewDeviceMode === 'desktop' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-slate-400 hover:text-white'}`}
                        >
                          Desktop
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewDeviceMode('mobile')}
                          className={`px-2.5 py-1.5 text-xs rounded-lg font-mono font-bold transition-colors cursor-pointer ${previewDeviceMode === 'mobile' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-slate-400 hover:text-white'}`}
                        >
                          Mobile
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEmailPreviewOpen(false)}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                          aria-label="Close email preview"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {previewWarning && (
                      <div className="px-4 py-2.5 bg-amber-950/60 border-b border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>{previewWarning}</span>
                      </div>
                    )}

                    <div className={`p-3 sm:p-6 overflow-y-auto flex flex-col items-center flex-1 ${previewThemeMode === 'dark' ? 'bg-slate-950' : 'bg-slate-200'}`}>
                      <div className={`transition-all rounded-xl shadow-xl overflow-hidden ${previewThemeMode === 'dark' ? 'bg-slate-950 border border-slate-800' : 'bg-white border border-slate-300'} ${previewDeviceMode === 'mobile' ? 'w-full max-w-[360px]' : 'w-full max-w-[600px]'}`}>
                        <iframe
                          srcDoc={previewHtml}
                          className={`w-full h-[520px] rounded-xl border-0 ${previewThemeMode === 'dark' ? 'bg-slate-950' : 'bg-white'}`}
                          title="Live Email Template Preview"
                        />
                      </div>

                      {/* ATTACHMENTS BADGE IN PREVIEW MODAL */}
                      {(imageDeliveryMethod === 'attach' || imageDeliveryMethod === 'both') && emailImages.length > 0 && (
                        <div className="mt-4 p-3 bg-slate-900 border border-slate-800 rounded-xl max-w-[600px] w-full">
                          <div className="text-[10px] font-mono text-rose-400 uppercase font-bold mb-1.5 flex items-center space-x-1.5">
                            <span>📎 Attached Email Files ({emailImages.length}):</span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {emailImages.map((img) => (
                              <span key={img.id} className="px-2.5 py-1 bg-slate-950 border border-slate-800 text-slate-200 rounded-lg text-xs font-mono font-bold flex items-center space-x-1.5">
                                <span>📎</span>
                                <span className="truncate max-w-[180px]">{img.filename}</span>
                                <span className="text-[10px] text-slate-500">({img.size})</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </CenteredViewportModal>

                {/* Resend Delivery Logs & Audit Trail */}
                <div className="p-6 bg-slate-950 border border-slate-800 rounded-2xl space-y-4 text-left">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-850 pb-3">
                    <div>
                      <h4 className="text-white text-sm font-bold flex items-center space-x-2 font-display">
                        <Mail className="w-4 h-4 text-rose-500" />
                        <span>Resend Dispatch Logs & Audit Trail</span>
                      </h4>
                      <p className="text-slate-400 text-xs mt-0.5">Real-time status tracking and error diagnostic logs recorded by the server.</p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => fetchNewsletterLogs()}
                        disabled={isLoadingLogs}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold rounded-xl text-xs transition-all flex items-center space-x-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? 'animate-spin text-rose-400' : ''}`} />
                        <span>Refresh Logs</span>
                      </button>

                      {newsletterLogs.some(l => l.status === 'failed') && (
                        <button
                          type="button"
                          onClick={() => handleRetryFailedDeliveries()}
                          disabled={isRetryingFailed}
                          className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold rounded-xl text-xs transition-all flex items-center space-x-1.5 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isRetryingFailed ? 'animate-spin' : ''}`} />
                          <span>{isRetryingFailed ? 'Retrying...' : 'Retry Failed Deliveries'}</span>
                        </button>
                      )}
                      
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                    {newsletterLogs.length === 0 ? (
                      <p className="text-slate-500 italic py-6 text-center text-xs bg-slate-900/50 rounded-xl border border-slate-850">
                        No delivery logs recorded yet. Send a test email or broadcast newsletter to view delivery logs.
                      </p>
                    ) : (
                      newsletterLogs.map((log: any) => {
                        const isUnsubEvent = log.status === 'unsubscribed' || log.event === 'unsubscribe';
                        return (
                          <div
                            key={log.id}
                            className={`p-3 border rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2 font-mono text-[11px] ${
                              isUnsubEvent
                                ? 'bg-amber-950/20 border-amber-500/30'
                                : 'bg-slate-900 border-slate-850'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2">
                                <span className="text-white font-bold">{log.recipient || log.recipientEmail}</span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                    isUnsubEvent
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : (log.status === 'scheduled'
                                          ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                                          : (log.status === 'sent' || log.status === 'delivered'
                                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'))
                                  }`}
                                >
                                  {isUnsubEvent
                                    ? 'UNSUBSCRIBED EVENT'
                                    : (log.status === 'scheduled'
                                        ? 'SCHEDULED RESEND'
                                        : (log.status === 'sent' ? 'SENT via Resend' : (log.status?.toUpperCase() || 'LOG')))}
                                </span>
                                {(log.providerMessageId || log.resendMessageId) && (
                                  <span className="text-slate-500 text-[10px]">ID: {log.providerMessageId || log.resendMessageId}</span>
                                )}
                              </div>
                              <p className="text-slate-400 text-[11px] truncate max-w-md">Subject: {log.subject}</p>
                              {log.details && isUnsubEvent && (
                                <p className="text-amber-400 text-[10px] bg-amber-950/30 p-1.5 rounded border border-amber-900/50 font-sans">
                                  {log.details}
                                </p>
                              )}
                              {(log.errorDetails || log.errorMessage) && !isUnsubEvent && (
                                <p className="text-rose-400 text-[10px] bg-rose-950/40 p-1.5 rounded border border-rose-900/50 font-sans">
                                  Error: {log.errorDetails || log.errorMessage}
                                </p>
                              )}
                              {log.status === 'scheduled' && log.scheduledFor && (
                                <p className="text-sky-400 text-[10px] bg-sky-950/40 p-1.5 rounded border border-sky-900/50 font-sans mt-1">
                                  Scheduled to automatically resend on: {safeFormatDateTime(log.scheduledFor, 'N/A')}
                                </p>
                              )}
                            </div>
                            <div className="text-right text-slate-500 text-[10px] shrink-0">
                              {safeFormatDateTime(log.sentAt || log.createdAt || log.updatedAt, 'N/A')}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ==========================================
                B-8.5: BANNER ADVERTISEMENT MANAGEMENT
                ========================================== */}
            {activeAdminSection === 'ads' && (
              <div className="space-y-6 text-left">
                <div className="border-b border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 font-semibold">
                  <div>
                    <h3 className="text-white text-base font-display font-medium uppercase font-mono">Banners & Advertisements</h3>
                    <p className="text-slate-400 text-[11px] mt-1 normal-case font-normal select-none">Configure, upload, and monitor active promotional graphics shown on public screens.</p>
                  </div>
                  <button
                    onClick={() => {
                      const newId = 'ad-' + Math.random().toString(36).substr(2, 4);
                      const newAd: AdPlacement = {
                        id: newId,
                        slot: 'inline',
                        title: 'New Promotional Campaign',
                        imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=60',
                        targetUrl: '#',
                        isActive: true
                      };
                      setAds(prev => [...prev, newAd]);
                    }}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-mono text-[10px] font-bold px-3 py-1.5 rounded-lg transition-transform flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ADD CUSTOM AD SLOT</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {ads.map((ad, idx) => {
                    const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
                      const file = e.target.files?.[0];
                      if (!file) return;

                      setAdUploadingId(ad.id);
                      const reader = new FileReader();
                      reader.onload = (loadEvent) => {
                        const img = new Image();
                        img.onload = () => {
                          const canvas = document.createElement('canvas');
                          let width = img.width;
                          let height = img.height;
                          const maxW = ad.slot === 'header' ? 1200 : 500;
                          const maxH = ad.slot === 'header' ? 300 : 500;

                          if (width > maxW) {
                            height = Math.round((height * maxW) / width);
                            width = maxW;
                          }
                          if (height > maxH) {
                            width = Math.round((width * maxH) / height);
                            height = maxH;
                          }

                          canvas.width = width;
                          canvas.height = height;
                          const ctx = canvas.getContext('2d');
                          if (ctx) {
                            ctx.drawImage(img, 0, 0, width, height);
                            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);
                            setAds(prev => prev.map(a => a.id === ad.id ? { ...a, imageUrl: compressedBase64 } : a));
                          } else {
                            setAds(prev => prev.map(a => a.id === ad.id ? { ...a, imageUrl: loadEvent.target?.result as string } : a));
                          }
                          setAdUploadingId(null);
                        };
                        img.src = loadEvent.target?.result as string;
                      };
                      reader.readAsDataURL(file);
                    };

                    return (
                      <div key={ad.id} className="bg-slate-950 border border-slate-850 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
                        <div className="space-y-4">
                          
                          <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                            <div className="text-left">
                              <span className="text-[10px] font-mono font-bold uppercase bg-slate-900 border border-slate-800 text-rose-400 px-2 py-0.5 rounded">
                                ID: {ad.id}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 ml-2 uppercase">
                                Slot: {ad.slot}
                              </span>
                            </div>
                            
                            <label className="flex items-center space-x-2 cursor-pointer select-none">
                              <span className="text-[10px] font-mono text-slate-400 uppercase">ACTIVE</span>
                              <input 
                                type="checkbox"
                                checked={ad.isActive}
                                onChange={(e) => {
                                  setAds(prev => prev.map(a => a.id === ad.id ? { ...a, isActive: e.target.checked } : a));
                                }}
                                className="w-3.5 h-3.5 text-rose-600 bg-slate-900 border-slate-800 rounded focus:ring-rose-500 focus:ring-2 cursor-pointer transition-colors"
                              />
                            </label>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-mono text-slate-500 uppercase">Live Screen Preview</label>
                            <div className={`relative w-full rounded-xl overflow-hidden border border-slate-850 flex items-center justify-center bg-slate-900 ${
                              ad.slot === 'header' ? 'aspect-[4/1]' : 'aspect-[16/10]'
                            }`}>
                              {ad.imageUrl ? (
                                <img 
                                  src={ad.imageUrl || undefined} 
                                  alt={ad.title} 
                                  className="w-full h-full object-contain p-0.5 bg-slate-950/80"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <span className="text-slate-600 font-mono text-[10px]">No Banner Image Linked</span>
                              )}
                              
                              <div className="absolute top-2 left-2 bg-black/70 backdrop-blur-sm px-1.5 py-0.5 rounded text-[8px] font-mono text-slate-300 uppercase">
                                {ad.slot === 'header' ? '1200x250 Header Slot' : 'Sidebar Box Slot'}
                              </div>

                              {adUploadingId === ad.id && (
                                <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center">
                                  <span className="text-[10px] font-mono text-rose-400 animate-pulse font-bold">COMPRESSING & RESIZING...</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="space-y-3 font-semibold text-xs text-slate-400">
                            
                            <div className="space-y-1">
                              <label className="text-slate-500 font-mono text-[10px] uppercase block">Banner Slot Location / Display Position</label>
                              <select 
                                value={ad.slot}
                                onChange={(e) => {
                                  setAds(prev => prev.map(a => a.id === ad.id ? { ...a, slot: e.target.value as any } : a));
                                }}
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-rose-400 font-bold focus:outline-none focus:border-rose-500"
                              >
                                <option value="header">Top Home Page / Main Header Banner (header)</option>
                                <option value="inline">Normal Advert / Homepage Inline Banner (inline)</option>
                                <option value="sidebar">Sidebar Banner (sidebar)</option>
                                <option value="post-top">Blog Post: Top / Above Title (post-top)</option>
                                <option value="post-bottom">Blog Post: Below / Bottom of Post (post-bottom)</option>
                                <option value="post-sidebar">Blog Post: Side / Sidebar Column (post-sidebar)</option>
                                <option value="post-inline">Blog Post: Middle / In-Article (post-inline)</option>
                                <option value="footer">Footer Banner (footer)</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-slate-500">Campaign Title / Name</label>
                              <input 
                                type="text"
                                value={ad.title}
                                onChange={(e) => {
                                  setAds(prev => prev.map(a => a.id === ad.id ? { ...a, title: e.target.value } : a));
                                }}
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                                placeholder="E.g., Special CBT Prep Software Ad"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-slate-500">Target Redirection URL (When clicked)</label>
                              <input 
                                type="text"
                                value={ad.targetUrl}
                                onChange={(e) => {
                                  setAds(prev => prev.map(a => a.id === ad.id ? { ...a, targetUrl: e.target.value } : a));
                                }}
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                                placeholder="E.g., #contact or https://tonyodijie.school-portal"
                              />
                            </div>

                            <div className="space-y-2 border-t border-slate-900 pt-3">
                              <label className="block text-slate-500 text-[10px] font-mono uppercase">Update Banner Asset</label>
                              
                              <div className="relative border border-dashed border-slate-850 hover:border-slate-700 rounded-lg p-3 text-center bg-slate-900/50 hover:bg-slate-900 transition-colors cursor-pointer">
                                <input 
                                  type="file"
                                  accept="image/*"
                                  onChange={onFileSelected}
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  title="Upload banner file"
                                />
                                <Upload className="w-4 h-4 mx-auto text-slate-500 mb-1" />
                                <p className="text-[10px] text-slate-400">Drag & drop or Click to choose banner photo</p>
                                <p className="text-[8px] text-slate-600 font-mono mt-0.5">JPEG, PNG - Autoscaled for fast loads</p>
                              </div>

                              <div className="space-y-1">
                                <p className="text-[9px] text-slate-500 text-center font-mono">-- OR PASTE CLOUD URL --</p>
                                <input 
                                  type="text"
                                  value={ad.imageUrl}
                                  onChange={(e) => {
                                    setAds(prev => prev.map(a => a.id === ad.id ? { ...a, imageUrl: e.target.value } : a));
                                  }}
                                  className="w-full bg-slate-900 border border-slate-800 rounded-lg p-1.5 text-[11px] text-slate-100 placeholder-slate-600 focus:outline-none"
                                  placeholder="Paste cloud-hosted Image URL link directly..."
                                />
                              </div>
                            </div>
                          </div>

                        </div>

                        <div className="flex items-center space-x-2 pt-2 border-t border-slate-900 mt-4">
                          <button
                            onClick={async () => {
                              setAdSavingId(ad.id);
                              try {
                                await updateAdPlacement(ad);
                                alert(`Success: Banner "${ad.title}" has been saved to position [${ad.slot}].`);
                              } catch (err) {
                                alert("Failed to save advertisement placement: " + String(err));
                              } finally {
                                setAdSavingId(null);
                              }
                            }}
                            disabled={adSavingId !== null}
                            className={`flex-1 py-2 rounded-lg font-bold font-mono text-[10px] tracking-wider transition-all shadow ${
                              adSavingId === ad.id 
                                ? 'bg-amber-600 text-white animate-pulse' 
                                : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
                            }`}
                          >
                            {adSavingId === ad.id ? 'PUBLISHING...' : 'SAVE SLOT POSITION'}
                          </button>

                          {ad.id.startsWith('ad-') && !['ad-header', 'ad-sidebar'].includes(ad.id) && (
                            <button
                              onClick={async () => {
                                if (confirm("Remove this custom ad placement?")) {
                                  try {
                                    await deleteAdPlacement(ad.id);
                                    setAds(prev => prev.filter(a => a.id !== ad.id));
                                  } catch (err) {
                                    alert("Failed to delete ad placement: " + String(err));
                                  }
                                }
                              }}
                              className="bg-slate-900 hover:bg-red-950 border border-slate-800 text-slate-500 hover:text-red-400 p-2 rounded-lg transition-colors cursor-pointer"
                              title="Delete Slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ==========================================
                B-11: CUSTOM HTML & ADSENSE SNIPPETS
                ========================================== */}
            {activeAdminSection === 'html_snippets' && (() => {
              const filteredHtmlSnippets = htmlSnippets.filter((snippet) => {
                if (!htmlSearchQuery.trim()) return true;
                const q = htmlSearchQuery.toLowerCase().trim();
                const matchesTitle = snippet.title?.toLowerCase().includes(q);
                const matchesCode = snippet.code?.toLowerCase().includes(q);
                const matchesPlacement = snippet.placement?.toLowerCase().includes(q);
                return Boolean(matchesTitle || matchesCode || matchesPlacement);
              });

              // Editorial Post Analysis for Google AdSense Low-Value Content Prevention
              const postWordStats = posts.map(p => {
                const plainText = (p.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                const wordCount = plainText ? plainText.split(/\s+/).length : 0;
                return { post: p, wordCount };
              });
              const thinPosts = postWordStats.filter(s => s.wordCount < 300);
              const standardPosts = postWordStats.filter(s => s.wordCount >= 300 && s.wordCount < 600);
              const inDepthPosts = postWordStats.filter(s => s.wordCount >= 600);
              const totalWords = postWordStats.reduce((acc, curr) => acc + curr.wordCount, 0);
              const avgWords = postWordStats.length > 0 ? Math.round(totalWords / postWordStats.length) : 0;
              const activeGadgetsCount = htmlSnippets.filter(s => Boolean(s.isActive ?? s.enabled ?? false)).length;
              const hasAdsenseTxt = htmlSnippets.some(s => s.code?.includes('adsbygoogle') || s.code?.includes('ca-pub-') || s.id === 'snippet_e0t5a');

              return (
              <div className="space-y-6 text-left">
                {/* Header & Sub-Navigation */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-3">
                  <div>
                    <h3 className="text-white text-base font-display font-medium uppercase font-mono">HTML Gadgets & AdSense Management</h3>
                    <p className="text-[10px] text-slate-500 mt-0.5">Manage custom HTML/JS snippets, live traffic counters, AdSense tags, and audit site editorial quality.</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button 
                      onClick={() => handleOpenHtmlEd()}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-bold p-2.5 px-4 rounded-xl flex items-center space-x-1.5 transition active:scale-95 cursor-pointer text-xs shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Gadget</span>
                    </button>
                  </div>
                </div>

                {/* Sub-Tabs: Gadgets List vs AdSense & Editorial Quality Audit */}
                <div className="flex items-center space-x-2 border-b border-slate-850 pb-2">
                  <button
                    type="button"
                    onClick={() => setHtmlSectionTab('snippets')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold font-mono flex items-center space-x-2 transition-all cursor-pointer ${
                      htmlSectionTab === 'snippets'
                        ? 'bg-rose-600 text-white shadow-lg shadow-rose-900/30'
                        : 'bg-slate-900/70 text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>Gadgets & HTML Code ({htmlSnippets.length})</span>
                    <span className="bg-slate-950/60 px-1.5 py-0.2 rounded text-[10px] text-emerald-400 border border-emerald-500/20">
                      {activeGadgetsCount} Active
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHtmlSectionTab('adsense_audit')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold font-mono flex items-center space-x-2 transition-all cursor-pointer ${
                      htmlSectionTab === 'adsense_audit'
                        ? 'bg-rose-600 text-white shadow-lg shadow-rose-900/30'
                        : 'bg-slate-900/70 text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>AdSense & Editorial Quality Audit</span>
                    {thinPosts.length > 0 && (
                      <span className="bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded text-[10px] border border-amber-500/30">
                        {thinPosts.length} Thin
                      </span>
                    )}
                  </button>
                </div>

                {htmlSectionTab === 'snippets' && (
                  <div className="space-y-5 animate-in fade-in">
                    {/* Cloudflare Native Persistence Notice */}
                    <div className="bg-emerald-950/20 border border-emerald-800/30 p-3.5 rounded-2xl flex items-start space-x-3 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <span className="font-semibold text-emerald-300 font-mono text-[11px] uppercase tracking-wide">
                          Permanent Cloudflare D1 Sync
                        </span>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          When you activate an HTML gadget, it stays <strong>permanently active</strong> across all page refreshes, visitor sessions, and deployments. It will never automatically deactivate unless you manually click <strong>Deactivate</strong>.
                        </p>
                      </div>
                    </div>

                    {htmlActionFeedback?.id === 'global-html-status' && (
                      <div className={`text-xs px-3.5 py-2.5 rounded-xl border font-mono flex items-center justify-between ${
                        htmlActionFeedback.isError
                          ? 'bg-rose-950/60 text-rose-300 border-rose-700/50'
                          : 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                      }`}>
                        <span>{htmlActionFeedback.text}</span>
                        <button
                          type="button"
                          onClick={() => setHtmlActionFeedback(null)}
                          className="ml-3 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Search Bar */}
                    <div className="bg-slate-950/75 border border-slate-850 p-3 rounded-2xl flex flex-col sm:flex-row items-center gap-2.5">
                      <div className="relative flex-1 w-full">
                        <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search gadgets (e.g. Adstera, AdSense, Live Traffic, iframe, script)..."
                          value={htmlSearchInput}
                          onChange={(e) => {
                            setHtmlSearchInput(e.target.value);
                            if (e.target.value === '') {
                              setHtmlSearchQuery('');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              setHtmlSearchQuery(htmlSearchInput);
                            }
                          }}
                          className="w-full pl-10 pr-10 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
                        />
                        {htmlSearchInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setHtmlSearchInput('');
                              setHtmlSearchQuery('');
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 cursor-pointer"
                            title="Clear search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setHtmlSearchQuery(htmlSearchInput)}
                        className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center space-x-1.5 transition active:scale-95 cursor-pointer border border-slate-700/60 shrink-0"
                      >
                        <Search className="w-3.5 h-3.5 text-rose-400" />
                        <span>Search</span>
                      </button>
                    </div>

                    {htmlSearchQuery.trim() && (
                      <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-900/60 px-3.5 py-2 rounded-xl border border-slate-850">
                        <span>
                          Found <strong className="text-white">{filteredHtmlSnippets.length}</strong> gadget(s) matching <code className="text-rose-400 font-mono bg-rose-950/40 px-1.5 py-0.5 rounded border border-rose-900/30">"{htmlSearchQuery}"</code>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHtmlSearchInput('');
                            setHtmlSearchQuery('');
                          }}
                          className="text-xs text-rose-400 hover:underline hover:text-rose-300 ml-2 cursor-pointer font-medium"
                        >
                          Reset Filter
                        </button>
                      </div>
                    )}

                    {htmlSnippets.length === 0 ? (
                      <div className="py-12 text-center rounded-2xl bg-slate-950 border border-slate-850 space-y-2">
                        <p className="text-slate-450 font-medium">No Gadgets Found</p>
                        <p className="text-[10px] text-slate-500 max-w-sm mx-auto">Click "Add Gadget" to insert your first AdSense code, custom HTML widget, or tracker scripts.</p>
                      </div>
                    ) : filteredHtmlSnippets.length === 0 ? (
                      <div className="py-12 text-center rounded-2xl bg-slate-950 border border-slate-850 space-y-3">
                        <Search className="w-6 h-6 text-slate-500 mx-auto" />
                        <p className="text-slate-200 font-medium text-sm">No Matching Gadgets</p>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          No gadgets matched your search query <span className="text-rose-400 font-mono">"{htmlSearchQuery}"</span>.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setHtmlSearchInput('');
                            setHtmlSearchQuery('');
                          }}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Clear Search
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredHtmlSnippets.map(snippet => {
                          const isSnippetActive = Boolean(snippet.isActive ?? snippet.enabled ?? false);
                          const isToggling = togglingHtmlId === snippet.id;
                          const feedback = htmlActionFeedback?.id === snippet.id ? htmlActionFeedback : null;

                          return (
                          <div key={snippet.id} className="p-5 rounded-2xl bg-slate-950/75 border border-slate-850 flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all">
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="font-semibold text-slate-100 text-sm truncate pr-2" title={snippet.title}>
                                  {snippet.title}
                                </h4>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                                  isSnippetActive 
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' 
                                    : 'bg-slate-800 text-slate-400 border border-slate-700/50'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${isSnippetActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                                  <span>{isSnippetActive ? 'Active (Live)' : 'Disabled'}</span>
                                </span>
                              </div>
                              <div className="flex items-center space-x-2 text-[10px] text-slate-450 bg-slate-900 px-2.5 py-1 rounded w-fit">
                                <span className="font-mono uppercase text-slate-500">Placement:</span>
                                <span className="font-mono text-rose-500 font-bold uppercase">{snippet.placement}</span>
                              </div>
                              <div className="relative border border-slate-900 rounded-lg bg-black p-3 h-24 overflow-y-auto">
                                <pre className="font-mono text-[9px] text-slate-300 leading-normal whitespace-pre-wrap select-all">
                                  {snippet.code}
                                </pre>
                              </div>
                            </div>

                            <div className="space-y-2 pt-3 border-t border-slate-900/60">
                              {feedback && (
                                <div className={`text-[10px] px-2.5 py-1 rounded-lg border font-mono animate-in fade-in ${
                                  feedback.isError 
                                    ? 'bg-rose-950/50 text-rose-400 border-rose-800/40' 
                                    : 'bg-emerald-950/50 text-emerald-400 border-emerald-800/40'
                                }`}>
                                  {feedback.text}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button 
                                  disabled={isToggling}
                                  onClick={async () => {
                                    if (togglingHtmlId) return;
                                    setTogglingHtmlId(snippet.id);
                                    const newActive = !isSnippetActive;
                                    try {
                                      const saved = await toggleHtmlSnippetStatus(snippet.id, newActive, {
                                        expectedVersion: snippet.version,
                                        expectedUpdatedAt: typeof snippet.updatedAt === 'string' ? snippet.updatedAt : undefined,
                                        forceOverwrite: true
                                      });
                                      setHtmlSnippets(prev => prev.map(s => s.id === snippet.id ? saved : s));
                                      setHtmlActionFeedback({
                                        id: snippet.id,
                                        text: newActive
                                          ? `Permanently activated & live (v${saved.version || 1} DB synced)`
                                          : `Deactivated in database (v${saved.version || 1})`,
                                        isError: false
                                      });
                                      setTimeout(() => {
                                        setHtmlActionFeedback(prev => prev?.id === snippet.id ? null : prev);
                                      }, 4000);
                                    } catch (err: any) {
                                      setHtmlActionFeedback({
                                        id: snippet.id,
                                        text: 'Failed: ' + (err?.message || 'Could not persist status to database.'),
                                        isError: true
                                      });
                                    } finally {
                                      setTogglingHtmlId(null);
                                    }
                                  }}
                                  className={`border p-2 px-3 rounded-lg transition-all cursor-pointer inline-flex items-center space-x-1.5 text-[10px] font-semibold ${
                                    isToggling ? 'opacity-70 cursor-wait' : 'active:scale-95'
                                  } ${
                                    isSnippetActive 
                                      ? 'bg-amber-950/20 hover:bg-amber-900/30 border-amber-800/40 text-amber-500 hover:text-amber-400' 
                                      : 'bg-emerald-950/20 hover:bg-emerald-900/30 border-emerald-800/40 text-emerald-500 hover:text-emerald-400'
                                  }`}
                                  title={isSnippetActive ? "Deactivate gadget" : "Activate gadget permanently"}
                                >
                                  {isToggling ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>{isSnippetActive ? 'Deactivating...' : 'Activating...'}</span>
                                    </>
                                  ) : isSnippetActive ? (
                                    <>
                                      <StopCircle className="w-3.5 h-3.5" />
                                      <span>Deactivate</span>
                                    </>
                                  ) : (
                                    <>
                                      <Play className="w-3.5 h-3.5" />
                                      <span>Activate</span>
                                    </>
                                  )}
                                </button>
                                <button 
                                  disabled={isToggling}
                                  onClick={() => handleOpenHtmlEd(snippet)}
                                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white p-2 px-2.5 rounded-lg transition-colors cursor-pointer inline-flex items-center space-x-1.5 text-[10px]"
                                  title="Edit & live preview snippet"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                  <span className="font-mono">Edit & Preview</span>
                                </button>
                                {confirmDeleteHtmlId === snippet.id ? (
                                  <div className="inline-flex items-center gap-1.5 bg-red-950/60 border border-red-700/60 px-2 py-1 rounded-lg">
                                    <span className="text-[10px] text-red-200 font-mono">Confirm?</span>
                                    <button
                                      type="button"
                                      disabled={deletingHtmlId === snippet.id}
                                      onClick={() => handleDeleteHtml(snippet.id)}
                                      className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {deletingHtmlId === snippet.id ? 'Deleting...' : 'Yes'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingHtmlId === snippet.id}
                                      onClick={() => setConfirmDeleteHtmlId(null)}
                                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] cursor-pointer disabled:opacity-50"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button 
                                    disabled={isToggling || deletingHtmlId === snippet.id}
                                    onClick={() => setConfirmDeleteHtmlId(snippet.id)}
                                    className="bg-slate-900 hover:bg-red-950 border border-slate-800 text-slate-500 hover:text-red-400 p-2 px-2.5 rounded-lg transition-colors cursor-pointer inline-flex items-center space-x-1.5 text-[10px] disabled:opacity-50"
                                    title="Delete snippet"
                                  >
                                    {deletingHtmlId === snippet.id ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span className="font-mono">Deleting...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span className="font-mono">Delete</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* AdSense & Editorial Quality Audit View */}
                {htmlSectionTab === 'adsense_audit' && (
                  <div className="space-y-6 animate-in fade-in">
                    {/* Mandatory Disclaimer */}
                    <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-2">
                      <div className="flex items-center space-x-2 text-rose-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span className="font-mono font-bold text-xs uppercase tracking-wider">
                          Official AdSense Editorial Compliance Notice
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Google AdSense monetization approval is decided independently by Google upon editorial evaluation. No automated code or tool can guarantee approval. To eliminate <strong>"Low-Value Content"</strong> and <strong>"Scraped Content"</strong> rejections, Google requires substantial original reporting, deep analytical articles, transparent institutional trust pages, and a healthy ad-to-content ratio.
                      </p>
                    </div>

                    {/* Editorial Stats Overview Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="bg-slate-950/75 border border-slate-850 p-4 rounded-2xl space-y-1">
                        <span className="text-[10px] font-mono text-slate-500 uppercase">Total Articles</span>
                        <div className="text-xl font-bold font-mono text-white">{posts.length}</div>
                        <span className="text-[10px] text-slate-400 font-mono">Catalog size</span>
                      </div>

                      <div className={`border p-4 rounded-2xl space-y-1 ${
                        thinPosts.length > 0 
                          ? 'bg-amber-950/20 border-amber-800/40 text-amber-300' 
                          : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
                      }`}>
                        <span className="text-[10px] font-mono uppercase">Thin Content (&lt;300 words)</span>
                        <div className="text-xl font-bold font-mono">{thinPosts.length}</div>
                        <span className="text-[10px] font-mono opacity-80">
                          {posts.length > 0 ? `${Math.round((thinPosts.length / posts.length) * 100)}% of posts` : '0%'}
                        </span>
                      </div>

                      <div className="bg-slate-950/75 border border-slate-850 p-4 rounded-2xl space-y-1">
                        <span className="text-[10px] font-mono text-slate-500 uppercase">In-Depth (&gt;600 words)</span>
                        <div className="text-xl font-bold font-mono text-emerald-400">{inDepthPosts.length}</div>
                        <span className="text-[10px] text-slate-400 font-mono">High-value cornerstone</span>
                      </div>

                      <div className="bg-slate-950/75 border border-slate-850 p-4 rounded-2xl space-y-1">
                        <span className="text-[10px] font-mono text-slate-500 uppercase">Avg Word Count</span>
                        <div className="text-xl font-bold font-mono text-white">{avgWords}</div>
                        <span className="text-[10px] text-slate-400 font-mono">Words per post</span>
                      </div>
                    </div>

                    {/* Thin Articles Flagged Table */}
                    {thinPosts.length > 0 && (
                      <div className="bg-slate-950/75 border border-amber-800/30 rounded-2xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                            <h4 className="font-semibold text-white text-xs font-mono uppercase">
                              Articles Requiring Expansion ({thinPosts.length})
                            </h4>
                          </div>
                          <span className="text-[10px] text-amber-400 font-mono">
                            AdSense flags articles with under 300 words
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Expand these articles with original commentary, real-world examples, or regional insights to eliminate low-value content flags.
                        </p>
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-850 border border-slate-850 rounded-xl">
                          {thinPosts.slice(0, 10).map(({ post: p, wordCount }) => (
                            <div key={p.id} className="p-3 flex items-center justify-between gap-3 text-xs bg-slate-900/40 hover:bg-slate-900">
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-slate-200 truncate">{p.title}</p>
                                <span className="text-[10px] text-slate-500 font-mono">Category: {p.category || 'General'}</span>
                              </div>
                              <div className="flex items-center space-x-3 shrink-0">
                                <span className="font-mono text-amber-400 text-[11px] bg-amber-950/40 px-2 py-0.5 rounded border border-amber-900/40">
                                  {wordCount} words
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenBlogPostEd(p)}
                                  className="px-2.5 py-1 bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white rounded-lg text-[10px] font-mono transition cursor-pointer"
                                >
                                  Expand Article
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Institutional Trust & Compliance Checklist */}
                    <div className="bg-slate-950/75 border border-slate-850 rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex items-center space-x-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <h4 className="font-semibold text-white text-xs font-mono uppercase">
                          Institutional Transparency & Trust Pages Checklist
                        </h4>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">About Us (/about)</span>
                            <span className="text-[10px] text-slate-400">Institutional mission & history</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">Contact Us (/contact)</span>
                            <span className="text-[10px] text-slate-400">{siteSettings?.contactPhone || 'Verified contact'}</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">Privacy Policy</span>
                            <span className="text-[10px] text-slate-400">GDPR & NDPR Compliant</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">Terms of Service</span>
                            <span className="text-[10px] text-slate-400">Software & media terms</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">Editorial Standards</span>
                            <span className="text-[10px] text-slate-400">Fact checking & corrections</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-850 flex items-center space-x-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-200 block">AdSense ads.txt Tag</span>
                            <span className="text-[10px] text-slate-400">
                              {hasAdsenseTxt ? 'Configured & Active' : 'Pending Verification'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Create / Edit HTML Snippet / Gadget Modal with Live Interactive Preview */}
                {isHtmlModalOpen && editingHtml && (
                  <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto">
                    <div className="modal-content bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl max-w-5xl w-full flex flex-col max-h-[95vh] sm:max-h-[92vh] shadow-2xl overflow-hidden my-auto text-left animate-in fade-in zoom-in-95">
                      {/* Sticky Header */}
                      <div className="flex items-center justify-between border-b border-slate-800 p-4 sm:p-6 shrink-0 bg-slate-900/95 backdrop-blur-md">
                        <div className="min-w-0 pr-2">
                          <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2 truncate">
                            <Code className="w-5 h-5 text-rose-500 shrink-0" />
                            <span className="truncate">{originalEditingHtml.isExisting ? 'Edit HTML / CSS / JS Gadget' : 'Add New HTML / JS Gadget'}</span>
                            {editingHtml.version && (
                              <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                                v{editingHtml.version}
                              </span>
                            )}
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate sm:text-clip">
                            Paste complete HTML documents, inline CSS, JavaScript, AdSense tags, or widgets. Formatting and comments are preserved verbatim.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSavingHtml}
                          onClick={handleCloseHtmlModal}
                          className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer shrink-0 ml-2 disabled:opacity-50"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Scrollable Content Body */}
                      <div className="modal-body flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 overscroll-contain">
                        {/* Unsaved Draft Auto-Recovery Banner */}
                        {recoverableHtmlDraft && (
                          <div className="bg-amber-950/40 border border-amber-700/50 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <span className="font-bold text-amber-300 font-mono uppercase text-[11px] block">
                                Unsaved Local Draft Found ({new Date(recoverableHtmlDraft.savedAt).toLocaleString()})
                              </span>
                              <p className="text-slate-300 text-[11px]">
                                We recovered unsaved edits from your previous editing session. Restore them or keep the version saved in the database.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingHtml(prev => ({
                                    ...prev,
                                    title: recoverableHtmlDraft.title || prev.title,
                                    code: recoverableHtmlDraft.code,
                                    placement: recoverableHtmlDraft.placement,
                                    isActive: recoverableHtmlDraft.isActive,
                                    enabled: recoverableHtmlDraft.isActive
                                  }));
                                  setRecoverableHtmlDraft(null);
                                  setHtmlPreviewKey(k => k + 1);
                                }}
                                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Recover Draft
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    localStorage.removeItem(getHtmlDraftKey(editingHtml.id));
                                  } catch {}
                                  setRecoverableHtmlDraft(null);
                                }}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] cursor-pointer"
                              >
                                Discard Draft
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Database Error Banner */}
                        {htmlFormError && (
                          <div className="bg-rose-950/60 border border-rose-700/60 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <span className="font-bold block text-rose-300">Save Failed — Changes Not Yet Saved to Database</span>
                              <p className="text-[11px] leading-relaxed">{htmlFormError}</p>
                            </div>
                          </div>
                        )}

                        {/* Optimistic Concurrency Conflict Resolution Banner */}
                        {htmlConflictState && (
                          <div className="bg-amber-950/60 border border-amber-600/70 rounded-2xl p-4 space-y-3 text-xs">
                            <div className="flex items-start gap-2.5 text-amber-200">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <span className="font-bold block text-amber-300">Concurrent Edit Conflict Detected</span>
                                <p className="text-[11px] text-slate-200">{htmlConflictState.message}</p>
                                <p className="text-[10px] font-mono text-amber-300/80">
                                  Latest saved DB version: v{htmlConflictState.latest.version || 1} ({htmlConflictState.latest.updatedAt || 'recent'})
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const latest = htmlConflictState.latest;
                                  setEditingHtml({ ...latest });
                                  setOriginalEditingHtml({
                                    code: latest.code,
                                    version: latest.version,
                                    updatedAt: typeof latest.updatedAt === 'string' ? latest.updatedAt : undefined,
                                    isExisting: true
                                  });
                                  setHtmlConflictState(null);
                                  setHtmlPreviewKey(k => k + 1);
                                }}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-semibold text-[11px] cursor-pointer"
                              >
                                Reload Latest DB Version
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveHtmlForm(undefined, undefined, { forceOverwrite: true, skipReplaceConfirm: true })}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold text-[11px] cursor-pointer"
                              >
                                Force Overwrite with My HTML
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Overwrite Existing HTML Confirmation Banner */}
                        {confirmOverwriteHtml && (
                          <div className="bg-blue-950/50 border border-blue-700/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <span className="font-bold text-blue-300 block">Confirm Replacing Existing Saved HTML?</span>
                              <p className="text-[11px] text-slate-300">
                                Your current live HTML will be archived into Version History before saving this update.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isSavingHtml}
                                onClick={() => setConfirmOverwriteHtml(false)}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isSavingHtml}
                                onClick={() => handleSaveHtmlForm(undefined, undefined, { skipReplaceConfirm: true })}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Confirm & Save to Database
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
                          {/* Left Column: Code & Configuration */}
                          <div className="space-y-4 text-xs font-semibold">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Gadget Title / Name *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. AdSense Responsive Banner or Custom Landing Block"
                                value={editingHtml.title || ''}
                                onChange={(e) => {
                                  setHtmlFormError(null);
                                  setEditingHtml(prev => ({ ...prev, title: e.target.value }));
                                }}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Placement Position *</label>
                              <select
                                value={editingHtml.placement || 'head'}
                                onChange={(e) => setEditingHtml(prev => ({ ...prev, placement: e.target.value as any }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                              >
                                <option value="head">HEAD Section (head) - Meta tags, CSS & script loaders</option>
                                <option value="body_start">BODY START (body_start) - Top of page body</option>
                                <option value="body_end">BODY END (body_end) - Bottom of page body</option>
                                <option value="sidebar">SIDEBAR (sidebar) - Sidebar container</option>
                                <option value="footer">FOOTER (footer) - Footer container</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-slate-300">HTML / CSS / JS Source Code *</label>
                                <div className="flex items-center gap-3 text-[10px] font-mono">
                                  <span className="text-slate-400">
                                    {(editingHtml.code || '').split('\n').length} lines • {(new TextEncoder().encode(editingHtml.code || '').length / 1024).toFixed(2)} KB
                                  </span>
                                  {Array.isArray(editingHtml.previousVersions) && editingHtml.previousVersions.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setShowHtmlHistory(h => !h)}
                                      className="text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Clock className="w-3 h-3" />
                                      <span>History ({editingHtml.previousVersions.length})</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setHtmlPreviewKey(k => k + 1)}
                                    className="text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reload Preview</span>
                                  </button>
                                </div>
                              </div>

                              {showHtmlHistory && Array.isArray(editingHtml.previousVersions) && editingHtml.previousVersions.length > 0 && (
                                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 max-h-40 overflow-y-auto">
                                  <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                                    Previous Saved Versions (One-Click Rollback)
                                  </div>
                                  {editingHtml.previousVersions.map((snap, sIdx) => (
                                    <div key={`${snap.version}-${sIdx}`} className="flex items-center justify-between gap-2 text-[11px] bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-800">
                                      <div className="min-w-0">
                                        <span className="text-slate-200 font-mono font-bold">v{snap.version}</span>
                                        <span className="text-slate-400 ml-2">{new Date(snap.savedAt).toLocaleString()}</span>
                                        <span className="text-slate-500 ml-2">({snap.code.length} chars)</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingHtml(prev => ({
                                            ...prev,
                                            code: snap.code,
                                            title: snap.title || prev.title,
                                            placement: snap.placement || prev.placement
                                          }));
                                          setHtmlPreviewKey(k => k + 1);
                                          setShowHtmlHistory(false);
                                        }}
                                        className="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 border border-amber-700/50 rounded text-[10px] font-semibold shrink-0 cursor-pointer"
                                      >
                                        Restore v{snap.version}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <textarea
                                required
                                rows={10}
                                spellCheck={false}
                                placeholder="<!-- Paste your complete HTML document, CSS <style>, JavaScript <script>, or AdSense tag here -->"
                                value={editingHtml.code || ''}
                                onKeyDown={(e) => {
                                  if (e.key === 'Tab') {
                                    e.preventDefault();
                                    const target = e.currentTarget;
                                    const start = target.selectionStart;
                                    const end = target.selectionEnd;
                                    const val = editingHtml.code || '';
                                    const nextVal = val.slice(0, start) + '  ' + val.slice(end);
                                    setEditingHtml(prev => ({ ...prev, code: nextVal }));
                                    requestAnimationFrame(() => {
                                      target.selectionStart = target.selectionEnd = start + 2;
                                    });
                                  }
                                }}
                                onChange={(e) => {
                                  setHtmlFormError(null);
                                  setConfirmOverwriteHtml(false);
                                  setEditingHtml(prev => ({ ...prev, code: e.target.value }));
                                  setHtmlPreviewKey(k => k + 1);
                                }}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-[11px] text-white focus:outline-none focus:border-rose-500 leading-relaxed resize-y min-h-[220px]"
                              />
                            </div>

                            <div className="bg-slate-950 border border-slate-850 p-3.5 rounded-xl flex items-center space-x-3">
                              <input
                                type="checkbox"
                                id="gadget-active-check"
                                checked={editingHtml.isActive !== false && editingHtml.enabled !== false}
                                onChange={(e) => setEditingHtml(prev => ({ ...prev, isActive: e.target.checked, enabled: e.target.checked }))}
                                className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
                              />
                              <label htmlFor="gadget-active-check" className="text-slate-300 cursor-pointer text-xs select-none">
                                Enable Gadget (Inject & render live onto public pages)
                              </label>
                            </div>
                          </div>

                          {/* Right Column: Live Interactive Sandbox Preview */}
                          <div className="space-y-3 flex flex-col justify-between">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                                <div className="flex items-center space-x-1.5">
                                  <Eye className="w-3.5 h-3.5 text-rose-400" />
                                  <span className="font-mono text-xs text-white uppercase font-bold">Interactive Live Preview</span>
                                </div>
                                <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                                  <button
                                    type="button"
                                    onClick={() => setHtmlPreviewMode('desktop')}
                                    className={`p-1.5 rounded transition ${htmlPreviewMode === 'desktop' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                    title="Desktop preview"
                                  >
                                    <Monitor className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setHtmlPreviewMode('mobile')}
                                    className={`p-1.5 rounded transition ${htmlPreviewMode === 'mobile' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                    title="Mobile preview"
                                  >
                                    <Smartphone className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="border border-slate-800 rounded-2xl bg-slate-950/80 p-3 min-h-[220px] max-h-[520px] overflow-auto flex items-center justify-center">
                                {editingHtml.code && editingHtml.code.trim() ? (
                                  <div className={`w-full transition-all ${htmlPreviewMode === 'mobile' ? 'max-w-[320px] mx-auto border border-dashed border-slate-700/60 p-2 rounded-xl' : ''}`}>
                                    <SafeHtmlEmbedRenderer
                                      key={`${htmlPreviewKey}-${htmlPreviewMode}`}
                                      id={`preview-gadget-${editingHtml.id || 'draft'}-${htmlPreviewKey}`}
                                      html={editingHtml.code}
                                      forceIframe={true}
                                      trustedAdminHtml={true}
                                      className="custom-html-embedded-block text-center mx-auto"
                                    />
                                  </div>
                                ) : (
                                  <div className="text-center text-slate-500 text-xs py-6">
                                    <Code className="w-7 h-7 mx-auto mb-1.5 opacity-40" />
                                    <span>Enter HTML/CSS/JS code to see live preview before saving</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="bg-slate-950/60 border border-slate-850 p-3 rounded-xl text-[11px] text-slate-400 leading-normal">
                              <span className="font-semibold text-slate-300 block mb-0.5">Verified Server &amp; D1 Persistence:</span>
                              Every save waits for database write confirmation, increments the version number, archives your previous HTML for rollback, and refreshes live pages immediately without stale cache.
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Sticky Modal Footer */}
                      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:space-x-3 p-3.5 sm:p-5 border-t border-slate-800 shrink-0 bg-slate-900/95 backdrop-blur-md">
                        <button
                          type="button"
                          disabled={isSavingHtml}
                          onClick={handleCloseHtmlModal}
                          className="w-full sm:w-auto px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition cursor-pointer text-xs text-center disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSavingHtml}
                          onClick={(e) => handleSaveHtmlForm(e, false)}
                          className="w-full sm:w-auto px-4 py-2.5 bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300 hover:text-white font-bold rounded-xl transition cursor-pointer text-xs text-center disabled:opacity-50 inline-flex items-center justify-center space-x-1.5"
                        >
                          {isSavingHtml && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Save as Draft (Disabled)</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSavingHtml}
                          onClick={(e) => handleSaveHtmlForm(e, true)}
                          className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition cursor-pointer text-xs shadow-lg shadow-emerald-950/50 flex items-center justify-center space-x-1.5 text-center disabled:opacity-50"
                        >
                          {isSavingHtml ? (
                            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4 shrink-0" />
                          )}
                          <span>{isSavingHtml ? 'Saving to Database...' : 'Publish & Permanently Activate (Live)'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              );
            })()}
            {/* ==========================================
                GOOGLE ANALYTICS SYNCHRONIZATION
                ========================================== */}
            {activeAdminSection === 'google_analytics' && siteSettings && (
              <div className="space-y-6 text-left animate-fadeIn">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3 font-mono">
                  <h3 className="text-white text-base font-display font-medium uppercase">Google Analytics Synchronizer</h3>
                  <div className="flex items-center space-x-2">
                    <span className="relative flex h-2.5 w-2.5">
                      {siteSettings.googleAnalyticsActive && siteSettings.googleAnalyticsId ? (
                        <>
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                        </>
                      ) : (
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-slate-600"></span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      {siteSettings.googleAnalyticsActive && siteSettings.googleAnalyticsId ? 'Synchronized (Active)' : 'Setup Pending'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Status Card */}
                  <div className="md:col-span-1 bg-slate-950/40 p-6 rounded-2xl border border-slate-850 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <span className="text-rose-500 font-mono text-[9px] uppercase tracking-widest font-bold">Connection State</span>
                      <h4 className="text-md font-bold text-slate-100 font-display">Tracking Status</h4>
                      <p className="text-xs text-slate-400 leading-relaxed font-semibold">
                        {siteSettings.googleAnalyticsActive && siteSettings.googleAnalyticsId ? (
                          <>
                            Google Analytics script is currently injected into live pages header layouts. Realtime visitor telemetry and product interaction data are actively syncing to your dashboard under Measurement ID: <span className="font-mono text-emerald-400 font-bold block mt-1.5 p-1 bg-slate-950 rounded text-center">{siteSettings.googleAnalyticsId}</span>
                          </>
                        ) : (
                          <>
                            Google Analytics is currently dormant. Enter your Google Tag or Measurement ID to begin feeding high-fidelity traffic, conversion metrics, and CBT license acquisition analytics into your Google console.
                          </>
                        )}
                      </p>
                    </div>

                    <div className="pt-2">
                      <div className={`p-3 rounded-lg text-center font-mono text-[10px] font-bold ${
                        siteSettings.googleAnalyticsActive && siteSettings.googleAnalyticsId 
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                          : 'bg-slate-900 text-slate-500 border border-slate-800'
                      }`}>
                        {siteSettings.googleAnalyticsActive && siteSettings.googleAnalyticsId ? 'TELEMETRY ONLINE' : 'DORMANT STAGE'}
                      </div>
                    </div>
                  </div>

                  {/* Guides & Instructions */}
                  <div className="md:col-span-2 bg-slate-950/45 p-6 rounded-2xl border border-slate-850 space-y-4">
                    <span className="text-sky-500 font-mono text-[9px] uppercase tracking-widest font-bold">Setup Instructions</span>
                    <h4 className="text-md font-bold text-slate-100 font-display">How to obtain Google Analytics Code</h4>
                    
                    <ul className="space-y-3.5 text-xs text-slate-300 font-semibold">
                      <li className="flex items-start space-x-2.5">
                        <span className="w-5 h-5 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center font-mono text-[10px] font-bold text-rose-500 flex-shrink-0 mt-0.5">1</span>
                        <span>Sign into your <a href="https://analytics.google.com" target="_blank" rel="noopener noreferrer" className="text-rose-405 hover:underline inline-flex items-center gap-0.5">Google Analytics Console <ExternalLink className="w-3 h-3" /></a> and create or select a Web property.</span>
                      </li>
                      <li className="flex items-start space-x-2.5">
                        <span className="w-5 h-5 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center font-mono text-[10px] font-bold text-rose-500 flex-shrink-0 mt-0.5">2</span>
                        <span>Navigate to <strong>Admin &gt; Data Streams &gt; Web</strong> and copy your <strong>Measurement ID</strong> (looks like <code className="bg-slate-950 px-1 py-0.5 rounded text-rose-455 text-[10.5px]">G-XXXXXXXXXX</code>) or Tracking ID (<code className="bg-slate-950 px-1 py-0.5 rounded text-rose-455 text-[10.5px]">UA-XXXXXX-Y</code>).</span>
                      </li>
                      <li className="flex items-start space-x-2.5">
                        <span className="w-5 h-5 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center font-mono text-[10px] font-bold text-rose-500 flex-shrink-0 mt-0.5">3</span>
                        <span>Paste your Measurement ID inside the form below, toggle the Activation switch, and click save. The TonyGists system will automatically deploy the Global Site Tag (gtag.js) across all system sub-routes.</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Setup Form */}
                <form onSubmit={handleSaveSiteSettings} className="bg-slate-950/70 p-6 rounded-3xl border border-slate-850 space-y-4 text-xs font-semibold">
                  <span className="text-slate-400 block font-mono text-[10px] uppercase tracking-wider font-bold">Configure telemetry connection</span>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                    <div className="space-y-1">
                      <label className="text-slate-400 block mb-1">Google Analytics Measurement ID / Tracking Code *</label>
                      <input 
                        type="text" 
                        required
                        placeholder="G-LM2Y988XZC or UA-1294829-1"
                        value={siteSettings.googleAnalyticsId || ''}
                        onChange={(e) => setSiteSettings({...siteSettings, googleAnalyticsId: e.target.value.trim()})}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500 font-mono"
                      />
                    </div>

                    <div className="bg-slate-900 border border-slate-850 p-3.5 rounded-xl flex items-center space-x-3 h-[46px]">
                      <input 
                        type="checkbox" 
                        id="ga-active-check"
                        checked={siteSettings.googleAnalyticsActive || false}
                        onChange={(e) => setSiteSettings({...siteSettings, googleAnalyticsActive: e.target.checked})}
                        className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
                      />
                      <label htmlFor="ga-active-check" className="text-slate-350 cursor-pointer text-xs select-none">
                        Inject Google Analytics Code & Track Sessions
                      </label>
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full md:w-auto bg-rose-600 hover:bg-rose-700 text-white font-bold py-3 px-6 rounded-lg active:scale-95 transition-all cursor-pointer inline-flex items-center justify-center space-x-2 text-xs"
                  >
                    <Check className="w-4 h-4" />
                    <span>Synchronize with Google Analytics</span>
                  </button>
                </form>
              </div>
                  )}

            {activeAdminSection === 'seo_resources' && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-white text-base font-display font-medium uppercase font-mono">Indexed SEO Resources</h3>
                    <p className="text-[11px] text-slate-400 mt-1">SEO targeted programmatic landing directories prioritized for high Google, Yahoo & Bing SERP crawl rankings.</p>
                  </div>
                  <span className="px-2.5 py-1 text-[10px] font-mono font-bold bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-lg uppercase tracking-wider">
                    Google Page 1 Optimized
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  {[
                    {
                      category: 'Mountain of Fire Devotionals',
                      title: 'MFM Daily Devotional 2026 - Daily Prayer Points',
                      desc: 'Complete daily spiritual warfare guide by MFM General Overseer Dr. D.K. Olukoya. Optimized for high engagement devotional queries in West Africa.',
                      path: '/blog/mfm-daily-devotional-mountain-of-fire-prayer-points',
                      postId: 'article-mfm-devotional',
                      seoTarget: 'MFM Daily Devotional, Dr D.K. Olukoya, Prayer Points',
                      score: '99%'
                    },
                    {
                      category: 'PMCH Monthly Programs',
                      title: 'PMCH (Power Must Change Hands) Prayers Booklet',
                      desc: 'Monthly deliverance booklet key verses and dynamic programmatic summaries. Ranks high for Power Must Change Hands Prayer points searches.',
                      path: '/blog/pmch-power-must-change-hands-mfm-guide',
                      postId: 'article-pmch',
                      seoTarget: 'Power Must Change Hands MFM, MFM Prayer City',
                      score: '97%'
                    },
                    {
                      category: 'Manna Water Services',
                      title: 'MFM Manna Water Service Deliverance Prayers',
                      desc: 'Weekly Wed Manna Water deliverance prayers powered by Dr. Olukoya. Targets massive global queries on apostolic healing blessings.',
                      path: '/blog/manna-water-deliverance-weekly-service-prayers',
                      postId: 'article-manna-water',
                      seoTarget: 'Manna Water Service, MFM Manna Water Prayers',
                      score: '98%'
                    },
                    {
                      category: 'CBT Examination Systems',
                      title: 'JAMB CBT Exam Software Systems & Portals',
                      desc: 'Offline-resilient computer based testing software platforms custom designed for institutions and schools. Ranks for educational VTU, WAEC guides.',
                      path: '/blog/computer-based-testing-cbt-growth-nigeria',
                      postId: 'article-1',
                      seoTarget: 'JAMB CBT Software, Nigeria school computer based testing',
                      score: '96%'
                    }
                  ].map((res, idx) => (
                    <div key={idx} className="bg-slate-950 border border-slate-850 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-800 transition-all group">
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] uppercase font-mono font-bold text-rose-500 tracking-wider">
                            {res.category}
                          </span>
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                            SEO Score: {res.score}
                          </span>
                        </div>
                        <h4 className="text-white text-md font-display font-bold group-hover:text-rose-400 transition-colors">
                          {res.title}
                        </h4>
                        <p className="text-slate-400 text-xs leading-relaxed">
                          {res.desc}
                        </p>
                        <div className="p-3 bg-slate-900/60 border border-slate-850 rounded-xl space-y-1.5 font-mono text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Keywords Target:</span>
                            <span className="text-slate-300 truncate max-w-[200px] text-right">{res.seoTarget}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Target Slug:</span>
                            <span className="text-rose-400 font-bold">{res.path.split('/').pop()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 mt-5 pt-4 border-t border-slate-900">
                        <button
                          type="button"
                          onClick={() => {
                            if (setTab) {
                              if (setSelectedPostId) setSelectedPostId(res.postId);
                              setTab('blog', null, res.postId);
                            }
                          }}
                          className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all text-center flex items-center justify-center space-x-1 cursor-pointer active:scale-97"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Page Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const fullUrl = `${window.location.origin}${res.path}`;
                            navigator.clipboard.writeText(fullUrl);
                            alert(`SEO Link copied to clipboard:\n${fullUrl}`);
                          }}
                          className="px-3 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-white rounded-xl text-xs transition-colors cursor-pointer shrink-0"
                          title="Copy Full SEO URL"
                        >
                          Copy URL
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl border-dashed border-rose-500/20 text-slate-400 text-xs leading-relaxed space-y-2">
                  <span className="font-mono font-bold text-rose-500 text-[10px] block uppercase tracking-wider">💡 SEO Management Tip</span>
                  <p>
                    These indices are dynamically mapped. To optimize search engine crawls and preserve high ranking traffic on Google, avoid updating the target slugs of these specific blog posts if you edit them within the **Manage Blogs** section. Slugs are highly authoritative in off-site search index maps.
                  </p>
                </div>
              </div>
            )}

                        {/* ==========================================
                COMMUNITY GUIDELINES MANAGEMENT VIEW
                ========================================== */}
            {activeAdminSection === 'community_guidelines' && (
              <div className="space-y-6 text-left animate-fadeIn">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-rose-500" />
                        <span>COMMUNITY GUIDELINES & CONDUCT RULES</span>
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold">
                        {guidelinesList.length} Rules Defined
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Manage member conduct policies, safety standards, anti-harassment guidelines, and public guidelines write-ups.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleOpenGuidelineCreate}
                      className="flex items-center space-x-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition-all cursor-pointer font-mono shadow"
                    >
                      <Plus className="w-4 h-4" />
                      <span>ADD GUIDELINE RULE</span>
                    </button>
                    <button
                      onClick={handleResetGuidelines}
                      className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs px-3 py-2.5 rounded-xl border border-slate-700 transition-all cursor-pointer font-mono"
                      title="Restore standard 15 community guidelines"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                      <span>RESTORE DEFAULTS</span>
                    </button>
                    <a
                      href="/community-guidelines"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center space-x-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 font-bold text-xs px-3 py-2.5 rounded-xl border border-blue-500/30 transition-all cursor-pointer font-mono"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>PREVIEW LIVE PAGE</span>
                    </a>
                  </div>
                </div>

                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-850">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search guideline rule by title, summary, or keyword..."
                      value={guidelineSearchQuery}
                      onChange={(e) => setGuidelineSearchQuery(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono"
                    />
                  </div>
                </div>

                {guidelinesList.length === 0 ? (
                  <div className="p-12 text-center bg-slate-950 rounded-3xl border border-dashed border-slate-800 space-y-3">
                    <ShieldCheck className="w-10 h-10 text-slate-600 mx-auto" />
                    <p className="text-white font-bold text-sm">No Community Guidelines Loaded</p>
                    <p className="text-xs text-slate-400">Click below to load the standard 15 Community Guidelines rules.</p>
                    <button
                      onClick={handleResetGuidelines}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold font-mono rounded-xl shadow cursor-pointer"
                    >
                      Load Standard 15 Rules
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {guidelinesList
                      .filter(g => !guidelineSearchQuery || g.title.toLowerCase().includes(guidelineSearchQuery.toLowerCase()) || g.summary?.toLowerCase().includes(guidelineSearchQuery.toLowerCase()) || g.content.toLowerCase().includes(guidelineSearchQuery.toLowerCase()))
                      .map((sec) => (
                        <div key={sec.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-850 flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all shadow-lg group">
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 border-b border-slate-900 pb-3">
                              <div className="flex items-center space-x-3">
                                <span className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                                  #{sec.num || sec.displayOrder}
                                </span>
                                <div>
                                  <h4 className="text-sm font-bold text-white leading-snug group-hover:text-rose-400 transition-colors">{sec.title}</h4>
                                  {sec.summary && (
                                    <p className="text-[11px] font-mono text-rose-400/90 mt-0.5">{sec.summary}</p>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-slate-300 text-xs leading-relaxed space-y-2 font-sans max-h-36 overflow-y-auto pr-1">
                              <SafeHtmlEmbedRenderer html={sec.content} />
                            </div>

                            {sec.bullets && sec.bullets.length > 0 && (
                              <div className="pt-2 space-y-1.5 border-t border-slate-900">
                                <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">Key Enforcement Rules:</span>
                                <ul className="space-y-1 text-[11px] text-slate-400">
                                  {sec.bullets.map((b, bIdx) => (
                                    <li key={bIdx} className="flex items-start gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                                      <span>{b}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-3 border-t border-slate-900 text-xs">
                            <span className="text-[10px] font-mono text-slate-500">ID: {sec.id}</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setEditingGuideline({ ...sec });
                                  setGuidelineBulletInput(sec.bullets ? sec.bullets.join('\n') : '');
                                  setIsGuidelineModalOpen(true);
                                }}
                                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-all cursor-pointer font-mono flex items-center gap-1 text-[11px]"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-blue-400" />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteGuideline(sec.id, sec.title)}
                                className="p-2 rounded-xl bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-500/30 transition-all cursor-pointer font-mono flex items-center gap-1 text-[11px]"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {activeAdminSection === 'info_hub' && (
              <div className="space-y-6 text-left animate-fadeIn">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-white text-base font-display font-medium uppercase font-mono">POLICIES & HELP PAGES</h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold">
                        {infoPages.length} {infoPages.length === 1 ? 'Document' : 'Documents'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">Manage Privacy Policy, Terms & Conditions, Disclaimer, Cookie Policy, Editorial Policy, Accessibility Statement, Support, Sitemap, etc.</p>
                  </div>
                  <button
                    onClick={handleOpenInfoPageCreate}
                    className="flex items-center space-x-2 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-md active:scale-95 transition-all cursor-pointer font-mono"
                  >
                    <Plus className="w-4 h-4" />
                    <span>CREATE PAGE</span>
                  </button>
                </div>
                {/* Community Guidelines Management Quick Banner */}
                <div className="p-4 bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">Community Guidelines & Conduct Standards</h4>
                      <p className="text-xs text-slate-400">Manage rules, member conduct policies, safety guidelines, and enforcement details.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveAdminSection('community_guidelines')}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-mono font-bold text-xs rounded-xl shadow cursor-pointer transition-all flex items-center gap-1.5 shrink-0"
                  >
                    <span>MANAGE GUIDELINES RULES ({guidelinesList.length})</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>


                {/* Filter and Search Controls */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-950 p-3 rounded-2xl border border-slate-850">
                  <div className="relative md:col-span-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input 
                      type="text"
                      placeholder="Search policy title or slug..."
                      value={policySearch}
                      onChange={(e) => setPolicySearch(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400 uppercase font-bold shrink-0">Category:</span>
                    <select
                      value={policyCategoryFilter}
                      onChange={(e) => setPolicyCategoryFilter(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-mono font-bold"
                    >
                      <option value="All">All Categories</option>
                      <option value="Policy / Legal">Policy / Legal</option>
                      <option value="Terms">Terms & Service</option>
                      <option value="Disclaimer">Disclaimer</option>
                      <option value="Help">Help / Support</option>
                      <option value="Editorial">Editorial</option>
                      <option value="Accessibility">Accessibility</option>
                      <option value="General">General Info</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400 uppercase font-bold shrink-0">Status:</span>
                    <select
                      value={policyStatusFilter}
                      onChange={(e) => setPolicyStatusFilter(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 font-mono font-bold"
                    >
                      <option value="All">All Statuses</option>
                      <option value="Published">Published Only</option>
                      <option value="Draft">Draft Only</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {infoPages.filter(p => {
                    const matchesSearch = !policySearch || 
                      p.title.toLowerCase().includes(policySearch.toLowerCase()) ||
                      p.id.toLowerCase().includes(policySearch.toLowerCase());
                    const matchesCategory = policyCategoryFilter === 'All' || p.category === policyCategoryFilter;
                    const matchesStatus = policyStatusFilter === 'All' ||
                      (policyStatusFilter === 'Published' && p.published !== false) ||
                      (policyStatusFilter === 'Draft' && p.published === false);
                    return matchesSearch && matchesCategory && matchesStatus;
                  }).length > 0 ? (
                    infoPages.filter(p => {
                      const matchesSearch = !policySearch || 
                        p.title.toLowerCase().includes(policySearch.toLowerCase()) ||
                        p.id.toLowerCase().includes(policySearch.toLowerCase());
                      const matchesCategory = policyCategoryFilter === 'All' || p.category === policyCategoryFilter;
                      const matchesStatus = policyStatusFilter === 'All' ||
                        (policyStatusFilter === 'Published' && p.published !== false) ||
                        (policyStatusFilter === 'Draft' && p.published === false);
                      return matchesSearch && matchesCategory && matchesStatus;
                    }).map(page => (
                      <div key={page.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-850 flex flex-col justify-between space-y-4 hover:border-slate-800 transition-all shadow-lg group">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center space-x-2.5">
                              <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="text-sm font-bold text-white leading-snug group-hover:text-rose-400 transition-colors">{page.title}</h4>
                                <p className="text-[10px] font-mono text-rose-500/90 font-bold mt-0.5">SLUG: /{page.id}</p>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300 font-bold">
                                {page.category || 'Policy'}
                              </span>
                              <span className={`text-[9px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${page.published !== false ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
                                {page.published !== false ? 'Published' : 'Draft'}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-slate-400 line-clamp-3 font-normal leading-relaxed min-h-[3rem]">
                            {page.content ? page.content.replace(/<[^>]*>/g, '').substring(0, 180) + '...' : 'No content configured.'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-900 text-[10px]">
                          <span className="text-slate-500 font-mono">Last Updated: {page.lastUpdated}</span>
                          <div className="flex items-center space-x-1.5 font-mono font-bold">
                            <button
                              onClick={() => {
                                if (setTab) {
                                  setTab('info-hub', page.id);
                                } else {
                                  window.open('/' + page.id, '_blank');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-300 hover:text-white transition-colors cursor-pointer"
                              title="Preview Public Page"
                            >
                              PREVIEW
                            </button>
                            <button
                              onClick={() => handleOpenInfoPageEdit(page)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-850 text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                            >
                              EDIT
                            </button>
                            <button
                              onClick={() => handleDeleteInfoPageBtn(page.id)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:bg-rose-600 hover:text-white hover:border-transparent text-slate-500 transition-colors cursor-pointer"
                            >
                              DELETE
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 p-12 text-center bg-slate-950/40 border border-slate-850 rounded-2xl">
                      <FileText className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                      <p className="text-slate-300 font-mono text-xs font-bold">No policy pages match your filter or search query.</p>
                      <button
                        onClick={handleOpenInfoPageCreate}
                        className="mt-4 text-[11px] font-bold text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer font-mono"
                      >
                        Create new policy or help page document <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Create / Edit Policy Page Modal */}
                {isInfoPageModalOpen && (
                  <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto text-left animate-fadeIn">
                    <div className="modal-content bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden my-auto text-left">
                      {/* Sticky Header */}
                      <div className="modal-header flex items-center justify-between border-b border-slate-800 p-4 sm:p-6 shrink-0 flex-none bg-slate-900/95 backdrop-blur-md z-10">
                        <div className="min-w-0 pr-2">
                          <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2 truncate">
                            <FileText className="w-5 h-5 text-rose-500 shrink-0" />
                            <span className="truncate">{editingInfoPage?.id ? 'Edit Policy / Help Page' : 'Create New Policy / Help Page'}</span>
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate sm:text-clip">
                            Configure URL slug, display title, category, and document content.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsInfoPageModalOpen(false);
                            setEditingInfoPage({});
                          }}
                          className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer shrink-0 ml-2"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <form onSubmit={handleSaveInfoPageBtn} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs font-semibold">
                        <div className="modal-body flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 overscroll-contain">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Page Title *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. Terms of Service, Cookie Policy"
                                value={editingInfoPage?.title || ''}
                                onChange={(e) => {
                                  const newTitle = e.target.value;
                                  setEditingInfoPage(prev => {
                                    const autoSlug = !prev.id ? newTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : prev.id;
                                    return { ...prev, title: newTitle, id: autoSlug || prev.id };
                                  });
                                }}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">URL Slug / Page ID *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. terms, privacy, cookie-policy"
                                value={editingInfoPage?.id || ''}
                                onChange={(e) => setEditingInfoPage(prev => ({ ...prev, id: e.target.value }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
                              />
                              <p className="text-[10px] font-mono text-slate-500 truncate">
                                URL: {window.location.origin}/{(editingInfoPage?.id || 'slug').replace(/^\/+|\/+$/g, '')}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Category</label>
                              <select
                                value={editingInfoPage?.category || 'Policy / Legal'}
                                onChange={(e) => setEditingInfoPage(prev => ({ ...prev, category: e.target.value }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                              >
                                <option value="Policy / Legal">Policy / Legal</option>
                                <option value="Helpdesk / Support">Helpdesk / Support</option>
                                <option value="About / Editorial">About / Editorial</option>
                                <option value="Compliance">Compliance</option>
                                <option value="General Information">General Information</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Last Updated Text</label>
                              <input
                                type="text"
                                placeholder="e.g. August 2026"
                                value={editingInfoPage?.lastUpdated || ''}
                                onChange={(e) => setEditingInfoPage(prev => ({ ...prev, lastUpdated: e.target.value }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-slate-300">Page Content (Write-up text, paragraphs, or HTML) *</label>
                            <textarea
                              rows={8}
                              required
                              placeholder="Type page write-up, paragraphs, headers, and policies here..."
                              value={editingInfoPage?.content || ''}
                              onChange={(e) => setEditingInfoPage(prev => ({ ...prev, content: e.target.value }))}
                              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500 font-sans text-xs leading-relaxed"
                            />
                          </div>

                          <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingInfoPage?.published !== false}
                              onChange={(e) => setEditingInfoPage(prev => ({ ...prev, published: e.target.checked }))}
                              className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
                            />
                            <span className="text-slate-200">Published Status (Publicly Live)</span>
                          </label>
                        </div>

                        {/* Sticky Action Footer */}
                        <div className="modal-footer flex-none shrink-0 sticky bottom-0 z-20 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 p-3.5 sm:p-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setIsInfoPageModalOpen(false);
                              setEditingInfoPage({});
                            }}
                            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 font-bold text-center text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white font-bold cursor-pointer shadow text-center text-xs"
                          >
                            Save Policy Page
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* ==========================================
                TECHNICAL TEAM SPECIALISTS MANAGER
                ========================================== */}
            {activeAdminSection === 'specialists' && (
              <div className="space-y-6 text-left">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-white text-base font-display font-medium uppercase font-mono flex items-center gap-2">
                      <Users className="w-5 h-5 text-rose-500" />
                      <span>Technical Team Specialists</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Manage team credentials, custom bio details, special skillsets, and social portfolio links.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSeedDefaultSpecialists}
                      className="flex items-center space-x-1 bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800 text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Load Official Specialists</span>
                    </button>
                    <button
                      onClick={handleOpenMemberCreate}
                      className="flex items-center space-x-1 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Technical Specialist</span>
                    </button>
                  </div>
                </div>

                {/* Search & Filters */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-850">
                  <div className="flex-1 min-w-[200px] relative">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search by name, role or skill..."
                      value={specialistsSearch}
                      onChange={(e) => setSpecialistsSearch(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2 pl-9 pr-4 text-xs text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <select
                    value={specialistsStatusFilter}
                    onChange={(e) => setSpecialistsStatusFilter(e.target.value)}
                    className="bg-slate-900 border border-slate-800 rounded-xl py-2 px-3 text-xs text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Published">Published Only</option>
                    <option value="Draft">Drafts Only</option>
                  </select>
                </div>

                {/* Specialists Grid */}
                {(() => {
                  const filtered = members.filter(m => {
                    const term = specialistsSearch.toLowerCase().trim();
                    const matchesSearch = !term || 
                      m.name.toLowerCase().includes(term) || 
                      m.role.toLowerCase().includes(term) || 
                      (m.bio && m.bio.toLowerCase().includes(term)) ||
                      (m.skills && m.skills.some(s => s.toLowerCase().includes(term)));
                    
                    const matchesStatus = specialistsStatusFilter === 'All' ||
                      (specialistsStatusFilter === 'Published' && m.published !== false) ||
                      (specialistsStatusFilter === 'Draft' && m.published === false);

                    return matchesSearch && matchesStatus;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="p-12 text-center bg-slate-950/40 border border-slate-850 rounded-2xl space-y-3">
                        <Users className="w-10 h-10 text-slate-600 mx-auto" />
                        <p className="text-slate-300 font-mono text-xs font-bold">No specialists found.</p>
                        <p className="text-slate-500 text-[10px]">Click below to synchronize official TonyGists leadership & specialists (Tony Odijie - Manager / CEO) or add a new specialist.</p>
                        <button
                          onClick={handleSeedDefaultSpecialists}
                          className="inline-flex items-center space-x-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer shadow-md"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>Load Official Specialists</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filtered.map(m => (
                        <div key={m.id} className="bg-slate-950 border border-slate-850 rounded-2xl overflow-hidden flex flex-col justify-between">
                          <div className="p-5 text-left space-y-4">
                            <div className="flex items-start gap-4">
                              <img
                                referrerPolicy="no-referrer"
                                src={m.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'}
                                alt={m.name}
                                className="w-16 h-16 rounded-xl object-cover border border-slate-800 bg-slate-900 shrink-0"
                              />
                              <div className="space-y-1">
                                <h4 className="text-white font-bold text-sm leading-tight">{m.name}</h4>
                                <p className="text-rose-400 text-xs font-semibold">{m.role}</p>
                                <div className="flex items-center gap-2 pt-1">
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                                    m.published !== false 
                                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                  }`}>
                                    {m.published !== false ? 'Published' : 'Draft'}
                                  </span>
                                  <span className="text-[10px] text-slate-500 font-mono">Order: {m.displayOrder || 1}</span>
                                </div>
                              </div>
                            </div>

                            {m.bio && <p className="text-slate-400 text-[11px] line-clamp-3 leading-relaxed">{m.bio}</p>}

                            {m.skills && m.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {m.skills.map((skill, idx) => (
                                  <span key={idx} className="bg-slate-900 border border-slate-850 text-slate-400 px-2 py-0.5 rounded text-[9px] font-mono">
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Social Links */}
                            {m.socialLinks && Object.values(m.socialLinks).some(Boolean) && (
                              <div className="flex items-center gap-2.5 pt-2 border-t border-slate-900/60">
                                {m.socialLinks.linkedin && (
                                  <a href={m.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" className="text-slate-500 hover:text-white transition-colors" title="LinkedIn">
                                    <Globe className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {m.socialLinks.twitter && (
                                  <a href={m.socialLinks.twitter} target="_blank" rel="noopener noreferrer" className="text-slate-500 hover:text-white transition-colors" title="Twitter/X">
                                    <Globe className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {m.socialLinks.github && (
                                  <a href={m.socialLinks.github} target="_blank" rel="noopener noreferrer" className="text-slate-500 hover:text-white transition-colors" title="GitHub">
                                    <Globe className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {m.socialLinks.website && (
                                  <a href={m.socialLinks.website} target="_blank" rel="noopener noreferrer" className="text-slate-500 hover:text-white transition-colors" title="Website">
                                    <Globe className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {m.socialLinks.email && (
                                  <a href={`mailto:${m.socialLinks.email}`} className="text-slate-500 hover:text-white transition-colors" title="Email">
                                    <Mail className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="p-4 border-t border-slate-900 bg-slate-950/40 flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleOpenMemberEdit(m)}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => handleDeleteMember(m.id)}
                              disabled={deletingMemberId === m.id}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-rose-950 hover:text-rose-400 text-slate-400 font-bold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{deletingMemberId === m.id ? 'Deleting...' : 'Delete'}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* Specialist Edit Modal inside layout container */}
                {isMemberModalOpen && editingMember && (
                  <div className="modal fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
                    <div className="modal-content bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full flex flex-col h-[90vh] max-h-[95vh] sm:max-h-[90vh] shadow-2xl overflow-hidden text-left animate-in fade-in zoom-in-95">
                      {/* Modal Header */}
                      <div className="modal-header flex items-center justify-between border-b border-slate-800 p-5 sm:p-6 shrink-0 flex-none bg-slate-900/95 backdrop-blur-sm z-10">
                        <div>
                          <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                            <Users className="w-5 h-5 text-rose-500" />
                            <span>{editingMember.id ? 'Edit Technical Team Specialist' : 'Add Technical Team Specialist'}</span>
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Configure identity avatar, role designation, and social portfolios.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsMemberModalOpen(false);
                            setEditingMember({});
                          }}
                          className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <form onSubmit={handleSaveMemberForm} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                        {/* Modal Body */}
                        <div className="modal-body flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-5 sm:p-6 pb-8 space-y-4 text-xs font-semibold scrollbar-thin">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Specialist Full Name *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. Tony N. Nnaji"
                                value={editingMember.name || ''}
                                onChange={(e) => setEditingMember(prev => ({ ...prev, name: e.target.value }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-rose-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Role Designation *</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. Lead Technical Architect / CEO"
                                value={editingMember.role || ''}
                                onChange={(e) => setEditingMember(prev => ({ ...prev, role: e.target.value }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-rose-500"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-slate-300 block mb-1">Short Bio Description</label>
                            <textarea
                              rows={6}
                              placeholder="Briefly summarize this specialist's background, tenure, or primary engineering focus..."
                              value={editingMember.bio || ''}
                              onChange={(e) => setEditingMember(prev => ({ ...prev, bio: e.target.value }))}
                              className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium leading-relaxed focus:outline-none focus:border-rose-500 min-h-[140px] resize-y scrollbar-thin overflow-y-auto"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-slate-300">Skills / Technologies (Comma Separated)</label>
                              <input
                                type="text"
                                placeholder="e.g. React, Node.js, Firebase, TypeScript"
                                value={Array.isArray(editingMember.skills) ? editingMember.skills.join(', ') : (editingMember.skills || '')}
                                onChange={(e) => setEditingMember(prev => ({ ...prev, skills: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-rose-500"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-slate-300">Display Sorting Order</label>
                              <input
                                type="number"
                                placeholder="1"
                                value={editingMember.displayOrder !== undefined ? editingMember.displayOrder : ''}
                                onChange={(e) => setEditingMember(prev => ({ ...prev, displayOrder: e.target.value ? Number(e.target.value) : undefined }))}
                                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs font-medium focus:outline-none focus:border-rose-500"
                              />
                            </div>
                          </div>

                          <div className="border-t border-slate-850 pt-4 space-y-3">
                            <h4 className="text-slate-400 font-mono text-[10px] font-bold uppercase tracking-wider">Avatar Portrait</h4>
                            <div className="flex flex-col sm:flex-row items-center gap-4">
                              <img
                                referrerPolicy="no-referrer"
                                src={editingMember.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'}
                                alt="Avatar Preview"
                                className="w-16 h-16 rounded-xl object-cover border border-slate-800 bg-slate-950 shrink-0"
                              />
                              <div className="flex-1 w-full space-y-2">
                                <input
                                  type="text"
                                  placeholder="Paste Image URL directly..."
                                  value={editingMember.avatar || ''}
                                  onChange={(e) => setEditingMember(prev => ({ ...prev, avatar: e.target.value }))}
                                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-slate-500">Or Upload local file:</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleUploadSpecialistAvatar}
                                    className="text-[11px] text-slate-400 cursor-pointer"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="border-t border-slate-850 pt-4 space-y-3">
                            <h4 className="text-slate-400 font-mono text-[10px] font-bold uppercase tracking-wider">Social Media / Portfolio Links</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-slate-400 text-[10px]">LinkedIn URL</label>
                                <input
                                  type="url"
                                  placeholder="https://linkedin.com/in/username"
                                  value={editingMember.socialLinks?.linkedin || ''}
                                  onChange={(e) => setEditingMember(prev => ({
                                    ...prev,
                                    socialLinks: { ...(prev.socialLinks || {}), linkedin: e.target.value }
                                  }))}
                                  className="w-full px-3 py-2 bg-slate-950 border border-slate-850 rounded-lg text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-slate-400 text-[10px]">Twitter / X URL</label>
                                <input
                                  type="url"
                                  placeholder="https://x.com/username"
                                  value={editingMember.socialLinks?.twitter || ''}
                                  onChange={(e) => setEditingMember(prev => ({
                                    ...prev,
                                    socialLinks: { ...(prev.socialLinks || {}), twitter: e.target.value }
                                  }))}
                                  className="w-full px-3 py-2 bg-slate-950 border border-slate-850 rounded-lg text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-slate-400 text-[10px]">GitHub URL</label>
                                <input
                                  type="url"
                                  placeholder="https://github.com/username"
                                  value={editingMember.socialLinks?.github || ''}
                                  onChange={(e) => setEditingMember(prev => ({
                                    ...prev,
                                    socialLinks: { ...(prev.socialLinks || {}), github: e.target.value }
                                  }))}
                                  className="w-full px-3 py-2 bg-slate-950 border border-slate-850 rounded-lg text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-slate-400 text-[10px]">Email Address</label>
                                <input
                                  type="email"
                                  placeholder="e.g. member@tonygists.com"
                                  value={editingMember.socialLinks?.email || ''}
                                  onChange={(e) => setEditingMember(prev => ({
                                    ...prev,
                                    socialLinks: { ...(prev.socialLinks || {}), email: e.target.value }
                                  }))}
                                  className="w-full px-3 py-2 bg-slate-950 border border-slate-850 rounded-lg text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                              </div>
                              <div className="space-y-1 sm:col-span-2">
                                <label className="text-slate-400 text-[10px]">Website / Portfolio URL</label>
                                <input
                                  type="url"
                                  placeholder="https://tonygists.com or personal portfolio"
                                  value={editingMember.socialLinks?.website || ''}
                                  onChange={(e) => setEditingMember(prev => ({
                                    ...prev,
                                    socialLinks: { ...(prev.socialLinks || {}), website: e.target.value }
                                  }))}
                                  className="w-full px-3 py-2 bg-slate-950 border border-slate-850 rounded-lg text-white focus:outline-none focus:border-rose-500 text-[11px]"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="bg-slate-950 border border-slate-850 p-3.5 rounded-xl flex items-center space-x-3">
                            <input
                              type="checkbox"
                              id="specialist-published-check"
                              checked={editingMember.published !== false}
                              onChange={(e) => setEditingMember(prev => ({ ...prev, published: e.target.checked }))}
                              className="w-4 h-4 text-rose-600 bg-slate-950 border-slate-800 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
                            />
                            <label htmlFor="specialist-published-check" className="text-slate-300 cursor-pointer text-xs select-none">
                              Publish Credentials (Show publicly on team section)
                            </label>
                          </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="modal-footer flex-none shrink-0 sticky bottom-0 z-50 bg-slate-900 border-t border-slate-800 px-5 sm:px-6 py-4 flex items-center space-x-3 shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setIsMemberModalOpen(false);
                              setEditingMember({});
                            }}
                            className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition-all cursor-pointer text-center text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl transition-all cursor-pointer text-center text-xs shadow-lg shadow-rose-950/40"
                          >
                            {editingMember.id ? 'Update' : 'Publish Specialist'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==========================================
                BRAND CARDS MANAGER (CONTACT HUBS)
                ========================================== */}
            {activeAdminSection === 'contact_hubs' && (
              <BrandCardsAdminSection
                contactHubs={contactHubs}
                onOpenCreate={handleOpenHubCreate}
                onOpenEdit={handleOpenHubEdit}
                onDelete={handleDeleteHub}
                onSeedDefaults={handleSeedDefaultHubs}
              />
            )}

            {/* ==========================================
                CLIENT TESTIMONIALS SECTION
                ========================================== */}
            {activeAdminSection === 'testimonials' && (
              <TestimonialsAdminSection
                testimonials={testimonials}
                onOpenCreate={handleOpenTestimonialCreate}
                onOpenEdit={handleOpenTestimonialEdit}
                onDelete={handleDeleteTestimonialBtn}
              />
            )}

            {/* ==========================================
                PORTFOLIO MANAGER
                ========================================== */}
            {activeAdminSection === 'portfolio' && (
              <PortfolioAdminSection
                portfolio={portfolio}
                onOpenCreate={handleOpenPortfolioCreate}
                onOpenEdit={handleOpenPortfolioEdit}
                onDelete={handleDeletePortfolio}
              />
            )}

            {/* ==========================================
                CERTIFICATIONS MANAGER
                ========================================== */}
            {activeAdminSection === 'certifications' && (
              <CertificationsAdminSection
                certifications={certifications}
                onOpenCreate={handleOpenCertCreate}
                onOpenEdit={handleOpenCertEdit}
                onDelete={handleDeleteCert}
              />
            )}

            {/* ==========================================
                GALLERY PICTURES & MEDIA
                ========================================== */}
            {activeAdminSection === 'gallery_pictures' && (
              <GalleryPicturesAdminSection
                gallerySections={gallerySections}
                galleryImages={galleryImages}
                galleryUploadSettings={galleryUploadSettings}
                onOpenCreateSection={handleOpenCreateSection}
                onOpenEditSection={handleOpenEditSection}
                onDeleteSection={handleDeleteGallerySectionBtn}
                onUpdateSection={handleUpdateGallerySectionQuick}
                onApproveImage={handleApproveGalleryImageBtn}
                onRejectImage={handleRejectGalleryImageBtn}
                onDeleteImage={handleDeleteGalleryImageBtn}
                onUpdateImage={handleUpdateGalleryImageQuick}
                onSaveUploadSettings={handleSaveGalleryUploadSettings}
              />
            )}

            {/* ==========================================
                DOWNLOADS REPOSITORY
                ========================================== */}
            {activeAdminSection === 'downloads' && (
              <DownloadsAdminSection
                downloads={downloads}
                onOpenCreate={handleOpenDownloadCreate}
                onOpenEdit={handleOpenDownloadEdit}
                onDelete={handleDeleteDownloadBtn}
              />
            )}

            {/* ==========================================
                ABOUT & CONTACT US MANAGER
                ========================================== */}
            {activeAdminSection === 'about_us_manager' && (
              <AboutUsAdminSection
                siteSettings={siteSettings}
                members={members}
                onSaveSettings={handleSaveSiteSettings}
                onOpenSpecialists={() => setActiveAdminSection('specialists')}
                onUploadAboutPhoto={handleUploadAboutPhoto}
                onUploadContactPhoto={handleUploadContactPhoto}
                setSiteSettings={setSiteSettings}
              />
            )}

            {/* ==========================================
                DONATIONS & PAYMENT PORTAL
                ========================================== */}
            {activeAdminSection === 'donations_payment' && siteSettings && (
              <DonationsPaymentManager
                user={user}
                siteSettings={siteSettings}
                onSettingsSaved={reloadAllAdminData}
                setTab={setTab}
              />
            )}

            {/* ==========================================
                GLOBAL SITE SETTINGS
                ========================================== */}
            {activeAdminSection === 'settings' && (
              <GlobalSettingsAdminSection
                siteSettings={siteSettings}
                onSaveSettings={handleSaveSiteSettings}
                onPersistSettings={handlePersistSiteSettingsObject}
                setSiteSettings={setSiteSettings}
                onRefreshData={reloadAllAdminData}
              />
            )}
        </div>
      </div>

      {/* ==========================================
          GLOBAL POPUP MODALS & EDITORS
          ========================================== */}

      {/* Brand Card Modal */}
      {isHubModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto text-left">
          <div className="modal-content bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden my-auto text-left animate-in fade-in zoom-in-95">
            {/* Sticky Header */}
            <div className="modal-header flex items-center justify-between border-b border-slate-800 p-4 sm:p-5 shrink-0 flex-none bg-slate-900/95 backdrop-blur-md z-10">
              <h3 className="text-white font-display font-bold text-sm sm:text-base flex items-center gap-2 truncate">
                <Phone className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="truncate">{editingHub.id ? 'Edit Brand Card' : 'Create Brand Card'}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsHubModalOpen(false);
                  setEditingHub({});
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHub} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs font-semibold">
              <div className="modal-body flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 overscroll-contain">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-slate-400">Card Title / Brand Name *</label>
                    <input
                      type="text"
                      required
                      value={editingHub.title || ''}
                      onChange={e => setEditingHub(prev => ({ ...prev, title: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      placeholder="e.g. TonyGists Digital Studio"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">Initials / Badge</label>
                    <input
                      type="text"
                      value={editingHub.initials || ''}
                      onChange={e => setEditingHub(prev => ({ ...prev, initials: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      placeholder="TG"
                      maxLength={4}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400">Subtitle / Tagline</label>
                  <input
                    type="text"
                    value={editingHub.subtitle || ''}
                    onChange={e => setEditingHub(prev => ({ ...prev, subtitle: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    placeholder="e.g. Technology, Media & Software Innovation"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400">Description</label>
                  <textarea
                    rows={2}
                    value={editingHub.description || ''}
                    onChange={e => setEditingHub(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    placeholder="Brief description of this branch or identity profile..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-400">Email Address</label>
                    <input
                      type="email"
                      value={editingHub.email || ''}
                      onChange={e => setEditingHub(prev => ({ ...prev, email: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      placeholder="contact@tonygists.com"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">Phone Number</label>
                    <input
                      type="text"
                      value={editingHub.phone || ''}
                      onChange={e => setEditingHub(prev => ({ ...prev, phone: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      placeholder="+234 705 801 6223"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800">
                  <BrandCardSocialLinksEditor
                    editingHub={editingHub}
                    setEditingHub={setEditingHub}
                  />
                </div>
              </div>

              {/* Sticky Action Footer */}
              <div className="modal-footer flex-none shrink-0 sticky bottom-0 z-20 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 p-3.5 sm:p-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setIsHubModalOpen(false);
                    setEditingHub({});
                  }}
                  className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold transition-colors cursor-pointer text-center text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-colors cursor-pointer shadow-lg shadow-rose-950/40 text-center text-xs"
                >
                  Save Brand Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Article Modal */}
      {isBlogModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto text-left">
          <div className="modal-content bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl max-w-4xl w-full shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden my-auto text-left animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="modal-header flex items-center justify-between border-b border-slate-800 p-4 sm:p-6 shrink-0 flex-none bg-slate-900/95 backdrop-blur-md z-10">
              <div className="flex items-center space-x-3 min-w-0 pr-2">
                <div className="p-2 sm:p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-500 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-white font-display font-bold text-sm sm:text-base truncate">
                    {editingPost.id ? 'Edit Article' : 'Create New Article'}
                  </h3>
                  <p className="text-slate-400 text-[11px] sm:text-xs truncate sm:text-clip">
                    Craft, format, and publish articles to your portal and syndication network.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBlogModalOpen(false);
                  setEditingPost({});
                }}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer transition-colors shrink-0 ml-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePostForm} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs font-semibold">
              <div className="modal-body flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5 overscroll-contain">
                {/* Title and Slug */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold flex items-center gap-1">
                      <span>Article Title</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editingPost.title || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditingPost(prev => ({
                          ...prev,
                          title: val,
                          slug: prev.id ? (prev.slug || generateSeoSlug(val)) : generateSeoSlug(val)
                        }));
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-rose-500 text-xs"
                      placeholder="Enter an engaging headline..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold flex items-center gap-1">
                      <span>SEO Permalink Slug</span>
                      <span className="text-slate-500 font-normal">(Auto-generated)</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editingPost.slug || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, slug: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-rose-300 font-mono text-xs placeholder-slate-600 focus:outline-none focus:border-rose-500"
                      placeholder="e.g. my-awesome-article-slug"
                    />
                  </div>
                </div>

                {/* Category, Status, & Tags */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold flex items-center justify-between">
                      <span>Category</span>
                      <button
                        type="button"
                        disabled={isDetectingEditorCat}
                        onClick={async () => {
                          setIsDetectingEditorCat(true);
                          try {
                            const res = await fetchAdminApi('/api/admin/blog/classify-category', {
                              method: 'POST',
                              body: JSON.stringify({ title: editingPost.title || '', content: editingPost.content || '' })
                            });
                            const data = await res.json();
                            if (res.ok && data?.success && data.category) {
                              setEditingPost(prev => ({ ...prev, category: data.category }));
                            }
                          } finally {
                            setIsDetectingEditorCat(false);
                          }
                        }}
                        className="text-[10px] text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>{isDetectingEditorCat ? 'Detecting...' : 'AI Detect'}</span>
                      </button>
                    </label>
                    <input
                      type="text"
                      list="tonygists-category-list"
                      value={editingPost.category || 'Technology'}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, category: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500 text-xs"
                      placeholder="Select or enter category..."
                    />
                    <datalist id="tonygists-category-list">
                      {Array.from(new Set([
                        ...MASTER_BLOG_CATEGORIES.map(c => c.name),
                        ...blogCategories.map(c => c.name)
                      ])).map(catName => (
                        <option key={catName} value={catName} />
                      ))}
                    </datalist>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold">Publication Status</label>
                    <select
                      value={editingPost.status || 'published'}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, status: e.target.value as any, published: e.target.value === 'published' }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500 text-xs"
                    >
                      <option value="published">🚀 Published</option>
                      <option value="draft">📝 Draft</option>
                      <option value="scheduled">⏰ Scheduled</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold">Tags (Comma Separated)</label>
                    <input
                      type="text"
                      value={Array.isArray(editingPost.tags) ? editingPost.tags.join(', ') : (editingPost.tags || '')}
                      onChange={(e) => {
                        const tagsArray = e.target.value.split(',').map(t => t.trim()).filter(Boolean);
                        setEditingPost(prev => ({ ...prev, tags: tagsArray }));
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500 text-xs"
                      placeholder="ai, tech, guide"
                    />
                  </div>
                </div>

                {/* SEO & Language Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold text-[11px]">SEO Meta Title</label>
                    <input
                      type="text"
                      value={editingPost.metaTitle || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, metaTitle: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white text-xs"
                      placeholder="Custom SEO title..."
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold text-[11px]">SEO Keywords</label>
                    <input
                      type="text"
                      value={editingPost.seoKeywords || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, seoKeywords: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white text-xs"
                      placeholder="keyword 1, keyword 2, keyword 3"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-slate-400 font-bold text-[11px]">SEO Meta Description</label>
                    <input
                      type="text"
                      value={editingPost.metaDescription || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, metaDescription: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white text-xs"
                      placeholder="145-160 character meta description for Google Search snippets..."
                    />
                  </div>
                </div>

                {/* Image Header & Upload */}
                <div className="space-y-2">
                  <label className="text-slate-300 font-bold flex items-center justify-between">
                    <span>Cover Image URL</span>
                    {editingPost.imageUrl && (
                      <span className="text-[10px] text-emerald-400 font-mono">✓ Image Attached</span>
                    )}
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="url"
                      value={editingPost.imageUrl || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, imageUrl: e.target.value }))}
                      className="w-full min-w-0 flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-rose-500 text-xs"
                      placeholder="https://images.unsplash.com/photo-..."
                    />
                    <label className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl font-bold cursor-pointer transition-colors flex items-center justify-center gap-2 shrink-0 text-center whitespace-nowrap text-xs">
                      <Upload className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>{blogImageUrlUploading ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setBlogImageUrlUploading(true);
                          try {
                            let base64Content = '';
                            try {
                              base64Content = await compressImageFile(file, 1400, 0.88);
                            } catch {
                              base64Content = await new Promise<string>((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(String(reader.result || ''));
                                reader.onerror = () => reject(new Error('Failed to read image file.'));
                                reader.readAsDataURL(file);
                              });
                            }
                            const res = await fetchAdminApi('/api/upload', {
                              method: 'POST',
                              body: JSON.stringify({
                                name: file.name,
                                type: file.type || 'image/jpeg',
                                content: base64Content
                              })
                            });
                            if (res.ok) {
                              const data = await res.json();
                              const url = data.url || data.fileUrl;
                              if (url) {
                                setEditingPost(prev => ({ ...prev, imageUrl: url }));
                              }
                            } else {
                              const errData = await res.json().catch(() => ({}));
                              alert("Upload failed: " + (errData?.error || "Please try again."));
                            }
                          } catch (err: any) {
                            alert(`Upload error: ${err?.message || String(err)}`);
                          } finally {
                            setBlogImageUrlUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                  {editingPost.imageUrl && (
                    <div className="relative w-full h-32 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                      <img src={editingPost.imageUrl} alt="Article Header" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setEditingPost(prev => ({ ...prev, imageUrl: '' }))}
                        className="absolute top-2 right-2 bg-black/70 hover:bg-rose-600 text-white p-1.5 rounded-lg transition-colors cursor-pointer"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Excerpt Summary */}
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-bold">Article Summary / Excerpt</label>
                  <textarea
                    rows={2}
                    value={editingPost.summary || ''}
                    onChange={(e) => setEditingPost(prev => ({ ...prev, summary: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-rose-500 text-xs leading-relaxed"
                    placeholder="Provide a brief 1-2 sentence summary for article listings and RSS feeds..."
                  />
                </div>

                {/* Article Content Editor */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <label className="text-slate-200 font-bold flex items-center gap-2">
                      <span>Article Body Content</span>
                    </label>

                    {/* Mode Selector */}
                    <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs self-stretch sm:self-auto justify-center">
                      <button
                        type="button"
                        onClick={() => setBlogEditorTab('visual')}
                        className={`flex-1 sm:flex-initial px-3 py-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                          blogEditorTab === 'visual'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Visual Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlogEditorTab('code')}
                        className={`flex-1 sm:flex-initial px-3 py-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                          blogEditorTab === 'code'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        HTML Code
                      </button>
                    </div>
                  </div>

                  {/* Editor Content Area */}
                  {blogEditorTab === 'visual' ? (
                    <div className="space-y-2">
                      {/* Visual Formatting Toolbar */}
                      <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('bold', false);
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded font-bold border border-slate-800 text-white cursor-pointer"
                          title="Bold"
                        >
                          B
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('italic', false);
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded italic border border-slate-800 text-white cursor-pointer"
                          title="Italic"
                        >
                          I
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('formatBlock', false, '<h2>');
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded font-bold border border-slate-800 text-white cursor-pointer"
                          title="Heading 2"
                        >
                          H2
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('formatBlock', false, '<h3>');
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded font-bold border border-slate-800 text-white cursor-pointer"
                          title="Heading 3"
                        >
                          H3
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('insertUnorderedList', false);
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded border border-slate-800 text-white cursor-pointer"
                          title="Bullet List"
                        >
                          • List
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const url = prompt("Enter hyperlink URL:");
                            if (url) {
                              document.execCommand('createLink', false, url);
                              if (blogEditorRef.current) {
                                setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                              }
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded border border-slate-800 text-white cursor-pointer"
                          title="Insert Link"
                        >
                          🔗 Link
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            document.execCommand('removeFormat', false);
                            if (blogEditorRef.current) {
                              setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 rounded border border-slate-800 text-slate-400 cursor-pointer ml-auto"
                          title="Clear Formatting"
                        >
                          Clear
                        </button>
                      </div>

                      <div
                        ref={blogEditorRef}
                        contentEditable
                        suppressContentEditableWarning
                        onInput={() => {
                          if (blogEditorRef.current) {
                            setEditingPost(prev => ({ ...prev, content: blogEditorRef.current?.innerHTML || '' }));
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 min-h-[180px] max-h-[300px] sm:max-h-[380px] overflow-y-auto text-slate-100 text-xs sm:text-sm focus:outline-none focus:border-rose-500 leading-relaxed"
                      />
                    </div>
                  ) : (
                    <textarea
                      rows={8}
                      value={editingPost.content || ''}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, content: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-4 font-mono text-xs text-indigo-300 focus:outline-none focus:border-rose-500 leading-relaxed"
                      placeholder="Enter full article HTML or Markdown body..."
                    />
                  )}
                </div>

                {/* Author Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold">Author Name</label>
                    <input
                      type="text"
                      value={editingPost.authorName || 'Tony Odijie'}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, authorName: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-bold">Author Email</label>
                    <input
                      type="email"
                      value={editingPost.authorEmail || 'tonygists@gmail.com'}
                      onChange={(e) => setEditingPost(prev => ({ ...prev, authorEmail: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-rose-500 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Action Footer */}
              <div className="modal-footer flex-none shrink-0 sticky bottom-0 z-20 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 p-3.5 sm:p-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setIsBlogModalOpen(false);
                    setEditingPost({});
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold transition-colors cursor-pointer text-center text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-colors cursor-pointer shadow-lg shadow-rose-950/40 flex items-center justify-center gap-2 text-center text-xs"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{editingPost.id ? 'Save & Update Article' : 'Publish Article'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* Gallery album create/edit modal. This was previously missing, so the
          Create and Edit handlers changed state without displaying a form. */}
      {isGallerySectionModalOpen && editingGallerySection && (
        <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <form
            onSubmit={handleSaveGallerySection}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 p-4 sm:p-5 bg-slate-900/95 backdrop-blur border-b border-slate-800">
              <div>
                <h3 className="text-white font-bold text-base">
                  {editingGallerySection.id ? 'Edit Gallery Album' : 'Create Gallery Album'}
                </h3>
                <p className="text-slate-400 text-xs mt-1">Manage the album details, cover image and pictures.</p>
              </div>
              <button type="button" onClick={() => { setIsGallerySectionModalOpen(false); setEditingGallerySection(null); setStagedModalImages([]); }}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800" aria-label="Close album editor">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">Album title *</span>
                  <input required value={editingGallerySection.title || ''} onChange={e => setEditingGallerySection(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500" placeholder="e.g. NYSC Pictures" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">URL slug</span>
                  <input value={editingGallerySection.slug || ''} onChange={e => setEditingGallerySection(prev => ({ ...prev, slug: e.target.value }))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500" placeholder="Automatically generated from title if blank" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">Category</span>
                  <input value={editingGallerySection.category || ''} onChange={e => setEditingGallerySection(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500" placeholder="Events" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">Display status</span>
                  <select value={editingGallerySection.status || 'published'} onChange={e => setEditingGallerySection(prev => ({ ...prev, status: e.target.value as 'published' | 'draft' }))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500">
                    <option value="published">Published</option><option value="draft">Draft</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">Display layout</span>
                  <select value={editingGallerySection.displayStyle || 'grid'} onChange={e => setEditingGallerySection(prev => ({ ...prev, displayStyle: e.target.value as GallerySection['displayStyle'] }))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500">
                    <option value="grid">Responsive Grid</option>
                    <option value="4-picture-grid">4-Picture Grid</option>
                    <option value="masonry">Masonry</option>
                    <option value="carousel">Carousel</option>
                    <option value="slideshow">Auto Slideshow</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-semibold">Display / Featured Order</span>
                  <input type="number" value={editingGallerySection.featuredOrder ?? editingGallerySection.displayOrder ?? 10} onChange={e => { const val = Number(e.target.value) || 0; setEditingGallerySection(prev => ({ ...prev, displayOrder: val, featuredOrder: val })); }}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500" />
                </label>
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input type="checkbox" checked={editingGallerySection.featured === true} onChange={e => setEditingGallerySection(prev => ({ ...prev, featured: e.target.checked }))}
                  className="w-4 h-4 accent-blue-500 cursor-pointer" />
                <span className="text-xs text-slate-200 font-semibold">Feature this album prominently on the homepage showcase</span>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-slate-300 font-semibold">Description</span>
                <textarea rows={3} value={editingGallerySection.description || ''} onChange={e => setEditingGallerySection(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500" placeholder="Describe this album..." />
              </label>

              <div className="space-y-2">
                <span className="text-xs text-slate-300 font-semibold">Album cover image</span>
                {editingGallerySection.coverImage && <img src={getSafeGalleryImageUrl(editingGallerySection.coverImage)} alt="Album cover preview" className="w-full max-h-48 object-cover rounded-xl border border-slate-700" onError={handleImageErrorFallback} />}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input value={editingGallerySection.coverImage || ''} onChange={e => setEditingGallerySection(prev => ({ ...prev, coverImage: e.target.value }))}
                    className="min-w-0 flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-rose-500" placeholder="Paste cover image URL (optional)" />
                  <label className="shrink-0 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer text-center">
                    {isUploadingModalImages ? 'Uploading...' : 'Upload cover'}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={isUploadingModalImages}
                      onChange={e => handleAdminUploadFile(e, 'cover')} />
                  </label>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div><h4 className="text-white text-sm font-bold">Album pictures</h4>
                    <p className="text-slate-400 text-xs">Select multiple images. New album images are saved with the album.</p></div>
                  <label className="shrink-0 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer">
                    <Upload className="inline w-3.5 h-3.5 mr-1" /> Add pictures
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="hidden" disabled={isUploadingModalImages}
                      onChange={handleUploadPicturesToSectionModal} />
                  </label>
                </div>
                {isUploadingModalImages && <p className="text-amber-300 text-xs">Uploading and processing images…</p>}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {galleryImages.filter(img => img.sectionId === editingGallerySection.id).map(img => (
                    <div key={img.id} className="relative rounded-xl overflow-hidden border border-slate-700">
                      <img src={getSafeGalleryImageUrl(img.thumbnailUrl || img.imageUrl)} alt={img.caption || img.originalFilename || 'Album picture'} className="w-full h-28 object-cover" onError={handleImageErrorFallback} />
                      <button type="button" onClick={() => handleDeleteGalleryImageBtn(img.id)} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white hover:bg-rose-600" title="Delete picture"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                  {stagedModalImages.map((img, index) => (
                    <div key={`staged-${index}`} className="relative rounded-xl overflow-hidden border border-emerald-700">
                      <img src={img.imageUrl} alt={img.originalFilename || 'New album picture'} className="w-full h-28 object-cover" />
                      <span className="absolute bottom-1 left-1 rounded bg-emerald-700 px-2 py-0.5 text-[10px] text-white">New</span>
                      <button type="button" onClick={() => setStagedModalImages(prev => prev.filter((_, i) => i !== index))} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white hover:bg-rose-600" title="Remove picture"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 flex flex-col-reverse sm:flex-row justify-end gap-2 p-4 sm:p-5 bg-slate-900/95 backdrop-blur border-t border-slate-800">
              <button type="button" onClick={() => { setIsGallerySectionModalOpen(false); setEditingGallerySection(null); setStagedModalImages([]); }}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Cancel</button>
              <button type="submit" disabled={isUploadingModalImages}
                className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold">
                <Save className="inline w-4 h-4 mr-1" /> {editingGallerySection.id ? 'Save Album Changes' : 'Create Album'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unified AI Blog Automation Studio Modal */}
      <AiBlogGeneratorModal
        isOpen={isAiGeneratorModalOpen}
        onClose={() => setIsAiGeneratorModalOpen(false)}
        posts={posts}
        initialTab={aiGeneratorInitialTab}
        onPostsChanged={async () => {
          await reloadAllAdminData();
          await loadManagedCategories();
        }}
      />
      </div>
    </div>
  );
};
