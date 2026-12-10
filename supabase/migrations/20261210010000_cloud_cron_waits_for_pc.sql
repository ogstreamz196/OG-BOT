-- The cloud's minute timers stay asleep while the OG SIGNAL ENGINE on the Boss's PC runs the signals (the Boss,
-- 2026-12-10: "Create workers on local pc from now if anything uses database query credits… Same for cloud
-- credits"). Before, signal-scan and trade-signal-watch woke a server run every 1–2 minutes only to answer
-- "engine_on_pc". Now each job checks the PC's heartbeat (site_content `signals.engine`, fresh = under 150 s and
-- not paused, the same as ENGINE_STALE_MS) in SQL first and calls its route only when the PC is quiet. The watch
-- job still calls once every 10 minutes anyway, so the Telegram watchdog (engine-watchdog.server.ts) also
-- reports a PC that is on but failing. Idempotent: a job already wrapped is left alone; the route call, its URL
-- and its token are kept exactly as they were.
DO $mig$
DECLARE
  j record;
  gate text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  FOR j IN
    SELECT jobid, jobname, command FROM cron.job
    WHERE jobname IN ('signal-scan', 'trade-signal-watch') AND command NOT LIKE '%og_pc_gate%'
  LOOP
    gate := CASE WHEN j.jobname = 'trade-signal-watch'
      THEN 'OR extract(minute FROM now())::int % 10 = 0'
      ELSE '' END;
    PERFORM cron.alter_job(
      j.jobid,
      command := format(
        $f$DO $og_pc_gate$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.site_content WHERE key = 'signals.engine' AND updated_at > now() - interval '150 seconds' AND coalesce((value::jsonb->>'paused')::boolean, false) = false) %s THEN %s END IF; END $og_pc_gate$;$f$,
        gate,
        regexp_replace(regexp_replace(j.command, '^\s*SELECT', 'PERFORM'), ';\s*$', ';')
      )
    );
  END LOOP;
END
$mig$;
-- The first version kept SELECT (the stored command starts with a new line, which trim() doesn't remove), so the
-- route call failed with "query has no destination" whenever the gate opened (00:40 UTC, 2026-12-10). Fixed here
-- and on the live database the same night.
DO $fix$
DECLARE j record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  FOR j IN SELECT jobid, command FROM cron.job
    WHERE jobname IN ('signal-scan', 'trade-signal-watch') AND command LIKE '%og_pc_gate%' AND command ~ 'THEN\s+SELECT'
  LOOP
    PERFORM cron.alter_job(j.jobid, command := regexp_replace(j.command, 'THEN\s+SELECT', 'THEN PERFORM'));
  END LOOP;
END
$fix$;
