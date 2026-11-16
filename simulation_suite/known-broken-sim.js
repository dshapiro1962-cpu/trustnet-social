// known-broken-sim.js - four items off CLAUDE.md's "Known broken" (v0.104.5).
//
// The REAL app in Chrome at 390px, SIGNED IN (a session set the way
// signout-sim does it, then a reload, so the real boot runs), against a
// stubbed server that records every request. Each check is a thing a person
// does, read off the wire or the drawn screen:
//
//   #1  a circle that was DECLINED, given a custom interest, is no longer
//       declined: the decline is deleted before the interest is inserted.
//   #7  "That's your own number": the real loader reads users.phone, and the
//       real Add friend form then refuses your own number - before anything is
//       sent.
//   #11 every open asks the server to link you wherever you were added
//       (rpc/link_me, 0060).
//   #12 inside WhatsApp's browser the home-screen sheet no longer promises
//       "you stay signed in" - Chrome will ask once - while everywhere else it
//       still says so (true there since v0.99.11).
//
//   node simulation_suite/known-broken-sim.js         web/index.html
//   node simulation_suite/known-broken-sim.js --old   pre-v0.104.5/ - MUST FAIL
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
// KB_PAGE=<file> runs a sabotaged copy instead.
const PAGE = process.env.KB_PAGE || (OLD ? path.join(__dirname, 'pre-v0.104.5', 'index.html') : path.join(REPO, 'web', 'index.html'));
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); }
catch (e) { console.log('SKIP: no Playwright in e2e/node_modules'); process.exit(2); }
const html = fs.readFileSync(PAGE);
const version = (html.toString('utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 220))); } };

const MY_PHONE = '+972500000099';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
function mintSession() {
  const id = crypto.randomUUID(), exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: id, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'maya@example.com' }) + '.c2ln';
  users[at] = { id, aud: 'authenticated', role: 'authenticated', email: 'maya@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}

async function wire(ctx, wire_) {
  await ctx.route('https://trustnetsocial.com/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/' || p === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    // An old page must be served a version.json that matches it, or it reloads itself.
    if (p === '/version.json') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.replace(/^\//, ''));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, body: fs.readFileSync(f) });
    return route.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    const bearer = String(req.headers()['authorization'] || '').replace(/^Bearer /, '');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const me = users[bearer];
    wire_.log.push({ m: req.method(), p: p + (u.search || '') });
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return p.indexOf('/rest/v1/') === 0 ? json([]) : json({});
    const uid = me.id, now = new Date().toISOString();
    if (p === '/rest/v1/users' && req.method() === 'GET')
      return json([{ id: uid, name: 'Maya', avatar: 'M', avatar_color: 'var(--circle-1)', email: 'maya@example.com', phone: MY_PHONE, joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && req.method() === 'GET')
      return json([{ id: 'c1', owner_id: uid, name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-7)', location: '', created_at: now, updated_at: now }]);
    // Travel was DECLINED for suggestions: the '_none' row a decline leaves.
    if (p === '/rest/v1/circle_interests' && req.method() === 'GET')
      return json([{ circle_id: 'c1', interest: '_none', source: 'declined', terms: [], is_custom: false }]);
    if (p === '/functions/v1/librarian') return json({ terms: ['ski touring', 'backcountry skiing', 'skins'] });
    if (p === '/rest/v1/rpc/resolve_contact') return json([{ state: 'new' }]);
    if (p === '/rest/v1/rpc/link_me') return json(0);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(null);
    if (p.indexOf('/rest/v1/') === 0) return json(req.method() === 'GET' ? [] : []);
    return json({});
  });
}
const ready = async (page) => {
  await page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
  return page.evaluate(async () => { const s = (await sb.auth.getSession()).data.session; const a = document.getElementById('app'); return !!s && !!a && getComputedStyle(a).display !== 'none'; });
};
async function signedIn(browser, ua) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua });
  const w = { log: [] };
  await wire(ctx, w);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => w.log.push({ m: 'PAGEERROR', p: String(e.message) }));
  await page.goto('https://trustnetsocial.com/');
  await ready(page);
  await page.evaluate(async (s) => { await sb.auth.setSession(s); }, mintSession());
  await page.reload();
  const ok = await ready(page);
  await page.waitForTimeout(1200);   // link_me is not awaited by the boot
  return { ctx, page, w, ok };
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1';

(async () => {
  console.log('\n── four items off the known-broken list ── ' + (OLD ? 'BASELINE pre-v0.104.5 (must FAIL)' : version) + ' ──\n');
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    const { ctx, page, w, ok } = await signedIn(browser, IPHONE);
    ck('[precondition] the real app booted, signed in', ok);

    // #11
    ck('#11 opening the app asks the server to link me wherever I was added (rpc/link_me)',
       w.log.some((l) => l.m === 'POST' && l.p.indexOf('/rest/v1/rpc/link_me') === 0), w.log.filter((l) => /rpc/.test(l.p)).map((l) => l.p).join(' '));

    // #7
    const phone = await page.evaluate(() => AppState.userProfile && AppState.userProfile.phone);
    ck('#7 the real loader reads the number the server holds for me', phone === MY_PHONE, String(phone));
    await page.evaluate(() => openModal('add-member', { circleId: 'c1' }));
    await page.waitForTimeout(300);
    const formThere = await page.locator('#nm-phone').count();
    ck('[precondition] the Add friend form is open, with a number box', formThere === 1);
    await page.fill('#nm-name', 'Me again');
    await page.selectOption('#nm-country', 'IL').catch(() => {});
    await page.fill('#nm-phone', '050 000 0099');
    const n0 = w.log.length;
    await page.click('[data-action="save-member"]');
    await page.waitForTimeout(800);
    const sent = w.log.slice(n0).filter((l) => l.m !== 'GET' && l.m !== 'OPTIONS');
    const said = await page.evaluate(() => document.body.innerText);
    ck('#7 my own number is refused, in words', /That.s your own number/.test(said));
    ck('#7 ...before anything is sent (no lookup, no member written)', !sent.some((l) => /resolve_contact|\/rest\/v1\/members/.test(l.p)), sent.map((l) => l.m + ' ' + l.p).join(' | '));
    await page.evaluate(() => closeModal());

    // #1
    await page.evaluate(() => { window.confirm = function () { return true; }; openModal('interests', { circleId: 'c1' }); });
    await page.waitForTimeout(300);
    ck('[precondition] the interests sheet is open with its custom box', (await page.locator('#ci-custom').count()) === 1);
    await page.fill('#ci-custom', 'ski touring');
    const n1 = w.log.length;
    await page.click('[data-action="add-custom-interest"]');
    await page.waitForTimeout(1500);
    const after = w.log.slice(n1);
    const del = after.findIndex((l) => l.m === 'DELETE' && /\/rest\/v1\/circle_interests\?/.test(l.p) && /circle_id=eq\.c1/.test(l.p) && /source=eq\.declined/.test(l.p));
    const ins = after.findIndex((l) => l.m === 'POST' && /\/rest\/v1\/circle_interests/.test(l.p));
    ck('[precondition] the custom interest is inserted', ins > -1, after.map((l) => l.m + ' ' + l.p).join(' | '));
    ck('#1 the decline is deleted - only the decline, only this circle', del > -1, after.map((l) => l.m + ' ' + l.p).join(' | '));
    ck('#1 ...BEFORE the interest is inserted', del > -1 && ins > -1 && del < ins, 'delete at ' + del + ', insert at ' + ins);
    const wipe = after.some((l) => l.m === 'DELETE' && /circle_interests/.test(l.p) && !/source=eq\.declined/.test(l.p));
    ck('#1 ...and nothing else of the circle’s interests is deleted', !wipe);
    ck('no error on the page throughout', !w.log.some((l) => l.m === 'PAGEERROR'), w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p).join(' | '));
    await ctx.close();

    // #12
    const sheetText = async (ua) => {
      const s = await signedIn(browser, ua);
      await s.page.evaluate(() => openModal('home-screen'));
      await s.page.waitForTimeout(300);
      const t = await s.page.evaluate(() => { const m = document.querySelector('#modal-root .modal'); return m ? m.innerText : ''; });
      await s.ctx.close();
      return t;
    };
    const inWa = await sheetText(IPHONE + ' WhatsApp/25.20.79');
    ck('[precondition] inside WhatsApp the sheet is the "Open Trustnet in your browser" one', /Open Trustnet in your browser/.test(inWa), inWa.slice(0, 80));
    ck('#12 inside WhatsApp it does NOT promise "you stay signed in"', !/stay signed in/i.test(inWa), inWa.replace(/\s+/g, ' ').slice(0, 200));
    ck('#12 ...it says Chrome will ask you to sign in once more', /sign in once more/i.test(inWa));
    const elsewhere = await sheetText(IPHONE);
    ck('#12 everywhere else it still says "You stay signed in" (true since v0.99.11)', /You stay signed in/.test(elsewhere), elsewhere.replace(/\s+/g, ' ').slice(0, 160));
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
