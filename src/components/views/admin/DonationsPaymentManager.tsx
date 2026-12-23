import React, { useState, useEffect } from 'react';
import { 
  HeartHandshake, Plus, Edit2, Trash2, Check, ExternalLink, 
  Eye, RefreshCw, ArrowUp, ArrowDown, Power, 
  ShieldCheck, Lock, Globe, CreditCard, Landmark, Wallet,
  QrCode, Heart, Sparkles, CheckCircle2, AlertTriangle, 
  Search, SlidersHorizontal, ArrowUpDown, History,
  Save, RotateCcw, Copy, Info, CheckCircle
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { SiteSettings, PaymentOption, PaymentAuditLog, BankAccount } from '../../../types';
import { 
  fetchPaymentOptions, subscribeToPaymentOptions, createPaymentOption, 
  updatePaymentOption, deletePaymentOption, togglePaymentOptionStatus, 
  reorderPaymentOptions, fetchPaymentAuditLogs, subscribeToPaymentAuditLogs,
  updateSiteSettings, safeFormatDateTime,
  getBankAccounts, saveBankAccount, deleteBankAccount, DEFAULT_BANK_ACCOUNTS
} from '../../../lib/db';
import { FALLBACK_PAYMENT_OPTIONS } from '../../../data/mockData';

interface DonationsPaymentManagerProps {
  user: FirebaseUser;
  siteSettings: SiteSettings;
  onSettingsSaved?: () => void;
  setTab?: (tab: string, itemId?: string | null) => void;
}

const AVAILABLE_ICONS = [
  { id: 'credit-card', label: 'Credit Card', icon: CreditCard },
  { id: 'paypal', label: 'PayPal / Global', icon: Globe },
  { id: 'bank', label: 'Bank / Wire', icon: Landmark },
  { id: 'wallet', label: 'Digital Wallet', icon: Wallet },
  { id: 'qr-code', label: 'QR Code / Barcode', icon: QrCode },
  { id: 'heart', label: 'Heart / Support', icon: Heart },
  { id: 'shield', label: 'Shield / Secure', icon: ShieldCheck }
];

export const DonationsPaymentManager: React.FC<DonationsPaymentManagerProps> = ({
  user,
  siteSettings: initialSiteSettings,
  onSettingsSaved,
  setTab
}) => {

  // Bank Transfer Accounts state
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isLoadingBanks, setIsLoadingBanks] = useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [editingBankAccount, setEditingBankAccount] = useState<Partial<BankAccount>>({});
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [togglingBankId, setTogglingBankId] = useState<string | null>(null);
  const [deleteBankModal, setDeleteBankModal] = useState<{ open: boolean; bank: BankAccount | null }>({ open: false, bank: null });
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);

  const loadBankAccounts = async () => {
    setIsLoadingBanks(true);
    try {
      const data = await getBankAccounts();
      setBankAccounts(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.warn('Error loading bank accounts:', err);
      setBankAccounts([]);
    } finally {
      setIsLoadingBanks(false);
    }
  };

  useEffect(() => {
    loadBankAccounts();
  }, []);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBankAccount.bankName || !editingBankAccount.accountName || !editingBankAccount.accountNumber) {
      alert('Bank name, account name, and account number are required.');
      return;
    }
    setIsSavingBank(true);
    try {
      const bankId = editingBankAccount.id || ('bank_' + Date.now());
      const nowIso = new Date().toISOString();
      const accountToSave: BankAccount = {
        id: bankId,
        bankName: editingBankAccount.bankName.trim(),
        accountName: editingBankAccount.accountName.trim(),
        accountNumber: editingBankAccount.accountNumber.trim(),
        sortCode: editingBankAccount.sortCode?.trim() || '',
        swiftCode: editingBankAccount.swiftCode?.trim() || '',
        bankCode: editingBankAccount.bankCode?.trim() || '',
        instructions: editingBankAccount.instructions?.trim() || '',
        isActive: editingBankAccount.isActive !== false,
        displayOrder: editingBankAccount.displayOrder || (bankAccounts.length + 1),
        createdAt: editingBankAccount.createdAt || nowIso,
        updatedAt: nowIso
      };
      await saveBankAccount(accountToSave);
      await loadBankAccounts();
      setIsBankModalOpen(false);
      setEditingBankAccount({});
      if (onSettingsSaved) onSettingsSaved();
      alert('Bank account saved successfully!');
    } catch (err: any) {
      alert('Error saving bank account: ' + (err?.message || err));
    } finally {
      setIsSavingBank(false);
    }
  };

  const handleDeleteBank = async (id: string) => {
    try {
      await deleteBankAccount(id);
      await loadBankAccounts();
      setDeleteBankModal({ open: false, bank: null });
      if (onSettingsSaved) onSettingsSaved();
      alert('Bank account deleted successfully!');
    } catch (err: any) {
      alert('Error deleting bank account: ' + (err?.message || err));
    }
  };

  // Navigation sub-tabs within Donations/Payment CMS
  const [activeSubTab, setActiveSubTab] = useState<'methods' | 'banks' | 'content' | 'placement' | 'audit'>('methods');

  // Payment methods state
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');

  // Site Settings form state
  const [settingsForm, setSettingsForm] = useState<SiteSettings>({ ...initialSiteSettings });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal states for Payment Option Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<Partial<PaymentOption>>({});
  const [featureInput, setFeatureInput] = useState('');
  const [isSavingOption, setIsSavingOption] = useState(false);
  const [modalError, setModalError] = useState('');

  // Delete confirmation modal state
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    open: boolean;
    option: PaymentOption | null;
  }>({ open: false, option: null });
  const [isDeleting, setIsDeleting] = useState(false);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // Paystack Quick Config state
  const paystackOpt = paymentOptions.find(
    o => o.id?.toLowerCase().includes('paystack') || o.name?.toLowerCase().includes('paystack')
  );
  const [quickPaystackUrl, setQuickPaystackUrl] = useState('https://paystack.shop/pay/tonygists');
  const [quickPaystackButtonLabel, setQuickPaystackButtonLabel] = useState('Pay with Paystack');
  const [isSavingQuickPaystack, setIsSavingQuickPaystack] = useState(false);
  const [quickPaystackFeedback, setQuickPaystackFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (paystackOpt) {
      setQuickPaystackUrl(paystackOpt.url || paystackOpt.paymentUrl || 'https://paystack.shop/pay/tonygists');
      setQuickPaystackButtonLabel(paystackOpt.buttonLabel || paystackOpt.buttonText || 'Pay with Paystack');
    }
  }, [paystackOpt]);

  const handleSaveQuickPaystack = async () => {
    setIsSavingQuickPaystack(true);
    setQuickPaystackFeedback(null);
    try {
      const finalUrl = quickPaystackUrl.trim() || 'https://paystack.shop/pay/tonygists';
      const finalLabel = quickPaystackButtonLabel.trim() || 'Pay with Paystack';

      if (paystackOpt) {
        await updatePaymentOption(paystackOpt.id, {
          url: finalUrl,
          paymentUrl: finalUrl,
          buttonLabel: finalLabel,
          buttonText: finalLabel
        }, user, 'Updated Paystack Payment URL and Label');
      } else {
        await createPaymentOption({
          ...FALLBACK_PAYMENT_OPTIONS[0],
          url: finalUrl,
          paymentUrl: finalUrl,
          buttonLabel: finalLabel,
          buttonText: finalLabel
        }, user);
      }
      setQuickPaystackFeedback('Paystack payment settings updated and synced successfully!');
      setTimeout(() => setQuickPaystackFeedback(null), 4000);
      if (onSettingsSaved) onSettingsSaved();
    } catch (err: any) {
      setQuickPaystackFeedback(`Error: ${err?.message || err}`);
    } finally {
      setIsSavingQuickPaystack(false);
    }
  };

  // Synchronize initial settings if updated from parent
  useEffect(() => {
    setSettingsForm({ ...initialSiteSettings });
  }, [initialSiteSettings]);

  // Load and subscribe to payment options & audit logs
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchPaymentOptions(true).then((opts) => {
      if (isMounted) {
        setPaymentOptions(opts);
        setIsLoading(false);
      }
    });

    const unsubscribeOpts = subscribeToPaymentOptions((opts) => {
      if (isMounted) {
        setPaymentOptions(opts);
        setIsLoading(false);
      }
    }, true);

    const unsubscribeLogs = subscribeToPaymentAuditLogs((logs) => {
      if (isMounted) {
        setAuditLogs(logs);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeOpts();
      unsubscribeLogs();
    };
  }, []);

  // Filtered payment methods
  const filteredOptions = paymentOptions.filter((opt) => {
    const matchesSearch = !searchQuery.trim() || 
      opt.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (opt.shortDescription && opt.shortDescription.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (opt.email && opt.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (opt.url && opt.url.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (opt.accountNumber && opt.accountNumber.includes(searchQuery));

    const matchesStatus = 
      statusFilter === 'all' ||
      (statusFilter === 'active' && opt.isActive) ||
      (statusFilter === 'disabled' && !opt.isActive);

    return matchesSearch && matchesStatus;
  });

  // Handler: Open Add Modal
  const handleOpenAddModal = () => {
    const nextOrder = paymentOptions.length > 0 
      ? Math.max(...paymentOptions.map(o => o.displayOrder || 0)) + 1 
      : 1;

    setEditingOption({
      name: '',
      shortDescription: '',
      fullDescription: '',
      email: '',
      url: '',
      accountNumber: '',
      bankName: '',
      accountName: '',
      buttonLabel: 'Pay / Support',
      badgeText: '',
      icon: 'credit-card',
      features: ['Instant automated verification', '256-bit SSL encrypted checkout'],
      isActive: true,
      openInNewTab: true,
      showOnDonationsPage: true,
      showOnHomepageCta: true,
      showInNav: true,
      instructions: '',
      displayOrder: nextOrder
    });
    setFeatureInput('');
    setModalError('');
    setIsModalOpen(true);
  };

  // Handler: Open Edit Modal
  const handleOpenEditModal = (opt: PaymentOption) => {
    setEditingOption({ 
      ...opt, 
      url: opt.url || opt.paymentUrl || '',
      paymentUrl: opt.paymentUrl || opt.url || '',
      buttonLabel: opt.buttonLabel || opt.buttonText || (opt.name?.toLowerCase().includes('paystack') ? 'Pay with Paystack' : 'Pay / Support'),
      buttonText: opt.buttonText || opt.buttonLabel || (opt.name?.toLowerCase().includes('paystack') ? 'Pay with Paystack' : 'Pay / Support'),
      features: [...(opt.features || [])] 
    });
    setFeatureInput('');
    setModalError('');
    setIsModalOpen(true);
  };

  // Handler: Add feature bullet point in modal
  const handleAddFeature = () => {
    if (!featureInput.trim()) return;
    const currentFeatures = editingOption.features || [];
    setEditingOption({
      ...editingOption,
      features: [...currentFeatures, featureInput.trim()]
    });
    setFeatureInput('');
  };

  // Handler: Remove feature bullet point
  const handleRemoveFeature = (idx: number) => {
    const currentFeatures = editingOption.features || [];
    setEditingOption({
      ...editingOption,
      features: currentFeatures.filter((_, i) => i !== idx)
    });
  };

  // Handler: Save Payment Option (Create or Edit)
  const handleSaveOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOption.name?.trim()) {
      setModalError('Please enter a payment method name.');
      return;
    }

    setIsSavingOption(true);
    setModalError('');

    const normalizedUrl = (editingOption.url || editingOption.paymentUrl || '').trim();
    const normalizedButtonLabel = (editingOption.buttonLabel || editingOption.buttonText || 'Pay with Paystack').trim();

    const cleanOption: Partial<PaymentOption> = {
      ...editingOption,
      url: normalizedUrl,
      paymentUrl: normalizedUrl,
      buttonLabel: normalizedButtonLabel,
      buttonText: normalizedButtonLabel,
    };

    try {
      if (cleanOption.id) {
        // Update existing
        await updatePaymentOption(cleanOption.id, cleanOption, user);
      } else {
        // Create new
        await createPaymentOption(cleanOption, user);
      }

      setIsModalOpen(false);
      setEditingOption({});
      if (onSettingsSaved) onSettingsSaved();
    } catch (err: any) {
      console.error('Error saving payment option:', err);
      setModalError(err?.message || 'Failed to save payment option. Please try again.');
    } finally {
      setIsSavingOption(false);
    }
  };

  // Handler: Toggle Active/Disabled Quick Switch
  const handleToggleStatus = async (opt: PaymentOption) => {
    try {
      const newStatus = !opt.isActive;
      await togglePaymentOptionStatus(opt.id, newStatus, user);
    } catch (err: any) {
      alert(`Error toggling status: ${err?.message || err}`);
    }
  };

  // Handler: Reorder Move Up
  const handleMoveUp = async (idx: number) => {
    if (idx <= 0 || idx >= paymentOptions.length) return;
    const items = [...paymentOptions];
    const temp = items[idx - 1];
    items[idx - 1] = items[idx];
    items[idx] = temp;

    const orderedIds = items.map(o => o.id);
    try {
      await reorderPaymentOptions(orderedIds, user);
    } catch (err: any) {
      alert(`Error reordering: ${err?.message || err}`);
    }
  };

  // Handler: Reorder Move Down
  const handleMoveDown = async (idx: number) => {
    if (idx < 0 || idx >= paymentOptions.length - 1) return;
    const items = [...paymentOptions];
    const temp = items[idx + 1];
    items[idx + 1] = items[idx];
    items[idx] = temp;

    const orderedIds = items.map(o => o.id);
    try {
      await reorderPaymentOptions(orderedIds, user);
    } catch (err: any) {
      alert(`Error reordering: ${err?.message || err}`);
    }
  };

  // Handler: Open Delete Confirmation Modal
  const handleOpenDeleteModal = (opt: PaymentOption) => {
    setDeleteConfirmModal({ open: true, option: opt });
  };

  // Handler: Execute Delete
  const handleExecuteDelete = async () => {
    if (!deleteConfirmModal.option) return;
    setIsDeleting(true);
    try {
      await deletePaymentOption(deleteConfirmModal.option.id, user, true);
      setDeleteConfirmModal({ open: false, option: null });
      if (onSettingsSaved) onSettingsSaved();
    } catch (err: any) {
      alert(`Error deleting payment method: ${err?.message || err}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Handler: Save Global Page / Placement Site Settings
  const handleSavePageSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsFeedback(null);

    try {
      await updateSiteSettings(settingsForm);
      setSettingsFeedback({
        type: 'success',
        message: 'Donations page content and layout settings saved successfully!'
      });
      if (onSettingsSaved) onSettingsSaved();
      setTimeout(() => setSettingsFeedback(null), 5000);
    } catch (err: any) {
      console.error('Error saving settings:', err);
      setSettingsFeedback({
        type: 'error',
        message: err?.message || 'Failed to update site settings.'
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Handler: Reset Page Settings to Defaults
  const handleResetDefaults = () => {
    if (!confirm('Are you sure you want to reset Donations / Payment text content back to default values?')) return;
    setSettingsForm(prev => ({
      ...prev,
      donationPageEnabled: true,
      donationPageTitle: 'Donations / Payment',
      donationHeroTitle: 'Support TonyGists',
      donationHeroSubtitle: 'Help Us Keep Building and Serving',
      donationIntroText: 'Your support helps TonyGists continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.\n\nEvery contribution, regardless of the amount, is appreciated. Your support helps us maintain our platforms, improve our services, develop new tools, and make valuable resources more accessible to our community.\n\nIf you would like to support TonyGists, you can make a secure payment using one of the options below.',
      donationSupportText: 'We provide different payment options so that supporters can choose the method that is most convenient for them.',
      donationSectionHeading: 'Choose Your Preferred Payment Method',
      donationThankYouMessage: 'Thank you for your generosity and continuous partnership with TonyGists Media & Tech Hub!',
      donationShowHomepageCta: true,
      donationHomepageCtaText: 'Support TonyGists',
      donationHomepageCtaSubtitle: 'Help us maintain digital platforms, educational tools & media projects',
      donationShowInNav: true,
      donationShowInFooter: true,
      donationOpenInNewTab: true
    }));
  };

  // Helper: Render Icon by string
  const renderIcon = (iconName?: string) => {
    const found = AVAILABLE_ICONS.find(i => i.id === iconName);
    const IconComponent = found ? found.icon : CreditCard;
    return <IconComponent className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6 text-left animate-fadeIn text-xs">
      
      {/* 1. Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-indigo-950/40 border border-emerald-500/20 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-2">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-mono font-bold text-[10px] text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
              CMS Gateway
            </span>
          </div>
          <h3 className="text-white text-base md:text-lg font-display font-bold flex items-center space-x-2">
            <HeartHandshake className="w-5 h-5 text-emerald-400" />
            <span>Donations / Payment Management</span>
          </h3>
          <p className="text-[11px] text-slate-400 max-w-xl font-normal leading-relaxed">
            Full administrator control over payment gateways, payment methods, bank accounts, page content, homepage CTA, navigation links, and audit history.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/donations-payment"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-white font-mono font-bold text-xs flex items-center space-x-1.5 transition-all cursor-pointer shadow-sm"
          >
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
            <span>View Public Page</span>
            <ExternalLink className="w-3 h-3 text-slate-500" />
          </a>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs flex items-center space-x-1.5 transition-all cursor-pointer shadow-lg shadow-emerald-600/20 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Payment Option</span>
          </button>
        </div>
      </div>

      {/* 2. Sub-Tabs Navigation */}
      <div className="flex items-center space-x-2 border-b border-slate-800 pb-3 overflow-x-auto">
        <button
          onClick={() => setActiveSubTab('methods')}
          className={`px-4 py-2 rounded-xl font-mono font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'methods'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payment Methods ({paymentOptions.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('banks')}
          className={`px-4 py-2 rounded-xl font-mono font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'banks'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
          }`}
        >
          <Landmark className="w-3.5 h-3.5" />
          <span>Bank Transfer Accounts ({bankAccounts.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('content')}
          className={`px-4 py-2 rounded-xl font-mono font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'content'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
          }`}
        >
          <Edit2 className="w-3.5 h-3.5" />
          <span>Page Content &amp; Headings</span>
        </button>

        <button
          onClick={() => setActiveSubTab('placement')}
          className={`px-4 py-2 rounded-xl font-mono font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'placement'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Homepage CTA &amp; Navigation</span>
        </button>

        <button
          onClick={() => setActiveSubTab('audit')}
          className={`px-4 py-2 rounded-xl font-mono font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'audit'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-850 hover:text-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Audit Log ({auditLogs.length})</span>
        </button>
      </div>

      {/* 3. Feedback Notification Banner */}
      {settingsFeedback && (
        <div className={`p-4 rounded-2xl flex items-center space-x-3 shadow-lg animate-fadeIn ${
          settingsFeedback.type === 'success'
            ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
            : 'bg-rose-950/60 border border-rose-500/40 text-rose-300'
        }`}>
          {settingsFeedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="font-semibold text-xs font-mono">{settingsFeedback.message}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: PAYMENT METHODS MANAGEMENT TABLE & REORDERING                  */}
      {/* ========================================================================= */}
      {activeSubTab === 'methods' && (
        <div className="space-y-6">

          {/* Paystack Nigeria Gateway Quick Configuration Panel */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-950 border border-emerald-500/30 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h4 className="font-bold text-white text-sm">Paystack Nigeria Configuration</h4>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      FOR USERS IN NIGERIA
                    </span>
                    {paystackOpt ? (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        paystackOpt.isActive 
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}>
                        {paystackOpt.isActive ? 'Active' : 'Disabled'}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Not Found (Will Auto-Create on Save)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Direct online payment link for Nigerian debit cards, bank transfers, USSD, and QR codes.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {paystackOpt && (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(paystackOpt)}
                    className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                      paystackOpt.isActive 
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20' 
                        : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{paystackOpt.isActive ? 'Disable Paystack' : 'Enable Paystack'}</span>
                  </button>
                )}
                {paystackOpt && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(paystackOpt)}
                    className="px-3 py-1.5 rounded-xl font-mono text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all cursor-pointer flex items-center space-x-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Full Card</span>
                  </button>
                )}
              </div>
            </div>

            {/* URL and Label Quick Edit Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6 space-y-1">
                <label className="text-slate-400 block font-mono text-[10px] uppercase font-bold">
                  Paystack Payment URL <span className="text-emerald-400">*</span>
                </label>
                <input
                  type="url"
                  value={quickPaystackUrl}
                  onChange={(e) => setQuickPaystackUrl(e.target.value)}
                  placeholder="https://paystack.shop/pay/tonygists"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-emerald-400 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-slate-400 block font-mono text-[10px] uppercase font-bold">
                  Primary Button Label
                </label>
                <input
                  type="text"
                  value={quickPaystackButtonLabel}
                  onChange={(e) => setQuickPaystackButtonLabel(e.target.value)}
                  placeholder="Pay with Paystack"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveQuickPaystack}
                  disabled={isSavingQuickPaystack}
                  className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-mono font-bold text-xs transition-all shadow-md shadow-emerald-600/20 flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingQuickPaystack ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save URL</span>
                </button>

                <a
                  href={quickPaystackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 bg-slate-950 hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-emerald-400 rounded-xl transition-all cursor-pointer"
                  title="Test Paystack URL in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>

            {quickPaystackFeedback && (
              <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{quickPaystackFeedback}</span>
              </div>
            )}
          </div>
          
          {/* Controls Bar: Search & Status Filter */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search payment methods by name, email, URL, or bank..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-9 pr-4 text-xs text-white focus:outline-none focus:border-emerald-500 placeholder-slate-600 font-mono"
              />
            </div>

            <div className="flex items-center space-x-2 w-full sm:w-auto shrink-0">
              <select
                value={statusFilter}
                onChange={(e: any) => setStatusFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none font-mono"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="disabled">Disabled Only</option>
              </select>

              <button
                type="button"
                onClick={() => fetchPaymentOptions(true).then(setPaymentOptions)}
                className="p-2.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 rounded-xl transition-all cursor-pointer"
                title="Refresh from cloud database"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Payment Methods Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            {isLoading ? (
              <div className="text-center py-16">
                <RefreshCw className="w-8 h-8 text-emerald-500 mx-auto animate-spin mb-3" />
                <p className="text-slate-400 font-mono font-bold">Querying configured payment methods...</p>
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className="text-center py-16 px-4 space-y-3">
                <CreditCard className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-slate-300 font-display font-bold text-sm">No payment options found</p>
                <p className="text-slate-500 text-xs max-w-sm mx-auto">
                  {searchQuery ? 'No payment methods match your filter criteria.' : 'No payment methods are configured yet. Click "+ Add Payment Option" to create one.'}
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="mt-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-mono font-bold text-xs inline-flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Payment Option</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-slate-300 font-semibold border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-950/80 text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold border-b border-slate-800 select-none">
                      <th className="p-4 w-12 text-center">Order</th>
                      <th className="p-4">Payment Method</th>
                      <th className="p-4">Destination / Account</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Visibility</th>
                      <th className="p-4">Last Updated</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {filteredOptions.map((opt, idx) => (
                      <tr key={opt.id} className="hover:bg-slate-950/30 transition-colors">
                        
                        {/* Order & Reordering buttons */}
                        <td className="p-4 text-center">
                          <div className="flex flex-col items-center justify-center space-y-1">
                            <button
                              type="button"
                              onClick={() => handleMoveUp(idx)}
                              disabled={idx === 0}
                              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move Up in order"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <span className="font-mono text-[10px] text-slate-500 font-bold">
                              {opt.displayOrder ?? idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMoveDown(idx)}
                              disabled={idx === filteredOptions.length - 1}
                              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move Down in order"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        {/* Payment Method Name, Icon, Badge */}
                        <td className="p-4">
                          <div className="flex items-start space-x-3">
                            <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-emerald-400 shrink-0">
                              {renderIcon(opt.icon)}
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center space-x-2 flex-wrap">
                                <p className="text-white font-bold text-xs">{opt.name}</p>
                                {opt.badgeText && (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    {opt.badgeText}
                                  </span>
                                )}
                              </div>
                              {opt.shortDescription && (
                                <p className="text-[11px] text-slate-400 font-normal line-clamp-1 max-w-xs">
                                  {opt.shortDescription}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Destination: Email, URL, Bank details */}
                        <td className="p-4 font-mono text-[10px]">
                          {opt.email && (
                            <div className="text-slate-300 flex items-center space-x-1 truncate max-w-[200px]" title={opt.email}>
                              <span>✉️ {opt.email}</span>
                            </div>
                          )}
                          {opt.url && (
                            <div className="text-emerald-400 truncate max-w-[200px]" title={opt.url}>
                              <a href={opt.url} target="_blank" rel="noopener noreferrer" className="hover:underline flex items-center space-x-1">
                                <span>🔗 {opt.url}</span>
                              </a>
                            </div>
                          )}
                          {opt.accountNumber && (
                            <div className="text-slate-400">
                              🏦 {opt.bankName || 'Bank'}: <span className="text-white font-bold">{opt.accountNumber}</span>
                            </div>
                          )}
                          {!opt.email && !opt.url && !opt.accountNumber && (
                            <span className="text-slate-500 italic">No destination set</span>
                          )}
                        </td>

                        {/* Status: Active / Disabled */}
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(opt)}
                            className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                              opt.isActive
                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                                : 'bg-slate-800 border border-slate-700 text-slate-400 hover:bg-slate-750'
                            }`}
                            title="Click to toggle status"
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${opt.isActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`}></span>
                            <span>{opt.isActive ? 'ACTIVE' : 'DISABLED'}</span>
                          </button>
                        </td>

                        {/* Visibility Tags */}
                        <td className="p-4 font-mono text-[10px]">
                          <div className="flex flex-wrap gap-1">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] ${
                              opt.showOnDonationsPage ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-500'
                            }`}>
                              Page: {opt.showOnDonationsPage ? 'Yes' : 'No'}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] ${
                              opt.showOnHomepageCta ? 'bg-blue-500/10 text-blue-400' : 'bg-slate-800 text-slate-500'
                            }`}>
                              Home: {opt.showOnHomepageCta ? 'Yes' : 'No'}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] ${
                              opt.openInNewTab ? 'bg-indigo-500/10 text-indigo-400' : 'bg-slate-800 text-slate-500'
                            }`}>
                              NewTab: {opt.openInNewTab ? 'Yes' : 'No'}
                            </span>
                          </div>
                        </td>

                        {/* Last Updated */}
                        <td className="p-4 font-mono text-[10px] text-slate-400">
                          {opt.updatedAt ? safeFormatDateTime(opt.updatedAt) : 'Initial'}
                        </td>

                        {/* Actions */}
                        <td className="p-4 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(opt)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono font-bold text-[10px] inline-flex items-center space-x-1 transition-all cursor-pointer"
                            title="Edit Payment Method"
                          >
                            <Edit2 className="w-3 h-3 text-emerald-400" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDeleteModal(opt)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 font-mono font-bold text-[10px] inline-flex items-center space-x-1 transition-all cursor-pointer"
                            title="Delete Payment Method"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: PAGE CONTENT & HEADINGS FORM                                   */}
      {/* ========================================================================= */}
      
      {/* =========================================================================
          SUB-TAB 1.5: BANK TRANSFER ACCOUNTS CMS
          ========================================================================= */}
      {activeSubTab === 'banks' && (
        <div className="space-y-6">
          <div className="p-6 bg-slate-950 border border-slate-850 rounded-3xl space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-850 pb-4">
              <div>
                <h4 className="text-white font-bold text-base font-display flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-rose-500" />
                  <span>Verified Bank Transfer Accounts ({bankAccounts.length})</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Manage direct bank wire details, account numbers, sort codes, transfer instructions, and display status.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBankAccount({
                      bankName: '',
                      accountName: '',
                      accountNumber: '',
                      sortCode: '',
                      instructions: 'Please include your Booking ID or Full Name in the transfer description/memo.',
                      isActive: true,
                      displayOrder: bankAccounts.length + 1
                    });
                    setIsBankModalOpen(true);
                  }}
                  className="px-4 py-2.5 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white font-mono font-bold text-xs rounded-xl shadow cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>ADD BANK ACCOUNT</span>
                </button>
                <button
                  type="button"
                  onClick={loadBankAccounts}
                  className="p-2.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-white rounded-xl cursor-pointer"
                  title="Refresh Bank Accounts"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingBanks ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {bankAccounts.length === 0 ? (
              <div className="p-12 text-center bg-slate-900/50 rounded-2xl border border-dashed border-slate-800 space-y-2">
                <Landmark className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-white font-bold text-xs">No Bank Transfer Accounts Configured</p>
                <p className="text-slate-400 text-[11px]">Click "ADD BANK ACCOUNT" above to add your first bank transfer details.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bankAccounts.map((acc) => (
                  <div key={acc.id} className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-4 shadow-lg hover:border-slate-750 transition-all flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-rose-400 font-bold text-sm flex items-center gap-2">
                          <Landmark className="w-4 h-4 text-rose-500" />
                          <span>{acc.bankName}</span>
                        </span>
                        <span className={`px-2 py-0.5 text-[9px] font-mono font-bold rounded border uppercase ${
                          acc.isActive !== false
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}>
                          {acc.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </div>

                      <div className="space-y-1 bg-slate-950 p-3 rounded-xl border border-slate-850 font-mono text-xs">
                        <div className="text-slate-400 text-[10px] uppercase font-bold">Account Number</div>
                        <div className="flex items-center justify-between">
                          <span className="text-white font-bold text-base tracking-widest">{acc.accountNumber}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(acc.accountNumber);
                              setCopiedBankId(acc.id);
                              setTimeout(() => setCopiedBankId(null), 2000);
                            }}
                            className="p-1.5 bg-slate-900 text-slate-400 hover:text-white rounded-lg border border-slate-800 text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            {copiedBankId === acc.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedBankId === acc.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <div className="text-slate-300 text-[11px] pt-1 font-sans font-semibold">{acc.accountName}</div>
                        {(acc.sortCode || acc.bankCode || acc.swiftCode) && (
                          <div className="text-slate-500 text-[10px]">Code: {acc.sortCode || acc.bankCode || acc.swiftCode}</div>
                        )}
                      </div>

                      {acc.instructions && (
                        <div className="text-[11px] text-slate-400 bg-slate-950/50 p-2.5 rounded-xl border border-slate-900 italic">
                          💡 {acc.instructions}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-850 text-xs">
                      <button
                        type="button"
                        disabled={togglingBankId === acc.id}
                        onClick={async () => {
                          setTogglingBankId(acc.id);
                          try {
                            await saveBankAccount({ ...acc, isActive: acc.isActive === false });
                            await loadBankAccounts();
                            if (onSettingsSaved) onSettingsSaved();
                          } catch (err: any) {
                            alert('Error updating bank account status: ' + (err?.message || err));
                          } finally {
                            setTogglingBankId(null);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer disabled:opacity-60 ${
                          acc.isActive !== false
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                        }`}
                      >
                        {togglingBankId === acc.id ? 'Updating...' : (acc.isActive !== false ? 'Disable' : 'Enable')}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBankAccount({ ...acc });
                            setIsBankModalOpen(true);
                          }}
                          className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs flex items-center gap-1 font-mono cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-blue-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteBankModal({ open: true, bank: acc })}
                          className="p-2 rounded-xl bg-slate-950 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-800 text-xs flex items-center gap-1 font-mono cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

{activeSubTab === 'content' && (
        <form onSubmit={handleSavePageSettings} className="space-y-6">
          <div className="p-6 bg-slate-950 border border-slate-850 rounded-3xl space-y-4">
            
            <div className="border-b border-slate-850 pb-3 flex items-center justify-between">
              <h4 className="text-white text-sm font-bold font-display flex items-center space-x-2">
                <Globe className="w-4 h-4 text-emerald-400" />
                <span>Page Headings &amp; Intro Write-Up</span>
              </h4>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.donationPageEnabled !== false}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationPageEnabled: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-800"
                />
                <span className="text-xs font-bold text-white">Enable Public Page</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Page Route Title (Navigation &amp; SEO)</label>
                <input
                  type="text"
                  required
                  value={settingsForm.donationPageTitle || 'Donations / Payment'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationPageTitle: e.target.value })}
                  placeholder="Donations / Payment"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                />
                <p className="text-[10px] text-slate-500 font-mono">Public URL route: /donations-payment</p>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Hero Headline Title</label>
                <input
                  type="text"
                  required
                  value={settingsForm.donationHeroTitle || 'Support TonyGists'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationHeroTitle: e.target.value })}
                  placeholder="Support TonyGists"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Hero Subtitle / Mission Tagline</label>
              <input
                type="text"
                required
                value={settingsForm.donationHeroSubtitle || 'Help Us Keep Building and Serving'}
                onChange={(e) => setSettingsForm({ ...settingsForm, donationHeroSubtitle: e.target.value })}
                placeholder="Help Us Keep Building and Serving"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Main Write-Up / Introduction Text</label>
              <textarea
                rows={5}
                required
                value={settingsForm.donationIntroText || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, donationIntroText: e.target.value })}
                placeholder="Your support helps TonyGists continue developing useful digital platforms..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium leading-relaxed font-sans"
              />
              <p className="text-[10px] text-slate-500 font-mono">Use double line breaks to separate paragraphs on the public page.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Payment Methods Section Heading</label>
                <input
                  type="text"
                  value={settingsForm.donationSectionHeading || 'Choose Your Preferred Payment Method'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationSectionHeading: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Payment Options Subheading Description</label>
                <input
                  type="text"
                  value={settingsForm.donationSupportText || 'We provide different payment options so that supporters can choose the method that is most convenient for them.'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationSupportText: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Thank You / Transparency Message (Bottom of Page)</label>
              <textarea
                rows={2}
                value={settingsForm.donationThankYouMessage || 'Thank you for your generosity and continuous partnership with TonyGists Media & Tech Hub!'}
                onChange={(e) => setSettingsForm({ ...settingsForm, donationThankYouMessage: e.target.value })}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium leading-relaxed"
              />
            </div>

            {/* SEO & Meta Tags */}
            <div className="pt-4 border-t border-slate-850 space-y-3">
              <h5 className="font-bold text-white font-mono text-xs uppercase flex items-center space-x-1.5">
                <Search className="w-3.5 h-3.5 text-blue-400" />
                <span>SEO &amp; Search Metadata</span>
              </h5>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Meta Title Tag</label>
                  <input
                    type="text"
                    value={settingsForm.donationSeoTitle || 'Donations / Payment - Support TonyGists Media & Tech Hub'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationSeoTitle: e.target.value })}
                    placeholder="Donations / Payment - Support TonyGists"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Canonical URL</label>
                  <input
                    type="text"
                    value={settingsForm.donationCanonicalUrl || 'https://tonygists.name.ng/donations-payment'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationCanonicalUrl: e.target.value })}
                    placeholder="https://tonygists.name.ng/donations-payment"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Meta Description</label>
                <textarea
                  rows={2}
                  value={settingsForm.donationSeoDescription || 'Support TonyGists and help us continue developing useful digital platforms, educational resources, technology solutions, media projects, and online services.'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationSeoDescription: e.target.value })}
                  placeholder="Meta description for search engines..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-slate-850">
              <button
                type="submit"
                disabled={isSavingSettings}
                className="w-full sm:flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving to Database...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Page Content &amp; SEO</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetDefaults}
                className="w-full sm:w-auto px-4 py-3 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-rose-400 font-mono font-bold text-xs rounded-xl border border-slate-800 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>

          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: HOMEPAGE CTA & NAVIGATION PLACEMENT                            */}
      {/* ========================================================================= */}
      {activeSubTab === 'placement' && (
        <form onSubmit={handleSavePageSettings} className="space-y-6">
          <div className="p-6 bg-slate-950 border border-slate-850 rounded-3xl space-y-6">
            
            {/* Header */}
            <div className="border-b border-slate-850 pb-3">
              <h4 className="text-white text-sm font-bold font-display flex items-center space-x-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                <span>Navigation &amp; Homepage Placement Settings</span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                Configure where and how support buttons and call-to-actions appear across the site.
              </p>
            </div>

            {/* Navigation & Footer Placement Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.donationShowInNav !== false}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationShowInNav: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-950 border-slate-700"
                  />
                  <span className="font-bold text-white">Header Navigation Link</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Displays "Donations / Payment" in the top navigation dropdown menu.
                </p>
              </div>

              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.donationShowInFooter !== false}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationShowInFooter: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-950 border-slate-700"
                  />
                  <span className="font-bold text-white">Footer Quick Link</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Displays "💝 Donations / Payment" in the website footer column.
                </p>
              </div>

              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.donationOpenInNewTab !== false}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationOpenInNewTab: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-950 border-slate-700"
                  />
                  <span className="font-bold text-white">Open Links in New Tab</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Payment checkout links open external windows in a new browser tab.
                </p>
              </div>
            </div>

            {/* Homepage CTA Section Configuration */}
            <div className="p-5 bg-slate-900/90 border border-emerald-500/20 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span className="font-bold text-white text-xs">Homepage Support CTA Banner</span>
                </div>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.donationShowHomepageCta !== false}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationShowHomepageCta: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-400 bg-slate-950 border-slate-700"
                  />
                  <span className="font-bold text-emerald-300 text-xs">Display on Homepage</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Homepage CTA Heading</label>
                  <input
                    type="text"
                    value={settingsForm.donationHomepageCtaText || 'Support TonyGists'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationHomepageCtaText: e.target.value })}
                    placeholder="Support TonyGists"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">CTA Button Text</label>
                  <input
                    type="text"
                    value={settingsForm.donationHomepageCtaButtonText || 'Support TonyGists / Make a Payment'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationHomepageCtaButtonText: e.target.value })}
                    placeholder="Support TonyGists / Make a Payment"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Homepage CTA Subtitle / Description</label>
                <textarea
                  rows={2}
                  value={settingsForm.donationHomepageCtaSubtitle || 'Help us maintain digital platforms, educational tools & media projects'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, donationHomepageCtaSubtitle: e.target.value })}
                  placeholder="Help us maintain digital platforms..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">CTA Target Destination</label>
                  <input
                    type="text"
                    value={settingsForm.donationHomepageCtaDestination || '/donations-payment'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, donationHomepageCtaDestination: e.target.value })}
                    placeholder="/donations-payment"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Banner Placement Position</label>
                  <select
                    value={settingsForm.donationHomepageCtaPosition || 'bottom'}
                    onChange={(e: any) => setSettingsForm({ ...settingsForm, donationHomepageCtaPosition: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none font-mono"
                  >
                    <option value="bottom">Bottom of Homepage (Recommended)</option>
                    <option value="middle">Middle (After Services)</option>
                    <option value="top">Top (Below Hero)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-slate-850">
              <button
                type="submit"
                disabled={isSavingSettings}
                className="w-full sm:flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving to Database...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Placement &amp; CTA Settings</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: AUDIT LOGS                                                     */}
      {/* ========================================================================= */}
      {activeSubTab === 'audit' && (
        <div className="space-y-4">
          <div className="p-6 bg-slate-950 border border-slate-850 rounded-3xl space-y-4">
            <div className="border-b border-slate-850 pb-3 flex items-center justify-between">
              <div>
                <h4 className="text-white text-sm font-bold font-display flex items-center space-x-2">
                  <History className="w-4 h-4 text-emerald-400" />
                  <span>Administrative Payment Audit History</span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Chronological trail of every payment method creation, modification, deletion, and toggle.
                </p>
              </div>
              <span className="font-mono text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-bold">
                {auditLogs.length} Events Logged
              </span>
            </div>

            {auditLogs.length === 0 ? (
              <div className="text-center py-12 text-slate-500 font-mono text-xs">
                No administrative changes recorded in payment audit logs yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                          log.action.includes('Created') ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          log.action.includes('Deleted') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                          log.action.includes('Toggled') ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                          'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                        }`}>
                          {log.action}
                        </span>
                        <span className="font-bold text-white">{log.paymentOptionName}</span>
                      </div>
                      {log.details && (
                        <p className="text-[11px] text-slate-400 font-normal">{log.details}</p>
                      )}
                    </div>

                    <div className="text-right shrink-0 space-y-0.5 font-mono text-[10px]">
                      <p className="text-slate-300 font-bold">{log.adminEmail || 'admin@tonygists.name.ng'}</p>
                      <p className="text-slate-500">{log.timestamp ? safeFormatDateTime(log.timestamp) : 'Recently'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT PAYMENT OPTION                                       */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-2xl w-full text-left max-h-[90vh] overflow-y-auto shadow-2xl animate-scaleUp">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
              <div className="space-y-0.5">
                <h3 className="font-display font-bold text-base md:text-lg text-white flex items-center space-x-2">
                  <CreditCard className="w-5 h-5 text-emerald-400" />
                  <span>{editingOption.id ? 'Edit Payment Option' : 'Create New Payment Option'}</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Configure this payment gateway's public details, destination, and visibility.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-500/40 text-rose-300 rounded-xl text-xs font-mono">
                {modalError}
              </div>
            )}

            {/* Modal Form */}
            <form onSubmit={handleSaveOption} className="space-y-4 text-xs font-medium">
              
              {/* Method Name & Badge Text */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Payment Method Name *</label>
                  <input
                    type="text"
                    required
                    value={editingOption.name || ''}
                    onChange={(e) => setEditingOption({ ...editingOption, name: e.target.value })}
                    placeholder="e.g. Paystack, PayPal, Direct Bank Transfer"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Badge / Region Pill Text</label>
                  <input
                    type="text"
                    value={editingOption.badgeText || ''}
                    onChange={(e) => setEditingOption({ ...editingOption, badgeText: e.target.value })}
                    placeholder="e.g. 🇳🇬 Nigeria & Local Cards, 🌍 Global"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Descriptions */}
              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Short Subtitle Description</label>
                <input
                  type="text"
                  value={editingOption.shortDescription || ''}
                  onChange={(e) => setEditingOption({ ...editingOption, shortDescription: e.target.value })}
                  placeholder="e.g. For users in Nigeria - Debit cards, Bank transfer & USSD"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Full Description / Helper Note</label>
                <textarea
                  rows={2}
                  value={editingOption.fullDescription || ''}
                  onChange={(e) => setEditingOption({ ...editingOption, fullDescription: e.target.value })}
                  placeholder="e.g. Use Paystack to make your payment securely online with cards or transfers."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Payment Destination: URL, Email, Bank Accounts */}
              <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl space-y-3">
                <h5 className="font-bold text-white font-mono text-[11px] uppercase flex items-center space-x-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Payment Destinations &amp; Endpoints</span>
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-400 block font-mono text-[10px] uppercase">Payment / Checkout URL</label>
                    <input
                      type="url"
                      value={editingOption.url || ''}
                      onChange={(e) => setEditingOption({ ...editingOption, url: e.target.value })}
                      placeholder="https://paystack.shop/pay/tonygists"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 block font-mono text-[10px] uppercase">Recipient / Account Email</label>
                    <input
                      type="email"
                      value={editingOption.email || ''}
                      onChange={(e) => setEditingOption({ ...editingOption, email: e.target.value })}
                      placeholder="tonyonosemudiana@yahoo.com"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>
                </div>

                {/* Bank details (Optional) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-900">
                  <div className="space-y-1">
                    <label className="text-slate-400 block font-mono text-[10px] uppercase">Bank Name</label>
                    <input
                      type="text"
                      value={editingOption.bankName || ''}
                      onChange={(e) => setEditingOption({ ...editingOption, bankName: e.target.value })}
                      placeholder="e.g. Wema Bank / GTBank"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-white placeholder-slate-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 block font-mono text-[10px] uppercase">Account Number</label>
                    <input
                      type="text"
                      value={editingOption.accountNumber || ''}
                      onChange={(e) => setEditingOption({ ...editingOption, accountNumber: e.target.value })}
                      placeholder="e.g. 0123456789"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-white placeholder-slate-600 focus:outline-none font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 block font-mono text-[10px] uppercase">Account Name</label>
                    <input
                      type="text"
                      value={editingOption.accountName || ''}
                      onChange={(e) => setEditingOption({ ...editingOption, accountName: e.target.value })}
                      placeholder="e.g. TonyGists Media"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-white placeholder-slate-600 focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Button Label & Icon Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Primary Button Label</label>
                  <input
                    type="text"
                    value={editingOption.buttonLabel || 'Pay with Paystack'}
                    onChange={(e) => setEditingOption({ ...editingOption, buttonLabel: e.target.value })}
                    placeholder="e.g. Pay with Paystack"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Card Icon Design</label>
                  <select
                    value={editingOption.icon || 'credit-card'}
                    onChange={(e) => setEditingOption({ ...editingOption, icon: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none font-mono"
                  >
                    {AVAILABLE_ICONS.map((i) => (
                      <option key={i.id} value={i.id}>{i.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bullet points / Features */}
              <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl space-y-3">
                <label className="text-slate-400 block font-bold font-mono text-[10px] uppercase">Feature Checkmarks / Benefits List</label>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={featureInput}
                    onChange={(e) => setFeatureInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddFeature(); } }}
                    placeholder="Type benefit (e.g. 'Instant debit card payments') and press Enter..."
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-2 text-xs text-white placeholder-slate-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-mono font-bold text-xs cursor-pointer"
                  >
                    + Add
                  </button>
                </div>

                {editingOption.features && editingOption.features.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {editingOption.features.map((feat, fIdx) => (
                      <li key={fIdx} className="flex items-center justify-between p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-xs">
                        <div className="flex items-center space-x-2 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{feat}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFeature(fIdx)}
                          className="text-rose-400 hover:text-rose-300 text-[10px] font-mono uppercase font-bold px-1.5 cursor-pointer"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Visibility & Toggle Controls */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-950 border border-slate-850 rounded-2xl">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingOption.isActive !== false}
                    onChange={(e) => setEditingOption({ ...editingOption, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                  />
                  <span className="font-bold text-white text-xs">Is Active</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingOption.openInNewTab !== false}
                    onChange={(e) => setEditingOption({ ...editingOption, openInNewTab: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                  />
                  <span className="font-bold text-white text-xs">New Tab</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingOption.showOnDonationsPage !== false}
                    onChange={(e) => setEditingOption({ ...editingOption, showOnDonationsPage: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                  />
                  <span className="font-bold text-white text-xs">Public Page</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingOption.showOnHomepageCta !== false}
                    onChange={(e) => setEditingOption({ ...editingOption, showOnHomepageCta: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                  />
                  <span className="font-bold text-white text-xs">Home CTA</span>
                </label>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl font-mono font-bold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingOption}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-mono font-bold text-xs cursor-pointer transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50 flex items-center space-x-1.5"
                >
                  {isSavingOption ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Payment Method</span>
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DELETE CONFIRMATION                                                */}
      {/* ========================================================================= */}
      {deleteConfirmModal.open && deleteConfirmModal.option && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-6 text-left shadow-2xl animate-scaleUp">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <span>Delete "{deleteConfirmModal.option.name}"?</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to delete this payment method? It will immediately be removed from the public Donations / Payment page and database records.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-850">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal({ open: false, option: null })}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl font-bold font-mono text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isDeleting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold font-mono text-xs transition-all cursor-pointer shadow-lg disabled:opacity-50 flex items-center space-x-1.5"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    
      {/* =========================================================================
          BANK ACCOUNT CREATE / EDIT MODAL
          ========================================================================= */}
      {isBankModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-6 shadow-2xl my-8 text-left max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-rose-500" />
                  <span>{editingBankAccount?.id ? 'Edit Bank Account Details' : 'Add New Bank Transfer Account'}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure bank name, account holder name, account number, codes, and transfer instructions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBankModalOpen(false);
                  setEditingBankAccount({});
                }}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveBank} className="space-y-4 text-xs font-semibold">
              <div className="space-y-1.5">
                <label className="text-slate-300">Bank Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Access Bank Plc, GTBank, Zenith Bank, Kuda Bank"
                  value={editingBankAccount?.bankName || ''}
                  onChange={(e) => setEditingBankAccount(prev => ({ ...prev, bankName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300">Account Holder Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. TonyGists Media & Tech Digital Services"
                    value={editingBankAccount?.accountName || ''}
                    onChange={(e) => setEditingBankAccount(prev => ({ ...prev, accountName: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-300">Account Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 0102938475"
                    value={editingBankAccount?.accountNumber || ''}
                    onChange={(e) => setEditingBankAccount(prev => ({ ...prev, accountNumber: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300">Sort Code / Bank Code / Swift Code</label>
                  <input
                    type="text"
                    placeholder="e.g. 044-150148 or GTBINGLA"
                    value={editingBankAccount?.sortCode || editingBankAccount?.bankCode || ''}
                    onChange={(e) => setEditingBankAccount(prev => ({ ...prev, sortCode: e.target.value, bankCode: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-slate-300">Display Order</label>
                  <input
                    type="number"
                    value={editingBankAccount?.displayOrder || 1}
                    onChange={(e) => setEditingBankAccount(prev => ({ ...prev, displayOrder: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300">Transfer Instructions / Memo Guide</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Please include your Booking ID or Full Name in the transfer description/memo."
                  value={editingBankAccount?.instructions || ''}
                  onChange={(e) => setEditingBankAccount(prev => ({ ...prev, instructions: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-rose-500 font-sans text-xs"
                />
              </div>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingBankAccount?.isActive !== false}
                  onChange={(e) => setEditingBankAccount(prev => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
                />
                <span className="text-slate-200">Account Status Active (Visible on Public Web Portal)</span>
              </label>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsBankModalOpen(false);
                    setEditingBankAccount({});
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBank}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white font-bold cursor-pointer shadow flex items-center gap-2"
                >
                  {isSavingBank && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Save Bank Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE BANK ACCOUNT MODAL */}
      {deleteBankModal.open && deleteBankModal.bank && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl text-left">
            <div className="flex items-center space-x-3 text-rose-500">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-white font-bold text-base font-display">Confirm Bank Account Deletion</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete the bank account <strong className="text-white">{deleteBankModal.bank.bankName} ({deleteBankModal.bank.accountNumber})</strong>? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteBankModal({ open: false, bank: null })}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteBank(deleteBankModal.bank!.id)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer shadow"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
</div>
  );
};
