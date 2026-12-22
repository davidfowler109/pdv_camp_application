CREATE TABLE IF NOT EXISTS camper_retention_archive (
  id uuid PRIMARY KEY,
  week_id integer NOT NULL REFERENCES camp_week(id),
  week_end date NOT NULL,
  initials varchar(16) NOT NULL,
  age_band text NOT NULL CHECK(age_band IN ('7-11','12-17','18+','other')),
  intake_channel text NOT NULL,
  place_status text NOT NULL,
  participation text NOT NULL,
  photo_permission text,
  authorized_on date NOT NULL,
  notice_version text NOT NULL,
  signer_role text NOT NULL,
  attended boolean NOT NULL,
  departure_complete boolean NOT NULL,
  arrival_method text,
  departure_method text,
  archived_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS camper_retention_archive_week ON camper_retention_archive(week_id,week_end);

CREATE TABLE IF NOT EXISTS camper_retention_hold (
  id uuid PRIMARY KEY,
  registration_id uuid REFERENCES registration(id) ON DELETE CASCADE,
  archive_id uuid REFERENCES camper_retention_archive(id) ON DELETE CASCADE,
  category text NOT NULL CHECK(category IN ('incident','finance','media','other')),
  reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  review_on date NOT NULL,
  placed_by jsonb NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_by jsonb,
  released_at timestamptz,
  release_reason text,
  CHECK((registration_id IS NULL) <> (archive_id IS NULL))
);
CREATE INDEX IF NOT EXISTS camper_retention_hold_active ON camper_retention_hold(registration_id,archive_id) WHERE released_at IS NULL;

CREATE TABLE IF NOT EXISTS camper_cleanup_batch (
  id uuid PRIMARY KEY,
  week_id integer NOT NULL REFERENCES camp_week(id),
  as_of date NOT NULL,
  policy_version text NOT NULL,
  fingerprint text,
  summary jsonb NOT NULL,
  prepared_by jsonb NOT NULL,
  prepared_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP + interval '15 minutes',
  status text NOT NULL DEFAULT 'prepared' CHECK(status IN ('prepared','completed','stale')),
  approved_by jsonb,
  completed_at timestamptz,
  result jsonb
);

-- Aggregate counters only: no camper identifiers, initials, dates of birth or notes.
CREATE TABLE IF NOT EXISTS camper_retention_statistics (
  season integer NOT NULL,
  week_id integer NOT NULL,
  age_band text NOT NULL,
  registrations bigint NOT NULL DEFAULT 0,
  confirmed bigint NOT NULL DEFAULT 0,
  attended bigint NOT NULL DEFAULT 0,
  departures bigint NOT NULL DEFAULT 0,
  bus_arrivals bigint NOT NULL DEFAULT 0,
  bus_departures bigint NOT NULL DEFAULT 0,
  PRIMARY KEY(season,week_id,age_band)
);

CREATE OR REPLACE FUNCTION camper_retention_finance_linked(target uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM registration_payment WHERE registration_id=target)
    OR EXISTS(SELECT 1 FROM yappy_order WHERE registration_id=target)
    OR EXISTS(SELECT 1 FROM scholarship_code WHERE registration_id=target)
    OR EXISTS(SELECT 1 FROM registration r JOIN camp_week w ON w.id=r.week_id
      WHERE r.id=target AND COALESCE(r.fee_at_registration_cents,w.fee_cents,0)>0)
$$;

CREATE OR REPLACE FUNCTION camper_retention_blocked(target uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT camper_retention_finance_linked(target)
    OR EXISTS(SELECT 1 FROM camper_retention_hold WHERE registration_id=target AND released_at IS NULL)
    OR EXISTS(SELECT 1 FROM camper_arrival a LEFT JOIN camper_departure d ON d.registration_id=a.registration_id
      WHERE a.registration_id=target AND a.voided_at IS NULL
        AND (d.registration_id IS NULL OR (d.handoff_required AND d.handoff_at IS NULL)))
$$;

-- This protection survives local reapplication of migration 014's existing purge.
CREATE OR REPLACE FUNCTION protect_held_camper_form() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF camper_retention_blocked(OLD.registration_id) THEN RETURN NULL; END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS camper_form_retention_hold ON registration_signed_form;
CREATE TRIGGER camper_form_retention_hold BEFORE DELETE ON registration_signed_form
  FOR EACH ROW EXECUTE FUNCTION protect_held_camper_form();

-- Attach the established individual audit mechanism to the new business tables.
DO $$ DECLARE item text; BEGIN
  FOREACH item IN ARRAY ARRAY['camper_retention_archive','camper_retention_hold','camper_cleanup_batch'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS individual_audit_change ON public.%I',item);
    EXECUTE format('CREATE TRIGGER individual_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_individual_audit(''["id"]'')',item);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS individual_audit_change ON camper_retention_statistics;
CREATE TRIGGER individual_audit_change AFTER INSERT OR UPDATE OR DELETE ON camper_retention_statistics
  FOR EACH ROW EXECUTE FUNCTION public.record_individual_audit('["season","week_id","age_band"]');
