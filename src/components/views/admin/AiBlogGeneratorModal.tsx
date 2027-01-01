import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Play,
  StopCircle,
  RotateCcw,
  FileEdit,
  Send,
  FolderKanban,
  Plus,
  Trash2,
  Wand2,
  Search,
  Tags,
  Check,
  ShieldCheck,
  Eye,
  Clock,
  Terminal,
  Upload,
  Image as ImageIcon,
  Calendar,
  RefreshCw,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Code,
  RemoveFormatting,
  Maximize2,
  ExternalLink,
  EyeOff,
  CalendarOff,
  Undo2,
} from 'lucide-react';
import { BlogCategory, BlogPost, GenerationJob, GenerationJobSettings } from '../../../types';
import {
  ALL_SUGGESTED_CATEGORY_NAMES,
  classifyArticleCategory,
  MASTER_BLOG_CATEGORIES,
} from '../../../lib/blogAutomation';
import { generateSeoSlug } from '../../../lib/postTitleGenerator';
import { fetchAdminApi, fetchApiWithWorkerFallback, emitBlogPostsUpdated } from '../../../lib/db';
import { formatWatDateTime, parseWatDateTimeToIso } from '../../../lib/blogPublishing';

const CURATED_EDITORIAL_IMAGES: Array<{ label: string; url: string }> = [
  { label: 'Lifestyle & Feature', url: '/images/editorial/nigerian-business.jpg' },
  { label: 'Guides & Living', url: '/images/editorial/digital-skills.jpg' },
  { label: 'Education & Study', url: '/images/editorial/cbt-education.jpg' },
  { label: 'News & Overview', url: '/images/editorial/cloud-infra.jpg' },
  { label: 'AI & Innovation', url: '/images/editorial/ai-nigeria.jpg' },
  { label: 'Software & Web', url: '/images/editorial/software-dev.jpg' },
  { label: 'Mobile & Apps', url: '/images/editorial/mobile-dev.jpg' },
  { label: 'Safety & Security', url: '/images/editorial/cybersecurity.jpg' },
];

