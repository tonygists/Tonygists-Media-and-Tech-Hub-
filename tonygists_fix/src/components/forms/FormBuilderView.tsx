import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Copy, 
  Eye, 
  Share2, 
  ArrowLeft, 
  Check, 
  Loader2, 
  Sparkles, 
  Palette, 
  BarChart3, 
  Settings, 
  FileText, 
  MoveUp, 
  MoveDown,
  Download,
  ToggleLeft,
  ToggleRight,
  AlertCircle,
  Clock,
  User,
  Star,
  CheckCircle2
} from 'lucide-react';
import { TonygistsForm, FormQuestion, FormQuestionType, FormResponseEntry } from '../../types';
import { getFormById, saveForm, getFormResponses, deleteFormResponses, deleteForm } from '../../lib/formsDb';
import { safeFormatDateTime } from '../../lib/db';
import { FormShareModal } from './FormShareModal';
import { SignaturePad } from './SignaturePad';
import { PassportPhotoCapture } from './PassportPhotoCapture';
import { DatePickerControl, TimePickerControl, DateTimePickerControl } from './FormPickers';

interface FormBuilderViewProps {
  formId: string;
  initialTab?: 'questions' | 'responses' | 'settings';
  onNavigateDashboard: () => void;
  onNavigatePreview: (formId: string) => void;
}

const THEME_COLORS = [
  { name: 'Purple', hex: '#673ab7' },
  { name: 'Navy Blue', hex: '#1e3a8a' },
  { name: 'Teal Green', hex: '#00897b' },
  { name: 'Crimson Red', hex: '#be123c' },
  { name: 'Amber Gold', hex: '#d97706' },
  { name: 'Slate Black', hex: '#0f172a' }
];

