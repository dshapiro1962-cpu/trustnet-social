// place-id-sim.js - a place is known by Google's id, and only the id is kept (0064, v0.105.0).
//
// dan, 29 Nov 2026: "fix the id". Before this, a place was a name and a town in
// free text: two branches with one name were one item, one place under two
// spellings was two. And the enricher replaced what the person typed with
// Google's name and address, permanently - which Google's terms do not allow
// (they allow keeping a place's id, and nothing else it returns).
//
// RUNS THE REAL FILES:
//   1  the whole of supabase/functions/_shared/enrich_core.ts, types stripped
//      by Node 24's module.stripTypeScriptTypes, in a vm whose fetch answers as
//      OpenAI and Google's Places text search answer (recorded, never real)
//   2  the real findExistingCanonical, lifted out of web/index.html
//   3  the real librarianCommit, lifted the same way, with the server call recorded
//   4  the live database, READ ONLY: the column 0064 adds is there
//
//   node simulation_suite/place-id-sim.js               the files as they are
//   node simulation_suite/place-id-sim.js --old         fn-pre-0064/ + pre-v0.105.0/ - MUST FAIL
//   node simulation_suite/place-id-sim.js --sabotage=N  N = 1..4, one mechanism removed - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 240))); } };

let core = fs.readFileSync(OLD ? path.join(__dirname, 'fn-pre-0064', 'enrich_core.ts') : path.join(REPO, 'supabase/functions/_shared/enrich_core.ts'), 'utf8').replace(/\r\n/g, '\n');
let page = fs.readFileSync(OLD ? path.join(__dirname, 'pre-v0.105.0', 'index.html') : path.join(REPO, 'web/index.html'), 'utf8').replace(/\r\n/g, '\n');

// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['core', '  if (e.placeId) patch.google_place_id = e.placeId;\n', ''],
  2: ['core', 'const place = (anchor && !picked)', 'const place = anchor'],
  3: ['page', '    if (placeId && c.googlePlaceId && c.googlePlaceId !== placeId) return false;\n', ''],
  4: ['page', "    place_id: can.googlePlaceId || '',\n", ''],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const src = s[0] === 'core' ? core : page;
  const n = src.split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  if (s[0] === 'core') core = core.replace(s[1], s[2]); else page = page.replace(s[1], s[2]);
}

console.log('\n── a place is known by Google’s id, and only the id is kept ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : 'the files as they are') + ' ──\n');

// ── 1. the real enricher ─────────────────────────────────────────────────
const GOOGLE = { name: 'Abu Hassan (Ali Karavan)', formatted_address: 'HaDolphin St 1, Tel Aviv-Yafo, Israel',
  types: ['restaurant', 'food'], place_id: 'ChIJAbuHassanFromSearch01' };
const calls = { google: [], ground: 0, ai: 0 };
function fakeFetch(url, opts) {
  const u = String(url);
  const reply = (o) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(o) });
  if (u.indexOf('maps.googleapis.com/maps/api/place/textsearch') > -1) {
    calls.google.push(decodeURIComponent((u.match(/query=([^&]*)/) || [])[1] || ''));
    return reply({ results: [GOOGLE] });
  }
  if (u.indexOf('api.openai.com/v1/chat/completions') > -1) {
    const body = JSON.parse((opts && opts.body) || '{}');
    if (body.web_search_options) { calls.ground++; return reply({ choices: [{ message: { content: 'Abu Hassan is a hummus restaurant in Jaffa, Tel Aviv.' } }] }); }
    calls.ai++;
    return reply({ choices: [{ message: { content: JSON.stringify({ name: 'Abu Hassan', kind: 'hummus restaurant', category: 'dining', location: 'Jaffa, Tel Aviv', tags: ['hummus', 'jaffa'] }) } }] });
  }
  return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
}
let E;
try {
  const js = stripTypeScriptTypes(core).replace(/^export /gm, '');
  const ctx = vm.createContext({ fetch: fakeFetch, console, JSON, Math, Date, encodeURIComponent, decodeURIComponent, Promise, String, Array, Object, Number, RegExp,
    Deno: { env: { get: (k) => (k === 'GOOGLE_PLACES_API_KEY' ? 'test-key' : undefined) } } });
  vm.runInContext(js + '\n;globalThis.__E = { enrichOne, enrichmentPatch };', ctx, { filename: 'enrich_core.ts' });
  E = ctx.__E;
} catch (e) { ck('the real enrich_core.ts runs', false, e.message); }

const enrich = async (input) => {
  calls.google = []; calls.ground = 0; calls.ai = 0;
  const e = await E.enrichOne('KEY', Object.assign({ note: '', location: '', query_text: '' }, input));
  return { e, patch: E.enrichmentPatch(e, null), google: calls.google.slice() };
};

