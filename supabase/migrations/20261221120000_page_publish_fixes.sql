-- Publishing fixes for websites and cards (dev-site bug report, 21 Dec 2026).
--
-- W1  An offline page ("Take offline") that was edited was charged the full price again, and kept its
--     old expiry. ip_pay_with_credits now puts an unexpired offline page back online for free, like
--     ip_republish does, and never charges a removed page.
-- W6  A page past its expiry could not be renewed: ip_republish said ok but the public page stayed
--     hidden. ip_republish now answers 'expired', ip_pay_with_credits charges for a new year on an
--     expired page, and ip_publish_page starts a new hosting period when the old one has ended.
-- W12 Business slugs could take names that already have their own DNS records (development.ezyourlife.com
--     and others). They are reserved now. Keep this list in step with RESERVED in
--     supabase/functions/_shared/sharepage.ts.
-- W26 ip_page_hit is open to anyone; it now counts at most 30 views a minute per page.

-- ---------- ip_publish_page ----------
CREATE OR REPLACE FUNCTION public.ip_publish_page(_page_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _p public.ip_pages%ROWTYPE;
  _prod public.ip_products%ROWTYPE;
  _base text; _slug text; _n int := 1;
  _reserved text[] := ARRAY[
    'create','new','admin','api','login','my-pages',
    'www','share','app','mail','email','ftp','blog','shop','status','cdn','static','m',
    'development','dev','staging','stage','test','preview','beta','demo','docs','help','support',
    'abhijay','tracker','libertywow','libertyreview','linkdeinscraper','buildtogether','pimizzhaar','aeroiq',
    'kalyanerp','libertypdp','mailbrain','kalyan','sharkcrm','libertyvmtool','contentintelligence',
    'harshal-atika-wadrobe','thankyoudad'];
BEGIN
  SELECT * INTO _p FROM public.ip_pages WHERE id = _page_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  SELECT * INTO _prod FROM public.ip_products WHERE id = _p.product_id;
  PERFORM set_config('ip.trusted', 'on', true);
  _slug := _p.slug;
  IF _slug IS NULL THEN
    _base := public.ip_slugify(_p.title);
    IF _prod.family IN ('business','menu','profile') THEN
      _slug := _base;
      WHILE EXISTS (SELECT 1 FROM public.ip_pages WHERE slug = _slug) OR _slug = ANY(_reserved) LOOP
        _n := _n + 1; _slug := _base || '-' || _n;
      END LOOP;
    ELSE
      LOOP
        _slug := _base || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 5);
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.ip_pages WHERE slug = _slug);
      END LOOP;
    END IF;
  END IF;
  UPDATE public.ip_pages SET
    slug = _slug, status = 'published', published_content = content, published_variant_id = variant_id,
    published_at = coalesce(published_at, now()),
    -- A paid publish of a page whose time has run out starts a new hosting period.
    expires_at = CASE WHEN expires_at IS NULL OR expires_at <= now()
                      THEN now() + make_interval(days => coalesce(_prod.hosting_days, 365))
                      ELSE expires_at END
  WHERE id = _page_id;
  RETURN jsonb_build_object('ok', true, 'slug', _slug);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ip_publish_page(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ip_publish_page(uuid) TO service_role;

-- ---------- ip_republish ----------
CREATE OR REPLACE FUNCTION public.ip_republish(_page_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.ip_pages%ROWTYPE;
BEGIN
  SELECT * INTO _p FROM public.ip_pages WHERE id = _page_id FOR UPDATE;
  IF NOT FOUND OR _p.owner_id <> auth.uid() THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF _p.status NOT IN ('published','unpublished') THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_published'); END IF;
  -- Past its paid time the public page stays hidden, so saying "live again" would be wrong: renew instead.
  IF _p.expires_at IS NOT NULL AND _p.expires_at <= now() THEN RETURN jsonb_build_object('ok', false, 'reason', 'expired'); END IF;
  PERFORM set_config('ip.trusted', 'on', true);
  UPDATE public.ip_pages SET published_content = content, published_variant_id = variant_id, status = 'published' WHERE id = _page_id;
  RETURN jsonb_build_object('ok', true, 'slug', _p.slug);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ip_republish(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ip_republish(uuid) TO authenticated;

-- ---------- ip_pay_with_credits ----------
-- Same as 20261107120000_pages_in_credits_and_bulk_send.sql, plus: unexpired offline pages go back
-- online free, expired pages are charged for a new period, removed pages are never charged.
CREATE OR REPLACE FUNCTION public.ip_pay_with_credits(_uid uuid, _page_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _p public.ip_pages%ROWTYPE; _prod public.ip_products%ROWTYPE; _w public.credit_wallets%ROWTYPE;
  _need int; _use_promo int; _use_free int; _use_paid int; _pub jsonb; _order uuid; _live boolean;
BEGIN
  SELECT * INTO _p FROM public.ip_pages WHERE id = _page_id FOR UPDATE;
  IF NOT FOUND OR _p.owner_id <> _uid THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF _p.status = 'removed' THEN RETURN jsonb_build_object('ok', false, 'reason', 'unavailable'); END IF;
  _live := _p.expires_at IS NULL OR _p.expires_at > now();
  IF _p.status = 'published' AND _live THEN RETURN jsonb_build_object('ok', true, 'slug', _p.slug, 'noop', true); END IF;
  IF _p.status = 'unpublished' AND _p.slug IS NOT NULL AND _live THEN
    -- Already paid for: put it back online with the latest edits, as ip_republish does.
    PERFORM set_config('ip.trusted', 'on', true);
    UPDATE public.ip_pages SET published_content = content, published_variant_id = variant_id, status = 'published' WHERE id = _page_id;
    RETURN jsonb_build_object('ok', true, 'slug', _p.slug, 'noop', true, 'charged', 0);
  END IF;
  SELECT * INTO _prod FROM public.ip_products WHERE id = _p.product_id;
  IF NOT FOUND OR NOT _prod.is_active THEN RETURN jsonb_build_object('ok', false, 'reason', 'unavailable'); END IF;
  _need := public.ip_product_credits(_prod);
  IF _need <= 0 THEN RETURN jsonb_build_object('ok', false, 'reason', 'free'); END IF;

  PERFORM public.ensure_wallet(_uid);
  SELECT * INTO _w FROM public.credit_wallets WHERE user_id = _uid FOR UPDATE;
  IF GREATEST(0, _w.promo_balance) + _w.free_balance + _w.paid_balance < _need THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'insufficient', 'credits_required', _need,
                              'balance', GREATEST(0, _w.promo_balance) + _w.free_balance + _w.paid_balance);
  END IF;
  _use_promo := LEAST(GREATEST(0, _w.promo_balance), _need);
  _use_free := LEAST(_w.free_balance, _need - _use_promo);
  _use_paid := _need - _use_promo - _use_free;

  UPDATE public.credit_wallets
    SET promo_balance = promo_balance - _use_promo, free_balance = free_balance - _use_free,
        paid_balance = paid_balance - _use_paid, updated_at = now()
    WHERE user_id = _uid;

  INSERT INTO public.ip_orders(user_id, page_id, product_id, inr_amount, status, paid_at, credits_charged)
    VALUES (_uid, _p.id, _prod.id, _prod.price_inr, 'credits', now(), _need) RETURNING id INTO _order;

  INSERT INTO public.credit_ledger(user_id, delta, promo_delta, free_delta, paid_delta, reason, tool_id, metadata)
    VALUES (_uid, -_need, -_use_promo, -_use_free, -_use_paid, 'tool_run', 'page-' || _prod.id,
            jsonb_build_object('page_id', _p.id, 'order_id', _order, 'renewal', _p.slug IS NOT NULL));

  _pub := public.ip_publish_page(_p.id);
  IF NOT COALESCE((_pub->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'publish failed: %', COALESCE(_pub->>'reason', 'unknown'); -- rolls the charge back
  END IF;
  RETURN jsonb_build_object('ok', true, 'slug', _pub->>'slug', 'charged', _need, 'promo_used', _use_promo, 'free_used', _use_free, 'paid_used', _use_paid);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.ip_pay_with_credits(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ---------- ip_page_hit: at most 30 counted views a minute per page ----------
CREATE TABLE IF NOT EXISTS public.ip_page_hit_windows (
  slug text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, window_start)
);
ALTER TABLE public.ip_page_hit_windows ENABLE ROW LEVEL SECURITY; -- no policies: only the function below writes it

CREATE OR REPLACE FUNCTION public.ip_page_hit(_slug text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n int;
BEGIN
  IF _slug IS NULL OR length(_slug) > 80 THEN RETURN; END IF;
  INSERT INTO public.ip_page_hit_windows(slug, window_start, hits) VALUES (_slug, date_trunc('minute', now()), 1)
    ON CONFLICT (slug, window_start) DO UPDATE SET hits = public.ip_page_hit_windows.hits + 1
    RETURNING hits INTO _n;
  IF random() < 0.01 THEN DELETE FROM public.ip_page_hit_windows WHERE window_start < now() - interval '1 hour'; END IF;
  IF _n > 30 THEN RETURN; END IF;
  PERFORM set_config('ip.trusted', 'on', true);
  UPDATE public.ip_pages SET views = views + 1 WHERE slug = _slug AND status = 'published';
END;
$$;
GRANT EXECUTE ON FUNCTION public.ip_page_hit(text) TO anon, authenticated;
