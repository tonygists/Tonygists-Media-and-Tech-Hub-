/**
 * Shared validation, verbatim preservation, concurrency control, and version history
 * utilities for Custom HTML Snippets across Express, Cloudflare Pages, and Cloudflare Workers.
 */

export type HtmlSnippetPlacement = 'head' | 'body_start' | 'body_end' | 'sidebar' | 'footer';

export interface HtmlSnippetHistoryEntry {
  version: number;
  title: string;
  code: string;
  placement: HtmlSnippetPlacement;
  isActive: boolean;
  savedAt: string;
  savedBy?: string;
}

export interface StoredHtmlSnippetRecord {
  id: string;
  title: string;
  code: string;
  placement: HtmlSnippetPlacement;
  isActive: boolean;
  enabled: boolean;
  version: number;
  previousCode?: string;
  previousTitle?: string;
  previousPlacement?: HtmlSnippetPlacement;
  previousUpdatedAt?: string;
  previousVersions: HtmlSnippetHistoryEntry[];
  updatedBy?: string;
  contentLength: number;
  createdAt: string;
  updatedAt: string;
}

export const ALLOWED_HTML_PLACEMENTS: ReadonlySet<string> = new Set([
  'head',
  'body_start',
  'body_end',
  'sidebar',
  'footer'
]);

export const MAX_HTML_SNIPPET_BYTES = 2 * 1024 * 1024; // 2 MB per HTML document/snippet
export const MAX_HTML_HISTORY_VERSIONS = 10;

export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return Buffer.byteLength(text, 'utf8');
}

export interface ValidateHtmlSnippetSaveInput {
  id: string;
  payload: any;
  existing?: any | null;
  toggleOnly?: boolean;
  forceOverwrite?: boolean;
  adminActor?: string;
  nowIso?: string;
}

export interface ValidateHtmlSnippetSaveResult {
  ok: boolean;
  snippet?: StoredHtmlSnippetRecord;
  status?: number;
  error?: string;
  conflict?: boolean;
  latest?: any;
}

