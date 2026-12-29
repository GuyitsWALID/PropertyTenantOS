# PropertyOS In-House Review (`8e1fe99`)

Date: 2026-12-29
Target commit: `8e1fe99` (codebase verified identical at `cc68608`; commits `4244097` and `cc68608` added only `docs/review/market-boundaries.md`)
Scope: Full design/UI/UX, system requirements, functionality, data model, correctness, security/authorization, performance, reliability, testing, and release readiness review.
Execution environment: Disposable local snapshot in OS temp storage with isolated PostgreSQL 18.0 (`127.0.0.1:49991`), production `next build` + `next start` (`127.0.0.1:49992`), headless browser checks at `1440x900`, `768x1024`, and `375x812`. Zero live data changes, zero production connections, zero app edits.

---

## 1. Executive Verdict & Skill Synthesis

PropertyOS at `8e1fe99` has a clean visual foundation, strict multi-tenant `owner_id` isolation, a tiny zero-install-script dependency tree (95 packages), and passing domain and PostgreSQL tests (`6/6` unit, `1/1` Postgres integration). It is **not ready for general release** because of two P0 blockers: a browser navigation bug that silently posts a rent payment to the wrong month in PostgreSQL, and a build/migration crash that breaks deployments under `PROPERTYOS_AUTH_PROVIDER=neon`.

### How `gstack` and `ponytail` Were Applied

| Skill | How Applied Pragmatically in This Review |
| --- | --- |
| **gstack `/review`** | Two-pass code review (Pass 1 Critical: SQL/data safety, concurrency, enum completeness; Pass 2 Informational: time windows, type coercion, frontend O(N*M), CI/CD). Every finding passed the pre-emit verification gate (exact `file:line` + quoted code) and carries a `1-10` confidence score. |
| **gstack `/design-review`** | Live visual audit at `1440x900`, `768x1024`, and `375x812` across Overview, Rent, Leases, Record Payment dialog, and Sign In. Included First Impression, Design System Extraction, Trunk Test, 10-category Design Checklist, AI Slop check, Goodwill Reservoir, and dual headline scores. |
| **gstack `/qa-only`** | Report-only live browser and disposable-DB exploration with reproducible steps, DOM/accessibility tree inspection, WCAG contrast math, and weighted QA Health Score (zero code edits). |
| **gstack `/cso`** | Attack-surface census, auth/session cookie flags, HTTP response header probe, DAL authorization boundary checks, supply-chain scan (`package-lock.json`), and git secrets archaeology. |
| **ponytail** | Applied to every remediation so each fix is the **smallest complete change** at the shared root cause, reusing existing helpers, CSS tokens, and platform primitives (no new libraries, no speculative abstractions). Also explicitly lists out-of-scope work to skip now (Section 8). |

### Headline Scores

| Metric | Score | Summary |
| --- | --- | --- |
| **Release Readiness** | **NO-GO** | 2 P0 blockers (wrong-month payment mutation, Neon Auth deploy migration crash) + 11 P1 defects. |
| **gstack Design Score** | **C+ (74/100)** | Strong palette, typography contrast, and clean App UI restraint; penalized by `$850.5` formatting, KPI contradiction, 375px table clipping, mobile header overlap, and `<24px` touch targets. |
| **gstack AI Slop Score** | **A-** | No purple gradients, no 3-column icon-circle grids, no decorative blobs, no happy-talk hero fluff. Minor deductions: raw Unicode nav symbols (`♙`, `◇`), Windows-only `Aptos` font fallback to `system-ui`, and accent top/left card borders. |
| **gstack QA Health Score** | **64/100** | Console `100` (0 errors), Links `100` (0 broken), Performance `82`, Content `72`, Visual `66`, UX `52`, Accessibility `48`, Functional `42`. |
| **Goodwill Reservoir (Core Rent Flow)** | **45/100 (Needs work)** | Starts `70` -> Sign-in `+5` -> Org setup `+5` -> Cold-start empty Lease dropdown `-10` -> Overview KPI mismatch & `$850.5` `-10` -> Browser Back wrong-month payment `-25` -> `window.prompt` voiding `+0` -> Mobile clipped table `-10` + clean error alert on org setup `+20` = `45/100`. |

### Findings Count by Severity

| Severity | Count | Summary |
| --- | --- | --- |
| **P0 (Blocker)** | 2 | Wrong-month payment on Browser Back; `scripts/migrate.mjs` crash under Neon Managed Auth. |
| **P1 (High)** | 11 | Irreversible charge void; Overview Outstanding vs Overdue contradiction; `$850.5` currency truncation; server-timezone `localDate()` drift; future-dated payment marking past rent Paid; mutable void audit trail on lease edit; lost updates (no optimistic locking); `<button>` inside `<label>` (`"Password Show password"`); `window.prompt()` destructive/date flows without pending guards; mobile table clipping + header overlap; build-time migrations in `vercel.json` + missing Next.js error boundaries. |
| **P2 (Medium)** | 13 | Mid-month `endLease` dueDate/proration gap; full-portfolio JSONB read/write scaling (`4.49 MB` / `1.1-1.35s` at 500 units) + missing DB indexes; `O(N*M)` client lookups; cold-start dead-end forms & empty states; opaque `'Check the record fields and try again.'`; Safari/Firefox `<input type="month">` degradation; disabled `Generate charges` outranking `+ Record payment`; error toasts styled as permanent dark-blue success pills; `userName` blank/null crash risk; missing HTTP security headers; DAL org-gate / `server-only` / `@neon/auth` HTTP verb gaps; no password reset / email verification / `trustedOrigins`; single-owner schema vs "organization" framing & zero delete/archive/export. |
| **P3 (Polish)** | 5 | Touch targets `<24px` (`Sign out` 16px, table links 21px) and `<44px` mobile controls; non-text UI contrast `<3:1` (borders `1.32:1` / `2.16:1`, chart bars `1.74:1`); `<dialog>` stray `banner`/`contentinfo` landmarks & initial focus on `×`; `.property-grid` 4th-card left border bug & inconsistent `MM/DD/YYYY` vs `YYYY-MM-DD` dates; `monthOffset` 2-digit year bug & missing CI workflow. |

---

## 2. Design / UI / UX Audit (gstack `/design-review`)

### First Impression (`1440x900` Overview & Rent)
- **Communicates:** Calm, utilitarian property operations software built for speed, not marketing polish.
- **Notice immediately:** On `Portfolio overview`, the second KPI card reads **`Outstanding rent: $850.5`** directly above **`$2,101.25 overdue across all months`**. The truncated `.5` dime and the mathematical contradiction break financial trust in two seconds.
- **First 3 eye targets:** (1) Bold `Portfolio overview` heading + `Open rent ledger` blue button, (2) the 4-column KPI bar (`$400.25`, `$850.5`, `100%`, `0`), (3) the dark `#215e80` December bar in `Rent collections`. Hierarchy matches operator priorities, except the numbers contradict each other.
- **One word:** **Disciplined** (visual shell) / **Brittle** (financial detail).

