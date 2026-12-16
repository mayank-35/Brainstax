# Brainstax CRM release runbook

**16 December 2026 — conditional release approval.** The operator authorized the GitHub main push only after the mandatory checks. Render and Vercel release steps are manual. No production data migration is authorized.

## Release and rollback references

| Target | Recorded baseline | Recovery action |
|---|---|---|
| GitHub mayank-35/Brainstax | Local HEAD and remote main both verified at 49fa24ba6dd2830ca1fd300a1ae1a0d98a65ed04 before release | Keep the release SHA and this baseline. Do not force-push a rollback. |
| Render backend | Operator identified the successful commit 49fa24b. This is a Git SHA, not a Render deploy ID. | Find the matching successful deploy under Events or Deploys. Record its service-specific ID. Use Rollback to this deploy after authorization. |
| Vercel frontend | Operator identified deployment 4RwJHTAsx. Automatic builds disabled for brainstax and brainstax-pz4b. | Match the production domain to its project and verify the previous deployment there. Use that deployment's Instant Rollback. Do not release both projects by assumption. |

The operator confirmed Render Auto-Deploy Off, npm ci, npm start, /api/test, production mode and preserved database and JWT settings. Vercel main and the API URL were confirmed manually. Node 22.24.0 was available for QA. Backend package and lockfile require 22.x. Frontend has no Node pin and installed Vite requires ^20.19.0 or >=22.12.0. Verify the actual build runtimes and any provider overrides separately.

### Production read-only evidence

The local production configuration was used directly through the MongoDB driver without application startup or model initialization on the database. The 16 December check counted 46 documents across 15 collections. All 89 candidate index definitions matched, including all 20 additions relative to the baseline code. All 16 unique constraints were checked with zero duplicate groups. No index creation or destructive migration is indicated by these results. One contact lacks emailKey. Its stored email is normalized and the tenant-scoped existing-email check covers it. The partial index alone does not cover that record. Retain the application check. No record was changed.

The operator reports a same-day production backup restored to staging with 46 documents and zero failures. The maximum observed updatedAt was 2026-12-16 09:43:52.173 UTC (15:13:52.173 IST). Verify the recovery point covers that timestamp. Counts alone cannot prove backup currency or detect a deletion.

### Manual cutover after the approved push

1. Leave automatic deployments disabled. Record the exact new main SHA. Verify the selected Render service, backend root, environment scope, production frontend origin, runtime and rollback target. Use Manual Deploy, Deploy a specific commit and select that SHA.
2. Wait for Live. Stop on index, database or startup errors. GET the Render service URL plus /api/test and require status 200, success true and database Connected. Do not release the frontend on failure.
3. Select only the Vercel project serving the production domain. Verify the production API origin points to the healthy backend. Use Deployments, Create Deployment and select the new main SHA. Confirm Production scope. If an ignored build rule blocks the manual build, restore the prior rule only for the intended project after checking main still matches the approved SHA. Do not redeploy the old artifact.
4. Confirm the live frontend deployment SHA, domain and API destination. Use the approved account for login and read-only dashboard verification. Stop on a mismatch. Record both new deploy IDs, URLs and timestamps. Keep auto-deployment changes under operator control.

## Local staging handoff

The operator reports a successful Atlas staging restore of 46 documents with no failures and manual checks of all 12 modules including Admin and Employee. The local readiness probe on port 5001 returned HTTP 200 and connected. The running Vite module targets loopback port 5001 and the API allows its configured browser origin. Local backend configuration files have distinct Atlas hosts, database names, database credentials and JWT secrets. Hosted production identity and permissions have not been independently verified.

### Safe staging restart if needed

