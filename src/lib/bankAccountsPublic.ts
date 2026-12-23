import type { BankAccount } from '../types';

const INACTIVE_STATUSES = new Set([
  'inactive',
  'disabled',
  'unverified',
  'draft',
  'deleted',
  'archived',
  'suspended',
]);

function toTimestampMs(raw?: string): number {
  if (!raw) return 0;
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Determines whether a stored bank transfer account record is verified, active,
 * non-deleted, and safe to display publicly on the Donations / Advert Booking pages.
 */
export function isBankAccountPubliclyVisible(acc: any): boolean {
  if (!acc || typeof acc !== 'object') return false;
  if (acc.isDeleted === true) return false;
  if (acc.isActive === false) return false;
  if (acc.verified === false) return false;

  if (typeof acc.status === 'string' && acc.status.trim()) {
    const normalizedStatus = acc.status.trim().toLowerCase();
    if (INACTIVE_STATUSES.has(normalizedStatus)) return false;
  }

  const bankName = String(acc.bankName || '').trim();
  const accountName = String(acc.accountName || '').trim();
  const accountNumber = String(acc.accountNumber || '').trim();
  if (!bankName || !accountName || !accountNumber) return false;

  return true;
}

/**
 * Strips any internal admin-only metadata from a bank account record before
 * returning it on public unauthenticated endpoints or rendering publicly.
 */
export function toPublicBankAccount(acc: any): BankAccount {
  const id = String(acc?.id || '').trim() || `bank_${String(acc?.accountNumber || '').trim()}`;
  const sortCode = typeof acc?.sortCode === 'string' ? acc.sortCode.trim() : '';
  const swiftCode = typeof acc?.swiftCode === 'string' ? acc.swiftCode.trim() : '';
  const bankCode = typeof acc?.bankCode === 'string' ? acc.bankCode.trim() : '';
  const instructions = typeof acc?.instructions === 'string' ? acc.instructions.trim() : '';
  const displayOrder = Number.isFinite(Number(acc?.displayOrder))
    ? Number(acc.displayOrder)
    : undefined;

  return {
    id,
    bankName: String(acc?.bankName || '').trim(),
    accountName: String(acc?.accountName || '').trim(),
    accountNumber: String(acc?.accountNumber || '').trim(),
    ...(sortCode ? { sortCode } : {}),
    ...(swiftCode ? { swiftCode } : {}),
    ...(bankCode ? { bankCode } : {}),
    ...(instructions ? { instructions } : {}),
    isActive: true,
    ...(displayOrder !== undefined ? { displayOrder } : {}),
    ...(acc?.createdAt ? { createdAt: String(acc.createdAt) } : {}),
    ...(acc?.updatedAt ? { updatedAt: String(acc.updatedAt) } : {}),
  };
}

/**
 * Merges bank account arrays from multiple storage layers by `id`,
 * keeping the most recently updated version of each record.
 */
export function mergeBankAccountLists(...lists: any[][]): BankAccount[] {
  const byId = new Map<string, any>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim();
      if (!id) continue;

      const existing = byId.get(id);
      if (!existing) {
        byId.set(id, { ...item, id });
        continue;
      }

      const existingTs = Math.max(toTimestampMs(existing.updatedAt), toTimestampMs(existing.createdAt));
      const candidateTs = Math.max(toTimestampMs(item.updatedAt), toTimestampMs(item.createdAt));
      if (candidateTs >= existingTs) {
        byId.set(id, { ...existing, ...item, id });
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.displayOrder)) ? Number(a.displayOrder) : Number.MAX_SAFE_INTEGER;
    const orderB = Number.isFinite(Number(b?.displayOrder)) ? Number(b.displayOrder) : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const createdDiff = toTimestampMs(a?.createdAt) - toTimestampMs(b?.createdAt);
    if (createdDiff !== 0) return createdDiff;
    return String(a?.bankName || '').localeCompare(String(b?.bankName || ''));
  });
}

/**
 * Filters raw stored bank account records down to active, verified, publicly safe
 * accounts sorted by `displayOrder`.
 */
export function filterPublicBankAccounts(accounts: any[]): BankAccount[] {
  const merged = mergeBankAccountLists(Array.isArray(accounts) ? accounts : []);
  return merged
    .filter((acc) => isBankAccountPubliclyVisible(acc))
    .map((acc) => toPublicBankAccount(acc));
}
