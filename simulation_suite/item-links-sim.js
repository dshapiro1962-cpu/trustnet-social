// item-links-sim.js - every answer, recommendation and saved thing arrives with
// every way to reach it (v0.107.3).
//
// dan, 6 Dec 2026, after Test3 sent him HaBasta and it reached his Inbox with
// no link at all: "every answer or recommendation should give the user as much
// info as possible that means that it should arrive on his screen with the
// maximum means we can provide him with to access this info e.i ... google
// google maps booking where relevant, also in saved this should be the case,
// an item with no connectivity is practically worthles". Then: "i think we are
// patching a lot so before you build do a thorough review of the code".
//
// The review found FOUR rules for links (itemFindLinks, domFindLinks by the
// circle's type, respFindLinks the same, and the suggestion card's
// website-or-nothing) and five screens with none at all. Now one rule
// (tnItemLinks) serves every screen, and the server's copy
// (_shared/item_links.ts) serves the shared list and the email.
//
// RUNS THE REAL FILES:
//   1  the rule: tnItemLinks lifted out of web/index.html, and the server's
//      itemLinks (with enrich_core's kind vocabulary, types stripped by Node
//      24), over the same items - they must agree - and what each kind of
//      thing must get. Also, read from the source and said so: no other code
//      in the app builds a Maps or a Booking link.
//   2  web/index.html in Chrome at 390 x 844, signed in through the real boot:
//      the Inbox (a recommendation sent to you - HaBasta, exactly as Test3 sent
//      it - an answer through a circle, a circle match, and an answer to your
//      own question), Home's "From your circles", Saved's rows (and a press on
//      a link there opens the link, not the item), the item page, the question's
//      page, the answer sheet's comparison cards, the Library sheet, the
//      WhatsApp text, and Recommend offering Google's places
//   3  the real get-collection in a vm, and its answer drawn by the real
//      collection.html in Chrome; the real send-rec's email
//
//   node simulation_suite/item-links-sim.js               the files as they are
//   node simulation_suite/item-links-sim.js --old         pre-v0.107.3/ + fn-pre-item-links/ - MUST FAIL
//   node simulation_suite/item-links-sim.js --sabotage=N  N = 1..11 - MUST FAIL
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { stripTypeScriptTypes } = require('module');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';
// --shot=DIR saves what the screens look like (SCHEME=dark for night).
const SHOT = (process.argv.find((a) => a.indexOf('--shot=') === 0) || '').slice(7);
const SCHEME = process.env.SCHEME === 'dark' ? 'dark' : 'light';
if (!stripTypeScriptTypes) { console.log('SKIP: this Node cannot strip TypeScript'); process.exit(2); }

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 360))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const FNS = path.join(REPO, 'supabase', 'functions');
const PRE = path.join(__dirname, 'fn-pre-item-links');
const files = {
  app: read(OLD ? path.join(__dirname, 'pre-v0.107.3', 'index.html') : path.join(REPO, 'web', 'index.html')),
  col: read(OLD ? path.join(__dirname, 'pre-v0.107.3', 'collection.html') : path.join(REPO, 'web', 'collection.html')),
  links: OLD ? null : read(path.join(FNS, '_shared', 'item_links.ts')),
  enrich: read(path.join(FNS, '_shared', 'enrich_core.ts')),
  chan: read(path.join(FNS, '_shared', 'channels.ts')),
  sendrec: read(OLD ? path.join(PRE, 'send-rec', 'index.ts') : path.join(FNS, 'send-rec', 'index.ts')),
  getcol: read(OLD ? path.join(PRE, 'get-collection', 'index.ts') : path.join(FNS, 'get-collection', 'index.ts')),
  taste: read(OLD ? path.join(PRE, 'taste-matches', 'index.ts') : path.join(FNS, 'taste-matches', 'index.ts')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['app', "    + itemLinksRow(can, null, '')\n", ''],
  2: ['app', "    + itemLinksRow(can, rec.tags, 'tn-rec-links')\n", ''],
  3: ['app', '  if (pressedLink && pressedLink !== target && target.contains(pressedLink)) return;\n', ''],
  4: ['app', '  const place = located || (!gear && TN_PLACE_INTERESTS.some(has)) || (!ints.length && !book && !person);', '  const place = located || (!gear && TN_PLACE_INTERESTS.some(has));'],
  5: ['links', '  const stay = has("hotel") || stayWord || (has("ski") && located);', '  const stay = located;'],
  6: ['app', '      placeId: pick.placeId, placeTypes: pick.placeTypes });', "      placeId: '', placeTypes: [] });"],
  7: ['app', '      feedLoadItems();\n', ''],
  8: ['getcol', '      links: itemLinks(can, rec.tags || []),\n', ''],
  9: ['col', '      + linksHtml(it.links)\n', ''],
  10: ['app', "          + itemLinksRow(sheetItemCan(sj) || { name: sj.name || '', location: sj.location || '' }, null, 'tn-links-b')\n", ''],
  11: ['sendrec', '        <div style="margin-top:12px;">${linkButtons(o.links, o.phone)}</div>', ''],
  12: ['app', "        + itemLinksRow(can, tm.tags, 'tn-links-b')\n", ''],
  13: ['taste', '    .select("owner_id, note, rating, tags, canonicals(" + ITEM_LINK_FIELDS + ", category, image_emoji, phone)")', '    .select("owner_id, note, rating, tags, canonicals(name, category, location, image_emoji)")'],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = (files[s[0]] || '').split(s[1]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  files[s[0]] = files[s[0]].replace(s[1], s[2]);
  console.log('SABOTAGE ' + SAB + ': ' + s[1].split('\n')[0].trim().slice(0, 90));
}
const version = (files.app.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('item-links-sim - ' + (OLD ? 'BASELINE pre-v0.107.3 (must fail)' : 'web/ + supabase/functions/') + ' - ' + version);

// ── the items, as the database holds them ──────────────────────────────────
const UID = '00000000-0000-4000-8000-00000000da00';
const K = (id, name, location, primary_category, kind, extra) => Object.assign({ id, type: 'place', name, category: null, location, description: null,
  image_emoji: '📌', google_url: null, website_url: null, linkedin_url: null, primary_category, ai_tags: [], image_url: null, phone: null,
  kind, google_place_id: null, created_by: UID, search_doc: 'x' }, extra || {});
const CANS = {
  // HaBasta EXACTLY as Test3's fourth try stored it, 6 Dec: a town, a kind, no Google id, no website.
  kH: K('kH', 'HaBasta', 'Tel Aviv', 'dining', 'restaurant', { ai_tags: ['restaurant', 'dining', 'Tel Aviv'] }),
  kM: K('kM', 'Montefiore', 'Tel Aviv', 'travel', 'boutique hotel', { google_place_id: 'ChIJmontefiore0000001', website_url: 'https://hotelmontefiore.co.il/', phone: '+972 3-564-6100' }),
  // Test3's first three tries: a bare name - no kind, no town.
  kB: K('kB', 'basta', '', 'other', null),
  kS: K('kS', 'Dalbello Cabrio mv 130 alpine ski boots', '', 'travel', null, { ai_tags: ['skiing', 'alpine', 'footwear', 'equipment'] }),
  kN: K('kN', 'A Pattern Language', '', 'culture', 'book', { ai_tags: ['architecture'] }),
  kJ: K('kJ', 'Jardin du Luxembourg', 'Paris', 'travel', 'public garden', { google_place_id: 'ChIJe2jeNttx5kcRi_mJsGHdkQc', ai_tags: ['garden', 'park'] }),
  kX: K('kX', 'Cafe Kitsune', 'Paris', 'dining', 'cafe', { google_place_id: 'ChIJcafeKitsune000001' }),
  kD: K('kD', 'Dr. Levi', '', 'healthcare', 'dermatologist'),
  // In the feed only: the feed row says "Montefiore", "Tel Aviv" and nothing else.
  kF: K('kF', 'Montefiore', 'Tel Aviv', 'travel', 'hotel', { google_place_id: 'ChIJmontefioreFeed001' }),
};
const camel = (c) => ({ id: c.id, type: c.type, name: c.name, category: c.category || '', location: c.location || '', kind: c.kind || '',
  primaryCategory: c.primary_category || '', aiTags: c.ai_tags || [], websiteUrl: c.website_url, googleUrl: c.google_url, linkedinUrl: c.linkedin_url,
  googlePlaceId: c.google_place_id || '', phone: c.phone || '' });

// ── 1. the rule ─────────────────────────────────────────────────────────────
// A top-level function or const, lifted by balancing its brackets (strings and
// the regex in interestsForKind hold no unbalanced ones).
function lift(src, name) {
  const m = new RegExp('\\n(function ' + name + '\\(|const ' + name + ' =)').exec(src);
  if (!m) return null;
  let i = m.index + 1, depth = 0, opened = false, q = null;
  const isFn = m[1].indexOf('function') === 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (q) { if (ch === '\\') { i++; continue; } if (ch === q) q = null; continue; }
    // A comment's apostrophe ("Google's") is not a string.
    if (ch === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
    if (ch === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { q = ch; continue; }
    // A function ends at the brace that closes its body; a const at the ';'
    // outside every bracket.
    const open = isFn ? '{' : '{[(', close = isFn ? '}' : '}])';
    if (open.indexOf(ch) > -1) { depth++; opened = true; }
    else if (close.indexOf(ch) > -1) { depth--; if (isFn && opened && depth === 0) { i++; break; } }
    else if (!isFn && ch === ';' && depth === 0) { i++; break; }
  }
  return src.slice(m.index + 1, i);
}
const strip = (src) => stripTypeScriptTypes(src.replace(/^import [^\n]*\n/gm, '').replace(/^export /gm, ''));
function clientRule() {
  const names = ['INTEREST_MAP', 'INTEREST_ALSO', 'interestsForKind', 'tnIsStayWord', 'TN_PLACE_INTERESTS', 'TN_SEARCH_WORDS', 'tnItemLinks', 'TN_LINK_WORDS', 'itemLinksText'];
  const parts = names.map((n) => lift(files.app, n));
  if (parts.some((p) => !p)) return null;
  const ctx = {};
  vm.runInNewContext(parts.join('\n') + '\nthis.tnItemLinks = tnItemLinks; this.itemLinksText = itemLinksText;', ctx);
  return ctx;
}
function serverRule() {
  if (!files.links) return null;
  const ctx = {};
  vm.runInNewContext('(function(){' + strip(files.enrich) + '\n' + strip(files.links) + '\nthis.itemLinks = itemLinks; this.ITEM_LINK_FIELDS = ITEM_LINK_FIELDS;}).call(this);', ctx);
  return ctx;
}
const labels = (ls) => ls.map((l) => l.label);
const urlOf = (ls, label) => (ls.find((l) => l.label === label) || {}).url || '';
function section1() {
  console.log('1  the rule (the app\'s tnItemLinks and the server\'s itemLinks, the real code)');
  const c = clientRule(), s = serverRule();
  ck('the app has ONE rule for the ways to reach a thing (tnItemLinks)', !!c, 'no tnItemLinks in web/index.html');
  ck('the server has the same rule (_shared/item_links.ts), for the shared list and the email', !!s, 'no _shared/item_links.ts');
  if (!c || !s) return;
  const cases = Object.values(CANS).map((x) => ['db ' + x.name, x, null]).concat(Object.values(CANS).map((x) => ['app ' + x.name, camel(x), ['note-tag']]))
    .concat([['hotel by name only', { name: 'Hotel Carmel', location: 'Carmel', primary_category: 'travel' }, null],
             ['a ski resort', { name: 'Avoriaz 1800', location: 'France', kind: 'ski resort' }, null],
             ['a plumber with a town', { name: 'Yossi', location: 'Haifa', kind: 'plumber' }, null],
             ['hebrew restaurant', { name: 'מסעדת השף', location: '', kind: 'מסעדה' }, null]]);
  const differ = cases.filter((k) => JSON.stringify(c.tnItemLinks(k[1], k[2])) !== JSON.stringify(s.itemLinks(k[1], k[2])));
  ck('...and the two give EXACTLY the same links for ' + cases.length + ' items, both shapes', differ.length === 0,
    differ.slice(0, 2).map((k) => k[0] + ': app ' + JSON.stringify(labels(c.tnItemLinks(k[1], k[2]))) + ' server ' + JSON.stringify(labels(s.itemLinks(k[1], k[2])))).join(' | '));
  const L = (k) => c.tnItemLinks(CANS[k]);
  ck('HaBasta, as Test3 sent it: Google Maps (its name and town) and Google', JSON.stringify(labels(L('kH'))) === '["Google Maps","Search Google"]' && /query=HaBasta%20Tel%20Aviv/.test(urlOf(L('kH'), 'Google Maps')), JSON.stringify(labels(L('kH'))));
  ck('a bare "basta" (no kind, no town): Google Maps and Google - never "Find to buy"', JSON.stringify(labels(L('kB'))) === '["Google Maps","Search Google"]', JSON.stringify(labels(L('kB'))));
  ck('a hotel Google knows: its website, Booking, Maps ON THE PLACE, Google', JSON.stringify(labels(L('kM'))) === '["Website","Find on Booking","Google Maps","Search Google"]'
    && urlOf(L('kM'), 'Google Maps').indexOf('query_place_id=ChIJmontefiore0000001') > -1, JSON.stringify(labels(L('kM'))));
  ck('a public garden: Maps on the place and Google, NO Booking (v0.107.0 holds)', JSON.stringify(labels(L('kJ'))) === '["Google Maps","Search Google"]', JSON.stringify(labels(L('kJ'))));
  ck('ski boots with no kind: Find to buy and Google - no map, no Booking (v0.17.1 holds)', JSON.stringify(labels(L('kS'))) === '["Find to buy","Search Google"]', JSON.stringify(labels(L('kS'))));
  ck('a book: Amazon, and Google searched with its tag', JSON.stringify(labels(L('kN'))) === '["Find on Amazon","Search Google"]' && /A%20Pattern%20Language%20architecture/.test(urlOf(L('kN'), 'Search Google')), JSON.stringify(labels(L('kN'))));
  ck('a doctor with no address: LinkedIn and Google, searched with a word people use', JSON.stringify(labels(L('kD'))) === '["LinkedIn search","Search Google"]' && /Dr\.%20Levi%20healthcare/.test(urlOf(L('kD'), 'Search Google')), JSON.stringify(labels(L('kD'))));
  const txt = c.itemLinksText(camel(CANS.kM), []);
  ck('the WhatsApp text carries the same ways, one per line', /^Website: https:\/\/hotelmontefiore/m.test(txt) && /^Booking: /m.test(txt) && /^Google Maps: .*query_place_id=/m.test(txt) && /^Google: /m.test(txt), txt.replace(/\n/g, ' | '));
  // Read from the source, and said so: no code but the rule builds a map or a booking link.
  // The rule is taken out FIRST, then the comments: the lifted rule carries its
  // own comments, so it no longer matched once they were gone (the first run).
  const rule = lift(files.app, 'tnItemLinks') || '';
  const code = files.app.replace(rule, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  const outside = (code.match(/google\.com\/maps|booking\.com/g) || []).length;
  ck('[read from the source, said so] no code in the app but the rule builds a Maps or a Booking link', outside === 0, outside + ' outside tnItemLinks');
}

// ── 2. the real app ─────────────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const T0 = Date.now() - 3600000;
const noDoc = (c) => { const o = Object.assign({}, c); delete o.search_doc; return o; };
const REC = (id, k, circle, note) => ({ id, owner_id: UID, canonical_id: k, circle_id: circle, note: note || '', status: 'saved', rating: 5, tags: [], rec_date: '2026-12-01', created_at: new Date(T0).toISOString(), shared_to_network: true });
const SG = (id, k, via, from, q) => ({ id, user_id: UID, canonical_id: k, from_person_id: null, from_user_id: 'u-t3', from_name: from, via, source_note: '', query_text: q || null,
  matched_circles: [], matched_interest: null, status: 'pending', created_at: new Date(T0 + 1000).toISOString(), canonicals: noDoc(CANS[k]) });

// TASTE MATCH (v0.107.3): the REAL taste-matches in a vm, over a database that
// answers an embedded select the way PostgREST does - ONLY THE COLUMNS NAMED.
// A recorder that returned whole rows would pass a select that asks for a name
// and a town, which is exactly what the function asked for before.
async function runTasteMatches() {
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const pick = (row, cols) => { const o = {}; cols.forEach((c) => { o[c] = row[c] === undefined ? null : row[c]; }); return o; };
  const RECS = [['kX', 'The best coffee in the Marais.'], ['kM', 'Ask for the roof.']].map((x) => ({ owner_id: 'u-anon', note: x[1], rating: 5, tags: ['coffee'], can: CANS[x[0]] }));
  const admin = { from: (t) => { let sel = '';
    const rows = () => t === 'taste_matches' ? [{ matched_user_id: 'u-anon', score: 0.82 }] : RECS.map((r) => {
      const m = /canonicals\(([^)]*)\)/.exec(sel); const cols = m ? m[1].split(',').map((c) => c.trim()).filter(Boolean) : [];
      return { owner_id: r.owner_id, note: r.note, rating: r.rating, tags: r.tags, canonicals: pick(r.can, cols) }; });
    const api = { select(x) { sel = String(x); return api; }, eq() { return api; }, in() { return api; }, gte() { return api; }, order() { return api; }, limit() { return api; },
      then(ok, no) { return Promise.resolve({ data: rows(), error: null }).then(ok, no); } };
    return api; } };
  const ctx = { console: { log() {}, error() {} }, Request, Response, URL, JSON, String, Number, Math, Array, Object, Promise, Map, encodeURIComponent,
    Deno: { serve: (h) => { handler = h; }, env: { get: () => '' } }, adminClient: () => admin, getUserId: async () => UID,
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
  const libs = files.links ? strip(files.enrich) + '\n' + strip(files.links) + '\n' : '';
  vm.runInNewContext(libs + strip(files.taste), ctx, { filename: 'taste-matches/index.ts' });
  const r = await handler(new Request('https://x/functions/v1/taste-matches', { method: 'GET', headers: { authorization: 'Bearer x' } }));
  return r.json();
}

async function openApp(browser, extra) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: SCHEME });
  const w = { librarian: [], canIn: [], places: [] };
  const now = new Date().toISOString();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: files.app });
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
    let a = {}; try { a = JSON.parse(req.postData() || '{}'); } catch (e) {}
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', phone: '+972500000009', joined_date: '2026-07-03', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([
      { id: 'c-din', owner_id: UID, name: 'dining', domain: 'dining', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now },
      { id: 'c-trv', owner_id: UID, name: 'travel', domain: 'travel', description: '', color: 'var(--circle-4)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/members' && m === 'GET') return json([
      { id: 'm-t3', owner_id: UID, circle_id: 'c-din', name: 'Test3', avatar: 'T', avatar_color: 'var(--circle-2)', contact_method: 'email', contact_value: 'test3@example.com', trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: 'u-t3', person_id: 'p-t3', created_at: now },
      { id: 'm-t3b', owner_id: UID, circle_id: 'c-trv', name: 'Test3', avatar: 'T', avatar_color: 'var(--circle-2)', contact_method: 'email', contact_value: 'test3@example.com', trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: 'u-t3', person_id: 'p-t3', created_at: now }]);
    if (p === '/rest/v1/recommendations' && m === 'GET') return json([REC('r-H', 'kH', 'c-din'), REC('r-M', 'kM', 'c-trv', 'Ask for the roof.'), REC('r-B', 'kB', 'c-din'), REC('r-S', 'kS', 'c-trv'), REC('r-N', 'kN', 'c-trv')]);
    if (p === '/rest/v1/canonicals' && m === 'GET') {
      const idq = u.searchParams.get('id') || '';
      if (/^in\.\(/.test(idq)) { const ids = idq.slice(4, -1).split(','); w.canIn.push(ids); return json(ids.map((id) => CANS[id]).filter(Boolean).map(noDoc)); }
      return json(['kH', 'kM', 'kB', 'kS', 'kN'].map((k) => CANS[k]));
    }
    if (p === '/rest/v1/suggestions' && m === 'GET') return json([SG('s1', 'kH', 'direct', 'test3'), SG('s2', 'kJ', 'answer', 'test3', 'parks in paris?'), SG('s3', 'kX', 'saved', 'test3')]);
    if (p === '/rest/v1/queries' && m === 'GET') {
      const sel = u.searchParams.get('select') || '';
      const withCan = /canonicals\(/.test(sel);
      const resp = { id: 'a1', member_id: 'm-t3b', rec_name: 'Jardin du Luxembourg', rec_note: '', rec_location: 'Paris', rec_emoji: '📌', canonical_id: 'kJ',
        responded_at: new Date(T0 + 600).toISOString(), is_anonymous: false, degree: 1, saved_to_library: false, send_status: 'responded', token_used: true };
      return json([{ id: 'q1', sent_by: UID, circle_id: 'c-trv', text: 'parks in paris?', degree: 1, status: 'sent', sent_at: new Date(T0 - 600000).toISOString(),
        query_responses: [withCan ? Object.assign({}, resp, { canonicals: noDoc(CANS.kJ) }) : resp] }]);
    }
    if (p === '/rest/v1/notifications' && m === 'GET') return json([
      { id: 'n1', user_id: UID, type: 'query_response', title: 'New recommendation', body: 'Test3 answered', created_at: new Date(T0 + 5000).toISOString(), actor_name: 'Test3', query_id: 'q1', handled_at: null, circle_id: null, link_url: null, response_token: null }]);
    if (p === '/rest/v1/rpc/network_feed') return json([
      { rec_id: 'fr1', canonical_id: 'kF', recommender_id: 'u-t3', recommender_name: 'Test3', domain: 'travel', circle_name: 'travel', note: '', rating: 5, tags: [], shared_at: now, can_name: 'Montefiore', can_category: null, can_location: 'Tel Aviv', can_emoji: '📌' },
      { rec_id: 'fr2', canonical_id: 'kB', recommender_id: 'u-t3', recommender_name: 'Test3', domain: 'dining', circle_name: 'dining', note: '', rating: 5, tags: [], shared_at: now, can_name: 'basta', can_category: null, can_location: '', can_emoji: '📌' }]);
    // The answer sheet's comparison: the garden asked about in the TRAVEL circle.
    if (p.endsWith('/functions/v1/build-sheet')) return json({ engine: 'sheet-v4', archetype: 'comparison', counts: { total: 2 }, advice: [],
      items: [{ name: 'Jardin du Luxembourg', location: 'Paris', category: 'travel', emoji: '📌', is_subject: true, consensus: { yes: 1, no: 0, mixed: 0, total: 1 }, verdicts: [], from_you: false, recommenders: ['Test3'], notes: [], rating: 0, rec_id: null },
              { name: 'Montefiore', location: 'Tel Aviv', category: 'travel', emoji: '📌', is_subject: true, consensus: { yes: 0, no: 0, mixed: 0, total: 0 }, verdicts: [], from_you: true, recommenders: [], notes: [], rating: 0, rec_id: 'r-M' }] });
    if (p.endsWith('/functions/v1/search-library')) return json({ ids: ['r-M', 'r-H'], items: [] });
    if (p.endsWith('/functions/v1/place-search')) { w.places.push(a.q); return json({ places: [{ place_id: 'ChIJshila00000000001', name: 'Shila', where: 'Ben Yehuda St 182, Tel Aviv-Yafo, Israel', types: ['restaurant', 'food'] }] }); }
    if (p.endsWith('/functions/v1/librarian')) { w.librarian.push(a); return json({ ok: true, canonical: { id: a.canonical_id } }); }
    if (p.endsWith('/functions/v1/taste-matches')) return json((extra && extra.taste) || { matches: [] });
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : { ok: true });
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
  // The data, not a fixed wait (rec-delivery-sim, 6 Dec).
  ok = ok && await pg.waitForFunction(() => typeof AppState !== 'undefined' && AppState.userRecs && AppState.userRecs.length === 5, null, { timeout: 20000 }).then(() => true, () => false);
  await pg.waitForTimeout(500);
  return { ctx, pg, w, ok, errors };
}
// What a screen shows: for each card, its text and the links drawn on it.
const cards = (pg, sel) => pg.evaluate((sel) => Array.prototype.map.call(document.querySelectorAll(sel), (el) => ({
  text: el.innerText.replace(/\s+/g, ' ').trim(),
  links: Array.prototype.map.call(el.querySelectorAll('a[href]'), (a) => ({ t: a.textContent.replace(/\s+/g, ' ').trim(), h: a.getAttribute('href') })),
})), sel).catch(() => []);
const cardFor = (list, name) => list.find((c) => c.text.toLowerCase().indexOf(name.toLowerCase()) > -1) || { text: '', links: [] };
const lab = (c) => c.links.map((l) => l.t);
const href = (c, t) => (c.links.find((l) => l.t === t) || {}).h || '';
const shot = async (pg, name, sel) => {
  if (!SHOT) return;
  await pg.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.scrollIntoView({ block: 'start' }); }, sel).catch(() => {});
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: path.join(SHOT, name + '-' + SCHEME + '.png') }).catch(() => {});
};
const view = async (pg, name, params, sel) => {
  await pg.evaluate((a) => { showView(a[0], a[1] || {}); }, [name, params]).catch(() => {});
  if (sel) await pg.waitForSelector(sel, { timeout: 8000 }).catch(() => {});
  await pg.waitForTimeout(400);
};

