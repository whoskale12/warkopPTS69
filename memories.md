# Warkop PTS 69 — Progress Memory

Updated 2026-11-16. Project: `/home/kale/Documents/ptsfixbangeetttt/warkop-pts-69---qr-table-ordering-&-cashier-system`

## Goal
Run POS locally, store data in local PostgreSQL, and mirror to Supabase.

## Architecture / commands
- React/Vite + Express/TypeScript. Run `npm run dev` from the project directory, not `/home/kale/Documents/ptsfixbangeetttt` (workspace parent).
- Scripts include `dev: tsx server.ts`, `build`, `lint`, `db:push`.
- Local DB: Drizzle + `pg`; vars `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`.
- Supabase REST mirror is in `src/db/users.ts` (`syncToExternalSupabase`), needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or aliases). Use project origin `https://qsqdmpbgefngmvrbrntj.supabase.co`, not `/rest/v1/`.
- Routes: `/api/health`, `/api/admin/supabase-status`, `/api/admin/supabase-sync` (inspect auth/logic before use).

## Changes made
- Added dotenv config in `src/db/index.ts` for `.env.local` before PostgreSQL pool creation.
- Added `import 'dotenv/config';` at top of `server.ts` and `src/db/users.ts`.
- Added `drizzle.config.ts`, npm `db:push`, manual `schema.sql` from `src/db/schema.ts`, and SQL vars in `.env.example`.
- `drizzle-kit push` stalled at “Pulling schema from database...”; applied `schema.sql` via psql.
- Six local tables verified: `users`, `pos_tables`, `pos_products`, `pos_orders`, `pos_customer_orders`, `pos_audit_logs`.
- PostgreSQL 18.7 installed on CachyOS, cluster initialized at `/var/lib/postgres/data`, service observed active; `warkop_pts_69` was reachable over TCP. localhost `pg_hba.conf` showed `trust` auth.

## Supabase status — CONFIGURED (2026-11-18)
- User supplied Supabase URL `https://qsqdmpbgefngmvrbrntj.supabase.co/rest/v1/` and publishable key in chat. **Never include key in this file or logs/responses.**
- `.env.local` now contains `SUPABASE_URL="https://qsqdmpbgefngmvrbrntj.supabase.co"` (normalized, without /rest/v1/) and `SUPABASE_PUBLISHABLE_KEY`.
- A REST GET to Supabase `pos_orders` returned HTTP 200 with a row. This proves read access only, not app write access/RLS.
- After restart, verify `/api/admin/supabase-status` returns `isConfigured:true` with normalized URL.
- Previous issue: variables were not persisted before. Now confirmed written to correct `.env.local` path.
- `persistOrderToPostgres` writes locally then attempts Supabase REST sync; sync errors can be caught/swallowed. Publishable/anon key does not bypass RLS; INSERT policies may be needed. Never expose service-role key client-side.
- Old local counts: tables 5; orders/customer_orders/audit each 1. Could be old/test rows; match IDs before attributing.

## Checkout test caveat
`POST /api/submitCheckout` expects `qrToken` (not `token`) and valid `items[].productId` from `/api/menu` / `db.products`. An earlier fake request returned 400 “Token meja QR wajib disertakan.” It was invalid, not an end-to-end sync test. Existing local rows may not backfill automatically after configuring Supabase.

## Resume checklist
1. ✅ DONE: `.env.local` now has `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Connection string (postgresql://) not needed—app uses REST API.
2. Ensure `.env.local` is loaded before modules read process.env. `import 'dotenv/config'` defaults to `.env`, not `.env.local`; `src/db/index.ts` explicitly loads `.env.local` but ESM import timing may be wrong. Consider explicit bootstrap before DB imports or Node `--env-file=.env.local`.
3. Restart only one server from project dir. `EADDRINUSE :3000` means another server is already running. Check `/api/admin/supabase-status`; require configured=true and expected sanitized URL.
4. Get real product IDs from `/api/menu`, test with correct `qrToken`, inspect response/logs.
5. Read back that exact new order ID/number from Supabase. GET 200 alone is insufficient. If REST write returns 401/403, troubleshoot RLS/key.
6. Run `npm run lint` and `npm run build` after code edits. Earlier build succeeded with benign Vite `__dirname` and bundle warnings; lint result inconclusive.

## Shell gotchas / key paths
- Shell is fish; bash `$(...)` and `$!` may fail. Use fish-safe syntax or `bash -lc '...'`.
- `npm run dev` from workspace parent gives Missing script; use project dir.
- Verify PostgreSQL active each session. Tool-started servers may stop; user can run server in their own terminal. Avoid duplicate server on port 3000.
- Initial npm install had Vite/esbuild peer conflict; `npm install --legacy-peer-deps` installed dependencies.
- Key files: `.env.local` (ignored/secrets), `server.ts`, `src/db/users.ts`, `src/db/index.ts`, `src/db/schema.ts`, `schema.sql`, `drizzle.config.ts`, `package.json`.
- App `http://localhost:3000`; Supabase status `http://localhost:3000/api/admin/supabase-status`.
- Local DB query: `PGPASSWORD=postgres psql -h 127.0.0.1 -U postgres -d warkop_pts_69 -c 'SELECT id, order_number, customer_name FROM pos_orders ORDER BY created_at DESC LIMIT 10;'` (may use trust auth).

Immediate next step: safely verify Supabase vars in `.env.local`; last confirmed missing. Fix loading/restart/status, then prove a valid test order exists remotely before claiming sync works.
