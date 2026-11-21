export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  contentType: string;
  data: T | null;
  rawText: string;
  isJson: boolean;
  isHtml: boolean;
  isEmpty: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export function sanitizeClientErrorMessage(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s"']+/gi, '$1[REDACTED]');
}

export function looksLikeHtmlPayload(text: string, contentType: string = ''): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const trimmed = (text || '').trim().slice(0, 256).toLowerCase();
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    trimmed.startsWith('<?xml')
  );
}

export function looksLikeCloudflareWorkerError(text: string): boolean {
  const trimmed = (text || '').trim().toLowerCase();
  return (
    trimmed.includes('error code: 1042') ||
    trimmed.includes('error code: 1016') ||
    trimmed.includes('error code: 1001') ||
    trimmed.startsWith('error code:')
  );
}

export function extractApiErrorMessage(data: any, fallbackMessage: string): { message: string; code?: string } {
  if (!data || typeof data !== 'object') {
    return { message: sanitizeClientErrorMessage(fallbackMessage) };
  }

  let code: string | undefined;
  let message = '';

  if (data.error && typeof data.error === 'object') {
    if (typeof data.error.code === 'string') code = data.error.code;
    if (typeof data.error.message === 'string' && data.error.message.trim()) {
      message = data.error.message.trim();
    }
  } else if (typeof data.error === 'string' && data.error.trim()) {
    message = data.error.trim();
  }

  if (!message && typeof data.message === 'string' && data.message.trim()) {
    message = data.message.trim();
  }
  if (!code && typeof data.code === 'string') {
    code = data.code;
  }
  if (!code && typeof data.errorCode === 'string') {
    code = data.errorCode;
  }

  return {
    message: sanitizeClientErrorMessage(message || fallbackMessage),
    code,
  };
}