### Inferred Design System (Extracted Live from Computed Styles)
- **Typography:** Single stack `Aptos, "Segoe UI", system-ui, sans-serif` (`app/styles.css:11`). Body `16px`, H1 `49px` (`weight 740`, `line-height 1.05`, `letter-spacing -0.055em`), H2 `19px` (`700`), H3 `15px` (`700`). No `next/font` webfont; macOS/Linux/iOS/Android fall back directly to `system-ui`. Headings have `text-wrap: wrap` (no `balance`).
- **Color Palette & Measured WCAG 2.1 Contrast:**
  - **Text contrast (PASSES AA/AAA):** `#172d3c` on `#fff` (`14.22:1`), `#172d3c` on `#f0f4f6` (`12.85:1`), `#4b6270` on `#fff` (`6.40:1`), `#4b6270` on `#f0f4f6` (`5.79:1`), `#215e80` on `#fff` (`7.05:1`), `#d6e4ed` on `#142e40` (`10.83:1`), `#843724` error on `#fff` (`8.23:1`), all 5 status pill pairs (`6.85:1` to `7.41:1`).
  - **Non-text UI component contrast (FAILS WCAG 2.1 SC 1.4.11 >= 3:1):** Secondary button border `#d7e2e8` on `#fff` (`1.32:1`), input/select border `#a6b4a7` on `#fff` (`2.16:1`), non-current chart bars `#a9c9db` on `#fff` (`1.74:1`), sidebar org border `#456071` on `#142e40` (`2.12:1`).
- **Trunk Test (All 6 Sections): PARTIAL (5/6).** Site ID, page heading, primary nav, local actions, and active section (`aria-current="page"`) are clear. **Fails item 6 (Search):** there is zero search or filtering on Properties, Units, Tenants, Leases, Payment History, or Maintenance, and URL hash routing (`#rent`) drops selected `month` and `rentFilter` on page refresh.

### Category Grades

| Category | Weight | Grade | Key Evidence |
| --- | --- | --- | --- |
| Visual Hierarchy | 15% | B- | Clear single-accent layout, but disabled `Generate charges` holds `.primary` while active `+ Record payment` is `.secondary` (`app/workspace.jsx:351-352`); KPI cards are `<a>` links with zero non-hover affordance. |
| Typography | 15% | C+ | Good `16px` body and `tabular-nums` on `.metric strong`, but `$850.5` drops trailing zero (`app/workspace.jsx:16`), currency table cells lack right-alignment and `tabular-nums`, and dates wrap mid-token (`2026-` / `12-15`) at `375px`. |
| Spacing & Layout | 15% | C+ | Clean desktop grid, but `.property-grid article + article` adds a stray left border on the 4th card (`app/styles.css:95`), and `Rent` mobile header chrome consumes `339px` above the first ledger row. |
| Color & Contrast | 10% | B | Strong text contrast (`5.79-14.22:1`), but 3 non-text UI boundaries fail `3:1`, `Void` actions use neutral link blue instead of destructive `#843724`, and error toasts reuse dark-blue `--rail`. |
| Interaction States | 10% | D | `voidPayment`, `voidCharge`, and `endLease` use blocking `window.prompt()` with zero pending/disabled state (`app/workspace.jsx:233-267`); empty states lack primary CTAs; toast never auto-dismisses. |
| Responsive | 10% | D+ | At `375x812`: `.sidebar-footer` (`x:260..344, y:16..51`) overlaps full-width `.brand` (`x:16..344, y:14..47`); Rent ledger (`591px`), Payment history (`521px`), and Leases (`554px`) clip hard inside `318-333px` containers with off-screen `Actions` and no scroll affordance. |
| Content & Microcopy | 10% | B- | Crisp zero-fluff copy (`0%` happy talk), but `Payment history` shows `—` for valid receipts, hides `Void` on paid charges without explaining why, mixes `MM/DD/YYYY` (date inputs) with `YYYY-MM-DD` (tables), and returns generic `'Check the record fields and try again.'`. |
| AI Slop | 5% | A- | Genuine App UI restraint; replace raw Unicode nav glyphs (`♙`, `◇`) with crisp consistent inline SVGs. |
| Motion | 5% | C | Zero motion or feedback transitions; acceptable for utility UI, but toast dismissal and dialog transitions are abrupt. |
| Performance Feel | 5% | B- | Fast for 1-10 units (`~30ms`), degrades sharply at 100-500 units (`270-1355ms`, `0.9-4.5 MB` full-state roundtrips on every click). |

---

## 3. Prioritized Findings Register (Verified Evidence)

All findings below were verified against source lines and, where noted, reproduced in the disposable PostgreSQL 18 + Next.js 16.4.6 fixture.

### P0: Release Blockers

#### F-01 [P0] (Confidence: 10/10) Browser Back While Payment Dialog Is Open Silently Posts Payment to Wrong Rent Month
- **Domain:** Correctness / User Journeys / Frontend State
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:415`: `{editor && <RecordEditor {...{ editor, state, today, unitName, tenantName }} month={section === 'overview' ? today.slice(0, 7) : month} onSave={save} onClose={() => setEditor(null)} />}`
  - `app/workspace.jsx:144`: `if (collection === 'payments') values.month = month;`
  - `app/workspace.jsx:187-194`: `hashchange` updates `section` without closing `editor`.
- **Live Reproduction (Verified in Browser + PostgreSQL):** Opened `November 2026` charge on `#rent`, clicked `Record payment`, entered `$150` with reference `QA November`, pressed Browser Back (changing hash to `#overview`), then clicked `Save`. The dialog remained open, silently flipped `month` from `2026-11` to `2026-12` (`today.slice(0, 7)`), and persisted `$150` (`QA November`) to `2026-12` in `propertyos_payments` (`2026-11` received `0`, `2026-12` received `40025`).
- **Smallest Complete Fix (Ponytail):** Capture `month` inside the `editor` payload when opened (`edit('payments', { leaseId, amount, month })`), read `record?.month ?? month` inside `RecordEditor` (never live-derived from `section`), and close `editor` inside `syncSection()` on `hashchange` when not saving.

#### F-02 [P0] (Confidence: 10/10) `scripts/migrate.mjs` Crashes Under `PROPERTYOS_AUTH_PROVIDER=neon`, Breaking Vercel Builds
- **Domain:** Reliability / Release / Auth Configuration
- **Owner:** Backend / Infra
- **Evidence:**
  - `scripts/migrate.mjs:12-13`: `const { runMigrations } = await getMigrations(authOptions()); await runMigrations();`
  - `lib/auth.mjs:18-20`: `if (!baseURL || !secret || secret.length < 32) { throw new Error('Set BETTER_AUTH_URL and a BETTER_AUTH_SECRET of at least 32 characters.'); }`
  - `vercel.json:3`: `"buildCommand": "npm run db:migrate && npm run build"`
- **Live Reproduction:** Ran `node scripts/migrate.mjs` with `DATABASE_URL`, `PROPERTYOS_AUTH_PROVIDER=neon`, `NEON_AUTH_BASE_URL`, and `NEON_AUTH_COOKIE_SECRET` (per `.env.example`). Exited with code `1`: `Error: Set BETTER_AUTH_URL and a BETTER_AUTH_SECRET of at least 32 characters.`
- **Secondary Defect in Same File (`scripts/migrate.mjs:10-13`):** `getMigrations(authOptions())` uses the `pool` directly instead of the transaction `connection`, so Better Auth DDL runs **outside** the `BEGIN ... ROLLBACK` block and is not rolled back if a `.sql` migration fails.
- **Smallest Complete Fix (Ponytail):** In `scripts/migrate.mjs`, when `process.env.PROPERTYOS_AUTH_PROVIDER === 'neon'`, skip `getMigrations(authOptions())` and ensure the minimal `"user" (id, name, email, "emailVerified")` table exists (matching `lib/portfolio-db.mjs:43-45`) inside `connection`. In local Better Auth mode, document or isolate Better Auth migration before starting the SQL transaction so failure semantics are explicit.

