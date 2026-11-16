// functions-pin-sim.js - the server functions load ONE EXACT supabase-js, the pages' own.
//
// STRUCTURAL ONLY, and says so: there is no Deno here to run a function, so
// this reads the source (comment lines dropped, so a comment quoting an old
// import cannot fail it). What it guards: every reference to supabase-js
// under supabase/functions/ - esm.sh imports, jsr: type imports and the
// deno.json import map - names an exact x.y.z, and the same one the pages
// load (index, connect, confirm).
//
// WHY (16 Nov 2026): the functions imported `supabase-js@2`, "the newest
// 2.x", so every push to supabase/functions/ rebuilt all of them on whatever
// was newest that day - the push of 16 Nov built them on 2.119.0, the release
// that changed sign-out the day it came out (4 Nov). The pages were pinned on
// 7 Nov for that reason; the server was not. CLAUDE.md, Known broken #15.
//
//   node simulation_suite/functions-pin-sim.js              the files as they are
//   node simulation_suite/functions-pin-sim.js --old        as at a999153 (before the pin) - MUST FAIL
//   node simulation_suite/functions-pin-sim.js --sabotage   one file put back to @2 - MUST FAIL
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = process.argv.includes('--sabotage');
const BASE = 'a999153';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 300))); } };

const read = (rel) => {
  const t = OLD ? execFileSync('git', ['show', BASE + ':' + rel], { cwd: REPO, encoding: 'utf8' }) : fs.readFileSync(path.join(REPO, rel), 'utf8');
  return t.replace(/\r\n/g, '\n');
};
const code = (s) => s.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
const walk = (dir) => [].concat(...fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).map((d) =>
  d.isDirectory() ? walk(dir + '/' + d.name) : (/\.(ts|json)$/.test(d.name) ? [dir + '/' + d.name] : [])));

console.log('\n── the server functions load one exact supabase-js ── ' + (OLD ? 'BASELINE ' + BASE + ' (must FAIL)' : SAB ? 'SABOTAGE (must FAIL)' : 'the files as they are') + ' ──\n');

// The pages' pin: what the server must match.
const pages = ['web/index.html', 'web/connect.html', 'web/confirm.html'].map((f) => {
  const m = fs.readFileSync(path.join(REPO, f), 'utf8').match(/@supabase\/supabase-js@([^/"']+)\//);
  return [f, m ? m[1] : null];
});
const PIN = pages[0][1];
ck('[precondition] the three pages name one exact version (' + PIN + ')', pages.every(([, v]) => v === PIN) && /^\d+\.\d+\.\d+$/.test(PIN || ''), JSON.stringify(pages));

const refs = [];
for (const rel of walk('supabase/functions')) {
  let src;
  try { src = code(read(rel)); } catch (e) { continue; }     // a file added after the baseline
  if (SAB && rel === 'supabase/functions/mcp/index.ts') src = src.replace(/supabase-js@[0-9.]+"/, 'supabase-js@2"');
  const re = /(esm\.sh\/|jsr:|npm:)@supabase\/supabase-js@([^"'\/?\s]+)/g;
  let m;
  while ((m = re.exec(src))) refs.push({ rel, via: m[1], v: m[2] });
}
ck('[precondition] the functions reference supabase-js (at least the five known places)', refs.length >= 5, refs.length);
const loose = refs.filter((r) => !/^\d+\.\d+\.\d+$/.test(r.v));
ck('every reference names an EXACT version, never @2', loose.length === 0, loose.map((r) => r.rel + ' @' + r.v).join(', '));
const other = refs.filter((r) => r.v !== PIN);
ck('...and it is the pages’ own (' + PIN + ')', other.length === 0, other.map((r) => r.rel + ' @' + r.v).join(', '));
const map = refs.filter((r) => /deno\.json$/.test(r.rel));
ck('the deno.json import map is pinned too (a future bare import uses it)', map.length === 1 && map[0].v === PIN, JSON.stringify(map));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
