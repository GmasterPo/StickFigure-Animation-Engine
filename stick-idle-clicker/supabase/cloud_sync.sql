-- Shadow Stick cloud saves: Supabase schema `shadow_stick`, table `profiles`.
--
-- Matches the live project schema:
--   shadow_stick.profiles (
--     id         uuid primary key references auth.users (id),
--     username   text,
--     save_data  jsonb not null,
--     updated_at timestamptz not null default now()
--   )
--
-- Safe to run again: creates the schema/table if missing, adds the columns if
-- an older shadow_stick.profiles table exists, and replaces the own-row
-- SELECT / INSERT / UPDATE / DELETE policies. It never creates, alters, or
-- drops anything in `public` (that schema belongs to the other game sharing
-- this Supabase project).
--
-- Each device signs in with Supabase anonymous auth, so a row is owned by one
-- auth user and Row Level Security keeps players to their own row.
-- The client upserts on `id` with:
--   id         = auth.uid()
--   save_data  = SerializedGameSave envelope from saveManager.ts
--   updated_at = payload.updatedAt as ISO timestamp
-- `username` is optional and left for display names later.
--
-- After running this, make sure `shadow_stick` is exposed to the Data API:
--   Dashboard -> Project Settings -> API -> Exposed schemas: add "shadow_stick"
--   (or keep the ALTER ROLE line at the bottom of this file).

create schema if not exists shadow_stick;

create table if not exists shadow_stick.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  save_data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Bring an existing shadow_stick.profiles table up to the live shape.
alter table shadow_stick.profiles add column if not exists username text;
alter table shadow_stick.profiles add column if not exists save_data jsonb;
alter table shadow_stick.profiles add column if not exists updated_at timestamptz not null default now();

grant usage on schema shadow_stick to authenticated;
grant select, insert, update, delete on shadow_stick.profiles to authenticated;

alter table shadow_stick.profiles enable row level security;

drop policy if exists "Players read own profile" on shadow_stick.profiles;
create policy "Players read own profile"
  on shadow_stick.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Players insert own profile" on shadow_stick.profiles;
create policy "Players insert own profile"
  on shadow_stick.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Players update own profile" on shadow_stick.profiles;
create policy "Players update own profile"
  on shadow_stick.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "Players delete own profile" on shadow_stick.profiles;
create policy "Players delete own profile"
  on shadow_stick.profiles for delete to authenticated
  using ((select auth.uid()) = id);

-- Expose the schema to the Data API (same effect as adding it under
-- Project Settings -> API -> Exposed schemas). `public` stays exposed because
-- the other game in this shared project uses it; this file does not touch any
-- table in `public`.
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, shadow_stick';
notify pgrst, 'reload config';