---

### P1: High Priority (Fix Before Public Launch)

#### F-03 [P1] (Confidence: 10/10) Voiding a Charge Permanently Blocks Regeneration (Even After Mistake or Lease Extension)
- **Domain:** Data Model / Correctness / User Journeys
- **Owner:** Backend / DB / Frontend
- **Evidence:**
  - `db/002-rent-ledger.sql:11`: `PRIMARY KEY (owner_id, "leaseId", month)`
  - `portfolio.mjs:21`: `const existing = new Set(state.charges.filter(charge => charge.month === month).map(charge => charge.leaseId));`
  - `lib/portfolio-db.mjs:159-164`: `on conflict (owner_id, "leaseId", month) do nothing`
- **Live Reproduction:** Voided a charge (and separately ended a lease early then extended `end` back to `2026-12-31`). Calling `generateRentCharges(owner, month)` returned `count: 0` with zero recovery path in UI or DB.
- **Smallest Complete Fix (Ponytail):** Migrate `propertyos_charges` to a surrogate `id uuid` PK with a partial unique index `CREATE UNIQUE INDEX propertyos_charges_active_lease_month ON propertyos_charges (owner_id, "leaseId", month) WHERE "voidedAt" IS NULL`, update `propertyos_payments` to reference `charge_id` (or keep composite FK to active charge id), and change `portfolio.mjs:21` to filter `!charge.voidedAt`. That enables clean re-issue of a charge while keeping voided charges immutable for audit.

#### F-04 [P1] (Confidence: 10/10) Overview KPI Card Contradicts Itself (`$850.5` Outstanding vs `$2,101.25` Overdue)
- **Domain:** Correctness / Information Architecture / Design
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:54`: `['Outstanding rent', money(expected - collected), money(overdue.reduce((total, row) => total + row.balance, 0)) + ' overdue across all months', 'rent']`
- **Live Reproduction (`1440x900` Overview):** With November overdue (`$1,250.75`) and December partial (`$850.50` remaining), Card 2 rendered **`Outstanding rent: $850.5`** above **`$2,101.25 overdue across all months`** (overdue 2.5x larger than "Outstanding").
- **Smallest Complete Fix (Ponytail):** Make the card headline `ledger.reduce((total, row) => total + row.balance, 0)` (total outstanding across all months, matching the overdue subtext) or explicitly label the headline `Outstanding this month` and put total all-months arrears on a distinct subline so the numbers can never contradict.

#### F-05 [P1] (Confidence: 10/10) Currency Formatter Drops Trailing Zeroes (`$850.5` Instead of `$850.50`)
- **Domain:** UI/UX / Financial Formatting
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:16`: `const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });`
  - `app/workspace.jsx:160`: `defaultValue={type === 'number' && value !== '' ? value / 100 : value}`
- **Live Reproduction:** Rendered `$850.5` across Overview KPI, Overdue table, Rent ledger KPIs, and Rent ledger Balance cell; Payment history rendered `$250.25` directly above `$150` with misaligned decimals.
- **Smallest Complete Fix (Ponytail):** Format fractional cents with `2` fraction digits (either set `minimumFractionDigits: 2` globally, or format whole-dollar values with `0` and any non-zero cents `cents % 100 !== 0` with `2` digits) and format numeric `<input>` `defaultValue` with `(value / 100).toFixed(2)`. Right-align currency columns with `font-variant-numeric: tabular-nums`.

#### F-06 [P1] (Confidence: 10/10) Server-Timezone `localDate()` Drift and Frozen SSR `today`
- **Domain:** Correctness / Time Window Safety / Reliability
- **Owner:** Frontend / Backend
- **Evidence:**
  - `app/page.jsx:14`: `return <Workspace key={session.user.id} initialState={state} today={localDate()} ... />;`
  - `portfolio.mjs:3-6`: `export function localDate(date = new Date()) { return [date.getFullYear(), ...]`
- **Impact:** On Vercel (UTC server clock), US landlords in UTC-5 to UTC-8 flip into tomorrow between 4pm and 7pm local time: rent due today prematurely turns `Overdue`, payment date defaults to tomorrow, leases end/activate hours early, and on the last evening of the month the workspace opens on next month. Furthermore, `today` never updates if a tab stays open past midnight.
- **Smallest Complete Fix (Ponytail):** Compute `today` in the client via `localDate()` on mount (or store an optional IANA timezone per organization) and refresh it on `visibilitychange` / midnight boundary. Keep SSR fallback as UTC only for initial hydration-safe default or pass initial `today` and sync in `useEffect` without layout shift.

#### F-07 [P1] (Confidence: 10/10) Future-Dated Payments Mark Current/Past Rent `Paid` Today
- **Domain:** Correctness / Data Integrity
- **Owner:** Backend / Domain
- **Evidence:**
  - `lib/records.mjs:22`: `payments: { leaseId: uuid, month: validRentMonth, date: isDate, ... }` (accepts `2099-12-31`).
  - `portfolio.mjs:32-36`: `for (const payment of state.payments) { if (payment.voidedAt || (month && payment.month !== month)) continue; ... totals.set(key, ... + payment.amount); }`
- **Live Reproduction:** Recording a receipt dated `2027-09-01` against a `2026-11` charge caused `rentRoll(state, '2026-11', '2026-11-10')` to report status `Paid`.
- **Smallest Complete Fix (Ponytail):** Reject future `payment.date` beyond `today + 1 day` (timezone buffer) in `saveRecord` / `persistRecord` for manual receipts ("Payment date cannot be in the future"), or if post-dated checks are intended, exclude `payment.date > today` from `rentRoll`'s collected balance and show them as `Scheduled`.

#### F-08 [P1] (Confidence: 10/10) Reassigning a Lease After Voiding History Retroactively Rewrites Voided Audit Trail
- **Domain:** Data Model / Audit Integrity
- **Owner:** Backend / Domain
- **Evidence:**
  - `portfolio.mjs:62-75`: Lease lock checks only `!payment.voidedAt` (L62) and `!charge.voidedAt` (L68).
  - `app/workspace.jsx:370,380`: Voided payments and voided charges resolve tenant and unit dynamically through `find('leases', item.leaseId)`.
- **Live Reproduction:** Voided a charge/payment on a lease for tenant `First`, then edited the lease's `tenantId` to `Second`. The voided receipt in Payment History immediately displayed tenant `Second`, corrupting the historical audit trail.
- **Smallest Complete Fix (Ponytail):** Lock `unitId` and `tenantId` on a lease whenever **any** charge or payment row exists for that lease (including voided rows) in `portfolio.mjs:68`: remove `&& !charge.voidedAt` for the unit/tenant lock while keeping `!charge.voidedAt` only for the lease term-range check. One-line fix in shared domain logic.

#### F-09 [P1] (Confidence: 10/10) Silent Lost Updates on Concurrent Edits (No Optimistic Concurrency)
- **Domain:** Concurrency / Data Integrity
- **Owner:** Backend / DB / Frontend
- **Evidence:**
  - `lib/portfolio-db.mjs:78-80`: `on conflict (owner_id, id) do update set ...` overwrites every column unconditionally.
  - `app/workspace.jsx:148`: `{ ...record, ...values, id: submissionId.current }` sends stale fields from when the dialog opened.
