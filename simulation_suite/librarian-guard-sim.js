// librarian-guard-sim.js - filing writes a shared item only for someone it belongs to (29 Nov 2026).
//
// The librarian's commit writes a SHARED canonical with the service role. Until
// 29 Nov 2026 it took the item's id and its name from the request and wrote
// whatever the enricher made of them. It now asks the database: the caller must
// have made the item or hold it in their own Saved, and what is filed is the
// item as stored. Every filing path in the app saves first and files second
// (checked by reading each call site, 29 Nov), so nothing legitimate is refused.
//
// RUNS THE REAL supabase/functions/librarian/index.ts, types stripped by Node
// 24, in a vm whose database is an in-memory model that records every write.
// The enricher is replaced by a recorder: what is under test here is who may
// write, and from what - enrichment itself is place-id-sim's and
// enrich-anchor-sim's.
//
//   node simulation_suite/librarian-guard-sim.js               the file as it is
//   node simulation_suite/librarian-guard-sim.js --old         fn-pre-librarian-guard/ - MUST FAIL
//   node simulation_suite/librarian-guard-sim.js --sabotage=N  N = 1..3 - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { stripTypeScriptTypes } = require('module');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
if (!stripTypeScriptTypes) { console.log('SKIP: this Node cannot strip TypeScript'); process.exit(2); }

let src = fs.readFileSync(OLD ? path.join(__dirname, 'fn-pre-librarian-guard', 'index.ts')
  : path.join(__dirname, '..', 'supabase', 'functions', 'librarian', 'index.ts'), 'utf8').replace(/\r\n/g, '\n');
const SABOTAGES = {
  1: ['    if (!allowed) return err("not_yours", 403);\n', ''],
  2: ['    input.name = String(row.name || "").slice(0, 200);\n', ''],
  3: ['      allowed = !!(held && held.length);\n', ''],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = src.split(s[0]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  src = src.replace(s[0], s[1]);
}

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 240))); } };

