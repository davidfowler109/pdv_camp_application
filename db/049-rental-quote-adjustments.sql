ALTER TABLE rental_meal ADD COLUMN IF NOT EXISTS charge_kind text NOT NULL DEFAULT 'included' CHECK(charge_kind IN ('included','extra'));
-- Dates here are dates charges were added, not assumed dates/meals of attendance.
ALTER TABLE camp_rental ADD COLUMN IF NOT EXISTS day_passes jsonb NOT NULL DEFAULT '[]';
