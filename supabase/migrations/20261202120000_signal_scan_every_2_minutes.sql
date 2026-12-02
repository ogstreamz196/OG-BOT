-- The setup scan runs every 2 minutes instead of every minute (the Boss, 2026-12-02: "find set ups every 2 mins
-- so it reduces my database usage"). The trade watch (trade-signal-watch) stays every minute, so fills, stops and
-- the Boss's trades are still followed closely. Applied directly with cron.alter_job; safe to run again.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'signal-scan') THEN
    PERFORM cron.alter_job(
      job_id := (SELECT jobid FROM cron.job WHERE jobname = 'signal-scan'),
      schedule := '*/2 * * * *'
    );
  END IF;
END $$;
