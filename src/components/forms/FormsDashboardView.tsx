import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  FileText, 
  Share2, 
  Eye, 
  Trash2, 
  Edit3, 
  BarChart2, 
  Sparkles, 
  GraduationCap, 
  MessageSquareText, 
  Calendar, 
  UserCheck, 
  MoreVertical, 
  ExternalLink,
  Globe,
  Loader2,
  CheckCircle2,
  ArrowRight,
  LogOut,
  User
} from 'lucide-react';
import { TonygistsForm, UserProfile } from '../../types';
import { getAllForms, saveForm, deleteForm, SAMPLE_FORMS } from '../../lib/formsDb';
import { FormShareModal } from './FormShareModal';

interface FormsDashboardViewProps {
  onNavigateBuilder: (formId: string) => void;
  onNavigatePreview: (formId: string) => void;
  onNavigateResponses: (formId: string) => void;
  currentUser?: UserProfile | null;
  onLogout?: () => void;
}

export const FormsDashboardView: React.FC<FormsDashboardViewProps> = ({
  onNavigateBuilder,
  onNavigatePreview,
  onNavigateResponses,
  currentUser,
  onLogout
}) => {
  const [forms, setForms] = useState<TonygistsForm[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Selected Form for Share Modal
  const [sharingForm, setSharingForm] = useState<TonygistsForm | null>(null);

  // Form to Delete Modal State
  const [formToDelete, setFormToDelete] = useState<TonygistsForm | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  
  // Open Menu ID
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Tonygists Forms - Standalone Form Builder';
    loadForms();
  }, []);

  const loadForms = async () => {
    setLoading(true);
    const list = await getAllForms();
    setForms(list);
    setLoading(false);
  };

  // Create Blank Form
  const handleCreateBlankForm = async () => {
    const formId = 'form_' + Date.now();
    const newForm: TonygistsForm = {
      id: formId,
      title: 'Untitled Form',
      description: '',
      isAcceptingResponses: true,
      collectEmail: false,
      confirmationMessage: 'Your response has been recorded.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      responseCount: 0,
      isPublished: true,
      theme: {
        headerColor: '#673ab7',
        backgroundColor: '#f8fafc'
      },
      questions: [
        {
          id: 'q1',
          type: 'multiple_choice',
          title: 'Untitled Question',
          required: false,
          options: [
            { id: 'opt1', label: 'Option 1' },
            { id: 'opt2', label: 'Option 2' }
          ]
        }
      ]
    };

    await saveForm(newForm);
    onNavigateBuilder(formId);
  };

  // Create Form from Template
  const handleCreateFromTemplate = async (templateId: string) => {
    const template = SAMPLE_FORMS.find(s => s.id === templateId);
    if (!template) return;

    const newId = 'form_' + Date.now();
    const copiedForm: TonygistsForm = {
      ...template,
      id: newId,
      title: `${template.title} (My Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      responseCount: 0,
      questions: template.questions.map(q => ({
        ...q,
        id: 'q_' + Math.random().toString(36).substring(2, 7)
      }))
    };

    await saveForm(copiedForm);
    onNavigateBuilder(newId);
  };

  const handleDeleteForm = (form: TonygistsForm, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenMenuId(null);
    setFormToDelete(form);
  };

  const executeConfirmDelete = async () => {
    if (!formToDelete) return;
    setIsDeleting(true);
    try {
      await deleteForm(formToDelete.id);
      setForms(prev => prev.filter(f => f.id !== formToDelete.id));
      setFormToDelete(null);
    } catch (err) {
      console.error('Failed to delete form:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredForms = forms.filter(f => 
    f.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-100/90 pb-20 font-sans">
      
      {/* Standalone Navigation Bar */}
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          
          {/* Logo & Brand */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-purple-500 flex items-center justify-center font-black text-sm text-white shadow-lg shadow-purple-900/50">
              TF
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-black text-base tracking-tight text-white">Tonygists Forms</span>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold border border-purple-500/30">
                  Standalone App
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Modern Data Collection & Online Examination Portal
              </p>
            </div>
          </div>

          {/* Right Links */}
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            {currentUser && (
              <div className="hidden lg:flex items-center space-x-2 pr-2 border-r border-slate-700/80">
                <div className="w-7 h-7 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center text-xs font-bold shrink-0">
                  {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : (currentUser.email ? currentUser.email[0].toUpperCase() : 'U')}
                </div>
                <span className="text-xs text-slate-300 font-medium truncate max-w-[130px]" title={currentUser.email}>
                  {currentUser.displayName || currentUser.email?.split('@')[0]}
                </span>
              </div>
            )}

            <a
              href="/about"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex text-xs font-semibold text-slate-300 hover:text-white transition-colors items-center space-x-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-800"
            >
              <span>About</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>

            <a
              href="/faq"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex text-xs font-semibold text-slate-300 hover:text-white transition-colors items-center space-x-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-800"
            >
              <span>FAQ</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>

            <a
              href="/"
              className="text-xs font-semibold text-slate-300 hover:text-white transition-colors flex items-center space-x-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-800"
            >
              <span>Main Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={handleCreateBlankForm}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md shadow-purple-900/50 flex items-center space-x-1.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New Form</span>
            </button>

            {onLogout && (
              <button
                onClick={onLogout}
                className="px-3 py-2 bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white font-bold text-xs rounded-xl border border-slate-700 hover:border-red-500 flex items-center space-x-1.5 transition-all shadow-sm group"
                title={currentUser?.email ? `Signed in as ${currentUser.email}. Click to Log Out` : "Log Out of Tonygists Forms"}
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition-colors" />
                <span>Logout</span>
              </button>
            )}
          </div>

        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-8">

        {/* Template Gallery Header Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wider flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span>Start a New Form with Templates</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            
            {/* Blank Form Card */}
            <div
              onClick={handleCreateBlankForm}
              className="bg-white hover:bg-purple-50/80 border-2 border-dashed border-purple-300 hover:border-purple-500 rounded-2xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all h-36 group shadow-sm hover:shadow-md"
            >
              <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <Plus className="w-6 h-6" />
              </div>
              <span className="font-bold text-xs text-purple-900">Blank Form</span>
              <span className="text-[10px] text-slate-400 mt-0.5">Start from scratch</span>
            </div>

            {/* Template 1: School Admission */}
            <div
              onClick={() => handleCreateFromTemplate('sample-admission')}
              className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-purple-400 rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all h-36 shadow-sm hover:shadow-md group"
            >
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-slate-900 line-clamp-1 group-hover:text-purple-700 transition-colors">
                  School Admission
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                  Student registration & credentials upload
                </p>
              </div>
            </div>

            {/* Template 2: CBT Feedback */}
            <div
              onClick={() => handleCreateFromTemplate('cbt-feedback')}
              className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-purple-400 rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all h-36 shadow-sm hover:shadow-md group"
            >
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center">
                <MessageSquareText className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-slate-900 line-clamp-1 group-hover:text-purple-700 transition-colors">
                  CBT Exam Feedback
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                  Candidate test experience survey
                </p>
              </div>
            </div>

            {/* Template 3: Event Registration */}
            <div
              onClick={() => handleCreateFromTemplate('event-registration')}
              className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-purple-400 rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all h-36 shadow-sm hover:shadow-md group"
            >
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-slate-900 line-clamp-1 group-hover:text-purple-700 transition-colors">
                  Event Registration
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                  Conference & summit delegate passes
                </p>
              </div>
            </div>

            {/* Template 4: Contact Info */}
            <div
              onClick={handleCreateBlankForm}
              className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-purple-400 rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all h-36 shadow-sm hover:shadow-md group"
            >
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-slate-900 line-clamp-1 group-hover:text-purple-700 transition-colors">
                  Contact Information
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                  Inquiry form for clients & students
                </p>
              </div>
            </div>

          </div>
        </section>

        {/* Recent Forms List Section */}
        <section className="space-y-4">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900 text-lg">
              My Published Forms ({forms.length})
            </h2>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search forms..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 shadow-sm"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">Loading forms from database...</p>
            </div>
          ) : filteredForms.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-3">
              <FileText className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="font-bold text-slate-800 text-base">No Forms Found</h3>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                {searchQuery ? "No forms match your search query." : "You haven't created any custom forms yet."}
              </p>
              <button
                onClick={handleCreateBlankForm}
                className="mt-2 px-4 py-2 bg-purple-700 text-white font-bold text-xs rounded-xl shadow"
              >
                Create First Form
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredForms.map(form => {
                const isMenuOpen = openMenuId === form.id;
                const headerColor = form.theme?.headerColor || '#673ab7';

                return (
                  <div
                    key={form.id}
                    onClick={() => onNavigateBuilder(form.id)}
                    className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all overflow-hidden cursor-pointer group flex flex-col justify-between"
                  >
                    
                    {/* Header Color Strip */}
                    <div>
                      <div 
                        className="h-2.5 w-full"
                        style={{ backgroundColor: headerColor }}
                      />

                      {/* Card Body */}
                      <div className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-slate-900 text-base group-hover:text-purple-700 transition-colors line-clamp-1">
                            {form.title}
                          </h3>

                          {/* Menu Toggle */}
                          <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => setOpenMenuId(isMenuOpen ? null : form.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {/* Dropdown Menu */}
                            {isMenuOpen && (
                              <div className="absolute right-0 top-7 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1.5 z-20 animate-fade-in text-xs font-semibold text-slate-700">
                                <button
                                  onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); onNavigateBuilder(form.id); }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-purple-50 hover:text-purple-700 flex items-center space-x-2"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit Questions</span>
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); onNavigatePreview(form.id); }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-purple-50 hover:text-purple-700 flex items-center space-x-2"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Published Form</span>
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); onNavigateResponses(form.id); }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-purple-50 hover:text-purple-700 flex items-center space-x-2"
                                >
                                  <BarChart2 className="w-3.5 h-3.5" />
                                  <span>View Responses</span>
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); setSharingForm(form); }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-purple-50 hover:text-purple-700 flex items-center space-x-2"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                  <span>Share Link</span>
                                </button>
                                <div className="h-px bg-slate-100 my-1" />
                                <button
                                  onClick={(e) => handleDeleteForm(form, e)}
                                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 text-rose-600 flex items-center space-x-2 font-bold"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Form</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {form.description && (
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {form.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Card Footer Info */}
                    <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center space-x-1 font-semibold text-purple-700 bg-purple-100 px-2.5 py-1 rounded-full">
                        <BarChart2 className="w-3 h-3" />
                        <span>{form.responseCount || 0} Responses</span>
                      </span>

                      <div className="flex items-center space-x-1.5">
                        <button
                          onClick={(e) => { e.stopPropagation(); setSharingForm(form); }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-purple-700 hover:bg-white transition-colors"
                          title="Share Link"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); onNavigatePreview(form.id); }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-purple-700 hover:bg-white transition-colors"
                          title="Open Published Form"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteForm(form, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete Form"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

        </section>

      </main>

      {/* Share Modal */}
      {sharingForm && (
        <FormShareModal
          form={sharingForm}
          onClose={() => setSharingForm(null)}
        />
      )}

      {/* Delete Form Confirmation Modal */}
      {formToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 transform transition-all">
            <div className="flex items-start space-x-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-lg">Delete Form</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to permanently delete <strong className="text-slate-800">"{formToDelete.title}"</strong>?
                </p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-100 rounded-2xl p-3.5 text-xs text-rose-700 space-y-1">
              <p className="font-semibold">⚠️ Warning:</p>
              <p className="text-rose-600">
                This will immediately erase all form questions, options, settings, and {formToDelete.responseCount || 0} submitted responses. This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setFormToDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={executeConfirmDelete}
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
