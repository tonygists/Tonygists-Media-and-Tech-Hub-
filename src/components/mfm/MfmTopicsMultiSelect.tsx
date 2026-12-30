import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X, AlertCircle } from 'lucide-react';
import {
  MFM_TOPICS_HEADING,
  MFM_TRAINING_TOPICS,
  normalizeMfmTrainingTopics,
} from '../../lib/mfmCertificateHelpers';

export interface MfmTopicsMultiSelectProps {
  value: string[];
  onChange: (topics: string[]) => void;
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  legacyTitleNotice?: string;
}

export const MfmTopicsMultiSelect: React.FC<MfmTopicsMultiSelectProps> = ({
  value,
  onChange,
  label = MFM_TOPICS_HEADING,
  required = true,
  error,
  helperText,
  placeholder = 'Select one or more training topics...',
  disabled = false,
  id = 'mfm-training-topics-select',
  legacyTitleNotice,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedTopics = useMemo(() => normalizeMfmTrainingTopics(value), [value]);
  const selectedLowerSet = useMemo(
    () => new Set(selectedTopics.map((t) => t.toLowerCase())),
    [selectedTopics]
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [...MFM_TRAINING_TOPICS];
    return MFM_TRAINING_TOPICS.filter((topic) => topic.toLowerCase().includes(q));
  }, [searchQuery]);

  const allSelected = selectedTopics.length >= MFM_TRAINING_TOPICS.length;

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  const toggleTopic = (topic: string) => {
    if (disabled) return;
    const lower = topic.toLowerCase();
    if (selectedLowerSet.has(lower)) {
      onChange(selectedTopics.filter((item) => item.toLowerCase() !== lower));
    } else {
      onChange(normalizeMfmTrainingTopics([...selectedTopics, topic]));
    }
  };

  const removeTopic = (topic: string) => {
    if (disabled) return;
    const lower = topic.toLowerCase();
    onChange(selectedTopics.filter((item) => item.toLowerCase() !== lower));
  };

  const handleSelectAll = () => {
    if (disabled) return;
    onChange([...MFM_TRAINING_TOPICS]);
  };

  const handleClearSelection = () => {
    if (disabled) return;
    onChange([]);
  };

  const summaryText =
    selectedTopics.length === 0
      ? placeholder
      : allSelected
      ? `All ${MFM_TRAINING_TOPICS.length} topics selected`
      : selectedTopics.length === 1
      ? selectedTopics[0]
      : `${selectedTopics.length} of ${MFM_TRAINING_TOPICS.length} topics selected`;

  return (
    <div ref={containerRef} className="space-y-1.5 w-full min-w-0 max-w-full">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-slate-300 font-semibold text-xs block leading-snug"
        >
          {label} {required && <span className="text-amber-400">*</span>}
        </label>
        <span className="text-[11px] font-mono text-amber-300/90 tabular-nums shrink-0">
          {selectedTopics.length}/{MFM_TRAINING_TOPICS.length}
        </span>
      </div>

      {/* Trigger Button */}
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-invalid={Boolean(error)}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full min-w-0 flex items-center justify-between gap-2 rounded-xl bg-slate-950 border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer disabled:opacity-50 ${
          error
            ? 'border-rose-500/80 ring-1 ring-rose-500/30'
            : isOpen
            ? 'border-[#B88D18] ring-1 ring-[#B88D18]/40'
            : 'border-slate-800 hover:border-[#B88D18]/60'
        }`}
      >
        <span
          className={`min-w-0 truncate ${
            selectedTopics.length === 0 ? 'text-slate-500' : 'text-white font-medium'
          }`}
        >
          {summaryText}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#E8CE80] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Panel (rendered in-flow to guarantee zero horizontal clipping on mobile phones) */}
      {isOpen && (
        <div
          className="w-full max-w-full rounded-xl bg-slate-950 border border-[#B88D18]/70 shadow-2xl overflow-hidden z-30"
          role="region"
          aria-label={`${label} selector`}
        >
          {/* Search Bar */}
          <div className="p-2.5 border-b border-slate-800 bg-[#0F1E3D]/60">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 18 training topics..."
                aria-label="Search training topics"
                className="w-full bg-slate-950 border border-slate-700 focus:border-[#B88D18] focus:outline-none rounded-lg pl-8 pr-8 py-2 text-xs text-white placeholder:text-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear topic search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Select All / Clear Selection Actions */}
            <div className="flex items-center justify-between gap-2 flex-wrap mt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={allSelected}
                  className="px-2.5 py-1 rounded-lg bg-[#0F1E3D] hover:bg-[#183466] border border-[#B88D18]/70 disabled:opacity-45 text-[#E8CE80] text-[11px] font-bold cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedTopics.length === 0}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-45 text-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  Clear Selection
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-[#B88D18] hover:bg-[#a17a12] text-[#0F1E3D] text-[11px] font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>

          {/* Multi-select Options List */}
          <ul
            role="listbox"
            aria-multiselectable="true"
            className="max-h-60 overflow-y-auto overscroll-contain divide-y divide-slate-800/60"
          >
            {filteredTopics.length === 0 ? (
              <li className="px-3.5 py-5 text-center text-xs text-slate-400">
                No topics match &ldquo;{searchQuery.trim()}&rdquo;.
              </li>
            ) : (
              filteredTopics.map((topic, idx) => {
                const isSelected = selectedLowerSet.has(topic.toLowerCase());
                const canonicalNum = MFM_TRAINING_TOPICS.indexOf(topic) + 1;
                return (
                  <li key={`${topic}-${idx}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => toggleTopic(topic)}
                      className={`w-full min-w-0 flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F1E3D] text-white'
                          : 'bg-slate-950 text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                          isSelected
                            ? 'bg-[#B88D18] border-[#E8CE80] text-[#0F1E3D]'
                            : 'border-slate-600 bg-slate-900'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="font-mono text-[10px] text-amber-300/80 w-5 shrink-0 tabular-nums">
                        {String(canonicalNum).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 break-words leading-snug">
                        {topic}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}

      {/* Selected Topic Chips / Removable Tags */}
      {selectedTopics.length > 0 && (
        <div
          className="flex flex-wrap gap-1.5 pt-1 w-full min-w-0 max-w-full"
          aria-label="Selected training topics"
        >
          {selectedTopics.map((topic) => (
            <span
              key={topic}
              className="inline-flex items-center gap-1 max-w-full px-2.5 py-1 rounded-lg bg-[#0F1E3D] border border-[#B88D18]/70 text-[#F3D27A] text-[11px] font-medium leading-tight"
            >
              <span className="break-words min-w-0">{topic}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeTopic(topic)}
                aria-label={`Remove ${topic}`}
                className="shrink-0 p-0.5 rounded hover:bg-white/10 text-[#E8CE80] hover:text-white cursor-pointer disabled:opacity-50"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {legacyTitleNotice && selectedTopics.length === 0 && (
        <p className="text-[11px] text-amber-300/90 leading-snug">
          Current legacy title: <span className="text-white">{legacyTitleNotice}</span>
        </p>
      )}

      {error ? (
        <p role="alert" className="text-[11px] text-rose-400 flex items-start gap-1.5 leading-snug">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-slate-400 leading-snug">{helperText}</p>
      ) : null}
    </div>
  );
};
