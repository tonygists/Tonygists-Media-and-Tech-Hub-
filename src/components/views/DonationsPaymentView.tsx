import React, { useState, useEffect } from 'react';
import { 
  Heart, CreditCard, Copy, Check, ExternalLink, ShieldCheck, 
  Lock, Globe, ArrowRight, Sparkles, CheckCircle2, AlertCircle, 
  Mail, Phone, HelpCircle, Shield, RefreshCw, Landmark, Wallet,
  QrCode
} from 'lucide-react';
import { SiteSettings, PaymentOption, BankAccount } from '../../types';
import {
  fetchPaymentOptions,
  subscribeToPaymentOptions,
  getPublicBankAccounts,
  subscribeToPublicBankAccounts
} from '../../lib/db';
import { filterPublicBankAccounts } from '../../lib/bankAccountsPublic';
import { FALLBACK_PAYMENT_OPTIONS } from '../../data/mockData';

interface DonationsPaymentViewProps {
  isDarkMode: boolean;
  siteSettings: SiteSettings | null;
  setTab: (tab: string, itemId?: string | null) => void;
}

export const DonationsPaymentView: React.FC<DonationsPaymentViewProps> = ({
  isDarkMode,
  siteSettings,
  setTab
}) => {
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [isLoadingBanks, setIsLoadingBanks] = useState(true);
  const [copiedItem, setCopiedItem] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState('');

  // Fallback defaults if siteSettings has not loaded or specific fields are unconfigured
  const pageTitle = siteSettings?.donationPageTitle || 'Donations / Payment';
  const heroTitle = siteSettings?.donationHeroTitle || 'Support TonyGists';
  const heroSubtitle = siteSettings?.donationHeroSubtitle || 'Help Us Keep Building and Serving';
  
  const introText = siteSettings?.donationIntroText || 
    "Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.\n\nEvery contribution, regardless of the amount, is appreciated. Your support helps us maintain our platforms, improve our services, develop new tools, and make valuable resources more accessible to our community.\n\nIf you would like to support TonyGists, you can make a secure payment using one of the options below.";

  const sectionHeading = siteSettings?.donationSectionHeading || 'Choose Your Preferred Payment Method';
  const supportSubtitle = siteSettings?.donationSupportText || 
    "We provide different payment options so that supporters can choose the method that is most convenient for them.";

  const openInNewTab = siteSettings?.donationOpenInNewTab !== false;
  const thankYouMessage = siteSettings?.donationThankYouMessage || 
    'Thank you for your generosity and continuous partnership with TonyGists Media & Tech Hub!';

  // Load and subscribe to dynamic payment options and verified bank transfer accounts
  useEffect(() => {
    let isMounted = true;
    
    fetchPaymentOptions(false).then((options) => {
      if (isMounted) {
        setPaymentOptions(options && options.length > 0 ? options : FALLBACK_PAYMENT_OPTIONS);
        setIsLoadingOptions(false);
      }
    }).catch(() => {
      if (isMounted) {
        setPaymentOptions(FALLBACK_PAYMENT_OPTIONS);
        setIsLoadingOptions(false);
      }
    });

    const unsubscribeOptions = subscribeToPaymentOptions((options) => {
      if (isMounted) {
        setPaymentOptions(options && options.length > 0 ? options : FALLBACK_PAYMENT_OPTIONS);
        setIsLoadingOptions(false);
      }
    }, false);

    getPublicBankAccounts().then((accounts) => {
      if (isMounted) {
        setBankAccounts(filterPublicBankAccounts(accounts));
        setIsLoadingBanks(false);
      }
    }).catch(() => {
      if (isMounted) {
        setBankAccounts([]);
        setIsLoadingBanks(false);
      }
    });

    const unsubscribeBanks = subscribeToPublicBankAccounts((accounts) => {
      if (isMounted) {
        setBankAccounts(filterPublicBankAccounts(accounts));
        setIsLoadingBanks(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeOptions();
      unsubscribeBanks();
    };
  }, []);

  // Filter only active payment options marked to show on the donations page
  const activeOptions = paymentOptions.filter(
    (opt) => opt.isActive && (opt.showOnDonationsPage !== false)
  );
  const activeBankAccounts = filterPublicBankAccounts(bankAccounts);
  const isLoading = isLoadingOptions && isLoadingBanks;
  const hasAnyPaymentMethod = activeOptions.length > 0 || activeBankAccounts.length > 0;

  const handleCopyText = async (text: string, identifier: string, label: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedItem(identifier);
      setCopyFeedback(`${label} copied to clipboard!`);
      setTimeout(() => {
        setCopiedItem(null);
        setCopyFeedback('');
      }, 3000);
    } catch (err) {
      console.error('Failed to copy text:', err);
      setCopyFeedback('Please select and copy manually: ' + text);
    }
  };

  // Helper: Render Icon by string
  const renderIcon = (iconName?: string) => {
    switch (iconName) {
      case 'paypal':
        return <Globe className="w-6 h-6 text-blue-500" />;
      case 'bank':
        return <Landmark className="w-6 h-6 text-emerald-500" />;
      case 'wallet':
        return <Wallet className="w-6 h-6 text-amber-500" />;
      case 'qr-code':
        return <QrCode className="w-6 h-6 text-purple-500" />;
      case 'heart':
        return <Heart className="w-6 h-6 text-rose-500" />;
      case 'shield':
        return <ShieldCheck className="w-6 h-6 text-emerald-500" />;
      case 'credit-card':
      default:
        return <CreditCard className="w-6 h-6 text-emerald-500" />;
    }
  };

  // Split multi-paragraph text cleanly
  const introParagraphs = introText.split('\n\n').filter(p => p.trim().length > 0);

  return (
    <div className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
      
      {/* 1. Header Breadcrumbs & Status Tag */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4 text-left transition-colors duration-300 border-slate-200 dark:border-slate-800">
        <div className="flex items-center space-x-2 text-xs font-mono text-slate-500 dark:text-slate-400">
          <button 
            onClick={() => setTab('home')} 
            className="hover:text-[#315BFF] dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            Home
          </button>
          <span>/</span>
          <span className="text-slate-900 dark:text-slate-200 font-bold">{pageTitle}</span>
        </div>

        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[#315BFF]/10 text-[#315BFF] dark:text-blue-400 border border-[#315BFF]/20">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Verified Secure Gateway</span>
        </div>
      </div>

      {/* 2. Hero Header & Mission Overview */}
      <section className="text-center space-y-6 max-w-3xl mx-auto">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-gradient-to-br from-[#315BFF]/10 to-[#6C35D9]/10 border border-[#315BFF]/20 mb-2">
          <Heart className="w-8 h-8 text-[#315BFF] dark:text-blue-400 fill-[#315BFF]/15" />
        </div>

        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
          {heroTitle}
        </h1>

        <p className="font-display text-lg sm:text-xl font-medium text-[#315BFF] dark:text-blue-400">
          {heroSubtitle}
        </p>

        {/* Polished Write-up Paragraphs */}
        <div className="space-y-4 text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed text-center sm:text-left bg-white dark:bg-slate-900/60 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          {introParagraphs.map((para, idx) => (
            <p key={idx} className="leading-relaxed">
              {para}
            </p>
          ))}
        </div>
      </section>

      {/* 3. Choose Preferred Payment Method Section */}
      <section className="space-y-8">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wider uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Payment Methods</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {sectionHeading}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {supportSubtitle}
          </p>
        </div>

        {/* Dynamic Payment Options & Verified Bank Transfer Accounts */}
        {isLoading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-[#315BFF] animate-spin mx-auto" />
            <p className="text-xs font-mono text-slate-400">Loading secure payment options...</p>
          </div>
        ) : !hasAnyPaymentMethod ? (
          <div className="text-center py-12 p-8 bg-slate-900/40 border border-slate-800 rounded-3xl max-w-lg mx-auto">
            <CreditCard className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-white font-bold text-sm">No payment methods currently active.</p>
            <p className="text-xs text-slate-400 mt-1">Please contact us directly for manual sponsorship or payment inquiries.</p>
            <button
              onClick={() => setTab('contact')}
              className="mt-4 px-4 py-2 bg-[#315BFF] text-white rounded-xl font-mono text-xs font-bold hover:bg-[#254EDB] cursor-pointer"
            >
              Contact Support
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {activeOptions.length > 0 && (
              <div className={`grid grid-cols-1 ${activeOptions.length === 1 ? 'max-w-xl mx-auto' : 'md:grid-cols-2 lg:grid-cols-2'} gap-8 items-stretch`}>
            {activeOptions.map((opt) => {
              const targetUrl = (
                opt.url || 
                opt.paymentUrl || 
                (opt.id?.toLowerCase().includes('paystack') || opt.name?.toLowerCase().includes('paystack') 
                  ? (siteSettings?.donationPaystackUrl || 'https://paystack.shop/pay/tonygists') 
                  : '')
              ).trim();
              const hasUrl = !!targetUrl;
              const hasEmail = !!opt.email?.trim();
              const hasBank = !!opt.accountNumber?.trim();
              const optOpenNewTab = opt.openInNewTab !== undefined ? opt.openInNewTab : openInNewTab;
              const isPaystack = opt.id?.toLowerCase().includes('paystack') || opt.name?.toLowerCase().includes('paystack');
              
              const buttonLabel = (
                opt.buttonLabel || 
                opt.buttonText || 
                (isPaystack ? 'Pay with Paystack' : 'Pay / Support')
              );

              return (
                <div 
                  key={opt.id}
                  className="flex flex-col justify-between rounded-3xl p-8 border transition-all duration-300 shadow-sm hover:shadow-xl bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl -z-0"></div>
                  
                  <div className="space-y-6 relative z-10 text-left">
                    {/* Header Zone */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        {opt.badgeText && (
                          <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <span>{opt.badgeText}</span>
                          </div>
                        )}
                        <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white pt-2">
                          {opt.name}
                        </h3>
                      </div>

                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {renderIcon(opt.icon)}
                      </div>
                    </div>

                    {/* Subtitle & Description */}
                    <div className="space-y-2">
                      {opt.shortDescription && (
                        <p className="font-semibold text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-mono">
                          {opt.shortDescription}
                        </p>
                      )}
                      {opt.fullDescription && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {opt.fullDescription}
                        </p>
                      )}
                    </div>

                    {/* Payment URL Destination Box (Paystack & Online Gateways) */}
                    {hasUrl && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span>Payment Link:</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">VERIFIED</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                          <a
                            href={targetUrl}
                            target={optOpenNewTab ? '_blank' : undefined}
                            rel="noopener noreferrer"
                            className="font-mono text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 hover:underline truncate select-all"
                            title={`Open payment link: ${targetUrl}`}
                          >
                            {targetUrl}
                          </a>
                          
                          <button
                            type="button"
                            onClick={() => handleCopyText(
                              targetUrl, 
                              `${opt.id}-url`, 
                              isPaystack ? 'Paystack payment link copied.' : `${opt.name} payment link copied.`
                            )}
                            className={`p-2 px-3 rounded-lg font-mono text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer shrink-0 ${
                              copiedItem === `${opt.id}-url`
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                            title="Copy payment link to clipboard"
                            aria-label="Copy payment URL"
                          >
                            {copiedItem === `${opt.id}-url` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Link</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Email Destination Box (PayPal) */}
                    {hasEmail && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span>Recipient Email:</span>
                          <span className="text-blue-600 dark:text-blue-400 font-bold">VERIFIED</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate select-all">
                            {opt.email}
                          </span>
                          
                          <button
                            type="button"
                            onClick={() => handleCopyText(opt.email!, `${opt.id}-email`, 'PayPal email address copied.')}
                            className={`p-2 px-3 rounded-lg font-mono text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer shrink-0 ${
                              copiedItem === `${opt.id}-email`
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                            title="Copy email to clipboard"
                            aria-label="Copy recipient email"
                          >
                            {copiedItem === `${opt.id}-email` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Bank Details Destination Box */}
                    {hasBank && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span>Bank Account Details:</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">DIRECT WIRE</span>
                        </div>

                        <div className="space-y-1 text-xs">
                          {opt.bankName && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">Bank Name:</span>
                              <span className="font-bold text-slate-900 dark:text-white">{opt.bankName}</span>
                            </div>
                          )}
                          {opt.accountName && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">Account Name:</span>
                              <span className="font-bold text-slate-900 dark:text-white">{opt.accountName}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate select-all">
                            {opt.accountNumber}
                          </span>
                          
                          <button
                            type="button"
                            onClick={() => handleCopyText(opt.accountNumber!, `${opt.id}-account`, 'Bank account number copied.')}
                            className={`p-2 px-3 rounded-lg font-mono text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer shrink-0 ${
                              copiedItem === `${opt.id}-account`
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                            title="Copy account number"
                            aria-label="Copy account number"
                          >
                            {copiedItem === `${opt.id}-account` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Features list */}
                    {opt.features && opt.features.length > 0 && (
                      <ul className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400">
                        {opt.features.map((feat, fIdx) => (
                          <li key={fIdx} className="flex items-center space-x-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Action Buttons & Links */}
                  <div className="pt-8 relative z-10 text-left space-y-3">
                    {hasUrl ? (
                      <div className="space-y-2">
                        <a
                          href={targetUrl}
                          target={optOpenNewTab ? '_blank' : undefined}
                          rel="noopener noreferrer"
                          className="w-full py-4 px-6 rounded-2xl font-display font-bold text-sm sm:text-base bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center space-x-2.5 transition-all active:scale-[0.98] cursor-pointer"
                          aria-label={`${buttonLabel} (opens in a new tab)`}
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>{buttonLabel}</span>
                          <ExternalLink className="w-4 h-4 opacity-80" />
                        </a>
                      </div>
                    ) : hasEmail ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyText(opt.email!, `${opt.id}-email`, 'PayPal email address copied.')}
                          className="flex-1 py-4 px-6 rounded-2xl font-display font-bold text-sm sm:text-base bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                          <span>{copiedItem === `${opt.id}-email` ? 'Email Copied' : (opt.buttonLabel || opt.buttonText || 'Copy Payment Email')}</span>
                        </button>

                        <a
                          href={`mailto:${opt.email}?subject=TonyGists%20Support%20Payment&body=Hello%20TonyGists%20Team%2C%0A%0AI%20am%20making%20a%20support%2Fpayment%20contribution%20to%20TonyGists...`}
                          className="py-4 px-5 rounded-2xl font-display font-bold text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center space-x-2 transition-all cursor-pointer"
                          title="Send notice or query via Email"
                        >
                          <Mail className="w-4 h-4" />
                          <span>Send Notice</span>
                        </a>
                      </div>
                    ) : hasBank ? (
                      <button
                        type="button"
                        onClick={() => handleCopyText(opt.accountNumber!, `${opt.id}-account`, 'Bank account number copied.')}
                        className="w-full py-4 px-6 rounded-2xl font-display font-bold text-sm bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 flex items-center justify-center space-x-2 transition-all active:scale-[0.98] cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                        <span>{copiedItem === `${opt.id}-account` ? 'Account Number Copied' : (opt.buttonLabel || opt.buttonText || 'Copy Bank Account Details')}</span>
                      </button>
                    ) : null}

                    <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center font-mono flex items-center justify-center space-x-1 pt-1">
                      <Lock className="w-3 h-3 text-emerald-500" />
                      <span>256-Bit SSL Encrypted Verification</span>
                    </p>
                  </div>
                </div>
              );
            })}
              </div>
            )}

            {/* Verified Direct Bank Transfer Accounts synced from Admin CMS */}
            {activeBankAccounts.length > 0 && (
              <div className="space-y-6" data-testid="verified-bank-accounts-section">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-left">
                  <div className="space-y-1">
                    <div className="inline-flex items-center space-x-2 text-xs font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <Landmark className="w-4 h-4" />
                      <span>Direct Bank Transfer</span>
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                      Verified Bank Transfer Accounts
                    </h3>
                  </div>
                  <span className="inline-flex items-center self-start sm:self-center px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    {activeBankAccounts.length} Active {activeBankAccounts.length === 1 ? 'Account' : 'Accounts'}
                  </span>
                </div>

                <div className={`grid grid-cols-1 ${activeBankAccounts.length === 1 ? 'max-w-xl mx-auto' : 'md:grid-cols-2'} gap-6 items-stretch`}>
                  {activeBankAccounts.map((acc) => {
                    const copyId = `bank-${acc.id}`;
                    const isCopied = copiedItem === copyId;
                    const transferCodes = [
                      acc.sortCode ? { label: 'Sort Code', value: acc.sortCode } : null,
                      acc.bankCode ? { label: 'Bank Code', value: acc.bankCode } : null,
                      acc.swiftCode ? { label: 'SWIFT / BIC', value: acc.swiftCode } : null,
                    ].filter(Boolean) as Array<{ label: string; value: string }>;

                    return (
                      <div
                        key={acc.id}
                        className="flex flex-col justify-between rounded-3xl p-6 sm:p-8 border transition-all duration-300 shadow-sm hover:shadow-xl bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 relative overflow-hidden"
                      >
                        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl -z-0" />

                        <div className="space-y-5 relative z-10 text-left">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1.5">
                              <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <span>Verified Direct Transfer</span>
                              </div>
                              <h4 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white pt-1">
                                {acc.bankName}
                              </h4>
                            </div>

                            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                              <Landmark className="w-6 h-6 text-emerald-500" />
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              <span>Account Holder Name</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">VERIFIED</span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white break-words">
                              {acc.accountName}
                            </div>

                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase">
                                Account Number
                              </div>
                              <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                                <span className="font-mono text-base sm:text-lg font-bold tracking-wider text-slate-900 dark:text-white select-all">
                                  {acc.accountNumber}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleCopyText(acc.accountNumber, copyId, `${acc.bankName} account number`)}
                                  className={`p-2 px-3 rounded-lg font-mono text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer shrink-0 ${
                                    isCopied
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                  title="Copy account number"
                                  aria-label={`Copy ${acc.bankName} account number`}
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-white" />
                                      <span>Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {transferCodes.length > 0 && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {transferCodes.map((codeItem) => (
                                  <div key={codeItem.label} className="flex items-center justify-between sm:block">
                                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                                      {codeItem.label}
                                    </span>
                                    <span className="font-mono font-bold text-slate-900 dark:text-white select-all">
                                      {codeItem.value}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {acc.instructions && (
                            <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono uppercase text-[10px] block mb-1">
                                Transfer Instructions
                              </span>
                              {acc.instructions}
                            </div>
                          )}
                        </div>

                        <div className="pt-6 relative z-10 text-left space-y-3">
                          <button
                            type="button"
                            onClick={() => handleCopyText(acc.accountNumber, copyId, `${acc.bankName} account number`)}
                            className={`w-full py-3.5 px-6 rounded-2xl font-display font-bold text-sm flex items-center justify-center space-x-2 transition-all active:scale-[0.98] cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25'
                                : 'bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white shadow-lg shadow-slate-900/10 dark:shadow-emerald-600/25'
                            }`}
                          >
                            {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            <span>{isCopied ? 'Account Number Copied!' : 'Copy Account Number'}</span>
                          </button>

                          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center font-mono flex items-center justify-center space-x-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-500" />
                            <span>Verified TonyGists Direct Transfer Account</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Feedback Live Announcement */}
      {copyFeedback && (
        <div 
          role="status" 
          aria-live="polite" 
          className="fixed bottom-6 right-6 p-4 rounded-2xl bg-emerald-600 text-white font-mono text-xs font-bold shadow-2xl flex items-center space-x-2 z-50 animate-fadeIn"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{copyFeedback}</span>
        </div>
      )}

      {/* 5. Gratitude & Security Assurance Banner */}
      <section className="rounded-3xl p-8 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 text-white text-left space-y-4 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-rose-600/10 rounded-full blur-3xl"></div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center space-x-2 text-xs font-mono uppercase tracking-widest text-rose-400 font-bold">
              <Shield className="w-4 h-4" />
              <span>Gratitude & Transparency</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold">
              {thankYouMessage}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Your contribution directly supports hosting infrastructure, continuous CBT question database curation, open-access tools, and technical media publications for the Nigerian and global community.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto shrink-0">
            <button
              onClick={() => setTab('contact')}
              className="py-3 px-5 rounded-xl text-xs font-bold font-mono bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-rose-400" />
              <span>Contact for Custom Partnership</span>
            </button>
          </div>
        </div>
      </section>

    </div>
  );
};
