// live-source-live-sim.js - the repo says what is live (0062).
//
// Every function in the live `public` schema (not extension-owned) is compared
// with the LAST definition of it - by name and number of arguments - across
// supabase/migrations (0001-0042) and migrations (0041 on), in number order,
// the way the database takes them; a later ALTER FUNCTION is applied on top.
// For each: the CODE (whole-line comments, blank lines and line endings
// ignored), SECURITY DEFINER, and search_path must agree, and the live code
// must not hold garbled text. A live function with no definition anywhere
// fails; so does a migration's function that never reached the database.
//
// Found 11 Nov 2026: 3 functions with no source anywhere, the five identity
// functions running SECURITY DEFINER that 0041 never declared (the missing
// 0044), and circle_accepts_kind with every Hebrew word garbled.
//
//   node simulation_suite/live-source-live-sim.js                  the database as it is
//   node simulation_suite/live-source-live-sim.js --with=0063  run migrations/0063*.sql
//        inside a rolled-back transaction first (the dry run of a migration that
//        changes functions). Before it is applied, the plain run MUST FAIL.
//        (--with-migration, its first form, means --with=0062.)
//   node simulation_suite/live-source-live-sim.js --without=0062   leave a migration file
//        out of the repo side: a sabotage that must FAIL once 0062 is applied.
//
// Read-only unless --with (and then rolled back). Exit 0/1/2.
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');
const WITHARG = process.argv.includes('--with-migration') ? '0062'
  : ((process.argv.find((a) => /^--with=\d+$/.test(a)) || '').split('=')[1]) || '';
const WITH = !!WITHARG;
const WITHOUT = ((process.argv.find((a) => /^--without=/.test(a)) || '').split('=')[1]) || '';
const MIGWITH = WITH ? path.join(REPO, 'migrations', fs.readdirSync(path.join(REPO, 'migrations')).find((f) => f.indexOf(WITHARG + '_') === 0) || 'missing') : '';
const envPath = path.join(REPO, '.env.local');
const m0 = fs.existsSync(envPath) && fs.readFileSync(envPath, 'utf8').match(/^\s*TRUSTNET_DB_URL\s*=\s*(.+)\s*$/m);
if (!m0) { console.log('no TRUSTNET_DB_URL - skipped'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, ok, d) => { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (!ok && d ? '\n          ' + String(d).split('\n').join('\n          ') : '')); };