- **Live Reproduction:** Two tabs opened the same `Open` work order; Tab A resolved it (`status: 'Resolved'`), then Tab B saved an assignee from the stale dialog and silently reverted `status` back to `Open`.
- **Smallest Complete Fix (Ponytail):** Add an integer `version integer NOT NULL DEFAULT 1` column to mutable tables (`properties`, `units`, `tenants`, `leases`, `maintenance`), send `expectedVersion` on edits, and add `WHERE owner_id = $1 AND id = $2 AND version = $N` (incrementing `version = version + 1`); return `PortfolioError('This record was updated in another session. Reload and try again.')` when `rowCount === 0`.

#### F-10 [P1] (Confidence: 10/10) Password Visibility Toggle Nested Inside `<label>` Breaks Screen-Reader Name (`"Password Show password"`)
- **Domain:** Accessibility (WCAG 4.1.2 / Invalid HTML)
- **Owner:** Frontend
- **Evidence:**
  - `app/sign-in/sign-in-form.jsx:95-103`:
    ```jsx
    <label>Password<span className="password-input">
      <input ... />
      <button type="button" className="password-toggle" ... aria-label={showPassword ? 'Hide password' : 'Show password'} ...>
    </span></label>
    ```
- **Live Reproduction (`/sign-in` Accessibility Tree):** Chromium exposed the input as `textbox "Password Show password"` because `<button>` is a labelable descendant inside `<label>`.
- **Smallest Complete Fix (Ponytail):** Replace the wrapping `<label>` on the password field with `<div className="field"><label htmlFor="auth-password">Password</label><div className="password-input"><input id="auth-password" ... /><button ... /></div>...</div>`. Keeps identical visual layout while fixing HTML validity and screen-reader output.

#### F-11 [P1] (Confidence: 10/10) Destructive & Date Flows Rely on Native `window.prompt()` With No Pending Guard
- **Domain:** UX / Accessibility / Reliability
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:233-267`: `endLeaseRecord`, `voidChargeRecord`, and `voidPaymentRecord` call `prompt(...)` and run async Server Actions with zero disabled/loading state.
- **Impact:** (1) `endLease` forces manual `YYYY-MM-DD` typing with no date picker and no preview of which future charges will be voided; (2) `window.prompt()` is suppressed in many embedded webviews/PWA contexts, has poor screen-reader/mobile ergonomics, and cannot show inline validation (`3-200 chars`); (3) no in-flight state lets users trigger duplicate clicks or lose error context.
- **Smallest Complete Fix (Ponytail):** Reuse the existing `<dialog>` styling (`app/styles.css:110-118`) for a single small `ConfirmDialog` component supporting `date` (for End Lease, displaying the exact count of future charges to be voided) or `reason` text input (for Void Charge / Void Payment) with `saving` disable state and inline `role="alert"` validation.

#### F-12 [P1] (Confidence: 10/10) Mobile `375px` Layout Breaks Header Geometry and Clips All Financial Table Actions Off-Screen
- **Domain:** Responsive / Usability
- **Owner:** Frontend
- **Evidence:**
  - `app/styles.css:161-169`: At `@media (max-width: 800px)`, `.sidebar` becomes `position: static`, while `.sidebar-footer` is `position: absolute; top: 16px; right: 16px`.
  - `app/styles.css:99,179`: `.table-wrap { overflow-x: auto; }` clips wide tables with no affordance.
- **Live Reproduction (`375x812`):**
  - `.brand` bounding box (`x:16..344, y:14..47`) sits underneath `.sidebar-footer` (`x:260..344, y:16..51`), causing click-target overlap.
  - `Rent ledger` (`591px`), `Payment history` (`521px`), and `Leases` (`554px`) overflow `318-333px` containers, pushing `Balance`, `Status`, and `Actions` (`Record payment` / `Void` / `End lease`) completely off-screen. `2026-12-15` wraps into `2026-` / `12-15`.
- **Smallest Complete Fix (Ponytail):** Make `.sidebar-top` a flex row (`justify-content: space-between; align-items: center`) at `<=800px` instead of `position: absolute` on `.sidebar-footer`; add `white-space: nowrap` on date/money cells and a subtle scroll-shadow gradient + responsive card/stacked row layout (or sticky first/action column) below `640px`.

#### F-13 [P1] (Confidence: 10/10) `vercel.json` Runs DB Migrations During Builds + Missing Next.js Error Boundaries
- **Domain:** Reliability / Release Safety / Next.js 16 Best Practices
- **Owner:** Infra / Frontend
- **Evidence:**
  - `vercel.json:3`: `"buildCommand": "npm run db:migrate && npm run build"`
  - Checked checkout: `app/error.jsx`, `app/global-error.jsx`, and `app/not-found.jsx` all do not exist (`False`).
  - Next.js 16.4.6 guides (`node_modules/next/dist/docs/01-app/01-getting-started/10-error-handling.md` & `production-checklist.md`): recommend custom `error.jsx` / `global-error.jsx` / `not-found.jsx` and surfacing `Failed to find Server Action` deploy skew as a retry/refresh path (`server-actions.md`).
- **Impact:** (1) Any Vercel Preview deployment connected to a shared DB executes unmerged schema migrations during build; (2) a schema change that breaks an older running bundle applies before the new build goes live; (3) any unhandled runtime error (e.g., DB outage, `userName` null, deploy skew) shows Next.js's bare default 500 screen with no recovery button.
- **Smallest Complete Fix (Ponytail):** Gate `db:migrate` in `vercel.json` to production-only (`VERCEL_ENV === 'production'`) or run migrations as an explicit pre-promote CI/release step; add minimal `app/error.jsx`, `app/global-error.jsx`, and `app/not-found.jsx` using existing CSS classes (`.auth-page`, `.panel`, `.button.primary`) with a Retry / Reload button.

---

### P2: Medium Priority (Address in Next Milestone)

#### F-14 [P2] (Confidence: 10/10) Early `endLease` Mid-Month Leaves Current-Month Charge Unchanged With Due Date Past Lease End
- **Domain:** Correctness / Domain Rules
- **Owner:** Backend / Frontend
- **Evidence:** `lib/portfolio-db.mjs:132`: `const future = state.charges.filter(charge => charge.leaseId === id && !charge.voidedAt && charge.month > month);`
- **Live Reproduction:** Lease with `dueDay: 25` ended on `2026-11-10`; the November charge stayed `$1,200` with `dueDate: 2026-11-25` (15 days after lease end) and zero operator notice.
- **Smallest Complete Fix (Ponytail):** Clamp an unpaid move-out month charge's `dueDate` to `min(dueDate, end)` inside `endLease`, and explicitly surface in the confirmation dialog whether the final month's charge remains active (with link to void if unpaid). Skip automated proration math until requested (jurisdiction rules vary).

#### F-15 [P2] (Confidence: 10/10) Full-Portfolio JSONB Read/Write & Owner-Wide Lock Degrades Past ~100 Units
- **Domain:** Performance / Scalability / Database Indexing
- **Owner:** Backend / DB
- **Evidence:**
  - `lib/portfolio-db.mjs:13-22, 48, 62-84`: Every mutation acquires `SELECT id FROM "user" WHERE id = $1 FOR UPDATE`, reads all 7 tables ordered by `created_at` into one JSONB payload, mutates 1 row, and returns the entire portfolio over the Server Action response.
  - `pg_indexes` inspection: Zero secondary indexes on `(owner_id, created_at)` across all 7 tables, zero index on `propertyos_payments (owner_id, "leaseId", month)`, zero index on `propertyos_charges (owner_id, month)`.
- **Measured Local Benchmark (PostgreSQL 18):**
  - 10 units (240 charges, 240 payments): `89,953` bytes, `28-36 ms`
  - 100 units (2,400 charges, 2,400 payments): `898,243` bytes, `270-419 ms`
  - 500 units (12,000 charges, 12,000 payments): `4,491,843` bytes (`4.49 MB` per write response!), `1,090-1,355 ms`
- **Smallest Complete Fix (Ponytail):** Phase 1 (immediate, low-risk): add `(owner_id, created_at)` indexes and `(owner_id, "leaseId", month)` on `propertyos_payments`, plus a `statement_timeout` (e.g., `10000ms`) and conservative serverless `pg.Pool` `max` (`lib/auth.mjs:7-11`). Phase 2 (when scaling past ~100 units): query only affected entity rows on mutations instead of calling `loadPortfolio`, and window historical charges/payments by selected year/month.

#### F-16 [P2] (Confidence: 10/10) `O(N*M)` Client Lookups on Every Render
- **Domain:** Performance / Frontend
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:49-50`: Scans `state.payments` 6 times in Overview chart.
  - `app/workspace.jsx:95-96, 300-303`: Nested `.filter()` / `.find()` over `units` and `leases` inside `properties.map()`.
  - `app/workspace.jsx:370, 373`: Calls `tenantName(find('leases', item.leaseId)?.tenantId)` **twice per row** in `Payment history`.
