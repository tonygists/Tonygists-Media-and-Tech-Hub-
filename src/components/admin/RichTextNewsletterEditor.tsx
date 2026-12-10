import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Moon,
  Outdent,
  Palette,
  Redo2,
  Strikethrough,
  Sun,
  Underline,
  Undo2,
} from 'lucide-react';
import {
  normalizePastedNewsletterHtml,
  sanitizeNewsletterRichHtml,
  stripHtmlToPlainText,
} from '../../lib/newsletterScheduling';

export interface RichTextNewsletterEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
  label?: string;
  required?: boolean;
  minHeightPx?: number;
  defaultCanvasTheme?: 'light' | 'dark';
  onUploadInlineImage?: (file: File) => Promise<{ url: string; filename?: string } | null>;
  isUploadingImage?: boolean;
  editorRef?: React.RefObject<HTMLDivElement | null>;
}

const TEXT_COLOR_SWATCHES = [
  { label: 'Navy (#1F3864)', color: '#1F3864' },
  { label: 'Gold (#B58928)', color: '#B58928' },
  { label: 'Charcoal (#1E293B)', color: '#1E293B' },
  { label: 'Crimson (#E11D48)', color: '#E11D48' },
  { label: 'Emerald (#059669)', color: '#059669' },
  { label: 'Ocean Blue (#0284C7)', color: '#0284C7' },
];

function plainTextToStructuredHtml(text: string): string {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return '';
  const escape = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/ {2}/g, ' &nbsp;');

  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split('\n').map(escape);
      const inner = lines.join('<br/>');
      return `<p>${inner || '<br/>'}</p>`;
    })
    .join('');
}

