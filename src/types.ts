/**
 * TypeScript Type Definitions for TonyGists Media & Tech Hub
 */

export interface BlogPost {
  id: string; // Document ID / path key
  title: string;
  content: string; // Supports rich HTML / Blogspot content
  summary: string;
  category: string;
  tags: string[];
  authorName: string;
  authorEmail: string;
  imageUrl: string;
  imageAlt?: string;
  subtitle?: string;
  awardTitle?: string;
  awardYear?: string;
  awardLocation?: string;
  awardPlatform?: string;
  awardOfficialUrl?: string;
  isComplianceDocument?: boolean;
  publishedAt: any; // Firestore Timestamp or Date
  createdAt?: any;
  updatedAt: any;
  views?: number;
  viewCount?: number; // Public persistent view count integer
  viewsToday?: number; // Daily view count tracking
  lastViewedAt?: any; // Timestamp of latest view
  commentCount?: number; // Public persistent dynamic comment count integer
  legacyCommentCount?: number; // Optional admin configured public/starter comment count
  approvedCommentsCount?: number;
  lastCommentedAt?: any; // Timestamp of latest comment
  slug: string; // SEO friendly URL string
  bloggerId?: string; // Original blogger entry ID if imported
  bloggerUrl?: string; // Verified specific Blogger article URL (never bare homepage)
  originalUrl?: string; // Original URL link to Blogger article
  originalSourceUrl?: string;
  publicPath?: string; // Canonical TonyGists relative path (/blog/<slug>)
  publicUrl?: string; // Canonical TonyGists full URL (https://www.tonygists.name.ng/blog/<slug>)
  canonicalUrl?: string; // SEO canonical URL
  publishingDestination?: 'tonygists' | 'blogger'; // Where this post is published
  source?: string; // 'native' | 'blogger' | etc.
  scheduledAt?: string; // ISO UTC timestamp when a scheduled post should go live
  published?: boolean; // Whether post is publicly visible on Tonygists
  isBloggerImport?: boolean; // Whether post was imported from Blogger
  isBloggerPost?: boolean; // Whether post is genuinely Blogger-hosted/imported
  lastSyncedAt?: string; // Last timestamp when post was synced from Blogger
  seoTitle?: string;
  seoDescription?: string;
  metaTitle?: string;
  metaDescription?: string;
  seoKeywords?: string;
  language?: string;
  aiGenerated?: boolean;
  aiProvider?: string;
  aiSettingsUsed?: Partial<GenerationJobSettings>;
  customTopic?: string;
  featuredImage?: string;
  featuredImageSuggestion?: string;
  suggestedImageKeywords?: string[];
  excerpt?: string;
  genuineViews?: number;
  dailyViews?: number;
  weeklyViews?: number;
  monthlyViews?: number;
  allTimeViews?: number;
  manualAdjustment?: number;
  isManuallyAdjusted?: boolean;
  viewAdjustmentReason?: string;
  trafficSources?: TrafficSourceBreakdown;
  status?: 'draft' | 'published' | 'scheduled' | 'deleted' | 'unpublished';
  readingTime?: string;
  parentPostId?: string; // ID of parent post if this is a sub-article
  childPostIds?: string[]; // IDs of child sub-articles if this is a series container
  isFeatured?: boolean;
  isPopular?: boolean;
  isTrending?: boolean;
  socialSync?: {
    fb_tonygists?: { success: boolean; url?: string; timestamp?: string; error?: string };
    fb_tonygists1?: { success: boolean; url?: string; timestamp?: string; error?: string };
    fb_tonygists2?: { success: boolean; url?: string; timestamp?: string; error?: string };
    ig_tonygists?: { success: boolean; url?: string; timestamp?: string; error?: string };
    tw_tonygists1?: { success: boolean; url?: string; timestamp?: string; error?: string };
  };
}

export interface SiteUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'super_admin' | 'admin' | 'user';
  createdAt: any;
  updatedAt: any;
  status: 'active' | 'suspended' | 'blocked';
  phone?: string;
  location?: string;
}

export interface CommentReply {
  id: string;
  commentId: string;
  postId: string;
  userId?: string;
  authorName: string;
  authorEmail?: string;
  authorPhotoUrl?: string;
  isAdminReply: boolean;
  isEditorialReply?: boolean;
  isVerifiedUser?: boolean;
  isAiDrafted?: boolean;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

export type AvatarDesignVariant =
  | 'monogram-prism'
  | 'geometric-rings'
  | 'duo-split'
  | 'orbital-grid'
  | 'horizon-wave'
  | 'layered-hex';

export interface EditorialPersona {
  id: string;
  displayName: string;
  avatarId: string;
  avatarDesign: AvatarDesignVariant;
  primaryColor: string;
  secondaryColor: string;
  textColor?: string;
  toneStyle?: 'analytical' | 'practical' | 'founder' | 'curious' | 'community';
  enabled: boolean;
  isCustom?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  postId: string;
  postSlug: string;
  userId?: string;
  authorName: string;
  authorEmail: string;
  authorPhotoUrl?: string;
  authorType?: 'visitor' | 'editorial' | 'admin';
  entryType?: 'editorial_discussion_starter' | 'visitor_comment';
  personaId?: string;
  avatarRef?: string;
  avatarDesign?: AvatarDesignVariant;
  avatarColors?: [string, string];
  isEditorialStarter?: boolean;
  isVerifiedUser?: boolean;
  starterTopic?: string;
  content: string;
  publishedAt: any;
  updatedAt?: any;
  isApproved: boolean;
  status?: 'published' | 'approved' | 'pending' | 'rejected' | 'deleted' | 'moderated' | 'hidden' | 'spam';
  parentCommentId?: string;
  isSample?: boolean;
  isDemo?: boolean;
  seedVersion?: string;
  spamScore?: number;
  spamReasons?: string[];
  isSpam?: boolean;
  moderationNotes?: string;
  aiSuggestedReply?: string;
  isReadByAdmin?: boolean;
  replies?: CommentReply[];
}

export interface TechService {
  id: string;
  title: string;
  description: string;
  features: string[];
  price: string; // Formatted price text, e.g. "₦50,000" or "Get a Quote"
  imageKey: string; // Lucide icon key or descriptive standard vector name
  slug: string;
  screenshots?: string[]; // Preview screenshots / image URLs
  videoUrls?: string[];  // Preview demonstration video URLs
}

export interface TechProduct {
  id: string;
  title: string;
  description: string;
  features: string[];
  screenshots: string[]; // List of visual mockup URLs
  price: string; // Formatted price, e.g. "₦200,000"
  numericPrice: number; // For calculations if required
  demoUrl: string; // External or in-site live demo Link
  downloadUrl: string; // Secure file URL for purchasers
  imageKey: string;
  slug: string;
  videoUrls?: string[];  // Preview demonstration video URLs
}

export interface PortfolioItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  clientName: string;
  completionDate: string; // Proper ISO or YYYY-MM-DD date string
  featuredImageUrl: string;
  shortDescription: string;
  additionalImages?: string[]; // Multiple showcase images for the case study
  testimonialQuote?: string;
  caseStudyContent?: string; // Deep Markdown or formatted plain text case study
  published: boolean;
  featured?: boolean;
  displayOrder?: number;
  createdAt?: any;
  updatedAt?: any;

  // Backward compatibility fields:
  description?: string;
  imageUrl?: string;
  testimonial?: string;
  caseStudy?: string;
  images?: string[];
}

export interface Order {
  id: string;
  userId: string; // Client Google uid
  userEmail: string;
  productId: string;
  productTitle: string;
  price: string;
  numericPrice?: number;
  expectedAmountKobo?: number;
  currency?: string;
  paymentReference?: string;
  gateway?: 'paystack' | 'manual';
  paystackTransactionId?: string;
  paystackChannel?: string;
  paystackStatus?: string;
  paymentStatus: 'pending' | 'completed' | 'failed';
  purchasedAt: any;
  paidAt?: any;
  updatedAt?: any;
  downloadUrl?: string; // Assigned resource link after activation
}

export interface Inquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  serviceRequested?: string;
  subject: string;
  message: string;
  submittedAt: any;
  status: 'pending' | 'contacted' | 'resolved';
}

export interface AdPlacement {
  id: string;
  slot: 'header' | 'sidebar' | 'footer' | 'inline';
  title: string;
  imageUrl: string;
  targetUrl: string;
  isActive: boolean;
}

