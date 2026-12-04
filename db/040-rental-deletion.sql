CREATE TABLE IF NOT EXISTS rental_deletion (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('rental','customer')),
 record_id uuid NOT NULL, inquiry_request_id uuid UNIQUE,
 recorded_by text NOT NULL, reason text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(kind,record_id)
);
