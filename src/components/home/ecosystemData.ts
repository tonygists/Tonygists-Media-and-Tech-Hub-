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
    primaryCtaLabel: 'Start a Meeting',
    secondaryCtaLabel: 'Join a Meeting',
    secondaryMode: 'external',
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
    primaryCtaLabel: 'Open Admin Portal',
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
    primaryCtaLabel: 'Open TonyGists Keep',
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
    primaryCtaLabel: 'Explore App Store',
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
    primaryCtaLabel: 'Start Video Call',
    features: [
      'Lightweight browser call rooms',
      'Direct shareable meeting links',
      'Audio & camera controls',
      'Fast launch for quick check-ins',
    ],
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
    badgeBg: 'bg-indigo-50 dark:bg-indigo-500/10',
    badgeText: 'text-indigo-700 dark:text-indigo-300',
    iconBg: 'bg-indigo-600/10 dark:bg-indigo-500/15',
    iconText: 'text-indigo-600 dark:text-indigo-400',
    borderHover: 'hover:border-indigo-300 dark:hover:border-indigo-500/50',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20',
    softGlow: 'from-indigo-500/10 via-blue-500/5 to-transparent',
    dotColor: 'bg-indigo-600',
  },
  amber: {
    badgeBg: 'bg-amber-50 dark:bg-amber-500/10',
    badgeText: 'text-amber-700 dark:text-amber-300',
    iconBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    iconText: 'text-amber-600 dark:text-amber-400',
    borderHover: 'hover:border-amber-300 dark:hover:border-amber-500/50',
    buttonBg: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20',
    softGlow: 'from-amber-500/10 via-orange-500/5 to-transparent',
    dotColor: 'bg-amber-500',
  },
  blue: {
    badgeBg: 'bg-blue-50 dark:bg-blue-500/10',
    badgeText: 'text-blue-700 dark:text-blue-300',
    iconBg: 'bg-blue-600/10 dark:bg-blue-500/15',
    iconText: 'text-blue-600 dark:text-blue-400',
    borderHover: 'hover:border-blue-300 dark:hover:border-blue-500/50',
    buttonBg: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20',
    softGlow: 'from-blue-500/10 via-violet-500/5 to-transparent',
    dotColor: 'bg-blue-600',
  },
  violet: {
    badgeBg: 'bg-violet-50 dark:bg-violet-500/10',
    badgeText: 'text-violet-700 dark:text-violet-300',
    iconBg: 'bg-violet-600/10 dark:bg-violet-500/15',
    iconText: 'text-violet-600 dark:text-violet-400',
    borderHover: 'hover:border-violet-300 dark:hover:border-violet-500/50',
    buttonBg: 'bg-violet-600 hover:bg-violet-700 text-white shadow-violet-600/20',
    softGlow: 'from-violet-500/10 via-purple-500/5 to-transparent',
    dotColor: 'bg-violet-600',
  },
  emerald: {
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/10',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    iconBg: 'bg-emerald-600/10 dark:bg-emerald-500/15',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    borderHover: 'hover:border-emerald-300 dark:hover:border-emerald-500/50',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20',
    softGlow: 'from-emerald-500/10 via-teal-500/5 to-transparent',
    dotColor: 'bg-emerald-600',
  },
  purple: {
    badgeBg: 'bg-purple-50 dark:bg-purple-500/10',
    badgeText: 'text-purple-700 dark:text-purple-300',
    iconBg: 'bg-purple-600/10 dark:bg-purple-500/15',
    iconText: 'text-purple-600 dark:text-purple-400',
    borderHover: 'hover:border-purple-300 dark:hover:border-purple-500/50',
    buttonBg: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/20',
    softGlow: 'from-purple-500/10 via-indigo-500/5 to-transparent',
    dotColor: 'bg-purple-600',
  },
  teal: {
    badgeBg: 'bg-teal-50 dark:bg-teal-500/10',
    badgeText: 'text-teal-700 dark:text-teal-300',
    iconBg: 'bg-teal-600/10 dark:bg-teal-500/15',
    iconText: 'text-teal-600 dark:text-teal-400',
    borderHover: 'hover:border-teal-300 dark:hover:border-teal-500/50',
    buttonBg: 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-600/20',
    softGlow: 'from-teal-500/10 via-cyan-500/5 to-transparent',
    dotColor: 'bg-teal-600',
  },
  orange: {
    badgeBg: 'bg-orange-50 dark:bg-orange-500/10',
    badgeText: 'text-orange-700 dark:text-orange-300',
    iconBg: 'bg-orange-600/10 dark:bg-orange-500/15',
    iconText: 'text-orange-600 dark:text-orange-400',
    borderHover: 'hover:border-orange-300 dark:hover:border-orange-500/50',
    buttonBg: 'bg-orange-600 hover:bg-orange-700 text-white shadow-orange-600/20',
    softGlow: 'from-orange-500/10 via-amber-500/5 to-transparent',
    dotColor: 'bg-orange-600',
  },
  rose: {
    badgeBg: 'bg-rose-50 dark:bg-rose-500/10',
    badgeText: 'text-rose-700 dark:text-rose-300',
    iconBg: 'bg-rose-600/10 dark:bg-rose-500/15',
    iconText: 'text-rose-600 dark:text-rose-400',
    borderHover: 'hover:border-rose-300 dark:hover:border-rose-500/50',
    buttonBg: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20',
    softGlow: 'from-rose-500/10 via-pink-500/5 to-transparent',
    dotColor: 'bg-rose-600',
  },
  sky: {
    badgeBg: 'bg-sky-50 dark:bg-sky-500/10',
    badgeText: 'text-sky-700 dark:text-sky-300',
    iconBg: 'bg-sky-600/10 dark:bg-sky-500/15',
    iconText: 'text-sky-600 dark:text-sky-400',
    borderHover: 'hover:border-sky-300 dark:hover:border-sky-500/50',
    buttonBg: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/20',
    softGlow: 'from-sky-500/10 via-blue-500/5 to-transparent',
    dotColor: 'bg-sky-600',
  },
};

export function filterEcosystemServices(
  services: EcosystemService[],
  category: EcosystemCategory,
  query: string
): EcosystemService[] {
  const q = query.trim().toLowerCase();
  return services.filter((service) => {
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
      ...service.categories,
      ...service.features,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}
