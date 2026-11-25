import React, { useState, useEffect, useRef } from 'react';
import { 
  CheckCircle2, 
  AlertCircle, 
  Send, 
  Loader2, 
  ArrowLeft, 
  Star, 
  Sparkles,
  Printer,
  FileText,
  Upload,
  Calendar,
  Clock,
  Camera,
  PenTool,
  RotateCcw,
  Check
} from 'lucide-react';
import { TonygistsForm, FormQuestion } from '../../types';
import { getFormById, submitFormResponse } from '../../lib/formsDb';
import { safeFormatDateTime } from '../../lib/db';
import { PassportPhotoCapture } from './PassportPhotoCapture';
import { SignaturePad } from './SignaturePad';
import { DatePickerControl, TimePickerControl, DateTimePickerControl } from './FormPickers';

interface PublicFormViewProps {
  formId: string;
  onNavigateDashboard?: () => void;
}

export const PublicFormView: React.FC<PublicFormViewProps> = ({
  formId,
  onNavigateDashboard
}) => {
  const [form, setForm] = useState<TonygistsForm | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [submissionReceipt, setSubmissionReceipt] = useState<any | null>(null);

  // Form Field State
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [sendCopy, setSendCopy] = useState<boolean>(true);
  const [responderEmailInput, setResponderEmailInput] = useState<string>('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    loadForm();
  }, [formId]);

  const loadForm = async () => {
    setLoading(true);
    const data = await getFormById(formId);
    if (data) {
      setForm(data);
      document.title = `${data.title} - Tonygists Forms`;
    }
    setLoading(false);
  };

  const handleTextChange = (questionId: string, value: any) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }));
    if (validationErrors[questionId]) {
      setValidationErrors(prev => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
    }
  };

  const handleCheckboxChange = (questionId: string, optionLabel: string, checked: boolean) => {
    setAnswers(prev => {
      const currentList: string[] = Array.isArray(prev[questionId]) ? prev[questionId] : [];
      let updated: string[];
      if (checked) {
        updated = [...currentList, optionLabel];
      } else {
        updated = currentList.filter(item => item !== optionLabel);
      }
      return { ...prev, [questionId]: updated };
    });
  };

  const handleFileUpload = (questionId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      handleTextChange(questionId, dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const validateForm = (): boolean => {
    if (!form) return false;
    const errors: Record<string, string> = {};

    form.questions.forEach(q => {
      if (q.type === 'section' || q.type === 'page_break' || q.type === 'rich_text') return;

      const val = answers[q.id];
      if (q.required) {
        if (val === undefined || val === null || val === '') {
          errors[q.id] = 'This question requires an answer.';
        } else if (Array.isArray(val) && val.length === 0) {
          errors[q.id] = 'Please select at least one option.';
        }
      }

      if (q.type === 'email' && val && !String(val).includes('@')) {
        errors[q.id] = 'Please enter a valid email address.';
      }
    });

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    if (!validateForm()) {
      const firstErrorEl = document.querySelector('[data-has-error="true"]');
      if (firstErrorEl) {
        firstErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setSubmitting(true);
    try {
      const email = responderEmailInput || answers['email'] || answers['q2'] || '';
      const entry = await submitFormResponse(form.id, answers, email);
      setSubmissionReceipt(entry);
      setSubmitted(true);
      window.scrollTo(0, 0);
    } catch (err) {
      console.error('Submission failed:', err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Loading form...</p>
        </div>
      </div>
    );
  }

  if (!form) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-lg max-w-md text-center space-y-4 border border-slate-200">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-black text-slate-900">Form Not Found</h2>
          <p className="text-xs text-slate-500">
            This form may have been deleted, unpublished, or the address URL is invalid.
          </p>
          {onNavigateDashboard && (
            <button
              onClick={onNavigateDashboard}
              className="px-6 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs"
            >
              Return to Dashboard
            </button>
          )}
        </div>
      </div>
    );
  }

  const primaryColor = form.theme?.headerColor || '#673ab7';

  return (
    <div className="min-h-screen bg-slate-100/80 pb-20 font-sans print:bg-white print:p-0">
      
      {/* Top Banner Accent Header */}
      <div 
        className="h-3 w-full"
        style={{ backgroundColor: primaryColor }}
      />

      <main className="max-w-2xl mx-auto px-4 pt-6 print:max-w-full">
        
        {/* Navigation Bar if embedded in App */}
        {onNavigateDashboard && (
          <div className="mb-4 print:hidden">
            <button
              onClick={onNavigateDashboard}
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-600 hover:text-purple-700 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </button>
          </div>
        )}

        {/* Submitted Success Screen & Respondent Receipt */}
        {submitted ? (
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden space-y-6 p-6 sm:p-10 text-center print:shadow-none print:border-none">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900">
                Response Recorded
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {form.confirmationMessage || 'Your response has been recorded successfully.'}
              </p>
            </div>

            {/* Submission Receipt Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2 font-mono">
              <div className="flex justify-between border-b pb-2 text-slate-500">
                <span>Submission ID:</span>
                <span className="font-bold text-slate-800">{submissionReceipt?.submissionId}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Timestamp:</span>
                <span className="text-slate-800">{safeFormatDateTime(submissionReceipt?.submittedAt || Date.now())}</span>
              </div>
              {submissionReceipt?.responderEmail && (
                <div className="flex justify-between text-slate-500 pt-1">
                  <span>Copy Sent To:</span>
                  <span className="text-slate-800 font-semibold">{submissionReceipt.responderEmail}</span>
                </div>
              )}
            </div>

            {/* Print & Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 print:hidden">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 flex items-center gap-2"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
              <button
                onClick={() => {
                  setSubmitted(false);
                  setAnswers({});
                }}
                className="px-5 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Submit Another Response
              </button>
            </div>
          </div>
        ) : (
          /* Active Form Fillable View */
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Header Form Card */}
            <div 
              className="bg-white rounded-2xl shadow-md border-t-8 border-slate-200 p-6 sm:p-8 space-y-3"
              style={{ borderTopColor: primaryColor }}
            >
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {form.title}
              </h1>
              {form.description && (
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {form.description}
                </p>
              )}
              
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-rose-600 font-medium">
                <span>* Indicates required question</span>
                {form.collectEmail && (
                  <span className="text-slate-500">Email collection active</span>
                )}
              </div>
            </div>

            {/* Questions List */}
            {form.questions.map((q, idx) => {
              const hasErr = !!validationErrors[q.id];

              if (q.type === 'section') {
                return (
                  <div key={q.id} className="pt-4 pb-2 border-b-2 border-purple-200">
                    <h2 className="text-lg font-black text-purple-900">{q.title}</h2>
                    {q.description && <p className="text-xs text-slate-500">{q.description}</p>}
                  </div>
                );
              }

              return (
                <div
                  key={q.id}
                  data-has-error={hasErr}
                  className={`bg-white rounded-2xl p-6 shadow-sm border transition-all space-y-3 ${
                    hasErr ? 'border-rose-500 ring-1 ring-rose-500/30' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Question Header */}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      <span>{q.title}</span>
                      {q.required && <span className="text-rose-600 ml-1">*</span>}
                    </h3>
                    {q.description && (
                      <p className="text-xs text-slate-500 mt-1 leading-normal">
                        {q.description}
                      </p>
                    )}
                  </div>

                  {/* Input Rendering based on Question Type */}
                  <div className="pt-1">

                    {/* Short Text / Email / Phone / Number / Address / Website */}
                    {(q.type === 'short_text' || q.type === 'email' || q.type === 'phone' || q.type === 'number' || q.type === 'address' || q.type === 'website') && (
                      <input
                        type={q.type === 'email' ? 'email' : q.type === 'number' ? 'number' : q.type === 'phone' ? 'tel' : 'text'}
                        placeholder={q.placeholder || 'Your answer'}
                        value={answers[q.id] || ''}
                        onChange={(e) => handleTextChange(q.id, e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-500/20 text-slate-800 text-sm"
                      />
                    )}

                    {/* Paragraph */}
                    {q.type === 'paragraph' && (
                      <textarea
                        rows={4}
                        placeholder={q.placeholder || 'Your detailed answer'}
                        value={answers[q.id] || ''}
                        onChange={(e) => handleTextChange(q.id, e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-500/20 text-slate-800 text-sm resize-y"
                      />
                    )}

                    {/* Multiple Choice (Radio) */}
                    {q.type === 'multiple_choice' && (
                      <div className="space-y-2.5">
                        {q.options?.map(opt => (
                          <label
                            key={opt.id}
                            className={`flex items-center space-x-3 p-3 rounded-xl border transition-all cursor-pointer ${
                              answers[q.id] === opt.label
                                ? 'bg-purple-50/80 border-purple-400 text-purple-950 font-semibold'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q_radio_${q.id}`}
                              checked={answers[q.id] === opt.label}
                              onChange={() => handleTextChange(q.id, opt.label)}
                              className="w-4 h-4 text-purple-600 focus:ring-purple-500"
                            />
                            <span className="text-sm">{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {/* Checkboxes */}
                    {q.type === 'checkboxes' && (
                      <div className="space-y-2.5">
                        {q.options?.map(opt => {
                          const currentArr: string[] = Array.isArray(answers[q.id]) ? answers[q.id] : [];
                          const isChecked = currentArr.includes(opt.label);

                          return (
                            <label
                              key={opt.id}
                              className={`flex items-center space-x-3 p-3 rounded-xl border transition-all cursor-pointer ${
                                isChecked
                                  ? 'bg-purple-50/80 border-purple-400 text-purple-950 font-semibold'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => handleCheckboxChange(q.id, opt.label, e.target.checked)}
                                className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                              />
                              <span className="text-sm">{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Dropdown */}
                    {q.type === 'dropdown' && (
                      <select
                        value={answers[q.id] || ''}
                        onChange={(e) => handleTextChange(q.id, e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-500/20 text-slate-800 text-sm bg-white cursor-pointer"
                      >
                        <option value="">-- Select an option --</option>
                        {q.options?.map(opt => (
                          <option key={opt.id} value={opt.label}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Linear Scale */}
                    {q.type === 'linear_scale' && (
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 px-1">
                          <span>{q.scaleMinLabel || 'Min'}</span>
                          <span>{q.scaleMaxLabel || 'Max'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-1 sm:gap-2">
                          {Array.from({ length: (q.scaleMax || 5) - (q.scaleMin || 1) + 1 }).map((_, i) => {
                            const val = (q.scaleMin || 1) + i;
                            const isSelected = answers[q.id] === val.toString();

                            return (
                              <button
                                key={val}
                                type="button"
                                onClick={() => handleTextChange(q.id, val.toString())}
                                className={`flex-1 py-3 rounded-xl font-bold text-sm border transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-purple-700 text-white border-purple-700 shadow-md shadow-purple-200 scale-105'
                                    : 'bg-slate-50 hover:bg-purple-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Rating (Stars) */}
                    {q.type === 'rating' && (
                      <div className="flex items-center space-x-2 pt-2">
                        {[1, 2, 3, 4, 5].map(starVal => {
                          const currentVal = parseInt(answers[q.id] || '0', 10);
                          const isFilled = starVal <= currentVal;

                          return (
                            <button
                              key={starVal}
                              type="button"
                              onClick={() => handleTextChange(q.id, starVal.toString())}
                              className="p-1.5 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                            >
                              <Star className={`w-8 h-8 ${
                                isFilled ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                              }`} />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Date (Immediate Native Calendar Picker) */}
                    {q.type === 'date' && (
                      <DatePickerControl
                        value={answers[q.id]}
                        required={q.required}
                        onChange={(val) => handleTextChange(q.id, val)}
                      />
                    )}

                    {/* Time (Immediate Native Time Picker) */}
                    {q.type === 'time' && (
                      <TimePickerControl
                        value={answers[q.id]}
                        required={q.required}
                        onChange={(val) => handleTextChange(q.id, val)}
                      />
                    )}

                    {/* Date & Time Combined Picker */}
                    {q.type === 'datetime' && (
                      <DateTimePickerControl
                        value={answers[q.id]}
                        required={q.required}
                        onChange={(val) => handleTextChange(q.id, val)}
                      />
                    )}

                    {/* Passport Photo Capture */}
                    {q.type === 'passport_photo' && (
                      <PassportPhotoCapture
                        value={answers[q.id]}
                        onChange={(dataUrl) => handleTextChange(q.id, dataUrl)}
                      />
                    )}

                    {/* Digital Signature Pad */}
                    {q.type === 'signature' && (
                      <SignaturePad
                        value={answers[q.id]}
                        onChange={(dataUrl) => handleTextChange(q.id, dataUrl)}
                      />
                    )}

                    {/* Generic File / Gallery / Document Upload */}
                    {(q.type === 'file_upload' || q.type === 'camera_capture' || q.type === 'gallery_upload' || q.type === 'image_upload' || q.type === 'video_upload' || q.type === 'audio_upload' || q.type === 'pdf_upload') && (
                      <div>
                        {answers[q.id] ? (
                          <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs flex items-center justify-between">
                            <span className="font-semibold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> File attached successfully
                            </span>
                            <button
                              type="button"
                              onClick={() => handleTextChange(q.id, '')}
                              className="text-red-600 font-bold hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <label className="border-2 border-dashed border-slate-300 hover:border-purple-400 rounded-2xl p-4 text-center block cursor-pointer bg-slate-50 transition-colors">
                            <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                            <span className="text-xs font-bold text-slate-700 block">Click to upload file</span>
                            <span className="text-[10px] text-slate-400">Max size: {q.maxFileSizeMb || 5}MB</span>
                            <input
                              type="file"
                              onChange={(e) => e.target.files?.[0] && handleFileUpload(q.id, e.target.files[0])}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {/* Terms & Conditions Checkbox */}
                    {q.type === 'terms_checkbox' && (
                      <label className="flex items-start space-x-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!answers[q.id]}
                          onChange={(e) => handleTextChange(q.id, e.target.checked)}
                          className="w-4 h-4 text-purple-600 rounded mt-0.5"
                        />
                        <span className="text-xs text-slate-700 leading-relaxed">
                          {q.termsText || 'I agree to the terms and conditions and certify that the information provided is accurate.'}
                        </span>
                      </label>
                    )}

                  </div>

                  {/* Validation Error Text */}
                  {hasErr && (
                    <p className="text-xs font-bold text-rose-600 flex items-center space-x-1 pt-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{validationErrors[q.id]}</span>
                    </p>
                  )}

                </div>
              );
            })}

            {/* Respondent Email Copy Box */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3">
              <label className="flex items-center space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendCopy}
                  onChange={(e) => setSendCopy(e.target.checked)}
                  className="w-4 h-4 text-purple-600 rounded"
                />
                <span className="text-xs font-bold text-slate-800">
                  Send me a copy of my responses
                </span>
              </label>

              {sendCopy && (
                <div>
                  <input
                    type="email"
                    value={responderEmailInput}
                    onChange={(e) => setResponderEmailInput(e.target.value)}
                    placeholder="Enter your email to receive a copy"
                    className="w-full px-4 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              )}
            </div>

            {/* Bottom Actions Bar */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="submit"
                disabled={submitting || !form.isAcceptingResponses}
                className="px-8 py-3 bg-purple-700 hover:bg-purple-800 disabled:bg-slate-400 text-white font-bold text-sm rounded-xl shadow-lg shadow-purple-200 flex items-center space-x-2 transition-all cursor-pointer transform active:scale-95"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit Response</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAnswers({})}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
              >
                Clear form
              </button>
            </div>

          </form>
        )}

      </main>

      {/* Footer Branding */}
      <footer className="mt-12 text-center text-xs text-slate-500 space-y-1 print:hidden">
        <p className="flex items-center justify-center space-x-1 font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-purple-600" />
          <span>Powered by Tonygists Forms</span>
        </p>
        <p className="text-[11px] text-slate-400">Never submit passwords through Tonygists Forms.</p>
      </footer>

    </div>
  );
};