export async function parseSafeJsonResponse<T = any>(res: Response): Promise<SafeJsonResult<T>> {
  const status = res.status || 0;
  const contentType = res.headers.get('content-type') || '';

  let rawText = '';
  try {
    rawText = await res.text();
  } catch (readErr: any) {
    return {
      ok: false,
      status,
      contentType,
      data: null,
      rawText: '',
      isJson: false,
      isHtml: false,
      isEmpty: true,
      errorCode: 'RESPONSE_READ_ERROR',
      errorMessage: sanitizeClientErrorMessage(readErr?.message || `Failed to read server response (HTTP ${status}).`),
    };
  }

  const trimmed = rawText.trim();
  const isEmpty = trimmed.length === 0;
  const isHtml = looksLikeHtmlPayload(trimmed, contentType);
  const isCfError = looksLikeCloudflareWorkerError(trimmed);
  const ctLower = contentType.toLowerCase();
  const headerSaysJson = ctLower.includes('application/json') || ctLower.includes('+json');

  if (isEmpty) {
    return {
      ok: res.ok && status === 204,
      status,
      contentType,
      data: null,
      rawText,
      isJson: false,
      isHtml: false,
      isEmpty: true,
      errorCode: status === 404 ? 'ENDPOINT_NOT_FOUND' : 'EMPTY_RESPONSE',
      errorMessage:
        status === 404
          ? 'API endpoint not found (404). Empty response returned by server.'
          : status >= 500
          ? `Server returned an empty error response (HTTP ${status}).`
          : `Server returned an empty response (HTTP ${status}).`,
    };
  }

  if (isHtml || isCfError) {
    const code = isCfError
      ? 'WORKER_UNAVAILABLE_1042'
      : status === 404
      ? 'ENDPOINT_NOT_FOUND'
      : status === 401 || status === 403
      ? 'AUTH_ERROR'
      : status >= 500
      ? 'SERVER_HTML_ERROR'
      : 'NON_JSON_RESPONSE';

    const message = isCfError
      ? `API route returned Cloudflare Worker error (${trimmed.slice(0, 40)}). The Worker origin may be undeployed or misrouted.`
      : status === 404
      ? `API endpoint not found (HTTP 404). Server returned an HTML page instead of JSON.`
      : status === 401 || status === 403
      ? `Administrator authentication failed (HTTP ${status}).`
      : status === 502 || status === 503 || status === 504
      ? `Upstream AI or database service unavailable (HTTP ${status}).`
      : `Unexpected non-JSON HTML response (HTTP ${status}) returned by server.`;

    return {
      ok: false,
      status,
      contentType,
      data: null,
      rawText,
      isJson: false,
      isHtml,
      isEmpty: false,
      errorCode: code,
      errorMessage: message,
    };
  }

  const looksLikeJsonStructure = trimmed.startsWith('{') || trimmed.startsWith('[');
  if (!headerSaysJson && !looksLikeJsonStructure) {
    return {
      ok: false,
      status,
      contentType,
      data: null,
      rawText,
      isJson: false,
      isHtml: false,
      isEmpty: false,
      errorCode: status === 404 ? 'ENDPOINT_NOT_FOUND' : 'NON_JSON_RESPONSE',
      errorMessage:
        status === 404
          ? 'API endpoint not found (404).'
          : sanitizeClientErrorMessage(
              `Unexpected non-JSON server response (${status || 502}): ${trimmed.slice(0, 140)}`
            ),
    };
  }

  // Parse strictly once (no double JSON.parse)
  let parsed: any = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      status,
      contentType,
      data: null,
      rawText,
      isJson: false,
      isHtml: false,
      isEmpty: false,
      errorCode: 'INVALID_JSON',
      errorMessage: `Invalid JSON response received from server (HTTP ${status}).`,
    };
  }

  if (!res.ok || (parsed && typeof parsed === 'object' && parsed.success === false)) {
    const defaultMsg =
      status === 401 || status === 403
        ? 'Administrator authentication failed.'
        : status === 404
        ? 'API endpoint or record not found (404).'
        : status === 429
        ? 'AI provider rate limit reached. Please wait a moment and try again.'
        : status === 504
        ? 'Generation request timed out.'
        : `Server returned HTTP ${status}.`;

    const extracted = extractApiErrorMessage(parsed, defaultMsg);
    return {
      ok: false,
      status,
      contentType,
      data: parsed as T,
      rawText,
      isJson: true,
      isHtml: false,
      isEmpty: false,
      errorCode: extracted.code || (status === 429 ? 'RATE_LIMIT' : status === 401 ? 'AUTH_ERROR' : 'API_ERROR'),
      errorMessage: extracted.message,
    };
  }

  return {
    ok: true,
    status,
    contentType,
    data: parsed as T,
    rawText,
    isJson: true,
    isHtml: false,
    isEmpty: false,
  };
}

export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit & { timeoutMs?: number },
  fetcher: (req: RequestInfo | URL, reqInit?: RequestInit) => Promise<Response> = (req, reqInit) => fetch(req, reqInit)
): Promise<SafeJsonResult<T>> {
  const { timeoutMs, signal: externalSignal, ...restInit } = init || {};
  const controller = !externalSignal && timeoutMs ? new AbortController() : null;
  const timer = controller && timeoutMs
    ? setTimeout(() => controller.abort(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`)), timeoutMs)
    : null;

  try {
    const res = await fetcher(input, {
      ...restInit,
      signal: externalSignal || controller?.signal,
    });
    return await parseSafeJsonResponse<T>(res);
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('timed out');
    return {
      ok: false,
      status: isAbort ? 504 : 0,
      contentType: '',
      data: null,
      rawText: '',
      isJson: false,
      isHtml: false,
      isEmpty: true,
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorMessage: isAbort
        ? sanitizeClientErrorMessage(err?.message || 'Generation request timed out.')
        : sanitizeClientErrorMessage(err?.message || 'Network request failed. Please check your connection.'),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