const ME = 'user-dan', MAYA = 'user-maya';
// One fresh world per call: a shared context between scenarios is a trap.
function load() {
  const db = {
    canonicals: [
      { id: 'k-mine', name: 'Abu Hassan', location: 'Jaffa', created_by: ME, google_place_id: 'ChIJMineAbuHassan01' },
      { id: 'k-maya-held', name: 'Cafelix', location: 'Tel Aviv', created_by: MAYA, google_place_id: 'ChIJCafelixPlace002' },
      { id: 'k-maya-not-held', name: 'HaKosem', location: 'Tel Aviv', created_by: MAYA, google_place_id: null },
    ],
    recommendations: [{ id: 'r1', owner_id: ME, canonical_id: 'k-maya-held' }, { id: 'r2', owner_id: ME, canonical_id: 'k-mine' }],
  };
  const writes = [], enriched = [];
  const from = (table) => {
    const q = { table, filters: [], op: 'select', patch: null, one: false };
    const rows = () => (db[table] || []).filter((r) => q.filters.every(([c, v]) => r[c] === v))
      .map((r) => (table === 'recommendations' ? Object.assign({ canonicals: db.canonicals.find((k) => k.id === r.canonical_id) || null }, r) : r));
    const api = {
      select() { return api; }, limit() { return api; }, order() { return api; }, in() { return api; },
      eq(c, v) { q.filters.push([c, v]); return api; },
      maybeSingle() { q.one = true; return api; },
      update(p) { q.op = 'update'; q.patch = p; return api; },
      insert() { q.op = 'insert'; return api; }, upsert() { q.op = 'upsert'; return api; }, delete() { q.op = 'delete'; return api; },
      then(res) {
        if (q.op !== 'select') { writes.push({ table, op: q.op, filters: q.filters.slice(), patch: q.patch }); return res({ data: null, error: null }); }
        const r = rows();
        return res({ data: q.one ? (r[0] || null) : r, error: null });
      },
    };
    return api;
  };
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => (k === 'OPENAI_API_KEY' ? 'sk-test' : undefined) } },
    Request, Response, Headers, URL, JSON, String, Number, Math, Array, Object, Promise, Set,
    fetch: async () => new Response('{}'),
    adminClient: () => ({ from }),
    getUserId: async (req) => req.headers.get('x-test-user') || null,
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null,
    norm: (s) => String(s || '').trim().toLowerCase(),
    enrichOne: async (key, input) => { enriched.push(Object.assign({}, input)); return { name: input.name, location: input.location, category: 'dining', tags: [], search_doc: 'doc', resolved: true, kind: '', placeId: input.place_id || null }; },
    embed: async () => null,
    enrichmentPatch: (e) => Object.assign({ name: e.name, location: e.location }, e.placeId ? { google_place_id: e.placeId } : {}),
  };
  const js = stripTypeScriptTypes(src.replace(/^import [^\n]*\n/gm, ''));
  vm.runInNewContext(js, ctx, { filename: 'librarian/index.ts' });
  if (!handler) throw new Error('Deno.serve was never called');
  return { handler, writes, enriched };
}
const call = async (user, body) => {
  const w = load();
  const headers = { 'content-type': 'application/json' };
  if (user) headers['x-test-user'] = user;
  const r = await w.handler(new Request('https://x.supabase.co/functions/v1/librarian', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json().catch(() => ({})), writes: w.writes, enriched: w.enriched };
};
const wroteTo = (r) => r.writes.filter((w) => w.table === 'canonicals' && w.op === 'update').map((w) => (w.filters.find((f) => f[0] === 'id') || [])[1]);

console.log('\n── filing writes a shared item only for someone it belongs to ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : 'the file as it is') + ' ──\n');

(async () => {
  let r = await call(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Abu Hassan', location: 'Jaffa' });
  ck('[precondition] filing an item I made is allowed and written', r.status === 200 && wroteTo(r).join() === 'k-mine', r.status + ' ' + JSON.stringify(wroteTo(r)));

  r = await call(ME, { mode: 'commit', canonical_id: 'k-maya-held', name: 'Cafelix', location: 'Tel Aviv' });
  ck('filing someone else’s item that is in MY Saved is allowed (the app saves, then files)', r.status === 200 && wroteTo(r).join() === 'k-maya-held', r.status + ' ' + JSON.stringify(wroteTo(r)));

  r = await call(ME, { mode: 'commit', canonical_id: 'k-maya-not-held', name: 'HaKosem', location: 'Tel Aviv' });
  ck('filing someone else’s item that I do NOT hold is refused', r.status === 403, 'status ' + r.status);
  ck('...and nothing is written', wroteTo(r).length === 0, JSON.stringify(wroteTo(r)));

  r = await call(ME, { mode: 'commit', canonical_id: 'k-does-not-exist', name: 'X' });
  ck('an item that does not exist is refused, nothing written', r.status === 404 && wroteTo(r).length === 0, 'status ' + r.status);

  r = await call(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Another name entirely', location: 'Elsewhere' });
  ck('what is filed is the item AS STORED, not the name the request gives', r.enriched.length === 1 && r.enriched[0].name === 'Abu Hassan', JSON.stringify(r.enriched[0] && r.enriched[0].name));
  ck('...nor the location the request gives', r.enriched.length === 1 && r.enriched[0].location === 'Jaffa', JSON.stringify(r.enriched[0] && r.enriched[0].location));

  r = await call(ME, { mode: 'commit', canonical_id: 'k-maya-held', name: 'Cafelix', place_id: 'ChIJSomeOtherPlace03' });
  ck('someone else’s item keeps its place: my request cannot change it', r.enriched.length === 1 && r.enriched[0].place_id === 'ChIJCafelixPlace002', JSON.stringify(r.enriched[0] && r.enriched[0].place_id));

  r = await call(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Abu Hassan', place_id: 'ChIJPickedByMe00004' });
  ck('the person who made an item may set its place (their pick in the add flow)', r.enriched.length === 1 && r.enriched[0].place_id === 'ChIJPickedByMe00004', JSON.stringify(r.enriched[0] && r.enriched[0].place_id));

  r = await call(null, { mode: 'commit', canonical_id: 'k-mine', name: 'Abu Hassan' });
  ck('signed out: refused, nothing written', r.status === 401 && wroteTo(r).length === 0, 'status ' + r.status);

  r = await call(ME, { mode: 'enrich', name: 'Port Said', location: 'Tel Aviv' });
  ck('a plain enrichment (no item to write) still answers, writes nothing', r.status === 200 && wroteTo(r).length === 0, 'status ' + r.status);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
