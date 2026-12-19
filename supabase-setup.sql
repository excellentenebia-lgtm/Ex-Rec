-- =====================================================================
-- Ex-Rec: Supabase setup. Paste ALL of this into Supabase > SQL Editor > New query > Run.
-- Safe to run again later (it drops and recreates the rules).
-- =====================================================================

create table if not exists public.admins (uid uuid primary key);
alter table public.admins enable row level security;   -- nobody can read it from the app

create table if not exists public.docs (
  collection text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  owner      uuid,
  deleted    boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (collection, id)
);
create index if not exists docs_updated_idx on public.docs (updated_at);
create index if not exists docs_coll_idx on public.docs (collection, updated_at);
create index if not exists docs_owner_idx on public.docs (owner);
alter table public.docs enable row level security;
grant select, insert, update on table public.docs to authenticated;

create table if not exists public.ref_events (
  code text not null, kind text not null, vid text not null, at bigint not null,
  primary key (code, kind, vid, at)
);
alter table public.ref_events enable row level security;
grant select on table public.ref_events to authenticated;

-- ---------- helper functions (run with full rights so the rules can use them) ----------
create or replace function public.is_admin() returns boolean
language sql stable set search_path = public as $
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'exrec_role') = 'admin', false);
$;

create or replace function public.my_agent_id() returns text
language sql stable set search_path = public as $
  select id from public.docs where collection = 'agents' and owner = (select auth.uid()) and not deleted limit 1;
$$;

create or replace function public.my_agent_code() returns text
language sql stable set search_path = public as $
  select data->>'code' from public.docs
  where collection = 'agents' and owner = (select auth.uid()) and not deleted and data->>'status' = 'approved' limit 1;
$$;

create or replace function public.agent_sees_user(uid text) returns boolean
language sql stable set search_path = public as $
  select public.my_agent_code() is not null and exists (
    select 1 from public.docs u where u.collection = 'users' and u.id = uid
      and u.data->>'agentCode' = public.my_agent_code());
$$;

create or replace function public.owns_user(uid text) returns boolean
language sql stable set search_path = public as $
  select exists (select 1 from public.docs u where u.collection = 'users' and u.id = uid and u.owner = (select auth.uid()));
$$;


-- Restrict helper functions to authenticated sessions; the trigger function is not a client RPC.
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.my_agent_id() from public, anon;
revoke execute on function public.my_agent_code() from public, anon;
revoke execute on function public.agent_sees_user(text) from public, anon;
revoke execute on function public.owns_user(text) from public, anon;
grant execute on function public.my_agent_id() to authenticated;
grant execute on function public.my_agent_code() to authenticated;
grant execute on function public.agent_sees_user(text) to authenticated;
grant execute on function public.owns_user(text) to authenticated;

-- ---------- who can read ----------
drop policy if exists docs_select on public.docs;
create policy docs_select on public.docs for select to authenticated using (
  public.is_admin()
  or owner = (select auth.uid())
  or (collection = 'users'    and data->>'agentCode' = public.my_agent_code())
  or (collection = 'receipts' and public.agent_sees_user(data->>'userId'))
  or (collection in ('agentAlerts','payouts','prizeClaims') and data->>'agentId' = public.my_agent_id())
  or (collection = 'settings')
  or (collection = 'announcements' and (
        coalesce(data->>'targetUserId','all') = 'all'
        or public.owns_user(data->>'targetUserId')))
);

-- ---------- who can write ----------
drop policy if exists docs_insert on public.docs;
create policy docs_insert on public.docs for insert to authenticated with check (
  public.is_admin()
  or (owner = (select auth.uid()) and collection in ('users','userdata','receipts','agents','agentAlerts','payouts','prizeClaims'))
);

drop policy if exists docs_update on public.docs;
create policy docs_update on public.docs for update to authenticated
using (
  public.is_admin()
  or (owner = (select auth.uid()) and collection in ('users','userdata','receipts','agents','agentAlerts','payouts','prizeClaims'))
  or (collection = 'agentAlerts' and data->>'agentId' = public.my_agent_id())
)
with check (
  public.is_admin()
  or (owner = (select auth.uid()) and collection in ('users','userdata','receipts','agents','agentAlerts','payouts','prizeClaims'))
  or (collection = 'agentAlerts' and data->>'agentId' = public.my_agent_id())
);
-- (no delete policy: removing something is done by marking it deleted)

-- ---------- ref events: only through the function below; agents and admin can read ----------
drop policy if exists ev_select on public.ref_events;
create policy ev_select on public.ref_events for select to authenticated using (
  public.is_admin() or code = public.my_agent_code());

create or replace function public.log_ref_event(p_code text, p_kind text, p_vid text, p_at bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(p_code,'')) between 1 and 12 and p_kind in ('link','demo','signup','trial','paid')
     and length(coalesce(p_vid,'')) between 1 and 40 then
    insert into public.ref_events values (upper(p_code), p_kind, p_vid, p_at) on conflict do nothing;
  end if;
