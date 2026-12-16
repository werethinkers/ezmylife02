-- Connected apps ("Route 2"): a customer connects their own account in another app (Notion, HubSpot,
-- Canva, ...) straight to that app maker's MCP server. No integration platform in between.
--
-- How it fits together (see docs/connected-apps.md):
--   connector_status      the apps that can be connected, and how each server signs people in (public)
--   connector_clients     Ezyourlife's own client registration at each sign-in server (service only)
--   connected_apps        one row per customer per app they connected (they can read their own)
--   connected_app_tokens  that connection's sign-in keys, sealed with AES-GCM (service only, no policy)
--   connected_app_flows   a sign-in that has started and not finished yet (service only, 15 minutes)
--   connected_app_events  what happened: consent, connect, disconnect, each tool call (they can read their own)
--
-- The browser never writes here. Every write goes through the connected-apps function (service role).
-- The AES key that seals the tokens is made inside the database and kept in Vault; only the service
-- role may read it (connected_apps_token_key()). Nothing here touches credits or the wallet.

-- The directory of apps (seeded by 20261216120100_connector_directory_seed.sql) and what the directory
-- check found out about each server. Only these server addresses can ever be connected.
CREATE TABLE IF NOT EXISTS public.connector_status (
  slug text PRIMARY KEY,
  name text,
  server_url text NOT NULL,
  categories text[] NOT NULL DEFAULT '{}',
  one_liner text,
  popular_rank int,                 -- 1 = shown first; NULL for the rest
  auth_kind text NOT NULL DEFAULT 'unchecked', -- unchecked | open | oauth_cimd | oauth_dcr | oauth_needs_registration | token | claude_only | unreachable | error
  auth_server text,
  scopes text[] NOT NULL DEFAULT '{}',
  server_name text,
  tools_count int,
  detail text,
  checked_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.connector_clients (
  auth_server text PRIMARY KEY,     -- the issuer URL
  method text NOT NULL CHECK (method IN ('cimd', 'dcr', 'preregistered')),
  client_id text NOT NULL,
  client_secret text,               -- sealed
  token_auth_method text NOT NULL DEFAULT 'none',
  redirect_uri text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.connected_apps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug text NOT NULL,
  server_url text NOT NULL,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'needs_reconnect')),
  auth_kind text NOT NULL,
  scopes text[] NOT NULL DEFAULT '{}',
  consented_at timestamptz NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  last_error text,
  UNIQUE (user_id, slug)
);

CREATE TABLE IF NOT EXISTS public.connected_app_tokens (
  connection_id uuid PRIMARY KEY REFERENCES public.connected_apps(id) ON DELETE CASCADE,
  access_token text,                -- sealed
  refresh_token text,               -- sealed
  expires_at bigint,                -- ms since epoch
  auth_server text,
  token_endpoint text,
  revocation_endpoint text,
  client_id text,
  resource text
);

CREATE TABLE IF NOT EXISTS public.connected_app_flows (
  state text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug text NOT NULL,
  code_verifier text NOT NULL,      -- sealed
  auth_server text NOT NULL,
  token_endpoint text NOT NULL,
  revocation_endpoint text,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  resource text NOT NULL,
  scopes text[] NOT NULL DEFAULT '{}',
  consented_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.connected_app_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug text NOT NULL,
  event text NOT NULL,              -- consent | connected | connect_failed | disconnected | tool_call | reconnect_needed
  tool text,
  ok boolean NOT NULL DEFAULT true,
  detail text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS connected_app_events_user_at ON public.connected_app_events (user_id, at DESC);

ALTER TABLE public.connector_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connector_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_app_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_app_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_app_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read connector status" ON public.connector_status FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Read own connected apps" ON public.connected_apps FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Read own connected app activity" ON public.connected_app_events FOR SELECT TO authenticated USING (user_id = auth.uid());
-- connector_clients, connected_app_tokens, connected_app_flows: no policy on purpose.

REVOKE ALL ON public.connector_clients, public.connected_app_tokens, public.connected_app_flows FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.connector_status, public.connected_apps, public.connected_app_events FROM anon, authenticated;
GRANT SELECT ON public.connector_status TO anon, authenticated;
GRANT SELECT ON public.connected_apps, public.connected_app_events TO authenticated;

-- The AES-256 key that seals every token above. Made here, kept in Vault, read only by the function.
SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'connected_apps_token_key',
                           'AES-GCM key for connected_app_tokens and connector_clients (connected-apps function)')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'connected_apps_token_key');

CREATE OR REPLACE FUNCTION public.connected_apps_token_key()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'connected_apps_token_key' LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.connected_apps_token_key() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.connected_apps_token_key() TO service_role;

-- The token the directory check (action "probe") must send. Same pattern as mail_brain_cron_token.
SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'connected_apps_probe_token',
                           'Bearer token for the connected-apps directory check')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'connected_apps_probe_token');

CREATE OR REPLACE FUNCTION public.connected_apps_probe_token_ok(_token text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'connected_apps_probe_token' AND decrypted_secret = _token
  );
$$;
REVOKE EXECUTE ON FUNCTION public.connected_apps_probe_token_ok(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.connected_apps_probe_token_ok(text) TO service_role;

-- Sign-ins that never finished are cleared after 15 minutes.
SELECT cron.schedule('connected-apps-clear-flows', '*/15 * * * *',
  $$DELETE FROM public.connected_app_flows WHERE created_at < now() - interval '15 minutes'$$)
WHERE NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'connected-apps-clear-flows');

NOTIFY pgrst, 'reload schema';
