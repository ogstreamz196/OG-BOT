-- The live site still runs on Lovable Cloud (schema public), so the hub's steps 11, 12 and 13 are needed here too.
-- Same bodies as supabase/hub/11_fulfil_store_checkout.sql, 12_save_age_once.sql and 13_report_alerts.sql
-- (src/lib/live-db-steps.test.ts keeps them equal). Without 11 a paid store item waits for a Stripe retry;
-- without 12 nobody can save their age. Safe to run again.

-- 11_fulfil_store_checkout
CREATE OR REPLACE FUNCTION public.fulfil_store_checkout(
  p_user uuid, p_item uuid, p_reference text, p_perk text,
  p_key text, p_value text, p_previous text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO public
AS $$
DECLARE
  item public.store_items%ROWTYPE;
BEGIN
  IF nullif(p_reference, '') IS NULL THEN RAISE EXCEPTION 'missing checkout'; END IF;
  -- Different event IDs can refer to the same session. Check after taking the lock.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  IF EXISTS (SELECT 1 FROM public.coin_transactions
             WHERE reference = p_reference AND type = 'store_purchase') THEN
    RETURN false;
  END IF;

  SELECT * INTO STRICT item FROM public.store_items WHERE id = p_item FOR UPDATE;
  IF item.perk_slug IS DISTINCT FROM p_perk THEN RAISE EXCEPTION 'store item changed'; END IF;
  IF item.coin_reward > 0 THEN
    -- The partial unique index covers stripe_purchase only. An existing credit
    -- means the wallet is done, not that the perk or stock is done.
    PERFORM public.credit_coin_transaction(p_user, item.coin_reward, 'stripe_purchase', p_reference);
  END IF;

  IF p_perk LIKE 'role:%' THEN
    INSERT INTO public.user_roles(user_id, role)
    VALUES (p_user, trim(substr(p_perk, 6))::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF p_perk = 'vault_pass' THEN
    IF public.grant_vault_pass(p_user) IS NOT TRUE THEN
      RAISE EXCEPTION 'vault pass grant failed';
    END IF;
  ELSIF trim(p_perk) LIKE 'signal_token%' THEN
    IF p_key IS NULL OR p_key NOT LIKE 'copy.key.%' OR
       (p_value::jsonb ->> 'userId') IS DISTINCT FROM p_user::text THEN
      RAISE EXCEPTION 'missing token grant';
    END IF;
    IF p_previous IS NULL THEN
      INSERT INTO public.site_content(key, value) VALUES (p_key, p_value);
    ELSE
      UPDATE public.site_content SET value = p_value, updated_at = now()
      WHERE key = p_key AND value = p_previous;
      IF NOT FOUND THEN RAISE EXCEPTION 'token changed during checkout'; END IF;
    END IF;
  ELSIF p_key IS NOT NULL THEN
    RAISE EXCEPTION 'unexpected token grant';
  END IF;

  UPDATE public.store_items SET stock_sold = stock_sold + 1 WHERE id = p_item;
  INSERT INTO public.coin_transactions(user_id, amount, type, reference)
  VALUES (p_user, 0, 'store_purchase', p_reference);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.fulfil_store_checkout(uuid, uuid, text, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfil_store_checkout(uuid, uuid, text, text, text, text, text)
  TO service_role;

-- 12_save_age_once
CREATE OR REPLACE FUNCTION public.save_age_once(p_user uuid, p_record jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  meta jsonb;
  saved jsonb;
BEGIN
  IF p_record IS DISTINCT FROM '{"adult": true}'::jsonb AND NOT coalesce(
       p_record ->> 'm13' ~ '^\d{4}-\d{2}$' AND p_record ->> 'm18' ~ '^\d{4}-\d{2}$'
       AND p_record - 'm13' - 'm18' = '{}'::jsonb, false) THEN
    RAISE EXCEPTION 'bad age record';
  END IF;

  SELECT coalesce(raw_app_meta_data, '{}'::jsonb) INTO meta
  FROM auth.users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such member'; END IF;

  saved := meta -> 'og_age';
  IF coalesce(saved -> 'adult' = 'true'::jsonb, false) OR coalesce(
       saved ->> 'm13' ~ '^\d{4}-\d{2}$' AND saved ->> 'm18' ~ '^\d{4}-\d{2}$', false) THEN
    RETURN 'locked';
  END IF;

  UPDATE auth.users
  SET raw_app_meta_data = meta || jsonb_build_object('og_age', p_record), updated_at = now()
  WHERE id = p_user;
  RETURN 'saved';
END;
$$;
REVOKE ALL ON FUNCTION public.save_age_once(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_age_once(uuid, jsonb) TO service_role;

-- 13_report_alerts
create table if not exists public.report_alerts (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.community_reports(id) on delete cascade,
  body text not null,
  available_at timestamptz not null default now()
);
create index if not exists report_alerts_available_at_idx on public.report_alerts (available_at);
alter table public.report_alerts enable row level security;
revoke all on public.report_alerts from public, anon, authenticated;
grant select, insert, update (available_at), delete on public.report_alerts to service_role;

notify pgrst, 'reload schema';
