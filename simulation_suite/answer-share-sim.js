// answer-share-sim.js - "Untick to send it to them only" keeps an answer to the asker (5 Dec 2026).
//
// The answer page has said, since v0.52.0 (10 Aug 2026): "Trustnet may suggest
// it to people in their circles who like this kind of thing. Untick to send it
// to them only." Its value was NEVER SENT. The line that sends it was written
// into the test copy of the page (simulation_suite/respond_script.js), never
// into web/respond.html; the server takes a missing value as "shared"; so all
// 79 answers on the live database (read 5 Dec) were stored shared, and the
// suggestion sweep - the one reader of query_responses.shared_to_network -
// could offer any of them to people in the asker's circles. suggestions-sim's
// check "the answer page SENDS the value" read the copy and passed; pointed at
// the real page on 8 Nov it failed, and the sim exits 0 with failures, so
// nobody saw.
//
// The app's own answer from Saved had the same hole through a second door: it
// sent no setting at all, so a thing kept to yourself in Saved was stored as a
// shared answer. dan: "go" (all four parts).
//
// RUNS THE REAL FILES:
//   1  supabase/functions/receive-response/index.ts in a vm (types stripped by
//      Node 24) over an in-memory database that keeps every row
//   2  web/respond.html in Chrome at 390px: the box ticked and unticked, with
//      one name, "+ Add another" and a name filled from Saved; and the request
//      the page REALLY SENT is then put through the real server of section 1
//   3  web/index.html in Chrome at 390px, signed in through the real boot:
//      Answer from Saved with one shared and one private thing, Send pressed,
//      and that request through the real server too
//
//   node simulation_suite/answer-share-sim.js               the files as they are
//   node simulation_suite/answer-share-sim.js --old         respond.pre-r2.12.html + fn-pre-share/ + pre-v0.106.3/ - MUST FAIL
//   node simulation_suite/answer-share-sim.js --sabotage=N  N = 1..4 - MUST FAIL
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
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 260))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const files = {
  fn: read(OLD ? path.join(__dirname, 'fn-pre-share', 'receive-response', 'index.ts') : path.join(REPO, 'supabase', 'functions', 'receive-response', 'index.ts')),
  page: read(OLD ? path.join(__dirname, 'respond.pre-r2.12.html') : path.join(REPO, 'web', 'respond.html')),
  app: read(OLD ? path.join(__dirname, 'pre-v0.106.3', 'index.html') : path.join(REPO, 'web', 'index.html')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['page', '  payload.shared_to_network = shareBox ? shareBox.checked : true;', '  payload.shared_to_network = true;'],
  2: ['fn', '        : body.shared_to_network !== false,', '        : true,'],
  3: ['fn', '      shared_to_network: typeof items[i].shared_to_network === "boolean"', '      shared_to_network: false'],
  4: ['app', "      shared_to_network: x.rec.sharedToNetwork !== false };", "      shared_to_network: true };"],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = files[s[0]].split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  files[s[0]] = files[s[0]].replace(s[1], s[2]);
}
const version = (files.app.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('\n── "Untick to send it to them only" keeps an answer to the asker ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : 'the files as they are') + ' ──\n');

const DAN = 'Delit, maze de beyrouth, opera 9, musee grevin, musee de count, jardin du Luxembourg, hotel du palais bourbon';
const DAN7 = ['Delit', 'maze de beyrouth', 'opera 9', 'musee grevin', 'musee de count', 'jardin du Luxembourg', 'hotel du palais bourbon'];

// ── the real receive-response, one fresh world per call ─────────────────────
// A shared context between scenarios is a trap (version-check-sim, 6 Oct).
function world(token) {
  token = token || 'tok-1';
  const db = {
    query_responses: [{ id: 'qr1', query_id: 'q1', member_id: 'm-dan', response_token: token, token_used: false,
      token_expires_at: new Date(Date.now() + 86400000).toISOString(), degree: 1, is_anonymous: false }],
    queries: [{ id: 'q1', sent_by: 'u-asker', text: 'send me a list of your favorit restaurants and places to visit in paris' }],
    members: [{ id: 'm-dan', name: 'dan shapiro', linked_user_id: null }],
    canonicals: [], notifications: [],
  };
  const w = { db, waited: [] };
  let n = 0;
  const from = (table) => {
    const q = { op: 'select', filters: [], row: null, patch: null, one: false, back: false };
    const api = {
      select() { if (q.op === 'insert') q.back = true; return api; },
      eq(c, v) { q.filters.push([c, v]); return api; },
      single() { q.one = true; return api; }, maybeSingle() { q.one = true; return api; },
      insert(r) { q.op = 'insert'; q.row = r; return api; },
      update(p) { q.op = 'update'; q.patch = p; return api; },
      then(res, rej) {
        try {
          const rows = (db[table] || []).filter((x) => q.filters.every(([c, v]) => x[c] === v));
          if (q.op === 'insert') {
            const row = Object.assign({ id: table + '-' + (++n) }, q.row);
            db[table].push(row);
            return res({ data: q.back ? (q.one ? { id: row.id } : [{ id: row.id }]) : null, error: null });
          }
          if (q.op === 'update') { rows.forEach((x) => Object.assign(x, q.patch)); return res({ data: null, error: null }); }
          return res(q.one ? (rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'no rows' } }) : { data: rows, error: null });
        } catch (e) { return rej ? rej(e) : res({ data: null, error: { message: e.message } }); }
      },
    };
    return api;
  };
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => (k === 'OPENAI_API_KEY' ? 'sk-test' : undefined) } },
    Request, Response, Headers, URL, JSON, String, Number, Math, Array, Object, Promise, Set, Date, AbortController, setTimeout, clearTimeout,
    crypto: { randomUUID: () => 'uuid-' + (++n) },
    // The splitting model: reads dan's seven Paris places as seven, anything else as one.
    fetch: async (u, init) => {
      const typed = ((JSON.parse((init && init.body) || '{}').messages || [])[1] || {}).content || '';
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: typed === DAN ? DAN7 : [typed] }) } }] }), { status: 200 });
    },
    adminClient: () => ({ from, rpc: async () => ({ data: null, error: null }) }),
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null,
    enrichOne: async (key, input) => ({ name: input.name, location: input.location, category: 'other', tags: [], search_doc: 'doc', resolved: false, kind: 'k' }),
    embed: async () => null,
    enrichmentPatch: (e) => ({ kind: e.kind, search_doc: e.search_doc }),
    EdgeRuntime: { waitUntil: (p) => { w.waited.push(p); } },
  };
  vm.runInNewContext(stripTypeScriptTypes(files.fn.replace(/^import [^\n]*\n/gm, '')), ctx, { filename: 'receive-response/index.ts' });
  if (!handler) throw new Error('Deno.serve was never called');
  w.call = (body) => handler(new Request('https://x/functions/v1/receive-response', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: token }, body)) }))
    .then(async (r) => { const out = { status: r.status, body: await r.json().catch(() => ({})) }; await Promise.all(w.waited); return out; });
  // EVERY answer row, each with its flag exactly as stored (answer-split-sim:
  // a filter on truthy names once hid an empty extra row).
  w.rows = () => db.query_responses.filter((x) => typeof x.rec_name === 'string').map((x) => [x.rec_name, x.shared_to_network]);
  w.told = () => db.notifications.length;
  return w;
}
const flags = (w) => JSON.stringify(w.rows());
const all = (w, v, n) => { const r = w.rows(); return r.length === n && r.every((x) => x[1] === v); };

