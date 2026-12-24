import type {
  PublicWebsitePopupPayload,
  WebsitePopup,
  WebsitePopupStoredStatus,
} from '../types';
import { fetchAdminApi, fetchApiWithWorkerFallback } from './db';
import { compressImageFile } from './imageFallback';

export const POPUP_UPDATED_EVENT = 'tonygists:popup-updated';
export const POPUP_UPDATED_STORAGE_KEY = 'tonygists_popup_updated_at';
export const POPUP_BROADCAST_CHANNEL = 'tonygists_popup_sync';

export function notifyWebsitePopupsUpdated(action?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(POPUP_UPDATED_EVENT, { detail: { action, ts: Date.now() } }));
    window.localStorage.setItem(POPUP_UPDATED_STORAGE_KEY, String(Date.now()));
    if (typeof window.BroadcastChannel !== 'undefined') {
      const ch = new window.BroadcastChannel(POPUP_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'popup_updated', action: action || 'sync', ts: Date.now() });
      ch.close();
    }
  } catch {}
}

export async function fetchPublicActivePopup(): Promise<{
  popup: PublicWebsitePopupPayload | null;
  popups: PublicWebsitePopupPayload[];
  version: string;
}> {
  const query = `/api/popups/public?_t=${Date.now()}`;
  const res = await fetchApiWithWorkerFallback(query, { method: 'GET', cache: 'no-store' }, 8000);
  if (!res.ok) {
    return { popup: null, popups: [], version: 'error' };
  }
  const data = await res.json().catch(() => null);
  if (!data?.success) {
    return { popup: null, popups: [], version: 'none' };
  }
  const popups = Array.isArray(data.popups)
    ? (data.popups as PublicWebsitePopupPayload[])
    : data.popup
    ? [data.popup as PublicWebsitePopupPayload]
    : [];
  return {
    popup: (data.popup as PublicWebsitePopupPayload | null) || popups[0] || null,
    popups,
    version: String(data.version || 'none'),
  };
}

export async function fetchAdminWebsitePopups(): Promise<WebsitePopup[]> {
  const res = await fetchAdminApi('/api/popups');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load website popups (HTTP ${res.status})`);
  }
  return Array.isArray(data.popups) ? data.popups : [];
}

export async function saveAdminWebsitePopup(
  payload: Partial<WebsitePopup>
): Promise<{ popup: WebsitePopup; message?: string }> {
  const isUpdate = Boolean(payload?.id);
  const endpoint = isUpdate
    ? `/api/popups/${encodeURIComponent(String(payload.id))}`
    : '/api/popups';
  const method = isUpdate ? 'PUT' : 'POST';

  const res = await fetchAdminApi(endpoint, {
    method,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.popup) {
    throw new Error(data?.error || `Failed to save popup (HTTP ${res.status})`);
  }
  notifyWebsitePopupsUpdated(isUpdate ? 'update' : 'create');
  return { popup: data.popup, message: data.message };
}

export async function updateAdminWebsitePopupStatus(
  id: string,
  updates: { popup_status: WebsitePopupStoredStatus; is_enabled?: boolean }
): Promise<{ popup: WebsitePopup; message?: string }> {
  const res = await fetchAdminApi(`/api/popups/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.popup) {
    throw new Error(data?.error || `Failed to update popup status (HTTP ${res.status})`);
  }
  notifyWebsitePopupsUpdated(`status:${updates.popup_status}`);
  return { popup: data.popup, message: data.message };
}

export async function deleteAdminWebsitePopup(id: string): Promise<void> {
  const res = await fetchAdminApi(`/api/popups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to delete popup (HTTP ${res.status})`);
  }
  notifyWebsitePopupsUpdated('delete');
}

export async function uploadPopupImageAsset(
  file: File,
  kind: 'banner' | 'logo'
): Promise<string> {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
  if (!file.type || !allowed.includes(file.type.toLowerCase())) {
    throw new Error('Only JPG, PNG, WebP, and GIF images are supported.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be 10MB or smaller.');
  }
  const maxDimension = kind === 'logo' ? 320 : 1400;
  const compressedDataUrl = await compressImageFile(file, maxDimension, 0.84);
  if (!compressedDataUrl) {
    throw new Error('Could not read the selected image file.');
  }
  const safeName = `popup_${kind}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
  const res = await fetchAdminApi('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      name: safeName,
      type: file.type === 'image/png' ? 'image/png' : 'image/jpeg',
      content: compressedDataUrl,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Image upload failed (HTTP ${res.status})`);
  }
  return String(data.url || data.relativeUrl || '');
}
