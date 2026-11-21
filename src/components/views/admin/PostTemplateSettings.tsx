import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Save,
  Eye,
  Trash2,
  Sparkles,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Link as LinkIcon,
  Image as ImageIcon,
  Code,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  PlusCircle,
  RotateCcw,
  Palette,
  Heading,
  X,
  FileEdit,
  ExternalLink
} from 'lucide-react';
import { SiteSettings } from '../../../types';
import { fixBloggerTemplateLinks } from '../../../lib/linkUtils';
import { SafeHtmlEmbedRenderer } from '../../common/SafeHtmlEmbedRenderer';

interface PostTemplateSettingsProps {
  isDarkMode?: boolean;
  siteSettings?: SiteSettings | null;
  onSaveTemplate: (templateHtml: string) => Promise<void>;
  onOpenCreatePost?: () => void;
}

const SAMPLE_BLOGGER_TEMPLATE = `<h2>App Name / Article Title</h2>

<p><strong>About This App / Topic Overview</strong></p>
<p>Write the detailed description, overview, or introductory text here.</p>

<p><strong>Key Features & Highlights</strong></p>
<ul>
  <li>Feature 1: High performance and smooth experience</li>
  <li>Feature 2: Modern responsive design for mobile & desktop</li>
  <li>Feature 3: Secure data handling and intuitive interface</li>
</ul>

<p><strong>Download & Access Link</strong></p>
<p>Paste the direct download link or resource URL here.</p>

<p><strong>Additional Information:</strong></p>
<p><strong>Version:</strong> 1.0.0</p>
<p><strong>Developer:</strong> TonyGists Media & Tech</p>
<p><strong>Last Updated:</strong> March 2026</p>`;

