-- Battle Zone (SUB-APPS/battle-zone): its own room, apart from the 0G F0RUM. Everything goes through the site's server:
-- members' browsers can't read or write any of these tables. Same steps as SUB-APPS/battle-zone/database/live.sql.
-- Safe to run again.
begin;

-- Who has agreed to the rules, what OG B0T calls them, and whether he may cuss them.
create table if not exists og_bot.zone_players (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  rules_version text not null,
  accepted_at timestamptz not null default now(),
  target_ok boolean not null default false,
  suspended_until timestamptz,
  suspend_reason text,
  updated_at timestamptz not null default now()
);

-- What players told OG B0T about themselves in the room. They can see and delete every one.
create table if not exists og_bot.zone_facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references og_bot.zone_players(user_id) on delete cascade,
  fact text not null check (char_length(fact) between 3 and 140),
  created_at timestamptz not null default now()
);
create unique index if not exists zone_facts_once on og_bot.zone_facts (user_id, lower(fact));

-- The room. Only lines that passed the check are ever saved. for_user: the player OG B0T was answering.
create table if not exists og_bot.zone_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references og_bot.zone_players(user_id) on delete cascade,
  for_user uuid references og_bot.zone_players(user_id) on delete cascade,
  role text not null check (role in ('user', 'bot')),
  name text not null,
  content text not null check (char_length(content) between 1 and 600),
  hidden_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'user') = (user_id is not null))
);
create index if not exists zone_lines_newest on og_bot.zone_lines (created_at desc);
create index if not exists zone_lines_mine on og_bot.zone_lines (user_id, created_at desc);

-- The report queue. The words are copied in, so a report still makes sense once the line is gone.
create table if not exists og_bot.zone_reports (
  id uuid primary key default gen_random_uuid(),
  line_id uuid references og_bot.zone_lines(id) on delete set null,
  reporter_id uuid references auth.users(id) on delete set null,
  reported_user_id uuid references auth.users(id) on delete set null,
  about text not null check (about in ('line', 'player')),
  reason text not null,
  line_text text not null,
  line_name text not null,
  status text not null default 'open' check (status in ('open', 'kept', 'removed', 'suspended', 'banned')),
  told_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (line_id, reporter_id, about)
);
create index if not exists zone_reports_open on og_bot.zone_reports (created_at) where status = 'open';

alter table og_bot.zone_players enable row level security;
alter table og_bot.zone_facts enable row level security;
alter table og_bot.zone_lines enable row level security;
alter table og_bot.zone_reports enable row level security;
revoke all on og_bot.zone_players, og_bot.zone_facts, og_bot.zone_lines, og_bot.zone_reports from public, anon, authenticated;
grant select, insert, update, delete on og_bot.zone_players, og_bot.zone_facts, og_bot.zone_lines, og_bot.zone_reports to service_role;

commit;
notify pgrst, 'reload schema';