end $$;
revoke execute on function public.log_ref_event(text,text,text,bigint) from public;
grant execute on function public.log_ref_event(text,text,text,bigint) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------- public leaderboard data (no private details: no names of stores, no phones, no photos) ----------
create or replace function public.public_board() returns jsonb
language sql stable set search_path = public as $
  select jsonb_build_object(
    'agents', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', data->>'name', 'code', data->>'code', 'status', 'approved', 'paidOut', 0))
        from public.docs where collection = 'agents' and not deleted and data->>'status' = 'approved' and data->>'code' is not null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'agentCode', data->>'agentCode', 'parent', data->>'parent', 'email', ''))
        from public.docs where collection = 'users' and not deleted and data->>'agentCode' is not null), '[]'::jsonb),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'userId', r.data->>'userId', 'status', 'approved',
          'amount', coalesce((r.data->>'amount')::numeric, 0), 'approvedAt', nullif(r.data->>'approvedAt','')::bigint))
        from public.docs r where r.collection = 'receipts' and not r.deleted and r.data->>'status' = 'approved'
          and exists (select 1 from public.docs u where u.collection = 'users' and u.id = r.data->>'userId' and u.data->>'agentCode' is not null)), '[]'::jsonb)
  );
$$;
revoke execute on function public.public_board() from public;
grant execute on function public.public_board() to anon, authenticated;

-- ---------- the guard: stops a phone from approving itself ----------
create or replace function public.docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  adm boolean := public.is_admin();
  o jsonb; n jsonb; k text; keys text[];
  ok boolean := false;
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then
    if adm then
      new.owner := coalesce(nullif(new.data->>'_uid','')::uuid, (select auth.uid()));
    else
      new.owner := (select auth.uid());
    end if;
  else
    new.owner := old.owner;      -- ownership can never change
  end if;
  if adm then return new; end if;

  n := new.data;
  if tg_op = 'INSERT' then
    if new.collection = 'users' then
      n := (n - 'trialUsed') || jsonb_build_object('subscriptionStatus','pending_payment','subscriptionExpiry','1970-01-01T00:00:00.000Z');
      if coalesce(n->>'planName','') !~* '^(unpaid|pending)' then n := n || jsonb_build_object('planName','Unpaid / Pending Activation'); end if;
    elsif new.collection = 'receipts' then
      n := (n - 'approvedAt') || jsonb_build_object('status','pending');
    elsif new.collection = 'agents' then
      n := (n - 'code' - 'approvedAt') || jsonb_build_object('status','pending','paidOut',0);
    elsif new.collection in ('payouts','prizeClaims') then
      n := (n - 'paidAt') || jsonb_build_object('status', case when new.collection = 'payouts' then 'requested' else 'pending' end);
    end if;
  else
    o := old.data;
    if new.collection = 'users' then
      if n->>'subscriptionStatus' is not distinct from o->>'subscriptionStatus'
         and n->>'subscriptionExpiry' is not distinct from o->>'subscriptionExpiry'
         and n->>'planName' is not distinct from o->>'planName' then
        ok := true;                                           -- nothing about the plan changed
      elsif n->>'subscriptionStatus' = 'awaiting_approval' and o->>'subscriptionStatus' <> 'active'
         and n->>'subscriptionExpiry' is not distinct from o->>'subscriptionExpiry' then
        ok := true;                                           -- receipt sent, waiting for admin
      elsif n->>'subscriptionStatus' = 'expired' and n->>'subscriptionExpiry' is not distinct from o->>'subscriptionExpiry'
         and (o->>'subscriptionExpiry')::timestamptz <= now() + interval '1 minute' then
        ok := true;                                           -- plan simply ran out
      elsif n->>'subscriptionStatus' = 'active' and n->>'planName' = '7-Day Free Trial'
         and coalesce(o->>'trialUsed','false') <> 'true' and n->>'trialUsed' = 'true'
         and (n->>'subscriptionExpiry')::timestamptz <= now() + interval '7 days 2 hours' then
        ok := true;                                           -- one free trial
      end if;
      if not ok then
        n := n || jsonb_build_object('subscriptionStatus', o->'subscriptionStatus', 'subscriptionExpiry', o->'subscriptionExpiry', 'planName', o->'planName');
      end if;
      if coalesce(o->>'trialUsed','false') = 'true' then n := n || jsonb_build_object('trialUsed', true); end if;
      if o ? 'agentCode' then n := n || jsonb_build_object('agentCode', o->'agentCode'); else n := n - 'agentCode'; end if;
    else
      keys := case new.collection
        when 'receipts'    then array['status','approvedAt']
        when 'agents'      then array['status','code','paidOut','approvedAt']
        when 'payouts'     then array['status','paidAt']
        when 'prizeClaims' then array['status','paidAt']
        else array[]::text[] end;
      foreach k in array keys loop
        if o ? k then n := n || jsonb_build_object(k, o->k); else n := n - k; end if;
      end loop;
    end if;
  end if;
  new.data := n;
  return new;
end $$;

drop trigger if exists docs_guard_trg on public.docs;
create trigger docs_guard_trg before insert or update on public.docs
for each row execute function public.docs_guard();
revoke execute on function public.docs_guard() from public, anon, authenticated;

-- =====================================================================
-- LAST STEP (do this AFTER you create the admin login, see instructions):
--   insert into public.admins (uid) select id from auth.users where email = 'enebiae@gmail.com';
--   update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('exrec_role','admin') where email = 'enebiae@gmail.com';
-- =====================================================================
