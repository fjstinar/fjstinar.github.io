-- Run in Supabase: SQL Editor → New query → paste → Run
-- Then: Database → Replication → enable Realtime for shared_timeline_entries

create table if not exists public.shared_timeline_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null check (entry_date >= '2026-06-20'),
  title text not null check (char_length(title) <= 120),
  body text not null check (char_length(body) <= 2000),
  author text not null check (author in ('E', 'F')),
  created_at timestamptz not null default now()
);

create index if not exists shared_timeline_entries_entry_date_idx
  on public.shared_timeline_entries (entry_date);

grant usage on schema public to anon, authenticated;
grant select, insert on table public.shared_timeline_entries to anon, authenticated;

alter table public.shared_timeline_entries enable row level security;

drop policy if exists "shared_timeline_select" on public.shared_timeline_entries;
create policy "shared_timeline_select"
  on public.shared_timeline_entries
  for select
  to anon, authenticated
  using (true);

drop policy if exists "shared_timeline_insert" on public.shared_timeline_entries;
create policy "shared_timeline_insert"
  on public.shared_timeline_entries
  for insert
  to anon, authenticated
  with check (
    author in ('E', 'F')
    and entry_date >= '2026-06-20'
    and char_length(title) <= 120
    and char_length(body) <= 2000
  );