# PropertyOS Market & Competitive Workflow Review

**Date:** December 29, 2026  
**Product baseline:** PropertyOS application code at [`8e1fe99`](../../app/workspace.jsx) (repository HEAD `cc68608`; prior supplementary desk research in [market-boundaries.md](./market-boundaries.md)).  
**Target buyer examined:** Independent landlords and small-to-midsize property managers tracking USD residential rent (including offline/external payments such as bank transfer, check, cash, card, Zelle, or Venmo) and unit maintenance.  
**Scope boundary:** Public materials and local repository inspection only. No customer logins, account creation, access-control bypasses, CAPTCHA solving, private endpoints, or security probing were performed.

---

## 1. Executive Summary & Strategic Verdict

Public primary evidence gathered in December 2026 shows a sharp **market bifurcation ("the $0-vs-$199+ squeeze")** across US residential property management software:

1. **Mid-market and professional suites have consolidated aggressively upmarket.** [DoorLoop](https://www.doorloop.com/pricing) eliminated its low-cost Starter plan in favor of a single base tier, **DoorLoop One**, starting at **$199/month** billed annually even for 10 units (`ev_3a95a6b7...`). [Buildium](https://www.buildium.com/pricing/) caps its **$65/month** Essential tier at **40 units** before jumping to **$202/month** Growth and treats online payments (ePay) as an add-on (`ev_cc5ef0e5...`). [Yardi Breeze](https://www.yardibreeze.com/residential-features/#pricing-caro) enforces a **$100/month** annual-agreement minimum ($400/month for Breeze Premier) (`ev_261d9706...`). [AppFolio](https://www.appfolio.com/pricing) enforces a **50-unit minimum** plus an unpublished minimum spend floor (`ev_eee30648...`). [Propertyware](https://www.propertyware.com/pricing/) enforces a **$250/month** minimum plus a **2x monthly implementation fee**.
2. **Free and low-cost DIY platforms ($0–$28/month) have largely commoditized basic rent collection and maintenance intake, but monetize via payment rails, tenant fees, banking float, or M&A consolidation.** [Avail](https://www.avail.com/pricing), [TurboTenant](https://www.turbotenant.com/pricing/), [Innago](https://innago.com/pricing/), [Stessa](https://www.stessa.com/pricing/), [Baselane](https://www.baselane.com/pricing), and [Landlord Studio](https://www.landlordstudio.com/pricing) all offer $0 entry tiers. In August 2026, TurboTenant acquired [TenantCloud](https://www.tenantcloud.com/pricing), redirecting self-managing signups to `rental.turbotenant.com` while moving property managers to `business.turbotenant.com` (verified live in `ev_c99c5b7b...`).
3. **Several naive "gap" claims are disconfirmed by primary evidence.** Manual/offline payment logging, audit logs, AI maintenance triage, and MCP connectors are *not* open whitespace: DoorLoop (`ev_3a95a6b7...`), AppFolio (`ev_eee30648...`), Rent Manager (`ev_eb8b63cf...`), Rentvine, Hemlane, TurboTenant, and Latchel already ship audit logs, offline recording, AI maintenance agents, or MCP connectors.
4. **PropertyOS's real, defensible wedge is NOT matching enterprise feature sprawl.** PropertyOS is currently a compact, single-owner USD rent and maintenance ledger with strong integer-cent and soft-void foundations — **but it has two immediate structural defects** (voided rent charges permanently block regeneration for that lease-month, and reporting conflates rent-obligation month with cash-receipt date) plus missing export portability and minimal maintenance fields.
5. **Highest-leverage whitespace:** Build an **auditable, processor-agnostic, exportable USD rent ledger + daily follow-up and lightweight maintenance log** for 1–50 unit operators who want clean cash-vs-obligation visibility, reversible/explainable exception handling without double-entry "undeposited funds" ceremonies, and zero payment-rail lock-in — *before* investing in online payment rails, portals, or AI agents.

---

## 2. Scope, REA Methodology & Evidence Trail

Per instructions, the installed `reverse-engineer-anything` (REA) skill (`SKILL.md` v63 and `references/connection-and-recovery.md`, `references/runtime-observation.md`, `references/evidence-workflows.md`) was explicitly read and applied.

### 2.1 REA Tooling & Recovery Path
* **Session tooling condition:** Native `rea.*` MCP tools were not exposed in the active Antigravity session after provider handoff from Codex (a prior Codex call to `rea.capture_browser_scenario` on `appfolio.com/help/vendor-portal` had hit its 20,000 ms server timeout).
* **Documented CLI fallback applied:** Per `SKILL.md` and `references/connection-and-recovery.md`, the locally cached public REA CLI (`rea-agents@7.0.0`, Chromium `159.0.8154.113` in launch mode with temporary owned profile and explicit `command_timeout_ms` of 50,000–60,000 ms) was executed directly against public-facing pricing, feature, and help pages of **seven major direct competitors**.
* **Evidence hierarchy enforced:** Following REA's epistemic rules (`connection-and-recovery.md`), every claim in this report distinguishes:
  * **Tier 1 — REA Controlled Replay (`rea@7.0.0`):** `capture-browser-scenario` + `inspect-analysis-view`, backed by canonical `evidence_format: 2` bundles, `evidence_id`, final `after_url`, accessibility tree byte sizes, SHA-256 digests, and `browser.cleanup` outcomes.
  * **Tier 2 — Direct Read-Only Public HTTP Retrieval:** Standard Node `fetch()` checks of direct vendor pages (explicitly labeled as non-REA shell retrieval, never cited as REA Evidence).
  * **Tier 3 — Public Secondary / Search Summaries:** Used only where primary pages are auth-gated, anti-bot blocked, or quote-only, and always labeled as unverified/secondary rather than vendor-published primary fact.

### 2.2 REA Controlled Replay Evidence Ledger (7 Major Direct Competitors)

All REA scenarios used `browser.mode = "launch"`, `headless = true`, `service_workers = "block"`, `after_each_step = ["url", "accessibility"]`, zero credentials, and zero private endpoints.

| Vendor | REA Evidence ID (`capture_browser_scenario`) | Public Pages Observed (`after_url`) | Accessibility Size / SHA-256 (12) | Completeness & Cleanup | Key Direct Observations |
| --- | --- | --- | --- | --- | --- |
| **AppFolio** | `ev_eee30648151c2b20772274b9ee24444aa6dfdf3206fe8e4ec727cca0c90773eb` | [appfolio.com/pricing](https://www.appfolio.com/pricing); [appfolio.com/property-manager/maintenance](https://www.appfolio.com/property-manager/maintenance) (`/accounting` returned 404) | `22,422 B` (`8c6a0f1477bd`); `26,819 B` (`b654b6d37a9c`) | `complete` / `terminated-owned-process` | Core $1.49 (50-unit min + unpublished min spend), Plus $3.20, Max $5.00; Realm-X Maintenance Performer, Lula Vendor Network, Unit Turn Board, Auditing Center, FolioSpace. |
| **AppFolio (Accounting)** | `ev_e26ca55dd1a86c8fa2e662d90e26e2e873ef3c0e12b095527e9f5ef962c42d24` | [appfolio.com/property-manager/accounting-reporting](https://www.appfolio.com/property-manager/accounting-reporting) | `17,130 B` (`3684d6a1438e`) | `complete` / `terminated-owned-process` | Realm-X Accounting Performer, Corporate + Portfolio Accounting, Plaid bank rec, bulk charges, late fee waivers, payment plans, debt collections, data export. |
| **Buildium** | `ev_cc5ef0e549af19e54f0b849a35ca34c287169f9517d2b7057365c32882565dba` | [buildium.com/pricing/](https://www.buildium.com/pricing/); [buildium.com/features/online-rent-payments/](https://www.buildium.com/features/online-rent-payments/) (`/maintenance-request-tracking/` returned 404) | `16,637 B` (`81ed6a98ae2b`); `9,498 B` (`39006ef5d397`) | `complete` / `terminated-owned-process` | Essential $65/mo (**up to 40 units**), Growth $202/mo, Premium $420/mo (10% annual discount); Online Payments/ePay, Screening, PayNearMe, HappyCo, Nelco, Dropbox Sign listed as add-ons (eSign included on Premium). |
| **Buildium (Help Boundary)** | `ev_c19561a4eb9149fe9ec4b57f83e16c0b6639a020a30fc9338f89ff23685ad94e` | `help.buildium.com/hc/en-us/articles/360026210352`, `360051593334`, `360026038171` -> **redirected 302 to `help.buildium.com/hc/s/login/`** | `419 B` (`a97a5075abaf`); `419 B` (`7a647015ed22`); `397 B` (`f65436697fa5`) | `complete` / `terminated-owned-process` | Confirmed Buildium's Salesforce Experience Cloud Help Hub is **login-gated** for step-by-step reversal/void/work-order docs. Stopped at auth wall without bypass. |
| **Yardi Breeze** | `ev_261d970675254652b83457219dc9652a1f1eca2fcca6b06248c2ddf13312528a` | [yardibreeze.com/residential-features/#pricing-caro](https://www.yardibreeze.com/residential-features/#pricing-caro) (redirect from `/pricing/`); [yardibreeze.com/features/](https://www.yardibreeze.com/features/) | `23,933 B` (`6c29387dd093`); `8,633 B` (`0f424ea23309`) | `complete` / `terminated-owned-process` | Residential Breeze $1/unit ($100/mo min, annual); Breeze Premier $1/unit ($400/mo min); Commercial $2/unit ($200/mo min); Affordable $3/unit ($400/mo min); HOA $1/unit ($400/mo min); clear Breeze vs. Premier feature split. |
| **DoorLoop** | `ev_3a95a6b70f79de80deae57a90fdd16a9da87bd87fd2e789678894a22a0efe2fb` (views `ev_7bb646aa...`, `ev_0117a9bd...`) | [doorloop.com/pricing](https://www.doorloop.com/pricing); [Record a Reversed Payment](https://support.doorloop.com/en/articles/6330092-record-a-reversed-payment-from-a-tenant); [Audit Log Report](https://support.doorloop.com/en/articles/14489347-audit-log-report-track-every-change-in-your-account) | `18,775 B` (`5b9f91d00d6f`); `12,082 B` (`b8535bc91168`); `18,481 B` (`c7c3b8398f81`) | `complete` / `terminated-owned-process` | Consolidated to **DoorLoop One ($199/mo for 10 units, annual)** + AI add-ons Connect (+$100+/mo) & Multiply (+$200+/mo, invite-only) + MCP Connector; 2-step manual reversal requiring Undeposited Funds Bank Deposit; Oct 2026 field-level Audit Log. |
| **Rent Manager (Pricing)** | `ev_eb8b63cf2322663ca4a3634d18ce016ffb17e380896cb62f3e16f1df453ccb26` | [rentmanager.com/pricing/](https://www.rentmanager.com/pricing/) | `10,686 B` (`3a59e1ef6011`) | `complete` / `terminated-owned-process` | Quote-only (no dollar rates printed); Basic capped **up to 100 units**; Plus adds `rmAppSuite Pro`, Service Tech Mapping, AI AR/AP Suite; Premium adds Video Inspections, Maintenance Scheduling, MCP Connector. |
| **Rent Manager (Workflows)** | `ev_afe2d91e83347de705c0fc63bb335609c64e09d59454546328a093d3760c8045` | [rentmanager.com/accounting/](https://www.rentmanager.com/accounting/); [rentmanager.com/business-operations/](https://www.rentmanager.com/business-operations/) | `19,665 B` (`7fdeb238dfc6`); `19,427 B` (`11dea634bfae`) | `complete` / `terminated-owned-process` | Complete AR/AP, Charge Types, Bank Deposits, Zego ePay & Lockbox, CheckFreePay CashPay (30k sites), AvidPay, Service Issues with field photo + tenant e-sign-off, Violations, Metered Utilities, Inventory. |
| **TurboTenant & TenantCloud** | `ev_c99c5b7bf63e5f0f3ef44bbc7739c65935d2bd8ae9c9a243acf4f539cd87a2ce` | [turbotenant.com/pricing/](https://www.turbotenant.com/pricing/); [tenantcloud.com/pricing](https://www.tenantcloud.com/pricing); [support.turbotenant.com/en/](https://support.turbotenant.com/en/) | `30,244 B` (`7d7f45d89721`); `10,564 B` (`80393d35483b`); `3,682 B` (`e72eb8c1be88`) | `complete` / `terminated-owned-process` | Post-Aug 2026 consolidation verified live: TenantCloud `Log In` -> `business.turbotenant.com/login`, `Sign Up` -> `rental.turbotenant.com/auth/signup?tc_signup_transfer=true`, identical Free ($0) / Essentials ($12.42) / Pro ($16.58) / Business ($100+/mo) tiers; Help Center lists `Transitioning to TurboTenant` and `TurboTenant Business` collections. |
| **Avail** | `ev_48d5f754b62569b6039d73ba6d45c05d9e50db0822237982adb46bcca1b244b1` | [avail.com/pricing](https://www.avail.com/pricing) (redirect from `avail.co`); [avail.com/](https://www.avail.com/) | `10,590 B` (`6f66a7d9fa93`); `16,135 B` (`aad3bb130084`) | `complete` / `incomplete` *(cleanup timeout after capture; documented)* | Unlimited $0/unit ($2.50 ACH, 3.5% card); Unlimited Plus $9/unit/mo ($0 ACH, FastPay, custom/clonable leases); maintenance ticket creation, auto-forwarding to pros, repair costs synced to Accounting dashboard. |

### 2.3 Non-REA Direct Read-Only HTTP Verifications (Labeled Separately)
To verify direct URLs and published pricing across smaller-owner, mid-market, and specialist tools without claiming REA Evidence for plain HTTP fetches, direct read-only HTTP `200 OK` checks were run on:
[Innago Pricing](https://innago.com/pricing/), [RentRedi Pricing](https://rentredi.com/pricing), [Stessa Pricing](https://www.stessa.com/pricing/), [Baselane Pricing](https://www.baselane.com/pricing), [Landlord Studio Pricing](https://www.landlordstudio.com/pricing), [Hemlane Pricing](https://www.hemlane.com/pricing/), [Rentec Direct Pricing](https://www.rentecdirect.com/pricing), [Rentec Starter](https://www.rentecdirect.com/pricing-starter), [Rentvine Pricing](https://www.rentvine.com/pricing), [Propertyware Pricing](https://www.propertyware.com/pricing/), [PayHOA Pricing](https://www.payhoa.com/pricing/), [Property Meld](https://propertymeld.com/), [Latchel](https://latchel.com/), [Buildium Accounting](https://www.buildium.com/features/property-management-accounting/), [Buildium Resident Center](https://www.buildium.com/features/resident-center/), [DoorLoop Work Orders](https://www.doorloop.com/features/work-orders), [DoorLoop Rent Collection](https://www.doorloop.com/features/rapid-rent), [TurboTenant Rent Collection](https://www.turbotenant.com/collect-rent-payments-online/), [TurboTenant Maintenance](https://www.turbotenant.com/rental-property-maintenance/), [TenantCloud Rent Collection](https://www.tenantcloud.com/rent-collection), and [TenantCloud Maintenance](https://www.tenantcloud.com/maintenance).

Blocked or unreachable pages were *not* bypassed: `zillow.com/rental-manager/` returned HTTP `403` ("Access to this page has been denied"); `apartments.com/rental-manager` and `landlordy.com` timed out on direct HTTP fetch; `help.turbotenant.com` timed out (`ERR_CONNECTION_TIMED_OUT`), and article `8627445` on `support.turbotenant.com` returned `404`.

---

## 3. PropertyOS Current Baseline Audit

A fair comparison requires measuring PropertyOS strictly against what exists in code today ([portfolio.mjs](../../portfolio.mjs), [lib/portfolio-db.mjs](../../lib/portfolio-db.mjs), [lib/records.mjs](../../lib/records.mjs), [app/workspace.jsx](../../app/workspace.jsx), [app/actions.js](../../app/actions.js), [db/001-portfolio.sql](../../db/001-portfolio.sql)–[db/006-void-reasons.sql](../../db/006-void-reasons.sql), [lib/auth.mjs](../../lib/auth.mjs)).

### 3.1 Verified Strengths (Already Built & Tested)
* **Disciplined USD ledger primitives:** Monetary amounts are stored as integer cents (`bigint`, validated `1..10_000_000_000`, i.e., $0.01–$100M) with server-side validation (`lib/records.mjs`) and row-level portfolio locking (`SELECT id FROM "user" WHERE id = $1 FOR UPDATE` in `lib/portfolio-db.mjs`).
* **Idempotent charge generation & term clamping:** `missingRentCharges()` (`portfolio.mjs:16-26`) generates one charge per active lease-month, clamps `dueDate` to month end and `[lease.start, lease.end]`, and snapshots `amount` and `dueDate` so later lease edits do not rewrite historical issued charges (unlike Stessa's documented retroactive rent-edit hazard).
* **Automatic partial-payment & overdue rollups:** `rentRoll()` (`portfolio.mjs:28-42`) automatically aggregates active payments per `(leaseId, month)`, calculates `balance = max(0, charge.amount - paid)`, prevents overpayment above remaining balance, and derives `Paid | Overdue | Partial | Open`.
* **Non-destructive void trail & early-termination guardrails:** Both payments and charges soft-void with timestamp + mandatory 3–200 char reason (`db/004`–`db/006`), displayed inline (`Voided` badge + reason + `Voided charges` table in `app/workspace.jsx:297-318`). Active payments lock lease `unitId`, `tenantId`, `start`, and `rent`; active charges block voiding while active payments exist; `endLease()` atomically shortens `lease.end` and voids future unpaid charges with `'Lease ended early'` (`lib/portfolio-db.mjs:121-150`).
* **Zero setup tax or payment-rail lock-in:** Email/password (Better Auth) or Neon Auth login, guided empty-state setup (`Property -> Units -> Tenants and leases`), 6 navigation tabs (`Overview`, `Properties`, `Tenants`, `Leases`, `Rent`, `Maintenance`), and fast manual recording for Bank transfer, Check, Cash, Card, or Other.

### 3.2 Verified Product Gaps & Structural Defects
1. **Irrecoverable Voided-Charge Trap (Confirmed Bug):** `propertyos_charges` uses `PRIMARY KEY (owner_id, "leaseId", month)` ([db/002-rent-ledger.sql](../../db/002-rent-ledger.sql)), and `missingRentCharges()` ([portfolio.mjs:21](../../portfolio.mjs)) filters `state.charges` *without* excluding voided charges (`charge => charge.month === month`). If a manager voids a charge by mistake — or ends a lease early and later extends it back — that `(leaseId, month)` key is permanently consumed. Neither regeneration nor any UI action can recreate or reinstate the charge.
2. **Rent-Month vs. Cash-Received Conflation:** The 6-month dashboard chart ([app/workspace.jsx:48-51](../../app/workspace.jsx)) groups payments by `payment.month` (rent obligation month), not `payment.date` (cash receipt date), and the `Payment history` table ([app/workspace.jsx:276](../../app/workspace.jsx)) only shows payments for the selected rent month. A $500 payment received June 2 for May rent appears solely under May; an operator cannot see "cash received in June" for bank reconciliation or cash-basis tax prep.
3. **Zero Data Export or Portability:** No CSV, JSON, or PDF export exists for rent roll, payment history, tenant ledger, or maintenance logs. Operators cannot hand records to a CPA, owner, court, or another system.
4. **Rigid Single-Charge-Per-Month Ledger:** No late fees, security deposits, utility/pet/parking charges, prorated partial-month amounts, credit memos, or overpayment carryover (`record.amount > row.balance` throws an error in `portfolio.mjs:80`).
5. **High-Friction Correction & Navigation UX:** Voids and lease endings rely on native `window.prompt()` ([app/workspace.jsx:200,215,228](../../app/workspace.jsx)) with no consequence preview, no link from a blocked charge void to its blocking payment(s), no lease-centric multi-month ledger screen, and no search/filter outside rent status.
6. **Thin Maintenance Data Model:** `propertyos_maintenance` ([db/001-portfolio.sql:57-68](../../db/001-portfolio.sql)) tracks only `title`, `unitId`, `priority`, `status`, free-text `assignee`, and creation `date`. Absent: description/notes, category, tenant link, vendor contact, cost/invoice amount, photos/attachments, scheduled/resolved dates, and status filtering/sorting.
7. **Strict Single-User Isolation:** `propertyos_organizations` ([db/003-organizations.sql](../../db/003-organizations.sql)) keys on `owner_id text PRIMARY KEY` (1 user = 1 org). No teammates/RBAC, owner statements, tenant portal, or vendor portal.
8. **No Automated Communications, Online Rails, Leasing, or Documents:** No payment reminders, tenant receipts, online ACH/card processing, screening, e-sign leases, or file storage.

---

## 4. Verifiable 2026 Pricing, Tier Limits & Payment Rail Economics

All dollar figures below come from **direct December 2026 vendor pages** (Tier 1 REA or Tier 2 direct HTTP). Where a vendor does not publish a number publicly, it is explicitly marked **Not publicly documented** rather than presenting third-party guesses as vendor fact.

| Vendor & Segment | Plan Tiers (Verified Dec 2026) | Starting Monthly Price & Unit/Minimum Limits | Tenant Online Payment Fees (ACH / Card) | Evidence Tier & Primary Source |
| --- | --- | --- | --- | --- |
| **AppFolio** (Mid/Enterprise PM) | Core / Plus / Max | Core **$1.49/unit** (**50-unit min** + unpublished min spend); Plus **$3.20/unit**; Max **$5.00/unit** (quote-based minimums) | Not publicly printed on `/pricing` *(secondary reports cite $2.49 eCheck, ~2.99% card, ~$9.99 debit)* | Tier 1 REA (`ev_eee30648...`) — [appfolio.com/pricing](https://www.appfolio.com/pricing) |
| **Buildium** (Small/Mid PM) | Essential / Growth / Premium | Essential **$65/mo** (**capped at 40 units**); Growth **$202/mo**; Premium **$420/mo** (10% off annual; scales with unit count) | ePay is an **add-on** on all tiers; Premium includes 1st yr free incoming EFT *(exact per-tier EFT fees behind info tooltips/secondary: ~$2.35 / $1.35 / $0.60, 2.99% card)* | Tier 1 REA (`ev_cc5ef0e5...`) — [buildium.com/pricing/](https://www.buildium.com/pricing/) |
| **Yardi Breeze** (Small/Mid PM) | Breeze / Breeze Premier (Residential, Commercial, HOA, Affordable) | Res. Breeze **$1/unit** (**$100/mo min**, annual); Res. Premier **$1/unit** (**$400/mo min**, annual); Comm. Breeze **$2/unit** ($200/mo min); Affordable Premier **$3/unit** ($400/mo min); HOA Premier **$1/unit** ($400/mo min) | Exact ACH/card schedule not printed on pricing carousel *(vendor marketing cites ACH/debit/credit + PayNearMe walk-in cash)* | Tier 1 REA (`ev_261d9706...`) — [yardibreeze.com/residential-features/#pricing-caro](https://www.yardibreeze.com/residential-features/#pricing-caro) |
| **DoorLoop** (Mid PM) | **DoorLoop One** (+ Connect / Multiply AI add-ons) | **$199/mo** for **10 units** billed annually ("The top plan is the only plan"); Connect **+$100+/mo**; Multiply **+$200+/mo** (invite-only) | Exact fee schedule behind FAQ accordion on `/pricing`; pass-to-tenant supported; Stripe-backed (T+3 funding) | Tier 1 REA (`ev_3a95a6b7...`) — [doorloop.com/pricing](https://www.doorloop.com/pricing) |
| **Rent Manager** (Mid/Enterprise PM) | Basic / Plus / Premium | **Quote-only** (no dollar amounts published); **Basic capped at 100 units** *(unverified secondary sites estimate ~$1–$3/unit, $200–$500/mo mins)* | Processed via Zego ePay + CheckFreePay CashPay (30k locations); exact fee schedule quote-only | Tier 1 REA (`ev_eb8b63cf...`) — [rentmanager.com/pricing/](https://www.rentmanager.com/pricing/) |
| **TurboTenant / TenantCloud** (DIY + Small PM) | Free / Essentials / Pro / Business | Free **$0/mo** (1 bank acct); Essentials **$12.42/mo** (annual); Pro **$16.58/mo** (annual, unlim. bank accts); Business **custom / starting at $100/mo** (20+ units, via `business.turbotenant.com`) | Free: **$2 ACH**, **3.49% card**; Pro/paid: **$0 ACH**, **3.49% card**; renter screening $45 | Tier 1 REA (`ev_c99c5b7b...`) + Tier 2 HTTP — [turbotenant.com/pricing/](https://www.turbotenant.com/pricing/), [tenantcloud.com/pricing](https://www.tenantcloud.com/pricing), [collect-rent-payments-online](https://www.turbotenant.com/collect-rent-payments-online/) |
| **Avail** (DIY Landlords) | Unlimited / Unlimited Plus | Unlimited **$0/unit** (unlimited units); Unlimited Plus **$9/unit/mo** | Unlimited: **$2.50 ACH**, **3.5% card**; Unlimited Plus: **$0 ACH** (waived), **3.5% card**, FastPay next-day | Tier 1 REA (`ev_48d5f754...`) — [avail.com/pricing](https://www.avail.com/pricing) |
| **Rentec Direct** (DIY + Small/Mid PM) | Starter / Pro / PM | Starter **$25/mo flat** (**up to 10 properties**, 3 users, 1 ACH acct); Pro **$50/mo** min (save $60/yr); PM **$50/mo** min (adds trust accounting & owner portal) | Starter: **$2.00 ACH**, 3.50% card; Pro/PM: **1 free ACH/property/mo** ($0.50 excess), $0.50 outgoing ACH, 2.95% Visa/MC/Disc, $4.99 PayNearMe (+$200 setup) | Tier 2 HTTP — [rentecdirect.com/pricing](https://www.rentecdirect.com/pricing), [pricing-starter](https://www.rentecdirect.com/pricing-starter) |
| **RentRedi** (DIY Landlords) | Single flat-rate plan | **$49.58/mo** monthly or **$16.58/mo** annual ($199/yr); unlimited units, tenants, teammates | Stripe/Plaid ACH, card, cash (2-day payouts); exact tenant fee schedule not printed in pricing summary | Tier 2 HTTP — [rentredi.com/pricing](https://rentredi.com/pricing) |
| **Innago** (DIY / Small PM) | Single free landlord tier | **$0/mo**, no setup fee, no contract | Tenant-paid processing fees *(secondary/prior docs cite $2 ACH, 2.99% card; not printed in static HTML of `/pricing/`)* | Tier 2 HTTP — [innago.com/pricing/](https://innago.com/pricing/) |
| **Stessa** (Investor Accounting) | Essentials / Manage / Pro | Essentials **$0/mo** (unlim. properties); Manage **$12/mo** annual ($15 monthly); Pro **$28/mo** annual ($35 monthly) | Cash Management ACH free; external ACH/card fees not printed on main pricing cards *(secondary: ~3% card)* | Tier 2 HTTP — [stessa.com/pricing/](https://www.stessa.com/pricing/) |
| **Baselane** (Landlord Banking) | Core / Smart | Core **$0/mo**; Smart **$20/mo** annual (30-day trial) | ACH free to Baselane account *(secondary: $2–$5 external ACH, 3.49% card)* | Tier 2 HTTP — [baselane.com/pricing](https://www.baselane.com/pricing) |
| **Landlord Studio** (DIY Accounting) | Go / Pro / Pro Plus | Go **$0** (**3 units max**, 1 user, 10 docs); Pro **$12/mo** annual ($144/yr) for 3 units + **$1/extra unit** (3 users); Pro Plus **$28/mo** annual ($336/yr, 10 users) | **$2.50 ACH** (landlord or pass-to-tenant), **3.49% card**, $45+ screening | Tier 2 HTTP — [landlordstudio.com/pricing](https://www.landlordstudio.com/pricing) |
| **Hemlane** (Hybrid Software + Ops) | Starter / Basic / Essential / Complete / Business (50+) | Starter **$0** (ads/apps/basic); Basic **$34/mo + $2.50/unit**; Essential **$34/mo + $24/unit** (24/7 repair coord.); Complete **$34/mo + $65/unit** (rental assistant); 20% off annual | **$0 ACH fees** on Basic+ | Tier 2 HTTP — [hemlane.com/pricing/](https://www.hemlane.com/pricing/) |
| **Rentvine** (Professional PM) | Single all-inclusive plan | **"As low as $1.50/unit"** (custom quote + one-time onboarding setup; 45-day migration) | Not publicly documented on `/pricing` | Tier 2 HTTP — [rentvine.com/pricing](https://www.rentvine.com/pricing) |
| **Propertyware** (SFR PM) | Basic / Plus / Premium | Basic **$1/unit ($250/mo min)**; Plus **$1.50/unit ($350/mo min)**; Premium **$2/unit ($450/mo min)** + **2x monthly implementation fee**; API +$1/unit; billed in 50-unit increments | Transaction fees apply; exact rates not printed on `/pricing/` | Tier 2 HTTP — [propertyware.com/pricing/](https://www.propertyware.com/pricing/) |
| **Apartments.com / Zillow** (Listing-Led Free) | Free small-landlord tier | Free core rent collection for small landlords *(Zillow charges for extra listings; Apartments.com 5+ unit pricing custom)* | Secondary/prior vendor docs: **$0 ACH** on both; ~2.75% card on Apartments.com *(Zillow direct check HTTP 403; Apartments.com timed out)* | Tier 3 Secondary (blocked/timed out on direct HTTP) |

**Pricing takeaway for a 15-unit operator:**
* **Mid-market PM suites:** Yardi Breeze ($100/mo, annual), Buildium Essential ($65/mo, hits 40-unit wall -> $202/mo), DoorLoop One ($199/mo), Propertyware ($250/mo + $500 setup), AppFolio (ineligible below 50 units).
* **DIY / small-owner suites:** $0–$24/mo subscription (`Landlord Studio Pro` $24/mo, `TurboTenant Pro` $16.58/mo, `RentRedi` $16.58/mo annual, `Avail Unlimited Plus` $135/mo for 15 units at $9/unit!, `Hemlane Basic` $71.50/mo, `Rentec Pro` $50/mo). Notice how **per-unit DIY tiers like Avail Unlimited Plus ($9/unit = $135/mo at 15 units)** become surprisingly expensive very fast, while **$0 tiers shift $2–$2.50/mo ACH fees onto tenants**.

---

## 5. Feature & Workflow Capability Matrix

**Legend:** `Yes` = Confirmed present in primary vendor docs/REA; `Tier / Add-on` = Requires higher plan or paid add-on; `Partial` = Present with documented structural constraints; `Absent` = Confirmed absent in code or explicit vendor docs; `Unknown / Gated` = Not publicly documented or behind login wall (never assumed absent).

| Capability / Workflow | **PropertyOS** (`8e1fe99`) | **AppFolio** | **Buildium** | **Yardi Breeze** | **DoorLoop** | **Rent Manager** | **TurboTenant / TenantCloud** | **Avail** | **Rentec Direct** | **Landlord Studio** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Manual / Offline USD Rent Recording** | **Yes** | Yes *(Sec.)* | Yes *(Sec.)* | Yes *(Sec.)* | **Yes** *(REA)* | **Yes** *(REA)* | Yes *(Sec.)* | Yes *(Sec.)* | Yes *(HTTP)* | Yes *(HTTP)* |
| **Online Rent Payments (ACH / Card)** | **Absent** | **Yes** *(REA)* | **Tier / Add-on** *(ePay)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(Zego)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(HTTP)* |
| **Immutable Issued Charges (Protected on Lease Edit)** | **Yes** | Yes *(GL)* | Yes *(GL)* | Yes *(GL)* | Yes *(GL)* | Yes *(GL)* | Unknown / Gated | Unknown / Gated | Yes *(GL)* | Partial *(manual arrears flag)* |
| **Partial Payments + Auto Balance Carry** | **Yes** | **Yes** *(configurable)* | **Yes** *(custom alloc.)* | Yes *(Sec.)* | **Yes** *(toggle)* | **Yes** *(AR)* | **Yes** *(HTTP)* | Partial *(Sec.)* | Yes | **Partial** *(flag incomplete)* |
| **Reversible Charge Void / Correction Recovery** | **Absent** *(bug: PK blocks regen)* | Yes *(credit/reverse, Sec.)* | Unknown / Gated *(401/login)* | Yes *(unapply/neg. charge, Sec.)* | **Yes** *(edit/reverse/delete, REA)* | Yes *(rollback/credit, Sec.)* | Unknown / Gated | Unknown / Gated | Unknown / Gated | Unknown / Gated |
| **Inline Void Reason + Row-Level Audit Trail** | **Yes** *(inline)* | **Yes** *(Auditing Center, separate)* | Unknown / Gated | Unknown / Gated | **Yes** *(Audit Log report, field diff, REA)* | Unknown / Gated | Unknown / Gated | Unknown / Gated | Unknown / Gated | Unknown / Gated |
| **Separate Rent Month vs. Cash Received Date Reporting** | **Absent** *(rent month only)* | **Yes** *(Cash/Accrual)* | **Yes** *(Cash/Accrual)* | **Yes** *(GL + drill-down)* | **Yes** *(REA)* | **Yes** *(Cash/Accrual)* | Partial *(accounting on Pro)* | Partial *(income/expense)* | **Yes** *(GL)* | **Yes** *(Schedule E on Pro)* |
| **Late Fees, Deposits, Utility / Ad-Hoc Charges** | **Absent** | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(HTTP)* |
| **Full Double-Entry GL & Trust Accounting** | **Absent** | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Partial** *(Business / Pro tax)* | **Absent** *(I&E only)* | **Tier / Add-on** *(PM tier)* | **Absent** *(cash I&E + Xero)* |
| **Maintenance Requests & Work Orders** | **Partial** *(6 fields, no notes/cost)* | **Yes** *(+ AI Performer, REA)* | **Yes** *(Resident Ctr, HTTP)* | **Yes** *(+ invoice link, REA)* | **Yes** *(+ Vendor Portal, REA)* | **Yes** *(Service Issues + e-sign, REA)* | **Yes** *(+ AI + Thumbtack, HTTP)* | **Yes** *(+ auto-forward, REA)* | **Yes** *(HTTP)* | **Yes** *(HTTP)* |
| **Maintenance Cost / Vendor Bill Linking** | **Absent** | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(REA)* | **Yes** *(HTTP)* | **Yes** *(HTTP)* |
| **Resident / Owner / Vendor Portals** | **Absent** | **Yes** *(all 3, REA)* | **Yes** *(HTTP)* | **Yes** *(REA)* | **Yes** *(all 3, REA)* | **Yes** *(all 3, REA)* | **Partial** *(Tenant + ServicePro; Owner on Bus.)* | **Partial** *(Tenant portal only)* | **Tier / Add-on** *(Owner on PM)* | **Partial** *(Tenant portal)* |
| **CSV / PDF / Tax Export Portability** | **Absent** | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(REA)* | **Tier / Add-on** *(Pro)* | Yes *(HTTP)* | **Yes** *(HTTP)* | **Tier / Add-on** *(Pro)* |
| **Multi-User Team & RBAC** | **Absent** *(1 user = 1 org)* | **Yes** *(REA)* | **Yes** *(REA)* | **Yes** *(menu-level on Premier)* | **Yes** *(unlimited, REA)* | **Yes** *(REA)* | **Tier / Add-on** *(Business)* | **Absent** *(single DIY)* | **Yes** *(3 Starter / unlim. Pro)* | **Tier / Add-on** *(1 / 3 / 10)* |
| **AI Agents / MCP Connector (2026)** | **Absent** | **Yes** *(Realm-X Performers)* | **Yes** *(Lumina AI)* | Not publicly documented | **Yes** *(Connect/Multiply + MCP)* | **Yes** *(Orion AI + MCP on Prem.)* | **Yes** *(Maint. AI + Lease Audit AI)* | Not publicly documented | **Yes** *(AI tools)* | **Yes** *(Ask Cate Beta)* |

---

## 6. Concrete Workflow Reconstructions (7 Major Direct Competitors)

### 6.1 AppFolio Property Manager
* **Sources:** REA `ev_eee30648...` ([pricing](https://www.appfolio.com/pricing), [maintenance](https://www.appfolio.com/property-manager/maintenance)), REA `ev_e26ca55d...` ([accounting-reporting](https://www.appfolio.com/property-manager/accounting-reporting)); secondary operational guides where AppFolio's Help Center is customer-gated.
* **Rent Billing & Collection Workflow:**
  1. Recurring rent and fee schedules post charges to tenant ledgers; staff can also upload **Bulk Tenant Charges** and configure **Automated Late Fees** and **Payment Plans** (`ev_e26ca55d...`).
  2. Residents log into **FolioSpace** (`account.appfolio.com/resident/sign-in`) to inspect monthly ledger balances and pay via eCheck/ACH or card, with property-level configuration to allow or block online partial payments *(secondary)*; offline checks/cash are entered manually into receivables *(secondary)*.
  3. **Auto Bank Reconciliation** matches deposits via Plaid; **Portfolio Accounting** lets managers pay bills across an owner's full available funds with automatic distribution true-ups; **Corporate Accounting** merges management-company and property books into a Unified Chart of Accounts (`ev_e26ca55d...`).
  4. **Delinquency & Corrections:** Past-due receivables flow into delinquency reporting, bulk/case-by-case **Late Fee Waivers**, and **Tenant Debt Collections** (`ev_e26ca55d...`). Accounting integrity relies on immutable reversals/credits (`Enter Credit` / `Reverse Receipt`) rather than hard deletion *(secondary)*, backed by the centralized **Auditing Center** filterable by user, property, date, and entity (`ev_eee30648...`).
* **Maintenance & Work Order Workflow:**
  1. Resident submits request via FolioSpace, text, email, or Contact Center with photos (`ev_eee30648...`).
  2. **Realm-X Maintenance Performer** (agentic AI) analyzes images, replies to the resident, troubleshoots simple fixes, prioritizes emergencies, and assigns either an in-house technician (also schedulable on a drag-and-drop calendar) or a local vendor — falling back to the **Lula Vendor Network** when regular techs are unavailable (`ev_eee30648...`).
  3. Performer texts technicians/vendors for real-time status updates; staff track unit turns on the **Unit Turn Board** and complete mobile inspections (`ev_eee30648...`).
  4. Completed work flows directly into purchase order approvals, mobile vendor payments, and rule-based automated owner billing inside the same accounting database (`ev_eee30648...`).
* **Where AppFolio falls short for PropertyOS's target user:** Unavailable below **50 units** (plus unpublished minimum spend and onboarding complexity), high workflow overhead for a small landlord logging manual/mixed payments.

### 6.2 Buildium (A RealPage Company)
* **Sources:** REA `ev_cc5ef0e5...` ([pricing](https://www.buildium.com/pricing/), [online-rent-payments](https://www.buildium.com/features/online-rent-payments/)), REA `ev_c19561a4...` (confirming `help.buildium.com` is login-gated), Tier 2 HTTP ([property-management-accounting](https://www.buildium.com/features/property-management-accounting/), [resident-center](https://www.buildium.com/features/resident-center/)).
* **Rent Billing & Collection Workflow:**
  1. Leases generate recurring rent charges on lease ledgers inside Buildium's double-entry accounting engine (`property-management-accounting`).
  2. Residents access **Resident Center** (web + mobile app) to pay via ACH/card (requires **ePay** add-on across Essential/Growth/Premium, `ev_cc5ef0e5...`), set up autopay, pay retail cash via **PayNearMe**, or split installments via **Livble** while the manager receives full rent on schedule (`resident-center`).
  3. Manual check/cash receipts are logged onto lease ledgers, with bank statement auto-reconciliation and trust-accounting compliance reports (`property-management-accounting`).
  4. **Corrections & Reversals (Auth-Gated Limitation):** Exact step-by-step UI procedures for reversing tenant payments and voiding pending ePayments live behind `help.buildium.com/hc/s/login/` (`ev_c19561a4...`). Secondary documentation indicates pending ePayments have only a short void window (~hours) before requiring a refund, while returned ePayments can auto-post reversals and NSF/late fees *(Tier 3 secondary — not directly verified due to login wall)*.
* **Maintenance & Work Order Workflow:**
  1. Residents submit maintenance requests with descriptions and photos in **Resident Center** (`resident-center`).
  2. Managers convert requests into work orders assigned to staff or vendors, coordinate appointments via preset maintenance-team availability, and share live repair status back to residents (`resident-center`).
  3. Completed work orders convert directly into vendor bills paid online through Buildium accounting, with optional paid add-ons for **HappyCo** inspections and the **Maintenance Contact Center** (`ev_cc5ef0e5...`, `property-management-accounting`).
* **Where Buildium falls short for PropertyOS's target user:** Hard **40-unit ceiling** on Essential ($65/mo) triggering a **3.1x jump to $202/mo Growth**; fragmented add-on pricing (ePay, TransUnion screening, Dropbox Sign eSignatures, HappyCo inspections, Nelco 1099s, RevSpring check printing/EZMail); login-gated documentation.

### 6.3 Yardi Breeze & Breeze Premier
* **Sources:** REA `ev_261d9706...` ([residential-features/#pricing-caro](https://www.yardibreeze.com/residential-features/#pricing-caro), [features](https://www.yardibreeze.com/features/)); secondary community/help notes for ledger edit mechanics.
* **Rent Billing & Collection Workflow:**
  1. Properties, units, and leases automate recurring rent and fee postings (`ev_261d9706...`).
  2. Tenants view balances and pay online via ACH, debit, or credit card, or via **PayNearMe** walk-in cash; staff process checks faster using **batch receipts** (`ev_261d9706...`).
  3. **Breeze Premier** adds controls against unauthorized rent increases, **rent deferral payments and accounting**, batch GL processing, custom financial statements, and **corporate + property GLs** (`ev_261d9706...`).
  4. Financial statements support **click-through drill-down to transaction-level details**, alongside escrow/trust accounting, 1099 e-filing, and owner pro-rata statements with stipulated reserve calculations (`ev_261d9706...`).
  5. **Corrections:** Exact UI steps are not published on open web pages (Yardi serves help inside the app and live chat). Secondary accounts note unpaid charges can be deleted while paid charges require unapplying/reversing the receipt first, and closed accounting periods require offsetting negative charges/credits *(Tier 3 secondary)*.
* **Maintenance & Work Order Workflow:**
  1. Residents submit online maintenance requests; staff capture photos/videos on smartphone/tablet and attach supporting documents (`ev_261d9706...`).
  2. Tasks are assigned to vendors or employees with centralized progress notes and unit/resident maintenance history (`ev_261d9706...`).
  3. Work order completion links directly to vendor invoices (with **Breeze Premier** adding multi-tier **invoice approval workflows with approver limits**, job cost tracking with budgets/contracts/retention, and optional outsourced **Full Service Invoice Processing**), and managers can **automatically charge tenants for work done** (`ev_261d9706...`).
* **Where Yardi Breeze falls short for PropertyOS's target user:** **$100/month minimum on an annual agreement** ($1,200/year floor even for 5 units) and **$400/month minimum** for Premier features like state-based leases, CRM queues, and invoice approvals; help docs are in-app rather than open web.

### 6.4 DoorLoop (`DoorLoop One` + AI Agents)
* **Sources:** REA `ev_3a95a6b7...` ([pricing](https://www.doorloop.com/pricing), [Record a Reversed Payment](https://support.doorloop.com/en/articles/6330092-record-a-reversed-payment-from-a-tenant), [Audit Log Report](https://support.doorloop.com/en/articles/14489347-audit-log-report-track-every-change-in-your-account)); Tier 2 HTTP ([work-orders](https://www.doorloop.com/features/work-orders), [rapid-rent](https://www.doorloop.com/features/rapid-rent)).
* **Rent Billing & Collection Workflow:**
  1. Leases generate recurring rent and automated late fees; payments arrive online via Stripe (ACH, credit/debit, autopay; fees passable to tenants) or are logged manually as check/cash (`ev_3a95a6b7...`, `rapid-rent`).
  2. Live bank sync + QuickBooks Online sync + customizable Chart of Accounts + bulk payments/credits + CAM reconciliation come standard in **DoorLoop One** (`ev_3a95a6b7...`).
  3. Optional AI add-on (**Multiply**, +$200+/mo) includes a **Rent Collection Agent** that *"checks the ledger before any reminder goes out"* (`ev_3a95a6b7...`).
* **Exact Verified Exception / Reversal & Audit Workflow (REA Primary Reconstruction):**
  1. DoorLoop's Oct 30, 2026 guide explicitly splits three correction paths (`ev_3a95a6b7...`, `ev_0117a9bd...`):
     * **Wrong amount entered on a manual payment:** *Edit* the payment details directly — do not reverse it.
     * **Online ePay return/give-back:** Bounced ePay reversals happen automatically (manual `Reverse` is unavailable); returning funds to a tenant requires a **Refund**.
     * **Manual/offline payment didn't clear (e.g., bounced check):** Two-step ceremony:
       * *Step 1:* `Leasing > Leases > [Lease] > Transactions > 3-dots > Reverse` -> set `Returned Payment Date`, optional `Apply a Returned Payment Fee` (defaulting to `Revenue > Returned Payment Fee`), and optional Memo.
       * *Step 2:* Because the reversal lands in **Undeposited Funds**, the operator must ALSO go to `Create New > Bank Deposit`, select the bank account, check the `Reversed Payment` item, and click `Create Deposit` so the bank register reflects the outflow.
  2. **Undoing a mistaken reversal:** Requires deleting the bank deposit first, then deleting the reversal line on `Transactions` — and DoorLoop warns this *will not* notify the tenant (`ev_0117a9bd...`). Meanwhile, late fees recalculate retroactively (taking up to several hours).
  3. **Audit Log (`Reports -> Audit Log`, Oct 25, 2026):** Tracks every `Created`, `Updated` (with side-by-side field-level old/new diff), `Deleted`, and `Viewed` event across all entity types for the lifetime of the account, with IP, location, user-agent, and special Access Indicators (Support Technician, Impersonation, API badge), filterable and exportable (`ev_3a95a6b7...`).
* **Maintenance & Work Order Workflow:**
  1. Tenants submit requests in the Tenant Portal (or staff log them); work orders assign to vendors/staff with parts, labor, priority, and due dates (`ev_3a95a6b7...`, `work-orders`).
  2. Vendors receive work orders via the **Vendor Portal**, can communicate directly with tenants to schedule, and are paid through DoorLoop (`work-orders`).
  3. Optional **Maintenance Ops Agent** (Multiply add-on) automates request -> vendor coordination -> approvals -> completion -> paid bill (`ev_3a95a6b7...`).
* **Where DoorLoop falls short for PropertyOS's target user:** **$199/month minimum** even for 1–10 units (`DoorLoop One` killed the affordable entry tier); 2-step Undeposited Funds bank-deposit ceremony for manual payment reversals; audit history lives in a separate report rather than inline on the affected charge/payment row.

### 6.5 Rent Manager (London Computer Systems)
* **Sources:** REA `ev_eb8b63cf...` ([pricing](https://www.rentmanager.com/pricing/)), REA `ev_afe2d91e...` ([accounting](https://www.rentmanager.com/accounting/), [business-operations](https://www.rentmanager.com/business-operations/)); secondary docs for ledger unapply/rollback mechanics.
* **Rent Billing & Collection Workflow:**
  1. Managers define granular **Charge Types** (rent, late fees, parking, storage) and post recurring or one-time charges inside a full simultaneous cash- and accrual-basis double-entry accounting system (`ev_afe2d91e...`).
  2. Payments enter via **Zego ePay** (online ACH/card), **CashPay** (30,000 CheckFreePay locations), desktop **Check Scanning / Zego Lockbox**, in-field mobile capture (`rmAppSuite Pro`), or manual `Receive Payments` -> `Bank Deposits` (`ev_afe2d91e...`).
  3. Delinquency schedules trigger personalized notices by email, text, **Phone Broadcast**, or **Virtual Post Office**; Plus adds **AI-Powered AR/AP Suite** and **AI-Powered Banking Insights** (`ev_eb8b63cf...`, `ev_afe2d91e...`).
  4. **Corrections:** Double-entry rules enforce a "Deposit First" constraint (batched payments must be unlinked from their bank deposit before deletion/reversal), batch **Posting Rollbacks** undo erroneous recurring charge runs, and payment allocation editors allow unapplying/reapplying funds across open charges *(Tier 3 secondary — Rent Manager's detailed docs live behind `rmu.rentmanager.com` / Customer Portal)*.
* **Maintenance & Work Order Workflow:**
  1. Maintenance tasks are tracked as **Service Issues** and **Work Orders**, managed on desktop or in the field via **`rmAppSuite Pro`** (Plus/Premium) (`ev_eb8b63cf...`, `ev_afe2d91e...`).
  2. Field techs conduct photo inspections, update service-issue status, upload completion photos, and collect **electronic tenant sign-off on completed work** directly in the app (`ev_afe2d91e...`).
  3. Plus adds **Service Tech Mapping**; Premium adds **Video Inspections**, **Maintenance Scheduling**, and an **MCP Connector**; AP integrates **AvidXchange (AvidPay / AvidInvoice)** and **Inventory Management** (`ev_eb8b63cf...`, `ev_afe2d91e...`).
* **Where Rent Manager falls short for PropertyOS's target user:** Quote-only enterprise sales motion, heavy double-entry/configuration learning curve, and Basic caps at 100 units while gating mobile field app (`rmAppSuite Pro`) and AI AR/AP to Plus.

### 6.6 TenantCloud & TurboTenant Ecosystem (Post-August 2026 Consolidation)
* **Sources:** REA `ev_c99c5b7b...` ([turbotenant.com/pricing/](https://www.turbotenant.com/pricing/), [tenantcloud.com/pricing](https://www.tenantcloud.com/pricing), [support.turbotenant.com](https://support.turbotenant.com/en/)); Tier 2 HTTP ([collect-rent-payments-online](https://www.turbotenant.com/collect-rent-payments-online/), [rental-property-maintenance](https://www.turbotenant.com/rental-property-maintenance/), [tenantcloud.com/rent-collection](https://www.tenantcloud.com/rent-collection), [tenantcloud.com/maintenance](https://www.tenantcloud.com/maintenance)).
* **Structural Market Finding (Verified Live):** Following TurboTenant's August 18, 2026 acquisition of TenantCloud, the combined company split its customer base into two lanes — verified directly via live URLs and Help Center collections in `ev_c99c5b7b...`:
  * **Self-managing landlords (1–50 units):** Redirected to **TurboTenant** (`rental.turbotenant.com`, Free $0 / Essentials $12.42 / Pro $16.58 per month billed annually). Legacy TenantCloud accounts remain read-only for old history *(secondary transition reports)*.
  * **Property managers (20+ units / multi-owner):** Routed to **TurboTenant Business** (`business.turbotenant.com`, custom pricing starting at $100/month on `tenantcloud.com/pricing`), retaining team roles, task management, and portfolio onboarding (`support.business.turbotenant.com/en/`).
  * TurboTenant also offers **Autopilot** ("Do it for me" full-service management and $1,500 flat-fee Tenant Placement) alongside DIY software (`ev_c99c5b7b...`).
* **Rent Billing & Collection Workflow:**
  1. Powered by **Stripe and Plaid**, landlords set up recurring rent charges, automated reminders, late fees, and autopay (`collect-rent-payments-online`).
  2. Tenants pay via ACH (**$2 fee on Free**, **$0 on Pro/paid**) or credit/debit (**3.49%**) and can opt into **Rent Reporting** ($4.99/mo) (`ev_c99c5b7b...`, `collect-rent-payments-online`).
  3. **Partial & Offline Payments:** Landlords can toggle partial payments per lease (for roommate splits or payment plans) (`collect-rent-payments-online`) and manually record offline payments (`Record Payment` for cash, check, Zelle, Venmo, Section 8) *(secondary; direct Help Center article `8627445` returned 404 after Help Center reorganization)*.
  4. Accounting tools scale sharply by tier: Free allows **1 connected bank account** and manual transaction import; Pro ($16.58/mo) unlocks unlimited bank accounts, automatic import, Schedule E & Form 8825, and automatic loan tracking (`ev_c99c5b7b...`).
* **Maintenance Workflow:**
  1. Tenants submit repair requests in the portal; **Maintenance AI** immediately chats with the renter to collect photos, location, and description, then walks them through basic DIY troubleshooting (e.g., resetting a breaker) before sending a structured ticket to the landlord (`rental-property-maintenance`).
  2. Landlords update statuses, dispatch work orders to their own vendors, or hire directly from **Thumbtack Pros** (300,000+ local pros integrated on both TurboTenant and TenantCloud) and link repair invoices/expenses (`rental-property-maintenance`, `tenantcloud.com/maintenance`).
* **Where TurboTenant / TenantCloud falls short:** Active post-acquisition migration friction (split between `rental.turbotenant.com`, `business.turbotenant.com`, and read-only legacy TenantCloud data), $2 ACH fee on the Free tier, and 1-bank-account / manual-import limits pushing landlords to Pro or Business.

### 6.7 Avail (Realtor.com — `avail.com`)
* **Sources:** REA `ev_48d5f754...` ([avail.com/pricing](https://www.avail.com/pricing), [avail.com](https://www.avail.com/)); secondary support references for offline/partial nuances.
* **Rent Billing & Collection Workflow:**
  1. Built explicitly for **DIY self-managing landlords**; offers unlimited units on **Unlimited ($0/unit)** and **Unlimited Plus ($9/unit/month)** (`ev_48d5f754...`).
  2. Leases drive automated rent schedules, deposit/fee collection, auto-generated receipts, reminders, autopay, one-time or recurring auto-assessed late fees, property-specific bank accounts, and **CreditBoost** rent reporting (`ev_48d5f754...`).
  3. On Unlimited ($0), tenants pay **$2.50 per ACH** and **3.5% for credit/debit**; upgrading to Unlimited Plus ($9/unit/mo) waives ACH fees and adds **FastPay** next-day deposits (`ev_48d5f754...`).
  4. Offline payments can be logged manually to keep the income/expense dashboard accurate *(secondary; exact reversal/edit constraints behind `support.avail.com` were not REA-captured)*.
* **Maintenance Workflow:**
  1. Both tenants and landlords can create maintenance tickets with photo uploads (`ev_48d5f754...`).
  2. Tickets support **auto-forwarding to maintenance professionals**, and logged repair costs automatically sync to Avail's Accounting dashboard alongside rent payments (`ev_48d5f754...`).
* **Where Avail falls short:** Strictly per-unit pricing on Unlimited Plus (**$9/unit/mo = $135/mo at 15 units, $270/mo at 30 units** — steeper than flat-rate competitors!), no multi-user team RBAC or owner portals, and lightweight cash income/expense tracking rather than true general-ledger accounting.

---

## 7. Broader Market & Adjacent Segments

To avoid double-counting vendors, this section synthesizes smaller-owner, mid-market, and specialist alternatives directly verified in this run and cross-references the institutional, international, short-stay, commercial, and HOA boundary analysis already documented in [market-boundaries.md](./market-boundaries.md).

### 7.1 DIY, Banking-First & Accounting-First Small-Landlord Alternatives
* **Flat-rate / Free DIY Suites:** [RentRedi](https://rentredi.com/pricing) ($16.58/mo annual / $49.58 monthly, unlimited units/teammates, Spanish tenant app, Lessen maintenance coordination) and [Innago](https://innago.com/pricing/) ($0/mo landlord fee, tenant-paid processing) compete aggressively on zero per-unit scaling. [RentRedi's help docs](./market-boundaries.md) protect paid charges from deletion, forcing operators to locate and delete the payment first.
* **Banking- & Tax-First Investor Tools:** [Stessa](https://www.stessa.com/pricing/) ($0 / $12 / $28 annual; now includes maintenance requests on Essentials) and [Baselane](https://www.baselane.com/pricing) ($0 Core / $20 Smart annual; Thread Bank FDIC accounts + AI transaction tagging) win investors prioritizing bank feeds and Schedule E taxes. However, Stessa's documented rent-edit behavior retroactively alters prior rent charges, and [Baselane's documented invoice edits](./market-boundaries.md) disable enrolled tenants' Auto Pay.
* **Mobile-First & Hybrid Ops:** [Landlord Studio](https://www.landlordstudio.com/pricing) ($0 up to 3 units; $12/mo Pro + $1/extra unit; $2.50 ACH) excels at receipt scanning and Xero sync, but [its arrears flow](./market-boundaries.md) requires manually flagging a short payment incomplete to carry forward remaining arrears. [Hemlane](https://www.hemlane.com/pricing/) ($34/mo + $2.50–$65/unit; $0 ACH; AI & MCP) bridges software-only and 24/7 human repair coordination, while [restricting edits on in-transit payment requests](./market-boundaries.md).
* **Listing-Led Free Tools & Offline Alternatives:** Apartments.com Rental Manager and Zillow Rental Manager offer $0 ACH rent collection to capture listing supply (though Zillow's maintenance workflow is thin compared to dedicated PMS suites). **Landlordy** (mobile, device-local storage, one-time edition upgrades) and **spreadsheets (Excel/Google Sheets) + Zelle/Venmo/QuickBooks** remain the default fallback for landlords who distrust SaaS lock-in or switch payment processors (corroborated by operator threads cited in [market-boundaries.md](./market-boundaries.md)).

### 7.2 Mid-Market Third-Party PM & Dedicated Maintenance Specialists
* **Mid-Market PM Competitors:** [Rentec Direct](https://www.rentecdirect.com/pricing) bridges small and mid-market cleanly (**$25/mo Starter** for <=10 units; **$50/mo Pro/PM** with 1 free incoming ACH/property/month, trust accounting, owner portal, and QuickBooks sync — though Starter cannot be re-entered after upgrading). [Rentvine](https://www.rentvine.com/pricing) ("as low as $1.50/unit", all-inclusive trust accounting, Open API, `Rentvine MCP`, 45-day assisted migration) and [Propertyware](https://www.propertyware.com/pricing/) ($250–$450/mo minimums + 2x implementation fee, 50-unit billing increments) serve larger single-family PM companies.
* **Dedicated Maintenance Orchestration:** [Property Meld](https://propertymeld.com/) (`MAX™ Intelligence`, `TrueCost`, threshold-based owner approvals, bi-directional sync with AppFolio/Buildium/Rent Manager/Rentvine/Propertyware) and [Latchel](https://latchel.com/) (`Frontline 24/7` + `Autopilot AI`, claiming 23% intake resolution and 48% emergency de-escalation across 112,000+ doors) exist *specifically* because built-in PMS maintenance modules struggle at 100–5,000-door coordination scale.

### 7.3 Adjacent Segments (Cross-Referenced with `market-boundaries.md`)
As detailed in [market-boundaries.md](./market-boundaries.md) (counted once per vendor across both reports), nearby categories carry useful patterns but distinct billing/data models that PropertyOS should **not** chase prematurely:
* **Institutional & Enterprise Multifamily** (`Yardi Voyager`, `MRI`, `Entrata`, `RealPage LOFT`, `EliseAI`): Proof that financial drill-down from summary numbers to source rows matters, and that unified AI delinquency inboxes already exist at scale.
* **Community Associations / HOAs** ([PayHOA](https://www.payhoa.com/pricing/) from $49/mo + `Gable AI`, `TownSq`, `Condo Control`): Governance-driven member/violation/voting/architectural-approval models — different buyer and schema from landlord-tenant leases.
* **Short-Term Rentals** (`Guesty`, `Hostaway`), **Commercial** (`Re-Leased`, Yardi Voyager Commercial), and **Non-US Regional Platforms** (`OpenRent`, `Goodlord`, `PayProp`, `PropertyMe`, `HappyTenant`, `Mygate`, `Rentila`): Nightly channel calendars, commercial CAM/indexation recoveries, and jurisdiction-specific rent-guarantee/society rules are separate product lines.

---

## 8. Disconfirming Apparent Gaps

Before claiming whitespace for PropertyOS, five common assumptions were tested against December 2026 primary evidence and **explicitly disconfirmed**:

| Apparent Gap Hypothesis | Verdict | Disconfirming Evidence | Implication for PropertyOS |
| --- | --- | --- | --- |
| 1. *"Existing PMS tools don't let landlords log offline/external payments (check, cash, Zelle, Venmo)."* | **Disconfirmed** | DoorLoop (`ev_3a95a6b7...`), Rent Manager (`ev_afe2d91e...`), TurboTenant, Avail, Innago, RentRedi, Baselane, Hemlane, Apartments.com, and Landlordy all document manual/offline payment entry. | Manual recording alone is table stakes, not a differentiator. Differentiate on **zero-friction manual ledger accuracy and exception recovery**, not mere existence of a "Record payment" form. |
| 2. *"Competitors lack audit logs for who edited or deleted rent records."* | **Disconfirmed** | DoorLoop's Oct 2026 Audit Log (`ev_3a95a6b7...`) records field-level before/after diffs, IP, access indicators, and lifetime retention; AppFolio's Auditing Center (`ev_eee30648...`) tracks itemized staff edits across entities. | An audit log hidden in a separate compliance report is parity. The testable advantage is **inline row-level explainability** (seeing *why* a balance changed directly on the charge/lease without hunting a separate report). |
| 3. *"Small landlords lack free or sub-$20/month software options."* | **Disconfirmed** | Avail Unlimited ($0), TurboTenant Free ($0) / Pro ($16.58), Innago ($0), Stessa Essentials ($0), Baselane Core ($0), Landlord Studio Go ($0 <=3 units) / Pro ($12), RentRedi ($16.58 annual), and Rentec Starter ($25 flat) crowd the bottom of the market. | PropertyOS cannot win on price alone against $0 rail-subsidized apps; it must win on **clarity, reliability, portability, and zero rail/banking coercion**. |
| 4. *"Competitors fail to separate rent-obligation month from cash-received date."* | **Disconfirmed (for PM suites)** | AppFolio, Buildium, Yardi Breeze, DoorLoop, Rent Manager, and Rentec Direct all maintain double-entry ledgers separating charge posting dates, open aging, and bank deposit dates with Cash/Accrual toggles. | PropertyOS is currently *behind* the market here (`app/workspace.jsx` conflates `payment.month` with cash received). Fixing this is **required parity**, not novel whitespace. |
| 5. *"AI maintenance triage or MCP integration is uncontested whitespace."* | **Disconfirmed** | AppFolio (`Realm-X Maintenance Performer`), DoorLoop (`Maintenance Ops Agent` + `MCP Connector`), Rent Manager (`MCP Connector`), Rentvine (`Rentvine MCP`), Hemlane (`AI & MCP`), TurboTenant (`Maintenance AI`), and Latchel (`Autopilot AI`) all shipped by late 2026. | Do not build generic AI chatbots or MCP wrappers before fixing core ledger correctness, portability, and daily operational workflows. |

---

## 9. Where Offerings Fall Short & Ranked Actionable Whitespace

Synthesizing verified product limits, pricing cliffs, and operator friction reveals **four genuine, bounded shortcomings** in the 2026 market — ranked below into a disciplined roadmap for PropertyOS:

### Rank 1 (P0 — Immediate Foundation): Reversible, Explainable Exception Handling & Dual-Basis Rent Reporting
* **Market shortcoming:** Mid-market suites force multi-step accounting ceremonies for simple offline mistakes (e.g., DoorLoop's 2-step manual reversal + Undeposited Funds Bank Deposit + delete-deposit-to-undo, `ev_0117a9bd...`; Rent Manager's Deposit-First unlinking). Meanwhile, DIY tools break history or surprise operators (Stessa's retroactive rent edits; Baselane disabling Auto Pay; Landlord Studio's manual arrears flag; RentRedi hiding blocking payments).
* **PropertyOS position:** PropertyOS is *closest* to winning here (immutable charge snapshots + inline void reasons already exist), **but is currently sabotaged by its own `(owner_id, leaseId, month)` primary-key bug** (making charge voids permanent) and its rent-month-only dashboard.
* **Actionable wedge:**
  1. Fix the voided-charge trap (surrogate `charge.id` UUID + partial unique index `WHERE "voidedAt" IS NULL`, allowing safe charge reinstatement or replacement while keeping voided charges in the audit trail).
  2. Separate **Rent Obligation Month (`payment.month`)** from **Cash Received Period (`payment.date`)** in Overview and Rent views (toggle or side-by-side: *Collected for May rent* vs. *Cash received in June*).
  3. Replace `window.prompt()` with guided correction drawers showing **consequence previews** and **blocking-payment deep links** (e.g., "Voiding this charge requires voiding $500 payment on 2026-06-02 first — [Review & void payment]").
  4. Add a **Lease Ledger** view showing all charges, payments, void events, and running balance across months for one lease in a single timeline.

### Rank 2 (P1 — High-Value Wedge): Processor-Agnostic Ledger Portability & CPA-Ready Exports
* **Market shortcoming:** Free DIY platforms monetize by locking operators into their payment rails ($2–$2.50 ACH, banking accounts) or undergo M&A migrations that strand historical data in read-only legacy accounts (as seen in the Aug 2026 TenantCloud -> TurboTenant transition). Operators who collect rent via Zelle, bank transfer, check, or mixed processors want durable records they own.
* **Actionable wedge:** One-click, clean **CSV and print/PDF exports** for (a) Monthly Rent Roll (obligation basis), (b) Cash Receipts Register (receipt-date basis, matching bank statements & Schedule E), (c) Per-Lease Tenant Statement (dispute/court-ready, optionally including voided-correction footnotes), and (d) Full Portfolio JSON/CSV backup. Zero payment-processor dependency.

### Rank 3 (P1 — Daily Operations Parity): Practical Lightweight Maintenance Log + Single "Needs Attention" Queue
* **Market shortcoming:** Enterprise/specialist maintenance tools (AppFolio Performer, Property Meld, Latchel, Hemlane Essential at $24/unit/mo) are built for multi-staff dispatch teams; meanwhile, small operators on 5–50 units report splitting overdue rent, lease renewals, and repairs across texts, memory, and spreadsheets ([market-boundaries.md](./market-boundaries.md)). PropertyOS's current 6-field work-order table lacks even descriptions, costs, or resolution dates.
* **Actionable wedge:**
  1. Expand work orders cleanly with `description`, `category`, `cost` (integer cents, optional), `vendorContact`, `reportedBy` / `leaseId`, `resolvedAt`, and `resolutionNotes`, plus status/priority/property filtering.
  2. Add a unified **Overview "Needs Attention" queue** surfacing: (a) overdue rent charges with age in days, (b) ungenerated charges for the current month, (c) leases expiring within 60 days, and (d) open/high-priority work orders with days open — zero workflow configuration required.

### Rank 4 (P2 — Expanding Ledger Completeness): Multi-Line Lease Charges (Fees, Deposits, Proration, Credits)
* **Market shortcoming:** Real residential leases rarely have *only* one flat monthly base rent line. Small landlords routinely track prorated move-in/move-out months, late fees, pet/parking fees, security deposits, and repair chargebacks or rent credits — and moving to a surrogate `charge.id` in P0 unlocks this cleanly.
* **Actionable wedge:** Support typed ledger charges (`Rent`, `Prorated rent`, `Late fee`, `Utility`, `Security deposit`, `Credit / adjustment`, `Other`) tied to a lease and due date, plus explicit overpayment/credit allocation rather than rejecting payments above a single rent row's balance.

### Rank 5 (P3 — Deferred / Conditional Expansion): Team Access, Receipts/Reminders & Optional Payment Rails
* **Why deferred:** Multi-user organizations (`propertyos_organizations` currently 1:1 with `owner_id`), automated email/SMS reminders, tenant receipts, document storage, and online ACH/card processing are high-effort, compliance-heavy, and fiercely contested by $0 incumbents (TurboTenant, Avail, Innago, Baselane, Stessa). Only invest *after* P0–P2 prove retention and operator preference in benchmark tests.

---

## 10. Testable Acceptance Criteria

Every prioritized recommendation maps to concrete, falsifiable engineering and user-validation pass/fail gates:

### AC-1: Recoverable Charge Void & Inline Correction Trail (P0)
* **Data invariant:** Schema supports multiple historical charges for the same `(owner_id, leaseId, month)` while enforcing at most **one active (non-voided) base rent charge** per `(owner_id, leaseId, month)` via a partial unique index (`WHERE "voidedAt" IS NULL AND kind = 'rent'`).
* **Pass criteria (automated tests):**
  1. Generate May charge ($1,200) -> void with reason `"Entered wrong amount"` -> `missingRentCharges(state, '2026-05')` returns that lease again -> regenerating or recreating May charge succeeds and produces a new active $1,200 charge while retaining the voided charge and reason in the audit trail.
  2. End a lease early (voiding June/July charges) -> extend `lease.end` back to cover June/July -> generating June/July recreates active charges without database constraint errors.
  3. Attempting to void a charge with an active $500 payment displays the exact blocking payment (date, amount, method) and provides a direct action to void it first — never a bare error dead-end or `window.prompt()`.
  4. Zero regressions across `npm test` and `npm run test:postgres`.

### AC-2: Dual-Basis Reporting (Rent Obligation Month vs. Cash Received Date) (P0)
* **Scenario fixture:** May rent charge = $1,200 (due `2026-05-01`); payment = $500 recorded with `month = '2026-05'` and `date = '2026-06-02'`.
* **Pass criteria (automated tests + UI check):**
  1. **Obligation / Rent Roll view for May 2026:** Charged = `$1,200`, Collected for May = `$500`, Balance = `$700` (`Overdue` after May 1).
  2. **Cash Received view for May 2026:** Cash received = `$0`.
  3. **Cash Received view for June 2026:** Cash received = `$500`, explicitly labeled `Applied to May 2026 rent`.
  4. Voiding the June 2 payment restores May balance to `$1,200` and June cash received to `$0`, while keeping the voided row + reason visible in both the lease timeline and June payment history.

### AC-3: Processor-Agnostic Export Portability (P1)
* **Pass criteria:**
  1. Exporting **Rent Roll (CSV)** and **Cash Receipts (CSV)** for a date range produces RFC 4180-valid CSV where integer cents format cleanly to 2-decimal USD strings, formula-injection prefixes (`=`, `+`, `-`, `@`) are neutralized on text fields, and totals reconcile to the exact cent against the on-screen summary.
  2. Exporting a **Tenant Lease Statement (CSV or print-friendly view)** includes every active charge, active payment, running balance, and an optional toggle to include voided entries with timestamps and reasons.
  3. Round-trip verification: an independent reviewer given *only* the exported CSVs can answer May obligation, June cash received, and why the $500 entry was reversed with 100% accuracy.

### AC-4: Maintenance Lifecycle Depth & Unified Attention Queue (P1)
* **Pass criteria:**
  1. Work orders persist `description`, `category`, `cost` (cents, nullable), `vendorContact`, `resolvedAt` (auto-set or editable on `Resolved`), and `resolutionNotes`, with property/status/priority filters on `#maintenance`.
  2. Overview **Needs Attention** queue deterministically surfaces (a) overdue charges with days past due, (b) missing charges for current month, (c) leases ending in <=60 days, and (d) open/in-progress work orders sorted by priority and age — with 1-click drill-through to the exact filtered record.

### AC-5: Operator Benchmark Validation (Extending `market-boundaries.md`)
* **Protocol:** Run the 5-operator alternating-order benchmark defined in [market-boundaries.md](./market-boundaries.md) using the fixed May/June test case ($1,200 May charge, $500 June 2 misapplied payment, mistaken charge void, early lease termination, unresolved repair).
* **Pass threshold before investing in P3 (online rails/portals):**
  * `>= 4 / 5` operators complete all tasks unassisted;
  * `0` incorrect financial balances against the fixed answer key ($700 -> void -> $1,200 -> re-apply to correct lease leaving first lease at $1,200);
  * `>= 25%` faster median handling time vs. participants' baseline tool/spreadsheet;
  * Independent second reader reconstructs the correction from the UI or exported statement in `< 60 seconds`.

---

## 11. Explicit Limitations & Open Unknowns Registry

In accordance with REA evidence standards, the following boundaries remain **unknown / unverified** from public materials and must not be treated as confirmed absences:

| ID | Unknown / Limitation | Observed Blocker / Boundary | Authority Required to Resolve |
| --- | --- | --- | --- |
| `UNK-01` | **Buildium exact step-by-step UI flows** for reversing payments, voiding pending ePayments, and converting work orders to bills | `help.buildium.com/hc/en-us/articles/*` redirects `302` to Salesforce Experience Cloud login (`ev_c19561a4...`). | Authenticated Buildium customer/trial session. |
| `UNK-02` | **Exact minimum monthly spend & transaction fee schedules** for AppFolio, Rent Manager, Rentvine, Property Meld, and Latchel | Quote-only sales pages (`ev_eee30648...`, `ev_eb8b63cf...`, `rentvine.com/pricing`); not publicly printed. | Direct vendor sales quote / order form. |
| `UNK-03` | **Exact interactive calculator/accordion pricing tiers** on DoorLoop (`50–500+ units`, tenant ACH/card fee FAQ) and Buildium (`More info` ePay fee tooltips) | Dynamic client interactions beyond initial default render in `ev_3a95a6b7...` and `ev_cc5ef0e5...`. | Follow-up interactive REA click scenario on public pricing widgets. |
| `UNK-04` | **Zillow Rental Manager, Apartments.com Rental Manager, and Landlordy direct public HTML verification** | Zillow returned HTTP `403`; Apartments.com and Landlordy timed out on direct HTTP fetch; no bypass attempted. | Direct manual browser inspection or vendor documentation. |
| `UNK-05` | **TurboTenant / TenantCloud post-migration Help Center article mechanics** (partial-payment, offline-payment, and refund edge cases) | `help.turbotenant.com` timed out and legacy slug `8627445` returned `404` on `support.turbotenant.com` (`ev_c99c5b7b...`). | Inspect current articles inside `support.turbotenant.com/en/collections/14935339-turbotenant` and `support.business.turbotenant.com/en/`. |
| `UNK-06` | **Avail browser cleanup confirmation** (`avail_clean`) | REA capture `ev_48d5f754...` captured both pages completely (`completeness: complete`), but reported `browser.cleanup: incomplete`. | Re-run isolated REA capture if fresh cleanup confirmation is needed. |
| `UNK-07` | **Buyer willingness to pay & switching friction** for a manual-first USD ledger without built-in ACH rails | Desk and public workflow research cannot measure conversion or retention against $0 rail-subsidized tools. | Live operator benchmark (AC-5) and willingness-to-pay interviews with 1–50 unit landlords. |
| `UNK-08` | **Authenticated runtime UI behavior** of all competitor products | All REA scenarios inspected public marketing, pricing, and help pages only — no competitor accounts were created or instrumented. | Authorized sandbox/trial accounts (explicitly out of scope for this public-only review). |
