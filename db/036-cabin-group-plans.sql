ALTER TABLE camp_week ADD COLUMN IF NOT EXISTS cabin_plan_revision integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS weekly_cabin_plan (
  week_id integer NOT NULL,
  dorm_id integer NOT NULL,
  minimum_age integer NOT NULL CHECK (minimum_age BETWEEN 7 AND 18),
  maximum_age integer CHECK (maximum_age BETWEEN minimum_age AND 18),
  gender_group text NOT NULL CHECK (gender_group IN ('female','male')),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id,dorm_id),
  FOREIGN KEY (week_id,dorm_id) REFERENCES weekly_dorm(week_id,dorm_id),
  CHECK (maximum_age IS NOT NULL OR minimum_age=18)
);
