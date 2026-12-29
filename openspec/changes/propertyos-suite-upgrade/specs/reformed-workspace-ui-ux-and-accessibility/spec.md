# Spec Delta

## Purpose
Defines the reformed PropertyOS user interface, navigation-safe modal state, guided correction dialogs, cross-browser period controls with URL persistence, responsive 375px-to-desktop layout craft, cold-start onboarding clarity, and WCAG 2.1/2.2 accessibility standards.

## ADDED Requirements

### Requirement: Navigation-Safe Payment and Record Dialog State
The system SHALL freeze the target rent `month` and `chargeId` inside the payment dialog state at open time and close any non-saving dialog when browser navigation changes the active section, preventing silent cross-month payment misallocation.

#### Scenario: Browser Back while Record Payment dialog is open
- **WHEN** an operator views `November 2026` on `#rent`, opens `Record payment` for a November charge, enters `$150.00`, and triggers Browser Back
- **THEN** the dialog SHALL close immediately before submission (or if kept open in any edge case, SHALL remain bound strictly to `2026-11` and its original `chargeId`)
- **AND** zero payments SHALL ever be silently posted to `2026-12` or another month.

#### Scenario: Charge selection updates default payment amount and shows due balance
- **WHEN** an operator opens `+ Record payment` from the Rent header and selects an open or partial charge
- **THEN** each charge option SHALL display `Tenant · Property / Unit · Kind · $X.XX due`
- **AND** selecting a different charge SHALL auto-fill `Amount (USD)` with that charge's remaining balance unless the operator has already entered a custom amount.

### Requirement: Guided Correction Dialogs Replacing Native Browser Prompts
The system SHALL replace all `window.prompt()` calls (`End lease`, `Void charge`, `Void payment`) with accessible `<dialog>` modals featuring date inputs, consequence previews, blocking-payment deep links, pending-submission guards, and inline `role="alert"` validation.

#### Scenario: Guided Void Charge dialog surfaces blocking payments directly
- **WHEN** an operator clicks `Void` on a charge that has an active `$500.00` payment
- **THEN** the Void Charge dialog SHALL list the exact blocking payment(s) (date, method, amount) with a direct 1-click button to open the `Void payment` dialog for each blocking payment instead of failing at a dead-end error or hiding the `Void` action silently.

#### Scenario: Guided End Lease dialog previews future voided charges
- **WHEN** an operator clicks `End lease` and selects an early end date via `<input type="date">`
- **THEN** the dialog SHALL preview the exact count and months of future unpaid charges that will be voided (and note any unpaid move-out month charge whose due date will be clamped, or block with a link if future active payments exist)
- **AND** submitting SHALL disable action buttons with a clear loading label until the server responds.

### Requirement: Cross-Browser Period Controls, Search, and URL State Persistence
The system SHALL replace `<input type="month">` with native Previous/Next month controls plus Month and Year `<select>` controls, persist active Rent parameters in the URL hash (`#rent?month=YYYY-MM&status=...&basis=...`), and provide instant search/filtering across Properties, Tenants, Leases, and Maintenance.

#### Scenario: Refreshing or sharing a filtered Rent ledger preserves state
- **WHEN** an operator navigates to `#rent?month=2026-11&status=Overdue&basis=cash` and reloads the page
- **THEN** the workspace SHALL restore month `2026-11`, status filter `Overdue`, and payment history basis `cash` automatically.

#### Scenario: Dynamic primary CTA hierarchy on Rent screen
- **WHEN** the selected month has one or more ungenerated base rent charges (`missing > 0`)
- **THEN** `Generate charges` SHALL be styled as the primary CTA and `+ Record payment` as secondary.
- **WHEN** all base rent charges are generated (`missing === 0`)
- **THEN** `+ Record payment` SHALL automatically promote to the primary CTA so an active button always leads the header hierarchy.

### Requirement: Responsive Mobile Layout and Accessible Touch Targets
The system SHALL eliminate header overlap at `<= 800px`, keep all financial and operational actions reachable without horizontal clipping at `375px`, and satisfy WCAG 2.1/2.2 contrast, touch-target, landmark, and keyboard-focus standards.

