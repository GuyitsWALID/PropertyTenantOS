# PropertyOS Backend Thread — Context & Task List

**Assigned Thread:** `PropertyOS Backend Upgrade`  
**Base Branch:** `upgrade/propertyos-suite` (dedicated worktree branch `upgrade/propertyos-backend`)  
**Source of Truth:**
- [OpenSpec Proposal](../../openspec/changes/propertyos-suite-upgrade/proposal.md)
- [OpenSpec Design](../../openspec/changes/propertyos-suite-upgrade/design.md)
- [OpenSpec Tasks (Groups 1–4)](../../openspec/changes/propertyos-suite-upgrade/tasks.md)
- [Ledger & Typed Charges Spec](../../openspec/changes/propertyos-suite-upgrade/specs/ledger-integrity-and-typed-charges/spec.md)
- [Dual-Basis & Exports Spec](../../openspec/changes/propertyos-suite-upgrade/specs/dual-basis-reporting-and-exports/spec.md)
- [Maintenance & Attention Queue Spec](../../openspec/changes/propertyos-suite-upgrade/specs/maintenance-lifecycle-and-attention-queue/spec.md)
- [Platform Reliability & Security Spec](../../openspec/changes/propertyos-suite-upgrade/specs/platform-reliability-security-and-ops/spec.md)
- [REA Market Review](../review/market.md) & [In-House Audit](../review/in-house.md)

## File Ownership (Backend Only)

**Modify / Create ONLY:**
- `db/007-suite-upgrade.sql`
- `portfolio.mjs`
- `lib/records.mjs`
- `lib/export.mjs` (new pure ESM CSV/JSON export module)
- `lib/auth.mjs`
- `lib/app-auth.js`
- `lib/portfolio-db.mjs`
- `app/actions.js`
- `app/api/auth/[...path]/route.js`
- `scripts/migrate.mjs`
- `scripts/vercel-build.mjs` (new deploy gate script)
- `vercel.json`
- `next.config.mjs`
- `.github/workflows/ci.yml`
- `portfolio.test.mjs`
- `scripts/postgres-check.mjs`

**Do NOT edit** `app/workspace.jsx`, `app/styles.css`, `app/sign-in/*`, `app/page.jsx`, `app/layout.jsx`, `app/error.jsx`, `app/global-error.jsx`, `app/not-found.jsx`, or `docs/review/*` (except keep backward-compatible exports/calls so existing `app/workspace.jsx` still compiles with `npm run build` at the Backend checkpoint!).

## Critical Contract Compatibility Check (Before Frontend Runs)

Keep `app/actions.js` and `portfolio.mjs` compatible so `npm run build` passes cleanly right after Backend completes:
- `voidPortfolioCharge(chargeIdOrLeaseId, monthOrReason, maybeReason)` -> support BOTH new 2-arg `(chargeId, reason)` AND legacy 3-arg `(leaseId, month, reason)` temporarily (or cleanly delegate both to `voidRentCharge`) so the existing `app/workspace.jsx` continues to compile and work until Frontend updates it!
- `savePortfolioRecord(collection, record, clientToday)` -> `clientToday` optional (defaults to server UTC `localDate()`); `record.version` optional on creates, required/checked on updates when provided (if an update omits `version` from legacy UI before Frontend updates, handle gracefully or check when `record.version !== undefined`, while strictly rejecting stale numeric `version` — and Frontend will ALWAYS send `record.version`!). Actually, even better: enforce `version` check whenever `existing` row exists AND `expectedVersion !== undefined` OR require `expectedVersion` in `persistRecord` when updating an existing row and pass `version` in `postgres-check.mjs`; wait — existing `app/workspace.jsx` spreads `{ ...record, ...values }`, and since `loadPortfolio` returns `version` on every record, `{ ...record, ...values }` ALREADY preserves `record.version` automatically!! That means strict optimistic locking (`expectedVersion` required on updates) works immediately with ZERO breakage!
- `payments` in `saveRecord` / `persistRecord`: accept `chargeId` directly; if omitted (legacy caller), resolve the active `Rent` charge for `(leaseId, month)` automatically.

## Backend Task Checklist (OpenSpec Tasks 1.1 – 4.3)

- [x] **1.1** Create `db/007-suite-upgrade.sql` (surrogate charge `id`, `kind`, `description`, partial unique active-rent index, payment `chargeId` backfill + FK, `version` columns, extended maintenance columns, composite indexes).
- [x] **1.2** Fix `scripts/migrate.mjs` for `PROPERTYOS_AUTH_PROVIDER=neon` + transactional separation (`AT-02`).
- [x] **1.3** Add `scripts/vercel-build.mjs` + update `vercel.json` production-only migration gate (`AT-02`).
- [x] **1.4** Harden `next.config.mjs`, `lib/auth.mjs`, `lib/app-auth.js`, `app/api/auth/[...path]/route.js` (`AT-10`).
- [x] **2.1** Upgrade `portfolio.mjs` core ledger rules (`missingRentCharges`, typed `rentRoll` + `rentRollTotals`, future-date guard, voided-history lease lock, maintenance `resolvedAt`, `formatMoney`, UTC `monthOffset`).
- [x] **2.2** Add `cashReceipts`, `portfolioSummary`, `leaseLedger`, and `attentionQueue` to `portfolio.mjs`.
- [x] **2.3** Create `lib/export.mjs` (RFC 4180 formula-safe CSV + portfolio JSON backup).
- [x] **2.4** Upgrade `lib/records.mjs` with field-specific errors, `charges`, expanded `maintenance`, `payments.chargeId`, `version`.
- [x] **3.1** Upgrade `lib/portfolio-db.mjs` (`loadPortfolio`, DAL org guard in `withPortfolioOwner`, optimistic `version` check, `charges`, `chargeId` payments, recoverable `generateRentCharges`, `voidRentCharge`, `endLease` due-date clamp, `deleteRecord`).
- [x] **3.2** Update `app/actions.js` (`savePortfolioRecord`, `deletePortfolioRecord`, `generateMonthlyRent`, `voidPortfolioPayment`, `voidPortfolioCharge`, `endPortfolioLease`).
- [x] **4.1** Expand `portfolio.test.mjs` and verify `npm test` passes 100%.
- [x] **4.2** Expand `scripts/postgres-check.mjs` (including Neon migration test + index verification) and verify `npm run test:postgres` passes against a disposable local Postgres 18 DB.
- [x] **4.3** Add `.github/workflows/ci.yml` and verify `npm run build` succeeds cleanly.
