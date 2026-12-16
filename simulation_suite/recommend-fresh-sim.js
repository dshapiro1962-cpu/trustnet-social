// recommend-fresh-sim.js - a new Recommend starts empty (v0.107.4).
//
// dan, 16 Dec 2026, a screenshot of the computer app: he pressed Recommend on
// his ski circle and the screen opened with "Dyo Liskaria beach Leros" already
// picked - a recommendation he had sent earlier from his leros circle. Send
// would have sent it to the ski circle.
//
// The cause, read from the code: the item picked in Recommend lives on
// AppState.queryItemId. After a send it is KEPT on purpose - a second press
// re-sends that item, never a copy - but nothing ended it when the screen was
// left. Only "change", typing, or another pick cleared it. Leaving the screen
// now ends it (qForget, from showView), and with it a link read there, whose
// address and picture would otherwise go onto the next new thing saved - the
// Save sheet already starts clean when it opens (modalAddRec). A send that is
// still SAVING when the screen is closed no longer leaves its pick behind.
//
// What must not change: switching Ask / Recommend keeps the pick (USER-FLOWS
// #6), choosing another circle on the screen keeps it, and after a send the
// pick stays so a second press sends the same saved item, not a second copy.
//
// The REAL app in Chrome, signed in through the real boot, against a stateful
// stub (a write is there when the app reloads after a send - recommend-new-sim's
// trap). Phone at 390 x 664 and a computer at 1280 x 800, as dan's window.
// ONE browser, contexts one after another (no-parallel-browsers).
//
//   node simulation_suite/recommend-fresh-sim.js              the app as it is
//   node simulation_suite/recommend-fresh-sim.js --old        pre-v0.107.4/ - MUST FAIL
//   node simulation_suite/recommend-fresh-sim.js --sabotage=N N = 1..5 - MUST FAIL
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
let playwright = null;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) {}
if (!playwright) { console.log('no Playwright - skipping.'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 320))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let app = read(OLD ? path.join(__dirname, 'pre-v0.107.4', 'index.html') : path.join(REPO, 'web', 'index.html'));
// Counted, not assumed: a sabotage whose text is not there exactly once may
// change nothing and still call itself one (signout-sim, 7 Nov).
const SABOTAGES = {
  1: ["  if (AppState.currentView === 'query' && name !== 'query') qForget();\n", ''],
  2: ['  AppState.queryItemId = null;\n  Q_LINK_READ = \'\';', "  Q_LINK_READ = '';"],
  3: ["  Q_LINK_READ = '';\n  AppState._ingestUrl = null;\n  AppState._ingestImage = null;\n}", "  Q_LINK_READ = '';\n}"],
  4: ["    if (AppState.currentView === 'query') AppState.queryItemId = rec.id;", '    AppState.queryItemId = rec.id;'],
  5: ["  Q_LINK_READ = '';\n  AppState._ingestUrl = null;", '  AppState._ingestUrl = null;'],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = app.split(s[0]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  app = app.replace(s[0], s[1]);
  console.log('SABOTAGE ' + SAB + ': ' + s[0].split('\n')[0].trim().slice(0, 90));
}
const version = (app.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('recommend-fresh-sim - ' + (OLD ? 'BASELINE pre-v0.107.4 (must fail)' : 'web/index.html') + ' - ' + version);

// ── the stub: dan's leros and ski circles, a database that remembers ────────
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '00000000-0000-4000-8000-00000000da00';
const users = {};
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const NOW = new Date().toISOString();
const M = (id, cid, name, linked) => ({ id, owner_id: UID, circle_id: cid, name, avatar: name[0], avatar_color: 'var(--circle-2)', contact_method: 'email', contact_value: id + '@example.com',
  trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: linked, person_id: 'p-' + linked, created_at: NOW });
const MEMBERS = [M('m-l1', 'c-ler', 'dan test', 'u-1'), M('m-l2', 'c-ler', 'Tal', 'u-2'), M('m-s1', 'c-ski', 'dan test', 'u-1'), M('m-s2', 'c-ski', 'Noa', 'u-4')];
const CAN = (id, name, loc, kind) => ({ id, type: 'place', name, kind, category: null, location: loc, description: null, image_emoji: '📌', primary_category: 'outdoors', ai_tags: [],
  website_url: null, google_url: null, linkedin_url: null, image_url: null, phone: null, google_place_id: null, created_by: UID, search_doc: 'x' });
const REC = (id, kid, cid) => ({ id, owner_id: UID, canonical_id: kid, circle_id: cid, note: '', status: 'saved', rating: 0, tags: [], rec_date: '2026-11-01', created_at: NOW, shared_to_network: true });
const INGEST = { name: 'Bar Linked', url: 'https://barlinked.example/', image_url: 'https://img.example/bar.jpg', location: 'Tel Aviv', note: '', needs_review: false };

async function open(browser, size) {
  const phone = size === 'phone';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  const db = {
    canonicals: [CAN('k-dyo', 'Dyo Liskaria beach', 'Leros', 'beach'), CAN('k-pan', 'Panteli', 'Leros', 'beach'), CAN('k-val', 'Val Thorens', 'France', 'ski resort')],
    recommendations: [REC('r-dyo', 'k-dyo', 'c-ler'), REC('r-pan', 'k-pan', 'c-ler'), REC('r-val', 'k-val', 'c-ski')],
  };
  const w = { sends: [], writes: [], reads: 0, hold: null };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: app });
    // A page served old must be told it is current, or it reloads itself mid-run (sheets-sim, 2 Nov).
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let a = null; try { a = JSON.parse(req.postData() || 'null'); } catch (e) {}
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    const t = (p.match(/^\/rest\/v1\/([a-z_]+)$/) || [])[1];
    if (t && (m === 'POST' || m === 'PATCH')) {
      const rows = [].concat(a || []);
      w.writes.push({ table: t, rows });
      // THE RACE, MADE CERTAIN: scenario D holds the save until the screen is closed.
      if (t === 'recommendations' && w.hold) await w.hold.promise;
      if (db[t]) rows.forEach((r) => { const i = db[t].findIndex((x) => x.id === r.id); if (i > -1) db[t][i] = Object.assign({}, db[t][i], r); else db[t].push(Object.assign({ owner_id: UID, created_at: NOW }, r)); });
      return json([], 201);
    }
    if (p === '/rest/v1/rpc/send_rec_to_member') { w.sends.push(a); return json({ ok: true }); }
    if (p.endsWith('/functions/v1/ingest-link')) { w.reads++; return json(INGEST); }
    if (p.endsWith('/functions/v1/place-search')) return json({ places: [] });
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', phone: '+972500000009', joined_date: '2026-07-03', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([
      { id: 'c-ler', owner_id: UID, name: 'leros', domain: 'travel', description: '', color: 'var(--circle-3)', location: 'Leros', created_at: NOW, updated_at: NOW },
      { id: 'c-ski', owner_id: UID, name: 'ski', domain: 'outdoors', description: '', color: 'var(--circle-2)', location: '', created_at: NOW, updated_at: NOW }]);
    if (p === '/rest/v1/members' && m === 'GET') return json(MEMBERS);
    if (p === '/rest/v1/recommendations' && m === 'GET') return json(db.recommendations);
    if (p === '/rest/v1/canonicals' && m === 'GET') return json(db.canonicals);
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
  await pg.goto('https://trustnetsocial.com/'); await ready();
  await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
  await pg.reload(); let ok = await ready();
  ok = ok && await pg.waitForFunction(() => typeof AppState !== 'undefined' && AppState.userRecs && AppState.userRecs.length > 2
    && AppState.userCircles && AppState.userCircles.length === 2, null, { timeout: 20000 }).then(() => true, () => false);
  await pg.waitForTimeout(300);
  return { ctx, pg, w, ok, errors, phone };
}

