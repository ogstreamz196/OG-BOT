-- OG B0T data import (2026-12-29): refreshes og_bot in the OGSTREAMZ hub from Lovable Cloud's database, copy only.
-- Nothing on Lovable is changed or deleted. Rows are upserted by primary key (a re-run brings changes across),
-- with triggers and foreign-key checks paused per batch (session_replication_role = replica) so copied rows don't
-- pay referrals, send alerts or fail on order. Members whose email already has a hub account (another OGSTREAMZ app)
-- keep that account: their Lovable id is mapped to it in every row. Reached only through the temporary edge function
-- og-bot-import with a one-time token (sha256 in import_state); switch off with og_bot.import_close().
create table if not exists og_bot.import_state (
  id int primary key default 1 check (id = 1),
  token_sha256 text,
  open_until timestamptz,
  batches int not null default 0,
  rows_done bigint not null default 0,
  last_error text
);
alter table og_bot.import_state enable row level security;
create table if not exists og_bot.import_user_map (lovable_id uuid primary key, hub_id uuid not null);
alter table og_bot.import_user_map enable row level security;

create or replace function og_bot.import_close() returns void language sql security definer set search_path = '' as
$$ update og_bot.import_state set token_sha256 = null, open_until = null where id = 1 $$;

create or replace function og_bot.import_rows(p_token text, p_table text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  st og_bot.import_state;
  m record;
  txt text;
  r jsonb;
  hub uuid;
  cols text;
  pk text;
  upd text;
  n bigint := 0;
  tbl regclass;
begin
  select * into st from og_bot.import_state where id = 1;
  if st.token_sha256 is null or st.open_until < now()
     or encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') <> st.token_sha256 then
    raise exception 'closed';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'rows must be an array'; end if;
  set local session_replication_role = replica;

  if p_table = 'auth.users' then
    for r in select * from jsonb_array_elements(p_rows) loop
      if exists (select 1 from auth.users u where u.id = (r->>'id')::uuid) then
        update auth.users u set encrypted_password = coalesce(r->>'encrypted_password', u.encrypted_password),
          email_confirmed_at = coalesce((r->>'email_confirmed_at')::timestamptz, u.email_confirmed_at),
          last_sign_in_at = greatest(u.last_sign_in_at, (r->>'last_sign_in_at')::timestamptz),
          raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || coalesce(r->'raw_user_meta_data', '{}'::jsonb),
          banned_until = (r->>'banned_until')::timestamptz, updated_at = now()
        where u.id = (r->>'id')::uuid;
      else
        select u.id into hub from auth.users u where lower(u.email) = lower(r->>'email') and r->>'email' is not null limit 1;
        if hub is not null then
          insert into og_bot.import_user_map values ((r->>'id')::uuid, hub) on conflict (lovable_id) do update set hub_id = excluded.hub_id;
        else
          select string_agg(quote_ident(attname), ',') into cols from pg_attribute
            where attrelid = 'auth.users'::regclass and attnum > 0 and not attisdropped and attgenerated = ''
              and r ? attname::text;
          execute format('insert into auth.users (%s) select %s from jsonb_populate_record(null::auth.users, $1)', cols, cols) using r;
        end if;
      end if;
      n := n + 1;
    end loop;
  else
    tbl := case when p_table = 'auth.identities' then 'auth.identities'::regclass
                else to_regclass('og_bot.' || quote_ident(p_table)) end;
    if tbl is null then raise exception 'no table %', p_table; end if;
    txt := p_rows::text;
    for m in select * from og_bot.import_user_map loop
      txt := replace(txt, m.lovable_id::text, m.hub_id::text);
    end loop;
    -- Lovable is the source of truth: a Telegram link that moved to another member leaves the old copy first.
    if p_table = 'profiles' then
      update og_bot.profiles p set telegram_chat_id = null
      where p.telegram_chat_id is not null
        and p.telegram_chat_id::text in (select e->>'telegram_chat_id' from jsonb_array_elements(txt::jsonb) e)
        and p.id::text not in (select e->>'id' from jsonb_array_elements(txt::jsonb) e where e->>'telegram_chat_id' = p.telegram_chat_id::text);
    end if;
    select string_agg(quote_ident(attname), ',' order by attnum) into cols from pg_attribute
      where attrelid = tbl and attnum > 0 and not attisdropped and attgenerated = ''
        and (txt::jsonb -> 0) ? attname::text;
    select string_agg(quote_ident(a.attname), ',') into pk from pg_index i
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = tbl and i.indisprimary;
    select string_agg(format('%1$s = excluded.%1$s', c), ',') into upd
      from unnest(string_to_array(cols, ',')) c where c <> all(string_to_array(pk, ','));
    if p_table = 'auth.identities' then upd := null; end if;  -- an identity is never rewritten
    execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1) on conflict %s do %s',
      tbl, cols, cols, tbl, case when p_table = 'auth.identities' then '' else '(' || pk || ')' end,
      case when upd is null then 'nothing' else 'update set ' || upd end) using txt::jsonb;
    get diagnostics n = row_count;
  end if;
  update og_bot.import_state set batches = batches + 1, rows_done = rows_done + n where id = 1;
  return jsonb_build_object('ok', true, 'rows', n);
exception when others then
  update og_bot.import_state set last_error = left(p_table || ': ' || sqlerrm, 500) where id = 1;
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $fn$;
revoke all on function og_bot.import_rows(text, text, jsonb) from public, anon, authenticated;
revoke all on function og_bot.import_close() from public, anon, authenticated;
grant execute on function og_bot.import_rows(text, text, jsonb) to service_role;
insert into og_bot.import_state (id) values (1) on conflict do nothing;
