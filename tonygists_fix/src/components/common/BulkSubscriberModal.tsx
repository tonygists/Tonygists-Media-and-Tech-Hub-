import React, { useState, useMemo } from 'react';
import {
  X, Mail, Users, CheckCircle2, AlertCircle, Copy, Check,
  Sparkles, Filter, Trash2, ArrowRight, Loader2, RefreshCw, ShieldCheck
} from 'lucide-react';
import { extractEmailsFromText, BulkEmailExtractionResult } from '../../lib/emailUtils';
import { bulkSubscribeToNewsletter } from '../../lib/db';
import { SubscriberCategoryPreferences } from '../../types';

// Example list provided by user for rapid 1-click testing
export const SAMPLE_BULK_EMAIL_TEXT = `olateju.olabisi@mandilasng.com
iquomellyho@gmail.com
toluwaseladele@gmail.com
zakkakefas@gmail.com
ehisadiat@gmail.com
celestine.eronmonsele@itcplcng.com
kareemabiola22@gmail.com
isaacogieva@yahoo.com
olamajo@gmail.com 
unwafo78@yahoo.com
sankalprajtiwari@hotmail.com 
akinladapo@yahoo.com
adoyiabel.e@gmail.com 
aadesanmi@makon-group.com
chichinedu@gmail.com
femielijahafolabi@gmail.com
adetutua7@gmail.com
paul_ohioma@yahoo.com
Onelson@nelsonww.com, onelson@nelsonww.com
damilolaolaniyi63@yahoo.com
rotiminatialo@gmail.com
chiomamaduneme81@gmail.com 
akutukpa@yahoo.com
nkiruezieke@gmail.com
anitaijiogbor@gmail.com 
osenihappy1@gmail.com
ogunsholaolumide@yahoo.com 
toluotemuyiwa@gmail.com
soogeegood@yahoo.com
thuttuh@yahoo.com 
imohsamson@gmail.com 
nosaehigie28@gmail.com
isabotanosa@gmail.com 
kamel.ayache@imperialcitizenship.com
kunledhod@yahoo.com
mailandy4u@yahoo.com
reachede22@gmail.com
alokehinde22@gmail.com 
abiolaolubiyi@gmail.com
olapadebusola26@gmail.com
natoninaira@yahoo.com
hanifwalid@yahoo.com
merigah.saad@gmail.com
moorejoshua34@yahoo.com
rita_adeyemo@yahoo.com
omameirene@gmail.com
ivionufan@yahoo.com
edore.peter@gmail.com
iduntheodora@gmail.com
temilord1@yahoo.com
yusndeen21@yahoo.com
akiyiechete@gmail.com
olofinabiodun@yahoo.com
itiveh.daniel@gmail.com
phoebeabbey489@gmail.com
orjismart01@gmail.com`;

interface BulkSubscriberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (stats: {
    totalIdentified: number;
    newSubscribers: number;
    resubscribed: number;
    alreadyActive: number;
  }) => void;
  initialText?: string;
  sourceContext?: 'admin' | 'homepage';
}

