import React, { useState } from 'react';
import { 
  Mail, 
  ShieldCheck, 
  Zap, 
  Lock, 
  Smartphone, 
  CheckCircle2, 
  ExternalLink, 
  Inbox, 
  Send, 
  Server, 
  UserCheck, 
  Sparkles, 
  ArrowRight,
  Copy,
  HelpCircle
} from 'lucide-react';

interface TonyGistsMailViewProps {
  isDarkMode: boolean;
  setTab?: (tab: string) => void;
}

export const TonyGistsMailView: React.FC<TonyGistsMailViewProps> = ({ isDarkMode, setTab }) => {
  const mailUrl = 'https://www.tonygistsmail.name.ng/';
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(mailUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const features = [
    {
      icon: Lock,
      title: 'Secure Email',
      desc: 'TLS/SSL encrypted email transmissions safeguarding your personal communications, attachments, and confidential correspondence across all networks.'
    },
    {
      icon: Zap,
      title: 'Fast Inbox',
      desc: 'Lightning-fast message loading speeds and instant email synchronization without clutter, latency, or unnecessary web bloat.'
    },
    {
      icon: ShieldCheck,
      title: 'Spam Protection',
      desc: 'Smart automated spam filters and anti-phishing inspection layers keeping malicious messages and junk out of your primary inbox.'
    },
    {
      icon: UserCheck,
      title: 'Easy Account Management',
      desc: 'Intuitive controls for profile settings, signatures, password management, mail forwarding, and custom email alias organization.'
    },
    {
      icon: Smartphone,
      title: 'Mobile-Friendly Interface',
      desc: 'Fluid, ultra-responsive webmail interface designed to look and work seamlessly on iPhones, Android smartphones, tablets, and desktop computers.'
    },
    {
      icon: Server,
      title: 'Reliable Delivery',
      desc: 'Enterprise-grade SMTP relay architecture guaranteeing high deliverability rates so your outgoing messages reach recipients reliably without delay.'
    }
  ];

  return (
    <div className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12 text-left">
      
      {/* 1. HERO SECTION */}
      <section className={`relative rounded-3xl overflow-hidden p-8 md:p-14 border shadow-2xl transition-all ${
        isDarkMode 
          ? 'bg-gradient-to-br from-slate-950 via-emerald-950/40 to-slate-900 border-emerald-800/40 shadow-emerald-950/30' 
          : 'bg-gradient-to-br from-emerald-50/80 via-white to-blue-50/60 border-emerald-100 shadow-emerald-900/10'
      }`}>
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          
          {/* Left Column Text Content */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Top Badge */}
            <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 font-mono text-[11px] font-bold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>Official Ecosystem Email Hub</span>
            </div>

            {/* Title & Subtitle */}
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black font-display text-slate-900 dark:text-white tracking-tight leading-tight">
                TonyGists Mail
              </h1>
              <p className="text-base sm:text-lg md:text-xl font-bold text-emerald-600 dark:text-emerald-400 font-display leading-snug">
                Official Email Platform for the TonyGists Ecosystem
              </p>
            </div>

            {/* Main Description */}
            <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
              Access <strong>TonyGists Mail</strong> to send, receive, and manage your emails securely from any device. Built to power seamless communications across the TonyGists media, educational, and tech software services network.
            </p>

            {/* Feature Highlights Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
              {[
                { icon: Lock, label: 'Encrypted Security' },
                { icon: Zap, label: 'Instant Delivery' },
                { icon: ShieldCheck, label: 'Spam Filtered' },
                { icon: Inbox, label: 'Clean Inbox' },
                { icon: Smartphone, label: 'Mobile Ready' },
                { icon: Send, label: 'High Deliverability' }
              ].map((pill, idx) => {
                const IconComp = pill.icon;
                return (
                  <div 
                    key={idx}
                    className={`flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      isDarkMode 
                        ? 'bg-slate-900/80 border-emerald-900/40 text-emerald-200' 
                        : 'bg-white/90 border-emerald-100 text-slate-700 shadow-2xs'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{pill.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Primary Action Buttons */}
            <div className="pt-4 flex flex-wrap items-center gap-4">
              <a
                href={mailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-7 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xl shadow-emerald-900/20 hover:shadow-emerald-900/30 transition-all duration-200 flex items-center space-x-2.5 cursor-pointer active:scale-97 font-mono uppercase tracking-wider"
              >
                <Mail className="w-5 h-5" />
                <span>Launch TonyGists Mail</span>
                <ExternalLink className="w-4 h-4 ml-1" />
              </a>

              <button
                onClick={handleCopyLink}
                className={`px-5 py-4 rounded-2xl font-bold text-xs border transition-all flex items-center space-x-2 cursor-pointer ${
                  isDarkMode 
                    ? 'border-slate-800 text-slate-300 hover:bg-slate-800/60' 
                    : 'border-slate-200 text-slate-600 bg-white hover:bg-slate-50'
                }`}
              >
                <Copy className="w-4 h-4 text-emerald-500" />
                <span>{copied ? 'Link Copied!' : 'Copy Portal URL'}</span>
              </button>
            </div>

          </div>

          {/* Right Column Visual Card */}
          <div className="lg:col-span-5">
            <div className={`p-6 sm:p-8 rounded-3xl border text-left space-y-6 relative overflow-hidden transition-all shadow-xl ${
              isDarkMode 
                ? 'bg-slate-950/90 border-emerald-800/50 shadow-emerald-950/40' 
                : 'bg-white border-emerald-200 shadow-emerald-900/10'
            }`}>
              
              {/* Card Header */}
              <div className="flex items-center justify-between border-b pb-4 border-slate-100 dark:border-slate-800">
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 font-bold">
                    <Mail className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight">
                      Webmail Console
                    </h3>
                    <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">
                      tonygistsmail.name.ng
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                  Active Gateway
                </span>
              </div>

              {/* Graphic Mock Inbox View */}
              <div className="space-y-3 font-sans text-xs">
                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-100'
                }`}>
                  <div className="flex items-center space-x-2.5 truncate">
                    <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center text-[10px]">
                      TG
                    </div>
                    <div className="truncate">
                      <p className="font-bold text-slate-900 dark:text-white truncate">TonyGists System Admin</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Welcome to your secure TonyGists Mailbox</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-500 font-bold shrink-0 ml-2">Just Now</span>
                </div>

                <div className={`p-3 rounded-xl border flex items-center justify-between ${
                  isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-100'
                }`}>
                  <div className="flex items-center space-x-2.5 truncate">
                    <div className="w-7 h-7 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center text-[10px]">
                      SEC
                    </div>
                    <div className="truncate">
                      <p className="font-bold text-slate-900 dark:text-white truncate">Security Guard</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Two-Factor & SSL Encryption Verification Complete</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-2">Today</span>
                </div>
              </div>

              {/* CTA Button in card */}
              <a
                href={mailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center space-x-2 shadow-md hover:shadow-lg cursor-pointer"
              >
                <span>Open Webmail Inbox</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

            </div>
          </div>

        </div>
      </section>

      {/* 2. CORE FEATURES GRID */}
      <section className="space-y-8">
        <div className="text-left space-y-2">
          <span className="text-xs font-mono uppercase tracking-wider font-bold text-emerald-600 dark:text-emerald-400">
            Platform Capabilities
          </span>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Why Choose TonyGists Mail?
          </h2>
          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm max-w-2xl">
            Engineered to deliver high security, privacy, and speed for every member of the TonyGists community.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className={`p-6 rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between space-y-4 ${
                  isDarkMode 
                    ? 'bg-slate-950/80 border-slate-800/80 hover:border-emerald-500/50' 
                    : 'bg-white border-slate-200/80 hover:border-emerald-300 shadow-2xs'
                }`}
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 font-bold">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-900 flex items-center text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold space-x-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified Standard</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. QUICK ACCESS & SUPPORT BANNER */}
      <section className={`p-8 rounded-3xl border flex flex-col md:flex-row items-center justify-between gap-6 ${
        isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-900 text-white border-slate-800'
      }`}>
        <div className="space-y-2 text-left max-w-2xl">
          <h3 className="text-xl sm:text-2xl font-display font-bold text-white">
            Ready to access your TonyGists Inbox?
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Click the button below to launch the webmail console directly in a secure new browser window.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={mailUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-3.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs sm:text-sm rounded-xl shadow-lg transition-all flex items-center gap-2 uppercase tracking-wider font-mono cursor-pointer"
          >
            <span>Open Mail Now</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          {setTab && (
            <button
              onClick={() => setTab('contact')}
              className="px-5 py-3.5 border border-slate-700 hover:bg-slate-800 text-slate-200 font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer"
            >
              Contact Support
            </button>
          )}
        </div>
      </section>

    </div>
  );
};