export interface SubscriberCategoryPreferences {
  allUpdates: boolean;
  blogPosts: boolean;
  newPages: boolean;
  newContent: boolean;
  portfolio: boolean;
  announcements: boolean;
  specialUpdates: boolean;
}

export interface Subscriber {
  id: string;
  email: string;
  name?: string;
  subscribedAt: any;
  createdAt?: any;
  subscribed?: boolean;
  status?: 'active' | 'unsubscribed' | 'deleted';
  preferences?: SubscriberCategoryPreferences;
  unsubscribeToken?: string;
  lastEmailSentAt?: any;
  unsubscribedAt?: any;
  resubscribedAt?: any;
  updatedAt?: any;
}

export interface NewsletterEvent {
  id: string;
  contentId: string;
  contentType: 'blog' | 'page' | 'portfolio' | 'content' | 'announcement' | 'custom';
  subscriberId: string;
  email: string;
  sentAt: any;
  status: 'sent' | 'delivered' | 'failed';
  subject?: string;
  error?: string;
}

export interface AboutMember {
  id: string;
  name: string;
  role: string;
  bio: string;
  avatar: string; // Dynamic post image url
  skills?: string[];
  socialLinks?: {
    linkedin?: string;
    twitter?: string;
    email?: string;
    github?: string;
    website?: string;
  };
  displayOrder?: number;
  published?: boolean;
}

export interface SiteSettings {
  id: string;
  heroTitle: string;
  heroSubtitle: string;
  contactPhone: string;
  contactEmail: string;
  whatsappNumber: string;
  
  // Custom Post Template for Blog Posts
  postTemplate?: string;
  
  // Custom About Us texts
  aboutMission?: string;
  aboutVision?: string;
  aboutEstablishedYear?: string;
  aboutEstablishedDesc?: string;
  aboutLicensesCount?: string;
  aboutLicensesDesc?: string;
  aboutHeroTitle?: string;
  aboutHeroSubtitle?: string;
  aboutWhoWeAreTitle?: string;
  aboutWhoWeAreText?: string;
  aboutSystemsCardTitle?: string;
  aboutSystemsCardText?: string;
  
  // Custom Applications Directory header texts
  applicationsDirectoryTitle?: string;
  applicationsDirectorySubtitle?: string;
  
  // Custom contact addresses (Contact Us Section)
  contactAddress?: string;
  contactBranches?: string;
  aboutPhoto?: string;
  aboutImage?: string;
  contactPhoto?: string;
  contactImage?: string;

  // Google Analytics Synchronization
  googleAnalyticsId?: string;
  googleAnalyticsActive?: boolean;

  // Google AdSense Pre-Approval Gate (false until publisher account approved)
  adsEnabled?: boolean;

  // Smart Test Hub Page Status (Online / Offline control)
  smartTestHubOnline?: boolean;

  // Site Identity, Branding, SEO, AdSense & Operations
  siteTitle?: string;
  siteDescription?: string;
  logoUrl?: string;
  faviconUrl?: string;
  footerCopyrightText?: string;
  adsenseClientId?: string;
  maintenanceMode?: boolean;
  globalSeoTitle?: string;
  globalSeoDescription?: string;
  globalSeoKeywords?: string;
  globalOgImageUrl?: string;
  updatedAt?: string;

  // Social Auto-Syndication Configurations
  socialFbPageId1?: string;
  socialFbPageToken1?: string;
  socialFbPageId2?: string;
  socialFbPageToken2?: string;
  socialFbPageId3?: string;
  socialFbPageToken3?: string;
  socialIgUserId?: string;
  socialIgToken?: string;
  socialTwitterToken?: string;
  socialLiveModeActive?: boolean;

  // Public Social Profile Handles & Connect Links
  socialFacebookUrl?: string;
  socialTwitterUrl?: string;
  socialLinkedinUrl?: string;
  socialYoutubeUrl?: string;
  socialWhatsappUrl?: string;
  socialInstagramUrl?: string;
  socialTikTokUrl?: string;
  socialTelegramUrl?: string;
  socialThreadsUrl?: string;
  socialGithubUrl?: string;
  socialDiscordUrl?: string;
  socialWebsiteUrl?: string;
  presetSocialMeta?: Record<string, {
    icon?: string;
    active?: boolean;
    platform?: string;
  }>;
  customSocialLinks?: Array<{
    id: string;
    platform: string;
    label: string;
    url: string;
    icon?: string;
    active?: boolean;
  }>;

  // Donations / Payment Settings
  donationPageEnabled?: boolean;
  donationPageTitle?: string;
  donationHeroTitle?: string;
  donationHeroSubtitle?: string;
  donationIntroText?: string;
  donationSupportText?: string;
  donationInstructions?: string;
  donationSectionHeading?: string;
  donationThankYouMessage?: string;
  donationPaypalEmail?: string;
  donationPaypalUrl?: string;
  donationPaystackUrl?: string;
  donationPaypalButtonLabel?: string;
  donationPaystackButtonLabel?: string;
  
  // Homepage CTA Controls
  donationShowHomepageCta?: boolean;
  donationHomepageCtaText?: string;
  donationHomepageCtaSubtitle?: string;
  donationHomepageCtaButtonText?: string;
  donationHomepageCtaDestination?: string;
  donationHomepageCtaOpenInNewTab?: boolean;
  donationHomepageCtaPosition?: 'top' | 'middle' | 'bottom';

  // Navigation & Placement Controls
  donationShowInNav?: boolean;
  donationShowInFooter?: boolean;
  donationShowInMobileNav?: boolean;
  donationNavLabel?: string;
  donationNavOrder?: number;
  donationOpenInNewTab?: boolean;

  // SEO & Social Meta
  donationSeoTitle?: string;
  donationSeoDescription?: string;
  donationCanonicalUrl?: string;
  donationSocialImage?: string;
}

export interface PaymentOption {
  id: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  email?: string;
  paymentUrl?: string;
  url?: string;
  buttonText?: string;
  buttonLabel?: string;
  badgeText?: string;
  icon: string; // 'credit-card' | 'paypal' | 'globe' | 'bank' | 'wallet' | 'shield' | 'heart' | 'qr-code' | 'building' | 'dollar-sign'
  countryOrRegion?: string;
  displayOrder?: number;
  order?: number;
  isActive: boolean;
  showOnHomepage: boolean;
  showOnHomepageCta?: boolean;
  showOnDonationsPage: boolean;
  showInNav: boolean;
  showInFooter: boolean;
  openInNewTab: boolean;
  instructions?: string;
  features?: string[];
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string | null;
  createdAt?: any;
  createdBy?: string;
  updatedAt?: any;
  updatedBy?: string;
}

export interface PaymentAuditLog {
  id: string;
  action: string;
  performedBy?: string;
  performedByName?: string;
  adminEmail?: string;
  timestamp: string;
  itemAffected?: string;
  targetName?: string;
  targetId?: string;
  details?: string;
}

export interface HtmlSnippetVersionSnapshot {
  version: number;
  title: string;
  code: string;
  placement: 'head' | 'body_start' | 'body_end' | 'sidebar' | 'footer';
  isActive: boolean;
  savedAt: string;
  savedBy?: string;
}

