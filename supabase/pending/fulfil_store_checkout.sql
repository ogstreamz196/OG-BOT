-- Unapplied. Install in the app schema before enabling the new store handler.
-- A missing RPC must fail the webhook. Never fall back to separate writes.
BEGIN;
CREATE OR REPLACE FUNCTION public.fulfil_store_checkout(
  p_user uuid, p_item uuid, p_reference text, p_perk text,
  p_key text, p_value text, p_previous text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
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
COMMIT;
