-- Refunds pay once. The owner said yes on 27 Dec 2026. Lovable applies it; safe to run twice.
--
-- Why: a charge under a bare song id is taken once, but every failed try gave it back again. Nothing in
-- refund_generation_charge looked at what had already been returned.
-- What changes: a refund never returns more than was charged under that reference. The same call again pays nothing and
-- returns the balance, as before. A new charge under the same reference can be refunded again. No old row is touched.
-- Tested by docs/proposed-migrations/refund_once.check.mjs. To undo: run the old definition in
-- supabase/migrations/20260622170019_eef8b474-662f-4877-9a95-a1301ad33c56.sql.
CREATE OR REPLACE FUNCTION public.refund_generation_charge(p_user uuid, p_amount integer, p_reference text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  new_balance integer;
  charge_ref text := regexp_replace(p_reference, '^(cancel|failed|refund):', '');
  charged integer;
  returned integer;
  owed integer := p_amount;
BEGIN
  IF p_user IS NULL THEN
    RAISE EXCEPTION 'missing_user';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'amount_must_be_positive';
  END IF;

  -- One at a time per member: a second refund waits here, then sees the first one's row.
  SELECT coin_balance INTO new_balance FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'target_not_found';
  END IF;

  IF charge_ref IS NOT NULL THEN
    SELECT COALESCE(-SUM(amount) FILTER (WHERE amount < 0 AND type = 'generation' AND reference = charge_ref), 0),
           COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0)
      INTO charged, returned
      FROM public.coin_transactions
     WHERE user_id = p_user
       AND reference IN (charge_ref, 'cancel:' || charge_ref, 'failed:' || charge_ref, 'refund:' || charge_ref,
                         'cash_refund:' || p_user::text || ':' || charge_ref);
    IF charged > 0 THEN
      owed := LEAST(p_amount, charged - returned);
    ELSIF returned > 0 THEN
      owed := 0; -- no charge on record under this name: once only
    END IF;
  END IF;

  IF owed <= 0 THEN
    RETURN new_balance;
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  UPDATE public.profiles
    SET coin_balance = coin_balance + owed
    WHERE id = p_user
    RETURNING coin_balance INTO new_balance;

  INSERT INTO public.coin_transactions(user_id, amount, type, reference)
    VALUES (p_user, owed, 'refund', p_reference);

  RETURN new_balance;
END;
$$;

-- Same access as before: the server only.
REVOKE ALL ON FUNCTION public.refund_generation_charge(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_generation_charge(uuid, integer, text) TO service_role;
