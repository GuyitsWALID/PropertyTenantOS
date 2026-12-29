# PropertyOS Frontend Thread — Context & Task List

**Assigned Thread:** `PropertyOS Frontend Upgrade`  
**Base Branch:** `upgrade/propertyos-suite` (after Backend checkpoint merge; dedicated worktree branch `upgrade/propertyos-frontend`)  
**Skills to Read & Apply (Mandatory):**
- `apple-design` (`C:\Users\walid\.agents\skills\apple-design\SKILL.md`) — fluid physical motion, instant pointer-down feedback, 1:1 pointer-drag sheets with momentum projection & rubber-banding, translucent `backdrop-filter` chrome, optical typography (size-specific tracking & leading), `prefers-reduced-motion` / `prefers-reduced-transparency` / `prefers-contrast`, and Apple's eight design principles!
- `frontend-design` (`C:\Users\walid\.agents\skills\frontend-design\SKILL.md`)
- `ponytail` (`C:\Users\walid\.agents\skills\ponytail\SKILL.md`)
- `AGENTS.md` + Next.js 16 docs (`node_modules/next/dist/docs/01-app/01-getting-started/13-fonts.md`, `10-error-handling.md`, `11-css.md`).  
**Source of Truth:**
- [OpenSpec Proposal](../../openspec/changes/propertyos-suite-upgrade/proposal.md)
- [OpenSpec Design](../../openspec/changes/propertyos-suite-upgrade/design.md)
- [OpenSpec Tasks (Groups 5–8)](../../openspec/changes/propertyos-suite-upgrade/tasks.md)
- [Dual-Basis & Exports Spec](../../openspec/changes/propertyos-suite-upgrade/specs/dual-basis-reporting-and-exports/spec.md)
- [Maintenance & Attention Queue Spec](../../openspec/changes/propertyos-suite-upgrade/specs/maintenance-lifecycle-and-attention-queue/spec.md)
- [Reformed Workspace UI/UX & Accessibility Spec](../../openspec/changes/propertyos-suite-upgrade/specs/reformed-workspace-ui-ux-and-accessibility/spec.md)
- [In-House Audit](../review/in-house.md) & [REA Market Review](../review/market.md)

## File Ownership (Frontend Only)

**Modify / Create ONLY:**
- `app/page.jsx`
- `app/layout.jsx`
- `app/error.jsx` (new)
- `app/global-error.jsx` (new)
- `app/not-found.jsx` (new)
- `app/sign-in/sign-in-form.jsx`
- `app/workspace.jsx`
- `app/components/icons.jsx` (new)
- `app/components/dialogs.jsx` (new)
- `app/components/lease-ledger.jsx` (new)
- `app/styles.css`
- `scripts/ui-check.mjs` (new Playwright desktop + mobile E2E / a11y verification script)

**Do NOT edit** database migrations (`db/`), backend modules (`lib/portfolio-db.mjs`, `lib/auth.mjs`, `lib/records.mjs`, `portfolio.mjs`, `app/actions.js`), or `docs/review/*` unless reporting a blocking contract issue back to the main thread.

## Design Direction (Apple Design Craft + Font Replacement + "Ledger & Blueprint")

- **Font Replacement (Mandatory):** Replace the legacy `Aptos` font completely with self-hosted **`Geist`** via `next/font/google` in `app/layout.jsx` (`variable: '--font-sans'`, `subsets: ['latin']`, `display: 'swap'`), applied to `<html lang="en" className={geist.variable}>` and `:root { font-family: var(--font-sans), -apple-system, BlinkMacSystemFont, system-ui, sans-serif; font-optical-sizing: auto; }`. Apply Apple-design size-specific tracking & leading: display H1 (`-0.03em`, `line-height: 1.06`), H2 (`-0.015em`, `1.2`), body (`0`, `1.5`), small 12px labels/badges (`+0.01em`), and `tabular-nums` + right alignment on all monetary columns.
- **Apple Design Fluid Craft (Mandatory):**
  - Instant pointer-down press feedback (`.button:active { transform: scale(0.97); }`, segmented control immediate press state).
  - Translucent `backdrop-filter: blur(20px) saturate(180%)` sticky header / mobile chrome with bright specular edge (`1px solid rgba(255,255,255,0.45)`) and dimming modal scrims (never stacking light translucency on light translucency).
  - Symmetric spring-driven Lease Ledger drawer (right slide on desktop, bottom sheet on mobile) with 1:1 Pointer Events drag-to-dismiss (`setPointerCapture`), rubber-banding past open boundary, and Apple's exponential momentum projection (`current + (v/1000) * 0.998 / (1 - 0.998)`), completely interruptible with zero new npm dependencies.
  - Full `@media (prefers-reduced-motion: reduce)`, `@media (prefers-reduced-transparency: reduce)`, and `@media (prefers-contrast: more)` support.
- **Palette & WCAG Contrast:**
  - Deep maritime slate sidebar `#132a3a`, blueprint steel primary `#1c5574`, warm brass ochre indicator `#f4c87e`.
  - Porcelain paper `#eef3f6`, crisp white ledgers `#ffffff`, subtle header fill `#f5f8fa`.
  - Accessible control borders `#6f8390` (`3.79:1` on `#fff`) and historical chart bars `#5589a8` (`3.67:1` on `#fff`).
  - Destructive/Overdue/Error `#8a2c1c` on `#fce4df`, Warn/Partial `#6b470c` on `#faeccb`, OK/Paid/Active `#1f5438` on `#e2f0e6`.
