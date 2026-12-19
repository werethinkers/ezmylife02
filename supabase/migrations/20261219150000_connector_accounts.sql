-- Apps a customer connected to Ezyourlife through the `connectors` edge function
-- (Notion, Instagram, Facebook, LinkedIn, Zoho, HubSpot, Shopify, WhatsApp Business).
-- Google, Dropbox and OneDrive sign in inside the browser and are not stored here.
-- Tokens are only readable by the service role (the edge function); the person can see and delete their own rows.

create table if not exists public.connector_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  account_label text,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- Short-lived state for the sign-in popup (CSRF protection), cleared when used.
create table if not exists public.connector_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  origin text not null,
  verifier text,
  created_at timestamptz not null default now()
);

alter table public.connector_accounts enable row level security;
alter table public.connector_oauth_states enable row level security;

-- People see which apps they connected (never the tokens: the app reads through a view).
create or replace view public.my_connector_accounts with (security_invoker = true) as
  select id, provider, account_label, expires_at, created_at from public.connector_accounts where user_id = auth.uid();

drop policy if exists "own connector rows" on public.connector_accounts;
create policy "own connector rows" on public.connector_accounts for select using (user_id = auth.uid());
drop policy if exists "delete own connector rows" on public.connector_accounts;
create policy "delete own connector rows" on public.connector_accounts for delete using (user_id = auth.uid());

revoke all on public.connector_accounts from anon, authenticated;
grant select (id, provider, account_label, expires_at, created_at, user_id) on public.connector_accounts to authenticated;
grant delete on public.connector_accounts to authenticated;
grant select on public.my_connector_accounts to authenticated;
revoke all on public.connector_oauth_states from anon, authenticated;