#### Scenario: Mobile 375px layout keeps header clean and all row actions reachable
- **WHEN** the workspace is rendered at `375x812` across Overview, Properties, Tenants, Leases, Rent, and Maintenance
- **THEN** `.brand` and `.sidebar-footer` SHALL NOT overlap in bounding boxes
- **AND** dense tables (`Rent ledger`, `Payment history`, `Leases`, `Maintenance`) SHALL render in a responsive stacked/card presentation (or non-clipping layout) where every balance, status badge, and row action (`Record payment`, `Ledger`, `Void`, `Edit`, `End lease`) is visible and tappable with `>= 44px` touch targets on mobile (`>= 24px` desktop).

#### Scenario: Auth form accessibility and blank-name guard
- **WHEN** `/sign-in` renders the Password field with its show/hide toggle button
- **THEN** the `<button>` SHALL NOT be nested inside `<label>`, so the password input's accessible name is strictly `"Password"`
- **AND** attempting to sign up with an empty or whitespace-only name SHALL be blocked with an inline `role="alert"` message, and `Workspace` SHALL safely handle blank/null `userName` without crashing.

#### Scenario: WCAG non-text contrast, semantic dialogs, notices, and cold-start onboarding
- **WHEN** the workspace renders forms, secondary buttons, charts, dialogs, empty states, and feedback notices
- **THEN** input borders, secondary button borders, and non-current chart bars SHALL meet `>= 3:1` contrast against their backgrounds; navigation icons SHALL use consistent inline SVGs; `<dialog>` internals SHALL NOT emit stray `banner`/`contentinfo` landmarks and SHALL focus the first interactive control on open; error notices SHALL use `role="alert"`, distinct error styling (`#843724`), and a dismiss button while info notices auto-dismiss after 5 seconds; dependent add buttons (`+ Add unit`, `+ Add lease`, `+ New work order`) SHALL guide users to missing prerequisites instead of opening dead-end empty selects; `.property-grid` SHALL have no stray left border on wrapped rows; and required defaulted `<select>` enums SHALL omit invalid blank placeholder options.

### Requirement: Self-Hosted Variable Typography and Fluid Apple-Design Interaction Craft
The system SHALL replace the legacy `Aptos` font with a self-hosted Next.js variable font (`Geist` via `next/font/google`) configured with optical sizing and size-specific tracking/leading, and SHALL implement responsive, interruptible fluid interface behaviors respecting user motion, transparency, and contrast preferences.

#### Scenario: Self-hosted variable font loads cleanly with size-specific typography
- **WHEN** any page (`/` or `/sign-in`) renders in a browser
- **THEN** the root `<html>` element SHALL apply the self-hosted `next/font/google` variable font (`--font-sans`) replacing `Aptos` with zero runtime external font requests
- **AND** display headings SHALL use negative tracking (`-0.02em` to `-0.035em`) and tight leading (`1.05`–`1.12`), body copy SHALL use comfortable `1.5` leading and neutral tracking, small metadata/labels SHALL use subtle positive tracking (`+0.01em`), and all monetary values SHALL render with `font-variant-numeric: tabular-nums`.

#### Scenario: Fluid tactile feedback, translucent depth, symmetric sheets, and accessibility media rules
- **WHEN** an operator presses primary/secondary buttons, switches segmented controls, or opens and drags the Lease Ledger drawer/sheet
- **THEN** controls SHALL provide immediate pointer-down tactile feedback (`:active` press response), drawers/sheets SHALL enter and exit along the same symmetric path with smooth spring-eased motion (and 1:1 pointer-drag dismiss with rubber-banding on sheets), sticky floating chrome SHALL use translucent `backdrop-filter` material without stacking light translucencies
- **AND** `@media (prefers-reduced-motion: reduce)`, `@media (prefers-reduced-transparency: reduce)`, and `@media (prefers-contrast: more)` SHALL gracefully switch to static/opacity transitions, opaque solid surfaces (`backdrop-filter: none`), and high-contrast defined borders.
