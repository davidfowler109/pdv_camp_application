-- OPTIONAL fictional pilot fixtures. Never part of automatic migrations/seeding.
-- Install once in a transaction after 054, only in the private fictional pilot.
-- Existing fixture weeks are left alone: rerunning never resurrects cleaned data.
DO $$
DECLARE owner_name text; stage text; wid integer; label text; yr integer;
  n integer; rid uuid; fixture_actor jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(9054,1);
  fixture_actor := '{"kind":"demo","displayName":"Fictional cleanup fixture installation","role":"leadership"}'::jsonb;
  PERFORM set_config('pdv.audit_actor',fixture_actor::text,true);
  FOR wid,owner_name,stage,yr IN SELECT * FROM (VALUES
    (905401,'Jon','15 months / 15 meses',2025),(905402,'Jon','2 years / 2 años',2024),
    (905403,'YinDi','15 months / 15 meses',2025),(905404,'YinDi','2 years / 2 años',2024)
  ) AS fixtures(id,person,milestone,year) LOOP
    label := 'FICTIONAL CLEANUP / LIMPIEZA FICTICIA - '||owner_name||' - '||stage;
    IF EXISTS(SELECT 1 FROM camp_week WHERE id=wid) THEN
      IF NOT EXISTS(SELECT 1 FROM camp_week WHERE id=wid AND name=label AND fee_cents=0 AND ends_on=make_date(yr,6,30)) THEN
        RAISE EXCEPTION 'Cleanup fixture week ID collision';
      END IF;
      CONTINUE;
    END IF;
    IF EXISTS(SELECT 1 FROM camp_week WHERE name=label) THEN RAISE EXCEPTION 'Cleanup fixture name collision'; END IF;
    INSERT INTO camp_week(id,name,minimum_age,maximum_age,capacity,fee_cents,starts_on,ends_on)
      VALUES(wid,label,7,11,20,0,make_date(yr,6,26),make_date(yr,6,30));
    FOR n IN 1..CASE WHEN yr=2025 THEN 9 ELSE 7 END LOOP
      rid := md5('pdv-cleanup-fixture-v1-'||wid||'-'||n)::uuid;
      INSERT INTO registration(id,week_id,received_at,first_name,last_name,date_of_birth,gender_group,intake_channel,
        participation,photo_permission,notice_version,authorized_on,signer_role,signer_name,details,fee_at_registration_cents,place_status)
      VALUES(rid,wid,make_date(yr,6,1)::timestamptz,'Fictional '||owner_name||' '||n,
        CASE n WHEN 7 THEN 'HOLD - CONSERVAR' WHEN 8 THEN 'FEE BLOCK - CARGO' WHEN 9 THEN 'DEPARTURE BLOCK - SALIDA' ELSE 'Cleanup demo - Prueba' END,
        '2014-01-01','female','paper','granted','declined','fictional-cleanup-v1',make_date(yr,6,1),'guardian','Fictional guardian',
        jsonb_build_object('home','Fictional address','contact','Fictional guardian','relationship','guardian',
          'contactRoute','fictional@example.test','arrival','own','departure','own','helperRole','none','recorder','Fictional staff',
          'paperRoute','Fictional cleanup test','paperSource','Dedicated cleanup fixture','food','none','diet','none',
          'medicationAllergy','none','medication','none','accommodation','none'),CASE WHEN n=8 THEN 1500 ELSE 0 END,'confirmed');
      IF n=1 THEN
        INSERT INTO camper_insurance(registration_id,government_id,nationality,recorded_by)
          VALUES(rid,'FICTIONAL-NOT-AN-ID','Fictional test only','Fictional staff');
      END IF;
      IF n=7 THEN
        INSERT INTO camper_retention_hold(id,registration_id,category,reason,review_on,placed_by)
          VALUES(md5('pdv-cleanup-hold-v1-'||wid)::uuid,rid,'incident',
            'Fictional test hold only / Excepción ficticia de prueba',CURRENT_DATE+30,fixture_actor);
      END IF;
      IF n=9 THEN
        INSERT INTO camper_arrival(registration_id,arrival_method,recorded_by,arrived_at)
          VALUES(rid,'own','Fictional staff',make_date(yr,6,26)::timestamptz);
      END IF;
    END LOOP;
  END LOOP;
END $$;
