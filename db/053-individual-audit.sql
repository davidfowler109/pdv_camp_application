-- Metadata only: no submitted answers, health details, file contents or bearer tokens.
CREATE TABLE IF NOT EXISTS individual_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_kind text NOT NULL,
  tenant_id text,
  object_id text,
  display_name text,
  staff_role text,
  table_name text NOT NULL,
  record_id text,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE'))
);
CREATE INDEX IF NOT EXISTS individual_audit_record ON individual_audit(table_name,record_id,id);
CREATE INDEX IF NOT EXISTS individual_audit_actor ON individual_audit(tenant_id,object_id,id);

CREATE OR REPLACE FUNCTION record_individual_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor jsonb := COALESCE(NULLIF(current_setting('pdv.audit_actor', true), ''), '{"kind":"database"}')::jsonb;
  record_key text;
  column_name text;
  column_value text;
  key_parts jsonb := '{}'::jsonb;
BEGIN
  -- Read only whitelisted identifiers; never serialize the row or copy a token/code.
  FOR column_name IN SELECT jsonb_array_elements_text(TG_ARGV[0]::jsonb)
  LOOP
    IF TG_OP = 'DELETE' THEN EXECUTE format('SELECT ($1).%I::text',column_name) INTO column_value USING OLD;
    ELSE EXECUTE format('SELECT ($1).%I::text',column_name) INTO column_value USING NEW;
    END IF;
    IF column_value IS NOT NULL THEN key_parts := key_parts || jsonb_build_object(column_name,column_value); END IF;
  END LOOP;
  IF key_parts ? 'id' THEN record_key := key_parts->>'id';
  ELSIF key_parts <> '{}'::jsonb THEN record_key := key_parts::text;
  END IF;
  INSERT INTO public.individual_audit(actor_kind,tenant_id,object_id,display_name,staff_role,table_name,record_id,operation)
  VALUES (actor->>'kind',actor->>'tenantId',actor->>'objectId',actor->>'displayName',actor->>'role',TG_TABLE_NAME,record_key,TG_OP);
  RETURN NULL;
END $$;

DO $$
DECLARE item record; key_columns text;
BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'individual_audit'
  LOOP
    SELECT COALESCE(jsonb_agg(column_name ORDER BY ordinal_position),'[]'::jsonb)::text
    INTO key_columns FROM information_schema.columns
    WHERE table_schema='public' AND table_name=item.tablename AND column_name IN
      ('id','week_id','dorm_id','staff_id','registration_id','application_id','event_id','visit_id','rental_id','batch_id','customer_id','season','year');
    EXECUTE format('DROP TRIGGER IF EXISTS individual_audit_change ON public.%I',item.tablename);
    EXECUTE format('CREATE TRIGGER individual_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_individual_audit(%L)',item.tablename,key_columns);
  END LOOP;
END $$;
REVOKE ALL ON individual_audit FROM PUBLIC;
REVOKE ALL ON FUNCTION record_individual_audit() FROM PUBLIC;
