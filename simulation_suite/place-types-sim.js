// place-types-sim.js - a place picked from Google's list is filed as what Google says it is (v0.106.1).
//
// dan, 1 Dec 2026: added Chacoli, a restaurant in Tel Aviv, by picking it from
// the place list. It was saved with its Google id - and filed as "other", with
// no kind and no tags. Measured live the same day: the AI step works (Cafe
// Italya, the King David Hotel and Chacoli WITH a note all came back right);
// given only "Chacoli" and "Tel Aviv-Yafo, Israel" the web search found nothing
// and the model obeyed its rule not to guess. A picked place is never looked up
// again (v0.105.0), so nothing told it what the list had already said:
// "restaurant". No kind also means no suggestions: the sweep's first gate is a kind.
//
// RUNS THE REAL FILES:
//   0  supabase/functions/place-search/index.ts in a vm (types stripped by Node 24)
//   1  the whole of supabase/functions/_shared/enrich_core.ts in a vm whose
//      fetch answers as OpenAI and Places do - the AI modelled on what the live
//      one did today: no evidence, a blank kind; "restaurant" in the evidence,
//      a restaurant. Also with the AI DOWN, where only the types can decide.
//   2  supabase/functions/librarian/index.ts in a vm over an in-memory database
//   3  THE REAL APP in Chrome at 390px against a recording stub: pick, save,
//      and read what the filing carries off the wire
//
//   node simulation_suite/place-types-sim.js               the files as they are
//   node simulation_suite/place-types-sim.js --old         fn-pre-place-types/ + pre-v0.106.1/ - MUST FAIL
//   node simulation_suite/place-types-sim.js --sabotage=N  N = 1..5, one mechanism removed - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
if (!stripTypeScriptTypes) { console.log('SKIP: this Node cannot strip TypeScript'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 240))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const B = path.join(__dirname, 'fn-pre-place-types');
const F = path.join(REPO, 'supabase', 'functions');
const files = {
  search: read(OLD ? path.join(B, 'place-search', 'index.ts') : path.join(F, 'place-search', 'index.ts')),
  core: read(OLD ? path.join(B, '_shared', 'enrich_core.ts') : path.join(F, '_shared', 'enrich_core.ts')),
  lib: read(OLD ? path.join(B, 'librarian', 'index.ts') : path.join(F, 'librarian', 'index.ts')),
  page: read(OLD ? path.join(__dirname, 'pre-v0.106.1', 'index.html') : path.join(REPO, 'web', 'index.html')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['core', '  const pickedCategory = categoryForTypes(placeTypes);\n  if (pickedCategory) category = pickedCategory;\n', ''],
  2: ['core', '  const evidence = [web, placeSays].filter(Boolean).join(" ");', '  const evidence = web;'],
  3: ['lib', '    if (!(row.created_by === userId && asked)) input.place_types = [];\n', ''],
  4: ['page', "    place_types: (can.googlePlaceId && can._placeTypes) ? can._placeTypes : [],\n", ''],
  5: ['search', 'p.types.filter((t: unknown) => typeof t === "string" && /^[a-z_]{2,40}$/.test(t))', 'p.types.filter((t: unknown) => true)'],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = files[s[0]].split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  files[s[0]] = files[s[0]].replace(s[1], s[2]);
}
const version = (files.page.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('\n── a picked place is filed as what Google says it is ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : version) + ' ──\n');

const CHACOLI = 'ChIJzR-iXgBNHRUR92oIpgbfTek';

// ── 0. place-search ─────────────────────────────────────────────────────────
async function section0() {
  console.log('0  place-search (the real server file)');
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ctx = { console: { log() {}, error() {} }, Request, Response, URL, JSON, String, Number, Math, Array, Object, Promise, encodeURIComponent,
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => (k === 'GOOGLE_PLACES_API_KEY' ? 'SECRET-PLACES-KEY' : undefined) } },
    fetch: async () => new Response(JSON.stringify({ status: 'OK', predictions: [
      { place_id: CHACOLI, description: 'Chacoli, Tel Aviv-Yafo, Israel', types: ['restaurant', 'food', 'point_of_interest', 'establishment', 'NOT A TYPE', 7, '<b>x</b>'],
        structured_formatting: { main_text: 'Chacoli', secondary_text: 'Tel Aviv-Yafo, Israel' } }] }), { status: 200 }),
    getUserId: async () => 'u1', json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
  vm.runInNewContext(stripTypeScriptTypes(files.search.replace(/^import [^\n]*\n/gm, '')), ctx, { filename: 'place-search/index.ts' });
  const r = await handler(new Request('https://x/functions/v1/place-search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: 'Chacoli' }) }));
  const b = await r.json().catch(() => ({}));
  const p = (b.places || [])[0] || {};
  ck('[precondition] the list still gives the place, its name and where it is', p.place_id === CHACOLI && p.name === 'Chacoli' && /Tel Aviv/.test(p.where || ''), JSON.stringify(p));
  ck('each place comes with what Google says it is ("restaurant")', Array.isArray(p.types) && p.types.indexOf('restaurant') > -1, JSON.stringify(p.types));
  ck('...and only words shaped like Google’s types, never anything else it sent', Array.isArray(p.types) && p.types.join(',') === 'restaurant,food,point_of_interest,establishment', JSON.stringify(p.types));
}

// ── 1. the enricher ─────────────────────────────────────────────────────────
let E = null;
const seen = { aiUser: [], google: 0 };
let aiDown = false, googleTypes = ['lodging'];
function fakeFetch(url, opts) {
  const u = String(url);
  const reply = (o) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(o) });
  if (u.indexOf('maps.googleapis.com/maps/api/place/textsearch') > -1) {
    seen.google++;
    return reply({ results: [{ name: 'Somewhere', formatted_address: 'Tel Aviv-Yafo, Israel', types: googleTypes, place_id: 'ChIJFromTextSearch0001' }] });
  }
  if (u.indexOf('api.openai.com/v1/chat/completions') > -1) {
    if (aiDown) return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
    const body = JSON.parse((opts && opts.body) || '{}');
    // What the live web search said for "Chacoli" + "Tel Aviv-Yafo, Israel" today.
    if (body.web_search_options) return reply({ choices: [{ message: { content: 'NOT FOUND' } }] });
    const user = JSON.parse((body.messages || [])[1] ? body.messages[1].content : '{}');
    seen.aiUser.push(user);
    // The live model, as measured today: evidence of a restaurant -> a
    // restaurant; no evidence and a bare proper noun -> it does not guess.
    const ev = String(user.EVIDENCE || '');
    const out = /restaurant/i.test(ev)
      ? { name: user.name, kind: 'restaurant', category: 'dining', location: user.location, tags: ['restaurant', 'basque', 'tel aviv'] }
      : { name: user.name, kind: '', category: 'other', location: user.location, tags: [] };
    return reply({ choices: [{ message: { content: JSON.stringify(out) } }] });
  }
  return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
}
try {
  const ctx = vm.createContext({ fetch: fakeFetch, console, JSON, Math, Date, encodeURIComponent, decodeURIComponent, Promise, String, Array, Object, Number, RegExp,
    Deno: { env: { get: (k) => (k === 'GOOGLE_PLACES_API_KEY' ? 'test-key' : undefined) } } });
  vm.runInContext(stripTypeScriptTypes(files.core).replace(/^export /gm, '') + '\n;globalThis.__E = { enrichOne, enrichmentPatch };', ctx, { filename: 'enrich_core.ts' });
  E = ctx.__E;
} catch (e) { ck('the real enrich_core.ts runs', false, e.message); }
const enrich = async (input, opts) => {
  seen.aiUser = []; seen.google = 0; aiDown = !!(opts && opts.aiDown); googleTypes = (opts && opts.googleTypes) || ['lodging'];
  const e = await E.enrichOne('KEY', Object.assign({ note: '', location: '', query_text: '' }, input));
  return { e, patch: E.enrichmentPatch(e, null), ev: String((seen.aiUser[0] || {}).EVIDENCE || ''), google: seen.google };
};
async function section1() {
  if (!E) return;
  console.log('\n1  the enricher (the real file)');
  const chacoli = { name: 'Chacoli', location: 'Tel Aviv-Yafo, Israel', place_id: CHACOLI };
  let r = await enrich(chacoli);
  ck('[precondition] today’s case: picked, no types -> "other", no kind (what dan saw)', r.patch.primary_category === 'other' && !r.patch.kind && r.google === 0, JSON.stringify({ cat: r.patch.primary_category, kind: r.patch.kind, google: r.google }));

  r = await enrich(Object.assign({ place_types: ['restaurant', 'food', 'point_of_interest', 'establishment'] }, chacoli));
  ck('picked WITH Google’s types: filed as dining', r.patch.primary_category === 'dining', r.patch.primary_category);
  ck('...the AI is told what Google says this exact place is', /Google Maps lists this exact place as: restaurant, food, point of interest, establishment/.test(r.ev), r.ev || '(no evidence)');
  ck('...so it gets a kind ("restaurant") and tags, and can be suggested', r.patch.kind === 'restaurant' && (r.patch.ai_tags || []).length > 0, JSON.stringify({ kind: r.patch.kind, tags: r.patch.ai_tags }));
  ck('...still the picked place, and Google is still not searched again', r.patch.google_place_id === CHACOLI && r.google === 0, JSON.stringify({ id: r.patch.google_place_id, google: r.google }));

  r = await enrich(Object.assign({ place_types: ['restaurant', 'food'] }, chacoli), { aiDown: true });
  ck('with the AI DOWN, Google’s types alone still file it as dining', r.patch.primary_category === 'dining', r.patch.primary_category);

  r = await enrich({ name: 'Chacoli', place_types: ['restaurant', 'food'] });
  ck('types WITHOUT a pick are ignored: nothing to say they belong to this thing', r.patch.primary_category === 'other' && !/Google Maps lists/.test(r.ev), JSON.stringify({ cat: r.patch.primary_category, ev: r.ev }));

  r = await enrich(Object.assign({ place_types: ['restaurant; drop table', 'RESTAURANT', 'x', 42] }, chacoli));
  ck('words not shaped like Google’s types never reach the AI or the category', r.patch.primary_category === 'other' && !/Google Maps lists/.test(r.ev), JSON.stringify({ cat: r.patch.primary_category, ev: r.ev }));

  r = await enrich({ name: 'Somewhere', location: 'Tel Aviv' }, { googleTypes: ['lodging'] });
  ck('[must not change] a place found by text search still takes its category from its types', r.google === 1 && r.patch.primary_category === 'travel', JSON.stringify({ google: r.google, cat: r.patch.primary_category }));
}

// ── 2. the librarian ────────────────────────────────────────────────────────
const ME = 'user-dan', MAYA = 'user-maya';
function loadLibrarian() {
  const db = {
    canonicals: [
      { id: 'k-mine', name: 'Chacoli', location: 'Tel Aviv-Yafo, Israel', created_by: ME, google_place_id: CHACOLI },
      { id: 'k-maya-held', name: 'Cafelix', location: 'Tel Aviv', created_by: MAYA, google_place_id: 'ChIJCafelixPlace002' },
    ],
    recommendations: [{ id: 'r1', owner_id: ME, canonical_id: 'k-maya-held' }, { id: 'r2', owner_id: ME, canonical_id: 'k-mine' }],
  };
  const enriched = [];
  const from = (table) => {
    const q = { filters: [], op: 'select', one: false };
    const api = {
      select() { return api; }, limit() { return api; }, order() { return api; }, in() { return api; },
      eq(c, v) { q.filters.push([c, v]); return api; }, maybeSingle() { q.one = true; return api; },
      update() { q.op = 'update'; return api; }, insert() { q.op = 'insert'; return api; }, upsert() { q.op = 'upsert'; return api; },
      then(res) {
        if (q.op !== 'select') return res({ data: null, error: null });
        const r = (db[table] || []).filter((x) => q.filters.every(([c, v]) => x[c] === v))
          .map((x) => (table === 'recommendations' ? Object.assign({ canonicals: db.canonicals.find((k) => k.id === x.canonical_id) || null }, x) : x));
        return res({ data: q.one ? (r[0] || null) : r, error: null });
      },
    };
    return api;
  };
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ctx = { console: { log() {}, error() {}, warn() {} },
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => (k === 'OPENAI_API_KEY' ? 'sk-test' : undefined) } },
    Request, Response, Headers, URL, JSON, String, Number, Math, Array, Object, Promise, Set,
    fetch: async () => new Response('{}'), adminClient: () => ({ from }),
    getUserId: async (req) => req.headers.get('x-test-user') || null,
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null,
    norm: (s) => String(s || '').trim().toLowerCase(),
    enrichOne: async (key, input) => { enriched.push(JSON.parse(JSON.stringify(input))); return { name: input.name, location: input.location, category: 'dining', tags: [], search_doc: 'doc', resolved: true, kind: '', placeId: input.place_id || null }; },
    embed: async () => null, enrichmentPatch: (e) => ({ name: e.name }) };
  vm.runInNewContext(stripTypeScriptTypes(files.lib.replace(/^import [^\n]*\n/gm, '')), ctx, { filename: 'librarian/index.ts' });
  return { handler, enriched };
}
async function file(user, body) {
  const w = loadLibrarian();   // one fresh world per call: a shared context is a trap
  const r = await w.handler(new Request('https://x/functions/v1/librarian', { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-user': user }, body: JSON.stringify(body) }));
  return { status: r.status, input: w.enriched[0] || null };
}
async function section2() {
  console.log('\n2  the librarian (the real file)');
  const T = ['restaurant', 'food'];
  let r = await file(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Chacoli', place_id: CHACOLI, place_types: T });
  ck('the maker’s own pick: its types reach the enricher', r.status === 200 && r.input && JSON.stringify(r.input.place_types) === JSON.stringify(T), JSON.stringify(r.input && r.input.place_types));
  r = await file(ME, { mode: 'commit', canonical_id: 'k-maya-held', name: 'Cafelix', place_id: 'ChIJCafelixPlace002', place_types: ['lodging'] });
  ck('someone else’s item: my types are dropped (I cannot refile it as something else)', r.status === 200 && r.input && (r.input.place_types || []).length === 0, JSON.stringify(r.input && r.input.place_types));
  r = await file(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Chacoli', place_types: ['lodging'] });
  ck('types with no pick in the request are dropped, even for the maker', r.status === 200 && r.input && (r.input.place_types || []).length === 0, JSON.stringify(r.input && r.input.place_types));
  r = await file(ME, { mode: 'commit', canonical_id: 'k-mine', name: 'Chacoli', place_id: CHACOLI, place_types: ['restaurant', '<script>', 'A B'] });
  ck('...and only words shaped like Google’s types are passed on', r.input && JSON.stringify(r.input.place_types) === '["restaurant"]', JSON.stringify(r.input && r.input.place_types));
}

// ── 3. the real app ─────────────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
function mint() {
  const id = '00000000-0000-4000-8000-0000000000d1', exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: id, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { log: [] };
  const now = new Date().toISOString();
  const html = Buffer.from(files.page, 'utf8');
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let body = ''; try { body = req.postData() || ''; } catch (e) { body = ''; }
    w.log.push({ m, p: p + (u.search || ''), body: String(body).slice(0, 4000) });
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    const uid = me.id;
    if (p === '/functions/v1/place-search') return json({ places: [
      { place_id: CHACOLI, name: 'Chacoli', where: 'Tel Aviv-Yafo, Israel', types: ['restaurant', 'food', 'point_of_interest', 'establishment'] }] });
    if (p === '/functions/v1/librarian') return json({ entity: { name: 'Chacoli', location: 'Tel Aviv-Yafo, Israel', category: 'dining', tags: [] } });
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: uid, name: 'Dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: uid, name: 'Food', domain: 'dining', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => w.log.push({ m: 'PAGEERROR', p: String(e.message) }));
  const ready = async () => {
    await pg.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return pg.evaluate(async () => !!(await sb.auth.getSession()).data.session);
  };
  await pg.goto('https://trustnetsocial.com/'); await ready();
  await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
  await pg.reload(); const ok = await ready(); await pg.waitForTimeout(800);
  return { ctx, pg, w, ok };
}
const press = async (pg, sel) => { try { await pg.click(sel, { timeout: 2500 }); return true; } catch (e) { return false; } };
async function addChacoli(browser, typeOn) {
  const s = await open(browser);
  await s.pg.evaluate(() => { showView('library'); openModal('add-rec'); });
  await s.pg.waitForTimeout(400);
  await s.pg.fill('#ar-name', 'Chaco').catch(() => {});
  await s.pg.waitForTimeout(900);
  const listed = await s.pg.evaluate(() => document.querySelectorAll('.tn-place-opt').length);
  await press(s.pg, '.tn-place-opt');
  await s.pg.waitForTimeout(200);
  if (typeOn) { await s.pg.fill('#ar-name', 'Chacoli by the port').catch(() => {}); await s.pg.waitForTimeout(400); }
  await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(200);
  await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(200);
  await press(s.pg, '.ar-circle-opt[data-circle-id="c1"]');
  const n0 = s.w.log.length;
  await press(s.pg, '#ar-save'); await s.pg.waitForTimeout(2200);
  const wire = s.w.log.slice(n0);
  const lib = (wire.find((l) => /\/functions\/v1\/librarian/.test(l.p)) || {}).body || '';
  const cans = wire.filter((l) => /^\/rest\/v1\/canonicals/.test(l.p) && l.m !== 'GET').map((l) => l.body).join(' ');
  const errors = s.w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p);
  await s.ctx.close();
  return { ok: s.ok, listed, lib, cans, errors };
}
async function section3() {
  console.log('\n3  the real app');
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); return; }
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    let r = await addChacoli(browser, false);
    ck('[precondition] the real app booted signed in, and the list offered Chacoli', r.ok && r.listed === 1, JSON.stringify({ ok: r.ok, listed: r.listed }));
    ck('[precondition] picking it and saving files it as the picked place', /"place_id":"ChIJzR-iXgBNHRUR92oIpgbfTek"/.test(r.lib), r.lib.slice(0, 200) || '(no filing)');
    ck('...and the filing carries what Google said it is', /"place_types":\["restaurant","food","point_of_interest","establishment"\]/.test(r.lib), r.lib.slice(0, 300) || '(no filing)');
    ck('[must not change] the types are never written into the item itself', r.cans !== '' && !/place_?types|_placeTypes/i.test(r.cans), r.cans.slice(0, 200) || '(no item write)');
    ck('no error on the page', !r.errors.length, r.errors.join(' | '));
    r = await addChacoli(browser, true);
    ck('typing on after the pick: the filing carries no place and no types', r.lib !== '' && !/ChIJzR-iXgBNHRUR92oIpgbfTek/.test(r.lib) && !/"place_types":\["/.test(r.lib), r.lib.slice(0, 300) || '(no filing)');
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally { await browser.close(); }
}

(async () => {
  await section0();
  await section1();
  await section2();
  await section3();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
