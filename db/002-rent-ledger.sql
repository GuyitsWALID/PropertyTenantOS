ALTER TABLE propertyos_leases ADD COLUMN "dueDay" integer NOT NULL DEFAULT 1 CHECK ("dueDay" BETWEEN 1 AND 31);
ALTER TABLE propertyos_payments ADD COLUMN reference text NOT NULL DEFAULT '';

CREATE TABLE propertyos_charges (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "leaseId" uuid NOT NULL,
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' AND left(month, 4) <> '0000'),
  "dueDate" date NOT NULL,
  amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 10000000000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, "leaseId", month),
  FOREIGN KEY (owner_id, "leaseId") REFERENCES propertyos_leases (owner_id, id)
);

-- Preserve previously recorded payments without creating historical balances for other months.
INSERT INTO propertyos_charges (owner_id, "leaseId", month, "dueDate", amount)
SELECT DISTINCT p.owner_id, p."leaseId", p.month, greatest((p.month || '-01')::date, l."start"), l.rent
FROM propertyos_payments p
JOIN propertyos_leases l ON l.owner_id = p.owner_id AND l.id = p."leaseId";

ALTER TABLE propertyos_payments ADD CONSTRAINT propertyos_payment_charge
  FOREIGN KEY (owner_id, "leaseId", month) REFERENCES propertyos_charges (owner_id, "leaseId", month);
