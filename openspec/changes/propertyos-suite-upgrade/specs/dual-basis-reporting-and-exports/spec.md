# Spec Delta

## Purpose
Defines dual-basis financial reporting separating rent obligation month from cash receipt date, coherent Overview KPI math, browser-local date resolution, consistent 2-decimal USD currency formatting, chronological Lease Ledger timelines, and processor-agnostic CSV, printable statement, and JSON export portability.

## ADDED Requirements

### Requirement: Dual-Basis Reporting (Obligation Month vs. Cash Received Date)
The system SHALL separate rent obligation reporting (grouped by `charge.month` / `payment.month`) from cash receipts reporting (grouped by `payment.date` calendar month) across the Overview and Rent views.

#### Scenario: Cross-month receipt displays accurately on both bases
- **WHEN** a lease has a `$1,200.00` charge for `2026-05` (due `2026-05-01`) and receives a `$500.00` payment with `month: "2026-05"` and `date: "2026-06-02"`
- **THEN** the Obligation Rent Roll for `2026-05` SHALL show `$1,200.00` charged, `$500.00` collected, and `$700.00` balance (`Overdue` after May 1)
- **AND** Cash Received for `2026-05` SHALL be `$0.00`
- **AND** Cash Received for `2026-06` SHALL be `$500.00` with the payment explicitly tagged as applied to `May 2026` rent.

#### Scenario: Voiding a cross-month receipt updates both views immediately
- **WHEN** the `$500.00` payment dated `2026-06-02` applied to `2026-05` is voided with reason `"Wrong lease"`
- **THEN** `2026-05` Obligation balance SHALL return to `$1,200.00`, `2026-06` Cash Received SHALL return to `$0.00`, and the voided receipt with its reason SHALL remain visible in both Payment History and the Lease Ledger.

#### Scenario: Overview 6-month collections chart supports basis toggle
- **WHEN** an operator switches the Overview 6-month collections chart between `By rent month` and `By cash received date`
- **THEN** the bar heights and totals SHALL immediately recompute using `payment.month` or `payment.date.slice(0, 7)` respectively, excluding voided payments.

### Requirement: Coherent Overview Financial KPIs, Local Timezone Date, and 2-Decimal USD Formatting
The system SHALL compute mathematically consistent portfolio KPIs (`Total outstanding >= Total overdue`), resolve `today` in the operator's browser local timezone (refreshing across midnight/visibility changes), and render every non-whole USD value with exactly two fractional digits.

#### Scenario: Overview Outstanding KPI never contradicts Overdue subtext
- **WHEN** a portfolio has `$1,250.75` overdue in `2026-11` and `$1,250.75` charged / `$400.25` collected (`$850.50` remaining) in `2026-12`
- **THEN** the Overview Outstanding card headline SHALL display total outstanding across all months (`$2,101.25`), which is guaranteed greater than or equal to total overdue across all months, with current-month and overdue details clearly broken down.

#### Scenario: Consistent 2-decimal USD formatting across UI
- **WHEN** any currency amount with non-zero cents (such as `85050` cents) is rendered in KPIs, tables, statements, or numeric form inputs
- **THEN** the interface SHALL render `$850.50` (never `$850.5`) and numeric inputs SHALL initialize to `850.50`, with currency table cells right-aligned using `tabular-nums`.

#### Scenario: Client-local timezone prevents premature evening Overdue status
- **WHEN** the server runs in UTC (`2026-12-01T02:00:00Z`) while the operator's browser is in `America/New_York` (`2026-11-30 21:00 EST`)
- **THEN** the workspace SHALL evaluate `today` as `2026-11-30`, displaying November activity and NOT prematurely marking a `2026-11-30` charge as `Overdue`.

### Requirement: Chronological Lease Ledger View
The system SHALL provide a Lease Ledger view for any lease displaying all charges (base rent, typed fees, and credits), payments, and optional voided audit events in chronological order with a running balance.

#### Scenario: Inspecting a multi-month lease history and correction trail
- **WHEN** an operator opens the Lease Ledger for a lease with charges across `2026-05` and `2026-06`, a partial payment, a voided payment, and a late fee
- **THEN** the ledger SHALL list every entry with date, period, type/description, charge amount, payment/credit amount, running balance, and void reason (when voided rows are shown)
- **AND** SHALL provide direct actions to add a typed charge, record a payment, export CSV, or print a clean Tenant Lease Statement.

### Requirement: Processor-Agnostic CSV, Print Statement, and JSON Backup Exports
The system SHALL allow operators to export Rent Roll (CSV), Cash Receipts Register (CSV), Per-Lease Tenant Statement (CSV and print-ready layout), and Full Portfolio Backup (JSON) directly from the workspace with RFC 4180 escaping and spreadsheet formula-injection neutralization.

#### Scenario: Formula-safe CSV export reconciles to the exact cent
- **WHEN** an operator exports the Rent Roll CSV or Cash Receipts CSV containing a tenant or reference starting with `=SUM(A1:A2)`, `+cmd`, `-1+1`, or `@risk`
- **THEN** every dangerous leading formula character SHALL be neutralized (prefixed with `'`) and RFC 4180 quoted
- **AND** all monetary columns SHALL format as exact 2-decimal USD values whose sum matches the on-screen total to the exact cent.

#### Scenario: Tenant Lease Statement export with optional void audit footnotes
- **WHEN** an operator exports or prints a Lease Statement with "Include voided audit trail" toggled off versus on
- **THEN** the default tenant-facing statement SHALL show only active charges, credits, payments, and running balance
- **AND** enabling the audit toggle SHALL append or annotate voided entries with void date and reason for dispute/CPA review.