export const RichTextNewsletterEditor: React.FC<RichTextNewsletterEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write or paste your formatted newsletter, business proposal, or briefing here...',
  label = 'Message Content *',
  minHeightPx = 280,
  defaultCanvasTheme = 'light',
  onUploadInlineImage,
  isUploadingImage = false,
  editorRef: externalEditorRef,
}) => {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const editorRef = externalEditorRef || internalRef;
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastEmittedRef = useRef<string>(value || '');

  const [editorMode, setEditorMode] = useState<'visual' | 'html'>('visual');
  const [canvasTheme, setCanvasTheme] = useState<'light' | 'dark'>(defaultCanvasTheme);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkTextInput, setLinkTextInput] = useState('');
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [activeTextColor, setActiveTextColor] = useState('#1F3864');
  const [activeHighlightColor, setActiveHighlightColor] = useState('#FEF08A');

  // Sync external value updates (draft load, form reset, initial mount, mode switch) without jumping cursor
  useEffect(() => {
    if (editorMode !== 'visual' || !editorRef.current) return;
    const incoming = value || '';
    if (incoming !== lastEmittedRef.current || editorRef.current.innerHTML !== incoming) {
      if (document.activeElement !== editorRef.current || incoming !== lastEmittedRef.current) {
        editorRef.current.innerHTML = incoming;
        lastEmittedRef.current = incoming;
      }
    }
  }, [value, editorMode, editorRef]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const emitFromDom = () => {
    if (!editorRef.current) return;
    const cleaned = sanitizeNewsletterRichHtml(editorRef.current.innerHTML);
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  };

  const runExec = (cmd: string, cmdVal?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(cmd, false, cmdVal);
    saveSelection();
    emitFromDom();
  };

  const applyInlineSpanStyle = (cssProp: string, cssVal: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (range.collapsed) {
      // Nothing selected: apply execCommand fallback for upcoming typed text if possible
      if (cssProp === 'color') {
        document.execCommand('styleWithCSS', false, 'true');
        document.execCommand('foreColor', false, cssVal);
        emitFromDom();
      }
      return;
    }

    const span = document.createElement('span');
    span.style.setProperty(cssProp, cssVal);
    try {
      const fragment = range.extractContents();
      span.appendChild(fragment);
      range.insertNode(span);
      range.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(range);
      savedRangeRef.current = range.cloneRange();
    } catch {
      document.execCommand('styleWithCSS', false, 'true');
      if (cssProp === 'color') {
        document.execCommand('foreColor', false, cssVal);
      }
    }
    emitFromDom();
  };

  const insertSafeHtmlAtCursor = (htmlToInsert: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const temp = document.createElement('div');
      temp.innerHTML = htmlToInsert;
      const frag = document.createDocumentFragment();
      let lastNode: ChildNode | null = null;
      while (temp.firstChild) {
        lastNode = temp.firstChild;
        frag.appendChild(lastNode);
      }
      range.insertNode(frag);
      if (lastNode) {
        const after = document.createRange();
        after.setStartAfter(lastNode);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
        savedRangeRef.current = after.cloneRange();
      }
    } else {
      document.execCommand('insertHTML', false, htmlToInsert);
    }
    emitFromDom();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clipboard = e.clipboardData;
    const html = clipboard?.getData('text/html') || '';
    const text = clipboard?.getData('text/plain') || '';

    const normalizedHtml = html.trim()
      ? normalizePastedNewsletterHtml(html)
      : plainTextToStructuredHtml(text);

    if (normalizedHtml) {
      insertSafeHtmlAtCursor(normalizedHtml);
    }
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrlInput.trim();
    if (!cleanUrl || /^(?:javascript|vbscript):/i.test(cleanUrl)) return;
    const normalizedUrl = /^https?:\/\//i.test(cleanUrl) || cleanUrl.startsWith('mailto:')
      ? cleanUrl
      : `https://${cleanUrl}`;
    const safeHref = normalizedUrl.replace(/"/g, '&quot;');
    const selectedText = savedRangeRef.current?.toString().trim() || '';
    const labelText = (linkTextInput.trim() || selectedText || normalizedUrl)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    insertSafeHtmlAtCursor(
      `<a href="${safeHref}" style="color: #be123c; text-decoration: underline; font-weight: 600;">${labelText}</a>`
    );
    setLinkTextInput('');
    setLinkUrlInput('');
    setShowLinkInput(false);
  };

  const handleInlineImageFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !onUploadInlineImage) return;
    const uploaded = await onUploadInlineImage(file);
    if (uploaded?.url) {
      const safeSrc = uploaded.url.replace(/"/g, '&quot;');
      const safeAlt = (uploaded.filename || file.name || 'Newsletter Image').replace(/"/g, '&quot;');
      insertSafeHtmlAtCursor(
        `<div style="margin: 14px 0; text-align: center;"><img src="${safeSrc}" alt="${safeAlt}" style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 0 auto;" /></div>`
      );
    }
  };

  const isEmpty =
    !stripHtmlToPlainText(value || '') && !/<img\b|<hr\b|<table\b/i.test(value || '');

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-slate-400 font-mono text-[10px] uppercase font-bold">
          {label}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          {editorMode === 'visual' && (
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setCanvasTheme('light')}
                title="Light paper canvas preserves document navy, gold, and colored headings accurately"
                className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  canvasTheme === 'light'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sun className="w-3 h-3" />
                <span>Paper Canvas</span>
              </button>
              <button
                type="button"
                onClick={() => setCanvasTheme('dark')}
                title="Switch editor preview canvas to dark slate"
                className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  canvasTheme === 'dark'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Moon className="w-3 h-3" />
                <span>Dark</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange(sanitizeNewsletterRichHtml(value || ''));
                setEditorMode('visual');
              }}
              className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                editorMode === 'visual' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Visual Editor
            </button>
            <button
              type="button"
              onClick={() => {
                if (editorRef.current) {
                  onChange(sanitizeNewsletterRichHtml(editorRef.current.innerHTML));
                }
                setEditorMode('html');
              }}
              className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer ${
                editorMode === 'html' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code2 className="w-3 h-3" />
              <span>HTML Source</span>
            </button>
          </div>
        </div>
      </div>

      {editorMode === 'visual' && (
        <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-900 border border-slate-800 rounded-t-xl border-b-0">
          {/* Undo / Redo */}
          <button type="button" onClick={() => runExec('undo')} title="Undo" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('redo')} title="Redo" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Block Format & Font Size */}
          <select
            aria-label="Block format"
            defaultValue="p"
            onChange={(e) => {
              runExec('formatBlock', e.target.value);
              e.target.value = 'p';
            }}
            className="bg-slate-950 border border-slate-800 text-slate-200 text-[11px] font-semibold rounded-lg px-2 py-1 focus:outline-none focus:border-rose-500 cursor-pointer"
          >
            <option value="p">Normal Text</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="blockquote">Quote Block</option>
          </select>

          <select
            aria-label="Font size"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                applyInlineSpanStyle('font-size', e.target.value);
                e.target.value = '';
              }
            }}
            className="bg-slate-950 border border-slate-800 text-slate-200 text-[11px] font-mono rounded-lg px-2 py-1 focus:outline-none focus:border-rose-500 cursor-pointer"
          >
            <option value="">Size</option>
            <option value="12px">12px</option>
            <option value="14px">14px</option>
            <option value="16px">16px</option>
            <option value="18px">18px</option>
            <option value="22px">22px</option>
            <option value="26px">26px</option>
            <option value="32px">32px</option>
          </select>

          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Inline Styles */}
          <button type="button" onClick={() => runExec('bold')} title="Bold" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('italic')} title="Italic" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('underline')} title="Underline" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('strikeThrough')} title="Strikethrough" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Text Color + Quick Brand Swatches */}
          <label className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer" title="Custom text color">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <input
              type="color"
              value={activeTextColor}
              onChange={(e) => {
                setActiveTextColor(e.target.value);
                applyInlineSpanStyle('color', e.target.value);
              }}
              className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
            />
          </label>
          <div className="hidden sm:flex items-center gap-0.5 px-1">
            {TEXT_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.color}
                type="button"
                title={sw.label}
                onClick={() => {
                  setActiveTextColor(sw.color);
                  applyInlineSpanStyle('color', sw.color);
                }}
                className="w-4 h-4 rounded-full border border-slate-600 hover:scale-110 transition-transform cursor-pointer"
                style={{ backgroundColor: sw.color }}
              />
            ))}
          </div>

          <label className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer" title="Text highlight color">
            <Highlighter className="w-3.5 h-3.5 text-yellow-300" />
            <input
              type="color"
              value={activeHighlightColor}
              onChange={(e) => {
                setActiveHighlightColor(e.target.value);
                applyInlineSpanStyle('background-color', e.target.value);
              }}
              className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
            />
          </label>

          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Alignment */}
          <button type="button" onClick={() => runExec('justifyLeft')} title="Align Left" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('justifyCenter')} title="Align Center" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('justifyRight')} title="Align Right" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('justifyFull')} title="Justify" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <AlignJustify className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Lists & Indent */}
          <button type="button" onClick={() => runExec('insertUnorderedList')} title="Bullet List" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <List className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('insertOrderedList')} title="Numbered List" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('indent')} title="Increase Indent" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Indent className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runExec('outdent')} title="Decrease Indent" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Outdent className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-5 bg-slate-800 mx-0.5" />

          {/* Divider, Link, Inline Image, Clear Formatting */}
          <button type="button" onClick={() => runExec('insertHorizontalRule')} title="Horizontal Divider" className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setShowLinkInput((v) => !v);
            }}
            title="Insert Link"
            className="px-2 py-1 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-rose-400" />
            <span>Link</span>
          </button>
          {onUploadInlineImage && (
            <>
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  inlineImageInputRef.current?.click();
                }}
                disabled={isUploadingImage}
                title="Insert Inline Image"
                className="px-2 py-1 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                <span>{isUploadingImage ? 'Uploading...' : 'Image'}</span>
              </button>
              <input
                ref={inlineImageInputRef}
                type="file"
                accept="image/png, image/jpeg, image/jpg, image/webp, .jpg, .jpeg, .png, .webp"
                onChange={handleInlineImageFileSelected}
                className="hidden"
              />
            </>
          )}
          <button
            type="button"
            onClick={() => runExec('removeFormat')}
            title="Clear Inline Formatting on Selection"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-rose-300 cursor-pointer ml-auto"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showLinkInput && editorMode === 'visual' && (
        <div className="p-2.5 bg-slate-900 border border-slate-700 rounded-xl flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Link label (optional if text selected)"
            value={linkTextInput}
            onChange={(e) => setLinkTextInput(e.target.value)}
            className="flex-1 min-w-[150px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-rose-500"
          />
          <input
            type="url"
            placeholder="https://tonygists.name.ng/..."
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            className="flex-1 min-w-[190px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-rose-500"
          />
          <button
            type="button"
            onClick={handleInsertLink}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer"
          >
            Insert Link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkInput(false)}
            className="px-2.5 py-1.5 bg-slate-800 text-slate-300 rounded-lg font-bold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {editorMode === 'visual' ? (
        <div
          ref={editorRef as React.RefObject<HTMLDivElement>}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          data-empty={isEmpty ? 'true' : 'false'}
          data-placeholder={placeholder}
          onInput={emitFromDom}
          onBlur={() => {
            saveSelection();
            emitFromDom();
          }}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onPaste={handlePaste}
          style={{ minHeight: `${minHeightPx}px` }}
          className={`${
            canvasTheme === 'light' ? 'tg-newsletter-rich-editor-light' : 'tg-newsletter-rich-editor'
          } w-full rounded-b-xl p-4 sm:p-5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-rose-500/50 max-w-none overflow-y-auto max-h-[540px]`}
        />
      ) : (
        <textarea
          rows={12}
          value={value}
          onChange={(e) => {
            lastEmittedRef.current = e.target.value;
            onChange(e.target.value);
          }}
          placeholder="<p>Hello reader,</p>"
          className="tg-newsletter-source-editor w-full bg-[#0b1220] border border-slate-700/80 rounded-xl p-3.5 text-xs font-mono text-[#f3f4f6] placeholder:text-slate-400 caret-white focus:outline-none focus:border-rose-500 leading-relaxed"
        />
      )}

      <p className="text-[11px] text-slate-400 font-sans">
        Paste directly from Microsoft Word, Google Docs, or formatted pages — headings, navy/gold colors, center alignment, bold text, spacing, lists, and tables are preserved cleanly for email delivery.
      </p>
    </div>
  );
};
