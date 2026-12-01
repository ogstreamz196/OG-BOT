-- Keeps pg_cron's run log small (the Boss, 2026-12-01: Lovable usage). Two jobs run every minute, so
-- cron.job_run_details had grown to 125 MB of the 178 MB database. Every night it keeps only the last two
-- days. This is pg_cron's own log of job runs: no trade, learning or member data is in it. Safe to run again.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-log-cleanup') THEN
    PERFORM cron.unschedule('cron-log-cleanup');
  END IF;
  PERFORM cron.schedule(
    'cron-log-cleanup',
    '17 3 * * *',
    $job$DELETE FROM cron.job_run_details WHERE start_time < now() - interval '2 days'$job$
  );
END $$;
