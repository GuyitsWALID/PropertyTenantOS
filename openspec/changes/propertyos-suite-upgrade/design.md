# Design

## Context

PropertyOS (`8e1fe99`) is a compact Next.js 16.4.6 (App Router, React 19.3.1, plain JS/JSX) + PostgreSQL 18 application backed by pure domain logic (`portfolio.mjs`), allowlisted field validation (`lib/records.mjs`), serialized per-owner PostgreSQL transactions (`lib/portfolio-db.mjs`), Server Actions (`app/actions.js`), and Better Auth / Managed Neon Auth (`lib/auth.mjs`, `lib/app-auth.js`).

See [proposal.md](./proposal.md) for motivation and the five capability specs under `./specs/` for normative requirements. This design specifies the exact database migration, domain and Server Action contracts between the **Backend** and **Frontend** implementation tracks, visual design tokens, and verification strategy.

## Goals / Non-Goals

**Goals:**
- Resolve both P0 release blockers (`F-01` Browser Back wrong-month payment mutation, `F-02` Neon Auth `migrate.mjs` crash) and every P1/P2 finding from [in-house.md](../../../docs/review/in-house.md).
- Capture the highest-leverage market wedge from [market.md](../../../docs/review/market.md): recoverable charge voids, multi-line typed lease charges/credits, dual-basis reporting (obligation month vs. cash receipt date), chronological Lease Ledgers, formula-safe CSV/print/JSON exports, expanded maintenance lifecycle, and a zero-config Overview Needs Attention queue.
- Reform the UI/UX to WCAG 2.1/2.2 accessibility standards and true `375px` mobile usability without adding unnecessary runtime npm dependencies (Ponytail discipline).
- Establish clean file-ownership boundaries and a strict API/DTO contract so the Backend thread and Frontend thread can execute sequentially with verifiable pushed git checkpoints.

**Non-Goals:**
- Multi-user organization RBAC / team invitations (keep 1:1 `owner_id` schema; align setup copy to portfolio/business naming).
- Online ACH/card payment rails, Stripe/Plaid integrations, automated email/SMS reminders, file/photo blob storage, or double-entry general ledger accounting.
- ORM or client state-library rewrites (keep raw parameterized `pg`, pure `portfolio.mjs`, and React state with `Map` lookups).

## Decisions

### 1. Additive Lossless Schema Migration (`db/007-suite-upgrade.sql`)
- **Decision:** Replace `propertyos_charges` composite PK `(owner_id, "leaseId", month)` with a surrogate `id uuid NOT NULL DEFAULT gen_random_uuid()` PK (`PRIMARY KEY (owner_id, id)`), add `kind` (`Rent`, `Prorated rent`, `Late fee`, `Utility`, `Security deposit`, `Credit`, `Other`) and `description`, enforce at most one active base rent charge per lease-month via a partial unique index `WHERE "voidedAt" IS NULL AND kind = 'Rent'`, and migrate `propertyos_payments` to reference `propertyos_charges (owner_id, id)` via `"chargeId"`.
- **Rationale:** Simultaneously eliminates the irrecoverable voided-charge trap (`F-03` / `AC-1`), preserves immutable void audit rows, and unlocks multi-line typed charges and credits (`Rank 4`) with zero data loss on existing portfolios.
- **Alternative Considered:** Adding a `sequence` integer to the composite key. Rejected because surrogate UUIDs simplify payment foreign keys, UI row keys, and ad-hoc charge deletion/voiding cleanly.
- **Additional Columns & Indexes in `007-suite-upgrade.sql`:**
  - `version integer NOT NULL DEFAULT 1` on `propertyos_properties`, `propertyos_units`, `propertyos_tenants`, `propertyos_leases`, `propertyos_maintenance` (`F-09`).
  - Extended maintenance columns on `propertyos_maintenance`: `description text NOT NULL DEFAULT ''`, `category text NOT NULL DEFAULT 'General' CHECK (category IN ('Plumbing', 'Electrical', 'HVAC', 'Appliance', 'Structural', 'Pest', 'Turn / Make-ready', 'General'))`, `cost bigint CHECK (cost IS NULL OR cost BETWEEN 0 AND 10000000000)`, `"vendorContact" text NOT NULL DEFAULT ''`, `"resolvedAt" date`, `"resolutionNotes" text NOT NULL DEFAULT ''` (backfilling `"resolvedAt" = date` for existing `Resolved` rows).
  - Secondary composite indexes on `(owner_id, created_at, id)` for all 7 portfolio tables, `(owner_id, month)` and `(owner_id, "leaseId", month)` on `propertyos_charges`, `(owner_id, "chargeId")`, `(owner_id, "leaseId", month)`, and `(owner_id, date)` on `propertyos_payments`, and `(owner_id, status, priority)` on `propertyos_maintenance` (`F-15`).

