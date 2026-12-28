export type EcosystemCategory =
  | 'All Services'
  | 'Communication'
  | 'Productivity'
  | 'Education'
  | 'Business & Enterprise'
  | 'Creative & Technology'
  | 'Digital Tools'
  | 'Research & Learning';

export type EcosystemAccent =
  | 'indigo'
  | 'amber'
  | 'blue'
  | 'violet'
  | 'emerald'
  | 'purple'
  | 'teal'
  | 'orange'
  | 'rose'
  | 'sky';

export interface EcosystemService {
  id: string;
  name: string;
  shortLabel: string;
  subtitle: string;
  tagline: string;
  description: string;
  primaryCategory: Exclude<EcosystemCategory, 'All Services'>;
  categories: Exclude<EcosystemCategory, 'All Services'>[];
  accent: EcosystemAccent;
  externalUrl: string;
  secondaryUrl?: string;
  internalTab?: string;
  internalUrlPush?: string;
  primaryCtaLabel: string;
  secondaryCtaLabel?: string;
  secondaryMode?: 'external' | 'internal';
  features: string[];
  featured?: boolean;
  featuredSize?: 'large' | 'medium';
  legalNotice?: string;
  sitePageId?: string;
}

export interface EcosystemCategoryHub {
  id: string;
  tabId: string;
  path: string;
  title: string;
  headline: string;
  summary: string;
  platforms: string[];
  accent: EcosystemAccent;
}

export interface EcosystemSearchPageItem {
  id: string;
  name: string;
  categoryTag: string;
  description: string;
  tabId: string;
  itemId?: string;
  path: string;
}

export const ECOSYSTEM_CATEGORIES: EcosystemCategory[] = [
  'All Services',
  'Communication',
  'Productivity',
  'Education',
  'Business & Enterprise',
  'Creative & Technology',
  'Digital Tools',
  'Research & Learning',
];

export const ECOSYSTEM_CATEGORY_HUBS: EcosystemCategoryHub[] = [
  {
    id: 'communication',
    tabId: 'communication',
    path: '/communication',
    title: 'Communication',
    headline: 'Communication Without Boundaries.',
    summary:
      'Connect teams, classes, and organizations through Talkio video conferencing, webmail, and quick browser calls.',
    platforms: ['TonyGists Talkio', 'TonyGists Mail', 'TonyGists Video Call'],
    accent: 'indigo',
  },
  {
    id: 'productivity',
    tabId: 'productivity',
    path: '/productivity',
    title: 'Productivity',
    headline: 'Organize Your Digital Life.',
    summary:
      'Capture thoughts, structure checklists, organize folders, and launch practical daily workflow apps.',
    platforms: ['TonyGists Keep', 'TonyGists Forms', 'TonyGists App Store'],
    accent: 'blue',
  },
  {
    id: 'education',
    tabId: 'education',
    path: '/education',
    title: 'Education',
    headline: 'Learning. Practice. Progress.',
    summary:
      'Administer timed computer-based assessments with Smart Test Hub and structure research or study support.',
    platforms: ['Smart Test Hub', 'Research & Assignment Assistance'],
    accent: 'teal',
  },
  {
    id: 'business',
    tabId: 'business',
    path: '/business',
    title: 'Business Solutions',
    headline: 'Technology for Smarter Organizations.',
    summary:
      'Streamline personnel directories, attendance, leave requests, departmental trees, and custom enterprise web systems.',
    platforms: ['TonyGists Admin Portal', 'Custom Software & Web Systems'],
    accent: 'amber',
  },
  {
    id: 'app-store',
    tabId: 'app-store',
    path: '/app-store',
    title: 'App Store',
    headline: 'Discover Apps Designed for Everyday Life.',
    summary:
      'Browse verified Android releases, study utilities, and productivity applications packaged by TonyGists.',
    platforms: ['TonyGists App Store', 'Official Software Releases'],
    accent: 'violet',
  },
  {
    id: 'creative-tech',
    tabId: 'creative-tech',
    path: '/creative-tech',
    title: 'Creative & Tech',
    headline: 'Creative Ideas. Digital Innovation.',
    summary:
      'Document independent copyright records and explore software architecture and engineering work by Tony Odijie.',
    platforms: ['TonyGists Copyright', 'Tony Odijie Portfolio'],
    accent: 'purple',
  },
];