- **Smallest Complete Fix (Ponytail):** Build `Map` lookups (`propertiesById`, `unitsById`, `tenantsById`, `leasesById`) once per render in `Workspace` (5 lines, zero libraries).

#### F-17 [P2] (Confidence: 10/10) Cold-Start Dead-End Dialogs and Actionless Empty States
- **Domain:** User Journeys / States & Feedback
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:297, 314, 385`: `+ Add unit` (when 0 properties), `+ Add lease` (when 0 units or 0 tenants), and `+ New work order` (when 0 units) are always enabled and open modals with empty `<select>` dropdowns and no path to create prerequisites.
  - `app/workspace.jsx:81, 306, 309, 315, 386`: Empty states show passive muted text (`No open work orders.`, `Add a property to start tracking units.`) without an inline button.
  - `app/workspace.jsx:127-129`: Selecting a different charge in `Record payment` does not update `Amount (USD)` to that charge's balance, and options omit each charge's balance (`Casey West · Harbor House / 101`).
- **Smallest Complete Fix (Ponytail):** Disable dependent header buttons with a concise prerequisite hint (or inline link like `Add a unit first`), add direct action links to empty states, append ` · $X.XX due` to each `Charge` option, and auto-fill `amount` when `leaseId` changes if the user hasn't typed a custom value.

#### F-18 [P2] (Confidence: 10/10) Opaque Server Validation Error Message (`'Check the record fields and try again.'`)
- **Domain:** States & Feedback / UX
- **Owner:** Backend
- **Evidence:** `lib/records.mjs:40`: `if (!valid) throw new PortfolioError('Check the record fields and try again.');`
- **Impact:** Any server-side rejection (e.g., email failing regex when HTML5 allows `a@b`, text >200 chars, invalid date `2026-02-30`) gives zero clue which field failed.
- **Smallest Complete Fix (Ponytail):** Return the offending field name and rule from `parseRecord` (e.g., `'Enter a valid email address.'`, `'Monthly rent must be between $0.01 and $100,000,000.'`) using a small field-error message map in `lib/records.mjs`.

#### F-19 [P2] (Confidence: 9/10) `<input type="month">` Degrades Poorly in Desktop Safari and Firefox
- **Domain:** Cross-Browser Reliability / UX
- **Owner:** Frontend
- **Evidence:** `app/workspace.jsx:356`: `<input type="month" disabled={generating} value={month} onChange={event => { if (validRentMonth(event.target.value)) setMonth(event.target.value); }} />`
- **Impact:** Desktop Safari and Firefox render `<input type="month">` as a plain text input with no native month picker and no placeholder; typing `12/2026` or deleting a character silently fails `validRentMonth` and snaps back, making editing frustrating.
- **Smallest Complete Fix (Ponytail):** Replace `<input type="month">` with Previous/Next month buttons plus Month `<select>` (Jan-Dec) and Year `<select>` (native, accessible, works identically in Chrome/Safari/Firefox/iOS/Android), and sync `month` + `status` into the URL hash/query (`#rent?month=2026-11&status=Overdue`) so refresh and bookmarks preserve state.

#### F-20 [P2] (Confidence: 10/10) Primary CTA Hierarchy Inverted on Rent Screen + Hidden `Void` Without Explanation
- **Domain:** Visual Hierarchy / States & Feedback
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:351-352`: `+ Record payment` is always `secondary`; `Generate charges` is always `primary` even when `disabled` (`missing === 0`).
  - `app/workspace.jsx:364`: `{!paid ? <button ...>Void</button> : null}` hides `Void` when a charge has payments, giving zero guidance that payments must be voided first.
  - `app/workspace.jsx:368-375`: `Payment history` omits a `Unit` column and renders `—` under `Status` for valid receipts.
- **Smallest Complete Fix (Ponytail):** Promote `+ Record payment` to `primary` when `missing === 0` (and keep `Generate charges` primary when `missing > 0`); show `Unit` and `Recorded` status in Payment History; on partially/fully paid charges, either show a muted tooltip/hint `Void payments first` or link to the charge's payment rows.

#### F-21 [P2] (Confidence: 10/10) Error Notices Reuse Success Toast Styling, Wrong ARIA Role, and Never Dismiss
- **Domain:** Accessibility / States & Feedback
- **Owner:** Frontend
- **Evidence:**
  - `app/workspace.jsx:209, 224, 238, 251, 263`: All action errors call `setNotice(error.message)`.
  - `app/workspace.jsx:417`: `<div className={notice ? 'notice' : undefined} role="status">{notice}</div>`
  - `app/styles.css:125`: `.notice { position: fixed; right: 18px; bottom: 18px; background: var(--rail); ... }`
- **Impact:** Errors look identical to confirmations (`Changes saved.`), announce politely instead of `role="alert"`, never auto-dismiss, have no close button (permanently covering bottom-right table cells), and repeating the same message twice fails to re-announce in screen readers.
- **Smallest Complete Fix (Ponytail):** Store `notice` as `{ id, tone: 'info' | 'error', text }`, style `.notice.error` in `#843724`, set `role={notice.tone === 'error' ? 'alert' : 'status'}`, auto-dismiss info notices after 5s, and add a dismiss `×` button.

#### F-22 [P2] (Confidence: 10/10) Blank/Null `userName` Allowed on Sign-Up and Can Crash Workspace Render
- **Domain:** Reliability / Validation
- **Owner:** Frontend / Backend
- **Evidence:**
  - `app/sign-in/sign-in-form.jsx:77`: `name: fields.get('name').trim()` (HTML `required` passes `"   "`, sending `name: ""`).
  - `app/workspace.jsx:398`: `<span className="avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span>`