### 2. Shared Pure Domain Module (`portfolio.mjs`) & Export Module (`lib/export.mjs`)
- **Decision:** Keep all financial rollups, dual-basis grouping, attention-queue computation, and CSV/JSON export formatting in pure zero-dependency ESM modules (`portfolio.mjs` and `lib/export.mjs`) shared by server validation, unit tests, and client components.
- **Portfolio DTO Contract (`loadPortfolio` return shape):**
  - `properties`: `{ id, name, address, version }[]`
  - `units`: `{ id, propertyId, name, version }[]`
  - `tenants`: `{ id, name, email, phone, version }[]`
  - `leases`: `{ id, unitId, tenantId, start, end, rent, dueDay, version }[]`
  - `charges`: `{ id, leaseId, month, dueDate, amount, kind, description, voidedAt, voidedReason }[]`
  - `payments`: `{ id, chargeId, leaseId, month, date, amount, method, reference, voidedAt, voidedReason }[]`
  - `maintenance`: `{ id, title, unitId, priority, status, assignee, date, description, category, cost, vendorContact, resolvedAt, resolutionNotes, version }[]`
- **Key Domain Functions (`portfolio.mjs`):**
  - `CHARGE_KINDS`, `MAINTENANCE_CATEGORIES`, `PAYMENT_METHODS`
  - `formatMoney(cents)` -> exact 2-decimal USD (`$850.50`, `$1,200.00`)
  - `monthOffset(date, offset)` -> UTC-safe `setUTCFullYear` (`F-31`)
  - `missingRentCharges(state, month)` -> excludes voided charges (`!charge.voidedAt && charge.kind === 'Rent'`)
  - `rentRoll(state, month, today)` -> maps active charges by `charge.id`, attaches `{ charge, lease, paid, balance, isCredit, creditAmount, status }`
  - `rentRollTotals(rows)` -> `{ charged, credits, netCharged, collected, outstanding, overdue }` with `outstanding >= overdue` invariant
  - `cashReceipts(state, month)` -> filters payments by `date.slice(0, 7) === month` (or `YYYY` prefix for annual), tags `isCrossPeriod: p.month !== p.date.slice(0, 7)`
  - `portfolioSummary(state, today)` -> coherent Overview metrics (`totalOutstanding >= totalOverdue`, `currentCollected`, `currentCashReceived`, occupancy, work orders, repair spend)
  - `leaseLedger(state, leaseId, today)` -> chronological active + voided timeline with running balance and summary
  - `attentionQueue(state, today)` -> deterministic priority list (`rent`, `leases`, `maintenance`)
  - `saveRecord(state, collection, record, { today })` -> supports `'charges'`, enforces future-date payment guard (`date <= today + 1 day`), locks lease `unitId`/`tenantId` when ANY (active or voided) charge or payment exists, auto-manages `maintenance.resolvedAt`.
- **Server Action Contract (`app/actions.js`):**
  - `createWorkspace(_previous, formData)`
  - `savePortfolioRecord(collection, record, clientToday)` (clamps `clientToday` within server UTC `± 1 day` so clients cannot spoof dates while honoring local timezones; validates optimistic `version` on updates)
  - `deletePortfolioRecord(collection, id, expectedVersion)` (unreferenced `properties`, `units`, `tenants`, and any `maintenance` ticket)
  - `generateMonthlyRent(month)` -> `{ state, count }`
  - `voidPortfolioPayment(paymentId, reason)` -> `{ state }`
  - `voidPortfolioCharge(chargeId, reason)` -> `{ state }`
  - `endPortfolioLease(leaseId, end)` -> `{ state, voided, clampedDueDate }`
- **CSV / Backup Exports (`lib/export.mjs`):**
  - `sanitizeCsvCell(value)` neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'` and applies RFC 4180 escaping.
  - `buildRentRollCsv(state, month, today)`, `buildCashReceiptsCsv(state, period)`, `buildLeaseStatementCsv(state, leaseId, { includeVoided, today })`, `buildPortfolioBackupJson(state, organizationName, exportedAt)`.

### 3. Auth-Provider-Aware Migrations, Security Headers & Error Boundaries
- **Decision:** Update `scripts/migrate.mjs` to check `process.env.PROPERTYOS_AUTH_PROVIDER === 'neon'`:
  - In `neon` mode: skip `getMigrations(authOptions())` (zero `BETTER_AUTH_*` requirement) and `CREATE TABLE IF NOT EXISTS "user" (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, "emailVerified" boolean NOT NULL DEFAULT false)` inside the SQL transaction before applying `db/*.sql`.
  - In local Better Auth mode: run `getMigrations(authOptions())` explicitly before starting the SQL transaction so DDL transaction boundaries are clear.
