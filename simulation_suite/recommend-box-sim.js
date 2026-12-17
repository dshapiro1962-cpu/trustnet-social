// recommend-box-sim.js - Recommend no longer shows the grey contacts box
// (v0.108.1). dan, 17 Dec 2026: "remove".
//
// Under the list of people on Recommend sat a box: "4 contacts", then chips -
// "3 WhatsApp", "1 email". The list above it already names everyone ticked and
// how each is reached, and the box counted the way a member was ADDED, so Noa,
// who is on Trustnet, was counted as WhatsApp. It is now drawn on Ask only,
// where it also carries Degree 2's "+D2 anonymous", and Ask is unchanged.
//
// The REAL app in Chrome, signed in through the real boot, against the stub of
// whatsapp-choice-sim (its harness, copied unchanged): ski has Noa (on
// Trustnet), Gal (email), Maya and Omer (phone). Phone 390 x 664 and dan's
// computer window 1280 x 800. The box is judged as DRAWN - shown, with a
// height - and the screen's own text is read for "N contacts", so a box hidden
// some other way, or the words moved elsewhere, is still caught. ONE browser,
// contexts one after another.
//
//   node simulation_suite/recommend-box-sim.js              the app as it is
//   node simulation_suite/recommend-box-sim.js --old        pre-v0.108.1/ - MUST FAIL
//   node simulation_suite/recommend-box-sim.js --sabotage=N N = 1..2 - MUST FAIL
//   node simulation_suite/recommend-box-sim.js --shot=DIR   pictures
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
let app = read(OLD ? path.join(__dirname, 'pre-v0.108.1', 'index.html') : path.join(REPO, 'web', 'index.html'));
// Counted, not assumed: a sabotage whose text is not there exactly once may
// change nothing and still call itself one (signout-sim, 7 Nov).
const SABOTAGES = {
  // the box drawn on Recommend again
  1: ["    + (mode === 'ask'\n        ? '<div id=\"q-routing\"", "    + (true\n        ? '<div id=\"q-routing\""],
  // the box taken off Ask as well
  2: ["    + (mode === 'ask'\n        ? '<div id=\"q-routing\"", "    + (false\n        ? '<div id=\"q-routing\""],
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
console.log('recommend-box-sim - ' + (OLD ? 'BASELINE pre-v0.108.1 (must fail)' : 'web/index.html') + ' - ' + version);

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
// The contacts box as drawn, and whether the screen's text counts contacts.
const box = (s) => s.pg.evaluate(() => {
  const el = document.getElementById('q-routing');
  const q = document.querySelector('.tn-q');
  const words = q ? q.innerText.replace(/\s+/g, ' ') : '';
  const counted = (words.match(/\b\d+ contacts\b[^.]{0,40}/) || [''])[0];
  if (!el) return { there: false, shown: false, text: '', counted, screen: !!q };
  const r = el.getBoundingClientRect();
  return { there: true, shown: getComputedStyle(el).display !== 'none' && r.height > 0, text: el.innerText.replace(/\s+/g, ' ').trim(), counted, screen: !!q };
}).catch((e) => ({ error: e.message }));

async function run(browser) {
  let s, b, v;

  // ── A. Recommend on a phone ──────────────────────────────────────────────
  console.log('\nA  phone: Recommend on ski');
  s = await open(browser, 'phone');
  ck('[precondition] signed in, five members loaded', s.ok);
  await recommendOnSki(s);
  b = await box(s);
  ck('[precondition] the Recommend screen is drawn', b.screen && !s.why, JSON.stringify(b) + ' ' + (s.why || ''));
  ck('no contacts box on Recommend', !b.shown, JSON.stringify(b));
  ck('...and nothing on the screen counts "N contacts"', !b.counted, b.counted);
  const rows = await s.pg.evaluate(() => [].map.call(document.querySelectorAll('.qw-cb'), (c) => {
    const row = c.closest('label') || c.parentElement;
    return (row ? row.innerText : '').replace(/\s+/g, ' ').trim();
  })).catch(() => []);
  ck('[must not change] the list still names everyone and how each is reached',
    rows.length === 4 && /Noa/.test(rows.join('|')) && /Gal.*Email/i.test(rows.join('|')) && /Maya.*WhatsApp/.test(rows.join('|')) && /Omer.*WhatsApp/.test(rows.join('|')), JSON.stringify(rows));
  v = await sw(s, 'q');
  const group = await s.pg.locator('#q-group').filter({ visible: true }).count();
  const sendText = ((await s.pg.locator('#q-send').innerText().catch(() => '')) || '').trim();
  ck('[must not change] the WhatsApp switch, the group button and Send are there', v.shown && group === 1 && /Send to 4/.test(sendText), JSON.stringify({ v: v.shown, group, sendText }));
  await shot(s, '1-recommend', '#q-group');
  await pickVal(s);
  await click(s.pg, '#q-send').catch((e) => { s.why = 'Send: ' + e.message.slice(0, 80); });
  await waitResult(s, 'q-result');
  const res = ((await s.pg.evaluate(() => document.getElementById('q-result').innerText).catch(() => '')) || '').replace(/\s+/g, ' ');
  ck('[must not change] Send still sends: Noa in the app, Gal by Trustnet, Maya and Omer from you',
    s.w.sends.length === 1 && s.w.sends[0].p_member_id === 'm-app' && s.w.sendRec.length === 1 && /Sent to 2 people/.test(res) && /Ready to send from your WhatsApp/.test(res),
    JSON.stringify({ sends: s.w.sends.length, sendRec: s.w.sendRec.length, res, why: s.why }));
  b = await box(s);
  ck('...and after Send there is still no box', !b.shown && !b.counted, JSON.stringify(b));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── B. Ask keeps it ──────────────────────────────────────────────────────
  console.log('\nB  phone: Ask on ski keeps the box');
  s = await open(browser, 'phone');
  await click(s.pg, '[data-action="nav"][data-view="circles"]').catch((e) => { s.why = 'Circles: ' + e.message.slice(0, 80); });
  await click(s.pg, '[data-action="nav"][data-view="circle-detail"][data-circle-id="c-ski"]').catch((e) => { s.why = 'ski: ' + e.message.slice(0, 80); });
  await click(s.pg, '[data-action="tn-go-query"][data-mode="ask"][data-circle-id="c-ski"]').catch((e) => { s.why = 'Ask: ' + e.message.slice(0, 80); });
  await s.pg.waitForSelector('#q-text', T).catch(() => {});
  await s.pg.waitForTimeout(300);
  b = await box(s);
  ck('[must not change] Ask shows the box: 4 contacts', b.shown && /4 contacts/.test(b.text), JSON.stringify(b) + ' ' + (s.why || ''));
  await click(s.pg, '#q-deg-2').catch((e) => { s.why = 'Degree 2: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(200);
  b = await box(s);
  ck('[must not change] Degree 2 adds "+D2 anonymous" to it', b.shown && /D2 anonymous/.test(b.text), JSON.stringify(b) + ' ' + (s.why || ''));
  await shot(s, '2-ask', '#q-routing');
  await click(s.pg, '[data-action="q-mode"][data-mode="recommend"]').catch((e) => { s.why = 'to Recommend: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  b = await box(s);
  ck('switching to Recommend takes the box away', b.screen && !b.shown && !b.counted, JSON.stringify(b) + ' ' + (s.why || ''));
  await click(s.pg, '[data-action="q-mode"][data-mode="ask"]').catch((e) => { s.why = 'back to Ask: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  b = await box(s);
  ck('[must not change] ...and back on Ask it is there again', b.shown && /4 contacts/.test(b.text), JSON.stringify(b) + ' ' + (s.why || ''));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── C. the computer ──────────────────────────────────────────────────────
  console.log('\nC  computer 1280 x 800: Recommend on ski, from the sidebar');
  s = await open(browser, 'computer');
  await click(s.pg, '.nav-item[data-action="nav"][data-view="query"]').catch((e) => { s.why = 'sidebar: ' + e.message.slice(0, 80); });
  await s.pg.waitForTimeout(300);
  await click(s.pg, '[data-action="q-mode"][data-mode="recommend"]').catch(() => {});
  await s.pg.waitForTimeout(300);
  await click(s.pg, '.q-circle-option[data-circle-id="c-ski"]').catch(() => {});
  await s.pg.waitForTimeout(300);
  b = await box(s);
  ck('no contacts box on the computer either', b.screen && !b.shown && !b.counted, JSON.stringify(b) + ' ' + (s.why || ''));
  await shot(s, '3-computer');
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
