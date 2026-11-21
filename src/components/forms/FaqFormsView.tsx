import React, { useState, useEffect } from 'react';
import { 
  Search, 
  ChevronDown, 
  ChevronUp, 
  HelpCircle, 
  Sparkles, 
  ExternalLink, 
  ArrowRight,
  MessageSquare,
  CheckCircle2,
  FileQuestion
} from 'lucide-react';

interface FaqItem {
  id: number;
  question: string;
  answer: string;
  category: 'General' | 'Features' | 'Security' | 'Export & Analytics';
}

export const FaqFormsView: React.FC = () => {
  const currentDomain = typeof window !== 'undefined' ? window.location.origin : 'https://tonygists.name.ng';
  const pageUrl = `${currentDomain}/faq`;

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openItems, setOpenItems] = useState<Record<number, boolean>>({ 1: true });

  useEffect(() => {
    document.title = "FAQ & Help Center | Tonygists Forms";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', 'Frequently asked questions about Tonygists Forms. Learn how to create forms, collect file uploads, export data, and manage responses.');
    }
  }, []);

  const faqs: FaqItem[] = [
    {
      id: 1,
      category: 'General',
      question: "What is Tonygists Forms?",
      answer: "Tonygists Forms is an enterprise-grade, modern online form builder and online examination portal. It enables users to create customizable, mobile-responsive forms, surveys, quizzes, CBT exams, registration forms, and event passes in minutes with real-time response analytics."
    },
    {
      id: 2,
      category: 'General',
      question: "Is Tonygists Forms free to use?",
      answer: "Yes, Tonygists Forms offers a generous free tier that allows anyone to create published forms, collect submissions, upload files, and export responses. Premium features for unlimited team collaboration and high-volume data storage are also available."
    },
    {
      id: 3,
      category: 'Features',
      question: "Do I need coding skills to create forms?",
      answer: "Not at all! Tonygists Forms features an intuitive drag-and-drop and one-click builder interface. You can build complex, beautiful forms with digital signatures, camera capture, file uploads, and conditional logic without writing a single line of code."
    },
    {
      id: 4,
      category: 'Features',
      question: "Can I customize the appearance of my forms?",
      answer: "Yes. You can customize header accent colors, background themes, font styling, logo branding, header banners, custom confirmation messages, and button labels to match your personal or organizational brand."
    },
    {
      id: 5,
      category: 'Features',
      question: "Can I use Tonygists Forms on mobile devices?",
      answer: "Absolutely. Every form created with Tonygists Forms is 100% mobile-responsive, optimized for touch interaction, and works seamlessly across smartphones, tablets, laptops, and desktop computers."
    },
    {
      id: 6,
      category: 'Features',
      question: "Can I receive notifications when someone submits a form?",
      answer: "Yes! You can toggle instant email notifications for new submissions, send automated confirmation copies to respondents, and receive real-time push alerts on your dashboard."
    },
    {
      id: 7,
      category: 'Export & Analytics',
      question: "Can I export my form responses?",
      answer: "Yes. Form authors can download all submitted responses anytime in multiple formats including Microsoft Excel (.xlsx), CSV, and formatted PDF reports."
    },
    {
      id: 8,
      category: 'Features',
      question: "Can I collect file uploads?",
      answer: "Yes. Form fields support file uploads, documents, PDF files, images, videos, audio clips, live passport photo camera capture, and high-resolution digital signatures."
    },
    {
      id: 9,
      category: 'Security',
      question: "Is my data secure?",
      answer: "Data security is our top priority. All form responses, media files, and signatures are encrypted in transit and stored in secure cloud database infrastructure with strict privacy controls."
    },
    {
      id: 10,
      category: 'General',
      question: "Can multiple people manage the same form?",
      answer: "Yes. You can invite team members and administrators to collaborate on form editing, response review, export generation, and analytics tracking."
    },
    {
      id: 11,
      category: 'Features',
      question: "Can I share my forms?",
      answer: "Yes. You can share your form via a direct shareable URL, embed it on your website via iframe, generate a custom QR code for instant scanning, or share directly to social media."
    },
    {
      id: 12,
      category: 'Features',
      question: "Does Tonygists Forms support payments?",
      answer: "Yes. You can collect payments, registration fees, donation receipts, and invoice confirmations directly through integrated payment fields."
    },
    {
      id: 13,
      category: 'General',
      question: "Can I edit a form after publishing it?",
      answer: "Yes. Any changes saved in the form builder update live instantly across all published links without interrupting existing respondents or losing previous responses."
    },
    {
      id: 14,
      category: 'Features',
      question: "Will my forms work offline?",
      answer: "Tonygists Forms includes offline submission caching. If a respondent loses connection while filling out a form, their progress is saved locally and submitted automatically once reconnected."
    },
    {
      id: 15,
      category: 'Features',
      question: "Can I create quizzes and examinations?",
      answer: "Yes! Tonygists Forms includes a dedicated Computer-Based Testing (CBT) and Quiz engine with timed exams, automated scoring, answer keys, and instant result certificates."
    },
    {
      id: 16,
      category: 'Features',
      question: "Can I synchronize forms between the mobile app and the website?",
      answer: "Yes. All forms, draft templates, user accounts, and submitted responses synchronize automatically in real time between web browsers and mobile application instances."
    },
    {
      id: 17,
      category: 'Features',
      question: "Can I limit the number of responses?",
      answer: "Yes. You can set maximum response limits or expiration dates on your form. Once reached, the form automatically closes and displays a custom 'Submission Closed' message."
    },
    {
      id: 18,
      category: 'Features',
      question: "Can respondents edit their submissions?",
      answer: "Form creators can enable 'Allow Respondent Edit' settings, which generates a unique edit link sent to respondents so they can update their submitted information later."
    },
    {
      id: 19,
      category: 'General',
      question: "How can I contact support?",
      answer: "You can reach the Tonygists Forms support team 24/7 via the built-in AI Live Chat widget on the bottom right of the screen, or by emailing tonygiststv@tonygistsmail.name.ng."
    },
    {
      id: 20,
      category: 'General',
      question: "Who can use Tonygists Forms?",
      answer: "Anyone! Tonygists Forms is designed for individuals, educators, schools, businesses, churches, NGOs, software engineers, event organizers, and government agencies."
    }
  ];

  const toggleItem = (id: number) => {
    setOpenItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredFaqs = faqs.filter(item => 
    item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.answer.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-purple-500 selection:text-white">
      
      {/* Structured JSON-LD FAQ Page Schema for Search Engines */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": faqs.map(f => ({
              "@type": "Question",
              "name": f.question,
              "acceptedAnswer": {
                "@type": "Answer",
                "text": f.answer
              }
            }))
          })
        }}
      />

      {/* Header Bar */}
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
                Help &amp; FAQ Center
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs font-bold">
            <a 
              href="/about" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-slate-600 hover:text-purple-600 dark:text-slate-300 transition-colors hidden sm:inline-flex items-center gap-1"
            >
              <span>About Us</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/forms"
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-200 dark:shadow-none transition-all flex items-center space-x-1.5"
            >
              <span>Build A Form</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 bg-gradient-to-b from-indigo-900 via-purple-900 to-slate-900 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6 relative z-10">
          
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-purple-200">
            <HelpCircle className="w-3.5 h-3.5 text-purple-300" />
            <span>Frequently Asked Questions &amp; Knowledge Base</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            How can we <span className="bg-gradient-to-r from-purple-300 via-pink-300 to-indigo-200 bg-clip-text text-transparent">help you today?</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Find instant answers to common questions regarding form building, responses, security, signatures, and mobile synchronization.
          </p>

          {/* Search Box */}
          <div className="max-w-xl mx-auto relative pt-2">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions (e.g. signature, export, mobile, security)..."
              className="w-full pl-12 pr-4 py-3.5 rounded-2xl bg-white text-slate-900 font-medium text-sm shadow-xl focus:outline-none focus:ring-4 focus:ring-purple-400/50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-4 text-xs font-bold text-slate-400 hover:text-slate-600 bg-slate-100 px-2 py-1 rounded-md"
              >
                Clear
              </button>
            )}
          </div>

        </div>
      </section>

      {/* Main Accordion Body */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        
        {/* Results Count Banner */}
        <div className="flex items-center justify-between text-xs text-slate-500 font-medium pb-2 border-b border-slate-200 dark:border-slate-800">
          <span>Showing {filteredFaqs.length} of {faqs.length} Questions</span>
          {searchQuery && <span>Filter: "{searchQuery}"</span>}
        </div>

        {filteredFaqs.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-3">
            <FileQuestion className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="font-bold text-lg text-slate-800 dark:text-slate-200">No matching questions found</h3>
            <p className="text-xs text-slate-500">Try searching for keywords like "file", "export", "signature", or "payments".</p>
            <button
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs shadow-md"
            >
              Reset Search
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFaqs.map((item) => {
              const isOpen = !!openItems[item.id];
              return (
                <div
                  key={item.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all overflow-hidden ${
                    isOpen 
                      ? 'border-purple-300 dark:border-purple-800 shadow-md ring-2 ring-purple-500/10' 
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="w-full text-left p-5 flex items-center justify-between gap-4 cursor-pointer focus:outline-none"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-extrabold text-xs flex items-center justify-center shrink-0">
                        Q{item.id}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base sm:text-lg">
                        {item.question}
                      </h3>
                    </div>

                    <div className="text-slate-400 shrink-0">
                      {isOpen ? <ChevronUp className="w-5 h-5 text-purple-600" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/40">
                      <p className="pt-2">{item.answer}</p>
                      
                      <div className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wider bg-purple-50 dark:bg-purple-950/40 px-2.5 py-1 rounded-md">
                        <CheckCircle2 className="w-3 h-3" /> Category: {item.category}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Contact Support Section */}
        <div className="bg-slate-900 text-white rounded-3xl p-8 shadow-xl space-y-4 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-6 mt-12">
          <div className="space-y-1">
            <h3 className="text-xl font-bold">Have a custom question not listed here?</h3>
            <p className="text-xs text-slate-400">Our live assistance team is available 24/7 to help you configure forms.</p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/about"
              target="_blank"
              className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800 font-bold text-xs transition-all"
            >
              Read About Us
            </a>
            <a
              href="/forms"
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all flex items-center space-x-1.5"
            >
              <span>Go to Form Builder</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-8 px-4 text-center text-xs text-slate-500">
        <div className="max-w-4xl mx-auto space-y-2">
          <p>© {new Date().getFullYear()} Tonygists Forms. All rights reserved.</p>
          <div className="flex items-center justify-center space-x-4 pt-1">
            <a href="/about" className="hover:underline">About Page</a>
            <span>•</span>
            <a href="/faq" className="hover:underline">FAQ Page</a>
            <span>•</span>
            <a href="/forms" className="hover:underline">Forms Dashboard</a>
          </div>
        </div>
      </footer>

    </div>
  );
};
