-- Idempotent paid runs: a client-supplied request_id lets start_tool_run reject a retried or
-- duplicated submission (same user, same request_id) instead of opening a second run that could
-- later be charged a second time. request_id is optional — callers that don't send one keep
-- behaving exactly as before.
--
-- Apply this BEFORE deploying the functions from this release: _shared/billing.ts now sends
-- _request_id, and the old two-argument start_tool_run would reject those calls.
--
-- The body below is the 20261025100000_card_promos version (promo credits, the 4-free-image cap,
-- 1-credit minimum) plus the request_id check. Execute stays revoked from PUBLIC and anon, as in
-- 20260505091313: only the service role (billing.ts) calls it.

ALTER TABLE public.tool_runs ADD COLUMN IF NOT EXISTS request_id text;

-- One row per (user, request_id) when a request_id is given; NULLs (no request_id sent) are
-- unconstrained, so existing callers are unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tool_runs_user_request
  ON public.tool_runs(user_id, request_id) WHERE request_id IS NOT NULL;

DROP FUNCTION IF EXISTS public.start_tool_run(uuid, text);

CREATE OR REPLACE FUNCTION public.start_tool_run(_uid uuid, _tool_id text, _request_id text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _credits int; _cost numeric; _free int; _paid int; _promo int; _run_id uuid; _img boolean; _capped boolean := false;
  _existing public.tool_runs%ROWTYPE;
BEGIN
  PERFORM public.ensure_wallet(_uid);

  IF _request_id IS NOT NULL THEN
    SELECT * INTO _existing FROM public.tool_runs WHERE user_id = _uid AND request_id = _request_id;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'duplicate_request', 'run_id', _existing.id, 'status', _existing.status);
    END IF;
  END IF;

  SELECT credit_cost, cost_inr, is_image INTO _credits, _cost, _img FROM public.tool_pricing WHERE tool_id = _tool_id;
  _credits := GREATEST(1, COALESCE(_credits, 1)); _cost := COALESCE(_cost, 0.30); -- no app is free
  SELECT free_balance, paid_balance INTO _free, _paid FROM public.credit_wallets WHERE user_id = _uid;
  _promo := COALESCE(public.promo_available(_uid, _tool_id), 0);
  IF COALESCE(_img, false) AND public.free_image_runs_used(_uid) >= 4 THEN
    _capped := _free > 0;
    _free := 0;
  END IF;
  IF (_free + _paid + _promo) < _credits THEN
    RETURN jsonb_build_object('ok', false, 'reason', CASE WHEN _capped THEN 'free_image_limit' ELSE 'insufficient' END,
                              'credits_required', _credits, 'balance', _free + _paid + _promo);
  END IF;

  BEGIN
    INSERT INTO public.tool_runs(user_id, tool_id, credits_quoted, cost_inr, request_id)
      VALUES (_uid, _tool_id, _credits, _cost, _request_id)
      RETURNING id INTO _run_id;
  EXCEPTION WHEN unique_violation THEN
    -- Two concurrent starts raced for the same request_id: the loser reports the winner's run as a duplicate.
    SELECT * INTO _existing FROM public.tool_runs WHERE user_id = _uid AND request_id = _request_id;
    RETURN jsonb_build_object('ok', false, 'reason', 'duplicate_request', 'run_id', _existing.id, 'status', _existing.status);
  END;

  RETURN jsonb_build_object('ok', true, 'run_id', _run_id, 'credits_required', _credits, 'cost_inr', _cost);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.start_tool_run(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_tool_run(uuid, text, text) TO service_role;

-- PostgREST caches function signatures; reload so the new three-argument form is callable at once.
NOTIFY pgrst, 'reload schema';
