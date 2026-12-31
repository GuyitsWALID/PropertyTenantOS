ALTER TABLE propertyos_properties
  ADD COLUMN "propertyType" text,
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN "yearBuilt" integer CHECK ("yearBuilt" BETWEEN 1 AND 9999),
  ADD COLUMN amenities text[] NOT NULL DEFAULT '{}';

ALTER TABLE propertyos_units
  ADD COLUMN "unitType" text,
  ADD COLUMN bedrooms integer CHECK (bedrooms BETWEEN 0 AND 100),
  ADD COLUMN bathrooms numeric(4,1) CHECK (bathrooms BETWEEN 0 AND 100 AND mod(bathrooms, 0.5) = 0),
  ADD COLUMN area numeric(10,2) CHECK (area > 0),
  ADD COLUMN "areaUnit" text NOT NULL DEFAULT 'ft²' CHECK ("areaUnit" IN ('m²', 'ft²')),
  ADD COLUMN floor text NOT NULL DEFAULT '';

CREATE TABLE propertyos_photos (
  owner_id text NOT NULL,
  "propertyId" uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  position integer NOT NULL CHECK (position BETWEEN 0 AND 5),
  image bytea NOT NULL,
  PRIMARY KEY (owner_id, id),
  FOREIGN KEY (owner_id, "propertyId") REFERENCES propertyos_properties (owner_id, id) ON DELETE CASCADE,
  UNIQUE (owner_id, "propertyId", position) DEFERRABLE INITIALLY DEFERRED
);
