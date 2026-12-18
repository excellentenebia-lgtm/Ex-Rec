-- Ex-Rec V27 Supabase setup
-- Run this entire file in Supabase Dashboard > SQL Editor.
create table if not exists public.exrec_businesses (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.exrec_businesses enable row level security;
drop policy if exists "business owner reads own record" on public.exrec_businesses;
drop policy if exists "business owner inserts own record" on public.exrec_businesses;
drop policy if exists "business owner updates own record" on public.exrec_businesses;
drop policy if exists "Ex-Rec administrator full access" on public.exrec_businesses;
create policy "business owner reads own record" on public.exrec_businesses for select to authenticated
 using (auth.uid() = user_id);
create policy "business owner inserts own record" on public.exrec_businesses for insert to authenticated
 with check (auth.uid() = user_id and lower(email) = lower(auth.jwt()->>'email'));
create policy "business owner updates own record" on public.exrec_businesses for update to authenticated
 using (auth.uid() = user_id) with check (auth.uid() = user_id and lower(email) = lower(auth.jwt()->>'email'));
create policy "Ex-Rec administrator full access" on public.exrec_businesses for all to authenticated
 using (lower(auth.jwt()->>'email') = 'enebiae@gmail.com')
 with check (lower(auth.jwt()->>'email') = 'enebiae@gmail.com');
create index if not exists exrec_businesses_email_idx on public.exrec_businesses (lower(email));


-- Ex-Rec V27: additive registration queue migration.
-- Run this in Supabase SQL Editor. It preserves exrec_businesses.
create table if not exists public.exrec_pending_registrations (
  user_id uuid primary key,
  email text not null check (char_length(email) between 3 and 320),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.exrec_pending_registrations enable row level security;
drop policy if exists "Public can submit pending registration" on public.exrec_pending_registrations;
drop policy if exists "Users can read own pending registration" on public.exrec_pending_registrations;
drop policy if exists "Administrator manages pending registrations" on public.exrec_pending_registrations;
create policy "Public can submit pending registration" on public.exrec_pending_registrations
  for insert to anon, authenticated
  with check (
    char_length(email) between 3 and 320
    and payload ? 'user'
    and jsonb_typeof(payload->'user') = 'object'
    and lower(email) = lower(payload->'user'->>'email')
    and not (payload->'user' ? 'pass')
    and not (payload->'user' ? 'password')
  );
create policy "Users can read own pending registration" on public.exrec_pending_registrations
  for select to authenticated using (auth.uid() = user_id);
create policy "Administrator manages pending registrations" on public.exrec_pending_registrations
  for all to authenticated
  using (lower(auth.jwt()->>'email') = 'enebiae@gmail.com')
  with check (lower(auth.jwt()->>'email') = 'enebiae@gmail.com');
create index if not exists exrec_pending_registrations_email_idx
  on public.exrec_pending_registrations (lower(email));
