-- og_threads (saved OG chats, src/lib/og-history-sync.ts) exists on Lovable Cloud with no migration in this repo.
-- Same shape, rules and triggers in the hub's og_bot (2026-12-29). Idempotent.
create table if not exists og_bot.og_threads (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 80),
  messages jsonb not null check (jsonb_typeof(messages) = 'array' and length(messages::text) < 400000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists og_threads_user_newest on og_bot.og_threads (user_id, updated_at desc);
alter table og_bot.og_threads enable row level security;
drop policy if exists og_threads_own on og_bot.og_threads;
create policy og_threads_own on og_bot.og_threads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on og_bot.og_threads to authenticated;
grant all on og_bot.og_threads to service_role;
create or replace function og_bot.og_threads_tidy() returns trigger language plpgsql set search_path = og_bot as $$
begin
  if tg_when = 'BEFORE' then new.updated_at := now(); return new; end if;
  delete from og_threads where id in (select id from og_threads where user_id = new.user_id order by updated_at desc offset 100);
  return null;
end $$;
drop trigger if exists og_threads_keep on og_bot.og_threads;
create trigger og_threads_keep after insert on og_bot.og_threads for each row execute function og_bot.og_threads_tidy();
drop trigger if exists og_threads_touch on og_bot.og_threads;
create trigger og_threads_touch before update on og_bot.og_threads for each row execute function og_bot.og_threads_tidy();