export const ECOSYSTEM_PAGES: EcosystemSearchPageItem[] = [
  {
    id: 'page-home',
    name: 'TonyGists Digital Ecosystem Home',
    categoryTag: 'Page',
    description: 'Central gateway to all TonyGists communication, productivity, education, and business platforms.',
    tabId: 'home',
    path: '/',
  },
  {
    id: 'page-services',
    name: 'Technology & Software Services',
    categoryTag: 'Page',
    description: 'Custom web systems, enterprise architecture, CBT portals, and technology consulting.',
    tabId: 'services',
    path: '/services',
  },
  {
    id: 'page-products',
    name: 'Applications & Products Catalog',
    categoryTag: 'Page',
    description: 'Software tools, Android applications, and platform licensing available across TonyGists.',
    tabId: 'products',
    path: '/products',
  },
  {
    id: 'page-about',
    name: 'About TonyGists',
    categoryTag: 'Page',
    description: 'Brand mission, vision, core values, and ecosystem architecture built by Tony Odijie.',
    tabId: 'about',
    path: '/about',
  },
  {
    id: 'page-contact',
    name: 'Contact & Project Inquiries',
    categoryTag: 'Page',
    description: 'Reach TonyGists support or submit an inquiry for any platform or custom engineering project.',
    tabId: 'contact',
    path: '/contact',
  },
  {
    id: 'page-support',
    name: 'Help & Support Center (FAQ)',
    categoryTag: 'Support',
    description: 'Answers across apps, communication, education portals, business solutions, and account access.',
    tabId: 'support',
    path: '/support',
  },
  {
    id: 'page-blog',
    name: 'Editorial Tech Journal',
    categoryTag: 'Publication',
    description: 'In-depth technology briefings, software engineering tutorials, cybersecurity advice, and AI guides.',
    tabId: 'blog',
    path: '/blog',
  },
  {
    id: 'page-certifications',
    name: 'Certifications & Technical Credentials',
    categoryTag: 'Credentials',
    description: 'Verified technical coursework, software engineering credentials, and professional milestones.',
    tabId: 'certifications',
    path: '/certifications',
  },
  {
    id: 'page-copyright',
    name: 'TonyGists Copyright Documentation & Verification',
    categoryTag: 'Service',
    description: 'Certificate of Copyright Registration and Record of Claim verification and work filing.',
    tabId: 'copyright-verify',
    path: '/copyright/',
  },
  {
    id: 'page-downloads',
    name: 'Software Downloads & Desktop Utilities',
    categoryTag: 'Downloads',
    description: 'Direct releases, study tools, and offline CBT installers.',
    tabId: 'downloads',
    path: '/downloads',
  },
  {
    id: 'page-forms',
    name: 'TonyGists Forms',
    categoryTag: 'Digital Tools',
    description: 'Create, manage, distribute and collect online forms, registrations, surveys and responses with ease.',
    tabId: 'forms',
    path: '/forms',
  },
];