1. Leave the validated session running unless a restart is necessary. Plain npm start loads backend/.env. The saved frontend default points to port 5000. Do not assume either command selects staging automatically.
2. Before a future authorized restart, check the staging file is complete, uses only the intended staging credentials and points at the approved staging database. Use a clean PowerShell session with no inherited database, signing key, port, frontend URL or environment overrides. Node gives inherited settings precedence. The server also reads defaults from .env for missing values.
3. In backend on Node 22, set `$env:BIND_HOST='127.0.0.1'` for a local-only listener and run `node --env-file=.env.staging server.js`. Do not use this to inspect production. Verify the staging API readiness endpoint before opening the UI.
4. In a separate frontend shell run `$env:VITE_API_URL='http://127.0.0.1:5001'` then `npm run dev`. Confirm the browser origin matches FRONTEND_URL. Both local configurations share the browser origin. Use separate browser profiles to prevent session crossover. Verify the browser network destination before any staging write. Close the dedicated shells when finished.

## Final pre-deployment gates

- [ ] Freeze a complete candidate. Local main at 49fa24b tracks origin/main. No remote refresh was performed. The final review found 42 modified and 43 untracked files, nothing staged. HEAD is neither the candidate nor a verified rollback target. Include new models Company, Product, Proforma and Task, routes, services, UI, tests, tracker and both projects' manifests and lockfiles. A tracked-files-only commit would break startup and imports.
- [ ] Review `git status --short -uall`, `git diff --check`, `git diff --cached --check`, `git diff --cached --name-status` and `git ls-files -ci --exclude-standard`. The last should print nothing. Confirm the exact reviewed release SHA and run a full secret scan of candidate and history. Rotate any exposed credentials through approved procedures.
- [ ] Verify both hosting projects, linked repositories, root directories, branches, auto-deploy triggers, domains, deployed SHAs, previous deploy IDs and permissions before any push. A push may trigger both providers. No provider dashboard, vercel.json, render.yaml, local project link or deployment workflow was available for verification.
- [ ] Isolate staging data, credentials, JWT keys, URLs and hosting scopes. Check production configuration separately. Never promote a frontend compiled with the staging API URL.
- [ ] Reconcile the local restore and [module UAT](BRAINSTAX_UAT.md) evidence with the frozen candidate. Confirm production-specific index compatibility, recovery timing, rollback rehearsal and hosting checks. Record release owner, incident contact, window, downtime and data loss targets, approvers and evidence.
- [ ] Require explicit approval for the exact release, targets, index operations and any migration. Stop if any gate is unresolved.

### Git hygiene evidence

Before documentation, 106 text files and four binary assets were candidates. A text pattern scan found no obvious private keys, embedded credentials, authenticated URIs or token strings. No tracked ignored files or sensitive filenames in checked history patterns were found. This does not certify binaries or all historical contents. Actual backend and frontend .env files, dependencies, builds, .vercel and root figma-designs are ignored. Added exclusions for common key and credential files, QA reports, local test directories and backups. Keep backups outside Git. Review any .env.example for placeholders only. Keep backend/test source and application artwork. Ignore rules do not protect tracked or forcibly added files.

## Read-only provider comparison

These are expected settings inferred from the project. Actual hosted values remain unverified. Record names and match status only.