- **Live Reproduction:** `POST /api/auth/sign-up/email` with `name: ""` returned `200 OK` with `user.name === ""`. If an external/Neon Auth user ever has `user.name === null`, `userName.slice(0, 1)` crashes the entire `/` page with a `TypeError`.
- **Smallest Complete Fix (Ponytail):** Reject empty trimmed `name` in `SignInForm` before submit (and server-side if using Better Auth hooks), and guard `const displayName = (userName || '').trim() || 'Account';` in `Workspace`.

#### F-23 [P2] (Confidence: 10/10) Missing HTTP Security Headers & Exposed `X-Powered-By`
- **Domain:** Security / Release Readiness (gstack `/cso`)
- **Owner:** Backend / Infra
- **Evidence:** Live `curl -D -` against `http://127.0.0.1:49992/` and `/sign-in` returned `X-Powered-By: Next.js` and zero `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, or `Referrer-Policy` headers (`next.config.mjs:1-14`).
- **Exploit Scenario:** Without `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'`, an attacker can embed PropertyOS in a hidden iframe on a malicious site and trick an authenticated landlord into clicking `Void` or `Generate charges` (clickjacking; note `SameSite=Lax` cookies still block top-level cross-site POSTs in modern browsers, but frame/clickjacking and MIME-sniffing defenses remain absent).
- **Smallest Complete Fix (Ponytail):** Set `poweredByHeader: false` and add a `headers()` block in `next.config.mjs` emitting `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a baseline `Content-Security-Policy` with `frame-ancestors 'none'`.

#### F-24 [P2] (Confidence: 9/10) DAL Defense-in-Depth & `@neon/auth` Route Handler Gaps
- **Domain:** Authorization Boundaries / Next.js Data Security
- **Owner:** Backend
- **Evidence:**
  - `lib/portfolio-db.mjs:60-84` & `lib/app-auth.js:1-19`: Missing `import 'server-only'` (recommended by `node_modules/next/dist/docs/01-app/02-guides/data-security.md`).
  - Live probe confirmed `persistRecord(noOrgOwner, 'properties', ...)` succeeded at the DAL layer for a user without a `propertyos_organizations` row; the org gate lives only in `app/actions.js:13`.
  - `app/api/auth/[...path]/route.js:6-12`: Only exports `GET` and `POST`, whereas `node_modules/@neon/auth/dist/next/server/index.d.ts` defines `GET, POST, PUT, DELETE, PATCH`, and `getManagedAuth().handler()` is invoked per request instead of cached once.
  - `app/actions.js:35-59`: Portfolio Server Actions have no application-level rate limiting (unlike Better Auth endpoints) and skip `revalidatePath('/')`.
- **Smallest Complete Fix (Ponytail):** Add `import 'server-only'` to `lib/app-auth.js` and `lib/portfolio-db.mjs` (or keep `lib/portfolio-db.mjs` Node-test-compatible and guard via `lib/app-auth.js` + `app/actions.js`), enforce `propertyos_organizations` existence inside `withPortfolioOwner` (opt-out only for `createOrganization`), cache `getManagedAuth().handler()`, and export `PUT`/`PATCH`/`DELETE` when `managedAuth` is enabled.

#### F-25 [P2] (Confidence: 9/10) Auth Lifecycle Gaps: No Password Reset, No Email Verification, Single-Origin `BETTER_AUTH_URL`
- **Domain:** Auth / Account Recovery / Release Readiness
- **Owner:** Backend / Frontend
- **Evidence:**
  - `lib/auth.mjs:21-27`: `emailAndPassword: { enabled: true, minPasswordLength: 12 }` with no `requireEmailVerification`, no `sendResetPassword`, and no `trustedOrigins`.
  - `app/sign-in/sign-in-form.jsx:88-111`: Zero "Forgot password?" path.
  - Verified live: session cookie sets `HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` (Good; `Secure` is added automatically by Better Auth under `https://` `BETTER_AUTH_URL`).
- **Impact:** A landlord who forgets their password is permanently locked out of their financial ledger; anyone can register an arbitrary unverified email; Vercel preview domains fail Better Auth origin checks unless configured in `trustedOrigins`.
- **Smallest Complete Fix (Ponytail):** If deploying with `PROPERTYOS_AUTH_PROVIDER=neon`, wire Neon Auth's managed password-reset flow into `/sign-in`; if supporting self-hosted Better Auth, add `trustedOrigins` from env and document a password-reset path (or minimal email-provider hook) before onboarding external users.

#### F-26 [P2] (Confidence: 9/10) System Requirement Gaps: "Organization" Copy vs Solo-Owner Schema, Zero Delete/Archive, Zero CSV Export
- **Domain:** System Requirements / Product Architecture
- **Owner:** Product / Backend / Frontend
- **Evidence:**
  - `db/003-organizations.sql:2`: `owner_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE` (hard 1:1 user-to-organization binding).
  - `app/sign-in/sign-in-form.jsx:26-30`: Copy frames setup as `"your company workspace"` / `"Create your organization"`.
  - `app/workspace.jsx`: Zero delete or archive actions for properties, units, tenants, leases, or work orders; zero CSV export of the rent ledger or payment history (compare `docs/review/market-boundaries.md` operator evidence).
- **Smallest Complete Fix (Ponytail):** Do **not** build multi-user RBAC yet (see Section 8). Instead: (1) align setup copy to `"Name your portfolio"` / `"Business or portfolio name"` if v1 is solo-landlord, (2) allow deleting unreferenced records (properties with 0 units, units with 0 leases/tickets, tenants with 0 leases, work orders) via the existing edit dialog, and (3) add a 15-line client-side CSV export button for the current rent ledger + payment history (no backend needed since `state` is already loaded).

---

### P3: Polish & Hygiene

#### F-27 [P3] (Confidence: 10/10) Undersized Interactive Touch Targets (`16px` to `35px`)
- **Domain:** Accessibility (WCAG 2.2 SC 2.5.8) / Mobile UX
- **Owner:** Frontend
- **Evidence (Measured Live):**
  - `Sign out` (`app/styles.css:40`): `44x16 px`
  - Table action buttons (`Edit`, `Void`, `View November 2026`, `app/styles.css:78`): `24-131 x 21 px`
  - Dialog close `×` (`app/styles.css:115`): `30x31 px`
  - Password toggle (`app/styles.css:120`): `32x32 px`
  - Mobile nav tabs at `375px` (`app/styles.css:176`): `106x35 px`
- **Smallest Complete Fix (Ponytail):** Set `min-height: 44px; min-width: 44px` on `.close`, `.password-toggle`, and mobile `nav a`, and pad `.text-link` / `.workspace-switch` to at least `24px` height on desktop (`44px` touch padding on coarse pointers via `@media (pointer: coarse)`).

#### F-28 [P3] (Confidence: 10/10) Non-Text UI Contrast Below `3:1` + Raw Unicode Nav Icons
- **Domain:** Accessibility (WCAG 1.4.11) / Visual Polish
- **Owner:** Frontend
- **Evidence:**
  - `app/styles.css:109`: input border `#a6b4a7` on `#fff` (`2.16:1`); L54: `.secondary` border `#d7e2e8` (`1.32:1`); L75: `.bar` `#a9c9db` (`1.74:1`).
  - `app/workspace.jsx:9-15`: `◫`, `▥`, `♙`, `▤`, `$`, `◇` render unevenly across OSes.
- **Smallest Complete Fix (Ponytail):** Darken input/secondary border token to `#768791` (`3.65:1` on `#fff`), darken historical `.bar` to `#5f95b3` (`3.26:1` on `#fff`), and replace the 6 Unicode chars with a single 15-line inline SVG icon helper (matching `PasswordIcon` in `sign-in-form.jsx:48`).

