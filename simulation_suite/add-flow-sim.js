// add-flow-sim.js - saving in three steps, a place picked from Google's list, your own photo (v0.106.0).
//
// dan, 29 Nov 2026: "do the three step add", "give the option to add a photo
// but if no photo is added the item should show as one with no photo", after
// Nova Circle's Recommend Spot. No Google photos.
//
//   0  THE REAL supabase/functions/place-search/index.ts in a vm (types
//      stripped by Node 24): signed-out callers and two-letter searches never
//      reach Google, the key never comes back, a Google refusal is an error.
//   1  THE REAL APP in Chrome at 390px, signed in, against a stub server that
//      records every request: the three steps, picking a place, a photo, the
//      save - read off the wire, in order.
//   2  typing on after a pick lets the place go.
//   3  an item with your photo shows it (through a signed link, filled in
//      place); an item without one shows as one with no photo.
//
//   node simulation_suite/add-flow-sim.js               web/index.html + place-search
//   node simulation_suite/add-flow-sim.js --old         pre-v0.106.0/ - MUST FAIL
//   node simulation_suite/add-flow-sim.js --sabotage=N  N = 1..4 - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 240))); } };

let page = fs.readFileSync(OLD ? path.join(__dirname, 'pre-v0.106.0', 'index.html') : path.join(REPO, 'web', 'index.html'), 'utf8');
const fnFile = path.join(REPO, 'supabase', 'functions', 'place-search', 'index.ts');
let fnSrc = OLD ? null : (fs.existsSync(fnFile) ? fs.readFileSync(fnFile, 'utf8').replace(/\r\n/g, '\n') : null);
const SABOTAGES = {
  1: ['page', "    placeId: AppState._addPlaceId || '' });", "    placeId: '' });"],
  2: ['page', '  tnFillPhotos();\n', ''],
  3: ['page', "    AppState._addPlaceId = '';\n    picked.innerHTML = '';", "    picked.innerHTML = '';"],
  4: ['fn', '  if (!userId) return err("unauthorized", 401);\n', ''],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const src = s[0] === 'fn' ? fnSrc : page;
  const n = String(src || '').replace(/\r\n/g, '\n').split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  if (s[0] === 'fn') fnSrc = fnSrc.replace(s[1], s[2]); else page = page.replace(/\r\n/g, '\n').replace(s[1], s[2]);
}
const html = Buffer.from(page, 'utf8');
const version = (page.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

console.log('\n── saving in three steps, a picked place, your own photo ── '
  + (OLD ? 'BASELINE pre-v0.106.0 (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : version) + ' ──\n');

// ── 0. the real place-search ───────────────────────────────────────────────
async function section0() {
  console.log('0  place-search (the real server file)');
  if (!fnSrc) { ck('place-search exists', false, 'no supabase/functions/place-search/index.ts'); return; }
  const run = async (user, body, googleStatus) => {
    const calls = [];
    let handler = null;
    const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
    const ctx = { console: { log() {}, error() {} }, Request, Response, URL, JSON, String, Number, Math, Array, Object, Promise, encodeURIComponent,
      Deno: { serve: (h) => { handler = h; }, env: { get: (k) => (k === 'GOOGLE_PLACES_API_KEY' ? 'SECRET-PLACES-KEY' : undefined) } },
      fetch: async (u) => { calls.push(String(u)); return new Response(JSON.stringify({ status: googleStatus || 'OK', error_message: googleStatus ? 'This API project is not authorized to use this API. Key AIzaSyFAKEFAKEFAKEFAKEFAKE0123 was used.' : undefined, predictions: [
        { place_id: 'ChIJAbuHassanJaffa01', description: 'Abu Hassan, HaDolphin St 1, Tel Aviv-Yafo, Israel', structured_formatting: { main_text: 'Abu Hassan', secondary_text: 'HaDolphin St 1, Tel Aviv-Yafo, Israel' } },
        { place_id: 'ChIJAbuHassanOther002', description: 'Abu Hassan, Shivtei Israel St 14, Tel Aviv-Yafo, Israel', structured_formatting: { main_text: 'Abu Hassan', secondary_text: 'Shivtei Israel St 14, Tel Aviv-Yafo, Israel' } }] }), { status: 200 }); },
      getUserId: async (req) => req.headers.get('x-test-user') || null,
      json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
    vm.runInNewContext(stripTypeScriptTypes(fnSrc.replace(/^import [^\n]*\n/gm, '')), ctx, { filename: 'place-search/index.ts' });
    const headers = { 'content-type': 'application/json' };
    if (user) headers['x-test-user'] = user;
    const r = await handler(new Request('https://x/functions/v1/place-search', { method: 'POST', headers, body: JSON.stringify(body) }));
    const text = await r.text();
    return { status: r.status, text, body: (() => { try { return JSON.parse(text); } catch (e) { return {}; } })(), calls };
  };
  let r = await run(null, { q: 'Abu Hassan' });
  ck('signed out: refused, and Google is not asked', r.status === 401 && r.calls.length === 0, 'status ' + r.status + ' calls ' + r.calls.length);
  r = await run('u1', { q: 'ab' });
  ck('under three letters: an empty list, and Google is not asked', r.status === 200 && (r.body.places || []).length === 0 && r.calls.length === 0, r.text);
  r = await run('u1', { q: 'Abu Hass', session: 'abcd1234-ef56' });
  ck('three letters or more: the places Google knows', (r.body.places || []).length === 2 && r.body.places[0].place_id === 'ChIJAbuHassanJaffa01' && r.body.places[0].name === 'Abu Hassan' && /Tel Aviv-Yafo/.test(r.body.places[0].where), r.text);
  ck('...asked within the sheet’s one session', /sessiontoken=abcd1234-ef56/.test(r.calls[0] || ''), r.calls[0]);
  ck('the key never comes back to the app', r.text.indexOf('SECRET-PLACES-KEY') < 0);
  r = await run('u1', { q: 'Abu Hass' }, 'REQUEST_DENIED');
  ck('Google refusing is an error, not a quiet empty list', r.status === 502, 'status ' + r.status + ' ' + r.text);
  ck('...and it says Google’s reason, so the cause can be named', /not authorized to use this API/.test(r.text), r.text);
  ck('...with anything shaped like a key cut out of it', r.text.indexOf('AIzaSyFAKE') < 0 && r.text.indexOf('SECRET-PLACES-KEY') < 0, r.text);
}

// ── 1-3. the real app ──────────────────────────────────────────────────────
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
async function open(browser, recs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { log: [] };
  const now = new Date().toISOString();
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
    let body = ''; try { body = req.postData() || ''; } catch (e) { body = '(binary)'; }
    w.log.push({ m, p: p + (u.search || ''), body: typeof body === 'string' ? body.slice(0, 400) : '' });
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (p.indexOf('/storage/v1/object/sign/') === 0) {
      let paths = []; try { paths = JSON.parse(body).paths || []; } catch (e) {}
      return json(paths.map((x) => ({ path: x, signedURL: '/object/sign/item-photos/' + x + '?token=signed-test', error: null })));
    }
    if (p.indexOf('/storage/v1/object/') === 0 && m === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: PNG });
    if (p.indexOf('/storage/v1/object/item-photos/') === 0) return json({ Key: p.replace('/storage/v1/object/', ''), Id: 'obj1' });
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    const uid = me.id;
    if (p === '/functions/v1/place-search') return json({ places: [
      { place_id: 'ChIJAbuHassanJaffa01', name: 'Abu Hassan', where: 'HaDolphin St 1, Tel Aviv-Yafo, Israel' },
      { place_id: 'ChIJAbuHassanOther002', name: 'Abu Hassan', where: 'Shivtei Israel St 14, Tel Aviv-Yafo, Israel' }] });
    if (p === '/functions/v1/librarian') return json({ entity: { name: 'Abu Hassan', location: 'Tel Aviv-Yafo, Israel', category: 'dining', tags: [] } });
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: uid, name: 'Dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: uid, name: 'Food', domain: 'dining', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/recommendations' && m === 'GET') return json((recs || []).map((r) => Object.assign({ owner_id: uid, status: 'saved', rating: 5, tags: [], rec_date: '2026-11-20', created_at: now }, r)));
    if (p === '/rest/v1/recommendations' && m === 'PATCH') return json([{ id: (u.search.match(/id=eq\.([^&]+)/) || [])[1] || 'x' }]);
    if (p === '/rest/v1/canonicals' && m === 'GET') return json([{ id: 'k1', type: 'place', name: 'Masseria Morrone', location: 'Ostuni', primary_category: 'travel', kind: 'hotel', created_by: uid, search_doc: 'x' },
      { id: 'k2', type: 'place', name: 'Port Said', location: 'Tel Aviv', primary_category: 'dining', kind: 'restaurant', created_by: uid, search_doc: 'x' }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : null);
    if (p.indexOf('/rest/v1/') === 0) return json(m === 'GET' ? [] : []);
    return json({});
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => w.log.push({ m: 'PAGEERROR', p: String(e.message) }));
  const ready = async () => {
    await pg.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return pg.evaluate(async () => { const s = (await sb.auth.getSession()).data.session; return !!s; });
  };
  await pg.goto('https://trustnetsocial.com/'); await ready();
  await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
  await pg.reload(); const ok = await ready(); await pg.waitForTimeout(800);
  return { ctx, pg, w, ok };
}
const visible = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.width > 0 && r.height > 0; }, sel);
const press = async (pg, sel) => { try { await pg.click(sel, { timeout: 2500 }); return true; } catch (e) { return false; } };