async function section1() {
  console.log('1  receive-response (the real server file)');
  let w = world();
  let r = await w.call({ rec_name: 'Masseria Morrone', shared_to_network: false });
  ck('[precondition] the answer is accepted', r.status === 200 && r.body.success === true, JSON.stringify(r));
  ck('[must not change] one name, the box unticked: stored NOT shared', all(w, false, 1), flags(w));
  ck('[must not change] ...and the asker is still told', w.told() === 1, 'notifications ' + w.told());

  w = world(); await w.call({ rec_name: DAN, rec_location: 'Paris', shared_to_network: false });
  ck('[must not change] a typed list split into seven: EVERY one of the seven stored NOT shared', all(w, false, 7), flags(w));

  w = world(); await w.call({ items: [{ rec_name: 'Delit' }, { rec_name: 'Mezze de Beyrouth' }, { rec_name: 'Musée Grévin' }], shared_to_network: false });
  ck('[must not change] three names from "+ Add another", unticked: all three NOT shared', all(w, false, 3), flags(w));

  w = world(); await w.call({ rec_name: 'Masseria Morrone' });
  ck('[must not change] nothing said about sharing (an older page): shared, the default', all(w, true, 1), flags(w));

  w = world(); await w.call({ rec_name: 'Masseria Morrone', shared_to_network: true });
  ck('[must not change] the box left ticked: shared', all(w, true, 1), flags(w));

  // Each thing from Saved carries its own setting, and it wins.
  w = world(); await w.call({ items: [{ rec_name: 'Masseria Morrone', shared_to_network: true }, { rec_name: 'Borgo Egnazia', shared_to_network: false }] });
  ck('items with their own settings: each stored with ITS OWN', flags(w) === '[["Masseria Morrone",true],["Borgo Egnazia",false]]', flags(w));
  w = world(); await w.call({ items: [{ rec_name: 'Borgo Egnazia', shared_to_network: false }], shared_to_network: true });
  ck('...an item’s own setting wins over the answer’s', flags(w) === '[["Borgo Egnazia",false]]', flags(w));
}

