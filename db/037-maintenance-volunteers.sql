ALTER TABLE staff_member DROP CONSTRAINT staff_member_skills_check;
ALTER TABLE staff_member ADD CONSTRAINT staff_member_skills_check
  CHECK (skills <@ ARRAY['guide','equipante','health','kitchen','program','maintenance']::text[]);
