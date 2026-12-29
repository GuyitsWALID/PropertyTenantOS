# Spec Delta

## Purpose
Defines the core rent ledger data model, recoverable void semantics, multi-line typed lease charges and credits, audit trail immutability, optimistic concurrency control, unreferenced record deletion, and field-level validation rules for PropertyOS.

## ADDED Requirements

### Requirement: Recoverable Rent Charge Generation After Void
The system SHALL uniquely identify each charge by a surrogate UUID while enforcing at most one active (non-voided) base `Rent` charge per owner, lease, and rent month, so voided charges remain preserved for audit without blocking future regeneration or re-issuance.

#### Scenario: Regenerating a mistakenly voided monthly rent charge
- **WHEN** an operator generates a base `Rent` charge for an active lease in month `2026-05`, voids that charge with a valid reason, and then triggers rent generation for `2026-05`
- **THEN** the system SHALL generate a new active `Rent` charge with a distinct charge ID for that lease and `2026-05`
- **AND** the previously voided charge with its timestamp and void reason SHALL remain preserved in the audit trail.

#### Scenario: Re-extending an early-ended lease restores billability
- **WHEN** an operator ends a lease early (automatically voiding future unpaid charges for `2026-06` and `2026-07`), then edits the lease end date back to `2026-12-31`, and runs rent generation for `2026-06`
- **THEN** the system SHALL create a new active `Rent` charge for `2026-06` without any uniqueness constraint failure
- **AND** the earlier `'Lease ended early'` voided charge row SHALL remain intact.

#### Scenario: Preventing duplicate active base rent charges under concurrency
- **WHEN** two concurrent charge-generation requests execute for the same owner and rent month
- **THEN** the system SHALL create at most one active base `Rent` charge per active lease-month and the concurrent second request SHALL add zero duplicates.

### Requirement: Multi-Line Typed Lease Charges and Credits
The system SHALL support typed lease charges (`Rent`, `Prorated rent`, `Late fee`, `Utility`, `Security deposit`, `Credit`, `Other`) with an optional description up to 200 characters, binding each payment to a specific billable charge ID.

#### Scenario: Adding a typed fee alongside base monthly rent
- **WHEN** an operator adds a `Late fee` charge of `$50.00` (`5000` cents) with description `"5 days past due"` to an active lease for `2026-05` that already has an active `Rent` charge of `$1,200.00`
- **THEN** both charges SHALL coexist on the lease and rent ledger for `2026-05`
- **AND** payments recorded against the `Late fee` charge ID SHALL reduce only the `Late fee` balance up to `$50.00` without altering the `$1,200.00` base rent balance.

#### Scenario: Recording a lease credit adjustment
- **WHEN** an operator creates a `Credit` charge of `$100.00` (`10000` cents) on a lease in `2026-05`
- **THEN** the system SHALL reject recording a cash payment directly against the `Credit` entry
- **AND** the lease net balance and month summary SHALL subtract active credits from gross charges (clamped at zero where over-credited for net balance display while surfacing the credit line explicitly).

#### Scenario: Preserving blocking-payment protection on charge void
- **WHEN** an operator attempts to void a charge that has one or more active (non-voided) payments linked to its charge ID
- **THEN** the system SHALL reject the void with an actionable error indicating that active payments on that charge must be voided first.

### Requirement: Manual Payment Date and Audit Trail Integrity
The system SHALL reject future-dated manual payment receipts beyond the allowed current-day window and SHALL lock lease `unitId` and `tenantId` whenever any charge or payment record (active or voided) exists for that lease.

#### Scenario: Rejecting a future-dated manual receipt
- **WHEN** an operator submits a manual payment whose receipt `date` is more than 1 calendar day after the current date
- **THEN** the system SHALL reject the payment with a clear validation message stating that manual payment dates cannot be in the future
- **AND** the charge balance and status SHALL remain unchanged.

#### Scenario: Preserving historical tenant and unit attribution on voided audit records
- **WHEN** a lease has only voided charges or voided payments (and zero active charges or payments) and an operator attempts to change the lease's `unitId` or `tenantId`
- **THEN** the system SHALL reject the edit so previously voided receipts and charges never retroactively display a different tenant or unit.

#### Scenario: Clamping unpaid move-out month due date on early lease end
- **WHEN** a lease with an unpaid active charge in `2026-11` due on `2026-11-25` is ended early on `2026-11-10`
- **THEN** the system SHALL void all active unpaid charges for months strictly after `2026-11`
- **AND** the system SHALL clamp the unpaid `2026-11` charge's `dueDate` to `2026-11-10` so no active charge has a due date past the lease end date.

### Requirement: Optimistic Concurrency Control on Record Updates
The system SHALL maintain an incrementing integer `version` on mutable records (`properties`, `units`, `tenants`, `leases`, `maintenance`) and reject stale overwrites when a record has been modified since it was loaded.

#### Scenario: Rejecting a stale concurrent edit to a work order
- **WHEN** Client A and Client B both load a work order at `version: 1`, Client A updates its status to `Resolved` (advancing `version` to `2`), and Client B then saves an assignee change with `version: 1`
- **THEN** the system SHALL reject Client B's write with a conflict error instructing the user to refresh and retry
- **AND** the work order SHALL retain Client A's `Resolved` status at `version: 2`.

### Requirement: Safe Deletion of Unreferenced Records and Field-Specific Validation
The system SHALL allow owners to delete unreferenced `properties`, `units`, `tenants`, and `maintenance` records while protecting any record referenced by dependent history, and SHALL return field-specific validation error messages on invalid input.

#### Scenario: Deleting an unreferenced property vs. one with units
- **WHEN** an owner requests deletion of a property with zero units
- **THEN** the system SHALL delete the property and return updated portfolio state.
- **WHEN** an owner requests deletion of a property that still has one or more units (or a unit with leases/work orders, or a tenant with leases)
- **THEN** the system SHALL reject the deletion with a clear explanation of the blocking linked records.

#### Scenario: Returning field-specific validation errors
- **WHEN** a client submits a tenant with an invalid email address or a lease with an invalid calendar date (`2026-02-30`)
- **THEN** the server SHALL reject the request with a message identifying the specific offending field rather than a generic catch-all error.

#### Scenario: UTC-safe month arithmetic for early years
- **WHEN** `monthOffset` computes an offset for any valid 4-digit year including years `< 100` (e.g., `0050-01-15` with offset `-1`)
- **THEN** the function SHALL return `0049-12` without JavaScript `1900 + year` coercion.