export const ECOSYSTEM_SERVICES: EcosystemService[] = [
  {
    id: 'talkio',
    name: 'TonyGists Talkio',
    shortLabel: 'Talkio',
    subtitle: 'Communication & Collaboration',
    tagline: 'Connect. Communicate. Collaborate.',
    description:
      'A modern video communication and online meeting platform designed for individuals, remote teams, educators, and organizations to host structured sessions and work together online.',
    primaryCategory: 'Communication',
    categories: ['Communication', 'Business & Enterprise'],
    accent: 'indigo',
    externalUrl: 'https://talkio.tonygists.name.ng',
    secondaryUrl: 'https://talkio.tonygists.name.ng',
    internalTab: 'communication',
    primaryCtaLabel: 'Start a Meeting',
    secondaryCtaLabel: 'Communication Hub',
    secondaryMode: 'internal',
    features: [
      'Direct browser video meeting rooms',
      'Participant controls & screen presentation',
      'Clean invite links for teams and classes',
      'Built for distributed collaboration',
    ],
    featured: true,
    featuredSize: 'large',
  },
  {
    id: 'admin-portal',
    name: 'TonyGists Admin Portal',
    shortLabel: 'Admin Portal',
    subtitle: 'Business & Enterprise HR',
    tagline: 'Smarter Workforce Management. Better Organizations.',
    description:
      'An integrated human resource and staff administration portal helping schools, teams, and growing enterprises organize personnel profiles, attendance, leave requests, and internal operations in one place.',
    primaryCategory: 'Business & Enterprise',
    categories: ['Business & Enterprise', 'Productivity'],
    accent: 'amber',
    externalUrl: 'https://hrm.tonygists.name.ng',
    internalTab: 'business',
    primaryCtaLabel: 'Open Admin Portal',
    secondaryCtaLabel: 'Explore HR Suite',
    secondaryMode: 'internal',
    features: [
      'Staff directory & personnel records',
      'Attendance, leave & schedule management',
      'Departmental & role structure tracking',
      'Centralized administrative oversight',
    ],
    featured: true,
    featuredSize: 'large',
  },
  {
    id: 'keep',
    name: 'TonyGists Keep',
    shortLabel: 'Keep',
    subtitle: 'Productivity & Digital Memory',
    tagline: 'Your Ideas. Your Notes. Your Digital Memory.',
    description:
      'A fast, distraction-free workspace for capturing thoughts, organizing project checklists, saving important links, and structuring personal or team knowledge cleanly.',
    primaryCategory: 'Productivity',
    categories: ['Productivity', 'Digital Tools'],
    accent: 'blue',
    externalUrl: 'https://keep.tonygists.name.ng',
    internalTab: 'productivity',
    primaryCtaLabel: 'Open TonyGists Keep',
    secondaryCtaLabel: 'Productivity Hub',
    secondaryMode: 'internal',
    features: [
      'Structured notes, checklists & drafts',
      'Color-coded organization & folders',
      'Quick capture across work and study',
      'Clean distraction-free reading layout',
    ],
    featured: true,
    featuredSize: 'medium',
  },
  {
    id: 'appstore',
    name: 'TonyGists App Store',
    shortLabel: 'App Store',
    subtitle: 'Digital Tools & Applications',
    tagline: 'Official Mobile & Utility Software Distribution',
    description:
      'Explore official TonyGists Android applications, educational utilities, release packages, and curated software tools built for learners, creators, and teams.',
    primaryCategory: 'Digital Tools',
    categories: ['Digital Tools', 'Creative & Technology'],
    accent: 'violet',
    externalUrl: 'https://appstore.tonygists.name.ng/',
    internalTab: 'app-store',
    primaryCtaLabel: 'Explore App Store',
    secondaryCtaLabel: 'App Showcase',
    secondaryMode: 'internal',
    features: [
      'Direct official application releases',
      'Android & utility software listings',
      'Release notes and version overview',
      'Mobile-friendly distribution hub',
    ],
    featured: true,
    featuredSize: 'medium',
  },
  {
    id: 'mail',
    name: 'TonyGists Mail',
    shortLabel: 'Mail',
    subtitle: 'Communication Platform',
    tagline: 'Professional Email & Correspondence',
    description:
      'Dedicated digital email workspace designed for reliable personal, organizational, and business communication within the TonyGists ecosystem.',
    primaryCategory: 'Communication',
    categories: ['Communication', 'Productivity', 'Business & Enterprise'],
    accent: 'emerald',
    externalUrl: 'https://www.tonygistsmail.name.ng/',
    internalTab: 'tonygists-mail',
    primaryCtaLabel: 'Open TonyGists Mail',
    secondaryCtaLabel: 'Learn More',
    secondaryMode: 'internal',
    features: [
      'Webmail access for daily communication',
      'Structured inbox & message workflows',
      'Professional communication identity',
      'Integrated service overview & help',
    ],
  },
  {
    id: 'smart-test-hub',
    name: 'TonyGists Smart Test Hub',
    shortLabel: 'Smart Test Hub',
    subtitle: 'Education & CBT Systems',
    tagline: 'Structured Computer-Based Testing for Schools',
    description:
      'Computer-based testing and digital assessment environment built to help schools, academies, and instructors administer timed exams and review structured performance reports.',
    primaryCategory: 'Education',
    categories: ['Education', 'Research & Learning', 'Digital Tools'],
    accent: 'teal',
    externalUrl: 'https://sth.tonygists.name.ng/',
    internalTab: 'smart-test-hub',
    sitePageId: 'smart-test-hub',
    primaryCtaLabel: 'Open Smart Test Hub',
    secondaryCtaLabel: 'Explore Suite',
    secondaryMode: 'internal',
    features: [
      'Timed computer-based examinations',
      'Automated scoring & result sheets',
      'Question bank & subject organization',
      'Built for schools and training centers',
    ],
  },
  {
    id: 'copyright',
    name: 'TonyGists Copyright',
    shortLabel: 'Copyright',
    subtitle: 'Creative & Documentation Service',
    tagline: 'Certificate of Copyright Registration and Record of Claim — Issued by Tonygists.',
    description:
      'An independent copyright documentation and verification service helping creators timestamp, document, and publicly verify records of original digital, written, software, and creative works.',
    primaryCategory: 'Creative & Technology',
    categories: ['Creative & Technology', 'Business & Enterprise'],
    accent: 'purple',
    externalUrl: 'https://www.tonygists.name.ng/copyright/',
    internalTab: 'copyright-verify',
    internalUrlPush: '/copyright/',
    primaryCtaLabel: 'Register Your Work',
    secondaryCtaLabel: 'Verify Record',
    secondaryMode: 'internal',
    features: [
      'Independent record of authorship claim',
      'Public document verification lookup',
      'Structured timestamps & work metadata',
      'Clear non-government registry notice',
    ],
    legalNotice:
      'Independent record maintained by Tonygists and not a government-issued copyright registration certificate.',
  },
  {
    id: 'research',
    name: 'TonyGists Research & Assignment Assistance',
    shortLabel: 'Research Hub',
    subtitle: 'Research & Academic Support',
    tagline: 'Guided Research Structuring & Study Support',
    description:
      'Structured research support, academic formatting guidance, literature structuring, and assignment clarity resources for students, scholars, and independent learners.',
    primaryCategory: 'Research & Learning',
    categories: ['Research & Learning', 'Education'],
    accent: 'rose',
    externalUrl: 'https://research.tonygists.name.ng/',
    internalTab: 'research',
    primaryCtaLabel: 'Enter Research Portal',
    secondaryCtaLabel: 'Open Direct Portal',
    secondaryMode: 'external',
    features: [
      'Topic structuring & research planning',
      'Formatting and citation guidance',
      'Curated reference material discovery',
      'Direct consultation & request intake',
    ],
  },
  {
    id: 'portfolio',
    name: 'Tony Odijie Portfolio',
    shortLabel: 'Portfolio',
    subtitle: 'Creative & Technology Showcase',
    tagline: 'Software Architecture, Design & Builds',
    description:
      'Explore software engineering projects, institutional web systems, custom application builds, and creative technology leadership by Tony Odijie.',
    primaryCategory: 'Creative & Technology',
    categories: ['Creative & Technology', 'Business & Enterprise'],
    accent: 'orange',
    externalUrl: 'https://www.tonyodijie.com.ng/',
    internalTab: 'portfolio',
    primaryCtaLabel: 'Explore Portfolio',
    secondaryCtaLabel: 'View Profile',
    secondaryMode: 'internal',
    features: [
      'Production web & software case studies',
      'UI/UX systems & platform architecture',
      'Institutional & school deployments',
      'Consulting & engineering overview',
    ],
  },
  {
    id: 'video-call',
    name: 'TonyGists Video Call',
    shortLabel: 'Video Call',
    subtitle: 'Quick Online Call Tool',
    tagline: 'Fast One-Click Browser Calls',
    description:
      'A lightweight online video and voice call utility for quick direct conversations, ad-hoc check-ins, and straightforward meeting links alongside TonyGists Talkio.',
    primaryCategory: 'Communication',
    categories: ['Communication', 'Digital Tools'],
    accent: 'sky',
    externalUrl: 'https://videocall.tonygists.name.ng/',
    internalTab: 'communication',
    primaryCtaLabel: 'Start Video Call',
    secondaryCtaLabel: 'Communication Hub',
    secondaryMode: 'internal',
    features: [
      'Lightweight browser call rooms',
      'Direct shareable meeting links',
      'Audio & camera controls',
      'Fast launch for quick check-ins',
    ],
  },
  {
    id: 'forms',
    name: 'TonyGists Forms',
    shortLabel: 'Forms',
    subtitle: 'Digital Tools & Productivity',
    tagline: 'Online Forms, Surveys & Registrations',
    description:
      'Create, manage, distribute and collect online forms, registrations, surveys and responses with ease.',
    primaryCategory: 'Digital Tools',
    categories: ['Digital Tools', 'Productivity'],
    accent: 'purple',
    externalUrl: 'https://forms.tonygists.name.ng',
    internalTab: 'forms',
    primaryCtaLabel: 'Visit Platform',
    features: [
      'Build custom registration forms & surveys',
      'Distribute shareable submission links fast',
      'Collect and organize structured responses',
      'Responsive experience across desktop & mobile',
    ],
    featured: true,
    featuredSize: 'medium',
  },
  {
    id: 'weddings',
    name: 'TonyGists Weddings',
    shortLabel: 'Weddings',
    subtitle: 'Events, Vendors & Celebrations',
    tagline: 'Inspiration, Vendors & Celebration Planning',
    description:
      'Your complete wedding companion. Discover wedding inspiration, connect with vendors, explore wedding services, and plan your perfect celebration.',
    primaryCategory: 'Creative & Technology',
    categories: ['Creative & Technology', 'Digital Tools'],
    accent: 'rose',
    externalUrl: 'https://wed.tonygists.name.ng',
    primaryCtaLabel: 'Explore Platform',
    features: [
      'Curated wedding inspiration & style ideas',
      'Connect with trusted vendors & wedding services',
      'Organize timelines & plan every celebration detail',
      'Responsive experience across mobile, tablet & desktop',
    ],
    featured: true,
    featuredSize: 'medium',
  },
];

