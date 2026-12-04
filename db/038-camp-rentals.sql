CREATE TABLE IF NOT EXISTS rental_customer (
 id uuid PRIMARY KEY, revision integer NOT NULL DEFAULT 1,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 address text NOT NULL, contact text NOT NULL, phone text NOT NULL, email text NOT NULL
);
CREATE TABLE IF NOT EXISTS camp_rental (
 id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES rental_customer(id),
 revision integer NOT NULL DEFAULT 1, agreement_revision integer NOT NULL DEFAULT 1, name text NOT NULL,
 starts_at timestamp NOT NULL, ends_at timestamp NOT NULL CHECK(ends_at>starts_at),
 turnover_minutes integer NOT NULL CHECK(turnover_minutes BETWEEN 0 AND 10080),
 reserved_count integer NOT NULL CHECK(reserved_count BETWEEN 1 AND 10000),
 billable_days integer NOT NULL CHECK(billable_days BETWEEN 1 AND 366),
 rate_cents integer NOT NULL CHECK(rate_cents>=0), total_cents bigint NOT NULL CHECK(total_cents>=0),
 state text NOT NULL DEFAULT 'inquiry' CHECK(state IN ('inquiry','quoted','confirmed','completed','cancelled')),
 actual_count integer CHECK(actual_count BETWEEN 0 AND 10000),
 services text NOT NULL DEFAULT '', terms text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS rental_room_reservation (
 rental_id uuid NOT NULL REFERENCES camp_rental(id), dorm_id integer NOT NULL REFERENCES dorm(id),
 PRIMARY KEY(rental_id,dorm_id)
);
CREATE INDEX IF NOT EXISTS rental_room_dorm ON rental_room_reservation(dorm_id);
CREATE TABLE IF NOT EXISTS rental_meal (
 rental_id uuid NOT NULL REFERENCES camp_rental(id), day date NOT NULL,
 meal text NOT NULL CHECK(meal IN ('breakfast','lunch','dinner')),
 portions integer NOT NULL CHECK(portions BETWEEN 1 AND 10000),
 unit_cents integer NOT NULL CHECK(unit_cents>=0), notes text NOT NULL DEFAULT '',
 PRIMARY KEY(rental_id,day,meal)
);
CREATE TABLE IF NOT EXISTS rental_agreement (
 rental_id uuid NOT NULL REFERENCES camp_rental(id), revision integer NOT NULL,
 snapshot jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 recorded_by text NOT NULL, accepted_by text, accepted_on date,
 PRIMARY KEY(rental_id,revision)
);
CREATE TABLE IF NOT EXISTS rental_payment (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 request_id uuid NOT NULL UNIQUE, rental_id uuid NOT NULL REFERENCES camp_rental(id),
 amount_cents bigint NOT NULL CHECK(amount_cents>0), method text NOT NULL CHECK(method IN ('cash','transfer','yappy','other')),
 reference text NOT NULL DEFAULT '', paid_on date NOT NULL, recorded_by text NOT NULL,
 snapshot jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 voided_at timestamptz, voided_by text, void_reason text
);
CREATE TABLE IF NOT EXISTS rental_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, rental_id uuid REFERENCES camp_rental(id),
 customer_id uuid REFERENCES rental_customer(id), operation text NOT NULL, recorded_by text NOT NULL,
 reason text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP, detail jsonb NOT NULL
);
