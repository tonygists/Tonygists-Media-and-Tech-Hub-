/**
 * Restore real subscriber records to Cloudflare D1 or export an idempotent SQL file
 * for `wrangler d1 execute --file=...`.
 *
 * Usage:
 *   1. Generate batched SQL file for D1:
 *      npx tsx scripts/restore_real_subscribers_to_d1.ts --out-sql migrations/0004_restore_real_subscribers.sql
 *
 *   2. Push cleanup + chunked restore to live Worker / Server API:
 *      TARGET_URL="https://tonygists-media-tech-hub.tonygiststv.workers.dev" \
 *      ADMIN_API_KEY="tonygists_appstore_sync_secret_2026" \
 *      npx tsx scripts/restore_real_subscribers_to_d1.ts --push
 */

import fs from 'fs';
import path from 'path';

interface RawSub {
  id?: string;
  email?: string;
  name?: string;
  subscribed?: boolean;
  status?: string;
  subscribedAt?: string;
  createdAt?: string;
  unsubscribedAt?: string | null;
  resubscribedAt?: string | null;
  updatedAt?: string;
  preferences?: Record<string, boolean>;
  source?: string;
}

const STRICT_EMAIL_REGEX = /^\S+@\S+\.\S+$/;

function isValidEmailStrict(email: string): boolean {
  const clean = String(email || '').trim().toLowerCase();
  return clean.length > 3 && clean.length <= 150 && STRICT_EMAIL_REGEX.test(clean);
}

function isSyntheticPlaceholderSubscriber(sub: RawSub | null | undefined): boolean {
  if (!sub || typeof sub !== 'object') return false;
  const email = String(sub.email || '').trim().toLowerCase();
  const id = String(sub.id || '').trim().toLowerCase();

  if (email && /^(subscriber|sub|user|demo|sample|fake)[_-]?\d*@example\.com$/i.test(email)) {
    return true;
  }
  if (email === 'test_subscriber_lock@example.com' || email === 'brandnew@example.com') {
    return true;
  }
  if (id && /^(subscriber|sub|user|demo|sample|fake)[_-]?\d*_example_com$/i.test(id)) {
    return true;
  }
  if (id === 'test_subscriber_lock_example_com' || id === 'brandnew_example_com') {
    return true;
  }
  if (email && !isValidEmailStrict(email)) {
    return true;
  }
  if (!email && id && !id.includes('@')) {
    return true;
  }
  return false;
}

function sqlEscape(value: string): string {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function loadAndNormalizeSubscribers() {
  const backupPath = path.join(process.cwd(), 'data', 'backup', 'subscribers.json');
  const unsubPath = path.join(process.cwd(), 'data', 'backup', 'unsubscribed_emails.json');

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }

  const rawSubs: RawSub[] = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));
  const rawUnsubsParsed: any = fs.existsSync(unsubPath)
    ? JSON.parse(fs.readFileSync(unsubPath, 'utf-8'))
    : {};

  const unsubMap = new Map<string, string>();
  if (Array.isArray(rawUnsubsParsed)) {
    for (const item of rawUnsubsParsed) {
      const email = String(item?.email || item || '').trim().toLowerCase();
      if (isValidEmailStrict(email) && !isSyntheticPlaceholderSubscriber({ email })) {
        unsubMap.set(email, item?.unsubscribedAt || item?.timestamp || new Date().toISOString());
      }
    }
  } else if (rawUnsubsParsed && typeof rawUnsubsParsed === 'object') {
    for (const [k, val] of Object.entries(rawUnsubsParsed)) {
      const v: any = val || {};
      const email = String(v?.email || k || '').trim().toLowerCase();
      if (isValidEmailStrict(email) && !isSyntheticPlaceholderSubscriber({ email })) {
        unsubMap.set(email, v?.unsubscribedAt || v?.timestamp || new Date().toISOString());
      }
    }
  }

  const deduped = new Map<string, RawSub>();
  for (const item of rawSubs) {
    if (!item || isSyntheticPlaceholderSubscriber(item)) continue;
    const email = String(item.email || '').trim().toLowerCase();
    if (!isValidEmailStrict(email)) continue;

    const id = email.replace(/[^a-z0-9]+/g, '_');
    const unsubAt = unsubMap.get(email) || item.unsubscribedAt || undefined;
    const isUnsub = Boolean(unsubMap.has(email) || item.subscribed === false || item.status === 'unsubscribed');
    const nowIso = new Date().toISOString();
    const subscribedAt = item.subscribedAt || item.createdAt || nowIso;

    const existing = deduped.get(email);
    const merged: RawSub = {
      ...(existing || {}),
      ...item,
      id,
      email,
      subscribed: !isUnsub,
      status: isUnsub ? 'unsubscribed' : 'active',
      subscribedAt: existing?.subscribedAt || subscribedAt,
      unsubscribedAt: isUnsub ? (unsubAt || nowIso) : undefined,
      updatedAt: item.updatedAt || nowIso
    };
    deduped.set(email, merged);
  }

  const cleanList = Array.from(deduped.values());
  const activeCount = cleanList.filter(s => s.subscribed === true && s.status === 'active').length;
  const unsubscribedCount = cleanList.filter(s => s.subscribed === false || s.status === 'unsubscribed').length;

  return { cleanList, activeCount, unsubscribedCount };
}

