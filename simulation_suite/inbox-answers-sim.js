// inbox-answers-sim.js - an answer of several things is one card, drawn and linked by what each thing IS (v0.107.0).
//
// dan, 5 Dec 2026, looking at dd's Inbox after answering the Paris question
// with seven places (the first real answer split by respond r2.11):
//   1  "why the repeat of dan test2 with the question each time we need it
//      once at the top of the list" - one card per answer row, seven of them,
//      plus the notification line "dan test2 answered with 7 recommendations"
//   2  "Jardin du Luxembourg was classified as a hotel" - it was not (kind
//      "public garden"), but every item of the shared type travel was DRAWN
//      with a bed, the picture never read the kind, and Google's "tourist
//      attraction" was read before "museum", so Musée Grévin was travel too
//   3  "why not add the link to google google maps booking and whatever to
//      the answers in the inbox" - the Inbox had none; the answer sheet and
//      the question screen took theirs from the CIRCLE (dd's is dining), and
//      Saved offered "Find on Booking" for the garden
//
// RUNS THE REAL FILES:
//   1  categoryForTypes, lifted from supabase/functions/_shared/enrich_core.ts
//      and run (types stripped by Node 24); build-sheet's use of it read from
//      the source, and said so
//   2  web/index.html in Chrome at 390px, signed in through the real boot, as
//      dd, against a recording server that answers the way PostgREST does: an
//      answer's item comes back ONLY if the app asks for it. The seven items
//      are the live rows of 5 Dec (kinds, shared types, Google ids)
//
//   node simulation_suite/inbox-answers-sim.js               the files as they are
//   node simulation_suite/inbox-answers-sim.js --old         pre-v0.107.0/ + fn-pre-type-order/ - MUST FAIL
//   node simulation_suite/inbox-answers-sim.js --sabotage=N  N = 1..8 - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
if (!stripTypeScriptTypes) { console.log('SKIP: this Node cannot strip TypeScript'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 300))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const files = {
  app: read(OLD ? path.join(__dirname, 'pre-v0.107.0', 'index.html') : path.join(REPO, 'web', 'index.html')),
  core: read(OLD ? path.join(__dirname, 'fn-pre-type-order', '_shared', 'enrich_core.ts') : path.join(REPO, 'supabase', 'functions', '_shared', 'enrich_core.ts')),
  sheet: read(OLD ? path.join(__dirname, 'fn-pre-type-order', 'build-sheet', 'index.ts') : path.join(REPO, 'supabase', 'functions', 'build-sheet', 'index.ts')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['app', "      const key = r.isAnonymous ? 'anon:' + r.id : 'member:' + (r.contactId || r.id);", "      const key = 'anon:' + r.id;"],
  2: ['app', "    if (n.type === 'query_response') return;\n", ''],
  3: ['app', '  if (kind && tnKindIcon(kind)) return kind;', '  if (false) return kind;'],
  4: ['app', "const TN_TYPE_ICON = { dining: 'fork', travel: 'pin',", "const TN_TYPE_ICON = { dining: 'fork', travel: 'bed',"],
  5: ['app', "  const stay = has('hotel') || has('ski')", "  const stay = fallback === 'travel' || has('destination') || has('hotel') || has('ski')"],
  6: ['app', "    + (can.googlePlaceId ? '&query_place_id=' + encodeURIComponent(can.googlePlaceId) : '');", "    + '';"],
  7: ['core', '  if (t.some((x) => ["lodging"].includes(x))) return "travel";', '  if (t.some((x) => ["lodging","tourist_attraction"].includes(x))) return "travel";'],
  8: ['app', '  const can = sheetItemCan(it);', '  const can = null;'],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = files[s[0]].split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  files[s[0]] = files[s[0]].replace(s[1], s[2]);
}
const version = (files.app.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('\n── an answer of several things is one card, drawn and linked by what each thing is ── '
  + (OLD ? 'BASELINE (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : version) + ' ──\n');

// ── 1. Google's types, as one of our eight ──────────────────────────────────
function section1() {
  console.log('1  categoryForTypes (the real function from enrich_core.ts)');
  const m = files.core.match(/export function categoryForTypes\([\s\S]*?\n}\n/);
  if (!m) { ck('categoryForTypes is in enrich_core.ts', false); return; }
  const ctx = {};
  vm.runInNewContext(stripTypeScriptTypes(m[0].replace(/^export /, '')) + '\nthis.f = categoryForTypes;', ctx);
  const f = ctx.f;
  // Type lists as Google's Places text search returns them for places like these.
  const C = (types) => f(types);
  ck('a museum that is also a tourist attraction (Musée Grévin) is culture', C(['tourist_attraction', 'museum', 'point_of_interest', 'establishment']) === 'culture', C(['tourist_attraction', 'museum', 'point_of_interest', 'establishment']));
  ck('a church that is also a tourist attraction is culture', C(['church', 'tourist_attraction', 'place_of_worship', 'point_of_interest', 'establishment']) === 'culture', C(['church', 'tourist_attraction']));
  ck('a hotel with a restaurant is travel, not dining', C(['lodging', 'restaurant', 'food', 'point_of_interest', 'establishment']) === 'travel', C(['lodging', 'restaurant', 'food']));
  ck('[must not change] a park that is a tourist attraction (Jardin du Luxembourg) is travel - somewhere to go', C(['park', 'tourist_attraction', 'point_of_interest', 'establishment']) === 'travel', C(['park', 'tourist_attraction']));
  ck('[must not change] a restaurant is dining', C(['restaurant', 'food', 'point_of_interest', 'establishment']) === 'dining');
  ck('[must not change] a park alone is hobbies; an airport travel; a dentist healthcare; nothing known, nothing',
    C(['park', 'point_of_interest']) === 'hobbies' && C(['airport']) === 'travel' && C(['dentist', 'health']) === 'healthcare' && C(['point_of_interest', 'establishment']) === null);
  // STRUCTURAL ONLY, and says so: no Deno here to run build-sheet. It had a copy
  // of the rule of its own, with the attraction read before the museum.
  const code = files.sheet.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  ck('build-sheet uses the one shared rule and keeps no copy of its own (read from the source)',
    /import \{ categoryForTypes \} from "\.\.\/_shared\/enrich_core\.ts"/.test(code) && /categoryForTypes\(hit\.types/.test(code) && !/"tourist_attraction"/.test(code));
}

// ── 2. the real app, as dd ──────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
const UID = '00000000-0000-4000-8000-0000000000dd';
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dd@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dd@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const PARIS = 'send me a list of your favorit restaurants and places to visit in paris';
const COFFEE = 'Anywhere quiet for a coffee?';
// THE LIVE ROWS of 5 Dec 2026 (read from the database): name, location, shared
// type, kind, Google id.
const K = (id, name, location, primary_category, kind, google_place_id, ai_tags) => ({ id, type: 'place', name, category: null, location, description: null,
  image_emoji: '📌', google_url: null, website_url: null, linkedin_url: null, primary_category, ai_tags: ai_tags || [], image_url: null, phone: null,
  kind, google_place_id, created_by: UID, search_doc: 'x' });
const CANS = {
  k1: K('k1', 'Delit', 'Paris', 'dining', 'restaurant', 'ChIJSylwvh5v5kcRVn4SkjX1K44', ['restaurant']),
  k2: K('k2', 'maze de beyrouth', 'Paris', 'dining', 'restaurant', 'ChIJv_GJqUpw5kcRAWerQ4sES8I', ['restaurant']),
  k3: K('k3', 'opera 9', 'Paris', 'dining', null, 'ChIJK5t_UEdv5kcR4IrAl7flF74', ['paris']),
  k4: K('k4', 'Musee Grevin', 'Paris', 'travel', 'museum', 'ChIJVUrgmz5u5kcRWPSN-T8a730', ['museum']),
  k5: K('k5', 'musee de count', '', 'dining', null, 'ChIJG5Qwtitu5kcRQ72uAe3noig', []),
  k6: K('k6', 'Jardin du Luxembourg', 'Paris', 'travel', 'public garden', 'ChIJe2jeNttx5kcRi_mJsGHdkQc', ['garden', 'park']),
  k7: K('k7', 'hotel du palais bourbon', 'Paris', 'dining', 'hotel', 'ChIJJwPbZ9Rv5kcREMRrnxugdmU', ['hotel']),
  k8: K('k8', 'Le Marais', 'Paris', 'travel', null, null, ['neighbourhood']),
  k9: K('k9', 'Cafe Kitsune', 'Paris', 'dining', 'cafe', 'ChIJcafe00000000000000000', ['cafe']),
};
const SEVEN = [['a1', 'Delit', 'k1'], ['a2', 'maze de beyrouth', 'k2'], ['a3', 'opera 9', 'k3'], ['a4', 'musee grevin', 'k4'], ['a5', 'musee de count', 'k5'], ['a6', 'jardin du Luxembourg', 'k6'], ['a7', 'hotel du palais bourbon', 'k7']];
const T0 = Date.now() - 3600000;
const RESP = (id, member_id, rec_name, canonical_id, i) => ({ id, member_id, rec_name, rec_note: '', rec_location: '', rec_emoji: '📌', canonical_id,
  responded_at: new Date(T0 + i * 600).toISOString(), is_anonymous: false, degree: 1, saved_to_library: false, send_status: 'responded', token_used: true });

async function section2(browser) {
  console.log('\n2  the Inbox, the answer sheet, the question and Saved (the real index.html, Chrome at 390px, signed in as dd)');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { asked: [] };
  const now = new Date().toISOString();
  const html = Buffer.from(files.app, 'utf8');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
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
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dd', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dd@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: UID, name: 'Food', domain: 'dining', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/members' && m === 'GET') return json([
      { id: 'm-dan', owner_id: UID, circle_id: 'c1', name: 'dan test2', avatar: 'D', avatar_color: 'var(--circle-2)', contact_method: 'whatsapp', contact_value: '+972500000002', trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: null, created_at: now },
      { id: 'm-tal', owner_id: UID, circle_id: 'c1', name: 'Tal', avatar: 'T', avatar_color: 'var(--circle-4)', contact_method: 'whatsapp', contact_value: '+972500000003', trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: null, created_at: now }]);
    // dd's own Saved holds the garden too: its item page is the third door.
    if (p === '/rest/v1/recommendations' && m === 'GET') return json([
      { id: 'r-sv1', owner_id: UID, canonical_id: 'k6', circle_id: 'c1', note: 'Sunday walk.', status: 'saved', rating: 5, tags: [], rec_date: '2026-12-01', created_at: now, shared_to_network: true }]);
    if (p === '/rest/v1/canonicals' && m === 'GET') return json(Object.values(CANS));
    if (p === '/rest/v1/queries' && m === 'GET') {
      // AS POSTGREST DOES: the answer's item is embedded only when asked for.
      const sel = u.searchParams.get('select') || '';
      w.asked.push(sel);
      const withCan = /canonicals\(/.test(sel);
      const out = (r) => (withCan ? Object.assign({}, r, { canonicals: r.canonical_id ? (({ search_doc, ...c }) => c)(CANS[r.canonical_id]) : null }) : r);
      return json([
        { id: 'q1', sent_by: UID, circle_id: 'c1', text: PARIS, degree: 1, status: 'sent', sent_at: new Date(T0 - 600000).toISOString(),
          query_responses: SEVEN.map((s, i) => RESP(s[0], 'm-dan', s[1], s[2], i)).concat([RESP('t1', 'm-tal', 'Le Marais', 'k8', 20)]).map(out) },
        { id: 'q2', sent_by: UID, circle_id: 'c1', text: COFFEE, degree: 1, status: 'sent', sent_at: new Date(T0 - 900000).toISOString(),
          query_responses: [RESP('b1', 'm-dan', 'Cafe Kitsune', 'k9', -10)].map(out) }]);
    }
    if (p === '/rest/v1/notifications' && m === 'GET') return json([
      { id: 'n1', user_id: UID, type: 'query_response', title: 'New recommendations', body: 'dan test2 answered with 7 recommendations', created_at: new Date(T0 + 5000).toISOString(), actor_name: 'dan test2', query_id: 'q1', handled_at: null, circle_id: null, link_url: null, response_token: null }]);
    // The answer sheet as build-sheet sends it: its category is its AI's reading
    // inside the question's frame, and an answer carries no item of its own.
    if (p.endsWith('/functions/v1/build-sheet')) {
      const cat = { a1: 'dining', a2: 'dining', a3: 'dining', a4: 'travel', a5: 'travel', a6: 'travel', a7: 'travel' };
      return json({ engine: 'sheet-v4', archetype: 'discovery', counts: { total: 7, from_circle: 7 }, advice: [],
        items: SEVEN.map((s) => ({ name: s[1], location: '', category: cat[s[0]], emoji: '📌', from_you: false, recommenders: ['dan test2'], notes: [], rating: 0, rec_id: null, member_id: 'm-dan' })) });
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
  // What a row of things looks like: the name, the picture the tile draws (read
  // by comparing its drawing with every drawing the app has), its links.
  const readRows = (sel) => pg.evaluate((sel) => {
    const iconOf = (svg) => {
      if (!svg) return 'letter';
      const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      for (const k of Object.keys(TN_ICON_PATHS)) { probe.innerHTML = TN_ICON_PATHS[k]; if (probe.innerHTML === svg.innerHTML) return k; }
      return '?';
    };
    return Array.prototype.map.call(document.querySelectorAll(sel), (row) => ({
      name: ((row.querySelector('.tn-t1') || {}).textContent || '').trim(),
      icon: iconOf(row.querySelector('.tn-tile svg')),
      links: Array.prototype.map.call(row.querySelectorAll('a[href]'), (a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') })),
      save: (row.querySelector('[data-action=save-to-library]') || { dataset: {} }).dataset.respId || '',
    }));
  }, sel).catch(() => []);
  const row = (rows, name) => rows.find((r) => r.name.toLowerCase() === name.toLowerCase()) || { links: [], icon: '', save: '' };
  const link = (r, t) => (r.links.find((l) => l.t === t) || {}).h || '';
  const hasPlaceId = (r, id) => link(r, 'Google Maps').indexOf('query_place_id=' + id) > -1 || link(r, 'Maps').indexOf('query_place_id=' + id) > -1;
  try {
    await pg.goto('https://trustnetsocial.com/'); await ready();
    await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
    await pg.reload(); const ok = await ready(); await pg.waitForTimeout(900);
    // A SCREEN CHECK MUST WAIT FOR THE LOADING SCREEN AND REQUIRE A REAL SESSION (join-link-sim, 7 Oct).
    const nq = await pg.evaluate(() => (AppState.userQueries || []).length).catch(() => 0);
    ck('[precondition] signed in as dd, with both questions and their answers loaded', ok && nq === 2, 'session ' + ok + ', questions ' + nq);
    await pg.evaluate(() => { showView('inbox'); }); await pg.waitForTimeout(400);
    // --shot=FILE: a picture of dan test2's Paris card, for the person reading the result.
    const SHOT = (process.argv.find((a) => a.indexOf('--shot=') === 0) || '').split('=')[1];
    if (SHOT) {
      const el = await pg.evaluateHandle(() => Array.prototype.find.call(document.querySelectorAll('#view-body .tn-ib'), (c) => /^dan test2 answered send me/.test(((c.querySelector('.tn-ib-l1') || {}).textContent || '').trim())));
      // A screen tall enough for the whole card, so the floating tab bar is not drawn over it.
      await pg.setViewportSize({ width: 390, height: 1700 }); await pg.waitForTimeout(250);
      try { await el.asElement().screenshot({ path: SHOT }); } catch (e) { console.log('  (no picture: ' + e.message + ')'); }
      await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(250);
    }

    // ── 1. once at the top ────────────────────────────────────────────────
    const cards = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#view-body .tn-ib'), (c) => ({
      l1: ((c.querySelector('.tn-ib-l1') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      sheets: c.querySelectorAll('[data-action=open-sheet]').length }))).catch(() => []);
    const danParis = cards.filter((c) => /^dan test2 answered/.test(c.l1) && c.l1.indexOf(PARIS) > -1);
    ck('dan test2’s seven answers to the Paris question are ONE card', danParis.length === 1, danParis.length + ' cards: ' + JSON.stringify(cards.map((c) => c.l1.slice(0, 40))));
    ck('...the question shown once per person: dan test2 and Tal, nobody twice', cards.filter((c) => c.l1.indexOf(PARIS) > -1).length === 2, cards.filter((c) => c.l1.indexOf(PARIS) > -1).length);
    ck('[must not change] the same person on ANOTHER question is a card of its own', cards.filter((c) => /^dan test2 answered/.test(c.l1) && c.l1.indexOf(COFFEE) > -1).length === 1);
    ck('...and "Answer sheet" is offered once in the card', danParis.length === 1 && danParis[0].sheets === 1, danParis[0] && danParis[0].sheets);
    const inboxText = await pg.evaluate(() => document.getElementById('view-body').textContent).catch(() => '');
    ck('the separate line "dan test2 answered with 7 recommendations" is gone', inboxText.indexOf('answered with 7 recommendations') < 0);
    const rows = await readRows('#view-body .tn-ib-thing');
    const danRows = rows.filter((r) => SEVEN.some((s) => s[1].toLowerCase() === r.name.toLowerCase()));
    ck('the card holds the seven things, in the order he gave them', JSON.stringify(danRows.map((r) => r.name)) === JSON.stringify(SEVEN.map((s) => s[1])), JSON.stringify(rows.map((r) => r.name)));
    ck('...each with its own Save, for its own answer', JSON.stringify(danRows.map((r) => r.save)) === JSON.stringify(SEVEN.map((s) => s[0])), JSON.stringify(danRows.map((r) => r.save)));

    // ── 2. what it is ─────────────────────────────────────────────────────
    ck('Jardin du Luxembourg (a public garden, shared type travel) is drawn as a place, not a bed', row(rows, 'jardin du Luxembourg').icon === 'pin', row(rows, 'jardin du Luxembourg').icon);
    ck('hotel du palais bourbon (kind hotel, shared type dining) is drawn as a bed, not a fork', row(rows, 'hotel du palais bourbon').icon === 'bed', row(rows, 'hotel du palais bourbon').icon);
    ck('Le Marais (shared type travel, no kind) is a place, not a bed', row(rows, 'Le Marais').icon === 'pin', row(rows, 'Le Marais').icon);
    ck('Delit, a restaurant, is a fork (the old Inbox drew letters only)', row(rows, 'Delit').icon === 'fork', row(rows, 'Delit').icon);

    // ── 3. links, in the Inbox itself ─────────────────────────────────────
    const jar = row(rows, 'jardin du Luxembourg');
    ck('the garden’s Google Maps opens THE place, by its Google id', hasPlaceId(jar, 'ChIJe2jeNttx5kcRi_mJsGHdkQc'), JSON.stringify(jar.links));
    ck('...and it is not offered Booking', !link(jar, 'Find on Booking') && !link(jar, 'Booking'), JSON.stringify(jar.links.map((l) => l.t)));
    ck('the hotel is offered Booking', !!link(row(rows, 'hotel du palais bourbon'), 'Find on Booking'), JSON.stringify(row(rows, 'hotel du palais bourbon').links.map((l) => l.t)));
    ck('a place Google knows with no town typed (musee de count) still opens on Maps, by its id', hasPlaceId(row(rows, 'musee de count'), 'ChIJG5Qwtitu5kcRQ72uAe3noig'), JSON.stringify(row(rows, 'musee de count').links));
    ck('every one of the seven has Search Google', danRows.length === 7 && danRows.every((r) => !!link(r, 'Search Google')), JSON.stringify(danRows.map((r) => r.links.map((l) => l.t))));
    const cut = await pg.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('#view-body .tn-ib-thing a, #view-body .tn-ib-thing button'),
      (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 0.5 || r.left < -0.5); }).length).catch(() => -1);
    ck('nothing in the card is cut off at the edge of a 390px screen', cut === 0, cut + ' cut off');
    // Save, pressed in the garden's row, saves the garden.
    await pg.evaluate(() => { const b = document.querySelector('#view-body [data-action=save-to-library][data-resp-id=a6]'); if (b) b.click(); }).catch(() => {});
    await pg.waitForTimeout(400);
    const modal = await pg.evaluate(() => (document.getElementById('modal-root') || {}).textContent || '').catch(() => '');
    ck('Save in the garden’s row opens the save sheet for the garden', /jardin du Luxembourg/i.test(modal) && !/Delit/.test(modal), modal.replace(/\s+/g, ' ').slice(0, 160));
    await pg.evaluate(() => { try { closeModal(); } catch (e) {} });

    // ── the answer sheet: from the thing, not the sheet's own category ────
    await pg.evaluate(() => { showView('sheet', { queryId: 'q1' }); }); await pg.waitForTimeout(900);
    const sh = await readRows('#view-body .tn-sheet-it');
    const sj = row(sh, 'jardin du Luxembourg');
    ck('[precondition] the answer sheet drew the seven', sh.length >= 7, sh.length + ' rows');
    ck('answer sheet: the garden is a place, not a bed', sj.icon === 'pin', sj.icon);
    ck('answer sheet: the garden opens on Maps by its id, and is not offered Booking', hasPlaceId(sj, 'ChIJe2jeNttx5kcRi_mJsGHdkQc') && !link(sj, 'Booking') && !link(sj, 'Find on Booking'), JSON.stringify(sj.links));

    // ── the question screen: links from the thing, not dd's dining circle ──
    await pg.evaluate(() => { showView('history-detail', { queryId: 'q1' }); }); await pg.waitForTimeout(500);
    const hd = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#view-body a[href*="google.com/maps"]'), (a) => a.getAttribute('href'))).catch(() => []);
    ck('the question screen: the garden opens on Maps by its id', hd.some((h) => h.indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1), JSON.stringify(hd).slice(0, 200));

    // ── Saved: the garden's own page ──────────────────────────────────────
    await pg.evaluate(() => { showView('rec-detail', { recId: 'r-sv1' }); }); await pg.waitForTimeout(500);
    const sv = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#view-body a[href]'), (a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') }))).catch(() => []);
    ck('Saved: the garden’s page offers no Booking', sv.length > 0 && !sv.some((l) => /Booking/.test(l.t)), JSON.stringify(sv.map((l) => l.t)));
    ck('Saved: ...and its Google Maps opens the place by its id', sv.some((l) => l.t === 'Google Maps' && l.h.indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1), JSON.stringify(sv).slice(0, 220));

    ck('[must not change] the app asks for each answer’s item with NAMED columns, never canonicals(*) - that would carry the embedding', OLD || w.asked.every((s) => !/canonicals\(\*\)/.test(s) && !/embedding/.test(s)), JSON.stringify(w.asked).slice(0, 200));
    ck('no error in the app', !errors.length, errors.join(' | '));
  } catch (e) {
    ck('section 2 completed', false, e.message);
  } finally { await ctx.close(); }
}

(async () => {
  section1();
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); }
  else {
    const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
    try { await section2(browser); } catch (e) { ck('section 2 completed', false, e.message); }
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
