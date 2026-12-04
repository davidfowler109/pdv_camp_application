ALTER TABLE rental_email_settings ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';
ALTER TABLE rental_email_settings_history ADD COLUMN IF NOT EXISTS logo_url text NOT NULL DEFAULT '';
