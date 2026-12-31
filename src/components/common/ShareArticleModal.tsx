import React, { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, Mail, Share2, Send, AlertCircle } from 'lucide-react';
import {
  ArticleShareData,
  SocialShareUrls,
  copyTextToClipboard,
  triggerNativeShare,
} from '../../lib/shareUtils';

interface ShareArticleModalProps {
  isOpen: boolean;
  onClose: () => void;
  shareData: ArticleShareData;
  shareUrls: SocialShareUrls;
  isDarkMode?: boolean;
}

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
  </svg>
);

const LinkedInIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
  </svg>
);

export const ShareArticleModal: React.FC<ShareArticleModalProps> = ({
  isOpen,
  onClose,
  shareData,
  shareUrls,
  isDarkMode = true,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyMessage, setCopyMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setCopyMessage(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setCopied(false);
    setCopyMessage(null);
  }, [shareData.url]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    const result = await copyTextToClipboard(shareData.url);
    if (result.ok) {
      setCopied(true);
      setCopyMessage({ type: 'success', text: 'Article link copied successfully!' });
      setTimeout(() => {
        setCopied(false);
      }, 3000);
      setTimeout(() => {
        setCopyMessage((prev) => (prev?.type === 'success' ? null : prev));
      }, 4500);
    } else {
      setCopied(false);
      setCopyMessage({
        type: 'error',
        text: result.error || 'Unable to copy automatically. Please copy the link below manually.',
      });
      if (urlInputRef.current) {
        urlInputRef.current.focus();
        urlInputRef.current.select();
      }
    }
  };

  const handleMoreNativeShare = async () => {
    const outcome = await triggerNativeShare(shareData);
    if (outcome === 'shared') {
      onClose();
    }
  };

  const platforms = [
    {
      key: 'facebook',
      label: 'Facebook',
      href: shareUrls.facebook,
      bg: 'bg-[#1877F2] hover:bg-[#166FE5] text-white',
      icon: <FacebookIcon className="w-5 h-5" />,
      external: true,
    },
    {
      key: 'twitter',
      label: 'X (Twitter)',
      href: shareUrls.twitter,
      bg: 'bg-slate-900 hover:bg-slate-800 dark:bg-white/15 dark:hover:bg-white/25 text-white',
      icon: <XIcon className="w-4 h-4" />,
      external: true,
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      href: shareUrls.whatsapp,
      bg: 'bg-[#16A34A] hover:bg-[#15803D] text-white',
      icon: <WhatsAppIcon className="w-5 h-5" />,
      external: true,
    },
    {
      key: 'telegram',
      label: 'Telegram',
      href: shareUrls.telegram,
      bg: 'bg-[#0284C7] hover:bg-[#0369A1] text-white',
      icon: <Send className="w-4 h-4" />,
      external: true,
    },
    {
      key: 'linkedin',
      label: 'LinkedIn',
      href: shareUrls.linkedin,
      bg: 'bg-[#0A66C2] hover:bg-[#004182] text-white',
      icon: <LinkedInIcon className="w-5 h-5" />,
      external: true,
    },
    {
      key: 'email',
      label: 'Email',
      href: shareUrls.email,
      bg: 'bg-rose-600 hover:bg-rose-700 text-white',
      icon: <Mail className="w-4 h-4" />,
      external: false,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-article-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
          isDarkMode
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center space-x-2 text-rose-500">
              <Share2 className="w-4 h-4 shrink-0" />
              <h2 id="share-article-modal-title" className="font-display font-bold text-lg leading-tight">
                Share Article
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {shareData.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Social Platform Grid */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {platforms.map((platform) => (
              <a
                key={platform.key}
                href={platform.href}
                {...(platform.external
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : {})}
                className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl text-xs font-bold transition-all shadow-sm hover:shadow active:scale-95 ${platform.bg}`}
              >
                {platform.icon}
                <span className="truncate max-w-full">{platform.label}</span>
              </a>
            ))}
          </div>

          {/* Copy Article Link Section */}
          <div className="space-y-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
            <label
              htmlFor="share-article-url-input"
              className="block text-[11px] font-mono uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400"
            >
              Article Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={urlInputRef}
                id="share-article-url-input"
                type="text"
                readOnly
                value={shareData.url}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono border bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#315BFF]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#315BFF] hover:bg-[#254EDB] text-white'
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied!' : 'Copy Article Link'}</span>
              </button>
            </div>

            {copyMessage && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-start gap-2 p-2.5 rounded-xl text-xs font-medium border ${
                  copyMessage.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                }`}
              >
                {copyMessage.type === 'success' ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{copyMessage.text}</span>
              </div>
            )}
          </div>

          {/* Optional Native Share Action inside popup when available */}
          {supportsWebShare && (
            <button
              type="button"
              onClick={handleMoreNativeShare}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>More sharing options (Device Menu)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
