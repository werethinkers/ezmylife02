-- Individual tokens for TiE members: each attendee gets a unique short code
-- that both grants tie_viewer access AND identifies them.

create table public.tie_member_tokens (
  id uuid primary key default gen_random_uuid(),
  attendee_id text not null references public.tie_attendees(id) on delete cascade,
  token text not null unique,
  claimed_by uuid references auth.users(id),
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_tie_member_tokens_token on public.tie_member_tokens(token);

alter table public.tie_member_tokens enable row level security;

create policy "admin_full_access_tie_tokens"
  on public.tie_member_tokens for all
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "viewer_own_token"
  on public.tie_member_tokens for select
  using (claimed_by = auth.uid());

-- Claim a member token: validates token, grants tie_viewer, links the user to the attendee
create or replace function public.tie_claim_member_token(_token text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  _user_id uuid;
  _tok     record;
begin
  _user_id := auth.uid();
  if _user_id is null then return 'not_authenticated'; end if;

  if has_role(_user_id, 'admin') then return 'already_admin'; end if;

  select * into _tok from tie_member_tokens where token = upper(trim(_token));
  if not found then return 'invalid_token'; end if;

  if _tok.claimed_by is not null and _tok.claimed_by <> _user_id then
    return 'token_already_claimed';
  end if;

  insert into user_roles (user_id, role)
  values (_user_id, 'tie_viewer')
  on conflict do nothing;

  update tie_member_tokens
  set claimed_by = _user_id, claimed_at = now()
  where id = _tok.id and (claimed_by is null or claimed_by = _user_id);

  return 'granted';
end;
$$;

-- Generate tokens for all attendees who don't have one yet
-- Token format: TIE-XXXX (4 uppercase alphanumeric)
create or replace function public.tie_generate_missing_tokens()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  _count int := 0;
  _att   record;
  _token text;
  _tries int;
begin
  for _att in
    select a.id from tie_attendees a
    where not exists (select 1 from tie_member_tokens t where t.attendee_id = a.id)
  loop
    _tries := 0;
    loop
      _token := 'TIE-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
      _tries := _tries + 1;
      begin
        insert into tie_member_tokens (attendee_id, token) values (_att.id, _token);
        _count := _count + 1;
        exit;
      exception when unique_violation then
        if _tries > 10 then raise exception 'Could not generate unique token after 10 tries'; end if;
      end;
    end loop;
  end loop;
  return _count;
end;
$$;
