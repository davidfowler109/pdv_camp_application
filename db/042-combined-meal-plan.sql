CREATE TABLE IF NOT EXISTS kitchen_plan (
 kind text NOT NULL CHECK(kind IN ('camp','event','visit','rental')),
 activity_id text NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 source_signature text NOT NULL,
 meals jsonb NOT NULL,
 extra_staff integer NOT NULL CHECK(extra_staff BETWEEN 0 AND 10000),
 guests integer NOT NULL CHECK(guests BETWEEN 0 AND 10000),
 recorded_by text NOT NULL,
 notes text NOT NULL,
 approved boolean NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(kind,activity_id)
);
CREATE TABLE IF NOT EXISTS kitchen_plan_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL,activity_id text NOT NULL,revision integer NOT NULL,
 snapshot jsonb NOT NULL,recorded_by text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
