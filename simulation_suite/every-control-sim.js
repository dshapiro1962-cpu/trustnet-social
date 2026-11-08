// ═══════════════════════════════════════════════════════════════════════════
// every-control-sim — there is always a way out (v0.104.3).
//
// dan, 8 Nov 2026, after Needs filing had "no way back" the day after a list
// had none: "conduct a thorough analysis and test for every screen and
// function ... so we dont have to patch all the time". The audit pressed every
// control on 18 screens and 20 sheets. No control threw. What it found were
// all one kind of fault - a way out that was missing, cut off or in another
// window - and nothing in the suite had ever asked "can the person get back?".
// This asks it, of everything, before every push:
//
//   1. every screen and every sheet opens without an error and shows a way
//      out: the tab bar or a back on a screen, a close inside a sheet
//   2. nothing you can press is cut off at the screen edge, and a switch that
//      opens or closes something (or refreshes) never sits in a row that
//      scrolls sideways - at the end of one it is cut off, and so is the way
//      to close what it opened (Needs filing, More, the Inbox's refresh)
//   3. what a switch opens can be closed from what is then on screen
//   4. from inside the app, our own pages never open a window of their own
//      (the answer page, a list, privacy)
//   5. every page the app sends you to has a way back, and PRESSING it lands
//      you back: the answer page, the film from Help
//
// The REAL app and pages in Chrome at 390x844, Supabase stubbed.
//
//   node every-control-sim.js         live pages, must PASS
//   node every-control-sim.js --old   pre-v0.104.3/, must FAIL (exit 1)
//
// The deep version - press EVERY control, one at a time, on a fresh app - is
// the audit itself; this is the part fast enough to run on every change.
// ═══════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');