export const BulkSubscriberModal: React.FC<BulkSubscriberModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialText = '',
  sourceContext = 'admin'
}) => {
  const [rawInput, setRawInput] = useState(initialText);
  const [excludedEmails, setExcludedEmails] = useState<Set<string>>(new Set());
  const [searchPreview, setSearchPreview] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<{
    success: boolean;
    totalIdentified: number;
    newSubscribers: number;
    resubscribed: number;
    alreadyActive: number;
    message: string;
  } | null>(null);

  const [preferences, setPreferences] = useState<SubscriberCategoryPreferences>({
    allUpdates: true,
    blogPosts: true,
    products: true,
    portfolio: true,
    announcements: true,
    specialUpdates: true,
    newPages: true,
    newContent: true
  });

  // Automatically update input if initialText changes when opening
  React.useEffect(() => {
    if (initialText && !rawInput) {
      setRawInput(initialText);
    }
  }, [initialText]);

  // Real-time Extraction
  const extraction: BulkEmailExtractionResult = useMemo(() => {
    return extractEmailsFromText(rawInput);
  }, [rawInput]);

  // Active candidate emails (excluding manually deleted chips)
  const candidateEmails = useMemo(() => {
    return extraction.validEmails.filter(e => !excludedEmails.has(e));
  }, [extraction.validEmails, excludedEmails]);

  // Filtered preview for searching inside extracted emails
  const filteredPreviewEmails = useMemo(() => {
    if (!searchPreview.trim()) return candidateEmails;
    const q = searchPreview.trim().toLowerCase();
    return candidateEmails.filter(e => e.includes(q));
  }, [candidateEmails, searchPreview]);

  if (!isOpen) return null;

  const handleExcludeEmail = (email: string) => {
    setExcludedEmails(prev => {
      const next = new Set(prev);
      next.add(email);
      return next;
    });
  };

  const handleRestoreAll = () => {
    setExcludedEmails(new Set());
  };

  const handleLoadSample = () => {
    setRawInput(SAMPLE_BULK_EMAIL_TEXT);
    setExcludedEmails(new Set());
    setResultSummary(null);
    setErrorMessage(null);
  };

  const handleClear = () => {
    setRawInput('');
    setExcludedEmails(new Set());
    setResultSummary(null);
    setErrorMessage(null);
  };

  const handleSubscribeAll = async () => {
    if (candidateEmails.length === 0) {
      setErrorMessage("No valid email addresses found to subscribe.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await bulkSubscribeToNewsletter(candidateEmails, preferences);
      if (res.success) {
        setResultSummary({
          success: true,
          totalIdentified: res.totalIdentified,
          newSubscribers: res.newSubscribers,
          resubscribed: res.resubscribed,
          alreadyActive: res.alreadyActive,
          message: res.message
        });

        if (onSuccess) {
          onSuccess({
            totalIdentified: res.totalIdentified,
            newSubscribers: res.newSubscribers,
            resubscribed: res.resubscribed,
            alreadyActive: res.alreadyActive
          });
        }
      } else {
        setErrorMessage(res.message || "Failed to process bulk subscriptions.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="bulk-subscriber-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="bulk-subscriber-modal-content"
        className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 text-left shadow-2xl relative max-h-[92vh] overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-white text-base sm:text-lg font-display font-bold">
                  Bulk Email Subscription
                </h3>
                <span className="px-2 py-0.5 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded text-[10px] font-mono uppercase tracking-wider font-bold">
                  {sourceContext === 'admin' ? 'Admin Portal' : 'Newsletter Hub'}
                </span>
              </div>
              <p className="text-slate-400 text-xs mt-0.5">
                Paste any list of email addresses separated by newlines, commas, or spaces. The engine will automatically identify and subscribe all valid addresses.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SUCCESS SUMMARY BANNER (Shown when completed) */}
        {resultSummary && (
          <div className="p-4 bg-emerald-950/60 border border-emerald-500/50 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-emerald-300 font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span>Bulk Subscription Completed!</span>
              </div>
              <button
                type="button"
                onClick={() => setResultSummary(null)}
                className="text-emerald-400 hover:text-emerald-200 text-[11px] underline cursor-pointer"
              >
                Add more
              </button>
            </div>
            <p className="text-slate-200 font-sans">{resultSummary.message}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
              <div className="bg-slate-950/80 p-2 rounded border border-emerald-500/30">
                <span className="text-slate-400 block text-[10px]">Total Processed:</span>
                <strong className="text-white text-sm">{resultSummary.totalIdentified}</strong>
              </div>
              <div className="bg-slate-950/80 p-2 rounded border border-emerald-500/30">
                <span className="text-emerald-400 block text-[10px]">Newly Added:</span>
                <strong className="text-emerald-300 text-sm">{resultSummary.newSubscribers}</strong>
              </div>
              <div className="bg-slate-950/80 p-2 rounded border border-emerald-500/30">
                <span className="text-amber-400 block text-[10px]">Restored:</span>
                <strong className="text-amber-300 text-sm">{resultSummary.resubscribed}</strong>
              </div>
              <div className="bg-slate-950/80 p-2 rounded border border-emerald-500/30">
                <span className="text-slate-400 block text-[10px]">Already Active:</span>
                <strong className="text-slate-300 text-sm">{resultSummary.alreadyActive}</strong>
              </div>
            </div>
          </div>
        )}

        {/* ERROR BANNER */}
        {errorMessage && (
          <div className="p-3 bg-rose-950/60 border border-rose-500/50 rounded-xl text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* TEXTAREA & PARSER CONTROLS */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label className="font-bold text-slate-300 flex items-center space-x-1.5">
              <span>Paste Email Addresses or Raw Text:</span>
            </label>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleLoadSample}
                className="text-rose-400 hover:text-rose-300 text-[11px] font-mono font-semibold flex items-center gap-1 cursor-pointer bg-slate-950 px-2 py-1 rounded border border-slate-800"
                title="Populate input with the 55 user sample emails"
              >
                <Sparkles className="w-3 h-3 text-rose-400" />
                <span>Load Sample List (55 Emails)</span>
              </button>
              {rawInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-slate-500 hover:text-slate-300 text-[11px] font-mono cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <textarea
            id="bulk-email-input-textarea"
            rows={7}
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              setResultSummary(null);
            }}
            placeholder={`Paste email list here, e.g.:
olateju.olabisi@mandilasng.com
iquomellyho@gmail.com
toluwaseladele@gmail.com
Onelson@nelsonww.com, onelson@nelsonww.com
...`}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 font-mono placeholder-slate-600 focus:outline-none focus:border-rose-500 transition-colors resize-y leading-relaxed"
          />
        </div>

        {/* PARSING LIVE METRICS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          {/* Total Unique Valid Identified */}
          <div className="bg-slate-950 border border-slate-850 p-2.5 rounded-xl">
            <span className="text-[10px] text-slate-500 uppercase block font-bold">Identified</span>
            <div className="text-base font-bold text-white flex items-center gap-1.5 mt-0.5">
              <Mail className="w-4 h-4 text-rose-400" />
              <span>{candidateEmails.length}</span>
            </div>
          </div>

          {/* Raw Total Matches */}
          <div className="bg-slate-950 border border-slate-850 p-2.5 rounded-xl">
            <span className="text-[10px] text-slate-500 uppercase block font-bold">Raw Matches</span>
            <div className="text-base font-bold text-slate-300 mt-0.5">
              {extraction.totalRawFound}
            </div>
          </div>

          {/* Duplicates Merged */}
          <div className="bg-slate-950 border border-slate-850 p-2.5 rounded-xl">
            <span className="text-[10px] text-slate-500 uppercase block font-bold">Duplicates Merged</span>
            <div className="text-base font-bold text-amber-400 mt-0.5">
              {extraction.duplicateCount}
            </div>
          </div>

          {/* Excluded by User */}
          <div className="bg-slate-950 border border-slate-850 p-2.5 rounded-xl">
            <span className="text-[10px] text-slate-500 uppercase block font-bold">Excluded</span>
            <div className="text-base font-bold text-slate-400 mt-0.5 flex items-center justify-between">
              <span>{excludedEmails.size}</span>
              {excludedEmails.size > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreAll}
                  className="text-[10px] text-rose-400 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* IDENTIFIED EMAILS PREVIEW LIST */}
        {candidateEmails.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-mono text-[11px]">
                Previewing <strong className="text-white">{filteredPreviewEmails.length}</strong> of <strong className="text-white">{candidateEmails.length}</strong> identified emails:
              </span>
              {candidateEmails.length > 8 && (
                <input
                  type="text"
                  placeholder="Filter preview..."
                  value={searchPreview}
                  onChange={(e) => setSearchPreview(e.target.value)}
                  className="px-2 py-0.5 bg-slate-950 border border-slate-800 rounded text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                />
              )}
            </div>

            <div className="max-h-36 overflow-y-auto p-2 bg-slate-950 border border-slate-850 rounded-xl flex flex-wrap gap-1.5">
              {filteredPreviewEmails.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-900 border border-slate-800 text-slate-200 rounded-lg text-[11px] font-mono group hover:border-slate-700 transition-colors"
                >
                  <span className="select-all">{email}</span>
                  <button
                    type="button"
                    onClick={() => handleExcludeEmail(email)}
                    className="text-slate-500 hover:text-rose-400 p-0.5 rounded cursor-pointer transition-colors"
                    title="Remove from this subscription batch"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* MODAL FOOTER ACTIONS */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-800 mt-auto">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            id="confirm-bulk-subscribe-btn"
            type="button"
            onClick={handleSubscribeAll}
            disabled={isSubmitting || candidateEmails.length === 0}
            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center space-x-2 transition-all transform active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-rose-600/20"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Subscribing {candidateEmails.length} Emails...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Subscribe {candidateEmails.length} Email{candidateEmails.length === 1 ? '' : 's'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
