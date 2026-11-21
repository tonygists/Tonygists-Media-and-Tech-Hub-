import React, { useState, useEffect } from 'react';
import { 
  Briefcase, MessageSquare, Award, Target, Eye, Users, 
  MapPin, Phone, Mail, Send, ChevronRight, CheckCircle, Clock,
  ArrowLeft, Home, Globe, Share2, Twitter, Facebook, Linkedin, Youtube, Github, Instagram,
  Code, BookOpen, ShieldCheck, Cpu
} from 'lucide-react';
import { PortfolioItem, SiteSettings, AboutMember } from '../../types';
import { fetchPortfolio, fetchSiteSettings, saveInquiry, fetchAboutMembers, subscribeToAboutMembers, DEFAULT_ABOUT_MEMBERS } from '../../lib/db';
import { FALLBACK_PORTFOLIO } from '../../data/mockData';
import { TestimonialCarousel } from '../TestimonialCarousel';
import { resolveAllSocialLinks, SocialIcon } from '../../lib/socialUtils';

export function formatWhatsAppNumber(num: string): string {
  if (!num) return '2347058016223';
  let clean = num.replace(/[^0-9]/g, '');
  if (!clean) return '2347058016223';
  if (clean.startsWith('234')) {
    let rest = clean.slice(3);
    if (rest.startsWith('0')) {
      rest = rest.slice(1);
    }
    return '234' + rest;
  }
  if (clean.startsWith('0')) {
    return '234' + clean.slice(1);
  }
  if (clean.length === 10) {
    return '234' + clean;
  }
  return clean;
}

interface OtherViewsProps {
  viewType: 'portfolio' | 'about' | 'contact';
  isDarkMode: boolean;
  setTab?: (tab: string, itemId?: string | null, postId?: string | null) => void;
  siteSettings: SiteSettings | null;
}

