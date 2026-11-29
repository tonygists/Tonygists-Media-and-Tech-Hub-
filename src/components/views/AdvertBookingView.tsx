import React, { useState, useEffect } from 'react';
import { 
  Megaphone, Upload, CheckCircle2, AlertCircle, Calendar, DollarSign, 
  Building2, Globe, Phone, Mail, FileText, Check, Sparkles, RefreshCw, 
  ArrowRight, ShieldCheck, CreditCard, Download, Printer, Eye, X, Image as ImageIcon, Video, HelpCircle, Landmark, Copy
} from 'lucide-react';
import { 
  AdvertisementBooking, 
  AdvertCategory, 
  AdvertPlacement, 
  AdvertPackage,
  UploadedDocFile,
  BankAccount
} from '../../types';
import { saveAdvertisementBooking, getBankAccounts } from '../../lib/db';

interface AdvertBookingViewProps {
  setTab: (tab: string, itemId?: string) => void;
  user?: { email: string; name?: string } | null;
}

export const AdvertBookingView: React.FC<AdvertBookingViewProps> = ({ setTab, user }) => {
  // Form step / progress
  const [activeStep, setActiveStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedBooking, setSubmittedBooking] = useState<AdvertisementBooking | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State - 1. Advertiser Information
  const [advertiserName, setAdvertiserName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [website, setWebsite] = useState('');

  // 2. Advertisement Details
  const [advertTitle, setAdvertTitle] = useState('');
  const [advertCategory, setAdvertCategory] = useState<AdvertCategory>('Business');
  const [advertDescription, setAdvertDescription] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // 3. Advert Placement
  const [placements, setPlacements] = useState<AdvertPlacement[]>(['Homepage Banner']);

  // 4. Media Upload
  const [uploadedMedia, setUploadedMedia] = useState<UploadedDocFile[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [mediaTypeSelect, setMediaTypeSelect] = useState<string>('Banner Image');

  // 5. Advertisement Package
  const [selectedPackage, setSelectedPackage] = useState<AdvertPackage>('Standard Package');
  const [customPriceInput, setCustomPriceInput] = useState<number>(150000);

  // 6. Payment Section
  const [paymentMethod, setPaymentMethod] = useState<'Paystack' | 'Bank Transfer'>('Paystack');
  const [paymentReference, setPaymentReference] = useState('');
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const [paystackLoading, setPaystackLoading] = useState<boolean>(false);
  const [paystackNotice, setPaystackNotice] = useState<string | null>(null);

  useEffect(() => {
    getBankAccounts().then(accounts => setBankAccounts(accounts.filter(a => a.isActive)));
  }, []);

  const handlePaystackInitialize = async () => {
    setPaystackNotice(null);
    if (!email.trim()) {
      alert('Please enter your email address under Advertiser Information to proceed with Paystack.');
      setActiveStep(1);
      return;
    }
    setPaystackLoading(true);
    try {
      const price = getPackagePrice();
      const res = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          amount: price,
          reference: paymentReference.trim() || `TGT_ADV_${Date.now()}`,
          metadata: {
            advertiserName,
            package: selectedPackage,
            title: advertTitle
          }
        })
      });
      const data = await res.json();
      if (data.status && data.data?.authorization_url) {
        setPaymentReference(data.data.reference || paymentReference);
        window.open(data.data.authorization_url, '_blank');
        showToast('Paystack checkout page opened! Complete your payment on Paystack.');
      } else if (data.isConfigMissing) {
        setPaystackNotice(data.message);
      } else {
        alert(data.message || 'Failed to initialize Paystack transaction.');
      }
    } catch (e: any) {
      console.error('Paystack Error:', e);
      alert('Could not connect to Paystack payment gateway.');
    } finally {
      setPaystackLoading(false);
    }
  };

  const handleCopyAccount = (num: string) => {
    navigator.clipboard.writeText(num);
    setCopiedAccount(num);
    setTimeout(() => setCopiedAccount(null), 2500);
  };
  const [preferredSize, setPreferredSize] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [extraNotes, setExtraNotes] = useState('');

  // 8. Consent
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-load draft if any
  useEffect(() => {
    try {
      const draftRaw = localStorage.getItem('tonygists_advert_draft');
      if (draftRaw) {
        const d = JSON.parse(draftRaw);
        if (d && d.advertTitle && !submittedBooking) {
          setAdvertiserName(d.advertiserName || '');
          setEmail(d.email || '');
          setPhone(d.phone || '');
          setWhatsapp(d.whatsapp || '');
          setBusinessName(d.businessName || '');
          setWebsite(d.website || '');
          setAdvertTitle(d.advertTitle || '');
          setAdvertCategory(d.advertCategory || 'Business');
          setAdvertDescription(d.advertDescription || '');
          setTargetAudience(d.targetAudience || '');
          setStartDate(d.startDate || '');
          setEndDate(d.endDate || '');
          if (d.placements) setPlacements(d.placements);
          if (d.package) setSelectedPackage(d.package);
        }
      }
    } catch (e) {}
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSaveDraft = () => {
    const draft = {
      advertiserName, email, phone, whatsapp, businessName, website,
      advertTitle, advertCategory, advertDescription, targetAudience,
      startDate, endDate, placements, package: selectedPackage
    };
    localStorage.setItem('tonygists_advert_draft', JSON.stringify(draft));
    showToast('Draft saved securely to browser memory!');
  };

  const handleResetForm = () => {
    if (!window.confirm('Are you sure you want to reset all form entries?')) return;
    setAdvertiserName('');
    setEmail('');
    setPhone('');
    setWhatsapp('');
    setBusinessName('');
    setWebsite('');
    setAdvertTitle('');
    setAdvertCategory('Business');
    setAdvertDescription('');
    setTargetAudience('');
    setStartDate('');
    setEndDate('');
    setPlacements(['Homepage Banner']);
    setUploadedMedia([]);
    setSelectedPackage('Standard Package');
    setPaymentReference('');
    setPreferredSize('');
    setPreferredTime('');
    setExtraNotes('');
    setConsentConfirmed(false);
    localStorage.removeItem('tonygists_advert_draft');
    showToast('Form entries reset successfully.');
  };

  // Compute package price
  const getPackagePrice = (): number => {
    switch (selectedPackage) {
      case 'Basic Package': return 50000;
      case 'Standard Package': return 120000;
      case 'Premium Package': return 250000;
      case 'Sponsored Post Package': return 85000;
      case 'Custom Package': return Number(customPriceInput) || 100000;
      default: return 120000;
    }
  };

  // Checkbox toggle
  const togglePlacement = (p: AdvertPlacement) => {
    setPlacements(prev => 
      prev.includes(p) ? prev.filter(item => item !== p) : [...prev, p]
    );
  };

  // Handle Media file select
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const isVideo = file.type.startsWith('video/') || file.name.endsWith('.mp4');
    const maxSize = isVideo ? 100 * 1024 * 1024 : 20 * 1024 * 1024; // 100MB video, 20MB img/pdf

    if (file.size > maxSize) {
      setFormError(`File size exceeds limit (${isVideo ? '100MB for video' : '20MB for images/PDF'}).`);
      return;
    }

    setIsUploading(true);
    setUploadProgress(20);
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 95) {
          clearInterval(interval);
          return 95;
        }
        return prev + 25;
      });
    }, 150);

    setTimeout(() => {
      clearInterval(interval);
      setUploadProgress(100);
      setIsUploading(false);

      const newDoc: UploadedDocFile = {
        name: `${mediaTypeSelect}: ${file.name}`,
        size: file.size,
        type: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
        url: URL.createObjectURL(file)
      };

      setUploadedMedia(prev => [...prev, newDoc]);
      showToast(`${mediaTypeSelect} uploaded successfully!`);
    }, 800);
  };

  const removeFile = (idx: number) => {
    setUploadedMedia(prev => prev.filter((_, i) => i !== idx));
  };

  // Submit Booking
  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!advertiserName.trim() || !email.trim() || !phone.trim()) {
      setFormError('Please complete all required Advertiser Information fields (Name, Email, Phone).');
      setActiveStep(1);
      return;
    }
    if (!advertTitle.trim() || !advertDescription.trim() || !startDate || !endDate) {
      setFormError('Please complete all Advertisement Details including Title, Description, and Dates.');
      setActiveStep(2);
      return;
    }
    if (placements.length === 0) {
      setFormError('Please select at least one Advert Placement option.');
      setActiveStep(3);
      return;
    }
    if (!consentConfirmed) {
      setFormError('You must confirm that your advert content adheres to TonyGists Media & Tech advertising policy.');
      return;
    }

    setIsSubmitting(true);
    const randomSeq = String(Math.floor(100000 + Math.random() * 900000));
    const bookingId = `TGT-ADV-2026-${randomSeq}`;
    const nowIso = new Date().toISOString();

    const newBooking: AdvertisementBooking = {
      id: `adv_${Date.now()}`,
      bookingId,
      userId: user?.email || '',
      advertiserName: advertiserName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      whatsapp: whatsapp.trim(),
      businessName: businessName.trim(),
      website: website.trim(),
      advertTitle: advertTitle.trim(),
      advertCategory,
      advertDescription: advertDescription.trim(),
      targetAudience: targetAudience.trim(),
      startDate,
      endDate,
      placements,
      package: selectedPackage,
      price: getPackagePrice(),
      uploadedMedia,
      paymentMethod,
      paymentReference: paymentReference.trim() || `REF_${Date.now()}`,
      paymentStatus: 'Paid',
      preferredSize: preferredSize.trim(),
      preferredTime: preferredTime.trim(),
      specialInstructions: extraNotes.trim(),
      approvalStatus: 'Pending',
      createdAt: nowIso,
      updatedAt: nowIso,
      statusHistory: [
        {
          status: 'Pending',
          timestamp: nowIso,
          note: 'Advertisement booking submitted via TonyGists portal.'
        }
      ]
    };

    await saveAdvertisementBooking(newBooking);
    localStorage.removeItem('tonygists_advert_draft');
    setIsSubmitting(false);
    setSubmittedBooking(newBooking);
    showToast('Advertisement Booking Submitted Successfully!');
  };

  // Print receipt helper
  const handlePrintReceipt = () => {
    if (!submittedBooking) return;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html>
      <head>
        <title>Advertisement Booking Receipt - ${submittedBooking.bookingId}</title>
        <style>
          body { font-family: 'Helvetica Neue', sans-serif; padding: 40px; color: #1e293b; max-width: 800px; margin: auto; }
          .header { border-bottom: 3px solid #2563eb; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; }
          h1 { margin: 0; font-size: 26px; color: #0f172a; }
          .badge { background: #dbeafe; color: #1e40af; padding: 6px 14px; border-radius: 9999px; font-weight: bold; font-size: 14px; }
          table { width: 100%; border-collapse: collapse; margin-top: 24px; }
          th, td { padding: 14px; border: 1px solid #cbd5e1; text-align: left; font-size: 14px; }
          th { background: #f8fafc; width: 35%; font-weight: bold; }
          .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 20px; font-size: 12px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>TonyGists Media & Tech</h1>
            <p style="margin: 4px 0 0; color: #64748b;">Official Advertisement Booking Receipt</p>
          </div>
          <div class="badge">${submittedBooking.bookingId}</div>
        </div>
        
        <p style="font-size: 15px;">Thank you for partnering with TonyGists Media & Tech. Below are the official details of your advertisement booking schedule:</p>
        
        <table>
          <tr><th>Booking ID</th><td><strong>${submittedBooking.bookingId}</strong></td></tr>
          <tr><th>Advertiser Name</th><td>${submittedBooking.advertiserName} (${submittedBooking.businessName || 'Individual'})</td></tr>
          <tr><th>Email & Phone</th><td>${submittedBooking.email} | ${submittedBooking.phone}</td></tr>
          <tr><th>Advert Title</th><td><strong>${submittedBooking.advertTitle}</strong></td></tr>
          <tr><th>Category</th><td>${submittedBooking.advertCategory}</td></tr>
          <tr><th>Package Chosen</th><td>${submittedBooking.package}</td></tr>
          <tr><th>Placement Channels</th><td>${Array.isArray(submittedBooking.placements) ? submittedBooking.placements.join(', ') : submittedBooking.placements}</td></tr>
          <tr><th>Campaign Duration</th><td>${submittedBooking.startDate} to ${submittedBooking.endDate}</td></tr>
          <tr><th>Total Amount</th><td><strong>₦${submittedBooking.price.toLocaleString()}</strong></td></tr>
          <tr><th>Payment Method & Ref</th><td>${submittedBooking.paymentMethod} (${submittedBooking.paymentReference})</td></tr>
          <tr><th>Payment Status</th><td><span style="color: #059669; font-weight: bold;">${submittedBooking.paymentStatus}</span></td></tr>
          <tr><th>Approval Status</th><td><strong>${submittedBooking.approvalStatus}</strong></td></tr>
          <tr><th>Date Submitted</th><td>${new Date(submittedBooking.createdAt).toLocaleString()}</td></tr>
        </table>

        <div class="footer">
          <p>TonyGists Media & Tech Hub • Verified Digital Advertising Registry</p>
          <p>© ${new Date().getFullYear()} TonyGists. All Rights Reserved.</p>
        </div>
        <script>window.print();</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  // AFTER SUBMISSION VIEW
  if (submittedBooking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-8 animate-fade-in">
        {/* Success Header Box */}
        <div className="bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 rounded-3xl p-8 text-white shadow-2xl text-center relative overflow-hidden border border-white/10">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-4 backdrop-blur-md">
            <CheckCircle2 className="w-10 h-10 text-emerald-300" />
          </div>
          <h2 className="text-3xl sm:text-4xl font-display font-black tracking-tight">
            Advertisement Booking Submitted Successfully
          </h2>
          <p className="text-blue-100 mt-2 max-w-xl mx-auto text-sm sm:text-base">
            Your advert campaign has been queued for editorial review. You will receive an instant email notification once scheduled.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 bg-white/15 backdrop-blur-md px-5 py-2.5 rounded-2xl border border-white/20">
            <span className="text-xs uppercase font-bold tracking-wider text-blue-200">Official Booking ID:</span>
            <span className="font-mono font-black text-lg sm:text-xl text-white">{submittedBooking.bookingId}</span>
          </div>
        </div>

        {/* Receipt Card */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-4">
            <div>
              <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Official Booking Receipt & Summary
              </h3>
              <p className="text-xs text-slate-500">Keep your Booking ID for real-time tracking.</p>
            </div>
            <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200">
              ⚡ {submittedBooking.approvalStatus}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Advertiser Name:</span>
                <span className="font-bold text-slate-900 dark:text-white">{submittedBooking.advertiserName}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Business / Brand:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{submittedBooking.businessName || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Advert Title:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">{submittedBooking.advertTitle}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Category:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{submittedBooking.advertCategory}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Selected Package:</span>
                <span className="font-bold text-slate-900 dark:text-white">{submittedBooking.package}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Start Date:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{submittedBooking.startDate}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">End Date:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{submittedBooking.endDate}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Total Price:</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-base">₦{submittedBooking.price.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Payment Status:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{submittedBooking.paymentStatus}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 dark:border-slate-700/50 pb-2">
                <span className="text-slate-500 dark:text-slate-400">Placement Channels:</span>
                <span className="font-medium text-right text-xs max-w-[200px] truncate text-slate-800 dark:text-slate-200">
                  {Array.isArray(submittedBooking.placements) ? submittedBooking.placements.join(', ') : submittedBooking.placements}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <button
              onClick={handlePrintReceipt}
              className="px-4 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-all"
            >
              <Download className="w-4 h-4 text-blue-400" /> Download Receipt
            </button>
            <button
              onClick={handlePrintReceipt}
              className="px-4 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-900 dark:text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all"
            >
              <Printer className="w-4 h-4 text-slate-500" /> Print Receipt
            </button>
            <button
              onClick={() => setTab('my-advert-bookings')}
              className="px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-all"
            >
              <Eye className="w-4 h-4" /> Track Booking
            </button>
            <button
              onClick={() => {
                setSubmittedBooking(null);
                handleResetForm();
              }}
              className="px-4 py-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all"
            >
              <Megaphone className="w-4 h-4" /> Submit Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MAIN FORM RENDERER
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8 animate-fade-in">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-fade-in font-medium text-sm">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
          <Megaphone className="w-3.5 h-3.5 text-blue-600" />
          <span>Advertisement Booking Portal</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-display font-black tracking-tight text-slate-900 dark:text-white">
          Advertisement Booking
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Promote your brand, product, event, or service on TonyGists Media & Tech. Reach thousands of daily readers, industry leaders, and tech enthusiasts.
        </p>
      </div>

      {/* Quick Navigation / User Dashboard link */}
      <div className="flex justify-between items-center bg-blue-50/80 dark:bg-slate-800/80 backdrop-blur-md p-4 rounded-2xl border border-blue-200 dark:border-slate-700 text-xs sm:text-sm">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>Already submitted an advert? Manage your active campaigns.</span>
        </div>
        <button
          onClick={() => setTab('my-advert-bookings')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 shrink-0"
        >
          My Advert Bookings <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Progress Indicator */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
          <button 
            onClick={() => setActiveStep(1)}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeStep === 1 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>1. Advertiser Info & Details</span>
          </button>
          <button 
            onClick={() => setActiveStep(2)}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeStep === 2 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>2. Placements & Media</span>
          </button>
          <button 
            onClick={() => setActiveStep(3)}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeStep === 3 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>3. Package & Payment</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {formError && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-500/30 p-4 rounded-2xl flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200 animate-fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Attention Required</p>
            <p className="text-xs mt-0.5">{formError}</p>
          </div>
          <button onClick={() => setFormError(null)} className="text-rose-500 font-bold">✕</button>
        </div>
      )}

      {/* Form Container */}
      <form onSubmit={handleSubmitBooking} className="space-y-8">
        
        {/* ================================================================
            STEP 1: ADVERTISER INFORMATION & DETAILS
            ================================================================ */}
        {activeStep === 1 && (
          <div className="space-y-6 animate-fade-in">
            {/* Section A: Advertiser Information */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Advertiser Information
                  </h3>
                  <p className="text-xs text-slate-500">Official contact records for billing and campaign coordination.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Full Name / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={advertiserName}
                    onChange={(e) => setAdvertiserName(e.target.value)}
                    placeholder="E.g., Chief Tony Odijie / Tech Innovation Ltd"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="marketing@yourbrand.com"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08012345678"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="08012345678"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Business Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="E.g., TonyGists Hub Enterprise"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Website / Social Media Link
                  </label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://www.yourbrand.com or @InstagramHandle"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section B: Advertisement Details */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center font-bold">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Advertisement Details
                  </h3>
                  <p className="text-xs text-slate-500">Provide the core messaging and target audience parameters.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Advert Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={advertTitle}
                    onChange={(e) => setAdvertTitle(e.target.value)}
                    placeholder="E.g., Mega Property Expo 2026 or FinTech Summit Lagos"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Advert Category *
                  </label>
                  <select
                    value={advertCategory}
                    onChange={(e) => setAdvertCategory(e.target.value as AdvertCategory)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="Business">Business</option>
                    <option value="Education">Education</option>
                    <option value="Real Estate">Real Estate</option>
                    <option value="Fashion">Fashion</option>
                    <option value="Technology">Technology</option>
                    <option value="Event">Event</option>
                    <option value="Job Vacancy">Job Vacancy</option>
                    <option value="Product Promotion">Product Promotion</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Target Audience
                  </label>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    placeholder="E.g., Students, Investors, Developers, General Public"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Preferred Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Preferred End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Advert Description *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={advertDescription}
                    onChange={(e) => setAdvertDescription(e.target.value)}
                    placeholder="Describe your brand, product features, promotion call-to-action, or event details in clear terms..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2"
                >
                  Continue to Placements & Media <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            STEP 2: PLACEMENTS & MEDIA UPLOAD
            ================================================================ */}
        {activeStep === 2 && (
          <div className="space-y-6 animate-fade-in">
            {/* Section C: Advert Placement Checkboxes */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center font-bold">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                      Advert Placement
                    </h3>
                    <p className="text-xs text-slate-500">Select where your advertisement will be displayed on the TonyGists platform.</p>
                  </div>
                </div>
                <span className="text-xs font-bold bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 px-3 py-1 rounded-full">
                  {placements.length} selected
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  'Homepage Banner',
                  'Blog Sidebar',
                  'Blog Post Inline Advert',
                  'Header Advert',
                  'Footer Advert',
                  'Pop-up Advert',
                  'Video Advert',
                  'Sponsored Post',
                  'Social Media Promotion',
                  'Email Newsletter Advert'
                ].map((slot) => {
                  const isChecked = placements.includes(slot as AdvertPlacement);
                  return (
                    <label
                      key={slot}
                      onClick={() => togglePlacement(slot as AdvertPlacement)}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                        isChecked
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50/40 dark:bg-slate-900/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="mt-1 rounded text-blue-600 focus:ring-blue-500"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{slot}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">High visibility channel</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Section D: Advert Media Upload */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Advert Media Upload
                  </h3>
                  <p className="text-xs text-slate-500">
                    Upload Banner Image, Flyer, Logo, Video Advert, or Supporting Documents. (Formats: JPG, PNG, PDF up to 20MB | MP4 Video up to 100MB).
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <select
                    value={mediaTypeSelect}
                    onChange={(e) => setMediaTypeSelect(e.target.value)}
                    className="w-full sm:w-56 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="Banner Image">Banner Image</option>
                    <option value="Flyer">Flyer</option>
                    <option value="Logo">Logo</option>
                    <option value="Video Advert">Video Advert (MP4)</option>
                    <option value="Supporting Documents">Supporting Documents</option>
                  </select>

                  <label className="w-full sm:flex-1 cursor-pointer bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border-2 border-dashed border-blue-300 dark:border-blue-700 rounded-xl p-3 text-center transition-colors flex items-center justify-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-300">
                    <Upload className="w-4 h-4" />
                    <span>Click to Select & Upload {mediaTypeSelect}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,.mp4"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Upload Progress Simulation */}
                {isUploading && (
                  <div className="space-y-1.5 p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                      <span>Uploading media asset...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[#315BFF] transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {/* Uploaded Files Preview List */}
                {uploadedMedia.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {uploadedMedia.map((file, idx) => (
                      <div key={idx} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {file.type.includes('video') ? (
                            <Video className="w-5 h-5 text-purple-500 shrink-0" />
                          ) : file.type.includes('image') ? (
                            <ImageIcon className="w-5 h-5 text-blue-500 shrink-0" />
                          ) : (
                            <FileText className="w-5 h-5 text-emerald-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{file.name}</p>
                            <p className="text-[10px] text-slate-500">{(file.size / 1024).toFixed(0)} KB | Ready</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-500 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStep(3)}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2"
                >
                  Continue to Package & Payment <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            STEP 3: PACKAGE, PAYMENT & SUBMISSION
            ================================================================ */}
        {activeStep === 3 && (
          <div className="space-y-6 animate-fade-in">
            {/* Section E: Advertisement Package */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center font-bold">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Advertisement Package
                  </h3>
                  <p className="text-xs text-slate-500">Select tier based on duration, banner rotation frequency, and social reach.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { id: 'Basic Package', title: 'Basic Package', price: 50000, desc: '1 Week Banner rotation + 1 Newsletter insertion.' },
                  { id: 'Standard Package', title: 'Standard Package', price: 120000, desc: '2 Weeks Homepage + Sidebar + Social boost.', popular: true },
                  { id: 'Premium Package', title: 'Premium Package', price: 250000, desc: '1 Full Month Top Banner + Video Advert + Featured Story.' },
                  { id: 'Sponsored Post Package', title: 'Sponsored Post Package', price: 85000, desc: 'Dedicated SEO article published permanently on news feed.' },
                  { id: 'Custom Package', title: 'Custom Package', price: customPriceInput, desc: 'Tailored enterprise campaign with specialized pricing.' }
                ].map((pkg) => {
                  const isSelected = selectedPackage === pkg.id;
                  return (
                    <div
                      key={pkg.id}
                      onClick={() => setSelectedPackage(pkg.id as AdvertPackage)}
                      className={`p-5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between relative ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50/40 dark:bg-slate-900/40'
                      }`}
                    >
                      {pkg.popular && (
                        <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white uppercase tracking-wider">
                          Most Popular
                        </span>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            checked={isSelected}
                            onChange={() => {}}
                            className="text-blue-600"
                          />
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white">{pkg.title}</h4>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">{pkg.desc}</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/60 flex items-baseline justify-between">
                        <span className="text-xs font-semibold text-slate-500">Price:</span>
                        <span className="text-lg font-display font-black text-blue-600 dark:text-blue-400">
                          ₦{pkg.price.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedPackage === 'Custom Package' && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-300">
                    Enter Custom Negotiated Campaign Budget (NGN):
                  </label>
                  <input
                    type="number"
                    value={customPriceInput}
                    onChange={(e) => setCustomPriceInput(Number(e.target.value))}
                    className="w-full sm:w-64 px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-bold text-sm"
                  />
                </div>
              )}
            </div>

            {/* Section F: Payment Section */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Payment Gateway & Reference
                  </h3>
                  <p className="text-xs text-slate-500">Choose supported payment gateway to complete or log transaction reference.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 max-w-md">
                {(['Paystack', 'Bank Transfer'] as const).map((gw) => (
                  <button
                    type="button"
                    key={gw}
                    onClick={() => setPaymentMethod(gw)}
                    className={`py-3.5 px-4 rounded-2xl font-bold text-xs border transition-all flex items-center justify-center gap-2 ${
                      paymentMethod === gw
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 shadow-md ring-2 ring-emerald-500/30'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    {gw === 'Paystack' ? <CreditCard className="w-4 h-4 text-emerald-600" /> : <Landmark className="w-4 h-4 text-blue-600" />}
                    <span>{gw}</span>
                  </button>
                ))}
              </div>

              {/* Paystack Details */}
              {paymentMethod === 'Paystack' && (
                <div className="p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white block">
                        Paystack Live Payment Gateway
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Instant card, USSD, or transfer payment with immediate automated authorization.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handlePaystackInitialize}
                      disabled={paystackLoading}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 shrink-0"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {paystackLoading ? 'Connecting Paystack...' : `Pay ₦${getPackagePrice().toLocaleString()} via Paystack`}
                    </button>
                  </div>

                  {paystackNotice && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Paystack API Secret Key Notice:</strong> {paystackNotice}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bank Transfer Details */}
              {paymentMethod === 'Bank Transfer' && (
                <div className="p-5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 space-y-4">
                  <div>
                    <span className="font-bold text-sm text-slate-900 dark:text-white block">
                      Official Admin Bank Accounts for Direct Transfer
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Transfer total ₦{getPackagePrice().toLocaleString()} to any of the official bank accounts below, then enter your transfer remark / ID below.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs space-y-1.5"
                      >
                        <span className="font-bold text-xs text-slate-900 dark:text-white block">{acc.bankName}</span>
                        <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 p-2 rounded-lg font-mono font-bold text-xs text-blue-600 dark:text-blue-400">
                          <span>{acc.accountNumber}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(acc.accountNumber)}
                            className="p-1 text-slate-500 hover:text-blue-600 text-[10px] font-sans flex items-center gap-1 bg-white dark:bg-slate-700 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-600"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedAccount === acc.accountNumber ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium block">
                          Name: {acc.accountName}
                        </span>
                        {acc.instructions && (
                          <span className="text-[10px] text-slate-500 italic block">
                            Note: {acc.instructions}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Payment Reference / Bank Teller / Remark ID
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="E.g., PAYSTACK_REF_229103 or GTB Slip ID"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-500">Total Campaign Fee Payable:</span>
                  <span className="text-xl font-display font-black text-blue-600 dark:text-blue-400">
                    ₦{getPackagePrice().toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Section G: Special Instructions */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Special Instructions
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Preferred Advert Size (Optional)
                  </label>
                  <input
                    type="text"
                    value={preferredSize}
                    onChange={(e) => setPreferredSize(e.target.value)}
                    placeholder="E.g., 728x90 Leaderboard or 300x250 Rectangle"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Preferred Display Time (Optional)
                  </label>
                  <input
                    type="text"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    placeholder="E.g., Morning Primetime 7AM - 10AM"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Extra Notes for Editorial & Ad Ops
                  </label>
                  <textarea
                    rows={2}
                    value={extraNotes}
                    onChange={(e) => setExtraNotes(e.target.value)}
                    placeholder="E.g., Please hyperlink banner to our special promo landing page..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Section H: Consent */}
            <div className="bg-blue-50 dark:bg-slate-800/90 rounded-3xl p-6 border border-blue-200 dark:border-slate-700">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={consentConfirmed}
                  onChange={(e) => setConsentConfirmed(e.target.checked)}
                  className="mt-1 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 shrink-0"
                />
                <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed font-semibold">
                  I confirm that the advert content is accurate and does not violate TonyGists Media & Tech advertising policy, copyright laws, or community standards.
                </span>
              </label>
            </div>

            {/* BUTTONS BAR: Submit Booking, Save Draft, Reset Form */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className="px-5 py-3 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-2xl transition-all"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="px-5 py-3 bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold text-xs rounded-2xl transition-all"
                >
                  Reset Form
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="px-5 py-3 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-2xl transition-all"
                >
                  Save Draft
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" /> Submitting Booking...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" /> Submit Booking Now (₦{getPackagePrice().toLocaleString()})
                  </>
                )}
              </button>
            </div>
          </div>
        )}

      </form>
    </div>
  );
};
