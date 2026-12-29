# Spec Delta

## Purpose
Defines the expanded maintenance work order lifecycle (description, category, optional repair cost, vendor contact, resolution date, and resolution notes), filtering and search, and the unified Overview Needs Attention operational queue.

## ADDED Requirements

### Requirement: Expanded Maintenance Work Order Lifecycle
The system SHALL persist and validate extended work order fields — `description`, `category` (`Plumbing`, `Electrical`, `HVAC`, `Appliance`, `Structural`, `Pest`, `Turn / Make-ready`, `General`), optional `cost` in integer USD cents (`null` or `0..10_000_000_000`), `vendorContact`, `resolvedAt` date, and `resolutionNotes` — alongside existing fields (`title`, `unitId`, `priority`, `status`, `assignee`, `date`).

#### Scenario: Creating and resolving a work order with repair cost and vendor details
- **WHEN** an operator creates a `High` priority `Plumbing` work order with description `"Leaking kitchen trap"`, vendor contact `"Acme Plumbing (555-0104)"`, and estimated cost `$275.50` (`27550` cents), and later marks it `Resolved` with resolution notes `"Replaced P-trap and tested"`
- **THEN** the system SHALL persist all extended fields in PostgreSQL, automatically default `resolvedAt` to the current date if not explicitly supplied when status becomes `Resolved`, and display the formatted cost (`$275.50`) and resolution date on the Maintenance view.

#### Scenario: Reopening a resolved work order clears resolution date
- **WHEN** an operator changes a `Resolved` work order back to `Open` or `In progress`
- **THEN** the system SHALL clear `resolvedAt` to `null` while preserving historical `resolutionNotes` unless edited.

#### Scenario: Filtering and searching maintenance work orders
- **WHEN** an operator filters the Maintenance view by property, status (`Open`, `In progress`, `Resolved`), priority (`High`, `Normal`, `Low`), category, or search text (matching title, description, unit, assignee, or vendor)
- **THEN** the list and summary repair spend totals SHALL update immediately to reflect only matching work orders.

### Requirement: Unified Overview Needs Attention Queue
The system SHALL compute and render a deterministic Overview "Needs Attention" queue requiring zero workflow configuration, surfacing overdue rent, missing current-month charges, leases expiring within 60 days, and open/in-progress maintenance tickets with direct 1-click drill-through actions.

#### Scenario: Surfacing all four operational item types in priority order
- **WHEN** a portfolio has (a) an overdue rent charge 12 days past due, (b) 2 active leases missing charges for the current month, (c) a lease ending in 28 days, and (d) an open `High` priority work order opened 5 days ago
- **THEN** the Overview Needs Attention queue SHALL display all four items with clear category badges, age or days-remaining context, and 1-click actions (`Record payment`, `Generate charges`, `Open lease ledger`, `Open work order`)
- **AND** operators SHALL be able to filter the queue by `All`, `Rent`, `Leases`, or `Maintenance`.

#### Scenario: Clean zero-state when no items need attention
- **WHEN** a populated portfolio has zero overdue charges, zero ungenerated current-month charges, zero leases expiring within 60 days, and zero open work orders
- **THEN** the Needs Attention panel SHALL display a clear all-caught-up confirmation state without broken tables or empty headings.
