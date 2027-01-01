import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function read(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function run() {
  const worker = read('worker.ts');
  const pages = read('functions/api/[[catchall]].ts');
  const server = read('server.ts');
  const db = read('src/lib/db.ts');
  const panel = read('src/components/admin/NewsletterCampaignsPanel.tsx');

  // 1. Worker DELETE handler covers all 3 campaign types + parameterized deletes + stops in-flight tasks
  assert.ok(worker.includes("if (!subAction && method === 'DELETE')"), 'worker.ts missing DELETE /api/newsletter/campaigns/:id');
  assert.ok(worker.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaigns', campaignId)"), 'worker.ts missing parameterized newsletterCampaigns delete');
  assert.ok(worker.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaignRecipients', rid)"), 'worker.ts missing recipient cleanup on delete');
  assert.ok(worker.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterBroadcasts', campaignId)"), 'worker.ts missing broadcast delete');
  assert.ok(worker.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('scheduledNewsletters', schedId)"), 'worker.ts missing sched: delete');
  assert.ok(worker.includes("if (!latest) return true;"), 'worker.ts broadcast task must halt when deleted');
  assert.ok(worker.includes("if (!latestCampaignAfterLoop) return;"), 'worker.ts campaign task must halt when deleted');

  // 2. Pages DELETE handler mirrors Worker
  assert.ok(pages.includes("if (!subAction && method === 'DELETE')"), 'pages missing DELETE /api/newsletter/campaigns/:id');
  assert.ok(pages.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaigns', campaignId)"), 'pages missing parameterized newsletterCampaigns delete');
  assert.ok(pages.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterCampaignRecipients', rid)"), 'pages missing recipient cleanup on delete');
  assert.ok(pages.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('newsletterBroadcasts', campaignId)"), 'pages missing broadcast delete');
  assert.ok(pages.includes("env.DB.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind('scheduledNewsletters', schedId)"), 'pages missing sched: delete');
  assert.ok(pages.includes("if (!latest) return true;"), 'pages broadcast task must halt when deleted');
  assert.ok(pages.includes("if (!latestCampaignAfterLoop) return;"), 'pages campaign task must halt when deleted');

  // 3. Express DELETE handler mirrors Worker/Pages with admin auth
  assert.ok(server.includes("app.delete('/api/newsletter/campaigns/:id', async (req, res) => {"), 'server.ts missing DELETE /api/newsletter/campaigns/:id');
  assert.ok(server.includes("deleteCloudflareD1Doc('newsletterCampaigns', id)"), 'server.ts missing D1 campaign delete');
  assert.ok(server.includes("deleteCloudflareD1Doc('newsletterBroadcasts', id)"), 'server.ts missing D1 broadcast delete');
  assert.ok(server.includes("await deleteScheduledNewsletterDurable(schedId);"), 'server.ts missing scheduled delete');

  // 4. Client API helper
  assert.ok(db.includes('export async function deleteIndependentCampaign('), 'db.ts missing deleteIndependentCampaign');
  assert.ok(db.includes("method: 'DELETE'"), 'db.ts deleteIndependentCampaign must send DELETE');

  // 5. UI panel has per-card Delete, modal Delete, bulk select/delete, and in-app confirmation modal (no window.confirm)
  assert.ok(panel.includes('requestDeleteCampaigns([c])'), 'panel missing per-card Delete action');
  assert.ok(panel.includes('requestDeleteCampaigns([viewingCampaign])'), 'panel missing View Campaign modal Delete action');
  assert.ok(panel.includes('Delete Selected ('), 'panel missing bulk Delete Selected button');
  assert.ok(panel.includes('Delete Permanently'), 'panel missing confirmation modal primary action');
  assert.ok(!panel.includes('window.confirm'), 'panel must not use window.confirm');
  assert.ok(!panel.includes('window.alert'), 'panel must not use window.alert');

  console.log('All campaign delete checks passed!');
}

run();
