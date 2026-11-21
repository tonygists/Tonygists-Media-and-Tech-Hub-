import React, { useState, useEffect, useMemo } from 'react';
import { 
  User, Mail, Globe, ShieldCheck, CheckCircle2, Award, BookOpen, 
  Code, Smartphone, Server, Cpu, Layers, Sparkles, ArrowRight, 
  Calendar, ExternalLink, Search, Filter, Clock, ChevronRight,
  FolderTree, Share2, Check, ArrowLeft, RefreshCw, Briefcase, GraduationCap
} from 'lucide-react';
import { BlogPost } from '../../types';
import { fetchBlogPosts, subscribeToBlogPosts } from '../../lib/db';
import { FALLBACK_POSTS } from '../../data/mockData';
import { TONY_ODIJIE_AUTHOR } from '../../data/authorData';
import { getUniquePostImage } from '../../lib/blogDeduplication';

interface AuthorProfileViewProps {
  setTab: (tab: string, itemId?: string) => void;
  isDarkMode?: boolean;
  setSelectedPostId?: (id: string | null) => void;
}

export const AuthorProfileView: React.FC<AuthorProfileViewProps> = ({
  setTab,
  isDarkMode = true,
  setSelectedPostId
}) => {
  const author = TONY_ODIJIE_AUTHOR;
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeSection, setActiveSection] = useState<'bio' | 'background' | 'experience' | 'expertise' | 'projects' | 'articles'>('bio');
  const [copiedLink, setCopiedLink] = useState(false);
  const [visibleArticleCount, setVisibleArticleCount] = useState(6);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Update document title for SEO
    const prevTitle = document.title;
    document.title = `${author.name} - ${author.jobTitle} | TonyGists`;

    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Fetch articles written by Tony Odijie
  useEffect(() => {
    let isMounted = true;
    const unsub = subscribeToBlogPosts((data) => {
      if (isMounted) {
        if (data && data.length > 0) {
          setPosts(data);
        } else {
          setPosts(FALLBACK_POSTS);
        }
        setLoadingPosts(false);
      }
    });

    const loadPosts = async () => {
      try {
        const freshPosts = await fetchBlogPosts();
        if (isMounted && freshPosts && freshPosts.length > 0) {
          setPosts(freshPosts);
        }
      } catch (err) {
        console.warn('Error fetching author articles:', err);
      } finally {
        if (isMounted) {
          setLoadingPosts(false);
        }
      }
    };

    loadPosts();
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  // Filter editorial articles only (exclude isolated Play Store app privacy policies)
  const authorArticles = useMemo(() => {
    return posts.filter(post => {
      if (post.isComplianceDocument || post.category === 'App Privacy Policies') return false;
      if (post.status && post.status !== 'published') return false;
      const isTonyAuthor = !post.authorName ||
        post.authorName === 'Tony Odijie' ||
        post.authorName === 'TonyGists AI Editorial' ||
        post.authorName === 'Tonygists Editorial Team' ||
        post.authorName.toLowerCase().includes('tony');

      return isTonyAuthor || post.authorName === 'TonyGists Media and Tech Hub';
    });
  }, [posts]);

  // Categories list
  const categories = useMemo(() => {
    const cats = new Set<string>();
    authorArticles.forEach(post => {
      if (post.category) cats.add(post.category);
    });
    return ['All', ...Array.from(cats)];
  }, [authorArticles]);

  const filteredArticles = useMemo(() => {
    return authorArticles.filter(post => {
      const matchesSearch = !searchQuery.trim() || 
        post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (post.summary && post.summary.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (post.tags && post.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase())));

      const matchesCat = selectedCategory === 'All' || post.category === selectedCategory;

      return matchesSearch && matchesCat;
    });
  }, [authorArticles, searchQuery, selectedCategory]);

  const handleArticleClick = (post: BlogPost) => {
    if (setSelectedPostId) {
      setSelectedPostId(post.slug || post.id);
    }
    setTab('blog', post.slug || post.id);
  };

  const handleCopyProfileUrl = () => {
    navigator.clipboard.writeText(window.location.origin + '/author/' + author.slug);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Recent';
    try {
      if (typeof timestamp.toDate === 'function') {
        return timestamp.toDate().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      }
      return new Date(timestamp).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return 'Recent';
    }
  };

  // Schema.org Person JSON-LD markup
  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${author.canonicalUrl}#person`,
    'name': author.name,
    'url': author.canonicalUrl,
    'jobTitle': author.jobTitle,
    'description': author.shortDescription,
    'worksFor': {
      '@type': 'Organization',
      'name': 'TonyGists Media & Tech Hub',
      'url': 'https://www.tonygists.name.ng'
    },
    'alumniOf': {
      '@type': 'EducationalOrganization',
      'name': 'University of Benin (UNIBEN)'
    },
    'knowsAbout': author.areasOfExpertise,
    'mainEntityOfPage': {
      '@type': 'ProfilePage',
      '@id': author.canonicalUrl
    }
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'} pb-24 transition-colors`}>
      {/* Schema.org Person JSON-LD for Google Rich Snippets & E-E-A-T */}
      <script 
        type="application/ld+json" 
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />

      {/* Top Breadcrumbs & Back Bar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md sticky top-16 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-slate-500 dark:text-slate-400">
            <button 
              onClick={() => setTab('home')} 
              className="hover:text-rose-500 transition-colors flex items-center space-x-1"
            >
              <span>Home</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5" />
            <button 
              onClick={() => setTab('blog')} 
              className="hover:text-rose-500 transition-colors"
            >
              Editorial & Blog
            </button>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-slate-900 dark:text-white">Author Profile</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-rose-600 dark:text-rose-400 font-bold">{author.name}</span>
          </nav>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopyProfileUrl}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-all flex items-center space-x-1.5 shadow-sm"
              title="Copy link to author profile"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5 text-slate-400" />}
              <span>{copiedLink ? 'Link Copied!' : 'Share Profile'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-10">

        {/* 1. Author Hero Profile Card */}
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white border border-slate-800 shadow-2xl p-6 sm:p-10">
          {/* Subtle decorative background gradient */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-8 text-center md:text-left">
            {/* Author Avatar / Monogram with Verified Badge */}
            <div className="relative flex-shrink-0">
              <div 
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-tr from-rose-600 via-rose-500 to-blue-600 text-white font-bold flex items-center justify-center font-display text-4xl sm:text-5xl shadow-2xl border-4 border-slate-800/80"
                aria-label="Tony Odijie verified author avatar"
                role="img"
              >
                {author.avatarPlaceholderText}
              </div>
              <div className="absolute -bottom-2 -right-2 p-1.5 rounded-full bg-emerald-500 text-white border-2 border-slate-900 shadow-lg" title="Verified Author & Publisher">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            {/* Author Identity Details */}
            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  Verified Publisher & Author
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center space-x-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>E-E-A-T Verified</span>
                </span>
              </div>

              <div>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-extrabold tracking-tight text-white">
                  {author.name}
                </h1>
                <p className="text-sm sm:text-base text-rose-400 font-semibold mt-1">
                  {author.jobTitle}
                </p>
              </div>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                {author.shortDescription}
              </p>

              {/* Quick Actions & Meta */}
              <div className="pt-3 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <a
                  href="#articles"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('articles-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm flex items-center space-x-2 transition-all shadow-lg hover:shadow-rose-600/30 active:scale-95 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Articles by Tony ({authorArticles.length})</span>
                </a>

                <a
                  href={`mailto:${author.verifiedContact.email}`}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs sm:text-sm flex items-center space-x-2 transition-all border border-slate-700 active:scale-95"
                >
                  <Mail className="w-4 h-4 text-rose-400" />
                  <span>Contact Tony</span>
                </a>

                <button
                  onClick={() => setTab('smart-test-hub')}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs sm:text-sm flex items-center space-x-2 transition-all border border-slate-700 active:scale-95"
                >
                  <GraduationCap className="w-4 h-4 text-amber-400" />
                  <span>Smart Test Hub</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Interactive Section Nav / Quick Jump */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800 scrollbar-none">
          {[
            { id: 'bio', label: 'Biography', icon: User },
            { id: 'background', label: 'Education & Background', icon: GraduationCap },
            { id: 'experience', label: 'Experience', icon: Briefcase },
            { id: 'expertise', label: 'Areas of Expertise', icon: Code },
            { id: 'projects', label: 'Selected Work & Projects', icon: Layers },
            { id: 'articles', label: `Published Articles (${authorArticles.length})`, icon: BookOpen }
          ].map(tabItem => {
            const Icon = tabItem.icon;
            const isActive = activeSection === tabItem.id;
            return (
              <button
                key={tabItem.id}
                onClick={() => {
                  setActiveSection(tabItem.id as any);
                  const el = document.getElementById(`${tabItem.id}-section`);
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center space-x-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-rose-600 text-white shadow-md'
                    : isDarkMode
                      ? 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-850 border border-slate-800'
                      : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3. Main Biography Section */}
        <section id="bio-section" className="space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                About Tony Odijie
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Official Author & Publisher Biography
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
            {author.fullBiography.map((paragraph, idx) => (
              <p key={idx} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </div>
        </section>

        {/* 4. Professional Background & Education */}
        <section id="background-section" className="space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                Professional Background
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Academic foundation and software engineering evolution
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center space-x-3 text-rose-600 dark:text-rose-400">
                <GraduationCap className="w-6 h-6" />
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">Academic Foundation</h3>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {author.professionalBackground[0]}
              </p>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400">
                <strong>Institution:</strong> University of Benin (UNIBEN), Nigeria<br />
                <strong>Degree:</strong> Bachelor of Science (B.Sc.) in Industrial Chemistry
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center space-x-3 text-blue-600 dark:text-blue-400">
                <Code className="w-6 h-6" />
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">Self-Directed IT Mastery</h3>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {author.professionalBackground[1]}
              </p>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400">
                <strong>Core Focus:</strong> Practical problem solving through scalable software and digital tools.
              </div>
            </div>
          </div>
        </section>

        {/* 5. Experience */}
        <section id="experience-section" className="space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                Experience
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Professional journey in software development, digital platforms, and media
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
            {author.experience.map((paragraph, idx) => (
              <p key={idx} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </div>
        </section>

        {/* 6. Areas of Expertise */}
        <section id="expertise-section" className="space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <Code className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                Areas of Expertise
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Core competencies verified in professional practice
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {author.areasOfExpertise.map((skill, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/80 shadow-sm flex items-center space-x-2.5 transition-all hover:border-rose-500/40 hover:shadow-md"
              >
                <div className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {skill}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Selected Work & Projects */}
        <section id="projects-section" className="space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                Selected Work & Projects
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Applications, examination platforms, and software solutions
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {author.selectedProjects.map((project, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-mono font-bold text-rose-600 dark:text-rose-400 tracking-wider">
                      {project.category}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {project.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {project.description}
                  </p>
                </div>

                {project.link && (
                  <button
                    onClick={() => {
                      if (project.link === '/smart-test-hub') setTab('smart-test-hub');
                      else if (project.link === '/tonygists-mail') setTab('tonygists-mail');
                      else if (project.link === '/products') setTab('products');
                      else if (project.link === '/') setTab('home');
                      else setTab('home');
                    }}
                    className="pt-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center space-x-1 self-start cursor-pointer"
                  >
                    <span>Explore project details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 8. Articles Written by Tony Odijie */}
        <section id="articles-section" className="space-y-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
                  Articles Written by Tony Odijie
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Author archive covering technology, education, CBT systems, and news
                </p>
              </div>
            </div>

            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full self-start sm:self-auto">
              {filteredArticles.length} {filteredArticles.length === 1 ? 'Article' : 'Articles'} Available
            </span>
          </div>

          {/* Search & Category Filter Controls */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Tony's articles by title, topic, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-rose-500 transition-colors"
              />
            </div>

            <div className="flex items-center space-x-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              <Filter className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="text-xs rounded-xl px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Articles Grid */}
          {loadingPosts ? (
            <div className="py-12 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-rose-500 animate-spin mx-auto" />
              <p className="text-xs font-mono text-slate-500">Loading author articles...</p>
            </div>
          ) : filteredArticles.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No articles matched your search query</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="text-xs text-rose-500 font-bold hover:underline"
              >
                Clear search filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredArticles.slice(0, visibleArticleCount).map(post => {
                const cleanSummary = post.summary 
                  ? post.summary.replace(/<[^>]*>?/gm, '').trim()
                  : (post.content ? post.content.replace(/<[^>]*>?/gm, '').trim().substring(0, 140) : '');

                return (
                  <article
                    key={post.id}
                    onClick={() => handleArticleClick(post)}
                    className="group rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/90 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between cursor-pointer hover:-translate-y-1 hover:border-rose-500/40 text-left"
                  >
                    <div>
                      {/* Featured Post Image */}
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img
                          referrerPolicy="no-referrer"
                          src={getUniquePostImage(post.title, post.category, post.imageUrl, post.content)}
                          alt={post.imageAlt || post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-slate-950/80 backdrop-blur-md text-white border border-white/10">
                            {post.category || 'General'}
                          </span>
                        </div>
                      </div>

                      {/* Content details */}
                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center space-x-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="flex items-center space-x-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{formatDate(post.publishedAt)}</span>
                          </span>
                          <span>&bull;</span>
                          <span className="text-rose-500 font-semibold">Written by Tony Odijie</span>
                        </div>

                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors line-clamp-2 leading-snug">
                          {post.title}
                        </h3>

                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                          {cleanSummary}
                        </p>
                      </div>
                    </div>

                    <div className="p-5 pt-0 flex items-center justify-between border-t border-slate-100 dark:border-slate-800/60 mt-2">
                      <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 group-hover:translate-x-1 transition-transform inline-flex items-center space-x-1">
                        <span>Read full article</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Load More Button */}
          {filteredArticles.length > visibleArticleCount && (
            <div className="text-center pt-4">
              <button
                onClick={() => setVisibleArticleCount(prev => prev + 6)}
                className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-rose-600 text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
              >
                Load More Articles ({filteredArticles.length - visibleArticleCount} remaining)
              </button>
            </div>
          )}
        </section>

        {/* 9. Contact & Editorial Transparency */}
        <section className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-100 via-white to-rose-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-rose-500" />
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  Editorial Transparency & Publisher Contact
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Tony Odijie actively reviews and maintains technical accuracy across TonyGists Media & Tech Hub. For inquiries regarding editorial standards, software collaborations, or CBT installations, get in touch directly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`mailto:${author.verifiedContact.email}`}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-2 transition-all shadow-md active:scale-95"
              >
                <Mail className="w-4 h-4" />
                <span>{author.verifiedContact.email}</span>
              </a>

              <a
                href={author.verifiedContact.website}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs flex items-center space-x-2 transition-all border border-slate-700 active:scale-95"
              >
                <Globe className="w-4 h-4 text-blue-400" />
                <span>Official Website</span>
                <ExternalLink className="w-3 h-3 ml-0.5 text-slate-400" />
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
};
