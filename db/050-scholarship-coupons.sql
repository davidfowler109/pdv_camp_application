CREATE TABLE IF NOT EXISTS scholarship_coupon_template (
 id uuid PRIMARY KEY, family_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 name text NOT NULL, age_group text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true,
 image bytea NOT NULL, width integer NOT NULL, height integer NOT NULL, layout jsonb NOT NULL,
 created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(family_id,version)
);
ALTER TABLE camp_week ADD COLUMN IF NOT EXISTS coupon_template_id uuid REFERENCES scholarship_coupon_template(id);
CREATE TABLE IF NOT EXISTS scholarship_coupon_package (
 id uuid PRIMARY KEY, batch_id uuid NOT NULL REFERENCES scholarship_batch(id),
 template_id uuid NOT NULL REFERENCES scholarship_coupon_template(id), fingerprint text NOT NULL,
 snapshot jsonb NOT NULL, archive bytea NOT NULL, filename text NOT NULL,
 created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(batch_id,fingerprint)
);