// ── the repo side ─────────────────────────────────────────────────────────
const noComments = (s) => s.replace(/\r\n/g, '\n').split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');
const code = (s) => noComments(s).split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() !== '').join('\n');
const nargs = (list) => { const t = list.replace(/\s+/g, ' ').trim(); return t ? t.split(',').length : 0; };
const sp = (v) => (v == null ? '' : String(v).replace(/^search_path\s*=\s*/i, '').replace(/['"\s]/g, '').toLowerCase());
const DIRS = [path.join(REPO, 'supabase', 'migrations'), path.join(REPO, 'migrations')];
const files = [].concat(...DIRS.map((d, i) => fs.readdirSync(d).filter((f) => /\.sql$/.test(f))
  .filter((f) => !WITHOUT || f.indexOf(WITHOUT) !== 0 || i === 0)
  .map((f) => ({ d, f, k: ((f.match(/^(\d+)/) || [0, '9999'])[1]) + '-' + i })))).sort((a, b) => (a.k < b.k ? -1 : 1));
const defs = {};   // "name/nargs" -> { file, body, secdef, path }
for (const ff of files) {
  // Comments out first: a comment that QUOTES a create statement is not one.
  const s = noComments(fs.readFileSync(path.join(ff.d, ff.f), 'utf8'));
  const label = (ff.d.indexOf('supabase') > -1 ? 'supabase/migrations/' : 'migrations/') + ff.f;
  // An argument list may hold one level of parentheses - vector(1536) - and a
  // trailing comment (0017's resolve_contacts has one, with commas in it).
  const ARGS = '\\(((?:[^()]|\\([^()]*\\))*)\\)';
  const argsOf = (a) => nargs(a.replace(/--[^\n]*/g, '').replace(/\bdefault\b[^,]*/gi, ''));
  // CREATE, ALTER and DROP are applied in the order they appear: 0054 drops
  // the old connector_draft_claim and then creates the new one.
  const events = [];
  const reC = new RegExp('create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?"?([a-z_0-9]+)"?\\s*' + ARGS, 'gi');
  const reA = new RegExp('alter\\s+function\\s+(?:public\\.)?([a-z_0-9]+)\\s*' + ARGS + '\\s*([^;]+);', 'gi');
  const reD = new RegExp('drop\\s+function\\s+(?:if\\s+exists\\s+)?(?:public\\.)?([a-z_0-9]+)\\s*' + ARGS, 'gi');
  let m;
  while ((m = reC.exec(s))) events.push({ at: m.index, kind: 'create', m });
  while ((m = reA.exec(s))) events.push({ at: m.index, kind: 'alter', m });
  while ((m = reD.exec(s))) events.push({ at: m.index, kind: 'drop', m });
  events.sort((a, b) => a.at - b.at);
  for (const ev of events) {
    m = ev.m;
    const key = m[1].toLowerCase() + '/' + argsOf(m[2]);
    if (ev.kind === 'drop') { delete defs[key]; continue; }
    if (ev.kind === 'alter') {
      const d = defs[key];
      if (!d) continue;
      if (/security\s+definer/i.test(m[3])) d.secdef = true;
      if (/security\s+invoker/i.test(m[3])) d.secdef = false;
      const spm = m[3].match(/set\s+search_path\s*(?:=|to)\s*(.+)/i);
      if (spm) d.path = sp(spm[1]);
      d.file += ' + ' + label;
      continue;
    }
    const rest = s.slice(m.index);
    const tag = rest.match(/\bas\s+(\$[A-Za-z_]*\$)/i);
    if (!tag) continue;
    const open = rest.indexOf(tag[1], tag.index) + tag[1].length, close = rest.indexOf(tag[1], open);
    const head = rest.slice(0, tag.index), tail = rest.slice(close + tag[1].length).split(';')[0];
    const attrs = head + ' ' + tail;
    const spm = attrs.match(/set\s+search_path\s*(?:=|to)\s*([^\n;]+?)(?:\n|$)/i);
    defs[key] = { file: label, body: rest.slice(open, close), secdef: /security\s+definer/i.test(attrs), path: spm ? sp(spm[1]) : '' };
  }
}

(async () => {
  const { Client } = require(path.join(REPO, 'tools', 'node_modules', 'pg'));
  const c = new Client({ connectionString: m0[1].trim().replace(/^["']|["']$/g, ''), ssl: { rejectUnauthorized: false } });
  await c.connect();
  await c.query(WITH ? 'begin' : 'begin read only');
  try {
    if (WITH) { await c.query(fs.readFileSync(MIGWITH, 'utf8')); console.log('  (' + path.basename(MIGWITH) + ' run inside the transaction)\n'); }
    if (WITHOUT) console.log('  (SABOTAGE: ' + WITHOUT + ' left out of the repo side - this run must FAIL)\n');
    const live = (await c.query(`select p.proname, p.pronargs::int n, p.oid::regprocedure::text sig, p.prosrc, p.prosecdef, p.proconfig
        from pg_proc p join pg_namespace s on s.oid = p.pronamespace
       where s.nspname = 'public' and p.prokind in ('f','p')
         and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).rows;
    ck('[environment] the live schema has functions to compare (' + live.length + ')', live.length > 40);
    const noSrc = [], body = [], sec = [], spath = [], garbled = [];
    const seen = {};
    for (const f of live) {
      const key = f.proname + '/' + f.n; seen[key] = true;
      const d = defs[key];
      if (!d) { noSrc.push(f.sig); continue; }
      if (code(d.body) !== code(f.prosrc)) body.push(f.sig + '   (last: ' + d.file + ')');
      if (!!d.secdef !== !!f.prosecdef) sec.push(f.sig + '   live ' + f.prosecdef + ', repo ' + d.secdef + ' (' + d.file + ')');
      const lp = sp(((f.proconfig || []).find((x) => /^search_path=/.test(x))) || '');
      if (lp !== d.path) spath.push(f.sig + '   live "' + lp + '", repo "' + d.path + '" (' + d.file + ')');
      if (/×[ -ſ -⃿]|â€|Ã[\u0080-¿]/.test(noComments(f.prosrc))) garbled.push(f.sig);
    }
    const unapplied = Object.keys(defs).filter((k) => !seen[k]);
    ck('every live function has a definition in the repo', noSrc.length === 0, noSrc.join('\n'));
    ck('every live function’s code is its last definition (comments aside)', body.length === 0, body.join('\n'));
    ck('SECURITY DEFINER is as the repo says', sec.length === 0, sec.join('\n'));
    ck('search_path is as the repo says', spath.length === 0, spath.join('\n'));
    ck('no live function holds garbled text (UTF-8 read as Windows-1252)', garbled.length === 0, garbled.join('\n'));
    ck('every function the repo defines is live (by name and arguments)', unapplied.length === 0, unapplied.join('\n'));
    // circle_accepts_kind, by behaviour: a Hebrew kind reaches a restaurant circle.
    const words = (await c.query(`select prosrc from pg_proc where proname = 'circle_accepts_kind'`)).rows[0].prosrc;
    ck('circle_accepts_kind holds its Hebrew words (מסעדה)', words.indexOf('מסעדה') > -1);
    // EXECUTED, on a real circle that takes restaurants: an item whose kind is
    // the Hebrew word for restaurant must be accepted, as the English one is.
    const cid = (await c.query(`select circle_id from public.circle_interests
       where interest = 'restaurant' and source = 'confirmed' and not is_custom limit 1`)).rows[0];
    if (!cid) ck('[precondition] a live circle takes restaurants', false, 'none found');
    else {
      const r = (await c.query(`select public.circle_accepts_kind($1, 'restaurant') en, public.circle_accepts_kind($1, 'מסעדה') he`, [cid.circle_id])).rows[0];
      ck('[precondition] a circle that takes restaurants accepts "restaurant"', r.en === true);
      ck('...and accepts "מסעדה" - a friend’s Hebrew item reaches From your circles', r.he === true, JSON.stringify(r));
    }
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    await c.query('rollback');
    await c.end();
  }
  console.log('\n' + pass + ' of ' + (pass + fail) + ' passed');
  process.exit(fail ? 1 : 0);
})();