export const FormBuilderView: React.FC<FormBuilderViewProps> = ({ 
  formId, 
  initialTab = 'questions',
  onNavigateDashboard,
  onNavigatePreview
}) => {
  const [form, setForm] = useState<TonygistsForm | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<string>('Saved');

  // Active builder tab: 'questions' | 'responses' | 'settings'
  const [activeTab, setActiveTab] = useState<'questions' | 'responses' | 'settings'>(initialTab);
  
  // Selected Question Card index
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number>(0);
  
  // Modals & Panels
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isThemePickerOpen, setIsThemePickerOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Responses State
  const [responses, setResponses] = useState<FormResponseEntry[]>([]);
  const [loadingResponses, setLoadingResponses] = useState<boolean>(false);
  const [selectedResponseIndex, setSelectedResponseIndex] = useState<number>(0);
  const [responseSubTab, setResponseSubTab] = useState<'summary' | 'individual'>('summary');

  // Load Form and Responses on Mount
  useEffect(() => {
    async function init() {
      setLoading(true);
      const fetched = await getFormById(formId);
      if (fetched) {
        setForm(fetched);
        document.title = `Editing: ${fetched.title} - Tonygists Forms`;
      }
      setLoading(false);
    }
    init();
  }, [formId]);

  // Load responses whenever switching to Responses tab
  useEffect(() => {
    if (activeTab === 'responses' && form) {
      loadResponses();
    }
  }, [activeTab, form?.id]);

  const loadResponses = async () => {
    if (!form) return;
    setLoadingResponses(true);
    const list = await getFormResponses(form.id);
    setResponses(list);
    setLoadingResponses(false);
  };

  // Auto-Save Form Handler
  const triggerAutoSave = async (updatedForm: TonygistsForm) => {
    setForm(updatedForm);
    setSaving(true);
    setSaveStatus('Saving...');
    try {
      await saveForm(updatedForm);
      setSaveStatus('All changes saved');
    } catch (err) {
      console.warn("Auto save failed:", err);
      setSaveStatus('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  // Field Updates
  const handleTitleChange = (newTitle: string) => {
    if (!form) return;
    triggerAutoSave({ ...form, title: newTitle });
  };

  const handleDescriptionChange = (newDesc: string) => {
    if (!form) return;
    triggerAutoSave({ ...form, description: newDesc });
  };

  const handleHeaderColorChange = (hex: string) => {
    if (!form) return;
    triggerAutoSave({
      ...form,
      theme: { ...(form.theme || { backgroundColor: '#f8fafc' }), headerColor: hex }
    });
  };

  const handleBannerUrlChange = (url: string) => {
    if (!form) return;
    triggerAutoSave({
      ...form,
      theme: { ...(form.theme || { headerColor: '#673ab7', backgroundColor: '#f8fafc' }), headerBannerUrl: url }
    });
  };

  // Question Manipulations
  const handleAddQuestion = () => {
    if (!form) return;
    const newQ: FormQuestion = {
      id: 'q_' + Date.now(),
      type: 'multiple_choice',
      title: 'Untitled Question',
      required: false,
      options: [
        { id: 'opt1', label: 'Option 1' },
        { id: 'opt2', label: 'Option 2' }
      ]
    };
    const updatedQs = [...form.questions, newQ];
    triggerAutoSave({ ...form, questions: updatedQs });
    setActiveQuestionIndex(updatedQs.length - 1);
  };

  const handleUpdateQuestion = (index: number, fields: Partial<FormQuestion>) => {
    if (!form) return;
    const updatedQs = [...form.questions];
    updatedQs[index] = { ...updatedQs[index], ...fields };
    triggerAutoSave({ ...form, questions: updatedQs });
  };

  const handleDeleteQuestion = (index: number) => {
    if (!form || form.questions.length <= 1) {
      alert("Form must contain at least one question.");
      return;
    }
    const updatedQs = form.questions.filter((_, i) => i !== index);
    triggerAutoSave({ ...form, questions: updatedQs });
    setActiveQuestionIndex(Math.max(0, index - 1));
  };

  const handleDuplicateQuestion = (index: number) => {
    if (!form) return;
    const original = form.questions[index];
    const copy: FormQuestion = {
      ...original,
      id: 'q_' + Date.now(),
      title: `${original.title} (Copy)`,
      options: original.options?.map(o => ({ ...o, id: 'opt_' + Math.random().toString(36).substring(2, 6) }))
    };
    const updatedQs = [...form.questions];
    updatedQs.splice(index + 1, 0, copy);
    triggerAutoSave({ ...form, questions: updatedQs });
    setActiveQuestionIndex(index + 1);
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    if (!form) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= form.questions.length) return;

    const updatedQs = [...form.questions];
    const temp = updatedQs[index];
    updatedQs[index] = updatedQs[targetIdx];
    updatedQs[targetIdx] = temp;

    triggerAutoSave({ ...form, questions: updatedQs });
    setActiveQuestionIndex(targetIdx);
  };

  // Option Editors
  const handleAddOption = (qIndex: number) => {
    if (!form) return;
    const q = form.questions[qIndex];
    const currentOpts = q.options || [];
    const newOpt = { id: 'opt_' + Date.now(), label: `Option ${currentOpts.length + 1}` };
    handleUpdateQuestion(qIndex, { options: [...currentOpts, newOpt] });
  };

  const handleUpdateOption = (qIndex: number, optIndex: number, label: string) => {
    if (!form) return;
    const q = form.questions[qIndex];
    const updatedOpts = [...(q.options || [])];
    updatedOpts[optIndex] = { ...updatedOpts[optIndex], label };
    handleUpdateQuestion(qIndex, { options: updatedOpts });
  };

  const handleDeleteOption = (qIndex: number, optIndex: number) => {
    if (!form) return;
    const q = form.questions[qIndex];
    if ((q.options || []).length <= 1) return;
    const updatedOpts = (q.options || []).filter((_, i) => i !== optIndex);
    handleUpdateQuestion(qIndex, { options: updatedOpts });
  };

  // Export CSV
  const handleExportCSV = () => {
    if (!form || responses.length === 0) return;
    const headers = ['Response ID', 'Submitted At', 'Responder Email', ...form.questions.map(q => `"${q.title.replace(/"/g, '""')}"`)];
    
    const rows = responses.map(r => {
      const qAnswers = form.questions.map(q => {
        const val = r.answers[q.id];
        if (Array.isArray(val)) return `"${val.join(', ').replace(/"/g, '""')}"`;
        return `"${(val || '').toString().replace(/"/g, '""')}"`;
      });
      return [r.id, r.submittedAt, r.responderEmail || 'Anonymous', ...qAnswers].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${form.title.replace(/[^a-zA-Z0-9]/g, '_')}_responses.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearAllResponses = async () => {
    if (!form) return;
    if (confirm("Are you sure you want to clear ALL response data for this form? This action cannot be undone.")) {
      await deleteFormResponses(form.id);
      setResponses([]);
      triggerAutoSave({ ...form, responseCount: 0 });
    }
  };

  if (loading || !form) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl flex flex-col items-center space-y-4 text-center max-w-sm w-full border border-slate-200">
          <Loader2 className="w-8 h-8 text-purple-600 animate-spin" />
          <p className="font-bold text-slate-800 text-sm">Opening Form Builder...</p>
        </div>
      </div>
    );
  }

  const themeColor = form.theme?.headerColor || '#673ab7';

  return (
    <div className="min-h-screen bg-slate-100/90 pb-20 font-sans">
      
      {/* Top Header Toolbar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          
          {/* Left Brand & Title */}
          <div className="flex items-center space-x-3 truncate">
            <button
              onClick={onNavigateDashboard}
              className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
              title="Return to Forms Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="truncate">
              <input
                type="text"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="font-bold text-slate-900 text-base sm:text-lg bg-transparent border-b border-transparent hover:border-slate-300 focus:border-purple-600 focus:outline-none px-1 py-0.5 w-full truncate"
              />
              <span className="text-[11px] font-medium text-slate-500 block px-1">
                {saving ? (
                  <span className="text-amber-600 flex items-center space-x-1">
                    <Loader2 className="w-3 h-3 animate-spin inline" />
                    <span>Saving changes...</span>
                  </span>
                ) : (
                  <span className="text-emerald-600 flex items-center space-x-1">
                    <Check className="w-3 h-3 inline" />
                    <span>{saveStatus}</span>
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Center Tabs */}
          <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setActiveTab('questions')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'questions'
                  ? 'bg-white text-purple-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Questions
            </button>
            <button
              onClick={() => setActiveTab('responses')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                activeTab === 'responses'
                  ? 'bg-white text-purple-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Responses</span>
              <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px]">
                {form.responseCount || responses.length || 0}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'settings'
                  ? 'bg-white text-purple-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Settings
            </button>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={() => setIsThemePickerOpen(!isThemePickerOpen)}
              className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
              title="Customize Theme"
            >
              <Palette className="w-5 h-5 text-purple-600" />
            </button>

            <button
              onClick={() => onNavigatePreview(form.id)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs flex items-center space-x-1.5 transition-all"
              title="Preview Published Form"
            >
              <Eye className="w-4 h-4 text-purple-600" />
              <span className="hidden md:inline">Preview</span>
            </button>

            <button
              onClick={() => setIsShareModalOpen(true)}
              className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold text-xs shadow-md shadow-purple-200 flex items-center space-x-1.5 transition-all"
            >
              <Share2 className="w-4 h-4" />
              <span>Send / Share</span>
            </button>
          </div>

        </div>

        {/* Mobile Navigation Tabs */}
        <div className="flex sm:hidden border-t border-slate-200 bg-white">
          <button
            onClick={() => setActiveTab('questions')}
            className={`flex-1 py-2.5 text-center font-bold text-xs border-b-2 ${
              activeTab === 'questions' ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500'
            }`}
          >
            Questions
          </button>
          <button
            onClick={() => setActiveTab('responses')}
            className={`flex-1 py-2.5 text-center font-bold text-xs border-b-2 ${
              activeTab === 'responses' ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500'
            }`}
          >
            Responses ({form.responseCount || responses.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex-1 py-2.5 text-center font-bold text-xs border-b-2 ${
              activeTab === 'settings' ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500'
            }`}
          >
            Settings
          </button>
        </div>
      </header>

      {/* Theme Picker Drawer / Panel */}
      {isThemePickerOpen && (
        <div className="bg-white border-b border-slate-200 shadow-inner py-4 px-6 animate-fade-in">
          <div className="max-w-2xl mx-auto space-y-4">
            <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
              Customize Header Theme & Color
            </h4>

            <div className="space-y-2">
              <label className="block text-xs text-slate-600 font-semibold">Header Accent Color</label>
              <div className="flex items-center space-x-3">
                {THEME_COLORS.map(tc => (
                  <button
                    key={tc.hex}
                    onClick={() => handleHeaderColorChange(tc.hex)}
                    className={`w-8 h-8 rounded-full border-2 transition-transform transform hover:scale-110 ${
                      themeColor === tc.hex ? 'border-slate-900 ring-2 ring-purple-400 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: tc.hex }}
                    title={tc.name}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-slate-600 font-semibold">
                Header Banner Image URL (Optional)
              </label>
              <input
                type="text"
                placeholder="https://images.unsplash.com/photo-..."
                value={form.theme?.headerBannerUrl || ''}
                onChange={(e) => handleBannerUrlChange(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Container */}
      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-5">

        {/* QUESTIONS TAB */}
        {activeTab === 'questions' && (
          <div className="space-y-5">

            {/* Form Title & Description Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden relative">
              <div 
                className="h-3.5 w-full"
                style={{ backgroundColor: themeColor }}
              />

              {form.theme?.headerBannerUrl && (
                <div className="h-36 w-full overflow-hidden bg-slate-900">
                  <img 
                    src={form.theme.headerBannerUrl} 
                    alt="Header Banner" 
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-6 space-y-4">
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Form Title"
                  className="w-full text-2xl font-black text-slate-900 border-b-2 border-slate-200 hover:border-slate-400 focus:border-purple-600 focus:outline-none pb-1"
                />

                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => handleDescriptionChange(e.target.value)}
                  placeholder="Form Description (Optional instructions for respondents)"
                  className="w-full text-sm text-slate-600 border-b border-slate-200 hover:border-slate-300 focus:border-purple-600 focus:outline-none resize-y py-1"
                />
              </div>
            </div>

            {/* Question Cards List */}
            {form.questions.map((q, idx) => {
              const isActive = activeQuestionIndex === idx;

              return (
                <div
                  key={q.id}
                  onClick={() => setActiveQuestionIndex(idx)}
                  className={`bg-white rounded-2xl shadow-sm p-6 border transition-all relative space-y-4 ${
                    isActive ? 'border-purple-500 ring-2 ring-purple-100' : 'border-slate-200 hover:border-slate-300'
                  }`}
                  style={isActive ? { borderLeftWidth: '6px', borderLeftColor: themeColor } : {}}
                >

                  {/* Question Header Row: Title & Type Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={q.title}
                        onChange={(e) => handleUpdateQuestion(idx, { title: e.target.value })}
                        placeholder="Question Title"
                        className="w-full font-bold text-slate-800 text-base bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <select
                        value={q.type}
                        onChange={(e) => handleUpdateQuestion(idx, { type: e.target.value as FormQuestionType })}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500/20 cursor-pointer"
                      >
                        <optgroup label="Standard Inputs">
                          <option value="short_text">Short Answer</option>
                          <option value="paragraph">Paragraph Text</option>
                          <option value="multiple_choice">Multiple Choice</option>
                          <option value="checkboxes">Checkboxes</option>
                          <option value="dropdown">Dropdown</option>
                        </optgroup>
                        <optgroup label="Enterprise Media & Signatures">
                          <option value="passport_photo">📷 Passport Photo Capture</option>
                          <option value="signature">✍️ Digital Signature Pad</option>
                          <option value="file_upload">📎 Document / File Upload</option>
                          <option value="image_upload">🖼️ Image Upload</option>
                        </optgroup>
                        <optgroup label="Date & Time Controls">
                          <option value="date">📅 Date (Native Picker)</option>
                          <option value="time">⏰ Time (Native Picker)</option>
                          <option value="datetime">📅 Date & Time Combined</option>
                        </optgroup>
                        <optgroup label="Contact & Numbers">
                          <option value="email">✉️ Email Address</option>
                          <option value="phone">📞 Phone Number</option>
                          <option value="number">🔢 Numeric Field</option>
                          <option value="address">📍 Street Address</option>
                          <option value="website">🌐 Website URL</option>
                        </optgroup>
                        <optgroup label="Ratings & Rules">
                          <option value="linear_scale">Linear Scale (1-5)</option>
                          <option value="rating">Star Rating (1-5)</option>
                          <option value="terms_checkbox">Terms & Conditions Checkbox</option>
                          <option value="section">Section Divider Header</option>
                        </optgroup>
                      </select>
                    </div>
                  </div>

                  {/* Optional Description Input */}
                  <input
                    type="text"
                    value={q.description || ''}
                    onChange={(e) => handleUpdateQuestion(idx, { description: e.target.value })}
                    placeholder="Help description for respondent (optional)"
                    className="w-full text-xs text-slate-500 bg-transparent border-b border-slate-200 focus:border-purple-600 focus:outline-none py-1"
                  />

                  {/* Options Manager for choice types */}
                  {['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type) && (
                    <div className="space-y-2.5 pt-2">
                      {q.options?.map((opt, optIdx) => (
                        <div key={opt.id} className="flex items-center space-x-2">
                          <span className="w-4 h-4 rounded-full border border-slate-400 flex items-center justify-center shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          </span>

                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) => handleUpdateOption(idx, optIdx, e.target.value)}
                            className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                          />

                          {(q.options?.length || 0) > 1 && (
                            <button
                              onClick={() => handleDeleteOption(idx, optIdx)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 transition-colors"
                              title="Remove option"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        onClick={() => handleAddOption(idx)}
                        className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center space-x-1 pt-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Option</span>
                      </button>
                    </div>
                  )}

                  {/* Scale Labels for Linear Scale */}
                  {q.type === 'linear_scale' && (
                    <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 font-semibold mb-1">Scale Min Label (1)</label>
                        <input
                          type="text"
                          value={q.scaleMinLabel || ''}
                          onChange={(e) => handleUpdateQuestion(idx, { scaleMinLabel: e.target.value })}
                          placeholder="e.g. Very Poor"
                          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 font-semibold mb-1">Scale Max Label (5)</label>
                        <input
                          type="text"
                          value={q.scaleMaxLabel || ''}
                          onChange={(e) => handleUpdateQuestion(idx, { scaleMaxLabel: e.target.value })}
                          placeholder="e.g. Outstanding"
                          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Live Control Preview Box */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 mt-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>Live Control Preview</span>
                      <span className="text-purple-600 font-semibold">{q.type.replace('_', ' ')}</span>
                    </div>

                    {q.type === 'short_text' && (
                      <input type="text" placeholder="Respondent short answer..." disabled className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-400" />
                    )}
                    {q.type === 'paragraph' && (
                      <textarea placeholder="Respondent long paragraph text..." rows={2} disabled className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-400" />
                    )}
                    {q.type === 'multiple_choice' && (
                      <div className="space-y-1.5 pt-1">
                        {q.options?.map((opt) => (
                          <label key={opt.id} className="flex items-center space-x-2 text-xs text-slate-700">
                            <input type="radio" disabled name={`preview_${q.id}`} className="text-purple-600" />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === 'checkboxes' && (
                      <div className="space-y-1.5 pt-1">
                        {q.options?.map((opt) => (
                          <label key={opt.id} className="flex items-center space-x-2 text-xs text-slate-700">
                            <input type="checkbox" disabled className="text-purple-600 rounded" />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === 'dropdown' && (
                      <select disabled className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-500">
                        <option>Select an option...</option>
                        {q.options?.map((opt) => (
                          <option key={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    )}
                    {q.type === 'date' && (
                      <DatePickerControl value="" onChange={() => {}} />
                    )}
                    {q.type === 'time' && (
                      <TimePickerControl value="" onChange={() => {}} />
                    )}
                    {q.type === 'datetime' && (
                      <DateTimePickerControl value="" onChange={() => {}} />
                    )}
                    {q.type === 'signature' && (
                      <SignaturePad onChange={() => {}} />
                    )}
                    {q.type === 'passport_photo' && (
                      <PassportPhotoCapture onChange={() => {}} />
                    )}
                    {(q.type === 'file_upload' || q.type === 'image_upload') && (
                      <div className="border-2 border-dashed border-slate-300 rounded-xl p-3 text-center bg-white text-xs text-slate-500 font-medium">
                        📎 File Upload Button Preview
                      </div>
                    )}
                    {['email', 'phone', 'number', 'address', 'website'].includes(q.type) && (
                      <input type="text" placeholder={`Enter ${q.type}...`} disabled className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-400" />
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    
                    {/* Move Controls */}
                    <div className="flex items-center space-x-1">
                      <button
                        disabled={idx === 0}
                        onClick={(e) => { e.stopPropagation(); handleMoveQuestion(idx, 'up'); }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                        title="Move question up"
                      >
                        <MoveUp className="w-4 h-4" />
                      </button>
                      <button
                        disabled={idx === form.questions.length - 1}
                        onClick={(e) => { e.stopPropagation(); handleMoveQuestion(idx, 'down'); }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                        title="Move question down"
                      >
                        <MoveDown className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Right Tools */}
                    <div className="flex items-center space-x-4">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDuplicateQuestion(idx); }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                        title="Duplicate Question"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        onClick={(e) => { e.stopPropagation(); handleDeleteQuestion(idx); }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Delete Question"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <div className="h-4 w-px bg-slate-200" />

                      {/* Required Toggle */}
                      <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <span>Required</span>
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) => handleUpdateQuestion(idx, { required: e.target.checked })}
                          className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                        />
                      </label>
                    </div>

                  </div>

                </div>
              );
            })}

            {/* Add Question Button */}
            <button
              onClick={handleAddQuestion}
              className="w-full py-3 bg-white hover:bg-purple-50 border-2 border-dashed border-purple-300 rounded-2xl font-bold text-sm text-purple-700 flex items-center justify-center space-x-2 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Add Question</span>
            </button>

          </div>
        )}

        {/* RESPONSES TAB */}
        {activeTab === 'responses' && (
          <div className="space-y-5">

            {/* Responses Overview Top Card */}
            <div className="bg-white rounded-2xl shadow-sm p-6 border border-slate-200 space-y-4">
              
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-black text-slate-900">
                    {responses.length} {responses.length === 1 ? 'Response' : 'Responses'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Real-time submitted entries</p>
                </div>

                {/* Accepting Responses Toggle */}
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-slate-700">Accepting responses</span>
                  <button
                    onClick={() => triggerAutoSave({ ...form, isAcceptingResponses: !form.isAcceptingResponses })}
                    className={`p-1 transition-colors cursor-pointer ${
                      form.isAcceptingResponses ? 'text-purple-600' : 'text-slate-400'
                    }`}
                  >
                    {form.isAcceptingResponses ? (
                      <ToggleRight className="w-8 h-8" />
                    ) : (
                      <ToggleLeft className="w-8 h-8" />
                    )}
                  </button>
                </div>
              </div>

              {/* Response Sub-Tab Controls & Export Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                  <button
                    onClick={() => setResponseSubTab('summary')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      responseSubTab === 'summary' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Summary
                  </button>
                  <button
                    onClick={() => setResponseSubTab('individual')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      responseSubTab === 'individual' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Individual ({responses.length})
                  </button>
                </div>

                {responses.length > 0 && (
                  <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
                    <button
                      onClick={handleExportCSV}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-bold flex items-center space-x-1 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      onClick={handleClearAllResponses}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-lg text-xs font-bold flex items-center space-x-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear All</span>
                    </button>
                  </div>
                )}
              </div>

            </div>

            {/* Zero State */}
            {responses.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mx-auto">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">Waiting for Responses</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Share your form link with responders to collect entries in real-time.
                </p>
                <button
                  onClick={() => setIsShareModalOpen(true)}
                  className="mt-2 px-4 py-2 bg-purple-700 text-white font-bold text-xs rounded-xl shadow"
                >
                  Share Form Link
                </button>
              </div>
            ) : responseSubTab === 'summary' ? (
              /* Summary Analytics View */
              <div className="space-y-4">
                {form.questions.map((q, qIdx) => {
                  // Tally responses for this question
                  const allAnswers = responses.map(r => r.answers[q.id]).filter(a => a !== undefined && a !== null && a !== '');
                  const tally: Record<string, number> = {};

                  allAnswers.forEach(ans => {
                    if (Array.isArray(ans)) {
                      ans.forEach(item => {
                        tally[item] = (tally[item] || 0) + 1;
                      });
                    } else {
                      tally[ans] = (tally[ans] || 0) + 1;
                    }
                  });

                  return (
                    <div key={q.id} className="bg-white rounded-2xl p-6 border border-slate-200 space-y-4">
                      <div>
                        <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wider">
                          Question {qIdx + 1}
                        </span>
                        <h3 className="font-bold text-slate-900 text-base">{q.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">{allAnswers.length} responses</p>
                      </div>

                      {/* Bar Visualization for choice questions */}
                      {['multiple_choice', 'checkboxes', 'dropdown', 'linear_scale', 'rating'].includes(q.type) ? (
                        <div className="space-y-2.5 pt-2">
                          {Object.entries(tally).map(([label, count]) => {
                            const pct = Math.round((count / Math.max(1, allAnswers.length)) * 100);

                            return (
                              <div key={label} className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold text-slate-800">
                                  <span>{label}</span>
                                  <span>{count} ({pct}%)</span>
                                </div>
                                <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                                  <div 
                                    className="h-full bg-purple-600 rounded-full transition-all duration-500" 
                                    style={{ width: `${pct}%` }} 
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        /* Scrollable list for short text / paragraph */
                        <div className="space-y-2 pt-2 max-h-60 overflow-y-auto">
                          {allAnswers.map((ans, aIdx) => (
                            <div key={aIdx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800">
                              {ans.toString()}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Individual Response Inspection View */
              <div className="space-y-4">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Response {selectedResponseIndex + 1} of {responses.length}
                  </span>
                  <div className="flex items-center space-x-2">
                    <button
                      disabled={selectedResponseIndex === 0}
                      onClick={() => setSelectedResponseIndex(prev => prev - 1)}
                      className="px-3 py-1 bg-slate-100 disabled:opacity-30 rounded-lg text-xs font-bold"
                    >
                      Previous
                    </button>
                    <button
                      disabled={selectedResponseIndex === responses.length - 1}
                      onClick={() => setSelectedResponseIndex(prev => prev + 1)}
                      className="px-3 py-1 bg-slate-100 disabled:opacity-30 rounded-lg text-xs font-bold"
                    >
                      Next
                    </button>
                  </div>
                </div>

                {responses[selectedResponseIndex] && (
                  <div className="bg-white rounded-2xl p-6 border border-slate-200 space-y-5">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Submitted: {safeFormatDateTime(responses[selectedResponseIndex].submittedAt)}</span>
                      </span>
                      {responses[selectedResponseIndex].responderEmail && (
                        <span className="font-semibold text-purple-700">
                          {responses[selectedResponseIndex].responderEmail}
                        </span>
                      )}
                    </div>

                    {form.questions.map((q) => {
                      const ans = responses[selectedResponseIndex].answers[q.id];

                      return (
                        <div key={q.id} className="space-y-1">
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{q.title}</h4>
                          <p className="text-sm font-semibold text-slate-800 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                            {Array.isArray(ans) ? ans.join(', ') : (ans || 'No response provided')}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-2xl shadow-sm p-6 border border-slate-200 space-y-6">
            <h2 className="text-xl font-black text-slate-900 pb-3 border-b border-slate-100">
              Form Settings
            </h2>

            {/* Option 1: Collect Email */}
            <div className="flex items-center justify-between py-2">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">Collect Email Addresses</h4>
                <p className="text-xs text-slate-500">Require respondents to provide their email address before submitting.</p>
              </div>
              <input
                type="checkbox"
                checked={form.collectEmail}
                onChange={(e) => triggerAutoSave({ ...form, collectEmail: e.target.checked })}
                className="w-5 h-5 text-purple-600 rounded focus:ring-purple-500"
              />
            </div>

            {/* Option 2: Confirmation Message */}
            <div className="space-y-2 py-2 border-t border-slate-100">
              <h4 className="font-bold text-slate-800 text-sm">Post-Submission Confirmation Message</h4>
              <p className="text-xs text-slate-500">Text displayed to responders after completing the form.</p>
              <textarea
                rows={3}
                value={form.confirmationMessage || ''}
                onChange={(e) => triggerAutoSave({ ...form, confirmationMessage: e.target.value })}
                className="w-full p-3 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>

            {/* Danger Zone: Delete Form */}
            <div className="pt-6 border-t border-rose-200 space-y-3">
              <h4 className="font-extrabold text-rose-700 text-sm flex items-center gap-1.5">
                <Trash2 className="w-4 h-4 text-rose-600" /> Danger Zone
              </h4>
              <p className="text-xs text-slate-500">
                Permanently delete this form, all questions, and all submitted response entries. This action cannot be undone.
              </p>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-200 transition-colors flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" /> Delete This Form
              </button>
            </div>
          </div>
        )}

      </main>

      {/* Share Link Modal */}
      {isShareModalOpen && (
        <FormShareModal
          form={form}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}

      {/* Delete Form Confirmation Modal */}
      {isDeleteModalOpen && form && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 transform transition-all">
            <div className="flex items-start space-x-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-lg">Delete Form</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to permanently delete <strong className="text-slate-800">"{form.title}"</strong>?
                </p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-100 rounded-2xl p-3.5 text-xs text-rose-700 space-y-1">
              <p className="font-semibold">⚠️ Warning:</p>
              <p className="text-rose-600">
                This will immediately erase all form questions, options, settings, and stored responses. This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    await deleteForm(form.id);
                    setIsDeleteModalOpen(false);
                    onNavigateDashboard();
                  } catch (err) {
                    console.error('Failed to delete form:', err);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-200 transition-all flex items-center space-x-2 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Yes, Delete Form</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
