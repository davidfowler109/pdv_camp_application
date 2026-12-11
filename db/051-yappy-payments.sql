CREATE TABLE IF NOT EXISTS yappy_order (
 id varchar(15) PRIMARY KEY CHECK(id ~ '^[A-Z0-9]{15}$'),
 request_id uuid NOT NULL UNIQUE,
 registration_id uuid NOT NULL REFERENCES registration(id),
 environment text NOT NULL CHECK(environment IN ('simulation','test','live')),
 domain text NOT NULL, amount_cents integer NOT NULL CHECK(amount_cents BETWEEN 1 AND 100000000),
 state text NOT NULL CHECK(state IN ('creating','pending','unknown','executed','rejected','cancelled','expired','review')),
 created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 ledger_payment_id uuid UNIQUE REFERENCES registration_payment(id)
);
CREATE INDEX IF NOT EXISTS yappy_order_registration ON yappy_order(registration_id,created_at DESC);