export interface AccentToken {
  badgeBg: string;
  badgeText: string;
  iconBg: string;
  iconText: string;
  borderHover: string;
  buttonBg: string;
  softGlow: string;
  dotColor: string;
}

export const ACCENT_TOKENS: Record<EcosystemAccent, AccentToken> = {
  indigo: {
    badgeBg: 'bg-[#EFF6FF] dark:bg-[#315BFF]/12',
    badgeText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    iconBg: 'bg-[#315BFF]/10 dark:bg-[#315BFF]/18',
    iconText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    borderHover: 'hover:border-[#315BFF]/50 dark:hover:border-[#315BFF]/60',
    buttonBg: 'bg-[#315BFF] hover:bg-[#2348DB] text-white shadow-[#315BFF]/20',
    softGlow: 'from-[#315BFF]/12 via-[#6C35D9]/5 to-transparent',
    dotColor: 'bg-[#315BFF]',
  },
  amber: {
    badgeBg: 'bg-[#FFF7EB] dark:bg-[#F59A23]/12',
    badgeText: 'text-[#C87308] dark:text-[#F59A23]',
    iconBg: 'bg-[#F59A23]/12 dark:bg-[#F59A23]/18',
    iconText: 'text-[#D67D0D] dark:text-[#F59A23]',
    borderHover: 'hover:border-[#F59A23]/55 dark:hover:border-[#F59A23]/60',
    buttonBg: 'bg-[#F59A23] hover:bg-[#DC8614] text-white shadow-[#F59A23]/20',
    softGlow: 'from-[#F59A23]/12 via-amber-500/5 to-transparent',
    dotColor: 'bg-[#F59A23]',
  },
  blue: {
    badgeBg: 'bg-[#EFF6FF] dark:bg-[#315BFF]/12',
    badgeText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    iconBg: 'bg-[#315BFF]/10 dark:bg-[#315BFF]/18',
    iconText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    borderHover: 'hover:border-[#315BFF]/50 dark:hover:border-[#315BFF]/60',
    buttonBg: 'bg-[#315BFF] hover:bg-[#2348DB] text-white shadow-[#315BFF]/20',
    softGlow: 'from-[#315BFF]/12 via-[#11B7A4]/5 to-transparent',
    dotColor: 'bg-[#315BFF]',
  },
  violet: {
    badgeBg: 'bg-[#F5F3FF] dark:bg-[#6C35D9]/15',
    badgeText: 'text-[#6C35D9] dark:text-[#B494FF]',
    iconBg: 'bg-[#6C35D9]/10 dark:bg-[#6C35D9]/18',
    iconText: 'text-[#6C35D9] dark:text-[#B494FF]',
    borderHover: 'hover:border-[#6C35D9]/50 dark:hover:border-[#6C35D9]/60',
    buttonBg: 'bg-[#6C35D9] hover:bg-[#5927BC] text-white shadow-[#6C35D9]/20',
    softGlow: 'from-[#6C35D9]/12 via-[#315BFF]/5 to-transparent',
    dotColor: 'bg-[#6C35D9]',
  },
  emerald: {
    badgeBg: 'bg-emerald-50 dark:bg-[#10B981]/12',
    badgeText: 'text-[#059669] dark:text-[#10B981]',
    iconBg: 'bg-[#10B981]/10 dark:bg-[#10B981]/18',
    iconText: 'text-[#059669] dark:text-[#10B981]',
    borderHover: 'hover:border-[#10B981]/50 dark:hover:border-[#10B981]/60',
    buttonBg: 'bg-[#10B981] hover:bg-[#059669] text-white shadow-[#10B981]/20',
    softGlow: 'from-[#10B981]/12 via-[#11B7A4]/5 to-transparent',
    dotColor: 'bg-[#10B981]',
  },
  purple: {
    badgeBg: 'bg-[#F5F3FF] dark:bg-[#6C35D9]/15',
    badgeText: 'text-[#6C35D9] dark:text-[#B494FF]',
    iconBg: 'bg-[#6C35D9]/10 dark:bg-[#6C35D9]/18',
    iconText: 'text-[#6C35D9] dark:text-[#B494FF]',
    borderHover: 'hover:border-[#6C35D9]/50 dark:hover:border-[#6C35D9]/60',
    buttonBg: 'bg-[#6C35D9] hover:bg-[#5927BC] text-white shadow-[#6C35D9]/20',
    softGlow: 'from-[#6C35D9]/12 via-[#EC4899]/5 to-transparent',
    dotColor: 'bg-[#6C35D9]',
  },
  teal: {
    badgeBg: 'bg-teal-50 dark:bg-[#11B7A4]/12',
    badgeText: 'text-[#0E9384] dark:text-[#11B7A4]',
    iconBg: 'bg-[#11B7A4]/12 dark:bg-[#11B7A4]/18',
    iconText: 'text-[#0E9384] dark:text-[#11B7A4]',
    borderHover: 'hover:border-[#11B7A4]/50 dark:hover:border-[#11B7A4]/60',
    buttonBg: 'bg-[#11B7A4] hover:bg-[#0E9A8A] text-white shadow-[#11B7A4]/20',
    softGlow: 'from-[#11B7A4]/12 via-[#315BFF]/5 to-transparent',
    dotColor: 'bg-[#11B7A4]',
  },
  orange: {
    badgeBg: 'bg-orange-50 dark:bg-[#F59A23]/12',
    badgeText: 'text-[#C87308] dark:text-[#F59A23]',
    iconBg: 'bg-[#F59A23]/12 dark:bg-[#F59A23]/18',
    iconText: 'text-[#D67D0D] dark:text-[#F59A23]',
    borderHover: 'hover:border-[#F59A23]/55 dark:hover:border-[#F59A23]/60',
    buttonBg: 'bg-[#F59A23] hover:bg-[#DC8614] text-white shadow-[#F59A23]/20',
    softGlow: 'from-[#F59A23]/12 via-amber-500/5 to-transparent',
    dotColor: 'bg-[#F59A23]',
  },
  rose: {
    badgeBg: 'bg-pink-50 dark:bg-[#EC4899]/12',
    badgeText: 'text-[#DB2777] dark:text-[#F472B6]',
    iconBg: 'bg-[#EC4899]/10 dark:bg-[#EC4899]/18',
    iconText: 'text-[#DB2777] dark:text-[#F472B6]',
    borderHover: 'hover:border-[#EC4899]/50 dark:hover:border-[#EC4899]/60',
    buttonBg: 'bg-[#EC4899] hover:bg-[#DB2777] text-white shadow-[#EC4899]/20',
    softGlow: 'from-[#EC4899]/12 via-[#6C35D9]/5 to-transparent',
    dotColor: 'bg-[#EC4899]',
  },
  sky: {
    badgeBg: 'bg-[#EFF6FF] dark:bg-[#315BFF]/12',
    badgeText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    iconBg: 'bg-[#315BFF]/10 dark:bg-[#315BFF]/18',
    iconText: 'text-[#315BFF] dark:text-[#7FA0FF]',
    borderHover: 'hover:border-[#315BFF]/50 dark:hover:border-[#315BFF]/60',
    buttonBg: 'bg-[#315BFF] hover:bg-[#2348DB] text-white shadow-[#315BFF]/20',
    softGlow: 'from-[#315BFF]/12 via-sky-500/5 to-transparent',
    dotColor: 'bg-[#315BFF]',
  },
};