async function generateSqlFile(outSqlPath: string, cleanList: RawSub[]) {
  const lines: string[] = [
    '-- Generated idempotent restore SQL for Cloudflare D1',
    `-- Total clean subscribers: ${cleanList.length}`,
    ''
  ];

  for (const sub of cleanList) {
    const id = String(sub.id);
    const email = String(sub.email);
    const name = String(sub.name || '');
    const status = sub.status === 'unsubscribed' ? 'unsubscribed' : 'active';
    const subscribedAt = String(sub.subscribedAt || new Date().toISOString());
    const updatedAt = String(sub.updatedAt || new Date().toISOString());
    const dataJson = JSON.stringify(sub);

    lines.push(
      `INSERT INTO documents (collection, id, data, updated_at) VALUES ('subscribers', ${sqlEscape(id)}, ${sqlEscape(dataJson)}, ${sqlEscape(updatedAt)}) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`
    );
    lines.push(
      `INSERT INTO subscribers (id, email, name, data, status, subscribed_at, updated_at) VALUES (${sqlEscape(id)}, ${sqlEscape(email)}, ${sqlEscape(name)}, ${sqlEscape(dataJson)}, ${sqlEscape(status)}, ${sqlEscape(subscribedAt)}, ${sqlEscape(updatedAt)}) ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, data = excluded.data, status = excluded.status, updated_at = excluded.updated_at;`
    );

    if (status === 'unsubscribed') {
      const unsubAt = String(sub.unsubscribedAt || updatedAt);
      lines.push(
        `INSERT INTO suppression_registry (id, email, reason, source, created_at, updated_at) VALUES (${sqlEscape(`supp_${id}`)}, ${sqlEscape(email)}, 'unsubscribed', 'backup_restore', ${sqlEscape(unsubAt)}, ${sqlEscape(updatedAt)}) ON CONFLICT(email) DO UPDATE SET reason = 'unsubscribed', updated_at = excluded.updated_at;`
      );
    }
  }

  const absOut = path.resolve(process.cwd(), outSqlPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, lines.join('\n') + '\n', 'utf-8');
  console.log(`Generated D1 restore SQL at ${absOut} (${cleanList.length} clean records).`);
}

async function pushToRemoteApi(cleanList: RawSub[]) {
  const baseUrl = (process.env.TARGET_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const apiKey = process.env.ADMIN_API_KEY || '';
  const adminEmail = process.env.ADMIN_EMAIL || 'tonygists@gmail.com';
  if (!apiKey) {
    throw new Error('ADMIN_API_KEY environment variable is required for --push mode.');
  }

  const headers = {
    'Content-Type': 'application/json',
    'X-AppStore-API-Key': apiKey,
    'X-Admin-Email': adminEmail
  };

  console.log(`Cleaning up fake placeholder subscribers at ${baseUrl}...`);
  const cleanupRes = await fetch(`${baseUrl}/api/admin/cleanup-fake-subscribers`, {
    method: 'POST',
    headers
  });
  if (!cleanupRes.ok) {
    throw new Error(`Cleanup endpoint failed with HTTP ${cleanupRes.status}: ${await cleanupRes.text()}`);
  }
  const cleanupJson = await cleanupRes.json();
  console.log('Cleanup result:', cleanupJson);

  const chunkSize = 100;
  let totalRestored = 0;
  let totalSkipped = 0;

  for (let i = 0; i < cleanList.length; i += chunkSize) {
    const chunk = cleanList.slice(i, i + chunkSize);
    const res = await fetch(`${baseUrl}/api/admin/restore-subscribers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ subscribers: chunk })
    });
    if (!res.ok) {
      throw new Error(`Restore batch ${i / chunkSize + 1} failed with HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    totalRestored += Number(json.restoredCount || 0);
    totalSkipped += Number(json.skippedCount || 0);
    console.log(`Batch ${Math.floor(i / chunkSize) + 1}/${Math.ceil(cleanList.length / chunkSize)}: restored=${json.restoredCount}, skipped=${json.skippedCount}`);
  }

  console.log(`Remote restore complete: restored=${totalRestored}, skipped=${totalSkipped}.`);
}

async function main() {
  const args = process.argv.slice(2);
  const { cleanList, activeCount, unsubscribedCount } = loadAndNormalizeSubscribers();
  console.log(`Loaded ${cleanList.length} real deduplicated subscribers (${activeCount} active, ${unsubscribedCount} unsubscribed).`);

  const outIdx = args.indexOf('--out-sql');
  if (outIdx !== -1 && args[outIdx + 1]) {
    await generateSqlFile(args[outIdx + 1], cleanList);
  }

  if (args.includes('--push')) {
    await pushToRemoteApi(cleanList);
  }

  if (outIdx === -1 && !args.includes('--push')) {
    console.log('Specify --out-sql <path.sql> and/or --push to generate SQL or sync via admin API.');
  }
}

main().catch((err) => {
  console.error('Restore script failed:', err);
  process.exit(1);
});