export interface CustomHtmlSnippet {
  id: string;
  title: string;
  code: string;
  placement: 'head' | 'body_start' | 'body_end' | 'sidebar' | 'footer';
  isActive: boolean;
  enabled?: boolean;
  version?: number;
  previousCode?: string;
  previousTitle?: string;
  previousPlacement?: 'head' | 'body_start' | 'body_end' | 'sidebar' | 'footer';
  previousUpdatedAt?: string;
  previousVersions?: HtmlSnippetVersionSnapshot[];
  updatedBy?: string;
  contentLength?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface Certification {
  id: string;
  title: string;
  issuer: string;
  date: string;
  credentialId: string;
  description: string;
  skills: string[];
  verificationUrl: string;
  featured: boolean;
  securityHash: string;
}

export interface ContactHub {
  id: string;
  initials: string;
  title: string;
  subtitle: string;
  description: string;
  phone: string;
  email: string;
  facebookUrl?: string;
  twitterUrl?: string;
  linkedinUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
  whatsappUrl?: string;
  tiktokUrl?: string;
  telegramUrl?: string;
  threadsUrl?: string;
  githubUrl?: string;
  discordUrl?: string;
  websiteUrl?: string;
  customSocialLinks?: Array<{
    id: string;
    platform: string;
    label: string;
    url: string;
    active?: boolean;
  }>;
  socialLinks?: {
    facebook?: string;
    twitter?: string;
    linkedin?: string;
    youtube?: string;
    instagram?: string;
    whatsapp?: string;
    tiktok?: string;
    telegram?: string;
    threads?: string;
    github?: string;
    discord?: string;
    website?: string;
  };
}

export interface Testimonial {
  id: string;
  quote: string;
  authorName: string;
  role: string;
  company: string;
  rating: number;
  avatarUrl?: string; // Client profile photo url
  featured: boolean;
  createdAt: any;
  name?: string;
  content?: string;
}

export interface DownloadItem {
  id: string;
  title: string;
  description: string;
  downloadUrl: string;
  category: string;
  fileSize: string;
  downloadsCount: number;
  featured: boolean;
  createdAt: any;
  appId?: string;
  packageName?: string;
}

export interface UploadedDocFile {
  name: string;
  size: number;
  type: string;
  url: string;
  verified?: boolean;
  verificationNote?: string;
}

export type AdvertCategory = 
  | 'Business'
  | 'Education'
  | 'Real Estate'
  | 'Fashion'
  | 'Technology'
  | 'Event'
  | 'Job Vacancy'
  | 'Product Promotion'
  | 'Other';

export type AdvertPlacement = 
  | 'Homepage Banner'
  | 'Blog Sidebar'
  | 'Blog Post Inline Advert'
  | 'Header Advert'
  | 'Footer Advert'
  | 'Pop-up Advert'
  | 'Video Advert'
  | 'Sponsored Post'
  | 'Social Media Promotion'
  | 'Email Newsletter Advert';

export type AdvertPackage = 
  | 'Basic Package'
  | 'Standard Package'
  | 'Premium Package'
  | 'Sponsored Post Package'
  | 'Custom Package';

export type AdvertApprovalStatus = 
  | 'Pending'
  | 'Under Review'
  | 'Changes Requested'
  | 'Approved'
  | 'Rejected'
  | 'Scheduled'
  | 'Running'
  | 'Completed'
  | 'Cancelled';

export type AdvertPaymentStatus = 
  | 'Unpaid'
  | 'Awaiting Confirmation'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export interface AdvertStatusHistory {
  status: AdvertApprovalStatus | string;
  timestamp: string;
  note: string;
}

export interface AdvertisementBooking {
  id: string;
  bookingId: string; // e.g. TGT-ADV-2026-000001
  userId?: string;
  // Advertiser Information
  advertiserName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  businessName?: string;
  website?: string;
  // Advertisement Details
  advertTitle: string;
  advertCategory: AdvertCategory | string;
  advertDescription: string;
  targetAudience?: string;
  startDate: string;
  endDate: string;
  // Placements & Package
  placements: AdvertPlacement[] | string[];
  package: AdvertPackage | string;
  price: number;
  // Media Upload
  uploadedMedia?: UploadedDocFile[];
  // Payment Section
  paymentMethod?: 'Paystack' | 'Bank Transfer' | string;
  paymentReference?: string;
  paymentStatus: AdvertPaymentStatus;
  // Special Instructions & Statuses
  specialInstructions?: string;
  preferredSize?: string;
  preferredTime?: string;
  approvalStatus: AdvertApprovalStatus;
  statusHistory: AdvertStatusHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  sortCode?: string;
  swiftCode?: string;
  bankCode?: string;
  instructions?: string;
  isActive: boolean;
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface InfoPage {
  id: string;
  title: string;
  content: string;
  lastUpdated: string;
  iconName?: string;
  category?: string;
  slug?: string;
  published?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

// ------------------------------------------------------------------
// Tonygists Forms Enterprise Types Definition
// ------------------------------------------------------------------

export type FormQuestionType = 
  | 'short_text'
  | 'paragraph'
  | 'email'
  | 'phone'
  | 'number'
  | 'address'
  | 'website'
  | 'date'
  | 'time'
  | 'datetime'
  | 'multiple_choice'
  | 'checkboxes'
  | 'dropdown'
  | 'rating'
  | 'linear_scale'
  | 'file_upload'
  | 'passport_photo'
  | 'camera_capture'
  | 'gallery_upload'
  | 'signature'
  | 'image_upload'
  | 'video_upload'
  | 'audio_upload'
  | 'pdf_upload'
  | 'rich_text'
  | 'section'
  | 'page_break'
  | 'terms_checkbox';

export interface FormQuestionOption {
  id: string;
  label: string;
  value?: string;
}

export interface ConditionalRule {
  targetQuestionId: string;
  condition: 'equals' | 'not_equals' | 'contains' | 'is_not_empty';
  expectedValue: string;
  action: 'show' | 'hide' | 'skip_to';
  skipToQuestionId?: string;
}

export interface QuestionValidation {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  customErrorMsg?: string;
}

export interface FormQuestion {
  id: string;
  type: FormQuestionType;
  title: string;
  description?: string;
  required: boolean;
  options?: FormQuestionOption[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  placeholder?: string;
  maxFileSizeMb?: number;
  allowedFileExtensions?: string[];
  termsText?: string;
  richTextContent?: string;
  sectionTitle?: string;
  sectionDescription?: string;
  conditionalRules?: ConditionalRule[];
  validation?: QuestionValidation;
}

export interface FormTheme {
  headerColor: string;
  backgroundColor: string;
  headerBannerUrl?: string;
  fontFamily?: string;
  accentColor?: string;
  isDarkMode?: boolean;
}

export type FormCategory = 
  | 'Education'
  | 'Employment'
  | 'Business'
  | 'Healthcare'
  | 'Church'
  | 'Events'
  | 'Finance'
  | 'Government'
  | 'Real Estate'
  | 'Travel'
  | 'Technology'
  | 'Research'
  | 'Marketing'
  | 'Customer Feedback'
  | 'Legal'
  | 'Personal';

export interface TonygistsForm {
  id: string;
  title: string;
  description: string;
  category?: FormCategory | string;
  questions: FormQuestion[];
  theme: FormTheme;
  isAcceptingResponses: boolean;
  collectEmail: boolean;
  sendRespondentCopy?: boolean;
  limitOneResponsePerUser?: boolean;
  confirmationMessage: string;
  createdAt: string | number;
  updatedAt: string | number;
  responseCount: number;
  viewsCount?: number;
  ownerUid?: string;
  ownerEmail?: string;
  isPublished: boolean;
  status?: 'draft' | 'published' | 'archived' | 'deleted';
  isFavorite?: boolean;
  tags?: string[];
  emailNotificationsEnabled?: boolean;
  notificationEmails?: string[];
  isTemplate?: boolean;
  templateCategory?: FormCategory | string;
}

export interface FormResponseEntry {
  id: string;
  submissionId: string;
  formId: string;
  submittedAt: string | number;
  answers: Record<string, any>;
  responderEmail?: string;
  browser?: string;
  device?: string;
  operatingSystem?: string;
  ipAddress?: string;
  country?: string;
  isRead?: boolean;
  isStarred?: boolean;
  isArchived?: boolean;
  isDeleted?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'super_admin' | 'user';
  createdAt: string;
  lastLoginAt: string;
  twoFactorEnabled?: boolean;
  emailVerified?: boolean;
}

export interface EmailDeliveryLog {
  id: string;
  submissionId: string;
  formId: string;
  recipientEmail: string;
  type: 'admin_notification' | 'respondent_copy';
  status: 'delivered' | 'failed' | 'queued';
  sentAt: string;
  errorMessage?: string;
  retryCount?: number;
}

export interface AuditLogEntry {
  id: string;
  userEmail: string;
  action: string;
  details: string;
  timestamp: string;
  ipAddress?: string;
}

export type FormTemplate = TonygistsForm;

export interface EmailNotificationLog {
  id: string;
  recipientEmail: string;
  subject?: string;
  sentAt: string;
  status: 'sent' | 'delivered' | 'failed' | 'queued';
  errorMessage?: string;
}

export interface AdminSystemStats {
  totalRegisteredUsers?: number;
  totalUsers?: number;
  totalForms: number;
  totalResponses: number;
  activeUsersCount?: number;
  activeFormCount?: number;
  systemStatus?: string;
  onlineUsersCount?: number;
  newUsersToday?: number;
  formsCreatedToday?: number;
  responsesToday?: number;
  weeklyResponses?: number;
  monthlyResponses?: number;
  deletedFormsCount?: number;
  deletedUsersCount?: number;
  storageUsageMb?: number;
  failedEmailCount: number;
  systemHealthStatus?: 'Optimal' | 'Degraded' | 'Maintenance';
  databaseHealthStatus?: 'Connected' | 'Slow' | 'Error';
}

export interface AppStoreItem {
  id: string;
  name: string;
  packageName: string;
  developer: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  version: string;
  apkSize: string;
  minAndroidVersion: string;
  downloadUrl: string;
  iconUrl: string;
  screenshots: string[];
  isPublished: boolean;
  isDeleted: boolean; // soft delete
  isFeatured: boolean;
  isTrending: boolean;
  downloadsCount: number;
  starRating?: number;
  changelog?: string;
  versionHistory?: { version: string; publishedAt: string; changelog: string }[];
  createdAt: any;
  updatedAt: any;
}

export interface SitePage {
  pageId: string;
  pageName: string;
  title?: string;
  slug: string;
  description: string;
  pageType?: 'external' | 'linked' | 'standard' | 'custom' | 'system' | 'service' | string;
  externalUrl?: string;
  buttonText?: string;
  featuredImage?: string;
  bannerImageUrl?: string;
  openInNewTab?: boolean;
  showOnHomepage?: boolean;
  showInNav?: boolean;
  showInFooter?: boolean;
  iframeEnabled?: boolean;
  enableIframe?: boolean;
  published: boolean;
  content?: string;
  features?: string[];
  subtitle?: string;
  ctaText?: string;
  downloadUrl?: string;
  downloadVersion?: string;
  downloadSize?: string;
  downloadPlatform?: string;
  downloadStatus?: 'active' | 'inactive' | 'coming_soon' | 'request_only' | string;
  downloadLastUpdated?: string;
  displayOrder?: number;
  customSections?: PageCustomSection[];
  updatedAt?: any;
  updatedBy?: string;
  createdAt?: any;
}

export interface PageCustomSection {
  id: string;
  title: string;
  subtitle?: string;
  content: string; // rich text or markdown write-up
  iconName?: string;
  badge?: string;
  displayOrder?: number;
  isHighlighted?: boolean;
}

export interface CommunityGuidelineSection {
  id: string;
  num: string | number;
  title: string;
  iconName?: string;
  summary?: string;
  content: string; // detailed write-up
  bullets?: string[];
  displayOrder?: number;
  isHighlighted?: boolean;
  updatedAt?: any;
}

export interface PageAuditLog {
  id: string;
  pageId: string;
  pageName: string;
  action: 'Published' | 'Unpublished' | 'Created' | 'Updated' | 'Deleted' | string;
  adminEmail: string;
  timestamp: any;
}

export interface GallerySection {
  id: string;
  title: string;
  slug: string;
  description?: string;
  category?: string;
  coverImage?: string;
  displayStyle: 'grid' | 'carousel' | '4-picture-grid' | 'masonry' | 'single-image' | 'slideshow';
  displayOrder: number;
  featured?: boolean;
  featuredOrder?: number;
  imageCount?: number;
  status: 'published' | 'draft';
  createdBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface GalleryImage {
  id: string;
  sectionId: string;
  imageUrl: string;
  thumbnailUrl?: string;
  originalFilename?: string;
  caption?: string;
  description?: string;
  altText?: string;
  category?: string;
  displayOrder: number;
  featured?: boolean;
  published?: boolean;
  status: 'pending' | 'approved' | 'rejected';
  uploadedBy?: string;
  uploadedByEmail?: string;
  createdAt: any;
  updatedAt: any;
}

export interface GalleryUploadSettings {
  id: string;
  userUploadsEnabled: boolean;
  moderationRequired: boolean;
  homepageMaxAlbums?: number;
  homepageMaxPictures?: number;
  showOnlyFeaturedAlbumsOnHomepage?: boolean;
  showOnlyFeaturedPicturesOnHomepage?: boolean;
  updatedAt: any;
}

export interface GenerationJobItem {
  index: number;
  topic: string;
  status: 'pending' | 'generating' | 'retrying' | 'completed' | 'failed' | 'skipped' | 'cancelled';
  attempts: number;
  postId?: string;
  postTitle?: string;
  postSlug?: string;
  category?: string;
  error?: string;
  savedAt?: string;
  lastAttemptAt?: string;
}

export interface GenerationJobLog {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'warn' | 'error';
  itemIndex?: number;
}

export interface GenerationJobSettings {
  count: number;
  category?: string;
  autoDetectCategory?: boolean;
  language?: string;
  length?: 'short' | 'medium' | 'long';
  wordCountTarget?: number;
  style?: 'journalistic' | 'analytical' | 'conversational' | 'tutorial' | 'newsroom' | 'executive' | 'breaking-brief';
  targetAudience?: string;
  seoLevel?: 'standard' | 'advanced' | 'maximum';
  topics?: string[];
  customInstruction?: string;
  saveAsDraft?: boolean;
  strictCustomTopic?: boolean;
  scheduledAt?: string;
}

export interface GenerationJob {
  jobId: string;
  status: 'idle' | 'running' | 'paused' | 'cancelled' | 'completed' | 'failed';
  total: number;
  completed: number;
  failed: number;
  retrying: number;
  skipped: number;
  current: number;
  currentTitle: string;
  currentAttempt: number;
  currentStatus?: 'generating' | 'retrying' | 'saving' | 'completed' | 'idle';
  startTime: string;
  updatedTime: string;
  endTime?: string;
  errorMessage?: string;
  createdByUid?: string;
  createdByEmail?: string;
  createdByRole?: 'super_admin' | 'admin' | 'user' | string;
  settings?: GenerationJobSettings;
  saveAsDraft?: boolean;
  items: GenerationJobItem[];
  logs: GenerationJobLog[];
}

// ------------------------------------------------------------------
// Global Reader Activity & Live Visitor Monitoring Types
// ------------------------------------------------------------------

export interface VisitorSession {
  id: string; // Unique session ID (e.g. tg_sess_...)
  ipAddress: string; // Client IP (e.g. 102.89.45.12)
  country: string; // e.g. Nigeria, Australia, United States, Japan
  countryCode: string; // e.g. NG, AU, US, JP, GB
  countryFlag: string; // e.g. 🇳🇬, 🇦🇺, 🇺🇸, 🇯🇵, 🇬🇧
  city: string; // e.g. Lagos, Sydney, Tokyo, London
  region: string; // e.g. Lagos State, New South Wales, England
  timezone?: string; // e.g. Africa/Lagos, Australia/Sydney, America/New_York
  device: string; // 'Android' | 'iPhone' | 'iPad' | 'Windows PC' | 'Mac' | 'Linux' | 'Mobile' | 'Tablet' | 'Desktop'
  deviceCategory?: 'mobile' | 'tablet' | 'desktop';
  operatingSystem: string; // e.g. Android 14, iOS 17, Windows 11, macOS, Linux
  browser: string; // e.g. Chrome, Safari, Firefox, Edge, Opera, Samsung Internet
  userAgent: string;
  currentPage: string; // e.g. '/', '/blog', '/donations-payment'
  pageTitle?: string;
  referrer: string; // e.g. 'Direct', 'Google', 'Facebook', 'Twitter', 'https://...'
  firstVisitAt: string; // ISO string
  lastActiveAt: string; // ISO string
  isOnline: boolean; // Computed or stored flag (active in last 3 minutes)
  sessionDurationSeconds?: number;
  pageViews?: number;
  latitude?: number;
  longitude?: number;
  isp?: string;
}

export interface VisitorCountrySummary {
  country: string;
  countryCode: string;
  countryFlag: string;
  totalVisitors: number;
  onlineVisitors: number;
  percentage: number;
}

export interface VisitorPageSummary {
  path: string;
  title: string;
  views: number;
  activeNow: number;
}

export interface VisitorActivitySummary {
  totalVisitorsToday: number;
  visitorsOnlineNow: number;
  visitorsThisWeek: number;
  visitorsThisMonth: number;
  totalSessionsRecorded: number;
  countriesVisiting: VisitorCountrySummary[];
  mostVisitedPages: VisitorPageSummary[];
  deviceBreakdown: {
    mobile: number;
    desktop: number;
    tablet: number;
  };
}

// ------------------------------------------------------------------
// Tonygists Copyright Registration & Certificate Management Types
// ------------------------------------------------------------------

export type CopyrightWorkType = 
  | 'Music' 
  | 'Video' 
  | 'Film' 
  | 'Photograph' 
  | 'Artwork' 
  | 'Software' 
  | 'Website' 
  | 'Book' 
  | 'Article' 
  | 'Logo' 
  | 'Graphic Design' 
  | 'Sound Recording' 
  | 'Other';

export type CopyrightDocumentStatus = 
  | 'Active' 
  | 'Pending Verification' 
  | 'Official Registration Supplied' 
  | 'Superseded' 
  | 'Revoked' 
  | 'Archived';

export interface CopyrightIntendedFor {
  fullName: string;
  email: string;
  phone?: string;
  country?: string;
  address?: string;
  roleRelationship?: string; // e.g. Copyright Owner, Licensee, Legal Representative, Publisher, Content Creator, Author, Production Studio
}

export interface CopyrightOfficialRegistration {
  hasOfficialRegistration: boolean;
  competentAuthority?: string; // e.g. Nigerian Copyright Commission (NCC), U.S. Copyright Office (USCO), UK Intellectual Property Office (UKIPO), WIPO
  officialRegistrationNumber?: string;
  registrationDate?: string;
  officialCertificateReference?: string;
  officialVerificationUrl?: string;
  jurisdiction?: string;
  officialCertificateFileUrl?: string;
  officialCertificateFileName?: string;
}

export interface CopyrightEvidenceItem {
  id: string;
  title: string;
  type: 'contract' | 'source_file' | 'screenshot' | 'official_certificate' | 'receipt' | 'publication_record' | 'licensing' | 'url' | 'other';
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  externalUrl?: string;
  description?: string;
  uploadedAt: string;
}

export interface CopyrightVersionHistory {
  version: number;
  createdAt: string;
  createdByEmail: string;
  changeSummary: string;
  documentHash: string; // SHA-256 integrity checksum
  snapshotData: Partial<CopyrightRecord>;
}

export interface CopyrightAuditLog {
  id: string;
  documentNumber: string;
  action: 'created' | 'updated' | 'version_incremented' | 'status_changed' | 'revoked' | 'archived' | 'pdf_downloaded' | 'printed' | 'email_sent' | 'verified_scanned' | 'link_clicked' | 'qr_scanned';
  timestamp: string;
  performedByEmail: string;
  ipAddress?: string;
  device?: string;
  browser?: string;
  os?: string;
  location?: string;
  userAgent?: string;
  referrer?: string;
  details?: string;
  recipientEmail?: string;
}

export interface CopyrightRecord {
  id: string; // Firestore document ID
  documentNumber: string; // Sequential unique doc number, e.g. TG-CR-2026-000001
  version: number; // 1, 2, 3...
  documentHash: string; // SHA-256 integrity checksum

  // Status & Metadata
  status: CopyrightDocumentStatus;
  statusReason?: string; // Reason if revoked, superseded or archived
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  createdByEmail: string; // Strictly tonygists@gmail.com
  revokedAt?: string;
  revokedByEmail?: string;

  // 1. Copyright Intended For
  intendedFor: CopyrightIntendedFor;

  // 2. Copyrighted Work Information
  workTitle: string;
  workType: CopyrightWorkType;
  workDescription: string;
  copyrightOwner: string;
  authorCreator: string;
  dateCreated: string;
  dateFirstPublished?: string;
  publicationPlatform?: string;
  originalUrl?: string;
  youtubeUrl?: string;
  infringingUrl?: string;
  additionalUrls?: string[];
  countryJurisdiction: string;

  // 3. Official Registration Details (Only genuine data, never fabricated)
  officialRegistration: CopyrightOfficialRegistration;

  // 4. Copyright Evidence & Supporting Files
  evidenceFiles: CopyrightEvidenceItem[];

  // 5. Issuance & Verification Information
  issuingAuthority: string; // "Tonygists Media & Tech Hub"
  issuerWebsite: string; // "tonygists.name.ng"
  authorizedRepresentative: string; // "Tonygists Executive Certification Desk"
  verificationUrl: string; // "https://tonygists.name.ng/copyright/verify/TG-CR-2026-XXXXXX"
  qrCodeDataUrl?: string;

  // Certificate Attachment Details (linked to the unique certificate ID/registration record)
  certificate_file_url?: string;
  certificate_file_name?: string;
  certificate_generated_at?: string;
  certificate_version?: number;
  certificate_status?: 'NOT GENERATED' | 'GENERATED' | 'UPDATED' | 'REVOKED';

  // 6. Audit & History
  versionHistory: CopyrightVersionHistory[];
  auditLogs: CopyrightAuditLog[];
}

// ==========================================
// BLOGGER-STYLE SIDEBAR WIDGET SYSTEM TYPES
// ==========================================

export type SidebarWidgetType = 
  | 'html'
  | 'text'
  | 'image'
  | 'youtube'
  | 'advertisement'
  | 'recent_posts'
  | 'popular_posts'
  | 'featured_post'
  | 'social_media'
  | 'newsletter'
  | 'search'
  | 'categories'
  | 'tags'
  | 'custom_banner'
  | 'custom_link'
  | 'related_posts';

export type SidebarWidgetPosition = 'right_sidebar' | 'left_sidebar' | 'footer_column';

export type SidebarDisplayRule = 
  | 'all'                 // Show Everywhere (default)
  | 'home_only'           // Homepage Only
  | 'blog_posts_only'     // Blog Posts Only (single article pages)
  | 'blog_listings_only'  // Blog Listing Only (all blog list views)
  | 'category_only'       // Category Pages Only
  | 'tag_only'            // Tag Pages Only
  | 'specific_pages';     // Specific Pages (custom selections)

export interface SidebarWidgetContent {
  // HTML / Custom Code
  htmlCode?: string;

  // Text
  textBody?: string;
  textSubtitle?: string;

  // Image / Certificate (e.g. Cisco CCNA Founder)
  imageUrl?: string;
  imageAlt?: string;
  imageCaption?: string;
  imageLink?: string;
  imageTargetNewTab?: boolean;
  imageFit?: 'contain' | 'cover' | 'fill';

  // YouTube
  youtubeUrl?: string;
  youtubeVideoId?: string;

  // Advertisement
  adSlot?: string;
  adImageUrl?: string;
  adTargetUrl?: string;
  adCode?: string;
  adBadgeText?: string;

  // Recent / Popular / Related Posts
  postCount?: number;
  showPostThumbnail?: boolean;
  showPostDate?: boolean;
  showPostViews?: boolean;
  postCategoryFilter?: string;
  openInNewTab?: boolean;

  // Featured Post
  featuredPostId?: string;
  featuredPostCustomBadge?: string;

  // Social Media
  socialLinks?: {
    youtube?: string;
    twitter?: string;
    facebook?: string;
    linkedin?: string;
    instagram?: string;
    whatsapp?: string;
    github?: string;
    telegram?: string;
    [key: string]: string | undefined;
  };
  socialItems?: Array<{
    id: string;
    platform: string;
    label: string;
    url: string;
    color?: string;
  }>;
  socialStyle?: 'icons' | 'buttons' | 'badges';

  // Newsletter
  newsletterHeading?: string;
  newsletterSubtext?: string;
  newsletterButtonText?: string;

  // Search
  searchPlaceholder?: string;

  // Categories / Tags
  showItemCount?: boolean;
  maxItems?: number;

  // Custom Banner
  bannerTitle?: string;
  bannerSubtitle?: string;
  bannerButtonText?: string;
  bannerButtonLink?: string;
  bannerColorTheme?: 'rose' | 'blue' | 'purple' | 'emerald' | 'amber' | 'slate';

  // Custom Link
  customLinks?: Array<{
    id: string;
    title: string;
    url: string;
    description?: string;
    iconName?: string;
    newTab?: boolean;
  }>;
}

export interface SidebarWidget {
  id: string;
  title: string;
  type: SidebarWidgetType;
  position: SidebarWidgetPosition;
  order: number;
  isActive: boolean;
  displayRule: SidebarDisplayRule;
  targetCategories?: string[];
  targetTags?: string[];
  targetPages?: string[];
  excludePages?: string[];
  content: SidebarWidgetContent;
  createdAt?: any;
  updatedAt?: any;
  createdBy?: string;
}

export interface SidebarSettings {
  stickySidebar: boolean;
  sidebarWidthPx: number;
  showOnMobile: boolean;
  mobilePlacement: 'bottom' | 'top' | 'hidden';
  defaultContainerStyle: 'card' | 'flat' | 'minimal';
}

export interface SentNewsletter {
  id: string;
  subject: string;
  heading?: string;
  body: string;
  sender: string;
  fromEmail?: string;
  sentAt: string | any;
  recipientCount: number;
  sentCount: number;
  failedCount?: number;
  status: 'Sent' | 'Partially Sent' | 'Failed' | 'Completed' | 'Delivered';
  category?: string;
  sendToMode?: 'entireAudience' | 'specificEmail' | 'batch' | 'education';
  specificRecipientEmail?: string;
  recipients?: string[];
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: Array<{ id: string; filename: string; size?: string; url?: string; publicUrl?: string }>;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both';
  imagePosition?: 'top' | 'middle' | 'bottom';
  imagesCount?: number;
  provider?: string;
  resendMessageId?: string | null;
  errorMessage?: string | null;
  createdAt?: string;
}

export interface NewsletterDraft {
  id: string;
  title?: string;
  subject: string;
  heading?: string;
  body: string;
  sender?: string;
  fromEmail?: string;
  category?: string;
  sendToMode?: 'entireAudience' | 'specificEmail' | 'batch' | 'education';
  specificRecipientEmail?: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: Array<{ id: string; filename: string; size?: string; url?: string; publicUrl?: string }>;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both';
  imagePosition?: 'top' | 'middle' | 'bottom';
  createdAt?: string;
  updatedAt?: string;
}

export interface NewsletterBatchRecipient {
  email: string;
  serialNumber: number;
  status: 'pending' | 'processing' | 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed' | 'retrying' | 'skipped' | 'cancelled';
  sentAt?: string;
  deliveredAt?: string;
  updatedAt?: string;
  error?: string;
  messageId?: string;
  resendMessageId?: string;
  name?: string;
  attempts?: number;
  maxAttempts?: number;
  lastAttemptAt?: string;
  deliveryEvent?: string;
}

export interface BatchPlanSlice {
  batchNumber: number;
  batchId?: string;
  startSerial: number;
  endSerial: number;
  recipientCount: number;
  status: 'pending' | 'scheduled' | 'sending' | 'paused' | 'completed' | 'partially_failed' | 'failed' | 'cancelled';
  scheduledForUtc?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  sentCount?: number;
  deliveredCount?: number;
  failedCount?: number;
  unsubscribedExcludedCount?: number;
}

export interface MultiBatchCampaignPlan {
  id: string;
  campaignKey: string;
  subject: string;
  heading?: string;
  body: string;
  category: string;
  batchSize: number;
  batchIntervalMinutes: number;
  maxRetries: number;
  startSerial: number;
  endSerial: number;
  totalSubscribers: number;
  totalCandidatesCount?: number;
  eligibleCount?: number;
  unsubscribedExcludedCount?: number;
  preExcludedCount?: number;
  totalBatches: number;
  currentBatch: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  status: 'draft' | 'scheduled' | 'sending' | 'paused' | 'completed' | 'partially_failed' | 'failed' | 'cancelled';
  nextBatchAtUtc?: string | null;
  activeBatchId?: string | null;
  batches: BatchPlanSlice[];
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: any[];
  imageDeliveryMethod?: 'embed' | 'attach' | 'both' | string;
  imagePosition?: 'top' | 'middle' | 'bottom' | string;
  createdAt: string;
  updatedAt: string;
}

export interface NewsletterBatch {
  id: string;
  campaignId: string;
  batchCampaignId?: string;
  batchNumber: number;
  totalBatches?: number;
  startPosition: number;
  endPosition: number;
  requestedCount: number;
  actualRecipientCount: number;
  status: 'prepared' | 'scheduled' | 'sending' | 'paused' | 'retrying' | 'completed' | 'completed_with_errors' | 'failed' | 'cancelled' | 'partially_completed' | 'partially_failed';
  createdAt: string;
  startedAt?: string;
  lastActivityAt?: string;
  completedAt?: string;
  scheduledForUtc?: string | null;
  nextBatchAtUtc?: string | null;
  batchIntervalMinutes?: number;
  maxRetries?: number;
  successfulCount: number;
  deliveredCount?: number;
  bouncedCount?: number;
  complainedCount?: number;
  failedCount: number;
  retryingCount?: number;
  pendingCount?: number;
  skippedCount: number;
  totalCandidatesCount?: number;
  eligibleCount?: number;
  unsubscribedExcludedCount?: number;
  preExcludedCount?: number;
  retryCount?: number;
  currentEmail?: string;
  currentSerial?: number;
  recipients: NewsletterBatchRecipient[];
  errorSummary?: string;

  // Backward compatibility fields for legacy records
  startSerial?: number;
  endSerial?: number;
  totalRequested?: number;
  sentCount?: number;
  failedRecipients?: any[];
  date?: string;
  serialRange?: string;
  requested?: number;
  sent?: number;
  failed?: number;
  category?: string;
  payload?: any;
  heading?: string;
  subject?: string;
  body?: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: any[];
  attachments?: any[];
  imageDeliveryMethod?: 'embed' | 'attach' | 'both' | string;
  imagePosition?: 'top' | 'middle' | 'bottom' | string;
}

export interface NewsletterBatchJobProgress {
  id: string;
  batchId?: string;
  campaignId?: string;
  batchCampaignId?: string;
  batchNumber?: number;
  totalBatches?: number;
  startPosition: number;
  endPosition: number;
  sentCount: number;
  deliveredCount?: number;
  bouncedCount?: number;
  complainedCount?: number;
  failedCount: number;
  retryingCount?: number;
  pendingCount?: number;
  totalRequested: number;
  remaining: number;
  unsubscribedExcludedCount?: number;
  isCompleted: boolean;
  status?: 'prepared' | 'scheduled' | 'sending' | 'paused' | 'retrying' | 'completed' | 'completed_with_errors' | 'failed' | 'cancelled' | 'partially_completed' | 'partially_failed';
  currentEmail?: string;
  currentSerial?: number;
  startedAt?: string;
  lastActivityAt?: string;
  completedAt?: string;
  nextBatchAtUtc?: string | null;
  batchIntervalMinutes?: number;
  maxRetries?: number;
  errorSummary?: string;
}

export interface NewsletterBatchState {
  campaignId: string;
  category: string;
  totalSubscribers: number;
  totalCandidatesCount?: number;
  unsubscribedExcludedCount?: number;
  lastSuccessfullyProcessedSerial: number;
  highestCompletedPosition: number;
  nextStartingSerial: number;
  remainingSubscribers: number;
  isCompleted: boolean;
  activeBatch?: NewsletterBatch | null;
  activeCampaignPlan?: MultiBatchCampaignPlan | null;
}

export type NewsletterScheduleRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export type NewsletterScheduleStatus =
  | 'draft'
  | 'scheduled'
  | 'paused'
  | 'sending'
  | 'sent'
  | 'completed'
  | 'partially_failed'
  | 'failed'
  | 'cancelled';

export interface NewsletterAttachment {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes?: number;
  sizeLabel?: string;
  url?: string;
  contentBase64?: string;
  r2Key?: string;
}

export interface ScheduledNewsletterRunHistoryItem {
  runId: string;
  broadcastId?: string;
  executedAt: string;
  completedAt?: string;
  status: 'sending' | 'sent' | 'completed' | 'partially_sent' | 'partially_failed' | 'failed' | 'cancelled';
  recipientCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  error?: string;
}

export interface ScheduledNewsletter {
  id: string;
  title: string;
  subject: string;
  heading?: string;
  body: string;
  sender?: string;
  fromEmail?: string;
  replyTo?: string;
  category: string;
  sendToMode: 'entireAudience' | 'specificEmail' | 'batch' | 'education';
  specificRecipientEmail?: string;
  bannerUrl?: string | null;
  buttonLabel?: string | null;
  buttonUrl?: string | null;
  emailImages?: Array<{ id: string; filename: string; size?: string; url?: string; publicUrl?: string; mimeType?: string; r2Key?: string }>;
  imageDeliveryMethod?: 'embed' | 'attach' | 'both';
  imagePosition?: 'top' | 'middle' | 'bottom';
  attachments?: NewsletterAttachment[];
  scheduleMode: 'immediate' | 'scheduled';
  scheduledDate?: string; // YYYY-MM-DD in selected timezone
  scheduledTime?: string; // HH:mm in selected timezone
  timezone: string; // Default: Africa/Lagos
  scheduledForUtc?: string | null;
  nextRunAtUtc?: string | null;
  recurrence: NewsletterScheduleRecurrence;
  status: NewsletterScheduleStatus;
  batchSize?: number; // 0 or undefined = all at once; >0 = chunked batch size (e.g. 100, 200, 300, 500, custom)
  batchIntervalMinutes?: number; // 0 = immediate next batch, or 5/10/15/30/custom minutes
  totalBatches?: number;
  currentBatch?: number;
  startSerial?: number;
  endSerial?: number;
  nextBatchAtUtc?: string | null;
  batchPlan?: BatchPlanSlice[];
  lastRunAt?: string | null;
  lastRunBroadcastId?: string | null;
  lastRunStatus?: string | null;
  lastError?: string | null;
  runCount?: number;
  retryCount?: number;
  maxRetries?: number;
  nextRetryAtUtc?: string | null;
  dispatchedRunKeys?: string[];
  recipientCountEstimate?: number;
  stats?: {
    totalSent: number;
    delivered: number;
    failed: number;
    opened: number;
    clicked: number;
    unsubscribed: number;
  };
  history?: ScheduledNewsletterRunHistoryItem[];
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface NewsletterAnalyticsSummary {
  totalCampaigns: number;
  scheduledCount: number;
  draftCount: number;
  sendingCount: number;
  sentCampaignsCount: number;
  failedCampaignsCount: number;
  totalSent: number;
  totalDelivered: number;
  totalFailed: number;
  totalOpened: number;
  totalClicked: number;
  totalUnsubscribes: number;
  deliveryRatePct: number;
  openRatePct: number;
  clickRatePct: number;
  unsubscribeRatePct: number;
  activeSubscribers: number;
  unsubscribedSubscribers: number;
}

// ------------------------------------------------------------------
// AI Blog Automation, Category Registry & Analytics Types
// ------------------------------------------------------------------

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  keywords?: string[];
  color?: string;
  isDefault?: boolean;
  postCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TrafficSourceBreakdown {
  direct: number;
  search: number;
  social: number;
  referral: number;
}

export interface ViewAuditLog {
  id: string;
  postId: string;
  postTitle?: string;
  previousViews: number;
  newViews: number;
  genuineViews: number;
  reason: string;
  adminEmail?: string;
  actionType: 'correction' | 'reset_to_genuine' | 'baseline_restore';
  createdAt: string;
}

export interface PostViewAnalyticsSummary {
  totalGenuineViews: number;
  dailyViews: number;
  weeklyViews: number;
  monthlyViews: number;
  allTimeViews: number;
  trafficSources: TrafficSourceBreakdown;
  topViewedPosts: Array<{
    postId: string;
    postSlug: string;
    title: string;
    category: string;
    genuineViews: number;
    dailyViews: number;
    weeklyViews: number;
    monthlyViews: number;
    displayedViews: number;
    isManuallyAdjusted: boolean;
    manualAdjustment?: number;
    trafficSources: TrafficSourceBreakdown;
  }>;
  dailyTrend: Array<{
    date: string;
    genuineViews: number;
    direct: number;
    search: number;
    social: number;
    referral: number;
  }>;
  auditLogs: ViewAuditLog[];
}

export interface CommentModerationSettings {
  id: string;
  autoApproveClean: boolean;
  autoHideSpam: boolean;
  spamScoreThreshold: number;
  blockLinksThreshold: number;
  blockedKeywords: string[];
  requireAuth: boolean;
  autoGenerateStarters?: boolean;
  startersPerPost?: number;
  personas?: EditorialPersona[];
  updatedAt?: string;
}

// ------------------------------------------------------------------
// TonyGists Smart Countdown Manager Types
// ------------------------------------------------------------------

export type CountdownEventType =
  | 'christmas'
  | 'new_year'
  | 'easter'
  | 'birthday'
  | 'wedding_anniversary'
  | 'church_programme'
  | 'conference'
  | 'product_launch'
  | 'school_examination'
  | 'special_occasion'
  | 'custom';

export type CountdownThemeMode = 'dark' | 'light' | 'auto';

export type CountdownGradientPresetId =
  | 'aurora_prism'
  | 'sunset_gold'
  | 'royal_obsidian'
  | 'electric_rose'
  | 'pearl_daylight'
  | 'ocean_gold'
  | 'custom';

export type CountdownStatus = 'draft' | 'published' | 'archived';

export type CountdownPermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'publish'
  | 'configure';

export type CountdownPermissionMatrix = Record<CountdownPermissionAction, boolean>;

export interface CountdownEvent {
  id: string;
  title: string;
  description: string;
  eventType: CountdownEventType;
  targetDate: string; // ISO 8601 UTC datetime
  timezone: string; // e.g. Africa/Lagos
  completionMessage: string;
  themeMode: CountdownThemeMode;
  gradientPreset: CountdownGradientPresetId;
  backgroundColor: string;
  secondaryBackgroundColor?: string;
  accentColor?: string;
  textColor: string;
  backgroundImageUrl?: string;
  showBranding: boolean;
  brandingText?: string;
  brandingUrl?: string;
  isActive: boolean;
  status: CountdownStatus;
  isDefaultActive?: boolean;
  publishAt?: string | null; // Optional scheduled publication start ISO UTC
  unpublishAt?: string | null; // Optional scheduled expiration ISO UTC
  allowedOrigins: string[]; // Empty = all authorized websites/subdomains; non-empty = host/subdomain allowlist
  ctaLabel?: string;
  ctaUrl?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CountdownSettings {
  id: string; // 'default'
  defaultEventId: string | null;
  widgetBaseUrl: string;
  defaultBrandingText: string;
  defaultBrandingUrl: string;
  globalAllowedOrigins: string[];
  defaultAdminPermissions: CountdownPermissionMatrix;
  userPermissionOverrides: Record<string, Partial<CountdownPermissionMatrix>>;
  updatedBy?: string;
  updatedAt: string;
}

export interface PublicCountdownPayload {
  id: string;
  title: string;
  description: string;
  eventType: CountdownEventType;
  targetDate: string;
  timezone: string;
  completionMessage: string;
  themeMode: CountdownThemeMode;
  gradientPreset: CountdownGradientPresetId;
  backgroundColor: string;
  secondaryBackgroundColor: string;
  accentColor: string;
  textColor: string;
  backgroundImageUrl?: string;
  showBranding: boolean;
  brandingText: string;
  brandingUrl: string;
  ctaLabel?: string;
  ctaUrl?: string;
  serverTime: string;
  updatedAt: string;
}

export type WebsitePopupActionType = 'WEBSITE' | 'EMAIL' | 'PHONE';

export type WebsitePopupFrequency =
  | 'once_per_session'
  | 'once_per_visitor'
  | 'every_visit';

export type WebsitePopupStoredStatus = 'published' | 'draft' | 'disabled';

export type WebsitePopupEffectiveStatus =
  | 'published'
  | 'draft'
  | 'disabled'
  | 'expired'
  | 'scheduled';

export interface WebsitePopup {
  id: string;
  title: string;
  headline: string;
  description: string;
  banner_image: string;
  logo: string;
  button_text: string;
  button_action_type: WebsitePopupActionType;
  button_destination: string;
  email_subject: string;
  open_in_new_tab: boolean;
  popup_status: WebsitePopupStoredStatus;
  is_enabled: boolean;
  display_delay: number;
  display_frequency: WebsitePopupFrequency;
  start_date: string | null;
  end_date: string | null;
  background_color: string;
  button_color: string;
  button_text_color: string;
  text_color: string;
  font_family: string;
  popup_width: number;
  popup_height: string;
  border_radius: number;
  close_on_overlay_click: boolean;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
  effective_status?: WebsitePopupEffectiveStatus;
}

export interface PublicWebsitePopupPayload {
  id: string;
  title: string;
  headline: string;
  description: string;
  banner_image: string;
  logo: string;
  button_text: string;
  button_action_type: WebsitePopupActionType;
  button_destination: string;
  email_subject: string;
  open_in_new_tab: boolean;
  display_delay: number;
  display_frequency: WebsitePopupFrequency;
  start_date: string | null;
  end_date: string | null;
  background_color: string;
  button_color: string;
  button_text_color: string;
  text_color: string;
  font_family: string;
  popup_width: number;
  popup_height: string;
  border_radius: number;
  close_on_overlay_click: boolean;
  updated_at: string;
  server_time: string;
}

// ------------------------------------------------------------------
// MFM International Headquarters — Certificate Management System Types
// ------------------------------------------------------------------

export type MfmCertificateType = 'attendance' | 'completion';

export type MfmCertificateStatus = 'valid' | 'revoked' | 'superseded';

export type MfmVerificationBadgeStatus = 'VALID' | 'REVOKED' | 'INVALID';

export type MfmCertificateEmailStatus = 'not_sent' | 'sent' | 'failed' | 'pending';

export interface MfmTrainingProgramme {
  id: string;
  title: string;
  description: string;
  defaultCertificateType: MfmCertificateType;
  commencementDate: string; // YYYY-MM-DD
  completionDate: string; // YYYY-MM-DD
  defaultIssueDate: string; // YYYY-MM-DD
  facilitator: string;
  venue: string;
  remarks: string;
  status: 'active' | 'archived';
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmCertificateRecord {
  id: string;
  certificateNumber: string; // e.g. MFM-DID-2026-000001
  verificationToken: string; // High-entropy cryptographic token (non-sequential)
  version: number;
  parentCertificateId?: string | null;
  supersedesCertificateNumber?: string | null;
  supersededByCertificateId?: string | null;
  trainingId?: string | null;
  trainingTitle: string;
  trainingTopics?: string[];
  certificateType: MfmCertificateType;
  studentName: string;
  studentEmail: string;
  commencementDate: string; // YYYY-MM-DD
  completionDate: string; // YYYY-MM-DD
  issueDate: string; // YYYY-MM-DD
  remarks?: string;
  studentId?: string;
  signatory?: string;
  institutionName?: string;
  template?: string;
  categoryLabel?: string;
  batchId?: string | null;
  status: MfmCertificateStatus;
  revocationReason?: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
  verificationCount: number;
  lastVerifiedAt?: string | null;
  emailStatus: MfmCertificateEmailStatus;
  lastEmailedAt?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmPublicVerificationCertificate {
  certificateNumber: string;
  verificationToken: string;
  version: number;
  studentName: string;
  studentId?: string;
  trainingTitle: string;
  trainingTopics?: string[];
  certificateType: MfmCertificateType;
  certificateTypeLabel: string;
  institution: string;
  headquarters: string;
  address: string;
  department: string;
  poweredBy: string;
  commencementDate: string;
  completionDate: string;
  issueDate: string;
  status: MfmVerificationBadgeStatus;
  revokedAt?: string | null;
  supersededByCertificateNumber?: string | null;
}

export interface MfmPublicVerificationResponse {
  success: boolean;
  status: MfmVerificationBadgeStatus;
  message: string;
  verifiedAt: string;
  certificate: MfmPublicVerificationCertificate | null;
}

export interface MfmCertificateEmailLog {
  id: string;
  certificateId: string;
  certificateNumber: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  status: 'sent' | 'failed' | 'pending';
  provider: string;
  providerMessageId?: string;
  errorMessage?: string;
  attemptCount: number;
  sentBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmCertificateAuditLog {
  id: string;
  certificateId?: string | null;
  certificateNumber?: string | null;
  trainingId?: string | null;
  action:
    | 'generated'
    | 'reissued'
    | 'revoked'
    | 'deleted'
    | 'emailed'
    | 'email_retried'
    | 'email_failed'
    | 'verified'
    | 'downloaded'
    | 'bulk_imported'
    | 'bulk_batch_created'
    | 'bulk_downloaded'
    | 'training_created'
    | 'training_updated'
    | string;
  actor: string;
  actorRole: string;
  details: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface MfmDashboardOverview {
  totalGenerated: number;
  totalValid: number;
  totalVerified: number;
  totalRevoked: number;
  totalSuperseded: number;
  emailsSent: number;
  emailsFailed: number;
  totalTrainings: number;
  programmeBreakdown: Array<{
    trainingTitle: string;
    total: number;
    valid: number;
    revoked: number;
    verified: number;
  }>;
  recentActivity: MfmCertificateAuditLog[];
}

export interface MfmBulkImportPreviewRow {
  rowIndex: number;
  studentName: string;
  studentEmail: string;
  studentId?: string;
  trainingTitle: string;
  certificateType: MfmCertificateType | '';
  rawCertificateType?: string;
  commencementDate: string;
  completionDate: string;
  issueDate: string;
  remarks: string;
  source?: 'email_paste' | 'spreadsheet' | 'database';
  allowReplacement?: boolean;
  errors: string[];
  warnings: string[];
  isDuplicateInFile: boolean;
  isDuplicateInDb: boolean;
  isValid: boolean;
}

export interface MfmBulkGenerationBatch {
  id: string;
  source:
    | 'email_paste'
    | 'spreadsheet'
    | 'pdf'
    | 'docx'
    | 'xlsx'
    | 'xls'
    | 'csv'
    | 'image'
    | 'tonygists_forms'
    | 'participants_db';
  trainingId?: string | null;
  trainingTitle: string;
  certificateType: MfmCertificateType;
  categoryLabel?: string;
  signatory?: string;
  institutionName?: string;
  template?: string;
  totalRecipients: number;
  generatedCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  emailsSentCount: number;
  emailsFailedCount: number;
  certificateIds: string[];
  downloadCount: number;
  lastDownloadedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmRecipientLookupMatch {
  email: string;
  found: boolean;
  fullName: string;
  studentId: string;
  certificateType: MfmCertificateType | '';
  trainingTitle: string;
  source: string;
  existingDuplicate: boolean;
  existingCertificateNumber?: string | null;
}

export type MfmParticipantImportSource =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'xls'
  | 'csv'
  | 'image'
  | 'tonygists_forms'
  | 'manual'
  | 'email_paste';

export type MfmParticipantDuplicateType =
  | 'none'
  | 'exact_email'
  | 'reg_number'
  | 'name_and_programme'
  | 'similar_name';

export type MfmParticipantDuplicateAction =
  | 'skip'
  | 'update'
  | 'replace'
  | 'keep_review';

export type MfmParticipantStatus =
  | 'extracted'
  | 'needs_review'
  | 'invalid'
  | 'approved'
  | 'certified';

export interface MfmParticipantRecord {
  id: string;
  fullName: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: string;
  organisation: string;
  department: string;
  position: string;
  state: string;
  country: string;
  registrationNumber: string;
  dietaryRequirements?: string;
  allergies?: string;
  emergencyContact?: string;
  trainingId?: string | null;
  trainingTitle: string;
  certificateType: MfmCertificateType | '';
  customFields?: Record<string, string>;
  source: MfmParticipantImportSource;
  sourceFileName?: string;
  importBatchId?: string | null;
  formsSubmissionId?: string | null;
  formsSlug?: string | null;
  status: MfmParticipantStatus;
  confidenceScore?: number;
  extractionWarnings?: string[];
  extractionErrors?: string[];
  fieldWarnings?: Record<string, string>;
  duplicateType?: MfmParticipantDuplicateType;
  duplicateMatchedId?: string | null;
  duplicateMatchedLabel?: string | null;
  duplicateAction?: MfmParticipantDuplicateAction;
  certificateId?: string | null;
  certificateNumber?: string | null;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmParticipantImportBatch {
  id: string;
  source: MfmParticipantImportSource;
  sourceFileName: string;
  sourceFileMime?: string;
  sourceFileSize?: number;
  privateStorageKey?: string | null;
  formsSlug?: string | null;
  formsTitle?: string | null;
  trainingId?: string | null;
  trainingTitle: string;
  totalDetected: number;
  extractedCount: number;
  savedCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  reviewCount: number;
  invalidCount: number;
  status: 'processing' | 'preview' | 'completed' | 'failed';
  errorMessage?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MfmExtractionSummary {
  totalDetected: number;
  successfullyExtracted: number;
  duplicateRecords: number;
  requiringReview: number;
  invalidIncomplete: number;
  approvedCount: number;
}

export type MfmMappableField =
  | 'ignore'
  | 'fullName'
  | 'firstName'
  | 'middleName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'gender'
  | 'organisation'
  | 'department'
  | 'position'
  | 'state'
  | 'country'
  | 'registrationNumber'
  | 'dietaryRequirements'
  | 'allergies'
  | 'emergencyContact'
  | 'trainingTitle'
  | 'certificateType'
  | 'custom';

export interface MfmColumnMappingItem {
  columnIndex: number;
  header: string;
  mappedField: MfmMappableField;
  confidence: number;
  sampleValues: string[];
}

export interface MfmFormsListItem {
  id: string;
  slug: string;
  title: string;
  description?: string;
  submissionCount?: number;
  status?: string;
  url?: string;
}

export interface MfmFormsSyncResponse {
  success: boolean;
  configured: boolean;
  setupRequired?: boolean;
  source: 'external_api' | 'firestore' | 'none';
  message?: string;
  form?: MfmFormsListItem | null;
  totalRegistered?: number;
  newCount?: number;
  alreadyImportedCount?: number;
  participants: MfmParticipantRecord[];
}
















