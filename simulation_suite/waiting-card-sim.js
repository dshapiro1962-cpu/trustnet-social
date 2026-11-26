// waiting-card-sim.js - a question someone asked you reaches Home on its own (v0.104.6).
//
// THE FAULT (dan's demo account, 26 Nov 2026): Maya's question was in the
// app's data but not on Home. The app draws Home first and fetches your
// notifications beside it; when they land, ensureNotificationsFetched redrew
// only the Inbox. So "Maya is waiting for your answer" appeared only once
// something ELSE redrew Home (tap Saved, tap Home). On a fast connection the
// race sometimes went the other way, which is why it was seen working before.
//
// The REAL app in Chrome at 390px, SIGNED IN (session set, then a reload, so
// the real boot runs - known-broken-sim's harness), against a stubbed server
// that HOLDS the notifications answer until the test lets it go. That is what
// makes the race certain instead of lucky: the test first proves Home is drawn
// with the question still on its way, then releases it, and touches nothing.
//
//   A  a question waiting: Home must show it, unprompted
//   B  nothing waiting: Home must NOT be redrawn (a person with no question
//      never sees the screen jump) - a mark put on the drawn screen survives
//   C  on the Inbox: the Inbox is redrawn with the question (what must not change)
//
//   node simulation_suite/waiting-card-sim.js               web/index.html
//   node simulation_suite/waiting-card-sim.js --old         pre-v0.104.6/ - MUST FAIL
//   node simulation_suite/waiting-card-sim.js --sabotage=1  the Home redraw removed - MUST FAIL
//   node simulation_suite/waiting-card-sim.js --sabotage=2  Home redrawn even with nothing waiting - MUST FAIL
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 220))); } };

