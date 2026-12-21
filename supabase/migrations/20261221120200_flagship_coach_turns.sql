-- Coaching sessions (flagship-app, coach shell): the server counts each session's turns, so a client that
-- sends only its last few messages can't get more turns than the session allows. (Dev-site bug report T19.)
-- The session id travels inside the signed ticket; rows are only touched by flagship-app (service role).
CREATE TABLE IF NOT EXISTS public.flagship_coach_sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  app text NOT NULL,
  turns integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.flagship_coach_sessions ENABLE ROW LEVEL SECURITY; -- no policies: service role only

-- Adds one turn; true while the session is within _max turns.
CREATE OR REPLACE FUNCTION public.flagship_coach_turn(_session_id text, _user_id uuid, _app text, _max integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  INSERT INTO public.flagship_coach_sessions(id, user_id, app, turns) VALUES (left(_session_id, 64), _user_id, left(_app, 100), 1)
    ON CONFLICT (id) DO UPDATE SET turns = public.flagship_coach_sessions.turns + 1
    RETURNING turns INTO _n;
  -- Sessions last 6 hours; keep the table small.
  IF random() < 0.01 THEN DELETE FROM public.flagship_coach_sessions WHERE created_at < now() - interval '2 days'; END IF;
  RETURN _n <= _max;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.flagship_coach_turn(text, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.flagship_coach_turn(text, uuid, text, integer) TO service_role;