export function filterEcosystemServices(
  services: EcosystemService[],
  category: EcosystemCategory,
  query: string
): EcosystemService[] {
  const q = query.trim().toLowerCase();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const seenUrls = new Set<string>();

  return services.filter((service) => {
    const normId = service.id.trim().toLowerCase();
    const normName = service.name.trim().toLowerCase();
    const normUrl = service.externalUrl.trim().toLowerCase().replace(/\/+$/, '');
    if (seenIds.has(normId) || seenNames.has(normName) || (normUrl && seenUrls.has(normUrl))) {
      return false;
    }
    seenIds.add(normId);
    seenNames.add(normName);
    if (normUrl) seenUrls.add(normUrl);

    const matchesCategory =
      category === 'All Services' ||
      service.primaryCategory === category ||
      service.categories.includes(category);

    if (!matchesCategory) return false;
    if (!q) return true;

    const haystack = [
      service.name,
      service.shortLabel,
      service.subtitle,
      service.tagline,
      service.description,
      service.primaryCategory,
      service.externalUrl,
      ...service.categories,
      ...service.features,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function searchEcosystemCatalog(query: string) {
  const q = query.trim().toLowerCase();
  const services = filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', query);
  const categories = ECOSYSTEM_CATEGORY_HUBS.filter((hub) => {
    if (!q) return true;
    const text = [hub.title, hub.headline, hub.summary, ...hub.platforms].join(' ').toLowerCase();
    return text.includes(q);
  });
  const pages = ECOSYSTEM_PAGES.filter((page) => {
    if (!q) return true;
    const text = [page.name, page.categoryTag, page.description, page.path].join(' ').toLowerCase();
    return text.includes(q);
  });

  return { services, categories, pages };
}