// ── Chrome ──────────────────────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const tryClick = async (pg, sel) => { try { await pg.click(sel, { timeout: 2500 }); return true; } catch (e) { return false; } };

async function openAnswerPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { sent: [], errors: [] };
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/respond.html' || p === '/respond') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: files.page });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (p.endsWith('/response-meta')) return json({ requester_name: 'dd', query_text: 'send me a list of your favorit restaurants and places to visit in paris' });
    if (p.endsWith('/receive-response')) { let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) {} w.sent.push(b); return json({ success: true, stored: 1, answerer_on_trustnet: false }); }
    if (p.indexOf('/rest/v1/') >= 0) return json([]);
    return json({});
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => w.errors.push(String(e.message)));
  await pg.goto('https://trustnetsocial.com/respond.html?t=tok-1');
  await pg.waitForFunction(() => { const f = document.getElementById('form-view'); return f && !f.classList.contains('hidden'); }, null, { timeout: 15000 }).catch(() => {});
  return { ctx, pg, w };
}
// Unticked by pressing the words beside the box, as a person does: the label wraps the box.
const untick = (pg) => tryClick(pg, '#share-h');

async function section2(browser) {
  console.log('\n2  the answer page (the real respond.html, Chrome at 390px)');
  let s = await openAnswerPage(browser);
  const box0 = await s.pg.evaluate(() => { const b = document.getElementById('rec-share'); const r = b && b.getBoundingClientRect();
    return b ? { checked: b.checked, seen: r.width > 0 && r.height > 0, words: document.getElementById('share-s').textContent } : null; }).catch(() => null);
  ck('[precondition] the box is on the form, ticked, and says what unticking does', !!box0 && box0.checked && box0.seen && /Untick to send it to dd only/.test(box0.words), JSON.stringify(box0));
  await s.pg.fill('#rec-name', 'Masseria Morrone').catch(() => {});
  await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(500);
  const b1 = s.w.sent[0] || {};
  ck('left ticked: the page says SHARED', b1.shared_to_network === true, JSON.stringify(b1));
  await s.ctx.close();

  s = await openAnswerPage(browser);
  await s.pg.fill('#rec-name', 'Masseria Morrone').catch(() => {});
  await untick(s.pg);
  const off = await s.pg.evaluate(() => !document.getElementById('rec-share').checked).catch(() => false);
  ck('[precondition] pressing the words unticks the box', off, 'still ticked');
  await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(500);
  const b2 = s.w.sent[0] || {};
  ck('unticked, one name: the page says NOT shared', b2.shared_to_network === false, JSON.stringify(b2));
  await s.ctx.close();

  s = await openAnswerPage(browser);
  await s.pg.fill('#rec-name', DAN).catch(() => {});
  await s.pg.fill('#rec-location', 'Paris').catch(() => {});
  await untick(s.pg);
  await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(500);
  const b3 = s.w.sent[0] || {};
  ck('unticked, a list typed into one box: NOT shared', b3.rec_name === DAN && b3.shared_to_network === false, JSON.stringify(b3).slice(0, 220));
  await s.ctx.close();

  s = await openAnswerPage(browser);
  await s.pg.fill('#rec-name', 'Delit').catch(() => {});
  await tryClick(s.pg, '#add-another'); await s.pg.keyboard.type('Mezze de Beyrouth').catch(() => {});
  await tryClick(s.pg, '#add-another'); await s.pg.keyboard.type('Musée Grévin').catch(() => {});
  await untick(s.pg);
  await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(500);
  const b4 = s.w.sent[0] || {};
  ck('unticked, three names from "+ Add another": NOT shared', Array.isArray(b4.items) && b4.items.length === 3 && b4.shared_to_network === false, JSON.stringify(b4).slice(0, 220));
  await s.ctx.close();

  s = await openAnswerPage(browser);
  await s.pg.evaluate(() => {
    libMatches = [{ name: 'Hotel X, Paris', location: 'Paris', cat: 'travel', note: 'Lovely' }];
    document.getElementById('lib-strip').classList.remove('hidden');   // shown to someone signed in
    const row = document.createElement('div'); row.className = 'lib-row'; row.dataset.libI = '0'; row.textContent = 'Hotel X';
    document.getElementById('lib-results').appendChild(row);
  }).catch((e) => s.w.errors.push('setup: ' + e.message));
  await tryClick(s.pg, '.lib-row');
  await untick(s.pg);
  await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(500);
  const b5 = s.w.sent[0] || {};
  ck('unticked, a name filled from Saved: NOT shared', Array.isArray(b5.items) && b5.items.length === 1 && b5.shared_to_network === false, JSON.stringify(b5).slice(0, 220));
  ck('no error on the page', !s.w.errors.length, s.w.errors.join(' | '));
  await s.ctx.close();

  // WHAT THE PAGE REALLY SENT, THROUGH THE REAL SERVER. Two halves that each
  // look right can still disagree about a field's name.
  let w = world(); await w.call(b3);
  ck('end to end: the unticked typed list is stored as seven answers, none shared', all(w, false, 7), flags(w));
  w = world(); await w.call(b4);
  ck('end to end: the unticked three are stored as three answers, none shared', all(w, false, 3), flags(w));
  w = world(); await w.call(b1);
  ck('[must not change] end to end: left ticked, stored shared', all(w, true, 1), flags(w));
}

