#!/usr/bin/env node
/**
 * Provision identical cryptographically secure INTERNAL_CONTINUATION_SECRET
 * across BOTH Cloudflare Worker (wrangler.worker.jsonc) and Cloudflare Pages
 * Functions (tonygists-media-tech-hub).
 *
 * - Generates a 384-bit CSPRNG secret in memory via Node's `crypto.randomBytes(48)`
 * - Pipes the secret directly into Wrangler's stdin without writing to disk or stdout
 * - Never logs, prints, or exposes the secret value
 */
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const WORKER_CONFIG = 'wrangler.worker.jsonc';
const PAGES_PROJECT = 'tonygists-media-tech-hub';
const SECRET_NAME = 'INTERNAL_CONTINUATION_SECRET';

function runWrangler(args, stdinText) {
  return spawnSync('npx', ['wrangler', ...args], {
    input: stdinText,
    encoding: 'utf8',
    stdio: [stdinText !== undefined ? 'pipe' : 'inherit', 'pipe', 'pipe'],
  });
}

function main() {
  const dryRun = process.argv.includes('--check');

  // Quick env check before invoking wrangler CLI if neither token nor interactive login exists
  const hasTokenEnv = Boolean(process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN);
  const whoami = runWrangler(['whoami']);
  const whoamiOut = `${whoami.stdout || ''}\n${whoami.stderr || ''}`;
  const isUnauthenticated =
    whoami.status !== 0 ||
    /not authenticated|wrangler login|not logged in|authentication error/i.test(whoamiOut);
  if (isUnauthenticated && !hasTokenEnv) {
    console.error('❌ Cloudflare Wrangler is not authenticated.');
    console.error('   Run `npx wrangler login` or export `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, then re-run:');
    console.error('   npm run cf:set-continuation-secret');
    process.exit(1);
  }

  if (dryRun) {
    console.log('✅ Wrangler authentication verified. Ready to provision INTERNAL_CONTINUATION_SECRET.');
    process.exit(0);
  }

  // Generate a fresh 384-bit CSPRNG secret purely in memory (never logged or saved to disk)
  const secret = crypto.randomBytes(48).toString('base64url');
  if (!secret || secret.length < 48) {
    console.error('❌ Failed to generate cryptographically secure random secret.');
    process.exit(1);
  }

  console.log(`🔐 Configuring ${SECRET_NAME} for Cloudflare Worker (${WORKER_CONFIG})...`);
  const workerRes = runWrangler(
    ['secret', 'put', SECRET_NAME, '--config', WORKER_CONFIG],
    `${secret}\n`
  );
  if (workerRes.status !== 0) {
    console.error('❌ Failed to set Worker secret.');
    if (workerRes.stderr) console.error(workerRes.stderr.trim());
    process.exit(1);
  }
  console.log(`✅ Cloudflare Worker secret ${SECRET_NAME} configured.`);

  console.log(`🔐 Configuring ${SECRET_NAME} for Cloudflare Pages (${PAGES_PROJECT})...`);
  const pagesRes = runWrangler(
    ['pages', 'secret', 'put', SECRET_NAME, '--project-name', PAGES_PROJECT],
    `${secret}\n`
  );
  if (pagesRes.status !== 0) {
    console.error('❌ Failed to set Cloudflare Pages secret.');
    if (pagesRes.stderr) console.error(pagesRes.stderr.trim());
    process.exit(1);
  }
  console.log(`✅ Cloudflare Pages secret ${SECRET_NAME} configured.`);
  console.log('✅ Identical cryptographically random INTERNAL_CONTINUATION_SECRET provisioned on both Worker & Pages.');
}

main();
