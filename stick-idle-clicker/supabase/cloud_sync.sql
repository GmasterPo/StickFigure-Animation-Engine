-- Stick Dojo cloud saves: Supabase schema `shadow_stick`, table `profiles`.
--
-- Run this once in the Supabase dashboard SQL editor, then expose the schema:
--   Dashboard -> Project Settings -> API -> Exposed schemas: add "shadow_stick"
--   (or keep the ALTER ROLE line at the bottom of this file).
--
-- Each device signs in with Supabase anonymous auth, so a row is owned by one
-- auth user and Row Level Security keeps players to their own row.
-- The client upserts on `id` with:
--   id         = auth.uid()
--   save_data  = SerializedGameSave envelope from saveManager.ts
--   updated_at = payload.updatedAt as ISO timestamp

create schema if not exists shadow_stick;

create table if not exists shadow_stick.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  save_data jsonb not null,
  updated_at timestamptz not null default now()
);

grant usage on schema shadow_stick to authenticated;
grant select, insert, update on shadow_stick.profiles to authenticated;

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

-- Expose the schema to the Data API (same effect as adding it under
-- Project Settings -> API -> Exposed schemas).
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, shadow_stick';
notify pgrst, 'reload config';
