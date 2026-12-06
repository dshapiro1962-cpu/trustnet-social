// sent-arrives-sim.js - a recommendation sent to you reaches an app that is already open (v0.107.1).
//
// dan, 6 Dec 2026: "i dan ... sent a recomendation, jardin du luxenburg to dan
// test2 ... he doesnt see it". Read live: the send HAD worked - a pending
// suggestion for dan test2 at 11:14:36, readable by his account - and his page
// had last talked to the server at 11:12, from a desktop browser left open.
// Until v0.107.1 suggestions were fetched ONLY when the app opened: not by the
// minute's refresh, not by the Inbox's refresh button, not on coming back to the
// app, and not counted on the Inbox badge; and a send makes no notification of
// its own (0031). So an open app showed nothing, and nothing said to reload.
//
// RUNS THE REAL web/index.html in Chrome at 390px, signed in through the real
// boot as dan test2, against a recording server that answers like PostgREST
// (status filter, the item embedded only when asked for). Suggestions are
// added on the server WHILE THE APP IS OPEN, the way dan's send arrived.
// The minute's refresh is the real timer, waited for: about a minute.
//
//   node simulation_suite/sent-arrives-sim.js               the page as it is
//   node simulation_suite/sent-arrives-sim.js --old         pre-v0.107.1/ - MUST FAIL
//   node simulation_suite/sent-arrives-sim.js --sabotage=N  N = 1..9 - MUST FAIL
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 300))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
let app = read(OLD ? path.join(__dirname, 'pre-v0.107.1', 'index.html') : path.join(REPO, 'web', 'index.html'));
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['  } catch (e) { /* next beat */ }\n  await refreshSuggestions();\n}', '  } catch (e) { /* next beat */ }\n}'],
  2: ['    renderApp();\n    refreshSuggestions();\n  }', '    renderApp();\n  }'],
  3: ['  if (seeded && fresh.length) {\n    toast(suggestionToastText', '  if (false) {\n    toast(suggestionToastText'],
  4: ["      return s.status === 'pending' && (new Date(s.created_at).getTime() || 0) > seen;", '      return false;'],
  5: ["  if (seeded && (fresh.length || gone) && AppState.currentView === 'inbox') renderApp();\n", ''],
  6: ['  const next = rows.filter(function(s) { return !done[s.id]; });', '  const next = rows.slice();'],
  7: ['  btn.disabled = true;\n  markSuggestionDone(id, true);', '  btn.disabled = true;'],
  8: ['matched_interest, status, created_at, canonicals(', 'matched_interest, status, canonicals('],
  9: ['  if (seeded && fresh.length) {', '  if (fresh.length) {'],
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
console.log('sent-arrives-sim - ' + (OLD ? 'BASELINE pre-v0.107.1 (must fail)' : 'web/index.html') + ' - ' + version);

let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
if (!playwright) { console.log('SKIP: playwright is not installed in e2e/'); process.exit(2); }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
const UID = '00000000-0000-4000-8000-0000000000d2';
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'test2@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'test2@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const K = (id, name, location, primary_category, kind) => ({ id, type: 'place', name, kind, category: null, location, description: null, image_emoji: '📌',
  primary_category, ai_tags: [], website_url: null, google_url: null, linkedin_url: null, image_url: null, phone: null, google_place_id: null, created_by: 'u-dan', search_doc: 'x' });
const CANS = {
  kb: K('kb', 'beach, taverna', 'Leros', 'travel', 'beach'),
  kj: K('kj', 'Jardin du Luxembourg', 'Paris', 'travel', 'public garden'),
  kt: K('kt', 'טעמי', 'Jerusalem', 'dining', 'restaurant'),
  kc: K('kc', 'Cafe Kitsune', 'Paris', 'dining', 'cafe'),
};
// AS THE LIVE ROWS: the sweep's suggestion of 8 Nov, and dan's direct sends.
const SG = (id, canonical_id, via, created_at) => ({ id, user_id: UID, canonical_id, from_person_id: 'p-dan', from_user_id: 'u-dan', from_name: 'dan', via,
  source_note: '', query_text: '', matched_circles: ['c1'], matched_interest: via === 'direct' ? 'sent to you directly' : 'travel', status: 'pending', created_at });