async function section2(browser) {
  console.log('\n2  the real app (web/index.html, Chrome at 390 x 844, signed in as dan)');
  let taste = { matches: [] };
  try { taste = await runTasteMatches(); } catch (e) { console.log('  (taste-matches did not run: ' + e.message + ')'); }
  const s = await openApp(browser, { taste });
  const pg = s.pg;
  ck('[precondition] signed in as dan, Saved loaded (5 things)', s.ok, 'session/data not ready');

  // The Inbox: three things reached him, and an answer to his question.
  await view(pg, 'inbox', null, '.tn-sgc');
  await pg.waitForFunction(() => document.querySelectorAll('.tn-sgc').length >= 3, null, { timeout: 8000 }).catch(() => {});
  const sg = await cards(pg, '.tn-sgc');
  await shot(pg, 'inbox', '.tn-sgc');
  const hb = cardFor(sg, 'HaBasta');
  ck('Inbox: HaBasta, sent by Test3 - Google Maps and Google ON THE CARD (it came with none)', lab(hb).indexOf('Google Maps') > -1 && lab(hb).indexOf('Search Google') > -1 && /HaBasta%20Tel%20Aviv/.test(href(hb, 'Google Maps')), JSON.stringify(lab(hb)));
  const jg = cardFor(sg, 'Jardin du Luxembourg');
  ck('Inbox: an answer that reached him through a circle - Maps on THE place, and no Booking for a garden', href(jg, 'Google Maps').indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1 && lab(jg).indexOf('Find on Booking') < 0, JSON.stringify(lab(jg)));
  const kt = cardFor(sg, 'Cafe Kitsune');
  ck('Inbox: a circle match - Maps on the place, and Google', href(kt, 'Google Maps').indexOf('query_place_id=ChIJcafeKitsune000001') > -1 && lab(kt).indexOf('Search Google') > -1, JSON.stringify(lab(kt)));
  const ib = await cards(pg, '.tn-ib-thing');
  const ans = cardFor(ib, 'Jardin du Luxembourg');
  ck('[must not change] Inbox: an answer to his own question keeps its links (v0.107.0)', href(ans, 'Google Maps').indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1, JSON.stringify(lab(ans)));

  // Home: "From your circles".
  await view(pg, 'home', null, '.tn-fe');
  await pg.waitForFunction(() => { const a = document.querySelector('.tn-fe a[href*="booking.com"]'); return !!a; }, null, { timeout: 6000 }).catch(() => {});
  const fe = await cards(pg, '.tn-fe');
  await shot(pg, 'home', '.tn-fe');
  const mf = cardFor(fe, 'Montefiore');
  ck('Home, From your circles: every way to reach it - for a hotel, Booking and Maps on THE place (its item loaded from the shared table)',
    lab(mf).indexOf('Find on Booking') > -1 && href(mf, 'Google Maps').indexOf('query_place_id=ChIJmontefioreFeed001') > -1, JSON.stringify(lab(mf)) + ' loaded ' + JSON.stringify(s.w.canIn));
  const fb = cardFor(fe, 'basta');
  ck('Home: a bare name still gets Google Maps and Google', lab(fb).indexOf('Google Maps') > -1 && lab(fb).indexOf('Search Google') > -1, JSON.stringify(lab(fb)));

  // Saved: every row, without a tap.
  await view(pg, 'library', null, '.tn-rec');
  const sv = await cards(pg, '.tn-rec');
  await shot(pg, 'saved', '.tn-rec');
  const svH = cardFor(sv, 'HaBasta'), svM = cardFor(sv, 'Montefiore'), svS = cardFor(sv, 'ski boots'), svN = cardFor(sv, 'Pattern Language');
  ck('Saved: each row carries its links - HaBasta: Google Maps and Google', lab(svH).indexOf('Google Maps') > -1 && lab(svH).indexOf('Search Google') > -1, JSON.stringify(lab(svH)));
  ck('Saved: the hotel - Call, its website, Booking, Maps on the place, Google', ['Website', 'Find on Booking', 'Google Maps', 'Search Google'].every((t) => lab(svM).indexOf(t) > -1)
    && lab(svM).some((t) => /Call/.test(t)) && href(svM, 'Google Maps').indexOf('query_place_id=ChIJmontefiore0000001') > -1, JSON.stringify(lab(svM)));
  ck('Saved: ski boots - Find to buy, no map, no Booking; a book - Amazon', lab(svS).indexOf('Find to buy') > -1 && lab(svS).indexOf('Google Maps') < 0 && lab(svS).indexOf('Find on Booking') < 0 && lab(svN).indexOf('Find on Amazon') > -1,
    JSON.stringify([lab(svS), lab(svN)]));
  // A press on a link in a row opens the link, not the item.
  const popup = s.ctx.waitForEvent('page', { timeout: 4000 }).catch(() => null);
  await pg.click('.tn-rec[data-rec-id="r-H"] a[href*="google.com/maps"]', { timeout: 6000 }).catch(() => {});
  const opened = await popup; if (opened) await opened.close().catch(() => {});
  await pg.waitForTimeout(400);
  const cur = await pg.evaluate(() => AppState.currentView).catch(() => '');
  ck('...and pressing a link on a row opens the link, and leaves Saved where it was', !!opened && cur === 'library', JSON.stringify({ popup: !!opened, view: cur }));

  // The item page.
  await view(pg, 'rec-detail', { recId: 'r-M' }, '.tn-item-links');
  const it = await cards(pg, '.tn-item-links');
  const itL = lab(it[0] || { links: [] });
  ck('[must not change] the item page: the number, WhatsApp, its website, Booking, Maps, Google', itL.some((t) => /\+972 3-564-6100/.test(t)) && itL.some((t) => /Website/.test(t)) && ['WhatsApp', 'Find on Booking', 'Google Maps', 'Search Google'].every((t) => itL.indexOf(t) > -1), JSON.stringify(itL));

  // The question's page, and the answer sheet's comparison cards.
  // Every link on the screen, not one class: the old page drew these too, in a
  // plain div, and a must-not-change check has to pass on it.
  await view(pg, 'history-detail', { queryId: 'q1' }, 'a[href*="query_place_id"]');
  const hd = await cards(pg, '#app');
  ck('[must not change] the question\'s page: the answer\'s links', hd.some((c) => href(c, 'Google Maps').indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1), JSON.stringify(hd.map(lab)));
  await pg.evaluate(() => { AppState._sheet = null; }).catch(() => {});
  await view(pg, 'sheet', { queryId: 'q1' }, null);
  await pg.waitForFunction(() => /In favour|No comments yet/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {});
  await pg.waitForTimeout(300);
  const sh = await cards(pg, '.tn-links');
  const shJ = sh.find((c) => c.links.some((l) => /Jardin/.test(l.h))) || { links: [] };
  ck('the answer sheet\'s comparison card: links from the THING - a garden asked about in the travel circle gets Maps on the place, not Booking',
    href(shJ, 'Google Maps').indexOf('query_place_id=ChIJe2jeNttx5kcRi_mJsGHdkQc') > -1 && lab(shJ).indexOf('Find on Booking') < 0, JSON.stringify(sh.map(lab)));

  // The Library sheet (Saved, by topic).
  await pg.evaluate(() => { AppState._topicSheet = null; }).catch(() => {});
  await view(pg, 'topic-sheet', { topic: 'tel aviv' }, '.tn-sheet-links');
  const ts = await cards(pg, '.tn-sheet-it');
  const tsM = cardFor(ts, 'Montefiore');
  ck('the Library sheet: the same links (it took them from the CIRCLE\'s type)', ['Website', 'Find on Booking', 'Google Maps', 'Search Google'].every((t) => lab(tsM).indexOf(t) > -1), JSON.stringify(lab(tsM)));

  // Taste Match (the menu, BETA): anonymous things from people whose taste is
  // like yours - the real taste-matches' answer, drawn by the real screen.
  await view(pg, 'taste-match', null, '.taste-card');
  await pg.waitForFunction(() => document.querySelectorAll('.taste-card').length >= 2, null, { timeout: 8000 }).catch(() => {});
  const tm = await cards(pg, '.taste-card');
  await shot(pg, 'taste', '.taste-card');
  const tmX = cardFor(tm, 'Cafe Kitsune'), tmM = cardFor(tm, 'Montefiore');
  ck('Taste Match: each thing carries its links - a cafe gets Maps on THE place and Google; the hotel its website and Booking (it had none)',
    href(tmX, 'Google Maps').indexOf('query_place_id=ChIJcafeKitsune000001') > -1 && lab(tmX).indexOf('Search Google') > -1
    && ['Website', 'Find on Booking'].every((t) => lab(tmM).indexOf(t) > -1), JSON.stringify([lab(tmX), lab(tmM)]));
  ck('[must not change] ...and nothing names the person whose things they are', !(taste.matches || []).some((m) => /u-anon|owner/.test(JSON.stringify(m))), JSON.stringify(taste.matches || []).slice(0, 200));

  // The WhatsApp text a friend not on Trustnet is given.
  const wt = await pg.evaluate(() => { const r = AppState.userRecs.find((x) => x.id === 'r-M'); return recShareText(r, AppState.canonicalById(r.canonicalId), 'https://trustnetsocial.com/i/abc'); }).catch((e) => 'ERR ' + e.message);
  ck('the WhatsApp text: its website, Booking, Maps on the place and Google, then the invitation', /Website: https:\/\/hotelmontefiore/.test(wt) && /Booking: /.test(wt) && /Google Maps: .*query_place_id=ChIJmontefiore0000001/.test(wt) && /Join me there:\nhttps:\/\/trustnetsocial\.com\/i\/abc/.test(wt), wt.replace(/\n/g, ' | '));

  // Recommend: Google's places as you type something new.
  await view(pg, 'home', null, '.mfab');
  await pg.click('.mfab', { timeout: 8000 }).catch(() => {});
  await pg.click('.modal [data-action="fab-recommend"]', { timeout: 8000 }).catch(() => {});
  await pg.waitForSelector('#q-item-search', { timeout: 8000 }).catch(() => {});
  const type = async (v) => { await pg.fill('#q-item-search', v).catch(() => {}); await pg.dispatchEvent('#q-item-search', 'input').catch(() => {}); };
  await type('Shil');
  await pg.waitForSelector('#q-place-list [data-action="pick-q-place"]', { timeout: 6000 }).catch(() => {});
  const offered = await pg.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#q-place-list [data-action="pick-q-place"]'), (b) => b.innerText.replace(/\s+/g, ' ').trim())).catch(() => []);
  ck('Recommend: typing something new offers Google\'s places, as the Save sheet does', offered.length === 1 && /Shila/.test(offered[0]) && s.w.places.indexOf('Shil') > -1, JSON.stringify({ offered, asked: s.w.places }));
  await pg.click('#q-place-list [data-action="pick-q-place"]', { timeout: 4000 }).catch(() => {});
  await pg.waitForTimeout(200);
  const picked = await pg.evaluate(() => ({ name: document.getElementById('q-item-search').value, loc: (document.getElementById('q-new-loc') || {}).value, said: (document.getElementById('q-place-picked') || {}).innerText })).catch(() => ({}));
  ck('...a pick fills the name and the town, and says it is the exact place', picked.name === 'Shila' && picked.loc === 'Tel Aviv-Yafo, Israel' && /exact place/.test(picked.said || ''), JSON.stringify(picked));
  await type('Shila Bar');
  await pg.waitForTimeout(150);
  const letGo = await pg.evaluate(() => (document.getElementById('q-place-picked') || {}).innerText || '').catch(() => 'x');
  ck('...typing something else lets the place go', letGo === '', JSON.stringify(letGo));
  await type('Shil');
  await pg.waitForSelector('#q-place-list [data-action="pick-q-place"]', { timeout: 6000 }).catch(() => {});
  await pg.click('#q-place-list [data-action="pick-q-place"]', { timeout: 4000 }).catch(() => {});
  await pg.waitForSelector('.qw-cb', { timeout: 6000 }).catch(() => {});
  await pg.evaluate(() => { document.querySelectorAll('.qw-cb').forEach((b) => { const want = b.dataset.memberId === 'm-t3'; if (b.checked !== want) b.click(); }); }).catch(() => {});
  await pg.click('#q-send', { timeout: 6000 }).catch(() => {});
  await pg.waitForFunction(() => { const r = document.getElementById('q-result'); return r && r.innerText.trim(); }, null, { timeout: 8000 }).catch(() => {});
  await pg.waitForTimeout(500);
  const lib = s.w.librarian.find((x) => x.name === 'Shila') || {};
  ck('...and the send files it with Google\'s id and what Google says it is', lib.place_id === 'ChIJshila00000000001' && (lib.place_types || []).indexOf('restaurant') > -1, JSON.stringify(s.w.librarian.map((x) => ({ name: x.name, place_id: x.place_id, types: x.place_types }))));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

// ── 3. the server: the shared list and the email ────────────────────────────
function chain(rows) {
  const api = { select() { return api; }, eq() { return api; }, in() { return api; }, order() { return api; },
    single() { return Promise.resolve({ data: rows[0] || null, error: rows[0] ? null : { message: 'none' } }); },
    then(ok, no) { return Promise.resolve({ data: rows, error: null }).then(ok, no); } };
  return api;
}
async function runGetCollection() {
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const ITEMS = [['kM', 'Ask for the roof.'], ['kH', ''], ['kS', '']].map((x, i) => ({ position: i, recommendations: { id: 'r' + i, note: x[1], rating: 5, tags: [], canonicals: noDoc(CANS[x[0]]) } }));
  const admin = { from: (t) => chain(t === 'collections' ? [{ id: 'col1', token: 'TOK', owner_id: UID, title: 'Tel Aviv', description: '' }] : t === 'users' ? [{ name: 'dan' }] : ITEMS) };
  const ctx = { console: { log() {}, error() {} }, Request, Response, URL, URLSearchParams, JSON, String, Number, Math, Array, Object, Promise, encodeURIComponent,
    Deno: { serve: (h) => { handler = h; }, env: { get: () => '' } }, adminClient: () => admin, json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
  const libs = files.links ? strip(files.enrich) + '\n' + strip(files.links) + '\n' : '';
  vm.runInNewContext(libs + strip(files.getcol), ctx, { filename: 'get-collection/index.ts' });
  const r = await handler(new Request('https://x/functions/v1/get-collection', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: 'TOK' }) }));
  return r.json();
}
async function runSendRec() {
  let handler = null;
  const sent = [];
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const data = { recommendations: [{ id: 'r1', owner_id: UID, note: '', tags: [], canonical_id: 'kM' }], canonicals: [CANS.kM], users: [{ id: UID, name: 'dan shapiro' }],
    members: [{ id: 'm1', owner_id: UID, name: 'Friend', contact_method: 'email', contact_value: 'friend@example.com', linked_user_id: null, is_external_source: false }] };
  const from = (t) => { const fl = []; const rows = () => (data[t] || []).filter((r) => fl.every((f) => f(r)));
    const api = { select() { return api; }, eq(c, v) { fl.push((r) => r[c] === v); return api; }, in(c, vs) { fl.push((r) => vs.indexOf(r[c]) > -1); return api; },
      single() { const x = rows(); return Promise.resolve({ data: x[0] || null, error: null }); }, then(ok, no) { return Promise.resolve({ data: rows(), error: null }).then(ok, no); } };
    return api; };
  const env = { RESEND_API_KEY: 'K', RESEND_FROM_EMAIL: 'Trustnet <hello@example.com>' };
  const ctx = { console: { log() {}, error() {} }, Request, Response, URL, JSON, String, Number, Math, Array, Object, Promise, encodeURIComponent, Uint8Array, crypto: crypto.webcrypto,
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } },
    fetch: async (u, init) => { let b = {}; try { b = JSON.parse((init && init.body) || '{}'); } catch (e) {} sent.push({ url: String(u), body: b }); return new Response('{"id":"x"}', { status: 200 }); },
    getUserId: async () => UID, userClient: () => ({ from, rpc: async (n, a) => ({ data: a.p_token, error: null }) }),
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
  const libs = files.links ? '(function(){' + strip(files.enrich) + '\n' + strip(files.links) + '\nthis.itemLinks = itemLinks; this.ITEM_LINK_FIELDS = ITEM_LINK_FIELDS;}).call(this);\n' : '';
  vm.runInNewContext(libs + strip(files.chan) + '\n' + strip(files.sendrec), ctx, { filename: 'send-rec/index.ts' });
  await handler(new Request('https://x/functions/v1/send-rec', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rec_id: 'r1', member_ids: ['m1'] }) }));
  return String(((sent.find((x) => /resend/.test(x.url)) || { body: {} }).body).html || '');
}
async function section3(browser) {
  console.log('\n3  the server: the shared list (real get-collection, drawn by the real collection.html) and the email (real send-rec)');
  let col = {};
  try { col = await runGetCollection(); } catch (e) { col = { error: e.message }; }
  const s = serverRule();
  const items = col.items || [];
  const agree = s && items.length === 3 && items.every((it, i) => JSON.stringify(it.links) === JSON.stringify(s.itemLinks(CANS[['kM', 'kH', 'kS'][i]], [])));
  ck('the shared list: get-collection sends every item\'s links, made by the one server rule', !!agree, JSON.stringify(items.map((it) => (it.links || []).map((l) => l.label))));
  if (browser && items.length) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    await ctx.route('https://trustnetsocial.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: files.col }));
    await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (r) => r.request().method() === 'OPTIONS'
      ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
      : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(col) }));
    const pg = await ctx.newPage();
    await pg.goto('https://trustnetsocial.com/collection.html?t=TOK').catch(() => {});
    await pg.waitForSelector('#c-items .card', { timeout: 8000 }).catch(() => {});
    const drawn = await cards(pg, '#c-items .card');
    const dM = cardFor(drawn, 'Montefiore'), dH = cardFor(drawn, 'HaBasta');
    ck('...and the page draws them: the hotel\'s website, Booking, Maps on the place, Google; HaBasta\'s Maps and Google',
      ['Website', 'Find on Booking', 'Google Maps', 'Search Google'].every((t) => lab(dM).indexOf(t) > -1) && href(dM, 'Google Maps').indexOf('query_place_id=ChIJmontefiore0000001') > -1
      && lab(dH).indexOf('Google Maps') > -1 && lab(dH).indexOf('Search Google') > -1, JSON.stringify([lab(dM), lab(dH)]));
    await ctx.close();
  }
  let mail = '';
  try { mail = await runSendRec(); } catch (e) { mail = 'ERR ' + e.message; }
  ck('the email to a friend not on Trustnet: the number, the website, Booking, Maps on the place and Google (it had one Maps link)',
    /href="tel:\+972 3-564-6100"/.test(mail) && />Website</.test(mail) && />Find on Booking</.test(mail) && /query_place_id=ChIJmontefiore0000001/.test(mail) && />Search Google</.test(mail),
    (mail.match(/>[^<>]{2,24}<\/a>/g) || []).join(' '));
}

(async () => {
  section1();
  let browser = null;
  if (!playwright) console.log('\n  (no Playwright in e2e/node_modules: sections 2 and 3\'s page skipped)');
  else browser = await playwright.chromium.launch();
  try {
    if (browser) await section2(browser);
    await section3(browser);
  } finally { if (browser) await browser.close(); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : (browser ? 0 : 2));
})().catch((e) => { console.log('FATAL', e && e.stack || e); process.exit(1); });
