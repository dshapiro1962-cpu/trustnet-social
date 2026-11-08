// The audit harness: the REAL app in Chrome at 390x844, signed in as a seeded
// account, with Supabase stubbed and every request RECORDED. Shared by every
// audit script so each runs the same world.
const fs = require('fs'), path = require('path');
const REPO = path.join(__dirname, '..', '..');
const playwright = require(REPO + '/e2e/node_modules/playwright');
const ORIGIN = 'https://trustnetsocial.com';
// AUDIT_INDEX=<file>: serve that file as the app in place of web/index.html,
// to run a check against a baseline (pre-v0.104.3/index.html), where it must
// FAIL. version.json then answers with ITS version, or the page would find
// itself out of date and reload mid-run.
const INDEX = process.env.AUDIT_INDEX ? path.resolve(process.env.AUDIT_INDEX) : path.join(REPO, 'web', 'index.html');
const version = (fs.readFileSync(INDEX, 'utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1];

function seed(opts) {
  opts = opts || {};
  var now = Date.now(), d = 864e5, iso = function (t) { return new Date(t).toISOString(); };
  // Signed in as u0: every save starts with `if (!CURRENT_UID) return;`
  CURRENT_UID = 'u0';
  AppState.isDemoMode = false;
  AppState.userProfile = { id: 'u0', name: 'Dan Shapiro', avatar: 'DS', avatarColor: 'var(--circle-1)', bio: '', location: 'Tel Aviv', shareByDefault: true, email: 'dan@example.com', joinedDate: iso(now - 60 * d) };
  AppState._feedFetched = true; AppState._notifFetched = true; AppState._notifSeeded = true; AppState._answeredFetched = true;
  AppState._tmFetched = true; AppState._tmData = []; AppState._answered = [];
  AppState._feed = [
    { canonical_id: 'kf1', recommender_name: 'May Shapiro', can_name: 'Trattoria Nonna Nietta', can_category: 'restaurant', can_location: 'Ostuni', note: 'Order whatever the nonna is cooking.' },
    { canonical_id: 'kf2', recommender_name: 'Rany Levi', can_name: 'Demon Copperhead', can_category: 'book', can_location: '', note: '' }];
  AppState.people = []; AppState.circleInterests = []; AppState.suggestions = [];
  AppState.userCircles = [
    { id: 'c1', ownerId: 'u0', name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-7)', location: '', isOwn: true, createdAt: iso(now - 90 * d), memberIds: ['m1', 'm2'] },
    { id: 'c2', ownerId: 'u0', name: 'Family', domain: 'general', description: '', color: 'var(--circle-3)', location: '', isOwn: true, createdAt: iso(now - 80 * d), memberIds: ['m3'] }];
  AppState.userMembers = [
    { id: 'm1', circleId: 'c1', name: 'Tom Shapiro', avatar: 'TS', avatarColor: 'var(--circle-4)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000001', responseRate: 'unknown', isExternalSource: false, linkedUserId: 'u1' },
    { id: 'm2', circleId: 'c1', name: 'May Shapiro', avatar: 'MS', avatarColor: 'var(--circle-5)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000003', responseRate: 'unknown', isExternalSource: false, linkedUserId: null },
    { id: 'm3', circleId: 'c2', name: 'Rany Levi', avatar: 'RL', avatarColor: 'var(--circle-2)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000004', responseRate: 'unknown', isExternalSource: false, linkedUserId: null }];
  var can = function (id, name, kind, loc, pc) { return { id: id, type: 'place', name: name, category: '', kind: kind, location: loc, description: '', imageEmoji: '', primaryCategory: pc, aiTags: [], imageUrl: '', hasSearchDoc: true }; };
  AppState.userCanonicals = [can('k1', 'Masseria Moroseta', 'hotel', 'Ostuni, Puglia', 'travel'), can('k2', 'Arte', 'restaurant', 'Lecce', 'dining'),
    can('k3', 'Demon Copperhead', 'book', '', 'culture'), can('k4', 'Mitzpe Ramon Inn', 'hotel', 'Mitzpe Ramon', 'travel'), can('k5', 'Cafe Xoho', 'cafe', 'Tel Aviv', 'dining')];
  var rec = function (id, k, circle, by, status, days, note) { return { id: id, canonicalId: k, circleId: circle, recommendedBy: by, note: note || '', rating: 0, tags: [], status: status, date: iso(now - days * d), addedAt: iso(now - days * d), category: '' }; };
  AppState.userRecs = [rec('r1', 'k1', 'c1', 'm1', 'saved', 1, 'Book the room with the terrace.'), rec('r2', 'k2', 'c1', 'm2', 'saved', 2),
    rec('r3', 'k3', 'c2', 'm3', 'tried', 4), rec('r4', 'k4', null, null, 'saved', 5), rec('r5', 'k5', null, null, 'saved', 6)];
  var resp = function (id, mid, name, saved) { return { id: id, contactId: mid, isAnonymous: false, degree: 1, recName: name, recNote: '', recLoc: '', recEmoji: '', savedToLibrary: saved, respondedAt: iso(now - d) }; };
  AppState.userQueries = [{ id: 'q1', circleId: 'c1', text: 'Hotels in Apulia?', degree: 1, status: 'sent', sentAt: iso(now - 3 * d), resolvedAt: null, chosenResponseId: null,
    responses: [resp('x1', 'm1', 'Masseria Moroseta', true), resp('x2', 'm2', 'Borgo Egnazia', false)] }];
  AppState.userCollections = [{ id: 'col1', title: 'Best of Puglia', token: 'tokA', recIds: ['r1', 'r2'] }];
  AppState._notifications = [
    { id: 'n1', type: 'query', title: 'Tom is asking for a recommendation', body: 'Where do we eat in Lecce on a Sunday?', circle_id: null, actor_name: 'Tom', created_at: iso(now - d / 2), response_token: 'tok1', query_id: null, link_url: null, handled_at: null },
    { id: 'n2', type: 'collection_shared', title: 'May sent you a list', body: 'Lecce on a Sunday', circle_id: null, actor_name: 'May', created_at: iso(now - d), response_token: null, query_id: null, link_url: ORIGIN_PLACEHOLDER + '/collection.html?t=tokB', handled_at: null }];
  if (opts.empty) { AppState.userCircles = []; AppState.userMembers = []; AppState.userRecs = []; AppState.userCanonicals = []; AppState.userQueries = []; AppState._notifications = []; AppState.userCollections = []; AppState._feed = []; }
  document.getElementById('login').style.display = 'none';
  document.getElementById('onboarding').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
}
const seedSrc = seed.toString().replace('ORIGIN_PLACEHOLDER', JSON.stringify(ORIGIN));

async function launch() { return playwright.chromium.launch({ channel: 'chrome', headless: true }); }

// A fresh phone, the app open on `go`, every request and error recorded.
async function openApp(browser, go, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, isMobile: !opts.viewport, hasTouch: !opts.viewport, colorScheme: opts.scheme || 'light',
    userAgent: opts.viewport ? undefined : 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1' });
  await ctx.addInitScript({ content: 'try{Object.defineProperty(navigator,"standalone",{get:function(){return true;}});}catch(e){}window.open=function(u){window.__opened=(window.__opened||[]).concat([String(u)]);return null;};window.confirm=function(){window.__confirmed=(window.__confirmed||0)+1;return !!window.__confirmYes;};' });
  const rec = { requests: [], errors: [], console: [] };
  // LIVE=1: the pages come from the real site as Netlify serves them; only
  // Supabase stays stubbed (no real account here, and so nothing written).
  if (process.env.LIVE !== '1') await ctx.route(ORIGIN + '/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = (p === '/' || p === '/index.html') ? INDEX : path.join(REPO, 'web', p.replace(/^\//, ''));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : undefined, body: fs.readFileSync(f) });
  });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let body = null; try { body = JSON.parse(req.postData() || 'null'); } catch (e) { body = req.postData(); }
    rec.requests.push({ m: req.method(), p: p + (u.search || ''), body });
    if (opts.stub) { const s = opts.stub(req.method(), p, body, u); if (s !== undefined) return json(s); }
    if (p === '/auth/v1/user') return json({ msg: 'no session' }, 401);
    // the real lookup always answers with a row (first-run-sim answers the same)
    if (p === '/rest/v1/rpc/resolve_contact') return json([{ state: 'new' }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(null);
    if (p.indexOf('/rest/v1/') === 0) return json(req.method() === 'GET' ? [] : (req.headers()['prefer'] || '').indexOf('return=representation') > -1 ? [Object.assign({ id: 'new' + rec.requests.length }, Array.isArray(body) ? body[0] : body)] : []);
    return json({});
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => rec.errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') rec.console.push(m.text().slice(0, 200)); });
  await page.goto(ORIGIN + (opts.url || '/'));
  await page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !ls || getComputedStyle(ls).display === 'none' || ls.style.opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  if (go !== null && go !== undefined) {
    await page.evaluate((o) => { (0, eval)('(' + o.seed + ')')(o.opts); (0, eval)(o.go); }, { seed: seedSrc, go, opts: opts.seed || {} });
    await page.waitForTimeout(500);
  }
  return { ctx, page, rec };
}

// What a person sees: the view, any open modal/sheet, and how they could leave.
const state = (page) => page.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
  const modal = document.querySelector('#modal-root .modal-overlay');
  const top = document.querySelector('#main .topbar-title');
  const ways = [];
  const bar = document.getElementById('mobile-tabbar');
  if (vis(bar) && parseFloat(getComputedStyle(bar).opacity) > 0.1 && bar.getBoundingClientRect().top < innerHeight) ways.push('tab bar');
  [].forEach.call(document.querySelectorAll('.tn-back, [data-action="back"], [data-action="close-sheet"], [data-action="close-modal"], .modal-close, .tn-x'), (e) => { if (vis(e) && e.getBoundingClientRect().top < innerHeight && e.getBoundingClientRect().bottom > 0) ways.push((e.getAttribute('data-action') || e.className || 'back').toString().slice(0, 30)); });
  return { view: (window.AppState && AppState.currentView) || '', title: top ? top.innerText.trim() : '', modal: !!modal && vis(modal), ways: Array.from(new Set(ways)),
    scrollTop: (document.getElementById('view-body') || {}).scrollTop || 0 };
});

module.exports = { launch, openApp, state, ORIGIN, REPO, version };
