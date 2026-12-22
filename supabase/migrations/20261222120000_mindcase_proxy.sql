-- mindcase-proxy (Import from LinkedIn URL / Import job posts): a 24-hour answer cache and a daily cap
-- per person. Both tables are touched only by the edge function (service role): RLS on, no policies.
-- Apply through the Supabase SQL editor (see docs/launch-plan.md, "How changes go live").

-- Answers keyed by a hash of the endpoint and its normalised params (e.g. one LinkedIn profile URL),
-- so the same import within 24 hours costs nothing. 'running' rows hold a Mindcase job id that
-- outlasted the wait, so a retry looks that job up instead of paying for a second run.
CREATE TABLE IF NOT EXISTS public.mindcase_cache (
  key text PRIMARY KEY,
  endpoint text NOT NULL,
  status text NOT NULL DEFAULT 'done' CHECK (status IN ('done', 'running')),
  job_id text,
  data jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mindcase_cache ENABLE ROW LEVEL SECURITY; -- no policies: service role only

-- One row per paid Mindcase run (cache hits are not recorded).
CREATE TABLE IF NOT EXISTS public.mindcase_calls (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mindcase_calls_user_time ON public.mindcase_calls (user_id, created_at);
ALTER TABLE public.mindcase_calls ENABLE ROW LEVEL SECURITY; -- no policies: service role only

-- Records one paid run for _user_id: true while they are within _max runs in the last 24 hours.
-- Calls for one person run one at a time, so two quick clicks can't both slip under the cap.
CREATE OR REPLACE FUNCTION public.mindcase_take_call(_user_id uuid, _endpoint text, _max integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mindcase:' || _user_id::text));
  SELECT count(*) INTO _n FROM public.mindcase_calls WHERE user_id = _user_id AND created_at > now() - interval '24 hours';
  IF _n >= _max THEN RETURN false; END IF;
  INSERT INTO public.mindcase_calls(user_id, endpoint) VALUES (_user_id, left(_endpoint, 60));
  -- Keep both tables small: cache rows and run records past their 24 hours are no longer read.
  IF random() < 0.01 THEN
    DELETE FROM public.mindcase_calls WHERE created_at < now() - interval '2 days';
    DELETE FROM public.mindcase_cache WHERE created_at < now() - interval '2 days';
  END IF;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mindcase_take_call(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mindcase_take_call(uuid, text, integer) TO service_role;
