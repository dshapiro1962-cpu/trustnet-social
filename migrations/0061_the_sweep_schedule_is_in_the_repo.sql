-- 0061 · The suggestion sweep's schedule lives in the repo, and its key does not.
--
-- Known broken #3. The sweep has run from a pg_cron job, `suggest-sweep`, every
-- five minutes since August, made by hand in the dashboard: nothing in version
-- control said it existed. Its command carried the server key in plain text,
-- so it could not simply be copied into a file in a public repository.
--
-- So the key MOVES, inside the database: statement 1 copies it out of the job
-- into Vault without it passing through anyone's hands or this file, and
-- statement 2 rewrites the job to read it from Vault at each run. Nothing here
-- contains a secret, and nothing here prints one.
--
-- Also: pg_net's default wait is 5 seconds, and 50 of 72 runs in six hours on
-- 11 Nov outlasted it (69%; 30.6% when measured on 9 Sep). The cause underneath
-- was the sweep re-reading everything since 21 Sep on every run, fixed in the
-- function the same day (sweep-duplicate-sim.js); the wait goes to 30s anyway,
-- so a slow run is recorded rather than cut off.
--
-- Each statement stands alone and can be run again:
--   1 does nothing once the secret exists, and refuses to take anything from a
--     command that no longer carries a key (i.e. after statement 2 has run).
--   2 does nothing unless the secret exists, so the job is never pointed at a
--     key that is not there.

-- 1 · the key, from the job into Vault
select vault.create_secret(
         substring(j.command from '"Bearer ([A-Za-z0-9._-]{20,})"'),
         'suggest_sweep_key',
         'Authorization the suggest-sweep cron job sends (moved out of cron.job.command by 0061)')
  from cron.job j
 where j.jobname = 'suggest-sweep'
   and substring(j.command from '"Bearer ([A-Za-z0-9._-]{20,})"') is not null
   and not exists (select 1 from vault.secrets where name = 'suggest_sweep_key');

-- 2 · the job, reading the key from Vault, waiting 30s
select cron.schedule(
  'suggest-sweep',
  '*/5 * * * *',
  $cmd$
  select net.http_post(
    url     := 'https://kgsdtfrcyjrxeyqqxoic.supabase.co/functions/v1/suggest-sweep',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                                                 where name = 'suggest_sweep_key')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cmd$)
 where exists (select 1 from vault.secrets where name = 'suggest_sweep_key');
