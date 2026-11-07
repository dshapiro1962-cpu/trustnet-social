// ═══════════════════════════════════════════════════════════════════════════
// collection-back-sim — a shared list always has a way back into the app
// (v0.104.2).
//
// dan, 7 Nov 2026: "once you toggle the view of a collection there is no way
// to get back to the app". Reproduced: Saved > More > View opened the list in
// a window of its own (target="tn_ext"), with nothing in its history, and the
// page offered its owner nothing that led to the app - the logo was not a
// link, and the one button said "Copy share link". The Inbox's View list, for
// a list someone sent you, opened it the same way.
//
// Now both open the list in the SAME window, and the logo is the way back:
// for someone signed in it reads "‹ Trustnet" and goes BACK to where they
// were; opened from WhatsApp it opens the app; a signed-out visitor gets the
// logo as a plain link, with no "‹" (they did not come from Trustnet).
//
// It runs the REAL app and the REAL list page in Chrome at 390px, PRESSES
// what a person would press, and asks where they ended up.
//
//   node collection-back-sim.js         live pages, must PASS
//   node collection-back-sim.js --old   pre-v0.104.2/, must FAIL (exit 1)
// ═══════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');

const OLD = process.argv.indexOf('--old') > -1;
const REPO = path.join(__dirname, '..');
const KEY = 'sb-kgsdtfrcyjrxeyqqxoic-auth-token';
const ORIGIN = 'https://trustnetsocial.com';
const pageFile = (name) => {
  const old = path.join(__dirname, 'pre-v0.104.2', name);
  return OLD && fs.existsSync(old) ? old : path.join(REPO, 'web', name);
};
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); }
catch (e) { console.log('\n  SKIP: Playwright not found\n'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => {
  if (c) { pass++; console.log('  ok    ' + n); }
  else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 300))); }
};