// ── 3. the real app: Answer from Saved ──────────────────────────────────────
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
const UID = '00000000-0000-4000-8000-0000000000d1';
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
async function section3(browser) {
  console.log('\n3  the app’s Answer from Saved (the real index.html, Chrome at 390px, signed in) ' + version);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { log: [], answers: [] };
  const now = new Date().toISOString();
  const html = Buffer.from(files.app, 'utf8');
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    // A page served old must be told it is current, or it reloads itself mid-run (sheets-sim, 2 Nov).
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname, m = req.method();
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let body = ''; try { body = req.postData() || ''; } catch (e) { body = ''; }
    w.log.push({ m, p });
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    if (p.endsWith('/functions/v1/search-library')) return json({ engine: 'x', reranked: true, ids: ['r1', 'r2'], items: [{ rec_id: 'r1', why: 'meaning' }, { rec_id: 'r2', why: 'meaning' }] });
    if (p.endsWith('/functions/v1/receive-response')) { let b = {}; try { b = JSON.parse(body); } catch (e) {} w.answers.push(b); return json({ success: true, stored: (b.items || []).length }); }
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'Dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: UID, name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/recommendations' && m === 'GET') return json([
      { id: 'r1', owner_id: UID, canonical_id: 'k1', circle_id: 'c1', note: 'Stay at least three nights.', status: 'saved', rating: 5, tags: [], rec_date: '2026-11-20', created_at: now, shared_to_network: true },
      { id: 'r2', owner_id: UID, canonical_id: 'k2', circle_id: 'c1', note: 'Only for us.', status: 'saved', rating: 5, tags: [], rec_date: '2026-11-21', created_at: now, shared_to_network: false }]);
    if (p === '/rest/v1/canonicals' && m === 'GET') return json([
      { id: 'k1', type: 'place', name: 'Masseria Morrone', location: 'Ostuni, Italy', primary_category: 'travel', kind: 'hotel', created_by: UID, search_doc: 'x' },
      { id: 'k2', type: 'place', name: 'Borgo Egnazia', location: 'Fasano, Italy', primary_category: 'travel', kind: 'hotel', created_by: UID, search_doc: 'x' }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(String(e.message)));
  const ready = async () => {
    await pg.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return pg.evaluate(async () => !!(await sb.auth.getSession()).data.session).catch(() => false);
  };
  try {
    await pg.goto('https://trustnetsocial.com/'); await ready();
    await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
    await pg.reload(); const ok = await ready(); await pg.waitForTimeout(800);
    // A SCREEN CHECK MUST WAIT FOR THE LOADING SCREEN AND REQUIRE A REAL SESSION (join-link-sim, 7 Oct).
    const kept = await pg.evaluate(() => (AppState.userRecs || []).map((r) => r.id + ':' + r.sharedToNetwork).join(',')).catch(() => '');
    ck('[precondition] signed in, with one shared and one private thing in Saved', ok && kept === 'r1:true,r2:false', 'session ' + ok + ', recs ' + kept);
    // The screen a person reaches from the Inbox's "answer from Saved".
    await pg.evaluate(() => { showView('answer-lib', { token: 'tok-abc', question: 'Traveling to Puglia in June - where to stay?', who: 'Tom Adler', when: new Date().toISOString() }); }).catch((e) => errors.push('open: ' + e.message));
    await pg.waitForSelector('#al-send:not([disabled])', { timeout: 5000 }).catch(() => {});
    const label = await pg.textContent('#al-send').catch(() => '');
    ck('[precondition] both things are offered, both ticked', /Send 2 to Tom/.test(label || ''), label);
    await tryClick(pg, '#al-send'); await pg.waitForTimeout(700);
    const a = w.answers[0] || {};
    const got = (a.items || []).map((x) => [x.rec_name, x.shared_to_network]);
    ck('[must not change] both are sent, named as saved', (a.items || []).length === 2 && got[0][0] === 'Masseria Morrone' && got[1][0] === 'Borgo Egnazia', JSON.stringify(a).slice(0, 220));
    ck('each goes with its OWN Saved setting: shared, and kept to yourself', JSON.stringify(got) === '[["Masseria Morrone",true],["Borgo Egnazia",false]]', JSON.stringify(got));
    const sv = world('tok-abc'); await sv.call(a);
    ck('end to end, through the real server: the private one is stored NOT shared', flags(sv) === '[["Masseria Morrone",true],["Borgo Egnazia",false]]', flags(sv));
    ck('no error in the app', !errors.length, errors.join(' | '));
  } catch (e) {
    ck('section 3 completed', false, e.message);
  } finally { await ctx.close(); }
}

(async () => {
  await section1();
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); }
  else {
    const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
    try { await section2(browser); } catch (e) { ck('section 2 completed', false, e.message); }
    try { await section3(browser); } catch (e) { ck('section 3 completed', false, e.message); }
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