- **Deploy Gate:** Replace raw `npm run db:migrate && npm run build` in `vercel.json` with `node scripts/vercel-build.mjs`, which runs `db:migrate` only when `process.env.VERCEL_ENV === 'production'`, then runs `next build`.
- **Hardening:**
  - `next.config.mjs`: `poweredByHeader: false` + `headers()` emitting `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and baseline `Content-Security-Policy` with `frame-ancestors 'none'`.
  - `lib/portfolio-db.mjs`: enforce `propertyos_organizations` existence inside `withPortfolioOwner(ownerId, update, { requireOrganization = true })`.
  - `lib/auth.mjs`: `statement_timeout: 10000`, `max: Number(process.env.PG_POOL_MAX) || 5`, optional `BETTER_AUTH_TRUSTED_ORIGINS` comma-separated env var, and signup hook rejecting blank/whitespace-only `user.name`.
  - `lib/app-auth.js`: add `import 'server-only'` and cache `getManagedAuthHandler()`.
  - `app/api/auth/[...path]/route.js`: export `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
  - Add `app/error.jsx`, `app/global-error.jsx`, and `app/not-found.jsx`.

### 4. Visual & UX Design Plan (Apple Design Craft + "Ledger & Blueprint" — Frontend Track)
- **Skills Applied:** `apple-design` (`C:\Users\walid\.agents\skills\apple-design\SKILL.md`), `frontend-design`, and `ponytail`.
- **Font Replacement (`next/font/google` in `app/layout.jsx`):**
  - Replace the legacy Windows-only `Aptos, "Segoe UI", system-ui` font stack with Next.js 16 self-hosted **`Geist`** (`import { Geist } from 'next/font/google'`, `subsets: ['latin']`, `display: 'swap'`, `variable: '--font-sans'`, applied to `<html lang="en" className={geist.variable}>`).
  - Set `:root { font-family: var(--font-sans), -apple-system, BlinkMacSystemFont, system-ui, sans-serif; font-optical-sizing: auto; }` with size-specific tracking & leading per `apple-design` §15: display H1 (`line-height: 1.06; letter-spacing: -0.03em; text-wrap: balance`), H2 (`line-height: 1.2; letter-spacing: -0.015em`), body (`1rem / 1.5; letter-spacing: 0`), small 12px column headers & status pills (`letter-spacing: 0.01em`), and `font-variant-numeric: tabular-nums` + `text-align: right` on all currency/count columns. Scale layout spacing in `rem`/`em` where typography scales.
- **Color Tokens (Verified WCAG AA/AAA text + `>=3:1` non-text UI boundaries):**
  - `--rail: #132a3a` (deep maritime slate sidebar)
  - `--accent: #1c5574` (blueprint steel blue primary CTA; `7.89:1` on `#fff`)
  - `--highlight: #f4c87e` (warm brass ochre active indicator on `--rail`)
  - `--ink: #152937` (`14.8:1` on `#fff`), `--muted: #465d6b` (`6.85:1` on `#fff`)
  - `--paper: #eef3f6`, `--surface: #ffffff`, `--surface-subtle: #f5f8fa`
  - `--chrome-glass: rgba(238, 243, 246, 0.78)` with `backdrop-filter: blur(20px) saturate(180%)` for sticky floating toolbars / mobile top bars (`apple-design` §12)
  - `--line: #c8d6df` (decorative dividers), `--control-border: #6f8390` (`3.79:1` on `#fff`, WCAG 1.4.11 PASS)
  - `--bar-history: #5589a8` (`3.67:1` on `#fff`, WCAG 1.4.11 PASS)
  - `--danger: #8a2c1c` (`8.28:1` on `#fff`), `--danger-bg: #fce4df`
  - `--warn: #6b470c`, `--warn-bg: #faeccb`
  - `--ok: #1f5438`, `--ok-bg: #e2f0e6`
