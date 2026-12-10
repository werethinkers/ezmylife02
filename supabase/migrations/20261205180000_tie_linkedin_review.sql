-- TiE Global Summit 2026 (Indore, 13–15 Dec): attendee list with LinkedIn profile matching and an
-- admin approval queue. Page: /admin/tie-linkedin. Admins only: no one else can read or change a row.
-- One row per ticket row in the organiser's export (959), sorted A–Z by name in sort_order.

create table if not exists public.tie_attendees (
  id text primary key,                         -- TGS001… in alphabetical order
  sort_order int not null,
  source_row int,                              -- row number in the organiser's Excel export
  duplicate_of text references public.tie_attendees(id),  -- same name + email as an earlier row (a second ticket)
  name text not null,
  first_name text,
  last_name text,
  email text,
  phone text,
  company text,
  designation text,
  email_domain text,
  chapter text,
  member_type text,
  ticket text,
  city text,
  interests text,
  purchaser_name text,
  -- found by search, waiting for an admin
  candidate_url text,
  candidate_name text,
  candidate_headline text,
  candidate_location text,
  candidate_source text,
  other_candidates jsonb not null default '[]'::jsonb,   -- [{url, name, headline, location}]
  match_confidence text check (match_confidence in ('high', 'medium', 'low')),
  searched_at timestamptz,
  -- the admin's decision
  status text not null default 'pending' check (status in ('pending', 'candidate', 'approved', 'rejected', 'not_found')),
  linkedin_url text,
  notes text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists tie_attendees_sort_idx on public.tie_attendees (sort_order);
create index if not exists tie_attendees_status_idx on public.tie_attendees (status);

alter table public.tie_attendees enable row level security;

create policy "Admins read TiE attendees" on public.tie_attendees
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins update TiE attendees" on public.tie_attendees
  for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins add TiE attendees" on public.tie_attendees
  for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete TiE attendees" on public.tie_attendees
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create or replace function public.tie_attendees_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists tie_attendees_touch on public.tie_attendees;
create trigger tie_attendees_touch before update on public.tie_attendees
  for each row execute function public.tie_attendees_touch();

revoke all on public.tie_attendees from anon;
