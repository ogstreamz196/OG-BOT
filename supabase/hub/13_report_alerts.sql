-- Unapplied. Only failed Battle Zone notifications enter this server-only queue.
begin;
create table og_bot.report_alerts (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references og_bot.community_reports(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
alter table og_bot.report_alerts enable row level security;
revoke all on og_bot.report_alerts from public, anon, authenticated;
grant select, insert, delete on og_bot.report_alerts to service_role;
commit;
