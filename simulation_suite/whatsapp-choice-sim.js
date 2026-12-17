// whatsapp-choice-sim.js - a WhatsApp friend gets a recommendation from
// Trustnet OR from your own WhatsApp, and a whole WhatsApp group can get it
// from you (v0.108.0).
//
// dan, 17 Dec 2026, after seeing the template Trustnet's number sends: "cant
// the message arrive from the recommender", then "we should have both options
// : send from Trusnet, and tap-to-send available", and "go with all
// recommendations build 1 & 2" (the doc "WhatsApp recommendations: from
// Trustnet, from you, and to a group").
//
// Part 1. A switch, "WhatsApp friends get it: From Trustnet / From my
// WhatsApp", shows only when someone ticked was added with a phone number and
// is not on Trustnet. It starts on From my WhatsApp and is kept on the device.
// From my WhatsApp: those friends skip send-rec; each gets a button that opens
// YOUR WhatsApp in your chat with them, the whole message written (the place,
// your note, its links, THEIR OWN invitation). They are not counted as sent -
// Trustnet cannot know you pressed Send - and stay ticked. A pressed button
// says so. The Save sheet stays open on its buttons (it closed and lost them).
// From Trustnet: as v0.107.2. Email friends and friends on Trustnet: unchanged.
//
// Part 2. "Share to a WhatsApp group" opens WhatsApp with NO number (its list
// of chats), the message carrying the CIRCLE's invitation link: the circle on
// screen on Recommend, the item's own on Send from Saved. Nothing is sent in
// the app and send-rec is not called. WHATSAPP MUST OPEN IN THE PRESS ITSELF
// (an iPhone refuses an app opened after the page waited), so the circle's
// link is fetched beforehand; when it is not here yet, or the thing was just
// typed and must be saved first, the press prepares and an Open WhatsApp
// button appears instead - it never opens a window after waiting.
// Chrome allows a late window.open that Safari refuses, so this sim records
// whether each window.open happened INSIDE the press (a listener on window
// marks the press from its first capture to its last bubble).
//
// The REAL app in Chrome, signed in through the real boot, against a stub that
// remembers writes and answers send-rec, create_personal_invite and the
// circle's link. Phone 390 x 664, and dan's computer window 1280 x 800.
// Send from Saved and the Save sheet are opened with openModal, as
// rec-delivery-sim and recommend-new-sim open them. ONE browser, contexts one
// after another (no-parallel-browsers). Not here: WhatsApp itself, and whether
// an iPhone keeps the app when you come back from it - a real phone.
//
//   node simulation_suite/whatsapp-choice-sim.js              the app as it is
//   node simulation_suite/whatsapp-choice-sim.js --old        pre-v0.108.0/ - MUST FAIL
//   node simulation_suite/whatsapp-choice-sim.js --sabotage=N N = 1..10 - MUST FAIL
//   node simulation_suite/whatsapp-choice-sim.js --shot=DIR   pictures of each screen
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
const SHOT = (process.argv.find((a) => a.indexOf('--shot=') === 0) || '').split('=')[1] || '';
let playwright = null;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) {}
if (!playwright) { console.log('no Playwright - skipping.'); process.exit(2); }
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 360))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let app = read(OLD ? path.join(__dirname, 'pre-v0.108.0', 'index.html') : path.join(REPO, 'web', 'index.html'));
// Counted, not assumed: a sabotage whose text is not there exactly once may
// change nothing and still call itself one (signout-sim, 7 Nov).
const SABOTAGES = {
  // From my WhatsApp still hands WhatsApp friends to send-rec
  1: ['  const byServer = offApp.filter(function(m) { return !m.linkedUserId && !yours(m); });', '  const byServer = offApp.filter(function(m) { return !m.linkedUserId; });'],
  // the switch starts on From Trustnet
  2: ["  try { return localStorage.getItem(TN_WA_WAY_KEY) === 'trustnet' ? 'trustnet' : 'me'; }\n  catch (e) { return 'me'; }", "  try { return localStorage.getItem(TN_WA_WAY_KEY) === 'me' ? 'me' : 'trustnet'; }\n  catch (e) { return 'trustnet'; }"],
  // the group message goes without the circle's link
  3: ['  const link = tnGroupLinkHere(circleId);\n  const circle = link', "  const link = '';\n  const circle = link"],
  // the Save sheet closes and its buttons go with it
  4: ['    if (r.manual) {\n      renderApp();', '    if (false) {\n      renderApp();'],
  // a friend left to your WhatsApp is counted as sent
  5: ['      if (yours(m)) byYou.push(m.name);', '      if (yours(m)) { byYou.push(m.name); sent.push({ id: m.id, name: m.name }); }'],
  // the group press never opens WhatsApp itself
  6: ['  if (rec && (!circleId || tnGroupLinkHere(circleId))) {', '  if (false) {'],
  // a window opened after waiting, as Safari refuses
  7: ["  btn.textContent = label;\n  if (out) {\n    out.innerHTML = '<div style=\"margin-top:6px;\">Ready", "  btn.textContent = label;\n  window.open(tnGroupMessageUrl(rec, can, circleId), 'tn_ext');\n  if (out) {\n    out.innerHTML = '<div style=\"margin-top:6px;\">Ready"],
  // the switch shows whoever is ticked
  8: ['    const need = tnWaWayTargets(el.dataset.scope).some(function(t) { return tnWaFriend(t.memberId); });', '    const need = true;'],
  // a pressed button does not say so
  9: ["      waTap.textContent = '\\u2713 ' + waTap.textContent;\n", ''],
  // the list of people may shrink again
  10: ["+ '<div style=\"flex:none;max-height:300px;", "+ '<div style=\"max-height:300px;"],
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
console.log('whatsapp-choice-sim - ' + (OLD ? 'BASELINE pre-v0.108.0 (must fail)' : 'web/index.html') + ' - ' + version);

// ── the stub: dan's ski and leros circles ───────────────────────────────────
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
const M = (id, cid, name, method, value, linked) => ({ id, owner_id: UID, circle_id: cid, name, avatar: name[0], avatar_color: 'var(--circle-2)', contact_method: method, contact_value: value,
  trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: linked, person_id: 'p-' + id, created_at: NOW });
// Noa is on Trustnet; Gal was added by email; Maya and Omer by phone.
const MEMBERS = [
  M('m-app', 'c-ski', 'Noa', 'whatsapp', '+972503333333', 'u-4'),
  M('m-mail', 'c-ski', 'Gal', 'email', 'gal@example.com', null),
  M('m-wa1', 'c-ski', 'Maya', 'whatsapp', '+972501111111', null),
  M('m-wa2', 'c-ski', 'Omer', 'whatsapp', '+972502222222', null),
  M('m-l1', 'c-ler', 'Tal', 'email', 'tal@example.com', 'u-2'),
];
const NAME = { 'm-app': 'Noa', 'm-mail': 'Gal', 'm-wa1': 'Maya', 'm-wa2': 'Omer', 'm-l1': 'Tal' };
const CAN = (id, name, loc, kind, web) => ({ id, type: 'place', name, kind, category: null, location: loc, description: null, image_emoji: '📌', primary_category: 'outdoors', ai_tags: [],
  website_url: web, google_url: null, linkedin_url: null, image_url: null, phone: null, google_place_id: null, created_by: UID, search_doc: 'x' });
const REC = (id, kid, cid, note) => ({ id, owner_id: UID, canonical_id: kid, circle_id: cid, note, status: 'saved', rating: 0, tags: [], rec_date: '2026-11-01', created_at: NOW, shared_to_network: true });
const LINK = (cid) => 'L' + cid.replace(/[^a-z]/g, '');   // the circle's shared token: Lcski, Lcler

async function open(browser, size, opts) {
  opts = opts || {};
  const phone = size === 'phone';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  // window.open is RECORDED, with whether it happened inside the press, and a
  // press on a wa.me link is recorded and kept from leaving the app.
  await ctx.addInitScript((way) => {
    if (way) { try { localStorage.setItem('tn_wa_way', way); } catch (e) {} }
    window.__opened = []; window.__tapped = []; window.__inPress = false;
    window.addEventListener('click', () => { window.__inPress = true; }, true);
    window.addEventListener('click', () => { window.__inPress = false; }, false);
    window.open = function(u) { window.__opened.push({ url: String(u), inPress: window.__inPress }); return null; };
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href^="https://wa.me/"]') : null;
      if (a) { window.__tapped.push(a.getAttribute('href')); e.preventDefault(); }
    }, true);
  }, opts.way || '');
  const db = {
    canonicals: [CAN('k-val', 'Val Thorens', 'France', 'ski resort', 'https://valthorens.example/'), CAN('k-dyo', 'Dyo Liskaria beach', 'Leros', 'beach', null)],
    recommendations: [REC('r-val', 'k-val', 'c-ski', 'Best snow in March'), REC('r-dyo', 'k-dyo', 'c-ler', '')],
  };
  const w = { sends: [], sendRec: [], invites: [], links: [], writes: [], holdLink: null };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'whatsapp' }));
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: app });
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
      if (db[t]) rows.forEach((r) => { const i = db[t].findIndex((x) => x.id === r.id); if (i > -1) db[t][i] = Object.assign({}, db[t][i], r); else db[t].push(Object.assign({ owner_id: UID, created_at: NOW }, r)); });
      return json([], 201);
    }
    if (p === '/rest/v1/rpc/send_rec_to_member') { w.sends.push(a); return json({ ok: true }); }
    if (p === '/rest/v1/rpc/create_personal_invite') { w.invites.push(a); return json(a.p_token); }
    if (p === '/rest/v1/rpc/get_or_create_circle_link') {
      w.links.push(a.p_circle_id);
      if (w.holdLink) await w.holdLink.promise;
      return json(LINK(a.p_circle_id));
    }
    if (p.endsWith('/functions/v1/send-rec')) {
      w.sendRec.push(a);
      return json({ results: (a.member_ids || []).map((id) => {
        const mm = MEMBERS.find((x) => x.id === id) || {};
        return { member_id: id, channel: mm.contact_method, ok: true, invite_url: 'https://trustnetsocial.com/i/srv' + id.replace(/[^a-z0-9]/g, '') };
      }) });
    }
    if (p.endsWith('/functions/v1/place-search')) return json({ places: [] });
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', phone: '+972500000009', joined_date: '2026-07-03', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([
      { id: 'c-ski', owner_id: UID, name: 'ski', domain: 'outdoors', description: '', color: 'var(--circle-2)', location: '', created_at: NOW, updated_at: NOW },
      { id: 'c-ler', owner_id: UID, name: 'leros', domain: 'travel', description: '', color: 'var(--circle-3)', location: 'Leros', created_at: NOW, updated_at: NOW }]);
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
  ok = ok && await pg.waitForFunction(() => typeof AppState !== 'undefined' && AppState.userRecs && AppState.userRecs.length >= 2
    && AppState.userMembers && AppState.userMembers.length === 5, null, { timeout: 20000 }).then(() => true, () => false);
  await pg.waitForTimeout(300);
  return { ctx, pg, w, ok, errors, phone };
}

