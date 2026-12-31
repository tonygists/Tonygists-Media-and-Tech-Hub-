/**
 * Shared subscriber snapshot hydration & resilient D1 batch helpers.
 * Safe across Cloudflare Workers, Cloudflare Pages Functions, and Node Express.
 * Never fabricates or inserts fake subscribers — only reconciles real snapshot
 * records while strictly honoring suppression_registry deletions and unsubscribes.
 */

export interface BackupSubscriberRecord {
  id?: string;
  email: string;
  name?: string;
  subscribed?: boolean;
  status?: string;
  subscribedAt?: string;
  createdAt?: string;
  unsubscribedAt?: string | null;
  unsubscribeToken?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface BackupUnsubscribedEntry {
  unsubscribedAt?: string;
  reason?: string;
}

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return email.length >= 5 && email.length <= 150 && STRICT_EMAIL_REGEX.test(email);
}

export function isPermanentlyDeletedSuppression(suppression: any): boolean {
  if (!suppression || typeof suppression !== 'object') return false;
  const reason = String(suppression.reason || '').trim().toLowerCase();
  const source = String(suppression.source || '').trim().toLowerCase();
  return reason === 'deleted' || source === 'admin_deletion' || source === 'admin_data_deletion';
}

/**
 * Ensures known unsubscribed emails from the authoritative backup registry are
 * always present in the effective in-memory suppression map, even if a D1 read
 * or write to `suppression_registry` transiently failed.
 */
export function mergeBackupUnsubscribedIntoSuppressionMap(
  suppressionMap: Map<string, any> | undefined,
  backupUnsubscribed: Record<string, BackupUnsubscribedEntry> | undefined,
  fallbackIso: string = new Date().toISOString()
): Map<string, any> {
  const merged = new Map<string, any>();
  if (suppressionMap && typeof suppressionMap.forEach === 'function') {
    suppressionMap.forEach((value, key) => {
      merged.set(normalizeEmail(key), value);
    });
  }
  if (backupUnsubscribed && typeof backupUnsubscribed === 'object') {
    for (const [rawEmail, info] of Object.entries(backupUnsubscribed)) {
      const cleanEmail = normalizeEmail(rawEmail);
      if (!isValidEmail(cleanEmail) || merged.has(cleanEmail)) continue;
      const ts = info?.unsubscribedAt || fallbackIso;
      merged.set(cleanEmail, {
        id: `supp_${cleanEmail.replace(/[^a-z0-9]+/g, '_')}`,
        email: cleanEmail,
        reason: info?.reason || 'unsubscribed',
        source: 'backup_snapshot',
        created_at: ts,
        updated_at: ts,
      });
    }
  }
  return merged;
}

/**
 * Computes the subset of real backup snapshot subscribers that are missing from
 * `existingSubs` and have NOT been permanently deleted in `suppressionMap`.
 * Preserves unsubscribed status from both the snapshot and suppression map.
 */
export function buildMissingBackupSubscriberRecords(
  existingSubs: any[],
  effectiveSuppressionMap: Map<string, any>,
  snapshot: ReadonlyArray<BackupSubscriberRecord>,
  nowIso: string = new Date().toISOString()
): any[] {
  if (!Array.isArray(snapshot) || snapshot.length === 0) return [];

  const existingEmails = new Set<string>();
  for (const item of Array.isArray(existingSubs) ? existingSubs : []) {
    const cleanEmail = normalizeEmail(item?.email);
    if (cleanEmail) existingEmails.add(cleanEmail);
  }

  const missing: any[] = [];
  for (const subscriber of snapshot) {
    if (!subscriber || !subscriber.email) continue;
    const cleanEmail = normalizeEmail(subscriber.email);
    if (!isValidEmail(cleanEmail) || existingEmails.has(cleanEmail)) continue;

    const suppression = effectiveSuppressionMap.get(cleanEmail);
    if (isPermanentlyDeletedSuppression(suppression)) continue;

    const isUnsubscribed =
      Boolean(suppression) ||
      subscriber.subscribed === false ||
      String(subscriber.status || '').toLowerCase() === 'unsubscribed';

    const recordId =
      (subscriber.id && String(subscriber.id).trim()) ||
      cleanEmail.replace(/[^a-z0-9]+/g, '_');

    missing.push({
      ...subscriber,
      id: recordId,
      email: cleanEmail,
      name: subscriber.name || '',
      subscribed: !isUnsubscribed,
      status: isUnsubscribed ? 'unsubscribed' : 'active',
      subscribedAt: subscriber.subscribedAt || subscriber.createdAt || nowIso,
      unsubscribedAt: isUnsubscribed
        ? subscriber.unsubscribedAt || suppression?.created_at || nowIso
        : null,
      unsubscribeToken:
        subscriber.unsubscribeToken ||
        `unsub_${recordId}_${Date.now().toString(36)}`,
      updatedAt: subscriber.updatedAt || nowIso,
    });
    existingEmails.add(cleanEmail);
  }

  return missing;
}

/**
 * Merges live D1 subscriber rows with any missing backup snapshot records so a
 * partial/failed D1 batch write or read-after-write lag never silently collapses
 * the subscriber directory to 0. Live DB rows always take priority per email.
 */
export function mergeSubscribersPreferringLive(
  refreshedSubs: any[],
  previousLiveSubs: any[],
  missingBackupRecords: any[]
): any[] {
  const byEmail = new Map<string, any>();

  for (const rec of Array.isArray(missingBackupRecords) ? missingBackupRecords : []) {
    const email = normalizeEmail(rec?.email);
    if (!email) continue;
    byEmail.set(email, rec);
  }
  for (const rec of Array.isArray(previousLiveSubs) ? previousLiveSubs : []) {
    const email = normalizeEmail(rec?.email);
    if (!email) continue;
    byEmail.set(email, rec);
  }
  for (const rec of Array.isArray(refreshedSubs) ? refreshedSubs : []) {
    const email = normalizeEmail(rec?.email);
    if (!email) continue;
    byEmail.set(email, rec);
  }

  return Array.from(byEmail.values());
}

/**
 * Executes D1 statements in resilient batches: if a chunk fails (e.g., transient
 * lock or single-row constraint error), falls back to individual `.run()` calls
 * so all remaining valid statements still persist.
 */
export async function executeD1StatementsResilient(
  db: any,
  statements: any[],
  chunkSize: number = 80
): Promise<{ succeeded: number; failed: number }> {
  if (!db || !Array.isArray(statements) || statements.length === 0) {
    return { succeeded: 0, failed: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    if (typeof db.batch === 'function') {
      try {
        await db.batch(chunk);
        succeeded += chunk.length;
        continue;
      } catch (batchErr) {
        console.warn('[D1 resilient batch fallback to per-statement run]:', batchErr);
      }
    }
    for (const stmt of chunk) {
      try {
        await stmt.run();
        succeeded++;
      } catch {
        failed++;
      }
    }
  }

  return { succeeded, failed };
}
