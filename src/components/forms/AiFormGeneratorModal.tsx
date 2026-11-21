import React, { useState } from 'react';
import { X, Sparkles, Loader2, RefreshCw, Wand2, Check } from 'lucide-react';
import { TonygistsForm, FormCategory } from '../../types';
import { FORM_CATEGORIES } from '../../lib/templatesDb';
import { fetchAiWithRateLimitProtection } from '../../lib/aiClient';

interface AiFormGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFormGenerated: (form: TonygistsForm) => void;
}

const PRESET_PROMPTS = [
  'Create a comprehensive school admission form with parent contact, previous grade, and passport upload.',
  'Create a hospital patient registration form with medical history, insurance details, and emergency contact.',
  'Create a church membership form with baptism details, volunteer ministry selection, and prayer request.',
  'Create an employee job application form with resume attachment, work experience, and salary expectation.',
  'Create a customer satisfaction survey for a restaurant with rating scale, food quality, and feedback comments.'
];

export const AiFormGeneratorModal: React.FC<AiFormGeneratorModalProps> = ({
  isOpen,
  onClose,
  onFormGenerated
}) => {
  const [prompt, setPrompt] = useState<string>('');
  const [category, setCategory] = useState<FormCategory>('Education');
  const [loading, setLoading] = useState<boolean>(false);
  const [generatedPreview, setGeneratedPreview] = useState<TonygistsForm | null>(null);
  const [error, setError] = useState<string>('');

  if (!isOpen) return null;

  const handleGenerate = async (selectedPrompt?: string) => {
    if (loading) return; // Prevent duplicate rapid clicks while request is in progress
    const finalPrompt = selectedPrompt || prompt;
    if (!finalPrompt.trim()) {
      setError('Please enter a description for your form.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await fetchAiWithRateLimitProtection({
        endpoint: '/api/forms/ai-generate',
        payload: { prompt: finalPrompt, category }
      });

      const formId = 'form_tonygists_' + Date.now();

      const createdForm: TonygistsForm = {
        id: formId,
        title: data.title || 'Tonygists AI Generated Form',
        description: data.description || 'Generated form based on natural language request using Tonygists AI.',
        category: data.category || category,
        isAcceptingResponses: true,
        collectEmail: true,
        confirmationMessage: 'Your response has been recorded.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        responseCount: 0,
        isPublished: true,
        theme: data.theme || {
          headerColor: '#673ab7',
          backgroundColor: '#f8fafc'
        },
        questions: (data.questions || []).map((q: any, i: number) => ({
          ...q,
          id: q.id || `q_${i}_${Math.random().toString(36).substring(2, 5)}`
        }))
      };

      setGeneratedPreview(createdForm);
    } catch (err: any) {
      console.error('Tonygists AI Generation failed:', err);
      const msg = err?.message || 'The service is temporarily busy. Please wait a few moments and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmUseForm = () => {
    if (generatedPreview) {
      onFormGenerated(generatedPreview);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transform transition-all my-8">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-slate-900 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-xl bg-purple-500/30 text-purple-200 border border-purple-400/30">
              <Sparkles className="w-5 h-5 text-purple-300" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
              Tonygists AI Form Architect
            </span>
          </div>

          <h2 className="text-2xl font-black tracking-tight">
            Generate Form with Tonygists AI
          </h2>
          <p className="text-purple-100 text-xs mt-1">
            Describe what you need in natural English, and Tonygists AI will construct questions, validation rules, choices, and color themes.
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 text-red-700 text-xs font-medium border border-red-200">
              {error}
            </div>
          )}

          {!generatedPreview ? (
            <div className="space-y-5">
              
              {/* Category selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Target Domain / Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {FORM_CATEGORIES.slice(0, 8).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      disabled={loading}
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        category === cat
                          ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-300'
                      } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prompt Textarea */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Describe your form in detail
                </label>
                <textarea
                  rows={4}
                  value={prompt}
                  disabled={loading}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Create an annual employee feedback questionnaire with satisfaction rating, department dropdown, anonymous toggle, and recommendations..."
                  className={`w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 ${
                    loading ? 'opacity-60 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              {/* Sample Preset Prompts */}
              <div>
                <span className="block text-xs font-bold text-slate-500 uppercase mb-2">
                  Or pick a ready template prompt:
                </span>
                <div className="space-y-2">
                  {PRESET_PROMPTS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setPrompt(preset);
                        handleGenerate(preset);
                      }}
                      className={`w-full text-left p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/60 hover:bg-purple-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs transition-all border border-slate-200 dark:border-slate-700 flex items-center justify-between group ${
                        loading ? 'opacity-50 cursor-not-allowed' : ''
                      }`}
                    >
                      <span className="line-clamp-1">{preset}</span>
                      <Wand2 className="w-3.5 h-3.5 text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Action button */}
              <button
                onClick={() => handleGenerate()}
                disabled={loading || !prompt.trim()}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 text-white font-bold text-sm shadow-lg shadow-purple-900/30 hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Tonygists AI is constructing your form...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 text-yellow-300" />
                    Generate Form with Tonygists AI
                  </>
                )}
              </button>

            </div>
          ) : (
            /* Generated Preview Step */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-purple-900 dark:text-purple-200 text-base">
                    {generatedPreview.title}
                  </h3>
                  <p className="text-xs text-purple-700 dark:text-purple-300 mt-0.5">
                    {generatedPreview.questions.length} questions generated
                  </p>
                </div>
                <button
                  onClick={() => setGeneratedPreview(null)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 text-xs font-semibold border border-purple-200 hover:bg-purple-100 transition-colors flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                </button>
              </div>

              {/* Questions preview list */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-500 uppercase">
                  Generated Questions Preview:
                </span>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {generatedPreview.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {q.title}
                        </span>
                        {q.required && (
                          <span className="text-red-500 ml-1 font-bold">*</span>
                        )}
                        <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                          Type: <span className="font-semibold capitalize">{q.type.replace('_', ' ')}</span>
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                        AI Ready
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Confirmation CTA */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
                <button
                  onClick={() => setGeneratedPreview(null)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Back to Prompt
                </button>
                <button
                  onClick={handleConfirmUseForm}
                  className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-900/20 transition-all flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" /> Open in Builder
                </button>
              </div>

            </div>
          )}

        </div>
      </div>
    </div>
  );
};
