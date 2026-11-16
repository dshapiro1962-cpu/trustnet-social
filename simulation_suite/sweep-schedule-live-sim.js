// sweep-schedule-live-sim.js - the sweep's schedule is in the repo and its key is not (0061).
//
// Real database, one transaction, ALWAYS rolled back. No secret is ever read
// out: every comparison involving the key happens INSIDE the database and only
// true/false comes back.
//
//   node simulation_suite/sweep-schedule-live-sim.js                   the database as it is
//   node simulation_suite/sweep-schedule-live-sim.js --with-migration  run 0061 inside the
//        transaction first (the dry run). Before 0061 is applied, the plain run MUST FAIL.
//
// Exit 0 all passed, 1 a check failed, 2 no TRUSTNET_DB_URL.
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');
const WITH = process.argv.includes('--with-migration');
const MIG = path.join(REPO, 'migrations', '0061_the_sweep_schedule_is_in_the_repo.sql');
const envPath = path.join(REPO, '.env.local');
const m0 = fs.existsSync(envPath) && fs.readFileSync(envPath, 'utf8').match(/^\s*TRUSTNET_DB_URL\s*=\s*(.+)\s*$/m);
if (!m0) { console.log('no TRUSTNET_DB_URL - skipped'); process.exit(2); }

let pass = 0, fail = 0;
const failed = [];
const ck = (n, ok, d) => { if (ok) pass++; else { fail++; failed.push(n); } console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (!ok && d !== undefined ? '   [' + String(d).slice(0, 160) + ']' : '')); };

(async () => {
  const { Client } = require(path.join(REPO, 'tools', 'node_modules', 'pg'));
  const c = new Client({ connectionString: m0[1].trim().replace(/^["']|["']$/g, ''), ssl: { rejectUnauthorized: false } });
  await c.connect();
  await c.query('begin');
  try {
    // The key the job sends TODAY, kept inside the transaction for comparison.
    await c.query(`create temp table _before on commit drop as
      select substring(command from '"Bearer ([A-Za-z0-9._-]{20,})"') k from cron.job where jobname = 'suggest-sweep'`);
    if (WITH) { await c.query(fs.readFileSync(MIG, 'utf8')); console.log('  (0061 run inside the transaction)\n'); }
    const j = (await c.query(`select jobname, schedule, active, command from cron.job where jobname = 'suggest-sweep'`)).rows;
    ck('there is exactly one suggest-sweep job', j.length === 1, j.length);
    const job = j[0] || {};
    ck('...active, every five minutes', job.active === true && job.schedule === '*/5 * * * *', job.schedule);
    const cmd = String(job.command || '');
    ck('NO key is written in the job’s command', !/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/.test(cmd) && !/sb_secret_\w+/.test(cmd) && !/"Bearer [A-Za-z0-9._-]{20,}"/.test(cmd));
    ck('...it reads the key from Vault at each run', /vault\.decrypted_secrets[\s\S]*suggest_sweep_key/.test(cmd));
    ck('...and waits 30 seconds, not pg_net’s 5', /timeout_milliseconds\s*:=\s*30000/.test(cmd));
    ck('...and still calls the sweep', /functions\/v1\/suggest-sweep/.test(cmd));
    const v = (await c.query(`select count(*)::int n from vault.secrets where name = 'suggest_sweep_key'`)).rows[0].n;
    ck('the key is in Vault, once', v === 1, v);
    // Compared in the database; only a boolean comes back.
    const same = (await c.query(`select coalesce((select k from _before) = (select decrypted_secret from vault.decrypted_secrets where name = 'suggest_sweep_key'), false)
       or (select k from _before) is null and exists (select 1 from vault.secrets where name = 'suggest_sweep_key') ok`)).rows[0].ok;
    ck('the key in Vault is the key the job sent before (compared inside the database)', same === true);
    if (WITH) {
      // Running 0061 a second time changes nothing.
      await c.query(fs.readFileSync(MIG, 'utf8'));
      const v2 = (await c.query(`select count(*)::int n from vault.secrets where name = 'suggest_sweep_key'`)).rows[0].n;
      const j2 = (await c.query(`select command from cron.job where jobname = 'suggest-sweep'`)).rows[0].command;
      ck('running 0061 again changes nothing (one secret, same command)', v2 === 1 && j2 === cmd);
    }
  } catch (e) {
    ck('the run completed', false, e.message.replace(/eyJ[\w.-]+/g, '<JWT>'));
  } finally {
    await c.query('rollback');
    await c.end();
  }
  console.log('\n' + pass + ' of ' + (pass + fail) + ' passed' + (fail ? '  - FAILED: ' + failed.join(' | ') : ''));
  process.exit(fail ? 1 : 0);
})();