#### F-29 [P3] (Confidence: 10/10) `<dialog>` Emits Stray `banner`/`contentinfo` Landmarks and Focuses `×` First
- **Domain:** Accessibility
- **Owner:** Frontend
- **Evidence:** `app/workspace.jsx:153-169` (`<header>` and `<footer>` directly inside `<form>` inside `<dialog>`). Live accessibility tree showed `banner`, `contentinfo`, and initial focus `[active]` on `button "Close form"` (`×`).
- **Smallest Complete Fix (Ponytail):** Change modal `<header>`/`<footer>` to `<div className="dialog-header">` / `<div className="dialog-footer">` and add `autoFocus` on the first form control (desktop) or `<dialog>` itself.

#### F-30 [P3] (Confidence: 10/10) `.property-grid` Row-2 Stray Left Border, Date Format Mismatch, and Select Enum Placeholder
- **Domain:** Visual Polish / Content Consistency
- **Owner:** Frontend
- **Evidence:**
  - `app/styles.css:95`: `.property-grid article + article { border-left: 1px solid var(--line); }` puts a stray left border on the 4th, 7th, etc. property card.
  - Forms render locale `MM/DD/YYYY` via `<input type="date">`, while tables render raw `YYYY-MM-DD`.
  - `app/workspace.jsx:158`: `<select>` always prepends `<option value="">Choose {label}</option>` even on defaulted enums (`Method`, `Priority`, `Status`), letting users select a blank invalid option.
- **Smallest Complete Fix (Ponytail):** Add `.property-grid article:nth-child(3n + 1) { border-left: 0; }`, suppress the placeholder `<option>` when `initial !== ''` and the field is required, and format table dates with one shared `Intl.DateTimeFormat` helper (or `YYYY-MM-DD` consistently).

#### F-31 [P3] (Confidence: 10/10) `monthOffset` 2-Digit Year Coercion + Zero CI Test Pipeline
- **Domain:** Domain Edge Case / Testing & CI
- **Owner:** Backend / Infra
- **Evidence:**
  - `portfolio.mjs:10`: `new Date(year, month - 1 + offset, 1)` mapped `monthOffset('0050-01-15', -1)` -> `'1949-12'` in live probe.
  - Checked `.github/workflows`: absent (`False`). No automated CI runs `npm test`, `npm run test:postgres`, or `npm run build` on PRs.
- **Smallest Complete Fix (Ponytail):** Use `const d = new Date(0); d.setUTCFullYear(year, month - 1 + offset, 1);` (matching `missingRentCharges` at `portfolio.mjs:19-20`), and add a single `.github/workflows/ci.yml` running `npm test`, `npm run build`, and `npm run test:postgres` against a Postgres 18 service container.

---

## 4. Security & Authorization Boundary Summary (gstack `/cso`)

### Attack Surface Census
- **Public endpoints:** `GET /sign-in`, `GET/POST /api/auth/[...path]`
- **Authenticated endpoints:** `GET /` (SSR workspace / org setup), 6 Server Actions in `app/actions.js` (`createWorkspace`, `savePortfolioRecord`, `generateMonthlyRent`, `voidPortfolioPayment`, `voidPortfolioCharge`, `endPortfolioLease`)
- **Admin / File Uploads / WebSockets / Background Jobs:** `0`
- **Infrastructure surface:** `vercel.json` (`buildCommand`), `0` CI workflows, `0` Dockerfiles, `.env.example` only in git history (zero committed secrets found).
- **Supply chain:** `95` total npm packages in `package-lock.json`, `0` packages with `hasInstallScript`.

### What Is Strong (Verified)
1. **Strict tenant isolation:** Every portfolio query and write scopes by session-derived `owner_id` (`app/actions.js:10-14`, `lib/portfolio-db.mjs`), ignoring client-supplied ownership fields (`lib/records.mjs:31-43`, verified in `portfolio.test.mjs` and `scripts/postgres-check.mjs`).
2. **SQL injection resistance:** All user values are parameterized (`$1..$N`); table/column names in `lib/portfolio-db.mjs` derive strictly from a static allowlist (`Object.hasOwn(recordFields, collection)`).
3. **Auth cookie & Next.js action protections:** Better Auth sets `HttpOnly; SameSite=Lax`, enables database-backed rate limiting (`lib/auth.mjs:26`), enforces 12-char minimum password, and Next.js 16 rejects forged `Next-Action` headers (`400 Invalid Server Action request`, verified live) with `Cache-Control: private, no-cache, no-store` on dynamic routes.

