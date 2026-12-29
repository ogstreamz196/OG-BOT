-- Server-only queue of 0G F0RUM (Battle Zone) report alerts. A row leaves once staff have been told.
begin;
create table og_bot.report_alerts (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references og_bot.community_reports(id) on delete cascade,
  body text not null,
  available_at timestamptz not null default now()
);
create index on og_bot.report_alerts (available_at);
alter table og_bot.report_alerts enable row level security;
revoke all on og_bot.report_alerts from public, anon, authenticated;
grant select, insert, update (available_at), delete on og_bot.report_alerts to service_role;
commit;
