import React, { useEffect } from 'react';
import { 
  CheckCircle2, 
  Sparkles, 
  ShieldCheck, 
  Zap, 
  Smartphone, 
  Globe, 
  FileText, 
  Share2, 
  Download, 
  Database, 
  Users, 
  Lock,
  ArrowRight,
  ExternalLink,
  Layers,
  BarChart3,
  Bell,
  Palette
} from 'lucide-react';

interface AboutFormsViewProps {
  onNavigateHome?: () => void;
}

export const AboutFormsView: React.FC<AboutFormsViewProps> = ({ onNavigateHome }) => {
  const currentDomain = typeof window !== 'undefined' ? window.location.origin : 'https://tonygists.name.ng';
  const pageUrl = `${currentDomain}/about`;

  // Update document SEO head metadata dynamically
  useEffect(() => {
    document.title = "About Tonygists Forms | Enterprise Online Form Builder & Surveys";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', 'Tonygists Forms is a modern, powerful, and user-friendly online form builder for registration forms, surveys, quizzes, applications, and feedback.');
    }
  }, []);

  const keyFeatures = [
    { name: "Drag-and-drop form builder", desc: "Intuitive interface to build customized forms without coding.", icon: Layers },
    { name: "Beautiful mobile-responsive forms", desc: "Optimized for seamless experience across mobile, tablet, and desktop.", icon: Smartphone },
    { name: "Real-time response collection", desc: "Instant submission processing and real-time dashboard updates.", icon: Zap },
    { name: "Multiple field types", desc: "Text, file upload, images, passport photo, digital signatures, ratings, and more.", icon: FileText },
    { name: "Conditional logic & smart workflows", desc: "Show or hide fields dynamically based on respondent answers.", icon: Sparkles },
    { name: "Email and push notifications", desc: "Instant alerts upon form completion and respondent auto-responders.", icon: Bell },
    { name: "Custom themes and branding", desc: "Header accent colors, custom logo headers, and background themes.", icon: Palette },
    { name: "QR code and shareable form links", desc: "Share via short links, embedded iframe tags, or custom QR codes.", icon: Share2 },
    { name: "Data export (Excel, CSV, PDF)", desc: "Download response data in Excel spreadsheets, CSV files, or PDF reports.", icon: Download },
    { name: "Secure cloud storage", desc: "Encrypted submission storage with high-availability cloud database infrastructure.", icon: Database },
    { name: "Team collaboration & admin management", desc: "Super admin portal and role-based permissions for form author teams.", icon: Users },
    { name: "Form synchronization between web & mobile apps", desc: "Seamless sync between web browser and mobile app instances.", icon: Globe },
    { name: "Analytics and response insights", desc: "Visual analytics cards, pie charts, and submission velocity graphs.", icon: BarChart3 },
    { name: "Multi-language support", desc: "Accessible globally across different languages and locale settings.", icon: Globe },
    { name: "Spam protection and secure submissions", desc: "Built-in rate limiting and anti-spam verification.", icon: Lock }
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-purple-500 selection:text-white">
      
      {/* Structured JSON-LD for SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "AboutPage",
            "name": "About Tonygists Forms",
            "url": pageUrl,
            "description": "Tonygists Forms is a modern, powerful, and user-friendly online form builder designed to help individuals, businesses, schools, churches, and organizations create professional forms in minutes.",
            "publisher": {
              "@type": "Organization",
              "name": "Tonygists",
              "url": currentDomain
            }
          })
        }}
      />

      {/* Top Header / Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => window.location.href = '/forms'}>
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white font-black text-xl shadow-md shadow-purple-200 dark:shadow-none">
              T
            </div>
            <div>
              <span className="font-black text-lg bg-gradient-to-r from-purple-700 to-indigo-600 bg-clip-text text-transparent block">
                Tonygists Forms
              </span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                Online Form Builder
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs font-bold">
            <a 
              href="/faq" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-slate-600 hover:text-purple-600 dark:text-slate-300 transition-colors hidden sm:inline-flex items-center gap-1"
            >
              <span>FAQ Page</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/forms"
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-200 dark:shadow-none transition-all flex items-center space-x-1.5"
            >
              <span>Open Form Builder</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 bg-gradient-to-b from-purple-900 via-indigo-900 to-slate-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(168,85,247,0.25),transparent_50%)] pointer-events-none" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6 relative z-10">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-purple-200">
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            <span>Official Information &amp; Platform Profile</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            About <span className="bg-gradient-to-r from-purple-300 via-pink-300 to-indigo-200 bg-clip-text text-transparent">Tonygists Forms</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Empowering individuals, schools, businesses, and organizations worldwide with next-generation form creation, live response analytics, and automated workflows.
          </p>

          <div className="pt-2 text-xs font-mono text-purple-300/80">
            <span>Canonical URL: </span>
            <code className="bg-slate-800/80 px-2.5 py-1 rounded-lg text-purple-200 border border-purple-500/30">
              {pageUrl}
            </code>
          </div>
        </div>
      </section>

      {/* Main Content Body */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        
        {/* Core Overview Card */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 shadow-xl border border-slate-200/80 dark:border-slate-800 space-y-6 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          
          <p className="first-letter:text-4xl first-letter:font-black first-letter:text-purple-600 first-letter:mr-2 leading-relaxed">
            <strong>Tonygists Forms</strong> is a modern, powerful, and user-friendly online form builder designed to help individuals, businesses, schools, churches, and organizations create professional forms in minutes. Whether you need registration forms, surveys, applications, quizzes, feedback forms, event bookings, payment forms, or data collection forms, Tonygists Forms provides everything you need in one secure platform.
          </p>

          <p>
            With its intuitive drag-and-drop interface, users can easily build customized forms without any coding knowledge. Responses are collected in real time, allowing you to view, manage, export, and analyze submissions from anywhere. Tonygists Forms also supports file uploads, conditional logic, email notifications, custom branding, QR code sharing, and seamless integration with websites and mobile applications.
          </p>

          <p>
            Designed for speed, reliability, and security, Tonygists Forms ensures that your data is protected while providing a smooth experience for both form creators and respondents. Forms are fully responsive, making them accessible on desktops, tablets, and smartphones.
          </p>

          <p>
            Whether you're collecting customer feedback, managing event registrations, processing job applications, conducting research, or gathering business data, Tonygists Forms simplifies the entire process with powerful features and an elegant user experience.
          </p>

        </div>

        {/* Key Features Grid */}
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              Key Features
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">
              Everything required to collect, process, and synchronize form data smoothly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {keyFeatures.map((feat, idx) => {
              const IconComp = feat.icon;
              return (
                <div 
                  key={idx}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition-all space-y-2"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                    <IconComp className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    {feat.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Closing Paragraph Banner */}
        <div className="bg-gradient-to-r from-purple-700 to-indigo-700 text-white rounded-3xl p-8 shadow-xl space-y-4 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-sm sm:text-base font-medium leading-relaxed">
              Tonygists Forms makes creating, sharing, and managing online forms simple, fast, and professional—empowering you to collect the information you need anytime, anywhere. Built by Tonygists, it is designed to deliver a reliable form-building experience for everyone, from individuals to large organizations.
            </p>
          </div>

          <a
            href="/forms"
            className="shrink-0 px-6 py-3.5 bg-white text-purple-900 hover:bg-purple-50 font-black text-xs rounded-2xl shadow-lg transition-all flex items-center space-x-2"
          >
            <span>Create Form Now</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>

      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        <div className="max-w-4xl mx-auto space-y-2">
          <p>© {new Date().getFullYear()} Tonygists Forms. All rights reserved.</p>
          <div className="flex items-center justify-center space-x-4 pt-1">
            <a href="/about" className="hover:underline">About</a>
            <span>•</span>
            <a href="/faq" className="hover:underline">FAQ</a>
            <span>•</span>
            <a href="/forms" className="hover:underline">Form Builder</a>
            <span>•</span>
            <a href="/" className="hover:underline">Tonygists Main Hub</a>
          </div>
        </div>
      </footer>

    </div>
  );
};
