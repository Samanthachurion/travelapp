-- Trips in the account, so the same trips show on every device where you sign in (sync.js).
-- Run after 20261129120000_profiles.sql. Safe to run again. Contains no keys.
-- See docs/setup-supabase-auth.md and docs/decisions.md (2026-12-10: Trips sync to the account).
--
-- What it does
--   * public.trips: one row per trip per account. data is the whole trip record as the app saves it in
--     the browser (store.js), updated is its "last changed" time in ms, deleted marks a trip deleted on
--     some device so the others remove it too. Rows go away when the account is deleted.
--   * Row Level Security: a signed-in person reads and writes only their own rows. Signed-out requests
--     (anon) get nothing at all: no grant, no policy.
--   * The database itself keeps "newer wins": an update that is not newer than the stored row is ignored,
--     so a device that was offline for a week can't overwrite this morning's changes.
--   * Limits: 100 trips per account (deleted ones don't count), 2,000 rows in all (so deletion marks stay
--     bounded), 512 KB per trip, an "updated" time at most one day in the future. If sign-ups are ever opened, these
--     limits are what keep one account from filling the project. Today only the owner has an account.
-- Sources: https://supabase.com/docs/guides/database/postgres/row-level-security
--          https://supabase.com/docs/guides/getting-started/api-keys

create table if not exists public.trips (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{1,40}$'),
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and data ->> 'id' = id                      -- the record inside is the trip the row says it is
  ),
  updated bigint not null check (updated >= 0),
  deleted boolean not null default false,
  -- A deleted trip keeps only its id in the account: its stops, notes and budget are really gone.
  constraint trips_deleted_is_empty check (not deleted or data = jsonb_build_object('id', id)),
  primary key (user_id, id)
);

-- 512 KB per trip. A typical trip is under 100 KB; a 300-stop trip with every list in store.js at its cap is about 300 KB.
-- A named constraint, dropped and added again, so running this file again always applies the current limit.
alter table public.trips drop constraint if exists trips_data_size;
alter table public.trips add constraint trips_data_size check (octet_length(data::text) <= 524288);

comment on table public.trips is 'Trip Itinerary: each account''s trips (sync.js). Owner-only by Row Level Security.';

-- 1. Row Level Security on, then grants. Policies alone don't take default grants back,
--    so revoke everything from the app roles and give back only what a signed-in person needs.
alter table public.trips enable row level security;

revoke all on table public.trips from anon, authenticated;
grant select, insert, update, delete on table public.trips to authenticated;

-- 2. Policies: one per operation, owner only. auth.uid() is null for signed-out requests, so they match nothing.
drop policy if exists "Users can view their own trips" on public.trips;
create policy "Users can view their own trips"
on public.trips for select
to authenticated
using ( (select auth.uid()) = user_id );

drop policy if exists "Users can add their own trips" on public.trips;
create policy "Users can add their own trips"
on public.trips for insert
to authenticated
with check ( (select auth.uid()) = user_id );

drop policy if exists "Users can change their own trips" on public.trips;
create policy "Users can change their own trips"
on public.trips for update
to authenticated
using ( (select auth.uid()) = user_id )
with check ( (select auth.uid()) = user_id );

drop policy if exists "Users can remove their own trips" on public.trips;
create policy "Users can remove their own trips"
on public.trips for delete
to authenticated
using ( (select auth.uid()) = user_id );

-- 3. Rules the policies can't express. Runs as the caller (not security definer), so its count sees
--    only the caller's own rows.
create or replace function public.trips_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A clock far ahead would make one device win every merge for good.
  if new.updated > (extract(epoch from now()) * 1000)::bigint + 86400000 then
    raise exception 'trip time is in the future' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    -- One insert per account at a time (held until commit), so parallel requests can't each see 199 trips
    -- and together pass the limit. Other accounts aren't slowed down.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('public.trips:' || new.user_id::text, 0));
    -- An upsert fires this for rows that already exist too; those are checked in the UPDATE branch below.
    if exists (select 1 from public.trips t where t.user_id = new.user_id and t.id = new.id) then
      return new;
    end if;
    -- Every new row, deletion marks included: at most 2,000, so marks can't grow without end.
    if (select count(*) from public.trips t where t.user_id = new.user_id) >= 2000 then
      raise exception 'too many trips in this account' using errcode = '54000';
    end if;
    -- A new live trip: at most 100 that aren't deleted. Deleted trips don't use up the limit.
    if not new.deleted
       and (select count(*) from public.trips t where t.user_id = new.user_id and not t.deleted) >= 100 then
      raise exception 'too many trips in this account' using errcode = '54000';
    end if;
    return new;
  end if;
  -- UPDATE: a row never moves to another account or another trip id.
  if new.user_id is distinct from old.user_id or new.id is distinct from old.id then
    raise exception 'a trip can''t change owner or id' using errcode = '42501';
  end if;
  -- Newer wins, decided here and not in the browser: an older or equal write is skipped (no error,
  -- the stored row stays); the device sees the newer row on its next pull.
  if new.updated <= old.updated then
    return null;
  end if;
  -- A deleted trip coming back counts as a new live trip (same lock and limit as an insert), or deleting and
  -- re-uploading trips would get around the 100.
  if old.deleted and not new.deleted then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('public.trips:' || new.user_id::text, 0));
    if (select count(*) from public.trips t where t.user_id = new.user_id and not t.deleted) >= 100 then
      raise exception 'too many trips in this account' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trips_guard on public.trips;
create trigger trips_guard
  before insert or update on public.trips
  for each row execute function public.trips_guard();

-- Only for the trigger; nobody needs to call it over the API.
revoke execute on function public.trips_guard() from public, anon, authenticated;

-- Check it (SQL Editor):
--   select user_id, id, updated, deleted, octet_length(data::text) as bytes from public.trips order by updated desc;
