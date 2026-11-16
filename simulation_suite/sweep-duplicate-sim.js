// sweep-duplicate-sim.js - a suggestion already made is not a failed insert.
//
// RUNS THE REAL FILE. supabase/functions/suggest-sweep/index.ts, types
// stripped by Node 24's module.stripTypeScriptTypes, in a vm, with the REAL
// interestsForKind and norm from _shared/enrich_core.ts. Only the database is
// a recorder, and it answers the way PostgREST does: a plain insert of a row
// that already exists fails with 23505; an upsert with ignoreDuplicates
// answers with no row.
//
// THE FAULT (found 11 Nov 2026): the sweep inserted suggestions with a plain
// insert. Anyone already offered an item - pending, dismissed or saved - made
// the insert fail on suggestions_user_canonical_uniq; the run counted it as
// insert_failed and, by design, did not move its watermark. Live, the
// watermark had not moved since 21 Sep 2026: every run re-read everything
// since then, created nothing, and 50 of 72 runs in six hours outlasted
// pg_net's 5s. watermark-sim.js was green throughout: it re-implements the
// rule and never offers it a duplicate. A simulator that cannot fail the way
// production fails is not evidence.
//
//   node simulation_suite/sweep-duplicate-sim.js         the file as it is
//   node simulation_suite/sweep-duplicate-sim.js --old   fn-pre-sweep-dup/ - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { stripTypeScriptTypes } = require('module');
if (!stripTypeScriptTypes) { console.log('\n  SKIP: this Node cannot strip TypeScript\n'); process.exit(2); }

const OLD = process.argv.includes('--old');
const FN = path.join(__dirname, '..', 'supabase', 'functions');
// SWEEP_FILE=<path> runs a sabotaged copy instead (see the sabotage list in the commit).
const FILE = process.env.SWEEP_FILE || (OLD ? path.join(__dirname, 'fn-pre-sweep-dup', 'index.ts') : path.join(FN, 'suggest-sweep', 'index.ts'));
const nl = (s) => s.replace(/\r\n/g, '\n');
const src = nl(fs.readFileSync(FILE, 'utf8'));
const core = nl(fs.readFileSync(path.join(FN, '_shared', 'enrich_core.ts'), 'utf8'));

let pass = 0, fail = 0;
const ck = (n, c, x) => {
  if (c) { pass++; console.log('  ok    ' + n); }
  else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 220))); }
};

const WM = '2026-09-21T09:49:53.824Z';
const U_OWNER = 'u-owner', U_FRIEND = 'u-friend';
// The friend saved two things into the network after the watermark. The owner
// has a circle that takes restaurants and hotels, with the friend in it.
const DB = () => ({
  sweep_state: [{ name: 'suggestions', last_at: WM }],
  recommendations: [
    { id: 'r1', owner_id: U_FRIEND, canonical_id: 'k-old', note: 'the pasta', shared_to_network: true, created_at: '2026-10-01T10:00:00Z', query_id: null, source_question: '' },
    { id: 'r2', owner_id: U_FRIEND, canonical_id: 'k-new', note: 'the terrace', shared_to_network: true, created_at: '2026-10-05T10:00:00Z', query_id: null, source_question: '' },
  ],
  query_responses: [],
  canonicals: [
    { id: 'k-old', name: 'Trattoria Nonna', kind: 'restaurant', location: '' },
    { id: 'k-new', name: 'Masseria Moroseta', kind: 'hotel', location: '' },
  ],
  circle_interests: [
    { circle_id: 'c1', owner_id: U_OWNER, interest: 'restaurant', terms: [], is_custom: false, source: 'confirmed' },
    { circle_id: 'c1', owner_id: U_OWNER, interest: 'hotel', terms: [], is_custom: false, source: 'confirmed' },
  ],
  circles: [{ id: 'c1', location: '' }],
  members: [{ id: 'm1', circle_id: 'c1', owner_id: U_OWNER, person_id: 'p1', linked_user_id: U_FRIEND, name: 'Tom' }],
  users: [{ id: U_FRIEND, name: 'Tom Shapiro' }],
  // The owner was offered the trattoria weeks ago and DISMISSED it.
  suggestions: [{ id: 's-old', user_id: U_OWNER, canonical_id: 'k-old', status: 'dismissed' }],
});

