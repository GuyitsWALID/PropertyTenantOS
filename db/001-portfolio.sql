CREATE TABLE propertyos_properties (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL,
  address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id)
);

CREATE TABLE propertyos_units (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  "propertyId" uuid NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, "propertyId") REFERENCES propertyos_properties (owner_id, id)
);
CREATE UNIQUE INDEX propertyos_units_name ON propertyos_units (owner_id, "propertyId", lower(name));

CREATE TABLE propertyos_tenants (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id)
);

CREATE TABLE propertyos_leases (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  "unitId" uuid NOT NULL,
  "tenantId" uuid NOT NULL,
  "start" date NOT NULL,
  "end" date NOT NULL CHECK ("end" >= "start"),
  rent bigint NOT NULL CHECK (rent BETWEEN 1 AND 10000000000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, "unitId") REFERENCES propertyos_units (owner_id, id),
  FOREIGN KEY (owner_id, "tenantId") REFERENCES propertyos_tenants (owner_id, id)
);

CREATE TABLE propertyos_payments (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  "leaseId" uuid NOT NULL,
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  date date NOT NULL,
  amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 10000000000),
  method text NOT NULL CHECK (method IN ('Bank transfer', 'Check', 'Cash', 'Card', 'Other')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, "leaseId") REFERENCES propertyos_leases (owner_id, id)
);

CREATE TABLE propertyos_maintenance (
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL,
  "unitId" uuid NOT NULL,
  priority text NOT NULL CHECK (priority IN ('Low', 'Normal', 'High')),
  status text NOT NULL CHECK (status IN ('Open', 'In progress', 'Resolved')),
  assignee text NOT NULL,
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, "unitId") REFERENCES propertyos_units (owner_id, id)
);
