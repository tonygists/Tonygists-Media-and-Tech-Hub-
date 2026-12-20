import React, { useState, useEffect } from 'react';
import { 
  Globe, Smartphone, Monitor, GraduationCap, ShoppingBag, 
  Cpu, Megaphone, Palette, Users, BookOpen, HelpCircle,
  CheckCircle, ChevronRight, Send, PhoneCall, AlertCircle, Play,
  CreditCard, ExternalLink, ArrowRight
} from 'lucide-react';
import { TechService } from '../../types';
import { fetchServices, saveInquiry, subscribeToServices } from '../../lib/db';
import { FALLBACK_SERVICES } from '../../data/mockData';
import { COMPANY_PROFILE } from '../../data/companyProfile';

// Dynamic Icon Lookup
const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Globe,
  Smartphone,
  Monitor,
  GraduationCap,
  ShoppingBag,
  Cpu,
  Megaphone,
  Palette,
  Users,
  BookOpen,
  CreditCard
};

interface ServicesViewProps {
  isDarkMode: boolean;
  selectedServiceId?: string | null;
  setSelectedServiceId?: (id: string | null) => void;
}

export const ServicesView: React.FC<ServicesViewProps> = ({ 
  isDarkMode,
  selectedServiceId,
  setSelectedServiceId
}) => {
  const [services, setServices] = useState<TechService[]>([]);

  // Deep-linked service selection
  useEffect(() => {
    if (selectedServiceId && services.length > 0) {
      // Stationary selection without automatic page movement
    }
  }, [selectedServiceId, services]);
  const [selectedService, setSelectedService] = useState<TechService | null>(null);
  const [isQuoteOpen, setIsQuoteOpen] = useState(false);

  // Service demo states
  const [demoService, setDemoService] = useState<TechService | null>(null);
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [demoScreenshotIndex, setDemoScreenshotIndex] = useState(0);

  const handleOpenDemo = (service: TechService) => {
    setDemoService(service);
    setDemoScreenshotIndex(0);
    setIsDemoOpen(true);
  };

  // Quote Form States
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    serviceRequested: '',
    subject: '',
    message: ''
  });
  const [submitMessage, setSubmitMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToServices(setServices);
    return () => unsubscribe();
  }, []);

  const handleOpenQuote = (service: TechService) => {
    setSelectedService(service);
    setFormData(prev => ({
      ...prev,
      serviceRequested: service.title,
      subject: `Quotation Inquiry for ${service.title}`
    }));
    setIsQuoteOpen(true);
    setSubmitMessage('');
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.message) {
      alert("Please fill in all requested fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      await saveInquiry({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        serviceRequested: formData.serviceRequested,
        subject: formData.subject,
        message: formData.message,
        status: 'pending'
      });

      setSubmitMessage("Thank you! Your quotation request has been received. Our team will contact you within 24 hours.");
      // Clear
      setFormData({
        name: '',
        email: '',
        phone: '',
        serviceRequested: '',
        subject: '',
        message: ''
      });
      setTimeout(() => {
        setIsQuoteOpen(false);
        setSubmitMessage('');
      }, 7000);
    } catch (err) {
      alert("Registration error. Direct database write is blocked. Ensure configurations.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`py-8 space-y-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
      
      {/* Page Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <span className="text-[#315BFF] dark:text-blue-400 font-mono text-xs uppercase tracking-widest font-bold">Solutions Portfolio</span>
        <h1 className="text-3xl md:text-5xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
          Professional Technology Services
        </h1>
        <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
          {COMPANY_PROFILE.name} delivers software engineering, web and mobile development, educational technology and CBT solutions, digital media, business automation, and technology consulting.
        </p>
      </div>

      {/* 10 Official Service Categories */}
      <section className="space-y-5">
        <div className="space-y-1 text-left">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#315BFF] dark:text-blue-400 font-semibold">
            Core Capabilities
          </p>
          <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Our Official Service Categories
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {COMPANY_PROFILE.services.map((cat) => (
            <div
              key={cat.number}
              className="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 p-4 space-y-1.5"
            >
              <span className="text-[11px] font-mono font-bold text-[#315BFF] dark:text-blue-400">
                {cat.number}
              </span>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white leading-snug">
                {cat.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cat.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Services Grid (Spans 10 items) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {services.map((service) => {
          const IconComp = iconMap[service.imageKey] || HelpCircle;
          return (
            <div 
              id={`service-card-${service.id}`}
              key={service.id} 
              className={`bg-white dark:bg-slate-900/60 border rounded-3xl p-6 flex flex-col justify-between hover:border-[#315BFF]/40 hover:shadow-xl hover:shadow-blue-950/5 transition-all duration-300 ${
                service.id === selectedServiceId 
                  ? 'border-[#315BFF] ring-4 ring-[#315BFF]/20 shadow-[0_0_25px_rgba(49,91,255,0.15)] scale-[1.01]' 
                  : 'border-slate-200 dark:border-white/10'
              }`}
            >
              <div className="space-y-5">
                {/* Visual Header */}
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 bg-[#315BFF]/10 border border-[#315BFF]/25 rounded-2xl flex items-center justify-center text-[#315BFF] dark:text-blue-400">
                    <IconComp className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white group-hover:text-[#315BFF] leading-snug">
                      {service.title}
                    </h3>
                    <p className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">Base Cost: {service.price}</p>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed min-h-[4.5rem]">
                  {service.description}
                </p>

                {/* Bullet checklist */}
                <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-white/5">
                  <p className="text-[10px] font-mono uppercase text-slate-500">Service Deliverables:</p>
                  <ul className="space-y-2">
                    {service.features.map((feat) => (
                      <li key={feat} className="text-xs text-slate-700 dark:text-slate-300 flex items-start space-x-2">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Dedicated Service Page Link if specialized */}
              {service.slug === 'tonygists-money-transfer' && (
                <div className="pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2 text-xs">
                  <a
                    href="/services/tonygists-money-transfer"
                    className="font-bold text-[#315BFF] dark:text-blue-400 hover:underline flex items-center space-x-1"
                  >
                    <span>View Dedicated Fintech Page</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="/services/tonygists-money-transfer"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-[#315BFF]/10 hover:bg-[#315BFF]/20 text-[#315BFF] dark:text-blue-400 border border-[#315BFF]/30 transition-colors"
                    title="Open Fintech Page in New Tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Action trigger */}
              <div className="grid grid-cols-2 gap-3 pt-4 mt-4 border-t border-slate-100 dark:border-white/5 select-none text-xs">
                <button
                  onClick={() => handleOpenDemo(service)}
                  className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-900 text-slate-800 dark:text-slate-200 font-bold py-3 rounded-xl transition-all border border-slate-200 dark:border-slate-800 flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#315BFF]" />
                  <span>Preview Demo</span>
                </button>
                <button 
                  onClick={() => handleOpenQuote(service)}
                  className="bg-[#315BFF] hover:bg-[#254EDB] text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center space-x-1 cursor-pointer active:scale-95"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Get Quote</span>
                </button>
              </div>

            </div>
          );
        })}
      </div>

      {/* Embedded Quote trigger box */}
      <section className="bg-gradient-to-r from-[#10152B] via-[#1B2552] to-[#315BFF]/90 rounded-3xl border border-slate-800 p-8 md:p-12 text-left space-y-6 shadow-xl">
        <div className="max-w-2xl">
          <h3 className="font-display font-medium text-xl md:text-2xl text-white">Need a dynamic or highly custom tech solution?</h3>
          <p className="text-slate-200 text-sm mt-2 leading-relaxed">
            From regional CBT complexes with local servers to custom report gradebooks with automated card print structures—we configure architectures matched strictly to your scaling targets.
          </p>
          <button 
            onClick={() => {
              setSelectedService(null);
              setFormData(prev => ({
                ...prev,
                serviceRequested: 'Custom Solution Development',
                subject: 'Inquiry for custom project development'
              }));
              setIsQuoteOpen(true);
            }}
            className="mt-6 bg-white text-[#10152B] hover:bg-[#315BFF] hover:text-white font-bold text-sm px-6 py-3 rounded-xl transition-all active:scale-95 flex items-center space-x-2 cursor-pointer"
          >
            <span>Contact Tech Integrators</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* LIGHTBOX QUOTATION MODAL */}
      {isQuoteOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-xl w-full text-left max-h-[90vh] overflow-y-auto shadow-2xl animate-scaleUp">
            
            <button 
              onClick={() => setIsQuoteOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <XIcon className="w-5 h-5" />
            </button>

            <div className="space-y-4 mb-6">
              <div className="inline-flex items-center space-x-1 border border-[#315BFF]/30 bg-[#315BFF]/10 text-blue-400 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase">
                Secure Invoice Ticket
              </div>
              <h3 className="font-display font-bold text-xl text-white">
                Request Service Quotation
              </h3>
              {selectedService && (
                <p className="text-xs text-blue-400 font-mono">Service Selection: {selectedService.title}</p>
              )}
            </div>

            {submitMessage ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto animate-bounce" />
                <p className="text-sm font-semibold text-emerald-400">{submitMessage}</p>
              </div>
            ) : (
              <form onSubmit={handleQuoteSubmit} className="space-y-4 text-xs font-semibold">
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-slate-400 block">Your Full Name *</label>
                    <input 
                      type="text" 
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      placeholder="e.g. Kolawole Davies"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 block">Personal Email *</label>
                    <input 
                      type="email" 
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({...formData, email: e.target.value})}
                      placeholder="davies@gmail.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-slate-400 block">WhatsApp / Phone Number</label>
                    <input 
                      type="text" 
                      value={formData.phone}
                      onChange={(e) => setFormData({...formData, phone: e.target.value})}
                      placeholder="+234 (0) 805..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 block">Assigned Service Section</label>
                    <input 
                      type="text" 
                      value={formData.serviceRequested}
                      onChange={(e) => setFormData({...formData, serviceRequested: e.target.value})}
                      placeholder="e.g. E-commerce development"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block">Subject Heading</label>
                  <input 
                    type="text" 
                    value={formData.subject}
                    onChange={(e) => setFormData({...formData, subject: e.target.value})}
                    placeholder="Brief description e.g. Lagos academy grading installation"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block">Project Requirements / Brief *</label>
                  <textarea 
                    rows={4} 
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({...formData, message: e.target.value})}
                    placeholder="Detail your school statistics, timelines or visual targets..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>

                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="w-full bg-[#315BFF] hover:bg-[#254EDB] disabled:opacity-50 text-white text-xs font-bold py-3 rounded-lg flex items-center justify-center space-x-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Submitting request...' : 'Submit Inquiry Ticket'}</span>
                </button>

              </form>
            )}

          </div>
        </div>
      )}

      {/* SERVICE DEMO LIGHTBOX POPUP */}
      {isDemoOpen && demoService && (() => {
        const mediaItems: { type: 'image' | 'video'; url: string }[] = [];
        if (demoService.screenshots) {
          demoService.screenshots.forEach(url => {
            mediaItems.push({ type: 'image', url });
          });
        }
        if (demoService.videoUrls) {
          demoService.videoUrls.forEach(url => {
            mediaItems.push({ type: 'video', url });
          });
        }
        if (mediaItems.length === 0) {
          mediaItems.push({ type: 'image', url: '/images/editorial/software-dev.jpg' });
        }

        const getYouTubeId = (url: string) => {
          const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
          const match = url.match(regExp);
          return (match && match[2].length === 11) ? match[2] : null;
        };

        const activeMedia = mediaItems[demoScreenshotIndex] || mediaItems[0];
        const youtubeId = activeMedia.type === 'video' ? getYouTubeId(activeMedia.url) : null;

        return (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="relative bg-slate-950 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-2xl w-full text-left shadow-2xl animate-scaleUp">
              
              <button 
                onClick={() => setIsDemoOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <XIcon className="w-5 h-5" />
              </button>

              <div className="space-y-4 text-xs font-semibold mb-6">
                <span className="text-blue-400 font-mono tracking-widest text-[9px] uppercase border border-[#315BFF]/25 bg-[#315BFF]/10 px-2 py-0.5 rounded-full">Interactive Service Preview</span>
                <h3 className="font-display font-bold text-xl text-white leading-tight">
                  {demoService.title} &mdash; Portfolio Gallery
                </h3>
                <p className="text-slate-400 font-normal leading-relaxed text-xs">
                  Review screenshots, mockups and interactive demonstration playbacks for this tech service.
                </p>
              </div>

              {/* Screens slider */}
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden h-60 sm:h-80 bg-slate-900 border border-slate-800 flex items-center justify-center">
                  {activeMedia.type === 'video' ? (
                    youtubeId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${youtubeId}?autoplay=0`}
                        title="YouTube video player"
                        className="w-full h-full rounded-2xl"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      ></iframe>
                    ) : (
                      <video 
                        controls 
                        playsInline 
                        src={activeMedia.url || undefined} 
                        className="w-full h-full object-cover rounded-2xl z-10" 
                      />
                    )
                  ) : (
                    <img 
                      referrerPolicy="no-referrer"
                      src={activeMedia.url || undefined} 
                      alt="screenshot" 
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-3 right-3 text-[10px] font-mono bg-black/80 text-white px-2.5 py-1 rounded-full z-20 font-bold">
                    {activeMedia.type === 'video' ? 'Video' : 'Screen'} {demoScreenshotIndex + 1} of {mediaItems.length}
                  </div>
                </div>

                {/* Small icons slider control */}
                <div className="flex items-center space-x-2 overflow-x-auto py-1 max-w-full">
                  {mediaItems.map((item, idx) => (
                    <button
                      key={`${idx}-${item.url}`}
                      onClick={() => {
                        setDemoScreenshotIndex(idx);
                      }}
                      className={`w-16 h-12 rounded-lg overflow-hidden border transition-all flex-shrink-0 relative ${
                        demoScreenshotIndex === idx ? 'border-[#315BFF] scale-95' : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {item.type === 'video' ? (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-300">
                          <Play className="w-4 h-4 text-[#315BFF]" />
                          <span className="text-[7px] font-mono mt-0.5 uppercase tracking-widest text-slate-400">VID</span>
                        </div>
                      ) : (
                        <img referrerPolicy="no-referrer" src={item.url || undefined} className="w-full h-full object-cover" alt="thumbnail" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
};

// Local X icon fallback helper
const XIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2.5" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);
