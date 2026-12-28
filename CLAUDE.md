# Shadow Stick — Repository & Supabase Rules

This repository shares a consolidated Supabase project with another game (**Shell and Shadow**). Strict schema isolation is mandatory so game data never collides.

## Supabase Database Rules
- **Target Schema:** Always use the `shadow_stick` schema for all database queries, migrations, and RPC calls.
- **Client Queries:** Every Supabase query in this codebase **must** explicitly chain `.schema('shadow_stick')` before `.from(...)` (or set `db: { schema: 'shadow_stick' }` in `createClient` options).
  - ✅ Correct: `supabase.schema('shadow_stick').from('profiles').select('*')`
  - ❌ Forbidden: `supabase.from('profiles').select('*')` (defaults to `public`, which belongs to *Shell and Shadow*).
- **SQL & Migrations:** Prefix all new tables, views, functions, and RLS policies with `shadow_stick.` (e.g., `CREATE TABLE shadow_stick.scores (...)`). Never create, alter, or drop tables in the `public` schema.
- **Shared Authentication (`auth.users`):** Authentication is shared across games via `auth.users`. Link player rows to `auth.users(id)` inside `shadow_stick` tables, and handle first-time login profile creation (`upsert` or `insert`) gracefully since existing studio players may already have an `auth.users` account without a `shadow_stick.profiles` row.
- **Environment Secrets:** Use `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or publishable key) from environment variables/secrets. Never hardcode keys in source files, and do not add a separate Supabase keep-alive GitHub Action to this repo (keep-alive is handled centrally).

## Git Push Policy
- **Hold pushes by default:** Commit work locally as it is finished, but do not push to `main` (or any remote branch) until the user explicitly says to deploy or push the commits.
- **Pending-commit cap:** Track unpushed commits with `git log --oneline FETCH_HEAD..HEAD` after `git fetch`. When the pending count reaches **10**, push to `main` without waiting for a deploy request, then tell the user that the cap was reached and the commits were pushed.
- **Never push by surprise:** Do not treat an ordinary request to commit as permission to push. Pushing needs either an explicit deploy/push instruction or the 10-commit cap.