export const PostTemplateSettings: React.FC<PostTemplateSettingsProps> = ({
  isDarkMode = true,
  siteSettings,
  onSaveTemplate,
  onOpenCreatePost
}) => {
  // 1. Core Template Content States
  const [templateHtml, setTemplateHtml] = useState<string>(siteSettings?.postTemplate || '');
  const [viewMode, setViewMode] = useState<'visual' | 'code'>('visual');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // 2. Modals & Dialogs
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState<boolean>(false);

  // Ref for ContentEditable Div
  const editorRef = useRef<HTMLDivElement>(null);

  // Sync initial siteSettings.postTemplate when loaded
  useEffect(() => {
    if (siteSettings?.postTemplate !== undefined) {
      setTemplateHtml(siteSettings.postTemplate);
      if (editorRef.current && editorRef.current.innerHTML !== siteSettings.postTemplate) {
        editorRef.current.innerHTML = siteSettings.postTemplate;
      }
    }
  }, [siteSettings?.postTemplate]);

  // Sync innerHTML when switching back to visual mode
  useEffect(() => {
    if (viewMode === 'visual' && editorRef.current) {
      if (editorRef.current.innerHTML !== templateHtml) {
        editorRef.current.innerHTML = templateHtml;
      }
    }
  }, [viewMode, templateHtml]);

  // Show Toast Helper
  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Rich Text ExecCommand Helper
  const executeCommand = (command: string, value: string = '') => {
    if (viewMode !== 'visual') return;
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setTemplateHtml(editorRef.current.innerHTML);
    }
  };

  // Handle Input in Visual Editor
  const handleEditorInput = () => {
    if (editorRef.current) {
      setTemplateHtml(editorRef.current.innerHTML);
    }
  };

  // Insert Link
  const handleInsertLink = () => {
    const url = prompt('Enter website link URL:', 'https://');
    if (url) {
      executeCommand('createLink', url);
    }
  };

  // Insert Image
  const handleInsertImage = () => {
    const url = prompt('Enter Image URL:', 'https://images.unsplash.com/');
    if (url) {
      executeCommand('insertImage', url);
    }
  };

  // Save Template Handler
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveTemplate(templateHtml);
      showToast('Post Template saved successfully! New posts will now load this template.', 'success');
    } catch (err: any) {
      showToast('Error saving template: ' + (err?.message || String(err)), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete / Clear Template Handler
  const handleConfirmDelete = async () => {
    setIsSaving(true);
    try {
      await onSaveTemplate('');
      setTemplateHtml('');
      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }
      setIsDeleteModalOpen(false);
      showToast('Post Template cleared! Future posts will open with blank content.', 'info');
    } catch (err: any) {
      showToast('Failed to clear template: ' + (err?.message || String(err)), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Load Sample Template
  const handleLoadSample = () => {
    if (templateHtml && templateHtml.trim().length > 0) {
      if (!confirm('Replace existing editor text with the sample Blogger Post Template?')) return;
    }
    setTemplateHtml(SAMPLE_BLOGGER_TEMPLATE);
    if (editorRef.current) {
      editorRef.current.innerHTML = SAMPLE_BLOGGER_TEMPLATE;
    }
    showToast('Loaded sample Blogger App post template!', 'info');
  };

  const hasSavedTemplate = Boolean(siteSettings?.postTemplate && siteSettings.postTemplate.trim().length > 0);

  return (
    <div className="space-y-6 text-left">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-xs font-semibold transition-all animate-bounce ${
            toastMessage.type === 'success'
              ? 'bg-emerald-600 text-white'
              : toastMessage.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-indigo-600 text-white'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : toastMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
              <FileEdit className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Custom Post Template</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-mono bg-rose-500/10 text-rose-500 font-semibold">
                  Blogger Style
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Define the default content blueprint automatically pre-loaded when creating new blog posts.
              </p>
            </div>
          </div>
        </div>

        {/* Status Badge & Quick Test */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider font-mono text-slate-400 font-bold">
              Template Status
            </div>
            {hasSavedTemplate ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Active (Auto-Loads)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                No Active Template
              </span>
            )}
          </div>

          {onOpenCreatePost && (
            <button
              onClick={onOpenCreatePost}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-2 cursor-pointer"
              title="Test template by opening the Create New Post editor"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Test New Post</span>
            </button>
          )}
        </div>
      </div>

      {/* Editor & Controls Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Top Action Toolbar */}
        <div className="p-4 bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-200 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('visual')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'visual'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5 text-rose-500" />
                <span>Compose (Visual)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'code'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Code className="w-3.5 h-3.5 text-amber-500" />
                <span>HTML Code</span>
              </button>
            </div>

            {/* Load Sample Button */}
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Pre-fill with standard Blogger App Review Template"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              <span>Load Sample Template</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Preview Button */}
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="px-3.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-blue-500" />
              <span>Preview</span>
            </button>

            {/* Delete / Clear Button */}
            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(true)}
              disabled={!templateHtml && !hasSavedTemplate}
              className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear / Delete</span>
            </button>

            {/* Save Button */}
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Template'}</span>
            </button>
          </div>
        </div>

        {/* Rich Formatting Toolbar (Only active in Visual Mode) */}
        {viewMode === 'visual' && (
          <div className="p-2.5 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1 text-xs">
            {/* Heading Dropdown */}
            <select
              onChange={(e) => executeCommand('formatBlock', e.target.value)}
              className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
              defaultValue="<p>"
            >
              <option value="<p>">Normal Paragraph</option>
              <option value="<h1>">Heading 1 (H1)</option>
              <option value="<h2>">Heading 2 (H2)</option>
              <option value="<h3>">Heading 3 (H3)</option>
              <option value="<h4>">Heading 4 (H4)</option>
            </select>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Bold, Italic, Underline, Strike */}
            <button
              type="button"
              onClick={() => executeCommand('bold')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('italic')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('underline')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('strikeThrough')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Colors */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsColorPickerOpen(!isColorPickerOpen)}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer flex items-center gap-1"
                title="Text Color Palette"
              >
                <Palette className="w-3.5 h-3.5 text-rose-500" />
              </button>
              {isColorPickerOpen && (
                <div className="absolute top-full left-0 mt-1 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-20 flex items-center gap-1.5">
                  {['#000000', '#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#e11d48', '#64748b'].map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => {
                        executeCommand('foreColor', color);
                        setIsColorPickerOpen(false);
                      }}
                      className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 hover:scale-110 transition cursor-pointer"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Alignments */}
            <button
              type="button"
              onClick={() => executeCommand('justifyLeft')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Align Left"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('justifyCenter')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Align Center"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('justifyRight')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Align Right"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('justifyFull')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Justify"
            >
              <AlignJustify className="w-3.5 h-3.5" />
            </button>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Lists */}
            <button
              type="button"
              onClick={() => executeCommand('insertUnorderedList')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Bullet List"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => executeCommand('insertOrderedList')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Numbered List"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Link & Image */}
            <button
              type="button"
              onClick={handleInsertLink}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Insert Link"
            >
              <LinkIcon className="w-3.5 h-3.5 text-blue-500" />
            </button>
            <button
              type="button"
              onClick={handleInsertImage}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Insert Image"
            >
              <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />
            </button>

            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1"></div>

            {/* Clear Formatting */}
            <button
              type="button"
              onClick={() => executeCommand('removeFormat')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-700 dark:text-slate-200 cursor-pointer text-[10px] font-bold"
              title="Clear Formatting"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content Body Area */}
        <div className="p-4 bg-white dark:bg-slate-900 min-h-[350px]">
          {viewMode === 'visual' ? (
            <div
              ref={editorRef}
              contentEditable
              onInput={handleEditorInput}
              className="w-full min-h-[320px] p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 prose dark:prose-invert max-w-none overflow-y-auto"
              style={{ minHeight: '320px' }}
            />
          ) : (
            <textarea
              value={templateHtml}
              onChange={(e) => setTemplateHtml(e.target.value)}
              placeholder="Enter raw HTML template markup..."
              className="w-full min-h-[320px] p-4 bg-slate-950 text-emerald-400 font-mono text-xs border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 resize-y"
            />
          )}
        </div>

        {/* Bottom Helper Info */}
        <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-rose-500" />
            <span>
              This template will be loaded automatically into the post editor whenever you click <strong>Create New Post</strong>.
            </span>
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {templateHtml.length} characters
          </div>
        </div>
      </div>

      {/* ==================== PREVIEW MODAL ==================== */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 bg-slate-100 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Post Template Live Preview
                </h3>
              </div>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 bg-white dark:bg-slate-950">
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
                <div className="mb-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-mono bg-rose-500/10 text-rose-500 px-2 py-0.5 rounded font-bold">
                    Sample New Post Content
                  </span>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                    Sample Blog Article Title
                  </h1>
                </div>

                <div className="prose dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 text-sm leading-relaxed">
                  <SafeHtmlEmbedRenderer html={templateHtml ? fixBloggerTemplateLinks(templateHtml) : '<p class="text-slate-400 italic">No template content added yet.</p>'} />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                This is how the template content will appear in the editor when creating a post.
              </span>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CONFIRM DELETE MODAL ==================== */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 text-left space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Delete Post Template?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Are you sure you want to permanently delete the saved default post template? Future new posts will open with a blank editor.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isSaving}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                {isSaving ? 'Deleting...' : 'Yes, Delete Template'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