(async () => {
  if (E) {
    console.log('1  the enricher (the real file)');
    let r = await enrich({ name: 'Abu Hassan', location: 'Tel Aviv' });
    ck('[precondition] the lookup ran and agreed with the town', r.google.length === 1 && r.e.resolved === true, JSON.stringify({ google: r.google, resolved: r.e.resolved }));
    ck('a place Google recognises keeps Google’s id', r.e.placeId === GOOGLE.place_id, String(r.e.placeId));
    ck('...and the write carries it (google_place_id)', r.patch.google_place_id === GOOGLE.place_id, JSON.stringify(r.patch.google_place_id));
    ck('Google’s NAME does not replace the one the person typed', r.patch.name !== GOOGLE.name, r.patch.name);
    ck('Google’s ADDRESS is not kept as the location', r.patch.location !== GOOGLE.formatted_address, r.patch.location);

    r = await enrich({ name: 'Abu Hassan', location: 'Tel Aviv', place_id: 'ChIJPickedFromTheListX2' });
    ck('a place the person PICKED keeps that id', r.e.placeId === 'ChIJPickedFromTheListX2' && r.patch.google_place_id === 'ChIJPickedFromTheListX2', JSON.stringify({ e: r.e.placeId, patch: r.patch.google_place_id }));
    ck('...and Google is not searched again (it could pick another branch)', r.google.length === 0, r.google.join(' | '));

    r = await enrich({ name: 'Abu Hassan', location: 'Tel Aviv', place_id: "x'; drop table" });
    ck('something that is not a place id is ignored, and the search runs as usual', r.google.length === 1 && r.patch.google_place_id === GOOGLE.place_id, JSON.stringify({ google: r.google.length, id: r.patch.google_place_id }));

    r = await enrich({ name: 'Abu Hassan', location: 'Haifa' });
    ck('a hit that contradicts the town is discarded: no id from it', !r.patch.google_place_id, JSON.stringify(r.patch.google_place_id));

    r = await enrich({ name: 'Brown' });
    ck('with nothing to go on, Google is not asked and no id is written',
       r.google.length === 0 && !('google_place_id' in r.patch), JSON.stringify({ google: r.google.length, keys: Object.keys(r.patch).filter((k) => /place/.test(k)) }));
  }

  // ── 2 + 3. the real app functions ──────────────────────────────────────
  const lift = (name) => {
    const at = page.indexOf('function ' + name + '(');
    if (at < 0) return null;
    const open = page.indexOf('{', at);
    let d = 0;
    for (let i = open; i < page.length; i++) { if (page[i] === '{') d++; else if (page[i] === '}') { d--; if (!d) return page.slice(at, i + 1); } }
    return null;
  };
  const posted = [];
  const app = vm.createContext({
    AppState: { isDemoMode: false, currentView: 'home',
      userCanonicals: [
        { id: 'c1', name: 'Abu Hassan', location: 'Tel Aviv', googlePlaceId: 'ChIJAbuHassanFromSearch01' },
        { id: 'c2', name: 'Port Said', location: 'Tel Aviv', googlePlaceId: '' },
      ],
      canonicalById(id) { return this.userCanonicals.find((c) => c.id === id) || null; } },
    fnPost: (fn, body) => { posted.push({ fn, body }); return Promise.resolve({ entity: { placeId: 'ChIJFromTheServer000003' } }); },
    toast: () => {}, renderApp: () => {}, console,
  });
  console.log('\n2  recognising a place (the real findExistingCanonical)');
  const fec = lift('findExistingCanonical');
  ck('[precondition] findExistingCanonical is in the page', !!fec);
  if (fec) {
    vm.runInContext(fec, app);
    const find = (n, l, p) => { const c = vm.runInContext('findExistingCanonical', app)(n, l, p); return c ? c.id : null; };
    ck('the same place under another name is the SAME item (by its id)', find('Abu Hassan (Ali Karavan)', '', 'ChIJAbuHassanFromSearch01') === 'c1', find('Abu Hassan (Ali Karavan)', '', 'ChIJAbuHassanFromSearch01'));
    ck('another branch with the same name is a DIFFERENT item', find('Abu Hassan', 'Tel Aviv', 'ChIJAnotherBranch00004') === null, find('Abu Hassan', 'Tel Aviv', 'ChIJAnotherBranch00004'));
    ck('without an id, the old rule still holds (same name, same town)', find('Port Said', 'Tel Aviv', '') === 'c2', find('Port Said', 'Tel Aviv', ''));
  }

  console.log('\n3  filing sends the picked place (the real librarianCommit)');
  const lc = lift('librarianCommit');
  ck('[precondition] librarianCommit is in the page', !!lc);
  if (lc) {
    vm.runInContext(lc, app);
    vm.runInContext("AppState.userCanonicals.push({ id: 'c3', name: 'Grotta Palazzese', location: 'Polignano a Mare', googlePlaceId: 'ChIJPickedGrotta000005', hasSearchDoc: false })", app);
    await vm.runInContext("librarianCommit('c3', { note: '' })", app);
    const b = (posted.find((p) => p.fn === 'librarian') || {}).body || {};
    ck('the server is told which place was picked', b.place_id === 'ChIJPickedGrotta000005', JSON.stringify(b.place_id));
    ck('...and the id the server settles on is remembered', vm.runInContext("AppState.canonicalById('c3').googlePlaceId", app) === 'ChIJFromTheServer000003');
  }

  // ── 4. the live database, read only ─────────────────────────────────────
  console.log('\n4  the database (read only)');
  try {
    const { Client } = require(path.join(REPO, 'tools', 'node_modules', 'pg'));
    const url = fs.readFileSync(path.join(REPO, '.env.local'), 'utf8').match(/TRUSTNET_DB_URL\s*=\s*(.+)/)[1].trim().replace(/^["']|["']$/g, '');
    const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
    await c.connect(); await c.query('begin read only');
    const col = await c.query("select 1 from information_schema.columns where table_schema='public' and table_name='canonicals' and column_name='google_place_id'");
    const idx = await c.query("select 1 from pg_indexes where schemaname='public' and indexname='canonicals_google_place_id_idx'");
    await c.query('rollback'); await c.end();
    ck('canonicals.google_place_id exists (0064 applied)', col.rows.length === 1);
    ck('...with its index', idx.rows.length === 1);
  } catch (e) { console.log('  skip  no database here: ' + e.message.slice(0, 80)); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
