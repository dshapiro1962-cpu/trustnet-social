// answer-split-sim.js - an answer that names several things is stored as several things (5 Dec 2026).
//
// A test account asked dan for "a list of your favorit restaurants and places
// to visit in paris". He typed seven names into the answer page's one box:
// "Delit, maze de beyrouth, opera 9, musee grevin, musee de count, jardin du
// Luxembourg, hotel du palais bourbon". It was stored as ONE item, renamed
// "Delit" by the filing and filed as a restaurant; the other six lived only in
// its note. dan: "google knows to identify each item for what it is the app
// doesnt". The fix, decided in the doc "Answers with several things":
//   1  receive-response splits a TYPED list into separate answers - a small
//      model reads it, and keepAsTyped holds the model to the text: a name
//      must be in what was typed, and nothing typed may be left out, or the
//      answer is kept whole
//   2  each is filed on its own, AFTER the answerer is thanked
//      (EdgeRuntime.waitUntil)
//   3  the answer page shows one example and "+ Add another"
//
// RUNS THE REAL FILES:
//   1  supabase/functions/receive-response/index.ts in a vm (types stripped by
//      Node 24) over an in-memory database; its model answers as told per
//      case, and the filing is a recorder that can be HELD, so "thanked before
//      the filing" is made certain rather than waited for
//   2  web/respond.html in Chrome at 390px, its server calls recorded
//
//   node simulation_suite/answer-split-sim.js               the files as they are
//   node simulation_suite/answer-split-sim.js --old         fn-pre-split/ + respond.pre-r2.11.html - MUST FAIL
//   node simulation_suite/answer-split-sim.js --sabotage=N  N = 1..6 - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
if (!stripTypeScriptTypes) { console.log('SKIP: this Node cannot strip TypeScript'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 260))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const files = {
  fn: read(OLD ? path.join(__dirname, 'fn-pre-split', 'receive-response', 'index.ts') : path.join(REPO, 'supabase', 'functions', 'receive-response', 'index.ts')),
  page: read(OLD ? path.join(__dirname, 'respond.pre-r2.11.html') : path.join(REPO, 'web', 'respond.html')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['fn', '    if (!k || k.length > 120 || at < 0) continue;', '    if (!k || k.length > 120) continue;'],
  2: ['fn', '  return kept.length > 1 && left.length === 0 ? kept : [typed];', '  return kept.length > 1 ? kept : [typed];'],
  3: ['fn', '  if (!fromList && items.length === 1 && /[,;\\n]/.test(items[0].rec_name)) {', '  if (false) {'],
  4: ['fn', '  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(filing);\n  else await filing;', '  await filing;'],
  5: ['page', '  const asItems = names.length > 1 || (libFilledName && recName === libFilledName);', '  const asItems = false;'],
  6: ['fn', '  if (!fromList && items.length === 1', '  if (items.length === 1'],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = files[s[0]].split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  files[s[0]] = files[s[0]].replace(s[1], s[2]);
}
console.log('\n── an answer that names several things is stored as several things ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : 'the files as they are') + ' ──\n');

const DAN = 'Delit, maze de beyrouth, opera 9, musee grevin, musee de count, jardin du Luxembourg, hotel du palais bourbon';
const DAN7 = ['Delit', 'maze de beyrouth', 'opera 9', 'musee grevin', 'musee de count', 'jardin du Luxembourg', 'hotel du palais bourbon'];

// ── 1. the real receive-response ────────────────────────────────────────────
// One fresh world per call: a shared context between scenarios is a trap.
function world(modelSays, opts) {
  opts = opts || {};
  const db = {
    query_responses: [{ id: 'qr1', query_id: 'q1', member_id: 'm-dan', response_token: 'tok-1', token_used: false,
      token_expires_at: new Date(Date.now() + 86400000).toISOString(), degree: 1, is_anonymous: false }],
    queries: [{ id: 'q1', sent_by: 'u-asker', text: 'send me a list of your favorit restaurants and places to visit in paris' }],
    members: [{ id: 'm-dan', name: 'dan shapiro', linked_user_id: null }],
    canonicals: [], notifications: [],
  };
  const w = { db, modelCalls: [], filed: [], waited: [], replied: false };
  let open = null;
  w.gate = opts.hold ? new Promise((r) => { open = r; }) : Promise.resolve();
  w.release = () => { if (open) open(); };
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
    fetch: async (u, init) => {
      const body = JSON.parse((init && init.body) || '{}');
      w.modelCalls.push({ model: body.model, typed: ((body.messages || [])[1] || {}).content });
      if (modelSays === 'DOWN') return new Response('{}', { status: 500 });
      const said = typeof modelSays === 'function' ? modelSays(((body.messages || [])[1] || {}).content) : modelSays;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: said || [] }) } }] }), { status: 200 });
    },
    adminClient: () => ({ from, rpc: async () => ({ data: null, error: null }) }),
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null,
    enrichOne: async (key, input) => { await w.gate; w.filed.push(JSON.parse(JSON.stringify(input))); return { name: input.name, location: input.location, category: 'other', tags: [], search_doc: 'doc', resolved: false, kind: 'k' }; },
    embed: async () => null,
    enrichmentPatch: (e) => ({ kind: e.kind, search_doc: e.search_doc }),
    EdgeRuntime: { waitUntil: (p) => { w.waited.push(p); } },
  };
  vm.runInNewContext(stripTypeScriptTypes(files.fn.replace(/^import [^\n]*\n/gm, '')), ctx, { filename: 'receive-response/index.ts' });
  if (!handler) throw new Error('Deno.serve was never called');
  w.call = (body) => handler(new Request('https://x/functions/v1/receive-response', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: 'tok-1' }, body)) }))
    .then(async (r) => { w.replied = true; return { status: r.status, body: await r.json().catch(() => ({})) }; });
  w.settle = async () => { w.release(); await Promise.all(w.waited); };
  // EVERY answer row, empty names included: with the "must be in what was typed"
  // rule removed, an invented name comes out as an EMPTY extra answer, and a
  // filter on truthy names hid it (found by sabotage 1, 5 Dec).
  w.names = () => db.query_responses.filter((x) => typeof x.rec_name === 'string').map((x) => x.rec_name);
  return w;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function section1() {
  console.log('1  receive-response (the real server file)');
  // dan's own answer; the model gives one name in a different case, to show it is stored as typed.
  let w = world(DAN7.map((x) => (x === 'jardin du Luxembourg' ? 'Jardin Du Luxembourg' : x)));
  let r = await w.call({ rec_name: DAN, rec_location: 'Paris', rec_note: '' });
  await w.settle();
  ck('[precondition] the answer is accepted', r.status === 200 && r.body.success === true, JSON.stringify(r));
  ck('dan’s seven places become SEVEN answers', w.names().length === 7, JSON.stringify(w.names()));
  ck('...each named exactly as he typed it', JSON.stringify(w.names()) === JSON.stringify(DAN7), JSON.stringify(w.names()));
  ck('...each its own item, each in Paris', w.db.canonicals.length === 7 && w.db.canonicals.every((c) => c.location === 'Paris'), JSON.stringify(w.db.canonicals.map((c) => c.name + '@' + c.location)));
  ck('...each filed on its own, under its own name', JSON.stringify(w.filed.map((f) => f.name).sort()) === JSON.stringify(DAN7.slice().sort()), JSON.stringify(w.filed.map((f) => f.name)));
  ck('the asker is told "answered with 7 recommendations"', w.db.notifications.some((x) => / answered with 7 recommendations$/.test(x.body || '')), JSON.stringify(w.db.notifications.map((x) => x.body)));

  w = world((t) => (t.indexOf('מזנון') > -1 ? ['מזנון', 'הכרם', 'מוזיאון תל אביב'] : []));
  await w.call({ rec_name: 'מזנון, הכרם ומוזיאון תל אביב', rec_location: 'תל אביב' }); await w.settle();
  ck('a Hebrew list joined with ו is three answers', JSON.stringify(w.names()) === JSON.stringify(['מזנון', 'הכרם', 'מוזיאון תל אביב']), JSON.stringify(w.names()));

  w = world(['Delit', 'maze de beyrouth', 'Le Cinq']);
  await w.call({ rec_name: 'Delit, maze de beyrouth', rec_location: 'Paris' }); await w.settle();
  ck('a name the model invents is never stored', JSON.stringify(w.names()) === '["Delit","maze de beyrouth"]', JSON.stringify(w.names()));

  w = world(['Delit', 'maze de beyrouth']);
  await w.call({ rec_name: 'Delit, maze de beyrouth, musee grevin', rec_location: 'Paris' }); await w.settle();
  ck('a name the model leaves out is never lost: the answer is kept whole', JSON.stringify(w.names()) === '["Delit, maze de beyrouth, musee grevin"]', JSON.stringify(w.names()));

  w = world(['A. Wong']);
  await w.call({ rec_name: 'A. Wong, London' }); await w.settle();
  ck('[must not change] one place with its town after a comma stays one answer, as typed', JSON.stringify(w.names()) === '["A. Wong, London"]', JSON.stringify(w.names()));

  w = world('DOWN');
  r = await w.call({ rec_name: DAN, rec_location: 'Paris' }); await w.settle();
  ck('[must not change] with the model down, the answer is kept whole and accepted', r.body.success === true && JSON.stringify(w.names()) === JSON.stringify([DAN]), JSON.stringify(w.names()));

  w = world(['Hotel X', 'Paris']);
  await w.call({ items: [{ rec_name: 'Hotel X, Paris', rec_location: 'Paris' }] }); await w.settle();
  ck('an item sent from Saved is never split, and the model is not asked', JSON.stringify(w.names()) === '["Hotel X, Paris"]' && w.modelCalls.length === 0, JSON.stringify({ names: w.names(), asked: w.modelCalls.length }));

  w = world(['should not be asked']);
  await w.call({ rec_name: 'Masseria Morrone' }); await w.settle();
  ck('[must not change] one name with no list in it: stored as typed, the model not asked', JSON.stringify(w.names()) === '["Masseria Morrone"]' && w.modelCalls.length === 0, JSON.stringify({ names: w.names(), asked: w.modelCalls.length }));

  // THANKED BEFORE THE FILING. The filing is HELD until the reply has had its
  // chance: a race made certain, not waited for (waiting-card-sim, 26 Nov).
  w = world(DAN7, { hold: true });
  const pending = w.call({ rec_name: DAN, rec_location: 'Paris' });
  const first = await Promise.race([pending.then(() => 'replied'), sleep(700).then(() => 'still waiting')]);
  ck('the answerer is thanked while the filing is still held', first === 'replied' && w.filed.length === 0, first + ', filed ' + w.filed.length);
  await w.settle(); await pending;
  ck('...and the filing then runs for every item', w.filed.length === 7, 'filed ' + w.filed.length);
}