const PortfolioCard: React.FC<{ item: PortfolioItem }> = ({ item }) => {
  const [activeImage, setActiveImage] = useState(item.featuredImageUrl || item.imageUrl || '');
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    setActiveImage(item.featuredImageUrl || item.imageUrl || '');
  }, [item.featuredImageUrl, item.imageUrl]);

  const displayImage = activeImage || item.featuredImageUrl || item.imageUrl || 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800';
  const displayTitle = item.title;
  const displayCategory = item.category || 'Case Study';
  const displayDesc = item.shortDescription || item.description || '';
  const displayTestimonial = item.testimonialQuote || item.testimonial || '';
  const displayCaseStudy = item.caseStudyContent || item.caseStudy || '';
  const displayImages = item.additionalImages || item.images || [];

  return (
    <>
      <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden hover:border-rose-500/30 transition-all flex flex-col justify-between shadow-sm hover:shadow-md">
        <div className="space-y-4 text-left">
          <div className="relative h-48 overflow-hidden bg-slate-950">
            <img 
              referrerPolicy="no-referrer" 
              src={displayImage || undefined} 
              alt={displayTitle} 
              className="w-full h-full object-cover transition-all duration-300" 
            />
            <span className="absolute top-4 left-4 bg-slate-900/90 text-white font-mono text-[9px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-md border border-slate-700">
              {displayCategory}
            </span>
          </div>

          <div className="p-6 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center space-x-1.5 text-xs text-slate-500 font-mono leading-none">
                <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Completed: {item.completionDate || '2025'}</span>
              </div>
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-snug">{displayTitle}</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">{displayDesc}</p>
            
            {displayTestimonial && (
              <div className="border-l-2 border-rose-500 bg-rose-500/5 p-3 rounded-r-lg text-xs italic text-slate-600 dark:text-slate-300">
                "{displayTestimonial}"
                <p className="not-italic text-[10px] font-bold text-rose-500 mt-1">&mdash; {item.clientName || 'Client Representative'}</p>
              </div>
            )}

            {/* Project Gallery Thumbnails */}
            {displayImages.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <span className="text-[9px] text-slate-500 uppercase font-mono tracking-wider block font-bold">Case Study Gallery ({displayImages.length + 1} images)</span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    onClick={() => setActiveImage(item.featuredImageUrl || item.imageUrl || '')}
                    className={`w-12 h-10 rounded border overflow-hidden flex-shrink-0 cursor-pointer transition-all ${
                      activeImage === (item.featuredImageUrl || item.imageUrl) ? 'border-rose-500 scale-102 ring-2 ring-rose-500/25' : 'border-slate-300 dark:border-slate-800'
                    }`}
                  >
                    <img referrerPolicy="no-referrer" src={item.featuredImageUrl || item.imageUrl || undefined} alt="main" className="w-full h-full object-cover" />
                  </button>
                  {displayImages.map((imgUrl, imgIdx) => (
                    <button
                      key={imgIdx}
                      onClick={() => setActiveImage(imgUrl)}
                      className={`w-12 h-10 rounded border overflow-hidden flex-shrink-0 cursor-pointer transition-all ${
                        activeImage === imgUrl ? 'border-rose-500 scale-102 ring-2 ring-rose-500/25' : 'border-slate-300 dark:border-slate-800'
                      }`}
                    >
                      <img referrerPolicy="no-referrer" src={imgUrl || undefined} alt={`gallery-${imgIdx}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 text-left flex items-center justify-between">
          <div className="text-xs font-mono text-slate-500">
            Client: <span className="text-slate-800 dark:text-slate-300 font-semibold">{item.clientName || 'Verified Corporate'}</span>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-gradient-to-r from-blue-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg flex items-center space-x-1 cursor-pointer transition-all active:scale-95 shadow-sm"
          >
            <span>View Case Study</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Case Study Full Modal View */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-3xl w-full text-left max-h-[90vh] overflow-y-auto shadow-2xl space-y-6 text-slate-100">
            <button 
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded-full hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 rotate-90" />
            </button>

            <div className="space-y-2 border-b border-slate-800 pb-4 pr-10">
              <span className="text-xs font-mono font-bold text-rose-500 uppercase tracking-wider">{displayCategory} Case Study</span>
              <h2 className="text-2xl font-display font-bold text-white">{displayTitle}</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400 pt-1">
                <span>Client: <strong className="text-white">{item.clientName || 'Enterprise Client'}</strong></span>
                <span>•</span>
                <span>Completed: <strong className="text-white">{item.completionDate || '2025'}</strong></span>
              </div>
            </div>

            {/* Featured Image */}
            <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 h-64 md:h-80">
              <img referrerPolicy="no-referrer" src={displayImage || undefined} alt={displayTitle} className="w-full h-full object-cover" />
            </div>

            {/* Gallery thumbnails */}
            {displayImages.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-mono uppercase text-slate-400 font-bold">Project Images Gallery</span>
                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                  <button
                    onClick={() => setActiveImage(item.featuredImageUrl || item.imageUrl || '')}
                    className={`w-20 h-14 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                      activeImage === (item.featuredImageUrl || item.imageUrl) ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-slate-800'
                    }`}
                  >
                    <img referrerPolicy="no-referrer" src={item.featuredImageUrl || item.imageUrl || undefined} alt="thumb" className="w-full h-full object-cover" />
                  </button>
                  {displayImages.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveImage(img)}
                      className={`w-20 h-14 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                        activeImage === img ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-slate-800'
                      }`}
                    >
                      <img referrerPolicy="no-referrer" src={img || undefined} alt={`thumb-${i}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Case Study Overview */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold uppercase font-mono text-slate-300">Executive Summary</h4>
              <p className="text-sm text-slate-300 leading-relaxed">{displayDesc}</p>
            </div>

            {/* Deep Case Study Content */}
            {displayCaseStudy && (
              <div className="space-y-3 pt-4 border-t border-slate-800/80">
                <h4 className="text-sm font-bold uppercase font-mono text-slate-300">Detailed Implementation & Architecture</h4>
                <div className="text-sm text-slate-300 leading-relaxed space-y-3 whitespace-pre-wrap font-sans bg-slate-950 p-4 rounded-xl border border-slate-850">
                  {displayCaseStudy}
                </div>
              </div>
            )}

            {/* Testimonial Quote */}
            {displayTestimonial && (
              <div className="bg-rose-950/20 border-l-4 border-rose-500 p-4 rounded-r-2xl space-y-1">
                <p className="text-sm italic text-slate-200">"{displayTestimonial}"</p>
                <p className="text-xs font-bold font-mono text-rose-400">&mdash; Client Testimonial ({item.clientName || 'Official Board'})</p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setIsModalOpen(false)}
                className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl cursor-pointer transition-colors"
              >
                Close Case Study
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OtherViews: React.FC<OtherViewsProps> = ({ viewType, isDarkMode, setTab, siteSettings }) => {
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(siteSettings);
  const [members, setMembers] = useState<AboutMember[]>([]);

  useEffect(() => {
    if (siteSettings) {
      setSettings(siteSettings);
    }
  }, [siteSettings]);
  
  // Real-time synchronization for Technical Specialists from Firestore single source of truth
  useEffect(() => {
    const unsubscribe = subscribeToAboutMembers((memberList) => {
      setMembers(memberList || []);
    });
    return () => unsubscribe();
  }, []);

  // Contact Form
  const [contactData, setContactData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function loadResources() {
      try {
        const portList = await fetchPortfolio();
        const publishedList = portList.filter(p => p.published !== false);
        setPortfolio(publishedList.length > 0 ? publishedList : FALLBACK_PORTFOLIO);
      } catch (err) {
        console.warn("Failed to load portfolio:", err);
        setPortfolio(FALLBACK_PORTFOLIO);
      }
      
      if (!siteSettings) {
        try {
          const siteSet = await fetchSiteSettings();
          setSettings(siteSet);
        } catch (err) {
          console.warn("Failed to load site settings:", err);
        }
      }

      try {
        const memberList = await fetchAboutMembers();
        setMembers(memberList || []);
      } catch (err) {
        console.warn("Failed to load about members:", err);
        setMembers([]);
      }
    }
    loadResources();
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactData.name || !contactData.email || !contactData.message) {
      alert("Please enter all required fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      await saveInquiry({
        name: contactData.name,
        email: contactData.email,
        phone: contactData.phone,
        subject: contactData.subject || 'General Contact',
        message: contactData.message
      });

      setSuccessMsg("Success! We have recorded your support ticket. One of our engineers will reply to you soon.");
      setContactData({
        name: '',
        email: '',
        phone: '',
        subject: '',
        message: ''
      });
      setTimeout(() => setSuccessMsg(''), 8500);
    } catch (err) {
      alert("Inquiry submission error. Databases blocked check.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentSettings = {
    id: 'main',
    heroTitle: settings?.heroTitle || 'TonyGists Media & Tech Hub',
    heroSubtitle: settings?.heroSubtitle || 'Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.',
    contactPhone: settings?.contactPhone || '+234 705 801 6223',
    contactEmail: settings?.contactEmail || 'tonygists@gmail.com',
    whatsappNumber: settings?.whatsappNumber || '2347058016223',
    aboutMission: settings?.aboutMission || 'To synthesize premium media news storytelling with modern software systems. We strive to provide Nigerian educational centers with anti-cheat computer-based testing suites and graded portals that eliminate administrative stress and bias.',
    aboutVision: settings?.aboutVision || 'To represent the premium developer and technical solutions hub for universities, high schools, and merchant enterprises in Nigeria. We lead the migration to transparent, cloud-configured databases.',
    aboutEstablishedYear: settings?.aboutEstablishedYear || '2018',
    aboutEstablishedDesc: settings?.aboutEstablishedDesc || 'Started as TonyGists syndications platform, expanding into advanced software engineering.',
    aboutLicensesCount: settings?.aboutLicensesCount || '2.5K+',
    aboutLicensesDesc: settings?.aboutLicensesDesc || 'Active examinations and portal checkouts deployed across regional campuses.',
    aboutHeroTitle: settings?.aboutHeroTitle || "Pioneering West Africa's Digital Media & CBT Systems",
    aboutHeroSubtitle: settings?.aboutHeroSubtitle || 'TonyGists Media & Tech Hub combines high-reliability software architectures, automated examination infrastructure, and authoritative regional news publishing under one synchronized ecosystem.',
    aboutWhoWeAreTitle: settings?.aboutWhoWeAreTitle || 'Who We Are',
    aboutWhoWeAreText: settings?.aboutWhoWeAreText || 'Established with a commitment to engineering excellence and digital empowerment, TonyGists serves schools, corporate institutions, and everyday users across Nigeria and Africa. We develop custom Computer-Based Testing (CBT) engines, automate academic result verification systems, deploy secure Virtual Top-Up (VTU) utilities, and curate regional technical & Christian devotional journalism.',
    aboutSystemsCardTitle: settings?.aboutSystemsCardTitle || 'Engineering Reliable Systems for Education & Enterprise',
    aboutSystemsCardText: settings?.aboutSystemsCardText || 'From automated examination timer engines to real-time SMS API billing scripts, our code is audited for high performance, zero downtime, and instant transaction verification.',
    contactAddress: settings?.contactAddress || 'Lagos Island Media Suites, Lagos City, Nigeria',
    contactBranches: settings?.contactBranches || 'BRANCHES: ABUJA // PORT HARCOURT',
    aboutPhoto: settings?.aboutPhoto || settings?.aboutImage || '',
    contactPhoto: settings?.contactPhoto || settings?.contactImage || '',
    socialFacebookUrl: settings?.socialFacebookUrl || 'https://facebook.com/tonygists',
    socialTwitterUrl: settings?.socialTwitterUrl || 'https://twitter.com/tonygists',
    socialLinkedinUrl: settings?.socialLinkedinUrl || 'https://linkedin.com/company/tonygists',
    socialYoutubeUrl: settings?.socialYoutubeUrl || 'https://youtube.com/@tonygists',
    socialWhatsappUrl: settings?.socialWhatsappUrl || 'https://wa.me/2347058016223',
    socialInstagramUrl: settings?.socialInstagramUrl || 'https://instagram.com/tonygists',
    socialTikTokUrl: settings?.socialTikTokUrl || '',
    socialTelegramUrl: settings?.socialTelegramUrl || '',
    socialThreadsUrl: settings?.socialThreadsUrl || '',
    socialGithubUrl: settings?.socialGithubUrl || '',
    socialDiscordUrl: settings?.socialDiscordUrl || '',
    socialWebsiteUrl: settings?.socialWebsiteUrl || '',
    customSocialLinks: settings?.customSocialLinks || []
  };

  const handleHomeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    if (setTab) setTab('home');
  };

  return (
    <div className={`py-8 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      
      {/* ==========================================
          A. PORTFOLIO SHOWCASE
          ========================================== */}
      {viewType === 'portfolio' && (
        <div className="space-y-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-fadeIn">
          
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <span className="text-rose-500 font-mono text-xs uppercase tracking-widest font-bold">Case Studies</span>
            <h1 className="text-3xl md:text-5xl font-display font-medium text-slate-900 dark:text-white">Completed Integrations</h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
              Explore some of our nationally deployed computer assessment complexes, academic portals, and financial top-up platforms. We build systems that perform under heavy concurrent loads.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {portfolio.map((item) => (
              <PortfolioCard key={item.id} item={item} />
            ))}
          </div>

          {/* Dynamic Testimonials Carousel */}
          <div className="pt-6">
            <TestimonialCarousel isDarkMode={isDarkMode} />
          </div>

        </div>
      )}

      {/* ==========================================
          B. ABOUT US PAGE
          ========================================== */}
      {viewType === 'about' && (
        <div className="space-y-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-fadeIn">
          
          {/* Top Breadcrumbs & Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <nav className="flex items-center space-x-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <a href="/" onClick={handleHomeClick} className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center space-x-1">
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </a>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-900 dark:text-white font-semibold">About Tonygists</span>
            </nav>

            <a
              href="/"
              onClick={handleHomeClick}
              className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-all w-fit shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </a>
          </div>

          {/* Main Clean White Background Container */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 md:p-14 shadow-sm space-y-14">
            
            <div className="text-center max-w-3xl mx-auto space-y-4">
              <span className="text-rose-600 dark:text-rose-400 font-mono text-xs uppercase tracking-widest font-bold bg-rose-500/10 px-3 py-1 rounded-full">About Tonygists</span>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold text-slate-900 dark:text-white tracking-tight">{currentSettings.aboutHeroTitle}</h1>
              <p className="text-slate-600 dark:text-slate-300 text-sm md:text-base leading-relaxed whitespace-pre-line">
                {currentSettings.aboutHeroSubtitle}
              </p>
            </div>

            {/* Introduction & Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center border-t border-slate-100 dark:border-slate-800/80 pt-10">
              <div className="space-y-6">
                <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">{currentSettings.aboutWhoWeAreTitle}</h2>
                <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-line">
                  {currentSettings.aboutWhoWeAreText}
                </p>
                
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <p className="font-display font-bold text-2xl text-rose-600 dark:text-rose-400">{currentSettings.aboutEstablishedYear}</p>
                    <h4 className="text-slate-900 dark:text-white text-xs font-bold font-mono">ESTABLISHED</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">{currentSettings.aboutEstablishedDesc}</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <p className="font-display font-bold text-2xl text-blue-600 dark:text-blue-400">{currentSettings.aboutLicensesCount}</p>
                    <h4 className="text-slate-900 dark:text-white text-xs font-bold font-mono">DEPLOYED LICENSES</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">{currentSettings.aboutLicensesDesc}</p>
                  </div>
                </div>
              </div>

              {currentSettings.aboutPhoto ? (
                <div className="rounded-3xl overflow-hidden h-72 sm:h-96 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-lg">
                  <img 
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={currentSettings.aboutPhoto || undefined} 
                    alt="About Tonygists Headquarters" 
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>
              ) : (
                <div className="rounded-3xl p-8 bg-gradient-to-br from-slate-900 to-slate-950 text-white border border-slate-800 flex flex-col justify-center space-y-6 h-72 sm:h-96 shadow-lg">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                    <Award className="w-6 h-6" />
                  </div>
                  <h3 className="font-display font-bold text-2xl">{currentSettings.aboutSystemsCardTitle}</h3>
                  <p className="text-slate-400 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                    {currentSettings.aboutSystemsCardText}
                  </p>
                </div>
              )}
            </div>

            {/* Mission & Vision */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-100 dark:border-slate-800/80 pt-10">
              <div className="p-8 rounded-3xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">Our Mission</h3>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
                  {currentSettings.aboutMission}
                </p>
              </div>

              <div className="p-8 rounded-3xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Eye className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">Our Vision</h3>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
                  {currentSettings.aboutVision}
                </p>
              </div>
            </div>

            {/* Core Services Breakdown */}
            <div className="space-y-6 border-t border-slate-100 dark:border-slate-800/80 pt-10">
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">Our Core Services</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <Cpu className="w-7 h-7 text-rose-600 dark:text-rose-400" />
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">CBT Exam Software</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">Custom offline/online practice testing systems with instant grading and randomized question databases.</p>
                </div>
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <Code className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">Portal & Result Systems</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">Automated result checker scratch pin generators, student portal gradebooks, and school record software.</p>
                </div>
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <ShieldCheck className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">VTU & Billing Scripts</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">Production-ready data reselling scripts, automated airtime dispensing portals, and wallet integrations.</p>
                </div>
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <BookOpen className="w-7 h-7 text-purple-600 dark:text-purple-400" />
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">Digital Media Journalism</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">Authoritative regional tech reviews, Christian devotional booklets, and timely educational news updates.</p>
                </div>
              </div>
            </div>

            {/* Team Specialists */}
            {(() => {
              const activeMembers = (members && members.length > 0 ? members : DEFAULT_ABOUT_MEMBERS)
                .filter(m => m.published !== false)
                .sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));

              if (activeMembers.length === 0) return null;

              return (
                <div className="space-y-6 border-t border-slate-100 dark:border-slate-800/80 pt-10">
                  <div className="space-y-1 text-left">
                    <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">Our Leadership & Technical Specialists</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Verified system architects, engineers, and educational solution consultants.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {activeMembers.map(member => (
                      <div key={member.id || member.name} className="bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm hover:shadow-md transition-shadow">
                        <div className="h-48 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 relative">
                          <img loading="lazy" referrerPolicy="no-referrer" src={member.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'} alt={member.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">{member.name}</h4>
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 font-mono font-bold uppercase tracking-wider">{member.role}</p>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed min-h-[3rem] line-clamp-4">{member.bio}</p>

                        {/* Skills / Specialization Tags */}
                        {member.skills && member.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2">
                            {member.skills.map((skill, idx) => (
                              <span key={idx} className="px-2 py-0.5 text-[10px] font-mono font-medium rounded-md bg-slate-200/70 dark:bg-slate-850 text-slate-700 dark:text-slate-300">
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Social Links */}
                        {member.socialLinks && (member.socialLinks.linkedin || member.socialLinks.twitter || member.socialLinks.github || member.socialLinks.email || member.socialLinks.website) && (
                          <div className="flex items-center space-x-3 pt-3 border-t border-slate-200/60 dark:border-slate-900 text-slate-500 dark:text-slate-400 text-xs">
                            {member.socialLinks.linkedin && (
                              <a href={member.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors" title="LinkedIn">
                                LinkedIn
                              </a>
                            )}
                            {member.socialLinks.twitter && (
                              <a href={member.socialLinks.twitter} target="_blank" rel="noopener noreferrer" className="hover:text-blue-400 transition-colors" title="Twitter / X">
                                Twitter
                              </a>
                            )}
                            {member.socialLinks.github && (
                              <a href={member.socialLinks.github} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors" title="GitHub">
                                GitHub
                              </a>
                            )}
                            {member.socialLinks.email && (
                              <a href={`mailto:${member.socialLinks.email}`} className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors" title="Email">
                                Email
                              </a>
                            )}
                            {member.socialLinks.website && (
                              <a href={member.socialLinks.website} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="Website">
                                Web
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Global Social Media Links */}
            {resolveAllSocialLinks(currentSettings).length > 0 && (
              <div className="space-y-4 border-t border-slate-100 dark:border-slate-800/80 pt-10">
                <div className="flex items-center justify-between">
                  <div className="space-y-1 text-left">
                    <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">Connect With Us On Social Media</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Official media channels and verified organizational handles.</p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 font-bold bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                    {resolveAllSocialLinks(currentSettings).length} Links
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  {resolveAllSocialLinks(currentSettings).map((link) => (
                    <a 
                      key={link.id}
                      href={link.url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-200 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 transition-all shadow-sm text-xs font-semibold" 
                      title={`${link.platform} Profile`}
                    >
                      <SocialIcon platform={link.platform} url={link.url} emoji={link.iconEmoji} className="w-4 h-4" />
                      <span>{link.platform}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* Bottom Back to Home Button */}
          <div className="flex justify-center pt-2">
            <a
              href="/"
              onClick={handleHomeClick}
              className="inline-flex items-center space-x-2 px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </a>
          </div>

        </div>
      )}

      {/* ==========================================
          C. CONTACT US PAGE
          ========================================== */}
      {viewType === 'contact' && (
        <div className="space-y-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-fadeIn">
          
          {/* Top Breadcrumbs & Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <nav className="flex items-center space-x-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <a href="/" onClick={handleHomeClick} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center space-x-1">
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </a>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-900 dark:text-white font-semibold">Contact Tonygists</span>
            </nav>

            <a
              href="/"
              onClick={handleHomeClick}
              className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-all w-fit shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </a>
          </div>

          {/* Main Clean White Background Container */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 md:p-14 shadow-sm space-y-12">
            
            <div className="text-center max-w-3xl mx-auto space-y-4">
              <span className="text-blue-600 dark:text-blue-400 font-mono text-xs uppercase tracking-widest font-bold bg-blue-500/10 px-3 py-1 rounded-full">Contact Tonygists</span>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold text-slate-900 dark:text-white tracking-tight">Get In Touch With Our Team</h1>
              <p className="text-slate-600 dark:text-slate-300 text-sm md:text-base leading-relaxed">
                Whether you need technical guidance on CBT examination software, require a customized school portal quotation, or wish to submit advertising inquiries, our support coordinators are ready to assist.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start border-t border-slate-100 dark:border-slate-800/80 pt-10">
              
              {/* Left Column: Contact Information details */}
              <div className="lg:col-span-5 space-y-8 text-left">
                
                <div className="space-y-6">
                  
                  {/* Office Address */}
                  <div className="flex items-start space-x-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-rose-600/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">Office Address</h4>
                      <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 leading-relaxed font-medium">{currentSettings.contactAddress}</p>
                      <p className="text-slate-500 dark:text-slate-500 text-[10px] font-mono mt-1">{currentSettings.contactBranches}</p>
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div className="flex items-start space-x-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <Phone className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">Phone Number</h4>
                      <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 leading-relaxed font-medium">{currentSettings.contactPhone}</p>
                      <a 
                        href={`https://wa.me/${formatWhatsAppNumber(currentSettings.whatsappNumber)}`} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="inline-block mt-1 text-xs text-rose-600 dark:text-rose-400 font-bold hover:underline"
                      >
                        Chat with us on WhatsApp &rarr;
                      </a>
                    </div>
                  </div>

                  {/* Contact Email */}
                  <div className="flex items-start space-x-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">Contact Email</h4>
                      <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 leading-relaxed font-medium">{currentSettings.contactEmail}</p>
                      <p className="text-slate-500 dark:text-slate-500 text-[10px] mt-0.5">Guaranteed engineering responses within 2 business hours.</p>
                    </div>
                  </div>

                </div>

                {/* Social Media Icons */}
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-xs text-slate-900 dark:text-white uppercase tracking-wider">Connect On Social Media</h4>
                    <span className="text-[10px] font-mono text-slate-400 font-bold">
                      {resolveAllSocialLinks(currentSettings).length} Official Links
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {resolveAllSocialLinks(currentSettings).map((link) => (
                      <a 
                        key={link.id}
                        href={link.url} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 transition-all shadow-sm text-xs font-semibold" 
                        title={`${link.platform} Profile`}
                      >
                        <SocialIcon platform={link.platform} url={link.url} emoji={link.iconEmoji} className="w-4 h-4" />
                        <span>{link.platform}</span>
                      </a>
                    ))}
                  </div>
                </div>

                {/* Contact Image or Office Location Card */}
                {currentSettings.contactPhoto ? (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-sm relative group">
                    <img 
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      src={currentSettings.contactPhoto || undefined} 
                      alt="TonyGists Contact & Operations Desk" 
                      className="w-full h-56 object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent flex items-end p-4">
                      <div>
                        <p className="text-white text-xs font-bold font-display">TonyGists Operations & Support Desk</p>
                        <p className="text-slate-300 text-[11px] font-mono">{currentSettings.contactAddress}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 relative shadow-sm">
                    <div className="p-6 text-center space-y-2 relative z-10 bg-gradient-to-b from-slate-900/90 to-slate-950/95">
                      <MapPin className="w-8 h-8 text-rose-500 mx-auto animate-bounce" />
                      <h4 className="text-white font-display font-bold text-sm">Google Maps Coordinates Placeholder</h4>
                      <p className="text-slate-400 text-xs">{currentSettings.contactAddress}</p>
                      <div className="inline-block px-3 py-1 rounded-full bg-slate-800 text-[11px] text-slate-300 font-mono mt-2">
                        Latitude: 6.4541° N | Longitude: 3.4246° E
                      </div>
                    </div>
                    <div className="h-28 bg-grid-pattern opacity-15 w-full"></div>
                  </div>
                )}

              </div>

              {/* Right Column: Contact Form */}
              <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 md:p-10 rounded-3xl text-left space-y-6">
                
                <div className="space-y-1">
                  <h3 className="font-display font-bold text-2xl text-slate-900 dark:text-white">Send Us A Message</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">Fill out the form below and our software engineering desk will get back to you promptly.</p>
                </div>

                {successMsg ? (
                  <div className="py-12 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-8 text-center space-y-4">
                    <CheckCircle className="w-14 h-14 text-emerald-500 mx-auto" />
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white">Message Sent Successfully!</h4>
                    <p className="text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-medium max-w-md mx-auto">{successMsg}</p>
                    <button 
                      onClick={() => setSuccessMsg('')} 
                      className="mt-4 px-5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-5 text-xs font-semibold">
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-slate-700 dark:text-slate-300 block">Your Name *</label>
                        <input 
                          type="text" 
                          required
                          value={contactData.name}
                          onChange={(e) => setContactData({...contactData, name: e.target.value})}
                          placeholder="Enter your full name"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-slate-700 dark:text-slate-300 block">Email Address *</label>
                        <input 
                          type="email" 
                          required
                          value={contactData.email}
                          onChange={(e) => setContactData({...contactData, email: e.target.value})}
                          placeholder="you@example.com"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-slate-700 dark:text-slate-300 block">Phone Number</label>
                        <input 
                          type="text" 
                          value={contactData.phone}
                          onChange={(e) => setContactData({...contactData, phone: e.target.value})}
                          placeholder="+234 705 801 6223"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-slate-700 dark:text-slate-300 block">Subject *</label>
                        <input 
                          type="text" 
                          required
                          value={contactData.subject}
                          onChange={(e) => setContactData({...contactData, subject: e.target.value})}
                          placeholder="e.g. Inquiry regarding CBT software license"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-slate-700 dark:text-slate-300 block">Your Message *</label>
                      <textarea 
                        rows={6} 
                        required
                        value={contactData.message}
                        onChange={(e) => setContactData({...contactData, message: e.target.value})}
                        placeholder="Detail your inquiry, software requirements, or questions here..."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <button 
                      type="submit" 
                      disabled={isSubmitting}
                      className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-all cursor-pointer shadow-md text-sm"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSubmitting ? 'Sending Message...' : 'Submit Message'}</span>
                    </button>

                  </form>
                )}

              </div>

            </div>

          </div>

          {/* Bottom Back to Home Button */}
          <div className="flex justify-center pt-2">
            <a
              href="/"
              onClick={handleHomeClick}
              className="inline-flex items-center space-x-2 px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </a>
          </div>

        </div>
      )}

    </div>
  );
};