export function validateAndBuildHtmlSnippetSave(
  input: ValidateHtmlSnippetSaveInput
): ValidateHtmlSnippetSaveResult {
  const { id, payload, existing, toggleOnly = false, adminActor = 'admin', nowIso = new Date().toISOString() } = input;
  const cleanId = String(id || '').trim();
  if (!cleanId || cleanId.length > 160 || !/^[a-zA-Z0-9._:-]+$/.test(cleanId)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid gadget ID. Use alphanumeric characters, dashes, or underscores.'
    };
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid request body. Expected a JSON object containing HTML snippet data.'
    };
  }

  const forceOverwrite = Boolean(input.forceOverwrite ?? payload.forceOverwrite ?? false);

  // Optimistic concurrency protection when modifying an existing record
  if (existing && !forceOverwrite) {
    const existingVersion = Number(existing.version) || 1;
    if (payload.expectedVersion !== undefined && payload.expectedVersion !== null) {
      const expectedVersion = Number(payload.expectedVersion);
      if (!Number.isNaN(expectedVersion) && expectedVersion !== existingVersion) {
        return {
          ok: false,
          status: 409,
          conflict: true,
          error: `Version conflict: this HTML gadget was updated elsewhere (saved v${existingVersion}, your editor has v${expectedVersion}). Review the latest version or force overwrite.`,
          latest: existing
        };
      }
    } else if (
      typeof payload.expectedUpdatedAt === 'string' &&
      payload.expectedUpdatedAt &&
      typeof existing.updatedAt === 'string' &&
      existing.updatedAt &&
      payload.expectedUpdatedAt !== existing.updatedAt
    ) {
      return {
        ok: false,
        status: 409,
        conflict: true,
        error: 'Update conflict: this HTML gadget was modified in another session. Reload the latest version or choose Force Overwrite.',
        latest: existing
      };
    }
  }

  const hasExplicitCode = Object.prototype.hasOwnProperty.call(payload, 'code') && payload.code !== undefined;
  const isPureToggle = Boolean(toggleOnly || (payload.toggleOnly === true)) && Boolean(existing) && !hasExplicitCode;

  if (isPureToggle && existing) {
    const nextActive = payload.isActive !== undefined
      ? Boolean(payload.isActive)
      : (payload.enabled !== undefined ? Boolean(payload.enabled) : !Boolean(existing.isActive ?? existing.enabled ?? false));

    const existingCode = typeof existing.code === 'string' ? existing.code : '';
    const existingTitle = String(existing.title || '').trim() || 'Untitled Gadget';
    const existingPlacement = ALLOWED_HTML_PLACEMENTS.has(String(existing.placement || 'head'))
      ? (String(existing.placement) as HtmlSnippetPlacement)
      : 'head';
    const nextVersion = (Number(existing.version) || 1) + 1;

    return {
      ok: true,
      snippet: {
        ...existing,
        id: cleanId,
        title: existingTitle,
        code: existingCode, // Preserved verbatim without any reformatting or truncation
        placement: existingPlacement,
        isActive: nextActive,
        enabled: nextActive,
        version: nextVersion,
        previousVersions: Array.isArray(existing.previousVersions) ? existing.previousVersions : [],
        updatedBy: adminActor,
        contentLength: getUtf8ByteLength(existingCode),
        createdAt: existing.createdAt || nowIso,
        updatedAt: nowIso
      }
    };
  }

  // Regular save / update / full status+code upsert
  if (hasExplicitCode && typeof payload.code !== 'string') {
    return {
      ok: false,
      status: 400,
      error: 'HTML code must be a string.'
    };
  }

  const nextCode: string = hasExplicitCode
    ? payload.code // Verbatim: preserve all whitespace, indentation, comments, script/style tags, doctypes
    : (existing && typeof existing.code === 'string' ? existing.code : '');

  if (nextCode.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: existing
        ? 'HTML code cannot be empty. Existing saved HTML was preserved without overwriting.'
        : 'HTML code cannot be empty. Please paste valid HTML, CSS, or script code before saving.'
    };
  }

  const byteLen = getUtf8ByteLength(nextCode);
  if (byteLen > MAX_HTML_SNIPPET_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `HTML document exceeds maximum allowed size (${(byteLen / (1024 * 1024)).toFixed(2)} MB vs 2.00 MB max).`
    };
  }

  const rawTitle = payload.title !== undefined
    ? String(payload.title).trim()
    : (existing ? String(existing.title || '').trim() : '');

  if (!rawTitle) {
    return {
      ok: false,
      status: 400,
      error: 'Gadget title is required.'
    };
  }

  const rawPlacement = payload.placement !== undefined
    ? String(payload.placement).trim()
    : (existing?.placement ? String(existing.placement).trim() : 'head');

  if (!ALLOWED_HTML_PLACEMENTS.has(rawPlacement)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid placement '${rawPlacement}'. Must be one of: head, body_start, body_end, sidebar, footer.`
    };
  }
  const nextPlacement = rawPlacement as HtmlSnippetPlacement;

  const nextActive = payload.isActive !== undefined
    ? Boolean(payload.isActive)
    : (payload.enabled !== undefined
      ? Boolean(payload.enabled)
      : (existing ? Boolean(existing.isActive ?? existing.enabled ?? false) : true));

  let previousVersions: HtmlSnippetHistoryEntry[] = Array.isArray(existing?.previousVersions)
    ? [...existing.previousVersions]
    : [];

  let previousCode = existing?.previousCode;
  let previousTitle = existing?.previousTitle;
  let previousPlacement = existing?.previousPlacement;
  let previousUpdatedAt = existing?.previousUpdatedAt;

  if (existing && typeof existing.code === 'string' && existing.code.trim().length > 0) {
    const codeChanged = existing.code !== nextCode;
    const titleChanged = String(existing.title || '') !== rawTitle;
    const placementChanged = String(existing.placement || 'head') !== nextPlacement;

    if (codeChanged || titleChanged || placementChanged) {
      previousCode = existing.code;
      previousTitle = String(existing.title || '');
      previousPlacement = ALLOWED_HTML_PLACEMENTS.has(String(existing.placement || 'head'))
        ? (String(existing.placement) as HtmlSnippetPlacement)
        : 'head';
      previousUpdatedAt = typeof existing.updatedAt === 'string' ? existing.updatedAt : nowIso;

      const snapshot: HtmlSnippetHistoryEntry = {
        version: Number(existing.version) || 1,
        title: previousTitle,
        code: existing.code,
        placement: previousPlacement,
        isActive: Boolean(existing.isActive ?? existing.enabled ?? false),
        savedAt: previousUpdatedAt,
        savedBy: existing.updatedBy || 'admin'
      };
      previousVersions = [snapshot, ...previousVersions].slice(0, MAX_HTML_HISTORY_VERSIONS);
    }
  }

  const nextVersion = existing ? (Number(existing.version) || 1) + 1 : 1;

  const snippet: StoredHtmlSnippetRecord = {
    id: cleanId,
    title: rawTitle,
    code: nextCode,
    placement: nextPlacement,
    isActive: nextActive,
    enabled: nextActive,
    version: nextVersion,
    ...(previousCode !== undefined ? { previousCode } : {}),
    ...(previousTitle !== undefined ? { previousTitle } : {}),
    ...(previousPlacement !== undefined ? { previousPlacement } : {}),
    ...(previousUpdatedAt !== undefined ? { previousUpdatedAt } : {}),
    previousVersions,
    updatedBy: adminActor,
    contentLength: byteLen,
    createdAt: existing?.createdAt || (typeof payload.createdAt === 'string' && payload.createdAt) || nowIso,
    updatedAt: nowIso
  };

  return { ok: true, snippet };
}
