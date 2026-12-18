# Brainstax implementation tracker

The current review supersedes the earlier checkpoints below. The [Sales Team Flow](https://www.figma.com/design/sDML9dtPpQILuSXrGTBIJV/Brainstax-me?node-id=1-1301) inventory records design states. Repeated variants do not imply separate application routes.

## Production preflight - 16 December 2026

Conditional push approval and manual provider settings supersede the earlier hosting notes. See [rollback references and manual cutover](BRAINSTAX_DEPLOYMENT.md). GitHub main and the previous backend were at 49fa24b. The operator identified frontend deployment 4RwJHTAsx. Render Auto-Deploy and automatic builds for both Vercel projects were reported disabled.

Read-only production inspection counted 46 documents in 15 collections and matched all 89 expected index definitions. No duplicate groups were found for 16 unique constraints. One legacy contact is covered by the existing scoped normalized email check, outside the partial emailKey index. No index or record writes were performed. Final backup timing and hosted runtime evidence belong in the release record before push.

## Final readiness review - 16 December 2026

**Local validation passed. Production remains on hold.** This review supersedes the earlier open local staging and restore items. See the [deployment and rollback runbook](BRAINSTAX_DEPLOYMENT.md) and [UAT record](BRAINSTAX_UAT.md).

* The operator confirmed the Atlas staging restore completed with 46 documents and zero failures. All 12 modules were checked manually, including Admin and Employee functionality. No independent document recount or item-by-item sign-off was inferred.
* Read-only local verification found distinct default and staging Atlas hosts, database names, credentials and JWT keys. The staging readiness endpoint on 5001 returned HTTP 200 and connected. The running Vite client targets loopback 5001 and staging allows its browser origin. The saved client default is 5000. Plain backend startup loads .env. Follow the dedicated restart procedure and separate browser profiles because both local configurations share an origin.
* Node 22.24.0 passed ESLint, the Vite production build (341.68 kB entry, 114.58 kB gzip), 14 of 14 unit tests, disposable replica-set regression and Chrome integration workflows. Production-mode loopback checks passed for startup, readiness, CORS, missing-session rejection, headers and login rate limiting. Disk space was checked before MongoDB startup. No Atlas records were used by the regression harness. The QA build targets loopback and must never be published.
* Local main at 49fa24b has 42 modified and 43 untracked files, nothing staged. Required new models, routes, shared services and UI files must be included in the release review. Git whitespace and ignore checks passed. A candidate scan covered 108 text files and four binaries with no matching local credential values. Pattern scanning of text found no obvious secrets. This is not a full historical secret audit.
* The offline model comparison reconfirmed 20 additional indexes including seven unique definitions and no removals. Verify live index predicates, duplicates and legacy contact and rental invoice keys before candidate startup. Mongoose can create indexes during initialization.
* Before release, confirm the exact SHA and auto-deploy behavior, Render and Vercel environment scopes, actual production database identity, recovery point, rollback deployment IDs, compatibility and approval. Local staging does not establish hosted configuration or production recovery timing. No production connection, deployment, push or external transaction was performed.

## Release review - 16 December 2026

This section supersedes earlier bundle, visual review, browser and watcher coverage notes. All test data was synthetic and local. No deployment or production database access.

### Functionality and visual checks

* Added rental billed, received and outstanding cards using visible non-cancelled rental invoice rows and recorded receipt references. Amounts use integer paise. Security deposits, proformas, orders without invoices and legacy payment flags alone do not count as invoice receipts. Dashboard finance remains all-time. Analytics date filters continue to apply to leads, quotations and proformas.
* Reconciled the sales order and billing ledger against dashboard and customer history. The test order showed INR 47.00 subtotal, INR 10.00 freight, INR 6.15 tax, INR 63.15 invoiced, INR 23.19 collected and INR 39.96 outstanding. Checked pending and completed refunds separately and net receipts after refund. Rental invoices showed INR 70 billed, INR 50 received and INR 20 due. The other organization saw zero rental billing. These are controlled fixtures, not an audit of historical balances.
* Compared selected local sign-in, Sales Dashboard, My Tasks, Mark as Complete, Revise Quote and sales, rental and proforma approval exports with browser captures. Reviewed typography, padding, tab controls, popup validation and approval history. Adjusted narrow task cards, form spacing, proof selection and the rental approval timeline. Completion time and actor remain server-controlled. Fixed a 19 px overflow on the 320 px task page.
* Visually checked rendered A4 sales quotation, sales order, rental quotation, rental revision, rental order and proforma samples. Fixed missing sales order freight, made sales discounts and GST explicit, added rental page numbering and proforma print margins. Each sample fit on one page. Long and multilingual documents, physical printers and pixel-level equivalence across every design state remain unverified. The current dashboard and task cards include additional metrics and the approval views use stored history. The login artwork follows the alternate sign-in variant.
* Tested adding and removing an authorized watcher through the browser, blocking completion without proof, selecting proof, completing, persisting the proof ID and hiding Delete on the linked attachment. The API also rejects proof deletion. Watchers remain monitoring metadata with no implicit access grant.
* Protected pages now load on demand. The production entry changed from 1759.68 kB to 341.68 kB minified (114.58 kB gzip), about 81% smaller. Chart and PDF chunks are 456.98 and 428.73 kB respectively. These are individual asset sizes. Total application assets still load across multiple routes.
* Passed 14 backend unit tests, frontend ESLint, production build, git diff --check and isolated MongoDB transaction tests. Chrome and Edge passed the complete integration suite, including five screen widths from 320 to 1440 px. At 320, 768 and 1280 tested dashboard, tasks, leads, tickets and settings. At 390 tested eight screens. Desktop flows ran at 1440. Chrome and Edge share Chromium. Firefox 147 also rendered sign-in and passed employee dashboard, tasks, leads and ticket smoke tests at 768 px. CRM_FIREFOX points to a local Firefox executable for the optional Playwright BiDi run. Safari and real mobile devices remain untested. The final Edge and Firefox checks ran on Node 22.24.0.

### Deployment configuration and outstanding checks

* Tested production-mode Express startup against a separate local replica-set database. Verified the health response, allowed frontend origin, rejection of a development origin, frame protection, missing-token rejection and HTTP 429 on the eleventh invalid login submission. CRM_SERVER_CHECK=1 enables this test on loopback port 4179. CRM_BROWSER selects the Chromium channel. CRM_PREVIEW_PORT can override 4178 when it matches the build.
* Set NODE_ENV=production on the backend. Node 22, npm start, a transaction-capable MongoDB URI in MONGO_URI and a securely generated JWT_SECRET are required for the reviewed setup. The middleware checks HS256, account and organization state, role and token version. Tokens expire after one day. Browser storage remains accessible to page scripts. Review the hosting content security policy and secret rotation before release.
* FRONTEND_URL should contain the exact HTTPS frontend origin. Setting it replaces the prior hardcoded origin in production. If absent, the original Vercel origin remains the fallback. Production bootstrap errors omit raw exception messages. PORT defaults to 5000. BIND_HOST defaults to all interfaces and the harness sets loopback. TRUST_PROXY=1 assumes a single trusted proxy hop. Verify forwarding and real client IPs on the host. The 15-minute limits include 1000 API requests, 10 login failures, 10 password change requests and 5 registration requests (public registration disabled). Counters are process-local. Multi-instance deployments need coordinated limits.
* Build frontend with VITE_API_URL set to the intended HTTPS backend and serve dist with SPA deep-link fallback. Do not publish the local QA build, which targets loopback. Validate host-specific TLS, CORS, proxy limits, direct route reloads, backups, rollback and large datasets before production approval. Live hosting configuration was not accessed.

### External services awaiting approval

* Email delivery and OTP recovery remain separate provider work. No messages were sent.
* Calls remain manually logged. No telephony, automatic recording, bank verification or payment processing was connected. Security and payment entries remain staff records.

## Current implementation review - 16 December 2026

|Area|Working implementation|Remaining work or verification|
|---|---|---|
|1-2 Sales quotes and orders|Quote pricing, conversion, approvals, movements, billing and receipts|Visual parity, legacy orders and PO file checks|
|3 Rental quotations|Rental dates, pricing, revisions, collaboration, approval, cancellation, conversion, PDF and draft email|Visual parity and external client checks listed below|
|4 Rental orders|Details, assignment, approvals, movement, partial returns, billing, receipts, agreement, security, manual guarantee records, deadlines, cancellation, PDF and print|See Phase 4 update for limits|
|5 Proforma|Scoped list, filters, totals, draft editing, revision, approval, cancellation, collaboration, receipt history, print and finance queue|See current report below|
|6 Leads|Sales and rental filters, sorting, mobile cards, details, status history, assignment, products, notes, files, manual call outcomes, events, follow-ups and quotation links|In-app reminders only. Salesperson assignment does not transfer ownership.|
|7-8 Companies and contacts|Search, sorting, status, addresses, linked leads and quotes, sales and rental history, balances, notes and files|Legacy link review, large datasets and visual parity|
|9 Tasks|Assignment, checklist, recurrence, reminders, comments and completion|Watcher delivery is outside the current monitoring workflow|
|10 Tickets|Escalation, task gating, resolution history, closure and reopening|More coverage for concurrent status and escalation edits|
|11-12 Dashboard and shared UI|Date filters, scoped analytics, sidebar, login, session changes, settings and role checks|Historical ledger review and additional browser coverage remain open|

### Local verification after manual changes - 16 December 2026

* Reviewed the working tree, changed route registrations, models, shared UI, local test harness and previous checkpoints. Preserved existing uncommitted work. No push, deployment, production connection or data migration.
* Reviewed contact sheets for all 302 PNGs under figma-designs. Compared feature groups against routes and components, sampled the production build in Chrome and checked eight mobile screenshots. The exports include many menu, form, popup and repeated state variants. This is a coverage review. Exact layout, typography and every interaction have not been verified against each frame. Approval and PDF layouts still differ. Public sign-up, OTP recovery, external messaging and telephony designs require separate provider and access decisions.
* Fixed conflicting token selection in Lead Overview, stale protected views on browser storage changes, overdue ticket refresh, initial data loading and the narrow Leads table. Rejected null lead stages, invalid types, conflicting company links and impossible event dates. Preserved employee ownership checks and active organization boundaries.
* Backend npm test passed 14/14 pricing and revision checks. Syntax checks passed on 51 backend files. Frontend npm run lint passed with zero warnings. Vite production build passed with a main chunk warning around 1.76 MB minified. git diff --check passed.
* backend/test/sales.integration.js passed on a disposable MongoDB 7.0.24 replica set with synthetic organizations after checking available space. Tested login success and failure, missing credentials, password and account status revocation, employee and admin permissions, owner scope, cross-tenant denials and dashboard date boundaries. The harness mounts application routes on a loopback Express server. Production proxy, CORS, rate limits and production data were outside this run.
* Lead checks cover stale edits, inactive records, required loss reason, reactivation, follow-up closure, duplicate events, assignment, manual call history, notes and scoped file access. Two concurrent rental quotation submissions returned one creation and one conflict. Chrome created a sales quote from a lead and checked linked product quantity and price.
* Protected completion proof from later removal in the shared attachment API and UI. Verified the deletion conflict, proof retention, custom three-day interval, watcher permissions and duplicate watcher rejection. Watchers do not gain record access. Verified weekly recurrence, checklist gating, task comments, pending reminders and concurrent completion with one successor per occurrence across January 31, February 29 and March 31. Ticket tests cover blocked direct resolution, linked-task completion, escalation permissions, creator/admin closure and reopening.
* Rechecked quotation revisions, GST, freight, discounts, partial billing, returns and duplicate requests, company history, proformas, rental movements, agreements, security records, extensions, cancellation, PDFs and drafts. No real payment, bank check, phone call or outbound message was performed.
* Chrome production preview passed at 1440 x 1024. At 390 x 844 checked dashboard, lead list and details, tasks, ticket list and details, settings and user management for page overflow. Tested sidebar links, analytics period selection, mobile lead sorting, details navigation and redirect after switching from admin to employee.
* Reproduction uses backend npm run test:integration with mongodb-memory-server-core 10.4.3 available on NODE_PATH. Browser coverage also requires playwright-core 1.55.0, local Chrome and CRM_PREVIEW pointing to a temporary Vite build with VITE_API_URL set to http://127.0.0.1:4178. Optional CRM_CAPTURE writes synthetic mobile screenshots outside the build. No production environment file is needed.
* Unit, build and Chrome integration checks passed on Node 26.14.0 and on the declared Node 22 line (22.24.0). Deployment remains unapproved. Cross-browser testing, large datasets, load testing, legacy data compatibility and external integrations remain open.

### Rental order details update - 16 December 2026

* Reviewed the local order, movement, return, billing, approval, escalation, assignment, agreement, security and BG exports. Reused RentalOrder, RentalMovement, the review route, shared notes and attachment handling, scoped assignee picker data and the PDF libraries.
* The detail screen shows customer and quotation links, product codes, quantities, daily rates, discounts, freight, GST, totals, payment references and due dates. The existing activity feed records staff actions. The PDF includes order, movement and billing information. Print opens the generated PDF in the browser.
* POST /api/rental-movements/order/:id/events records per-product dispatches, deliveries and returns with dates, quantities, remarks, challan references and return condition. Events and order updates commit together. Existing whole-order movements supply initial quantities. An item-tracked movement must continue through order details. Ineligible, excessive, stale and out-of-sequence changes are rejected.
* POST /api/rental-orders/:id/review keeps Admin decisions, employee escalation, rejection and resubmission. Admin salesperson assignment records responsibility without transferring ownership or granting access. Extensions change the return deadline and movement in one transaction. Original dates, rates, totals and billing limits remain intact. Additional days do not generate charges. Overdue days are calculated on read using UTC dates.
* An Admin may cancel an unpaid pending rental with a reason. Movements, invoices, active proformas, held security and unresolved guarantees block cancellation. Proforma creation coordinates with cancellation. Approved quotation snapshots and converted quotation history remain intact.
* Agreement documents use existing attachments. Linked files are protected from deletion. Security returns are cumulative. The BG export describes background checks. Separate Admin bank guarantee records store externally established outcomes and opaque references. No bank calls, payment collection or identity uploads were added. Billing records whole-invoice receipts with an external reference. New normalized invoice numbers are unique within the organization. Legacy invoice arrays are checked without rewriting them.
* Passed 14 pricing and quotation unit tests, ESLint on seven targeted frontend files, the production Vite build, disposable MongoDB replica-set integration and headless Chrome. The build retains the large chunk warning. Tests exercised scope and role checks, escalation, rejection, approval, assignment, mixed legacy and item tracking, excess returns, duplicate billing races, deadline extensions, overdue dates, cancellation blockers, signed document protection, security returns, external status recording, PDF download and print preview. Rental quotation creation, revision, pricing, approval, cancellation, conversion, PDF and draft email regression checks passed. The isolated harness uses a smaller WiredTiger journal to fit local disk space. No production connection or deployment.
* Limits include manual external checks, no partial receipts within a single invoice, no automated extension fees, no new departmental roles or electronic signatures, and no background notifications. Physical printer output, multilingual PDFs, exact mobile design parity and high-volume histories remain unverified.

### Rental quotation update - 16 December 2026

* Reviewed the two Sales/Rental Quote overview exports and five child screens. The rental switch uses /quotations?type=rental. Search includes quote number, contact, company, product, SKU, HSN, project and assignee. Rental window filters include overlapping periods. Dates, duration, customer, status, city, entity, assignee and value are sortable.
* The customer and lead selectors use scoped records. The catalog shows daily rental rates. Billable days include both dates. Line discounts apply after multiplying quantity by daily rate and duration. Freight is charged once with its own GST rate. The details and PDF show daily rates, discounts, GST and rental dates.
* Reused activity, notes, attachments and revision snapshots. The detail page supports marking a draft sent, Admin approval or rejection, cancellation with a reason and conversion. Opening a customer email draft does not send it or change status. Conversion rechecks approved amounts and creates one linked rental order in Pending Approval with the approved dates, lines, freight mode and tax rates.
* Passed 14 unit tests, targeted ESLint and a production Vite build. Vite reported a large bundle warning. Disposable MongoDB and headless Chrome covered rental catalog creation, search and filters, date changes and revision snapshots, stale writes, denied role and tenant access, notes, upload, cancellation, approval, conversion, duplicate prevention and sales regression flows. Verified current and historical PDF downloads and inspected the draft recipient and duration without sending mail.
* Pending checks include exact visual parity across screen sizes, long multilingual PDF layouts and external mail client behavior. No production data changes or deployment.

### Company and customer management - 16 December 2026

* Reviewed the local Customers, Customer Details, Company, Add Company and Contact Book exports. Reused Company, Contact, the existing routes, shared dialogs, notes, attachments and history service.
* The company directory searches contacts and company details, filters by city, status and billed balances, and sorts by column. Contact Book supports search, type and status filters plus sortable fields. Company forms support activation, contact information, separate billing and shipping addresses, address copying, preferences and Admin-managed finance fields.
* Company overview links existing unassigned contacts or opens contact creation. Company and contact profiles show leads, quotations, products, order and receipt history with source links, activity, notes and files. Sales and rental outstanding amounts include unpaid billed amounts only. Gross receipts do not subtract returns.
* Leads and direct sales orders can select an active customer. Quotations inherit linked addresses. History uses scoped contact IDs and follows lead and quotation links for older conversions. Duplicate checks use normalized company names and contact emails within an organization. Contacts with linked transactions or leads can be deactivated instead of deleted.
* Verification passed for 12 unit tests, ESLint on eight pages, Vite production build, isolated MongoDB replica-set integration and headless Chrome. Coverage includes role and tenant boundaries, duplicate and stale updates, contact linking, sales and rental receipts, notes, attachment upload/download/removal, company creation and deactivation, filters and customer selection. Vite reported a large bundle warning.
* Pending review covers ambiguous legacy names and duplicate emails, large-list performance, mobile layout and exact Figma styling. No automatic record merging or historical snapshot rewrites. Risk scoring, tax identifiers and bank account fields from the exports are outside this update.

### Proforma update - 16 December 2026

* Reviewed the live list frame and local PNG exports after the Figma Starter limit. Reused the existing page, scoped router, model and order billing. Filtered financial cards exclude cancelled records. A partial bill leaves the record in the finance queue until fully billed.
* Duplicate copies editable terms and due date to a different eligible order. Prices remain locked to the source. Admin cancellation requires a reason, is blocked after billing and leaves the source order unchanged. Revisions reset delivery and finance flags.
* Customer email opens a draft. Staff confirm sending manually. Finance is a scoped filter. No automatic delivery, PDF attachment to email, external finance integration or new role. Full visual parity, risk metrics, custom fields, approval signatures, attachment metadata controls and historical trend cards remain pending.
* Passed 12 unit tests, targeted ESLint, Vite, isolated replica-set and headless Chrome checks including rental receipts, employee and tenant isolation, partial and full billing, PDF generation and upload. Printed layout and attachment download/delete still need manual review.

## Current checkpoint · approved pricing and order dependencies

The product, pricing and cancellation decisions below supersede earlier blockers. Local figma-designs is ignored and had zero tracked paths. No production connections or migrations.

### Phase 1 implementation report

* Implemented the outstanding catalog search and Admin editor, product metadata, one-level bundles, HTTPS gallery links, activation, quote pricing, line discounts, freight, cancellation reasons, activity and multi-line conversion. Existing single-item documents remain readable. Employee access remains owner-scoped for sales records. Catalog reads are company-wide for active products.
* New backend/models/Product.js, backend/routes/productRoutes.js and backend/services/{pricing,salesItems}.js. Mounted /api/products (GET, Admin POST and PUT /:id) and POST /api/products/preview in backend/server.js. Updated Quotation model and routes including POST /api/quotations/:id/cancel. Frontend additions are ProductCatalog.jsx and useSalesPricing.js, integrated in Quotations.jsx and QuotationDetails.jsx. Also changed .gitignore.
* Money uses paise. Fixed discounts are per line, percentage discounts apply before GST, and freight has its own selectable rate. Allocate freight by net value or quantity for a zero net order. Bundle price is the parent price. Draft actions do not send communications. Catalog images are links, not binary uploads.
* Tests in backend/test/pricing.test.js and quotationRevision.test.js passed 12 checks. Standalone backend/test/sales.integration.js passed with temporary mongodb-memory-server-core and playwright-core using a disposable MongoDB replica set and headless Chrome. Exercised real JWT middleware, company/employee isolation, duplicate SKU, cancellation, revision, multi-item conversion, direct order, partial bills, competing duplicate requests, payment recording, excess returns and return approval. Browser exercised catalog lookup, notes, revision submission/history and invoice details. Vite build and targeted lint passed. Compared list and Notes screenshots with PNGs. Differences include shared shell, density, extra actions and the converted-order banner. Other screen sizes, all file types, external drafts, PDF output and pixel parity remain unverified.

### Phase 2 in progress

* New backend/routes/orderLedger.js and frontend/src/components/OrderLedger.jsx. Updated SalesOrder, SalesBilling, SalesReturn models and routes, dashboard totals and SalesOrders, SalesOrderDetails, SalesBilling pages. POST /api/sales-orders/:id/ledger serializes partial billing, manual payment recording, returns and cancellation requests/decisions. The existing unique billing record contains separately identified installments. Only admins can record an already received payment or decide cancellation. A linked bill blocks cancellation. Legacy one-product billing continues on its existing routes.
* Added order movement, PO and scoped collaboration tabs via OrderWorkspace.jsx, recordFields.js, recordTools.js, recordNotes.js and orderFulfillment.js. Reused validated attachment transport and shared notes. POST /api/sales-orders/:id/fulfillment records PO details or shipped/delivered quantities. API tests passed for PO, notes, dispatch overrun rejection and delivery. Chrome verified Movement and Billing. Build and targeted lint passed. Untested PO file drag/drop, attachment size boundaries and legacy form paths. The existing approval process is preserved. Approval summary and document layout still differ from Figma.
### Phase 3 implementation report

* Reviewed both Rental Quote overview PNGs and all five child PNGs. Shared the listing and detail routes via the rental switch, daily catalog rates, rental period validation, pricing preview, notes, activity, files and revision handling. Updated Quotation and RentalOrder models, quotation, product and rental order routes, pricing service and both quotation pages. Conversion creates one rental order linked to the approved rental quote and preserves line amounts. Existing inclusive day-count convention applies.
* Vite build, Chrome switch, real temporary replica set rental creation, reversed date rejection, mixed discount calculation and approved conversion passed. See the later rental quotation update above for PDF, revision and email draft checks.
* Phase 4 identity policy confirmed. Save only verification status and external reference. No identity number or card uploads.

### Phase 4 implementation report

* Added RentalOrderDetails.jsx, RecordView.jsx, recordApi.js and rentalReview.js. Extended RentalOrder, rentalOrderRoutes, rentalMovementRoutes, RentalOrders, RentalMovement and App. Reviewed rental order, movement, billing, returns, both approval variants, activity, notes, attachments, new order and the three verification, instrument and agreement exports.
* POST /api/rental-orders/:id/review handles escalation, admin decisions, manual verification references, agreement file links, security tracking, invoice amounts and admin recording of received payments. The earlier whole-order movement workflow now also supports item events via order details. New rentals require approval before dispatch. Legacy records without approval fields retain existing movement eligibility.
* API checks passed for cross-company denial, restricted verification, identity-field rejection, escalation, approval, invoice creation and payment recording. Chrome opened the new billing tab. See the later rental order details update for agreement, security and movement regression coverage. No identity upload or external verification integration.

### Phase 5 implementation report

* Inspected all eight Performa Invoice images and Revise Proforma. Added Proforma.js, scopedRouter.js, proformaRoutes.js and Proformas.jsx plus server, App and Sidebar entries. GET and POST /api/proformas and GET and PATCH /api/proformas/:id cover approved sales/rental order snapshots, due dates, terms, revisions and Admin approval. Shared attachments, notes and activity. Payment history reads the underlying order receipts and links back to order billing to avoid double counting.
* One proforma per source order, with revisions preserving order pricing. Build, Chrome and replica-set creation, duplicate, isolation, terms revision, approval and payment lookup checks passed. Rental-source proforma, printing and file flows remain unverified.

### Phase 6 implementation report

* Reviewed Leads list variants, new lead variants, all detail tabs and Create Event and Call Recording. Extended Lead.js, leadRoutes.js, quotationRoutes.js, Leads.jsx, Quotations.jsx and App. Added LeadDetails.jsx and leadActions.js. New POST /api/leads/:id/actions for scoped products, events and call logs plus shared notes and attachments. Existing lead PUT handles activation. No external meeting invites, phone recording or telephony integration.
* Vite and Chrome event display passed. MongoDB tests verified product pricing, events, call logs and cross-tenant denial. Audio and exact list/card visual parity remain pending.

### Phases 7 and 8 implementation report

* Reviewed company, customer, contact, address and add-form variants. Added Company.js, companyRoutes.js, customerHistory.js and Companies.jsx. Updated Contact, SalesOrder, contact and quotation routes, Contacts, App, Sidebar and server. GET/POST /api/companies, GET/PUT /api/companies/:id and contact details support linked contacts, addresses, preferences, Admin credit and payment terms, attachments and gross payment/order history. No identity fields. Existing free-text company names are not automatically linked.
* Build and isolated tests passed for denied company access, employee finance denial, contact linking, both order types and receipts. Chrome navigated company to contact to order history. Additional contact numbers, field-level address layout and historical records without explicit IDs remain limitations.

### Phase 9 implementation report

* Reviewed task list, cards, creation variants, repeat, assignment, completion and detail popup PNGs. Added Task.js, taskRoutes.js, Tasks.jsx and registered /api/tasks and /tasks in server, App and Sidebar. Creator and assignee access, Admin assignment, priority, start/due, checklist, comments, activity, files and completion. Repetition creates the next occurrence transactionally on completion, not from a background scheduler.
* Replica-set checks rejected foreign assignment, unrelated employee reads and incomplete checklist completion, then verified completion and one weekly successor. Chrome posted a comment. Custom intervals, monthly boundary behavior, notifications, watchers and proof-specific attachment UI remain unverified or pending.

## Earlier checkpoint from local exports

Phase 1 remains partial. Located 302 PNGs. Reviewed Sales/Sales Quote list/open, list/new, Details/Order, Details/History, Details/Notes, Details/Activity, Detail/Attachments and Revise Quote, Custom Fields, Send to customer, Add Mention, Product Row, Add Product, Freight and Cancel. Local references supersede the earlier MCP blocker.

* Updated frontend/src/Pages/Quotations.jsx and QuotationDetails.jsx for revision review, reason entry, snapshot history PDF, edit and add-product shortcuts and opening both local drafts. New frontend/src/components/QuoteExtras.jsx supplies note and field forms. QuotationAttachments.jsx passes updatedAt after changes.
* Updated backend/models/Quotation.js, backend/routes/quotationRoutes.js and backend/routes/quotationAttachments.js for embedded quoteNotes and customFields, POST /api/quotations/:id/notes, validated quotation fields and attachment timestamps. No migration. Note categories are private under existing owner/admin access. Mentions are references only. Notes link existing files. Fields are per quotation. No external delivery.
* backend/test/quotationRevision.test.js passes 7 tests including parent with loopback HTTP, mocked auth/storage and Mongoose validation. Backend syntax, targeted ESLint for all four React files, git diff --check and Vite production build passed. Large bundle warning. No real database, browser, auth integration, upload, PDF rendering or delivery test.
* Next resolve product source, bundle pricing, discounts, freight and GST treatment, partial billing allocation and quote versus order cancellation. The current conversion transaction rejects multiple products and SalesOrder stores one product with a unique quotation link. Implement agreed pricing across quote, order, billing and returns, then verify on an isolated MongoDB replica set. Finish list, picker, filter and detail visual comparisons and workflow checks before Phase 2. Phases 2–12 remain queued.

## Previous checkpoint (superseded)

Phase 1 partially implemented. No screens completed in this pass. Existing list and details pages have local edits, attachment and office worker files predate this work. No frontend changes made here. Review so far covers file inventories, quotation access, update, activity, calculation and selected UI paths. Full repository audit outstanding.

* Read Figma text layers and sampled prototype reactions for Notes 1:15688, History 1:15235, Revise Quote 1:36787 and Send 1:16553. Notes has Internal, Client, Operations and Finance categories with mentions and uploads. Revision shows number, date, time, author, previous and new values and reason. Send has email, WhatsApp and both. The current UI opens individual drafts. No message was sent.
* Figma Starter MCP quota blocked Notes design context and History screenshot. Prior overview, quote detail and contact screenshot URLs do not verify these screens. Next fetch History 1:15235 and Revise Quote 1:36787 screenshots, full layer properties and relevant interactions, then inspect editor 1:2946. Wire existing editor and QuotationDetails to the revision contract, render actual history and historical PDFs, and compare visually. Inspect remaining Phase 1 nodes individually before UI changes.
* Modified backend/models/Quotation.js and backend/routes/quotationRoutes.js. No new endpoint. PUT /api/quotations/:id accepts revisionReason (trimmed, 1–1000), expectedRevision (number) and expectedUpdatedAt (ISO string from loaded quote) alongside changed fields. Sales Draft or Rejected only under existing ownership rules. One conditional update appends revisions with previous/current snapshots and Revised activity, increments revisionNumber and saves Draft. Ordinary edits do not create revisions. List excludes snapshots. No migration or backfill. Check document size for extensive history alongside embedded attachments.
* Created backend/test/quotationRevision.test.js. node --test backend/test/quotationRevision.test.js passed parent plus four subtests using local HTTP, mock authentication and persistence, real Mongoose validation. Covers stale, invalid, unchanged and approved edits, employee scope filters, author, GST, atomic update payload, regular edits and write conflicts. Node syntax checks, git diff --check and frontend Vite build to temporary output passed with build size warnings. No live MongoDB, browser, end-to-end authentication, PDF, upload or visual tests. No production data accessed.
* Pending decisions include category visibility and manual drafts versus provider delivery. Keep terms separate from private notes. Verify list, customer selection, product and custom field persistence, conversion, filters and all related popups before Phase 2.

## Full canvas inventory

|Node|Layer|Type|Size (px)|
|---|---|---|---|
|1:1302|Group 27|GROUP|1005 × 285|
|1:1305|Group 32|GROUP|1113 × 285|
|1:1308|Group 31|GROUP|1005 × 285|
|1:1311|Group 62|GROUP|1330 × 285|
|1:1314|Group 63|GROUP|1139 × 285|
|1:1317|Group 33|GROUP|1005 × 285|
|1:1320|Sales/ Sales Orders|FRAME|1440 × 1024|
|1:1762|Sales/ Rental Orders|FRAME|1440 × 1024|
|1:2212|Sales/ Sales Quote/ list/ open|FRAME|1440 × 1024|
|1:2576|Sales/ Performa Invoice/ List|FRAME|1440 × 1024|
|1:2946|Sales/ Sales Quote/ list/ new|FRAME|1440 × 1024|
|1:3328|Sales/ Rental Quote|FRAME|1440 × 1024|
|1:3690|Sales/ Rental Quote/ new|FRAME|1440 × 1024|
|1:4070|Sales/ Sales Orders/ new|FRAME|1440 × 1024|
|1:4530|Search|FRAME|335 × 68|
|1:4536|Sales/ Rental Orders/ new|FRAME|1440 × 1024|
|1:5004|CRM/ Leads/ List|FRAME|1440 × 1026|
|1:5429|CRM/ Leads/ List/ lost|FRAME|1440 × 1026|
|1:5853|CRM/ Leads/ List/ deactivated leads|FRAME|1440 × 1026|
|1:6286|CRM/ Leads/ List/ Sale|FRAME|1440 × 1026|
|1:6711|CRM/ Leads/ List/ rent|FRAME|1440 × 1026|
|1:7136|Status|FRAME|122 × 201|
|1:7164|Filters|INSTANCE|139 × 309|
|1:7165|Source|FRAME|84 × 124|
|1:7179|Type|FRAME|96 × 66|
|1:7187|CRM/ Leads/ new lead|FRAME|1440 × 1026|
|1:7614|CRM/ Leads/ new lead|FRAME|1440 × 1026|
|1:8041|CRM/ Leads/ new lead|FRAME|1440 × 1026|
|1:8468|CRM/ Leads/ new lead|FRAME|1440 × 1026|
|1:8895|Add Contact|INSTANCE|530 × 602|
|1:8896|Add Contact|INSTANCE|530 × 602|
|1:8897|Sales Dashboard|FRAME|1413 × 1640|
|1:9435|Statics Dropdown|FRAME|68 × 75|
|1:9445|Statics Dropdown|FRAME|68 × 54|
|1:9452|Custom Fields|FRAME|468 × 351|
|1:9518|Custom Fields|FRAME|468 × 351|
|1:9584|Custom Fields|FRAME|468 × 351|
|1:9650|Sales/ Sales Orders/ Order|FRAME|1440 × 1829|
|1:10208|Sales/ Rental Orders/ Order|FRAME|1440 × 1858|
|1:10835|Sales/ Sales Quote/ Details/ Order|FRAME|1440 × 1483|
|1:11228|Sales/ Performa Invoice/ Details|FRAME|1440 × 1444|
|1:11727|Sales/ Performa Invoice/ Activity|FRAME|1440 × 1205|
|1:12216|Sales/ Performa Invoice/ Attachments|FRAME|1440 × 1303|
|1:12779|Sales/ Performa Invoice/ Notes|FRAME|1440 × 1303|
|1:13344|Sales/ Performa Invoice/ Order history|FRAME|1440 × 1303|
|1:13883|Sales/ Performa Invoice/ Approvals|FRAME|1440 × 1303|
|1:14353|Sales/ Performa Invoice/ Payments|FRAME|1440 × 1303|
|1:14858|Sales/ Sales Quote/ Details/ Activity|FRAME|1440 × 1225|
|1:15235|Sales/ Sales Quote/ Details/ History|FRAME|1440 × 1152|
|1:15688|Sales/ Sales Quote/ Details/ Notes|FRAME|1440 × 1152|
|1:16101|Sales/ Sales Quote/ Detail/ Attachments|FRAME|1440 × 1035|
|1:16553|Send to customer|FRAME|177 × 75|
|1:16563|More|FRAME|114 × 75|
|1:16575|Sales/ Rental Quote|FRAME|1440 × 1441|
|1:16980|Sales/ Rental Quote/ attachments|FRAME|1440 × 1123|
|1:17447|Sales/ Rental Quote/ Activity|FRAME|1440 × 1214|
|1:17839|Sales/ Rental Quote/ Notes|FRAME|1440 × 1127|
|1:18281|Sales/ Rental Quote/ Order history|FRAME|1440 × 1202|
|1:18749|input|FRAME|177 × 75|
|1:18759|Invoice|FRAME|195 × 54|
|1:18766|Invoice|FRAME|195 × 54|
|1:18773|Payment|FRAME|195 × 96|
|1:18786|Order Status|FRAME|155 × 96|
|1:18799|Fulfillment Status|FRAME|155 × 138|
|1:18818|Type|FRAME|134 × 75|
|1:18828|Payment|FRAME|97 × 54|
|1:18835|Payment|FRAME|195 × 96|
|1:18848|Payment|FRAME|195 × 96|
|1:18861|Status|FRAME|195 × 159|
|1:18883|Category|FRAME|195 × 222|
|1:18914|Tags|FRAME|195 × 96|
|1:18927|Sales/ Sales Orders/ Details/ Activity|FRAME|1440 × 1382|
|1:19430|Sales/ Rental Orders/ Activity|FRAME|1440 × 1524|
|1:20006|Sales/ Sales Orders/ Details/ Movement|FRAME|1440 × 1296|
|1:20543|Sales/ Sales Orders/ Details/ Notes|FRAME|1440 × 1258|
|1:21096|Sales/ Sales Orders/ Details/ Billing|FRAME|1440 × 1325|
|1:21672|Sales/ Sales Orders/ Details/ Attachments|FRAME|1440 × 1180|
|1:22250|Sales/ Sales Orders/ Details/ Approval|FRAME|1440 × 1639|
|1:22823|Sales/ Sales Orders/ Details/ Approval|FRAME|1440 × 1685|
|1:23406|Sales/ Rental Orders/ Movement|FRAME|1440 × 1587|
|1:24056|Sales/ Rental Orders/ Attachments|FRAME|1440 × 1499|
|1:24707|Sales/ Rental Orders/ Notes|FRAME|1440 × 1499|
|1:25333|Sales/ Rental Orders/ Approval|FRAME|1440 × 1866|
|1:25980|Sales/ Rental Orders/ Approval- escalated|FRAME|1440 × 1901|
|1:26637|Sales/ Rental Orders/ Billing|FRAME|1440 × 1566|
|1:27287|Sales/ Rental Orders/ Returns|FRAME|1440 × 1388|
|1:27860|BG Verification|FRAME|574 × 1644|
|1:28047|Rental Agreement|FRAME|574 × 493|
|1:28099|Security Instrument|FRAME|574 × 764|
|1:28171|Sales person|FRAME|525 × 138|
|1:28191|CRM/ Leads/ Details/ Activity|FRAME|1440 × 1116|
|1:28547|Type|FRAME|195 × 66|
|1:28555|Status|FRAME|195 × 180|
|1:28580|Category|FRAME|195 × 138|
|1:28599|Prioirty|FRAME|195 × 75|
|1:28609|Project|FRAME|195 × 96|
|1:28622|City|FRAME|195 × 96|
|1:28635|Category|FRAME|195 × 117|
|1:28651|CRM/ Leads/ Details/Products|FRAME|1440 × 1186|
|1:29020|CRM/ Leads/ Details/ Notes|FRAME|1440 × 1024|
|1:29408|CRM/ Leads/ Details/ Attachments|FRAME|1440 × 1024|
|1:29839|CRM/ Leads/ Details/ Calls|FRAME|1440 × 1024|
|1:30306|CRM/ Leads/ Details/ Overview|FRAME|1440 × 1164|
|1:30838|CRM/ Leads/ Details/ Overview|FRAME|1440 × 1164|
|1:31276|input|FRAME|94 × 54|
|1:31282|Freight|FRAME|100 × 75|
|1:31291|Add Company|FRAME|574 × 674|
|1:31360|Add Company|INSTANCE|574 × 674|
|1:31361|input|FRAME|125 × 173|
|1:31384|input|FRAME|125 × 131|
|1:31401|Sign in|FRAME|1440 × 1024|
|1:31519|Sign in|FRAME|1440 × 1024|
|1:31565|Group 29|GROUP|926 × 285|
|1:31568|Sign Up|FRAME|1440 × 1024|
|1:31699|OTP Verification|FRAME|1440 × 1024|
|1:31818|Forgot Password|FRAME|1440 × 1024|
|1:31927|Under Approval|FRAME|1440 × 1024|
|1:32031|Calender Popup|FRAME|399 × 351|
|1:32123|Source|FRAME|195 × 124|
|1:32137|Group 30|GROUP|2311 × 285|
|1:32140|Group 34|GROUP|4153 × 285|
|1:32143|Customers/ Customers|FRAME|1440 × 1024|
|1:32338|Contact Book|FRAME|1440 × 1024|
|1:32584|Company|FRAME|324 × 237|
|1:32606|Company Dropdown|FRAME|158 × 118|
|1:32620|Customer/ Customer Details|FRAME|1440 × 1495|
|1:32951|Contact Book Detail|FRAME|1440 × 1113|
|1:33155|Contact Book/ Order history|FRAME|1440 × 1113|
|1:33477|Contact Book/ Attachments|FRAME|1440 × 1113|
|1:33793|Contact Book/ Payment History|FRAME|1440 × 1113|
|1:34005|Customer/ Customer Details|FRAME|1440 × 985|
|1:34216|Customer/ Customer Details|FRAME|1440 × 985|
|1:34420|Customer/ Customer Details/ Order History|FRAME|1440 × 1024|
|1:34747|Customer/ Customer Details/ Payment History|FRAME|1440 × 1024|
|1:35012|Customer/ Customer Details/ Attachments|FRAME|1440 × 1024|
|1:35333|Attachments Popup|FRAME|530 × 341|
|1:35346|Attachments Popup|FRAME|530 × 341|
|1:35359|search|FRAME|346 × 84|
|1:35364|Location|FRAME|399 × 216|
|1:35387|Location|FRAME|399 × 216|
|1:35410|Location|FRAME|399 × 216|
|1:35433|Location|FRAME|399 × 216|
|1:35456|City|FRAME|399 × 216|
|1:35479|Attachments Popup|FRAME|530 × 341|
|1:35492|Attachments Popup|FRAME|530 × 409|
|1:35517|Location|FRAME|399 × 216|
|1:35540|Assigned To|FRAME|125 × 104|
|1:35561|Coordiantor/Sales Rep|FRAME|125 × 104|
|1:35582|Custom Fields|FRAME|468 × 351|
|1:35648|Attachments Popup|FRAME|530 × 341|
|1:35661|Location|FRAME|399 × 216|
|1:35684|Coordiantor/Sales Rep|FRAME|125 × 104|
|1:35705|Date|FRAME|399 × 351|
|1:35797|Date|FRAME|399 × 351|
|1:35889|Date|FRAME|399 × 351|
|1:35981|Sub Menu|INSTANCE|125 × 139|
|1:35982|Sub Item|INSTANCE|109 × 17|
|1:35983|Custom Fields|FRAME|574 × 672|
|1:36107|Custom Fields|FRAME|574 × 672|
|1:36231|Call Recording|FRAME|534 × 92|
|1:36246|Source|FRAME|116 × 95|
|1:36257|Create Event|FRAME|574 × 566|
|1:36320|Delete|FRAME|370 × 192|
|1:36328|Save|FRAME|370 × 169|
|1:36336|Delete|FRAME|370 × 192|
|1:36344|Carrier|FRAME|270 × 117|
|1:36360|Location|FRAME|399 × 186|
|1:36379|Status|FRAME|386 × 180|
|1:36404|Priority|FRAME|386 × 75|
|1:36414|Add Product|FRAME|399 × 246|
|1:36439|Category|FRAME|108 × 54|
|1:36446|Outstansing|FRAME|134 × 54|
|1:36453|Delete|FRAME|370 × 169|
|1:36461|Project|FRAME|525 × 117|
|1:36477|Expiry|FRAME|100 × 117|
|1:36493|Category|FRAME|128 × 138|
|1:36512|Category|FRAME|128 × 96|
|1:36525|Expiry|FRAME|167 × 96|
|1:36538|Status|FRAME|100 × 54|
|1:36545|Project|FRAME|525 × 117|
|1:36561|unit|FRAME|52 × 96|
|1:36574|Add Product|FRAME|399 × 246|
|1:36599|DateRange|FRAME|399 × 297|
|1:36624|Category|FRAME|125 × 138|
|1:36643|Value range|FRAME|399 × 243|
|1:36676|Attachments Popup|FRAME|530 × 341|
|1:36689|Attachments Popup|FRAME|530 × 341|
|1:36702|Attachments Popup|FRAME|530 × 341|
|1:36715|Delete|FRAME|370 × 169|
|1:36723|DateRange|FRAME|399 × 218|
|1:36739|New Project|FRAME|530 × 431|
|1:36787|Revise Quote|FRAME|530 × 582|
|1:36846|New Project|FRAME|530 × 431|
|1:36894|New Project|FRAME|530 × 431|
|1:36942|DateRange|FRAME|399 × 218|
|1:36958|Attachments Popup|FRAME|530 × 341|
|1:36971|Product Row|COMPONENT_SET|1144 × 345|
|1:37184|Delete|FRAME|370 × 192|
|1:37192|Custom Fields|FRAME|574 × 672|
|1:37316|Button set|COMPONENT_SET|514 × 130|
|1:37341|Rectangle 45|RECTANGLE|146 × 152|
|1:37342|View Details Address|INSTANCE|574 × 631|
|1:37343|View Details Address|INSTANCE|574 × 631|
|1:37344|View Details Address|INSTANCE|574 × 631|
|1:37345|View Details Address|INSTANCE|574 × 631|
|1:37346|Add Contact|INSTANCE|530 × 602|
|1:37347|Add Contact|INSTANCE|530 × 602|
|1:37348|Add Contact|INSTANCE|530 × 602|
|1:37349|PO Details|FRAME|530 × 381|
|1:37382|Add Contact|INSTANCE|530 × 602|
|1:37383|View Details Address|INSTANCE|574 × 631|
|1:37384|Cancel|FRAME|574 × 295|
|1:37399|Edit|FRAME|574 × 295|
|1:37414|Custom Fields|FRAME|574 × 342|
|1:37483|View Details Address|INSTANCE|574 × 631|
|1:37484|Custom Fields|FRAME|574 × 342|
|1:37553|View Details Address|INSTANCE|574 × 631|
|1:37554|Add Contact|INSTANCE|530 × 602|
|1:37555|Search|FRAME|335 × 68|
|1:37561|Search|FRAME|335 × 68|
|1:37567|Status|FRAME|76 × 180|
|1:37592|input|FRAME|177 × 75|
|1:37602|Delete|FRAME|370 × 192|
|1:37610|Add Contact|INSTANCE|530 × 602|
|1:37611|Custom Fields|FRAME|468 × 351|
|1:37677|New Project|FRAME|530 × 431|
|1:37725|New Project|INSTANCE|530 × 431|
|1:37726|New Project|INSTANCE|530 × 431|
|1:37727|View Details Address|INSTANCE|574 × 631|
|1:37728|DateRange|FRAME|399 × 297|
|1:37753|DateRange|FRAME|399 × 297|
|1:37778|DateRange|FRAME|399 × 297|
|1:37803|DateRange|FRAME|399 × 297|
|1:37828|image 6|RECTANGLE|577 × 851|
|1:37829|Add Lead|INSTANCE|574 × 1175|
|1:37830|Add Lead|INSTANCE|574 × 1024|
|1:37831|Country|FRAME|125 × 181|
|1:37858|Risk Score|FRAME|243 × 96|
|1:37892|Add Product|FRAME|399 × 246|
|1:37917|Add Mention|FRAME|399 × 265|
|1:37944|Attachments Popup|INSTANCE|530 × 341|
|1:37945|Company|INSTANCE|324 × 237|
|1:37946|Search|INSTANCE|335 × 68|
|1:37947|Status|FRAME|122 × 117|
|1:37963|Status|FRAME|122 × 96|
|1:37976|Status|FRAME|122 × 117|
|1:37992|Revise Quote|FRAME|530 × 582|
|1:38051|Cancel|FRAME|574 × 295|
|1:38066|Category|FRAME|128 × 285|
|1:38106|Category|FRAME|128 × 138|
|1:38125|Category|FRAME|94 × 138|
|1:38144|Revise Proforma|FRAME|530 × 478|
|1:38191|More|FRAME|114 × 75|
|1:38201|More|FRAME|114 × 75|
|1:38213|Order Status|FRAME|155 × 96|
|1:38226|Fulfillment Status|FRAME|155 × 180|
|1:38251|More|FRAME|114 × 54|
|1:38259|More|FRAME|114 × 54|
|1:38267|Rectangle 58|RECTANGLE|164 × 235|
|1:38268|Category|FRAME|128 × 96|
|1:38281|Task Management|FRAME|1440 × 936|
|1:38730|Task Management/ Service Tickets/ List|FRAME|1440 × 936|
|1:39139|Assign To Popup|FRAME|530 × 445|
|1:39192|Status|FRAME|97 × 180|
|1:39217|Issue Type|FRAME|168 × 327|
|1:39263|Status|FRAME|141 × 222|
|1:39294|Priority|FRAME|76 × 75|
|1:39304|Category|FRAME|112 × 138|
|1:39323|Task type|FRAME|384 × 222|
|1:39354|Repeat Task|FRAME|384 × 117|
|1:39370|Priority|FRAME|97 × 75|
|1:39380|Add Task|FRAME|574 × 635|
|1:39489|Add Task|FRAME|574 × 1224|
|1:39598|New Ticket|FRAME|574 × 673|
|1:39700|New Ticket|FRAME|574 × 1208|
|1:39802|Detail Popup/ Task/ Comments|FRAME|574 × 743|
|1:39938|Detail Popup/ Task/ Comments|FRAME|574 × 743|
|1:40074|Detail Popup/Task/ Attachments|FRAME|574 × 743|
|1:40284|Detail Popup/Task/ Activity|FRAME|574 × 743|
|1:40451|Detail Popup/Task/ Checklist|FRAME|574 × 743|
|1:40584|Mark as Complete|FRAME|574 × 433|
|1:40620|Search|INSTANCE|335 × 68|
|1:40621|DateRange|INSTANCE|399 × 297|
|1:40622|Group 87|GROUP|1475 × 285|
|1:40625|Group 88|GROUP|1197 × 285|
|1:40628|Attachments Popup|FRAME|530 × 341|
|1:40641|Task Management/ Service Tickets/ Details|FRAME|1440 × 1112|
|1:41093|Task Management/ Service Tickets/ Activity|FRAME|1440 × 1100|
|1:41397|Task Management/ Service Tickets/ Resolution History|FRAME|1440 × 1024|
|1:41714|Task Management/ Service Tickets/ Attachments|FRAME|1440 × 1024|
|1:42059|Attachments Popup|FRAME|530 × 341|
|1:42072|Category|FRAME|128 × 96|
|1:42085|Task Card|FRAME|82 × 84|
|1:42100|Sub Menu|INSTANCE|125 × 76|
|1:42101|Add Task|FRAME|574 × 635|
|1:42210|Detail Popup/ Task/ Comments|FRAME|574 × 743|
|1:42346|Save|FRAME|370 × 169|
|1:42354|Add Company|COMPONENT|574 × 674|
|1:42423|Project |COMPONENT_SET|1080 × 320|
|1:42591|Location|FRAME|399 × 216|
|1:42614|Calender Popup|FRAME|399 × 351|
|1:42706|Frame 1686562193|FRAME|1216 × 113|
|1:42759|_Button base|COMPONENT_SET|412 × 70|
|1:42770|Remark|COMPONENT_SET|548 × 83|

## Figma implementation pass 2026-12-17

Dashboard.jsx, Sidebar.jsx and Navbar.jsx had existing edits and remain excluded. References below are local PNG exports reviewed as contact sheets with selected enlarged views. Before and after captures use disposable MongoDB, real routes and headless Chrome. Widths are 1920, 1440, 1366, 768 and 390. Route checks cover rendering, document overflow, console errors and HTTP failures. They do not establish visual parity for every state. Shared styles live in frontend/src/workspace.css. Page paths below are relative to frontend/src/Pages.

| Module | References | Files and implementation | Checks and differences | Next |
|---|---|---|---|---|
| Leads Management | CRM/Leads/List, Sale, rent, lost, deactivated, new lead, Add Lead, date and category popups | Leads.jsx, workspace.css. Filter toolbar, outlined statuses, compact rows, real city and ageing breakdown | Chrome all widths, no-match search and Add Lead. CSV import and comparison trends absent. Follow-up on toolbar sizing | Lead Overview |
| Lead Overview | CRM list summary and Sales Dashboard charts, no dedicated export | LeadOverview.jsx. Smaller metrics, table and refresh layout. Normalized API base with existing apiRoot after reproducing /api/api/leads | Live route at five widths now displays data. Lead filters fit in one desktop row after removing field width override | Lead Details |
| Lead Details | CRM/Leads/Details Overview, Products, Calls, Activity, Attachments, Notes | LeadDetails.jsx, components/RecordView.jsx. Summary panel, tab selection state, popup sizing | Live detail rendered at five widths. No secondary list rail yet. Individual tab checks pending | Sales Quotations |
| Sales Quotations and Rental Quotations | Sales/Sales Quote/list and Sales/Rental Quote, new, revise, status and send menus | Quotations.jsx. Moved switch beside heading and compacted table, summaries and forms | Sales list five widths. Rental toggle and revision workflow to verify in integration run. Native controls retained | Quotation Details |
| Quotation Details | Sales Quote/Detail and Details, Rental Quote activity, attachments, order history | QuotationDetails.jsx. Record rail, action strip, summary gradient and tabs | Sales detail five widths. PDF template unchanged | Product Catalog |
| Product Catalog and selection | Add Product, Product Row, unit, Category | components/ProductCatalog.jsx. Responsive edit grid, named dialog, search and compact SKU rows | Loaded through quote list. Product interactions pending suite | Sales Orders |
| Sales Orders | Sales/Sales Orders, new, Product Row | SalesOrders.jsx, components/OrderInsights.jsx. Table first, compact metrics and filtered order-count charts | Five widths and real order records. No new payment integration | Order details |
| Sales Order Details and Approval | Sales Orders/Order, Details/Approval, Activity, Billing, Movement, Notes, Attachments | SalesOrderDetails.jsx, components/OrderLedger.jsx. Status and approval panels, billing table, action sizes | Detail five widths, backend approval assertion. Printable document retained instead of a duplicate Figma record rail | Proformas |
| Proforma Invoices | Sales/Performa Invoice list, details, approvals, payments, history, revise | Proformas.jsx. Slimmer toolbar, summary and rail | List and detail five widths. Native filters retained | Billing |
| Sales Billing, Payments | Payment, Invoice, PO Details, Performa Invoice/Payments, Sales Orders/Details/Billing | SalesBilling.jsx, components/OrderLedger.jsx. Payment dialogs, responsive fields, keyboard-scrollable invoice list | Chrome billing view five widths. MongoDB duplicate invoice test. Dedicated standalone billing export absent | Returns |
| Returns and refunds | Rental Orders/Returns, Payment, status, confirmation references | SalesReturn.jsx. Compact refund summary and return form | Chrome list five widths, backend returns tests. No exact standalone sales refund export | Rentals |
| Rental Orders | Sales/Rental Orders, new | RentalOrders.jsx, components/OrderInsights.jsx. Filtered product and customer breakdown, cards, order dialog | Chrome five widths. Metrics retained above list | Rental detail |
| Rental Order Details and Movement | Rental Orders/Order, Approval, Movement, Billing, Returns, Notes, Attachments | RentalOrderDetails.jsx, RentalMovement.jsx. Summary, line items and focusable movement table | Both views five widths. Existing transaction, extension and cancellation assertions passed. Separate preview of escalated approval pending | Companies |
| Companies and Customers, Company Details | Customers, Customer Details, order history, payments, address and company popups | Companies.jsx. Compact list and address panel, distinct outstanding summary | Both routes five widths. Separate customer list sidebar absent | Contacts |
| Contact Book and Contact Details | Contact Book, Contact Book Detail, Add Contact, attachments | Contacts.jsx and Companies.jsx. Responsive editing, scroll region, shared record header | Both routes five widths. Extra metrics retained for existing workflows | Tasks |
| My Tasks, Task Details and Completion | Task Management, Add Task, Detail Popup/Task, Repeat Task, Mark as Complete | Tasks.jsx, RecordView.jsx. Compact task grid, keyboard-scrollable list and detail popup | My Tasks five widths. Completion and recurrence pending full run | Tickets |
| Service Tickets and Details | Service Tickets/List, Details, Resolution History, Activity, Attachments, New Ticket | ServiceTickets.jsx, TicketDetails.jsx. Condensed status controls, header and ticket form | Detail five widths. Desktop list capture caught loading state, recheck planned | Settings |
| Settings, User Management | Shared input, edit, button and table exports. No dedicated page exports found | Settings.jsx, UserManagement.jsx. Aligned profile sections, admin list and modal | Both admin routes five widths. Admin and employee login API checks passed with disposable users | Sign In |
| Login and authentication | Sign in, Sign in-1, OTP, forgot password, approval and disabled sign-up designs | Login.jsx. Original eye artwork, inset rounded panel, centered logo, sign-in hierarchy and focus states | Five widths. Staging readiness, Admin and Employee login and role checks passed. Registration remains disabled and no external authentication or OTP added | Cross-module checks |

### Cross-module follow-up

- Added components/RecordLayout.jsx for permission-scoped searchable desktop lists on leads, companies, contacts, service tickets and both order detail screens. Changing IDs remounts the record editor. The same list endpoints handle visibility.
- Added components/ModalFrame.jsx for native modal focus and Escape handling. Fixed the mobile proforma summary grid, reduced the mobile quotation rail, and scoped workspace styling to screens.
- Updated backend/test/sales.integration.js to open the existing CRM submenu before navigating to My Tasks. The initial suite timed out on the hidden link. The rerun passed before these final layout changes.
- The configured staging backend passed database readiness, invalid login, unauthenticated rejection, Admin and Employee sign-in, role enforcement and test lead create, read, update and delete. A dedicated disposable organization was used. Verified the new test users, organization and lead were removed. No other staging records used. Transactions, approvals and PDF tests use a separate local MongoDB replica set.
- Backend unit tests passed 14/14. Next run the final responsive matrix, inspect form captures, then repeat lint, build and integration checks.

### Final verification and handoff

This entry supersedes the pending checks above. All requested module groups received an implementation pass. Review the [local before and after report](.qa/Brainstax-review-2026-12-17.html) on this workstation. It is ignored by Git. Chrome decoded all 168 embedded images and exercised the report controls. Reference links point to the local figma-designs folder.

- Captured 24 baseline views at 1440 px, 24 revised route views at 1920, 1440, 1366, 768 and 390 px, and 12 open forms at 1440 and 390 px. The preview used local express routes, disposable records, and an isolated MongoDB replica set. No mocked responses were used in this pass. Different runs can show different disposable IDs.
- Route set covered lead list, overview and detail, quotes and detail, sales orders and detail, proformas and detail, billing, returns, rentals and detail, movement, companies and detail, contacts and detail, tasks, tickets and detail, settings, users and login. Final checks found no document-level horizontal overflow, unexpected HTTP failures or browser errors on those routes. Wide tables scroll locally. Service Tickets was recaptured with data.
- Opened lead, quote selection, sales order, invoice, return, rental, movement, company, contact, task, ticket and employee forms. Checked keyboard Tab, Escape, width and bottom edge at both form widths. Stabilized initial focus after resizing. The company test was corrected to use the actual plus-prefixed label.
- Exercised all visible tab buttons for Lead Details, Company Details, Contact Details, Proforma, Rental Details and Ticket Details. Tested Admin and Employee browser login with refresh and navigation visibility, lead search, order and quote flows, product selection, approval history, notes, attachments, task proof completion, ticket escalation and PDF downloads. The existing suite also exercised date filters, role isolation, recurring tasks, ticket resolution, pricing and refund totals, conflicting transactions and movement transitions. Email drafts were inspected locally without sending.
- Fixed a 400 response from blank sales order preview by waiting for entered prices and positive quantities. Zero prices remain supported. Proforma filters are collapsible. Updated the browser test to expand them before selecting order type. All local workflow assertions passed after the two navigation test updates.
- Frontend npm run lint and npm run build passed. Backend npm test passed 14 of 14. Full backend/test/sales.integration.js with Chrome and local MongoDB passed. Git whitespace and changed-source credential pattern checks passed. No environment files tracked. No production writes, deployment or push.
- Limitations remain. Shared typography uses existing available fonts. Desktop record lists use the existing list APIs with client-side search and incremental display. Native date/select controls, some confirmation dialogs, additional fields, numeric summaries and print templates differ from the Figma exports. No dedicated match was identified for every settings, billing, refund, user management or reporting state. Downloads were verified for functionality, without pixel comparison of all printed pages. No CSV import, external messaging, bank payment integration, Google login, public signup or OTP flow was added. Every dropdown permutation and failure path has not been visually certified.
- Next review the offline report with the product owner. If wider release certification is needed, repeat financial and rental end-to-end workflows in configured staging with designated disposable fixtures. Configured staging coverage was limited to the checks above. Full financial and rental runs were isolated locally. Deployment remains unapproved.

## Native Figma comparison pass

The 302 local PNG exports were indexed by relative path and pixel size in .qa/fidelity/refs.json. All exports were reviewed in the contact sheets. Individual page exports drive viewport selection. Component exports are compared against dialog captures. Where the folder supplies only a related pattern, the comparison is labeled shared. Baseline Chrome images cover 25 routes and modes, including both quotation modes. The disposable local API uses the project's integration test data, not production records. Dashboard, Sidebar, Navbar and Leads Management are excluded and have baseline file hashes.

| Module | Reference | Corrections | Verification and pending differences | Next |
|---|---|---|---|---|
| Lead Overview | CRM/Leads/List analytics pattern | LeadOverview.jsx, records.css and WorkspaceUI.jsx. Compact charts, location donut and footer | Chrome five widths, no standalone analytics export | Lead Details |
| Lead Details | CRM/Leads/Details 7 exports | LeadDetails.jsx, RecordView.jsx, RecordLayout.jsx. Record rail, metadata icons, current stage, tab icons, footer | Chrome Overview, Activity, Attachments, Calls, Notes, Products, Status History. Existing follow-ups retained. No inferred historic transitions | Sales and rental quotes |

### Quotations, orders, proformas and finance
- Sales and rental quote lists and details, ProductCatalog, SalesOrders, SalesOrderDetails, OrderInsights, OrderWorkspace and Proformas use the shared records.css and WorkspaceUI styles. Reviewed exports 224–230, 241–247, 231–240 and 199–212 (indices in .qa/fidelity/refs.json). Updated filter controls, tabs, document header, summary placement and product dialog.
- SalesBilling, SalesReturn, RentalOrders, RentalOrderDetails and RentalMovement now use compact tables and lower summary grids. Rental references 213–223. Standalone billing, returns and movement use related invoice or order patterns. Extra protection and payment fields remain.
- Local Chrome checks in quotes, orders and finance phases include creation, approval and detail states. Attachment button name corrected and rechecked. These captures do not prove PDF fidelity or payment settlement. Next check customer records and contacts.

### Directory, tasks, tickets, administration and authentication
- Companies.jsx and Contacts.jsx use compact filters, aligned finance summaries, scrollable tables and shared footer. References 95–101, 61–65, 1 and 4. Read-only company finance and contact details keep existing edit and link actions. No invented address fields.
- Tasks.jsx, ServiceTickets.jsx and TicketDetails.jsx use collapsible quick filters, compact rows, a ticket summary and detail tabs. References 281, 285, 284, 18, 120–122, 162 and 174. Existing reminders and task progress remain visible. Chrome exercised creation dialogs, task comments, checklist, attachments and completion.
- Settings.jsx and UserManagement.jsx use shared CRM controls and table styles. No dedicated page exports located. Login.jsx and Login.css use sign-in reference 258, original local assets and compact form spacing. Internal access notice retained. No new registration, Google login or recovery paths.
- First administration screen capture timed out. Fresh local browser run passed for settings, user creation dialog and sign-in. Next verify picker and invoice/return popups and assemble comparisons.
