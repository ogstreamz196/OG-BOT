-- OG B0T's backup (the Boss, 2026-12-04: options A + C). Applied to the hub on 2026-12-04 as the
-- migrations og_bot_mt5_flood_spread, og_bot_backup_mirror and og_bot_backup_r2_nightly. Kept here as the
-- record; re-running it is safe (everything is IF NOT EXISTS / CREATE OR REPLACE).

-- The hub's og_bot.mt5_trades had fallen behind OG B0T by two columns.
alter table og_bot.mt5_trades add column if not exists flood boolean not null default false;
alter table og_bot.mt5_trades add column if not exists spread_at_entry numeric;

-- A: the live copy. Plain copies of OG B0T's tables in og_bot_backup: no foreign keys, no triggers (so
-- nothing fires: no coin bonuses, no alerts), never deleted from. Each table is made on its first rows
-- (LIKE og_bot.<table> plus its primary key), and a column OG B0T adds later is added here from its value.
create schema if not exists og_bot_backup;
revoke all on schema og_bot_backup from public, anon, authenticated;
grant usage on schema og_bot_backup to service_role;

create table if not exists og_bot_backup._status (
  table_name text primary key,
  rows_copied bigint not null default 0,
  last_copied_at timestamptz not null default now(),
  last_error text
);
alter table og_bot_backup._status enable row level security;

-- public.og_bot_backup_upsert(p_table text, p_rows jsonb) returns integer   (OG B0T's server calls it)
-- public.og_bot_backup_page(p_table text, p_offset integer, p_limit integer) returns jsonb   (nightly R2 copy)
-- public.og_bot_backup_tables() returns table (table_name text, approx_rows bigint)
-- public.og_bot_backup_cron_ok(p_key text) returns boolean   (checks the vault secret og_backup_cron_key)
-- public.og_bot_backup_note(p_name text, p_error text)   (the nightly run's status, row "_r2" in _status)
-- All security definer, search_path '', execute for service_role only. Their bodies are in the hub
-- (pg_get_functiondef); see SUB-APPS/hub/backup.md.

-- C: the nightly copy to Cloudflare R2, in steps each minute from 03:17 UTC, by the edge function og-bot-backup-r2
-- (supabase/hub/functions/og-bot-backup-r2/index.ts).
-- select cron.schedule('og-bot-backup-r2', '17-59 3-6 * * *', $c$ select net.http_post(
--   url := 'https://zqwngcndkxgxuwqyxihi.supabase.co/functions/v1/og-bot-backup-r2',
--   headers := '{"Content-Type": "application/json"}'::jsonb,
--   body := jsonb_build_object('key', (select decrypted_secret from vault.decrypted_secrets where name = 'og_backup_cron_key')),
--   timeout_milliseconds := 5000); $c$);