// ── the page under test
let src = fs.readFileSync(OLD ? path.join(__dirname, 'pre-v0.104.6', 'index.html') : path.join(REPO, 'web', 'index.html'), 'utf8');
const SABOTAGES = {
  // The fix removed: Home is not redrawn when the question lands.
  1: ["|| (AppState.currentView === 'home' && homeWaitingItems().length)) renderApp();", ") renderApp();"],
  // The guard removed: Home is redrawn whatever arrived.
  2: ["(AppState.currentView === 'home' && homeWaitingItems().length)", "(AppState.currentView === 'home')"],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  // A sabotage that edits text occurring twice (or not at all) may change
  // nothing and still call itself a sabotage (signout-sim, 7 Nov).
  const count = src.split(s[0]).length - 1;
  if (count !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + count + ' times, not once - fix the sabotage'); process.exit(2); }
  src = src.replace(s[0], s[1]);
}
const html = Buffer.from(src, 'utf8');
const version = (src.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';

let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); }
catch (e) { console.log('SKIP: no Playwright in e2e/node_modules'); process.exit(2); }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
function mintSession() {
  const id = crypto.randomUUID(), exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: id, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const QUESTION = 'Any good books or series for a long flight?';
const MAYA_NOTE = () => [{ id: 'n1', type: 'query', title: 'Maya Levi is asking their Friends circle', body: QUESTION,
  circle_id: 'mc1', actor_name: 'Maya Levi', created_at: new Date(Date.now() - 2 * 3600e3).toISOString(),
  response_token: crypto.randomUUID(), query_id: 'mq1', link_url: null, handled_at: null }];

// One browser context per scenario: a shared one carries state between them
// (version-check-sim, 6 Oct).
async function scenario(browser, notes) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { log: [], notifAsked: 0 };
  let release; const held = new Promise((r) => { release = r; });
  await ctx.route('https://trustnetsocial.com/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/' || p === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    // An old page must be served a version.json that matches it, or it reloads itself.
    if (p === '/version.json') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.replace(/^\//, ''));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f) });
    return route.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    const bearer = String(req.headers()['authorization'] || '').replace(/^Bearer /, '');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const me = users[bearer];
    w.log.push({ m: req.method(), p: p + (u.search || '') });
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return p.indexOf('/rest/v1/') === 0 ? json([]) : json({});
    const uid = me.id, now = new Date().toISOString();
    if (p === '/rest/v1/notifications' && req.method() === 'GET') { w.notifAsked++; await held; return json(notes); }
    if (p === '/rest/v1/users' && req.method() === 'GET')
      return json([{ id: uid, name: 'Dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    // One circle, so Home is the real Home and not the first-run steps.
    if (p === '/rest/v1/circles' && req.method() === 'GET')
      return json([{ id: 'c1', owner_id: uid, name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-7)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/rpc/link_me') return json(0);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => w.log.push({ m: 'PAGEERROR', p: String(e.message) }));
  const ready = async () => {
    await page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return page.evaluate(async () => { const s = (await sb.auth.getSession()).data.session; const a = document.getElementById('app'); return !!s && !!a && getComputedStyle(a).display !== 'none'; });
  };
  await page.goto('https://trustnetsocial.com/');
  await ready();
  await page.evaluate(async (s) => { await sb.auth.setSession(s); }, mintSession());
  await page.reload();
  const ok = await ready();
  await page.waitForTimeout(900);
  return { ctx, page, w, ok, release };
}
const onScreen = (page) => page.evaluate(() => {
  const card = document.querySelector('.tn-wait');
  const vb = document.getElementById('view-body');
  return { view: AppState.currentView, card: card ? card.innerText.replace(/\s+/g, ' ') : '',
    homeDrawn: !!(vb && vb.querySelector('.tn-discs')), mark: !!(vb && vb.querySelector('[data-wcs-mark]')),
    body: vb ? vb.innerText.replace(/\s+/g, ' ') : '' };
});
const markScreen = (page) => page.evaluate(() => { const vb = document.getElementById('view-body'); if (vb && vb.firstElementChild) vb.firstElementChild.setAttribute('data-wcs-mark', '1'); });

(async () => {
  const label = OLD ? 'BASELINE pre-v0.104.6 (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : version;
  console.log('\n── a question waiting for you reaches Home on its own ── ' + label + ' ──\n');
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    // A
    console.log('A  Maya’s question arrives after Home is drawn');
    let s = await scenario(browser, MAYA_NOTE());
    ck('[precondition] the real app booted, signed in', s.ok);
    let before = await onScreen(s.page);
    ck('[precondition] Home is drawn while the question is still on its way (the race, made certain)',
       before.view === 'home' && before.homeDrawn && s.w.notifAsked > 0 && !before.card, JSON.stringify({ view: before.view, homeDrawn: before.homeDrawn, asked: s.w.notifAsked, card: before.card }));
    s.release();
    await s.page.waitForTimeout(1200);           // nothing pressed: the app must do it alone
    let after = await onScreen(s.page);
    ck('the question appears on Home, with nothing pressed', /Maya is waiting for your answer/.test(after.card), after.body.slice(0, 160));
    ck('...in full, the question itself', after.card.indexOf(QUESTION) > -1, after.card);
    ck('...with Answer from Saved beside it', /Answer from Saved/.test(after.card), after.card);
    ck('still on Home', after.view === 'home', after.view);
    ck('no error on the page', !s.w.log.some((l) => l.m === 'PAGEERROR'), s.w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p).join(' | '));
    await s.ctx.close();

    // B
    console.log('\nB  nothing waiting: Home is left alone');
    s = await scenario(browser, []);
    before = await onScreen(s.page);
    ck('[precondition] Home is drawn, the answer still on its way', before.view === 'home' && before.homeDrawn && s.w.notifAsked > 0, JSON.stringify({ view: before.view, asked: s.w.notifAsked }));
    await markScreen(s.page);
    ck('[precondition] the mark is on the drawn screen', (await onScreen(s.page)).mark);
    s.release();
    await s.page.waitForTimeout(1200);
    after = await onScreen(s.page);
    ck('Home is NOT redrawn when nothing is waiting (the mark survives)', after.mark);
    ck('...and no waiting card appears from nowhere', !after.card, after.card);
    await s.ctx.close();

    // C
    console.log('\nC  on the Inbox when it arrives (must not change)');
    s = await scenario(browser, MAYA_NOTE());
    await s.page.evaluate(() => { const t = document.querySelector('[data-action="nav"][data-view="inbox"]'); if (t) t.click(); });
    await s.page.waitForTimeout(500);
    before = await onScreen(s.page);
    ck('[precondition] on the Inbox, the question still on its way', before.view === 'inbox' && before.body.indexOf(QUESTION) < 0, before.view);
    s.release();
    await s.page.waitForTimeout(1200);
    after = await onScreen(s.page);
    ck('the Inbox shows the question when it lands', after.view === 'inbox' && after.body.indexOf(QUESTION) > -1, after.body.slice(0, 200));
    await s.ctx.close();
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