- **Fluid Motion, Materials & Reduced-Preference Accessibility (`apple-design` §§1–14):**
  - **Instant pointer-down feedback (§1):** `.button:active`, segmented control buttons, and action rows respond on press (`transform: scale(0.97)` with crisp `100ms ease-out`, zero sluggish lag).
  - **Symmetric spring-driven drawers & direct manipulation (§2–§9):** The Lease Ledger drawer slides from the right on desktop (`transform: translateX`) and rises as a sheet on mobile (`transform: translateY`), exiting along the exact same symmetric path. On touch/pointer drag of the sheet grab handle, track 1:1 with `setPointerCapture`, apply rubber-banding (`(overshoot * dim * 0.55) / (dim + 0.55 * abs(overshoot))`) past the open bound, and use Apple's exponential momentum projection (`current + (v/1000) * 0.998 / (1 - 0.998)`) with critically damped spring settle (`requestAnimationFrame` spring solver or smooth compositor transform) to snap open or dismiss cleanly — completely interruptible mid-flight with zero new npm dependencies!
  - **Translucent chrome & scrim depth (§12):** Sticky headers and mobile navigation bars float with `backdrop-filter: blur(20px) saturate(180%)` and bright specular top/bottom edge (`1px solid rgba(255,255,255,0.45)`) while content scrolls underneath; modal dialogs use dimming scrims (`rgba(19, 42, 58, 0.48)` with subtle blur) and materialize with synchronized opacity + gentle scale (`0.97 -> 1`).
  - **Three accessibility media queries baked in (§14):**
    - `@media (prefers-reduced-motion: reduce)`: disable slides/springs/scales, fall back to short `150ms` opacity cross-fade.
    - `@media (prefers-reduced-transparency: reduce)`: raise chrome backgrounds to solid opaque and set `backdrop-filter: none`.
    - `@media (prefers-contrast: more)`: strengthen surface borders and contrast boundaries.
- **Navigation, Dialogs & Mobile Craft:**
  - Sidebar uses crisp 18px inline SVG icons (zero raw Unicode glyphs). At `<= 800px`, top bar uses a non-overlapping flex row (`brand` left, compact user + `Sign out` right) above a clean nav bar with `>= 44px` tap height.
  - Dense tables (`Rent ledger`, `Payment history`, `Leases`, `Maintenance`, `Lease Ledger`) transform below `720px` into crisp structured row cards via CSS `data-label` cells so zero columns or action buttons clip off-screen at `375px`.
  - All modals (`RecordEditor`, `ChargeDialog`, `VoidDialog`, `EndLeaseDialog`, `DeleteDialog`, `LeaseLedgerDialog`) freeze context props (`month`, `chargeId`, `version`) at open time, close on non-saving hash/section changes (`F-01`), use semantic `<div className="dialog-header|footer">` (zero stray landmarks, `F-29`), and focus the first interactive field.
  - Hash URL state (`#rent?month=YYYY-MM&status=...&basis=obligation|cash`) syncs bidirectionally with Period Prev/Next + Month/Year `<select>` controls (`F-19`).
  - Printable Tenant Lease Statement uses dedicated `@media print` CSS hiding chrome and rendering a clean black-and-white ledger sheet.

## Risks / Trade-offs

- **Existing charge PK replacement (`db/007-suite-upgrade.sql`) -> Mitigation:** Migration executes inside a single PostgreSQL transaction, backfills `chargeId` on all existing `propertyos_payments` before dropping the old composite constraint, and is verified against both a fresh DB and the pre-seeded `.local-postgres/suite-qa` database containing 60 charges and 55 payments.
- **Optimistic `version` checks could reject rapid double-edits -> Mitigation:** Server returns updated `state` (including incremented `version`) on every mutation, dialogs lock buttons while `saving`, and stale-version errors provide a clear Reload action.
- **Client-side `today` vs. SSR hydration mismatch -> Mitigation:** Server passes initial UTC `today` for SSR determinism, and `Workspace` updates `today` in a `useEffect` on mount + `visibilitychange` + midnight timer so client-local date applies immediately without React hydration errors.
- **Sequential Backend -> Frontend thread execution -> Mitigation:** Running Backend first on its own worktree branch (`upgrade/propertyos-backend`), merging & pushing checkpoint, then branching Frontend (`upgrade/propertyos-frontend`) from that exact commit eliminates schema/API drift and lets Frontend run real Playwright E2E checks against the upgraded PostgreSQL backend.

## Migration Plan

1. Commit and push OpenSpec specifications, design, and task plans on `upgrade/propertyos-suite`.
2. Execute **PropertyOS Backend Upgrade** thread on worktree branch `upgrade/propertyos-backend`; validate `npm test`, `npm run test:postgres`, Neon-mode `migrate.mjs`, and migration against existing `suite-qa` data; merge into `upgrade/propertyos-suite` and push checkpoint.
3. Execute **PropertyOS Frontend Upgrade** thread on worktree branch `upgrade/propertyos-frontend` (branched from the pushed Backend checkpoint); validate `npm run build` and automated Playwright desktop (`1440x900`) + mobile (`375x812`) E2E and accessibility checks (`scripts/ui-check.mjs`); merge into `upgrade/propertyos-suite` and push checkpoint.
4. Run full integrated verification suite on `upgrade/propertyos-suite`, mark completed OpenSpec tasks `[x]`, and push final checkpoint.