(async () => {
  const browser = await playwright.chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const S = { rows: [SG('s-old', 'kb', 'save', '2026-11-08T16:20:04Z')], gets: [], patches: [], hold: false, held: null, release: null };
  const html = Buffer.from(app, 'utf8');
  const now = new Date().toISOString();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType === 1 && n.classList && n.classList.contains('toast')) window.__toasts.push({ t: Date.now(), text: n.textContent });
    }))).observe(document, { childList: true, subtree: true });
  });
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    // A page served old must be told it is current, or it reloads itself mid-run (sheets-sim, 2 Nov).
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dan test2', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'test2@example.com', joined_date: '2026-07-07', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: UID, name: 'Friends', domain: 'travel', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/members' && m === 'GET') return json([{ id: 'm-dan', owner_id: UID, circle_id: 'c1', name: 'dan', avatar: 'D', avatar_color: 'var(--circle-2)',
      contact_method: 'whatsapp', contact_value: '+972500000001', trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: 'u-dan', person_id: 'p-dan', created_at: now }]);
    if (p === '/rest/v1/people' && m === 'GET') return json([{ id: 'p-dan', name: 'dan', avatar: 'D', avatar_color: 'var(--circle-2)', linked_user_id: 'u-dan' }]);
    if (p === '/rest/v1/suggestions' && m === 'GET') {
      const sel = u.searchParams.get('select') || '';
      const st = (u.searchParams.get('status') || '').replace(/^eq\./, '');
      S.gets.push({ t: Date.now(), sel });
      // AS POSTGREST DOES: the status filter, newest first, the item only when asked for.
      const snap = S.rows.filter((r) => !st || r.status === st).sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((r) => (/canonicals\(/.test(sel) ? Object.assign({}, r, { canonicals: (({ search_doc, ...c }) => c)(CANS[r.canonical_id]) }) : r))
        .map((r) => (/created_at/.test(sel) ? r : (({ created_at, ...rest }) => rest)(r)));
      if (S.hold) { S.hold = false; S.held = snap; await new Promise((res) => { S.release = res; }); }
      return json(snap);
    }
    if (p === '/rest/v1/suggestions' && m === 'PATCH') {
      const id = (u.searchParams.get('id') || '').replace(/^eq\./, '');
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
      S.patches.push({ id, body });
      S.rows.forEach((r) => { if (r.id === id && body.status) r.status = body.status; });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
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
  const cards = () => pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#view-body .tn-sgc'), (c) => c.textContent.replace(/\s+/g, ' ').trim())).catch(() => []);
  const badge = () => pg.evaluate(() => { const b = document.getElementById('mb-inbox-count'); return b && b.style.display !== 'none' ? b.textContent : ''; }).catch(() => '?');
  const toasts = () => pg.evaluate(() => window.__toasts.map((x) => x.text)).catch(() => []);
  const until = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await pg.waitForTimeout(300); } return !!(await fn()); };
  try {
    await pg.goto('https://trustnetsocial.com/'); await ready();
    await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
    await pg.reload(); const ok = await ready(); await pg.waitForTimeout(700);
    const bootT = Date.now();

    // ── 0. preconditions ─────────────────────────────────────────────────────
    // A SCREEN CHECK MUST WAIT FOR THE LOADING SCREEN AND REQUIRE A REAL SESSION (join-link-sim, 7 Oct).
    await pg.evaluate(() => { showView('inbox'); }); await pg.waitForTimeout(400);
    const c0 = await cards();
    ck('[precondition] signed in as dan test2; the suggestion already waiting is fetched at start-up and drawn in the Inbox',
      ok && c0.length === 1 && c0[0].indexOf('beach, taverna') > -1 && S.gets.length >= 1, 'session ' + ok + ', cards ' + JSON.stringify(c0) + ', fetches ' + S.gets.length);
    ck('[must not change] opening the app is silent: no toast for what was already waiting', (await toasts()).length === 0, JSON.stringify(await toasts()));
    await pg.evaluate(() => { showView('home'); }); await pg.waitForTimeout(300);
    ck('[precondition] on Home, with the Inbox seen, the badge shows nothing', (await badge()) === '', await badge());

    // ── 1. dan sends Jardin du Luxembourg while the app is open ─────────────
    S.rows.push(SG('s-jar', 'kj', 'direct', new Date().toISOString()));
    const g1 = S.gets.length;
    console.log('  ...dan sends Jardin du Luxembourg; waiting for the minute’s refresh (up to ' + Math.round((66000 - (Date.now() - bootT)) / 1000) + 's)');
    const arrived = await until(async () => S.gets.length > g1 && (await toasts()).some((t) => /Jardin du Luxembourg/.test(t)), Math.max(5000, 66000 - (Date.now() - bootT)));
    ck('the minute’s refresh asks the server for suggestions again', S.gets.length > g1, (S.gets.length - g1) + ' fetches since the send');
    const tj = (await toasts()).find((t) => /Jardin du Luxembourg/.test(t)) || '';
    ck('a toast says who sent what: "dan sent you Jardin du Luxembourg", and where it is', /dan sent you Jardin du Luxembourg/.test(tj) && /Inbox/.test(tj), JSON.stringify(await toasts()));
    ck('the Inbox tab carries a badge for it', (await badge()) === '1', 'badge "' + (await badge()) + '"');
    await pg.evaluate(() => { showView('inbox'); }); await pg.waitForTimeout(400);
    const c1 = await cards();
    ck('the Inbox shows it at the top: Jardin du Luxembourg, dan sent you this', !!c1[0] && c1[0].indexOf('Jardin du Luxembourg') > -1 && /dan/.test(c1[0]) && /sent you this/.test(c1[0]), JSON.stringify(c1));
    // Judged on its own: the old page never gets the new card, and this must
    // still hold there.
    const iB = c1.findIndex((c) => c.indexOf('beach, taverna') > -1), iJ = c1.findIndex((c) => c.indexOf('Jardin du Luxembourg') > -1);
    ck('[must not change] the suggestion already waiting is still there, below anything newer', iB > -1 && (iJ === -1 || iJ < iB), JSON.stringify(c1));
    ck('[must not change] opening the Inbox clears the badge', (await badge()) === '', await badge());

    // ── 2. the Inbox's refresh button ────────────────────────────────────────
    // Pressed just after the minute's refresh, so the next one is ~50s away:
    // anything that arrives within 3s came from the button.
    S.rows.push(SG('s-tem', 'kt', 'direct', new Date().toISOString()));
    const g2 = S.gets.length;
    await pg.click('[data-action=refresh-inbox]').catch(() => {});
    await until(async () => (await cards()).some((c) => c.indexOf('טעמי') > -1), 3000);
    const c2 = await cards();
    ck('↻ in the Inbox fetches suggestions too, and the new one is drawn at once', S.gets.length > g2 && c2.some((c) => c.indexOf('טעמי') > -1), (S.gets.length - g2) + ' fetches, cards ' + JSON.stringify(c2.map((c) => c.slice(0, 30))));

    // ── 3. coming back to the app (the iPhone icon brought to the front) ─────
    S.rows.push(SG('s-caf', 'kc', 'direct', new Date().toISOString()));
    const g3 = S.gets.length;
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await until(async () => (await cards()).some((c) => c.indexOf('Cafe Kitsune') > -1), 3000);
    ck('coming back to the app fetches suggestions, and the open Inbox draws the new one', S.gets.length > g3 && (await cards()).some((c) => c.indexOf('Cafe Kitsune') > -1), (S.gets.length - g3) + ' fetches');

    // ── 4. a refresh already on its way must not bring back a card just decided
    // A RACE MUST BE MADE CERTAIN, NOT WAITED FOR (waiting-card-sim, 26 Nov): the
    // server HOLDS a suggestions fetch that still lists Jardin du Luxembourg as
    // pending, "Not for me" is pressed, and only then does the held answer land.
    S.hold = true;
    await pg.click('[data-action=refresh-inbox]').catch(() => {});
    const gotHeld = await until(async () => !!S.held, 3000);
    // ↻ redraws the Inbox (and again when its notifications land): a button
    // grabbed before that is gone. Let it settle, then press by selector.
    await pg.waitForTimeout(700);
    const jarBtn = await pg.click('[data-action=dismiss-suggestion][data-sg-id=s-jar]', { timeout: 3000 }).then(() => true, () => false);
    await until(async () => S.patches.some((x) => x.id === 's-jar'), 3000);
    await pg.waitForTimeout(300);
    if (S.release) S.release();
    await pg.waitForTimeout(900);
    const c4 = await cards();
    ck('a fetch that left before "Not for me" and lands after it does not bring the card back, and the others stay',
      gotHeld && jarBtn && S.patches.some((x) => x.id === 's-jar') && !!S.held && S.held.some((r) => r.id === 's-jar') && !c4.some((c) => c.indexOf('Jardin du Luxembourg') > -1) && c4.length === 3,
      'held ' + gotHeld + ', pressed ' + jarBtn + ', server told ' + S.patches.some((x) => x.id === 's-jar') + ', cards ' + JSON.stringify(c4.map((c) => c.slice(0, 30))));
    if (S.release) S.release();

    // ── 5. what must not change: "Not for me" on the card that was there all along
    const oldBtn = await pg.click('[data-action=dismiss-suggestion][data-sg-id=s-old]', { timeout: 3000 }).then(() => true, () => false);
    await until(async () => S.patches.some((x) => x.id === 's-old'), 3000);
    await pg.waitForTimeout(500);
    const patch = S.patches.find((x) => x.id === 's-old');
    ck('[must not change] "Not for me" tells the server and takes the card away', !!oldBtn && !!patch && patch.body.status === 'dismissed' && !(await cards()).some((c) => c.indexOf('beach, taverna') > -1),
      'pressed ' + oldBtn + ', ' + JSON.stringify(S.patches));

    ck('no error in the app', errors.length === 0, errors.join(' | '));
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    if (S.release) S.release();
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FATAL ' + e.message); process.exit(1); });
