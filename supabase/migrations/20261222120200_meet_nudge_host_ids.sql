-- Meet Nudge (retest B017, Dec 22 2026): a host who set up their profile on /meet-nudge never got a Nudge ID,
-- because only the guest sign-up function made one. Now every profile gets one when it is saved without it,
-- and hosts saved before this get one now. Same format as meet-nudge-signup: first name + word + 2 digits.

CREATE OR REPLACE FUNCTION public.meet_nudge_make_id(_name text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  words text[] := ARRAY['ORBIT','WAVE','SPARK','BLAZE','PEAK','FLUX','PULSE','NEXUS','GLOW','DASH','BOLT','RISE','NOVA','EDGE','LINK','SYNC','CORE','APEX','HALO','VIBE'];
  base text := upper(regexp_replace(split_part(coalesce(trim(_name), ''), ' ', 1), '[^A-Za-z]', '', 'g'));
  candidate text;
BEGIN
  IF base = '' THEN base := 'USER'; END IF;
  base := left(base, 12);
  FOR i IN 1..20 LOOP
    candidate := base || words[1 + floor(random() * array_length(words, 1))::int] || (10 + floor(random() * 90))::int::text;
    IF NOT EXISTS (SELECT 1 FROM public.meet_nudge_profiles WHERE nudge_id = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
  RETURN base || upper(to_hex((extract(epoch FROM clock_timestamp()) * 1000)::bigint));
END;
$$;

CREATE OR REPLACE FUNCTION public.meet_nudge_set_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.nudge_id IS NULL OR btrim(NEW.nudge_id) = '' THEN
    NEW.nudge_id := public.meet_nudge_make_id(NEW.name);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS meet_nudge_set_id ON public.meet_nudge_profiles;
CREATE TRIGGER meet_nudge_set_id
  BEFORE INSERT OR UPDATE ON public.meet_nudge_profiles
  FOR EACH ROW EXECUTE FUNCTION public.meet_nudge_set_id();

-- Hosts saved before this change.
UPDATE public.meet_nudge_profiles SET nudge_id = public.meet_nudge_make_id(name) WHERE nudge_id IS NULL OR btrim(nudge_id) = '';