| Setting | Expected value or action |
|---|---|
| Vercel | Root frontend, Vite, npm ci, npm run build, output dist. Use supported Node 22 matching validation. Check production and preview scopes, branch, build logs, access and HTTPS. |
| VITE_API_URL | Public HTTPS API origin for the environment. Set at build time, preferably without /api. Local values are development settings. The fallback is localhost. Never expose secrets in VITE variables. |
| BrowserRouter | Hard refresh /dashboard and nested detail URLs. Verify the application loads and /assets returns JS/CSS. No checked-in SPA rewrite. If missing, review a frontend-root rewrite per [Vercel Vite guidance](https://vercel.com/docs/frameworks/frontend/vite) and test on staging. |
| Render | Web service root backend, Node 22.x, npm ci, npm start. Health path /api/test must return HTTP 200 with database connected. HTTP 503 stops release. Check branch, region, build logs, outbound database access and restart behavior. |
| NODE_ENV, PORT, BIND_HOST | Set NODE_ENV=production. Use the platform PORT. Leave BIND_HOST unset for 0.0.0.0. Loopback is for the local harness. |
| MONGO_URI | Server-only TLS connection to the correct transaction-capable database with restricted network access and least privilege. Verify who can create collections and indexes. |
| JWT_SECRET | Strong random server-only secret per environment, consistent across instances. Preserve the secret version for rollback. Rotation invalidates sessions. Verify HS256, one-day expiry, role, token version and active account and organization. |
| FRONTEND_URL | Exact frontend HTTPS origin without path. Setting it replaces the fixed default. If missing, production falls back to https://brainstax-pz4b.vercel.app. Verify ownership. Only one configured production origin is supported. Use a stable separate staging pair. |
| TRUST_PROXY | Only 1 enables one trusted hop. Verify actual proxy topology and client IP attribution. Per 15 minutes the configured limits are 1000 API requests, 10 login failures, 10 password changes and 5 registration requests. Public registration remains disabled. Process-local counters require review before scaling. Test limits in isolation only. |

Check log redaction, browser CSP, cache headers and TLS. Tokens are stored in browser storage. Attachments are held in MongoDB. Check storage growth, document sizes and proxy upload limits.

## Database compatibility and indexes

No explicit migration runner or mandatory destructive conversion was found. An offline comparison of Mongoose models to 49fa24b identified four new collections, 20 new indexes and no removed index definitions. No added required top-level paths were found on existing models. Individual historical records still require validation. Local tests used a MongoDB 7.0.24 replica set. Confirm hosted version and transaction support.

**Do not start the candidate against production for a read-only check.** Mongoose automatic index initialization is not globally disabled. Startup can write collections and indexes. Readiness alone does not prove index completion. Compare authorized listIndexes results with the model definitions, including key order, options, collation, partial filters and existing sales conversion, movement and billing uniqueness. Never run syncIndexes or drop conflicting indexes blindly. See [Mongoose initialization](https://mongoosejs.com/docs/guide.html#autoIndex) and [MongoDB uniqueness](https://www.mongodb.com/docs/manual/core/index-unique/).

### Seven new unique indexes

All keys are ascending in listed order. Missing fields may collide on non-partial keys.

| Collection | Keys | Preflight |
|---|---|---|
| companies | organizationId, key | Trim, lowercase and collapse whitespace in names. Check missing keys and collisions. |
| contacts | organizationId, emailKey | Partial on string emailKey. Compare trimmed lowercase source emails including unkeyed records. |
| products | organizationId, sku | Check uppercase trimmed SKUs per tenant. |
| proformas | organizationId, orderType, orderId | One document per source order and type, including cancelled documents. |
| rentalorders | organizationId, invoiceKeys | Partial when invoiceKeys.0 exists. Check normalized uppercase invoices[].number within and across orders. Multikey uniqueness alone does not detect duplicates inside one array. |
| rentalorders | organizationId, quotationId | Partial on ObjectId quotationId. Detect duplicate conversions and string IDs outside the filter. |
| tasks | previousId | Partial on ObjectId previousId. One successor globally per predecessor. Check tenant and recurrence chain integrity. |

### Thirteen new non-unique indexes

Each parenthesized group is a separate ascending index.

| Collection | Ordered keys |
|---|---|
| contacts | (organizationId, companyId) |
| quotations | (organizationId, customerId), (organizationId, assignedTo), (organizationId, quotationType, status), (organizationId, followUpDate), (organizationId, closingDate) |
| servicetickets | (organizationId, assignedUserId), (organizationId, status, due), (organizationId, isEscalated) |
| tasks | (organizationId, assignedTo, due), (organizationId, status, due), (organizationId, reminderEnabled, reminderAt), (organizationId, watchers.userId) |

### Data decision procedure

1. On an authorized isolated restore, inventory tenant and owner IDs, field types, legacy statuses, missing timestamps and versions, broken links and actual indexes. Restrict restored data and sanitize before UAT.
2. Group by each unique key under its partial predicate. Separately check normalized source values, missing keys and cross-tenant references. Record counts and stop on ambiguity. Never merge by company name alone.
3. Legacy emailKey and invoiceKeys may be absent. New writes do not cover all historical values. If gaps exist, require an approved idempotent backfill or equivalent duplicate-control policy before enabling affected writes. Rehearse per tenant with before/after counts and reversible mappings. No production migration has been run.
4. Validate approved pricing snapshots, installments, refunds, old rental rates, movements, receipts, attachment links, ticket history and recurring tasks. Do not reprice history or infer payment from status alone.
5. Rehearse building only missing indexes on the restore. Check duplicate-key failures, build duration and disk headroom. Capture before/after inventories and reconcile financial totals. Obtain separate approval for any production data or index work before startup.

## Backup and recovery gates

- [ ] Assign backup and recovery owners. Agree on maximum data loss (RPO) and downtime (RTO). Record retention, encryption, access controls and emergency contacts.
- [ ] Record live Vercel and Render deployment IDs, SHAs, domains, auto-deploy state, environment scopes and secret-manager version references. Preserve last known-good artifacts and configuration.
- [ ] Before any production writes, including index builds, require an approved consistent recovery point covering all tenant records, attachments, indexes and metadata. Verify point-in-time coverage or snapshot availability. Record UTC time and snapshot ID. For Atlas see [backup options](https://www.mongodb.com/docs/atlas/backup/cloud-backup/overview/).
- [ ] Restore into a separate restricted environment. Verify counts by tenant, indexes, links, decrypted file samples, status histories and financial totals. Measure recovery time. Never use a production restore as a drill.
- [ ] Confirm the previous application pair can read and safely update the upgraded schema. If incompatible, schedule a coordinated write freeze and prepare a forward fix.

## Deployment sequence after explicit approval

1. Prepare a clean checkout of the approved candidate. Run npm ci in backend and frontend. Run npm test in backend and npm run lint and npm run build in frontend. Use Node 22 and review all build output.
2. Check disk space and run the isolated integration harness per [the implementation tracker](BRAINSTAX_IMPLEMENTATION_TRACKER.md). QA dependencies are separate from production dependencies. Never use production credentials in the harness.
3. With staging approval, verify isolated database and environment scopes. Rehearse the index plan and deploy only the chosen SHA to staging Render. Check startup logs, readiness, index completion and transactions.
4. Build the same revision for Vercel staging with the staging API origin. Verify browser network destination, direct routes, lazy chunks, CORS and session invalidation. Complete UAT, restore drill and rollback rehearsal.
5. Before production, recheck approval, live configuration drift, backup evidence and operator availability. Confirm previous-client compatibility or pause traffic for a coordinated release. Freeze conflicting writes during approved data work.
6. Apply only approved database changes. Verify indexes and balances. Release the approved backend using [Render deployment controls](https://render.com/docs/deploys). Confirm readiness, logs, authentication and previous-client compatibility before proceeding.
7. Build and release the approved frontend with production-scoped variables. Check domain, TLS, asset loading, direct links and authorized read-only role and ledger views. Do not create production test records or submit external transactions.
8. During the agreed observation window monitor error rates, latency, 401/403/429 responses, duplicate keys, transaction retries, database load and balance discrepancies. Record both deployment IDs and the decision to close or revert.

## Rollback

Stop for tenant leakage, broken authentication, wrong totals, duplicate orders or bills, data loss, missing indexes, persistent readiness failures or broken critical screens. Restrict access and writes, pause rollout, preserve logs and capture post-cutover changes. Notify the incident owner and obtain rollback authorization.

1. Restore the known-good compatible pair. Normally restore the [Vercel deployment](https://vercel.com/docs/instant-rollback) first and then the [Render deployment](https://render.com/docs/rollbacks) if needed. If the prior UI is incompatible with the new API, keep traffic paused and restore both together.
2. Verify environment values, domains, auto-deploy state and secret versions separately. Code rollback does not reverse database writes. Leave additive indexes intact unless the approved recovery procedure requires otherwise.
3. If database recovery is necessary, obtain separate approval. Restore to an isolated target, reconcile every write since the snapshot, validate and switch only with authorization. Never overwrite newer transactions blindly.
4. Repeat readiness, tenant access, direct route, ledger and attachment checks. Reopen traffic only after sign-off. Record timestamps, RTO/RPO achieved, lost or replayed changes, incident owner and follow-up work.

