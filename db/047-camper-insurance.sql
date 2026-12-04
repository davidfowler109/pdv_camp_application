-- Camper identity is separate from operational details used by cabin/kitchen/transport staff.
CREATE TABLE IF NOT EXISTS camper_insurance (
 registration_id uuid PRIMARY KEY REFERENCES registration(id) ON DELETE CASCADE,
 government_id text NOT NULL CHECK(length(trim(government_id)) BETWEEN 1 AND 80),
 nationality text NOT NULL CHECK(length(trim(nationality)) BETWEEN 1 AND 100),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 recorded_by text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Record accountability without duplicating identity numbers in general histories.
CREATE TABLE IF NOT EXISTS camper_insurance_change (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 registration_id uuid NOT NULL REFERENCES registration(id) ON DELETE CASCADE,
 revision integer NOT NULL, recorded_by text NOT NULL, reason text NOT NULL,
 fields_changed text[] NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
