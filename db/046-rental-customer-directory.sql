-- Preserve existing directory entries. New public inquiry contacts remain
-- private to their rental until staff confirm the booking.
ALTER TABLE rental_customer ADD COLUMN IF NOT EXISTS in_directory boolean NOT NULL DEFAULT true;
