CREATE TABLE IF NOT EXISTS rental_email_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 revision integer NOT NULL DEFAULT 1,
 catalog_url text NOT NULL,
 inquiry_url text NOT NULL,
 recorded_by text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS rental_email_settings_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 revision integer NOT NULL,catalog_url text NOT NULL,inquiry_url text NOT NULL,
 recorded_by text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
