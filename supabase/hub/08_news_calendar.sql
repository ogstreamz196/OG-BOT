-- OG B0T's economic calendar with released numbers (actual vs forecast), filled by the hub function ogbot-news from
-- Investing.com through Apify (the Boss, 2026-12-10). Public economic data only. Idempotent.
create schema if not exists ogbot_feed;
revoke all on schema ogbot_feed from anon, authenticated;
create table if not exists ogbot_feed.calendar (
  id bigint primary key,            -- Investing.com's event id
  at timestamptz not null,
  currency text not null,
  zone text not null default '',
  impact text not null default 'High',
  title text not null,
  actual text,
  forecast text,
  previous text,
  updated_at timestamptz not null default now()
);
create index if not exists calendar_at on ogbot_feed.calendar (at);
create table if not exists ogbot_feed.refreshes (
  id bigserial primary key,
  at timestamptz not null default now(),
  scope text not null,              -- 'today' | 'week'
  ok boolean not null default false,
  items int not null default 0,
  cost_usd numeric(10,4) not null default 0,
  note text
);
create index if not exists refreshes_scope_at on ogbot_feed.refreshes (scope, at desc);