// ── what a person presses ───────────────────────────────────────────────────
const T = { timeout: 8000 };
const click = (pg, sel) => pg.locator(sel).filter({ visible: true }).first().click(T);
async function toCircle(s, cid) {
  const pg = s.pg;
  if (await pg.evaluate(() => AppState.currentView === 'query')) await closeSheet(s);
  await click(pg, '[data-action="nav"][data-view="circles"]').catch((e) => { s.why = 'Circles: ' + e.message.slice(0, 80); });
  await click(pg, '[data-action="nav"][data-view="circle-detail"][data-circle-id="' + cid + '"]').catch((e) => { s.why = 'circle ' + cid + ': ' + e.message.slice(0, 80); });
  await pg.waitForSelector('[data-action="tn-go-query"][data-mode="recommend"][data-circle-id="' + cid + '"]', T).catch(() => {});
}
async function recommendFrom(s, cid) {
  await toCircle(s, cid);
  await click(s.pg, '[data-action="tn-go-query"][data-mode="recommend"][data-circle-id="' + cid + '"]').catch((e) => { s.why = 'Recommend on ' + cid + ': ' + e.message.slice(0, 80); });
  await s.pg.waitForSelector('#q-item-search', T).catch(() => {});
  await s.pg.waitForTimeout(300);
}
async function recommendFromPlus(s) {
  await click(s.pg, '.mfab').catch(() => {});
  await click(s.pg, '.modal [data-action="fab-recommend"]').catch((e) => { s.why = 'the + Recommend: ' + e.message.slice(0, 80); });
  await s.pg.waitForSelector('#q-item-search', T).catch(() => {});
  await s.pg.waitForTimeout(300);
}
async function closeSheet(s) {
  await click(s.pg, '[data-action="close-sheet"]').catch((e) => { s.why = 'close: ' + e.message.slice(0, 80); });
  await s.pg.waitForFunction(() => AppState.currentView !== 'query', null, T).catch(() => {});
  await s.pg.waitForTimeout(200);
}
async function type(s, text) {
  await s.pg.fill('#q-item-search', text).catch(() => {});
  await s.pg.dispatchEvent('#q-item-search', 'input').catch(() => {});
  await s.pg.waitForTimeout(150);
}
async function pickSaved(s, text, recId) {
  await type(s, text);
  await click(s.pg, '[data-action="q-pick-item"][data-rec-id="' + recId + '"]').catch((e) => { s.why = 'pick ' + recId + ': ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(150);
}
async function tickAll(s) {
  await s.pg.evaluate(() => { document.querySelectorAll('.qw-cb').forEach((b) => { if (!b.disabled && !b.checked) b.click(); }); }).catch(() => {});
}
async function pressSend(s) {
  const before = s.w.sends.length;
  await click(s.pg, '#q-send').catch((e) => { s.why = 'send: ' + e.message.slice(0, 80); });
  for (let i = 0; i < 40 && s.w.sends.length === before; i++) await s.pg.waitForTimeout(100);
  await s.pg.waitForFunction(() => ((document.getElementById('q-result') || {}).innerText || '').trim(), null, { timeout: 4000 }).catch(() => {});
  await s.pg.waitForTimeout(500);
}
// What the person sees on Recommend, and what the app would send.
const screen = (s) => s.pg.evaluate(() => ({
  view: AppState.currentView, mode: AppState.queryMode, item: AppState.queryItemId,
  picked: ((document.getElementById('q-item-picked') || {}).innerText || '').trim(),
  box: (document.getElementById('q-item-search') || {}).value,
  circle: (document.getElementById('q-circle') || {}).value,
  toast: ((document.getElementById('toast-container') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
})).catch((e) => ({ error: e.message }));
const sentOf = (s) => s.w.sends.map((x) => x.p_rec_id + '>' + x.p_member_id).sort();

async function run(browser) {
  // ── A. dan's case: sent from leros, then Recommend on ski ─────────────────
  console.log('A  phone: Dyo Liskaria sent from leros, then Recommend on ski');
  let s = await open(browser, 'phone');
  await recommendFrom(s, 'c-ler');
  await pickSaved(s, 'Dyo', 'r-dyo');
  await tickAll(s);
  await pressSend(s);
  ck('[precondition] signed in; Recommend from leros, Dyo Liskaria picked and sent to both leros friends', s.ok && sentOf(s).join() === 'r-dyo>m-l1,r-dyo>m-l2', JSON.stringify({ ok: s.ok, sent: sentOf(s), why: s.why }));
  let v = await screen(s);
  ck('[must not change] after the send it stays picked on the screen (a second press sends it, not a copy)', /Dyo Liskaria/.test(v.picked), JSON.stringify(v));
  await closeSheet(s);
  await recommendFrom(s, 'c-ski');
  v = await screen(s);
  ck('[precondition] Recommend opened from ski, on the ski circle', v.view === 'query' && v.mode === 'recommend' && v.circle === 'c-ski', JSON.stringify(v) + ' ' + (s.why || ''));
  ck('Recommend on ski opens EMPTY: nothing picked on screen, and nothing the app would send', v.picked === '' && v.box === '' && !v.item, JSON.stringify(v));
  const n = s.w.sends.length;
  await tickAll(s);
  await click(s.pg, '#q-send').catch(() => {});
  await s.pg.waitForTimeout(600);
  v = await screen(s);
  ck('...and Send there sends NOTHING to the ski circle, and asks what to recommend', s.w.sends.length === n && /Type what you/.test(v.toast), JSON.stringify({ sent: sentOf(s).slice(n), toast: v.toast }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── B. picked, never sent, closed; opened again from the + ────────────────
  console.log('\nB  phone: picked, not sent, closed - then the +');
  s = await open(browser, 'phone');
  await recommendFrom(s, 'c-ler');
  await pickSaved(s, 'Pant', 'r-pan');
  v = await screen(s);
  ck('[precondition] Panteli picked on leros', /Panteli/.test(v.picked), JSON.stringify(v) + ' ' + (s.why || ''));
  await closeSheet(s);
  await recommendFromPlus(s);
  v = await screen(s);
  ck('closed without sending, the + opens Recommend empty', v.view === 'query' && v.picked === '' && !v.item, JSON.stringify(v) + ' ' + (s.why || ''));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── C. something NEW typed and sent (saved first), closed, opened again ───
  console.log('\nC  phone: something new typed and sent, then Recommend on ski');
  s = await open(browser, 'phone');
  await recommendFrom(s, 'c-ler');
  await type(s, 'Kiosk Aleph');
  await tickAll(s);
  await pressSend(s);
  const newRec = ((s.w.writes.find((x) => x.table === 'recommendations') || { rows: [] }).rows[0] || {}).id;
  ck('[precondition] Kiosk Aleph saved first, then sent to leros', !!newRec && sentOf(s).join() === newRec + '>m-l1,' + newRec + '>m-l2', JSON.stringify({ newRec, sent: sentOf(s), why: s.why }));
  await recommendFrom(s, 'c-ski');
  v = await screen(s);
  ck('Recommend on ski opens empty: Kiosk Aleph is not carried over', v.view === 'query' && v.picked === '' && !v.item, JSON.stringify(v));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── D. closed WHILE it saves ─────────────────────────────────────────────
  console.log('\nD  phone: Send pressed, the screen closed while it is still saving');
  s = await open(browser, 'phone');
  await recommendFrom(s, 'c-ler');
  await type(s, 'Kiosk Bet');
  await tickAll(s);
  let release; s.w.hold = { promise: new Promise((r) => { release = r; }) };
  await click(s.pg, '#q-send').catch(() => {});
  const held = await s.pg.waitForFunction(() => /Saving/.test((document.getElementById('q-send') || {}).textContent || ''), null, T).then(() => true, () => false);
  await closeSheet(s);
  const closed = await s.pg.evaluate(() => AppState.currentView).catch(() => '');
  release(); s.w.hold = null;
  for (let i = 0; i < 40 && s.w.sends.length < 2; i++) await s.pg.waitForTimeout(100);
  await s.pg.waitForTimeout(800);
  ck('[precondition] the save was HELD, the screen closed during it, and the send still went', held && closed !== 'query' && s.w.sends.length === 2, JSON.stringify({ held, closed, sent: sentOf(s), why: s.why }));
  await recommendFrom(s, 'c-ski');
  v = await screen(s);
  ck('the next Recommend opens empty: a send closed mid-save leaves no pick behind', v.view === 'query' && v.picked === '' && !v.item, JSON.stringify(v));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── E. a link read, then the screen closed ────────────────────────────────
  console.log('\nE  phone: a link read on Recommend, closed without sending');
  s = await open(browser, 'phone');
  await recommendFrom(s, 'c-ler');
  await type(s, 'https://barlinked.example/');
  await s.pg.waitForFunction(() => (document.getElementById('q-item-search') || {}).value === 'Bar Linked', null, T).catch(() => {});
  v = await screen(s);
  ck('[precondition] the link was read once and its name is in the box', s.w.reads === 1 && v.box === 'Bar Linked', JSON.stringify({ reads: s.w.reads, box: v.box }));
  await closeSheet(s);
  await recommendFrom(s, 'c-ski');
  await type(s, 'Kiosk Gimel');
  await tickAll(s);
  await pressSend(s);
  const kg = s.w.writes.filter((x) => x.table === 'canonicals').map((x) => x.rows.find((r) => r.name === 'Kiosk Gimel')).filter(Boolean)[0];
  ck('[precondition] Kiosk Gimel, typed on ski, was saved', !!kg, JSON.stringify(s.w.writes.map((x) => x.table)));
  ck('...WITHOUT the website and picture of the link read on the screen before', !!kg && !kg.website_url && !kg.image_url, JSON.stringify(kg && { website_url: kg.website_url, image_url: kg.image_url }));
  await closeSheet(s);
  await recommendFrom(s, 'c-ler');
  await type(s, 'https://barlinked.example/');
  await s.pg.waitForFunction(() => (document.getElementById('q-item-search') || {}).value === 'Bar Linked', null, T).catch(() => {});
  v = await screen(s);
  ck('the same link pasted into a new Recommend is read again, and fills the box', s.w.reads === 2 && v.box === 'Bar Linked', JSON.stringify({ reads: s.w.reads, box: v.box }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── F, G, H. what must not change, on one open screen ────────────────────
  console.log('\nF-H  phone: what stays while the screen stays open');
  s = await open(browser, 'phone');
  await recommendFromPlus(s);
  await pickSaved(s, 'Dyo', 'r-dyo');
  await click(s.pg, '#q-mode-ask').catch(() => {});
  await s.pg.waitForTimeout(200);
  await click(s.pg, '#q-mode-rec').catch(() => {});
  await s.pg.waitForTimeout(250);
  v = await screen(s);
  ck('[must not change] Ask and back to Recommend: Dyo Liskaria is still picked, on the screen', v.mode === 'recommend' && /Dyo Liskaria/.test(v.picked) && v.item === 'r-dyo', JSON.stringify(v) + ' ' + (s.why || ''));
  await click(s.pg, '.q-circle-option[data-circle-id="c-ski"]').catch(() => {});
  await s.pg.waitForTimeout(250);
  v = await screen(s);
  ck('[must not change] another circle chosen on the screen: still picked', v.circle === 'c-ski' && /Dyo Liskaria/.test(v.picked) && v.item === 'r-dyo', JSON.stringify(v));
  await click(s.pg, '[data-action="q-clear-item"]').catch(() => {});
  await type(s, 'Kiosk Dalet');
  await tickAll(s);
  await pressSend(s);
  const kd = s.w.writes.filter((x) => x.table === 'recommendations').map((x) => x.rows[0] && x.rows[0].id);
  await tickAll(s);
  await pressSend(s);
  const recWrites = s.w.writes.filter((x) => x.table === 'recommendations').length;
  ck('[must not change] something new sent, then Send pressed again: the SAME saved item goes, no second copy is saved',
    kd.length === 1 && recWrites === 1 && sentOf(s).length === 4 && sentOf(s).every((x) => x.indexOf(kd[0] + '>') === 0), JSON.stringify({ saved: kd, recWrites, sent: sentOf(s) }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── I. dan's window: the computer ────────────────────────────────────────
  console.log('\nI  computer (1280 x 800): leros, then ski; then the sidebar');
  s = await open(browser, 'computer');
  await recommendFrom(s, 'c-ler');
  await pickSaved(s, 'Dyo', 'r-dyo');
  await tickAll(s);
  await pressSend(s);
  ck('[precondition] on a computer: Dyo Liskaria sent from leros', s.ok && sentOf(s).join() === 'r-dyo>m-l1,r-dyo>m-l2', JSON.stringify({ ok: s.ok, sent: sentOf(s), why: s.why }));
  await recommendFrom(s, 'c-ski');
  v = await screen(s);
  ck('Recommend on ski, on a computer, opens empty', v.view === 'query' && v.circle === 'c-ski' && v.picked === '' && !v.item, JSON.stringify(v) + ' ' + (s.why || ''));
  await pickSaved(s, 'Val', 'r-val');
  await click(s.pg, '.nav-item[data-view="home"]').catch((e) => { s.why = 'sidebar Home: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(250);
  await click(s.pg, '.nav-item[data-view="query"]').catch((e) => { s.why = 'sidebar Ask or recommend: ' + e.message.slice(0, 80); });
  await s.pg.waitForSelector('#q-item-search', T).catch(() => {});
  await s.pg.waitForTimeout(250);
  v = await screen(s);
  ck('picked, then Home, then the sidebar\'s Ask or recommend: empty', v.view === 'query' && v.picked === '' && !v.item, JSON.stringify(v) + ' ' + (s.why || ''));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true });
  try { await run(browser); } catch (e) { ck('the run completed', false, e.message); } finally { await browser.close(); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FATAL ' + e.message); process.exit(1); });
