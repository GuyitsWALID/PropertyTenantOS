ALTER TABLE propertyos_payments ADD COLUMN "voidedReason" text NOT NULL DEFAULT '';
ALTER TABLE propertyos_charges ADD COLUMN "voidedReason" text NOT NULL DEFAULT '';