// A PostgREST-shaped recorder. Filters that matter are applied; writes are logged.
function makeAdmin(db, opts) {
  const log = [];
  const from = (table) => {
    const q = { table, op: 'select', filters: [], body: null, opts: null, single: false, wantRows: false };
    const run = () => {
      if (q.op === 'select') {
        let rows = (db[table] || []).slice();
        for (const [k, f, v] of q.filters) rows = rows.filter((r) =>
          k === 'eq' ? r[f] === v : k === 'gt' ? String(r[f] || '') > String(v) : k === 'in' ? v.includes(r[f]) : k === 'notnull' ? r[f] != null : true);
        return q.single ? { data: rows[0] || null, error: rows[0] ? null : { message: 'no rows' } } : { data: rows, error: null };
      }
      if (q.op === 'update') {
        log.push({ table, op: 'update', body: q.body, filters: q.filters });
        return { data: null, error: null };
      }
      // insert / upsert into suggestions
      const r = q.body;
      log.push({ table, op: q.op, body: r, opts: q.opts });
      if (opts.failWith && r.canonical_id === opts.failWith.canonical_id) return { data: null, error: { code: opts.failWith.code, message: opts.failWith.message } };
      const clash = (db[table] || []).find((x) => x.user_id === r.user_id && x.canonical_id === r.canonical_id);
      if (clash) {
        if (q.op === 'upsert' && q.opts && q.opts.ignoreDuplicates) return { data: [], error: null };
        if (q.op === 'upsert') { Object.assign(clash, r); return { data: [clash], error: null }; }   // would OVERWRITE
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "suggestions_user_canonical_uniq"' } };
      }
      const row = Object.assign({ id: 's-' + (db[table].length + 1), status: 'pending' }, r);
      db[table].push(row);
      return { data: q.wantRows ? [{ id: row.id }] : null, error: null };
    };
    const b = {
      select(_cols) { if (q.op !== 'select') q.wantRows = true; return b; },
      eq(f, v) { q.filters.push(['eq', f, v]); return b; },
      gt(f, v) { q.filters.push(['gt', f, v]); return b; },
      in(f, v) { q.filters.push(['in', f, v]); return b; },
      not(f, _is, _null) { q.filters.push(['notnull', f]); return b; },
      order() { return b; }, limit() { return b; },
      single() { q.single = true; return b; },
      insert(r) { q.op = 'insert'; q.body = r; return b; },
      upsert(r, o) { q.op = 'upsert'; q.body = r; q.opts = o || null; return b; },
      update(r) { q.op = 'update'; q.body = r; return b; },
      then(res, rej) { try { res(run()); } catch (e) { rej(e); } },
    };
    return b;
  };
  return { admin: { from, rpc: async () => ({ data: null, error: null }) }, log };
}

function load(db, opts) {
  const { admin, log } = makeAdmin(db, opts || {});
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    Deno: { serve: (h) => { handler = h; }, env: { get: () => '' } },
    Request, Response, Headers, URL, TextEncoder, TextDecoder, Date, JSON, Math, Object, Array, String, Number, Set, Promise, RegExp,
    adminClient: () => admin, json,
    err: (m, s) => json({ error: m }, s || 400),
    handleOptions: (req) => (req.method === 'OPTIONS' ? new Response('ok') : null),
  };
  const strip = (s) => stripTypeScriptTypes(s.replace(/^import [^\n]*\n/gm, '').replace(/^export /gm, ''));
  vm.runInNewContext(strip(core) + '\n' + strip(src), ctx, { filename: path.basename(FILE) });
  if (!handler) throw new Error('Deno.serve was never called');
  return { handler, log };
}
const run = async (db, opts) => {
  const { handler, log } = load(db, opts);
  const res = await handler(new Request('https://x/functions/v1/suggest-sweep', { method: 'POST', body: '{}' }));
  return { status: res.status, body: await res.json(), log };
};

console.log('\n── the sweep, offered an item it already suggested ── ' + (OLD ? 'BASELINE, before the fix (must FAIL)' : 'the file as it is') + ' ──\n');

(async () => {
  {
    const db = DB();
    const before = JSON.stringify(db.suggestions[0]);
    const { status, body, log } = await run(db);
    const why = body.why || {};
    ck('[precondition] the real file ran and answered', status === 200 && body.engine, JSON.stringify(body).slice(0, 160));
    ck('[precondition] the real matcher took both items (restaurant, hotel) for the owner', body.candidates === 2, 'candidates ' + body.candidates);
    ck('the new item becomes a suggestion', body.created === 1, 'created ' + body.created);
    ck('the item already suggested is NOT counted as a failed insert', why.insert_failed === 0, JSON.stringify(why));
    ck('...and no error is reported for it', (body.errors || []).length === 0, JSON.stringify(body.errors));
    ck('...it is counted as already suggested', why.already_suggested === 1, JSON.stringify(why));
    const wm = log.filter((l) => l.table === 'sweep_state' && l.op === 'update');
    ck('THE WATERMARK MOVES, to the newest thing seen', body.watermark_moved === true && wm.length === 1 && wm[0].body.last_at === '2026-10-05T10:00:00Z',
       'watermark_moved ' + body.watermark_moved + ', updates ' + JSON.stringify(wm.map((w) => w.body)));
    // Not just its status: an upsert that MERGES keeps `status` (it is not in
    // the row sent) and rewrites everything else - every run would rewrite
    // every card. The row must be exactly as it was.
    const old = db.suggestions.find((s) => s.canonical_id === 'k-old');
    ck('the suggestion already made - here a DISMISSED one - is left exactly as it was', JSON.stringify(old) === before, JSON.stringify(old));
  }
  {
    // What must NOT change: a REAL failure still counts and still holds the watermark.
    const db = DB();
    const { body, log } = await run(db, { failWith: { canonical_id: 'k-new', code: '42501', message: 'permission denied for table suggestions' } });
    const wm = log.filter((l) => l.table === 'sweep_state' && l.op === 'update');
    ck('a REAL insert error is still counted as a failure', (body.why || {}).insert_failed === 1, JSON.stringify(body.why));
    ck('...is still reported', (body.errors || []).some((e) => /permission denied/.test(e)), JSON.stringify(body.errors));
    ck('...and still holds the watermark, so the next run retries', body.watermark_moved === false && wm.length === 0, 'updates ' + wm.length);
  }
  {
    // A second run after a good one: nothing new since the watermark.
    const db = DB();
    await run(db);
    db.sweep_state[0].last_at = '2026-10-05T10:00:00Z';
    const { body } = await run(db);
    ck('the next run sees nothing new and creates nothing', body.scanned === 0 && body.created === 0, JSON.stringify(body).slice(0, 160));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
