-- TiE viewer access: a lightweight role + access-code system so TiE members can view the
-- attendee/LinkedIn page at /admin/tie-linkedin without getting any other admin privileges.
--
-- Flow: visitor signs in → enters a shared access code → tie_claim_access() verifies it and
-- grants the tie_viewer role → the new RLS policy lets them SELECT from tie_attendees.
-- Admins keep full read/write; tie_viewer is read-only.

-- 1. Add the new role value
alter type public.app_role add value if not exists 'tie_viewer';

-- 2. Access-code table (admin-only; small, just a few rows)
create table if not exists public.tie_access_codes (
  code text primary key,
  label text not null default '',          -- e.g. "TGS 2026 general access"
  expires_at timestamptz,                  -- null = never expires
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.tie_access_codes enable row level security;

create policy "Admins manage TiE access codes"
  on public.tie_access_codes for all
  to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Seed a default code (Vijay can share this with TiE members)
insert into public.tie_access_codes (code, label)
values ('TGS2026', 'TiE Global Summit 2026 general access')
on conflict do nothing;

-- 3. RPC: verify code and grant tie_viewer role to the caller
create or replace function public.tie_claim_access(_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Not signed in');
  end if;

  -- Already an admin? No need.
  if public.has_role(v_uid, 'admin') then
    return jsonb_build_object('ok', true, 'role', 'admin');
  end if;

  -- Already a tie_viewer?
  if public.has_role(v_uid, 'tie_viewer') then
    return jsonb_build_object('ok', true, 'role', 'tie_viewer');
  end if;

  -- Verify the code
  if not exists (
    select 1 from public.tie_access_codes
    where code = _code
      and active = true
      and (expires_at is null or expires_at > now())
  ) then
    return jsonb_build_object('ok', false, 'error', 'Invalid or expired access code');
  end if;

  -- Grant the role
  insert into public.user_roles (user_id, role)
  values (v_uid, 'tie_viewer')
  on conflict (user_id, role) do nothing;

  return jsonb_build_object('ok', true, 'role', 'tie_viewer');
end;
$$;

-- 4. Quick check: does this user have TiE page access (admin OR tie_viewer)?
create or replace function public.has_tie_access(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id
      and role in ('admin', 'tie_viewer')
  )
$$;

-- 5. Read-only RLS policy for tie_viewer on tie_attendees
create policy "TiE viewers read attendees"
  on public.tie_attendees
  for select to authenticated
  using (public.has_role(auth.uid(), 'tie_viewer'));

-- Done. tie_viewer can SELECT but NOT insert/update/delete — the existing admin-only
-- policies cover those operations and nothing here adds write access for tie_viewer.
