ALTER TABLE camp_rental ADD COLUMN IF NOT EXISTS price_ready boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS rental_inquiry (
 rental_id uuid PRIMARY KEY REFERENCES camp_rental(id), request_id uuid NOT NULL UNIQUE,
 payload_hash text NOT NULL, original_request jsonb NOT NULL,
 published_revision integer, published_at timestamptz,
 submitted_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS rental_inquiry_access (
 token_hash text PRIMARY KEY, rental_id uuid NOT NULL REFERENCES rental_inquiry(rental_id),
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE rental_inquiry ADD COLUMN IF NOT EXISTS created_customer_id uuid REFERENCES rental_customer(id);
CREATE TABLE IF NOT EXISTS rental_inquiry_limit (
 bucket text PRIMARY KEY, attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 5), expires_at timestamptz NOT NULL
);