// ── what a person presses ───────────────────────────────────────────────────
const T = { timeout: 8000 };
const click = (pg, sel) => pg.locator(sel).filter({ visible: true }).first().click(T);
async function shot(s, name, sel) {
  if (!SHOT) return;
  if (sel) await s.pg.evaluate((q) => { const el = document.querySelector(q); if (el) el.scrollIntoView({ block: 'center' }); }, sel).catch(() => {});
  await s.pg.waitForTimeout(200);
  await s.pg.screenshot({ path: path.join(SHOT, name + '.png') }).catch(() => {});
}
async function recommendOnSki(s) {
  await click(s.pg, '[data-action="nav"][data-view="circles"]').catch((e) => { s.why = 'Circles: ' + e.message.slice(0, 80); });
  await click(s.pg, '[data-action="nav"][data-view="circle-detail"][data-circle-id="c-ski"]').catch((e) => { s.why = 'ski: ' + e.message.slice(0, 80); });
  await click(s.pg, '[data-action="tn-go-query"][data-mode="recommend"][data-circle-id="c-ski"]').catch((e) => { s.why = 'Recommend: ' + e.message.slice(0, 80); });
  await s.pg.waitForSelector('#q-item-search', T).catch(() => {});
  await s.pg.waitForTimeout(300);
}
async function type(s, text) {
  await s.pg.fill('#q-item-search', text).catch(() => {});
  await s.pg.dispatchEvent('#q-item-search', 'input').catch(() => {});
  await s.pg.waitForTimeout(150);
}
async function pickVal(s) {
  await type(s, 'Val');
  await click(s.pg, '[data-action="q-pick-item"][data-rec-id="r-val"]').catch((e) => { s.why = 'pick: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(250);
}
async function setTicks(s, cls, ids) {
  await s.pg.evaluate((a) => {
    document.querySelectorAll(a.cls).forEach((b) => { const want = a.ids.indexOf(b.dataset.memberId) > -1; if (!b.disabled && b.checked !== want) b.click(); });
  }, { cls, ids }).catch(() => {});
  await s.pg.waitForTimeout(150);
}
async function waitResult(s, id) {
  await s.pg.waitForFunction((i) => ((document.getElementById(i) || {}).innerText || '').trim(), id, { timeout: 6000 }).catch(() => {});
  await s.pg.waitForTimeout(500);
}
// The switch as drawn: shown, and which way is pressed.
const sw = (s, scope) => s.pg.evaluate((sc) => {
  const el = document.querySelector('.tn-waway[data-scope="' + sc + '"]');
  if (!el) return { there: false };
  const r = el.getBoundingClientRect();
  const on = el.querySelector('[data-action="wa-way"][aria-pressed="true"]');
  return { there: true, shown: getComputedStyle(el).display !== 'none' && r.height > 0, on: on ? on.dataset.way : '', text: el.innerText.replace(/\s+/g, ' ').trim() };
}, scope).catch((e) => ({ error: e.message }));
// The WhatsApp buttons in a result, and the message each would send.
const taps = (s, id) => s.pg.evaluate((i) => [].map.call(document.querySelectorAll('#' + i + ' a[href^="https://wa.me/"]'), (a) => {
  const u = new URL(a.getAttribute('href'));
  const r = a.getBoundingClientRect();
  return { label: a.innerText.trim(), to: u.pathname.replace(/\//g, ''), text: u.searchParams.get('text') || '', onScreen: r.top >= 0 && r.bottom <= innerHeight && r.height > 0 };
}), id).catch(() => []);
// The list of people on Send from Saved: how tall its box is, and how many
// rows it can show. A scrolling box in the sheet's flex column may shrink to a
// line when the sheet grows (it did, in this change's first draft).
const srList = (s) => s.pg.evaluate(() => {
  const row = document.querySelector('.sr-row');
  const box = row ? row.parentElement : null;
  return box ? { h: Math.round(box.getBoundingClientRect().height), rows: document.querySelectorAll('.sr-row').length } : { h: 0, rows: 0 };
}).catch(() => ({ h: -1 }));
const invUrl = (s, mid) => { const x = s.w.invites.filter((i) => i.p_member_id === mid).pop(); return x ? 'https://trustnetsocial.com/i/' + x.p_token : '(no invitation made for ' + mid + ')'; };
const opened = (s) => s.pg.evaluate(() => window.__opened.slice()).catch(() => []);
const ticked = (s, cls) => s.pg.evaluate((c) => [].filter.call(document.querySelectorAll(c), (b) => b.checked).map((b) => b.dataset.memberId).sort().join(), cls).catch(() => '');

async function run(browser) {
  // ── A. Recommend on ski, everyone ticked, the switch as it starts ─────────
  console.log('A  phone: Recommend on ski, Val Thorens, all four ticked - From my WhatsApp');
  let s = await open(browser, 'phone');
  await recommendOnSki(s);
  await pickVal(s);
  await setTicks(s, '.qw-cb', ['m-app', 'm-mail', 'm-wa1', 'm-wa2']);
  let v = await sw(s, 'q');
  ck('[precondition] signed in, Recommend on ski with Val Thorens picked and four people ticked', s.ok && (await ticked(s, '.qw-cb')) === 'm-app,m-mail,m-wa1,m-wa2', JSON.stringify({ ok: s.ok, why: s.why, ticked: await ticked(s, '.qw-cb') }));
  ck('the switch shows: two friends ticked were added by phone and are not on Trustnet', v.shown && /WhatsApp friends get it/i.test(v.text) && /From Trustnet/.test(v.text) && /From my WhatsApp/.test(v.text), JSON.stringify(v));
  ck('...and starts on From my WhatsApp', v.on === 'me', JSON.stringify(v));
  await shot(s, '1-recommend-switch', '.tn-waway[data-scope="q"]');
  await click(s.pg, '#q-send').catch((e) => { s.why = 'send: ' + e.message.slice(0, 80); });
  await waitResult(s, 'q-result');
  let t = await taps(s, 'q-result');
  const res = ((await s.pg.evaluate(() => document.getElementById('q-result').innerText).catch(() => '')) || '').replace(/\s+/g, ' ');
  ck('[must not change] Noa, on Trustnet, gets it in the app', s.w.sends.length === 1 && s.w.sends[0].p_member_id === 'm-app' && s.w.sends[0].p_rec_id === 'r-val', JSON.stringify(s.w.sends));
  ck('[must not change] Gal, added by email, is sent to by Trustnet', s.w.sendRec.length === 1 && s.w.sendRec[0].member_ids.indexOf('m-mail') > -1, JSON.stringify(s.w.sendRec));
  ck('Maya and Omer are NOT sent a second copy by Trustnet', s.w.sendRec.every((x) => x.member_ids.indexOf('m-wa1') < 0 && x.member_ids.indexOf('m-wa2') < 0), JSON.stringify(s.w.sendRec));
  ck('a button each opens YOUR WhatsApp in the chat with that friend', t.length === 2 && t.some((x) => x.to === '972501111111' && /Maya/.test(x.label)) && t.some((x) => x.to === '972502222222' && /Omer/.test(x.label)), JSON.stringify(t.map((x) => x.label + '>' + x.to)));
  const maya = t.find((x) => x.to === '972501111111') || { text: '' };
  const omer = t.find((x) => x.to === '972502222222') || { text: '' };
  ck('the message is written: the place, your note, its link', /Val Thorens/.test(maya.text) && /Best snow in March/.test(maya.text) && /https:\/\/valthorens\.example\//.test(maya.text), maya.text);
  ck('...and each carries THAT friend\'s own invitation', maya.text.indexOf(invUrl(s, 'm-wa1')) > -1 && omer.text.indexOf(invUrl(s, 'm-wa2')) > -1 && invUrl(s, 'm-wa1') !== invUrl(s, 'm-wa2'), JSON.stringify({ maya: invUrl(s, 'm-wa1'), omer: invUrl(s, 'm-wa2') }));
  ck('the result says so, and does not count them as sent', /Ready to send from your WhatsApp/.test(res) && /Sent to 2 people/.test(res), res);
  ck('Maya and Omer stay ticked; Noa and Gal are unticked', (await ticked(s, '.qw-cb')) === 'm-wa1,m-wa2', await ticked(s, '.qw-cb'));
  ck('the buttons are on the screen', t.length === 2 && t.every((x) => x.onScreen), JSON.stringify(t.map((x) => x.onScreen)));
  await shot(s, '2-recommend-buttons');
  await click(s.pg, '#q-result a[href^="https://wa.me/972501111111"]').catch((e) => { s.why = 'tap: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(200);
  t = await taps(s, 'q-result');
  ck('a pressed button says it was pressed', /^✓/.test((t.find((x) => x.to === '972501111111') || {}).label || '') && !/^✓/.test((t.find((x) => x.to === '972502222222') || {}).label || ''), JSON.stringify(t.map((x) => x.label)));
  await shot(s, '3-recommend-one-pressed');
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── B. From Trustnet, and the choice is kept ──────────────────────────────
  console.log('\nB  phone: From Trustnet chosen, the app reopened, sent');
  s = await open(browser, 'phone');
  await recommendOnSki(s);
  await pickVal(s);
  await click(s.pg, '.tn-waway[data-scope="q"] [data-action="wa-way"][data-way="trustnet"]').catch((e) => { s.why = 'switch: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(150);
  v = await sw(s, 'q');
  ck('pressing From Trustnet chooses it, and says what Trustnet sends', v.on === 'trustnet' && /Trustnet.s WhatsApp number sends it/.test(v.text), JSON.stringify(v) + ' ' + (s.why || ''));
  await shot(s, '4-recommend-from-trustnet', '.tn-waway[data-scope="q"]');
  await s.pg.reload();
  await s.pg.waitForFunction(() => typeof AppState !== 'undefined' && AppState.userMembers && AppState.userMembers.length === 5, null, T).catch(() => {});
  await recommendOnSki(s);
  await pickVal(s);
  v = await sw(s, 'q');
  ck('after the app is opened again, the switch is still on From Trustnet', v.on === 'trustnet', JSON.stringify(v));
  await setTicks(s, '.qw-cb', ['m-mail', 'm-wa1', 'm-wa2']);
  await click(s.pg, '#q-send').catch(() => {});
  await waitResult(s, 'q-result');
  t = await taps(s, 'q-result');
  const resB = ((await s.pg.evaluate(() => document.getElementById('q-result').innerText).catch(() => '')) || '').replace(/\s+/g, ' ');
  ck('[must not change] From Trustnet: send-rec sends to Gal, Maya and Omer, and no buttons are drawn', s.w.sendRec.length === 1 && s.w.sendRec[0].member_ids.slice().sort().join() === 'm-mail,m-wa1,m-wa2' && t.length === 0, JSON.stringify({ sendRec: s.w.sendRec, taps: t.length }));
  ck('[must not change] ...and the result names them, on WhatsApp and by email', /Sent to 3 people/.test(resB) && /Maya on WhatsApp/.test(resB) && /Gal by email/.test(resB), resB);
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── C. the switch shows only when it is needed ────────────────────────────
  console.log('\nC  phone: who is ticked decides whether the switch shows');
  s = await open(browser, 'phone');
  await recommendOnSki(s);
  await pickVal(s);
  await setTicks(s, '.qw-cb', ['m-app', 'm-mail']);
  v = await sw(s, 'q');
  ck('only Noa (on Trustnet) and Gal (email) ticked: no switch', v.there && !v.shown, JSON.stringify(v));
  await setTicks(s, '.qw-cb', ['m-app', 'm-mail', 'm-wa2']);
  v = await sw(s, 'q');
  ck('Omer ticked again: the switch is back', v.shown, JSON.stringify(v));
  await click(s.pg, '[data-action="q-mode"][data-mode="ask"]').catch((e) => { s.why = 'Ask: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  v = await sw(s, 'q');
  const groupOnAsk = await s.pg.locator('[data-action="share-wa-group"]').filter({ visible: true }).count();
  ck('[must not change] on Ask there is no switch and no group button', !v.shown && groupOnAsk === 0, JSON.stringify({ v, groupOnAsk, why: s.why }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── D. Send from Saved ───────────────────────────────────────────────────
  console.log('\nD  phone: Send from Saved, Maya and Gal ticked');
  s = await open(browser, 'phone');
  await s.pg.evaluate(() => { showView('library'); openModal('share-rec', { recId: 'r-val' }); }).catch(() => {});
  await s.pg.waitForSelector('#sr-send', T).catch(() => {});
  const head = ((await s.pg.evaluate(() => document.querySelector('.modal .modal-header').innerText).catch(() => '')) || '').replace(/\s+/g, ' ');
  ck('its header says who sends: "Trustnet sends it, or you send it from your WhatsApp"', /Trustnet sends it, or you send it from your WhatsApp/.test(head) && !/Sent personally/.test(head), head);
  await s.pg.evaluate(() => { document.querySelectorAll('.sr-cb').forEach((b) => { if (b.checked) b.click(); }); }).catch(() => {});
  await click(s.pg, '.sr-cb[data-member-id="m-wa1"]').catch((e) => { s.why = 'tick Maya: ' + e.message.slice(0, 80); });
  await click(s.pg, '.sr-cb[data-member-id="m-mail"]').catch((e) => { s.why = 'tick Gal: ' + e.message.slice(0, 80); });
  v = await sw(s, 'sr');
  ck('the switch shows here too, on From my WhatsApp', v.shown && v.on === 'me', JSON.stringify(v) + ' ' + (s.why || ''));
  let L = await srList(s);
  ck('the list of people keeps its height (five people, none squeezed out)', L.rows === 5 && L.h >= 150, JSON.stringify(L));
  await shot(s, '5-saved-switch', '.tn-waway[data-scope="sr"]');
  await click(s.pg, '#sr-send').catch((e) => { s.why = 'send: ' + e.message.slice(0, 80); });
  await waitResult(s, 'sr-result');
  t = await taps(s, 'sr-result');
  ck('Gal through send-rec; Maya gets a button, with her own invitation', s.w.sendRec.length === 1 && s.w.sendRec[0].member_ids.join() === 'm-mail' && t.length === 1 && t[0].to === '972501111111' && t[0].text.indexOf(invUrl(s, 'm-wa1')) > -1,
    JSON.stringify({ sendRec: s.w.sendRec, taps: t.map((x) => x.to) }));
  L = await srList(s);
  ck('...and keeps it with the result below', L.rows === 5 && L.h >= 150, JSON.stringify(L));
  await shot(s, '6-saved-buttons');
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── E. the Save sheet keeps its buttons ──────────────────────────────────
  console.log('\nE  phone: the Save sheet, saved and sent to the ski circle');
  s = await open(browser, 'phone');
  await s.pg.evaluate(() => { showView('library'); openModal('add-rec'); }).catch(() => {});
  await s.pg.fill('#ar-name', 'Kiosk Gimel').catch((e) => { s.why = 'name: ' + e.message.slice(0, 80); });
  for (let i = 0; i < 2; i++) { if (await s.pg.isVisible('#ar-next').catch(() => false)) { await s.pg.click('#ar-next').catch(() => {}); await s.pg.waitForTimeout(150); } }
  await click(s.pg, '.ar-circle-opt[data-circle-id="c-ski"]').catch((e) => { s.why = 'circle: ' + e.message.slice(0, 80); });
  await s.pg.check('#ar-send').catch((e) => { s.why = 'send box: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  v = await sw(s, 'ar');
  ck('the Save sheet shows the switch when its circle has phone friends', v.shown && v.on === 'me', JSON.stringify(v) + ' ' + (s.why || ''));
  await click(s.pg, '#ar-save').catch((e) => { s.why = 'save: ' + e.message.slice(0, 80); });
  await waitResult(s, 'ar-result');
  t = await taps(s, 'ar-result');
  const saveBtn = ((await s.pg.evaluate(() => (document.getElementById('ar-save') || {}).innerText).catch(() => '')) || '').trim();
  const savedRec = s.w.writes.filter((x) => x.table === 'recommendations').map((x) => x.rows).flat()[0] || {};
  ck('[precondition] Kiosk Gimel saved into ski', savedRec.circle_id === 'c-ski', JSON.stringify(savedRec).slice(0, 200));
  ck('the sheet stays open with a button for Maya and for Omer', await s.pg.isVisible('#ar-result').catch(() => false) && t.length === 2, JSON.stringify(t.map((x) => x.to)) + ' ' + (s.why || ''));
  ck('...and Save has become Done, so a second press does not save and send again', saveBtn === 'Done', saveBtn);
  await shot(s, '7-save-sheet-buttons');
  await click(s.pg, '#ar-save').catch(() => {});
  await s.pg.waitForTimeout(300);
  ck('Done closes it', !(await s.pg.isVisible('.modal-overlay').catch(() => false)));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── F. group share, ready: one press opens WhatsApp ───────────────────────
  console.log('\nF  phone: Share to a WhatsApp group, Val Thorens picked on ski');
  s = await open(browser, 'phone');
  await recommendOnSki(s);
  await pickVal(s);
  await s.pg.waitForTimeout(400);
  ck('[precondition] the ski circle\'s link was fetched when Val Thorens was picked', s.w.links.indexOf('c-ski') > -1, JSON.stringify(s.w.links));
  await shot(s, '8-recommend-group-button', '#q-group');
  await click(s.pg, '#q-group').catch((e) => { s.why = 'group: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(400);
  let o = await opened(s);
  const g = o[0] ? new URL(o[0].url) : null;
  const gText = g ? (g.searchParams.get('text') || '') : '';
  ck('one press opens WhatsApp - IN the press - at its list of chats (no number)', o.length === 1 && o[0].inPress && g && g.pathname === '/', JSON.stringify(o).slice(0, 300) + ' ' + (s.why || ''));
  ck('the message: the place, your note, its link, and "Join our ski circle:" with the ski circle\'s link', /Val Thorens/.test(gText) && /Best snow in March/.test(gText) && /valthorens\.example/.test(gText) && /Join our ski circle:\nhttps:\/\/trustnetsocial\.com\/j\/Lcski/.test(gText), gText);
  ck('nothing is sent in the app, send-rec is not called, no invitation is made', s.w.sends.length === 0 && s.w.sendRec.length === 0 && s.w.invites.length === 0, JSON.stringify({ sends: s.w.sends.length, sendRec: s.w.sendRec.length, inv: s.w.invites.length }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── G. group share, something just typed: saved first, then a button ──────
  console.log('\nG  phone: Share to a WhatsApp group with something just typed');
  s = await open(browser, 'phone');
  await recommendOnSki(s);
  await type(s, 'Kiosk Dalet');
  await click(s.pg, '#q-group').catch((e) => { s.why = 'group: ' + e.message.slice(0, 80); });
  await waitResult(s, 'q-result');
  o = await opened(s);
  t = await taps(s, 'q-result');
  const kRec = s.w.writes.filter((x) => x.table === 'recommendations').map((x) => x.rows).flat()[0] || {};
  ck('it is saved first, into ski', kRec.circle_id === 'c-ski', JSON.stringify(kRec).slice(0, 200) + ' ' + (s.why || ''));
  ck('no window opened after the wait; an Open WhatsApp button instead, to a group (no number)', o.length === 0 && t.length === 1 && t[0].to === '' && /Open WhatsApp/.test(t[0].label), JSON.stringify({ opened: o, taps: t.map((x) => x.label + '>' + x.to) }));
  ck('...carrying Kiosk Dalet and the ski circle\'s link', t.length === 1 && /Kiosk Dalet/.test(t[0].text) && /Join our ski circle:\nhttps:\/\/trustnetsocial\.com\/j\/Lcski/.test(t[0].text), (t[0] || {}).text);
  ck('...and it is on the screen', t.length === 1 && t[0].onScreen);
  await shot(s, '9-group-open-whatsapp');
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── H. group share from Send from Saved: the ITEM's circle ───────────────
  console.log('\nH  phone: Share to a WhatsApp group from Send from Saved, a leros item');
  s = await open(browser, 'phone');
  await s.pg.evaluate(() => { showView('library'); openModal('share-rec', { recId: 'r-dyo' }); }).catch(() => {});
  await s.pg.waitForSelector('#sr-send', T).catch(() => {});
  await s.pg.waitForTimeout(500);
  await click(s.pg, '.modal [data-action="share-wa-group"]').catch((e) => { s.why = 'group: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(400);
  o = await opened(s);
  const h = o[0] ? (new URL(o[0].url).searchParams.get('text') || '') : '';
  ck('it opens WhatsApp in the press, with "Join our leros circle:" and the leros link', o.length === 1 && o[0].inPress && /Dyo Liskaria/.test(h) && /Join our leros circle:\nhttps:\/\/trustnetsocial\.com\/j\/Lcler/.test(h), JSON.stringify(o).slice(0, 300) + ' ' + (s.why || ''));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── I. group share while the link is still on its way ────────────────────
  console.log('\nI  phone: Share to a WhatsApp group pressed before the circle\'s link has come');
  s = await open(browser, 'phone');
  let release; s.w.holdLink = { promise: new Promise((r) => { release = r; }) };
  await s.pg.evaluate(() => { showView('library'); openModal('share-rec', { recId: 'r-val' }); }).catch(() => {});
  await s.pg.waitForSelector('#sr-send', T).catch(() => {});
  await click(s.pg, '.modal [data-action="share-wa-group"]').catch((e) => { s.why = 'group: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  const waiting = ((await s.pg.evaluate(() => document.querySelector('.modal [data-action="share-wa-group"]').innerText).catch(() => '')) || '');
  ck('[precondition] the link was asked for and is held', s.w.links.indexOf('c-ski') > -1, JSON.stringify(s.w.links));
  ck('while it comes, the button says so', /link/.test(waiting), waiting);
  s.w.holdLink = null; release();
  await waitResult(s, 'sr-result');
  o = await opened(s);
  t = await taps(s, 'sr-result');
  ck('no window opened after the wait; an Open WhatsApp button with the ski link', o.length === 0 && t.length === 1 && t[0].to === '' && /Join our ski circle:\nhttps:\/\/trustnetsocial\.com\/j\/Lcski/.test(t[0].text), JSON.stringify({ opened: o, taps: t.map((x) => x.to + ' ' + x.text.slice(-60)) }));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── J. the computer ──────────────────────────────────────────────────────
  console.log('\nJ  computer 1280 x 800: Recommend on ski, from the sidebar');
  s = await open(browser, 'computer');
  await click(s.pg, '.nav-item[data-action="nav"][data-view="query"]').catch((e) => { s.why = 'sidebar: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  await click(s.pg, '[data-action="q-mode"][data-mode="recommend"]').catch(() => {});
  await s.pg.waitForTimeout(300);
  await click(s.pg, '.q-circle-option[data-circle-id="c-ski"]').catch(() => {});
  await pickVal(s);
  await setTicks(s, '.qw-cb', ['m-mail', 'm-wa1']);
  v = await sw(s, 'q');
  ck('the switch shows on the computer', v.shown && v.on === 'me', JSON.stringify(v) + ' ' + (s.why || ''));
  await click(s.pg, '#q-send').catch(() => {});
  await waitResult(s, 'q-result');
  t = await taps(s, 'q-result');
  ck('...and Send leaves Maya\'s button on the screen', t.length === 1 && t[0].to === '972501111111' && t[0].onScreen, JSON.stringify(t));
  await shot(s, '10-computer');
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

(async () => {
  const browser = await playwright.chromium.launch();
  try { await run(browser); } catch (e) { fail++; console.log('  FAIL  the run stopped: ' + e.message.slice(0, 300)); }
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
