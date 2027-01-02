# OG B0T's backup (A + C)

The Boss, 2026-12-04, chose two backups: **A**, a live copy in the OGSTREAMZ hub, and **C**, a nightly
full copy in Cloudflare R2. Nothing in either is ever deleted.

**Since 2026-12-31 C copies the live database itself** (the owner: "back up the live database every night").
ogbot.co.uk moved to the hub's `og_bot` schema that morning, and A stopped being filled (last copied
30 December, 02:59 UTC). C now reads `og_bot` and writes to `og-bot-live/<YYYY-MM-DD>/`. The older `og-bot/`
days are the Lovable database and stay as they are. It does not hold the sign-in accounts (`auth.users`) or files.

## A: the hub copy (schema `og_bot_backup`), filled once a night

**Since 2026-12-06 this is nightly, not live** (the Boss: "don't waste Cloudflare and Lovable at the same time"; he chose the nightly Cloudflare copy only). The watcher runs `backupToHub` only in the 02:00-02:59 UTC hour (`backupDue` in `src/lib/cron-turns.ts`), every minute of that hour until the day's changes are copied, with one sweep page per run. The 03:17 UTC R2 copy below then writes it to Cloudflare. So a restore loses at most a day of changes.

- **What:** every OG B0T table (`src/lib/hub-backup.ts` lists them; a test fails if a table is missing),
  copied into plain tables in the hub's `og_bot_backup` schema. They have no foreign keys and no
  triggers, so nothing fires there: no coin bonuses, no alerts. The hub's own `og_bot` schema is left
  alone.
- **How:** OG B0T's minute watcher (`trade-signal-watch`) runs `backupToHub` (`src/lib/hub-backup.server.ts`)
  as one of its side jobs, so it costs no extra server runs. Each minute:
  - it reads the rows changed since the last copy, using each table's own timestamps (up to 12 pages of
    500 rows);
  - it sends them to the hub's `og_bot_backup_upsert`, which makes the table the first time and adds any
    new column OG B0T adds later;
  - a sweep re-copies one page of 1,000 rows of one table, in turn, to catch changes a table has no
    timestamp for.
  - Its place is saved in `site_content` `backup.hub.state`.
- **How fresh:** (before 2026-12-06) most changes arrived within a minute or two; now up to a day old.
  The first full copy took a couple of hours, mostly `signal_shadows`.
- **Check it:** in the hub, `select * from og_bot_backup._status order by last_copied_at desc`.
  The watcher's answer also has `backup: "copied N"`.
- **Needs:** `OG_HUB_SERVICE_KEY` on OG B0T (already set). Without it, or with the hub down, the copy
  does nothing and carries on from the same place once the hub is back.

## C: nightly copy to Cloudflare R2 (bucket `og-bot-backups`)

- **What:** every minute from 03:17 to 06:59 UTC (minutes 17-59 of each hour) the hub's cron job
  `og-bot-backup-r2` starts the edge function of the same name
  (`supabase/hub/functions/og-bot-backup-r2/`). Each run copies about 8 MB and saves its place in
  `og-bot-live/<YYYY-MM-DD>/_progress.json`; the next run carries on. After the last table it writes
  `manifest.json`, and the runs left that night do nothing. Old days are kept (no clean-up).
- **Files:** `<table>.ndjson.gz`, one JSON row per line, gzipped. A big table is split into
  `<table>.0001.ndjson.gz`, `.0002` and so on. The manifest lists each table's files, the rows copied and
  the rows expected. To restore, read a table's files in the manifest's order (`zcat` them together).
- **Why small steps:** an edge worker may use 2 seconds of CPU. From 2026-12-11 `signal_shadows` was too
  big for one run, so every night to 2026-12-27 was killed part-way and nothing was reported.
- **Gap:** no complete copy exists for 2026-12-11 to 2026-12-27. Before 2026-12-28 the
  `signal_learn_samples` file holds only its `t` numbers, not whole rows (the old SQL's alias was also `t`).
- **Needs:** the Boss's Cloudflare API key as a hub Edge Function secret, entered by the Boss. It is read as `CLOUDFLARE_API_TOKEN` (also `CLOUDFLARE_R2_TOKEN`, `CF_API_TOKEN` or `CODUB_CLOUDFLARE_API_TOKEN`). Set by the Boss on 2026-12-04 as `CLOUDFLARE_API_TOKEN`; the first test run wrote all tables. It must be a
  Cloudflare API token with Account → **Workers R2 Storage → Edit**: an R2 "Object Read & Write" token
  doesn't work with this API. `CLOUDFLARE_ACCOUNT_ID` is optional (otherwise the token's first account
  is used). Without the token the run records "no Cloudflare key set" in `_status` row `_r2` and
  stops.
- **Check it:** `_status` row `_r2` (`last_error` null = the last night worked; "unfinished" or
  "finished with problems" says what is missing), or the bucket in
  Cloudflare.

## If the main database goes down

The live copy has everything up to the last minute or so. Switching the site over to it (the hub
taking writes, and replaying them back once the main database is up) is a later step. It goes with
leaving Lovable (`docs/lovable-exit-plan.md`). Until then the copy is for restoring, not for running
the site.