function sanitizePreviewHtml(rawHtml: string): string {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

const EXAMPLE_CUSTOM_TITLES = [
  'Happy New Year 2027',
  'Latest Education News',
  'Benefits of Technology',
  'Healthy Morning Habits',
];

async function readJsonSafe(res: Response): Promise<any> {
  const text = await res.text().catch(() => '');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

function formatStudioErrorMessage(res: Response, data: any, fallback: string): string {
  if (res.status === 401 || res.status === 403) {
    const base = data?.error || 'Unauthorized administrator access required. Please sign in with an authorized administrator account.';
    return data?.reason ? `${base} (${data.reason})` : base;
  }
  return data?.error || data?.message || fallback;
}

interface AiBlogGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  posts: BlogPost[];
  onPostsChanged: () => void | Promise<void>;
  initialTab?: 'generator' | 'drafts' | 'categories';
}

const DEFAULT_CATEGORY_OPTIONS = MASTER_BLOG_CATEGORIES.map((c) => c.name);

export const AiBlogGeneratorModal: React.FC<AiBlogGeneratorModalProps> = ({
  isOpen,
  onClose,
  posts,
  onPostsChanged,
  initialTab = 'generator',
}) => {
  const [activeTab, setActiveTab] = useState<'generator' | 'drafts' | 'categories'>(initialTab);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);

  // Generator Configuration State
  const [customTitle, setCustomTitle] = useState<string>('');
  const [postCount, setPostCount] = useState<number>(1);
  const [customCountInput, setCustomCountInput] = useState<string>('5');
  const [isCustomCount, setIsCustomCount] = useState<boolean>(false);
  const [autoDetectCategory, setAutoDetectCategory] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('General News');
  const [language, setLanguage] = useState<string>('English');
  const [lengthMode, setLengthMode] = useState<'short' | 'medium' | 'long'>('medium');
  const [customWordCount, setCustomWordCount] = useState<string>('');
  const [writingStyle, setWritingStyle] = useState<'journalistic' | 'tutorial' | 'analytical' | 'conversational' | 'newsroom'>('journalistic');
  const [targetAudience, setTargetAudience] = useState<string>('General readers, families, professionals, and community members');
  const [seoLevel, setSeoLevel] = useState<'standard' | 'advanced' | 'maximum'>('advanced');
  const [topicsText, setTopicsText] = useState<string>('');
  const [customInstruction, setCustomInstruction] = useState<string>('');
  const [saveAsDraft, setSaveAsDraft] = useState<boolean>(true);

  // Generation Runtime State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<GenerationJob | null>(null);
  const [showTerminalLogs, setShowTerminalLogs] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Draft Review & Edit State
  const [draftSearch, setDraftSearch] = useState<string>('');
  const [draftCategoryFilter, setDraftCategoryFilter] = useState<string>('all');
  const [draftStatusFilter, setDraftStatusFilter] = useState<'all' | 'draft' | 'scheduled' | 'published' | 'deleted'>('all');
  const [selectedDraftIds, setSelectedDraftIds] = useState<Set<string>>(new Set());
  const [editingDraft, setEditingDraft] = useState<BlogPost | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [bodyEditorMode, setBodyEditorMode] = useState<'visual' | 'html'>('visual');
  const [visualSyncTick, setVisualSyncTick] = useState<number>(0);
  const [showLinkInput, setShowLinkInput] = useState<boolean>(false);
  const [linkUrlInput, setLinkUrlInput] = useState<string>('https://');
  const visualEditorRef = useRef<HTMLDivElement | null>(null);
  const featuredFileInputRef = useRef<HTMLInputElement | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState<string>('');
  const [showSchedulePicker, setShowSchedulePicker] = useState<boolean>(false);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [deleteConfirmPost, setDeleteConfirmPost] = useState<{ post: BlogPost; permanent: boolean } | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isActioningId, setIsActioningId] = useState<string | null>(null);
  const [isPublishingId, setIsPublishingId] = useState<string | null>(null);
  const [isBulkPublishing, setIsBulkPublishing] = useState<boolean>(false);
  const [isDetectingCat, setIsDetectingCat] = useState<boolean>(false);

  // Category CRUD & Reassignment State
  const [newCatName, setNewCatName] = useState<string>('');
  const [newCatDesc, setNewCatDesc] = useState<string>('');
  const [newCatKeywords, setNewCatKeywords] = useState<string>('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState<string>('');
  const [editCatDesc, setEditCatDesc] = useState<string>('');
  const [editCatKeywords, setEditCatKeywords] = useState<string>('');
  const [reassignFromCat, setReassignFromCat] = useState<string>('');
  const [reassignToCat, setReassignToCat] = useState<string>('Technology');
  const [isCategorySaving, setIsCategorySaving] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      loadCategories();
      loadActiveJob();
    }
  }, [isOpen, initialTab]);

  // Keep the visual editor populated when switching drafts, modes, or regenerating
  useEffect(() => {
    if (
      activeTab === 'drafts' &&
      editingDraft &&
      editorMode === 'edit' &&
      bodyEditorMode === 'visual' &&
      visualEditorRef.current
    ) {
      const nextHtml = sanitizePreviewHtml(editingDraft.content || '');
      if (visualEditorRef.current.innerHTML !== nextHtml) {
        visualEditorRef.current.innerHTML = nextHtml;
      }
    }
  }, [activeTab, editingDraft?.id, editorMode, bodyEditorMode, visualSyncTick]);

  const execVisualFormat = (command: string, value?: string) => {
    const el = visualEditorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    const updatedHtml = el.innerHTML;
    setEditingDraft((prev) => (prev ? { ...prev, content: updatedHtml } : prev));
  };

  const openInlineLinkBar = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
    setLinkUrlInput('https://');
    setShowLinkInput(true);
  };

  const applyInlineLink = () => {
    const trimmed = linkUrlInput.trim();
    if (!trimmed || !/^https?:\/\/|^\/|^mailto:/i.test(trimmed)) {
      setStatusNotice({ type: 'error', message: 'Enter a valid URL starting with https://, http://, /, or mailto:' });
      return;
    }
    const el = visualEditorRef.current;
    if (el) {
      el.focus();
      const sel = window.getSelection();
      if (sel && savedSelectionRef.current) {
        sel.removeAllRanges();
        sel.addRange(savedSelectionRef.current);
      }
      document.execCommand('createLink', false, trimmed);
      const updatedHtml = el.innerHTML;
      setEditingDraft((prev) => (prev ? { ...prev, content: updatedHtml } : prev));
    }
    setShowLinkInput(false);
    savedSelectionRef.current = null;
  };

  // Poll running generation job
  useEffect(() => {
    if (!isOpen || !activeJob || (activeJob.status !== 'running' && (activeJob.status as string) !== 'generating')) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const res = await fetchAdminApi(`/api/admin/blog/jobs/${encodeURIComponent(activeJob.jobId)}`);
        if (!res.ok) return;
        const data = await readJsonSafe(res);
        if (data?.success && data.job) {
          setActiveJob(data.job);
          if (data.job.status === 'completed') {
            await onPostsChanged();
            setStatusNotice({
              type: 'success',
              message: `Completed generating ${data.job.completed} article(s). Switch to "Review & Publish Drafts" to inspect and publish.`,
            });
          } else if (data.job.completed > 0) {
            await onPostsChanged();
          }
        }
      } catch {
        // Ignore transient polling error
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [isOpen, activeJob?.jobId, activeJob?.status]);

  const loadCategories = async () => {
    setLoadingCategories(true);
    try {
      const res = await fetchApiWithWorkerFallback('/api/blog/categories');
      if (res.ok) {
        const data = await readJsonSafe(res);
        if (Array.isArray(data.categories)) {
          setCategories(data.categories);
        }
      }
    } catch {
      // fallback silently to master categories
    } finally {
      setLoadingCategories(false);
    }
  };

  const loadActiveJob = async () => {
    try {
      const res = await fetchAdminApi('/api/admin/blog/jobs/active');
      if (res.ok) {
        const data = await readJsonSafe(res);
        if (data?.success && data.job) {
          setActiveJob(data.job);
        }
      }
    } catch {
      // ignore
    }
  };

  const allCategoryNames = useMemo(() => {
    const names = new Set<string>([...DEFAULT_CATEGORY_OPTIONS, ...ALL_SUGGESTED_CATEGORY_NAMES]);
    categories.forEach((c) => {
      if (c?.name) names.add(c.name);
    });
    posts.forEach((p) => {
      if (p?.category) names.add(p.category);
    });
    return Array.from(names);
  }, [categories, posts]);

  const liveDetectedCategory = useMemo(() => {
    const trimmed = customTitle.trim();
    if (!trimmed) return null;
    return classifyArticleCategory(trimmed, '', autoDetectCategory ? 'auto' : selectedCategory, categories);
  }, [customTitle, autoDetectCategory, selectedCategory, categories]);

  const statusCounts = useMemo(() => {
    let drafts = 0;
    let scheduled = 0;
    let published = 0;
    let deleted = 0;
    posts.forEach((p) => {
      if (!p) return;
      if (p.status === 'deleted') {
        deleted++;
      } else if (p.status === 'scheduled') {
        scheduled++;
      } else if (p.status === 'draft' || p.published === false) {
        drafts++;
      } else {
        published++;
      }
    });
    return { drafts, scheduled, published, deleted, pendingTotal: drafts + scheduled };
  }, [posts]);

  const draftPosts = useMemo(() => {
    return posts.filter((p) => {
      if (!p) return false;
      const isDeleted = p.status === 'deleted';
      const isScheduled = p.status === 'scheduled';
      const isDraft = !isDeleted && !isScheduled && (p.status === 'draft' || p.published === false);
      const isPublished = !isDeleted && !isScheduled && !isDraft;

      if (draftStatusFilter === 'deleted') {
        if (!isDeleted) return false;
      } else if (draftStatusFilter === 'published') {
        if (!isPublished) return false;
      } else if (draftStatusFilter === 'scheduled') {
        if (!isScheduled) return false;
      } else if (draftStatusFilter === 'draft') {
        if (!isDraft) return false;
      } else {
        // 'all' = Drafts & Scheduled
        if (!isDraft && !isScheduled) return false;
      }

      if (draftCategoryFilter !== 'all' && String(p.category || '').toLowerCase() !== draftCategoryFilter.toLowerCase()) {
        return false;
      }
      if (draftSearch.trim()) {
        const q = draftSearch.toLowerCase();
        return (
          (p.title || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.slug || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, draftSearch, draftCategoryFilter, draftStatusFilter]);

  const effectiveCount = isCustomCount
    ? Math.max(1, Math.min(100, parseInt(customCountInput || '1', 10) || 1))
    : postCount;

  const buildGenerationPayload = (overrideTopic?: string, overrideCount?: number) => {
    const parsedTopics = topicsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const trimmedCustomTitle = String(overrideTopic ?? customTitle).trim();
    const targetCount = overrideCount ?? effectiveCount;

    return {
      count: targetCount,
      topic: trimmedCustomTitle || parsedTopics[0] || undefined,
      customTitle: trimmedCustomTitle || undefined,
      strictCustomTopic: Boolean(trimmedCustomTitle),
      category: autoDetectCategory ? 'auto' : selectedCategory,
      autoDetectCategory,
      language,
      length: lengthMode,
      wordCountTarget: customWordCount ? parseInt(customWordCount, 10) || undefined : undefined,
      style: writingStyle,
      targetAudience,
      seoLevel,
      topics: parsedTopics.length > 0 ? parsedTopics : (trimmedCustomTitle ? [trimmedCustomTitle] : undefined),
      customInstruction: customInstruction.trim() || undefined,
      saveAsDraft,
    };
  };

  const handleGenerateCustomArticle = async (overrideTitle?: string) => {
    const targetTitle = String(overrideTitle ?? customTitle).trim();
    if (!targetTitle) {
      setStatusNotice({
        type: 'error',
        message: 'Please enter your desired blog title or topic first (e.g. Happy New Year 2027).',
      });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStatusNotice({ type: 'info', message: `Generating article for "${targetTitle}"...` });

    try {
      const payload = buildGenerationPayload(targetTitle, 1);
      const res = await fetchAdminApi('/api/admin/blog/generate-single', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, 60000);
      const data = await readJsonSafe(res);
      if (!res.ok || !data.success || !data.post) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to generate article'));
      }
      await onPostsChanged();
      setEditingDraft(data.post);
      setEditorMode('edit');
      setBodyEditorMode('visual');
      setVisualSyncTick((t) => t + 1);
      setShowSchedulePicker(false);
      setScheduleDateTime('');
      setActiveTab('drafts');
      setStatusNotice({
        type: 'success',
        message: `Generated "${data.post.title}" (${data.post.category}). Edit, preview, upload a cover image, schedule, or publish below.`,
      });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Article generation failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegenerateDraft = async () => {
    if (!editingDraft || isRegenerating) return;
    const targetTitle = (editingDraft.customTopic || editingDraft.title || customTitle).trim();
    if (!targetTitle) return;
    setIsRegenerating(true);
    setStatusNotice({ type: 'info', message: `Regenerating a fresh version for "${targetTitle}"...` });

    try {
      const payload = buildGenerationPayload(targetTitle, 1);
      const res = await fetchAdminApi('/api/admin/blog/generate-single', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          saveAsDraft: true,
        }),
      }, 60000);
      const data = await readJsonSafe(res);
      if (!res.ok || !data.success || !data.post) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to regenerate article'));
      }
      await onPostsChanged();
      setEditingDraft(data.post);
      setEditorMode('edit');
      setBodyEditorMode('visual');
      setVisualSyncTick((t) => t + 1);
      setStatusNotice({
        type: 'success',
        message: `Regenerated fresh draft "${data.post.title}" (${data.post.category}).`,
      });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to regenerate article' });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleFeaturedImageUpload = async (file: File) => {
    if (!editingDraft || !file) return;
    if (!file.type.startsWith('image/')) {
      setStatusNotice({ type: 'error', message: 'Please select a valid image file (JPG, PNG, or WebP).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusNotice({ type: 'error', message: 'Image must be 5 MB or smaller.' });
      return;
    }
    setIsUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read image file'));
        reader.readAsDataURL(file);
      });
      const res = await fetchAdminApi('/api/upload', {
        method: 'POST',
        body: JSON.stringify({
          name: file.name,
          type: file.type,
          content: dataUrl,
          folder: 'uploads',
        }),
      });
      const data = await readJsonSafe(res);
      const uploadedUrl = data?.relativeUrl || data?.url || data?.servePath || data?.path || '';
      if (!res.ok || !uploadedUrl) {
        throw new Error(formatStudioErrorMessage(res, data, 'Image upload failed'));
      }
      setEditingDraft({ ...editingDraft, imageUrl: uploadedUrl, featuredImage: uploadedUrl });
      setStatusNotice({ type: 'success', message: 'Featured image uploaded and attached to this draft.' });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to upload featured image' });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleScheduleDraft = async (post: BlogPost) => {
    if (!scheduleDateTime) {
      setStatusNotice({ type: 'error', message: 'Please pick a future date and time (WAT / UTC+1) to schedule this post.' });
      return;
    }
    const iso = parseWatDateTimeToIso(scheduleDateTime);
    if (!iso || new Date(iso).getTime() <= Date.now()) {
      setStatusNotice({ type: 'error', message: 'Scheduled publish time (WAT / UTC+1) must be in the future.' });
      return;
    }
    setIsPublishingId(post.id);
    try {
      const res = await fetchAdminApi('/api/blog/save-post', {
        method: 'POST',
        body: JSON.stringify({
          ...post,
          featuredImage: post.featuredImage || post.imageUrl,
          imageUrl: post.imageUrl || post.featuredImage,
          status: 'scheduled',
          published: false,
          scheduledAt: iso,
          publishedAt: iso,
          updatedAt: new Date().toISOString(),
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to schedule post'));
      }
      setEditingDraft(null);
      setShowSchedulePicker(false);
      setScheduleDateTime('');
      setStatusNotice({
        type: 'success',
        message: `Scheduled "${post.title}" for publication on ${formatWatDateTime(iso)}.`,
      });
      emitBlogPostsUpdated({ action: 'schedule', postId: post.id, scheduledAt: iso });
      await onPostsChanged();
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to schedule post' });
    } finally {
      setIsPublishingId(null);
    }
  };

  const handleStartGeneration = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStatusNotice(null);

    const payload = buildGenerationPayload();

    try {
      if (effectiveCount === 1) {
        setStatusNotice({ type: 'info', message: 'Generating fact-checked article with AI...' });
        const res = await fetchAdminApi('/api/admin/blog/generate-single', {
          method: 'POST',
          body: JSON.stringify(payload),
        }, 60000);
        const data = await readJsonSafe(res);
        if (!res.ok || !data.success || !data.post) {
          throw new Error(formatStudioErrorMessage(res, data, 'Failed to generate post'));
        }
        await onPostsChanged();
        setEditingDraft(data.post);
        setEditorMode('edit');
        setShowSchedulePicker(false);
        setActiveTab('drafts');
        setStatusNotice({
          type: 'success',
          message: `Generated draft "${data.post.title}" (${data.post.category}). Review and edit below before publishing.`,
        });
      } else {
        const res = await fetchAdminApi('/api/admin/blog/jobs/start', {
          method: 'POST',
          body: JSON.stringify(payload),
        }, 60000);
        const data = await readJsonSafe(res);
        if (!res.ok || !data.success || !data.job) {
          throw new Error(formatStudioErrorMessage(res, data, 'Failed to start AI generation job'));
        }
        setActiveJob(data.job);
        setShowTerminalLogs(true);
        setStatusNotice({
          type: 'info',
          message: `Background AI generation started for ${data.job.total} articles (${saveAsDraft ? 'Saved as Drafts for Review' : 'Auto-Publish'}).`,
        });
        if (data.job.status === 'completed') {
          await onPostsChanged();
        }
      }
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'AI generation failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJobAction = async (action: 'cancel' | 'resume' | 'retry-failed') => {
    if (!activeJob) return;
    try {
      const res = await fetchAdminApi(`/api/admin/blog/jobs/${encodeURIComponent(activeJob.jobId)}/${action}`, {
        method: 'POST',
      });
      const data = await readJsonSafe(res);
      if (!res.ok) {
        throw new Error(formatStudioErrorMessage(res, data, `Failed to ${action} job`));
      }
      if (data?.success && data.job) {
        setActiveJob(data.job);
      }
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || `Failed to ${action} job` });
    }
  };

  const handlePublishDraft = async (post: BlogPost) => {
    setIsPublishingId(post.id);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(post.id)}/publish`, {
        method: 'POST',
        body: JSON.stringify({
          title: post.title,
          slug: post.slug,
          category: post.category,
          summary: post.summary,
          excerpt: post.excerpt || post.summary,
          content: post.content,
          imageUrl: post.imageUrl || post.featuredImage,
          featuredImage: post.featuredImage || post.imageUrl,
          tags: post.tags,
          metaTitle: post.metaTitle,
          metaDescription: post.metaDescription,
          seoKeywords: post.seoKeywords,
          featuredImageSuggestion: post.featuredImageSuggestion,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data.success) {
        throw new Error(formatStudioErrorMessage(res, data, 'Publish failed'));
      }
      if (editingDraft?.id === post.id) {
        setEditingDraft(null);
      }
      setStatusNotice({ type: 'success', message: `Published "${post.title}" to the live website!` });
      emitBlogPostsUpdated({ action: 'publish', postId: post.id });
      await onPostsChanged();
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to publish draft' });
    } finally {
      setIsPublishingId(null);
    }
  };

  const handleSaveDraftEdits = async (post: BlogPost, publishAfterSave: boolean = false) => {
    setIsPublishingId(post.id);
    try {
      if (publishAfterSave) {
        await handlePublishDraft(post);
        return;
      }
      const res = await fetchAdminApi('/api/blog/save-post', {
        method: 'POST',
        body: JSON.stringify({
          ...post,
          status: 'draft',
          published: false,
          updatedAt: new Date().toISOString(),
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to save draft changes'));
      }
      setEditingDraft(null);
      setStatusNotice({ type: 'success', message: `Saved draft changes for "${post.title}".` });
      emitBlogPostsUpdated({ action: 'save-draft', postId: post.id });
      await onPostsChanged();
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to save draft' });
    } finally {
      setIsPublishingId(null);
    }
  };

  const handleBulkPublishDrafts = async () => {
    if (selectedDraftIds.size === 0) return;
    setIsBulkPublishing(true);
    let published = 0;
    try {
      for (const id of Array.from(selectedDraftIds)) {
        const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(String(id))}/publish`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        if (res.ok) {
          published++;
        } else if (res.status === 401 || res.status === 403) {
          const data = await readJsonSafe(res);
          throw new Error(formatStudioErrorMessage(res, data, 'Unauthorized administrator access required.'));
        }
      }
      setSelectedDraftIds(new Set());
      setStatusNotice({ type: 'success', message: `Approved & published ${published} draft article(s).` });
      emitBlogPostsUpdated({ action: 'bulk-publish', count: published });
      await onPostsChanged();
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Bulk publish error' });
    } finally {
      setIsBulkPublishing(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!deleteConfirmPost) return;
    const { post, permanent } = deleteConfirmPost;
    setIsDeletingId(post.id);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(post.id)}`, {
        method: 'DELETE',
        body: JSON.stringify({
          permanent,
          associatedIds: [post.id, post.slug, post.bloggerId].filter(Boolean),
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to delete post'));
      }
      setSelectedDraftIds((prev) => {
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
      if (editingDraft?.id === post.id) {
        setEditingDraft(null);
      }
      setDeleteConfirmPost(null);
      emitBlogPostsUpdated({ action: 'delete', postId: post.id });
      await onPostsChanged();
      setStatusNotice({
        type: 'success',
        message: permanent ? 'Post deleted permanently.' : 'Post deleted successfully.',
      });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Could not delete this post. Please try again.' });
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleUnpublishPost = async (post: BlogPost) => {
    setIsActioningId(post.id);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(post.id)}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to unpublish post'));
      }
      emitBlogPostsUpdated({ action: 'unpublish', postId: post.id });
      await onPostsChanged();
      setStatusNotice({ type: 'success', message: `Unpublished "${post.title}". It is now saved as a draft.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to unpublish post' });
    } finally {
      setIsActioningId(null);
    }
  };

  const handleCancelSchedulePost = async (post: BlogPost) => {
    setIsActioningId(post.id);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(post.id)}/cancel-schedule`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to cancel scheduled post'));
      }
      emitBlogPostsUpdated({ action: 'cancel-schedule', postId: post.id });
      await onPostsChanged();
      setStatusNotice({ type: 'success', message: `Cancelled schedule for "${post.title}". Moved back to drafts.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to cancel schedule' });
    } finally {
      setIsActioningId(null);
    }
  };

  const handleRestorePost = async (post: BlogPost) => {
    setIsActioningId(post.id);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/posts/${encodeURIComponent(post.id)}/restore`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || data?.success === false) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to restore post'));
      }
      emitBlogPostsUpdated({ action: 'restore', postId: post.id });
      await onPostsChanged();
      setStatusNotice({ type: 'success', message: `Restored "${post.title}" from trash.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to restore post' });
    } finally {
      setIsActioningId(null);
    }
  };

  const handleAutoDetectDraftCategory = async () => {
    if (!editingDraft) return;
    setIsDetectingCat(true);
    try {
      const res = await fetchAdminApi('/api/admin/blog/classify-category', {
        method: 'POST',
        body: JSON.stringify({
          title: editingDraft.title,
          content: editingDraft.content,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) {
        setStatusNotice({ type: 'error', message: formatStudioErrorMessage(res, data, 'Category detection failed') });
        return;
      }
      if (data?.success && data.category) {
        setEditingDraft({ ...editingDraft, category: data.category });
        setStatusNotice({
          type: 'info',
          message: `AI detected category: ${data.category} (${Math.round((data.confidence || 0.7) * 100)}% confidence — ${data.reason || ''}).`,
        });
      }
    } catch {
      // ignore
    } finally {
      setIsDetectingCat(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setIsCategorySaving(true);
    try {
      const res = await fetchAdminApi('/api/admin/blog/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim(),
          keywords: newCatKeywords.split(',').map((k) => k.trim()).filter(Boolean),
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data.success) throw new Error(formatStudioErrorMessage(res, data, 'Failed to add category'));
      setCategories(data.categories || []);
      setNewCatName('');
      setNewCatDesc('');
      setNewCatKeywords('');
      setStatusNotice({ type: 'success', message: `Category "${newCatName.trim()}" saved.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Could not create category' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  const handleSaveCategoryEdit = async (id: string) => {
    if (!editCatName.trim()) return;
    setIsCategorySaving(true);
    try {
      const res = await fetchAdminApi(`/api/admin/blog/categories/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editCatName.trim(),
          description: editCatDesc.trim(),
          keywords: editCatKeywords.split(',').map((k) => k.trim()).filter(Boolean),
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data.success) throw new Error(formatStudioErrorMessage(res, data, 'Failed to update category'));
      setCategories(data.categories || []);
      setEditingCatId(null);
      await onPostsChanged();
      setStatusNotice({ type: 'success', message: `Category updated cleanly.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Update failed' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  const handleDeleteCategory = async (cat: BlogCategory) => {
    if (!confirm(`Delete category "${cat.name}"? Existing articles will be safely reassigned to "General News".`)) return;
    try {
      const res = await fetchAdminApi(`/api/admin/blog/categories/${encodeURIComponent(cat.id)}?reassignTo=General%20News`, {
        method: 'DELETE',
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data?.success) {
        throw new Error(formatStudioErrorMessage(res, data, 'Failed to delete category'));
      }
      setCategories(data.categories || []);
      await onPostsChanged();
      setStatusNotice({ type: 'success', message: `Deleted category "${cat.name}". Affected articles reassigned.` });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Failed to delete category' });
    }
  };

  const handleBulkReassignCategory = async () => {
    if (!reassignFromCat || !reassignToCat || reassignFromCat === reassignToCat) return;
    const matchingIds = posts
      .filter((p) => String(p.category || '').toLowerCase() === reassignFromCat.toLowerCase())
      .map((p) => p.id);
    if (matchingIds.length === 0) {
      setStatusNotice({ type: 'info', message: `No articles currently assigned to "${reassignFromCat}".` });
      return;
    }
    setIsCategorySaving(true);
    try {
      const res = await fetchAdminApi('/api/admin/blog/posts/reassign-category', {
        method: 'POST',
        body: JSON.stringify({ postIds: matchingIds, category: reassignToCat }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data?.success) {
        throw new Error(formatStudioErrorMessage(res, data, 'Reassignment failed'));
      }
      await onPostsChanged();
      await loadCategories();
      setStatusNotice({
        type: 'success',
        message: `Reassigned ${data.updatedCount || matchingIds.length} article(s) from "${reassignFromCat}" to "${reassignToCat}".`,
      });
    } catch (err: any) {
      setStatusNotice({ type: 'error', message: err?.message || 'Reassignment failed' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-slate-100">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-950/90 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 to-indigo-600 flex items-center justify-center shadow-lg shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                AI Blog Automation Studio
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                AdSense-compliant, fact-checked AI generation • Draft review workflow • Category manager
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-3 bg-slate-950/50 border-b border-slate-800 shrink-0 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('generator')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'generator'
                ? 'bg-rose-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>AI Generator &amp; Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('drafts')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'drafts'
                ? 'bg-rose-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <FileEdit className="w-3.5 h-3.5" />
            <span>Review &amp; Publish Drafts</span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px]">
              {statusCounts.pendingTotal}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'categories'
                ? 'bg-rose-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Categories Manager</span>
            <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono text-[10px]">
              {allCategoryNames.length}
            </span>
          </button>
        </div>

        {/* Status Toast */}
        {statusNotice && (
          <div
            className={`mx-5 mt-3 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-3 border shrink-0 ${
              statusNotice.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
                : statusNotice.type === 'error'
                ? 'bg-rose-950/60 border-rose-500/30 text-rose-300'
                : 'bg-indigo-950/60 border-indigo-500/30 text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : statusNotice.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" />
              )}
              <span>{statusNotice.message}</span>
            </div>
            <button type="button" onClick={() => setStatusNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable Workspace Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* ============================================================== */}
          {/* TAB 1: AI GENERATOR & SETTINGS */}
          {/* ============================================================== */}
          {activeTab === 'generator' && (
            <div className="space-y-5">
              {/* Prominent Custom Article Title Generator */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950/35 to-slate-950 border border-indigo-500/40 space-y-3 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="custom-blog-title-input"
                    className="block text-sm font-bold text-white flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Enter Your Desired Blog Title or Topic</span>
                  </label>
                  {liveDetectedCategory && autoDetectCategory && (
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200">
                      Auto-Category: <strong>{liveDetectedCategory.category}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="custom-blog-title-input"
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customTitle.trim()) {
                        e.preventDefault();
                        handleGenerateCustomArticle();
                      }
                    }}
                    placeholder="e.g. Happy New Year 2027, Benefits of Technology, Latest Education News..."
                    className="flex-1 px-4 py-3 rounded-xl bg-slate-900/95 border border-slate-700 focus:border-rose-500 text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/25"
                  />
                  <button
                    type="button"
                    id="generate-custom-article-btn"
                    disabled={isSubmitting || !customTitle.trim()}
                    onClick={() => handleGenerateCustomArticle()}
                    className="px-5 py-3 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 transition"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>{isSubmitting ? 'Generating...' : 'Generate Article'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="mr-1 font-medium text-slate-500">Try:</span>
                  {EXAMPLE_CUSTOM_TITLES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setCustomTitle(sample)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 transition cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">
                  Writes a complete, original article strictly about the title you enter—including introduction, headings, SEO metadata, slug, tags, featured image suggestion, and accurate category detection.
                </p>
              </div>

              {/* Post Count Presets */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                  1. Number of Articles to Generate (Bulk Queue)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 10, 20, 30].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setIsCustomCount(false);
                        setPostCount(num);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        !isCustomCount && postCount === num
                          ? 'bg-rose-600 border-rose-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      Generate {num} {num === 1 ? 'Post' : 'Posts'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsCustomCount(true)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      isCustomCount
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    Custom Number
                  </button>

                  {isCustomCount && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={customCountInput}
                        onChange={(e) => setCustomCountInput(e.target.value)}
                        className="w-24 px-3 py-2 rounded-xl bg-slate-900 border border-indigo-500 text-xs font-mono text-white focus:outline-none"
                        placeholder="1-100"
                      />
                      <span className="text-[11px] text-slate-400">posts (max 100)</span>
                    </div>
                  )}
                </div>
              </div>

              {/* AI Settings Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                {/* Category Detection */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 flex items-center justify-between">
                    <span>Category Assignment</span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-indigo-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoDetectCategory}
                        onChange={(e) => setAutoDetectCategory(e.target.checked)}
                        className="rounded text-rose-600"
                      />
                      <span>Auto-Detect by AI</span>
                    </label>
                  </label>
                  <select
                    disabled={autoDetectCategory}
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white disabled:opacity-50"
                  >
                    {allCategoryNames.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Language */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                  >
                    <option value="English">English (International)</option>
                    <option value="English (Nigerian Editorial)">English (Nigerian Editorial)</option>
                    <option value="French">French</option>
                    <option value="Spanish">Spanish</option>
                    <option value="Portuguese">Portuguese</option>
                    <option value="Arabic">Arabic</option>
                  </select>
                </div>

                {/* Length & Custom Words */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">Article Length</label>
                  <div className="flex gap-2">
                    <select
                      value={lengthMode}
                      onChange={(e) => setLengthMode(e.target.value as any)}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                    >
                      <option value="short">Short (450–650 words)</option>
                      <option value="medium">Medium (800–1,150 words)</option>
                      <option value="long">Long-Form (1,300–1,700 words)</option>
                    </select>
                    <input
                      type="number"
                      min={250}
                      max={4000}
                      value={customWordCount}
                      onChange={(e) => setCustomWordCount(e.target.value)}
                      placeholder="Words"
                      className="w-20 px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                      title="Optional exact target word count"
                    />
                  </div>
                </div>

                {/* Writing Style */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">Writing Style / Tone</label>
                  <select
                    value={writingStyle}
                    onChange={(e) => setWritingStyle(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                  >
                    <option value="journalistic">Journalistic &amp; Editorial</option>
                    <option value="tutorial">Step-by-Step Practical Guide</option>
                    <option value="analytical">Deep-Dive Analytical</option>
                    <option value="newsroom">Newsroom Dispatch</option>
                    <option value="conversational">Reader-Friendly Conversational</option>
                  </select>
                </div>

                {/* Target Audience */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">Target Audience</label>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                    placeholder="e.g. Developers, students, Nigerian SMEs"
                  />
                </div>

                {/* SEO Level */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">SEO Optimization Level</label>
                  <select
                    value={seoLevel}
                    onChange={(e) => setSeoLevel(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                  >
                    <option value="standard">Standard SEO</option>
                    <option value="advanced">Advanced (Meta + Slugs + Keywords)</option>
                    <option value="maximum">Maximum Search Intent Coverage</option>
                  </select>
                </div>
              </div>

              {/* Topics & Editorial Prompt */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">
                    Optional Topic Queue (one topic per line; AI auto-curates remaining)
                  </label>
                  <textarea
                    rows={4}
                    value={topicsText}
                    onChange={(e) => setTopicsText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                    placeholder="Leave blank for automatic diverse category topics, or list topics line-by-line..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-300 block">
                    Additional Editorial Guidelines (Optional)
                  </label>
                  <textarea
                    rows={4}
                    value={customInstruction}
                    onChange={(e) => setCustomInstruction(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                    placeholder="E.g. Include practical steps for Nigerian small businesses, keep headings concise..."
                  />
                </div>
              </div>

              {/* Draft & AdSense Compliance Box + Action Button */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <label className="flex items-center gap-2 font-bold text-emerald-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAsDraft}
                      onChange={(e) => setSaveAsDraft(e.target.checked)}
                      className="rounded text-rose-600"
                    />
                    <ShieldCheck className="w-4 h-4" />
                    <span>Save generated articles as Drafts for admin review (Recommended)</span>
                  </label>
                  <p className="text-[11px] text-slate-400 pl-6">
                    Fact-checked editorial mode: avoids duplicate slugs/titles, never fabricates quotes or stats, and initializes genuine views at 0.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleStartGeneration}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>
                    {isSubmitting
                      ? 'Starting AI Generator...'
                      : `Generate ${effectiveCount} ${effectiveCount === 1 ? 'Article' : 'Articles'}`}
                  </span>
                </button>
              </div>

              {/* Active Background Generation Progress */}
              {activeJob && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-indigo-500/30 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {activeJob.status === 'running' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      ) : activeJob.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-400" />
                      )}
                      <div>
                        <p className="font-bold text-white">
                          Background Queue ({activeJob.completed}/{activeJob.total} completed • {activeJob.failed} failed)
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          Status: {activeJob.status.toUpperCase()} • {activeJob.currentTitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeJob.status === 'running' ? (
                        <button
                          type="button"
                          onClick={() => handleJobAction('cancel')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <StopCircle className="w-3.5 h-3.5" />
                          <span>Pause/Cancel</span>
                        </button>
                      ) : activeJob.status !== 'completed' ? (
                        <button
                          type="button"
                          onClick={() => handleJobAction('resume')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      ) : null}

                      {activeJob.failed > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJobAction('retry-failed')}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retry Failed</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowTerminalLogs((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Logs ({activeJob.logs?.length || 0})</span>
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 via-indigo-500 to-emerald-500 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((activeJob.completed / Math.max(1, activeJob.total)) * 100))}%`,
                      }}
                    />
                  </div>

                  {showTerminalLogs && activeJob.logs && activeJob.logs.length > 0 && (
                    <div className="max-h-40 overflow-y-auto p-3 rounded-xl bg-slate-900 border border-slate-800 font-mono text-[11px] space-y-1">
                      {activeJob.logs.slice(-40).map((log) => (
                        <div
                          key={log.id}
                          className={
                            log.type === 'success'
                              ? 'text-emerald-400'
                              : log.type === 'error'
                              ? 'text-rose-400'
                              : log.type === 'warn'
                              ? 'text-amber-400'
                              : 'text-slate-300'
                          }
                        >
                          [{new Date(log.timestamp).toLocaleTimeString()}] {log.message}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: REVIEW & PUBLISH DRAFTS */}
          {/* ============================================================== */}
          {activeTab === 'drafts' && (
            <div className="space-y-4 text-xs">
              {editingDraft ? (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <FileEdit className="w-4 h-4 text-amber-400" />
                      <h3 className="font-bold text-white text-sm">
                        Review &amp; Edit Draft Before Publication
                      </h3>
                      {editingDraft.status === 'scheduled' && (
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold">
                          SCHEDULED
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isRegenerating}
                        onClick={handleRegenerateDraft}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-200 hover:bg-indigo-600/30 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                        <span>{isRegenerating ? 'Regenerating...' : 'Regenerate Article'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorMode(editorMode === 'preview' ? 'edit' : 'preview')}
                        className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                          editorMode === 'preview'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{editorMode === 'preview' ? 'Back to Editor' : 'Preview'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDraft(null);
                          setEditorMode('edit');
                          setShowSchedulePicker(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                      >
                        Back to Drafts
                      </button>
                    </div>
                  </div>

                  {editorMode === 'preview' ? (
                    <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
                      {(editingDraft.featuredImage || editingDraft.imageUrl) && (
                        <div className="relative w-full bg-slate-950 flex items-center justify-center">
                          <img
                            src={editingDraft.featuredImage || editingDraft.imageUrl}
                            alt={editingDraft.title}
                            className="w-full h-auto max-h-[460px] object-contain object-center block"
                          />
                        </div>
                      )}
                      <div className="p-5 sm:p-7 space-y-4 max-w-3xl mx-auto">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold">
                            {editingDraft.category || 'General News'}
                          </span>
                          <span className="text-slate-400 font-mono">
                            {editingDraft.readingTime || '4 min read'}
                          </span>
                          <span className="text-slate-500">
                            /{editingDraft.slug}
                          </span>
                        </div>
                        <h1 className="text-xl sm:text-3xl font-display font-bold text-white leading-tight">
                          {editingDraft.title}
                        </h1>
                        {editingDraft.summary && (
                          <p className="text-sm text-slate-300 leading-relaxed border-l-2 border-rose-500 pl-3">
                            {editingDraft.summary}
                          </p>
                        )}
                        <div
                          className="prose prose-invert max-w-none text-sm leading-relaxed text-slate-200 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-indigo-200 [&_h3]:mt-4 [&_h3]:mb-1 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_blockquote]:border-l-2 [&_blockquote]:border-amber-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-300"
                          dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(editingDraft.content || '') }}
                        />
                        {Array.isArray(editingDraft.tags) && editingDraft.tags.length > 0 && (
                          <div className="pt-4 border-t border-slate-800 flex flex-wrap gap-1.5">
                            {editingDraft.tags.map((tag) => (
                              <span key={tag} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="font-bold text-slate-300">Title</label>
                          <input
                            type="text"
                            value={editingDraft.title}
                            onChange={(e) => setEditingDraft({ ...editingDraft, title: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-bold text-slate-300 flex items-center justify-between">
                            <span>URL Slug</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingDraft({
                                  ...editingDraft,
                                  slug: generateSeoSlug(editingDraft.title || 'article'),
                                })
                              }
                              className="text-[11px] text-indigo-400 hover:underline cursor-pointer"
                            >
                              Regenerate from title
                            </button>
                          </label>
                          <input
                            type="text"
                            value={editingDraft.slug}
                            onChange={(e) => setEditingDraft({ ...editingDraft, slug: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-rose-300 font-mono"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-300 flex items-center justify-between">
                            <span>Category</span>
                            <button
                              type="button"
                              onClick={handleAutoDetectDraftCategory}
                              disabled={isDetectingCat}
                              className="text-[11px] text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Wand2 className="w-3 h-3" />
                              <span>{isDetectingCat ? 'Detecting...' : 'AI Detect Category'}</span>
                            </button>
                          </label>
                          <select
                            value={editingDraft.category || 'General News'}
                            onChange={(e) => setEditingDraft({ ...editingDraft, category: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                          >
                            {allCategoryNames.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-300">SEO Keywords &amp; Tags</label>
                          <input
                            type="text"
                            value={editingDraft.seoKeywords || (editingDraft.tags || []).join(', ')}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const tags = raw.split(',').map((t) => t.trim()).filter(Boolean);
                              setEditingDraft({ ...editingDraft, seoKeywords: raw, tags });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-300 flex items-center justify-between">
                            <span>SEO Meta Title</span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {(editingDraft.metaTitle || editingDraft.title || '').length} chars
                            </span>
                          </label>
                          <input
                            type="text"
                            value={editingDraft.metaTitle || editingDraft.title}
                            onChange={(e) => setEditingDraft({ ...editingDraft, metaTitle: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-300 flex items-center justify-between">
                            <span>SEO Meta Description</span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {(editingDraft.metaDescription || editingDraft.summary || '').length}/160
                            </span>
                          </label>
                          <input
                            type="text"
                            value={editingDraft.metaDescription || editingDraft.summary || ''}
                            onChange={(e) => setEditingDraft({ ...editingDraft, metaDescription: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                      </div>

                      {/* Featured Image Upload & Full Uncropped Preview */}
                      <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="font-bold text-slate-200 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-rose-400" />
                            <span>Featured Image</span>
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              ref={featuredFileInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={isUploadingImage}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleFeaturedImageUpload(file);
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              disabled={isUploadingImage}
                              onClick={() => featuredFileInputRef.current?.click()}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isUploadingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                              <span>
                                {isUploadingImage
                                  ? 'Uploading...'
                                  : (editingDraft.featuredImage || editingDraft.imageUrl)
                                  ? 'Replace Image'
                                  : 'Upload Image'}
                              </span>
                            </button>
                            {(editingDraft.featuredImage || editingDraft.imageUrl) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setLightboxImageUrl(editingDraft.featuredImage || editingDraft.imageUrl || null)}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Maximize2 className="w-3.5 h-3.5" />
                                  <span>View Full Size</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDraft({
                                      ...editingDraft,
                                      imageUrl: '',
                                      featuredImage: '',
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove Image</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Full uncropped responsive image container */}
                        <div className="w-full rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center p-2">
                          {(editingDraft.featuredImage || editingDraft.imageUrl) ? (
                            <button
                              type="button"
                              onClick={() => setLightboxImageUrl(editingDraft.featuredImage || editingDraft.imageUrl || null)}
                              title="Click to enlarge"
                              className="w-full flex items-center justify-center cursor-zoom-in"
                            >
                              <img
                                src={editingDraft.featuredImage || editingDraft.imageUrl}
                                alt={editingDraft.title}
                                className="w-full h-auto max-h-[420px] object-contain object-center rounded-lg block"
                              />
                            </button>
                          ) : (
                            <div className="py-10 flex flex-col items-center justify-center gap-1.5 text-slate-500">
                              <ImageIcon className="w-7 h-7 opacity-60" />
                              <span>No featured image attached</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 min-w-0">
                          <input
                            type="text"
                            value={editingDraft.featuredImage || editingDraft.imageUrl || ''}
                            onChange={(e) =>
                              setEditingDraft({
                                ...editingDraft,
                                imageUrl: e.target.value,
                                featuredImage: e.target.value,
                              })
                            }
                            placeholder="Image URL or /api/uploads/..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-[11px]"
                          />
                          {editingDraft.featuredImageSuggestion && (
                            <p className="text-[11px] text-indigo-200/90 bg-indigo-950/40 border border-indigo-500/20 rounded-lg px-2.5 py-1.5">
                              <strong>Suggested Cover Idea:</strong> {editingDraft.featuredImageSuggestion}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {CURATED_EDITORIAL_IMAGES.map((img) => {
                              const selected = (editingDraft.featuredImage || editingDraft.imageUrl) === img.url;
                              return (
                                <button
                                  key={img.url}
                                  type="button"
                                  onClick={() =>
                                    setEditingDraft({
                                      ...editingDraft,
                                      imageUrl: img.url,
                                      featuredImage: img.url,
                                    })
                                  }
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                    selected
                                      ? 'bg-rose-600/25 border-rose-500 text-rose-200'
                                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {img.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-slate-300">Excerpt / Summary</label>
                        <textarea
                          rows={2}
                          value={editingDraft.summary || ''}
                          onChange={(e) => setEditingDraft({ ...editingDraft, summary: e.target.value, excerpt: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="font-bold text-slate-300">
                            Article Body
                          </label>
                          <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setBodyEditorMode('visual');
                                setVisualSyncTick((t) => t + 1);
                              }}
                              className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer ${
                                bodyEditorMode === 'visual'
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Visual
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowLinkInput(false);
                                setBodyEditorMode('html');
                              }}
                              className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 transition cursor-pointer ${
                                bodyEditorMode === 'html'
                                  ? 'bg-slate-700 text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <Code className="w-3 h-3" />
                              <span>HTML</span>
                            </button>
                          </div>
                        </div>

                        {bodyEditorMode === 'visual' ? (
                          <div className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden focus-within:border-rose-500/60">
                            {/* Formatting Toolbar */}
                            <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-slate-950/90 border-b border-slate-800">
                              <button
                                type="button"
                                title="Bold"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('bold')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <Bold className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Italic"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('italic')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <Italic className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Underline"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('underline')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <Underline className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-px h-4 bg-slate-800 mx-0.5" />
                              <button
                                type="button"
                                title="Heading 2"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('formatBlock', 'H2')}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                H2
                              </button>
                              <button
                                type="button"
                                title="Heading 3"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('formatBlock', 'H3')}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                H3
                              </button>
                              <button
                                type="button"
                                title="Paragraph"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('formatBlock', 'P')}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                P
                              </button>
                              <span className="w-px h-4 bg-slate-800 mx-0.5" />
                              <button
                                type="button"
                                title="Bullet List"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('insertUnorderedList')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <List className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Numbered List"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('insertOrderedList')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <ListOrdered className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Blockquote"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('formatBlock', 'BLOCKQUOTE')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <Quote className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Insert Link"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={openInlineLinkBar}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <LinkIcon className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Clear Formatting"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => execVisualFormat('removeFormat')}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <RemoveFormatting className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {showLinkInput && (
                              <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-950 border-b border-slate-800">
                                <input
                                  type="url"
                                  value={linkUrlInput}
                                  onChange={(e) => setLinkUrlInput(e.target.value)}
                                  placeholder="https://example.com"
                                  className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      applyInlineLink();
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={applyInlineLink}
                                  className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Apply Link
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShowLinkInput(false)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}

                            {/* Editable Formatted Surface */}
                            <div
                              ref={visualEditorRef}
                              contentEditable
                              suppressContentEditableWarning
                              aria-label="Article Body Editor"
                              onInput={(e) => {
                                const nextHtml = e.currentTarget.innerHTML;
                                setEditingDraft((prev) => (prev ? { ...prev, content: nextHtml } : prev));
                              }}
                              onPaste={(e) => {
                                e.preventDefault();
                                const htmlData = e.clipboardData.getData('text/html');
                                const textData = e.clipboardData.getData('text/plain');
                                if (htmlData) {
                                  document.execCommand('insertHTML', false, sanitizePreviewHtml(htmlData));
                                } else {
                                  document.execCommand('insertText', false, textData);
                                }
                                if (visualEditorRef.current) {
                                  const nextHtml = visualEditorRef.current.innerHTML;
                                  setEditingDraft((prev) => (prev ? { ...prev, content: nextHtml } : prev));
                                }
                              }}
                              className="min-h-[280px] max-h-[520px] overflow-y-auto px-4 py-3.5 text-sm leading-relaxed text-slate-100 outline-none [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-indigo-200 [&_h3]:mt-4 [&_h3]:mb-1 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_strong]:font-bold [&_strong]:text-white [&_blockquote]:border-l-2 [&_blockquote]:border-amber-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-300 [&_blockquote]:my-3 [&_a]:text-sky-400 [&_a]:underline"
                            />
                          </div>
                        ) : (
                          <textarea
                            rows={12}
                            value={editingDraft.content || ''}
                            onChange={(e) => setEditingDraft({ ...editingDraft, content: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-indigo-200 font-mono text-xs"
                          />
                        )}
                      </div>
                    </>
                  )}

                  {/* Inline Schedule Picker */}
                  {showSchedulePicker && (
                    <div className="p-3 rounded-xl bg-sky-950/30 border border-sky-500/30 flex flex-wrap items-center gap-3">
                      <Calendar className="w-4 h-4 text-sky-400 shrink-0" />
                      <label className="font-bold text-sky-200">Publish Date &amp; Time (WAT / UTC+1):</label>
                      <input
                        type="datetime-local"
                        value={scheduleDateTime}
                        onChange={(e) => setScheduleDateTime(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                      <button
                        type="button"
                        disabled={isPublishingId === editingDraft.id || !scheduleDateTime}
                        onClick={() => handleScheduleDraft(editingDraft)}
                        className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                      >
                        Confirm Schedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSchedulePicker(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={isPublishingId === editingDraft.id}
                      onClick={() => handleSaveDraftEdits(editingDraft, false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSchedulePicker((prev) => !prev)}
                      className="px-4 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-200 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPublishingId === editingDraft.id}
                      onClick={() => handleSaveDraftEdits(editingDraft, true)}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Now</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Draft Filter & Bulk Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={draftSearch}
                          onChange={(e) => setDraftSearch(e.target.value)}
                          placeholder="Search drafts..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                        />
                      </div>
                      <select
                        value={draftStatusFilter}
                        onChange={(e) => setDraftStatusFilter(e.target.value as 'all' | 'draft' | 'scheduled' | 'published' | 'deleted')}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      >
                        <option value="all">Drafts &amp; Scheduled ({statusCounts.pendingTotal})</option>
                        <option value="draft">Drafts Only ({statusCounts.drafts})</option>
                        <option value="scheduled">Scheduled Only ({statusCounts.scheduled})</option>
                        <option value="published">Published Posts ({statusCounts.published})</option>
                        <option value="deleted">Trash / Deleted ({statusCounts.deleted})</option>
                      </select>
                      <select
                        value={draftCategoryFilter}
                        onChange={(e) => setDraftCategoryFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      >
                        <option value="all">All Categories</option>
                        {allCategoryNames.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedDraftIds.size > 0 && draftStatusFilter !== 'published' && draftStatusFilter !== 'deleted' && (
                      <button
                        type="button"
                        disabled={isBulkPublishing}
                        onClick={handleBulkPublishDrafts}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isBulkPublishing ? 'Publishing...' : `Approve & Publish Selected (${selectedDraftIds.size})`}
                        </span>
                      </button>
                    )}
                  </div>

                  {draftPosts.length === 0 ? (
                    <div className="p-10 text-center rounded-2xl bg-slate-950 border border-slate-800 text-slate-400">
                      {draftStatusFilter === 'deleted'
                        ? 'Trash is empty. Deleted posts appear here so you can restore them.'
                        : draftStatusFilter === 'published'
                        ? 'No published posts match your filters.'
                        : 'No draft articles found. Generate articles in the AI Generator tab to review them here.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {draftPosts.map((post) => {
                        const checked = selectedDraftIds.has(post.id);
                        const isDeleted = post.status === 'deleted';
                        const isScheduled = post.status === 'scheduled';
                        const isDraft = !isDeleted && !isScheduled && (post.status === 'draft' || post.published === false);
                        const isPublished = !isDeleted && !isScheduled && !isDraft;
                        const coverImg = post.featuredImage || post.imageUrl || '';

                        return (
                          <div
                            key={post.id}
                            className="p-3.5 sm:p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col gap-3"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedDraftIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(post.id)) next.delete(post.id);
                                    else next.add(post.id);
                                    return next;
                                  });
                                }}
                                className="mt-1 rounded text-rose-600 cursor-pointer shrink-0"
                              />
                              {coverImg && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxImageUrl(coverImg)}
                                  title="View full image"
                                  className="w-20 h-16 sm:w-24 sm:h-20 rounded-xl bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center p-0.5 cursor-zoom-in"
                                >
                                  <img
                                    src={coverImg}
                                    alt={post.title}
                                    className="w-full h-full object-contain object-center"
                                  />
                                </button>
                              )}
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                  {isDeleted ? (
                                    <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px] font-bold uppercase">
                                      DELETED
                                    </span>
                                  ) : isScheduled ? (
                                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px] font-bold uppercase">
                                      SCHEDULED
                                      {(post.scheduledAt || post.publishedAt)
                                        ? ` · ${formatWatDateTime(post.scheduledAt || post.publishedAt)}`
                                        : ''}
                                    </span>
                                  ) : isPublished ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] font-bold uppercase">
                                      PUBLISHED
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px] font-bold uppercase">
                                      DRAFT
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-mono text-[10px] font-bold">
                                    {post.category || 'General News'}
                                  </span>
                                  {post.aiGenerated && (
                                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono text-[10px]">
                                      AI ({post.aiProvider || 'ai'})
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    {post.readingTime || '4 min read'}
                                  </span>
                                </div>
                                <p className="font-bold text-white text-sm leading-snug line-clamp-2">{post.title}</p>
                                {(post.summary || post.excerpt) && (
                                  <p className="text-[11px] text-slate-400 line-clamp-2">{post.summary || post.excerpt}</p>
                                )}
                              </div>
                            </div>

                            {/* Responsive Action Buttons */}
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800/70">
                              {isDeleted ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isActioningId === post.id}
                                    onClick={() => handleRestorePost(post)}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                    <span>{isActioningId === post.id ? 'Restoring...' : 'Restore'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingId === post.id}
                                    onClick={() => setDeleteConfirmPost({ post, permanent: true })}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Permanently</span>
                                  </button>
                                </>
                              ) : isPublished ? (
                                <>
                                  <a
                                    href={`/blog/${encodeURIComponent(post.slug || post.id)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>View Post</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDraft(post);
                                      setEditorMode('edit');
                                      setBodyEditorMode('visual');
                                      setVisualSyncTick((t) => t + 1);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <FileEdit className="w-3.5 h-3.5" />
                                    <span>Edit Post</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isActioningId === post.id}
                                    onClick={() => handleUnpublishPost(post)}
                                    className="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>{isActioningId === post.id ? 'Updating...' : 'Unpublish'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingId === post.id}
                                    onClick={() => setDeleteConfirmPost({ post, permanent: false })}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Post</span>
                                  </button>
                                </>
                              ) : isScheduled ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDraft(post);
                                      setEditorMode('edit');
                                      setBodyEditorMode('visual');
                                      setVisualSyncTick((t) => t + 1);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <FileEdit className="w-3.5 h-3.5" />
                                    <span>Edit Post</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isActioningId === post.id}
                                    onClick={() => handleCancelSchedulePost(post)}
                                    className="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <CalendarOff className="w-3.5 h-3.5" />
                                    <span>{isActioningId === post.id ? 'Cancelling...' : 'Cancel Schedule'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingId === post.id}
                                    onClick={() => setDeleteConfirmPost({ post, permanent: false })}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Post</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDraft(post);
                                      setEditorMode('edit');
                                      setBodyEditorMode('visual');
                                      setVisualSyncTick((t) => t + 1);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Review &amp; Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPublishingId === post.id}
                                    onClick={() => handlePublishDraft(post)}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{isPublishingId === post.id ? 'Publishing...' : 'Publish'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingId === post.id}
                                    onClick={() => setDeleteConfirmPost({ post, permanent: false })}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Post</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: CATEGORIES MANAGER */}
          {/* ============================================================== */}
          {activeTab === 'categories' && (
            <div className="space-y-5 text-xs">
              {/* Create New Category */}
              <form onSubmit={handleCreateCategory} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <h3 className="font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-rose-500" />
                  <span>Create Blog Category</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name (e.g. Cybersecurity)"
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                  />
                  <input
                    type="text"
                    value={newCatKeywords}
                    onChange={(e) => setNewCatKeywords(e.target.value)}
                    placeholder="AI detection keywords (comma-separated)"
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      placeholder="Short description"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                    />
                    <button
                      type="submit"
                      disabled={isCategorySaving}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </form>

              {/* Bulk Reassign Categories Tool */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-3">
                <Tags className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="font-bold text-slate-200">Bulk Reassign Posts:</span>
                <select
                  value={reassignFromCat}
                  onChange={(e) => setReassignFromCat(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white"
                >
                  <option value="">Select source category...</option>
                  {allCategoryNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <span className="text-slate-500">→</span>
                <select
                  value={reassignToCat}
                  onChange={(e) => setReassignToCat(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white"
                >
                  {allCategoryNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isCategorySaving || !reassignFromCat || reassignFromCat === reassignToCat}
                  onClick={handleBulkReassignCategory}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold cursor-pointer"
                >
                  Reassign Articles
                </button>
              </div>

              {/* Categories Directory */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {loadingCategories ? (
                  <div className="col-span-2 py-8 text-center text-slate-400">Loading categories...</div>
                ) : (
                  categories.map((cat) => (
                    <div key={cat.id} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                      {editingCatId === cat.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                          />
                          <input
                            type="text"
                            value={editCatDesc}
                            onChange={(e) => setEditCatDesc(e.target.value)}
                            placeholder="Description"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                          />
                          <input
                            type="text"
                            value={editCatKeywords}
                            onChange={(e) => setEditCatKeywords(e.target.value)}
                            placeholder="Comma-separated keywords"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingCatId(null)}
                              className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveCategoryEdit(cat.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white text-sm">{cat.name}</span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 font-mono text-[10px] text-slate-400">
                                  {cat.postCount ?? posts.filter((p) => p.category === cat.name).length} posts
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">{cat.description}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditCatName(cat.name);
                                  setEditCatDesc(cat.description || '');
                                  setEditCatKeywords((cat.keywords || []).join(', '));
                                }}
                                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                                title="Edit Category"
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat)}
                                className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-600 text-slate-400 hover:text-white cursor-pointer"
                                title="Delete Category"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {Array.isArray(cat.keywords) && cat.keywords.length > 0 && (
                            <p className="text-[10px] font-mono text-indigo-300/80 truncate">
                              Keywords: {cat.keywords.join(', ')}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-Size Featured Image Lightbox */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-[10001] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            aria-label="Close image preview"
            onClick={() => setLightboxImageUrl(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Full-size featured image"
            className="max-w-[95vw] max-h-[90vh] w-auto h-auto object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Delete Post Confirmation Dialog */}
      {deleteConfirmPost && (
        <div
          className="fixed inset-0 z-[10002] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !isDeletingId && setDeleteConfirmPost(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="text-base font-bold text-white">
                  {deleteConfirmPost.permanent ? 'Delete Post Permanently' : 'Delete Post'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {deleteConfirmPost.permanent
                    ? 'Are you sure you want to permanently delete this post? This action cannot be undone.'
                    : 'Are you sure you want to delete this post? This action will remove the post from your blog management system.'}
                </p>
                <p className="text-xs font-semibold text-white truncate pt-1">
                  &ldquo;{deleteConfirmPost.post.title}&rdquo;
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={Boolean(isDeletingId)}
                onClick={() => setDeleteConfirmPost(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(isDeletingId)}
                onClick={handleConfirmDeletePost}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{deleteConfirmPost.permanent ? 'Yes, Delete Permanently' : 'Yes, Delete Post'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
