import assert from 'node:assert/strict';
import {
  BACKUP_SUBSCRIBERS_SNAPSHOT,
  BACKUP_UNSUBSCRIBED_EMAILS,
} from '../src/data/backupSubscribersSnapshot';
import {
  buildMissingBackupSubscriberRecords,
  executeD1StatementsResilient,
  isPermanentlyDeletedSuppression,
  mergeBackupUnsubscribedIntoSuppressionMap,
  mergeSubscribersPreferringLive,
} from '../src/lib/subscriberSnapshotHydration';

async function runTests() {
  // 1. Full snapshot hydrates cleanly with zero loss when D1 starts empty and suppression read fails
  const emptySupp = new Map<string, any>();
  const effectiveSupp = mergeBackupUnsubscribedIntoSuppressionMap(emptySupp, BACKUP_UNSUBSCRIBED_EMAILS);
  const missingAll = buildMissingBackupSubscriberRecords([], effectiveSupp, BACKUP_SUBSCRIBERS_SNAPSHOT);

  assert.equal(
    missingAll.length,
    BACKUP_SUBSCRIBERS_SNAPSHOT.length,
    'Every real subscriber in BACKUP_SUBSCRIBERS_SNAPSHOT should be hydrated when D1 is empty'
  );
  assert.ok(missingAll.length >= 1300, `Expected 1300+ real subscribers, got ${missingAll.length}`);

  // 2. Known backup unsubscribed emails stay strictly unsubscribed even if D1 suppression table failed to load
  const unsubKeys = Object.keys(BACKUP_UNSUBSCRIBED_EMAILS).map((e) => e.trim().toLowerCase());
  assert.ok(unsubKeys.length > 0);
  for (const unsubEmail of unsubKeys) {
    const rec = missingAll.find((r) => r.email === unsubEmail);
    assert.ok(rec, `Unsubscribed record ${unsubEmail} should still exist in directory`);
    assert.equal(rec.subscribed, false, `${unsubEmail} must remain subscribed=false`);
    assert.equal(rec.status, 'unsubscribed', `${unsubEmail} must remain status=unsubscribed`);
  }

  // 3. Permanently deleted records (admin_deletion & admin_data_deletion) are NEVER resurrected
  const sampleEmail = String(BACKUP_SUBSCRIBERS_SNAPSHOT[0].email).trim().toLowerCase();
  const sampleEmail2 = String(BACKUP_SUBSCRIBERS_SNAPSHOT[1].email).trim().toLowerCase();
  const sampleEmail3 = String(BACKUP_SUBSCRIBERS_SNAPSHOT[2].email).trim().toLowerCase();
  const suppWithDeletes = new Map(effectiveSupp);
  suppWithDeletes.set(sampleEmail, { email: sampleEmail, reason: 'deleted', source: 'admin_deletion' });
  suppWithDeletes.set(sampleEmail2, { email: sampleEmail2, reason: 'removed', source: 'admin_data_deletion' });
  suppWithDeletes.set(sampleEmail3, { email: sampleEmail3, reason: 'unsubscribed', source: 'email_link' });

  assert.equal(isPermanentlyDeletedSuppression(suppWithDeletes.get(sampleEmail)), true);
  assert.equal(isPermanentlyDeletedSuppression(suppWithDeletes.get(sampleEmail2)), true);
  assert.equal(isPermanentlyDeletedSuppression(suppWithDeletes.get(sampleEmail3)), false);

  const missingAfterDeletes = buildMissingBackupSubscriberRecords([], suppWithDeletes, BACKUP_SUBSCRIBERS_SNAPSHOT);
  assert.equal(
    missingAfterDeletes.length,
    BACKUP_SUBSCRIBERS_SNAPSHOT.length - 2,
    'Deleted records must be excluded from backup hydration'
  );
  assert.equal(missingAfterDeletes.some((r) => r.email === sampleEmail), false);
  assert.equal(missingAfterDeletes.some((r) => r.email === sampleEmail2), false);
  const rec3 = missingAfterDeletes.find((r) => r.email === sampleEmail3);
  assert.equal(rec3?.subscribed, false);
  assert.equal(rec3?.status, 'unsubscribed');

  // 4. mergeSubscribersPreferringLive prevents empty/lagging D1 read from collapsing directory to 0 while honoring live state
  const liveUnsubOverride = {
    id: 'live_override_1',
    email: sampleEmail3,
    subscribed: false,
    status: 'unsubscribed',
    updatedAt: '2026-12-31T00:00:00.000Z',
  };
  const merged = mergeSubscribersPreferringLive([liveUnsubOverride], [], missingAll);
  assert.equal(merged.length, BACKUP_SUBSCRIBERS_SNAPSHOT.length, 'Live partial read + missing backup must retain all subscribers');
  const mergedRec3 = merged.find((r) => r.email === sampleEmail3);
  assert.equal(mergedRec3?.id, 'live_override_1', 'Live DB record must take priority over backup record');
  assert.equal(mergedRec3?.subscribed, false);

  // 5. executeD1StatementsResilient falls back to per-statement run when batch chunk fails
  let executedCount = 0;
  const mockDb = {
    async batch(_stmts: any[]) {
      throw new Error('UNIQUE constraint failed: subscribers.email');
    },
  };
  const statements = [
    { async run() { executedCount++; } },
    { async run() { throw new Error('single bad row'); } },
    { async run() { executedCount++; } },
  ];
  const result = await executeD1StatementsResilient(mockDb, statements, 2);
  assert.equal(result.succeeded, 2, 'Two valid statements must still succeed despite failing batch chunk and one bad row');
  assert.equal(result.failed, 1);
  assert.equal(executedCount, 2);

  // 6. Range 1-240 on 1365 active eligible subscribers plans 240 recipients in 1 batch
  const { computeBatchDistributionPlan } = await import('../src/lib/newsletterScheduling');
  const dist = computeBatchDistributionPlan(1365, 240, 1, 240);
  assert.equal(dist.startSerial, 1);
  assert.equal(dist.endSerial, 240);
  assert.equal(dist.targetRecipientCount, 240);
  assert.equal(dist.batchSize, 240);
  assert.equal(dist.totalBatches, 1);

  // 7. Worker & Pages eligibility helpers both invoke backup hydration before reconciling
  const fs = await import('node:fs');
  const workerSrc = fs.readFileSync('worker.ts', 'utf8');
  const pagesSrc = fs.readFileSync('functions/api/[[catchall]].ts', 'utf8');
  assert.match(workerSrc, /async function getEligibleSubscribersWorker[\s\S]{0,600}hydrateBackupSubscribersInD1\(/);
  assert.match(pagesSrc, /async function getEligibleSubscribersPages[\s\S]{0,600}hydrateBackupSubscribersInD1Pages\(/);

  console.log(`✅ All subscriber hydration & range scheduling tests passed (${missingAll.length} real subscribers, ${unsubKeys.length} unsubscribed preserved, range 1-240 -> 240 recipients).`);
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