### Security & Auth Gaps to Close
- **F-02 (P0):** `scripts/migrate.mjs` fails under `PROPERTYOS_AUTH_PROVIDER=neon`.
- **F-23 (P2):** Add `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, baseline `CSP`, and `poweredByHeader: false`.
- **F-24 (P2):** Enforce org-existence inside `withPortfolioOwner`, add `import 'server-only'` guard on server auth/DAL entrypoints, export `PUT`/`PATCH`/`DELETE` for `@neon/auth`.
- **F-25 (P2):** Add password recovery, email verification policy, and `trustedOrigins` support.

*CSO Disclaimer: This review is an AI-assisted security and architecture audit, not a substitute for an independent penetration test before storing production tenant PII or handling payment rails.*

---

## 5. Testing Gaps & Current Coverage

| Layer | Current State (`8e1fe99`) | Verified Result | Critical Gaps |
| --- | --- | --- | --- |
| Domain Unit (`portfolio.test.mjs`) | 6 tests (`node --test`) | **PASS (6/6, 370ms)** | No tests for: re-issuing voided charge, future-dated payment, voided lease reassignment lock, `monthOffset` year `<100`, currency formatting. |
| Postgres Integration (`scripts/postgres-check.mjs`) | 1 comprehensive multi-user test | **PASS (1/1, 1.9s)** | No tests for: Neon-mode `scripts/migrate.mjs`, optimistic version conflict, `endLease` mid-month dueDate clamping, DAL org guard. |
| Browser / E2E / A11y | **None (0 tests)** | Not automated | Zero coverage for: Browser Back with open Payment modal (F-01), mobile `375px` layout/overflow (F-12), `<label>` accessibility on `/sign-in` (F-10), `ConfirmDialog` flows (F-11), session expiry during Server Action. |
| CI Automation | **None** | Manual only | No `.github/workflows/ci.yml` enforcing unit + Postgres + `next build` on PRs. |

---

## 6. Prioritized Implementation Roadmap & Ownership

### Wave 0: Release Blockers (Must Ship Before Any External Deploy)
1. **F-01** (Frontend): Bind `month` into `editor` state at open time and close modal on `hashchange`.
2. **F-02** (Backend / Infra): Fix `scripts/migrate.mjs` for `PROPERTYOS_AUTH_PROVIDER=neon` and separate Better Auth migration from SQL transaction rollback.
3. **F-13** (Infra / Frontend): Gate Vercel build-time migrations to production (or CI step) and add `app/error.jsx`, `app/global-error.jsx`, `app/not-found.jsx`.

### Wave 1: Financial Correctness & Core UX Trust (Pre-Launch)
4. **F-03** (Backend / DB / Frontend): Surrogate charge `id` + partial unique index `WHERE "voidedAt" IS NULL` so voided/shortened lease months can be re-billed cleanly.
5. **F-04 + F-05** (Frontend): Fix Overview `Outstanding` vs `Overdue` KPI alignment and `$850.50` 2-decimal currency formatting + right-aligned `tabular-nums`.
6. **F-06** (Frontend / Backend): Fix server-timezone `localDate()` drift and stale-midnight `today`.
7. **F-07 + F-08 + F-09** (Backend / DB / Frontend): Guard future payment dates, lock lease `unitId`/`tenantId` when any (including voided) charge/payment exists, and add optimistic `version` locking on edits.
8. **F-10 + F-11 + F-12** (Frontend): Fix `<button>` inside `<label>` on `/sign-in`, replace `window.prompt()` with reusable `<dialog>` + pending states, fix `<=800px` header overlap and `375px` table clipping.

### Wave 2: Hardening, Scalability & Usability
9. **F-14 + F-18 + F-19 + F-20 + F-21 + F-22** (Frontend / Backend): Mid-month `endLease` dueDate clamp, specific field validation errors, cross-browser Month/Year selector + URL state, Rent CTA hierarchy + Payment History Unit/Status, error toast tone + auto-dismiss, empty/null `userName` guard.
10. **F-15 + F-16** (DB / Backend / Frontend): Add `(owner_id, created_at)` and payment/charge lookup indexes, `statement_timeout`, and `Map` lookups in `Workspace`.
11. **F-23 + F-24 + F-25 + F-26** (Backend / Infra / Frontend): Security headers in `next.config.mjs`, DAL org guard + `@neon/auth` HTTP verbs, password recovery/verification plan, solo-vs-org copy + unreferenced record delete + CSV export.

### Wave 3: Polish & CI
12. **F-27 + F-28 + F-29 + F-30 + F-31** (Frontend / Backend / Infra): Touch target sizes, `>=3:1` border/bar contrast, inline SVG nav icons, dialog landmark/focus polish, `.property-grid` 4th-card CSS fix, `monthOffset` UTC year fix, `.github/workflows/ci.yml`.

---

## 7. Measurable Acceptance Tests (Definition of Done)

| ID | Target Findings | Automated / Measurable Pass Criterion | Owner |
| --- | --- | --- | --- |
| **AT-01** | F-01 | Playwright E2E: On `#rent` (`2026-11`), open `Record payment`, enter `$150`, trigger `history.back()`. Either modal closes before submit OR submitting persists payment with `month = '2026-11'` and `0` rows added to `2026-12`. | Frontend |
| **AT-02** | F-02, F-13 | Shell integration test: Run `node scripts/migrate.mjs` with `PROPERTYOS_AUTH_PROVIDER=neon` and unset `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET` against fresh Postgres -> exit code `0`, all 6 SQL migrations recorded, `"user"` table present. Preview build (`VERCEL_ENV=preview`) does not run `db:migrate`. | Backend / Infra |
| **AT-03** | F-03 | Postgres test: Generate `2026-12`, void it (or `endLease` to `2026-11-30` then extend to `2026-12-31`), call `generateRentCharges(owner, '2026-12')` -> returns `count: 1`, voided row remains intact in audit history, active row is billable. | Backend / DB |
| **AT-04** | F-04, F-05 | Unit + UI test: Given `$1,250.75` overdue in Nov and `$1,250.75` charged / `$400.25` collected in Dec, Overview displays `Outstanding >= Overdue`, and zero DOM strings match `/\$\d[\d,]*\.\d(?!\d)/`. | Frontend |
| **AT-05** | F-06 | Test with mocked server TZ `UTC` at `2026-12-01T02:00:00Z` and client TZ `America/New_York` (`2026-11-30 21:00 EST`): Workspace shows November 2026 activity and does not mark `2026-11-30` due charges `Overdue`. | Frontend |
| **AT-06** | F-07, F-08, F-09, F-14 | Postgres tests: (a) Payment dated `+30 days` fails validation (or does not count as Paid today); (b) Voiding all charges/payments on lease still rejects changing `tenantId`/`unitId`; (c) Saving record with stale `version` rejects with conflict error; (d) `endLease` mid-month clamps unpaid current-month `dueDate <= end`. | Backend / DB |
| **AT-07** | F-10, F-27, F-28, F-29 | Axe / Playwright a11y check on `/sign-in` and `/`: Password input accessible name is strictly `"Password"`; zero interactive elements `<24px` (`<44px` on `375px` touch controls); all borders/bars `>=3:1`; `<dialog>` contains zero `banner`/`contentinfo` roles and moves focus into form on open. | Frontend |
| **AT-08** | F-11, F-12, F-21 | Playwright E2E at `375x812`: Zero bounding-box overlap between `.brand` and `.sidebar-footer`; `End lease` / `Void` execute without `window.prompt`; error notice has `role="alert"` and distinct error styling; Rent/Lease row actions remain reachable without clipping failure. | Frontend |
| **AT-09** | F-15, F-16 | Postgres benchmark on 500-unit fixture (12,000 charges + 12,000 payments): `EXPLAIN ANALYZE` shows index scans (no full sort on `created_at`); p95 single-record read/write latency drops below `250ms` (or `500ms` with Phase 1 indexes + windowed reads). | Backend / DB |
| **AT-10** | F-22, F-23, F-24 | HTTP + unit tests: `GET /sign-in` omits `X-Powered-By` and includes `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `CSP`; signing up with `"   "` name is rejected `400`; `persistRecord` for owner without org rejects in DAL. | Backend |

---

## 8. Scope Intentionally Skipped (Ponytail Discipline)

To keep the codebase small and avoid over-engineering, **do not** add these in the stabilization pass:
- **Multi-user organization RBAC / team invites:** Rewriting `owner_id` to `organization_id` + memberships is a separate product milestone; fix the copy mismatch first (F-26).
- **ORM / state-management rewrites:** Raw parameterized `pg` + `portfolio.mjs` pure domain module + React state are simple and auditable; keep them and add targeted indexes/windowing instead of Prisma/Drizzle/Redux/TanStack Query.
- **Double-entry general ledger, automated rent proration, or online payment processing (ACH/Stripe):** Out of scope for a manual USD rent tracker.
- **Real-time WebSockets / push sync:** Optimistic `version` locking (F-09) prevents lost updates in ~20 lines without realtime infrastructure.

---

## 9. Review Limitations & Unchecked Surfaces

1. **Neon Managed Auth live roundtrip:** Tested `scripts/migrate.mjs` failure under `PROPERTYOS_AUTH_PROVIDER=neon` locally, but did not connect to a live Neon Auth cloud instance (`NEON_AUTH_BASE_URL`) per no-production-connections policy.
2. **Real Safari / Firefox rendering:** Browser checks ran in Chromium via the shared preview browser; `<input type="month">` degradation in Safari/Firefox (F-19) is verified from HTML/browser spec behavior and `app/workspace.jsx:356` rather than a native WebKit/Gecko run.
3. **Production Vercel / Neon pooler behavior:** Pool exhaustion and cold-start timings were analyzed from `lib/auth.mjs:4-14`, `vercel.json`, and local PostgreSQL 18 benchmarks rather than live serverless traffic.
4. **Prior tab cleanup:** An incognito preview tab opened by an earlier interrupted session (`tab_1`) belonged to that prior session and could not be closed by this session; the tab opened by this run (`tab_2`), the disposable Next.js server, the local PostgreSQL 18 cluster, and all temp files in `%TEMP%` were cleanly stopped and removed.
