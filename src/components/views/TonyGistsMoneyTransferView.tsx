import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  ShieldCheck, 
  ArrowRight, 
  CheckCircle2, 
  Smartphone, 
  Building2, 
  GraduationCap, 
  Globe, 
  Zap, 
  Bell, 
  Lock, 
  ExternalLink, 
  Copy, 
  Check, 
  Send, 
  Download, 
  AlertCircle, 
  HelpCircle, 
  ChevronRight, 
  Layers, 
  Server, 
  FileCheck, 
  Cpu,
  RefreshCw,
  PhoneCall,
  Mail,
  Clock,
  Sparkles
} from 'lucide-react';
import { SitePage, TechService } from '../../types';
import { saveInquiry, fetchSitePages, subscribeToSitePages } from '../../lib/db';

interface TonyGistsMoneyTransferViewProps {
  isDarkMode: boolean;
  setTab?: (tab: string, itemId?: string) => void;
  pageData?: SitePage | null;
}

export const TonyGistsMoneyTransferView: React.FC<TonyGistsMoneyTransferViewProps> = ({
  isDarkMode,
  setTab,
  pageData: propPageData
}) => {
  const [sitePages, setSitePages] = useState<SitePage[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'flow' | 'architecture' | 'download'>('overview');

  // Inquiry Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    organization: '',
    solutionType: 'Payment Gateway Integration',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submitFeedback, setSubmitFeedback] = useState('');

  // Subscribe to real-time site pages for dynamic admin updates
  useEffect(() => {
    fetchSitePages().then(setSitePages);
    const unsub = subscribeToSitePages(setSitePages);
    return () => unsub();
  }, []);

  const page = propPageData || sitePages.find(p => p.pageId === 'tonygists-money-transfer') || {
    pageId: 'tonygists-money-transfer',
    pageName: 'TonyGists Money Transfer',
    title: 'TonyGists Money Transfer | Fintech & Payment Technology Solutions',
    subtitle: 'Fintech & Payment Technology Solutions',
    slug: '/services/tonygists-money-transfer',
    description: 'TonyGists provides modern fintech systems, secure payment flows, and digital transaction software for businesses, schools, and enterprise platforms.',
    published: true,
    downloadUrl: '',
    downloadVersion: 'v1.4.0',
    downloadSize: '14.2 MB',
    downloadPlatform: 'Android APK & Web Portal',
    downloadStatus: 'request_only',
    downloadLastUpdated: new Date().toISOString()
  };

  const handleCopyLink = () => {
    const fullUrl = `${window.location.origin}/services/tonygists-money-transfer`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleOpenNewTab = () => {
    window.open('/services/tonygists-money-transfer', '_blank', 'noopener,noreferrer');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.message) {
      setSubmitStatus('error');
      setSubmitFeedback('Please fill in your name, email, and project details.');
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus('idle');
    setSubmitFeedback('');

    try {
      await saveInquiry({
        name: formData.name,
        email: formData.email,
        phone: formData.phone || 'N/A',
        serviceRequested: `Fintech Integration: ${formData.solutionType} (${formData.organization || 'Individual/Entity'})`,
        subject: `TonyGists Money Transfer Inquiry - ${formData.solutionType}`,
        message: `Organization: ${formData.organization || 'Not Specified'}\nSolution Requested: ${formData.solutionType}\nPhone: ${formData.phone || 'N/A'}\n\nClient Requirements:\n${formData.message}`,
        status: 'pending'
      });

      setSubmitStatus('success');
      setSubmitFeedback('Your inquiry has been successfully sent to our fintech engineering team. We will review your architecture requirements and contact you within 24 hours.');
      setFormData({
        name: '',
        email: '',
        phone: '',
        organization: '',
        solutionType: 'Payment Gateway Integration',
        message: ''
      });
    } catch (err: any) {
      setSubmitStatus('error');
      setSubmitFeedback('Unable to submit inquiry at this moment. Please reach out to tonygiststv@tonygistsmail.name.ng or call our helpline.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const coreServices = [
    {
      icon: CreditCard,
      title: 'Payment Gateway Integration',
      badge: 'Multi-Channel Checkout',
      desc: 'Seamless connections to Paystack, Flutterwave, Monnify, Interswitch, and direct commercial banking APIs with automated routing, zero drop-offs, and multi-currency debit card processing.',
      features: ['Debit / Credit Cards (Mastercard, Visa, Verve)', 'Direct Bank Transfers & USSD checkout', 'Multi-currency settlement support', 'Zero drop-off failover channels']
    },
    {
      icon: Building2,
      title: 'Automated Virtual Accounts',
      badge: 'Dynamic NUBANs',
      desc: 'Instant generation of dynamic and dedicated NUBAN virtual bank accounts per student, customer, or merchant invoice for zero-friction bank transfer payments and automated ledger matching.',
      features: ['Sub-second virtual account creation', 'Automated transaction reconciliation', 'Unique payment references per invoice', 'Zero manual deposit slip checks']
    },
    {
      icon: GraduationCap,
      title: 'School Fee & Tuition Collection',
      badge: 'Educational Portals',
      desc: 'End-to-end tuition billing suites configured for private schools, colleges, and examination centers with automatic split payments, instant printable e-receipts, and parent SMS alerts.',
      features: ['Student portal billing integration', 'Custom split settlements for school accounts', 'Instant tamper-proof PDF receipts', 'Real-time parent SMS notifications']
    },
    {
      icon: Globe,
      title: 'Merchant Payment Portals',
      badge: 'Enterprise Commerce',
      desc: 'Custom branded virtual checkout terminals, recurring subscription billing systems, and responsive payment gateways tailored to business platforms, online stores, and service vendors.',
      features: ['Tailored checkout design & branding', 'Recurring billing & invoice tracking', 'Detailed merchant settlement logs', 'Web & mobile responsive checkouts']
    },
    {
      icon: Zap,
      title: 'Airtime, Data & Utility Bill APIs',
      badge: 'VTU & Power Automation',
      desc: 'High-speed automated telecommunications Virtual Top-Up (VTU) utilities, electricity disco meter tokens, and cable TV subscription dispatchers with instantaneous delivery confirmation.',
      features: ['Instant automated VTU recharge', 'Electricity disco token generation', 'Cable TV renewal automation (DSTV, GOTV, Startimes)', 'Automated wallet balance refills']
    },
    {
      icon: Bell,
      title: 'Secure Webhook & Notification Systems',
      badge: 'Cryptographic Security',
      desc: 'Resilient transaction listener systems engineered with HMAC SHA-512 signature verification, asynchronous retry queues, and automated instant notifications via SMS, Email, and Telegram.',
      features: ['HMAC SHA-512 signature verification', 'Asynchronous retry queues & failover', 'Idempotency key enforcement', 'Real-time multi-channel client alerts']
    }
  ];

  const workflowSteps = [
    {
      step: '01',
      title: 'Customer Initiates Payment / Transfer',
      desc: 'The user selects their preferred payment method (Card, Dynamic Virtual NUBAN, USSD, or Bank Transfer) on the customized TonyGists checkout interface.',
      tag: 'Customer Layer',
      icon: Smartphone
    },
    {
      step: '02',
      title: 'Software Processing & Security Validation',
      desc: 'The TonyGists fintech engine tokenizes the transaction payload, validates idempotency keys, executes anti-fraud checks, and logs encrypted audit state.',
      tag: 'TonyGists Technology Layer',
      icon: ShieldCheck
    },
    {
      step: '03',
      title: 'Settlement via Licensed PSP / Bank Partner',
      desc: 'The transaction is processed directly through CBN-licensed payment gateways and commercial bank switches for secure debit authorization and merchant settlement.',
      tag: 'Regulated Banking Layer',
      icon: Building2
    },
    {
      step: '04',
      title: 'Real-Time Webhook Notification & Delivery',
      desc: 'Upon successful clearing, HMAC-signed instant webhooks notify the platform, updating database ledgers immediately, generating e-receipts, and dispatching SMS alerts.',
      tag: 'Instant Confirmation',
      icon: CheckCircle2
    }
  ];

  const hasDownloadUrl = Boolean(page.downloadUrl && page.downloadUrl.trim().length > 0 && page.downloadStatus === 'active');

  return (
    <div id="tonygists-money-transfer-page" className="animate-fadeIn pb-20 text-left">
      
      {/* Breadcrumb Navigation & Action Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-mono">
          <div className="flex items-center space-x-2 text-slate-500 dark:text-slate-400">
            <button 
              onClick={() => setTab ? setTab('home') : window.location.href = '/'} 
              className="hover:text-rose-500 transition-colors cursor-pointer"
            >
              Home
            </button>
            <span>/</span>
            <button 
              onClick={() => setTab ? setTab('services') : window.location.href = '/services'} 
              className="hover:text-rose-500 transition-colors cursor-pointer"
            >
              Tech Services
            </button>
            <span>/</span>
            <span className="text-rose-600 dark:text-rose-400 font-bold truncate max-w-[200px] sm:max-w-none">
              TonyGists Money Transfer
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer font-medium"
              title="Copy Page URL"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Share Link'}</span>
            </button>

            <button
              onClick={handleOpenNewTab}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition-colors cursor-pointer font-bold"
              title="Open TonyGists Money Transfer in a new browser tab"
            >
              <span>Open in New Tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Hero Header Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className={`relative rounded-3xl overflow-hidden border shadow-2xl p-6 sm:p-10 md:p-14 transition-all ${
          isDarkMode 
            ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border-slate-800 shadow-slate-950/80' 
            : 'bg-gradient-to-br from-rose-50/50 via-white to-blue-50/40 border-slate-200 shadow-slate-900/5'
        }`}>
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-rose-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20"></div>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column: Hero Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold uppercase tracking-wider">
                <CreditCard className="w-4 h-4 text-rose-500" />
                <span>Fintech & Payment Technology Solutions</span>
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                  TonyGists <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-600 to-blue-600">Money Transfer</span>
                </h1>
                <p className="text-lg sm:text-xl font-bold text-slate-700 dark:text-slate-200 font-display">
                  Fintech & Payment Technology Solutions
                </p>
              </div>

              <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                TonyGists provides modern fintech systems, secure payment flows, and digital transaction software for businesses, educational institutions, merchant platforms, and enterprise applications. We engineer robust payment middleware, automated reconciliation engines, and custom checkout experiences.
              </p>

              {/* Badges Checklist */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Automated NUBANs</span>
                </div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Instant Reconciliation</span>
                </div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>School Tuition Portals</span>
                </div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Multi-Gateway Routing</span>
                </div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>HMAC Webhook Security</span>
                </div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>VTU & Bill APIs</span>
                </div>
              </div>

              {/* Call to Actions */}
              <div className="pt-4 flex flex-wrap items-center gap-4">
                <button
                  onClick={() => setIsQuoteModalOpen(true)}
                  className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-rose-600 to-blue-600 hover:from-rose-700 hover:to-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-rose-600/25 hover:shadow-rose-600/40 transition-all duration-200 flex items-center space-x-2 cursor-pointer active:scale-95 uppercase tracking-wider"
                >
                  <Send className="w-4 h-4" />
                  <span>Request Fintech Integration</span>
                </button>

                <a
                  href="#download-section"
                  className={`px-5 py-3.5 rounded-xl font-bold text-xs sm:text-sm border transition-all duration-200 flex items-center space-x-2 cursor-pointer active:scale-95 uppercase tracking-wider ${
                    isDarkMode 
                      ? 'border-slate-700 bg-slate-900/80 text-slate-200 hover:bg-slate-800' 
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 shadow-sm'
                  }`}
                >
                  <Download className="w-4 h-4 text-rose-500" />
                  <span>Download Section</span>
                </a>
              </div>
            </div>

            {/* Right Column: Interactive Tech Architecture Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className={`p-6 sm:p-8 rounded-3xl border text-left space-y-5 transition-all duration-300 ${
                isDarkMode 
                  ? 'bg-slate-950/80 border-slate-800 shadow-2xl' 
                  : 'bg-white border-slate-200 shadow-xl'
              }`}>
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-blue-600 text-white flex items-center justify-center font-bold text-lg font-display">
                      TG
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">Fintech Engine Layer</h3>
                      <p className="text-[10px] font-mono text-emerald-500 font-bold flex items-center space-x-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>API STATUS: ONLINE & HEALTHY</span>
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                    v1.4 API
                  </span>
                </div>

                <div className="space-y-3 font-mono text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                      <span>Transaction Gateway</span>
                      <span className="text-emerald-500 font-bold">Auto-Routing</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 font-semibold text-xs">Paystack • Flutterwave • Monnify • Interswitch</p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                      <span>Dynamic Ledger</span>
                      <span className="text-blue-500 font-bold">Instant Credit</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 font-semibold text-xs">Automated NUBAN Reconciliation</p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                      <span>Security & Encryption</span>
                      <span className="text-purple-500 font-bold">HMAC SHA-512</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 font-semibold text-xs">256-Bit SSL • Tokenized Processing</p>
                  </div>
                </div>

                <div className="pt-2 text-center">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Trusted by schools, merchants, and digital enterprises across Nigeria.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Navigation Sub-Tabs for Deep Content Exploration */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="flex items-center space-x-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'overview'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>What We Provide</span>
          </button>

          <button
            onClick={() => setActiveTab('flow')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'flow'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Typical Payment Flow</span>
          </button>

          <button
            onClick={() => setActiveTab('architecture')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'architecture'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Our Role & Architecture</span>
          </button>

          <button
            onClick={() => setActiveTab('download')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'download'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Application Download</span>
          </button>
        </div>
      </section>

      {/* SECTION 1: WHAT WE PROVIDE (CORE SOLUTIONS) */}
      {(activeTab === 'overview' || activeTab === 'flow' || activeTab === 'architecture') && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-8">
          <div className="space-y-2">
            <span className="text-rose-600 dark:text-rose-400 font-mono text-xs uppercase tracking-widest font-bold">
              Core Fintech Capabilities
            </span>
            <h2 className="text-2xl sm:text-4xl font-black font-display text-slate-900 dark:text-white tracking-tight">
              What We Provide
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-sm max-w-2xl">
              Enterprise-grade financial technology architectures and payment infrastructure designed for security, velocity, and zero reconciliation discrepancies.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {coreServices.map((srv, idx) => {
              const Icon = srv.icon;
              return (
                <div
                  key={idx}
                  className={`rounded-3xl p-6 sm:p-7 border transition-all duration-300 hover:shadow-xl hover:-translate-y-1 flex flex-col justify-between ${
                    isDarkMode 
                      ? 'bg-slate-900/60 border-slate-800 hover:border-rose-500/40 hover:bg-slate-900' 
                      : 'bg-white border-slate-200 hover:border-rose-400 hover:shadow-rose-950/5'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {srv.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white leading-snug">
                        {srv.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                        {srv.desc}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                      <p className="text-[10px] font-mono uppercase text-slate-500 font-bold">Key Deliverables:</p>
                      <ul className="space-y-1.5">
                        {srv.features.map((feat, fIdx) => (
                          <li key={fIdx} className="text-xs text-slate-700 dark:text-slate-300 flex items-start space-x-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80">
                    <button
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          solutionType: srv.title
                        }));
                        setIsQuoteModalOpen(true);
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <span>Inquire About {srv.title}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: TYPICAL PAYMENT FLOW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 space-y-8">
        <div className="space-y-2">
          <span className="text-blue-600 dark:text-blue-400 font-mono text-xs uppercase tracking-widest font-bold">
            Step-by-Step Architecture
          </span>
          <h2 className="text-2xl sm:text-4xl font-black font-display text-slate-900 dark:text-white tracking-tight">
            Typical Payment Flow
          </h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm max-w-2xl">
            A transparent breakdown of how financial requests traverse from customer initiation, through TonyGists software layers, to licensed banking switches and real-time confirmation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {workflowSteps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className={`relative rounded-3xl p-6 sm:p-7 border flex flex-col justify-between transition-all duration-300 ${
                  isDarkMode 
                    ? 'bg-slate-900/60 border-slate-800' 
                    : 'bg-white border-slate-200 shadow-md'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-black text-2xl text-rose-600 dark:text-rose-400">
                      {step.step}
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <div>
                    <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {step.tag}
                    </span>
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mt-2 leading-snug">
                      {step.title}
                    </h3>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {step.desc}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold space-x-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Stage {idx + 1} Verified</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: OUR ROLE & ARCHITECTURE (REGULATORY & BANKING NOTICE) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
        <div className={`rounded-3xl border p-8 sm:p-10 md:p-12 relative overflow-hidden ${
          isDarkMode 
            ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950/40 border-slate-800 shadow-2xl' 
            : 'bg-gradient-to-br from-blue-50/70 via-white to-rose-50/50 border-slate-200 shadow-xl'
        }`}>
          <div className="max-w-4xl space-y-6">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-600 dark:text-blue-400 font-mono text-xs font-bold uppercase">
              <FileCheck className="w-3.5 h-3.5" />
              <span>Our Role & Technical Architecture</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-white tracking-tight">
              Software Architecture, Integration & Regulatory Transparency
            </h2>

            <div className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <p>
                <strong>Software & Technology Provider Role:</strong> TonyGists designs, develops, integrates, deploys, and maintains fintech software architectures, middleware connectors, transaction monitoring dashboards, and API interfaces for schools, businesses, and digital platforms.
              </p>

              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-slate-800 dark:text-amber-200 space-y-2">
                <div className="flex items-center space-x-2 font-bold text-amber-600 dark:text-amber-300 text-xs uppercase font-mono tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Important Regulatory & Banking Architecture Notice</span>
                </div>
                <p className="text-xs leading-relaxed">
                  Regulated banking services, customer funds custody, wallet licensing, and financial clearing/settlement are strictly executed through licensed commercial banks, Central Bank of Nigeria (CBN)-licensed Payment Service Providers (PSPs), or user-provided merchant accounts (including Paystack, Flutterwave, Monnify, Interswitch, or direct banking APIs).
                </p>
                <p className="text-xs leading-relaxed">
                  TonyGists does not act as a custodial bank or deposit-taking institution; our platform delivers the enterprise software layers, API bridges, webhook dispatchers, and automated reconciliation systems that connect your applications seamlessly to these licensed financial institutions.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 font-mono text-xs">
                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500">Security Standard</span>
                  <p className="font-bold text-slate-900 dark:text-white">256-Bit SSL/TLS</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500">Gateway Partners</span>
                  <p className="font-bold text-slate-900 dark:text-white">CBN-Licensed PSPs</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500">Integrations Supported</span>
                  <p className="font-bold text-slate-900 dark:text-white">Web, Mobile & Intranet</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: DYNAMIC APPLICATION DOWNLOAD SECTION */}
      <section id="download-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
        <div className={`rounded-3xl border p-8 sm:p-12 relative overflow-hidden transition-all duration-300 ${
          isDarkMode 
            ? 'bg-slate-900/70 border-slate-800 shadow-2xl' 
            : 'bg-white border-slate-200 shadow-xl'
        }`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left App Brand & Icon */}
            <div className="lg:col-span-4 flex flex-col items-center lg:items-start text-center lg:text-left space-y-4">
              <div className="relative">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-rose-600 via-rose-500 to-blue-600 shadow-2xl shadow-rose-600/30 flex items-center justify-center text-white border-2 border-white/20">
                  <CreditCard className="w-12 h-12 sm:w-14 sm:h-14" />
                </div>
                <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white font-mono text-[10px] font-bold border-2 border-slate-900 shadow">
                  VERIFIED
                </div>
              </div>

              <div>
                <h3 className="text-xl sm:text-2xl font-black font-display text-slate-900 dark:text-white">
                  TonyGists Money Transfer
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  Mobile & Merchant Gateway Utility
                </p>
              </div>
            </div>

            {/* Middle: Dynamic App Meta Info */}
            <div className="lg:col-span-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase">Version</span>
                  <p className="font-bold text-slate-900 dark:text-white">{page.downloadVersion || 'v1.4.0'}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase">File Size</span>
                  <p className="font-bold text-slate-900 dark:text-white">{page.downloadSize || '14.2 MB'}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase">Platform</span>
                  <p className="font-bold text-slate-900 dark:text-white">{page.downloadPlatform || 'Android APK & Web'}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase">Last Updated</span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {page.downloadLastUpdated ? new Date(page.downloadLastUpdated).toLocaleDateString() : 'Active Build'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                The mobile utility application enables merchant administrators, institutions, and billing teams to monitor real-time transaction logs, generate dynamic virtual accounts, and manage automated receipts.
              </p>
            </div>

            {/* Right: Dynamic Download Button / Status Managed by Administrator */}
            <div className="lg:col-span-3 flex flex-col justify-center space-y-3">
              {hasDownloadUrl ? (
                <div className="space-y-2">
                  <a
                    href={page.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-rose-600 to-blue-600 hover:from-rose-700 hover:to-blue-700 text-white font-bold text-sm shadow-xl shadow-rose-600/25 transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer active:scale-95 text-center font-mono uppercase tracking-wider"
                  >
                    <Download className="w-5 h-5" />
                    <span>Download APK</span>
                  </a>
                  <p className="text-[10px] font-mono text-center text-slate-500">
                    Direct Secure APK Download
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto text-sm font-bold">
                    ℹ️
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Available on Request from Administrator
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Application download links are provisioned directly to verified enterprise clients and merchant partners.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setFormData(prev => ({
                        ...prev,
                        solutionType: 'Mobile App / APK Access Request'
                      }));
                      setIsQuoteModalOpen(true);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-colors cursor-pointer"
                  >
                    Contact Admin for Access
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: INLINE CONSULTATION & INQUIRY FORM */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
        <div className={`rounded-3xl border p-8 sm:p-12 transition-all ${
          isDarkMode 
            ? 'bg-slate-900/90 border-slate-800' 
            : 'bg-white border-slate-200 shadow-xl'
        }`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Text */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold uppercase">
                <Mail className="w-3.5 h-3.5" />
                <span>Fintech Integration Specialists</span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-white tracking-tight">
                Ready to Integrate Secure Payments into Your Platform?
              </h3>

              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Whether you need automated virtual account generation for a school portal, multi-currency debit card processing for an e-commerce platform, or reliable VTU utilities, our engineering team will build and deploy the exact architecture for your needs.
              </p>

              <div className="space-y-3 pt-2 font-mono text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center space-x-3">
                  <PhoneCall className="w-4 h-4 text-rose-500" />
                  <span>Helpline: +234 705 801 6223</span>
                </div>
                <div className="flex items-center space-x-3">
                  <Mail className="w-4 h-4 text-blue-500" />
                  <span>Email: tonygists@gmail.com</span>
                </div>
                <div className="flex items-center space-x-3">
                  <Clock className="w-4 h-4 text-emerald-500" />
                  <span>Support: Monday – Saturday (8:00 AM – 8:00 PM WAT)</span>
                </div>
              </div>
            </div>

            {/* Right Form */}
            <div className="lg:col-span-7">
              <form onSubmit={handleFormSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Your Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Engr. Anthony Odijie"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      placeholder="e.g. name@school.edu.ng"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Phone / WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={e => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="e.g. +234 801 234 5678"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Organization / School / Business
                    </label>
                    <input
                      type="text"
                      value={formData.organization}
                      onChange={e => setFormData({ ...formData, organization: e.target.value })}
                      placeholder="e.g. Prime International College"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fintech Solution Required
                  </label>
                  <select
                    value={formData.solutionType}
                    onChange={e => setFormData({ ...formData, solutionType: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="Payment Gateway Integration">Payment Gateway Integration (Paystack, Flutterwave, Monnify, Interswitch)</option>
                    <option value="Automated Virtual Accounts">Automated Virtual Accounts (Dynamic & Dedicated NUBANs)</option>
                    <option value="School Fee & Tuition Collection">School Fee & Tuition Collection Systems</option>
                    <option value="Merchant Payment Portals">Merchant Payment Portals & E-Commerce Checkouts</option>
                    <option value="Airtime, Data & Utility Bill APIs">Airtime, Data, and Utility Bill APIs</option>
                    <option value="Secure Webhook & Notification Systems">Secure Webhook & Real-time Transaction Notifications</option>
                    <option value="Custom Fintech Architecture">Custom Fintech System / Enterprise Software Architecture</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Project Requirements / Specific Details *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={formData.message}
                    onChange={e => setFormData({ ...formData, message: e.target.value })}
                    placeholder="Describe your platform, anticipated monthly volume, specific gateway preference, or desired timeline..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  ></textarea>
                </div>

                {submitFeedback && (
                  <div className={`p-4 rounded-xl text-xs font-mono ${
                    submitStatus === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                  }`}>
                    {submitFeedback}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-xl bg-gradient-to-r from-rose-600 to-blue-600 hover:from-rose-700 hover:to-blue-700 text-white font-bold text-sm shadow-lg shadow-rose-600/25 transition-all duration-200 flex items-center justify-center space-x-2 cursor-pointer active:scale-97 uppercase tracking-wider disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'Submitting Request...' : 'Submit Integration Request'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* LIGHTBOX MODAL FOR QUICK INQUIRY */}
      {isQuoteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full text-left max-h-[90vh] overflow-y-auto shadow-2xl animate-scaleUp">
            <button
              onClick={() => setIsQuoteModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              ✕
            </button>

            <div className="space-y-4">
              <div>
                <span className="text-rose-600 dark:text-rose-400 font-mono text-[10px] uppercase font-bold tracking-wider">
                  TonyGists Money Transfer
                </span>
                <h3 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                  Request Solution Integration
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Fill in your details below and an integration engineer will follow up promptly.
                </p>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Solution Required
                  </label>
                  <input
                    type="text"
                    value={formData.solutionType}
                    onChange={e => setFormData({ ...formData, solutionType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Project Overview / Message *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={formData.message}
                    onChange={e => setFormData({ ...formData, message: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                  ></textarea>
                </div>

                {submitFeedback && (
                  <div className={`p-3 rounded-xl text-xs font-mono ${
                    submitStatus === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                  }`}>
                    {submitFeedback}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-blue-600 hover:from-rose-700 hover:to-blue-700 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-rose-600/20"
                >
                  {isSubmitting ? 'Sending Request...' : 'Send Inquiry'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
