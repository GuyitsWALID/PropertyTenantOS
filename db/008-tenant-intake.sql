ALTER TABLE propertyos_tenants
  ADD COLUMN "alternateName" text NOT NULL DEFAULT '',
  ADD COLUMN "alternatePhone" text NOT NULL DEFAULT '',
  ADD COLUMN "alternateEmail" text NOT NULL DEFAULT '';

ALTER TABLE propertyos_leases
  ADD COLUMN "coTenants" text NOT NULL DEFAULT '',
  ADD COLUMN occupants text NOT NULL DEFAULT '';