(async () => {
  await section0();
  if (!playwright) { console.log('  skip  no Playwright in e2e/node_modules'); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    // ── 1 ──
    console.log('\n1  the three steps (the real app)');
    let s = await open(browser, []);
    ck('[precondition] the real app booted, signed in', s.ok);
    await s.pg.evaluate(() => { showView('library'); openModal('add-rec'); });
    await s.pg.waitForTimeout(400);
    ck('step 1 shows: what is it, with Next and no Save yet', (await visible(s.pg, '#ar-name')) && (await visible(s.pg, '#ar-next')) && !(await visible(s.pg, '#ar-save')) && !(await visible(s.pg, '#ar-photo-box')));
    await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(200);
    ck('Next with no name stays on step 1', (await s.pg.evaluate(() => (document.querySelector('.tn-add') || {}).getAttribute && document.querySelector('.tn-add').getAttribute('data-step'))) === '1');
    await s.pg.fill('#ar-name', 'Abu Hass').catch(() => {});
    await s.pg.waitForTimeout(900);
    const opts = await s.pg.evaluate(() => Array.from(document.querySelectorAll('.tn-place-opt')).map((b) => b.innerText.replace(/\s+/g, ' ')));
    ck('typing shows the places it could be, from Google’s list', opts.length === 2 && /HaDolphin/.test(opts[0]), JSON.stringify(opts));
    await press(s.pg, '.tn-place-opt[data-place-id="ChIJAbuHassanJaffa01"]'); await s.pg.waitForTimeout(200);
    const after = await s.pg.evaluate(() => ({ name: document.getElementById('ar-name').value, loc: document.getElementById('ar-location').value, picked: (document.getElementById('ar-place-picked') || {}).innerText || '', list: document.querySelectorAll('.tn-place-opt').length }));
    ck('picking one fills the name and the town', after.name === 'Abu Hassan' && after.loc === 'Tel Aviv-Yafo, Israel', JSON.stringify(after));
    ck('...says it is the exact place, and the list closes', /exact place/i.test(after.picked) && after.list === 0, JSON.stringify(after));
    await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(250);
    ck('step 2: a photo (optional) and "what is special here?"', (await visible(s.pg, '#ar-photo-box')) && /WHAT IS SPECIAL HERE/.test(await s.pg.evaluate(() => document.querySelector('.tn-add-s2') ? document.querySelector('.tn-add-s2').innerText : '')));
    await s.pg.setInputFiles('#ar-photo', { name: 'pita.png', mimeType: 'image/png', buffer: PNG }).catch((e) => s.w.log.push({ m: 'NOTE', p: e.message }));
    await s.pg.waitForTimeout(700);
    ck('a chosen photo shows in the box', await s.pg.evaluate(() => { const b = document.getElementById('ar-photo-box'); return !!b && b.classList.contains('has') && /blob:/.test(b.style.backgroundImage); }));
    await s.pg.fill('#ar-note', 'Go before noon, it sells out.').catch(() => {});
    await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(250);
    ck('step 3: which circle, and Save', (await visible(s.pg, '#ar-circle-picker')) && (await visible(s.pg, '#ar-save')));
    await press(s.pg, '.ar-circle-opt[data-circle-id="c1"]');
    const n0 = s.w.log.length;
    await press(s.pg, '#ar-save'); await s.pg.waitForTimeout(2200);
    const wire = s.w.log.slice(n0);
    const iRec = wire.findIndex((l) => l.m === 'POST' && /^\/rest\/v1\/recommendations/.test(l.p));
    const iLib = wire.findIndex((l) => /\/functions\/v1\/librarian/.test(l.p));
    const iUp = wire.findIndex((l) => l.m === 'POST' && /^\/storage\/v1\/object\/item-photos\//.test(l.p));
    const iPatch = wire.findIndex((l) => l.m === 'PATCH' && /^\/rest\/v1\/recommendations/.test(l.p) && /photo_path/.test(l.body));
    const lib = iLib > -1 ? wire[iLib].body : '';
    ck('the recommendation is saved', iRec > -1, wire.map((l) => l.m + ' ' + l.p).join(' | ').slice(0, 300));
    ck('...and filed as the place that was picked (its Google id)', /"place_id":"ChIJAbuHassanJaffa01"/.test(lib), lib.slice(0, 200));
    ck('the photo goes into MY folder', iUp > -1 && wire[iUp].p.indexOf('/storage/v1/object/item-photos/00000000-0000-4000-8000-0000000000d1/') === 0, iUp > -1 ? wire[iUp].p : '(no upload)');
    ck('...AFTER the save, so a failed upload never costs the recommendation', iRec > -1 && iUp > iRec, 'save at ' + iRec + ', upload at ' + iUp);
    ck('...and my recommendation is pointed at it, by its own update', iPatch > iUp && /item-photos|\.jpg/.test(wire[iPatch] ? wire[iPatch].body : ''), iPatch > -1 ? wire[iPatch].body : '(no update)');
    ck('no error on the page', !s.w.log.some((l) => l.m === 'PAGEERROR'), s.w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p).join(' | '));
    await s.ctx.close();

    // ── 2 ──
    console.log('\n2  typing on after a pick lets the place go');
    s = await open(browser, []);
    await s.pg.evaluate(() => { showView('library'); openModal('add-rec'); });
    await s.pg.waitForTimeout(300);
    await s.pg.fill('#ar-name', 'Abu Hass').catch(() => {}); await s.pg.waitForTimeout(900);
    await press(s.pg, '.tn-place-opt[data-place-id="ChIJAbuHassanJaffa01"]'); await s.pg.waitForTimeout(200);
    await s.pg.fill('#ar-name', 'Abu Hassan, my own name for it').catch(() => {}); await s.pg.waitForTimeout(400);
    ck('the "exact place" note goes', !(await s.pg.evaluate(() => ((document.getElementById('ar-place-picked') || {}).innerText || '').trim())));
    await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(200); await press(s.pg, '#ar-next'); await s.pg.waitForTimeout(200);
    const m0 = s.w.log.length;
    await press(s.pg, '#ar-save'); await s.pg.waitForTimeout(1800);
    const lib2 = (s.w.log.slice(m0).find((l) => /\/functions\/v1\/librarian/.test(l.p)) || {}).body || '';
    ck('...and the save is not filed as that place', lib2 !== '' && !/ChIJAbuHassanJaffa01/.test(lib2), lib2.slice(0, 200) || '(no filing)');
    await s.ctx.close();

    // ── 3 ──
    console.log('\n3  an item with your photo, and one without');
    s = await open(browser, [{ id: 'r1', canonical_id: 'k1', circle_id: null, note: 'Three nights.', photo_path: '00000000-0000-4000-8000-0000000000d1/r1-1.jpg' },
                            { id: 'r2', canonical_id: 'k2', circle_id: null, note: 'Sit outside.' }]);
    await s.pg.evaluate(() => { showView('library'); });
    await s.pg.waitForTimeout(1200);
    const row = await s.pg.evaluate(() => { const t = document.querySelector('[data-photo-path$="r1-1.jpg"]'); return t ? t.style.backgroundImage : ''; });
    ck('in Saved, the row of an item with your photo shows it', /signed-test/.test(row), row || '(no photo tile)');
    await s.pg.evaluate(() => { showView('rec-detail', { recId: 'r1' }); });
    await s.pg.waitForTimeout(1200);
    const hero = await s.pg.evaluate(() => { const h = document.querySelector('.tn-item-hero'); return h ? h.style.backgroundImage : ''; });
    ck('its item page opens on your photo, across the top', /signed-test/.test(hero), hero || '(no hero)');
    await s.pg.evaluate(() => { showView('rec-detail', { recId: 'r2' }); });
    await s.pg.waitForTimeout(800);
    const plain = await s.pg.evaluate(() => ({ hero: !!document.querySelector('.tn-item-hero'), tile: !!document.querySelector('.tn-item-head .tn-tile') }));
    ck('with no photo, it shows as one with no photo: the tile of its kind beside its name', !plain.hero && plain.tile, JSON.stringify(plain));
    ck('no error on the page', !s.w.log.some((l) => l.m === 'PAGEERROR'), s.w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p).join(' | '));
    await s.ctx.close();
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