- **Anti-Slop Restraint:** No purple gradients, no cream/terracotta cliché, no ALL-CAPS eyebrow labels, no `→` arrow clutter, no raw Unicode nav icons (`♙`, `◇`), active-voice sentence-case copy.
- **Signature Workflow:** Seamless path from **Overview Needs Attention** -> **Dual-Basis Rent Ledger** (Obligation vs. Cash Received) -> **Chronological Lease Ledger** -> **Guided Correction Dialog** (blocking-payment links + consequence previews) -> **One-Click CSV / Printable Tenant Statement**.

## Frontend Task Checklist (OpenSpec Tasks 5.1 – 8.3)

- [ ] **5.1** Add styled `app/error.jsx`, `app/global-error.jsx`, and `app/not-found.jsx` (`F-13`).
- [ ] **5.2** Fix `/sign-in` password toggle `<label>` nesting (`"Password"` accessible name), blank signup name guard, and portfolio setup copy (`AT-07`, `AT-10`, `F-26`).
- [ ] **5.3** Implement browser-local `today` with midnight/visibility refresh, null-safe `displayName`, and `Map` lookups in `app/workspace.jsx` (`AT-05`, `F-16`, `F-22`).
- [ ] **6.1** Fix P0 Browser Back payment bug: freeze `month`/`chargeId`/`version` in modal state, close non-saving dialogs on navigation, show `$X.XX due` + charge kind, auto-fill payment amount on charge switch (`AT-01`, `F-17`).
- [ ] **6.2** Replace ALL `window.prompt()` calls with semantic `<dialog>` flows (`app/components/dialogs.jsx` — `VoidPaymentDialog`, `VoidChargeDialog` with blocking-payment links, `EndLeaseDialog` with date picker + future charge preview, `AddChargeDialog`, `DeleteDialog`), zero stray `banner`/`contentinfo` landmarks, initial focus on first control (`AC-1`, `AT-07`, `AT-08`).
- [ ] **6.3** Build `app/components/lease-ledger.jsx` (symmetric right drawer / mobile drag-to-dismiss sheet with 1:1 Pointer Events + rubber-banding + momentum projection, chronological charges/fees/credits/payments/running balance, optional voided audit trail toggle, CSV download, `@media print` Tenant Lease Statement) (`AC-2`, `AC-3`).
- [ ] **7.1** Reform Overview: coherent KPIs (`Total outstanding >= Total overdue`, exact `$X.XX` cents), 6-month chart Obligation vs. Cash Received toggle, and unified **Needs Attention** queue (`All/Rent/Leases/Maintenance`) with 1-click drill-through (`AC-2`, `AC-4`, `AT-04`).
- [ ] **7.2** Reform Rent screen: cross-browser Prev/Next + Month/Year `<select>` controls synced to URL hash (`#rent?month=...&status=...&basis=...`), dynamic primary CTA (`+ Record payment` when `missing === 0`), `+ Add charge`, Obligation vs. Cash Received Payment History toggle (with `Unit`, `Status`, cross-period badges), and Rent Roll CSV / Cash Receipts CSV / Portfolio JSON Backup export actions (`AC-2`, `AC-3`, `F-19`, `F-20`).
- [ ] **7.3** Reform Maintenance, Properties, Tenants, and Leases screens: expanded work-order fields (`description`, `category`, `cost`, `vendorContact`, `resolvedAt`, `resolutionNotes`), search + multi-facet filters + repair spend summary, Lease Ledger triggers, safe unreferenced Delete buttons, cold-start prerequisite guidance + actionable empty states (`AC-4`, `F-17`, `F-26`).
- [ ] **8.1** Replace `Aptos` font with self-hosted `Geist` (`next/font/google` in `app/layout.jsx`), and overhaul `app/styles.css` + `app/components/icons.jsx` using `apple-design`: optical sizing + size-specific tracking/leading, instant pointer-down `:active` feedback, translucent `backdrop-filter` chrome, `prefers-reduced-motion` / `prefers-reduced-transparency` / `prefers-contrast`, inline SVG nav icons, `>=3:1` borders/bars, right-aligned `tabular-nums`, consistent date formatting, `.property-grid` wrapped-row fix, structured error/info notice toast (`role="alert"`, auto-dismiss info, close `×`), print styles (`F-05`, `F-21`, `F-28`, `F-30`).
- [ ] **8.2** Fix `<=800px` and `375px` mobile layouts: flex header (zero `.brand` / `.sidebar-footer` overlap), responsive stacked card rows (`data-label`) for dense tables, `>=44px` mobile / `>=24px` desktop touch targets, omit blank `<option>` on required defaulted enums (`AT-07`, `AT-08`).
- [ ] **8.3** Create & run `scripts/ui-check.mjs` (Playwright against disposable Postgres + production `next build`/`next start`) verifying `AT-01`, `AT-04`, `AT-05`, `AT-07`, `AT-08`, self-hosted `Geist` font rendering (zero `Aptos`), and CSV exports across `1440x900` and `375x812`, zero console errors.
