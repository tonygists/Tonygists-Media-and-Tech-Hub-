import { auth } from './firebase';
import { fetchAdminApi, fetchApiWithWorkerFallback } from './db';
import { compressImageFile } from './imageFallback';
import type {
  CountdownEvent,
  CountdownPermissionMatrix,
  CountdownSettings,
  PublicCountdownPayload,
} from '../types';
import {
  DEFAULT_COUNTDOWN_SETTINGS,
  FULL_COUNTDOWN_PERMISSIONS,
  normalizeCountdownSettings,
} from './countdownHelpers';

export interface CountdownAdminDashboardData {
  events: CountdownEvent[];
  settings: CountdownSettings;
  permissions: CountdownPermissionMatrix;
}

export const COUNTDOWN_UPDATED_EVENT = 'tonygists:countdown-updated';

export function notifyCountdownUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(COUNTDOWN_UPDATED_EVENT));
    localStorage.setItem('tonygists_countdown_updated_at', String(Date.now()));
  } catch {}
}

export async function fetchPublicHomepageCountdowns(): Promise<PublicCountdownPayload[]> {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.tonygists.name.ng';
  const query = `/api/countdowns/public?mode=all&origin=${encodeURIComponent(origin)}&_t=${Date.now()}`;
  const res = await fetchApiWithWorkerFallback(query, { method: 'GET', cache: 'no-store' }, 8000);
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  if (!data?.success) return [];
  if (Array.isArray(data.countdowns)) return data.countdowns;
  if (data.countdown) return [data.countdown];
  return [];
}

function buildCountdownFirestoreErrorContext(
  error: unknown,
  operationType: 'get' | 'list' | 'create' | 'update' | 'delete',
  path: string
): Error {
  const errMsg = error instanceof Error ? error.message : String(error);
  const structured = {
    error: errMsg,
    operationType,
    path,
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
    },
  };
  return new Error(errMsg || JSON.stringify(structured));
}

export async function fetchAdminCountdowns(): Promise<CountdownAdminDashboardData> {
  try {
    const res = await fetchAdminApi('/api/countdowns');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `Failed to load countdown events (HTTP ${res.status})`);
    }
    return {
      events: Array.isArray(data.events) ? data.events : [],
      settings: normalizeCountdownSettings(data.settings || DEFAULT_COUNTDOWN_SETTINGS),
      permissions: data.permissions || { ...FULL_COUNTDOWN_PERMISSIONS },
    };
  } catch (err) {
    throw buildCountdownFirestoreErrorContext(err, 'list', 'countdown_events');
  }
}

export async function saveAdminCountdownEvent(
  payload: Partial<CountdownEvent>
): Promise<{ event: CountdownEvent; message?: string }> {
  try {
    const res = await fetchAdminApi('/api/countdowns', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success || !data?.event) {
      throw new Error(data?.error || `Failed to save countdown event (HTTP ${res.status})`);
    }
    notifyCountdownUpdated();
    return { event: data.event, message: data.message };
  } catch (err) {
    const op = payload?.id ? 'update' : 'create';
    throw buildCountdownFirestoreErrorContext(err, op, `countdown_events/${payload?.id || 'new'}`);
  }
}

export async function duplicateAdminCountdownEvent(
  id: string
): Promise<{ event: CountdownEvent; message?: string }> {
  try {
    const res = await fetchAdminApi(`/api/countdowns/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success || !data?.event) {
      throw new Error(data?.error || `Failed to duplicate countdown event (HTTP ${res.status})`);
    }
    notifyCountdownUpdated();
    return { event: data.event, message: data.message };
  } catch (err) {
    throw buildCountdownFirestoreErrorContext(err, 'create', `countdown_events/${id}/duplicate`);
  }
}

export async function updateAdminCountdownStatus(
  id: string,
  updates: {
    isActive?: boolean;
    status?: CountdownEvent['status'];
    isDefaultActive?: boolean;
  }
): Promise<{ event: CountdownEvent; message?: string }> {
  try {
    const res = await fetchAdminApi(`/api/countdowns/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success || !data?.event) {
      throw new Error(data?.error || `Failed to update countdown status (HTTP ${res.status})`);
    }
    notifyCountdownUpdated();
    return { event: data.event, message: data.message };
  } catch (err) {
    throw buildCountdownFirestoreErrorContext(err, 'update', `countdown_events/${id}`);
  }
}

export async function deleteAdminCountdownEvent(id: string): Promise<void> {
  try {
    const res = await fetchAdminApi(`/api/countdowns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `Failed to delete countdown event (HTTP ${res.status})`);
    }
    notifyCountdownUpdated();
  } catch (err) {
    throw buildCountdownFirestoreErrorContext(err, 'delete', `countdown_events/${id}`);
  }
}

export async function saveAdminCountdownSettings(
  payload: Partial<CountdownSettings>
): Promise<{ settings: CountdownSettings; permissions: CountdownPermissionMatrix }> {
  try {
    const res = await fetchAdminApi('/api/countdowns/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `Failed to update countdown settings (HTTP ${res.status})`);
    }
    notifyCountdownUpdated();
    return {
      settings: normalizeCountdownSettings(data.settings),
      permissions: data.permissions || { ...FULL_COUNTDOWN_PERMISSIONS },
    };
  } catch (err) {
    throw buildCountdownFirestoreErrorContext(err, 'update', 'countdown_settings/default');
  }
}

export async function uploadCountdownBackgroundImage(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
  if (file.type && !allowed.includes(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is too large (maximum 15MB).');
  }
  const compressedDataUrl = await compressImageFile(file, 1400, 0.82);
  if (!compressedDataUrl) {
    throw new Error('Could not process the selected image file.');
  }
  const safeFileName = `countdown_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
  const res = await fetchAdminApi('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      name: safeFileName,
      type: 'image/jpeg',
      content: compressedDataUrl,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
  }
  return String(data.url || data.relativeUrl || '');
}
