# Newsletter subscriber reactivation fix

## What changed

- Added a durable Cloudflare D1 `newsletter_suppressions` table keyed by normalized email.
- Admin deletion and newsletter unsubscribe now write to the suppression ledger as well as the subscriber document.
- The Worker and Cloudflare Pages API both consult the ledger before bulk imports and ordinary subscriber writes.
- Explicit `/api/newsletter/resubscribe` and a fresh explicit `/api/newsletter/subscribe` opt-in clear the suppression entry.
- The D1 migration now inserts only missing subscriber records. It does not overwrite records already held by D1, and it skips suppressed email addresses.
- Subscriber-list reads fail closed if D1 is unavailable instead of returning the static authoritative backup as active subscribers.
- Direct reads of a suppressed subscriber no longer fall back to the static backup.
- The existing Node server suppression registry remains in place; its admin-delete path already records deleted email addresses.

## Deployment

1. Deploy the updated project to the same Cloudflare Worker / Pages target currently serving the newsletter API.
2. Confirm the `DB` D1 binding is present.
3. The new suppression table is created automatically when the Worker/Pages request initializes its D1 tables. No manual SQL migration is required.
4. After deployment, test with a disposable email: unsubscribe or delete it in the admin UI, run `/api/admin/d1-migrate`, then verify that it remains unsubscribed/deleted and is not counted as active. Also verify bulk import skips it.
5. Test the explicit resubscribe action and verify that it is restored only after that action.

## Validation notes

TypeScript syntax checks for the edited Worker and Pages router reported no parse errors. A full project typecheck/build could not be completed in this workspace because project dependencies and type packages are not installed; the global `tsc` reports missing dependency/type declarations elsewhere in the project.

The code changes do not modify or deploy your live Cloudflare environment. Deployment and the disposable-email test are still required.
