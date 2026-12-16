# Brainstax CRM staging acceptance checklist

Use only an approved isolated staging pair, synthetic records and dummy attachments. Disable outbound integrations and real payments. Never use production credentials.

**Local staging completed, 16 December 2026.** The operator reports 46 documents restored with zero failures and all 12 modules checked manually, including Admin and Employee functionality. Retain this evidence. Individual boxes below represent detailed release checks for which per-case evidence was not supplied. Map the local results to the frozen candidate and retest only changed paths, environment-specific behavior or missing evidence.

Candidate SHA ______  Backend deploy ______  Frontend deploy ______  UTC date ______
Staging database alias ______  QA lead ______  Finance reviewer ______  Business owner ______

For each row record tester, time, browser, result (pass, fail or blocked), evidence link and defect ID. Use redacted screenshots and synthetic identifiers. A blocked check is not a pass.

## Setup and access

- [ ] **Environment** Verify staging hostnames, API network destination, isolated database, deployed revision and readiness. Confirm no calls to production or external providers.
- [ ] **Identity** Create separate synthetic organizations A and B. Prepare an Admin and two Employees in A, and a separate Admin in B. Use independent browser profiles. Confirm login, logout, remembered session, refresh and unauthorized route handling.
- [ ] **Settings and users** Admin creates, edits, deactivates and reactivates a staging employee. Confirm an Employee cannot open User Management or perform admin actions. Changing a password and deactivation each invalidate old sessions. Reactivation must not revive them.
- [ ] **Isolation** Confirm records, attachments, pickers, counts and exports stay within organization and permitted owner or assignment scope. Verify B cannot access A's synthetic record links. Repeat after switching users.
- [ ] **Navigation** Exercise sidebar, search, notifications, browser back/forward, hard refresh and nested detail links. Check stale screens disappear after account changes.

## Sales and customer workflows

- [ ] **Companies and contacts** Create and edit a company, billing and shipping addresses and linked customer. Verify normalized duplicate handling, filters, sorting, activation, notes, attachments and linked histories. Confirm restricted credit edits are rejected.
- [ ] **Products** Verify Admin-only catalog changes, normalized SKU protection, active product selection, GST and separate sale and rental rates. Later catalog edits must preserve approved prices.
- [ ] **Leads** Create sales and rental leads, assign a salesperson, filter by category, stage and date, add products and log a manual call. Schedule, reschedule and close a reminder. Verify history, required lost reason, deactivation, reactivation and rejection of stale updates.
- [ ] **Sales quotations** Convert the lead, verify inherited customer, quantities and rates. Review mixed discounts, freight, GST, revision reason, prior PDF, approval, cancellation and customer draft. No messages sent. Two concurrent submissions must yield one active quotation.
- [ ] **Sales orders** Convert an approved quotation once. Compare locked line prices and totals. Exercise authorized approval, rejection, resubmission, dispatch, delivery, movement history and cancellation restrictions. Verify order PDF includes freight.
- [ ] **Proforma** Create from sales and rental orders, prevent duplicates, revise, approve, review finance queue, receipts and print. Verify cancellation and billed-state restrictions. Proformas must not count as cash receipts.
- [ ] **Sales billing** Bill uneven quantities in installments. Attempt duplicate requests and excess quantities. Confirm only one accepted bill per request, no overbilling and exact remaining balance. Record an authorized synthetic receipt and verify customer history.
- [ ] **Sales returns** Return eligible quantities, test rejection and approval, then record a synthetic refund. Reconcile pending and completed amounts separately. Duplicate or excessive returns must fail.

## Rentals

- [ ] **Rental quotations** Verify inclusive single-day, multi-day and leap-day calculations, invalid ranges, quantities, daily rates, discounts, GST and freight. Review revisions, history, PDF and draft. Confirm approved conversion preserves pricing and prevents duplicates.
- [ ] **Rental order controls** Test assignment, escalation, approval, rejection, resubmission and audit history. Attach a dummy agreement and confirm linked files cannot be deleted. Use synthetic guarantee and security records only.
- [ ] **Movement and returns** Dispatch, deliver and partially return items. Check outstanding quantities, condition, final return and blocked invalid transitions. Verify extensions, overdue status and cancellation safeguards before and after billing.
- [ ] **Rental billing** Create two invoices, record one simulated ledger entry using a dummy reference and reconcile due balances. Concurrent duplicate invoice numbers must not create extra bills. Deposits must remain separate. Check print preview.

## Operations and reporting

- [ ] **My Tasks** Assign, comment, toggle checklist items, add and remove watchers, require proof, confirm incomplete submission fails and complete with proof. Verify proof remains protected and watcher status does not expand access. Check reminders and exactly one recurring successor on simultaneous completion, including month-end.
- [ ] **Service tickets** Test Open to In Progress, escalation and authorized clearing. Block resolution with pending linked tasks. Complete tasks, resolve, close as creator or Admin, reopen and verify audit history. Reject an unauthorized closure.
- [ ] **Dashboard** Compare Admin, Employee and foreign-tenant views. Check today, seven-day, monthly and custom dates including invalid and boundary dates. Lead, quote and proforma analytics are date-filtered. Finance is all-time. Verify refreshed counts after changes.
- [ ] **Finance sign-off** Use an empty tenant or compare deltas against a recorded baseline. Reproduce the reference fixture below. Cross-check dashboard, invoices, order ledger and customer history with finance.
- [ ] **Collaboration** Across leads, quotations, orders, customers, tasks and tickets, verify note author and timestamp, permitted attachment upload, preview, download, invalid-file rejection and cross-tenant denial.
- [ ] **UI and documents** Verify Chrome, Edge, Firefox and supported real mobile browsers. Check 320, 390, 768, 1280 and 1440 px layouts, keyboard access, popup scrolling, errors and focus. Check A4 output for long names, multi-page line items, localized text, revision identifiers and page breaks.
- [ ] **Operations** Verify staging CORS, session expiry, expected rate limiting, health monitoring, storage headroom, realistic dataset performance, backup restoration and rollback rehearsal. No load tests against production.

### Reference fixture in INR

Use the same line and installment allocation as backend/test/sales.integration.js. Compare values in paise before rounding for display.

| Checkpoint | Expected |
|---|---|
| Sales line 1 | 3 x 10.00 less 10% gives 27.00 at 5% GST |
| Sales line 2 | 2 x 12.00 less 4.00 fixed gives 20.00 at 18% GST |
| Freight and total | 10.00 freight at 12%, subtotal 47.00, combined tax 6.15, invoice 63.15 |
| First installment paid | 23.19 received and 39.96 outstanding before refund |
| Approved then completed refund | Pending amount moves once to refunded. Net receipts equal gross receipts less completed refunds. |
| Rental invoices | 50.00 paid and 20.00 unpaid give 70.00 billed, 50.00 received, 20.00 outstanding |
| Organization B | No A balances or records visible |

## Acceptance decision

- [ ] Attach the result log and all defects. Resolve critical workflow, security, data integrity and monetary failures. Record accepted minor variances with owners and dates.
- [ ] Finance ______  Sales ______  Rentals ______  Support ______  Security/operations ______
- [ ] Decision ______  Release owner ______  Date ______  Linked recovery rehearsal ______

Return to the [release gates](BRAINSTAX_DEPLOYMENT.md). Staging acceptance does not authorize deployment.