const LISTS = {
  tokA: { title: 'Best of Puglia', description: '', curator: 'Dan Shapiro', owner_id: 'u0', count: 1, items: [{ name: 'Masseria Moroseta', location: 'Ostuni', category: 'travel', note: 'Book the terrace room.' }] },
  tokB: { title: 'Lecce on a Sunday', description: '', curator: 'May Shapiro', owner_id: 'u7', count: 1, items: [{ name: 'Arte', location: 'Lecce', category: 'dining' }] },
};
const version = (fs.readFileSync(pageFile('index.html'), 'utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';

async function wire(ctx) {
  await ctx.route(ORIGIN + '/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    // An old page must be served a version.json that matches it, or it
    // reloads itself mid-run as out of date.
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = pageFile(p === '/' ? 'index.html' : p.replace(/^\//, ''));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : undefined, body: fs.readFileSync(f) });
  });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (p === '/functions/v1/get-collection') {
      let t = ''; try { t = JSON.parse(req.postData() || '{}').token; } catch (e) {}
      return LISTS[t] ? json(LISTS[t]) : json({ error: 'not found' }, 404);
    }
    if (p === '/auth/v1/user') return json({ msg: 'no session' }, 401);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
}
const settle = (page) => page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !ls || getComputedStyle(ls).display === 'none' || ls.style.opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
const signIn = (ctx, uid) => ctx.addCookies([{ name: KEY + '.0', value: encodeURIComponent(JSON.stringify({ access_token: 'x', user: { id: uid } })), domain: 'trustnetsocial.com', path: '/', secure: true, sameSite: 'Lax' }]);

function seed() {
  var now = Date.now(), iso = function (t) { return new Date(t).toISOString(); };
  AppState.isDemoMode = false;
  AppState.userProfile = { id: 'u0', name: 'Dan Shapiro', avatar: 'DS', avatarColor: 'var(--circle-1)', bio: '', location: '', shareByDefault: true, email: 'dan@example.com', joinedDate: iso(now) };
  AppState._feedFetched = AppState._notifFetched = AppState._notifSeeded = AppState._answeredFetched = AppState._tmFetched = true;
  AppState._tmData = []; AppState._answered = []; AppState._feed = []; AppState.people = []; AppState.circleInterests = []; AppState.suggestions = [];
  AppState.userCircles = []; AppState.userMembers = []; AppState.userQueries = [];
  AppState.userCanonicals = [{ id: 'k1', type: 'place', name: 'Masseria Moroseta', category: '', kind: 'hotel', location: 'Ostuni', description: '', imageEmoji: '', primaryCategory: 'travel', aiTags: [], imageUrl: '', hasSearchDoc: true }];
  AppState.userRecs = [{ id: 'r1', canonicalId: 'k1', circleId: null, recommendedBy: null, note: '', rating: 0, tags: [], status: 'saved', date: iso(now), addedAt: iso(now), category: '' }];
  AppState.userCollections = [{ id: 'col1', title: 'Best of Puglia', token: 'tokA', recIds: ['r1'] }];
  AppState._notifications = [{ id: 'n2', type: 'collection_shared', title: 'May sent you a list', body: 'Lecce on a Sunday', circle_id: null, actor_name: 'May', created_at: iso(now - 36e5), response_token: null, query_id: null, link_url: 'https://trustnetsocial.com/collection.html?t=tokB', handled_at: null }];
  document.getElementById('login').style.display = 'none';
  document.getElementById('onboarding').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
  // Survives only if the browser keeps this page as it was when we come back.
  window.__tnSeeded = true;
}

// The list page: the thing to press to get to the app, and what it says.
const wayBack = (page) => page.evaluate((origin) => {
  const links = [].slice.call(document.querySelectorAll('a[href]')).filter((a) => {
    if (a.getBoundingClientRect().height <= 0) return false;
    const u = new URL(a.href); return u.origin === origin && (u.pathname === '/' || u.pathname === '/index.html') && !u.search;
  });
  const a = links[0];
  return a ? { text: a.innerText.replace(/\s+/g, ' ').trim(), aria: a.getAttribute('aria-label') || '', id: a.id } : null;
}, ORIGIN);
// Press it, and report where we are and HOW we got there.
async function pressBack(page) {
  const a = await wayBack(page);
  if (!a) return { pressed: false };
  const sel = a.id ? '#' + a.id : 'a[href="/"]';
  await Promise.all([page.waitForNavigation({ timeout: 8000 }).catch(() => {}), page.locator(sel).first().click()]);
  await settle(page);
  return page.evaluate(() => ({ pressed: true, path: location.pathname, app: !!document.getElementById('app'),
    nav: (performance.getEntriesByType('navigation')[0] || {}).type || '', kept: !!window.__tnSeeded,
    onSaved: !!document.querySelector('.lib-wrap') && getComputedStyle(document.getElementById('app')).display !== 'none' }));
}
// Open a link in the app and say whether it stayed in this window.
async function follow(ctx, page, locator) {
  const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 3000 }).catch(() => null), locator.click()]);
  const where = pop || page;
  await where.waitForLoadState('domcontentloaded').catch(() => {});
  await where.waitForSelector('#c-title', { timeout: 10000 }).catch(() => {});
  await where.waitForFunction(() => !/Loading/.test((document.getElementById('c-title') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
  return { list: where, newWindow: !!pop, url: where.url() };
}

(async () => {
  console.log('\n── a shared list has a way back ── ' + (OLD ? 'BASELINE pre-v0.104.2/ (must FAIL)' : 'live pages') + ' ──');
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  const phone = async (scheme) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme || 'light' }); await wire(c); return c; };
  const app = async (ctx, go) => {
    const page = await ctx.newPage();
    await page.goto(ORIGIN + '/'); await settle(page); await page.waitForTimeout(300);
    await page.evaluate((o) => { (0, eval)('(' + o.seed + ')')(); (0, eval)(o.go); }, { seed: seed.toString(), go });
    await page.waitForTimeout(400);
    return page;
  };
  try {
    // ── 1 · your own list, from Saved ─────────────────────────────────────────
    console.log('\n── 1 · your own list: Saved > More > View ──\n');
    {
      const ctx = await phone();
      const page = await app(ctx, "showView('library')");
      await page.locator('[data-action="toggle-lib-more"]').click().catch(() => {});
      await page.waitForTimeout(300);
      await signIn(ctx, 'u0');   // the list page knows its owner from the sign-in cookie
      const view = page.locator('#collections-strip a', { hasText: /^View$/ });
      ck('[precondition] Saved > More shows your list, with View', await view.count() === 1);
      const f = await follow(ctx, page, view);
      ck('View opens the list in THIS window, not one of its own', !f.newWindow && /\/collection\.html\?t=tokA$/.test(f.url), (f.newWindow ? 'a new window: ' : '') + f.url);
      const wb = await wayBack(f.list);
      ck('your list shows you the way back: "‹ Trustnet"', !!wb && /‹/.test(wb.text) && /Trustnet/.test(wb.text), JSON.stringify(wb));
      const r = await pressBack(f.list);
      ck('...pressing it returns to the app', r.pressed && r.path === '/' && r.app, JSON.stringify(r));
      ck('...by going BACK to where you were, not by opening the app afresh', r.pressed && (r.nav === 'back_forward' || r.kept), JSON.stringify(r));
      if (r.pressed) console.log('        (here Chrome ' + (r.kept ? 'kept the app as it was: back on Saved' : 'reloaded the app on the way back') + ')');
      await ctx.close();
    }

    // ── 2 · a list someone sent you, from the Inbox ───────────────────────────
    console.log('\n── 2 · a list you were sent: Inbox > View list ──\n');
    {
      const ctx = await phone();
      const page = await app(ctx, "showView('inbox')");
      await signIn(ctx, 'u0');
      const view = page.locator('a', { hasText: /^View list$/ });
      ck('[precondition] the Inbox shows the list you were sent, with View list', await view.count() === 1);
      const f = await follow(ctx, page, view);
      ck('View list opens it in THIS window', !f.newWindow && /\/collection\.html\?t=tokB$/.test(f.url), (f.newWindow ? 'a new window: ' : '') + f.url);
      const wb = await wayBack(f.list);
      ck('a friend\'s list shows "‹ Trustnet" too', !!wb && /‹/.test(wb.text) && /Trustnet/.test(wb.text), JSON.stringify(wb));
      const r = await pressBack(f.list);
      ck('...pressing it returns to the app', r.pressed && r.path === '/' && r.app, JSON.stringify(r));
      await ctx.close();
    }

    // ── 3 · opened from WhatsApp ──────────────────────────────────────────────
    console.log('\n── 3 · the link opened from WhatsApp ──\n');
    {
      const ctx = await phone();
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/collection.html?t=tokB');
      await page.waitForFunction(() => !/Loading/.test((document.getElementById('c-title') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const wb = await wayBack(page);
      ck('a visitor (signed out): the Trustnet logo leads to the app', !!wb && /Trustnet/.test(wb.text), JSON.stringify(wb));
      ck('...with no "‹": they did not come from Trustnet', !!wb && !/‹/.test(wb.text), JSON.stringify(wb));
      const r = await pressBack(page);
      ck('...and pressing it opens the app', r.pressed && r.path === '/' && r.app, JSON.stringify(r));
      await ctx.close();
    }
    {
      const ctx = await phone();
      await signIn(ctx, 'u0');
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/collection.html?t=tokB');
      await page.waitForFunction(() => !/Loading/.test((document.getElementById('c-title') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const wb = await wayBack(page);
      const r = await pressBack(page);
      // Nothing to go back to here: "back" must not be a button that does nothing.
      ck('signed in, opened from WhatsApp: "‹ Trustnet" opens the app (there is nothing to go back to)', !!wb && /‹/.test(wb.text) && r.pressed && r.path === '/' && r.app, JSON.stringify({ wb, r }));
      await ctx.close();
    }

    // ── 4 · a list that cannot load ───────────────────────────────────────────
    console.log('\n── 4 · when the list cannot load ──\n');
    {
      const ctx = await phone();
      await signIn(ctx, 'u0');
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/collection.html?t=gone');
      await page.waitForFunction(() => !/Loading/.test((document.getElementById('c-title') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const title = await page.evaluate(() => document.getElementById('c-title').textContent);
      const wb = await wayBack(page);
      ck('a list that cannot load still shows the way back', /not found|problem/i.test(title) && !!wb && /‹/.test(wb.text), title + ' / ' + JSON.stringify(wb));
      await ctx.close();
    }

    // ── 5 · readable, by day and by night ─────────────────────────────────────
    // Its first picture showed the header at night fading from near-black to
    // light blue under DARK text: it wore the button colours (--accent /
    // --on-accent), which flip at night. Measured against every colour the
    // header's gradient passes through, not against one token.
    console.log('\n── 5 · the way back can be read, by day and by night ──\n');
    for (const scheme of ['light', 'dark']) {
      const ctx = await phone(scheme);
      await signIn(ctx, 'u0');
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/collection.html?t=tokA');
      await page.waitForFunction(() => !/Loading/.test((document.getElementById('c-title') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const m = await page.evaluate(() => {
        const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
        const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const hero = document.querySelector('.hero');
        const stops = (getComputedStyle(hero).backgroundImage.match(/rgba?\([^)]*\)/g) || [getComputedStyle(hero).backgroundColor]).map(rgb);
        const worst = (el) => el ? Math.min.apply(null, stops.map((s) => ratio(rgb(getComputedStyle(el).color), s))) : 0;
        return { back: Math.round(worst(document.getElementById('c-home') || document.querySelector('.logo')) * 10) / 10,
          title: Math.round(worst(document.getElementById('c-title')) * 10) / 10, stops: stops.length };
      });
      const when = scheme === 'light' ? 'by day' : 'at night';
      ck('"‹ Trustnet" and the list\'s name can be read ' + when + ' (4.5:1 on every colour of the header)', m.stops >= 1 && m.back >= 4.5 && m.title >= 4.5, JSON.stringify(m));
      await ctx.close();
    }
  } catch (e) {
    fail++; console.log('  FAIL  threw: ' + (e && e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
  }

  console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
  if (OLD) {
    console.log(fail > 0
      ? '  CONTROL OK — before the fix, a list opened from the app has no way back.\n'
      : '  CONTROL BROKEN — the baseline PASSES. These checks measure nothing.\n');
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('\n  THREW: ' + (e && e.stack || e) + '\n'); process.exit(1); });