// ── 2. the real answer page ─────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
async function openPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { sent: [], errors: [] };
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/respond.html' || p === '/respond') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: files.page });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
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
const tryClick = async (pg, sel) => { try { await pg.click(sel, { timeout: 2500 }); return true; } catch (e) { return false; } };

async function section2() {
  console.log('\n2  the answer page (the real respond.html, Chrome at 390px)');
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); return; }
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    let s = await openPage(browser);
    const ph = await s.pg.getAttribute('#rec-name', 'placeholder').catch(() => null);
    ck('[precondition] the answer form is on screen', ph !== null, 'no #rec-name');
    ck('its example is one thing, not a list: "e.g. Hotel Montefiore"', ph === 'e.g. Hotel Montefiore', ph);
    await s.pg.fill('#rec-name', 'Delit').catch(() => {});
    const added1 = await tryClick(s.pg, '#add-another');
    await s.pg.keyboard.type('Mezze de Beyrouth').catch(() => {});
    await tryClick(s.pg, '#add-another');
    await s.pg.keyboard.type('Musée Grévin').catch(() => {});
    const boxes = await s.pg.evaluate(() => document.querySelectorAll('#rec-names input').length).catch(() => 0);
    ck('"+ Add another" puts a new name box under the last, with the cursor in it', added1 && boxes === 3, 'boxes ' + boxes);
    await s.pg.fill('#rec-location', 'Paris').catch(() => {});
    await s.pg.fill('#rec-note', 'My favourites').catch(() => {});
    await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(600);
    const b = s.w.sent[0] || {};
    ck('three boxes go to the server as three items', Array.isArray(b.items) && JSON.stringify(b.items.map((x) => x.rec_name)) === '["Delit","Mezze de Beyrouth","Musée Grévin"]', JSON.stringify(b));
    ck('...each with the shared town and note', Array.isArray(b.items) && b.items.every((x) => x.rec_location === 'Paris' && x.rec_note === 'My favourites'), JSON.stringify(b.items));
    ck('no error on the page', !s.w.errors.length, s.w.errors.join(' | '));
    await s.ctx.close();

    s = await openPage(browser);
    await s.pg.fill('#rec-name', DAN).catch(() => {});
    await s.pg.fill('#rec-location', 'Paris').catch(() => {});
    await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(600);
    const b2 = s.w.sent[0] || {};
    ck('[must not change] a list typed into one box goes as one typed answer, for the server to split', b2.rec_name === DAN && !b2.items, JSON.stringify(b2).slice(0, 200));
    await s.ctx.close();

    s = await openPage(browser);
    // Filled from Saved through the page's own click handler: a saved row is put
    // on screen and tapped, as the strip does for someone signed in.
    await s.pg.evaluate(() => {
      libMatches = [{ name: 'Hotel X, Paris', location: 'Paris', cat: 'travel', note: 'Lovely' }];
      document.getElementById('lib-strip').classList.remove('hidden');   // shown to someone signed in
      const row = document.createElement('div'); row.className = 'lib-row'; row.dataset.libI = '0'; row.textContent = 'Hotel X';
      document.getElementById('lib-results').appendChild(row);
    }).catch((e) => s.w.errors.push('setup: ' + e.message));
    await tryClick(s.pg, '.lib-row');
    await tryClick(s.pg, '#submit-btn'); await s.pg.waitForTimeout(600);
    const b3 = s.w.sent[0] || {};
    const filled = await s.pg.inputValue('#rec-name').catch(() => '');
    ck('[precondition] tapping the saved row filled the form', filled === 'Hotel X, Paris', 'name box: ' + filled + ' ' + s.w.errors.join(' | '));
    ck('one item filled from Saved goes as an item, so the server never splits it', Array.isArray(b3.items) && b3.items.length === 1 && b3.items[0].rec_name === 'Hotel X, Paris', JSON.stringify(b3).slice(0, 200));
    await s.ctx.close();
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally { await browser.close(); }
}

(async () => {
  await section1();
  await section2();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
