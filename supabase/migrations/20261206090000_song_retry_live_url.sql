-- The song retry job called the dev preview address (…-dev.lovable.app) since 2026-10-01, so failed songs were
-- retried by whatever build the editor last had, not the live site. Point it at the live address, like every
-- other job. Idempotent: does nothing once the address is right or the job doesn't exist.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.alter_job(jobid, command := replace(command, '-dev.lovable.app', '.lovable.app'))
    FROM cron.job
    WHERE jobname = 'retry-failed-songs' AND command LIKE '%-dev.lovable.app%';
  END IF;
END $$;
