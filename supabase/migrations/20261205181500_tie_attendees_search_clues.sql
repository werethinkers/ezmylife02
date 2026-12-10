-- TiE LinkedIn check: the clues each search uses (name variants, company from billing and email
-- domain, chapter location, queries to try), and whether someone else booked the ticket.
alter table public.tie_attendees add column if not exists search_clues jsonb;
alter table public.tie_attendees add column if not exists booked_by_other boolean not null default false;
