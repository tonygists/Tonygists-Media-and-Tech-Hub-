import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink, Code, Share2, Globe, Sparkles } from 'lucide-react';
import { TonygistsForm } from '../../types';

interface FormShareModalProps {
  form: TonygistsForm;
  onClose: () => void;
}

export const FormShareModal: React.FC<FormShareModalProps> = ({ form, onClose }) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedEmbed, setCopiedEmbed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'link' | 'embed'>('link');

  const shareUrl = `${window.location.origin}/forms/form/${form.id}`;
  const embedCode = `<iframe src="${shareUrl}" width="100%" height="800px" frameborder="0" marginheight="0" marginwidth="0">Loading form...</iframe>`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyEmbed = () => {
    navigator.clipboard.writeText(embedCode);
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 2500);
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(`Fill out "${form.title}" on Tonygists Forms:\n${shareUrl}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const shareFacebook = () => {
    const url = encodeURIComponent(shareUrl);
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, '_blank');
  };

  const shareTwitter = () => {
    const text = encodeURIComponent(`Fill out this form: ${form.title}`);
    const url = encodeURIComponent(shareUrl);
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 transition-all">
        
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white">
          <div className="flex items-center space-x-2">
            <Share2 className="w-5 h-5 text-purple-200" />
            <h3 className="font-bold text-lg tracking-wide">Share Form</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-full text-purple-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          
          {/* Form Title Preview */}
          <div className="p-3.5 bg-purple-50/80 rounded-xl border border-purple-100 flex items-center justify-between">
            <div className="truncate pr-3">
              <span className="text-xs font-semibold text-purple-700 uppercase tracking-wider block">Form Title</span>
              <h4 className="font-bold text-slate-800 text-sm truncate">{form.title}</h4>
            </div>
            <a 
              href={shareUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-white text-purple-700 hover:bg-purple-100 text-xs font-bold rounded-lg border border-purple-200 flex items-center space-x-1 transition-all shrink-0"
            >
              <span>Test Link</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Share Format Tabs */}
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setActiveTab('link')}
              className={`pb-2 px-4 font-semibold text-sm border-b-2 transition-all flex items-center space-x-1.5 ${
                activeTab === 'link'
                  ? 'border-purple-600 text-purple-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>Direct Link</span>
            </button>
            <button
              onClick={() => setActiveTab('embed')}
              className={`pb-2 px-4 font-semibold text-sm border-b-2 transition-all flex items-center space-x-1.5 ${
                activeTab === 'embed'
                  ? 'border-purple-600 text-purple-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Code className="w-4 h-4" />
              <span>Embed HTML</span>
            </button>
          </div>

          {/* Direct Link Tab */}
          {activeTab === 'link' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Public Shareable URL
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                  <button
                    onClick={handleCopyLink}
                    className={`px-4 py-2.5 rounded-xl font-bold text-sm text-white flex items-center space-x-1.5 transition-all shrink-0 shadow-md ${
                      copied 
                        ? 'bg-emerald-600 shadow-emerald-200' 
                        : 'bg-purple-600 hover:bg-purple-700 shadow-purple-200'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Social Media One-Click Sharing */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Share Directly
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    onClick={shareWhatsApp}
                    className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl font-bold text-xs text-emerald-800 flex items-center justify-center space-x-1.5 transition-all"
                  >
                    <span>WhatsApp</span>
                  </button>
                  <button
                    onClick={shareFacebook}
                    className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl font-bold text-xs text-blue-800 flex items-center justify-center space-x-1.5 transition-all"
                  >
                    <span>Facebook</span>
                  </button>
                  <button
                    onClick={shareTwitter}
                    className="py-2.5 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl font-bold text-xs text-sky-800 flex items-center justify-center space-x-1.5 transition-all"
                  >
                    <span>X / Twitter</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Embed Tab */}
          {activeTab === 'embed' && (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Embed Code for Website or School Portal
              </label>
              <textarea
                readOnly
                rows={4}
                value={embedCode}
                className="w-full p-3 bg-slate-900 text-purple-300 font-mono text-xs rounded-xl border border-slate-800 focus:outline-none"
              />
              <button
                onClick={handleCopyEmbed}
                className={`w-full py-2.5 rounded-xl font-bold text-sm text-white flex items-center justify-center space-x-1.5 transition-all ${
                  copiedEmbed ? 'bg-emerald-600' : 'bg-purple-600 hover:bg-purple-700'
                }`}
              >
                {copiedEmbed ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedEmbed ? 'Embed Code Copied!' : 'Copy HTML Embed Code'}</span>
              </button>
            </div>
          )}

        </div>

        {/* Footer Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center space-x-1">
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            <span>Tonygists Forms - Standalone Engine</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition-colors"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
