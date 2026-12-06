-- Spread the web cron jobs so they don't all start in the same second (the Boss, 2026-12-06: "spread the jobs
-- out"). Before, at :00 and :30 the watch, the scan, the sports reminders and the song retries all fired together
-- and most of the remaining 502s landed on those minutes. Now the trade watch stays every minute, the setup scan
-- runs on odd minutes, the sports reminders at minutes 2, 7, 12 … and the song retries at 4, 9, 14 …, so at most
-- three start together and only the watch runs on the hour and half hour. Same frequency for every job.
-- Applied directly with cron.alter_job; safe to run again.
DO $$
DECLARE j record;
BEGIN
  FOR j IN SELECT * FROM (VALUES
    ('signal-scan', '1-59/2 * * * *'),
    ('sports-guide-reminders', '2-59/5 * * * *'),
    ('retry-failed-songs', '4-59/5 * * * *')
  ) AS v(name, sched) LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = j.name) THEN
      PERFORM cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname = j.name), schedule := j.sched);
    END IF;
  END LOOP;
END $$;
