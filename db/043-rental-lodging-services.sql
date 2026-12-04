ALTER TABLE camp_rental ADD COLUMN IF NOT EXISTS lodging jsonb;
ALTER TABLE camp_rental ADD COLUMN IF NOT EXISTS service_choices jsonb;