const OLD = process.argv.indexOf('--old') > -1;
const REPO = path.join(__dirname, '..');
const ORIGIN = 'https://trustnetsocial.com';
const KEY = 'sb-kgsdtfrcyjrxeyqqxoic-auth-token';
const pageFile = (name) => {
  const old = path.join(__dirname, 'pre-v0.104.3', name);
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
const version = (fs.readFileSync(pageFile('index.html'), 'utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';

function seed() {
  var now = Date.now(), d = 864e5, iso = function (t) { return new Date(t).toISOString(); };
  CURRENT_UID = 'u0';   // every save starts `if (!CURRENT_UID) return;`
  AppState.isDemoMode = false;
  AppState.userProfile = { id: 'u0', name: 'Dan Shapiro', avatar: 'DS', avatarColor: 'var(--circle-1)', bio: '', location: 'Tel Aviv', shareByDefault: true, email: 'dan@example.com', joinedDate: iso(now - 60 * d) };
  AppState._feedFetched = AppState._notifFetched = AppState._notifSeeded = AppState._answeredFetched = AppState._tmFetched = true;
  AppState._tmData = []; AppState._answered = []; AppState.people = []; AppState.circleInterests = []; AppState.suggestions = [];
  AppState._feed = [{ canonical_id: 'kf1', recommender_name: 'May Shapiro', can_name: 'Trattoria Nonna Nietta', can_category: 'restaurant', can_location: 'Ostuni', note: '' }];
  AppState.userCircles = [
    { id: 'c1', ownerId: 'u0', name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-7)', location: '', isOwn: true, createdAt: iso(now - 90 * d), memberIds: ['m1', 'm2'] },
    { id: 'c2', ownerId: 'u0', name: 'Family', domain: 'general', description: '', color: 'var(--circle-3)', location: '', isOwn: true, createdAt: iso(now - 80 * d), memberIds: ['m3'] },
    { id: 'c3', ownerId: 'u0', name: 'Restaurants in Tel Aviv', domain: 'dining', description: '', color: 'var(--circle-2)', location: '', isOwn: true, createdAt: iso(now - 70 * d), memberIds: [] }];
  AppState.userMembers = [
    { id: 'm1', circleId: 'c1', name: 'Tom Shapiro', avatar: 'TS', avatarColor: 'var(--circle-4)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000001', responseRate: 'unknown', isExternalSource: false, linkedUserId: 'u1' },
    { id: 'm2', circleId: 'c1', name: 'May Shapiro', avatar: 'MS', avatarColor: 'var(--circle-5)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000003', responseRate: 'unknown', isExternalSource: false, linkedUserId: null },
    { id: 'm3', circleId: 'c2', name: 'Rany Levi', avatar: 'RL', avatarColor: 'var(--circle-2)', trustBasis: '', contactMethod: 'whatsapp', contactValue: '+972500000004', responseRate: 'unknown', isExternalSource: false, linkedUserId: null }];
  var can = function (id, name, kind, loc, pc) { return { id: id, type: 'place', name: name, category: '', kind: kind, location: loc, description: '', imageEmoji: '', primaryCategory: pc, aiTags: [], imageUrl: '', hasSearchDoc: true }; };
  AppState.userCanonicals = [can('k1', 'Masseria Moroseta', 'hotel', 'Ostuni, Puglia', 'travel'), can('k2', 'Arte', 'restaurant', 'Lecce', 'dining'), can('k3', 'Demon Copperhead', 'book', '', 'culture'), can('k4', 'Mitzpe Ramon Inn', 'hotel', 'Mitzpe Ramon', 'travel')];
  var rec = function (id, k, c, by, days) { return { id: id, canonicalId: k, circleId: c, recommendedBy: by, note: '', rating: 0, tags: [], status: 'saved', date: iso(now - days * d), addedAt: iso(now - days * d), category: '' }; };
  AppState.userRecs = [rec('r1', 'k1', 'c1', 'm1', 1), rec('r2', 'k2', 'c1', 'm2', 2), rec('r3', 'k3', 'c2', 'm3', 4), rec('r4', 'k4', null, null, 5)];
  var resp = function (id, mid, name) { return { id: id, contactId: mid, isAnonymous: false, degree: 1, recName: name, recNote: '', recLoc: '', recEmoji: '', savedToLibrary: false, respondedAt: iso(now - d) }; };
  AppState.userQueries = [{ id: 'q1', circleId: 'c1', text: 'Hotels in Apulia?', degree: 1, status: 'sent', sentAt: iso(now - 3 * d), resolvedAt: null, chosenResponseId: null, responses: [resp('x1', 'm1', 'Masseria Moroseta'), resp('x2', 'm2', 'Borgo Egnazia')] }];
  AppState.userCollections = [{ id: 'col1', title: 'Best of Puglia', token: 'tokA', recIds: ['r1', 'r2'] }];
  AppState._notifications = [
    { id: 'n1', type: 'query', title: 'Tom is asking for a recommendation', body: 'Where do we eat in Lecce on a Sunday?', circle_id: null, actor_name: 'Tom', created_at: iso(now - d / 2), response_token: 'tok1', query_id: null, link_url: null, handled_at: null },
    { id: 'n2', type: 'collection_shared', title: 'May sent you a list', body: 'Lecce', circle_id: null, actor_name: 'May', created_at: iso(now - d), response_token: null, query_id: null, link_url: 'https://trustnetsocial.com/collection.html?t=tokB', handled_at: null }];
  AppState._circleLink = { circleId: 'c1', circleName: 'Travel', url: 'https://trustnetsocial.com/j/abc' };
  document.getElementById('login').style.display = 'none';
  document.getElementById('onboarding').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
}

const SCREENS = [
  ['Home', "showView('home')"], ['Ask', "AppState.queryMode='ask'; showView('query',{circleId:'c1'})"],
  ['Recommend', "AppState.queryMode='recommend'; showView('query',{circleId:'c1'})"], ['Saved', "showView('library')"],
  ['Saved, Needs filing open', "AppState.libTrayOpen=true; showView('library')"], ['Saved, More open', "AppState.libMoreOpen=true; showView('library')"],
  ['An item', "showView('rec-detail',{recId:'r1'})"], ['Inbox', "showView('inbox')"], ['Circles', "showView('circles')"],
  ['A circle', "showView('circle-detail',{circleId:'c1'})"], ['Your questions', "showView('history')"], ['A question', "showView('history-detail',{queryId:'q1'})"],
  ['Answered by you', "showView('answered')"], ['Profile', "showView('profile')"], ['Settings', "showView('settings')"], ['Taste match', "showView('taste-match')"],
  ['The menu', "showView('home'); document.getElementById('topbar-menu').click()"],
];
const S = (n, p, over) => [n + ' (sheet)', over + "; openModal('" + n + "'," + JSON.stringify(p || {}) + ')'];
const LIB = "showView('library')", CIR = "showView('circle-detail',{circleId:'c1'})", Q = "showView('history-detail',{queryId:'q1'})", HOME = "showView('home')";
const SHEETS = [S('fab-menu', {}, HOME), S('add-circle', {}, "showView('circles')"), S('add-member', { circleId: 'c1' }, CIR), S('add-rec', {}, LIB), S('reply', { respId: 'x2', memberName: 'May Shapiro' }, Q),
  S('interests', { circleId: 'c1' }, CIR), S('invite', { circleId: 'c1', circleName: 'Travel' }, CIR), S('circle-link', {}, CIR), S('fix-category', { canId: 'k1' }, LIB),
  S('resolve-query', { queryId: 'q1' }, Q), S('sheet-send', { topic: 'Puglia' }, LIB), S('home-screen', {}, HOME), S('circle-more', { circleId: 'c1' }, CIR),
  S('collection-create', {}, LIB), S('collection-send', { token: 'tokA', title: 'Best of Puglia' }, LIB), S('chat-import', {}, LIB), S('edit-rec', { recId: 'r1' }, LIB),
  S('share-rec', { recId: 'r1' }, LIB), S('edit-circle', { circleId: 'c1' }, CIR), S('edit-collection', { collId: 'col1' }, LIB)];

async function wire(ctx) {
  await ctx.route(ORIGIN + '/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    // An old page must be served a version.json that matches it, or it reloads itself mid-run.
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const name = p === '/' ? 'index.html' : p.replace(/^\//, '');
    const f = pageFile(name);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : undefined, body: fs.readFileSync(f) });
  });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (p === '/auth/v1/user') return json({ msg: 'no session' }, 401);
    if (p === '/functions/v1/response-meta') return json({ requester_name: 'Tom', circle_name: 'Travel', query_text: 'Where do we eat in Lecce on a Sunday?' });
    if (p === '/rest/v1/rpc/resolve_contact') return json([{ state: 'new' }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
}
const settle = (page) => page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !ls || getComputedStyle(ls).display === 'none' || ls.style.opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
const signIn = (ctx) => ctx.addCookies([{ name: KEY + '.0', value: encodeURIComponent(JSON.stringify({ access_token: 'x', user: { id: 'u0' } })), domain: 'trustnetsocial.com', path: '/', secure: true, sameSite: 'Lax' }]);

// What is on screen: errors aside, the way out, and the rules of section 2.
const inspect = (page) => page.evaluate(() => {
  const shown = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.1 && r.width > 0 && r.height > 0; };
  const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const whole = (el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; };
  const desc = (el) => ((el.innerText || el.getAttribute('aria-label') || el.getAttribute('data-action') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 28));
  const sheet = document.querySelector('#modal-root .modal-overlay');
  const menuEl = document.getElementById('tn-menu');
  const menu = menuEl && !menuEl.hidden ? menuEl : null;
  const ways = [];
  if (menu && !sheet) {
    [].forEach.call(menu.querySelectorAll('button, a, [data-action]'), (b) => { if (shown(b) && onScreen(b) && /close/i.test((b.getAttribute('data-action') || '') + ' ' + (b.innerText || '') + ' ' + (b.getAttribute('aria-label') || ''))) ways.push('menu: ' + desc(b)); });
  } else if (sheet) {
    [].forEach.call(sheet.querySelectorAll('button, a, [data-action]'), (b) => {
      if (shown(b) && onScreen(b) && (/close/.test(b.getAttribute('data-action') || '') || /^(×|✕|cancel|close|done|got it|not now)/i.test((b.innerText || '').trim()))) ways.push('sheet: ' + desc(b));
    });
  } else {
    const bar = document.getElementById('mobile-tabbar');
    if (bar && shown(bar) && onScreen(bar)) ways.push('tab bar');
    [].forEach.call(document.querySelectorAll('.tn-back, [data-action="back"], [data-action="close-sheet"]'), (b) => { if (shown(b) && onScreen(b)) ways.push('back'); });
  }
  // what a person could press right now (behind an open sheet: nothing)
  const root = sheet || menu || document.getElementById('app');
  const controls = [].filter.call(root.querySelectorAll('button, a[href], [data-action], select'), (el) => shown(el) && onScreen(el));
  const cut = controls.filter((el) => !whole(el) && !el.closest('.tn-hscroll')).map(desc);
  const switchInScroll = [].filter.call(root.querySelectorAll('.tn-hscroll [data-action^="toggle-"], .tn-hscroll [data-action="refresh-inbox"]'), shown).map(desc);
  const ownNewWindow = [].filter.call(root.querySelectorAll('a[href][target]'), (a) => { try { return new URL(a.href).origin === location.origin; } catch (e) { return false; } }).map((a) => desc(a) + ' -> ' + a.getAttribute('href').slice(0, 30));
  return { ways, cut, switchInScroll, ownNewWindow };
});

(async () => {
  console.log('\n── there is always a way out ── ' + (OLD ? 'BASELINE pre-v0.104.3/ (must FAIL)' : 'live pages') + ' ──');
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  const phone = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(c); return c; };
  const app = async (ctx, go) => {
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e.message || e)));
    await page.goto(ORIGIN + '/'); await settle(page); await page.waitForTimeout(250);
    await page.evaluate((o) => { (0, eval)('(' + o.seed + ')')(); (0, eval)(o.go); }, { seed: seed.toString(), go });
    await page.waitForTimeout(700);   // let a sheet finish growing before anything is measured
    return { page, errors };
  };
  try {
    // ── 1-4 · every screen and every sheet ───────────────────────────────────
    const all = { open: [], noWay: [], cut: [], switchInScroll: [], ownNewWindow: [] };
    for (const [name, go] of SCREENS.concat(SHEETS)) {
      const ctx = await phone();
      const { page, errors } = await app(ctx, go);
      const r = await inspect(page);
      if (errors.length) all.open.push(name + ': ' + errors[0]);
      if (!r.ways.length) all.noWay.push(name);
      r.cut.forEach((c) => all.cut.push(name + ': ' + c));
      r.switchInScroll.forEach((c) => all.switchInScroll.push(name + ': ' + c));
      r.ownNewWindow.forEach((c) => all.ownNewWindow.push(name + ': ' + c));
      await ctx.close();
    }
    console.log('\n── 1 · ' + SCREENS.length + ' screens and ' + SHEETS.length + ' sheets ──\n');
    ck('every screen and sheet opens without an error', !all.open.length, all.open.join(' | '));
    ck('every screen shows the tab bar or a back, every sheet a close', !all.noWay.length, all.noWay.join(', '));
    console.log('\n── 2 · nothing to press is cut off ──\n');
    ck('nothing you can press is cut off at the screen edge (outside rows that scroll sideways)', !all.cut.length, all.cut.join(' | '));
    ck('no switch that opens, closes or refreshes sits in a row that scrolls sideways', !all.switchInScroll.length, all.switchInScroll.join(' | '));
    console.log('\n── 4 · our own pages stay in this window ──\n');
    ck('no link to one of our own pages opens a window of its own', !all.ownNewWindow.length, all.ownNewWindow.join(' | '));

    // ── 3 · what a switch opens can be closed from what is on screen ─────────
    console.log('\n── 3 · what a switch opens can be closed ──\n');
    {
      const ctx = await phone();
      const { page } = await app(ctx, "showView('library')");
      const sw = page.locator('#app [data-action="toggle-lib-tray"]').first();
      await sw.click({ timeout: 3000 }).catch(() => sw.evaluate((e) => e.click()));
      await page.waitForTimeout(400);
      const open = await page.evaluate(() => !!document.getElementById('triage-tray'));
      const close = await page.evaluate(() => { const r = [].filter.call(document.querySelectorAll('[data-action="toggle-lib-tray"]'), (e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= 0 && b.bottom <= innerHeight; }); return r.map((e) => e.innerText.trim().replace(/\s+/g, ' ')); });
      ck('Needs filing opens, and something WHOLLY on screen closes it', open && close.length > 0, JSON.stringify({ open, close }));
      // The tray carries its OWN close, not only the switch that opened it: a
      // long tray pushes that switch out of sight. (Its first sabotage - Done
      // removed - passed the check above, because the switch now sits whole in
      // a row of its own. Both are kept; this holds the second.)
      const own = await page.evaluate(() => { const t = document.getElementById('triage-tray'); const b = t && t.querySelector('[data-action="toggle-lib-tray"]'); return b ? b.innerText.trim() : ''; });
      ck('...and the tray itself carries a way to close it', open && !!own, JSON.stringify(own));
      if (close.length) {
        const done = page.locator('#triage-tray [data-action="toggle-lib-tray"]').first();
        if (await done.count()) await done.click(); else await page.locator('[data-action="toggle-lib-tray"]').first().click();
        await page.waitForTimeout(300);
      }
      ck('...and pressing it closes the tray', open && close.length > 0 && !(await page.evaluate(() => !!document.getElementById('triage-tray'))));
      await ctx.close();
    }

    // ── 5 · pages the app sends you to have a way back, and it works ─────────
    console.log('\n── 5 · the way back from the pages the app opens ──\n');
    {
      const ctx = await phone();
      const { page } = await app(ctx, "showView('home')");
      await signIn(ctx);
      const answer = page.locator('#app a', { hasText: /^Answer/ }).first();
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 2500 }).catch(() => null), answer.click()]);
      const here = pop || page;
      await here.waitForLoadState('domcontentloaded').catch(() => {});
      await here.waitForTimeout(800);
      ck('Answer (Home) opens the answer page in THIS window', !pop && /\/respond\.html/.test(here.url()), (pop ? 'a new window: ' : '') + here.url());
      const back = await here.evaluate(() => { const a = [].filter.call(document.querySelectorAll('a[href]'), (x) => { try { const u = new URL(x.href); return u.origin === location.origin && u.pathname === '/'; } catch (e) { return false; } })[0]; const r = a && a.getBoundingClientRect(); return a ? { text: a.innerText.trim(), top: Math.round(r.top) } : null; });
      ck('...signed in, it shows "‹ Trustnet" at the top', !!back && /‹/.test(back.text) && back.top < 120, JSON.stringify(back));
      if (back) {
        await Promise.all([here.waitForNavigation({ timeout: 8000 }).catch(() => {}), here.locator('#r-home, a.brand').first().click().catch(() => {})]);
        await settle(here);
      }
      ck('...and pressing it goes BACK into the app', !!back && new URL(here.url()).pathname === '/' && (await here.evaluate(() => (performance.getEntriesByType('navigation')[0] || {}).type)) === 'back_forward', here.url());
      await ctx.close();
    }
    {
      // someone answering from WhatsApp, not signed in: the page as it was
      const ctx = await phone();
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/respond.html?t=tok1'); await page.waitForTimeout(900);
      const r = await page.evaluate(() => { const b = document.querySelector('.hero .brand'); return b ? { text: b.innerText.trim(), link: !!b.getAttribute('href') } : null; });
      ck('an answerer from WhatsApp, not signed in, sees the page as before (the name, not a link)', !!r && r.text === 'Trustnet' && !r.link, JSON.stringify(r));
      await ctx.close();
    }
    {
      const ctx = await phone();
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/support.html'); await page.waitForTimeout(500);
      const film = page.locator('a[href*="film"]').first();
      ck('[precondition] Help links to the film', await film.count() === 1);
      await Promise.all([page.waitForNavigation({ timeout: 8000 }).catch(() => {}), film.click().catch(() => {})]);
      await page.waitForTimeout(700);
      const b = await page.evaluate(() => { const a = document.getElementById('film-back'); if (!a) return null; const r = a.getBoundingClientRect(); return { shown: !a.hidden && r.height > 0, top: Math.round(r.top) }; });
      ck('the film opened from Help has a way back', /\/film\.html/.test(page.url()) && !!b && b.shown, JSON.stringify(b) + ' ' + page.url());
      if (b && b.shown) { await Promise.all([page.waitForNavigation({ timeout: 8000 }).catch(() => {}), page.locator('#film-back').click()]); await page.waitForTimeout(400); }
      ck('...and pressing it returns to Help', /\/support\.html/.test(page.url()), page.url());
      await ctx.close();
    }
    {
      const ctx = await phone();
      const page = await ctx.newPage();
      await page.goto(ORIGIN + '/film.html'); await page.waitForTimeout(500);
      const shown = await page.evaluate(() => { const a = document.getElementById('film-back'); return !!a && !a.hidden; });
      ck('the film opened on its own (for a recording) shows nothing extra', !shown);
      await ctx.close();
    }
  } catch (e) {
    fail++; console.log('  FAIL  threw: ' + (e && e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
  }
  console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
  if (OLD) console.log(fail > 0 ? '  CONTROL OK — before v0.104.3 there were screens with no way out.\n' : '  CONTROL BROKEN — the baseline PASSES. These checks measure nothing.\n');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('\n  THREW: ' + (e && e.stack || e) + '\n'); process.exit(1); });
