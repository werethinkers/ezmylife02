-- Lets the Mail Brain cron job call run-mail-brain-tasks without copying the service-role key
-- anywhere. A random token is made inside the database and kept in Vault; the cron job sends it,
-- and the function asks mail_brain_cron_token_ok() whether it matches. Only the service role
-- (the function) may call the check. Applied to the live database on 2026-12-07.

SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'mail_brain_cron_token',
                           'Bearer token the mail-brain-run-tasks cron job sends to run-mail-brain-tasks')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'mail_brain_cron_token');

CREATE OR REPLACE FUNCTION public.mail_brain_cron_token_ok(_token text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'mail_brain_cron_token' AND decrypted_secret = _token
  );
$$;
REVOKE EXECUTE ON FUNCTION public.mail_brain_cron_token_ok(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mail_brain_cron_token_ok(text) TO service_role;

SELECT cron.alter_job(
  (SELECT jobid FROM cron.job WHERE jobname = 'mail-brain-run-tasks'),
  command := $cmd$
  SELECT net.http_post(
    url := 'https://cmwnjexfpcfpoeyemxhb.supabase.co/functions/v1/run-mail-brain-tasks',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'mail_brain_cron_token')
    ),
    body := '{}'::jsonb
  );
  $cmd$
)
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'mail-brain-run-tasks');

NOTIFY pgrst, 'reload schema';
