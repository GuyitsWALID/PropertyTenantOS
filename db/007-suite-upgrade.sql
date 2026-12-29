-- 007-suite-upgrade.sql
-- Surrogate UUID PK + typed charges on propertyos_charges, payment chargeId FK,
-- optimistic locking versions, expanded maintenance lifecycle, and composite indexes.

-- 1. Migrate propertyos_charges to surrogate UUID PK with typed kinds & descriptions.
ALTER TABLE propertyos_charges
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN kind text NOT NULL DEFAULT 'Rent'
    CHECK (kind IN ('Rent', 'Prorated rent', 'Late fee', 'Utility', 'Security deposit', 'Credit', 'Other')),
  ADD COLUMN description text NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 200);

ALTER TABLE propertyos_payments
  DROP CONSTRAINT propertyos_payment_charge;

ALTER TABLE propertyos_charges
  DROP CONSTRAINT propertyos_charges_pkey;

ALTER TABLE propertyos_charges
  ADD PRIMARY KEY (owner_id, id);

CREATE UNIQUE INDEX propertyos_charges_active_rent
  ON propertyos_charges (owner_id, "leaseId", month)
  WHERE "voidedAt" IS NULL AND kind = 'Rent';

-- 2. Backfill propertyos_payments."chargeId" and link FK to propertyos_charges (owner_id, id).
ALTER TABLE propertyos_payments
  ADD COLUMN "chargeId" uuid;

UPDATE propertyos_payments p
SET "chargeId" = c.id
FROM propertyos_charges c
WHERE c.owner_id = p.owner_id
  AND c."leaseId" = p."leaseId"
  AND c.month = p.month;

ALTER TABLE propertyos_payments
  ALTER COLUMN "chargeId" SET NOT NULL;

ALTER TABLE propertyos_payments
  ADD CONSTRAINT propertyos_payment_charge
    FOREIGN KEY (owner_id, "chargeId") REFERENCES propertyos_charges (owner_id, id);

-- 3. Optimistic concurrency versions on mutable portfolio tables.
ALTER TABLE propertyos_properties
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE propertyos_units
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE propertyos_tenants
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE propertyos_leases
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE propertyos_maintenance
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

-- 4. Expanded maintenance work order lifecycle fields.
ALTER TABLE propertyos_maintenance
  ADD COLUMN description text NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 2000),
  ADD COLUMN category text NOT NULL DEFAULT 'General'
    CHECK (category IN ('Plumbing', 'Electrical', 'HVAC', 'Appliance', 'Structural', 'Pest', 'Turn / Make-ready', 'General')),
  ADD COLUMN cost bigint
    CHECK (cost IS NULL OR cost BETWEEN 0 AND 10000000000),
  ADD COLUMN "vendorContact" text NOT NULL DEFAULT ''
    CHECK (char_length("vendorContact") <= 200),
  ADD COLUMN "resolvedAt" date,
  ADD COLUMN "resolutionNotes" text NOT NULL DEFAULT ''
    CHECK (char_length("resolutionNotes") <= 2000);

UPDATE propertyos_maintenance
SET "resolvedAt" = date
WHERE status = 'Resolved' AND "resolvedAt" IS NULL;

-- 5. Composite owner-scoped indexes for ordered loads and ledger/queue queries.
CREATE INDEX propertyos_properties_owner_created
  ON propertyos_properties (owner_id, created_at, id);

CREATE INDEX propertyos_units_owner_created
  ON propertyos_units (owner_id, created_at, id);

CREATE INDEX propertyos_tenants_owner_created
  ON propertyos_tenants (owner_id, created_at, id);

CREATE INDEX propertyos_leases_owner_created
  ON propertyos_leases (owner_id, created_at, id);

CREATE INDEX propertyos_charges_owner_created
  ON propertyos_charges (owner_id, created_at, id);

CREATE INDEX propertyos_payments_owner_created
  ON propertyos_payments (owner_id, created_at, id);

CREATE INDEX propertyos_maintenance_owner_created
  ON propertyos_maintenance (owner_id, created_at, id);

CREATE INDEX propertyos_charges_owner_month
  ON propertyos_charges (owner_id, month);

CREATE INDEX propertyos_charges_owner_lease_month
  ON propertyos_charges (owner_id, "leaseId", month);

CREATE INDEX propertyos_payments_owner_charge
  ON propertyos_payments (owner_id, "chargeId");

CREATE INDEX propertyos_payments_owner_lease_month
  ON propertyos_payments (owner_id, "leaseId", month);

CREATE INDEX propertyos_payments_owner_date
  ON propertyos_payments (owner_id, date);

CREATE INDEX propertyos_maintenance_owner_status_priority
  ON propertyos_maintenance (owner_id, status, priority);
