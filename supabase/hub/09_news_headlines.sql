-- OG B0T's market headlines, filled by the hub function ogbot-news from Google News through Apify (the Boss,
-- 2026-12-10: "Utilise my APIFY_API_TOKEN as much as u can to give the best signals"). These are the UNSCHEDULED moves
-- the economic calendar (08_news_calendar.sql) never sees: a war headline, a surprise rate cut, an exchange hack. The
-- signals score them cautiously (src/lib/headline-sentiment.ts) and only ever lean on a clear, fresh cluster. Public
-- headline text only. Idempotent. Shares ogbot_feed.refreshes (scope 'news') with the calendar, so the same Apify
-- daily cap, cost cap and 6-hour credit pause cover both.
create schema if not exists ogbot_feed;
revoke all on schema ogbot_feed from anon, authenticated;
create table if not exists ogbot_feed.headlines (
  id text primary key,              -- sha of topic + link (one row per topic a headline matches)
  at timestamptz not null,          -- published time
  topic text not null,              -- 'gold' | 'usd' | 'crypto'
  title text not null,
  url text,
  source text,
  updated_at timestamptz not null default now()
);
create index if not exists headlines_at on ogbot_feed.headlines (at desc);
create index if not exists headlines_topic_at on ogbot_feed.headlines (topic, at desc);
