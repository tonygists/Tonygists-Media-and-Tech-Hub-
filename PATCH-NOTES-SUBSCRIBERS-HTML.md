# TonyGists subscriber and HTML management patch

This patch is limited to newsletter subscriber retrieval/restoration and HTML snippet API routing.

## Changes

1. `src/lib/db.ts`
   - `fetchApiWithWorkerFallback()` now treats both JSON and non-JSON HTTP 404/405 responses as route misses and retries the configured production Cloudflare Worker.
   - HTML snippet list, save/status, and delete requests now use the same Pages-to-Worker fallback as newsletter requests.
   - HTML delete now requires a successful JSON `{ "success": true }` response before clearing the UI cache.

2. `worker.ts`
   - The newsletter subscriber endpoint now fills missing subscriber records from the existing verified backup snapshot even if D1 is partially populated.
   - Existing D1 records are never overwritten by the snapshot.
   - Existing suppression/deletion records are respected; the three known unsubscribed addresses remain unsubscribed.

3. `functions/api/[[catchall]].ts`
   - The Cloudflare Pages Function uses the same idempotent missing-record-only restoration logic as the Worker, so either active API deployment behaves consistently.

4. Tests
   - Added a partial-D1 restoration test for the real subscriber backup.
   - Added an HTML Save/Delete test that simulates a Pages JSON 404 and verifies fallback to the Worker.

## Subscriber backup found in this project

`data/backup/subscribers.json` contains 1,368 records: 1,365 active and 3 unsubscribed. The server-side backup snapshot contains the same record count. The runtime restoration only inserts missing emails, preserves existing records, and respects the suppression registry. The live D1 contents have not been inspected from this environment.

## Deployment

No database migration is required for this patch. Do not run destructive migrations or reset D1.

Deploy the updated source to the Cloudflare API runtime(s) that your domain actually uses:

- If the site uses the Pages Functions router, deploy the updated Pages project with `functions/api/[[catchall]].ts` included and keep the existing D1 binding named `DB`.
- If the site uses the Worker entry point in `wrangler.jsonc`, deploy the updated Worker so `worker.ts` is current and keep its existing D1 binding named `DB`.
- If both Pages and the Worker are deployed and either can serve production API traffic, deploy both so their behavior remains consistent.

The existing `wrangler.jsonc` identifies the D1 database as `tonygists_db` with database ID `8a087eda-2b7e-4828-bddc-2b526057b742`. Verify that the production binding still points to that existing database before deployment; do not create a new database.

After deployment, sign in to the admin dashboard and refresh Newsletter Subscribers. The first successful subscriber GET request will insert any missing snapshot records into D1, without replacing records already there. Then test HTML create/save, refresh, and delete.

## Verification status

- TypeScript syntax transpilation passed for all five changed TypeScript files.
- The full npm test suite and production build were not run in this environment because project dependencies could not be installed (the `npm ci` attempt timed out).
- No live Cloudflare account was connected, and no production deployment or live D1 write was performed from this environment.
